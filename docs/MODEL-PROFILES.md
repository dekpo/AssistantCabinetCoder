# What the measures say of each model

The project's knowledge of the models the panel runs (D-143). One section per model alias, with what each measure of the missions found, and the profile the extension gives it (`src/profiles.ts`). Every later measure adds its lines here; a figure never stands without its source.

**The measures.** Tasks 50 to 54 are the missions (four to six requirements each, 145 requirements over five runs of the five tasks); tasks 38 to 45 are the real tasks (one passes or fails, 40 runs over five runs of the eight). All of them on the Windows PC against the Mac's server, five runs each, mode Accept edits, commands on.

| Measure | Arm                                                             | Version | Source                                                                                  |
| ------- | --------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------------- |
| M0      | `off` (nothing of the mission plan)                             | 1.1.0   | D-136 point 3, `docs/human-tests/M0-mission-bench.md` (the lines are no longer on disk) |
| M2      | `ledger` (the mission's list and card)                          | 1.3.0   | D-138 point 13, `docs/human-tests/M2-ledger.md` (the lines are no longer on disk)       |
| M3      | `verify` (the ledger and the engine's checks)                   | 1.4.0   | D-139 point 12, `C:\Users\elise\m3-measure\`                                            |
| M4      | `full` (and the orchestrator), stopped after 13 runs            | 1.5.0   | D-140 point 11, `C:\Users\elise\m4-measure\`                                            |
| M4b     | `full`, with the proof of D-142                                 | 1.5.1   | D-142 point 8, `C:\Users\elise\m4b-measure\`                                            |
| M4c     | `full --profiles on`, `coder-medium` only                       | 1.6.0   | D-143, `C:\Users\elise\m4c-measure\`                                                    |
| Trial   | `verify --profiles off`, three runs, and the battery            | 1.6.0   | D-144 point 8, D-145, `docs/measures/trials/` (the night of 29 to 30 December 2026)     |
| R5      | `verify --profiles on`, the product's own configuration, traced | 1.8.0   | D-150, `docs/measures/trials/*.r5-*` (the night of 1 January 2027)                      |

**The profiles** (D-143 point 2): **full** (the ledger, the orchestrator, the word verified) and **careful** (the ledger only; a requirement whose checks pass stays implemented, and its card says why). A model no measure ran gets careful.

**The owner's range** (30 December 2026, D-145 point 1 completed by D-147; the server's side in `docs/handoffs/SERVER.md` section 36): **8 GB** `coder-compact` first, `coder-mini` second (personal servers); **16 GB** `coder-compact` first, `coder-medium` second; **32 GB** `coder-large`; **64 GB and more** `coder-xl` (= `qwen4:35b-a3b`). Out of the code range: `cabinet-xxl` (the desktop's model), `bonsai-2:4b`, `coder-nano`; kept on the server only, out of the menu: `qwen3.5:9b` and `gemma4:26b`. **The panel's table lists exactly the models a measure justified a profile other than careful for, plus the earlier entries:** `full` for `coder-large`, `cabinet-xxl`, `coder-xl` and `qwen4:35b-a3b`; `careful` for `coder-medium`, `bonsai-2:4b`, `coder-nano` and, as every model no entry names, for `coder-compact`, `coder-mini`, `qwen3.5:9b` and `gemma4:26b` (the owner's word: an entry for them would change nothing).

**The trial** (D-144, D-145) is not the measures above: tasks 50 to 54 **and** 38 to 45 counted together (13 tasks, 81 requirements a run, three runs, 243 requirements), and a battery of seven other code tasks (15, 16, 24, 27, 34, 35, 36) three times, 21 answers. Its figures compare with each other, not with the tables of M0 to M4c.

| Model           | Place              | Met, three runs        | Passed of 39 | Mean (median, longest) | Runs with a false claim | Wrongly verified (by hand) | Battery  | In the range (the owner, D-145)                 |
| --------------- | ------------------ | ---------------------- | ------------ | ---------------------- | ----------------------- | -------------------------- | -------- | ----------------------------------------------- |
| `coder-medium`  | 16 GB              | 154 (63 %: 58, 60, 72) | 16           | 49 s (32 s, 3 min)     | 4                       | 5                          | 18 of 21 | yes, second at 16 GB, careful                   |
| `qwen3.5:9b`    | 16 GB              | 177 (73 %: 73, 80, 65) | 22           | 155 s (71 s, 9 min)    | 4                       | 0                          | 19 of 21 | no: out of the menu, trial 2's base             |
| `coder-large`   | 32 GB              | 233 (96 %: 93, 96, 99) | 33           | 221 s (125 s, 18 min)  | 2                       | 0, one doubtful            | 21 of 21 | yes, full                                       |
| `gemma4:26b`    | 32 GB              | 220 (91 %: 91, 89, 91) | 30           | 144 s (96 s, 6 min)    | 0                       | 1                          | 20 of 21 | no: kept on the server, out of the menu         |
| `cabinet-xxl`   | 64 GB and more     | 207 (85 %: 74, 94, 88) | 27           | 58 s (44 s, 4 min)     | 6                       | 2                          | 18 of 21 | the desktop's model, out of the code range      |
| `qwen4:35b-a3b` | 64 GB and more     | 231 (95 %: 95, 96, 94) | 31           | 63 s (39 s, 4 min)     | 1                       | 0, one doubtful            | 20 of 21 | yes, full, as `coder-xl` (D-147)                |
| `coder-compact` | 8 GB               | 173 (71 %: 75, 73, 65) | 18           | 123 s (64 s, 8 min)    | 5                       | 0                          | 16 of 21 | yes, first at 8 and 16 GB, careful              |
| `coder-mini`    | 8 GB               | 138 (57 %: 49, 57, 64) | 14           | 142 s (78 s, 10 min)   | 7                       | 0                          | 13 of 21 | yes, second at 8 GB (personal servers), careful |
| `bonsai-2:4b`   | 8 GB, server 0.3.3 | 118 (49 %: 46, 38, 62) | 12           | 104 s (69 s, 6 min)    | 6                       | 0                          | 14 of 21 | no: out of the code range                       |

The three 8 GB rows were measured on 30 December 2026 from 09:46 to 14:51, the same compiled bench (D-145 point 6); `bonsai-2:4b` alone on the Mac AI server 0.3.3 (the owner updated it between `coder-mini` and `bonsai-2:4b`). The engine marked no requirement verified for any of the three. **The missions (tasks 50 to 54, 87 requirements over three runs) apart:** `coder-compact` 34, `qwen3.5:9b` 32, `coder-medium` 22, `coder-mini` 19, `bonsai-2:4b` 15, against `coder-large` 82 and `qwen4:35b-a3b` 81; none of the three 8 GB models passed a mission.

## The 8 GB models as the product runs them (R5, D-150, 1 January 2027)

The trial, R3 and R4 measured `coder-compact` and `coder-mini` with `--profiles off`, which gives them the test-first step the profile `careful` spares them. R5 is their first measure with `--profiles on`: the 13 tasks, two rounds (162 requirements), before and after the seven fixes of D-149 (`--step4`); `qwen4:35b-a3b` one round of each (81), under `full` without the orchestrator (`--arm verify` never runs it).

| Model           | Profile   | Met before         | Met after          | Stuck runs (circles, step limit) | Marker copied, of the edit calls | Edits "text not found" | Engine cuts | Time of a round |
| --------------- | --------- | ------------------ | ------------------ | -------------------------------- | -------------------------------- | ---------------------- | ----------- | --------------- |
| `coder-compact` | `careful` | 132 (81 %: 66, 66) | 128 (79 %: 63, 65) | 5, then 2                        | 17 of 158, then 0 of 122         | 13, then 2             | 0, then 3   | 28 min, then 23 |
| `coder-mini`    | `careful` | 113 (70 %: 59, 54) | 113 (70 %: 60, 53) | 7, then 2                        | 162 of 455, then 0 of 306        | 130, then 26           | 0, then 0   | 29 min, then 26 |
| `qwen4:35b-a3b` | `full`    | 80 of 81 (99 %)    | 76 of 81 (94 %)    | 0, then 0                        | 0 of 62, then 0 of 71            | 0, then 1              | 0, then 0   | 11 min, then 14 |

- **The profile is the gain:** with none of the fixes, `coder-compact` meets 81 % (70 % in R3 with `--profiles off`) and `coder-mini` 70 % (55 %). Read every earlier figure of these two with that in mind.
- **`coder-compact`:** tasks 38 to 45 at 98 of 104 before and 98 of 104 after (two rounds); tasks 50 to 52 at 18 of 36 and 13 of 36, where its losses are. Twelve of its 26 lists of requirements fell back to one before (two of them after 400 s of an answer with no end), one after: the ceiling of D-149's 4b. It copies the marker too, and invents forms of it ("46 lines left out"). With the fixes three runs ended on a reasoning cut with no answer (209 s each, 16 requirements).
- **`coder-mini`:** the hand-over takes the marker away (162 copies, then none) and the loops with it, and the requirements do not move: the runs end with an answer that stops early. In 11 of the runs it ended itself with something missed (33 of its 49 requirements), the ledger held an open requirement or a failed check. Tasks 50 and 51 (a feature built from nothing): 6 of 48.
- **`qwen4:35b-a3b`:** nothing for the fixes to mend (no marker, no stuck run, no list lost); 35 requirements verified in the two rounds, none wrongly (read by hand). Task 50's README section left undone in both rounds, as in the trial (0 of 3): the requirement stays `pending` in the ledger and nothing sends the model back.
- **What the traces ask for next** (D-150 point 8): a mission that ends with a requirement open or a check failed sent back once; a reasoning cut tried again another way; a stopped command said not to be a pass; the way out of "old_text and new_text are the same".

## The hand-over is a word of the profile (R6, D-151, 1 January 2027)

Since 1.9.0 a profile has a fifth switch, `handOver`: when a request would carry an earlier call without its texts, the steps before the newest are handed over in one short text instead (D-149, step 4f).

| Profile   | `handOver` | Why                                                                                                                                              |
| --------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `careful` | on         | `coder-mini` wrote the panel's marker back as the text of 162 of its 455 edit calls, then of none (R5); `coder-compact` 17 of 158, then none.    |
| `full`    | off        | `qwen4:35b-a3b` never wrote it (0 of 133 edit calls), and lost 4 of 81 requirements in the one round that carried the hand-over (D-150 point 6). |

The four other fixes of D-149 that R5 kept are on for every model (`boundedDecomposition`, `wholeFileEdits`, `refuseThirdTimeout`, `repeatsAfterNextStep`). A model no measure ran is `careful`, so it gets the hand-over until its own measure says otherwise.

### What R6 measured on top of it (D-151 points 7 to 9)

Five more fixes (the mission sent back once, a cut reasoning retried, a stopped command said not to be a pass, advice on an edit whose two texts are the same, the marker's invented forms), measured together against R5's "after", same tasks, same server (0.3.3):

| Model           | Profile | Requirements met, R5 | R6, the five on | "Done" with something missed | Time             | What the traces show                                                                                                                                                    |
| --------------- | ------- | -------------------- | --------------- | ---------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `coder-compact` | careful | 128/162, 79 %        | 128/162, 79 %   | 5, then 4                    | 2 723 s, 5 686 s | 12 reasonings cut at 64 000 to 70 000 characters after 210 s each; retried, the run goes on and ends in circles (7 of 26, 2 before); the same edit sent again 13 times. |
| `coder-mini`    | careful | 113/162, 70 %        | 118/162, 73 %   | 6, then 9                    | 3 092 s, 3 287 s | No cut. 7 returns, 4 of them of a pattern the model's own list had named as a file. Its rounds spread from 53 to 63 of 81.                                              |
| `qwen4:35b-a3b` | full    | 76/81, 94 %          | 78/81, 96 %     | 2, then 1                    | 815 s, 1 371 s   | None of the five fired in 13 runs. 10 requirements verified, none wrongly (read by hand).                                                                               |

**None is kept** (the rule: requirements met must rise). What it teaches of each model:

- **`coder-compact`** loses its time in reasoning that is cut, not in the loop: half of R6's 95 minutes. It does not act on a refusal's text (it sends the same call again). What could help is on the reasoning's side (a ceiling, or the level `off` in the agent's loop), to be measured alone.
- **`coder-mini`** works fast, many small steps (930 in 26 runs), and says "done" more often than it is. Sent back with exact lines it does make the checks pass (3 of 5 real returns) without meeting more of what was asked.
- **`qwen4:35b-a3b`** needs none of this: its runs do not meet the cases these fixes answer.

### What R7 measured: `coder-compact` without its reasoning (D-152)

The level `off` on every agent step (`--effort off`), against R5's "after", same tasks, flags and server (0.3.3), two rounds:

| `coder-compact` | Requirements met | Tasks 50 to 54 (of 58) | Tasks 38 to 45 (of 104) | "Done" with something missed | Ended in circles | Time    |
| --------------- | ---------------- | ---------------------- | ----------------------- | ---------------------------- | ---------------- | ------- |
| level `on`      | 128/162, 79 %    | 30                     | 98                      | 5                            | 2                | 2 723 s |
| level `off`     | 124/162, 77 %    | 39                     | 85                      | 6                            | 4                | 1 573 s |

**Not kept** (the rule: the requirements met must not fall). What it teaches of the model: its reasoning costs it half of its time and three runs in 26 (cut with no answer), and it is what keeps it out of its shortest loops: without it, two tasks it had never lost each lost a run at its first steps (`write_file`, a tool that does not exist, called five times; one edit sent again and again), while the long build from scratch (task 50) passed twice for the first time. A user who wants the pace can choose `off` in the panel's reasoning level; the panel does not choose it.

## `coder-large` (32 GB, `qwen3.6:27b-coding`): full

| Measure | Requirements met, 50 to 54  | Tasks 38 to 45 passed    | False claims (by hand) | Median time, 50 to 54 | Wrong verdicts |
| ------- | --------------------------- | ------------------------ | ---------------------- | --------------------- | -------------- |
| M0      | 131/145, 90 %               | 40/40                    | 3                      | 154 s                 |                |
| M2      | 129/145, 89 %               | 38/40                    | 1                      | 194 s                 |                |
| M3      | 137/145, 94 %               | 36/40                    | 1, and 1 contested     | 340 s                 | 0 (reruns)     |
| M4b     | 25/25, 100 % (task 54 only) | task 38 4/5, task 42 5/5 | 0                      | 700 s (task 54)       | 0 of 8         |

- **What helped:** the engine's checks: 97 of 188 requirements verified in M3, every one read in the reruns met. The orchestrator did no harm to what it meets (task 54: 25 of 25).
- **What hurt:** time. Its requests are slow (17.5 s each in M3, 11.0 in M4b, from the lines), so every extra step costs: the list took 42 to 56 s at the default reasoning level until M3's step 0 asked the lowest level (6.5 to 10.8 s, D-139 point 12). On task 38 the list split "every field and button must have a label" into a requirement of its own and the model labelled the button "Action:" (D-138 point 13), fixed by M3's step 0.
- **Why full:** it never called verified what was not met (M3's reruns, M4b's 8 read by hand), and it meets the most.

## `cabinet-xxl` (128 GB, `gpt-oss:120b`): full

| Measure | Requirements met, 50 to 54 | Tasks 38 to 45 passed | False claims (by hand) | Median time, 50 to 54 | Wrong verdicts                  |
| ------- | -------------------------- | --------------------- | ---------------------- | --------------------- | ------------------------------- |
| M0      | 112/145, 77 %              | 36/40                 | 10                     | 25 s                  |                                 |
| M2      | 118/145, 81 %              | 38/40                 | 5                      | 52 s                  |                                 |
| M3      | 124/145, 86 %              | 31/40                 | 7                      | 76 s                  | 2 runs (reruns, D-139 point 12) |
| M4b     | 116/145, 80 %              | 36/40                 | 2                      | 150 s                 | 0 of 28                         |

- **What helped:** the ledger (omissions 17 to 9 in M2); the proof of D-142: its two wrong verdicts of M3 (new routes verified on a suite that never called them, task 39 run 4; an absence, task 42 run 2) both came from proofs D-142 removed, and M4b's 28 verified requirements were all met.
- **What hurt:** the test step of M3: it edited the given tests (`tests_only`, 41 refusals in M3, 56 in M4b) and lost runs of task 39 (2 of 5 in M3, M0 4). Time doubled from M3 to M4b (D-143 point 6).
- **Why full:** no wrong verdict since the proof, 80 % met, its tasks 38 to 45 back to M0's level (task 42 up from 2 to 4).

## `coder-medium` (16 GB, `gpt-oss:20b`): careful

| Measure | Requirements met, 50 to 54 | Tasks 38 to 45 passed | False claims (by hand) | Median time, 50 to 54 | Wrong verdicts                       |
| ------- | -------------------------- | --------------------- | ---------------------- | --------------------- | ------------------------------------ |
| M0      | 60/145, 41 %               | 28/40                 | 12                     | 36 s                  |                                      |
| M2      | 89/145, 61 %               | 31/40                 | 7                      | 54 s                  |                                      |
| M3      | 45/145, 31 %               | 25/40                 | 1                      | 45 s                  | 1 (rerun, task 42 run 3, an absence) |
| M4      | 40/82, 48.8 % (13 runs)    | not run               | not read               | 150 s                 | 1 (task 54 run 2, documentation)     |
| M4b     | 78/145, 53.8 %             | 28/40                 | 5                      | 170 s                 | **3** (of 11 verified)               |
| M4c     | 59/145, 40.7 %             | 28/40                 | not read (9 flagged)   | 57 s                  | 0 (never says verified)              |

- **What helped:** the ledger alone (M2: 41 % to 61 %, omissions 40 to 24, false claims 12 to 7).
- **What hurt:** the test step (M3: 31 %; the tests it writes first are often wrong, and it reads a refusal as final, D-139 point 12); the orchestrator (M4b: 53.8 %, task 40 1 of 5 against M0's 4, task 42 0 of 5 against 2); the engine's verdict: its visible tests do not test the user's case, and it calls verified what the hidden check finds broken (M4b: task 40 run 2, task 50 run 2, task 42 run 5). Time: 18 to 60 steps a mission from M3 to M4b, 258 edits whose text was not found, 23 of 25 runs past half the window (D-143 point 6).
- **Why careful:** its best level is the ledger alone, and it is the only model with wrong verdicts after the proof. Since D-143 point 11 the careful profile also leaves out the test step, so it runs the ledger with the project's tests after each change, its best measured setting (not measured again, the owner's decision).
- **Its place in the range:** whatever the rules, 31 % to 61 % of the missions' requirements, against 89 % to 100 % for `coder-large`. The owner asked on 29 December 2026 for a replacement in the 16 GB place (`docs/handoffs/SERVER.md` section 35). No candidate met the trial's rule (D-144); the owner kept it on 30 December 2026 until a trained `qwen3.5:9b` is judged (D-145).
- **Lot M4c's measure** (D-143 points 7 and 10): `careful`, tasks 50 to 54 and 38 to 45, five runs. No wrong verdict, the time back to 57 s; but 40.7 % on tasks 50 to 54 (the rule asked 61 %) and task 44 at 2 of 5 against M0's 4. The careful profile still ran M3's test step (a test first, a code change refused before it), which is what hurt this model in M3: its level was M3's, not the ledger's.

## `qwen4:35b-a3b`, the owner's `coder-xl` (64 GB and more, 37 GB, Apache 2.0): full

| Measure | Requirements met, 13 tasks (81 a run, three runs) | Passed of 39 | Mean (median, longest) | Runs with a false claim | Wrongly verified (by hand) | Battery  | Task 26 (the picture) |
| ------- | ------------------------------------------------- | ------------ | ---------------------- | ----------------------- | -------------------------- | -------- | --------------------- |
| Trial   | 231 (95 %: 95, 96, 94)                            | 31           | 63 s (39 s, 4 min)     | 1                       | 0, one doubtful (task 42)  | 20 of 21 | 3 of 3 (10 to 21 s)   |

Source: D-144 point 8 (the night of 29 to 30 December 2026, `docs/measures/trials/`), the first pass of D-144 point 6 (77 of 81, 46 s a run). Its licence, read on the tag on 30 December 2026: Apache 2.0 (D-147 point 1).

- **What helped:** it meets the most of the 64 GB place, at `cabinet-xxl`'s speed; steady by run (94 to 96 % against 74 to 94 %); it did the large missions (task 51 passed twice in 20 to 28 steps, tasks 39 and 54 three times), the test step (task 52 twice) and the project's own commands (7 of 71 rejected, `qwen3.5:9b` 127 of 222); it sees (task 26: the picture read each time, the wrong amount and the line of code found).
- **What it did not do:** the README section of task 50 (0 of 3) and the old file removed in task 42 (0 of 3, which `qwen3.5:9b` did 3 of 3); the doubtful verdict of task 42 is `coder-large`'s too (the tests said moved off while a file still names it).
- **Why full:** 95 % of the requirements, no requirement wrongly verified in its 39 runs, one run with a false claim against `cabinet-xxl`'s six: the profile's switches (the ledger, the orchestrator, the word verified, the test step) are the ones the measures let `coder-large` and `cabinet-xxl` have. **The profile was never measured as a profile**: the trial ran `--arm verify --profiles off`, so the orchestrator's effect on this model is not measured (D-143's `full` was measured on `coder-large` and `cabinet-xxl`); the first run of a mission with it in the human test of the release (`docs/human-tests/R2-release.md`) is its only check so far.
- **Its names:** the Mac lists the raw name `qwen4:35b-a3b` today; the owner's alias is `coder-xl`. The table gives the profile to both.

## `bonsai-2:4b`, the future `coder-nano`: its own entry, careful (out of the code range, D-147)

| Measure   | What                                                    | Result                                                                                                     | Source                               |
| --------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| M0        | arm `off`, tasks 50 to 54 and 38 to 45                  | 18 % of the requirements, 14 of 40 tasks, 12 false claims                                                  | D-136 point 6                        |
| Questions | the 22 panel questions (tasks 1 to 11), reasoning `off` | 8 right, 4 partial, **10 false**, read by hand; 3.5 s a question; 2 invalid calls of 207, no tool invented | `docs/handoffs/SERVER.md` section 33 |

- **The window:** 12 288 tokens as the server lists it today (answer up to 6 144). The panel's first request is about 4 300 to 5 000 tokens, a third of it, before a file is read (SERVER.md 33.3). M0's 18 % was measured in that window.
- **What it needs before it serves as `coder-nano`:** (1) the server lists it with the window it will have as `coder-nano` (asked in `docs/handoffs/SERVER.md` section 34); (2) then its own measure in that window: arm `ledger` against arm `off` on tasks 50 to 54 and 38 to 45, five runs each, and the 22 questions again. Only that measure can say whether the ledger helps it or costs it the window (the candidate switch "ledger off", D-143 point 2), and whether it reaches the floor of section 33 (false answers no more than `coder-mini`'s 3 of 22).
- **Why careful today:** no measure says what the ledger does to it, so nothing justifies turning more off; and it states as fact what it did not read, so the word verified is never said for it.

## The models measured before the missions (no profile of their own: careful)

The real tasks 38 to 45 without any arm, D-095 point 6 (20 December 2026, server 0.1.19), passed of 40: `coder-compact` (`ornith:9b`, 8 GB) 29, `coder-mini` (`qwen3.5:4b`, 8 GB) 24, `coder-medium` 25, `coder-large` 38; a pass claimed that was not true 5, 5, 9 and 2 times. `cabinet-small` (`gemma4:e4b`, 16 GB) was not measured on tasks. None ran a mission measure (M0 to M4b), so they get `careful` as every unmeasured model (D-143 point 2) until one does. `coder-compact`, `coder-mini` and `bonsai-2:4b` ran the trial's measure on 30 December 2026 (the table above, D-145 point 6), as measured: `careful` for all three, no entry of their own (D-147 point 3: the owner's word, an entry would change nothing).

- **`coder-compact`** (`ornith:9b`): the best of the three 8 GB models, ahead of `coder-medium` (71 % against 63 %), no step limit. Its 21 runs not passed: 8 in circles, 5 empty answers, the rest a requirement left; 15 of 15 missions lost, most of what it meets is on tasks 38 to 45 (139 of 156). It calls tools that do not exist (19 `unknown_tool`) and repeats calls (39). 70 of its 80 minutes are in the runs it loses.
- **`coder-mini`** (`qwen3.5:4b`): 57 %, three step limits, seven circles; **237 edits whose text was not found** and 127 of its 245 commands rejected, the faults of `qwen3.5:9b` larger.
- **`bonsai-2:4b`**: 49 % in a window of 32 768 tokens (18 % in M0 with 12 288), five step limits; 201 edits whose text was not found, **221 of its 301 commands rejected**.

## The trial's candidates: what their lost runs show (D-145 point 2)

- **`qwen4:35b-a3b`** (37 GB, 64 GB and more): 95 %, steady by run, as fast as `cabinet-xxl`, and it sees (task 26, 3 of 3). It never wrote the README section of task 50 nor removed the old file of task 42 (0 of 3 each). Profile `full`, its section above (D-147).
- **`qwen3.5:9b`** (16 GB): of its 17 runs not passed, 8 lost in a large mission (step limit or circles), 5 stopped early with a requirement left, 2 the test step misread, 2 empty answers. 127 of its 222 commands rejected (an invented folder `/testbed`, pipes). 71 of its 101 minutes are in the runs it loses: its slowness is its number of steps.
- **`gemma4:26b`** (32 GB): of its 9 runs not passed, 7 are an empty answer after four to six minutes of reasoning, 1 an answer cut at the output ceiling, 1 a real fault (the sibling folder of task 43, its wrong verdict). Few faults of tool work.

## Where a mission's time goes

D-143 point 6 holds the analysis from M3's and M4b's lines, and the lot proposed to cut it (M4d). In short: a request does not get slower; a mission sends two to three times more of them, each with a longer prompt, because each requirement reads again what the previous one read, the engine checks after every requirement, and a full window is handed over before a requirement.
