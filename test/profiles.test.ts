// Lot M4c (D-143): the model profiles (`src/profiles.ts`), the word verified switched off by a
// profile (`verify.withVerdicts`), the proof kept on a verified requirement and its saved shape
// (`ledger`), and the bench's trace of it (`test/bench/proof-trace.ts`). The projects are invented.
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, it } from "node:test";
import {
  newMission,
  parseMissions,
  rewindMissions,
  serializeMissions,
  setRequirementState,
  type Evidence,
  type Mission,
  type ProposedRequirement,
} from "../src/ledger";
import {
  MEASURED_PROFILES,
  PROFILES,
  PROFILE_NAMES,
  UNMEASURED_PROFILE,
  isMeasured,
  isProfileName,
  modelProfileOf,
} from "../src/profiles";
import {
  afterLaterEdits,
  proofOf,
  readProfile,
  withEvidence,
  withPlans,
  withVerdicts,
  type ChangedFile,
} from "../src/verify";
import { failedTestNames, proofTraces, testNamesIn } from "./bench/proof-trace";
import { getHealth, getModels } from "../src/client";
import { closeAgents } from "../src/transport";
import {
  STUB_MODES,
  STUB_PROFILE_DEFAULT,
  STUB_PROFILE_MODELS,
  startStub,
} from "./stub-gateway/stub";

describe("the profiles' table", () => {
  it("gives each measured model the profile its measures justified", () => {
    assert.equal(modelProfileOf("coder-large").name, "full");
    assert.equal(modelProfileOf("cabinet-xxl").name, "full");
    assert.equal(modelProfileOf("coder-medium").name, "careful");
    assert.equal(modelProfileOf("bonsai-2:4b").name, "careful");
    assert.equal(modelProfileOf("coder-nano").name, "careful");
  });

  it("gives a model no measure ran the careful profile (the owner's choice)", () => {
    assert.equal(UNMEASURED_PROFILE, "careful");
    for (const model of ["coder-mini", "coder-compact", "qwen3.5:122b", "", "toString"]) {
      assert.equal(isMeasured(model), false, model);
      assert.equal(modelProfileOf(model).name, "careful", model);
    }
  });

  it("holds the switches of each profile", () => {
    assert.deepEqual(PROFILES.full, {
      name: "full",
      mission: true,
      orchestrator: true,
      verified: true,
      testFirst: true,
      handOver: false,
    });
    assert.deepEqual(PROFILES.careful, {
      name: "careful",
      mission: true,
      orchestrator: false,
      verified: false,
      testFirst: false,
      handOver: true,
    });
    for (const name of Object.values(MEASURED_PROFILES)) {
      assert.ok(isProfileName(name));
    }
    assert.deepEqual([...PROFILE_NAMES], ["full", "careful"]);
    assert.equal(isProfileName("careless"), false);
    assert.equal(isProfileName(undefined), false);
  });
});

const NPM = readProfile({
  files: new Map([["package.json", JSON.stringify({ scripts: { test: "node --test" } })]]),
  marks: new Set(),
  python: "python",
});

function proposed(text: string, files: string[]): ProposedRequirement {
  return { text, priority: "must", dependsOn: [], acceptance: [], files, sentences: [0] };
}

function missionOf(...requirements: ProposedRequirement[]): Mission {
  const made = newMission({
    conversationId: "m4cprof-0a1b2c3d",
    turn: 0,
    request: "Do the work.",
    sentences: ["Do the work."],
    createdAt: 1000,
    requirements,
    plan: false,
  });
  assert.ok(made !== undefined);
  return withPlans(made, NPM, () => true, false);
}

/** R1 done, each of its planned checks passed after the edit. */
function donePassed(mission: Mission): Mission {
  const done = setRequirementState(mission, "R1", "implemented", "model");
  assert.ok(done.ok);
  let current = done.mission;
  let at = 10;
  for (const kind of current.requirements[0]?.verification ?? []) {
    at += 1;
    const evidence: Evidence = {
      kind: kind.kind,
      outcome: "passed",
      at,
      afterLastEdit: true,
      ...(kind.kind === "command" ? { command: kind.command, exit: 0 } : {}),
      ...(kind.kind === "file_changed" ? { command: kind.path } : {}),
    };
    current = withEvidence(current, ["R1"], evidence);
  }
  return current;
}

const CODE: ChangedFile = { path: "src/total.js", created: false, step: "work", requirement: "R1" };
const OWN_TEST: ChangedFile = {
  path: "test/total.test.js",
  created: true,
  step: "work",
  requirement: "R1",
};
const stateOf = (mission: Mission): string | undefined => mission.requirements[0]?.state;

describe("the word verified, switched by the profile", () => {
  it("is set with its proof when allowed", () => {
    const mission = donePassed(missionOf(proposed("Make total add.", ["src/total.js"])));
    const after = withVerdicts(mission, [CODE, OWN_TEST]);
    assert.equal(stateOf(after), "verified");
    assert.deepEqual(after.requirements[0]?.proof, {
      way: "own_test",
      tests: ["test/total.test.js"],
    });
  });

  it("is never set when the profile keeps it from the model", () => {
    const mission = donePassed(missionOf(proposed("Make total add.", ["src/total.js"])));
    const after = withVerdicts(mission, [CODE, OWN_TEST], false);
    assert.equal(stateOf(after), "implemented");
    assert.equal(after.requirements[0]?.proof, undefined);
  });

  it("is taken back from a requirement already verified, its proof with it", () => {
    const mission = donePassed(missionOf(proposed("Make total add.", ["src/total.js"])));
    const verified = withVerdicts(mission, [CODE, OWN_TEST]);
    const after = withVerdicts(verified, [CODE, OWN_TEST], false);
    assert.equal(stateOf(after), "implemented");
    assert.equal(after.requirements[0]?.proof, undefined);
  });

  it("loses its proof after a later edit, a rewind, or any other state", () => {
    const mission = donePassed(missionOf(proposed("Make total add.", ["src/total.js"])));
    const verified = withVerdicts(mission, [CODE, OWN_TEST]);
    assert.ok(verified.requirements[0]?.proof !== undefined);
    assert.equal(afterLaterEdits(verified).requirements[0]?.proof, undefined);
    assert.equal(rewindMissions([verified], 0)[0]?.requirements[0]?.proof, undefined);
    const blocked = setRequirementState(verified, "R1", "blocked", "engine", "it broke");
    assert.ok(blocked.ok);
    assert.equal(blocked.mission.requirements[0]?.proof, undefined);
  });

  it("names 'fails before' when the plan held it, with the test files of its own work", () => {
    const requirement = {
      ...(missionOf(proposed("Make total add.", ["src/total.js"])).requirements[0] ??
        assert.fail()),
      verification: [
        { kind: "test_first" as const, command: "npm test", testFiles: ["test/total.test.js"] },
      ],
      evidence: [
        {
          kind: "test_first" as const,
          outcome: "failed" as const,
          at: 1,
          afterLastEdit: true,
          stage: "before" as const,
        },
        { kind: "test_first" as const, outcome: "passed" as const, at: 2, afterLastEdit: true },
      ] as Evidence[],
    };
    assert.deepEqual(proofOf(requirement, ["test/total.test.js"]), {
      way: "fails_before",
      tests: ["test/total.test.js"],
    });
    assert.deepEqual(proofOf({ ...requirement, verification: [] }, []), {
      way: "own_test",
      tests: [],
    });
  });
});

describe("the saved mission", () => {
  it("keeps its profile and a verified requirement's proof", () => {
    const mission = donePassed(missionOf(proposed("Make total add.", ["src/total.js"])));
    const verified = { ...withVerdicts(mission, [CODE, OWN_TEST]), profile: "full" as const };
    const back = parseMissions(
      serializeMissions("m4cprof-0a1b2c3d", [verified]),
      "m4cprof-0a1b2c3d",
    );
    assert.deepEqual(back, [verified]);
  });

  it("refuses an unknown profile or a malformed proof, as any malformed mission", () => {
    const mission = donePassed(missionOf(proposed("Make total add.", ["src/total.js"])));
    const text = (change: (record: Record<string, unknown>) => void): string => {
      const record = JSON.parse(serializeMissions("m4cprof-0a1b2c3d", [mission])) as {
        missions: Record<string, unknown>[];
      };
      change(record.missions[0] as Record<string, unknown>);
      return JSON.stringify(record);
    };
    const parse = (raw: string): Mission[] | undefined => parseMissions(raw, "m4cprof-0a1b2c3d");
    const first = (record: Record<string, unknown>): Record<string, unknown> =>
      (record["requirements"] as Record<string, unknown>[])[0] as Record<string, unknown>;
    // A malformed mission refuses its whole file, as every other field of it does.
    assert.equal(parse(text((record) => (record["profile"] = "careless"))), undefined);
    assert.equal(
      parse(text((record) => (first(record)["proof"] = { way: "guess", tests: [] }))),
      undefined,
    );
    assert.equal(
      parse(text((record) => (first(record)["proof"] = { way: "own_test", tests: "a" }))),
      undefined,
    );
    assert.equal(
      parse(
        text(
          (record) => (first(record)["proof"] = { way: "own_test", tests: [], content: "secret" }),
        ),
      ),
      undefined,
    );
    assert.deepEqual(parse(text(() => undefined)), [mission]);
  });
});

describe("the bench's trace of a proof", () => {
  it("reads the failed tests' names in the output of node, unittest and pytest", () => {
    const cross = String.fromCharCode(0x2716);
    assert.deepEqual(
      failedTestNames(
        [
          "not ok 2 - total adds the numbers",
          "FAIL: test_create (tests.test_api.ApiTest.test_create)",
          "ERROR: test_delete (tests.test_api.ApiTest)",
          "FAILED tests/test_api.py::test_list - AssertionError",
          `${cross} count gives the length (1.2ms)`,
          `${cross} failing tests:`,
          "ok 1 - passes",
        ].join("\n"),
      ),
      [
        "total adds the numbers",
        "tests.test_api.ApiTest.test_create",
        "tests.test_api.ApiTest.test_delete",
        "tests/test_api.py::test_list",
        "count gives the length",
      ],
    );
  });

  it("reads the tests' names a test file holds, never more", () => {
    assert.deepEqual(
      testNamesIn(
        "test('adds', () => {});\nit(\"counts\", () => {});\nconst x = 1;\n",
        "a.test.js",
      ),
      ["adds", "counts"],
    );
    assert.deepEqual(
      testNamesIn(
        "class T:\n    def test_one(self):\n        pass\n    def helper(self):\n",
        "t.py",
      ),
      ["test_one"],
    );
  });

  it("writes each verified requirement's way, files and test names, read in the project", async () => {
    const folder = await fs.mkdtemp(path.join(os.tmpdir(), "acc-proof-trace-"));
    try {
      await fs.mkdir(path.join(folder, "test"));
      await fs.writeFile(
        path.join(folder, "test", "total.test.js"),
        "const test = require('node:test');\ntest('total adds the numbers', () => {});\n",
      );
      const mission = donePassed(missionOf(proposed("Make total add.", ["src/total.js"])));
      const verified = withVerdicts(mission, [CODE, OWN_TEST]);
      assert.deepEqual(proofTraces(verified, folder), [
        {
          id: "R1",
          way: "own_test",
          testFiles: ["test/total.test.js"],
          after: "passed",
          tests: ["total adds the numbers"],
        },
      ]);
      assert.deepEqual(proofTraces(mission, folder), []);
      assert.deepEqual(proofTraces(undefined, folder), []);
    } finally {
      await fs.rm(folder, { recursive: true, force: true });
    }
  });
});

describe("the stub's mode of the profiles (the human test)", () => {
  it("lists one model of each measured profile, and names coder-medium as its default", async () => {
    const stub = await startStub({ mode: "profiles-server" });
    try {
      const at = { baseUrl: stub.url, timeoutSeconds: 10 };
      assert.deepEqual(await getHealth(at), { defaultModel: STUB_PROFILE_DEFAULT });
      const listed = await getModels(at);
      assert.deepEqual(
        listed.models.map((model) => model.id),
        STUB_PROFILE_MODELS.map((model) => model.id),
      );
      assert.equal(listed.defaultModel, STUB_PROFILE_DEFAULT);
      assert.deepEqual(
        listed.models.map((model) => modelProfileOf(model.id).name),
        ["full", "careful"],
      );
      assert.ok(STUB_MODES.includes("profiles-server"));
    } finally {
      await stub.close();
      closeAgents();
    }
  });
});
