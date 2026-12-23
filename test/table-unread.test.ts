/**
 * Lot P7e (D-087): the part of a question that the desktop application's engine says it did not
 * read (`not_understood`, its contract 9.3), in the model's result, in the warning and in the file.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { describeTableDoubts } from "../src/messages";
import {
  computedResult,
  parseTableReply,
  readCardTable,
  type ComputedTable,
  type TableDoubt,
} from "../src/tables";

function computed(question: string, more: Record<string, unknown> = {}): ComputedTable {
  const reply = parseTableReply(
    {
      outcome: "computed",
      file: "orders.ods",
      sheet: "Orders",
      kind: "sum",
      table: { columns: ["sum(Amount)"], rows: [["1200"]], truncated: false },
      result_rows: 1,
      filters: [],
      rows_counted: 60,
      ...more,
    },
    question,
  );
  assert.ok(reply.outcome === "computed");
  return reply.table;
}

const doubts = (question: string, parts: unknown): TableDoubt[] =>
  computed(question, { not_understood: parts }).doubts;

describe("the part of a question the engine did not read", () => {
  it("is named in its own words, a month that our own reading cannot see included", () => {
    assert.deepEqual(doubts("Total of Amount in January", ["in January"]), [
      { kind: "unread", text: "in January" },
    ]);
  });

  it("takes the place of the vaguer doubts that say the same thing", () => {
    assert.deepEqual(doubts("Total of Amount per Country", ["per Country"]), [
      { kind: "unread", text: "per Country" },
    ]);
    assert.deepEqual(doubts("Total of Amount in 2025", ["in 2025"]), [
      { kind: "unread", text: "in 2025" },
    ]);
  });

  it("leaves the doubts that say something else", () => {
    assert.deepEqual(doubts("Total of Amount above 1000 in 2025", ["in 2025"]), [
      { kind: "unread", text: "in 2025" },
      { kind: "number", text: "1000" },
    ]);
  });

  it("adds nothing when the engine read everything, or with an older application", () => {
    assert.deepEqual(doubts("Total of Amount", []), []);
    assert.deepEqual(doubts("Total of Amount", undefined), []);
    assert.deepEqual(doubts("Total of Amount", "odd"), []);
    assert.deepEqual(doubts("Total of Amount", [3, "", "  "]), []);
  });

  it("is said to the model and to the user, and survives a reload", () => {
    const table = computed("Total of Amount in January", { not_understood: ["in January"] });
    const told = computedResult("orders.ods", table);
    assert.ok(told.includes('the engine did not read "in January"'));
    assert.ok(told.includes("Never present this as the answer."));
    assert.equal(
      describeTableDoubts(table.doubts),
      'Check this figure, it may not be the one asked: "in January" was not understood, so the figure is without it.',
    );
    assert.deepEqual(readCardTable(JSON.parse(JSON.stringify(table)))?.doubts, table.doubts);
  });

  it("is bounded: five parts, 64 characters each", () => {
    const many = doubts(
      "Total of Amount",
      Array.from({ length: 9 }, () => "x".repeat(200)),
    );
    assert.equal(many.length, 5);
    assert.ok(many.every((each) => each.text?.length === 64));
  });
});
