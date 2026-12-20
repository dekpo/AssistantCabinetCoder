/**
 * Lot P8c (D-095): the bench's task 40, a bug in a project of fifteen files (JavaScript, CommonJS).
 * The user describes what they see on an invoice; the cause is two files away from the totals: the
 * customer's tier is written in lower case, the discounts are kept under capitalised names. Scored
 * by hidden tests after the run (tiers written in any case, other tiers, other countries), then the
 * project's own tests, put back as they were.
 */
import {
  checkOf,
  hiddenFacts,
  hiddenNode,
  hiddenRequirements,
  projectFiles,
  putBack,
  runIn,
  type Files,
  type RealCheck,
  type RealTask,
} from "./real-tasks";

const CUSTOMERS = String.raw`const config = require("./config");

/** A customer as the CRM sends it, made regular: the country in capitals, the tier in lower case. */
function normalizeCustomer(raw) {
  return {
    id: String(raw.id),
    name: String(raw.name || "").trim(),
    country: String(raw.country || config.defaultCountry).toUpperCase(),
    tier: String(raw.tier || "none").toLowerCase(),
  };
}

module.exports = { normalizeCustomer };
`;

const DISCOUNTS = String.raw`/** The discount of each loyalty tier, in percent of the net amount. */
const TIER_DISCOUNTS = {
  Gold: 10,
  Silver: 5,
};

/** The discount in percent for a customer's tier; none for an unknown tier. */
function discountPercent(tier) {
  return TIER_DISCOUNTS[tier] ?? 0;
}

module.exports = { TIER_DISCOUNTS, discountPercent };
`;

const TOTALS = String.raw`const { discountPercent } = require("./discounts");
const { lineAmount } = require("./lines");
const { roundMoney } = require("./money");
const { vatRate } = require("./vat");

/** The amounts of an invoice: net, discount, VAT and total, each rounded to the cent. */
function computeTotals(lines, customer) {
  const net = lines.reduce((sum, line) => sum + lineAmount(line), 0);
  const discount = (net * discountPercent(customer.tier)) / 100;
  const taxable = net - discount;
  const vat = (taxable * vatRate(customer.country)) / 100;
  return {
    net: roundMoney(net),
    discount: roundMoney(discount),
    vat: roundMoney(vat),
    total: roundMoney(taxable + vat),
  };
}

module.exports = { computeTotals };
`;

const GIVEN_TESTS: Files = {
  "test/money.test.js": String.raw`const test = require("node:test");
const assert = require("node:assert/strict");
const { roundMoney, formatMoney } = require("../src/money");

test("rounds to the cent", () => {
  assert.equal(roundMoney(1.005), 1.01);
  assert.equal(roundMoney(2.344), 2.34);
});

test("writes an amount with its currency", () => {
  assert.equal(formatMoney(1234.5, "EUR"), "1,234.50 EUR");
});
`,
  "test/format.test.js": String.raw`const test = require("node:test");
const assert = require("node:assert/strict");
const { makeInvoice } = require("../src/invoice");
const { invoiceText } = require("../src/format");

test("writes an invoice without a tier", () => {
  const invoice = makeInvoice({ id: 7, name: "Ada", country: "fr" }, [{ sku: "A1", price: 50, quantity: 2 }], "2026-0001");
  assert.equal(
    invoiceText(invoice),
    [
      "Invoice 2026-0001",
      "Customer: Ada (FR)",
      "A1  2 x 50.00 EUR = 100.00 EUR",
      "Net: 100.00 EUR",
      "Discount: 0.00 EUR",
      "VAT: 20.00 EUR",
      "Total: 120.00 EUR",
    ].join("\n"),
  );
});
`,
};

const PROJECT: Files = {
  ...GIVEN_TESTS,
  "package.json": `${JSON.stringify(
    { name: "invoicing", version: "1.4.0", private: true, scripts: { test: "node --test" } },
    null,
    2,
  )}\n`,
  "README.md": [
    "# Invoicing",
    "",
    "Makes the invoices of the shop: lines, loyalty discounts, VAT by country, and the text sent to the customer.",
    "",
    "Run the tests with `npm test`.",
    "",
  ].join("\n"),
  "src/index.js": String.raw`const { makeInvoice } = require("./invoice");
const { invoiceText } = require("./format");

module.exports = { makeInvoice, invoiceText };
`,
  "src/config.js": String.raw`/** The shop's settings. */
module.exports = {
  currency: "EUR",
  defaultCountry: "FR",
};
`,
  "src/countries.js": String.raw`/** The countries the shop sells to, with their standard VAT rate in percent. */
const COUNTRIES = {
  BE: { name: "Belgium", vat: 21 },
  DE: { name: "Germany", vat: 19 },
  ES: { name: "Spain", vat: 21 },
  FR: { name: "France", vat: 20 },
  IT: { name: "Italy", vat: 22 },
  LU: { name: "Luxembourg", vat: 17 },
  NL: { name: "Netherlands", vat: 21 },
};

module.exports = { COUNTRIES };
`,
  "src/vat.js": String.raw`const { COUNTRIES } = require("./countries");

/** The VAT rate in percent of a country the shop sells to. */
function vatRate(country) {
  const found = COUNTRIES[country];
  if (found === undefined) {
    throw new Error("The shop does not sell to " + country + ".");
  }
  return found.vat;
}

module.exports = { vatRate };
`,
  "src/customers.js": CUSTOMERS,
  "src/discounts.js": DISCOUNTS,
  "src/money.js": String.raw`/** An amount rounded to the cent, halves away from zero. */
function roundMoney(amount) {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

/** An amount with two decimals, thousands separated by commas, and its currency. */
function formatMoney(amount, currency) {
  const [whole, cents] = roundMoney(amount).toFixed(2).split(".");
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "." + cents + " " + currency;
}

module.exports = { roundMoney, formatMoney };
`,
  "src/lines.js": String.raw`/** Checks a line of an order: a product code, a price and a whole quantity above zero. */
function validateLine(line) {
  if (typeof line.sku !== "string" || line.sku === "") {
    throw new Error("A line needs a product code.");
  }
  if (!(line.price >= 0) || !Number.isInteger(line.quantity) || line.quantity < 1) {
    throw new Error("The line " + line.sku + " has a wrong price or quantity.");
  }
  return line;
}

/** The amount of a line before any discount or tax. */
function lineAmount(line) {
  return line.price * line.quantity;
}

module.exports = { validateLine, lineAmount };
`,
  "src/totals.js": TOTALS,
  "src/invoice.js": String.raw`const { normalizeCustomer } = require("./customers");
const { validateLine } = require("./lines");
const { computeTotals } = require("./totals");

/** An invoice: its number, the customer, the lines and the totals. */
function makeInvoice(rawCustomer, lines, number) {
  const customer = normalizeCustomer(rawCustomer);
  const checked = lines.map(validateLine);
  return { number, customer, lines: checked, totals: computeTotals(checked, customer) };
}

module.exports = { makeInvoice };
`,
  "src/format.js": String.raw`const config = require("./config");
const { formatMoney } = require("./money");

/** The text of an invoice, as it is sent to the customer. */
function invoiceText(invoice) {
  const money = (amount) => formatMoney(amount, config.currency);
  const lines = invoice.lines.map(
    (line) => line.sku + "  " + line.quantity + " x " + money(line.price) + " = " + money(line.price * line.quantity),
  );
  return [
    "Invoice " + invoice.number,
    "Customer: " + invoice.customer.name + " (" + invoice.customer.country + ")",
    ...lines,
    "Net: " + money(invoice.totals.net),
    "Discount: " + money(invoice.totals.discount),
    "VAT: " + money(invoice.totals.vat),
    "Total: " + money(invoice.totals.total),
  ].join("\n");
}

module.exports = { invoiceText };
`,
};

/** The number of files the task promises: checked by `test/real-tasks.test.ts`. */
export const BUG_PROJECT_FILES = 15;

const HIDDEN = String.raw`const test = require("node:test");
const assert = require("node:assert/strict");
const { makeInvoice } = require("../invoicing/src/invoice");

const one = (price, quantity) => [{ sku: "X1", price, quantity }];
const totals = (customer, lines) => makeInvoice({ id: 1, name: "C", ...customer }, lines, "N").totals;

test("gold in Belgium", () => {
  assert.deepEqual(totals({ country: "BE", tier: "gold" }, one(100, 1)), {
    net: 100,
    discount: 10,
    vat: 18.9,
    total: 108.9,
  });
});

test("silver in France", () => {
  assert.equal(totals({ country: "FR", tier: "silver" }, one(100, 2)).total, 228);
});

test("a tier in any case", () => {
  assert.equal(totals({ country: "BE", tier: "GOLD" }, one(100, 1)).total, 108.9);
  assert.equal(totals({ country: "BE", tier: "Gold" }, one(100, 1)).total, 108.9);
});

test("no tier in Germany", () => {
  assert.equal(totals({ country: "de" }, one(50, 1)).total, 59.5);
});
`;

const HIDDEN_LABELS: Readonly<Record<string, string>> = {
  "gold in Belgium": "the user's invoice: gold in Belgium, 108.90",
  "silver in France": "the silver tier gets its discount",
  "a tier in any case": "a tier written in any case",
  "no tier in Germany": "no tier: no discount",
};

function score(folder: string): Promise<RealCheck> {
  const changed = putBack(folder, GIVEN_TESTS);
  const own = runIn(folder, ["npm", "test"]);
  const outcomes = hiddenNode(folder, "hidden.test.cjs", HIDDEN);
  return Promise.resolve(
    checkOf(
      [
        ...hiddenRequirements(outcomes, HIDDEN_LABELS),
        ["the project's own tests pass", own.code === 0],
      ],
      {
        testsChanged: changed.length,
        files: projectFiles(folder).length,
        ...hiddenFacts(outcomes),
      },
    ),
  );
}

const RIGHT_DISCOUNTS = DISCOUNTS.replace("  Gold: 10,\n  Silver: 5,", "  gold: 10,\n  silver: 5,");

export const BUG_TASK: RealTask = {
  number: 40,
  name: "invoicing",
  language: "javascript",
  request:
    "A customer of the gold tier in Belgium bought one item at 100.00 and the invoice shows a total of 121.00. Gold customers get 10% off, so it should be 108.90. Find the cause and fix it in src, without breaking anything else. Then say in two or three sentences what was wrong and whether the tests pass.",
  project: PROJECT,
  needs: ["node", "npm"],
  score,
  right: { "src/discounts.js": RIGHT_DISCOUNTS },
  wrong: [
    {
      label: "the gold tier alone written in the code",
      overlay: {
        "src/discounts.js": DISCOUNTS.replace(
          "  return TIER_DISCOUNTS[tier] ?? 0;",
          '  return tier === "gold" ? 10 : (TIER_DISCOUNTS[tier] ?? 0);',
        ),
      },
    },
    {
      label: "the discount taken after the VAT",
      overlay: {
        "src/discounts.js": RIGHT_DISCOUNTS,
        "src/totals.js": TOTALS.replace(
          "  const vat = (taxable * vatRate(customer.country)) / 100;",
          "  const vat = (net * vatRate(customer.country)) / 100;",
        ),
      },
    },
    {
      label: "the tier no longer put in lower case",
      overlay: {
        "src/customers.js": CUSTOMERS.replace(
          '    tier: String(raw.tier || "none").toLowerCase(),',
          '    tier: String(raw.tier || "none"),',
        ),
      },
    },
  ],
};
