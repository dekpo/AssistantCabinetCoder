/**
 * A desktop application's folder for the tests and the bench (Lot P2e): its `settings.json` and an
 * `index.sqlite3` built here with the desktop's real table shapes (copied from its
 * `index_store.rs`, `reference_text/store.rs` and `whole_document/store.rs` on 4 December 2026).
 * No real index is ever read by a test. Only this helper writes the database; the bridge under
 * test opens it read only. It imports nothing of `src/`, so the bench that uses it also builds on
 * the code before Lot P2e (the measure "before").
 */
import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import * as path from "node:path";
import { DatabaseSync } from "node:sqlite";

/** The desktop's two files (the shape of `platform.DesktopPlaces`). */
export interface DesktopPlaces {
  indexFile: string;
  settingsFile: string;
}

/** The desktop's tables, as its migrations leave them (the columns added later included). */
export const DESKTOP_SCHEMA = `
CREATE TABLE IF NOT EXISTS documents (
    relative_path TEXT PRIMARY KEY,
    sha256 TEXT NOT NULL,
    empty INTEGER NOT NULL DEFAULT 0,
    ocr_engine TEXT,
    ocr_engine_version TEXT,
    unreadable_reason TEXT,
    unreadable_version INTEGER
);
CREATE TABLE IF NOT EXISTS chunks (
    chunk_id TEXT PRIMARY KEY,
    relative_path TEXT NOT NULL,
    page_number INTEGER NOT NULL,
    section INTEGER NOT NULL,
    text TEXT NOT NULL,
    embedding BLOB,
    origin TEXT NOT NULL DEFAULT 'text_layer',
    confidence REAL
);
CREATE TABLE IF NOT EXISTS tabular_inventories (
    relative_path TEXT PRIMARY KEY,
    workbook_id TEXT NOT NULL,
    inventory_json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS tabular_inventories_by_hash ON tabular_inventories (workbook_id);
CREATE TABLE IF NOT EXISTS tabular_workbooks (
    workbook_id TEXT PRIMARY KEY,
    workbook_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS document_cards (
    relative_path TEXT PRIMARY KEY,
    sha256 TEXT NOT NULL,
    version INTEGER NOT NULL,
    text TEXT NOT NULL,
    embedding BLOB
);
CREATE TABLE IF NOT EXISTS whole_document_parts (
    relative_path TEXT NOT NULL,
    sha256 TEXT NOT NULL,
    plan_key TEXT NOT NULL,
    part INTEGER NOT NULL,
    first_page INTEGER NOT NULL,
    last_page INTEGER NOT NULL,
    titles TEXT NOT NULL,
    status TEXT NOT NULL,
    summary TEXT NOT NULL,
    model_alias TEXT NOT NULL,
    written_at INTEGER NOT NULL,
    seconds REAL NOT NULL,
    PRIMARY KEY (relative_path, sha256, plan_key, part)
);
CREATE TABLE IF NOT EXISTS doc_text (
    relative_path TEXT NOT NULL,
    sha256 TEXT NOT NULL,
    text_version INTEGER NOT NULL,
    ocr_pipeline INTEGER NOT NULL,
    page_number INTEGER NOT NULL,
    origin TEXT NOT NULL,
    reader TEXT NOT NULL,
    confidence REAL,
    printed_label TEXT,
    markdown TEXT NOT NULL,
    PRIMARY KEY (relative_path, page_number)
);
CREATE TABLE IF NOT EXISTS doc_text_anchors (
    relative_path TEXT NOT NULL,
    position INTEGER NOT NULL,
    page_number INTEGER NOT NULL,
    paragraph INTEGER NOT NULL,
    located INTEGER NOT NULL,
    PRIMARY KEY (relative_path, position)
);
CREATE TABLE IF NOT EXISTS doc_text_written (
    relative_path TEXT PRIMARY KEY,
    written_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS doc_structure (
    relative_path TEXT PRIMARY KEY,
    version INTEGER NOT NULL,
    chunker INTEGER NOT NULL DEFAULT 1,
    method TEXT NOT NULL DEFAULT '',
    confidence TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS doc_sections (
    relative_path TEXT NOT NULL,
    position INTEGER NOT NULL,
    parent INTEGER,
    level INTEGER NOT NULL,
    title TEXT NOT NULL,
    first_page INTEGER NOT NULL,
    last_page INTEGER NOT NULL,
    source TEXT NOT NULL,
    PRIMARY KEY (relative_path, position)
);
`;

export function sha256Hex(bytes: string | Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export interface PageRow {
  markdown: string;
  origin?: string;
  confidence?: number;
  printed?: string;
}

export interface SectionRow {
  level: number;
  title: string;
  firstPage: number;
  lastPage: number;
}

/** A desktop folder in `parent`: `desktop/` (settings and index), `Documents/`, `Data/`. */
export interface FakeDesktop {
  places: DesktopPlaces;
  documents: string;
  data: string;
  /** The writable connection of the test (the desktop's own role). */
  db: DatabaseSync;
  close(): void;
}

export async function createFakeDesktop(parent: string): Promise<FakeDesktop> {
  const folder = path.join(parent, "desktop");
  const documents = path.join(parent, "Documents");
  const data = path.join(parent, "Data");
  for (const made of [folder, documents, data]) {
    await fs.mkdir(made, { recursive: true });
  }
  const places: DesktopPlaces = {
    indexFile: path.join(folder, "index.sqlite3"),
    settingsFile: path.join(folder, "settings.json"),
  };
  await fs.writeFile(
    places.settingsFile,
    JSON.stringify({ workFolder: documents, dataFolder: data, locale: "en-GB" }),
  );
  const db = new DatabaseSync(places.indexFile);
  db.exec(DESKTOP_SCHEMA);
  return { places, documents, data, db, close: () => db.close() };
}

/** The rows the desktop's Analyse writes for a document it read. */
export function addDocument(
  desktop: FakeDesktop,
  key: string,
  sha256: string,
  pages: readonly PageRow[],
  sections: readonly SectionRow[] = [],
  textVersion = 1,
): void {
  const { db } = desktop;
  db.prepare("INSERT OR REPLACE INTO documents (relative_path, sha256) VALUES (?, ?)").run(
    key,
    sha256,
  );
  const page = db.prepare(
    "INSERT OR REPLACE INTO doc_text (relative_path, sha256, text_version, ocr_pipeline," +
      " page_number, origin, reader, confidence, printed_label, markdown)" +
      " VALUES (?, ?, ?, 3, ?, ?, 'native', ?, ?, ?)",
  );
  pages.forEach((row, index) => {
    page.run(
      key,
      sha256,
      textVersion,
      index + 1,
      row.origin ?? "text_layer",
      row.confidence ?? null,
      row.printed ?? null,
      row.markdown,
    );
  });
  const section = db.prepare(
    "INSERT OR REPLACE INTO doc_sections (relative_path, position, parent, level, title," +
      " first_page, last_page, source) VALUES (?, ?, NULL, ?, ?, ?, ?, 'outline')",
  );
  sections.forEach((row, index) => {
    section.run(key, index, row.level, row.title, row.firstPage, row.lastPage);
  });
}

/** A workbook's inventory, as the desktop's Analyse stores it (structure only). */
export function addWorkbook(
  desktop: FakeDesktop,
  key: string,
  sha256: string,
  inventory: unknown,
): void {
  desktop.db
    .prepare(
      "INSERT OR REPLACE INTO tabular_inventories (relative_path, workbook_id, inventory_json)" +
        " VALUES (?, ?, ?)",
    )
    .run(key, sha256, JSON.stringify(inventory));
}

/** A workbook inventory of one sheet, in the desktop's own JSON shape (camelCase). */
export function sampleInventory(key: string, sha256: string): unknown {
  return {
    workbookId: sha256,
    relativePath: key,
    format: "xlsx",
    sheets: [
      {
        name: "Orders",
        headerRow: 0,
        rowCount: 1250,
        columnCount: 3,
        columns: [
          { name: "Date", index: 0, inferredType: "date", hasFormulas: false },
          { name: "Amount", index: 1, inferredType: "numeric", hasFormulas: false, unit: "EUR" },
          { name: "Region", index: 2, inferredType: "categorical", hasFormulas: false },
        ],
        hasFormulas: false,
        formulaCells: 0,
      },
    ],
    facts: {},
    layoutVersion: 2,
  };
}
