/**
 * Lot P7e (D-087): the line under an answer whose edits all failed, the line of the addresses
 * nobody opened (Lot P7a) in the page, and the search in the titles of the history.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as vm from "node:vm";
import type { AssistantTurn, ToolStep } from "../src/conversation";
import { PANEL, describeFailedEdits } from "../src/messages";
import { MAX_MESSAGE_CHARS, type ViewState, type ViewTurn } from "../src/protocol";
import { labels, viewTurn } from "../src/session";
import { fakeWindow, type FakeElement, type FakeWindow } from "./support/fake-dom";
import { readText } from "./support/repo";

const edit = (status: ToolStep["status"]): ToolStep =>
  ({
    id: "1",
    name: "propose_edit",
    arguments: JSON.stringify({ path: "a.ts", old_text: "a", new_text: "b" }),
    status,
  }) as ToolStep;

function answer(calls: ToolStep[], state: AssistantTurn["state"] = "complete"): AssistantTurn {
  return {
    role: "assistant",
    model: "cabinet-chat",
    text: "I changed the file.",
    state,
    at: 1,
    steps: [{ text: "", calls }],
  };
}

function failedOf(turn: AssistantTurn): string | undefined {
  const view = viewTurn(turn);
  assert.ok(view.role === "assistant");
  return view.failedEdits;
}

describe("an answer whose edits all failed", () => {
  it("says that no edit was applied, whatever the model wrote", () => {
    assert.equal(failedOf(answer([edit("failed")])), describeFailedEdits(1));
    assert.equal(
      failedOf(answer([edit("failed"), edit("failed")])),
      "No edit was applied: all 2 failed.",
    );
  });

  it("says nothing when one was applied or refused, when there is none, or while it comes", () => {
    assert.equal(failedOf(answer([edit("failed"), edit("accepted")])), undefined);
    assert.equal(failedOf(answer([edit("failed"), edit("rejected")])), undefined);
    assert.equal(failedOf(answer([])), undefined);
    assert.equal(failedOf(answer([edit("failed")], "pending")), undefined);
  });
});

function start(overrides: Partial<ViewState>): FakeWindow {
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
    ...overrides,
  };
  page.receive({ type: "state", state });
  return page;
}

describe("the panel's lines under an answer", () => {
  it("are drawn as text once the answer ended", () => {
    const view: ViewTurn = {
      ...(viewTurn(answer([edit("failed")])) as Extract<ViewTurn, { role: "assistant" }>),
      unopened: "Not opened: <b>x</b>.",
    };
    const page = start({ turns: [{ role: "user", text: "q" }, view] });
    assert.equal(page.app.byClass("failed-edits")[0]?.textContent, describeFailedEdits(1));
    assert.equal(page.app.byClass("unopened")[0]?.textContent, "Not opened: <b>x</b>.");
  });
});

describe("the search in the history", () => {
  const E_ACUTE = String.fromCharCode(0xe9);
  const history = [
    `R${E_ACUTE}parer le paiement`,
    "Fix the tests",
    ...Array.from({ length: 7 }, (_, index) => `Other ${index}`),
  ].map((title, index) => ({ id: `mi9xk2ab-0123abc${index}`, title, updatedAt: index }));
  const open = (page: FakeWindow): void =>
    void page.app.byClass("history-toggle")[0]?.dispatch("click");
  const visible = (page: FakeWindow): string[] =>
    page.app
      .byClass("entry")
      .filter((row) => !row.hidden)
      .map((row) => row.byClass("entry-title")[0]?.textContent ?? "");
  const search = (page: FakeWindow, text: string): FakeElement => {
    const box = page.app.byClass("history-search")[0];
    assert.ok(box !== undefined);
    box.value = text;
    box.dispatch("input");
    return box;
  };

  it("is there only for a list long enough to need it", () => {
    const short = start({ history: history.slice(0, 3) });
    open(short);
    assert.equal(short.app.byClass("history-search").length, 0);
    const long = start({ history });
    open(long);
    assert.equal(visible(long).length, history.length);
    assert.equal(
      long.app.byClass("history-search")[0]?.getAttribute("aria-label"),
      PANEL.historySearch,
    );
  });

  it("keeps the titles that hold every word, without regard to capitals or accents", () => {
    const page = start({ history });
    open(page);
    search(page, "PAIEMENT reparer");
    assert.deepEqual(visible(page), [history[0]?.title]);
    search(page, "nothing like this");
    assert.deepEqual(visible(page), []);
    assert.ok(page.app.byClass("history")[0]?.textContent.includes(PANEL.historyNone));
    search(page, "");
    assert.equal(visible(page).length, history.length);
  });

  it("keeps its words through a redraw, and forgets them once the history is closed", () => {
    const page = start({ history });
    open(page);
    search(page, "tests");
    page.receive({ type: "state", state: { ...baseState(), history } });
    assert.deepEqual(visible(page), ["Fix the tests"]);
    open(page);
    open(page);
    assert.equal(visible(page).length, history.length);
  });
});

function baseState(): ViewState {
  return {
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
}
