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

## What M2 left for M3 (aligned on 27 December 2026, D-138)

- **The ledger is in place** (`src/ledger.ts`, `session.missionBefore`, `missionPart`, `missionAfter`): a mission per message with the tools, its requirements with `verification: []` and `evidence: []`, the rules already tested (`setRequirementState` refuses `verified` without an engine and a proof, `hasProof`, `addEvidence` bounded to `MAX_EVIDENCE`, `evidenceLine`). M3 fills `verification` and `evidence`, and is the only caller that may set `verified` (actor `engine`).
- **Where to hook the runs:** `missionAfter` ends a mission today (`implemented` from the applied edits, then `done` or `stopped`). The checks of a requirement belong between the last step and that end, and the baseline before the first step of a running mission (`missionBefore` is where a mission starts: on Start, Carry out, or at once below three requirements).
- **The mission state already carries each requirement's last evidence** (`Last check: ...`) and the card's Details show every evidence line (`ViewRequirement.shown.checks`): the text exists, the engine only has to write the evidence.
- **The bench's arm:** `--arm ledger` exists; add `verify` beside it in `test/bench/context-bench.ts` (the check at the start of the run refuses any other word). The played user clicks Start for three requirements or more.
- **The measure of M2** is D-138 points 13 and 14: rule (a) holds (omissions 57 to 39, requirements met 69.7% to 77.2%), (b) fails once (`coder-large` task 38, 3 of 5 against 5), (c) the list takes 42 to 56 seconds on `coder-large`. Its lines and answers were not kept (D-079): M3's measure runs its own sitting.
- **Step 0 of M3, before the verification engine** (D-138 point 15, the owner's direction of 27 December 2026: harder methods, the model made to go to the end): (1) the decomposition prompt keeps a constraint with the thing it constrains (no requirement "every field and button must have a label" of its own); (2) the mission state says which of a requirement's `files` do not exist yet, to be created; (3) the list request asks the lowest level of `models.choosableLevels` for the model, never the default. Each with a test; then task 38 for `coder-large`, five runs with `--arm ledger` (about 12 minutes of the server, the owner's go asked with that figure, lesson 183).
- **Next free numbers:** decision D-139, lesson 185, bench task 55.

## Done means

As every lot: tests, the full suite, lint and format, the decision and lessons, the human test `docs/human-tests/M3-verification.md` (a project whose test fails before and passes after, a project with no test command, an untrusted folder that asks, a stopped run shown as interrupted), the measure's table, `SESSION-M4-orchestrator.md` aligned, cleanup, git commands.
