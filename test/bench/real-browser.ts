/**
 * Lot P8c (D-095): a page opened in a headless browser of this computer (Chrome, Edge or
 * Chromium), for the bench's task 38. Driven through the DevTools protocol over Node's own
 * WebSocket: the page is loaded from its file, every error it raises is collected (an exception, a
 * console error, a resource that failed to load), then a script is evaluated in it. The browser
 * resolves no host name (nothing is downloaded), uses a profile in the task's temporary folder, and
 * is closed after each page.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import { removeProject } from "./real-tasks";

export interface PageReport {
  /** Every error the page raised, in order. */
  errors: string[];
  /** What the script returned, or `undefined` when it threw. */
  result: unknown;
  /** The script's own failure, when it threw (a page that navigated away, for example). */
  scriptError?: string;
}

const START_MS = 20_000;
const LOAD_MS = 10_000;
const SETTLE_MS = 500;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** The DevTools port the browser wrote in its profile once it listens. */
async function devToolsPort(profile: string): Promise<number> {
  const file = path.join(profile, "DevToolsActivePort");
  const until = Date.now() + START_MS;
  while (Date.now() < until) {
    if (existsSync(file)) {
      const port = Number(readFileSync(file, "utf8").split("\n")[0]);
      if (port > 0) {
        return port;
      }
    }
    await wait(100);
  }
  throw new Error("The browser did not start.");
}

interface Message {
  id?: number;
  method?: string;
  params?: Record<string, unknown>;
  result?: Record<string, unknown>;
  error?: { message?: string };
}

/** The text of a protocol event that tells an error, or `undefined`. */
export function errorOf(message: Message): string | undefined {
  const params = message.params ?? {};
  if (message.method === "Runtime.exceptionThrown") {
    const details = params["exceptionDetails"] as
      { text?: string; exception?: { description?: string } } | undefined;
    return details?.exception?.description ?? details?.text ?? "exception";
  }
  if (message.method === "Runtime.consoleAPICalled" && params["type"] === "error") {
    const args = (params["args"] as { value?: unknown; description?: string }[] | undefined) ?? [];
    return `console.error: ${args.map((arg) => String(arg.value ?? arg.description ?? "")).join(" ")}`;
  }
  if (message.method === "Log.entryAdded") {
    const entry = params["entry"] as { level?: string; text?: string; url?: string } | undefined;
    if (entry?.level === "error") {
      return `${entry.text ?? "error"}${entry.url === undefined ? "" : ` (${path.basename(entry.url)})`}`;
    }
  }
  return undefined;
}

/**
 * Lot L02 (D-146, D-144 point 8): removes the browser's profile as `removeProject` removes a
 * project (lesson 118): `EPERM`, `EBUSY` and `ENOTEMPTY` are tried again, then tolerated, and the
 * profile is left in the task's temporary folder, which the project's own removal takes away. A
 * removal that throws here would throw away the page's finished report (lesson 199). `false` when
 * the profile is still held.
 */
export function removeProfile(profile: string, remove: typeof rmSync = rmSync): boolean {
  return removeProject(profile, remove);
}

/**
 * Opens `file` in the browser `program` and evaluates `script` (an expression; a promise is
 * awaited, the value returned as JSON). `profile` is a new folder for the browser's own files.
 */
export async function openPage(
  program: string,
  profile: string,
  file: string,
  script: string,
  /** Lot P8j: the page behaves as the focused window (`:focus-visible` matches, as in an editor). */
  focused = false,
  /** Lot M0: the page's size in CSS pixels (task 53 opens it 360 pixels wide); the browser's own when absent. */
  viewport?: { width: number; height: number },
): Promise<PageReport> {
  mkdirSync(profile, { recursive: true });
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
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  const errors: string[] = [];
  let socket: WebSocket | undefined;
  try {
    const port = await devToolsPort(profile);
    const pages = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as {
      type?: string;
      webSocketDebuggerUrl?: string;
    }[];
    const target = pages.find((page) => page.type === "page")?.webSocketDebuggerUrl;
    if (target === undefined) {
      throw new Error("The browser has no page.");
    }
    const opened = new WebSocket(target);
    socket = opened;
    await new Promise<void>((resolve, reject) => {
      opened.addEventListener("open", () => resolve(), { once: true });
      opened.addEventListener("error", () => reject(new Error("No DevTools connection.")), {
        once: true,
      });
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
      const error = errorOf(message);
      if (error !== undefined) {
        errors.push(error.slice(0, 300));
      }
    });
    const send = (method: string, params: Record<string, unknown> = {}): Promise<Message> => {
      next += 1;
      const id = next;
      return new Promise((resolve) => {
        waiting.set(id, resolve);
        opened.send(JSON.stringify({ id, method, params }));
      });
    };
    await send("Runtime.enable");
    await send("Log.enable");
    await send("Page.enable");
    if (focused) {
      await send("Emulation.setFocusEmulationEnabled", { enabled: true });
    }
    if (viewport !== undefined) {
      await send("Emulation.setDeviceMetricsOverride", {
        width: viewport.width,
        height: viewport.height,
        deviceScaleFactor: 1,
        mobile: false,
      });
    }
    const load = new Promise<void>((resolve) => loaded.push(resolve));
    await send("Page.navigate", { url: pathToFileURL(file).href });
    await Promise.race([load, wait(LOAD_MS)]);
    await wait(SETTLE_MS);
    const evaluated = await Promise.race([
      send("Runtime.evaluate", { expression: script, awaitPromise: true, returnByValue: true }),
      wait(LOAD_MS).then((): Message => ({ error: { message: "The script did not end." } })),
    ]);
    const result = evaluated.result as
      | {
          result?: { value?: unknown };
          exceptionDetails?: { exception?: { description?: string } };
        }
      | undefined;
    const failure =
      evaluated.error?.message ?? result?.exceptionDetails?.exception?.description ?? undefined;
    // Not awaited: the browser closes its socket instead of answering.
    opened.send(JSON.stringify({ id: next + 1, method: "Browser.close", params: {} }));
    return failure === undefined
      ? { errors, result: result?.result?.value }
      : { errors, result: undefined, scriptError: failure.slice(0, 300) };
  } finally {
    socket?.close();
    browser.kill();
    await wait(500);
    // The browser may hold its profile's files for a moment after it closed (Windows' `EPERM`).
    removeProfile(profile);
  }
}
