/**
 * The desktop bridge (Lot P2e, D-042, D-059): the text, the sections and the workbook structure
 * that the desktop application of the same family already made from a PDF, an office document or
 * a workbook, read from that application's index file, **read only**.
 *
 * The desktop application always has priority (its `AGENTS.md`, D-042 (5)): the index is opened
 * read only, with no busy wait (a statement that meets the application's lock fails at once and
 * the call answers `desktop_busy`), never inside a transaction the extension opens, each statement
 * short (pages are read a few dozen at a time), and the connection is closed after each lookup.
 * Nothing here writes, and no text of a document, no path and no title reaches a log or an error
 * (the reasons are codes).
 *
 * A document is found **by the SHA-256 of its bytes**, the identity the desktop's own tables keep:
 * a copy of an analysed document inside the project is read like the original, and a changed file
 * never meets an old text. Only to explain a refusal is the file placed against the application's
 * folders (its `settings.json`: `workFolder` for documents, `dataFolder` for workbooks), with the
 * desktop's own key rule (`file_key.rs`): inside the folder of its family, the path inside it;
 * inside the other folder, `/<root>/<path>`; inside neither, outside.
 *
 * The tables read (desktop `index_store.rs`, `reference_text/store.rs`; checked on 4 December
 * 2026): `documents`, `doc_text` (text version 1), `doc_sections` and `tabular_inventories`. Their
 * columns are checked before any use; a layout this module does not know is refused
 * (`desktop_layout`), never guessed. Model-facing texts are built in `tools.ts`.
 */
import { createHash } from "node:crypto";
import { createReadStream, promises as nodeFs } from "node:fs";
import * as path from "node:path";
import type { DesktopPlaces } from "./platform";

/** The family of a file in the desktop application: read as a document, or as a workbook. */
export type DesktopFamily = "documents" | "data";

/** The endings the desktop application reads as documents (desktop `file_record.rs`). */
export const DESKTOP_DOCUMENT_EXTENSIONS: readonly string[] = [
  "pdf",
  "docx",
  "doc",
  "dot",
  "odt",
  "odp",
  "pptx",
  "ppt",
  "pps",
  "pot",
  "rtf",
];

/** The endings it reads as workbooks (CSV is plain text, which the coding tools read). */
export const DESKTOP_WORKBOOK_EXTENSIONS: readonly string[] = ["xlsx", "xls", "xlsm", "ods"];

/** The text version of `doc_text` this module reads (desktop `reference_text::TEXT_VERSION`). */
export const DESKTOP_TEXT_VERSION = 1;

/**
 * Lot P4c (D-066 (7)): the version of the desktop's read contract this module reads (the desktop's
 * `read_contract` table, `index_store::READ_CONTRACT_VERSION`, agreed on 8 December 2026). A higher
 * `revision` is additive and read as usual; a higher `version` is refused.
 */
export const READ_CONTRACT_VERSION = 1;

/** Under this OCR confidence a page is uncertain (desktop `reference_text::UNCERTAIN_BELOW`). */
export const UNCERTAIN_BELOW = 0.9;

/** Pages read by one statement, so that each read stays a few milliseconds. */
export const PAGES_PER_READ = 40;

/** The most characters of one document's text kept; the rest is said to be left out. */
export const MAX_DOCUMENT_CHARS = 8_000_000;

/** Documents whose text is kept in memory between calls (by SHA-256), so a long reading part by
 * part reads the index once. */
export const CACHED_DOCUMENTS = 4;

/** The largest file whose SHA-256 is computed (the desktop reads larger ones whole too). */
export const MAX_HASHED_BYTES = 1_000_000_000;

/** The oldest Node that opens a database read only without a flag (`readOnly` since 22.12). */
const MIN_NODE_MAJOR = 22;
const MIN_NODE_MINOR = 13;

/** Why a document is not read (logged as codes; the model's sentence is in `tools.ts`). */
export const DESKTOP_REASONS = [
  "desktop_busy",
  "desktop_outside",
  "desktop_not_analysed",
  "desktop_changed",
  "desktop_unreadable",
  "desktop_layout",
  "desktop_kind",
] as const;
export type DesktopReason = (typeof DESKTOP_REASONS)[number];

/** One page of a document's text, as the desktop application read it. */
export interface DesktopPage {
  page: number;
  /** The page number printed on the page, when the desktop found one that differs. */
  printed?: string;
  /**
   * How the text was obtained (the desktop's read contract, section 2.2): `text_layer`, `ocr`,
   * `drawing`, `empty`, `too_long`, `engine_error`; any other value is read from its text.
   */
  origin: string;
  /** The OCR's mean word confidence (0 to 1), when the desktop's engine read the page. */
  confidence?: number;
  markdown: string;
}

/** A section of a document (desktop `doc_sections`). */
export interface DesktopSection {
  level: number;
  title: string;
  firstPage: number;
  lastPage: number;
}

export interface DesktopText {
  kind: "text";
  pages: DesktopPage[];
  sections: DesktopSection[];
  /** Pages left out because the text passed `MAX_DOCUMENT_CHARS`. */
  pagesLeftOut: number;
}

/** A column of a workbook's sheet: its position from 1, name, type and unit; never a cell. */
export interface DesktopColumn {
  position: number;
  name: string;
  type: string;
  unit?: string;
}

export interface DesktopSheet {
  name: string;
  /** Data rows only (below the header when the desktop found one). */
  rows: number;
  columns: DesktopColumn[];
}

export interface DesktopWorkbook {
  kind: "workbook";
  sheets: DesktopSheet[];
}

export type DesktopLookup =
  | DesktopText
  | DesktopWorkbook
  | { kind: "refused"; reason: DesktopReason }
  /** No desktop application here (or no way to read its index): the plain refusal of P2b. */
  | { kind: "absent" };

/** What the tools ask the bridge. */
export interface DesktopBridge {
  /** The desktop's work on the file at this real, absolute path (inside the project). */
  lookUp(absolute: string): Promise<DesktopLookup>;
}

/** A row as `node:sqlite` returns it. */
export type Row = Record<string, unknown>;

/** The few calls this module makes on a database: one statement at a time, then close. */
export interface DesktopDatabase {
  all(sql: string, ...parameters: (string | number)[]): Row[];
  close(): void;
}

/** Opens the index read only, or throws (missing file, no `node:sqlite`, refused). */
export type DesktopOpener = (indexFile: string) => DesktopDatabase;

/** The file system calls of the bridge (real in the editor, a temporary folder in the tests). */
export interface DesktopFiles {
  exists(file: string): Promise<boolean>;
  readText(file: string): Promise<string>;
  realpath(file: string): Promise<string>;
  /** Size and modification time: they decide whether a computed SHA-256 is still the file's. */
  stamp(file: string): Promise<{ size: number; mtimeMs: number }>;
  sha256(file: string): Promise<string>;
}

/** A failure of one statement, kept as a code. */
export class DesktopError extends Error {
  constructor(readonly reason: "desktop_busy" | "desktop_layout" | "absent") {
    super(reason);
    this.name = "DesktopError";
  }
}

/** SQLite's codes for a lock held by another connection (`SQLITE_BUSY`, `SQLITE_LOCKED`). */
const BUSY_CODES = new Set([5, 6]);

/** Whether an error of `node:sqlite` means "the desktop holds the file right now". */
export function isBusyError(error: unknown): boolean {
  const code = (error as { errcode?: unknown } | null)?.errcode;
  // SQLite's extended codes keep the primary code in their low byte.
  return typeof code === "number" && BUSY_CODES.has(code & 0xff);
}

/** The family of a path by its ending, or `undefined` when the desktop reads no such file. */
export function familyOf(file: string): DesktopFamily | undefined {
  const ending = path.extname(file).slice(1).toLowerCase();
  if (DESKTOP_DOCUMENT_EXTENSIONS.includes(ending)) {
    return "documents";
  }
  if (DESKTOP_WORKBOOK_EXTENSIONS.includes(ending)) {
    return "data";
  }
  return undefined;
}

/** The desktop's folders, from its `settings.json` (`workFolder`, `dataFolder`), absolute. */
export interface DesktopFolders {
  documents?: string;
  data?: string;
}

/** The folders a settings text names; anything malformed names none. */
export function parseDesktopSettings(text: string): DesktopFolders {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return {};
  }
  if (typeof value !== "object" || value === null) {
    return {};
  }
  const record = value as Record<string, unknown>;
  const folders: DesktopFolders = {};
  const documents = record["workFolder"];
  const data = record["dataFolder"];
  if (typeof documents === "string" && documents.trim() !== "") {
    folders.documents = documents;
  }
  if (typeof data === "string" && data.trim() !== "") {
    folders.data = data;
  }
  return folders;
}

/** The parts of a path to compare, with the platform's case rule (desktop `work_folder.rs`). */
function partsOf(file: string, windows: boolean): string[] {
  const rooted = windows ? path.win32 : path.posix;
  const parts = rooted
    .normalize(file)
    .split(windows ? /[\\/]+/ : /\/+/)
    .filter((part) => part !== "");
  return windows ? parts.map((part) => part.toLowerCase()) : parts;
}

/** The plain names of `file` below `base`, or `undefined` when it is not inside it. */
function inside(base: string, file: string, windows: boolean): string | undefined {
  const baseParts = partsOf(base, windows);
  const fileParts = partsOf(file, windows);
  if (baseParts.length >= fileParts.length) {
    return undefined;
  }
  for (let index = 0; index < baseParts.length; index += 1) {
    if (baseParts[index] !== fileParts[index]) {
      return undefined;
    }
  }
  const names = (windows ? path.win32 : path.posix)
    .normalize(file)
    .split(windows ? /[\\/]+/ : /\/+/)
    .filter((part) => part !== "");
  return names.slice(baseParts.length).join("/");
}

/**
 * The desktop's key of a file (desktop `file_key.rs`): the path inside its family's own folder;
 * `/<root>/<path>` inside the other one; `undefined` inside neither.
 */
export function desktopKey(
  file: string,
  family: DesktopFamily,
  folders: DesktopFolders,
  windows: boolean,
): string | undefined {
  const other: DesktopFamily = family === "documents" ? "data" : "documents";
  const own = folders[family];
  if (own !== undefined) {
    const key = inside(own, file, windows);
    if (key !== undefined) {
      return key;
    }
  }
  const second = folders[other];
  if (second !== undefined) {
    const key = inside(second, file, windows);
    if (key !== undefined) {
      return `/${other}/${key}`;
    }
  }
  return undefined;
}

/** The columns each table must have for this module to read it. */
export const REQUIRED_COLUMNS: Readonly<Record<string, readonly string[]>> = {
  documents: ["relative_path", "sha256", "unreadable_reason"],
  doc_text: [
    "relative_path",
    "sha256",
    "text_version",
    "page_number",
    "origin",
    "confidence",
    "printed_label",
    "markdown",
  ],
  doc_sections: ["relative_path", "position", "level", "title", "first_page", "last_page"],
  tabular_inventories: ["relative_path", "workbook_id", "inventory_json"],
};

/** The tables a family needs (`doc_sections` is optional: a document may have none). */
const NEEDED_TABLES: Readonly<Record<DesktopFamily, readonly string[]>> = {
  documents: ["documents", "doc_text"],
  data: ["tabular_inventories"],
};

/**
 * Lot P4c: whether the index holds no such table at all. The desktop's read contract (section 2.1)
 * says an index last opened by an application older than a table has none, which means "not
 * analysed by a recent enough application", not a layout these tools cannot read.
 */
export function isMissingTable(database: DesktopDatabase, table: string): boolean {
  return database.all(`PRAGMA table_info(${table})`).length === 0;
}

/**
 * Lot P4c: whether the index's read contract marker (the desktop's contract, section 3) allows the
 * read: no `read_contract` table (an index from before the marker) or no row, yes, as before; a
 * `version` this module knows, yes, whatever the `revision`; a higher one, or a table it cannot
 * read, no.
 */
export function readsContract(database: DesktopDatabase): boolean {
  if (isMissingTable(database, "read_contract")) {
    return true;
  }
  const columns = new Set(
    database.all("PRAGMA table_info(read_contract)").map((row) => row["name"]),
  );
  if (!columns.has("id") || !columns.has("version")) {
    return false;
  }
  const row = database.all("SELECT version FROM read_contract WHERE id = 1")[0];
  if (row === undefined) {
    return true;
  }
  const version = row["version"];
  return typeof version === "number" && version === READ_CONTRACT_VERSION;
}

/** Which known tables hold every column this module reads; a table that lacks one is left out. */
export function knownTables(database: DesktopDatabase): Set<string> {
  const known = new Set<string>();
  for (const [table, columns] of Object.entries(REQUIRED_COLUMNS)) {
    const names = new Set(database.all(`PRAGMA table_info(${table})`).map((row) => row["name"]));
    if (columns.every((column) => names.has(column))) {
      known.add(table);
    }
  }
  return known;
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function whole(value: unknown): number | undefined {
  const number = typeof value === "bigint" ? Number(value) : value;
  return typeof number === "number" && Number.isInteger(number) ? number : undefined;
}

/** A page from a `doc_text` row; `undefined` when a column has an unexpected type. */
export function pageOf(row: Row): DesktopPage | undefined {
  const page = whole(row["page_number"]);
  if (page === undefined || typeof row["markdown"] !== "string") {
    return undefined;
  }
  const result: DesktopPage = { page, origin: text(row["origin"]), markdown: row["markdown"] };
  const printed = row["printed_label"];
  if (typeof printed === "string" && printed.trim() !== "" && printed.trim() !== String(page)) {
    result.printed = printed.trim();
  }
  const confidence = row["confidence"];
  if (typeof confidence === "number" && Number.isFinite(confidence)) {
    result.confidence = confidence;
  }
  return result;
}

/** A section from a `doc_sections` row; `undefined` when it is not well formed. */
export function sectionOf(row: Row): DesktopSection | undefined {
  const level = whole(row["level"]);
  const firstPage = whole(row["first_page"]);
  const lastPage = whole(row["last_page"]);
  const title = text(row["title"]).trim();
  if (level === undefined || firstPage === undefined || lastPage === undefined || title === "") {
    return undefined;
  }
  return { level, title, firstPage, lastPage: Math.max(firstPage, lastPage) };
}

function field(record: Record<string, unknown>, camel: string, snake: string): unknown {
  return record[camel] ?? record[snake];
}

/**
 * A workbook's structure from its `inventory_json` (desktop `tabular::inventory`): sheets, their
 * data rows and their columns (name, type, unit). Cells, distinct values and formulas are never
 * read. `undefined` when the text is not the shape this module knows.
 */
export function parseWorkbook(json: string): DesktopWorkbook | undefined {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return undefined;
  }
  const sheets = (value as { sheets?: unknown } | null)?.sheets;
  if (!Array.isArray(sheets)) {
    return undefined;
  }
  const result: DesktopSheet[] = [];
  for (const sheet of sheets) {
    if (typeof sheet !== "object" || sheet === null) {
      return undefined;
    }
    const record = sheet as Record<string, unknown>;
    const name = record["name"];
    const rows = whole(field(record, "rowCount", "row_count"));
    const columns = record["columns"];
    if (typeof name !== "string" || rows === undefined || !Array.isArray(columns)) {
      return undefined;
    }
    const list: DesktopColumn[] = [];
    for (const column of columns) {
      if (typeof column !== "object" || column === null) {
        return undefined;
      }
      const entry = column as Record<string, unknown>;
      const index = whole(entry["index"]);
      const columnName = entry["name"];
      const type = field(entry, "inferredType", "inferred_type");
      if (index === undefined || typeof columnName !== "string" || typeof type !== "string") {
        return undefined;
      }
      const item: DesktopColumn = { position: index + 1, name: columnName, type };
      const unit = entry["unit"];
      if (typeof unit === "string" && unit.trim() !== "") {
        item.unit = unit.trim();
      }
      list.push(item);
    }
    result.push({ name, rows, columns: list });
  }
  return { kind: "workbook", sheets: result };
}

/** Where the bridge finds the desktop application and how it reads (injected for the tests). */
export interface DesktopBridgeOptions {
  /** The desktop's files on this machine (`platform.desktopPlaces`); absent: no desktop here. */
  places: DesktopPlaces | undefined;
  /** Whether paths compare with Windows' rules (case ignored, either slash). */
  windows: boolean;
  open: DesktopOpener;
  files: DesktopFiles;
}

interface Fingerprint {
  size: number;
  mtimeMs: number;
  sha256: string;
}

/** The SHA-256 of a file, computed once per size and modification time (a few files kept). */
export class Fingerprints {
  private readonly known = new Map<string, Fingerprint>();

  constructor(private readonly files: Pick<DesktopFiles, "stamp" | "sha256">) {}

  async of(file: string): Promise<string | undefined> {
    const stamp = await this.files.stamp(file);
    if (stamp.size > MAX_HASHED_BYTES) {
      return undefined;
    }
    const kept = this.known.get(file);
    if (kept !== undefined && kept.size === stamp.size && kept.mtimeMs === stamp.mtimeMs) {
      return kept.sha256;
    }
    const sha256 = await this.files.sha256(file);
    this.known.delete(file);
    this.known.set(file, { ...stamp, sha256 });
    if (this.known.size > 64) {
      const oldest = this.known.keys().next().value;
      if (oldest !== undefined) {
        this.known.delete(oldest);
      }
    }
    return sha256;
  }
}

/** The bridge of the editor and of the tests. */
export function createDesktopBridge(options: DesktopBridgeOptions): DesktopBridge {
  const fingerprints = new Fingerprints(options.files);
  // A document's text by SHA-256: a long reading part by part reads the index once.
  const texts = new Map<string, DesktopText>();

  function remember(sha256: string, value: DesktopText): void {
    texts.delete(sha256);
    texts.set(sha256, value);
    while (texts.size > CACHED_DOCUMENTS) {
      const oldest = texts.keys().next().value;
      if (oldest === undefined) {
        break;
      }
      texts.delete(oldest);
    }
  }

  async function folders(): Promise<DesktopFolders> {
    const places = options.places;
    if (places === undefined) {
      return {};
    }
    let named: DesktopFolders;
    try {
      named = parseDesktopSettings(await options.files.readText(places.settingsFile));
    } catch {
      return {};
    }
    const real: DesktopFolders = {};
    for (const family of ["documents", "data"] as const) {
      const folder = named[family];
      if (folder !== undefined) {
        try {
          real[family] = await options.files.realpath(folder);
        } catch {
          real[family] = folder;
        }
      }
    }
    return real;
  }

  /** Why a file the index does not hold is not read: outside the folders, changed, or new. */
  async function whyMissing(
    database: DesktopDatabase,
    absolute: string,
    family: DesktopFamily,
  ): Promise<DesktopReason> {
    const key = desktopKey(absolute, family, await folders(), options.windows);
    if (key === undefined) {
      return "desktop_outside";
    }
    const table = family === "documents" ? "documents" : "tabular_inventories";
    const rows = database.all(
      `SELECT 1 AS known FROM ${table} WHERE relative_path = ? LIMIT 1`,
      key,
    );
    return rows.length > 0 ? "desktop_changed" : "desktop_not_analysed";
  }

  function readText(database: DesktopDatabase, key: string, sha256: string): DesktopText {
    const pages: DesktopPage[] = [];
    let chars = 0;
    let pagesLeftOut = 0;
    let after = Number.MIN_SAFE_INTEGER;
    for (;;) {
      const rows = database.all(
        "SELECT page_number, origin, confidence, printed_label, markdown FROM doc_text" +
          " WHERE relative_path = ? AND sha256 = ? AND page_number > ?" +
          " ORDER BY page_number LIMIT ?",
        key,
        sha256,
        after,
        PAGES_PER_READ,
      );
      for (const row of rows) {
        const page = pageOf(row);
        if (page === undefined) {
          throw new DesktopError("desktop_layout");
        }
        after = page.page;
        if (chars + page.markdown.length > MAX_DOCUMENT_CHARS && pages.length > 0) {
          pagesLeftOut += 1;
          continue;
        }
        chars += page.markdown.length;
        pages.push(page);
      }
      if (rows.length < PAGES_PER_READ) {
        break;
      }
    }
    return { kind: "text", pages, sections: [], pagesLeftOut };
  }

  function readSections(database: DesktopDatabase, key: string): DesktopSection[] {
    const sections: DesktopSection[] = [];
    for (const row of database.all(
      "SELECT level, title, first_page, last_page FROM doc_sections" +
        " WHERE relative_path = ? ORDER BY position",
      key,
    )) {
      const section = sectionOf(row);
      if (section !== undefined) {
        sections.push(section);
      }
    }
    return sections;
  }

  async function document(
    database: DesktopDatabase,
    tables: Set<string>,
    absolute: string,
    sha256: string,
  ): Promise<DesktopLookup> {
    const kept = texts.get(sha256);
    if (kept !== undefined) {
      return kept;
    }
    const known = database.all(
      "SELECT relative_path, unreadable_reason FROM documents WHERE sha256 = ? LIMIT 8",
      sha256,
    );
    let unreadable = false;
    let versionSeen: number | undefined;
    for (const row of known) {
      const key = row["relative_path"];
      if (typeof key !== "string") {
        continue;
      }
      if (row["unreadable_reason"] !== null && row["unreadable_reason"] !== undefined) {
        unreadable = true;
        continue;
      }
      const versions = database.all(
        "SELECT text_version FROM doc_text WHERE relative_path = ? AND sha256 = ? LIMIT 1",
        key,
        sha256,
      );
      const version = whole(versions[0]?.["text_version"]);
      if (version === undefined) {
        continue;
      }
      if (version !== DESKTOP_TEXT_VERSION) {
        versionSeen = version;
        continue;
      }
      const result = readText(database, key, sha256);
      if (tables.has("doc_sections")) {
        result.sections = readSections(database, key);
      }
      remember(sha256, result);
      return result;
    }
    if (versionSeen !== undefined) {
      return { kind: "refused", reason: "desktop_layout" };
    }
    if (unreadable) {
      return { kind: "refused", reason: "desktop_unreadable" };
    }
    if (known.length > 0) {
      // Analysed before the desktop kept a document's text: its next Analyse writes it.
      return { kind: "refused", reason: "desktop_not_analysed" };
    }
    return { kind: "refused", reason: await whyMissing(database, absolute, "documents") };
  }

  async function workbook(
    database: DesktopDatabase,
    absolute: string,
    sha256: string,
  ): Promise<DesktopLookup> {
    const rows = database.all(
      "SELECT inventory_json FROM tabular_inventories WHERE workbook_id = ? LIMIT 1",
      sha256,
    );
    const json = rows[0]?.["inventory_json"];
    if (typeof json === "string") {
      return parseWorkbook(json) ?? { kind: "refused", reason: "desktop_layout" };
    }
    return { kind: "refused", reason: await whyMissing(database, absolute, "data") };
  }

  return {
    async lookUp(absolute) {
      const places = options.places;
      if (places === undefined || !(await options.files.exists(places.indexFile))) {
        return { kind: "absent" };
      }
      const family = familyOf(absolute);
      if (family === undefined) {
        return { kind: "refused", reason: "desktop_kind" };
      }
      const sha256 = await fingerprints.of(absolute);
      if (sha256 === undefined) {
        return { kind: "refused", reason: "desktop_kind" };
      }
      if (family === "documents" && texts.has(sha256)) {
        return texts.get(sha256) as DesktopText;
      }
      let database: DesktopDatabase;
      try {
        database = options.open(places.indexFile);
      } catch (error) {
        return isBusyError(error)
          ? { kind: "refused", reason: "desktop_busy" }
          : { kind: "absent" };
      }
      try {
        const tables = knownTables(database);
        const unknown = NEEDED_TABLES[family].filter((table) => !tables.has(table));
        if (unknown.length > 0) {
          // Lot P4c: a table the index lacks entirely is "not analysed"; one that lacks a column
          // is a layout these tools do not read.
          return {
            kind: "refused",
            reason: unknown.every((table) => isMissingTable(database, table))
              ? "desktop_not_analysed"
              : "desktop_layout",
          };
        }
        // Lot P4c: the desktop's marker, behind the check of the tables (D-066 (7)).
        if (!readsContract(database)) {
          return { kind: "refused", reason: "desktop_layout" };
        }
        return family === "documents"
          ? await document(database, tables, absolute, sha256)
          : await workbook(database, absolute, sha256);
      } catch (error) {
        if (isBusyError(error)) {
          return { kind: "refused", reason: "desktop_busy" };
        }
        if (error instanceof DesktopError && error.reason !== "absent") {
          return { kind: "refused", reason: error.reason };
        }
        return { kind: "refused", reason: "desktop_layout" };
      } finally {
        try {
          database.close();
        } catch {
          // A connection that cannot close holds nothing the desktop waits for.
        }
      }
    },
  };
}

/** Whether this Node opens a database read only without a flag. */
export function nodeReadsSqlite(version: string): boolean {
  const [major, minor] = version.replace(/^v/, "").split(".").map(Number);
  if (major === undefined || minor === undefined || Number.isNaN(major) || Number.isNaN(minor)) {
    return false;
  }
  return major > MIN_NODE_MAJOR || (major === MIN_NODE_MAJOR && minor >= MIN_NODE_MINOR);
}

/**
 * `node:sqlite` through Node's own loader of built-in modules, so that it is never loaded at the
 * extension's start (an editor whose Node lacks it still starts). The only built-in loaded this
 * way (a test of `test/desktop.test.ts` keeps it so, beside the import guard).
 */
function builtinSqlite() {
  return process.getBuiltinModule("node:sqlite");
}

type SqliteModule = ReturnType<typeof builtinSqlite>;

let sqlite: SqliteModule | null | undefined;

/** `node:sqlite`, loaded at the first lookup; `null` when this Node does not have it. */
function loadSqlite(): SqliteModule | null {
  if (sqlite === undefined) {
    try {
      sqlite = nodeReadsSqlite(process.versions.node) ? (builtinSqlite() ?? null) : null;
    } catch {
      sqlite = null;
    }
  }
  return sqlite;
}

/**
 * The real opener: `node:sqlite`, read only, no busy wait. Every statement runs alone (SQLite's
 * own short read lock, released at its end); the bridge closes the connection after a lookup.
 */
export const openDesktopIndex: DesktopOpener = (indexFile) => {
  const module = loadSqlite();
  if (module === null) {
    throw new DesktopError("absent");
  }
  const database = new module.DatabaseSync(indexFile, { readOnly: true, timeout: 0 });
  return {
    all: (sql, ...parameters) => database.prepare(sql).all(...parameters) as Row[],
    close: () => database.close(),
  };
};

/** The SHA-256 of a file's bytes, read as a stream (lowercase hex, as the desktop writes it). */
async function sha256Of(file: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) {
    hash.update(chunk as Buffer);
  }
  return hash.digest("hex");
}

/** The real file system calls, read only. */
export const nodeDesktopFiles: DesktopFiles = {
  exists: async (file) => {
    try {
      return (await nodeFs.stat(file)).isFile();
    } catch {
      return false;
    }
  },
  readText: (file) => nodeFs.readFile(file, "utf8"),
  realpath: (file) => nodeFs.realpath(file),
  stamp: async (file) => {
    const stat = await nodeFs.stat(file);
    return { size: stat.size, mtimeMs: stat.mtimeMs };
  },
  sha256: sha256Of,
};
