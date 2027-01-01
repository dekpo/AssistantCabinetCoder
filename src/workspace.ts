/**
 * The workspace rules of the panel's tools (Lot P0b): where a path may lead, what may be read, and
 * how an edit is planned. Pure: the file system is passed in (`WorkspaceFs`), so the tests use
 * temporary folders and the adapter gives the real one. Nothing here writes: an edit is only
 * planned here, and applied by the editor after the user's click (the adapter `extension`).
 *
 * The safety rules are those of the paused Lot X2a: a path is resolved with `realpath` and must lie
 * inside an open workspace folder (a symbolic link that leads outside is refused); a file over the
 * size limit and a binary file are refused before their text is used. Failures are reasons, never
 * text: the path and the content stay out of every error.
 */
import { promises as nodeFs } from "node:fs";
import * as path from "node:path";
import { decodeBytes, type DecodedText, type FallbackEncoding } from "./encoding";
import { compileGlob, isIgnored, parseIgnoreFile, type IgnoreFile } from "./globs";
import { compileRegex, hasCapital } from "./patterns";

/** A file larger than this is never read, searched or edited. */
export const MAX_FILE_BYTES = 1_000_000;
/** One `read_file` call returns at most this many lines and characters. */
export const MAX_READ_LINES = 400;
export const MAX_READ_CHARS = 40_000;
/** One `list_files` call returns at most this many entries. */
export const MAX_LIST_ENTRIES = 200;
/**
 * One `search_text` call returns at most this many lines (a page), and visits at most this many
 * files (2000 before Lot P2c; the ignore files now keep build output and packages out) within
 * `SEARCH_TIME_MS`.
 */
export const MAX_SEARCH_RESULTS = 50;
export const MAX_SEARCH_FILES = 20_000;
export const SEARCH_TIME_MS = 15_000;
/** The files-only mode lists at most this many files a page (Lot P2c). */
export const MAX_SEARCH_FILES_LISTED = 100;
/** The most context lines before and after a match (Lot P2c). */
export const MAX_CONTEXT_LINES = 5;
/** One `find_files` call lists at most this many paths, from a walk of at most so many files. */
export const MAX_FIND_RESULTS = 100;
export const MAX_WALK_FILES = 200_000;
export const WALK_TIME_MS = 10_000;
/** A line of a search result is cut to this many characters. */
export const MAX_SEARCH_LINE_CHARS = 200;
/** The longest path and the longest query a tool accepts. */
export const MAX_PATH_CHARS = 1024;
export const MAX_QUERY_CHARS = 200;
/** Folders that listing and searching skip. */
export const SKIPPED_FOLDERS: readonly string[] = [".git", "node_modules"];

export type EntryKind = "file" | "folder" | "other";

export interface FileStat {
  kind: EntryKind;
  size: number;
}

export interface DirEntry {
  name: string;
  /** A symbolic link is `other`: it is listed, never followed by a search. */
  kind: EntryKind;
}

/** The read-only file system the tools need. Every method rejects when the path is missing. */
export interface WorkspaceFs {
  realpath(target: string): Promise<string>;
  stat(target: string): Promise<FileStat>;
  readFile(target: string): Promise<Uint8Array>;
  readDir(target: string): Promise<DirEntry[]>;
  /**
   * Lot P8e (D-099): present when files that are not UTF-8 may be read (the editor's adapter, whose
   * edits keep a file's encoding): UTF-16 with its mark, and the encoding it returns for bytes that
   * are not UTF-8 (none: such a file stays refused). Absent: UTF-8 only, as before.
   */
  fallbackEncoding?(): FallbackEncoding | undefined;
}

function kindOf(entry: { isFile(): boolean; isDirectory(): boolean }): EntryKind {
  return entry.isFile() ? "file" : entry.isDirectory() ? "folder" : "other";
}

/**
 * The real file system, read only: `realpath` (the operating system's own, so the case of a name
 * is the disk's), `stat` (following links: a path is checked with `realpath` before), `readFile`
 * and `readdir`. There is no write method, and the guards keep it so.
 */
export const nodeWorkspaceFs: WorkspaceFs = {
  realpath: (target) => nodeFs.realpath(target),
  stat: async (target) => {
    const stat = await nodeFs.stat(target);
    return { kind: kindOf(stat), size: stat.size };
  },
  readFile: (target) => nodeFs.readFile(target),
  readDir: async (target) =>
    (await nodeFs.readdir(target, { withFileTypes: true })).map((entry) => ({
      name: entry.name,
      kind: entry.isSymbolicLink() ? "other" : kindOf(entry),
    })),
};

export type WorkspaceReason =
  | "no_workspace"
  | "invalid_path"
  | "outside_workspace"
  | "not_found"
  | "not_a_file"
  | "not_a_folder"
  | "too_large"
  | "binary"
  | "unreadable"
  | "not_an_image"
  | "desktop_document"
  | "invalid_pattern"
  // Lot P9a (D-128): a short path that exists in two folders of the window.
  | "ambiguous_path";

/**
 * The endings of PDF and office documents (Lot P2b, D-039): the coding tools do not read them; the
 * desktop application of the same family does. Search skips them without reading them.
 */
export const OFFICE_EXTENSIONS: readonly string[] = [
  "pdf",
  "doc",
  "docx",
  "dot",
  "dotx",
  "docm",
  "xls",
  "xlsx",
  "xlsm",
  "xlsb",
  "ppt",
  "pptx",
  "pps",
  "ppsx",
  "pptm",
  "odt",
  "ods",
  "odp",
  "rtf",
];

/** Whether a path names a PDF or an office document, by its ending (case ignored). */
export function isOfficeDocument(file: string): boolean {
  const ending = path.extname(file).slice(1).toLowerCase();
  return ending !== "" && OFFICE_EXTENSIONS.includes(ending);
}

/**
 * The same test, named after what reads such a file (Lot P2c): the modules whose every line the
 * neutrality guard reads, such as `navigation`, use this name (D-041 (4)).
 */
export const isDesktopDocument: (file: string) => boolean = isOfficeDocument;

/** A refusal. `message` is the reason: never a path, never content. */
export class WorkspaceError extends Error {
  constructor(readonly reason: WorkspaceReason) {
    super(reason);
    this.name = "WorkspaceError";
  }
}

export interface ResolvedPath {
  /** The real absolute path (symbolic links resolved). */
  absolute: string;
  /** The path relative to its workspace folder, with forward slashes; `.` for the folder itself. */
  display: string;
  /** Whether something exists at that path. */
  exists: boolean;
}

function inside(root: string, candidate: string): boolean {
  return (
    candidate === root || candidate.startsWith(root.endsWith(path.sep) ? root : root + path.sep)
  );
}

/** Lot P4b (F2): a Windows device path, `\\?\...` or `\\.\...`, in either slash. */
const DEVICE_PATH = /^[\\/]{2}[?.][\\/]/;

/**
 * Lot P4b (F2): whether a path lies inside a folder by its name alone, as the system compares names
 * (`path.relative`, without case on Windows); nothing is read.
 */
function insideByName(root: string, candidate: string): boolean {
  const relative = path.relative(root, candidate);
  return (
    relative === "" ||
    (relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative))
  );
}

function displayOf(root: string, absolute: string): string {
  const relative = path.relative(root, absolute);
  return relative === "" ? "." : relative.split(path.sep).join("/");
}

async function realRoots(fs: WorkspaceFs, roots: readonly string[]): Promise<string[]> {
  const out: string[] = [];
  for (const root of roots) {
    try {
      out.push(await fs.realpath(root));
    } catch {
      // A workspace folder that no longer exists offers nothing.
    }
  }
  return out;
}

/** Lot P9a (D-128): a folder's name, as the model reads it (the last part of its path). */
export function folderName(root: string): string {
  return path.basename(path.resolve(root)) || path.resolve(root);
}

/**
 * Lot P9a (D-128): in a window of several folders, where a short path names something. It is
 * looked for in each folder, in the window's order, and, when its first part is the name of one
 * folder alone, in that folder too. `undefined` when it exists nowhere; `ambiguous_path` when it
 * exists in two places. Each place is compared by name with its folder before any disk access.
 */
async function placeAmongFolders(
  fs: WorkspaceFs,
  roots: readonly string[],
  wanted: string,
): Promise<string | undefined> {
  const places: string[] = roots
    .map((root) => path.resolve(root))
    .flatMap((root) => {
      const candidate = path.resolve(root, wanted);
      return insideByName(root, candidate) ? [candidate] : [];
    });
  const [lead, ...rest] = wanted.split(/[\\/]+/);
  const named = roots.filter((root) => folderName(root) === lead);
  let prefixed: string | undefined;
  if (named.length === 1 && named[0] !== undefined) {
    const root = path.resolve(named[0]);
    const candidate = path.resolve(root, ...rest);
    if (insideByName(root, candidate)) {
      prefixed = candidate;
      places.push(candidate);
    }
  }
  const found = new Map<string, string>();
  for (const candidate of places) {
    try {
      const absolute = await fs.realpath(candidate);
      if (!found.has(absolute)) {
        found.set(absolute, candidate);
      }
    } catch {
      // Not in this folder.
    }
  }
  if (found.size > 1) {
    throw new WorkspaceError("ambiguous_path");
  }
  // Nowhere yet (a new file): in the folder its name gives, else in the first folder.
  return [...found.values()][0] ?? prefixed;
}

/**
 * Resolves a path the model gave: relative to the first workspace folder, or absolute. The real
 * path (every symbolic link followed) must lie inside one of the folders. With `mayBeMissing`, a
 * path that does not exist yet is resolved through its nearest existing parent (for a new file).
 * Lot P9a (D-128): in a window of several folders, a short path is looked for in each of them
 * (`placeAmongFolders`), and refused when it exists in two.
 */
export async function resolvePath(
  fs: WorkspaceFs,
  roots: readonly string[],
  requested: string,
  mayBeMissing = false,
): Promise<ResolvedPath> {
  const folders = await realRoots(fs, roots);
  const first = folders[0];
  if (first === undefined) {
    throw new WorkspaceError("no_workspace");
  }
  const wanted = requested.trim();
  if (wanted.length > MAX_PATH_CHARS || wanted.includes("\0")) {
    throw new WorkspaceError("invalid_path");
  }
  // Lot P4b (finding F2 of `docs/SECURITY.md`): a device path (`\\?\`, `\\.\`) is refused, and a
  // path is compared with the folders by name before any disk access, so that a network path
  // (`\\host\share`) outside them never makes the system open a connection to that host.
  if (DEVICE_PATH.test(wanted)) {
    throw new WorkspaceError("invalid_path");
  }
  let candidate = path.isAbsolute(wanted) ? path.resolve(wanted) : path.resolve(first, wanted);
  if (!path.isAbsolute(wanted) && roots.length > 1 && path.normalize(wanted) !== ".") {
    candidate = (await placeAmongFolders(fs, roots, wanted)) ?? candidate;
  }
  const named = [...roots.map((root) => path.resolve(root)), ...folders];
  if (!named.some((root) => insideByName(root, candidate))) {
    throw new WorkspaceError("outside_workspace");
  }
  let absolute: string;
  let exists = true;
  try {
    absolute = await fs.realpath(candidate);
  } catch {
    if (!mayBeMissing) {
      // A missing path inside the workspace is "not found"; outside it, the answer is the same
      // refusal as for an existing one, so the model learns nothing about the rest of the disk.
      // Compared as the system compares names (`path.relative`): nothing is read on this answer.
      throw new WorkspaceError(
        folders.some((root) => inside(root, path.resolve(root, path.relative(root, candidate))))
          ? "not_found"
          : "outside_workspace",
      );
    }
    exists = false;
    absolute = await missingPath(fs, candidate);
  }
  const root = folders.find((folder) => inside(folder, absolute));
  if (root === undefined) {
    throw new WorkspaceError("outside_workspace");
  }
  return { absolute, display: displayOf(root, absolute), exists };
}

/** The real path of a file that does not exist yet: its nearest existing parent, resolved. */
async function missingPath(fs: WorkspaceFs, candidate: string): Promise<string> {
  const rest: string[] = [];
  let current = candidate;
  for (;;) {
    const parent = path.dirname(current);
    rest.unshift(path.basename(current));
    if (parent === current) {
      throw new WorkspaceError("outside_workspace");
    }
    try {
      return path.join(await fs.realpath(parent), ...rest);
    } catch {
      current = parent;
    }
  }
}

/** A NUL byte in the first bytes, or bytes that are not UTF-8, make a file binary. */
export function decodeText(bytes: Uint8Array): string {
  return decodeFile(bytes).text;
}

/**
 * Lot P8e (D-099): a file's text and encoding, by the rule the file system allows
 * (`WorkspaceFs.fallbackEncoding`); without it, UTF-8 only. Not text: `binary`.
 */
export function decodeFile(bytes: Uint8Array, fs?: WorkspaceFs): DecodedText {
  const others = fs?.fallbackEncoding !== undefined;
  const decoded = decodeBytes(bytes, others, others ? fs?.fallbackEncoding?.() : undefined);
  if (decoded === undefined) {
    throw new WorkspaceError("binary");
  }
  return decoded;
}

/** The text of a file inside the workspace: refused when too large or binary, before any use. */
export async function readWorkspaceText(
  fs: WorkspaceFs,
  absolute: string,
): Promise<{ text: string; size: number; encoding: DecodedText["encoding"] }> {
  let stat: FileStat;
  try {
    stat = await fs.stat(absolute);
  } catch {
    throw new WorkspaceError("not_found");
  }
  if (stat.kind !== "file") {
    throw new WorkspaceError("not_a_file");
  }
  if (stat.size > MAX_FILE_BYTES) {
    throw new WorkspaceError("too_large");
  }
  let bytes: Uint8Array;
  try {
    bytes = await fs.readFile(absolute);
  } catch {
    throw new WorkspaceError("unreadable");
  }
  if (bytes.length > MAX_FILE_BYTES) {
    throw new WorkspaceError("too_large");
  }
  const { text, encoding } = decodeFile(bytes, fs);
  return { text, size: bytes.length, encoding };
}

/**
 * The four image types the server accepts (docs/IDE-CONTRACT.md section 3), and the file name
 * ending each one is saved with. An image's type is always read from its first bytes
 * (`imageTypeOf`), never from a file name or from what the webview says.
 */
export const IMAGE_MEDIA_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;
export type ImageMediaType = (typeof IMAGE_MEDIA_TYPES)[number];
export const IMAGE_EXTENSIONS: Readonly<Record<ImageMediaType, string>> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};
/** The largest image, decoded: the contract's default `IDE_MAX_IMAGE_BYTES` (8 MiB). */
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export function isImageMediaType(value: unknown): value is ImageMediaType {
  return typeof value === "string" && (IMAGE_MEDIA_TYPES as readonly string[]).includes(value);
}

function startsWith(bytes: Uint8Array, at: number, expected: readonly number[]): boolean {
  return expected.every((byte, offset) => bytes[at + offset] === byte);
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];
const GIF_SIGNATURE = [0x47, 0x49, 0x46, 0x38]; // "GIF8", then "7a" or "9a"
const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP = [0x57, 0x45, 0x42, 0x50];

/** The image type that a file's first bytes show, or `undefined` for anything else. */
export function imageTypeOf(bytes: Uint8Array): ImageMediaType | undefined {
  if (startsWith(bytes, 0, PNG_SIGNATURE)) {
    return "image/png";
  }
  if (startsWith(bytes, 0, JPEG_SIGNATURE)) {
    return "image/jpeg";
  }
  if (
    startsWith(bytes, 0, GIF_SIGNATURE) &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return "image/gif";
  }
  if (startsWith(bytes, 0, RIFF) && startsWith(bytes, 8, WEBP)) {
    return "image/webp";
  }
  return undefined;
}

export interface WorkspaceImage {
  display: string;
  mediaType: ImageMediaType;
  bytes: Uint8Array;
}

/**
 * An image file of the workspace (the tool `view_image`, Lot P2a): the path rules of every tool,
 * the size checked before reading, the type read from the first bytes.
 */
export async function readWorkspaceImage(
  fs: WorkspaceFs,
  roots: readonly string[],
  requested: string,
): Promise<WorkspaceImage> {
  const target = await resolvePath(fs, roots, requested);
  let stat: FileStat;
  try {
    stat = await fs.stat(target.absolute);
  } catch {
    throw new WorkspaceError("not_found");
  }
  if (stat.kind !== "file") {
    throw new WorkspaceError("not_a_file");
  }
  if (stat.size > MAX_IMAGE_BYTES) {
    throw new WorkspaceError("too_large");
  }
  let bytes: Uint8Array;
  try {
    bytes = await fs.readFile(target.absolute);
  } catch {
    throw new WorkspaceError("unreadable");
  }
  if (bytes.length > MAX_IMAGE_BYTES) {
    throw new WorkspaceError("too_large");
  }
  const mediaType = imageTypeOf(bytes);
  if (mediaType === undefined) {
    throw new WorkspaceError("not_an_image");
  }
  return { display: target.display, mediaType, bytes };
}

/** The lines of a text: a final line break does not make an empty last line. */
export function splitLines(text: string): string[] {
  if (text === "") {
    return [];
  }
  const lines = text.split(/\r?\n/);
  if (lines[lines.length - 1] === "") {
    lines.pop();
  }
  return lines;
}

export interface FileExcerpt {
  display: string;
  /** The lines, numbered from `from`, each `<number>\t<text>`. */
  numbered: string[];
  from: number;
  to: number;
  total: number;
  /** Whether lines after `to` exist. */
  more: boolean;
}

/**
 * Lines `start` to `end` of a file (1-based, inclusive), bounded in lines and characters.
 * `maxChars` (Lot P2b) lowers the character bound for a model with a small window; it never
 * raises it above `MAX_READ_CHARS`. A PDF or office document is refused before it is read.
 */
export async function readFileExcerpt(
  fs: WorkspaceFs,
  roots: readonly string[],
  requested: string,
  start?: number,
  end?: number,
  maxChars: number = MAX_READ_CHARS,
): Promise<FileExcerpt> {
  const target = await resolvePath(fs, roots, requested);
  if (isOfficeDocument(target.absolute)) {
    throw new WorkspaceError("desktop_document");
  }
  const { text } = await readWorkspaceText(fs, target.absolute);
  return excerptOf(target.display, splitLines(text), start, end, maxChars);
}

/**
 * Lines `start` to `end` of a text already split into lines, bounded as `readFileExcerpt` bounds a
 * file (Lot P2e: the text of a document read from the desktop application is cut the same way).
 */
export function excerptOf(
  display: string,
  lines: readonly string[],
  start?: number,
  end?: number,
  maxChars: number = MAX_READ_CHARS,
): FileExcerpt {
  const bound = Math.max(1, Math.min(MAX_READ_CHARS, Math.floor(maxChars)));
  const from = Math.max(1, start ?? 1);
  const last = Math.min(lines.length, end ?? Number.MAX_SAFE_INTEGER, from + MAX_READ_LINES - 1);
  const numbered: string[] = [];
  let chars = 0;
  let to = from - 1;
  for (let line = from; line <= last; line += 1) {
    const entry = `${line}\t${lines[line - 1] ?? ""}`;
    if (numbered.length > 0 && chars + entry.length > bound) {
      break;
    }
    numbered.push(entry.length > bound ? entry.slice(0, bound) : entry);
    chars += entry.length + 1;
    to = line;
  }
  return {
    display,
    numbered,
    from,
    to,
    total: lines.length,
    more: to < lines.length,
  };
}

export interface FolderListing {
  display: string;
  /** Folders first, then the rest, each sorted by name; a folder's name ends with `/`. */
  entries: string[];
  truncated: boolean;
}

function byName(a: DirEntry, b: DirEntry): number {
  return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
}

/** The entries of a folder inside the workspace, without `.git` and `node_modules`. */
export async function listFolder(
  fs: WorkspaceFs,
  roots: readonly string[],
  requested: string,
): Promise<FolderListing> {
  const target = await resolvePath(fs, roots, requested === "" ? "." : requested);
  const entries = await folderEntries(fs, target.absolute);
  const folders = entries.filter((entry) => entry.kind === "folder").sort(byName);
  const others = entries.filter((entry) => entry.kind !== "folder").sort(byName);
  const names = [...folders.map((entry) => `${entry.name}/`), ...others.map((entry) => entry.name)];
  return {
    display: target.display,
    entries: names.slice(0, MAX_LIST_ENTRIES),
    truncated: names.length > MAX_LIST_ENTRIES,
  };
}

async function folderEntries(fs: WorkspaceFs, absolute: string): Promise<DirEntry[]> {
  let stat: FileStat;
  try {
    stat = await fs.stat(absolute);
  } catch {
    throw new WorkspaceError("not_found");
  }
  if (stat.kind !== "folder") {
    throw new WorkspaceError("not_a_folder");
  }
  try {
    const entries = await fs.readDir(absolute);
    return entries.filter(
      (entry) => !(entry.kind === "folder" && SKIPPED_FOLDERS.includes(entry.name)),
    );
  } catch {
    throw new WorkspaceError("unreadable");
  }
}

/** One file met by a walk of the project. */
export interface WalkedFile {
  absolute: string;
  /** Relative to the workspace folder, with forward slashes (what the model reads). */
  display: string;
  /** Relative to the folder the walk started from (what a glob is matched against). */
  inner: string;
}

export interface Walk {
  files: WalkedFile[];
  /** False when the file limit or the time limit stopped the walk early. */
  complete: boolean;
}

/** The name of the ignore files a walk reads (Lot P2c). */
export const IGNORE_FILE = ".gitignore";

/** The rules of an ignore file at `folder`, or `undefined` when it has none or it cannot be read. */
async function ignoreFileAt(
  fs: WorkspaceFs,
  folder: string,
  base: string,
  name: string = IGNORE_FILE,
): Promise<IgnoreFile | undefined> {
  try {
    const { text } = await readWorkspaceText(fs, path.join(folder, name));
    return parseIgnoreFile(text, base);
  } catch {
    return undefined;
  }
}

/**
 * Every file below a folder (Lot P2c): breadth first, each folder's entries sorted by name, so the
 * order is stable and the shallow files come first. `.git`, `node_modules`, symbolic links and
 * whatever the project's `.gitignore` files (and `.git/info/exclude`) leave out are skipped; the
 * ignore files of the folders above the start, up to the workspace folder, apply too. A folder the
 * walk starts in is walked even when it is ignored itself: the model asked for it by name. Stops
 * after `limit` files or at `deadline` (a clock time in milliseconds), and says so.
 */
export async function walkFiles(
  fs: WorkspaceFs,
  root: string,
  top: string,
  limit: number,
  deadline: number,
  clock: () => number = Date.now,
): Promise<Walk> {
  const topDisplay = displayOf(root, top);
  const topPrefix = topDisplay === "." ? "" : topDisplay;
  const inherited: IgnoreFile[] = [];
  const exclude = await ignoreFileAt(fs, path.join(root, ".git", "info"), "", "exclude");
  if (exclude !== undefined) {
    inherited.push(exclude);
  }
  // The ignore files of the workspace folder and every folder down to the start, the start excluded.
  const parts = topPrefix === "" ? [] : topPrefix.split("/");
  for (let depth = 0; depth < parts.length; depth += 1) {
    const base = parts.slice(0, depth).join("/");
    const file = await ignoreFileAt(fs, path.join(root, ...parts.slice(0, depth)), base);
    if (file !== undefined) {
      inherited.push(file);
    }
  }
  const walk: Walk = { files: [], complete: true };
  const queue: { absolute: string; display: string; ignores: IgnoreFile[] }[] = [
    { absolute: top, display: topPrefix, ignores: inherited },
  ];
  while (queue.length > 0) {
    if (clock() > deadline) {
      walk.complete = false;
      return walk;
    }
    const folder = queue.shift() as (typeof queue)[number];
    let entries: DirEntry[];
    try {
      entries = (await fs.readDir(folder.absolute)).sort(byName);
    } catch {
      continue;
    }
    let ignores = folder.ignores;
    if (entries.some((entry) => entry.kind === "file" && entry.name === IGNORE_FILE)) {
      const own = await ignoreFileAt(fs, folder.absolute, folder.display);
      if (own !== undefined) {
        ignores = [...ignores, own];
      }
    }
    for (const entry of entries) {
      const display = folder.display === "" ? entry.name : `${folder.display}/${entry.name}`;
      if (entry.kind === "folder") {
        if (!SKIPPED_FOLDERS.includes(entry.name) && !isIgnored(ignores, display, true)) {
          queue.push({ absolute: path.join(folder.absolute, entry.name), display, ignores });
        }
      } else if (entry.kind === "file" && !isIgnored(ignores, display, false)) {
        if (walk.files.length >= limit) {
          walk.complete = false;
          return walk;
        }
        walk.files.push({
          absolute: path.join(folder.absolute, entry.name),
          display,
          inner: topPrefix === "" ? display : display.slice(topPrefix.length + 1),
        });
      }
    }
  }
  return walk;
}

/** The workspace folder that holds a resolved path. */
async function rootOf(
  fs: WorkspaceFs,
  roots: readonly string[],
  absolute: string,
): Promise<string> {
  const folders = await realRoots(fs, roots);
  return folders.find((folder) => inside(folder, absolute)) ?? absolute;
}

/** The kind of what a resolved path names, or `not_found`. */
async function kindAt(fs: WorkspaceFs, absolute: string): Promise<EntryKind> {
  try {
    return (await fs.stat(absolute)).kind;
  } catch {
    throw new WorkspaceError("not_found");
  }
}

export interface FoundFiles {
  /** The folder searched. */
  display: string;
  /** At most `MAX_FIND_RESULTS` paths, relative to the workspace folder, shallow ones first. */
  paths: string[];
  /** How many files matched in all (the walk may have stopped early: `complete`). */
  total: number;
  complete: boolean;
}

/**
 * The files whose path matches a glob (`find_files`, Lot P2c), below a folder, honouring the ignore
 * files. A glob without a slash matches a name in every folder. Case is ignored unless the glob
 * holds a capital letter. PDF and office documents are left out, as search leaves them out.
 */
export async function findFiles(
  fs: WorkspaceFs,
  roots: readonly string[],
  glob: string,
  requested: string,
  clock: () => number = Date.now,
): Promise<FoundFiles> {
  const pattern = compileGlob(glob, !hasCapital(glob));
  if (pattern === undefined) {
    throw new WorkspaceError("invalid_pattern");
  }
  const target = await resolvePath(fs, roots, requested === "" ? "." : requested);
  if ((await kindAt(fs, target.absolute)) !== "folder") {
    throw new WorkspaceError("not_a_folder");
  }
  const root = await rootOf(fs, roots, target.absolute);
  const walk = await walkFiles(
    fs,
    root,
    target.absolute,
    MAX_WALK_FILES,
    clock() + WALK_TIME_MS,
    clock,
  );
  const found: FoundFiles = {
    display: target.display,
    paths: [],
    total: 0,
    complete: walk.complete,
  };
  for (const file of walk.files) {
    if (!isOfficeDocument(file.inner) && pattern.test(file.inner)) {
      found.total += 1;
      if (found.paths.length < MAX_FIND_RESULTS) {
        found.paths.push(file.display);
      }
    }
  }
  return found;
}

export interface SearchLine {
  line: number;
  text: string;
}

export interface SearchMatch {
  display: string;
  line: number;
  text: string;
  /** The lines just before and after, when context lines were asked for (Lot P2c). */
  before?: SearchLine[];
  after?: SearchLine[];
}

/** A file that holds matches, in the files-only mode (Lot P2c). */
export interface SearchFile {
  display: string;
  count: number;
}

export interface SearchOutcome {
  display: string;
  matches: SearchMatch[];
  /** The files-only mode: each file that matches, with its count of matching lines. */
  files?: SearchFile[];
  /** More matches exist after this page, or a limit stopped the search before it ended. */
  truncated: boolean;
  filesSearched: number;
  /** The page given (from 1), and whether a next page has results. */
  page: number;
  more: boolean;
  /** Whether the file or time limit stopped the search before the last file. */
  stoppedEarly: boolean;
}

/** The options of a search (Lot P2c); every one is optional. */
export interface SearchOptions {
  /** The query is a regular expression, run by the linear-time engine of `patterns`. */
  regex?: boolean;
  /** List the matching files with their counts instead of the lines. */
  filesOnly?: boolean;
  /** Lines to show before and after each match, at most `MAX_CONTEXT_LINES`. */
  context?: number;
  /** Search only the files whose path matches this glob. */
  filePattern?: string;
  /** Which page of results, from 1. */
  page?: number;
  /** The clock, for the time limit (tests). */
  clock?: () => number;
}

function shown(line: string): string {
  const trimmed = line.trim();
  return trimmed.length > MAX_SEARCH_LINE_CHARS
    ? `${trimmed.slice(0, MAX_SEARCH_LINE_CHARS)}...`
    : trimmed;
}

/**
 * Searches the text files below a folder, or one file. The query is plain text unless `regex` is
 * set; case is ignored unless the query holds a capital letter (outside an escape such as `\W`).
 * The ignore files are honoured, symbolic links are not followed, and large, binary, unreadable,
 * PDF and office files are skipped. Results come a page at a time: `MAX_SEARCH_RESULTS` lines, or
 * `MAX_SEARCH_FILES_LISTED` files in the files-only mode.
 */
export async function searchText(
  fs: WorkspaceFs,
  roots: readonly string[],
  query: string,
  requested: string,
  options: SearchOptions = {},
): Promise<SearchOutcome> {
  const clock = options.clock ?? Date.now;
  const deadline = clock() + SEARCH_TIME_MS;
  const ignoreCase = !hasCapital(query);
  let matchLine: (line: string) => boolean;
  if (options.regex === true) {
    const compiled = compileRegex(query, ignoreCase);
    if (!compiled.ok) {
      throw new WorkspaceError("invalid_pattern");
    }
    matchLine = (line) => compiled.pattern.test(line);
  } else {
    const needle = ignoreCase ? query.toLowerCase() : query;
    matchLine = (line) => (ignoreCase ? line.toLowerCase() : line).includes(needle);
  }
  const filter =
    options.filePattern === undefined || options.filePattern.trim() === ""
      ? undefined
      : compileGlob(options.filePattern, !hasCapital(options.filePattern));
  if (
    options.filePattern !== undefined &&
    options.filePattern.trim() !== "" &&
    filter === undefined
  ) {
    throw new WorkspaceError("invalid_pattern");
  }
  const page = Math.max(1, Math.floor(options.page ?? 1));
  const context = Math.max(0, Math.min(MAX_CONTEXT_LINES, Math.floor(options.context ?? 0)));
  const filesOnly = options.filesOnly === true;
  const perPage = filesOnly ? MAX_SEARCH_FILES_LISTED : MAX_SEARCH_RESULTS;
  const skip = (page - 1) * perPage;

  const target = await resolvePath(fs, roots, requested === "" ? "." : requested);
  const root = await rootOf(fs, roots, target.absolute);
  const outcome: SearchOutcome = {
    display: target.display,
    matches: [],
    truncated: false,
    filesSearched: 0,
    page,
    more: false,
    stoppedEarly: false,
  };
  if (filesOnly) {
    outcome.files = [];
  }
  const kind = await kindAt(fs, target.absolute);
  let files: WalkedFile[];
  if (kind === "file") {
    files = [
      { absolute: target.absolute, display: target.display, inner: path.basename(target.absolute) },
    ];
  } else if (kind === "folder") {
    const walk = await walkFiles(fs, root, target.absolute, MAX_SEARCH_FILES, deadline, clock);
    files = walk.files;
    outcome.stoppedEarly = !walk.complete;
  } else {
    throw new WorkspaceError("not_a_folder");
  }
  let seen = 0;
  for (const file of files) {
    if (isOfficeDocument(file.absolute) || (filter !== undefined && !filter.test(file.inner))) {
      continue;
    }
    if (clock() > deadline) {
      outcome.stoppedEarly = true;
      break;
    }
    let text: string;
    try {
      text = (await readWorkspaceText(fs, file.absolute)).text;
    } catch {
      continue;
    }
    outcome.filesSearched += 1;
    const lines = splitLines(text);
    let count = 0;
    for (let index = 0; index < lines.length; index += 1) {
      if (!matchLine(lines[index] ?? "")) {
        continue;
      }
      count += 1;
      if (filesOnly) {
        continue;
      }
      seen += 1;
      if (seen <= skip) {
        continue;
      }
      if (outcome.matches.length >= perPage) {
        outcome.more = true;
        outcome.truncated = true;
        return outcome;
      }
      const match: SearchMatch = {
        display: file.display,
        line: index + 1,
        text: shown(lines[index] ?? ""),
      };
      if (context > 0) {
        match.before = [];
        match.after = [];
        for (let other = Math.max(0, index - context); other < index; other += 1) {
          match.before.push({ line: other + 1, text: shown(lines[other] ?? "") });
        }
        for (
          let other = index + 1;
          other <= Math.min(lines.length - 1, index + context);
          other += 1
        ) {
          match.after.push({ line: other + 1, text: shown(lines[other] ?? "") });
        }
      }
      outcome.matches.push(match);
    }
    if (filesOnly && count > 0) {
      seen += 1;
      if (seen > skip) {
        if ((outcome.files as SearchFile[]).length >= perPage) {
          outcome.more = true;
          outcome.truncated = true;
          return outcome;
        }
        (outcome.files as SearchFile[]).push({ display: file.display, count });
      }
    }
  }
  outcome.truncated = outcome.stoppedEarly;
  return outcome;
}

export type EditReason =
  "text_not_found" | "text_not_unique" | "file_missing" | "file_exists" | "no_change";

export type EditPlan =
  | {
      ok: true;
      kind: "create" | "edit";
      /** The file's text before and after the change. */
      before: string;
      after: string;
      /** Where `old_text` starts and ends in `before` (both 0 for a new file). */
      start: number;
      end: number;
    }
  | { ok: false; reason: EditReason };

/**
 * Plans the replacement of one exact, unique occurrence of `oldText`. `current` is the file's text,
 * or `undefined` when the file does not exist: then only an empty `oldText` is accepted, and the
 * file is created with `newText`. Nothing is written here.
 *
 * Lot R4 (D-149, step 4d): with `wholeFile`, an empty `oldText` on a file that exists replaces the
 * whole file by `newText`, as one change from its first character to its last.
 */
export function planEdit(
  current: string | undefined,
  oldText: string,
  newText: string,
  wholeFile = false,
): EditPlan {
  if (current === undefined) {
    return oldText === ""
      ? { ok: true, kind: "create", before: "", after: newText, start: 0, end: 0 }
      : { ok: false, reason: "file_missing" };
  }
  if (oldText === "") {
    if (current === "") {
      return { ok: true, kind: "edit", before: "", after: newText, start: 0, end: 0 };
    }
    if (!wholeFile) {
      return { ok: false, reason: "file_exists" };
    }
    return current === newText
      ? { ok: false, reason: "no_change" }
      : { ok: true, kind: "edit", before: current, after: newText, start: 0, end: current.length };
  }
  if (oldText === newText) {
    return { ok: false, reason: "no_change" };
  }
  const start = current.indexOf(oldText);
  if (start < 0) {
    return { ok: false, reason: "text_not_found" };
  }
  if (current.indexOf(oldText, start + 1) >= 0) {
    return { ok: false, reason: "text_not_unique" };
  }
  const end = start + oldText.length;
  return {
    ok: true,
    kind: "edit",
    before: current,
    after: current.slice(0, start) + newText + current.slice(end),
    start,
    end,
  };
}
