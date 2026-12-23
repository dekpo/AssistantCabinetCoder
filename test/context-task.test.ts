/**
 * The bench's task 23 (Lot P2g): the played editor gives the panel's own context record what the
 * real editor would, and the answer's check. The bench itself is never run here (it needs a server).
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import { after, before, describe, it } from "node:test";
import { contextFor, contextRecord, CONTEXT_TEXTS, type EditorFacts } from "../src/editorcontext";
import {
  CONTEXT_SELECTION,
  CONTEXT_TASK,
  checkContextAnswer,
  contextEditor,
} from "./bench/context-task";
import { writeMentionProject } from "./bench/mention-task";

let project: string;

before(() => {
  project = writeMentionProject();
});

after(async () => {
  await fs.rm(project, { recursive: true, force: true });
});

describe("the bench's task 23", () => {
  it("plays an editor whose selection the panel turns into the lines of lineTotal", () => {
    const editor = contextEditor(project);
    const facts = editor.facts(8192) as EditorFacts;
    const choice = contextFor(facts, editor.settings(), undefined);
    assert.equal(choice?.kind, "selection");
    assert.ok(choice !== undefined);
    const record = contextRecord(
      choice,
      facts,
      { display: CONTEXT_SELECTION.file, inside: true, pathOnly: false },
      8192,
    );
    assert.equal(record?.state, "whole");
    assert.equal(
      record?.header,
      CONTEXT_TEXTS.selection(CONTEXT_SELECTION.file, CONTEXT_SELECTION.from, CONTEXT_SELECTION.to),
    );
    assert.match(record?.body ?? "", /export function lineTotal/);
    // The quantity is outside the selection: the model must read it.
    assert.equal(/BULK_FROM_QUANTITY = 20/.test(record?.body ?? ""), false);
  });

  it("asks the same question with the context and in words", () => {
    assert.match(CONTEXT_TASK.with, /selected lines/);
    assert.match(CONTEXT_TASK.without, /lines 10 to 14 of the file src\/pricing\.ts/);
  });

  it("scores an answer right, partial or wrong", () => {
    assert.equal(
      checkContextAnswer(
        "lineTotal computes the total of a line: the discount rate from 20 items, then the tax.",
      ).score,
      "right",
    );
    assert.equal(
      checkContextAnswer("It computes the line total with tax and discount.").score,
      "partial",
    );
    assert.equal(checkContextAnswer("I do not know.").score, "wrong");
  });
});
