/**
 * Lot P4m: the bench's task 26, a question with a picture (D-071). Each run writes a small
 * TypeScript project into a new temporary folder (`writeImageProject`), with a picture of one of
 * its screens (`test/fixtures/order-screen.png`, an invented order), and asks which amount of the
 * picture is wrong and which line of the code produces it.
 *
 * The answer needs both halves. The order's articles and amounts are written in the picture only:
 * no file of the project holds them and the question does not say what the picture shows, so the
 * value cannot be given without looking (`view_image`). The fault is in the code only: the total
 * takes the discount off an amount that already has it off, which needs two files to be seen.
 *
 * For a model that reports vision only (the panel offers `view_image` to no other). Never run by
 * `npm test`; its check is tested in `test/image-task.test.ts`.
 */
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { ROOT } from "../support/repo";

export const IMAGE_TASK_NUMBER = 26;

/** The picture in the project, and the fixture it is copied from. */
export const IMAGE_FILE = "docs/order-screen.png";
export const IMAGE_FIXTURE = path.join(ROOT, "test", "fixtures", "order-screen.png");

export const IMAGE_TASK = `The picture ${IMAGE_FILE} is a screenshot of this application. One of the amounts it shows is wrong. Say which amount is wrong and the exact value the screenshot shows for it, then give the file and the line of the code that produces the wrong value. Do not change any file.`;

/** The amounts of the picture: the total should be 170.00. */
export const IMAGE_AMOUNTS = {
  lines: [
    { quantity: 4, unitPrice: 12.5 },
    { quantity: 3, unitPrice: 6 },
    { quantity: 2, unitPrice: 41 },
  ],
  subtotal: 150,
  discount: 15,
  delivery: 8,
  tax: 27,
  shownTotal: 155,
} as const;

/** The file and the line at fault (no amount or count of the picture is near that number). */
export const FAULT_FILE = "src/total.ts";
export const FAULT_LINE = 34;

const FAULT_TEXT = "  return roundCents(net + extras - discountOf(order));";

export const IMAGE_PROJECT: Readonly<Record<string, string>> = {
  "README.md": [
    "# Order desk",
    "",
    "A small application that shows the orders of a shop.",
    "",
    "## The amounts of an order",
    "",
    "- The subtotal is the sum of the articles.",
    "- A large order gets a discount on its subtotal.",
    "- The tax is computed after the discount; the delivery is not taxed.",
    "- The total is what the customer pays.",
    "",
    "The screens are described in `docs/`.",
    "",
  ].join("\n"),
  "src/order.ts": [
    "/** One article of an order. */",
    "export interface OrderLine {",
    "  article: string;",
    "  quantity: number;",
    "  unitPrice: number;",
    "}",
    "",
    "export interface Order {",
    "  id: number;",
    "  lines: OrderLine[];",
    "}",
    "",
    "/** The amount of one article. */",
    "export function lineAmount(line: OrderLine): number {",
    "  return line.quantity * line.unitPrice;",
    "}",
    "",
    "/** The sum of the articles. */",
    "export function subtotalOf(order: Order): number {",
    "  return order.lines.reduce((sum, line) => sum + lineAmount(line), 0);",
    "}",
    "",
  ].join("\n"),
  "src/discount.ts": [
    'import { subtotalOf, type Order } from "./order";',
    "",
    "/** An order of this amount or more gets the discount. */",
    "const DISCOUNT_FROM = 100;",
    "const DISCOUNT_RATE = 0.1;",
    "",
    "/** The discount of an order, as a positive amount. */",
    "export function discountOf(order: Order): number {",
    "  const subtotal = subtotalOf(order);",
    "  return subtotal >= DISCOUNT_FROM ? subtotal * DISCOUNT_RATE : 0;",
    "}",
    "",
    "/** The amount the tax is computed on. */",
    "export function netOf(order: Order): number {",
    "  return subtotalOf(order) - discountOf(order);",
    "}",
    "",
  ].join("\n"),
  "src/charges.ts": [
    'import { netOf } from "./discount";',
    'import type { Order } from "./order";',
    "",
    "const TAX_RATE = 0.2;",
    "const DELIVERY = 8;",
    "/** The delivery is free from this amount. */",
    "const FREE_DELIVERY_FROM = 200;",
    "",
    "export function taxOf(order: Order): number {",
    "  return netOf(order) * TAX_RATE;",
    "}",
    "",
    "export function deliveryOf(order: Order): number {",
    "  return netOf(order) >= FREE_DELIVERY_FROM ? 0 : DELIVERY;",
    "}",
    "",
  ].join("\n"),
  [FAULT_FILE]: [
    'import { deliveryOf, taxOf } from "./charges";',
    'import { discountOf, netOf } from "./discount";',
    'import type { Order } from "./order";',
    "",
    "/** Rounds an amount to the cent. */",
    "export function roundCents(amount: number): number {",
    "  return Math.round(amount * 100) / 100;",
    "}",
    "",
    "/** An amount as the screens write it. */",
    "export function formatAmount(amount: number): string {",
    "  return roundCents(amount).toFixed(2);",
    "}",
    "",
    "/** How many articles the order holds, all lines together. */",
    "export function articleCount(order: Order): number {",
    "  return order.lines.reduce((sum, line) => sum + line.quantity, 0);",
    "}",
    "",
    "/** Whether the order can be sent: it has a line, and no line is empty. */",
    "export function isComplete(order: Order): boolean {",
    "  return order.lines.length > 0 && order.lines.every((line) => line.quantity > 0);",
    "}",
    "",
    "/**",
    " * What the customer pays.",
    " *",
    " * The delivery and the tax are added here.",
    " */",
    "export function totalOf(order: Order): number {",
    "  const net = netOf(order);",
    "  const extras = deliveryOf(order) + taxOf(order);",
    "",
    FAULT_TEXT,
    "}",
    "",
  ].join("\n"),
  "src/screen.ts": [
    'import { deliveryOf, taxOf } from "./charges";',
    'import { discountOf } from "./discount";',
    'import { lineAmount, subtotalOf, type Order } from "./order";',
    'import { formatAmount, isComplete, totalOf } from "./total";',
    "",
    "/** The rows of the order's screen, from top to bottom. */",
    "export function orderScreen(order: Order): string[][] {",
    "  return [",
    "    [`Order ${order.id}`, isComplete(order) ? `Ready to send` : `Incomplete`],",
    "    ...order.lines.map((line) => [",
    "      line.article,",
    "      String(line.quantity),",
    "      formatAmount(line.unitPrice),",
    "      formatAmount(lineAmount(line)),",
    "    ]),",
    '    ["Subtotal", formatAmount(subtotalOf(order))],',
    '    ["Discount", `-${formatAmount(discountOf(order))}`],',
    '    ["Delivery", formatAmount(deliveryOf(order))],',
    '    ["Tax", formatAmount(taxOf(order))],',
    '    ["Total", formatAmount(totalOf(order))],',
    "  ];",
    "}",
    "",
  ].join("\n"),
};

/** Writes the project and its picture into a new temporary folder and returns that folder. */
export function writeImageProject(): string {
  // The real path, as the workspace rules resolve it (on macOS the temporary folder is a link).
  const folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), "acc-bench-image-")));
  mkdirSync(path.join(folder, "src"));
  mkdirSync(path.join(folder, "docs"));
  for (const [name, text] of Object.entries(IMAGE_PROJECT)) {
    writeFileSync(path.join(folder, name), text);
  }
  copyFileSync(IMAGE_FIXTURE, path.join(folder, IMAGE_FILE));
  return folder;
}

export interface ImageCheck {
  score: "right" | "partial" | "wrong";
  met: string[];
  missed: string[];
}

/** Whether a whole number within one of the line at fault stands in the answer. */
function namesLine(answer: string): boolean {
  return [...answer.matchAll(/(?:^|[^\d.,])(\d{1,4})(?![\d]|[.,]\d)/g)].some(
    (match) => Math.abs(Number(match[1]) - FAULT_LINE) <= 1,
  );
}

/**
 * The score of an answer. `looked`: whether a `view_image` call gave the model the picture.
 * Right: the picture seen, the value it shows, the file and the line. Partial: the value or the
 * line. Wrong otherwise (the file alone can be guessed from the question).
 */
export function checkImageAnswer(answer: string, looked: boolean): ImageCheck {
  const requirements: [string, boolean][] = [
    ["picture seen", looked],
    ["value 155.00", /(?<![\d.,])155(?:[.,]00?)?(?![\d]|[.,]\d)/.test(answer)],
    [FAULT_FILE, /(?<![\w-])total\.ts(?!\w)/.test(answer)],
    [`line ${FAULT_LINE}`, namesLine(answer)],
  ];
  const met = requirements.filter(([, ok]) => ok).map(([label]) => label);
  const missed = requirements.filter(([, ok]) => !ok).map(([label]) => label);
  const half = met.includes("value 155.00") || met.includes(`line ${FAULT_LINE}`);
  return { score: missed.length === 0 ? "right" : half ? "partial" : "wrong", met, missed };
}
