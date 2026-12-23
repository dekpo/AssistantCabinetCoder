/**
 * Lot P7d: the card of a web page in the page: the whole address, what it does, and the two buttons
 * that ask for the site, which send the card's own answer.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { describe, it } from "node:test";
import { COMMAND_PANEL, PANEL, WEB_PANEL } from "../src/messages";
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
const ADDRESS = `https://docs.python.org/3/library/pathlib.html?${"q".repeat(300)}`;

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
            icon: "read",
            label: "Web page",
            target: ADDRESS,
            status: "awaiting",
            note: undefined,
            group: "groupWebPage",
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

describe("the card of a web page", () => {
  const card: ViewCommand = {
    text: ADDRESS,
    state: "asking",
    ask: 7,
    folder: "",
    reasons: [WEB_PANEL.cardWhat, WEB_PANEL.cardSite],
    about: true,
    site: true,
  };

  it("shows the whole address, what it does, and Allow this site and Refuse", () => {
    const page = start();
    show(page, card);
    assert.deepEqual(
      page.app.byClass("command-text").map((each) => each.textContent),
      [ADDRESS],
    );
    assert.equal(page.app.byClass("command-folder").length, 0);
    const buttons = page.app.byClass("command-button").map((each) => each.textContent);
    assert.deepEqual(buttons, [COMMAND_PANEL.commandAllowSite, COMMAND_PANEL.commandRefuseSite]);
    const sentences = page.app.byClass("command-reasons")[0]?.textContent ?? "";
    assert.ok(sentences.includes(WEB_PANEL.cardSite));
  });

  it("sends the card's answer with its number", () => {
    const page = start();
    show(page, card);
    const [allow, refuse] = page.app.byClass("command-button");
    allow?.dispatch("click", { detail: 1 });
    refuse?.dispatch("click", { detail: 1 });
    assert.deepEqual(page.posted.slice(-2), [
      { type: "commandRun", ask: 7 },
      { type: "commandReject", ask: 7 },
    ]);
  });

  it("keeps Run and Reject for a command", () => {
    const page = start();
    show(page, { text: "npm test", state: "asking", ask: 8, folder: "/project", reasons: [] });
    const buttons = page.app.byClass("command-button").map((each) => each.textContent);
    assert.deepEqual(buttons.slice(0, 2), [COMMAND_PANEL.commandRun, COMMAND_PANEL.commandReject]);
  });
});
