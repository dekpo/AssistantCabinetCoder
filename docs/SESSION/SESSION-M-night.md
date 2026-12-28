# The night of 27 to 28 December 2026: M3's measure, then Lot M4, without the owner

> **Ready to launch:** M3 is merged into `develop` (`18a8c05`, version 1.4.0) and the owner created the branch `feat/m4-orchestrator` from `develop` before going to bed. Written on 27 December 2026 at the end of M3, from **D-139 point 14** (the owner's words: the whole night is to be used, the measure then M4, without stopping, so that she sees the result in the morning).

The owner is asleep. **No question is put to her during the night, in any form** (no question tool, no "shall I", no waiting for an answer, no message that ends the turn to ask). She gave her go in advance for every server sitting this file names. Where a doubt remains, take the recommended option, mark it **(chosen)** in the lot's decision, and list it in the morning file so that she can undo it.

**Never end the turn while work remains.** A bench sitting runs in the background; while it runs, keep working (part 2 below) and look at it at least every 30 minutes, with a short sleep or a check command, never by ending the turn. Ending the turn ends the night: nobody will start it again before the morning. **There is no time limit** (the owner, 27 December 2026: "do EVERYTHING, to the end"): the turn ends only once everything below is done, part 1, all of M4, its measure and the agent's walk of its human test, and "At the end of the night" is written, even if that is late in the morning or later. The only work left for the owner is what needs her: her own steps of the human tests, and git.

## Read first, once

`AGENTS.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/PRODUCT-VISION.md`, `docs/MISSION-PLAN.md`, `docs/DECISIONS.md` (at least D-134 to D-139, **D-139 whole**), `docs/LESSONS.md` (all of it; 185 to 188 were written by M3), `docs/ARCHITECTURE.md`, `docs/HUMAN-TESTS-PROTOCOL.md`, `docs/SESSION/COMMON-RULES.md`, `docs/human-tests/M0-mission-bench.md` (how the mission bench is run and scored). Then `docs/SESSION/SESSION-M4-orchestrator.md` when part 2 begins; this file wins over it where they differ (its branch, its order).

## The starting point

- Branch `feat/m4-orchestrator` (check with `git branch --show-current`; if it is not there, do not touch the repository: run part 1 alone, keep its table in the night log's folder outside the repository, write the reason in the morning file and stop at the end of part 1: git is the owner's).
- Baseline: **2 679 tests, 2 666 pass, 12 skipped, 1 fail** (the known contract guard "is byte-identical to the server's copy", D-138 point 10; never to be fixed here). Next free decision **D-140**, lesson **189**, bench task **55**. Version 1.4.0.
- The Mac's server `http://192.168.75.1:1975`, checked at 23:40 on 27 December: free (its line empty), models `coder-medium`, `coder-large`, `cabinet-xxl` listed. **If it stops answering** (the Mac asleep, as on the night of P8), wait and try again every 10 minutes with `curl -s -m 5 http://192.168.75.1:1975/ide/v1/status`; the bench's runs lost to it are run again, not counted; meanwhile part 2 goes on. Never `git fetch` or anything else in the server's repositories.
- This PC does not sleep on mains power (its timer is "never"); nothing of the computer is changed during the night.

## Part 1: M3's measure (about 4 h 30 of the server)

The rule is **D-139 point 1**, written before any run; it is never changed. Run it exactly:

1. A copy of `out/` in the scratchpad, `NODE_PATH` set to the project's `node_modules` (lesson 141). Score the 25 projects of `real-check.js --tasks 50,51,52,53,54` first and check they score as expected (as M2 did, D-138 point 13).
2. Per model, in this order, `coder-medium`, `coder-large`, `cabinet-xxl`: tasks 50 to 54 and 38 to 45, five runs each, `--arm verify --mode edit --commands on --rename off`, the lines and the answers kept in `C:\Users\elise\m3-measure\` (outside the repository, invented projects only, no key). One model at a time (the server takes one request at a time).
3. While it runs: part 2 may begin, with **targeted tests only**; the full suite and the package wait until the measure ends (the full suite's load on this PC would slow the bench's own commands and could change (c) and (d)).
4. Then the table, with `real-table.js` as M0 and M2 did: (a) read by hand, every run with a verified requirement against the scorer's ids; (b) against 77.2%; (c) against M0 per task; (d) the medians against 54, 194 and 52 seconds; the reported figures (share verified, checks by outcome, false claims read by hand). Written into D-139 under point 12, after the step-0 sitting, in English, with the hours of the sitting. Point 1 is not touched.
5. **If (a) fails:** the lot's verdict is "failed" and is written so. Read the wrong verdict's run; if the engine is at fault, correct it with a test that failed before (on the night branch, its own lesson), then run that task again for that model, five runs, reported **beside** the first figures, never in their place. If (c) fails, the same. A failure of (b) or (d) is written with its cause for the owner; nothing is changed for it.
6. Keep `C:\Users\elise\m3-measure\` until M4's own measure has used it (M4 compares against M3's `verify` lines), then remove it.

## Part 2: Lot M4, the orchestrator and the completion gate

`docs/SESSION/SESSION-M4-orchestrator.md`, whole, version **1.5.0**, decision **D-140**, from lesson **189**. What it lists, in its order; each part finished with its tests before the next. Its estimate is two days of a lot's work: all of it is done in this one session, however long it takes, every part clean, tested and recorded before the next.

- **Decided in advance (chosen):** the plan's numbers as written (`REQUIREMENT_STEPS` 30, `MAX_ATTEMPTS` 2, `MAX_MISSION_ATTEMPTS` 2, `MAX_MISSION_STEPS` 300, missions of 2 requirements or more); where the plan leaves a choice, the simplest that keeps every existing test as it is.
- **Its measure** (`--arm full`, tasks 50 to 54, three models, five runs, about 2 hours of the server): once every M4 part is finished and the full suite passes; the rule written in D-140 before the first run; then its table in D-140. It is run whatever the hour (the owner's go is given in advance); only a server that stays unreachable leaves it owed, and the morning file then says so.
- **Its human test** `docs/human-tests/M4-orchestrator.md` is written, and **the agent walks it itself** (lesson 147: a separate test profile, the stub, through the DevTools port, as M3's walk), corrects what the walk finds with tests, and writes the walk in the file; the owner's own steps come in the morning, prepared for her.
- An existing test never edited to pass; the only named exceptions are the version in `test/manifest.test.ts` and `test/bench/context-bench.ts` (and the bench's `--arm`, which gains `full`).

## Rules that bit before, in one line each

- A bench sitting runs from its own copy of `out/`, `NODE_PATH` set, removed after (lesson 141).
- A tracked file, and every new file of a lot, is changed with the editing tool only: never `sed -i`, never a script that writes a file of the repository (lessons 125, 142, 155).
- Never claim what was not shown; the editor's steps are the owner's.
- A load-dependent flake (as `session-background` once) is run again alone before anything is concluded; never edited.
- Logs carry codes and counts only; every user-facing text in `src/messages.ts`; every file in English.

## The night log

Written in this file, below, at the end of part 1, at the end of each M4 part, whenever a sitting is checked (about every 30 minutes: the time, the runs done of the total, the server's state), and whenever the work stops. After a summary of the context, start again from here.

## At the end of the night

1. Write `docs/SESSION/SESSION-M-morning.md`, in English: M3's measure in five lines (the four verdicts); M4's state, part by part; every **(chosen)**; M4's measure and its verdict; the human test's steps prepared for the owner, one step per message, as in M3. Then the git commands, written after reading `git status` and `git log`, in full (Git Bash, `/c/Users/...`), no attribution: one `docs:` commit for M3's measure, one `feat:` commit for M4's code and tests, one `docs:` commit for M4's records, the push of `feat/m4-orchestrator`; **no merge into `develop`** before M4's human test passed.
2. Align `docs/SESSION/SESSION-M5-measure.md` (baseline, next numbers, what the night leaves).
3. Clean up (D-079): the copies of `out/`, the scratchpad, any test profile; `C:\Users\elise\m3-measure\` only once M4's measure used it, else say in the morning file that it stays and why.
4. The last message, in French and short: what was done, what was not and why, the file to open in the morning (`docs/SESSION/SESSION-M-morning.md`).

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.

## Night log entries

- 23:38: the server free (version 0.1.21). `real-check --tasks 50,51,52,53,54`: the 25 projects `ok`.
- 23:40: M3's sitting started from its own copy of `out/` (coder-medium, then coder-large, then cabinet-xxl; 65 runs each).
- 23:58: coder-medium at 9 runs of 65 (about 2 minutes a run); the server answers. M4: `src/orchestrator.ts` and its 32 tests pass; the session's 13 tests pass (the two rewind and Undo tests had a test project without `revertEdit`, the test's fault, fixed in the new test file).
- 00:10: coder-medium at 20 of 65; the server answers. M4 parts 1 to 8 built with their tests (56 tests of the orchestrator pass); the stub's `agent-orchestrator`; version 1.5.0; README, AGENTS.md, ARCHITECTURE, SECURITY, D-140 with its measure's rule written before any run, lessons 189 to 191. A fault found while preparing the human test and fixed with its tests: a requirement done right was blocked for the failing suite a blocked one left (D-140 point 4, lesson 191). Left: the full suite, lint and format, the package, the agent's walk and M4's measure, all after M3's sitting (they would load the PC during its timed runs).
- 00:41: coder-medium at 61 of 65 (about 70 seconds a run); the server answers. Found while reading the first lines: the bench's line keeps how many requirements the engine verified, not which, so rule (a)'s hand reading cannot be done from it where the scorer missed something (coder-medium task 50 run 2, task 54 run 2). The bench now keeps the mission's requirements on its line (`missionRequirements`, D-140); those tasks will be run again, five runs, after the sitting, and reported beside its figures. Lint of the changed files clean.
- 00:55: coder-medium ended at 00:43 (65 runs); coder-large started (slower, as in M2); the server answers (one request running, none waiting). **coder-medium fails rule (c)**: tasks 40 and 44 fall from 4 of 5 (M0) to 1 of 5; and its missions' requirements met fall to 45 of 145 (M2: 89). Read in its runs: the tests it writes first are often wrong (Jest's words under `node --test`, an expectation the task contradicts), M3 locks them for the whole implementation, and the model gives the work up ("the test file cannot be modified in this step"). Fixed in the engine with a test that failed before (a second change of those tests is applied, and the requirement loses the proof of "fails before"; lesson 192). Tasks 40 and 44 will be run again, five runs, once the sitting ends, beside the first figures.
- 01:05: coder-large at 5 runs of 65 (about four minutes a run, so its part may end near 05:30); the server answers. The agent's walk of M4's human test played (00:58 to 01:04) in a portable VS Code with the extension in development mode (no package yet: the full suite waits for the measure), trust off for the walk: its three steps as expected, no fault; written in `docs/human-tests/M4-orchestrator.md` and D-140 point 12. The walk's window closed.
- 01:50: coder-large at 15 of 65; the server answers (one request running). Its first round of the 13 tasks took 39 minutes, task 50 alone 12 then 19 minutes (one request of about 15 minutes with the server idle, then the run went on), so its part may end near 04:30. Read so far: tasks 38 to 45 right in round 1 except 38 (5 of 8). The bench's lines of this sitting come from the copy of `out/` made before the fix of the lock and before `missionRequirements`: the hand reading of rule (a) uses the reruns' lines.
- 02:20: coder-large at 21 of 65; the server answers. Nothing else runs on the PC (the walk's window closed); the full suite, the package and M4's measure wait for the sitting's end.
- 03:00: coder-large at 33 of 65 (half); the server answers (one request running, none waiting).
- 03:30: coder-large at 40 of 65; the server answers.
- 04:00: coder-large at 43 of 65 (task 50 of its fourth round took about 25 minutes); the server answers.
- 04:30: coder-large at 53 of 65; the server answers.
- 05:00: coder-large at 58 of 65; the server answers.
- 05:18: coder-large ended at 05:03; cabinet-xxl started (7 of 65 at 05:17, about two and a half minutes a run, so near 07:30). coder-large: 137 of 145 requirements of the missions met (94.5 %, M2: see D-138), median time 340 s (under twice M2's 194 s), but **rule (c) fails on tasks 38 and 42** (3 of 5 against M0's 5). Read: task 42 run 3 is the lock again (four `tests_locked` refusals, fixed by lesson 192); task 38 runs 1 and 3 ended in 7 and 5 steps saying the work was complete while the page lacked its Calculate button and its figures (a false claim, read by hand). The copy `m4out` of `out/` (with the fix of the lock and `missionRequirements`) is ready for the reruns and M4's measure. **(chosen)** The reruns are the (c) failures and task 42 (also a rule (a) suspect); rule (a)'s suspects on tasks 50 and 54 are read on M4's measure lines, which run the same engine and keep the ids, instead of five more runs of task 50 per model (about 15 minutes a run for coder-large).
- 05:48: cabinet-xxl at 34 of 65 (faster than expected); the server answers.
- 06:19: **M3's sitting ended** (195 runs). Table and verdicts in D-139 point 12: (b) fails (70.3 %, `coder-medium` alone falls), (c) fails for the three models, (d) holds, (a) cannot be read on its lines. The reruns started at once (`coder-medium` 40, 44, 42; `coder-large` 38, 42; `cabinet-xxl` 39, 42) from the copy with the lock's way out and the ids. The full suite passed meanwhile (2 736 tests: 2 723 pass, 12 skipped, the one known failing guard); lint clean; format run; package 1.5.0 built; the owner's profile `C:\Users\elise\m4-test` made (package installed, project `mission`).
- 06:36: **the reruns of `coder-medium` show rule (a) failing once:** task 42 run 3, the engine verified "... delete `src/legacy/report.ts` ..." while the old file was still there. Fixed with a test that failed before (`test/absence.test.ts`, lesson 193, D-140 point 13): a requirement that asks for an absence is never verified. Task 42 of `coder-medium` will be run again with the fixed engine, five runs, and M4's measure will use the fixed copy too.
- 06:57: reruns: `coder-medium` done (06:33), `coder-large` at 4 of 10; the server answers. A chain started at 06:40 runs, once the reruns end, `coder-medium` task 42 with the fixed engine, then M4's measure (`--arm full`, from the fixed copy).
- 07:37: reruns: `coder-large` at 5 of 10, its task 42 run 3 running for about 30 minutes (its run 1 took 17); the server answers (one request running).
- 08:18: the reruns ended at 08:12 (written in D-139 point 12 beside the first figures). Rule (a) fails twice: an absence called verified (fixed, lesson 193) and, in `cabinet-xxl` task 39 run 4, three new routes verified on "the project's tests pass and the file changed" while those tests never call them (lesson 194). That second fix changes D-139 point 6 and existing tests' expectations: **not made, left to the owner** with a recommendation. Rule (c) still fails after the lock's fix (`coder-medium` 44: 0 of 5; `coder-large` 38 and 42; `cabinet-xxl` 42); `cabinet-xxl` 39 and `coder-medium` 40 now hold. `coder-medium` task 42 with the fixed engine started at 08:12, then M4's measure.
- 08:46: `coder-medium` task 42 with the fixed engine: 0 of 5, nothing verified (D-139 point 12). **M4's measure started at 08:19** from the fixed copy; `coder-medium` at 6 of 25 (2 to 7 minutes a run, so the whole measure may end near 14:00, `coder-large` being slow); the server answers. The full suite passed again after lesson 193's fix (2 739 tests: 2 726 pass, 12 skipped, the known guard), lint clean; the package 1.5.0 rebuilt and installed again in `C:\Users\elise\m4-test`.
- 09:05: **work stopped on the Mac's server:** the owner needed it to install her server's version 0.3.0; the agent stopped M4's measure (its own processes only) after 13 runs of `coder-medium`; the server idle at 09:06. The 13 runs read (D-140 point 11): one wrong verdict on a requirement of documentation, so M4's hard line is not met either. Then the morning file `docs/SESSION/SESSION-M-morning.md`, M5's file aligned, the cleanup.
