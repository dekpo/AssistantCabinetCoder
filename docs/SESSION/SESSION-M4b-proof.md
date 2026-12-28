# Lot M4b: "verified" only on a proof that looks at the requirement, M4's human test, one night measure

> **Written on 28 December 2026 (D-141), after the owner's decisions of that morning.** Launch in a new chat tab, on the Windows PC, on the branch `feat/m4-orchestrator` (the owner has committed and pushed the night's work first). Read `AGENTS.md`, `docs/HUMAN-TESTS-PROTOCOL.md`, `docs/LESSONS.md` (all of it; 189 to 194 are the night's), D-139 point 12, D-140 and D-141 in `docs/DECISIONS.md`, `src/verify.ts` whole, `docs/human-tests/M4-orchestrator.md`.

**What the night leaves** (D-139 point 12, D-140 point 11):

- The engine called **verified** what was not done, three ways: a requirement asking for an absence (fixed, lesson 193, `verify.asksAbsence`); a requirement of new code on "the project's tests pass and its own files changed" while those tests never call the new code (lesson 194); a requirement of documentation on "its file changed" while the old word was still in it.
- The test lock has a way out (lesson 192). Rule (c) still failed on a few tasks of 38 to 45 for each model: the test step and the mission's split cost the weaker runs more than they give back.
- Version 1.5.0, 2 739 tests, the package built, the human test walked by the agent but not yet by the owner.

Branch: `feat/m4-orchestrator` (no new branch: D-141 point 2). Version **1.5.1**. Next free decision **D-142**, lesson **195**, bench task **55**.

## Tasks

1. **The proof (D-141 point 1),** in `verify.verdictOf` and wherever the card or the gate reads it: a requirement of code is verified only by "fails before, passes after", or by a test file written in that requirement's own work whose run passed after its last edit; otherwise it stays **implemented** and its line says the suite passes (a text in `src/messages.ts`). A requirement of documentation is never verified by a changed file alone. Write first the tests of the night's three wrong verdicts (each fails before the change). Then change, one by one, the expectations of the existing tests D-141 names, each named in the decision with its reason; no other existing test changes. The stub's `agent-orchestrator` writes no test, so its requirements end **implemented**: the gate says "unverified" when nothing fails; the human test's expected lines change accordingly.
2. **Check the server's 0.3.1** against the contract (`docs/IDE-CONTRACT.md` is vendored: read only; the known guard "byte-identical to the server's copy" stays as it is): `real-check --tasks 50,51,52,53,54` scores as expected; one task with `coder-medium` answers.
3. **The full suite, lint, format, the package 1.5.1,** installed again in `C:\Users\elise\m4-test` (the profile and the project `mission` are ready; make the project fresh).
4. **The agent's walk of M4's human test** again (lesson 147), on the package, then **the owner's steps, one step per message**, with the text to paste written in full in the message that asks it; the run record in `docs/human-tests/M4-orchestrator.md`.
5. **The rule of the night measure** written in D-142 before any run (D-141 point 3: (a) the hard line read by hand against the scorer's ids; (b) not under 72.2 %; (c) no model loses more than one run of five on tasks 38 to 45 against M0; (d) median time under three times M0's).
6. **Give the owner the git commands** of the lot (one `feat:` or `fix:` for the proof, one `docs:` for the records), then **ask her which night** the measure runs. Do not start it before her word.
7. **The night measure** (its own session file, `docs/SESSION/SESSION-M4b-night.md`, written by this lot for the night she chooses): `--arm full`, from a copy of `out/`, `coder-medium` and `cabinet-xxl` on tasks 50 to 54 and 38 to 45, five runs; `coder-large` on tasks 38, 42 and 54, five runs; about 4 hours; it must end before 08:00 and stops at once if she needs the server; a progress line in the night log every 30 minutes.

## Done means

The three wrong verdicts covered by tests; the owner's human test passed; the git commands given; the night file written; `docs/SESSION/SESSION-M5-measure.md` aligned; the cleanup (D-079). Then, after the night: the table and the verdict in D-142, and the merge into `develop` only if the rule holds.
