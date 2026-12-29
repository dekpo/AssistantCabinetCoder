# What the measures say of each model

The project's knowledge of the models the panel runs (D-143). One section per model alias, with what each measure of the missions found, and the profile the extension gives it (`src/profiles.ts`). Every later measure adds its lines here; a figure never stands without its source.

**The measures.** Tasks 50 to 54 are the missions (four to six requirements each, 145 requirements over five runs of the five tasks); tasks 38 to 45 are the real tasks (one passes or fails, 40 runs over five runs of the eight). All of them on the Windows PC against the Mac's server, five runs each, mode Accept edits, commands on.

| Measure | Arm                                                  | Version | Source                                                                                  |
| ------- | ---------------------------------------------------- | ------- | --------------------------------------------------------------------------------------- |
| M0      | `off` (nothing of the mission plan)                  | 1.1.0   | D-136 point 3, `docs/human-tests/M0-mission-bench.md` (the lines are no longer on disk) |
| M2      | `ledger` (the mission's list and card)               | 1.3.0   | D-138 point 13, `docs/human-tests/M2-ledger.md` (the lines are no longer on disk)       |
| M3      | `verify` (the ledger and the engine's checks)        | 1.4.0   | D-139 point 12, `C:\Users\elise\m3-measure\`                                            |
| M4      | `full` (and the orchestrator), stopped after 13 runs | 1.5.0   | D-140 point 11, `C:\Users\elise\m4-measure\`                                            |
| M4b     | `full`, with the proof of D-142                      | 1.5.1   | D-142 point 8, `C:\Users\elise\m4b-measure\`                                            |
| M4c     | `full --profiles on`, `coder-medium` only            | 1.6.0   | D-143, `C:\Users\elise\m4c-measure\`                                                    |

**The profiles** (D-143 point 2): **full** (the ledger, the orchestrator, the word verified) and **careful** (the ledger only; a requirement whose checks pass stays implemented, and its card says why). A model no measure ran gets careful.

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
- **Its place in the range:** whatever the rules, 31 % to 61 % of the missions' requirements, against 89 % to 100 % for `coder-large`. The owner asked on 29 December 2026 for a replacement in the 16 GB place (`docs/handoffs/SERVER.md` section 35).
- **Lot M4c's measure** (D-143 points 7 and 10): `careful`, tasks 50 to 54 and 38 to 45, five runs. No wrong verdict, the time back to 57 s; but 40.7 % on tasks 50 to 54 (the rule asked 61 %) and task 44 at 2 of 5 against M0's 4. The careful profile still ran M3's test step (a test first, a code change refused before it), which is what hurt this model in M3: its level was M3's, not the ledger's.

## `bonsai-2:4b`, the future `coder-nano`: its own entry, careful

| Measure   | What                                                    | Result                                                                                                     | Source                               |
| --------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| M0        | arm `off`, tasks 50 to 54 and 38 to 45                  | 18 % of the requirements, 14 of 40 tasks, 12 false claims                                                  | D-136 point 6                        |
| Questions | the 22 panel questions (tasks 1 to 11), reasoning `off` | 8 right, 4 partial, **10 false**, read by hand; 3.5 s a question; 2 invalid calls of 207, no tool invented | `docs/handoffs/SERVER.md` section 33 |

- **The window:** 12 288 tokens as the server lists it today (answer up to 6 144). The panel's first request is about 4 300 to 5 000 tokens, a third of it, before a file is read (SERVER.md 33.3). M0's 18 % was measured in that window.
- **What it needs before it serves as `coder-nano`:** (1) the server lists it with the window it will have as `coder-nano` (asked in `docs/handoffs/SERVER.md` section 34); (2) then its own measure in that window: arm `ledger` against arm `off` on tasks 50 to 54 and 38 to 45, five runs each, and the 22 questions again. Only that measure can say whether the ledger helps it or costs it the window (the candidate switch "ledger off", D-143 point 2), and whether it reaches the floor of section 33 (false answers no more than `coder-mini`'s 3 of 22).
- **Why careful today:** no measure says what the ledger does to it, so nothing justifies turning more off; and it states as fact what it did not read, so the word verified is never said for it.

## The models measured before the missions (no profile of their own: careful)

The real tasks 38 to 45 without any arm, D-095 point 6 (20 December 2026, server 0.1.19), passed of 40: `coder-compact` (`ornith:9b`, 8 GB) 29, `coder-mini` (`qwen3.5:4b`, 8 GB) 24, `coder-medium` 25, `coder-large` 38; a pass claimed that was not true 5, 5, 9 and 2 times. `cabinet-small` (`gemma4:e4b`, 16 GB) was not measured on tasks. None ran a mission measure (M0 to M4b), so they get `careful` as every unmeasured model (D-143 point 2) until one does.

## Where a mission's time goes

D-143 point 6 holds the analysis from M3's and M4b's lines, and the lot proposed to cut it (M4d). In short: a request does not get slower; a mission sends two to three times more of them, each with a longer prompt, because each requirement reads again what the previous one read, the engine checks after every requirement, and a full window is handed over before a requirement.
