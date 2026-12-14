# Lot P5c: reviewing an edit change by change

> **A plan, written on 12 December 2026 at the owner's request, from the audit (`docs/AUDIT-FEATURES.md`, lines F2, F3, F5, F8 and E11) and the code of `develop` at `16efb7f`; aligned on 14 December 2026 at the end of Lot P5b (D-074).** This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French (the question dialog too, lessons 44 and 47); every file stays English.
>
> **The first message to the owner holds, in this order:** the task list (at most eight lines, an estimate each); **no screenshot to ask for** (3 and 5 were received on 14 December 2026; what they show is in `docs/AUDIT-FEATURES.md` section 9.9, to read before task 2); every question to another project still unanswered (lesson 57); the open questions below, recommended option first; every exception to an existing test, all at once (lessons 30, 33, 65 and 72).

Branch: `feat/p5c-review-by-change`, from `develop` once the lot before it is merged (`git log --oneline -8 develop`). Base of every `git diff --stat`: `develop`. Version **0.26.0** (the version before plus one, if P5b stayed out; the named exceptions are the version in `test/manifest.test.ts` and the package name in the README). Baseline: **1 545 tests, all passing at the end of P5b** (1 489 on `develop` without it). Estimate: **about 6 hours**, then the owner's test (about **25 minutes**).

**The calendar and its gate:** 16 December 2026. **This is the first lot left for after the release if the days run short.** Merged only once its human test has passed; if that is not done on 17 December in the evening, it stays on its branch, out of 1.0.0. The licence lot (17 December) goes first whatever the state of this one.

## Goal and why

On a large edit, the user keeps the good changes, refuses the others, or corrects a line before it lands, instead of refusing everything.

## State at the start (read in the code on 12 December 2026; read it again, lessons 40 and 43)

- **An edit is whole:** `tools.EditProposal` holds the file before and after and one replaced range (`start`, `end`, `newText`); `tools.EditDecision` says applied, rejected, stopped, or why it could not be applied.
- **The diff** is the editor's own (`vscode.diff`) between two read-only texts of the extension (`PROPOSAL_SCHEME`, `registerTextDocumentContentProvider` in `src/extension.ts`); Accept and Reject are in the panel.
- **Applying** goes through `WorkspaceEdit`, only on a file exactly as the proposal saw it, never over unsaved changes; the file is then saved.
- **Undo and the checkpoints** (`modes.AppliedEdit`, `SavedEdit`, `planUndo`) hold the one range an edit replaced and a digest of the file before and after. Whatever this lot applies must be recorded so that Undo, Undo all and the rewind stay exact.
- **The editor's problems** are read after each applied edit (D-067).
- **Since P5b (D-074), three things touch an edit.**
  - `session.knownFiles` holds the digest of each file as the agent last read or wrote it: after an edit accepted in part, or corrected by the user, the digest must be that of the file really written, or the next edit of it will wait for nothing.
  - `session.timesCalled` starts its count again after an accepted edit and after a command that ran.
  - `session.waitingForUser` and the phase `approval` are shared by an edit and a command's card; a card is answered by its own number (`ask`), an edit is not yet: two proposals of two tabs are told apart by the tab.
- **The card of a command** (`media/panel.js`, `commandNode`) is the model to follow for what is drawn: text only, no focus given, the second click of a double click ignored.
- **A walk in a real window** is done before the human test (lesson 84): the packaged extension, a separate profile, the stub, `--remote-debugging-port`. The clipboard is the owner's (lesson 85).

## Tasks

1. **The changes of an edit, as a pure module:** from the file before and after to a list of changes (lines), and back to a text with only the kept ones. Bounded on a very large edit (the reference stops at 100 changes), linear in time; the line ends of the file kept (CRLF, no newline at the end).
2. **Accept or reject each change**, from the diff and from the panel (the keyboard too), and for the whole edit as today. An edit of one change behaves as today, with no extra step.
3. **What the model is told:** which changes were kept, which were refused, and the file's text where it differs from what it proposed, in few tokens. Without it the next edit of the same file fails or undoes the user's choice.
4. **Correcting a proposal before accepting it** (F3), if open question 1 says yes: the right side of the diff becomes writable, its text is read at Accept, and the model is told.
5. **The session's changes in one view** (F5): the files this conversation changed, with the lines added and removed, and the editor's diff for each, from what the checkpoints already keep.
6. **Undo, Undo all and the rewind** on an edit accepted in part: the golden tests of P2t and P2k unchanged and green, new ones for the partial case.
7. **The human test, the documents, the handoff:** `docs/human-tests/P5c-review-by-change.md`; the decision, the lessons, README, `docs/ARCHITECTURE.md`, `docs/AUDIT-FEATURES.md` (F2, F3, F5, F8, E11), the identifier tables, the plan; then **align `SESSION-P4l-licence.md` and `SESSION-P4b-release.md`**.

**Left out, proposed for later:** deleting, renaming and moving files (E11): a small model misuses a destructive tool, so it is measured on the bench first. The stop rule: when tasks 1 to 3 and 6 are green, the agent says the time spent; above 3 hours 30, tasks 4 and 5 go to a later lot.

## Open questions (ask at the start, recommended option first)

1. **Correcting the proposal in the diff in this lot?** Recommended: yes if tasks 1 to 3 took less than 3 hours 30, or else later. Alternative: not before the release.
2. **In Accept edits and Auto**, where an edit that passes the check is applied without asking: recommended, nothing changes, and Undo stays the way back. Alternative: the changes shown afterwards to be refused one by one.
3. **Saving the diff accepts it** (F8, as the reference). Recommended: no while the proposal is read only; with task 4, yes, as the reference. Alternative: never.

## Files this lot may change or create

Fixed at the alignment. Expected: `src/changes.ts` (new; the name is checked against the guards first), `src/tools.ts`, `src/modes.ts`, `src/session.ts`, `src/protocol.ts`, `src/messages.ts`, `src/log.ts` (counts only), `src/extension.ts`, `src/panel.ts`, `media/panel.js`, `media/panel.css`, `package.json`, new tests, the documents of task 7. **Untouchable:** `src/transport.ts`, `src/sse.ts`, `src/discovery.ts`, `src/keys.ts`, `src/desktop.ts`, `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, the earlier run records, `test/guards.test.ts`, `test/support/pki.ts`, and everything in the server and desktop projects. An existing test is never edited without the owner's named exception.

## Human test (about 25 minutes)

Against the stub first, then one real edit on the Mac. An edit of three changes: the first kept, the second refused, the third kept, the file read after; the next edit of the same file by the model; Undo of the partial edit; the whole edit accepted and refused as before; the session's changes in one view. One part per message, every text given in full, no step faster than about 20 seconds, each step walked first by the agent (lesson 66).

## Done means

Every task kept in the lot built and tested; the tests of Undo and of the checkpoints unchanged and green; the untouchable paths unchanged (`git diff --stat develop -- <them>` empty, pasted); the full suite, `npm run lint` and `npm run format` clean once at the end; the human test passed and its run record written; the handoff of task 7 done; the git commands given in full (never run, no attribution), with the file to launch next in a new tab.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
