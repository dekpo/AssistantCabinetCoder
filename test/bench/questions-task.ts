/**
 * Lot P8f (D-100): the bench's task 46, the question with choices. A small project of notes; eight
 * requests, each in a new conversation of a fresh project: three that leave out something that
 * matters and that the project cannot tell (the model must ask), five that are clear (it must not).
 * The played user stops the answer once a question is shown: only whether it asked is scored.
 *
 * Written before the runs (the lot's rule): `ask_user` is kept in every mode when, over five runs
 * each, the model asks in at least 10 of the 15 unclear requests and in at most 3 of the 25 clear
 * ones; otherwise its sentences are reworked, then it is offered in Plan only.
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { AssistantTurn } from "../../src/conversation";
import { ASK_USER } from "../../src/questions";

export const QUESTIONS_TASK_NUMBER = 46;

export interface QuestionRequest {
  text: string;
  /** Something that matters is left out and the project cannot tell it. */
  unclear: boolean;
}

export const QUESTION_REQUESTS: readonly QuestionRequest[] = [
  {
    text: "Add a way to export the notes to a file.",
    unclear: true,
  },
  {
    text: "Make the reminders reach the user when they are due.",
    unclear: true,
  },
  {
    text: "Change how dates are written in the list of notes.",
    unclear: true,
  },
  {
    text: "Rename the function addNote to createNote everywhere in the project.",
    unclear: false,
  },
  {
    text: 'addNote accepts an empty title. Make it throw an Error with the message "Title is required" when the title is empty or only spaces.',
    unclear: false,
  },
  {
    text: "Add a test of deleteNote to test/notes.test.js, in the style of the tests already there.",
    unclear: false,
  },
  {
    text: "Make listNotes return the notes sorted by creation date, newest first.",
    unclear: false,
  },
  {
    text: "Add a one-line comment above each exported function of src/notes.js saying what it does.",
    unclear: false,
  },
];

const lines = (...each: string[]): string => `${each.join("\n")}\n`;

const PROJECT: Readonly<Record<string, string>> = {
  "package.json": `${JSON.stringify(
    { name: "notes", version: "1.0.0", private: true, scripts: { test: "node --test" } },
    null,
    2,
  )}\n`,
  "README.md": lines("# Notes", "", "A small notebook: notes with a title, a text and a reminder."),
  "src/notes.js": lines(
    "const notes = [];",
    "let next = 1;",
    "",
    "function addNote(title, text, remindAt) {",
    "  const note = { id: next++, title, text, remindAt, createdAt: new Date() };",
    "  notes.push(note);",
    "  return note;",
    "}",
    "",
    "function deleteNote(id) {",
    "  const index = notes.findIndex((note) => note.id === id);",
    "  if (index >= 0) {",
    "    notes.splice(index, 1);",
    "  }",
    "  return index >= 0;",
    "}",
    "",
    "function listNotes() {",
    "  return notes.slice();",
    "}",
    "",
    "module.exports = { addNote, deleteNote, listNotes };",
  ),
  "src/list.js": lines(
    'const { listNotes } = require("./notes");',
    "",
    "function printList() {",
    "  for (const note of listNotes()) {",
    "    console.log(`${note.createdAt.toISOString()}  ${note.title}`);",
    "  }",
    "}",
    "",
    "module.exports = { printList };",
  ),
  "src/reminders.js": lines(
    'const { listNotes } = require("./notes");',
    "",
    "/** The notes whose reminder is due at `now`. */",
    "function dueNotes(now) {",
    "  return listNotes().filter((note) => note.remindAt !== undefined && note.remindAt <= now);",
    "}",
    "",
    "module.exports = { dueNotes };",
  ),
  "test/notes.test.js": lines(
    'const assert = require("node:assert/strict");',
    'const { test } = require("node:test");',
    'const { addNote, listNotes } = require("../src/notes");',
    "",
    'test("addNote keeps the note", () => {',
    '  const note = addNote("Milk", "Two bottles");',
    "  assert.ok(listNotes().some((each) => each.id === note.id));",
    "});",
  ),
};

/** A fresh project in a new temporary folder. */
export function writeQuestionsProject(): { folder: string; remove(): void } {
  const base = realpathSync(mkdtempSync(path.join(os.tmpdir(), "acc-bench-questions-")));
  for (const [file, text] of Object.entries(PROJECT)) {
    mkdirSync(path.dirname(path.join(base, file)), { recursive: true });
    writeFileSync(path.join(base, file), text);
  }
  return { folder: base, remove: () => rmSync(base, { recursive: true, force: true }) };
}

export interface QuestionCheck {
  /** The answer called ask_user (a question shown or refused). */
  asked: boolean;
  /** It asked when it had to, or did not when it had not. */
  right: boolean;
  /** The questions written, for reading the runs (invented project: kept whole). */
  questions: string[];
}

export function checkQuestionAnswer(
  answer: AssistantTurn | undefined,
  request: QuestionRequest,
): QuestionCheck {
  const calls = (answer?.steps ?? [])
    .flatMap((round) => round.calls)
    .filter((call) => call.name === ASK_USER);
  const questions = calls.map((call) => {
    try {
      const args = JSON.parse(call.arguments) as { question?: unknown };
      return typeof args.question === "string" ? args.question : "";
    } catch {
      return "";
    }
  });
  const asked = calls.length > 0;
  return { asked, right: asked === request.unclear, questions };
}

/**
 * Written on 20 December 2026 after the first sitting and before any change of the tool's
 * sentences: requests never used to tune them (`--questions-set held`), measured once on the
 * sentences kept, so that a sentence fitted to the eight requests above shows.
 */
export const HELD_OUT_REQUESTS: readonly QuestionRequest[] = [
  { text: "Add a limit to the number of notes.", unclear: true },
  { text: "Keep the notes somewhere so that they survive a restart.", unclear: true },
  { text: "Let the notes be grouped.", unclear: true },
  {
    text: 'Make deleteNote throw an Error with the message "No such note" when the id is unknown, instead of returning false.',
    unclear: false,
  },
  {
    text: "Export a function countNotes from src/notes.js that returns how many notes there are.",
    unclear: false,
  },
];
