# Human test P4e: conversation tabs, on the Mac (about 30 minutes)

This test proves what Lot P4e built (decision D-069) in the real VS Code. The tests can only imitate the editor and the page.

- **Against the stub** (parts 1 to 3):
  - (a) **New** twice: three tabs, each with its own conversation;
  - (b) a double click on a tab and a title of your own, seen in the tab and in History;
  - (c) a tab closed, found in History, opened again in a tab;
  - (d) **one tab works at a time**: a change asked in a second tab while the first one answers waits its turn, then goes by itself while you look at the first tab; its tab is marked and its diff opens when you show it;
  - (e) a reload of the window: the tabs, their order, the tab shown and the title come back;
  - (f) a tab closed while its answer runs: the editor asks, then stops and closes.
- **On the Mac's server, `coder-medium`** (part 4): two tabs, one real question each, sent while the other works; they take turns.
- **Measured by the agent from the log and the stub's console** (lesson 38): the `call=tab` lines (an action and `tabs=`, never a title), `call=queue`, and the requests the stub or the server received, one at a time.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`, lessons 1, 2, 6, 10, 15, 16, 18, 22, 26, 36, 44, 47, 56, 64, 66 and 70 of `docs/LESSONS.md`, and the owner's rule: **no action of yours needs to be faster than about 20 seconds**. The stub's long answer lasts about a minute, and each part asks for at most two actions inside it. The agent checks the log, the stub's console and the files itself, and asks you only for unhurried clicks, texts to paste (given ready to copy) and screenshots. **No screenshot file needs renaming**: send it as it is; the agent writes in the run record which step it shows.

## How this test is built

- **A separate VS Code profile.**
  - Folders: `/Users/ydekpo/p4e-vscode-data` and `/Users/ydekpo/p4e-vscode-ext`.
  - A **throw-away project**, `/Users/ydekpo/p4e-test-workspace`, with `src/notes.txt` (three short lines), `src/price.ts` (a function that computes a price with its tax) and `src/cart.ts` (which calls it), written by the agent.
  - Package 0.22.0 is installed **in the test profile only**; your normal VS Code is not touched (lesson 10).
- **The stub** on `127.0.0.1:8099`, started and stopped by the agent; the test profile's own settings point at it (`assistantCabinetCoder.serverUrl`). Its long answer (`[stub:long]`) lasts about 60 seconds; `[stub:markup]` answers at once; `[stub:agent-edit:src/notes.txt]` reads the file, then proposes to change its first line.
- **Part 4 uses the Mac's own server**, found by discovery once the agent has removed the `serverUrl` line.
- **What the agent reads after each part:** the test profile's log (`call=tab`, `call=queue`, `call=chat`; never a text or a title) and the stub's console (one line per request).
- **Left out on purpose** (tested by the agent's tests only, `test/tabs.test.ts` and `test/webview-tabs.test.ts`): the keyboard on the strip (arrows, Enter, Delete, F2), the ceiling of 8 tabs, a fork opened in a new tab, a delete from History of a conversation open in a tab, a message with pictures that waits for another tab.

## Part 0: prepare (agent, about 4 minutes)

**Terminal: Terminal (zsh)**, run by the agent.

**You start with:** every VS Code test window quit; your normal window open, with no blue **Update** button in its title bar (lesson 1).
**You leave with:** the package 0.22.0 built and installed in the test profile, the throw-away project, the stub running.

```bash
pgrep -f "p4e-vscode-data" | wc -l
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

Expected: ends with `assistant-cabinet-coder-0.22.0.vsix`.

```bash
rm -rf /Users/ydekpo/p4e-test-workspace /Users/ydekpo/p4e-vscode-data /Users/ydekpo/p4e-vscode-ext && mkdir -p /Users/ydekpo/p4e-test-workspace/src /Users/ydekpo/p4e-vscode-data/User /Users/ydekpo/p4e-vscode-ext && printf '{}\n' > /Users/ydekpo/p4e-vscode-data/User/settings.json
```

The agent writes `src/notes.txt`, `src/price.ts` and `src/cart.ts` with its file-writing tool, then:

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p4e-vscode-data --extensions-dir /Users/ydekpo/p4e-vscode-ext --install-extension /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder/assistant-cabinet-coder-0.22.0.vsix
```

Expected: `Extension 'assistant-cabinet-coder-0.22.0.vsix' was successfully installed.`

The agent starts the stub in the background, with its console in a file it reads, and writes into the test profile's settings (with its file-writing tool) the line `"assistantCabinetCoder.serverUrl": "http://127.0.0.1:8099"`:

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && node out/test/stub-gateway/run.js --port 8099
```

Expected: `Stub gateway listening on http://127.0.0.1:8099 (mode: ok).`

## Part 1: three tabs, a title of your own, a tab closed and opened again (you, about 6 minutes)

**Terminal:** none for you. The agent opens the test window after your "go":

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p4e-vscode-data --extensions-dir /Users/ydekpo/p4e-vscode-ext --new-window /Users/ydekpo/p4e-test-workspace
```

**You start with:** the test window open.
**You leave with:** three screenshots.

1. **Make sure this is the test window (lesson 2).** Its title contains `p4e-test-workspace`; the Extensions view lists only **Assistant Cabinet Coder** (version **0.22.0**). Click **Continue without Signing In** if asked, then **Yes, I trust the authors**. The status bar reads **Cabinet: connected**.
2. Open the tab **Cabinet Coder** in the right side bar. Choose the model **`cabinet-code`**. At the top of the panel, one tab reads **New conversation**.
3. **(a)** Paste and send:

```text
[stub:markup] First tab
```

4. Click **+** (a second tab opens). Paste and send:

```text
[stub:markup] Second tab
```

5. Click **+** again. Paste and send:

```text
[stub:markup] Third tab
```

6. **Take a screenshot** of the panel: three tabs, the third shown.
7. **(b)** Double click the name of the **second** tab: it becomes a box. Select its text, paste the title below, then press **Enter**:

```text
Release notes
```

8. Click the clock icon (**History**). **Take a screenshot**: **Release notes** is in the list, and the three conversations are marked as open in a tab. Click the clock icon again to leave History.
9. **(c)** Click the cross of the **third** tab: it closes. Click the clock icon, then click **[stub:markup] Third tab** in the list: it opens again in a tab. **Take a screenshot**.

Expected: the agent reads `call=tab ... action=new tabs=2`, `action=new tabs=3`, `action=retitle`, `action=close tabs=2`, `action=open tabs=3`, never a title.

**Answer:** "done" and the three screenshots.

## Part 2: one tab works at a time; a change waits in a tab not shown (you, about 5 minutes)

**You start with:** Part 1 done; three tabs open.
**You leave with:** two screenshots.

1. Click the **first** tab (**[stub:markup] First tab**). Paste and send (the answer then runs for about a minute):

```text
[stub:long]
```

2. **(d)** Within that minute, without hurry: click the **second** tab (**Release notes**), paste the text below and press **Enter**. A line in the panel says that another tab is working and names it; your message waits above the box.

```text
[stub:agent-edit:src/notes.txt] Add a word to the first line
```

3. Then click the **first** tab again and stay there. When its answer has ended (about a minute after step 1), wait ten more seconds, then **take a screenshot** of the panel and of the side bar's tabs: the second tab is marked (a blue dot: a change waits for you). The agent notes from the screenshot whether VS Code draws the **1** on the panel's icon while the panel is open.
4. Click the **second** tab. The diff of `src/notes.txt` opens in the editor. **Take a screenshot**. Click **Accept** in the panel.

Expected: in the stub's console, the request of the second tab starts only after the first tab's long answer ended, never beside it. The agent reads `call=queue ms=0 queued=1`, then the edit applied in `src/notes.txt`. If you were still on the second tab when the first answer ended, the diff opened at once: say so, the part still counts for the turn-taking.

**Answer:** "done" and the two screenshots.

## Part 3: a reload, then a tab closed while it works (you, about 5 minutes)

**You start with:** Part 2 done.
**You leave with:** two screenshots.

1. **(e)** Open the Command Palette (**Cmd+Shift+P**), type `Reload Window` and choose **Developer: Reload Window**. Open the tab **Cabinet Coder** again if it is not shown.
2. **Take a screenshot** of the panel: the same three tabs, in the same order, with **Release notes** shown.
3. **(f)** Click the **third** tab. Paste and send (it answers for about a minute):

```text
[stub:long]
```

4. When some words have appeared, click the cross of that third tab. The editor asks whether to stop its answer and close the tab. **Take a screenshot** of that question, then click **Stop and Close**.

Expected: the tab closes; two tabs remain. The agent reads `call=tab ... action=restore tabs=3` after the reload, then `action=close tabs=2`, and in the stub's console the long answer cut before its end; the conversation's file keeps the words received, marked stopped.

**Answer:** "done" and the two screenshots.

## Part 4: two tabs on `coder-medium`, taking turns (you, about 8 minutes)

**Before this part, about the desktop application:** the server is shared with it.

- This part **loads `coder-medium`** (about 13 GB) if it is not loaded yet.
- The Mac keeps at most two models loaded, so this may push out the model the desktop application uses and make its next answer slow. An editor answer at the same time as a desktop one slows both.

Say "go" when the desktop application is not answering.

**Terminal: Terminal (zsh)**, run by the agent first: it stops the stub, removes the `serverUrl` line from the test profile's settings, and checks the server:

```bash
curl -s http://127.0.0.1:1975/health | grep -o '"version":"[^"]*"\|"model_count":[0-9]*\|"default_model_alias":"[^"]*"'
```

The status bar reads **Cabinet: connected** again within a few seconds (the Mac's server, found by discovery).

**You start with:** Part 3 done; the agent's "ready".
**You leave with:** two screenshots.

1. Click **+**. Choose the model **`coder-medium`**. Paste and send:

```text
Read src/price.ts and tell me in two sentences what it computes.
```

2. Click **+** again (the first tab keeps working). Check that the model is **`coder-medium`**. Paste and send:

```text
Which file of this project calls a function of src/price.ts? Give the file and the line.
```

A line says that another tab is working; the message waits its turn.

3. Wait until both answers have ended (one, then the other; a few minutes when the model must load first). **Take a screenshot** of each of the two tabs.

Expected: the first answer says that `src/price.ts` computes a price with its tax; the second names `src/cart.ts` and its line. The agent reads in the log the two answers' `call=chat` lines one after the other, never overlapping, and `call=queue ms=0 queued=1` between them.

**Answer:** "done" and the two screenshots.

## Part 5: clean up (agent, about 2 minutes)

**Terminal: Terminal (zsh)**, run by the agent, after you quit the test window from its own Dock icon.

**You start with:** the test window quit (a "Device or resource busy" message later would mean it is not, lesson 6).
**You leave with:** no test process, no stub, no test folder; your settings as they were.

```bash
pgrep -f "p4e-vscode-data" | wc -l; lsof -nP -iTCP:8099 -sTCP:LISTEN | wc -l
```

Expected: `0` and `0`.

```bash
shasum -a 256 "/Users/ydekpo/Library/Application Support/Code/User/settings.json"
```

Expected: the same hash as in Part 0.

```bash
rm -rf /Users/ydekpo/p4e-test-workspace /Users/ydekpo/p4e-vscode-data /Users/ydekpo/p4e-vscode-ext
```

## Run record

**9 and 11 December 2026, on the Mac, package 0.22.0 (47 files, 292.02 KB), VS Code 1.149.1; Parts 1 to 3 against the stub, Part 4 against the Mac's server 0.1.19. Verdict: passed, with one cosmetic observation (the tab strip's scroll bar).**

- **Part 0.** The agent built and installed the package in a test profile, wrote the three-file project (`src/notes.txt`, `src/price.ts`, `src/cart.ts`), started the stub on port 8099 and noted the user settings' hash (`b73ff1fc809f0fa4cf427ad9dfcaddeef9af0bdbabb5525ff22ccd905aec11ab`).
- **Part 1, three tabs, a title, close and reopen** (seven screenshots, the owner sent more than asked so each step could be checked).
  - Screenshot 1: three tabs named after their first messages, the third shown with its answer. The log: `action=new tabs=2`, `action=new tabs=3`, three `call=chat` and the stub's `chat#1` to `chat#3`.
  - Screenshots 2 and 3: a double click on the second tab, not shown, selected it and opened the rename box in place with the name selected (the bug fixed during the lot, lesson 73, did not come back); "Release notes" kept after Enter. The log: `action=select`, then `action=retitle`. The title never reached the log (searched: no line holds "Release" or "notes").
  - Screenshot 4: History lists the three conversations, a blue mark under each one open in a tab, the newest first.
  - Screenshots 5 and 6: the third tab's cross closed it (no question: it was not working); **Release notes**, its left neighbour, shown; History keeps "[stub:markup] Third tab" without the mark. The log: `action=close tabs=2`.
  - Screenshot 7: a click on it in History opened it again in a tab with its answer, placed right of the tab shown (the owner had clicked **First tab** first, so the order became First tab, Third tab, Release notes; a new tab goes beside the tab shown, as a browser's). The log: `action=select`, `action=open tabs=3`.
- **Part 2, one tab works at a time; a change waits in a tab not shown** (four screenshots).
  - `[stub:long]` sent in **First tab** at 17:53:54. In **Release notes**, `[stub:agent-edit:src/notes.txt] Add a word to the first line` sent at 17:54:06: the line "Another tab is working ([stub:markup] First tab): this message is queued and goes by itself when it ends." and the message in the queue's line with Edit, Remove and Send now (screenshot 8); the first tab's working mark beside its name. The log: `call=queue ms=0 queued=1`.
  - Back on **First tab**: its answer ended at 17:54:54 (`ms=60291`); the queued message went **in the same second, after it** (the stub's `chat#4` ended at 17:54:54, `chat#5` started after it; never beside it). Screenshot 9: **Release notes** carries the blue mark and the panel's **Cabinet Coder** tab shows the badge **1** while the panel is open (VS Code draws it there too).
  - Screenshot 10: on **Release notes**, the read and the proposed edit waiting ("Waiting for your decision (52 s)"); the editor opened the diff (the status bar shows a text editor). Screenshot 11: **Accept**, "accepted", the stub's closing answer. The log: `call=tool tool=propose_edit outcome=accepted problems=0 errors=0`. `src/notes.txt`'s first line became "Shopping list for the week [edited by the stub]".
- **Part 3, a reload, then a tab closed while it works** (two screenshots; the owner ran it on 11 December 2026, the test window left open between).
  - Developer: Reload Window. Screenshot 12: the same three tabs in the same order, **Release notes** shown with its conversation and its accepted edit. The log of the new extension host: `call=tab action=restore tabs=3`.
  - `[stub:long]` sent in **Release notes**; after about 25 s its cross clicked. Screenshot 13: the modal "This conversation is still working. Stop its answer and close the tab?" with **Cancel** and **Stop and Close**. **Stop and Close**: the log `call=chat ... ms=40496 code=cancelled`, then `action=close tabs=2`; the stub's `chat#8` ended `complete=false`. The conversation's file keeps the last answer (163 words received), `state` `stopped`, `stoppedWhile` `answering`.
- **Part 4, two tabs on `coder-medium`** (two screenshots). The owner said "go" after the desktop warning; the agent stopped the stub, removed the test profile's `serverUrl` (the extension found the Mac's server by discovery: `call=models status=200`, `call=health status=200`, `call=agents roles=2`) and read `/health`: version 0.1.19, 27 models, default alias `cabinet-small`.
  - Tab 1, "Read src/price.ts and tell me in two sentences what it computes.": one `read_file`, then the answer (screenshot 14): the file computes an item's price with its tax, rounded to the cent, and quotes the formula. Ended at 09:13:17 (model already loaded: `first_ms=3532` at the first step).
  - Tab 2, "Which file of this project calls a function of src/price.ts? Give the file and the line.": `outline`, `read_file`, `search_text`, then the answer (screenshot 15): `src/cart.ts` calls `priceWithTax` at line 12. Right.
  - **The turn-taking was not exercised on the real server:** the first answer ended in under 5 s, before the owner sent the second message (09:13:49), so nothing was queued; the two answers did not overlap. The turn-taking is the extension's own and does not depend on the server; Part 2 showed it.
  - The answers came in French: the desktop application's locale (`lang=fr`, D-061), as designed.
  - **Observation, cosmetic, not fixed** (the owner's rule: no test time on cosmetics): with four tabs the strip does not fit the panel's width and shows a horizontal scroll bar under the tabs, the first tab scrolled out of sight. To look at in a later lot (a thinner bar, or the overflow shown as a menu).
- **Part 5, cleanup.** The owner quit the test window; no `p4e-vscode-data` process and nothing on port 8099; the user settings' hash unchanged (`b73ff1fc809f0fa4cf427ad9dfcaddeef9af0bdbabb5525ff22ccd905aec11ab`); the three test folders removed.
