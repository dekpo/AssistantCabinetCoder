/**
 * Lot P8e (D-099): files that are not UTF-8. A Windows-1252 file (a CSV exported by Excel, an old
 * source in French or German) is read, searched and outlined when the host allows it, and an edit
 * keeps its encoding or is refused in plain words; UTF-16 with its mark is read; without the host's
 * permission nothing changes (the bench and the strict rule of before).
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import {
  MAX_UNWRITABLE,
  decodeBytes,
  encodingName,
  fallbackFor,
  unwritable,
} from "../src/encoding";
import { inspectMention, parseMentions } from "../src/mentions";
import { outlineFile } from "../src/navigation";
import { roleTools } from "../src/roles";
import {
  TABLE_ROWS_NOTE,
  runToolCall,
  unwritableResult,
  type EditProposal,
  type ToolDeps,
} from "../src/tools";
import {
  WorkspaceError,
  decodeFile,
  nodeWorkspaceFs,
  readFileExcerpt,
  searchText,
  type WorkspaceFs,
} from "../src/workspace";

const E_ACUTE = String.fromCharCode(0xe9);
const EURO = String.fromCharCode(0x20ac);
const ARROW = String.fromCharCode(0x2192);
const SMILE = String.fromCodePoint(0x1f600);
/** "cafe" with an e acute, then a line end, in Windows-1252. */
const CAFE_1252 = [0x63, 0x61, 0x66, 0xe9, 0x0a];

/** The editor's rule: other encodings allowed, Windows-1252 for bytes that are not UTF-8. */
const EDITOR_FS: WorkspaceFs = { ...nodeWorkspaceFs, fallbackEncoding: () => "windows1252" };

describe("decoding a file's bytes", () => {
  it("reads UTF-8 and UTF-8 with its mark as before", () => {
    const text = `caf${E_ACUTE}\n`;
    assert.deepEqual(decodeBytes(new TextEncoder().encode(text)), { text, encoding: "utf8" });
    const marked = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(text)]);
    assert.deepEqual(decodeBytes(marked, true, "windows1252"), { text, encoding: "utf8bom" });
  });

  it("keeps the strict rule unless other encodings are allowed", () => {
    assert.equal(decodeBytes(new Uint8Array(CAFE_1252)), undefined);
    assert.equal(decodeBytes(new Uint8Array(CAFE_1252), true), undefined, "no fallback given");
    assert.deepEqual(decodeBytes(new Uint8Array(CAFE_1252), true, "windows1252"), {
      text: `caf${E_ACUTE}\n`,
      encoding: "windows1252",
    });
  });

  it("reads the bytes 0x80 to 0x9F of Windows-1252 as its own characters", () => {
    const decoded = decodeBytes(
      new Uint8Array([0x80, 0x20, 0x96, 0x0d, 0x0a]),
      true,
      "windows1252",
    );
    assert.equal(decoded?.text, `${EURO} ${String.fromCharCode(0x2013)}\r\n`);
  });

  it("refuses as text a byte Windows-1252 does not define, and the control bytes of a binary", () => {
    for (const byte of [0x81, 0x8d, 0x8f, 0x90, 0x9d, 0x01, 0x07, 0x7f]) {
      assert.equal(
        decodeBytes(new Uint8Array([0x61, 0xe9, byte]), true, "windows1252"),
        undefined,
        `byte ${byte}`,
      );
    }
    assert.equal(decodeBytes(new Uint8Array([0x61, 0x00, 0xe9]), true, "windows1252"), undefined);
    // Tab, form feed, the DOS end and an escape stay text.
    const kept = decodeBytes(new Uint8Array([0x09, 0x0c, 0x1b, 0xe9, 0x1a]), true, "windows1252");
    assert.equal(kept?.encoding, "windows1252");
  });

  it("reads UTF-16 with its mark, both ways, only when other encodings are allowed", () => {
    const little = new Uint8Array([0xff, 0xfe, 0x61, 0x00, 0xe9, 0x00, 0x0a, 0x00]);
    const big = new Uint8Array([0xfe, 0xff, 0x00, 0x61, 0x00, 0xe9, 0x00, 0x0a]);
    assert.deepEqual(decodeBytes(little, true), { text: `a${E_ACUTE}\n`, encoding: "utf16le" });
    assert.deepEqual(decodeBytes(big, true), { text: `a${E_ACUTE}\n`, encoding: "utf16be" });
    assert.equal(decodeBytes(little), undefined, "the strict rule sees the NUL bytes");
    assert.equal(decodeBytes(new Uint8Array([0xff, 0xfe, 0x61]), true), undefined, "odd length");
  });

  it("names the characters an encoding cannot hold, each once, at most five", () => {
    assert.deepEqual(unwritable(`caf${E_ACUTE} ${EURO} "x" - y`, "windows1252"), []);
    assert.deepEqual(unwritable(`a ${ARROW} b ${SMILE} ${ARROW}`, "windows1252"), [ARROW, SMILE]);
    assert.deepEqual(unwritable(`${ARROW}${SMILE}`, "utf8"), []);
    const many = [0x2190, 0x2191, 0x2192, 0x2193, 0x2194, 0x2195, 0x2196]
      .map((code) => String.fromCharCode(code))
      .join("");
    assert.equal(unwritable(many, "windows1252").length, MAX_UNWRITABLE);
  });

  it("falls back to Windows-1252 only when the user's encoding allows it", () => {
    for (const setting of [undefined, "", "utf8", "utf8bom", "windows1252", "iso88591"]) {
      assert.equal(fallbackFor(setting), "windows1252", String(setting));
    }
    for (const setting of ["windows1251", "shiftjis", "koi8r"]) {
      assert.equal(fallbackFor(setting), undefined, setting);
    }
  });

  it("refuses a file that is not text by the workspace's reason", () => {
    assert.throws(
      () => decodeFile(new Uint8Array(CAFE_1252)),
      (error: unknown) => error instanceof WorkspaceError && error.reason === "binary",
    );
    assert.equal(decodeFile(new Uint8Array(CAFE_1252), EDITOR_FS).encoding, "windows1252");
  });
});

describe("a Windows-1252 file in the tools", () => {
  let root: string;
  before(async () => {
    root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-encoding-")));
    const csv = `name;price\ncaf${E_ACUTE};3\nth${E_ACUTE};4\n`;
    const bytes = [...csv].map((character) => character.charCodeAt(0));
    await fs.writeFile(path.join(root, "prices.csv"), Buffer.from(bytes));
    const source = `# Fen${E_ACUTE}tre\n\n## Taille\n\ntexte\n`;
    await fs.writeFile(
      path.join(root, "notes.md"),
      Buffer.from([...source].map((character) => character.charCodeAt(0))),
    );
    await fs.writeFile(path.join(root, "plain.txt"), "hello\n");
  });
  after(async () => {
    await fs.rm(root, { recursive: true, force: true });
  });

  it("reads it, where the strict rule refuses it", async () => {
    const excerpt = await readFileExcerpt(EDITOR_FS, [root], "prices.csv");
    assert.deepEqual(excerpt.numbered, [
      "1\tname;price",
      `2\tcaf${E_ACUTE};3`,
      `3\tth${E_ACUTE};4`,
    ]);
    await assert.rejects(readFileExcerpt(nodeWorkspaceFs, [root], "prices.csv"), WorkspaceError);
  });

  it("finds its words in a search, and outlines it", async () => {
    const found = await searchText(EDITOR_FS, [root], `th${E_ACUTE}`, ".");
    assert.deepEqual(
      found.matches.map((match) => [match.display, match.line, match.text]),
      [["prices.csv", 3, `th${E_ACUTE};4`]],
    );
    const outline = await outlineFile(EDITOR_FS, [root], "notes.md", undefined);
    assert.deepEqual(
      outline.entries.map((entry) => entry.name),
      [`Fen${E_ACUTE}tre`, "Taille"],
    );
  });

  it("gives its text to an @ reference", async () => {
    const [token] = parseMentions("look at @prices.csv please");
    assert.ok(token !== undefined);
    const inspected = await inspectMention(EDITOR_FS, [root], token, false);
    assert.equal(inspected.kind, "file");
    assert.deepEqual(inspected.lines?.slice(0, 2), ["name;price", `caf${E_ACUTE};3`]);
  });

  it("says that its rows are not to be counted while compute_table is offered, and only then", async () => {
    const deps: ToolDeps = {
      fs: EDITOR_FS,
      roots: [root],
      proposeEdit: () => Promise.resolve("rejected"),
    };
    const computeTable = () => Promise.reject(new Error("not called"));
    const read = async (file: string, more: Partial<ToolDeps>): Promise<string> =>
      (await runToolCall("read_file", JSON.stringify({ path: file }), { ...deps, ...more })).result;
    const offered = { tableTool: true, computeTable } as Partial<ToolDeps>;
    const csv = await read("prices.csv", offered);
    assert.ok(csv.endsWith(`\n${TABLE_ROWS_NOTE}`));
    assert.ok(csv.includes(`th${E_ACUTE};4`));
    assert.equal((await read("prices.csv", {})).includes(TABLE_ROWS_NOTE), false);
    assert.equal((await read("notes.md", offered)).includes(TABLE_ROWS_NOTE), false);
    const search = roleTools(["read_file"]).allowed;
    assert.ok(search !== undefined);
    const withoutTool = await read("prices.csv", { ...offered, roleTools: search });
    assert.equal(withoutTool.includes(TABLE_ROWS_NOTE), false);
  });

  it("proposes an edit that names its encoding, and none for a UTF-8 file", async () => {
    const proposals: EditProposal[] = [];
    const deps: ToolDeps = {
      fs: EDITOR_FS,
      roots: [root],
      proposeEdit: (proposal) => {
        proposals.push(proposal);
        return Promise.resolve("applied");
      },
    };
    const csv = JSON.stringify({
      path: "prices.csv",
      old_text: `caf${E_ACUTE};3`,
      new_text: `caf${E_ACUTE};3,50 ${EURO}`,
    });
    assert.equal((await runToolCall("propose_edit", csv, deps)).status, "accepted");
    const plain = JSON.stringify({ path: "plain.txt", old_text: "hello", new_text: "bye" });
    assert.equal((await runToolCall("propose_edit", plain, deps)).status, "accepted");
    assert.equal(proposals[0]?.encoding, "windows1252");
    assert.equal(proposals[0]?.after, `name;price\ncaf${E_ACUTE};3,50 ${EURO}\nth${E_ACUTE};4\n`);
    assert.equal("encoding" in (proposals[1] ?? {}), false);
  });

  it("refuses in plain words an edit whose characters the file cannot hold, and proposes nothing", async () => {
    let proposed = 0;
    const deps: ToolDeps = {
      fs: EDITOR_FS,
      roots: [root],
      proposeEdit: () => {
        proposed += 1;
        return Promise.resolve("applied");
      },
    };
    const args = JSON.stringify({
      path: "prices.csv",
      old_text: "name;price",
      new_text: `name ${ARROW} price ${SMILE}`,
    });
    const outcome = await runToolCall("propose_edit", args, deps);
    assert.deepEqual(
      [outcome.status, outcome.reason, outcome.result],
      ["failed", "not_applied", unwritableResult("windows1252", [ARROW, SMILE])],
    );
    assert.equal(proposed, 0);
    assert.match(outcome.result, /Windows-1252 encoding/);
    assert.match(outcome.result, /Nothing was changed/);
    assert.equal(encodingName("utf16le"), "UTF-16 LE");
  });
});
