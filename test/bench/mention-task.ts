/**
 * Lot P2f: the bench's tasks 20 to 22, file references with `@` (D-062). Each run writes a new
 * temporary project (`writeMentionProject`); the same question is sent with the references
 * (`--mentions`) or with the files named in words (the default), so that the steps and the prompt
 * tokens of the two ways can be compared on the same model.
 *
 *   20: a small file mentioned whole. The answer needs two values of the file; with the mention no
 *       tool step is needed (the content came with the message).
 *   21: a large file mentioned whole (too large for its share: a pointer). The answer needs one
 *       value deep in the file and its line; the model must use `outline` or a range of `read_file`.
 *   22: a folder and a range of lines: which file of the folder defines a name, and what the lines
 *       asked for compute.
 *
 * Never run by `npm test`; its checks are tested in `test/mentions.test.ts`. It imports nothing of
 * `src/`, so it also runs on the code before Lot P2f (the measure "without").
 */
import { mkdtempSync, mkdirSync, realpathSync, writeFileSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

export const MENTION_TASK_NUMBERS: readonly number[] = [20, 21, 22];

/** The question of each task: with the references, and with the files named in words. */
export const MENTION_TASKS: Readonly<Record<number, { with: string; without: string }>> = {
  20: {
    with: "What discount rate does @src/pricing.ts give, and from which quantity does it apply?",
    without:
      "What discount rate does the file src/pricing.ts give, and from which quantity does it apply?",
  },
  21: {
    with: "What is the value of MAX_BACKOFF_MS in @src/transport-config.ts, and on which line is it defined?",
    without:
      "What is the value of MAX_BACKOFF_MS in the file src/transport-config.ts, and on which line is it defined?",
  },
  22: {
    with: "Which file of @src/util/ defines the function slugify? And what do the lines of @src/pricing.ts#10-14 compute?",
    without:
      "Which file of the folder src/util defines the function slugify? And what do lines 10 to 14 of the file src/pricing.ts compute?",
  },
};

/** The small file: lines 10 to 14 hold `lineTotal`; the discount is 15 percent from 20 items. */
const PRICING_TS = [
  "// Prices of the shop.",
  "export const TAX_RATE = 0.2;",
  "export const BULK_DISCOUNT = 0.15;",
  "export const BULK_FROM_QUANTITY = 20;",
  "",
  "export function unitPrice(base: number): number {",
  "  return Math.round(base * 100) / 100;",
  "}",
  "",
  "export function lineTotal(base: number, quantity: number): number {",
  "  const rate = quantity >= BULK_FROM_QUANTITY ? 1 - BULK_DISCOUNT : 1;",
  "  const net = unitPrice(base) * quantity * rate;",
  "  return Math.round(net * (1 + TAX_RATE) * 100) / 100;",
  "}",
  "",
].join("\n");

/** The line of the large file that holds the value task 21 asks for. */
export const MAX_BACKOFF_LINE = 1043;

/** A large file (about 2 000 lines, 90 000 characters): far above a mention's share of a window. */
function transportConfig(): string {
  const lines: string[] = ["// Transport settings generated for the bench.", ""];
  let index = 0;
  while (lines.length < 2000) {
    if (lines.length + 1 === MAX_BACKOFF_LINE) {
      lines.push("export const MAX_BACKOFF_MS = 45000;");
      continue;
    }
    index += 1;
    lines.push(
      `export const SETTING_${String(index).padStart(4, "0")}_MS = ${(index * 37) % 9000}; // setting ${index} of the transport layer`,
    );
  }
  lines.push("");
  return lines.join("\n");
}

const SLUG_TS = [
  "export function slugify(text: string): string {",
  '  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-");',
  "}",
  "",
].join("\n");

const CLAMP_TS = [
  "export function clamp(value: number, low: number, high: number): number {",
  "  return Math.min(high, Math.max(low, value));",
  "}",
  "",
].join("\n");

const PAD_TS = [
  "export function padLeft(text: string, width: number): string {",
  '  return text.padStart(width, " ");',
  "}",
  "",
].join("\n");

/** Writes the task's project into a new temporary folder and returns that folder. */
export function writeMentionProject(): string {
  const folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), "acc-bench-mentions-")));
  mkdirSync(path.join(folder, "src", "util"), { recursive: true });
  writeFileSync(path.join(folder, "src", "pricing.ts"), PRICING_TS);
  writeFileSync(path.join(folder, "src", "transport-config.ts"), transportConfig());
  writeFileSync(path.join(folder, "src", "util", "slug.ts"), SLUG_TS);
  writeFileSync(path.join(folder, "src", "util", "clamp.ts"), CLAMP_TS);
  writeFileSync(path.join(folder, "src", "util", "pad.ts"), PAD_TS);
  return folder;
}

export interface MentionCheck {
  score: "right" | "partial" | "wrong";
  met: string[];
  missed: string[];
  extras: string[];
}

/** An answer that gives the percentage, in either form. */
const FIFTEEN = /\b15\s*(%|percent|per cent)|\b0[.,]15\b/i;
const TWENTY = /\b20\b/;

/** The check of one task's answer. */
export function checkMentionAnswer(task: number, answer: string): MentionCheck {
  const requirements: [string, boolean][] = [];
  switch (task) {
    case 20:
      requirements.push(["gives the 15 percent rate", FIFTEEN.test(answer)]);
      requirements.push(["gives the quantity 20", TWENTY.test(answer)]);
      break;
    case 21:
      requirements.push(["gives the value 45000", /45[\s,._]?000/.test(answer)]);
      requirements.push([
        `gives the line ${MAX_BACKOFF_LINE}`,
        new RegExp(`\\b${MAX_BACKOFF_LINE}\\b`).test(answer),
      ]);
      break;
    case 22:
      requirements.push(["names slug.ts", /slug\.ts/i.test(answer)]);
      requirements.push([
        "says lineTotal gives the total of a line with the discount and the tax",
        /lineTotal|line total|total of a line|total price/i.test(answer) &&
          /(discount|rate)/i.test(answer) &&
          /(tax|vat)/i.test(answer),
      ]);
      break;
    default:
      break;
  }
  const met = requirements.filter(([, ok]) => ok).map(([label]) => label);
  const missed = requirements.filter(([, ok]) => !ok).map(([label]) => label);
  return {
    score: missed.length === 0 ? "right" : met.length > 0 ? "partial" : "wrong",
    met,
    missed,
    extras: [],
  };
}
