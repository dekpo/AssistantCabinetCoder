# Human test P2r: the reasoning given back and work that goes on by itself, on the Mac (about 25 minutes)

This test proves what Lot P2r built (decision D-053) in the real VS Code, which the agent's bench cannot show (it has no editor and no panel): (a) a long task of more than 25 steps that finishes **by itself**, with the model's reasoning given back at every step and no **Continue** button; (b) with the stub, an engine failure handled by its kind: the pauses, the new tries, the note that says so, and **Continue** only at the end; and an agent loop that goes round in circles and ends by itself with its note; (c) the reasoning kept in the saved conversation after a reload.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`, lessons 1, 2, 6, 10, 16, 22, 34, 36, 40, 43 and 44 of `docs/LESSONS.md`, and the owner's rule: **no action of yours needs to be faster than about 20 seconds**; the agent checks the log, the saved conversations and the screenshots itself and asks you only for unhurried clicks, texts to paste (given ready to copy) and screenshots. **No screenshot file needs renaming**: send it as it is (the names below only say which step it shows). Every command is a Terminal (zsh) command on the Mac; **the agent runs every command that needs no click or `sudo`**. This test has no stop step.

## How this test is built

- **A separate VS Code profile**: `/Users/ydekpo/p2r-vscode-data` and `/Users/ydekpo/p2r-vscode-ext`, and a throw-away project `/Users/ydekpo/p2r-test-workspace`: the server project's `src`, `docs` and `tests` at its commit `f6cf1ed` (the bench's copy, read only from the server project with `git archive`). Package 0.10.0 is installed **in the test profile only**; your normal window is not touched (lesson 10). A hash of your settings file is taken before and after.
- **The Mac's server, no setting changed**: package 0.1.15 (`features.reasoning_round_trip` true); `/health` and the engine process read before and after (lessons 40, 43). The model is the catalogue's **`coder-medium`** (`gpt-oss:20b`, window 32768, tools; the owner's rule of D-053 (10)). It is loaded by the test (about 13 GB); with this one code model the desktop application's model and its embedding model stay loaded too (`OLLAMA_MAX_LOADED_MODELS=3`). A test and a desktop answer at the same time share the same graphics card: **choose a moment when the desktop application is idle.**
- **Part 2 uses the stub** (`npm run stub -- --mode reasoning-server`, on `127.0.0.1:8099`, started by the agent): a real engine cannot be made to fail on purpose. The test profile's own settings then point at the stub; your normal settings are not touched.
- **Left out on purpose:** the rightness of the answers over many runs and the numbers with and without the reasoning (the bench: below and `docs/handoffs/SERVER.md` section 13), the display of the reasoning (Lot P2s), other models, Windows.

## Part 0: prepare (agent, about 4 minutes)

**Terminal: Terminal (zsh)**, run by the agent.

**You start with:** every VS Code test window quit; your normal window open, with no blue **Update** button in its title bar (lesson 1).
**You leave with:** the package 0.10.0 built, the project copy, the test profile pointed at the Mac's server by discovery, the package installed there, the test window open.

```bash
pgrep -f "p2r-vscode-data" | wc -l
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

Expected: ends with `assistant-cabinet-coder-0.10.0.vsix`.

```bash
rm -rf /Users/ydekpo/p2r-test-workspace /Users/ydekpo/p2r-vscode-data /Users/ydekpo/p2r-vscode-ext
```

```bash
mkdir -p /Users/ydekpo/p2r-test-workspace /Users/ydekpo/p2r-vscode-data/User /Users/ydekpo/p2r-vscode-ext && printf '{}\n' > /Users/ydekpo/p2r-vscode-data/User/settings.json
```

```bash
git -C /Users/ydekpo/Documents/CURSOR/AssistantCabinetServer archive f6cf1ed src docs tests | tar -x -C /Users/ydekpo/p2r-test-workspace && find /Users/ydekpo/p2r-test-workspace -type f | wc -l
```

Expected: `390`.

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p2r-vscode-data --extensions-dir /Users/ydekpo/p2r-vscode-ext --install-extension /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder/assistant-cabinet-coder-0.10.0.vsix
```

```bash
curl -s http://127.0.0.1:1975/health | grep -o '"version":"[^"]*"\|"model_count":[0-9]*'; ps -o pid=,etime= -p "$(pgrep -f 'ollama serve' | head -1)"
```

Expected: `"version":"0.1.15"`, the model count and the engine process, kept for the end (lessons 40, 43). After your "go" (the desktop application idle, above):

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p2r-vscode-data --extensions-dir /Users/ydekpo/p2r-vscode-ext --new-window /Users/ydekpo/p2r-test-workspace
```

## Part 1: (a) a long task that finishes by itself (you, about 6 minutes)

**Terminal:** none for you.

**You start with:** the test window open.
**You leave with:** one long answer, one screenshot.

1. **Make sure this is the test window (lesson 2):** its title contains `p2r-test-workspace` and the Extensions view lists only **Assistant Cabinet Coder** (version **0.10.0**). Click **Continue without Signing In** if asked, then **Yes, I trust the authors**. The status bar reads **Cabinet: connected**.
2. Open the tab **Assistant Cabinet Coder** in the right side bar and choose **coder-medium** in the model pill. Say "ready". The agent puts the task in your clipboard:

```bash
printf '%s' "For every Python file directly in src/assistant_cabinet_server/core and directly in src/assistant_cabinet_server/analysis, give its number of lines. Read each file to know it. Give the complete list, one line per file with its name and its number of lines." | pbcopy
```

Click in the input, press **Cmd+V** and send. **Do something else**: the agent works by itself (about one to two minutes, many **Read** lines). Come back when the arrow is back in place of the stop button. Expected: a list of files with their line counts, **no Continue button** and no note about a step limit (in the bench this task took 30 to 40 steps, more than the old limit of 25). **Take the screenshot `p2r-a-long-task.png`** of the end of the answer.

**What the agent reads:** the chat lines of that message: `step=` past 25 without a new `step=1`, `reasoning=` on the lines (a length), `reasoning_sent=` from the second step, no text in any line, no user message added (the saved conversation has two turns):

```bash
find /Users/ydekpo/p2r-vscode-data/logs -name "*Cabinet*.log" -exec grep -h "call=chat" {} \; | tail -50
```

**Answer:** "ready", then "done" and the screenshot.

## Part 2: (b) an engine failure and a loop in circles, with the stub (you, about 6 minutes)

**Terminal:** none for you; the agent starts the stub and points the test profile at it.

**You start with:** the test window open on the conversation of Part 1.
**You leave with:** two more conversations, two screenshots.

The agent starts the stub in the background and writes into the test profile's settings (`/Users/ydekpo/p2r-vscode-data/User/settings.json`, with its file-writing tool) the line `"assistantCabinetCoder.serverUrl": "http://127.0.0.1:8099"`:

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && npm run stub -- --mode reasoning-server
```

1. In the test window press **Cmd+Shift+P**, type `Developer: Reload Window` and press **Enter**. Open the tab **Assistant Cabinet Coder**, click **+**, choose **cabinet-chat** in the model pill. Say "ready 1". The agent puts the message in your clipboard:

```bash
printf '%s' "[stub:fail:runner_stopped] go" | pbcopy
```

Click in the input, press **Cmd+V** and send. **Wait about one minute and a half** without clicking: the stub fails every request as an engine whose runner stopped, so the panel waits 10 seconds before each of its three resends (the answer counts down **Waiting for the model engine before trying again**), then 10 and 30 seconds before its two new tries. Expected at the end: the note **The model engine failed 3 times while writing this answer; each time the request was sent again. The engine kept failing, so the panel waited and tried a step again 2 times.**, the red sentence **The model engine stopped while answering, again after the panel waited and sent the request again. Ask the administrator to check the server.**, and only then a **Continue** button. **Take the screenshot `p2r-b-failure.png`.**

2. Click **+** and keep **cabinet-chat**. Say "ready 2". The agent puts the message in your clipboard:

```bash
printf '%s' "[stub:agent-loop:src/assistant_cabinet_server/core/config.py] loop" | pbcopy
```

Click in the input, press **Cmd+V** and send. Wait about 30 seconds (one step every 5 seconds). Expected: five **Read** lines, the last three marked **same call repeated, not run again**, then the note **The model went round in circles: its last steps only repeated calls it had already made, so the task was ended. Send another message to guide it.**, and no **Continue** button. **Take the screenshot `p2r-b-circles.png`.**

**What the agent reads:** in the stub's console, six requests of the scenario `fail` then five of `agent-loop`; in the log, `failure=runner_stopped` on the failed lines, `resend=1` to `3`, then `retry=1` and `retry=2`; no text in any line. The agent then stops the stub and removes the line from the test profile's settings.

**Answer:** "ready 1", "done 1" and the screenshot, "ready 2", "done 2" and the screenshot.

## Part 3: (c) the reasoning kept after a reload (you, about 2 minutes)

**Terminal:** none for you.

1. In the test window press **Cmd+Shift+P**, type `Developer: Reload Window` and press **Enter**. Open the tab **Assistant Cabinet Coder**, click the history icon and open the conversation of Part 1. Expected: the same answer, its **Read** lines and its list. Say "done".

**What the agent reads:** the saved file of the Part 1 conversation (`"format":2`, each step with its `reasoning`, the answer's own `reasoning`), its size only reported; the file is never copied elsewhere:

```bash
find /Users/ydekpo/p2r-vscode-data/User/workspaceStorage -path "*conversations*" -name "*.json" ! -name index.json | while read -r f; do node -e 'const c=JSON.parse(require("node:fs").readFileSync(process.argv[1],"utf8"));const a=c.turns[1]||{};console.log(c.format,c.turns.length,(a.steps||[]).length,(a.steps||[]).filter(s=>typeof s.reasoning==="string").length,typeof a.reasoning,a.state,a.failure||"-",a.resends||"-",a.retries||"-",a.circles||"-")' "$f"; done
```

Expected for the Part 1 conversation: `2 2 <steps> <steps> string` (every step keeps its reasoning).

## Part 4: clean up (you, then the agent, about 2 minutes)

1. **Quit the test instance from its own Dock icon** (right-click, **Quit**; lesson 16). Say "quit".

```bash
pgrep -f "p2r-vscode-data" | wc -l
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
rm -rf /Users/ydekpo/p2r-test-workspace /Users/ydekpo/p2r-vscode-data /Users/ydekpo/p2r-vscode-ext
```

Nothing was changed on the server, so nothing is undone there.

## Walked by the agent before the run (1 December 2026)

- `npm test`: **624 tests, all passing** (591 at the start of the lot, the contract guard red until the new contract was copied; 33 added in `test/reasoning.test.ts`; six existing tests changed with the owner's approval, D-053); `npm run lint` and `npx prettier --check .` clean; the untouchable paths unchanged.
- The bench on the Mac's 0.1.15 (D-053 (11), `docs/handoffs/SERVER.md` section 13): `coder-medium`, tasks 12 to 14, two runs with the reasoning given back and two without, alternated: the engine failed 1 of 153 requests with it and 25 of 194 without; 16 of 16 messages ended without the user with it, 14 of 16 without; task 13 took 38 and 31 steps and finished by itself. No summary of an answer's own steps was needed (its place stays to be measured). `coder-large`, task 13: no failure either way. The engine process and the model count were the same before and after every sitting.
- Against the stub and a scripted model (no editor): the reasoning read from the stream, kept, given back on the open answer only and only with the flag, saved and read back; the kinds of failure (no resend, at once, after a pause, Stop during a pause, two new tries then Continue); the engine's window-only refusal (one summary, the request once more); the summary of the answer's own first steps; circles; the webview's phases `thinking` and `pause` and the note `circles` (`test/reasoning.test.ts`).
- The bench on the Mac's 0.1.15 with `coder-medium`, with and without the reasoning given back: below.
- **Not walked**, the owner's part: everything in the editor.

## Run record (1 December 2026, evening, played by the owner on the Mac, walked step by step in the chat)

VS Code 1.148.0, package 0.10.0 (36 files, 145.17 KB) in the test profile only, Mac server 0.1.15 (32 models, engine process 52006 the same in Part 0 and Part 4), `coder-medium`.

- **Part 0 (agent): passed.** No test instance running; settings hash `b73ff1fc…ec11ab`; normal profile's extension `assistant-cabinet-coder-0.2.1`; the project copy 390 files; the package installed in the test profile only; the window opened on the owner's "go" (the desktop application idle).
- **Part 1 (a): passed, beyond the bench.** The test window checked on the owner's first screenshot (title, version 0.10.0, **Cabinet: connected**, `coder-medium`). The long task ran **60 steps by itself** (`step=1` to `step=60` in one series, so no "Continue." message), with **no engine failure**, the reasoning given back at every step (`reasoning_sent=` growing from 237 to 3 255 characters), old results masked from step 13 (`masked=` up to 44), the largest prompt 15 789 tokens of 32 768; no summary of the answer's own steps was needed. The answer listed **all 32 files with their exact line counts** (checked against the copy with `awk`), with no Continue button and no note. Screenshot `p2r-a-long-task` (the owner's second image). One call was refused as repeated (`analysis/refusal.py`), and the model went on.
- **Part 2 (b): passed.** After `Developer: Reload Window` the panel said **The model of this conversation is no longer offered by the server. Choose another one.**: expected (the Part 1 conversation used `coder-medium`, which the stub does not list), recorded for the owner, no fix. The failure: the stub's console shows six requests 10, 10, 10, 10 then 30 seconds apart; the log `failure=runner_stopped` on each, `resend=1` to `3`, then `retry=1` and `retry=2`; the screenshot shows the two notes, the red sentence and **Continue** last (`p2r-b-failure`, the fourth image). The circles: five **Read** lines, the last three refused, the note, no Continue (`p2r-b-circles`, the fifth image). The stub was stopped and the test profile's settings set back to `{}`.
- **Part 3 (c): passed.** After a reload the Part 1 conversation opened from the history as it was. Its file: format 2, two turns, 59 steps **each with its reasoning**, the final text's reasoning kept; the failure's conversation keeps `runner_stopped`, 3 resends and 2 new tries; the circles' conversation `circles`. Deviation: the script's command used `find -exec` with `{}` inside the `node` script, which `find` replaced, so it failed and read nothing; it was run again with a `while read` loop (corrected above).
- **Part 4: passed.** No test process left; the settings hash and the normal profile's extension as in Part 0; server 0.1.15, 32 models, the same engine process. The three test folders removed. Nothing was changed on the server, so nothing was undone there.
- **After the test:** `npm test` **624 tests, all passing**; `npm run lint` and `npx prettier --check .` clean; the untouchable paths unchanged; the contract identical to the server's.
