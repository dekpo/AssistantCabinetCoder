# Human test P3: roles from the server's catalogue, on the Mac (about 25 minutes)

This test proves what Lot P3 built (decision D-060) with the real server, its real catalogue file and a real model, which the tests can only imitate with the stub: (a) the picker lists the roles the server publishes; (b) a reviewer role on a throw-away project reads and reports without proposing an edit; (c) a role that names a model selects it, and its instructions can be shown; (d) a fork keeps the role; (e) with the catalogue file removed, the picker goes away without an error; and (f) the answers come in the language set in the desktop application (French on this Mac, D-061), and in English once you ask for it.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`, lessons 1, 2, 6, 10, 16, 34, 36, 40, 43, 44, 47, 56 and 58 of `docs/LESSONS.md`, and the owner's rule: **no action of yours needs to be faster than about 20 seconds**; the agent checks the log, the saved conversations and the server itself and asks you only for unhurried clicks, texts to paste (given ready to copy) and screenshots. **No screenshot file needs renaming**: send it as it is. Every command is a Terminal (zsh) command on the Mac; the agent runs every command it can, and the two `sudo` commands are yours.

## How this test is built

- **The catalogue**: the sample `docs/samples/ide-agents.json` (two roles: **Reviewer**, tools `read` and `search`, no model; **Implementer**, every tool, model `coder-large`), copied by you into the server's configuration folder (`sudo`, it replaces the bench's catalogue installed for the measure) and removed by you in Part 5. The server reads the file again when it changes: **no restart**; the desktop application does not read this file.
- **A separate VS Code profile**: `/Users/ydekpo/p3-vscode-data` and `/Users/ydekpo/p3-vscode-ext`, and a **throw-away project** `/Users/ydekpo/p3-test-workspace` with one small JavaScript file holding two planted mistakes. Package 0.16.0 is installed **in the test profile only**; your normal window and its settings are not touched (their hash is read before and after).
- **The model**: the catalogue's **`coder-medium`** for the reviewer (it answered every bench task of D-060 (5) with the role); **`coder-large`** comes in only when the Implementer role chooses it, and nothing is sent with it.
- **The answers' language** (D-061): the desktop application on this Mac is set to French (`"locale": "fr-FR"` in its `settings.json`, read by the agent on 4 December 2026), so the answers are expected in **French** although the messages below are English; the reviewer's instructions are English. The bench measured each case but this one (D-061 (4)).
- **What the agent reads after each part**: the test profile's log (`role=1` on the requests with a role, never a role's id, name or instructions; the tool lines), the saved conversations in the test profile's private storage (the field `role`, the calls the model made).
- **Left out on purpose:** a malformed catalogue, a changing catalogue, a role whose tools are all unknown, the bound of long instructions, a role in every mode (the tests play each, `test/roles.test.ts`); Windows.

## Part 0: prepare (agent and you, about 4 minutes)

**Terminal: Terminal (zsh)**, run by the agent, except the `sudo` command, which is yours.

**You start with:** every VS Code test window quit; your normal window open, with no blue **Update** button in its title bar (lesson 1).
**You leave with:** the package 0.16.0 built and installed in the test profile, the throw-away project, the sample catalogue served by the server.

```bash
pgrep -f "p3-vscode-data" | wc -l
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

Expected: ends with `assistant-cabinet-coder-0.16.0.vsix`.

```bash
rm -rf /Users/ydekpo/p3-test-workspace /Users/ydekpo/p3-vscode-data /Users/ydekpo/p3-vscode-ext && mkdir -p /Users/ydekpo/p3-test-workspace/src /Users/ydekpo/p3-vscode-data/User /Users/ydekpo/p3-vscode-ext && printf '{}\n' > /Users/ydekpo/p3-vscode-data/User/settings.json
```

```bash
printf '%s\n' '// The total of a shopping cart.' 'export function cartTotal(items, discountPercent) {' '  let total = 0;' '  for (let i = 1; i < items.length; i++) {' '    total += items[i].price * items[i].quantity;' '  }' '  return total - discountPercent;' '}' > /Users/ydekpo/p3-test-workspace/src/cart.js && cat /Users/ydekpo/p3-test-workspace/src/cart.js
```

Expected: the eight lines (the loop starts at 1, and the discount is taken as an amount, not a percent).

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p3-vscode-data --extensions-dir /Users/ydekpo/p3-vscode-ext --install-extension /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder/assistant-cabinet-coder-0.16.0.vsix
```

```bash
curl -s http://127.0.0.1:1975/health | grep -o '"version":"[^"]*"\|"model_count":[0-9]*'; ps -o pid=,etime= -p "$(pgrep -f 'ollama serve' | head -1)"
```

Expected: the version, the model count and the engine process, kept for the end (lessons 40, 43).

**Yours:** put the sample catalogue in place of the bench's (it asks for your password; it changes only the roles the server publishes):

```bash
sudo cp /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder/docs/samples/ide-agents.json "/Library/Application Support/AssistantCabinetServer/config/ide-agents.json" && sudo chown root:_assistantcabinet "/Library/Application Support/AssistantCabinetServer/config/ide-agents.json" && sudo chmod 644 "/Library/Application Support/AssistantCabinetServer/config/ide-agents.json"
```

The agent then checks what the server serves:

```bash
curl -s http://127.0.0.1:1975/ide/v1/agents | grep -o '"id":"[^"]*"'
```

Expected: `"id":"reviewer"` and `"id":"implementer"`.

## Part 1: the picker lists the roles (you, about 4 minutes)

**Terminal:** none for you. The agent opens the test window after your "go":

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p3-vscode-data --extensions-dir /Users/ydekpo/p3-vscode-ext --new-window /Users/ydekpo/p3-test-workspace
```

**You start with:** the test window open.
**You leave with:** one screenshot.

1. **Make sure this is the test window (lesson 2):** its title contains `p3-test-workspace` and the Extensions view lists only **Assistant Cabinet Coder** (version **0.16.0**). Click **Continue without Signing In** if asked, then **Yes, I trust the authors**. The status bar reads **Cabinet: connected**.
2. Open the tab **Cabinet Coder** in the right side bar and choose the model **coder-medium**. The mode stays **Manual**.
3. In the composer, after the mode chip (**Manual**), a second chip reads **No role**. Click it. Expected: a menu **Roles** with **No role** (checked), **Reviewer** with its description, and **Implementer** with its description and **Model: coder-large**.
4. **Take a screenshot** with the menu open, then press **Escape**.

**Answer:** "done" and the screenshot. The agent checks the log: one line `call=agents status=200` with `roles=2` (and a second one from the click), no role's name in it.

## Part 2: a reviewer reads and reports, without an edit, in the desktop's language (you, about 8 minutes)

**Terminal:** none for you.

**You start with:** the test window open, no role chosen.
**You leave with:** two answers, two screenshots.

1. Click the chip **No role** and choose **Reviewer**. Expected: the chip reads **Reviewer**; the model stays **coder-medium**.
2. Paste this text in the input and press **Enter**; wait until the answer has ended:

```text
Review src/cart.js and tell me what is wrong with it.
```

3. **Take a screenshot** of the answer (its tool lines included). Expected: the agent reads the file, then reports problems (the loop that skips the first item, the discount taken as an amount), **in French**; no edit line, no **Accept** button.
4. Paste this text in the input and press **Enter**; wait until the answer has ended:

```text
Answer in English from now on. Which problem is the most serious?
```

5. **Take a screenshot** of the answer. Expected: in English.

**Answer:** "done" and the two screenshots. The agent checks: the log's chat lines carry `role=1` and `lang=fr`, the tool lines name only reading and searching tools (a `propose_edit` call, if the model makes one anyway, is refused `reason=role_tool`); the saved conversation has `"role":"reviewer"`; `src/cart.js` is unchanged.

## Part 3: a role that names a model, and its instructions (you, about 4 minutes)

**Terminal:** none for you.

**You start with:** the test window open, the reviewer's conversation open.
**You leave with:** two screenshots; nothing sent.

1. Click **+** (new conversation). Expected: the chip reads **No role** again (a new conversation has none).
2. Click the chip and choose **Implementer**. Expected: the chip reads **Implementer** and the model list now shows **coder-large**.
3. **Take a screenshot** of the composer (the two chips and the model).
4. Click the chip again and choose **Show the role's instructions**. Expected: an editor tab **Role instructions.md** opens with the title **Implementer** and its instructions; it cannot be edited (no save is asked when you close it).
5. **Take a screenshot** of that tab, then close it.
6. Choose the model **coder-medium** again in the model list (the role stays **Implementer**). Send nothing.

**Answer:** "done" and the two screenshots. The agent checks nothing more: nothing was sent.

## Part 4: a fork keeps the role (you, about 3 minutes)

**Terminal:** none for you.

**You start with:** the test window open.
**You leave with:** one screenshot.

1. Open the history (the clock icon in the panel's header) and open the conversation **Review src/cart.js...**. Expected: the chip reads **Reviewer**.
2. Hover your message: a button appears at its right. Click it and choose **Fork conversation from here**. Expected: a new conversation opens, without the answer, your message back in the input, and the chip still reads **Reviewer**.
3. **Take a screenshot** of the panel. Send nothing.

**Answer:** "done" and the screenshot. The agent checks: the fork's saved file (once a message is sent there is one; otherwise the panel's state) keeps `"role":"reviewer"`, as the tests prove for the saved file.

## Part 5: the catalogue removed (you, about 3 minutes)

**Terminal: Terminal (zsh)**, yours (it asks for your password; it removes the sample catalogue from the server, which then publishes no role):

```bash
sudo rm "/Library/Application Support/AssistantCabinetServer/config/ide-agents.json"
```

**You start with:** the test window open, the fork of Part 4 shown, its chip **Reviewer**.
**You leave with:** one screenshot.

1. In the test window, click the chip **Reviewer**. Expected: the menu opens, the panel reads the catalogue again, and the chip and its menu go away within a second; no error is shown anywhere.
2. **Take a screenshot** of the panel.

**Answer:** "done" and the screenshot. The agent checks: `curl` shows an empty catalogue; the log has `call=agents status=200 ... roles=0`; no notice.

## Part 6: clean up (agent, about 2 minutes)

**Terminal: Terminal (zsh)**, run by the agent, after you quit the test window from its own Dock icon.

**You start with:** the test window quit (a "Device or resource busy" message later would mean it is not, lesson 6).
**You leave with:** no test process, no test folder, your settings and the server as they were before the lot (no catalogue file).

```bash
pgrep -f "p3-vscode-data" | wc -l
```

Expected: `0`.

```bash
shasum -a 256 "/Users/ydekpo/Library/Application Support/Code/User/settings.json"
```

Expected: the same hash as in Part 0.

```bash
curl -s http://127.0.0.1:1975/health | grep -o '"version":"[^"]*"\|"model_count":[0-9]*'; ps -o pid=,etime= -p "$(pgrep -f 'ollama serve' | head -1)"; ls "/Library/Application Support/AssistantCabinetServer/config/"
```

Expected: the same version, model count and engine process as in Part 0; no `ide-agents.json` in the folder.

```bash
rm -rf /Users/ydekpo/p3-test-workspace /Users/ydekpo/p3-vscode-data /Users/ydekpo/p3-vscode-ext
```

**Your choice:** to keep the sample roles on your server afterwards, put the sample back with the command of Part 0; to remove them again, the command of Part 5.

## Run record (4 December 2026, macOS, VS Code 1.148.0, package 0.16.0)

**Result: passed, every part.** Run by the owner and the agent, walked part by part in the chat; the screenshots are in the chat, not renamed (the step each shows is named below).

- **Part 0:** no test process; VS Code 1.148.0; settings hash `b73ff1fc809f0fa4cf427ad9dfcaddeef9af0bdbabb5525ff22ccd905aec11ab`; package built (40 files) and installed in the test profile only; server 0.1.17, 22 models, engine process 353. The owner's `sudo cp` put the sample in place; `curl` showed `"id":"reviewer"` and `"id":"implementer"`.
- **Part 1** (screenshot 1, the menu open): **Roles** with **No role** (checked, "The panel's own instructions and every tool of the mode."), **Reviewer** with its description, **Implementer** with its description and **Model: coder-large**. Log: `call=agents status=200 ms=2 dropped=0 roles=2` at start and one per click on the chip; no role's id or name anywhere in the log.
- **Part 2** (screenshots 2 and 3): with **Reviewer** and `coder-medium`, the review came **in French** (the desktop's `fr-FR`), found both planted mistakes (the loop from 1, the discount taken as an amount) plus four smaller remarks, with no edit and no **Accept**. After "Answer in English from now on...", the answer came in English and named the loop as the most serious. Log: each request `role=1 ... lang=fr`, steps `tools=list_files` then `tools=read_file`, both `outcome=done`; no `role_tool` refusal (the model never tried an edit). The saved conversation holds `"role":"reviewer"` and only `list_files` and `read_file` calls; `src/cart.js` unchanged.
- **Part 3** (screenshots 4 to 6): choosing **Implementer** switched the model to **coder-large**; **Show the role's instructions** opened the read-only tab **Role instructions.md** (`# Implementer` and its instructions); choosing `coder-medium` again kept the role. Nothing sent. **Seen:** in the narrow panel the chip read "Implem..." (the role chip was capped at 40% of the space left by the model list). The owner proposed placing the mode and role chips beside the model list, where the row is free; done after the test in `media/panel.css` only (the chips follow the model list, the window's share moves beside the send button, the model list gives up its room first; the role chip's 40% cap removed). No test pins the layout on screen; the page's order of elements is unchanged. Checked by the owner the same day in a fresh test profile with the package rebuilt and the sample catalogue put back (screenshot 9): `coder-large`, **Manual** and **Implementer** in full beside the model list, the send button at the right; the owner found it fine.
- **Part 4** (screenshot 7): the fork opened with the note "This is a new conversation, forked from that message...", the message back in the input, the chip **Reviewer**.
- **Part 5** (screenshot 8): after the owner's `sudo rm`, a click on the chip read the catalogue again and the chip went away at once (the owner: "the effect is immediate"); no notice. `curl`: `{"object":"list","ide_api":1,"data":[]}`; log `call=agents status=200 ms=2 dropped=0 roles=0`; no error line.
- **Part 6:** no test process; settings hash unchanged; no `ide-agents.json` in the server's configuration folder; test folders removed. **Not from this test:** the server then listed **26** models instead of 22 and the engine was a new process (24076, started about 16:16 local time, before Part 2's requests at 16:24); this test touched only the catalogue file. Nothing in this test was a measure, so its results stand; a later measure starts from the new state (lessons 40, 43).
