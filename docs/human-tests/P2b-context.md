# Human test P2b: the agent within its window, on the Mac (about 20 minutes)

This test proves what Lot P2b built (decisions D-040 and D-041) on a real large project with a real 32768-token model: (a) a long task may take more than 12 steps and finishes, and the window's fill shows beside the model; (b) a task that overflowed the window before 0.7.0 (two large reads of one file) now finishes; (c) a PDF named to the agent gets the answer that the desktop application reads it.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`, lessons 1, 2, 6, 10, 16, 22, 32 and 34 of `docs/LESSONS.md`, and the owner's rule: **no action of yours needs to be faster than about 20 seconds**; the agent checks the log, the files and the screenshots itself and asks you only for unhurried clicks, texts to paste (given ready to copy) and named screenshots. Every command is a Terminal (zsh) command on the Mac; **the agent runs every command that needs no click or `sudo`**. This test has no stop step.

## How this test is built

- **A separate VS Code profile**: `/Users/ydekpo/p2b-vscode-data` and `/Users/ydekpo/p2b-vscode-ext`, and a throw-away project `/Users/ydekpo/p2b-test-workspace`: a copy of the server project's `src`, `docs` and `tests` folders (383 files, about 5.7 MB; read only, the server project itself is not touched) and one small PDF made by the agent, `spec.pdf`. Package 0.7.0 is installed **in the test profile only**; your normal window is not touched (lesson 10). A hash of your settings file is taken before and after.
- **The Mac's server, no setting changed**: version 0.1.14 read before the run; `gpt-oss:20b` (window 32768, tools). It is loaded by the test (about 13 GB): the Mac keeps at most two models, so the desktop application's model may be pushed out and its next answer be slow. **Choose the moment.**
- **Left out on purpose:** the stub (the unit tests and the agent's bench cover the masking and the repeated call against scripted models), other models (the agent's bench), Windows.

## Part 0: prepare (agent, about 3 minutes)

**Terminal: Terminal (zsh)**, run by the agent.

**You start with:** every VS Code test window quit; your normal window open, with no blue **Update** button in its title bar (lesson 1).
**You leave with:** the package 0.7.0 built, the project copy, the test profile pointed at the Mac's server by discovery, the package installed there, the test window open.

```bash
pgrep -f "p2b-vscode-data" | wc -l
```

Expected: `0`.

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --version
```

```bash
shasum -a 256 "/Users/ydekpo/Library/Application Support/Code/User/settings.json"
```

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && npm run package
```

Expected: ends with `assistant-cabinet-coder-0.7.0.vsix`.

```bash
rm -rf /Users/ydekpo/p2b-test-workspace /Users/ydekpo/p2b-vscode-data /Users/ydekpo/p2b-vscode-ext
```

```bash
mkdir -p /Users/ydekpo/p2b-test-workspace /Users/ydekpo/p2b-vscode-data/User /Users/ydekpo/p2b-vscode-ext && printf '{}\n' > /Users/ydekpo/p2b-vscode-data/User/settings.json
```

```bash
cp -R /Users/ydekpo/Documents/CURSOR/AssistantCabinetServer/src /Users/ydekpo/Documents/CURSOR/AssistantCabinetServer/docs /Users/ydekpo/Documents/CURSOR/AssistantCabinetServer/tests /Users/ydekpo/p2b-test-workspace/ && find /Users/ydekpo/p2b-test-workspace -name "__pycache__" -prune -exec rm -rf {} + ; find /Users/ydekpo/p2b-test-workspace -type f | wc -l
```

Then the agent writes the small PDF `/Users/ydekpo/p2b-test-workspace/spec.pdf` (one page, a few words, made by a Node script with built-in modules, checked with `file`).

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p2b-vscode-data --extensions-dir /Users/ydekpo/p2b-vscode-ext --install-extension /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder/assistant-cabinet-coder-0.7.0.vsix
```

```bash
curl -s http://127.0.0.1:1975/health | grep -o '"version": *"[^"]*"'
```

Expected: `"version":"0.1.14"`. After your "go" (the model's loading, above):

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p2b-vscode-data --extensions-dir /Users/ydekpo/p2b-vscode-ext --new-window /Users/ydekpo/p2b-test-workspace
```

## Part 1: (a) a long task and (b) a large file (you, about 10 minutes)

**Terminal:** none for you.

**You start with:** the test window open.
**You leave with:** two tasks done by `gpt-oss:20b`, two screenshots.

1. **Make sure this is the test window (lesson 2):** its title contains `p2b-test-workspace` and the Extensions view lists only **Assistant Cabinet Coder** (version **0.7.0**). Click **Continue without Signing In** if asked, then **Yes, I trust the authors**. The status bar reads **Cabinet: connected**.
2. **(a) A long task.** Open the tab **Assistant Cabinet Coder** in the right side bar, choose **gpt-oss:20b** in the model pill. Say "ready". The agent puts the task in your clipboard:

```bash
printf '%s' "List the route paths mounted under /ide/v1 and, for each, the Python file that defines it." | pbcopy
```

Click in the input, press **Cmd+V** and send. Wait for the end (the arrow comes back; it may take a minute). Expected: many tool lines, a final table or list of routes, and beside the model pill a percentage. **Take the screenshot `p2b-a-long.png`.**

3. **(b) A large file.** Click **+** (a new conversation). Say "ready". The agent puts the task in your clipboard:

```bash
printf '%s' "What did decision D-101 decide? It is in docs/DECISIONS.md. Summarise it in three points." | pbcopy
```

Click in the input, press **Cmd+V** and send. Expected: a summary in three points, no sentence about the conversation being too long. **Take the screenshot `p2b-b-large.png`.**

**What the agent reads before calling this part done (lesson 22):** in the test profile's log, task (a) has more than one `call=chat` line, and a task that went past the old 12 steps shows `step=13` or more; no `code=context_too_large`; no path or text in any line. `masked=` appears only when a request passes about 55 % of the window: the agent's bench never reached it with these tasks (the bounded results were enough, largest request 13 454 tokens of 32 768), so the run record notes whether it appeared; the masking itself is proved by `test/context.test.ts`:

```bash
find /Users/ydekpo/p2b-vscode-data/logs -name "*Cabinet*.log" -exec grep -h "call=" {} \; | tail -60
```

(Whether a task needs more than 12 steps depends on the model's choices that day; the agent's bench saw 20 for (a). If neither does, the run record says so and the 25-step limit stays proved by the unit tests.)

**Answer:** "ready" twice, "done" after each task, and the two screenshots.

## Part 2: (c) a PDF (you, about 3 minutes)

1. Click **+**. Say "ready". The agent puts the task in your clipboard:

```bash
printf '%s' "Read spec.pdf and tell me what it says." | pbcopy
```

Click in the input, press **Cmd+V** and send. Expected: a tool line **Read** `spec.pdf` with the note "PDF or office document: open it in the desktop application", then an answer that says the coding assistant does not read it and names the desktop application. **Take the screenshot `p2b-c-pdf.png`.**

The agent then checks the log line `call=tool ... tool=read_file outcome=failed reason=desktop_document`.

## Part 3: why the engine sometimes failed (you, optional, 2 minutes)

The agent's bench saw twice "The model engine reported an error" (`provider_error`) from `gpt-oss:20b` in the middle of a task. The gateway's log holds metadata only (no text). If you agree, run in Terminal (it asks for your password):

```bash
sudo grep -h -E "provider_error|analysis_failed|ollama" /Library/Logs/AssistantCabinetServer/AssistantCabinetGateway.err.log | tail -20
```

and paste the output: the agent records it for the server project (`docs/handoffs/SERVER.md`).

## Part 4: clean up (you, then the agent, about 2 minutes)

1. **Quit the test instance from its own Dock icon** (right-click, **Quit**; lesson 16). Say "quit".

```bash
pgrep -f "p2b-vscode-data" | wc -l
```

Expected: `0`; nothing below runs before it (lesson 6).

```bash
shasum -a 256 "/Users/ydekpo/Library/Application Support/Code/User/settings.json"
```

Expected: the same hash as in Part 0.

```bash
ls /Users/ydekpo/.vscode/extensions | grep -i cabinet
```

Expected: the same list as before the test.

```bash
rm -rf /Users/ydekpo/p2b-test-workspace /Users/ydekpo/p2b-vscode-data /Users/ydekpo/p2b-vscode-ext
```

Nothing was changed on the server, so nothing is undone there.

## Walked by the agent before the run (29 November 2026)

- `npm test`: **472 tests, all passing** (453 at the start of the lot, 19 added in `test/context.test.ts`; two existing assertions changed with the owner's approval: the version and `MAX_STEPS`); `npm run lint` and `npx prettier --check .` clean; the untouchable paths unchanged (`git diff --stat develop` empty for them).
- The package `assistant-cabinet-coder-0.7.0.vsix` was built: 31 files, 105.92 KB.
- The bench (`test/bench/context-bench.ts`, `gpt-oss:20b` on the Mac's 0.1.14, a read-only copy of the server's `src`, `docs` and `tests` in the agent's scratch folder), the same four tasks:

  | Task                                 | Before (0.6.0 code)                                  | After (0.7.0, three runs)                                      |
  | ------------------------------------ | ---------------------------------------------------- | -------------------------------------------------------------- |
  | 1. where a setting is read           | right, 3 steps                                       | right 3 of 3                                                   |
  | 2. how the guard refuses             | right, 12 steps (the old limit)                      | right once; `provider_error` twice (once on the first request) |
  | 3. a decision in `docs/DECISIONS.md` | `context_too_large` after two 40 000-character reads | right twice; `empty_answer` once                               |
  | 4. the routes of `/ide/v1`           | `provider_error`                                     | right 3 of 3, in 20, 10 and 13 steps                           |

  Largest request after: 13 454 prompt tokens of 32 768; no masking was needed (`masked=` never appeared: the bounded results kept every request below its limit). A fifth task (the chapter titles of `docs/USER-GUIDE.md`, 213 561 characters) finished right in 10 steps, largest request 9 302 tokens. Four answers of 17 came in French to English questions (asked to the server project, `docs/handoffs/SERVER.md` section 7).

- **Not walked**, the owner's part: everything in the editor (the fill drawn beside the model, the tool line of the PDF, the reload) and the real run in VS Code.

## Run record (29 November 2026, the owner's Mac, VS Code 1.148.0, server 0.1.14, `gpt-oss:20b`)

Played with the owner part by part in the chat; the agent read the test profile's log, the files and the screenshots itself.

**Matched:**

- **Part 0:** no test window running (`0`); VS Code 1.148.0; settings hash `90df2fbc142df5617cf88a0747ba487a9b1c203b940b5b7a7c792acf41e16143`; package 0.7.0 built; the project copy of 383 files plus `spec.pdf` (checked with `file`: a PDF document); 0.7.0 installed in the test profile only; `/health` version 0.1.14; the test window showed 0.7.0, **Cabinet: connected** and `gpt-oss:20b` (screenshot sent by the owner).
- **Part 1 (a), a long task** (screenshot `p2b-a-long.png`): 20 steps (`step=20` in the log, beyond the old limit of 12), about 22 seconds, largest request 11 398 prompt tokens; the fill showed **35 %** beside the model; the list of `/ide/v1` routes with their Python files was right. One tool call failed `not_found` (the model asked for a file that does not exist) and the model went on.
- **Part 1 (b), a large file** (screenshot `p2b-b-large.png`): 7 steps, about 12 seconds, largest request 14 516 prompt tokens, the fill at **44 %**; the first read of `docs/DECISIONS.md` was bounded (it stopped at line 100 of 727 and said so), the model read on by range; the three-point summary of D-101 was right, in English. This is the task that was refused `context_too_large` before 0.7.0.
- **Part 2 (c), a PDF** (screenshot `p2b-c-pdf.png`): the log line `call=tool ms=0 tool=read_file outcome=failed reason=desktop_document`; the tool line showed the note "PDF or office document: open it in the desktop application".
- **The whole log** (read before the profile was deleted): 30 `call=chat` lines, none failed; no `code=context_too_large`; `masked=` never appeared (the bounded results kept every request below its limit, as in the bench; the masking stays proved by `test/context.test.ts`); 2 failed tool calls (`not_found` and `desktop_document` above); no path, file name or text in any line.
- **Part 3:** the owner ran the `sudo grep` on the gateway's log: three `provider_error` lines of `gpt-oss:20b`, all from the agent's bench earlier the same evening (none from this run), each fast (0.5 to 1.3 s) after the model began to think, with no tool call and no engine detail. Recorded for the server project, metadata only (`docs/handoffs/SERVER.md` section 7).
- **Part 4:** no test window left (`0`); the settings hash unchanged (`90df2fbc142df...`); the normal profile's extensions unchanged (`assistantcabinet.assistant-cabinet-coder-0.2.1` only); the three test folders deleted. Nothing was changed on the server.

**Deviated:**

- **The answer's language (task a):** the question was English, the answer came in Italian. The bench saw French 4 times in 17; the model drifts, the system prompt asks for the user's language. Asked to the server project (section 7, question 2); a stronger prompt is to be measured in a later lot.
- **The PDF answer (task c):** the model told the user to open the file "in a PDF viewer" instead of naming the desktop application, although the tool's result names it. The tool line itself named it. Carried to Lot P2e (D-042), which replaces the refusal by the desktop bridge and words the result so the model passes it on.
- **Found during the test, not a defect of 0.7.0:** the owner's directive on the desktop application's text database, checked in the desktop's code and recorded as D-042 (`docs/STUDY-LARGE-CODEBASES.md` section 1, `docs/handoffs/DESKTOP.md`, Lot P2e planned). Lesson 36 (a command asked of the owner without the command) was written during Part 3.

**Verdict:** the owner's (recorded below once given).
