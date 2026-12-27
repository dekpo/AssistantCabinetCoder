/**
 * Lot M3, step 0 (D-138 point 15, D-139): what the measure of M2 showed must change before the
 * engine: a constraint stays with what it constrains, a file still to create is said so in the
 * mission state, the list is asked at the lowest reasoning level the model's card offers, and the
 * model's `test_first` is read strictly. The requests are invented.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DECOMPOSITION_PROMPT,
  TO_CREATE,
  decompositionBody,
  lowestLevel,
  missionStateText,
  newMission,
  parseMissions,
  readDecomposition,
  serializeMissions,
} from "../src/ledger";

function decomposition(extra: string): string {
  return `{"requirements": [{"text": "Add a total", "priority": "must", "depends_on": [], "acceptance": ["the total is shown"], "files": ["src/total.ts"], "sentences": [1]${extra}}]}`;
}

describe("step 0 of lot M3", () => {
  it("tells the model to keep a constraint with the thing it constrains", () => {
    assert.match(DECOMPOSITION_PROMPT, /A constraint is never a requirement of its own/);
    assert.match(DECOMPOSITION_PROMPT, /into the acceptance of each requirement it constrains/);
  });

  it("asks for test_first, and reads it strictly", () => {
    assert.match(DECOMPOSITION_PROMPT, /"test_first": false\}/);
    const yes = readDecomposition(decomposition(', "test_first": true'), 1);
    assert.ok(yes.ok);
    assert.equal(yes.requirements[0]?.testFirst, true);
    const no = readDecomposition(decomposition(', "test_first": false'), 1);
    assert.ok(no.ok);
    assert.equal("testFirst" in (no.requirements[0] ?? {}), false);
    const absent = readDecomposition(decomposition(""), 1);
    assert.ok(absent.ok);
    assert.deepEqual(readDecomposition(decomposition(', "test_first": "yes"'), 1), {
      ok: false,
      fault: "shape",
    });
  });

  it("keeps the model's test_first on the requirement, through the file", () => {
    const read = readDecomposition(decomposition(', "test_first": true'), 1);
    assert.ok(read.ok);
    const mission = newMission({
      conversationId: "m3step00-0a1b2c3d",
      turn: 0,
      request: "Add a total.",
      sentences: ["Add a total."],
      createdAt: 1,
      requirements: read.requirements,
      plan: false,
    });
    assert.ok(mission !== undefined);
    assert.equal(mission.requirements[0]?.testFirst, true);
    const again = parseMissions(
      serializeMissions("m3step00-0a1b2c3d", [mission]),
      "m3step00-0a1b2c3d",
    );
    assert.equal(again?.[0]?.requirements[0]?.testFirst, true);
  });

  it("says which of a requirement's files are still to create", () => {
    const mission = newMission({
      conversationId: "m3step00-0a1b2c3d",
      turn: 0,
      request: "Add a page.",
      sentences: ["Add a page."],
      createdAt: 1,
      requirements: [
        {
          text: "Add a page",
          priority: "must",
          dependsOn: [],
          acceptance: [],
          files: ["src/page.ts", "src/old.ts"],
          sentences: [0],
        },
      ],
      plan: false,
    });
    assert.ok(mission !== undefined);
    const said = missionStateText(mission, 20_000, new Set(["src/page.ts"]));
    assert.ok(said.includes(`src/page.ts ${TO_CREATE}`), said);
    assert.equal(said.includes(`src/old.ts ${TO_CREATE}`), false);
    assert.equal(missionStateText(mission, 20_000).includes(TO_CREATE), false);
  });

  it("asks the list at the lowest reasoning level the card offers, or none", () => {
    assert.equal(lowestLevel(["low", "medium", "high"]), "low");
    assert.equal(lowestLevel([]), undefined);
    assert.equal(lowestLevel(undefined), undefined);
    const body = decompositionBody(
      "coder-large",
      "Add a total.",
      ["Add a total."],
      undefined,
      "low",
    );
    assert.equal(body.reasoning_effort, "low");
    const plain = decompositionBody("coder-large", "Add a total.", ["Add a total."]);
    assert.equal("reasoning_effort" in plain, false);
  });
});
