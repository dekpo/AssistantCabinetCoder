/**
 * Lot M2 (D-138): the mission's card in the fake document: a region named for a screen reader,
 * each requirement's state in words, the buttons that name the mission by its message's index,
 * and the five webview messages refused when malformed.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { describe, it } from "node:test";
import { MISSION_PANEL, PANEL } from "../src/messages";
import {
  MAX_MESSAGE_CHARS,
  parseWebviewMessage,
  type ViewMission,
  type ViewState,
} from "../src/protocol";
import { labels } from "../src/session";
import { fakeWindow, type FakeWindow } from "./support/fake-dom";
import { readText } from "./support/repo";

const SCRIPT_PATH = "media/panel.js";

function start(): FakeWindow {
  const page = fakeWindow();
  vm.runInNewContext(readScript(), page.sandbox);
  page.receive({
    type: "labels",
    labels: labels(),
    maxChars: MAX_MESSAGE_CHARS,
    tooLong: PANEL.tooLong(MAX_MESSAGE_CHARS),
    maxImageBytes: 1000,
  });
  return page;
}

function readScript(): string {
  return readText(SCRIPT_PATH);
}

const MISSION: ViewMission = {
  turn: 1,
  request: 0,
  state: "proposed",
  line: "3 requirements",
  note: MISSION_PANEL.missionWaiting,
  start: true,
  edit: true,
  requirements: [
    { id: "R1", text: "Set a to 2", state: "pending", stateText: "Not started", defer: true },
    {
      id: "R2",
      text: "Set b to 2",
      state: "deferred",
      stateText: "Deferred",
      note: "deferred by the user",
    },
    {
      id: "R3",
      text: "Add a test",
      state: "pending",
      stateText: "Not started",
      optional: true,
      after: ["R1"],
      defer: true,
      shown: { doneWhen: ["the test passes"], files: ["test/a.test.js"], checks: [] },
    },
  ],
  uncovered: [{ index: 3, text: "Keep the style.", cover: true }],
};

function show(page: FakeWindow, mission: ViewMission | undefined): void {
  const state: ViewState = {
    conversationId: "c1",
    turns: [
      { role: "user", text: "do four things" },
      {
        role: "assistant",
        model: "coder-medium",
        blocks: [{ kind: "paragraph", inlines: [{ kind: "text", text: "Listed." }] }],
        pending: false,
        note: "none",
        failure: undefined,
      },
    ],
    phase: "idle",
    since: undefined,
    models: ["coder-medium"],
    model: "coder-medium",
    history: [],
    notice: undefined,
    draft: undefined,
    ...(mission === undefined ? {} : { mission }),
  };
  page.receive({ type: "state", state });
}

const clicks = (page: FakeWindow): unknown[] =>
  page.posted.filter((message) => (message as { type: string }).type !== "ready");

describe("the mission's card", () => {
  it("is a named region with a heading, and says each state in words", () => {
    const page = start();
    show(page, MISSION);
    const [card] = page.app.byClass("mission");
    assert.ok(card !== undefined);
    assert.equal(card.getAttribute("aria-label"), MISSION_PANEL.missionRegion);
    const [title] = page.app.byClass("mission-title");
    assert.equal(title?.getAttribute("role"), "heading");
    assert.deepEqual(
      page.app.byClass("requirement-state").map((node) => node.textContent),
      ["Not started", "Deferred", "Not started"],
    );
    assert.equal(
      page.app.byClass("requirement-optional")[0]?.textContent,
      MISSION_PANEL.missionOptional,
    );
    assert.equal(page.app.byClass("requirement-after")[0]?.textContent, "after R1");
    assert.equal(page.app.byClass("mission-sentence-text")[0]?.textContent, "Keep the style.");
    assert.equal(
      page.app
        .byClass("requirement-detail-value")
        .map((node) => node.textContent)
        .join(" | "),
      `the test passes | test/a.test.js | ${MISSION_PANEL.missionNoCheck}`,
    );
  });

  it("posts each click with the message's index, never a text", () => {
    const page = start();
    show(page, MISSION);
    page.app.byClass("mission-defer")[0]?.dispatch("click");
    page.app.byClass("mission-details")[2]?.dispatch("click");
    page.app.byClass("mission-cover")[0]?.dispatch("click");
    page.app.byClass("mission-edit")[0]?.dispatch("click");
    page.app.byClass("mission-start")[0]?.dispatch("click");
    assert.deepEqual(JSON.parse(JSON.stringify(clicks(page))), [
      { type: "missionDefer", turn: 0, requirement: "R1" },
      { type: "missionShow", turn: 0, requirement: "R3" },
      { type: "missionCover", turn: 0, sentence: 3 },
      { type: "missionEdit", turn: 0 },
      { type: "missionApprove", turn: 0 },
    ]);
    assert.equal(page.app.byClass("mission-details")[2]?.getAttribute("aria-expanded"), "true");
  });

  it("offers no Defer on a deferred requirement, and no Start once started", () => {
    const page = start();
    const running: ViewMission = { ...MISSION, state: "running" };
    delete running.start;
    delete running.edit;
    show(page, running);
    assert.equal(page.app.byClass("mission-defer").length, 2);
    assert.equal(page.app.byClass("mission-start").length, 0);
    assert.equal(page.app.byClass("mission-edit").length, 0);
  });

  it("is drawn only under its answer", () => {
    const page = start();
    show(page, undefined);
    assert.equal(page.app.byClass("mission").length, 0);
    show(page, { ...MISSION, turn: 5 });
    assert.equal(page.app.byClass("mission").length, 0);
  });
});

describe("the card's messages", () => {
  it("are taken as they are", () => {
    for (const message of [
      { type: "missionApprove", turn: 0 },
      { type: "missionEdit", turn: 2 },
      { type: "missionDefer", turn: 0, requirement: "R12" },
      { type: "missionShow", turn: 0, requirement: "R1" },
      { type: "missionCover", turn: 0, sentence: 59 },
    ]) {
      assert.deepEqual(parseWebviewMessage(message), message);
    }
  });

  it("are refused when malformed", () => {
    for (const message of [
      { type: "missionApprove" },
      { type: "missionApprove", turn: -1 },
      { type: "missionDefer", turn: 0 },
      { type: "missionDefer", turn: 0, requirement: "R0" },
      { type: "missionDefer", turn: 0, requirement: "r1" },
      { type: "missionShow", turn: 0, requirement: "R1000" },
      { type: "missionShow", turn: 0, requirement: "R1; drop" },
      { type: "missionCover", turn: 0, sentence: 60 },
      { type: "missionCover", turn: 0, sentence: 1.5 },
    ]) {
      assert.equal(parseWebviewMessage(message), undefined, JSON.stringify(message));
    }
  });
});
