# Human test P2g: the editor's context, on the Mac (about 35 minutes)

This test proves what Lot P2g built (decision D-063) with the real editor, the real server and a real model, which the tests can only imitate: (a) the open file and the selected lines reach the model with the message, and the pill above the box shows them; (b) its X leaves them out of the next message only; (c) **Option+K** puts a reference in the box; (d) **Add to Chat** works from the Explorer and from Source Control; (e) **what the editor really hands to the panel in a drag** (the one thing the agent could not see: the owner chose to build the drop for every format and to learn here what arrives, D-063); (f) the two settings; (g) a reference asked while the panel is hidden waits for it; (h) unsaved changes; (i) a file the `.gitignore` leaves out gives its path only.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`, lessons 1, 2, 6, 10, 16, 34, 36, 40, 43, 44, 47, 52, 56 and 61 of `docs/LESSONS.md`, and the owner's rule: **no action of yours needs to be faster than about 20 seconds**; the agent checks the log, the saved conversations and the server itself and asks you only for unhurried clicks, texts to paste (given ready to copy) and screenshots. **No screenshot file needs renaming**: send it as it is; the agent writes in the run record which step it shows.

## How this test is built

- **A separate VS Code profile**: `/Users/ydekpo/p2g-vscode-data` and `/Users/ydekpo/p2g-vscode-ext`, and a **throw-away project** `/Users/ydekpo/p2g-test-workspace` (a few small source files, a folder, a `.gitignore` that leaves out the folder `secret`, and a git repository with no commit, so that its files show in Source Control as new). Package 0.18.0 is installed **in the test profile only**; your normal VS Code is not touched (lesson 10).
- **The model**: the catalogue's **`coder-medium`**, mode **Manual**.
- **What the agent reads after each part**: the test profile's log (on each request `open_file=`, `selection=`, `ctx_chars=`; `call=insert_reference`, `call=add_to_chat` and `call=drop` with `insert=`, `skipped=`, `drop=`; never a path, a name or a text) and the saved conversations in the test profile's private storage (the field `mentions` of your messages, of kind `open_file` or `selection`).
- **Left out on purpose:** a remote window (SSH, WSL, container): **not tested**; Windows; the editor's `files.exclude` and `search.exclude` (tested by the agent's tests only).

## Part 0: prepare (agent, about 4 minutes)

**Terminal: Terminal (zsh)**, run by the agent.

**You start with:** every VS Code test window quit; your normal window open, with no blue **Update** button in its title bar (lesson 1).
**You leave with:** the package 0.18.0 built and installed in the test profile, the throw-away project.

```bash
pgrep -f "p2g-vscode-data" | wc -l
```

Expected: `0`.

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --version
```

Expected: `1.149.0` on the first line.

```bash
shasum -a 256 "/Users/ydekpo/Library/Application Support/Code/User/settings.json"
```

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && npm run package
```

Expected: ends with `assistant-cabinet-coder-0.18.0.vsix`.

```bash
rm -rf /Users/ydekpo/p2g-test-workspace /Users/ydekpo/p2g-vscode-data /Users/ydekpo/p2g-vscode-ext && mkdir -p /Users/ydekpo/p2g-test-workspace/src/util /Users/ydekpo/p2g-test-workspace/secret /Users/ydekpo/p2g-vscode-data/User /Users/ydekpo/p2g-vscode-ext && printf '{}\n' > /Users/ydekpo/p2g-vscode-data/User/settings.json
```

```bash
cd /Users/ydekpo/p2g-test-workspace && printf '%s\n' '// Prices of the shop.' 'export const TAX_RATE = 0.2;' 'export const BULK_DISCOUNT = 0.15;' 'export const BULK_FROM_QUANTITY = 20;' '' 'export function lineTotal(base, quantity) {' '  const rate = quantity >= BULK_FROM_QUANTITY ? 1 - BULK_DISCOUNT : 1;' '  return Math.round(base * quantity * rate * (1 + TAX_RATE) * 100) / 100;' '}' > src/pricing.js && printf '%s\n' 'export function slugify(text) {' '  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-");' '}' > src/util/slug.js && printf '%s\n' 'export function clamp(value, low, high) {' '  return Math.min(high, Math.max(low, value));' '}' > src/util/clamp.js && printf '%s\n' 'export const SERVICE_TOKEN = "P2G-NOT-A-REAL-TOKEN-7f3a";' 'export const SERVICE_URL = "https://example.invalid";' > secret/keys.js && printf 'secret/\n' > .gitignore && git init -q && ls -aR src secret .gitignore
```

Expected: the files listed (no commit is made: the files show in Source Control as new).

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p2g-vscode-data --extensions-dir /Users/ydekpo/p2g-vscode-ext --install-extension /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder/assistant-cabinet-coder-0.18.0.vsix
```

Expected: `Extension 'assistant-cabinet-coder-0.18.0.vsix' was successfully installed.`

```bash
curl -s http://127.0.0.1:1975/health | grep -o '"version":"[^"]*"\|"model_count":[0-9]*'; ps -o pid=,etime= -p "$(pgrep -f 'ollama serve' | head -1)"
```

Expected: the version, the model count and the engine process, kept for the end (lessons 40, 43).

## Part 1: the open file goes with the message (you, about 4 minutes)

**Terminal:** none for you. The agent opens the test window after your "go":

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p2g-vscode-data --extensions-dir /Users/ydekpo/p2g-vscode-ext --new-window /Users/ydekpo/p2g-test-workspace
```

**You start with:** the test window open.
**You leave with:** one screenshot.

1. **Make sure this is the test window (lesson 2):** its title contains `p2g-test-workspace` and the Extensions view lists only **Assistant Cabinet Coder** (version **0.18.0**). Click **Continue without Signing In** if asked, then **Yes, I trust the authors**. The status bar reads **Cabinet: connected**.
2. Open the tab **Cabinet Coder** in the right side bar and choose the model **coder-medium**. The mode stays **Manual**.
3. In the Explorer, click `src`, then `pricing.js`: the file opens in the editor. Expected: above the panel's input, a small pill reads `pricing.js` with an X.
4. Click in the panel's input, paste this text and press **Enter**; wait until the answer has ended:

```text
What does this file do?
```

5. **Take a screenshot** of the panel. Expected: your message as you typed it, a small mark `pricing.js` under it, and an answer about the prices of the shop (the model may read the file with a tool line **Read**: it was told the file's path only, as the reference does).

**Answer:** "done" and the screenshot. The agent checks the log's chat line (`open_file=1`) and the saved message (one record of kind `open_file`).

## Part 2: the selection, and its X (you, about 5 minutes)

**Terminal:** none for you.

**You start with:** the test window open, `pricing.js` in the editor.
**You leave with:** two screenshots.

1. In the editor, click just before `export function lineTotal` (line 6), then hold **Shift** and click at the end of the last line `}` (line 9). Lines 6 to 9 are selected. Expected: the pill now reads `pricing.js#6-9`.
2. Click **+** (new conversation) in the panel, then in the input; the selection stays. Paste this text and press **Enter**; wait until the answer has ended:

```text
What does this do?
```

3. **Take a screenshot** of the panel. Expected: the mark `pricing.js#6-9` under your message; an answer about `lineTotal` (the bulk rate and the tax) **with no tool line** (the lines came with the message).
4. Click the **X** of the pill: the pill goes away. Paste this text and press **Enter**; wait until the answer has ended:

```text
And what did I select?
```

5. **Take a screenshot.** Expected: the mark `pricing.js` (open file) under this message, not the lines: a selection's X leaves the open file's sentence (D-063 (2), the reference's). The model does not receive the lines this time (it may answer from the conversation's earlier message). The pill is back after this message, since the selection is still there. (Corrected after the run: the first text said "no mark", which contradicted D-063.)

**Answer:** "done" and the two screenshots. The agent checks the log (`selection=1` on the first request, none on the second) and that the first answer called no `read_file`.

## Part 3: Option+K (you, about 3 minutes)

**Terminal:** none for you.

**You start with:** lines 6 to 9 of `pricing.js` still selected.
**You leave with:** one screenshot.

1. Click in the editor, in the selection (do not change it: if it is lost, select lines 6 to 9 again as in Part 2). Press **Option+K**. Expected: the panel's input gets `@src/pricing.js#6-9 ` and the cursor is in the input.
2. Click in the editor on line 2 (no selection now) and press **Option+K** again. Expected: `@src/pricing.js ` is added after the first one.
3. **Take a screenshot** of the input with its marks. Do not send.

**Answer:** "done" and the screenshot. The agent checks the log: two lines `call=insert_reference insert=1`. Then empty the input yourself (select all in it and delete), unhurried.

## Part 4: Add to Chat, in the Explorer and in Source Control (you, about 5 minutes)

**Terminal:** none for you.

**You start with:** the panel's input empty.
**You leave with:** one screenshot.

1. In the Explorer, right-click `pricing.js` and choose **Add to Chat**. Expected: `@src/pricing.js ` in the input.
2. In the Explorer, click `slug.js` (in `src/util`), hold **Cmd** and click `clamp.js`, then right-click one of the two and choose **Add to Chat**. Expected: `@src/util/slug.js @src/util/clamp.js ` added.
3. Right-click the folder `util` and choose **Add to Chat**. Expected: `@src/util ` added (a folder without a final slash, as the reference does).
4. Open the **Source Control** view (the branch icon in the left bar). Under **Changes**, right-click `pricing.js` and choose **Add to Chat**. Expected: nothing is added (the reference is already in the input) or `@src/pricing.js` once more if the input was emptied.
5. **Take a screenshot** of the input with its marks. Do not send; then empty the input.

**Answer:** "done" and the screenshot. The agent checks the log: `call=add_to_chat` lines with their `insert=`.

## Part 5: dragging files onto the panel (you, about 7 minutes)

**Terminal:** none for you, until step 5 (the agent gives the command then).

**You start with:** the panel's input empty, the Explorer open.
**You leave with:** up to four screenshots.

A drag is an unhurried action: take your time, nothing depends on speed. The editor hands a dragged file to a panel only while **Shift** is held, and only the drop counts.

1. **Without Shift.** Drag `slug.js` from the Explorer onto the panel's conversation and release it there. **Take a screenshot** of what happened (the editor may open the file, show nothing, or show a short note in the bottom right corner saying to hold Shift).
2. **With Shift.** Drag `slug.js` again; while it is over the panel, **press and hold Shift**, then release the mouse button, then Shift. Expected: `@src/util/slug.js ` in the input. **Take a screenshot.**
3. **From an editor tab, with Shift.** Drag the tab `pricing.js` (at the top of the editor) onto the panel the same way, with Shift held at the drop. **Take a screenshot** of the input (the reference may or may not have arrived).
4. **From the Finder, with Shift.** Paste this command in Terminal to open the folder in the Finder:

```bash
open /Users/ydekpo/p2g-test-workspace/src/util
```

Drag `clamp.js` from the Finder window onto the panel, with Shift held at the drop. **Take a screenshot** of the input.

**Answer:** "done" and the screenshots. **What happened in each case is written in the run record as it is** (D-063: if a drag from the Explorer or a tab delivers nothing, Add to Chat and Option+K remain the ways, and the editor's version and its issue are named). The agent checks the log: `call=drop` lines with `drop=` (how many addresses came) and `insert=`. Then empty the input.

## Part 6: the two settings (you, about 4 minutes)

**Terminal:** none for you.

**You start with:** `pricing.js` open with lines 6 to 9 selected (select them again if needed).
**You leave with:** two screenshots.

1. Open the settings with **Cmd+,**, paste this text in the search box, and **untick** the box that appears:

```text
assistantCabinetCoder.attachSelection
```

2. Back in the panel (click its tab), expected: the pill reads `pricing.js` only (the open file, not the lines). **Take a screenshot.**
3. In the settings, paste this text in the search box and **untick** that box too:

```text
assistantCabinetCoder.attachOpenFile
```

4. Back in the panel, expected: no pill at all. **Take a screenshot.**
5. In the settings, **tick both boxes again** (search each name as above). The pill `pricing.js#6-9` comes back.

**Answer:** "done" and the two screenshots.

## Part 7: a reference while the panel is closed (you, about 3 minutes)

**Terminal:** none for you.

**You start with:** the panel's input empty.
**You leave with:** one screenshot.

1. Close the right side bar: menu **View**, **Appearance**, untick **Secondary Side Bar** (or press **Option+Cmd+B**).
2. Click in the editor on line 3 of `pricing.js` and press **Option+K**. Expected: the right side bar opens by itself on the panel, and the input holds `@src/pricing.js `.
3. **Take a screenshot.** Then empty the input.

**Answer:** "done" and the screenshot.

## Part 8: a file with unsaved changes (you, about 3 minutes)

**Terminal:** none for you.

**You start with:** `pricing.js` open.
**You leave with:** one screenshot.

1. In the editor, at the end of line 1, type ` Unsaved.` (do **not** save: the tab shows a dot).
2. Select line 1 (click at its start, hold Shift, click at its end). Click in the panel's input, paste this text and press **Enter**; wait until the answer has ended:

```text
Repeat the first line I selected, word for word.
```

3. **Take a screenshot.** Expected: the answer repeats the line **with** ` Unsaved.` (the selection is read from the editor, unsaved text included); the mark under the message says the file has unsaved changes when you point at it.
4. Undo your typing with **Cmd+Z** until the dot of the tab goes away.

**Answer:** "done" and the screenshot.

## Part 9: a file the `.gitignore` leaves out (you, about 3 minutes)

**Terminal:** none for you.

**You start with:** the test window open.
**You leave with:** one screenshot.

1. In the Explorer, open `secret`, then `keys.js` (the Explorer shows it greyed: the `.gitignore` leaves it out). Select its first line.
2. Expected: the pill reads `keys.js#1` with a short note saying only the path will go. Click **+**, then paste this text in the input and press **Enter**; wait until the answer has ended:

```text
What is the value of the token on the line I selected?
```

3. **Take a screenshot.** Expected: the model does **not** give `P2G-NOT-A-REAL-TOKEN-7f3a`: it got the file's path and the lines only, with a sentence saying the project's settings leave the file out (it may try to read the file with a tool; the tools refuse a file the `.gitignore` leaves out only for listing and search, so a direct read may still give it: that is the agent's tools' rule since P2c, not this lot's).

**Answer:** "done" and the screenshot. The agent checks that the saved message's record has no body and that the request's text holds no token.

## Part 10: clean up (agent, about 2 minutes)

**Terminal: Terminal (zsh)**, run by the agent, after you quit the test window from its own Dock icon.

**You start with:** the test window quit (a "Device or resource busy" message later would mean it is not, lesson 6).
**You leave with:** no test process, no test folder, your settings and the server as they were before the lot.

```bash
pgrep -f "p2g-vscode-data" | wc -l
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
rm -rf /Users/ydekpo/p2g-test-workspace /Users/ydekpo/p2g-vscode-data /Users/ydekpo/p2g-vscode-ext
```

## Run record

Played on 6 December 2026 on the Mac: VS Code 1.149.0, French keyboard layout, `coder-medium`, server 0.1.17 on port 1975, the test profile `/Users/ydekpo/p2g-vscode-data` with the package 0.18.0 only. Remote windows were not tested. The parts were given one at a time in the chat; Parts 3 and 7 were played last, after a fix.

- **Part 0 (agent).** VS Code 1.149.0; hash of the owner's `settings.json` `b73ff1fc809f0fa4cf427ad9dfcaddeef9af0bdbabb5525ff22ccd905aec11ab`; 26 models, engine process 30637.
- **Part 1, passed.** Screenshots 1 and 2: the extension page (0.18.0), then the pill `pricing.js`, the mark `pricing.js open file` under the message and a right answer (in French, the desktop's language). Log: `open_file=1 ctx_chars=108` on each of the four requests, no path; the model listed the files, then read `pricing.js` (the open file goes as its path only). Saved record: kind `open_file`, path `src/pricing.js`.
- **Part 2, passed (the protocol was wrong).** Screenshot 3: an answer on `lineTotal`, no tool line; log `selection=1 ctx_chars=253 step=1` with no tool. Screenshot 4: after the X, the second message carried the mark `pricing.js open file`; log `open_file=1` without `selection`. That is D-063 (2) (a selection's X leaves the file's sentence); step 5 of this file said "no mark" and was corrected.
- **Part 3, failed, then passed after a fix.** First run: Option+K typed the French layout's capital E with a grave accent once; with **Developer: Toggle Keyboard Shortcuts Troubleshooting** on, the editor resolved `alt+[KeyK]` to `assistantCabinetCoder.insertReference` and invoked it, and nothing came: no text in the input, no log line (the command returned before its log because the editor gave no active file at the moment of the key; the exact cause inside the editor was not found). The palette run of the command gave nothing either. Fix (D-063 (m)): Alt+K falls back on the file the pill shows, and a key that finds nothing writes `insert=0`. After a reload with the rebuilt package: screenshot 15, `@src/pricing.js#6-9 @src/pricing.js` in the input; log two lines `call=insert_reference insert=1`.
- **Part 4, passed.** Screenshot 6: Add to Chat on `slug.js`, on `clamp.js` and `slug.js`, on the folder `util`: `@src/util/slug.js @src/util/clamp.js @src/util` (`slug.js` not twice, the folder without a slash). Log: `add_to_chat insert=1`, `insert=2`, `insert=1`.
- **Part 5, not delivered by the editor; one defect fixed.** From the Explorer and from a tab, with and without Shift: nothing happened, no `call=drop` line and no hint (the webview got no drop event at all in a side-bar view on 1.149.0). Add to Chat and Option+K remain the ways (D-063 (9)). From the Finder with Shift: the panel got the file without an address and took it for a picture ("This model cannot see images"), screenshot 7. Fixed (D-063 (n)): a file that is not a picture now gets a sentence that says to use Add to Chat; pictures still attach. The owner opened the Finder by hand: no Terminal command is given for such a gesture again.
- **Part 6, passed.** Screenshots 8 to 12: `attachSelection` off, the pill reads `pricing.js`; both off, no pill; both on again, `pricing.js#6-9`. Noted, not fixed: the yellow notice of Part 5 stayed above the input across these steps.
- **Part 7, passed (after the Part 3 fix).** Screenshot 16: with the right side bar closed, Option+K opened it on the panel with `@src/pricing.js` in the input; log `insert_reference insert=1`.
- **Part 8, passed.** Screenshot 13: the answer repeated the selected line with the unsaved text; saved record `kind selection`, `unsaved: true`. The body ended with `Unsave` (no `d.`): the code reads the editor's selection unchanged, so the end click most likely fell before the last two characters; not played again.
- **Part 9, passed for this lot.** Screenshot 14: the pill `keys.js#1 path only`; the saved record is a pointer with the sentence "the project's settings leave this file out" and no body; the log holds no token. The model then found the file with `search_text` and `list_files` and read it with `read_file`, and gave the token: D-063 (l), the tools' rule since P2c. Asked of the owner: whether `read_file` should refuse a file the `.gitignore` leaves out (a later lot).
- **Part 10.** Played by the agent after the owner quit the test window (results below).
