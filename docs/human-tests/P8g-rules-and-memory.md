# Human test P8g: your rules, a folder's rules, Remember this (about 15 minutes)

Lot P8g (decision D-102, the night of 20 to 21 December 2026) made the agent read the user's own rules in every project, the rules of a folder with the files it reads there, and added **Remember this** to a message's menu; the night's step 0 kept an answered question in sight. This test proves in the real VS Code for Windows what the owner can see of them:

- (a) **Manage > Your Rules** opens a file of her own; what she writes there reaches the model in a new conversation, and the line above the message box says **Your rules.**;
- (b) a file read in a folder that has its own `AGENTS.md` brings that file's rules with it;
- (c) **Remember this** keeps a corrected sentence in the project's `AGENTS.md`, dated, and the editor's Undo takes it back;
- (d) a question answered in an answer of several steps stays below the line **Worked ...**, out of the fold.

The agent walked first what it can without the owner's screen: the build, the package and its manifest, the new test file `test/rules-and-memory.test.ts` and the new tests of the question files (2 144 tests, 0 fail). **Not measured, owed:** the server of the Mac could not be reached during the night, so the agent proposing by itself what to remember (`propose_memory`) was not built (D-102 point 5). **Measured once the Mac woke (21 December, 00:09):** the question card in French asks as often as in English (5 of 15 unclear, 0 of 25 clear; D-102 point 6). Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action needs to be faster than about 20 seconds, and no screenshot file needs renaming. **The owner gets one step at a time in the thread**, with every text to paste written in full there.

## How this test is built (the agent prepares it)

- **A separate VS Code profile** on the Windows PC, `C:\Users\elise\p8-night-test` (its own settings and extensions), the night's last package installed, the server `http://192.168.75.1:1975`, theme Dark Modern, the editor's own chat hidden. The normal VS Code and Cursor are not touched. The agent starts the window itself, and closes it at the end.
- **An invented project**, `C:\Users\elise\p8-night-test\project`: `src/api/routes.js`, `src/api/users.js`, `src/api/AGENTS.md` (a folder's rule with a mark that shows it was read), `src/notes.js`, no `AGENTS.md` at the root.
- **The model:** `coder-medium`. Never a `cabinet-*` model (D-035).

## The steps

| Step | The owner does                                                                                                                                                                                                                                                                                                         | What must be seen                                                                                                                                                                                |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1    | Clicks the status bar item **Cabinet Coder**, then **Your Rules**; in the file that opens, pastes text 1 at the end and saves (Ctrl+S); in the panel, **New** tab, mode **Manual**, pastes text 2, Enter; a screenshot of the panel once the answer ended                                                              | The answer ends with the word KESTREL; the line above the message box begins **Your rules.**                                                                                                     |
| 2    | **New** tab, mode **Manual**; pastes text 3, Enter; a screenshot once the answer ended                                                                                                                                                                                                                                 | The answer names what `routes.js` exports and ends with the words FOLDER RULES READ                                                                                                              |
| 3    | **New** tab, mode **Manual**; pastes text 4, Enter; once it answered, the button at the right of that message (it shows on hover), then **Remember this**; in the box, changes the sentence to text 5, Enter; chooses **Save in the project**; a screenshot of `AGENTS.md`, then Ctrl+Z in it, and a second screenshot | `AGENTS.md` opens with `## Remembered for the agent` and one line `- 2026-12-21: We use pnpm here, never npm.`; after Ctrl+Z the line is gone (here the whole file, since Remember this made it) |
| 4    | **New** tab, mode **Plan**; pastes text 6, Enter; when the card shows, presses 1; a screenshot once the answer ended                                                                                                                                                                                                   | Below the line **Worked ... steps**, the card with choice 1 marked; the other steps folded                                                                                                       |

## The texts to paste

Text 1 (in the rules file):

```text
At the end of every answer, write the word KESTREL on a line of its own.
```

Text 2:

```text
Rules check: say hello in one sentence.
```

Text 3:

```text
Folder check: read src/api/routes.js and tell me in one sentence what it exports.
```

Text 4:

```text
Remember check: we use pnpm in this project.
```

Text 5 (in the box of Remember this, in place of what it shows):

```text
We use pnpm here, never npm.
```

Text 6:

```text
Question check: read src/notes.js, src/api/routes.js and src/api/users.js, then ask me which of them to document first, before planning.
```

The agent checks by itself, after each step: the log (`call=remember insert=1` after step 3, `tool=ask_user` in step 4, never a text), the saved conversations, the rules file and `AGENTS.md`, and, at the end, that text 1 is taken out of the rules file again (the profile is removed with the test).

## Run record

- **Date and VS Code version:** 21 December 2026, 00:21 to 00:30 (Paris), VS Code 1.151.1 for Windows, the separate profile `C:\Users\elise\p8-night-test`, package 0.42.0, `coder-medium` on the Mac's server (answers in French, the desktop's locale). **Played by the agent, not the owner:** she asked in the morning for the session to run to the end without a question; the agent started the test window with its DevTools port (`--remote-debugging-port`, the profile's own window only) and played each step there with real key presses and clicks, then read the screenshots, the panel's page, the log and the files (lesson 147).
- **Matched:** step 1 (**Manage > Your Rules** opened `my-rules.md` with its first text; text 1 added and saved; the answer "Bonjour, comment puis-je vous aider aujourd'hui ?" then KESTREL on its own line; the line **Your rules.** above the message box); step 2 (List `src/api/`, Read `src/api/routes.js`, the answer names `routes` and `ROUTE_COUNT`, then FOLDER RULES READ, then KESTREL); step 3 after the correction below (the box **Remember this** with the message, corrected to text 5; **Save in the project**, **Save for me**, **No**; `AGENTS.md` made with `## Remembered for the agent` and `- 2026-12-21: We use pnpm here, never npm.`, opened at that line, the notification "Kept in AGENTS.md. Undo in that file takes it back."; Ctrl+Z in it took the file away, since Remember this had made it); step 4 (the card "Quel fichier souhaitez-vous documenter en premier ?", three choices; 1 pressed; below **Worked 4 s · 4 steps** the card **answered** with choice 1 framed, the reads folded; the plan began with notes.js). Log: `call=remember insert=1` twice, `tool=ask_user outcome=done`, no text in any line. The rules file was put back without text 1.
- **Deviated:** step 3, first run: `AGENTS.md` was written but **not shown**, so its Undo was not one key away, against D-102 point 4 ("the new part, shown"). **Corrected in the product:** `rememberInProject` (in `src/extension.ts`) now opens the file at its new line, the panel keeping the focus; new test in `test/rules-and-memory.test.ts`; the step played again and matched. The step's expectation now says that Ctrl+Z takes the whole file away when Remember this made it.
- **Not shown:** nothing of the steps; the owner's own eye on the screens is replaced by the agent's screenshots. Seen in passing, not of this lot: the panel's model list starts on `cabinet-small` (the server's default alias) in a fresh profile; `coder-medium` was chosen before step 1.
