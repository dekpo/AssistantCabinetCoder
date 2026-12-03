# Human test P2k: going back on a message, on the Mac (about 25 minutes)

This test proves what Lot P2k built (decision D-058) in the real VS Code with a real model, which the stub can only imitate: (a) the button at the right of a message and its menu; (b) **Rewind code to here** puts the files back, leaves a file changed since as it is and says so; (c) after a **reload of the window** the conversation, its Undo icons and the rewind still work, and **Fork conversation and rewind code** gives a second conversation that does not change the first; (d) **Restore conversation** and **Summarize up to here**.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`, lessons 1, 2, 6, 10, 16, 34, 36, 40, 43, 44, 47 and 54 of `docs/LESSONS.md`, and the owner's rule: **no action of yours needs to be faster than about 20 seconds**; the agent checks the files, the log and the saved conversations itself and asks you only for unhurried clicks, texts to paste (given ready to copy) and screenshots. **No screenshot file needs renaming**: send it as it is (the names below only say which step it shows). Every command is a Terminal (zsh) command on the Mac; **the agent runs every command that needs no click or `sudo`**. This test has no stop step. Looks (a tooltip, a colour) are written in the run record and left for later (lesson 34).

## How this test is built

- **A separate VS Code profile**: `/Users/ydekpo/p2k-vscode-data` and `/Users/ydekpo/p2k-vscode-ext`, and a **throw-away project** `/Users/ydekpo/p2k-test-workspace` of three small files the agent writes (`src/greet.py`, `src/math_utils.py`, `src/config.py`), with a copy of the originals in `/Users/ydekpo/p2k-originals` to compare with: **the test edits files there only, never in your real projects.** Package 0.14.0 is installed **in the test profile only**; your normal window is not touched (lesson 10). A hash of your settings file is taken before and after. VS Code **1.148.0** (the version is read in Part 0); the agent checks that the panel **Cabinet Coder** is still in the right side bar on that version.
- **The Mac's server, no setting changed**: package 0.1.15; `/health` and the engine process read before and after (lessons 40, 43). The model is the catalogue's **`coder-medium`**. Following the P2w run (the model loses the thread of a long conversation), every message is short, in a fresh conversation, and **names the file to change**: this test measures the checkpoints, not the model's memory. **Choose a moment when nothing else runs on the server.**
- **What the agent reads after each part**: the files of the throw-away project against the originals; the log lines `call=rewind ... action=... files= skipped= missing= fork=` (codes and counts only, and it checks that no path or file text is there); the saved conversations and their `<id>.checkpoints.json` files in the test profile's private storage.
- **Left out on purpose:** **Summarize from here** (not built, D-058 (3)); the bounds (100 messages, 30 days, 1 MB, 20 MB) and a record that is missing (the tests play them, `test/checkpoints.test.ts`); Undo itself (measured in P2t); Windows.

## Part 0: prepare (agent, about 4 minutes)

**Terminal: Terminal (zsh)**, run by the agent.

**You start with:** every VS Code test window quit; your normal window open, with no blue **Update** button in its title bar (lesson 1).
**You leave with:** the package 0.14.0 built, the throw-away project and its originals, the package installed in the test profile, the test window open.

```bash
pgrep -f "p2k-vscode-data" | wc -l
```

Expected: `0`.

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --version
```

Expected: `1.148.0` on the first line.

```bash
shasum -a 256 "/Users/ydekpo/Library/Application Support/Code/User/settings.json"
```

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && npm run package
```

Expected: ends with `assistant-cabinet-coder-0.14.0.vsix`.

```bash
rm -rf /Users/ydekpo/p2k-test-workspace /Users/ydekpo/p2k-originals /Users/ydekpo/p2k-vscode-data /Users/ydekpo/p2k-vscode-ext
```

```bash
mkdir -p /Users/ydekpo/p2k-test-workspace/src /Users/ydekpo/p2k-vscode-data/User /Users/ydekpo/p2k-vscode-ext && printf '{}\n' > /Users/ydekpo/p2k-vscode-data/User/settings.json
```

```bash
printf 'def greet(name):\n    return "Hello, " + name\n' > /Users/ydekpo/p2k-test-workspace/src/greet.py && printf 'def double(x):\n    return x * 2\n' > /Users/ydekpo/p2k-test-workspace/src/math_utils.py && printf 'DEBUG = False\nPORT = 8080\n' > /Users/ydekpo/p2k-test-workspace/src/config.py && cp -R /Users/ydekpo/p2k-test-workspace /Users/ydekpo/p2k-originals && ls /Users/ydekpo/p2k-originals/src
```

Expected: `config.py greet.py math_utils.py`.

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p2k-vscode-data --extensions-dir /Users/ydekpo/p2k-vscode-ext --install-extension /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder/assistant-cabinet-coder-0.14.0.vsix
```

```bash
curl -s http://127.0.0.1:1975/health | grep -o '"version":"[^"]*"\|"model_count":[0-9]*'; ps -o pid=,etime= -p "$(pgrep -f 'ollama serve' | head -1)"
```

Expected: `"version":"0.1.15"`, the model count and the engine process, kept for the end (lessons 40, 43). After your "go" (nothing else running on the server):

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p2k-vscode-data --extensions-dir /Users/ydekpo/p2k-vscode-ext --new-window /Users/ydekpo/p2k-test-workspace
```

## Part 1: three messages that change files, in Edit automatically (you, about 6 minutes)

**Terminal:** none for you.

**You start with:** the test window open.
**You leave with:** one conversation of three messages, each with an edit applied automatically, one screenshot.

1. **Make sure this is the test window (lesson 2):** its title contains `p2k-test-workspace` and the Extensions view lists only **Assistant Cabinet Coder** (version **0.14.0**). Click **Continue without Signing In** if asked, then **Yes, I trust the authors**. The status bar reads **Cabinet: connected**.
2. Open the tab **Cabinet Coder** in the right side bar, choose the model **coder-medium**, then click the mode chip and choose **Edit automatically**.
3. Paste this text in the input and press **Enter**; wait until the answer has ended:

```text
In src/greet.py, change the word Hello to Good morning. Read the file first.
```

4. Then this one; wait until the answer has ended:

```text
In src/math_utils.py, add a function triple(x) that returns x * 3, after the function double. Read the file first.
```

5. Then this one; wait until the answer has ended:

```text
Create the file src/notes.md with the single line: Checkpoint test.
```

6. **Take the screenshot `p2k-1-three.png`** of the panel (the three messages, each answer with its edit line **applied automatically**).

**Answer:** "done" and the screenshot. The agent checks the three files against the originals and the conversation's checkpoint file (three records). If a model's answer did not change its file, the agent says which message to send again.

## Part 2: (a) and (b) Rewind code to here, with a file changed since (you, about 4 minutes)

**Terminal: Terminal (zsh)**, the first command run by the agent.

**You start with:** the conversation of Part 1.
**You leave with:** `src/notes.md` removed, `src/math_utils.py` left as it is, `src/greet.py` still changed, one screenshot.

1. The agent changes `src/math_utils.py` by hand, as you would in the editor (a comment at its end):

```bash
printf '# changed by hand\n' >> /Users/ydekpo/p2k-test-workspace/src/math_utils.py && tail -2 /Users/ydekpo/p2k-test-workspace/src/math_utils.py
```

2. In the panel, move the mouse over your **second** message (the one about `src/math_utils.py`): a small button with a turning-back arrow appears at its right. Click it. A menu opens with six actions: **Fork conversation from here**, **Rewind code to here**, **Fork conversation and rewind code**, a line, **Restore conversation**, **Restore code and conversation**, **Summarize up to here**, each with a short line under its name. **Take the screenshot `p2k-2-menu.png`** of the open menu.
3. Click **Rewind code to here**. Expected: a sentence above the input and a line under the last answer that say about **Code rewound to here: 1 file removed. 1 file was left as it is because it changed since: src/math_utils.py.** The edit line of the third message's answer says **undone**; the second's does not (its file was left). **Take the screenshot `p2k-2-rewound.png`**.

**Answer:** "done" and the two screenshots. The agent checks: `src/notes.md` gone, `src/math_utils.py` unchanged since step 1 (the edit of the agent and your line both still there), `src/greet.py` still says Good morning; one log line `call=rewind ... files=1 skipped=1 missing=0 action=rewind` and no path in the log.

## Part 3: (c) a reload, then Fork conversation and rewind code (you, about 6 minutes)

**Terminal:** none for you.

**You start with:** the same conversation.
**You leave with:** `src/greet.py` back to Hello, a second conversation open, its first message back in the input, two screenshots.

1. Press **Cmd+Shift+P**, type `Developer: Reload Window` and press **Enter**. Wait until the window is back and the panel shows the conversation again (the same three messages and the line of Part 2).
2. Move the mouse over the edit line of your **first** message's answer: it still has its **Undo** arrow (**do not click it**). **Take the screenshot `p2k-3-reloaded.png`**.
3. Move the mouse over your **first** message, click its button, then click **Fork conversation and rewind code**. Expected: the panel shows a new, empty conversation, your first message's text is back in the input, and the sentence above the input says it is a new conversation forked from that message. **Take the screenshot `p2k-3-fork.png`**.
4. Click the clock icon (the saved conversations): two entries, one whose title starts with **Fork:**. Click the clock icon again to go back.

**Answer:** "done" and the two screenshots. The agent checks: `src/greet.py` back to Hello (equal to the original), `src/math_utils.py` still left as it was; the original conversation's file still holds its three messages and now a note of the rewind; the fork's file not written yet (it has no message yet: it is saved with its first message).

## Part 4: (c) the fork's model is told the truth (you, about 3 minutes)

**Terminal:** none for you.

**You start with:** the fork, with your first message's text in the input.
**You leave with:** one answer in the fork, one screenshot.

1. Replace the text in the input with this one and press **Enter**:

```text
Read src/greet.py and src/math_utils.py and tell me in two short lines what each of them holds now. Do not change anything.
```

2. When it has ended, **take the screenshot `p2k-4-fork-answer.png`**.

**Answer:** "done" and the screenshot. The agent reads the fork's saved file: the message holds the note (in the system's words: which files still hold later changes, here `src/math_utils.py`), and the answer reports Hello in `greet.py`. What the model writes is the model's (lesson 48); the test checks that the note was there.

## Part 5: (d) Restore conversation and Summarize up to here (you, about 4 minutes)

**Terminal:** none for you.

**You start with:** the fork open.
**You leave with:** the original conversation cut to two messages, then a summary marker, one screenshot.

1. Click the clock icon and open the **other** conversation (the original, without **Fork:**).
2. Move the mouse over your **third** message (about `src/notes.md`), click its button, then **Restore conversation**. Expected: the third message and its answer are gone, its text is back in the input, nothing changes in the files.
3. Clear the input (select all its text with **Cmd+A** and press **Delete**).
4. Move the mouse over your **second** message, click its button, then **Summarize up to here**. Wait until the phase line **Summarising the earlier messages** has gone (a few seconds). Expected: a line **Summarized conversation** above the second message; every message is still there.
5. **Take the screenshot `p2k-5-summary.png`**.

**Answer:** "done" and the screenshot. The agent checks: the files unchanged by this part; the original's saved file has two messages and a summary marked as asked on its last answer; the log has `action=restore` and `action=summarize`, and a `call=chat ... summary=2` line.

## Part 6: clean up (agent, about 2 minutes)

**Terminal: Terminal (zsh)**, run by the agent, after you quit the test window from its own Dock icon.

**You start with:** the test window quit (a "Device or resource busy" message later would mean it is not, lesson 6).
**You leave with:** no test process, no test folder, your settings and the server as they were.

```bash
pgrep -f "p2k-vscode-data" | wc -l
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
rm -rf /Users/ydekpo/p2k-test-workspace /Users/ydekpo/p2k-originals /Users/ydekpo/p2k-vscode-data /Users/ydekpo/p2k-vscode-ext
```

Nothing was changed on the server, so nothing is undone there.

## Walked by the agent before the run (3 December 2026)

- `npm test`: 796 tests, 795 passing (the contract guard, the expected red of D-055 (14)); `npm run lint` and `npx prettier --check .` clean; the untouchable paths unchanged.
- Against the stub and a scripted model on a real temporary project (`test/checkpoints.test.ts`): Undo after a simulated reload, every action, a file changed since, a file already put back by the editor's Undo, a missing record, two messages on one file rewound in order, a fork's independence from its original, the model's next request after each action, the menu's states, the privacy of the log and of the states, and the webview's button, menu and keyboard.
- **Not walked**, the owner's part: everything in the real editor (the hover, the menu's look, a real **Developer: Reload Window**, VS Code's own `WorkspaceEdit` when the panel puts a file back), and what a real model does with the note.

## Run record (3 December 2026, about 22:05 to 22:27, the owner and the agent)

- **Before:** `npm test` 796 tests, 795 passing (the contract guard, D-055 (14)); the lot committed on `feat/p2k-checkpoints` (`5406212`, `7851d3e`). VS Code **1.148.0**; the panel **Cabinet Coder** in the right side bar on that version (seen on every screenshot). Settings hash `b73ff1fc...11ab`; the server read at Part 0: 0.1.15, 22 models, engine process 10949; package 0.14.0 installed in the test profile only. Model `coder-medium`.
- **Part 1 (three messages):** `greet.py` changed to Good morning, `triple` added to `math_utils.py`, `src/notes.md` created; `config.py` untouched. The checkpoint file `<id>.checkpoints.json` held three records (turns 1, 3, 5; `display` and the digest before present), the conversation in format 2. **Deviation (the run, not the product):** the first message went in **Manual** (no mode line under it) and its edit was accepted with **Accept**; it was recorded like the others, so the test stood. Screenshot 1.
- **Part 2 (Rewind code to here on the second message, after the agent added a line to `math_utils.py` by hand):** the menu showed the six actions with their lines (screenshot 2); after the click `src/notes.md` was gone, `math_utils.py` was left as it was (the agent's `triple` and the hand line), `greet.py` still changed; the notice and the line under the last answer read **Code rewound to here: 1 file removed. 1 file was left as it is because it changed since: src/math_utils.py.**, the third answer's edit line **undone** (screenshot 3). Log: `call=rewind ms=108 files=1 skipped=1 missing=0 action=rewind`; no path or file text in the log.
- **Part 3 (Developer: Reload Window, then Fork conversation and rewind code on the first message):** after the reload the conversation, the note and the **Undo** arrow of the first edit were back (screenshot 4; before 0.14.0 that arrow was gone after a reload). The fork: `greet.py` equal to the original again, `math_utils.py` still left (changed since); a new empty conversation with the first message's text in the input and the sentence **This is a new conversation, forked from that message. The original is in the history.** (screenshot 5); the original kept its six turns, its greet edit marked **undone** and a second note (`back: src/greet.py`, `changed: src/math_utils.py`). Log: `files=1 skipped=1 missing=0 fork=1 action=fork_rewind`. After the reload the mode chip read **Manual**, as D-054 (16) says for a start of VS Code.
- **Part 4 (the fork's first message):** its saved file (title **Fork: In src/greet.py, ...**) holds the message with the `kept` note naming `src/math_utils.py`; the model read both files and answered right (Hello in `greet.py`; `double`, `triple` and the added line in `math_utils.py`) (screenshot 6). The original was unchanged by the fork's message.
- **Part 5 (Restore conversation on the third message, Summarize up to here on the second):** the restore cut the original to two messages, its text back in the input, the files unchanged, `action=restore`, no note (that message's edit had already been undone); its checkpoint file kept only the second message's record. The owner first opened the menu of the first message, where **Summarize up to here** was greyed with **Nothing before this message is left to summarize.** (screenshot 7, as designed), then of the second: **Summarized conversation** above the second message, every message still shown (screenshot 8); the summary (821 characters, `turns` 2, `asked`) on the last answer, the first message kept in the file; log `call=chat status=200 ... prompt_tokens=433 ... summary=2` and `call=rewind ... action=summarize`.
- **Part 6:** no test process left, the settings hash the same, the test folders removed. **The server changed during the test** (lessons 40, 43): `/health` read 0.1.17 at the end (0.1.15 at Part 0), engine process 78526 (started 18:04), 22 models. The owner confirmed that the server project worked on the server all day (its `develop`: lot 60, Mac package 0.1.17, merged at 18:21; the Windows archives at 21:28). Every request of the test succeeded, and what the test proves (the records, the rewind, the fork, the restore, the reload) runs in the extension and on the disk, not on the server; the one model-dependent result (Part 4's answer) is the model's. Nothing was changed on the server by this test.
- **Verdict on the lot's aim:** every action worked in the real editor, after a reload too; a file changed since was never overwritten and was named; the model of a fork was told the truth about the files; nothing of the files reached the log.
- **For later (not fixed in this lot, lesson 34):** the fold of a summary the user asked for keeps the automatic summary's title ("summarised to fit the model's window") and the closing line counts it as "1 summary"; a title of its own for an asked summary is a small display change for a later lot.
