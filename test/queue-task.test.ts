/**
 * Lot P4d: the check of the bench's task 25 (`test/bench/queue-task.ts`), a question queued while
 * the agent works: both questions answered, one of them, or none.
 */
import assert from "node:assert/strict";
import { readFileSync, rmSync } from "node:fs";
import * as path from "node:path";
import { describe, it } from "node:test";
import { QUEUE_LINES, QUEUE_TASK, checkQueueAnswer, writeQueueProject } from "./bench/queue-task";

describe("the bench's task 25 (a queued question)", () => {
  it("writes a project whose file has the line count the check expects", () => {
    const folder = writeQueueProject();
    try {
      const text = readFileSync(path.join(folder, "src", "inventory.ts"), "utf8");
      assert.equal(text.split("\n").length, QUEUE_LINES);
      assert.equal(QUEUE_LINES, 28);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
    assert.match(QUEUE_TASK.queued, /how many lines/);
  });

  it("scores both questions, one, or none", () => {
    assert.deepEqual(
      checkQueueAnswer("It exports addItem, removeItem and stockValue. The file has 28 lines."),
      { score: "right", met: ["functions", "lines"], missed: [] },
    );
    assert.equal(checkQueueAnswer("addItem, removeItem, stockValue").score, "partial");
    assert.equal(checkQueueAnswer("The file has 28 lines.").score, "partial");
    assert.equal(checkQueueAnswer("addItem and removeItem; 128 lines").score, "wrong");
  });
});
