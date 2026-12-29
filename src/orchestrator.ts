/**
 * Lot M4 (`docs/MISSION-PLAN.md` sections 3 and 4 "M4", D-140): the orchestrator and the completion
 * gate. A running mission of two requirements or more is driven by the extension, not by the model:
 * one requirement at a time, in the order of their dependencies, each a focused request (the
 * mission state and this requirement) with a budget of steps of its own, around the unchanged agent
 * loop. After each requirement its checks run (lot M3); a check that fails goes back to the model
 * with its evidence for one more attempt, then the requirement is blocked and the others that do
 * not depend on it go on. The model ends a requirement's step with `finish_requirement`; a step
 * that ends without it is read from its edits, else nudged once, then blocked. The gate before the
 * final answer: every `must` requirement verified, or blocked, deferred or not proved, and said;
 * work left with attempts left is relaunched once. The final text is the model's, written after
 * the gate, under the panel's own report (the card).
 *
 * Pure: the session gives the effects (the agent loop, the checks, the ledger's store) through
 * `MissionDriver`, so every budget, attempt and verdict is tested without the editor or a model.
 */
import {
  canFinish,
  evidenceLine,
  setRequirementState,
  type Evidence,
  type GateVerdict,
  type Mission,
  type Requirement,
  type RequirementState,
} from "./ledger";
import { samePath } from "./verify";

/** The most steps (requests to the model) of one attempt at one requirement. */
export const REQUIREMENT_STEPS = 30;
/** The attempts at one requirement: the first, and one more after a check that failed. */
export const MAX_ATTEMPTS = 2;
/** The passes over the mission: the first, and one relaunch by the gate of what is missing. */
export const MAX_MISSION_ATTEMPTS = 2;
/** The most steps of the whole mission's work, the final text included. */
export const MAX_MISSION_STEPS = 300;
/** The fewest requirements (deferred ones left out) a mission needs to be orchestrated. */
export const MIN_ORCHESTRATED = 2;
/** The most steps of the final text, after the gate (its claims check's correction included). */
export const SUMMARY_STEPS = 5;
/**
 * A requirement after the first starts in a fresh window (P2w's hand-over of the steps before)
 * when the open answer's steps hold more than one part in this many of the window.
 */
export const FRESH_WINDOW_SHARE = 2;

/** The tool that ends a requirement's step (model-facing name). */
export const FINISH_REQUIREMENT = "finish_requirement";
export const FINISH_STATES = ["implemented", "blocked"] as const;
export type FinishState = (typeof FINISH_STATES)[number];
/** The longest sentence kept from `finish_requirement`'s note. */
export const MAX_FINISH_NOTE_CHARS = 500;

/** How a requirement's step ended, as the model said it with `finish_requirement`. */
export interface Finish {
  state: FinishState;
  note: string;
}

/** `finish_requirement` as the model reads it: offered only inside a requirement's step. */
export const FINISH_REQUIREMENT_DEFINITION = {
  type: "function" as const,
  function: {
    name: FINISH_REQUIREMENT,
    description:
      "End your work on the mission's current requirement. Call it once the requirement is done (state implemented), or when it cannot be done (state blocked, with the reason in note). The editor then runs the requirement's checks; it alone calls a requirement verified.",
    parameters: {
      type: "object",
      properties: {
        requirement: {
          type: "string",
          description: "The id of the current requirement, such as R2.",
        },
        state: {
          type: "string",
          enum: [...FINISH_STATES],
          description: "implemented when the work is done; blocked when it cannot be done.",
        },
        note: {
          type: "string",
          description: "One sentence: what was done, or why it cannot be done.",
        },
      },
      required: ["requirement", "state"],
      additionalProperties: false,
    },
  },
};

/** What a call of `finish_requirement` gives: the finish read, and the result the model reads. */
export type FinishReading =
  { ok: true; finish: Finish; result: string } | { ok: false; result: string };

/**
 * Reads a call of `finish_requirement` in the step of requirement `focus`: a JSON object naming
 * that requirement and one of the two states. Anything else is a result the model reads, never a
 * finish.
 */
export function readFinish(argumentsText: string, focus: string): FinishReading {
  let value: unknown;
  try {
    value = argumentsText.trim() === "" ? {} : JSON.parse(argumentsText);
  } catch {
    value = undefined;
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { ok: false, result: "Error: invalid arguments: the arguments are not a JSON object." };
  }
  const record = value as Record<string, unknown>;
  const requirement = typeof record["requirement"] === "string" ? record["requirement"].trim() : "";
  if (requirement.toUpperCase() !== focus) {
    return {
      ok: false,
      result: `Error: the requirement of this step is ${focus}: call ${FINISH_REQUIREMENT} with requirement "${focus}".`,
    };
  }
  const state = record["state"];
  if (state !== "implemented" && state !== "blocked") {
    return {
      ok: false,
      result: `Error: invalid arguments: state must be "implemented" or "blocked".`,
    };
  }
  const note =
    typeof record["note"] === "string"
      ? record["note"].replace(/\s+/g, " ").trim().slice(0, MAX_FINISH_NOTE_CHARS)
      : "";
  return {
    ok: true,
    finish: { state, note },
    result:
      state === "implemented"
        ? `Recorded: ${focus} is implemented. The editor now runs its checks.`
        : `Recorded: ${focus} is blocked. The editor goes on with the requirements that do not depend on it.`,
  };
}

/** The result of `finish_requirement` called outside a requirement's step. */
export const NO_FOCUS_RESULT = `Error: ${FINISH_REQUIREMENT} is only for a step of a mission's requirement.`;

/** Whether the editor drives this mission one requirement at a time (two or more not deferred). */
export function isOrchestrated(mission: Mission): boolean {
  return (
    mission.requirements.filter((requirement) => requirement.state !== "deferred").length >=
    MIN_ORCHESTRATED
  );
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
 * The blocked requirement a failing check comes from (D-140, found by the agent's walk): the
 * project's commands check the whole project, so once a requirement is blocked with its check
 * failing, the same command fails for every requirement after it. A failure is inherited when a
 * blocked requirement's newest run of the same check failed too, with no fewer failed tests when
 * both runs counted them; a requirement whose change adds failures is still sent back.
 */
export function inheritedFrom(
  mission: Mission,
  requirement: Requirement,
  failing: Evidence | undefined = failingCheck(requirement),
): string | undefined {
  if (failing === undefined) {
    return undefined;
  }
  const key = `${failing.kind}\n${failing.command ?? ""}`;
  for (const other of mission.requirements) {
    if (other.id === requirement.id || other.state !== "blocked") {
      continue;
    }
    let theirs: Evidence | undefined;
    for (const evidence of other.evidence) {
      if (
        evidence.stage !== "before" &&
        `${evidence.kind}\n${evidence.command ?? ""}` === key &&
        (theirs === undefined || evidence.at >= theirs.at)
      ) {
        theirs = evidence;
      }
    }
    if (
      theirs !== undefined &&
      (theirs.outcome === "failed" || theirs.outcome === "interrupted") &&
      !(
        failing.failures !== undefined &&
        theirs.failures !== undefined &&
        failing.failures > theirs.failures
      )
    ) {
      return other.id;
    }
  }
  return undefined;
}

/**
 * Whether a requirement still needs work: never done, or done with a check that fails now and
 * not as it already did for a blocked requirement.
 */
function needsWork(mission: Mission, requirement: Requirement): boolean {
  if (requirement.state === "pending" || requirement.state === "in_progress") {
    return true;
  }
  if (requirement.state !== "implemented") {
    return false;
  }
  const failing = failingCheck(requirement);
  return failing !== undefined && inheritedFrom(mission, requirement, failing) === undefined;
}

/**
 * The mission with the note of each requirement done whose check fails as it did for a blocked
 * one, so the card and the model read why it is not sent back.
 */
export function withInheritedNotes(mission: Mission): Mission {
  let current = mission;
  for (const requirement of mission.requirements) {
    if (requirement.state !== "implemented") {
      continue;
    }
    const from = inheritedFrom(current, requirement);
    const note = from === undefined ? undefined : `${INHERITED_NOTE} ${from}`;
    if (note !== undefined && requirement.note !== note) {
      current = withState(current, requirement.id, "implemented", "engine", note);
    }
  }
  return current;
}

/**
 * The requirements to work on, by id, in the order of their dependencies: a requirement comes
 * after those it depends on (an id the mission does not hold is left out); among those free to
 * go, the list's own order. A cycle is broken in the list's order.
 */
export function workOrder(mission: Mission): string[] {
  const ids = new Set(mission.requirements.map((requirement) => requirement.id));
  const placed = new Set<string>();
  const order: Requirement[] = [];
  const left = [...mission.requirements];
  while (left.length > 0) {
    const free = left.findIndex((requirement) =>
      requirement.dependsOn.every((id) => !ids.has(id) || id === requirement.id || placed.has(id)),
    );
    const index = free < 0 ? 0 : free;
    const [next] = left.splice(index, 1) as [Requirement];
    placed.add(next.id);
    order.push(next);
  }
  return order
    .filter((requirement) => needsWork(mission, requirement))
    .map((requirement) => requirement.id);
}

/** The first requirement this one depends on that is blocked, if any. */
export function blockedDependency(mission: Mission, requirement: Requirement): string | undefined {
  return requirement.dependsOn.find(
    (id) =>
      id !== requirement.id &&
      mission.requirements.some((other) => other.id === id && other.state === "blocked"),
  );
}

/**
 * The other requirements whose files a step changed when it changed none of its own requirement's
 * (off-topic, D-140): empty when the requirement names no file, or the step changed one of them.
 */
export function offTopicOf(
  mission: Mission,
  requirement: Requirement,
  paths: readonly string[],
): string[] {
  if (requirement.files.length === 0 || paths.length === 0) {
    return [];
  }
  const own = (files: readonly string[]): boolean =>
    paths.some((path) => files.some((file) => samePath(file, path)));
  if (own(requirement.files)) {
    return [];
  }
  return mission.requirements
    .filter((other) => other.id !== requirement.id && own(other.files))
    .map((other) => other.id);
}

/** What the gate found: its verdict, and the `must` requirements in each case. */
export interface Gate {
  verdict: GateVerdict;
  /** Never done, or done with a check that fails now: work left. */
  workLeft: string[];
  blocked: string[];
  /** Done, nothing failing, but not proved by the editor's checks. */
  unverified: string[];
}

/**
 * The completion gate: every `must` requirement verified or deferred (`verified`); else blocked or
 * work left (`incomplete`); else some are done without proof (`unverified`). A `should`
 * requirement never keeps the mission from its verdict.
 */
export function gateOf(mission: Mission): Gate {
  const must = mission.requirements.filter((requirement) => requirement.priority === "must");
  const workLeft = must
    .filter((requirement) => needsWork(mission, requirement))
    .map((requirement) => requirement.id);
  const blocked = must
    .filter((requirement) => requirement.state === "blocked")
    .map((requirement) => requirement.id);
  const unverified = must
    .filter(
      (requirement) => requirement.state === "implemented" && !needsWork(mission, requirement),
    )
    .map((requirement) => requirement.id);
  const verdict: GateVerdict = canFinish(mission)
    ? "verified"
    : workLeft.length > 0 || blocked.length > 0
      ? "incomplete"
      : "unverified";
  return { verdict, workLeft, blocked, unverified };
}

/** The gate's relaunch: the requirements with work left go back to pending, one attempt more. */
export function relaunch(mission: Mission, ids: readonly string[]): Mission {
  let current = mission;
  for (const id of ids) {
    const found = current.requirements.find((requirement) => requirement.id === id);
    if (found !== undefined && found.state !== "pending") {
      const changed = setRequirementState(current, id, "pending", "engine");
      if (changed.ok) {
        current = changed.mission;
      }
    }
  }
  return { ...current, attempts: current.attempts + 1 };
}

// --- What the model reads ---------------------------------------------------------------------------

/** How a requirement's step is asked: the first, the next, again after a failed check, a nudge. */
export type Ask =
  | { kind: "first" }
  | { kind: "next" }
  | { kind: "retry"; evidence: Evidence; attempt: number }
  | { kind: "nudge" };

/**
 * The requirement's step in the system message (model-facing, neutral): this requirement only,
 * what done means, its files, and how the step ends.
 */
export function focusText(requirement: Requirement): string {
  const done =
    requirement.acceptance.length === 0 ? "" : ` Done when: ${requirement.acceptance.join("; ")}.`;
  const files =
    requirement.files.length === 0 ? "" : ` Its files: ${requirement.files.join(", ")}.`;
  return `This step of the mission: ${requirement.id} only: ${requirement.text}.${done}${files} The other requirements have steps of their own: do not work on them now. When ${requirement.id} is done, call ${FINISH_REQUIREMENT} with requirement "${requirement.id}" and state "implemented"; if it cannot be done, call it with state "blocked" and the reason in note. The editor then runs its checks.`;
}

/**
 * The editor's message that opens a requirement's step after another (model-facing, neutral): the
 * next requirement, the check that failed with the end of its output, or a nudge.
 */
export function askText(requirement: Requirement, ask: Ask): string {
  switch (ask.kind) {
    case "first":
    case "next":
      return `The editor took the next requirement of the mission: ${requirement.id}: ${requirement.text}. Work on it only, then call ${FINISH_REQUIREMENT}.`;
    case "retry": {
      const tail = ask.evidence.outputTail?.trim() ?? "";
      const output = tail === "" ? "" : `\nThe end of its output:\n${tail}`;
      return `The editor checked ${requirement.id} and a check does not pass: ${evidenceLine(ask.evidence)}.${output}\nThis is attempt ${ask.attempt} of ${MAX_ATTEMPTS} for ${requirement.id}: correct the work, then call ${FINISH_REQUIREMENT}.`;
    }
    case "nudge":
      return `Your step ended without a change and without ${FINISH_REQUIREMENT} for ${requirement.id}. Do the work of ${requirement.id} now, then call ${FINISH_REQUIREMENT}; if it cannot be done, call it with state "blocked" and the reason in note.`;
  }
}

const STATE_WORDS: Record<RequirementState, string> = {
  pending: "not done",
  in_progress: "not finished",
  implemented: "done, not verified by the editor's checks",
  verified: "verified by the editor's checks",
  blocked: "blocked",
  deferred: "deferred by the user",
};

/**
 * The editor's message after the gate (model-facing, neutral): each requirement's state, then the
 * final answer asked for, short, without new work.
 */
export function summaryText(mission: Mission): string {
  const lines = mission.requirements.map((requirement) => {
    const note = requirement.note === undefined ? "" : ` (${requirement.note})`;
    return `- ${requirement.id}: ${STATE_WORDS[requirement.state]}${note}`;
  });
  return `The editor ran the mission's checks. The requirements now:\n${lines.join("\n")}\nWrite the final answer for the user in a few sentences: what was done, and what is not done or not verified, and why. Do not start new work: the mission's work ended.`;
}

/** The note of a requirement the engine blocked: the model stopped without doing anything. */
export const NO_WORK_NOTE = "the model stopped without doing it";
/** The note of a requirement whose step used all its steps without a change. */
export const NO_STEPS_NOTE = "its steps ran out before any change";
/** The note of a requirement blocked by one it depends on; the id follows. */
export const AFTER_BLOCKED_NOTE = "it depends on a blocked requirement:";
/** The note of a requirement blocked by the model's own words, when it gave none. */
export const MODEL_BLOCKED_NOTE = "the model said it cannot be done";
/** The note of a requirement whose check fails as it did for a blocked one; the id follows. */
export const INHERITED_NOTE = "its check fails as it already did after the blocked requirement";

/** Whether the steps of the open answer pass the share of the window that asks for a fresh one. */
export function wantsFreshWindow(stepChars: number, windowChars: number): boolean {
  return stepChars > windowChars / FRESH_WINDOW_SHARE;
}

// --- The loop -------------------------------------------------------------------------------------

/** How a stretch of the agent loop ended (the session's `AgentEnd` fits it). */
export interface WorkEnd {
  outcome: "complete" | "stopped" | "failed";
  steps: number;
  stepLimit: boolean;
  circles?: boolean;
}

/** One step of a requirement: how the loop ended, the finish it was given, the files it changed. */
export interface RequirementWork<E extends WorkEnd> {
  end: E;
  finished?: Finish;
  /** The paths the step changed, as its calls name them. */
  changed: string[];
}

/** The effects of the session the orchestrator drives. */
export interface MissionDriver<E extends WorkEnd> {
  /** The running mission as it is now (the checks change it). */
  mission(): Mission;
  /** Keeps the mission (the store, the card). */
  put(mission: Mission): void;
  /** Runs the agent loop on one requirement's step, within `budget` steps. */
  work(requirement: Requirement, ask: Ask, budget: number): Promise<RequirementWork<E>>;
  /** Runs the requirement's checks and sets its verdict (lot M3's engine, for its plan only). */
  check(id: string): Promise<void>;
  /** Runs every check of the mission once, after the last change, and sets the verdicts. */
  checkAll(): Promise<void>;
  /** The final text after the gate, within `budget` steps. */
  summary(text: string, budget: number): Promise<E>;
  aborted(): boolean;
}

/** How the orchestrated work ended: the last stretch of the loop, the steps, the gate's verdict. */
export interface MissionRun<E extends WorkEnd> {
  end: E | undefined;
  steps: number;
  gate?: Gate;
  stopped: boolean;
}

/** A requirement's new state, set as `actor` may (a refusal leaves the mission as it was). */
function withState(
  mission: Mission,
  id: string,
  state: RequirementState,
  actor: "engine" | "model",
  note?: string,
): Mission {
  const changed = setRequirementState(mission, id, state, actor, note);
  return changed.ok ? changed.mission : mission;
}

/**
 * Drives the running mission to its gate: each requirement with work left, in the order of their
 * dependencies, its attempts and its checks; then every check once and the gate (one relaunch of
 * the work left); then the final text. Ends at once at Stop or a failure of the loop.
 */
export async function runMission<E extends WorkEnd>(
  driver: MissionDriver<E>,
): Promise<MissionRun<E>> {
  let steps = 0;
  let last: E | undefined;
  let first = true;
  const left = (): number => MAX_MISSION_STEPS - steps;
  const find = (id: string): Requirement | undefined =>
    driver.mission().requirements.find((requirement) => requirement.id === id);
  const stopped = (end?: E): MissionRun<E> => ({ end: end ?? last, steps, stopped: true });
  for (let pass = 1; ; pass += 1) {
    for (const id of workOrder(driver.mission())) {
      if (driver.aborted()) {
        return stopped();
      }
      const start = find(id);
      if (start === undefined || !needsWork(driver.mission(), start)) {
        continue;
      }
      const dependency = blockedDependency(driver.mission(), start);
      if (dependency !== undefined) {
        driver.put(
          withState(
            driver.mission(),
            id,
            "blocked",
            "engine",
            `${AFTER_BLOCKED_NOTE} ${dependency}`,
          ),
        );
        continue;
      }
      const failing = failingCheck(start);
      let ask: Ask =
        failing !== undefined
          ? { kind: "retry", evidence: failing, attempt: 1 }
          : first
            ? { kind: "first" }
            : { kind: "next" };
      first = false;
      for (let attempt = 1; attempt <= MAX_ATTEMPTS && left() > 0; attempt += 1) {
        const requirement = find(id) as Requirement;
        driver.put(withState(driver.mission(), id, "in_progress", "engine"));
        const budget = Math.min(REQUIREMENT_STEPS, left());
        const work = await driver.work(requirement, ask, budget);
        steps += work.end.steps;
        last = work.end;
        if (work.end.outcome !== "complete" || driver.aborted()) {
          return stopped(work.end);
        }
        let finished = work.finished;
        const changed = [...work.changed];
        const used = work.end.stepLimit || work.end.circles === true;
        // A step that ended with neither a change nor its finish: one nudge, then blocked.
        if (finished === undefined && changed.length === 0 && !used && budget > work.end.steps) {
          const nudged = await driver.work(
            find(id) as Requirement,
            { kind: "nudge" },
            Math.min(budget - work.end.steps, left()),
          );
          steps += nudged.end.steps;
          last = nudged.end;
          if (nudged.end.outcome !== "complete" || driver.aborted()) {
            return stopped(nudged.end);
          }
          finished = nudged.finished;
          changed.push(...nudged.changed);
        }
        const mission = driver.mission();
        const offTopic = offTopicOf(mission, find(id) as Requirement, changed);
        if (offTopic.length > 0) {
          const copy = {
            ...mission,
            requirements: mission.requirements.map((each) => ({ ...each })),
          };
          const target = copy.requirements.find((each) => each.id === id) as Requirement;
          target.offTopic = [...new Set([...(target.offTopic ?? []), ...offTopic])];
          driver.put(copy);
        }
        if (finished?.state === "blocked") {
          driver.put(
            withState(
              driver.mission(),
              id,
              "blocked",
              "model",
              finished.note === "" ? MODEL_BLOCKED_NOTE : finished.note,
            ),
          );
          break;
        }
        if (finished === undefined && changed.length === 0) {
          driver.put(
            withState(
              driver.mission(),
              id,
              "blocked",
              "engine",
              used ? NO_STEPS_NOTE : NO_WORK_NOTE,
            ),
          );
          break;
        }
        driver.put(withState(driver.mission(), id, "implemented", "model"));
        await driver.check(id);
        if (driver.aborted()) {
          return stopped();
        }
        const now = find(id) as Requirement;
        const fails = failingCheck(now);
        if (now.state === "verified" || fails === undefined) {
          break;
        }
        // It fails as it already did for a blocked requirement: not this one's fault, not sent back.
        if (inheritedFrom(driver.mission(), now, fails) !== undefined) {
          driver.put(withInheritedNotes(driver.mission()));
          break;
        }
        if (attempt >= MAX_ATTEMPTS) {
          driver.put(withState(driver.mission(), id, "blocked", "engine", evidenceLine(fails)));
          break;
        }
        ask = { kind: "retry", evidence: fails, attempt: attempt + 1 };
      }
    }
    if (driver.aborted()) {
      return stopped();
    }
    await driver.checkAll();
    if (driver.aborted()) {
      return stopped();
    }
    driver.put(withInheritedNotes(driver.mission()));
    const gate = gateOf(driver.mission());
    if (gate.workLeft.length > 0 && pass < MAX_MISSION_ATTEMPTS && left() > 0) {
      driver.put(relaunch(driver.mission(), gate.workLeft));
      continue;
    }
    driver.put({ ...driver.mission(), gate: gate.verdict });
    if (left() > 0) {
      const end = await driver.summary(
        summaryText(driver.mission()),
        Math.min(SUMMARY_STEPS, left()),
      );
      steps += end.steps;
      last = end;
      if (end.outcome !== "complete") {
        return { ...stopped(end), gate };
      }
    }
    return { end: last, steps, gate, stopped: false };
  }
}
