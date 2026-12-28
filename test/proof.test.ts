// Lot M4b (D-141 point 1, D-142): "verified" only on a proof that looks at the requirement. The
// night of 27 to 28 December 2026 found the engine calling verified what was not done, three ways:
// an absence (fixed in M4, `test/absence.test.ts`, lesson 193); new routes of a server on "the
// project's tests pass and its own file changed" while those tests never call them (`cabinet-xxl`,
// task 39, run 4, lesson 194); and a documentation file that changed while the old word was still
// in it (`coder-medium`, task 54, run 2, D-140 point 11). The projects are invented.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  newMission,
  setRequirementState,
  type Evidence,
  type Mission,
  type ProposedRequirement,
} from "../src/ledger";
import {
  asksAbsence,
  ownTestFiles,
  readProfile,
  unprovenOf,
  verdictOf,
  withEvidence,
  withPlans,
  withVerdicts,
  type ChangedFile,
} from "../src/verify";

const UNITTEST = readProfile({
  files: new Map(),
  marks: new Set(),
  pythonTests: "tests",
  python: "python",
});
const TESTS = "python -m unittest discover -s tests";

function proposed(text: string, files: string[], testFirst = false): ProposedRequirement {
  return {
    text,
    priority: "must",
    dependsOn: [],
    acceptance: [],
    files,
    sentences: [0],
    ...(testFirst ? { testFirst: true as const } : {}),
  };
}

function missionOf(...requirements: ProposedRequirement[]): Mission {
  const made = newMission({
    conversationId: "m4bproof-0a1b2c3d",
    turn: 0,
    request: "Do the work.",
    sentences: ["Do the work."],
    createdAt: 1000,
    requirements,
    plan: false,
  });
  assert.ok(made !== undefined);
  return withPlans(made, UNITTEST, () => true, false);
}

const passedRun = (at: number, command = TESTS): Evidence => ({
  kind: "command",
  outcome: "passed",
  at,
  afterLastEdit: true,
  command,
  exit: 0,
});

const fileChanged = (at: number, path: string): Evidence => ({
  kind: "file_changed",
  outcome: "passed",
  at,
  afterLastEdit: true,
  command: path,
});

/** Each named requirement done by its step, then every planned check of it passed after the edit. */
function allPassed(mission: Mission, ids: string[]): Mission {
  let current = mission;
  let at = 10;
  for (const id of ids) {
    const done = setRequirementState(current, id, "implemented", "model");
    assert.ok(done.ok);
    current = done.mission;
    const requirement = current.requirements.find((each) => each.id === id);
    assert.ok(requirement !== undefined);
    for (const kind of requirement.verification) {
      at += 1;
      if (kind.kind === "command") {
        current = withEvidence(current, [id], passedRun(at, kind.command));
      } else if (kind.kind === "file_changed") {
        current = withEvidence(current, [id], fileChanged(at, kind.path));
      }
    }
  }
  return current;
}

function stateOf(mission: Mission, id: string): string | undefined {
  return mission.requirements.find((each) => each.id === id)?.state;
}

const ROUTE = "Add POST /books that creates a book and returns it with status 201, in server.py.";

describe("the night's wrong verdicts", () => {
  it("task 39: new routes on a passing suite that never calls them stay implemented", () => {
    const mission = allPassed(missionOf(proposed(ROUTE, ["server.py"])), ["R1"]);
    const changed: ChangedFile[] = [{ path: "server.py", created: false, step: "work" }];
    const requirement = mission.requirements[0];
    assert.ok(requirement !== undefined);
    assert.equal(verdictOf(requirement, true), false);
    const after = withVerdicts(mission, changed);
    assert.equal(stateOf(after, "R1"), "implemented");
    assert.equal(unprovenOf(after.requirements[0] ?? requirement), "suite_only");
  });

  it("task 54: documentation that changed, the old word still in it, stays implemented", () => {
    const text = "Update docs/storage.md and README.md to refer to crate instead of tote.";
    const mission = allPassed(missionOf(proposed(text, ["docs/storage.md", "README.md"])), ["R1"]);
    // The words escape lesson 193's list of absences: the changed files alone decided.
    assert.equal(asksAbsence(mission.requirements[0] ?? assert.fail()), false);
    const changed: ChangedFile[] = [
      { path: "docs/storage.md", created: false, step: "work" },
      { path: "README.md", created: false, step: "work" },
    ];
    const after = withVerdicts(mission, changed);
    assert.equal(stateOf(after, "R1"), "implemented");
    assert.equal(unprovenOf(after.requirements[0] ?? assert.fail()), "docs_only");
  });
});

describe("a test written in the requirement's own work", () => {
  const testFile: ChangedFile = {
    path: "tests/test_books.py",
    created: true,
    step: "work",
    requirement: "R1",
  };
  const server: ChangedFile = {
    path: "server.py",
    created: false,
    step: "work",
    requirement: "R1",
  };

  it("verifies a requirement of code once the suite that holds it passed after the last edit", () => {
    const mission = allPassed(missionOf(proposed(ROUTE, ["server.py"])), ["R1"]);
    const after = withVerdicts(mission, [server, testFile]);
    assert.equal(stateOf(after, "R1"), "verified");
    assert.equal(unprovenOf(after.requirements[0] ?? assert.fail()), undefined);
  });

  it("counts for its requirement only, never for another one's", () => {
    const mission = allPassed(
      missionOf(
        proposed(ROUTE, ["server.py"]),
        proposed("Add DELETE /books/<id> in server.py.", ["server.py"]),
      ),
      ["R1", "R2"],
    );
    const after = withVerdicts(mission, [server, testFile]);
    assert.equal(stateOf(after, "R1"), "verified");
    assert.equal(stateOf(after, "R2"), "implemented");
    assert.deepEqual(ownTestFiles(mission, "R2", [server, testFile]), []);
  });

  it("is the whole work's when the mission has one requirement to do, not when it has two", () => {
    const loose: ChangedFile = { path: "tests/test_books.py", created: true, step: "work" };
    const one = missionOf(proposed(ROUTE, ["server.py"]));
    assert.deepEqual(ownTestFiles(one, "R1", [loose]), ["tests/test_books.py"]);
    const two = missionOf(proposed(ROUTE, ["server.py"]), proposed("Add DELETE.", ["server.py"]));
    assert.deepEqual(ownTestFiles(two, "R1", [loose]), []);
  });

  it("is a new test file: an existing one changed, or a file of code, is no proof", () => {
    const mission = allPassed(missionOf(proposed(ROUTE, ["server.py"])), ["R1"]);
    const edited: ChangedFile = { ...testFile, created: false };
    assert.equal(stateOf(withVerdicts(mission, [server, edited]), "R1"), "implemented");
    const code: ChangedFile = { ...testFile, path: "books.py" };
    assert.equal(stateOf(withVerdicts(mission, [server, code]), "R1"), "implemented");
  });

  it("is no proof when its run passed before the implementation", () => {
    let mission = allPassed(missionOf(proposed(ROUTE, ["server.py"])), ["R1"]);
    mission = withEvidence(mission, ["R1"], {
      kind: "test_first",
      outcome: "passed",
      at: 5,
      afterLastEdit: true,
      command: TESTS,
      stage: "before",
    });
    const written: ChangedFile = { ...testFile, step: "tests" };
    assert.equal(stateOf(withVerdicts(mission, [server, written]), "R1"), "implemented");
  });

  it("never verifies documentation, even with a test written beside it", () => {
    const text = "Write a README section API with the routes.";
    const mission = allPassed(missionOf(proposed(text, ["README.md"])), ["R1"]);
    const readme: ChangedFile = {
      path: "README.md",
      created: false,
      step: "work",
      requirement: "R1",
    };
    assert.equal(stateOf(withVerdicts(mission, [readme, testFile]), "R1"), "implemented");
  });
});
