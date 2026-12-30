/**
 * Lot L02 (D-146): the exam list (`test/bench/exams.json`), which the training workshop's dataset
 * builder refuses. It fails when a task of the list changes without the list, so that an exam can
 * never be edited without the workshop being told; and a training task that copies an exam is
 * refused.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  EXAMS_FORMAT,
  EXAM_SOURCES,
  MIN_MARKED_FILE_CHARS,
  copyOfExam,
  examList,
  fileHash,
  textHash,
  type ExamsFile,
} from "./bench/exams";
import { PANEL_QUESTIONS } from "./bench/panel-questions";
import { ROOT, listFiles, readJson, readText } from "./support/repo";

const FILE = "test/bench/exams.json";
const STORED = readJson<ExamsFile>(FILE);

describe("the exam list", () => {
  it("names the 13 exam tasks and the panel's questions, as the tasks are now", () => {
    // The list is computed from the tasks and compared with the file: a task changed without the
    // list fails here, and the message says how to write the list again.
    assert.deepEqual(
      examList(ROOT),
      STORED,
      `An exam task changed: run "npm run build" then "node out/test/bench/exams.js --write", and tell the workshop (docs/BENCH-TASK-FORMAT.md).`,
    );
    assert.equal(STORED.format, EXAMS_FORMAT);
    assert.deepEqual(
      STORED.tasks.map((task) => task.number),
      [38, 39, 40, 41, 42, 43, 44, 45, 50, 51, 52, 53, 54],
    );
    assert.deepEqual(
      Object.keys(EXAM_SOURCES).map(Number),
      STORED.tasks.map((task) => task.number),
    );
  });

  it("holds the eleven panel questions, each asked twice (the 22 questions)", () => {
    assert.equal(STORED.questions.asked, 22);
    assert.equal(STORED.questions.texts.length, 11);
    assert.deepEqual(
      STORED.questions.texts.map((question) => question.hash),
      PANEL_QUESTIONS.map(textHash),
    );
    assert.deepEqual(
      STORED.questions.texts.map((question) => question.task),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    );
  });

  it("keeps the question texts the bench asks (the list moved out of the bench, text for text)", () => {
    assert.match(
      readText("test/bench/context-bench.ts"),
      /export const BENCH_TASKS: readonly string\[\] = PANEL_QUESTIONS;/,
    );
    assert.equal(PANEL_QUESTIONS.length, 11);
  });

  it("hashes a request whatever its case and spacing, and a file whatever its line ends", () => {
    assert.equal(textHash("  Add   a Route\n now "), textHash("add a route now"));
    assert.notEqual(textHash("add a route"), textHash("add a root"));
    assert.equal(fileHash("a\r\nb\r\n"), fileHash("a\nb\n"));
    assert.match(textHash("x"), /^[0-9a-f]{64}$/);
  });

  it("marks every exam task's source with the text of its module, the hidden tests included", () => {
    for (const task of STORED.tasks) {
      assert.equal(task.source, EXAM_SOURCES[task.number], String(task.number));
      assert.match(task.source_hash, /^[0-9a-f]{64}$/);
      assert.ok(Object.keys(task.files).length > 0, String(task.number));
    }
    const missions = STORED.tasks.filter((task) => task.number >= 50);
    assert.ok(missions.every((task) => task.requirements.length >= 5));
  });

  it("is a file of the repository the workshop reads, and every module it names exists", () => {
    const sources = new Set(listFiles("test/bench", [".ts"]));
    for (const source of Object.values(EXAM_SOURCES)) {
      assert.ok(sources.has(source), source);
    }
  });
});

describe("a training task that copies an exam", () => {
  const first = STORED.tasks[0];
  assert.ok(first !== undefined);
  const known = STORED.tasks.find((task) => task.number === 40);
  assert.ok(known !== undefined);

  it("is refused for an exam's request, retyped with other spacing or case", () => {
    const real = examList(ROOT);
    assert.equal(copyOfExam(real, "A totally new request about shelves.", {}), undefined);
    const text = "  A TOTALLY new   request about shelves. ";
    const own: ExamsFile = {
      ...real,
      tasks: [{ ...first, request: textHash(text) }, ...real.tasks.slice(1)],
    };
    assert.match(copyOfExam(own, "a totally new request about shelves.", {}) ?? "", /exam task 38/);
  });

  it("is refused for a panel question as its request", () => {
    const question = PANEL_QUESTIONS[2] ?? "";
    assert.match(copyOfExam(STORED, question, {}) ?? "", /panel's questions/);
  });

  it("is refused for a long file of an exam's project, and not for a short common one", () => {
    const long = "x".repeat(MIN_MARKED_FILE_CHARS + 5);
    const own: ExamsFile = {
      ...STORED,
      tasks: [{ ...known, files: { "src/a.js": fileHash(long) } }],
    };
    assert.match(
      copyOfExam(own, "Something new.", { "lib/copy.js": long }) ?? "",
      /lib\/copy\.js.*task 40/,
    );
    const short = "{}\n";
    const alike: ExamsFile = {
      ...STORED,
      tasks: [{ ...known, files: { "package.json": fileHash(short) } }],
    };
    assert.equal(copyOfExam(alike, "Something new.", { "package.json": short }), undefined);
  });
});
