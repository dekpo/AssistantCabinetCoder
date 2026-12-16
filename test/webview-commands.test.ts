/**
 * The card of a command, the user's list, the line of the last command and the copy of an answer
 * (Lot P5b, D-073), run in the fake document: the card shows the very text that runs, as text; a
 * click names the card and nothing else; nothing looks like a success but the code 0.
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

type Assistant = Extract<ViewTurn, { role: "assistant" }>;

function answer(
  command: ViewCommand,
  status: "awaiting" | "running" | "done" | "failed" | "rejected" | "stopped",
  more: Partial<Assistant> = {},
): ViewTurn {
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
            target: "shortened",
            status,
            note: undefined,
            group: "groupCommand",
            command,
          },
        ],
      },
    ],
    ...more,
  } as ViewTurn;
}

function show(page: FakeWindow, turn: ViewTurn, overrides: Partial<ViewState> = {}): void {
  page.receive({
    type: "state",
    state: state({
      turns: [{ role: "user", text: "go" }, turn],
      phase: turn.role === "assistant" && turn.pending ? "approval" : "idle",
      ...overrides,
    }),
  });
}

function one(page: FakeWindow, className: string): FakeElement {
  const found = page.app.byClass(className)[0];
  assert.ok(found !== undefined, className);
  return found;
}

const buttons = (page: FakeWindow): string[] =>
  page.app.byClass("command-button").map((button) => button.textContent);
const clicks = (page: FakeWindow): unknown[] =>
  page.posted.filter((message) => (message as { type: string }).type !== "ready");

const ASKING: ViewCommand = {
  text: "npm test  -- --grep 'a b'\nls",
  state: "asking",
  ask: 7,
  folder: "/work/project",
  reasons: ["It is not on your list."],
  list: "offered",
};

describe("the card of a command that asks", () => {
  it("shows the whole text as it runs, its folder and its reasons, as plain text", () => {
    const page = start();
    const odd = `<b>n</b>${String.fromCharCode(0x440)}m ${"x".repeat(1900)}`;
    show(page, answer({ ...ASKING, text: odd, odd: ["U+0440"] }, "awaiting"));
    assert.equal(one(page, "command-text").textContent, odd, "not the shortened target");
    assert.equal(one(page, "command-text").children.length, 1, "one text, no markup");
    assert.ok(one(page, "command-folder").textContent.includes("/work/project"));
    assert.ok(one(page, "command-reasons").textContent.includes("It is not on your list."));
    assert.ok(one(page, "command-odd").textContent.includes("U+0440"));
    assert.equal(page.app.byClass("decision").length, 0, "not the buttons of a change");
    const css = readText("media/panel.css");
    assert.match(css, /\.command-text \{\n {2}unicode-bidi: bidi-override;/);
    assert.match(css, /white-space: pre-wrap;\n {2}overflow-wrap: anywhere;\n {2}direction: ltr;/);
  });

  it("sends the card's number alone, once, and is never given the focus", () => {
    const page = start();
    show(page, answer(ASKING, "awaiting"));
    assert.deepEqual(buttons(page), [
      COMMAND_PANEL.commandRun,
      COMMAND_PANEL.commandReject,
      COMMAND_PANEL.commandList,
    ]);
    assert.ok(page.app.textContent.includes(COMMAND_PANEL.commandListLine));
    const all = page.app.byClass("command-button");
    assert.ok(all.every((button) => !button.focused));
    all[0]?.dispatch("click", { detail: 1 });
    all[0]?.dispatch("click", { detail: 2 });
    all[1]?.dispatch("click", { detail: 1 });
    all[2]?.dispatch("click", { detail: 1 });
    assert.deepEqual(JSON.parse(JSON.stringify(clicks(page))), [
      { type: "commandRun", ask: 7 },
      { type: "commandReject", ask: 7 },
      { type: "commandList", ask: 7 },
    ]);
    for (const message of clicks(page)) {
      assert.ok(parseWebviewMessage(message) !== undefined);
    }
  });

  it("offers the list only when the extension does, and says when it is on it", () => {
    const page = start();
    const plain = { ...ASKING };
    delete plain.list;
    show(page, answer(plain, "awaiting"));
    assert.equal(buttons(page).length, 2);
    show(page, answer({ ...ASKING, list: "listed" }, "awaiting"));
    assert.equal(buttons(page).length, 2);
    assert.ok(page.app.textContent.includes(COMMAND_PANEL.commandListed));
  });

  it("stays in sight with the steps folded away", () => {
    const page = start();
    for (const command of [ASKING, { ...ASKING, state: "running" as const, since: 1 }]) {
      show(page, answer(command, "running"), { progress: "off" });
      assert.equal((one(page, "work") as FakeElement & { open?: boolean }).open, true);
    }
  });
});

describe("the card of a command that runs", () => {
  const RUNNING: ViewCommand = { ...ASKING, state: "running", since: Date.now() - 5000 };

  it("shows the output in place, and Stop", () => {
    const page = start();
    show(page, answer(RUNNING, "running"), { phase: "tool" });
    const card = one(page, "command-call");
    assert.equal(one(page, "command-output").textContent, COMMAND_PANEL.commandNoOutput);
    assert.match(one(page, "command-clock").textContent, /^\d+ s/);
    page.receive({ type: "commandOutput", ask: 7, output: "line 1" });
    assert.equal(one(page, "command-call"), card, "the card is the same element");
    assert.equal(one(page, "command-output").textContent, "line 1");
    page.receive({ type: "commandOutput", ask: 6, output: "another card's" });
    assert.equal(one(page, "command-output").textContent, "line 1");
    assert.deepEqual(buttons(page), [COMMAND_PANEL.commandStop]);
    page.app.byClass("command-button")[0]?.dispatch("click", { detail: 1 });
    assert.deepEqual(JSON.parse(JSON.stringify(clicks(page))), [{ type: "commandStop", ask: 7 }]);
  });

  it("asks to wait or stop when it is long, and says when it waits its turn or stops", () => {
    const page = start();
    show(page, answer({ ...RUNNING, state: "long" }, "awaiting"));
    assert.deepEqual(buttons(page), [COMMAND_PANEL.commandWaitMore, COMMAND_PANEL.commandStop]);
    assert.ok(page.app.textContent.includes(COMMAND_PANEL.commandLong));
    show(page, answer({ ...RUNNING, state: "turn" }, "running"));
    assert.deepEqual(buttons(page), []);
    assert.ok(page.app.textContent.includes(COMMAND_PANEL.commandTurn));
    show(page, answer({ ...RUNNING, state: "stopping" }, "running"));
    assert.deepEqual(buttons(page), []);
    assert.ok(page.app.textContent.includes(COMMAND_PANEL.commandStopping));
  });

  it("keeps the newest lines in view, also after a redraw", () => {
    const page = start();
    show(page, answer({ ...RUNNING, output: "line 1" }, "running"));
    assert.equal(one(page, "command-output").scrollTop, one(page, "command-output").scrollHeight);
    show(page, answer({ ...RUNNING, state: "long", output: "line 1" }, "awaiting"));
    assert.equal(one(page, "command-output").scrollTop, one(page, "command-output").scrollHeight);
  });

  it("leaves another conversation's output out once it ended", () => {
    const page = start();
    show(page, answer(RUNNING, "running"));
    show(page, answer({ text: "npm test", state: "ended", output: "end", end: "passed" }, "done"));
    page.receive({ type: "commandOutput", ask: 7, output: "late" });
    assert.equal(one(page, "command-output").textContent, "end");
    assert.deepEqual(buttons(page), []);
  });
});

describe("a command that ended", () => {
  it("wears its end, and only the code 0 the colour of a success", () => {
    const page = start();
    const css = readText("media/panel.css");
    for (const end of ["passed", "failed", "unknown", "stopped", "still_running"] as const) {
      show(page, answer({ text: "npm test", state: "ended", end }, "done"));
      assert.match(one(page, "command-call").className, new RegExp(` end-${end}$`));
    }
    const green = [...css.matchAll(/\.command-call\.end-(\w+) \.tool-note/g)].map((m) => m[1]);
    assert.deepEqual(green, ["passed"]);
    assert.match(css, /\.threaded \.command-call\.end-unknown::before/);
    // Never started (rejected, refused): no end at all.
    show(page, answer({ text: "npm test", state: "ended" }, "rejected"));
    assert.equal(one(page, "command-call").className.includes("end-"), false);
  });

  it("never joins a group of calls alike, so its end stays in sight", () => {
    const page = start();
    const turn = answer({ text: "npm test", state: "ended", end: "failed" }, "failed") as Assistant;
    const round = turn.steps?.[0];
    assert.ok(round !== undefined);
    turn.steps = [round, round, round, round, round];
    show(page, turn);
    assert.equal(page.app.byClass("tool-group").length, 0);
    assert.equal(page.app.byClass("command-call").length, 5);
  });

  it("is told by the panel under the answer, outside its folded steps", () => {
    const page = start();
    const line = "Last command: npm test (exit code 1)";
    const blocks: Assistant["blocks"] = [
      { kind: "paragraph", inlines: [{ kind: "text", text: "All pass!" }] },
    ];
    const ended: ViewCommand = { text: "npm test", state: "ended", end: "failed" };
    show(page, answer(ended, "failed", { worked: "Worked", blocks, lastCommand: { line } }));
    const said = one(page, "last-command");
    assert.equal(said.textContent, line);
    assert.equal(said.className, "last-command");
    assert.equal(one(page, "work").byClass("last-command").length, 0);
    assert.equal(one(page, "answer").byClass("last-command").length, 0);
    const passed = { line, passed: true as const };
    show(page, answer(ended, "failed", { blocks, lastCommand: passed }));
    assert.equal(one(page, "last-command").className, "last-command passed");
  });
});

describe("the edits the user refused (Lot P6d)", () => {
  it("are said under the answer, above the last command, outside the folded work, not as an error", () => {
    const page = start();
    const ended: ViewCommand = { text: "npm test", state: "ended", end: "passed" };
    const refusedEdits = "1 edit rejected";
    const lastCommand = { line: "Last command: npm test (exit code 0)", passed: true as const };
    const turn = answer(ended, "done", { worked: "Worked", refusedEdits, lastCommand });
    show(page, turn);
    const said = one(page, "refused-edits");
    assert.equal(said.textContent, refusedEdits);
    assert.equal(said.className, "refused-edits");
    assert.equal(one(page, "work").byClass("refused-edits").length, 0);
    const text = one(page, "assistant").textContent;
    assert.ok(text.indexOf(refusedEdits) < text.indexOf(lastCommand.line));
  });
});

describe("the user's list", () => {
  it("has one folded line that names its commands and empties it", () => {
    const page = start();
    const turn: ViewTurn = { role: "user", text: "go" };
    show(page, turn);
    assert.equal(one(page, "command-list-view").hidden, true);
    show(page, turn, { commandList: ["npm test"] });
    assert.ok(one(page, "command-list-view").textContent.includes(COMMAND_PANEL.listOne));
    show(page, turn, { commandList: ["npm test", "node <b>.js"] });
    const view = one(page, "command-list-view");
    assert.equal(view.hidden, false);
    assert.ok(view.textContent.includes(COMMAND_PANEL.listMany.replace("{n}", "2")));
    assert.deepEqual(
      view.byClass("command-text").map((text) => text.textContent),
      ["npm test", "node <b>.js"],
    );
    view.byClass("empty")[0]?.dispatch("click");
    assert.deepEqual(JSON.parse(JSON.stringify(clicks(page))), [{ type: "emptyCommandList" }]);
  });

  it("gives its place to the reason when this window runs no command", () => {
    const page = start();
    show(page, { role: "user", text: "go" }, { commandsNote: COMMAND_PANEL.noTerminal });
    assert.equal(one(page, "commands-note").textContent, COMMAND_PANEL.noTerminal);
    assert.equal(one(page, "commands-note").hidden, false);
  });

  it("keeps the room of the conversation: both are bounded and never shrink it away", () => {
    const css = readText("media/panel.css");
    const at = css.indexOf("\n.command-list-view {");
    assert.match(css.slice(at, css.indexOf("}", at)), /flex: none;\n {2}max-height: 25vh;/);
  });
});

describe("the copy of a whole answer", () => {
  const blocks: Assistant["blocks"] = [
    { kind: "paragraph", inlines: [{ kind: "text", text: "Done" }] },
  ];
  const ended: ViewCommand = { text: "ls", state: "ended", end: "passed" };

  it("sends the turn's index alone, and shows that it copied", () => {
    const page = start();
    show(page, answer(ended, "done", { blocks }));
    const button = one(page, "copy-answer");
    assert.equal(button.getAttribute("aria-label"), COMMAND_PANEL.copyAnswer);
    button.dispatch("click");
    assert.deepEqual(JSON.parse(JSON.stringify(clicks(page))), [{ type: "copyAnswer", turn: 1 }]);
    assert.equal(button.iconName, "accept");
    assert.equal(one(page, "answer").byClass("copy-answer").length, 0);
  });

  it("is not there for an answer that runs or has no text", () => {
    const page = start();
    show(page, answer(ended, "done", { blocks, pending: true }));
    assert.equal(page.app.byClass("copy-answer").length, 0);
    show(page, answer(ended, "done"));
    assert.equal(page.app.byClass("copy-answer").length, 0);
  });
});

describe("the menu of a message", () => {
  it("says that a command ran after it", () => {
    const page = start();
    const menu = { code: true as const, commands: true as const };
    show(
      page,
      { role: "assistant", model: "m", blocks: [], pending: false } as unknown as ViewTurn,
      {
        turns: [{ role: "user", text: "go", menu } as ViewTurn],
      },
    );
    one(page, "message-actions").dispatch("click");
    assert.equal(one(page, "message-menu-note").textContent, COMMAND_PANEL.commandsAfter);
    assert.equal(page.app.byClass("message-menu-item").length, 6);
  });
});
