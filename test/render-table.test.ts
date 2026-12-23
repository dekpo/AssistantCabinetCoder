/**
 * Markdown tables in `render` (Lot P1): a header row, a separator row of dashes and colons, body
 * rows; cells hold inline marks; a malformed table stays a paragraph; linear time on hostile input.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MAX_TABLE_COLUMNS,
  inlineText,
  renderBlocks,
  splitRow,
  type Block,
  type Inline,
} from "../src/render";
import { TABLE_TEXT } from "./stub-gateway/stub";

type Table = Extract<Block, { kind: "table" }>;

function onlyTable(text: string): Table {
  const blocks = renderBlocks(text);
  assert.equal(blocks.length, 1, JSON.stringify(blocks.map((block) => block.kind)));
  const table = blocks[0];
  assert.ok(table !== undefined && table.kind === "table");
  return table;
}

function texts(cells: Inline[][]): string[] {
  return cells.map((cell) => inlineText(cell));
}

describe("splitRow", () => {
  it("drops the outer pipes, trims each cell and keeps an escaped pipe as text", () => {
    assert.deepEqual(splitRow("| a | b |"), ["a", "b"]);
    assert.deepEqual(splitRow("a|b"), ["a", "b"]);
    assert.deepEqual(splitRow("  | a \\| b |  c "), ["a | b", "c"]);
    assert.deepEqual(splitRow("| | x |"), ["", "x"]);
    assert.equal(splitRow("no pipe here"), undefined);
  });
});

describe("tables", () => {
  it("reads the header, the alignments and the body rows", () => {
    const table = onlyTable(
      ["| Name | Count | Note |", "| :--- | ---: | :-: |", "| a | 1 | x |", "| b | 2 | y |"].join(
        "\n",
      ),
    );
    assert.deepEqual(texts(table.header), ["Name", "Count", "Note"]);
    assert.deepEqual(table.align, ["left", "right", "center"]);
    assert.deepEqual(
      table.rows.map((row) => texts(row)),
      [
        ["a", "1", "x"],
        ["b", "2", "y"],
      ],
    );
  });

  it("accepts a table without outer pipes and a column without alignment", () => {
    const table = onlyTable(["a | b", "--- | ---", "1 | 2"].join("\n"));
    assert.deepEqual(table.align, ["", ""]);
    assert.deepEqual(texts(table.rows[0] ?? []), ["1", "2"]);
  });

  it("keeps inline marks inside cells", () => {
    const table = onlyTable(
      ["| A | B |", "|---|---|", "| `code` | **bold** and *it* |"].join("\n"),
    );
    const row = table.rows[0] ?? [];
    assert.deepEqual(row[0], [{ kind: "code", text: "code" }]);
    assert.deepEqual(
      (row[1] ?? []).map((part) => part.kind),
      ["bold", "text", "italic"],
    );
  });

  it("fits short and long rows to the header without losing text", () => {
    const table = onlyTable(["| A | B |", "|---|---|", "| only |", "| 1 | 2 | 3 | 4 |"].join("\n"));
    assert.deepEqual(
      table.rows.map((row) => texts(row)),
      [
        ["only", ""],
        ["1", "2 | 3 | 4"],
      ],
    );
  });

  it("ends at a blank line or a line without a pipe, and keeps what is around it", () => {
    const blocks = renderBlocks(
      ["Before:", "", "| A | B |", "|---|---|", "| 1 | 2 |", "After, no pipe.", "", "# End"].join(
        "\n",
      ),
    );
    assert.deepEqual(
      blocks.map((block) => block.kind),
      ["paragraph", "table", "paragraph", "heading"],
    );
    const table = blocks[1] as Table;
    assert.equal(table.rows.length, 1);
  });

  it("starts a table right after a paragraph line, as the usual renderers do", () => {
    const blocks = renderBlocks(["Text line", "| A |", "| - |", "| 1 |"].join("\n"));
    assert.deepEqual(
      blocks.map((block) => block.kind),
      ["paragraph", "table"],
    );
  });

  it("leaves a malformed table as a paragraph", () => {
    for (const text of [
      "| A | B |\n| 1 | 2 |",
      "| A | B |\n|---|",
      "| A | B |\n|---|-x-|",
      "| A | B |\n| : | --- |",
      "| A | B |",
      "A - B\n---",
    ]) {
      const blocks = renderBlocks(text);
      assert.ok(
        blocks.every((block) => block.kind !== "table"),
        text,
      );
      assert.ok(blocks.length > 0, text);
    }
  });

  it("does not read a table inside a code block", () => {
    const blocks = renderBlocks(["```", "| A | B |", "|---|---|", "```"].join("\n"));
    assert.deepEqual(
      blocks.map((block) => block.kind),
      ["code"],
    );
  });

  it("refuses a header wider than the limit", () => {
    const wide = Array.from({ length: MAX_TABLE_COLUMNS + 1 }, (_, index) => `c${index}`);
    const text = [`| ${wide.join(" | ")} |`, `|${wide.map(() => "---").join("|")}|`].join("\n");
    assert.ok(renderBlocks(text).every((block) => block.kind !== "table"));
    const fits = wide.slice(0, MAX_TABLE_COLUMNS);
    const fitting = [`| ${fits.join(" | ")} |`, `|${fits.map(() => "---").join("|")}|`].join("\n");
    assert.equal(onlyTable(fitting).header.length, MAX_TABLE_COLUMNS);
  });

  it("draws the stub's table answer: a paragraph, the table, then two code blocks", () => {
    const blocks = renderBlocks(TABLE_TEXT);
    assert.deepEqual(
      blocks.map((block) => block.kind),
      ["paragraph", "table", "code", "code"],
    );
    const table = blocks[1] as Table;
    assert.deepEqual(table.align, ["left", "right", "center"]);
    assert.equal(inlineText(table.rows[2]?.[2] ?? []), "uses a | b as text");
  });

  it("keeps hostile markup in cells as text", () => {
    const table = onlyTable(
      ["| A |", "|---|", '| <img src=x onerror="alert(1)"> |', "| <script>x</script> |"].join("\n"),
    );
    assert.deepEqual(
      table.rows.map((row) => texts(row)),
      [['<img src=x onerror="alert(1)">'], ["<script>x</script>"]],
    );
  });

  it("takes linear time on hostile input", () => {
    const cases = [
      // One line of pipes, then a separator of the same width: one huge row.
      "|".repeat(200_000),
      // Many candidate headers, each followed by a line that is almost a separator.
      "| a | b |\n|---|-x-|\n".repeat(20_000),
      // A long table with many cells per row.
      `| ${"a | ".repeat(30)}|\n|${"---|".repeat(31)}\n` +
        `| ${"x | ".repeat(500)}|\n`.repeat(2_000),
      // Escapes and pipes everywhere.
      "\\|".repeat(100_000) + "\n" + "|-".repeat(100_000),
    ];
    for (const text of cases) {
      const started = Date.now();
      renderBlocks(text);
      assert.ok(Date.now() - started < 2000, `${text.slice(0, 20)}... is cheap`);
    }
  });

  it("shows a table that is still arriving as text first, then as a table", () => {
    const full = ["| A | B |", "|---|---|", "| 1 | 2 |"].join("\n");
    assert.ok(renderBlocks(full.slice(0, 12)).every((block) => block.kind !== "table"));
    assert.equal(onlyTable(full).rows.length, 1);
  });
});
