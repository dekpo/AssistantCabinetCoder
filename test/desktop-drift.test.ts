/**
 * Lot P4c (D-067): a drift test of the desktop application's index layout. When the desktop's
 * repository is next to this one (`../AssistantCabinetDesktop`, as the contract guard finds the
 * server's), it reads the desktop's files as they are on disk (read only, no process started) and
 * checks that what the extension's reader relies on is still there: every column of
 * `desktop.REQUIRED_COLUMNS` in its table, the text version 1, the settings fields `workFolder`,
 * `dataFolder` and `locale`, the identifier `com.assistantcabinetai.desktop`, the read contract
 * file that lists them, and its version marker (`read_contract`, version 1). Skipped otherwise.
 *
 * A red result names the table and the column: it is a finding to bring to the owner, never a test
 * to edit (lesson 7).
 */
import { strict as assert } from "node:assert";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import * as path from "node:path";
import { describe, it } from "node:test";
import { DESKTOP_TEXT_VERSION, READ_CONTRACT_VERSION, REQUIRED_COLUMNS } from "../src/desktop";
import { DESKTOP_APP_IDENTIFIER } from "../src/platform";
import { ROOT } from "./support/repo";

const DESKTOP = path.resolve(ROOT, "..", "AssistantCabinetDesktop");
const TAURI = path.join(DESKTOP, "apps", "desktop", "src-tauri");
const CONTRACT = path.join(DESKTOP, "docs", "handoffs", "CODER-EXTENSION.md");

/** Every Rust source of the desktop's back end, read as text. */
function rustSources(folder: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      out.push(...rustSources(full));
    } else if (entry.name.endsWith(".rs")) {
      out.push(readFileSync(full, "utf8"));
    }
  }
  return out;
}

/**
 * The columns of each table as the desktop's code creates them: its `CREATE TABLE` statements and
 * the columns its migrations add (`ensure_column(connection, "table", "column", ...)`).
 */
function desktopColumns(sources: readonly string[]): Map<string, Set<string>> {
  const tables = new Map<string, Set<string>>();
  const add = (table: string, column: string): void => {
    const set = tables.get(table) ?? new Set<string>();
    set.add(column);
    tables.set(table, set);
  };
  for (const text of sources) {
    for (const match of text.matchAll(/CREATE TABLE IF NOT EXISTS (\w+) \(([\s\S]*?)\n\s*\);/g)) {
      const table = match[1] ?? "";
      for (const line of (match[2] ?? "").split("\n")) {
        const column = /^\s*([a-z_][a-z0-9_]*)\s+(TEXT|INTEGER|REAL|BLOB)\b/i.exec(line)?.[1];
        if (column !== undefined) {
          add(table, column);
        }
      }
    }
    for (const match of text.matchAll(/ensure_column\(\s*\w+,\s*"(\w+)",\s*"(\w+)"/g)) {
      add(match[1] ?? "", match[2] ?? "");
    }
  }
  return tables;
}

const present = existsSync(TAURI) && existsSync(CONTRACT);

describe("drift guard of the desktop application's index layout", () => {
  it("reads the columns of a CREATE TABLE and of a migration's added column", () => {
    const columns = desktopColumns([
      [
        'const SCHEMA: &str = "',
        "CREATE TABLE IF NOT EXISTS doc_text (",
        "    relative_path TEXT NOT NULL,",
        "    confidence REAL,",
        "    PRIMARY KEY (relative_path, page_number)",
        ");",
        '";',
        'Self::ensure_column(connection, "documents", "unreadable_reason", "TEXT")?;',
        "Self::ensure_column(",
        "    connection,",
        '    "doc_structure",',
        '    "chunker",',
        '    "INTEGER NOT NULL DEFAULT 1",',
        ")?;",
      ].join("\n"),
    ]);
    assert.deepEqual([...(columns.get("doc_text") ?? [])], ["relative_path", "confidence"]);
    assert.deepEqual([...(columns.get("documents") ?? [])], ["unreadable_reason"]);
    assert.deepEqual([...(columns.get("doc_structure") ?? [])], ["chunker"]);
  });

  it("finds every column the reader needs in the desktop's tables", (context) => {
    if (!present) {
      context.skip("the desktop repository is not next to this one");
      return;
    }
    const columns = desktopColumns(rustSources(path.join(TAURI, "src")));
    for (const [table, wanted] of Object.entries(REQUIRED_COLUMNS)) {
      const found = columns.get(table);
      assert.ok(found !== undefined, `the desktop no longer creates the table ${table}`);
      for (const column of wanted) {
        assert.ok(found.has(column), `the desktop's table ${table} has no column ${column}`);
      }
    }
  });

  it("keeps the text version, the settings fields and the identifier the reader uses", (context) => {
    if (!present) {
      context.skip("the desktop repository is not next to this one");
      return;
    }
    const reference = readFileSync(path.join(TAURI, "src", "reference_text", "mod.rs"), "utf8");
    const version = /pub const TEXT_VERSION: i64 = (\d+);/.exec(reference)?.[1];
    assert.equal(Number(version), DESKTOP_TEXT_VERSION, "the desktop's TEXT_VERSION changed");
    const settings = readFileSync(path.join(TAURI, "src", "settings.rs"), "utf8");
    const struct =
      /#\[serde\(rename_all = "camelCase", default\)\]\s*pub struct Settings \{([\s\S]*?)\n\}/.exec(
        settings,
      )?.[1];
    assert.ok(struct !== undefined, "the desktop's Settings is no longer read in camelCase");
    for (const field of ["work_folder", "data_folder", "locale"]) {
      assert.match(struct, new RegExp(`pub ${field}: Option<String>`), `settings field ${field}`);
    }
    const tauri = JSON.parse(readFileSync(path.join(TAURI, "tauri.conf.json"), "utf8")) as {
      identifier?: unknown;
    };
    assert.equal(tauri.identifier, DESKTOP_APP_IDENTIFIER, "the desktop's identifier changed");
  });

  it("finds the reader's tables, columns and origins in the desktop's read contract", (context) => {
    if (!present) {
      context.skip("the desktop repository is not next to this one");
      return;
    }
    const contract = readFileSync(CONTRACT, "utf8");
    assert.match(contract, /## 2\. Read contract, version 1/, "the read contract's version");
    for (const [table, wanted] of Object.entries(REQUIRED_COLUMNS)) {
      const row = contract.split("\n").find((line) => line.startsWith(`| \`${table}\` |`));
      assert.ok(row !== undefined, `the contract no longer lists the table ${table}`);
      for (const column of wanted) {
        assert.ok(row.includes(`\`${column}\``), `the contract's ${table} has no ${column}`);
      }
    }
    for (const origin of ["text_layer", "ocr", "drawing", "empty", "too_long", "engine_error"]) {
      assert.ok(contract.includes(`| \`${origin}\` |`), `the contract's origin ${origin}`);
    }
    for (const field of ["workFolder", "dataFolder", "locale"]) {
      assert.ok(contract.includes(`| \`${field}\` |`), `the contract's settings field ${field}`);
    }
  });

  // The desktop's lot that builds its marker was found in its working copy on 8 December 2026,
  // during Lot P4c: the reader reads the marker since (`desktop.readsContract`). This check accepts
  // the file before and after that lot, and once the marker is announced, checks its version.
  it("keeps the version marker the reader reads, at the version it knows (D-066 (7))", (context) => {
    if (!present) {
      context.skip("the desktop repository is not next to this one");
      return;
    }
    const contract = readFileSync(CONTRACT, "utf8");
    const section = /## 3\. The version marker \(([^)]*)\)/.exec(contract)?.[1];
    assert.ok(section !== undefined, "the contract no longer has its marker section");
    if (/not built yet/.test(section)) {
      // The desktop's file on disk may be older than its lot (its develop said so until the lot
      // that builds the marker is merged): the reader then finds no table and reads as before.
      return;
    }
    assert.match(
      section,
      /^built /,
      "the contract's marker section says neither built nor not built",
    );
    const store = readFileSync(path.join(TAURI, "src", "index_store.rs"), "utf8");
    const version = /pub const READ_CONTRACT_VERSION: i64 = (\d+);/.exec(store)?.[1];
    assert.equal(
      Number(version),
      READ_CONTRACT_VERSION,
      "the desktop raised READ_CONTRACT_VERSION: its index is now refused as desktop_layout",
    );
    const columns = desktopColumns(rustSources(path.join(TAURI, "src"))).get("read_contract");
    assert.ok(columns !== undefined, "the desktop no longer creates the table read_contract");
    for (const column of ["id", "version", "revision"]) {
      assert.ok(columns.has(column), `the desktop's table read_contract has no column ${column}`);
    }
  });
});
