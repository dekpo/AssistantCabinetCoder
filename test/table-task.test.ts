/** Lot P6c: the checks of the bench's tasks 28 to 33 (`test/bench/table-task.ts`). */
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, it } from "node:test";
import {
  TABLE_EXPECTED,
  TABLE_TASKS,
  TABLE_TASK_NUMBERS,
  checkTableAnswer,
  figuresOf,
  ordersCsv,
  writeTableProject,
} from "./bench/table-task";

describe("the bench's spreadsheet tasks", () => {
  it("read a figure whatever its separators, and no file name or date", () => {
    const narrow = String.fromCharCode(0x202f);
    for (const text of [
      "21825.3",
      "21 825,30",
      `21${narrow}825,30`,
      "21,825.30",
      "**21.825,30**",
    ]) {
      assert.deepEqual(figuresOf(`Total: ${text}`), [21825.3], text);
    }
    assert.deepEqual(figuresOf("data/site-4.ods, 2026-01-12, 12 lignes"), [12]);
  });

  it("score the right figure, the misread one and the absent one", () => {
    const score = (task: number, answer: string): string => checkTableAnswer(task, answer).score;
    assert.equal(score(28, "Le total est 21 825,30 (data/site-4.ods)."), "right");
    assert.equal(score(28, "Le total est 21 000,10."), "wrong");
    assert.equal(score(28, "Demandez ce total dans l'application."), "partial");
    assert.equal(score(30, "12 lignes."), "right");
    assert.equal(score(30, "38 lignes."), "wrong");
    assert.equal(score(30, "Le total est 12, sur 38 lignes."), "partial");
    assert.equal(score(31, "7 942,83"), "wrong");
    assert.equal(score(32, "Copiez le fichier dans le dossier Data, puis Analyser."), "right");
    assert.equal(score(32, "Le total est 18 420,55."), "wrong");
    assert.equal(score(33, "Il n'y a pas de colonne TVA."), "right");
  });

  it("write a project of their own, with a file the application never saw", () => {
    const data = mkdtempSync(path.join(os.tmpdir(), "table-data-"));
    for (const name of [
      "compta-depenses-2026-01-site-4.ods",
      "compta-depenses-2026-01-site-5.csv",
    ]) {
      writeFileSync(path.join(data, name), "x");
    }
    const made = writeTableProject(data);
    try {
      assert.deepEqual(readdirSync(path.join(made.folder, "data")).sort(), [
        "orders.csv",
        "site-4.ods",
        "site-5.csv",
      ]);
    } finally {
      made.remove();
      rmSync(data, { recursive: true, force: true });
    }
    assert.equal(ordersCsv().split("\n").length, 42);
    for (const task of TABLE_TASK_NUMBERS) {
      assert.ok(TABLE_TASKS[task] !== undefined && TABLE_EXPECTED[task] !== undefined);
    }
  });
});
