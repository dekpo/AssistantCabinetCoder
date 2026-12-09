# Human test P4d: the composer as the reference's, on the Mac (about 25 minutes)

This test proves what Lot P4d built (decision D-068) in the real VS Code. The tests can only imitate the editor and the page.

- **Against the stub only** (the Mac's server is not used: the join was measured there by the bench, task 25, 10 right of 10):
  - (a) two messages queued while an answer runs, sent as one message when it ends;
  - (b) a queued message taken back with **Edit**, then **Escape** stops the answer;
  - (c) a message queued while the agent reads files **joins the running answer**, drawn in the thread;
  - (d) a message too long for the window **held** with its figures, then **Send anyway**;
  - (e) a reference too large to reach the model whole, and **Put the whole text back in the composer**;
  - (f) the badge on the panel's tab while it is hidden;
  - (g) **Focus Input** (Cmd+Esc), a paste with invisible characters, a picture sent alone, the mode **Accept edits**, and the opt-in Cmd+N.
- **Measured by the agent from the log and the stub's console** (lesson 38): the `call=queue`, `call=held` and `call=text_back` lines, and the requests the stub received.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`, lessons 1, 2, 6, 10, 15, 16, 18, 22, 26, 36, 44, 47, 56, 64, 66 and 70 of `docs/LESSONS.md`, and the owner's rule: **no action of yours needs to be faster than about 20 seconds**. Each long answer of the stub lasts about a minute, and each part asks for at most two actions inside it. The agent checks the log, the stub's console and the files itself, and asks you only for unhurried clicks, texts to paste (given ready to copy) and screenshots. **No screenshot file needs renaming**: send it as it is; the agent writes in the run record which step it shows.

## How this test is built

- **A separate VS Code profile.**
  - Folders: `/Users/ydekpo/p4d-vscode-data` and `/Users/ydekpo/p4d-vscode-ext`.
  - A **throw-away project**, `/Users/ydekpo/p4d-test-workspace`, with `src/notes.txt` (a few lines), `long.txt` (100 000 characters of words), `big.txt` (300 000 characters) and `invisible.txt` (one line with invisible characters), written by the agent.
  - Package 0.21.0 is installed **in the test profile only**; your normal VS Code is not touched (lesson 10).
- **The stub** on `127.0.0.1:8099`, started and stopped by the agent; the test profile's own settings point at it (`assistantCabinetCoder.serverUrl`). Its long answer (`[stub:long]`) lasts about 60 seconds; its loop (`[stub:agent-loop:...]`) takes a step every 5 seconds.
- **What the agent reads after each part:** the test profile's log (`call=queue`, `call=held`, `call=text_back`, `call=chat`; never a text) and the stub's console (one line per request).
- **Left out on purpose** (tested by the agent's tests only): **Remove** in the queue, the queue kept unsent after a reload, Ctrl+Enter, a queue of 21 messages, the setting `escapeStops` off.

## Part 0: prepare (agent, about 4 minutes)

**Terminal: Terminal (zsh)**, run by the agent.

**You start with:** every VS Code test window quit; your normal window open, with no blue **Update** button in its title bar (lesson 1).
**You leave with:** the package 0.21.0 built and installed in the test profile, the throw-away project, the stub running.

```bash
pgrep -f "p4d-vscode-data" | wc -l
```

Expected: `0`.

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --version
```

Expected: `1.149.0` (or the version of the day) on the first line.

```bash
shasum -a 256 "/Users/ydekpo/Library/Application Support/Code/User/settings.json"
```

Expected: a hash, kept for the end.

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && npm run package
```

Expected: ends with `assistant-cabinet-coder-0.21.0.vsix`.

```bash
rm -rf /Users/ydekpo/p4d-test-workspace /Users/ydekpo/p4d-vscode-data /Users/ydekpo/p4d-vscode-ext && mkdir -p /Users/ydekpo/p4d-test-workspace/src /Users/ydekpo/p4d-vscode-data/User /Users/ydekpo/p4d-vscode-ext && printf '{}\n' > /Users/ydekpo/p4d-vscode-data/User/settings.json
```

The agent writes `src/notes.txt` with its file-writing tool (three short lines), then the three generated files with a script that carries code only (lesson 18):

```bash
cd /Users/ydekpo/p4d-test-workspace && node -e "const fs=require('fs');fs.writeFileSync('long.txt','word '.repeat(20000));fs.writeFileSync('big.txt',('line of text '.repeat(6)+'\n').repeat(4000));fs.writeFileSync('invisible.txt','he'+String.fromCharCode(0x200b)+'llo wor'+String.fromCharCode(0x2060)+'ld'+String.fromCharCode(0xfeff)+'\n')" && wc -c long.txt big.txt invisible.txt
```

Expected: `100000 long.txt`, about `292000 big.txt`, `20 invisible.txt`.

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p4d-vscode-data --extensions-dir /Users/ydekpo/p4d-vscode-ext --install-extension /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder/assistant-cabinet-coder-0.21.0.vsix
```

Expected: `Extension 'assistant-cabinet-coder-0.21.0.vsix' was successfully installed.`

The agent starts the stub in the background, with its console in a file it reads, and writes into the test profile's settings (with its file-writing tool) the line `"assistantCabinetCoder.serverUrl": "http://127.0.0.1:8099"`:

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && node out/test/stub-gateway/run.js --port 8099
```

Expected: `Stub gateway listening on http://127.0.0.1:8099 (mode: ok).`

## Part 1: the queue in a plain answer (you, about 5 minutes)

**Terminal:** none for you. The agent opens the test window after your "go":

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p4d-vscode-data --extensions-dir /Users/ydekpo/p4d-vscode-ext --new-window /Users/ydekpo/p4d-test-workspace
```

**You start with:** the test window open.
**You leave with:** two screenshots.

1. **Make sure this is the test window (lesson 2).** Its title contains `p4d-test-workspace`; the Extensions view lists only **Assistant Cabinet Coder** (version **0.21.0**). Click **Continue without Signing In** if asked, then **Yes, I trust the authors**. The status bar reads **Cabinet: connected**.
2. Open the tab **Cabinet Coder** in the right side bar. Choose the model **`cabinet-code`**.
3. **(a)** Paste and send (the answer then runs for about a minute):

```text
[stub:long]
```

4. Paste in the box, then press **Enter** (the box says "Queue another message..."):

```text
First queued message
```

5. Paste in the box, then press **Enter**:

```text
Second queued message
```

6. **Take a screenshot** of the panel (the two messages wait above the box, each with **Edit** and **Remove**, **Send now** on the second).
7. Wait until the answer has ended and the next one too (about a minute and a half in all), then **take a screenshot**.

Expected: one new message of yours holding both texts, a blank line between them, and its answer. The agent reads `call=queue ms=0 queued=1`, then `queued=2`, and two requests in the stub's console.

**Answer:** "done" and the two screenshots.

## Part 2: Edit, then Escape (you, about 3 minutes)

**You start with:** Part 1 done.
**You leave with:** one screenshot.

1. Click **+** (a new conversation). Paste and send:

```text
[stub:long]
```

2. Paste in the box, press **Enter**, then click **Edit** on the queued message: it comes back into the box.

```text
Taken back with Edit
```

3. Click in the box (after its text), then press **Escape**. **Take a screenshot** when the answer shows **Stopped.**

Expected: the answer stopped; the box holds "Taken back with Edit", not sent. The agent reads in the stub's console one request only, ended incomplete.

4. Select the whole text of the box and delete it.

**Answer:** "done" and the screenshot.

## Part 3: a message joins the agent's work (you, about 3 minutes)

**You start with:** Part 2 done.
**You leave with:** one screenshot.

1. Click **+**. Paste and send (the agent reads a file every 5 seconds, without end):

```text
[stub:agent-loop:src/notes.txt] loop
```

2. When a few **Read** lines have appeared, paste in the box and press **Enter**:

```text
That is enough, please say done.
```

3. When the answer has ended (a few seconds later), **take a screenshot**.

Expected: inside the answer, after a **Read** line, your message drawn as "Sent while the agent worked"; then the stub's closing text; **no** new message of yours below the answer. The agent reads `call=queue ms=0 joined=1`.

**Answer:** "done" and the screenshot.

## Part 4: a message too long, then the whole text back (you, about 5 minutes)

**You start with:** Part 3 done.
**You leave with:** three screenshots.

1. Click **+**. In the Explorer, open **`long.txt`**; click in its text, press **Cmd+A**, then **Cmd+C**. Click in the panel's box and press **Cmd+V**, then **Enter**.
2. **Take a screenshot** of the panel. Expected: nothing sent; the text still in the box; a line that starts "Not sent: this message would take about" (some 51,000 tokens, where about 29,491 fit) and says that the text you typed weighs most, with **Send anyway**.
3. Click **Send anyway**. Wait for the answer, then select the whole text of the box if any and delete it.
4. Click **+**. Paste and send:

```text
What is in @big.txt?
```

5. When the answer has ended, **take a screenshot**. Expected under the answer: "One reference or the selection was too large and did not reach the model whole." and a button **Put the whole text back in the composer**.
6. Click that button. **Take a screenshot**: the box holds "What is in @big.txt?".

The agent reads `call=held ... chars= limit=`, then `call=text_back ms=0 insert=1`.

**Answer:** "done" and the three screenshots.

## Part 5: the badge, Focus Input, the paste, a picture alone, the modes (you, about 6 minutes)

**You start with:** Part 4 done; the box emptied.
**You leave with:** five screenshots.

1. **(f)** Click **+**. Paste and send `[stub:long]`, then click VS Code's own **Chat** tab, beside **Cabinet Coder** in the right side bar. Wait about a minute and a half, then **take a screenshot** of the side bar's tabs: a **1** on **Cabinet Coder**. Click **Cabinet Coder**: the badge is gone.

```text
[stub:long]
```

2. **(g) Focus Input.** Click in the text of `long.txt` in the editor. Press **Cmd+Esc**. Type `hello` (without clicking). **Take a screenshot**: `hello` is in the panel's box. Delete it.
3. **The paste.** Open **`invisible.txt`**, press **Cmd+A**, **Cmd+C**, click in the panel's box, **Cmd+V**. **Take a screenshot**: the box holds `hello world` and, above it, "Removed 3 invisible characters from the pasted text." Delete the box's text.
4. **A picture alone.** Press **Cmd+Ctrl+Shift+4** and drag a small rectangle of the screen (it goes to the clipboard). Click in the panel's box, press **Cmd+V** (the picture waits under the box), then **Enter** with no text. The agent reads `images=1` in the stub's console.
5. **Accept edits.** Click the mode chip. **Take a screenshot** of the menu: **Manual**, **Accept edits**, **Plan**, **Auto**. Press **Escape**.
6. **Cmd+N, opt-in.** Say "next": the agent writes `"assistantCabinetCoder.enableNewConversationShortcut": true` into the test profile's settings. Click in the panel's box, press **Cmd+N**: a new, empty conversation opens in the panel (no new file in the editor).

**Answer:** "done" and the screenshots.

## Part 6: clean up (agent, about 2 minutes)

**Terminal: Terminal (zsh)**, run by the agent, after you quit the test window from its own Dock icon.

**You start with:** the test window quit (a "Device or resource busy" message later would mean it is not, lesson 6).
**You leave with:** no test process, no stub, no test folder; your settings as they were.

```bash
pgrep -f "p4d-vscode-data" | wc -l; lsof -nP -iTCP:8099 -sTCP:LISTEN | wc -l
```

Expected: `0` and `0` (the agent stops the stub first).

```bash
shasum -a 256 "/Users/ydekpo/Library/Application Support/Code/User/settings.json"
```

Expected: the same hash as in Part 0.

```bash
rm -rf /Users/ydekpo/p4d-test-workspace /Users/ydekpo/p4d-vscode-data /Users/ydekpo/p4d-vscode-ext
```

## Walked by the agent before the run (9 December 2026)

- The full suite: 1 209 tests, all passing; `npm run lint` and `npm run format` clean.
- Parts 1 to 4 are played by `test/session-composer.test.ts` against the stub and by `test/webview-composer.test.ts` in the fake page; Part 3's join is also measured on the Mac's server 0.1.19 (bench task 25: 10 right of 10, D-068).
- **Seen for the first time in this test:** the badge on the side bar's tab, Cmd+Esc and Cmd+N in the real editor (the keybindings), a paste in the real page, and the real layout of the queue's list and the held line (D-048).

## Run record
