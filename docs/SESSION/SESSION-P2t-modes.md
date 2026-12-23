# Lot P2t: the agent's modes (Manual, Edit automatically, Plan, Auto)

> **Status: a plan, written on 1 December 2026 by the planning chat from the owner's words and screenshot (D-052); aligned at the end of Lot P2r** (COMMON-RULES section 9). This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French; every file stays English. Open with the task list, ask the open questions at once (with the search for pinned values of lessons 30 and 33 done first), measure before building (lesson 17).
>
> **Read first:** `docs/PRODUCT-VISION.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`, `docs/DECISIONS.md` (D-026, D-031, D-048, **D-051, D-052**, and P2r's decisions), `docs/LESSONS.md` (all; lessons 30, 33, 35 to 37, 38 and 42 above all), `docs/ARCHITECTURE.md` (the agent loop, the tools, the edit after Accept), the run record of `docs/human-tests/P2r-reasoning.md`.

Branch: `feat/p2t-modes`, from `develop` once `feat/p2r-reasoning` is merged into it (check `git log --oneline -3 develop`; if the merge is missing, stop and tell the owner). Base of every `git diff --stat`: `develop`. Version **0.11.0** (from 0.10.0). Baseline: P2r's final test count (read its run record). Estimate: 5 to 6 hours of agent work, then the owner's test (about 25 minutes).

## Goal (the owner's words, 1 December 2026, D-052)

The user chooses, **in the composer, for each message**, how much the agent may do without asking, with **the same options in the same place** as the reference the owner uses (Claude Code's extension for VS Code), so that a developer used to such extensions feels at home:

| Mode (label in the menu) | What the agent does |
| --- | --- |
| **Manual** (default) | Asks for the user's approval before each edit (today's behaviour, D-026). |
| **Edit automatically** | Applies its edits in the project without asking; each applied edit can be undone. |
| **Plan** | Explores the code (reads and searches only, no edit) and presents a plan before editing. |
| **Auto** | Its actions are approved when they pass a safety check, and it pauses for anything risky. |

This completes D-051 (3): with P2r the agent no longer waits for **Continue**; with this lot the user can also let it edit without waiting for **Accept**, which is what lets them do something else while it works. The reference's other entries of the same menu (**Effort**, a reasoning level, comes with the server's lot 46d; **Ultracode** has no equivalent) are not built here, but the menu is made so that **Effort** fits in it later.

## What the owner's screenshot shows (1 December 2026; the reference, ideas only, never its code, text or images)

- A small chip at the right of the composer, beside the send button, shows the current mode with its icon (for example a lightning bolt and **Auto**); a click opens a menu titled **Modes**.
- Each entry: an icon, the name, one line that says what the agent will do, a check mark on the current one. A hint in the menu's header: **Shift+Tab** switches modes from the input.
- Under the modes, separated by a line, other settings of the request (**Effort** as a five-step slider, **Ultracode** as a switch).

## Facts this lot starts from (to check against the code: P2r changed it)

- **What P2r built (D-053, version 0.10.0, aligned at its end):** the agent loop goes on by itself up to `agent.MAX_STEPS` **100** (the ceiling; Continue only there), ends by itself after `agent.CIRCLE_STEPS` 3 steps whose calls were all refused (note `circles`, no Continue), keeps within the window with the summary of an answer's own first steps (`AssistantTurn.stepsSummary`, `session.keepWithinWindow`), and handles an engine failure by its kind (`codes.FAILURE_REASONS`, `session.sendWithResends`: pauses `session.PAUSES` 10 s then 30 s with the phase `pause`, two new tries `MAX_RETRIES`). The model's reasoning is kept per step (`ToolRound.reasoning`) and given back on the open answer when `features.reasoning_round_trip` is true; the phase `thinking`. Time spent waiting for the user's decision on an edit counts against no limit (the ceiling counts steps): keep it so when edits apply by themselves. The baseline is **624 tests** (P2r's final count; check its run record, the human test may have added a fix). The stub has the mode `reasoning-server` and the scenarios `agent-reason`, `fail`, `fail-stream`, `engine-overflow`.
- **The owner's rules met in P2r:** every dialog with the owner is French, the question dialog included (lesson 44); measures, benches and human tests use the server catalogue's code models (`coder-medium`, `coder-large`, ...), not the library names (D-053 (10)). The Mac carries package 0.1.15.

- **An edit today:** the tool `propose_edit` (`src/tools.ts`) asks `deps.proposeEdit`, which the session turns into a change waiting for the user (`waitForDecision`, phase `approval`, webview messages `acceptEdit` and `rejectEdit`); `src/extension.ts` applies it with `WorkspaceEdit` only after the click (`applyProposal`), and refuses it when the file changed or has unsaved changes (`file_changed`, `unsaved_changes`). The model reads `The user accepted the edit: ...` or the refusal; the system prompt says that each edit is shown to the user, who accepts or rejects it (`src/tools.ts`, about line 75): a sentence that depends on the mode now, under the neutrality guard.
- **The tools are on only in a trusted folder** (`ToolsAvailability`: `on`, `untrusted`, `no_folder`); the path rules of `src/workspace.ts` already refuse a path outside the workspace folders.
- **No tool runs a command yet** (a terminal tool is an idea for after the release): today the agent's actions are reads and edits, so **Auto** and **Edit automatically** differ only by the safety check (open question 1).

## Tasks (to confirm with the owner)

1. **Before any edit:** the baseline run; the search for pinned values (lessons 30 and 33): `propose_edit`, `acceptEdit`, `rejectEdit`, `approval`, `accepted`, the system prompt's sentences, `toolDefinitionsFor`, the composer's controls in `src/page.ts` and `media/panel.js`, `format`, `version`; then ask the owner for every exception at once (the version in `test/manifest.test.ts` at least; the tests that pin the system prompt or the tool list).
2. **The mode picker in the composer:** a chip beside the send button (icon and name), a menu **Modes** with the four entries (icon, name, one line from `src/messages.ts`, check mark), **Shift+Tab** in the input to go to the next mode (said in the menu's header), keyboard and screen-reader usable. The menu opens over the conversation without taking room from it (D-048, `test/webview-scroll.test.ts`). With the tools off (untrusted folder, no folder) the chip says why and offers no mode.
3. **The mode is chosen per message** and kept for the conversation until changed: the mode a message was sent with is saved on it (an optional field read strictly; the saved format stays 2, 3 with images) and shown discreetly with it; a new conversation starts in **Manual**, or in the mode of the setting (open question 3).
4. **Manual:** unchanged.
5. **Edit automatically:** an edit in the project is applied at once with the same checks as today (exact text, file unchanged, no unsaved changes); the model reads that it was applied; the answer shows it with **Undo**. A **risky edit** (task 7) still waits for the user's Accept.
6. **Undo:** each applied edit of an answer has **Undo**, which puts back the text it replaced when the file has not changed since (otherwise it says so and changes nothing); **Undo all** undoes an answer's edits in reverse order. The text before each edit is kept in memory for the session (bounded; open question 4), never written to a log; the note says that after a reload the editor's own undo and git remain. Check on the real editor (lesson 38) whether an edit applied by `WorkspaceEdit` to an open file can also be undone with the editor's own Undo, and say so in the README.
7. **The safety check** (Edit automatically and Auto): an edit pauses for the user's Accept when it is risky: a file that looks secret (`.env*`, keys and certificates, credentials), the repository's internals (`.git/`), the editor's settings (`.vscode/`), the project's memory file (`AGENTS.md`, `CLAUDE.md`: the agent's own instructions), an edit that empties a file or removes more than a bounded number of lines, a file the agent has not read in this answer. The list is a pure, tested function; its words are in `src/messages.ts`; the note beside a paused edit says why.
8. **Plan:** the tool list leaves out `propose_edit` and the system prompt asks for a plan (read and search, then present the steps); the answer ends with the plan and the choices **Start in Manual**, **Start in Edit automatically**, **Start in Auto** (and **Keep planning**), which switch the mode and send a short user message to carry out the plan (a new task, so a user message is right here; it is visible as such). Here waiting for the user is the point of the mode.
9. **Auto:** the edits as in Edit automatically, behind the safety check of task 7; every later action that can change something (a future terminal tool) goes through the same check. Its line in the menu stays honest about what it covers today.
10. **Model-facing texts:** the sentences that depend on the mode (edits shown to the user, applied at once, or not available in Plan) under the neutrality guard; a change of mode changes the system prompt and the tool list, so the engine's prefix cache starts again: measure the cost on `gpt-oss:20b` (lesson 17) and keep each mode's text as short as today's.
11. **Measure** (Mac 0.1.15, the owner's go; lessons 40 and 43): the bench gains one task that needs two or three edits, run in Edit automatically and in Plan on `gpt-oss:20b` (and `qwen3.6:27b-coding` as a check): edits applied right, risky ones paused, the plan's quality, prompt tokens per mode.
12. Tests (the privacy guards: no file text before or after an edit in a log), version 0.11.0, `README.md` (the modes, Undo, the safety check), `AGENTS.md` and `docs/SESSION/COMMON-RULES.md` identifier tables, `docs/ARCHITECTURE.md`, decisions, lessons, `docs/human-tests/P2t-modes.md`, then align `SESSION-P2s-living-answer.md` (the thread shows applied edits with Undo and paused ones with their reason; COMMON-RULES section 9).

## Open questions (ask at the start, recommended option first)

1. **Auto while there is no terminal tool.** Recommended: offer the four modes now, as the reference does; **Edit automatically** applies every edit that passes today's checks, **Auto** adds the safety check of task 7, and its line says that its actions today are reads and edits. Alternative: the safety check in both modes, and Auto shown only once a terminal tool exists.
2. **A risky edit in Edit automatically.** Recommended: it pauses for Accept as in Auto (the safety check protects both). Alternative: Edit automatically applies everything and only Auto checks.
3. **The mode a new conversation starts in.** Recommended: a setting `assistantCabinetCoder.initialMode` (`manual` by default, `"scope": "machine"` like the others, so that a project's own settings file can never switch an editor to Auto). Alternative: always Manual, no setting.
4. **How long Undo lasts.** Recommended: for the session only, in memory, bounded (the oldest dropped first), with the editor's own undo and git after a reload. Alternative: saved with the conversation (the file texts before each edit then live in the extension's storage, D-027).

## Done means

- The four modes behave as described, chosen in the composer per message, **Shift+Tab** included; a risky edit always pauses with its reason; Undo and Undo all work and refuse a file changed since.
- No log line, error or message holds a file's text (guard test); the conversation's end is never hidden (D-048).
- The human test passed on the owner's VS Code (a real task in each mode, screenshots of the menu and of an answer in Edit automatically) and its run record is written.

## Files this lot may change or create

The panel's modules in `src/` (`tools`, `session`, `protocol`, `messages`, `conversation`, `history`, `workspace`, `page`, `extension` for the edit and its undo, a new pure module for the safety check if it is clearer), `media/panel.js`, `media/panel.css`, `images/` (the modes' icons, our own), `package.json` (the setting if chosen), the stub (additions only), new tests and `test/bench/`, `README.md`, `AGENTS.md` and `docs/SESSION/COMMON-RULES.md` (their identifier tables only), `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/human-tests/P2t-modes.md`, `docs/SESSION/PLAN-EXTENSION.md`, the next prompts. **Untouchable:** `src/transport.ts`, `src/sse.ts`, `src/chat.ts`, `src/client.ts`, `src/discovery.ts`, `src/platform.ts`, `src/keys.ts`, `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SPIKE-FINDINGS.md`, the earlier run records, `test/guards.test.ts`, `test/support/pki.ts`.

## Server

Nothing new. The measures and the human test load `gpt-oss:20b` (and `qwen3.6:27b-coding` for the check) on the shared Mac server: warn the owner first (COMMON-RULES section 7). The human test edits files of a **throw-away copy** of a project, never the owner's real projects.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
