# Human test P2f: file references with `@`, on the Mac (about 30 minutes)

This test proves what Lot P2f built (decision D-062) with the real editor, the real server and a real model, which the tests can only imitate: (a) the `@` menu lists the project's files and folders and its first answer comes fast enough, measured by the editor's own file search (the one number the agent could not measure, D-062 (3)); (b) a file picked from the menu reaches the model with the message, so the answer needs no `read_file` step; (c) lines, a folder and a file too large for the window behave as designed; (d) an e-mail address, a package scope and a path that does not exist stay plain text; (e) an image and a PDF; (f) after a reload the marks and the conversation are back, and a fork keeps them; (g) a `.env` file typed in full is read, as the reference reads it, and the menu never lists it.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`, lessons 1, 2, 6, 10, 16, 34, 36, 40, 43, 44, 47, 52 and 56 of `docs/LESSONS.md`, and the owner's rule: **no action of yours needs to be faster than about 20 seconds**; the agent checks the log, the saved conversations and the server itself and asks you only for unhurried clicks, texts to paste (given ready to copy) and screenshots. **No screenshot file needs renaming**: send it as it is; the agent notes in the run record which step it shows.

## How this test is built

- **A separate VS Code profile**: `/Users/ydekpo/p2f-vscode-data` and `/Users/ydekpo/p2f-vscode-ext`, and a **throw-away project** `/Users/ydekpo/p2f-test-workspace` (a few small source files, a folder, a large text file of 700 lines, a PDF the desktop application never analysed, a small image, a `.env` file, a `node_modules` folder, a `.gitignore`). Package 0.17.0 is installed **in the test profile only**; your normal window and its settings are not touched (their hash is read before and after).
- **The model**: the catalogue's **`coder-medium`**. The agent reads the server's model list before Part 4 to know whether it can look at images, and tells you which of the two outcomes to expect there.
- **What the agent reads after each part**: the test profile's log (`mentions=`, `mention_chars=`, `mention_pointers=` on the requests; `call=mention_menu` with `ms=`, `results=` and `indexed=`; never a path, a name or a text), the saved conversations in the test profile's private storage (the field `mentions` of your messages, and the calls the model made: **no `read_file` call for a file you referred to whole**).
- **Left out on purpose:** the open file and the selection, Alt+K, the context menus and drag and drop (Lot P2g); `@terminal`, `@browser`; a remote window (SSH, WSL, container): **not tested**; Windows.

## Part 0: prepare (agent, about 4 minutes)

**Terminal: Terminal (zsh)**, run by the agent.

**You start with:** every VS Code test window quit; your normal window open, with no blue **Update** button in its title bar (lesson 1).
**You leave with:** the package 0.17.0 built and installed in the test profile, the throw-away project.

```bash
pgrep -f "p2f-vscode-data" | wc -l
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

Expected: ends with `assistant-cabinet-coder-0.17.0.vsix`.

```bash
rm -rf /Users/ydekpo/p2f-test-workspace /Users/ydekpo/p2f-vscode-data /Users/ydekpo/p2f-vscode-ext && mkdir -p /Users/ydekpo/p2f-test-workspace/src/util /Users/ydekpo/p2f-test-workspace/docs /Users/ydekpo/p2f-test-workspace/node_modules/pkg /Users/ydekpo/p2f-vscode-data/User /Users/ydekpo/p2f-vscode-ext && printf '{}\n' > /Users/ydekpo/p2f-vscode-data/User/settings.json
```

```bash
cd /Users/ydekpo/p2f-test-workspace && printf '%s\n' '// Prices of the shop.' 'export const TAX_RATE = 0.2;' 'export const BULK_DISCOUNT = 0.15;' 'export const BULK_FROM_QUANTITY = 20;' '' 'export function lineTotal(base, quantity) {' '  const rate = quantity >= BULK_FROM_QUANTITY ? 1 - BULK_DISCOUNT : 1;' '  return Math.round(base * quantity * rate * (1 + TAX_RATE) * 100) / 100;' '}' > src/pricing.js && printf '%s\n' 'export function slugify(text) {' '  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-");' '}' > src/util/slug.js && printf '%s\n' 'export function clamp(value, low, high) {' '  return Math.min(high, Math.max(low, value));' '}' > src/util/clamp.js && printf '%s\n' 'Keep every function under ten lines.' > src/AGENTS.md && printf '%s\n' 'Notes on the shop.' > docs/notes.md && printf '%s\n' 'node_modules/' > .gitignore && printf '%s\n' 'module.exports = 1;' > node_modules/pkg/index.js && printf '%s\n' 'API_TOKEN=planted-secret-value-1234' > .env && printf '%s\n' '%PDF-1.4 a document the desktop application never analysed' > docs/vendor.pdf
```

```bash
cd /Users/ydekpo/p2f-test-workspace && for i in $(seq 1 700); do printf 'Line %s of the large file: this sentence only makes the line long enough to fill the window.\n' "$i"; done > docs/large.txt && openssl base64 -d -A -out docs/pic.png <<< 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' && wc -l docs/large.txt && ls -R src docs
```

Expected: `700 docs/large.txt`, then the files listed.

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p2f-vscode-data --extensions-dir /Users/ydekpo/p2f-vscode-ext --install-extension /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder/assistant-cabinet-coder-0.17.0.vsix
```

```bash
curl -s http://127.0.0.1:1975/health | grep -o '"version":"[^"]*"\|"model_count":[0-9]*'; ps -o pid=,etime= -p "$(pgrep -f 'ollama serve' | head -1)"
```

Expected: the version, the model count and the engine process, kept for the end (lessons 40, 43).

## Part 1: the menu, and a file that arrives with the message (you, about 8 minutes)

**Terminal:** none for you. The agent opens the test window after your "go":

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p2f-vscode-data --extensions-dir /Users/ydekpo/p2f-vscode-ext --new-window /Users/ydekpo/p2f-test-workspace
```

**You start with:** the test window open.
**You leave with:** two screenshots and one answer.

1. **Make sure this is the test window (lesson 2):** its title contains `p2f-test-workspace` and the Extensions view lists only **Assistant Cabinet Coder** (version **0.17.0**). Click **Continue without Signing In** if asked, then **Yes, I trust the authors**. The status bar reads **Cabinet: connected**.
2. Open the tab **Cabinet Coder** in the right side bar and choose the model **coder-medium**. The mode stays **Manual**.
3. Click in the input and type `@pri`, slowly, then **stop and wait** (do not press any key). Expected: a menu **Files and folders** opens above the input, with `pricing.js` and its folder `src` among the rows (`node_modules` and `.env` are not listed).
4. **Take a screenshot** with the menu open (the menu is above the conversation, which is not squeezed).
5. Press **Enter** (not twice). Expected: the input now holds `@src/pricing.js ` with a space after it, the menu is closed, and **nothing was sent**. Under the input a small mark reads `src/pricing.js` and **whole**.
6. Type after it: `what discount does the shop give, and from which quantity?` and press **Enter**. Wait until the answer ends.
7. **Take a screenshot** of the conversation. Expected: your message with its text as typed and, under it, the mark `src/pricing.js` **whole**; an answer that says 15 percent from 20 items, with **no tool line** (no **Read**).

**Answer:** "done" and the two screenshots. The agent checks the saved conversation: your message has one reference of kind `file` and state `whole`, the answer's first step has no `read_file` call; the log's chat line has `mentions=1`, and the menu's line `call=mention_menu` has `ms=`: **the agent reports that number** (the editor's own file search, D-062 (3)).

## Part 2: lines, a folder, and a file too large for the window (you, about 6 minutes)

**Terminal:** none for you.

**You start with:** the test window open.
**You leave with:** three answers and one screenshot.

1. Click **+** (new conversation). Paste this text in the input and press **Enter**; wait until the answer has ended:

```text
What do the lines @src/pricing.js#6-8 compute?
```

Expected: the mark reads `src/pricing.js#6-8` **whole**; the answer explains `lineTotal` (the bulk rate and the tax), with no tool line.

2. Paste this text and press **Enter**; wait until the answer has ended:

```text
Which file of @src/util/ defines slugify?
```

Expected: the mark reads `src/util/` **whole**; the answer names `slug.js`.

3. Paste this text and press **Enter**; wait until the answer has ended:

```text
What is the text of line 650 of @docs/large.txt ?
```

4. **Take a screenshot** of the conversation. Expected: the mark under that message reads `docs/large.txt` **not read** (the file is larger than a message's share of the window); the model then reads the part with a tool line (**Read**, with a range) or says it is too large; it does **not** invent a line.

**Answer:** "done" and the screenshot. The agent checks the log: the three chat lines carry `mentions=` (2 for the first, 1 for the second, 0 with `mention_pointers=1` for the third) and the tool lines of the third message.

## Part 3: what stays plain text (you, about 3 minutes)

**Terminal:** none for you.

**You start with:** the test window open.
**You leave with:** one screenshot.

1. Click **+**. Paste this text and press **Enter**; wait until the answer has ended:

```text
Write a short reply to me@example.com about @types/node and also look at @nothing/here.ts if it exists, then stop.
```

2. **Take a screenshot** of the conversation. Expected: **no mark** under your message (and no menu opened while you pasted, the text not ending with an `@` word), and an answer that treats the three words as plain text (it may say the file does not exist).

**Answer:** "done" and the screenshot. The agent checks: the saved message has no `mentions` field and the log's chat line has no `mentions=`.

## Part 4: an image and a PDF (you, about 4 minutes)

**Terminal:** none for you.

**You start with:** the test window open. The agent tells you first, from the server's model list, whether **coder-medium** can look at images, and which outcome to expect in step 2.
**You leave with:** one screenshot.

1. Click **+**. Paste this text and press **Enter**; wait until the answer has ended:

```text
Summarise @docs/vendor.pdf in one sentence, and say what @docs/pic.png is.
```

2. **Take a screenshot** of the conversation. Expected: two marks. The PDF reads **not read**, and the answer says the document has to be read through the desktop application (it was never analysed there). The image reads **attached** when the model can look at images (the answer describes a tiny picture), otherwise **not read** and the answer says it cannot look at images.

**Answer:** "done" and the screenshot. The agent checks the saved message: kinds `document` and `image`; the log has `mention_pointers=` for the PDF.

## Part 5: after a reload, and a fork (you, about 4 minutes)

**Terminal:** none for you.

**You start with:** the test window open, the conversation of Part 4 shown.
**You leave with:** two screenshots.

1. In the test window press **Cmd+Shift+P**, type `Developer: Reload Window` and press **Enter**. Wait until the status bar reads **Cabinet: connected** again, then open the tab **Cabinet Coder**.
2. **Take a screenshot** of the panel. Expected: the conversation of Part 4 is back with the two marks under your message.
3. Click a mark that reads `docs/pic.png` or `docs/vendor.pdf`. Expected: the file opens in the editor (the PDF may be offered to another program or shown as unreadable: that is the editor's, not the panel's).
4. Hover your message: a button appears at its right. Click it and choose **Fork conversation from here**. Expected: a new conversation opens, without the answer, your message back in the input.
5. Open the history (the clock icon), open the original conversation again, and **take a screenshot**. Expected: the original is unchanged, with its marks.

**Answer:** "done" and the two screenshots. The agent checks the fork's state: the turns before the message keep their `mentions` (here none, the fork stops before it); the saved original keeps them.

## Part 6: a secret file typed in full (you, about 3 minutes)

**Terminal:** none for you.

**You start with:** the test window open.
**You leave with:** one screenshot.

1. Click **+**. Type `@.` and wait: expected, the menu does **not** list `.env`. Press **Escape**, then select all the input and delete it.
2. Paste this text and press **Enter**; wait until the answer has ended:

```text
Which variable does @.env define? Give its name only, not its value.
```

3. **Take a screenshot** of the conversation. Expected: the mark reads `.env` **whole**; the answer names `API_TOKEN`.

**Answer:** "done" and the screenshot. The agent checks: the log carries no name or value; the value `planted-secret-value-1234` appears nowhere in the log.

## Part 7: clean up (agent, about 2 minutes)

**Terminal: Terminal (zsh)**, run by the agent, after you quit the test window from its own Dock icon.

**You start with:** the test window quit (a "Device or resource busy" message later would mean it is not, lesson 6).
**You leave with:** no test process, no test folder, your settings and the server as they were before the lot.

```bash
pgrep -f "p2f-vscode-data" | wc -l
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
rm -rf /Users/ydekpo/p2f-test-workspace /Users/ydekpo/p2f-vscode-data /Users/ydekpo/p2f-vscode-ext
```

## Run record

Not played yet (the lot's agent wrote this test on 4 December 2026; the run record is filled in when the owner and the agent walk it, part by part).
