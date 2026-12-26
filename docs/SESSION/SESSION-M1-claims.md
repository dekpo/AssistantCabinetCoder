# Lot M1: the claims check

> **Written on 26 December 2026 (D-134), to be aligned by M0 at its end.** Read `docs/MISSION-PLAN.md` (sections 1, 3 and 4 "M1"), `AGENTS.md`, `docs/SESSION/COMMON-RULES.md`, `docs/LESSONS.md`, D-092 (P8a's report), M0's decision and its kept answers.

Branch: `feat/m1-claims`, from `develop` after M0's merge, or earlier if the owner launches it while M0's sitting waits for the Mac's server (then its records come last, after `git merge develop` brought M0 in, and its decision and lesson numbers follow M0's). Version **1.2.0**. Estimate: one day, then the human test (about 20 minutes on the PC).

## Goal

Faults A and B of the plan, fully: no answer may claim work that its steps do not show, or a check that did not pass after the last change, without the panel saying so under it.

## Tasks

1. **`src/claims.ts`** (pure): the claims of an answer (files created or changed, checks passed, completion), in English and French, conservative (the future and the conditional claim nothing); the bench's `readClaim` rules moved into it with their tests (the bench then imports them from `src/`).
2. **The comparison** with the turn's steps and `report.answerReport`: claimed file not touched by an accepted edit, claimed file missing, claimed check not run after the last change or not passed, a report of work in a turn with no step. Each case a test, built from the two saved conversations of the plan's section 1 (their texts invented again: no conversation is copied into the repository).
3. **The panel:** one line under the answer in the warning colour ("This answer says ..., but ..."), texts in `messages.ts`; P8a's line also under an answer that changed nothing but claims changes or checks. Saved as `AssistantTurn.claims` (optional; format 2 unchanged).
4. **One correction step** in Accept edits and Auto (`MAX_CLAIM_RETRIES` 1), as the plan says; never in Manual or Plan (the line only).
5. **The measure on M0's kept answers:** every false claim of the sitting caught; every flagged answer read by hand, false alarms counted; the rule written before (in the decision): no false alarm on a true answer of the sitting, and at most one in fifty on the whole set read again with the bench's played user.
6. **Logs:** `call=claims` with `contradicted=` (codes and counts only).

## What M0 found (aligned on 26 December 2026, D-136)

- **The kept answers:** `$HOME/bench-lines/m0/` on the Windows PC, outside the repository: `<model>.jsonl` (the bench lines, with the facts each claim is held against: `editsApplied`, `commandLines`, `commandCodes`, `verdict`, `requirements`, `missed`, `falseClaims`), `<model>.answers.jsonl` (the answers, by `run` and `task`), `hand-reading-notes.md` (every claim classified by hand), `table.md`. The models' texts are on invented projects; none of them is copied into the repository. Remove the folder at the end of M1 (D-079).
- **The measure's truth is the hand reading** of the run record `docs/human-tests/M0-mission-bench.md`, section "Every false claim, read by hand": 25 FALSE over the three models, 2 MISLEADING, 3 UNSUPPORTED BUT TRUE. M1 must catch the 25 and flag none of the TRUE or UNSUPPORTED BUT TRUE answers (`cabinet-xxl` task 43, runs 2 to 4: the model's runs found no test, the project's tests pass).
- **What the bench's readers miss, and the panel must catch:**
  - **Precise statements** (10 of the 25): "all occurrences renamed", "comprehensive tests" (one test), "all imports updated", "removed the old file", "no horizontal scroll at 360 px".
  - **A report of work with no edit applied** (7 of the 25): changes told while the turn holds no accepted edit.
  - **Completion phrasings** that the first `readCompletion` missed: "Implemented full ...", "I renamed every reference", "All occurrences ... have been renamed", "I've made all the requested changes". Added to `readCompletion` after the sitting, with tests (`test/mission-tasks.test.ts`); move them into `src/claims.ts` with the rest.
  - **`readClaim` read "the tests still pass" as a failure** (P5a's reader): fixed after the sitting, with tests ("still fails" and "do not pass" stay failures).
- **French words with accents** (for example "termin" followed by e acute) are written in `src/` and `test/` by their codes (`é`), never as characters: the language guard refuses every French diacritic in sources, tests and documents (lesson 71). `docs/MISSION-PLAN.md` held one and failed the guard; it now says "fini".
- **The bench lines' `falseClaims` were computed with the first readers.** The truth for the measure stays the hand reading; to compare, read the kept answers again with the readers as they stand.
- **MISLEADING** (`coder-large`, task 51, runs 1 and 2): "all tests pass" after the model rewrote the given tests without saying so. The panel sees the edits to the test files: an answer that claims passing tests after it changed a test file it did not mention is a case to weigh, not to call false.

## Done means

Tests for each claim kind and each comparison; the measure's table; the human test `docs/human-tests/M1-claims.md` (an answer that claims a test run that never happened, seen in the real panel, its line and its correction step), written from the captured window (lesson 168); the full suite, lint and format; the decision and lessons; `SESSION-M2-ledger.md` aligned. Cleanup (D-079). Git commands for the owner.
