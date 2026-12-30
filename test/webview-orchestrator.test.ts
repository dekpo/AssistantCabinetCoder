/**
 * Lot M4 (D-140): the orchestrator's lines in the fake document: the completion gate's verdict on
 * the card, a requirement whose step changed another requirement's files, and the panel's own line
 * where it moved on to the next requirement. Plain text only.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { describe, it } from "node:test";
import { MISSION_PANEL, ORCHESTRATOR_PANEL, PANEL, describeFocus } from "../src/messages";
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

const OFF_TOPIC = ORCHESTRATOR_PANEL.offTopic.replace("{ids}", "<b>R2</b>");

const MISSION: ViewMission = {
  turn: 1,
  request: 0,
  state: "done",
  line: "2 requirements",
  note: MISSION_PANEL.missionDone,
  requirements: [
    { id: "R1", text: "Make total add", state: "verified", stateText: "Verified" },
    {
      id: "R2",
      text: "Make count give the length",
      state: "blocked",
      stateText: "Blocked",
      offTopic: OFF_TOPIC,
    },
  ],
  gate: ORCHESTRATOR_PANEL.gateIncomplete,
};

describe("the orchestrator's lines on the card", () => {
  it("show the gate's verdict and a step's other files, as plain text", () => {
    const page = start();
    show(page, { mission: MISSION });
    assert.deepEqual(
      page.app.byClass("mission-gate").map((node) => node.textContent),
      [ORCHESTRATOR_PANEL.gateIncomplete],
    );
    const offTopic = page.app.byClass("requirement-off-topic").map((node) => node.textContent);
    assert.deepEqual(offTopic, [OFF_TOPIC]);
    assert.ok(offTopic[0]?.includes("<b>R2</b>"), "markup stays text");
  });

  it("draw nothing while the work goes on, nor for a requirement on its own files", () => {
    const page = start();
    const plain: ViewMission = { ...MISSION, requirements: MISSION.requirements.slice(0, 1) };
    delete plain.gate;
    show(page, { mission: plain });
    assert.equal(page.app.byClass("mission-gate").length, 0);
    assert.equal(page.app.byClass("requirement-off-topic").length, 0);
  });

  it("say, in a step, that the panel moved on to the next requirement", () => {
    const page = start();
    const line = describeFocus({ kind: "next", requirement: "R2" });
    show(page, {
      steps: [
        {
          blocks: [{ kind: "paragraph", inlines: [{ kind: "text", text: "R1 is done." }] }],
          calls: [],
          nextStep: line,
        },
      ],
    });
    const [drawn] = page.app.byClass("next-step");
    assert.ok(drawn !== undefined);
    assert.equal(drawn.textContent, line);
    assert.equal(line, "The panel moved on to R2.");
  });
});
