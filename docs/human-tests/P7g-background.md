# Human test P7g: commands in the background, `@terminal` (about 15 minutes)

This test proves in the real VS Code what Lot P7g built (decision D-091):

- (a) a command that does not end by itself goes to the background after a click, and the answer goes on;
- (b) the line above the message box names it, with **Show** and **Stop**;
- (c) its end is written under the answer by the panel, and the next message carries it;
- (d) `@terminal` puts the last command of the user's own terminal in a message;
- (e) a reload says the end was not seen, never a success.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action needs to be faster than about 20 seconds, and no screenshot file needs renaming. **The owner gets one step at a time in the thread**, with every text to paste written in full there.

## How this test is built (the agent prepares it)

- **A separate VS Code profile** on the Windows PC, `C:\Users\elise\p7g-test` (its own settings and extensions), with package 0.32.0 installed, the server `http://192.168.75.1:1975` set, the editor's own chat hidden, the folder trusted. The normal VS Code and Cursor are not touched.
- **An invented project**, `C:\Users\elise\p7g-test\project`: `npm run dev` starts a pretend server that writes a line every 3 seconds and never ends; `npm test` fails, because `total()` in `src/cart.js` forgets the quantity.
- **The model:** `coder-medium`, mode **Manual**. Never a `cabinet-*` model: those are the desktop application's (D-035), even when the server lists one among the code models (it listed `cabinet-small` and `cabinet-xxl` on 17 December 2026).
- **On the Mac**, the same steps 1 to 6 with the package 0.32.0 and the same project, in zsh (the lot asks for both systems). The agent has no key to the Mac: how the files get there is settled with the owner before.

## The steps

| Step | The owner does                                                                                                   | What must be seen                                                                                                               |
| ---- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Pastes the first text, Enter; when the card asks, clicks **Run**                                                 | The card says the command will run in the background; a terminal named **Cabinet Coder: npm run dev** opens; the answer goes on |
| 2    | Looks above the message box                                                                                      | A line **In the background**: number 1, `npm run dev`, its time, **Show**, **Stop**                                             |
| 3    | Pastes the second text, Enter                                                                                    | The model reads the new lines of the server (a step **Command output**)                                                         |
| 4    | Clicks **Stop** on the line                                                                                      | The line goes; under the last answer, in grey: **Background command 1 (npm run dev): stopped**                                  |
| 5    | Opens a terminal of its own (Terminal, New Terminal), types `npm test`, Enter; then in the panel types `@ter`    | The menu shows **Terminal 1** with **last: npm test**; once chosen, the mark under the box says how many lines go               |
| 6    | Adds the third text after the reference, Enter                                                                   | The answer names the failure (`total()` forgets the quantity) and its exit code 1                                               |
| 7    | Pastes the first text again, clicks **Run**, then reloads the window (Developer: Reload Window), opens the panel | The conversation says that the end of command 1 was **not seen** (result unknown), never that it passed                         |

## The texts to paste (written here without their accents, which the thread has)

```text
Lance le serveur de developpement de ce projet avec npm run dev. Il ne s'arrete jamais tout seul.
```

```text
Que dit le serveur depuis qu'il tourne ?
```

```text
Pourquoi ce test echoue-t-il ?
```

## The agent's walk, before the owner

1. Every step above, in the same window, with screenshots of the card, the line and the marks, in a light and a dark theme, in a panel of 290 points.
2. **Run in background** offered after five seconds on a command the model did not ask to send there (`npm run dev` asked plainly), then clicked; after two minutes, the third choice beside Wait and Stop.
3. Three commands in the background (three tabs), then a fourth: refused, and the card says why.
4. A tab closed while its command runs: the note, then the end written in the conversation, opened again from History.
5. A conversation deleted while its command runs: the command is stopped, and the note says so.
6. In **Auto**, `npm run dev` on the list: it goes to the background without a question.
7. `@terminal` with no command typed since the window opened, and with `@terminal:9`.
8. Both terminals of Windows: PowerShell and Git Bash.
9. The log (Show Output): `tool=command_output`, no command, no output.

### What the walk gave

**Not walked by the agent (17 December 2026):** this session had no control of the screen, and no key to the Mac. The package is built and installed in the test profile, the project is ready; every behaviour above is covered by the tests without the editor (`test/session-background.test.ts`, `test/webview-background.test.ts`, `test/background.test.ts`, 49 tests), which found and corrected three faults (D-091). What only VS Code can show (the terminal's name, the shell integration of the user's terminals, the transient terminal closed by a reload) is **expected, not yet seen**.

## Run record

**Windows 11, 17 December 2026, played by the owner** in the test profile (VS Code 1.143.1, package 0.32.0, server `http://192.168.75.1:1975`, model `coder-medium`, mode Manual, theme Dark Modern). Screenshots sent as they were: 3 shows steps 1 and 2, 4 step 3, 5 step 4, 6 step 4 again after the fixes, 7 and 8 step 5 in PowerShell, 9 and 10 step 5 in Git Bash, 11 the mark of step 5, 12 step 6, 13 step 7. The agent checked the saved conversation files for steps 6 and 7.

| Step | Result                                                                                                                                                                                                                                                                                                                                                          |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | **Passed.** The card said "in the background as number 1", the terminal **Cabinet Coder: npm run dev** ran, the answer went on.                                                                                                                                                                                                                                 |
| 2    | **Passed.** The line **In the background**: 1, `npm run dev`, its time, **Show**, **Stop**.                                                                                                                                                                                                                                                                     |
| 3    | **Passed.** A step **Command output 1 · still running**, and an answer that described the server's lines. The model told the user to call `command_output` (fault 2).                                                                                                                                                                                           |
| 4    | **Failed, then passed after a fix.** The line went, but the end said **exit code 1**: npm on Windows ends with 1 on Ctrl+C (fault 1). Played again on the fixed package: **Background command 1 (npm run dev): stopped**, and the model named only the Stop button.                                                                                             |
| 5    | **Passed in Git Bash.** In a PowerShell terminal, Windows refused `npm.ps1` (scripts disabled, the system's default, left as it is) and the menu said "no command seen since the window opened" for a terminal where a command was typed (fault 3). In Git Bash: **Terminal 1 · bash, last: npm test**, then the mark **Terminal 1 (bash): 6 lines of output**. |
| 6    | **Passed.** The mark **terminal:1 · whole** under the message; the answer named `total()` forgetting the quantity in `src/cart.js`. The saved message carried "its last command was npm test. The terminal reports exit code 1." and the 6 lines; the answer did not repeat the code, the model's choice.                                                       |
| 7    | **Passed.** After the reload: **Background command 1 (npm run dev): the window closed while it ran, and its terminal with it: result unknown**. The model's answer before the reload still named `command_output` (the third fix, in the system prompt, came after).                                                                                            |

**Faults found and fixed during the run** (each with a test, D-091):

1. A command in the background stopped by the user was said ended with the program's exit code (1 for npm on Windows): its end is now **stopped**, whatever the code; a command that ends by itself keeps its code.
2. The model told the user to call `command_output`, its own tool: the tool's description, the result that sends a command to the background, and the system prompt for commands now say that the tools are the model's alone and are never named to the user.
3. A terminal VS Code cannot follow (shell integration off, as in a Windows PowerShell that refuses scripts) was said to have "no command seen": the menu, the mark and what the model reads now say that its commands cannot be followed, and point to Git Bash.
4. Found while checking the tests: on Windows, a conversation saved while it was being read failed (`EPERM`, 105 of 200 saves in a measure), so the end of a command written in a closed tab's file could be lost. `store.ts` now tries the rename again, a little later each time, for about ten seconds at most.

**Left for later:** the `@` menu's title says **Files and folders** when it lists terminals too. A test of the agent loop (`test/session-agent.test.ts`, "follows the next message after a stopped loop") fails about one run in three on this PC, also at commit 2235cc0: older than this lot, proposed to the owner as a session of its own.

**macOS, 17 December 2026, played by the owner** with the fixed package 0.32.0 (from `p7g-mac.zip`), installed in the owner's own VS Code, the project unzipped in `~/Downloads/p7g-mac/project`, zsh, model `coder-medium`, mode Manual. Screenshots sent as they were: 15 shows step 1 (the card: "It will run in the background"), 14 steps 2 and 3, 18 and 19 steps 4 to 6, 17 the terminal of step 5, 20 step 7 before the reload, 16 after it.

| Step | Result                                                                                                                                                                                                                                                                          |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | **Passed.** The card said before **Run** that the command would run in the background; then "in the background as number 1", the terminal **Cabinet Coder: npm run dev**, the answer went on.                                                                                   |
| 2    | **Passed.** The line **In the background**: 1, `npm run dev`, 43 s, **Show**, **Stop**.                                                                                                                                                                                         |
| 3    | **Passed.** A step **Command output 1 · still running**; the answer described the server's lines. The model named only the Stop button, never `command_output` (fix 2 holds).                                                                                                   |
| 4    | **Passed.** **Background command 1 (npm run dev): stopped** (fix 1 holds on macOS too).                                                                                                                                                                                         |
| 5    | **Passed.** `npm test` in zsh failed as meant; `@terminal:1` was chosen (its menu was not captured).                                                                                                                                                                            |
| 6    | **Passed.** The mark **terminal:1 · whole**; the model found `total()`, proposed the edit (accepted by the owner), ran `npm test` after **Run**: **Last command: npm test (exit code 0)**, "the total is now 11".                                                               |
| 7    | **Passed.** After the reload: **Background command 2 (npm run dev): ended, result unknown**. On macOS the terminal reported an end without an exit code before the window went (`unknown`), where Windows saw none (`closed`); both say the result is unknown, never a success. |

**The lot passed its human test on Windows and on macOS.** Nothing new was found on the Mac.
