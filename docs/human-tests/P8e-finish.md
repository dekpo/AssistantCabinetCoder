# Human test P8e: the small faults that disappoint (about 15 minutes)

Lot P8e corrected the small faults that a first user meets (decision D-099). This test proves in the real VS Code for Windows what the owner can see of them:

- (a) a file saved in Windows-1252 is changed by the agent and stays in Windows-1252;
- (b) a change that this encoding cannot hold is refused in plain words, the file untouched;
- (c) at 290 points, while an answer runs, the model's name and the mode are whole;
- (d) the chosen row of the `/` menu is readable in a dark theme;
- (e) four tabs at 290 points: no scroll bar under them;
- (f) a total by category of a CSV: the desktop application computes it, the card and the answer agree.

The agent already walked every step in the same window (below). Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action needs to be faster than about 20 seconds, and no screenshot file needs renaming. **The owner gets one step at a time in the thread**, with every text to paste written in full there.

## How this test is built (the agent prepares it)

- **A separate VS Code profile** on the Windows PC, `C:\Users\elise\p8e-test` (its own settings and extensions), package 0.37.0 installed, the server `http://192.168.75.1:1975`, theme Dark Modern, the editor's own chat hidden. The normal VS Code and Cursor are not touched. The agent starts the window itself, and closes it at the end.
- **An invented project**, `C:\Users\elise\p8e-test\project`: `notes-1252.txt` (two lines in Windows-1252, with an e acute and a euro sign) and `data/depenses-site-5.csv` (a copy of an invented account of the desktop's test folder, in Windows-1252).
- **The desktop application**: the development build already compiled on this PC, started by the agent for step 6 only and closed by it after (the installed 0.2.7 refuses the extension's channel).
- **The model:** `coder-medium`, mode **Manual**. Never a `cabinet-*` model (D-035).

## The steps

| Step | The owner does                                                                                                                      | What must be seen                                                                                 |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 1    | Pastes text 1, Enter; clicks **Accept** on the change; sends a screenshot of the whole window                                       | The file changed, its letters right; **Windows 1252** in the status bar                           |
| 2    | **New** tab; pastes text 2, Enter; sends a screenshot once the answer ended                                                         | "No edit was applied"; the model says that the encoding cannot hold the arrow; the file as it was |
| 3    | Drags the panel's left edge to make it as narrow as it goes; **New** tab; pastes text 3, Enter; sends a screenshot while it answers | The model's name on a line of its own, whole; **Manual** whole                                    |
| 4    | Types `/` alone in the message box; sends a screenshot; presses Escape                                                              | The first row chosen, its description readable on the blue                                        |
| 5    | Opens tabs with **New** until there are four; sends a screenshot of the top of the panel                                            | No scroll bar under the tabs; the chosen tab in sight                                             |
| 6    | (The agent says when the application is ready.) **New** tab; pastes text 4, Enter; sends a screenshot once the answer ended         | A card **Calculation** with 8794.86, 6962.19 and 8612.38; the answer gives the same three figures |

## The texts to paste (written here without their accents, which the thread has)

Text 1:

```text
Dans notes-1252.txt, remplace "3 EUR" par "3,50 EUR". Rien d'autre.
```

Text 2:

```text
Dans notes-1252.txt, remplace "The : 2 EUR" par "The -> 2 EUR" (avec la vraie fleche). Rien d'autre.
```

Text 3:

```text
Explique en dix phrases ce que fait le fichier notes-1252.txt.
```

Text 4:

```text
Quel est le total de Debit par Categorie dans data/depenses-site-5.csv ?
```

In the thread, text 1 has the euro sign and text 2 has the euro sign, the accent of "The" and the arrow itself.

The agent checks by itself, after each step: the bytes of `notes-1252.txt` on the disk (`E9` for the accent, `80` for the euro, CRLF line ends), the log's tool lines (`propose_edit`, `compute_table`), and the figures of the card against the file.

## The agent's walk (20 December 2026)

VS Code 1.151.1, Windows 11, the owner's PC; the Mac's server 0.1.19 (`coder-medium`, its line empty before and after) and the stub gateway for the pictures.

| What                                                      | Result                                                                                                                                    |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| An edit of a Windows-1252 file, then Undo                 | The diff with the right letters; after Accept the bytes in Windows-1252 with CRLF, "Windows 1252" in the status bar; Undo, the same bytes |
| An arrow asked in that file                               | Refused, explained by the model, "No edit was applied: the only one failed.", the file untouched                                          |
| 290, 400, 600 points, Light Modern and Dark Modern        | Six pictures looked at: two rows of the toolbar at 290 with the model's name whole while it runs, one row at 400 and 600; tables whole    |
| The `/` menu's chosen row, four themes                    | Contrast of its description 6.31, 4.53, 17.49, 12.33 (before: 1.78, 1.67, 9.03, 5.05)                                                     |
| Four tabs at 290                                          | No bar; the strip overflows by 12 points, the first tab partly out of sight, the chosen one in sight                                      |
| Question (a), five new conversations, the application on  | `compute_table` at the first step 5 of 5; the card's figures right 5 of 5                                                                 |
| "The week of 12 January", before and after the correction | Before: the model wrote week figures of its own, wrong; after: none of its own in 5, but 3 of 5 gave the month's totals as the week's     |
| Point 10 of P7 (`not_understood`)                         | Not shown: the engine never sent it for three kinds of question                                                                           |

## Run record

20 December 2026, the owner, VS Code 1.151.1 for Windows (the test profile), `coder-medium` on the Mac's server, mode Manual. The screenshots were sent in the thread, one per step, in order.

| Step | Result                                                                                                                                                                                                                                                                                                                                                              |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Passed: the change accepted, the letters right, "Windows 1252" in the status bar; on the disk `E9`, `80` and CRLF                                                                                                                                                                                                                                                   |
| 2    | Passed: refused, the model said why, the file untouched; the log `propose_edit` failed `not_applied`                                                                                                                                                                                                                                                                |
| 3    | Failed first: the panel went down to 159 points, the mode and New chips cut to one letter. Corrected (the chips wrap, D-099 point 2, lesson 139), the package installed again: passed at 159 points                                                                                                                                                                 |
| 4    | Passed for the contrast; the menu scrolled sideways at 159 points. Corrected (a row on two lines under 220 points) and passed                                                                                                                                                                                                                                       |
| 5    | Passed: five tabs, no bar, the chosen tab in sight                                                                                                                                                                                                                                                                                                                  |
| 6    | First try with the application closed (the agent's start of the development build showed her an error page, lesson 138): the model read the CSV and asked for a script, no figure of its own, no word of the application. Second try with the owner's `pnpm tauri dev`: passed, `compute_table` via the desktop, the card 8794.86, 6962.19, 8612.38, total 24369.43 |

At step 6 the owner asked for a line of the panel saying that exact figures need the desktop application when it could not compute: done in this lot (D-099 point 6, `test/tables-missing.test.ts`), checked by its tests; not seen in the editor, since the owner's application was running.

The choices the lot made without her are each marked **(chosen)** in D-099, for her to undo one.
