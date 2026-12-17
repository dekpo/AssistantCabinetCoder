/**
 * Lot P7g (D-091): the commands in the background and `@terminal` in the page, run in the fake
 * document: the button on the card only when the extension offers it, the line above the message
 * box with Show and Stop that name a number and nothing else, the ends under the answer, and the
 * mark of a terminal.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { describe, it } from "node:test";
import { COMMAND_PANEL, PANEL } from "../src/messages";
import {
  MAX_MESSAGE_CHARS,
  parseWebviewMessage,
  type ViewCommand,
  type ViewState,
  type ViewTurn,
} from "../src/protocol";
import { labels } from "../src/session";
import { fakeWindow, type FakeElement, type FakeWindow } from "./support/fake-dom";
import { readText } from "./support/repo";

const SCRIPT = readText("media/panel.js");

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

function state(overrides: Partial<ViewState> = {}): ViewState {
  return {
    conversationId: "c1",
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
}

function answer(command: ViewCommand, more: Record<string, unknown> = {}): ViewTurn {
  return {
    role: "assistant",
    model: "cabinet-code",
    blocks: [],
    pending: command.state !== "ended",
    note: undefined,
    failure: undefined,
    steps: [
      {
        blocks: [],
        calls: [
          {
            icon: "tool",
            label: "Command",
            target: "npm run dev",
            status: command.state === "ended" ? "done" : "running",
            note: undefined,
            group: "groupCommand",
            command,
          },
        ],
      },
    ],
    ...more,
  } as unknown as ViewTurn;
}

function show(page: FakeWindow, turn: ViewTurn, overrides: Partial<ViewState> = {}): void {
  page.receive({
    type: "state",
    state: state({
      turns: [{ role: "user", text: "go" }, turn],
      phase: turn.role === "assistant" && turn.pending ? "tool" : "idle",
      ...overrides,
    }),
  });
}

const clicks = (page: FakeWindow): unknown[] =>
  page.posted.filter((message) => (message as { type: string }).type !== "ready");

const RUNNING: ViewCommand = { text: "npm run dev", state: "running", ask: 4, since: 1 };

function buttonsOf(page: FakeWindow): FakeElement[] {
  return page.app.byClass("command-button");
}

describe("the card's way to the background", () => {
  it("shows Run in background only when the extension offers it, and names the card", () => {
    const page = start();
    show(page, answer(RUNNING));
    assert.equal(
      buttonsOf(page).some((button) => button.textContent === COMMAND_PANEL.commandBackground),
      false,
    );
    show(page, answer({ ...RUNNING, background: "offered" }));
    const button = buttonsOf(page).find(
      (each) => each.textContent === COMMAND_PANEL.commandBackground,
    );
    assert.ok(button !== undefined);
    button.dispatch("click", { detail: 1 });
    button.dispatch("click", { detail: 2 });
    assert.deepEqual(JSON.parse(JSON.stringify(clicks(page))), [
      { type: "commandBackground", ask: 4 },
    ]);
    assert.ok(parseWebviewMessage(clicks(page)[0]) !== undefined);
  });

  it("is the third choice after two minutes", () => {
    const page = start();
    show(page, answer({ ...RUNNING, state: "long", background: "offered" }));
    assert.deepEqual(
      buttonsOf(page).map((button) => button.textContent),
      [COMMAND_PANEL.commandWaitMore, COMMAND_PANEL.commandStop, COMMAND_PANEL.commandBackground],
    );
  });

  it("says before the click that the model asked for the background", () => {
    const page = start();
    show(page, answer({ text: "npm run dev", state: "asking", ask: 2, background: "asked" }));
    assert.ok(page.app.textContent.includes(COMMAND_PANEL.commandAsksBackground));
  });
});

describe("the line of the background", () => {
  it("names each command with Show and Stop, which send its number alone", () => {
    const page = start();
    const text = "<img src=x onerror=alert(1)> npm run dev";
    show(page, answer({ text: "x", state: "ended", end: "background" }), {
      background: [
        { number: 1, text, since: Date.now() - 65_000 },
        { number: 2, text: "npm run watch", since: Date.now(), other: true },
      ],
    });
    const rows = page.app.byClass("background-row");
    assert.equal(rows.length, 2);
    assert.equal(page.app.byClass("background-text")[0]?.textContent, text);
    assert.equal(page.app.byClass("background-text")[0]?.children.length, 1, "text, no markup");
    assert.ok(rows[1]?.textContent.includes(COMMAND_PANEL.backgroundOther));
    assert.ok((page.app.byClass("background-clock")[0]?.textContent ?? "") !== "");
    page.app.byClass("background-show")[1]?.dispatch("click", { detail: 1 });
    page.app.byClass("background-stop")[0]?.dispatch("click", { detail: 1 });
    page.app.byClass("background-stop")[0]?.dispatch("click", { detail: 2 });
    assert.deepEqual(JSON.parse(JSON.stringify(clicks(page))), [
      { type: "backgroundShow", number: 2 },
      { type: "backgroundStop", number: 1 },
    ]);
    for (const message of clicks(page)) {
      assert.ok(parseWebviewMessage(message) !== undefined);
    }
  });

  it("is hidden when nothing runs in the background", () => {
    const page = start();
    show(page, answer({ text: "x", state: "ended", end: "passed" }));
    const line = page.app.byClass("background-line")[0];
    assert.equal(line?.hidden, true);
  });

  it("writes the ends under the answer, as text", () => {
    const page = start();
    const sentence = "Background command 1 (npm run dev): exit code 1";
    show(
      page,
      answer({ text: "x", state: "ended", end: "background" }, { backgroundEnds: [sentence] }),
    );
    assert.equal(page.app.byClass("background-end")[0]?.textContent, sentence);
    const card = page.app.byClass("command-call")[0];
    assert.ok(card?.className.includes("end-background"));
    assert.equal(card?.className.includes("end-passed"), false);
  });
});

describe("found in the human test (17 December 2026)", () => {
  it("gives the rows of the model list the editor's drop-down colours, never the see-through one", () => {
    const css = readText("media/panel.css");
    assert.match(
      css,
      /\.model option,\n\.model optgroup \{\n {2}color: var\(--vscode-dropdown-foreground, var\(--vscode-foreground\)\);\n {2}background: var\(--vscode-dropdown-background, var\(--vscode-editor-background\)\);/,
    );
  });
});

describe("the mark of a terminal", () => {
  it("says which terminal and how many lines go", () => {
    const page = start();
    page.receive({
      type: "state",
      state: state({
        mentions: [
          {
            label: "terminal:2",
            kind: "terminal",
            state: "whole",
            text: "Terminal 2 (zsh): 3 lines of output",
          },
        ],
      }),
    });
    const mark = page.app.byClass("mention-mark")[0];
    assert.ok(mark?.className.includes("kind-terminal"));
    assert.ok(mark?.textContent.includes("Terminal 2 (zsh): 3 lines of output"));
  });
});
