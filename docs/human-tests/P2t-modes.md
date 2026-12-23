# Human test P2t: the agent's modes, on the Mac (about 25 minutes)

This test proves what Lot P2t built (decision D-054) in the real VS Code, which the agent's bench cannot show (it has no editor and no panel): (a) the chip and its menu **Modes** beside the send button, and **Shift+Tab**; (b) a real task in **Plan**, then carried out in **Edit automatically** with no **Accept** to click, each edit with **Undo**; (c) **Undo all**, and whether VS Code's own Undo takes back an edit the panel applied (lesson 38: checked in the real editor); (d) with the stub, a risky edit that waits in **Edit automatically** with its reason, then its **Undo**.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`, lessons 1, 2, 6, 10, 16, 22, 34, 36, 38, 40, 43, 44 and 46 of `docs/LESSONS.md`, and the owner's rule: **no action of yours needs to be faster than about 20 seconds**; the agent checks the log, the files and the screenshots itself and asks you only for unhurried clicks, texts to paste (given ready to copy) and screenshots. **No screenshot file needs renaming**: send it as it is (the names below only say which step it shows). Every command is a Terminal (zsh) command on the Mac; **the agent runs every command that needs no click or `sudo`**. This test has no stop step.

## How this test is built

- **A separate VS Code profile**: `/Users/ydekpo/p2t-vscode-data` and `/Users/ydekpo/p2t-vscode-ext`, and a **throw-away project** `/Users/ydekpo/p2t-test-workspace` holding the three small Python files of the bench's task 15 (`pricing.py`, `cart.py`, `report.py`, from `test/bench/edit-task.ts`): **the test edits files there only, never in your real projects.** Package 0.11.0 is installed **in the test profile only**; your normal window is not touched (lesson 10). A hash of your settings file is taken before and after.
- **The Mac's server, no setting changed**: package 0.1.15; `/health` and the engine process read before and after (lessons 40, 43). The model is the catalogue's **`coder-medium`** (window 32768, tools). With this one code model the desktop application's model and its embedding model stay loaded too. **Choose a moment when the desktop application is idle.**
- **Part 4 uses the stub** (`npm run stub`, on `127.0.0.1:8099`, started by the agent): a real model rarely touches a secret file, so the risky edit is scripted. The test profile's own settings then point at the stub; your normal settings are not touched.
- **Left out on purpose:** the rightness of the edits over many runs (the bench, below), **Auto** (it behaves as **Edit automatically** today, D-054 (2); the tests cover it), every rule of the safety check but one (the tests cover each), tooltips and looks (lesson 34), other models, Windows.

## Part 0: prepare (agent, about 4 minutes)

**Terminal: Terminal (zsh)**, run by the agent.

**You start with:** every VS Code test window quit; your normal window open, with no blue **Update** button in its title bar (lesson 1).
**You leave with:** the package 0.11.0 built, the throw-away project, the test profile pointed at the Mac's server by discovery, the package installed there, the test window open.

```bash
pgrep -f "p2t-vscode-data" | wc -l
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

Expected: ends with `assistant-cabinet-coder-0.11.0.vsix`.

```bash
rm -rf /Users/ydekpo/p2t-test-workspace /Users/ydekpo/p2t-vscode-data /Users/ydekpo/p2t-vscode-ext
```

```bash
mkdir -p /Users/ydekpo/p2t-test-workspace /Users/ydekpo/p2t-vscode-data/User /Users/ydekpo/p2t-vscode-ext && printf '{}\n' > /Users/ydekpo/p2t-vscode-data/User/settings.json
```

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && node -e 'const p=require("node:path"),fs=require("node:fs");const {EDIT_PROJECT}=require("./out/test/bench/edit-task.js");for(const [n,t] of Object.entries(EDIT_PROJECT)){fs.writeFileSync(p.join("/Users/ydekpo/p2t-test-workspace",n),t)}' && ls /Users/ydekpo/p2t-test-workspace
```

Expected: `cart.py pricing.py report.py`.

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p2t-vscode-data --extensions-dir /Users/ydekpo/p2t-vscode-ext --install-extension /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder/assistant-cabinet-coder-0.11.0.vsix
```

```bash
curl -s http://127.0.0.1:1975/health | grep -o '"version":"[^"]*"\|"model_count":[0-9]*'; ps -o pid=,etime= -p "$(pgrep -f 'ollama serve' | head -1)"
```

Expected: `"version":"0.1.15"`, the model count and the engine process, kept for the end (lessons 40, 43). After your "go" (the desktop application idle):

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p2t-vscode-data --extensions-dir /Users/ydekpo/p2t-vscode-ext --new-window /Users/ydekpo/p2t-test-workspace
```

## Part 1: (a) the chip, the menu and Shift+Tab (you, about 3 minutes)

**Terminal:** none for you.

**You start with:** the test window open.
**You leave with:** the mode **Plan** chosen, one screenshot.

1. **Make sure this is the test window (lesson 2):** its title contains `p2t-test-workspace` and the Extensions view lists only **Assistant Cabinet Coder** (version **0.11.0**). Click **Continue without Signing In** if asked, then **Yes, I trust the authors**. The status bar reads **Cabinet: connected**.
2. Open the tab **Assistant Cabinet Coder** in the right side bar and choose **coder-medium** in the model pill. At the right of the composer, beside the send arrow, a small chip reads **Manual** with its icon. **Click it**: a menu **Modes** opens above the input, with **Shift+Tab switches modes from the input** in its header and four entries (**Manual**, **Edit automatically**, **Plan**, **Auto**), each with one line, a check mark on **Manual**. **Take the screenshot `p2t-a-menu.png`.**
3. Press **Escape** (the menu closes). Click in the input, then press **Shift+Tab** twice, slowly: the chip reads **Plan**.

**Answer:** "done" and the screenshot.

## Part 2: (b) Plan, then Edit automatically (you, about 6 minutes)

**Terminal:** none for you.

**You start with:** the chip on **Plan**.
**You leave with:** a plan and its edits applied without any Accept, two screenshots.

1. Say "ready". The agent puts the task in your clipboard:

```bash
printf '%s' "Rename the function total_price to order_total everywhere in this project: its definition and every import and call. Change the files, then say which files you changed." | pbcopy
```

Click in the input, press **Cmd+V** and send. Wait for the answer (about half a minute; a few **Read** or **Search** lines, **no Edit line**). Expected: your message shows **Plan** under its text; the answer ends with a plan, then **Carry out this plan:** and the buttons **Start in Manual**, **Start in Edit automatically**, **Start in Auto**, **Keep planning**. **Take the screenshot `p2t-b-plan.png`.**

2. Click **Start in Edit automatically**. Expected: the chip reads **Edit automatically**; a message **Carry out the plan you presented. ...** is sent, marked **Edit automatically**; the agent edits the three files **without asking you anything** (no diff view to accept); each **Edit** line says **applied automatically** and has an **Undo** arrow, and the answer has **Undo all**. **Take the screenshot `p2t-b-edit-auto.png`** of the end of the answer.

**What the agent reads:** the three files (the new name everywhere, nothing else changed), the log (`mode=plan` on the first message's requests, `mode=edit` and `outcome=accepted` on the edits, no `risk=`, no text):

```bash
cd /Users/ydekpo/p2t-test-workspace && grep -c "order_total" pricing.py cart.py report.py; grep -c "total_price" pricing.py cart.py report.py
```

```bash
find /Users/ydekpo/p2t-vscode-data/logs -name "*Cabinet*.log" -exec grep -h "call=tool\|call=chat" {} \; | tail -40
```

**Answer:** "ready", then "done" and the two screenshots.

## Part 3: (c) Undo all, and VS Code's own Undo (you, about 5 minutes)

**Terminal:** none for you.

**You start with:** the answer of Part 2 with its **Undo all**.
**You leave with:** the three files as they were, then one edit taken back by VS Code's own Undo.

1. Click **Undo all** under the answer. Expected: a line above the input says how many edits were undone (for example **5 edits undone.**); each **Edit** line now says **undone** and has no arrow. Say "done 1".

**What the agent reads:** the three files equal to the bench's originals, and one `call=undo ... outcome=done` line per edit:

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && node -e 'const fs=require("node:fs");const {EDIT_PROJECT}=require("./out/test/bench/edit-task.js");for(const [n,t] of Object.entries(EDIT_PROJECT)){console.log(n, fs.readFileSync("/Users/ydekpo/p2t-test-workspace/"+n,"utf8")===t?"original":"changed")}'
```

2. The chip still reads **Edit automatically**. Say "ready 2". The agent puts a message in your clipboard:

```bash
printf '%s' "In cart.py, rename the method checkout to pay. Read the file first." | pbcopy
```

Click in the input, press **Cmd+V** and send. Expected: one **Edit** line **applied automatically**, and VS Code shows `cart.py` in a tab. **Click in that `cart.py` tab**, press **Cmd+Z** (VS Code's own Undo), then **Cmd+S**. Say "done 2".

**What the agent reads:** whether `cart.py` reads `def checkout` again (VS Code's own Undo took the panel's edit back) or `def pay` (it did not); the answer is written in the README either way:

```bash
grep -n "def checkout\|def pay" /Users/ydekpo/p2t-test-workspace/cart.py
```

**Answer:** "done 1", "ready 2", "done 2".

## Part 4: (d) a risky edit that waits, with the stub (you, about 5 minutes)

**Terminal:** none for you; the agent starts the stub and points the test profile at it.

**You start with:** the test window open.
**You leave with:** one more conversation, one screenshot.

The agent starts the stub in the background and writes into the test profile's settings (`/Users/ydekpo/p2t-vscode-data/User/settings.json`, with its file-writing tool) the line `"assistantCabinetCoder.serverUrl": "http://127.0.0.1:8099"`:

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && npm run stub
```

1. In the test window press **Cmd+Shift+P**, type `Developer: Reload Window` and press **Enter**. Open the tab **Assistant Cabinet Coder**, click **+**, choose **cabinet-chat** in the model pill, and make sure the chip reads **Edit automatically** (click it and choose **Edit automatically** if not; the setting `initialMode` is left at **Manual**, so a new conversation starts in Manual). Say "ready". The agent puts the message in your clipboard:

```bash
printf '%s' "[stub:agent-modes:report.py] go" | pbcopy
```

Click in the input, press **Cmd+V** and send. Expected within a few seconds: a **Read** line, an **Edit** line of `report.py` **applied automatically**, then an **Edit** line of `.env` that **waits**: it has the three decision icons and, under it, **Waiting for you: this file may hold secrets.**; VS Code shows its diff. **Take the screenshot `p2t-d-risky.png`.** Then click **Accept** (the check mark) on that line.

2. When the answer has ended, click the **Undo** arrow of the `.env` line. Expected: that line says **undone**. Say "done".

**What the agent reads:** `.env` created then removed by the Undo, `report.py` changed by the stub; the log's `risk=secret_file` on the `.env` edit, `call=undo ... outcome=done`; in the stub's console one answer of `agent-modes` per step. The agent then stops the stub and removes the line from the test profile's settings.

```bash
ls -a /Users/ydekpo/p2t-test-workspace; find /Users/ydekpo/p2t-vscode-data/logs -name "*Cabinet*.log" -exec grep -h "risk=\|call=undo" {} \; | tail -10
```

**Answer:** "ready", then "done" and the screenshot.

## Part 5: clean up (you, then the agent, about 2 minutes)

1. **Quit the test instance from its own Dock icon** (right-click, **Quit**; lesson 16). Say "quit".

```bash
pgrep -f "p2t-vscode-data" | wc -l
```

Expected: `0`; nothing below runs before it (lesson 6).

```bash
shasum -a 256 "/Users/ydekpo/Library/Application Support/Code/User/settings.json"
```

Expected: the same hash as in Part 0.

```bash
ls /Users/ydekpo/.vscode/extensions | grep -i cabinet
```

Expected: the same list as in Part 0.

```bash
curl -s http://127.0.0.1:1975/health | grep -o '"version":"[^"]*"\|"model_count":[0-9]*'; ps -o pid=,etime= -p "$(pgrep -f 'ollama serve' | head -1)"
```

Expected: the same version and model count as in Part 0, the same engine process (lessons 40, 43).

```bash
rm -rf /Users/ydekpo/p2t-test-workspace /Users/ydekpo/p2t-vscode-data /Users/ydekpo/p2t-vscode-ext
```

Nothing was changed on the server, so nothing is undone there.

## Part 6: the fixes asked during the test (agent, then you, about 3 minutes)

Added on 2 December 2026 after Parts 0 to 5, for D-054 (15) and (16): the tab's name and the mode carried to a new conversation. No request reaches the server. The agent prepares the test profile again as in Part 0 (package 0.11.0 rebuilt, an empty project, the window opened) and removes it after.

1. The tab in the right side bar reads **Cabinet Coder**. Open it and choose **coder-medium**. The chip reads **Manual**.
2. Click the chip and choose **Edit automatically**. Click **+** (new conversation): the chip still reads **Edit automatically**.
3. Click the chip and choose **Plan**. Click **+**: the chip reads **Edit automatically** again (a choice of Plan applies to its conversation only). **Take the screenshot `p2t-f-carry.png`.**

**Answer:** "done" and the screenshot. Then quit the test instance from its own Dock icon.

## Walked by the agent before the run (1 December 2026)

- `npm test` before the run: **674 tests, all passing** (624 at the start of the lot; 50 added in `test/modes.test.ts`; three existing tests changed with the owner's approval, D-054); `npm run lint` and `npx prettier --check .` clean; the untouchable paths unchanged.
- Against the stub and scripted models (no editor): every mode, the safety check, Undo and Undo all, Plan and its choices, the starting mode, the privacy of the log, the webview's chip, menu, Shift+Tab and buttons (`test/modes.test.ts`).
- The bench's task 15 on the Mac's 0.1.15 (D-054 (14)): `coder-medium` right 2 of 2 in **Edit automatically** (5 edits, none paused) and 2 of 2 in **Plan** then **Start in Edit automatically**; `coder-large` right in both; 0 of 2 in **Manual** where the bench refuses every edit. First request: 998 prompt tokens in Manual, 1 009 in Edit automatically, 863 in Plan.
- **Not walked**, the owner's part: everything in the editor, among it whether VS Code's own Undo takes back an edit applied by the panel (Part 3, lesson 38).

## Run record (2 December 2026, morning, played by the owner on the Mac, walked part by part in the chat)

- Date and VS Code version: 2 December 2026, VS Code 1.148.0, package 0.11.0 in the test profile only (37 files), Mac server 0.1.15 (32 models, engine process 52006 the same in Part 0, after Part 4 and at the end), `coder-medium`; settings hash `b73ff1fc...ec11ab` and the normal profile's `assistant-cabinet-coder-0.2.1` the same at the start and the end.
- Matched:
  - **Part 1 (a):** the chip **Manual** beside the send arrow; the menu **Modes** with its hint, four entries, their lines and the check mark (the owner's first screenshot); Escape; two Shift+Tab gave **Plan**.
  - **Part 2 (b):** in Plan, five read and search lines and no edit, the message marked **Plan**, a plan and the four choices; **Start in Edit automatically** switched the chip and sent the carry-out message marked **Edit automatically**; three edits **applied automatically** with no click, each with **Undo**, and **Undo all**. The files checked right by the bench's check (the new name everywhere, nothing else changed); the log `mode=plan`, then `mode=edit` with `outcome=accepted`, no `risk=`, no text.
  - **Part 3 (c):** **Undo all** said **3 edits undone.**, each line **undone**, the three files equal to the originals, three `call=undo ... outcome=done`. Then one edit applied automatically in `cart.py`, and **VS Code's own Cmd+Z then Cmd+S took it back** (`def checkout` again): an edit applied by the panel through `WorkspaceEdit` can be undone with the editor's own Undo (lesson 38, measured).
  - **Part 4 (d), with the stub:** the read, the edit of `report.py` **applied automatically**, the creation of `.env` waiting with **Waiting for you: this file may hold secrets.** and the diff view; Accept; then **Undo all** (the owner's choice, instead of the single Undo) undid both: **2 edits undone.**, `.env` removed, `report.py` back; the log `risk=secret_file` and two `call=undo ... outcome=done`.
  - **Part 5:** no test process left, the settings hash, the normal profile's extension and the server the same; the test folders removed.
  - **Part 6 (the fixes):** the tab **Cabinet Coder**; **Edit automatically** carried to a new conversation; after a pick of **Plan**, a new conversation back in **Edit automatically**; "Bonjour" answered in French and "Hello" in English (the owner's three screenshots).
- Deviated:
  - **Part 2: the plan, then the answers after the edits, were in Swedish** for an English task; the carry-out sentence ("Keep writing in the language of the earlier messages") kept it, and a later English message was answered in Swedish too. Reading the measure's saved answers then showed the same drift there (lesson 48). Fixed after the test, measured (D-054 (17)): the last sentence of every mode's prompt and the carry-out message changed.
  - **The owner's requests during the test:** the tab named **Cabinet Coder** (D-054 (15)); a new conversation keeps the last mode picked, as in the reference's documentation (D-054 (16)). Both built after Part 5 and checked in Part 6.
  - **The agent wrote two messages to the owner in English** (Parts 3 and 4; lesson 47).
- Noted, not fixed (lesson 34): in Plan, the plan's choices also follow an answer that is not a plan (a greeting answered in Plan, the owner's second screenshot of Part 6); a later lot may offer them only when the answer looks like a plan.
- Not shown: **Auto** in the editor (it behaves as Edit automatically today, covered by the tests); the other rules of the safety check (the tests); the language drift's rate over many runs (14 answers per wording, D-054 (17)).
- After the test: `npm test` **676 tests, all passing** (624 at the start; 52 added; five existing tests changed with the owner's approval: the version and the settings in `test/manifest.test.ts`, the edit guard in `test/agent-guards.test.ts`, the container's title in `test/panel-guards.test.ts`, the prompt's pinned length in `test/tools.test.ts`); `npm run lint` and `npx prettier --check .` clean; the untouchable paths unchanged. Nothing was changed on the server.
