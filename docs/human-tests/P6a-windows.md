# Human test P6a: the extension on Windows (about 25 minutes)

This test proves in the real VS Code for Windows, with the Mac's server and a real model, what Lot P6a built (decision D-078). The agent has already walked every step in a window of its own.

- (a) the panel opens and answers on Windows, in the language of the desktop application;
- (b) a failing test is corrected and run again in PowerShell;
- (c) a long command is stopped;
- (d) an edit is sorted change by change and accepted with **Ctrl+S**;
- (e) the keys, the `@` menu and a picture pasted from Windows;
- (f) all of it is still there after the window is closed and opened again.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action needs to be faster than about 20 seconds, the texts to paste are given ready to copy, and no screenshot file needs renaming.

## How this test is built

- **A separate VS Code profile**: `C:\Users\elise\p6a-test\data2` and `C:\Users\elise\p6a-test\ext`, with package 0.28.0. The normal VS Code and Cursor are not touched. VS Code's own chat is hidden in that profile.
- **An invented project**, `C:\Users\elise\p6a-test\facture`: an invoice whose discount is wrong, so that one of its two tests fails; `long.js`, which counts for ten minutes; `src/format.js`, with Windows line ends.
- **The Mac's server**, `http://192.168.75.1:1975`, package 0.1.19, model `cabinet-small` (its default). Nothing is changed there.
- **Left out on purpose** (shown by `test/windows.test.ts` and the agent's walk): Command Prompt and Git Bash as default terminals, the list in Auto, a line PowerShell cannot read, the licence refusal.

## Part 1: a first question (you, about 3 minutes)

1. In the message box at the bottom right, paste this and press Enter:

```text
Explique en deux phrases ce que fait ce projet.
```

2. **(a)** **Take a screenshot** of the window.

Expected: an answer in French about an invoice and its total; **Cabinet: connected** at the bottom right.

## Part 2: the failing test (you, about 5 minutes)

1. Paste this and press Enter:

```text
Lance les tests avec npm test, corrige l'erreur, puis relance les tests.
```

2. The panel asks for each action: click **Run** for a command, and the green check for an edit, until the answer ends.
3. **(b)** **Take a screenshot** of the window.

Expected: the last line reads **Last command: npm test (exit code 0)**.

## Part 3: a long command stopped (you, about 4 minutes)

1. Paste this and press Enter:

```text
Lance la commande node long.js
```

2. Click **Run**. The seconds count in the terminal and in the card.
3. After about 20 seconds, or later, click **Stop** in the card of the command.
4. **(c)** **Take a screenshot** of the window.

Expected: the card says **stopped**, and the terminal counts no more.

## Part 4: an edit sorted change by change (you, about 5 minutes)

1. Click **+** at the top of the panel, then paste this and press Enter:

```text
Reecris les lignes 1 a 12 de src/format.js en un seul bloc, dans une seule modification : EUR devient CHF, FR devient CH, et decimals passe de 1 a 2.
```

(Given to the owner with its accents, which this repository's documents do not hold.)

2. In the panel, under **2 changes**, on the line **Line 12**, click the cross.
3. Click once in the text of the diff, in the middle of the window, then press **Ctrl+S**.
4. **(d)** **Take a screenshot** of the window.

Expected: **1 of 2 changes accepted**; the file holds `CHF` and `CH`, and `decimals` is still 1.

## Part 5: the keys, the menu and a picture (you, about 6 minutes)

1. Click in the text of a file, then press **Alt+Y**: the cursor is in the message box. Type `@tot`: a menu offers `total.js`. Press **Escape**, and empty the box.
2. Press **Windows+Shift+S** and frame the terminal at the bottom of the window. Click in the message box and press **Ctrl+V**: a small picture appears.
3. Paste this and press Enter:

```text
Quelle commande vois-tu sur cette image ?
```

4. **(e)** **Take a screenshot** of the window.

Expected: the picture is in the message, and the answer names `node long.js`.

## Part 6: closed and opened again (you, about 2 minutes)

1. Close the test window. The agent opens it again.
2. **(f)** **Take a screenshot** of the window.

Expected: the two tabs and their conversations, the picture included.

## Run record

**Passed on 15 December 2026**, on the owner's PC (Windows 11), VS Code 1.143.1, with the Mac's server and `cabinet-small`. Final package 0.28.0: 361 699 bytes, SHA-256 `07bcc0bcf20522b59429dabc19e4d9e75b4eb11453a9a22c6bfbff01f742328f`. Parts 1 to 5 were played with the package before it, which differs by the correction of Alt+Y alone; the end of part 5 and part 6 with the final one.

| Step            | Result                   | Shown by                                                                                                                                     |
| --------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **(a)**         | passed                   | the owner's screenshot: a French answer in 11 s, **Cabinet: connected**; the answer names invoices, not the total                            |
| **(b)**         | passed                   | the owner's screenshot: **npm test (exit code 0)**; the agent: code 1 first, the right line corrected, the tests run again by hand           |
| **(c)**         | passed                   | the owner's screenshot: **stopped**, 23 s; the agent: no `node long.js` left running                                                         |
| **(d)**         | passed the second time   | the owner's screenshot: **1 of 2 changes accepted**, `decimals` still 1; the agent: the Windows line ends kept                               |
| **(e)** keys    | a fault, corrected       | the owner: Alt+Y did not put the cursor in the message box, the `@` menu worked; after the correction, the owner typed a word there          |
| **(e)** picture | passed for the extension | the owner's screenshot: the picture in the message; the agent: the saved picture is whole and readable; the model's answer was wrong (below) |
| **(f)**         | passed                   | the agent, in the window reopened after the owner closed it: both tabs, the conversation and its picture. No last screenshot was asked       |
| Log             | passed                   | the agent, on the 52 lines written since the correction: no text, no command, no file name, no path                                          |

**Part 4, first run.** The first text ("remplace EUR par CHF, FR par CH, et decimals 1 par 2, en une seule modification") made the model propose three edits one after the other. The owner rejected the first and accepted the two others, and the file held exactly that. The text was the agent's fault: it gave the expected edit 0 times out of 5 when tried again, and the new one 5 times out of 5 (lesson 97). In that run the model also wrote that all the changes were applied (D-078).

**Part 5, Alt+Y.** Reproduced three times out of three with real key strokes, corrected, then right three times out of three; Alt+K checked once as well (D-078, lesson 96).

**Part 5, the picture.** The model answered that no command was visible. With the same picture and the same question outside the conversation, it named `node long.js` 4 times out of 4.
