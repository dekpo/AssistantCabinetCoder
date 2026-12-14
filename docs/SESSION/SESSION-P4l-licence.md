# Lot P4l: the server without a valid licence, said in plain words

> **Written on 14 December 2026 at the end of Lot P4i (D-072), from the code of `feat/p4i-image-viewer` and from the server's documents read that day, read only:** `docs/handoffs/CODER-PROMPT-licence.md`, `docs/IDE-CONTRACT.md` and `docs/CONTRACT.md`, built by its lot 69 and merged into its `develop` on 13 December 2026 (`34cd470`). This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French (the question dialog too, lessons 44 and 47); every file stays English.
>
> **The first message to the owner holds, in this order:** the task list (at most eight lines, an estimate each); every question to another project still unanswered (lesson 57); the open questions below, recommended option first; every exception to an existing test, found by the search of lessons 30, 33, 65 and 72, all at once.

Branch: `feat/p4l-licence`, from `develop` with **P4i** merged (`git log --oneline -12 develop`; if it is missing, stop and tell the owner). Base of every `git diff --stat`: `develop`. Version: **0.27.0** if P5b (0.25.0) and P5c (0.26.0) are merged, else the next free minor after `develop`'s. The named exceptions are the version in `test/manifest.test.ts` and the package name in the README. Baseline: the count on `develop` at the start (**1 599 once P5c is merged**, 1 545 without it: run the suite and write down what it says). P5b and P5c changed nothing of the request or of the codes; a refused request leaves no command running, and an edit accepted before the refusal stays applied, with its Undo. Since P5c the panel has a line of the changed files above the composer (`ViewState.files`): it stays after a refusal. The next free numbers are **D-076** and lesson **90**. Read lesson 89 before writing the steps of the human test. Estimate: **about 2 hours**, then the owner's test (about **10 minutes**).

**The calendar:** planned on 17 December 2026; P5b and P5c were both built and tested on 14 December, so it can start as soon as P5c is merged. The release needs it. Sales open on 24 December.

## Goal and why

The extension is free and has no licence of its own: it depends on the server's. From the version that checks it, a server without a valid licence refuses every new request to the models. Today the panel does not know that code and shows the general sentence of `unexpected_response`: the user would think the extension is broken. With this lot they read what happened and who can act, and lose nothing of what they wrote.

## What the server answers (read on 14 December 2026; read it again first, lessons 40 and 43)

```bash
git -C /Users/ydekpo/Documents/CURSOR/AssistantCabinetServer log --oneline -8 --all --decorate
git -C /Users/ydekpo/Documents/CURSOR/AssistantCabinetServer show develop:docs/handoffs/CODER-PROMPT-licence.md
git -C /Users/ydekpo/Documents/CURSOR/AssistantCabinetServer show develop:docs/IDE-CONTRACT.md
```

The contract (`docs/IDE-CONTRACT.md`, section 3, **Errors**) wins over the prompt and over this file. The server's prompt still says "merged into `develop` after 18 December": it was merged on the 13th. No package carries it before 20 December.

- **HTTP 402** on `POST /ide/v1/chat/completions` and `POST /ide/v1/files/analyze`, before the line and before any stream; never inside a stream. An answer already begun goes to its end. (The panel never calls `files/analyze`.)

```json
{"error": {"code": "licence_required", "message": "licence_required", "data": {"reason": "ended", "valid_until": 1799661600}}}
```

- `data.reason`: `missing` (never activated), `ended`, `released` (the licence serves another server now), `invalid`, `this_computer_only` (the licence has no shared server and this editor runs on another computer). **An unknown word is the general case.**
- `data.valid_until`: Unix seconds, UTC, there whenever the server holds a verified licence. **With `this_computer_only` it is in the future: never read it as an end.**
- `GET /ide/v1/models`, `/status`, `/agents` and `/health` stay open.
- `features.licence: true` in `GET /ide/v1/models` says that the server checks its licence, not that the licence is good. `GET /health` has `licence` (`usable`, `reason`, `state`, `warn_from`, `valid_until`).

## State at the start (read in the code on 14 December 2026; read it again)

- **The code is dropped:** `codes.CONTRACT_ERROR_CODES` does not hold it, so `codeFromEnvelope` returns nothing and `client.failureFromResponse` answers `unexpected_response`.
- **The reasons have a closed list of another kind:** `codes.FAILURE_REASONS` (`provider_error`, `empty_answer`), used by `reasonFrom`, `CabinetError.reason`, `conversation.AssistantTurn.failure`, `history` (read strictly) and the log's `failure=`. `OverflowNumbers` and `BusyNumbers` show how a code brings numbers of its own.
- **Nothing sends it again:** `session.resendKind` answers `never` for any code outside `RESENT_CODES` and `RECONNECT_CODES`, and `canGoOn` offers no Continue. To be proved by a test, in the middle of the agent's loop too.
- **The queue goes by itself** at the end of an answer, a failed one included (`session.sendQueued`, D-068). After this refusal, messages queued meanwhile would leave as one more request, refused in the same second.
- **A summary and a hand-over are requests too** (`session.sendInLine`): the refusal may reach them first.
- **The sentences** are in `src/messages.ts`: `CODE_MESSAGES` (one per code, a test compares them with `MACHINE_CODES`), `describeFailure`.
- **The stub** refuses with any code by `[stub:refuse:<code>]` (`REFUSAL_STATUS` in `test/stub-gateway/stub.ts`).

## Tasks

1. **The code, its reason and its date:** `licence_required` known, the five reasons, an unknown word read as the general case, the date kept only when it is a sound number. Saved with the answer (format 2 unchanged, an optional field read strictly), so the sentence is the same after a reload.
2. **The sentences**, in English like every sentence of the extension, each saying who can act: one per reason. The date written in the user's own format; `ended` without a date has a sentence that stands without it; `this_computer_only` never shows its date. Never "key needed", never "no model". The server's proposals are in its prompt, section 2; the wording is ours.
3. **Never sent again by itself**, in the agent's loop, a summary and a hand-over included; no pause, no Continue. The conversation, the message and the steps already done stay. The queue: see the open question.
4. **The model list stays shown** and the panel stays usable: the next message the user sends is sent, and works as soon as the licence is back, without a reload.
5. **The log** holds the code and the reason only, never the date.
6. **The tests**, in new files: each reason, an unknown one, with and without the date, a date that is not sound; before the first step, in the middle of the loop, in a summary; two tabs; the queue; the saved conversation; the log. The stub extended additively.
7. **The human test** (`docs/human-tests/P4l-licence.md`, about 10 minutes, against the stub; see the open question for a real server).
8. **The handoff:** the decision and the lessons (next free numbers), README (the troubleshooting part), `docs/ARCHITECTURE.md`, the identifier tables, `docs/SESSION/PLAN-EXTENSION.md`, `docs/SESSION/SESSION-P4b-release.md` aligned, and a new section in `docs/handoffs/SERVER.md` (after 25, or the next free): the version that carries it, what was worded otherwise, any field missing.

**Not asked, not built:** entering an activation code in the panel, a request to the licence service (the panel speaks to the configured server only), a warning before the end date.

## The contract's copy

`test/guards.test.ts` compares our `docs/IDE-CONTRACT.md` with the server's file **as its folder shows it**. It turned red on 13 December, when the server merged its lot 69; the owner was given the copy to make right after the merge of P4i. **Check at the start that it is green.** If it is red, read what differs (`diff docs/IDE-CONTRACT.md ../AssistantCabinetServer/docs/IDE-CONTRACT.md`), say it to the owner and give the copy as a command, in full; never edit the test, never copy the file yourself.

## Open questions (ask at the start, recommended option first)

1. **The messages queued while the agent worked**, when the refusal comes. Recommended: they stay in the queue, unsent, and go with the next message the user sends. Alternative: they go as today, and are refused at once too.
2. **The proof on a real server.** The server project keeps a server in test mode on this Mac (`/Users/ydekpo/server-licence-test`, port 1978, a stand-in engine, no model loaded; the running server is not touched). It was activated on 13 December, so showing a refusal depends on the server project. Recommended: the stub for this lot, then one look at that server in the release's test, prepared by the server project. Alternative: wait for it here.

## Files this lot may change or create

`src/codes.ts`, `src/client.ts`, `src/chat.ts`, `src/conversation.ts`, `src/history.ts`, `src/session.ts`, `src/messages.ts`, `src/log.ts`, `test/stub-gateway/stub.ts` (additive), new tests, `package.json`, `test/manifest.test.ts` (version), `README.md`, `AGENTS.md` and `docs/SESSION/COMMON-RULES.md` (their identifier tables only), `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/handoffs/SERVER.md`, `docs/SESSION/PLAN-EXTENSION.md`, `docs/SESSION/SESSION-P4b-release.md`, `docs/human-tests/P4l-licence.md`. **Untouchable:** `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SPIKE-FINDINGS.md`, the earlier run records, `test/guards.test.ts`, `test/support/pki.ts`, the folder `/Users/ydekpo/server-licence-test`, and everything in `../AssistantCabinetServer` and `../AssistantCabinetDesktop`.

## Done means

Every task built and tested; the untouchable paths unchanged (`git diff --stat develop -- <them>` empty, pasted); the full suite, `npm run lint` and `npm run format` clean once at the end; the human test passed and its run record written; the handoff written; the git commands given to the owner, never run, with no attribution.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
