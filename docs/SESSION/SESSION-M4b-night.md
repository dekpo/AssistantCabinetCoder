# The night measure of Lot M4b: `--arm full` on the Mac's server, without the owner

> **Launch only on the night the owner named, in a new chat tab, on the Windows PC.** Written on 28 December 2026 at the end of Lot M4b's day (D-142), from D-141 point 3. The branch `feat/m4-orchestrator` carries version 1.5.1 with the new proof (D-142 point 1); the owner has committed it before launching this file.

The owner is asleep. **No question is put to her during the night, in any form.** She gave her go for this sitting alone, as this file names it. Where a doubt remains, take the recommended option, mark it **(chosen)** in D-142, and list it in the morning summary.

**Never end the turn while the sitting runs.** It runs in the background; look at it at least every 30 minutes with a short sleep or a check command, never by ending the turn. **It must end before 08:00** (the owner's day; lesson of M3's night, which ran until 09:05). **If the owner needs the server, stop at once**: the agent's own bench processes only, by their ids, and write the time and the runs done.

## Read first, once

`AGENTS.md`, `docs/SESSION/COMMON-RULES.md`, `docs/LESSONS.md` (189 to 195 at least), D-139 point 12, D-140 point 11, **D-141 and D-142 whole** in `docs/DECISIONS.md` (the rule is D-142 point 7; it is never changed), `docs/human-tests/M0-mission-bench.md` (how the mission bench is run and scored), the usage at the top of `test/bench/context-bench.ts`.

## The starting point

- Branch `feat/m4-orchestrator` (check with `git branch --show-current`; if it is another, do not touch the repository and stop: git is the owner's).
- Baseline: 2 750 tests, 2 737 pass, 12 skipped, 1 fail (the known guard "is byte-identical to the server's copy", never fixed here). Version 1.5.1. Next free decision **D-143**, lesson **196**, bench task **55**.
- The Mac's server `http://192.168.75.1:1975`, version 0.3.1 (checked on 28 December 2026, D-142 point 4). Before the first run: `curl -s -m 5 http://192.168.75.1:1975/ide/v1/status` must show the line empty, and the model list must hold `coder-medium`, `coder-large`, `cabinet-xxl`. **If it stops answering** (the Mac asleep), try again every 10 minutes; runs lost to it are run again, not counted. Never `git fetch` or anything else in the server's repositories.
- Nothing of the computer is changed during the night.

## The sitting (about 4 hours)

1. `npm run build`, then a copy of `out/` in the scratchpad, `NODE_PATH` set to the project's `node_modules` (lesson 141). `node <copy>/test/bench/real-check.js --tasks 50,51,52,53,54` first: the 25 projects must score as expected, else stop and write why.
2. The lines and the answers in `C:\Users\elise\m4b-measure\` (outside the repository; invented projects only, no key), one file per model, as M3's and M4's sittings did. One model at a time (the server takes one request at a time), in this order:
   - `coder-medium`, tasks 50 to 54 and 38 to 45, five runs each (65 runs, about 1 to 2 minutes a run);
   - `cabinet-xxl`, the same 65 runs (about 2 to 3 minutes a run);
   - `coder-large`, tasks 38, 42 and 54, five runs each (15 runs, about 4 minutes a run, longer on task 54).
   - Every run: `--arm full --mode edit --commands on --rename off`.
3. **At 07:30, whatever is left is not started:** the runs owed are written in D-142 with the reason, and the sitting ends before 08:00.
4. While it runs: no full suite, no package, nothing else that loads the PC (it would slow the bench's own commands and change (d)).
5. **A progress line in the night log below every 30 minutes:** the time, the runs done of 145, the server's state (`/ide/v1/status`), anything read.

## After the sitting

1. The table with `real-table.js`, as M2's and M3's: per model, the requirements met on tasks 50 to 54, tasks 38 to 45 per task against M0, the median time per mission, the gate's verdicts, verified / listed, the checks by outcome, the false claims read by hand.
2. **Rule (a) read by hand:** every run with a verified requirement, and every run whose gate is `verified`, against the scorer's ids (`missionRequirements`). Name each verified requirement and say whether the scorer met it.
3. The verdict of each line of D-142 point 7, written under point 8 of D-142 in English with the hours of the sitting; point 7 is not touched. **If (a) fails:** the lot's verdict is "failed"; read the run, write its cause; **no fix is made during the night** (a change of the proof is the owner's, D-141). A failure of (b), (c) or (d) is written with its cause.
4. Remove the copy of `out/`. Keep `C:\Users\elise\m4b-measure\` for the owner's morning; say so.
5. Align `docs/SESSION/SESSION-M5-measure.md` (what the night leaves, the next numbers).
6. The git commands for the owner, written after reading `git status` and `git log`, in full (Git Bash, `/c/Users/...`, chained with `&&`), no attribution: one `docs:` commit for the measure's records; **the merge into `develop` only if the four lines of the rule hold**: `git checkout develop && git merge --no-ff feat/m4-orchestrator && git push origin develop`; otherwise no merge, and the reason.
7. The last message, in French and short: the verdict of each line, what is owed and why, the commands.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.

## Night log entries

(written during the night)
