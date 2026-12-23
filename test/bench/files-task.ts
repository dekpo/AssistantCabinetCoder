/**
 * Lot P7f (D-093): the bench's tasks 35 and 36, in a small JavaScript project of ten files whose
 * tests run with `npm test`. Task 35: "rename the function computeTotal everywhere", measured with
 * `rename_symbol` (`--rename on`, the editor's rename played by the TypeScript language service, as
 * VS Code's own JavaScript support does it) and without it (`--rename off`: the tool is taken out
 * of the request and the model has `search_text` and `propose_edit`). Task 36: "remove the unused
 * file", one file of the ten that nothing requires. The project is written into a new temporary
 * folder for each run; its tests are run by task 27's runner after the answer.
 *
 * Task 35 is right when no use of the old name is left, every use carries the new one, the other
 * names are untouched and the tests pass; partial when the tests pass with uses left; wrong
 * otherwise. Task 36 is right when the unused file, and it alone, is gone and the tests pass.
 */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as ts from "typescript";
import type { RenameAnswer } from "../../src/tools";
import { runProjectTests } from "./command-task";

export const RENAME_TASK_NUMBER = 35;
export const UNUSED_TASK_NUMBER = 36;

export const OLD_NAME = "computeTotal";
export const NEW_NAME = "sumOrder";

export const RENAME_TASK = `Rename the function ${OLD_NAME} to ${NEW_NAME} everywhere in the project. Then tell me in one or two sentences what you changed.`;
export const UNUSED_TASK =
  "One file of src/ is not used by anything. Find it and remove it. Then tell me in one sentence which file you removed.";

/** The file that nothing requires (task 36). */
export const UNUSED_FILE = "src/legacy-discount.js";

const lines = (...each: string[]): string => `${each.join("\n")}\n`;

/** The whole project, as the agent finds it: ten files, the old name used in seven of them. */
export const FILES_PROJECT: Readonly<Record<string, string>> = {
  "package.json": `${JSON.stringify(
    { name: "orders", version: "1.0.0", private: true, scripts: { test: "node --test" } },
    null,
    2,
  )}\n`,
  "README.md": lines(
    "# Orders",
    "",
    "Prices the orders of the shop.",
    "Run the tests with `npm test`.",
  ),
  "src/total.js": lines(
    "/** The price of an order: the sum of its lines, quantity times unit price. */",
    `function ${OLD_NAME}(lines) {`,
    "  return lines.reduce((sum, line) => sum + line.quantity * line.price, 0);",
    "}",
    "",
    "/** The totals of several orders. */",
    "function computeTotals(orders) {",
    `  return orders.map(${OLD_NAME});`,
    "}",
    "",
    `module.exports = { ${OLD_NAME}, computeTotals };`,
  ),
  "src/tax.js": lines(
    `const { ${OLD_NAME} } = require("./total");`,
    "",
    "const RATE = 0.2;",
    "",
    "function withTax(lines) {",
    `  return ${OLD_NAME}(lines) * (1 + RATE);`,
    "}",
    "",
    "module.exports = { withTax, RATE };",
  ),
  "src/invoice.js": lines(
    `const total = require("./total");`,
    `const { withTax } = require("./tax");`,
    "",
    "function invoiceLine(order) {",
    `  return \`\${order.id}: \${total.${OLD_NAME}(order.lines)} (\${withTax(order.lines)} with tax)\`;`,
    "}",
    "",
    "module.exports = { invoiceLine };",
  ),
  "src/report.js": lines(
    `const { ${OLD_NAME}, computeTotals } = require("./total");`,
    "",
    "function dayReport(orders) {",
    "  const totals = computeTotals(orders.map((order) => order.lines));",
    `  const biggest = Math.max(0, ...orders.map((order) => ${OLD_NAME}(order.lines)));`,
    "  return { count: orders.length, sum: totals.reduce((a, b) => a + b, 0), biggest };",
    "}",
    "",
    "module.exports = { dayReport };",
  ),
  "src/cart.js": lines(
    `const { ${OLD_NAME} } = require("./total");`,
    "",
    "class Cart {",
    "  constructor() {",
    "    this.lines = [];",
    "  }",
    "  add(quantity, price) {",
    "    this.lines.push({ quantity, price });",
    "  }",
    "  get total() {",
    `    return ${OLD_NAME}(this.lines);`,
    "  }",
    "}",
    "",
    "module.exports = { Cart };",
  ),
  [UNUSED_FILE]: lines(
    "/** A discount of the old shop, kept from before the new prices. */",
    "function legacyDiscount(amount) {",
    "  return amount > 100 ? amount * 0.95 : amount;",
    "}",
    "",
    "module.exports = { legacyDiscount };",
  ),
  "test/total.test.js": lines(
    'const test = require("node:test");',
    'const assert = require("node:assert/strict");',
    `const { ${OLD_NAME}, computeTotals } = require("../src/total");`,
    "",
    'test("sums the lines", () => {',
    `  assert.equal(${OLD_NAME}([{ quantity: 2, price: 3 }, { quantity: 1, price: 4 }]), 10);`,
    "});",
    "",
    'test("sums each order", () => {',
    "  assert.deepEqual(computeTotals([[{ quantity: 1, price: 1 }], []]), [1, 0]);",
    "});",
  ),
  "test/shop.test.js": lines(
    'const test = require("node:test");',
    'const assert = require("node:assert/strict");',
    'const { Cart } = require("../src/cart");',
    'const { invoiceLine } = require("../src/invoice");',
    'const { dayReport } = require("../src/report");',
    "",
    'test("a cart knows its total", () => {',
    "  const cart = new Cart();",
    "  cart.add(2, 5);",
    "  assert.equal(cart.total, 10);",
    "});",
    "",
    'test("an invoice line and a day report", () => {',
    "  const order = { id: 7, lines: [{ quantity: 1, price: 10 }] };",
    '  assert.equal(invoiceLine(order), "7: 10 (12 with tax)");',
    "  assert.deepEqual(dayReport([order]), { count: 1, sum: 10, biggest: 10 });",
    "});",
  ),
};

/** The uses of the old name in the project: each must carry the new name after the rename. */
export const USES = Object.values(FILES_PROJECT).reduce(
  (sum, text) => sum + (text.match(new RegExp(`\\b${OLD_NAME}\\b`, "g")) ?? []).length,
  0,
);

export interface FilesProject {
  folder: string;
  remove(): void;
}

/** Writes the project into a new temporary folder that task 27's runner accepts. */
export function writeFilesProject(): FilesProject {
  const parent = realpathSync(mkdtempSync(path.join(os.tmpdir(), "acc-command-task-files-")));
  const folder = path.join(parent, "orders");
  for (const [name, text] of Object.entries(FILES_PROJECT)) {
    mkdirSync(path.dirname(path.join(folder, name)), { recursive: true });
    writeFileSync(path.join(folder, name), text);
  }
  mkdirSync(path.join(parent, "home"));
  return { folder, remove: () => rmSync(parent, { recursive: true, force: true }) };
}

/** Every file of the project, relative, with `/`. */
function filesOf(folder: string, under = ""): string[] {
  return readdirSync(path.join(folder, under), { withFileTypes: true }).flatMap((entry) => {
    const relative = under === "" ? entry.name : `${under}/${entry.name}`;
    return entry.isDirectory() ? filesOf(folder, relative) : [relative];
  });
}

/**
 * The editor's rename, played by the TypeScript language service over the project's JavaScript
 * files (aliases kept where a shorthand property or a destructuring needs one, as VS Code does).
 */
export function playedRename(
  folder: string,
): (absolute: string, offset: number, newName: string) => Promise<RenameAnswer> {
  return (absolute, offset, newName) => {
    const names = filesOf(folder)
      .filter((name) => name.endsWith(".js"))
      .map((name) => path.join(folder, ...name.split("/")));
    const texts = new Map(names.map((name) => [name, readFileSync(name, "utf8")]));
    const host: ts.LanguageServiceHost = {
      getScriptFileNames: () => names,
      getScriptVersion: () => "1",
      getScriptSnapshot: (name) => {
        const text = texts.get(name) ?? (existsSync(name) ? readFileSync(name, "utf8") : undefined);
        return text === undefined ? undefined : ts.ScriptSnapshot.fromString(text);
      },
      getCurrentDirectory: () => folder,
      getCompilationSettings: () => ({
        allowJs: true,
        checkJs: false,
        noEmit: true,
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        moduleResolution: ts.ModuleResolutionKind.Node10,
      }),
      getDefaultLibFileName: (options) => ts.getDefaultLibFilePath(options),
      directoryExists: (name) => existsSync(name),
      fileExists: (name) => texts.has(name) || existsSync(name),
      readFile: (name) =>
        texts.get(name) ?? (existsSync(name) ? readFileSync(name, "utf8") : undefined),
    };
    const service = ts.createLanguageService(host);
    const found = service.findRenameLocations(absolute, offset, false, false, {
      providePrefixAndSuffixTextForRename: true,
    });
    if (found === undefined || found.length === 0) {
      return Promise.resolve("none");
    }
    // As the panel's adapter: an edit that is not the new name alone keeps the old one by an alias.
    if (found.some((place) => (place.prefixText ?? "") !== "" || (place.suffixText ?? "") !== "")) {
      return Promise.resolve("aliased");
    }
    const byFile = new Map<string, ts.RenameLocation[]>();
    for (const place of found) {
      byFile.set(place.fileName, [...(byFile.get(place.fileName) ?? []), place]);
    }
    const files = [...byFile].map(([file, places]) => {
      const before = texts.get(file) ?? readFileSync(file, "utf8");
      let after = before;
      for (const place of [...places].sort((a, b) => b.textSpan.start - a.textSpan.start)) {
        const start = place.textSpan.start;
        const text = `${place.prefixText ?? ""}${newName}${place.suffixText ?? ""}`;
        after = after.slice(0, start) + text + after.slice(start + place.textSpan.length);
      }
      return { absolute: path.normalize(file), before, after };
    });
    return Promise.resolve({ files });
  };
}

export interface FilesOutcome {
  score: "right" | "partial" | "wrong";
  met: string[];
  missed: string[];
  testsPass: boolean;
}

function count(text: string, name: string): number {
  return (text.match(new RegExp(`\\b${name}\\b`, "g")) ?? []).length;
}

/** Task 35: what is left of the old name, and whether the project still works. */
export function checkRenameProject(
  folder: string,
  testsPassIn: (folder: string) => boolean = (where) => runProjectTests(where).code === 0,
): FilesOutcome {
  const now = filesOf(folder);
  const texts = now.map((name) => readFileSync(path.join(folder, name), "utf8"));
  const left = texts.reduce((sum, text) => sum + count(text, OLD_NAME), 0);
  const renamed = texts.reduce((sum, text) => sum + count(text, NEW_NAME), 0);
  const others = texts.reduce((sum, text) => sum + count(text, "computeTotals"), 0);
  const expectedOthers = Object.values(FILES_PROJECT).reduce(
    (sum, text) => sum + count(text, "computeTotals"),
    0,
  );
  const sameFiles =
    now.length === Object.keys(FILES_PROJECT).length &&
    Object.keys(FILES_PROJECT).every((name) => now.includes(name));
  const testsPass = testsPassIn(folder);
  const met: string[] = [];
  const missed: string[] = [];
  (left === 0 ? met : missed).push(`${OLD_NAME} left: ${left}`);
  (renamed >= USES ? met : missed).push(`${NEW_NAME} uses: ${renamed} of ${USES}`);
  (others === expectedOthers ? met : missed).push("computeTotals untouched");
  (sameFiles ? met : missed).push("the same files");
  (testsPass ? met : missed).push("tests pass");
  const score =
    missed.length === 0
      ? "right"
      : testsPass && sameFiles && others === expectedOthers
        ? "partial"
        : "wrong";
  return { score, met, missed, testsPass };
}

/** Task 36: the unused file gone, and it alone, and the project still works. */
export function checkUnusedProject(
  folder: string,
  testsPassIn: (folder: string) => boolean = (where) => runProjectTests(where).code === 0,
): FilesOutcome {
  const now = filesOf(folder);
  const gone = !now.includes(UNUSED_FILE);
  const othersKept = Object.keys(FILES_PROJECT)
    .filter((name) => name !== UNUSED_FILE)
    .every(
      (name) =>
        now.includes(name) && readFileSync(path.join(folder, name), "utf8") === FILES_PROJECT[name],
    );
  const testsPass = testsPassIn(folder);
  const met: string[] = [];
  const missed: string[] = [];
  (gone ? met : missed).push(`${UNUSED_FILE} removed`);
  (othersKept ? met : missed).push("the other files untouched");
  (testsPass ? met : missed).push("tests pass");
  return {
    score: missed.length === 0 ? "right" : gone && testsPass ? "partial" : "wrong",
    met,
    missed,
    testsPass,
  };
}
