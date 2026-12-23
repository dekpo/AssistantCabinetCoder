/**
 * The editor's context in the composer (Lot P2g): the file open in the editor and the lines
 * selected in it reach the model with each message, as the reference coding assistant's extension
 * sends them: the open file as one sentence that names its path (never its content), the selection
 * as its text under a header that names the file and the lines. A pill above the input shows what
 * will go; its X (or Backspace in an empty input) leaves it out of the next message.
 *
 * Pure: the adapter (`extension`) gives the facts of the active editor; nothing here touches the
 * editor or the disk. Every text here is read by the model and is neutral about who the user is (a
 * guard test reads this file). A path, a name or a selected text never reaches the log.
 */
import { compileGlob } from "./globs";
import type { MentionRecord } from "./conversation";
import type { SafePattern } from "./patterns";

/** What the active text editor shows, as the adapter reads it. Lines are 1-based. */
export interface EditorFacts {
  /** The file's absolute path when the document is a file on disk; absent for a new document. */
  absolute?: string;
  /** The document's name as the editor gives it (a new document: its title, `Untitled-1`). */
  name: string;
  /** A new document that was never saved. */
  untitled: boolean;
  languageId: string;
  lineCount: number;
  cursorLine: number;
  /** The editor holds changes that are not saved. */
  dirty: boolean;
  /** The selection, when it is not empty; `text` only when the adapter was asked for it. */
  selection?: { fromLine: number; toLine: number; text?: string };
}

/** The two settings of the reference: both on by default. */
export interface ContextSettings {
  attachOpenFile: boolean;
  attachSelection: boolean;
}

export const DEFAULT_CONTEXT_SETTINGS: ContextSettings = {
  attachOpenFile: true,
  attachSelection: true,
};

/** What the pill shows and what will go: the open file, or a selection in it. */
export interface EditorChoice {
  kind: "file" | "selection";
  /** The key that names this file (and these lines): the X leaves out what has this key. */
  key: string;
  /** The file's own name, for the pill. */
  name: string;
  from?: number;
  to?: number;
}

function fileKey(facts: EditorFacts): string {
  return `file:${facts.absolute ?? facts.name}`;
}

function selectionKey(facts: EditorFacts, from: number, to: number): string {
  return `selection:${facts.absolute ?? facts.name}:${from}-${to}`;
}

/** The file's own name: the last part of its path, or the editor's name for a new document. */
export function baseName(facts: EditorFacts): string {
  const source = facts.absolute ?? facts.name;
  const parts = source.split(/[\\/]/);
  return parts[parts.length - 1] || source;
}

/**
 * What goes with the next message (the reference's rules): the selection when there is one and
 * `attachSelection` is on, else the open file when `attachOpenFile` is on. A choice whose key is
 * `detached` (the user's X) is left out: the X on a selection leaves the open file, the X on the
 * open file leaves nothing until another selection or another file. A new document that was never
 * saved has no path to name: only its selection can go.
 */
export function contextFor(
  facts: EditorFacts | undefined,
  settings: ContextSettings,
  detached: string | undefined,
): EditorChoice | undefined {
  if (facts === undefined) {
    return undefined;
  }
  const name = baseName(facts);
  const selection = facts.selection;
  if (settings.attachSelection && selection !== undefined) {
    const key = selectionKey(facts, selection.fromLine, selection.toLine);
    if (detached !== key && detached !== fileKey(facts)) {
      return { kind: "selection", key, name, from: selection.fromLine, to: selection.toLine };
    }
  }
  if (settings.attachOpenFile && !facts.untitled && facts.absolute !== undefined) {
    const key = fileKey(facts);
    if (detached !== key) {
      return { kind: "file", key, name };
    }
  }
  return undefined;
}

/** Whether a detached key still names the file the facts show (a key of another file is dropped). */
export function sameFile(detached: string, facts: EditorFacts | undefined): boolean {
  if (facts === undefined) {
    return false;
  }
  const id = facts.absolute ?? facts.name;
  return detached === `file:${id}` || detached.startsWith(`selection:${id}:`);
}

/**
 * The share of the window a selection may take: an eighth, in the guard's characters (8 192 for a
 * window of 32 768 tokens). The reference sends a selection whole; a small window cannot, so a
 * larger one is cut at a whole line with a note (a deviation forced by the window).
 */
export const SELECTION_SHARE = 8;
/** The fewest characters a selection is given, whatever the window. */
export const MIN_SELECTION_CHARS = 1000;
/** The most characters a selection is given in a large window (the reference's 256 KB a file). */
export const MAX_SELECTION_CHARS = 256 * 1024;
/** The most lines of a selection the adapter reads from the editor (a bound on its work). */
export const MAX_SELECTION_LINES = 20_000;

/** A place in a document as the editor gives it: 0-based line and character. */
export interface EditorPosition {
  line: number;
  character: number;
}

/**
 * The 1-based lines of a selection (the reference's rule): a selection that ends at the very start
 * of a later line (a whole-line selection) ends on the line before.
 */
export function selectionLines(
  start: EditorPosition,
  end: EditorPosition,
): { fromLine: number; toLine: number } {
  const last = end.character === 0 && end.line > start.line ? end.line - 1 : end.line;
  return { fromLine: start.line + 1, toLine: last + 1 };
}

/** Where the adapter stops reading a selection's text: at most `MAX_SELECTION_LINES` lines. */
export function readEnd(start: EditorPosition, end: EditorPosition): EditorPosition {
  return end.line - start.line > MAX_SELECTION_LINES
    ? { line: start.line + MAX_SELECTION_LINES, character: 0 }
    : end;
}

export function selectionLimitChars(windowTokens: number, guardCharsPerToken: number): number {
  return Math.max(
    MIN_SELECTION_CHARS,
    Math.min(
      MAX_SELECTION_CHARS,
      Math.floor((windowTokens * guardCharsPerToken) / SELECTION_SHARE),
    ),
  );
}

/** Where the file stands: its path as the model reads it, and whether it lies in the project. */
export interface ContextPlace {
  /** Relative to its workspace folder when inside one, else the path as the editor gives it. */
  display: string;
  inside: boolean;
  /** `.gitignore`, `files.exclude` or `search.exclude` leave it out: its path only, never its text. */
  pathOnly: boolean;
}

/** The model's texts, in our own words (the reference's meaning). */
export const CONTEXT_TEXTS = {
  openFile: (display: string): string =>
    `The user has the file ${display} open in the editor. This may or may not be related to the current task.`,
  selection: (display: string, from: number, to: number): string =>
    from === to
      ? `The user selected line ${from} of ${display} in the editor:`
      : `The user selected lines ${from} to ${to} of ${display} in the editor:`,
  pathOnly: (display: string, from: number, to: number): string =>
    `${from === to ? `The user selected line ${from}` : `The user selected lines ${from} to ${to}`} of ${display} in the editor. Its text is not included: the project's settings leave this file out.`,
  cut: (last: number, to: number, readable: boolean): string =>
    `[Only lines up to ${last} of the selection are included, to fit the window; it goes on to line ${to}.${readable ? " Read the rest with read_file." : ""}]`,
};

/** The selected text cut at a whole line within `limit` characters, and the last line kept. */
export function cutSelection(
  text: string,
  from: number,
  limit: number,
): { text: string; last: number; cut: boolean } {
  if (text.length <= limit) {
    return { text, last: from + text.split("\n").length - 1, cut: false };
  }
  const head = text.slice(0, limit);
  const newline = head.lastIndexOf("\n");
  const kept = newline > 0 ? head.slice(0, newline) : head;
  return { text: kept, last: from + kept.split("\n").length - 1, cut: true };
}

/**
 * The record that goes with a message for the choice (P2f's `UserTurn.mentions`, kinds `selection`
 * and `open_file`): the open file as one sentence with its path; the selection's text under a
 * header that names the file and the lines, cut to `limit` characters with a note; a file that must
 * give its path only gives the header and says its text is not included. `undefined` when the
 * selection's text could not be read.
 */
export function contextRecord(
  choice: EditorChoice,
  facts: EditorFacts,
  place: ContextPlace,
  limit: number,
): MentionRecord | undefined {
  const common = {
    ...(place.inside ? { path: place.display } : {}),
    ...(facts.dirty ? { unsaved: true as const } : {}),
  };
  if (choice.kind === "file") {
    return {
      label: choice.name,
      kind: "open_file",
      state: "pointer",
      header: CONTEXT_TEXTS.openFile(place.display),
      ...common,
    };
  }
  const from = choice.from ?? 1;
  const to = choice.to ?? from;
  const label = from === to ? `${choice.name}#${from}` : `${choice.name}#${from}-${to}`;
  if (place.pathOnly) {
    return {
      label,
      kind: "selection",
      state: "pointer",
      line: from,
      header: CONTEXT_TEXTS.pathOnly(place.display, from, to),
      ...common,
    };
  }
  const text = facts.selection?.text;
  if (text === undefined) {
    return undefined;
  }
  const cut = cutSelection(text, from, limit);
  return {
    label,
    kind: "selection",
    state: cut.cut ? "excerpt" : "whole",
    line: from,
    header: CONTEXT_TEXTS.selection(place.display, from, to),
    body: cut.cut ? `${cut.text}\n${CONTEXT_TEXTS.cut(cut.last, to, place.inside)}` : cut.text,
    ...common,
  };
}

/** Whether a record is the editor's context (not a reference the user typed with `@`). */
export function isEditorContext(record: MentionRecord): boolean {
  return record.kind === "selection" || record.kind === "open_file";
}

// --- The editor's exclude settings -----------------------------------------------------------

/** The most patterns read from the exclude settings. */
export const MAX_EXCLUDE_PATTERNS = 500;

/**
 * The patterns of `files.exclude` and `search.exclude` (the editor's settings, read only, by the
 * adapter): each key whose value is `true`. A value that is a condition on a sibling file (`when`)
 * is not followed: such a pattern is left aside. A pattern the engine refuses is dropped.
 */
export function excludePatterns(settings: readonly unknown[]): SafePattern[] {
  const out: SafePattern[] = [];
  for (const setting of settings) {
    if (typeof setting !== "object" || setting === null || Array.isArray(setting)) {
      continue;
    }
    for (const [glob, on] of Object.entries(setting as Record<string, unknown>)) {
      if (out.length >= MAX_EXCLUDE_PATTERNS) {
        return out;
      }
      if (on !== true) {
        continue;
      }
      const pattern = compileGlob(glob, false);
      if (pattern !== undefined) {
        out.push(pattern);
      }
    }
  }
  return out;
}

/**
 * Whether a path relative to its workspace folder is excluded: itself or a folder above it matches
 * one of the patterns (the editor leaves out everything under an excluded folder).
 */
export function isExcludedPath(patterns: readonly SafePattern[], relative: string): boolean {
  if (patterns.length === 0) {
    return false;
  }
  const parts = relative.split("/").filter((part) => part !== "");
  for (let depth = 1; depth <= parts.length; depth += 1) {
    const prefix = parts.slice(0, depth).join("/");
    if (patterns.some((pattern) => pattern.test(prefix))) {
      return true;
    }
  }
  return false;
}

// --- The adapter's events -------------------------------------------------------------------

/** The editor's events come in bursts (a selection that moves, typing): one look after a pause. */
export const EDITOR_DEBOUNCE_MS = 150;

export interface Timers {
  set(callback: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

export const REAL_TIMERS: Timers = {
  set: (callback, ms) => setTimeout(callback, ms),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/** A function that runs `callback` once, `ms` after the last of a burst of calls. */
export function debounce(
  callback: () => void,
  ms: number = EDITOR_DEBOUNCE_MS,
  timers: Timers = REAL_TIMERS,
): { (): void; cancel(): void } {
  let handle: unknown;
  const run = (): void => {
    if (handle !== undefined) {
      timers.clear(handle);
    }
    handle = timers.set(() => {
      handle = undefined;
      callback();
    }, ms);
  };
  return Object.assign(run, {
    cancel: (): void => {
      if (handle !== undefined) {
        timers.clear(handle);
        handle = undefined;
      }
    },
  });
}
