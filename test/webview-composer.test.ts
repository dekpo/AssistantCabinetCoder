/**
 * Lot P4d (D-068): the composer of the panel's script in a fake document: Enter queues while the
 * agent works, the queue's list and its three actions, Send now (Ctrl+Enter), Escape stops (unless
 * its setting is off), the held line and Send anyway, a message of images alone, the paste without
 * its invisible characters, Focus Input, the joined message in the thread and the whole text back.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { describe, it } from "node:test";
import { COMPOSER_PANEL, PANEL } from "../src/messages";
import { MAX_MESSAGE_CHARS, type ViewState, type ViewTurn } from "../src/protocol";
import { labels, viewTurn } from "../src/session";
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
  });
  return page;
}

function state(overrides: Partial<ViewState> = {}): ViewState {
  return {
    conversationId: undefined,
    turns: [],
    phase: "idle",
    since: undefined,
    models: ["cabinet-chat", "cabinet-code"],
    model: "cabinet-code",
    history: [],
    notice: undefined,
    draft: undefined,
    ...overrides,
  };
}

function one(page: FakeWindow, className: string): FakeElement {
  const found = page.app.byClass(className)[0];
  assert.ok(found !== undefined, className);
  return found;
}

function type(page: FakeWindow, text: string): FakeElement {
  const input = one(page, "input");
  input.value = text;
  input.setSelectionRange(text.length, text.length);
  input.dispatch("input");
  return input;
}

function posts(page: FakeWindow, kind: string): Record<string, unknown>[] {
  return (page.posted as Record<string, unknown>[]).filter((message) => message["type"] === kind);
}

function answer(text: string, extra: Partial<Extract<ViewTurn, { role: "assistant" }>> = {}) {
  const turn = viewTurn({
    role: "assistant",
    text,
    at: 1,
    model: "cabinet-code",
    state: "complete",
  });
  assert.ok(turn.role === "assistant");
  return { ...turn, ...extra };
}

describe("Enter while the agent works (Lot P4d)", () => {
  it("queues the text, empties the input and says so to screen readers", () => {
    const page = start();
    page.receive({ type: "state", state: state({ phase: "answering", since: Date.now() }) });
    assert.equal(one(page, "input").placeholder, COMPOSER_PANEL.queuePlaceholder);
    const input = type(page, "and the tests too");
    input.dispatch("keydown", { key: "Enter" });
    assert.deepEqual(posts(page, "queue"), [{ type: "queue", text: "and the tests too" }]);
    assert.equal(posts(page, "send").length, 0);
    assert.equal(posts(page, "stop").length, 0);
    assert.equal(input.value, "");
    assert.equal(one(page, "sr-status").textContent, COMPOSER_PANEL.messageQueued);
  });

  it("queues nothing for an empty input, and Shift+Enter still makes a new line", () => {
    const page = start();
    page.receive({ type: "state", state: state({ phase: "tool", since: Date.now() }) });
    const input = type(page, "   ");
    input.dispatch("keydown", { key: "Enter" });
    type(page, "two");
    input.dispatch("keydown", { key: "Enter", shiftKey: true });
    assert.equal(posts(page, "queue").length, 0);
  });

  it("Ctrl+Enter (Cmd+Enter) queues what is typed and asks to send now", () => {
    const page = start();
    page.receive({ type: "state", state: state({ phase: "answering", since: Date.now() }) });
    const input = type(page, "right now");
    input.dispatch("keydown", { key: "Enter", ctrlKey: true });
    assert.deepEqual(
      (page.posted as Record<string, unknown>[])
        .filter((message) => message["type"] === "queue" || message["type"] === "queueSendNow")
        .map((message) => message["type"]),
      ["queue", "queueSendNow"],
    );
    // Nothing typed and nothing waiting: the answer is not stopped.
    input.dispatch("keydown", { key: "Enter", metaKey: true });
    assert.equal(posts(page, "queueSendNow").length, 1);
    page.receive({
      type: "state",
      state: state({ phase: "answering", since: Date.now(), queue: ["waiting"] }),
    });
    input.dispatch("keydown", { key: "Enter", metaKey: true });
    assert.equal(posts(page, "queueSendNow").length, 2);
  });

  it("the placeholder comes back when the agent is done", () => {
    const page = start();
    page.receive({ type: "state", state: state({ phase: "answering", since: Date.now() }) });
    page.receive({ type: "state", state: state() });
    assert.equal(one(page, "input").placeholder, PANEL.placeholder);
  });
});

describe("the queue's list (Lot P4d)", () => {
  it("shows each message with Edit and Remove, and Send now on the newest", () => {
    const page = start();
    page.receive({
      type: "state",
      state: state({ phase: "tool", since: Date.now(), queue: ["first", "second"] }),
    });
    const queue = one(page, "queue");
    assert.equal(queue.hidden, false);
    const items = page.app.byClass("queued");
    assert.deepEqual(
      items.map((item) => item.byClass("queued-text")[0]?.textContent),
      ["first", "second"],
    );
    assert.equal(page.app.byClass("queued-now").length, 1);
    items[0]?.byClass("queued-edit")[0]?.dispatch("click");
    items[0]?.byClass("queued-remove")[0]?.dispatch("click");
    items[1]?.byClass("queued-now")[0]?.dispatch("click");
    assert.deepEqual(posts(page, "queueEdit"), [{ type: "queueEdit", index: 0 }]);
    assert.deepEqual(posts(page, "queueRemove"), [{ type: "queueRemove", index: 0 }]);
    assert.deepEqual(posts(page, "queueSendNow"), [{ type: "queueSendNow" }]);
  });

  it("is hidden when nothing waits", () => {
    const page = start();
    page.receive({ type: "state", state: state() });
    assert.equal(one(page, "queue").hidden, true);
  });

  it("draws a queued text as text, never as markup", () => {
    const page = start();
    page.receive({ type: "state", state: state({ queue: ["<b>bold</b>"] }) });
    assert.equal(one(page, "queued-text").textContent, "<b>bold</b>");
    assert.equal(page.created.includes("b"), false);
  });
});

describe("Escape stops the answer (Lot P4d)", () => {
  it("posts a stop while the agent works", () => {
    const page = start();
    page.receive({ type: "state", state: state({ phase: "answering", since: Date.now() }) });
    one(page, "input").dispatch("keydown", { key: "Escape" });
    assert.equal(posts(page, "stop").length, 1);
  });

  it("does nothing when idle, or when its setting is off", () => {
    const page = start();
    page.receive({ type: "state", state: state() });
    one(page, "input").dispatch("keydown", { key: "Escape" });
    page.receive({
      type: "state",
      state: state({ phase: "answering", since: Date.now(), escapeStops: false }),
    });
    one(page, "input").dispatch("keydown", { key: "Escape" });
    assert.equal(posts(page, "stop").length, 0);
  });
});

describe("the held message (Lot P4d)", () => {
  it("shows the line with Send anyway, which sends the draft past the check", () => {
    const page = start();
    const line = COMPOSER_PANEL.held(40_000, 29_491, COMPOSER_PANEL.heaviestText(39_000));
    page.receive({ type: "state", state: state({ held: line, draft: "a very long text" }) });
    const held = one(page, "held-line");
    assert.equal(held.hidden, false);
    assert.equal(one(page, "held-text").textContent, line);
    one(page, "held-anyway").dispatch("click");
    assert.deepEqual(posts(page, "send"), [
      { type: "send", text: "a very long text", force: true },
    ]);
  });

  it("is hidden without a held message", () => {
    const page = start();
    page.receive({ type: "state", state: state() });
    assert.equal(one(page, "held-line").hidden, true);
  });
});

describe("a message of images alone (Lot P4d)", () => {
  it("the send button is on with an image waiting, and sends with the images flag", () => {
    const page = start();
    page.receive({
      type: "state",
      state: state({ vision: true, attachments: [{ key: "pending:1", mediaType: "image/png" }] }),
    });
    const send = one(page, "send");
    assert.equal(send.disabled, false);
    send.dispatch("click");
    assert.deepEqual(posts(page, "send"), [{ type: "send", text: "", images: true }]);
  });

  it("the send button stays off with neither text nor image", () => {
    const page = start();
    page.receive({ type: "state", state: state() });
    assert.equal(one(page, "send").disabled, true);
    one(page, "input").dispatch("keydown", { key: "Enter" });
    assert.equal(posts(page, "send").length, 0);
  });
});

describe("a pasted text with invisible characters (Lot P4d)", () => {
  function pasteText(page: FakeWindow, text: string): { prevented: boolean } {
    const outcome = { prevented: false };
    one(page, "input").dispatch("paste", {
      clipboardData: { items: [], getData: (kind: string) => (kind === "text/plain" ? text : "") },
      preventDefault: () => {
        outcome.prevented = true;
      },
    });
    return outcome;
  }

  it("is put in without them, at the caret, under a note with their count", () => {
    const page = start();
    page.receive({ type: "state", state: state() });
    const input = one(page, "input");
    input.value = "ab";
    input.setSelectionRange(1, 1);
    const zws = String.fromCharCode(0x200b);
    const outcome = pasteText(page, `x${zws}y${String.fromCharCode(0xfeff)}`);
    assert.equal(outcome.prevented, true);
    assert.equal(input.value, "axyb");
    assert.equal(input.selectionStart, 3);
    const note = one(page, "paste-note");
    assert.equal(note.hidden, false);
    assert.equal(note.textContent, COMPOSER_PANEL.invisibleRemoved.replace("{count}", "2"));
    // The next change typed takes the note away.
    input.dispatch("input");
    assert.equal(note.hidden, true);
  });

  it("leaves a clean paste to the editor, and keeps the zero width joiner", () => {
    const page = start();
    page.receive({ type: "state", state: state() });
    assert.equal(pasteText(page, "plain").prevented, false);
    assert.equal(pasteText(page, `a${String.fromCharCode(0x200d)}b`).prevented, false);
    assert.equal(one(page, "paste-note").hidden, true);
  });
});

describe("Focus Input and the thread (Lot P4d)", () => {
  it("focuses the input when the extension asks", () => {
    const page = start();
    page.receive({ type: "state", state: state() });
    const input = one(page, "input");
    input.focused = false;
    page.receive({ type: "focus" });
    assert.equal(input.focused, true);
  });

  it("takes the input back when the editor returns the focus to the page alone (Lot P6a)", () => {
    const page = fakeWindow();
    const window = page.sandbox["window"] as {
      addEventListener: (type: string, listener: (event: unknown) => void) => void;
    };
    const listen = window.addEventListener.bind(window);
    const returned: ((event: unknown) => void)[] = [];
    window.addEventListener = (type, listener) => {
      if (type === "focus") {
        returned.push(listener);
      }
      listen(type, listener);
    };
    vm.runInNewContext(SCRIPT, page.sandbox);
    page.receive({
      type: "labels",
      labels: labels(),
      maxChars: MAX_MESSAGE_CHARS,
      tooLong: PANEL.tooLong(MAX_MESSAGE_CHARS),
    });
    page.receive({ type: "state", state: state() });
    const input = one(page, "input");
    const giveBack = (): boolean => {
      input.focused = false;
      returned.forEach((listener) => listener({}));
      return input.focused;
    };
    // Nothing was asked: coming back to the page moves nothing.
    assert.equal(giveBack(), false);
    for (const asked of [{ type: "focus" }, { type: "insert", texts: ["@src/app.ts"] }]) {
      page.receive(asked);
      assert.equal(giveBack(), true, asked.type);
    }
  });

  it("draws a joined message inside the answer, after its step", () => {
    const page = start();
    const turn = answer("done", {
      steps: [{ blocks: [], calls: [], joined: "also the tests" }],
    });
    page.receive({
      type: "state",
      state: state({ turns: [{ role: "user", text: "go" } as ViewTurn, turn] }),
    });
    const joined = one(page, "joined");
    assert.equal(one(page, "joined-label").textContent, COMPOSER_PANEL.joinedLabel);
    assert.equal(joined.byClass("user-text")[0]?.textContent, "also the tests");
  });

  it("offers the whole text back under the answer, while nothing runs", () => {
    const page = start();
    const turn = answer("done", { textBack: { line: COMPOSER_PANEL.notWhole(1), turn: 0 } });
    page.receive({
      type: "state",
      state: state({ turns: [{ role: "user", text: "go" } as ViewTurn, turn] }),
    });
    assert.equal(one(page, "text-back-line").textContent, COMPOSER_PANEL.notWhole(1));
    one(page, "text-back-button").dispatch("click");
    assert.deepEqual(posts(page, "textBack"), [{ type: "textBack", turn: 0 }]);
  });
});
