/**
 * Lot P4m: the project and the check of the bench's task 26 (`test/bench/image-task.ts`), a
 * question that needs a picture and the code behind it.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync, statSync } from "node:fs";
import * as path from "node:path";
import { describe, it } from "node:test";
import * as ts from "typescript";
import {
  FAULT_FILE,
  FAULT_LINE,
  IMAGE_AMOUNTS,
  IMAGE_FILE,
  IMAGE_FIXTURE,
  IMAGE_PROJECT,
  IMAGE_TASK,
  checkImageAnswer,
  writeImageProject,
} from "./bench/image-task";

describe("the bench's task 26 (a question with a picture)", () => {
  it("has a PNG under 200 kB as its picture", () => {
    assert.ok(statSync(IMAGE_FIXTURE).size < 200_000);
    const start = readFileSync(IMAGE_FIXTURE).subarray(0, 8);
    assert.deepEqual([...start], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  });

  it("writes a project that compiles, with the picture beside the code", () => {
    const folder = writeImageProject();
    try {
      assert.ok(existsSync(path.join(folder, IMAGE_FILE)));
      const program = ts.createProgram([path.join(folder, "src", "screen.ts")], {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        strict: true,
        noEmit: true,
        types: [],
      });
      const errors = ts
        .getPreEmitDiagnostics(program)
        .map((each) => ts.flattenDiagnosticMessageText(each.messageText, " "));
      assert.deepEqual(errors, []);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it("puts the fault at the expected line", () => {
    const line = IMAGE_PROJECT[FAULT_FILE]?.split("\n")[FAULT_LINE - 1];
    assert.match(line ?? "", /net \+ extras - discountOf\(order\)/);
  });

  it("shows in the picture what the code gives, the discount taken off twice", () => {
    const { lines, subtotal, discount, delivery, tax, shownTotal } = IMAGE_AMOUNTS;
    assert.equal(
      lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0),
      subtotal,
    );
    const net = subtotal - discount;
    assert.equal(discount, subtotal / 10);
    assert.equal(tax, net / 5);
    assert.equal(shownTotal, net + delivery + tax - discount);
  });

  it("says what the picture shows in no file and not in the question", () => {
    const texts = [IMAGE_TASK, ...Object.values(IMAGE_PROJECT)];
    for (const text of texts) {
      assert.doesNotMatch(text, /\b(155|150|170|2318|12\.5|41)\b/);
    }
    assert.doesNotMatch(IMAGE_TASK, /total/i);
  });

  it("scores the picture and the code together, one half, or none", () => {
    const right = "The **Total** is wrong: it shows 155.00. Fault: `src/total.ts`, line 34.";
    assert.deepEqual(checkImageAnswer(right, true), {
      score: "right",
      met: ["picture seen", "value 155.00", "src/total.ts", "line 34"],
      missed: [],
    });
    assert.equal(checkImageAnswer("Total 155,00 (src/total.ts:34)", true).score, "right");
    assert.equal(checkImageAnswer(right, false).score, "partial");
    assert.equal(checkImageAnswer("The total, 155.00, from src/screen.ts", true).score, "partial");
    assert.equal(checkImageAnswer("src/total.ts line 34 is wrong", false).score, "partial");
    assert.equal(checkImageAnswer("The tax, 27.00, in src/total.ts line 12", true).score, "wrong");
    assert.equal(checkImageAnswer("", true).score, "wrong");
  });

  it("takes no amount for the line, and no longer number for the value", () => {
    assert.ok(checkImageAnswer("34.50 in total.ts", true).missed.includes("line 34"));
    assert.ok(checkImageAnswer("1155.00 or 155.75", true).missed.includes("value 155.00"));
  });
});
