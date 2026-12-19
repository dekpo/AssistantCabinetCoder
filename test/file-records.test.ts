/**
 * Lot P7f (D-093): the records of a deleted file, a moved file and the files of a rename, before
 * any tool: what each keeps, its undo, a rewind across a chain (edit, move, edit, delete), and the
 * checkpoint file an older version still reads.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fileChanges, fileGroups, placeNow } from "../src/changes";
import { CHECKPOINT_FORMAT, parseCheckpoints, serializeCheckpoints } from "../src/history";
import {
  MAX_CHECKPOINT_EDIT_CHARS,
  appliedEdit,
  boundCheckpoints,
  deletedFile,
  digestOf,
  isAsBefore,
  keepable,
  movedFile,
  pathRisk,
  planRecordUndo,
  planUndo,
  renamedFile,
  rewindOrder,
  type AppliedEdit,
  type SavedEdit,
} from "../src/modes";

const ID = "mi9xk2ab-0123abcd";

/** A small file system of texts by path, where the undo plans are carried out. */
type Disk = Map<string, string>;

/** Carries out the undo of one record on the disk, as the adapter does; whether it was undone. */
function undoOn(disk: Disk, edit: AppliedEdit): boolean {
  const at = edit.kind === "move" ? (edit.to ?? "") : edit.absolute;
  const plan = planRecordUndo(edit, disk.get(at), !disk.has(edit.absolute));
  if (!plan.ok) {
    return false;
  }
  switch (plan.kind) {
    case "replace": {
      const text = disk.get(at) ?? "";
      disk.set(at, text.slice(0, plan.start) + plan.text + text.slice(plan.end));
      return true;
    }
    case "delete":
      disk.delete(at);
      return true;
    case "recreate":
      disk.set(edit.absolute, plan.text);
      return true;
    case "move_back":
      disk.set(edit.absolute, disk.get(at) ?? "");
      disk.delete(at);
      return true;
  }
}

/** The record of an edit replacing `oldText` by `newText` in `before`, at `absolute`. */
function editOf(absolute: string, before: string, oldText: string, newText: string): AppliedEdit {
  const start = before.indexOf(oldText);
  const after = before.slice(0, start) + newText + before.slice(start + oldText.length);
  return appliedEdit({
    absolute,
    display: absolute.slice(1),
    kind: "edit",
    before,
    after,
    start,
    end: start + oldText.length,
    newText,
  });
}

describe("the record of a deleted file", () => {
  const record = deletedFile({ absolute: "/p/a.txt", display: "a.txt", text: "one\ntwo\n" });

  it("keeps the whole text, and the digests before and after", () => {
    assert.equal(record.kind, "delete");
    assert.equal(record.oldText, "one\ntwo\n");
    assert.equal(record.newText, "");
    assert.equal(record.beforeDigest, digestOf("one\ntwo\n"));
    assert.equal(record.afterDigest, digestOf(""));
  });

  it("is created again only when nothing is at its place", () => {
    assert.deepEqual(planRecordUndo(record, undefined), {
      ok: true,
      kind: "recreate",
      text: "one\ntwo\n",
    });
    assert.deepEqual(planRecordUndo(record, "someone else's file\n"), {
      ok: false,
      reason: "file_changed",
    });
    assert.deepEqual(planRecordUndo(record, "one\ntwo\n"), { ok: false, reason: "file_changed" });
  });

  it("is never undone by the plan of an edit, whose callers know two kinds only", () => {
    assert.deepEqual(planUndo(record, undefined), { ok: false, reason: "file_changed" });
  });

  it("is as before once its text is back", () => {
    assert.equal(isAsBefore(record, "one\ntwo\n"), true);
    assert.equal(isAsBefore(record, "one\n"), false);
    assert.equal(isAsBefore(record, undefined), false);
  });

  it("is kept only within a million characters", () => {
    assert.equal(keepable(record), true);
    const large = deletedFile({
      absolute: "/p/big.txt",
      display: "big.txt",
      text: "x".repeat(MAX_CHECKPOINT_EDIT_CHARS),
    });
    assert.equal(keepable(large), false);
  });
});

describe("the record of a moved file", () => {
  const record = movedFile({
    absolute: "/p/old.ts",
    display: "old.ts",
    to: "/p/lib/new.ts",
    toDisplay: "lib/new.ts",
    text: "export const a = 1;\n",
  });

  it("keeps both places and the digest of its text, no text", () => {
    assert.equal(record.kind, "move");
    assert.equal(record.to, "/p/lib/new.ts");
    assert.equal(record.toDisplay, "lib/new.ts");
    assert.equal(record.oldText + record.newText, "");
    assert.equal(record.afterDigest, record.beforeDigest);
  });

  it("moves back only when its text did not change and its old place is free", () => {
    assert.deepEqual(planRecordUndo(record, "export const a = 1;\n", true), {
      ok: true,
      kind: "move_back",
    });
    assert.deepEqual(planRecordUndo(record, "export const a = 2;\n", true), {
      ok: false,
      reason: "file_changed",
    });
    assert.deepEqual(planRecordUndo(record, "export const a = 1;\n", false), {
      ok: false,
      reason: "file_changed",
    });
    assert.deepEqual(planRecordUndo(record, undefined, true), {
      ok: false,
      reason: "file_changed",
    });
  });

  it("is as before when its text is back at the old place and the new one is free", () => {
    assert.equal(isAsBefore(record, "export const a = 1;\n", true), true);
    assert.equal(isAsBefore(record, "export const a = 1;\n", false), false);
    assert.equal(isAsBefore(record, undefined, true), false);
  });
});

describe("the record of one file of a rename", () => {
  it("is an edit of the span between the first and the last change", () => {
    const before = "const total = 1;\nlog(total);\nreturn total;\n";
    const after = "const sum = 1;\nlog(sum);\nreturn sum;\n";
    const record = renamedFile({ absolute: "/p/a.ts", display: "a.ts", before, after });
    assert.equal(record.kind, "edit");
    assert.equal(record.start, "const ".length);
    assert.equal(record.oldText, "total = 1;\nlog(total);\nreturn total");
    assert.equal(record.newText, "sum = 1;\nlog(sum);\nreturn sum");
    const disk: Disk = new Map([["/p/a.ts", after]]);
    assert.equal(undoOn(disk, record), true);
    assert.equal(disk.get("/p/a.ts"), before);
  });

  it("handles a change at the very start and at the very end", () => {
    for (const [before, after] of [
      ["ab", "xb"],
      ["ab", "ax"],
      ["a", "abc"],
      ["abc", "a"],
      ["aaa", "aaaa"],
    ] as const) {
      const record = renamedFile({ absolute: "/p/x", display: "x", before, after });
      const disk: Disk = new Map([["/p/x", after]]);
      assert.equal(undoOn(disk, record), true, `${before} -> ${after}`);
      assert.equal(disk.get("/p/x"), before);
    }
  });
});

describe("the risks of a path alone", () => {
  it("are those of an edit's path", () => {
    assert.equal(pathRisk(".env"), "secret_file");
    assert.equal(pathRisk(".git/config"), "repository_internals");
    assert.equal(pathRisk(".vscode/settings.json"), "editor_settings");
    assert.equal(pathRisk("docs/AGENTS.md"), "instructions_file");
    assert.equal(pathRisk("src/app.ts"), undefined);
  });
});

describe("a rewind across a chain: edit, move, edit, delete", () => {
  it("puts each back newest first, and the files end as they were", () => {
    const disk: Disk = new Map([["/p/a.ts", "let x = 1;\n"]]);
    const records: SavedEdit[] = [];
    // 1. An edit of a.ts.
    const first = editOf("/p/a.ts", "let x = 1;\n", "x = 1", "x = 2");
    disk.set("/p/a.ts", "let x = 2;\n");
    records.push({ ...first, turn: 2, round: 0, call: 0 });
    // 2. a.ts moved to b.ts.
    const move = movedFile({
      absolute: "/p/a.ts",
      display: "a.ts",
      to: "/p/b.ts",
      toDisplay: "b.ts",
      text: "let x = 2;\n",
    });
    disk.set("/p/b.ts", disk.get("/p/a.ts") ?? "");
    disk.delete("/p/a.ts");
    records.push({ ...move, turn: 2, round: 0, call: 1 });
    // 3. An edit of b.ts, in the next message.
    const second = editOf("/p/b.ts", "let x = 2;\n", "let", "const");
    disk.set("/p/b.ts", "const x = 2;\n");
    records.push({ ...second, turn: 4, round: 0, call: 0 });
    // 4. b.ts deleted.
    const gone = deletedFile({ absolute: "/p/b.ts", display: "b.ts", text: "const x = 2;\n" });
    disk.delete("/p/b.ts");
    records.push({ ...gone, turn: 4, round: 1, call: 0 });

    const order = rewindOrder(boundCheckpoints(records), 1);
    assert.deepEqual(
      order.map((edit) => edit.kind),
      ["delete", "edit", "move", "edit"],
    );
    for (const edit of order) {
      assert.equal(undoOn(disk, edit), true, edit.kind);
    }
    assert.deepEqual([...disk.entries()], [["/p/a.ts", "let x = 1;\n"]]);
  });

  it("stops at a record whose file someone changed, and leaves the older ones alone", () => {
    const disk: Disk = new Map([["/p/b.ts", "changed by the user\n"]]);
    const move = movedFile({
      absolute: "/p/a.ts",
      display: "a.ts",
      to: "/p/b.ts",
      toDisplay: "b.ts",
      text: "let x = 2;\n",
    });
    assert.equal(undoOn(disk, move), false);
    assert.deepEqual([...disk.entries()], [["/p/b.ts", "changed by the user\n"]]);
  });

  it("orders the parts of one call (the files of a rename) after each other", () => {
    const part = (n: number): SavedEdit => ({
      ...editOf(`/p/${n}.ts`, "a\n", "a", "b"),
      turn: 2,
      round: 0,
      call: 0,
      part: n,
    });
    assert.deepEqual(
      rewindOrder([part(0), part(2), part(1)], 1).map((edit) => edit.part),
      [2, 1, 0],
    );
  });
});

describe("the checkpoint file with the new records", () => {
  const plain: SavedEdit = { ...editOf("/p/a.ts", "a\n", "a", "b"), turn: 2, round: 0, call: 0 };
  const gone: SavedEdit = {
    ...deletedFile({ absolute: "/p/c.ts", display: "c.ts", text: "c\n" }),
    turn: 2,
    round: 0,
    call: 1,
  };
  const moved: SavedEdit = {
    ...movedFile({
      absolute: "/p/d.ts",
      display: "d.ts",
      to: "/p/e.ts",
      toDisplay: "e.ts",
      text: "d\n",
    }),
    turn: 2,
    round: 1,
    call: 0,
  };
  const renamed: SavedEdit = {
    ...renamedFile({ absolute: "/p/f.ts", display: "f.ts", before: "f\n", after: "g\n" }),
    turn: 4,
    round: 0,
    call: 0,
    part: 0,
  };

  it("writes a file without them byte for byte as before", () => {
    assert.equal(
      serializeCheckpoints(ID, [plain]),
      JSON.stringify({ format: CHECKPOINT_FORMAT, id: ID, edits: [plain] }),
    );
  });

  it("keeps format 1 and puts them in a list an older version does not read", () => {
    const all = [plain, gone, moved, renamed];
    const text = serializeCheckpoints(ID, all);
    const raw = JSON.parse(text) as { format: number; edits: unknown[]; operations: unknown[] };
    assert.equal(raw.format, 1);
    assert.deepEqual(raw.edits, [plain]);
    assert.equal(raw.operations.length, 3);
    // An older version reads only `edits`, record by record as before: the rest is not lost.
    assert.deepEqual(parseCheckpoints(JSON.stringify({ ...raw, operations: undefined }), ID), [
      plain,
    ]);
    // This version reads both, in the order they were made.
    assert.deepEqual(parseCheckpoints(text, ID), all);
  });

  it("refuses a delete or a move in the list every version reads", () => {
    for (const wrong of [gone, moved]) {
      const text = JSON.stringify({ format: CHECKPOINT_FORMAT, id: ID, edits: [wrong] });
      assert.equal(parseCheckpoints(text, ID), undefined);
    }
  });

  it("refuses a malformed new record, as any other", () => {
    for (const wrong of [
      { ...moved, to: "relative/e.ts" },
      { ...moved, to: undefined },
      { ...renamed, part: -1 },
      { ...gone, kind: "copy" },
      { ...gone, newText: "x" },
      { ...gone, start: 2 },
      { ...moved, oldText: "d\n" },
    ]) {
      const text = JSON.stringify({
        format: CHECKPOINT_FORMAT,
        id: ID,
        edits: [],
        operations: [wrong],
      });
      assert.equal(parseCheckpoints(text, ID), undefined, JSON.stringify(wrong).slice(0, 60));
    }
    const notList = JSON.stringify({ format: 1, id: ID, edits: [], operations: {} });
    assert.equal(parseCheckpoints(notList, ID), undefined);
  });
});

describe("the line of changed files across a move and a deletion", () => {
  const first = "a\nb\n";
  const edited = editOf("/p/src/a.ts", first, "b", "c");
  const moved = movedFile({
    absolute: "/p/src/a.ts",
    display: "src/a.ts",
    to: "/p/lib/a.ts",
    toDisplay: "lib/a.ts",
    text: "a\nc\n",
  });
  const after = { ...editOf("/p/lib/a.ts", "a\nc\n", "c", "d"), display: "lib/a.ts" };
  const deleted = deletedFile({ absolute: "/p/lib/a.ts", display: "lib/a.ts", text: "a\nd\n" });
  const other = editOf("/p/src/b.ts", "x\n", "x", "y");

  it("follows a file through its move: one group, at its new place", () => {
    const groups = fileGroups([edited, other, moved, after]);
    assert.deepEqual(
      groups.map((group) => group.length),
      [3, 1],
    );
    assert.equal(placeNow(moved), "/p/lib/a.ts");
    const found = fileChanges(groups[0] ?? [], "a\nd\n");
    assert.ok(found !== undefined && found !== "changed");
    assert.equal(found.display, "lib/a.ts");
    assert.equal(found.movedFrom, "src/a.ts");
    assert.equal(found.before, first);
    assert.deepEqual([found.added, found.removed], [1, 1]);
  });

  it("a deleted file is compared with nothing, and marked", () => {
    const group = fileGroups([edited, moved, after, deleted])[0] ?? [];
    const found = fileChanges(group, undefined);
    assert.ok(found !== undefined && found !== "changed");
    assert.equal(found.deleted, true);
    assert.equal(found.before, first);
    assert.deepEqual([found.added, found.removed], [0, 2]);
    // Something new at its place since: not compared.
    assert.equal(fileChanges(group, "new\n"), "changed");
  });

  it("a file created again after its deletion starts a group of its own", () => {
    const gone = deletedFile({ absolute: "/p/x.ts", display: "x.ts", text: "1\n" });
    const again = appliedEdit({
      absolute: "/p/x.ts",
      display: "x.ts",
      kind: "create",
      before: "",
      after: "2\n",
      start: 0,
      end: 0,
      newText: "2\n",
    });
    assert.deepEqual(
      fileGroups([gone, again]).map((group) => group.length),
      [1, 1],
    );
  });

  it("a move with no change of text is still listed", () => {
    const found = fileChanges([moved], "a\nc\n");
    assert.ok(found !== undefined && found !== "changed");
    assert.equal(found.movedFrom, "src/a.ts");
    assert.deepEqual([found.added, found.removed], [0, 0]);
  });
});
