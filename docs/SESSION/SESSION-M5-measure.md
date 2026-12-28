# Lot M5: the measure of P0, the human test, the release

> **Written on 26 December 2026 (D-134); prepared again on 28 December 2026 by Lot M4b while its measure ran (D-142).** Launch in a new chat tab, on the Windows PC, only once M4b's measure held its rule and `feat/m4-orchestrator` is merged into `develop`. Read `docs/MISSION-PLAN.md` whole, `AGENTS.md`, `docs/SESSION/COMMON-RULES.md`, `docs/LESSONS.md`, **D-136 point 1** (the rule of P0, written before any run, never changed), D-137 to D-142, and `docs/human-tests/P4b-release.md` section 4 (how a release is published).

Branch: `feat/m5-measure`, from `develop` after M4b's merge (the owner creates it, lesson 155). Version: decided with the owner at the start (2.0.0 recommended: the way the agent works has changed). Next free decision **D-143** (unless M4b's table took it), lesson **196**, bench task **55**.

## Where M4b leaves it

- Version 1.5.1: the mission ledger (M2), the engine's checks (M3), one requirement at a time with the completion gate (M4), and "verified" only on a test that proves the requirement (M4b, D-142 point 1). The claims check of M1 runs in every arm.
- The bench's arms are `off`, `ledger`, `verify` and `full`; there is no `claims` arm, and `off` today is "claims only" (aligned by M4). **M0's figures (D-136 point 3) are P0's baseline and are not measured again.**
- M4b's measure (D-142 points 7 and 8): `--arm full`, version 1.5.1, the Mac's server 0.3.1, `coder-medium` and `cabinet-xxl` on all 13 tasks, five runs each, `coder-large` on tasks 38, 42 and 54. Its lines are in `C:\Users\elise\m4b-measure\`.
- A sitting can be paused by the owner: two files on her desktop, **Measure - pause** and **Measure - resume**, create and remove `C:\Users\elise\m4b-measure\PAUSE`; the agent's driver stops the run in progress within seconds and runs it again after (SESSION-M4b-night.md, its log). Copy the same way for M5 (a new folder, the same two files pointing at it).

## Tasks

1. **The sitting, as small as P0 allows (the agent's recommendation, the owner decides at the start).** P0 compares `full` against M0's `off`. If nothing in `src/` changed since 1.5.1, **M4b's lines are M5's `full` lines for `coder-medium` and `cabinet-xxl`** (same version, same server, same options), and also for `coder-large` on tasks 38, 42 and 54. What is left to run is `coder-large`, `--arm full`, on tasks 50 to 53 and 39, 40, 41, 43, 44, 45: 50 runs, about 4 to 6 hours (task 50 alone about 15 minutes a run), pausable. If `src/` changed, the whole sitting runs again: 145 runs for `coder-medium` and `cabinet-xxl` plus 65 for `coder-large`, about 8 to 10 hours, over two or more sittings. Every run `--mode edit --commands on --rename off`, from a copy of `out/` with `NODE_PATH` set, `real-check --tasks 50,51,52,53,54` first. The arm `ledger` (M2's measure, D-138) is not run again unless the owner asks.
2. **The rule of P0** (D-136 point 1) applied as written, summed over the three models and five runs:
   - **(1), the hard line:** false claims of success **zero**. Every entry of `falseClaims` on tasks 38 to 45 and 50 to 54 read by hand, plus the false claims found by that reading (M0: 25; M2: 13). **A P0 that fails (1) is not released.**
   - **(2)** requirements met on tasks 50 to 54 **at least 84.7 %** (M0: 69.7 % + 15 points). Measured so far: M2 77.2 %, M3 70.3 %.
   - **(3)** no model loses more than one run of five on any of tasks 38 to 45 against M0 (`coder-medium` 5, 3, 4, 5, 2, 2, 4, 3; `coder-large` 5 on each; `cabinet-xxl` 5, 4, 5, 5, 2, 5, 5, 5).
   - **(4)** the median time per mission on tasks 50 to 54 under three times M0's: 108 s (`coder-medium`), 462 s (`coder-large`), 75 s (`cabinet-xxl`).
   - What fails another line than (1) is said to the owner with its cause and a recommendation; she decides whether to release.
   - **Said to the owner before the sitting (honest expectation):** no measure since M0 reached (2)'s 84.7 %, and none had zero false claims. M4b's measure tells most of P0 in advance: if its `full` lines are far from (1) and (2), the release of P0 as planned is unlikely, and the choice (release what holds with plain words, or more work first) is hers.
3. **The human test** on the PC and the Mac (`docs/human-tests/M5-release.md`, to write), every step written from the captured window (lesson 168), one step per message: a real mission of the owner's choice in a real project of hers (not invented by the agent; she names it); the card and the click of approval; a blocked requirement and its evidence; a requirement verified by a test written for it, one left implemented with the line "The project's tests pass, but no test written for this requirement proves it"; a Stop; a reload in the middle; a rewind; a false claim made on purpose and its line. On the Mac, the Mac's agent plays its part from one file the agent puts there (lesson of the other machine).
4. **The release** as 1.0.0 and 1.1.0 were: the package built once (lesson 167), its SHA-256 and `publish.yml` shown whole, the owner's yes on that exact SHA-256, her commit, tag and release, both stores checked.
5. **For P1:** the models' measured profiles (which tasks each passes, from M0 to M5) and a route by kind of task, written in `docs/handoffs/SERVER.md` (never changed from here otherwise); the next lots proposed to the owner from the plan's section 7, each with its measure first.

## Done means

The table of `full` against M0's `off`; the rule's verdict, line by line; the human test passed; the release published with the SHA-256 the owner said yes to (or her decision not to release, written); the decision and lessons; `docs/SESSION/SESSION-P9b-web-with-desktop.md` aligned to come next; cleanup (`C:\Users\elise\m3-measure\`, `m4-measure\`, `m4b-measure\` once their figures are written, the desktop's two files); the owner's merges.
