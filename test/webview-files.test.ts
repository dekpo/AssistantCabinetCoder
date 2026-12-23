/**
 * Lot P7f (D-093): the panel's page shows a deletion, a move and a rename: the line of each call,
 * the note of a deletion that cannot be undone, and the files the conversation deleted or moved
 * in the line of changed files. Run in the fake document.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { describe, it } from "node:test";
import { CHANGE_PANEL, FILE_OPERATION_NOTES, PANEL } from "../src/messages";
import {
  MAX_MESSAGE_CHARS,
  type ViewCall,
  type ViewFileChanges,
  type ViewTurn,
} from "../src/protocol";
import { labels, viewCall } from "../src/session";
import { fakeWindow, type FakeWindow } from "./support/fake-dom";
import { readText } from "./support/repo";

const SCRIPT = readText("media/panel.js");

function start(): FakeWindow {
  const page = fakeWindow();
  vm.runInNewContext(SCRIPT, page.sandbox);
  page.receive({
    type: "labels",
    labels: labels(),
    maxChars: MAX_MESSAGE_CHARS,
    tooLong: PANEL.tooLong(MAX_MESSAGE_CHARS),
    maxImageBytes: 1000,
  });
  return page;
}

function show(page: FakeWindow, calls: ViewCall[], files: ViewFileChanges[] = []): void {
  const turn = {
    role: "assistant",
    model: "coder-medium",
    blocks: [],
    pending: calls.some((call) => call.status === "awaiting"),
    note: undefined,
    failure: undefined,
    steps: [{ blocks: [], calls }],
  } as unknown as ViewTurn;
  page.receive({
    type: "state",
    state: {
      conversationId: "c1",
      turns: [{ role: "user", text: "go" }, turn],
      phase: calls.some((call) => call.status === "awaiting") ? "approval" : "idle",
      since: undefined,
      models: ["coder-medium"],
      model: "coder-medium",
      history: [],
      notice: undefined,
      draft: undefined,
      files,
    },
  });
}

describe("a deletion, a move and a rename in the panel", () => {
  it("are tool lines with their own verb and target, never a file's content", () => {
    const step = (name: string, args: Record<string, unknown>) =>
      viewCall({ id: "x", name, arguments: JSON.stringify(args), status: "accepted" });
    const deleted = step("delete_file", { path: "src/old.ts" });
    const moved = step("move_file", { path: "src/a.ts", to: "lib/a.ts" });
    const renamed = step("rename_symbol", {
      path: "src/a.ts",
      line: 3,
      name: "total",
      new_name: "sum",
    });
    assert.deepEqual(
      [deleted, moved, renamed].map((call) => [call.icon, call.label, call.target, call.group]),
      [
        ["edit", "Delete", "src/old.ts", "groupDelete"],
        ["edit", "Move", "src/a.ts to lib/a.ts", "groupMove"],
        ["edit", "Rename", "total to sum (from src/a.ts)", "groupRename"],
      ],
    );
  });

  it("a waiting deletion that cannot be undone says so under its buttons", () => {
    const page = start();
    show(page, [
      {
        icon: "edit",
        label: "Delete",
        target: "src/big.ts",
        status: "awaiting",
        note: undefined,
        group: "groupDelete",
        risk: FILE_OPERATION_NOTES.deleteNotKept,
      } as ViewCall,
    ]);
    assert.equal(page.app.byClass("tool-risk")[0]?.textContent, FILE_OPERATION_NOTES.deleteNotKept);
    assert.equal(page.app.byClass("decisions").length, 1);
  });

  it("the line of changed files marks a deleted file and a moved one", () => {
    const page = start();
    show(
      page,
      [],
      [
        { display: "src/old.ts", added: 0, removed: 4, deleted: true },
        { display: "lib/a.ts", added: 1, removed: 0, movedFrom: "src/a.ts" },
      ],
    );
    assert.deepEqual(
      page.app.byClass("file-row").map((row) => row.textContent),
      [
        `src/old.ts+0-4${CHANGE_PANEL.fileDeleted}`,
        `lib/a.ts+1-0${CHANGE_PANEL.fileMoved.replace("{from}", "src/a.ts")}`,
      ],
    );
  });

  it("the rename's files are named in one line", () => {
    assert.equal(FILE_OPERATION_NOTES.renameFiles(["a.ts"]), "Changes 1 file: a.ts.");
    assert.equal(
      FILE_OPERATION_NOTES.renameFiles(["a.ts", "b.ts"]),
      "Changes 2 files: a.ts, b.ts.",
    );
    const many = Array.from({ length: 25 }, (_, index) => `f${index}.ts`);
    assert.match(
      FILE_OPERATION_NOTES.renameFiles(many),
      /^Changes 25 files: f0\.ts, .*f19\.ts, \.\.\.\.$/,
    );
  });
});
