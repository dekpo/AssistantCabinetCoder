# Lot P4e: conversation tabs in the panel

> **Written on 8 December 2026 by the planning session, with the feasibility study the owner asked for (D-065 (7)); aligned at the end of P4d on 9 December 2026 (D-068): ready to launch once Lot P4d is merged.** The facts below marked "checked on 8 December 2026" were read again at that alignment; "State at the start" holds what P4d left. If `git log --oneline develop` shows no merge of `feat/p4d-composer`, stop and tell the owner. This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French (the question dialog too, lessons 44 and 47); every file stays English. Open with the task list (at most eight lines, an estimate each), **then name to the owner, in that first message, every question to another project still unanswered (lesson 57), `docs/handoffs/SERVER.md` section 17 first**, then ask the open questions below (recommended option first), after the search of lessons 30, 33 and 65.

Branch: `feat/p4e-conversation-tabs`, from `develop` once `feat/p4d-composer` is merged into it after its human test. Base of every `git diff --stat`: `develop`. Version **0.22.0** (from 0.21.0; the named exceptions are the version in `test/manifest.test.ts` and the package name in the README). **Baseline: 1 209 tests, all passing, at the end of P4d (D-068)**, plus whatever P4d's human test added (its run record, `docs/human-tests/P4d-composer.md`, has the final count). Estimate: **about 6 hours** of agent work, at the limit of one lot (see the study's verdict and the stop rule below), then the owner's test (about **30 minutes**).

## Goal and why

The owner's request of 8 December 2026 (audit section 9.2, beyond the reference's line B2): **several conversations as tabs along the top of the panel, above the active conversation.**

- **New** opens a new tab and keeps the earlier conversation in its own tab.
- **Closing a tab** sends its conversation to History; **reopening it from History** puts it back in a tab.
- **A double click on a tab renames** the conversation.
- Each tab has its own answer, mode, role, draft, queue and context.
- **One tab at a time works** in this lot (tabs that work together are Lot P4f, right after this lot and before the release, D-067); the user can look at, and type in, the other tabs meanwhile.

## The feasibility study (planning session, 8 December 2026, from the code of `develop` at `07f4dd1`)

### What the code is today

1. **One session, one conversation.** `ChatSession` (`src/session.ts`, 4 520 lines) holds exactly one open conversation and everything that goes with it as private fields: `current`, `phase`, `controller`, `awaiting`, `pending`, `draft`, `mode`, `checkpoints`, `undoable`, `fill`, `notice` and more (57 private fields in all, shared and per conversation mixed). `this.current` is used 47 times, the phase and `busy` 39 times. `openNew`, `open` and `remove` return at once while an answer runs; the page disables **New** and **History** meanwhile.
2. **A session already lives without a page.** `SessionHost.post` is dropped when no webview is shown; the page keeps nothing while hidden (no `retainContextWhenHidden`, pinned by `test/panel-guards.test.ts`) and is drawn again from the whole state at its `ready`. An answer goes on and is saved while the panel is hidden. A tab in the background is the same situation.
3. **The store is safe for several sessions, if they share one.** `FileStore` (`src/store.ts`) queues its writes per file and for `index.json` (`enqueue`). Several sessions over **one** `FileStore` cannot race; two `FileStore` objects over the same folder could (lesson 24).
4. **A rename needs no new format.** A conversation has a `title` (at most 1 000 characters in the saved file, `history.ts`; set once from the first message, only when empty, `conversation.beginTurn`; `MAX_TITLE_CHARS` 80 for that automatic title). A rename writes `title`; format 2 is unchanged; History and the index already carry it.
5. **Nothing remembers which conversations are open.** The workspace state holds one key (`assistantCabinetCoder.panelModel`); at start the session opens the newest conversation of the index (`load`). The list of open tabs (their ids, their order, the active one) needs a place: a second workspace state key, ids only, never a content. `index.json` is only a cache rebuilt from the files: not the place.
6. **The page draws one state.** `media/panel.js` (2 561 lines) keeps one `state` and draws it whole.
7. **The server.** The contract's section 3 gives the editor gate a default of 1 generation at a time, a queue, then `server_busy` 503, which the panel shows and never resends (D-064). **The server answered section 17 on 8 December 2026** (its `CODER-EXTENSION.md` section 9; our answer is `docs/handoffs/SERVER.md` section 18; D-066): the order is first come, first served per request, so several tabs would take turns step by step; the wait in the line (120 seconds) does not count in the 900 seconds; the door is silent while a request waits; a resend after `queue_timeout` is right. Its proposals (a wait of the editor's own, a per-caller rule, counts of the line, two engine slots after a measure) wait for a server lot. **None of it is needed by this lot, which sends one request at a time**; all of it belongs to P4f.

### Three designs, compared

| Design | What it is | Verdict |
| --- | --- | --- |
| A. A strip over today's session | The tabs are buttons that call today's `open(id)`; one conversation is loaded at a time | **Rejected.** `open` is refused while an answer runs, so the user could not leave a working tab: the tabs would fail exactly when they are wanted. |
| B. One session that holds several conversations | The per-conversation fields move out of `ChatSession` into an object per tab | **Rejected for this lot.** It rewrites most of a 4 520-line module and meets the tests that build a session (17 test files): two lots at least, and the highest risk of regression before a release. |
| **C. Several sessions under one panel** | One `ChatSession` per tab, unchanged in what it does, under a small coordinator; one shared store, one shared connection; only the active tab's session reaches the page | **Recommended.** Each tab gets its own answer, mode, role, draft, queue, context, checkpoints and Undo for free; the session's tests stay as they are; the new code is a module of pure rules, a thin coordinator, and a strip in the page. |

### What design C needs

- **A coordinator** (a new module, proposed name `tabs`): the ordered list of tabs, the active one, open, close, reopen, rename, the rule "one tab works at a time", the saved list. Pure rules with tests; no editor API.
- **The session, by addition only:** start on a given conversation or on a new one (today: always the newest); draw itself again when its tab becomes the active one, as at `ready` (its images sent again); take a title from the user; say its status in one word for the strip (idle, working, waits for the user, ended while not shown, failed); learn that the history changed in another tab. The model list, the roles and the server's facts are read once and shared (`refreshModels` already takes a list read by someone else), not once per tab.
- **The page:** a strip above the conversation (the strip is a message of its own, so the session's `ViewState` and its tests do not move); a click selects, a cross closes, a double click turns the name into an input (Enter keeps, Escape leaves); what belongs to a tab in the page (an open menu, the scroll position, a local error) is reset or kept per tab.
- **The adapter:** the messages of the page go to the coordinator; Alt+K, **Add to Chat**, **Fix with**, a drop and the editor's context go to the active tab.

### The risks, each with its answer

- **Memory.** Each session keeps its images and its Undo records (up to `MAX_UNDO_CHARS`, 32 million characters). Answer: a ceiling on open tabs (proposed 8, open question 2); a tab restored after a reload loads its conversation only when first shown; closing a tab frees its session.
- **An edit that waits for Accept in a tab the user is not looking at.** Today the session opens the diff at once. Answer: the tab is marked "waits for you"; whether the diff opens at once or when the tab is shown is decided after reading `waitForDecision` (recommended: when the tab is shown).
- **Two tabs and the same files.** With one tab working at a time, edits never overlap; an edit still checks that the file is as it was read, and a rewind skips a file changed since (D-058). To state in the decision, and to test once.
- **The server's gate.** One tab works at a time: a message sent in a second tab is held by Lot P4d's queue with a line that says it waits for the other tab, and goes when that tab's answer ends (open question 1). No request is ever sent beside another one, so `server_busy` cannot come from the panel's own tabs.
- **The conversation never cut (D-048).** The strip takes one line at the top; in a narrow side bar it scrolls sideways and never wraps; the bottom of the conversation stays whole.
- **The size of the lot.** See the verdict.

### Verdict: two lots, not one

- **This lot, P4e (0.22.0, about 6 hours, at the limit):** everything the owner listed, with **one tab working at a time**. Design C makes it fit, because the session is not rewritten.
- **A second lot, P4f "tabs that work at the same time":** several tabs sending requests together, a tab that shows "waiting for the server", the busy answer resent by the server's rule, one workstation label for every tab, a silence timer that allows the wait, `user_busy`, the counts of the line (`docs/handoffs/SERVER.md` section 18.3). The server's answer makes it designable; it still needs a measure on the shared Mac (two tabs on one model, then on two models), and the server's own lot for the fairness and the counts. **The owner's choice of 8 December 2026 (D-066 (3)) put it after the release; the owner moved it the same evening (D-067) right after this lot, before the release, with the server's live phases.** The server's lots landed: the Mac runs server package **0.1.19** since 9 December 2026, with D-140 (the editor's own queue, fairness per workstation, `user_busy`, `GET /ide/v1/status`) and D-141 (the phases), so P4f can be tried there (D-068, `docs/handoffs/SERVER.md` section 22).
- **The stop rule inside P4e:** when the coordinator and the session's additions are green (tasks 1 to 3), the agent tells the owner the time spent. Above 3 hours 30, the agent proposes to stop this lot at "tabs that open, switch, close and reopen" and to move **the rename and the tabs restored after a reload** to a short lot of their own, instead of running past six hours (practice 3).

## Read first

`docs/VIBE-CODING-PRACTICES.md`, `docs/PRODUCT-VISION.md`, `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`, `docs/DECISIONS.md` (D-027, D-048, D-054, D-055, D-058, D-060, D-063, D-064, D-065 and the decisions of P4c and P4d at least), `docs/LESSONS.md` (all; above all 13, 24, 28, 30, 33, 34, 36, 42, 45, 54, 57, 61, 64, 65, 66, 67), `docs/ARCHITECTURE.md` (the saved conversations, the data flow of one request), `docs/HUMAN-TESTS-PROTOCOL.md`, `docs/AUDIT-FEATURES.md` (lines B1 to B3, B11, sections 3.1 and 9.2), `docs/handoffs/SERVER.md` section 17 and whatever answers it, `docs/IDE-CONTRACT.md` section 3 ("Concurrency"), the run records of `docs/human-tests/P0a-panel.md`, `P2k-checkpoints.md` and `P4d-composer.md`. For the reference: its page `vs-code` ("run multiple conversations", "resume past conversations"), read again and dated, to keep its words where ours does the same thing (a rename, a status dot).

## State at the start

Written at the end of P4d (9 December 2026, D-068):

- **The extension:** 0.21.0, 1 209 tests, all passing (P4d's human test may add some: its run record has the count).
- **What P4d built per conversation, which each tab gets with its session:** the queue is `Conversation.queued` (saved with the conversation, `{text, at}` entries, at most `protocol.MAX_QUEUED_MESSAGES` 20, `composer.queuedText`, `canJoin`); a message joined to a running answer is `ToolRound.joined`; the session's own per-conversation fields are `held` and `heldText` (the message held before sending, `ViewState.held`), `badgeShown` and `pendingFocus`. The webview messages are `queue`, `queueRemove`, `queueEdit`, `queueSendNow`, `textBack`, `send` with `images` and `force`; the host message `focus`; `ViewState.queue`, `held`, `escapeStops`; `ViewRound.joined`; `ViewTurn.textBack`.
- **What is the panel's, not a tab's:** the badge (`SessionHost.badge(tooltip)`, set on the `WebviewView` by `panel.ts`; with tabs it counts the tabs that ended or wait while not shown, task 6), the setting `assistantCabinetCoder.escapeStops` (`SessionHost.escapeStops`), the commands `assistantCabinetCoder.focusInput` (`ChatSession.focusInput`) and `assistantCabinetCoder.newConversation` (`ChatSession.newConversationKey`, its key only when `assistantCabinetCoder.enableNewConversationShortcut` is on): with tabs, New Conversation opens a new tab and Focus Input focuses the active tab's composer.
- **Not built by P4d** (a candidate): Fix with's `#L4` and its chip.
- **The Mac's server:** package **0.1.19** (the server's lot 63, D-M19), 26 models, read on 9 December 2026; it carries D-140 and D-141, **the proposals of section 9 that the server built** (the editor's own wait, the per-caller rule, the counts, `GET /ide/v1/status`). The place of P4f was already put to the owner (D-067: right after this lot); say in the first message that the server is ready for it. This lot still builds one tab at a time unless the owner says otherwise.

## Tasks (to confirm with the owner)

1. **The rules of the tabs** (the new pure module, with tests): the list, the active tab, **New**, select, close (its conversation goes to History; closing the last tab leaves one new empty tab), reopen from History (an open conversation is selected, never opened twice), the ceiling, the saved list (ids, order, active; validated when read: an id that no longer has a file is dropped), the rule "one tab works at a time" and whose turn comes next.
2. **The session's additions** (above), each behind a test; no existing behaviour moves: the session's existing tests are the golden tests of this lot and are not edited.
3. **The coordinator and the adapter**: the sessions made and freed, the one shared store, the model list read once, the page's messages routed (the tab's own messages to its session; **New**, select, close, rename, History's open and delete to the coordinator; a conversation deleted from History closes its tab first), the editor's commands to the active tab, the saved list written in the workspace state.
4. **The page**: the strip (a list of tabs the keyboard can walk: arrows, Enter, Delete to close, F2 or a double click to rename), the cross, **New** as a tab, the status mark of each tab (working, waits for you, ended while not shown), the input for a rename (validated in `protocol.ts`: 1 to `MAX_TITLE_CHARS` characters on one line), History marking the conversations that are open. Elements made with `createElement`, texts from `messages.ts` only, no sentence in the page (the webview guard).
5. **One tab works at a time**: a message sent in another tab waits its turn in P4d's queue, with one line that names the tab it waits for; Stop works in each tab; closing a working tab: open question 3.
6. **What follows the active tab**: the editor's context pill, Alt+K, **Add to Chat**, **Fix with**, a drop, the `@` menu, P4d's badge (it counts the tabs that ended or wait while not shown). A fork (Lot P2k) opens in a new tab: open question 4.
7. **The human test** (`docs/human-tests/P4e-conversation-tabs.md`, about 30 minutes): see below.
8. **Documents**: README, `docs/ARCHITECTURE.md`, the decision (next free number) and the lessons, the identifier tables, `docs/AUDIT-FEATURES.md` (line B2 and section 9.2), `docs/handoffs/SERVER.md` (section 17 completed with what the panel now does: one request at a time from one editor, and what P4f would ask), `docs/SESSION/PLAN-EXTENSION.md`, then **align `docs/SESSION/SESSION-P4b-release.md`** from the real state: its baseline, its version, its prerequisite merge, its feature list (the Problems, the queue, the tabs), its unanswered questions.

## Open questions (ask at the start, recommended option first)

1. **A message sent in a tab while another tab works.** Recommended: it waits its turn, queued, with a line that says so, and goes by itself when the other tab's answer ends. Alternative: it is held in the composer with a sentence, and the user sends it again.
2. **The most tabs open at once.** Recommended: 8; opening a ninth asks to close one. Alternative: no ceiling.
3. **Closing a tab whose answer is running.** Recommended: the editor asks to confirm, then stops the answer and closes (the answer's text so far is kept, as after Stop). Alternative: the cross is off while the tab works.
4. **A fork (a message's menu).** Recommended: the fork opens in a new tab and the original stays in its own, as **New** does. Alternative: as today, the fork replaces the conversation shown.

## Existing tests this lot will meet (lessons 30, 33 and 65: search again in the first hour, ask for every exception at once)

- The version: `test/manifest.test.ts`, the README's package name.
- **New**, **History**, open and delete in the page and the session (`test/webview.test.ts`, `test/session.test.ts`, `test/panel-finish.test.ts`, `test/checkpoints.test.ts` for the fork): what they pin about the conversation shown after each action.
- The page's guards (`test/panel-guards.test.ts`): no sentence in the page, the adapter keeps no webview alive while hidden, the one module that writes files (the saved list goes to the workspace state, not to a file).
- The workspace state: search `src` and the tests for `workspaceState` and `panelModel`.
- The title: the tests of `titleFrom`, `beginTurn` and of the index (`test/conversation.test.ts`, `test/history.test.ts`, `test/store.test.ts`).

## Files this lot may change or create

`src/tabs.ts` (new; the name is fixed in the decision), `src/session.ts` (by addition), `src/panel.ts`, `src/extension.ts`, `src/protocol.ts`, `src/messages.ts`, `src/page.ts`, `src/conversation.ts` (the rename only), `src/log.ts`, `media/panel.js`, `media/panel.css`, `package.json`, new tests, `README.md`, `AGENTS.md` and `docs/SESSION/COMMON-RULES.md` (their identifier tables only), `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/AUDIT-FEATURES.md`, `docs/handoffs/SERVER.md`, `docs/SESSION/PLAN-EXTENSION.md`, `docs/SESSION/SESSION-P4b-release.md`, `docs/human-tests/P4e-conversation-tabs.md`.

**Untouchable:** `src/transport.ts`, `src/sse.ts`, `src/discovery.ts`, `src/keys.ts`, `src/chat.ts`, `src/desktop.ts`, `src/store.ts` and `src/history.ts` (the saved format does not change; a need found there is put to the owner first), `src/agent.ts`, `src/tools.ts`, `src/platform.ts`, `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SPIKE-FINDINGS.md`, the earlier run records, `test/guards.test.ts`, `test/support/pki.ts`, every existing test of the session, and everything in `../AssistantCabinetServer` and `../AssistantCabinetDesktop`.

## Rules that bind this lot in particular

- **Privacy.** The saved list of tabs holds ids only. A tab's name is content: never in the log (counts only: `tabs=`, the call `tab` with its action).
- **One request at a time from this panel**, until the owner lifts it after the server's answer.
- **The conversation is never cut at the bottom (D-048)**, whatever the strip does.
- **No tooltip or cosmetic detail is tested with the owner (lesson 34).**

## Human test (about 30 minutes)

Walk every step against the built panel first (lesson 66). No step needs an action faster than about 20 seconds; what happens in a tab the owner is not looking at is checked by the agent in the stub's console and the log. One part per message, every text to paste given in full.

- **Against the stub**: **New** twice (three tabs); a slow answer started in the first tab, then the second tab shown while it works, a message typed and sent there (it waits, then goes when the first ends); a tab closed and found in History, reopened from History; a double click, a new name, seen in the tab and in History; a reload of the window: the tabs, their order, the active one and the new name are back; an edit that waits in a tab not shown, marked on its tab.
- **On the Mac, `coder-medium`**: two tabs, one real task in each, one after the other by the rule; the warning about the desktop application before the model is loaded.
- Screenshots as they come, never renamed.

## Done means

Every task built and tested, or the split of the stop rule agreed with the owner and written in the plan; the session's existing tests unchanged and green; the full suite, `npm run lint` and `npm run format` clean once at the end; the untouchable paths unchanged (`git diff --stat develop -- <them>` empty, pasted); the human test played and its run record written; decisions and lessons written; `docs/SESSION/SESSION-P4b-release.md` aligned and named to the owner as the file to launch next (or the short lot of the stop rule, if it was used); the git commands given in full (never run, no attribution).

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
