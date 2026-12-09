/**
 * The conversation is never cut at the bottom (the owner's rule, 30 November 2026, D-046): whatever
 * appears or grows under it (the memory line, images waiting, a taller input, a narrower panel)
 * shrinks the space it has, so a reader who was at the end is scrolled there again. The fake
 * document has no layout: the conversation's heights are played here.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { describe, it } from "node:test";
import { PANEL, describeMemory } from "../src/messages";
import { MAX_MESSAGE_CHARS, type ViewState } from "../src/protocol";
import { labels } from "../src/session";
import { fakeWindow, type FakeElement, type FakeWindow } from "./support/fake-dom";
import { readText } from "./support/repo";

const SCRIPT = readText("media/panel.js");
const CONTENT = 1000;
const VIEW = 500;
/** What the memory line takes from the conversation when it is shown. */
const NOTE = 30;

interface Layout {
  page: FakeWindow;
  turns: FakeElement;
  /** Takes more room under the conversation (a taller input, images waiting). */
  grow(pixels: number): void;
  /** The conversation's size observer, when the document has one. */
  resized: (() => void) | undefined;
}

function layout(withObserver: boolean): Layout {
  const page = fakeWindow();
  let resized: (() => void) | undefined;
  if (withObserver) {
    page.sandbox["ResizeObserver"] = class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe(): void {
        // The test calls the callback itself.
      }
    };
  }
  vm.runInNewContext(SCRIPT, page.sandbox);
  page.receive({
    type: "labels",
    labels: labels(),
    maxChars: MAX_MESSAGE_CHARS,
    tooLong: PANEL.tooLong(MAX_MESSAGE_CHARS),
  });
  const turns = page.app.byClass("turns")[0];
  const note = page.app.byClass("memory-note")[0];
  assert.ok(turns !== undefined && note !== undefined);
  let extra = 0;
  let top = 0;
  const height = (): number => VIEW - extra - (note.hidden ? 0 : NOTE);
  Object.defineProperties(turns, {
    scrollHeight: { get: () => CONTENT },
    clientHeight: { get: height },
    scrollTop: {
      get: () => top,
      set: (value: number) => {
        top = Math.max(0, Math.min(value, CONTENT - height()));
      },
    },
  });
  return {
    page,
    turns,
    grow: (pixels) => {
      extra += pixels;
    },
    get resized() {
      return resized;
    },
  };
}

function state(overrides: Partial<ViewState> = {}): ViewState {
  return {
    conversationId: "mi9xk2ab-0123abcd",
    turns: [{ role: "user", text: "q" }],
    phase: "idle",
    since: undefined,
    models: ["cabinet-chat"],
    model: "cabinet-chat",
    history: [],
    notice: undefined,
    draft: undefined,
    ...overrides,
  };
}

/** The pixels of the conversation hidden below the view. */
function hiddenBelow(turns: FakeElement): number {
  const box = turns as unknown as {
    scrollHeight: number;
    scrollTop: number;
    clientHeight: number;
  };
  return box.scrollHeight - box.scrollTop - box.clientHeight;
}

function scrollTo(turns: FakeElement, top: number): void {
  (turns as unknown as { scrollTop: number }).scrollTop = top;
  turns.dispatch("scroll");
}

describe("the end of the conversation", () => {
  it("stays in view when the memory line appears under it", () => {
    const { page, turns } = layout(false);
    scrollTo(turns, CONTENT);
    page.receive({
      type: "state",
      state: state({ memoryNote: describeMemory("AGENTS.md", false, 10) }),
    });
    assert.equal(page.app.byClass("memory-note")[0]?.hidden, false);
    assert.equal(hiddenBelow(turns), 0);
  });

  it("is left where it is for a reader who scrolled up", () => {
    const { page, turns } = layout(false);
    scrollTo(turns, 100);
    page.receive({
      type: "state",
      state: state({ memoryNote: describeMemory("AGENTS.md", false, 10) }),
    });
    assert.equal((turns as unknown as { scrollTop: number }).scrollTop, 100);
  });

  it("stays in view when the input or the images under it grow", () => {
    const view = layout(true);
    view.page.receive({ type: "state", state: state() });
    scrollTo(view.turns, CONTENT);
    view.grow(120);
    assert.equal(hiddenBelow(view.turns), 120, "the room taken hides the end");
    assert.ok(view.resized !== undefined);
    view.resized();
    assert.equal(hiddenBelow(view.turns), 0);
    scrollTo(view.turns, 100);
    view.grow(50);
    view.resized();
    assert.equal((view.turns as unknown as { scrollTop: number }).scrollTop, 100);
  });

  it("stays in view when the queue and the held line appear under it (Lot P4d)", () => {
    const view = layout(true);
    view.page.receive({ type: "state", state: state() });
    scrollTo(view.turns, CONTENT);
    view.page.receive({
      type: "state",
      state: state({ queue: ["one", "two", "three"], held: "Not sent: too long." }),
    });
    assert.equal(view.page.app.byClass("queue")[0]?.hidden, false);
    assert.equal(view.page.app.byClass("held-line")[0]?.hidden, false);
    view.grow(160);
    assert.ok(view.resized !== undefined);
    view.resized();
    assert.equal(hiddenBelow(view.turns), 0);
  });

  it("bounds the queue and the held line, so they never take the conversation's room (Lot P4d)", () => {
    const css = readText("media/panel.css");
    for (const selector of [".queue {", ".held-line {"]) {
      const start = css.indexOf(selector);
      assert.ok(start >= 0, selector);
      const block = css.slice(start, css.indexOf("}", start));
      assert.match(block, /max-height: 25vh;/, selector);
      assert.match(block, /overflow-y: auto;/, selector);
      assert.match(block, /flex: none;/, selector);
    }
  });
});
