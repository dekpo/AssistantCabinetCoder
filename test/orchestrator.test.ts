/**
 * Lot M4 (D-140): the orchestrator and the completion gate, pure. The order of the requirements,
 * `finish_requirement` read strictly, the failing check, the gate's verdicts and its relaunch, and
 * the loop itself against a played driver: each budget, each attempt, the nudge, a dependency
 * blocked, the mission's step limit, Stop, the final text. No editor, no model.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  GATE_VERDICTS,
  parseMissions,
  serializeMissions,
  type Evidence,
  type Mission,
  type Requirement,
} from "../src/ledger";
import {
  AFTER_BLOCKED_NOTE,
  FINISH_REQUIREMENT,
  FINISH_REQUIREMENT_DEFINITION,
  INHERITED_NOTE,
  MAX_ATTEMPTS,
  MAX_MISSION_ATTEMPTS,
  MAX_MISSION_STEPS,
  MIN_ORCHESTRATED,
  MODEL_BLOCKED_NOTE,
  NO_STEPS_NOTE,
  NO_WORK_NOTE,
  REQUIREMENT_STEPS,
  SUMMARY_STEPS,
  askText,
  failingCheck,
  focusText,
  gateOf,
  inheritedFrom,
  isOrchestrated,
  offTopicOf,
  readFinish,
  relaunch,
  runMission,
  summaryText,
  wantsFreshWindow,
  withInheritedNotes,
  workOrder,
  type Ask,
  type Finish,
  type MissionDriver,
  type WorkEnd,
} from "../src/orchestrator";

function requirement(id: string, extra: Partial<Requirement> = {}): Requirement {
  return {
    id,
    text: `Do ${id}`,
    priority: "must",
    dependsOn: [],
    acceptance: [`${id} works`],
    verification: [{ kind: "command", check: "tests", command: "npm test" }],
    files: [`src/${id.toLowerCase()}.js`],
    sentences: [0],
    state: "pending",
    evidence: [],
    ...extra,
  };
}

function missionOf(requirements: Requirement[]): Mission {
  return {
    format: 1,
    id: "c1:0",
    turn: 0,
    request: "Do it all.",
    sentences: ["Do it all."],
    createdAt: 1,
    approved: "auto",
    requirements,
    decisions: [],
    state: "running",
    attempts: 0,
  };
}

const run = (
  outcome: Evidence["outcome"],
  at: number,
  extra: Partial<Evidence> = {},
): Evidence => ({
  kind: "command",
  outcome,
  at,
  afterLastEdit: true,
  command: "npm test",
  ...extra,
});

describe("the constants of the plan", () => {
  it("are the plan's numbers", () => {
    assert.equal(REQUIREMENT_STEPS, 30);
    assert.equal(MAX_ATTEMPTS, 2);
    assert.equal(MAX_MISSION_ATTEMPTS, 2);
    assert.equal(MAX_MISSION_STEPS, 300);
    assert.equal(MIN_ORCHESTRATED, 2);
    assert.deepEqual([...GATE_VERDICTS], ["verified", "unverified", "incomplete"]);
  });

  it("orchestrates two requirements or more, deferred ones left out", () => {
    assert.equal(isOrchestrated(missionOf([requirement("R1")])), false);
    assert.equal(isOrchestrated(missionOf([requirement("R1"), requirement("R2")])), true);
    assert.equal(
      isOrchestrated(missionOf([requirement("R1"), requirement("R2", { state: "deferred" })])),
      false,
    );
  });
});

describe("finish_requirement", () => {
  it("is a tool of two states, the requirement named", () => {
    assert.equal(FINISH_REQUIREMENT_DEFINITION.function.name, FINISH_REQUIREMENT);
    assert.deepEqual(FINISH_REQUIREMENT_DEFINITION.function.parameters.required, [
      "requirement",
      "state",
    ]);
  });

  it("reads the step's requirement and one of the two states", () => {
    const done = readFinish(
      '{"requirement":"R2","state":"implemented","note":" all  done "}',
      "R2",
    );
    assert.ok(done.ok);
    assert.deepEqual(done.finish, { state: "implemented", note: "all done" });
    assert.match(done.result, /R2 is implemented/);
    const blocked = readFinish('{"requirement":"r2","state":"blocked"}', "R2");
    assert.ok(blocked.ok);
    assert.equal(blocked.finish.state, "blocked");
  });

  it("refuses another requirement, another state or no object, and never sets verified", () => {
    const other = readFinish('{"requirement":"R1","state":"implemented"}', "R2");
    assert.equal(other.ok, false);
    assert.match(other.result, /the requirement of this step is R2/);
    assert.equal(readFinish('{"requirement":"R2","state":"verified"}', "R2").ok, false);
    assert.equal(readFinish("[1]", "R2").ok, false);
    assert.equal(readFinish("{not json", "R2").ok, false);
  });
});

describe("the order of the work", () => {
  it("puts a requirement after those it depends on, else the list's order", () => {
    const mission = missionOf([
      requirement("R1", { dependsOn: ["R3"] }),
      requirement("R2"),
      requirement("R3"),
    ]);
    assert.deepEqual(workOrder(mission), ["R2", "R3", "R1"]);
  });

  it("breaks a cycle in the list's order and ignores an unknown id", () => {
    const mission = missionOf([
      requirement("R1", { dependsOn: ["R2"] }),
      requirement("R2", { dependsOn: ["R1", "R9"] }),
    ]);
    assert.deepEqual(workOrder(mission), ["R1", "R2"]);
  });

  it("leaves out what is verified, blocked, deferred, or done with nothing failing", () => {
    const mission = missionOf([
      requirement("R1", { state: "verified" }),
      requirement("R2", { state: "blocked" }),
      requirement("R3", { state: "deferred" }),
      requirement("R4", { state: "implemented", evidence: [run("passed", 5)] }),
      requirement("R5", { state: "implemented", evidence: [run("failed", 5)] }),
      requirement("R6"),
    ]);
    assert.deepEqual(workOrder(mission), ["R5", "R6"]);
  });
});

describe("the failing check", () => {
  it("is the newest of each check, after the last edit, failed or interrupted", () => {
    assert.equal(
      failingCheck(requirement("R1", { evidence: [run("failed", 1), run("passed", 2)] })),
      undefined,
    );
    assert.equal(
      failingCheck(requirement("R1", { evidence: [run("passed", 1), run("failed", 2)] }))?.at,
      2,
    );
    assert.equal(
      failingCheck(requirement("R1", { evidence: [run("interrupted", 3)] }))?.outcome,
      "interrupted",
    );
    assert.equal(
      failingCheck(requirement("R1", { evidence: [run("failed", 3, { afterLastEdit: false })] })),
      undefined,
    );
    // The run before an implementation fails on purpose: never a failure to send back.
    assert.equal(
      failingCheck(requirement("R1", { evidence: [run("failed", 3, { stage: "before" })] })),
      undefined,
    );
    // Not run, impossible, unknown: nothing the model can correct.
    assert.equal(failingCheck(requirement("R1", { evidence: [run("not_run", 3)] })), undefined);
  });
});

describe("a failure a blocked requirement left", () => {
  const blocked = requirement("R1", {
    state: "blocked",
    evidence: [run("failed", 5, { failures: 1 })],
  });

  it("is inherited when a blocked requirement's same check failed with as many failures", () => {
    const done = requirement("R2", {
      state: "implemented",
      evidence: [run("failed", 9, { failures: 1 })],
    });
    assert.equal(inheritedFrom(missionOf([blocked, done]), done), "R1");
    // Counted on one side only: inherited (the plain exit code says nothing more).
    const uncounted = requirement("R2", { state: "implemented", evidence: [run("failed", 9)] });
    assert.equal(inheritedFrom(missionOf([blocked, uncounted]), uncounted), "R1");
  });

  it("is the requirement's own when it adds failures, or no blocked one failed that check", () => {
    const worse = requirement("R2", {
      state: "implemented",
      evidence: [run("failed", 9, { failures: 2 })],
    });
    assert.equal(inheritedFrom(missionOf([blocked, worse]), worse), undefined);
    const otherCheck = requirement("R2", {
      state: "implemented",
      evidence: [run("failed", 9, { command: "npm run build" })],
    });
    assert.equal(inheritedFrom(missionOf([blocked, otherCheck]), otherCheck), undefined);
    const pending = { ...blocked, state: "implemented" as const };
    const done = requirement("R2", {
      state: "implemented",
      evidence: [run("failed", 9, { failures: 1 })],
    });
    assert.equal(inheritedFrom(missionOf([pending, done]), done), undefined);
  });

  it("is no work left: the gate says it unverified, never relaunches it, and the card says why", () => {
    const done = requirement("R2", {
      state: "implemented",
      evidence: [run("failed", 9, { failures: 1 })],
    });
    const mission = missionOf([blocked, done]);
    assert.deepEqual(workOrder(mission), []);
    const gate = gateOf(mission);
    assert.deepEqual(gate.workLeft, []);
    assert.deepEqual(gate.unverified, ["R2"]);
    assert.equal(gate.verdict, "incomplete");
    const noted = withInheritedNotes(mission);
    assert.equal(noted.requirements[1]?.note, `${INHERITED_NOTE} R1`);
    assert.equal(noted.requirements[1]?.state, "implemented");
    assert.equal(withInheritedNotes(noted), noted, "written once");
  });
});

describe("off-topic", () => {
  it("names the requirements whose files the step changed instead of its own", () => {
    const mission = missionOf([
      requirement("R1"),
      requirement("R2"),
      requirement("R3", { files: [] }),
    ]);
    const [r1] = mission.requirements as [Requirement];
    assert.deepEqual(offTopicOf(mission, r1, ["src/r2.js"]), ["R2"]);
    assert.deepEqual(offTopicOf(mission, r1, ["src/r1.js", "src/r2.js"]), []);
    assert.deepEqual(offTopicOf(mission, r1, ["src/other.js"]), []);
    assert.deepEqual(
      offTopicOf(mission, mission.requirements[2] as Requirement, ["src/r2.js"]),
      [],
    );
  });
});

describe("the completion gate", () => {
  it("is verified when every must is verified or deferred", () => {
    const gate = gateOf(
      missionOf([
        requirement("R1", { state: "verified" }),
        requirement("R2", { state: "deferred" }),
        requirement("R3", { priority: "should", state: "blocked" }),
      ]),
    );
    assert.equal(gate.verdict, "verified");
  });

  it("is unverified when nothing fails or is left but a must lacks proof", () => {
    const gate = gateOf(
      missionOf([
        requirement("R1", { state: "verified" }),
        requirement("R2", { state: "implemented", evidence: [run("not_run", 2)] }),
      ]),
    );
    assert.equal(gate.verdict, "unverified");
    assert.deepEqual(gate.unverified, ["R2"]);
  });

  it("is incomplete with a must blocked, failing or never done", () => {
    const gate = gateOf(
      missionOf([
        requirement("R1", { state: "blocked" }),
        requirement("R2", { state: "implemented", evidence: [run("failed", 2)] }),
        requirement("R3"),
      ]),
    );
    assert.equal(gate.verdict, "incomplete");
    assert.deepEqual(gate.blocked, ["R1"]);
    assert.deepEqual(gate.workLeft, ["R2", "R3"]);
  });

  it("relaunches the work left: pending again, one attempt more", () => {
    const mission = missionOf([
      requirement("R1", { state: "implemented", evidence: [run("failed", 2)] }),
      requirement("R2", { state: "verified" }),
    ]);
    const again = relaunch(mission, ["R1"]);
    assert.equal(again.requirements[0]?.state, "pending");
    assert.equal(again.requirements[1]?.state, "verified");
    assert.equal(again.attempts, 1);
  });

  it("is kept in the mission's file, and a wrong verdict drops the mission", () => {
    const mission = {
      ...missionOf([requirement("R1", { offTopic: ["R2"] }), requirement("R2")]),
      gate: "incomplete" as const,
    };
    const read = parseMissions(serializeMissions("c1", [mission]), "c1");
    assert.equal(read?.[0]?.gate, "incomplete");
    assert.deepEqual(read?.[0]?.requirements[0]?.offTopic, ["R2"]);
    const wrong = serializeMissions("c1", [mission]).replace('"incomplete"', '"finished"');
    assert.equal(parseMissions(wrong, "c1"), undefined);
  });
});

describe("what the model reads", () => {
  it("focuses the step on one requirement and says how it ends", () => {
    const text = focusText(requirement("R2"));
    assert.match(text, /R2 only: Do R2\./);
    assert.match(text, /Done when: R2 works\./);
    assert.match(text, /Its files: src\/r2\.js\./);
    assert.match(text, /call finish_requirement with requirement "R2"/);
  });

  it("sends a failed check back with its evidence and the end of its output", () => {
    const ask: Ask = {
      kind: "retry",
      evidence: run("failed", 3, { exit: 1, outputTail: "AssertionError: 2 !== 3" }),
      attempt: 2,
    };
    const text = askText(requirement("R1"), ask);
    assert.match(text, /npm test: failed \(exit code 1\)/);
    assert.match(text, /AssertionError: 2 !== 3/);
    assert.match(text, /attempt 2 of 2 for R1/);
    assert.match(
      askText(requirement("R1"), { kind: "nudge" }),
      /without a change and without finish_requirement/,
    );
  });

  it("asks for the final text with each requirement's state", () => {
    const text = summaryText(
      missionOf([
        requirement("R1", { state: "verified" }),
        requirement("R2", { state: "blocked", note: "no database" }),
      ]),
    );
    assert.match(text, /R1: verified by the editor's checks/);
    assert.match(text, /R2: blocked \(no database\)/);
    assert.match(text, /Do not start new work/);
  });

  it("wants a fresh window past half of it", () => {
    assert.equal(wantsFreshWindow(500, 1000), false);
    assert.equal(wantsFreshWindow(501, 1000), true);
  });
});

// --- The loop, against a played driver -------------------------------------------------------------

interface Played {
  end?: Partial<WorkEnd>;
  finished?: Finish;
  changed?: string[];
  /** What the requirement's checks give after this step. */
  check?: Evidence["outcome"];
}

class Driver implements MissionDriver<WorkEnd> {
  current: Mission;
  readonly asks: { id: string; ask: Ask["kind"]; budget: number }[] = [];
  readonly checks: string[] = [];
  checkAlls = 0;
  summaries: { text: string; budget: number }[] = [];
  stopAfter: number | undefined;
  private clock = 10;
  constructor(
    mission: Mission,
    readonly plays: Record<string, Played[]>,
    private readonly all: (mission: Mission) => Mission = (mission) => mission,
  ) {
    this.current = mission;
  }
  mission(): Mission {
    return this.current;
  }
  put(mission: Mission): void {
    this.current = mission;
  }
  aborted(): boolean {
    return this.stopAfter !== undefined && this.asks.length >= this.stopAfter;
  }
  private pending = new Map<string, Played>();
  work(requirement: Requirement, ask: Ask, budget: number) {
    this.asks.push({ id: requirement.id, ask: ask.kind, budget });
    const list = this.plays[requirement.id] ?? [];
    const played = list.shift() ?? {};
    this.pending.set(requirement.id, played);
    const end: WorkEnd = { outcome: "complete", steps: 3, stepLimit: false, ...played.end };
    return Promise.resolve({
      end,
      ...(played.finished === undefined ? {} : { finished: played.finished }),
      changed: played.changed ?? [],
    });
  }
  check(id: string) {
    this.checks.push(id);
    const outcome = this.pending.get(id)?.check ?? "passed";
    this.clock += 1;
    const copy = JSON.parse(JSON.stringify(this.current)) as Mission;
    const target = copy.requirements.find((each) => each.id === id) as Requirement;
    target.evidence.push(run(outcome, this.clock));
    if (outcome === "passed") {
      target.state = "verified";
    }
    this.current = copy;
    return Promise.resolve();
  }
  checkAll() {
    this.checkAlls += 1;
    this.current = this.all(this.current);
    return Promise.resolve();
  }
  summary(text: string, budget: number) {
    this.summaries.push({ text, budget });
    return Promise.resolve({ outcome: "complete" as const, steps: 1, stepLimit: false });
  }
}

const implemented: Finish = { state: "implemented", note: "" };

describe("the loop", () => {
  it("works one requirement at a time, checks each, then the gate and the final text", async () => {
    const driver = new Driver(
      missionOf([requirement("R1"), requirement("R2", { dependsOn: ["R1"] })]),
      {
        R1: [{ finished: implemented, changed: ["src/r1.js"] }],
        R2: [{ changed: ["src/r2.js"] }],
      },
    );
    const ran = await runMission(driver);
    assert.deepEqual(
      driver.asks.map((ask) => `${ask.id}:${ask.ask}:${ask.budget}`),
      ["R1:first:30", "R2:next:30"],
    );
    assert.deepEqual(driver.checks, ["R1", "R2"]);
    assert.equal(driver.checkAlls, 1);
    assert.equal(ran.gate?.verdict, "verified");
    assert.equal(driver.current.gate, "verified");
    assert.equal(driver.summaries.length, 1);
    assert.equal(driver.summaries[0]?.budget, SUMMARY_STEPS);
    assert.equal(ran.steps, 3 + 3 + 1);
    assert.equal(ran.stopped, false);
  });

  it("sends a failed check back once, then blocks the requirement with its evidence", async () => {
    const driver = new Driver(missionOf([requirement("R1"), requirement("R2")]), {
      R1: [
        { finished: implemented, changed: ["src/r1.js"], check: "failed" },
        { finished: implemented, changed: ["src/r1.js"], check: "failed" },
      ],
      R2: [{ finished: implemented, changed: ["src/r2.js"] }],
    });
    const ran = await runMission(driver);
    assert.deepEqual(
      driver.asks.map((ask) => `${ask.id}:${ask.ask}`),
      ["R1:first", "R1:retry", "R2:next"],
    );
    const r1 = driver.current.requirements[0] as Requirement;
    assert.equal(r1.state, "blocked");
    assert.match(r1.note ?? "", /npm test: failed/);
    // The others that do not depend on it went on, and the gate says it.
    assert.equal(driver.current.requirements[1]?.state, "verified");
    assert.equal(ran.gate?.verdict, "incomplete");
  });

  it("a retry that passes verifies it", async () => {
    const driver = new Driver(missionOf([requirement("R1"), requirement("R2")]), {
      R1: [
        { finished: implemented, changed: ["src/r1.js"], check: "failed" },
        { finished: implemented, changed: ["src/r1.js"] },
      ],
      R2: [{ finished: implemented, changed: ["src/r2.js"] }],
    });
    const ran = await runMission(driver);
    assert.equal(driver.current.requirements[0]?.state, "verified");
    assert.equal(ran.gate?.verdict, "verified");
  });

  it("nudges a step that ended with nothing, once, then blocks it", async () => {
    const driver = new Driver(missionOf([requirement("R1"), requirement("R2")]), {
      R1: [{}, {}],
      R2: [{}, { finished: implemented, changed: ["src/r2.js"] }],
    });
    await runMission(driver);
    assert.deepEqual(
      driver.asks.map((ask) => `${ask.id}:${ask.ask}:${ask.budget}`),
      ["R1:first:30", "R1:nudge:27", "R2:next:30", "R2:nudge:27"],
    );
    assert.equal(driver.current.requirements[0]?.state, "blocked");
    assert.equal(driver.current.requirements[0]?.note, NO_WORK_NOTE);
    assert.equal(driver.current.requirements[1]?.state, "verified");
  });

  it("reads a step without its finish from its edits", async () => {
    const driver = new Driver(missionOf([requirement("R1"), requirement("R2")]), {
      R1: [{ changed: ["src/r1.js"], check: "not_run" }],
      R2: [{ changed: ["src/r2.js"] }],
    });
    const ran = await runMission(driver);
    assert.equal(driver.current.requirements[0]?.state, "implemented");
    assert.equal(ran.gate?.verdict, "unverified");
  });

  it("takes the model's blocked with its sentence, and blocks what depends on it", async () => {
    const driver = new Driver(
      missionOf([requirement("R1"), requirement("R2", { dependsOn: ["R1"] }), requirement("R3")]),
      {
        R1: [{ finished: { state: "blocked", note: "" } }],
        R3: [{ finished: implemented, changed: ["src/r3.js"] }],
      },
    );
    await runMission(driver);
    assert.deepEqual(
      driver.asks.map((ask) => ask.id),
      ["R1", "R3"],
    );
    assert.equal(driver.current.requirements[0]?.note, MODEL_BLOCKED_NOTE);
    assert.equal(driver.current.requirements[1]?.state, "blocked");
    assert.equal(driver.current.requirements[1]?.note, `${AFTER_BLOCKED_NOTE} R1`);
    assert.equal(driver.current.requirements[2]?.state, "verified");
  });

  it("a step that used its budget without a change is blocked, never nudged", async () => {
    const driver = new Driver(missionOf([requirement("R1"), requirement("R2")]), {
      R1: [{ end: { steps: 30, stepLimit: true } }],
      R2: [{ finished: implemented, changed: ["src/r2.js"] }],
    });
    await runMission(driver);
    assert.deepEqual(
      driver.asks.map((ask) => ask.ask),
      ["first", "next"],
    );
    assert.equal(driver.current.requirements[0]?.note, NO_STEPS_NOTE);
  });

  it("notes a step that changed another requirement's files", async () => {
    const driver = new Driver(missionOf([requirement("R1"), requirement("R2")]), {
      R1: [{ finished: implemented, changed: ["src/r2.js"], check: "not_run" }],
      R2: [{ finished: implemented, changed: ["src/r2.js"] }],
    });
    await runMission(driver);
    assert.deepEqual(driver.current.requirements[0]?.offTopic, ["R2"]);
  });

  it("relaunches once what the gate finds failing after the last change", async () => {
    let breaks = true;
    const driver = new Driver(
      missionOf([requirement("R1"), requirement("R2")]),
      {
        R1: [
          { finished: implemented, changed: ["src/r1.js"] },
          { finished: implemented, changed: ["src/r1.js"] },
        ],
        R2: [{ finished: implemented, changed: ["src/r2.js"] }],
      },
      (mission) => {
        // The gate's checks: R2's change broke R1 the first time.
        const copy = JSON.parse(JSON.stringify(mission)) as Mission;
        if (breaks) {
          breaks = false;
          const r1 = copy.requirements[0] as Requirement;
          r1.state = "implemented";
          r1.evidence.push(run("failed", 99));
        }
        return copy;
      },
    );
    const ran = await runMission(driver);
    assert.deepEqual(
      driver.asks.map((ask) => `${ask.id}:${ask.ask}`),
      ["R1:first", "R2:next", "R1:retry"],
    );
    assert.equal(driver.checkAlls, 2);
    assert.equal(driver.current.attempts, 1);
    assert.equal(ran.gate?.verdict, "verified");
  });

  it("relaunches at most once", async () => {
    const driver = new Driver(missionOf([requirement("R1"), requirement("R2")]), {}, (mission) => {
      const copy = JSON.parse(JSON.stringify(mission)) as Mission;
      const r1 = copy.requirements[0] as Requirement;
      r1.state = "implemented";
      r1.evidence.push(run("failed", 1000 + copy.attempts));
      return copy;
    });
    for (const id of ["R1", "R2"]) {
      driver.plays[id] = Array.from({ length: 6 }, () => ({
        finished: implemented,
        changed: [`src/${id.toLowerCase()}.js`],
      }));
    }
    const ran = await runMission(driver);
    assert.equal(driver.checkAlls, MAX_MISSION_ATTEMPTS);
    assert.equal(ran.gate?.verdict, "incomplete");
    assert.equal(driver.current.gate, "incomplete");
  });

  it("ends at once at Stop, without the gate or the final text", async () => {
    const driver = new Driver(missionOf([requirement("R1"), requirement("R2")]), {
      R1: [{ finished: implemented, changed: ["src/r1.js"] }],
    });
    driver.stopAfter = 1;
    const ran = await runMission(driver);
    assert.equal(ran.stopped, true);
    assert.deepEqual(
      driver.asks.map((ask) => ask.id),
      ["R1"],
    );
    assert.equal(driver.checkAlls, 0);
    assert.equal(driver.summaries.length, 0);
    assert.equal(driver.current.gate, undefined);
  });

  it("ends at once when the loop stops or fails", async () => {
    const driver = new Driver(missionOf([requirement("R1"), requirement("R2")]), {
      R1: [{ end: { outcome: "failed" } }],
    });
    const ran = await runMission(driver);
    assert.equal(ran.stopped, true);
    assert.equal(ran.end?.outcome, "failed");
    assert.equal(driver.checks.length, 0);
  });

  it("bounds the whole mission's steps", async () => {
    const requirements = Array.from({ length: 12 }, (_, index) => requirement(`R${index + 1}`));
    const plays: Record<string, Played[]> = {};
    for (const each of requirements) {
      plays[each.id] = [
        { end: { steps: 30, stepLimit: true }, changed: [each.files[0] as string] },
      ];
    }
    const driver = new Driver(missionOf(requirements), plays);
    const ran = await runMission(driver);
    assert.equal(driver.asks.length, MAX_MISSION_STEPS / 30);
    assert.equal(ran.steps, MAX_MISSION_STEPS);
    assert.equal(driver.summaries.length, 0, "no step left for the final text");
    assert.equal(ran.gate?.verdict, "incomplete");
    assert.equal(driver.current.requirements[11]?.state, "pending");
  });
});
