# Lot M4: the orchestrator and the completion gate

> **Written on 26 December 2026 (D-134), to be aligned by M3 at its end.** Read `docs/MISSION-PLAN.md` (sections 3 and 4 "M4"), `AGENTS.md`, `docs/SESSION/COMMON-RULES.md`, `docs/LESSONS.md`, `src/agent.ts` whole, D-051 and D-053 (the loop goes on by itself), D-057 (the window), D-068 (the queue).

Branch: `feat/m4-orchestrator`, from `develop` after M3's merge. Version **1.5.0**. Estimate: two days, then the human test (about 40 minutes on the PC).

## Tasks

1. **`src/orchestrator.ts`** around the unchanged `runAgent`: one requirement at a time in dependency order, each a focused request (mission state and this requirement), `REQUIREMENT_STEPS` 30, a fresh window with P2w's hand-over when the window passes half.
2. **After each requirement:** its checks (M3); a failure goes back with its evidence for one more attempt (`MAX_ATTEMPTS` 2), then `blocked`; the others that do not depend on it go on.
3. **`finish_requirement`** (`implemented` or `blocked`, a sentence), offered only inside a mission step; a step that ends without it is read from its edits, else one nudge, then `blocked`. Under the role word `edit`; a role never removes it inside a mission.
4. **Forgotten and off-topic** noted on the card, as the plan says.
5. **The completion gate:** every `must` requirement verified, or blocked, deferred or unverified and said; work left and attempts left: one relaunch of what is missing (`MAX_MISSION_ATTEMPTS` 2); `MAX_MISSION_STEPS` 300; Stop at once.
6. **The final report** is the panel's, from the ledger, the model's short text under it; M1's claims check runs on that text.
7. **Undo, checkpoints, Rewind** unchanged and tested inside a mission; a message sent during the work joins the mission as a decision.
8. **Missions of 2 requirements or more only**; a single requirement runs as today with M1 to M3 around it.
9. **The measure:** tasks 50 to 54 with `--arm full`, against M3. The rule, written before the runs, in the decision.

## Done means

As every lot: tests (each budget, each attempt, the gate's verdicts, Stop, a reload in the middle of a mission), the full suite, lint and format, the decision and lessons, the human test `docs/human-tests/M4-orchestrator.md` (a real mission of five requirements, one made to fail, a Stop, a reload), the measure's table, `SESSION-M5-measure.md` aligned, cleanup, git commands.
