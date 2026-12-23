# Lot P4c: the editor's Problems and Fix with

> **Written on 8 December 2026 by the planning session, from the real state of the code (`develop` at `07f4dd1`, extension 0.19.0), of the audit (`docs/AUDIT-FEATURES.md`, lines E8 and C14, sections 5, 6 and 9) and of the owner's choices (D-065 (4) and (7)). Ready to launch.** This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French (the question dialog too, lessons 44 and 47); every file stays English. Measure before building (lesson 17).
>
> **The first message to the owner holds, in this order:**
>
> 1. The task list (at most eight lines, an estimate each).
> 2. **The request for screenshot 9** of the audit's section 9.3: in the reference (Claude Code's extension), **Fix with Claude Code** on an error in the editor, and what it puts in the prompt box. Two pictures are enough: the quick-fix menu open on an error, then the prompt box right after the click. The owner sends them as they are, never renamed, without hurry. They do not hold the lot back: tasks 1 to 4 go on meanwhile; only task 5 (Fix with) waits for them.
> 3. **Every question to another project still unanswered (lesson 57)**, with what it blocks and a recommended next step: the list is in "State at the start" below. Both projects answered on 8 December 2026 (D-066): say what is still open (the desktop's version marker not built, the server's proposals waiting for a server lot, the step number we owe the server).
> 4. The open questions below (recommended option first), after the search of lessons 30, 33 and 65.

Branch: `feat/p4c-problems`, from `develop` once the planning session's documents are merged into it (check `git log --oneline -5 develop`: it must show the merges of `docs/p4-prompts` and `docs/p4-answers`; if one is missing, stop and tell the owner). Base of every `git diff --stat`: `develop`. Version **0.20.0** (from 0.19.0; the named exceptions are the version in `test/manifest.test.ts` and the package name in the README). **Baseline: 1 094 tests, 1 094 passing** (the count at the end of P4a; A1 and the planning session changed documents only). P4a saw twice a full run with one file-level failure that did not come back: if the baseline run shows it, run the suite twice more and find it before the first edit. Estimate: **6 hours** of agent work, then the owner's test (about **30 minutes**).

## Goal and why

Today the agent edits blind: it does not know that its edit broke the build until the user says so. The reference gives its agent the editor's diagnostics (audit line E8) and a quick fix **Fix with Claude Code** on an error (line C14). Both are read only, use a stable VS Code API and need nothing from the server. The product vision's question (does it make the agent better on a big code base, with local models?) is answered by the measure of task 1, before anything is built.

The lot also carries the small upkeep of the desktop bridge that the audit found (its section 6.1 and 6.6).

## Read first

`docs/VIBE-CODING-PRACTICES.md`, `docs/PRODUCT-VISION.md`, `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`, `docs/DECISIONS.md` (D-043, D-054, D-055, D-057, D-059, D-060, D-062, D-063, D-064, D-065 and D-066 at least), `docs/LESSONS.md` (all, up to 67; above all 17, 30, 33, 34, 36, 38, 40, 43, 44, 47, 56, 57, 62, 64, 65, 66, 67), `docs/ARCHITECTURE.md`, `docs/HUMAN-TESTS-PROTOCOL.md`, `docs/AUDIT-FEATURES.md` (sections 1, 3.1, 5, 6 and 9), `docs/handoffs/DESKTOP.md` (sections 7 to 10), `docs/handoffs/SERVER.md` (sections 16 to 18), and read-only the desktop's `docs/handoffs/CODER-EXTENSION.md` and section 9 of the server's `docs/handoffs/CODER-EXTENSION.md` (`git -C <their folder> show develop:docs/handoffs/CODER-EXTENSION.md`), the run records of `docs/human-tests/P2c-navigation.md`, `P2e-desktop-bridge.md` and `P2g-editor-context.md`. For the reference: its documentation pages `vs-code` (the built-in IDE MCP server, the extension settings: `showFixActions`) and the changelog entries 2.1.285, 2.1.319 and 2.1.331, read again and dated (pages under `https://code.claude.com/docs/en/`; no search names this project, its owner or its code).

## State at the start (checked on 8 December 2026; read it again, lessons 40 and 43)

- **The extension**: 0.19.0, `develop` at `07f4dd1`, 1 094 tests. `grep -rn getDiagnostics src` is empty: nothing reads the editor's problems.
- **Where an edit's result is written**: the `switch (decision)` at the end of the edit runner in `src/tools.ts` ("The user accepted the edit: it was applied to ..." for `applied`, "The edit was applied to ..." for `applied_at_once`). The edit itself is applied by the adapter (`src/extension.ts`, `vscode.workspace.applyEdit`), called from `src/session.ts` (`decideEdit`, `applyAtOnce`).
- **The editor's language side today**: the interface `LanguageService` in `src/navigation.ts` (`documentSymbols`, `workspaceSymbols`, `references`), built by `editorLanguage()` in `src/extension.ts`, given as `SessionWorkspace.language` then `ToolDeps.language`. The bench and the tests run without it.
- **The tools**: `tools.TOOL_NAMES` (seven, plus `view_image`), their names in `log.LOG_TOOL_NAMES`, their role words in `roles.ROLE_TOOL_WORDS` (`read`, `search`, `edit`, `image`), Plan's read-only rule (`ToolDeps.planMode`).
- **Putting a text in the composer** exists since P2g: `ChatSession.insertIntoComposer(texts)` and the host message `insert` (Alt+K, Add to Chat); `mentions.referenceText` writes `@path#5-10`.
- **The pinned editor API** (`@types/vscode` 1.140.0, read in `node_modules/@types/vscode/index.d.ts`): `languages.getDiagnostics(resource)` and `getDiagnostics()`, `languages.onDidChangeDiagnostics`, `languages.registerCodeActionsProvider`. All stable.
- **The manifest's guards**: `test/panel-guards.test.ts` pins `activationEvents` to `["onStartupFinished"]` and the absence of `languageModelTools` and `chatAgents`. A code action provider is registered in code and needs neither. `test/guards.test.ts` wants every command and every setting of `package.json` in the README.
- **The bridge's two findings** (audit section 6.1):
  - `src/tools.ts`, function `pageMarker`: the branch `page.origin === "other_ocr_layer"` never fires (in the desktop that word is a value of the column `reader`, not of `origin`); the same word sits in the comment of `DesktopPage.origin` in `src/desktop.ts`. `grep -rn other_ocr_layer test` is empty.
  - The desktop's new origin `engine_error` falls in the generic branch and shows as `[Page N, engine error]`.
- **The desktop project** moved since the audit: its local `develop` is at `56d93acf` (8 December 2026, 09:35); the audit compared `67ff40c2`. Read its layout again (task 6).
- **The Mac's server**: 0.1.17 on 7 December 2026, 26 models at the engine, 20 on `/ide/v1/models`, default `cabinet-small`, engine process 30637; the range's `coder-medium` (16 GB) and `coder-large` (32 GB) at 32 768 tokens. The server is shared with the desktop application (COMMON-RULES section 7): every server step is the owner's, announced with what it changes and how to undo it; before a bench sitting, the warning about the desktop application and the server's state read before, between and after.
- **The other projects answered on 8 December 2026, after this file was first written (D-066); name in the first message what is still open (lesson 57):**
  1. **The desktop answered `docs/handoffs/DESKTOP.md` section 9** (its `docs/handoffs/CODER-EXTENSION.md`, `develop` at `9d96215c`): the read contract, version 1, is its section 2; our answer is our section 10. **Still open:** its version marker (a one-row table `read_contract`) is ordered, not built: do not read it until the desktop's file says it is built; way C waits for the desktop's lot A2. Way B stays "wanted, not asked" (D-065 (3)).
  2. **The server answered `docs/handoffs/SERVER.md` sections 14, 16 and 17** (its `CODER-EXTENSION.md` section 9, `develop` at `2eeb625`); our answer is our section 18. **Still open:** its proposals wait for a server lot the owner opens (the editor's own wait, the per-caller rule, the counts of the line, the measure of two engine slots, the measure of `coder-medium` at `low`); and **we owe the server the step number** of the answers whose text starts with reasoning (section 18.2): task 1's bench sitting records it.

  Check first, read only, whether either file moved since: `git -C /Users/ydekpo/Documents/CURSOR/AssistantCabinetDesktop log --oneline -5 develop -- docs/handoffs/CODER-EXTENSION.md` and `git -C /Users/ydekpo/Documents/CURSOR/AssistantCabinetServer log --oneline -5 develop -- docs/handoffs/CODER-EXTENSION.md`. No fetch, no checkout.

## Tasks (to confirm with the owner)

1. **Measure first (lesson 17), about 1 hour.** The bench has no editor, so the diagnostics are played:
   - a new bench task 24 (`test/bench/problems-task.ts`) and the option `--problems`: a small project the bench writes for each run, where the edit the question asks for leaves an error that a type checker would report (for example a call left with the old number of arguments in a second file); a played diagnostics source reports it when the files hold the faulty text and stops reporting it once fixed;
   - compare, on `coder-medium` and `coder-large`, two runs each after one warm-up: without the problems (today), with the problems added to the edit's result, and with the tool alone;
   - count how often the model ends with no error left, the steps and the time, and read every answer (lesson 48);
   - write the numbers in the decision before choosing the form. Options are written after the numbers, never before;
   - **owed to the server** (`docs/handoffs/SERVER.md` section 18.2, D-066): at this sitting, for every answer of `coder-medium` whose text starts with the model's reasoning, record the task, the step, the level and the count of earlier steps (metadata only, never the text) and write them in a new section 19 of `docs/handoffs/SERVER.md`. If the time allows, one run of task 13 at `low` with a sentence asking the model to go on step by step (the server's lever, its section 9.7): the numbers only, no change of the prompt in this lot.
2. **The module `problems`** (new, pure, with tests):
   - a `Problem` is a path relative to its workspace folder, a line, a column, a severity (`error`, `warning`, `information`, `hint`), a source, a code and a message;
   - sorted errors first, then by file and line; bounded by a count and by a share of the window (the newest tool result's share is the rule to follow, D-057); a line that says how many were left out;
   - the text the model reads is neutral (a neutrality guard beside it) and says where it comes from ("reported by the editor");
   - a `ProblemSource` interface (the problems of one file, of every file, and a wait for the editor's next report on a file, bounded), given by the adapter as `SessionWorkspace.problems` and `ToolDeps.problems`; absent in the bench and the tests unless played.
3. **The problems of an applied edit, in its result.** After `applied` and `applied_at_once`, the problems of the file the edit touched are added to the result text (errors first, bounded). The editor reports after a delay: measure it on a real TypeScript file before fixing the wait (lesson 38; a named constant, a few seconds at most, cut short by Stop). Whether warnings go too is decided by task 1. A file with no problem: open question 2. Undo and the rewind are unchanged.
4. **A read-only tool for the problems** of a file, a folder or the whole project, with a severity filter, bounded like any result, allowed in Plan, offered only when the host gives a source (as `view_image` is offered only to a model that sees). Its name: open question 1. It goes into `TOOL_NAMES`, `LOG_TOOL_NAMES`, the role words (under `read`), the system prompt and the stub; measure what its definition adds to a request on a 32 768-token window and say it in the decision.
5. **Fix with Cabinet Coder** (after screenshot 9):
   - a code action provider (`registerCodeActionsProvider`, kind quick fix) on errors and warnings of files on disk;
   - its command (`assistantCabinetCoder.fixWith`, hidden from the palette like `addToChat`) shows the panel and puts in the composer what the reference puts, as the screenshot shows it (stay close to the reference; every deviation named, lesson of D-062): by default the reference `@path#line` and the problem's message, bounded; **it does not send**;
   - the setting to turn it off: open question 3;
   - the problem's message is content: never logged; the log gets a call `fix_with` with counts only;
   - a workspace that is not trusted: the composer is filled, the tools stay off as today.
6. **The desktop bridge's upkeep** (audit section 6.1 and 6.6, and the desktop's read contract of 8 December 2026: read its `docs/handoffs/CODER-EXTENSION.md` first, read only):
   - `engine_error` and `too_long` named in plain words in the page marker (a sentence a model understands: the desktop application could not read this page; neutral, with its guard); any other origin still shown from its text with the word as a note, never refused (the contract's section 2.2);
   - an index that has no `doc_text` table at all means "not analysed by a recent enough application" (the contract's section 2.1): check which sentence it gets today and make it `desktop_not_analysed`, with a test;
   - the reader prepared for the desktop's marker, **only if the desktop's file says the table `read_contract` is built**: no table, as today; `version` 1, read as usual whatever the `revision`; a higher `version`, `desktop_layout`. The `PRAGMA table_info` check stays in front. If the table is not built yet, nothing is written for it;
   - the dead `other_ocr_layer` branch removed, with the word in the comment of `src/desktop.ts` (a named exception to the untouchable list: that comment only);
   - **a drift test of the desktop's index layout** (`test/desktop-drift.test.ts`): when the desktop repository is next to this one, it reads the desktop's contract file and its table definitions and checks that every column of `desktop.REQUIRED_COLUMNS` is still in its table, the text version is still 1, the settings fields `workFolder`, `dataFolder` and `locale` and the identifier `com.assistantcabinetai.desktop` are still there; it is skipped otherwise, as the contract guard is. Which copy it reads: open question 4. A red result names the table and the column; it is a finding to bring to the owner, never a test to edit (lesson 7);
   - the `locale` fallback (the desktop falls back to the system's language, the extension to English) is **not** changed: the owner's rule D-061 stands; write one line in `docs/handoffs/DESKTOP.md`.
7. **The level word's shape** (the server's request, its section 9.1 point 5; D-066 (8)): `models.LEVEL_PATTERN` accepts 1 to 16 lower-case letters; the server's shape is `^[a-z][a-z0-9_-]{0,31}$`. Take the server's shape, in the panel and in the log's rule for `effort=` (a word outside the log's closed list is still logged `other`). Search the tests for the old bound first (lessons 33 and 65: a test that feeds a word with a digit or a hyphen as an example of a refused level is named to the owner with the open questions).
8. **The human test** (`docs/human-tests/P4c-problems.md`, about 30 minutes, one part per message): see below.
9. **Documents**: README (the new command and setting: the drift guard), `docs/ARCHITECTURE.md`, the decision (next free number, D-067) and the lessons, the identifier tables of `AGENTS.md` and `docs/SESSION/COMMON-RULES.md`, `docs/handoffs/DESKTOP.md` (a short section 11: what the upkeep changed), `docs/handoffs/SERVER.md` (section 19: the metadata owed, and whatever the bench found for the server), `docs/SESSION/PLAN-EXTENSION.md`, then **align `docs/SESSION/SESSION-P4d-composer.md`** from the real state (COMMON-RULES section 9).

## Open questions (ask at the start, recommended option first)

1. **The tool's name.** Recommended: `list_problems` (the panel's names are a verb and a noun: `read_file`, `list_files`, `find_files`). Alternative: `get_diagnostics`, the reference's word.
2. **An edit whose file has no problem.** Recommended: the result stays as today (no line: the editor may have no checker for that language, and "no problem" would be a claim nobody verified). Alternative: one line "the editor reports no problem in this file".
3. **A setting to turn Fix with off.** Recommended: `assistantCabinetCoder.showFixActions`, `true` by default, machine scope (the reference has `showFixActions`). Alternative: no setting.
4. **The copy of the desktop's layout the drift test reads.** Recommended: the files of the desktop repository as they are on disk, like the contract guard (a test starts no process). Alternative: the desktop's `develop` through `git show` from the test (needs a process in a test: the owner's go-ahead).

## Existing tests this lot will meet (lessons 30, 33 and 65: search again in the first hour, ask for every exception at once)

- The version: `test/manifest.test.ts` (named exception), and the README's package name.
- The tool list: search the tests for `TOOL_NAMES`, `LOG_TOOL_NAMES`, `ROLE_TOOL_WORDS`, the tool names as literals (`"find_symbol"`, `"view_image"`), every `length` compared with the number of tools, and the stub's and the bench's lists of names (`test/agent-guards.test.ts`, `test/tools.test.ts`, `test/roles.test.ts`, `test/navigation-tools.test.ts`, `test/log.test.ts`, `test/stub-scenarios.test.ts`).
- The edit's result text: search the tests for `it was applied to` and `The edit was applied`.
- The page marker: search the tests for `engine error`, `recognised from a scan` and `[Page`.
- The system prompt: every test that pins its text or its length.
- The manifest: `test/panel-guards.test.ts` (activation events, contributions), `test/guards.test.ts` (commands and settings in the README, `getConfiguration` names).

## Files this lot may change or create

`src/problems.ts` (new), `src/tools.ts`, `src/session.ts`, `src/extension.ts`, `src/panel.ts`, `src/roles.ts`, `src/log.ts`, `src/messages.ts`, `src/models.ts` (task 7 only), `src/protocol.ts` (by addition), `src/desktop.ts` (task 6 only: the one comment, the missing table's answer and, if the desktop built it, the marker's read), `media/panel.js` and `media/panel.css` (only if a problem list needs a mark in the thread), `package.json`, the stub (additions only), new tests and `test/bench/` (`problems-task.ts`, `context-bench.ts` by addition), `README.md`, `AGENTS.md` and `docs/SESSION/COMMON-RULES.md` (their identifier tables only), `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/handoffs/DESKTOP.md`, `docs/handoffs/SERVER.md`, `docs/AUDIT-FEATURES.md` (lines E8 and C14 and section 9: what screenshot 9 showed), `docs/SESSION/PLAN-EXTENSION.md`, `docs/SESSION/SESSION-P4d-composer.md`, `docs/human-tests/P4c-problems.md`.

**Untouchable:** `src/transport.ts`, `src/sse.ts`, `src/discovery.ts`, `src/keys.ts`, `src/chat.ts`, `src/store.ts`, `src/platform.ts`, `src/editorcontext.ts`, `src/fileindex.ts`, `src/mentions.ts`, `src/desktop.ts` beyond task 6, `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SPIKE-FINDINGS.md`, the earlier run records, `test/guards.test.ts`, `test/support/pki.ts`, and everything in `../AssistantCabinetServer` and `../AssistantCabinetDesktop`.

## Rules that bind this lot in particular

- **Read only.** The problems are read; nothing of the editor is changed, no setting that is not the extension's is read or written, no process is started.
- **Privacy.** A problem's message, its file name and its code are content: they go to the model and to the composer, never to the log, the output channel or an error. The log carries counts (`problems=`, `errors=`) and the call `fix_with`.
- **The window.** Problems are bounded like any result and masked with the old results (D-057); a project with thousands of problems never fills a request.
- **Nothing of the display is sent to the model**, and the conversation is never cut at the bottom (D-048).
- **Use the catalogue's names** in every measure and report (`coder-medium`, `coder-large`).

## Human test (about 30 minutes)

Walk every step against the built panel first (lesson 66); no step needs an action faster than about 20 seconds; no tooltip is tested (lesson 34); one part per message, every command and every text to paste written in full in the message that asks for it (lesson 36).

- **Against the stub** (a scenario `agent-problems`, added): an edit applied in **Edit automatically** to a TypeScript file of a throw-away project leaves a type error; the result shown to the scripted model holds the problem; the scripted model fixes it. The agent reads the stub's console and the log; the owner sends one screenshot of the thread.
- **On the Mac, `coder-medium` then `coder-large`** (the warning about the desktop application before each model is loaded): the same request on the real models, once each; then the question "which problems does the editor report in this project?".
- **Fix with**: a click on the light bulb of an error, **Fix with Cabinet Coder**; the composer holds the reference and the message; nothing was sent. One screenshot. Then the setting off, a reload, and the entry is gone.
- **The bridge**: nothing for the owner; the drift test's result and the page marker are the agent's to check.

## Done means

Every task built and tested; the measure's numbers written in the decision; the full suite, `npm run lint` and `npm run format` clean once at the end; the untouchable paths unchanged (`git diff --stat develop -- <them>` empty, pasted); the human test played and its run record written; decisions and lessons written; the audit's lines E8 and C14 updated; `docs/SESSION/SESSION-P4d-composer.md` aligned and named to the owner as the file to launch next; the git commands given in full (never run, no attribution).

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
