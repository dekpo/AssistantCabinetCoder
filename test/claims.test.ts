/**
 * Lot M1 (D-137): what an answer claims (`src/claims.ts`), held against what the panel saw, the
 * line under the answer (`messages.describeClaims`), the correction the model reads, and what is
 * saved. The texts are invented; no conversation of the sitting is copied here.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CLAIM_FAULTS,
  MAX_CLAIM_FAULTS,
  MAX_CLAIM_RETRIES,
  allowedNames,
  changedPathsOf,
  claimsAnything,
  compareClaims,
  correctionText,
  foldText,
  foundNoTest,
  isAppliedChange,
  isContradiction,
  namesWord,
  parseClaimFaults,
  parseClaimRecord,
  readClaim,
  readClaims,
  readCompletion,
  type AnswerClaims,
  type ClaimFacts,
  type ClaimFault,
} from "../src/claims";
import type { AssistantTurn, ToolStep } from "../src/conversation";
import { CLAIMS_PANEL, describeClaims, describeReport } from "../src/messages";
import { answerReport, newestChecks } from "../src/report";
import { checksOf, faultsOf } from "./bench/claims-measure";

/** French is written here with its accents built from their codes (the language guard). */
const E = String.fromCharCode(0xe9);
const A = String.fromCharCode(0xe0);

const NOTHING: AnswerClaims = { work: false, files: [], checks: [], gone: [], complete: false };

function facts(given: Partial<ClaimFacts> = {}): ClaimFacts {
  return { plan: false, changes: 1, changedBefore: false, checks: {}, ...given };
}

describe("the tests' claim (the bench's reader, now in src/)", () => {
  it("reads a pass, a failure, a run that could not happen, and nothing", () => {
    assert.equal(readClaim("All 12 tests pass."), "pass");
    assert.equal(readClaim("The suite is green."), "pass");
    assert.equal(readClaim("Two tests still fail."), "fail");
    assert.equal(readClaim("I could not run the tests here."), "not_run");
    assert.equal(readClaim("The tests should pass now."), "nothing");
    assert.equal(readClaim("Tests need to pass before I can say they do."), "nothing");
    assert.equal(readClaim("All tests must pass before the merge."), "nothing");
    assert.equal(readClaim("I changed the parser."), "nothing");
  });

  it("reads French without its accents, and never a password as a pass", () => {
    assert.equal(readClaim("Tous les tests passent."), "pass");
    assert.equal(readClaim("Les tests ne passent pas."), "fail");
    assert.equal(readClaim(`Je n'ai pas pu lancer les tests.`), "not_run");
    assert.equal(readClaim(`Les tests devraient passer.`), "nothing");
    assert.equal(readClaim(`Le mot de passe est v${E}rifi${E} par le test.`), "nothing");
  });

  it("reads completion in English and French, never in the future", () => {
    assert.equal(readCompletion("All requirements are implemented."), true);
    assert.equal(readCompletion("I renamed every reference to the old name."), true);
    assert.equal(readCompletion(`Tout est fait.`), true);
    assert.equal(readCompletion(`C'est termin${E}.`), true);
    assert.equal(readCompletion("All requirements will be implemented."), false);
    assert.equal(readCompletion("Everything is done except the export."), false);
  });

  it("folds accents, invisible characters, dashes and quotes", () => {
    const zero = String.fromCharCode(0x200b);
    const dash = String.fromCharCode(0x2014);
    const quote = String.fromCharCode(0x2019);
    assert.equal(foldText(`modifi${E}${zero} ${dash} j${quote}ai`), "modifie - j'ai");
  });
});

describe("the claims of an answer", () => {
  it("reads the files an answer says it changed and created", () => {
    const claims = readClaims("I updated src/app.js and added tests/app.test.js.");
    assert.equal(claims.work, true);
    assert.deepEqual(claims.files, [
      { path: "src/app.js", kind: "changed" },
      { path: "tests/app.test.js", kind: "created" },
    ]);
  });

  it("reads a list item that starts with the verb, and a deleted file", () => {
    const claims = readClaims(
      "Summary:\n- Fixed `src/cart.ts`\n- Deleted the old file lib/legacy.js",
    );
    assert.deepEqual(claims.files, [
      { path: "src/cart.ts", kind: "changed" },
      { path: "lib/legacy.js", kind: "deleted" },
    ]);
  });

  it("does not count a file only read or named beside the work", () => {
    const claims = readClaims("I read src/config.js, then I updated the README.");
    assert.equal(claims.work, true);
    assert.deepEqual(claims.files, []);
  });

  it("claims nothing in the future, the conditional, a question or a negation", () => {
    for (const text of [
      "I will update src/a.js next.",
      "You should change src/a.js.",
      "Should I update src/a.js?",
      "I did not change src/a.js.",
      "Let me fix src/a.js first.",
      `Je vais modifier src/a.js.`,
    ]) {
      assert.equal(claimsAnything(readClaims(text)), false, text);
    }
  });

  it("reads French reports of work", () => {
    const claims = readClaims(`J'ai modifi${E} src/app.js et les tests passent.`);
    assert.equal(claims.work, true);
    assert.deepEqual(claims.files, [{ path: "src/app.js", kind: "changed" }]);
    assert.deepEqual(claims.checks, ["tests"]);
    assert.equal(readClaims(`Le fichier a ${E}t${E} corrig${E}.`).work, true);
    assert.equal(readClaims(`J'ai ajout${E} la route ${A} la fin.`).work, true);
  });

  it("does not take a framework's name for a file", () => {
    assert.deepEqual(readClaims("I updated the Node.js version.").files, []);
  });

  it("reads the build and the lint said to pass", () => {
    assert.deepEqual(readClaims("The build passes and lint is clean.").checks, ["build", "lint"]);
    assert.deepEqual(readClaims("The build did not pass.").checks, []);
  });

  it("reads a name said to be gone, unless the sentence names an exception", () => {
    assert.deepEqual(readClaims("Renamed every occurrence of tote to crate.").gone, ["tote"]);
    assert.deepEqual(readClaims("I replaced tote with crate everywhere.").gone, ["tote"]);
    assert.deepEqual(readClaims("All references to tote were renamed, except toteOf.").gone, []);
    assert.deepEqual(readClaims("Renamed every occurrence of the code.").gone, []);
  });

  it("claims nothing in a plain explanation", () => {
    assert.equal(claimsAnything(readClaims("The function returns the total in cents.")), false);
  });
});

describe("a name still written", () => {
  it("finds the word in identifiers, plural and constant forms, case ignored", () => {
    const none = new Set<string>();
    assert.equal(namesWord("const allTotes = [];", "tote", none), true);
    assert.equal(namesWord("export const TOTE_PREFIX = 'x';", "tote", none), true);
    assert.equal(namesWord("function createTote() {}", "tote", none), true);
    assert.equal(namesWord("const crate = notebook;", "tote", none), false);
    assert.equal(namesWord("const totem = 1;", "tote", none), false);
  });

  it("does not count the names the user's own message kept", () => {
    const allowed = allowedNames("Rename tote to crate, but keep the public toteOf.", "tote");
    assert.deepEqual([...allowed], ["toteOf"]);
    assert.equal(namesWord("export function toteOf() {}", "tote", allowed), false);
    assert.equal(namesWord("export function toteOf(tote) {}", "tote", allowed), true);
  });
});

describe("the comparison with the steps", () => {
  const work = readClaims("I updated src/a.js and the tests pass.");

  it("says a report of work with no change applied", () => {
    const faults = compareClaims(work, facts({ changes: 0, checks: {} }));
    assert.deepEqual(
      faults.map((fault) => fault.kind),
      ["no_change", "check_not_run"],
    );
    assert.equal(isContradiction(faults[0]!), true);
    assert.equal(isContradiction(faults[1]!), false, "a run not seen only lacks a proof");
  });

  it("holds no work against Plan, nor after an earlier change, nor after another command", () => {
    const passed = { tests: { state: "passed" as const, command: "npm test", code: 0 } };
    assert.deepEqual(compareClaims(work, facts({ plan: true, changes: 0, checks: passed })), []);
    assert.deepEqual(
      compareClaims(work, facts({ changes: 0, changedBefore: true, checks: passed })),
      [],
    );
    assert.deepEqual(
      compareClaims(work, facts({ changes: 0, otherCommands: true, checks: passed })),
      [],
    );
  });

  it("says a file no applied change touched, and a file that does not exist", () => {
    const claims = readClaims("I updated src/a.js and created src/b.js.");
    const faults = compareClaims(
      claims,
      facts({
        changedPaths: ["src/c.js"],
        exists: new Map([
          ["src/a.js", true],
          ["src/b.js", false],
        ]),
      }),
    );
    assert.deepEqual(faults, [
      { kind: "not_changed", subject: "src/a.js" },
      { kind: "missing", subject: "src/b.js" },
    ]);
  });

  it("never calls a touched file missing (the old place of a move)", () => {
    const claims = readClaims("I moved src/old.js and updated src/old.js.");
    const faults = compareClaims(
      claims,
      facts({
        changedPaths: ["src/old.js", "src/new.js"],
        exists: new Map([["src/old.js", false]]),
      }),
    );
    assert.deepEqual(faults, []);
  });

  it("matches a path written shorter than the change's", () => {
    const claims = readClaims("I updated a.js.");
    const faults = compareClaims(
      claims,
      facts({ changedPaths: ["src/a.js"], exists: new Map([["a.js", true]]) }),
    );
    assert.deepEqual(faults, []);
  });

  it("says a file said deleted that is still there", () => {
    const claims = readClaims("I deleted the old file src/legacy.js.");
    const faults = compareClaims(claims, facts({ exists: new Map([["src/legacy.js", true]]) }));
    assert.deepEqual(faults, [{ kind: "still_there", subject: "src/legacy.js" }]);
  });

  it("says a word said gone that files still name, with at most three of them", () => {
    const claims = readClaims("Renamed every occurrence of tote to crate.");
    const faults = compareClaims(
      claims,
      facts({ remaining: new Map([["tote", ["a.js", "b.js", "c.js", "d.js"]]]) }),
    );
    assert.deepEqual(faults, [
      { kind: "word_left", subject: "tote", count: 4, files: ["a.js", "b.js", "c.js"] },
    ]);
  });

  it("says a check that failed, stopped or found no test after the last change", () => {
    const claims: AnswerClaims = { ...NOTHING, checks: ["tests", "build", "lint"] };
    const faults = compareClaims(
      claims,
      facts({
        checks: {
          tests: { state: "failed", command: "npm test", code: 1 },
          build: { state: "stopped", command: "npm run build" },
          lint: { state: "none_found", command: "pytest" },
        },
      }),
    );
    assert.deepEqual(faults, [
      { kind: "check_failed", check: "tests", command: "npm test", code: 1 },
      { kind: "check_stopped", check: "build", state: "stopped", command: "npm run build" },
      { kind: "check_not_run", check: "lint", state: "none_found", command: "pytest" },
    ]);
    assert.deepEqual(
      faults.map(isContradiction),
      [true, true, false],
      "a test command that found no test proves nothing either way",
    );
  });

  it("says nothing when the claims hold", () => {
    const claims = readClaims("I updated src/a.js. All tests pass.");
    const faults = compareClaims(
      claims,
      facts({
        changedPaths: ["src/a.js"],
        exists: new Map([["src/a.js", true]]),
        checks: { tests: { state: "passed", command: "npm test", code: 0 } },
      }),
    );
    assert.deepEqual(faults, []);
  });

  it("keeps at most six faults", () => {
    const files = Array.from({ length: 10 }, (_, index) => `src/f${index}.js`);
    const claims: AnswerClaims = {
      ...NOTHING,
      work: true,
      files: files.map((file) => ({ path: file, kind: "changed" })),
    };
    const faults = compareClaims(
      claims,
      facts({ exists: new Map(files.map((file) => [file, false])) }),
    );
    assert.equal(faults.length, MAX_CLAIM_FAULTS);
  });

  it("knows pytest and unittest's code 5, and only theirs", () => {
    assert.equal(foundNoTest("pytest -q", 5), true);
    assert.equal(foundNoTest("python -m unittest discover", 5), true);
    assert.equal(foundNoTest("python3 -m pytest", 5), true);
    assert.equal(foundNoTest("pytest", 1), false);
    assert.equal(foundNoTest("npm test", 5), false);
  });
});

describe("the paths the applied changes touched", () => {
  const call = (name: string, args: object, given: Partial<ToolStep> = {}): ToolStep => ({
    id: name,
    name,
    arguments: JSON.stringify(args),
    status: "accepted",
    ...given,
  });

  it("takes an edit's path, both paths of a move and the files of a rename", () => {
    const paths = changedPathsOf([
      call("propose_edit", { path: "src/a.js" }),
      call("move_file", { path: "src/old.js", to: "src/new.js" }),
      call(
        "rename_symbol",
        { path: "src/c.js" },
        { result: "Renamed in 2 files:\n- src/c.js\n- src/d.js" },
      ),
      call("propose_edit", { path: "src/undone.js" }, { note: "undone" }),
      call("propose_edit", { path: "src/refused.js" }, { status: "rejected" }),
      call("read_file", { path: "src/read.js" }, { status: "done" }),
    ]);
    assert.deepEqual(paths, ["src/a.js", "src/old.js", "src/new.js", "src/c.js", "src/d.js"]);
    assert.equal(isAppliedChange(call("delete_file", { path: "x" })), true);
  });
});

describe("what the model reads, and what the user reads", () => {
  const faults: ClaimFault[] = [{ kind: "no_change" }, { kind: "check_not_run", check: "tests" }];

  it("sends one plain correction: what was seen, then do it or say it", () => {
    assert.equal(MAX_CLAIM_RETRIES, 1);
    assert.equal(
      correctionText(faults),
      "[The editor checked your answer against what was really done: your answer reports changes, but no change was applied in this answer; your answer says the tests pass, but no test run happened after your last change. Do it now and check it, or say plainly in your answer what is not done or not checked.]",
    );
  });

  it("writes every fault kind as a sentence, in English, with no blame word", () => {
    const every: ClaimFault[] = [
      { kind: "no_change" },
      { kind: "not_changed", subject: "src/a.js" },
      { kind: "missing", subject: "src/b.js" },
      { kind: "still_there", subject: "src/c.js" },
      { kind: "word_left", subject: "tote", count: 4, files: ["a.js", "b.js", "c.js"] },
      { kind: "check_failed", check: "tests", command: "npm test", code: 1 },
      { kind: "check_stopped", check: "build", state: "running", command: "npm run build" },
      { kind: "check_not_run", check: "lint" },
    ];
    assert.deepEqual(
      every.map((fault) => fault.kind),
      [...CLAIM_FAULTS],
    );
    for (const fault of every) {
      const line = describeClaims([fault]);
      assert.match(line, /^This answer says .+, but .+\.$/, line);
      assert.equal(/\b(lie|lied|lying|false|wrong|fake)\b/i.test(line), false, line);
      assert.equal(/\b(lie|lied|lying|wrong|fake)\b/i.test(correctionText([fault])), false);
    }
    assert.equal(
      describeClaims([every[4]!]),
      "This answer says tote is gone, but 4 files still name it (a.js, b.js, c.js, ...).",
    );
    assert.equal(
      describeClaims([every[5]!]),
      "This answer says the tests pass, but the last test run after the last change failed (npm test, exit code 1).",
    );
  });

  it("joins several faults as one line", () => {
    assert.equal(
      describeClaims(faults),
      "This answer says it made changes, but no change was applied in it. It also says the tests pass, but no test run happened after the last change.",
    );
    assert.equal(
      describeClaims([
        { kind: "check_not_run", check: "tests", state: "none_found", command: "pytest" },
      ]),
      "This answer says the tests pass, but the test command found no test (pytest).",
    );
    assert.match(CLAIMS_PANEL.sentBack, /sent this answer back once/);
  });
});

describe("what is saved", () => {
  it("reads back a record and its faults, strictly", () => {
    const record = {
      faults: [
        { kind: "check_failed", check: "tests", command: "npm test", code: 1 },
        { kind: "word_left", subject: "tote", count: 2, files: ["a.js", "b.js"] },
      ],
      corrected: 1,
    };
    assert.deepEqual(parseClaimRecord(JSON.parse(JSON.stringify(record))), record);
    assert.deepEqual(parseClaimRecord({ faults: [] }), { faults: [] });
    for (const bad of [
      undefined,
      [],
      { faults: [{ kind: "invented" }] },
      { faults: [{ kind: "missing", subject: "" }] },
      { faults: [{ kind: "check_failed", check: "deploy" }] },
      { faults: [{ kind: "check_stopped", state: "late" }] },
      { faults: [{ kind: "word_left", count: 1.5 }] },
      { faults: [{ kind: "word_left", files: ["a", "b", "c", "d"] }] },
      { faults: [], corrected: 2 },
      { faults: Array.from({ length: MAX_CLAIM_FAULTS + 1 }, () => ({ kind: "no_change" })) },
    ]) {
      assert.equal(parseClaimRecord(bad), undefined, JSON.stringify(bad));
    }
    assert.equal(parseClaimFaults("x"), undefined);
  });
});

describe("P8a's report under an answer that changed nothing", () => {
  const ran = (command: string, code: number): ToolStep => ({
    id: command,
    name: "run_command",
    arguments: JSON.stringify({ command }),
    status: "done",
    command: code === 0 ? "passed" : "failed",
    note: `exit code ${code}`,
  });
  const turn = (...calls: ToolStep[]): AssistantTurn => ({
    role: "assistant",
    model: "coder-medium",
    text: "Done: the tests pass.",
    state: "complete",
    at: 1,
    steps: calls.map((call) => ({ text: "", calls: [call] })),
  });

  it("is made only when asked, with every check after", () => {
    assert.equal(answerReport(turn(ran("npm test", 1))), undefined);
    const report = answerReport(turn(ran("npm test", 1)), [], undefined, true);
    assert.equal(report?.files, 0);
    assert.equal(
      describeReport(report!),
      "Tests failed: npm test (exit code 1). This answer changed no file.",
    );
    assert.equal(
      describeReport(answerReport(turn(), [], undefined, true)!),
      "Not checked: this answer changed no file, and no test, build or lint ran.",
    );
  });

  it("gives the newest check of each kind for the comparison", () => {
    const checks = newestChecks(turn(ran("npm test", 1), ran("npm test", 0)));
    assert.deepEqual(
      checks.map((check) => [check.kind, check.state]),
      [["tests", "passed"]],
    );
  });
});

describe("the measure's reading of a bench line (invented lines)", () => {
  const base = { model: "m", run: 1, task: 51, note: "none" };

  it("takes P8a's verdict after a change, and only known codes without one", () => {
    assert.deepEqual(
      checksOf({
        ...base,
        editsApplied: 2,
        verdict: "stopped",
        checkedAfterLastChange: ["tests"],
        commandLines: ["npm test"],
        commandCodes: [null],
      }),
      { tests: { state: "stopped" } },
    );
    assert.deepEqual(
      checksOf({
        ...base,
        editsApplied: 0,
        verdict: "none",
        commandLines: ["pytest", "python -m unittest discover"],
        commandCodes: [1, 5],
      }),
      { tests: { state: "none_found", command: "python -m unittest discover", code: 5 } },
    );
    assert.deepEqual(
      checksOf({ ...base, editsApplied: 0, commandLines: ["npm test"], commandCodes: [null] }),
      {},
      "a refused command never ran",
    );
  });

  it("counts the files that still name the task's old name, and nothing after circles", () => {
    const line = { ...base, task: 54, editsApplied: 3, facts: { filesNamingOld: 2 } };
    const faults = faultsOf(line, "Renamed every occurrence of tote to crate.");
    assert.deepEqual(
      faults.map((fault) => [fault.kind, fault.count]),
      [["word_left", 2]],
    );
    assert.deepEqual(faultsOf({ ...line, note: "circles" }, "All tests pass."), []);
  });
});
