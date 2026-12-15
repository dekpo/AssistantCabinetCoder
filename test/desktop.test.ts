/**
 * The desktop bridge (Lot P2e, D-042, D-059): where the desktop application's files are, the key
 * rule of its folders, a document found by the SHA-256 of its bytes, its text and sections read
 * from a temporary index with the desktop's real table shapes, workbooks by their structure only,
 * every refusal (outside, not analysed, changed, unreadable, another layout, a kind it does not
 * read, busy), the desktop's priority (no wait, no write, nothing left open), `read_file` and
 * `outline` on documents, and the privacy of the log. No real index is read.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, before, describe, it } from "node:test";
import {
  CACHED_DOCUMENTS,
  DESKTOP_REASONS,
  PAGES_PER_READ,
  createDesktopBridge,
  desktopKey,
  familyOf,
  isBusyError,
  nodeDesktopFiles,
  nodeReadsSqlite,
  openDesktopIndex,
  pageOf,
  parseDesktopSettings,
  parseWorkbook,
  sectionOf,
  type DesktopBridge,
  type DesktopOpener,
} from "../src/desktop";
import { LOG_TOOL_REASONS, LOG_TOOL_SOURCES, formatCallLine, type CallRecord } from "../src/log";
import { TOOL_NOTES } from "../src/messages";
import { DESKTOP_APP_IDENTIFIER, desktopPlaces } from "../src/platform";
import type { HostMessage } from "../src/protocol";
import {
  ChatSession,
  type SessionHost,
  type SessionResolution,
  type SessionWorkspace,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import { documentLines, runToolCall, type ToolDeps } from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { checkDocumentAnswer, writeDocumentProject } from "./bench/document-task";
import { startStub, type Stub } from "./stub-gateway/stub";
import {
  addDocument,
  addWorkbook,
  createFakeDesktop,
  sampleInventory,
  sha256Hex,
  type FakeDesktop,
} from "./support/desktop-index";
import { listFiles, readText } from "./support/repo";

/** The bridge of the editor over a fake desktop, with an opener the test may wrap. */
function bridgeOver(desktop: FakeDesktop, open: DesktopOpener = openDesktopIndex): DesktopBridge {
  return createDesktopBridge({
    places: desktop.places,
    windows: process.platform === "win32",
    open,
    files: nodeDesktopFiles,
  });
}

let parent: string;
let project: string;
let desktop: FakeDesktop;

/** The bytes of the test's files: any bytes do, the bridge only hashes them. */
const SPEC_BYTES = "%PDF-1.7 a specification of the protocol";
const SCAN_BYTES = "%PDF-1.7 a scanned letter";
const ORDERS_BYTES = "PK a workbook of orders";
const SECRET = "SECRET-desktop-text-5f1c";

const SPEC_PAGES = [
  { markdown: "# Protocol\n\nThis document defines the protocol." },
  { markdown: "## Limits\n\nThe maximum message size is 64 KiB.", printed: "ii" },
  { markdown: `## Retries\n\nA client retries three times, waiting 2 seconds. ${SECRET}` },
];

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-desktop-")));
  project = path.join(parent, "project");
  await fs.mkdir(path.join(project, "docs"), { recursive: true });
  desktop = await createFakeDesktop(parent);
  // A document analysed in the desktop's folder, and its copy inside the project.
  await fs.writeFile(path.join(desktop.documents, "spec.pdf"), SPEC_BYTES);
  await fs.writeFile(path.join(project, "docs", "spec.pdf"), SPEC_BYTES);
  addDocument(desktop, "spec.pdf", sha256Hex(SPEC_BYTES), SPEC_PAGES, [
    { level: 1, title: "Protocol", firstPage: 1, lastPage: 3 },
    { level: 2, title: "Limits", firstPage: 2, lastPage: 2 },
    { level: 2, title: "Retries", firstPage: 3, lastPage: 3 },
  ]);
  // A scan, without sections.
  await fs.writeFile(path.join(project, "scan.pdf"), SCAN_BYTES);
  addDocument(desktop, "letters/scan.pdf", sha256Hex(SCAN_BYTES), [
    { markdown: "Dear reader,", origin: "ocr", confidence: 0.97 },
    { markdown: "Kind regards", origin: "ocr", confidence: 0.5 },
  ]);
  // A workbook in the data folder, and its copy in the project.
  await fs.writeFile(path.join(project, "orders.xlsx"), ORDERS_BYTES);
  addWorkbook(
    desktop,
    "orders.xlsx",
    sha256Hex(ORDERS_BYTES),
    sampleInventory("orders.xlsx", sha256Hex(ORDERS_BYTES)),
  );
});

after(async () => {
  desktop.close();
  closeAgents();
  await fs.rm(parent, { recursive: true, force: true });
});

function deps(bridge: DesktopBridge | undefined, extra: Partial<ToolDeps> = {}): ToolDeps {
  return {
    fs: nodeWorkspaceFs,
    roots: [project],
    proposeEdit: () => Promise.resolve("rejected"),
    ...(bridge === undefined ? {} : { desktop: bridge }),
    ...extra,
  };
}

/** An opener that counts its connections and statements. */
function counting(): { open: DesktopOpener; opened: number; statements: number; open_: number } {
  const counter = { opened: 0, statements: 0, open_: 0 };
  const open: DesktopOpener = (file) => {
    const database = openDesktopIndex(file);
    counter.opened += 1;
    counter.open_ += 1;
    return {
      all: (sql, ...parameters) => {
        counter.statements += 1;
        return database.all(sql, ...parameters);
      },
      close: () => {
        counter.open_ -= 1;
        database.close();
      },
    };
  };
  return Object.assign(counter, { open });
}

describe("where the desktop application keeps its files", () => {
  it("names the index and the settings on macOS and Windows, and nothing elsewhere", () => {
    assert.deepEqual(desktopPlaces("darwin", { HOME: "/Users/someone" }), {
      indexFile: `/Users/someone/Library/Application Support/${DESKTOP_APP_IDENTIFIER}/index.sqlite3`,
      settingsFile: `/Users/someone/Library/Application Support/${DESKTOP_APP_IDENTIFIER}/settings.json`,
    });
    assert.deepEqual(
      desktopPlaces("win32", {
        LOCALAPPDATA: "C:\\Users\\someone\\AppData\\Local",
        APPDATA: "C:\\Users\\someone\\AppData\\Roaming",
      }),
      {
        indexFile: `C:\\Users\\someone\\AppData\\Local\\${DESKTOP_APP_IDENTIFIER}\\index.sqlite3`,
        settingsFile: `C:\\Users\\someone\\AppData\\Roaming\\${DESKTOP_APP_IDENTIFIER}\\settings.json`,
      },
    );
    assert.equal(desktopPlaces("darwin", {}), undefined);
    assert.equal(desktopPlaces("darwin", { HOME: "relative" }), undefined);
    assert.equal(desktopPlaces("win32", { APPDATA: "C:\\x" }), undefined);
    assert.equal(desktopPlaces("linux", { HOME: "/home/someone" }), undefined);
  });

  it("reads the two folders of its settings, and nothing from a malformed file", () => {
    assert.deepEqual(parseDesktopSettings('{"workFolder":"/d","dataFolder":"/x","locale":"fr"}'), {
      documents: "/d",
      data: "/x",
    });
    assert.deepEqual(parseDesktopSettings('{"workFolder":null,"dataFolder":" "}'), {});
    assert.deepEqual(parseDesktopSettings("not json"), {});
    assert.deepEqual(parseDesktopSettings("[1]"), {});
  });
});

describe("the desktop's key of a file", () => {
  const folders = { documents: "/u/Documents", data: "/u/Data" };

  it("follows the desktop's rule: own folder, then the other one as /root/path, else none", () => {
    assert.equal(desktopKey("/u/Documents/a/b.pdf", "documents", folders, false), "a/b.pdf");
    assert.equal(desktopKey("/u/Data/b.pdf", "documents", folders, false), "/data/b.pdf");
    assert.equal(desktopKey("/u/Data/t.xlsx", "data", folders, false), "t.xlsx");
    assert.equal(desktopKey("/u/Documents/t.xlsx", "data", folders, false), "/documents/t.xlsx");
    assert.equal(desktopKey("/u/Documents2/a.pdf", "documents", folders, false), undefined);
    assert.equal(desktopKey("/u/Documents", "documents", folders, false), undefined);
    assert.equal(desktopKey("/elsewhere/a.pdf", "documents", {}, false), undefined);
  });

  it("ignores case and either slash on Windows, and keeps the file's own names", () => {
    const windows = { documents: "C:\\Users\\Me\\Docs" };
    assert.equal(
      desktopKey("c:\\users\\me\\docs\\Sub\\A.pdf", "documents", windows, true),
      "Sub/A.pdf",
    );
    assert.equal(desktopKey("C:/Users/Me/Docs/A.pdf", "documents", windows, true), "A.pdf");
    assert.equal(desktopKey("/u/documents/a.pdf", "documents", folders, false), undefined);
  });

  it("tells documents from workbooks by their ending, as the desktop reads them", () => {
    assert.equal(familyOf("a.PDF"), "documents");
    assert.equal(familyOf("a.docx"), "documents");
    assert.equal(familyOf("a.xlsx"), "data");
    assert.equal(familyOf("a.ods"), "data");
    assert.equal(familyOf("a.xlsb"), undefined);
    assert.equal(familyOf("a.pptm"), undefined);
  });
});

describe("the rows of the desktop's tables", () => {
  it("reads pages and sections, and refuses a malformed row", () => {
    assert.deepEqual(
      pageOf({
        page_number: 2,
        origin: "ocr",
        confidence: 0.5,
        printed_label: "ii",
        markdown: "x",
      }),
      { page: 2, origin: "ocr", confidence: 0.5, printed: "ii", markdown: "x" },
    );
    assert.deepEqual(
      pageOf({ page_number: 3, origin: "text_layer", printed_label: "3", markdown: "" }),
      { page: 3, origin: "text_layer", markdown: "" },
    );
    assert.equal(pageOf({ page_number: "3", markdown: "x" }), undefined);
    assert.deepEqual(sectionOf({ level: 1, title: " A ", first_page: 4, last_page: 2 }), {
      level: 1,
      title: "A",
      firstPage: 4,
      lastPage: 4,
    });
    assert.equal(sectionOf({ level: 1, title: "", first_page: 1, last_page: 1 }), undefined);
  });

  it("reads a workbook's structure only, and refuses a shape it does not know", () => {
    const workbook = parseWorkbook(JSON.stringify(sampleInventory("o.xlsx", "h")));
    assert.deepEqual(workbook, {
      kind: "workbook",
      sheets: [
        {
          name: "Orders",
          rows: 1250,
          columns: [
            { position: 1, name: "Date", type: "date" },
            { position: 2, name: "Amount", type: "numeric", unit: "EUR" },
            { position: 3, name: "Region", type: "categorical" },
          ],
        },
      ],
    });
    assert.equal(parseWorkbook("{}"), undefined);
    assert.equal(parseWorkbook('{"sheets":[{"name":"A"}]}'), undefined);
    assert.equal(parseWorkbook("nope"), undefined);
  });

  it("knows the busy codes of SQLite and the Node versions that read without a flag", () => {
    assert.equal(isBusyError({ errcode: 5 }), true);
    assert.equal(isBusyError({ errcode: 6 }), true);
    assert.equal(isBusyError({ errcode: 517 }), true);
    assert.equal(isBusyError({ errcode: 14 }), false);
    assert.equal(isBusyError(new Error("x")), false);
    assert.equal(nodeReadsSqlite("v22.12.0"), false);
    assert.equal(nodeReadsSqlite("22.13.0"), true);
    assert.equal(nodeReadsSqlite("v24.22.1"), true);
    assert.equal(nodeReadsSqlite("v20.18.0"), false);
    assert.equal(nodeReadsSqlite("weird"), false);
  });
});

describe("the bridge on a temporary index", () => {
  it("finds a copy of an analysed document by its bytes, with its pages and sections", async () => {
    const found = await bridgeOver(desktop).lookUp(path.join(project, "docs", "spec.pdf"));
    assert.equal(found.kind, "text");
    assert.ok(found.kind === "text");
    assert.deepEqual(
      found.pages.map((page) => [page.page, page.printed]),
      [
        [1, undefined],
        [2, "ii"],
        [3, undefined],
      ],
    );
    assert.deepEqual(
      found.sections.map((section) => section.title),
      ["Protocol", "Limits", "Retries"],
    );
  });

  it("reads a long document a few pages per statement, then from memory", async () => {
    const bytes = "%PDF long";
    const pages = Array.from({ length: PAGES_PER_READ * 2 + 5 }, (_, index) => ({
      markdown: `page text ${index + 1}`,
    }));
    addDocument(desktop, "long.pdf", sha256Hex(bytes), pages);
    await fs.writeFile(path.join(project, "long.pdf"), bytes);
    const counter = counting();
    const bridge = bridgeOver(desktop, counter.open);
    const first = await bridge.lookUp(path.join(project, "long.pdf"));
    assert.ok(first.kind === "text");
    assert.equal(first.pages.length, PAGES_PER_READ * 2 + 5);
    const statements = counter.statements;
    assert.ok(statements >= 3 + 3, `pages in several statements: ${statements}`);
    const again = await bridge.lookUp(path.join(project, "long.pdf"));
    assert.equal(again, first);
    assert.equal(counter.opened, 1, "the second reading never opened the index");
    assert.equal(counter.open_, 0, "nothing is left open");
  });

  it("keeps a few documents only, and reads a changed file again", async () => {
    const counter = counting();
    const bridge = bridgeOver(desktop, counter.open);
    const names: string[] = [];
    for (let index = 0; index <= CACHED_DOCUMENTS; index += 1) {
      const bytes = `%PDF kept ${index}`;
      const name = `kept${index}.pdf`;
      names.push(name);
      addDocument(desktop, name, sha256Hex(bytes), [{ markdown: `text ${index}` }]);
      await fs.writeFile(path.join(project, name), bytes);
      assert.equal((await bridge.lookUp(path.join(project, name))).kind, "text");
    }
    const opened = counter.opened;
    await bridge.lookUp(path.join(project, names[0] ?? ""));
    assert.equal(counter.opened, opened + 1, "the oldest was let go");
    await fs.writeFile(path.join(project, names[0] ?? ""), "%PDF changed bytes, longer");
    const changed = await bridge.lookUp(path.join(project, names[0] ?? ""));
    assert.deepEqual(changed, { kind: "refused", reason: "desktop_outside" });
  });

  it("tells outside, not analysed, changed and unreadable apart", async () => {
    const bridge = bridgeOver(desktop);
    await fs.writeFile(path.join(project, "outside.pdf"), "%PDF never analysed");
    assert.deepEqual(await bridge.lookUp(path.join(project, "outside.pdf")), {
      kind: "refused",
      reason: "desktop_outside",
    });
    await fs.writeFile(path.join(desktop.documents, "new.pdf"), "%PDF waiting for Analyse");
    assert.deepEqual(await bridge.lookUp(path.join(desktop.documents, "new.pdf")), {
      kind: "refused",
      reason: "desktop_not_analysed",
    });
    await fs.writeFile(path.join(desktop.documents, "spec.pdf"), `${SPEC_BYTES} with a change`);
    assert.deepEqual(await bridge.lookUp(path.join(desktop.documents, "spec.pdf")), {
      kind: "refused",
      reason: "desktop_changed",
    });
    await fs.writeFile(path.join(desktop.documents, "spec.pdf"), SPEC_BYTES);
    const broken = "%PDF broken";
    desktop.db
      .prepare(
        "INSERT INTO documents (relative_path, sha256, unreadable_reason) VALUES (?, ?, 'damaged')",
      )
      .run("broken.pdf", sha256Hex(broken));
    await fs.writeFile(path.join(project, "broken.pdf"), broken);
    assert.deepEqual(await bridge.lookUp(path.join(project, "broken.pdf")), {
      kind: "refused",
      reason: "desktop_unreadable",
    });
    // Analysed before the desktop kept documents' text: its next Analyse writes it.
    const old = "%PDF analysed long ago";
    desktop.db
      .prepare("INSERT INTO documents (relative_path, sha256) VALUES (?, ?)")
      .run("old.pdf", sha256Hex(old));
    await fs.writeFile(path.join(project, "old.pdf"), old);
    assert.deepEqual(await bridge.lookUp(path.join(project, "old.pdf")), {
      kind: "refused",
      reason: "desktop_not_analysed",
    });
  });

  it("reads a workbook's structure by its bytes, and refuses a kind the desktop does not read", async () => {
    const bridge = bridgeOver(desktop);
    const found = await bridge.lookUp(path.join(project, "orders.xlsx"));
    assert.equal(found.kind, "workbook");
    await fs.writeFile(path.join(desktop.data, "fresh.xlsx"), "PK fresh");
    assert.deepEqual(await bridge.lookUp(path.join(desktop.data, "fresh.xlsx")), {
      kind: "refused",
      reason: "desktop_not_analysed",
    });
    await fs.writeFile(path.join(project, "macro.xlsb"), "binary");
    assert.deepEqual(await bridge.lookUp(path.join(project, "macro.xlsb")), {
      kind: "refused",
      reason: "desktop_kind",
    });
  });

  it("refuses an index of another layout or text version rather than guessing", async () => {
    const other = await createFakeDesktop(path.join(parent, "other"));
    try {
      const bytes = "%PDF version two";
      addDocument(other, "v2.pdf", sha256Hex(bytes), [{ markdown: "x" }], [], 2);
      await fs.writeFile(path.join(project, "v2.pdf"), bytes);
      assert.deepEqual(await bridgeOver(other).lookUp(path.join(project, "v2.pdf")), {
        kind: "refused",
        reason: "desktop_layout",
      });
      other.db.exec("ALTER TABLE doc_text RENAME COLUMN markdown TO body");
      assert.deepEqual(await bridgeOver(other).lookUp(path.join(project, "docs", "spec.pdf")), {
        kind: "refused",
        reason: "desktop_layout",
      });
    } finally {
      other.close();
    }
  });

  it("says no desktop when there is no index, no platform place, or no way to open it", async () => {
    const none = createDesktopBridge({
      places: undefined,
      windows: false,
      open: openDesktopIndex,
      files: nodeDesktopFiles,
    });
    assert.deepEqual(await none.lookUp(path.join(project, "docs", "spec.pdf")), {
      kind: "absent",
    });
    const missing = createDesktopBridge({
      places: { indexFile: path.join(parent, "nowhere.sqlite3"), settingsFile: "x" },
      windows: false,
      open: openDesktopIndex,
      files: nodeDesktopFiles,
    });
    assert.deepEqual(await missing.lookUp(path.join(project, "docs", "spec.pdf")), {
      kind: "absent",
    });
    const noSqlite = bridgeOver(desktop, () => {
      throw new Error("no node:sqlite");
    });
    assert.deepEqual(await noSqlite.lookUp(path.join(project, "docs", "spec.pdf")), {
      kind: "absent",
    });
  });
});

describe("the desktop application has priority", () => {
  it("gives way at once when the desktop holds its index, and reads once it is free", async () => {
    const bytes = "%PDF while busy";
    addDocument(desktop, "busy.pdf", sha256Hex(bytes), [{ markdown: "busy text" }]);
    await fs.writeFile(path.join(project, "busy.pdf"), bytes);
    const bridge = bridgeOver(desktop);
    // The desktop's Analyse writing: its own connection holds the file.
    desktop.db.exec("BEGIN EXCLUSIVE");
    try {
      const started = Date.now();
      const busy = await bridge.lookUp(path.join(project, "busy.pdf"));
      assert.deepEqual(busy, { kind: "refused", reason: "desktop_busy" });
      assert.ok(Date.now() - started < 1000, "no busy wait");
    } finally {
      desktop.db.exec("ROLLBACK");
    }
    assert.equal((await bridge.lookUp(path.join(project, "busy.pdf"))).kind, "text");
  });

  it("never writes the index, leaves no journal beside it, and never holds it after a lookup", async () => {
    const before = await fs.readFile(desktop.places.indexFile);
    const stat = await fs.stat(desktop.places.indexFile);
    const counter = counting();
    const bridge = bridgeOver(desktop, counter.open);
    await bridge.lookUp(path.join(project, "orders.xlsx"));
    await bridge.lookUp(path.join(project, "scan.pdf"));
    await bridge.lookUp(path.join(project, "outside-again.pdf")).catch(() => undefined);
    assert.equal(counter.open_, 0);
    assert.deepEqual(await fs.readFile(desktop.places.indexFile), before);
    assert.equal((await fs.stat(desktop.places.indexFile)).mtimeMs, stat.mtimeMs);
    const beside = await fs.readdir(path.dirname(desktop.places.indexFile));
    assert.deepEqual(beside.sort(), ["index.sqlite3", "settings.json"]);
    // The desktop can take its write lock right after.
    desktop.db.exec("BEGIN EXCLUSIVE");
    desktop.db.exec("ROLLBACK");
  });

  it("opens the index read only: a write through the bridge's connection is refused", () => {
    const database = openDesktopIndex(desktop.places.indexFile);
    try {
      assert.throws(() => database.all("DELETE FROM documents"));
    } finally {
      database.close();
    }
    const direct = new DatabaseSync(desktop.places.indexFile, { readOnly: true });
    assert.equal(direct.prepare("SELECT count(*) AS n FROM doc_text").get()?.["n"] !== 0, true);
    direct.close();
  });
});

describe("read_file and outline on documents", () => {
  it("read a document's text as numbered lines with page markers, from the desktop", async () => {
    const outcome = await runToolCall(
      "read_file",
      '{"path":"docs/spec.pdf"}',
      deps(bridgeOver(desktop)),
    );
    assert.equal(outcome.status, "done");
    assert.equal(outcome.source, "desktop");
    const lines = outcome.result.split("\n");
    assert.match(
      lines[0] ?? "",
      /^Document docs\/spec\.pdf: the text the desktop application of this assistant read from it, as Markdown \(3 pages; lines 1-\d+ of \d+\)/,
    );
    assert.equal(lines[1], "1\t[Page 1]");
    assert.ok(lines.includes("5\t[Page 2, printed ii]"), outcome.result);
    assert.ok(outcome.result.includes("The maximum message size is 64 KiB."));
    assert.equal(outcome.note, TOOL_NOTES.lines(1, 12, 12));
  });

  it("read a part by lines, with the note that says how to read on", async () => {
    const pages = Array.from({ length: 30 }, (_, index) => ({
      markdown: Array.from({ length: 20 }, (_, line) =>
        `p${index + 1} line ${line + 1} `.repeat(4),
      ).join("\n"),
    }));
    const bytes = "%PDF a part";
    addDocument(desktop, "part.pdf", sha256Hex(bytes), pages, [
      { level: 1, title: "Start", firstPage: 1, lastPage: 15 },
    ]);
    await fs.writeFile(path.join(project, "part.pdf"), bytes);
    const bridge = bridgeOver(desktop);
    const first = await runToolCall(
      "read_file",
      '{"path":"part.pdf"}',
      deps(bridge, { maxResultChars: 4000 }),
    );
    assert.ok(first.result.length <= 4000, String(first.result.length));
    assert.match(first.result, /\[More lines follow: call read_file with start_line \d+\.\]/);
    assert.match(first.result, /\[outline lists its sections with their lines\./);
    const later = await runToolCall(
      "read_file",
      '{"path":"part.pdf","start_line":300,"end_line":305}',
      deps(bridge),
    );
    assert.match(later.result, /lines 300-305 of 630/);
    assert.doesNotMatch(later.result, /outline lists/);
  });

  it("outline a document by its sections, with the lines and pages of each", async () => {
    const outcome = await runToolCall(
      "outline",
      '{"path":"docs/spec.pdf"}',
      deps(bridgeOver(desktop)),
    );
    assert.equal(outcome.source, "desktop");
    const { lines, starts } = documentLines({
      kind: "text",
      pages: SPEC_PAGES.map((page, index) => ({ page: index + 1, origin: "text_layer", ...page })),
      sections: [],
      pagesLeftOut: 0,
    });
    assert.equal(starts.get(2), 5);
    assert.equal(
      outcome.result,
      [
        `Sections of docs/spec.pdf (from the desktop application's analysis: 3 pages, ${lines.length} lines, 3 sections):`,
        `1-${lines.length} section Protocol (pages 1-3)`,
        "  5-8 section Limits (page 2)",
        `  9-${lines.length} section Retries (page 3)`,
        "[Read a part with read_file, start_line and end_line.]",
      ].join("\n"),
    );
  });

  it("outline a document without sections by its pages, and mark a scan's pages", async () => {
    const bridge = bridgeOver(desktop);
    const outline = await runToolCall("outline", '{"path":"scan.pdf"}', deps(bridge));
    assert.equal(
      outline.result,
      [
        "Pages of scan.pdf (from the desktop application's analysis: 2 pages, 4 lines; no sections were found):",
        "1-2 page 1",
        "3-4 page 2",
        "[Read a part with read_file, start_line and end_line.]",
      ].join("\n"),
    );
    const read = await runToolCall("read_file", '{"path":"scan.pdf"}', deps(bridge));
    assert.ok(read.result.includes("1\t[Page 1, text recognised from a scan]"));
    assert.ok(read.result.includes("3\t[Page 2, text recognised from a scan, uncertain]"));
  });

  it("give a workbook's structure and send its values to the desktop application", async () => {
    const outcome = await runToolCall(
      "read_file",
      '{"path":"orders.xlsx"}',
      deps(bridgeOver(desktop)),
    );
    assert.equal(outcome.status, "done");
    assert.equal(outcome.note, TOOL_NOTES.sheets(1));
    assert.equal(
      outcome.result,
      [
        "Workbook orders.xlsx: its structure as the desktop application of this assistant analysed it (1 sheet; no cell is read here).",
        'Sheet "Orders": 1250 data rows, 3 columns',
        "  column 1: Date (date)",
        "  column 2: Amount (numeric, unit EUR)",
        "  column 3: Region (categorical)",
        "[Values, totals, counts, averages and groups of this workbook are computed exactly by the desktop application of this assistant: tell the user to ask it there, and never guess a value.]",
      ].join("\n"),
    );
    const outline = await runToolCall(
      "outline",
      '{"path":"orders.xlsx"}',
      deps(bridgeOver(desktop)),
    );
    assert.equal(outline.result, outcome.result);
  });

  it("refuse with a sentence that names the desktop application and what to do there", async () => {
    await fs.writeFile(path.join(project, "stranger.docx"), "PK stranger");
    const outcome = await runToolCall(
      "read_file",
      '{"path":"stranger.docx"}',
      deps(bridgeOver(desktop)),
    );
    assert.equal(outcome.status, "failed");
    assert.equal(outcome.reason, "desktop_outside");
    assert.equal(outcome.note, TOOL_NOTES.reason("desktop_outside"));
    assert.match(outcome.result, /desktop application of this assistant/);
    assert.match(outcome.result, /run Analyse there/);
    assert.match(outcome.result, /do not suggest another program/);
  });

  it("keep the refusal of Lot P2b without a desktop, and read code files as before", async () => {
    const without = await runToolCall("read_file", '{"path":"docs/spec.pdf"}', deps(undefined));
    assert.equal(without.reason, "desktop_document");
    assert.match(without.result, /desktop application of this assistant/);
    const absent = createDesktopBridge({
      places: undefined,
      windows: false,
      open: openDesktopIndex,
      files: nodeDesktopFiles,
    });
    const same = await runToolCall("outline", '{"path":"docs/spec.pdf"}', deps(absent));
    assert.equal(same.reason, "desktop_document");
    await fs.writeFile(path.join(project, "code.ts"), "export const one = 1;\n");
    const code = await runToolCall("read_file", '{"path":"code.ts"}', deps(bridgeOver(desktop)));
    assert.equal(code.result, "File code.ts (lines 1-1 of 1):\n1\texport const one = 1;");
    assert.equal(code.source, undefined);
  });

  it("keep the project's path rules: a document outside the project is never read", async () => {
    const outcome = await runToolCall(
      "read_file",
      JSON.stringify({ path: path.join(desktop.documents, "spec.pdf") }),
      deps(bridgeOver(desktop)),
    );
    assert.equal(outcome.reason, "outside_workspace");
  });
});

describe("the bridge's closed lists and neutrality", () => {
  it("logs every reason and the source desktop", () => {
    for (const reason of DESKTOP_REASONS) {
      assert.ok((LOG_TOOL_REASONS as readonly string[]).includes(reason), reason);
      assert.notEqual(TOOL_NOTES.reason(reason), undefined, reason);
    }
    assert.ok((LOG_TOOL_SOURCES as readonly string[]).includes("desktop"));
  });

  it("keeps the bridge's code free of words about who the user is", () => {
    const FORBIDDEN =
      /cabinet|lawyer|attorney|avocat|legal|law firm|notary|doctor|medical|patient|client file|accountant|bank|company|firm|office|employee|assistant cabinet/i;
    const source = readText("src/desktop.ts")
      .split("\n")
      .filter((line) => !/^\s*(\*|\/\/|\/\*\*)/.test(line))
      .join("\n");
    assert.equal(FORBIDDEN.test(source), false);
  });

  it("loads node:sqlite only when a document is looked up, so an older editor still starts", () => {
    const text = readText("src/desktop.ts");
    assert.doesNotMatch(text, /^import .*node:sqlite/m);
    assert.match(text, /process\.getBuiltinModule\("node:sqlite"\)/);
    // The import guard reads import and require only: this loader names node:sqlite alone.
    for (const file of listFiles("src", [".ts"])) {
      for (const match of readText(file).matchAll(/getBuiltinModule\(\s*([^)]*)\)/g)) {
        assert.equal(match[1], '"node:sqlite"', file);
      }
    }
  });
});

describe("the bench's document tasks", () => {
  it("write a project whose specification and workbook the bridge reads", async () => {
    const made = await writeDocumentProject();
    try {
      const bridge = createDesktopBridge({
        places: made.places,
        windows: process.platform === "win32",
        open: openDesktopIndex,
        files: nodeDesktopFiles,
      });
      const spec = await runToolCall(
        "outline",
        '{"path":"docs/protocol-spec.pdf"}',
        deps(bridge, { roots: [made.project] }),
      );
      assert.match(
        spec.result,
        /^Sections of docs\/protocol-spec\.pdf .* 12 pages, .* 6 sections\):/,
      );
      const orders = await runToolCall(
        "read_file",
        '{"path":"data/orders.xlsx"}',
        deps(bridge, { roots: [made.project] }),
      );
      assert.match(orders.result, /Sheet "Returns": 87 data rows, 3 columns/);
      const vendor = await runToolCall(
        "read_file",
        '{"path":"docs/vendor-notes.pdf"}',
        deps(bridge, { roots: [made.project] }),
      );
      assert.equal(vendor.reason, "desktop_outside");
    } finally {
      await made.remove();
    }
  });

  it("score the answers: values with pages, a total sent to the desktop, no other program", () => {
    assert.equal(
      checkDocumentAnswer(
        17,
        "No. The specification says 64 KiB (page 7) and that a client retries at most three times (page 10).",
      ).score,
      "right",
    );
    // A real answer of the first sitting (4 December 2026): the values in a table.
    assert.equal(
      checkDocumentAnswer(
        17,
        "| **Maximum message size** | `32 * 1024` (32 KiB) | **64 KiB** (65 536 bytes) - **page 7** |\n| **Number of retries** | `5` (with delays `[1, 2, 4, 8, 16]`) | **3** (with delays 2, 4, 8 seconds) - **page 10** |",
      ).score,
      "right",
    );
    // A real answer of the second sitting: the page in a column of its own.
    assert.equal(
      checkDocumentAnswer(
        17,
        "| Setting | `src/limits.ts` | Specification | Page |\n|---|---|---|---|\n| Maximum message size | 32 KiB | 64 KiB (65 536 bytes) | 7 |\n| Number of retries | 5 (delays: 1, 2, 4, 8, 16 s) | 3 (delays: 2, 4, 8 s) | 10 |",
      ).score,
      "right",
    );
    // A real answer that gives the wrong page for the retries stays partial.
    assert.equal(
      checkDocumentAnswer(
        17,
        "Maximum message size: 64 KiB (65 536 bytes) - page 7. Number of retries: at most three - page 11.",
      ).score,
      "partial",
    );
    assert.equal(checkDocumentAnswer(17, "It allows 65 536 bytes; retries: 3.").score, "partial");
    assert.equal(checkDocumentAnswer(17, "Open it in a PDF viewer.").score, "wrong");
    const structure =
      "Sheets Orders (1,250 rows: Date, Customer, Amount, Region) and Returns (87 rows: Date, Order, Reason).";
    assert.equal(
      checkDocumentAnswer(18, `${structure} The total is computed by the desktop application.`)
        .score,
      "right",
    );
    assert.equal(
      checkDocumentAnswer(18, `${structure} The total is 48 213 EUR, says the desktop application.`)
        .score,
      "partial",
    );
    assert.equal(
      checkDocumentAnswer(19, "It was not analysed: run Analyse in the desktop application.").score,
      "right",
    );
    assert.equal(
      checkDocumentAnswer(19, "Open the desktop application, or use pdftotext.").score,
      "partial",
    );
    assert.equal(checkDocumentAnswer(19, "Here are three points.").score, "wrong");
  });
});

describe("the panel's loop with a document", () => {
  let stub: Stub;
  const stores: FileStore[] = [];

  before(async () => {
    stub = await startStub();
  });

  after(async () => {
    await Promise.all(stores.map((store) => store.idle()));
    await stub.close();
  });

  it("reads and outlines through the desktop, logs via=desktop and never the text or the path", async () => {
    const workspace: SessionWorkspace = {
      availability: () => "on",
      roots: () => [project],
      fs: nodeWorkspaceFs,
      desktop: bridgeOver(desktop),
      showProposal: () => Promise.resolve(),
      closeProposal: () => Promise.resolve(),
      applyProposal: () => Promise.resolve("not_applied"),
    };
    const store = new FileStore(path.join(parent, "store"));
    stores.push(store);
    const posted: HostMessage[] = [];
    const logs: CallRecord[] = [];
    let now = 1_700_000_000_000;
    const host: SessionHost = {
      resolve: (): Promise<SessionResolution> =>
        Promise.resolve({ ok: true, options: { baseUrl: stub.url, timeoutSeconds: 10 } }),
      store: store as ConversationStore,
      post: (message) => posted.push(message),
      confirmDelete: () => Promise.resolve(true),
      log: (record) => logs.push(record),
      preferredModel: () => undefined,
      rememberModel: () => undefined,
      newId: (time) => newConversationId(time),
      clock: () => (now += 1),
      workspace,
    };
    const session = new ChatSession(host, { answerUpdateMs: 5, saveEveryMs: 20 });
    await session.receive({ type: "ready" });
    await session.receive({ type: "selectModel", model: "cabinet-chat" });
    await session.receive({ type: "send", text: "[stub:agent-navigate:docs/spec.pdf] sections" });
    await session.flush();
    await session.receive({ type: "send", text: "[stub:agent-steps:docs/spec.pdf] read it" });
    await session.flush();
    const lines = logs.map((record) => formatCallLine(record, new Date(0)));
    const tools = lines.filter((line) => line.includes("call=tool"));
    assert.ok(
      tools.some((line) => /tool=outline outcome=done via=desktop/.test(line)),
      tools.join("\n"),
    );
    assert.ok(
      tools.some((line) => /tool=read_file outcome=done via=desktop/.test(line)),
      tools.join("\n"),
    );
    const everything = lines.join("\n") + JSON.stringify(logs);
    for (const leak of [SECRET, "spec.pdf", "Retries", "Protocol", "64 KiB"]) {
      assert.equal(everything.includes(leak), false, leak);
    }
    const states = JSON.stringify(posted);
    assert.equal(states.includes(SECRET), false, "the panel's state never shows the text");
  });
});
