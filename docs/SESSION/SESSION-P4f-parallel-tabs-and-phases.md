# Lot P4f: tabs that work at the same time, and the server's live phases

> **Written on 9 December 2026 at the end of Lot P4e (D-069), from the real state of the code and of the server: ready to launch once Lot P4e is merged.** If `git log --oneline develop` shows no merge of `feat/p4e-conversation-tabs`, stop and tell the owner. This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French (the question dialog too, lessons 44 and 47); every file stays English. Open with the task list (at most eight lines, an estimate each), **then name to the owner, in that first message, every question to another project still unanswered (lesson 57)**, then ask the open questions below at once (recommended option first), after the search of lessons 30, 33, 65 and 72.

Branch: `feat/p4f-parallel-tabs-and-phases`, from `develop` once `feat/p4e-conversation-tabs` is merged into it after its human test. Base of every `git diff --stat`: `develop`. Version **0.23.0** (from 0.22.0; the named exceptions are the version in `test/manifest.test.ts` and the package name in the README). **Baseline: 1 244 tests, all passing, at the end of P4e (D-069)**, plus whatever P4e's human test added (its run record, `docs/human-tests/P4e-conversation-tabs.md`, has the final count). Estimate: **about 7 hours** of agent work, above one lot's limit; see the stop rule. Then the owner's test (about **35 minutes**).

## Goal and why

Two things the owner placed before the release (D-067), both about **the wait for the server**:

1. **The server's live phases** (its lot 46e, D-141; its `CODER-EXTENSION.md` section 11; ours `docs/handoffs/SERVER.md` section 21). Today a request is silent until the model's first piece: the panel shows **Reading the request** for as long as the server's line and the model's loading take, and its only guard is a 900-second silence timer. With `stream_options.include_phases`, the server says where the request is: in line (with its place), loading the model, waiting for the model, reading, thinking, writing, calling a tool (with its pieces), and the durations at the end.
2. **Tabs that work at the same time.** P4e lets one tab work at a time: a message of another tab waits in that tab (D-069 (5)). The server now has its own line for the editor, fair per workstation (its lot 61, D-140): the tabs can send together and wait **in the server's line**, which also serves the other developers fairly, instead of in the panel's.

The owner's choices already made (D-067, `SERVER.md` section 21): the phase words below; the 15-second beat replaces the 900-second silent wait for a request that asked for phases; the durations of `timings` in the unfolded line; the effort picker worded **Fast** and **Deep** with the level's own word in small and the measured durations, **without** the server's sentence "the same result on short tasks"; the status route not polled while the phases are there.

## State at the start (written on 9 December 2026, end of P4e)

- **The extension:** 0.22.0, 1 244 tests. Conversation tabs (D-069): `src/tabs.ts`, `ConversationTabs`, one `ChatSession` per tab, `MAX_TABS` 8. **The one-tab-at-a-time rule lives in two places:** `ConversationTabs.waitingFor` (the name of another working tab, given to each session as `SessionHost.waitFor`) and `ChatSession.sendMessage` (`waitTurn` when `waitFor` names a tab); `workEnded` and `nextTurn` give the turn back. The marks of a tab are `TAB_STATUSES` (`working`, `waiting`, `done`, `queued`). P4e's human test passed (9 and 11 December 2026, its run record): no test added, so the baseline stays 1 244. One cosmetic observation was left for later: with four tabs the strip shows a horizontal scroll bar under the tabs. It is not a task of this lot unless the owner adds it.
- **The phases today:** the living answer (P2s, D-055) draws `ViewState.activity` from `session.activityOf`, with the panel's own phases (`messages.PROGRESS_PANEL`: reading the request, thinking, answering, a tool's verb, waiting for your decision, summarising, the pause). `src/chat.ts` reads the stream (`sse.parseSse`), `src/transport.ts` holds the silence timer (`req.setTimeout` from `timeoutSeconds`, the setting `assistantCabinetCoder.requestTimeoutSeconds`, 900 by default). A `server_busy` 503 is shown and never resent (D-064).
- **The server's flags read today:** `client.ServerFeatures` (`agents`, `documentAnalysis`, `imageDescription`, `stopAtEveryStage`, `reasoningRoundTrip`). Not read yet: `features.caller_fairness`, `features.queue_status`, `features.phases`.
- **The Mac's server:** package **0.1.19** since 9 December 2026 (D-068), with D-140 (the editor's own queue: `IDE_QUEUE_WAIT_SECONDS`, `IDE_PER_CALLER_CONCURRENCY` = the gate's size less one, at least 1, `IDE_PER_CALLER_QUEUE` 4, `user_busy` 429, the counts in `server_busy`, `GET /ide/v1/status`) and D-141 (the phases). **The Mac runs one engine slot**: with fairness, one workstation runs one request at a time there, and two tabs' steps take turns in the server's line, step by step (contract section 3, "Fairness per workstation"). Read the state again at the start (lessons 40, 43): `curl -s http://127.0.0.1:1975/health`.
- **Questions to other projects:** none unanswered at the end of P4e (`docs/handoffs/SERVER.md` section 23 is for information). Check the server's `CODER-EXTENSION.md` for a section after 11 (read only, `git -C /Users/ydekpo/Documents/CURSOR/AssistantCabinetServer show develop:docs/handoffs/CODER-EXTENSION.md`), and the contract guard (in `test/guards.test.ts`): a red guard is a contract copy that waits for the server's lot, never a test to edit.

## Read first

`docs/VIBE-CODING-PRACTICES.md`, `docs/PRODUCT-VISION.md`, `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`, `docs/DECISIONS.md` (D-050, D-055, D-057, D-064, D-066, D-067, D-068, D-069 at least), `docs/LESSONS.md` (all; above all 17, 24, 30, 33, 38, 40, 43, 57, 64, 65, 66, 67, 72, 73), `docs/ARCHITECTURE.md` (the living answer, the conversation tabs), `docs/HUMAN-TESTS-PROTOCOL.md`, **`docs/IDE-CONTRACT.md` sections 2 (the flags), 3 ("Concurrency", "Phases", "Errors") and 8 (`GET /ide/v1/status`)**, `docs/handoffs/SERVER.md` sections 17, 18, 20, 21, 22 and 23, the run records of `docs/human-tests/P2s-living-answer.md`, `P4a-reliability-and-models.md` and `P4e-conversation-tabs.md`.

## Tasks (to confirm with the owner)

1. **Measure first (lesson 17), on the Mac, with the owner's go and the desktop warning:** the bench sends two tasks together as two tabs would (two conversations, one window's label), on `coder-medium`, then one on `coder-medium` and one on `coder-large`. Record each request's wait in line, its phases and its `timings`, the time to the end of both, against the two sent one after the other (P4e's rule). This decides open question 2.
2. **The phases** (behind `features.phases` only): `stream_options.include_phases: true` on every streamed request; `chat.ts` reads the `event` objects; the phase word of the living answer from the table below; the 15-second beat as the silence guard for such a request, the 900-second timer kept for a server without the flag; the in-stream `server_busy` with `queue_timeout`. Named exceptions: `src/sse.ts` and `src/transport.ts` (and `src/chat.ts`), each change behind a test.
3. **The durations:** the sum of `end.timings` over the answer's requests in the unfolded "Worked" line ("waited 13 s · read 0.4 s · thought 0.3 s · wrote 8.7 s"), saved with the answer (format 2 unchanged, an optional field).
4. **The effort picker worded Fast and Deep** (the least and the most level, the level's own word in small), with the durations measured on each answer; no promise of the same result.
5. **The workstation label and the busy answers:** `X-Assistant-Cabinet-Actor`, one random identifier per workstation (ASCII letters, digits and `-_.`, at most 40 characters), kept in the extension's global state, the same for every tab and request, **never logged**; `user_busy` 429 resent once one of this window's own requests has ended, never on a timer; `server_busy` 503 resent by the server's rule (`queue_timeout`: 1 to 3 seconds at random, three times at most; `queue_full`: 15, 30, then 60 seconds, each with a random part), "Waiting in line" shown the whole time, Stop at once.
6. **Tabs that work at the same time** (open question 2): when the server announces `caller_fairness` (and the measure agrees), the coordinator's `waitFor` no longer holds a tab: each tab sends, the server's line orders them; a tab's mark says **Waiting in line** with its place. Without the flag, P4e's rule stays as it is (its tests unchanged). `GET /ide/v1/status` read only for a server without phases, while a request waits, at most every 5 seconds and once for all tabs; `gate.wait_seconds` added to the silence timer.
7. **The human test** (`docs/human-tests/P4f-parallel-tabs-and-phases.md`, about 35 minutes): see below.
8. **Documents:** README, `docs/ARCHITECTURE.md`, the decision (D-070) and the lessons, the identifier tables, `docs/AUDIT-FEATURES.md`, `docs/handoffs/SERVER.md` (what the bench saw on 0.1.19, and the contract read against the stream reader), `docs/SESSION/PLAN-EXTENSION.md`, then **align `docs/SESSION/SESSION-P4b-release.md`** from the real state (its baseline, its version, its feature list, its open questions).

**The phase words** (the owner's, D-067; English, in `src/messages.ts`):

| Server phase                         | Phase word of the panel                                  |
| ------------------------------------ | -------------------------------------------------------- |
| `queued`                             | "Waiting in line" with its place ("2nd")                 |
| `loading`                            | "Loading the model"                                      |
| `reading` with `model_ahead` above 0 | "Waiting for the model" with how many requests are ahead |
| `reading`                            | "Reading the request" (as today)                         |
| `reasoning`                          | "Thinking" (as today)                                    |
| `writing`                            | "Answering" (as today)                                   |
| `calling`                            | "Writing a change" with `pieces` rising                  |

The panel's own phases stay its own (a tool running in the editor, the approval, the summary, the pause).

**The stop rule:** when tasks 1 to 4 (the measure, the phases, the durations, Fast and Deep) are green, tell the owner the time spent. Above 3 hours 30, propose to stop this lot there and move tasks 5 and 6 (the label, the busy answers, the tabs together) to a short lot of their own, P4g, before the release, instead of running past six hours (practice 3).

## Open questions (ask at the start, recommended option first)

1. **The order inside the lot.** Recommended: the phases first (they help every tab, and a single tab too), then the tabs together. Alternative: the tabs first.
2. **Tabs together on a server with one slot (the Mac).** Recommended: when the server announces `caller_fairness`, the tabs send together and wait in the server's line, each showing its place; the server already makes one window's tabs take turns step by step and lets other developers through. Alternative: keep P4e's rule (one tab at a time, the line in the panel) whenever `gate.limit` is 1, and send together only on a server with two slots or more.
3. **How many tabs of one window may send at once.** Recommended: as many as wait, bounded by the server's own rule (`IDE_PER_CALLER_QUEUE`, 4 by default; one more is `user_busy`, resent by task 5). Alternative: at most 2 at once from the panel.
4. **The 15-second beat.** Recommended: a request that asked for phases and got nothing for 15 seconds counts as a lost connection and is sent again by the rule of task 5, with a line. Alternative: only a line, no resend.

## Existing tests this lot will meet (lessons 30, 33, 65 and 72: search again in the first hour, ask for every exception at once)

- **P4e's rule:** `test/tabs.test.ts` ("lets one tab work at a time", "sends a waiting change by itself in a tab not shown") checks that nothing is sent beside a running answer. The stub announces no `caller_fairness` by default, so these tests stay true if the rule stays for a server without the flag; a stub mode with the flags gets new tests.
- **The silence timer:** `test/transport.test.ts`, `test/chat*.test.ts` (search `timeoutSeconds`, `setTimeout`).
- **The phase words:** `test/progress.test.ts`, `test/progress-fixes.test.ts` (search `PROGRESS_PANEL`, `activityOf`, "Reading the request").
- **The busy answer never resent** (D-064): `test/models.test.ts` (`resendKind`), and search `server_busy` in `test/` (`chat`, `conversation`, `reasoning`, `memory-summary`).
- **The effort row's words:** search `MODEL_PANEL`, `effort-name` and `selectEffort` in `test/`.
- **The contract guard** (in `test/guards.test.ts`, untouchable) and the stub (`test/stub-gateway/stub.ts`: it gains the phases, the status route and `user_busy`).
- The version: `test/manifest.test.ts`, the README's package name.

## Files this lot may change or create

`src/sse.ts`, `src/transport.ts` and `src/chat.ts` (named exceptions: the phases and the silence guard), `src/client.ts`, `src/session.ts`, `src/tabs.ts`, `src/panel.ts`, `src/extension.ts`, `src/protocol.ts`, `src/messages.ts`, `src/models.ts`, `src/log.ts`, `media/panel.js`, `media/panel.css`, `package.json`, `test/stub-gateway/stub.ts` and `run.ts`, `test/bench/` (the measure), new tests, `README.md`, `AGENTS.md` and `docs/SESSION/COMMON-RULES.md` (their identifier tables only), `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/AUDIT-FEATURES.md`, `docs/handoffs/SERVER.md`, `docs/SESSION/PLAN-EXTENSION.md`, `docs/SESSION/SESSION-P4b-release.md`, `docs/human-tests/P4f-parallel-tabs-and-phases.md`.

**Untouchable:** `src/discovery.ts`, `src/keys.ts`, `src/desktop.ts`, `src/store.ts` and `src/history.ts` (the saved format does not change; a need found there is put to the owner first), `src/agent.ts`, `src/tools.ts`, `src/platform.ts`, `docs/IDE-CONTRACT.md` (copied from the server only, by the owner), `docs/VIBE-CODING-PRACTICES.md`, `docs/SPIKE-FINDINGS.md`, the earlier run records, `test/guards.test.ts`, `test/support/pki.ts`, every existing test of the session and of the tabs, and everything in `../AssistantCabinetServer` and `../AssistantCabinetDesktop`.

## Rules that bind this lot in particular

- **Privacy.** The workstation label is a random identifier, never a name, never logged, never shown. The log carries the phase as a word of a fixed list, the place in line and the durations as numbers, never a text.
- **Behind the flags, never the version** (`features.phases`, `features.caller_fairness`, `features.queue_status`): a server without them gets exactly what 0.22.0 sends.
- **The server is shared with the desktop application** (COMMON-RULES section 7): every measure on the Mac is announced to the owner with what it loads, and waits for the owner's go when the desktop is not answering.
- **The conversation is never cut at the bottom (D-048).** No tooltip or cosmetic detail is tested with the owner (lesson 34).

## Human test (about 35 minutes)

Walk every step against the built panel first (lesson 66), and trace each gesture through the page with the host's answer arriving after it (lesson 73). No step needs an action faster than about 20 seconds; what happens in a tab the owner is not looking at is checked by the agent in the stub's console and the log. One part per message, every text to paste given in full.

- **Against the stub, with the flags on:** the phase words of a slow request (in line, loading, reading, thinking, writing, a change being written); the durations in the unfolded line; `server_busy` with `queue_timeout` resent and shown; `user_busy`; Fast and Deep in the effort row.
- **Against the stub, with the flags off:** P4e's one-tab-at-a-time rule, unchanged.
- **On the Mac (0.1.19), `coder-medium`:** two tabs sending together, each showing its place in line, both answers right; then `coder-medium` and `coder-large` in two tabs; the warning about the desktop application before each model is loaded.
- Screenshots as they come, never renamed.

## Done means

Every task built and tested, or the split of the stop rule agreed with the owner and written in the plan; P4e's tests and the session's unchanged and green; the full suite, `npm run lint` and `npm run format` clean once at the end; the untouchable paths unchanged (`git diff --stat develop -- <them>` empty, pasted); the human test played and its run record written; decisions and lessons written; `docs/SESSION/SESSION-P4b-release.md` aligned and named to the owner as the file to launch next (or the short lot P4g of the stop rule, if it was used); the git commands given in full (never run, no attribution).

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
