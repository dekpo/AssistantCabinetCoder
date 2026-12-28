// M3's measure (D-139 point 12, lesson 193): a requirement that asks for an absence (a file
// deleted, a name renamed or removed everywhere, nothing of it left) is never called verified by
// the engine, since a passing suite and a changed file prove none of them. Found in a rerun of
// task 42: "delete src/legacy/report.ts" verified while the old file was still there.
import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import type { Evidence, Requirement } from "../src/ledger";
import { ABSENCE_WORDS, asksAbsence, verdictOf } from "../src/verify";

function requirement(text: string, acceptance: string[] = []): Requirement {
  const evidence: Evidence[] = [
    {
      kind: "command",
      outcome: "passed",
      at: 2,
      afterLastEdit: true,
      command: "npm test",
    },
    {
      kind: "file_changed",
      outcome: "passed",
      at: 3,
      afterLastEdit: true,
      command: "src/legacy/report.ts",
    },
  ];
  return {
    id: "R2",
    text,
    priority: "must",
    dependsOn: [],
    acceptance,
    verification: [
      { kind: "file_changed", path: "src/legacy/report.ts" },
      { kind: "command", check: "tests", command: "npm test" },
    ],
    files: ["src/legacy/report.ts"],
    sentences: [0],
    state: "implemented",
    evidence,
  };
}

describe("a requirement that asks for an absence", () => {
  it("is not verified on a passing suite and a changed file (the rerun of task 42)", () => {
    const seen = requirement(
      "Update all callers and tests to use the new renderReport, delete src/legacy/report.ts, and remove buildReport.",
    );
    assert.equal(verdictOf(seen, true), false);
  });

  it("is read in the acceptance too, and in each form of the words", () => {
    for (const text of [
      "Delete the old file.",
      "The legacy module is deleted.",
      "Remove every call of buildReport.",
      "Rename tote to crate in src/.",
      "No tote left in src/ (toteOf apart).",
      "No file names buildReport.",
      "No mention of the old name remains.",
      "The old helper is no longer exported.",
    ]) {
      assert.equal(ABSENCE_WORDS.test(text), true, text);
      assert.equal(asksAbsence(requirement("Move the report.", [text])), true, text);
    }
  });

  it("leaves a requirement of presence verified as before", () => {
    for (const text of [
      "Add POST /notes that creates a note (201).",
      "Make total add the numbers of its list.",
      "A README section API with the routes.",
      "Hash the passwords with a salt.",
    ]) {
      assert.equal(asksAbsence(requirement(text)), false, text);
      // Lot M4b (D-142): with a test written for it, the proof the verdict now asks.
      assert.equal(verdictOf(requirement(text), true, ["test/report.test.ts"]), true, text);
    }
  });
});
