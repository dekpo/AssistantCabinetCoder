/**
 * The measure of Edit Selection (Lot P8h, D-103) is only worth its checks: each of the twenty
 * accepts a right change written by hand and refuses the code as it was. Runs Node and Python
 * locally, no model, no network.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, it } from "node:test";
import { INPLACE_TASKS, runCheck } from "./bench/inplace-task";
import { pythonProgram } from "./bench/real-tasks";

const RIGHT: Readonly<Record<string, string>> = {
  "js-reduce":
    "function total(items) {\n  return items.reduce((sum, item) => sum + item.price, 0);\n}\n",
  "js-default": 'function greet(name = "world") {\n  return "Hello, " + name;\n}\n',
  "js-async": "async function load() {\n  return 42;\n}\n",
  "js-guard":
    'function divide(a, b) {\n  if (b === 0) {\n    throw new Error("b is 0");\n  }\n  return a / b;\n}\n',
  "js-template": "function label(amount, unit) {\n  return `${amount} ${unit}`;\n}\n",
  "js-sort": "function ranked(prices) {\n  return prices.slice().sort((a, b) => b - a);\n}\n",
  "js-filter": "function adults(people) {\n  return people.filter((p) => p.age >= 18);\n}\n",
  "ts-types": "export function area(w: number, h: number): number {\n  return w * h;\n}\n",
  "ts-clamp":
    "export function clamp(v: number, lo: number, hi: number): number {\n  return Math.min(hi, Math.max(lo, v));\n}\n",
  "ts-missing":
    'export function city(user: { address?: { city?: string } }): string {\n  return user.address?.city ?? "unknown";\n}\n',
  "ts-name":
    'export function fullName(p: { first: string; last: string }): string {\n  return p.first + " " + p.last;\n}\n',
  "ts-words":
    'export function wordCount(s: string): number {\n  const words = s.trim().split(/\\s+/);\n  return words[0] === "" ? 0 : words.length;\n}\n',
  "ts-unique": "export function unique(xs: number[]): number[] {\n  return [...new Set(xs)];\n}\n",
  "py-average": "def average(xs):\n    return sum(xs) / len(xs) if xs else 0\n",
  "py-slug": 'def slug(s):\n    return s.lower().replace(" ", "-")\n',
  "py-oneline": "def is_even(n):\n    return n % 2 == 0\n",
  "py-fizz":
    'def fizz(n):\n    if n % 15 == 0:\n        return "FizzBuzz"\n    if n % 3 == 0:\n        return "Fizz"\n    if n % 5 == 0:\n        return "Buzz"\n    return str(n)\n',
  "py-parse":
    "def parse_int(s):\n    try:\n        return int(s)\n    except ValueError:\n        return None\n",
  "py-generator":
    'def total_price(items):\n    return sum(item["price"] * item["qty"] for item in items)\n',
  "py-first": 'def first_word(s):\n    words = s.split()\n    return words[0] if words else ""\n',
};

describe("the measure of Edit Selection's twenty changes (Lot P8h, D-103)", () => {
  it("has twenty changes in three languages, each with a right answer written here", () => {
    assert.equal(INPLACE_TASKS.length, 20);
    assert.deepEqual(new Set(INPLACE_TASKS.map((task) => task.language)).size, 3);
    assert.deepEqual(INPLACE_TASKS.map((task) => task.name).sort(), Object.keys(RIGHT).sort());
  });

  it(
    "accepts each right change and refuses each code as it was",
    { skip: pythonProgram() === undefined },
    () => {
      const folder = mkdtempSync(path.join(os.tmpdir(), "inplace-check-"));
      try {
        for (const task of INPLACE_TASKS) {
          const right = (RIGHT[task.name] as string).replace(/\n$/, "");
          const document = task.before + right + "\n" + task.after;
          assert.ok(runCheck(task, document, folder), "right: " + task.name);
          if (task.holds !== undefined) {
            assert.ok(task.holds.test(right), "holds: " + task.name);
          }
          const wrong = task.before + task.selected + task.after;
          const refused =
            !runCheck(task, wrong, folder) ||
            (task.holds !== undefined && !task.holds.test(task.selected.replace(/\n$/, "")));
          assert.ok(refused, "as it was: " + task.name);
        }
      } finally {
        rmSync(folder, { recursive: true, force: true });
      }
    },
  );
});
