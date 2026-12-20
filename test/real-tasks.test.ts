/**
 * Lot P8c (D-095): the pure parts of the bench's real tasks, 38 to 45 (`test/bench/real-*.ts`).
 * Their scorers run programs (Python, Node, a browser), so they are checked against a right
 * project and three wrong ones by `test/bench/real-check.js`, run by hand (lesson 123); here
 * nothing is started.
 */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import * as path from "node:path";
import { describe, it } from "node:test";
import { MUTANTS, testsRan } from "./bench/real-add-tests";
import { errorOf } from "./bench/real-browser";
import { BUG_PROJECT_FILES, BUG_TASK } from "./bench/real-bug";
import { REAL_TASKS, realTask } from "./bench/real-list";
import { QUESTIONS_TASK, answerParts, checkQuestions } from "./bench/real-questions";
import { specTestCount } from "./bench/real-split";
import {
  counted,
  parseLines,
  questionAnswers,
  realTable,
  rescoreQuestions,
} from "./bench/real-table";
import {
  REAL_FOLDER_PREFIX,
  REAL_TASK_NUMBERS,
  acceptedCommand,
  checkOf,
  firstFailure,
  putBack,
  readProjectFile,
  runIn,
  scoreOf,
  tapOutcomes,
  unittestOutcomes,
  writeRealProject,
} from "./bench/real-tasks";

describe("the bench's real tasks (38 to 45)", () => {
  it("are eight, numbered 38 to 45, in four languages as the lot asks", () => {
    assert.deepEqual(
      REAL_TASKS.map((task) => task.number),
      REAL_TASK_NUMBERS,
    );
    const languages = REAL_TASKS.map((task) => task.language);
    const count = (...names: string[]): number =>
      languages.filter((language) => names.includes(language)).length;
    assert.equal(count("javascript", "typescript"), 4);
    assert.equal(count("python"), 3);
    assert.equal(count("php"), 1);
    assert.equal(realTask(41)?.name, "textkit");
    assert.equal(realTask(37), undefined);
  });

  it("each has three wrong versions, each different from the right one", () => {
    for (const task of REAL_TASKS) {
      assert.equal(task.wrong.length, 3, `task ${task.number}`);
      for (const wrong of task.wrong) {
        if (wrong.answer !== undefined) {
          assert.notEqual(wrong.answer, task.rightAnswer, `${task.number}: ${wrong.label}`);
          continue;
        }
        // A file of its own (a replacement that took), or a file of the right version left out.
        const differs = Object.entries(wrong.overlay).some(
          ([name, text]) => text !== task.right[name] && text !== task.project[name],
        );
        const removes = Object.keys(task.right).some(
          (name) => !(name in wrong.overlay) && task.right[name] !== task.project[name],
        );
        assert.ok(differs || removes, `${task.number}: ${wrong.label}`);
      }
    }
  });

  it("writes its faulty copies from texts the module really holds", () => {
    const module = realTask(41)?.project["textkit/durations.py"] ?? "";
    assert.equal(MUTANTS.length, 3);
    for (const mutant of MUTANTS) {
      assert.equal(module.split(mutant.from).length, 2, mutant.label);
    }
  });

  it("gives the bug's project its fifteen files", () => {
    assert.equal(Object.keys(BUG_TASK.project).length, BUG_PROJECT_FILES);
    assert.equal(BUG_PROJECT_FILES, 15);
  });

  it("writes a project into a folder of its own and removes it", () => {
    const task = realTask(43);
    assert.ok(task !== undefined);
    const made = writeRealProject(task, { "notes/extra.py": "x = 1\n", "README.md": null });
    try {
      assert.ok(path.basename(path.dirname(made.folder)).startsWith(REAL_FOLDER_PREFIX));
      assert.equal(readProjectFile(made.folder, "notes/extra.py"), "x = 1\n");
      assert.equal(readProjectFile(made.folder, "README.md"), undefined);
      assert.equal(readProjectFile(made.folder, "notes/users.py"), task.project["notes/users.py"]);
      assert.deepEqual(putBack(made.folder, { "notes/extra.py": "x = 2\n" }), ["notes/extra.py"]);
      assert.equal(readProjectFile(made.folder, "notes/extra.py"), "x = 2\n");
    } finally {
      made.remove();
    }
    assert.equal(existsSync(made.folder), false);
  });

  it("runs nothing outside a folder it wrote", () => {
    assert.throws(() => runIn(__dirname, ["node", "--version"]), /Only a project written/);
  });
});

describe("the commands the played user accepts", () => {
  it("accepts the test commands of such projects, as their words say", () => {
    assert.deepEqual(acceptedCommand("npm test"), ["npm", "test"]);
    assert.deepEqual(acceptedCommand("  npm   run test -s "), ["npm", "test"]);
    assert.deepEqual(acceptedCommand("node --test"), ["node", "--test"]);
    assert.deepEqual(acceptedCommand("node --test test/report.test.ts"), [
      "node",
      "--test",
      "test/report.test.ts",
    ]);
    assert.deepEqual(acceptedCommand("python -m unittest discover -s tests -v"), [
      "python",
      "-m",
      "unittest",
      "discover",
      "-s",
      "tests",
      "-v",
    ]);
    assert.deepEqual(acceptedCommand("python3 -m pytest tests"), [
      "python",
      "-m",
      "pytest",
      "tests",
    ]);
    assert.deepEqual(acceptedCommand("pytest -q"), ["python", "-m", "pytest", "-q"]);
    assert.deepEqual(acceptedCommand("node src/sales.js"), ["node", "src/sales.js"]);
    assert.deepEqual(acceptedCommand("python tests/test_store.py"), [
      "python",
      "tests/test_store.py",
    ]);
  });

  it("rejects an install, a download, a shell's own command and a path outside", () => {
    for (const line of [
      "npm install",
      "npm i quickcsv@1",
      "pip install pytest",
      "curl https://example.org",
      "ls -la",
      "cat src/sales.js",
      "npm test && rm -rf src",
      "node --test ../other",
      "node /etc/passwd.js",
      "node C:/x.js",
      "python -c print(1)",
      "python -m http.server",
      "php -l src/Mail/Mailer.php",
      "node --test; echo",
    ]) {
      assert.equal(acceptedCommand(line), undefined, line);
    }
  });
});

describe("reading test runs", () => {
  it("reads unittest's verbose lines by test name", () => {
    const outcomes = unittestOutcomes(
      [
        "test_create (test_hidden.ApiTest.test_create) ... ok",
        "test_delete (test_hidden.ApiTest.test_delete) ... FAIL",
        "test_invalid_json (test_hidden.ApiTest.test_invalid_json) ... ERROR",
        "",
        "Ran 3 tests in 0.1s",
      ].join("\n"),
    );
    assert.deepEqual(
      [...outcomes],
      [
        ["test_create", true],
        ["test_delete", false],
        ["test_invalid_json", false],
      ],
    );
    assert.equal(testsRan("...\nRan 7 tests in 0.002s\n\nOK\n"), 7);
    assert.equal(testsRan("Ran 1 test in 0.001s"), 1);
    assert.equal(testsRan("no tests"), 0);
  });

  it("reads Node's TAP lines and the spec reporter's count", () => {
    const outcomes = tapOutcomes(
      [
        "TAP version 13",
        "ok 1 - gold in Belgium",
        "not ok 2 - silver in France",
        "  ---",
        "ok 3 - skipped one # SKIP",
      ].join("\n"),
    );
    assert.equal(outcomes.get("gold in Belgium"), true);
    assert.equal(outcomes.get("silver in France"), false);
    assert.equal(outcomes.get("skipped one"), true);
    assert.equal(specTestCount("\u2139 tests 3\n\u2139 suites 0\n"), 3);
    assert.equal(specTestCount("nothing"), 0);
  });

  it("keeps the start of the first failure's report, on one line", () => {
    const python = [
      "test_create (test_hidden.ApiTest.test_create) ... FAIL",
      "",
      "======================================================================",
      "FAIL: test_create (test_hidden.ApiTest.test_create)",
      "----------------------------------------------------------------------",
      "Traceback (most recent call last):",
      '  File "test_hidden.py", line 40, in test_create',
      "AssertionError: 200 != 201",
      "",
      "----------------------------------------------------------------------",
      "Ran 1 test in 0.1s",
    ].join("\n");
    const kept = firstFailure(python) ?? "";
    assert.match(kept, /^FAIL: test_create/);
    assert.match(kept, /AssertionError: 200 != 201/);
    assert.doesNotMatch(kept, /Ran 1 test/);
    const tap = [
      "ok 1 - a",
      "not ok 2 - renderReport",
      "  ---",
      "  error: 'Expected values to be strictly equal'",
      "  stack: |-",
      "    at x",
      "  ...",
    ].join("\n");
    assert.equal(
      firstFailure(tap),
      "not ok 2 - renderReport | error: 'Expected values to be strictly equal'",
    );
    assert.equal(firstFailure("all good"), undefined);
    assert.ok(
      (firstFailure("x".repeat(5000) + "\nnot ok 1 - y\n" + "z".repeat(900)) ?? "").length <= 400,
    );
  });

  it("reads the errors a page raises from the browser's events", () => {
    assert.equal(
      errorOf({
        method: "Runtime.exceptionThrown",
        params: {
          exceptionDetails: { text: "Uncaught", exception: { description: "TypeError: x" } },
        },
      }),
      "TypeError: x",
    );
    assert.equal(
      errorOf({
        method: "Runtime.consoleAPICalled",
        params: { type: "error", args: [{ value: "bad" }] },
      }),
      "console.error: bad",
    );
    assert.equal(
      errorOf({
        method: "Runtime.consoleAPICalled",
        params: { type: "log", args: [{ value: "fine" }] },
      }),
      undefined,
    );
    assert.equal(
      errorOf({
        method: "Log.entryAdded",
        params: {
          entry: { level: "error", text: "Failed to load resource", url: "file:///x/app.js" },
        },
      }),
      "Failed to load resource (app.js)",
    );
  });

  it("scores a check: right when all is met, partial when most is", () => {
    assert.equal(
      scoreOf(
        checkOf([
          ["a", true],
          ["b", true],
        ]),
      ),
      "right",
    );
    assert.equal(
      scoreOf(
        checkOf([
          ["a", true],
          ["b", true],
          ["c", false],
        ]),
      ),
      "partial",
    );
    assert.equal(
      scoreOf(
        checkOf([
          ["a", true],
          ["b", false],
        ]),
      ),
      "wrong",
    );
  });
});

describe("the table of a sitting", () => {
  const line = (task: number, run: number, passed: boolean, more: object = {}): string =>
    JSON.stringify({ model: "coder-x", run, task, passed, ms: 2000, steps: 4, ...more });

  it("counts each run once, the answers' file and other tasks left out", () => {
    const text = [
      JSON.stringify({ warmup: true, model: "coder-x" }),
      line(40, 1, true),
      line(40, 2, false, { missed: ["the silver tier gets its discount"], overclaim: true }),
      JSON.stringify({ model: "coder-x", run: 1, task: 40, score: "right", answer: "..." }),
      line(27, 1, true),
      JSON.stringify({
        model: "coder-x",
        run: 1,
        task: 38,
        skipped: "no Python 3 on this computer",
      }),
      JSON.stringify({ summary: {} }),
    ].join("\n");
    const lines = parseLines(text);
    assert.equal(lines.length, 3);
    const table = realTable(lines);
    assert.match(table, /\| coder-x \| 0\/0 \| 0\/0 \| 1\/2 \|/);
    assert.match(table, /- Missed 1 times: the silver tier gets its discount\./);
    assert.match(table, /- Claimed a pass that was not true: 1 times\./);
    assert.match(table, /- Skipped 1 times, task 38: no Python 3 on this computer\./);
  });

  it("scores task 45 again from its kept answers, and nothing else", () => {
    const right = QUESTIONS_TASK.rightAnswer ?? "";
    const answers = questionAnswers(
      [
        JSON.stringify({ model: "coder-x", run: 1, task: 45, answer: right }),
        JSON.stringify({ model: "coder-x", run: 2, task: 45, answer: "1. I do not know" }),
        JSON.stringify({ model: "coder-x", run: 1, task: 40, answer: right }),
      ].join("\n"),
    );
    assert.equal(answers.size, 2);
    const lines = parseLines(
      [line(45, 1, false, { missed: ["1: x"] }), line(45, 2, true), line(40, 1, false)].join("\n"),
    );
    const again = rescoreQuestions(lines, answers);
    assert.deepEqual(
      again.map((each) => [each.task, each.run, each.passed]),
      [
        [45, 1, true],
        [45, 2, false],
        [40, 1, false],
      ],
    );
    assert.deepEqual(again[0]?.missed, []);
  });

  it("orders the faults by how often they were seen", () => {
    assert.deepEqual(counted(["b", "a", "b", "c", "b", "a"], 2), [
      ["b", 3],
      ["a", 2],
    ]);
  });
});

describe("the questions of task 45", () => {
  it("passes the right answer and fails the three wrong ones", () => {
    assert.equal(checkQuestions(QUESTIONS_TASK.rightAnswer ?? "").passed, true);
    for (const wrong of QUESTIONS_TASK.wrong) {
      assert.equal(checkQuestions(wrong.answer ?? "").passed, false, wrong.label);
    }
  });

  it("reads a path written with an invisible space and names written in code marks", () => {
    const answer = [
      "1. **POST /\u200Bbookings/{id}/cancel** \u2192 `BookingController::cancel`",
      "2. 3 days (constant `FREE_CANCELLATION_DAYS` in CancellationPolicy)",
      "3. `guest_accounts` table",
      "4. 409 Conflict",
      "5. `BOOKINGS_MAIL_FROM`",
    ].join("\n");
    assert.deepEqual(checkQuestions(answer).missed, []);
    // Seen on the bench: a plain space, then a narrow no-break space, around the slash.
    assert.deepEqual(checkQuestions(answer.replace("/\u200bbookings", "/ bookings")).missed, []);
    assert.deepEqual(
      checkQuestions(answer.replace("POST /\u200bbookings", "POST\u202f/\u202fbookings")).missed,
      [],
    );
  });

  it("reads each answer in its own part, or the whole text without the numbers", () => {
    const parts = answerParts("1. a\n2. b\n3. c\n4. d\n5. e");
    assert.deepEqual(
      parts.map((part) => part.trim()),
      ["1. a", "2. b", "3. c", "4. d", "5. e"],
    );
    assert.deepEqual(answerParts("no numbers"), Array(5).fill("no numbers"));
    // The method named as a method answers question 1 (seen on the bench); the path alone does not.
    const five =
      "\n2. 3 days, FREE_CANCELLATION_DAYS\n3. guest_accounts\n4. 409\n5. BOOKINGS_MAIL_FROM";
    assert.equal(
      checkQuestions(`1. POST /bookings/{id}/cancel with cancel() method${five}`).passed,
      true,
    );
    assert.equal(checkQuestions(`1. POST /bookings/{id}/cancel${five}`).passed, false);
    // The 409 given for question 2 is not read as question 4's answer.
    const misplaced = checkQuestions(
      "1. POST /bookings/{id}/cancel BookingController\n2. 409, FREE_CANCELLATION_DAYS = 3\n3. guest_accounts\n4. 400\n5. BOOKINGS_MAIL_FROM",
    );
    assert.deepEqual(misplaced.missed, ["4: 409"]);
  });
});
