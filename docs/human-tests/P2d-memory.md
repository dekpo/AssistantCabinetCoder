# Human test P2d: memory and long work, on the Mac (about 20 minutes)

This test proves what Lot P2d built (decision D-046) in the real VS Code, which the agent's bench cannot show (it has no editor and no panel): (a) the line above the input that names the project's instructions file, and an answer that only that file holds; (b) a long conversation summarised: the phase **Summarising the earlier messages**, the folded summary above its answer, and the summary still there after a reload; (c) the **Continue** button under an answer stopped at the 25-step limit.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`, lessons 1, 2, 6, 10, 16, 22, 34, 36 and 40 of `docs/LESSONS.md`, and the owner's rule: **no action of yours needs to be faster than about 20 seconds**; the agent checks the log, the saved conversations and the screenshots itself and asks you only for unhurried clicks, texts to paste (given ready to copy) and screenshots. **No screenshot file needs renaming**: send it as it is (the names below only say which step it shows). Every command is a Terminal (zsh) command on the Mac; **the agent runs every command that needs no click or `sudo`**. This test has no stop step.

## How this test is built

- **A separate VS Code profile**: `/Users/ydekpo/p2d-vscode-data` and `/Users/ydekpo/p2d-vscode-ext`, and a throw-away project `/Users/ydekpo/p2d-test-workspace`: the server project's `src`, `docs` and `tests` at its commit `f6cf1ed` (the bench's copy, read only from the server project with `git archive`), plus the bench's own `AGENTS.md` (`MEMORY_FILE_TEXT` of `test/bench/context-bench.ts`: four short rules, one of them a test command with flags nobody can guess). Package 0.9.0 is installed **in the test profile only**; your normal window is not touched (lesson 10). A hash of your settings file is taken before and after.
- **The Mac's server, no setting changed**: `/health` read before and after (lesson 40); `gpt-oss:20b` (window 32768, tools). It is loaded by the test (about 13 GB). Since 30 November 2026 the Mac keeps three models loaded (`OLLAMA_MAX_LOADED_MODELS=3`, server D-122, extension D-047): with this one code model, the desktop application's model and its embedding model stay loaded too. The test uses no other code model. Still, a test and a desktop answer at the same time share the same graphics card: **choose a moment when the desktop application is idle.**
- **Engine failures are expected now and then** (`provider_error`, `empty_answer`: `gpt-oss:20b` fails more often on long work, `docs/handoffs/SERVER.md` section 11). When one ends a message, the agent says so and gives the same text again; it is not the extension's fault and not yours.
- **Left out on purpose:** the summary's text quality and the answers' rightness over many runs (the bench), the stub, other models (the bench, Lot P4a), Windows.

## Part 0: prepare (agent, about 4 minutes)

**Terminal: Terminal (zsh)**, run by the agent.

**You start with:** every VS Code test window quit; your normal window open, with no blue **Update** button in its title bar (lesson 1).
**You leave with:** the package 0.9.0 built, the project copy with its `AGENTS.md`, the test profile pointed at the Mac's server by discovery, the package installed there, the test window open.

```bash
pgrep -f "p2d-vscode-data" | wc -l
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

Expected: ends with `assistant-cabinet-coder-0.9.0.vsix`.

```bash
rm -rf /Users/ydekpo/p2d-test-workspace /Users/ydekpo/p2d-vscode-data /Users/ydekpo/p2d-vscode-ext
```

```bash
mkdir -p /Users/ydekpo/p2d-test-workspace /Users/ydekpo/p2d-vscode-data/User /Users/ydekpo/p2d-vscode-ext && printf '{}\n' > /Users/ydekpo/p2d-vscode-data/User/settings.json
```

```bash
git -C /Users/ydekpo/Documents/CURSOR/AssistantCabinetServer archive f6cf1ed src docs tests | tar -x -C /Users/ydekpo/p2d-test-workspace && find /Users/ydekpo/p2d-test-workspace -type f | wc -l
```

Expected: `390`. The agent then writes the bench's `AGENTS.md` into the copy (with its file-writing tool, the text of `MEMORY_FILE_TEXT`) and checks it:

```bash
cat /Users/ydekpo/p2d-test-workspace/AGENTS.md
```

Expected: four rules, among them `python -m pytest tests -q -p no:randomly --maxfail=3`.

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p2d-vscode-data --extensions-dir /Users/ydekpo/p2d-vscode-ext --install-extension /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder/assistant-cabinet-coder-0.9.0.vsix
```

```bash
curl -s http://127.0.0.1:1975/health | grep -o '"version": *"[^"]*"\|"model_count": *[0-9]*'
```

Expected: `"version":"0.1.14"` and the model count, kept for the end (lesson 40). After your "go" (the desktop application idle, above):

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p2d-vscode-data --extensions-dir /Users/ydekpo/p2d-vscode-ext --new-window /Users/ydekpo/p2d-test-workspace
```

## Part 1: (a) the project's instructions (you, about 4 minutes)

**Terminal:** none for you.

**You start with:** the test window open.
**You leave with:** one answer, one screenshot.

1. **Make sure this is the test window (lesson 2):** its title contains `p2d-test-workspace` and the Extensions view lists only **Assistant Cabinet Coder** (version **0.9.0**). Click **Continue without Signing In** if asked, then **Yes, I trust the authors**. The status bar reads **Cabinet: connected**.
2. Open the tab **Assistant Cabinet Coder** in the right side bar and choose **gpt-oss:20b** in the model pill. Say "ready". The agent puts the question in your clipboard:

```bash
printf '%s' "What exact command runs this project's whole test suite? Give the command only." | pbcopy
```

Click in the input, press **Cmd+V** and send. Wait for the end (the arrow comes back). Expected: the answer `python -m pytest tests -q -p no:randomly --maxfail=3`, usually with no tool line, and above the input the line **Project instructions: AGENTS.md.** **Take the screenshot `p2d-a-memory.png`.**

**What the agent reads:** a chat line with `memory=` (a number of characters), no text and no file name in any line:

```bash
find /Users/ydekpo/p2d-vscode-data/logs -name "*Cabinet*.log" -exec grep -h "call=" {} \; | tail -20
```

**Answer:** "ready", then "done" and the screenshot.

## Part 2: (b) a long conversation summarised (you, about 8 minutes)

**Terminal:** none for you.

**You start with:** the conversation of Part 1 open.
**You leave with:** one conversation of five messages with a summary, two screenshots.

A summary is asked only when the earlier messages fill three quarters of what a request may hold (D-046 (2)). Where it comes depends on how much the model reads: in the dry run of these five messages (below) it came at messages 3 and 5 in one run and not at all in the other, where message 3 failed in the engine before reading the guide. The agent reads the log after each message, says where it came, and gives one more long reading if none has.

1. Click **+** (a new conversation). Say "ready 1". The agent puts the first message in your clipboard:

```bash
printf '%s' "Where is the setting IDE_OVERFLOW_CHARS_PER_TOKEN read, and what is its default value? Give the file and the line." | pbcopy
```

Click in the input, press **Cmd+V** and send. Wait for the end.

2. Say "ready 2". The agent puts the second message in your clipboard:

```bash
printf '%s' "How does the gateway refuse a chat request of the editor surface that certainly overflows the model's window? Name the file and the function, and explain the computation in a few sentences." | pbcopy
```

Click in the input, press **Cmd+V** and send. Wait for the end.

3. Say "ready 3". The agent puts the third message in your clipboard:

```bash
printf '%s' "Read the whole file docs/USER-GUIDE.md, part by part from its first line to its last, and list the titles of its chapters (the lines that start with a single #)." | pbcopy
```

Click in the input, press **Cmd+V** and send. Wait for the end (many **Read** lines).

4. Say "ready 4". The agent puts the fourth message in your clipboard:

```bash
printf '%s' "List the route paths mounted under /ide/v1 and, for each, the Python file that defines it." | pbcopy
```

Click in the input, press **Cmd+V** and send. Expected: the answer reads files as usual; at this message or another, an answer first says **Summarising the earlier messages** for a few seconds (you do not need to catch it: the agent reads the log).

5. Say "ready 5". The agent puts the follow-up in your clipboard:

```bash
printf '%s' "Going back to my first question in this conversation: in which file and at which line is IDE_OVERFLOW_CHARS_PER_TOKEN read, and what is its default value?" | pbcopy
```

Click in the input, press **Cmd+V** and send. Expected: where it is declared (`config.py`, about line 181) or where it is read (`api/ide.py`, about line 257), and the default `2.0`. (If the log shows no summary yet, the agent gives one more message.)

6. Above the answer whose request asked the summary (the agent names it) there is a folded line that starts **The first ... of this conversation**. Click it to open the summary. **Take the screenshot `p2d-b-summary.png`.**
7. Open the Command Palette (**Cmd+Shift+P**), type `Developer: Reload Window` and press **Enter**. Wait 20 seconds. The panel shows the same conversation again, with the folded summary in its place. **Take the screenshot `p2d-b-reload.png`.**

**What the agent reads:** one chat line with `summary=` (and no `step=`), the later lines with `summarised=`, the saved conversation's answer holding the summary (its file in the test profile's storage, read by the agent; its text is not pasted anywhere), no summary text in any log line.

**Answer:** "ready 1" to "ready 5", "done", and the two screenshots.

## Part 3: (c) Continue after the step limit or after an engine failure (you, about 5 minutes)

**Terminal:** none for you. The agent first installs the build with the resend of failed requests (D-050, added during this test) and asks for `Developer: Reload Window`.

**You start with:** the reloaded window.
**You leave with:** one answer continued, one screenshot.

Since D-050, the first answer ends in one of two ways, and both pass: at the 25-step limit (its note and a **Continue** button), or on an engine failure that three resends did not clear (the note **The model engine failed N times while writing this answer; each time the request was sent again.**, the red failure sentence and a **Continue** button). An answer with the note about resends but no failure also passes.

1. Click **+**. Say "ready". The agent puts the task in your clipboard:

```bash
printf '%s' "For every Python file directly in src/assistant_cabinet_server/core and directly in src/assistant_cabinet_server/analysis, give its number of lines. Read each file to know it. Give the complete list, one line per file with its name and its number of lines." | pbcopy
```

Click in the input, press **Cmd+V** and send. Wait for the end (about one minute; many **Read** lines). Expected when the model reads one file per step: the note **The model used the 25 steps allowed for one message and was stopped. Click Continue, or send another message, to let it go on.** and under it a **Continue** button. (If the model answered before 25 steps, the agent says so and the part ends there: the button is then shown by the unit tests only, recorded in the run record.)

2. Click **Continue**. Expected: a new message of yours reads **Continue the task from where you stopped, without repeating the calls already made.** and the model goes on. Wait for the end. After a few more steps the answer often ends with an engine failure (`empty_answer` or `provider_error`): this does not matter here, the part checks the button. **Take the screenshot `p2d-c-continue.png`.** (In a dry run of this task with `gpt-oss:20b` on 30 November, the 25-step limit was reached in 3 runs of 3; a more "certain" task reading 40 lines per call failed with `empty_answer` after a few steps and was not used.)

**What the agent reads:** the step lines of the first answer up to `step=25`, then a new series from `step=1`; no `code=context_too_large`.

**Answer:** "ready", "done", and the screenshot.

## Part 4: clean up (you, then the agent, about 2 minutes)

1. **Quit the test instance from its own Dock icon** (right-click, **Quit**; lesson 16). Say "quit".

```bash
pgrep -f "p2d-vscode-data" | wc -l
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
curl -s http://127.0.0.1:1975/health | grep -o '"version": *"[^"]*"\|"model_count": *[0-9]*'
```

Expected: the same as in Part 0 (lesson 40).

```bash
rm -rf /Users/ydekpo/p2d-test-workspace /Users/ydekpo/p2d-vscode-data /Users/ydekpo/p2d-vscode-ext
```

Nothing was changed on the server, so nothing is undone there.

## Walked by the agent before the run (30 November 2026)

- `npm test`: **583 tests, all passing** (549 at the start of the lot; 34 added in `test/memory-summary.test.ts` and `test/answer-check-p2d.test.ts`; one existing test changed with the owner's approval, the version in `test/manifest.test.ts`, D-046); `npm run lint` and `npx prettier --check .` clean; the untouchable paths unchanged (`git diff --stat develop` empty for them).
- The package `assistant-cabinet-coder-0.9.0.vsix` was built: 36 files, 136.07 KB, with `out/src/memory.js` and `out/src/summary.js`.
- Against a model scripted by the tests (no editor, no network but the local stub): the memory file sent after the system prompt, named in the panel before any message, its size alone logged; a summary asked at the third message of a conversation that read large files, sent in place of the first message, saved and shown folded; a failed and a stopped summary; Continue after 25 steps; ten calls in one step, eight run.
- The bench (`test/bench/context-bench.ts`, `gpt-oss:20b` and `qwen3.6:27b-coding`), before and after: `docs/handoffs/SERVER.md` section 11 and D-046.
- A dry run of Part 2's five messages on a copy with the same `AGENTS.md` (`gpt-oss:20b`, 18:42 to 18:44, two runs): a summary at messages 3 and 5 in the first run, none in the second (message 3 failed with `provider_error` before reading); the follow-up right in both once read by hand (the first named `api/ide.py` line 257, where the setting is read; the automatic check expects the declaration).
- **Not walked**, the owner's part: everything in the editor (the memory line, the phase and the folded summary, the reload, the Continue button).

## Run record (30 November and 1 December 2026, played by the owner on the Mac, walked step by step in the chat)

VS Code 1.148.0, package 0.9.0 in the test profile, Mac server 0.1.14, `gpt-oss:20b`.

- **Part 1 (a): passed.** The line **Project instructions: AGENTS.md** and the answer only that file holds. Found by the owner: the conversation was cut at the bottom under that line. Fixed during the test (the conversation stays scrolled to its end; `test/webview-scroll.test.ts`) and made a rule: D-048, lesson 42.
- **Part 2 (b): passed.** A summary was asked, shown folded above its answer and still there after **Developer: Reload Window**. Deviation: the second message first went into a new conversation (**+** clicked); the first conversation was reopened from the history and the part went on.
- **Part 3 (c): passed on the second build.** First runs: two long tasks ended on an engine failure before the step limit, with no **Continue** button; the owner refused to ship that. D-050 was built during the test (resend up to three times, said under the answer; **Continue** after a failure too), installed in the test profile, and the part passed: **Continue** clicked several times, the resend note shown, the work carried on.
- **Log of the test window** (codes and numbers only): the memory size alone on the chat lines (`memory=411`); four summary requests (`summary=4`, `6`, `8`, `10`); `step=25` reached three times; 16 lines with `resend=`; 14 lines naming `provider_error` and 7 `empty_answer`; no `context_too_large`.
- **Part 4 (1 December): passed.** No test process left; the settings hash and the normal profile's extension list as in Part 0; server 0.1.14, 23 chat models (24 in Part 0: the server project changed its models in between). The three test folders removed.
- **Open, not the extension's to solve at that date:** the engine failures of `gpt-oss:20b` (`docs/handoffs/SERVER.md` section 12). Answered by the server on 1 December (D-050).
- **Noted, left for later:** code blocks inside lists of a summary shown inline; the numbering of some lists starts again; a new profile shows `devstral-2` first (Lot P4a). Quality, not display: after old tool results are masked the model sometimes invents a value or reads a file again (a measure for a later lot).
- **After the test:** `npm test` 591 tests, **590 passing, 1 failing**: `contract guard` ("is byte-identical to the server's copy"), because the server merged a new `docs/IDE-CONTRACT.md` on 1 December at 16:32 (D-126 to D-129), after this lot's test; the next lot copies it over. `npm run lint` and `npx prettier --check .` clean; the untouchable paths unchanged.
