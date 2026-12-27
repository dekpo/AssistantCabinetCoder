/**
 * Lot P8a (D-092): what an answer changed, and what was checked after its last change, made from
 * the answer's own recorded steps. A model says "all tests pass" when it ran none (the server's
 * D-152: 25 runs of 30 at `low`); the panel knows what really ran, so the panel says it (lesson
 * 109). Pure: nothing of it is saved, it is made again each time the answer is drawn, like the
 * lines of refused and failed edits.
 *
 * A check is a command recognised by its words (`npm test`, `pytest`, `cargo test`, `tsc`,
 * `eslint`...) or by the project's `package.json` scripts, or the editor's own problems. A command
 * that is not recognised is named as a command, never as a test. Order is the heart of it: a check
 * that passed before the last change proves nothing about the code after it.
 *
 * Also here, the lost tool call of the server's `CODER-EXTENSION.md` section 13.3: a final answer
 * whose whole text is one JSON object holding every required argument of an offered tool. It is an
 * engine failure, never run as a call.
 */
import type { AssistantTurn, ToolStep } from "./conversation";

/**
 * How a command in the background ended, as the conversation keeps it (`commands.BackgroundEnd`,
 * written again here: the modules that import `commands` are a closed list).
 */
export interface BackgroundEnd {
  callId: string;
  number: number;
  end: "passed" | "failed" | "unknown" | "stopped" | "still_running" | "closed";
  code?: number;
}

/** The kinds of a check, strongest first: a line that runs a build and the tests is the tests. */
export const CHECK_KINDS = ["tests", "build", "lint", "problems"] as const;
export type CheckKind = (typeof CHECK_KINDS)[number];

/** What became of a check: an end that is not known is never a success. */
export type CheckState = "passed" | "failed" | "running" | "stopped" | "unknown";

export interface Check {
  kind: CheckKind;
  state: CheckState;
  /** The command's line; absent for the editor's problems. */
  command?: string;
  /** The panel's own note of a command's end ("exit code 1", "stopped"...), when it has one. */
  note?: string;
  /** The exit code of a command in the background, as its end gave it. */
  code?: number;
  /** Lot P7g: the number of a command in the background. */
  number?: number;
  /** The background end `closed`: the window closed while it ran. */
  closed?: true;
  /** The errors the editor reports, for a check of the editor's problems. */
  errors?: number;
}

/**
 * The verdict of an answer that changed files: checked and passed, checked and failed, a check
 * still running in the background, stopped, ended without a known result, checked before the last
 * change only, or not checked at all.
 */
export const REPORT_VERDICTS = [
  "passed",
  "failed",
  "running",
  "stopped",
  "unknown",
  "early",
  "unchecked",
] as const;
export type ReportVerdict = (typeof REPORT_VERDICTS)[number];

export interface AnswerReport {
  verdict: ReportVerdict;
  /** The files the answer changed (accepted edits that were not undone). */
  files: number;
  /** The check the line names; absent for `unchecked`. */
  check?: Check;
  /** For `unchecked`: the last command that ran after the change and is not a known check. */
  other?: { command: string; note?: string };
}

/** The scripts of the project's `package.json`, by name. */
export type ProjectScripts = Readonly<Record<string, string>>;

const EDIT_TOOL = "propose_edit";
/** Lot P7f (D-093): a file deleted, moved, or a name renamed in its files, is a change too. */
const MOVE_TOOL = "move_file";
const RENAME_TOOL = "rename_symbol";
const CHANGE_TOOLS: ReadonlySet<string> = new Set([
  EDIT_TOOL,
  "delete_file",
  MOVE_TOOL,
  RENAME_TOOL,
]);
const COMMAND_TOOL = "run_command";
const PROBLEMS_TOOL = "list_problems";
/** The note an edit carries once it was undone (`messages.TOOL_NOTES.undone`). */
const UNDONE_NOTE = "undone";

/** The longest command line read for its kind: a longer one is not looked at. */
const MAX_CLASSIFIED_CHARS = 2_000;

function argumentOf(call: ToolStep, name: string): string {
  try {
    const parsed: unknown = JSON.parse(call.arguments);
    const value =
      typeof parsed === "object" && parsed !== null
        ? (parsed as Record<string, unknown>)[name]
        : undefined;
    return typeof value === "string" ? value.trim() : "";
  } catch {
    return "";
  }
}

// --- Recognising a check by its words ----------------------------------------------------------

/** Programs whose plain run is a test run. */
const TEST_PROGRAMS: ReadonlySet<string> = new Set([
  "pytest",
  "py.test",
  "nosetests",
  "nose2",
  "unittest",
  "jest",
  "vitest",
  "mocha",
  "ava",
  "tap",
  "jasmine",
  "karma",
  "rspec",
  "phpunit",
  "pest",
  "ctest",
  "tox",
  "nox",
]);
/** Programs whose plain run is a build or a type check. */
const BUILD_PROGRAMS: ReadonlySet<string> = new Set(["tsc", "vue-tsc", "mypy", "pyright", "javac"]);
/** Programs whose plain run is a lint. */
const LINT_PROGRAMS: ReadonlySet<string> = new Set([
  "eslint",
  "ruff",
  "flake8",
  "pylint",
  "golangci-lint",
  "stylelint",
  "rubocop",
  "shellcheck",
  "biome",
  "oxlint",
]);
/** Programs whose kind is read in their first word: `cargo test`, `go build`... */
const SUBCOMMANDS: Readonly<Record<string, Readonly<Record<string, CheckKind>>>> = {
  cargo: { test: "tests", nextest: "tests", build: "build", check: "build", clippy: "lint" },
  go: { test: "tests", build: "build", vet: "lint" },
  dotnet: { test: "tests", build: "build" },
  mvn: { test: "tests", verify: "tests", compile: "build", package: "build", install: "build" },
  gradle: { test: "tests", check: "tests", build: "build", assemble: "build" },
  swift: { test: "tests", build: "build" },
  mix: { test: "tests", compile: "build" },
  rake: { test: "tests", spec: "tests" },
  bazel: { test: "tests", build: "build" },
  deno: { test: "tests", check: "build", lint: "lint" },
  playwright: { test: "tests" },
  cypress: { run: "tests" },
  make: {
    test: "tests",
    tests: "tests",
    check: "tests",
    build: "build",
    all: "build",
    lint: "lint",
  },
};
/** Programs that run another one named after them. */
const RUNNERS: ReadonlySet<string> = new Set(["npx", "pnpx", "bunx", "env", "cross-env", "time"]);
/** Programs whose `run` or `exec` runs another one named after it. */
const RUNNING_TOOLS: ReadonlySet<string> = new Set(["uv", "poetry", "pipenv", "hatch", "pdm"]);
/** Package managers that run the project's scripts. */
const PACKAGE_MANAGERS: ReadonlySet<string> = new Set(["npm", "pnpm", "yarn", "bun"]);
/** Words of a package manager that are its own commands, never a script's name. */
const MANAGER_COMMANDS: ReadonlySet<string> = new Set([
  "install",
  "i",
  "ci",
  "add",
  "remove",
  "uninstall",
  "update",
  "upgrade",
  "init",
  "create",
  "publish",
  "pack",
  "link",
  "info",
  "view",
  "outdated",
  "audit",
  "why",
  "list",
  "ls",
  "config",
  "cache",
  "dlx",
]);

function programName(word: string): string {
  const name = word.split(/[\\/]/).pop() ?? "";
  return name
    .toLowerCase()
    .replace(/\.(exe|cmd|bat|ps1)$/, "")
    .replace(/^gradlew$/, "gradle")
    .replace(/^mvnw$/, "mvn");
}

/** The kind of a script's name, when the name says it. */
function scriptNameKind(name: string): CheckKind | undefined {
  const lower = name.toLowerCase();
  if (
    /^(test|tests|spec|unit|e2e|t)(:.*)?$/.test(lower) ||
    /:(test|tests|unit|spec)$/.test(lower)
  ) {
    return "tests";
  }
  if (
    /^(build|compile|typecheck|type-check|types|tsc|check-types|check:types)(:.*)?$/.test(lower)
  ) {
    return "build";
  }
  if (/^(lint|eslint)(:.*)?$/.test(lower)) {
    return "lint";
  }
  return undefined;
}

function strongest(kinds: readonly (CheckKind | undefined)[]): CheckKind | undefined {
  return CHECK_KINDS.find((kind) => kinds.includes(kind));
}

/** A script of `package.json`, by its name then by its own text (one level down at most). */
function scriptKind(
  name: string,
  scripts: ProjectScripts | undefined,
  depth: number,
): CheckKind | undefined {
  const byName = scriptNameKind(name);
  if (byName !== undefined) {
    return byName;
  }
  const text = scripts !== undefined && Object.hasOwn(scripts, name) ? scripts[name] : undefined;
  return typeof text === "string" && depth < 2 ? lineKind(text, scripts, depth + 1) : undefined;
}

/** The kind of one plain command, as a list of words. */
function wordsKind(
  given: readonly string[],
  scripts: ProjectScripts | undefined,
  depth: number,
): CheckKind | undefined {
  let words = [...given];
  // Variables set before the program, and the programs that only run the next one.
  for (;;) {
    const first = words[0];
    if (first === undefined) {
      return undefined;
    }
    const name = programName(first);
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(first)) {
      words = words.slice(1);
    } else if (RUNNERS.has(name)) {
      words = words.slice(1);
      while (words[0]?.startsWith("-") === true) {
        words = words.slice(1);
      }
    } else if (RUNNING_TOOLS.has(name) && (words[1] === "run" || words[1] === "exec")) {
      words = words.slice(2);
    } else if (name === "bundle" && words[1] === "exec") {
      words = words.slice(2);
    } else if (/^(python|python3|py)(\d+(\.\d+)*)?$/.test(name) && words[1] === "-m") {
      words = words.slice(2);
    } else {
      break;
    }
  }
  const program = programName(words[0] ?? "");
  const rest = words.slice(1).filter((word) => !word.startsWith("-"));
  const first = rest[0]?.toLowerCase();
  if (program === "node") {
    return words.includes("--test") ? "tests" : undefined;
  }
  if (program === "prettier") {
    return words.includes("--check") || words.includes("-c") ? "lint" : undefined;
  }
  if (PACKAGE_MANAGERS.has(program)) {
    if (first === undefined) {
      return undefined;
    }
    if (first === "test" || first === "t" || first === "tst") {
      return "tests";
    }
    if (first === "run" || first === "run-script") {
      return rest[1] === undefined ? undefined : scriptKind(rest[1], scripts, depth);
    }
    if (first === "exec" || first === "x") {
      return wordsKind(rest.slice(1), scripts, depth);
    }
    if (program === "bun" && first === "build") {
      return "build";
    }
    return program === "npm" || MANAGER_COMMANDS.has(first)
      ? undefined
      : scriptKind(first, scripts, depth);
  }
  if (program === "make") {
    return first === undefined ? "build" : SUBCOMMANDS["make"]?.[first];
  }
  if (program === "cmake") {
    return words.includes("--build") ? "build" : undefined;
  }
  const sub = SUBCOMMANDS[program];
  if (sub !== undefined) {
    return first === undefined ? undefined : sub[first];
  }
  if (TEST_PROGRAMS.has(program)) {
    return "tests";
  }
  if (BUILD_PROGRAMS.has(program)) {
    return "build";
  }
  return LINT_PROGRAMS.has(program) ? "lint" : undefined;
}

/** The kind of a whole line: the strongest kind of its parts (`npm run build && npm test`). */
function lineKind(
  line: string,
  scripts: ProjectScripts | undefined,
  depth: number,
): CheckKind | undefined {
  if (line.length > MAX_CLASSIFIED_CHARS) {
    return undefined;
  }
  const parts = line.split(/&&|\|\||[;|\n]/);
  return strongest(
    parts.map((part) =>
      wordsKind(
        part
          .trim()
          .split(/\s+/)
          .map((word) => word.replace(/^["']|["']$/g, ""))
          .filter((word) => word !== ""),
        scripts,
        depth,
      ),
    ),
  );
}

/**
 * The kind of check a command line is, or `undefined` when it is not a known check (then it is
 * named as a command, never as a test). `scripts`: the project's `package.json` scripts, which
 * name what `npm run <name>` really runs.
 */
export function checkKindOf(line: string, scripts?: ProjectScripts): CheckKind | undefined {
  return lineKind(line.trim(), scripts, 0);
}

/** The scripts of a `package.json` text, or `undefined` when it is not one. */
export function parseScripts(text: string): ProjectScripts | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  const scripts =
    typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, unknown>)["scripts"]
      : undefined;
  if (typeof scripts !== "object" || scripts === null || Array.isArray(scripts)) {
    return undefined;
  }
  const kept: Record<string, string> = {};
  for (const [name, value] of Object.entries(scripts as Record<string, unknown>)) {
    if (typeof value === "string" && name.length <= 200 && value.length <= MAX_CLASSIFIED_CHARS) {
      kept[name] = value;
    }
  }
  return kept;
}

// --- The editor's problems, as the tools wrote them ---------------------------------------------

/** The start of `problems.listingText` when nothing was found, and when something was. */
const PROBLEMS_NONE = /^The editor reports no (errors|problems|errors and warnings) in /;
const PROBLEMS_FOUND = /^Problems reported by the editor in .* \(([^)]*)\):/;
/** What an applied edit's result adds (`problems.PROBLEMS_AFTER_EDIT_LEAD`) with errors. */
const AFTER_EDIT_ERRORS = /After this edit the editor reports in .*: (\d+) errors?\b/;

function errorsIn(counts: string): number {
  const found = /(\d+) errors?\b/.exec(counts);
  return found === null ? 0 : Number(found[1]);
}

/** What `problems.scopeText` says when the editor had no file open there. */
const CHECKED_NONE = /, so it checked none\./;

/** A `list_problems` result as a check: none when it checked nothing (no file open). */
function problemsCheck(result: string): Check | undefined {
  if (CHECKED_NONE.test(result)) {
    return undefined;
  }
  if (PROBLEMS_NONE.test(result)) {
    return { kind: "problems", state: "passed", errors: 0 };
  }
  const found = PROBLEMS_FOUND.exec(result);
  if (found === null) {
    return undefined;
  }
  const errors = errorsIn(found[1] ?? "");
  return { kind: "problems", state: errors > 0 ? "failed" : "passed", errors };
}

// --- The report ---------------------------------------------------------------------------------

/** A command's state, as its call kept it, or as its end in the background gave it. */
function commandCheck(
  call: ToolStep,
  kind: CheckKind,
  command: string,
  ends: readonly BackgroundEnd[],
): Check {
  const base = { kind, command, ...(call.note === undefined ? {} : { note: call.note }) };
  switch (call.command) {
    case "passed":
      return { ...base, state: "passed" };
    case "failed":
      return { ...base, state: "failed" };
    case "stopped":
    case "still_running":
      return { ...base, state: "stopped" };
    case "background": {
      const end = ends.find((each) => each.callId === call.id);
      const number = call.background ?? end?.number;
      const shown = { kind, command, ...(number === undefined ? {} : { number }) };
      switch (end?.end) {
        case undefined:
          return { ...shown, state: "running" };
        case "passed":
          return { ...shown, state: "passed", code: end.code ?? 0 };
        case "failed":
          return {
            ...shown,
            state: "failed",
            ...(end.code === undefined ? {} : { code: end.code }),
          };
        case "stopped":
        case "still_running":
          return { ...shown, state: "stopped" };
        case "closed":
          return { ...shown, state: "unknown", closed: true };
        default:
          return { ...shown, state: "unknown" };
      }
    }
    default:
      // `unknown`, and `running` kept on an answer that is over: the window closed meanwhile.
      return { ...base, state: "unknown" };
  }
}

/** Every call of an answer, in the order they were made. */
function callsOf(turn: AssistantTurn): ToolStep[] {
  return (turn.steps ?? []).flatMap((round) => round.calls);
}

/** Whether an edit changed a file and still stands (accepted or applied, not undone since). */
function isChange(call: ToolStep): boolean {
  return CHANGE_TOOLS.has(call.name) && call.status === "accepted" && call.note !== UNDONE_NOTE;
}

/**
 * Lot P7f: the files of an answer's changes, counted once each: a move counts its two paths as
 * one file, and a rename counts the files its result lists.
 */
function changedFiles(calls: readonly ToolStep[]): number {
  const identity = new Map<string, string>();
  const files = new Set<string>();
  const add = (path: string): string => {
    const known = identity.get(path) ?? path;
    identity.set(path, known);
    files.add(known);
    return known;
  };
  for (const call of calls) {
    if (call.name === RENAME_TOOL) {
      for (const line of (call.result ?? "").split("\n").slice(1)) {
        if (line.startsWith("- ")) {
          add(line.slice(2).trim());
        }
      }
      continue;
    }
    const known = add(argumentOf(call, "path"));
    if (call.name === MOVE_TOOL) {
      identity.set(argumentOf(call, "to"), known);
    }
  }
  return files.size;
}

/** The checks of an answer, split by its last change, and what it changed. */
interface SplitChecks {
  files: number;
  before: Check[];
  after: Check[];
  other: AnswerReport["other"];
}

/**
 * The checks of an answer before and after its last change. With no change: `undefined`, unless
 * `unchanged` (Lot M1), where every check counts as after it.
 */
function splitChecks(
  turn: AssistantTurn,
  ends: readonly BackgroundEnd[],
  scripts: ProjectScripts | undefined,
  unchanged: boolean,
): SplitChecks | undefined {
  const calls = callsOf(turn);
  const changes = calls.flatMap((call, index) => (isChange(call) ? [index] : []));
  const lastChange = changes[changes.length - 1] ?? (unchanged ? -1 : undefined);
  if (lastChange === undefined) {
    return undefined;
  }
  const files = changedFiles(changes.map((index) => calls[index] as ToolStep));
  const before: Check[] = [];
  const after: Check[] = [];
  let other: AnswerReport["other"];
  calls.forEach((call, index) => {
    let check: Check | undefined;
    if (call.name === COMMAND_TOOL && call.command !== undefined) {
      const command = argumentOf(call, "command");
      const kind = checkKindOf(command, scripts);
      if (kind !== undefined) {
        check = commandCheck(call, kind, command, ends);
      } else if (index > lastChange && call.command !== "background") {
        other = { command, ...(call.note === undefined ? {} : { note: call.note }) };
      }
    } else if (call.name === PROBLEMS_TOOL && call.status === "done") {
      check = problemsCheck(call.result ?? "");
    } else if (isChange(call)) {
      // The errors the editor reported right after this edit stand at the edit's own place.
      const found = AFTER_EDIT_ERRORS.exec(call.result ?? "");
      const errors = found === null ? 0 : Number(found[1]);
      check = errors > 0 ? { kind: "problems", state: "failed", errors } : undefined;
    }
    if (check !== undefined) {
      (index >= lastChange ? after : before).push(check);
    }
  });
  return { files, before, after, other };
}

/** The newest check of each kind among `after`, in the order of `CHECK_KINDS`. */
function newestOf(after: readonly Check[]): Check[] {
  return CHECK_KINDS.flatMap((kind) => {
    const found = after.filter((check) => check.kind === kind).pop();
    return found === undefined ? [] : [found];
  });
}

/**
 * Lot M1 (D-137): the newest check of each kind after the answer's last change, or among all its
 * checks when it changed nothing: what the panel holds an answer's claim of a check against.
 */
export function newestChecks(
  turn: AssistantTurn,
  ends: readonly BackgroundEnd[] = [],
  scripts?: ProjectScripts,
): Check[] {
  return newestOf(splitChecks(turn, ends, scripts, true)?.after ?? []);
}

/**
 * What an answer changed and what was checked after its last change; `undefined` when it changed
 * no file (no line then). `ends`: every command end in the background the conversation holds (an
 * end is kept on the answer that was the last when it came, maybe a later one). Lot M1: with
 * `unchanged`, an answer that changed no file gets a report too (`files` 0, every check after),
 * for the line under an answer that claims changes or checks.
 */
export function answerReport(
  turn: AssistantTurn,
  ends: readonly BackgroundEnd[] = [],
  scripts?: ProjectScripts,
  unchanged = false,
  engine: readonly Check[] = [],
): AnswerReport | undefined {
  const split = splitChecks(turn, ends, scripts, unchanged);
  if (split === undefined) {
    return undefined;
  }
  const { files, before, other } = split;
  // Lot M3 (D-139): the verification engine's own runs come after every step of the answer.
  const after = [...split.after, ...engine];
  // The newest check of each kind after the change decides for that kind.
  const newest = newestOf(after);
  for (const state of ["failed", "passed", "running", "stopped", "unknown"] as const) {
    const check = newest.find((each) => each.state === state);
    if (check !== undefined) {
      return { verdict: state, files, check };
    }
  }
  const early = before
    .filter((check) => check.state === "passed" || check.state === "failed")
    .pop();
  if (early !== undefined) {
    return { verdict: "early", files, check: early };
  }
  return { verdict: "unchecked", files, ...(other === undefined ? {} : { other }) };
}

/**
 * Whether the answer's changes stand without a check after the last of them: the case the panel's
 * extra step asks about (and the "Check now" button offers to correct).
 */
export function isUnchecked(report: AnswerReport | undefined): boolean {
  return report !== undefined && (report.verdict === "unchecked" || report.verdict === "early");
}

// --- The lost tool call (the server's section 13.3) --------------------------------------------

/** What the panel knows of an offered tool: its name and its required arguments. */
export interface OfferedTool {
  name: string;
  required: readonly string[];
}

/**
 * Whether a final answer is a tool call the engine lost (the server's `CODER-EXTENSION.md` section
 * 13.3): the request offered tools, the model stopped (`finish_reason` `stop`) without calls, and
 * the whole text, trimmed, is exactly one JSON object holding every required argument of one of the
 * offered tools (another key may be misnamed). A user who asked for JSON gets it: when the user's
 * own words name JSON, the text is the answer. Such an answer is never run as a call.
 */
export function isLostToolCall(
  text: string,
  finish: string | undefined,
  offered: readonly OfferedTool[],
  asked: string,
): boolean {
  const trimmed = text.trim();
  if (
    offered.length === 0 ||
    finish !== "stop" ||
    !trimmed.startsWith("{") ||
    !trimmed.endsWith("}") ||
    /\bjson\b/i.test(asked)
  ) {
    return false;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return false;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return false;
  }
  const keys = new Set(Object.keys(parsed));
  return offered.some(
    (tool) => tool.required.length > 0 && tool.required.every((name) => keys.has(name)),
  );
}

/** The offered tools of a request's `tools`, as the server's section 13.3 reads them. */
export function offeredTools(tools: readonly unknown[] | undefined): OfferedTool[] {
  return (tools ?? []).flatMap((tool) => {
    const record =
      typeof tool === "object" && tool !== null ? (tool as Record<string, unknown>) : {};
    const fn = record["function"];
    const fields = typeof fn === "object" && fn !== null ? (fn as Record<string, unknown>) : {};
    const name = fields["name"];
    const parameters = fields["parameters"];
    const required =
      typeof parameters === "object" && parameters !== null
        ? (parameters as Record<string, unknown>)["required"]
        : undefined;
    return typeof name === "string"
      ? [
          {
            name,
            required: Array.isArray(required)
              ? required.filter((each): each is string => typeof each === "string")
              : [],
          },
        ]
      : [];
  });
}
