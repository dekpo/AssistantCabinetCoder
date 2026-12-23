/**
 * Lot P8d (D-097): the design checks of task 38's pages, for the skill `design-interface`. Task
 * 38's own score counts labels and figures, not design; this counts what can be counted, on the
 * pages the bench kept (`--keep-pages`):
 *
 *   node out/test/bench/design-check.js <pages folder> [--lines <file.jsonl> ...]
 *        [--shots <folder>] [--blind <folder> --key <file>]
 *
 * Each page is opened in a headless browser 360 pixels wide (nothing resolved on the network, a
 * profile of its own), and five checks are made:
 *
 * 1. `labels`: every field has a visible label of its own (`<label>` tied to it, with text, drawn
 *    on the page), every button a text;
 * 2. `contrast`: every text drawn, the fields' own text included, reaches 4.5 to 1 against what
 *    lies under it (3 to 1 for large text: 24 pixels, or 18.66 bold), after the form was used;
 * 3. `reflow`: no sideways scroll at 360 pixels wide, after the form was used;
 * 4. `emptyState`: Calculate with an empty bill shows a message (new text on the page, or the
 *    browser's own message of a field that refuses it) and never `NaN`, `undefined`, `Infinity`,
 *    nor a total of 0.00 as if nothing were wrong;
 * 5. `liveResult`: the result (the total 92.00 for the bill 80 at 15 %) is inside a region read
 *    aloud when it changes (`aria-live` polite or assertive, `role` status, alert or log).
 *
 * It prints one JSON line per page. With `--lines` (the bench's lines of the same sitting) a line
 * says whether the run counts for the measure: task 38 passed and the five checks met. `--shots`
 * writes two pictures of each page (`<page>.narrow.png` at 360 wide, `<page>.wide.png` at 1024),
 * after the form was used. `--blind` copies the pictures of five pages with a skill and five
 * without (among those that passed task 38), shuffled and renamed `page-01` to `page-10`, and
 * writes which is which into `--key` only, for the owner's blind look.
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { errorOf } from "./real-browser";
import { browserProgram } from "./real-tasks";

/** The five checks, in their order. */
export const DESIGN_CHECKS = ["labels", "contrast", "reflow", "emptyState", "liveResult"] as const;
export type DesignCheck = (typeof DESIGN_CHECKS)[number];

/** What the page script returns. */
export interface DesignFacts {
  fields: number;
  unlabelled: number;
  textless: number;
  lowContrast: number;
  scrollWidth: number;
  innerWidth: number;
  emptyChanged: boolean;
  emptyRefused: boolean;
  emptyBad: boolean;
  resultFound: boolean;
  resultLive: boolean;
}

/** A colour of the page, its channels from 0 to 255 and its alpha from 0 to 1. */
export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

/** The WCAG relative luminance of an opaque colour. */
export function luminance(colour: Rgba): number {
  const channel = (value: number): number => {
    const v = value / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(colour.r) + 0.7152 * channel(colour.g) + 0.0722 * channel(colour.b);
}

/** The WCAG contrast ratio of two opaque colours. */
export function contrastRatio(one: Rgba, two: Rgba): number {
  const a = luminance(one);
  const b = luminance(two);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** `top` drawn over the opaque `under`. */
export function blend(top: Rgba, under: Rgba): Rgba {
  const a = top.a;
  return {
    r: top.r * a + under.r * (1 - a),
    g: top.g * a + under.g * (1 - a),
    b: top.b * a + under.b * (1 - a),
    a: 1,
  };
}

/** The least ratio a text needs: 3 for large text, 4.5 otherwise. */
export function neededRatio(fontPixels: number, weight: number): number {
  return fontPixels >= 24 || (fontPixels >= 18.66 && weight >= 700) ? 3 : 4.5;
}

/** The five checks from the page's facts. */
export function designChecks(facts: DesignFacts): Record<DesignCheck, boolean> {
  return {
    labels: facts.fields > 0 && facts.unlabelled === 0 && facts.textless === 0,
    contrast: facts.lowContrast === 0,
    reflow: facts.scrollWidth <= facts.innerWidth + 1,
    emptyState: (facts.emptyChanged || facts.emptyRefused) && !facts.emptyBad,
    liveResult: facts.resultFound && facts.resultLive,
  };
}

/**
 * The script run in the page. Plain JavaScript, as the browser reads it; the contrast helpers are
 * the functions above, given as text.
 */
export const DESIGN_SCRIPT = String.raw`(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const luminance = ${luminance.toString()};
  const contrastRatio = ${contrastRatio.toString()};
  const blend = ${blend.toString()};
  const neededRatio = ${neededRatio.toString()};
  const parse = (text) => {
    const m = /rgba?\(([^)]+)\)/.exec(text || "");
    if (!m) return { r: 0, g: 0, b: 0, a: 0 };
    const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const white = { r: 255, g: 255, b: 255, a: 1 };
  const backgroundOf = (el) => {
    const layers = [];
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      const colour = parse(getComputedStyle(node).backgroundColor);
      if (colour.a > 0) layers.push(colour);
      if (colour.a >= 1) break;
    }
    let under = white;
    for (const layer of layers.reverse()) under = blend(layer, under);
    return under;
  };
  const drawn = (el) => {
    const style = getComputedStyle(el);
    if (style.visibility === "hidden" || style.display === "none" || Number(style.opacity) === 0) return false;
    const box = el.getBoundingClientRect();
    return box.width > 2 && box.height > 2;
  };
  const isButton = (el) => el.tagName === "BUTTON" || ["button", "submit", "reset"].includes(el.type);
  const controls = Array.from(document.querySelectorAll("input:not([type=hidden]), select, textarea, button"));
  const fields = controls.filter((el) => !isButton(el));
  const unlabelled = fields.filter((el) => {
    const labels = el.labels ? Array.from(el.labels) : [];
    return !labels.some((label) => label.textContent.trim() !== "" && drawn(label));
  }).length;
  const textless = controls.filter((el) => isButton(el) && (el.textContent || el.value || "").trim() === "").length;
  const words = (el) => {
    const labels = el.labels ? Array.from(el.labels).map((label) => label.textContent).join(" ") : "";
    return labels + " " + el.id + " " + (el.name || "") + " " + (el.getAttribute("aria-label") || "");
  };
  const percent = fields.find((el) => /tip|percent|%/i.test(words(el)) && !/bill/i.test(words(el)));
  const amount = fields.find((el) => el !== percent && /amount|bill|price/i.test(words(el)));
  const button = controls.find((el) => isButton(el) && /calculat|comput/i.test(el.textContent || el.value || ""));
  const set = (el, value) => {
    el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const bad = /NaN|undefined|Infinity/;
  // A page's own alert box is a message too; it is kept here instead of blocking the page.
  const alerts = [];
  window.alert = (text) => { alerts.push(String(text)); };
  let emptyChanged = false;
  let emptyRefused = false;
  let emptyBad = false;
  if (amount && button) {
    set(amount, "");
    const before = document.body.innerText;
    button.click();
    await wait(300);
    const after = document.body.innerText;
    emptyChanged = after !== before || alerts.length > 0;
    emptyRefused = amount.validity ? !amount.validity.valid && amount.validationMessage !== "" : false;
    // A result of nothing (a total of 0.00 that was not there before) is not a message either.
    const zero = /(^|[^\d.])0\.00(?!\d)/;
    emptyBad = bad.test(after) || (zero.test(after) && !zero.test(before));
  }
  let resultFound = false;
  let resultLive = false;
  if (amount && percent && button) {
    set(amount, "80");
    set(percent, "15");
    button.click();
    await wait(300);
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let holder;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (/(^|[^\d.])92\.00(?!\d)/.test(node.textContent)) { holder = node.parentElement; break; }
    }
    if (!holder) {
      const output = fields.find((el) => /(^|[^\d.])92\.00(?!\d)/.test(el.value || ""));
      holder = output;
    }
    resultFound = Boolean(holder);
    for (let node = holder; node && node.nodeType === 1; node = node.parentElement) {
      const live = (node.getAttribute("aria-live") || "").toLowerCase();
      const role = (node.getAttribute("role") || "").toLowerCase();
      if (live === "polite" || live === "assertive" || ["status", "alert", "log"].includes(role) || node.tagName === "OUTPUT") {
        resultLive = true;
        break;
      }
    }
  }
  let lowContrast = 0;
  const texts = Array.from(document.body.querySelectorAll("*")).filter((el) =>
    drawn(el) && (Array.from(el.childNodes).some((child) => child.nodeType === 3 && child.textContent.trim() !== "") ||
      ((el.tagName === "INPUT" || el.tagName === "TEXTAREA") && (el.value || el.placeholder || "") !== "")));
  for (const el of texts) {
    const style = getComputedStyle(el);
    const under = backgroundOf(el);
    const colour = blend(parse(style.color), under);
    const ratio = contrastRatio(colour, under);
    if (ratio + 1e-9 < neededRatio(parseFloat(style.fontSize), Number(style.fontWeight) || 400)) lowContrast++;
  }
  return {
    fields: fields.length,
    unlabelled,
    textless,
    lowContrast,
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    emptyChanged,
    emptyRefused,
    emptyBad,
    resultFound,
    resultLive,
  };
})()`;

interface Message {
  id?: number;
  method?: string;
  result?: Record<string, unknown>;
  error?: { message?: string };
  params?: Record<string, unknown>;
}

/** The longest wait for one call of the DevTools protocol, and for one whole page. */
const CALL_MS = 15_000;
const PAGE_MS = 90_000;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** One page: its facts, its errors, and its pictures when `shots` is given. */
async function checkPage(
  program: string,
  file: string,
  shots?: { narrow: string; wide: string },
): Promise<{ facts?: DesignFacts; errors: string[]; failure?: string }> {
  const profile = mkdtempSync(path.join(os.tmpdir(), "acc-design-"));
  const browser = spawn(
    program,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--disable-component-update",
      "--disable-background-networking",
      "--host-resolver-rules=MAP * ~NOTFOUND",
      "--hide-scrollbars",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  const errors: string[] = [];
  let socket: WebSocket | undefined;
  try {
    const portFile = path.join(profile, "DevToolsActivePort");
    const until = Date.now() + 20_000;
    while (!existsSync(portFile) && Date.now() < until) {
      await wait(100);
    }
    const port = Number(readFileSync(portFile, "utf8").split("\n")[0]);
    const pages = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as {
      type?: string;
      webSocketDebuggerUrl?: string;
    }[];
    const target = pages.find((page) => page.type === "page")?.webSocketDebuggerUrl;
    if (target === undefined) {
      return { errors, failure: "no page" };
    }
    const opened = new WebSocket(target);
    socket = opened;
    await new Promise<void>((resolve, reject) => {
      opened.addEventListener("open", () => resolve(), { once: true });
      opened.addEventListener("error", () => reject(new Error("no connection")), { once: true });
    });
    let next = 0;
    const waiting = new Map<number, (message: Message) => void>();
    const loaded: (() => void)[] = [];
    opened.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data)) as Message;
      if (message.id !== undefined) {
        waiting.get(message.id)?.(message);
        waiting.delete(message.id);
        return;
      }
      if (message.method === "Page.loadEventFired") {
        loaded.splice(0).forEach((resolve) => resolve());
      }
      // A box the page opens on its own (at its load, a confirm) is closed, never waited for.
      if (message.method === "Page.javascriptDialogOpening") {
        opened.send(
          JSON.stringify({
            id: 1_000_000 + next,
            method: "Page.handleJavaScriptDialog",
            params: { accept: true },
          }),
        );
      }
      const error = errorOf(message);
      if (error !== undefined) {
        errors.push(error.slice(0, 300));
      }
    });
    // Every call has its own limit: a page that blocks never blocks the whole sitting.
    const send = (method: string, params: Record<string, unknown> = {}): Promise<Message> => {
      next += 1;
      const id = next;
      return Promise.race([
        new Promise<Message>((resolve) => {
          waiting.set(id, resolve);
          opened.send(JSON.stringify({ id, method, params }));
        }),
        wait(CALL_MS).then((): Message => ({ error: { message: `${method} did not answer` } })),
      ]);
    };
    const size = (width: number, height: number): Promise<Message> =>
      send("Emulation.setDeviceMetricsOverride", {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: false,
      });
    const picture = async (to: string): Promise<void> => {
      const shot = await send("Page.captureScreenshot", {
        format: "png",
        captureBeyondViewport: true,
      });
      const data = shot.result?.["data"];
      if (typeof data === "string") {
        writeFileSync(to, Buffer.from(data, "base64"));
      }
    };
    await send("Runtime.enable");
    await send("Log.enable");
    await send("Page.enable");
    await size(360, 740);
    const load = new Promise<void>((resolve) => loaded.push(resolve));
    await send("Page.navigate", { url: pathToFileURL(file).href });
    await Promise.race([load, wait(10_000)]);
    await wait(500);
    const evaluated = await Promise.race([
      send("Runtime.evaluate", {
        expression: DESIGN_SCRIPT,
        awaitPromise: true,
        returnByValue: true,
      }),
      wait(10_000).then((): Message => ({ error: { message: "the script did not end" } })),
    ]);
    const result = evaluated.result as
      | {
          result?: { value?: unknown };
          exceptionDetails?: { exception?: { description?: string } };
        }
      | undefined;
    const failure = evaluated.error?.message ?? result?.exceptionDetails?.exception?.description;
    if (shots !== undefined) {
      await picture(shots.narrow);
      await size(1024, 768);
      await wait(300);
      await picture(shots.wide);
    }
    opened.send(JSON.stringify({ id: next + 1, method: "Browser.close", params: {} }));
    return failure === undefined
      ? { facts: result?.result?.value as DesignFacts, errors }
      : { errors, failure: failure.slice(0, 300) };
  } finally {
    socket?.close();
    browser.kill();
    await wait(500);
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

/** A kept page's name, `<model>.<arm>.run<n>`, read back. */
export function pageName(name: string): { model: string; arm: string; run: number } | undefined {
  const match = /^(.+)\.([a-z0-9+-]+)\.run(\d+)$/.exec(name);
  return match === null
    ? undefined
    : { model: match[1] ?? "", arm: match[2] ?? "", run: Number(match[3]) };
}

/** A stable order that does not follow the names (the blind look). */
export function shuffled<T>(items: readonly T[], key: (item: T) => string): T[] {
  const hash = (text: string): string => createHash("sha256").update(text).digest("hex");
  return [...items].sort((a, b) => hash(key(a)).localeCompare(hash(key(b))));
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      lines: { type: "string", multiple: true },
      shots: { type: "string" },
      blind: { type: "string" },
      key: { type: "string" },
    },
  });
  const folder = positionals[0];
  const program = browserProgram();
  if (folder === undefined || program === undefined) {
    throw new Error("Usage: design-check.js <pages folder> (needs Chrome, Edge or Chromium).");
  }
  if ((values.blind === undefined) !== (values.key === undefined)) {
    throw new Error("--blind and --key go together.");
  }
  const passed = new Map<string, boolean>();
  for (const file of values.lines ?? []) {
    for (const text of readFileSync(file, "utf8").split("\n")) {
      if (!text.trim().startsWith("{")) {
        continue;
      }
      const line = JSON.parse(text) as {
        model?: string;
        run?: number;
        task?: number;
        passed?: boolean;
        extensionSkills?: string;
      };
      if (line.task === 38 && typeof line.passed === "boolean") {
        const arm = (line.extensionSkills ?? "off").replace(/,/g, "+");
        passed.set(`${line.model}.${arm}.run${line.run}`, line.passed);
      }
    }
  }
  if (values.shots !== undefined) {
    mkdirSync(values.shots, { recursive: true });
  }
  const results: { name: string; arm: string; passed?: boolean; counts: boolean }[] = [];
  for (const name of readdirSync(folder).sort()) {
    const parts = pageName(name);
    const page = path.join(folder, name, "index.html");
    if (parts === undefined || !existsSync(page)) {
      continue;
    }
    const shots =
      values.shots === undefined
        ? undefined
        : {
            narrow: path.join(values.shots, `${name}.narrow.png`),
            wide: path.join(values.shots, `${name}.wide.png`),
          };
    const report: Awaited<ReturnType<typeof checkPage>> = await Promise.race([
      checkPage(program, page, shots).catch((error: unknown) => ({
        errors: [],
        failure: error instanceof Error ? error.message : String(error),
      })),
      wait(PAGE_MS).then(() => ({ errors: [], failure: "the page did not end" })),
    ]);
    const checks = report.facts === undefined ? undefined : designChecks(report.facts);
    const met = checks === undefined ? [] : DESIGN_CHECKS.filter((check) => checks[check]);
    const taskPassed = passed.get(name);
    const counts = taskPassed === true && met.length === DESIGN_CHECKS.length;
    results.push({
      name,
      arm: parts.arm,
      ...(taskPassed === undefined ? {} : { passed: taskPassed }),
      counts,
    });
    process.stdout.write(
      `${JSON.stringify({
        page: name,
        ...parts,
        ...(taskPassed === undefined ? {} : { taskPassed }),
        met,
        missed: DESIGN_CHECKS.filter((check) => !met.includes(check)),
        counts,
        errors: report.errors.length,
        ...(report.failure === undefined ? {} : { failure: report.failure }),
        ...(report.facts === undefined ? {} : { facts: report.facts }),
      })}\n`,
    );
  }
  if (values.blind !== undefined && values.key !== undefined && values.shots !== undefined) {
    const shots = values.shots;
    const usable = results.filter((each) => each.passed === true);
    const pick = (with_: boolean) =>
      shuffled(
        usable.filter((each) => (each.arm !== "off") === with_),
        (each) => `pick ${each.name}`,
      ).slice(0, 5);
    const chosen = shuffled([...pick(true), ...pick(false)], (each) => `order ${each.name}`);
    mkdirSync(values.blind, { recursive: true });
    const key: Record<string, string> = {};
    chosen.forEach((each, index) => {
      const label = `page-${String(index + 1).padStart(2, "0")}`;
      copyFileSync(
        path.join(shots, `${each.name}.wide.png`),
        path.join(values.blind ?? "", `${label}.wide.png`),
      );
      copyFileSync(
        path.join(shots, `${each.name}.narrow.png`),
        path.join(values.blind ?? "", `${label}.narrow.png`),
      );
      key[label] = each.name;
    });
    writeFileSync(values.key, `${JSON.stringify(key, null, 2)}\n`);
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
