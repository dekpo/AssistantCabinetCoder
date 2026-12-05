/**
 * The `@` menu of the chat panel's script (Lot P2f, D-062) in the fake document: when it opens,
 * what it asks the extension, how the keys work (Enter and Tab choose and never send), what a pick
 * puts in the input, the marks of the draft and under a sent message, and what it never does.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { describe, it } from "node:test";
import { MENTION_PANEL, PANEL } from "../src/messages";
import { MAX_MESSAGE_CHARS, type ViewMenuItem, type ViewState } from "../src/protocol";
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
  page.receive({ type: "state", state: state() });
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

/** Types a text with the caret at its end. */
function type(page: FakeWindow, text: string, caret = text.length): FakeElement {
  const input = one(page, "input");
  input.value = text;
  input.setSelectionRange(caret, caret);
  input.dispatch("input");
  return input;
}

/** The next query the panel posts after the one numbered `after` (the ids only go up). */
async function waitForQuery(
  page: FakeWindow,
  after = 0,
): Promise<{ type: string; id: number; query: string }> {
  const started = Date.now();
  for (;;) {
    const last = [...page.posted]
      .reverse()
      .find((message) => (message as { type?: string }).type === "mentionQuery") as
      { type: string; id: number; query: string } | undefined;
    if (last !== undefined && last.id > after) {
      return last;
    }
    if (Date.now() - started > 2000) {
      throw new Error("no query posted");
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

const ITEMS: ViewMenuItem[] = [
  { kind: "folder", name: "util", dir: "src", insert: "@src/util/" },
  { kind: "file", name: "app.ts", dir: "src", insert: "@src/app.ts " },
];

function answer(page: FakeWindow, id: number, items = ITEMS, complete = true): void {
  page.receive({ type: "mentionResults", id, items, complete });
}

function key(
  input: FakeElement,
  name: string,
  extra: Record<string, unknown> = {},
): { prevented: boolean } {
  const seen = { prevented: false };
  input.dispatch("keydown", {
    key: name,
    preventDefault: () => {
      seen.prevented = true;
    },
    ...extra,
  });
  return seen;
}

function rows(page: FakeWindow): FakeElement[] {
  return one(page, "mention-menu").byClass("mention-item");
}

describe("the @ menu in the panel", () => {
  it("stays closed and silent for an ordinary message, an e-mail address and a decorator", async () => {
    const page = start();
    for (const text of [
      "hello",
      "write to me@example.com",
      "use the @Injectable decorator again ok",
    ]) {
      type(page, text);
      assert.equal(one(page, "mention-menu").hidden, true, text);
    }
    await new Promise((resolve) => setTimeout(resolve, 120));
    assert.equal(
      page.posted.some((message) => (message as { type?: string }).type === "mentionQuery"),
      false,
    );
  });

  it("opens at an @, asks the extension for the typed word a moment later, and draws what comes back", async () => {
    const page = start();
    type(page, "look at @sr");
    const menu = one(page, "mention-menu");
    assert.equal(menu.hidden, false);
    assert.equal(one(page, "input").getAttribute("aria-expanded"), "true");
    const query = await waitForQuery(page);
    assert.equal(query.query, "sr");
    answer(page, query.id);
    // Each row is its name (a folder's with a closing slash), then its folder.
    assert.deepEqual(
      rows(page).map((row) => row.textContent),
      ["util/src", "app.tssrc"],
    );
  });

  it("drops an answer that is not for the last query, and one that arrives after the menu closed", async () => {
    const page = start();
    type(page, "@a");
    const first = await waitForQuery(page);
    type(page, "@ap");
    const second = await waitForQuery(page, first.id);
    assert.notEqual(first.id, second.id);
    answer(page, first.id);
    assert.equal(rows(page).length, 0, "the older answer is not drawn");
    answer(page, second.id);
    assert.equal(rows(page).length, 2);
    type(page, "no mention now");
    assert.equal(one(page, "mention-menu").hidden, true);
    answer(page, second.id, [ITEMS[1] as ViewMenuItem]);
    assert.equal(one(page, "mention-menu").hidden, true);
  });

  it("moves with the arrows, chooses with Enter, and does not send the message", async () => {
    const page = start();
    const input = type(page, "see @src");
    answer(page, (await waitForQuery(page)).id);
    assert.equal(rows(page)[0]?.getAttribute("aria-selected"), "true");
    assert.equal(key(input, "ArrowDown").prevented, true);
    assert.equal(rows(page)[1]?.getAttribute("aria-selected"), "true");
    key(input, "ArrowDown");
    assert.equal(rows(page)[0]?.getAttribute("aria-selected"), "true", "it wraps round");
    key(input, "ArrowUp");
    const entered = key(input, "Enter");
    assert.equal(entered.prevented, true);
    assert.equal(input.value, "see @src/app.ts ");
    assert.equal(input.selectionStart, "see @src/app.ts ".length);
    assert.equal(one(page, "mention-menu").hidden, true);
    assert.equal(
      page.posted.some((message) => (message as { type?: string }).type === "send"),
      false,
      "Enter chose a file, it did not send",
    );
  });

  it("chooses with Tab, and a click on a row, without leaving the input", async () => {
    const page = start();
    const input = type(page, "@src");
    answer(page, (await waitForQuery(page)).id);
    key(input, "ArrowDown");
    key(input, "Tab");
    assert.equal(input.value, "@src/app.ts ");
    const earlier = (await waitForQuery(page)).id;
    const again = type(page, "x @sr");
    answer(page, (await waitForQuery(page, earlier)).id);
    let prevented = false;
    rows(page)[1]?.dispatch("mousedown", {
      preventDefault: () => {
        prevented = true;
      },
    });
    assert.equal(prevented, true, "the input keeps the focus");
    assert.equal(again.value, "x @src/app.ts ");
  });

  it("goes on inside a folder: a folder pick leaves the menu open on its entries", async () => {
    const page = start();
    const input = type(page, "@sr");
    const first = await waitForQuery(page);
    answer(page, first.id);
    key(input, "Enter");
    assert.equal(input.value, "@src/util/");
    assert.equal(one(page, "mention-menu").hidden, false);
    const next = await waitForQuery(page, first.id);
    assert.equal(next.query, "src/util/");
    assert.notEqual(next.id, first.id);
  });

  it("closes with Escape and does not open again for the same word, until the word changes", async () => {
    const page = start();
    const input = type(page, "@sr");
    answer(page, (await waitForQuery(page)).id);
    assert.equal(key(input, "Escape").prevented, true);
    assert.equal(one(page, "mention-menu").hidden, true);
    type(page, "@sr");
    assert.equal(one(page, "mention-menu").hidden, true, "same word: stays closed");
    type(page, "@src");
    assert.equal(one(page, "mention-menu").hidden, false, "the word changed: it opens again");
  });

  it("sends with Enter when no menu is open, as before", () => {
    const page = start();
    const input = type(page, "plain question");
    key(input, "Enter");
    assert.deepEqual(
      page.posted.filter((message) => (message as { type?: string }).type === "send"),
      [{ type: "send", text: "plain question" }],
    );
  });

  it("with no row, Enter closes the menu and does not send", async () => {
    const page = start();
    const input = type(page, "@zzz");
    answer(page, (await waitForQuery(page)).id, []);
    assert.equal(one(page, "mention-menu").textContent.includes(MENTION_PANEL.menuNone), true);
    key(input, "Enter");
    assert.equal(one(page, "mention-menu").hidden, true);
    assert.equal(
      page.posted.some((message) => (message as { type?: string }).type === "send"),
      false,
    );
  });

  it("does not put a file twice in a message", async () => {
    const page = start();
    const input = type(page, "@src/app.ts and @src/ap");
    answer(page, (await waitForQuery(page)).id);
    key(input, "ArrowDown");
    key(input, "Enter");
    assert.equal(input.value, "@src/app.ts and ");
  });

  it("opens inside a quoted word, across a space, and closes once the quote is shut", async () => {
    const page = start();
    type(page, 'open @"my no');
    assert.equal(one(page, "mention-menu").hidden, false);
    assert.equal((await waitForQuery(page)).query, "my no");
    type(page, 'open @"my notes.md" ');
    assert.equal(one(page, "mention-menu").hidden, true);
  });

  it("says when the search could not look at every file", async () => {
    const page = start();
    type(page, "@a");
    answer(page, (await waitForQuery(page)).id, ITEMS, false);
    assert.ok(one(page, "mention-menu").textContent.includes(MENTION_PANEL.menuIncomplete));
  });

  it("draws the draft's references as marks, with what the model will get, and never a body", () => {
    const page = start();
    page.receive({
      type: "state",
      state: state({
        mentions: [
          { label: "src/a.ts#2-5", kind: "file", state: "whole" },
          { label: "big.txt", kind: "file", state: "pointer" },
          { label: "notes.txt", kind: "file", state: "whole", unsaved: true },
        ],
      }),
    });
    const line = one(page, "mentions-line");
    assert.equal(line.hidden, false);
    const marks = line.byClass("mention-mark");
    assert.deepEqual(
      marks.map((mark) => mark.textContent),
      [
        `src/a.ts#2-5${MENTION_PANEL.stateWhole}`,
        `big.txt${MENTION_PANEL.statePointer}`,
        `notes.txt${MENTION_PANEL.stateWhole}`,
      ],
    );
    assert.ok(line.textContent.includes(MENTION_PANEL.stateUnsaved));
    page.receive({ type: "state", state: state() });
    assert.equal(one(page, "mentions-line").hidden, true);
  });

  it("draws marks under a sent message, and a click on one asks the extension to open it", () => {
    const page = start();
    const turn = viewTurn({
      role: "user",
      text: "explain @src/a.ts and @../x.txt",
      at: 1,
      mentions: [
        {
          label: "src/a.ts",
          kind: "file",
          state: "whole",
          path: "src/a.ts",
          header: "File src/a.ts:",
        },
        { label: "../x.txt", kind: "outside", state: "outside", header: "outside" },
      ],
    });
    page.receive({ type: "state", state: state({ turns: [turn] }) });
    const row = one(page, "user-mentions");
    const marks = row.byClass("mention-mark");
    assert.equal(marks.length, 2);
    assert.equal(marks[0]?.tagName, "BUTTON");
    assert.equal(marks[1]?.tagName, "SPAN", "a reference outside cannot be opened");
    marks[0]?.dispatch("click");
    assert.deepEqual(page.posted.at(-1), { type: "openMention", turn: 0, mention: 0 });
    assert.equal(row.textContent.includes("File src/a.ts:"), false, "a header is never drawn");
  });

  it("lets a mark of a PDF or an image be opened too (the human test)", () => {
    const page = start();
    const turn = viewTurn({
      role: "user",
      text: "see @docs/a.pdf",
      at: 1,
      mentions: [
        {
          label: "docs/a.pdf",
          kind: "document",
          state: "pointer",
          path: "docs/a.pdf",
          header: "Document",
        },
      ],
    });
    page.receive({ type: "state", state: state({ turns: [turn] }) });
    const mark = one(page, "user-mentions").byClass("mention-mark")[0];
    assert.equal(mark?.tagName, "BUTTON");
    mark?.dispatch("click");
    assert.deepEqual(page.posted.at(-1), { type: "openMention", turn: 0, mention: 0 });
  });

  it("draws a sent message without references as before", () => {
    const page = start();
    const turn = viewTurn({ role: "user", text: "hello", at: 1 });
    page.receive({ type: "state", state: state({ turns: [turn] }) });
    assert.equal(page.app.byClass("user-mentions").length, 0);
  });

  it("keeps the script free of anything that would draw an HTML string", () => {
    assert.equal(/innerHTML|insertAdjacentHTML|outerHTML/.test(SCRIPT), false);
  });
});
