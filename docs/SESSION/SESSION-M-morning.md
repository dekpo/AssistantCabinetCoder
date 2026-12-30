# The morning of 28 December 2026: what the night left, M4's human test, the owner's decisions, then git

> **Done the same morning, in the night's chat (D-141):** the owner validated both decisions below at about 09:40; her server is 0.3.1. M4's human test moves to Lot M4b, after the fix of the proof: **launch `docs/SESSION/SESSION-M4b-proof.md`**, not this file. This file stays as the record of what the night left.

> **Launch in a new chat tab**, on the Windows PC, in this repository, on the branch `feat/m4-orchestrator` (nothing of the night is committed: the owner commits at the end of this session). Written at the end of the night of 27 to 28 December 2026 (D-139 point 14, D-140).

## Read first, once

`AGENTS.md`, `docs/HUMAN-TESTS-PROTOCOL.md`, `docs/LESSONS.md` (all of it; lessons 189 to 194 are the night's), the night log at the end of `docs/SESSION/SESSION-M-night.md`, D-139 point 12 and D-140 in `docs/DECISIONS.md`.

## M3's measure in five lines

1. 195 runs, 23:40 to 06:19 (`--arm verify`, tasks 50 to 54 and 38 to 45, three models, five runs), then reruns of the failing tasks 06:20 to 08:19; table and verdicts in D-139 point 12.
2. **(b) fails:** 70.3 % of the missions' requirements met against M2's 77.2 % (at least 72.2 % asked). `coder-medium` alone falls (31 % against 61 %); `coder-large` 94 %, `cabinet-xxl` 86 % both rise.
3. **(c) fails** for the three models on one or two of tasks 38 to 45, before and after the fix of the test lock (lesson 192); **(d) holds** (45, 340 and 76 seconds a mission).
4. **(a), the hard line, fails** in the reruns, which keep the ids: an absence called verified (a file to delete still there: fixed, lesson 193, `test/absence.test.ts`), and three new routes verified on "the project's tests pass and the file changed" while those tests never call them (lesson 194). **That second fix is not made:** it changes D-139 point 6 and existing tests.
5. False claims read by hand on the 20 runs the bench flags: 9 false, 1 contested, 2 unsure, 8 true.

## M4's state, part by part (D-140)

- **Done, with their tests:** the orchestrator `src/orchestrator.ts` (one requirement at a time, its budgets, the retry, blocked, the nudge, the relaunch, the gate); `finish_requirement`; the checks after each requirement (`checkRequirement`) and the failure a blocked requirement leaves (`inheritedFrom`, lesson 191); the fresh window between requirements; Stop, reload, Undo, checkpoints and Rewind inside a mission; the saved focus; the card's gate line and off-topic files; the thread's lines; the stub's scenario `agent-orchestrator`; the bench's `--arm full` and `missionRequirements`; version 1.5.0; README, AGENTS.md, ARCHITECTURE, SECURITY.
- **From M3's measure, in this lot:** the way out of the test lock (lesson 192), no proof of an absence (lesson 193). D-140 point 13.
- **Tests:** 2 739 (2 726 pass, 12 skipped, 1 fail: the known guard "is byte-identical to the server's copy", never to be fixed); `npm run lint` clean; `npm run format` run. Package `assistant-cabinet-coder-1.5.0.vsix` at the repository's root (SHA-256 `f4facdf1613826a326d4ada5976b09fdd0d5acb25edb09db36a2555b5b3be168`), installed in the test profile.
- **The agent's walk** of the human test: three steps as expected, no fault (D-140 point 12, `docs/human-tests/M4-orchestrator.md`).
- **M4's measure:** see below.

## M4's measure and its verdict

**Started at 08:19, stopped by the agent at 09:05** when the owner needed the Mac's server to install its version 0.3.0; not judged (D-140 point 11). Done: `coder-medium`, 13 runs of 25; `coder-large` and `cabinet-xxl` not run (the whole would have lasted until about 14:00).

- Requirements met 40 of 82 (48.8 %, against 31 % for `coder-medium` in M3); the gate never `verified` (8 `incomplete`, 3 `unverified`, 3 missions not led by the orchestrator); median time 150 s a mission (M3: 45 s, so over rule (c)'s two times for this model).
- **Rule (a): one wrong verdict** in 5 runs read by hand: task 54 run 2, a requirement of documentation ("refer to crate instead of tote") verified because the files changed, while the old word was still in them. The same weakness as M3's: a proof that does not look at what it proves.
- **Verdict:** the orchestrator does not yet meet its hard line, because of the engine under it. The rest of the measure waits for the fix of decision 1 below and a night the owner chooses.

## Every choice of the night, marked (chosen)

- **D-139 point 12 (M3's measure):** rule (a)'s reading made on the reruns' and M4's lines, which keep the ids, instead of a second sitting of tasks 50 and 54; the reruns limited to the tasks failing (c) and task 42; the runs the bench does not flag not read one by one; the second fix of rule (a) (point 6's proof) left to the owner.
- **D-140 (M4):** the order of the work: dependencies first, then the list's order, a cycle broken in the list's order; a nudge uses what is left of the attempt's budget; once `finish_requirement` is read the step ends without another request; it is logged `tool=other` (the guard test pins the log's tool names); a requirement whose dependency is blocked is blocked at once; one relaunch only on work left, not on a blocked requirement; one summary step of at most 5 steps; the final report is the card, the model's text under it; the fresh window is P2w's hand-over; a failure a blocked requirement left is inherited, not sent back; the test lock's way out (a second change applied, `test_first` dropped); no proof of an absence; the bench keeps the mission's requirements; tasks 38 to 45 not in M4's measure.
- **The human test:** one project instead of two (the Stop is played after **Undo all**).

## What the owner decides this morning

1. **Rule (a)'s second cause (recommended: yes).** Verify a requirement of new behaviour only by "fails before, passes after" or a test written for it; otherwise "implemented, the suite passes". The same for documentation: a changed file is no proof of what it says (M4's measure, task 54 run 2), so a requirement of documentation stays "implemented". It changes D-139 point 6 and the expectations of `test/verify.test.ts` ("verifies passing tests only when the requirement's own files changed") and of `test/session-verify.test.ts`; the agent needs her word to change an existing test. Without it, the engine can call verified what is not done.
2. **The engine and the orchestrator in the panel** while their rules fail: recommended, keep them on the branch, not merged into `develop`, until the fix of point 1 and a new measure (M3's tasks 50 to 54 and 38 to 45, then M4's tasks 50 to 54: about 12 hours of the Mac's server in all, to be put on nights the owner chooses; smaller sittings, one model a night, are possible).

## The order of the morning

1. **Nothing runs on the Mac's server for this morning:** the human test uses the stub on this PC only (the owner installs her server's 0.3.0 meanwhile).
2. **The stub and the window, started by the agent:** `node out/test/stub-gateway/run.js --mode range-server --port 8099` (after `npx tsc -p .`), then VS Code with `--user-data-dir C:\Users\elise\m4-test\data --extensions-dir C:\Users\elise\m4-test\ext C:\Users\elise\m4-test\mission`. The profile and its package 1.5.0 are ready; the project `mission` is fresh.
3. **The human test,** `docs/human-tests/M4-orchestrator.md`, **one step per message**, each message holding the whole text to paste:
   1. Step 1 (about three minutes of waiting): **Yes, I trust the authors** if asked; the mode button, **Accept edits**; paste the text below, Enter; **Start** on the card; wait until the square Stop turns back into the arrow; a screenshot.
   2. Step 2: **Undo all** under the card; the **+** at the top of the panel; paste the same text, Enter; **Start**; about twenty seconds later the square **Stop**; a screenshot.
   3. Step 3: **Ctrl+Shift+P**, `Developer: Reload Window`, Enter; the panel's second tab, a screenshot; the first tab, a screenshot.

   The text to paste, in the message of steps 1 and 2:

   ```text
   [stub:agent-orchestrator:src/one.js] Change one.js. [stub:agent-orchestrator:src/two.js] Change two.js. [stub:agent-orchestrator:src/three.js] Change three.js. [stub:agent-orchestrator:src/four.js] Change four.js. [stub:agent-orchestrator:src/five.js] Change five.js.
   ```

4. The agent writes the run record from the screenshots, the log and the files (purpose (e) read in the profile's log by the agent).
5. The two decisions above, in one message, with the recommendation.
6. **Git, once, at the end:** the commands below, written again after `git status` and `git log`.
7. **Clean up:** `C:\Users\elise\m4-test` (the profile, the project) and the stub's process after the test; `C:\Users\elise\m3-measure` and `C:\Users\elise\m4-measure` stay until the next measure has compared with them (the night kept them for that), then are removed; say what was removed. Then align `docs/SESSION/SESSION-M5-measure.md` with the decisions.

## The git commands (as the night leaves the tree; the morning agent writes them again after `git status`)

`docs/DECISIONS.md` and `docs/LESSONS.md` hold both M3's measure and M4's records; one file cannot be split between commits without interactive staging, so both go into the first commit.

In Git Bash:

```bash
cd /c/Users/elise/Documents/CURSOR/AssistantCabinetCoder
git status
git add docs/DECISIONS.md docs/LESSONS.md docs/SESSION/SESSION-M-night.md docs/SESSION/SESSION-M5-measure.md
git commit -m "docs: record M3's measure, its reruns and the engine's two faults (D-139)"
git add src/ test/ media/ package.json package-lock.json
git commit -m "feat: work a mission one requirement at a time, with its completion gate"
git add AGENTS.md README.md docs/ARCHITECTURE.md docs/SECURITY.md docs/human-tests/M4-orchestrator.md docs/SESSION/SESSION-M-morning.md
git commit -m "docs: record the orchestrator, its measure, its walk and its human test (D-140)"
git status
git push -u origin feat/m4-orchestrator
```

`git status` at the end shows nothing left to commit. No merge into `develop` before the human test and the owner's decisions.
