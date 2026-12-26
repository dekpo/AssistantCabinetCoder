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

## Done means

Tests for each claim kind and each comparison; the measure's table; the human test `docs/human-tests/M1-claims.md` (an answer that claims a test run that never happened, seen in the real panel, its line and its correction step), written from the captured window (lesson 168); the full suite, lint and format; the decision and lessons; `SESSION-M2-ledger.md` aligned. Cleanup (D-079). Git commands for the owner.
