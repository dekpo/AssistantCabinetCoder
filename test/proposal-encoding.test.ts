/**
 * Lot P9a (D-128): the documents the panel holds in memory (a proposal's right side, the texts it
 * is compared with, a plan) are plain UTF-8, without the mark that made VS Code's status bar say
 * "UTF-8 with BOM" for a plain UTF-8 file, and each is opened as UTF-8 before it is shown, so that
 * the user's encoding settings do not change its text. The adapter needs VS Code, so its source
 * holds the rule; the real window was seen in the human test.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readText } from "./support/repo";

const adapter = readText("src/extension.ts");

function body(name: string): string {
  const start = adapter.indexOf(`function ${name}(`);
  assert.ok(start >= 0, name);
  const end = adapter.indexOf("\n}\n", start);
  return adapter.slice(start, end);
}

describe("the documents held in memory", () => {
  it("are written without the UTF-8 mark", () => {
    const memory = body("memoryDocuments");
    assert.equal(memory.includes("0xfeff"), false);
    assert.equal(memory.includes("\\ufeff"), false);
    assert.match(memory, /new TextEncoder\(\)\.encode\(text\)/);
  });

  it("are opened as UTF-8 before a diff, a list of changes or a plan is shown", () => {
    const memory = body("memoryDocuments");
    assert.match(memory, /openTextDocument\(uri, \{ encoding: "utf8" \}\)/);
    const proposals = body("proposalDiffs");
    const opens = proposals.split("await documents.open(").length - 1;
    assert.equal(opens, 3, "the proposal, the changes of an answer, a rename");
    assert.match(body("planDocuments"), /openTextDocument\(entry\.uri, \{ encoding: "utf8" \}\)/);
  });
});
