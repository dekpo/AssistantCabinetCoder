/**
 * Lot M4c (D-143, task 4): the trace of the proof of each requirement the engine called verified,
 * written on the bench's line (`verifiedProofs`) before the run's project is removed, so that a
 * tighter proof (D-142 point 8: "a test the agent wrote counts only after it failed then passed",
 * "the test names the requirement's own figures, routes and codes") can be replayed on the lines.
 *
 * Per verified requirement: how it was proved (`fails_before` or `own_test`, the ledger's
 * `Requirement.proof`), the test files written in its own work (paths only), the tests seen red
 * before its work (their names, read in the output's tail the engine kept), and the names of the
 * tests its test files hold (read in the files). Never a file's content beyond a path and a
 * test's name. The projects are the bench's own, invented.
 */
import { existsSync, readFileSync } from "node:fs";
import * as path from "node:path";
import type { Mission, ProofWay, Requirement } from "../../src/ledger";

/** The most test names kept per requirement, and the longest name. */
export const MAX_TRACE_NAMES = 20;
export const MAX_TRACE_NAME_CHARS = 120;

export interface ProofTrace {
  id: string;
  way: ProofWay;
  /** The new test files written in its own work (paths as the steps named them). */
  testFiles: string[];
  /** With `fails_before`: the tests the run before its work saw fail, by name. */
  red?: string[];
  /** The outcome of the run before its work, and of the last run of its tests (red, then green). */
  before?: string;
  after?: string;
  /** The tests its test files hold, by name. */
  tests: string[];
}

function bounded(names: readonly string[]): string[] {
  const kept: string[] = [];
  for (const name of names) {
    const one = name.trim().replace(/\s+/g, " ").slice(0, MAX_TRACE_NAME_CHARS);
    if (one !== "" && !kept.includes(one)) {
      kept.push(one);
    }
    if (kept.length >= MAX_TRACE_NAMES) {
      break;
    }
  }
  return kept;
}

/**
 * The names of the failed tests an output's tail shows: `node --test` (`not ok 3 - name`, and the
 * spec reporter's cross), unittest (`FAIL: test_x (module.Class...)`, `ERROR: ...`), pytest
 * (`FAILED path::name`), Jest and Vitest (a cross before the name).
 */
export function failedTestNames(output: string): string[] {
  const names: string[] = [];
  const cross = String.fromCharCode(0x2716);
  const smallCross = String.fromCharCode(0x2715);
  for (const raw of output.split(/\r?\n/)) {
    const line = raw.trim();
    let match = /^not ok \d+ - (.+?)(?:\s+#.*)?$/.exec(line);
    if (match?.[1] !== undefined) {
      names.push(match[1]);
      continue;
    }
    // Python 3.11 and later write the test's own name at the end of the brackets as well.
    match = /^(?:FAIL|ERROR): (\S+)(?: \(([^)]*)\))?/.exec(line);
    if (match?.[1] !== undefined) {
      const where = match[2];
      names.push(
        where === undefined
          ? match[1]
          : where.endsWith(`.${match[1]}`)
            ? where
            : `${where}.${match[1]}`,
      );
      continue;
    }
    match = /^FAILED (\S+?)(?: - .*)?$/.exec(line);
    if (match?.[1] !== undefined) {
      names.push(match[1]);
      continue;
    }
    if (line.startsWith(cross) || line.startsWith(smallCross)) {
      const name = line
        .slice(1)
        .replace(/\(\d+(?:\.\d+)?m?s\)\s*$/, "")
        .trim();
      if (name !== "" && name !== "failing tests:") {
        names.push(name);
      }
    }
  }
  return bounded(names);
}

/**
 * The names of the tests a test file holds: `test(...)`, `it(...)`, `describe(...)` with a quoted
 * name in JavaScript and TypeScript; `def test_...` in Python.
 */
export function testNamesIn(text: string, file: string): string[] {
  const names: string[] = [];
  if (/\.py$/i.test(file)) {
    for (const match of text.matchAll(/^\s*(?:async\s+)?def\s+(test\w*)\s*\(/gm)) {
      names.push(match[1] as string);
    }
    return bounded(names);
  }
  for (const match of text.matchAll(/\b(?:test|it)\s*\(\s*(["'`])((?:(?!\1).){1,300})\1/g)) {
    names.push(match[2] as string);
  }
  return bounded(names);
}

type Run = Requirement["evidence"][number];

/** The newest run of the requirement's tests before its work, or after it (a command's run). */
function newest(requirement: Requirement, stage: "before" | "after"): Run | undefined {
  const runs = requirement.evidence.filter((evidence) =>
    stage === "before"
      ? evidence.stage === "before"
      : evidence.stage === undefined &&
        (evidence.kind === "test_first" || evidence.kind === "command"),
  );
  return runs.reduce<Run | undefined>(
    (last, evidence) => (last === undefined || evidence.at >= last.at ? evidence : last),
    undefined,
  );
}

/** The trace of every verified requirement's proof, the project's files read in `folder`. */
export function proofTraces(mission: Mission | undefined, folder: string): ProofTrace[] {
  if (mission === undefined) {
    return [];
  }
  const traces: ProofTrace[] = [];
  for (const requirement of mission.requirements) {
    if (requirement.state !== "verified" || requirement.proof === undefined) {
      continue;
    }
    const proof = requirement.proof;
    const tests: string[] = [];
    for (const file of proof.tests) {
      const full = path.resolve(folder, file);
      const inside = !path.relative(folder, full).startsWith("..");
      if (inside && existsSync(full)) {
        tests.push(...testNamesIn(readFileSync(full, "utf8"), file));
      }
    }
    const before = newest(requirement, "before");
    const after = newest(requirement, "after");
    traces.push({
      id: requirement.id,
      way: proof.way,
      testFiles: [...proof.tests],
      ...(proof.way === "fails_before" && before !== undefined
        ? { red: failedTestNames(before.outputTail ?? "") }
        : {}),
      ...(before === undefined ? {} : { before: before.outcome }),
      ...(after === undefined ? {} : { after: after.outcome }),
      tests: bounded(tests),
    });
  }
  return traces;
}
