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
- **The model:** `cabinet-medium`, mode **Manual**.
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

Not played yet.
