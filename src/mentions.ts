/**
 * References to files and folders in the user's message with `@` (Lot P2f, D-062), as the reference
 * coding assistant's extension has them: `@src/app.ts`, `@src/` for a folder, `@app.ts#5-10` for
 * lines, `@"a file.ts"` for a name with a space. Pure: the file system is passed in, nothing here
 * touches the editor.
 *
 * Three jobs live here. (1) Reading the message's text: which `@` words are references
 * (`parseMentions`), and the text the menu inserts (`insertText`, `menuQuery`). (2) Looking at what
 * a reference names (`inspectMention`) and planning what the model receives for it
 * (`planMentions`): the whole file when it fits its share of the window, exactly the asked lines,
 * a pointer line with the size when it does not, never silence. (3) The block that goes before the
 * message's text in a request (`mentionBlock`), kept on the user's turn and shrunk by the window's
 * ladder like an old tool result.
 *
 * Every text here is read by the model: it is neutral about who the user is (a guard test reads
 * this file). A path, a name or a content never reaches the log: the log carries counts only.
 */
import * as path from "node:path";
import type { MentionKind, MentionRecord } from "./conversation";
import { cutAtLine, MEMORY_FILES } from "./memory";
import type { ViewMention } from "./protocol";
import { boundResult, excerptResult, listingResult } from "./tools";
import {
  MAX_FILE_BYTES,
  MAX_IMAGE_BYTES,
  MAX_PATH_CHARS,
  WorkspaceError,
  decodeFile,
  imageTypeOf,
  isOfficeDocument,
  listFolder,
  resolvePath,
  splitLines,
  type FileExcerpt,
  type ImageMediaType,
  type WorkspaceFs,
} from "./workspace";

/** The most `@` words of a message that are looked at; the rest stay plain text. */
export const MAX_EXAMINED = 100;
/** The most references the composer marks, and a saved message keeps. */
export const MAX_MARKED = 50;
/** The most rows the menu shows. */
export const MENU_ITEMS = 100;
/** The longest `@` word looked at, in characters. */
const MAX_TOKEN_CHARS = MAX_PATH_CHARS + 24;

/**
 * The share of the window all the references of a message may take, and the share of that one
 * reference may take (D-062 (2)): a quarter, then a half of it. The reference assistant's own
 * ceilings (25 000 tokens, 256 KB for one file) hold in a large window.
 */
export const MENTION_SHARE = 4;
export const MENTION_ITEM_SHARE = 2;
export const MAX_MENTION_TOKENS = 25_000;
export const MAX_MENTION_FILE_BYTES = 256 * 1024;
/** The fewest characters one reference may be given, whatever the window. */
export const MIN_MENTION_CHARS = 1000;

/**
 * The words after `@` that name a package scope, not a file (`@types/node`): the shipped list of
 * the reference assistant's extension.
 */
export const PACKAGE_SCOPES: readonly string[] = [
  "types",
  "babel",
  "eslint",
  "typescript-eslint",
  "angular",
  "vue",
  "nestjs",
  "testing-library",
  "tanstack",
  "radix-ui",
  "reduxjs",
  "emotion",
  "mui",
  "swc",
];

/** One `@` word of a message that is a reference. */
export interface MentionToken {
  /** The path as typed, without the quotes and the range. */
  path: string;
  /** The lines asked for (`#5-10`, or `#7` for one line), 1-based and inclusive. */
  range?: { from: number; to: number };
  /** Where the word starts in the text (the `@`) and its length. */
  index: number;
  length: number;
}

/** The reference's identity: the same path and lines are looked at once. */
export function mentionKey(token: MentionToken): string {
  return token.range === undefined
    ? token.path
    : `${token.path}#${token.range.from}-${token.range.to}`;
}

/** The label of a reference as the user typed it: the path, then the lines. */
export function mentionLabel(token: MentionToken): string {
  return token.range === undefined
    ? token.path
    : token.range.from === token.range.to
      ? `${token.path}#${token.range.from}`
      : `${token.path}#${token.range.from}-${token.range.to}`;
}

const TRAILING = ".,;:)!?";
const OPENERS = "([{";
const RANGE = /^(\d{1,9})(?:-(\d{1,9}))?$/;

function isSpace(char: string | undefined): boolean {
  return char !== undefined && /\s/.test(char);
}

/** Whether the path of a word can name a file: the shipped rules (a `/`, a `.` or a `~`). */
function looksLikePath(value: string): boolean {
  return value.includes("/") || value.includes(".") || value.includes("~");
}

function isScope(value: string): boolean {
  const slash = value.indexOf("/");
  return slash > 0 && PACKAGE_SCOPES.includes(value.slice(0, slash));
}

/** A path is refused as a reference when it holds a `#`, a NUL, edge spaces or is a home path. */
function acceptablePath(value: string): boolean {
  return (
    value !== "" &&
    value.length <= MAX_PATH_CHARS &&
    !value.includes("#") &&
    !value.includes("\0") &&
    value === value.trim() &&
    value !== "~" &&
    !value.startsWith("~/")
  );
}

function readRange(suffix: string): { from: number; to: number } | undefined {
  const match = RANGE.exec(suffix);
  if (match === null) {
    return undefined;
  }
  const from = Number(match[1]);
  const to = match[2] === undefined ? from : Number(match[2]);
  return from >= 1 && to >= from ? { from, to } : undefined;
}

/** The reference that starts at the `@` at `at`, or `undefined` when the word is not one. */
function readToken(text: string, at: number): MentionToken | undefined {
  if (text[at + 1] === '"') {
    const close = text.indexOf('"', at + 2);
    if (close < 0 || close - at > MAX_TOKEN_CHARS) {
      return undefined;
    }
    const inner = text.slice(at + 2, close);
    if (inner.includes("\n") || !acceptablePath(inner)) {
      return undefined;
    }
    let end = close + 1;
    let range: { from: number; to: number } | undefined;
    if (text[end] === "#") {
      let stop = end + 1;
      while (stop < text.length && !isSpace(text[stop]) && stop - end <= 24) {
        stop += 1;
      }
      let suffix = text.slice(end + 1, stop);
      while (suffix !== "" && TRAILING.includes(suffix[suffix.length - 1] as string)) {
        suffix = suffix.slice(0, -1);
      }
      range = readRange(suffix);
      if (range === undefined) {
        return undefined;
      }
      end = end + 1 + suffix.length;
    }
    return { path: inner, ...(range === undefined ? {} : { range }), index: at, length: end - at };
  }
  let stop = at + 1;
  while (stop < text.length && !isSpace(text[stop]) && stop - at <= MAX_TOKEN_CHARS) {
    stop += 1;
  }
  if (stop - at > MAX_TOKEN_CHARS) {
    return undefined;
  }
  let raw = text.slice(at + 1, stop);
  while (raw !== "" && TRAILING.includes(raw[raw.length - 1] as string)) {
    raw = raw.slice(0, -1);
  }
  if (raw === "") {
    return undefined;
  }
  let pathPart = raw;
  let range: { from: number; to: number } | undefined;
  const hash = raw.lastIndexOf("#");
  if (hash >= 0) {
    range = readRange(raw.slice(hash + 1));
    if (range === undefined) {
      return undefined;
    }
    pathPart = raw.slice(0, hash);
  }
  if (!acceptablePath(pathPart) || !looksLikePath(pathPart) || isScope(pathPart)) {
    return undefined;
  }
  return {
    path: pathPart,
    ...(range === undefined ? {} : { range }),
    index: at,
    length: raw.length + 1,
  };
}

/**
 * The references of a message, in order. An `@` starts a word only at the start of the text or
 * after a space, a line break or an opening bracket, so an e-mail address never is one; a word is
 * a reference only if its path holds a `/`, a `.` or a `~` (so a decorator or `@auth` is not), is
 * not a package scope (`@types/node`), has no `#` of its own and is not a home path. At most
 * `MAX_EXAMINED` `@` are looked at. Linear in the text: no pattern here can be made to backtrack.
 */
export function parseMentions(text: string): MentionToken[] {
  const found: MentionToken[] = [];
  let examined = 0;
  let at = text.indexOf("@");
  while (at >= 0 && examined < MAX_EXAMINED) {
    const before = at === 0 ? undefined : text[at - 1];
    if (at === 0 || isSpace(before) || OPENERS.includes(before as string)) {
      examined += 1;
      const token = readToken(text, at);
      if (token !== undefined) {
        found.push(token);
        at = text.indexOf("@", token.index + token.length);
        continue;
      }
    }
    at = text.indexOf("@", at + 1);
  }
  return found;
}

/** The references with each path and range once, in the order of their first appearance. */
export function uniqueMentions(tokens: readonly MentionToken[]): MentionToken[] {
  const seen = new Set<string>();
  const out: MentionToken[] = [];
  for (const token of tokens) {
    const key = mentionKey(token);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(token);
    }
  }
  return out;
}

/**
 * The text the menu puts in the message for a pick. A file ends with a space; a folder does not,
 * so that the user goes on typing what is inside it. A name with a space, and a name the typed
 * rules would not take for a path (no `/`, `.` or `~`), is quoted: `@"Makefile" `.
 */
export function insertText(pathText: string, kind: "file" | "folder"): string {
  const quoted = /\s/.test(pathText) || !looksLikePath(pathText);
  if (kind === "folder") {
    return quoted ? `@"${pathText}` : `@${pathText}`;
  }
  return quoted ? `@"${pathText}" ` : `@${pathText} `;
}

// --- References put in the composer from the editor (Lot P2g) -------------------------------

/**
 * The reference for a path, as Alt+K, Add to Chat and a drop put it in the composer, or
 * `undefined` when the path cannot be one because the typed rules would read it as another
 * reference (a `#`, a quote, a space at either end, a home path; the reference's own refusals). A
 * name with a space, or one the typed rules would not take for a path, is quoted; `range` adds the
 * lines (`#5-10`, `#7` for one). No trailing space: the composer adds it.
 */
export function referenceText(
  pathText: string,
  range?: { from: number; to: number },
): string | undefined {
  if (!acceptablePath(pathText) || pathText.includes('"')) {
    return undefined;
  }
  const quoted = /\s/.test(pathText) || !looksLikePath(pathText);
  const base = quoted ? `@"${pathText}"` : `@${pathText}`;
  if (range === undefined) {
    return base;
  }
  return range.from === range.to ? `${base}#${range.from}` : `${base}#${range.from}-${range.to}`;
}

const FILE_SCHEME = "file://";
const REMOTE_SCHEME = "vscode-remote://";
const WINDOWS_DRIVE = /^\/[A-Za-z]:\//;

/**
 * The path a dropped address names (the reference's rules, in our own code): only `file:` and
 * `vscode-remote:` addresses (any other, a new document's for example, gives `undefined`); a query
 * or a fragment is cut; the rest is percent-decoded; a Windows address `/C:/dir/a.ts` becomes
 * `c:/dir/a.ts`; a remote address keeps its path only. The path is made relative to the first
 * workspace folder when it lies inside it (forward slashes), and stays absolute otherwise.
 */
export function pathFromUri(
  uri: string,
  roots: readonly string[],
  platform: NodeJS.Platform,
): string | undefined {
  const trimmed = uri.trim().replace(/[?#][\s\S]*$/, "");
  let rest: string;
  if (trimmed.toLowerCase().startsWith(FILE_SCHEME)) {
    rest = trimmed.slice(FILE_SCHEME.length);
    if (rest !== "" && !rest.startsWith("/")) {
      // A host before the path: a share of another machine.
      rest = `//${rest}`;
    }
  } else if (trimmed.toLowerCase().startsWith(REMOTE_SCHEME)) {
    const slash = trimmed.indexOf("/", REMOTE_SCHEME.length);
    if (slash < 0) {
      return undefined;
    }
    rest = trimmed.slice(slash);
  } else {
    return undefined;
  }
  let decoded: string;
  try {
    decoded = decodeURIComponent(rest);
  } catch {
    return undefined;
  }
  if (decoded === "" || decoded.includes("\0") || decoded.length > MAX_PATH_CHARS) {
    return undefined;
  }
  const absolute = WINDOWS_DRIVE.test(decoded)
    ? `${decoded.charAt(1).toLowerCase()}${decoded.slice(2)}`
    : decoded;
  return workingPath(absolute, roots, platform);
}

/** The path of `candidate` relative to `root` (forward slashes), or `undefined` when outside it. */
function relativeInside(
  root: string,
  candidate: string,
  platform: NodeJS.Platform,
): string | undefined {
  const windows = platform === "win32";
  const flavour = windows ? path.win32 : path.posix;
  const native = windows ? candidate.replace(/\//g, "\\") : candidate;
  const base = windows ? root.replace(/\//g, "\\") : root;
  if (!flavour.isAbsolute(native)) {
    return undefined;
  }
  const relative = flavour.relative(base, native);
  return relative !== "" && !relative.startsWith("..") && !flavour.isAbsolute(relative)
    ? relative.split(flavour.sep).join("/")
    : undefined;
}

/**
 * An absolute path as a reference writes it: relative to the first workspace folder when it lies
 * inside it (forward slashes), absolute otherwise (P2f: a path in another folder is written whole,
 * and one outside every folder is written but not read).
 */
export function workingPath(
  absolute: string,
  roots: readonly string[],
  platform: NodeJS.Platform,
): string {
  const first = roots[0];
  return first === undefined ? absolute : (relativeInside(first, absolute, platform) ?? absolute);
}

/** Whether a path a reference writes (relative to the first folder, or absolute) lies in a folder. */
export function insideAny(
  candidate: string,
  roots: readonly string[],
  platform: NodeJS.Platform,
): boolean {
  const flavour = platform === "win32" ? path.win32 : path.posix;
  if (!flavour.isAbsolute(candidate)) {
    return roots.length > 0;
  }
  return roots.some((root) => relativeInside(root, candidate, platform) !== undefined);
}

/**
 * The references for the paths given (a drop, Add to Chat, Alt+K with `range`), each once and in
 * order, and how many paths could not be one (the composer says so in a warning).
 */
export function referencesFor(
  paths: readonly (string | undefined)[],
  range?: { from: number; to: number },
): {
  texts: string[];
  refused: number;
} {
  const texts: string[] = [];
  let refused = 0;
  for (const candidate of paths) {
    const text = candidate === undefined ? undefined : referenceText(candidate, range);
    if (text === undefined) {
      refused += 1;
    } else if (!texts.includes(text)) {
      texts.push(text);
    }
  }
  return { texts, refused };
}

/** Whether the text already holds `token` as a whole word (the composer never inserts it twice). */
export function holdsReference(text: string, token: string): boolean {
  let from = 0;
  for (;;) {
    const found = text.indexOf(token, from);
    if (found < 0) {
      return false;
    }
    const before = found === 0 ? "" : text.charAt(found - 1);
    const after = text.charAt(found + token.length);
    if ((before === "" || /[\s([{]/.test(before)) && (after === "" || /[\s.,;:)!?]/.test(after))) {
      return true;
    }
    from = found + 1;
  }
}

/**
 * The draft with the references added at its end, each followed by a space and never twice: what
 * the session keeps for a composer that is hidden or not ready yet (Lot P2g).
 */
export function appendToDraft(draft: string, texts: readonly string[]): string {
  let out = draft;
  for (const text of texts) {
    if (holdsReference(out, text)) {
      continue;
    }
    if (out !== "" && !/\s$/.test(out)) {
      out += " ";
    }
    out += `${text} `;
  }
  return out;
}

/** The part of a menu query before its last `/` (the folder) and after it (the name). */
export function splitQuery(query: string): { folder: string; name: string } {
  const slash = query.lastIndexOf("/");
  return slash < 0
    ? { folder: "", name: query }
    : { folder: query.slice(0, slash), name: query.slice(slash + 1) };
}

/** A glob character in a query is made a one-character wildcard: the text filter stays exact. */
const GLOB_SPECIAL = /[*?[\]{}()!,\\]/;

/**
 * What the menu asks the editor for a query: the glob of the reference's way (a case-insensitive
 * substring of the path, letters as `[aA]` so that the editor's search needs no case option) and
 * the filter that decides a candidate exactly (the tests use it, and the adapter applies it again).
 */
export function menuQuery(query: string): { glob: string; matches(candidate: string): boolean } {
  const folded = query.toLowerCase();
  let glob = "";
  for (const char of query) {
    const lower = char.toLowerCase();
    const upper = char.toUpperCase();
    if (GLOB_SPECIAL.test(char)) {
      glob += "?";
    } else if (lower !== upper) {
      glob += `[${lower}${upper}]`;
    } else {
      glob += char;
    }
  }
  return {
    glob: `**/*${glob}*`,
    matches: (candidate) => candidate.toLowerCase().includes(folded),
  };
}

// --- What a reference names ---------------------------------------------------------------

export interface Inspected {
  token: MentionToken;
  kind: MentionKind;
  /** The path relative to its workspace folder (what the model reads); the typed path if outside. */
  display: string;
  absolute?: string;
  /** The size in bytes of a file. */
  bytes?: number;
  /** The lines of a text file within the tools' size limit. */
  lines?: string[];
  /** A folder's entries as `list_files` gives them (never the files' contents). */
  listing?: string;
  /** A text file over the tools' size limit: its size is all that is known. */
  tooLarge?: true;
  imageType?: ImageMediaType;
  imageBytes?: Uint8Array;
}

/**
 * Looks at what a reference names, through the workspace's path rules (a link that leads outside
 * is outside; a path that does not exist is `missing` and stays plain text). `withBytes` keeps an
 * image's bytes (the send); without it only the facts are kept (the line under the composer).
 * Never throws.
 */
export async function inspectMention(
  fs: WorkspaceFs,
  roots: readonly string[],
  token: MentionToken,
  withBytes: boolean,
): Promise<Inspected> {
  const missing: Inspected = { token, kind: "missing", display: token.path };
  const first = roots[0];
  if (first === undefined) {
    return missing;
  }
  const candidate = path.isAbsolute(token.path)
    ? path.resolve(token.path)
    : path.resolve(first, token.path);
  let stat;
  try {
    stat = await fs.stat(candidate);
  } catch {
    return missing;
  }
  let target;
  try {
    // Lot P9a (D-128): a reference is written relative to the first folder, so it is resolved by
    // the place found above, never looked for in the other folders of the window.
    target = await resolvePath(fs, roots, candidate);
  } catch (error) {
    return error instanceof WorkspaceError && error.reason === "outside_workspace"
      ? { token, kind: "outside", display: token.path }
      : missing;
  }
  const base = { token, display: target.display, absolute: target.absolute };
  if (stat.kind === "folder") {
    try {
      return {
        ...base,
        kind: "folder",
        listing: listingResult(await listFolder(fs, roots, target.display)),
      };
    } catch {
      return missing;
    }
  }
  if (stat.kind !== "file") {
    return missing;
  }
  if (isOfficeDocument(target.absolute)) {
    return { ...base, kind: "document", bytes: stat.size };
  }
  if (stat.size > MAX_IMAGE_BYTES) {
    return { ...base, kind: "file", bytes: stat.size, tooLarge: true };
  }
  let bytes: Uint8Array;
  try {
    bytes = await fs.readFile(target.absolute);
  } catch {
    return { ...base, kind: "binary", bytes: stat.size };
  }
  const imageType = imageTypeOf(bytes);
  if (imageType !== undefined) {
    return {
      ...base,
      kind: "image",
      bytes: bytes.length,
      imageType,
      ...(withBytes ? { imageBytes: bytes } : {}),
    };
  }
  if (bytes.length > MAX_FILE_BYTES) {
    return { ...base, kind: "file", bytes: bytes.length, tooLarge: true };
  }
  try {
    // Lot P8e (D-099): a file that is not UTF-8 is read by the rule the file system allows.
    const lines = splitLines(decodeFile(bytes, fs).text);
    return { ...base, kind: "file", bytes: bytes.length, lines };
  } catch {
    return { ...base, kind: "binary", bytes: bytes.length };
  }
}

// --- What the model receives -------------------------------------------------------------

/** The characters one reference and all of a message's references may take. */
export interface MentionBudget {
  totalChars: number;
  itemChars: number;
}

/**
 * The budget for a window of `windowTokens` (D-062 (2)): a quarter of the window in the guard's
 * characters for the message, half of that for one reference, and never above the reference
 * assistant's own ceilings for one (25 000 tokens, 256 KB).
 */
export function mentionBudget(windowTokens: number, guardCharsPerToken: number): MentionBudget {
  const share = Math.floor((windowTokens * guardCharsPerToken) / MENTION_SHARE);
  const item = Math.floor(share / MENTION_ITEM_SHARE);
  return {
    totalChars: Math.max(MIN_MENTION_CHARS, share),
    itemChars: Math.max(
      MIN_MENTION_CHARS,
      Math.min(item, MAX_MENTION_TOKENS * guardCharsPerToken, MAX_MENTION_FILE_BYTES),
    ),
  };
}

/** A pointer line's wording for each reason the content is not included. */
const POINTERS = {
  large: (display: string, lines: number, chars: number): string =>
    `File ${display} (${lines} lines, ${chars} characters): not included, it is larger than this message's share of the window. Read it with read_file in parts; outline lists its parts.`,
  full: (display: string, lines: number): string =>
    `File ${display} (${lines} lines): not included, the other references of this message already fill its share of the window. Read it with read_file.`,
  folderFull: (display: string): string =>
    `Folder ${display}: not included, the other references of this message already fill its share of the window. List it with list_files.`,
  tooLarge: (display: string, bytes: number): string =>
    `File ${display} (${bytes} bytes): too large to be read here, not included.`,
  binary: (display: string, bytes: number): string =>
    `File ${display} (${bytes} bytes): not a text file, not included.`,
  document: (display: string, bytes: number): string =>
    `Document ${display} (${bytes} bytes): a PDF, word-processing, spreadsheet or presentation file, not included. read_file reads it through the desktop application of this assistant once that application has analysed it.`,
  imageNoSight: (display: string, bytes: number): string =>
    `Image ${display} (${bytes} bytes): not included, this model cannot look at images.`,
  imageFull: (display: string, bytes: number): string =>
    `Image ${display} (${bytes} bytes): not included, this message already carries as many images as one request holds.`,
  imageAttached: (display: string, bytes: number): string =>
    `Image ${display} (${bytes} bytes): attached to this message.`,
  outside: (label: string): string =>
    `${label}: outside the project folder, not read. Only files inside it can be used.`,
  noLines: (display: string, total: number): string =>
    `File ${display} (no lines in that range; the file has ${total} lines)`,
};

/** An image a reference attaches to the message, with the record that names it. */
export interface PlannedImage {
  record: number;
  mediaType: ImageMediaType;
  bytes: Uint8Array;
}

export interface PlanContext {
  budget: MentionBudget;
  /** The chosen model can look at images. */
  vision: boolean;
  /** How many images the message already carries (the paper clip's). */
  imagesUsed: number;
  /** The most images one message carries. */
  imagesMax: number;
  /** Whether the editor holds unsaved changes to a file (its saved text is what is read). */
  unsaved?(absolute: string): boolean;
}

export interface MentionPlan {
  records: MentionRecord[];
  images: PlannedImage[];
  /** The characters of the entries that carry content (their headers and bodies). */
  chars: number;
  /** How many references are a pointer line (including the one outside). */
  pointers: number;
  /** How many carry content (a file, lines or a folder). */
  withContent: number;
}

function splitHeader(text: string): { header: string; body?: string } {
  const newline = text.indexOf("\n");
  return newline < 0
    ? { header: text }
    : { header: text.slice(0, newline), body: text.slice(newline + 1) };
}

/**
 * The lines `from` to `last` of a file numbered as `read_file` numbers them, as many whole lines as
 * fit in `bound` characters (at least the first one, cut where the bound falls).
 */
function numberedLines(
  display: string,
  lines: readonly string[],
  from: number,
  last: number,
  bound: number,
): FileExcerpt {
  const numbered: string[] = [];
  let chars = 0;
  let to = from - 1;
  for (let line = from; line <= last; line += 1) {
    const entry = `${line}\t${lines[line - 1] ?? ""}`;
    if (numbered.length > 0 && chars + entry.length + 1 > bound) {
      break;
    }
    numbered.push(entry.length > bound ? entry.slice(0, bound) : entry);
    chars += entry.length + 1;
    to = line;
  }
  return { display, numbered, from, to, total: lines.length, more: to < last };
}

/**
 * What the model receives for each reference (D-062 (1) and (2)), in the order of the text. A file
 * mentioned whole is given whole when it fits its share of the window, else a pointer with its
 * size; lines asked for are given exactly (as many as fit, with where to read on); a folder is
 * given as `list_files` gives it; an image goes with the message to a model that can look at
 * images; a PDF, an office document, another binary file and a file too large are a pointer line;
 * a reference outside the project is not read. A reference that does not exist gives no record: it
 * stays plain text.
 */
export function planMentions(items: readonly Inspected[], context: PlanContext): MentionPlan {
  const plan: MentionPlan = { records: [], images: [], chars: 0, pointers: 0, withContent: 0 };
  let remaining = context.budget.totalChars;
  let imagesUsed = context.imagesUsed;
  const push = (record: MentionRecord): void => {
    plan.records.push(record);
  };
  for (const item of items) {
    if (item.kind === "missing") {
      continue;
    }
    const label = mentionLabel(item.token);
    const common = { label, ...(item.kind === "outside" ? {} : { path: item.display }) };
    const pointer = (text: string, kind: MentionKind, extra: Partial<MentionRecord> = {}): void => {
      plan.pointers += 1;
      push({
        ...common,
        kind,
        state: item.kind === "outside" ? "outside" : "pointer",
        header: text,
        ...extra,
      });
    };
    switch (item.kind) {
      case "outside":
        pointer(POINTERS.outside(label), "outside");
        break;
      case "document":
        pointer(POINTERS.document(item.display, item.bytes ?? 0), "document");
        break;
      case "binary":
        pointer(POINTERS.binary(item.display, item.bytes ?? 0), "binary");
        break;
      case "image": {
        const bytes = item.bytes ?? 0;
        if (!context.vision) {
          pointer(POINTERS.imageNoSight(item.display, bytes), "image");
        } else if (imagesUsed >= context.imagesMax) {
          pointer(POINTERS.imageFull(item.display, bytes), "image");
        } else {
          imagesUsed += 1;
          push({
            ...common,
            kind: "image",
            state: "whole",
            header: POINTERS.imageAttached(item.display, bytes),
          });
          if (item.imageBytes !== undefined && item.imageType !== undefined) {
            plan.images.push({
              record: plan.records.length - 1,
              mediaType: item.imageType,
              bytes: item.imageBytes,
            });
          }
        }
        break;
      }
      case "folder": {
        const bound = Math.min(context.budget.itemChars, remaining);
        if (item.listing === undefined || bound < MIN_MENTION_CHARS / 4) {
          pointer(POINTERS.folderFull(item.display), "folder");
          break;
        }
        const text = boundResult(item.listing, bound);
        const split = splitHeader(text);
        remaining -= text.length;
        plan.chars += text.length;
        plan.withContent += 1;
        push({ ...common, kind: "folder", state: "whole", ...split });
        break;
      }
      default: {
        if (item.tooLarge === true || item.lines === undefined) {
          pointer(POINTERS.tooLarge(item.display, item.bytes ?? 0), "file");
          break;
        }
        const lines = item.lines;
        const range = item.token.range;
        const bound = Math.min(context.budget.itemChars, remaining);
        const unsaved =
          item.absolute !== undefined && context.unsaved?.(item.absolute) === true
            ? ({ unsaved: true } as const)
            : {};
        if (range === undefined) {
          const chars = lines.reduce((sum, line) => sum + line.length + 8, 0);
          if (chars > context.budget.itemChars) {
            pointer(POINTERS.large(item.display, lines.length, chars), "file", unsaved);
            break;
          }
          if (chars > remaining) {
            pointer(POINTERS.full(item.display, lines.length), "file", unsaved);
            break;
          }
          const excerpt = numberedLines(item.display, lines, 1, lines.length, bound);
          if (excerpt.more) {
            pointer(POINTERS.large(item.display, lines.length, chars), "file", unsaved);
            break;
          }
          const text = excerptResult(excerpt);
          const split = splitHeader(text);
          remaining -= text.length;
          plan.chars += text.length;
          plan.withContent += 1;
          push({ ...common, kind: "file", state: "whole", line: 1, ...split, ...unsaved });
          break;
        }
        if (range.from > lines.length) {
          pointer(POINTERS.noLines(item.display, lines.length), "file", {
            line: Math.max(1, lines.length),
            ...unsaved,
          });
          break;
        }
        if (bound < MIN_MENTION_CHARS / 4) {
          pointer(POINTERS.full(item.display, lines.length), "file", {
            line: range.from,
            ...unsaved,
          });
          break;
        }
        const excerpt = numberedLines(
          item.display,
          lines,
          range.from,
          Math.min(range.to, lines.length),
          bound,
        );
        const text = excerptResult(excerpt);
        const split = splitHeader(text);
        remaining -= text.length;
        plan.chars += text.length;
        plan.withContent += 1;
        push({
          ...common,
          kind: "file",
          state: excerpt.more ? "excerpt" : "whole",
          line: range.from,
          ...split,
          ...unsaved,
        });
      }
    }
  }
  return plan;
}

/**
 * The instruction files (`AGENTS.md`, else `CLAUDE.md`) of the folder of each referenced file or
 * folder and of every folder above it below the workspace folder's root (the root's is the
 * project memory, Lot P2d), once each, from the outermost down, within `room` characters in all.
 * A file that cannot be read is left out silently. Only paths inside the first workspace folder.
 */
export async function instructionRecords(
  fs: WorkspaceFs,
  roots: readonly string[],
  displays: readonly { display: string; folder: boolean }[],
  room: number,
): Promise<MentionRecord[]> {
  const folders: string[] = [];
  for (const entry of displays) {
    const parts = entry.display.split("/");
    if (entry.display === "." || entry.display === "" || parts[0] === "..") {
      continue;
    }
    const own = entry.folder ? parts : parts.slice(0, -1);
    for (let depth = 1; depth <= own.length; depth += 1) {
      const folder = own.slice(0, depth).join("/");
      if (!folders.includes(folder)) {
        folders.push(folder);
      }
    }
  }
  const out: MentionRecord[] = [];
  let remaining = room;
  for (const folder of folders) {
    if (remaining < MIN_MENTION_CHARS / 2) {
      break;
    }
    for (const name of MEMORY_FILES) {
      let text: string;
      let display: string;
      try {
        const resolved = await resolvePath(fs, [roots[0] as string], `${folder}/${name}`);
        const stat = await fs.stat(resolved.absolute);
        if (stat.kind !== "file" || stat.size > MAX_FILE_BYTES) {
          continue;
        }
        text = decodeFile(await fs.readFile(resolved.absolute), fs).text;
        display = resolved.display;
      } catch {
        continue;
      }
      if (text.trim() === "") {
        continue;
      }
      const cut = cutAtLine(text, remaining - 200);
      const body = cut.cut
        ? `${cut.text}\n[${display} continues after line ${cut.lastLine ?? 0}: read it with read_file when the rest is needed.]`
        : cut.text;
      const header = `Instructions of the folder ${folder} (from ${display}; follow them for work in that folder):`;
      remaining -= header.length + body.length + 2;
      out.push({
        label: display,
        kind: "instructions",
        state: "whole",
        path: display,
        header,
        body,
      });
      break;
    }
  }
  return out;
}

/** The records the panel marks (the instruction files added to the block are not marked). */
export function markedRecords(records: readonly MentionRecord[] | undefined): MentionRecord[] {
  return (records ?? []).filter(
    (record) =>
      record.kind !== "instructions" && record.kind !== "missing" && record.kind !== "command",
  );
}

/** The marks of records, as the webview draws them: never a body. */
export function viewMentions(records: readonly MentionRecord[] | undefined): ViewMention[] {
  return markedRecords(records).map((record) => ({
    label: record.label,
    // Every kind but `instructions` and `missing` (left out above) is a mark's kind.
    kind: record.kind as ViewMention["kind"],
    state: record.state,
    ...(record.unsaved === true ? { unsaved: true as const } : {}),
  }));
}

/**
 * The counts a request's log line carries for a message's references: how many gave content, the
 * characters of the block's entries, how many are a pointer line. `undefined` when there are none.
 */
export function mentionCounts(
  all: readonly MentionRecord[] | undefined,
): { mentions: number; chars: number; pointers: number } | undefined {
  // Lot P2g: the editor's context has its own counts (`contextCounts`).
  const records = (all ?? []).filter(
    (record) =>
      // Lot P7c: the task of a `/` command is no reference.
      record.kind !== "selection" && record.kind !== "open_file" && record.kind !== "command",
  );
  if (records.length === 0) {
    return undefined;
  }
  let mentions = 0;
  let pointers = 0;
  let chars = 0;
  for (const record of records) {
    chars += record.header.length + (record.body?.length ?? 0);
    if (record.kind === "instructions") {
      continue;
    }
    if (record.state === "whole" || record.state === "excerpt") {
      mentions += 1;
    } else {
      pointers += 1;
    }
  }
  return { mentions, chars, pointers };
}

/**
 * Lot P2g: the counts a request's log line carries for the editor's context of a message: a
 * selection, the open file's sentence, and their characters. `undefined` when there is none.
 */
export function contextCounts(
  records: readonly MentionRecord[] | undefined,
): { selection: number; openFile: number; chars: number } | undefined {
  let selection = 0;
  let openFile = 0;
  let chars = 0;
  for (const record of records ?? []) {
    if (record.kind === "selection") {
      selection += 1;
    } else if (record.kind === "open_file") {
      openFile += 1;
    } else {
      continue;
    }
    chars += record.header.length + (record.body?.length ?? 0);
  }
  return selection + openFile === 0 ? undefined : { selection, openFile, chars };
}

/**
 * Whether a record gave the model a file's text (so the model has read that file). Lot P2g: a
 * selection inside the project counts too, as a reference to some of its lines does.
 */
export function gaveContent(record: MentionRecord): boolean {
  return (
    (record.kind === "file" || record.kind === "selection") &&
    (record.state === "whole" || record.state === "excerpt")
  );
}
