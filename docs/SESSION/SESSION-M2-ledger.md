# Lot M2: the mission ledger

> **Written on 26 December 2026 (D-134), to be aligned by M1 at its end.** Read `docs/MISSION-PLAN.md` (sections 2, 3.2, 3.3, 3.4 and 4 "M2"), `AGENTS.md`, `docs/SESSION/COMMON-RULES.md`, `docs/LESSONS.md`, D-100 (the plan as a document), D-057 (the window never blocks, the hand-over), D-058 (checkpoints, fork and rewind).

Branch: `feat/m2-ledger`, from `develop` after M1's merge. Version **1.3.0**. Estimate: one and a half days, then the human test (about 30 minutes on the PC).

## Tasks

1. **`src/ledger.ts`** (pure): the data model of the plan's section 3.2 and its rules (never removed, `verified` never set by the model, `MAX_REQUIREMENTS` 30, bounded texts), each rule a test.
2. **The decomposition:** one request with strict JSON and its strict reader; malformed answer: one retry, then one requirement holding the whole request. A question gives no requirement and no mission.
3. **The coverage check:** the deterministic splitter (sentences and list items, English and French), each sentence covered or shown "not covered" with a one-click "make it a requirement".
4. **The approval** (D-134): from 3 requirements the ledger opens as P8f's plan document, with its comments, and **Start**; below 3 the mission starts at once. In Plan mode the plan is the ledger and **Carry out** starts it.
5. **The mission state** given to the model in every request of the mission and in P2w's hand-over (`MISSION_SHARE`), built from the ledger only; a test holds that a summary or a hand-over never loses a requirement.
6. **Saved** in `<id>.mission.json` by `store.ts` (`saveMission`, `loadMission`, `MISSION_FORMAT` 1); reload, fork and rewind tested.
7. **The card** in the panel (`ViewState.mission`): each requirement and its state; webview messages `missionApprove`, `missionEdit`, `missionDefer`, `missionShow`, validated by `protocol.ts`; keyboard and screen readers as P8j's rules.
8. **The measure:** tasks 50 to 54 with the ledger on (`--arm ledger`, M1 on too), against M0 and M1; the extra request's cost per message on tasks 38 to 45. The rule, written before the runs: omissions fall, and no model loses more than one run of five on tasks 38 to 45.

## Done means

As every lot: tests, the full suite, lint and format, the decision and lessons, the human test `docs/human-tests/M2-ledger.md` (a mission of four requirements approved in the real panel, a reload in the middle, a fork, a rewind), the measure's table, `SESSION-M3-verification.md` aligned, cleanup, git commands.
