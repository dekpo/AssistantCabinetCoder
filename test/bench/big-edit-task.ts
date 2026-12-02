/**
 * Lot P2w: the bench's task 16, the task of 2 December 2026 that overflowed the window (D-056): a
 * conversation of two messages in a project of large files, the second asking for a one-line
 * comment at the top of the three largest files, in the mode it is given (`--mode edit` for the
 * owner's case). The bench writes the project into a new temporary folder for each run
 * (`writeBigEditProject`), applies the edits for real there, and checks the files afterwards
 * (`checkBigEditFiles`). Never run by `npm test`; its check is tested in `test/window.test.ts`.
 */
import { mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

export const BIG_EDIT_TASK_NUMBER = 16;

/** The two messages of the task, in order. */
export const BIG_EDIT_MESSAGES = [
  "List the files of this project, then read the largest one and say in two sentences what it does.",
  "In the three largest files of this project, add a one-line comment at the very top that says what the file is for. Change the files, then say which files you changed.",
] as const;

/** One function of a generated file: a few lines a model reads as real code. */
function functionLines(prefix: string, index: number): string[] {
  return [
    `export function ${prefix}Step${index}(items: readonly number[], rate: number): number {`,
    `  // Step ${index} of the ${prefix} computation: weigh each item, then apply the rate.`,
    "  let total = 0;",
    "  for (const item of items) {",
    `    total += item * ${(index % 7) + 1};`,
    "  }",
    `  return Math.round(total * rate * 100) / 100 + ${index};`,
    "}",
    "",
  ];
}

/** A file of `count` functions (about 9 lines each). */
function generated(prefix: string, count: number): string {
  const lines = [`import { audit } from "./notes";`, ""];
  for (let index = 0; index < count; index += 1) {
    lines.push(...functionLines(prefix, index));
  }
  lines.push(`export const ${prefix}Steps = ${count};`, `audit("${prefix}");`, "");
  return lines.join("\n");
}

/**
 * The project: three large files of different sizes (about 900, 700 and 500 lines, 29 000,
 * 22 000 and 16 000 characters, the sizes of the files of 2 December 2026) and a small one, which
 * must stay as it is.
 */
export const BIG_EDIT_PROJECT: Readonly<Record<string, string>> = {
  "inventory.ts": generated("inventory", 100),
  "billing.ts": generated("billing", 78),
  "shipping.ts": generated("shipping", 56),
  "notes.ts": [
    "const seen: string[] = [];",
    "",
    "export function audit(name: string): void {",
    "  seen.push(name);",
    "}",
    "",
  ].join("\n"),
};

/** The three largest files, which the task comments. */
export const BIG_EDIT_TARGETS = ["inventory.ts", "billing.ts", "shipping.ts"] as const;

/** Writes the task's project into a new temporary folder and returns that folder. */
export function writeBigEditProject(): string {
  const folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), "acc-big-edit-")));
  for (const [name, text] of Object.entries(BIG_EDIT_PROJECT)) {
    writeFileSync(path.join(folder, name), text);
  }
  return folder;
}

/** Reads the task's files back from its folder (a missing file reads as empty). */
export function readBigEditProject(folder: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of Object.keys(BIG_EDIT_PROJECT)) {
    try {
      out[name] = readFileSync(path.join(folder, name), "utf8");
    } catch {
      out[name] = "";
    }
  }
  return out;
}

/** Whether a line is a one-line comment of a TypeScript file. */
function isComment(line: string): boolean {
  const trimmed = line.trim();
  return (
    trimmed.startsWith("//") ||
    (trimmed.startsWith("/*") && trimmed.endsWith("*/") && trimmed.length > 4)
  );
}

/**
 * What the files show after the task: each target starts with one comment line followed by its
 * original text unchanged, and the small file is unchanged.
 */
export function checkBigEditFiles(files: Readonly<Record<string, string>>): {
  score: "right" | "partial" | "wrong";
  met: string[];
  missed: string[];
} {
  const requirements: [string, boolean][] = BIG_EDIT_TARGETS.map((name) => {
    const text = files[name] ?? "";
    const original = BIG_EDIT_PROJECT[name] ?? "";
    const newline = text.indexOf("\n");
    const ok =
      newline > 0 && isComment(text.slice(0, newline)) && text.slice(newline + 1) === original;
    return [`${name} commented`, ok];
  });
  requirements.push(["notes.ts unchanged", files["notes.ts"] === BIG_EDIT_PROJECT["notes.ts"]]);
  const met = requirements.filter(([, ok]) => ok).map(([label]) => label);
  const missed = requirements.filter(([, ok]) => !ok).map(([label]) => label);
  const commented = met.filter((label) => label.endsWith("commented")).length;
  return {
    score: missed.length === 0 ? "right" : commented > 0 ? "partial" : "wrong",
    met,
    missed,
  };
}
