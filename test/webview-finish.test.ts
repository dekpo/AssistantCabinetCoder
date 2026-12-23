/**
 * The webview's drawing of Lot P1: tables, and the copy icon of every code block, whose click
 * posts the turn's index and the block's rank only. Run in the fake document, like
 * test/webview.test.ts; the page's third icon set is checked as the first two are.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { describe, it } from "node:test";
import { PANEL } from "../src/messages";
import { CODE_ICONS, ICONS, TOOL_ICONS, newNonce, panelHtml } from "../src/page";
import { MAX_COPY_INDEX, MAX_MESSAGE_CHARS, type ViewState } from "../src/protocol";
import { labels, viewTurn } from "../src/session";
import { TABLE_TEXT } from "./stub-gateway/stub";
import { FakeElement, fakeWindow, type FakeWindow } from "./support/fake-dom";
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
  });
  return page;
}

function state(turns: ViewState["turns"]): ViewState {
  return {
    conversationId: "mi9xk2ab-0123abcd",
    turns,
    phase: "idle",
    since: undefined,
    models: ["cabinet-chat"],
    model: "cabinet-chat",
    history: [],
    notice: undefined,
    draft: undefined,
  };
}

function iconOf(element: FakeElement): string | null {
  const svg = element.children[0];
  return svg instanceof FakeElement ? svg.getAttribute("data-icon") : null;
}

function answer(text: string, steps: string[] = []) {
  return viewTurn({
    role: "assistant",
    text,
    at: 1,
    model: "cabinet-chat",
    state: "complete",
    ...(steps.length === 0
      ? {}
      : { steps: steps.map((stepText) => ({ text: stepText, calls: [] })) }),
  });
}

describe("tables in the webview", () => {
  it("draws a header row and body rows, with each column's alignment as a class", () => {
    const page = start();
    page.receive({
      type: "state",
      state: state([{ role: "user", text: "q" }, answer(TABLE_TEXT)]),
    });
    const wrap = page.app.byClass("table-wrap")[0];
    assert.ok(wrap !== undefined);
    const table = wrap.find((element) => element.tagName === "TABLE");
    assert.ok(table !== undefined);
    const heads = table.descendants().filter((element) => element.tagName === "TH");
    assert.deepEqual(
      heads.map((cell) => [cell.textContent, cell.className]),
      [
        ["Function", "align-left"],
        ["Line", "align-right"],
        ["What it does", "align-center"],
      ],
    );
    const rows = table.descendants().filter((element) => element.tagName === "TR");
    assert.equal(rows.length, 4, "a header row and three body rows");
    const cells = table.descendants().filter((element) => element.tagName === "TD");
    assert.equal(cells[0]?.find((element) => element.tagName === "CODE")?.textContent, "add");
    assert.equal(cells[2]?.find((element) => element.tagName === "STRONG")?.textContent, "a + b");
    assert.equal(cells[8]?.textContent, "uses a | b as text");
  });

  it("makes no element from a cell's text", () => {
    const page = start();
    const hostile = ["| A |", "|---|", '| <img src=x onerror="alert(1)"> |'].join("\n");
    page.receive({ type: "state", state: state([{ role: "user", text: "q" }, answer(hostile)]) });
    assert.equal(new Set(page.created).has("img"), false);
    const cell = page.app.find((element) => element.tagName === "TD");
    assert.equal(cell?.textContent, '<img src=x onerror="alert(1)">');
  });
});

describe("the copy icon of code blocks", () => {
  it("is on every code block of an answer, with the label Copy", () => {
    const page = start();
    page.receive({
      type: "state",
      state: state([{ role: "user", text: "q" }, answer(TABLE_TEXT)]),
    });
    const buttons = page.app.byClass("copy-code");
    assert.equal(buttons.length, 2);
    for (const button of buttons) {
      assert.equal(iconOf(button), "copy");
      assert.equal(button.title, PANEL.copy);
      assert.equal(button.getAttribute("aria-label"), PANEL.copy);
    }
    assert.equal(page.app.byClass("code-language")[0]?.textContent, "python");
  });

  it("posts the turn's index and the block's rank, counting the steps' blocks first, never the text", () => {
    const page = start();
    page.receive({
      type: "state",
      state: state([
        { role: "user", text: "q" },
        answer("```\nzero\n```", []),
        { role: "user", text: "again" },
        answer("```\ntwo\n```", ["```\nstep zero\n```", "```\nstep one\n```"]),
      ]),
    });
    for (const button of page.app.byClass("copy-code")) {
      button.dispatch("click");
    }
    const copies = page.posted.filter(
      (message) => (message as { type: string }).type === "copyCode",
    );
    assert.deepEqual(copies, [
      { type: "copyCode", turn: 1, block: 0 },
      { type: "copyCode", turn: 3, block: 0 },
      { type: "copyCode", turn: 3, block: 1 },
      { type: "copyCode", turn: 3, block: 2 },
    ]);
    for (const message of copies) {
      assert.equal(JSON.stringify(message).includes("zero"), false);
    }
  });

  it("shows a check mark with the label Copied for a moment after the click", async () => {
    const page = start();
    page.receive({
      type: "state",
      state: state([{ role: "user", text: "q" }, answer("```\nx\n```")]),
    });
    const button = page.app.byClass("copy-code")[0];
    assert.ok(button !== undefined);
    button.dispatch("click");
    assert.equal(iconOf(button), "accept");
    assert.equal(button.title, PANEL.copied);
    await new Promise((resolve) => setTimeout(resolve, 1700));
    assert.equal(iconOf(button), "copy");
    assert.equal(button.title, PANEL.copy);
  });

  it("names a block that an answer still arriving redraws with the same index", () => {
    const page = start();
    page.receive({ type: "state", state: state([{ role: "user", text: "q" }, answer("wait")]) });
    page.receive({ type: "answer", index: 1, turn: answer("```\nlate\n```"), phase: "answering" });
    page.app.byClass("copy-code")[0]?.dispatch("click");
    assert.deepEqual(page.posted.at(-1), { type: "copyCode", turn: 1, block: 0 });
    assert.ok(MAX_COPY_INDEX >= 1000);
  });
});

describe("the page's icons of code blocks", () => {
  it("are plain paths in a third hidden element, the first two unchanged", () => {
    const html = panelHtml({
      cspSource: "vscode-webview://abc",
      nonce: newNonce(),
      scriptUri: "vscode-webview://abc/media/panel.js",
      styleUri: "vscode-webview://abc/media/panel.css",
    });
    const block = /<div id="code-icons" hidden>([\s\S]*?)<\/div>/.exec(html);
    assert.ok(block !== null);
    const names = [...(block[1] ?? "").matchAll(/<svg data-icon="([a-z]+)"/g)].map((m) => m[1]);
    assert.deepEqual(names, ["copy"]);
    assert.deepEqual(Object.keys(CODE_ICONS), names);
    for (const pathData of Object.values(CODE_ICONS)) {
      assert.match(pathData, /^[MmLlHhVvZzAaCc0-9 .,-]+$/);
    }
    assert.equal(Object.keys(ICONS).length, 6);
    assert.equal(Object.keys(TOOL_ICONS).length, 8);
  });
});
