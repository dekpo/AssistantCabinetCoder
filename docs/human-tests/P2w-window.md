# Human test P2w: the window never blocks the work, on the Mac (about 25 minutes)

This test proves what Lot P2w built (decision D-057) in the real VS Code with a real model of a 32768-token window, which the stub and the bench can only imitate: (a) a long conversation that ends with the task of 2 December 2026 (a one-line comment at the top of three files, in **Edit automatically**) ends with the work done and no red sentence, whatever the model writes into its edits; (b) a message of your own too long for the window gets an honest sentence, and the next message works at once.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`, lessons 1, 2, 6, 10, 16, 34, 36, 40, 43, 44, 47 and 53 of `docs/LESSONS.md`, and the owner's rule: **no action of yours needs to be faster than about 20 seconds**; the agent checks the log, the saved conversation and the files itself and asks you only for unhurried clicks, texts to paste (given ready to copy) and screenshots. **No screenshot file needs renaming**: send it as it is (the names below only say which step it shows). Every command is a Terminal (zsh) command on the Mac; **the agent runs every command that needs no click or `sudo`**. This test has no stop step. Looks (a tooltip, a colour) are written in the run record and left for later (lesson 34).

## How this test is built

- **A separate VS Code profile**: `/Users/ydekpo/p2w-vscode-data` and `/Users/ydekpo/p2w-vscode-ext`, and a **throw-away project** `/Users/ydekpo/p2w-test-workspace` holding a copy of this extension's `src` folder (about 30 files, some above 2 000 lines): **the test edits files there only, never in your real projects.** Package 0.13.0 is installed **in the test profile only**; your normal window is not touched (lesson 10). A hash of your settings file is taken before and after.
- **The Mac's server, no setting changed**: package 0.1.15; `/health` and the engine process read before and after (lessons 40, 43). The model is the catalogue's **`coder-medium`** (window 32768, tools), the model of 2 December. **Choose a moment when nothing else runs on the server** (no bench of the server project, the desktop application idle).
- **What the agent reads after each part** (codes and counts only, lesson 51 and D-057): the log lines `rung=`, `args_masked=`, `fresh=`, a tool line `reason=call_too_large`, a `status=413`; the saved conversation's steps (the size of each call's arguments) and the files of the throw-away project.
- **Left out on purpose:** the ladder's every rung one by one (the tests play each part of a request at its largest, `test/window.test.ts`); a fresh window on purpose (a real model cannot be made to need it in a few minutes; the tests and the stub play it); other models (the bench); Windows.

## Part 0: prepare (agent, about 4 minutes)

**Terminal: Terminal (zsh)**, run by the agent.

**You start with:** every VS Code test window quit; your normal window open, with no blue **Update** button in its title bar (lesson 1).
**You leave with:** the package 0.13.0 built, the throw-away project, the test profile pointed at the Mac's server by discovery, the package installed there, the test window open.

```bash
pgrep -f "p2w-vscode-data" | wc -l
```

Expected: `0`.

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --version
```

```bash
shasum -a 256 "/Users/ydekpo/Library/Application Support/Code/User/settings.json"
```

```bash
ls /Users/ydekpo/.vscode/extensions | grep -i cabinet
```

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && npm run package
```

Expected: ends with `assistant-cabinet-coder-0.13.0.vsix`.

```bash
rm -rf /Users/ydekpo/p2w-test-workspace /Users/ydekpo/p2w-vscode-data /Users/ydekpo/p2w-vscode-ext
```

```bash
mkdir -p /Users/ydekpo/p2w-test-workspace /Users/ydekpo/p2w-vscode-data/User /Users/ydekpo/p2w-vscode-ext && printf '{}\n' > /Users/ydekpo/p2w-vscode-data/User/settings.json && cp -R /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder/src /Users/ydekpo/p2w-test-workspace/src && ls /Users/ydekpo/p2w-test-workspace/src | wc -l
```

Expected: a number near `30`.

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p2w-vscode-data --extensions-dir /Users/ydekpo/p2w-vscode-ext --install-extension /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder/assistant-cabinet-coder-0.13.0.vsix
```

```bash
curl -s http://127.0.0.1:1975/health | grep -o '"version":"[^"]*"\|"model_count":[0-9]*'; ps -o pid=,etime= -p "$(pgrep -f 'ollama serve' | head -1)"
```

Expected: `"version":"0.1.15"`, the model count and the engine process, kept for the end (lessons 40, 43). After your "go" (nothing else running on the server):

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p2w-vscode-data --extensions-dir /Users/ydekpo/p2w-vscode-ext --new-window /Users/ydekpo/p2w-test-workspace
```

## Part 1: (a) a long conversation that fills the window (you, about 8 minutes)

**Terminal:** none for you.

**You start with:** the test window open.
**You leave with:** one conversation of two long answers, one screenshot.

1. **Make sure this is the test window (lesson 2):** its title contains `p2w-test-workspace` and the Extensions view lists only **Assistant Cabinet Coder** (version **0.13.0**). Click **Continue without Signing In** if asked, then **Yes, I trust the authors**. The status bar reads **Cabinet: connected**.
2. Open the tab **Cabinet Coder** in the right side bar and choose the model **coder-medium**. The mode chip reads **Manual**: leave it (these two tasks change nothing).
3. Paste this text in the input and press **Enter**:

```text
Read every file of the src folder one by one, then tell me, for each file, the name of its first exported function. Do not change anything.
```

4. When it has ended (a few minutes), in the **same conversation**, paste this text and press **Enter**:

```text
Now read the five longest files of the src folder in parts and tell me, for each, the three most important functions. Do not change anything.
```

5. When it has ended, **take the screenshot `p2w-1-conversation.png`** of the panel (the end of the second answer and its folded line).

**Answer:** "done" and the screenshot. The agent reads the log (the steps, the window's fill, any summary or rung) before giving Part 2.

## Part 2: (a) the task of 2 December, in Edit automatically (you, about 8 minutes)

**Terminal:** none for you.

**You start with:** the conversation of Part 1, still open.
**You leave with:** the task done in the same conversation, one screenshot.

1. Click the mode chip and choose **Edit automatically**.
2. In the **same conversation**, paste this text and press **Enter** (the text of 2 December 2026):

```text
In the three shortest files of the src folder, add a one-line comment at the very top that says what the file is for.
```

3. When it has ended (it may take several minutes; take your time), **take the screenshot `p2w-2-done.png`**: the answer ends with its final text and its folded line (for example **Worked 4 min 10 s · 12 steps**, maybe with **· 1 summary** or **· continued in a fresh window**), and **no red sentence** under it. An edit line may say **too long for the model's window, not run**: that is the new refusal at work, not a failure.

**Answer:** "done" and the screenshot. The agent checks the throw-away project's files (a one-line comment at the top of three files, nothing else changed), the log (no `status=413` that ended the answer; the rungs climbed; the refused calls) and the saved conversation (the size of every edit the model wrote).

## Part 3: (b) a message too long for the window, then a short one (you, about 4 minutes)

**Terminal: Terminal (zsh)**, the first command run by the agent.

**You start with:** the same conversation.
**You leave with:** an honest sentence under the long message, a normal answer under the next one, one screenshot.

1. The agent puts a text of 80 000 characters (about 40 000 tokens, more than the window by itself) in your clipboard:

```bash
python3 -c 'print(("This line is filler text for a window test. " * 2000)[:80000])' | pbcopy
```

2. In the **same conversation**, click in the input, press **Cmd+V**, wait until the text is there (it is long), then press **Enter**. The answer ends with a red sentence that the conversation is too long for this model, with its numbers: **that one is expected**.
3. Then paste this text and press **Enter**:

```text
In one sentence, what is the src folder of this project for?
```

4. When it has ended, **take the screenshot `p2w-3-next.png`**: the second answer is a normal answer, with no red sentence.

**Answer:** "done" and the screenshot. The agent checks the log: one refusal for the long message, then a summary and a normal request for the short one.

## Part 4: clean up (agent, about 2 minutes)

**Terminal: Terminal (zsh)**, run by the agent, after you quit the test window from its own Dock icon.

**You start with:** the test window quit (a "Device or resource busy" message later would mean it is not, lesson 6).
**You leave with:** no test process, no test folder, your settings, your clipboard and the server as they were.

```bash
pgrep -f "p2w-vscode-data" | wc -l
```

Expected: `0`.

```bash
shasum -a 256 "/Users/ydekpo/Library/Application Support/Code/User/settings.json"
```

Expected: the same hash as in Part 0.

```bash
curl -s http://127.0.0.1:1975/health | grep -o '"version":"[^"]*"\|"model_count":[0-9]*'; ps -o pid=,etime= -p "$(pgrep -f 'ollama serve' | head -1)"
```

Expected: the same version, model count and engine process as in Part 0.

```bash
printf '' | pbcopy && rm -rf /Users/ydekpo/p2w-test-workspace /Users/ydekpo/p2w-vscode-data /Users/ydekpo/p2w-vscode-ext
```

Nothing was changed on the server, so nothing is undone there.

## Walked by the agent before the run (2 December 2026)

- `npm test`: see the run record's first line (the count before the run); `npm run lint` and `npx prettier --check .` clean; the untouchable paths unchanged.
- The failure of 2 December reproduced first, as a failing test, then fixed: a scripted model behind a guard like the server's (`test/window.test.ts`), and the stub's own scenario `agent-big-edit` against the real stub after a conversation of three messages; each part of a request written at its largest (call arguments, results, reasoning, a step's text, earlier answers, a message near the limit, a message too large, a memory file), every shape of the refusal (`tokens`, `window`, `chars`), and the fresh window when every summary fails.
- **Not walked**, the owner's part: everything in the editor with a real model, among it what `coder-medium` writes into its edits in this conversation and whether the work ends done.

## Run record (3 December 2026, 10:07 to about 10:40, the owner and the agent)

- **Before:** `npm test` 759 tests, 758 passing (the contract guard, the expected red of D-055 (14)); the bench of D-057 (12) measured the evening before. VS Code **1.148.0** (the earlier measures were on 1.147.0). Settings hash `b73ff1fc…11ab`; the server 0.1.15, 22 models, engine process 10949; package 0.13.0 installed in the test profile only; 28 files in the throw-away `src`.
- **Part 1 (Manual, two reading tasks):** the first answer took 24 steps in 1 min 05 s and was ended by the circle rule (the model read again files it had read, four `repeated_call`); from step 9 every request left out older results (`rung=results`, 4 then up to 12 results masked), the largest request 15 279 tokens, no refusal. The second answer took 17 steps in 26 s; the engine failed three times (an empty answer, twice a tool call it could not parse, one of them `status=502`), each sent again by itself; the model called an unknown tool twice and **ended with a call written as text** (`{"path":"src/conversation.ts",…}`), which the panel shows as the answer. Screenshot 1 (the panel at the end of the second answer, the window at 36 %).
- **Part 2 (Edit automatically, the task of 2 December):** 15 steps in 1 min 01 s, every request with older results left out (16 then 20), the largest 15 964 tokens, **no refusal, no red sentence**, the window at 44 %. The model wrote two edits of a few lines (`src/keys.ts`: 253 characters replaced by 282; `src/agent.ts`: 735 by 770), both applied at once, **Undo all** shown; the last request left out the text of the earlier edit (`args_masked=1`, the new rung (a) seen with a real model for the first time). No call was refused as too long: the model never wrote a whole file. **The task was done in part:** the third shortest file (`src/platform.ts`) got no comment, and the closing text answered another question (a table of the "first exported function" of three files). The files checked by the agent: one comment line at the top of `keys.ts` and of `agent.ts`, nothing else changed. Screenshot 2.
- **Part 3 (a message of 80 000 characters, then a short one):** the earlier six messages were summarised first, then the long message climbed to `all_messages` and the server refused it (`status=413`, about 43 331 tokens for 32 768): the red sentence with its numbers and the hint `cabinet models context`, as decided in D-057 (10). The next message went past it at once with a summary of the eight earlier messages: three steps, requests of 1 508 to 1 818 tokens, a right one-sentence answer, the window at 6 %, no red sentence. Screenshots 3 and 4.
- **Part 4:** no test process left, the settings hash the same, the server the same (0.1.15, 22 models, engine process 10949 throughout), the clipboard emptied, the test folders removed. Nothing was changed on the server.
- **Verdict on the lot's aim:** no answer was ended by the window in the whole conversation; the only red sentence is the expected one of Part 3, and the next message worked at once. What failed is the model's own work in a long conversation (circles, a call written as text, a task done for two files of three, an answer to another question), not the window.
- **For later (not fixed in this lot, lesson 34):** a call written as text as the whole answer is shown raw; `coder-medium` loses the thread of a long conversation (the closing text of Part 2). Both go to the lots on the model's quality (D-044, D-053), not to the window.
