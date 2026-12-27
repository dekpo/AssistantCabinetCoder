/**
 * Lot M2 (D-138): the mission ledger (`src/ledger.ts`): the splitter, the decomposition's request
 * and strict reader, the rules of who may set what, the mission state given to the model, the
 * ledger as a document, and its file. The requests are invented.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  APPROVAL_FROM,
  DECOMPOSITION_LEAD,
  DECOMPOSITION_PROMPT,
  MAX_DECISIONS,
  MAX_EVIDENCE,
  MAX_REQUIREMENTS,
  MAX_REQUIREMENT_CHARS,
  MAX_SENTENCES,
  MISSION_FORMAT,
  MISSION_STATE_LEAD,
  MISSION_START_TEXT,
  MISSION_WAITING_TEXT,
  addEvidence,
  approveMission,
  canFinish,
  coverSentence,
  cutMissions,
  decompositionBody,
  decompositionRetryText,
  deferRequirement,
  documentName,
  endMission,
  hasProof,
  ledgerDocument,
  ledgerKey,
  markImplemented,
  missionLimitChars,
  missionStateText,
  newMission,
  nextRequirementId,
  parseMissions,
  readDecomposition,
  readLedgerEdit,
  rewindMissions,
  serializeMissions,
  setRequirementState,
  splitRequest,
  uncoveredSentences,
  wholeRequest,
  withDecision,
  type Evidence,
  type LedgerLabels,
  type Mission,
  type ProposedRequirement,
} from "../src/ledger";

const ID = "m2test01-0a1b2c3d";

function proposed(text: string, sentences: number[], extra: Partial<ProposedRequirement> = {}) {
  return {
    text,
    priority: "must" as const,
    dependsOn: [],
    acceptance: [],
    files: [],
    sentences,
    ...extra,
  };
}

function mission(count: number, plan = false): Mission {
  const sentences = Array.from({ length: count + 1 }, (_, index) => `Sentence ${index + 1}.`);
  const made = newMission({
    conversationId: ID,
    turn: 0,
    request: sentences.join(" "),
    sentences,
    createdAt: 1000,
    requirements: Array.from({ length: count }, (_, index) =>
      proposed(`Requirement ${index + 1}`, [index], { files: [`src/file${index + 1}.ts`] }),
    ),
    plan,
  });
  assert.ok(made !== undefined);
  return made;
}

const PASSED: Evidence = { kind: "command", outcome: "passed", at: 10, afterLastEdit: true };
const FAILED: Evidence = { kind: "command", outcome: "failed", at: 20, afterLastEdit: true };

const LABELS: LedgerLabels = {
  title: "Mission",
  request: "The request",
  requirements: "Requirements",
  doneWhen: "Done when",
  files: "Files",
  dependsOn: "After",
  uncovered: "Not covered",
  howToEdit: "Change a line or comment it, then Start.",
};

describe("the splitter", () => {
  it("cuts sentences and list items, in English and in French", () => {
    assert.deepEqual(splitRequest("Add a route. Then write its test! Is it done?"), [
      "Add a route.",
      "Then write its test!",
      "Is it done?",
    ]);
    assert.deepEqual(
      splitRequest("Ajoute une route ! Puis un test.\n- valide le titre\n- 2) supprime la note"),
      ["Ajoute une route !", "Puis un test.", "valide le titre", "2) supprime la note"],
    );
    assert.deepEqual(splitRequest("1. Create the file\n2. Fill it\n\n# Notes\nKeep it short"), [
      "Create the file",
      "Fill it",
      "Notes",
      "Keep it short",
    ]);
  });

  it("does not cut after an abbreviation, a version, a path or inside code", () => {
    assert.deepEqual(
      splitRequest(
        "Use e.g. the helper in src/app.ts, version 1.2.0. Call `a. B` once, etc. and stop.",
      ),
      ["Use e.g. the helper in src/app.ts, version 1.2.0.", "Call `a. B` once, etc. and stop."],
    );
    assert.deepEqual(splitRequest("See Fig. 2 and Mr. Smith's note."), [
      "See Fig. 2 and Mr. Smith's note.",
    ]);
  });

  it("leaves code blocks out and joins an indented line to its item", () => {
    assert.deepEqual(
      splitRequest("Fix this:\n```ts\nconst a = 1. B;\n```\n- first item\n  goes on here\n---"),
      ["Fix this:", "first item goes on here"],
    );
  });

  it("is bounded", () => {
    const many = Array.from({ length: MAX_SENTENCES + 5 }, (_, i) => `Step ${i}.`).join(" ");
    const sentences = splitRequest(many);
    assert.equal(sentences.length, MAX_SENTENCES);
    assert.match(sentences[MAX_SENTENCES - 1] ?? "", /Step 64\.$/);
    assert.deepEqual(splitRequest("  \n\n "), []);
  });
});

describe("the decomposition", () => {
  it("asks once with no tool, then once more with what was wrong", () => {
    const body = decompositionBody("coder-medium", "Do A. Do B.", ["Do A.", "Do B."]);
    assert.equal(body.tools, undefined);
    assert.equal(body.messages.length, 2);
    assert.ok(DECOMPOSITION_PROMPT.startsWith(DECOMPOSITION_LEAD));
    assert.match(String(body.messages[1]?.content), /1\. Do A\.\n2\. Do B\.$/);
    const retry = decompositionBody("coder-medium", "Do A.", ["Do A."], {
      answer: "Sure!",
      fault: "not_json",
    });
    assert.equal(retry.messages.length, 4);
    assert.equal(retry.messages[3]?.content, decompositionRetryText("not_json"));
  });

  it("reads a right answer, with or without one code fence", () => {
    const answer = JSON.stringify({
      requirements: [
        { text: "Add the route", priority: "must", depends_on: [], sentences: [1] },
        {
          id: "R2",
          text: "  Test   it ",
          priority: "should",
          depends_on: ["R1"],
          acceptance: ["the test passes"],
          files: ["test/a.test.ts", "test/a.test.ts"],
          sentences: [2, 2],
        },
      ],
    });
    for (const text of [answer, "```json\n" + answer + "\n```"]) {
      const read = readDecomposition(text, 2);
      assert.ok(read.ok);
      assert.deepEqual(read.requirements[1], {
        text: "Test it",
        priority: "should",
        dependsOn: [0],
        acceptance: ["the test passes"],
        files: ["test/a.test.ts"],
        sentences: [1],
      });
    }
    const none = readDecomposition('{"requirements": []}', 3);
    assert.ok(none.ok && none.requirements.length === 0);
  });

  it("refuses anything else, by a code", () => {
    const one = (item: object): string => JSON.stringify({ requirements: [item] });
    const cases: [string, string][] = [
      ["Here is the list: R1 add a route", "not_json"],
      ["[]", "not_json"],
      ['{"requirements": [], "note": "x"}', "shape"],
      ['{"requirements": {}}', "shape"],
      [one({ text: "" }), "shape"],
      [one({ text: "A", priority: "high" }), "shape"],
      [one({ text: "A", sentences: ["1"] }), "shape"],
      [one({ text: "A", extra: 1 }), "shape"],
      [one({ text: "A", sentences: [3] }), "sentence"],
      [one({ text: "A", sentences: [0] }), "sentence"],
      [one({ text: "A", depends_on: ["R1"] }), "dependency"],
      [one({ text: "A", depends_on: ["R9"] }), "dependency"],
      [
        JSON.stringify({
          requirements: Array.from({ length: MAX_REQUIREMENTS + 1 }, () => ({ text: "A" })),
        }),
        "too_many",
      ],
    ];
    for (const [text, fault] of cases) {
      assert.deepEqual(readDecomposition(text, 2), { ok: false, fault }, text);
    }
  });

  it("cuts a long text to its bound", () => {
    const read = readDecomposition(
      JSON.stringify({ requirements: [{ text: "x".repeat(MAX_REQUIREMENT_CHARS * 2) }] }),
      1,
    );
    assert.ok(read.ok);
    assert.equal(read.requirements[0]?.text.length, MAX_REQUIREMENT_CHARS);
  });

  it("falls back to one requirement that holds the whole request", () => {
    const whole = wholeRequest("Do A.\nDo B.", ["Do A.", "Do B."]);
    assert.equal(whole.text, "Do A. Do B.");
    assert.deepEqual(whole.sentences, [0, 1]);
  });
});

describe("a new mission", () => {
  it("is none for a question, runs at once below the approval, waits from it and in Plan", () => {
    assert.equal(
      newMission({
        conversationId: ID,
        turn: 2,
        request: "What does it do?",
        sentences: ["What does it do?"],
        createdAt: 1,
        requirements: [],
        plan: false,
      }),
      undefined,
    );
    const small = mission(APPROVAL_FROM - 1);
    assert.equal(small.state, "running");
    assert.equal(small.approved, "auto");
    assert.equal(small.id, `${ID}:0`);
    assert.deepEqual(
      small.requirements.map((entry) => [entry.id, entry.state]),
      [
        ["R1", "pending"],
        ["R2", "pending"],
      ],
    );
    const large = mission(APPROVAL_FROM);
    assert.equal(large.state, "proposed");
    assert.equal(large.approved, undefined);
    assert.equal(mission(1, true).state, "proposed");
    const approved = approveMission(large, 2);
    assert.deepEqual(
      [approved.state, approved.approved, approved.startTurn],
      ["running", "user", 2],
    );
    assert.equal(large.state, "proposed");
  });
});

describe("the rules: who may set what", () => {
  it("never lets the model verify, and the engine only with proof", () => {
    const base = mission(2);
    assert.deepEqual(setRequirementState(base, "R1", "verified", "model"), {
      ok: false,
      refused: "model_cannot_verify",
    });
    assert.deepEqual(setRequirementState(base, "R1", "verified", "engine"), {
      ok: false,
      refused: "no_proof",
    });
    assert.deepEqual(setRequirementState(base, "R1", "verified", "user"), {
      ok: false,
      refused: "no_proof",
    });
    const proven = addEvidence(base, "R1", PASSED);
    assert.ok(proven.ok);
    const verified = setRequirementState(proven.mission, "R1", "verified", "engine");
    assert.ok(verified.ok);
    assert.equal(verified.mission.requirements[0]?.state, "verified");
    assert.equal(base.requirements[0]?.state, "pending");
  });

  it("needs a pass after the last edit and no failure after it", () => {
    const req = mission(1).requirements[0];
    assert.ok(req !== undefined);
    assert.equal(hasProof({ ...req, evidence: [PASSED] }), true);
    assert.equal(hasProof({ ...req, evidence: [{ ...PASSED, afterLastEdit: false }] }), false);
    assert.equal(hasProof({ ...req, evidence: [PASSED, FAILED] }), false);
    assert.equal(hasProof({ ...req, evidence: [FAILED, { ...PASSED, at: 30 }] }), true);
  });

  it("lets only the user defer, and keeps the requirement", () => {
    const base = mission(3);
    assert.deepEqual(setRequirementState(base, "R2", "deferred", "model"), {
      ok: false,
      refused: "user_only",
    });
    assert.deepEqual(setRequirementState(base, "R2", "deferred", "engine"), {
      ok: false,
      refused: "user_only",
    });
    const deferred = deferRequirement(base, "R2", 50, "later");
    assert.ok(deferred.ok);
    assert.equal(deferred.mission.requirements.length, 3);
    assert.deepEqual(
      [deferred.mission.requirements[1]?.state, deferred.mission.requirements[1]?.note],
      ["deferred", "later"],
    );
    assert.deepEqual(deferred.mission.decisions, [
      { kind: "defer", at: 50, text: "later", requirement: "R2" },
    ]);
    assert.deepEqual(setRequirementState(deferred.mission, "R2", "implemented", "model"), {
      ok: false,
      refused: "user_only",
    });
    assert.deepEqual(setRequirementState(base, "R9", "blocked", "model"), {
      ok: false,
      refused: "unknown_requirement",
    });
    const blocked = setRequirementState(base, "R3", "blocked", "model", "no access");
    assert.ok(blocked.ok && blocked.mission.requirements[2]?.note === "no access");
  });

  it("calls a mission finished only when every must is verified or deferred", () => {
    let current = mission(2);
    assert.equal(canFinish(current), false);
    const step = (change: ReturnType<typeof setRequirementState>): Mission => {
      assert.ok(change.ok);
      return change.mission;
    };
    current = step(setRequirementState(current, "R1", "implemented", "model"));
    current = step(deferRequirement(current, "R2", 1, "not now"));
    assert.equal(canFinish(current), false);
    current = step(addEvidence(current, "R1", PASSED));
    current = step(setRequirementState(current, "R1", "verified", "engine"));
    assert.equal(canFinish(current), true);
  });

  it("bounds the evidence and the decisions", () => {
    let current = mission(1);
    for (let index = 0; index < MAX_EVIDENCE + 3; index += 1) {
      const added = addEvidence(current, "R1", {
        ...PASSED,
        at: index,
        outputTail: "y".repeat(5000),
      });
      assert.ok(added.ok);
      current = added.mission;
    }
    assert.equal(current.requirements[0]?.evidence.length, MAX_EVIDENCE);
    assert.equal(current.requirements[0]?.evidence[0]?.at, 3);
    assert.equal(current.requirements[0]?.evidence[0]?.outputTail?.length, 2000);
    for (let index = 0; index < MAX_DECISIONS + 2; index += 1) {
      current = withDecision(current, { kind: "comment", at: index, text: `c${index}` });
    }
    assert.equal(current.decisions.length, MAX_DECISIONS);
    assert.equal(current.decisions[0]?.text, "c2");
  });

  it("makes an uncovered sentence a requirement with one click, with a new id", () => {
    const base = mission(2);
    assert.deepEqual(uncoveredSentences(base), [2]);
    const covered = coverSentence(base, 2, 70);
    assert.ok(covered.ok);
    const added = covered.mission.requirements[2];
    assert.deepEqual([added?.id, added?.text, added?.sentences], ["R3", "Sentence 3.", [2]]);
    assert.deepEqual(uncoveredSentences(covered.mission), []);
    assert.equal(covered.mission.decisions[0]?.kind, "cover");
    assert.equal(coverSentence(covered.mission, 2, 71).ok, false);
    assert.equal(coverSentence(endMission(base, false), 2, 71).ok, false);
    assert.equal(nextRequirementId(covered.mission), "R4");
  });

  it("marks implemented the requirements whose files an edit changed, never verified", () => {
    const marked = markImplemented(mission(2), ["SRC\\file2.ts"]);
    assert.deepEqual(
      marked.requirements.map((entry) => entry.state),
      ["pending", "implemented"],
    );
  });
});

describe("the mission state given to the model", () => {
  it("holds the request verbatim, each requirement, the decisions and the uncovered sentences", () => {
    let current = mission(2);
    current = withDecision(current, {
      kind: "comment",
      at: 1,
      text: "Keep the API",
      requirement: "R1",
    });
    const text = missionStateText(current, 100_000);
    assert.ok(text.startsWith(`[${MISSION_STATE_LEAD}]`));
    assert.ok(text.includes(current.request));
    assert.match(text, /- R1 \[must, pending\] Requirement 1\n {2}Files: src\/file1\.ts/);
    assert.match(text, /- comment \(R1\): Keep the API/);
    assert.match(text, /no requirement covers[^\n]*\n- Sentence 3\./);
    assert.equal(missionStateText(current, 100_000), text);
  });

  it("never loses a requirement's id and state, however small the limit", () => {
    const request = "Do this. ".repeat(2000);
    const made = newMission({
      conversationId: ID,
      turn: 4,
      request,
      sentences: splitRequest(request),
      createdAt: 1,
      requirements: Array.from({ length: MAX_REQUIREMENTS }, (_, index) =>
        proposed(`${"long words ".repeat(40)}${index}`, [index], {
          acceptance: ["a".repeat(200)],
          files: ["src/x.ts"],
        }),
      ),
      plan: false,
    });
    assert.ok(made !== undefined);
    const limit = missionLimitChars(32768, 2);
    assert.equal(limit, 8192);
    for (const bound of [limit, 4000, 2000]) {
      const text = missionStateText(made, bound);
      for (const requirement of made.requirements) {
        assert.ok(text.includes(`- ${requirement.id} [must, pending]`), requirement.id);
      }
      if (bound === limit) {
        assert.ok(text.length <= bound, String(text.length));
      }
    }
  });

  it("says a deferred requirement is not to be worked on", () => {
    const deferred = deferRequirement(mission(2), "R2", 1, "next week");
    assert.ok(deferred.ok);
    assert.match(
      missionStateText(deferred.mission, 10_000),
      /R2 \[must, deferred by the user: do not work on it\] Requirement 2 \(next week\)/,
    );
  });

  it("is neutral about the user, as every text the model reads", () => {
    const words =
      /cabinet|lawyer|attorney|avocat|legal|law firm|notary|doctor|medical|patient|client file|accountant|bank|company|firm|office|employee|assistant cabinet/i;
    for (const text of [
      DECOMPOSITION_PROMPT,
      MISSION_STATE_LEAD,
      MISSION_WAITING_TEXT,
      MISSION_START_TEXT,
      decompositionRetryText("shape"),
    ]) {
      assert.equal(words.test(text), false, text);
    }
  });
});

describe("the ledger as a document", () => {
  it("is named Mission.md in the editor, a plan keeping Plan.md", () => {
    assert.equal(documentName(ledgerKey("conv-1:0")), "Mission.md");
    assert.equal(documentName("conv-1/3"), "Plan.md");
  });

  it("is taken back: a changed line changes its requirement, a removed one removes nothing", () => {
    const base = mission(3);
    const text = ledgerDocument(base, LABELS);
    assert.match(text, /^# Mission\n/);
    assert.match(text, /\n- R2 \(must\) Requirement 2\n {2}- Files: src\/file2\.ts\n/);
    const lines = text.split("\n");
    const changed = lines
      .filter((line) => !line.startsWith("- R3 "))
      .map((line) => (line.startsWith("- R1 ") ? "- R1 (should) Requirement one, smaller" : line))
      .join("\n");
    const filesLine = changed.split("\n").findIndex((line) => line.includes("src/file2.ts")) + 1;
    const edited = readLedgerEdit(
      base,
      changed,
      [{ line: filesLine, text: "use the old file" }],
      9,
    );
    assert.equal(edited.requirements.length, 3);
    assert.deepEqual(
      [edited.requirements[0]?.text, edited.requirements[0]?.priority],
      ["Requirement one, smaller", "should"],
    );
    assert.equal(edited.requirements[2]?.text, "Requirement 3");
    assert.deepEqual(
      edited.decisions.map((decision) => [decision.kind, decision.requirement]),
      [
        ["edit", "R1"],
        ["comment", "R2"],
      ],
    );
    assert.match(edited.decisions[1]?.text ?? "", /use the old file$/);
  });
});

describe("the file and going back", () => {
  it("is written and read strictly", () => {
    const missions = [mission(2), approveMission(mission(3), 2)];
    const text = serializeMissions(ID, missions);
    assert.deepEqual(parseMissions(text, ID), missions);
    assert.equal(parseMissions(text, "other000-0a1b2c3d"), undefined);
    const parsed = JSON.parse(text) as { missions: Record<string, unknown>[] };
    const broken = (change: (entry: Record<string, unknown>) => void): string => {
      const copy = JSON.parse(text) as { missions: Record<string, unknown>[] };
      change(copy.missions[0] as Record<string, unknown>);
      return JSON.stringify(copy);
    };
    assert.equal(
      parseMissions(
        broken((entry) => (entry["state"] = "lost")),
        ID,
      ),
      undefined,
    );
    assert.equal(
      parseMissions(
        broken((entry) => (entry["requirements"] = [])),
        ID,
      ),
      undefined,
    );
    assert.equal(
      parseMissions(
        broken((entry) => (entry["id"] = "x:0")),
        ID,
      ),
      undefined,
    );
    assert.equal(parsed.missions[0]?.["format"], MISSION_FORMAT);
    assert.equal(parseMissions("{", ID), undefined);
  });

  it("is cut with the conversation, and a fork takes the new id", () => {
    const asked = mission(3);
    const started = approveMission(asked, 2);
    const ran = markImplemented(started, ["src/file1.ts"]);
    const later = { ...mission(1), turn: 4, id: `${ID}:4` };
    const fork = "fork0000-0a1b2c3d";
    const cut = cutMissions([ran, later], 2, fork);
    assert.equal(cut.length, 1);
    assert.deepEqual(
      [cut[0]?.id, cut[0]?.state, cut[0]?.approved, cut[0]?.startTurn],
      [`${fork}:0`, "proposed", undefined, undefined],
    );
    assert.equal(cut[0]?.requirements[0]?.state, "pending");
    const kept = cutMissions([ran], 3, ID);
    assert.equal(kept[0]?.state, "running");
    assert.equal(kept[0]?.requirements[0]?.state, "implemented");
  });

  it("forgets what the files showed after a rewind of the code", () => {
    const ran = markImplemented(approveMission(mission(3), 2), ["src/file1.ts"]);
    const rewound = rewindMissions([ran], 2);
    assert.equal(rewound[0]?.requirements[0]?.state, "pending");
    assert.deepEqual(rewindMissions([ran], 3), [ran]);
  });
});
