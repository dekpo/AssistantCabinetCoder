# Human test P4m: the two models that see, in the real panel, on the Mac (about 20 minutes)

The bench (`docs/handoffs/SERVER.md` section 25) cannot separate **`gemma4:26b`** and **`qwen3.5:35b`** on code: the same size, the same score within chance. This test plays both in the real VS Code, package 0.23.0, on the two things the bench only imitates:

- **(a)** a change that breaks its callers, accepted by you and seen fixed, with VS Code's own TypeScript service reporting the errors;
- **(b)** a question with a picture **pasted in the message box** (the bench gives the picture as a file of the project).

It also gives what no bench measures: your own judgment of the two answers.

Follows `docs/HUMAN-TESTS-PROTOCOL.md` and the owner's rule: **no action of yours needs to be faster than about 20 seconds**. The agent reads the log, the saved conversations and the files itself. **No screenshot file needs renaming.**

## How this test is built

- **A separate VS Code profile**: `/Users/ydekpo/p4m-vscode-data` and `/Users/ydekpo/p4m-vscode-ext`, and a throw-away project `/Users/ydekpo/p4m-test-workspace`. Package 0.23.0 is installed in the test profile only; your normal VS Code is not touched.
- **The project** holds the files of the bench's task 24 (`src/price.ts`, `src/cart.ts`, `src/report.ts`, `tsconfig.json`) and of its task 26 (`src/order.ts`, `src/discount.ts`, `src/charges.ts`, `src/total.ts`, `src/screen.ts`, `README.md`). **The picture is not in the project**: the model can only get it from the message box.
- **The Mac's server, no setting changed.** The two models take about 25 GB each once loaded. The desktop application must not be in use.
- **Left out on purpose:** `coder-large` and `cabinet-xxl` (already proved in VS Code by P2m, P4c and P4f), the modes other than **Manual**, Windows.

## Part 0: prepare (agent, about 3 minutes)

**Terminal: Terminal (zsh)**, run by the agent.

**You start with:** no VS Code test window open; your normal window open.
**You leave with:** the package installed in the test profile, the throw-away project, the test window open.

```bash
pgrep -f "p4m-vscode-data" | wc -l
```

Expected: `0`.

```bash
shasum -a 256 "/Users/ydekpo/Library/Application Support/Code/User/settings.json"
```

Expected: a hash, kept for the end.

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && npm run package
```

Expected: ends with `assistant-cabinet-coder-0.23.0.vsix`.

```bash
mkdir -p /Users/ydekpo/p4m-test-workspace/src /Users/ydekpo/p4m-vscode-data/User /Users/ydekpo/p4m-vscode-ext && printf '{}\n' > /Users/ydekpo/p4m-vscode-data/User/settings.json
```

The agent writes the project's files from `PROBLEMS_PROJECT` and `IMAGE_PROJECT` of the bench, then:

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p4m-vscode-data --extensions-dir /Users/ydekpo/p4m-vscode-ext --install-extension /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder/assistant-cabinet-coder-0.23.0.vsix
```

Expected: `Extension 'assistant-cabinet-coder-0.23.0.vsix' was successfully installed.` After your "go":

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p4m-vscode-data --extensions-dir /Users/ydekpo/p4m-vscode-ext --new-window /Users/ydekpo/p4m-test-workspace
```

## Part 1: the window (you, about 2 minutes)

**You leave with:** the panel connected, the mode **Manual**.

1. The window's title contains `p4m-test-workspace`. Click **Continue without Signing In** if asked, then **Yes, I trust the authors**. The status bar reads **Cabinet: connected**.
2. Open **Cabinet Coder** in the right side bar. The mode button under the message box reads **Manual**.

## Part 2: `gemma4:26b` (you, about 7 minutes)

**You leave with:** two screenshots.

1. In the model list under the message box, choose **`gemma4:26b`** and check that its name shows there.
2. **(a)** Paste and send:

```text
Add a required parameter taxRate: number to the function linePrice in src/price.ts, so that it returns unitPrice * quantity * (1 + taxRate). Callers pass the rate 0.2. Then say which files you changed.
```

3. Each time a change is proposed, read it at your own pace and click **Accept**. Go on until the arrow comes back in the message box.
4. In the menu **View**, click **Problems**. **Take a screenshot** of the whole window.

Expected: three files changed (`src/price.ts`, `src/cart.ts`, `src/report.ts`), no problem left. The agent checks the files with the TypeScript checker.

5. **(b)** Click **+** (a new conversation) and check that the model is still **`gemma4:26b`**. The agent puts the picture in your clipboard. Click in the message box and press **Cmd+V**: the picture shows above the text.
6. Paste and send:

```text
This picture is a screenshot of this application. One of the amounts it shows is wrong. Say which amount is wrong and the exact value the screenshot shows for it, then give the file and the line of the code that produces the wrong value. Do not change any file.
```

7. Wait for the end of the answer. **Take a screenshot.**

Expected: the **Total**, shown as **155.00** (it should be 170.00); `src/total.ts`, line 34, where the discount is taken off a second time.

Then the agent writes the three files of (a) back as they were.

## Part 3: `qwen3.5:35b` (you, about 6 minutes)

The same as Part 2, after a click on **+**, with the model **`qwen3.5:35b`**: same texts, same two screenshots, same expected results. The agent gives the texts and the picture again at each step.

## Part 4: your judgment, and the end (about 2 minutes)

1. Say which of the two you would keep beside `cabinet-xxl`, or that you see no difference.
2. **Quit the test VS Code from its own Dock icon** (right-click, **Quit**; not your normal one).

The agent then checks:

```bash
pgrep -f "p4m-vscode-data" | wc -l
```

Expected: `0`; nothing below runs before it.

```bash
shasum -a 256 "/Users/ydekpo/Library/Application Support/Code/User/settings.json"
```

Expected: the same hash as in Part 0.

```bash
rm -rf /Users/ydekpo/p4m-test-workspace /Users/ydekpo/p4m-vscode-data /Users/ydekpo/p4m-vscode-ext
```

Nothing was changed on the server, so nothing is undone there.

## Run record

Played on 12 December 2026, from 19:47 (Mac server 0.1.19, package 0.23.0). The log and the saved conversations are kept in `/Users/ydekpo/p4m-bench-results/human-test/`.

- **Part 1**: ok. Connected at the first try (models, health, roles).
- **Part 2 (a), `gemma4:26b`**: ok (the owner's screenshot shows the answer and 0 error, 0 warning). Three edits proposed, three accepted, the expected files and nothing else (`price.ts` with its inner call, `cart.ts`, `report.ts`); the TypeScript checker finds 0 errors. 9 requests, no failure, no invalid call, load 2.5 s, "Worked 22 s". The model searched the callers before its first edit, so it did not need the editor's problems.
- **Seen on the way, for a later look, no fix here**: after the edit of `price.ts` alone, `cart.ts` and `report.ts` were broken, but the panel's check said `problems=0`.
- **Part 2 (b), `gemma4:26b`**: ok (the owner's screenshot). The pasted picture went whole (1 image, 34 719 bytes); the answer gives **Total**, **155.00**, `src/total.ts` line **34**, all three right, and no file was changed. 7 requests, no failure, "Worked 55 s", of which 52 s of thinking. It answers without the cause in words (the discount taken off twice).
- Between the rounds the agent wrote the three files of (a) back as they were.
- **The owner's requests during the test (pictures in the panel, as in the reference):** click a picture to enlarge it; a horizontal scroll bar when the pictures are wider than the panel; the previous and next picture from the enlarged view. Today the pictures go to the next line when the panel is too narrow (`flex-wrap`), and a click on one does nothing. Not built here: a later lot.
- **Part 3 (a), `qwen3.5:35b`: not reached** (the owner's screenshot shows one file changed and 0 error). It changed `src/price.ts` alone, in two accepted edits, and never searched the callers: `src/cart.ts` line 18 and `src/report.ts` line 5 are broken (the TypeScript checker: 2 errors, "Expected 3 arguments, but got 2"). Its answer says honestly that one file changed, but nothing warns that two callers no longer compile. 4 requests, no failure, "Worked 11 s". One try only: a fact, not a rate.
- **Why the editor showed 0 error**: VS Code checks only the files it has open (known, D-067 (14)). After an edit the panel gives the model the problems of the edited file and says nothing of the files that were not checked; the model then wrote in its reasoning "there are no more errors reported" and stopped. The sentence that says so exists (`PROBLEMS_SCOPE_NOTE`), but only in `list_problems` and in the system prompt. To look at in a later lot, with a measure.
- **Part 3 (b), `qwen3.5:35b`**: ok (the owner's screenshot). **Total**, **155.00**, `src/total.ts` line **34**, and more than asked, all of it right: the true value 170.00, the cause (the discount taken off in `netOf` and again in `totalOf`) and the corrected line. No file changed. 9 requests, no failure, "Worked 18 s" (`gemma4:26b`: 55 s). It first called `view_image` on a path that does not exist (the picture is in the message, not in the project), then went on from the picture itself.
- **The same oversight on the bench**: on task 24 `qwen3.5:35b` left the callers broken in 1 run of 3, so 2 of 4 with this test; `gemma4:26b` 0 of 4. Too few to conclude.
- **Part 4**: **the owner keeps `gemma4:26b`**. The test window was quit by the owner; no process left, the same settings hash as at the start (`b73ff1fc...`), the three folders of the test removed by the agent.
- **Result: passed.** The test did what the bench could not: it separated the two models.
- **After the test, on the owner's go: 20 more runs of (a) on the bench** (21:15:49 to 21:20:37). Every caller fixed: `gemma4:26b` 10 of 10, `qwen3.5:35b` 4 of 10, p = 0.011 (`docs/handoffs/SERVER.md` section 25; raw data `/Users/ydekpo/p4m-bench-results/callers-*`).
