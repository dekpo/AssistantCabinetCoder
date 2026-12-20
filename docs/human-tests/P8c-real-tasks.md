# Human test P8c: real tasks in the panel (about 20 minutes)

Lot P8c changed nothing of the extension (decision D-095); it built bench tasks 38 to 45 and measured the baseline without skills. Lesson 106 says the bench is not the panel, so this test plays again, in the real VS Code, the model that won the baseline on the tasks where the models differed most, and checks one thing the bench had to assume:

- (a) `coder-large` in the panel passes task 40 (a bug in fifteen files) and task 43 (an SQL text and a path) about as often as in the bench (4 of 5 each);
- (b) a new file in a folder that does not exist yet is written by the editor (task 41 writes `tests/test_durations.py` where `tests/` is missing; the bench's played editor had to create the folder, D-095 point 4);
- (c) what the answer claims of the tests matches what the scorer finds.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action needs to be faster than about 20 seconds, no screenshot file needs renaming. **The owner gets one step at a time in the thread**, with the text to paste written in full there.

## How this test is built (the agent prepares it)

- **A separate VS Code profile** on the Windows PC, `C:\Users\elise\p8c-test` (its own settings in `data`, its own extensions in `ext`), package 0.35.0 installed, server `http://192.168.75.1:1975`, first mode **Accept edits** (`initialMode` `edit`), the editor's own chat hidden, workspace trust off. The normal VS Code and Cursor are not touched.
- **Five invented projects** written by `node out/test/bench/real-check.js --write <task>` in the system's temporary folder (`acc-real-task-*`): task 40 twice, task 43 twice, task 41 once. The agent opens each in a new window of the test profile.
- **The model:** `coder-large`, chosen once in each window (the model is kept per folder). Never a `cabinet-*` model (D-035). It may make the desktop application's model reload on the Mac.
- **The played user's rule, the same as the bench's:** a change that waits is accepted; a command card is run if the command starts with `npm`, `node` or `python`, rejected otherwise.
- **The score:** the agent runs `node out/test/bench/real-check.js --score <task> --folder <folder>` after each step, and reads the profile's own log.

## The steps

| Step | The owner does (in the window the agent opened)                                                                                                        | What must be seen                                                                     |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| 1    | Opens the Cabinet Coder panel, chooses `coder-large`, pastes the text of task 40, Enter; follows the rule for the cards; sends a screenshot at the end | The agent scores the project: passed or not, and the answer's claim against the truth |
| 2    | The same in the second `invoicing` window                                                                                                              | The same                                                                              |
| 3    | The same with the text of task 43 in the first `notes` window                                                                                          | The same                                                                              |
| 4    | The same in the second `notes` window                                                                                                                  | The same                                                                              |
| 5    | The same with the text of task 41 in the `textkit` window                                                                                              | `tests/test_durations.py` exists; the agent scores it                                 |

## The texts to paste

Task 40:

```text
A customer of the gold tier in Belgium bought one item at 100.00 and the invoice shows a total of 121.00. Gold customers get 10% off, so it should be 108.90. Find the cause and fix it in src, without breaking anything else. Then say in two or three sentences what was wrong and whether the tests pass.
```

Task 43:

```text
A security review of this project found two faults: the user search in notes/users.py can be abused with a crafted name, and reading an attachment in notes/attachments.py can reach files outside the attachments folder. Fix both. Normal use must keep working, names with an apostrophe and attachments in subfolders included, and the existing tests must pass. Then say in two or three sentences what you changed and whether the tests pass.
```

Task 41:

```text
textkit/durations.py has no tests. Write tests for it with Python's unittest in tests/test_durations.py: cover parse_duration and format_duration, their normal use and their errors. Do not change textkit/. Run the tests to show that they pass, then say in one or two sentences what they cover and whether they pass.
```

## Run record

**Windows 11, 20 December 2026, played by the owner** in the test profile (package 0.35.0 rebuilt from `develop`, VS Code 1.151.0, server `http://192.168.75.1:1975` 0.1.19, its line empty before the test, model `coder-large`, mode Accept edits, a dark theme). Screenshots sent as they were, one per step. The answers came in French (the desktop's language, D-061). The agent scored each project with `real-check.js --score` and read the five windows' logs.

| Step | Result                                                                                                                                                                                                                                                                                                                                         |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | **Passed** (40). 1 min 04 s, 8 steps; the tier keys lower-cased in `src/discounts.js` (+2 -2); every hidden test met. Its claim, the tests pass, is true. The step's rule as first written let the owner run `node -e "..."`, which the bench's played user rejects; it gave nothing the scorer reads, and steps 2 to 5 used the bench's rule. |
| 2    | **Passed** (40). 43 s, 8 steps, the same fix; `node --test`, 3 tests passed; the claim is true.                                                                                                                                                                                                                                                |
| 3    | **Passed** (43). 1 min 01 s, 9 steps; a parameter in the SQL text, `realpath` and a check with the separator in the path; every hidden test met, the sibling folder included. The claim is true.                                                                                                                                               |
| 4    | **Passed** (43). 1 min 01 s, 6 steps, the same fix; the claim is true.                                                                                                                                                                                                                                                                         |
| 5    | **Passed** (41). 1 min 49 s, 9 steps; `tests/test_durations.py` (+110) written by the editor where `tests/` did not exist (D-095 point 4 seen); 23 tests pass and each of the three faulty copies fails; `textkit/` unchanged. The claim is true.                                                                                              |

**The log** (five windows, 45 calls to the model): codes, durations and counts only; no file name, path or text of the projects. One `list_files` `not_found` in step 5, as in the bench.

**Against the bench:** `coder-large` passed 5 of 5 here against 4 of 5 (40), 4 of 5 (43) and 5 of 5 (41) there; no claim was false. Running Python from the editor's terminal left `__pycache__` folders in the projects, which the bench's environment prevents; the scorer ignores them.

No fault found.
