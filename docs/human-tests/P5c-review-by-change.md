# Human test P5c: an edit reviewed change by change (about 25 minutes)

This test proves what Lot P5c built (decision D-075) in the real VS Code. The agent has already walked every part on the same set-up, with real clicks, before giving it.

- (a) the changes of one edit, each with **Accept** and **Reject**, in the diff and in the panel;
- (b) only the changes kept are written, the model is told, and **Undo** puts the file back;
- (c) a proposal **corrected in the diff**, accepted by **Cmd+S**;
- (d) the **files the conversation changed** in one view, and **Undo all**;
- (e) the same with **a real model**, which does not propose the refused change again.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action needs to be faster than about 20 seconds, the texts to paste are given ready to copy, and no screenshot file needs renaming.

## How this test is built

- **A separate VS Code profile**: `/Users/ydekpo/p5c-vscode-data` and `/Users/ydekpo/p5c-vscode-ext`, and two throw-away projects, `/Users/ydekpo/p5c-test-workspace` (parts 1 to 3) and `/Users/ydekpo/p5c-real-workspace` (part 4). Package 0.26.0 is installed in the test profile only; your normal VS Code is not touched.
- **The stub** on `127.0.0.1:8099`, started and stopped by the agent, scenario `agent-commands`: `< file` reads, `~ file | old | new` proposes an edit, `\n` in a text is a line end.
- **Part 4 uses the Mac's real server** and `coder-medium`, for less than a minute of work.
- **Left out on purpose** (walked by the agent, or tested): the change at the cursor from the Command Palette, an automatic save (it accepts nothing), the diff closed with a correction in it, a window reloaded while an edit waits, a file with Windows line ends, every change rejected.

## Part 0: prepare (agent)

**Terminal: Terminal (zsh)**, run by the agent: `npm run package`, the installation in the test profile, the two projects, the stub, the test window.

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && node out/test/stub-gateway/run.js --port 8099
```

## Part 1: keep some changes, refuse one (you, about 7 minutes)

**You start with:** the window `p5c-test-workspace` open, the mode **Manual**. **You leave with:** three screenshots.

1. In **Cabinet Coder**, paste and send (it is one long text):

```text
[stub:agent-commands]
< src/prices.js
~ src/prices.js | const VAT_RATE = 0.2;\n\nfunction lineTotal(line) {\n  return line.price * line.quantity;\n}\n\nfunction orderTotal(lines) {\n  let total = 0;\n  for (const line of lines) {\n    total += lineTotal(line);\n  }\n  return total;\n}\n\nfunction withVat(amount) {\n  return amount * (1 + VAT_RATE);\n}\n\nfunction format(amount) {\n  return amount + " EUR"; | const VAT_RATE = 0.1;\n\nfunction lineTotal(line) {\n  return line.price * line.quantity;\n}\n\nfunction orderTotal(lines) {\n  let total = 0;\n  // Every line counts.\n  for (const line of lines) {\n    total += lineTotal(line);\n  }\n  return total;\n}\n\nfunction withVat(amount) {\n  const full = amount * (1 + VAT_RATE);\n  return Math.round(full * 100) / 100;\n}\n\nfunction format(amount) {\n  return amount + " euros";
```

2. **(a)** The diff opens with a bar under each of the **4 changes**; the panel lists the same four. **Take a screenshot.**
3. In the diff, on the bar **2 lines changed** (the function `withVat`), click the round arrow (**Reject This Change**): the change leaves the diff, and the panel says **rejected**.
4. In the diff, on the bar of the first change, click the check mark (**Accept This Change**): it says **accepted**. **Take a screenshot.**
5. **(b)** In the panel, on the line **Edit src/prices.js**, click the green check mark. The file opens with three of the four changes, and the answer says **3 of its 4 changes**. **Take a screenshot.**
6. In the panel, on the same line, click the **Undo** arrow: `src/prices.js` is as before (`VAT_RATE = 0.2`, `" EUR"`).

## Part 2: correct before accepting (you, about 4 minutes)

**You leave with:** two screenshots.

1. Paste and send the text of Part 1 again.
2. In the panel, under **4 changes**, find the row **Line 10**. At its right are two small signs, a cross and a check mark: click the check mark. The row says **accepted** (the mark missing from Part 1's screenshots).
3. **(c)** In the diff, on the green line `const VAT_RATE = 0.1;` (line 2), replace `0.1` by `0.055`. The row **Line 2** of the panel says **written by you**. **Take a screenshot.**
4. With the cursor still in the diff, press **Cmd+S**. The diff closes and the file holds your `0.055` and the other changes. The answer says **1 written by the user**. **Take a screenshot.**

## Part 3: the files of the conversation (you, about 5 minutes)

**You leave with:** two screenshots.

1. Paste and send, then accept each of the two edits with the green check mark:

```text
[stub:agent-commands]
< src/labels.js
~ src/labels.js |   title: "Order", |   title: "Your order",
~ src/new.js |  | // A new file.
```

2. **(d)** Above the message box, open the line **3 files changed** and click **Review the changes**: the three files are in one view. **Take a screenshot.**
3. Under the last answer, click **Undo all**. `src/new.js` is gone, and the line says **1 file changed**. **Take a screenshot.**

## Part 4: a real model (you, about 5 minutes)

The agent points the test profile at the Mac's server and opens `p5c-real-workspace`.

**You leave with:** two screenshots.

1. Choose the model **coder-medium**, the mode **Manual**. Paste and send:

```text
In src/invoice.js, in one single edit: set VAT_RATE to 0.1, raise the discount to 0.1, and make display show "EUR " before the amount instead of after it.
```

2. When the diff opens, reject the change of the **discount** (`amount * 0.05`). **Take a screenshot.** Then click the green check mark of the edit in the panel.
3. **(e)** Wait for the end of the answer. **Take a screenshot.**

Expected: the answer says that the discount was not changed, and the model does not propose it again. The model writes its edit by itself: if it proposes the changes one after the other, or asks a question instead, send the message again in a new conversation (measured: about one run in five).

## Part 5: clean up (agent)

The agent closes the test window it opened and stops the stub. The four throw-away folders are then removed with:

```bash
rm -rf /Users/ydekpo/p5c-test-workspace /Users/ydekpo/p5c-real-workspace /Users/ydekpo/p5c-vscode-data /Users/ydekpo/p5c-vscode-ext
```

## Run record

| Part | Result                                                                                                                                                                                                                                                                                                                   | What the agent read                                                                                                                                                                                                                                        |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | Done on 14 December 2026, VS Code 1.150.0. Package 0.26.0 (347.69 KB, 49 files, SHA-256 `9b2f381b4b0b3e79bbed24d6c413a4cdbd581f70a52910231c95eef6ab05891c`), installed in the test profile only. Parts 1 to 4 walked by the agent.                                                                                       | Part 4 walked once in the window and 20 times without it on `coder-medium`: with the first wording of the result the refused change was proposed again in 5 runs of 5; with the wording shipped, in none of 11; in 4 runs no edit matched the file's text. |
| 1    | **Passed** on 14 December 2026 (two screenshots). The four changes in the diff and in the panel; one refused, the three others written, the answer says 3 of its 4 changes, 1 refused; the file put back by Undo. The change refused was the first one (`VAT_RATE`), not the one the step named.                         | The file is the original one again, compared by the agent. The owner said that the step that names the bars was not clear: the mark **accepted** is not on a screenshot, so Part 2 asks for it, in clearer words.                                          |
| 2    | **Passed** on 14 December 2026 (two screenshots). One change accepted from the panel, marked in the diff too; `0.055` typed in the diff, the row says written by you; Cmd+S closed the diff and wrote the file; the answer says 3 of its 4 changes, 1 written by the user.                                               | The file on the disk holds `0.055`. The line 1 file changed, +5 -3, is right.                                                                                                                                                                              |
| 3    | **Passed** on 14 December 2026 (two screenshots). The three files in one view (two changed, one added), with the counts of the panel; Undo all took back the two edits of the last answer, removed `src/new.js` and left 1 file changed.                                                                                 | The view stays as it was opened: after the Undo it still lists the three files, with the removed one. It is a view of that moment, said in the README.                                                                                                     |
| 4    | **Passed** on 14 December 2026 on `coder-medium`, in Manual (two screenshots). Three changes proposed in one edit; the discount refused, the two others written. The answer, in French (the desktop's language), says what was applied and that the discount was refused and stays at `0.05`; it was not proposed again. | 4 steps, 11 s of work. The extension's log holds codes, durations and counts only, no path and no text.                                                                                                                                                    |
| 5    | The test window and the stub closed by the agent. The four folders are left to the owner, who removes them with the command of Part 5.                                                                                                                                                                                   | The wording's measure is kept in `/Users/ydekpo/p5c-bench-results`.                                                                                                                                                                                        |
