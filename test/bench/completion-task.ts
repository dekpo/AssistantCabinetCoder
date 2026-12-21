/**
 * Lot P7i (D-118): the measure of completion while typing. Fifty places cut in code of three
 * languages (Python, JavaScript, TypeScript): invented files written here, and public files given
 * on the command line (free licences, read only, never copied into the repository). At each place
 * the rest of the line is taken away, as if the developer had typed up to the cursor; the request
 * is the extension's own (`CompletionDesk` with `client.postCompletion`, an explicit ask so no wait
 * is added), and the answer is the one the editor would show. Scored: the first line shown equal to
 * the line taken away, to the letter (trailing spaces aside); the share a reader accepts as it is is
 * read by a person from the JSON lines. Timed: the request alone, in milliseconds.
 *
 *   node out/test/bench/completion-task.js --server <address> --python <file> --javascript <file>
 *     --typescript <file> [--chat <alias>] [--seed 7]
 *
 * With `--chat`, a conversation with that model runs on the same server for the whole sitting
 * (started again when it ends), to time completion while a conversation runs.
 * One JSON line per place, then one line of totals.
 */
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { streamChat } from "../../src/chat";
import { getModels, postCompletion } from "../../src/client";
import { codeOf } from "../../src/codes";
import { CompletionDesk, share, type CompletionBody } from "../../src/completion";

export type BenchLanguage = "python" | "javascript" | "typescript";

export const INVENTED_FILES: Record<BenchLanguage, string> = {
  python: [
    '"""orders.py: an invented shop\'s orders."""',
    "from dataclasses import dataclass, field",
    "",
    "",
    "@dataclass",
    "class Line:",
    "    product: str",
    "    quantity: int",
    "    unit_price: float",
    "",
    "    def total(self) -> float:",
    "        return self.quantity * self.unit_price",
    "",
    "",
    "@dataclass",
    "class Order:",
    "    number: int",
    "    customer: str",
    "    lines: list[Line] = field(default_factory=list)",
    "",
    "    def add(self, product: str, quantity: int, unit_price: float) -> None:",
    "        self.lines.append(Line(product, quantity, unit_price))",
    "",
    "    def subtotal(self) -> float:",
    "        return sum(line.total() for line in self.lines)",
    "",
    "    def tax(self, rate: float = 0.2) -> float:",
    "        return round(self.subtotal() * rate, 2)",
    "",
    "    def grand_total(self) -> float:",
    "        return round(self.subtotal() + self.tax(), 2)",
    "",
    "",
    "def orders_of(customer: str, orders: list[Order]) -> list[Order]:",
    "    return [order for order in orders if order.customer == customer]",
    "",
    "",
    "def largest(orders: list[Order]) -> Order | None:",
    "    if not orders:",
    "        return None",
    "    return max(orders, key=lambda order: order.grand_total())",
    "",
    "",
    "def summary(orders: list[Order]) -> dict[str, float]:",
    "    totals: dict[str, float] = {}",
    "    for order in orders:",
    "        totals[order.customer] = totals.get(order.customer, 0.0) + order.grand_total()",
    "    return totals",
    "",
  ].join("\n"),
  javascript: [
    "// inventory.js: an invented warehouse.",
    '"use strict";',
    "",
    "class Inventory {",
    "  constructor() {",
    "    this.items = new Map();",
    "  }",
    "",
    "  add(name, count) {",
    "    const current = this.items.get(name) ?? 0;",
    "    this.items.set(name, current + count);",
    "  }",
    "",
    "  remove(name, count) {",
    "    const current = this.items.get(name) ?? 0;",
    "    if (count > current) {",
    '      throw new Error("not enough " + name);',
    "    }",
    "    this.items.set(name, current - count);",
    "  }",
    "",
    "  countOf(name) {",
    "    return this.items.get(name) ?? 0;",
    "  }",
    "",
    "  names() {",
    "    return [...this.items.keys()].sort();",
    "  }",
    "",
    "  total() {",
    "    let sum = 0;",
    "    for (const count of this.items.values()) {",
    "      sum += count;",
    "    }",
    "    return sum;",
    "  }",
    "",
    "  lowStock(limit) {",
    "    return this.names().filter((name) => this.countOf(name) < limit);",
    "  }",
    "}",
    "",
    "function fromList(list) {",
    "  const inventory = new Inventory();",
    "  for (const entry of list) {",
    "    inventory.add(entry.name, entry.count);",
    "  }",
    "  return inventory;",
    "}",
    "",
    "module.exports = { Inventory, fromList };",
    "",
  ].join("\n"),
  typescript: [
    "// calendar.ts: invented meeting helpers.",
    "export interface Meeting {",
    "  title: string;",
    "  start: Date;",
    "  minutes: number;",
    "  room?: string;",
    "}",
    "",
    "export function endOf(meeting: Meeting): Date {",
    "  return new Date(meeting.start.getTime() + meeting.minutes * 60_000);",
    "}",
    "",
    "export function overlaps(a: Meeting, b: Meeting): boolean {",
    "  return a.start < endOf(b) && b.start < endOf(a);",
    "}",
    "",
    "export function inRoom(meetings: Meeting[], room: string): Meeting[] {",
    "  return meetings.filter((meeting) => meeting.room === room);",
    "}",
    "",
    "export function sortByStart(meetings: Meeting[]): Meeting[] {",
    "  return [...meetings].sort((a, b) => a.start.getTime() - b.start.getTime());",
    "}",
    "",
    "export function totalMinutes(meetings: Meeting[]): number {",
    "  return meetings.reduce((sum, meeting) => sum + meeting.minutes, 0);",
    "}",
    "",
    "export function conflicts(meetings: Meeting[]): [Meeting, Meeting][] {",
    "  const found: [Meeting, Meeting][] = [];",
    "  const sorted = sortByStart(meetings);",
    "  for (let i = 0; i < sorted.length; i++) {",
    "    for (let j = i + 1; j < sorted.length; j++) {",
    "      if (overlaps(sorted[i], sorted[j])) {",
    "        found.push([sorted[i], sorted[j]]);",
    "      }",
    "    }",
    "  }",
    "  return found;",
    "}",
    "",
    "export function freeRooms(meetings: Meeting[], rooms: string[], at: Date): string[] {",
    "  const busy = new Set(",
    "    meetings",
    "      .filter((meeting) => meeting.start <= at && at < endOf(meeting))",
    "      .map((meeting) => meeting.room),",
    "  );",
    "  return rooms.filter((room) => !busy.has(room));",
    "}",
    "",
  ].join("\n"),
};

/** One place: the text before the cursor, after it, and the line's end taken away. */
export interface Place {
  source: string;
  language: BenchLanguage;
  line: number;
  kind: "middle" | "start";
  before: string;
  after: string;
  lineBefore: string;
  expected: string;
}

/** A small seeded generator, so that the same places come back at each sitting. */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 4_294_967_296;
  };
}

const COMMENT = /^\s*(?:#|\/\/|\/\*|\*|"""|''')/;

/** Whether a line is worth a place: code, neither too short nor too long, not only closers. */
export function isCandidate(line: string): boolean {
  const text = line.trim();
  return text.length >= 15 && text.length <= 100 && !COMMENT.test(line) && /[A-Za-z]/.test(text);
}

/**
 * `count` places of a file: lines chosen by the seed, half cut in the middle of the line (after a
 * space or a mark, never inside a word), half at the start of the line (after its indentation).
 * The rest of the line is taken away; the lines after it stay.
 */
export function placesOf(
  source: string,
  language: BenchLanguage,
  text: string,
  count: number,
  random: () => number,
): Place[] {
  const lines = text.replace(/\r/g, "").split("\n");
  const candidates = lines
    .map((line, index) => index)
    .filter((index) => isCandidate(lines[index] ?? ""));
  const chosen: number[] = [];
  while (chosen.length < Math.min(count, candidates.length)) {
    const index = candidates[Math.floor(random() * candidates.length)] as number;
    if (!chosen.includes(index)) {
      chosen.push(index);
    }
  }
  chosen.sort((a, b) => a - b);
  const word = /[\p{L}\p{N}_$]/u;
  return chosen.map((index, order) => {
    const line = lines[index] ?? "";
    const indent = line.length - line.trimStart().length;
    let cut = indent;
    const kind = order % 2 === 0 ? "middle" : "start";
    if (kind === "middle") {
      const middle = indent + Math.floor((line.length - indent) / 2);
      cut = indent;
      for (let at = middle; at > indent; at--) {
        if (!word.test(line.charAt(at - 1)) || !word.test(line.charAt(at))) {
          cut = at;
          break;
        }
      }
    }
    const head = lines.slice(0, index).join("\n");
    const lineBefore = line.slice(0, cut);
    return {
      source,
      language,
      line: index + 1,
      kind: cut === indent ? "start" : "middle",
      before: (index === 0 ? "" : head + "\n") + lineBefore,
      after: "\n" + lines.slice(index + 1).join("\n"),
      lineBefore,
      expected: line.slice(cut).trimEnd(),
    };
  });
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      server: { type: "string" },
      python: { type: "string" },
      javascript: { type: "string" },
      typescript: { type: "string" },
      chat: { type: "string" },
      seed: { type: "string", default: "7" },
    },
  });
  if (
    values.server === undefined ||
    values.python === undefined ||
    values.javascript === undefined ||
    values.typescript === undefined
  ) {
    throw new Error(
      "Usage: --server <address> --python <file> --javascript <file> --typescript <file> [--chat <alias>] [--seed 7]",
    );
  }
  const options = { baseUrl: values.server, timeoutSeconds: 300 };
  const listed = await getModels(options);
  const card = listed.models.find((model) => model.completion === true);
  if (listed.features?.completion !== true || card === undefined) {
    throw new Error("The server offers no completion.");
  }
  const random = seeded(Number(values.seed));
  const places = [
    ...placesOf("invented", "python", INVENTED_FILES.python, 8, random),
    ...placesOf("invented", "javascript", INVENTED_FILES.javascript, 8, random),
    ...placesOf("invented", "typescript", INVENTED_FILES.typescript, 8, random),
    ...placesOf("public", "python", readFileSync(values.python, "utf8"), 9, random),
    ...placesOf("public", "javascript", readFileSync(values.javascript, "utf8"), 9, random),
    ...placesOf("public", "typescript", readFileSync(values.typescript, "utf8"), 8, random),
  ];

  const chatStop = new AbortController();
  let chatRuns = 0;
  let chatBusy = false;
  const chatLoop = async (model: string): Promise<void> => {
    while (!chatStop.signal.aborted) {
      chatRuns++;
      chatBusy = true;
      await streamChat(
        options,
        {
          model,
          messages: [
            {
              role: "user",
              content:
                "Write a long, detailed tutorial on writing a small HTTP server in TypeScript, with many code examples.",
            },
          ],
          stream: true,
          stream_options: { include_usage: true },
        },
        { onFirstEvent: () => undefined, onText: () => undefined },
        chatStop.signal,
        () => undefined,
      ).catch(() => undefined);
      chatBusy = false;
    }
  };
  const chat = values.chat === undefined ? undefined : chatLoop(values.chat);
  if (chat !== undefined) {
    // Let the conversation reach its engine before the first place.
    await new Promise((resolve) => setTimeout(resolve, 3_000));
  }

  const times: number[] = [];
  let exact = 0;
  let empty = 0;
  let failed = 0;
  try {
    for (const place of places) {
      let ms = 0;
      let code: string | undefined;
      const desk = new CompletionDesk({
        request: async (body: CompletionBody, signal: AbortSignal) => {
          const started = Date.now();
          try {
            return await postCompletion(options, body, signal);
          } catch (error) {
            code = codeOf(error);
            throw error;
          } finally {
            ms = Date.now() - started;
          }
        },
        wait: () => Promise.resolve(),
        now: () => Date.now(),
        log: () => undefined,
      });
      desk.setModel({ id: card.id, window: card.contextWindow });
      const duringChat = chatBusy;
      const shown = await desk.complete({
        before: place.before,
        after: place.after,
        lineBefore: place.lineBefore,
        lineAfter: "",
        language: place.language,
        explicit: true,
      });
      const first = (shown ?? "").split("\n")[0]?.trimEnd() ?? "";
      const right = shown !== undefined && first === place.expected;
      exact += right ? 1 : 0;
      empty += shown === undefined && code === undefined ? 1 : 0;
      failed += code === undefined ? 0 : 1;
      if (code === undefined) {
        times.push(ms);
      }
      console.log(
        JSON.stringify({
          source: place.source,
          language: place.language,
          line: place.line,
          kind: place.kind,
          typed: place.lineBefore.trimStart(),
          expected: place.expected,
          shown: shown ?? null,
          right,
          ms,
          code: code ?? null,
          duringChat,
        }),
      );
    }
  } finally {
    chatStop.abort();
    await chat;
  }
  const sorted = [...times].sort((a, b) => a - b);
  console.log(
    JSON.stringify({
      totals: true,
      model: card.id,
      places: places.length,
      exact,
      empty,
      failed,
      medianMs: share(sorted, 0.5) ?? null,
      slowMs: share(sorted, 0.9) ?? null,
      chat: values.chat ?? null,
      chatRuns,
    }),
  );
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(codeOf(error));
    process.exitCode = 1;
  });
}
