# Human test P4c: the editor's problems, Fix with Cabinet Coder, on the Mac (about 30 minutes)

This test proves what Lot P4c built (decision D-067) in the real VS Code. The tests can only imitate the editor, the server and the models.

- **Against the stub:**
  - (a) an edit applied in **Edit automatically** leaves a type error; the edit's result holds the error the real editor reported; the scripted model fixes it, then lists the problems.
- **On the Mac's own server:**
  - (b) the lot's task on `coder-medium`, then on `coder-large`: a parameter added to a function called in three files, the errors seen and fixed;
  - (c) the question "which problems does the editor report in this project?".
- **In the editor:**
  - (d) **Fix with Cabinet Coder** in the light bulb of an error: the composer holds `Fix this problem in @path#line` and the problem; nothing is sent;
  - (e) the setting `showFixActions` off: the entry is gone.
- **Measured by the agent from the log** (lesson 38): how long an applied edit waits for the editor's report (the `ms=` of its tool line: about 3 000 ms means the editor said nothing; less means it reported).

Follows `docs/HUMAN-TESTS-PROTOCOL.md`, lessons 1, 2, 6, 10, 15, 16, 18, 22, 26, 36, 40, 43, 44, 47, 56, 64, 66 and 70 of `docs/LESSONS.md`, and the owner's rule: **no action of yours needs to be faster than about 20 seconds**. The agent checks the log, the stub's console, the project's files and the server itself, and asks you only for unhurried clicks, texts to paste (given ready to copy) and screenshots. **No screenshot file needs renaming**: send it as it is; the agent writes in the run record which step it shows.

## How this test is built

- **A separate VS Code profile.**
  - Folders: `/Users/ydekpo/p4c-vscode-data` and `/Users/ydekpo/p4c-vscode-ext`.
  - A **throw-away TypeScript project**, `/Users/ydekpo/p4c-test-workspace`: the bench's task 24 project (`tsconfig.json`, `src/price.ts`, `src/cart.ts`, `src/report.ts`). VS Code checks TypeScript with its own built-in service: nothing to install.
  - Package 0.20.0 is installed **in the test profile only**; your normal VS Code is not touched (lesson 10).
- **Part 1 uses the stub**, on `127.0.0.1:8099`, started and stopped by the agent; the test profile's own settings point at it (`assistantCabinetCoder.serverUrl`). **Parts 2 and 3 use the Mac's own server**, found by discovery once the agent has removed that line.
- **What the agent reads after each part:**
  - the test profile's log: per tool call `tool=`, `outcome=`, `ms=`, `problems=`, `errors=`; `call=fix_with` with its counts; never a text, a path or a message;
  - the stub's console;
  - the project's files, and the TypeScript checker's verdict on them (`npx tsc`, from this repository);
  - the server's state before and after (lessons 40, 43).
- **Left out on purpose** (tested by the agent's tests only): the project-wide reporting of the TypeScript service (an editor setting of yours, not the extension's); a role without the `read` word; Plan mode (the tool is read only there, `test/problems.test.ts`); the desktop bridge (the drift test and the page markers are the agent's to check).

## Part 0: prepare (agent, about 4 minutes)

**Terminal: Terminal (zsh)**, run by the agent.

**You start with:** every VS Code test window quit; your normal window open, with no blue **Update** button in its title bar (lesson 1).
**You leave with:** the package 0.20.0 built and installed in the test profile, the throw-away project, the server's state written down.

```bash
pgrep -f "p4c-vscode-data" | wc -l
```

Expected: `0`.

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --version
```

Expected: `1.149.0` on the first line.

```bash
shasum -a 256 "/Users/ydekpo/Library/Application Support/Code/User/settings.json"
```

Expected: a hash, kept for the end.

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && npm run package
```

Expected: ends with `assistant-cabinet-coder-0.20.0.vsix`.

```bash
rm -rf /Users/ydekpo/p4c-test-workspace /Users/ydekpo/p4c-vscode-data /Users/ydekpo/p4c-vscode-ext && mkdir -p /Users/ydekpo/p4c-test-workspace/src /Users/ydekpo/p4c-vscode-data/User /Users/ydekpo/p4c-vscode-ext && printf '{}\n' > /Users/ydekpo/p4c-vscode-data/User/settings.json
```

Then the agent writes the project's four files **with its file-writing tool** (lesson 18), exactly `PROBLEMS_PROJECT` of `test/bench/problems-task.ts`, and checks that the TypeScript checker finds no error:

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && npx tsc -p /Users/ydekpo/p4c-test-workspace/tsconfig.json; echo "exit $?"
```

Expected: `exit 0`.

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p4c-vscode-data --extensions-dir /Users/ydekpo/p4c-vscode-ext --install-extension /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder/assistant-cabinet-coder-0.20.0.vsix
```

Expected: `Extension 'assistant-cabinet-coder-0.20.0.vsix' was successfully installed.`

```bash
curl -s http://127.0.0.1:1975/health | grep -o '"version":"[^"]*"\|"model_count":[0-9]*\|"default_model_alias":"[^"]*"'; ps -o pid=,etime= -p "$(pgrep -f 'ollama serve' | head -1)"
```

Expected (on 8 December 2026): `0.1.17`, 26 models, and the engine's process; kept for the end.

The agent starts the stub in the background, with its console in a file it reads, and writes into the test profile's settings (with its file-writing tool) the line `"assistantCabinetCoder.serverUrl": "http://127.0.0.1:8099"`:

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && node out/test/stub-gateway/run.js --port 8099
```

Expected: `Stub gateway listening on http://127.0.0.1:8099 (mode: ok).`

## Part 1: the stub's edit that breaks the build, then its fix (you, about 5 minutes)

**Terminal:** none for you. The agent opens the test window after your "go":

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p4c-vscode-data --extensions-dir /Users/ydekpo/p4c-vscode-ext --new-window /Users/ydekpo/p4c-test-workspace
```

**You start with:** the test window open.
**You leave with:** one screenshot.

1. **Make sure this is the test window (lesson 2).**
   - Its title contains `p4c-test-workspace`.
   - The Extensions view lists only **Assistant Cabinet Coder** (version **0.20.0**).
   - Click **Continue without Signing In** if asked, then **Yes, I trust the authors** (without trust the tools stay off).
   - The status bar reads **Cabinet: connected**.
2. Open the tab **Cabinet Coder** in the right side bar. Choose the model **`cabinet-chat`**. Click the mode chip (it reads **Manual**) and choose **Edit automatically**.
3. Paste and send:

```text
[stub:agent-problems:src/price.ts] add a constant
```

4. Wait until the answer has ended (the arrow button comes back), then **take a screenshot** of the panel.

Expected: four lines, **Read**, **Edit**, **Edit** and **Problems**, then the stub's closing text. The stub's first edit adds a line that is a type error; the editor reports it; the result shown to the scripted model holds it, so the scripted model replaces that line; then it lists the problems.

**What the agent reads:**

- the log: the first `tool=propose_edit` line with `problems=1 errors=1` and its `ms=` (the editor's wait, lesson 38), the second with `problems=0 errors=0`, then `tool=list_problems`;
- `src/price.ts`: its second line is `const stubProblem: number = 0;`.

If the editor did not report the error in time, the first edit's line says `problems=0`, the file keeps `const stubProblem: number = "not a number";` and the stub closes with "The edit's result reported no problem, so nothing was fixed." That is a finding (the wait or the editor's scope), never a failure of yours.

**Answer:** "done" and the screenshot.

## Part 2: `coder-medium`, then `coder-large`, on the lot's task (you, about 15 minutes)

**Before each model, about the desktop application:** the server is shared with it.

- This part **loads `coder-medium`** (about 13 GB), then **`coder-large`** (about 17 GB more).
- The Mac keeps at most two models loaded, so this may push out the model the desktop application uses and make its next answer slow. An editor answer at the same time as a desktop one slows both.
- Nothing is changed on the server: no setting, no restart.
- **Choose the moment**, and say "go" before each model.

**Terminal: Terminal (zsh)**, run by the agent first: it stops the stub, removes the `serverUrl` line from the test profile's settings, and writes the project's four files again as they were (so Part 1's edit is gone). The status bar reads **Cabinet: connected** again within a few seconds (the Mac's server, found by discovery).

**You start with:** Part 1 done.
**You leave with:** two tasks played, two screenshots.

For each model:

1. Click **+** (a new conversation, lesson 26). Choose the model (**`coder-medium`** the first time, **`coder-large`** the second). The mode chip reads **Edit automatically**; if not, choose it.
2. Paste and send:

```text
Add a required parameter taxRate: number to the function linePrice in src/price.ts, so that it returns unitPrice * quantity * (1 + taxRate). Callers pass the rate 0.2. Then say which files you changed.
```

3. An edit of a file the agent did not read first **waits for you**, with the line "Waiting for you: the agent did not read this file first". Look at its diff: if it passes `0.2` to `linePrice` correctly, click **Accept** (the check mark); otherwise click **Reject** (the cross) and say why.
4. When the answer has ended, paste and send, in the same conversation:

```text
Which problems does the editor report in this project?
```

5. When that answer has ended, **take a screenshot** of the panel.

**What the agent reads for each model:**

- the log lines: `model=`, each `tool=propose_edit` line's `problems=`, `errors=` and `ms=`, the `tool=list_problems` lines;
- the project's files, and the checker's verdict:

```bash
find /Users/ydekpo/p4c-vscode-data/logs -name "*Cabinet*.log" -exec grep -h "call=" {} \; | tail -40
```

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && npx tsc -p /Users/ydekpo/p4c-test-workspace/tsconfig.json; echo "exit $?"
```

Expected: `exit 0` (no error left), or the errors a model left, which the agent compares with what the answer says. Between the two models the agent writes the project's four files again.

**Answer:** after each model, "done", your decisions on the diffs, and the screenshot.

## Part 3: Fix with Cabinet Coder, then the setting off (you, about 6 minutes)

**Terminal:** none for you. The agent writes first, with its file-writing tool, a file `src/fix.ts` holding one line with a type error: `export const count: number = "three";`.

**You start with:** Part 2 done.
**You leave with:** three screenshots; nothing sent.

1. Click **+** in the panel (a new conversation, empty box).
2. In the Explorer, open **`src/fix.ts`**. Wait until `count` is underlined in red (a few seconds).
3. Click on `count`, then press **Cmd+.** (or click the light bulb). The menu stays open: **take a screenshot** of it. Expected: an entry **Fix with Cabinet Coder** in the group **Quick Fix**. Where it falls in the list is written in the run record (the reference's is first).
4. Click **Fix with Cabinet Coder**. **Take a screenshot** of the panel. Expected in the message box, **not sent**:
   - `Fix this problem in @src/fix.ts#1`;
   - on the next line, `Problem: Type 'string' is not assignable to type 'number'.`
5. Select the whole text of the box and delete it (nothing is sent).
6. Say "next". The agent writes `"assistantCabinetCoder.showFixActions": false` into the test profile's settings, with its file-writing tool.
7. Click on `count` again and press **Cmd+.**. **Take a screenshot** of the menu. Expected: no **Fix with Cabinet Coder** (the setting takes effect at once, without a reload).

**What the agent reads:** one log line `call=fix_with insert=1 problems=1 errors=1` and **no** `call=chat` after it.

**Answer:** "done" and the three screenshots.

## Part 4: clean up (agent, about 2 minutes)

**Terminal: Terminal (zsh)**, run by the agent, after you quit the test window from its own Dock icon.

**You start with:** the test window quit (a "Device or resource busy" message later would mean it is not, lesson 6).
**You leave with:** no test process, no stub, no test folder; your settings and the server as they were before the lot.

```bash
pgrep -f "p4c-vscode-data" | wc -l; lsof -nP -iTCP:8099 -sTCP:LISTEN | wc -l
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
rm -rf /Users/ydekpo/p4c-test-workspace /Users/ydekpo/p4c-vscode-data /Users/ydekpo/p4c-vscode-ext
```

## Walked by the agent before the run (8 December 2026)

- The full suite: 1 143 tests, 1 142 passing (the contract guard, red since the lot's start, a known failure); `npm run lint` and `npm run format` clean. Once the owner copied the server's contract (its lot 61 done, D-067 "The partners' answers"), the guard is green: 1 143 of 1 143.
- Part 1's scenario played by `test/problems.test.ts` against the stub, with a problems source of the test: the first edit's result holds the error, the second edit fixes it, `list_problems` follows; with nothing reported, the stub closes at once. **The real editor's report after an applied edit has not been seen before this test** (Part 1 is its first run, lesson 38).
- Part 2's task is the bench's task 24, measured on 8 December 2026 (D-067): `coder-medium` 8 right of 10 with the problems, `coder-large` 10 of 10.
- Part 3's composer text is the one `test/problems.test.ts` checks (`fixComposerText`), from the reference's screenshot 9.

## Run record

To be written during the test.
