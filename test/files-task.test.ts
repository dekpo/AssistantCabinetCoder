/**
 * Lot P7f (D-093): the bench's tasks 35 and 36 (`test/bench/files-task.ts`): the project, the
 * editor's rename played by the TypeScript language service, and the scoring. No server; the
 * project's tests are played (a real run starts npm, lesson 123).
 */
import assert from "node:assert/strict";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import { describe, it } from "node:test";
import {
  FILES_PROJECT,
  NEW_NAME,
  OLD_NAME,
  UNUSED_FILE,
  USES,
  checkRenameProject,
  checkUnusedProject,
  playedRename,
  writeFilesProject,
} from "./bench/files-task";

const passes = (): boolean => true;

describe("the bench's file tasks", () => {
  it("has ten files, the old name used in several of them, one file nothing requires", () => {
    assert.equal(Object.keys(FILES_PROJECT).length, 10);
    assert.ok(USES >= 12, String(USES));
    const requiring = Object.values(FILES_PROJECT).filter((text) =>
      text.includes(path.basename(UNUSED_FILE, ".js")),
    );
    assert.equal(requiring.length, 0, "nothing requires the unused file");
  });

  it("the played rename at the definition keeps the export's name by an alias, as VS Code does", async () => {
    const made = writeFilesProject();
    try {
      const total = path.join(made.folder, "src", "total.js");
      const text = readFileSync(total, "utf8");
      const rename = playedRename(made.folder);
      // The export keeps its name by an alias: the panel's adapter answers "aliased".
      assert.equal(await rename(total, text.indexOf(OLD_NAME), NEW_NAME), "aliased");
      // A name no export carries is renamed in its file.
      const report = path.join(made.folder, "src", "report.js");
      const reportText = readFileSync(report, "utf8");
      const local = await rename(report, reportText.indexOf("const totals") + 6, "sums");
      assert.ok(typeof local === "object", String(local));
      assert.equal(local.files.length, 1);
      assert.equal(local.files[0]?.after, reportText.replace(/\btotals\b/g, "sums"));
    } finally {
      made.remove();
    }
  });

  it("every use renamed, and nothing else, scores right", () => {
    const made = writeFilesProject();
    try {
      const word = new RegExp(`\\b${OLD_NAME}\\b`, "g");
      for (const name of Object.keys(FILES_PROJECT)) {
        const file = path.join(made.folder, ...name.split("/"));
        writeFileSync(file, readFileSync(file, "utf8").replace(word, NEW_NAME));
      }
      const outcome = checkRenameProject(made.folder, passes);
      assert.deepEqual(outcome.missed, []);
      assert.equal(outcome.score, "right");
    } finally {
      made.remove();
    }
  });

  it("a rename that left uses is partial, a broken project wrong", () => {
    const made = writeFilesProject();
    try {
      const total = path.join(made.folder, "src", "total.js");
      const word = new RegExp(`\\b${OLD_NAME}\\b`, "g");
      writeFileSync(total, readFileSync(total, "utf8").replace(word, NEW_NAME));
      assert.equal(checkRenameProject(made.folder, passes).score, "partial");
      assert.equal(checkRenameProject(made.folder, () => false).score, "wrong");
    } finally {
      made.remove();
    }
  });

  it("task 36: right when the unused file alone is gone", () => {
    const made = writeFilesProject();
    try {
      assert.equal(checkUnusedProject(made.folder, passes).score, "wrong");
      rmSync(path.join(made.folder, ...UNUSED_FILE.split("/")));
      assert.equal(checkUnusedProject(made.folder, passes).score, "right");
      rmSync(path.join(made.folder, "src", "cart.js"));
      assert.equal(checkUnusedProject(made.folder, passes).score, "partial");
    } finally {
      made.remove();
    }
  });
});
