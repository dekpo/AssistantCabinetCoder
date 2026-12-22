/**
 * Lot P7i (D-118): completion while typing, the grey text a developer accepts with Tab. Pure: the
 * text before and after the cursor cut to the window the server gives, when not to ask, the
 * cleaning of the answer, a small memory of the last answers, and the desk that sends one request
 * at a time (250 ms after the last key, given up at the next key, never again for a minute after
 * three failures) and writes at most one log line a minute. The request itself is
 * `client.postCompletion`; the editor's side is the thin provider of `extension`.
 * Nothing of the code typed, sent or answered ever reaches a log line: counts and durations only.
 */
import { CabinetError, codeOf, type MachineCode, type OverflowNumbers } from "./codes";

/**
 * The characters the server's guard counts as one token (contract section 3,
 * `IDE_OVERFLOW_CHARS_PER_TOKEN`, default 2): a text longer than the window at this ratio is
 * refused, so the cut stays below it.
 */
export const GUARD_CHARS_PER_TOKEN = 2;
/** The share of the window the cut uses, below the guard's ceiling. */
export const WINDOW_SHARE = 0.94;
/** The window of the model of completion when its card gives none (`coder-complete`'s). */
export const DEFAULT_COMPLETION_WINDOW = 4096;
/** The most characters sent around the cursor, whatever the window: an answer must stay quick. */
export const MAX_CONTEXT_CHARS = 16_000;
/** The share of the characters taken after the cursor (the server's advice: 2 000 and 400 tokens). */
export const SUFFIX_SHARE = 1 / 6;
/** The tokens asked for (the contract's default; at most 64). */
export const COMPLETION_MAX_TOKENS = 32;
/** The wait after the last key before a request (an explicit ask does not wait). */
export const COMPLETION_WAIT_MS = 250;
/** Failures in a row after which nothing is asked for `FAILURE_PAUSE_MS`. */
export const MAX_FAILURES = 3;
export const FAILURE_PAUSE_MS = 60_000;
/** At most one log line in this time. */
export const COMPLETION_LOG_EVERY_MS = 60_000;
/** A file longer than this is not completed (a dump, not code someone types). */
export const MAX_COMPLETION_FILE_CHARS = 5_000_000;
/** A line longer than this at the cursor is not completed (a minified file). */
export const MAX_COMPLETION_LINE_CHARS = 1_000;
/** The most lines an answer keeps. */
export const MAX_COMPLETION_LINES = 6;
/** The answers kept in the memory, and what of each place is kept to know it again. */
export const MEMORY_ENTRIES = 20;
export const MEMORY_BEFORE_CHARS = 200;
export const MEMORY_AFTER_CHARS = 100;
/** The smallest share of the cut a refusal for size may bring it down to. */
export const MIN_SCALE = 0.25;

/** The characters before and after the cursor a request may carry. */
export interface ContextBudget {
  before: number;
  after: number;
}

/**
 * The budget for a model's window (`context_window` of its card), scaled down after a refusal for
 * size (`scale`, from `MIN_SCALE` to 1).
 */
export function contextBudget(window: number | undefined, scale = 1): ContextBudget {
  const tokens = window !== undefined && window > 0 ? window : DEFAULT_COMPLETION_WINDOW;
  const bounded = Math.min(1, Math.max(MIN_SCALE, scale));
  const total = Math.floor(
    Math.min(tokens * GUARD_CHARS_PER_TOKEN * WINDOW_SHARE, MAX_CONTEXT_CHARS) * bounded,
  );
  const after = Math.floor(total * SUFFIX_SHARE);
  return { before: total - after, after };
}

/**
 * The scale after a refusal for size, from the numbers the refusal gave (every shape the contract
 * lists, lesson 53): the guard's estimate against the window, the characters against the ceiling,
 * or the window alone (then half). Never above the scale given, never below `MIN_SCALE`.
 */
export function scaleAfterOverflow(scale: number, overflow: OverflowNumbers | undefined): number {
  let factor = 0.5;
  if (overflow?.kind === "tokens") {
    factor = (overflow.contextWindow / overflow.estimatedTokens) * WINDOW_SHARE;
  } else if (overflow?.kind === "chars") {
    factor = (overflow.limit / overflow.chars) * WINDOW_SHARE;
  }
  return Math.max(MIN_SCALE, Math.min(scale, scale * Math.min(factor, WINDOW_SHARE)));
}

/** The text the request carries: before the cursor (`prompt`) and after it (`suffix`). */
export interface CutContext {
  prompt: string;
  suffix: string;
}

/**
 * The text before the cursor cut to its budget from its end, starting at a whole line when the cut
 * falls inside one; the text after it cut to its budget from its start, ending at a whole line.
 */
export function cutContext(before: string, after: string, budget: ContextBudget): CutContext {
  let prompt = before;
  if (prompt.length > budget.before) {
    prompt = prompt.slice(prompt.length - budget.before);
    const newline = prompt.indexOf("\n");
    if (newline >= 0 && newline < prompt.length - 1) {
      prompt = prompt.slice(newline + 1);
    }
  }
  let suffix = after;
  if (suffix.length > budget.after) {
    suffix = suffix.slice(0, budget.after);
    const newline = suffix.lastIndexOf("\n");
    if (newline > 0) {
      suffix = suffix.slice(0, newline + 1);
    }
  }
  return { prompt, suffix };
}

/** What the editor knows of the place at the moment of a request. */
export interface PlaceFacts {
  /** The user asked (the editor's Trigger Inline Suggestion), not the typing. */
  explicit: boolean;
  /** One empty selection: a selection, or several cursors, asks nothing. */
  selectionEmpty: boolean;
  /** The editor's suggestion list is open. */
  suggestOpen: boolean;
  /** The text of the cursor's line before it and after it. */
  lineBefore: string;
  lineAfter: string;
  /** The last change of the document: characters typed, or a deletion. */
  lastEdit: "insert" | "delete" | undefined;
  /** The document's length in characters. */
  documentChars: number;
}

/** Why no request is sent at a place. */
export const SKIP_REASONS = [
  "selection",
  "suggest_open",
  "file_too_large",
  "line_too_long",
  "inside_word",
  "text_after",
  "after_deletion",
] as const;
export type SkipReason = (typeof SKIP_REASONS)[number];

const WORD_CHARACTER = /^[\p{L}\p{N}_$]/u;
/** What may stand after the cursor on its line for a completion to fit before it. */
const CLOSERS_ONLY = /^[\s)\]}>"'`;,:.]*$/;

/**
 * Why not to ask at this place, or `undefined` to ask. The typing never asks inside a word, before
 * other text of the line than closing marks, or after a deletion; an explicit ask passes those
 * three. Nobody asks with a selection, over the editor's open suggestion list, in a file too large,
 * or on a line too long.
 */
export function whyNotAsk(facts: PlaceFacts): SkipReason | undefined {
  if (!facts.selectionEmpty) {
    return "selection";
  }
  if (facts.suggestOpen) {
    return "suggest_open";
  }
  if (facts.documentChars > MAX_COMPLETION_FILE_CHARS) {
    return "file_too_large";
  }
  if (facts.lineBefore.length + facts.lineAfter.length > MAX_COMPLETION_LINE_CHARS) {
    return "line_too_long";
  }
  if (facts.explicit) {
    return undefined;
  }
  if (WORD_CHARACTER.test(facts.lineAfter)) {
    return "inside_word";
  }
  if (!CLOSERS_ONLY.test(facts.lineAfter)) {
    return "text_after";
  }
  if (facts.lastEdit === "delete") {
    return "after_deletion";
  }
  return undefined;
}

/** A line that opens a block: what follows it is several lines. */
const OPENS_BLOCK = /(?:[:{([]|=>|\bthen|\bdo)\s*$/;

function indentOf(line: string): number {
  return line.length - line.trimStart().length;
}

/**
 * Whether the answer may run on several lines: at an empty line (or only its indentation), and at
 * the end of a line that opens a block, when the block's body is not written yet: the file's next
 * line (`nextLine`, absent at the file's end) is empty, or less indented than the cursor (the
 * block ends there), or, after a line that opens a block, not more indented than that line.
 * Elsewhere, and in the middle of written code, it ends with its line.
 */
export function isMultiLine(lineBefore: string, lineAfter: string, nextLine?: string): boolean {
  if (lineAfter.trim() !== "" && !CLOSERS_ONLY.test(lineAfter)) {
    return false;
  }
  const blank = lineBefore.trim() === "";
  if (!blank && !OPENS_BLOCK.test(lineBefore)) {
    return false;
  }
  if (nextLine === undefined || nextLine.trim() === "") {
    return true;
  }
  const next = indentOf(nextLine);
  return blank ? next < lineBefore.length : next <= indentOf(lineBefore);
}

/** The stop words of a request: an empty line ends a block; a line break ends a single line. */
export function stopsFor(multiLine: boolean): string[] {
  return multiLine ? ["\n\n"] : ["\n"];
}

/** What the cleaning needs of the place. */
export interface CleanPlace {
  /** The text of the cursor's line before it; absent, its indentation is not looked at. */
  lineBefore?: string;
  lineAfter: string;
  /** The text after the cursor that was sent. */
  suffix: string;
  multiLine: boolean;
}

const FENCE = "```";

/**
 * The answer as it is shown, or an empty string when it adds nothing: a Markdown fence and what
 * follows it taken out (a fence at the start is a line of its own, dropped); the indentation the
 * line already has, written again at the answer's start, taken out; one line kept, or at most
 * `MAX_COMPLETION_LINES` for a block; the closing marks the line already has after the cursor
 * taken off the end; nothing when it repeats what follows the cursor; the lines from the one that
 * repeats the next line of the file, or begins it, taken out; trailing spaces taken out.
 */
export function cleanAnswer(text: string, place: CleanPlace): string {
  let answer = text.replace(/\r/g, "");
  if (answer.startsWith(FENCE)) {
    const newline = answer.indexOf("\n");
    answer = newline < 0 ? "" : answer.slice(newline + 1);
  }
  const fence = answer.indexOf(FENCE);
  if (fence >= 0) {
    answer = answer.slice(0, fence);
  }
  const indent = place.lineBefore ?? "";
  if (indent !== "" && indent.trim() === "" && answer.startsWith(indent)) {
    answer = answer.slice(indent.length);
  }
  let lines = answer.split("\n");
  lines = lines.slice(0, place.multiLine ? MAX_COMPLETION_LINES : 1);
  const following = place.suffix.split("\n");
  const nextLine = following.slice(1).find((line) => line.trim() !== "");
  if (nextLine !== undefined) {
    const next = nextLine.trim();
    const repeat = lines.findIndex(
      (line, index) => index > 0 && line.trim() !== "" && next.startsWith(line.trim()),
    );
    if (repeat > 0) {
      lines = lines.slice(0, repeat);
    }
  }
  answer = lines.join("\n").replace(/\s+$/, "");
  if (answer.trim() === "") {
    return "";
  }
  const rest = following.slice(1).join("\n").trimStart();
  if (rest !== "" && rest.startsWith(answer.trim())) {
    return "";
  }
  const closers = place.lineAfter.trim();
  if (closers !== "" && CLOSERS_ONLY.test(place.lineAfter)) {
    for (let size = closers.length; size > 0; size -= 1) {
      if (answer.endsWith(closers.slice(0, size))) {
        answer = answer.slice(0, answer.length - size).replace(/\s+$/, "");
        break;
      }
    }
  }
  return answer.trim() === "" ? "" : answer;
}

interface Remembered {
  before: string;
  after: string;
  text: string;
}

/**
 * The last answers, each with the end of the text before its place and the start of the text after
 * it. Typing what the grey text shows, or coming back to the same place, finds the rest without a
 * request. Kept in memory only, never written.
 */
export class CompletionMemory {
  private entries: Remembered[] = [];

  remember(prompt: string, suffix: string, text: string): void {
    if (text === "") {
      return;
    }
    const entry = {
      before: prompt.slice(-MEMORY_BEFORE_CHARS),
      after: suffix.slice(0, MEMORY_AFTER_CHARS),
      text,
    };
    this.entries = [
      entry,
      ...this.entries.filter((old) => old.before !== entry.before || old.after !== entry.after),
    ].slice(0, MEMORY_ENTRIES);
  }

  /** The rest of a remembered answer at this place, or `undefined`. */
  recall(prompt: string, suffix: string): string | undefined {
    const after = suffix.slice(0, MEMORY_AFTER_CHARS);
    for (const entry of this.entries) {
      if (entry.after !== after) {
        continue;
      }
      for (let typed = 0; typed < entry.text.length; typed += 1) {
        const seen = entry.text.slice(0, typed);
        if (prompt.endsWith(entry.before + seen)) {
          return entry.text.slice(typed);
        }
      }
    }
    return undefined;
  }

  clear(): void {
    this.entries = [];
  }
}

/** The body of `POST /ide/v1/completions` (contract section 9). */
export interface CompletionBody {
  prompt: string;
  suffix: string;
  language?: string;
  model?: string;
  max_tokens: number;
  stop: string[];
  temperature: number;
}

/** What the desk is asked for at one place. */
export interface CompletionAsk {
  before: string;
  after: string;
  lineBefore: string;
  lineAfter: string;
  language: string | undefined;
  explicit: boolean;
}

/** The log line of a minute: counts and durations, never a text, a name or a language. */
export interface CompletionLogRecord {
  /** Requests sent, answers shown, answers found in the memory. */
  asked: number;
  shown: number;
  cached: number;
  /** Requests given up at the next key, refused because the server was busy, failed. */
  cancelled: number;
  busy: number;
  failed: number;
  /** 1 when three failures paused the asking in this minute. */
  paused: number;
  /** The median and the slowest tenth of the answered requests, in milliseconds. */
  medianMs: number | undefined;
  slowMs: number | undefined;
  /** The code of the last failure. */
  code: MachineCode | undefined;
}

export interface CompletionDeskDeps {
  /** Sends one request; rejects with a `CabinetError`. */
  request(body: CompletionBody, signal: AbortSignal): Promise<string>;
  /** Waits; rejects or resolves early when the signal aborts. */
  wait(ms: number, signal: AbortSignal): Promise<void>;
  now(): number;
  log(record: CompletionLogRecord): void;
}

/** The facts of the server's model of completion. */
export interface CompletionModel {
  /** The card's alias; absent: the server's first model of completion. */
  id: string | undefined;
  window: number | undefined;
}

const BUSY_CODES: readonly MachineCode[] = ["user_busy", "server_busy", "rate_limited"];

/** The value at a share of sorted numbers (the median at 0.5, the slowest tenth at 0.9). */
export function share(sorted: readonly number[], at: number): number | undefined {
  if (sorted.length === 0) {
    return undefined;
  }
  return sorted[Math.min(sorted.length - 1, Math.floor(at * sorted.length))];
}

/**
 * One request at a time: a new ask gives up the one before it (its connection is closed, so the
 * server's place and engine are free at once); the typing waits `COMPLETION_WAIT_MS` first; a
 * busy server shows nothing and is never asked again for the same text; three failures in a row
 * stop the asking for `FAILURE_PAUSE_MS`; a refusal for size cuts the next requests shorter.
 */
export class CompletionDesk {
  private model: CompletionModel = { id: undefined, window: undefined };
  private scale = 1;
  private current: AbortController | undefined;
  private failures = 0;
  private pausedUntil = 0;
  private readonly memory = new CompletionMemory();
  private minuteStart: number | undefined;
  private counts = emptyCounts();
  private durations: number[] = [];

  constructor(private readonly deps: CompletionDeskDeps) {}

  /** A new model list: the model of completion, and a fresh start. */
  setModel(model: CompletionModel): void {
    if (model.id !== this.model.id || model.window !== this.model.window) {
      this.memory.clear();
      this.scale = 1;
    }
    this.model = model;
    this.failures = 0;
    this.pausedUntil = 0;
  }

  /** The budget of the next request. */
  budget(): ContextBudget {
    return contextBudget(this.model.window, this.scale);
  }

  /** Gives up the request in flight, if any. */
  cancel(): void {
    this.current?.abort();
    this.current = undefined;
  }

  /** The text to show at this place, or `undefined`. Never throws. */
  async complete(ask: CompletionAsk, signal?: AbortSignal): Promise<string | undefined> {
    this.cancel();
    const now = this.deps.now();
    if (now < this.pausedUntil) {
      return undefined;
    }
    const cut = cutContext(ask.before, ask.after, this.budget());
    const remembered = this.memory.recall(cut.prompt, cut.suffix);
    if (remembered !== undefined) {
      this.count(now, "cached");
      return remembered;
    }
    const controller = new AbortController();
    this.current = controller;
    const onAbort = (): void => controller.abort();
    if (signal?.aborted === true) {
      controller.abort();
    }
    signal?.addEventListener("abort", onAbort, { once: true });
    try {
      if (!ask.explicit) {
        try {
          await this.deps.wait(COMPLETION_WAIT_MS, controller.signal);
        } catch {
          return undefined;
        }
      }
      if (controller.signal.aborted) {
        return undefined;
      }
      const multiLine = isMultiLine(ask.lineBefore, ask.lineAfter, ask.after.split("\n")[1]);
      const body: CompletionBody = {
        prompt: cut.prompt,
        suffix: cut.suffix,
        ...(ask.language === undefined ? {} : { language: ask.language }),
        ...(this.model.id === undefined ? {} : { model: this.model.id }),
        max_tokens: COMPLETION_MAX_TOKENS,
        stop: stopsFor(multiLine),
        temperature: 0,
      };
      const started = this.deps.now();
      this.count(started, "asked");
      let text: string;
      try {
        text = await this.deps.request(body, controller.signal);
      } catch (error) {
        this.failed(error, controller.signal.aborted);
        return undefined;
      }
      this.failures = 0;
      this.durations.push(this.deps.now() - started);
      const shown = cleanAnswer(text, {
        lineBefore: ask.lineBefore,
        lineAfter: ask.lineAfter,
        suffix: cut.suffix,
        multiLine,
      });
      if (controller.signal.aborted || shown === "") {
        return undefined;
      }
      this.memory.remember(cut.prompt, cut.suffix, shown);
      this.count(this.deps.now(), "shown");
      return shown;
    } finally {
      signal?.removeEventListener("abort", onAbort);
      if (this.current === controller) {
        this.current = undefined;
      }
    }
  }

  /** Writes the line of the minute now when something was counted (the window closes). */
  flush(): void {
    if (this.minuteStart !== undefined) {
      this.write();
    }
  }

  private failed(error: unknown, aborted: boolean): void {
    const code = codeOf(error);
    const now = this.deps.now();
    if (aborted || code === "cancelled") {
      this.count(now, "cancelled");
      return;
    }
    if (BUSY_CODES.includes(code)) {
      this.count(now, "busy");
      return;
    }
    if (code === "context_too_large" && error instanceof CabinetError) {
      this.scale = scaleAfterOverflow(this.scale, error.overflow);
    }
    this.counts.code = code;
    this.count(now, "failed");
    // Lot P4b (finding F14 of `docs/SECURITY.md`): without a valid licence the server refuses every
    // request until its administrator acts, so completion asks nothing more until the window
    // reloads.
    if (code === "licence_required") {
      this.failures = 0;
      this.pausedUntil = Number.POSITIVE_INFINITY;
      this.memory.clear();
      this.count(now, "paused");
      return;
    }
    this.failures += 1;
    if (this.failures >= MAX_FAILURES) {
      this.failures = 0;
      this.pausedUntil = now + FAILURE_PAUSE_MS;
      this.memory.clear();
      this.count(now, "paused");
    }
  }

  private count(now: number, what: CountName): void {
    if (this.minuteStart !== undefined && now - this.minuteStart >= COMPLETION_LOG_EVERY_MS) {
      this.write();
    }
    this.minuteStart ??= now;
    this.counts[what] += 1;
  }

  private write(): void {
    const sorted = [...this.durations].sort((a, b) => a - b);
    this.deps.log({
      asked: this.counts.asked,
      shown: this.counts.shown,
      cached: this.counts.cached,
      cancelled: this.counts.cancelled,
      busy: this.counts.busy,
      failed: this.counts.failed,
      paused: this.counts.paused,
      medianMs: share(sorted, 0.5),
      slowMs: share(sorted, 0.9),
      code: this.counts.code,
    });
    this.minuteStart = undefined;
    this.counts = emptyCounts();
    this.durations = [];
  }
}

type CountName = "asked" | "shown" | "cached" | "cancelled" | "busy" | "failed" | "paused";

function emptyCounts(): Record<CountName, number> & { code: MachineCode | undefined } {
  return {
    asked: 0,
    shown: 0,
    cached: 0,
    cancelled: 0,
    busy: 0,
    failed: 0,
    paused: 0,
    code: undefined,
  };
}

/**
 * Names of files that hold secrets more often than code (`.env` and its like): never completed,
 * whatever the settings say.
 */
export const SECRET_NAMES: readonly string[] = [
  ".env",
  ".envrc",
  ".npmrc",
  ".pypirc",
  ".netrc",
  ".git-credentials",
  "credentials",
  "credentials.json",
  "id_rsa",
  "id_dsa",
  "id_ecdsa",
  "id_ed25519",
];
const SECRET_EXTENSIONS: readonly string[] = [".pem", ".key", ".p12", ".pfx", ".keystore"];

/** Whether a file name is one of `SECRET_NAMES`, a `.env.*`, or a key's extension. */
export function isSecretName(name: string): boolean {
  const lower = name.toLowerCase();
  return (
    SECRET_NAMES.includes(lower) ||
    lower.startsWith(".env.") ||
    SECRET_EXTENSIONS.some((extension) => lower.endsWith(extension))
  );
}

/** Lot P4b (finding F5 of `docs/SECURITY.md`): folders whose files hold keys or tokens. */
const SECRET_FOLDERS: readonly string[] = [".ssh", ".aws", ".kube", ".gnupg", ".azure", ".docker"];

/**
 * Lot P4b (F5): whether a file's path says it holds secrets: a name of `isSecretName`, a file in a
 * folder of keys (`.ssh/config`, `.aws/config`, `.kube/config`), a `*.tfvars`, or a `secrets.*`.
 */
export function isSecretPath(filePath: string): boolean {
  const parts = filePath
    .toLowerCase()
    .split(/[\\/]/)
    .filter((part) => part !== "");
  const name = parts[parts.length - 1] ?? "";
  return (
    isSecretName(name) ||
    parts.slice(0, -1).some((part) => SECRET_FOLDERS.includes(part)) ||
    name.endsWith(".tfvars") ||
    name.endsWith(".tfvars.json") ||
    /^secrets?\./.test(name)
  );
}

/**
 * Lot P4b (F5): where completion may ask. `rules`: a file inside a workspace folder, still checked
 * against `.gitignore` and the editor's excludes; `on`: a new untitled buffer, whose text the user
 * is typing; `off`: a file outside every workspace folder, a secret's path, or another scheme (the
 * editor's own settings, a diff, an output).
 */
export function completionPlace(
  scheme: string,
  filePath: string,
  inFolder: boolean,
): "off" | "rules" | "on" {
  if (scheme === "untitled") {
    return "on";
  }
  if (scheme !== "file" || !inFolder || isSecretPath(filePath)) {
    return "off";
  }
  return "rules";
}

/**
 * Whether a language is completed: every language when the user named none, else the named ones
 * (the editor's identifiers, compared without case).
 */
export function isLanguageOn(language: string, chosen: readonly string[]): boolean {
  const named = chosen.map((entry) => entry.trim().toLowerCase()).filter((entry) => entry !== "");
  return named.length === 0 || named.includes(language.toLowerCase());
}
