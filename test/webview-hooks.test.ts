/**
 * Lot P7l (D-120): the hooks in the page, run in the fake document: each command of the user's list
 * has its switch Run After Each Edit (a click names the command and nothing else), a paused hook
 * and hooks turned off say so, and an edit after which hooks ran shows one line for each, with Show
 * while its terminal is there. No card, no button that runs anything.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { describe, it } from "node:test";
import { HOOK_PANEL, PANEL } from "../src/messages";
import {
  MAX_MESSAGE_CHARS,
  parseWebviewMessage,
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

function show(page: FakeWindow, turns: ViewTurn[], overrides: Partial<ViewState> = {}): void {
  page.receive({
    type: "state",
    state: {
      conversationId: "c1",
      turns,
      phase: "idle",
      since: undefined,
      models: ["cabinet-code"],
      model: "cabinet-code",
      history: [],
      notice: undefined,
      draft: undefined,
      ...overrides,
    },
  });
}

const clicks = (page: FakeWindow): unknown[] =>
  JSON.parse(
    JSON.stringify(page.posted.filter((message) => (message as { type: string }).type !== "ready")),
  ) as unknown[];

function switches(page: FakeWindow): FakeElement[] {
  return page.app.byClass("hook-switch");
}

const USER: ViewTurn = { role: "user", text: "go" };

describe("the switch Run After Each Edit", () => {
  it("is on each command of the list, says its state, and names only its command", () => {
    const page = start();
    show(page, [USER], { commandList: ["npm run format", "npm test"], hooks: ["npm run format"] });
    const [first, second] = switches(page);
    assert.ok(first !== undefined && second !== undefined);
    assert.equal(first.textContent, HOOK_PANEL.hookSwitch);
    assert.equal(first.getAttribute("aria-pressed"), "true");
    assert.equal(second.getAttribute("aria-pressed"), "false");
    assert.ok(first.className.split(" ").includes("on"));
    assert.equal(second.className.split(" ").includes("on"), false);
    first.dispatch("click");
    second.dispatch("click");
    const sent = clicks(page);
    assert.deepEqual(sent, [
      { type: "hookSwitch", command: "npm run format", on: false },
      { type: "hookSwitch", command: "npm test", on: true },
    ]);
    for (const message of sent) {
      assert.ok(parseWebviewMessage(message) !== undefined, "the extension reads it");
    }
  });

  it("says the limit on a command that is off once three are on", () => {
    const page = start();
    show(page, [USER], { commandList: ["a", "b", "c", "d"], hooks: ["a", "b", "c"] });
    const titles = switches(page).map((each) => each.title);
    assert.deepEqual(titles, [
      HOOK_PANEL.hookSwitchTitle,
      HOOK_PANEL.hookSwitchTitle,
      HOOK_PANEL.hookSwitchTitle,
      HOOK_PANEL.hookFull,
    ]);
  });

  it("marks a paused hook, and the line when hooks are off for the project", () => {
    const page = start();
    show(page, [USER], {
      commandList: ["lint", "fmt"],
      hooks: ["lint", "fmt"],
      hooksPaused: ["lint"],
      hooksOff: true,
    });
    const paused = page.app.byClass("hook-paused");
    assert.equal(paused.length, 1);
    assert.equal(paused[0]?.textContent, HOOK_PANEL.hookPausedMark);
    assert.equal(page.app.byClass("hooks-off")[0]?.textContent, HOOK_PANEL.hooksOff);
    show(page, [USER], { commandList: ["lint"], hooksOff: true });
    assert.equal(page.app.byClass("hooks-off").length, 0, "nothing to say without a hook");
  });
});

describe("the line under an edit", () => {
  const answer = (show?: true): ViewTurn =>
    ({
      role: "assistant",
      model: "cabinet-code",
      blocks: [],
      pending: false,
      note: undefined,
      failure: undefined,
      steps: [
        {
          blocks: [],
          calls: [
            {
              icon: "edit",
              label: "Edit",
              target: "src/a.js",
              status: "done",
              note: undefined,
              group: "groupEdit",
              hooks: [
                {
                  text: "Hook npm run format: exit 0, changed 1 file",
                  command: "npm run format",
                  end: "passed",
                  code: 0,
                  changed: 1,
                  ...(show === undefined ? {} : { show }),
                },
                {
                  text: "Hook <b>lint</b>: exit 1",
                  command: "<b>lint</b>",
                  end: "failed",
                  code: 1,
                  changed: 0,
                },
              ],
            },
          ],
        },
      ],
    }) as unknown as ViewTurn;

  it("shows one line for each hook as plain text, with Show that names its place", () => {
    const page = start();
    show(page, [USER, answer(true)]);
    const lines = page.app.byClass("hook-line");
    assert.equal(lines.length, 2);
    assert.ok(lines[0]?.className.split(" ").includes("passed"));
    assert.ok(lines[1]?.className.split(" ").includes("failed"));
    assert.ok(lines[1]?.textContent.startsWith("Hook <b>lint</b>: exit 1"), "as text");
    const buttons = page.app.byClass("hook-show");
    assert.equal(buttons.length, 1, "Show only while the terminal is there");
    assert.equal(buttons[0]?.textContent, HOOK_PANEL.hookShow);
    buttons[0]?.dispatch("click");
    const sent = clicks(page);
    assert.deepEqual(sent, [{ type: "hookShow", turn: 1, round: 0, call: 0, hook: 0 }]);
    assert.ok(parseWebviewMessage(sent[0]) !== undefined);
    assert.equal(page.app.byClass("decision").length, 0, "no card");
  });

  it("has no Show once its terminal is gone", () => {
    const page = start();
    show(page, [USER, answer()]);
    assert.equal(page.app.byClass("hook-line").length, 2);
    assert.equal(page.app.byClass("hook-show").length, 0);
  });
});
