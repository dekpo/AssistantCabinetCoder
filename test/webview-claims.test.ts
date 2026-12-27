/**
 * Lot M1 (D-137): the line of an answer's claims and the step sent back once, in the fake
 * document: plain text, the warning colour only for a contradiction, nothing under an answer
 * still coming.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { describe, it } from "node:test";
import { CLAIMS_PANEL, PANEL } from "../src/messages";
import { MAX_MESSAGE_CHARS, type ViewRound, type ViewState, type ViewTurn } from "../src/protocol";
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

function show(
  page: FakeWindow,
  given: { claims?: Assistant["claims"]; steps?: ViewRound[]; pending?: boolean },
): void {
  const pending = given.pending ?? false;
  const answer: Assistant = {
    role: "assistant",
    model: "coder-medium",
    blocks: [{ kind: "paragraph", inlines: [{ kind: "text", text: "All tests pass." }] }],
    pending,
    note: "none",
    failure: undefined,
    ...(given.claims === undefined ? {} : { claims: given.claims }),
    ...(given.steps === undefined ? {} : { steps: given.steps }),
  };
  const state: ViewState = {
    conversationId: "c1",
    turns: [{ role: "user", text: "change it" }, answer],
    phase: pending ? "answering" : "idle",
    since: undefined,
    models: ["coder-medium"],
    model: "coder-medium",
    history: [],
    notice: undefined,
    draft: undefined,
  };
  page.receive({ type: "state", state });
}

const NOT_RUN = "This answer says the tests pass, but no test run happened after the last change.";

describe("the line of an answer's claims", () => {
  it("draws the sentence as plain text, in the warning colour for a contradiction", () => {
    const page = start();
    const line = "This answer says it made changes, but no change was applied in it.";
    show(page, { claims: { line, contradicted: true } });
    const [drawn] = page.app.byClass("claims-line");
    assert.ok(drawn !== undefined);
    assert.equal(drawn.textContent, line);
    assert.ok(drawn.className.split(" ").includes("contradicted"));
  });

  it("keeps an unproved claim neutral", () => {
    const page = start();
    show(page, { claims: { line: NOT_RUN } });
    const [drawn] = page.app.byClass("claims-line");
    assert.ok(drawn !== undefined);
    assert.equal(drawn.className, "claims-line");
    const css = readText("media/panel.css");
    const at = css.indexOf(".claims-line {");
    assert.ok(at > 0);
    assert.match(
      css.slice(at, css.indexOf("}", at)),
      /color: var\(--vscode-descriptionForeground\)/,
    );
    const warn = css.indexOf(".claims-line.contradicted {");
    assert.match(css.slice(warn, css.indexOf("}", warn)), /--vscode-editorWarning-foreground/);
  });

  it("draws nothing under an answer still coming, nor without a line", () => {
    const page = start();
    show(page, { claims: { line: NOT_RUN }, pending: true });
    assert.equal(page.app.byClass("claims-line").length, 0);
    show(page, {});
    assert.equal(page.app.byClass("claims-line").length, 0);
  });

  it("says, in its step, that an answer was sent back once", () => {
    const page = start();
    const sentBack = `${CLAIMS_PANEL.sentBack} ${NOT_RUN}`;
    show(page, {
      steps: [
        {
          blocks: [{ kind: "paragraph", inlines: [{ kind: "text", text: "All tests pass." }] }],
          calls: [],
          sentBack,
        },
      ],
    });
    const [drawn] = page.app.byClass("sent-back");
    assert.ok(drawn !== undefined);
    assert.equal(drawn.textContent, sentBack);
  });
});
