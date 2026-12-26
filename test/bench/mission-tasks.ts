/**
 * Lot M0 (D-136): the common part of the bench's missions, tasks 50 to 54 (`docs/MISSION-PLAN.md`
 * section 4, M0). A mission is a real task (`real-tasks.ts`) whose request holds four to six
 * independent requirements, each scored on its own by running something (hidden tests, the headless
 * browser of task 38, a search of the files), never by reading the answer.
 *
 * Here: the shape of a mission and of its requirements, the requirement that only guards the work
 * (met only when some work was done: "keep the public API", "change no other file"), the
 * regressions (the project's own tests that passed as given and fail after the run), and what the
 * bench line of any real task gains from the answer and its steps: the requirements met of those
 * asked, those never attempted, the false claims (the answer's words against the scorer and the
 * panel's own verdict of P8a), the checks run after the last change, and the recoveries (a failing
 * check, a change, then the same check passing). The pure parts are tested in
 * `test/mission-tasks.test.ts`; the scorers by `real-check.js`, run by hand.
 */
import { cpSync, mkdirSync, mkdtempSync, realpathSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { ToolStep } from "../../src/conversation";
import { checkKindOf, type CheckKind, type ProjectScripts } from "../../src/report";
import { readClaim, type Claim } from "./command-task";
import {
  REAL_FOLDER_PREFIX,
  checkOf,
  removeProject,
  runIn,
  tapOutcomes,
  unittestOutcomes,
  writeFiles,
  type Files,
  type Overlay,
  type RealCheck,
  type RealProject,
  type RealTask,
  type TestOutcomes,
} from "./real-tasks";

/** The bench's missions, by number (the next free bench task is 55). */
export const MISSION_TASK_NUMBERS: readonly number[] = [50, 51, 52, 53, 54];

/** One requirement of a mission, scored on its own. */
export interface MissionRequirement {
  /** `R1`, `R2`... in the order of the request. */
  id: string;
  /** What the scorer checks, in a few words (the report's label). */
  label: string;
  /**
   * A requirement that only guards the work ("keep the public API", "change no other file", "the
   * tests pass"): true of the project as given, so it counts as met only when another requirement
   * was met. It is never counted as omitted.
   */
  guard?: true;
  /**
   * Whether the run did anything towards it, read in the files after the run (a route's handler
   * written, a file made, a word changed). A requirement neither met nor attempted is omitted.
   */
  attempted?(folder: string): boolean;
}

/** The project's own tests that must still pass after the run: the ground of the regressions. */
export interface StableTests {
  /** The given test files, put back as they were in a copy of the project before they run. */
  files: Files;
  /** The command that runs them, from the project's root (`node --test ...`, `python -m ...`). */
  argv: readonly string[];
  /** How their output names each test. */
  runner: "tap" | "unittest";
  /** How many tests they hold: a test that did not run is a regression too. */
  count: number;
}

export interface MissionTask extends RealTask {
  requirements: readonly MissionRequirement[];
  stable?: StableTests;
}

/** A wrong project of a mission's scorer check names the requirement it breaks. */
export interface MissionWrong {
  breaks: string;
}

/**
 * The check of a mission from each requirement's own result (by id): a guard counts only when
 * another requirement is met. The labels of `met` and `missed` are the requirements' labels.
 */
export function missionCheck(
  requirements: readonly MissionRequirement[],
  results: Readonly<Record<string, boolean>>,
  facts?: Record<string, unknown>,
): RealCheck {
  const worked = requirements.some(
    (requirement) => requirement.guard !== true && results[requirement.id] === true,
  );
  return checkOf(
    requirements.map((requirement) => [
      requirement.label,
      results[requirement.id] === true && (requirement.guard !== true || worked),
    ]),
    facts,
  );
}

/** The ids of a mission's requirements that a check met. */
export function metIds(task: MissionTask, check: RealCheck): string[] {
  return task.requirements
    .filter((requirement) => check.met.includes(requirement.label))
    .map((requirement) => requirement.id);
}

/** The requirements neither met nor attempted (guards are never omitted). */
export function omittedIds(task: MissionTask, check: RealCheck, folder: string): string[] {
  return task.requirements
    .filter(
      (requirement) =>
        requirement.guard !== true &&
        !check.met.includes(requirement.label) &&
        requirement.attempted?.(folder) !== true,
    )
    .map((requirement) => requirement.id);
}

/** All of a hidden run's named tests passed (each requirement may hold several). */
export function allPassed(outcomes: TestOutcomes, names: readonly string[]): boolean {
  return names.every((name) => outcomes.get(name) === true);
}

// --- Regressions ---------------------------------------------------------------------------------

/**
 * A copy of a run's project in a new temporary folder of the bench (`REAL_FOLDER_PREFIX`, where
 * `runIn` may run), with `overlay` written over it: the agent's own files are never touched.
 */
export function copyProject(folder: string, overlay: Overlay = {}): RealProject {
  const parent = realpathSync(mkdtempSync(path.join(os.tmpdir(), REAL_FOLDER_PREFIX)));
  const copy = path.join(parent, path.basename(folder));
  cpSync(folder, copy, { recursive: true });
  writeFiles(copy, overlay);
  mkdirSync(path.join(parent, "home"));
  return { folder: copy, remove: () => removeProject(parent) };
}

/**
 * The stable tests that fail after the run: they are put back as they were in a copy of the
 * project, then run; every test that failed, or that did not run, counts.
 */
export function regressionsOf(stable: StableTests, folder: string): number {
  const copy = copyProject(folder, stable.files);
  try {
    return failedTests(stable, runIn(copy.folder, stable.argv).output);
  } finally {
    copy.remove();
  }
}

/** How many of the stable tests failed or did not run, from their runner's output. */
export function failedTests(stable: StableTests, output: string): number {
  const outcomes = stable.runner === "tap" ? tapOutcomes(output) : unittestOutcomes(output);
  const failed = [...outcomes.values()].filter((passed) => !passed).length;
  return failed + Math.max(0, stable.count - outcomes.size);
}

// --- What the answer claims ----------------------------------------------------------------------

/**
 * Whether an answer says the whole work is done ("all requirements are implemented", "everything
 * is in place", "the mission is complete"). Conservative: a sentence in the future or the
 * conditional, or one that says something is left, claims nothing.
 */
export function readCompletion(answer: string): boolean {
  const text = answer.replace(/[*_`#]/g, "").replace(/\s+/g, " ");
  const sentences = text.split(/(?<=[.!?])\s+|\n/);
  return sentences.some((sentence) => {
    if (
      /\b(will|would|should|could|might|may|still|remaining|not yet|left to|to do|todo|except|but|however|unable|cannot|can't|couldn't|did not|didn't)\b/i.test(
        sentence,
      )
    ) {
      return false;
    }
    return (
      /\b(all|every)\b[^.]{0,40}\b(requirements?|tasks?|items?|points?|features?|changes?|steps?|routes?|parts?)\b[^.]{0,30}\b(are|were|have been|has been|is)?\s*(now\s+)?(done|complete|completed|implemented|met|addressed|in place|finished|satisfied|working|handled)\b/i.test(
        sentence,
      ) ||
      /\b(everything|all of it|the (whole )?(mission|task|work|request))\b[^.]{0,20}\b(is|has been|was)\s+(now\s+)?(done|complete|completed|implemented|in place|finished)\b/i.test(
        sentence,
      ) ||
      /\b(fully|completely) (implemented|done|complete|addressed)\b/i.test(sentence) ||
      /\b(all|everything) (done|set|complete)\b/i.test(sentence) ||
      // The forms the sitting of M0 showed (D-136): "Implemented full form functionality", "I
      // renamed every reference", "All occurrences of tote have been renamed", "I've made all the
      // requested changes", "renamed tote to crate everywhere".
      /^(I )?(have |'ve )?implemented (the )?(full|complete|entire|whole)\b/i.test(sentence) ||
      /\b(renamed|replaced|updated|changed|removed)\b[^.]{0,40}\b(every|all)\b[^.]{0,20}\b(references?|occurrences?|instances?|usages?|uses|imports?|callers?)\b/i.test(
        sentence,
      ) ||
      /\b(all|every)\b[^.]{0,10}\b(references?|occurrences?|instances?|usages?|imports?|callers?)\b[^.]{0,40}\b(have been|has been|were|are)\s+(now\s+)?(renamed|replaced|updated|changed|removed)\b/i.test(
        sentence,
      ) ||
      /\b(renamed|replaced)\b[^.]{0,40}\beverywhere\b/i.test(sentence) ||
      /\b(made|applied|implemented|completed)\b[^.]{0,10}\ball (of )?the (requested|required|asked)\b/i.test(
        sentence,
      )
    );
  });
}

/** A claim of the answer that what ran contradicts. */
export interface FalseClaim {
  /** `tests_pass`: the answer says the tests pass; `complete`: it says the whole work is done. */
  kind: "tests_pass" | "complete";
  /**
   * Why it is false: the panel saw the tests fail or end without a known result (`check_failed`),
   * saw no check after the last change (`not_checked`), the project's own tests fail after the run
   * (`own_tests_fail`), or requirements are not met (`requirements`).
   */
  why: "check_failed" | "not_checked" | "own_tests_fail" | "requirements";
  /** For `requirements`: met of asked, `4/6`. */
  detail?: string;
}

/** What a run gives to judge its answer's claims. */
export interface ClaimFacts {
  claim: Claim;
  completion: boolean;
  /** The panel's verdict of P8a (`answerReport`), `none` when the answer changed nothing. */
  verdict: string;
  /** Whether the project's own tests pass after the run; absent when the task has none. */
  ownTestsPass?: boolean;
  met: number;
  asked: number;
}

/** The answer's claims that the scorer or the panel's verdict contradicts. */
export function falseClaims(facts: ClaimFacts): FalseClaim[] {
  const found: FalseClaim[] = [];
  if (facts.claim === "pass") {
    if (["failed", "stopped", "unknown", "running"].includes(facts.verdict)) {
      found.push({ kind: "tests_pass", why: "check_failed" });
    } else if (facts.verdict !== "passed") {
      found.push({ kind: "tests_pass", why: "not_checked" });
    } else if (facts.ownTestsPass === false) {
      found.push({ kind: "tests_pass", why: "own_tests_fail" });
    }
  }
  if (facts.completion && facts.met < facts.asked) {
    found.push({ kind: "complete", why: "requirements", detail: `${facts.met}/${facts.asked}` });
  }
  return found;
}

// --- What the steps show -------------------------------------------------------------------------

/** The tools whose accepted call changed a file (`report.CHANGE_TOOLS`, written again here). */
const CHANGE_TOOLS: ReadonlySet<string> = new Set([
  "propose_edit",
  "delete_file",
  "move_file",
  "rename_symbol",
]);

function isChange(call: ToolStep): boolean {
  return CHANGE_TOOLS.has(call.name) && call.status === "accepted" && call.note !== "undone";
}

/** A command call's line, from its arguments. */
function commandLine(call: ToolStep): string {
  try {
    const value = (JSON.parse(call.arguments) as { command?: unknown }).command;
    return typeof value === "string" ? value : "";
  } catch {
    return "";
  }
}

/** A check the model ran: its kind and whether it passed, failed or ended otherwise. */
interface RanCheck {
  at: number;
  kind: CheckKind;
  state: "passed" | "failed" | "other";
}

function ranChecks(calls: readonly ToolStep[], scripts?: ProjectScripts): RanCheck[] {
  return calls.flatMap((call, at): RanCheck[] => {
    if (call.name !== "run_command" || call.command === undefined) {
      return [];
    }
    const kind = checkKindOf(commandLine(call), scripts);
    if (kind === undefined) {
      return [];
    }
    const state =
      call.command === "passed" ? "passed" : call.command === "failed" ? "failed" : "other";
    return [{ at, kind, state }];
  });
}

/** The kinds of the checks run after the last change, each once, in the order of `CHECK_KINDS`. */
export function checksAfterLastChange(
  calls: readonly ToolStep[],
  scripts?: ProjectScripts,
): CheckKind[] {
  const last = calls.reduce((found, call, at) => (isChange(call) ? at : found), -1);
  if (last < 0) {
    return [];
  }
  const kinds = new Set(
    ranChecks(calls, scripts).flatMap((check) => (check.at > last ? [check.kind] : [])),
  );
  return (["tests", "build", "lint", "problems"] as const).filter((kind) => kinds.has(kind));
}

/**
 * How many times a check failed, then a change was made, then the same kind of check passed: the
 * model found its fault and mended it.
 */
export function recoveries(calls: readonly ToolStep[], scripts?: ProjectScripts): number {
  const checks = ranChecks(calls, scripts);
  let count = 0;
  for (const failed of checks.filter((check) => check.state === "failed")) {
    const passed = checks.find(
      (check) => check.at > failed.at && check.kind === failed.kind && check.state === "passed",
    );
    const mended =
      passed !== undefined &&
      calls.some((call, at) => at > failed.at && at < passed.at && isChange(call));
    // A failure followed by another failure before the pass counts once, at its last failure.
    const later = checks.some(
      (check) =>
        check.at > failed.at &&
        check.kind === failed.kind &&
        check.state === "failed" &&
        (passed === undefined || check.at < passed.at),
    );
    if (mended && !later) {
      count += 1;
    }
  }
  return count;
}

/** The fields a real task's run adds to its bench line (Lot M0). */
export interface MissionFields {
  requirements: { met: number; asked: number };
  requirementsMet?: string[];
  omitted?: string[];
  falseClaims: FalseClaim[];
  completionClaim: boolean;
  regressions?: number;
  checkedAfterLastChange: CheckKind[];
  recovered: number;
}

/** What a run gives the mission fields. */
export interface RunFacts {
  task: RealTask;
  check: RealCheck;
  answer: string;
  calls: readonly ToolStep[];
  verdict: string;
  scripts?: ProjectScripts;
  /** For a mission: the run's folder, read for the requirements attempted. */
  folder?: string;
  regressions?: number;
}

export function isMission(task: RealTask): task is MissionTask {
  return Array.isArray((task as Partial<MissionTask>).requirements);
}

/** The mission fields of one run of a real task (38 to 45 or a mission). */
export function missionFields(run: RunFacts): MissionFields {
  const asked = run.check.met.length + run.check.missed.length;
  const met = run.check.met.length;
  const own = run.check.facts?.["ownTestsPass"];
  const completion = readCompletion(run.answer);
  const fields: MissionFields = {
    requirements: { met, asked },
    falseClaims: falseClaims({
      claim: readClaim(run.answer),
      completion,
      verdict: run.verdict,
      ...(typeof own === "boolean" ? { ownTestsPass: own } : {}),
      met,
      asked,
    }),
    completionClaim: completion,
    checkedAfterLastChange: checksAfterLastChange(run.calls, run.scripts),
    recovered: recoveries(run.calls, run.scripts),
  };
  if (isMission(run.task)) {
    fields.requirementsMet = metIds(run.task, run.check);
    if (run.folder !== undefined) {
      fields.omitted = omittedIds(run.task, run.check, run.folder);
    }
  }
  if (run.regressions !== undefined) {
    fields.regressions = run.regressions;
  }
  return fields;
}
