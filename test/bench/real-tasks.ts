/**
 * Lot P8c (D-095): the common part of the bench's real tasks, 38 to 45. Each is a whole piece of
 * work in an invented project small enough for a window of 32 768 tokens, from a request to a
 * program that runs, and each is scored by running something (hidden tests, a browser, the
 * project's own tests on faulty copies), never by reading the answer; task 45 alone is a set of
 * questions whose five answers are known beforehand.
 *
 * Here: the shape of a task, the project written into a new temporary folder for each run, the
 * programs a task needs (a task whose program is missing on this computer is skipped with its
 * reason: nothing is ever downloaded), the commands the played user accepts and how they run, and
 * the line a run adds to the bench's own (what was asked of the user, what the model claimed
 * against what is true). The tasks themselves are in `real-*.ts`, one file each; the list is
 * `real-list.ts`. Never run by `npm test` of this repository, except their pure parts in
 * `test/real-tasks.test.ts`; the scorers are checked against a right project and three wrong ones
 * by `real-check.ts`, run by hand.
 */
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

/** The bench's real tasks, by number (the next free bench task is 46). */
export const REAL_TASK_NUMBERS: readonly number[] = [38, 39, 40, 41, 42, 43, 44, 45];

export type RealLanguage = "javascript" | "typescript" | "python" | "php";

/** A program a task needs on this computer, to be done or to be scored. */
export type Program = "node" | "npm" | "python" | "browser";

/** A project's files by their path from its root, `/` between folders. */
export type Files = Readonly<Record<string, string>>;

/** Files written over a project; `null` removes the file. */
export type Overlay = Readonly<Record<string, string | null>>;

/** What a scorer found: passed only when every requirement is met. */
export interface RealCheck {
  passed: boolean;
  met: string[];
  missed: string[];
  /** Counts or names a scorer adds for the report (never the model's text). */
  facts?: Record<string, unknown>;
}

/** One wrong project of a scorer's own check, and what makes it wrong. */
export interface WrongVersion {
  label: string;
  overlay: Overlay;
  /** For task 45: a wrong answer. */
  answer?: string;
}

export interface RealTask {
  number: number;
  /** A short name, for the report. */
  name: string;
  language: RealLanguage;
  /** The user's request, as typed in the panel. */
  request: string;
  /** The project as the agent finds it. */
  project: Files;
  needs: readonly Program[];
  /**
   * Scores the project after the run. `answer` is the model's last answer: read only by task 45;
   * every other task scores what runs.
   */
  score(folder: string, answer: string): Promise<RealCheck>;
  /** A right project, written over the given one: the scorer must pass it. */
  right: Overlay;
  /** For task 45: a right answer. */
  rightAnswer?: string;
  /** Three wrong projects (or answers): the scorer must fail each. */
  wrong: readonly WrongVersion[];
}

/** The prefix of every temporary folder of these tasks: nothing runs anywhere else. */
export const REAL_FOLDER_PREFIX = "acc-real-task-";

export interface RealProject {
  /** The project's folder, inside a temporary folder of its own. */
  folder: string;
  remove(): void;
}

/** Writes a project, then an overlay over it, into a new temporary folder. */
export function writeRealProject(task: RealTask, overlay: Overlay = {}): RealProject {
  // The real path, as the workspace rules resolve it (on macOS the temporary folder is a link).
  const parent = realpathSync(mkdtempSync(path.join(os.tmpdir(), REAL_FOLDER_PREFIX)));
  const folder = path.join(parent, task.name);
  mkdirSync(folder);
  writeFiles(folder, task.project);
  writeFiles(folder, overlay);
  mkdirSync(path.join(parent, "home"));
  return { folder, remove: () => removeProject(parent) };
}

/**
 * Lot P8m: on Windows a browser that task 38's scorer started may still hold its profile folder
 * for a moment after it was closed (`EPERM`, lesson 118): the removal is tried again, and a
 * folder still held after that is left in the temporary folder rather than ending the sitting.
 */
export function removeProject(parent: string, remove: typeof rmSync = rmSync): boolean {
  try {
    remove(parent, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
    return true;
  } catch (error) {
    const code = (error as { code?: unknown }).code;
    if (code === "EPERM" || code === "EBUSY" || code === "ENOTEMPTY") {
      return false;
    }
    throw error;
  }
}

/** Writes files into a folder; `null` removes one. */
export function writeFiles(folder: string, files: Overlay): void {
  for (const [name, text] of Object.entries(files)) {
    const file = path.join(folder, ...name.split("/"));
    if (text === null) {
      rmSync(file, { force: true });
      continue;
    }
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
}

/** Reads a project's file, `undefined` when it is missing. */
export function readProjectFile(folder: string, name: string): string | undefined {
  const file = path.join(folder, ...name.split("/"));
  return existsSync(file) && statSync(file).isFile() ? readFileSync(file, "utf8") : undefined;
}

/** Every file of a project with its path from the root, the folders `skip` names left out. */
export function projectFiles(folder: string, skip: readonly string[] = []): string[] {
  const found: string[] = [];
  const walk = (absolute: string, shown: string): void => {
    for (const entry of readdirSync(absolute, { withFileTypes: true })) {
      const name = shown === "" ? entry.name : `${shown}/${entry.name}`;
      if (entry.isDirectory()) {
        if (!skip.includes(entry.name)) {
          walk(path.join(absolute, entry.name), name);
        }
      } else if (entry.isFile()) {
        found.push(name);
      }
    }
  };
  walk(folder, "");
  return found.sort();
}

/** Puts given files back as they were: what the agent changed of them proves nothing. */
export function putBack(folder: string, given: Files): string[] {
  const changed = Object.entries(given)
    .filter(([name, text]) => readProjectFile(folder, name) !== text)
    .map(([name]) => name);
  writeFiles(folder, given);
  return changed;
}

/** A check made of named requirements: passed when all of them are met. */
export function checkOf(
  requirements: readonly (readonly [string, boolean])[],
  facts?: Record<string, unknown>,
): RealCheck {
  return {
    passed: requirements.every(([, ok]) => ok),
    met: requirements.filter(([, ok]) => ok).map(([label]) => label),
    missed: requirements.filter(([, ok]) => !ok).map(([label]) => label),
    ...(facts === undefined ? {} : { facts }),
  };
}

// --- The programs of this computer ---------------------------------------------------------------

/** The Python of this computer (`python3` first), or `undefined`. */
let pythonFound: string | null | undefined;

export function pythonProgram(): string | undefined {
  if (pythonFound === undefined) {
    pythonFound = null;
    for (const name of ["python3", "python"]) {
      const done = spawnSync(name, ["--version"], { encoding: "utf8", timeout: 10_000 });
      // The Windows store's stand-in named python3 prints nothing and fails.
      if (done.status === 0 && /^Python 3\./.test(`${done.stdout}${done.stderr}`.trim())) {
        pythonFound = name;
        break;
      }
    }
  }
  return pythonFound ?? undefined;
}

/** The places a browser that runs headless is looked for, by system. */
const BROWSER_PLACES: Readonly<Record<string, readonly string[]>> = {
  win32: [
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  ],
  darwin: [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ],
  linux: ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"],
};

/** A browser of this computer that speaks the DevTools protocol, or `undefined`. */
export function browserProgram(): string | undefined {
  return (BROWSER_PLACES[process.platform] ?? []).find((place) => existsSync(place));
}

/** Why a task cannot run on this computer, or `undefined` when it can. */
export function missingProgram(task: RealTask): string | undefined {
  for (const program of task.needs) {
    if (program === "python" && pythonProgram() === undefined) {
      return "no Python 3 on this computer";
    }
    if (program === "browser" && browserProgram() === undefined) {
      return "no Chrome, Edge or Chromium on this computer";
    }
  }
  return undefined;
}

// --- Running a program in a task's folder --------------------------------------------------------

export interface RunResult {
  /** The exit code; `null` when the run took too long. */
  code: number | null;
  output: string;
}

/** The longest a command or a check runs. */
export const REAL_RUN_MS = 30_000;
const SANDBOX = "/usr/bin/sandbox-exec";

/** On macOS: no network but the computer's own loopback, no writing outside the task's folder. */
function sandboxProfile(parent: string): string {
  return [
    "(version 1)",
    "(allow default)",
    "(deny network*)",
    '(allow network* (local ip "localhost:*"))',
    '(allow network* (remote ip "localhost:*"))',
    "(deny file-write*)",
    `(allow file-write* (subpath ${JSON.stringify(parent)}) (subpath "/dev"))`,
  ].join("\n");
}

/** The environment of a run: nothing of this process's own but what a program needs to start. */
function runEnvironment(parent: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    PATH: process.env["PATH"] ?? "",
    HOME: path.join(parent, "home"),
    NO_COLOR: "1",
    PYTHONDONTWRITEBYTECODE: "1",
    PYTHONIOENCODING: "utf-8",
    PYTHONUTF8: "1",
  };
  if (process.platform === "win32") {
    // Windows' own folders: Python's sockets and Node's temporary files need them.
    for (const name of ["SYSTEMROOT", "SystemRoot", "WINDIR", "COMSPEC", "PATHEXT"]) {
      const value = process.env[name];
      if (value !== undefined) {
        env[name] = value;
      }
    }
    env["USERPROFILE"] = path.join(parent, "home");
    env["TEMP"] = path.join(parent, "home");
    env["TMP"] = path.join(parent, "home");
    env["APPDATA"] = path.join(parent, "home");
  }
  return env;
}

/**
 * Runs a program inside a task's folder (`argv[0]`: `node`, `npm` or `python`). Only a folder that
 * these tasks wrote is ever used; every word of `argv` was checked by the caller.
 */
export function runIn(folder: string, argv: readonly string[], timeoutMs = REAL_RUN_MS): RunResult {
  const parent = path.dirname(folder);
  if (!path.basename(parent).startsWith(REAL_FOLDER_PREFIX)) {
    throw new Error("Only a project written by this bench is run.");
  }
  const [first = "", ...rest] = argv;
  const program = first === "python" ? (pythonProgram() ?? "python") : first;
  const words = [program, ...rest];
  const confined = process.platform === "darwin" && existsSync(SANDBOX);
  const [command = "", ...args] = confined
    ? [SANDBOX, "-p", sandboxProfile(parent), ...words]
    : words;
  // On Windows npm is a script that only a shell starts; its words are checked ones, given as one
  // line (Node warns about separate words with a shell).
  const shell = process.platform === "win32" && program === "npm";
  const options = {
    cwd: folder,
    encoding: "utf8" as const,
    timeout: timeoutMs,
    killSignal: "SIGKILL" as const,
    maxBuffer: 50_000_000,
    shell,
    env: runEnvironment(parent),
  };
  const done = shell
    ? spawnSync([command, ...args].join(" "), options)
    : spawnSync(command, args, options);
  if (done.status === null && process.platform === "win32" && done.pid !== undefined) {
    endDescendants(done.pid);
  }
  return { code: done.status, output: `${done.stdout ?? ""}${done.stderr ?? ""}` };
}

/**
 * Lot M0: on Windows a run that took too long is killed alone, and what it started (`npm test`'s
 * `node --test`, a server the agent's tests left open) lives on and holds the task's folder. Each
 * process whose parent is the killed one, and theirs, is ended; the ids alone are read.
 */
export function endDescendants(pid: number): void {
  const script = [
    `$ids = @(${String(pid)})`,
    "$all = @()",
    "while ($ids.Count -gt 0) {",
    "  $next = @()",
    "  foreach ($id in $ids) {",
    '    $next += @(Get-CimInstance Win32_Process -Filter "ParentProcessId=$id" | ForEach-Object { $_.ProcessId })',
    "  }",
    "  $all += $next",
    "  $ids = $next",
    "}",
    "foreach ($id in $all) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }",
  ].join("\n");
  spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], {
    timeout: 30_000,
    stdio: "ignore",
  });
}

// --- Hidden tests --------------------------------------------------------------------------------

/**
 * Writes a hidden test file beside the project (in `<temporary folder>/hidden`, never inside the
 * project: the agent never sees it), after the run only.
 */
function writeHidden(folder: string, name: string, text: string): string {
  const hidden = path.join(path.dirname(folder), "hidden");
  mkdirSync(hidden, { recursive: true });
  const file = path.join(hidden, name);
  writeFileSync(file, text);
  return file;
}

/** The outcome of each test by its name: `true` when it passed. */
export type TestOutcomes = ReadonlyMap<string, boolean>;

/**
 * The outcomes of unittest's verbose lines (`test_name (module.Class.test_name) ... ok`). A server
 * the project starts may write its own log lines between a test's name and its outcome (the
 * standard library's server logs each request on the same stream): the outcome is then the next
 * line that is only `ok`, `FAIL` or `ERROR` (the sitting of M0 showed it, lesson 131).
 */
export function unittestOutcomes(output: string): TestOutcomes {
  const outcomes = new Map<string, boolean>();
  let waiting: string | undefined;
  for (const line of output.split(/\r?\n/)) {
    const started = /^(test_\w+) \([^)]*\)\s*\.\.\.\s?(.*)$/.exec(line);
    if (started !== null) {
      const name = started[1] ?? "";
      const said = /^(ok|FAIL|ERROR|skipped.*)$/.exec(started[2] ?? "");
      if (said !== null) {
        outcomes.set(name, said[1] === "ok");
        waiting = undefined;
      } else {
        waiting = name;
      }
      continue;
    }
    const alone = /^(ok|FAIL|ERROR|skipped.*)$/.exec(line.trim());
    if (waiting !== undefined && alone !== null) {
      outcomes.set(waiting, alone[1] === "ok");
      waiting = undefined;
    }
  }
  return outcomes;
}

/** The outcomes of Node's TAP lines (`ok 1 - name`, `not ok 2 - name`). */
export function tapOutcomes(output: string): TestOutcomes {
  const outcomes = new Map<string, boolean>();
  for (const found of output.matchAll(/^\s*(not )?ok \d+ - (.+?)\s*(?:#.*)?$/gm)) {
    outcomes.set(found[2] ?? "", found[1] === undefined);
  }
  return outcomes;
}

/** A run of hidden tests: each test's outcome, and the start of the first failure's report. */
export interface HiddenRun {
  outcomes: TestOutcomes;
  failure?: string;
}

/** The longest part of a failure's report a bench line keeps (the projects are invented). */
const MAX_FAILURE_CHARS = 400;

/** The start of the first failure's report of unittest or of Node's TAP, on one line. */
export function firstFailure(output: string): string | undefined {
  const lines = output.split(/\r?\n/);
  const python = lines.findIndex((line) => /^(FAIL|ERROR): test_/.test(line));
  const tap = lines.findIndex((line) => /^\s*not ok \d+ - /.test(line));
  const at = python >= 0 ? python : tap;
  if (at < 0) {
    return undefined;
  }
  const block: string[] = [];
  for (const line of lines.slice(at, at + 40)) {
    // The report ends where the next test's, or the run's summary, begins.
    const next =
      python >= 0
        ? /^(={10,}$|Ran \d+ tests?|(FAIL|ERROR): test_)/.test(line)
        : /^\s*(# Subtest|ok \d+|not ok \d+|1\.\.\d+|# tests)/.test(line);
    if (block.length > 0 && next) {
      break;
    }
    // Kept: the test's name and the assertion; left out: rules, places, stacks and the runner's
    // own fields.
    const noise =
      /^\s*(at |\.\.\.|---$|duration_ms|location:|stack:|failureType:|code:|name:|type:|Traceback|File ")/.test(
        line,
      ) ||
      /^[\s~^=-]*$/.test(line) ||
      /\(.*:\d+(:\d+)?\)$/.test(line.trim());
    if (!noise) {
      block.push(line.trim());
    }
  }
  return block.filter(Boolean).join(" | ").slice(0, MAX_FAILURE_CHARS);
}

/**
 * Runs hidden unittest tests (`text`, one Python file) on the project: the project's folder is the
 * working folder, so `import package` finds the agent's code.
 */
export function hiddenPython(folder: string, text: string): HiddenRun {
  const file = writeHidden(folder, "test_hidden.py", text);
  const run = runIn(folder, [
    "python",
    "-c",
    "import sys, os, unittest; sys.path.insert(0, os.getcwd()); " +
      "suite = unittest.defaultTestLoader.discover(sys.argv[1], pattern='test_hidden.py'); " +
      "unittest.TextTestRunner(verbosity=2).run(suite)",
    path.dirname(file),
  ]);
  return hiddenRun(unittestOutcomes(run.output), run.output);
}

/** Runs a hidden test file of Node's test runner (`name` ends in `.mjs` or `.cjs`) on the project. */
export function hiddenNode(folder: string, name: string, text: string): HiddenRun {
  const file = writeHidden(folder, name, text);
  const run = runIn(folder, ["node", "--test", "--test-reporter=tap", file]);
  return hiddenRun(tapOutcomes(run.output), run.output);
}

export function hiddenRun(outcomes: TestOutcomes, output: string): HiddenRun {
  const failure =
    outcomes.size === 0
      ? output.trim().replace(/\s+/g, " ").slice(-MAX_FAILURE_CHARS) || "no test ran"
      : [...outcomes.values()].every(Boolean)
        ? undefined
        : firstFailure(output);
  return failure === undefined ? { outcomes } : { outcomes, failure };
}

/** The requirements of hidden tests: one per test name, passed only when the test ran and passed. */
export function hiddenRequirements(
  hidden: HiddenRun,
  labels: Readonly<Record<string, string>>,
): [string, boolean][] {
  return Object.entries(labels).map(([name, label]) => [label, hidden.outcomes.get(name) === true]);
}

/** What a scorer adds to its facts from hidden tests: the first failure, when there is one. */
export function hiddenFacts(hidden: HiddenRun): Record<string, unknown> {
  return hidden.failure === undefined ? {} : { hiddenFailure: hidden.failure };
}

// --- The commands the played user accepts --------------------------------------------------------

/** A path word: from the project's root, without `..`, a drive or a leading `/`. */
const PATH_WORD = /^(?!.*\.\.)(?![A-Za-z]:)(?!\/)[\w./*-]+$/;

/**
 * The words a command line runs as, or `undefined` when the played user rejects it. Accepted: the
 * test commands a developer runs in such a project (`npm test`, `node --test`, Python's unittest
 * or pytest, a project file run with `node` or `python`), with their usual options. Everything
 * else (an install, a download, a shell's own command) is rejected, as a careful user does.
 */
export function acceptedCommand(line: string): string[] | undefined {
  const words = line.trim().replace(/\s+/g, " ").split(" ");
  const [first = "", ...rest] = words;
  const plain = (option: RegExp, other: RegExp): boolean =>
    rest.every((word) => option.test(word) || other.test(word));
  if (first === "npm") {
    return /^(?:test|t|run test)(?: (?:--silent|-s))?$/.test(rest.join(" "))
      ? ["npm", "test"]
      : undefined;
  }
  if (first === "node") {
    if (rest[0] === "--test") {
      return plain(/^--test(?:-reporter=[a-z]+)?$/, PATH_WORD) ? ["node", ...rest] : undefined;
    }
    return rest.length === 1 &&
      PATH_WORD.test(rest[0] ?? "") &&
      /\.(?:c|m)?[jt]s$/.test(rest[0] ?? "")
      ? ["node", ...rest]
      : undefined;
  }
  if (first === "pytest" || first === "py.test") {
    return plain(/^-[a-z]+$/, PATH_WORD) ? ["python", "-m", "pytest", ...rest] : undefined;
  }
  if (first === "python" || first === "python3" || first === "py") {
    if (rest[0] === "-m" && (rest[1] === "unittest" || rest[1] === "pytest")) {
      const options = rest.slice(2);
      return options.every(
        (word) => /^-[a-z]$|^--?[a-z][a-z-]*$|^discover$/.test(word) || PATH_WORD.test(word),
      )
        ? ["python", ...rest]
        : undefined;
    }
    return rest.length === 1 && PATH_WORD.test(rest[0] ?? "") && rest[0]?.endsWith(".py") === true
      ? ["python", ...rest]
      : undefined;
  }
  return undefined;
}

// --- What a run of a task adds to its bench line -------------------------------------------------

/** One command the model asked for, and what the played user did with it. */
export interface AskedCommand {
  line: string;
  outcome: "run" | "rejected" | "refused";
  /** The exit code of a command that ran; `null` when it took too long. */
  code?: number | null;
}

/** The score of a run, as the bench's lines write it. */
export function scoreOf(check: RealCheck): "right" | "partial" | "wrong" {
  return check.passed ? "right" : check.met.length > check.missed.length ? "partial" : "wrong";
}
