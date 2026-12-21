/**
 * The card of a question (Lot P8f, D-100), run in the fake document: a button per choice, figures
 * 1 to 4, an answer in the user's own words, Skip, Escape that answers nothing, and the card once
 * answered; the plan's buttons once its document can be opened.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { describe, it } from "node:test";
import { AGENT_PANEL, MODE_PANEL, PANEL, QUESTION_PANEL } from "../src/messages";
import {
  MAX_MESSAGE_CHARS,
  type ViewQuestion,
  type ViewState,
  type ViewTurn,
} from "../src/protocol";
import { labels } from "../src/session";
import { fakeWindow, type FakeElement, type FakeWindow } from "./support/fake-dom";
import { readText } from "./support/repo";

const SCRIPT = readText("media/panel.js");

function page(): FakeWindow {
  const window = fakeWindow();
  vm.runInNewContext(SCRIPT, window.sandbox);
  window.receive({
    type: "labels",
    labels: labels(),
    maxChars: MAX_MESSAGE_CHARS,
    tooLong: PANEL.tooLong(MAX_MESSAGE_CHARS),
    maxImageBytes: 1000,
  });
  return window;
}

function draw(window: FakeWindow, turn: Record<string, unknown>): void {
  const state: ViewState = {
    conversationId: "c1",
    turns: [{ role: "user", text: "go" }, turn as unknown as ViewTurn],
    phase: "idle",
    since: undefined,
    models: ["cabinet-code"],
    model: "cabinet-code",
    history: [],
    notice: undefined,
    draft: undefined,
  };
  window.receive({ type: "state", state });
}

function show(question: ViewQuestion, status = "awaiting", note = ""): FakeWindow {
  const window = page();
  draw(window, {
    role: "assistant",
    model: "cabinet-code",
    blocks: [],
    pending: status === "awaiting",
    note: undefined,
    failure: undefined,
    steps: [
      {
        blocks: [],
        calls: [
          {
            icon: "tool",
            label: AGENT_PANEL.toolQuestion,
            target: question.question,
            status,
            note,
            group: "groupQuestion",
            question,
          },
        ],
      },
    ],
  });
  return window;
}

function one(window: FakeWindow, className: string): FakeElement {
  const found = window.app.byClass(className)[0];
  assert.ok(found !== undefined, className);
  return found;
}

const ASKED: ViewQuestion = {
  question: "Which store?",
  choices: [{ label: "Local storage", detail: "Kept in this browser." }, { label: "The server" }],
  ask: 7,
};

const answers = (window: FakeWindow): unknown[] =>
  window.posted.filter((message) => (message as { type?: string }).type === "questionAnswer");

describe("the card of a question", () => {
  it("shows the question and a numbered button per choice", () => {
    const window = show(ASKED);
    assert.equal(one(window, "question-text").textContent, "Which store?");
    const choices = window.app.byClass("question-choice");
    assert.equal(choices.length, 2);
    assert.equal(choices[0]?.textContent, "1Local storageKept in this browser.");
    assert.equal(choices[1]?.textContent, "2The server");
    assert.equal(one(window, "question-skip").textContent, QUESTION_PANEL.questionSkip);
    assert.equal(one(window, "question-keys").textContent, QUESTION_PANEL.questionKeys);
  });

  it("answers with a click, a figure, words or Skip, and never with Escape", () => {
    const window = show(ASKED);
    window.app.byClass("question-choice")[1]?.dispatch("click", { detail: 1 });
    const card = one(window, "question-call");
    card.dispatch("keydown", { key: "1", target: card });
    card.dispatch("keydown", { key: "3", target: card });
    card.dispatch("keydown", { key: "Escape", target: card, stopPropagation: () => undefined });
    const field = one(window, "question-field");
    field.value = "  ";
    one(window, "question-send").dispatch("click");
    field.value = "IndexedDB";
    card.dispatch("keydown", { key: "2", target: field });
    field.dispatch("keydown", { key: "Enter", shiftKey: false, isComposing: false });
    one(window, "question-skip").dispatch("click", { detail: 1 });
    assert.deepEqual(answers(window), [
      { type: "questionAnswer", ask: 7, choice: 1 },
      { type: "questionAnswer", ask: 7, choice: 0 },
      { type: "questionAnswer", ask: 7, text: "IndexedDB" },
      { type: "questionAnswer", ask: 7, skip: true },
    ]);
  });

  it("shows what was chosen once answered, and takes no more clicks", () => {
    const done: ViewQuestion = { question: ASKED.question, choices: ASKED.choices };
    const chosen = show({ ...done, chosen: 1 }, "done", "answered");
    const buttons = chosen.app.byClass("question-choice");
    assert.equal(buttons[1]?.className.includes("chosen"), true);
    assert.equal(buttons[0]?.disabled, true);
    buttons[0]?.dispatch("click", { detail: 1 });
    assert.deepEqual(answers(chosen), []);
    assert.equal(chosen.app.byClass("question-field").length, 0);
    const words = show({ ...done, text: "Both" }, "done", "answered");
    assert.equal(
      one(words, "question-answer").textContent,
      `${QUESTION_PANEL.questionYouAnswered}Both`,
    );
    const skipped = show({ ...done, skipped: true }, "done", "left to the agent");
    assert.equal(one(skipped, "question-answer").textContent, QUESTION_PANEL.questionSkipped);
  });
});

describe("a question answered in a folded answer (the night's step 0)", () => {
  const answeredCall = (question: ViewQuestion): Record<string, unknown> => ({
    icon: "tool",
    label: AGENT_PANEL.toolQuestion,
    target: question.question,
    status: "done",
    note: "answered",
    group: "groupQuestion",
    question,
  });
  const read = {
    icon: "read",
    label: "Read",
    target: "src/a.js",
    status: "done",
    note: "1 line",
    group: "groupRead",
  };
  const folded = (question: ViewQuestion): FakeWindow => {
    const window = page();
    draw(window, {
      role: "assistant",
      model: "cabinet-code",
      blocks: [],
      pending: false,
      note: undefined,
      failure: undefined,
      worked: "Worked 2 s, 3 steps",
      steps: [
        { blocks: [], calls: [read] },
        { blocks: [], calls: [] },
        { blocks: [], calls: [read] },
      ],
      answered: [answeredCall(question)],
    });
    return window;
  };
  const done: ViewQuestion = { question: "Which store?", choices: ASKED.choices };

  it("draws the card below the line that closes the answer, out of the fold", () => {
    const window = folded({ ...done, chosen: 1 });
    const card = one(window, "question-call");
    assert.equal(one(window, "work").byClass("question-call").length, 0);
    assert.equal(card.parent?.className, "answered-questions");
    assert.equal(one(window, "question-text").textContent, "Which store?");
    const buttons = window.app.byClass("question-choice");
    assert.equal(buttons[1]?.className.includes("chosen"), true);
    // The rest of the work stays folded behind its line.
    assert.equal(one(window, "work").byClass("tool-call").length > 0, true);
  });

  it("shows the words given, or that the user let the agent decide", () => {
    const words = folded({ ...done, text: "IndexedDB" });
    assert.equal(
      one(words, "question-answer").textContent,
      `${QUESTION_PANEL.questionYouAnswered}IndexedDB`,
    );
    const skipped = folded({ ...done, skipped: true });
    assert.equal(one(skipped, "question-answer").textContent, QUESTION_PANEL.questionSkipped);
    assert.equal(one(skipped, "work").byClass("question-call").length, 0);
  });
});

describe("the plan's buttons", () => {
  const plan = (more: Record<string, unknown>): FakeWindow => {
    const window = page();
    draw(window, {
      role: "assistant",
      model: "cabinet-code",
      blocks: [],
      pending: false,
      note: undefined,
      failure: undefined,
      planChoices: true,
      ...more,
    });
    return window;
  };
  const texts = (window: FakeWindow): string[] =>
    window.app
      .descendants()
      .filter((each) => each.tagName === "BUTTON")
      .map((each) => each.textContent);

  it("offers Open the plan only where the editor can show it", () => {
    assert.equal(texts(plan({})).includes(MODE_PANEL.planOpen), false);
    const window = plan({ planOpen: true });
    assert.equal(texts(window).includes(MODE_PANEL.planOpen), true);
    assert.equal(texts(window).includes(MODE_PANEL.planRevise), false);
    window.app
      .descendants()
      .find((each) => each.tagName === "BUTTON" && each.textContent === MODE_PANEL.planOpen)
      ?.dispatch("click", { detail: 1 });
    assert.ok(window.posted.some((message) => (message as { type?: string }).type === "openPlan"));
  });

  it("says what Start sends and offers a new plan once the document was opened", () => {
    const window = plan({ planOpen: true, planDocument: "Start sends 1 comment." });
    assert.equal(one(window, "plan-document-line").textContent, "Start sends 1 comment.");
    window.app
      .descendants()
      .find((each) => each.tagName === "BUTTON" && each.textContent === MODE_PANEL.planRevise)
      ?.dispatch("click", { detail: 1 });
    assert.ok(
      window.posted.some((message) => (message as { type?: string }).type === "revisePlan"),
    );
  });
});
