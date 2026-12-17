# Human test P7: an outside repository, web addresses, commands with `/` (about 20 minutes)

This test proves in the real VS Code what the night of 16 to 17 December 2026 built (decisions D-084 to D-087). Nothing of it was seen in an editor before.

- (a) a repository is copied after one click, read, and nothing lands in the project;
- (b) the same address again: no question;
- (c) a web page: the panel writes that it was not opened;
- (d) the `/` menu, `/review`, a command of the project's own;
- (e) the search in the history;
- (f) the copies deleted from **Manage**.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action needs to be faster than about 20 seconds, and no screenshot file needs renaming. **The owner gets one step at a time in the thread.** The agent walks every step first, in the same window (lessons 101 to 103, 106, 107).

## Before the test: the owner's answers

Given on 17 December 2026, in the morning:

1. **The version 0.31.0: yes.** Done: `package.json`, `package-lock.json`, the status line and the package name in `README.md`, `test/manifest.test.ts`, `extensionVersion` in `test/bench/context-bench.ts`.
2. **The name `open_repository` in the log: yes.** Done: `LOG_TOOL_NAMES` in `src/log.ts` and its list in `test/agent-guards.test.ts`.
3. **The contract copy** is still to do: `test/guards.test.ts` stays red for the known reason (D-080) until the owner copies the contract from the server project.

## How this test is built (the agent prepares it)

- **A separate VS Code profile**, as for P6c, with the package of the day. The normal VS Code and Cursor are not touched.
- **An invented project** in git, with one commit and then two faults that are not committed: a total that forgets the quantity, and an average that divides by zero for an empty list. It holds `.claude/commands/hello.md` with a description and `$ARGUMENTS`.
- **The model:** `coder-medium`. With `coder-mini` on the PC without a graphics card, part (a) took 3 minutes and `/review` 4.

## The steps

| Step | The owner does                                                                          | What must be seen                                                                                                   |
| ---- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| 1    | Pastes the first text below, then Enter                                                 | A card with the whole `git clone` command, and the sentence about the network                                       |
| 2    | Clicks **Run**                                                                          | The terminal **Cabinet Coder** copies, then files named `repos/expressjs/express/...` are read, and an answer comes |
| 3    | Looks at the project in the Explorer                                                    | Nothing new in the project                                                                                          |
| 4    | Opens a new conversation, pastes the second text                                        | No question; the line says **already copied on** and the day                                                        |
| 5    | Pastes the third text                                                                   | Under the answer: **Not opened: ...**                                                                               |
| 6    | Types `/` in an empty box, waits, then types `re`                                       | A menu of six commands, **/hello** among them; then **/review** alone                                               |
| 7    | Chooses **/review**, Enter, clicks **Run** on each card                                 | Both faults are found, with their file and line; no file is changed                                                 |
| 8    | Types `/hello Alpha`, Enter                                                             | The answer follows the project's own text, with the word Alpha                                                      |
| 9    | Opens **History**, types a word of a title (the agent has prepared eight conversations) | Only the titles that hold it are left                                                                               |
| 10   | Clicks the extension's name in the status bar, chooses **Delete Copied Repositories**   | A message says that the copies were deleted                                                                         |

## The texts to paste (written here without their accents, which the thread has)

```text
Etudie le depot https://github.com/expressjs/express et dis-moi en cinq lignes comment une application demarre.
```

```text
Dans https://github.com/expressjs/express, quel fichier definit app.listen ?
```

```text
Resume en trois points la page https://docs.astral.sh/uv/concepts/cache/
```

## The agent's walk, before the owner

1. Every step above, in the same window, with screenshots of the card, of the `/` menu and of the line **Not opened**, in a light and a dark theme, in a panel of 290 points.
2. A repository that does not exist: the line says **not copied**, and the answer describes nothing.
3. **Reject** on the card: the model says that it did not read the repository.
4. **Stop** during the copy of a large repository, then the same address again: the half copy is replaced.
5. The same question in **Plan**: the card asks, the copy is read.
6. An edit asked on a file of the copy: refused.
7. `/commit-message` with nothing staged, then with one staged file; `/conflicts` on a real conflict; `/init` on the small project.
8. Both terminals of Windows: PowerShell and Git Bash.
9. On `coder-medium`, five times each: the first and the third text. Is the repository opened each time? Is the page's content invented?
10. With the desktop application's build of the day: a question with a group that the file does not have. The card names the words that were not understood.

### What the walk gave (17 December 2026, VS Code 1.143.1, Windows, `coder-medium` on the Mac's server 0.1.19)

The details and figures are in D-088. In short:

| Point | Result                                                                                                                                                         |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Steps 1 to 10 seen. Step 6 failed: the descriptions in the `/` menu were cut at their start; corrected. Step 8 failed 5 of 5; corrected, then 5 of 5 right.    |
| 2     | Not copied in 2 s, no question about a password, nothing described                                                                                             |
| 3     | The call says rejected; the model says it did not read the repository                                                                                          |
| 4     | Stop ends git, which removes its part; a half copy made by hand is replaced                                                                                    |
| 5     | Plan: the card asks, the copy is read                                                                                                                          |
| 6     | Refused, "No edit was applied"                                                                                                                                 |
| 7     | `/commit-message` writes and never commits; `/conflicts` keeps both intentions and leaves the merge to the user; `/init` waits for Accept                      |
| 8     | PowerShell and Git Bash                                                                                                                                        |
| 9     | An earlier copy was answered from memory 5 of 5; corrected, read 5 of 5. The page: invented 5 of 5 with or without the sentence, "not opened" said 3 of 5 with |
| 10    | **Not shown:** the desktop application had closed                                                                                                              |

## Run record

Played by the owner on 17 December 2026, in the late morning, on the Windows PC: VS Code 1.143.1, the separate profile, a dark theme, the panel about 600 points wide, PowerShell, `coder-medium` on the Mac's server 0.1.19. The owner sent one screenshot a step (eleven in all), as they were; the agent read the calls, the files and the copies itself.

| Step | Result | What the agent saw                                                                                                                                                                                                                                                                                                        |
| ---- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | passed | First try in a conversation left open by the agent's walk, where a copy had been rejected: the model did not call `open_repository` and answered from memory, and the line "Not opened" said so. The agent's fault (lesson 113). In an empty conversation: the card, the whole `git clone`, the folder, the two sentences |
| 2    | passed | The copy in the terminal **Cabinet Coder** in a few seconds; `index.js`, `lib/express.js` and two examples read; the answer right                                                                                                                                                                                         |
| 3    | passed | Nothing new in the project (the Explorer and `git status`)                                                                                                                                                                                                                                                                |
| 4    | passed | No card; "already copied on 2026-12-17"; `lib/application.js`, line 598, checked in the copy                                                                                                                                                                                                                              |
| 5    | passed | "Not opened" under the answer; the model did not say it, and described the page from memory (as measured, D-088)                                                                                                                                                                                                          |
| 6    | passed | The six commands with their descriptions whole, **/hello** among them; `re` leaves **/review**                                                                                                                                                                                                                            |
| 7    | passed | Both faults, lines 6 and 12 to 16, with a right correction; `src/cart.js` unchanged                                                                                                                                                                                                                                       |
| 8    | failed | The model proposed to write "Welcome to the small cart, Alpha!" into `src/cart.js`, the file open in the editor; the edit failed, nothing was written, and "No edit was applied" said so. 11 runs of 12 right elsewhere. Corrected after the test (D-089)                                                                 |
| 9    | passed | About sixty conversations; `conflicts` leaves one                                                                                                                                                                                                                                                                         |
| 10   | passed | "The copied repositories were deleted."; the folder of the copies empty on the disk                                                                                                                                                                                                                                       |
