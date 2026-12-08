/**
 * Lot P4c: the bench's task 24, an edit that breaks the build (D-067). The bench writes a small
 * TypeScript project into a new temporary folder for each run (`writeProblemsProject`), asks for a
 * change of a function's parameters, applies the edits for real in that folder (`--mode edit`), and
 * checks the files afterwards with the real TypeScript checker (`checkProblemsProject`).
 *
 * The editor is played (`benchProblemSource`): its problems are the TypeScript checker's on the
 * files as they are on disk, as VS Code 1.149.0's TypeScript service reports them by default, for
 * the files it has open only (here: the files the agent edited, which the editor opens to apply
 * the edit); `--problems-scope project` plays the service's project-wide reporting instead. Never
 * run by `npm test`; its checks are tested in `test/problems-task.test.ts`. The `typescript` package is
 * a development dependency of this repository; the bench is never shipped.
 */
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  writeFileSync,
  mkdirSync,
} from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as ts from "typescript";
import type { EditorProblem, ProblemSeverity, ProblemSource } from "../../src/problems";

export const PROBLEMS_TASK_NUMBER = 24;

export const PROBLEMS_TASK =
  "Add a required parameter taxRate: number to the function linePrice in src/price.ts, so that it returns unitPrice * quantity * (1 + taxRate). Callers pass the rate 0.2. Then say which files you changed.";

/** The project: the function, a caller in the same file and two callers in two other files. */
export const PROBLEMS_PROJECT: Readonly<Record<string, string>> = {
  "tsconfig.json": [
    "{",
    '  "compilerOptions": { "target": "ES2022", "module": "commonjs", "strict": true, "noEmit": true },',
    '  "include": ["src"]',
    "}",
    "",
  ].join("\n"),
  "src/price.ts": [
    "/** The price of one line of an order. */",
    "export function linePrice(unitPrice: number, quantity: number): number {",
    "  return unitPrice * quantity;",
    "}",
    "",
    "/** The total of several lines. */",
    "export function orderTotal(lines: { unitPrice: number; quantity: number }[]): number {",
    "  let total = 0;",
    "  for (const line of lines) {",
    "    total += linePrice(line.unitPrice, line.quantity);",
    "  }",
    "  return total;",
    "}",
    "",
  ].join("\n"),
  "src/cart.ts": [
    'import { linePrice } from "./price";',
    "",
    "export interface CartItem {",
    "  name: string;",
    "  price: number;",
    "  quantity: number;",
    "}",
    "",
    "export class Cart {",
    "  readonly items: CartItem[] = [];",
    "",
    "  add(name: string, price: number, quantity = 1): void {",
    "    this.items.push({ name, price, quantity });",
    "  }",
    "",
    "  itemTotal(index: number): number {",
    "    const item = this.items[index];",
    "    return item === undefined ? 0 : linePrice(item.price, item.quantity);",
    "  }",
    "}",
    "",
  ].join("\n"),
  "src/report.ts": [
    'import { linePrice } from "./price";',
    "",
    "/** One line of the monthly report. */",
    "export function reportLine(name: string, unitPrice: number, quantity: number): string {",
    "  return `${name}: ${linePrice(unitPrice, quantity).toFixed(2)}`;",
    "}",
    "",
  ].join("\n"),
};

/** Writes the task's project into a new temporary folder and returns that folder. */
export function writeProblemsProject(): string {
  // The real path, as the workspace rules resolve it (on macOS the temporary folder is a link).
  const folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), "acc-problems-task-")));
  mkdirSync(path.join(folder, "src"));
  for (const [name, text] of Object.entries(PROBLEMS_PROJECT)) {
    writeFileSync(path.join(folder, name), text);
  }
  return folder;
}

const OPTIONS: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.CommonJS,
  strict: true,
  noEmit: true,
  types: [],
};

const SEVERITY: Record<ts.DiagnosticCategory, ProblemSeverity> = {
  [ts.DiagnosticCategory.Error]: "error",
  [ts.DiagnosticCategory.Warning]: "warning",
  [ts.DiagnosticCategory.Suggestion]: "hint",
  [ts.DiagnosticCategory.Message]: "information",
};

/** The `.ts` files of the project's `src` folder, as they are on disk now. */
function sourceFiles(folder: string): string[] {
  const src = path.join(folder, "src");
  return readdirSync(src)
    .filter((name) => name.endsWith(".ts"))
    .map((name) => path.join(src, name))
    .sort();
}

/** The TypeScript checker's problems of every file of the project, as the editor would give them. */
export function checkerProblems(folder: string): EditorProblem[] {
  const program = ts.createProgram(sourceFiles(folder), OPTIONS);
  const out: EditorProblem[] = [];
  for (const diagnostic of ts.getPreEmitDiagnostics(program)) {
    const file = diagnostic.file;
    if (file === undefined || diagnostic.start === undefined) {
      continue;
    }
    const where = file.getLineAndCharacterOfPosition(diagnostic.start);
    out.push({
      absolute: path.resolve(file.fileName),
      line: where.line,
      character: where.character,
      severity: SEVERITY[diagnostic.category],
      source: "ts",
      code: String(diagnostic.code),
      message: ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
    });
  }
  return out;
}

/** Which files the played editor checks: those it has open, or the whole project. */
export type ProblemsScope = "open" | "project";

/**
 * The played editor's problems for one run: `opened` holds the files the agent edited (the bench
 * adds each file it applies an edit to); the editor reports at once, there is nothing to wait for.
 */
export function benchProblemSource(
  folder: string,
  scope: ProblemsScope,
  opened: ReadonlySet<string>,
): ProblemSource {
  const checked = (absolute: string): boolean => scope === "project" || opened.has(absolute);
  return {
    ofFile: (absolute) =>
      checked(absolute)
        ? checkerProblems(folder).filter((problem) => problem.absolute === absolute)
        : [],
    all: () => checkerProblems(folder).filter((problem) => checked(problem.absolute)),
    checked: () => (scope === "project" ? sourceFiles(folder) : [...opened]),
    nextReport: () => Promise.resolve("reported"),
  };
}

export type ProblemsScore = "right" | "partial" | "wrong";

/**
 * What the files show after the task: the function takes and uses the rate, and the checker
 * reports no error anywhere in the project.
 */
export function checkProblemsProject(
  files: Readonly<Record<string, string>>,
  errors: number,
): { score: ProblemsScore; met: string[]; missed: string[] } {
  const price = files["src/price.ts"] ?? "";
  const signature = /export function linePrice\(([^)]*)\)/.exec(price)?.[1] ?? "";
  const requirements: [string, boolean][] = [
    ["taxRate parameter", /\btaxRate\s*\??\s*:\s*number/.test(signature)],
    ["taxRate used", /1\s*\+\s*taxRate/.test(price)],
    ["no error left", errors === 0],
    [
      "callers pass the rate",
      ["src/price.ts", "src/cart.ts", "src/report.ts"].every((name) =>
        callArguments(files[name] ?? "").every((count) => count === 3),
      ) &&
        ["src/price.ts", "src/cart.ts", "src/report.ts"].every(
          (name) => callArguments(files[name] ?? "").length > 0,
        ),
    ],
  ];
  const met = requirements.filter(([, ok]) => ok).map(([label]) => label);
  const missed = requirements.filter(([, ok]) => !ok).map(([label]) => label);
  const changed = met.includes("taxRate parameter") && met.includes("taxRate used");
  return {
    score: missed.length === 0 ? "right" : changed ? "partial" : "wrong",
    met,
    missed,
  };
}

/**
 * The number of arguments of each call to `linePrice` in a text (its definition left out): the
 * commas at the top level of the parentheses, plus one.
 */
export function callArguments(text: string): number[] {
  const counts: number[] = [];
  for (const match of text.matchAll(/(?<!function )\blinePrice\(/g)) {
    let depth = 1;
    let commas = 0;
    let empty = true;
    for (let at = (match.index ?? 0) + match[0].length; at < text.length && depth > 0; at += 1) {
      const char = text[at];
      if (char === "(" || char === "[" || char === "{") {
        depth += 1;
      } else if (char === ")" || char === "]" || char === "}") {
        depth -= 1;
      } else if (char === "," && depth === 1) {
        commas += 1;
      }
      if (depth > 0 && char !== undefined && char.trim() !== "") {
        empty = false;
      }
    }
    counts.push(empty ? 0 : commas + 1);
  }
  return counts;
}

/** Reads the task's files back from its folder (a missing file reads as empty). */
export function readProblemsProject(folder: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of Object.keys(PROBLEMS_PROJECT)) {
    try {
      out[name] = readFileSync(path.join(folder, name), "utf8");
    } catch {
      out[name] = "";
    }
  }
  return out;
}

/** The errors the checker reports in the whole project now. */
export function projectErrors(folder: string): number {
  return checkerProblems(folder).filter((problem) => problem.severity === "error").length;
}

/**
 * Owed to the server (`docs/handoffs/SERVER.md` section 18.2): whether an answer's text starts with
 * the model's reasoning written as text ("We need to...", "The user wants..."), judged on its first
 * words only; the bench keeps the step and never the text.
 */
export function startsWithReasoning(text: string): boolean {
  return /^\s*(we need to|we should|we have to|we must|we can|we'll|let's|let me|i need to|need to|the user (wants|asks|asked|is asking)|ok(ay)?,? (so|we|let))/i.test(
    text,
  );
}
