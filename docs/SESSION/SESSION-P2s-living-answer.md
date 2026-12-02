# Lot P2s: the living answer

> **Status: a plan, written on 1 December 2026 by the planning chat from the owner's words (D-051 (1) and (2)); comes after Lot P2t, the agent's modes (D-052, D-054), and was aligned at its end (1 December 2026, before P2t's human test: read its run record for anything the test changed)** (COMMON-RULES section 9). This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French; every file stays English. Open with the task list, ask the open questions at once (with the search for pinned values of lessons 30 and 33 done first), measure before building (lesson 17).
>
> **Read first:** `docs/PRODUCT-VISION.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`, `docs/DECISIONS.md` (D-026, D-046, **D-048**, D-050, **D-051, D-052**, and the decisions of P2r and P2t), `docs/LESSONS.md` (all; lessons 34, 35 to 37, 38 and **42** above all), `docs/ARCHITECTURE.md` (the panel, the webview, the agent loop, the modes), the run records of `docs/human-tests/P2d-memory.md`, `docs/human-tests/P2r-reasoning.md` and `docs/human-tests/P2t-modes.md`.

Branch: `feat/p2s-living-answer`, from `develop` once `feat/p2t-modes` is merged into it (check `git log --oneline -3 develop`; if the merge is missing, stop and tell the owner). Base of every `git diff --stat`: `develop`. Version **0.12.0** (from 0.11.0). Baseline: P2t's final test count (read its run record). Estimate: 5 to 6 hours of agent work, then the owner's test (about 25 minutes).

## Goal (the owner's words, 1 December 2026, D-051)

The answer **comes alive** while it is being made, the way the owner sees it in the reference they use every day, Claude Code's extension for VS Code:

- at every stage, **one word names what the agent or the engine is doing** (a phase, a theme of the work), with **dots that progress**;
- a **graphic thread** ("fil conducteur") shows the progression through the steps of the answer, and **each step keeps its mark** once it is done;
- the user's waiting time is animated **and informative**: they see how their question is being handled and how the answer is being "made";
- it **never overloads the conversation, and never the agent's memory or context**: the thread lives in the panel only and nothing of it is ever sent to the model;
- **a setting** lets the user keep this display, reduce it, or turn it off, for a less talkative agent.

It serves D-051 (3) as well: an agent that works on by itself (P2r) must show, at a glance, what it is doing, so that a user who comes back after ten minutes understands where the task stands. The design is our own: take the reference's ideas (as the owner describes and shows them), never its code, text or images.

## Facts this lot starts from (to check against the code: P2r changed it)

- **Today's display** (`media/panel.js`): one phase line at the foot of the open answer (a pulsing dot, a word from `PHASE_LABELS`, the seconds: `drawPhase`), each step's tool calls as lines (`callNode`: the tool, its target, its mark), notes under the answer (resends, step limit, summary, the Continue button). The session's phases (`src/protocol.ts` `Phase`): `idle`, `reading`, `answering`, `tool`, `approval`, `summary`, and P2r's `thinking` and `pause`.
- **What P2t built (D-054, version 0.11.0, aligned at its end):** the modes `manual`, `edit` (Edit automatically), `plan`, `auto` (module `src/modes.ts`), chosen with a chip at the end of the composer's spacer (the toolbar's four children `attach`, `model`, `spacer`, `send` are pinned by `test/webview.test.ts`: put any new composer control inside an existing one, or ask for an exception) and a menu absolute above the composer; `UserTurn.mode` (absent for Manual) shown under a message. On the call lines: `ViewCall.undo` (the **Undo** arrow of an edit the panel applied, while nothing runs), `ViewCall.risk` (why a change waits, from `messages.RISK_NOTES`), the notes **applied automatically** and **undone**; under an answer: `canUndoAll` (**Undo all**) and `planChoices` (the plan's four buttons). `callNode(call, place)` now takes the call's place `{turn, round, call}`. The icons of the modes and Undo's arrow are in a fifth hidden element, `page.MODE_ICONS`. The thread draws these as they are (an applied edit with its Undo, a paused one with its reason). The log gained `mode=`, `risk=` and `call=undo`. The baseline is **676 tests** (P2t's final count, after its human test). P2t's human test also changed: the tab's title **Cabinet Coder** (the container's title only, D-054 (15)); a new conversation takes the last mode picked unless `initialMode` is set (empty by default, D-054 (16)); the system prompt's last sentence on the language (717 characters in Manual, D-054 (17)). A plan's choices still follow any answer in Plan (noted in its run record). The stub gained `agent-modes`; the bench task 15 and `--mode` (in **Edit automatically** `coder-medium` renamed a function across three files right in 2 of 2 runs with no click).
- **Named exception known in advance:** `test/manifest.test.ts` pins "exactly the five settings" (P2t added `initialMode`): the setting `progressDisplay` makes it six, so that test is an exception to ask for at the start, with the version (0.12.0).
- **What the conversation already records** and the thread can be drawn from: the steps (`ToolRound`: text, calls with their status and note, and P2r's `reasoning`), the summary, the resends, the failure kind, durations of the whole answer. Per-step times are not recorded yet (an optional saved field, if the thread shows them).
- **D-048 binds this lot more than any other:** the conversation is never cut at the bottom. The thread grows inside the answer and the phase line sits at its foot: `test/webview-scroll.test.ts` covers every new line or control; the end stays in view unless the reader scrolled up.
- **The server's later lot 46d** will send the phases of a request live (waiting, loading, reading, reasoning, writing, calling a tool; `../AssistantCabinetServer/docs/ideas/2026-12-01-reasoning-levels-and-progress-phases.md`, read only). Nothing of it is assumed here; the phase list is made so that the server's phases can slot in later (one more source, not a rewrite).

## Tasks (to confirm with the owner)

1. **See the reference first.** The agent cannot see the owner's screen: ask the owner for two or three screenshots of the reference during a long answer (the phase word, the thread while working, the thread once finished), sent as they are (never renamed). Write in the lot's decision what is taken from them (ideas only) and what is not.
2. **The phase word:** one short word per phase, from `src/messages.ts`, with dots that progress (CSS only: no timer per frame) and the elapsed seconds after a few seconds. The phases the panel knows by itself: waiting for the server (before the first byte; split later by 46d), thinking (reasoning arrives), writing (text arrives), the running tool named by what it does (reading, searching, listing, finding files, outlining, finding a symbol, viewing an image), waiting for the user's decision on an edit, summarising, sending again after an engine failure (with P2r's pause countdown), going on past the old step limit. Announced politely to screen readers when the phase changes (never at every dot).
3. **The thread:** a vertical line along the open answer with one node per stage (each step: its reasoning, folded, then its calls with their targets and marks; an edit applied by itself with its **Undo**, or paused for the user with the reason of P2t's safety check; a summary; a resend; a pause). The current node is alive (it pulses, its reasoning appears as it comes, a few lines, faded, in the `full` display); a finished node keeps its mark (done, failed, refused, stopped) and, if recorded, its time. Many calls of the same kind in a row are grouped into one node that opens on a click (for example "Read 12 files"), so that a 60-step task stays readable.
4. **When the answer ends**, the thread folds into one line above the final text (for example "Worked 2 min 14 s · 18 steps · 1 summary"), which opens it again on a click; the final text stays in full view. A reloaded conversation shows the same folded line (drawn from what was saved).
5. **The setting `assistantCabinetCoder.progressDisplay`** (`"scope": "machine"`, like every setting of the extension), applied at once when changed, without a reload:
   - `full` (default): the phase word with its dots, the thread live with the reasoning shown as it comes;
   - `reduced`: the phase word with its dots, the thread with one line per step and no reasoning text (the reasoning stays one click away once the step is done);
   - `off`: one plain phase word, no motion and no thread while working; the answer ends with the folded line, which still opens.
   VS Code's own "reduce motion" choice is honoured in every mode: check first what VS Code 1.148 gives a webview for it (lessons 17 and 38: measured on the real editor, never assumed), and the `prefers-reduced-motion` media query at least.
6. **Nothing of the display reaches the model or weighs on the panel:** a test checks that the request body is byte-identical whatever the setting and whatever is folded or open; the webview redraws only the open answer's newest node while it streams (not the whole conversation); a conversation of 100 steps stays smooth (a test of the drawn nodes' count; the human test's screenshot).
7. Tests (the webview's layout and scroll tests extended, D-048; the language and privacy guards on every new text: no file content in a log), version 0.12.0, `README.md` (the setting), `AGENTS.md` and `docs/SESSION/COMMON-RULES.md` identifier tables (the setting), `docs/ARCHITECTURE.md`, decisions, lessons, `docs/human-tests/P2s-living-answer.md`, then align `SESSION-P2e-desktop-bridge.md` (COMMON-RULES section 9).

## Open questions (ask at the start, recommended option first)

1. **The words.** Recommended: plain, informative words, one per phase (thinking, writing, reading, searching...), the variety coming from the tool's target shown beside the word. Alternative: a small rotating set of livelier words for the long phases (thinking, waiting), as the reference does.
2. **The default display.** Recommended: `full`. Alternative: `reduced`.
3. **The thread once the answer has ended.** Recommended: folded into one line that opens on a click. Alternative: left open.

## Done means

- The three modes work as described, applied live; the request body does not depend on them (test).
- The end of the conversation is never hidden (D-048, `test/webview-scroll.test.ts` extended).
- The human test passed on the owner's VS Code with a long real task (screenshots in the three modes) and its run record is written. Tooltips and other cosmetic details are not tested (lesson 34): the display is this lot's function, its words and its thread are.

## Files this lot may change or create

`media/panel.js`, `media/panel.css`, `src/protocol.ts`, `src/session.ts`, `src/messages.ts`, `src/render.ts`, `src/conversation.ts` and `src/history.ts` (an optional per-step time only), `src/extension.ts` (reading the setting and its changes), `package.json` (the setting), new tests, `README.md`, `AGENTS.md` and `docs/SESSION/COMMON-RULES.md` (their identifier tables only), `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/human-tests/P2s-living-answer.md`, `docs/SESSION/PLAN-EXTENSION.md`, the next prompts. **Untouchable:** `src/transport.ts`, `src/sse.ts`, `src/chat.ts`, `src/client.ts`, `src/discovery.ts`, `src/platform.ts`, `src/keys.ts`, `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SPIKE-FINDINGS.md`, the earlier run records, `test/guards.test.ts`, `test/support/pki.ts`.

## Server

Nothing new. The human test runs a long task on `coder-medium` (the catalogue's name for `gpt-oss:20b`: the owner asked in P2r that the catalogue's names be used, D-053 (10)) on the shared Mac server (0.1.15 from P2r on), in **Edit automatically** on a throw-away copy of a project (P2t), so that it runs without the owner's clicks: warn the owner first (COMMON-RULES section 7).

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
