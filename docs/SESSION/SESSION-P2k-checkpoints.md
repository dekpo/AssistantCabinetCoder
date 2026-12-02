# Lot P2k: checkpoints and going back on a message, as in the reference

> **Status: written on 2 December 2026, at the end of Lot P2s, from the owner's words after the human test and the reference's documentation read the same day (D-056).** Comes after Lot P2w (the window never blocks the work, 0.13.0). This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French; every file stays English. Open with the task list, ask the open questions at once (after the search for pinned values of lessons 30 and 33), measure before building (lesson 17).
>
> **Read first:** `docs/PRODUCT-VISION.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`, `docs/DECISIONS.md` (D-026, D-027, D-046, D-054, **D-056, D-057**), `docs/LESSONS.md` (all; lessons 8, 17, 18, 30, 33, 36, 37, 50, 52 and 53 above all), `docs/ARCHITECTURE.md` ("The agent's modes", "Data flow of the saved conversations", "Memory, summary and Continue"), the run records of `docs/human-tests/P2t-modes.md` (Undo) and `docs/human-tests/P2s-living-answer.md` (Part 4: the Undo icons and **Undo all** are gone after a reload).

Branch: `feat/p2k-checkpoints`, from `develop` once `feat/p2w-window` is merged into it (check `git log --oneline -3 develop`; if the merge is missing, stop and tell the owner). Base of every `git diff --stat`: `develop`. Version **0.14.0** (from 0.13.0; `test/manifest.test.ts` and the README's status line carry the version: ask for the named exception at the start). Baseline: **759 tests** at the end of P2w's build (758 passing: the contract guard fails until the owner has copied the server's `docs/IDE-CONTRACT.md` over, D-055 (14); ask whether it is done), plus whatever P2w's human test and bench added (read the run record of `docs/human-tests/P2w-window.md` and D-057 (12)). Estimate: 7 hours of agent work, then the owner's test (about 25 minutes), on the throw-away project.

## Goal

The user can **go back on any prompt of the session** with the same services as the reference's extension (the owner's words, 2 December 2026: "we must provide the same services"): get the code back as it was before that prompt, branch the conversation from it, or both, and this **survives a reload** of the window (today's Undo lives in memory only).

## What the reference does (read on 2 December 2026 in its documentation: code.claude.com/docs/en/checkpointing and /vs-code; re-read it at the start, the pages move)

- **A checkpoint** is a restore point for the files the agent's own editing tools change: "every prompt you send that starts a turn creates a new checkpoint"; the snapshots of the **100 most recent** checkpoints are kept; they are saved with the conversation, so a resumed session can still go back; their files are deleted about **30 days** after the session last saved one (`cleanupPeriodDays`).
- **The extension** (VS Code): hover a message, the rewind button appears, three actions: **Fork session from here** (a new conversation branch from that message, code kept), **Rewind code to here** (files back to that point, the whole conversation kept), **Fork session and rewind code**. The owner's screenshot of their version shows the labels **Fork conversation from here**, **Rewind code to here**, **Fork conversation and rewind code**: **use the owner's wording**.
- **The terminal's menu** (`/rewind`) adds: **Restore code and conversation**, **Restore conversation** (the message goes back into the input), **Restore code**, **Summarize from here** (compress that message and everything after it, files untouched), **Summarize up to here** (compress what comes before, keep the rest), **Never mind**; the code actions appear only when the checkpoint has file changes to revert.
- **Not tracked there:** files changed by shell commands, edits made outside the agent's tools (a restore can even overwrite them), links; "for permanent history use version control".

## Where we stand (to check against the code)

- Every change the agent makes goes through `propose_edit` (the only writer); there is no shell tool: **everything the agent changed is trackable** (better than the reference).
- `src/modes.ts` `appliedEdit` and `planUndo` (a digest, never the file's text; a file changed since is left alone; a created file is deleted), `session.undoable` keyed by `undoKey(conversation, turn, step, call)`, **in memory only**, bounded by `MAX_UNDO_EDITS` 200 and `MAX_UNDO_CHARS`; the webview messages `undoEdit` and `undoAll`; the adapter's `revertEdit` in `src/extension.ts` (a `WorkspaceEdit`).
- `src/store.ts` is the only writer of what is saved (`<storageUri>/conversations/<id>.json` and `index.json`; no folder open: `<globalStorageUri>/no-folder/conversations/`); `src/history.ts` reads strictly; format 2.
- `src/conversation.ts` (turns, `beginTurn`), `src/summary.ts` (the summary of earlier messages and of the open answer's steps), the draft (`ViewState.draft`), the history list.
- **What Lot P2w changed that this lot meets (D-057, `docs/ARCHITECTURE.md` "The window never blocks the work"):** a request may leave out the texts of earlier edits (`tools.maskedArguments`, a marker with the size; the saved steps keep every argument), the reasoning of earlier steps and old results; a call out of proportion is refused (`call_too_large`) and never sent whole. An answer's `stepsSummary` may be a **hand-over to a fresh window** (its text led by `summary.HANDOVER_LEAD`, `isHandOver`), and the last rung may set the answer's `summary` to the newest part of the earlier messages' transcript: **Summarize from here / up to here** and a fork must keep or rebuild them consistently. A rewind note must not rely on the model seeing an edit's text (it may be masked): say what is true now, with the path. `propose_edit`'s description gained one sentence in every mode (`SYSTEM_PROMPT` itself is unchanged). The log gained `rung=`, `args_masked=`, `fresh=` and the reason `call_too_large`; `test/window.test.ts` holds the reproduction and the closed list of a request's parts, and the stub the scenario `agent-big-edit`.
- **Privacy (D-056 (3), the owner agreed):** the previous content of the files the agent edited may be kept locally, in the extension's private storage, written by `src/store.ts` alone, never sent anywhere, never in the log, an error message or the output channel, bounded, removed with the conversation.

## Tasks (to confirm with the owner)

1. **Before any edit:** the baseline run; the search for pinned values (lessons 30 and 33): `undoable`, `MAX_UNDO_EDITS`, `MAX_UNDO_CHARS`, `undoKey`, `appliedEdit`, `planUndo`, `canUndoAll`, `undoEdit`, `undoAll`, `revertEdit`, `FileStore`, the format number, every test that names them.
2. **Checkpoints that survive a reload:** for each user message, before the first edit that touches a file, the file's previous content (or "did not exist") is kept in the store's private storage next to the conversation (`<storageUri>/checkpoints/<conversation id>/...`), written by `src/store.ts`; bounded as the reference does (the 100 most recent messages' snapshots; 30 days after the conversation last saved; a size bound per file and per conversation, decided with the measure and said in the sentence when a file is too large to keep); removed with the conversation; a symbolic link is never followed. Today's in-memory Undo and **Undo all** keep working and, read from the checkpoints, survive a reload.
3. **The menu on each user message** (the reference's way: hover the message, a button at its right, the three actions of the owner's screenshot), drawn by the panel, working only while nothing runs (the actions are disabled with a reason while an answer is coming), with the keyboard (focus, Enter, Escape):
   - **Fork conversation from here:** a new conversation with the turns before that message, **code kept**, the message's text back in the input; the original stays as it is, both in the history list.
   - **Rewind code to here:** every edit of that message and the later ones is reverted, newest first, from the checkpoints; the conversation stays whole and gets a note ("code rewound to here") so the model is told, in its next request, that the files are back as they were (as `UNDONE_RESULT` does today for one edit): never leave the model believing a change that is gone.
   - **Fork conversation and rewind code:** both.
   - **Restore conversation** (terminal's menu): the conversation is cut at that message, its text back in the input, code kept; **Summarize from here / Summarize up to here** on `src/summary.ts`, with a "Summarized conversation" marker, files untouched, the original messages kept in the saved file.
   Say in one line to the owner which of the last two the lot built; they are the reference's, not in the owner's screenshot.
4. **The safety rule is ours, and stricter than the reference's:** a file the user changed since the agent's edit (digest of what the agent wrote) is **left alone** and counted; the panel says "N files were left as they are because they changed since" and lists the paths; a restore that finds no snapshot (older than the retention, or a file too large) says so, never silently does less.
5. **The model's view:** after any rewind or fork the next request is built from the conversation as it now is; the checkpoint notes are one short line each, in the system's words (`src/messages.ts`); nothing of the menu is ever sent as such; the system prompt stays byte for byte for Manual where nothing was masked (the tests pin it).
6. **Tests that need neither VS Code nor the network:** the store's checkpoint files (written, read strictly, bounded, removed with the conversation, the format 2 unchanged for old files), each of the three actions against the stub and a scripted model (including a created file, a file changed since, a missing snapshot, two messages that touched the same file rewound in order, a rewind after a simulated reload, a fork's independence from its original), the model's next request after each, the webview (the menu, the disabled states, the keyboard), the privacy (a secret in a file and in a message: nothing in the log, the output channel, an error or a message the panel posts beyond what the user sees).
7. **The log:** codes and counts only (`call=rewind`, `files=`, `skipped=`, `fork=`); no path, no code.
8. Version 0.14.0, `README.md` (a section "Going back"), `docs/ARCHITECTURE.md`, decisions, lessons, `docs/human-tests/P2k-checkpoints.md` (throw-away project, Edit automatically, then each action, then a reload), then align `SESSION-P2e-desktop-bridge.md` with what was built (COMMON-RULES section 9).

## Open questions (ask at the start, recommended option first)

1. **Retention and bounds.** Recommended: the reference's (100 messages, 30 days) plus a bound of 1 MB per file and 20 MB per conversation, said in the README.
2. **Which actions to build.** Recommended: the owner's three plus **Restore conversation**, and **Summarize from here / up to here** if the summary module carries it without a new request type; otherwise the two summaries go to a later lot.
3. **Where the button stands.** Recommended: at the right of each user message on hover and on keyboard focus, as in the reference; the menu of the owner's screenshot.

## Done means

- After Edit automatically has changed files, **Rewind code to here** puts them back, in a reloaded window too; **Fork conversation from here** gives a second conversation that does not change the first; the model's next request tells the truth about the files.
- A file changed since is never overwritten; a missing snapshot is said, not hidden.
- Nothing of the files' content is in the log, the output channel or an error; the privacy tests pass.
- Existing tests pass unchanged (the manifest test is the named exception); `npm run lint`, `npm run format` clean; the format of the saved conversations stays 2.
- The human test is written with unhurried steps (no step faster than about 20 seconds; the agent checks the files and the log itself; screenshots are never renamed).

## Files this lot may change or create

`src/store.ts` (the only writer), `src/history.ts`, `src/conversation.ts`, `src/modes.ts`, `src/session.ts`, `src/protocol.ts`, `src/summary.ts`, `src/messages.ts`, `src/log.ts` (fields), the adapter `src/extension.ts` and `src/panel.ts`, `media/panel.js` and `media/panel.css`, `package.json`, the stub (additions only), new tests and `test/bench/`, `README.md`, `AGENTS.md` and `docs/SESSION/COMMON-RULES.md` (their identifier tables only), `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/human-tests/P2k-checkpoints.md`, `docs/SESSION/PLAN-EXTENSION.md`, the next prompts. **Untouchable:** `src/transport.ts`, `src/sse.ts`, `src/discovery.ts`, `src/platform.ts`, `src/keys.ts`, `src/chat.ts`, `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SPIKE-FINDINGS.md`, the earlier run records, `test/guards.test.ts`, `test/support/pki.ts`, and everything in the server and desktop projects.

## Server

Nothing from the server. The model is never asked anything new: only the conversation it reads changes.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
