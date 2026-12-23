# Human test P4f: the server's phases and tabs that work together, on the Mac (about 35 minutes)

This test proves what Lot P4f built (decision D-070) in the real VS Code. The tests can only imitate the editor and the page.

- **Against the stub, as a server that says its phases** (parts 1 to 3):
  - (a) the **Effort** row reads **Fast** and **Deep**, with the server's own word in small;
  - (b) a slow request says where it is: in line with its place, loading the model, waiting for the model, reading, thinking, answering, writing a change; then where its time went, under the answer;
  - (c) a request the server's line refuses goes again by itself; a connection that goes silent is sent again, and said;
  - (d) **two tabs send together**: the one over the limit waits in line, and goes by itself when the other is stopped.
- **Against the stub as an older server** (part 4): one tab works at a time, as in 0.22.0.
- **On the Mac's server** (part 5): two tabs with `coder-medium`, then `coder-medium` and `coder-large`.
- **Measured by the agent from the log and the stub's console** (lesson 38): the level sent, that each request asked for its phases and carried the workstation's label (never the label itself), the place in line and the durations.

Follows `docs/HUMAN-TESTS-PROTOCOL.md` and the owner's rule: **no action of yours needs to be faster than about 20 seconds**. Each phase of the stub's slow request lasts 25 seconds, and the whole request about 3 minutes 20. The agent checks the log and the stub's console itself, and asks you only for unhurried clicks, texts to paste (given ready to copy) and screenshots. **No screenshot file needs renaming.**

## How this test is built

- **A separate VS Code profile**: `/Users/ydekpo/p4f-vscode-data` and `/Users/ydekpo/p4f-vscode-ext`, a throw-away project `/Users/ydekpo/p4f-test-workspace` (`src/price.ts`, `src/cart.ts`, `src/notes.txt`). Package 0.23.0 is installed in the test profile only; your normal VS Code is not touched.
- **The stub** on `127.0.0.1:8099`, started and stopped by the agent, in mode `queue-server` (parts 1 to 3), then `ok` (part 4).
- **Part 5 uses the Mac's own server**, found by discovery once the agent has removed the `serverUrl` line.
- **Left out on purpose** (tested by the agent's tests only, `test/phases.test.ts` and `test/line.test.ts`): a full line (`queue_full`, its waits of 15 to 60 seconds), Stop during the wait before a resend, a server with a line and no phases, the saved durations after a reload.

## Part 0: prepare (agent, about 4 minutes)

**Terminal: Terminal (zsh)**, run by the agent.

**You start with:** every VS Code test window quit; your normal window open.
**You leave with:** the package 0.23.0 built and installed in the test profile, the throw-away project, the stub running.

```bash
pgrep -f "p4f-vscode-data" | wc -l
```

Expected: `0`.

```bash
shasum -a 256 "/Users/ydekpo/Library/Application Support/Code/User/settings.json"
```

Expected: a hash, kept for the end.

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && npm run package
```

Expected: ends with `assistant-cabinet-coder-0.23.0.vsix`.

```bash
rm -rf /Users/ydekpo/p4f-test-workspace /Users/ydekpo/p4f-vscode-data /Users/ydekpo/p4f-vscode-ext && mkdir -p /Users/ydekpo/p4f-test-workspace/src /Users/ydekpo/p4f-vscode-data/User /Users/ydekpo/p4f-vscode-ext && printf '{}\n' > /Users/ydekpo/p4f-vscode-data/User/settings.json
```

The agent writes `src/price.ts`, `src/cart.ts` and `src/notes.txt` with its file-writing tool, then:

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p4f-vscode-data --extensions-dir /Users/ydekpo/p4f-vscode-ext --install-extension /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder/assistant-cabinet-coder-0.23.0.vsix
```

Expected: `Extension 'assistant-cabinet-coder-0.23.0.vsix' was successfully installed.`

The agent writes into the test profile's settings the line `"assistantCabinetCoder.serverUrl": "http://127.0.0.1:8099"`, then starts the stub in the background with its console in a file it reads:

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && node out/test/stub-gateway/run.js --mode queue-server --port 8099
```

Expected: `Stub gateway listening on http://127.0.0.1:8099 (mode: queue-server).`

## Part 1: Fast, Deep, and a request that says where it is (you, about 7 minutes)

The agent opens the test window after your "go":

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p4f-vscode-data --extensions-dir /Users/ydekpo/p4f-vscode-ext --new-window /Users/ydekpo/p4f-test-workspace
```

**You leave with:** four screenshots.

1. The window's title contains `p4f-test-workspace`. Click **Continue without Signing In** if asked, then **Yes, I trust the authors**. The status bar reads **Cabinet: connected**.
2. Open **Cabinet Coder** in the right side bar. In the model list under the message box, choose **`coder-mid`**.
3. **(a)** Click the mode button (**Manual**) under the message box. The **Effort** row reads **Auto (Low)**, **Fast** (with `low` in small), **Medium**, **Deep** (with `high` in small). **Take a screenshot.** Then click **Deep**.
4. **(b)** Paste and send:

```text
[stub:phases] Walk through the phases
```

5. The line under your message changes about every 25 seconds. **Take a screenshot** when it reads **Waiting in line**, and another one later, whenever you like, while it reads something else.
6. Wait for the answer to end (about 3 minutes from the sending). **Take a screenshot**: under the answer, a line says how long it waited, read, thought and wrote.

Expected: the agent reads `effort=high phases labelled` in the stub's console, and `position=2 queued_ms=...` in the log.

## Part 2: a refusal and a silence, handled by themselves (you, about 3 minutes)

**You leave with:** two screenshots.

1. **(c)** Paste and send:

```text
[stub:busy] Are you there
```

It says **Waiting in line** for about 25 seconds (the server then refuses it), then the answer comes by itself.

2. Wait for **Answer from the stub's line.** and **take a screenshot**: no error message.
3. Paste and send:

```text
[stub:silent] Still there
```

The stub says nothing; after 15 seconds the extension takes the connection as lost, waits 10 seconds and sends again.

4. Wait for the answer and **take a screenshot**: a sentence says the connection to the server was lost and the request was sent again.

Expected: two lines `scenario=busy` and two lines `scenario=silent` in the console; the log holds `code=server_busy`, then `code=server_silent`.

## Part 3: two tabs send together (you, about 4 minutes)

**You leave with:** two screenshots.

1. **(d)** Click **+**. Paste and send:

```text
[stub:phases] The long one
```

2. Click **+** again. Paste and send:

```text
[stub:user-busy] The second one
```

3. The second tab reads **Waiting in line**: the server refused it because the first one is running. **Take a screenshot**.
4. Click the tab **[stub:phases] The long one**, then click the **Stop** button (the square, where the send button is).
5. Click the tab **[stub:user-busy] The second one**: its answer is there. **Take a screenshot**.

Expected: the console shows `scenario=user-busy` twice, the second one after the end of `scenario=phases`.

## Part 4: an older server, one tab at a time as before (you, about 4 minutes)

The agent stops the stub and starts it again as an older server:

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && node out/test/stub-gateway/run.js --port 8099
```

Expected: `Stub gateway listening on http://127.0.0.1:8099 (mode: ok).`

**You leave with:** one screenshot.

1. In the test window press **Cmd+Shift+P**, type `Reload Window`, press **Enter**.
2. Click **+**. In the model list choose **`cabinet-code`**. Paste and send:

```text
[stub:long] One
```

3. Click **+**. Paste and send:

```text
[stub:markup] Two
```

4. A sentence says another tab is working and your message is queued. **Take a screenshot**.
5. Wait about a minute: the second message goes by itself.

Expected: no line of the console holds `phases` or `labelled`; the second request starts after the first one's end.

## Part 5: two tabs on the Mac's server (you, about 12 minutes)

**This loads models on the shared server: the desktop application can slow down while it lasts.** The agent says so and waits for your "go" before each of 5.2 and 5.3.

### 5.1 Point at the Mac (agent)

The agent stops the stub, removes the `serverUrl` line from the test profile's settings and reads the server's state:

```bash
curl -s http://127.0.0.1:1975/health
```

### 5.2 Two tabs with `coder-medium` (you)

1. **Cmd+Shift+P**, `Reload Window`, **Enter**. The status bar reads **Cabinet: connected**.
2. Click **+**, choose **`coder-medium`**, paste this and **do not send**:

```text
Read every file in src, then explain in detail how the price of a cart is computed, with five worked examples.
```

3. Click **+**, choose **`coder-medium`**, paste this and **do not send**:

```text
Read src/price.ts and give a numbered list of ten things that could go wrong with its inputs.
```

4. Click the first of these two tabs and press **Enter**. Then click the second one and press **Enter**.
5. **Take a screenshot** while they work (the marks on the tabs, the sentence of the one shown).
6. When both have ended, show each of the two tabs and **take a screenshot** of each: the answer and the line of durations under it.

Expected: both answers; the log shows `call=chat` lines of the two conversations interleaved, with `position=` and `queued_ms=` above 0 for those that waited, and no `code=` of failure.

### 5.3 `coder-medium` and `coder-large` (you)

1. Click **+**, choose **`coder-large`**, paste this and **do not send**:

```text
Read src/cart.ts and src/price.ts, then say in three sentences what they do together.
```

2. Click **+**, choose **`coder-medium`**, paste this and **do not send**:

```text
Write a unit test for the function in src/price.ts, with four cases, as a code block.
```

3. Click the first of these two tabs and press **Enter**, then the second and press **Enter**.
4. **Take a screenshot** while one of them says it waits, or loads its model.
5. When both have ended, **take a screenshot** of each.

Expected: both answers; the log shows `queued_ms=` or `load_ms=` for the one that waited.

## Part 6: put back (agent)

The agent closes the stub, asks you to quit the test window, checks that your own settings did not change (the same hash as in part 0), and removes `/Users/ydekpo/p4f-test-workspace`, `/Users/ydekpo/p4f-vscode-data` and `/Users/ydekpo/p4f-vscode-ext`.

## Run record

**Played on 11 December 2026, VS Code 1.149.1, package 0.23.0 in a test profile, the Mac's server 0.1.19. Passed.** Screenshots 1 to 15 were sent as they came, none renamed; the notes below say which step each shows.

| Part | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Screenshots and what the agent read                                                                                                                                                                                                                                                                                                                                                                                   |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | Done. Package built (`assistant-cabinet-coder-0.23.0.vsix`), installed in the test profile only, the stub started in mode `queue-server`. The owner's settings file had the same hash before and after (`b73ff1fc...`).                                                                                                                                                                                                                                                                                              | The stub and the window were found gone after a break of the session, and started again before Part 1 (lesson 76).                                                                                                                                                                                                                                                                                                    |
| 1    | **Passed.** The Effort row reads Auto (Low), Fast `low`, Medium, Deep `high`, the chip reads "Manual Deep" (screenshot 1). The line under the message said, in turn, Waiting in line (2nd) (screenshot 2, 17 s in), then Waiting for the model (2 requests ahead) (screenshot 3, 80 s in); the answer ended after 200 s with the line "waited 1 min 15 s, read 50 s, thought 25 s, wrote 50 s" (screenshot 4), the stub's own figures (50 s in line, 25 s loading, 50 s reading, 25 s reasoning, 50 s writing).      | Stub console: `effort=high phases labelled`, 200 048 ms. Log: `first_ms=125037 position=2 queued_ms=50000 load_ms=25000 prompt_ms=50000 think_ms=25000 output_ms=75000`; the label is in no line. The tool sentences "Loading the model" and "Writing a change" were not captured by the owner, and were checked by `test/line.test.ts` and by the agent's walk of the gestures on the built panel.                   |
| 2    | **Passed.** `[stub:busy]`: 25 s in line, then the answer with no error (screenshot 5). `[stub:silent]`, sent twice by the owner: each time the answer came, with the yellow line "The connection to the server was lost, so the request was sent again." (screenshot 6).                                                                                                                                                                                                                                             | Log: `code=server_busy phase=queued position=1`, then the answer 1 s later; `code=server_silent phase=reading` after 15 s, then `resend=1` 10 s later. Observation, not fixed: the pause reads "Waiting for the model engine before trying again" (D-070 known limits).                                                                                                                                               |
| 3    | **Passed.** The second tab said Waiting in line (17 s) while the first ran (screenshot 7); the owner stopped the first tab, and the second tab's answer was there (screenshot 8).                                                                                                                                                                                                                                                                                                                                    | Console: `user-busy` refused at 22:15:40; after the Stop at 22:16:19 the second request started in the same second (`user_busy` 429 in the log, no timer). The strip's horizontal bar showed again with three tabs (cosmetic, D-070).                                                                                                                                                                                 |
| 4    | **Passed.** The older server: "Another tab is working ([stub:long] One): this message is queued and goes by itself when it ends" with Edit, Remove and Send now (screenshot 9); the second message went by itself after the first (60 s) and its answer came (screenshot 10; the badge "1" on the panel's tab says an answer arrived while it was hidden).                                                                                                                                                           | Console: no `phases` and no `labelled` on any request; `chat#2` started in the same second as `chat#1` ended.                                                                                                                                                                                                                                                                                                         |
| 5    | **Passed.** 5.2, `coder-medium` in two tabs: both answers right, the second tab's list in French (screenshots 11 and 12; the line "waited 0.5 s, read 0.1 s, thought 0.2 s, wrote 1.9 s" under it). 5.3, `coder-large` and `coder-medium` (screenshots 13 to 15): the medium tab waited for the owner's decision on a change (its mark and "Waiting for your decision" in screenshot 13) while the large tab went on; both ended; the large tab's line reads "waited 2.8 s, read 2.2 s, thought 4.6 s, wrote 4.4 s". | Log (13 `call=chat` lines of the two windows' work): the two tabs' steps interleaved in the server's line, `position=1` and `queued_ms` 62 to 1 785 for those that waited, `load_ms` 2 581 for the first `coder-medium` step and 2 420 for the first `coder-large` step, no failure code. The owner could not take a screenshot while one tab waited in line (the waits were under 2 seconds); the log stands for it. |
| 6    | Done. The test window closed, the test profile and the package file removed, the owner's settings unchanged (same hash).                                                                                                                                                                                                                                                                                                                                                                                             |                                                                                                                                                                                                                                                                                                                                                                                                                       |

**What the owner's run changed in the code or the documents:** nothing in the code. One document: the README's first paragraph still said 0.22.0 on the extension's page (screenshot 1), and now says 0.23.0.
