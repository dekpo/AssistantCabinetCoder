# Human test P4a: the code models' menu, the Effort row and the server's hard cases, on the Mac (about 40 minutes)

This test proves what Lot P4a built (decision D-064) in the real VS Code. The tests can only imitate the editor, the server and the models.

- **On the Mac's own server:**
  - (a) the model list shows the server's tested range first, in the group **Tested for coding**, each model with its size;
  - (b) a new workspace starts on the server's default model of the range;
  - (c) the **Effort** row in the menu **Modes**: present on `coder-medium`, absent on a model without levels, and the level sent;
  - (d) the panel's three tasks (read, search, edit with approval) on `coder-medium` and `coder-large` (task 6 of the lot).
- **Against the stub:**
  - (e) a gateway that goes away in the middle of an answer and comes back;
  - (f) a server whose model engine is stopped, then started again;
  - (g) a server with no chat model.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`, lessons 1, 2, 6, 10, 15, 16, 18, 22, 26, 36, 40, 43, 44, 47, 56 and 64 of `docs/LESSONS.md`, and the owner's rule: **no action of yours needs to be faster than about 20 seconds**. The agent checks the log, the stub's console, the saved conversations and the server itself, and asks you only for unhurried clicks, texts to paste (given ready to copy) and screenshots. **No screenshot file needs renaming**: send it as it is; the agent writes in the run record which step it shows.

## How this test is built

- **A separate VS Code profile.**
  - Folders: `/Users/ydekpo/p4a-vscode-data` and `/Users/ydekpo/p4a-vscode-ext`.
  - A **throw-away project**, `/Users/ydekpo/p4a-test-workspace`: P0b's small calculator, with `calc/operations.py`, `calc/__init__.py`, `main.py`, `tests/test_operations.py`, `README.md` and `notes.txt`.
  - Package 0.19.0 is installed **in the test profile only**; your normal VS Code is not touched (lesson 10).
- **Parts 1 to 3 use the Mac's own server**, found by discovery (the test profile's settings are empty).
- **Parts 4 to 6 use the stub**, on `127.0.0.1:8099`, started and stopped by the agent. The test profile's own settings then point at it (`assistantCabinetCoder.serverUrl`); your normal settings are not touched.
- **What the agent reads after each part:**
  - the test profile's log: per request `model=`, `effort=` (only when a level was chosen), `step=`, `code=`, the resends; never a text or a path;
  - the stub's console;
  - the project's files;
  - the server's state before and after (lessons 40, 43).
- **Left out on purpose** (tested by the agent's tests only, `test/models.test.ts`):
  - a level the server refuses (the real server took every level of the bench);
  - `server_busy` (unchanged by this lot);
  - Linux (no Linux machine);
  - a remote window.

## Part 0: prepare (agent, about 4 minutes)

**Terminal: Terminal (zsh)**, run by the agent.

**You start with:** every VS Code test window quit; your normal window open, with no blue **Update** button in its title bar (lesson 1).
**You leave with:** the package 0.19.0 built and installed in the test profile, the throw-away project, the server's state written down.

```bash
pgrep -f "p4a-vscode-data" | wc -l
```

Expected: `0`.

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --version
```

Expected: `1.149.0` on the first line (checked by the agent on 6 December 2026).

```bash
shasum -a 256 "/Users/ydekpo/Library/Application Support/Code/User/settings.json"
```

Expected: a hash, kept for the end.

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && npm run package
```

Expected: ends with `assistant-cabinet-coder-0.19.0.vsix`.

```bash
rm -rf /Users/ydekpo/p4a-test-workspace /Users/ydekpo/p4a-vscode-data /Users/ydekpo/p4a-vscode-ext && mkdir -p /Users/ydekpo/p4a-test-workspace/calc /Users/ydekpo/p4a-test-workspace/tests /Users/ydekpo/p4a-vscode-data/User /Users/ydekpo/p4a-vscode-ext && printf '{}\n' > /Users/ydekpo/p4a-vscode-data/User/settings.json
```

Then the agent writes the project's six files **with its file-writing tool** (lesson 18), the same as P0b's:

- `README.md`: one line, "A tiny calculator used to test a coding assistant.";
- `calc/__init__.py`: imports the three functions;
- `calc/operations.py`: `add`, `subtract` and `multiply`, each with a one-line docstring;
- `main.py`: prints `add(2, 3)` and `multiply(4, 5)`;
- `tests/test_operations.py`: one test per function;
- `notes.txt`: two lines.

It records the hash of `calc/operations.py`:

```bash
cd /Users/ydekpo/p4a-test-workspace && shasum -a 256 calc/operations.py
```

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p4a-vscode-data --extensions-dir /Users/ydekpo/p4a-vscode-ext --install-extension /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder/assistant-cabinet-coder-0.19.0.vsix
```

Expected: `Extension 'assistant-cabinet-coder-0.19.0.vsix' was successfully installed.`

```bash
curl -s http://127.0.0.1:1975/health | grep -o '"version":"[^"]*"\|"model_count":[0-9]*\|"default_model_alias":"[^"]*"'; ps -o pid=,etime= -p "$(pgrep -f 'ollama serve' | head -1)"
```

Expected (on 6 December 2026): `0.1.17`, 26 models, `cabinet-small`, and the engine's process; kept for the end. If the default alias is no longer in the range, the agent rewrites Part 1's step 3 before giving it.

```bash
curl -s http://127.0.0.1:1975/ide/v1/models | python3 -I -c 'import json,sys; [print(m["id"], m.get("coding_range"), (m.get("reasoning") or {}).get("levels")) for m in json.load(sys.stdin)["data"]]'
```

Expected: the range as the agent read it on 6 December 2026:

- `coder-compact` and `coder-mini` at 8 GB;
- `coder-medium` and `cabinet-small` at 16 GB;
- `coder-large` at 32 GB;
- `cabinet-xxl` at 128 GB;
- `coder-medium` with the levels `low`, `medium`, `high`;
- `devstral-2` without range and without levels.

The agent writes the expected list of Part 1 from this output.

## Part 1: the menu, the first model and the Effort row (you, about 5 minutes; no model is loaded)

**Terminal:** none for you. The agent opens the test window after your "go":

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p4a-vscode-data --extensions-dir /Users/ydekpo/p4a-vscode-ext --new-window /Users/ydekpo/p4a-test-workspace
```

**You start with:** the test window open.
**You leave with:** three screenshots; no message sent.

1. **Make sure this is the test window (lesson 2).**
   - Its title contains `p4a-test-workspace`.
   - The Extensions view lists only **Assistant Cabinet Coder** (version **0.19.0**).
   - Click **Continue without Signing In** if asked, then **Yes, I trust the authors**.
   - The status bar reads **Cabinet: connected**.
2. Open the tab **Cabinet Coder** in the right side bar.
3. Expected: the model list at the bottom of the input frame shows **`cabinet-small`**. This is the server's default, which is in the tested range: a new workspace starts on it (D-064 (1)).
4. Click the model list to open it. **Take a screenshot** of the open list. Expected:
   - a first group **Tested for coding**, from the smallest machine to the largest: `coder-compact`, `coder-mini`, `coder-medium`, `cabinet-small`, `coder-large`, `cabinet-xxl`;
   - then a group **Other models** with the others (`devstral-2`, `gemma4:12b`, ...).
5. Choose **`coder-medium`**. Click the mode chip (it reads **Manual**) to open the menu **Modes**. **Take a screenshot** of the open menu. Expected: under the four modes, a row **Effort** (with the line "How long the model reasons before it answers") and five buttons: **Auto (Low)** marked as chosen, **Low**, **Medium**, **High**. Press **Escape**.
6. Choose **`devstral-2`** in the list (in **Other models**). Open the menu **Modes** again. **Take a screenshot**. Expected: the four modes and **no Effort row** (this model offers no levels). Press **Escape**, then choose **`coder-medium`** again.

**Answer:** "done" and the three screenshots. Nothing is sent to the server in this part: the agent checks that the log holds no `call=chat` line.

## Part 2: `coder-medium`, the three tasks and one at Effort Medium (you, about 10 minutes)

**Before you start, about the desktop application:** the server is shared with it.

- This part **loads `coder-medium`** (about 13 GB).
- The Mac keeps at most two models loaded, so it may push out the model the desktop application uses and make its next answer slow. An editor answer at the same time as a desktop one slows both.
- Nothing is changed on the server: no setting, no restart.
- **Choose the moment**, and say "go".

**Terminal:** none for you.

**You start with:** Part 1 done, `coder-medium` chosen, the mode **Manual**.
**You leave with:** three tasks of `coder-medium` played, two screenshots.

For each task: click **+** first (a new conversation, lesson 26), check that the model is **`coder-medium`**, paste the text, press **Enter** and wait until the answer has ended (the arrow button comes back). Say "done" after each task: the agent reads the log and the file before the next one.

1. **Task 1, read, Effort Auto.** Paste and send:

```text
Explain what calc/operations.py does.
```

Expected: a **Read** line (maybe a **List** line first), then an explanation of the three functions.

2. **Task 2, search, Effort Medium.** Click **+**. Open the menu **Modes** and click **Medium** in the Effort row: the menu closes and the chip reads **Manual Medium**. **Take a screenshot** of the chip. Then paste and send:

```text
Where is the function multiply defined? Give the file and the line.
```

Expected: a **Search** or **Read** line, then `calc/operations.py` and the right line. It may take longer than task 1: the model reasons longer.

3. **Task 3, edit, Effort Auto.** Click **+** (a new conversation starts at Auto: the chip reads **Manual** alone). Paste and send:

```text
Add a function divide(a, b) to calc/operations.py that raises ValueError when b is 0.
```

Expected: a **Read** line, then an **Edit** line with its three icons and the diff view. **Look at the diff.** If it adds a correct `divide` without breaking the rest, click **Accept** (the check mark); otherwise click **Reject** (the cross) and say why. If the model answers without proposing an edit, say so.

4. **Take a screenshot** of the panel after task 3.

**What the agent reads for each task:**

- the log lines: `model=coder-medium`, `effort=medium` **on task 2's requests only** (none on tasks 1 and 3), the steps, the time, every `call=tool` line's `outcome=`, any `code=`;
- after task 3, `calc/operations.py`:

```bash
find /Users/ydekpo/p4a-vscode-data/logs -name "*Cabinet*.log" -exec grep -h "call=" {} \; | tail -30
```

```bash
cat /Users/ydekpo/p4a-test-workspace/calc/operations.py
```

**Answer:** after each task, "done" (and for task 3 your decision on the diff); at the end the two screenshots.

## Part 3: `coder-large`, the same three tasks (you, about 10 minutes)

**Before you start, about the desktop application:** this part **loads `coder-large`** (about 17 GB on top of `coder-medium`, which may stay loaded). It will very likely push out the desktop application's model and make its next answer slow. Nothing is changed on the server. **Choose the moment**, and say "go".

**Terminal: Terminal (zsh)**, run by the agent first.

**You start with:** Part 2 done.
**You leave with:** three tasks of `coder-large` played, one screenshot.

The agent puts `calc/operations.py` back as Part 0 wrote it, **with its file-writing tool**, and checks its hash against Part 0's:

```bash
cd /Users/ydekpo/p4a-test-workspace && shasum -a 256 calc/operations.py
```

1. **The level goes back to Auto when the model changes.**
   - Open the history (the clock icon) and open task 2's conversation (its chip reads **Manual Medium**).
   - Choose **`coder-large`** in the model list. Expected: the chip reads **Manual** alone.
   - Open the menu **Modes**: the Effort row now shows **Auto (On)**, **Off**, **On**.
   - **Take a screenshot** of the open menu, then press **Escape**.
2. Then the same three tasks as Part 2, each in a new conversation (**+**), with **`coder-large`** chosen, the same texts, the same decision on the diff. All three stay at **Auto**. The first task loads the model: **Reading the request** may last longer.

**What the agent reads for each task:** the same as Part 2, with `model=coder-large` and no `effort=`.

**Answer:** after each task, "done" (and for task 3 your decision on the diff); the screenshot of step 1.

## Part 4: the stub's range, and a gateway that goes away in the middle of an answer (you, about 6 minutes)

**Terminal: Terminal (zsh)**, run by the agent.

**You start with:** Part 3 done.
**You leave with:** two screenshots, one answer stopped by you.

The agent starts the stub in the background, with its console in a file it reads:

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && node out/test/stub-gateway/run.js --mode range-server --port 8099
```

Expected: `Stub gateway listening on http://127.0.0.1:8099 (mode: range-server).` The agent then writes into the test profile's settings (`/Users/ydekpo/p4a-vscode-data/User/settings.json`, with its file-writing tool) the line `"assistantCabinetCoder.serverUrl": "http://127.0.0.1:8099"`.

1. Within a few seconds the status bar reads **Cabinet: connected**. Expected: the model list shows **`cabinet-tested`**. The model you used (`coder-large`) is not on the stub, so the panel starts on the stub's default, which is in its range.
2. Open the model list. **Take a screenshot.** Expected:
   - **Tested for coding**: `coder-small`, `coder-mid`, `cabinet-tested`;
   - **Other models**: `other-model`;
   - no `cabinet-hidden` (a desktop alias outside the range).
3. Choose **`coder-mid`**, click **+**, paste and send:

```text
[stub:agent-loop:calc/operations.py] loop
```

Expected: a new **Read** line every 5 seconds. **Do nothing yet.**

- After two or three **Read** lines, the agent stops the stub and starts it again about three seconds later, with the same command as above.
- The panel should count down a short pause (about 10 seconds), then send the step again and go on with new **Read** lines.
- The agent watches this in the stub's console and the log; you do not need to.

4. When the agent says "you can stop", **take your time** and click the square (**Stop**). Then **take a screenshot** of the panel. Expected: **Read** lines before and after the gap, and **Stopped.** at the end, with no failure sentence.

**What the agent reads:**

- in the log, the request cut while the stub was down (`code=unreachable` or `code=stream_truncated`), then the same step sent again after the pause, then further steps;
- in the stub's console, `agent-loop` lines after the restart.

```bash
find /Users/ydekpo/p4a-vscode-data/logs -name "*Cabinet*.log" -exec grep -h "call=" {} \; | tail -20
```

**Answer:** "you can stop" comes from the agent; then "done" and the two screenshots.

## Part 5: the model engine stopped, then started again (you, about 5 minutes)

**Terminal: Terminal (zsh)**, run by the agent.

**You start with:** Part 4 done.
**You leave with:** two screenshots.

The agent stops the stub and starts it in the mode of a server whose engine is down:

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && node out/test/stub-gateway/run.js --mode runtime-down --port 8099
```

1. In the test window, open the Command Palette (**Cmd+Shift+P**), paste this text and press **Enter**. The panel then reads the server's list again:

```text
Developer: Reload Window
```

2. Open the tab **Cabinet Coder** if needed. **Take a screenshot.** Expected: the sentence "The server is running but its model engine is not, so no model can answer or use tools now. Ask the administrator to start the server again; the panel checks again at your next message." The list holds `coder-mid`, `coder-small` and `other-model`, without groups: the stopped engine gives no range.

The agent stops the stub and starts it in its normal range mode:

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && node out/test/stub-gateway/run.js --mode range-server --port 8099
```

3. When the agent says so, click **+**, paste and send (no reload this time):

```text
hello
```

4. **Take a screenshot.** Expected: the sentence about the engine is gone, the groups are back, and a short answer from the stub. The panel read the list again because of your message.

**Answer:** "done" and the two screenshots. The agent checks in the log the models call before the chat request of step 3.

## Part 6: a server with no chat model (you, about 3 minutes)

**Terminal: Terminal (zsh)**, run by the agent.

**You start with:** Part 5 done.
**You leave with:** one screenshot.

The agent stops the stub and starts it with no model:

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && node out/test/stub-gateway/run.js --mode no-models --port 8099
```

1. Open the Command Palette (**Cmd+Shift+P**), paste this text and press **Enter**:

```text
Developer: Reload Window
```

2. Open the tab **Cabinet Coder** if needed. **Take a screenshot.** Expected: the sentence "The server offers no model. Ask the administrator to add one." and no model in the list.

**Answer:** "done" and the screenshot.

## Part 7: clean up (agent, about 2 minutes)

**Terminal: Terminal (zsh)**, run by the agent, after you quit the test window from its own Dock icon.

**You start with:** the test window quit (a "Device or resource busy" message later would mean it is not, lesson 6).
**You leave with:** no test process, no stub, no test folder; your settings and the server as they were before the lot.

The agent stops the stub, then:

```bash
pgrep -f "p4a-vscode-data" | wc -l; lsof -nP -iTCP:8099 -sTCP:LISTEN | wc -l
```

Expected: `0` and `0`.

```bash
shasum -a 256 "/Users/ydekpo/Library/Application Support/Code/User/settings.json"
```

Expected: the same hash as in Part 0.

```bash
curl -s http://127.0.0.1:1975/health | grep -o '"version":"[^"]*"\|"model_count":[0-9]*\|"default_model_alias":"[^"]*"'; ps -o pid=,etime= -p "$(pgrep -f 'ollama serve' | head -1)"
```

Expected: the same version, model count, default and engine process as in Part 0.

```bash
rm -rf /Users/ydekpo/p4a-test-workspace /Users/ydekpo/p4a-vscode-data /Users/ydekpo/p4a-vscode-ext
```

## Walked by the agent before the run (6 December 2026)

- The full suite: 1 093 tests, 1 093 passing; `npm run lint` and `npm run format` clean.
- The Mac's server read at 19:59 (Paris): 0.1.17, 26 models, default `cabinet-small` in the range at 16 GB, the range and levels as Part 0 expects, `devstral-2` with tools and no levels; engine process 30637, up 2 days 2 hours.
- VS Code 1.149.0. Part 0 played by the agent at 19:59: the package `assistant-cabinet-coder-0.19.0.vsix` (44 files, 256.24 KB) installed in the test profile only; `calc/operations.py` hash `cd9c2ef1...`; the normal settings' hash `b73ff1fc...`.
- The stub's three new modes run by `test/models.test.ts`: the menu, the start, the levels, the stopped engine, no model, and a gateway gone mid-answer, played by a scripted send. **A real stop of the stub process during an answer has not been played before this test** (Part 4 is its first run).

## Run record (7 December 2026)

Times are the log's, in UTC (Paris is UTC+1). Screenshots are numbered in the order the owner sent them.

- **Part 1** (07:32, four screenshots, sent as they were): the test window opened by the agent; the log shows `call=models`, `call=health`, `call=agents roles=2`, all 200, no chat. Shown: the list starts on `cabinet-small · 16 GB` (screenshot 1), the group **Tested for coding** with the six models from 8 to 128 GB then **Other models** (screenshot 2), the Effort row **Auto (Low)**, Low, Medium, High on `coder-medium` (screenshot 3), no Effort row on `devstral-2` (screenshot 4). All as expected.
- **Change asked by the owner after Part 1:** remove the memory size from the range's labels (and with it the tooltip, which only named that size). The group already says the models were tested, and a server only offers the range its machine runs, so the size is redundant and widens the menu. Done at once: `media/panel.js` shows the alias alone, the three texts went from `messages.MODEL_PANEL`, the test of this lot's menu now expects the alias alone; D-064 (3), the README, the architecture and `SERVER.md` section 16 say so; the steps below no longer carry the size. The package was rebuilt and installed again in the test profile before Part 2.
- **Part 2, `coder-medium`** (07:47 to 07:58, screenshots 5 to 9). After the reload the list shows the aliases alone (screenshot 5).
  - Task 1 (Auto): `list_files` twice, `read_file`, the answer; 4 requests, 7 s, no `effort=`; right, in French (the desktop's locale, D-061).
  - Task 2 (Medium): the chip reads "Medium" beside the mode (screenshot 7); `search_text`, `read_file`, the answer; 3 requests, all `effort=medium`, about 2 s; first step's reasoning 169 against 51 at Auto; right (line 11).
  - Task 3 (Auto, new conversation): `list_files` twice, `read_file`, `propose_edit` accepted by the owner after 12.5 s, a closing sentence; 5 requests, no `effort=`. `divide` placed between `subtract` and `multiply`, correct (tried: `divide(6, 3)` 2.0, `divide(1, 0)` raises `ValueError`); one blank line instead of two before `multiply` (style only).
  - Noted, not acted on (cosmetic): in a narrow panel the mode chip is cut ("Man…").
- **Part 3, `coder-large`** (08:01 to 08:06, screenshots 10 and 11). `calc/operations.py` put back first (hash `cd9c2ef1...` again; Part 2's result kept in the agent's scratch folder).
  - Step 1: task 2's conversation (Medium) switched to `coder-large`: "Medium" left the chip, the Effort row shows **Auto (On)**, Off, On (screenshot 10).
  - Task 1: `read_file`, the answer; 2 requests, about 8 s with the load (first token 4.6 s), no `effort=`; the open file attached (`open_file=1`, P2g); right.
  - Task 2: `find_symbol` (`via=text`), the answer; 2 requests, about 3 s, no `effort=`; right (line 11, read in the saved conversation).
  - Task 3: `read_file`, `propose_edit` accepted after 8.5 s, a closing sentence; 3 requests, no `effort=`. `divide` added at the end with two blank lines, correct (tried as in Part 2; the other three functions unchanged).
  - Task 6 of the lot: both models pass the panel's three tasks on the Mac, with no engine failure and no retry.
- **Part 4, the stub's range and a gateway gone mid-answer** (08:06 to 08:14, screenshots 12 and 13). Stub started by the agent, `serverUrl` written in the test profile's settings; the panel read `models` and `health` from it at once.
  - The list starts on `cabinet-tested`; **Tested for coding** `coder-small`, `coder-mid`, `cabinet-tested`; **Other models** `other-model`; no `cabinet-hidden` (screenshot 12).
  - **First try failed by the protocol, not the panel:** `agent-loop` reads the same file at every step, so steps 3 to 5 were `repeated_call` and the panel's circle rule (P2r) ended the answer at 08:10:51, 22 s before the agent stopped the stub; nothing was in flight. The step "a new Read every 5 seconds until Stop" was wrong.
  - **Second try:** a script in the agent's scratch folder watched the log, stopped the stub 1.5 s after step 2 (step 3 waiting for its answer) and started it again 3 s later. Log: step 3 `code=unreachable` at 08:13:27, the same step sent again after the pause (`resend=1`, done 08:13:42), steps 4 and 5, then the circle rule. The panel shows "Worked 37 s · 5 steps", the note that the request was sent again, and the circle note, no failure sentence (screenshot 13). The owner did not need to click Stop.
  - Noted: the retry note says "The model engine failed once while writing this answer" although here the gateway itself went away; the words of P2r's note are not exact for a lost connection.
- **Part 5, the engine stopped then started again** (08:22 to 08:35, screenshots 14 to 17). After the reload on `runtime-down`: the engine sentence above the conversation, the list flat (screenshot 14). Stub put back in `range-server`, "hello" sent without a reload: the log shows `call=models` at 08:32:19.915 then the chat at 08:32:19.929; the sentence gone, the stub's answer shown (screenshot 15); the menu Modes opens with its Effort row and the list has its two groups again (screenshots 16, 17).
  - **Found: the mode chip lost its word after the reload** (icon only in screenshots 14 to 17, "Manual" before). The menu works, so the chip is not off. Cause, read in `media/panel.js`: `drawModeChip` rebuilds its content only when the mode or the level changes; a `state` message that comes before the `labels` message (possible after a reload) draws the name with an empty label, and the later `labels` message redraws nothing. Not new in P4a in its cause (the cache came with P2t), but seen first here.
- **Part 6, a server with no model** (09:06, screenshots 18 and 19). Stub in `no-models`, window reloaded: the list reads **No model** (screenshot 18), the log two `call=models` 200. The protocol expected the sentence at once; the panel says it at the next message (`session.ts`, and this lot's test "says the server offers no model" sends first): the protocol was wrong. "hello" sent: the sentence "The server offers no model. Ask the administrator to add one." above the conversation, nothing sent, the text kept in the input (screenshot 19).
- **Fix of the mode chip** (after Part 6): the chip's key includes its word (`modeChip.nameText`); a new test of `test/models.test.ts` sends the state then the labels and expects "Manual" (it fails without the fix, checked). Full suite 1 094 of 1 094, lint and format clean, the package rebuilt and installed again in the test profile. Stub back in `range-server`, the window reloaded: the chip reads **Manual** (screenshot 20).
- **Part 7, clean up** (09:20): the owner quit the test window; no test process, nothing on port 8099; the normal settings' hash `b73ff1fc...` as in Part 0; the server 0.1.17, 26 models, default `cabinet-small`, engine process 30637 (up 2 days 16 hours), as in Part 0; the three test folders deleted.
- **The final checks** (after the documents): one run of the full suite counted 1 095 tests with one failure (a file-level failure, as the isolated `store.test` one during the bench); the next five runs were 1 094 of 1 094. Not reproduced, not identified; named to the owner and left for P4b.
- **Result: passed**, with two changes made during the test (the range's labels without the size, the owner's choice; the chip's word after a reload) and two protocol mistakes (Part 4's loop, Part 6's moment of the sentence; lesson 66). D-064 (10) and its candidates, `SERVER.md` section 16 (task 6), the plan and the P4b prompt (baseline 1 094) are updated.
