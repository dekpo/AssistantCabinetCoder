/**
 * Lot P7k: the card of a search in the page: the words in full, the site they go to, and the two
 * buttons, Search and Refuse, which send the card's own answer.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { describe, it } from "node:test";
import { COMMAND_PANEL, PANEL, SEARCH_PANEL } from "../src/messages";
import {
  MAX_MESSAGE_CHARS,
  type ViewCommand,
  type ViewState,
  type ViewTurn,
} from "../src/protocol";
import { labels } from "../src/session";
import { fakeWindow, type FakeWindow } from "./support/fake-dom";
import { readText } from "./support/repo";

const SCRIPT = readText("media/panel.js");
const WORDS = `quill router TypeError ${"x".repeat(180)}`;

function start(): FakeWindow {
  const page = fakeWindow();
  vm.runInNewContext(SCRIPT, page.sandbox);
  page.receive({
    type: "labels",
    labels: labels(),
    maxChars: MAX_MESSAGE_CHARS,
    tooLong: PANEL.tooLong(MAX_MESSAGE_CHARS),
    maxImageBytes: 1000,
  });
  return page;
}

function show(page: FakeWindow, command: ViewCommand): void {
  const turn = {
    role: "assistant",
    model: "coder-medium",
    blocks: [],
    pending: true,
    note: undefined,
    failure: undefined,
    steps: [
      {
        blocks: [],
        calls: [
          {
            icon: "search",
            label: "Web search",
            target: WORDS,
            status: "awaiting",
            note: undefined,
            group: "groupWebSearch",
            command,
          },
        ],
      },
    ],
  } as unknown as ViewTurn;
  const state: ViewState = {
    conversationId: "c1",
    turns: [{ role: "user", text: "go" }, turn],
    phase: "approval",
    since: undefined,
    models: ["coder-medium"],
    model: "coder-medium",
    history: [],
    notice: undefined,
    draft: undefined,
  };
  page.receive({ type: "state", state });
}

describe("the card of a search", () => {
  const where = SEARCH_PANEL.cardWhere("npm", "registry.npmjs.org");
  const card: ViewCommand = {
    text: WORDS,
    state: "asking",
    ask: 9,
    folder: "",
    reasons: [where, SEARCH_PANEL.cardWhat, SEARCH_PANEL.cardNotWritten],
    about: true,
    search: true,
  };

  it("shows the words in full, where they go, and Search and Refuse", () => {
    const page = start();
    show(page, card);
    assert.deepEqual(
      page.app.byClass("command-text").map((each) => each.textContent),
      [WORDS],
    );
    assert.equal(page.app.byClass("command-folder").length, 0);
    const buttons = page.app.byClass("command-button").map((each) => each.textContent);
    assert.deepEqual(buttons, [COMMAND_PANEL.commandSearch, COMMAND_PANEL.commandRefuseSearch]);
    const sentences = page.app.byClass("command-reasons")[0]?.textContent ?? "";
    assert.ok(sentences.includes(where));
    assert.ok(sentences.includes(SEARCH_PANEL.cardNotWritten));
  });

  it("sends the card's answer with its number", () => {
    const page = start();
    show(page, card);
    const [search, refuse] = page.app.byClass("command-button");
    search?.dispatch("click", { detail: 1 });
    refuse?.dispatch("click", { detail: 1 });
    assert.deepEqual(page.posted.slice(-2), [
      { type: "commandRun", ask: 9 },
      { type: "commandReject", ask: 9 },
    ]);
  });
});
