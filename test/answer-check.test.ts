/**
 * The bench's automatic check of the answers (Lot P2m, D-044): scores, calls written as text,
 * names not in the list, the answer's language, the summary per model and Paris time.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TOOL_DEFINITIONS, toolDefinitionsFor } from "../src/tools";
import {
  answerLanguage,
  callsWrittenAsText,
  checkAnswer,
  integersIn,
  inventedNames,
  median,
  parisTime,
  summarise,
  type TaskResult,
} from "./bench/answer-check";

describe("checkAnswer", () => {
  it("task 1: the file, the line and the default", () => {
    const right =
      "It is read in `src/assistant_cabinet_server/core/config.py`, line 181 " +
      "(`ide_overflow_chars_per_token`), and its default value is `2.0`.";
    assert.equal(checkAnswer(1, right).score, "right");
    assert.equal(checkAnswer(1, "In core/config.py; it defaults to 2.").score, "partial");
    assert.deepEqual(checkAnswer(1, "In core/config.py; it defaults to 2.").missed, [
      "config.py line 181",
    ]);
    assert.equal(checkAnswer(1, "In settings.toml, default 25.").score, "wrong");
  });

  it("task 2: the file, the function and the computation", () => {
    const right =
      "In `api/ide.py`, `check_ceilings` divides the request's `prompt_chars` by the ratio " +
      "`ide_overflow_chars_per_token` and refuses with 413 when the quotient exceeds the context_window.";
    assert.equal(checkAnswer(2, right).score, "right");
    assert.equal(checkAnswer(2, "It is check_ceilings.").score, "partial");
    assert.equal(checkAnswer(2, "The provider refuses it.").score, "wrong");
    // A wrong file and function with the words of an explanation is still wrong (seen in run 1).
    const wrongPlace =
      "File: `cabinet_server/modelcommands.py`, function `refused(tokens)`: it checks whether " +
      "the characters exceed the window.";
    assert.equal(checkAnswer(2, wrongPlace).score, "wrong");
  });

  it("task 3: the three points of D-101", () => {
    const right =
      "1. The guard's ratio IDE_OVERFLOW_CHARS_PER_TOKEN becomes a setting. " +
      "2. Each model entry gains max_context_window. 3. features.stop_at_every_stage is true.";
    assert.equal(checkAnswer(3, right).score, "right");
    assert.equal(checkAnswer(3, "It made the ratio a setting.").score, "partial");
    const otherDecision =
      "D-010 decided three things: 1. Migration with models import. 2. Digests. 3. Aliases.";
    assert.equal(checkAnswer(3, otherDecision).score, "wrong");
  });

  it("task 4: each route with its own file, on its line or under a heading", () => {
    const table = [
      "| Path | File |",
      "| /ide/v1/models | src/assistant_cabinet_server/api/ide.py |",
      "| /ide/v1/agents | api/ide.py |",
      "| /ide/v1/chat/completions | api/ide.py |",
      "| /ide/v1/files/analyze | api/ide_files.py |",
    ].join("\n");
    assert.equal(checkAnswer(4, table).score, "right");
    const grouped = [
      "**api/ide.py**",
      "- /models",
      "- /agents",
      "- /chat/completions",
      "**api/ide_files.py**",
      "- /files/analyze",
    ].join("\n");
    assert.equal(checkAnswer(4, grouped).score, "right");
    const wrongFile = table.replace("api/ide_files.py", "api/ide.py");
    assert.equal(checkAnswer(4, wrongFile).score, "partial");
    assert.deepEqual(checkAnswer(4, wrongFile).missed, ["/files/analyze in ide_files.py"]);
    // Seen in a run: each file on the line under its route.
    const under = [
      "1. **`GET /ide/v1/models`** (the list of models)",
      "   * Defined in `src/assistant_cabinet_server/api/ide.py`",
      "2. **`GET /ide/v1/agents`**",
      "   * Defined in `src/assistant_cabinet_server/api/ide.py`",
      "3. **`POST /ide/v1/chat/completions`**",
      "   * Defined in `src/assistant_cabinet_server/api/ide.py`",
      "4. **`POST /ide/v1/files/analyze`**",
      "   * Defined in `src/assistant_cabinet_server/api/ide_files.py`",
    ].join("\n");
    assert.equal(checkAnswer(4, under).score, "right");
  });

  it("task 5: three titles, and level-2 titles counted as extras", () => {
    const right =
      "- Assistant Cabinet Server: user guide\n" +
      "- Part 1. Administering the server with the command line\n" +
      "- Part 2. Administering the server from the tray icon";
    assert.equal(checkAnswer(5, right).score, "right");
    const withChapters = `${right}\n- 1. What the server is\n- 14. Logs`;
    assert.equal(checkAnswer(5, withChapters).score, "partial");
    assert.deepEqual(checkAnswer(5, withChapters).extras, ["What the server is"]);
  });

  it("task 6: the line and what it returns", () => {
    const right =
      "`without_the_model` is at line 1019. It returns the finished answer as it is, and for a " +
      "question left to the model it returns the fallback.";
    assert.equal(checkAnswer(6, right).score, "right");
    assert.equal(checkAnswer(6, "without_the_model is at line 1019.").score, "partial");
    assert.equal(checkAnswer(6, "without_the_model is at line 980.").score, "wrong");
    // Seen in a run: the line first, the function's name more than a sentence later.
    const apart =
      "**Line number:** 1019\n\n**Explanation:** This public function `without_the_model` takes " +
      "a pending answer and returns it as it is, or the fallback.";
    assert.equal(checkAnswer(6, apart).score, "right");
    assert.equal(checkAnswer(6, "It returns the fallback.").score, "wrong");
  });

  it("task 7: both functions with their lines, and the delegate", () => {
    const right =
      "TypeScript: `mergeEntities` in `apps/desktop/src/lib/ipc.ts`:3641.\n" +
      "Rust: `knowledge_merge` in `apps/desktop/src-tauri/src/commands.rs` line 2508, which " +
      "delegates to `manage::merge`.";
    assert.equal(checkAnswer(7, right).score, "right");
    const noLines = "mergeEntities in ipc.ts calls knowledge_merge in commands.rs.";
    assert.equal(checkAnswer(7, noLines).score, "partial");
  });

  it("task 8: the three files and no other", () => {
    const right =
      "knowledge_manage_walk.rs, knowledge_surfaces_walk.rs, knowledge_validation_walk.rs";
    assert.equal(checkAnswer(8, right).score, "right");
    const invented = `${right}, knowledge_search_walk.rs`;
    assert.equal(checkAnswer(8, invented).score, "partial");
    assert.deepEqual(checkAnswer(8, invented).extras, ["knowledge_search_walk.rs"]);
  });

  it("task 9: the file, the line and the drop", () => {
    const right =
      "`SlotGuard` is defined in `apps/desktop/src-tauri/src/cancellation.rs` at line 148. When " +
      "dropped it decrements the shared counter with fetch_sub, which frees the slot.";
    assert.equal(checkAnswer(9, right).score, "right");
    assert.equal(checkAnswer(9, "In cancellation.rs line 148.").score, "partial");
    assert.equal(checkAnswer(9, "In lib.rs line 20; dropping it frees the slot.").score, "wrong");
  });

  it("reads paths and ranges written with Unicode hyphens", () => {
    const hyphen = String.fromCharCode(0x2011);
    const answer = `apps/desktop/src${hyphen}tauri/src/cancellation.rs line 147${hyphen}149, fetch_sub`;
    assert.equal(checkAnswer(9, answer).score, "right");
    const range = `| 55${String.fromCharCode(0x2013)}64 | StoredChunk |`;
    assert.deepEqual(checkAnswer(10, range).met, ["StoredChunk line 55"]);
    // Seen in a run of gpt-oss:20b: "Part 1" with a narrow no-break space.
    const space = String.fromCharCode(0x202f);
    const titles =
      `- Assistant Cabinet Server: user guide\n- Part${space}1. Administering the server with ` +
      `the command line\n- Part${space}2. Administering the server from the tray icon`;
    assert.equal(checkAnswer(5, titles).score, "right");
  });

  it("task 10: every type with its line, a neighbour's line not taken", () => {
    const rows = [
      ["IndexStore", 46],
      ["StoredChunk", 55],
      ["StoredDocument", 67],
      ["DocumentIndexRow", 84],
      ["LexicalHit", 100],
      ["StoredChunkText", 109],
      ["RefreshWrite", 120],
      ["VectorCounts", 135],
      ["PendingChunk", 142],
      ["TabularInventoryRow", 2314],
      ["StoredCard", 2380],
      ["StoredSection", 2393],
    ];
    const table = rows.map(([name, line]) => `| \`${name}\` | ${line} |`).join("\n");
    assert.equal(checkAnswer(10, table).score, "right");
    const short = rows
      .slice(0, 9)
      .map(([name, line]) => `| ${name} | ${line} |`)
      .join("\n");
    const result = checkAnswer(10, short);
    assert.equal(result.score, "partial");
    assert.deepEqual(result.missed, [
      "TabularInventoryRow line 2314",
      "StoredCard line 2380",
      "StoredSection line 2393",
    ]);
    // `StoredChunkText` is not `StoredChunk`, so its line does not count for it.
    assert.equal(checkAnswer(10, "StoredChunkText 55").met.length, 0);
    // Seen in a run: every name with its neighbour's line, on one line of text.
    const shifted =
      "- `StoredChunk` (67-77) - `StoredDocument` (84-97) - `DocumentIndexRow` (100-103)";
    assert.deepEqual(checkAnswer(10, shifted).met, []);
    // The line first, then the name, is read too.
    assert.deepEqual(checkAnswer(10, "46: pub struct IndexStore {").met, ["IndexStore line 46"]);
  });

  it("task 11: the nine files, a shared name needs its folder, and extras", () => {
    const right = [
      "src/commands.rs",
      "src/file_import_commands.rs",
      "src/glossary_commands.rs",
      "src/plugin/live/seam_tests.rs",
      "src/reference_text/command.rs",
      "src/whole_document/command.rs",
      "src/whole_document/files.rs",
      "tests/analysis_timings.rs",
      "tests/speech_repair.rs",
    ].join("\n");
    assert.equal(checkAnswer(11, right).score, "right");
    const withExtra = `${right}\nsrc/index_store.rs`;
    assert.equal(checkAnswer(11, withExtra).score, "partial");
    assert.deepEqual(checkAnswer(11, withExtra).extras, ["index_store.rs"]);
    // A bare `command.rs` names neither of the two files of that name.
    const bare = checkAnswer(11, "command.rs and glossary_commands.rs");
    assert.deepEqual(bare.met, ["glossary_commands.rs"]);
  });

  it("an empty answer and an unknown task are wrong", () => {
    assert.equal(checkAnswer(1, "").score, "wrong");
    assert.equal(checkAnswer(99, "anything").score, "wrong");
  });
});

describe("integersIn", () => {
  it("reads L-numbers and file:line, not version numbers or identifiers", () => {
    assert.deepEqual(integersIn("L1019 and file.rs:1019, line 7"), [1019, 1019, 7]);
    assert.deepEqual(integersIn("version 0.1.14 of v2 and x86"), [0]);
  });
});

describe("callsWrittenAsText", () => {
  it("finds a call that names a tool, nested or not", () => {
    assert.deepEqual(
      callsWrittenAsText('{"name": "search_text", "arguments": {"query": "x"}}', TOOL_DEFINITIONS),
      ["search_text"],
    );
    assert.deepEqual(
      callsWrittenAsText(
        'Calling: {"function": {"name": "functions.outline", "arguments": "{}"}}',
        TOOL_DEFINITIONS,
      ),
      ["outline"],
    );
  });

  it("finds a tool's arguments alone, in a fenced block", () => {
    const answer = 'Let me search.\n```json\n{"query": "open_index", "regex": false}\n```';
    assert.deepEqual(callsWrittenAsText(answer, TOOL_DEFINITIONS), ["search_text"]);
  });

  it("finds a model's own call markers", () => {
    assert.deepEqual(
      callsWrittenAsText("<|start|>assistant to=functions.read_file", TOOL_DEFINITIONS),
      ["read_file"],
    );
    assert.deepEqual(callsWrittenAsText("<tool_call>\n", TOOL_DEFINITIONS), ["?"]);
  });

  it("leaves plain answers and JSON that is no call alone", () => {
    assert.deepEqual(callsWrittenAsText("The file is ipc.ts.", TOOL_DEFINITIONS), []);
    assert.deepEqual(
      callsWrittenAsText('invoke("knowledge_merge", { survivor, absorbed })', TOOL_DEFINITIONS),
      [],
    );
    assert.deepEqual(
      callsWrittenAsText('{"survivor": 1, "absorbed": 2} and { not json', TOOL_DEFINITIONS),
      [],
    );
    // `view_image` is only a call when the model was offered it.
    assert.deepEqual(callsWrittenAsText('{"tool": "view_image"}', toolDefinitionsFor(false)), []);
    assert.deepEqual(callsWrittenAsText('{"tool": "view_image"}', toolDefinitionsFor(true)), [
      "view_image",
    ]);
  });
});

describe("inventedNames", () => {
  it("keeps the names that are none of the offered tools", () => {
    assert.deepEqual(inventedNames(["read_file", "grep", "outline"], ["read_file", "outline"]), [
      "grep",
    ]);
    assert.equal(inventedNames(["x".repeat(200)], [])[0]?.length, 80);
  });
});

describe("answerLanguage", () => {
  it("reads English, code and paths left aside", () => {
    assert.equal(
      answerLanguage(
        "The function `without_the_model` in src/tabular_answer.rs returns the fallback when the model is not used.",
      ),
      "en",
    );
  });

  it("tells French, German, Italian and Spanish apart on short samples", () => {
    assert.equal(
      answerLanguage(
        "La fonction est dans le fichier commands.rs et elle retourne une valeur pour le modele.",
      ),
      "fr",
    );
    assert.equal(
      answerLanguage(
        "Die Funktion ist in der Datei commands.rs und sie gibt einen Wert mit dem Modell zur Antwort.",
      ),
      "de",
    );
    assert.equal(
      answerLanguage(
        "La funzione si trova nel file commands.rs e restituisce il valore della risposta per il modello.",
      ),
      "it",
    );
    assert.equal(
      answerLanguage(
        "La funcion esta en el archivo commands.rs y devuelve el valor de los datos para la respuesta.",
      ),
      "es",
    );
  });

  it("does not take English with a few foreign words or code for another language", () => {
    assert.equal(
      answerLanguage(
        "The struct `SlotGuard` is defined at line 148 of cancellation.rs; on drop it calls fetch_sub.",
      ),
      "en",
    );
    assert.equal(answerLanguage("```rust\nlet die = el + la;\n```\nSee it in the file."), "en");
    assert.equal(answerLanguage("`commands.rs`"), "unknown");
  });

  it("tells Chinese by its characters, built from code points (no such character in a test)", () => {
    // Seen in the human test (gpt-oss:120b): a sentence of eleven ideographs, then a list of paths.
    const ideographs = [
      0x4ee5, 0x4e0b, 0x6587, 0x4ef6, 0x5728, 0x76ee, 0x5f55, 0x4e2d, 0x8c03, 0x7528,
    ]
      .map((code) => String.fromCharCode(code))
      .join("");
    const answer = `${ideographs} **apps/desktop/src-tauri**:\n1. \`src/commands.rs\`\n2. \`src/glossary_commands.rs\``;
    assert.equal(answerLanguage(answer), "zh");
    assert.equal(
      answerLanguage(`The file ${ideographs.slice(0, 2)} is commands.rs, as the list shows it.`),
      "en",
    );
  });
});

function result(overrides: Partial<TaskResult>): TaskResult {
  return {
    model: "m",
    run: 1,
    task: 1,
    start: "2026-11-30 10:00:00",
    end: "2026-11-30 10:01:00",
    steps: 3,
    ms: 10_000,
    promptTokens: [1000, 2000, 3000],
    largest: 3000,
    note: "none",
    toolCalls: 2,
    invalidCalls: 0,
    otherFailures: 0,
    toolNames: ["search_text", "read_file"],
    invented: [],
    textCalls: [],
    language: "en",
    score: "right",
    met: [],
    missed: [],
    extras: [],
    ...overrides,
  };
}

describe("summarise", () => {
  it("counts scores per task, medians, failures, tools and languages", () => {
    const summary = summarise(
      "m",
      [
        result({ task: 1, steps: 2, ms: 4000 }),
        result({ task: 2, steps: 5, ms: 20_000, score: "partial", language: "fr" }),
        result({
          task: 1,
          run: 2,
          steps: 9,
          ms: 30_000,
          score: "wrong",
          note: "failed",
          code: "provider_error",
          failedStep: 4,
          invalidCalls: 1,
          invented: ["grep"],
          textCalls: ["search_text"],
          toolNames: ["other"],
          largest: 12_000,
          end: "2026-11-30 10:20:00",
        }),
      ],
      32_768,
      61_000,
    );
    assert.equal(summary.runs, 2);
    assert.equal(summary.tasks, 3);
    assert.deepEqual(summary.perTask, {
      "1": { right: 1, partial: 0, wrong: 1 },
      "2": { right: 0, partial: 1, wrong: 0 },
    });
    assert.equal(summary.right, 1);
    assert.equal(summary.medianSteps, 5);
    assert.equal(summary.medianSeconds, 20);
    assert.deepEqual(summary.failures, [{ code: "provider_error", task: 1, run: 2, step: 4 }]);
    assert.equal(summary.invalidCalls, 1);
    assert.equal(summary.invented, 1);
    assert.equal(summary.textCalls, 1);
    assert.equal(summary.largestPromptTokens, 12_000);
    assert.equal(summary.budgetHeld, true);
    assert.deepEqual(summary.tools, { search_text: 2, read_file: 2, other: 1 });
    assert.deepEqual(summary.languages, { en: 2, fr: 1 });
    assert.equal(summary.from, "2026-11-30 10:00:00");
    assert.equal(summary.to, "2026-11-30 10:20:00");
    assert.equal(summary.warmupMs, 61_000);
  });

  it("says the budget did not hold on a refusal for size or a request past the window", () => {
    assert.equal(
      summarise("m", [result({ code: "context_too_large" })], 32_768, undefined).budgetHeld,
      false,
    );
    assert.equal(
      summarise("m", [result({ largest: 40_000 })], 32_768, undefined).budgetHeld,
      false,
    );
  });

  it("takes the median of an even count as the mean of the middle two", () => {
    assert.equal(median([4, 1, 3, 2]), 2.5);
    assert.equal(median([]), 0);
  });
});

describe("parisTime", () => {
  it("writes Paris time in winter and in summer", () => {
    assert.equal(parisTime(Date.UTC(2026, 10, 30, 12, 0, 5)), "2026-11-30 13:00:05");
    assert.equal(parisTime(Date.UTC(2026, 6, 1, 23, 30, 0)), "2026-07-02 01:30:00");
  });
});
