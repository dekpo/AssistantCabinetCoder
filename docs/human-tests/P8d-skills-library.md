# Human test P8d: the extension's skills, measured (about 10 minutes)

Lot P8d wrote five skills for the extension and measured each on the bench's real tasks (decision D-097). None met its measure, so package 0.36.0 ships none. This test proves in the real VS Code what the owner can see of it:

- (a) **Manage > Skills** lists no skill of the extension (no place **Cabinet Coder**): with no skill in the project nor in the home folder, it says that no skill was found;
- (b) the panel works as before on a request to write tests: no step **Skill**, and no note about skills above the composer;
- (c) the owner's blind look at ten pages of bench task 38, five made with the skill `design-interface` offered and five without, before the key is given.

The agent checks by itself that the package holds no `skills/` folder (57 files, as 0.35.0).

Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action needs to be faster than about 20 seconds, and no screenshot file needs renaming. **The owner gets one step at a time in the thread**, with every text to paste written in full there.

## How this test is built (the agent prepares it)

- **A separate VS Code profile** on the Windows PC, `C:\Users\elise\p8d-test` (its own settings and extensions), with package 0.36.0 installed, the server `http://192.168.75.1:1975` set, the editor's own chat hidden, the folder trusted. The normal VS Code and Cursor are not touched.
- **An invented project**, `C:\Users\elise\p8d-test\project`: the `textkit` project of bench task 41, written from the bench's own files, with no skill in the project and none in the owner's home folder (`C:\Users\elise\.agents\skills` absent; the agent checks it).
- **The ten pictures**, `C:\Users\elise\p8d-blind`: `page-01` to `page-10`, each as `wide` (1 024 pixels) and `narrow` (360 pixels), drawn by `test/bench/design-check.ts --blind` among the pages whose task passed. The key stays with the agent until the owner has chosen.
- **The model:** `coder-medium`, mode **Accept edits**. Never a `cabinet-*` model (D-035). Each command waits for the owner's click on **Run**.

## The steps

| Step | The owner does                                                                                                                                                | What must be seen                                                                                                           |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 1    | Clicks **Cabinet: connected** in the status bar, chooses **Skills**, sends a screenshot, then presses Escape                                                  | "No skill found. ..." and no row of place **Cabinet Coder**                                                                 |
| 2    | **New** tab; pastes the text below, Enter; clicks **Run** on each command it asks; sends a screenshot at the end                                              | No step **Skill**; no "Skills the model may use" above the composer; `tests/test_durations.py` created (the agent reads it) |
| 3    | Opens the folder `C:\Users\elise\p8d-blind`, looks at the ten pages at leisure (each in two widths), and writes in the thread the five numbers she likes best | The agent then gives the key and how many of her five were made with the skill offered                                      |

## The text to paste

```text
textkit/durations.py has no tests. Write tests for it with Python's unittest in tests/test_durations.py: cover parse_duration and format_duration, their normal use and their errors. Do not change textkit/. Run the tests to show that they pass, then say in one or two sentences what they cover and whether they pass.
```

## Choices made without the owner (D-096)

Listed in the message that opens this test, each the recommended option (D-097 point 5):

1. The arm "without" of a skill is P8c's five runs and five of the same day, not ten new runs.
2. The descriptions start with "Call this first when ...": a probe found it neither better nor worse than "Use when ...".
3. The design check "an empty bill" counts a total of 0.00 shown as if nothing were wrong as a fault.
4. The rule "no task loses more than one run of five" is applied as written, so `write-tests`, which met its own bar (29 of 30 against 23), is not shipped. Its measured text is kept in `C:\Users\elise\p8d-keep` until this test ends, if the owner decides otherwise.
5. The five skills are not kept in the repository.
6. With no skill, `package.json` does not name `skills/**` (the packager refuses a pattern that matches nothing).
7. `package-lock.json` carries the new version 0.36.0.
8. The blind pictures are drawn among the pages whose task passed, so that a broken page does not tell its arm.

## Run record

**Windows 11, 20 December 2026, played by the owner** in the test profile (package 0.36.0, server `http://192.168.75.1:1975` 0.1.19, model `coder-medium`, mode Accept edits, a dark theme). Screenshots sent as they were: 1 step 1, 2 step 2. The agent checked beforehand that the package holds 57 files and no `skills/` folder, and that `C:\Users\elise\.agents\skills` does not exist.

| Step | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | **Passed.** **Manage > Skills** answered with the notice "No skill found. A skill is a folder with a SKILL.md, in .agents/skills of the ...": no skill of the extension.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 2    | **Passed.** No step **Skill** and no "Skills the model may use" above the composer; "Worked 58 s · 15 steps"; `tests/test_durations.py` created (38 lines), the four files of `textkit/` and the README byte for byte as written (read by the agent). The model wrote that the tests all pass; the agent ran them: 7 tests, 1 failure (`test_parse_invalid` expects a `ValueError` the code does not raise). The panel's own line said so, "Tests failed after the last change: python -m unittest discover -s tests (exit code 1)" (P8a's line, as meant). The model also tried a heredoc in PowerShell, which failed (a known fault of the small models on Windows, not of this lot). The owner asked how **Accept edits** differs from **Manual**: answered in the thread (edits applied at once with Undo, against each edit waiting for Accept; commands wait for **Run** in both). |
| 3    | **Done.** The owner ranked the ten pages without the key: best 04 and 08; middle 01, 02, 06, 07; poor 03, 05, 09, 10. With the key: of the six best and middle, two were made with `design-interface` offered (04, 07) and four without; of the four poor, three with (03, 09, 10). The skill did not make pages the owner prefers, which agrees with the count of D-097; the model weighed more than the skill (every `coder-compact` page best or middle, four of five `coder-medium` pages poor).                                                                                                                                                                                                                                                                                                                                                                                     |

No fault of this lot found.
