# Human test P8b: skills the model chooses (about 10 minutes)

This test proves in the real VS Code what Lot P8b built (decision D-094):

- (a) **Manage > Skills** lists the skills found, each with its place (this project, your own) and a tick;
- (b) a request that a skill fits shows a step **Skill** with its name, and the answer follows the skill;
- (c) a request that no skill fits shows no **Skill** step;
- (d) a skill unticked in **Manage > Skills** is no longer offered, and the note above the composer counts one skill less;
- (e) the log counts the skills (`skills=`) and names none.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action needs to be faster than about 20 seconds, and no screenshot file needs renaming. **The owner gets one step at a time in the thread**, with every text to paste written in full there.

## How this test is built (the agent prepares it)

- **A separate VS Code profile** on the Windows PC, `C:\Users\elise\p8b-test` (its own settings and extensions), with package 0.35.0 installed, the server `http://192.168.75.1:1975` set, the editor's own chat hidden, the folder trusted. The normal VS Code and Cursor are not touched.
- **An invented project**, `C:\Users\elise\p8b-test\project`: the shop project of bench task 37, with two of its skills in the project's `.agents/skills` (`changelog-entry`, `regex-explain`).
- **One skill in the user's own folder**, `C:\Users\elise\.agents\skills\error-message`, the third skill of task 37. This folder is also read by other tools (Codex, Cursor and others) while it exists; the agent removes it at the end of the test and says so.
- **The model:** `coder-medium`, mode **Manual**. Never a `cabinet-*` model (D-035).

## The steps

| Step | The owner does                                                                                                                         | What must be seen                                                                                          |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| 1    | Clicks the extension's name in the status bar, chooses **Skills**, sends a screenshot, then presses Escape                             | Three skills, all ticked: `changelog-entry` and `regex-explain` (this project), `error-message` (your own) |
| 2    | **New** tab; pastes the first text, Enter; sends a screenshot at the end                                                               | A step **Skill** `changelog-entry`; the answer starts with `[CL-7Q]`                                       |
| 3    | **New** tab; pastes the second text, Enter; sends a screenshot at the end                                                              | A step **Skill** `error-message`; the message ends with `(ERR-KESTREL)`                                    |
| 4    | **New** tab; pastes the third text, Enter; sends a screenshot at the end                                                               | No step **Skill**; the answer says what `total` returns                                                    |
| 5    | Status bar > **Skills**, unticks `changelog-entry`, OK; **New** tab; pastes the first text again, Enter; sends a screenshot at the end | No step **Skill**; the note above the composer says 2 skills                                               |
| 6    | Opens **Show Output** (Command Palette: `Assistant Cabinet Coder: Show Output`) and sends a screenshot                                 | The agent reads it: `skills=3` then `skills=2`, `tool=use_skill`, and no skill's name or text              |

## The texts to paste

```text
Write a changelog line for this change: the function total in src/cart.js now rounds to two decimals.
```

```text
Write the error message a user sees when the upload of a file fails because it is too large.
```

```text
What does the function total in src/cart.js return?
```

## Run record

**Windows 11, 19 December 2026, played by the owner** in the test profile (package 0.35.0, server `http://192.168.75.1:1975` 0.1.19, model `coder-medium`, mode Manual, a dark theme). The status bar item reads **Cabinet: connected**, not the extension's name: the step was corrected in the thread. Screenshots sent as they were: 1 the panel before step 1, 2 step 1, 3 to 6 steps 2 to 5. The agent read the log in the profile's own log files for step 6.

| Step | Result                                                                                                                                                                                                                                                                                                 |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1    | **Passed.** "Skills the model may choose": `changelog-entry` and `regex-explain` (this project), `error-message` (your own (~/.agents/skills)), each with its description, all ticked. The note above the composer read "Skills the model may use: 3 skills."                                          |
| 2    | **Passed.** A step **Skill** `changelog-entry` · no file, then "[CL-7Q] ..." (in French: the desktop's language, D-061).                                                                                                                                                                               |
| 3    | **Passed.** A step **Skill** `error-message`, then a two-sentence message ending "(Erreur : ERR-KESTREL)": the mark is there, with a French word the skill did not ask for.                                                                                                                            |
| 4    | **Passed.** No skill: `list_files` twice and `read_file`, then the right answer.                                                                                                                                                                                                                       |
| 5    | **Passed.** `changelog-entry` unticked: the note read 2 skills and no skill was used. Without it the model searched, created `CHANGELOG.md` and also changed `total` in `src/cart.js` to round (two edits, each accepted by the owner): what the skill's "do not change any file" prevented in step 2. |
| 6    | **Passed (read by the agent).** `skills=3` on the calls of steps 2 to 4, `skills=2` on step 5, `tool=use_skill` twice; no skill's name, description or text, and no file name.                                                                                                                         |

No fault found.
