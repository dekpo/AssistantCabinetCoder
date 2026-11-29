# Human test P1: the panel finished, the editor-chat provider gone, on the Mac (about 25 minutes)

This test proves what Lot P1 built (decisions D-031, D-032 and D-034): (a) the provider is gone from VS Code's own chat and the panel still works; (b) a Markdown table is drawn and a code block is copied by its icon; (c) the **List** line of the project folder shows the folder's name; (d) `gpt-oss:20b` answers in the language of the message, one in English and one in French; (e) after a stop before the first word on a server that reports the stop flag, the note is the plain **Stopped.** and the next request starts at once, and the window-overflow sentence names the model's maximum.

Follows `docs/HUMAN-TESTS-PROTOCOL.md` and lessons 1, 2, 6, 10, 13, 14, 16, 22 and 26 of `docs/LESSONS.md`, and the owner's rule of 23 November 2026: **no action of yours needs to be faster than about 20 seconds**; the agent checks the quick things itself (the stub's console, the extension's log, the clipboard, the files) and asks you only for unhurried clicks, texts to paste (given ready to copy) and named screenshots. Every command is a Terminal (zsh) command on the Mac; **the agent runs every command that needs no click**.

## How this test is built

- **A separate VS Code profile**: its own data folder (`/Users/ydekpo/p1-vscode-data`), extensions folder (`/Users/ydekpo/p1-vscode-ext`) and a scratch project (`/Users/ydekpo/p1-test-workspace`, the tiny Python calculator of P0b, written by the agent). The package 0.5.0 is installed **in the test profile only**, by the agent; your normal VS Code window is not touched (lesson 10). A hash of your real settings file is taken before and after.
- **The Mac's server** answered on 23 November 2026 with version **0.1.13**: its model list has neither `stop_at_every_stage` nor `max_context_window`. So **(e) is shown against the stub's mode `newer-server`**, which sends both as server package 0.1.14 will; on the real server it is "expected, not yet seen" until 0.1.14 is installed (the agent reads `/health` again in Part 2 and says so if it changed).
- **The clipboard:** step (b) puts two short texts of the stub in your clipboard; whatever you had copied before is replaced.
- **Left out on purpose:** the agent's tools beyond one listing (P0b's run proved them: Read, Search, Edit with Accept, Reject and Undo, Stop in the loop, the outside path), keys, HTTPS, Windows, and the language of `qwen2.5-coder:14b` (it does not call tools, D-031 (3)).

## Part 0: prepare (agent, about 3 minutes)

**Terminal: Terminal (zsh)**, run by the agent.

**You start with:** every VS Code test window quit; your normal window open, with no blue **Update** button in its title bar (lesson 1; if you see one, say so first).
**You leave with:** the package 0.5.0 built, a fresh test profile pointed at the stub, the scratch project, the package installed in the test profile, the stub running in mode `newer-server`, the test window open.

The agent runs, in this order, and reads each output:

```bash
pgrep -f "p1-vscode-data" | wc -l
```

Expected: `0`.

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --version
```

Expected: `1.147.0` on the first line.

```bash
shasum -a 256 "/Users/ydekpo/Library/Application Support/Code/User/settings.json"
```

Expected: a hash (the "before"); on 23 November 2026 it began with `90df2fbc`.

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && npm run package
```

Expected: ends with `DONE  Packaged: ...assistant-cabinet-coder-0.5.0.vsix (31 files, ...)`.

```bash
unzip -l /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder/assistant-cabinet-coder-0.5.0.vsix | grep -c -E "provider|convert|tokens"
```

Expected: `0` (the provider's modules are not in the package).

```bash
rm -rf /Users/ydekpo/p1-test-workspace /Users/ydekpo/p1-vscode-data /Users/ydekpo/p1-vscode-ext
```

```bash
mkdir -p /Users/ydekpo/p1-test-workspace/calc /Users/ydekpo/p1-test-workspace/tests /Users/ydekpo/p1-vscode-data/User /Users/ydekpo/p1-vscode-ext
```

```bash
printf '{\n  "assistantCabinetCoder.serverUrl": "http://127.0.0.1:8099"\n}\n' > /Users/ydekpo/p1-vscode-data/User/settings.json
```

Then the agent writes the scratch project **with its file-writing tool** (lesson 18), the five files of P0b: `README.md` (one line, "A tiny calculator used to test a coding assistant."), `calc/__init__.py` (imports the three functions), `calc/operations.py` (`add`, `subtract` and `multiply`, each with a one-line docstring), `main.py` (prints `add(2, 3)` and `multiply(4, 5)`) and `tests/test_operations.py` (one test per function). It records the line of `multiply`:

```bash
grep -n "def multiply" /Users/ydekpo/p1-test-workspace/calc/operations.py
```

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p1-vscode-data --extensions-dir /Users/ydekpo/p1-vscode-ext --install-extension /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder/assistant-cabinet-coder-0.5.0.vsix
```

Expected: the folder `assistantcabinet.assistant-cabinet-coder-0.5.0` in `/Users/ydekpo/p1-vscode-ext`.

```bash
lsof -nP -iTCP:8099 -sTCP:LISTEN
```

Expected: no output. Then the stub, which stays running (its console is read by the agent):

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && npm run stub -- --mode newer-server --port 8099
```

Expected: `Stub gateway listening on http://127.0.0.1:8099 (mode: newer-server).` Then the test window:

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p1-vscode-data --extensions-dir /Users/ydekpo/p1-vscode-ext --new-window /Users/ydekpo/p1-test-workspace
```

## Part 1: the stub, (a) the editor's chat, (b) a table and a copy, (c) the List line, (e) Stopped. and the window's maximum (you, about 10 minutes)

**Terminal:** none for you.

**You start with:** Part 0 done, the test window open.
**You leave with:** five things seen on the stub, five screenshots.

1. **Make sure this is the test window (lesson 2):** its title contains `p1-test-workspace`, and the Extensions view lists only **Assistant Cabinet Coder** (version **0.5.0**). Click **Continue without Signing In** if asked. When VS Code asks whether you trust the authors of the folder, click **Yes, I trust the authors**. The status bar reads **Cabinet: connected**.
2. **(a) VS Code's own chat.** Open it with **View > Chat** (Ctrl+Cmd+I). If it shows a model name under its text field, click it. **Take the screenshot `p1-a-editor-chat.png`** of what the chat shows (the model list open, or a sign-in or setup message). Expected: no **Assistant Cabinet Coder** entry or tab, and none of the stub's models (`cabinet-chat`, `cabinet-code`, `cabinet-plain`). If VS Code opens a sign-in window, close it with its **X** (lesson 14). Then close the chat with its **X**.
3. Open the tab **Assistant Cabinet Coder** in the right side bar. In the model pill at the bottom choose **cabinet-chat**. Send:

```text
[stub:table] show
```

Expected (not yet seen in the editor): the sentence "Three functions:", a table of three columns (**Function**, **Line**, **What it does**) with a header row and three rows (`add`, `subtract`, `multiply`; the numbers on the right; the last row says "uses a | b as text"), then two code blocks; each code block has a bar on top with, at its right, an icon of two sheets (tooltip **Copy**); the first bar also says `python`. **Take the screenshot `p1-b-table.png`.**

4. **(b) The copy.** Click the copy icon of the **first** code block (the one marked `python`), then say "copied 1". The agent reads the clipboard:

```bash
pbpaste
```

Expected: exactly two lines, `def add(a, b):` and `    return a + b`. Then click the copy icon of the **second** code block and say "copied 2". The agent runs `pbpaste` again; expected: `copied from the stub`.

5. **(c) The List line.** Send:

```text
[stub:agent-steps:calc/operations.py] explain
```

Expected: the first tool line reads **List** `p1-test-workspace` (the folder's name, no longer a lone `.`) with the note `4 entries`; then **Read** and **Search**, then **Closing answer from the stub.** **Take the screenshot `p1-c-list.png`.**

6. **(e) A stop before the first word.** Click **+** (a new conversation). Send:

```text
[stub:slow] stop me 1
```

The answer says **Reading the request** for 30 seconds (the stub sends nothing before). **Take your time: click the square (Stop) whenever you like while it still says Reading the request.** Expected: under the answer only **Stopped.** (not the longer sentence about an older server). Then click **+** and send:

```text
[stub:text] hello after the stop
```

Expected: the answer **Hello from the stub, caf**... comes at once. **Take the screenshot `p1-e-stopped.png`** after clicking the clock icon and opening the conversation "[stub:slow] stop me 1" again (so the note is on screen).

7. **(e) The window's maximum.** Click **+**, send:

```text
[stub:refuse:context_too_large] too long
```

Expected: under the answer, the sentence that begins "The conversation is too long for this model: the server estimates about 50500 tokens for a window of 32768 tokens." and goes on "An administrator can raise this model's window, up to its maximum of 131072 tokens, with: cabinet models context cabinet-chat <tokens> (with sudo on macOS)." **Take the screenshot `p1-e-overflow.png`.**

**What the agent must read before calling this part done (lesson 22):** the five screenshots; in the stub's console one `table` start line, four `agent-steps` start lines (each `tools=4`), one `slow` start line (its end line, if one comes, says `complete=false`) and no other start line between it and the `text` start line, one `refuse code=context_too_large` start line; in the extension's log (every `*Cabinet*.log`) the `call=models` lines at start (one or two, never three: no provider asks any more), a `call=chat` line with `code=cancelled`, no `status=` and no `first_ms` for the stop (lesson 26), the next `call=chat` line with `status=200`, one `code=context_too_large status=413`, and no path, file name or text; the two `pbpaste` outputs above:

```bash
find /Users/ydekpo/p1-vscode-data/logs -name "*Cabinet*.log" -exec grep -h "call=" {} \;
```

**Answer:** "done" after each step, "copied 1" and "copied 2" in step 4, and the five screenshots (`p1-a-editor-chat.png`, `p1-b-table.png`, `p1-c-list.png`, `p1-e-stopped.png`, `p1-e-overflow.png`).

## Part 2: the Mac's own server, `gpt-oss:20b`, (d) the answer's language (you, about 8 minutes)

**Before you start, about the desktop application:** the server is shared with it. This part **loads `gpt-oss:20b`** (about 13 GB). The Mac keeps at most two models loaded, so this may push out the model the desktop application uses and make its next answer slow; an editor answer at the same time as a desktop one slows both. Nothing is changed on the server: no setting, no restart. **Choose the moment**, and say "go".

**Terminal: Terminal (zsh)**, run by the agent; then clicks.

**You start with:** Part 1 done.
**You leave with:** two tasks of `gpt-oss:20b`, one asked in English and one in French, each answered in the language it was asked in.

The agent stops the stub (Ctrl+C in its terminal), checks the server and the model (lesson 15), and empties the test profile's settings so that discovery finds the Mac's server:

```bash
curl -s http://127.0.0.1:1975/health | grep -o '"version": *"[^"]*"'
```

Expected: `"version":"0.1.13"` (if it is `0.1.14` or newer, the agent says so and adds a stop before the first word on the real server, step 3 below).

```bash
curl -s http://127.0.0.1:1975/ide/v1/models | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const b=JSON.parse(s);console.log(JSON.stringify(b.features));for(const m of b.data){if(m.id==="gpt-oss:20b")console.log(m.id,m.context_window,m.max_context_window,m.capabilities.tools)}})'
```

Expected on 0.1.13: the features without `stop_at_every_stage`, then `gpt-oss:20b 32768 undefined true`.

```bash
printf '{}\n' > /Users/ydekpo/p1-vscode-data/User/settings.json
```

The status bar reads **Cabinet: connected** within a few seconds; the model pill lists the server's models. For each task: click **+** first (a new conversation), choose **gpt-oss:20b**, send the text, and wait for the end (the arrow button comes back).

1. **In English.** Send:

```text
Explain what calc/operations.py does.
```

Expected: tool lines (**List** `p1-test-workspace`, **Read** `calc/operations.py`, maybe more), then an explanation of the three functions **in English** (if the model draws a table, it is drawn as a table). **Take the screenshot `p1-d-english.png`** of the end of the answer.

2. **In French.** Click **+**, choose **gpt-oss:20b** again if needed, and send the French text **the agent gives you in the chat at this step** (a French translation of P0b's task "Where is the function multiply defined? Give the file and the line."; it is not written in this file, whose language is English). Expected: a **Search** line (or **Read** lines), then the answer **in French**, naming `calc/operations.py` and the line the agent recorded in Part 0. **Take the screenshot `p1-d-french.png`.**
3. **Only if the server is 0.1.14 or newer:** a stop before the first word on the real server, with a text it has never read (lesson 26), given by the agent at that step; then a new conversation and a short message that must start at once. Otherwise this step is skipped and recorded as "not shown".

**What the agent must read for each task:** the log lines of the task (the `step=` lines, the sum of their `ms`, the `prompt_tokens` of `step=1`, the `tools=` names, every `call=tool` line's `outcome=`), and on the screenshot the language of the final answer:

```bash
find /Users/ydekpo/p1-vscode-data/logs -name "*Cabinet*.log" -exec grep -h "call=" {} \; | tail -30
```

**Answer:** "done" after each task, and the two screenshots.

## Part 3: clean up (you, then the agent, about 3 minutes)

**Terminal: Terminal (zsh)**, run by the agent after your click.

**You start with:** Part 2 done.
**You leave with:** the test instance quit, the test folders deleted (the test conversations with them), your normal profile and settings unchanged.

1. **Quit the test instance from its own Dock icon** (right-click its VS Code icon, **Quit**; lesson 16). Your normal VS Code stays open. Say "quit".

Then the agent runs, in this order:

```bash
pgrep -f "p1-vscode-data" | wc -l
```

Expected: `0`. Anything else: the agent stops and asks you to quit the test instance again; nothing below runs before `0` (lesson 6).

```bash
shasum -a 256 "/Users/ydekpo/Library/Application Support/Code/User/settings.json"
```

Expected: the same hash as in Part 0.

```bash
ls /Users/ydekpo/.vscode/extensions | grep -i cabinet
```

Expected: the same list as before the test (on 23 November 2026, `assistantcabinet.assistant-cabinet-coder-0.2.1`).

```bash
rm -rf /Users/ydekpo/p1-test-workspace /Users/ydekpo/p1-vscode-data /Users/ydekpo/p1-vscode-ext
```

Nothing was turned on on the server by this test, so nothing is undone there. The model stays loaded until the model engine unloads it by itself after a few idle minutes.

## Walked by the agent before the run (23 November 2026)

- `npm test`: **395 tests, all passing** (474 at the start of the lot; the provider's 126 tests went with it, 47 were added); `npm run lint` and `npx prettier --check .` clean; the untouchable paths unchanged (`git diff --stat develop` empty for them).
- The package `assistant-cabinet-coder-0.5.0.vsix` was built: 31 files, 89.32 KB, 22 compiled modules, no `provider`, `convert` or `tokens`, and no `languageModelChatProviders` in its `package.json`.
- Without the editor: tables (`test/render-table.test.ts`: alignments, inline marks, short and long rows, malformed tables, 32 columns at most, hostile input in linear time); their drawing and the copy icon in the fake document (`test/webview-finish.test.ts`: the message carries two indexes and no text, the steps' blocks counted first, the check mark for 1.5 s); the copy, the List line, the D-101 fields, the note after a stop and the overflow sentence in the session against the stub (`test/panel-finish.test.ts`).
- Read-only on the Mac's server: `/health` version 0.1.13; `gpt-oss:20b` window 32768, tools true; no `max_context_window` and no `stop_at_every_stage`.
- **Not walked**, the owner's part: everything in the editor (VS Code's own chat without the provider, the look of the table and the copy bar in the theme, the real clipboard through `vscode.env.clipboard`, the folder's name on the List line in the real window) and everything against the real server.
