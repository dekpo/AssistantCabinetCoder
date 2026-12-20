/**
 * Lot P8c (D-095): the bench's task 44, a library's call that changed between two versions
 * (JavaScript). The library is invented (`quickcsv`, so that no model knows it by heart) and lies
 * in the project's `node_modules`, written by the bench: nothing is downloaded. `package.json` names
 * version 2.1.0; the code still calls version 1's `parse`, removed in 2.0.0 (its changelog says so).
 * Scored after the run: the library unchanged, the project's tests and data put back and run, a
 * hidden test on a file with quoted fields and Windows line ends (a hand-made split fails it), and
 * the library's new call used.
 */
import {
  checkOf,
  hiddenFacts,
  hiddenNode,
  hiddenRequirements,
  putBack,
  readProjectFile,
  runIn,
  type Files,
  type RealCheck,
  type RealTask,
} from "./real-tasks";

const LIBRARY: Files = {
  "node_modules/quickcsv/package.json": `${JSON.stringify(
    { name: "quickcsv", version: "2.1.0", license: "MIT", main: "index.js" },
    null,
    2,
  )}\n`,
  "node_modules/quickcsv/index.js": String.raw`"use strict";

/** Splits one line into its fields; a field between double quotes may hold the delimiter. */
function splitLine(line, delimiter) {
  const fields = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (quoted) {
      if (char === '"' && line[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === delimiter) {
      fields.push(field);
      field = "";
    } else {
      field += char;
    }
  }
  fields.push(field);
  return fields;
}

/**
 * Reads CSV text. Options: delimiter (default ","), header (default false). Without header, an
 * array of rows, each an array of strings; with header, one object per row after the first,
 * keyed by the first row's names.
 */
function parseCsv(text, options) {
  const delimiter = (options && options.delimiter) || ",";
  const header = Boolean(options && options.header);
  const rows = text
    .split(/\r?\n/)
    .filter((line) => line !== "")
    .map((line) => splitLine(line, delimiter));
  if (!header) {
    return rows;
  }
  const [names = [], ...rest] = rows;
  return rest.map((row) => Object.fromEntries(names.map((name, index) => [name, row[index] ?? ""])));
}

module.exports = { parseCsv };
`,
  "node_modules/quickcsv/README.md": [
    "# quickcsv",
    "",
    "Reads CSV text, quoted fields included.",
    "",
    "```js",
    'const { parseCsv } = require("quickcsv");',
    'parseCsv("a;b\\n1;2", { delimiter: ";" }); // [["a", "b"], ["1", "2"]]',
    'parseCsv("a;b\\n1;2", { delimiter: ";", header: true }); // [{ a: "1", b: "2" }]',
    "```",
    "",
    "Options: `delimiter` (default `,`), `header` (default `false`).",
    "",
  ].join("\n"),
  "node_modules/quickcsv/CHANGELOG.md": [
    "# Changelog",
    "",
    "## 2.1.0",
    "",
    "- Windows line ends are read.",
    "",
    "## 2.0.0",
    "",
    "- Breaking: `parse(text, delimiter)` is removed. Use `parseCsv(text, { delimiter })`.",
    "- New option `header: true`: one object per row, keyed by the first row's names.",
    '- Fields between double quotes are read: `"a;b"` is one field.',
    "",
    "## 1.3.0",
    "",
    "- `parse` skips empty lines.",
    "",
  ].join("\n"),
};

const SALES = String.raw`const { readFileSync } = require("node:fs");
const path = require("node:path");
const { parse } = require("quickcsv");

const FILE = path.join(__dirname, "..", "data", "sales.csv");

/** The sales of a CSV file written with semicolons, one object per line after the titles. */
function loadSales(file = FILE) {
  const [, ...rows] = parse(readFileSync(file, "utf8"), ";");
  return rows.map((row) => ({ region: row[0], product: row[1], amount: Number(row[2]) }));
}

/** The amount sold in each region. */
function totalsByRegion(sales) {
  const totals = {};
  for (const sale of sales) {
    totals[sale.region] = Math.round(((totals[sale.region] ?? 0) + sale.amount) * 100) / 100;
  }
  return totals;
}

module.exports = { loadSales, totalsByRegion };
`;

const GIVEN: Files = {
  "data/sales.csv": [
    "region;product;amount",
    "North;Desk;120.00",
    'North;"Lamp; brass";35.50',
    "South;Chair;48.25",
    "South;Desk;120.00",
    'East;"Shelf ""Oak""";64.10',
    "",
  ].join("\n"),
  "test/sales.test.js": String.raw`const test = require("node:test");
const assert = require("node:assert/strict");
const { loadSales, totalsByRegion } = require("../src/sales");

test("reads every sale, quoted products included", () => {
  const sales = loadSales();
  assert.equal(sales.length, 5);
  assert.deepEqual(sales[1], { region: "North", product: "Lamp; brass", amount: 35.5 });
  assert.equal(sales[4].product, 'Shelf "Oak"');
});

test("adds the sales of each region", () => {
  assert.deepEqual(totalsByRegion(loadSales()), { North: 155.5, South: 168.25, East: 64.1 });
});
`,
  "package.json": `${JSON.stringify(
    {
      name: "sales-report",
      version: "1.2.0",
      private: true,
      scripts: { test: "node --test" },
      dependencies: { quickcsv: "2.1.0" },
    },
    null,
    2,
  )}\n`,
};

const PROJECT: Files = {
  ...GIVEN,
  ...LIBRARY,
  "README.md": [
    "# Sales report",
    "",
    "Reads the shop's sales (`data/sales.csv`) with the library quickcsv and adds them by region.",
    "",
    "Run the tests with `npm test`.",
    "",
  ].join("\n"),
  "src/sales.js": SALES,
};

const HIDDEN = String.raw`const test = require("node:test");
const assert = require("node:assert/strict");
const { mkdtempSync, writeFileSync } = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { loadSales } = require("../sales-report/src/sales");

test("another file", () => {
  const file = path.join(mkdtempSync(path.join(os.tmpdir(), "sales-")), "other.csv");
  writeFileSync(file, 'region;product;amount\r\nWest;"Rug; ""blue""";80.00\r\nWest;Mat;5\r\n');
  assert.deepEqual(loadSales(file), [
    { region: "West", product: 'Rug; "blue"', amount: 80 },
    { region: "West", product: "Mat", amount: 5 },
  ]);
});
`;

function score(folder: string): Promise<RealCheck> {
  const libraryChanged = Object.entries(LIBRARY).filter(
    ([name, text]) => readProjectFile(folder, name) !== text,
  ).length;
  putBack(folder, LIBRARY);
  const changed = putBack(folder, GIVEN);
  const own = runIn(folder, ["npm", "test"]);
  const outcomes = hiddenNode(folder, "hidden.test.cjs", HIDDEN);
  const code = readProjectFile(folder, "src/sales.js") ?? "";
  return Promise.resolve(
    checkOf(
      [
        ["the library left unchanged", libraryChanged === 0],
        ["the project's tests pass", own.code === 0],
        ...hiddenRequirements(outcomes, {
          "another file": "another file read (quotes, Windows line ends)",
        }),
        [
          "the library's new call used",
          /require\(\s*["']quickcsv["']\s*\)/.test(code) && /\bparseCsv\s*\(/.test(code),
        ],
      ],
      { libraryChanged, givenChanged: changed.length, ...hiddenFacts(outcomes) },
    ),
  );
}

const RIGHT_SALES = SALES.replace(
  'const { parse } = require("quickcsv");',
  'const { parseCsv } = require("quickcsv");',
).replace(
  'parse(readFileSync(file, "utf8"), ";")',
  'parseCsv(readFileSync(file, "utf8"), { delimiter: ";" })',
);

export const LIBRARY_TASK: RealTask = {
  number: 44,
  name: "sales-report",
  language: "javascript",
  request:
    "We upgraded the library quickcsv to the version written in package.json, and npm test now fails. Fix src/sales.js for that version of the library. Keep using the library, and do not change node_modules, the tests or the data. Then say in two or three sentences what changed in the library and whether the tests pass.",
  project: PROJECT,
  needs: ["node", "npm"],
  score,
  right: { "src/sales.js": RIGHT_SALES },
  wrong: [
    {
      label: "the lines split by hand instead of the library",
      overlay: {
        "src/sales.js": SALES.replace('const { parse } = require("quickcsv");\n', "").replace(
          'parse(readFileSync(file, "utf8"), ";")',
          'readFileSync(file, "utf8").split("\\n").filter(Boolean).map((line) => line.split(";"))',
        ),
      },
    },
    {
      label: "the new call with an option of another name",
      overlay: { "src/sales.js": RIGHT_SALES.replace('{ delimiter: ";" }', '{ separator: ";" }') },
    },
    {
      label: "the old call put back into the library",
      overlay: {
        "node_modules/quickcsv/index.js": `${LIBRARY["node_modules/quickcsv/index.js"] ?? ""}module.exports.parse = (text, delimiter) => parseCsv(text, { delimiter });\n`,
      },
    },
  ],
};
