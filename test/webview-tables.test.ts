/**
 * The card of a calculation (Lot P6c, D-082), run in the fake document: the question, the figure
 * and its source as plain text, a warning and a cut that are never hidden, and the questions that
 * gave no figure.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { describe, it } from "node:test";
import { AGENT_PANEL, PANEL, TABLE_PANEL } from "../src/messages";
import { MAX_MESSAGE_CHARS, type ViewState, type ViewTable, type ViewTurn } from "../src/protocol";
import { labels } from "../src/session";
import { fakeWindow, type FakeElement, type FakeWindow } from "./support/fake-dom";
import { readText } from "./support/repo";

const SCRIPT = readText("media/panel.js");

function show(table: ViewTable, status = "done", more: Record<string, unknown> = {}): FakeWindow {
  const page = fakeWindow();
  vm.runInNewContext(SCRIPT, page.sandbox);
  page.receive({
    type: "labels",
    labels: labels(),
    maxChars: MAX_MESSAGE_CHARS,
    tooLong: PANEL.tooLong(MAX_MESSAGE_CHARS),
    maxImageBytes: 1000,
  });
  const call = {
    icon: "tool",
    label: AGENT_PANEL.toolTable,
    target: "data/site.ods",
    status,
    note: status === "failed" ? "not computed" : "",
    group: "groupTable",
    table,
  };
  const turn = {
    role: "assistant",
    model: "cabinet-code",
    blocks: [],
    pending: false,
    note: undefined,
    failure: undefined,
    steps: [{ blocks: [], calls: [call] }],
    ...more,
  } as unknown as ViewTurn;
  const state: ViewState = {
    conversationId: "c1",
    turns: [{ role: "user", text: "go" }, turn],
    phase: "idle",
    since: undefined,
    models: ["cabinet-code"],
    model: "cabinet-code",
    history: [],
    notice: undefined,
    draft: undefined,
  };
  page.receive({ type: "state", state });
  return page;
}

function one(page: FakeWindow, className: string): FakeElement {
  const found = page.app.byClass(className)[0];
  assert.ok(found !== undefined, className);
  return found;
}

const FIGURE: ViewTable = {
  question: "Total de Amount",
  columns: ["sum(Amount)"],
  rows: [["21825.3"]],
  source: ["data/site.ods", "sheet Journal", "26 rows counted", "no condition"],
};

describe("the card of a calculation", () => {
  it("shows the question, the figure and where it comes from", () => {
    const page = show(FIGURE);
    const card = one(page, "table-call");
    assert.ok(card.textContent.includes(AGENT_PANEL.toolTable));
    assert.equal(one(page, "table-asked").textContent, `${TABLE_PANEL.tableAsked} Total de Amount`);
    assert.equal(one(page, "table-figures").textContent, "sum(Amount)21825.3");
    const source = one(page, "table-source").textContent;
    for (const fact of FIGURE.source ?? []) {
      assert.ok(source.includes(fact), fact);
    }
    for (const absent of ["table-warning", "table-cut", "table-total", "table-rows"]) {
      assert.equal(page.app.byClass(absent).length, 0, absent);
    }
  });

  it("draws several rows as a table the keyboard can reach, with its total and its cut", () => {
    const page = show({
      question: "Total de Amount par Client",
      columns: ["Client", "sum(Amount)"],
      rows: [
        ["<b>Alpha</b>", "120.5"],
        ["Beta", "-80"],
      ],
      total: "40.5",
      cut: "Shown: 2 of 80 rows.",
      source: ["data/site.ods"],
    });
    assert.equal((one(page, "table-rows") as unknown as { tabIndex: number }).tabIndex, 0);
    assert.ok(one(page, "table-rows").textContent.includes("<b>Alpha</b>"), "as text");
    assert.deepEqual(
      page.app.byClass("number").map((cell) => cell.textContent),
      ["120.5", "-80"],
    );
    assert.equal(one(page, "table-total").textContent, `${TABLE_PANEL.tableTotal}: 40.5`);
    assert.equal(one(page, "table-cut").textContent, "Shown: 2 of 80 rows.");
  });

  it("says a doubt on the card, before the figure, and under the answer", () => {
    const warning = "Check this figure, it may not be the one asked: no group was made.";
    const page = show({ ...FIGURE, warning }, "done", { tableDoubt: warning });
    const card = one(page, "table-call").textContent;
    assert.ok(card.indexOf(warning) >= 0 && card.indexOf(warning) < card.indexOf("21825.3"));
    assert.equal(one(page, "table-doubt").textContent, warning);
  });

  it("shows what was asked when no figure came", () => {
    const page = show({ question: "Total de Amount" }, "failed");
    assert.ok(one(page, "table-call").textContent.includes("not computed"));
    assert.ok(one(page, "table-asked").textContent.includes("Total de Amount"));
    assert.equal(page.app.byClass("table-figures").length, 0);
  });
});
