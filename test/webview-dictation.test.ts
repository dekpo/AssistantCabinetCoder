/**
 * Lot P6b (D-081): the dictation in the panel's script, in a fake document: the microphone button
 * in each state, the line with the loudness and the seconds, the text at the caret beside what was
 * written, Escape that drops the dictation and leaves the answer alone, and the sentences.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { describe, it } from "node:test";
import { DICTATION_PANEL, PANEL, describeDictation } from "../src/messages";
import { ICONS, VOICE_ICONS, newNonce, panelHtml } from "../src/page";
import { MAX_MESSAGE_CHARS, type ViewDictation, type ViewState } from "../src/protocol";
import { labels } from "../src/session";
import { fakeWindow, type FakeElement, type FakeWindow } from "./support/fake-dom";
import { readText } from "./support/repo";

const SCRIPT = readText("media/panel.js");

interface Key {
  prevented: boolean;
  stopped: boolean;
}

interface Page extends FakeWindow {
  /** A key as the page's window gets it first, before any element. */
  key(name: string, extra?: Record<string, unknown>): Key;
}

function start(phase: ViewState["phase"] = "idle"): Page {
  const page = fakeWindow();
  const capture: ((event: unknown) => void)[] = [];
  const target = page.sandbox["window"] as {
    addEventListener(type: string, listener: (event: unknown) => void, first?: boolean): void;
  };
  const plain = target.addEventListener.bind(target);
  target.addEventListener = (type, listener, first) => {
    if (type === "keydown" && first === true) {
      capture.push(listener);
    } else {
      plain(type, listener);
    }
  };
  vm.runInNewContext(SCRIPT, page.sandbox);
  page.receive({
    type: "labels",
    labels: labels(),
    maxChars: MAX_MESSAGE_CHARS,
    tooLong: PANEL.tooLong(MAX_MESSAGE_CHARS),
  });
  page.receive({
    type: "state",
    state: {
      conversationId: undefined,
      turns: [],
      phase,
      since: phase === "idle" ? undefined : Date.now(),
      models: ["cabinet-code"],
      model: "cabinet-code",
      history: [],
      notice: undefined,
      draft: undefined,
    } satisfies ViewState,
  });
  return Object.assign(page, {
    key: (name: string, extra: Record<string, unknown> = {}): Key => {
      const seen = { prevented: false, stopped: false };
      for (const listener of capture) {
        listener({
          key: name,
          ...extra,
          preventDefault: () => (seen.prevented = true),
          stopPropagation: () => (seen.stopped = true),
        });
      }
      return seen;
    },
  });
}

function one(page: FakeWindow, className: string): FakeElement {
  const found = page.app.byClass(className)[0];
  assert.ok(found !== undefined, className);
  return found;
}

function tell(page: FakeWindow, dictation: ViewDictation): void {
  page.receive({ type: "dictation", dictation });
}

function asked(page: FakeWindow): string[] {
  return (page.posted as { type: string }[])
    .map((message) => message.type)
    .filter((type) => type !== "ready" && type !== "draft");
}

function write(page: FakeWindow, text: string, from: number, to = from): FakeElement {
  const input = one(page, "input");
  input.value = text;
  input.setSelectionRange(from, to);
  return input;
}

const LISTENING: ViewDictation = {
  phase: "listening",
  seconds: 12,
  left: 108,
  level: 37,
};

describe("the composer's microphone (Lot P6b)", () => {
  it("is drawn from the page's own icon, and says its key", () => {
    assert.deepEqual(Object.keys(VOICE_ICONS), ["mic"]);
    assert.equal(Object.hasOwn(ICONS, "mic"), false);
    assert.match(VOICE_ICONS["mic"] ?? "", /^[MmLlHhVvZzAaCc0-9 .,-]+$/);
    const html = panelHtml({ cspSource: "x:", nonce: newNonce(), scriptUri: "a", styleUri: "b" });
    assert.match(html, /<div id="voice-icons" hidden><svg data-icon="mic"/);
    const mic = one(start(), "mic");
    assert.equal(mic.title, DICTATION_PANEL.dictate);
    assert.equal(mic.getAttribute("aria-label"), DICTATION_PANEL.dictate);
  });

  it("stays at the right, beside the send button, with or without the context's share", () => {
    const page = start();
    const spacer = one(page, "spacer");
    assert.equal(spacer.children.at(-1), one(page, "mic"));
    assert.ok(spacer.children.indexOf(one(page, "context-fill")) < spacer.children.length - 1);
    const css = readText("media/panel.css");
    assert.match(css, /\.mic \{[^}]*order: 2;[^}]*margin-left: auto;/);
    assert.match(css, /\.context-fill:not\(\[hidden\]\) ~ \.mic \{\s*margin-left: 0;/);
  });

  it("starts, finishes while it listens, drops while it opens, waits while it writes", () => {
    const page = start();
    const mic = one(page, "mic");
    mic.dispatch("click");
    assert.equal(one(page, "input").focused, true);
    tell(page, { phase: "starting" });
    assert.equal(one(page, "dictation-line").textContent, DICTATION_PANEL.dictationStarting);
    mic.dispatch("click");
    tell(page, LISTENING);
    assert.equal(mic.getAttribute("aria-pressed"), "true");
    assert.equal(mic.title, DICTATION_PANEL.dictateFinish);
    mic.dispatch("click");
    tell(page, { phase: "writing" });
    assert.equal(one(page, "dictation-line").textContent, DICTATION_PANEL.dictationWriting);
    mic.dispatch("click");
    tell(page, { phase: "off" });
    assert.equal(one(page, "dictation-line").hidden, true);
    assert.equal(mic.getAttribute("aria-pressed"), "false");
    assert.deepEqual(asked(page), ["dictateStart", "dictateCancel", "dictateStop"]);
  });

  it("shows the seconds and the loudness, and tells a screen reader once", () => {
    const page = start();
    tell(page, LISTENING);
    assert.equal(one(page, "dictation-text").textContent, "Listening, 12 s, 108 s left.");
    assert.equal(one(page, "dictation-level").style["width"], "37%");
    assert.equal(one(page, "sr-status").textContent, DICTATION_PANEL.dictationListening);
    one(page, "sr-status").textContent = "";
    tell(page, { ...LISTENING, seconds: 13, level: 250 });
    assert.equal(one(page, "sr-status").textContent, "");
    assert.equal(one(page, "dictation-level").style["width"], "100%");
  });

  it("keeps a refusal's sentence until the user types, through a redraw", () => {
    const page = start();
    const note = describeDictation("channel_closed");
    tell(page, { phase: "starting" });
    tell(page, { phase: "off", note });
    const line = one(page, "dictation-line");
    assert.equal(line.textContent, note);
    assert.equal(one(page, "sr-status").textContent, note);
    page.receive({ type: "tabs", tabs: [], active: "t1", open: [] });
    assert.equal(line.textContent, note);
    write(page, "a", 1).dispatch("input");
    assert.equal(line.hidden, true);
  });
});

describe("the dictated text (Lot P6b)", () => {
  const dictated = (text: string, from: number, to = from): [string, number] => {
    const page = start();
    const input = write(page, text, from, to);
    page.receive({ type: "dictated", text: "two words" });
    assert.deepEqual(asked(page), [], "nothing is sent");
    const draft = (page.posted as { type: string; text?: string }[]).at(-1);
    assert.deepEqual(draft, { type: "draft", text: input.value });
    assert.equal(input.focused, true);
    return [input.value, input.selectionStart];
  };

  it("lands at the caret, set apart by spaces, with the caret after it", () => {
    assert.deepEqual(dictated("", 0), ["two words", 9]);
    assert.deepEqual(dictated("Fix", 3), ["Fix two words", 13]);
    assert.deepEqual(dictated("Fix ", 4), ["Fix two words", 13]);
    assert.deepEqual(dictated("Fix this", 4), ["Fix two words this", 13]);
    assert.deepEqual(dictated("Fix, then", 3), ["Fix two words, then", 13]);
    assert.deepEqual(dictated("one\n", 4), ["one\ntwo words", 13]);
  });

  it("never replaces what is selected", () => {
    assert.deepEqual(dictated("keep me", 0, 4), ["keep two words me", 14]);
  });
});

describe("Escape while a dictation runs (Lot P6b)", () => {
  it("drops the dictation and nothing else: the answer goes on", () => {
    const page = start("answering");
    tell(page, LISTENING);
    assert.deepEqual(page.key("Escape"), { prevented: true, stopped: true });
    assert.deepEqual(asked(page), ["dictateCancel"]);
    tell(page, { phase: "off" });
    // The next Escape is the composer's again: it stops the answer.
    assert.deepEqual(page.key("Escape"), { prevented: false, stopped: false });
    one(page, "input").dispatch("keydown", { key: "Escape" });
    assert.deepEqual(asked(page), ["dictateCancel", "stop"]);
  });

  it("is left to a letter being composed, and Option+D writes no letter", () => {
    const page = start();
    tell(page, LISTENING);
    assert.equal(page.key("Escape", { isComposing: true }).prevented, false);
    assert.deepEqual(page.key("d", { altKey: true, code: "KeyD" }), {
      prevented: true,
      stopped: false,
    });
    assert.equal(page.key("d", { code: "KeyD" }).prevented, false);
    assert.deepEqual(asked(page), []);
  });
});
