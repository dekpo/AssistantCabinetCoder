# Human test P2a: images in the panel, on the Mac (about 20 minutes)

This test proves what Lot P2a built (decision D-037): (a) against the stub, a pasted picture and a picture chosen with the paper clip wait as thumbnails and reach the request as image parts, and with a model that cannot see the paper clip is greyed out and a message with pictures waiting is not sent, nothing lost; (b) on the Mac's server, a vision model reads the words of an attached picture; (c) the agent, asked about the project's diagram, calls `view_image` and describes it; (d) after **Developer: Reload Window** the conversation still shows its picture and sends it again, and deleting it deletes the picture's file.

Follows `docs/HUMAN-TESTS-PROTOCOL.md` and lessons 1, 2, 6, 10, 12, 14, 16, 22 and 32 of `docs/LESSONS.md`, and the owner's rule of 23 November 2026: **no action of yours needs to be faster than about 20 seconds**; the agent checks the quick things itself (the stub's console, the extension's log, the clipboard, the files) and asks you only for unhurried clicks, texts to paste (given ready to copy) and named screenshots. Every command is a Terminal (zsh) command on the Mac; **the agent runs every command that needs no click**. This test has no stop step.

## How this test is built

- **A separate VS Code profile**: its own data folder (`/Users/ydekpo/p2a-vscode-data`), extensions folder (`/Users/ydekpo/p2a-vscode-ext`) and a scratch project (`/Users/ydekpo/p2a-test-workspace`: a one-line `README.md` and `docs/diagram.png`). The package 0.6.0 is installed **in the test profile only**, by the agent; your normal VS Code window is not touched (lesson 10). A hash of your real settings file is taken before and after.
- **Two pictures of the agent's own making**, nothing personal, in `/Users/ydekpo/p2a-pictures` (outside the project): `words.png` (480 by 120 pixels, the words **BLUE PELICAN 42** in black on white, 1589 bytes) and `diagram.png` (640 by 200 pixels, three boxes **WEB**, **API** and **DB** joined left to right by two arrows, 2900 bytes), drawn by a Node script that uses built-in modules only. A copy of `diagram.png` is the project's `docs/diagram.png`.
- **The clipboard:** a real picture is needed for a paste (lesson 12). The agent puts `words.png` in your clipboard with `osascript` (macOS's picture type `PNGf`), and later puts short texts there with `pbcopy`; whatever you had copied before is replaced.
- **The Mac's server** answered on 29 November 2026 (read-only, before the run) with version **0.1.14** and nine models that report vision, each with tools: `gemma4:12b` (window 32768), `gemma4:e2b` (8192), `gemma4:e4b` (32768), `ministral-3:3b` (32768), `muse-glimmer:30b` (32768), `qwen3.5:2b` (8192), `qwen3.5:4b`, `qwen3.5:9b` and `qwen3.8:27b` (32768). Part 2 uses **`gemma4:12b`** if the agent's own check shows that it calls `view_image` the standard way, otherwise `qwen3.5:9b` (the agent says which before step 1).
- **Left out on purpose:** the other tools (P0b's and P1's runs proved them), WebP and GIF pictures (covered by the unit tests), the limit of 8 images per request (covered by `test/session-images.test.ts`), dragging a file (not supported, D-037), keys, HTTPS and Windows.

## Part 0: prepare (agent, about 3 minutes)

**Terminal: Terminal (zsh)**, run by the agent.

**You start with:** every VS Code test window quit; your normal window open, with no blue **Update** button in its title bar (lesson 1; if you see one, say so first).
**You leave with:** the package 0.6.0 built, the two pictures, a fresh test profile pointed at the stub, the scratch project, the package installed in the test profile, the stub running, the test window open.

The agent runs, in this order, and reads each output:

```bash
pgrep -f "p2a-vscode-data" | wc -l
```

Expected: `0`.

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --version
```

Expected: `1.148.0` on the first line (read on 29 November 2026).

```bash
shasum -a 256 "/Users/ydekpo/Library/Application Support/Code/User/settings.json"
```

Expected: a hash (the "before"; on 29 November 2026 it began with `90df2fbc`).

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && npm run package
```

Expected: ends with `DONE  Packaged: ...assistant-cabinet-coder-0.6.0.vsix (31 files, ...)`.

```bash
rm -rf /Users/ydekpo/p2a-test-workspace /Users/ydekpo/p2a-vscode-data /Users/ydekpo/p2a-vscode-ext /Users/ydekpo/p2a-pictures
```

```bash
mkdir -p /Users/ydekpo/p2a-test-workspace/docs /Users/ydekpo/p2a-vscode-data/User /Users/ydekpo/p2a-vscode-ext /Users/ydekpo/p2a-pictures
```

```bash
printf '{\n  "assistantCabinetCoder.serverUrl": "http://127.0.0.1:8099"\n}\n' > /Users/ydekpo/p2a-vscode-data/User/settings.json
```

Then the agent writes, **with its file-writing tool** (lesson 18), the picture script `/Users/ydekpo/p2a-pictures/make-images.js` (a 5 by 7 pixel font for the letters it needs, rectangles, arrows, and a PNG encoder with `node:zlib`; tried in the agent's scratch folder before the run) and the project's `README.md` (one line, "A tiny project used to test pictures in a coding assistant."). Then:

```bash
node /Users/ydekpo/p2a-pictures/make-images.js /Users/ydekpo/p2a-pictures
```

```bash
cp /Users/ydekpo/p2a-pictures/diagram.png /Users/ydekpo/p2a-test-workspace/docs/diagram.png
```

```bash
file /Users/ydekpo/p2a-pictures/words.png /Users/ydekpo/p2a-test-workspace/docs/diagram.png && wc -c /Users/ydekpo/p2a-pictures/words.png /Users/ydekpo/p2a-test-workspace/docs/diagram.png
```

Expected: `PNG image data, 480 x 120` and `PNG image data, 640 x 200`; 1589 and 2900 bytes. The agent also looks at both pictures itself.

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p2a-vscode-data --extensions-dir /Users/ydekpo/p2a-vscode-ext --install-extension /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder/assistant-cabinet-coder-0.6.0.vsix
```

Expected: the folder `assistantcabinet.assistant-cabinet-coder-0.6.0` in `/Users/ydekpo/p2a-vscode-ext`.

```bash
lsof -nP -iTCP:8099 -sTCP:LISTEN
```

Expected: no output. Then the stub, which stays running (its console is read by the agent):

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && npm run stub -- --mode ok --port 8099
```

Expected: `Stub gateway listening on http://127.0.0.1:8099 (mode: ok).` Then the test window:

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p2a-vscode-data --extensions-dir /Users/ydekpo/p2a-vscode-ext --new-window /Users/ydekpo/p2a-test-workspace
```

## Part 1: the stub, (a) paste, paper clip and a model that cannot see (you, about 8 minutes)

**Terminal:** none for you.

**You start with:** Part 0 done, the test window open.
**You leave with:** two pictures sent to the stub, a refused send with nothing lost, four screenshots.

1. **Make sure this is the test window (lesson 2):** its title contains `p2a-test-workspace`, and the Extensions view lists only **Assistant Cabinet Coder** (version **0.6.0**). Click **Continue without Signing In** if asked. When VS Code asks whether you trust the authors of the folder, click **Yes, I trust the authors**. The status bar reads **Cabinet: connected**.
2. **A model that cannot see.** Open the tab **Assistant Cabinet Coder** in the right side bar. In the model pill at the bottom choose **cabinet-chat**. Expected: at the bottom left of the input frame, left of the model pill, a **paper clip** icon, greyed out. **Take the screenshot `p2a-a-no-vision.png`.** (Corrected after the run: the script asked for the tooltip too; the owner decided that human tests check function, not tooltips, lesson 34.)
3. **A pasted picture.** Choose **cabinet-code** in the model pill (the paper clip is no longer greyed out). Say "ready to paste". The agent puts `words.png` in your clipboard and checks that it holds a picture:

```bash
osascript -e "$(printf 'set the clipboard to (read (POSIX file "%s") as \302\253class PNGf\302\273)' /Users/ydekpo/p2a-pictures/words.png)"
```

```bash
osascript -e 'clipboard info'
```

Expected: the list names `PNGf`. Then click in the input and press **Cmd+V**. Expected: a small thumbnail of the words **BLUE PELICAN 42** above the input frame, with a cross at its right; nothing is typed in the input (not yet seen in the editor).

4. **A picture from the paper clip.** Say "path". The agent puts the folder's path in your clipboard (the picture of step 3 is already in the panel):

```bash
printf '%s' /Users/ydekpo/p2a-pictures | pbcopy
```

Click the **paper clip**. VS Code's file dialog opens (title **Attach an image**, button **Attach**; it lists only PNG, JPEG, WebP and GIF files). Press **Cmd+Shift+G**, then **Cmd+V** and **Enter**: the dialog shows the folder `p2a-pictures`. Choose **diagram.png** and click **Attach**. Expected: a second thumbnail, of the three boxes, beside the first. **Take the screenshot `p2a-a-waiting.png`.** 5. **The send.** Click in the input and send:

```text
[stub:text] two pictures
```

Expected: your message shows the two pictures above its text, the thumbnails above the input are gone, and the stub answers **Hello from the stub, caf**... **Take the screenshot `p2a-a-sent.png`.**

6. **A send refused with nothing lost.** Say "ready to paste" again; the agent runs the two `osascript` commands of step 3 again. Click in the input and press **Cmd+V** (a thumbnail of the words appears). Then choose **cabinet-chat** in the model pill, click in the input and send:

```text
[stub:text] keep me
```

Expected: nothing is sent; above the conversation the note "The chosen model cannot see images. Remove the images or choose a model that can see them; your message was not sent."; the text `[stub:text] keep me` is back in the input and the thumbnail is still above it. **Take the screenshot `p2a-a-refused.png`.** Then click the cross of the thumbnail (it goes away) and clear the input.

**What the agent must read before calling this part done (lesson 22):** the four screenshots; in the stub's console exactly one chat start line since the window opened, `scenario=text model=cabinet-code tools=5 images=2 image_bytes=<n>` (the folder is trusted, so the four tools and `view_image` go with the request; `<n>` is 2900 for the diagram, read from its file, plus the pasted picture's size, which may differ from 1589 because the editor may encode a pasted picture again, as the X0 spike saw), and no start line for "keep me"; in the extension's log (every `*Cabinet*.log`) one `call=chat status=200` line with `images=2` and the same `image_bytes`, and no path, file name or picture text:

```bash
find /Users/ydekpo/p2a-vscode-data/logs -name "*Cabinet*.log" -exec grep -h "call=" {} \;
```

```bash
find /Users/ydekpo/p2a-vscode-data/logs -name "*Cabinet*.log" -exec grep -l -i -E "words|diagram|pelican|p2a-pictures" {} \;
```

Expected for the second: no output.

**Answer:** "done" after each step, "ready to paste" in steps 3 and 6, "path" in step 4, and the four screenshots (`p2a-a-no-vision.png`, `p2a-a-waiting.png`, `p2a-a-sent.png`, `p2a-a-refused.png`).

## Part 2: the Mac's own server, (b) the words, (c) `view_image`, (d) reload and delete (you, about 10 minutes)

**Before you start, about the desktop application:** the server is shared with it. This part **loads one vision model** (`gemma4:12b`, about 8 GB, or `qwen3.5:9b`, about 6 GB). The Mac keeps at most two models loaded, so this may push out the model the desktop application uses and make its next answer slow; an editor answer at the same time as a desktop one slows both. Nothing is changed on the server: no setting, no restart. **Choose the moment**, and say "go".

**Terminal: Terminal (zsh)**, run by the agent; then clicks.

**You start with:** Part 1 done.
**You leave with:** a vision model that read the words of a picture and described the project's diagram through `view_image`, a conversation whose picture came back after a reload and went with its file when deleted.

After your "go", the agent stops the stub, checks the server, empties the test profile's settings so that discovery finds the Mac's server, and checks itself that the model calls `view_image` the standard way (a request of its own, never shown in the panel; the model is loaded by it):

```bash
curl -s http://127.0.0.1:1975/health | grep -o '"version": *"[^"]*"'
```

Expected: `"version":"0.1.14"`.

```bash
curl -s http://127.0.0.1:1975/ide/v1/models | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const b=JSON.parse(s);for(const m of b.data){if(m.capabilities.vision)console.log(m.id,m.context_window,m.capabilities.tools)}})'
```

Expected: the nine models of "How this test is built", each `true`.

```bash
printf '{}\n' > /Users/ydekpo/p2a-vscode-data/User/settings.json
```

```bash
curl -s -H "Content-Type: application/json" -d '{"model":"gemma4:12b","stream":false,"messages":[{"role":"system","content":"You are a coding assistant working in the project open in the editor. To look at an image file of the project, call view_image."},{"role":"user","content":"Look at the picture docs/diagram.png and describe it."}],"tools":[{"type":"function","function":{"name":"view_image","description":"Look at an image file of the project (PNG, JPEG, WebP or GIF), such as a screenshot or a diagram. The image is shown to you in the message that follows the result.","parameters":{"type":"object","properties":{"path":{"type":"string"}},"required":["path"]}}}]}' http://127.0.0.1:1975/ide/v1/chat/completions | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const b=JSON.parse(s);const m=b.choices?.[0]?.message;console.log(b.choices?.[0]?.finish_reason,JSON.stringify(m?.tool_calls?.map(c=>c.function))??"",b.error?.code??"")})'
```

Expected: `tool_calls` and a call `view_image` with a `path` ending in `diagram.png`. If the model answers in text instead, the agent runs the same command with `qwen3.5:9b` and uses the model that called the tool. The agent says which model before step 1.

The status bar reads **Cabinet: connected** within a few seconds; the model pill lists the server's models. For each step: click **+** first (a new conversation), choose the model the agent named, and wait for the end of the answer (the arrow button comes back).

1. **(b) The words of an attached picture.** Say "path". The agent puts the folder's path in your clipboard:

```bash
printf '%s' /Users/ydekpo/p2a-pictures | pbcopy
```

Click **+**, choose the model, click the **paper clip**; in the dialog press **Cmd+Shift+G**, then **Cmd+V** and **Enter**, choose **words.png** and click **Attach** (the thumbnail appears above the input). Say "attached". The agent puts the question in your clipboard:

```bash
printf '%s' "What words and number are written in this picture? Answer with them only." | pbcopy
```

Click in the input, press **Cmd+V** and send. Expected: the answer gives **BLUE PELICAN 42**. **Take the screenshot `p2a-b-words.png`.**

2. **(c) The agent looks at the diagram.** Say "ready". The agent puts the task in your clipboard:

```bash
printf '%s' "Look at the picture docs/diagram.png in this project and describe what it shows." | pbcopy
```

Click **+**, choose the model, click in the input, press **Cmd+V** and send. Expected: a tool line **View** `docs/diagram.png` with the note `shown to the model`, then a description that names **WEB**, **API** and **DB** and the arrows between them. **Take the screenshot `p2a-c-view.png`.**

3. **(d) After a reload.** Open the Command Palette (**Cmd+Shift+P**), type `Developer: Reload Window` and press **Enter**. When the window is back, open the tab **Assistant Cabinet Coder**, click the **clock** icon and open the conversation "What words and number are written in this picture?..." Expected: the picture of the words is still above your message. **Take the screenshot `p2a-d-reloaded.png`.** Say "ready". The agent puts the follow-up in your clipboard:

```bash
printf '%s' "Which animal is named in that picture?" | pbcopy
```

Click in the input, press **Cmd+V** and send. Expected: the answer names the **pelican** (the picture went again with the conversation).

4. **(d) Delete.** Click the **clock** icon, then the **bin** icon of that conversation, and confirm with **Delete**. Say "deleted".

**What the agent must read for each step:** for step 1 the log line `call=chat status=200 ... images=1 image_bytes=1589`, its `prompt_tokens` and `ms`; for step 2 the `call=tool ... tool=view_image outcome=done` line and the next `call=chat` line with `step=2 ... images=1 image_bytes=2900`; for step 3 the follow-up's line with `images=1 image_bytes=1589` (sent again); in every line no path, file name or text:

```bash
find /Users/ydekpo/p2a-vscode-data/logs -name "*Cabinet*.log" -exec grep -h "call=" {} \; | tail -20
```

and the picture files of the saved conversations, before step 4 (Part 1's conversation: `<id>.1.png` and `<id>.2.png`; step 1's and step 2's: one `<id>.1.png` each; each beside its `<id>.json`) and after it (step 1's `.json` and `.1.png` are gone, the others stay):

```bash
find /Users/ydekpo/p2a-vscode-data/User/workspaceStorage -path "*assistant-cabinet-coder*" -name "*.png" -o -path "*assistant-cabinet-coder*" -name "*.json" | sed 's|.*/conversations/||'
```

**Answer:** "done" after each step, "path", "attached", "ready" and "deleted" where asked, and the three screenshots (`p2a-b-words.png`, `p2a-c-view.png`, `p2a-d-reloaded.png`).

## Part 3: clean up (you, then the agent, about 3 minutes)

**Terminal: Terminal (zsh)**, run by the agent after your click.

**You start with:** Part 2 done.
**You leave with:** the test instance quit, the test folders deleted (the test conversations and pictures with them), your normal profile and settings unchanged.

1. **Quit the test instance from its own Dock icon** (right-click its VS Code icon, **Quit**; lesson 16). Your normal VS Code stays open. Say "quit".

Then the agent runs, in this order:

```bash
pgrep -f "p2a-vscode-data" | wc -l
```

Expected: `0`. Anything else: the agent stops and asks you to quit the test instance again; nothing below runs before `0` (lesson 6).

```bash
shasum -a 256 "/Users/ydekpo/Library/Application Support/Code/User/settings.json"
```

Expected: the same hash as in Part 0.

```bash
ls /Users/ydekpo/.vscode/extensions | grep -i cabinet
```

Expected: the same list as before the test (on 29 November 2026, `assistantcabinet.assistant-cabinet-coder-0.2.1`).

```bash
rm -rf /Users/ydekpo/p2a-test-workspace /Users/ydekpo/p2a-vscode-data /Users/ydekpo/p2a-vscode-ext /Users/ydekpo/p2a-pictures
```

Nothing was turned on on the server by this test, so nothing is undone there. The model stays loaded until the model engine unloads it by itself after a few idle minutes. The clipboard holds the last question of Part 2.

## Walked by the agent before the run (29 November 2026)

- `npm test`: **453 tests, all passing** (395 at the start of the lot, 58 added); `npm run lint` and `npx prettier --check .` clean; the untouchable paths unchanged (`git diff --stat develop` empty for them).
- The package `assistant-cabinet-coder-0.6.0.vsix` was built: 31 files, 99.92 KB.
- The picture script, run in the agent's scratch folder: `words.png` 480 by 120, 1589 bytes, and `diagram.png` 640 by 200, 2900 bytes, both read by `file` as PNG and looked at by the agent (the words and the three boxes are sharp). `osascript` read `words.png` as the picture type `PNGf` (the clipboard was not touched before the run).
- Without the editor: the type from the first bytes, the workspace's image files (inside, outside, a symbolic link, too large, wrong signature), the webview's image messages (`test/images.test.ts`); the request's parts, the golden text-only requests, the limits, the tool's image after the results, formats 3 and 2, the store's files (`test/conversation-images.test.ts`); the panel against the stub (`test/session-images.test.ts`); the tool and the log (`test/tools-images.test.ts`); the paste, the paper clip and the thumbnails in the fake document (`test/webview-images.test.ts`, without a real picture decoder); the stub's limits (`test/stub-images.test.ts`).
- Read-only on the Mac's server: `/health` version 0.1.14, the nine vision models listed above.
- **Not walked**, the owner's part: everything in the editor (a real paste of a picture in the webview, VS Code's file dialog, the thumbnails drawn by the editor's own picture decoder, the reload) and everything against the real server.

## Run record

- **Date and versions:** 29 November 2026, VS Code 1.148.0 on the Mac, branch `feat/p2a-images`, package `assistant-cabinet-coder-0.6.0.vsix` in the throw-away profile only (first 100.89 KB, then rebuilt at 101.06 KB with the paper clip's change below and installed again over it, same version), the stub in mode `ok`, then the Mac's server 0.1.14 with `gemma4:12b` (window 32768, tools and vision). Baseline before the run: `npm test` 453 tests, 453 passing; lint and format clean.
- **Matched:**
  - Part 0: no test process, VS Code 1.148.0, the settings hash `90df2fbc...` taken, the pictures 1589 and 2900 bytes and looked at, the extension installed in `/Users/ydekpo/p2a-vscode-ext` only, the stub listening, the test window open.
  - (a) `p2a-a-no-vision.png`: with `cabinet-chat` the paper clip is greyed out; with `cabinet-plain` too (and the line about tool calling); with `cabinet-code` it is not.
  - (a) The paste: a real picture pasted with Cmd+V showed a thumbnail above the input with its cross, and nothing typed: it was the owner's own screen capture (taken to show the tooltip, it had replaced `words.png` in the clipboard), which served the step as well. The paper clip opened VS Code's file dialog; Cmd+Shift+G, the pasted path and **diagram.png** gave a second thumbnail, drawn sharp (`p2a-a-waiting.png`). The send (`p2a-a-sent.png`): the message shows both pictures above its text, the thumbnails above the input are gone, the stub answered. The stub's console: one start line `scenario=text model=cabinet-code tools=5 images=2 image_bytes=33480` (the capture 30580 plus the diagram 2900); the log: `call=chat status=200 ... images=2 image_bytes=33480 step=1`. On disk `<id>.1.png` (30580 bytes), `<id>.2.png` (2900 bytes, the diagram exactly) and `<id>.json`, all `-rw-------`.
  - (a) The refused send (`p2a-a-refused.png`): `words.png` pasted, then `cabinet-chat`, then `[stub:text] keep me`: the note "The chosen model cannot see images. ..." above the conversation, the text kept in the input, the thumbnail kept; no request reached the stub (still one start line) and the log has still one `call=chat` line.
  - Part 2's own check by the agent: `gemma4:12b` answered the `view_image` definition with `tool_calls` `view_image` `{"path":"docs/diagram.png"}` in 2.7 s (the model loaded by it), so Part 2 used it.
  - (b) `p2a-b-words.png`: `words.png` attached with the paper clip, the question pasted: the answer was exactly **BLUE PELICAN 42**. Log: `call=chat status=200 ms=2063 alias=gemma4:12b prompt_tokens=844 completion_tokens=49 first_ms=716 images=1 image_bytes=1589 step=1`.
  - (c) `p2a-c-view.png`: the line **View** `docs/diagram.png` `shown to the model`, then a description of a flow diagram with **WEB**, **API** and **DB** joined by arrows. Log: `step=1 ... prompt_tokens=781 tool_calls=1 tools=view_image`, `call=tool ms=2 tool=view_image outcome=done`, `step=2 ... prompt_tokens=991 images=1 image_bytes=2900` (the image in the message after the result); 2.7 s of model time.
  - (d) `p2a-d-reloaded.png`: after **Developer: Reload Window** the conversation of (b), reopened from the clock, still showed its picture. The follow-up "Which animal is named in that picture?" went with the picture again (`images=1 image_bytes=1589`, `prompt_tokens=868`) and the saved answer names the pelican. The three saved conversations were format 3, each with its picture files beside it.
  - (d) The deletion: the conversation of (b) went from the disk with its `.1.png`; the two others stayed.
  - The log never held a path, a file name or a picture's text (a search for `words`, `diagram`, `pelican`, `p2a-pictures` and `docs/` found nothing), and no `call=store` failure.
  - Part 3: no test process left after the owner's **Quit**, the settings hash unchanged (`90df2fbc...`), the normal profile still holds only `assistantcabinet.assistant-cabinet-coder-0.2.1`, the four test folders deleted. Nothing was turned on on the server, so nothing was undone there; the clipboard holds the last question.
- **Deviated:**
  - Part 1 step 2: no tooltip showed on the greyed paper clip. The agent changed the button from `disabled` to `aria-disabled` (greyed by the stylesheet, its click ignored), rebuilt the package and had the owner reload: still no tooltip. The owner decided that tooltips are not a priority and that human tests check function only (lesson 34); the change is kept (the button looks and behaves the same), the tooltip check is dropped from the script, and the cause is not pursued.
  - Part 0: the picture script was copied with `cp` from the agent's scratch folder, where it had been written with the file-writing tool and tried before the run (same hash), instead of being written again.
  - Part 1 step 3: the pasted picture was the owner's screen capture, not `words.png` (see above); `image_bytes` was therefore 33480, not 4489.
- **Not shown:** the paper clip's tooltip (above); WebP and GIF pictures, the limit of 8 images per request and the server's `payload_too_large` (covered by the unit tests, left out on purpose).
