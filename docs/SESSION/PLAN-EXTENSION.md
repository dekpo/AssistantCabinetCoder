# Implementation plan: the VS Code extension "Assistant Cabinet Coder" (revised 27 October 2026)

> **Superseded in part (23 November 2026, decision D-026).** The extension is moving from the editor's chat to a chat panel of its own. Lots X2a, X2b, X3 and X4 below are paused and replaced by the panel's lots. **The current plan is section 4, "State and rolling plan (revised 29 November 2026)".** The rest of this plan is kept as the record of the first design.

Project: **AssistantCabinetCoder** (folder `C:\Users\dwyol\Documents\CURSOR\AssistantCabinetCoder`, remote `https://github.com/dekpo/AssistantCabinetCoder.git`). It replaces the first plan, which called the project `AssistantCabinetVSCode`. The binding rules of every chat are in `COMMON-RULES.md`; the contract with the server is `docs/IDE-CONTRACT.md` (tracked); the lots are the `SESSION-X*.md` files, one per chat. This plan is a local session document (the folder is in `.gitignore`); anything of it that is committed is in English.

## 1. What it is, and how it is installed

An ordinary VS Code extension, delivered as **one `.vsix` file**: in VS Code, Extensions view, menu `...`, **Install from VSIX...** (or `code --install-extension file.vsix`). No marketplace, no account, no installer. The server's MSI does **not** deliver the file.

## 2. What the extension brings to VS Code

| In VS Code | What the extension does | Lot |
| --- | --- | --- |
| Connection | Finds the server (reads `server.env` on the server's own machine), HTTPS with the authority file, API key in VS Code's secret store, connection test, content-free log, status bar | X1a |
| Chat model picker | Adds the server's models, with their window, tools and images | X1b |
| **Ask**, **Agent**, **Plan** modes (Local session) | Translates VS Code <-> server faithfully: text, tool calls, tool results, pasted images | X1b |
| Tool for images | `cabinet_view_image`: reads an image **on this machine** and shows it to a model that can see (or, with the server's vision alias, describes it) | X2a, X2b |
| Tool for documents | `cabinet_read_document`: reads a PDF, Word, Excel, PowerPoint, CSV or scanned file **on this machine** and has the server turn it into text | X2b |
| Agents list | 5 agents shipped in the `.vsix` (Implementer, Reviewer, Architect, Debugger, Test Writer) plus a command that copies the administrator's catalogue into `.github/agents/` after a preview | X3 |
| Release | Robustness, security review, `.vsix`, final README, full human test | X4 |

**Reading, creating and editing files, running the terminal or the tests: the VS Code Agent does it, on this machine, with the user's approvals.** The extension does not reimplement it; it gives the agent a good model and the two tools VS Code lacks (documents and images).

## 3. What was verified in the VS Code documentation (dated 21 October 2026) and its code

- An extension can provide models to the chat (`languageModelChatProviders`), with tools and images.
- **Models brought by the user work without a GitHub sign-in and without a Copilot plan, even offline.** My biggest doubt, lifted by the documentation, **to be confirmed by the probe X0** on the owner's VS Code.
- **Plan** exists in the Local session (`/plan`), with its model set by `chat.planAgent.defaultModel`.
- Limits stated by VS Code: **inline suggestions** (ghost text) and **semantic search** need a Copilot plan, so they will not be available; for a Copilot Business/Enterprise account the GitHub administrator can disable the "bring your own model" policy.
- A model without tool calling is not offered to the agents: the extension announces "tools" only if the server confirms it.
- Custom agents are `.agent.md` files; **a `.vsix` installed by hand cannot register agents dynamically** (a "proposed" API), hence the sync command. The static `chatAgents` contribution for the shipped agents is to be confirmed by X0.

## 4. The lots (one chat per lot; none above about six hours, per the practices)

The first plan had four lots (X1 at 14 to 18 hours and X2 at 7 to 10 hours were too big). X1 is now X1a and X1b; X2 is X2a and X2b.

| Lot | Branch (from the previous one) | Content | Estimate | Owner's test | Needs on the server side |
| --- | --- | --- | --- | --- | --- |
| *setup* | `docs/setup` | `.gitignore`, the practices, the contract (done by the planning chat; the owner commits it) | - | none | - |
| **X0** | `feat/x0-spike` | **Probe**: repository set-up, a throw-away spike extension and a script for the owner (about 40 min); measures what VS Code really sends, sign-in-free use, images, attachments, shipped agents, tool names, `when` clauses. **Stops and waits for the owner's go.** | 2 h | about 40 min | none |
| **X1a** | `feat/x1a-foundations` | **Foundations**: manifest and settings, server discovery, HTTPS transport with the authority file, SSE parser, typed client for `/health` and `/ide/v1/models`, key in the secret store, commands, status bar, content-free log, **stub gateway**, privacy and risk guard tests | 6 h | about 15 min | none (stub; `GET /health` of the tower works today) |
| **X1b** | `feat/x1b-provider` | **Model provider**: models in the picker, full conversion in both directions, streaming, tool calls, images, calibrated token count, error messages, spike removed, README | 8 h | about 40 min | Lot 15b + `IDE_ENABLED=on` (or the stub) |
| **X2a** | `feat/x2a-view-image` | **Image tool, `view` mode**, and the shared path-safety and size rules for both attachment tools | 4 h | about 15 min | none |
| **X2b** | `feat/x2b-read-document` | **Document tool** and `describe` mode through `POST /ide/v1/files/analyze`, availability from `features` | 5 h | about 25 min | Lot 17b (and 17a) (or the stub) |
| **X3** | `feat/x3-agents` | **Agents**: five shipped agents, sync of the server's catalogue (preview, marker, never a silent overwrite) | 5 to 7 h | about 25 min | Lot 16 (or the stub) |
| **X4** | `feat/x4-release` | **Robustness, security, `.vsix` release**, final README, full human test | 5 to 7 h | about 60 min | all |

### State and rolling plan (revised 29 November 2026, after a pause of six days)

Facts of the day: Lot P1 was built (395 tests, version 0.5.0, D-034) but left uncommitted on `develop` and its human test was never played; the owner commits it on `feat/p1-panel-finish` and plays the test in `SESSION-P1-test.md`. The Mac's server is **0.1.14** (server Lot 55, D-M14): it carries D-100 and D-101 (`features.stop_at_every_stage`, `max_context_window`), tested on the Mac on 28 November 2026; Windows MSI 0.1.36 to 0.1.42 carry them too (not tested on the editor door). The server's Lot 46 (the coding recipe, plain-text tool calls, the range of code models) **was never run**: the server still waits for the P0b measures that `docs/handoffs/SERVER.md` section 1 already gives (the owner carries a one-line message, see that file's section 3). The server now has its own model catalogue (`cabinet-xxl` to `cabinet-nano`, no code alias), a fresh install serves no chat model (server D-102 (4)), the default port is 1975, and Linux is its third platform (no package yet; `server.env` in `/etc/assistant-cabinet-server/`).

Lot P2 of the table below is split in two, each about six hours (practice 3):

| Lot | Branch | Content | Version | State | Prompt |
| --- | --- | --- | --- | --- | --- |
| P1 test | `feat/p1-panel-finish` | The human test of P1 on 0.1.14, its run record, the verdict D-036, the merge into `develop` | 0.5.0 | **done** 29 November 2026: validated (D-036), merged into `develop`, `main` stays at 0.4.0; 395 tests | `SESSION-P1-test.md` |
| P2a | `feat/p2a-images` | Images pasted or attached in the composer for a vision model; the tool `view_image`; images kept with the conversation | 0.6.0 | **done** 29 November 2026: validated (D-038), merged into `develop`, `main` stays at 0.4.0; 453 tests | `SESSION-P2a-images.md` |
| P2b | `feat/p2b-context` | **Replanned (D-039, D-040): the agent within its window**: bounded results, old results masked, the window's fill, no repeated identical call, 25 steps, office files left to the desktop application; measured before and after on the Mac. (The former plan, documents through the server's analysis route, is not built.) | 0.7.0 | **done** 30 November 2026: validated by the owner, merged into `develop` (`2ee3974`); 472 tests | `SESSION-P2b-context.md` |
| P2c | `feat/p2c-navigation` | Finding one's way in a large project: `find_files` (globs, `.gitignore` honoured), `outline` (language service or plain text rules) then reading by range, `find_symbol` (definitions and uses), a finer `search_text` (linear-time regular expressions, files only, context, pages) (D-043) | 0.8.0 | **done** 30 November 2026: human test passed after one fix (D-043 (9)), 522 tests | `SESSION-P2c-navigation.md` |
| P2m | `feat/p2m-model-trials` | **The panel's trials of the server's code models** (server lot 46, task 3b; D-044): the bench on the eleven models the server lists for the editor, with an automatic check of the answers, then a short human test with the best two or three; the recommendation per machine profile goes to the server | 0.8.0 (unchanged: the panel is measured as it ships) | **done** 30 November 2026: bench on the eleven models, human test passed (six right answers of six); the owner's range of six models (D-045); 549 tests | `SESSION-P2m-model-trials.md` |
| P2d | `feat/p2d-memory` | The project memory file (`AGENTS.md`, then `CLAUDE.md`), a summary of the earlier messages when they fill half of a request, **Continue** after the step limit; the plan the agent keeps decided with the bench (D-046); measured with `gpt-oss:20b`, `qwen3.6:27b-coding` as a check (D-045 (3)) | 0.9.0 | **built** 30 November 2026 (D-046, D-048, D-050), 591 tests; human test passed (`docs/human-tests/P2d-memory.md`, closed 1 December 2026). The server's answer on the engine failures (its D-126 to D-129: give the model's reasoning back) is the next work, asked by the server before P2e; merged into `develop` (`30096e8`) | `SESSION-P2d-memory.md` |
| P2r | `feat/p2r-reasoning` | **The reasoning given back, and work that does not wait for the user (D-051)**: the model's `reasoning` kept, saved and sent back unchanged on the open answer's steps (server D-126, `features.reasoning_round_trip`), the phase `thinking`, the kinds of failure (`data.reason`, server D-127), one summary then a resend when the engine refuses a long conversation (server D-128); past 25 steps the loop goes on by itself up to a ceiling, the open answer's oldest steps summarised when needed, a loop in circles ended by itself, a pause then a new try after failed resends; Continue only as the last resort; the new contract copied | 0.10.0 | **built** (D-053, 1 December 2026): ceiling 100 steps, circles after 3 refused steps, pauses 10 s then 30 s, two new tries; measured on Mac 0.1.15 with `coder-medium`; human test passed the same evening (a 60-step task finished by itself, all 32 counts right), `docs/human-tests/P2r-reasoning.md` | `SESSION-P2r-reasoning.md` |
| P2t | `feat/p2t-modes` | **The agent's modes (D-052)**: a mode picker in the composer, per message, as in the reference: **Manual** (default), **Edit automatically**, **Plan**, **Auto**; Shift+Tab; Undo and Undo all for applied edits; a safety check that pauses risky edits; Plan reads only and ends with a plan to start | 0.11.0 | done: human test passed on 2 December 2026 (D-054, 676 tests) | `SESSION-P2t-modes.md` |
| P2s | `feat/p2s-living-answer` | **The living answer (D-051)**: a word per phase with dots that progress, a graphic thread of the steps whose nodes keep their mark, the reasoning shown live, the thread folded into one line at the end; nothing of it sent to the model; the setting `assistantCabinetCoder.progressDisplay` (`full`, `reduced`, `off`) | 0.12.0 | built 2 December 2026 (D-055), 738 tests; human test passed the same day (`docs/human-tests/P2s-living-answer.md`); three display defects fixed on the branch before the merge (D-055 (12)); the fourth defect, the window overflow, is Lot P2w (D-056) | `SESSION-P2s-living-answer.md` |
| P2w | `feat/p2w-window` | **The window never blocks the work (D-056)**: the arguments of earlier calls masked, a call out of proportion refused before it runs, a ladder of rungs the engine's refusal climbs, a last rung that goes on in a fresh window with a hand-over; a scripted model that writes 40 000 characters into one edit must finish | 0.13.0 | built 2 December 2026 (D-057), 759 tests (758 passing, the contract guard the expected red of D-055 (14)); measured the same evening (D-057 (12): task 16 right before and after, the models wrote short edits so the overflow did not recur; compaction before it is needed made answers worse and stays off); human test passed 3 December 2026 (run record in `docs/human-tests/P2w-window.md`: no answer ended by the window; the model did two files of three) | `SESSION-P2w-window.md` |
| P2p | (to be named) | **A large task split into planned parts (D-056 (4), D-057 (4))**: when a task is too large for one window, the agent proposes a plan whose parts each run in a conversation tab of their own, with a hand-over from one to the next | not yet numbered | the owner's choice of 2 December 2026: a later lot, not yet placed in the order | none yet |
| P2k | `feat/p2k-checkpoints` | **Checkpoints and going back, as in the reference (D-056, D-058)**: the record of each edit the panel applied (the text replaced and written, digests before and after, never the whole file, the owner's choice), saved beside its conversation (100 messages, 1 MB an edit, 20 MB a conversation, 30 days), so Undo survives a reload; on each user's message **Fork conversation from here**, **Rewind code to here**, **Fork conversation and rewind code**, **Restore conversation**, **Restore code and conversation**, **Summarize up to here**; **Summarize from here** left for a later lot | 0.14.0 | **built** 3 December 2026 (D-058, lesson 54), 796 tests (795 passing: the contract guard, D-055 (14)); human test `docs/human-tests/P2k-checkpoints.md` to be played | `SESSION-P2k-checkpoints.md` |
| P2e | `feat/p2e-desktop-bridge` | **The desktop bridge (D-042)**: a document the desktop application has analysed is read through its work (its index read-only with `node:sqlite`; its channel and the Markdown copy once the desktop project answers `docs/handoffs/DESKTOP.md`, which it had not at the end of P2d); a file from outside is pointed to the desktop; workbook questions go to the desktop's deterministic engine; the desktop always has priority | 0.15.0 | **built** 4 December 2026 (D-059, lesson 55), 828 tests; way A alone (the desktop project had not answered); `read_file` and `outline` read documents and workbooks by their bytes' SHA-256, read only, the desktop's priority in code; bench tasks 17 to 19 (`coder-large` 0 then 5 right of 6); human test passed 4 December 2026 (`docs/human-tests/P2e-desktop-bridge.md`; overlap with an Analyse not shown, lesson 56; way B still unanswered, lesson 57) | `SESSION-P2e-desktop-bridge.md` |
| P3 | `feat/p3-agents` | The server's agent catalogue (`GET /ide/v1/agents`) as roles in the panel (a sample `ide-agents.json`); and, on the owner's rule of 4 December 2026, the answers' language named after the desktop application's setting, else English (D-061) | 0.16.0 (D-051, D-052, D-056: after P2e) | built and human-tested 4 December 2026 (D-060, D-061; `docs/human-tests/P3-agents.md`, every part passed) | `SESSION-P3-agents.md` |
| P2f | `feat/p2f-mentions` | **File references in the composer, the `@` menu (owner's request of 4 December 2026, to match the reference)**: typing `@` opens a fuzzy menu of the project's files and folders (own index, `.gitignore` honoured, directory navigation for huge projects); `@path`, `@dir/` and `@path#5-10` in a message are read at send time and given to the model within a share of the window (whole, excerpt, or a pointer with the size), kept with the message, masked like old results, counted as read for Edit automatically; images, documents and secrets handled | 0.17.0 | built 4 December 2026 and human-tested 5 December 2026 (D-062, lessons 60 and 61; `docs/human-tests/P2f-mentions.md`, passed after two fixes; the bench tasks 20 to 22 written, then run in Lot P2g: 12 right of 12 on `coder-medium` and `coder-large`) | `SESSION-P2f-mentions.md` |
| P2g | `feat/p2g-editor-context` | **The editor's context in the composer**: the open file and the selection as pills with an X and two settings (`attachOpenFile`, `attachSelection`), Option+K / Alt+K, **Add to Chat** in the Explorer and Source Control menus, drag and drop of files (Shift, as the reference; built for every format without a probe, the owner's answer of 6 December 2026, and seen in the human test); the editor's `files.exclude` and `search.exclude` read (never changed) and applied, closing D-062 (c); aligns the P4a prompt at its end | 0.18.0 | built 6 December 2026 (D-063, lessons 62 and 63; bench task 23 and P2f's tasks 20 to 22 run on `coder-medium` and `coder-large`, `docs/handoffs/SERVER.md` section 15); human test passed 6 December 2026 after two fixes (D-063 (m) and (n), lesson 64; `docs/human-tests/P2g-editor-context.md`), merged into `develop` (`d217a00`) | `SESSION-P2g-editor-context.md` |
| P4a | `feat/p4a-reliability-and-models` | The menu from `data[].coding_range` (the tested range first, marked), the model a new profile starts with (D-045 (6)), a reasoning level picker from `data[].reasoning` (server D-133), the server's hard cases (no chat model, runtime down, busy, restarted mid-turn), Linux discovery (the server's layout is merged), the range checked through the panel; rewritten from the real state at the end of P3, aligned at the end of P2g | 0.19.0 | **built** 6 December 2026 (D-064, lesson 65), 1 093 tests: the range first in a group "Tested for coding", the start on the server's default in the range, an **Effort** row in the modes menu (Auto by default, after the bench: `coder-medium` at `low`, `medium`, `high` and `coder-mini` at `off`, `on`, `docs/handoffs/SERVER.md` section 16), the stopped engine named, a gateway gone mid-answer resent after a pause, Linux discovery (pure tests only); human test passed 7 December 2026 after two changes (the range's labels without the memory size, the owner's choice; the mode chip's word after a reload), 1 094 tests (D-064 (10), lesson 66; `docs/human-tests/P4a-reliability-and-models.md`), to be merged into `develop` | `SESSION-P4a-reliability-and-models.md` |
| A1 | `docs/a1-feature-audit` | **Feature audit against the reference, and the state of the desktop bridge (the owner, 7 December 2026, before the release)**: every feature of Claude Code's extension for VS Code read in its documentation (page and date for each line), every feature of ours from the code, the tests and the run records, one comparison table (same, partial, missing, deviation on purpose, not applicable, ours only), the desktop bridge's state and options, and candidate lots for the owner to place before or after the release; documents only, no code | 0.19.0 (unchanged) | planned 7 December 2026; runs **before P4b** | `SESSION-A1-feature-audit.md` |
| P4b | `feat/p4b-release` | Security review, the README as a user's guide, the package, the full human test, merge into `main` and tag | 1.0.0 (owner's choice) | planned | `SESSION-P4b-release.md` |

Every prompt after the next one is a plan, aligned at the end of the lot before it (COMMON-RULES section 9).

**Server D-120 and the owner's choices (extension D-035, 29 November 2026):** the `cabinet-*` catalogue is the desktop's and never appears in the panel (the panel hides the prefix from P4a, unless the server marks an alias fit for coding); the tested code models get names of the server's own, not `cabinet-` (for example `coder-medium`); the gateway never converts a tool call written as text, and the extension waits for the server's Qwen finding; the order stays, and **P4a starts only after server Lot 46's answers** (its `CODER-EXTENSION.md` section 7 and `CODER-PROMPT-P-code-models.md`, Mac package 0.1.15).

### After the release (ideas for the owner to choose from; not planned)

- ~~The active editor's file or selection added to a message in one click, and `@file` mentions in the composer.~~ Done before the release (P2f, P2g).
- From Lot P4a (D-064): a resend of `server_busy` after its `Retry-After`; the Effort row for a model without tools; a trial on a real Linux machine; the server's answer on its D-133 words (`SERVER.md` sections 14 and 16) and on `coder-medium` giving up the long task at `low`; from its human test, a retry note of its own for a lost connection, the "no model" sentence at once when the list is empty, and the mode chip cut in a narrow panel (D-064, the candidates).
- A tool that runs a command or the tests in the editor's terminal, each command approved by the user (a new safety design: a lot of its own).
- Tool calls written as plain text by some code models, if the server leaves them to the extension.
- Editor-only keys (server Lot 19, optional) and the pairing by a one-time code (server Lot 29) to hand the key to the extension.

### State and rolling plan (revised 23 November 2026, after the verdict of Lot P0b, D-031)

The extension left the editor's chat for a panel of its own (D-026). Lots X2a, X2b, X3 and X4 below are replaced by the panel's lots:

| Lot | Branch | Content | State | Server package needed |
| --- | --- | --- | --- | --- |
| P0a | `feat/p0a-panel` | The panel, a plain chat, a real stop, saved conversations (0.3.0) | done, tested | none |
| P0b | `feat/p0b-panel-agent` | The agent loop, four workspace tools, edits after Accept (0.4.0) | done, tested; verdict D-031 | none |
| **P1** | `feat/p1-panel-finish` | The editor-chat provider removed; tables, a copy icon on code blocks, the List target, the answer's language; the server's stop flag and model maximum (0.5.0). Prompt: `SESSION-P1-panel-finish.md` | built (474 at the start, 126 tests of the provider removed, 47 added: 395, D-034); human test `docs/human-tests/P1-panel-finish.md` | none; tests the stop flag on 0.1.14 if installed |
| P2 | `feat/p2-documents-images` | Images in a message (vision models) and documents through `POST /ide/v1/files/analyze`, with P0b's path rules (the goals of X2a and X2b, on the panel) | to plan at the end of P1 | none new (server Lot 17b, settings) |
| P3 | `feat/p3-agents` | The server's agent catalogue (`GET /ide/v1/agents`) chosen in the panel (the goal of X3) | to plan | none new (server Lot 16, a catalogue file) |
| P4 | `feat/p4-release` | Robustness, the tested range of code models (D-031 (5)), release, the full human test (the goal of X4) | to plan | Mac 0.1.14 and MSI 0.1.36 (server Lot 46) |

The server's needs are written in `docs/handoffs/SERVER.md` before the server plans a package (D-032): one package per platform (server Lot 46) is meant to carry everything up to P4.

### State and rolling plan (revised 19 November 2026)

| Lot | Branch | State on 19 November 2026 |
| --- | --- | --- |
| setup, X0, X1a | `docs/setup`, `feat/x0-spike`, `feat/x1a-foundations` | done, accepted, pushed |
| X1b | `feat/x1b-provider` | built (238 tests); its human test was played with X1c, see below |
| Icon | `feat/logo-icon` (from X1b) | done, tested on the Mac on 6 November 2026, pushed (`9d1abfc`, 240 tests) |
| X1c | `feat/x1c-server-catch-up` (from `feat/logo-icon`) | done (253 tests, version 0.2.1); the X1b human test was played on the Mac on 18 and 19 November 2026 (VS Code 1.147.0): discovery on `127.0.0.1:1975`, the chat, a key, HTTPS and the turned-off surface work; Agent mode did not start with the Mac's 32768-token models, no picture could be attached, the stop button does not cancel (run record of `docs/human-tests/X1b-chat.md`) |
| **X1d** (new) | `feat/x1d-agent-budget` (from `feat/x1c-server-catch-up`) | to do (decision D-022): measure what Agent mode needs on 1.147.0, then adjust the input budget or the token estimate, version 0.2.2, a real Agent turn on the Mac's server. About 3 h + 20 min of test. Prompt: `SESSION-X1d-agent-budget.md` |
| X2a, X2b, X3, X4 | as in the table below | planned; each prompt carries a status note and is **aligned at the end of the previous lot** (`COMMON-RULES.md` section 9). X2a holds an open question for the owner (the editor already has its own `view_image` tool) |

The server side of `/ide/v1` is complete (server Lots 15a to 18, installed on the Mac as package 0.1.11 and on Windows as MSI 0.1.28 or newer); only the optional Lot 19 (editor-only keys) is not built. What remains on the server is **settings the owner turns on** (`IDE_ENABLED`, `IDE_DOCUMENT_ANALYSIS`, `IDE_VISION_ALIAS`) and **a catalogue file** (`ide-agents.json`), listed per lot in `COMMON-RULES.md` section 7, with the warnings about the desktop application that shares the server. The tower `http://192.168.1.83:8090` named below no longer exists.

Every lot is tested first against the **stub gateway** shipped with the extension (`npm run stub`), so the extension and the server advance in parallel now that the contract is frozen. The server's lots are 15a (done), 15b, 16, 17a, 17b, 18 and 19; 18 (large machines) and 19 (optional keys limited to the editor) have no extension lot but X4's compatibility table mentions them.

## 5. Safeguards

- **Zero runtime dependency** (Node's built-in modules only), pinned dev dependencies, no install script, no telemetry, no network call outside the configured server (tests check it in the sources).
- **Settings in `machine` scope**: a booby-trapped project folder cannot redirect the key to another server.
- **The key** lives only in VS Code's secret store, never in a setting, a log or a message.
- **The log** carries only codes, durations and token counts: never text, tool arguments, file names or keys.
- **The two attachment tools cannot write anything** (a test forbids write functions in those modules) and refuse paths outside the workspace folder without explicit confirmation.
- **Agent files**: the file name comes only from a validated identifier, written only under `.github/agents/`, marked "managed by Assistant Cabinet Coder", previewed before writing, never over a hand-made file.
- **Made to be changed by an AI**: small single-purpose modules, pure functions, everything tested without VS Code, `docs/ARCHITECTURE.md` updated by every lot, decisions and lessons written down.
- **Security notes for the README** (from the server project): the server runs plain HTTP and, on the tower, no authentication; once the editor surface is on, anyone who reaches the port can use it, and source code crosses the network in clear. The README tells administrators to use HTTPS (the authority file through `Select CA File`) and, when the server has keys, a key, on any shared network.

## 6. What the owner provides

- At the start of X0: the **publisher name** (default `assistantcabinet`) and the **licence** of the extension (the agent proposes MIT or Apache-2.0 and does not invent one), and the go-ahead for the list of dev dependencies.
- Play the X0 probe (about 40 minutes) and say "go"; then one short human test at the end of each lot.
- Run the git commands the agent gives (the agent never commits).

## 7. Risks

- **VS Code moves fast** (the AI APIs change every month): the probe X0 fixes the minimum version, and X4's compatibility table ties extension version, `ide_api` and server version together.
- **Agent/Plan quality** is made by the model and its window (32 768 tokens or more); the extension cannot replace it. The small models on the tower will not do well at it.
- **No ghost-text completion**: out of scope while VS Code requires a Copilot plan for it.
- **macOS**: discovery has the macOS path but it is not claimed tested without a Mac (the owner expects one on 28 October 2026).
- **Remote windows (WSL/SSH)**: discovery reads the machine the extension runs on; the probe (h) records where it runs.
