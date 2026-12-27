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

## What M1 left for M2 (aligned on 26 December 2026, D-137)

- **The claims check is in place** (`src/claims.ts`, `session.loopWithClaims`): when an answer ends, its claims are held against the steps, the line goes under it, and in Accept edits and Auto it is sent back once. A mission's final answer goes through it as any answer. The ledger's own states (`verified` never set by the model) are the stronger form of the same rule: a requirement the panel did not see checked is not met, whatever the answer says.
- **What M1 cannot see, and the ledger can:** precise claims about the content of the work ("comprehensive tests", "all required routes", "every internal name") were missed by M1's measure (7 of the 25 FALSE of M0, D-137 point 6). A requirement written in the ledger and checked one by one is where they are caught: the measure of M2 should count them again.
- **A correction step is a step with no call whose `correction` the model reads as a user message** (`conversation.roundMessages`); the mission state of task 5 must be added to the request in the same way for that step too. `test/session-claims.test.ts` shows how to script a model for it; the stub's `agent-claims` goes on through a correction message.
- **Search the existing tests first** (lesson 180): the scripted closing texts (`DONE`, the stub's closing texts) and the counts of requests (`bodies.length`) that an extra request of the decomposition would change, and ask for every exception at once.
- **Next free numbers:** decision D-138, lesson 181, bench task 55. The kept answers of M0 were removed at the end of M1 (D-079): M2's measure runs the missions again.

## Done means

As every lot: tests, the full suite, lint and format, the decision and lessons, the human test `docs/human-tests/M2-ledger.md` (a mission of four requirements approved in the real panel, a reload in the middle, a fork, a rewind), the measure's table, `SESSION-M3-verification.md` aligned, cleanup, git commands.
