/**
 * Lot M3 (D-139): the verification engine's lines in the fake document: each requirement's check
 * in sight without Details, the mission's own lines (its baseline, a regression, the scope, no test
 * command), and the step between the tests written first and the implementation. Plain text only.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { describe, it } from "node:test";
import { MISSION_PANEL, PANEL, VERIFY_PANEL } from "../src/messages";
import {
  MAX_MESSAGE_CHARS,
  type ViewMission,
  type ViewRound,
  type ViewState,
  type ViewTurn,
} from "../src/protocol";
import { labels } from "../src/session";
import { fakeWindow, type FakeWindow } from "./support/fake-dom";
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

type Assistant = Extract<ViewTurn, { role: "assistant" }>;

function show(page: FakeWindow, given: { mission?: ViewMission; steps?: ViewRound[] }): void {
  const answer: Assistant = {
    role: "assistant",
    model: "coder-medium",
    blocks: [{ kind: "paragraph", inlines: [{ kind: "text", text: "Done." }] }],
    pending: false,
    note: "none",
    failure: undefined,
    ...(given.steps === undefined ? {} : { steps: given.steps }),
  };
  const state: ViewState = {
    conversationId: "c1",
    turns: [{ role: "user", text: "change it" }, answer],
    phase: "idle",
    since: undefined,
    models: ["coder-medium"],
    model: "coder-medium",
    history: [],
    notice: undefined,
    draft: undefined,
    ...(given.mission === undefined ? {} : { mission: given.mission }),
  };
  page.receive({ type: "state", state });
}

const CHECK = `${VERIFY_PANEL.lastCheck} npm test: passed (exit code 0)`;
const MARKUP = "<b>src/x.js</b>";

const MISSION: ViewMission = {
  turn: 1,
  request: 0,
  state: "done",
  line: "1 requirement",
  note: MISSION_PANEL.missionDone,
  requirements: [
    { id: "R1", text: "Make total add", state: "verified", stateText: "Verified", check: CHECK },
  ],
  facts: [
    `${VERIFY_PANEL.baseline} npm test: passed (exit code 0)`,
    `${VERIFY_PANEL.outside} ${MARKUP}`,
  ],
};

describe("the engine's lines on the card", () => {
  it("show each requirement's check and the mission's own lines, as plain text", () => {
    const page = start();
    show(page, { mission: MISSION });
    assert.deepEqual(
      page.app.byClass("requirement-check").map((node) => node.textContent),
      [CHECK],
    );
    const facts = page.app.byClass("mission-fact").map((node) => node.textContent);
    assert.deepEqual(facts, MISSION.facts);
    assert.ok(facts[1]?.includes(MARKUP), "markup stays text");
  });

  it("draw nothing when the engine said nothing", () => {
    const page = start();
    const plain: ViewMission = { ...MISSION };
    delete plain.facts;
    show(page, {
      mission: {
        ...plain,
        requirements: [{ id: "R1", text: "x", state: "pending", stateText: "Not started" }],
      },
    });
    assert.equal(page.app.byClass("requirement-check").length, 0);
    assert.equal(page.app.byClass("mission-fact").length, 0);
  });

  it("say, in its step, that the panel ran the new tests then asked for the implementation", () => {
    const page = start();
    show(page, {
      steps: [
        {
          blocks: [
            { kind: "paragraph", inlines: [{ kind: "text", text: "The test is written." }] },
          ],
          calls: [],
          nextStep: VERIFY_PANEL.nextStep,
        },
      ],
    });
    const [drawn] = page.app.byClass("next-step");
    assert.ok(drawn !== undefined);
    assert.equal(drawn.textContent, VERIFY_PANEL.nextStep);
  });
});
