/**
 * Lot P4c (D-067), the upkeep of the desktop bridge and of the server's level words: the page
 * markers of every origin of the desktop's read contract (section 2.2) in plain words, a table the
 * index lacks entirely answered "not analysed" (section 2.1) while a table that lacks a column stays
 * a layout these tools do not read, and the level words the server accepts (`^[a-z][a-z0-9_-]{0,31}$`).
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import {
  READ_CONTRACT_VERSION,
  createDesktopBridge,
  nodeDesktopFiles,
  openDesktopIndex,
} from "../src/desktop";
import { formatCallLine, type CallRecord } from "../src/log";
import { LEVEL_PATTERN, parseReasoning } from "../src/models";
import { parseWebviewMessage } from "../src/protocol";
import { pageMarker } from "../src/tools";
import {
  addDocument,
  addWorkbook,
  createFakeDesktop,
  sampleInventory,
  sha256Hex,
  type FakeDesktop,
} from "./support/desktop-index";

describe("the page markers of the desktop's origins", () => {
  it("say every origin of the contract in plain words", () => {
    assert.equal(pageMarker({ page: 1, origin: "text_layer", markdown: "" }), "[Page 1]");
    assert.equal(pageMarker({ page: 2, origin: "", markdown: "" }), "[Page 2]");
    assert.equal(
      pageMarker({ page: 3, origin: "ocr", confidence: 0.95, markdown: "" }),
      "[Page 3, text recognised from a scan]",
    );
    assert.equal(
      pageMarker({ page: 4, origin: "ocr", confidence: 0.5, markdown: "" }),
      "[Page 4, text recognised from a scan, uncertain]",
    );
    assert.equal(pageMarker({ page: 5, origin: "drawing", markdown: "" }), "[Page 5, drawing]");
    assert.equal(pageMarker({ page: 6, origin: "empty", markdown: "" }), "[Page 6, empty]");
    assert.equal(
      pageMarker({ page: 7, origin: "engine_error", markdown: "" }),
      "[Page 7, the desktop application could not read this page]",
    );
    assert.equal(
      pageMarker({ page: 8, origin: "too_long", printed: "viii", markdown: "" }),
      "[Page 8, printed viii, the desktop application ran out of time reading this page]",
    );
  });

  it("read an origin the contract does not name from its own words", () => {
    assert.equal(
      pageMarker({ page: 9, origin: "other_ocr_layer", markdown: "" }),
      "[Page 9, other ocr layer]",
    );
    assert.equal(
      pageMarker({ page: 10, origin: "toString", markdown: "" }),
      "[Page 10, toString]",
      "a name of every object is not a known origin",
    );
  });
});

describe("an index without a table the bridge needs", () => {
  let parent: string;
  let project: string;
  const opened: FakeDesktop[] = [];
  const BYTES = "%PDF-1.7 a document analysed by an older application";
  const BOOK = "PK a workbook analysed by an older application";

  before(async () => {
    parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-upkeep-")));
    project = path.join(parent, "project");
    await fs.mkdir(project, { recursive: true });
    await fs.writeFile(path.join(project, "old.pdf"), BYTES);
    await fs.writeFile(path.join(project, "old.xlsx"), BOOK);
  });

  after(async () => {
    for (const desktop of opened) {
      desktop.close();
    }
    await fs.rm(parent, { recursive: true, force: true });
  });

  async function desktopIn(name: string): Promise<FakeDesktop> {
    const desktop = await createFakeDesktop(path.join(parent, name));
    opened.push(desktop);
    addDocument(desktop, "old.pdf", sha256Hex(BYTES), [{ markdown: "Text." }]);
    addWorkbook(desktop, "old.xlsx", sha256Hex(BOOK), sampleInventory("old.xlsx", sha256Hex(BOOK)));
    return desktop;
  }

  function lookUp(desktop: FakeDesktop, file: string): Promise<unknown> {
    return createDesktopBridge({
      places: desktop.places,
      windows: false,
      open: openDesktopIndex,
      files: nodeDesktopFiles,
    }).lookUp(path.join(project, file));
  }

  it("answers not analysed, for a document and for a workbook", async () => {
    const desktop = await desktopIn("missing");
    assert.equal(((await lookUp(desktop, "old.pdf")) as { kind: string }).kind, "text");
    desktop.db.exec("DROP TABLE doc_text");
    assert.deepEqual(await lookUp(desktop, "old.pdf"), {
      kind: "refused",
      reason: "desktop_not_analysed",
    });
    desktop.db.exec("DROP TABLE tabular_inventories");
    assert.deepEqual(await lookUp(desktop, "old.xlsx"), {
      kind: "refused",
      reason: "desktop_not_analysed",
    });
  });

  it("answers a layout it does not read when another needed table lacks a column", async () => {
    const desktop = await desktopIn("mixed");
    desktop.db.exec("DROP TABLE doc_text");
    desktop.db.exec("ALTER TABLE documents RENAME COLUMN unreadable_reason TO reason");
    assert.deepEqual(await lookUp(desktop, "old.pdf"), {
      kind: "refused",
      reason: "desktop_layout",
    });
  });
});

describe("the desktop's version marker (D-066 (7), agreed 8 December 2026)", () => {
  let parent: string;
  let project: string;
  let desktop: FakeDesktop;
  const BYTES = "%PDF-1.7 a document of an index that carries the marker";

  before(async () => {
    parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-marker-")));
    project = path.join(parent, "project");
    await fs.mkdir(project, { recursive: true });
    await fs.writeFile(path.join(project, "doc.pdf"), BYTES);
    desktop = await createFakeDesktop(parent);
    addDocument(desktop, "doc.pdf", sha256Hex(BYTES), [{ markdown: "Text." }]);
  });

  after(async () => {
    desktop.close();
    await fs.rm(parent, { recursive: true, force: true });
  });

  /** A fresh bridge each time: a bridge keeps the texts it read. */
  async function kind(): Promise<unknown> {
    const found = await createDesktopBridge({
      places: desktop.places,
      windows: false,
      open: openDesktopIndex,
      files: nodeDesktopFiles,
    }).lookUp(path.join(project, "doc.pdf"));
    return found.kind === "refused" ? found.reason : found.kind;
  }

  function marker(sql: string): void {
    desktop.db.exec("DROP TABLE IF EXISTS read_contract");
    desktop.db.exec(sql);
  }

  const TABLE =
    "CREATE TABLE read_contract (id INTEGER PRIMARY KEY CHECK (id = 1), version INTEGER NOT NULL, revision INTEGER NOT NULL);";

  it("reads as before an index without the marker, or with an empty one", async () => {
    assert.equal(READ_CONTRACT_VERSION, 1);
    desktop.db.exec("DROP TABLE IF EXISTS read_contract");
    assert.equal(await kind(), "text");
    marker(TABLE);
    assert.equal(await kind(), "text");
  });

  it("reads the version it knows whatever the revision, and refuses a higher one", async () => {
    marker(`${TABLE} INSERT INTO read_contract VALUES (1, 1, 0);`);
    assert.equal(await kind(), "text");
    marker(`${TABLE} INSERT INTO read_contract VALUES (1, 1, 7);`);
    assert.equal(await kind(), "text");
    marker(`${TABLE} INSERT INTO read_contract VALUES (1, 2, 0);`);
    assert.equal(await kind(), "desktop_layout");
    marker(`${TABLE} INSERT INTO read_contract VALUES (1, 0, 0);`);
    assert.equal(await kind(), "desktop_layout");
  });

  it("refuses a marker it cannot read", async () => {
    marker("CREATE TABLE read_contract (id INTEGER PRIMARY KEY, revision INTEGER);");
    assert.equal(await kind(), "desktop_layout");
    marker(
      "CREATE TABLE read_contract (id INTEGER PRIMARY KEY, version TEXT, revision INTEGER); INSERT INTO read_contract VALUES (1, 'one', 0);",
    );
    assert.equal(await kind(), "desktop_layout");
    desktop.db.exec("DROP TABLE read_contract");
  });
});

describe("the server's level words", () => {
  it("are the server's shape: a lower-case letter, then up to 31 letters, digits, - or _", () => {
    for (const word of ["low", "xhigh", "x-high", "level_2", "a", `a${"b".repeat(31)}`]) {
      assert.match(word, LEVEL_PATTERN, word);
    }
    for (const word of ["", "2low", "Low", "-low", "_low", "lo w", "lo.w", `a${"b".repeat(32)}`]) {
      assert.doesNotMatch(word, LEVEL_PATTERN, word);
    }
  });

  it("reach the model card, the webview's choice and the log", () => {
    assert.deepEqual(parseReasoning({ levels: ["low", "x-high", "level_2"], default: "x-high" }), {
      levels: ["low", "x-high", "level_2"],
      default: "x-high",
    });
    assert.equal(parseReasoning({ levels: ["low", "2low"] }), undefined, "one bad word, no card");
    assert.deepEqual(parseWebviewMessage({ type: "selectEffort", level: "x-high" }), {
      type: "selectEffort",
      level: "x-high",
    });
    assert.equal(parseWebviewMessage({ type: "selectEffort", level: "2low" }), undefined);
    const record = { call: "chat", durationMs: 1, effort: "x-high" } as CallRecord;
    assert.match(formatCallLine(record, new Date(0)), / effort=other$/);
  });
});
