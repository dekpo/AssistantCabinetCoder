/**
 * Lot P8a (D-092): the line of what was checked after an answer's last change, and **Check now**,
 * in the fake document: the line is plain text, "not checked" is neutral, and a click names the
 * turn alone.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { describe, it } from "node:test";
import { COMMAND_PANEL, PANEL } from "../src/messages";
import { MAX_MESSAGE_CHARS, type ViewState, type ViewTurn } from "../src/protocol";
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

type Assistant = Extract<ViewTurn, { role: "assistant" }>;

function show(page: FakeWindow, check: Assistant["check"], pending = false): void {
  const answer: Assistant = {
    role: "assistant",
    model: "coder-medium",
    blocks: [{ kind: "paragraph", inlines: [{ kind: "text", text: "All tests pass." }] }],
    pending,
    note: "none",
    failure: undefined,
    ...(check === undefined ? {} : { check }),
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

const lines = (page: FakeWindow): FakeElement[] => page.app.byClass("check-line");
const clicks = (page: FakeWindow): unknown[] =>
  page.posted.filter((message) => (message as { type: string }).type !== "ready");

describe("the line of what was checked", () => {
  it("draws the sentence as plain text, with the verdict as its class", () => {
    const page = start();
    const line = "Tests passed after the last change: npm test (exit code 0).";
    show(page, { line, verdict: "passed" });
    const [drawn] = lines(page);
    assert.ok(drawn !== undefined);
    assert.equal(drawn.textContent, line);
    assert.ok(drawn.className.split(" ").includes("passed"));
    assert.equal(page.app.byClass("check-now").length, 0);
  });

  it("offers Check now when asked, and a click names the turn alone", () => {
    const page = start();
    show(page, {
      line: "Not checked: 1 file changed, and no test, build or lint ran after the last change.",
      verdict: "unchecked",
      checkNow: true,
    });
    const [button] = page.app.byClass("check-now");
    assert.ok(button !== undefined);
    assert.equal(button.textContent, COMMAND_PANEL.checkNow);
    button.dispatch("click");
    assert.deepEqual(JSON.parse(JSON.stringify(clicks(page))), [{ type: "checkNow", turn: 1 }]);
  });

  it("draws nothing under an answer still coming, nor without a line", () => {
    const page = start();
    show(page, { line: "Not checked.", verdict: "unchecked", checkNow: true }, true);
    assert.equal(lines(page).length, 0);
    show(page, undefined);
    assert.equal(lines(page).length, 0);
  });

  it("keeps not checked neutral: only passed and failed have a colour", () => {
    const css = readText("media/panel.css");
    const at = css.indexOf(".check-line {");
    assert.ok(at > 0);
    assert.match(
      css.slice(at, css.indexOf("}", at)),
      /color: var\(--vscode-descriptionForeground\)/,
    );
    assert.equal(/\.check-line\.(unchecked|early|running|stopped|unknown)/.test(css), false);
  });
});
