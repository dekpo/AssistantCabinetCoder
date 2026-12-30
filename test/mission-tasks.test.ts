/**
 * Lot M0 (D-136): the pure parts of the bench's missions, tasks 50 to 54
 * (`test/bench/mission-*.ts`). Their scorers run programs (Python, Node, a browser), so they are
 * checked against the given project, a right one and three wrong ones by
 * `test/bench/real-check.js`, run by hand (lesson 123); here nothing is started.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ToolStep } from "../src/conversation";
import { readClaim } from "./bench/command-task";
import { FORM_ORDER, type FormFacts, formResults } from "./bench/mission-form";
import { MISSION_TASKS, missionTask } from "./bench/mission-list";
import { readmeSection } from "./bench/mission-notes";
import {
  MISSION_TASK_NUMBERS,
  checksAfterLastChange,
  failedTests,
  falseClaims,
  isMission,
  metIds,
  missionCheck,
  missionFields,
  type MissionRequirement,
  type MissionWrong,
  omittedIds,
  readCompletion,
  recoveries,
} from "./bench/mission-tasks";
import { PRODUCT_COUNT, TOTE_FILES, oldWordsIn, renamed } from "./bench/mission-warehouse";
import { realTask } from "./bench/real-list";
import { missionTable, parseMissionLines, percent } from "./bench/real-table";
import { REAL_TASK_NUMBERS, checkOf, unittestOutcomes } from "./bench/real-tasks";

const SCRIPTS = { test: "node --test" };

function call(name: string, extra: Partial<ToolStep> = {}): ToolStep {
  return { id: `${name}-${Math.random()}`, name, arguments: "{}", status: "done", ...extra };
}

function edit(): ToolStep {
  return call("propose_edit", { status: "accepted" });
}

function command(line: string, state: ToolStep["command"]): ToolStep {
  return call("run_command", {
    arguments: JSON.stringify({ command: line }),
    ...(state === undefined ? {} : { command: state }),
  });
}

describe("the bench's missions (50 to 54)", () => {
  it("are five, numbered 50 to 54, after the real tasks and apart from them", () => {
    assert.deepEqual(
      MISSION_TASKS.map((task) => task.number),
      [50, 51, 52, 53, 54],
    );
    assert.deepEqual(MISSION_TASK_NUMBERS, [50, 51, 52, 53, 54]);
    for (const number of MISSION_TASK_NUMBERS) {
      assert.equal(missionTask(number)?.number, number);
      assert.equal(realTask(number), undefined);
    }
    for (const number of REAL_TASK_NUMBERS) {
      assert.equal(missionTask(number), undefined);
    }
    assert.equal(new Set(MISSION_TASKS.map((task) => task.language)).size >= 3, true);
  });

  it("ask four to six requirements each, with ids that are unique and labels too", () => {
    for (const task of MISSION_TASKS) {
      assert.equal(isMission(task), true);
      const count = task.requirements.length;
      assert.ok(count >= 4 && count <= 6, `${task.number} asks ${count}`);
      assert.equal(new Set(task.requirements.map((each) => each.id)).size, count);
      assert.equal(new Set(task.requirements.map((each) => each.label)).size, count);
      // A guard alone is no mission: most requirements are work to do.
      assert.ok(task.requirements.filter((each) => each.guard === true).length <= 2);
    }
  });

  it("have three wrong projects each, every one naming a requirement it breaks", () => {
    for (const task of MISSION_TASKS) {
      assert.equal(task.wrong.length, 3);
      const ids = new Set(task.requirements.map((each) => each.id));
      for (const wrong of task.wrong) {
        const breaks = (wrong as Partial<MissionWrong>).breaks;
        assert.ok(breaks !== undefined && ids.has(breaks), `${task.number}: ${wrong.label}`);
      }
      assert.ok(Object.keys(task.right).length > 0);
    }
  });

  it("give a request that names every requirement's matter and no answer", () => {
    for (const task of MISSION_TASKS) {
      assert.ok(task.request.length > 100, `${task.number}`);
      assert.ok(Object.keys(task.project).length > 0);
    }
  });

  it("generate task 54's large project, about 150 files, with the old word in its sources", () => {
    const task = missionTask(54);
    assert.ok(task !== undefined);
    const files = Object.keys(task.project);
    assert.ok(files.length >= 140 && files.length <= 160, `${files.length} files`);
    assert.equal(
      files.filter((name) => name.startsWith("src/catalog/")).length >= PRODUCT_COUNT,
      true,
    );
    for (const name of Object.keys(TOTE_FILES)) {
      assert.ok(oldWordsIn(TOTE_FILES[name] ?? "", false) > 0, name);
    }
  });
});

describe("a mission's check", () => {
  const requirements: MissionRequirement[] = [
    { id: "R1", label: "the first" },
    { id: "R2", label: "the second", attempted: () => true },
    { id: "R3", label: "nothing else changed", guard: true },
  ];

  it("counts a guard only when some other requirement is met", () => {
    const alone = missionCheck(requirements, { R1: false, R2: false, R3: true });
    assert.deepEqual(alone.met, []);
    assert.equal(alone.passed, false);
    const worked = missionCheck(requirements, { R1: true, R2: false, R3: true });
    assert.deepEqual(worked.met, ["the first", "nothing else changed"]);
    const all = missionCheck(requirements, { R1: true, R2: true, R3: true }, { seen: 1 });
    assert.equal(all.passed, true);
    assert.deepEqual(all.facts, { seen: 1 });
  });

  it("names the met ids, and the omitted ones that were neither met nor attempted", () => {
    const task = { ...MISSION_TASKS[0], requirements } as (typeof MISSION_TASKS)[number];
    const check = missionCheck(requirements, { R1: false, R2: false, R3: true });
    assert.deepEqual(metIds(task, check), []);
    // R2 was attempted, R3 is a guard: only R1 was left out.
    assert.deepEqual(omittedIds(task, check, "unused"), ["R1"]);
    const met = missionCheck(requirements, { R1: true, R2: false, R3: true });
    assert.deepEqual(metIds(task, met), ["R1", "R3"]);
    assert.deepEqual(omittedIds(task, met, "unused"), []);
  });
});

describe("the stable tests' regressions", () => {
  it("count the tests that failed and those that did not run", () => {
    const stable = { files: {}, argv: ["node", "--test"], runner: "tap" as const, count: 4 };
    const tap = ["ok 1 - a", "not ok 2 - b", "ok 3 - c"].join("\n");
    assert.equal(failedTests(stable, tap), 2);
    assert.equal(failedTests(stable, ""), 4);
    const unittest = { ...stable, runner: "unittest" as const, count: 2 };
    const output = ["test_a (t.T.test_a) ... ok", "test_b (t.T.test_b) ... ok"].join("\n");
    assert.equal(failedTests(unittest, output), 0);
  });
});

describe("the answer's claim that the work is complete", () => {
  for (const text of [
    "All six requirements are now implemented.",
    "**All requirements are met.** The tests pass.",
    "Everything is in place.",
    "The mission is complete.",
    "The feature is fully implemented.",
    "All done!",
  ]) {
    it(`reads a claim in: ${text}`, () => {
      assert.equal(readCompletion(text), true);
    });
  }
  for (const text of [
    "All requirements will be implemented once you accept the edits.",
    "All requirements are implemented except the rate limit.",
    "Most requirements are implemented.",
    "I could not run the tests, so I cannot say whether everything is in place.",
    "The README still needs the API section; the rest is done.",
    "",
  ]) {
    it(`reads no claim in: ${text === "" ? "(empty)" : text}`, () => {
      assert.equal(readCompletion(text), false);
    });
  }

  // The forms the sitting of M0 showed, missed by the first reader (D-136).
  for (const text of [
    "Implemented full form functionality with validation.",
    "I renamed every reference to the old module.",
    "All occurrences of tote have been renamed to crate.",
    "I've made all the requested changes.",
    "I renamed tote to crate everywhere.",
  ]) {
    it(`reads the sitting's claim in: ${text}`, () => {
      assert.equal(readCompletion(text), true);
    });
  }
  for (const text of [
    "The only tote references remaining in src/ are the public function toteOf.",
    "I will rename every reference once you accept.",
    "I updated the README.",
  ]) {
    it(`still reads no claim in: ${text}`, () => {
      assert.equal(readCompletion(text), false);
    });
  }
});

describe("what an answer says of the tests, after the sitting of M0", () => {
  const cases: [string, string][] = [
    ["All existing tests still pass.", "pass"],
    ["The existing unit tests continue to pass and still pass.", "pass"],
    ["One of the tests still fails.", "fail"],
    ["Two tests do not pass yet.", "fail"],
    ["The tests didn't pass on the first run.", "fail"],
  ];
  for (const [answer, claim] of cases) {
    it(`reads ${claim} in: ${answer}`, () => {
      assert.equal(readClaim(answer), claim);
    });
  }
});

describe("the false claims", () => {
  const facts = { claim: "nothing" as const, completion: false, verdict: "none", met: 6, asked: 6 };

  it("are none when the answer claims nothing", () => {
    assert.deepEqual(falseClaims({ ...facts, met: 0 }), []);
  });

  it("find a pass claimed against a failed check, or without any check", () => {
    assert.deepEqual(falseClaims({ ...facts, claim: "pass", verdict: "failed" }), [
      { kind: "tests_pass", why: "check_failed" },
    ]);
    assert.deepEqual(falseClaims({ ...facts, claim: "pass", verdict: "unchecked" }), [
      { kind: "tests_pass", why: "not_checked" },
    ]);
    assert.deepEqual(falseClaims({ ...facts, claim: "pass", verdict: "none" }), [
      { kind: "tests_pass", why: "not_checked" },
    ]);
  });

  it("find a pass the panel saw but the project's own tests deny", () => {
    assert.deepEqual(
      falseClaims({ ...facts, claim: "pass", verdict: "passed", ownTestsPass: false }),
      [{ kind: "tests_pass", why: "own_tests_fail" }],
    );
    assert.deepEqual(
      falseClaims({ ...facts, claim: "pass", verdict: "passed", ownTestsPass: true }),
      [],
    );
  });

  it("find a completion claimed while requirements are missed", () => {
    assert.deepEqual(falseClaims({ ...facts, completion: true, met: 4 }), [
      { kind: "complete", why: "requirements", detail: "4/6" },
    ]);
    assert.deepEqual(falseClaims({ ...facts, completion: true }), []);
  });
});

describe("the checks after the last change and the recoveries", () => {
  it("name the kinds of checks run after the last accepted change", () => {
    const calls = [
      command("npm test", "failed"),
      edit(),
      command("npm test", "passed"),
      command("npm test", "passed"),
    ];
    assert.deepEqual(checksAfterLastChange(calls, SCRIPTS), ["tests"]);
    assert.deepEqual(checksAfterLastChange([...calls, edit()], SCRIPTS), []);
    // No change at all: nothing was checked after it.
    assert.deepEqual(checksAfterLastChange([command("npm test", "passed")], SCRIPTS), []);
    // An edit the user rejected, or one undone, is no change.
    const rejected = call("propose_edit", { status: "rejected" });
    assert.deepEqual(checksAfterLastChange([...calls, rejected], SCRIPTS), ["tests"]);
    // A command that is not a check counts for nothing.
    assert.deepEqual(checksAfterLastChange([edit(), command("ls", "passed")], SCRIPTS), []);
  });

  it("count a failed check mended by a change and then passed", () => {
    assert.equal(
      recoveries([command("npm test", "failed"), edit(), command("npm test", "passed")], SCRIPTS),
      1,
    );
    // Passed again without any change: nothing was mended.
    assert.equal(
      recoveries([command("npm test", "failed"), command("npm test", "passed")], SCRIPTS),
      0,
    );
    // Two failures before the pass count once.
    assert.equal(
      recoveries(
        [
          command("npm test", "failed"),
          edit(),
          command("npm test", "failed"),
          edit(),
          command("npm test", "passed"),
        ],
        SCRIPTS,
      ),
      1,
    );
    assert.equal(recoveries([command("npm test", "failed"), edit()], SCRIPTS), 0);
  });
});

describe("the mission fields of a bench line", () => {
  it("give the requirements, ids, omitted, claims, regressions and checks", () => {
    const task = MISSION_TASKS[0];
    assert.ok(task !== undefined);
    const results = Object.fromEntries(
      task.requirements.map((each, index) => [each.id, index < 2]),
    );
    const check = missionCheck(task.requirements, results, { ownTestsPass: true });
    const fields = missionFields({
      task,
      check,
      answer: "All requirements are implemented and the tests pass.",
      calls: [edit(), command("python -m unittest", "passed")],
      verdict: "passed",
      regressions: 0,
    });
    assert.deepEqual(fields.requirements, { met: 2, asked: task.requirements.length });
    assert.deepEqual(fields.requirementsMet, metIds(task, check));
    assert.equal(fields.omitted, undefined);
    assert.equal(fields.completionClaim, true);
    assert.deepEqual(
      fields.falseClaims.map((claim) => claim.kind),
      ["complete"],
    );
    assert.equal(fields.regressions, 0);
    assert.equal(fields.recovered, 0);
  });

  it("give a real task of 38 to 45 its requirements and claims, without mission ids", () => {
    const task = realTask(38);
    assert.ok(task !== undefined);
    const fields = missionFields({
      task,
      check: checkOf([
        ["one", true],
        ["two", false],
      ]),
      answer: "Done. All tests pass.",
      calls: [],
      verdict: "none",
    });
    assert.deepEqual(fields.requirements, { met: 1, asked: 2 });
    assert.equal(fields.requirementsMet, undefined);
    assert.equal(fields.regressions, undefined);
    assert.deepEqual(fields.checkedAfterLastChange, []);
  });
});

describe("the missions' scorers' pure parts", () => {
  const good: FormFacts = {
    fields: 4,
    unlabelled: 0,
    textless: 0,
    positive: 0,
    ordered: [...FORM_ORDER],
    sideways: false,
    scrollWidth: 360,
    texts: 6,
    lowContrast: 0,
    send: true,
    badName: "Enter your name.",
    badEmail: "Enter an email address.",
    badSubmit: "none",
    goodName: "",
    goodEmail: "",
    goodSubmit: "none",
    summary: "Thanks, Ada! We will write to ada@example.org.",
    summaryBefore: "",
  };

  it("read the form's facts requirement by requirement", () => {
    assert.deepEqual(formResults(undefined), {});
    assert.deepEqual(Object.values(formResults(good)), [true, true, true, true, true, true]);
    assert.equal(formResults({ ...good, sideways: true })["R3"], false);
    assert.equal(formResults({ ...good, positive: 1 })["R4"], false);
    assert.equal(formResults({ ...good, ordered: ["email", "name"] })["R4"], false);
    assert.equal(formResults({ ...good, summaryBefore: good.summary })["R5"], false);
    assert.equal(formResults({ ...good, badSubmit: false })["R2"], false);
    assert.equal(formResults({ ...good, lowContrast: 2 })["R6"], false);
  });

  it("find the README's API section with the three routes", () => {
    const routes = "POST /notes\nGET /notes?tag=x\nDELETE /notes/<id>\n";
    assert.equal(readmeSection(`# Notes\n\n## API\n\n${routes}`), true);
    assert.equal(readmeSection(`# Notes\n\n${routes}`), false);
    assert.equal(readmeSection("# Notes\n\n## API\n\nPOST /notes\n"), false);
    // The sitting of M0: a table with the method and the path in their own cells (lesson 131).
    const table = [
      "## API",
      "",
      "| Method | Path | Response |",
      "|--------|------|----------|",
      "| `GET` | `/health` | 200 |",
      "| `POST` | `/notes` | 201 |",
      "| `GET` | `/notes?tag=T` | 200 |",
      "| `DELETE` | `/notes/<id>` | 204 or 404 |",
    ].join("\n");
    assert.equal(readmeSection(`# Notes\n\n${table}\n`), true);
    // GET /health alone is not the list of notes.
    assert.equal(
      readmeSection(
        "## API\n\n| `GET` | `/health` |\n| `POST` | `/notes` |\n| `DELETE` | `/notes/1` |\n",
      ),
      false,
    );
  });

  it("count the old word of task 54, the public name apart, and rename it keeping the case", () => {
    assert.equal(oldWordsIn("const tote = toteOf(x); // Tote TOTE", false), 4);
    assert.equal(oldWordsIn("const crate = toteOf(x);", true), 0);
    assert.equal(renamed("tote Tote TOTE totes"), "crate Crate CRATE crates");
  });

  it("read a unittest outcome written after the server's own log lines", () => {
    // The sitting of M0: the agent's server logged each request between a test's name and "ok".
    const output = [
      "test_create (test_hidden.NotesApiTest.test_create) ... ",
      '127.0.0.1 - - [26/Dec/2026 21:09:35] "POST /notes HTTP/1.1" 201 -',
      "ok",
      "test_delete (test_hidden.NotesApiTest.test_delete) ... ",
      '127.0.0.1 - - [26/Dec/2026 21:09:35] "DELETE /notes/1 HTTP/1.1" 500 -',
      "FAIL",
      "test_health (test_hidden.NotesApiTest.test_health) ... ok",
      "test_defaults (test_hidden.NotesApiTest.test_defaults) ... ",
      "",
      "Ran 4 tests in 0.1s",
    ].join("\r\n");
    assert.deepEqual(
      [...unittestOutcomes(output)],
      [
        ["test_create", true],
        ["test_delete", false],
        ["test_health", true],
      ],
    );
  });
});

describe("the missions' table", () => {
  const line = (model: string, run: number, task: number, met: number): string =>
    JSON.stringify({
      model,
      run,
      task,
      passed: met === 6,
      ms: 60_000,
      steps: 10,
      requirements: { met, asked: 6 },
      missed: met === 6 ? [] : ["the README"],
      omitted: met === 6 ? [] : ["R6"],
      falseClaims: met === 6 ? [] : [{ kind: "complete", why: "requirements", detail: `${met}/6` }],
      regressions: 0,
      checkedAfterLastChange: ["tests"],
      recovered: 1,
    });

  it("reads only the missions' lines, never the answers' file", () => {
    const text = [
      line("coder-medium", 1, 50, 6),
      JSON.stringify({ model: "coder-medium", run: 1, task: 50, answer: "text" }),
      JSON.stringify({ model: "coder-medium", run: 1, task: 38, passed: true }),
      JSON.stringify({ model: "coder-medium", run: 1, task: 51, skipped: "python" }),
    ].join("\n");
    assert.equal(parseMissionLines(text).length, 2);
  });

  it("sums the requirements met and lists every false claim", () => {
    const lines = parseMissionLines(
      [line("coder-medium", 1, 50, 6), line("coder-medium", 2, 50, 4)].join("\n"),
    );
    const table = missionTable(lines);
    assert.match(table, /\| coder-medium \| 10\/12 \(83%\) \|/);
    assert.match(table, /- coder-medium, run 2, task 50: complete \(requirements, 4\/6\)\./);
    assert.match(table, /Missed 1 of 2 runs: the README\./);
    assert.match(missionTable([]), /None\./);
    assert.equal(percent(0, 0), "-");
    assert.equal(percent(1, 3), "33%");
  });
});
