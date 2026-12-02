/**
 * Lot P2s, the fixes after the owner's human test (2 December 2026, D-055): a group that holds a
 * failed call says so on its node and in its title, the reasoning of the last step folds with the
 * rest of the work, and a display setting no longer asks the server for its model list again.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { describe, it } from "node:test";
import type { AssistantTurn, ToolRound, ToolStep } from "../src/conversation";
import { PANEL, PROGRESS_PANEL } from "../src/messages";
import { MAX_MESSAGE_CHARS, type ViewState } from "../src/protocol";
import { labels, viewTurn } from "../src/session";
import { fakeWindow, type FakeElement, type FakeWindow } from "./support/fake-dom";
import { readText } from "./support/repo";

const T0 = 1_700_000_000_000;
const SCRIPT = readText("media/panel.js");
const STYLE = readText("media/panel.css");
const DOT = String.fromCharCode(0xb7);

type Status = NonNullable<ToolStep["status"]>;

function read(file: string, status: Status): ToolStep {
  return {
    id: `c-${file}`,
    name: "read_file",
    arguments: JSON.stringify({ path: file }),
    result: "x",
    status,
  };
}

function rounds(statuses: Status[]): ToolRound[] {
  return statuses.map((status, index) => ({
    text: "",
    calls: [read(`src/f${index}.py`, status)],
    ms: 1000,
  }));
}

function answer(steps: ToolRound[], overrides: Partial<AssistantTurn> = {}): AssistantTurn {
  return {
    role: "assistant",
    text: "Final text.",
    at: T0,
    model: "cabinet-chat",
    state: "complete",
    steps,
    ...overrides,
  };
}

function start(): FakeWindow {
  const page = fakeWindow();
  vm.runInNewContext(SCRIPT, page.sandbox);
  page.receive({
    type: "labels",
    labels: labels(),
    maxChars: MAX_MESSAGE_CHARS,
    tooLong: PANEL.tooLong(MAX_MESSAGE_CHARS),
  });
  return page;
}

function show(page: FakeWindow, turn: AssistantTurn): void {
  const state: ViewState = {
    conversationId: "mi9xk2ab-0123abcd",
    turns: [{ role: "user", text: "q" }, viewTurn(turn)],
    phase: "idle",
    since: undefined,
    models: ["cabinet-chat"],
    model: "cabinet-chat",
    history: [],
    notice: undefined,
    draft: undefined,
  };
  page.receive({ type: "state", state });
}

function one(page: FakeWindow, className: string): FakeElement {
  const found = page.app.byClass(className)[0];
  assert.ok(found !== undefined, className);
  return found;
}

describe("a group that holds a failed call", () => {
  it("says so on its node and in its title, so that closed it never looks clean", () => {
    const page = start();
    show(page, answer(rounds(["done", "failed", "done", "failed", "done"])));
    const group = one(page, "tool-group");
    assert.equal(group.children[0]?.textContent, `Read 5 files ${DOT} 2 failed`);
    assert.ok(group.className.split(" ").includes("failed"));
    assert.match(STYLE, /\.threaded \.tool-group\.failed > \.tool-group-title::before/);
  });

  it("stays as it was when nothing inside failed", () => {
    const page = start();
    show(page, answer(rounds(["done", "done", "done", "done"])));
    const group = one(page, "tool-group");
    assert.equal(group.children[0]?.textContent, "Read 4 files");
    assert.equal(group.className.split(" ").includes("failed"), false);
  });

  it("words the count in the messages file, with the number to fill in", () => {
    assert.match(PROGRESS_PANEL.groupFailed, /\{n\}/);
    assert.equal(labels()["groupFailed"], PROGRESS_PANEL.groupFailed);
  });
});

describe("the reasoning of the last step", () => {
  it("folds with the work when the answer ends with the closing line", () => {
    const page = start();
    show(page, answer(rounds(["done", "done", "done"]), { reasoning: "the last thought" }));
    const work = one(page, "work");
    const inside = work.byClass("step-reasoning");
    assert.equal(inside.length, 1, "one reasoning fold, inside the work");
    assert.equal(inside[0]?.textContent.includes("the last thought"), true);
    assert.equal(page.app.byClass("step-reasoning").length, 1, "none left above the text");
  });

  it("stays above the text of an answer that has no closing line", () => {
    const page = start();
    show(page, answer([], { reasoning: "thought it through" }));
    assert.equal(page.app.byClass("work").length, 0);
    assert.equal(page.app.byClass("step-reasoning").length, 1);
  });
});

describe("the model list and the settings", () => {
  const adapter = readText("src/extension.ts");

  it("is asked again only when a setting that names the server changes", () => {
    const listed = /const SERVER_SETTINGS = \[([^\]]*)\]/.exec(adapter)?.[1] ?? "";
    const names = [...listed.matchAll(/"([A-Za-z]+)"/g)].map((match) => match[1]);
    assert.deepEqual(names, ["serverUrl", "caFile", "autoDiscover", "requestTimeoutSeconds"]);
    assert.match(adapter, /SERVER_SETTINGS\.some\(/);
    assert.doesNotMatch(adapter, /affectsConfiguration\(PREFIX\)/);
  });

  it("reads, in the connection, exactly the settings that list names", () => {
    const resolve = /async function resolve\(\)[\s\S]*?\n {2}\}\n/.exec(adapter)?.[0] ?? "";
    const read = [...resolve.matchAll(/config\.get<[a-z]+>\(\s*"([A-Za-z]+)"/g)].map(
      (match) => match[1],
    );
    assert.deepEqual(read.sort(), ["autoDiscover", "caFile", "requestTimeoutSeconds", "serverUrl"]);
  });
});
