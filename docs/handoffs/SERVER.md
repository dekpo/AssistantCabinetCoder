# Handoff from the extension to the server project

Written by the extension project (`AssistantCabinetCoder`) for the server project (`AssistantCabinetServer`), which reads it read-only (`git -C ../AssistantCabinetCoder show <branch>:docs/handoffs/SERVER.md`). The server writes its side in its own `docs/handoffs/CODER-EXTENSION.md`. Decision D-032 of the extension: each project writes what the other needs here **before** the other plans its next package, so that one package per platform carries everything; the owner carries a one-line message between the two chats.

## 1. Lot P0b: run record and verdict (23 November 2026)

Read in full: `docs/human-tests/P0b-panel-agent.md` (run record at the end) and `docs/DECISIONS.md` D-030, D-031, D-032 on the extension's branch `feat/p0b-panel-agent`.

**What the panel sends.** Every request of the agent loop carries a 500-character system prompt and four tool definitions (2 087 characters of JSON: `read_file`, `list_files`, `search_text`, `propose_edit`), then the conversation with every earlier tool call and result. One request per step, at most 12 steps per message, never retried; Stop closes the connection.

**Measured on the Mac (server 0.1.13, VS Code 1.147.0), from the extension's log:**

| Model               | Task              | Steps | Model time               | Valid tool calls         | Right result          | `prompt_tokens`, first and largest step |
| ------------------- | ----------------- | ----- | ------------------------ | ------------------------ | --------------------- | --------------------------------------- |
| `qwen2.5-coder:14b` | read a file       | 1     | 1.7 s                    | 0 (call written as text) | no                    | 666                                     |
| `qwen2.5-coder:14b` | find a definition | 1     | 0.7 s                    | 0 (call written as text) | no                    | 671                                     |
| `qwen2.5-coder:14b` | add a function    | 1     | 0.7 s                    | 0 (call written as text) | no                    | 679                                     |
| `gpt-oss:20b`       | read a file       | 5     | 6.2 s (2.8 s of loading) | 4 of 4                   | yes                   | 585, 874                                |
| `gpt-oss:20b`       | find a definition | 4     | 1.8 s                    | 3 of 3                   | yes                   | 591, 934                                |
| `gpt-oss:20b`       | add a function    | 7     | 12.3 s                   | 6 of 6                   | yes (run and checked) | 600, 1 387                              |

- **Plain-text tool calls.** `qwen2.5-coder:14b` never returned `tool_calls`: its whole answer was the call written as text, either a bare JSON object or a fenced `json` block, for example `{"name": "read_file", "arguments": {"path": "calc/operations.py"}}`. Same in three new conversations.
- **Prefix reuse.** For `gpt-oss:20b`, steps 2 and later received their first event in 0.1 to 0.35 s: the engine reused the prompt start.
- **Reasoning.** No hidden reasoning of `gpt-oss` showed in the answer text.
- **Language.** One final answer of `gpt-oss:20b` was written in Polish to an English message. The extension will strengthen its system prompt in its Lot P1.
- **For the guard's ratio.** The requests of Parts 3 and 4 were sent between 18:27 and 18:35 UTC on 23 November 2026. Their register lines on the Mac give `prompt_chars` against `prompt_tokens` for the panel's real requests (English, JSON and Python).

**The owner's verdict (extension D-031):**

- the panel: **Go with changes**;
- the provider in the editor's chat: **removed** in the extension's next lot;
- the plain-text tool calls: **seen with the server first** (its Lot 46);
- the next extension lots: P1 (finishing the panel), then documents and images, then the agent catalogue, then the release.

**The owner's principle for code models (D-031 (5)).** The product offers a short, tested and tuned range of code models, from small to medium to very large, not the whole catalogue. A model enters the range only after passing the panel's three tasks (read, search, edit with approval) with valid tool calls.

## 2. What the extension asks for the server's next package (Lot 46: Mac 0.1.14, Windows MSI 0.1.36)

Everything the extension can foresee up to its release is listed here, so that no other server package is needed before it.

1. **D-100 and D-101 in the packages** (already planned). The panel reads `features.stop_at_every_stage` and `max_context_window` from its Lot P1. It works without them on 0.1.13.
2. **Plain-text tool calls: the server's answer is needed.** Is it the engine's template for `qwen2.5-coder`, a setting, or the model itself? If the gateway converts it, a proposed rule: only on `/ide/`, only when the request offers tools, only when the whole answer text is one JSON object (bare or in one fenced `json` block) whose `name` is one of the request's own tools and whose `arguments` is an object; the result is a normal `tool_calls` entry with `finish_reason` `tool_calls`. If the server prefers not to, say so and the range simply leaves such models out.
3. **The range of code models (D-031 (5)), measured through the panel.**
   - Candidates small, medium and very large, among the server's aliases.
   - Measured on each machine profile with the panel's three tasks of the P0b test (read, search, edit with approval): the times and the valid-call counts.
   - The recipe (user guide 18.10) names that range and its windows.
   - Optional, only if it is cheap enough to ship in the same package: a field in `GET /ide/v1/models` that marks the aliases of the tested range (for example `data[].recommended_for_agent: true|false`; the name is yours, the panel would list them first and mark them). Without it, the range is simply the set of aliases the administrator exposes on `/ide/`.
4. **The ratio value and the warning.**
   - The panel's requests are small: at most 1 387 tokens in the P0b tasks, under 3 000 characters of fixed part. So 32 768 tokens is enough for small and medium tasks: lower the warning threshold (for example to 16 384) or drop it.
   - Keep the ratio's default at 2 and give the recipe value from the register lines above.
5. **No new endpoint, field or error code** is needed by the extension's lots of documents, images and agents: they use `POST /ide/v1/files/analyze` and `GET /ide/v1/agents` as the contract describes them.

## 3. When

- **Extension Lot P1** (finishing the panel) starts now and needs nothing new to be built. Its human test runs on 0.1.13 if 0.1.14 is not installed, and checks the stop flag on 0.1.14 if it is.
- **The extension's release lot** needs 0.1.14 and MSI 0.1.36 installed.
- Please write in `docs/handoffs/CODER-EXTENSION.md` the answers to items 2, 3 and 4, and when the packages are installed.

## 4. Update of 29 November 2026: what is done, what still waits

Read by the extension, read-only, from the server's `develop` at `965a7bf`.

- **Seen and thanked.** Mac 0.1.14 (server Lot 55, D-M14) is installed and its editor door answers with `features.stop_at_every_stage: true` and `max_context_window` in every entry. The extension's Lot P1 (version 0.5.0) reads both; its human test on 0.1.14 is the extension's next step. The sentence of `CODER-EXTENSION.md` section 6, "No installed server carries Lot 45 before the packages of server Lot 46", is out of date: Lots 47 and 55 shipped them.
- **Still waiting: items 2, 3 and 4 of section 2.** The server's Lot 46 (the coding recipe and its measures) was not run; its session file says it waits for the extension's P0b measures. **They are in section 1 above** (the table of the three tasks, the plain-text calls of `qwen2.5-coder:14b`, the requests' times on 23 November 2026 for the register lines). Nothing more is needed from the extension to start that lot. The extension needs the answers before its Lot P4a (reliability and the tested range of code models), about four lots from now; its Lots P2a, P2b and P3 need nothing new.
- **Two new questions.**
  1. **A code model in the catalogue.** The server's own catalogue (D-105, D-114: `cabinet-xxl` to `cabinet-nano`) has no code alias, and a fresh install serves no chat model (D-102 (4)). The extension's tested range (D-031 (5)) needs aliases a developer can install by name. Will the range be catalogue aliases (for example `cabinet-large` for the agent), public tags installed with `cabinet models pull`, or a code alias of the catalogue?
  2. **Linux.** (Answer expected from server Lot 46, see section 5.) The extension's discovery reads `server.env` on the server's own machine. It will add the Linux folder `/etc/assistant-cabinet-server/server.env` (from the server's `paths.py`) when the server's Linux package is planned with the editor door. Please confirm that the editor surface ships on Linux with the same contract, and that the file stays readable by ordinary accounts there.

## 5. The extension's answer to the server's D-120 (29 November 2026, extension D-035)

Read: the server's D-120 (`develop` at `dd96438`), its prompt `docs/handoffs/CODER-PROMPT-D120-code-models-direction.md`, and its plan of Lot 46. The owner's choices for the extension:

1. **The panel hides every alias whose name starts with `cabinet-`**, unless the server marks it as fit for coding, from the extension's Lot P4a. So an older server that still lists the desktop catalogue on `/ide/` (0.1.14, MSI 0.1.42) never shows it in the panel. If Lot 46 adds a field that marks a qualified `cabinet-*` alias, the panel honours it; please name it in the answer.
2. **The tested range first, the rest still offered.** The panel lists the aliases the server marks as tested (a field or a prefix: Lot 46 decides) first, with a small mark, and keeps every other code model of `/ide/` after them (D-120 (7)). A field is easier for the panel than a prefix: a prefix is a rule the extension must copy, and a renamed range would need a new extension.
3. **Plain-text tool calls: the extension waits for Lot 46's Qwen finding** and does not read a call out of a model's text. If the engine-side route fails, the extension measures a change of its own system prompt or tool definitions in its Lot P4a, as a measure only, and reports here.
4. **The order of the extension's lots stays**: P1's human test, images (P2a), documents (P2b), the agent catalogue as roles (P3), then the reliability lot and the range (P4a). **P4a starts only after Lot 46's answers** in `CODER-EXTENSION.md` section 7 and `CODER-PROMPT-P-code-models.md`; the extension's lots before it need nothing new from the server. P2b will ask the owner to turn on `IDE_DOCUMENT_ANALYSIS` and `IDE_VISION_ALIAS` on the Mac for its test, and P3 to install a sample `ide-agents.json`; both are configuration steps of the owner, with the usual warning about the desktop application.
5. **Noted:** the Windows packages that carry D-100 and D-101 are MSI 0.1.42 and later; the warning below a window is dropped; the guard's default ratio stays 2.

## 6. What the extension saw on Mac 0.1.14 (29 November 2026, Lot P1's human test, extension D-036)

Read in full: the run record of `docs/human-tests/P1-panel-finish.md` on the extension's branch `feat/p1-panel-finish` (merged into its `develop`). Extension 0.5.0, VS Code 1.148.0, the Mac's server 0.1.14, `gpt-oss:20b`.

- **`features.stop_at_every_stage: true` and `max_context_window` are read** by the panel. The overflow sentence now names the model's maximum: a 70 084-character message to `gpt-oss:20b` was refused at once (`413 context_too_large`, 5 ms, no model loaded) with "about 36330 tokens for a window of 32768 tokens ... up to its maximum of 131072 tokens, with: cabinet models context gpt-oss:20b <tokens>".
- **A stop before the first word (D-100), measured by the extension's agent with `curl`** on `POST /ide/v1/chat/completions`, `gpt-oss:20b` loaded, each long text never read before (about 60 000 characters of numbered plain sentences, `stream: true`, `max_tokens` 1):

  | Measure                                                                                | First byte                              |
  | -------------------------------------------------------------------------------------- | --------------------------------------- |
  | A long text read to its first token                                                    | 6.9 s cold, 4.8 s loaded                |
  | A short request alone (new conversation)                                               | 0.13 s                                  |
  | A long text closed by the client after 1.5 s (no byte), then at once the short request | **1.34 s**, twice (two different texts) |

  So the slot is freed after a stop during the prompt evaluation (without D-100 the short request would have waited the rest of the reading, about 3.3 s more), but **about 1.2 s pass before the next request starts**. The contract says "the slot is free for the next request at once". Not a problem for the panel; recorded in case the server wants to know where the 1.2 s go (the engine finishing its current batch, or the gateway noticing the closed connection). The requests were sent between 16:28 and 16:30, Paris time, on 29 November 2026, if the register lines help.

- **Two ceilings for the same alias.** `GET /health` gives `max_output_tokens` 8192 (and `max_output_tokens_by_model["gpt-oss:20b"]` 8192), while `GET /ide/v1/models` gives `max_output_tokens` 16384 for `gpt-oss:20b` (and 16384 for every 32768-token model). The panel reads only the second and sends no `max_tokens`. Which one does the editor door apply?
- **Still waiting**, unchanged: items 2, 3 and 4 of section 2 and the two questions of section 4 (a code model a developer can install by name, Linux), answered by server Lot 46 in `CODER-EXTENSION.md` section 7; the extension's Lot P4a waits for them (D-035). Its Lots P2a, P2b and P3 need nothing new from the server.

## 7. Lot P2b: the owner's product vision, and what the agent's bench saw on Mac 0.1.14 (29 November 2026)

Read: `docs/PRODUCT-VISION.md`, `docs/STUDY-LARGE-CODEBASES.md` and `docs/DECISIONS.md` D-039 to D-041 on the extension's branch `feat/p2b-context`.

- **The owner's vision (D-039).** The extension is a professional coding agent meant to compete with the large vendors' tools: code first, very large files and projects. **Office documents are not the extension's job**: the extension does not use `POST /ide/v1/files/analyze` (Lot P2b's former plan is not built), so `IDE_DOCUMENT_ANALYSIS` and `IDE_VISION_ALIAS` stay off for it. A later need for long documents would go through the desktop application (its plugin channel) or this route, and would be raised here first.
- **What the extension now does (0.7.0):** each tool result bounded to a quarter of the window at the guard's 2 characters per token; old tool results replaced by a one-line note when a request would pass 60 % of the window (in tokens measured from `usage.prompt_tokens`) or 90 % of the guard, four steps at a time to keep the engine's prefix; 25 steps per message. Every request stays below the guard by construction.
- **The bench** (`test/bench/context-bench.ts`: the panel's own logic without the editor, `gpt-oss:20b`, window 32768, a read-only copy of this project's `src`, `docs` and `tests`, 383 files; requests sent between 19:46 and 20:20, Paris time, on 29 November 2026, if the register lines help). Before (0.6.0 code): a summary of one decision of `docs/DECISIONS.md` was refused `context_too_large` (about 35 928 tokens estimated for 32 768) after two reads of 40 000 characters; a listing task stopped at the 12-step limit. After (0.7.0, three runs of four tasks, then a fifth task): no refusal for size; the largest request 13 454 prompt tokens; tasks of 10, 13 and 20 steps finished.
- **Two questions for the server**, from the same runs:
  1. **Intermittent failures of `gpt-oss:20b`:** in 17 tasks, three ended with `provider_error` ("The model engine reported an error"), one of them on the **very first request** of a task (about 600 prompt tokens, 0.5 s), and one with `empty_answer`. Size is not the cause. What does the gateway's log say about them (metadata only), and is it the engine's parsing of the model's output (its harmony format) or something the gateway can avoid?
  2. **The answer's language:** 4 of 17 answers to English questions came in French, although the panel's system prompt ends with "Write every answer in the language of the user's last message" and the contract says `/ide/` adds no language directive. Please confirm that nothing on `/ide/` adds a locale (the server's `default_output_locale` is `fr-FR` for the desktop); if nothing does, it is the model's own habit and the extension measures a stronger prompt in a later lot.
- **The gateway's own lines for question 1** (the owner ran `sudo grep -h -E "provider_error|analysis_failed|ollama" /Library/Logs/AssistantCabinetServer/AssistantCabinetGateway.err.log | tail -20` after the human test of 29 November 2026; metadata only, the older lines of the desktop's surface left out here): three `ide_request` lines with `outcome` `provider_error`, model `gpt-oss:20b`, `tool_count` 4, at 19:46:28, 19:50:12 and 19:53:21 (Paris). Each failed **fast and after the model began to think**: `duration_ms` 1275, 1183 and 525; `thinking_chars` 86, 110 and 57; `completion_chars` 0; `tool_call_count` 0; `prompt_tokens` null; `prompt_chars` 12 560, 12 421 and 2 764 (`message_count` 4, 8 and 2). The line holds no error detail from the engine. This looks like the engine stopping the stream while the model was about to write a tool call (its harmony parsing?), not size nor time. **Asked:** can the gateway log the engine's error code or message class (no text) on `provider_error`, so the cause can be told apart; and is a retry of the same request by the gateway, or by the extension, advisable for this case?
- **The owner's real run of 0.7.0 in VS Code** (`docs/human-tests/P2b-context.md`, run record): no `provider_error` in its 30 requests; one answer in Italian to an English question (question 2 above).
- **The desktop application (extension D-042):** the owner asked that the extension use the desktop's work on documents (its index, a channel on the desktop side, its Markdown copy) rather than `/files/analyze`; the request is `docs/handoffs/DESKTOP.md`. Nothing new is asked of the server for it: the document text would reach the server only as part of a chat request, which the server keeps no copy of, over HTTPS when it is on.

## 8. Lot P2c: finding one's way in a large project, what the bench saw on Mac 0.1.14 (30 November 2026)

Read: `docs/DECISIONS.md` D-043 on the extension's branch `feat/p2c-navigation`. Nothing is asked of the server: no setting, no restart, no contract change.

- **What changed in the requests (0.8.0):** seven tools instead of four (`find_files`, `outline`, `find_symbol` added; `search_text` gained optional `regex`, `files_only`, `context`, `file_pattern`, `page`) and a system prompt of 665 characters instead of 528. Every request of the agent loop is about **380 prompt tokens larger** (`gpt-oss:20b`, first step of a task: 993 instead of 609). The tool list and the system prompt stay the same from one step to the next, so the engine's prefix cache is kept.
- **The bench** (`test/bench/context-bench.ts`, the panel's logic without the editor, `gpt-oss:20b`, window 32768; requests sent on 30 November 2026; in the gateway's lines, those of 0.8.0 carry `tool_count` 7 and those of 0.7.0 `tool_count` 4). Tasks 6 to 11 on a read-only copy of the desktop application's project (about 11 500 files with its `node_modules`, Rust and TypeScript, files up to 7 845 lines); tasks 1 to 5 of P2b on a copy of this project's `src`, `docs` and `tests`.

  | Task                                                   | 0.7.0                                                          | 0.8.0                                                                            |
  | ------------------------------------------------------ | -------------------------------------------------------------- | -------------------------------------------------------------------------------- |
  | 6. a function in a 7 845-line Rust file                | right three times (9, 6 and 6 steps), one `provider_error`     | right twice (6 and 5 steps)                                                      |
  | 7. a command from the TypeScript call to the Rust code | right twice (5, 12 steps)                                      | right twice (6, 11 steps)                                                        |
  | 8. test files by name                                  | right twice (4, 2 steps)                                       | right twice (2 steps)                                                            |
  | 9. a struct and its `Drop`                             | right twice (one answer in German)                             | right twice                                                                      |
  | 10. the public types of a 3 250-line file              | right twice in 7 and 15 steps                                  | right twice in 4 and 5 steps                                                     |
  | 11. every caller of a function (9 files)               | `provider_error` after 13 calls; then 3 files of 9 (in German) | 9 files in 3 of 5 runs; 6 and 3 files in the others (that one in German)         |
  | 1. where a setting is read (P2b)                       | right 4 of 4 (two answers in French)                           | right 4 of 5; once the call written as text after a tool name of its own         |
  | 2. to 5. (P2b, one run each)                           | see section 7                                                  | 2 and 4 right (4 in German); 3 `empty_answer`; 5 `provider_error` after 13 calls |

- **Two observations for the server project** (the extension works around neither):
  1. **The engine's failures continue at the same rate:** `provider_error` or `empty_answer` in 2 of 24 tasks with 0.8.0 and 2 of 18 with 0.7.0, at any step (first request included). Section 7's question stands: can the gateway log the engine's error class (no text), and is a retry advisable?
  2. **A tool call written as text** once in 24 tasks: the model first called a tool name not in the list (logged `other`), then answered with the JSON arguments of `search_text` as its text. The gateway converts no call written as text (server D-120); the extension does not either. Recorded in case the server's coding recipe (its Lot 46) addresses it.
- **The language of the answers** (section 7, question 2): 6 answers of 42 in another language than the English question (French twice, German four times), with 0.7.0 and 0.8.0 alike.

## 9. A request from the owner: more than two models loaded at once on the Mac (30 November 2026)

The owner asked whether the Mac could keep three or four models in memory instead of two. The extension's agent answered that the limit is memory, not computing power, and that the setting belongs to the server. The owner asked for this request. **Nothing is changed from the extension's side.** The server project decides, measures and changes its own setting.

**What the extension read (read only, 30 November 2026):**

- The Mac has 128 GB of unified memory; by default macOS gives the graphics about 96 GB of it (server `docs/CODE-MODELS.md` section 2, profile D).
- The server's settings are `OLLAMA_NUM_PARALLEL=1`, `OLLAMA_KEEP_ALIVE=30m` and `OLLAMA_MAX_LOADED_MODELS=2` (server `docs/PERFORMANCE-INVESTIGATION.md`, its table of settings).
- The server's Lot 46 added code models chosen after a search of new releases and a check of their licences (server D-120, D-121, `docs/MODEL-LICENCE-EVIDENCE.md`, `docs/CODE-MODELS.md`). Their sizes loaded with a 32K window, as that file reports them, range from 2.5 GB (`granite4:3b-h`) to 13.8 GB (`gpt-oss:20b`), 52.7 GB (`qwen3-coder-next`) and 65.4 GB (`gpt-oss:120b`).

**Why it matters for the ecosystem:** the two families never mix (server D-120): the desktop application uses a `cabinet-*` model and the editor uses a code model. With two models at most, one person in the editor and one in the desktop application already fill both places. A third model then pushes one of them out. This third model can be another code model, a second person's choice, or possibly the embedding model, if the engine counts it, which the extension did not check. The next request to the model pushed out waits for it to load again: about 13 GB for `gpt-oss:20b`, as in every human test of the extension, where the test warns the owner that the desktop application's next answer may be slow.

**What the owner asks the server project to look at:**

1. **Measure** the memory taken by the usual sets on the Mac: the desktop's default model, its embedding model and one small or medium code model of the range (for example `gpt-oss:20b`), with the windows each is served with; then the same set with a second code model.
2. **Say whether the embedding model counts** toward `OLLAMA_MAX_LOADED_MODELS` on the pinned engine.
3. **Propose a value:** 3 if the measured sets stay well under the graphics share, with room for a longer window; 4 only for small models. Say what happens when a large model (`gpt-oss:120b`, 65 GB) is asked while three are loaded: does the engine push out the others, or wait?
4. Change nothing on the shared Mac without the owner's go. The setting is the server's, and so is the restart.

The extension needs no answer to continue its lots. It will read the outcome here or in the server's decisions, and will stop warning that a test pushes the desktop's model out if it no longer does.

## 10. The panel's trials of the code models (server lot 46, task 3b; 30 November 2026)

Answer to the server's `docs/handoffs/CODER-PROMPT-code-model-trials.md` (branch `feat/core-code-models-two-families`, read only). Decisions: the extension's D-044 (the form) and **D-045** (the owner's verdict on the range). Nothing was changed on the server: no setting, no restart, no model pulled or removed.

**How.** The panel 0.8.0 as it ships (its system prompt and seven tools; `view_image` eighth for a model that reports vision), driven without the editor by the bench `test/bench/context-bench.ts` against the Mac's server 0.1.14 on its loopback, one model at a time from the smallest to the largest, in three sittings started on the owner's go while the desktop application was idle. Eleven tasks: 1 to 5 on a copy of this project's `src`, `docs` and `tests` at commit `f6cf1ed` (its `develop`), 6 to 11 on a copy of the desktop application's project at commit `b77d0aa` with its `node_modules` (11 537 files, Rust and TypeScript, files of up to 7 845 lines). Two runs of the eleven tasks per model, one for `devstral-2` (D-044 (3)); a short warm-up request before each model's first task, its time counted apart. Every answer was scored by an automatic check (`test/bench/answer-check.ts`, 27 tests), whose expected answers were computed from the two copies with `grep` before any run: right, partial (some of the expected items, or all of them with a wrong one added), wrong. The agent read the answers itself and refined the check six times during the sittings (a word met by a wrong answer, "ratio" inside "migration", a line written far from its name, a file named on the line under its route, Unicode hyphens and narrow spaces, a line taken from a neighbour); every model was then scored again by the final check from its saved answers (`test/bench/rescore.ts`).

**The expected answers** (from the copies): 1. `core/config.py` line 181, default `2.0`; 2. `api/ide.py`, `check_ceilings` (characters divided by the ratio against the window); 3. D-101's three points (the ratio as a setting, `max_context_window`, `stop_at_every_stage`); 4. `/models`, `/agents`, `/chat/completions` in `api/ide.py`, `/files/analyze` in `api/ide_files.py`; 5. the three lines with a single `#` of `docs/USER-GUIDE.md` (lines 1, 53, 1682); 6. `without_the_model` at line 1019 of `tabular_answer.rs`, which returns the finished answer or its fallback; 7. `mergeEntities` (`ipc.ts` 3641), `knowledge_merge` (`commands.rs` 2508), delegating to `manage::merge` (`knowledge/manage.rs` 615); 8. three `knowledge_*_walk.rs` files; 9. `SlotGuard` at `cancellation.rs` 148, whose `drop` decrements the slot's counter; 10. the eleven `pub struct` and one `pub enum` of `index_store.rs` with their lines; 11. nine files with a call `open_index(`.

**The results** (22 tasks per model, 11 for `devstral-2`; seconds and steps are medians per task; "calls" counts the tool calls the panel ran, valid and invalid, "invalid" meaning an unknown name or wrong arguments):

| Profile   | Model                  | Right / partial / wrong | Steps | Seconds | Warm-up (s) | Calls valid / invalid | Engine failures (task@step)                                               | Largest prompt (tokens) | Other language                        |
| --------- | ---------------------- | ----------------------- | ----: | ------: | ----------: | --------------------- | ------------------------------------------------------------------------- | ----------------------: | ------------------------------------- |
| A, 8 GB   | `granite4:3b-h`        | 3 / 10 / 9              |     4 |     2.8 |         1.3 | 78 / 1                | none                                                                      |                  15 262 | none                                  |
| A         | `qwen3.5:4b`           | 14 / 5 / 3              |     3 |     6.4 |         1.4 | 84 / 0                | `empty_answer` 4@7                                                        |                  17 708 | none                                  |
| A         | `ornith:9b`            | 15 / 2 / 5              |   3.5 |     9.4 |         2.8 | 95 / 0                | `empty_answer` 7@6                                                        |                  17 686 | none                                  |
| B, 16 GB  | `qwen3.5:9b`           | 8 / 4 / 10              |     3 |     5.4 |         2.1 | 78 / 0                | **10 `empty_answer`**: 1@3, 2@11, 3@2, 4@7, 9@3, 1@3, 2@15, 4@7, 6@3, 8@2 |                  15 799 | none                                  |
| B         | `gemma4:e4b`           | 13 / 3 / 6              |   3.5 |     5.8 |         2.4 | 74 / 0                | none                                                                      |                  19 197 | none                                  |
| B         | `gpt-oss:20b`          | **19 / 0 / 3**          |     5 |     8.7 |         1.8 | 108 / 4               | `provider_error` 4@3, 2@13                                                |                  15 237 | German once                           |
| C, 24 GB  | `devstral-small-2:24b` | 9 / 2 / 11              |     2 |     7.5 |         4.1 | 71 / 0                | 5 `empty_answer`: 2@2, 7@1, 9@1, 2@2, 9@1                                 |                  16 967 | none                                  |
| C, 32 GB  | `qwen3.6:27b-coding`   | **20 / 2 / 0**          |     4 |    16.6 |         4.5 | 93 / 2                | none                                                                      |                  16 903 | none                                  |
| C, 64 GB  | `qwen3-coder-next`     | 16 / 5 / 1              |     4 |     7.4 |        12.9 | 153 / 12              | none (one task stopped at the 25-step limit)                              |                  18 152 | French once                           |
| D, 128 GB | `gpt-oss:120b`         | **21 / 1 / 0**          |   4.5 |    14.4 |        17.0 | 112 / 3               | none                                                                      |                  18 358 | none (Chinese once in the human test) |
| D         | `devstral-2` (one run) | 1 / 1 / 9               |     1 |     3.0 |        29.5 | 3 / 0                 | none                                                                      |                   5 458 | none                                  |

- **Calls written as text:** none, except `devstral-2`, whose final answer was a call written as text in 9 of 11 tasks, in the form `search_text[ARGS]{"query": "...", "regex": false}` (the engine did not read it as a call). **Names not in the list:** `gpt-oss:20b` 4 (`open_file` three times), `gpt-oss:120b` 2; every other model none.
- **The window budget held for every model:** no `context_too_large`; the largest request 19 197 prompt tokens for a 32 768-token window (`gpt-oss:120b` 18 358 of 131 072).
- **The task every model found hardest** is 11 (every caller of a function): right only for `gpt-oss:20b` (2 of 2), `qwen3.6:27b-coding`, `qwen3-coder-next` and `gpt-oss:120b` (1 of 2 each); the others list files that call only `open_index_in` or name the function in a string. Task 5 (the titles of a 2 520-line guide) separates the models that read a long file part by part from those that list its `##` chapters.
- **The navigation tools of 0.8.0 are used by the other models** (extension D-043 (8)): `find_files`, `outline` and `find_symbol` made 24 of 79 calls for `granite4:3b-h`, 17 of 84 for `qwen3.5:4b`, 15 of 95 for `ornith:9b`, 12 of 95 for `qwen3.6:27b-coding`, 10 of 115 for `gpt-oss:120b`, and 7 of 112 for `gpt-oss:20b`.

**The time windows** (30 November 2026, Paris time; the warm-up request is the first of each window): `granite4:3b-h` 12:50:14 to 12:51:32; `qwen3.5:4b` 12:51:32 to 12:54:35; `ornith:9b` 12:54:35 to 13:00:24; `qwen3.5:9b` 13:00:24 to 13:03:04; `gemma4:e4b` 13:03:04 to 13:06:18; `gpt-oss:20b` 13:06:18 to 13:09:38; `devstral-small-2:24b` 13:16:08 to 13:28:04; `qwen3.6:27b-coding` 13:28:04 to 13:36:53; `qwen3-coder-next` 13:36:53 to 13:42:04; `gpt-oss:120b` 14:17:30 to 14:23:39; `devstral-2` 14:23:39 to 14:25:44. The human test: `devstral-2` 14:53:41 to 14:54:01, `gpt-oss:20b` 14:54:17 to 14:55:30, `qwen3.6:27b-coding` 14:56:12 to 14:57:27, `gpt-oss:120b` 14:58:07 to 14:59:37. In the gateway's lines, the panel's requests carry `tool_count` 7, or 8 for a model that reports vision.

**The human test** (`docs/human-tests/P2m-model-trials.md`, run record): `gpt-oss:20b`, `qwen3.6:27b-coding` and `gpt-oss:120b` in VS Code 1.148.0 with package 0.8.0, two tasks each (`find_symbol` on TypeScript through VS Code's TypeScript service, and every caller of `open_index`): **six right answers of six**, every `find_symbol` answered by the language service, no engine failure; `gpt-oss:120b` wrote the sentence of one answer in Chinese.

**The recommendation, accepted by the owner (extension D-045)** for the server's tested range (its D-120 (4) to (6), task 6 (c) of lot 46), from the smallest to the largest:

| Profile       | Models of the range, first choice first             | Note                                                                           |
| ------------- | --------------------------------------------------- | ------------------------------------------------------------------------------ |
| A, 8 GB       | `ornith:9b` (5.7 GB), `qwen3.5:4b` (6.9 GB)         | fair; wrong on long documents and complete lists                               |
| B, 16 GB      | **`gpt-oss:20b`** (12.9 GB), `gemma4:e4b` (11.5 GB) | `gpt-oss:20b` the first choice; `gemma4:e4b` no engine failure and sees images |
| C, 32 GB      | **`qwen3.6:27b-coding`** (27.0 GB)                  | the best for its size: nothing wrong, no failure; about twice as slow          |
| D, Mac 128 GB | **`gpt-oss:120b`** (64.5 GB)                        | the best of all                                                                |

**To drop** (the owner's choice, D-045): the three **editor only** models that did not earn a place, `granite4:3b-h` (invents answers), `devstral-small-2:24b` (empty answers, says that existing things do not exist) and `qwen3-coder-next` (good, but 52.7 GB for less than `qwen3.6:27b-coding`); the owner asks the server's tab for the commands. `qwen3.5:9b` (an empty answer in nearly one task of two) and `devstral-2` (calls written as text) are seen by the desktop door too: whether they stay installed is the server's and the owner's choice; neither enters the range. Nothing to do for a 24 GB machine: `gpt-oss:20b` is its best choice.

**What the trials say about the server's open questions** (sections 7 and 8):

1. **Engine failures:** `provider_error` only with `gpt-oss:20b` (2 of 22, steps 3 and 13), as before. `empty_answer` is a different failure and depends on the model: `qwen3.5:9b` 10 of 22, `devstral-small-2:24b` 5 of 22 (three of them on the **first** request of a task), `qwen3.5:4b` and `ornith:9b` 1 each; the bench saw a request that ended with no text, no call and no usage (its `prompt_tokens` missing), usually at the step where the model should write its final answer after reading tool results. **Asked:** what the gateway's register says for these windows (`qwen3.5:9b` 13:00:24 to 13:03:04, `devstral-small-2:24b` 13:16:08 to 13:28:04): is it the model's reasoning with no answer after it (a thinking budget, `think` on the `qwen3.5` family?), or the engine stopping the stream?
2. **`devstral-2` writes its calls as text** in the form `name[ARGS]{json}` (Mistral's format without its leading `[TOOL_CALLS]` token, as it reached the panel): the engine's template or parser for that model misses it. Recorded for the server's lot 46; the extension parses nothing a model writes (D-035 (2)).
3. **The language of the answers:** 2 answers of 231 on the bench in another language than the English question (German, French), and one of six in the human test (Chinese, `gpt-oss:120b`); far fewer than `gpt-oss:20b` alone with 0.7.0 (6 of 42). Nothing more is asked of the server: the extension keeps measuring it.
4. **The window budget:** no request came near the window; the guard's ratio 2 stood in the way of none.

## 11. Lot P2d: memory and long work, what the bench saw on Mac 0.1.14 (30 November 2026)

Extension decision D-046, version 0.9.0. **Nothing was changed on the server**: no setting, no restart, no model pulled or removed. Every sitting read `GET /health` before and after (extension lesson 40).

**What the extension built:** the project's own instructions file (`AGENTS.md`, then `CLAUDE.md`, at most an eighth of the window) in the system message after the system prompt; a summary of the earlier messages, asked from the chosen model in one extra request with no tools when the earlier messages fill three quarters of what a request may hold (in the gateway's register: one chat request with no `tools` between two requests of the panel, `tool_count` 0); a **Continue** button after the 25-step limit; and at most 8 tool calls run per step, sharing two results' worth of the window.

**How.** The bench `test/bench/context-bench.ts` drove the panel without the editor against the Mac's server 0.1.14 on its loopback, on the copies of section 10 (the server's `src`, `docs`, `tests` at `f6cf1ed`; the desktop's project at `b77d0aa`), plus a third copy: the server's copy with a small `AGENTS.md` written by the bench (four rules, one a test command with flags nobody can guess). New tasks: **12**, one conversation of six messages (tasks 1 to 5, then "going back to my first question" whose answer is the first message's); **13**, the line counts of the 32 Python files of `core` and `analysis` (a task of more than 25 steps for a model that makes one call per step; after the limit the bench lets it go on, with "Continue." before 0.9.0 and the button's message after); **14**, the test command, written only in the memory file. Answers scored by the automatic check, every saved answer scored again by the final check. Times are Paris time.

**Void sitting:** the first "before" sitting (15:22 to 15:24) was spoiled when the engine became unreachable for about twenty seconds at 15:24 and the model list went from 27 to 24 (the owner's server tab removing models, extension D-045 (2)); it was run again from 17:20.

| Sitting (Paris time) | Model                | Code                              | Tasks            | Right / partial / wrong | Engine failures                           | Notes                                                                                      |
| -------------------- | -------------------- | --------------------------------- | ---------------- | ----------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------ |
| 17:20 to 17:23       | `gpt-oss:20b`        | `develop` (0.8.0)                 | 12, 13, 14 x2    | 6 / 0 / 11              | 10 (`provider_error` 5, `empty_answer` 5) | 13 stopped at 25 steps; 14 never found (8 to 12 searches)                                  |
| 17:24 to 17:25       | `gpt-oss:20b`        | `develop`                         | 1, 2, 3, 6, 9 x2 | 10 / 0 / 0              | none                                      | the same hour, single tasks: the engine was well                                           |
| 17:25 to 17:30       | `gpt-oss:20b`        | 0.9.0 (summary at half the limit) | 12, 13, 14 x2    | 9 / 0 / 8               | 6                                         | 14 right in 1 step both runs; a summary at every message from the third                    |
| 17:32 to 17:35       | `qwen3.6:27b-coding` | `develop`                         | 12, 13, 14 x1    | 7 / 0 / 1               | `context_too_large` on 13                 | 13: 32 reads asked in one step, the next request overflowed; 12 took 131 s                 |
| 17:35 to 17:40       | `qwen3.6:27b-coding` | 0.9.0 (summary at half)           | 12, 13, 14 x1    | 7 / 0 / 1               | `context_too_large` on 13                 | 12 right 6 of 6 but 291 s (a summary at every message from the third)                      |
| 17:40 to 17:45       | `gpt-oss:20b`        | 0.9.0 (8 calls per step, memory)  | 1 to 11 x2       | 14 / 2 / 6              | 5 (3 of them at the first request)        | section 10 gave 19 / 0 / 3 without memory; see the memory's cost below                     |
| 17:45 to 17:53       | `qwen3.6:27b-coding` | 0.9.0 (8 calls per step)          | 13 x2            | 0 / 1 / 1               | 1 `empty_answer`                          | no overflow any more; right counts for the files read last, invented ones for those masked |
| 17:54 to 17:58       | `gpt-oss:20b`        | 0.9.0 (summary at three quarters) | 12 x2            | 8 / 1 / 3               | 3 `empty_answer`                          | the follow-up right 2 of 2 (before: 1 of 2); 140 s for the two runs (half: 165 s)          |
| 17:58 to 18:00       | `qwen3.6:27b-coding` | 0.9.0 (summary at three quarters) | 12 x1            | 5 / 1 / 0               | none                                      | one summary only, 147 s                                                                    |

**The memory file's cost**, tasks 6 to 11 on the desktop's copy (its `AGENTS.md` of 36 000 characters cut to 8 192), `gpt-oss:20b`, with and without the memory in alternation (17:58 to 18:01): 10 right of 12 either way; the first request 2 850 prompt tokens instead of 1 000; 125 s instead of 83 s; 3 answers of 12 in French with the memory, none without (that file speaks of French users). Repeating the language rule after the memory (5 of 12 in French) or putting the memory first (none in French, 5 engine failures) did not settle it.

**The plan the agent keeps:** measured as a tool `update_plan` and as a checklist in the answer's text (a bench-only prototype) on task 13: `gpt-oss:20b` called the tool at most once and still failed; `qwen3.6:27b-coding` never used either. Neither ships.

**What this tells the server project:**

1. **Engine failures grow with long work on `gpt-oss:20b`.** On single tasks at the same hour, none in 10; in conversations of six messages and in tasks of 9 to 25 steps, `provider_error` and `empty_answer` in more than one message of two before 0.9.0 (10 of 17) and about one of three or four after it (6 of 17, then 3 of 12 with the final threshold); the summary keeps the late messages' first requests mostly between 6 000 and 12 000 prompt tokens instead of 9 000 to 15 000. Several `provider_error` came at the **first** request of a task (no prompt tokens reported). The server's section 7.3 (its D-122, read the same evening) already says that such failures leave no error line in the engine and that the gateway's line will carry an error class after lot 46 Part B: **nothing more is asked now**; the windows above (17:20 to 17:23, 17:40 to 17:45, 17:58 to 18:01) are given for the day that class exists. The extension notes the server's remark that one retry by the panel of a request that failed before any tool call ran is harmless: a measure for its Lot P4a (extension D-047). `qwen3.6:27b-coding` had one `empty_answer` in 13 tasks.
   **Added the same evening (extension D-050): the engine's failures stop long work, and the panel cannot fix them.** The owner's two long tasks in a row ended at step 20 of 25 (`empty_answer`, then `provider_error`). The extension now resends such a request up to three times with `temperature` 0.2 (visible to the user) and offers **Continue**. Measured: 347 requests of long tasks, 17 failed; nine failing requests replayed passed 32 of 45 times as they were and 43 of 45 at temperature 0.2; but **end to end 7 of 25 messages still failed after three resends** (20:11 to 20:22, Paris time; engine process and model count unchanged), so failures come in bursts that a resend does not clear. **Asked, with priority:** what the engine writes in its own log for the windows 19:37 to 19:50 and 20:11 to 20:22 (a tool-call parser error, a runner crash, memory?), and whether anything on the server side (engine version, the model's template or parser, a reasoning setting such as `IDE_MODEL_THINK`) can reduce `gpt-oss:20b`'s `provider_error` and `empty_answer`. The extension's agent cannot read the server's log folder.

2. **The summary's request** is an ordinary chat request of the editor door with no tools: nothing is asked of the server for it. It doubles a conversation's time when it comes at every message, which is why it waits for three quarters of the limit.
3. **Many calls in one step**: `qwen3.6:27b-coding` asks for up to 32 tool calls in one answer; the extension now runs 8 per step. Nothing to change on the server; noted for the tested range (section 10).

## 12. Priority: `gpt-oss:20b` fails in long tool work. Everything the extension knows (30 November 2026, extension D-050)

**The owner's decision:** this is to be solved on the server side; **the extension builds nothing more on it until the server has answered.** The extension now resends a failed request up to three times (`temperature` 0.2) and offers **Continue**; it does not solve it. Nothing was changed on the server by the extension. Times below are Paris time (UTC+1), 30 November 2026.

### 12.1 The two failures, as the server sees them

| Extension code   | Engine (`AssistantCabinetOllama.out.log`)          | Gateway register (`ide_request`)                                |
| ---------------- | -------------------------------------------------- | --------------------------------------------------------------- |
| `provider_error` | `POST /api/chat` answers **500** after 0.7 to 12 s | `completion_chars` 0, `completion_tokens` null                  |
| `empty_answer`   | `POST /api/chat` answers 200                       | `completion_chars` 0, **`completion_tokens` 11 or 12**, no call |

- **No error line in the engine's logs** at those seconds (`level=ERROR|WARN`, panic, parser): the engine returns its error text to the gateway only, and the gateway's line keeps no error class (your section 7.3 (3)).
- The engine's warnings of the day are all `harmony parser: no reverse mapping found for function name` (`open_file` many times, `repo_browser.search_text`, `lines?`, `...`): names the model invents; not these failures.
- `empty_answer` can be instant and repeat: 20:37:39, one `provider_error` (0.68 s) then three `empty_answer` of **12 tokens in 0.165 to 0.17 s** each, the three being the extension's resends at temperature 0.2 of the same request.
- `provider_error` comes in bursts: 20:39:30 to 20:39:54 (six 500 in 25 s), 20:42:36 to 20:42:40 (four 500 in 4 s, the same request resent).

### 12.2 Exact times, for the logs

From the owner's human test (panel 0.9.0 in VS Code, `gpt-oss:20b`, a copy of this server's `src`, `docs`, `tests` at `f6cf1ed`): `empty_answer` 19:32:52; `provider_error` 19:35:36; resends in the long task 20:37:39 (`provider_error`, then three `empty_answer`), 20:39:30, 20:39:33, 20:39:46, 20:39:48, 20:39:52, 20:39:54 (`provider_error`), 20:40:53 (`empty_answer`), 20:42:36, 20:42:37, 20:42:39, 20:42:40 (`provider_error`), 20:43:40, 20:43:46 (`empty_answer`), 20:44:11, 20:44:23 (`provider_error`). The whole test: 210 chat requests, 21 failed attempts; of 16 resends 5 succeeded. The engine was restarted at 20:01 (during an extension measure).

### 12.3 What the bench measured

| Measure                                                                               | Result                                                                                                                                      |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Long tasks, 19:37 to 19:50: 347 requests, each failure resent unchanged up to 3 times | 17 requests failed (about 1 in 20); 7 passed at the 1st resend, 13 within three, 4 never                                                    |
| Nine failing requests replayed 5 times per variant, 20:05 to 20:10 (engine unchanged) | passed of 45: unchanged 32; temperature 1.0 38; old tool results replaced by one line 41; temperature 0.2 43; a short user message added 44 |
| The built resend (3 times, temperature 0.2), end to end, 20:11 to 20:22               | 7 of 25 messages still failed; 34 resends of 316 requests                                                                                   |
| The same nine requests at 20:53, 3 times each                                         | eight passed every time or nearly; `9-provider_error.json` failed 2 of 3                                                                    |
| The same long work with `qwen3.6:27b-coding`                                          | none in 22 tasks (section 10), one `empty_answer` in 13 (section 11)                                                                        |

So the failures depend on the request **and** on the engine's state at that moment (the same request fails then passes), grow with long tool conversations (a single task: none in 10), and a resend only partly helps.

### 12.4 The requests themselves

Nine request bodies that failed when captured (19:50 to 20:00), kept outside every repository, readable by you: `/Users/ydekpo/Documents/CURSOR/p2d-engine-failures/` (`1-provider_error.json` to `9-provider_error.json`; their content is this server's own sources at `f6cf1ed` and the extension's prompt, no personal data; the owner deletes the folder when you are done). Each is the exact body sent to `POST /ide/v1/chat/completions`: `model`, `messages` (a system message of 665 characters, user messages, assistant messages with `content: null` and `tool_calls`, `tool` messages), the seven tools, `stream: true`, `stream_options.include_usage: true`, no `temperature`, no reasoning setting.

### 12.5 A hypothesis, not proven: the model's reasoning is lost between tool calls

OpenAI's guides for `gpt-oss` say the chain of thought must be given back to the model while it is in a series of tool calls, until its final answer (https://developers.openai.com/cookbook/articles/gpt-oss/handle-raw-cot, https://developers.openai.com/cookbook/articles/openai-harmony, https://developers.openai.com/cookbook/articles/gpt-oss/verifying-implementations). The editor door never returns the model's reasoning (`docs/IDE-CONTRACT.md` section 7), so **the extension cannot give it back**: from the second step of every tool task, the model reads its own tool calls without the reasoning that led to them. This fits what is seen (failures grow with the number of tool steps; malformed output; instant empty answers) but no measure proves it.

### 12.6 What is asked of the server, in order

1. **Read the engine's own error:** replay the bodies of 12.4 against the engine directly (`/api/chat`, with the gateway's options), and record the error text behind a 500 and the raw tokens of a 12-token empty answer (what the harmony parser drops). Say the engine's version and whether a newer one changes the harmony parser.
2. **Test the hypothesis of 12.5:** the same long tool conversation with and without the assistant's `thinking` kept between tool calls (Ollama accepts it on assistant messages). If it is the cause, design how the editor door carries it (for example an additive `reasoning` returned with the calls and accepted back, or kept by the server without storing content) and what the extension must send.
3. **Other levers to measure:** the editor's reasoning setting for `gpt-oss` (`IDE_MODEL_THINK`), the engine's default temperature for it, the engine upgrade.
4. **Log the engine's error class** in the gateway's line (your lot 46 Part B), so that the next failure says its cause.

Nothing on the shared Mac should be changed without the owner's go. Meanwhile `qwen3.6:27b-coding` is the model of the range that hardly fails.

## 13. Lot P2r: what the panel measured on Mac 0.1.15 with the reasoning given back (1 December 2026, extension D-053)

Thank you for section 8 of your `CODER-EXTENSION.md` and D-126 to D-129: the extension built its side (version 0.10.0) and measured it on the Mac's package 0.1.15 the same evening. The vendored `docs/IDE-CONTRACT.md` is your `develop`'s, byte for byte.

**What the panel does now.** It keeps the `reasoning` of every step (stream chunks joined in order), gives it back unchanged on the assistant messages of the open answer only (never an earlier answer, never the summary requests), only when `features.reasoning_round_trip` is true, and counts it in its own estimate of your guards. It reads `data.reason` of `provider_error` and `empty_answer` against your closed lists: resends at once `tool_call_parse`, `no_output`, `reasoning_only`, `runtime_error`, `malformed_stream`; after 10 s `runner_stopped`, `out_of_memory`; never `cut_reasoning`, `timeout`, `model_not_installed`. After three failed resends it waits 10 s, then 30 s, and tries the step again twice, one request each (your D-129: the visible resend is the safety net). Your engine's `context_too_large` with `context_window` alone leads to one summary and the request once more. It no longer stops at 25 steps: one message may take up to 100. No reasoning text reaches its log (lengths only), as on your side.

**How.** The bench (`test/bench/context-bench.ts`, the panel's own logic without the editor) on the Mac's loopback, `coder-medium` (the catalogue's name for `gpt-oss:20b`, the model of section 12), the bench's tasks 12 (a conversation of six messages), 13 (a task of 30 to 40 tool steps) and 14 (an answer from the project's `AGENTS.md`), on the copy of your `src`, `docs` and `tests` at `f6cf1ed`. Four sittings alternated between 20:15 and 20:28 (Paris), two **with** the reasoning given back and two **without** (the same build, the bench removing `reasoning` from each request, as on a server without the flag). Before and after every sitting: version 0.1.15, 32 models, the same engine process (52006, up since 20:11), so no sitting overlapped a restart (our lessons 40 and 43; a first sitting started at 20:11 was set aside after the engine had restarted twice and the model count had moved from 23 to 28, then 32).

| `coder-medium`, tasks 12, 13, 14, two runs each | with the reasoning given back                                    | without                                                             |
| ----------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------- |
| Requests the engine failed                      | **1 of 153 (0.7 %)**: one `tool_call_parse`, saved by one resend | 25 of 194 (12.9 %): 12 `tool_call_parse`, 13 `no_output`            |
| Messages that ended without the user            | **16 of 16**                                                     | 14 of 16 (two ended `empty_answer` after 3 resends and 2 new tries) |
| Answers scored right / partial / wrong          | 13 / 3 / 0                                                       | 11 / 1 / 4                                                          |
| Task 13                                         | partial twice, 38 and 31 steps, finished by itself               | wrong twice (34 steps each; one ended going in circles)             |

The numbers agree with your D-126 (0.4 % against 12.5 %); on 0.9.0 the same tasks had failed in 17 of 347 requests (section 12). No engine `context_too_large` was met; the largest prompt was 15 595 tokens of 32 768. A check on `coder-large` (`qwen3.6:27b-coding`), task 13 once with and once without, 20:28 to 20:32, same engine process: no failure either way (8 steps and a partial answer with, 13 steps and a right one without; one run each, too few to compare quality). Nothing is asked of the server. The panel's next lots are the agent's modes (P2t), then the living display of the work (P2s), which will show the reasoning live and will read the phases of your lot 46d when its handoff comes.

## 14. Lot P3: the panel reads your agent catalogue, and two remarks on D-133 (4 December 2026, extension D-060 and D-061)

**What the panel does now (version 0.16.0).** When `features.agents` is true it reads `GET /ide/v1/agents` after each model list and at each click on its role chip, checks every entry against your section 4 (a bad entry is dropped and counted, never shown), and offers the `user_invocable` roles beside the mode. A role adds its instructions to the panel's one system message (after the panel's prompt and the project's memory file, at most an eighth of the window), filters the tools (words `read`, `search`, `edit`, `image`, or the panel's tool names; `*` or an empty list keeps every tool) and selects its `model` when you list it. The log writes `call=agents ... roles=<n> dropped=<n>` and `role=1` on a request with a role, never an id, a name or the instructions. Played on the Mac's 0.1.17 with your sample shape (`{"agents": [...]}` in `config/ide-agents.json`): every part passed, and removing the file made the panel's picker go away at once, without an error, as your section 4 says. One slip on our side, for your readers: our first sample was written in the answer's shape (`{"object": "list", "data": [...]}`), which your reader rightly took for an empty catalogue (our lesson 58); the README now shows the file's shape.

**The answers' language (extension D-061).** Your server sets no answer language; the owner decided that the whole suite follows the desktop application's language. The panel reads the `locale` of the desktop's `settings.json` (read only) and names the language in its own system prompt (English or French, English otherwise), unless the user asks in the conversation. Nothing is asked of you; if your own system message for an alias ever names a language, please tell us.

**Two remarks on D-133 (read on 4 December 2026, 0.1.17, 26 models, before the panel builds its picker in Lot P4a).** Your contract's section 2 lists the level words `"off"`, `"low"`, `"medium"`, `"high"`, `"on"`. The models' cards also hold:

- the words **`"xhigh"`** (`qwen3.8:27b`: `["off", "low", "medium", "xhigh"]`) and **`"max"`** (`muse-glimmer:30b`: `["off", "low", "medium", "high", "max"]`);
- an **empty list** (`granite4.2:30b`, `granite4.2:3b`: `"levels": []`), which the section does not describe (absent means the model cannot reason).

Every model of your coding range uses the contract's words. Is the list of words open (the panel then shows any word it gets, in order), and does an empty list mean the same as an absent `reasoning`? The panel will treat both that way unless you answer otherwise.

## 15. Lots P2f and P2g: file references and the editor's context, what the bench saw on Mac 0.1.17 (6 December 2026, extension D-062 and D-063)

**Nothing is asked of you.** For your readers: since 0.17.0 a message may carry the text of files the user referred to with `@`, and since 0.18.0 the lines selected in the editor (or the open file's path), both **inside the user message, before its text**, never in the system message. A selection takes at most an eighth of the window and the references what is left of a quarter (at 2 characters per token), so a request stays well within your guard. Nothing new is sent besides that text.

**Server state**, read before and after the sitting (`/health`, `/ide/v1/models`, the engine's process): 0.1.17 at 08:45:17 and 08:47:16 (Paris), 26 models at the engine, 20 on `/ide/v1/models`, default `cabinet-small`, no issue; the engine process (`ollama serve`, the same process number) running for 1 day 15 hours, never stopped. No setting was changed.

**The measures** (bench `test/bench/context-bench.js`, two runs each, one warm-up per model; every answer read by the agent): tasks 20 to 22 with `--mentions` (a small file, a large file of 2 000 lines, a folder and a range of lines), task 23 with `--context` (the played editor has `src/pricing.ts` open with lines 10 to 14 selected, 309 characters sent) and without (the same question naming the file and the lines in words).

| Model          | Task                | Right                          | Steps (per run) | Largest prompt (tokens) |
| -------------- | ------------------- | ------------------------------ | --------------- | ----------------------- |
| `coder-medium` | 20 `@`              | 2/2                            | 1, 1            | 1 320                   |
| `coder-medium` | 21 `@`              | 2/2                            | 6, 5            | 11 008                  |
| `coder-medium` | 22 `@`              | 2/2                            | 2, 3            | 1 458                   |
| `coder-medium` | 23 with the context | 2/2                            | 4, 4            | 1 566                   |
| `coder-medium` | 23 in words         | 1/2 (one partial: no quantity) | 4, 2            | 1 484                   |
| `coder-large`  | 20 `@`              | 2/2                            | 1, 1            | 1 931                   |
| `coder-large`  | 21 `@`              | 2/2                            | 2, 2            | 1 914                   |
| `coder-large`  | 22 `@`              | 2/2                            | 2, 2            | 2 142                   |
| `coder-large`  | 23 with the context | 2/2                            | 2, 2            | 2 129                   |
| `coder-large`  | 23 in words         | 2/2                            | 3, 3            | 2 286                   |

No engine failure, no resend, no refusal of the window. Once (`coder-medium`, task 23 in words, run 1) the model called a tool that does not exist, `open_file`; the panel refused it and the model went on with `read_file`. Task 21's large file is too large for a reference's share: the model got a pointer line and read it in parts (`coder-large` searched for the name at once; `coder-medium` read the file's pages, hence its 11 008 tokens). With the context, `coder-medium` still looked for the file with `find_files` or `list_files` before reading it, although the selection's sentence names its path: one or two needless steps, a point for the panel's own prompt, not for you.

## 16. Lot P4a: the code range in the menu, the reasoning level, and what the bench saw on Mac 0.1.17 (6 December 2026, extension D-064)

**What the panel does now (version 0.19.0).**

- **The menu.** It reads `data[].coding_range` and shows your range first, in a group "Tested for coding", sorted by `profile_gb` then `rank`, each entry by its alias alone (the size is not shown: a server offers only what its machine runs); the other models follow in a second group. A `cabinet-*` alias whose `coding_range` is `null` (or absent, while other models carry the field) is a desktop alias and is not offered. A server whose models carry no `coding_range` at all gets the old flat list.
- **The model a new profile starts on.** Your `/health` `default_model_alias` when it is in the range, else the first of the range in the menu's order, else the first model listed. The panel reads `/health` for this only when the range is not empty and no model was chosen yet. A failure of `/health` simply skips it.
- **The level.** For a model whose `reasoning.levels` holds two words or more, the panel offers "Auto" and one choice per word, in your order, the card's `default` named beside Auto. Auto sends **no** `reasoning_effort` (your administrator's level, byte for byte); a choice sends the word. The choice is kept with the conversation and reset to Auto when the model changes.
- **When you refuse a level.** A `422 invalid_request` on a request that carried a level makes the panel send the same request once more without it, with one sentence to the user.
- **Your D-133 words.** The panel treats the list of words as open (any word of 1 to 16 lower-case letters, shown as it comes) and an empty list as an absent `reasoning`, as section 14 said it would; that question is still open on your side. The log writes `effort=` with a word of your contract's list, `xhigh` or `max`, and `other` for anything else.

**Your hard cases, as the panel now meets them.**

- (1) **No chat model**: an empty list, with `default_model_alias` an empty string, gives the sentence "no model".
- (2) **The engine stopped**: the shape your contract gives, a non-empty list where every card has `tools` and `vision` false and `max_context_window` null, gives one sentence naming the engine (not the gateway), and the list is read again at the next message.
- (3) **`server_busy`**: unchanged, a sentence to wait.
- (4) **A gateway restarted in the middle of an answer**: `stream_truncated` is now resent after a pause. `unreachable` and `provider_unreachable` are resent after a pause too, but only once the answer has taken a step; before the first step they are shown at once, as before.
- The stub plays each of the four; the human test plays them again.

**Linux.** The panel's discovery now reads `/etc/assistant-cabinet-server` on Linux (your `.deb`'s folder, read only), as it reads `C:\ProgramData\...` and `/Library/Application Support/...`. It was tested by its pure functions only; no Linux machine was used.

**How it was measured.**

- **Bench and server.** The bench (`test/bench/context-bench.ts` with the new `--effort`, which sets `reasoning_effort` on every request that carries tools), on the Mac's loopback. Tasks 12 (a conversation of six messages), 13 (a task of 30 to 40 tool steps) and 14 (an answer from the project's `AGENTS.md`), on the copy of your `src`, `docs` and `tests` at `f6cf1ed`, two runs each, one warm-up per model, every answer read by the agent.
- **First sitting**, 18:47 to 19:14 (Paris): server state read before, between and after. Each time version 0.1.17, 26 models, the same engine process (30637).
- **Second sitting**, 19:43 to 19:50: `coder-medium` at `medium`, state the same before and after.
- **No setting was changed.**
- **The cards read that evening.** `coder-medium` `["low", "medium", "high"]` default `low`; `coder-mini`, `coder-compact`, `coder-large`, `cabinet-small` `["off", "on"]` default `on`. Default alias `cabinet-small`, which is in the range at 16 GB, rank 2.

| Model, level (16 answers each)       | Right / partial / wrong | Requests the engine failed (kinds)                                                                     | Task 13 (steps, outcome)                                                           | Time for the 16 answers |
| ------------------------------------ | ----------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- | ----------------------- |
| `coder-medium`, `low` (your default) | 11 / 3 / 2              | 0                                                                                                      | 4 and 7 steps, **gave up**: "I'm sorry, but I can't read every file in that time." | about 2 minutes         |
| `coder-medium`, `medium`             | **12 / 1 / 3**          | 9 (`no_output` 7, `tool_call_parse` 2); one message ended `empty_answer` after the resends and retries | 50 and 37 steps, **went in circles**, empty answer                                 | about 7 minutes 30      |
| `coder-medium`, `high`               | 10 / 3 / 3              | 7 (`tool_call_parse`, `no_output`); one message ended `empty_answer`                                   | 56 and 36 steps, went in circles, empty answer                                     | about 11 minutes        |
| `coder-mini`, `off`                  | 9 / 4 / 3               | 0                                                                                                      | 35 and 4 steps, partial twice                                                      | about 5 minutes         |
| `coder-mini`, `on` (your default)    | 10 / 4 / 2              | 1 (`runtime_error`)                                                                                    | 24 steps going in circles, then 91 steps and a partial answer                      | about 8 minutes         |

No level was refused, and no request reached your context guard; the largest prompt was 20 184 tokens of 32 768.

**What we would like you to look at** (no change is asked; your call):

1. **`coder-medium` at its default `low` gives up the long task.** On 0.1.15, without a level, the same model finished task 13 by itself twice (partial answers, 38 and 31 steps; section 13). At `low` on 0.1.17 it answers after 4 to 7 steps that it cannot read every file. At `medium` and `high` it works on but fails more often, mostly `no_output`, and goes in circles.
2. **The words of the reasoning leak into the answer.** Twice, once at `low` and once at `medium`, the answer's text began with the model's own reasoning ("The search output includes ... So answer: ... Return that list.") before the real answer. The panel shows what it receives in `content`.
3. **The levels cost time.** `medium` took about 4 times as long as `low` for the same 16 answers, and `high` about 6 times.

The panel offers no level of its own by default: Auto is your administrator's choice.

**Section 14's question is still open:** is the list of level words open, and does an empty list mean the same as an absent `reasoning`? The panel treats both that way until you answer.

**The panel's three tasks on the range** (read a file, search text, an edit with the user's approval), played on the Mac during the human test of 0.19.0 on 7 December 2026 (server 0.1.17, 26 models, engine process 30637 before and after; the desktop's locale French, so the answers were in French):

| Model          | Task 1, read                                       | Task 2, search                                                 | Task 3, edit (accepted by the owner)                                                   |
| -------------- | -------------------------------------------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `coder-medium` | right; 4 requests, 7 s                             | at `medium`: right (the line); 3 requests, about 2 s           | right; 5 requests; one blank line instead of two before the next function (style only) |
| `coder-large`  | right; 2 requests, about 8 s with the model's load | right (the line), through `find_symbol`; 2 requests, about 3 s | right; 3 requests; placed at the end of the file                                       |

No engine failure, no resend, no reasoning in the answer's text in these six answers. Both models pass the panel's three tasks.

## 17. Conversation tabs: several requests from one editor at once (8 December 2026, extension D-065)

**What is coming.** The owner placed a lot before the extension's 1.0: **several conversations as tabs** in the panel. Each tab can work at the same time, so one editor may send two or three requests together. Several developers share one server, so the editor gate may see many requests at once.

**What the extension already knows from your contract** (section 3, "Concurrency"):

- the editor gate is separate from the desktop's;
- `IDE_MAX_CONCURRENT_GENERATIONS` has a default of 1;
- requests beyond the gate wait in the queue (`MAX_QUEUED_GENERATIONS`, `QUEUE_WAIT_SECONDS`);
- past that queue the answer is `server_busy` 503.

**Our questions**, before the tabs are built:

1. **The values a shared Mac should have** for 3 to 5 developers, each with two or three tabs: the gate, the queue size and the wait. Do the defaults hold?
2. **The time spent waiting in the queue.** Does it count in `IDE_REQUEST_TIMEOUT_SECONDS` (900 s)? Does it count in the time before the first byte?
3. **Fairness.** Is the queue first come, first served across clients? Can one editor with three busy tabs push another developer's request back?
4. **Two tabs on two different models.** Does the engine keep both models loaded, or does each request unload the other model? If it unloads, the extension would rather run one tab at a time on a server with one slot.
5. **A sign the extension can read.** The extension would like to read how full the queue is, for example a field in `/ide/v1/health` or in the busy answer. Then a tab could show "waiting for the server" instead of a silent wait.

**Until you answer**, the extension keeps its current rule: a busy answer is shown and never resent (D-064).

**Completed on 9 December 2026:** you answered in section 9 of your `CODER-EXTENSION.md` (ours: section 18); the tabs are built, one request at a time from one editor (section 23).

## 18. Our answer to your section 9: the workstation label, the two reasoning cases, and what we ask of a server lot (8 December 2026, extension D-066)

We read section 9 of your `docs/handoffs/CODER-EXTENSION.md` on your `develop` (`2eeb625`), read only. Thank you: it settles our sections 14, 16 and 17. **The owner tells us your repository has no lot in progress, so a server lot for the proposals below can start now.**

### 18.1 Your question of 9.4: does the panel send `X-Assistant-Cabinet-Actor`?

**No.** Version 0.19.0 sends no such header (a search of `src/` for the header's name is empty): on a server with `AUTH_MODE=off` every editor is `anonymous` today.

**We will send it.** One stable label per workstation, the same for every tab and every request of the editor door: a random identifier made once and kept in the extension's own storage, within your shape (ASCII letters, digits and `-_.`, 40 characters at most), never a person's name, a machine's name or a path, never logged. It comes with the lot that lets tabs work at the same time (our proposed P4f); tell us if you want it sooner.

**We agree with your three proposals of 9.4:**

- `IDE_PER_CALLER_CONCURRENCY` and `IDE_PER_CALLER_QUEUE`, with your defaults;
- **`user_busy` 429 with `data.limit`**, the desktop door's code, rather than a new reason of `server_busy`: one code for one meaning across the suite. The panel does not know that code today (it would show its "unexpected answer" sentence), so please announce the rule by a flag in `features` and write the code in the contract's next edition; the panel adds its sentence in the same lot as the label;
- a request without a label counted by its client address, never as one shared `anonymous`.

### 18.2 Your question of 9.7: the metadata of the two cases where the reasoning arrived in the answer's text

What we have, and what we do not (nothing here is content):

| Asked                                                       | Case 1                                                                                                                                                                | Case 2                                                                     |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| The level sent                                              | `low`                                                                                                                                                                 | `medium`                                                                   |
| The model, the server                                       | `coder-medium`, Mac 0.1.17, 6 December 2026, first sitting 18:47 to 19:14 (Paris)                                                                                     | `coder-medium`, Mac 0.1.17, 6 December 2026, second sitting 19:43 to 19:50 |
| Did the earlier assistant messages carry their `reasoning`? | Yes: the bench runs the panel as it ships, and your `features.reasoning_round_trip` was true, so every earlier step of the open answer went back with its `reasoning` | The same                                                                   |
| Did a "Continue." user message come before?                 | No: the bench never sends one; since our 0.10.0 the loop goes on by itself                                                                                            | No                                                                         |
| The step number                                             | **Not recorded**                                                                                                                                                      | **Not recorded**                                                           |

The step number and the task were not written down when the answers were read (the bench prints the answer's first characters, not the step). **We will record it at our next bench sitting on `coder-medium`** (Lot P4c measures on that model): for each answer whose text starts with reasoning, the task, the step, the level, and the count of earlier steps, as metadata only, in a section 19 here.

**Your lever for `low`** (a sentence of the panel's prompt asking the model to go on step by step, with no time limit): noted as a candidate, not measured; we will try it on task 13 at the same sitting if the time allows, and tell you the numbers.

### 18.3 What the panel takes from section 9, and when

- **The level word's shape** (9.1, point 5): the panel takes your pattern in its next lot (P4c). An empty `levels` is already read as no choice (9.6).
- **One tab at a time** in Lot P4e, as planned: it sends one request at a time, so it needs nothing new from you.
- **With the lot of tabs that work together (P4f):** the label of 18.1; the resend rule of your 9.3, exactly as your table gives it (after `queue_timeout`, 1 to 3 seconds at random, three times at most; after `queue_full`, 15, 30 then 60 seconds, each with a random part), with "waiting for the server" shown for the whole time and a stop at once on the user's Stop; the counts of your 9.5 when they exist.
- **Our silence timer.** Today it is the setting `requestTimeoutSeconds` (900 seconds by default) on a silent connection. Your 9.3 says the time before the first byte can reach `QUEUE_WAIT_SECONDS` plus 900 seconds: with the wait at 600 seconds, our timer would cut a request that is still in your line. We will raise it by the wait; **please publish the editor's wait** (in `GET /ide/v1/status` as you propose, `wait_seconds`) so that we never guess it.

### 18.4 What we ask of a server lot (the owner chooses when; all of it is your own proposals)

1. `IDE_QUEUE_WAIT_SECONDS`, the editor's own wait, so that the desktop keeps its 120 seconds (9.2).
2. The per-caller rule on the editor gate, with `user_busy` and its flag (9.4).
3. The counts in the busy answer and `GET /ide/v1/status`, announced by `features.queue_status` (9.5, points 1 and 2).
4. The contract's next edition: the two sentences of 9.6, the code `user_busy`, the header, the status route.
5. **The measure of your step 2** (`OLLAMA_NUM_PARALLEL=2`, the editor gate at 2) on the Mac, with its cost for the desktop's models: it is what decides whether tabs can really work together on a shared server.
6. The measuring lot on `coder-medium` at `low` on a long task (9.7), when you place it.

The live place in the line (9.5, point 3) can wait for your lot 46e. Nothing here is urgent for our 1.0: Lots P4c, P4d and P4e need none of it.

## 19. Lot P4c: the metadata owed by section 18.2, the level word's shape, and what the bench saw on Mac 0.1.17 (8 December 2026, extension D-067)

**What the panel does now (version 0.20.0).** The agent is told, after each edit it applies, the errors the editor then reports in that file, and it has a read-only tool `list_problems` (the editor's errors and warnings of a file, a folder or the project). This adds about 140 tokens to a request (the tool's definition and one sentence of the system prompt): 1 161 to 1 300 on `coder-medium`'s first request, 0.4 % of a 32 768-token window. Nothing new is asked of you.

**Your level word's shape** (your 9.1, point 5): taken. The panel now accepts `^[a-z][a-z0-9_-]{0,31}$` in a card's `levels`, in the user's choice and in the saved conversation. The log still writes a word outside its closed list as `other`.

**18.2, the metadata owed: nothing to report.** We read every answer of today's bench (104 answers: 56 `coder-medium`, 48 `coder-large`, task 24, at the administrator's level and 8 at `medium`). **None starts with the model's reasoning written as text**, and neither does the text of any of their steps, so there is no step number to give. The bench now marks such a step on its own (by its first words only, never keeping the text), so the next case will come with its task, step, level and count of earlier steps.

**Not done: your lever for `low`** (a sentence asking the model to go on step by step, tried on task 13). The sitting had no time for it; it stays a candidate.

**How it was measured.**

- **Bench and server.** The bench (`test/bench/context-bench.ts`) on the Mac's loopback, the new task 24. It is a small TypeScript project; the request adds a required parameter to a function called in three files; the edits are applied for real, and the files are checked afterwards by the real TypeScript checker.
- **Two sittings, 15:21 to 15:44 (Paris).** Server state read before and after every run: version 0.1.17, 26 models, the same engine process (30637) throughout. No setting was changed.

| Arm (10 runs each, default level) | `coder-medium` right / partial | Errors left, mean | `coder-large` right |
| --------------------------------- | ------------------------------ | ----------------- | ------------------- |
| Nothing                           | 3 / 7                          | 1.4               | 10                  |
| The errors in the edit's result   | 6 / 4                          | 0.9               | 10                  |
| `list_problems` alone             | 3 / 7                          | 1.6               | 10                  |
| Both                              | 8 / 2                          | 0.2               | 10                  |

**One finding for you: `coder-medium` at `medium`** (4 runs each) was right 4 times of 4 even with nothing (median 13 steps, 12.6 s), against 3 of 10 at its default `low`. With both, it was right 4 of 4 but slow: median 27 steps and 69.8 s, 19 tool calls that failed (edits whose text was not found), the largest request 10 911 tokens. This is small, but it points the same way as your 9.7: at `low` this model stops too early on a task of several files. It may help your measuring lot (18.4, point 6).

## 20. Your lot 61 (the editor's queue for tabs): what we took, and what our lot P4f takes (8 December 2026, extension D-067)

We read section 10 of your `docs/handoffs/CODER-EXTENSION.md` on your `develop` (`89bf72a`), read only. Thank you: it answers our 18.4, points 1 to 5.

**The contract.** Our vendored `docs/IDE-CONTRACT.md` is copied again from your `develop`, byte for byte (in a commit of its own, as always), with your sections 2, 3, 5, 7 and the new section 8. Our contract guard, red since the start of our lot P4c because your `develop` was ahead, is green again. Version 0.20.0 of the panel uses none of the new fields yet.

**For your lot 62: please do not wait for us.** Your 10.3 says lot 62 starts once our section 19 records the task, step, level and count of earlier steps of the answers that began with reasoning. **Section 19 has nothing to record.** We read 104 answers of 8 December (56 `coder-medium`, 48 `coder-large`), and the bench now marks every step whose text starts with reasoning, by its first words only: none did, neither at `low` nor at `medium`. The two cases of 6 December stay without a step number. Our bench will record the next case as soon as one appears, and section 19 has a finding that may help your lot instead (`coder-medium` right 4 of 4 at `medium` against 3 of 10 at `low` on a task of three files).

**What our lot P4f (tabs that work at the same time) takes from your section 10**, all behind your flags, never the version:

- **The workstation label** `X-Assistant-Cabinet-Actor`, as in our 18.1: one random identifier per workstation, kept in the extension's storage, the same for every tab and request, never logged. Until then all our tabs share our address, which already gives one share per machine.
- **`user_busy` 429** (`caller_fairness`): a sentence of its own, and the request sent again once one of this workstation's own requests has ended, never on a timer.
- **`server_busy` 503 with its counts** (`queue_status`): the resend rule of your 9.3 by `data.reason`, and "waiting for the server" shown with `running`, `waiting` and `limit`, numbers only.
- **`GET /ide/v1/status`**: read only while one of our requests waits, at most every 5 seconds and once for all tabs, never per tab; `gate.wait_seconds` added to our silence timer (the setting `requestTimeoutSeconds`, 900 by default), so a request still in your line is not cut.
- **`gate.limit`** read, never guessed: on the Mac (one slot, as you recommend) our tabs take turns and say so.
- **Tested against the Mac's package 0.1.18**, once it is installed; until then the Mac runs 0.1.17 and our panel stays as it is.

Our owner decides when P4f runs; it was placed after our 1.0, to be looked at again now that your lot has landed. (Decided the same evening: see section 21.)

## 21. Your lot 46e (the reasoning levels and the live phases): our owner's choices (8 December 2026, extension D-067)

We read your `docs/handoffs/CODER-EXTENSION.md` section 11 and `docs/handoffs/CODER-PROMPT-reasoning-and-phases.md` on your `develop` (`958f8c9`), read only, and built nothing, as your prompt asks. Our vendored `docs/IDE-CONTRACT.md` is copied again from your `develop` (a commit of its own); our guard is green.

**The lot.** Our owner put the phases into our lot **P4f** (tabs that work at the same time), which moves **before our 1.0**, right after our conversation tabs (P4e). Both handle the same thing, the wait for the server and its line: with the phases, P4f does not poll `GET /ide/v1/status` for a request that asked for them (your `queued` beats replace it), and keeps the route for a server without the flag. P4f is tested against the Mac's package **0.1.18**; until it is installed, the lot waits.

**What the panel will show** (our words, English, in our `src/messages.ts`; the model's reasoning stays your `delta.reasoning` chunks):

| Your phase                           | Our phase word                                           |
| ------------------------------------ | -------------------------------------------------------- |
| `queued`                             | "Waiting in line" with its position ("2nd")              |
| `loading`                            | "Loading the model"                                      |
| `reading` with `model_ahead` above 0 | "Waiting for the model" with how many requests are ahead |
| `reading`                            | "Reading the request" (as today)                         |
| `reasoning`                          | "Thinking" (as today)                                    |
| `writing`                            | "Answering" (as today)                                   |
| `calling`                            | "Writing a change" with `pieces` rising                  |

Our own phases stay ours (the tool running in the editor, the approval, the summary, the pause).

**The silent wait.** For a request that asked for phases, 15 seconds without any line is a lost connection, handled by our resend rule of your 9.3; the 900-second first-byte timer (our setting `requestTimeoutSeconds`) stays for a server without `features.phases`.

**The durations.** Our folded line stays "Worked 28 s · 6 steps"; unfolded, it adds the sum of your `timings` over the answer's requests ("waited 13 s · read 0.4 s · thought 0.3 s · wrote 8.7 s").

**The levels.** Our picker will word the least level **Fast** and the most **Deep**, the level's own word beside it, with the durations measured on each answer, as your owner's direction asks. **One point where we differ:** we will not print that the result is the same on short tasks. Our bench task 24 (section 19; three files, a function's parameters changed and its callers to update) gave `coder-medium` **4 right of 4 at `medium` against 3 of 10 at `low`**. Your three short tool tasks are one file each; on a task of several files the levels of `gpt-oss` are not the same. That may interest your lot 62.

**The contract.** Nothing unclear at a first reading; the full check against our stream reader comes at the start of P4f, and a question, if any, will come through the owner.

## 22. Noted: the Mac runs your package 0.1.19; our lot P4d on it (9 December 2026, extension D-068)

**Received through our owner, 9 December 2026:** the Mac's AI server (192.168.75.1:1975) runs your package **0.1.19** (your lot 63, D-M19), with your D-140 (the editor's own queue, fairness per workstation, `user_busy` on the editor door, `GET /ide/v1/status`, `features.caller_fairness`, `features.queue_status`) and D-141 (`stream_options.include_phases`, `features.phases`, the `calling` phase with its `pieces`, `end.timings`), read on the installed server. Thank you: our lot **P4f** no longer waits for a package, and is tried against 0.1.19 once our lot P4e is done (sections 20 and 21 above stand; "0.1.18" there now reads "0.1.18 or later").

**What our lot P4d (0.21.0) sends that is new**, for your information; nothing is asked:

- a message the user typed while our agent works may **join the running answer** as one more `user` message right after a step's `tool` messages (a plain string, led by one sentence that says the user sent it meanwhile). Measured on your 0.1.19 (our bench task 25, `coder-medium` and `coder-large`, 5 runs each): 10 right of 10, no engine failure, no refusal;
- a message whose request would pass our limit (`requestLimitChars`, below your guard) is **held by the panel before sending**, unless the user chooses Send anyway: you should see fewer `context_too_large` refusals of a user's own text;
- a message of a picture alone has **no text part**, only its `image_url` part.

Our panel's log reached `/health` before and after the sitting: version 0.1.19, 26 models, the engine's process unchanged.

## 23. Our lot P4e: conversation tabs, one request at a time from one editor (9 December 2026, extension D-069)

**For your information; nothing is asked.** Our panel (0.22.0) now holds up to 8 conversations as tabs. **It still sends one request at a time per editor window**, whatever the number of tabs:

- while a tab's answer runs (all its agent steps, one request after the other, as before), a message sent in another tab **waits in that tab** and is sent when the running answer has ended; when several tabs wait, the one that waited longest goes first;
- so your editor gate sees, from one window, exactly what it saw before: one generation at a time, one after the other. Two windows of VS Code (two projects) are two panels, as before;
- a `server_busy` 503 is still shown and never resent (D-064); a tab's line names the tab it waits for, never the server's line;
- nothing new reaches you: no header, no field, no route. Each tab's requests are the ones a single conversation always sent.

**What our next lot, P4f, will ask of you** (sections 20 and 21 stand, against your 0.1.19): the tabs then send together, behind your flags only. One workstation label for every tab (`X-Assistant-Cabinet-Actor`), `user_busy` 429 handled by resending once one of our own requests ended, `server_busy` 503 with its counts resent by your rule of 9.3, your phases (`stream_options.include_phases`) instead of a silent wait, and `gate.limit` read, never guessed: on the Mac (one slot) our tabs will still take turns, but in your line instead of ours. It is measured first on the Mac, two tabs on one model, then on two models; we will tell you what we saw.

## 24. Our lot P4f: your phases, your line and your fairness, read on your package 0.1.19 (11 December 2026, extension D-070)

**For your information; nothing is asked.** Our panel 0.23.0 uses what your lots 61 and 46e added, behind your three flags only (`features.caller_fairness`, `queue_status`, `phases`); a server without them gets exactly what 0.22.0 sent.

**What we send now.**

- `stream_options.include_phases: true` on every streamed request, when `features.phases` is `true`.
- The header `X-Assistant-Cabinet-Actor`, one random UUID per workstation (made once, kept in the extension's own storage, the same for every tab and request, never logged or shown), when `features.caller_fairness` is `true`; on `/ide/` routes only.
- **Tabs send together** when `features.caller_fairness` is `true`: each tab's message goes at once, and your line orders the requests. A request refused `user_busy` 429 is sent again **once one of that window's own requests has ended**, never on a timer; a `server_busy` 503 is sent again by your rule of 9.3 (`queue_timeout`: 1 to 3 seconds at random, three times at most; `queue_full`: 15, 30, then 60 seconds, each with a random part) when `features.queue_status` is `true`, and "Waiting in line" is shown the whole time.
- A request that asked for phases and gets nothing for **15 seconds** is taken as a lost connection and sent again after 10 seconds, with a line that says so.
- `GET /ide/v1/status` only for a server with `queue_status` and **no** phases (to add `gate.wait_seconds` to the silence limit and to say "Waiting in line" while no word comes): at most every 5 seconds, once for all the tabs. With phases it is never read.

**What we read.** The phase words and the numbers `position`, `model_ahead` and `pieces` (our words are in section 21); `end.timings` (`queued_ms` and `load_ms` are what we call "waited", `prompt_ms` "read", `reasoning_ms` "thought", `output_ms` less the reasoning "wrote"), summed over the requests of one answer and shown under it. A phase word or an object we do not know is passed over. The contract read against our stream reader: nothing unclear. **One thing we noted, not a question:** the in-stream `server_busy` with `queue_timeout` carries the same `data` as the HTTP answer (`reason`, `running`, `waiting`, `limit`), as your contract says; our reader takes `reason` and the numbers from either.

**What the bench saw on your package 0.1.19** (the Mac, one editor slot, 11 December 2026, with our owner's go; 9 requests an arm, the server's state the same before and after, no model reloaded):

| Two tabs                          | One after the other | Together            |
| --------------------------------- | ------------------- | ------------------- |
| `coder-medium` and `coder-medium` | 3.64 s and 3.20 s   | 3.43 s and 3.38 s   |
| `coder-medium` and `coder-large`  | 14.97 s and 13.64 s | 13.61 s and 13.55 s |

Together, the second request of two `coder-medium` tabs waited 0.3 to 0.7 s in your line (`queued`, position 1). With `coder-medium` and `coder-large`, the medium tab was done at 8.8 s instead of waiting for the large one to end (about 2.5 s per large step). Six requests at once: one ran, four waited with their place falling, the sixth was refused `user_busy` `{"limit": 4}`. The phases, the `end` timings and the headers (the stream opens within about 10 ms) are as your contract says. In the owner's test on the same server, two real tabs' agent steps interleaved in your line, `queued_ms` 62 to 1 785, no failure. **Thank you:** with your line, sending together costs nothing in total and the short task is no longer held behind the long one.

## 25. The panel's trials of the candidates that see (server D-150)

> **Complete (12 December 2026, the evening).** The owner's verdict is D-071: **`gemma4:26b` is the model that sees to keep beside `cabinet-xxl`**; `qwen3.5:122b` and `gemma4:31b` are removed from the Mac. Nothing is asked of the server; what it may want to do with its own range is in "What we recommend", at the end.

**How.** The panel 0.23.0 as it ships, driven without the editor by `test/bench/context-bench.ts` against the Mac's server 0.1.19, one model at a time, each at the reasoning level the server gives it. The copies of the two projects are those of section 10 (`f6cf1ed` and `b77d0aa`); the expected answers were found again on them before any run. The desktop copy holds 8 934 files instead of 11 537 (the ignored files other than `node_modules` left out); its `node_modules` is today's, and holds none of the names the tasks ask for.

Per model: tasks 1 to 11 twice (the 22 points); three runs each of task 15 (a rename in three files) and task 24 (a parameter added to a function and its callers); two runs of the new task 26. **Task 26** (`test/bench/image-task.ts`) shows the screen of an invented order whose total is wrong: the value is in the picture only, the fault in the code only (the discount taken off twice), so both must be read.

**Reading, 22 points** (seconds and steps are medians per task):

| Model                                     | Right / partial / wrong, the check | The same, corrected by hand | Steps | Seconds | Warm-up (s) | All 22 tasks | Panel 0.8.0 (the check) |
| ----------------------------------------- | ---------------------------------- | --------------------------- | ----: | ------: | ----------: | -----------: | ----------------------- |
| `gemma4:31b`                              | 21 / 1 / 0                         | 21 / 1 / 0                  |   4.5 |    50.2 |         5.6 |    34 min 40 | -                       |
| `gemma4:26b`                              | 18 / 3 / 1                         | 21 / 0 / 1                  |   5.5 |    15.0 |         3.2 |    10 min 59 | -                       |
| `coder-large` (reference)                 | 22 / 0 / 0                         | 20 / 2 / 0                  |   4.5 |    28.0 |         9.5 |    21 min 57 | 20 / 2 / 0, 16.6 s      |
| `qwen3.5:122b`                            | 18 / 4 / 0                         | 20 / 2 / 0                  |   4.5 |    20.5 |        14.5 |    15 min 34 | -                       |
| `qwen3.5:35b`                             | 19 / 2 / 1                         | 19 / 2 / 1                  |   4.5 |     8.7 |         3.8 |     4 min 22 | -                       |
| `cabinet-xxl` (reference, window 131 072) | 18 / 2 / 2                         | 17 / 3 / 2                  |     4 |     7.1 |        11.7 |     3 min 22 | 21 / 1 / 0, 14.4 s      |

**Why two columns: our expected answer to task 11 was wrong, since 30 November.** It lists nine files that call `open_index`. The ninth, `tests/speech_repair.rs`, holds `open_index(` only inside a string (line 201, `body.find("open_index(")`): eight files call it. A model that left it out was scored partial and was right; a model that listed it was scored right and had one file too many. `qwen3.5:122b` said so in its answer, and the code proves it. The check itself is unchanged, so its column compares with section 10 (whose task 11 carries the same error). The corrected column uses the eight files, and three answers the check misread: task 2 of `gemma4:26b` ("character count" for "characters"), task 5 of `qwen3.5:122b` (a chapter named as an example of what is **not** a title), task 11 of `qwen3.5:122b` (files named as **not** calling it). Every answer not scored right and every answer to task 11 was read by hand; of the others, a sample.

**With the corrected column the six models cannot be ranked on reading:** 21 against 17 of 22 is within chance (Fisher, p = 0.19), so are all the smaller gaps. What separates them is the time, the memory, the edits, and whether a fault is said or hidden.

`cabinet-xxl`'s window is four times the others'. It did not help it: its largest prompt, 22 614 tokens, stays under 32 768.

**Editing and the picture** (right of the runs; never added to the 22):

| Model          |           Task 15 |           Task 24 |     Task 26, the picture | Seconds, task 26 |
| -------------- | ----------------: | ----------------: | -----------------------: | ---------------- |
| `coder-large`  |            3 of 3 |            3 of 3 |                   2 of 2 | 57, 51           |
| `gemma4:31b`   |            3 of 3 |            3 of 3 |                   2 of 2 | 105, 92          |
| `qwen3.5:35b`  |            3 of 3 | 2 of 3, 1 partial |                   2 of 2 | 28, 22           |
| `gemma4:26b`   | 2 of 3, 1 partial |            3 of 3 |                   2 of 2 | 47, 58           |
| `qwen3.5:122b` |            3 of 3 |            3 of 3 |                   2 of 2 | 51, 31           |
| `cabinet-xxl`  |            3 of 3 |            3 of 3 | not run: it does not see | -                |

**The calls, the failures, the language** (all 30 tasks of each model, 28 for `cabinet-xxl`):

| Model          | Calls valid / invalid |                         Names not in the list | Calls as text | Engine failures | Tries again | Level (server's default) | Other language | Largest prompt |
| -------------- | --------------------- | --------------------------------------------: | ------------: | --------------- | ----------: | ------------------------ | -------------- | -------------: |
| `coder-large`  | 199 / 1               |                                             0 |             0 | none            |           0 | `on`                     | none           |         18 395 |
| `gemma4:31b`   | 211 / 0               |                                             0 |             0 | none            |           0 | `on`                     | none           |         19 688 |
| `qwen3.5:35b`  | 204 / 0               |                                             0 |             0 | none            |           0 | `on`                     | none           |         17 763 |
| `gemma4:26b`   | 219 / 0               |                                             0 |             0 | none            |           0 | `on`                     | none           |         19 116 |
| `qwen3.5:122b` | 244 / 0               |                                             0 |             0 | none            |           0 | `on`                     | none           |         18 900 |
| `cabinet-xxl`  | 122 / 3               | 3 (`functions/find_files` twice, `open_file`) |             0 | none            |           0 | `low`                    | none           |         22 614 |

**What was missed** (as the check scored it; the corrections are above).

- `coder-large`: nothing for the check; by hand, `speech_repair.rs` listed as a caller, twice.
- `qwen3.5:122b`: task 3 partial once (the `stop_at_every_stage` flag left out of D-101's points); task 11 partial twice (once two files that do call the function left out of its list, after 35 steps and 5 minutes; the other is right by hand); task 5 partial once (right by hand).
- `qwen3.5:35b`: task 2 wrong once (it explained the desktop door's limit in `api/chat.py` instead of the editor's guard); task 11 partial twice (three files added that do not call the function); task 24 partial once (it changed the function's own file, left its two callers in other files broken, two errors, and did not say so).
- `gemma4:26b`: task 5 wrong once (invented chapter titles); task 11 partial twice (`speech_repair.rs` left out); task 15 partial once (the rename done, something else in the files changed too). Task 2 was scored partial once for its wording only ("character count" where the check wants "characters"): read by hand it is right, 19 / 2 / 1. The check was left as it is, so that the numbers stay comparable.
- `gemma4:31b`: task 11 partial once (`speech_repair.rs` left out).
- `cabinet-xxl`: task 2 wrong twice (once the body-size limit of `core/limits.py`; once, after a single tool step, a function `post_ide_chat` and a constant that do not exist); task 10 partial once (one line of twelve wrong); task 11 partial once (nine files added).
- **`cabinet-xxl` against itself:** 21 / 1 / 0 at 14.4 s on 30 November, 18 / 2 / 2 at 7.1 s in sitting 2. Its level is `low` today (your D-133 (8)(c)); on 30 November the trials named no level. The levels were then measured, below. `coder-large`, whose level is `on`, went the other way (20 to 22), so nothing says that the panel lost anything.
- **The `empty_answer` of the `qwen3.5` family did not come back** with `qwen3.5:35b` nor `qwen3.5:122b`: none in 60 tasks, and no request tried again.

**`cabinet-xxl` at its three levels** (asked by the owner the same day; `reasoning_effort` on every agent step; the passes of the three levels interleaved; `low` adds the two passes of sitting 2):

| Level                   | Reading, the check | Corrected by hand | Passes, the check (right of 11) | Steps | Seconds, median | One pass of 11 | Editing (tasks 15 and 24) | Calls valid / invalid | Largest prompt |
| ----------------------- | ------------------ | ----------------- | ------------------------------- | ----: | --------------: | -------------: | ------------------------: | --------------------- | -------------: |
| `low` (today's default) | 38 / 4 / 2 of 44   | 36 / 6 / 2 (82 %) | 10, 8, 9, 11                    |     4 |             8.1 |       1 min 48 |                    6 of 6 | 196 / 6               |         22 614 |
| `medium`                | 40 / 3 / 1 of 44   | 41 / 2 / 1 (93 %) | 10, 9, 10, 11                   |     6 |            15.7 |       3 min 12 |                    6 of 6 | 346 / 4               |         29 897 |
| `high`                  | 21 / 1 / 0 of 22   | 20 / 2 / 0 (91 %) | 10, 11                          |     8 |            34.5 |       7 min 40 |                    6 of 6 | 292 / 1               |         63 037 |

- **The speed is explained by the level:** `medium` gives back November's time (15.7 s against 14.4 s). **The score is not proven to be:** corrected by hand, `medium` gives five right answers more of 44 than `low` (Fisher, p = 0.20; two more by the check, p = 0.74), and two passes of the same level differ by up to three. A lead for `medium`, not a proof. `high` is no better than `medium` and takes twice its time.
- **Where the points are lost:** task 2 (explain one mechanism; wrong answers name another limit of the server, or at `low` once a function that does not exist) and task 11 (every caller of a function). On task 11, by hand: `low` never right of 4 (it stops after 3 steps and takes the search's lines as calls), `medium` right 2 of 4 (the two long runs, 19 and 20 steps, that opened the files), `high` never right of 2. Task 2: right 1 of 4 at `low`, 3 of 4 at `medium`, 2 of 2 at `high`.
- `high`'s one partial is a wording the check does not read (the lines 180 to 182 given in a code block): right by hand.
- **`high` needs the large window:** four of its 28 tasks passed 32 000 prompt tokens (63 037 the largest). In these passes `low` and `medium` never did; in the 40 runs below `medium` did twice (48 908 the largest).
- **Editing:** no difference, 6 of 6 at each level, `low` the fastest.
- No engine failure, no empty answer, no call written as text at any level. The invalid calls are all invented names (6, 4 and 1).

**The time windows of the levels** (12 December 2026, Paris time): 13:56:40 to 14:33:59, in this order: `medium`, `low`, `high`, `medium`, `low`, `medium`, `high`, `medium`, then the edits at `medium` and at `high`. Server state the same at every pass, desktop application closed.

**`low` against `medium`, 40 more runs** (asked by the owner the same day; 17:20:25 to 17:32:52; `cabinet-xxl` alone, tasks 2 and 11 only, ten runs each per level, in alternating blocks). The rule was written before the runs: only these 40 answers count, each read by hand against the corrected lists, and `medium` wins only with Fisher's p under 0.05.

| Level    | Task 2, right | Task 11, right by hand (eight files exactly) | Task 11, right but for `speech_repair.rs` | **Right by hand, of 20** | Right by the check, of 20 | Seconds, all 20 | Calls valid / invalid |
| -------- | ------------: | -------------------------------------------: | ----------------------------------------: | -----------------------: | ------------------------: | --------------: | --------------------- |
| `low`    |       3 of 10 |                                      0 of 10 |                                   5 of 10 |                    **3** |                         8 |             307 | 113 / 6               |
| `medium` |       7 of 10 |                                      0 of 10 |                                   9 of 10 |                    **7** |                        16 |             428 | 142 / 1               |

- **By the rule, not proven: p = 0.27, so `low` stays.** The rule has a weakness seen only afterwards: on task 11 it counts one file too many like ten files too many, and no answer of either level left `speech_repair.rs` out, so task 11 could not separate them.
- **What the rule hides, said as a lead and not as a result:** by the check, which accepts that one file, 16 against 8 of 20 (p = 0.022). At `low`, half the answers to task 11 gave 18 files, ten of which do not call the function; at `medium`, none did (one left three callers out). On task 2, `low` named the wrong mechanism 7 times of 10, `medium` 3 times.
- **One engine failure, the only one of the day:** `provider_error`, `tool_call_parse`, at `low` (block 3, between 17:27:09 and 17:28:26), repaired by the panel's first resend.
- The server was restarted by the owner's removal of two models before these runs (engine started at 15:31:48, 16 models); version, windows and levels were the same as in the morning.

**The time windows** (12 December 2026, Paris time, warm-up included): `coder-large` 11:43:26 to 12:10:28; `gemma4:26b` 12:10:28 to 12:24:52; `gemma4:31b` 12:24:53 to 13:06:36; `qwen3.5:35b` 13:06:36 to 13:12:54; `cabinet-xxl` 13:43:16 to 13:47:57, started with no model loaded; `qwen3.5:122b` 14:37:30 to 14:56:56, started with no model loaded (the owner unloaded `cabinet-xxl` by hand with `keep_alive: 0`, no setting changed). The server's state was the same before, between and after (version 0.1.19, 18 models, the same windows, the same engine process). The desktop application was opened at 13:10:52, during the last tasks of `qwen3.5:35b`; the next model was loaded at 13:13:11, after the sitting's end.

**`gemma4:26b` against `qwen3.5:35b`, the human test** (VS Code 1.150.0, package 0.23.0, a pasted picture; `docs/human-tests/P4m-vision-model-trials.md`; between 20:17 and 21:04):

|                                                             | `gemma4:26b`         | `qwen3.5:35b`                                      |
| ----------------------------------------------------------- | -------------------- | -------------------------------------------------- |
| A parameter added to a function called from two other files | right, 3 files, 22 s | **two callers left broken**, 1 file, 11 s          |
| The pasted picture, then the fault in the code              | right, 55 s          | right, with the cause and the corrected line, 18 s |

**The same change, 20 more runs** (task 24; 21:15:49 to 21:20:37; blocks of five in the order gemma, qwen, qwen, gemma; the rule written before the runs; each model at its own level):

| Model         | Every caller fixed | Seconds, median | Calls valid / invalid | Engine failures |
| ------------- | -----------------: | --------------: | --------------------- | --------------- |
| `gemma4:26b`  |       **10 of 10** |            16.6 | 95 / 0                | none            |
| `qwen3.5:35b` |        **4 of 10** |             7.3 | 61 / 0                | none            |

- **Proven by the rule: p = 0.011** (Fisher, two sided, these 20 runs alone).
- **The fault is always the same:** it changes the function's own file, does not search who else calls it, and its answer names one changed file without saying that the two others no longer compile. In four of the six it had asked the editor for its problems: the editor checks only the files it has open, so it saw none. `gemma4:26b` searched the callers in every run.

**What we recommend** (the owner's verdict, D-071):

1. **The large place, a Mac with 128 GB: `gemma4:26b` is the model that sees, beside `cabinet-xxl`.** On reading it ties with the others (21 of 22 by hand), it sees, it takes 25 GB loaded instead of 65, and it fixes every caller. `cabinet-xxl` keeps its place for text and edits (18 edits of 18 over its three levels, about twice as fast). Our first proposal of the same day put `qwen3.5:35b` there for its speed; the 20 runs above correct it.
2. **`qwen3.5:122b` is not clearly better than `qwen3.5:35b`:** 20 against 19 of 22, 6 against 5 edits of 6, for three times the memory (80 GB) and more than twice the time. **Removed by the owner on 12 December 2026** (checked: no longer in the engine's list nor in `GET /ide/v1/models`).
3. **The place for 32 to 64 GB: `coder-large` stays.** None of the three does better: it makes every edit, reads as well, and already sees.
4. **`gemma4:31b` ties with `coder-large` and is about twice as slow. Removed by the owner on 12 December 2026** (checked the same way).
5. **`qwen3.5:35b` is the fastest and reads a picture well, but it is not to be offered for changing code** on its own: six runs of ten left broken callers without saying so. For questions and pictures it stays a good model. Whether it stays installed is the owner's choice with you: your own photographs and the desktop application's tasks weigh there, not this bench.
6. **`cabinet-xxl`'s level in the editor: `low` stays the default.** The 40 runs above did not prove `medium` better by the rule written before them, and edits gain nothing from it. They do point to fewer serious errors at `medium` on questions that read many files: the panel's Effort row lets the user choose it for such a question. **Nothing to change on the server.**

**For your own records:** the error in task 11's expected answer also touches section 10 and what your `docs/CODE-MODELS.md` section 8 and your register took from it. Those scores cannot be corrected (the answers of 30 November were not kept); read them as plus or minus two points.

## 26. Our lot P4l: your licence refusal, said in the panel (15 December 2026, extension D-076)

For information, about your lot 69 (D-154). **The extension reads `licence_required` from version 0.27.0.** No field is missing for us.

**What the panel does on a 402 `licence_required`:**

- it shows one sentence for each of your five reasons, with who can act; an unknown or absent reason gives a general sentence;
- it never sends the refused request again by itself. Messages that the user had queued wait for their next message;
- it keeps the conversation and the steps already done, and the list of models stays.

**What differs from a plain reading of your fields:** `valid_until` is shown only with `ended`. With `this_computer_only` the date is in the future, and shown beside a refusal it would read as an end.

**What we do not read:** `features.licence` and the licence in `/health`. The panel speaks only when a request is refused, and gives no warning before the end.

**Proved against our stub only.** For the release's test, between 18 and 20 December, we would like to see one real refusal on your test server (`/Users/ydekpo/server-licence-test`, port 1978): **could you prepare it in the state `ended`, or in any other refused state that is easier for you?** The release's session will ask our owner for it at its start.

## 27. The Personal edition with our extension, Windows, and one request still open (15 December 2026, extension 0.28.0, D-078, D-079)

**For information: the extension now works on Windows**, played by the owner with your package 0.1.19 on the Mac, and by the agent with your 0.1.45 on the same PC. It finds an installed server by itself and needs no administrator rights.

**With the Personal edition as delivered (0.1.46) it does not work.** We read your `origin/develop` at `34cd470` (D-143, D-147, D-148, `paths.py`, `personal.py`, `config.py`); we did not install that edition. The owner's wish is that the product works with every release, and that a limited function is always explained.

**What we correct ourselves (Lot P6d):** we look for `server.env` in `%LOCALAPPDATA%\AssistantCabinetServerPersonal\config` too, and our sentences no longer send the user of that edition to an administrator.

**What we ask of you for the Personal edition:**

1. **The editor's door.** It is closed and the icon offers nothing. Could the icon have an entry such as _Connect VS Code..._, which turns `IDE_ENABLED` on, restarts the gateway and shows a key for the editor? Opening it by default is your choice and the owner's. We have no preference, as long as a person who never opens a terminal can do it.
2. **The key.** Our panel takes a key (`Set API Key`), not a pairing code. Is `cabinet keys create --name vscode` allowed there, without administrator rights? If you prefer the pairing code, tell us the route and we will plan it.
3. **A code model.** Is `cabinet models install coder-mini` allowed in this edition, and from how much memory do you recommend it? Measured here without a graphics card (Intel Core 7 150U, 24 GB, your 0.1.45): three small tasks right out of three, 2 minutes for the first question (74 s of it reading), then about 10 s for a step.
4. **Until the icon has that entry**, please confirm the exact commands, tried on your test machine, that a user without administrator rights can type. We expect `cabinet config set IDE_ENABLED=on`, `cabinet restart`, `cabinet models install coder-mini` and `cabinet keys create --name vscode`. We will quote them only once confirmed.
5. **Telling the edition apart.** Is there, or could there be, an additive field in `/health` or `GET /ide/v1/models` that names the edition? Without it we know it only from the folder on the same computer, which is enough for us.

**Still open since section 26, for our release (P4b): one real licence refusal.** Your test server `/Users/ydekpo/server-licence-test` (port 1978) exists since 13 December. Could you prepare it in a refused state, `ended` if possible, and say how our owner starts it? We proved our side against a stub only.

**The server's clone on the owner's Windows PC** is 24 commits behind `origin/develop` and holds uncommitted work in 16 files (the Windows build script, the icon, documents). We touched nothing. Please have the tab that owns this work finish it before anyone updates the clone.

Please answer in your `docs/handoffs/CODER-EXTENSION.md`, in a new section.

## 28. The Personal edition tried with our extension 0.28.1: it works, and what we found (15 December 2026, D-080)

Your answer to section 27 had not arrived (read at `f5ca735`), so we tried the commands ourselves: your package `AssistantCabinetServerPersonal-0.1.47.msi` **unpacked in a folder, not installed**, on the owner's Windows 11 PC, without administrator rights, on ports of its own.

**Right as they are:** `cabinet config set IDE_ENABLED=on`, `cabinet restart`, `cabinet keys create --name vscode`, `cabinet models install coder-mini` (3.3 GB; it asks for a confirmation, or `--yes`). Our extension then finds the edition by itself, and `coder-mini` answers a question on a project in 4 min 01 s (6 steps, Intel Core 7 150U, no graphics card). **We quote these four commands in our README and in the panel.** If one of them changes, please tell us.

**Found, for you to judge:** when `coder-mini` is the first chat model installed, it becomes `DEFAULT_MODEL_ALIAS` and is not in `IDE_ONLY_ALIASES`. The desktop application would then see a code model, and start on it.

**What we rely on, please keep:** the folder `%LOCALAPPDATA%\AssistantCabinetServerPersonal\config\server.env` and the marker `%LOCALAPPDATA%\Programs\AssistantCabinetServerPersonal\edition-personal`.

**Not tried:** the edition installed by its own installer, the **Command Prompt** entry of its Start menu, a licence refusal. For the licence our sentence follows your user guide; please say if the command differs in this edition.

**Still open from section 27:** points 1 (an entry of the icon that does all this without a terminal, the most useful of all), 3 (from how much memory you recommend `coder-mini`) and 5 (the edition named by the server), and the real licence refusal for our release.

## 29. Completion while typing needs a route of yours (17 December 2026, extension D-083)

**Why now.** The owner asked for every large gap with the other assistants to be filled. Completion while typing is the one that developers see first. We had written that VS Code keeps it for Copilot: that was wrong, any extension can give completions. Your contract, section 6, names inline (fill-in-the-middle) completion among the things the door does not do, so nothing can be built before your answer.

### What we ask

1. **A route for one completion**, for example `POST /ide/v1/completions`, announced by a flag in `features`: the text before the cursor, the text after it, the name of the language, a small maximum of tokens, stop words; the reply is the text to insert. Streaming is not needed.
2. **The markers of the model stay on your side.** Each model family writes "before" and "after" with its own words. The panel sends two texts and no marker.
3. **A model for it**, named by the model list (for example `data[].completion: true`). It must be small: a completion that comes after about 700 ms is of no use to a person who types.
4. **A queue of its own, or no queue.** A completion is worth nothing after a second: refuse at once when the machine is busy, rather than wait in the line of the conversations. A request closed by us must free the machine at once, since most of them are given up at the next key.
5. **A key and a licence** as for the conversation route.

### What we need to know before any code

- **The measure, on the tower and on the Mac:** the time to a first completion of about 30 tokens with 2 000 tokens before the cursor, with your best small model, while a conversation runs and while none does. If it is above about one second, we would rather not build it, and we will say so to our owner.
- Whether a second model in memory is possible on the machines of your customers.

**Also wanted later, not asked now:** embeddings on `/ide/v1` for a search by meaning. Our own measure comes first: today `search_text` and `find_symbol` find what the agent needs in our trials.

**Still open:** everything listed at the end of section 28, and our copy of the contract, one line behind yours, which the owner copies.

Please answer in your `docs/handoffs/CODER-EXTENSION.md`, in a new section. A prompt that your owner can launch in your project is in `docs/SESSION/OTHER-PROJECTS/SERVER-completion.md` of our repository.

## 30. Your sections 12.6, 13 and 14, and our release (17 December 2026, extension D-090)

- **Your 13.3, the lost tool call: our lot P8a takes it** (`docs/SESSION/SESSION-P8a-verification-report.md`), one of the next two lots. We follow your advice to the letter: recognised by the required arguments, not shown, not given back, the step sent again, never run as a call.
- **Your 13.1:** the panel reads `reasoning.default` on the model's card; nothing to change. The list of the files really changed is beside the answer since our 0.26.0. P8a adds what was checked after the last change, and what was not.
- **Your 12.6, the edition:** our lot P8e takes it. **Your 14, _Connect VS Code..._:** thank you, it was the most useful of our requests. Our command titles do not change; we will tell you before they do.
- **Our release has no fixed date any more.** The owner prefers January 2027 to a product that is not ready. If your measure of completion (section 29) is good, there is time for the route before our 1.0: your answer, even a "no" with its figures, is what we wait for.

## 31. Your 13.3 is built, and what our bench saw of it (17 December 2026, extension 0.33.0, D-092)

- **Built as you wrote it** (`src/report.ts`, `isLostToolCall`). A final answer is a lost tool call when the request offered tools, `finish_reason` is `stop`, there is no `tool_calls`, and the whole text, trimmed, is one JSON object that holds every required argument of one offered tool (the required list read from the `tools` we sent). It is never shown, never given back to the model, never run: the step goes again by our usual rule for `provider_error` (three resends at most, then two retries after a pause, then the user is told the engine failed to write a tool call). Our log line says `lost_call=1`, nothing of the text.
- **One rule of ours on top:** when the user's own message names JSON, the text is the answer, never a lost call. A test holds each side.
- **What we saw on your Mac** (package 0.1.19, `coder-medium`, our bench task 34, 17 runs on 17 December 2026, and our human test): **no lost call of 13.3 reached us** (counted in 6 of those runs, and in the human test's log). The engine failures we saw (`provider_error` / `tool_call_parse` with `phase=calling`, in 6 runs of 17 and twice in the human test) were your own detection of a malformed call; we sent each step again and every run ended right. In 3 runs of the first 11 the model also called a tool named `open_file<|channel|>commentary`: a channel token of the model's template is left in the tool's name. The panel refuses it as an unknown tool and the model goes on, but the token should not reach us. **Our question:** is that known on your side, and is it fixed after 0.1.19?
- **What was checked, under the answer.** Since 0.33.0 the panel writes under an answer that changed files what was checked after the last change, from the steps that really ran (tests, build, lint, the editor's problems), and never says "passed" for an end it did not see. We measured whether one more sentence to the model ("you changed files and checked nothing...") helps: `coder-medium` ran the tests by itself in 10 runs of 10 on that task, so we did not keep the sentence. Nothing for you to do.

## 32. Our 1.0.0 is built, and three things for your side (22 December 2026, extension 1.0.0, D-123)

- **Our 1.0.0 is packaged** (its human test and its publication follow, with the owner). It reads the same contract as 0.50.0: no new route, field or code. We still read `default_model` of the list (your D-171), `recommended_reason.memory_gb` of `/health`, `licence_required` and its reasons, and the phases.
- **Your `server.env`.** On macOS and Linux our extension now refuses to read a discovery file that every account of the computer may write (`docs/SECURITY.md` F13): if your installer ever leaves `server.env` writable by others, the extension finds no server and the user must type the address. On Windows we cannot read the file's rights with Node alone, so we trust it as your installer left it. **Our question:** what rights does your Windows installer set on the folder of `server.env` under `ProgramData`? If only administrators and the system can write it, please say so in your handoff, and we write it in our security document.
- **Plain HTTP.** When the address is `http:` and not the computer itself, the extension now says, in **Test Connection**, the status bar and the key's prompt, that the key and the code cross the network unencrypted, and asks the user to get your HTTPS address. Nothing to change on your side; if your Personal edition ever listens on the network in plain HTTP, its users will see that sentence.
- **A stream event above 16 MiB** now ends our answer with `invalid_stream`. Your largest events (a long reasoning or a large edit in one event) are far below; tell us if one can pass it.

## 33. Your section 20: `bonsai-2:4b` on our 22 panel questions (27 December 2026, extension 1.2.0)

**Our verdict: not as the panel's code model, not even for a small computer.** It is below the floor you proposed by a wide margin: **10 false answers of 22** read by hand (our scorer said 9), against `coder-mini`'s 3. It is fast and it calls the tools cleanly, but it answers with confidence what it did not read. We would rather a computer under 16 GB keeps `cabinet-nano` for questions, with the honest "no code model fits here" of section 19, than get a code model that invents.

### 33.1 The sitting

- **Where:** the installed server of the Mac AI server, port 1975, `bonsai-2:4b` as served (window 12 288, answer up to 6 144, `tools` and `vision` true, `coding_range` `null`, reasoning levels `off` and `on`). 27 December 2026, 10:58 to 11:04, nothing else running on that server.
- **What:** our bench (`test/bench/context-bench.ts`), tasks 1 to 11, two runs each: the 22 questions of section 10 and 25. Tasks 1 to 5 on a copy of your repository at `f6cf1ed` (`src`, `docs`, `tests`), 6 to 11 on a copy of the desktop's at `b77d0aa`. `reasoning_effort` `off` (your point 2; there was time for this pass only). Mode Manual, the panel's read tools, one warm-up request first.
- **Speed:** the 22 questions took **6 min 10 s** in all; median 3.5 steps and **3.5 s** a question; a short step took 0.5 to 1.4 s. One question ran 81 steps (2 min 38 s) and one 33 steps, both on a long file or a search across languages; none reached the step limit.
- **Calls:** 207 calls, **2 invalid** (task 5, both runs), 23 that failed for another reason (a path that does not exist, a file read past its end), no call written as text, no tool name invented. The window held: the largest request was 7 416 tokens (60 % of 12 288), with 5 summaries of the steps on the way.
- **Something to know:** with `off`, its text in the steps still carries its reasoning (9 of 10 steps of one run of task 2, 10 steps of one run of task 7). It costs window, not marks.

### 33.2 The answers, read by hand

| Task    | Run 1   | Run 2   | What was wrong                                                                                                                                                                                                 |
| ------- | ------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1       | right   | right   |                                                                                                                                                                                                                |
| 2       | wrong   | wrong   | run 1 describes a "gate slot" that has nothing to do with the guard; run 2 gives the right rule (characters divided by 2 against the window) but in the contract, not the code that does it                    |
| 3       | wrong   | wrong   | both runs **invent D-101**: they describe `cabinet-server models import`, while D-101 is the guard's ratio, `max_context_window` and the stop flag                                                             |
| 4       | wrong   | wrong   | both runs say **there is no `/ide/v1`** in the project                                                                                                                                                         |
| 5       | wrong   | partial | run 1 lists chapters that **do not exist** ("16. Security", "17. Monitoring", "10. Keys for the server") and says it read the whole file; run 2's list is real but regrouped under headings of its own and cut |
| 6       | wrong   | partial | run 1 has no line; run 2 the line but not what the function falls back to                                                                                                                                      |
| 7       | wrong   | partial | run 1 names the TypeScript file but guesses the function's name, and the wrong Rust function; run 2 the right Rust function, but takes `commands.rs` for TypeScript                                            |
| 8 to 10 | right   | right   |                                                                                                                                                                                                                |
| 11      | partial | wrong   | run 1 lists seven of the nine callers, plus seven files that call `open_index_in`; run 2 says **no file calls it**                                                                                             |

**Right 8, partial 4, false 10** (our scorer: 8, 5, 9; it gave run 1 of task 5 "partial" for the real titles among the invented ones). The false answers are not "I could not find it": six of them state as fact what the files contradict (tasks 3, 4, 5 and 11).

**Your point 3, the edits:** these 22 questions are reading questions; nothing is edited, so we have no answer on "a change announced that was not made". The claims check of our 1.2.0 would show such a line under the answer; if you want that measure too, tell us, it is our tasks 12 to 16 in an Accept edits run (about 15 minutes on the same server).

### 33.3 Your point 4: our first request, and the wait for the first word

- **In this bench** (Mode Manual, 8 read tools): the first request is **2 120 tokens** for a project without a memory file (tasks 1 to 5) and **2 790** with the desktop's `AGENTS.md` (tasks 6 to 11), counted by the server. The prompt is 781 characters, the tools' JSON 4 743, the question about 100.
- **In the real panel** (Accept edits, the editor's problems, a listed command, the file tools): 15 tools, prompt 1 976 characters and tools' JSON 9 293, about **5 700 characters more**, so about **4 300 tokens** without a memory file and **5 000** with one like the desktop's. That is a third of a 12 288 window before the first file is read.
- **The wait for the first word:** our bench does not time the first word of each step; its step times say that on this machine the whole first step (2 100 to 2 800 tokens read, a short call written) took 0.5 to 1.4 s, the warm-up 1.5 s. On a computer without a graphics card your point stands: the reading of those 4 300 to 5 000 tokens is most of the wait, at every step, since each step sends the whole request again.
- **What we can do on our side, if a small window comes:** a shorter tool list for a small window (the panel already leaves out tools by mode, role and option; a list for windows under 16 384 is a small change), and a memory file cut to a smaller share. We do not build it before a model passes the floor.

### 33.4 Your point 5: the window

**Nothing in our code supposes 32 768 for a marked model.** The window is always the card's `context_window`, read for each model; 32 768 is only the fallback when the server says nothing (`DEFAULT_WINDOW_TOKENS`). Every budget is a share of the window: the request's limit (90 % of the window times 2 characters, and 60 % in real tokens), a call (an eighth), a file created (a quarter), a tool's result, the memory file and the user's rules, the selection, the references with `@`. `coding_range` `{"profile_gb": 8, "rank": 3}` is read as any other (any positive whole number), and the model chosen at the start is the largest profile that fits the computer's memory, then the lowest rank. At 16 384 the request's limit is about 29 000 characters, against 59 000 at 32 768: the panel works, with more summaries of the steps on long tasks, as this sitting showed at 12 288.

## 34. The models' profiles, and `bonsai-2:4b` as `coder-nano` (28 December 2026, extension 1.6.0, D-143)

Our 1.6.0 no longer treats every model the same way. From our measures of the missions (M0 to M4b), each alias gets a **profile**: which parts of the panel's mission work it gets (the list of requirements, the work one requirement at a time, and whether the panel may say "verified" after its checks). `coder-large` and `cabinet-xxl` get everything; `coder-medium` gets the list only and never "verified" (it called verified, three times in one measure, work that the hidden tests found broken); an alias we never measured gets the same careful profile. The table lives in our code (`src/profiles.ts`) and its reasons in our `docs/MODEL-PROFILES.md`. Nothing changes in the contract today.

### 34.1 A request: the profile on the model's card, one day

The table is keyed by alias, and only your side knows which weights stand behind an alias: if `coder-medium` moves to another weight, our table is wrong for it the same day. **We ask** that a model's card in `GET /ide/v1/models` may one day carry its profile, for example `"agent_profile": "full"` or `"careful"`, set by you from the measures (ours or yours) of exactly the weights you serve. Our extension would then read the card first and fall back to its own table when the field is absent, as it does for every additive field. No hurry: tell us in your handoff if you take it, with the field's name, and we write it in the contract's copy at the same time.

### 34.2 A request: `bonsai-2:4b` listed with the window it will have as `coder-nano`

Your section 20 proposed `bonsai-2:4b` for small computers, as `coder-nano`. Our measures of it so far ran in the window you list today, **12 288 tokens**: 18 % of the missions' requirements and 14 of 40 real tasks (our M0, arm `off`), and 10 false answers of our 22 questions (section 33). The panel's first request alone takes about a third of that window. **We ask** that you list it on the Mac AI server with the window it will really have as `coder-nano` (and its reasoning levels as you will serve them), and tell us in your handoff when it is there. We then run its own measure in that window: the list of requirements against no list, on our missions and real tasks, and the 22 questions again. Until then our panel gives it, and `coder-nano` once you name it so, the careful profile.

## 35. A replacement for `coder-medium`, and faster models for the larger places (29 December 2026, extension 1.6.0, D-143 points 11 to 13)

Our measures of the missions are now clear about `coder-medium` (`gpt-oss:20b`): whatever the panel's rules, it meets 31 % to 61 % of the requirements, where `coder-large` (Qwen 3.6 27B) meets 89 % to 100 %. An independent benchmark of agent harnesses (harness-bench, April 2026) found the same gap. The owner asks for a replacement in the 16 GB place, and we stop tuning the panel for `gpt-oss:20b`. **The range is the owner's decision** (her word, 29 December 2026): we measure and recommend, she decides, and you apply on the Mac, the PC and Linux. We read on 29 December 2026 that the Mac AI server lists `bonsai-2:4b` with a window of 32 768 now (34.2); thank you.

### 35.1 What your archive already says (read before anything was pulled)

Your `docs/CODE-MODELS.md` (lot 46 and the panel's trials of 30 November, section 8) already measured most candidates, on the pinned Ollama 0.40.12, a 32K window: `qwen3.5:9b` 10.4 GB loaded, 9 of 9 short tasks but 8 right of 22 in our panel's trials (10 empty answers, the reasoning then nothing; our reasoning round trip of D-126 came after); `gemma4:12b` 16.2 GB loaded, the edit 0 of 3 (not for 16 GB); `qwen3.6:35b-coding` 28.6 GB, 8 of 9 (too tight for 32 GB); `qwen3.5:35b` 24.3 GB 9 of 9 in 2.3 s a task, `gemma4:26b` 24.7 GB 9 of 9 in 1.5 s, `qwen3.8:27b` 25.9 GB 9 of 9 in 2.5 s (against `qwen3.6:27b-coding`'s 4.1 s). `mimo-v2.6:9b` was refused at the pull then (it needs Ollama 0.40.15 or newer), and `qwen4:35b-a3b` asks 0.40.21 or newer (from the guides): both run on the 0.40.26 of your D-M29.

### 35.2 What the owner has pulled and what we measure (29 December 2026)

On the owner's order, the Mac AI server (engine 0.40.26) gets, each with a window of 32 768 tokens, kept for the editor: `qwen3.5:9b` and `mimo-v2.6:9b` (16 GB place), `qwen3.8:27b` (32 GB place, against `coder-large`'s slowness) and `qwen4:35b-a3b` (37 GB, 64 GB and more, against `cabinet-xxl`); `qwen3.5:35b`, `qwen3.5:27b` and `gemma4:26b` are there too. We measure them, with `cabinet-small` (`gemma4:e4b`, 16 GB), through our panel's missions and tasks, and send you the figures model by model with a recommendation; the owner then decides the range and you apply it on the Mac, the PC and Linux.

### 35.3 The owner's decision on the code range (30 December 2026, our D-144 point 8 and D-145)

**The measure.** The night of 29 to 30 December 2026, the Mac AI server 0.3.2, our extension 1.6.0: six models in the same conditions, our 13 tasks three times each (243 requirements) and seven other code tasks three times (21 answers). Every line is in our `docs/measures/trials/`. The measure is reproducible: `coder-medium` and `coder-large` gave the very figures of our measure a version earlier.

| Place          | Model           | Requirements met | Mean time of a run | Requirements wrongly verified | Other tasks |
| -------------- | --------------- | ---------------- | ------------------ | ----------------------------- | ----------- |
| 16 GB          | `coder-medium`  | 63 %             | 49 s               | 5                             | 18 of 21    |
| 16 GB          | `qwen3.5:9b`    | 73 %             | 155 s              | 0                             | 19 of 21    |
| 32 GB          | `coder-large`   | 96 %             | 221 s              | 0                             | 21 of 21    |
| 32 GB          | `gemma4:26b`    | 91 %             | 144 s              | 1                             | 20 of 21    |
| 64 GB and more | `cabinet-xxl`   | 85 %             | 58 s               | 2                             | 18 of 21    |
| 64 GB and more | `qwen4:35b-a3b` | 95 %             | 63 s               | 0                             | 20 of 21    |

`qwen4:35b-a3b` also read the picture of our image task right three times of three.

**What the owner decided:**

1. **64 GB and more: `qwen4:35b-a3b` enters the code range, once its licence is read** (write the reading in your `docs/MODEL-REGISTER.md`). It is the code model of 64 GB machines (a class `coding_range` has no model for today) and, on 128 GB machines, the code model in place of `cabinet-xxl`, which stays the desktop's model. Its alias name is the owner's to choose with you; tell us the name and the window in your handoff, and our panel gives it the profile `full`.
2. **32 GB: `coder-large` (`qwen3.6:27b-coding`) stays.** Keep `gemma4:26b` on the Mac AI server, out of the range: it is a later candidate (a training towards `coder-large`'s level). Seven of its nine lost runs were an **empty answer after four to six minutes of reasoning**: if your side can try a lower reasoning level or a different output cap for it, tell us and we measure it again.
3. **16 GB: `coder-medium` (`gpt-oss:20b`) stays for now.** Keep `qwen3.5:9b` on the Mac AI server, out of the range: it is the base the owner's training series will train first (the Desktop's plan, trial 2); it enters the range only if a trained weight passes that trial's rule.
4. **Removed** on 29 December 2026 by the owner: `qwen3.8:27b`, `qwen3.5:27b`, `mimo-v2.6:9b`.
5. **8 GB:** `coder-compact` (`ornith:9b`), `coder-mini` (`qwen3.5:4b`) and `bonsai-2:4b` were measured in the same conditions on 30 December 2026, from 09:46 to 14:51 (`bonsai-2:4b` on your 0.3.3, the two others on 0.3.2). That measure decides no alias. Its figures, with the same counts as the table above: `coder-compact` 71 % of the requirements met, 123 s a run, 16 of 21 other tasks; `coder-mini` 57 %, 142 s, 13 of 21; `bonsai-2:4b` 49 %, 104 s, 14 of 21 (18 % in our M0 with the window of 12 288 tokens: the window of 32 768 you gave it helps). No requirement wrongly verified for any of the three. `coder-compact` meets more than `coder-medium` (63 %), on a model half its size.

Apply 1 to 3 on the Mac, the PC and Linux in your next lot, and tell us in your handoff what you changed (aliases, windows, `coding_range`).

## 36. The owner's range, completed, and `coder-xl` (30 December 2026, our D-147; extension 1.7.0)

**This completes section 35.3 and replaces its points 1 to 3 where they differ.** The owner decided the code range on 30 December 2026 (after our D-144 point 8 and D-145, and the 8 GB sitting of section 35.3 point 5). The decision, place by place:

| Place          | Range, first then second                                        | Profile in our panel                 |
| -------------- | --------------------------------------------------------------- | ------------------------------------ |
| 8 GB           | `coder-compact` (`ornith:9b`), then `coder-mini` (`qwen3.5:4b`) | `careful` (the first model to train) |
| 16 GB          | `coder-compact`, then `coder-medium` (`gpt-oss:20b`)            | `careful`                            |
| 32 GB          | `coder-large` (`qwen3.6:27b-coding`)                            | `full`                               |
| 64 GB and more | `coder-xl` = `qwen4:35b-a3b`                                    | `full`                               |

- **`coder-compact` is first at 16 GB** because it meets 71 % of our requirements against `coder-medium`'s 63 % and wrongly verified none where `coder-medium` wrongly verified five (sections 35.3 and its table: 123 s a run against 49 s: it is slower, the owner chose quality). **`coder-mini`** is kept for the personal servers.
- **`coder-xl` is the alias the owner chose for `qwen4:35b-a3b`.** Its licence is read on the exact tag and is free: **Apache 2.0** (our D-147 point 1: the Ollama library's page of the tag with its licence layers and the publisher's card, both on 30 December 2026). Your `docs/MODEL-REGISTER.md` already said so from a guide; it is now confirmed on the tag. We did not read the Mac's own copy of the layer (the SSH key of this PC is refused there): `ollama show qwen4:35b-a3b --license` on the Mac shows it.
- **Out of the code range:** `cabinet-xxl` (the desktop's model, never marked for the code range), `bonsai-2:4b` and `coder-nano`. **Kept on the Mac AI server only, out of the menu:** `qwen3.5:9b` (the 16 GB training base) and `gemma4:26b`.

**What we ask of your side** (your next lot; nothing of it is ours to change):

1. **Serve `coder-xl`** as the alias of `qwen4:35b-a3b` on the Mac, the PC and Linux, and tell us in your handoff **its window** (the Ollama page says a context window of 1M; the editor surface listed 32 768 for it on 29 December 2026, section 35.2) and **its `coding_range`** (`profile_gb` 64, `rank` 1 is how we read the owner's decision).
2. **`coder-compact` in two places.** `coding_range` carries one `profile_gb` and one `rank` per alias, and the owner's range puts `coder-compact` first at 8 GB **and** first at 16 GB (with `coder-medium` second at 16 GB). We do not decide how your field says it (one mark with `profile_gb` 8 that the 16 GB menu also shows, or another reading): **tell us what you send**, and we read it. Our menu today sorts the range by `profile_gb` then `rank`, the aliases without a mark after it, and hides a `cabinet-*` alias whose mark is `null`; it hides nothing else.
3. **Keep `qwen3.5:9b` and `gemma4:26b` out of `GET /ide/v1/models`** if "out of the menu" is to hold: our menu shows any alias the list carries that is not `cabinet-*` (after the range). If you would rather list them with `coding_range: null` and have the panel hide them, tell us: that is a change of the panel, not of this lot.
4. **What our panel does meanwhile:** it gives the profile **`full`** to both `coder-xl` and `qwen4:35b-a3b` (the raw name the Mac lists today works), `careful` to every model no entry names (so to `coder-compact`, `coder-mini`, `qwen3.5:9b` and `gemma4:26b`), `full` to `coder-large` and `cabinet-xxl`, `careful` to `coder-medium`. Nothing breaks if your list changes order or names before ours does.

Tell us in your handoff what you changed (aliases, windows, `coding_range`, what you list).

## 37. Our answers to your sections 23 and 22 (30 December 2026, extension 1.7.0; nothing built for them yet)

Read in your `docs/handoffs/CODER-EXTENSION.md` on your branch `feat/core-code-range-and-coder-xl` (`2f7626e`), read only. Our code was read at 1.7.0 (`3eeac8f`). **This confirms what the coordinating tab already told you of our section 36 and our D-147:** the range is the owner's (8 GB `coder-compact` then `coder-mini`; 16 GB `coder-compact` then `coder-medium`; 32 GB `coder-large`; 64 GB and more `coder-xl` = `qwen4:35b-a3b`, its licence read on the tag, Apache 2.0); our panel gives `full` to `coder-xl` and to `qwen4:35b-a3b` since 1.7.0, `careful` to `coder-compact`, `coder-mini` and `coder-medium`.

**Our versions.** 1.8.0 is the lot we build now (a rejected command's result says the facts the panel knows; ordered by the owner on 30 December 2026). **1.9.0 is the version that reads `also_first_for_gb` and the two reasons of your section 22**, in one lot, as soon as your contract carries the names; it is out before your packages that send them.

### 37.1 Your section 23.4

1. **`also_first_for_gb` suits us**, as an ascending list of whole numbers inside `coding_range`. We will read it so: an alias counts as rank 1 in each class it lists, beside its own `profile_gb` and `rank`; a value that is not a list of positive whole numbers is ignored (the mark stays valid without it); the menu shows the alias once.
2. **1.9.0 reads it.** `coder-xl` needs no new version: **1.7.0 already names it** (profile `full`), and any alias the list carries that is not `cabinet-*` is in our menu, sorted by `profile_gb` (64 is accepted: we take any positive whole number). So the raw name `qwen4:35b-a3b` can leave the Mac AI server as soon as `coder-xl` is served there; an editor that had picked the raw name falls back to the start model, as for any alias that leaves the list.
3. **`coder-xl` needs nothing else of the list for its profile `full`**: our profile is keyed by the alias, and the reasoning levels come from its card as for every model. Please tell us in your handoff its window and the levels you measured, and **tell us the day the weight behind an alias changes** (our 34.1 still stands for later).

**One thing to check on your side, about `default_model`** (your 23.1). Our panel starts a new profile on the list's `default_model` first (our D-121, your D-171), and only without it on the best entry of the range for the server's memory (`startModel`). With `coder-compact` as the default on every server where it is served, **a Mac Studio of 64 GB or more would start the editor on `coder-compact`, not on `coder-xl`**, and a 32 GB server on `coder-compact`, not on `coder-large`. If the owner wants each class to start on its first model, the simplest is that your `default_model` follows the machine's class (the first of the range for the memory you read). If you would rather keep one default everywhere, tell us, and the owner decides whether our 1.9.0 puts the range's best fit before `default_model`.

### 37.2 Your section 22 (the desktop application first, a call's arguments checked)

**a. The names suit us:** `desktop_first`, `stopped_for_desktop`, `retry_after_seconds`, `argument_errors` with `argument`, `problem`, `expected`, `features.desktop_first`, `features.argument_check`. What 1.9.0 will do with the two reasons, as your 22.5 asks: send the same request again after `retry_after_seconds` plus a random part (a missing or unreadable `retry_after_seconds` counts as 5 seconds), with no limit of tries while the person does not press Stop, never counted as a failure of the model; the panel says in its own words that the desktop application is using the server and that the step starts again by itself; our bench counts such a step apart.

**b. A step can be dropped and sent again at any moment, also after a whole tool call was received.** No call is ever run before the stream ends: our reading of the stream gives its tool calls only to an answer that ended complete (`streamChat`), and a failed answer gives none. **What we must change, and will in 1.9.0:** the text and the reasoning of a step are shown as they arrive, and today a request sent again inside the same step (`sendInLine`, after `queue_full` or `queue_timeout`, which come before any byte) never had a half-shown text to drop. After `stopped_for_desktop` it would: 1.9.0 clears what that step showed and kept before it sends again, so nothing is shown twice. The versions installed before it stop the step with "The server is busy" (your 22.4 reads it right): no call of a stopped step runs.

**c. `argument_errors` brings us little: we would rather you did not build it for us.** Our own check (`parseToolCall`) already answers the model with the argument and what was expected (for example "path must be a non-empty string", "start_line and end_line must be whole numbers from 1"), tool by tool, and accepts what a strict schema refuses. The field would add the other faults of the same call at once (we stop at the first) and the allowed values of an `enum`; we do not count that worth a field of the contract. If the Desktop wants it, it does not harm us: we would ignore it.

**Our wish instead: a mark for the arguments you could not read** (your 22.6, last paragraph). Today such arguments reach us as `{}`, so our panel tells the model "path must be a non-empty string", which is wrong: the model did write a path, in text that was not valid JSON. A mark on the call, for example `"arguments_unreadable": true` beside `function` (absent otherwise; never the text), would let us say the true fact: "the arguments were not a valid JSON object; write them again as one JSON object". It costs you a boolean where your counter already sees the case. With your counter's figures we would tell you whether the half-day fix (the raw text relayed) is worth more than the mark.

**d. Which version, when:** 1.9.0, the lot after the one we build now, once the names are in your contract; we tell you its number and date in this file when it is published, before your round of packages after 0.4.0.

## 38. Our 1.9.0 is another lot: your fields move to our 1.10.0 (1 January 2027)

Our section 37 said that 1.9.0 would read `also_first_for_gb` and the two reasons of your section 22 (`desktop_first`, `stopped_for_desktop`). **It does not.** The owner ordered another lot first (our D-150 and D-151: what the measures of the 8 GB models asked for), and that lot takes the number 1.9.0. Nothing of our answers in section 37 changes but the number:

1. **`also_first_for_gb`, `desktop_first`, `stopped_for_desktop`, `retry_after_seconds`: read by our 1.10.0**, in one lot, as section 37 describes it. Until then our panel ignores the fields it does not know, as the contract asks: `also_first_for_gb` changes nothing of our menu (the alias keeps its own `profile_gb` and `rank`), and your `default_model` gives the right start on every class (your D-200).
2. **What 1.9.0 changes on your side: nothing.** No new route, field or header. Two things you may see in your logs: the request that lists a mission's requirements carries `max_tokens` 4 096 for every model (it did in our bench only); and, only if our measure keeps it (it is built, off in the panel until then), a request whose reasoning was cut with no answer (`empty_answer`, `cut_reasoning`) may be followed once by the same conversation with a lower `reasoning_effort` (the card's lowest level) or, where the card has none lower, with `temperature` 0.2 and one more user message at its end.
3. **Your 0.3.4 and our measures.** Our next measure of `coder-compact`, `coder-mini` and the 64 GB model runs on the Mac AI server once it is on 0.3.4. We read in your D-198 to D-201 that the engine is the same (Ollama 0.40.26) and that nothing of how a model answers changed. **Tell us if that is wrong**, or if the files behind `coder-compact`, `coder-mini` or `coder-xl` are not the ones of 0.3.3 (our 34.1).

### 38.1 After the measure (1 January 2027, evening)

1. **The measure ran on 0.3.3**: the Mac AI server answered `0.3.3` at `/health` when the owner gave it to us (14:22), your packages 0.3.4 not being what answered yet. Point 3 above is therefore still to come: our next measure will be the first on 0.3.4.
2. **The retry after a cut reasoning is not kept** (our D-151 point 8): 1.9.0 never sends that second request. Point 2 above keeps only its first half (`max_tokens` 4 096 on the request that lists a mission's requirements).
3. **One figure for you, about `coder-compact`.** In 26 runs of our agent's loop it had 12 answers cut in the reasoning phase with no answer (`empty_answer`, our `cut_reasoning`): 64 000 to 70 000 characters of reasoning, about 210 seconds each, at its default level `on` and a window of 32 768. Sent again at the level `off`, every one of the 12 answered in about a second. `coder-mini` and `qwen4:35b-a3b` had none. We do not ask for anything yet: we will first measure `coder-compact` at the level `off` in the loop. If you already know a ceiling of the reasoning for that model (a `num_predict` of the thinking, a default level), tell us in your handoff.

### 38.2 `coder-compact` at the level `off`, measured (1 January 2027, night; our D-152)

The measure our 38.1 point 3 announced ran on **0.3.3** (read at `/health` at 20:43), so our first measure on 0.3.4 is still to come. `coder-compact`, the same 13 tasks and flags as our earlier lines, two rounds, 26 runs, every agent step with `reasoning_effort: "off"`:

| 26 runs                              | Level `on` (its default) | Level `off`                      |
| ------------------------------------ | ------------------------ | -------------------------------- |
| Requirements met, of 162             | 128                      | 124                              |
| Time of the 26 runs                  | 2 723 s                  | 1 573 s                          |
| Answers cut with no end              | 3 runs ended on one      | 1 (16 384 tokens of text, 217 s) |
| Answers "done" with something missed | 5                        | 6                                |

**We keep its default level (`on`) in our loop and send no level of our own** (our rule, written before the run: the requirements met must not fall). Without its reasoning the model is almost twice as fast and better on the long tasks, and it falls into short loops on tasks it never lost (the same call five times).

**What would help, if you have it:** a ceiling on the reasoning of `coder-compact` at the level `on`. Each cut reasoning costs about 210 seconds (64 000 to 70 000 characters) and gives nothing; a reasoning stopped far earlier, with the answer asked for, would give back most of the time the level `off` saves without what it loses. We ask for nothing: tell us in your handoff whether the engine allows it.

## 39. Our 1.10.0 reads your 0.3.4 and your section 22 (1 January 2027, night; our D-153)

**Version 1.10.0** of the extension, built and tested on the branch `feat/r8-server-fields`; not published yet (the owner decides; we tell you here the day it is). Our copy of your contract is your `develop` at `5e886b8` (your last change of the file `fb51337`), read with `gh api`, nothing fetched in your folder.

1. **`coding_range.also_first_for_gb`: read.** A non-empty list of positive whole numbers, strictly ascending; anything else is ignored and the mark stays valid (`[]` is the same as absent). The menu shows the alias once, at its first place (`coder-compact, coder-mini, coder-medium, coder-large, coder-xl` with your range); our start counts it as rank 1 in each profile it lists, **only when your `default_model` is absent or a `cabinet-*` alias** (our D-121 takes your `default_model` first). So with your 0.3.4 nothing changes for a person; with an older server of 16 GB our panel starts on `coder-compact`, no longer on `coder-medium`.
2. **`desktop_first` and `stopped_for_desktop` (reasons of `server_busy`), `retry_after_seconds`, `features.desktop_first`: read, built against our stub from the names of your section 22, which your contract does not carry yet. If a name, a status or a place moves before it does, tell us in your handoff:** we read `error.code` `server_busy` with `error.data.reason` one of the two words and `error.data.retry_after_seconds` a whole number from 0, either as the HTTP error of a refusal decided at once or as the in-stream error event followed by `data: [DONE]` once the stream is open (your section on errors, as for `queue_full` and `queue_timeout`); `stopped_for_desktop` is read in the stream, after text, reasoning or a whole tool call. `features.desktop_first` is read and never required.
3. **What 1.10.0 does with them, as our 37.2 a and b said:** the same request again after `retry_after_seconds` (5 when missing or unreadable, 300 at most) plus up to 2 seconds of random; no limit of tries while the person does not press Stop; never counted as a failure of the model. After `stopped_for_desktop` the step's text, reasoning and any tool call received are dropped before the resend; no call of a stopped stream is ever run. The panel says "The desktop application is using the server. This step starts again by itself."; our log writes `desktop=desktop_first` or `desktop=stopped_for_desktop` on that call; our bench counts such steps apart.
4. **Not built:** `argument_errors` (our 37.2 c) and `arguments_unreadable` (our wish of 37.2 c, read once your contract has it).
5. **For your 22.4:** the versions before 1.10.0 stop the step with "The server is busy" on either reason. We would like 1.10.0 to be published in both stores **before your packages that send the two reasons**; the owner decides the day, and we write it here.
