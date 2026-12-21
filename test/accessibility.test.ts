/**
 * Lot P8j (D-105): the panel for a screen reader and the keyboard alone, run in the fake document.
 * An inventory of every control the page draws in its busiest states: each has a name, a role and
 * its state, none is put out of the Tab order's sequence; the headings of the messages; the brief
 * announcements at the end of an answer; the keyboard's place kept through a redraw and never
 * taken from the composer; Go to the Last Answer.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { describe, it } from "node:test";
import { ACCESS_PANEL, AGENT_PANEL, PANEL } from "../src/messages";
import {
  MAX_MESSAGE_CHARS,
  type ViewCommand,
  type ViewQuestion,
  type ViewState,
  type ViewTurn,
} from "../src/protocol";
import { labels, viewTurn } from "../src/session";
import { FakeElement, fakeWindow, type FakeWindow } from "./support/fake-dom";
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
    models: ["coder-medium", "coder-large"],
    model: "coder-medium",
    history: [
      { id: "mi9xk2ab-0123abcd", title: "first", updatedAt: 2 },
      { id: "mi9xk2ab-0123abce", title: "second", updatedAt: 3 },
    ],
    notice: undefined,
    draft: undefined,
    ...overrides,
  };
}

type Assistant = Extract<ViewTurn, { role: "assistant" }>;

function answer(more: Partial<Assistant>): ViewTurn {
  return {
    role: "assistant",
    model: "coder-medium",
    blocks: [],
    pending: false,
    note: "none",
    failure: undefined,
    ...more,
  } as ViewTurn;
}

const CODE = viewTurn({
  role: "assistant",
  text: "Here:\n\n```js\nconst total = 1 + 2; // sum\n```\n\nAnd a list:\n\n- one\n- two",
  at: 1,
  model: "coder-medium",
  state: "complete",
});

const QUESTION: ViewQuestion = {
  question: "Which store?",
  choices: [{ label: "Local storage", detail: "Kept in this browser." }, { label: "The server" }],
  ask: 7,
};

const COMMAND: ViewCommand = {
  text: "npm test",
  state: "asking",
  ask: 8,
  folder: "/work/project",
  reasons: ["It is not on your list."],
  list: "offered",
};

/** The states the inventory walks: a plain conversation, then each kind of card waiting. */
function busiestStates(): ViewState[] {
  const user: ViewTurn = { role: "user", text: "go" } as ViewTurn;
  const card = (call: Record<string, unknown>): ViewTurn =>
    answer({
      pending: true,
      steps: [{ blocks: [], calls: [call] }],
    } as unknown as Partial<Assistant>);
  return [
    state({ turns: [user, CODE] }),
    state({
      turns: [
        user,
        card({
          icon: "tool",
          label: AGENT_PANEL.toolQuestion,
          target: QUESTION.question,
          status: "awaiting",
          note: "",
          group: "groupQuestion",
          question: QUESTION,
        }),
      ],
      phase: "approval",
      since: Date.now(),
    }),
    state({
      turns: [
        user,
        card({
          icon: "tool",
          label: "Command",
          target: "npm test",
          status: "awaiting",
          note: undefined,
          group: "groupCommand",
          command: COMMAND,
        }),
      ],
      phase: "approval",
      since: Date.now(),
    }),
    state({
      turns: [
        user,
        card({
          icon: "edit",
          label: AGENT_PANEL.toolEdit,
          target: "src/shop.js",
          status: "awaiting",
          note: undefined,
          group: "groupEdit",
        }),
      ],
      phase: "approval",
      since: Date.now(),
    }),
  ];
}

const CONTROL_TAGS = new Set(["BUTTON", "INPUT", "TEXTAREA", "SELECT", "SUMMARY", "A"]);
const CONTROL_ROLES = new Set([
  "button",
  "menuitem",
  "menuitemradio",
  "menuitemcheckbox",
  "tab",
  "option",
  "checkbox",
  "radio",
  "link",
  "dialog",
  "listbox",
  "menu",
  "tablist",
]);

/** The elements shown (a hidden element and what is below it are left out, as a reader does). */
function shown(root: FakeElement): FakeElement[] {
  const out: FakeElement[] = [];
  for (const child of root.children) {
    if (child instanceof FakeElement && !child.hidden) {
      out.push(child, ...shown(child));
    }
  }
  return out;
}

function isControl(element: FakeElement): boolean {
  const role = element.getAttribute("role");
  const tabIndex = (element as unknown as { tabIndex?: number }).tabIndex;
  return (
    CONTROL_TAGS.has(element.tagName) ||
    (role !== null && CONTROL_ROLES.has(role)) ||
    (typeof tabIndex === "number" && tabIndex >= 0)
  );
}

/** The name a screen reader gives the element, as far as the fake document can tell. */
function nameOf(element: FakeElement): string {
  return (
    element.getAttribute("aria-label") ??
    element.getAttribute("aria-labelledby") ??
    (element.title !== "" ? element.title : undefined) ??
    element.textContent
  ).trim();
}

function describeControl(element: FakeElement): string {
  return element.tagName + "." + element.className.split(" ").join(".");
}

function draw(page: FakeWindow, next: ViewState): void {
  page.receive({ type: "state", state: next });
}

function one(page: FakeWindow, className: string): FakeElement {
  const found = page.app.byClass(className)[0];
  assert.ok(found !== undefined, className);
  return found;
}

function setActive(page: FakeWindow, element: FakeElement | undefined): void {
  (page.sandbox.document as { activeElement?: unknown }).activeElement = element;
}

describe("the panel for a screen reader and the keyboard (Lot P8j, D-105)", () => {
  it("names every control it draws, in its busiest states, History open or not", () => {
    let walked = 0;
    for (const next of busiestStates()) {
      for (const history of [false, true]) {
        const page = start();
        draw(page, next);
        if (history) {
          one(page, "history-toggle").dispatch("click");
        } else {
          // The menus open: the mode's and the message's.
          one(page, "mode-chip").dispatch("click");
          page.app.byClass("message-actions")[0]?.dispatch("click");
        }
        for (const element of shown(page.app)) {
          if (!isControl(element)) {
            continue;
          }
          walked++;
          assert.notEqual(
            nameOf(element),
            "",
            "a control with no name: " + describeControl(element),
          );
        }
      }
    }
    assert.ok(walked > 40, "the inventory walked " + walked + " controls");
  });

  it("gives each control with a state its state, and puts none out of the Tab order's sequence", () => {
    for (const next of busiestStates()) {
      const page = start();
      draw(page, next);
      for (const element of page.app.descendants()) {
        const tabIndex = (element as unknown as { tabIndex?: number }).tabIndex;
        assert.ok(
          typeof tabIndex !== "number" || tabIndex <= 0,
          "a positive tabindex reorders the keyboard: " + describeControl(element),
        );
        const role = element.getAttribute("role");
        if (role === "tab") {
          assert.ok(element.getAttribute("aria-selected") !== null, describeControl(element));
        }
        if (role === "menuitemradio" || role === "menuitemcheckbox") {
          assert.ok(element.getAttribute("aria-checked") !== null, describeControl(element));
        }
      }
    }
  });

  it("gives each message a heading a screen reader can jump to, with no text of its own", () => {
    const page = start();
    draw(page, state({ turns: [{ role: "user", text: "go" } as ViewTurn, CODE] }));
    const headings = page.app.byClass("turn-heading");
    assert.deepEqual(
      headings.map((heading) => [heading.getAttribute("role"), heading.getAttribute("aria-level")]),
      [
        ["heading", "2"],
        ["heading", "2"],
      ],
    );
    assert.deepEqual(
      headings.map((heading) => heading.getAttribute("aria-label")),
      [ACCESS_PANEL.headingYou, ACCESS_PANEL.headingAnswer + " coder-medium"],
    );
    assert.ok(headings.every((heading) => heading.textContent === ""));
    const turns = one(page, "turns");
    assert.equal(turns.getAttribute("role"), "region");
    assert.equal(turns.getAttribute("aria-label"), ACCESS_PANEL.turnsLabel);
  });

  it("says once and briefly that an answer ended, how, and nothing on a tab change", () => {
    const page = start();
    const user = { role: "user", text: "go" } as ViewTurn;
    const status = one(page, "sr-status");
    draw(page, state({ turns: [user, answer({ pending: true })], phase: "answering", since: 1 }));
    const answering = status.textContent;
    assert.notEqual(answering, "");
    page.receive({ type: "answer", index: 1, turn: answer({}), phase: "idle" });
    assert.equal(status.textContent, ACCESS_PANEL.announceFinished);
    // Again: a failure is said with its sentence.
    draw(page, state({ turns: [user, answer({ pending: true })], phase: "answering", since: 1 }));
    draw(page, state({ turns: [user, answer({ failure: "The server did not answer." })] }));
    assert.equal(status.textContent, ACCESS_PANEL.announceFailed + " The server did not answer.");
    // A stop says the stop's note.
    draw(page, state({ turns: [user, answer({ pending: true })], phase: "answering", since: 1 }));
    draw(page, state({ turns: [user, answer({ note: "stoppedAnswering" })] }));
    assert.equal(status.textContent, labels()["stoppedAnswering"]);
    // Another conversation shown while this one worked: nothing is said of it.
    draw(page, state({ turns: [user, answer({ pending: true })], phase: "answering", since: 1 }));
    const during = status.textContent;
    draw(page, state({ conversationId: "c2", turns: [user, answer({})] }));
    assert.equal(status.textContent, during);
  });

  it("keeps the keyboard on its button through a redraw, and never takes it from the composer", () => {
    const page = start();
    const user = { role: "user", text: "go" } as ViewTurn;
    draw(page, state({ turns: [user, CODE] }));
    const copy = page.app.byClass("copy-code")[0];
    assert.ok(copy !== undefined, "the code block's copy button");
    setActive(page, copy);
    draw(page, state({ turns: [user, CODE] }));
    const again = page.app.byClass("copy-code")[0];
    assert.ok(again !== undefined && again !== copy, "drawn again");
    assert.equal(again.focused, true, "the same button of the same message has the keyboard");
    // A button gone (the card answered): the message's heading keeps the place.
    const heading = page.app.byClass("turn-heading")[1];
    setActive(page, page.app.byClass("copy-code")[0]);
    draw(page, state({ turns: [user, answer({})] }));
    const now = page.app.byClass("turn-heading")[1];
    assert.ok(now !== heading && now?.focused === true, "the answer's heading");
    // The composer keeps the keyboard: nothing of the conversation takes it.
    const composer = one(page, "input");
    setActive(page, composer);
    draw(page, state({ turns: [user, CODE] }));
    assert.ok(page.app.descendants().every((element) => !element.focused || element === composer));
  });

  it("brings the keyboard to the last answer's heading, or to the composer with none", () => {
    const page = start();
    const user = { role: "user", text: "go" } as ViewTurn;
    draw(page, state({ turns: [] }));
    const composer = one(page, "input");
    composer.focused = false;
    page.receive({ type: "focusAnswer" });
    assert.equal(composer.focused, true);
    draw(page, state({ turns: [user, CODE, user, answer({ blocks: [] })] }));
    page.receive({ type: "focusAnswer" });
    const headings = page.app.byClass("turn-heading");
    assert.equal(headings[3]?.focused, true, "the heading of the last answer");
    assert.equal(headings[1]?.focused, false);
  });

  // The morning's human test of P8j (21 December 2026): in the real VS Code the command left the
  // keyboard on the page's body, and `scrollIntoView` moved the whole page, cutting its top bar.
  it("gives the heading the focus again when the editor hands the page the focus back", () => {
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
      maxImageBytes: 1000,
    });
    const user = { role: "user", text: "go" } as ViewTurn;
    draw(page, state({ turns: [user, CODE] }));
    page.receive({ type: "focusAnswer" });
    const heading = page.app.byClass("turn-heading")[1];
    const composer = one(page, "input");
    assert.ok(heading !== undefined);
    heading.focused = false;
    composer.focused = false;
    returned.forEach((listener) => listener({}));
    assert.equal(heading.focused, true, "the heading again");
    assert.equal(composer.focused, false, "not the composer");
    // Focus Input afterwards wins: the composer, not the heading.
    page.receive({ type: "focus" });
    heading.focused = false;
    composer.focused = false;
    returned.forEach((listener) => listener({}));
    assert.equal(composer.focused, true);
    assert.equal(heading.focused, false);
  });

  it("scrolls only the list of messages, never the page", () => {
    const body = /function focusLastAnswer\(\) \{[\s\S]*?\n {2}\}\n/.exec(SCRIPT)?.[0] ?? "";
    assert.ok(body !== "");
    assert.doesNotMatch(body, /scrollIntoView/);
    assert.match(body, /turnsView\.scrollTop \+=/);
  });

  it("asks for no motion when the system asks for less, whatever drew it", () => {
    const css = readText("media/panel.css");
    const last = css.lastIndexOf("@media (prefers-reduced-motion: reduce)");
    assert.ok(last > 0);
    const rule = css.slice(last, css.indexOf("\n}\n", last));
    assert.match(rule, /\*,\s*\*::before,\s*\*::after/);
    assert.match(rule, /animation-duration: 0\.01ms !important/);
    assert.match(rule, /transition-duration: 0\.01ms !important/);
  });
});
