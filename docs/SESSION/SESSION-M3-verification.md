# Lot M3: the verification engine

> **Written on 26 December 2026 (D-134), to be aligned by M2 at its end.** Read `docs/MISSION-PLAN.md` (sections 3, 3.4 and 4 "M3"), `AGENTS.md`, `docs/SESSION/COMMON-RULES.md`, `docs/LESSONS.md`, `docs/COMMANDS-DESIGN.md`, D-073, D-074, D-091 (commands, their rules and the background), D-092 (P8a's report), D-067 (the editor's problems), `docs/SECURITY.md`.

Branch: `feat/m3-verification`, from `develop` after M2's merge. Version **1.4.0**. Estimate: one and a half days, then the human test (about 30 minutes on the PC, Windows PowerShell and Git Bash).

## Tasks

1. **The project's profile** (`src/verify.ts`, pure reading): `package.json` scripts (with P8a's `parseScripts`), `pyproject.toml`, `composer.json`, `Cargo.toml`, `go.mod`, a `Makefile`'s targets, as the plan lists. **Never invented:** nothing found is `impossible` with its reason. A test for each manifest, and for each absent one.
2. **The plan of checks** for a requirement, chosen by the engine (the model proposes, the engine decides).
3. **The runs** through the existing `CommandRunner` in the visible terminal: **without a click in Accept edits and Auto when VS Code trusts the folder** (D-134; an untrusted folder asks; every other command keeps `judgeCommand`'s rules); bounded by `COMMAND_TIME_LIMIT_MS`; the six outcomes kept apart; an end not seen is never `passed`.
4. **Fails before, passes after** (`test_first`): the test step (edits limited to test files), its run must fail; the implementation step (those test files refused), its run must pass. A test for each order and each failure.
5. **Tests changed** during an implementation step: shown, and the evidence marked as not standing alone.
6. **The baseline** before the first change, and regressions counted against it.
7. **The problems** (`problems_clean`) and **the scope** (files changed outside the mission, listed).
8. **The evidence** saved in the ledger (M2) and shown on the card, one line each; `verified` set here only.
9. **`docs/SECURITY.md`** gains the new path (a project's script run without a click) and its guard (Workspace Trust, exact commands only), with a test of the guard.
10. **The measure:** tasks 50 to 54 with `--arm verify` (M1, M2, M3), against M2. The rule, written before the runs, in the decision.

## Done means

As every lot: tests, the full suite, lint and format, the decision and lessons, the human test `docs/human-tests/M3-verification.md` (a project whose test fails before and passes after, a project with no test command, an untrusted folder that asks, a stopped run shown as interrupted), the measure's table, `SESSION-M4-orchestrator.md` aligned, cleanup, git commands.
