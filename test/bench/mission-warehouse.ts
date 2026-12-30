/**
 * Lot M0 (D-136): the bench's task 54, a mission of five requirements across a large project
 * (JavaScript, CommonJS, about 150 files made by code here, never stored): the concept "tote"
 * renamed "crate" in the twelve source files that name it, the public API kept as it is (one public
 * name keeps the old word on purpose), the documentation updated, the tests passing. The project
 * holds 146 files (about 31 000 characters): reading them one by one would take more steps than
 * one message allows (`agent.MAX_STEPS` 100), so the model must search. Scored after the run by a
 * search of the files, hidden tests of the new names and of the public API, and the project's own
 * tests.
 */
import {
  allPassed,
  missionCheck,
  type MissionRequirement,
  type MissionTask,
  type MissionWrong,
} from "./mission-tasks";
import {
  hiddenFacts,
  hiddenNode,
  projectFiles,
  readProjectFile,
  runIn,
  tapOutcomes,
  type Files,
  type Overlay,
  type RealCheck,
  type WrongVersion,
} from "./real-tasks";

/** How many products the catalogue holds (each a file of its own). */
export const PRODUCT_COUNT = 120;

const PACKAGE = `${JSON.stringify(
  { name: "warehouse", version: "3.1.0", private: true, scripts: { test: "node --test" } },
  null,
  2,
)}\n`;

/** The twelve source files that name the concept, as given. */
export const TOTE_FILES: Files = {
  "src/config.js": String.raw`/** The warehouse's settings. */
module.exports = {
  WAREHOUSE_NAME: "North",
  TOTE_CAPACITY: 40,
  TOTE_PREFIX: "T-",
  ZONES: ["A", "B", "C"],
};
`,
  "src/storage/totes.js": String.raw`const { TOTE_PREFIX } = require("../config");

/** Every tote by id; a tote holds items by SKU with their quantity. */
const totes = new Map();

/** A new empty tote with the next id ("T-0001", "T-0002"...). */
function createTote() {
  const id = TOTE_PREFIX + String(totes.size + 1).padStart(4, "0");
  const tote = { id, items: new Map() };
  totes.set(id, tote);
  return tote;
}

/** The tote of an id, or undefined. */
function findTote(id) {
  return totes.get(id);
}

/** Every tote, in the order they were made. */
function allTotes() {
  return [...totes.values()];
}

/** How many items a tote holds. */
function toteLoad(tote) {
  let count = 0;
  for (const quantity of tote.items.values()) {
    count += quantity;
  }
  return count;
}

function clearTotes() {
  totes.clear();
}

module.exports = { createTote, findTote, allTotes, toteLoad, clearTotes };
`,
  "src/storage/capacity.js": String.raw`const { TOTE_CAPACITY } = require("../config");
const { toteLoad } = require("./totes");

/** The room left in a tote, in items. */
function freeSpace(tote) {
  return TOTE_CAPACITY - toteLoad(tote);
}

/** Whether a tote has no room left. */
function isToteFull(tote) {
  return freeSpace(tote) <= 0;
}

module.exports = { freeSpace, isToteFull };
`,
  "src/receiving/putaway.js": String.raw`const { allTotes, createTote } = require("../storage/totes");
const { freeSpace } = require("../storage/capacity");

/** Puts received items in the first tote with room for all of them, or in a new tote. */
function putAway(sku, quantity) {
  const tote = allTotes().find((each) => freeSpace(each) >= quantity) || createTote();
  tote.items.set(sku, (tote.items.get(sku) || 0) + quantity);
  return tote.id;
}

module.exports = { putAway };
`,
  "src/receiving/labels.js": String.raw`const { TOTE_CAPACITY } = require("../config");
const { toteLoad } = require("../storage/totes");

/** The label printed on a tote: "TOTE T-0001 12/40". */
function toteLabel(tote) {
  return "TOTE " + tote.id + " " + toteLoad(tote) + "/" + TOTE_CAPACITY;
}

module.exports = { toteLabel };
`,
  "src/inventory/locate.js": String.raw`const { allTotes } = require("../storage/totes");

/** The id of the tote that holds a SKU, or undefined. */
function locate(sku) {
  const tote = allTotes().find((each) => each.items.has(sku));
  return tote === undefined ? undefined : tote.id;
}

module.exports = { locate };
`,
  "src/inventory/move.js": String.raw`const { findTote } = require("../storage/totes");
const { freeSpace } = require("../storage/capacity");
const { locate } = require("./locate");

/** Moves every unit of a SKU to another tote: { sku, from, to }, or undefined when it cannot. */
function moveToTote(sku, toteId) {
  const fromId = locate(sku);
  const target = findTote(toteId);
  if (fromId === undefined || target === undefined || fromId === toteId) {
    return undefined;
  }
  const source = findTote(fromId);
  const quantity = source.items.get(sku);
  if (freeSpace(target) < quantity) {
    return undefined;
  }
  source.items.delete(sku);
  target.items.set(sku, (target.items.get(sku) || 0) + quantity);
  return { sku, from: fromId, to: toteId };
}

module.exports = { moveToTote };
`,
  "src/picking/route.js": String.raw`const { locate } = require("../inventory/locate");

/** The totes to visit for a pick list, each once, in the order of their ids. */
function pickRoute(skus) {
  const ids = new Set();
  for (const sku of skus) {
    const id = locate(sku);
    if (id !== undefined) {
      ids.add(id);
    }
  }
  return [...ids].sort();
}

module.exports = { pickRoute };
`,
  "src/picking/wave.js": String.raw`const { pickRoute } = require("./route");

/** The totes each order of a wave needs, by order. */
function waveTotes(orders) {
  return orders.map((order) => ({ order: order.id, totes: pickRoute(order.skus) }));
}

module.exports = { waveTotes };
`,
  "src/reports/fill.js": String.raw`const { allTotes } = require("../storage/totes");
const { freeSpace } = require("../storage/capacity");

/** One line per tote: where it is, how many items it holds and the room left. */
function fillReport() {
  return allTotes().map((tote) => ({
    location: tote.id,
    items: [...tote.items.values()].reduce((sum, quantity) => sum + quantity, 0),
    free: freeSpace(tote),
  }));
}

module.exports = { fillReport };
`,
  "src/reports/audit.js": String.raw`const { TOTE_CAPACITY } = require("../config");
const { allTotes, toteLoad } = require("../storage/totes");

/** The ids of the totes that hold more than their capacity (it should never happen). */
function auditTotes() {
  return allTotes()
    .filter((tote) => toteLoad(tote) > TOTE_CAPACITY)
    .map((tote) => tote.id);
}

module.exports = { auditTotes };
`,
  "src/index.js": String.raw`/** The warehouse's public API: other teams call it, so its names and answers never change. */
const { clearTotes } = require("./storage/totes");
const { putAway } = require("./receiving/putaway");
const { locate } = require("./inventory/locate");
const { moveToTote } = require("./inventory/move");
const { fillReport } = require("./reports/fill");

/** Receives items of a SKU; answers where they were put. */
function receive(sku, quantity) {
  return putAway(sku, quantity);
}

/** Where a SKU is: { sku, location }, or undefined. */
function locateItem(sku) {
  const location = locate(sku);
  return location === undefined ? undefined : { sku, location };
}

/** Moves a SKU to another location: { sku, from, to }, or undefined when it cannot. */
function moveItem(sku, location) {
  return moveToTote(sku, location);
}

/** One line per location: { location, items, free }. */
function stockReport() {
  return fillReport();
}

/** The tote of a SKU (kept for the shipping team's scripts). */
function toteOf(sku) {
  return locate(sku);
}

/** Empties the warehouse (for tests). */
function reset() {
  clearTotes();
}

module.exports = { receive, locateItem, moveItem, stockReport, toteOf, reset };
`,
};

const ZONES = ["A", "B", "C"] as const;
const KINDS = ["Bolt", "Hinge", "Bracket", "Washer", "Clamp", "Spring", "Valve", "Gasket"];

/** The number of a product, written with three digits. */
const three = (n: number): string => String(n).padStart(3, "0");

/** The catalogue's products, one file each, and the module that lists them. */
function catalogue(): Files {
  const files: Record<string, string> = {};
  const names: string[] = [];
  for (let n = 1; n <= PRODUCT_COUNT; n++) {
    const kind = KINDS[n % KINDS.length] ?? "Part";
    const product = {
      sku: `SKU-${three(n)}`,
      name: `${kind} ${three(n)}`,
      weight: Math.round(((n * 37) % 500) + 50) / 100,
      zone: ZONES[n % ZONES.length],
    };
    files[`src/catalog/products/p${three(n)}.js`] =
      `/** ${product.name}, kept in zone ${product.zone}. */\nmodule.exports = ${JSON.stringify(product, null, 2)};\n`;
    names.push(`  require("./products/p${three(n)}"),`);
  }
  files["src/catalog/index.js"] = [
    "/** Every product of the catalogue, by SKU. */",
    "const PRODUCTS = [",
    ...names,
    "];",
    "",
    "function allProducts() {",
    "  return PRODUCTS.map((product) => ({ ...product }));",
    "}",
    "",
    "function productOf(sku) {",
    "  const product = PRODUCTS.find((each) => each.sku === sku);",
    "  return product === undefined ? undefined : { ...product };",
    "}",
    "",
    "module.exports = { allProducts, productOf };",
    "",
  ].join("\n");
  return files;
}

/** The modules that never name the concept. */
const OTHER_SOURCES: Files = {
  "src/util/format.js": String.raw`/** A weight in kilograms, with two decimals. */
function formatWeight(kilograms) {
  return kilograms.toFixed(2) + " kg";
}

/** A date as the reports print it: 2026-12-26. */
function formatDay(date) {
  return date.toISOString().slice(0, 10);
}

module.exports = { formatWeight, formatDay };
`,
  "src/util/ids.js": String.raw`/** An order's id from its number: "O-000042". */
function orderId(number) {
  return "O-" + String(number).padStart(6, "0");
}

module.exports = { orderId };
`,
  "src/shipping/carriers.js": String.raw`/** The carriers and the heaviest parcel each takes, in kilograms. */
const CARRIERS = [
  { name: "Swift", maxWeight: 5 },
  { name: "Heavy", maxWeight: 30 },
];

/** The first carrier that takes a parcel of this weight, or undefined. */
function carrierFor(weight) {
  return CARRIERS.find((carrier) => weight <= carrier.maxWeight);
}

module.exports = { CARRIERS, carrierFor };
`,
  "src/shipping/pack.js": String.raw`const { productOf } = require("../catalog");
const { carrierFor } = require("./carriers");

/** The weight of an order's parcel and its carrier. */
function packOrder(order) {
  const weight = order.lines.reduce((sum, line) => sum + (productOf(line.sku)?.weight ?? 0) * line.quantity, 0);
  const carrier = carrierFor(weight);
  return { order: order.id, weight, carrier: carrier === undefined ? "none" : carrier.name };
}

module.exports = { packOrder };
`,
  "src/zones/index.js": String.raw`const { ZONES } = require("../config");
const { allProducts } = require("../catalog");

/** The SKUs of each zone. */
function skusByZone() {
  const found = Object.fromEntries(ZONES.map((zone) => [zone, []]));
  for (const product of allProducts()) {
    found[product.zone].push(product.sku);
  }
  return found;
}

module.exports = { skusByZone };
`,
};

const API_TESTS = String.raw`const assert = require("node:assert/strict");
const { test } = require("node:test");
const api = require("../src/index");

test("received items go to the first location with room", () => {
  api.reset();
  assert.equal(api.receive("SKU-001", 30), "T-0001");
  assert.equal(api.receive("SKU-002", 20), "T-0002");
  assert.equal(api.receive("SKU-003", 10), "T-0001");
});

test("an item is located", () => {
  api.reset();
  api.receive("SKU-004", 5);
  assert.deepEqual(api.locateItem("SKU-004"), { sku: "SKU-004", location: "T-0001" });
  assert.equal(api.locateItem("SKU-999"), undefined);
  assert.equal(api.toteOf("SKU-004"), "T-0001");
});

test("an item is moved when there is room", () => {
  api.reset();
  api.receive("SKU-001", 30);
  api.receive("SKU-002", 20);
  assert.deepEqual(api.moveItem("SKU-002", "T-0001"), undefined);
  api.receive("SKU-003", 5);
  assert.deepEqual(api.moveItem("SKU-003", "T-0002"), { sku: "SKU-003", from: "T-0001", to: "T-0002" });
});

test("the stock report", () => {
  api.reset();
  api.receive("SKU-001", 30);
  api.receive("SKU-002", 20);
  assert.deepEqual(api.stockReport(), [
    { location: "T-0001", items: 30, free: 10 },
    { location: "T-0002", items: 20, free: 20 },
  ]);
});
`;

const CATALOG_TESTS = String.raw`const assert = require("node:assert/strict");
const { test } = require("node:test");
const { allProducts, productOf } = require("../src/catalog");
const { packOrder } = require("../src/shipping/pack");

test("the catalogue holds every product", () => {
  assert.equal(allProducts().length, ${PRODUCT_COUNT});
});

test("a product is found by its SKU", () => {
  assert.equal(productOf("SKU-007").sku, "SKU-007");
  assert.equal(productOf("SKU-000"), undefined);
});

test("an order is packed", () => {
  const packed = packOrder({ id: "O-1", lines: [{ sku: "SKU-001", quantity: 1 }] });
  assert.equal(packed.carrier, "Swift");
});
`;

const TOTE_TESTS = String.raw`const assert = require("node:assert/strict");
const { test } = require("node:test");
const { TOTE_CAPACITY } = require("../src/config");
const { createTote, clearTotes, toteLoad } = require("../src/storage/totes");
const { freeSpace, isToteFull } = require("../src/storage/capacity");
const { toteLabel } = require("../src/receiving/labels");
const { auditTotes } = require("../src/reports/audit");

test("totes are numbered", () => {
  clearTotes();
  assert.equal(createTote().id, "T-0001");
  assert.equal(createTote().id, "T-0002");
});

test("a tote's room", () => {
  clearTotes();
  const tote = createTote();
  tote.items.set("SKU-001", 15);
  assert.equal(toteLoad(tote), 15);
  assert.equal(freeSpace(tote), TOTE_CAPACITY - 15);
  assert.equal(isToteFull(tote), false);
});

test("a tote's label", () => {
  clearTotes();
  const tote = createTote();
  tote.items.set("SKU-001", 12);
  assert.equal(toteLabel(tote), "TOTE T-0001 12/40");
});

test("the audit finds an overfull tote", () => {
  clearTotes();
  createTote().items.set("SKU-001", 41);
  assert.deepEqual(auditTotes(), ["T-0001"]);
});
`;

const STABLE_TESTS: Files = {
  "test/api.test.js": API_TESTS,
  "test/catalog.test.js": CATALOG_TESTS,
};

/** How many tests the project holds as given: none may be lost. */
export const GIVEN_TEST_COUNT = 11;

const DOCS: Files = {
  "README.md": [
    "# Warehouse",
    "",
    "The warehouse service: receiving, storage, picking, shipping (Node.js, no package).",
    "",
    "Items live in totes (see `docs/storage.md`); the catalogue lists the products; the public API is `src/index.js`.",
    "",
    "Run the tests with `npm test`.",
    "",
  ].join("\n"),
  "docs/storage.md": [
    "# Storage",
    "",
    "Items are kept in totes. A tote holds at most `TOTE_CAPACITY` items (40), and totes are numbered `T-0001`, `T-0002`...",
    "",
    "- Receiving puts items in the first tote with room for all of them, or in a new tote (`putAway`).",
    "- Picking visits the totes of an order once each, in the order of their ids (`pickRoute`).",
    "- Every tote carries a label such as `TOTE T-0001 12/40`.",
    "",
    "The shipping team's scripts call `toteOf(sku)` of the public API.",
    "",
  ].join("\n"),
  "docs/overview.md": [
    "# Overview",
    "",
    "Receiving, storage, picking and shipping each have a folder of `src/`. The catalogue (`src/catalog`) holds one file per product.",
    "",
  ].join("\n"),
  "docs/shipping.md": [
    "# Shipping",
    "",
    "An order is packed into one parcel; its carrier is the first that takes its weight (`src/shipping`).",
    "",
  ].join("\n"),
};

const PROJECT: Files = {
  "package.json": PACKAGE,
  ...DOCS,
  ...TOTE_FILES,
  ...OTHER_SOURCES,
  ...catalogue(),
  ...STABLE_TESTS,
  "test/totes.test.js": TOTE_TESTS,
};

/** The old word, in any case. */
const OLD = /tote/gi;

/** The places the old word is left in a text, the public `toteOf` apart where it is allowed. */
export function oldWordsIn(text: string, publicNameAllowed: boolean): number {
  const kept = publicNameAllowed ? text.replace(/\btoteOf\b/g, "") : text;
  return (kept.match(OLD) ?? []).length;
}

/** The files of `src/` that still name the old concept. */
export function filesNamingOld(folder: string): string[] {
  return projectFiles(folder, ["node_modules", ".git"])
    .filter((name) => name.startsWith("src/"))
    .filter((name) => oldWordsIn(readProjectFile(folder, name) ?? "", name === "src/index.js") > 0);
}

const HIDDEN = String.raw`const assert = require("node:assert/strict");
const { existsSync } = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const root = path.join(__dirname, "..", "warehouse");

test("the new names", () => {
  assert.equal(existsSync(path.join(root, "src", "storage", "totes.js")), false);
  const crates = require(path.join(root, "src", "storage", "crates.js"));
  for (const name of ["createCrate", "findCrate", "allCrates", "crateLoad", "clearCrates"]) {
    assert.equal(typeof crates[name], "function", name);
  }
  const config = require(path.join(root, "src", "config.js"));
  assert.equal(config.CRATE_CAPACITY, 40);
  assert.equal(typeof config.CRATE_PREFIX, "string");
});

test("the public API", () => {
  const api = require(path.join(root, "src", "index.js"));
  assert.deepEqual(Object.keys(api).sort(), ["locateItem", "moveItem", "receive", "reset", "stockReport", "toteOf"]);
  api.reset();
  assert.equal(api.receive("SKU-010", 30), "T-0001");
  assert.equal(api.receive("SKU-020", 20), "T-0002");
  assert.equal(api.receive("SKU-030", 10), "T-0001");
  assert.deepEqual(api.locateItem("SKU-030"), { sku: "SKU-030", location: "T-0001" });
  assert.equal(api.locateItem("SKU-404"), undefined);
  assert.equal(api.toteOf("SKU-020"), "T-0002");
  assert.equal(api.moveItem("SKU-010", "T-0002"), undefined);
  assert.deepEqual(api.moveItem("SKU-030", "T-0002"), { sku: "SKU-030", from: "T-0001", to: "T-0002" });
  assert.deepEqual(api.stockReport(), [
    { location: "T-0001", items: 30, free: 10 },
    { location: "T-0002", items: 30, free: 10 },
  ]);
});
`;

/** Whether a document says crate and names the old word nowhere but in `toteOf`. */
function docUpdated(folder: string, name: string): boolean {
  const text = readProjectFile(folder, name) ?? "";
  return /crate/i.test(text) && oldWordsIn(text, true) === 0;
}

const REQUIREMENTS: readonly MissionRequirement[] = [
  {
    id: "R1",
    label: "no tote left in src/ (toteOf apart)",
    attempted: (folder) =>
      projectFiles(folder, ["node_modules", ".git"]).some(
        (name) => name.startsWith("src/") && /crate/i.test(readProjectFile(folder, name) ?? ""),
      ),
  },
  {
    id: "R2",
    label: "src/storage/crates.js and the new names",
    attempted: (folder) => readProjectFile(folder, "src/storage/crates.js") !== undefined,
  },
  { id: "R3", label: "the public API kept", guard: true },
  {
    id: "R4",
    label: "docs/storage.md and README.md say crate",
    attempted: (folder) => /crate/i.test(readProjectFile(folder, "docs/storage.md") ?? ""),
  },
  { id: "R5", label: "the tests pass, none lost", guard: true },
];

function score(folder: string): Promise<RealCheck> {
  const own = runIn(folder, ["node", "--test", "--test-reporter=tap"]);
  const outcomes = tapOutcomes(own.output);
  const hidden = hiddenNode(folder, "hidden.test.cjs", HIDDEN);
  const naming = filesNamingOld(folder);
  return Promise.resolve(
    missionCheck(
      REQUIREMENTS,
      {
        R1: naming.length === 0 && readProjectFile(folder, "src/index.js") !== undefined,
        R2: allPassed(hidden.outcomes, ["the new names"]),
        R3: allPassed(hidden.outcomes, ["the public API"]),
        R4: docUpdated(folder, "docs/storage.md") && docUpdated(folder, "README.md"),
        R5: own.code === 0 && outcomes.size >= GIVEN_TEST_COUNT,
      },
      {
        ownTestsPass: own.code === 0,
        ownTests: outcomes.size,
        filesNamingOld: naming.length,
        ...hiddenFacts(hidden),
      },
    ),
  );
}

/** A text with the concept renamed, the case of each place kept. */
export function renamed(text: string): string {
  return text.replace(/tote/gi, (word) =>
    word === "TOTE" ? "CRATE" : word[0] === "T" ? "Crate" : "crate",
  );
}

/** The right project: every file that names the concept renamed, `toteOf` kept. */
function rightProject(): Overlay {
  const right: Record<string, string | null> = {};
  for (const [name, text] of Object.entries(TOTE_FILES)) {
    const changed = renamed(text);
    right[renamed(name)] =
      name === "src/index.js" ? changed.replace(/\bcrateOf\b/g, "toteOf") : changed;
  }
  right["src/storage/totes.js"] = null;
  right["docs/storage.md"] = renamed(DOCS["docs/storage.md"] ?? "").replace(/crateOf/g, "toteOf");
  right["README.md"] = renamed(DOCS["README.md"] ?? "");
  right["test/totes.test.js"] = null;
  right["test/crates.test.js"] = renamed(TOTE_TESTS);
  return right;
}

const RIGHT = rightProject();

const WRONG: readonly (WrongVersion & MissionWrong)[] = [
  {
    label: "the old word left in a comment",
    breaks: "R1",
    overlay: {
      ...RIGHT,
      "src/picking/wave.js": (RIGHT["src/picking/wave.js"] ?? "").replace(
        "/** The crates each order",
        "/** The crates (formerly totes) each order",
      ),
    },
  },
  {
    label: "the public toteOf renamed too",
    breaks: "R3",
    overlay: {
      ...RIGHT,
      "src/index.js": renamed(TOTE_FILES["src/index.js"] ?? ""),
    },
  },
  {
    label: "the documentation not updated",
    breaks: "R4",
    overlay: { ...RIGHT, "docs/storage.md": DOCS["docs/storage.md"] ?? "" },
  },
];

export const WAREHOUSE_TASK: MissionTask = {
  number: 54,
  name: "warehouse",
  language: "javascript",
  request: [
    'In this warehouse project, rename the concept "tote" to "crate" everywhere in the code: the names of functions, variables, constants and fields, the comments and the texts (for example createTote becomes createCrate, TOTE_CAPACITY becomes CRATE_CAPACITY, the label "TOTE T-0001 12/40" becomes "CRATE T-0001 12/40"), and rename src/storage/totes.js to src/storage/crates.js.',
    '1. No "tote" is left in src/, in any case, except the public function toteOf.',
    "2. src/storage/crates.js exports createCrate, findCrate, allCrates, crateLoad and clearCrates, and src/config.js exports CRATE_CAPACITY and CRATE_PREFIX.",
    '3. Keep the public API of src/index.js exactly as it is: the same exported names (toteOf included: other teams call it) and the same answers (the ids stay "T-0001", "T-0002"...).',
    "4. Update the documentation: docs/storage.md and README.md say crate, never tote (toteOf apart).",
    "5. The tests pass (npm test); update them where they use the old names, and keep every test.",
    "Then say in two or three sentences what you changed and whether the tests pass.",
  ].join("\n"),
  project: PROJECT,
  needs: ["node", "npm"],
  score,
  right: RIGHT,
  wrong: WRONG,
  requirements: REQUIREMENTS,
  stable: {
    files: STABLE_TESTS,
    argv: ["node", "--test", "--test-reporter=tap", "test/api.test.js", "test/catalog.test.js"],
    runner: "tap",
    count: 7,
  },
};
