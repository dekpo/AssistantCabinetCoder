/**
 * Lot P4c (D-067): the problems the editor reports (its diagnostics: errors, warnings,
 * information and hints), as the model reads them. Pure: the editor's side is a `ProblemSource`
 * given by the adapter (`extension`); the bench and the tests play one.
 *
 * Every problem is content (its message, its file, its code): it goes to the model and, for
 * **Fix with**, to the composer, never to the log, which carries counts only. The text the model
 * reads says where it comes from ("reported by the editor") and is neutral about who the user is: a
 * guard test sits beside it.
 *
 * Measured on VS Code 1.149.0 (its TypeScript service): the editor checks the files it has open,
 * not the whole project, unless the user turns on the service's project-wide reporting; so "no
 * problem" is never claimed for a file without saying so.
 */
import { resolvePath, type WorkspaceFs } from "./workspace";

/** The editor's severities, from the most serious (`vscode.DiagnosticSeverity`, 0 to 3). */
export const PROBLEM_SEVERITIES = ["error", "warning", "information", "hint"] as const;
export type ProblemSeverity = (typeof PROBLEM_SEVERITIES)[number];

/** One problem as the editor gives it: an absolute path, a line and a column counted from 0. */
export interface EditorProblem {
  absolute: string;
  line: number;
  character: number;
  severity: ProblemSeverity;
  /** The checker that reported it (`ts`, `eslint`...), when the editor says. */
  source?: string | undefined;
  /** Its code (`2554`, `no-unused-vars`...), when the editor says. */
  code?: string | undefined;
  message: string;
}

/** One problem as the model reads it: a path relative to its workspace folder, lines from 1. */
export interface Problem {
  display: string;
  line: number;
  column: number;
  severity: ProblemSeverity;
  source?: string | undefined;
  code?: string | undefined;
  message: string;
}

/**
 * The editor's problems, read only (the adapter's `languages.getDiagnostics`). Absent in the bench
 * and the tests unless played: the panel then offers no `list_problems` and an edit's result says
 * nothing of problems.
 */
export interface ProblemSource {
  /** The problems the editor reports now for one file (its real absolute path). */
  ofFile(absolute: string): readonly EditorProblem[];
  /** The problems the editor reports now for every file it has checked. */
  all(): readonly EditorProblem[];
  /**
   * The real absolute paths of the files the editor has open, the only ones it is sure to check
   * (the human test of 8 December 2026: a file not open shows no problem, whatever it holds).
   */
  checked(): readonly string[];
  /**
   * Resolves once the editor has reported on this file and then stayed quiet for `settleMs`, or
   * after `maxMs`, or at once when `signal` aborts: `reported` when a report came, else `quiet`.
   */
  nextReport(
    absolute: string,
    settleMs: number,
    maxMs: number,
    signal?: AbortSignal,
  ): Promise<"reported" | "quiet">;
}

/**
 * How long an applied edit waits for the editor's report on its file, at most, and the quiet time
 * after the last report that ends the wait sooner (the TypeScript service reports a file's syntax,
 * then its types, a moment apart). Stop ends the wait at once.
 */
export const PROBLEMS_WAIT_MS = 3000;
export const PROBLEMS_SETTLE_MS = 400;

/**
 * The wait of `ProblemSource.nextReport`, apart from the editor: `watch` calls its listener at
 * every report on the file and returns what stops it. Resolves `reported` once a report came and
 * `settleMs` passed without another, `quiet` after `maxMs` without any, and at once when `signal`
 * aborts (with what was seen so far).
 */
export function waitForQuiet(
  watch: (listener: () => void) => () => void,
  settleMs: number,
  maxMs: number,
  signal?: AbortSignal,
): Promise<"reported" | "quiet"> {
  return new Promise((resolve) => {
    let reported = false;
    let settle: ReturnType<typeof setTimeout> | undefined;
    let done = false;
    const finish = (): void => {
      if (done) {
        return;
      }
      done = true;
      clearTimeout(limit);
      if (settle !== undefined) {
        clearTimeout(settle);
      }
      stop();
      signal?.removeEventListener("abort", finish);
      resolve(reported ? "reported" : "quiet");
    };
    const limit = setTimeout(finish, Math.max(0, maxMs));
    const stop = watch(() => {
      reported = true;
      if (settle !== undefined) {
        clearTimeout(settle);
      }
      settle = setTimeout(finish, Math.max(0, settleMs));
    });
    if (signal?.aborted === true) {
      finish();
      return;
    }
    signal?.addEventListener("abort", finish, { once: true });
  });
}

/** The most problems one result lists, and the longest message kept of one problem. */
export const MAX_PROBLEMS = 50;
export const MAX_EDIT_PROBLEMS = 10;
export const MAX_PROBLEM_MESSAGE_CHARS = 300;

/** Which severities a list keeps: `error` only, `warning` (errors and warnings), or `all`. */
export const PROBLEM_FILTERS = ["error", "warning", "all"] as const;
export type ProblemFilter = (typeof PROBLEM_FILTERS)[number];

export function isProblemFilter(value: unknown): value is ProblemFilter {
  return typeof value === "string" && (PROBLEM_FILTERS as readonly string[]).includes(value);
}

function rank(severity: ProblemSeverity): number {
  return PROBLEM_SEVERITIES.indexOf(severity);
}

/** Whether a problem passes a filter. */
export function keeps(filter: ProblemFilter, severity: ProblemSeverity): boolean {
  return filter === "all" || rank(severity) <= rank(filter);
}

/** Errors first, then warnings, information and hints; within each, by file, line and column. */
export function sortProblems(problems: readonly Problem[]): Problem[] {
  return [...problems].sort(
    (a, b) =>
      rank(a.severity) - rank(b.severity) ||
      (a.display < b.display ? -1 : a.display > b.display ? 1 : 0) ||
      a.line - b.line ||
      a.column - b.column,
  );
}

/** One line of text: newlines and runs of spaces of a message folded, cut to a fixed length. */
function oneLine(text: string, max: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max)}...` : flat;
}

/** `src/main.ts:4:15 error: Expected 3 arguments, but got 2. [ts 2554]` */
export function problemLine(problem: Problem): string {
  const origin = [problem.source, problem.code].filter(
    (part): part is string => typeof part === "string" && part.trim() !== "",
  );
  const tag = origin.length === 0 ? "" : ` [${oneLine(origin.join(" "), 80)}]`;
  return `${problem.display}:${problem.line}:${problem.column} ${problem.severity}: ${oneLine(problem.message, MAX_PROBLEM_MESSAGE_CHARS)}${tag}`;
}

/** How many problems of each severity, in words: `2 errors, 1 warning`. */
export function countText(problems: readonly Problem[]): string {
  const words: Record<ProblemSeverity, [string, string]> = {
    error: ["error", "errors"],
    warning: ["warning", "warnings"],
    information: ["information", "information"],
    hint: ["hint", "hints"],
  };
  const parts: string[] = [];
  for (const severity of PROBLEM_SEVERITIES) {
    const count = problems.filter((problem) => problem.severity === severity).length;
    if (count > 0) {
      const [one, many] = words[severity];
      parts.push(count === 1 ? `1 ${one}` : `${count} ${many}`);
    }
  }
  return parts.length === 0 ? "no problem" : parts.join(", ");
}

/**
 * The lines of a sorted list, at most `max` of them and at most `maxChars` characters, then one
 * line that says how many were left out and how to see them.
 */
export function boundedLines(
  sorted: readonly Problem[],
  max: number,
  maxChars: number | undefined,
  more: string,
): string[] {
  const lines: string[] = [];
  let chars = 0;
  for (const problem of sorted) {
    const line = problemLine(problem);
    if (lines.length >= max || (maxChars !== undefined && chars + line.length + 1 > maxChars)) {
      break;
    }
    lines.push(line);
    chars += line.length + 1;
  }
  const left = sorted.length - lines.length;
  if (left > 0) {
    lines.push(
      `[${left === 1 ? "1 more problem is" : `${left} more problems are`} not listed: ${more}]`,
    );
  }
  return lines;
}

/**
 * The editor's problems that lie inside the workspace, with their paths as the model writes them;
 * a problem of a file outside every folder, or of a file that no longer exists, is left out.
 */
export async function inWorkspace(
  fs: WorkspaceFs,
  roots: readonly string[],
  problems: readonly EditorProblem[],
): Promise<Problem[]> {
  const displays = new Map<string, string | undefined>();
  const out: Problem[] = [];
  for (const problem of problems) {
    if (!displays.has(problem.absolute)) {
      try {
        displays.set(problem.absolute, (await resolvePath(fs, roots, problem.absolute)).display);
      } catch {
        displays.set(problem.absolute, undefined);
      }
    }
    const display = displays.get(problem.absolute);
    if (display === undefined) {
      continue;
    }
    out.push({
      display,
      line: Math.max(0, Math.floor(problem.line)) + 1,
      column: Math.max(0, Math.floor(problem.character)) + 1,
      severity: problem.severity,
      ...(problem.source === undefined ? {} : { source: problem.source }),
      ...(problem.code === undefined ? {} : { code: problem.code }),
      message: problem.message,
    });
  }
  return out;
}

/** Whether a problem's file lies in a folder of the workspace (`.` is the whole project). */
export function isUnder(display: string, folder: string): boolean {
  return folder === "." || display === folder || display.startsWith(`${folder}/`);
}

/**
 * What a listing of a folder says of the files the editor did not check, after naming the ones it
 * did (the human test of 8 December 2026: `coder-medium` read "no problem" as "nothing is wrong"
 * while two files it never opened no longer compiled).
 */
export const PROBLEMS_SCOPE_NOTE =
  "Files that are not open were not checked: their problems are unknown, not absent. To find what uses a name or a signature you changed, search it with search_text and read those files.";

/** The most open files a listing names; the others are counted. */
export const MAX_CHECKED_NAMES = 20;

/** Where a listing looked: one file or a folder, and the open files there (their displays). */
export interface CheckedScope {
  readonly file: boolean;
  readonly checked: readonly string[];
}

/** The displays of the open files that lie inside the workspace, sorted, each once. */
export async function checkedIn(
  fs: WorkspaceFs,
  roots: readonly string[],
  absolutes: readonly string[],
): Promise<string[]> {
  const found = await inWorkspace(
    fs,
    roots,
    [...new Set(absolutes)].map((absolute) => ({
      absolute,
      line: 0,
      character: 0,
      severity: "hint" as const,
      message: "",
    })),
  );
  return [...new Set(found.map((problem) => problem.display))].sort();
}

/** What a listing says of the files the editor checked in `where`; empty for an open file. */
export function scopeText(where: string, scope: CheckedScope): string {
  if (scope.file) {
    return scope.checked.includes(where)
      ? ""
      : `The editor has not checked ${where}: it is not open, so its problems are unknown, not absent.`;
  }
  const place = where === "." ? "the project" : where;
  const count = scope.checked.length;
  if (count === 0) {
    return `The editor has no file of ${place} open, so it checked none. ${PROBLEMS_SCOPE_NOTE}`;
  }
  const named = scope.checked.slice(0, MAX_CHECKED_NAMES).join(", ");
  const rest = count - MAX_CHECKED_NAMES;
  const names = rest > 0 ? `${named} and ${rest} more` : named;
  const files = count === 1 ? "the 1 file" : `the ${count} files`;
  return `The editor checked only ${files} of ${place} it has open: ${names}. ${PROBLEMS_SCOPE_NOTE}`;
}

/**
 * The result of `list_problems`: the problems of `where` (a file, a folder or `.`) the filter
 * keeps, errors first, bounded, then which files the editor checked there.
 */
export function listingText(
  where: string,
  problems: readonly Problem[],
  filter: ProblemFilter,
  maxChars: number | undefined,
  scope: CheckedScope,
): string {
  const kept = sortProblems(problems.filter((problem) => keeps(filter, problem.severity)));
  const place = where === "." ? "the project" : where;
  const which =
    filter === "error" ? "errors" : filter === "warning" ? "errors and warnings" : "problems";
  const checked = scopeText(where, scope);
  if (kept.length === 0) {
    if (scope.file && checked !== "") {
      return checked;
    }
    return checked === ""
      ? `The editor reports no ${which} in ${place}.`
      : `The editor reports no ${which} in ${place}. ${checked}`;
  }
  const header = `Problems reported by the editor in ${place} (${countText(kept)}):`;
  const room =
    maxChars === undefined
      ? undefined
      : Math.max(0, maxChars - header.length - checked.length - 400);
  return [
    header,
    ...boundedLines(
      kept,
      MAX_PROBLEMS,
      room,
      "call list_problems for one file or folder, or with severity error.",
    ),
    ...(checked === "" ? [] : [`[${checked}]`]),
  ].join("\n");
}

/**
 * Lot P4c: what an applied edit's result adds about its file: the errors the editor now reports
 * there (at most `MAX_EDIT_PROBLEMS`), and how many warnings it leaves unlisted; nothing when the
 * file has neither (D-067: "no problem" would be a claim nobody verified, the editor may have no
 * checker for that language).
 */
export function afterEditText(display: string, problems: readonly Problem[]): string {
  const errors = sortProblems(problems.filter((problem) => problem.severity === "error"));
  const warnings = problems.filter((problem) => problem.severity === "warning").length;
  if (errors.length === 0 && warnings === 0) {
    return "";
  }
  const warned =
    warnings === 0
      ? ""
      : ` ${warnings === 1 ? "1 warning is" : `${warnings} warnings are`} not listed: list_problems shows ${warnings === 1 ? "it" : "them"}.`;
  if (errors.length === 0) {
    return `${PROBLEMS_AFTER_EDIT_LEAD} ${display}: no error.${warned}`;
  }
  return [
    `${PROBLEMS_AFTER_EDIT_LEAD} ${display}: ${countText(errors)}.${warned}`,
    ...boundedLines(errors, MAX_EDIT_PROBLEMS, undefined, "list_problems shows them."),
  ].join("\n");
}

/** The words that start what an edit's result says of the editor's problems. */
export const PROBLEMS_AFTER_EDIT_LEAD = "After this edit the editor reports in";

/**
 * Lot P4c, **Fix with Cabinet Coder**: the problems of the quick fix the user chose, read from the
 * command's arguments. The command is hidden from the palette, but anything may run a command: only
 * an array of problems of the editor's shape is taken, at most `MAX_EDIT_PROBLEMS`; anything else
 * gives an empty list (the command then does nothing).
 */
export function fixArguments(value: unknown): EditorProblem[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const out: EditorProblem[] = [];
  for (const item of value.slice(0, MAX_EDIT_PROBLEMS)) {
    if (typeof item !== "object" || item === null) {
      return [];
    }
    const entry = item as Record<string, unknown>;
    const { absolute, line, character, severity, message } = entry;
    if (
      typeof absolute !== "string" ||
      absolute === "" ||
      typeof line !== "number" ||
      !Number.isInteger(line) ||
      line < 0 ||
      typeof character !== "number" ||
      !Number.isInteger(character) ||
      character < 0 ||
      typeof severity !== "string" ||
      !(PROBLEM_SEVERITIES as readonly string[]).includes(severity) ||
      typeof message !== "string"
    ) {
      return [];
    }
    out.push({ absolute, line, character, severity: severity as ProblemSeverity, message });
  }
  return out;
}

/**
 * The problem **Fix with** names in the composer: the most serious, then the first in the file.
 */
export function problemToFix(problems: readonly EditorProblem[]): EditorProblem | undefined {
  return [...problems].sort(
    (a, b) => rank(a.severity) - rank(b.severity) || a.line - b.line || a.character - b.character,
  )[0];
}

/** The problem's message on one line, bounded. */
export function fixMessage(problem: EditorProblem): string {
  return oneLine(problem.message, MAX_PROBLEM_MESSAGE_CHARS);
}

/** The reference's own words (screenshot 9, 8 December 2026: "Fix this problem in @src/main.ts#L4"). */
export const FIX_LEAD = "Fix this problem in";

/**
 * What **Fix with** puts in the composer, as the reference does (screenshot 9): `Fix this problem in
 * @src/main.ts#4`, then the problem on a line of its own, `Problem: <message>`. Two deviations,
 * named (D-067): the line is written `#4`, the panel's reference syntax, not `#L4`; and the problem
 * is a line of the message, not a chip above it, since the composer has no chip of text (both for
 * Lot P4d). Without a reference (a path that cannot be one): `Fix this problem: <message>`.
 */
export function fixComposerText(reference: string | undefined, problem: EditorProblem): string {
  const message = fixMessage(problem);
  if (reference === undefined) {
    return message === "" ? "" : `Fix this problem: ${message}`;
  }
  return message === ""
    ? `${FIX_LEAD} ${reference}`
    : `${FIX_LEAD} ${reference}\nProblem: ${message}`;
}

/**
 * Counts of a list, for the log (`problems=`, `errors=`): never a path, a message or a code.
 */
export function problemCounts(problems: readonly Problem[]): { problems: number; errors: number } {
  return {
    problems: problems.length,
    errors: problems.filter((problem) => problem.severity === "error").length,
  };
}
