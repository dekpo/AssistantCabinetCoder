# Lot P4d: the composer as the reference's, the queue of messages, and no long message lost

> **A plan, written on 8 December 2026 by the planning session; not to be launched before Lot P4c is merged.** It is **aligned at the end of P4c** from the real state (COMMON-RULES section 9): its branch's start, its baseline, the module names, the facts below marked "checked on 8 December 2026". If `git log --oneline develop` shows no merge of `feat/p4c-problems`, stop and tell the owner. This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French (the question dialog too, lessons 44 and 47); every file stays English. Open with the task list (at most eight lines, an estimate each), **then name to the owner, in that first message, every question to another project still unanswered (lesson 57)**, then ask the open questions below (recommended option first), after the search of lessons 30, 33 and 65. **Two studies come before any code** (tasks 1 and 2): options are written after the facts, never before (lesson 17).

Branch: `feat/p4d-composer`, from `develop` once `feat/p4c-problems` is merged into it after its human test. Base of every `git diff --stat`: `develop`. Version **0.21.0** (from 0.20.0; the named exceptions are the version in `test/manifest.test.ts` and the package name in the README). **Baseline: the count at the end of P4c**: 1 143 tests, all passing on 8 December 2026 once the owner copied the server's contract (its lot 61 done; D-067, "The partners' answers"); P4c's run record has the final count. The owner's rule stays: the contract is copied once a server lot is done, never by editing the test. If the guard is red at P4d's start, the server's `develop` moved again: a known failure, named in the first message. Estimate: **about 6 hours** of agent work (the owner's choice, D-065 (7): the lot grew from 4 to 6 hours with the long-message guard), then the owner's test (about **25 minutes**).

## Goal and why

A user who knows the reference meets small frictions every day in our composer (audit lines C17, B7, C21, C12, B11, D1, C22; section 3.1). The owner chose to remove them before 1.0 (D-065 (4)), and added on 8 December 2026 a guard the reference does not have: **no long message is ever lost** (audit section 9.2, D-065 (7)). Nothing here is asked of the model, except the one measure of task 3.

**The next lot, P4e, puts several conversations in tabs.** Whatever this lot builds per conversation (the queue, the held message, the notice of a finished answer) is kept **with its conversation's state in the session, never as a global of the page**, so that P4e gives each tab its own without a rewrite.

## Read first

`docs/VIBE-CODING-PRACTICES.md`, `docs/PRODUCT-VISION.md`, `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`, `docs/DECISIONS.md` (D-048, D-051, D-054, D-055, D-057, D-058, D-062, D-063, D-064, D-065 and P4c's decision at least), `docs/LESSONS.md` (all; above all 13, 17, 22, 30, 32, 33, 34, 36, 42, 45, 51, 53, 57, 61, 64, 65, 66, 67), `docs/ARCHITECTURE.md`, `docs/HUMAN-TESTS-PROTOCOL.md`, `docs/AUDIT-FEATURES.md` (sections 2.B, 2.C, 2.D, 3.1 and 9), `docs/handoffs/SERVER.md` (section 17), `docs/IDE-CONTRACT.md` section 3 (the context guard, the message roles), the run records of `docs/human-tests/P2w-window.md`, `P2k-checkpoints.md`, `P2g-editor-context.md` and `P4c-problems.md`, and `docs/SESSION/SESSION-P4e-conversation-tabs.md` (what the next lot expects of this one).

## State at the start (checked on 8 December 2026 on `develop` at `07f4dd1`, then on `feat/p4c-problems` at the end of P4c; read the code, not this list)

- **What P4c left for this lot** (D-067 (9), audit section 9.1 point 9). **Fix with Cabinet Coder** fills the composer through `session.fixWith` and `insertIntoComposer`. The text is `problems.fixComposerText`: `Fix this problem in @src/main.ts#4`, then `Problem: <message>` on the next line. The reference differs on two points, both composer matters for this lot (task 11): it writes the line `#L4`, which `mentions.parseMentions` does not read today (its `RANGE` is `#N` or `#N-M`); and it shows the problem as a **chip** above the text ("Problem: Expected 3 argu..."), next to the open file's pill, where ours has no chip of text.

- **A message sent while the agent works** is not kept: in `media/panel.js`, `submit()` posts `stop` when the panel is busy (the send button is the stop square), and Enter does nothing while busy; in `src/session.ts`, `sendMessage` returns at once when busy. `test/session.test.ts` pins it ("allows one request at a time: a second send while answering is ignored").
- **Escape** closes the menus (`@`, modes, roles, a message's menu); it never stops an answer.
- **A message needs text**: `protocol.ts` accepts `send` only with 1 to `MAX_MESSAGE_CHARS` (400 000) characters that are not all blank; `submit()` returns on an empty input; `conversation.beginTurn` takes the title from the text.
- **The mode's label**: `messages.ts` (`modeEdit` "Edit automatically", `modeEditLine`, `planStartEdit`, the line of Auto that names it), `package.json` (the descriptions of `initialMode`), the README. The machine word `edit` and the saved conversations do not change. Tests read the labels through `MODE_PANEL` (`test/modes.test.ts`); search again for the literal.
- **A hidden panel**: the session knows it (`viewHidden`, `viewReady`); `SessionHost.notify` shows an editor message; the pinned API has `WebviewView.badge` (`ViewBadge`, `@types/vscode` 1.140.0). Nothing tells the user that an answer ended meanwhile.
- **A message too long, today:**
  - above 400 000 characters the page refuses it with `PANEL.tooLong` and the text stays in the input;
  - below that, `sendMessage` writes the message in the conversation (`beginTurn`), saves it and **empties the draft before any request**; if the server then refuses the request, the answer fails with `messages.describeOverflow` ("Start a new chat or attach less"); the text is still shown as the user's message, but it is not given back to the composer, and nothing warned before sending;
  - between the two, Lot P2w's rules shape the request before the server sees it (`session.fitRequest`, the ladder of `climb`: arguments, reasoning, old results and older references masked, earlier messages summarised, a fresh window); the newest message's references are cut only by the last rung (`conversation.MENTION_CUT`), a reference too large for its share goes as an excerpt or a pointer (`mentions.planMentions`), a selection is cut with a note (`editorcontext.cutSelection`). **Whether any rung ever cuts or summarises the text the user typed in the newest message is not established: task 2 finds out.**
  - A message's menu already puts a message back in the composer (**Restore conversation**, Lot P2k, `backInComposer`).
- **The other projects (lesson 57)**: both answered on 8 December 2026 (D-066; `docs/handoffs/SERVER.md` section 18, `docs/handoffs/DESKTOP.md` section 10). P4c wrote `SERVER.md` section 19 (the metadata owed: no answer started with reasoning; a finding on `coder-medium` at `medium`) and `DESKTOP.md` section 11 (for information). Answered at the end of P4c (D-067, "The partners' answers"): the desktop merged its marker `read_contract` (tag `index-read-contract`; our reader matches it), and the server merged its lot 61 (the editor's queue for tabs; the contract copied; what P4f takes is in `SERVER.md` section 20). Still open, to name to the owner (lesson 57): the server's lot 62 (`coder-medium` at `low`, reasoning in the answer's text), told by `SERVER.md` section 20 not to wait for us; the Mac's server package 0.1.18 (lot 61 on the Mac); and P4f's place, for the owner to look at again (D-066 (3)). Check them again, read only, before the first message. For this lot, one fact of the server's answer matters: a `server_busy` with `data.reason` `queue_timeout` may be resent (its section 9.3); the resend itself is built in P4f, not here.

## Tasks (to confirm with the owner)

1. **Study first: when does a queued message join the running answer, and when does it wait?** (the owner's observation, audit section 9.1: in the reference a message sent while the agent works is sometimes put into the thread at once, between two steps, and sometimes stays at the bottom until the agent takes it).
   - Read the reference's documentation again, each page dated: `vs-code` (the prompt box, the screen reader section, the extension settings), `interactive-mode`, `how-claude-code-works`, `tools-reference`, the changelog entries 2.1.275 and 2.1.334 and any later one that names a queue, a steer or "Send now" (pages under `https://code.claude.com/docs/en/`, and the public changelog file). No search names this project, its owner or its code.
   - Write what the pages say, and what they do not, in `docs/AUDIT-FEATURES.md` (a new section 9.4), before any design.
   - If the pages do not settle it, say so to the owner and ask for one or two screenshots taken without hurry; never ask what was seen during a few seconds (the human-test rule). The owner's observation stays the best fact until then.
   - Then write the rule for ours in the decision.
2. **Study first: what the panel does today with a message too long for the window.** Against the stub (its context guard `STUB_GUARD_WINDOW` and the scenario `engine-overflow`), with a typed text of several sizes, alone, with a large `@` reference, with a selection, with an image: what is sent, what is cut and by which rung, what the answer says, where the typed text can still be found. Write the table in the decision. This fixes what "part of it was not taken into account" means in code.
3. **The queue** (line C17), built on task 1's rule:
   - while an answer runs the input stays usable and Enter queues the message (the reference's input then reads "Queue another message..."); the send button stays the stop square;
   - a queued message is shown under the conversation, with **Remove**, **Edit** (back in the composer) and **Send now** as the reference has them, if task 1 confirms them;
   - it is sent when the answer ends; **or it joins the running answer between two steps**, if task 1 shows that the reference does so and when. Joining means a user message placed after a step's tool results: measure first on `coder-medium` and `coder-large` that the server accepts it and that the model takes it into account (two short bench runs, the server's state read before and after, the warning about the desktop application); if the measure fails, the message waits, and the decision says so;
   - its references, the editor's context and its images are read at the moment it really goes (the reference's rule for Send, D-063);
   - Stop ends the answer and leaves the queue as it is, unsent (to confirm with task 1);
   - the queue belongs to its conversation, bounded (a named constant), kept across a hidden panel; what a reload does with it: open question 2;
   - the conversation is never cut at the bottom by it (D-048), and nothing of the display is sent to the model.
4. **No long message lost** (the owner's request, audit section 9.2), built on task 2's table:
   - **before sending**, a pure function gives the size of what would go (the text, its references as `planMentions` would give them, the editor's context, the images) against the room the model's window leaves (`windowOf`, the guard's 2 characters per token, what the conversation already holds). When it does not fit, **the message is held**: it stays in the composer, nothing is sent, and a line says by how much it is over and what weighs most (the typed text, a reference, the selection), in figures only;
   - the proposal to shorten: the choices are to cut the text, to drop a reference or the context (their X already exist), or **Send anyway**; a model with a larger window is named when the list has one;
   - **after sending**, when part of the message was not taken into account (task 2's cases: a reference given as a pointer or cut, a selection cut, the typed text cut or summarised by a rung, the server's refusal), the answer says so in one line and offers **to put the whole text back in the composer** (the way of `backInComposer`), so that the user never has to type it again;
   - the page's own limit of 400 000 characters keeps its sentence and the text in the input;
   - a queued message (task 3) is checked the same way when its turn comes; if it no longer fits, it is held, not dropped;
   - the log carries counts only (`held=`, the sizes), never a text.
5. **Escape stops the answer** (line B7), when no menu is open (a menu takes Escape first, as today). The reference has a setting (`escapeStopsClaude`): read its default again; open question 3.
6. **Keys** (line C21): a command and a key to put the caret in the composer (the reference: Cmd+Esc, Ctrl+Esc), and a command for a new conversation with an opt-in key (the reference: Cmd+N, off by default). Each command goes into `package.json`, the README (the drift guard) and the identifier tables. In P4e the second one opens a tab.
7. **An image without text** (line C12): `send` accepts an empty text when at least one image goes with it (`protocol.ts`, `submit()`, `beginTurn`); the conversation's title is then `PANEL.untitled` until a message has text; check what `history.parseConversation` accepts for an empty text before touching the format (format 2 unchanged).
8. **A sign that an answer ended, or waits for the user, while the panel was hidden** (line B11): open question 4. It is cleared when the panel is shown. No content in it.
9. **The mode renamed Accept edits** (line D1, the reference's change of 3 December 2026): the label, the line under it, **Start in Accept edits**, the line of Auto, the descriptions of `initialMode` in `package.json`, the README. The machine word `edit`, the setting's values and the saved files keep their spelling. The decisions and run records already written are history: they are not rewritten.
10. **A long paste marked** (line C22): read first what the reference does (`vs-code`, "paste text", changelog 2.1.280). It is the smallest gain of the lot (lesson 34): **the first task dropped if the six hours run short**, said to the owner when it happens; the second is the opt-in key of task 6.
11. **Fix with as the reference's** (P4c's two named deviations), if the six hours allow; else named as a candidate:
    - `#L4` and `#L4-L9` read as lines by `mentions` (by addition: `#4` stays), and written so by Alt+K, Add to Chat and Fix with if the owner wants the reference's spelling;
    - the problem shown as a chip of text above the input (removable with its X, sent with the message as one record, saved like the editor's context, format 2 unchanged), and `fixComposerText` back to the sentence alone. This needs a change to `problems.fixComposerText` (a named exception to the untouchable list).
12. **Documents**: README, `docs/ARCHITECTURE.md`, the decision (next free number) and the lessons, the identifier tables, `docs/AUDIT-FEATURES.md` (the lines above and section 9.4), `docs/human-tests/P4d-composer.md`, `docs/SESSION/PLAN-EXTENSION.md`, then **align `docs/SESSION/SESSION-P4e-conversation-tabs.md`** from the real state, above all with what the queue and the held message look like in the session.

## Open questions (ask at the start, recommended option first; questions 1 and 2 only after task 1)

1. **A queued message: join the running answer or wait?** Recommended: what task 1 finds in the reference, if the measure on `coder-medium` shows the model takes a joined message into account; else it waits for the answer's end, the simpler and safer rule on a 32 768-token window.
2. **The queue after a reload of the window.** Recommended: the queued messages come back in the composer as one draft (nothing lost, nothing sent without the user). Alternative: they stay queued and go when the conversation is opened again.
3. **Escape stops.** Recommended: on, as the reference's default (to check in its settings page), with a setting to turn it off (`assistantCabinetCoder.escapeStops`, machine scope). Alternative: no setting.
4. **The sign of a finished answer.** Recommended: a badge on the panel's icon (`WebviewView.badge`), quiet, cleared when the panel is shown. Alternative: an information message of the editor as well, for an answer that waits for an Accept.

## Existing tests this lot will meet (lessons 30, 33 and 65: search again in the first hour, ask for every exception at once)

- The version: `test/manifest.test.ts`, the README's package name.
- "A second send while answering is ignored" (`test/session.test.ts`), and every webview test that sends, stops or presses Enter while busy (`test/webview*.test.ts`): search for `"send"`, `"stop"` and `busy`.
- The `send` message's rule (`test/protocol.test.ts`: an empty or blank text refused) and the tests of `beginTurn` and of the title.
- The mode's label: search the tests and the stub for `Edit automatically`, `modeEdit`, `planStartEdit`, and for `Accept edits` (lesson 33: the next value too).
- The overflow sentences (`describeOverflow`) and the tests of Lot P2w's ladder (`test/window.test.ts`): golden, they must not move.
- The manifest and the README (`test/panel-guards.test.ts`, `test/guards.test.ts`): new commands, keys and settings.

## Files this lot may change or create

The panel's modules in `src/` (above all `session`, `protocol`, `conversation`, `messages`, `mentions` and `editorcontext` by addition, `panel`, `extension`, `log`; a new pure module for the queue and the size check, named in the decision), `media/panel.js`, `media/panel.css`, `package.json`, the stub (additions only), new tests and `test/bench/` (task 3's measure), `README.md`, `AGENTS.md` and `docs/SESSION/COMMON-RULES.md` (their identifier tables only), `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/AUDIT-FEATURES.md`, `docs/handoffs/SERVER.md` (only what the measure found for the server), `docs/SESSION/PLAN-EXTENSION.md`, `docs/SESSION/SESSION-P4e-conversation-tabs.md`, `docs/human-tests/P4d-composer.md`.

**Untouchable:** `src/transport.ts`, `src/sse.ts`, `src/discovery.ts`, `src/keys.ts`, `src/chat.ts`, `src/desktop.ts`, `src/store.ts`, `src/platform.ts`, `src/fileindex.ts`, P4c's module `src/problems.ts` (except `fixComposerText` for task 11), `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SPIKE-FINDINGS.md`, the earlier run records, `test/guards.test.ts`, `test/support/pki.ts`, and everything in `../AssistantCabinetServer` and `../AssistantCabinetDesktop`.

## Human test (about 25 minutes)

Walk every step against the built panel first (lesson 66). No step needs an action faster than about 20 seconds: the stub's slow scenarios leave 20 to 30 seconds to type a second message; an action that must land in the middle of a request is triggered by the agent from the log, never timed by hand. No tooltip is tested. One part per message, every text to paste given in full, ready to copy.

- **Against the stub**: a message queued during a slow answer (seen under the conversation, then sent; or joined, as decided); Remove; Escape stops; an image alone; the mode menu reads **Accept edits**; a text too long for the stub's window is held with its figures, then **Send anyway**, then the line that offers the whole text back and the text back in the composer; the badge after an answer ended while the Explorer was shown instead of the panel.
- **On the Mac, `coder-medium`**: one queued message during a real task; one long message held, shortened, sent.
- Screenshots as they come, never renamed.

## Done means

The two studies written before the code; every task built and tested, or named as dropped with the owner's agreement (tasks 10, then the key of 6, then 11); the full suite, `npm run lint` and `npm run format` clean once at the end; the untouchable paths unchanged (`git diff --stat develop -- <them>` empty, pasted); the human test played and its run record written; decisions and lessons written; `docs/SESSION/SESSION-P4e-conversation-tabs.md` aligned and named to the owner as the file to launch next; the git commands given in full (never run, no attribution).

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
