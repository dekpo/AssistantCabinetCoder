/**
 * Lot R4 (D-149, step 4g): in a mission's test step, an edit of the code is refused (`tests_only`).
 * `coder-compact` made that edit twice during the step, then ended the step; the mission opened the
 * implementation step and told it to write the code; the very same edit was then refused for ever
 * as "this exact call was already made twice" (task 52, 0 of 6 where it usually has 6). With the
 * option on, the count of identical calls starts again where the mission opened its next step.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { AssistantTurn, ToolRound, ToolStep } from "../src/conversation";
import { REPEATS_AFTER_NEXT_STEP, timesCalled } from "../src/session";
import { readText } from "./support/repo";

const EDIT = JSON.stringify({ path: "src/duration.ts", old_text: "a", new_text: "b" });
const call = { id: "x", name: "propose_edit", arguments: EDIT };

function refused(): ToolRound {
  const step: ToolStep = {
    id: "e",
    name: "propose_edit",
    arguments: EDIT,
    result: "Not applied: in this step of the mission only test files may be changed.",
    status: "failed",
  };
  return { text: "", calls: [step] };
}
function answerOf(...steps: ToolRound[]): AssistantTurn {
  return { role: "assistant", text: "", state: "pending", steps } as AssistantTurn;
}
const nextStep: ToolRound = {
  text: "The test step is done.",
  calls: [],
  nextStep: "Now write the code.",
};

describe("the count of identical calls across a mission's steps", () => {
  it("goes on across the next step without the option, as before", () => {
    const answer = answerOf(refused(), refused(), nextStep);
    assert.equal(timesCalled(answer, call), 2);
    assert.equal(timesCalled(answer, call, false), 2);
    assert.equal(REPEATS_AFTER_NEXT_STEP, false);
  });

  it("starts again where the mission opened its next step, with the option", () => {
    assert.equal(timesCalled(answerOf(refused(), refused(), nextStep), call, true), 0);
    assert.equal(timesCalled(answerOf(refused(), refused(), nextStep, refused()), call, true), 1);
  });

  it("still counts inside one step, with the option", () => {
    assert.equal(timesCalled(answerOf(refused(), refused()), call, true), 2);
    const plain: ToolRound = { text: "I will go on.", calls: [] };
    assert.equal(timesCalled(answerOf(refused(), refused(), plain), call, true), 2);
  });

  it("is a switch of the bench, on in the panel since Lot R6 (D-151)", () => {
    assert.match(
      readText("test/bench/context-bench.ts"),
      /repeatsAfterNextStep: step4\.has\("step-reset"\)/,
    );
    assert.match(readText("src/panel.ts"), /repeatsAfterNextStep: true/);
    assert.match(
      readText("src/session.ts"),
      /timesCalled\(answer, call, this\.repeatsAfterNextStep\)/,
    );
  });
});
