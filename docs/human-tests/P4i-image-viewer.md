# Human test P4i: the pictures of the panel, enlarged, scrolled and walked (about 15 minutes)

This test proves what Lot P4i built (decision D-072) in the real VS Code. The agent has already walked the panel's real page in a headless Chrome, with real clicks and keys; only the editor around it is new here.

- (a) several pictures stay on **one line** with a scroll bar, waiting and sent;
- (b) a click **enlarges** a picture, a second click shows its **real size**;
- (c) the **previous** and the **next** one, to each end;
- (d) one picture removed;
- (e) **Escape closes the picture and the answer goes on** (checked by the agent in the stub's console).

Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action needs to be faster than about 20 seconds, the texts to paste are given ready to copy, and no screenshot file needs renaming.

## How this test is built

- **A separate VS Code profile**: `/Users/ydekpo/p4i-vscode-data` and `/Users/ydekpo/p4i-vscode-ext`, and a throw-away project `/Users/ydekpo/p4i-test-workspace`, whose folder `pictures` holds six invented pictures made by the agent. Package 0.24.0 is installed in the test profile only; your normal VS Code is not touched.
- **The stub** on `127.0.0.1:8099`, mode `ok`, started and stopped by the agent. No model, no server: nothing is loaded on the Mac.
- **Left out on purpose** (tested by `test/webview-viewer.test.ts` only): a picture that cannot be decoded, the bound on a huge picture, the tabs, a picture that leaves while it is enlarged.

## Part 0: prepare (agent)

**Terminal: Terminal (zsh)**, run by the agent.

**You start with:** no test window open. **You leave with:** the package installed in the test profile, the pictures and the stub ready.

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && npm run package
```

Expected: ends with `assistant-cabinet-coder-0.24.0.vsix`.

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p4i-vscode-data --extensions-dir /Users/ydekpo/p4i-vscode-ext --install-extension /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder/assistant-cabinet-coder-0.24.0.vsix
```

Expected: `Extension 'assistant-cabinet-coder-0.24.0.vsix' was successfully installed.`

The agent writes `"assistantCabinetCoder.serverUrl": "http://127.0.0.1:8099"` in the test profile's settings and starts the stub:

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && node out/test/stub-gateway/run.js --mode ok --port 8099
```

## Part 1: six pictures waiting (you, about 6 minutes)

The agent opens the test window after your "go".

**You leave with:** three screenshots.

1. The window's title contains `p4i-test-workspace`. Click **Continue without Signing In** if asked, then **Yes, I trust the authors**. Open **Cabinet Coder** in the right side bar.
2. In the model list under the message box, choose **`cabinet-code`**.
3. Click the **paper clip**. In the dialog, open the folder `pictures`, select the six pictures (Cmd+A) and click **Attach**.
4. **(a)** The six pictures are on one line above the message box, with a scroll bar under them. **Take a screenshot.**
5. Scroll the line back to its start. **(b)** Click the first picture (red, **Picture 1**): it opens over the whole panel, with **1 of 6**. **Take a screenshot.**
6. **(c)** Go through the pictures with the right arrow at the top, up to **6 of 6**: the arrow then goes off. Try the left and right arrow keys of the keyboard too.
7. On **Picture 6** (green), click near the bottom left of the picture: it shows at its real size. Find the small sentence at the bottom left and its secret word. **Take a screenshot** with the word in it.
8. Click the picture again: it fits the panel again. Click the cross: the panel comes back.
9. **(d)** Remove **Picture 4** (purple) with its small cross: five pictures stay.

Expected: as written in each step; the secret word is `harbour`.

## Part 2: in a sent message (you, about 3 minutes)

**You leave with:** one screenshot.

1. Paste and send:

```text
Here are five pictures
```

2. The message shows its five pictures on one line with a scroll bar. **Take a screenshot.**
3. Click one of them, go to the next one and back, then click **beside** the picture (the empty area above or below it): it closes.

## Part 3: while an answer runs (you, about 2 minutes)

**You leave with:** one screenshot.

1. Paste and send (the answer writes words for about one minute):

```text
[stub:long] Keep going
```

2. While the words come, click a picture of the first message, then press **Escape** once. You have about 45 seconds for both.
3. Do not touch anything until the words stop by themselves. **Take a screenshot** of the end of the answer.

Expected: the picture closes, the words go on up to `word239`; the stub's console holds `scenario=long` with `complete=true` and about 60 000 ms.

## Part 4: clean up (agent)

**You start with:** the test window closed by you (Cmd+Q in that window).

```bash
pgrep -f "p4i-vscode-data" | wc -l
```

Expected: `0`. Then the agent stops the stub and runs:

```bash
rm -rf /Users/ydekpo/p4i-test-workspace /Users/ydekpo/p4i-vscode-data /Users/ydekpo/p4i-vscode-ext
```

## Run record

**Played in the night of 13 to 14 December 2026, VS Code 1.150.0, package 0.24.0 in a test profile, against the stub. Every step played passed.** Five screenshots, sent as they came, none renamed.

| Part | Result                                                                                                                                                                                                                                                                                                                                                                                                                                              | What the agent read                                                                                                                                                                                                                                                 |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | Done. Package built (306.95 KB, 47 files, SHA-256 `d43192ad04e57f74e87d889f0c56e36a68b22b1f44a339a382a0f70bcf18a22c`), installed in the test profile only; the stub started in mode `ok`.                                                                                                                                                                                                                                                           | The stub and the window were checked before Part 1, the stub before Part 2 (lesson 76).                                                                                                                                                                             |
| 1    | **Passed.** The six pictures on one line with a scroll bar under them (screenshot 1). The owner had attached them in the reverse order: the first one was Picture 6, shown fitted with "1 of 6" and the previous arrow off (screenshot 2); Picture 1 was the last, shown at its real size with "6 of 6", the next arrow off and a horizontal scroll bar (screenshot 3). Both secret words were read: `harbour` (Picture 6) and `maple` (Picture 1). | The order is the one the system's file dialog gives: `extension.pickImages` never reverses it. The small sentence of screenshot 3 is sharp. The keyboard's arrows (step 6) and the return to the fitted view (step 8) are in no screenshot; the owner named no gap. |
| 2    | **Passed.** The sent message shows its pictures on one line with a scroll bar, Picture 3 cut by the edge and not squeezed (screenshot 4). The walk and the click beside the picture work (the owner's words).                                                                                                                                                                                                                                       | Stub console: `images=5 image_bytes=616323`: the picture removed in Part 1 did not leave.                                                                                                                                                                           |
| 3    | **Passed.** Escape closed the picture and the answer went on to `word239` (screenshot 5, and the owner's words).                                                                                                                                                                                                                                                                                                                                    | Stub console: `scenario=long`, `ms=60281`, `complete=true`. The extension's log holds codes, durations and counts only.                                                                                                                                             |
| 4    | Done. The agent closed the test window it had opened, stopped the stub and removed the three folders.                                                                                                                                                                                                                                                                                                                                               | The owner's own settings file differs from the hash taken in Part 0, for a reason that is not this test: VS Code's own history dates the change to 13 December at 09:16, more than fourteen hours before the test window was opened.                                |

**What the run changed in the code or the documents:** nothing in the code.
