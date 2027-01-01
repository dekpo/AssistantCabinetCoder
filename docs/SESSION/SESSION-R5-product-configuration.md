# Lot R5: the 8 GB models measured as the product runs them, then the fixes of R4 turned on

Version **1.8.0** in `develop` plus Lot R4's branch `feat/r4-small-models` once the owner merged it (D-149). This lot makes **1.9.0** if it turns a fix on in the panel; the server's fields promised for 1.9.0 in `docs/handoffs/SERVER.md` section 37 then move to 1.10.0 (write section 38).

Read first: `AGENTS.md`, `docs/PRODUCT-VISION.md`, D-143, D-148 and D-149 in `docs/DECISIONS.md`, lessons 140, 199, 201, 202 and 203, `docs/MODEL-PROFILES.md`. The owner is spoken to in French, in plain words; she is told every thirty minutes of a sitting what was measured and what it brings to the product.

## Why

Every figure of `coder-compact` and `coder-mini` since R3 was taken with `--profiles off`, which gives them the test-first step the product spares them (profile `careful`). R4 built seven switches, all off in the panel (D-149 points 10 and 12); two rounds say they lift `coder-compact` from 70 to 80 requirements met in a hundred and take the copied marker away from both models. The owner decides what ships on the figure of the product's own configuration.

## The night measure (Mac AI server, with the owner's leave, about five hours)

Rule written before the first run. Flags of R3 (`--mode edit --commands on --rename off --arm verify`, the 13 tasks 50 51 52 53 54 38 39 40 41 42 43 44 45) **with `--profiles on`**, traced, one run at a time, `GET /ide/v1/status` read before and "finished, the engine is empty" written after; each unit played once against the stub from the very copy (lesson 199).

1. Before: no `--step4` word, two rounds, `coder-compact` then `coder-mini`.
2. After: `--step4 tolerant,bounded,left-out,whole-file,timed-out,hand-over,step-reset`, two rounds, the same order.
3. If the night has room: `coder-xl`, one round before and one after with `--profiles on`, to see what `hand-over` and `step-reset` do to a model that works test first.

Kept, for each model: requirements met not under the before figure by more than 5 of 162, and the runs ended on `circles` or the step limit fall; no requirement wrongly verified, read by hand; the edits whose text is the marker counted in the traces (0 expected after). Every figure split by whether the change could reach it (lesson 201).

## Then, with the owner's yes

- Turn on in the panel what the measure keeps: 4b's ceiling, 4d, 4e, 4g for every model; 4f for the profile `careful` first (a field of `profiles.ModelProfile`, to be designed and asked), for `coder-xl` only if step 3 says so.
- A person then sees new things (a whole file replaced by one edit on its review, "not run again" on a command stopped twice): write them in `README.md` and in a human test.
- The next weaknesses of D-149 point 13 (3): a mission that ends with nothing changed after "I will ..."; a test that never ends, run again after each small edit. Read their traces first, build after.

## End of lot

Registers (decision D-150, lessons from 204, `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/MODEL-PROFILES.md`), the lines archived in `docs/measures/trials/`, everything put outside the repository removed and said, the git commands in full for the owner (Git Bash), the next session file aligned.
