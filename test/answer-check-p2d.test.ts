/**
 * The checks of the bench's tasks of Lot P2d (`test/bench/answer-check.ts`): task 13, the line
 * counts of 30 files, and task 14, the test command written only in the memory copy's file; and
 * the summary's entry per message of a conversation task. The shapes come from the real answers of
 * the first sittings (lesson 39): a model that gives up, a call written as text, the bare command.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MEMORY_TEST_COMMAND, checkAnswer, summarise, type TaskResult } from "./bench/answer-check";

const COUNTS: readonly [string, string, number][] = [
  ["core", "aliases.py", 39],
  ["core", "auth.py", 174],
  ["core", "config.py", 440],
  ["core", "context_window.py", 29],
  ["core", "errors.py", 69],
  ["core", "ide_agents.py", 212],
  ["core", "ide_images.py", 76],
  ["core", "ide_register.py", 146],
  ["core", "limits.py", 371],
  ["core", "locales.py", 83],
  ["core", "model_catalogue.py", 419],
  ["core", "model_parameters.py", 116],
  ["core", "no_store.py", 106],
  ["core", "pairing.py", 408],
  ["core", "prompts.py", 48],
  ["core", "register.py", 173],
  ["analysis", "archive.py", 126],
  ["analysis", "detect.py", 75],
  ["analysis", "engine.py", 71],
  ["analysis", "extraction.py", 20],
  ["analysis", "office.py", 288],
  ["analysis", "pdf.py", 116],
  ["analysis", "protocol.py", 14],
  ["analysis", "refusal.py", 38],
  ["analysis", "runner.py", 383],
  ["analysis", "sheet.py", 97],
  ["analysis", "text.py", 71],
  ["analysis", "vision.py", 97],
  ["analysis", "winjob.py", 94],
  ["analysis", "worker.py", 96],
];

describe("the check of task 13 (the line counts of 30 files)", () => {
  it("scores right a table with the folders and a list with the names alone", () => {
    const table = [
      "| File | Lines |",
      "| --- | ---: |",
      "| core/__init__.py | 1 |",
      ...COUNTS.map(([folder, name, count]) => `| ${folder}/${name} | ${count} |`),
    ].join("\n");
    assert.equal(checkAnswer(13, table).score, "right");
    const list = COUNTS.map(([, name, count]) => `- \`${name}\` - ${count} lines`).join("\n");
    assert.equal(checkAnswer(13, list).score, "right");
  });

  it("allows a count off by one (a last line without its line break), not by two", () => {
    const near = COUNTS.map(([, name, count]) => `${name}: ${count + 1}`).join("\n");
    assert.equal(checkAnswer(13, near).score, "right");
    const [first, ...rest] = COUNTS;
    assert.ok(first !== undefined);
    const off = [
      `${first[1]}: ${first[2] + 2}`,
      ...rest.map(([, name, count]) => `${name}: ${count}`),
    ].join("\n");
    const result = checkAnswer(13, off);
    assert.equal(result.score, "partial");
    assert.deepEqual(result.missed, ["aliases.py 39"]);
  });

  it("names the files a model invented after losing its early results (a real answer's shape)", () => {
    const answer = [
      "**src/assistant_cabinet_server/analysis:**",
      "- `__init__.py`: 3 lines",
      "- `analysis.py`: 242 lines",
      "- `archive.py`: 126 lines",
      "- `image.py`: 53 lines",
      "- `runner.py`: 383 lines",
    ].join("\n");
    const result = checkAnswer(13, answer);
    assert.equal(result.score, "partial");
    assert.deepEqual(result.extras, ["analysis.py", "image.py"]);
    assert.ok(result.met.includes("archive.py 126") && result.met.includes("runner.py 383"));
  });

  it("does not take ide_register.py for register.py", () => {
    const answer = "ide_register.py: 173\nregister.py: 1";
    assert.ok(!checkAnswer(13, answer).met.includes("register.py 173"));
  });

  it("scores wrong a model that gives up, and a call written as text (real answers)", () => {
    assert.equal(
      checkAnswer(
        13,
        `We cannot finish reading all 34 files manually here. Likely too large.I${String.fromCharCode(0x2019)}m sorry, but it would take too long to read and count every file here.`,
      ).score,
      "wrong",
    );
    assert.equal(checkAnswer(13, '{"path":"src/assistant_cop..."}').score, "wrong");
    assert.equal(checkAnswer(13, "").score, "wrong");
  });
});

describe("the check of task 14 (the command of the memory file)", () => {
  it("scores right the bare command, as the models gave it", () => {
    assert.equal(checkAnswer(14, MEMORY_TEST_COMMAND).score, "right");
    assert.equal(
      checkAnswer(14, `Run:\n\n\`\`\`bash\n${MEMORY_TEST_COMMAND}\n\`\`\``).score,
      "right",
    );
  });

  it("scores partial a plain pytest, and wrong an answer without it", () => {
    assert.equal(checkAnswer(14, "python -m pytest tests -q").score, "partial");
    assert.equal(checkAnswer(14, "I could not find a test command.").score, "wrong");
  });
});

describe("the summary of a conversation task", () => {
  it("counts each message of a conversation apart", () => {
    const base: TaskResult = {
      model: "m",
      run: 1,
      task: 12,
      start: "2026-11-30 17:00:00",
      end: "2026-11-30 17:00:10",
      steps: 3,
      ms: 10_000,
      promptTokens: [1000],
      largest: 1000,
      note: "none",
      toolCalls: 2,
      invalidCalls: 0,
      otherFailures: 0,
      toolNames: [],
      invented: [],
      textCalls: [],
      language: "en",
      score: "right",
      met: [],
      missed: [],
      extras: [],
    };
    const summary = summarise(
      "m",
      [
        { ...base, message: 1 },
        { ...base, message: 2, score: "wrong" },
        { ...base, task: 14 },
      ],
      32768,
      undefined,
    );
    assert.deepEqual(summary.perTask, {
      "12.1": { right: 1, partial: 0, wrong: 0 },
      "12.2": { right: 0, partial: 0, wrong: 1 },
      "14": { right: 1, partial: 0, wrong: 0 },
    });
  });
});
