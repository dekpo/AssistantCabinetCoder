/**
 * Lot P4b (D-123): the three small faults the earlier human tests left open, corrected for the
 * release: the `@` menu's title when it lists terminals (P7g), "1 error, 0 others" (P4c), and the
 * plan's choices under an answer that is not a plan (P2t).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as vm from "node:vm";
import { MENTION_PANEL, PANEL, TOOL_NOTES } from "../src/messages";
import { PLAN_MIN_CHARS, looksLikePlan } from "../src/plans";
import { MAX_MESSAGE_CHARS, type ViewMenuItem, type ViewState } from "../src/protocol";
import { labels } from "../src/session";
import { fakeWindow, type FakeElement, type FakeWindow } from "./support/fake-dom";
import { readText } from "./support/repo";

function start(): FakeWindow {
  const page = fakeWindow();
  vm.runInNewContext(readText("media/panel.js"), page.sandbox);
  page.receive({
    type: "labels",
    labels: labels(),
    maxChars: MAX_MESSAGE_CHARS,
    tooLong: PANEL.tooLong(MAX_MESSAGE_CHARS),
  });
  const state: ViewState = {
    conversationId: undefined,
    turns: [],
    phase: "idle",
    since: undefined,
    models: ["cabinet-code"],
    model: "cabinet-code",
    history: [],
    notice: undefined,
    draft: undefined,
  };
  page.receive({ type: "state", state });
  return page;
}

function one(page: FakeWindow, className: string): FakeElement {
  const found = page.app.byClass(className)[0];
  assert.ok(found !== undefined, className);
  return found;
}

async function mentionQuery(page: FakeWindow): Promise<{ id: number; query: string }> {
  const started = Date.now();
  for (;;) {
    const last = [...page.posted]
      .reverse()
      .find((message) => (message as { type?: string }).type === "mentionQuery");
    if (last !== undefined) {
      return last as { id: number; query: string };
    }
    if (Date.now() - started > 2000) {
      throw new Error("no query posted");
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

describe("the @ menu's title (P7g's human test)", () => {
  async function titleWith(items: ViewMenuItem[]): Promise<string> {
    const page = start();
    const input = one(page, "input");
    input.value = "see @te";
    input.setSelectionRange(7, 7);
    input.dispatch("input");
    const asked = await mentionQuery(page);
    page.receive({ type: "mentionResults", id: asked.id, items, complete: true });
    return one(page, "mention-menu-title").textContent;
  }

  it("names the terminals when the menu lists one", async () => {
    const title = await titleWith([
      { kind: "file", name: "test.ts", dir: "src", insert: "@src/test.ts " },
      { kind: "terminal", name: "Terminal 1", dir: "npm test", insert: "@terminal:1 " },
    ]);
    assert.equal(title, MENTION_PANEL.menuTitleTerminals);
    assert.equal(title, "Files, folders and terminals");
  });

  it("stays Files and folders without a terminal", async () => {
    const title = await titleWith([
      { kind: "file", name: "test.ts", dir: "src", insert: "@src/test.ts " },
    ]);
    assert.equal(title, "Files and folders");
  });
});

describe("the count of the editor's problems (P4c's human test)", () => {
  it("leaves out a count of none", () => {
    assert.equal(TOOL_NOTES.problems(1, 1, 1), "1 error in 1 open file");
    assert.equal(TOOL_NOTES.problems(3, 3, 2), "3 errors in 2 open files");
    assert.equal(TOOL_NOTES.problems(0, 1, 1), "1 problem, no error, in 1 open file");
    assert.equal(TOOL_NOTES.problems(0, 4, 2), "4 problems, no error, in 2 open files");
    assert.equal(TOOL_NOTES.problems(1, 2, 1), "1 error, 1 other in 1 open file");
  });
});

describe("the plan's choices (P2t's human test)", () => {
  it("follow an answer that looks like a plan", () => {
    for (const text of [
      "1. Swap the operands.",
      "1) Read the file\n2) Change it",
      "- Read the cart\n- Add the store",
      "# Plan\nRead, then change.",
      "Here is my plan: read the file first.",
      "x".repeat(PLAN_MIN_CHARS),
    ]) {
      assert.equal(looksLikePlan(text), true, text);
    }
  });

  it("do not follow a greeting or a short reply", () => {
    for (const text of [
      "Hello! How can I help you today?",
      "The function returns the sum of a and b.",
      "Yes.",
      "",
    ]) {
      assert.equal(looksLikePlan(text), false, text);
    }
  });
});
