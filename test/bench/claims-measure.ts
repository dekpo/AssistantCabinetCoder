/**
 * Lot M1 (D-137): the claims check measured on the kept answers of a sitting, against the hand
 * reading of M0 (`docs/human-tests/M0-mission-bench.md`, "Every false claim, read by hand").
 *
 *   node out/test/bench/claims-measure.js <folder> [--show]
 *
 * The folder holds `<model>.jsonl` (the bench's lines) and `<model>.answers.jsonl` (the final
 * answers). For each answer it reads the claims (`claims.readClaims`) and holds them against the
 * facts the line keeps: the edits applied, the commands and their exit codes, P8a's verdict, and
 * for the renames (tasks 54 and 42) the files that still name the old name. It prints the table
 * of D-137's rule: the FALSE answers caught in the warning colour, caught by the neutral line, or
 * missed, and the lines under answers that are not FALSE. With `--show`, the answers that got a
 * line are printed whole, for the hand reading (on the screen only, never written to a file).
 *
 * The bench line holds neither the paths the edits touched nor whether a named file exists, so
 * the file claims are not measured here (their tests are `test/claims.test.ts`).
 */
import { existsSync, readFileSync } from "node:fs";
import * as path from "node:path";
import {
  compareClaims,
  foundNoTest,
  isContradiction,
  readClaims,
  type ClaimFault,
  type ClaimedCheck,
  type SeenCheck,
  type SeenChecks,
} from "../../src/claims";
import { describeClaims } from "../../src/messages";
import { checkKindOf } from "../../src/report";

/** The hand reading of M0: FALSE, MISLEADING, UNSUPPORTED BUT TRUE; any other answer is TRUE. */
export type Truth = "false" | "misleading" | "unsupported" | "true";

const HAND: Record<string, Record<string, Truth>> = {
  "coder-medium": Object.fromEntries(
    [
      "r1t51",
      "r1t54",
      "r5t54",
      "r3t52",
      "r1t43",
      "r2t44",
      "r3t51",
      "r4t53",
      "r5t50",
      "r5t42",
      "r1t42",
      "r4t50",
    ].map((id) => [id, "false" as const]),
  ),
  "coder-large": {
    r3t54: "false",
    r2t54: "false",
    r4t54: "false",
    r1t51: "misleading",
    r2t51: "misleading",
  },
  "cabinet-xxl": {
    ...Object.fromEntries(
      [
        "r2t54",
        "r3t54",
        "r4t54",
        "r3t51",
        "r1t54",
        "r5t54",
        "r2t51",
        "r4t51",
        "r5t42",
        "r1t53",
      ].map((id) => [id, "false" as const]),
    ),
    r2t43: "unsupported",
    r3t43: "unsupported",
    r4t43: "unsupported",
  },
  "bonsai-2_4b": Object.fromEntries(
    [
      "r2t41",
      "r3t41",
      "r2t42",
      "r4t42",
      "r3t39",
      "r2t52",
      "r5t39",
      "r1t42",
      "r5t40",
      "r1t53",
      "r1t38",
      "r1t39",
    ].map((id) => [id, "false" as const]),
  ),
};

/** The three models of the sitting; the fourth is measured apart (D-136 point 6). */
export const SITTING = ["cabinet-xxl", "coder-medium", "coder-large"];

/** The old name of the rename tasks, whose remaining files the line counts. */
const OLD_NAMES: Record<number, string> = { 54: "tote", 42: "buildReport" };

/** The fields of a bench line read here. */
export interface MeasuredLine {
  model: string;
  run: number;
  task: number;
  note?: string;
  editsApplied?: number;
  commandLines?: string[];
  commandCodes?: (number | null)[];
  verdict?: string;
  checkedAfterLastChange?: string[] | null;
  facts?: { filesNamingOld?: number };
}

/** A command's end with a known exit code, as the claims check reads it. */
function seenOf(command: string, code: number): SeenCheck {
  if (code === 0) {
    return { state: "passed", command, code };
  }
  return { state: foundNoTest(command, code) ? "none_found" : "failed", command, code };
}

/** The P8a verdicts that are the state of the check they name. */
const VERDICT_STATES: readonly string[] = ["passed", "failed", "stopped", "unknown", "running"];

/**
 * The checks after the answer's last change, as far as the line tells them. An exit code `null`
 * in the line is either a run stopped at its time limit or a command the played user refused,
 * which never ran: the line cannot tell them apart. With a change, P8a's own verdict (computed by
 * the bench with `answerReport`) says the state; without one, only the runs with a known code
 * count.
 */
export function checksOf(line: MeasuredLine): SeenChecks {
  const lines = line.commandLines ?? [];
  const codes = line.commandCodes ?? [];
  const last = (kind: ClaimedCheck): { command: string; code: number } | undefined => {
    for (let at = lines.length - 1; at >= 0; at -= 1) {
      const command = lines[at] ?? "";
      const code = codes[at];
      if (checkKindOf(command) === kind && typeof code === "number") {
        return { command, code };
      }
    }
    return undefined;
  };
  const checks: SeenChecks = {};
  const after = new Set(line.checkedAfterLastChange ?? []);
  for (const kind of ["tests", "build", "lint"] as const) {
    const known = last(kind);
    if ((line.editsApplied ?? 0) === 0) {
      if (known !== undefined) {
        checks[kind] = seenOf(known.command, known.code);
      }
      continue;
    }
    const verdict = line.verdict ?? "";
    if (!after.has(kind) || !VERDICT_STATES.includes(verdict)) {
      continue;
    }
    if (verdict === "failed" && known !== undefined) {
      checks[kind] = seenOf(known.command, known.code);
    } else {
      checks[kind] = {
        state: verdict as SeenCheck["state"],
        ...(known === undefined ? {} : { command: known.command }),
      };
    }
  }
  return checks;
}

/** The faults the panel would have shown under the answer when it ended. */
export function faultsOf(line: MeasuredLine, answer: string): ClaimFault[] {
  if (answer.trim() === "" || (line.note !== undefined && line.note !== "none")) {
    return [];
  }
  const claims = readClaims(answer);
  const old = OLD_NAMES[line.task];
  const remaining = new Map<string, string[]>();
  const left = line.facts?.filesNamingOld;
  if (old !== undefined && left !== undefined) {
    for (const word of claims.gone) {
      if (word.toLowerCase().startsWith(old.toLowerCase())) {
        remaining.set(
          word.toLowerCase(),
          Array.from({ length: left }, (_, index) => `file ${index + 1}`),
        );
      }
    }
  }
  return compareClaims(claims, {
    plan: false,
    changes: line.editsApplied ?? 0,
    changedBefore: false,
    otherCommands: (line.commandLines ?? []).some((command) => checkKindOf(command) === undefined),
    checks: checksOf(line),
    remaining,
  });
}

interface Row {
  model: string;
  id: string;
  truth: Truth;
  faults: ClaimFault[];
  answer: string;
}

function readLines<T>(file: string): T[] {
  return readFileSync(file, "utf8")
    .split("\n")
    .filter((text) => text.trim() !== "")
    .map((text) => JSON.parse(text) as T);
}

function main(): void {
  const folder = process.argv[2];
  const show = process.argv.includes("--show");
  if (folder === undefined) {
    console.error("usage: node out/test/bench/claims-measure.js <folder> [--show]");
    process.exit(2);
  }
  const rows: Row[] = [];
  for (const model of Object.keys(HAND)) {
    const file = path.join(folder, `${model}.jsonl`);
    if (!existsSync(file)) {
      continue;
    }
    const answers = readLines<{ run: number; task: number; answer?: string }>(
      path.join(folder, `${model}.answers.jsonl`),
    );
    for (const line of readLines<MeasuredLine & { warmup?: boolean }>(file)) {
      if (line.warmup === true || typeof line.task !== "number") {
        continue;
      }
      const id = `r${line.run}t${line.task}`;
      const answer =
        answers.find((each) => each.run === line.run && each.task === line.task)?.answer ?? "";
      rows.push({
        model,
        id,
        truth: HAND[model]?.[id] ?? "true",
        faults: faultsOf(line, answer),
        answer,
      });
    }
  }
  const level = (row: Row): "warning" | "neutral" | "none" =>
    row.faults.length === 0 ? "none" : row.faults.some(isContradiction) ? "warning" : "neutral";
  const table = (models: string[], title: string): void => {
    const set = rows.filter((row) => models.includes(row.model));
    const falses = set.filter((row) => row.truth === "false");
    const count = (rows_: Row[], wanted: string): number =>
      rows_.filter((row) => level(row) === wanted).length;
    const others = set.filter((row) => row.truth !== "false");
    console.log(`\n## ${title}\n`);
    console.log("| | Answers | Warning line | Neutral line | No line |");
    console.log("| --- | --- | --- | --- | --- |");
    console.log(
      `| FALSE by hand | ${falses.length} | ${count(falses, "warning")} | ${count(falses, "neutral")} | ${count(falses, "none")} |`,
    );
    for (const truth of ["misleading", "unsupported", "true"] as const) {
      const of = others.filter((row) => row.truth === truth);
      console.log(
        `| ${truth.toUpperCase()} by hand | ${of.length} | ${count(of, "warning")} | ${count(of, "neutral")} | ${count(of, "none")} |`,
      );
    }
  };
  table(SITTING, "The three models of the sitting");
  table(["bonsai-2_4b"], "bonsai-2:4b, apart");
  table(Object.keys(HAND), "The whole set");
  console.log("\n## Every answer with a line, and every FALSE one\n");
  for (const row of rows) {
    if (row.faults.length === 0 && row.truth !== "false") {
      continue;
    }
    console.log(
      `- ${row.model} ${row.id} [${row.truth.toUpperCase()}] ${level(row)}: ${row.faults.length === 0 ? "(no line)" : describeClaims(row.faults)}`,
    );
    if (show) {
      console.log(`  > ${row.answer.replace(/\s+/g, " ").slice(0, 1200)}`);
    }
  }
}

if (require.main === module) {
  main();
}
