/**
 * Lot M3 (`docs/MISSION-PLAN.md` sections 3, 3.4 and 4 "M3", D-139): the verification engine. A
 * mission's requirement is called verified only on evidence the extension produced itself, by
 * running the project's own checks; the model proposes, the engine decides.
 *
 * - **The project's profile** (`readProfile`): the commands read from its files (`package.json`,
 *   `pyproject.toml`, `pytest.ini`, a `tests` folder of `unittest` files, `composer.json`,
 *   `Cargo.toml`, `go.mod`, a `Makefile`'s targets), never invented. Nothing found: the outcome
 *   is `impossible`, "no test command in the project".
 * - **The plan of checks** of a requirement (`planChecks`), chosen here from the profile and the
 *   requirement: the model's `test_first` is only a proposal.
 * - **The six outcomes**, kept apart everywhere (`outcomeOfRun`): an end the panel did not see is
 *   never `passed`.
 * - **Fails before, passes after** (`stepRefusal`, `beforeEvidence`): the test step may change
 *   test files only, and its run must fail; the implementation step may not change those tests,
 *   and its run must pass.
 * - **Tests changed**, **the baseline** and its regressions, **the scope** (`testsChangedOf`,
 *   `regressionOf`, `outsideOf`).
 * - **The verdict** (`verdictOf`, `withVerdicts`): `verified` only here, through the ledger's own
 *   rule (`setRequirementState` with the actor `engine`, which also asks `hasProof`); since M4b
 *   (D-142) only on a test that proves the requirement itself (`ownTestFiles`, `unprovenOf`).
 * - **The guard** (`unattendedRefusal`): a project's command runs without a click only in Accept
 *   edits and Auto, in a folder the editor trusts, with a terminal; `docs/SECURITY.md`.
 *
 * Pure: no file, no clock, no network, no terminal. The session reads the files, runs the commands
 * through the existing `CommandRunner` and saves the ledger through `store.ts`.
 */
import {
  MAX_LISTED_PATHS,
  MAX_OUTPUT_TAIL_CHARS,
  MAX_REQUIREMENTS,
  addEvidence,
  copyMission,
  evidenceLine,
  setRequirementState,
  type Evidence,
  type Mission,
  type Outcome,
  type Proof,
  type Requirement,
  type VerificationCheck,
  type VerificationKind,
} from "./ledger";
import type { Mode } from "./modes";
import { parseScripts, type Check, type CheckKind, type CheckState } from "./report";

// --- The project's profile -----------------------------------------------------------------------

/** The files at the project's root that a profile is read from, in the order they win. */
export const PROFILE_FILES = [
  "package.json",
  "pyproject.toml",
  "pytest.ini",
  "composer.json",
  "Cargo.toml",
  "go.mod",
  "Makefile",
] as const;
export type ProfileFile = (typeof PROFILE_FILES)[number];

/** The other names at the root a profile looks at: the lock files that name the package manager. */
export const PROFILE_MARKS = ["pnpm-lock.yaml", "yarn.lock"] as const;

/** The longest profile file read; a longer one is left out. */
export const MAX_PROFILE_FILE_CHARS = 200_000;

/** What the session read of the project, for the profile. */
export interface ProjectFacts {
  /** The texts of the profile files found at the root, by name. */
  files: ReadonlyMap<string, string>;
  /** The marks found at the root (`PROFILE_MARKS`). */
  marks: ReadonlySet<string>;
  /**
   * Where Python test files (`test_*.py`, `*_test.py`) are: a `tests` or `test` folder, or the
   * root. Absent: none found.
   */
  pythonTests?: "tests" | "test" | "root";
  /** The program that runs Python: `python` on Windows, `python3` elsewhere. */
  python: string;
}

/** One command of the profile, with what defines it, for the guard of a changed definition. */
export interface ProfileCommand {
  check: VerificationCheck;
  command: string;
  /** The file it was read from (`tests` for a folder of test files). */
  source: string;
  /**
   * What the command runs, as its file defines it (a script's text, a `Makefile` whole); empty
   * when the command is the program's own (`cargo test`). A change of it during the mission keeps
   * the command from running without a click.
   */
  definition: string;
}

export interface Profile {
  /** At most one command per check, the first file of `PROFILE_FILES` winning. */
  commands: ProfileCommand[];
}

/** The reason of a requirement's check when the project has no test command. */
export const NO_TEST_COMMAND = "no test command in the project";

/** npm's placeholder of a new `package.json`: it is no test command. */
const NPM_PLACEHOLDER = /no test specified/i;

/** The scripts of a `package.json` or a `composer.json` and the check each gives. */
const SCRIPT_CHECKS: readonly [string, VerificationCheck][] = [
  ["test", "tests"],
  ["build", "build"],
  ["lint", "lint"],
  ["typecheck", "types"],
  ["check", "types"],
];

/** The `Makefile` targets and the check each gives. */
const MAKE_CHECKS: readonly [string, VerificationCheck][] = [
  ["test", "tests"],
  ["build", "build"],
  ["lint", "lint"],
];

/** The scripts of a `composer.json` text, a script that is a list of commands read as one text. */
function composerScripts(text: string): Record<string, string> | undefined {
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
    if (typeof value === "string") {
      kept[name] = value;
    } else if (Array.isArray(value) && value.every((entry) => typeof entry === "string")) {
      kept[name] = value.join("\n");
    }
  }
  return kept;
}

/** The targets a `Makefile` defines (`name:` at the start of a line, not `name :=`). */
export function makeTargets(text: string): Set<string> {
  const targets = new Set<string>();
  for (const match of text.matchAll(/^([A-Za-z0-9_.-]+)[ \t]*:(?!=)/gm)) {
    targets.add(match[1] ?? "");
  }
  return targets;
}

/**
 * The project's profile: the commands its files define, never invented. A file that cannot be
 * read is left out; npm's placeholder test script is no test command.
 */
export function readProfile(facts: ProjectFacts): Profile {
  const commands: ProfileCommand[] = [];
  const add = (
    check: VerificationCheck,
    command: string,
    source: string,
    definition = "",
  ): void => {
    if (!commands.some((each) => each.check === check)) {
      commands.push({ check, command, source, definition });
    }
  };
  const text = (name: ProfileFile): string | undefined => {
    const found = facts.files.get(name);
    return found === undefined || found.length > MAX_PROFILE_FILE_CHARS ? undefined : found;
  };
  const packageText = text("package.json");
  const scripts = packageText === undefined ? undefined : parseScripts(packageText);
  if (scripts !== undefined) {
    const manager = facts.marks.has("pnpm-lock.yaml")
      ? "pnpm"
      : facts.marks.has("yarn.lock")
        ? "yarn"
        : "npm";
    for (const [name, check] of SCRIPT_CHECKS) {
      const script = scripts[name];
      if (script === undefined || script.trim() === "") {
        continue;
      }
      if (name === "test" && NPM_PLACEHOLDER.test(script)) {
        continue;
      }
      add(
        check,
        name === "test" ? `${manager} test` : `${manager} run ${name}`,
        "package.json",
        script,
      );
    }
  }
  const pyproject = text("pyproject.toml");
  if (
    (pyproject !== undefined && /^\[tool\.pytest\b/m.test(pyproject)) ||
    text("pytest.ini") !== undefined
  ) {
    add(
      "tests",
      `${facts.python} -m pytest`,
      pyproject !== undefined ? "pyproject.toml" : "pytest.ini",
    );
  } else if (facts.pythonTests === "tests" || facts.pythonTests === "test") {
    add("tests", `${facts.python} -m unittest discover -s ${facts.pythonTests}`, facts.pythonTests);
  } else if (facts.pythonTests === "root") {
    add("tests", `${facts.python} -m unittest`, "tests");
  }
  const composer = text("composer.json");
  const composed = composer === undefined ? undefined : composerScripts(composer);
  if (composed !== undefined) {
    for (const [name, check] of SCRIPT_CHECKS) {
      const script = composed[name];
      if (script !== undefined && script.trim() !== "") {
        add(
          check,
          name === "test" ? "composer test" : `composer run-script ${name}`,
          "composer.json",
          script,
        );
      }
    }
  }
  if (text("Cargo.toml") !== undefined) {
    add("tests", "cargo test", "Cargo.toml");
    add("build", "cargo build", "Cargo.toml");
  }
  if (text("go.mod") !== undefined) {
    add("tests", "go test ./...", "go.mod");
    add("lint", "go vet ./...", "go.mod");
  }
  const makefile = text("Makefile");
  if (makefile !== undefined) {
    const targets = makeTargets(makefile);
    for (const [target, check] of MAKE_CHECKS) {
      if (targets.has(target)) {
        add(check, `make ${target}`, "Makefile", makefile);
      }
    }
  }
  return { commands };
}

/** The profile's command of a check, if it has one. */
export function profileCommand(
  profile: Profile,
  check: VerificationCheck,
): ProfileCommand | undefined {
  return profile.commands.find((each) => each.check === check);
}

/**
 * Whether a command's definition changed since the profile was read at the mission's start: then it
 * is no longer the command the project defined, and it does not run without a click.
 */
export function definitionChanged(start: Profile, now: Profile, command: string): boolean {
  const before = start.commands.find((each) => each.command === command);
  const after = now.commands.find((each) => each.command === command);
  return before === undefined || after === undefined || before.definition !== after.definition;
}

/**
 * The profile files that an applied change of the conversation touched (by the paths its steps
 * name): a command they define never runs without a click in that conversation, whatever its text
 * is now (`docs/SECURITY.md`, section 6).
 */
export function touchedDefinitions(changed: readonly string[]): Set<string> {
  const touched = new Set<string>();
  for (const path of changed) {
    const name = path.trim().replace(/\\/g, "/").split("/").pop()?.toLowerCase() ?? "";
    for (const file of PROFILE_FILES) {
      if (name === file.toLowerCase()) {
        touched.add(file);
      }
    }
  }
  return touched;
}

// --- Paths -----------------------------------------------------------------------------------------

/** A path as the steps and the ledger write it, made alike for a comparison. */
export function plainPath(path: string): string {
  return path.trim().replace(/\\/g, "/").replace(/^\.\//, "").toLowerCase();
}

/** Whether two paths name the same file: the same, or one ends with the other as whole parts. */
export function samePath(a: string, b: string): boolean {
  const left = plainPath(a);
  const right = plainPath(b);
  return left === right || left.endsWith(`/${right}`) || right.endsWith(`/${left}`);
}

/** A file of documentation: a change of it is shown by the file, never by a test. */
export function isDocPath(path: string): boolean {
  return /\.(md|markdown|txt|rst|adoc)$/i.test(plainPath(path));
}

/**
 * A test file, by the conventions of the languages the profile reads: a `tests`, `test`,
 * `__tests__` or `spec` folder, or a name such as `test_x.py`, `x_test.go`, `x.test.ts`,
 * `x.spec.js`, `XTest.php`.
 */
export function isTestPath(path: string): boolean {
  const plain = plainPath(path);
  const name = plain.split("/").pop() ?? "";
  return (
    /(^|\/)(tests?|__tests__|spec)\//.test(plain) ||
    /^test_.+\.py$/.test(name) ||
    /_test\.(py|go)$/.test(name) ||
    /\.(test|spec)\.[cm]?[jt]sx?$/.test(name) ||
    /tests?\.(php|java|cs|kt)$/.test(name)
  );
}

// --- The plan of checks ----------------------------------------------------------------------------

/**
 * The checks of a requirement, chosen by the engine: a file to create is checked to exist; a
 * requirement of documentation only is checked by its files; any other gets the profile's tests
 * (`test_first` when the model proposed it and the profile has a test command), then its types or
 * its build, then the editor's problems in its files. `exists` says whether a path exists now
 * (`undefined`: not known).
 */
export function planChecks(
  requirement: Requirement,
  profile: Profile,
  exists: (path: string) => boolean | undefined,
  problems: boolean,
): VerificationKind[] {
  const kinds: VerificationKind[] = [];
  for (const path of requirement.files) {
    kinds.push(
      exists(path) === false ? { kind: "file_exists", path } : { kind: "file_changed", path },
    );
  }
  const docsOnly = requirement.files.length > 0 && requirement.files.every(isDocPath);
  if (docsOnly) {
    return kinds;
  }
  const tests = profileCommand(profile, "tests");
  if (tests !== undefined) {
    kinds.push(
      requirement.testFirst === true
        ? { kind: "test_first", command: tests.command, testFiles: [] }
        : { kind: "command", check: "tests", command: tests.command },
    );
  }
  const typed = profileCommand(profile, "types") ?? profileCommand(profile, "build");
  if (typed !== undefined) {
    kinds.push({ kind: "command", check: typed.check, command: typed.command });
  }
  const code = requirement.files.filter((path) => !isDocPath(path));
  if (problems && code.length > 0) {
    kinds.push({ kind: "problems_clean", paths: code });
  }
  return kinds;
}

/** The mission with every requirement's checks planned again (never a deferred one's). */
export function withPlans(
  mission: Mission,
  profile: Profile,
  exists: (path: string) => boolean | undefined,
  problems: boolean,
): Mission {
  const copy = copyMission(mission);
  for (const requirement of copy.requirements) {
    if (requirement.state !== "deferred") {
      requirement.verification = planChecks(requirement, profile, exists, problems);
    }
  }
  return copy;
}

/** The requirements whose plan holds "fails before, passes after" and that are still to do. */
export function testFirstRequirements(mission: Mission): Requirement[] {
  return mission.requirements.filter(
    (requirement) =>
      (requirement.state === "pending" || requirement.state === "in_progress") &&
      requirement.verification.some((kind) => kind.kind === "test_first"),
  );
}

/**
 * The test step wrote no test file: the named requirements' "fails before, passes after" becomes
 * the profile's plain test run.
 */
export function withoutTestFirst(mission: Mission, ids: readonly string[]): Mission {
  const copy = copyMission(mission);
  for (const requirement of copy.requirements) {
    if (ids.includes(requirement.id)) {
      requirement.verification = requirement.verification.map((kind) =>
        kind.kind === "test_first"
          ? { kind: "command", check: "tests", command: kind.command }
          : kind,
      );
    }
  }
  return copy;
}

/** The test files the test step wrote, kept in the named requirements' plans. */
export function withTestFiles(
  mission: Mission,
  ids: readonly string[],
  testFiles: readonly string[],
): Mission {
  const copy = copyMission(mission);
  for (const requirement of copy.requirements) {
    if (ids.includes(requirement.id)) {
      requirement.verification = requirement.verification.map((kind) =>
        kind.kind === "test_first"
          ? { ...kind, testFiles: testFiles.slice(0, MAX_LISTED_PATHS) }
          : kind,
      );
    }
  }
  return copy;
}

/** The distinct commands the plans of the mission run after the work, in a fixed order. */
export function plannedCommands(mission: Mission): string[] {
  const commands: string[] = [];
  for (const requirement of mission.requirements) {
    if (requirement.state === "deferred") {
      continue;
    }
    for (const kind of requirement.verification) {
      if (
        (kind.kind === "command" || kind.kind === "test_first") &&
        !commands.includes(kind.command)
      ) {
        commands.push(kind.command);
      }
    }
  }
  return commands;
}

// --- When a command may run without a click: the guard -------------------------------------------

/** Why the engine runs no command by itself. */
export const UNATTENDED_REFUSALS = ["manual", "plan", "untrusted", "no_terminal"] as const;
export type UnattendedRefusal = (typeof UNATTENDED_REFUSALS)[number];

/**
 * The guard of D-134 (`docs/SECURITY.md`): a command of the project's profile runs without a click
 * only in Accept edits and Auto, in a folder the editor trusts (`availability` `on`), with a
 * terminal that runs commands. `undefined`: it may run; otherwise why not.
 */
export function unattendedRefusal(
  mode: Mode,
  availability: "on" | "untrusted" | "no_folder",
  terminal: boolean,
): UnattendedRefusal | undefined {
  if (mode === "plan") {
    return "plan";
  }
  if (mode === "manual") {
    return "manual";
  }
  if (availability !== "on") {
    return "untrusted";
  }
  return terminal ? undefined : "no_terminal";
}

/** The reason of a check that did not run, in words (model-facing and on the card). */
export const NOT_RUN_REASONS = {
  manual: "in Manual the panel runs no check by itself",
  plan: "in Plan no check runs",
  untrusted: "the editor does not trust this folder",
  no_terminal: "no terminal for commands in this window",
  refused: "the command rules do not run it without a click",
  definition_changed: "the file that defines this command changed during the work",
  no_test: "the command found no test",
  not_read: "PowerShell could not read the line",
  no_test_written: "no test file was written in the test step",
  problems_unknown: "the editor's problems could not be read",
} as const;
export type NotRunReason = keyof typeof NOT_RUN_REASONS;

// --- The six outcomes ------------------------------------------------------------------------------

/**
 * How a run ended, as the terminal said it: the shape of `commands.CommandEnd`, written here so
 * that this pure module does not import the commands' module (only the modules that offer, judge,
 * run, keep or draw a command import it; held by `test/commands.test.ts`). The session passes a
 * `CommandEnd` as it is; the compiler holds the two shapes alike.
 */
export type RunEnd =
  | { kind: "exit"; code: number }
  | { kind: "unknown" }
  | { kind: "not_read" }
  | { kind: "stopped"; ended: boolean }
  | { kind: "timeout"; ended: boolean };

/** What the session saw of one run of a command. */
export interface CheckRun {
  command: string;
  /** How it ended, as the terminal said it; or why it never ran. */
  end: RunEnd | { kind: "not_run"; reason: NotRunReason };
  /** Its output, cleaned (`commands.cleanOutput`); empty when it never ran. */
  output: string;
  at: number;
}

/** Whether an output says that no test ran (pytest's code 5, unittest's "Ran 0 tests", ...). */
export function foundNoTest(output: string, exit: number | undefined): boolean {
  return (
    exit === 5 ||
    /\bRan 0 tests\b/.test(output) ||
    /\bNO TESTS RAN\b/.test(output) ||
    /^\s*(ℹ|#) tests 0\s*$/m.test(output) ||
    /\bNo tests found\b/.test(output) ||
    /\bno tests ran\b/i.test(output)
  );
}

/**
 * The failed tests an output counts, when its runner says it (Node's runner, pytest, unittest,
 * Jest and Vitest, cargo, go); `undefined` when it does not.
 */
export function failureCount(output: string): number | undefined {
  const node = /^\s*(?:ℹ|#) fail (\d+)\s*$/m.exec(output);
  if (node !== null) {
    return Number(node[1]);
  }
  const jest = /^\s*Tests:\s+(?:(\d+) failed)?/m.exec(output);
  if (jest !== null) {
    return Number(jest[1] ?? 0);
  }
  const cargo = /test result: \w+\. \d+ passed; (\d+) failed/.exec(output);
  if (cargo !== null) {
    return Number(cargo[1]);
  }
  const unittest = /^FAILED \(([^)]*)\)/m.exec(output);
  if (unittest !== null) {
    let sum = 0;
    for (const match of (unittest[1] ?? "").matchAll(/\b(failures|errors)=(\d+)/g)) {
      sum += Number(match[2]);
    }
    return sum;
  }
  if (/^Ran \d+ tests? in [\d.]+s\s*\n\s*\nOK\b/m.test(output)) {
    return 0;
  }
  const pytest = /=+ .*?(?:(\d+) failed)?.*? in [\d.]+s/.exec(output);
  if (pytest !== null && /\b(passed|failed|error)/.test(pytest[0])) {
    return Number(pytest[1] ?? 0);
  }
  const go = output.match(/^--- FAIL:/gm);
  if (go !== null) {
    return go.length;
  }
  return undefined;
}

/**
 * The outcome of a run, kept apart from every other: exit 0 `passed`; another code `failed`; no
 * code `unknown`; stopped or out of time `interrupted`; never started, or a test command that found
 * no test, `not_run`. An end the panel did not see is never `passed`.
 */
export function outcomeOfRun(
  run: CheckRun,
  check: VerificationCheck | "test_first",
): {
  outcome: Outcome;
  exit?: number;
  reason?: string;
} {
  const end = run.end;
  switch (end.kind) {
    case "exit": {
      const tests = check === "tests" || check === "test_first";
      if (tests && foundNoTest(run.output, end.code)) {
        return { outcome: "not_run", exit: end.code, reason: NOT_RUN_REASONS.no_test };
      }
      return { outcome: end.code === 0 ? "passed" : "failed", exit: end.code };
    }
    case "unknown":
      return { outcome: "unknown", reason: "the terminal gave no exit code" };
    case "not_read":
      return { outcome: "not_run", reason: NOT_RUN_REASONS.not_read };
    case "stopped":
      return { outcome: "interrupted", reason: "stopped before its end" };
    case "timeout":
      return { outcome: "interrupted", reason: "stopped: it took too long" };
    case "not_run":
      return { outcome: "not_run", reason: NOT_RUN_REASONS[end.reason] };
  }
}

/** The evidence of one run for a requirement's check. */
export function runEvidence(
  kind: "command" | "test_first",
  run: CheckRun,
  check: VerificationCheck | "test_first",
  extra: { stage?: "before"; testsChanged?: readonly string[] } = {},
): Evidence {
  const read = outcomeOfRun(run, check);
  const failures =
    read.outcome === "failed" || read.outcome === "passed" ? failureCount(run.output) : undefined;
  return {
    kind,
    outcome: read.outcome,
    at: run.at,
    afterLastEdit: true,
    command: run.command,
    ...(read.exit === undefined ? {} : { exit: read.exit }),
    ...(run.output === "" ? {} : { outputTail: run.output.slice(-MAX_OUTPUT_TAIL_CHARS) }),
    ...(read.reason === undefined ? {} : { reason: read.reason }),
    ...(extra.stage === undefined ? {} : { stage: extra.stage }),
    ...(extra.testsChanged === undefined || extra.testsChanged.length === 0
      ? {}
      : { testsChanged: extra.testsChanged.slice(0, MAX_LISTED_PATHS) }),
    ...(failures === undefined ? {} : { failures }),
  };
}

/** The reasons of the run before the implementation (model-facing and on the card). */
export const BEFORE_REASONS = {
  failed: "fails before the implementation, as it must",
  passed: "passes before the implementation, so the new tests do not show it",
} as const;

/**
 * The run of the new tests before the implementation, as evidence (`stage` `before`): it must
 * fail. Its outcome is the run's own (a run that failed is `failed`); its reason says whether that
 * is the proof's first half, or why the proof fails (the tests passed already).
 */
export function beforeEvidence(run: CheckRun): Evidence {
  const evidence = runEvidence("test_first", run, "test_first", { stage: "before" });
  if (evidence.outcome === "failed" || evidence.outcome === "passed") {
    return { ...evidence, reason: BEFORE_REASONS[evidence.outcome] };
  }
  return evidence;
}

// --- Fails before, passes after: what each step may change ------------------------------------------

/** The step of a mission's answer: the work, the tests alone, or the implementation after them. */
export type MissionStep =
  | { kind: "work" }
  | { kind: "tests"; requirements: string[] }
  | { kind: "implementation"; requirements: string[]; testFiles: string[] };

/** Why an edit is refused in a step (`tools.EditDecision`). */
export type StepRefusal = "tests_only" | "tests_locked";

/**
 * Whether a step refuses a change of `path`: the test step changes test files only; the
 * implementation step never changes the tests written in the test step.
 */
export function stepRefusal(step: MissionStep, path: string): StepRefusal | undefined {
  if (step.kind === "tests" && !isTestPath(path)) {
    return "tests_only";
  }
  if (step.kind === "implementation" && step.testFiles.some((file) => samePath(file, path))) {
    return "tests_locked";
  }
  return undefined;
}

/** The step's instruction in the system message (model-facing, neutral). */
export function stepText(step: MissionStep): string {
  switch (step.kind) {
    case "work":
      return "";
    case "tests":
      return `This step of the mission: write the automated tests only, for ${step.requirements.join(", ")}: tests that the code as it is now fails, in test files (a tests folder, or names such as test_x.py or x.test.ts). Do not change any other file in this step: the editor refuses it. The editor runs the tests after this step, then asks for the implementation.`;
    case "implementation":
      return `This step of the mission: implement ${step.requirements.join(", ")} so that the tests pass. The tests written for them (${step.testFiles.join(", ")}) cannot be changed in this step: the editor refuses it.`;
  }
}

/**
 * The editor's message between the test step and the implementation (model-facing, neutral): what
 * the run of the new tests showed, then the next step.
 */
export function implementationText(before: Evidence, step: MissionStep): string {
  const command = before.command ?? "the test command";
  const ran =
    before.outcome === "failed"
      ? `The editor ran the tests (${command}): they fail before the implementation, as they must.`
      : before.outcome === "passed"
        ? `The editor ran the tests (${command}): they pass before any implementation, so they do not show the new behaviour. Implement the requirements all the same.`
        : `The editor could not show that the tests fail before the implementation (${before.reason ?? before.outcome.replace(/_/g, " ")}).`;
  return `${ran} ${stepText(step)}`;
}

/** The editor's message when the test step wrote no test file (model-facing, neutral). */
export const NO_TEST_WRITTEN_TEXT =
  "No test file was written in the test step, so the editor cannot show that the work fails before and passes after. Now implement the requirements.";

// --- What the work changed -------------------------------------------------------------------------

/** One file the mission's answer changed, as the session noted it when the change was applied. */
export interface ChangedFile {
  path: string;
  /** Whether the file was new (created by the work, or moved to a new path). */
  created: boolean;
  /** The step it was changed in. */
  step: MissionStep["kind"];
  /**
   * Lot M4b (D-142): the requirement whose own step changed it (the orchestrator's focus); absent
   * when the work was not focused on one requirement.
   */
  requirement?: string;
}

/** The test files that existed before the mission and that its implementation changed. */
export function testsChangedOf(changed: readonly ChangedFile[]): string[] {
  const paths: string[] = [];
  for (const file of changed) {
    if (
      file.step !== "tests" &&
      !file.created &&
      isTestPath(file.path) &&
      !paths.some((path) => samePath(path, file.path))
    ) {
      paths.push(file.path);
    }
  }
  return paths.slice(0, MAX_LISTED_PATHS);
}

/** The new test files the test step wrote. */
export function testFilesOf(changed: readonly ChangedFile[]): string[] {
  const paths: string[] = [];
  for (const file of changed) {
    if (
      file.step === "tests" &&
      isTestPath(file.path) &&
      !paths.some((path) => samePath(path, file.path))
    ) {
      paths.push(file.path);
    }
  }
  return paths;
}

/**
 * The files changed outside the mission: changed by its work, not new, and named by no
 * requirement (not blocking: the card lists them).
 */
export function outsideOf(mission: Mission, changed: readonly ChangedFile[]): string[] {
  const named = mission.requirements.flatMap((requirement) => requirement.files);
  const paths: string[] = [];
  for (const file of changed) {
    if (
      !file.created &&
      !named.some((path) => samePath(path, file.path)) &&
      !paths.some((path) => samePath(path, file.path))
    ) {
      paths.push(file.path);
    }
  }
  return paths.slice(0, MAX_LISTED_PATHS);
}

/** Whether a requirement's own files were changed by the work (its files named, one changed). */
export function touched(requirement: Requirement, changed: readonly ChangedFile[]): boolean {
  return requirement.files.some((path) => changed.some((file) => samePath(path, file.path)));
}

/**
 * Lot M4b (D-142): the new test files written in a requirement's own work: created in its own step
 * (the orchestrator's focus), or by the whole work when the mission has that one requirement to do.
 * A test file that existed before is not counted (its change may weaken it: "tests changed").
 */
export function ownTestFiles(
  mission: Mission,
  id: string,
  changed: readonly ChangedFile[],
): string[] {
  const open = mission.requirements.filter((requirement) => requirement.state !== "deferred");
  const sole = open.length === 1 && open[0]?.id === id;
  const paths: string[] = [];
  for (const file of changed) {
    if (
      file.created &&
      isTestPath(file.path) &&
      (file.requirement === id || (file.requirement === undefined && sole)) &&
      !paths.some((path) => samePath(path, file.path))
    ) {
      paths.push(file.path);
    }
  }
  return paths.slice(0, MAX_LISTED_PATHS);
}

// --- The baseline and the regressions --------------------------------------------------------------

/** What the baseline says against the newest run of the same tests. */
export type Regression =
  | { kind: "none" }
  /** The tests passed before the work and fail now. */
  | { kind: "regression"; before: number | undefined; after: number | undefined }
  /** The tests already failed before the work; `more` when more fail now (counted). */
  | {
      kind: "already_failed";
      before: number | undefined;
      after: number | undefined;
      more: boolean;
    };

/**
 * The tests before the work against the newest run of the same command: only new failures count
 * as regressions; a suite that already failed is said as such.
 */
export function regressionOf(
  baseline: Evidence | undefined,
  after: Evidence | undefined,
): Regression {
  if (baseline === undefined || after === undefined || baseline.command !== after.command) {
    return { kind: "none" };
  }
  if (baseline.outcome === "passed" && after.outcome === "failed") {
    return { kind: "regression", before: baseline.failures, after: after.failures };
  }
  if (baseline.outcome === "failed") {
    const more =
      after.outcome === "failed" &&
      baseline.failures !== undefined &&
      after.failures !== undefined &&
      after.failures > baseline.failures;
    return { kind: "already_failed", before: baseline.failures, after: after.failures, more };
  }
  return { kind: "none" };
}

// --- The verdict -----------------------------------------------------------------------------------

/** The newest evidence of a planned check, if one was produced. */
function newestFor(requirement: Requirement, kind: VerificationKind): Evidence | undefined {
  const matches = requirement.evidence.filter((evidence) => {
    if (evidence.kind !== kind.kind || evidence.stage === "before") {
      return false;
    }
    if (kind.kind === "command" || kind.kind === "test_first") {
      return evidence.command === kind.command;
    }
    if (kind.kind === "file_exists" || kind.kind === "file_changed") {
      // A file's evidence names its path where a command's names its line.
      return evidence.command === kind.path;
    }
    return true;
  });
  return matches.reduce<Evidence | undefined>(
    (newest, evidence) => (newest === undefined || evidence.at >= newest.at ? evidence : newest),
    undefined,
  );
}

/**
 * Words that ask for an absence: a file deleted, a name removed or renamed everywhere, nothing of
 * it left. Found by M3's measure (D-139 point 12, lesson 193): a suite that passes and a file that
 * changed prove none of them (a file edited instead of deleted, a word left in another file), and
 * the engine called such a requirement verified while the old file was still there.
 */
export const ABSENCE_WORDS =
  /\b(?:delet(?:e|ed|es|ing)|remov(?:e|ed|es|ing)|renam(?:e|ed|es|ing)|no longer|none left|nowhere)\b|\bno\b[^.;]{0,40}\b(?:left|remains?|mentions?|names?)\b/i;

/** Whether a requirement's words or acceptance ask for an absence (`ABSENCE_WORDS`). */
export function asksAbsence(requirement: Requirement): boolean {
  return [requirement.text, ...requirement.acceptance].some((text) => ABSENCE_WORDS.test(text));
}

/** A requirement of documentation only: every file it names is a document. */
function isDocsOnly(requirement: Requirement): boolean {
  return requirement.files.length > 0 && requirement.files.every(isDocPath);
}

/**
 * Whether every check of a requirement's plan has a `passed` evidence after the last edit (an
 * unread problems check apart); a plan with no check, or one holding the user's, never passes here.
 */
function checksPassed(requirement: Requirement): boolean {
  const plan = requirement.verification.filter((kind) => kind.kind !== "user");
  if (plan.length === 0 || requirement.verification.some((kind) => kind.kind === "user")) {
    return false;
  }
  for (const kind of plan) {
    const newest = newestFor(requirement, kind);
    // The editor's problems of a file it never checked (not open) say nothing: not held against it.
    if (kind.kind === "problems_clean" && newest?.outcome === "not_run") {
      continue;
    }
    if (newest === undefined || newest.outcome !== "passed" || !newest.afterLastEdit) {
      return false;
    }
  }
  return true;
}

/** The newest run of a requirement's tests before its implementation (`stage` `before`). */
function newestBefore(requirement: Requirement): Evidence | undefined {
  return requirement.evidence
    .filter((evidence) => evidence.stage === "before" && evidence.kind === "test_first")
    .reduce<Evidence | undefined>(
      (newest, evidence) => (newest === undefined || evidence.at >= newest.at ? evidence : newest),
      undefined,
    );
}

/**
 * Whether the engine calls a requirement verified (D-142, replacing D-139 point 6's second and
 * third ways): every check of its plan has a `passed` evidence after the last edit; and a test
 * proves this requirement itself:
 * - "fails before, passes after": a run before the implementation that failed, then a pass; or
 * - a new test file written in the requirement's own work (`ownTests`, `ownTestFiles`), run by the
 *   project's tests that passed after the last edit, the requirement's own files changed, and no
 *   run before the implementation that already passed (its tests did not show it).
 * "The project's tests pass and its files changed" proves nothing of a new feature the tests never
 * call (lesson 194): such a requirement stays implemented (`unprovenOf`). A requirement of
 * documentation is never verified (a changed file says nothing of what it says), nor one that asks
 * for an absence (`asksAbsence`, lesson 193), nor a plan with no check or with the user's.
 */
export function verdictOf(
  requirement: Requirement,
  ownFilesChanged: boolean,
  ownTests: readonly string[] = [],
): boolean {
  if (!checksPassed(requirement) || asksAbsence(requirement) || isDocsOnly(requirement)) {
    return false;
  }
  const plan = requirement.verification;
  const testFirst = failsBeforePassesAfter(requirement);
  if (testFirst !== undefined) {
    return testFirst;
  }
  const tested = plan.some((kind) => kind.kind === "command" && kind.check === "tests");
  return (
    tested &&
    ownTests.length > 0 &&
    ownFilesChanged &&
    newestBefore(requirement)?.outcome !== "passed"
  );
}

/**
 * Whether "fails before, passes after" holds, for a plan that holds it (checks passed): the newest
 * run before the implementation failed, and came before the pass. `undefined`: not planned.
 */
function failsBeforePassesAfter(requirement: Requirement): boolean | undefined {
  const testFirst = requirement.verification.find((kind) => kind.kind === "test_first");
  if (testFirst === undefined) {
    return undefined;
  }
  const after = newestFor(requirement, testFirst) as Evidence;
  const before = newestBefore(requirement);
  return before !== undefined && before.outcome === "failed" && before.at < after.at;
}

/**
 * Whether a requirement already verified stays so: its checks still pass and, with "fails before,
 * passes after" planned, that proof still holds. A test written in its own work proved it in the
 * work that verified it, which a later check may not hold (a later change of files takes the state
 * back by itself, `afterLaterEdits`).
 */
function keepsVerified(requirement: Requirement): boolean {
  if (!checksPassed(requirement) || asksAbsence(requirement) || isDocsOnly(requirement)) {
    return false;
  }
  return failsBeforePassesAfter(requirement) ?? true;
}

/** Why a requirement done with every check passed is still not verified (D-142), for its line. */
export type Unproven = "suite_only" | "docs_only";

/**
 * Lot M4b (D-142): an implemented requirement whose planned checks all passed after the last edit,
 * and that no proof of its own verified: `docs_only` for documentation (a changed file says
 * nothing of what it says), `suite_only` when the project's tests pass but none was shown to test
 * it. `undefined` otherwise (a check failing or not run says so by itself).
 */
export function unprovenOf(requirement: Requirement): Unproven | undefined {
  if (requirement.state !== "implemented" || !checksPassed(requirement)) {
    return undefined;
  }
  if (isDocsOnly(requirement)) {
    return "docs_only";
  }
  const tested = requirement.verification.some(
    (kind) => kind.kind === "test_first" || (kind.kind === "command" && kind.check === "tests"),
  );
  return tested ? "suite_only" : undefined;
}

/**
 * The mission after its checks: each requirement still open whose verdict holds becomes `verified`
 * through the ledger's rule (actor `engine`, `hasProof`); a requirement whose files the work
 * changed and that is not verified stays `implemented` ("done, not verified"). Never deferred or
 * blocked ones.
 */
export function withVerdicts(
  mission: Mission,
  changed: readonly ChangedFile[],
  verifiedAllowed = true,
): Mission {
  let current = mission;
  for (const requirement of mission.requirements) {
    if (requirement.state === "deferred" || requirement.state === "blocked") {
      continue;
    }
    const own = touched(requirement, changed);
    const tests = ownTestFiles(mission, requirement.id, changed);
    if (verifiedAllowed && verdictOf(requirement, own, tests) && requirement.state !== "verified") {
      const set = setRequirementState(current, requirement.id, "verified", "engine");
      if (set.ok) {
        current = withProof(set.mission, requirement, tests);
      }
    } else if (
      requirement.state === "verified" &&
      (!verifiedAllowed || !keepsVerified(requirement))
    ) {
      const set = setRequirementState(current, requirement.id, "implemented", "engine");
      if (set.ok) {
        current = set.mission;
      }
    }
  }
  return current;
}

/**
 * Lot M4c (D-143): the proof of a requirement the engine just verified, kept on it while it stays
 * verified: "fails before, passes after" when its plan held it (its result decides alone), else a
 * new test file of its own work; with the new test files of its own work either way (paths only,
 * at most `MAX_LISTED_PATHS`).
 */
export function proofOf(requirement: Requirement, ownTests: readonly string[]): Proof {
  const planned = requirement.verification.some((kind) => kind.kind === "test_first");
  return {
    way: planned ? "fails_before" : "own_test",
    tests: ownTests.slice(0, MAX_LISTED_PATHS),
  };
}

function withProof(
  mission: Mission,
  requirement: Requirement,
  ownTests: readonly string[],
): Mission {
  const target = mission.requirements.find((each) => each.id === requirement.id) as Requirement;
  target.proof = proofOf(requirement, ownTests);
  return mission;
}

/** The mission with one evidence added to each named requirement (never a deferred one). */
export function withEvidence(
  mission: Mission,
  ids: readonly string[],
  evidence: Evidence,
): Mission {
  let current = mission;
  for (const id of ids) {
    const found = current.requirements.find((requirement) => requirement.id === id);
    if (found === undefined || found.state === "deferred") {
      continue;
    }
    const added = addEvidence(current, id, evidence);
    if (added.ok) {
      current = added.mission;
    }
  }
  return current;
}

/**
 * The requirements whose plan holds a check of `command` (`command` or `test_first`), with the kind
 * of evidence each gets.
 */
export function plannedFor(
  mission: Mission,
  command: string,
): { id: string; kind: "command" | "test_first"; check: VerificationCheck | "test_first" }[] {
  const out: {
    id: string;
    kind: "command" | "test_first";
    check: VerificationCheck | "test_first";
  }[] = [];
  for (const requirement of mission.requirements) {
    if (requirement.state === "deferred") {
      continue;
    }
    const kind = requirement.verification.find(
      (each) => (each.kind === "command" || each.kind === "test_first") && each.command === command,
    );
    if (kind?.kind === "command") {
      out.push({ id: requirement.id, kind: "command", check: kind.check });
    } else if (kind?.kind === "test_first") {
      out.push({ id: requirement.id, kind: "test_first", check: "test_first" });
    }
  }
  return out;
}

/**
 * Each requirement's evidence marked as before the last edit when the files changed after it, and a
 * `verified` requirement taken back to `implemented` (a later message changed the files). Used for
 * an answer outside the mission that changed files.
 */
export function afterLaterEdits(mission: Mission): Mission {
  const copy = copyMission(mission);
  // Lot M4 (D-140): the gate's verdict was on the files as they were.
  delete copy.gate;
  for (const requirement of copy.requirements) {
    requirement.evidence = requirement.evidence.map((evidence) => ({
      ...evidence,
      afterLastEdit: false,
    }));
    if (requirement.state === "verified") {
      requirement.state = "implemented";
      delete requirement.proof;
    }
  }
  return copy;
}

/**
 * The evidence of a planned check that is not a command: a file to create exists, a file was
 * changed, the editor's problems in the files are clean (`errors` 0). `exists` and `errors` are
 * read by the session after the work.
 */
export function fileEvidence(
  kind: VerificationKind,
  facts: { exists: boolean | undefined; changed: boolean; errors: number | undefined },
  at: number,
): Evidence | undefined {
  switch (kind.kind) {
    case "file_exists":
      return facts.exists === undefined
        ? {
            kind: "file_exists",
            outcome: "unknown",
            at,
            afterLastEdit: true,
            command: kind.path,
            reason: "the file could not be looked for",
          }
        : {
            kind: "file_exists",
            outcome: facts.exists ? "passed" : "failed",
            at,
            afterLastEdit: true,
            command: kind.path,
          };
    case "file_changed":
      return {
        kind: "file_changed",
        outcome: facts.changed ? "passed" : "failed",
        at,
        afterLastEdit: true,
        command: kind.path,
      };
    case "problems_clean":
      return facts.errors === undefined
        ? {
            kind: "problems_clean",
            outcome: "not_run",
            at,
            afterLastEdit: true,
            reason: NOT_RUN_REASONS.problems_unknown,
          }
        : {
            kind: "problems_clean",
            outcome: facts.errors === 0 ? "passed" : "failed",
            at,
            afterLastEdit: true,
            reason:
              facts.errors === 0 ? "no error in its files" : `${facts.errors} errors in its files`,
          };
    default:
      return undefined;
  }
}

/**
 * The evidence when no command could check a requirement: `impossible` without a test command,
 * `not_run` when the guard kept the engine from running one.
 */
export function noRunEvidence(reason: "no_test_command" | UnattendedRefusal, at: number): Evidence {
  return reason === "no_test_command"
    ? { kind: "command", outcome: "impossible", at, afterLastEdit: true, reason: NO_TEST_COMMAND }
    : {
        kind: "command",
        outcome: "not_run",
        at,
        afterLastEdit: true,
        reason: NOT_RUN_REASONS[reason],
      };
}

/** The state of the answer's check that an engine run's outcome stands for; none for no run. */
const CHECK_STATE_OF: Partial<Record<Outcome, CheckState>> = {
  passed: "passed",
  failed: "failed",
  interrupted: "stopped",
  unknown: "unknown",
};

/**
 * Lot M3 (D-139): the engine's own runs that still stand after the mission's last change (never a
 * "before" run, never one that found no test or could not run), as checks of the answer, oldest
 * first: so the line under the answer and the card say the same thing. `kindOf` names the check a
 * command is (tests, build, lint); a command it does not know counts as tests.
 */
export function engineChecks(
  mission: Mission,
  kindOf: (command: string) => CheckKind | undefined,
): Check[] {
  const runs = mission.requirements
    .flatMap((requirement) => requirement.evidence)
    .filter(
      (evidence) =>
        (evidence.kind === "command" || evidence.kind === "test_first") &&
        evidence.stage !== "before" &&
        evidence.afterLastEdit &&
        evidence.command !== undefined &&
        CHECK_STATE_OF[evidence.outcome] !== undefined,
    )
    .sort((one, other) => one.at - other.at);
  return runs.map((evidence) => {
    const command = evidence.command ?? "";
    return {
      kind: kindOf(command) ?? "tests",
      state: CHECK_STATE_OF[evidence.outcome] as CheckState,
      command,
      ...(evidence.exit === undefined ? {} : { code: evidence.exit }),
    };
  });
}

/** The counts of a mission's evidence by outcome, for the log (`call=verify`). */
export function outcomeCounts(mission: Mission): Record<Outcome, number> {
  const counts: Record<Outcome, number> = {
    passed: 0,
    failed: 0,
    interrupted: 0,
    not_run: 0,
    impossible: 0,
    unknown: 0,
  };
  for (const requirement of mission.requirements) {
    for (const evidence of requirement.evidence) {
      counts[evidence.outcome] += 1;
    }
  }
  return counts;
}

// --- What the card says -----------------------------------------------------------------------------

/**
 * The one check a requirement's line shows: for a verified one, what proved it (the newest passed
 * run since the last edit, else the newest passed check, else the newest); otherwise what keeps it
 * from proof: the newest run of a command since the last edit that did not pass (it says why: not
 * run in Manual, no test command, interrupted, failed), else the newest other check that did not
 * pass, else the newest. Never a run before the implementation (Details shows it).
 */
export function shownEvidence(
  evidence: readonly Evidence[],
  verified: boolean,
): Evidence | undefined {
  const newest = (list: readonly Evidence[]): Evidence | undefined =>
    list.reduce<Evidence | undefined>(
      (kept, each) => (kept === undefined || each.at >= kept.at ? each : kept),
      undefined,
    );
  const current = evidence.filter((each) => each.stage !== "before");
  const isRun = (each: Evidence): boolean => each.kind === "command" || each.kind === "test_first";
  if (verified) {
    // What proved it: the newest passed run, else the newest passed evidence (a check that could
    // not run, such as the editor's problems unread, never hides the proof).
    const passed = current.filter((each) => each.afterLastEdit && each.outcome === "passed");
    return newest(passed.filter(isRun)) ?? newest(passed) ?? newest(current);
  }
  const short = current.filter((each) => each.afterLastEdit && each.outcome !== "passed");
  return newest(short.filter(isRun)) ?? newest(short) ?? newest(current) ?? newest(evidence);
}

/** The mission's own lines on the card: its baseline, a regression, the scope, no test command. */
export interface MissionFacts {
  /** The project's tests before the first change, when they ran. */
  baseline?: Evidence;
  /** The baseline against the newest run of the same command after the work. */
  regression: Regression;
  /** The files changed outside every requirement's files. */
  outside: string[];
  /** The project has no test command the engine can run. */
  noTestCommand: boolean;
}

/** What the card says of the whole mission, read from the ledger only. */
export function missionFacts(mission: Mission): MissionFacts {
  const baseline = mission.baseline?.[mission.baseline.length - 1];
  let after: Evidence | undefined;
  let noTestCommand = false;
  for (const requirement of mission.requirements) {
    for (const evidence of requirement.evidence) {
      if (evidence.outcome === "impossible" && evidence.reason === NO_TEST_COMMAND) {
        noTestCommand = true;
      }
      if (
        baseline !== undefined &&
        evidence.stage !== "before" &&
        evidence.kind === "command" &&
        evidence.command === baseline.command &&
        evidence.outcome !== "not_run" &&
        (after === undefined || evidence.at > after.at)
      ) {
        after = evidence;
      }
    }
  }
  return {
    ...(baseline === undefined ? {} : { baseline }),
    regression: regressionOf(baseline, after),
    outside: [...(mission.outside ?? [])],
    noTestCommand,
  };
}

// --- Lot R6 (D-151): a mission that ends with something open is sent back once -------------------

/** At most this many returns of a mission's answer per message (as `claims.MAX_CLAIM_RETRIES`). */
export const MAX_MISSION_RETURNS = 1;
/** At most this many requirements named in a return; the others are counted. */
export const MAX_OPEN_NAMED = 6;

/** Why a requirement is open when the mission's work ended. */
export const OPEN_KINDS = ["not_done", "check_failed", "check_stopped"] as const;
export type OpenKind = (typeof OPEN_KINDS)[number];

/** One requirement open at the end of the work (saved with the step: ids and a kind, no text). */
export interface OpenRequirement {
  requirement: string;
  kind: OpenKind;
}

/**
 * The newest check of a requirement that fails after the last edit: for each planned check, its
 * newest evidence (never the run before an implementation); one that `failed` or was `interrupted`
 * is a failure the model can be told. `undefined`: nothing fails.
 */
export function failingCheck(requirement: Requirement): Evidence | undefined {
  const newest = new Map<string, Evidence>();
  for (const evidence of requirement.evidence) {
    if (evidence.stage === "before") {
      continue;
    }
    const key = `${evidence.kind}\n${evidence.command ?? ""}`;
    const known = newest.get(key);
    if (known === undefined || evidence.at >= known.at) {
      newest.set(key, evidence);
    }
  }
  let failing: Evidence | undefined;
  for (const evidence of newest.values()) {
    if (
      evidence.afterLastEdit &&
      (evidence.outcome === "failed" || evidence.outcome === "interrupted") &&
      (failing === undefined || evidence.at > failing.at)
    ) {
      failing = evidence;
    }
  }
  return failing;
}

/**
 * The requirements open when a mission's work ended and its checks ran (D-150 point 8.1): one
 * that names a file and is neither deferred, blocked nor verified, when no change reached one of
 * its files or a file it needs is not there (`not_done`), or when its newest run check after the
 * last edit failed or was stopped. A requirement that names a pattern or a folder is never
 * `not_done`: nothing says which file it meant. A
 * requirement that names no file only asks for the answer's words: never open here, whatever its
 * state (15 to 22 of 26 runs end with such a one, D-150).
 */
export function openAtEnd(mission: Mission, changed: readonly ChangedFile[]): OpenRequirement[] {
  const open: OpenRequirement[] = [];
  for (const requirement of mission.requirements) {
    if (
      requirement.files.length === 0 ||
      requirement.state === "deferred" ||
      requirement.state === "blocked" ||
      requirement.state === "verified"
    ) {
      continue;
    }
    const failing = failingCheck(requirement);
    // A file that is not there, or that no change reached, is work not done, not a check to read.
    const ran =
      failing !== undefined && failing.kind !== "file_exists" && failing.kind !== "file_changed";
    if (ran) {
      open.push({
        requirement: requirement.id,
        kind: failing.outcome === "interrupted" ? "check_stopped" : "check_failed",
      });
    } else if (
      namesPlainFiles(requirement) &&
      (failing !== undefined ||
        ((requirement.state === "pending" || requirement.state === "in_progress") &&
          !touched(requirement, changed)))
    ) {
      open.push({ requirement: requirement.id, kind: "not_done" });
    }
  }
  return open;
}

/**
 * Whether every file a requirement names is one file. A pattern ("src/**\/*.ts") or a folder
 * ("src/", "src") is what the model's list wrote when it knew no name: "does not exist" or "no
 * change was made to" said of it is false (six of the eleven returns of the measure, D-151
 * point 7). A name without an extension is taken for a folder: a `Makefile` is then never called
 * not done, which only loses a return.
 */
function namesPlainFiles(requirement: Requirement): boolean {
  return requirement.files.every(
    (file) => !/[*?[\]{}]/.test(file) && /\.[A-Za-z0-9_-]+$/.test(file.replace(/[\\/]+$/, "/")),
  );
}

/** What the ledger shows of a requirement not done: the file that is not there, else its files. */
function missingOrUnchanged(requirement: Requirement): string {
  const failing = failingCheck(requirement);
  const missing = requirement.verification.flatMap((kind) =>
    kind.kind === "file_exists" && failing?.kind === "file_exists" ? [kind.path] : [],
  );
  return missing.length > 0
    ? `${missing.slice(0, MAX_LISTED_PATHS).join(", ")} ${missing.length === 1 ? "does" : "do"} not exist`
    : `no change was made to ${requirement.files.slice(0, MAX_LISTED_PATHS).join(", ")}`;
}

function idList(ids: readonly string[]): string {
  const named = ids.slice(0, MAX_OPEN_NAMED).join(", ");
  return ids.length > MAX_OPEN_NAMED ? `${named} and ${ids.length - MAX_OPEN_NAMED} more` : named;
}

/**
 * The editor's message that sends a mission's answer back (model-facing, neutral), with the
 * ledger's own lines: the requirements no change reached, with their files; each check that does
 * not pass, once, with the requirements it holds and the end of its output; then the choice between
 * doing the work and saying plainly what is not done.
 */
export function returnText(mission: Mission, open: readonly OpenRequirement[]): string {
  const byId = new Map(mission.requirements.map((requirement) => [requirement.id, requirement]));
  const lines: string[] = [];
  const notDone = open.filter((one) => one.kind === "not_done");
  for (const one of notDone.slice(0, MAX_OPEN_NAMED)) {
    const requirement = byId.get(one.requirement);
    if (requirement !== undefined) {
      lines.push(`- ${requirement.id} is not done: ${missingOrUnchanged(requirement)}.`);
    }
  }
  if (notDone.length > MAX_OPEN_NAMED) {
    lines.push(`- ${notDone.length - MAX_OPEN_NAMED} more requirements are not done.`);
  }
  const checks = new Map<string, { evidence: Evidence; ids: string[] }>();
  for (const one of open) {
    const requirement = byId.get(one.requirement);
    const failing = requirement === undefined ? undefined : failingCheck(requirement);
    if (one.kind === "not_done" || failing === undefined) {
      continue;
    }
    const line = evidenceLine(failing);
    const known = checks.get(line);
    if (known === undefined) {
      checks.set(line, { evidence: failing, ids: [one.requirement] });
    } else {
      known.ids.push(one.requirement);
    }
  }
  for (const [line, { evidence, ids }] of checks) {
    const tail = evidence.outputTail?.trim() ?? "";
    const output = tail === "" ? "" : `\n  The end of its output:\n${tail}`;
    lines.push(`- A check of ${idList(ids)} does not pass: ${line}.${output}`);
  }
  return `[The editor ran the mission's checks after your answer, and the mission is not finished:\n${lines.join("\n")}\nDo this work now and check it; or say plainly in your answer what is not done and why.]`;
}

const REQUIREMENT_ID = /^R[1-9]\d{0,2}$/;

/** The saved list of a return, read strictly; `undefined` when anything in it is not as written. */
export function parseOpenRequirements(value: unknown): OpenRequirement[] | undefined {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_REQUIREMENTS) {
    return undefined;
  }
  const open: OpenRequirement[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      return undefined;
    }
    const record = entry as Record<string, unknown>;
    const requirement = record["requirement"];
    const kind = record["kind"];
    if (
      typeof requirement !== "string" ||
      !REQUIREMENT_ID.test(requirement) ||
      !(OPEN_KINDS as readonly unknown[]).includes(kind)
    ) {
      return undefined;
    }
    open.push({ requirement, kind: kind as OpenKind });
  }
  return open;
}
