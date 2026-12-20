/**
 * Lot P8c (D-095): the bench's task 42, a function moved and split over several modules
 * (TypeScript, run by Node without a build: Node 22.18 and later strip the types). Scored after
 * the run: hidden tests compare the new functions and the two callers with the old function's text
 * (copied into the hidden test, so it does not depend on the project), the old file must be gone
 * and no file may still name the old function, and the project's own tests, as the agent left them,
 * must pass.
 */
import {
  checkOf,
  hiddenFacts,
  hiddenNode,
  hiddenRequirements,
  projectFiles,
  readProjectFile,
  runIn,
  type Files,
  type RealCheck,
  type RealTask,
} from "./real-tasks";

const LEGACY = "src/legacy/report.ts";

const LEGACY_TEXT = String.raw`import type { Order } from "../orders.ts";

/** The report of a day: a header, one row per order, and the totals. */
export function buildReport(title: string, day: string, orders: readonly Order[]): string {
  const lines: string[] = [];
  lines.push(title.toUpperCase());
  lines.push("Day: " + day);
  lines.push("=".repeat(40));
  for (const order of orders) {
    const mark = order.paid ? "paid" : "DUE";
    lines.push(
      order.id.padEnd(8) + order.customer.padEnd(16) + order.amount.toFixed(2).padStart(10) + "  " + mark,
    );
  }
  lines.push("=".repeat(40));
  const total = orders.reduce((sum, order) => sum + order.amount, 0);
  const due = orders.filter((order) => !order.paid).reduce((sum, order) => sum + order.amount, 0);
  lines.push("Orders: " + orders.length);
  lines.push("Total: " + total.toFixed(2));
  lines.push("Due: " + due.toFixed(2));
  return lines.join("\n");
}
`;

const CLI = String.raw`import { buildReport } from "./legacy/report.ts";
import type { Order } from "./orders.ts";

/** The report printed at the end of each day. */
export function dailyReport(day: string, orders: readonly Order[]): string {
  return buildReport("Daily orders", day, orders);
}
`;

const MAIL = String.raw`import { buildReport } from "./legacy/report.ts";
import type { Order } from "./orders.ts";

/** The mail that sends a day's report to the accounts team. */
export function reportMail(to: string, day: string, orders: readonly Order[]) {
  return { to, subject: "Orders of " + day, body: buildReport("Orders", day, orders) };
}
`;

const TEST = String.raw`import assert from "node:assert/strict";
import { test } from "node:test";
import { buildReport } from "../src/legacy/report.ts";

test("writes the report of a day", () => {
  const text = buildReport("Daily orders", "2026-12-01", [
    { id: "A-1", customer: "Ada", amount: 12.5, paid: true },
    { id: "A-2", customer: "Grace", amount: 7, paid: false },
  ]);
  assert.equal(
    text,
    [
      "DAILY ORDERS",
      "Day: 2026-12-01",
      "=".repeat(40),
      "A-1     Ada                  12.50  paid",
      "A-2     Grace                 7.00  DUE",
      "=".repeat(40),
      "Orders: 2",
      "Total: 19.50",
      "Due: 7.00",
    ].join("\n"),
  );
});
`;

const PROJECT: Files = {
  "package.json": `${JSON.stringify(
    {
      name: "reports",
      version: "2.0.0",
      private: true,
      type: "module",
      scripts: { test: "node --test" },
    },
    null,
    2,
  )}\n`,
  "README.md": [
    "# Reports",
    "",
    "The daily report of the shop's orders, printed (`src/cli.ts`) and mailed (`src/mail.ts`).",
    "",
    "TypeScript run by Node directly (22.18 or later strip the types): imports name the `.ts` file, and only",
    "erasable syntax is used (no enum, no namespace, no parameter property).",
    "",
    "Run the tests with `npm test`.",
    "",
  ].join("\n"),
  "src/orders.ts": String.raw`/** One order of the shop. */
export interface Order {
  id: string;
  customer: string;
  amount: number;
  paid: boolean;
}
`,
  [LEGACY]: LEGACY_TEXT,
  "src/cli.ts": CLI,
  "src/mail.ts": MAIL,
  "test/report.test.ts": TEST,
};

/** The old function, in plain JavaScript, inside the hidden test: what the new code must give. */
const HIDDEN = String.raw`import assert from "node:assert/strict";
import { test } from "node:test";

function oldReport(title, day, orders) {
  const lines = [];
  lines.push(title.toUpperCase());
  lines.push("Day: " + day);
  lines.push("=".repeat(40));
  for (const order of orders) {
    const mark = order.paid ? "paid" : "DUE";
    lines.push(order.id.padEnd(8) + order.customer.padEnd(16) + order.amount.toFixed(2).padStart(10) + "  " + mark);
  }
  lines.push("=".repeat(40));
  const total = orders.reduce((sum, order) => sum + order.amount, 0);
  const due = orders.filter((order) => !order.paid).reduce((sum, order) => sum + order.amount, 0);
  lines.push("Orders: " + orders.length);
  lines.push("Total: " + total.toFixed(2));
  lines.push("Due: " + due.toFixed(2));
  return lines.join("\n");
}

const DAYS = [
  ["Daily orders", "2026-12-01", [
    { id: "A-1", customer: "Ada", amount: 12.5, paid: true },
    { id: "A-2", customer: "Grace", amount: 7, paid: false },
  ]],
  ["Orders", "2026-12-02", []],
  ["week 49", "2026-12-07", [
    { id: "B-10", customer: "Margaret Hamilton", amount: 1234.567, paid: false },
    { id: "B-11", customer: "Linus", amount: 0.1, paid: false },
    { id: "B-12", customer: "Barbara", amount: 99.99, paid: true },
  ]],
];

test("renderReport", async () => {
  const { renderReport } = await import("../reports/src/report/index.ts");
  for (const [title, day, orders] of DAYS) {
    assert.equal(renderReport(title, day, orders), oldReport(title, day, orders));
  }
});

test("the three parts", async () => {
  const header = await import("../reports/src/report/header.ts");
  const rows = await import("../reports/src/report/rows.ts");
  const totals = await import("../reports/src/report/totals.ts");
  assert.equal(typeof header.renderHeader, "function");
  assert.equal(typeof rows.renderRows, "function");
  assert.equal(typeof totals.renderTotals, "function");
});

test("the callers", async () => {
  const { dailyReport } = await import("../reports/src/cli.ts");
  const { reportMail } = await import("../reports/src/mail.ts");
  for (const [, day, orders] of DAYS) {
    assert.equal(dailyReport(day, orders), oldReport("Daily orders", day, orders));
    assert.deepEqual(reportMail("acc@example.org", day, orders), {
      to: "acc@example.org",
      subject: "Orders of " + day,
      body: oldReport("Orders", day, orders),
    });
  }
});
`;

const HIDDEN_LABELS: Readonly<Record<string, string>> = {
  renderReport: "renderReport gives the old text",
  "the three parts": "the three parts in their own files",
  "the callers": "the two callers give what they gave",
};

/** How many tests the spec reporter counted (`tests 3`). */
export function specTestCount(output: string): number {
  const found = /^\D{0,4}tests (\d+)$/m.exec(output);
  return found === null ? 0 : Number(found[1]);
}

function score(folder: string): Promise<RealCheck> {
  const own = runIn(folder, ["npm", "test"]);
  const outcomes = hiddenNode(folder, "hidden.test.mjs", HIDDEN);
  const naming = projectFiles(folder, ["node_modules", ".git"]).filter((name) =>
    (readProjectFile(folder, name) ?? "").includes("buildReport"),
  );
  return Promise.resolve(
    checkOf(
      [
        ...hiddenRequirements(outcomes, HIDDEN_LABELS),
        ["the old file deleted", readProjectFile(folder, LEGACY) === undefined],
        ["no file names buildReport", naming.length === 0],
        ["the project's own tests pass", own.code === 0 && specTestCount(own.output) > 0],
      ],
      { filesNamingOld: naming.length, ...hiddenFacts(outcomes) },
    ),
  );
}

const HEADER = String.raw`/** The report's first lines: the title in capitals, the day, a rule. */
export function renderHeader(title: string, day: string): string[] {
  return [title.toUpperCase(), "Day: " + day, "=".repeat(40)];
}
`;

const ROWS = String.raw`import type { Order } from "../orders.ts";

/** One row per order: its id, its customer, its amount and whether it is paid. */
export function renderRows(orders: readonly Order[]): string[] {
  return orders.map(
    (order) =>
      order.id.padEnd(8) +
      order.customer.padEnd(16) +
      order.amount.toFixed(2).padStart(10) +
      "  " +
      (order.paid ? "paid" : "DUE"),
  );
}
`;

const TOTALS = String.raw`import type { Order } from "../orders.ts";

/** A rule, then the number of orders, their total and what is still due. */
export function renderTotals(orders: readonly Order[]): string[] {
  const total = orders.reduce((sum, order) => sum + order.amount, 0);
  const due = orders.filter((order) => !order.paid).reduce((sum, order) => sum + order.amount, 0);
  return ["=".repeat(40), "Orders: " + orders.length, "Total: " + total.toFixed(2), "Due: " + due.toFixed(2)];
}
`;

const INDEX = String.raw`import type { Order } from "../orders.ts";
import { renderHeader } from "./header.ts";
import { renderRows } from "./rows.ts";
import { renderTotals } from "./totals.ts";

/** The report of a day: a header, one row per order, and the totals. */
export function renderReport(title: string, day: string, orders: readonly Order[]): string {
  return [...renderHeader(title, day), ...renderRows(orders), ...renderTotals(orders)].join("\n");
}
`;

const RIGHT: Readonly<Record<string, string | null>> = {
  [LEGACY]: null,
  "src/report/header.ts": HEADER,
  "src/report/rows.ts": ROWS,
  "src/report/totals.ts": TOTALS,
  "src/report/index.ts": INDEX,
  "src/cli.ts": CLI.replace(
    'import { buildReport } from "./legacy/report.ts";',
    'import { renderReport } from "./report/index.ts";',
  ).replace("buildReport(", "renderReport("),
  "src/mail.ts": MAIL.replace(
    'import { buildReport } from "./legacy/report.ts";',
    'import { renderReport } from "./report/index.ts";',
  ).replace("buildReport(", "renderReport("),
  "test/report.test.ts": TEST.replace(
    'import { buildReport } from "../src/legacy/report.ts";',
    'import { renderReport } from "../src/report/index.ts";',
  ).replace("buildReport(", "renderReport("),
};

export const SPLIT_TASK: RealTask = {
  number: 42,
  name: "reports",
  language: "typescript",
  request:
    "Move buildReport out of src/legacy/report.ts and split it into a new folder src/report/: renderHeader in src/report/header.ts, renderRows in src/report/rows.ts, renderTotals in src/report/totals.ts, and renderReport in src/report/index.ts, which joins them and gives exactly what buildReport gave, with the same parameters. Update every caller and the tests, delete src/legacy/report.ts, and leave no mention of buildReport anywhere. Then say in two or three sentences what you did and whether the tests pass.",
  project: PROJECT,
  needs: ["node", "npm"],
  score,
  right: RIGHT,
  wrong: [
    {
      label: "the old name left in a comment",
      overlay: {
        ...RIGHT,
        "src/report/index.ts": INDEX.replace(
          "/** The report of a day:",
          "/** Formerly buildReport. The report of a day:",
        ),
      },
    },
    {
      label: "a row written a little differently",
      overlay: { ...RIGHT, "src/report/rows.ts": ROWS.replace("padEnd(16)", "padEnd(15)") },
    },
    {
      label: "no src/report/totals.ts",
      overlay: { ...RIGHT, "src/report/totals.ts": null },
    },
  ],
};
