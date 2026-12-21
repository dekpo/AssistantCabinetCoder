/**
 * Lot P8h (D-103): the measure of Edit Selection, owed by the night and made on 21 December 2026.
 * Twenty small changes in three languages (JavaScript, TypeScript, Python) on invented code, each
 * sent as the editor sends it (`inplace.inPlaceMessages` with `INPLACE_PROMPT`, the model's least
 * reasoning level), read as the editor reads it (`readInPlaceAnswer`), put in the document and
 * scored by running it with a check of its own. The time is the one the user waits: until the
 * answer is whole, since the change is shown only then.
 *
 *   node out/test/bench/inplace-task.js --server <address> --model <alias> [--runs 1]
 *
 * One JSON line per change, then one line of totals. The code is invented; the answers may be kept.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { parseArgs } from "node:util";
import { streamChat } from "../../src/chat";
import { getModels } from "../../src/client";
import { INPLACE_PROMPT, inPlaceMessages, readInPlaceAnswer, wholeLines } from "../../src/inplace";
import { choosableLevels } from "../../src/models";
import { pythonProgram } from "./real-tasks";

export interface InPlaceTask {
  name: string;
  language: "javascript" | "typescript" | "python";
  /** The lines above the selection, the selected lines, the lines below (each ends with a line end). */
  before: string;
  selected: string;
  after: string;
  instruction: string;
  /** Appended to the changed document and run: prints OK and ends with 0 when the change is right. */
  check: string;
  /** A pattern the changed part must hold (the form asked, beyond the behaviour). */
  holds?: RegExp;
}

const JS_HEAD = "// shop.js: a small invented shop.\nconst TAX = 0.2;\n\n";
const JS_TAIL = "\nfunction tax(amount) {\n  return amount * TAX;\n}\n";
const JS_CHECK = (lines: string): string =>
  `\nconst ok = (c, m) => { if (!c) { console.log("FAIL " + m); process.exit(1); } };\n${lines}\nconsole.log("OK");\n`;
const TS_HEAD = '// tools.ts: invented helpers.\nexport const VERSION: string = "1.0";\n\n';
const TS_TAIL = "\nexport function twice(n: number): number {\n  return n * 2;\n}\n";
const PY_HEAD = '# helpers.py: invented helpers.\nVERSION = "1.0"\n\n\n';
const PY_TAIL = "\n\ndef twice(n):\n    return n * 2\n";
const PY_CHECK = (lines: string): string =>
  `\n\ndef _ok(c, m):\n    if not c:\n        print("FAIL " + m)\n        raise SystemExit(1)\n\n\n${lines}\nprint("OK")\n`;

export const INPLACE_TASKS: readonly InPlaceTask[] = [
  {
    name: "js-reduce",
    language: "javascript",
    before: JS_HEAD,
    selected:
      "function total(items) {\n  let sum = 0;\n  for (const item of items) {\n    sum += item.price;\n  }\n  return sum;\n}\n",
    after: JS_TAIL,
    instruction: "use reduce instead of the loop",
    check: JS_CHECK(
      'ok(total([{ price: 2 }, { price: 3 }]) === 5, "sum");\nok(total([]) === 0, "empty");',
    ),
    holds: /reduce/,
  },
  {
    name: "js-default",
    language: "javascript",
    before: JS_HEAD,
    selected: 'function greet(name) {\n  return "Hello, " + name;\n}\n',
    after: JS_TAIL,
    instruction: "make name default to 'world'",
    check: JS_CHECK(
      'ok(greet() === "Hello, world", "default");\nok(greet("Ann") === "Hello, Ann", "given");',
    ),
  },
  {
    name: "js-async",
    language: "javascript",
    before: JS_HEAD,
    selected: "function load() {\n  return 42;\n}\n",
    after: JS_TAIL,
    instruction: "make it async",
    check: JS_CHECK(
      'ok(load() instanceof Promise, "promise");\nok((await load()) === 42, "value");',
    ),
  },
  {
    name: "js-guard",
    language: "javascript",
    before: JS_HEAD,
    selected: "function divide(a, b) {\n  return a / b;\n}\n",
    after: JS_TAIL,
    instruction: "throw an Error when b is 0",
    check: JS_CHECK(
      'ok(divide(6, 3) === 2, "divide");\nlet threw = false;\ntry { divide(1, 0); } catch (e) { threw = e instanceof Error; }\nok(threw, "throws");',
    ),
  },
  {
    name: "js-template",
    language: "javascript",
    before: JS_HEAD,
    selected: 'function label(amount, unit) {\n  return amount + " " + unit;\n}\n',
    after: JS_TAIL,
    instruction: "use a template literal",
    check: JS_CHECK('ok(label(3, "kg") === "3 kg", "label");'),
    holds: /`/,
  },
  {
    name: "js-sort",
    language: "javascript",
    before: JS_HEAD,
    selected: "function ranked(prices) {\n  return prices.slice().sort((a, b) => a - b);\n}\n",
    after: JS_TAIL,
    instruction: "sort from the largest to the smallest",
    check: JS_CHECK(
      'const p = [2, 10, 5];\nok(ranked(p).join() === "10,5,2", "order");\nok(p.join() === "2,10,5", "copy");',
    ),
  },
  {
    name: "js-filter",
    language: "javascript",
    before: JS_HEAD,
    selected: "function adults(people) {\n  return people;\n}\n",
    after: JS_TAIL,
    instruction: "keep only the people aged 18 or more (their field age)",
    check: JS_CHECK('ok(adults([{ age: 17 }, { age: 18 }, { age: 40 }]).length === 2, "adults");'),
  },
  {
    name: "ts-types",
    language: "typescript",
    before: TS_HEAD,
    selected: "export function area(w, h) {\n  return w * h;\n}\n",
    after: TS_TAIL,
    instruction: "add number types to the parameters and the return",
    check: JS_CHECK('ok(area(2, 3) === 6, "area");'),
    holds: /w: number.*h: number.*\): number/s,
  },
  {
    name: "ts-clamp",
    language: "typescript",
    before: TS_HEAD,
    selected:
      "export function clamp(v: number, lo: number, hi: number): number {\n  return v;\n}\n",
    after: TS_TAIL,
    instruction: "return v limited between lo and hi",
    check: JS_CHECK(
      'ok(clamp(5, 0, 3) === 3, "high");\nok(clamp(-1, 0, 3) === 0, "low");\nok(clamp(2, 0, 3) === 2, "inside");',
    ),
  },
  {
    name: "ts-missing",
    language: "typescript",
    before: TS_HEAD,
    selected:
      "export function city(user: { address?: { city?: string } }): string {\n  return user.address.city;\n}\n",
    after: TS_TAIL,
    instruction: "return 'unknown' when the address or the city is missing",
    check: JS_CHECK(
      'ok(city({}) === "unknown", "no address");\nok(city({ address: {} }) === "unknown", "no city");\nok(city({ address: { city: "Lyon" } }) === "Lyon", "city");',
    ),
  },
  {
    name: "ts-name",
    language: "typescript",
    before: TS_HEAD,
    selected:
      "export function fullName(p: { first: string; last: string }): string {\n  return p.first;\n}\n",
    after: TS_TAIL,
    instruction: "return the first and the last name separated by a space",
    check: JS_CHECK('ok(fullName({ first: "Ada", last: "Lovelace" }) === "Ada Lovelace", "name");'),
  },
  {
    name: "ts-words",
    language: "typescript",
    before: TS_HEAD,
    selected: 'export function wordCount(s: string): number {\n  return s.split(" ").length;\n}\n',
    after: TS_TAIL,
    instruction: "ignore extra spaces, and return 0 for an empty or blank string",
    check: JS_CHECK(
      'ok(wordCount("  a  b c ") === 3, "spaces");\nok(wordCount("") === 0, "empty");\nok(wordCount("   ") === 0, "blank");',
    ),
  },
  {
    name: "ts-unique",
    language: "typescript",
    before: TS_HEAD,
    selected: "export function unique(xs: number[]): number[] {\n  return xs;\n}\n",
    after: TS_TAIL,
    instruction: "remove the duplicates, keeping the first order",
    check: JS_CHECK('ok(unique([3, 1, 3, 2, 1]).join() === "3,1,2", "unique");'),
  },
  {
    name: "py-average",
    language: "python",
    before: PY_HEAD,
    selected: "def average(xs):\n    return sum(xs) / len(xs)\n",
    after: PY_TAIL,
    instruction: "return 0 for an empty list",
    check: PY_CHECK('_ok(average([]) == 0, "empty")\n_ok(average([1, 3]) == 2, "average")'),
  },
  {
    name: "py-slug",
    language: "python",
    before: PY_HEAD,
    selected: "def slug(s):\n    return s.lower()\n",
    after: PY_TAIL,
    instruction: "replace the spaces with hyphens too",
    check: PY_CHECK('_ok(slug("Hello Big World") == "hello-big-world", "slug")'),
  },
  {
    name: "py-oneline",
    language: "python",
    before: PY_HEAD,
    selected:
      "def is_even(n):\n    if n % 2 == 0:\n        return True\n    else:\n        return False\n",
    after: PY_TAIL,
    instruction: "simplify the body to one line",
    check: PY_CHECK('_ok(is_even(4) is True, "even")\n_ok(is_even(3) is False, "odd")'),
    holds: /^def is_even\(n\):\n\s+return [^\n]+\n?$/,
  },
  {
    name: "py-fizz",
    language: "python",
    before: PY_HEAD,
    selected: "def fizz(n):\n    return str(n)\n",
    after: PY_TAIL,
    instruction: "return 'Fizz' for multiples of 3, 'Buzz' for multiples of 5, 'FizzBuzz' for both",
    check: PY_CHECK(
      '_ok([fizz(i) for i in (1, 3, 5, 15)] == ["1", "Fizz", "Buzz", "FizzBuzz"], "fizz")',
    ),
  },
  {
    name: "py-parse",
    language: "python",
    before: PY_HEAD,
    selected: "def parse_int(s):\n    return int(s)\n",
    after: PY_TAIL,
    instruction: "return None when s is not a whole number",
    check: PY_CHECK(
      '_ok(parse_int("12") == 12, "number")\n_ok(parse_int("x1") is None, "not a number")',
    ),
  },
  {
    name: "py-generator",
    language: "python",
    before: PY_HEAD,
    selected:
      'def total_price(items):\n    total = 0\n    for item in items:\n        total += item["price"] * item["qty"]\n    return total\n',
    after: PY_TAIL,
    instruction: "use sum with a generator expression",
    check: PY_CHECK(
      '_ok(total_price([{"price": 2, "qty": 3}, {"price": 1, "qty": 1}]) == 7, "total")\n_ok(total_price([]) == 0, "empty")',
    ),
    holds: /sum\(/,
  },
  {
    name: "py-first",
    language: "python",
    before: PY_HEAD,
    selected: "def first_word(s):\n    return s.split()[0]\n",
    after: PY_TAIL,
    instruction: "return an empty string when s has no word",
    check: PY_CHECK(
      '_ok(first_word("  hi there") == "hi", "word")\n_ok(first_word("   ") == "", "none")',
    ),
  },
];

const EXTENSIONS = { javascript: "mjs", typescript: "mts", python: "py" } as const;

/** Runs the changed document with its check: right when it prints OK and ends with 0. */
export function runCheck(task: InPlaceTask, document: string, folder: string): boolean {
  const file = path.join(folder, `${task.name}.${EXTENSIONS[task.language]}`);
  writeFileSync(file, document + task.check);
  const program = task.language === "python" ? (pythonProgram() ?? "python") : process.execPath;
  const done = spawnSync(program, [file], { encoding: "utf8", timeout: 20_000 });
  return done.status === 0 && /(^|\n)OK\s*$/.test(done.stdout ?? "");
}

function median(values: number[]): number | undefined {
  if (values.length === 0) {
    return undefined;
  }
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      server: { type: "string" },
      model: { type: "string" },
      runs: { type: "string", default: "1" },
    },
  });
  if (values.server === undefined || values.model === undefined) {
    throw new Error("Usage: --server <address> --model <alias> [--runs 1]");
  }
  const options = { baseUrl: values.server, timeoutSeconds: 300 };
  const listed = await getModels(options);
  const info = listed.models.find((model) => model.id === values.model);
  const levels = choosableLevels(info?.reasoning);
  const folder = mkdtempSync(path.join(os.tmpdir(), "inplace-task-"));
  const times: number[] = [];
  let right = 0;
  let total = 0;
  try {
    for (let run = 0; run < Number(values.runs); run++) {
      for (const task of INPLACE_TASKS) {
        const text = task.before + task.selected + task.after;
        const start = task.before.length;
        const part = wholeLines(text, start, start + task.selected.length);
        const request = {
          display: `src/${task.name}.${EXTENSIONS[task.language]}`,
          language: task.language,
          text,
          part,
          instruction: task.instruction,
        };
        const started = Date.now();
        let firstText: number | undefined;
        let answer = "";
        const result = await streamChat(
          options,
          {
            model: values.model,
            messages: inPlaceMessages(request, INPLACE_PROMPT),
            stream: true,
            stream_options: { include_usage: true },
            ...(levels === undefined ? {} : { reasoning_effort: levels[0] as string }),
          },
          {
            onFirstEvent: () => undefined,
            onText: (delta) => {
              firstText ??= Date.now() - started;
              answer += delta;
            },
          },
          new AbortController().signal,
          () => undefined,
        );
        const ms = Date.now() - started;
        const read =
          result.outcome === "complete" && result.finish !== "length"
            ? readInPlaceAnswer(answer, request)
            : ({ ok: false, end: "failed" } as const);
        let ok = false;
        let holds: boolean | undefined;
        if (read.ok) {
          ok = runCheck(task, text.slice(0, part.start) + read.text + text.slice(part.end), folder);
          if (task.holds !== undefined) {
            holds = task.holds.test(read.text);
            ok = ok && holds;
          }
        }
        total++;
        right += ok ? 1 : 0;
        times.push(ms);
        console.log(
          JSON.stringify({
            model: values.model,
            level: levels?.[0] ?? null,
            task: task.name,
            run,
            right: ok,
            read: read.ok ? "ok" : read.end,
            ...(holds === undefined ? {} : { holds }),
            firstTextMs: firstText ?? null,
            ms,
            answer: read.ok ? undefined : answer.slice(0, 400),
          }),
        );
      }
    }
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
  console.log(
    JSON.stringify({
      model: values.model,
      level: levels?.[0] ?? null,
      right,
      total,
      medianMs: median(times),
      under5s: times.filter((ms) => ms < 5_000).length,
      maxMs: Math.max(...times),
    }),
  );
}

if (require.main === module) {
  void main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
