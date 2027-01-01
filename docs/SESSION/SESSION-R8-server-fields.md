# Session R8: the server's fields (`also_first_for_gb`, the desktop application first), version 1.10.0

**To be launched by the owner in a new chat tab.** She ordered this lot on 1 January 2027, at the end of Lot R7 (D-152: `coder-compact` keeps its reasoning, nothing changed in the panel). Branch `feat/r8-server-fields`, created from `develop` after `feat/r7-compact-reasoning` is merged. Version 1.9.0 becomes **1.10.0**.

Read first, in this order: `AGENTS.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/PRODUCT-VISION.md`, `docs/DECISIONS.md` (D-064, D-070, D-119, D-121, D-147, D-152), `docs/LESSONS.md` (all; 180, 196, 200, 206 for this lot), `docs/ARCHITECTURE.md`, `docs/handoffs/SERVER.md` sections 36 to 38.2, and, read only, in the server project's `develop`: `docs/handoffs/CODER-EXTENSION.md` sections 22 to 24 and `docs/IDE-CONTRACT.md` (`git fetch` there first, lesson 182). The server project is never changed from here.

## Why this lot

Our section 37 promised the server that one version of ours reads `also_first_for_gb` and the two reasons of its section 22, **out before its packages that send them**: the versions installed today end a step with "The server is busy" on those reasons, and a mission stops (its 22.4). Section 38 moved that promise from 1.9.0 to 1.10.0.

## What was read on 1 January 2027, to check again on the day (lesson 198)

- **`also_first_for_gb` is built on the server** (its lot 80, D-198, packages 0.3.4) and is in its `docs/IDE-CONTRACT.md`, section 2: always present in `coding_range`, a list of whole numbers, ascending; `coder-compact` is `{8, 1, [16]}`, no alias holds `{16, 1}`. Its `default_model` already names the best model of the range the server serves (D-200): **our order, `default_model` first, needs no change** (its 24.4).
- **The two reasons are not built on the server**: its section 22 is a proposal our section 37.2 accepted, its 24.4 calls it another lot, and its contract on `develop` holds neither `desktop_first` nor `stopped_for_desktop`. Step 2 is therefore built from section 22's names, against the stub only.
- **The Mac AI server answered 0.3.3** at `/health` (21:16). Read it again: the human test of step 1 needs a server on 0.3.4, else the stub.
- **Our copy of the contract is behind the server's**: the guard "byte-identical to the server's copy" has failed since D-149 point 4. The owner said yes to its copy (answer 1 below).

## The owner's two answers, given on 1 January 2027 with the order of this lot (lesson 206)

Both were asked when this file was written, and **she said yes to both**: the lot starts without a question on them.

1. **`docs/IDE-CONTRACT.md` is copied whole from the server's `develop`** (`AGENTS.md`: never touched unless she asks; she asked). It carries 0.3.4's fields and makes the guard "byte-identical to the server's copy" pass again. Copy it after a `git fetch` there, and say in the decision the commit it was copied at.
2. **The version's line of `test/manifest.test.ts` (an existing test) is changed to 1.10.0**, that line and nothing else of the test.

Her yes covers these two and no other existing test. Searched on 1 January 2027, no other existing test has to change if the lot is built as below: `test/models.test.ts` holds `parseCodingRange({ profile_gb: 16, rank: 1 })` deep-equal to `{ profileGb: 16, rank: 1 }` and twenty menu entries of that shape, so **the new field is optional and absent when the list is missing or empty**; `test/phases.test.ts` reads `busyFrom` and `busyPause`. Search again before writing (`grep -rn "BUSY_REASONS\|busyFrom\|busyPause\|codingRange" test`), and stop and ask if another test would have to change.

## Step 1: `also_first_for_gb` (our section 37.1)

- `models.CodingRange.alsoFirstForGb` (optional; positive whole numbers, ascending, once each; a value that is not such a list is ignored and the mark stays valid without it).
- The menu (`modelMenu`) and the start model without a `default_model` (`startModel`, D-119): an alias counts as rank 1 in each class it lists, beside its own `profile_gb` and `rank`; **the menu shows the alias once**. Say in the decision what a person sees that differs (where `coder-compact` stands on a 16 GB server, what its line says), and write it in `README.md` if it is visible.
- The stub: a mode or an option that serves the range of the server's 24.1, so that the panel's walk shows it.
- Tests in a new file (`test/also-first.test.ts`), none of `test/models.test.ts` changed.

## Step 2: the desktop application first (our section 37.2, points a and b)

- `codes.BUSY_REASONS` gains `desktop_first` and `stopped_for_desktop`; `BusyNumbers` gains `retryAfterSeconds` (a missing or unreadable one counts as 5); `ServerFeatures.desktopFirst` (`features.desktop_first`), read and not required: the rule applies whether the flag is there or not.
- `session.sendInLine`: on either reason the same request is sent again after `retry_after_seconds` plus a random part, **with no limit of tries while the person does not press Stop**, never counted as a failure of the model nor as a retry (`MAX_RETRIES`, `BUSY_TIMEOUT_TRIES` do not apply).
- **After `stopped_for_desktop` in the middle of a stream, everything that step showed and kept is dropped** (text, reasoning, any whole tool call) before the request is sent again: nothing is shown twice, no call of a stopped step ever runs. `streamChat` already gives its tool calls only to an answer that ended complete; the new part is the half-shown text and reasoning of the living answer (P2s).
- The panel says it in its own words (`messages.SERVER_PANEL`): the desktop application is using the server, the step starts again by itself. A tab that waits so shows the status `line` (P4f).
- Log: the reason's word on the existing `call=chat` line (codes and counts only). The bench counts such a step apart from a failed one (a field of the line, and `docs/BENCH-TRACE-FORMAT.md` if the trace changes: its version stays 1 for an added field).
- The stub: scenarios that answer `desktop_first` (503, at once) then serve, and `stopped_for_desktop` in the stream after some text (the error event, then `data: [DONE]`, no `end` event), with `StubOptions` for the seconds, so that a human test leaves 20 to 30 seconds to see the line.
- **Not built:** `argument_errors` (our 37.2 c asked the server not to build it for us); `arguments_unreadable` is our wish, not in any contract: nothing is read of it until the server names it.
- Tests in new files (`test/desktop-first.test.ts`, `test/session-desktop-first.test.ts`, the page's in `test/webview-desktop-first.test.ts` if the page changes).

## End of lot

`docs/handoffs/SERVER.md` section 39: the version's number, what it reads, how it reads each field, and that it was built against the stub from section 22's names (so the server tells us if a name moves before its lot). The human test (`docs/human-tests/R8-server-fields.md`), walked by the agent first with each expected line checked against the code (lesson 200): the range on a 16 GB and a 64 GB list, the two reasons in the panel with the stub, unhurried steps only. `README.md`, `CHANGELOG` if the repository keeps one, `docs/ARCHITECTURE.md`, `AGENTS.md` (identifiers, commands: none expected; settings: none), decision D-153, lessons from 209. The full suite, `npm run lint`, `npm run format`. Everything put outside the repository removed and said; R7's traces (`C:\Users\elise\trials-measure\r7`) stay until the owner says otherwise. The git commands in full for the owner (Git Bash), given once, after the human test. Publishing 1.10.0 to the two stores is the owner's decision, asked at the end, with the reason to do it before the server's packages (its 22.4).
