/**
 * Lot P4e (D-069): the tab strip of the panel's script in a fake document: the tabs in the title's
 * place, their marks, a click, the cross, a double click and F2 to give a title (Enter keeps,
 * Escape leaves), the keyboard, the draft sent before the tab changes, what a tab leaves behind,
 * History's marks, and New and History while the tab shown works.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { describe, it } from "node:test";
import { PANEL, TABS_PANEL } from "../src/messages";
import { MAX_MESSAGE_CHARS, type ViewState, type ViewTab } from "../src/protocol";
import { labels } from "../src/session";
import { fakeWindow, type FakeElement, type FakeWindow } from "./support/fake-dom";
import { readText } from "./support/repo";

const SCRIPT = readText("media/panel.js");
const ID_A = "lx1abc-0000000a";
const ID_B = "lx1abc-0000000b";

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
    conversationId: ID_A,
    turns: [],
    phase: "idle",
    since: undefined,
    models: ["cabinet-code"],
    model: "cabinet-code",
    history: [
      { id: ID_A, title: "Alpha", updatedAt: 2 },
      { id: ID_B, title: "Beta", updatedAt: 1 },
    ],
    notice: undefined,
    draft: undefined,
    ...overrides,
  };
}

function strip(page: FakeWindow, tabs: ViewTab[], active: string, open: string[] = []): void {
  page.receive({ type: "tabs", tabs, active, open });
}

const TWO: ViewTab[] = [
  { tab: "t1", title: "Alpha" },
  { tab: "t2", title: "", status: "working" },
];

function tabs(page: FakeWindow): FakeElement[] {
  return page.app.byClass("tab");
}

function one(element: FakeElement | undefined, className: string): FakeElement {
  const found = element?.byClass(className)[0];
  assert.ok(found !== undefined, className);
  return found;
}

function posts(page: FakeWindow): Record<string, unknown>[] {
  return page.posted as Record<string, unknown>[];
}

describe("the tab strip (Lot P4e)", () => {
  it("draws nothing new without the strip: the title shows as before", () => {
    const page = start();
    page.receive({ type: "state", state: state() });
    assert.equal(tabs(page).length, 0);
    assert.equal(page.app.byClass("title")[0]?.textContent, "Alpha");
  });

  it("puts the tabs in the title's place, the one shown marked, untitled named", () => {
    const page = start();
    page.receive({ type: "state", state: state() });
    strip(page, TWO, "t1");
    const drawn = tabs(page);
    assert.equal(drawn.length, 2);
    assert.equal(one(drawn[0], "tab-name").textContent, "Alpha");
    assert.equal(one(drawn[1], "tab-name").textContent, PANEL.untitled);
    assert.ok(drawn[0]?.className.includes("active"));
    assert.equal(drawn[0]?.getAttribute("aria-selected"), "true");
    assert.equal(drawn[1]?.getAttribute("aria-selected"), "false");
    assert.equal(drawn[0]?.getAttribute("tabindex"), "0");
    assert.equal(drawn[1]?.getAttribute("tabindex"), "-1");
    const title = page.app.byClass("title")[0];
    assert.equal(title?.children.length, 1, "the strip is the title");
    assert.ok(title?.className.includes("has-tabs"));
    assert.equal(page.app.byClass("tabs")[0]?.getAttribute("role"), "tablist");
    // A redraw of the state keeps the strip.
    page.receive({ type: "state", state: state() });
    assert.equal(tabs(page).length, 2);
  });

  it("marks each tab's status with the panel's words", () => {
    const page = start();
    strip(
      page,
      [
        { tab: "t1", title: "a", status: "working" },
        { tab: "t2", title: "b", status: "waiting" },
        { tab: "t3", title: "c", status: "done" },
        { tab: "t4", title: "d", status: "queued" },
        { tab: "t5", title: "e" },
      ],
      "t1",
    );
    const marks = tabs(page).map((tab) => one(tab, "tab-status"));
    assert.deepEqual(
      marks.map((mark) => mark.className),
      [
        "tab-status working",
        "tab-status waiting",
        "tab-status done",
        "tab-status queued",
        "tab-status",
      ],
    );
    assert.deepEqual(
      marks.map((mark) => mark.getAttribute("aria-label")),
      [
        TABS_PANEL.tabWorking,
        TABS_PANEL.tabWaiting,
        TABS_PANEL.tabDone,
        TABS_PANEL.tabQueued,
        null,
      ],
    );
  });

  it("sends the draft, then the tab, on a click; the cross closes", () => {
    const page = start();
    page.receive({ type: "state", state: state() });
    strip(page, TWO, "t1");
    const input = page.app.byClass("input")[0];
    assert.ok(input !== undefined);
    input.value = "half typed";
    tabs(page)[1]?.dispatch("click");
    assert.deepEqual(posts(page).slice(-2), [
      { type: "draft", text: "half typed" },
      { type: "selectTab", tab: "t2" },
    ]);
    // A click on the tab shown sends nothing.
    const before = posts(page).length;
    tabs(page)[0]?.dispatch("click");
    assert.equal(posts(page).length, before);
    one(tabs(page)[1], "tab-close").dispatch("click", { stopPropagation: () => undefined });
    assert.deepEqual(posts(page).slice(-1), [{ type: "closeTab", tab: "t2" }]);
    assert.equal(one(tabs(page)[0], "tab-close").getAttribute("aria-label"), TABS_PANEL.closeTab);
  });

  it("turns the name into an input on a double click: Enter keeps, Escape leaves", () => {
    const page = start();
    strip(page, TWO, "t1");
    one(tabs(page)[0], "tab-name").dispatch("dblclick");
    let field = one(tabs(page)[0], "tab-rename");
    assert.equal(field.value, "Alpha");
    assert.ok(field.focused);
    field.value = "  Release   notes ";
    field.dispatch("input");
    field.dispatch("keydown", { key: "Enter", stopPropagation: () => undefined });
    assert.deepEqual(posts(page).slice(-1), [
      { type: "retitleTab", tab: "t1", title: "Release notes" },
    ]);
    assert.equal(page.app.byClass("tab-rename").length, 0);
    const count = posts(page).length;
    one(tabs(page)[0], "tab-name").dispatch("dblclick");
    field = one(tabs(page)[0], "tab-rename");
    field.value = "Not kept";
    field.dispatch("input");
    field.dispatch("keydown", { key: "Escape", stopPropagation: () => undefined });
    assert.equal(posts(page).length, count);
    assert.equal(one(tabs(page)[0], "tab-name").textContent, "Alpha");
    // Leaving the input keeps what was typed; an empty title is not sent.
    one(tabs(page)[0], "tab-name").dispatch("dblclick");
    field = one(tabs(page)[0], "tab-rename");
    field.value = "   ";
    field.dispatch("input");
    field.dispatch("blur");
    assert.equal(posts(page).length, count);
  });

  it("keeps the box of a double click on a tab not shown once that tab is shown", () => {
    const page = start();
    page.receive({ type: "state", state: state() });
    strip(page, TWO, "t1");
    // The double click's first click selects the tab; the host answers after the double click.
    tabs(page)[1]?.dispatch("click");
    one(tabs(page)[1], "tab-name").dispatch("dblclick");
    assert.equal(one(tabs(page)[1], "tab-rename").value, "");
    strip(page, TWO, "t2");
    page.receive({ type: "state", state: state({ conversationId: ID_B }) });
    const field = one(tabs(page)[1], "tab-rename");
    field.value = "Mine";
    field.dispatch("input");
    field.dispatch("keydown", { key: "Enter", stopPropagation: () => undefined });
    assert.deepEqual(posts(page).slice(-1), [{ type: "retitleTab", tab: "t2", title: "Mine" }]);
    // A box left open on the tab shown goes when another tab is shown.
    one(tabs(page)[1], "tab-name").dispatch("dblclick");
    assert.equal(page.app.byClass("tab-rename").length, 1);
    strip(page, TWO, "t1");
    assert.equal(page.app.byClass("tab-rename").length, 0);
  });

  it("keeps the input open while the strip is drawn again", () => {
    const page = start();
    strip(page, TWO, "t1");
    one(tabs(page)[1], "tab-name").dispatch("dblclick");
    const field = one(tabs(page)[1], "tab-rename");
    field.value = "Half";
    field.dispatch("input");
    strip(page, [TWO[0] as ViewTab, { tab: "t2", title: "", status: "done" }], "t1");
    assert.equal(one(tabs(page)[1], "tab-rename").value, "Half");
    assert.equal(
      posts(page).some((message) => message["type"] === "retitleTab"),
      false,
    );
  });

  it("walks the tabs with the keyboard: arrows, Enter, Delete and F2", () => {
    const page = start();
    strip(page, [...TWO, { tab: "t3", title: "Gamma" }], "t1");
    tabs(page)[0]?.dispatch("keydown", { key: "ArrowRight" });
    assert.ok(tabs(page)[1]?.focused);
    tabs(page)[0]?.dispatch("keydown", { key: "ArrowLeft" });
    assert.ok(tabs(page)[2]?.focused, "the left arrow wraps to the last");
    tabs(page)[2]?.dispatch("keydown", { key: "Enter" });
    assert.deepEqual(posts(page).slice(-1), [{ type: "selectTab", tab: "t3" }]);
    tabs(page)[1]?.dispatch("keydown", { key: "Delete" });
    assert.deepEqual(posts(page).slice(-1), [{ type: "closeTab", tab: "t2" }]);
    tabs(page)[2]?.dispatch("keydown", { key: "F2" });
    assert.equal(one(tabs(page)[2], "tab-rename").value, "Gamma");
  });

  it("leaves nothing of a tab behind when another is shown, and shows it from its end", () => {
    const page = start();
    page.receive({ type: "state", state: state() });
    strip(page, TWO, "t1");
    // History open in the first tab.
    page.app.byClass("history-toggle")[0]?.dispatch("click");
    assert.equal(page.app.byClass("history")[0]?.hidden, false);
    strip(page, TWO, "t2");
    page.receive({ type: "state", state: state({ conversationId: ID_B }) });
    assert.equal(page.app.byClass("history")[0]?.hidden, true);
    const turns = page.app.byClass("turns")[0];
    assert.ok(turns !== undefined);
    assert.equal(turns.scrollTop, turns.scrollHeight);
  });

  it("marks History's conversations open in a tab, and lets New and History work meanwhile", () => {
    const page = start();
    page.receive({
      type: "state",
      state: state({ phase: "answering", since: Date.now() }),
    });
    const newButton = page.app.byClass("new")[0];
    assert.equal(newButton?.disabled, true, "without tabs, as before");
    strip(page, TWO, "t1", [ID_A]);
    assert.equal(newButton?.disabled, false);
    assert.equal(page.app.byClass("history-toggle")[0]?.disabled, false);
    page.app.byClass("history-toggle")[0]?.dispatch("click");
    const rows = page.app.byClass("entry");
    assert.equal(rows.length, 2);
    assert.ok(rows[0]?.className.includes("open"));
    assert.equal(rows[0]?.byClass("entry-tab-mark").length, 1);
    assert.equal(rows[1]?.className.includes("open"), false);
    const open = rows[1]?.byClass("entry-open")[0];
    assert.equal(open?.disabled, false);
    open?.dispatch("click");
    assert.deepEqual(posts(page).slice(-2), [
      { type: "draft", text: "" },
      { type: "openConversation", id: ID_B },
    ]);
    newButton?.dispatch("click");
    assert.deepEqual(posts(page).slice(-2), [
      { type: "draft", text: "" },
      { type: "newConversation" },
    ]);
  });
});
