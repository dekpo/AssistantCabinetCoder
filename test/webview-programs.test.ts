/**
 * Lot P7j (D-115): the card of a call to another program's tool in the page: the arguments in
 * full, what it does, and Run, Reject and Allow this tool for this conversation, which send the
 * card's own answer.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { describe, it } from "node:test";
import { COMMAND_PANEL, PANEL, PROGRAM_PANEL } from "../src/messages";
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
const ARGUMENTS = JSON.stringify({ text: "a".repeat(3000), count: 2 }, undefined, 2);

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
            icon: "tool",
            label: PROGRAM_PANEL.toolLabel,
            target: "notes: echo_text",
            status: "awaiting",
            note: undefined,
            group: "groupOther",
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

describe("the card of another program's tool", () => {
  const card: ViewCommand = {
    text: ARGUMENTS,
    state: "asking",
    ask: 9,
    folder: "",
    reasons: [PROGRAM_PANEL.cardWhat("notes", "echo_text"), PROGRAM_PANEL.cardRights],
    about: true,
    program: true,
  };

  it("shows the arguments in full, what it does, and Run, Reject and Allow", () => {
    const page = start();
    show(page, card);
    assert.deepEqual(
      page.app.byClass("command-text").map((each) => each.textContent),
      [ARGUMENTS],
    );
    const buttons = page.app.byClass("command-button").map((each) => each.textContent);
    assert.deepEqual(buttons, [
      COMMAND_PANEL.commandRun,
      COMMAND_PANEL.commandReject,
      COMMAND_PANEL.commandAllowTool,
    ]);
    const sentences = page.app.byClass("command-reasons")[0]?.textContent ?? "";
    assert.ok(sentences.includes(PROGRAM_PANEL.cardRights));
  });

  it("sends the card's answer with its number", () => {
    const page = start();
    show(page, card);
    const [run, reject, allow] = page.app.byClass("command-button");
    run?.dispatch("click", { detail: 1 });
    reject?.dispatch("click", { detail: 1 });
    allow?.dispatch("click", { detail: 1 });
    assert.deepEqual(page.posted.slice(-3), [
      { type: "commandRun", ask: 9 },
      { type: "commandReject", ask: 9 },
      { type: "commandList", ask: 9 },
    ]);
  });

  it("offers no Allow on a command's card", () => {
    const page = start();
    show(page, { text: "npm test", state: "asking", ask: 8, folder: "/project", reasons: [] });
    const buttons = page.app.byClass("command-button").map((each) => each.textContent);
    assert.equal(buttons.includes(COMMAND_PANEL.commandAllowTool), false);
  });
});
