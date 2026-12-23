# Lot P2w: the window never blocks the work

> **Status: written on 2 December 2026, at the end of Lot P2s, from the owner's words after the human test (D-056).** This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French; every file stays English. Open with the task list, ask the open questions at once (after the search for pinned values of lessons 30 and 33), measure before building (lesson 17).
>
> **Read first:** `docs/PRODUCT-VISION.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`, `docs/DECISIONS.md` (D-040, D-046, D-050, D-053, **D-055 (12) to (14), D-056**), `docs/LESSONS.md` (all; **lesson 51 above all**, then 17, 30, 33, 36, 37, 40, 43, 50 and 52), `docs/ARCHITECTURE.md` ("The window budget of the agent loop", "Memory, summary and Continue", "Reasoning and work without the user"), the run record of `docs/human-tests/P2s-living-answer.md` (Part 4 and "Defects found", item 4).

Branch: `feat/p2w-window`, from `develop` once `feat/p2s-living-answer` is merged into it (check `git log --oneline -3 develop`; if the merge is missing, stop and tell the owner). Base of every `git diff --stat`: `develop`. Version **0.13.0** (from 0.12.0; `test/manifest.test.ts` and the README's status line carry the version: ask for the named exception at the start). Baseline: **738 tests** at the end of P2s, of which the contract guard fails until the owner has copied the server's `docs/IDE-CONTRACT.md` over (D-055 (14): ask whether it is done, and if not, say the guard is the one expected red; never copy it yourself unless the owner asks). Estimate: 6 hours of agent work, then the owner's test (about 20 minutes).

## Goal

**The window never ends the user's work.** The owner's words (2 December 2026): the overflow "must never happen in production; the agent's work is incomplete and the session is blocked; unacceptable for a product of this type, and on a machine with 128 GB of unified memory". Whatever a model writes, whatever the conversation holds, the agent goes on and finishes, with a window of 32 768 tokens as well as with a larger one (the server's own command can raise `coder-medium` up to 131 072: that is the owner's lever on the server and never a substitute for this lot).

**The owner's ambition for this lot (D-056 (4)):** small windows are the design case. Do everything software engineering allows to get the best results from a 32 768-token window (and smaller): compact the conversation regularly and before it is needed, not only at the edge; when a task is too large for one window, **propose a plan that splits it into parts**, each runnable in its own conversation tab with a hand-over; know each catalogue model's behaviour in our environment by measure (how much it writes into a call, how it reacts to a masked argument, to a summary, to a hand-over). Add these to the task list and ask the owner which go in this lot and which in a later one.

## What happened (measured on 2 December 2026, in the saved conversation and the log of the P2s test)

- Conversation of four messages with `coder-medium` (window 32 768), the fourth in Edit automatically: "in the three shortest files add a one-line comment at the top". 16 steps, 9 min 52 s.
- At step 15 and 16 the model wrote a **whole file** into the arguments of `propose_edit` (`old_text` and `new_text`: 20 371 and 40 781 characters; 5 746 and 11 512 completion tokens; 106 s and 222 s), both refused (`invalid_arguments`, `text_not_found`).
- Step 17: the loop summarised the first 13 steps (`steps_summary=13`), then the engine answered **413 `context_too_large`**: "about 36 357 tokens for a window of 32 768". The request limit the loop keeps is 58 982 characters; the two calls' arguments alone are 61 152. The log shows **no second request after the 413**: find out why the overflow retry of `sendStep` did not go on (it should summarise once more and send again; check `overflowRetried`, `result.overflow?.kind`, `keepWithinWindow` returning at once when there is nothing left to summarise) before changing anything.
- The panel ended the answer on the red sentence "The conversation is too long for this model... Start a new chat or attach less" with the work unfinished and the next message blocked in practice.
- Why the budget could not help: `maskedAgentRequest`/`maskToFit` mask old tool **results**; `summariseSteps` summarises old steps but `stepsSummaryCut` keeps the newest steps whole; **nothing shrinks the arguments of a call already made**, nor the reasoning given back, nor a single huge step.

## Facts this lot starts from (to check against the code)

- `src/session.ts`: `requestLimitChars` (below 90 % of 2 characters per token and 60 % of the window at the measured ratio), `sendStep` (build, `keepWithinWindow`, the overflow retry with `OVERFLOW_MARGIN` and the ratio re-measured from the engine's own numbers), `summaryWanted`, `summariseSteps`, `stepResultLimitChars` (a step's results share two results' worth of the window), `MAX_CALLS_PER_STEP` 8.
- `src/conversation.ts`: `maskedAgentRequest`, `maskToFit`, `roundCount`, `requestChars`, the shape of a step (`ToolRound`, `ToolStep.arguments` is the model's JSON text), the reasoning given back (`shape.reasoning`).
- `src/tools.ts`: how `propose_edit` validates its arguments (`invalid_arguments`, `text_not_found`, `plan_mode`, the safety check of `modes.editRisk` with `MAX_REMOVED_LINES` 50).
- `src/summary.ts`: the summary of earlier messages and of the open answer's first steps (`steps_summary=` in the log).
- The server (read only, never changed): `context_too_large` carries `estimated_tokens` and `context_window` (`codes.overflowFrom`); the server's guard counts characters / 2; since its Lot 57 it adds one short system message for `coder-*` aliases (a few tokens).
- The bench (`test/bench/`) reads `/health` before and after each sitting (lessons 40 and 43).

## Tasks (to confirm with the owner)

1. **Before any edit:** the baseline run; the search for pinned values (lessons 30 and 33): every constant and function named above, `invalid_arguments`, `text_not_found`, `repeated_call`, `too_many_calls`, `stepsSummary`, `overflow`. Reproduce the failure with the stub: a scripted model that writes 40 000 characters into `propose_edit` (and into a plain text answer) twice in a row in a conversation of several messages; keep it as a failing test first.
2. **Understand why the overflow retry stopped** (see above) and fix it as part of the ladder, not alone.
3. **Mask the arguments of earlier calls like their results:** for every step older than the newest, the text arguments of `propose_edit` (and any call whose arguments are large) are replaced in the request by a short marker with the path and the size (`[edit text of N characters left out]`); a failed or refused edit never keeps its text; the saved conversation keeps everything (the display and Undo are unchanged); what the model reads is the only thing that shrinks. The request must stay valid for the engine (the call keeps its name, its id and valid JSON arguments).
4. **Refuse a call out of proportion before it runs:** a `propose_edit` whose arguments exceed a bound (decided with the measure: a share of the window, never above what one step may hold) is refused with a result that tells the model to send a few lines around the change; the tool's description says it too (the system prompt and the tool list are fixed per mode: check the byte-for-byte tests of Manual and the cost of a longer description at every step). The model's output cannot be stopped from here; the next request must not carry it back whole.
5. **The ladder, in this order, each rung measured:** (a) mask the arguments of earlier calls; (b) drop the reasoning given back for the older steps; (c) mask old results (today); (d) summarise the open answer's older steps (today); (e) summarise the earlier messages (today); (f) **go on in a fresh window**: when the newest step itself does not fit with the system prompt, the memory and the tools, the answer's work so far (what was read, what was changed with the paths, what is left) is handed over in one short message and the loop goes on by itself, with a note in the answer ("continued in a fresh window"), never a user message and never a stop. A 413 climbs one rung and sends again, up to the last; it never ends the answer while a rung is left. The engine's number re-measures the ratio as today.
6. **A closed list of what a request holds** (lesson 51) with the way to shrink each part, written in `docs/ARCHITECTURE.md`; a test for each part: a scripted model writes the biggest thing it can into each part (call arguments, call results, reasoning, text, a message of the user near the limit, a memory file) and the answer must finish.
7. **The user's own message too large** (a paste of many thousand lines) stays an honest sentence before sending, but never blocks later messages: check that the next message works.
8. **The log and the panel:** codes and counts only (`rung=`, `args_masked=`, `fresh=`), the note under the answer in plain words (`src/messages.ts`); no code, no argument, no path in the log (a test with a secret).
9. **The bench:** a task that provokes big edits (several large files, Edit automatically) run on `coder-medium` and `gpt-oss:20b` before and after, on the shared Mac server only with the owner's go (lessons 40 and 43: version, model count and engine process before and after); use the catalogue's names (`coder-medium`, `coder-large`), never library names. Read the answers of a sitting before reporting numbers (lessons 39 and 48).
10. Version 0.13.0, `README.md`, `docs/ARCHITECTURE.md`, decisions, lessons, `docs/human-tests/P2w-window.md`, then align `SESSION-P2k-checkpoints.md` with what was built (COMMON-RULES section 9).

## Open questions (ask at the start, recommended option first)

1. **The bound of one call's arguments.** Recommended: a fixed share of the window (an eighth, so 4 096 tokens at 32 768), decided with the bench.
2. **What the hand-over of the last rung contains.** Recommended: the user's request, the list of paths read and changed with one line each, the last error if any, and what the model said was left, bounded to a tenth of the window.
3. **Should the panel say anything when a rung below the last is climbed?** Recommended: nothing for the arguments and the results (invisible), one quiet line for a summary (as today) and for the fresh window.

## Done means

- The reproduction of 2 December 2026 (a scripted model that writes 40 000 characters into one edit, twice) finishes its answer, with the real stub, with no red sentence; so does every case of the closed list (task 6).
- No request the loop sends can be refused as too large while a rung is left; a 413 climbs and sends again.
- Manual's requests are unchanged byte for byte where nothing was masked; the display, Undo and the saved format 2 are unchanged.
- The baseline tests all pass except the contract guard if the owner has not copied the contract; no existing test edited (the manifest test is the named exception); `npm run lint`, `npm run format` clean.
- The human test is written (the same throw-away project and a long conversation that ends with the big-edit task of 2 December: the answer must end with the work done and no red banner), with the owner's steps unhurried.

## Files this lot may change or create

`src/session.ts`, `src/conversation.ts`, `src/tools.ts`, `src/agent.ts`, `src/summary.ts`, `src/messages.ts`, `src/codes.ts` (additions only), `src/log.ts` (fields), `media/panel.js` and `media/panel.css` (the note only), `package.json` (version), the stub (additions only), new tests and `test/bench/`, `README.md`, `AGENTS.md` and `docs/SESSION/COMMON-RULES.md` (their identifier tables only), `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/human-tests/P2w-window.md`, `docs/SESSION/PLAN-EXTENSION.md`, the next prompts. **Untouchable:** `src/transport.ts`, `src/sse.ts`, `src/discovery.ts`, `src/platform.ts`, `src/keys.ts`, `src/chat.ts`, `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SPIKE-FINDINGS.md`, the earlier run records, `test/guards.test.ts`, `test/support/pki.ts`, and everything in the server and desktop projects.

## Server

Nothing is changed on the server. The owner may raise the model's window with the server's own command (`cabinet models context <model> <tokens>`, with `sudo` on macOS): say so in the report as an option, never run it.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
