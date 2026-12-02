# Human test P2s: the living answer, on the Mac (about 25 minutes)

This test proves what Lot P2s built (decision D-055) in the real VS Code, which the bench and the tests cannot show (they have no layout and no motion): (a) while a long task runs, one word names what the agent does, with dots that move, and a thread runs along the steps; (b) the setting `assistantCabinetCoder.progressDisplay` (`full`, `reduced`, `off`) applied at once, with no reload; (c) VS Code's own reduced-motion choice stops every movement; (d) the answer ends with one folded line that opens, and a reloaded conversation shows the same line.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`, lessons 1, 2, 6, 10, 16, 22, 34, 36, 40, 43, 44, 46 and 50 of `docs/LESSONS.md`, and the owner's rule: **no action of yours needs to be faster than about 20 seconds**; the agent checks the log and the files itself and asks you only for unhurried clicks, texts to paste (given ready to copy) and screenshots. **No screenshot file needs renaming**: send it as it is (the names below only say which step it shows). Every command is a Terminal (zsh) command on the Mac; **the agent runs every command that needs no click or `sudo`**. This test has no stop step. Looks that do not change what the display tells (a tooltip, a colour's exact shade) are written in the run record and left for later (lesson 34).

## How this test is built

- **A separate VS Code profile**: `/Users/ydekpo/p2s-vscode-data` and `/Users/ydekpo/p2s-vscode-ext`, and a **throw-away project** `/Users/ydekpo/p2s-test-workspace` holding a copy of this extension's `src` folder (about 30 files, so that a task of 20 steps or more is natural): **the test edits files there only, never in your real projects.** Package 0.12.0 is installed **in the test profile only**; your normal window is not touched (lesson 10). A hash of your settings file is taken before and after.
- **The Mac's server, no setting changed**: package 0.1.15; `/health` and the engine process read before and after (lessons 40, 43). The model is the catalogue's **`coder-medium`** (window 32768, tools). **Choose a moment when the desktop application is idle.**
- **Left out on purpose:** the rightness of the answers (the bench), the request body not depending on the display (a test compares it byte for byte for the three displays), the exact timing of the dots (CSS), other models, Windows.

## Part 0: prepare (agent, about 4 minutes)

**Terminal: Terminal (zsh)**, run by the agent.

**You start with:** every VS Code test window quit; your normal window open, with no blue **Update** button in its title bar (lesson 1).
**You leave with:** the package 0.12.0 built, the throw-away project, the test profile pointed at the Mac's server by discovery, the package installed there, the test window open.

```bash
pgrep -f "p2s-vscode-data" | wc -l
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

Expected: ends with `assistant-cabinet-coder-0.12.0.vsix`.

```bash
rm -rf /Users/ydekpo/p2s-test-workspace /Users/ydekpo/p2s-vscode-data /Users/ydekpo/p2s-vscode-ext
```

```bash
mkdir -p /Users/ydekpo/p2s-test-workspace /Users/ydekpo/p2s-vscode-data/User /Users/ydekpo/p2s-vscode-ext && printf '{}\n' > /Users/ydekpo/p2s-vscode-data/User/settings.json && cp -R /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder/src /Users/ydekpo/p2s-test-workspace/src && ls /Users/ydekpo/p2s-test-workspace/src | wc -l
```

Expected: a number near `30`.

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p2s-vscode-data --extensions-dir /Users/ydekpo/p2s-vscode-ext --install-extension /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder/assistant-cabinet-coder-0.12.0.vsix
```

```bash
curl -s http://127.0.0.1:1975/health | grep -o '"version":"[^"]*"\|"model_count":[0-9]*'; ps -o pid=,etime= -p "$(pgrep -f 'ollama serve' | head -1)"
```

Expected: `"version":"0.1.15"`, the model count and the engine process, kept for the end (lessons 40, 43). After your "go" (the desktop application idle):

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p2s-vscode-data --extensions-dir /Users/ydekpo/p2s-vscode-ext --new-window /Users/ydekpo/p2s-test-workspace
```

## Part 1: (a) a long task, in the full display (you, about 8 minutes)

**Terminal:** none for you.

**You start with:** the test window open.
**You leave with:** a long answer finished, three screenshots.

1. **Make sure this is the test window (lesson 2):** its title contains `p2s-test-workspace` and the Extensions view lists only **Assistant Cabinet Coder** (version **0.12.0**). Click **Continue without Signing In** if asked, then **Yes, I trust the authors**. The status bar reads **Cabinet: connected**.
2. Open the tab **Cabinet Coder** in the right side bar and choose the model **coder-medium**. The mode chip reads **Manual**: leave it (this task changes nothing).
3. Paste this text in the input and press **Enter**:

```text
Read every file of the src folder one by one, then tell me, for each file, the name of its first exported function. Do not change anything.
```

4. While it works (it takes a few minutes, take your time): **take the screenshot `p2s-1-live.png`** of the panel once, in the middle of the task: you should see a word with moving dots at the foot of the answer, a line along the steps with a node for each, and, from the fourth read, the reads folded into one node such as **Read 5 files**.
5. When the answer has ended, **take the screenshot `p2s-1-folded.png`**: the steps are folded into one line above the final text (for example **Worked 3 min 10 s · 31 steps**) and the final text is fully visible, never cut at the bottom.
6. Click that line, then click one **Read N files** node: **take the screenshot `p2s-1-open.png`**.

**Answer:** "done" and the three screenshots. The agent reads the log (the steps, the durations, no failure) and checks that the line's step count matches.

## Part 2: (b) the setting, applied at once (you, about 7 minutes)

**Terminal:** none for you.

**You start with:** the full display, the first answer finished.
**You leave with:** the displays `reduced` and `off` seen on a running task, then `full` back, three screenshots.

1. Paste this text in the input and press **Enter**:

```text
Search the src folder for every use of the word "session" and tell me which three files use it the most. Do not change anything.
```

2. While it runs, open the settings with **Cmd+,** (a Settings tab opens beside the panel), type `progressDisplay` in the search field and set **Assistant Cabinet Coder: Progress Display** to **reduced**. Go back to the panel without reloading anything: **take the screenshot `p2s-2-reduced.png`**: the word and its dots and one line per step remain; no grey lines of reasoning appear; the thread is still there.
3. In the settings set it to **off**: **take the screenshot `p2s-2-off.png`**: one plain word, no dots, no motion, no thread; the steps wait behind one line (**Working: N steps so far**) that opens when you click it.
4. When the answer has ended, set the setting back to **full**. The answer's line above its text is still there. **Take the screenshot `p2s-2-full-again.png`.**

**Answer:** "done" and the three screenshots. The agent reads the log: the requests of the two tasks carry the same fields; nothing of the display is in the log.

## Part 3: (c) VS Code's reduced motion (you, about 3 minutes)

**Terminal:** none for you.

**You start with:** the display back on `full`.
**You leave with:** one screenshot, the motion setting put back.

1. In the test window's settings (this profile only) search for `reduceMotion` and set **Workbench: Reduce Motion** to **on**.
2. Paste this text in the input and press **Enter**, and **take the screenshot `p2s-3-reduced-motion.png`** while it runs: the dots and the node of the running step are still, but the word, the thread and the seconds are there.

```text
List the files of the src folder, then read the three largest ones and say what each is for. Do not change anything.
```

3. When it has ended, set **Workbench: Reduce Motion** back to its default.

**Answer:** "done" and the screenshot.

## Part 4: (d) an edit with its Undo in the thread, then a reload (you, about 4 minutes)

**Terminal:** none for you.

**You start with:** the test window, the display on `full`.
**You leave with:** an edit applied by itself in the thread, a reload, one screenshot.

1. Click the mode chip and choose **Edit automatically**. Paste this text and press **Enter**:

```text
In the three shortest files of the src folder, add a one-line comment at the very top that says what the file is for.
```

2. When it has ended: the edit lines are **never** folded into a **Read N files** node, each shows **applied automatically** and its **Undo** (the line above the text is open with a click; the edits stay visible). **Take the screenshot `p2s-4-edits.png`.**
3. Press **Cmd+Shift+P**, type `Developer: Reload Window` and press **Enter**. Open the tab **Cabinet Coder** again: the last conversation is there with the same folded line. **Take the screenshot `p2s-4-reloaded.png`.**

**Answer:** "done" and the two screenshots. The agent checks the files of the throw-away project and the saved file's optional fields (a time on each step, the working time).

## Part 5: clean up (agent, about 2 minutes)

**Terminal: Terminal (zsh)**, run by the agent, after you quit the test window from its own Dock icon.

**You start with:** the test window quit (a "Device or resource busy" message later would mean it is not, lesson 6).
**You leave with:** no test process, no test folder, your settings and the server as they were.

```bash
pgrep -f "p2s-vscode-data" | wc -l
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
rm -rf /Users/ydekpo/p2s-test-workspace /Users/ydekpo/p2s-vscode-data /Users/ydekpo/p2s-vscode-ext
```

Nothing was changed on the server, so nothing is undone there.

## Walked by the agent before the run (2 December 2026)

- `npm test`: **731 tests, all passing** (676 at the start; 55 added in `test/progress.test.ts`; one existing test changed with the owner's approval, the version and the settings of `test/manifest.test.ts`); `npm run lint` and `npx prettier --check .` clean; the untouchable paths unchanged.
- The panel rendered with the real page, stylesheet and script in a headless Chrome, with a dark and a light theme's colours and scripted states (full live, folded, off): the thread, its nodes, the group, the fold and the live line were drawn as intended. A defect was found and fixed that way (a line beside the final text of a folded answer).
- VS Code 1.148.0 gives a webview the class `vscode-reduce-motion` on its body when its reduce-motion choice is on (read in `out/vs/workbench/contrib/webview/browser/pre/index.html` of the installed app); the stylesheet honours it, and the media query.
- **Not walked**, the owner's part: everything in the editor, among it whether the dots really move and stop as described, how a 30-step answer reads in the real panel, and whether the line along the steps looks right next to VS Code's own theme.

## Run record

Played on 2 December 2026 by the owner, part by part in the chat, on the Mac (VS Code 1.148.0, a separate profile, package 0.12.0 in that profile only, the server's package 0.1.15, the model `coder-medium`, the desktop application idle). The agent read the extension's log after each part (codes, durations and counts only; no content in it) and the saved conversation at the end.

**Verdict: Lot P2s passed.** Every point the test set out to prove was seen on the owner's screen and agreed with the log. Four defects were found (the first three belong to this lot's display, the fourth to the window budget of Lots P2b, P2d and P2r); none stops the display from working. The owner asked for solutions to all four, the fourth above all (see "Defects found" and the decisions that follow this lot).

### Part 0 (agent)

Package 0.12.0 built (37 files, 166.85 KB), throw-away project `p2s-test-workspace` (28 files copied from `src`), test profile pointed at the Mac's server, package installed there. Before: settings hash `b73ff1fc809f0fa4cf427ad9dfcaddeef9af0bdbabb5525ff22ccd905aec11ab`, server version 0.1.15, 22 models, engine process 10949.

### Part 1 (a): a long task in the `full` display. Passed.

- Three screenshots: the live panel (a word with dots, the thread, nodes, a group **Read 7 files** and **Read 4 files**), the folded answer (**Worked 1 min 07 s · 40 steps**, final text complete, never cut at the bottom), and the folded line opened (the thread, the reasoning under **Thought**, a group **Searched 13 times**).
- Log: 41 requests, 40 of them with a tool (the 41st wrote the answer): the line's 40 steps and 1 min 07 s match (first request to last: about 67 s; saved `workedMs` 67325). A step's time on the thread matches the log (List 2 s for 2191 ms, searches 4 s for 3840 ms and 2 s for 2474 ms). Four tool calls failed (`not_found`: three reads and one search), none the display's doing.
- A group opened by the owner (screenshot 4, in the next message) showed its reasoning under **Thought** and its three failed reads in red.

### Part 2 (b): the setting applied at once. Passed.

- The owner used a longer task than the script's (read every file and count a word), because the script's search task could end in under 30 seconds and leave no unhurried window to change the setting twice (the script text is left as it was; this note is the trace).
- `reduced` (screenshot): the word with its dots, the thread, the nodes and the step times stay; no grey reasoning lines. `off` (screenshot): **Working: 27 steps so far** behind one line, **Thinking (0 s)** with a still dot, no thread. Back to `full`: the answer's line is there (**Worked 1 min 41 s · 38 steps**; 39 requests, 38 with a tool).
- Log: the two tasks' requests carry the same fields (the only difference: `reasoning`, absent from four requests of the second because the model gave none). Nothing of the display is in the log. Three `call=models` lines, one per change of the setting (see defect 3).

### Part 3 (c): VS Code's reduced motion. Passed.

`workbench.reduceMotion` on in the test profile; during a task of 34 steps the owner watched the panel for about ten seconds: the dots and the running node did not move (the line only lengthens as the seconds and the steps come). Put back to `off` afterwards (the profile's settings file read `"workbench.reduceMotion": "off"`).

### Part 4 (d): edits in the thread, then a reload. Passed.

- Edit automatically, a task of 16 steps in **9 min 52 s** (two summaries, two engine failures resent). Two edits were applied by themselves (`keys.ts` and `memory.ts`, each with its one-line comment at the top, read in the throw-away project afterwards; the real project untouched, `git status` clean). Each edit line is on its own, never folded into a **Read N files** node, with **applied automatically**, its Undo icon and **Undo all** under the answer. The three attempts on a third file failed (`text_not_found`, `invalid_arguments`, `text_not_found`).
- After a **Developer: Reload Window**: the conversation came back with the same folded line (**Worked 9 min 52 s · 16 steps · 2 summaries**) and the same error text. The Undo icons and **Undo all** are gone, as decision D-054 says (the undo records live in memory only); this is the starting point of the owner's request for checkpoints that survive a reload (see below).
- Saved file: format 2; 4 answers of 40, 38, 34 and 16 steps; **every step carries `ms`** (maximum 222173 ms) and every answer `workedMs` (67325, 101087, 219030, 592473), as the lines show.

### Defects found (nothing fixed during the test, lesson 34)

1. **A group hides a failure.** **Read 9 files** held three failed reads, yet its node was green; closed, the thread looks clean. The group's node must show the worst state of what it holds, and its title that some calls failed.
2. **A stray "Thought" line** stays between the folded line and the final text (the last step's reasoning). It belongs inside the fold.
3. **A display setting refreshes the model list.** Each change of `progressDisplay` made one `call=models` request; only the settings that name the server (address, certificate, discovery, timeout) need it.
4. **The conversation overflowed the window and the answer stopped** (Part 4, step 17): the engine refused the request (`context_too_large`, 36357 tokens estimated for a window of 32768) and the work was left unfinished. Cause measured in the saved conversation: at the 15th and 16th steps the model wrote a whole file into the arguments of `propose_edit` (20371 and 40781 characters); the window budget masks old tool **results** but never a past call's **arguments**, so these 61152 characters alone exceeded the request limit (58982 characters) and the summary of the earlier steps could not lower them. Not a display problem and not new in 0.12.0; it comes from the budget of Lots P2b, P2d and P2r. The owner's note: the server's measurements of the models' reasoning levels were running at that time and may have slowed the engine (the very long steps, 106 s and 222 s, fit that), but the refusal itself comes from the size of the request.

Looks left for later (lesson 34): a model-name tooltip floating over a screenshot.

### Part 5 (agent): clean up. Done.

The test window quit by the owner; no test process; the settings hash unchanged; the server unchanged (version 0.1.15, 22 models, the same engine process 10949, up 7 h 16 min, no restart); the three test folders removed. Nothing was changed on the server.
