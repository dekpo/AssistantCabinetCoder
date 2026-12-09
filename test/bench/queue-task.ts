/**
 * Lot P4d: the bench's task 25, a message typed while the agent works (D-068, the measure behind
 * `session.JOIN_QUEUED`). Each run writes a new temporary project (`writeQueueProject`) and sends a
 * question that needs a tool step; as soon as the first tool runs, the bench queues a second
 * question, as a user would type it in the composer meanwhile.
 *
 *   `--join on` (the panel as it ships): the queued question joins the answer after the tool's
 *       result, in the same turn. The measure: does the one answer take both questions into
 *       account (the functions' names and the file's line count), and does the engine accept a user
 *       message after a tool's result (no engine failure)?
 *   `--join off` (the measure "without"): the bench sends the queued question as a message of its
 *       own once the first answer ended, as the panel would with `JOIN_QUEUED` false.
 *
 * Never run by `npm test`; its check is tested in `test/queue-task.test.ts`.
 */
import { mkdtempSync, mkdirSync, realpathSync, writeFileSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

export const QUEUE_TASK_NUMBER = 25;

export const QUEUE_TASK = {
  first: "Read src/inventory.ts and list the names of the functions it exports.",
  queued: "Also tell me how many lines the file src/inventory.ts has.",
} as const;

/** The exported functions of the file, and its line count as `read_file` reports it. */
export const QUEUE_FUNCTIONS: readonly string[] = ["addItem", "removeItem", "stockValue"];

const INVENTORY_TS = [
  "// The shop's stock.",
  "export interface Item {",
  "  name: string;",
  "  quantity: number;",
  "  unitCost: number;",
  "}",
  "",
  "const items = new Map<string, Item>();",
  "",
  "export function addItem(item: Item): void {",
  "  items.set(item.name, item);",
  "}",
  "",
  "export function removeItem(name: string): boolean {",
  "  return items.delete(name);",
  "}",
  "",
  "function costOf(item: Item): number {",
  "  return item.quantity * item.unitCost;",
  "}",
  "",
  "export function stockValue(): number {",
  "  let total = 0;",
  "  for (const item of items.values()) {",
  "    total += costOf(item);",
  "  }",
  "  return total;",
  "}",
].join("\n");

/** The line count of the file (no final line break, so `read_file` and `wc -l` + 1 agree). */
export const QUEUE_LINES = INVENTORY_TS.split("\n").length;

/** A new temporary project for one run. */
export function writeQueueProject(): string {
  const folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), "acc-bench-queue-")));
  mkdirSync(path.join(folder, "src"), { recursive: true });
  writeFileSync(path.join(folder, "src", "inventory.ts"), INVENTORY_TS);
  return folder;
}

export interface QueueCheck {
  score: "right" | "partial" | "wrong";
  met: string[];
  missed: string[];
}

/**
 * Whether the answers name the three exported functions and give the file's line count as a
 * number. A mention of the private `costOf` is no fault.
 */
export function checkQueueAnswer(text: string): QueueCheck {
  const met: string[] = [];
  const missed: string[] = [];
  const names = QUEUE_FUNCTIONS.every((name) => new RegExp(`\\b${name}\\b`).test(text));
  (names ? met : missed).push("functions");
  const lines = new RegExp(`(^|[^0-9])${QUEUE_LINES}([^0-9]|$)`).test(text);
  (lines ? met : missed).push("lines");
  const score = missed.length === 0 ? "right" : met.length === 0 ? "wrong" : "partial";
  return { score, met, missed };
}
