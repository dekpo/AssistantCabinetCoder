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
