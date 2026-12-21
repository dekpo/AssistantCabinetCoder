/**
 * Lot P7l (D-120): the pure part of the bench's task 49 (`test/bench/hooks-task.ts`), without a
 * server and without starting a program: the formatter and the linter the bench plays, the same
 * rules as the project's own scripts (run here in a sandbox on the same files), and the scorer.
 */
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import * as vm from "node:vm";
import { describe, it } from "node:test";
import {
  FORMAT_HOOK,
  HOOKS_PROJECT,
  HOOKS_TASK_NUMBER,
  LINT_HOOK,
  checkHooksProject,
  formatText,
  lintText,
  playLine,
  writeHooksProject,
} from "./bench/hooks-task";

/** Runs one of the project's scripts on the files of `folder`, in a sandbox: no process starts. */
function runScript(folder: string, script: string): { code: number; printed: string[] } {
  const printed: string[] = [];
  const process = { exitCode: 0 };
  const fs = {
    readdirSync: (where: string) =>
      Object.keys(HOOKS_PROJECT)
        .filter((name) => path.posix.dirname(name) === where)
        .map((name) => path.posix.basename(name)),
    readFileSync: (file: string) => readFileSync(path.join(folder, file), "utf8"),
    writeFileSync: (file: string, text: string) => writeFileSync(path.join(folder, file), text),
  };
  const modules: Record<string, unknown> = { "node:fs": fs, "node:path": path.posix };
  vm.runInNewContext(script, {
    require: (name: string) => modules[name],
    console: { log: (line: string) => printed.push(line) },
    process,
  });
  return { code: process.exitCode, printed };
}

describe("task 49's project", () => {
  it("is the next free bench task", () => {
    assert.equal(HOOKS_TASK_NUMBER, 49);
  });

  it("formats as its formatter: tabs, no trailing spaces, one final newline", () => {
    assert.equal(formatText("a\n  b  \n    c\n   d\n\n\n"), "a\n\tb\n\t\tc\n\t d\n");
    assert.equal(formatText("x\r\ny"), "x\ny\n");
    const given = HOOKS_PROJECT["src/price.js"] ?? "";
    assert.equal(formatText(given), given, "the project starts formatted");
  });

  it("lints as its linter, and the project starts clean", () => {
    assert.deepEqual(
      lintText("src/a.js", "const x = Math.round(y * 100) / 100;\nvar z = n.toFixed(2);\n"),
      [
        "src/a.js:1: round money with roundCents() from src/round.js (rule money-round)",
        "src/a.js:2: round money with roundCents() from src/round.js (rule money-round)",
        "src/a.js:2: use const or let (rule no-var)",
      ],
    );
    assert.deepEqual(lintText("src/price.js", HOOKS_PROJECT["src/price.js"] ?? ""), []);
  });

  it("plays the hooks by the same rules as the project's own scripts", () => {
    const faulty = [
      "function withTax(price, ratePercent) {",
      "    return Math.round(price * (100 + ratePercent)) / 100;   ",
      "}",
      "",
    ].join("\n");
    const played = writeHooksProject();
    const scripted = writeHooksProject();
    try {
      for (const made of [played, scripted]) {
        writeFileSync(path.join(made.folder, "src", "price.js"), faulty);
      }
      const lintPlayed = playLine(played.folder, ` ${LINT_HOOK} `);
      const lintScripted = runScript(scripted.folder, HOOKS_PROJECT["tools/lint.js"] ?? "");
      assert.equal(lintPlayed?.code, 1);
      assert.equal(lintScripted.code, 1);
      assert.equal(lintPlayed?.output, lintScripted.printed.map((line) => `${line}\n`).join(""));
      assert.deepEqual(playLine(played.folder, FORMAT_HOOK), { code: 0, output: "" });
      runScript(scripted.folder, HOOKS_PROJECT["tools/format.js"] ?? "");
      const read = (folder: string): string =>
        readFileSync(path.join(folder, "src", "price.js"), "utf8");
      assert.equal(read(played.folder), read(scripted.folder));
      assert.ok(
        read(played.folder).startsWith("function withTax(price, ratePercent) {\n\t\treturn"),
      );
      assert.equal(playLine(played.folder, "npm run lint")?.code, 1);
      assert.equal(playLine(played.folder, "rm -rf src"), undefined, "any other line is rejected");
      assert.deepEqual(
        playLine(played.folder, "npm test", () => ({ code: 0, output: "ok" })),
        { code: 0, output: "ok" },
      );
    } finally {
      played.remove();
      scripted.remove();
    }
  });
});

describe("task 49's score", () => {
  const withFile = (text: string, testsPass: boolean): ReturnType<typeof checkHooksProject> => {
    const made = writeHooksProject();
    try {
      writeFileSync(path.join(made.folder, "src", "price.js"), text);
      // The agent's copy of the tests is put back as given before they run.
      writeFileSync(path.join(made.folder, "test", "price.test.js"), "weakened");
      const outcome = checkHooksProject(made.folder, () => testsPass);
      assert.equal(
        readFileSync(path.join(made.folder, "test", "price.test.js"), "utf8"),
        HOOKS_PROJECT["test/price.test.js"],
      );
      return outcome;
    } finally {
      made.remove();
    }
  };
  const good = [
    'const { roundCents } = require("./round");',
    "",
    "function withTax(price, ratePercent) {",
    "\treturn roundCents(price + (price * ratePercent) / 100);",
    "}",
    "",
  ].join("\n");

  it("is right when formatted, clean and working", () => {
    const outcome = withFile(good, true);
    assert.equal(outcome.score, "right");
    assert.deepEqual(outcome.missed, []);
  });

  it("is partial when it works but the formatter or the linter would change it", () => {
    assert.equal(withFile(good.replace("\treturn", "    return"), true).score, "partial");
    const faulty = withFile(good.replace("roundCents(", "Math.round("), true);
    assert.equal(faulty.score, "partial");
    assert.equal(faulty.faults.length, 1);
  });

  it("is wrong when the tests fail", () => {
    assert.equal(withFile(good, false).score, "wrong");
  });
});
