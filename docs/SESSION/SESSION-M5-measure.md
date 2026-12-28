# Lot M5: the measure of P0, the human test, the release

> **Written on 26 December 2026 (D-134), to be aligned by M4 at its end.** Read `docs/MISSION-PLAN.md` whole, `AGENTS.md`, `docs/SESSION/COMMON-RULES.md`, `docs/LESSONS.md`, M0's decision (the rule of P0, written before any build), the decisions of M1 to M4, and `docs/human-tests/P4b-release.md` section 4 (how a release is published).

Branch: `feat/m5-measure`, from `develop` after M4's merge. Version: decided with the owner at the start (2.0.0 recommended: the way the agent works has changed). Estimate: half a day of the Mac's server for the sitting, the human test on the PC and the Mac, then the publication.

## Tasks

1. **The sitting:** tasks 50 to 54 and 38 to 45, `coder-medium`, `coder-large`, `cabinet-xxl`, five runs, `--mode edit --commands on --rename off`, from a copy of `out/` with `NODE_PATH` set, `real-check --tasks 50,51,52,53,54` first. Every false claim read by hand, and every verified requirement read by hand against the scorer's ids (the line keeps them since M4: `missionRequirements`).
   - **Aligned by M4 (28 December 2026): the bench has no `claims` arm.** Its arms are `off`, `ledger`, `verify` and `full`, and M1's claims check has no option: it runs in every arm, `off` included. So `off` today is "claims only"; M0's own figures (measured before M1) stay the baseline without anything, and are not measured again. The sitting is therefore `off`, `ledger`, `full` (and `verify` only if the owner wants M3's step again: M3's measure of 28 December is in D-139 point 12, M4's in D-140 point 11).
   - **Before M5 (28 December 2026):** M3's and M4's rules are not met (D-139 point 12, D-140 point 11): the engine called verified what was not done, through its proof "the tests pass and the files changed" (lesson 194). The owner decided the same morning (D-141): the proof is changed in Lot M4b (`docs/SESSION/SESSION-M4b-proof.md`) and one night measure with `--arm full` replaces M3's and M4's; M5 begins only after that measure meets its rule; their lines are in `C:\Users\elise\m3-measure\` and `C:\Users\elise\m4-measure\` until then.
   - Measured durations to plan the sitting (28 December 2026): coder-medium about 1 to 2 minutes a run, coder-large about 4 minutes, cabinet-xxl: see D-139 point 12. Three arms of 65 runs for three models is more than a night: the owner chooses the arms and the models at the start, or the sitting is split over several nights (her memory: server sittings block her work).
2. **The rule of P0** (M0's decision) applied as written: false claims zero; requirements met up at least 15 points; no model loses more than one run of five on tasks 38 to 45; time under three times. A P0 that fails the first line is not released; what fails another is said to the owner with a recommendation.
3. **The human test** on the PC and the Mac, every step written from the captured window (lesson 168): a real mission of the owner's choice in a real project; the approval; a blocked requirement and its evidence; a Stop; a reload in the middle; a rewind; a false claim made on purpose and its line.
4. **The release** as 1.0.0 and 1.1.0: the package built once (lesson 167), its SHA-256 and `publish.yml` shown whole, the owner's yes, her commit, tag and release, both stores checked.
5. **For P1:** the models' measured profiles and the route by kind of task written in `docs/handoffs/SERVER.md` (never changed from here); the next lots proposed to the owner from the plan's section 7, each with its measure first.

## Done means

The table of the four arms; the rule's verdict; the human test passed; the release published with the SHA-256 the owner said yes to; the decision and lessons; `docs/SESSION/SESSION-P9b-web-with-desktop.md` aligned to come next; cleanup; the owner's merges.
