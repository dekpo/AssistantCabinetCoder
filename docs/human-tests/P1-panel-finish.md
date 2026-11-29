# Human test P1: the panel finished, the editor-chat provider gone, on the Mac (about 30 minutes)

This test proves what Lot P1 built (decisions D-031, D-032 and D-034): (a) the provider is gone from VS Code's own chat and the panel still works; (b) a Markdown table is drawn and a code block is copied by its icon; (c) the **List** line of the project folder shows the folder's name; (d) `gpt-oss:20b` answers in the language of the message, one in English and one in French; (e) after a stop before the first word on a server that reports the stop flag, the note is the plain **Stopped.** and the next request starts at once, and the window-overflow sentence names the model's maximum.

Follows `docs/HUMAN-TESTS-PROTOCOL.md` and lessons 1, 2, 6, 10, 13, 14, 16, 22 and 26 of `docs/LESSONS.md`, and the owner's rule of 23 November 2026: **no action of yours needs to be faster than about 20 seconds**; the agent checks the quick things itself (the stub's console, the extension's log, the clipboard, the files) and asks you only for unhurried clicks, texts to paste (given ready to copy) and named screenshots. Every command is a Terminal (zsh) command on the Mac; **the agent runs every command that needs no click**.

## How this test is built

- **A separate VS Code profile**: its own data folder (`/Users/ydekpo/p1-vscode-data`), extensions folder (`/Users/ydekpo/p1-vscode-ext`) and a scratch project (`/Users/ydekpo/p1-test-workspace`, the tiny Python calculator of P0b, written by the agent). The package 0.5.0 is installed **in the test profile only**, by the agent; your normal VS Code window is not touched (lesson 10). A hash of your real settings file is taken before and after.
- **The Mac's server** answered on 29 November 2026 (read-only, before the run) with version **0.1.14**: `features.stop_at_every_stage` true, and `gpt-oss:20b` with a window of 32768, a maximum of 131072, tools true. So **(e) is shown twice**: against the stub's mode `newer-server` in Part 1, and on the real server in Part 2 (the overflow sentence with the maximum, refused by the server's guard before any model is loaded, and a stop before the first word with a text the server has never read). (Corrected before the run: the script was written on 23 November 2026 against 0.1.13.)
- **The clipboard:** step (b) puts two short texts of the stub in your clipboard, and Part 2 puts two long plain texts there for you to paste; whatever you had copied before is replaced.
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

Expected: `1.148.0` on the first line (read on 29 November 2026; the script first said 1.147.0).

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

Expected: under the answer, the sentence "The conversation is too long for this model: the server estimates about 50500 tokens for a window of 32768 tokens. Start a new chat or attach less. An administrator can raise this model's window, up to its maximum of 131072 tokens, with: cabinet models context cabinet-chat <tokens> (with sudo on macOS)." **Take the screenshot `p1-e-overflow.png`.**

**What the agent must read before calling this part done (lesson 22):** the five screenshots; in the stub's console one `table` start line, four `agent-steps` start lines (each `tools=4`), one `slow` start line (its end line, if one comes, says `complete=false`) and no other start line between it and the `text` start line, one `refuse code=context_too_large` start line; in the extension's log (every `*Cabinet*.log`) the `call=models` lines at start (one or two, never three: no provider asks any more), a `call=chat` line with `code=cancelled`, no `status=` and no `first_ms` for the stop (lesson 26), the next `call=chat` line with `status=200`, one `code=context_too_large status=413`, and no path, file name or text; the two `pbpaste` outputs above:

```bash
find /Users/ydekpo/p1-vscode-data/logs -name "*Cabinet*.log" -exec grep -h "call=" {} \;
```

**Answer:** "done" after each step, "copied 1" and "copied 2" in step 4, and the five screenshots (`p1-a-editor-chat.png`, `p1-b-table.png`, `p1-c-list.png`, `p1-e-stopped.png`, `p1-e-overflow.png`).

## Part 2: the Mac's own server, `gpt-oss:20b`, (d) the answer's language, (e) the overflow and a stop (you, about 12 minutes)

**Before you start, about the desktop application:** the server is shared with it. This part **loads `gpt-oss:20b`** (about 13 GB). The Mac keeps at most two models loaded, so this may push out the model the desktop application uses and make its next answer slow; an editor answer at the same time as a desktop one slows both. Nothing is changed on the server: no setting, no restart. **Choose the moment**, and say "go".

**Terminal: Terminal (zsh)**, run by the agent; then clicks.

**You start with:** Part 1 done.
**You leave with:** two tasks of `gpt-oss:20b`, one asked in English and one in French, each answered in the language it was asked in; the overflow sentence with the model's maximum and a stop before the first word, both on the real server.

The agent stops the stub, checks the server and the model (lesson 15), and empties the test profile's settings so that discovery finds the Mac's server:

```bash
curl -s http://127.0.0.1:1975/health | grep -o '"version": *"[^"]*"'
```

Expected: `"version":"0.1.14"` (corrected before the run; the script was written against 0.1.13).

```bash
curl -s http://127.0.0.1:1975/ide/v1/models | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const b=JSON.parse(s);console.log(JSON.stringify(b.features));for(const m of b.data){if(m.id==="gpt-oss:20b")console.log(m.id,m.context_window,m.max_context_window,m.capabilities.tools)}})'
```

Expected on 0.1.14: `{"agents":true,"document_analysis":false,"image_description":false,"stop_at_every_stage":true}`, then `gpt-oss:20b 32768 131072 true`.

```bash
printf '{}\n' > /Users/ydekpo/p1-vscode-data/User/settings.json
```

The agent writes the long plain texts of steps 3 and 4 (numbered sentences about a build, nothing personal; each try gets a text the server has never read, lesson 26) in a folder outside the project:

```bash
mkdir -p /Users/ydekpo/p1-long-texts
```

```bash
node -e 'const fs = require("node:fs"); const [tag, size, file] = process.argv.slice(1); let s = ""; for (let i = 1; s.length < Number(size); i++) { s += "Note " + tag + "-" + i + ": the build compiles module " + i + " of batch " + tag + " and the tests run in order.\n"; } fs.writeFileSync(file, s);' overflow 70000 /Users/ydekpo/p1-long-texts/overflow.txt
```

```bash
node -e 'const fs = require("node:fs"); const [tag, size, file] = process.argv.slice(1); let s = ""; for (let i = 1; s.length < Number(size); i++) { s += "Note " + tag + "-" + i + ": the build compiles module " + i + " of batch " + tag + " and the tests run in order.\n"; } fs.writeFileSync(file, s);' measure 60000 /Users/ydekpo/p1-long-texts/measure.txt
```

```bash
node -e 'const fs = require("node:fs"); const [tag, size, file] = process.argv.slice(1); let s = ""; for (let i = 1; s.length < Number(size); i++) { s += "Note " + tag + "-" + i + ": the build compiles module " + i + " of batch " + tag + " and the tests run in order.\n"; } fs.writeFileSync(file, s);' stop 60000 /Users/ydekpo/p1-long-texts/stop.txt
```

Expected: `wc -c /Users/ydekpo/p1-long-texts/*.txt` gives a little over 70000, 60000 and 60000.

The status bar reads **Cabinet: connected** within a few seconds; the model pill lists the server's models. For each task: click **+** first (a new conversation), choose **gpt-oss:20b**, send the text, and wait for the end (the arrow button comes back).

1. **In English.** Send:

```text
Explain what calc/operations.py does.
```

Expected: tool lines (**List** `p1-test-workspace`, **Read** `calc/operations.py`, maybe more), then an explanation of the three functions **in English** (if the model draws a table, it is drawn as a table). **Take the screenshot `p1-d-english.png`** of the end of the answer.

2. **In French.** Click **+**, choose **gpt-oss:20b** again if needed, and send the French text **the agent gives you in the chat at this step** (a French translation of P0b's task "Where is the function multiply defined? Give the file and the line."; it is not written in this file, whose language is English). Expected: a **Search** line (or **Read** lines), then the answer **in French**, naming `calc/operations.py` and the line the agent recorded in Part 0. **Take the screenshot `p1-d-french.png`.**
3. **(e) The overflow sentence on the real server** (the server's guard refuses before any model is loaded, so this costs nothing to the desktop application). The agent puts the 70 000-character text in your clipboard:

```bash
pbcopy < /Users/ydekpo/p1-long-texts/overflow.txt
```

Click **+**, choose **gpt-oss:20b**, click in the input, paste with Cmd+V and send. Expected at once: under the answer, the sentence "The conversation is too long for this model: the server estimates about <a number above 32768> tokens for a window of 32768 tokens. Start a new chat or attach less. An administrator can raise this model's window, up to its maximum of 131072 tokens, with: cabinet models context gpt-oss:20b <tokens> (with sudo on macOS)." **Take the screenshot `p1-e-real-overflow.png`.**

4. **(e) A stop before the first word on the real server.** First the agent measures, with a text of its own that the panel never sends, how long `gpt-oss:20b` reads 60 000 characters before its first word (the server sends its first byte with the first word):

```bash
node -e 'const fs = require("node:fs"); const text = fs.readFileSync("/Users/ydekpo/p1-long-texts/measure.txt", "utf8"); fs.writeFileSync("/Users/ydekpo/p1-long-texts/measure.json", JSON.stringify({ model: "gpt-oss:20b", messages: [{ role: "user", content: text }], stream: true, max_tokens: 1 }));'
```

```bash
curl -s -o /dev/null -w "status=%{http_code} first_byte_s=%{time_starttransfer} total_s=%{time_total}\n" -H "Content-Type: application/json" --data-binary @/Users/ydekpo/p1-long-texts/measure.json http://127.0.0.1:1975/ide/v1/chat/completions
```

Expected: `status=200` and a `first_byte_s`. **If it is under 25 seconds**, a click while **Reading the request** would need to be fast: the agent stops here and asks you to choose (a model with a larger window and a longer text, which loads a much bigger model on the shared server; or the agent's own check of the server's stop with `curl`, the panel's note staying proved by the stub in Part 1). If it is 25 seconds or more, the agent puts the other 60 000-character text in your clipboard:

```bash
pbcopy < /Users/ydekpo/p1-long-texts/stop.txt
```

Click **+**, choose **gpt-oss:20b**, paste with Cmd+V and send. The answer says **Reading the request**. **Take your time: click the square (Stop) whenever you like while it still says Reading the request.** Expected: under the answer only **Stopped.** Then click **+**, and send:

```text
Say hello in one short sentence.
```

Expected: the answer starts within a few seconds (no long wait behind the stopped reading). **Take the screenshot `p1-e-real-stopped.png`** after clicking the clock icon and opening the stopped conversation again (so the note is on screen).

**What the agent must read for each step:** the log lines of the step (the `step=` lines, the sum of their `ms`, the `prompt_tokens` of `step=1`, the `tools=` names, every `call=tool` line's `outcome=`), and on the screenshot the language of the final answer; for step 3 one line `status=413 code=context_too_large`; for step 4 the stopped line with `code=cancelled`, no `status=` and no `first_ms` (lesson 26), then the `hello` line with `status=200` and its `first_ms`:

```bash
find /Users/ydekpo/p1-vscode-data/logs -name "*Cabinet*.log" -exec grep -h "call=" {} \; | tail -30
```

**Answer:** "done" after each step, and the four screenshots (`p1-d-english.png`, `p1-d-french.png`, `p1-e-real-overflow.png`, `p1-e-real-stopped.png`).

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
rm -rf /Users/ydekpo/p1-test-workspace /Users/ydekpo/p1-vscode-data /Users/ydekpo/p1-vscode-ext /Users/ydekpo/p1-long-texts
```

Nothing was turned on on the server by this test, so nothing is undone there. The model stays loaded until the model engine unloads it by itself after a few idle minutes.

## Walked by the agent before the run (23 November 2026)

- `npm test`: **395 tests, all passing** (474 at the start of the lot; the provider's 126 tests went with it, 47 were added); `npm run lint` and `npx prettier --check .` clean; the untouchable paths unchanged (`git diff --stat develop` empty for them).
- The package `assistant-cabinet-coder-0.5.0.vsix` was built: 31 files, 89.32 KB, 22 compiled modules, no `provider`, `convert` or `tokens`, and no `languageModelChatProviders` in its `package.json`.
- Without the editor: tables (`test/render-table.test.ts`: alignments, inline marks, short and long rows, malformed tables, 32 columns at most, hostile input in linear time); their drawing and the copy icon in the fake document (`test/webview-finish.test.ts`: the message carries two indexes and no text, the steps' blocks counted first, the check mark for 1.5 s); the copy, the List line, the D-101 fields, the note after a stop and the overflow sentence in the session against the stub (`test/panel-finish.test.ts`).
- Read-only on the Mac's server: `/health` version 0.1.13; `gpt-oss:20b` window 32768, tools true; no `max_context_window` and no `stop_at_every_stage`.
- **Not walked**, the owner's part: everything in the editor (VS Code's own chat without the provider, the look of the table and the copy bar in the theme, the real clipboard through `vscode.env.clipboard`, the folder's name on the List line in the real window) and everything against the real server.

## Run record

- **Date and versions:** 29 November 2026, VS Code 1.148.0 on the Mac, package `assistant-cabinet-coder-0.5.0.vsix` (31 files, 89.34 KB) in the throw-away profile only, the stub in mode `newer-server`, then the Mac's server 0.1.14 (`features.stop_at_every_stage` true; `gpt-oss:20b` window 32768, maximum 131072, tools true). Baseline before the run: `npm test` 395 tests, 395 passing; `npm run lint` and `npx prettier --check .` clean.
- **Corrected before the run** (the script was written on 23 November 2026 against 0.1.13 and VS Code 1.147.0): the expected VS Code version (1.148.0); "How this test is built" (the server is 0.1.14, so (e) is shown on the real server too); the exact overflow sentence of Part 1 step 7 (it holds "Start a new chat or attach less."); Part 2's expected `/health` version and model line; Part 2 gained step 3 (the overflow sentence on the real server, refused by the guard before any model is loaded) and step 4 (a stop before the first word, preceded by the agent's measure of the reading time); the cleanup removes `/Users/ydekpo/p1-long-texts`.
- **Matched:**
  - Part 0: no test process, VS Code 1.148.0, the settings hash `90df2fbc...` taken, no `provider`, `convert` or `tokens` in the package, the extension installed in `/Users/ydekpo/p1-vscode-ext` only, `multiply` on line 11, the stub listening, the test window open.
  - (a) `p1-a-editor-chat.png`: VS Code's own chat, signed out, shows **Build with Agent** and a model list with one tab, **GitHub Copilot** ("Sign in to see available models"); no **Assistant Cabinet Coder** tab and none of the stub's models. The status bar read **Cabinet: connected**. The log had one `call=models` line at start (no provider asks any more).
  - (b) `p1-b-table.png`: "Three functions:", the table with its header and three rows (the **Line** column on the right, inline code in the first column, bold in the first row, "uses a | b as text" whole), then two code blocks, each with its bar and copy icon, the first marked `python`. The clipboard after the first copy held exactly `def add(a, b):` and `    return a + b` (no trailing line break), after the second `copied from the stub`. No log line for a copy.
  - (c) `p1-c-list.png`: **List** `p1-test-workspace` with `4 entries`, then **Read** `calc/operations.py` (lines 1-13 of 13), **Search** `a` (20 matches), **Closing answer from the stub.** Four `agent-steps` start lines, each `tools=4`; three `call=tool ... outcome=done`.
  - (e) on the stub, `p1-e-stopped.png`: the owner stopped the `slow` answer after 8.9 s, unhurried; under it only **Stopped.**; the stub's end line `complete=false`, the log line `call=chat ms=8874 ... code=cancelled step=1` with no `status=` and no `first_ms`; the next `text` request in a new conversation `status=200 ms=5 first_ms=5`, and no other start line between them. `p1-e-overflow.png`: the full sentence with 50500, 32768 and "up to its maximum of 131072 tokens, with: cabinet models context cabinet-chat <tokens>"; `status=413 code=context_too_large`.
  - (d) `gpt-oss:20b` on the real server, `p1-d-english.png`: "Explain what calc/operations.py does." gave **List** `p1-test-workspace`, **Read** `calc/operations.py` and an English explanation of the three functions as a numbered list; 3 steps, 2.5 s of model time (688 + 472 + 1337 ms), `prompt_tokens` 590 at step 1 and 770 at step 3, `tools=list_files` then `read_file`, both `outcome=done`. `p1-d-french.png`: the French question gave **Search** `multiply` (8 matches), **Read** `calc/operations.py` and the answer in French naming `calc/operations.py` and line 11; 3 steps, 1.9 s (695 + 495 + 740 ms), `prompt_tokens` 599 then 894, `tools=search_text` then `read_file`, both `outcome=done`. Every first event of a later step came after 94 to 127 ms (the prompt start reused).
  - (e) on the real server, `p1-e-real-overflow.png`: a pasted text of 70 084 characters to `gpt-oss:20b` gave at once "The conversation is too long for this model: the server estimates about 36330 tokens for a window of 32768 tokens. Start a new chat or attach less. An administrator can raise this model's window, up to its maximum of 131072 tokens, with: cabinet models context gpt-oss:20b <tokens> (with sudo on macOS)."; the log line `status=413 ms=5 ... code=context_too_large step=1`, no model loaded.
  - The log never held a path, a file name or a message text (a search for the project's names and the long texts found nothing).
  - Part 3: no test process left after the owner's **Quit**, the settings hash unchanged (`90df2fbc...`), the normal profile still holds only `assistantcabinet.assistant-cabinet-coder-0.2.1`, the four test folders deleted. Nothing was turned on on the server, so nothing was undone there.
- **Deviated:**
  - Part 2 step 4 (a stop before the first word on the real server in the panel). The agent's measure, made before the step as the corrected script says, found that `gpt-oss:20b` reads a never-read text of 60 048 characters in **6.9 s** (cold) and another in **4.8 s** (model loaded): no click while **Reading the request** could be unhurried (lesson 32). On the owner's choice the panel step was not played and the agent checked the server's stop itself with `curl`, each time with a text the server had never read: the long request closed by the client after 1.5 s (no byte received), then at once a short request in a new conversation, whose first byte came after **1.34 s**, twice (texts `stop` and `stoptwo`); the same short request alone took **0.13 s**. Reading: server 0.1.14 frees the slot after a stop before the first word (without D-100 the short request would have waited the rest of the reading, about 3.3 s more), but about 1.2 s pass before the next request starts. Recorded for the server project in `docs/handoffs/SERVER.md`; not a defect of the extension.
  - Part 2's order: the agent ran the reading measure of Part 2 step 4 at the start of Part 2 (after the owner's "go"), before the two tasks, so the model was already loaded for them.
  - The agent's first try to write the long texts in one zsh loop failed (zsh does not split words) and wrote nothing; the three commands of the script were then run as written (lesson 32).
- **Not shown:**
  - The panel's **Stopped.** after a stop before the first word on the real server (the panel's part stays proved by the stub, Part 1; the server's flag is `true` on 0.1.14 and is read by `client.parseModels`, covered by `test/panel-finish.test.ts`).
  - Seen on 0.1.14 but outside the panel: `GET /health` gives `max_output_tokens` 8192 for `gpt-oss:20b` while `GET /ide/v1/models` gives `max_output_tokens` 16384 for the same alias (recorded for the server project).
