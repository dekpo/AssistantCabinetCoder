/**
 * Lot P8n (D-113): the speaker in the panel's script, in a fake document: hidden until the
 * extension says the application reads aloud, its states and titles, its click, and Escape that
 * stops a reading only when nothing else takes it.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { describe, it } from "node:test";
import { PANEL, READ_ALOUD_PANEL } from "../src/messages";
import { MAX_MESSAGE_CHARS, type ViewReadAloud, type ViewState } from "../src/protocol";
import { labels } from "../src/session";
import { fakeWindow, type FakeElement, type FakeWindow } from "./support/fake-dom";
import { readText } from "./support/repo";

const SCRIPT = readText("media/panel.js");

interface Page extends FakeWindow {
  /**
   * A key as the page's window gets it first; `takenLater`: an element of the page took it after
   * the window (its default prevented). Resolves once the page decided.
   */
  key(name: string, extra?: Record<string, unknown>, takenLater?: boolean): Promise<void>;
}

function start(phase: ViewState["phase"] = "idle"): Page {
  const page = fakeWindow();
  const first: ((event: unknown) => void)[] = [];
  const target = page.sandbox["window"] as {
    addEventListener(type: string, listener: (event: unknown) => void, capture?: boolean): void;
  };
  const plain = target.addEventListener.bind(target);
  target.addEventListener = (type, listener, capture) => {
    if (type === "keydown") {
      // The page's rule (Lot P4i): the window hears every key before any element.
      assert.equal(capture, true);
      first.push(listener);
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
      models: ["coder-medium"],
      model: "coder-medium",
      history: [],
      notice: undefined,
      draft: undefined,
    } satisfies ViewState,
  });
  return Object.assign(page, {
    key: async (name: string, extra: Record<string, unknown> = {}, takenLater = false) => {
      const event = {
        key: name,
        defaultPrevented: false,
        ...extra,
        preventDefault: () => (event.defaultPrevented = true),
        stopPropagation: () => undefined,
      };
      for (const listener of first) {
        listener(event);
      }
      if (takenLater) {
        event.defaultPrevented = true;
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    },
  });
}

function speaker(page: FakeWindow): FakeElement {
  const found = page.app.byClass("speaker")[0];
  assert.ok(found !== undefined);
  return found;
}

const tell = (page: FakeWindow, view: ViewReadAloud): void =>
  page.receive({ type: "readAloud", readAloud: view });

const asked = (page: FakeWindow): string[] =>
  page.posted
    .map((message) => (message as { type: string }).type)
    .filter((type) => type.startsWith("readAloud"));

describe("the speaker (Lot P8n)", () => {
  it("is hidden until the extension says the application reads aloud", () => {
    const page = start();
    assert.equal(speaker(page).hidden, true);
    tell(page, { state: "off", title: READ_ALOUD_PANEL.off });
    assert.equal(speaker(page).hidden, false);
    assert.equal(speaker(page).title, READ_ALOUD_PANEL.off);
    assert.equal(speaker(page).getAttribute("aria-pressed"), "false");
    tell(page, { state: "absent", title: "" });
    assert.equal(speaker(page).hidden, true);
  });

  it("draws on, speaking and greyed, and sends its click", () => {
    const page = start();
    tell(page, { state: "on", title: READ_ALOUD_PANEL.on });
    assert.equal(speaker(page).getAttribute("aria-pressed"), "true");
    tell(page, { state: "speaking", title: READ_ALOUD_PANEL.speaking });
    assert.ok(speaker(page).className.split(" ").includes("speaking"));
    tell(page, { state: "unavailable", title: READ_ALOUD_PANEL.unavailable.closed });
    assert.ok(speaker(page).className.split(" ").includes("unavailable"));
    assert.equal(speaker(page).getAttribute("aria-label"), READ_ALOUD_PANEL.unavailable.closed);
    speaker(page).dispatch("click");
    assert.deepEqual(asked(page), ["readAloudToggle"]);
  });

  it("stops a reading on Escape when nothing else takes the key", async () => {
    const page = start();
    await page.key("Escape");
    assert.deepEqual(asked(page), []);
    tell(page, { state: "speaking", title: READ_ALOUD_PANEL.speaking });
    await page.key("Escape", { isComposing: true });
    // A card or a field of the page took it.
    await page.key("Escape", {}, true);
    assert.deepEqual(asked(page), []);
    await page.key("Escape");
    assert.deepEqual(asked(page), ["readAloudStop"]);
  });

  it("leaves Escape to the answer it stops", async () => {
    const page = start("answering");
    tell(page, { state: "speaking", title: READ_ALOUD_PANEL.speaking });
    await page.key("Escape");
    assert.deepEqual(asked(page), []);
  });
});
