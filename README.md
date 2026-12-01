# Assistant Cabinet Coder

A VS Code extension that brings the models of an **Assistant Cabinet server** running on your own network into VS Code, in a chat panel of its own with a coding agent. Nothing is sent anywhere else: no telemetry, no other host, no cloud account.

**Status: version 0.10.0, the reasoning given back and work that goes on by itself.** Since 0.10.0 the model gets its own reasoning back between its tool calls (on a server that offers it, from package 0.1.15), a long task goes on by itself up to 100 steps without waiting for you, a failure of the model engine is handled by its kind (sent again, after a pause when needed, then tried again), and **Continue** is only the last resort (see **Reasoning and work without you**). Since 0.9.0 the agent reads the project's own instructions for coding agents (`AGENTS.md` or `CLAUDE.md`), a long conversation is summarised instead of losing its start, and an answer stopped at the step limit can go on with **Continue** (see **Memory and long work**). Since 0.8.0 the agent finds the right place in a large project with few tokens: files found by pattern, the outline of a long file before reading a part of it, where a name is defined and used, and a finer search (regular expressions, files only, context lines, pages); `.gitignore` is honoured (see **Finding one's way**). Since 0.7.0 the agent keeps each request within the chosen model's window: each tool result is bounded, old tool results are left out of the request (never out of the saved conversation), the share of the window used is shown beside the model, a call repeated identically is not run a third time, and a message may take 25 steps (see **The model's tools**). The panel **Assistant Cabinet Coder** (in the right side bar) chats with the server's models and, in a trusted folder, lets the model look at your project with seven tools (read a file, list a folder, search text, find files, outline a file, find a name, propose an edit); **no change is written before you click Accept**. **Stop** closes a request at once (and since 0.9.0 a request the engine failed is sent again, and you are told), and conversations are saved on this computer and come back after a reload (see **The chat panel**). Answers show tables, and every code block has a copy icon. Since 0.6.0 a model that can see is shown pictures: one you paste or attach, and an image file of the project it asks to look at (see **Images**). Since 0.5.0 the extension no longer offers the server's models in VS Code's own chat: the panel replaces it (the older versions 0.2.x did; see **Known limits**).

## What it needs

- VS Code 1.140.0 or newer (the panel is measured on VS Code 1.147.0). In a folder that is not **trusted** (VS Code's Restricted Mode) the panel only chats: its tools stay off.
- No GitHub sign-in and no Copilot plan.
- An Assistant Cabinet server whose administrator has run `cabinet config set IDE_ENABLED=on` and `cabinet restart` (on macOS both are run with `sudo`). Without it the extension says so and offers no model.
- On the computer that runs the server, a server that always listens on `127.0.0.1` (server Lot 27 or newer: the macOS package 0.1.11 and the Windows installer 0.1.28 or newer have it). An older server listens only on its network address, which discovery no longer uses: set `assistantCabinetCoder.serverUrl` for it.
- A key, when the server asks for one (the **Set API Key** command).
- For the model's tools, a model that reports **tool calling** and calls tools the standard way. On the Mac's server of 23 November 2026, `gpt-oss:20b` did the panel's three tasks (read, search, edit) with every call valid; `qwen2.5-coder:14b` wrote its calls as plain text and so never used a tool. A model without tool calling still chats.

## What it does

- Finds your server: the address you set, or, on the machine where the server is installed, the address in the server's settings file.
- Talks to it over HTTP, or over HTTPS with the authority file (`ca.pem`) the administrator gave you, with an API key when the server asks for one.
- Lists the server's models in the panel, refreshes the list when the address, the key or the authority changes.
- **Test Connection** says in plain words whether the server is reachable, whether it has turned on the editor surface, and which models it offers.
- Shows the connection in the status bar and keeps a log of **codes, durations and counts only**.

## The chat panel

**Open it** with the tab **Assistant Cabinet Coder** in VS Code's **secondary side bar**, on the right of the window, beside VS Code's own **Chat** tab; show that side bar with **View > Appearance > Secondary Side Bar** if it is hidden. If your VS Code shows its icon (a speech bubble with angle brackets) in the left activity bar instead, drag it to the right side bar; VS Code remembers where you put it.

What it does:

- **A plain chat** with one of the server's models, chosen in the list at the bottom of the input frame (the list is read again when the address, the key or the authority changes; the last choice is remembered for the workspace). **Enter** sends, **Shift+Enter** starts a new line; the input starts on one line and grows with the text. The arrow button sends; it becomes a square (**Stop**) while a request is open. The buttons show icons only; hover one to read its name.
- **One request at a time.** While a request is open the answer that is coming says **Reading the request** (no word has arrived: the server waits for a free place or the model reads the conversation) or **Answering**, with the seconds since the message was sent. A failure is shown once under the answer, with the same sentences as **Test Connection**; nothing is ever sent again behind your back (the only resend, after a failure of the engine itself, is said under the answer: see **When the model engine fails**).
- **Stop closes the request at once.** The words already received stay, marked **Stopped.** A stop before the first word on a server that says it ends a closed request at every stage (server package 0.1.14 and newer) is also marked **Stopped.**; on an older server, or one that does not say, the note says that the server may finish reading the request before it takes the next one, so the next message may wait a moment.
- **Conversations are saved** on this computer, in the private storage VS Code gives the extension for the workspace (outside your project folder, so they cannot end up in git). They come back after **Developer: Reload Window** or a restart of VS Code. The **+** icon at the top starts another one; the clock icon lists them, newest first, to open one again or delete it with the bin icon (after a confirmation; a deleted conversation cannot be restored). An answer cut off by a closed window is shown as interrupted. A saved file that cannot be read is left untouched and the panel says so.
- The model's text is shown with its headings, lists, **tables** (with their column alignment; a wide table scrolls sideways), code blocks with their language, inline code, bold and italic. Anything that looks like HTML is shown as text, and links are plain text.
- **Every code block has a copy icon** (two sheets, at the top right of the block; its tooltip is **Copy**). A click puts the block's text in the clipboard and shows a check mark for a moment. The text copied is the extension's own copy of the answer, never anything taken from the page.
- **When the conversation is too long** for the model, the sentence gives the server's estimate and the model's window; when the server reports the model's own maximum (server package 0.1.14 and newer), it also says up to how many tokens an administrator can raise that model's window, or that the window is already at its maximum.

**The model's tools.** When the folder is trusted and the chosen model reports tool calling, each message goes with a short instruction (about 670 characters, which ends by asking the model to answer in the language of your last message) and seven tools, and the model may take several steps before it answers: one request per step, at most 100 steps per message (25 before 0.10.0; the panel says so when the limit stops it); only a request the engine itself failed is sent again.

**Within the model's window** (0.7.0). Local models have small windows (often 32768 tokens) and answer worse as their input grows, so the agent keeps each request small:

- each tool result holds at most a quarter of the chosen model's window (counted at 2 characters per token, as the server does: 16384 characters for a window of 32768 tokens); `read_file` stops at a whole line and says where to read on;
- when a request would pass 60 % of the window (in real tokens, measured on the conversation's last request) or 90 % of the server's own limit, the results of the oldest steps are replaced in that request by a one-line note ("removed to save room, call it again if you still need it"), four steps at a time so that the server can reuse what it already read; the three newest steps stay whole, the calls themselves stay, and the saved conversation keeps everything. The log line of such a request gives the count (`masked=`);
- the share of the window the last request used shows beside the model (from the server's own count), in the warning colour from 80 %;
- a call the model makes a third time with the same arguments in one message is not run again (after an edit you accepted, reading the same file again counts as new);
- a PDF, Word, Excel, PowerPoint, OpenDocument or RTF file is not read: the model is told that the desktop application of Assistant Cabinet reads such documents, and the search skips them. Text formats (CSV, Markdown, JSON, plain text) are read like code.

**Finding one's way** (0.8.0). On a project of thousands of files the model finds the right place before it reads:

- `find_files` lists the files whose path matches a pattern (`*.py`, `src/**/*.ts`, `test_*`; a pattern without a slash matches a name in every folder), at most 100 paths with the total;
- `outline` lists the functions, classes and other definitions of a file with their line ranges, so that the model then reads only the part it needs. It asks VS Code's language support first (built in for TypeScript, JavaScript and Markdown; Python, Rust, Go and the rest need their language extension installed) and otherwise uses plain rules on the text (lines that start a `def`, `class`, `fn`, `function`, `struct` and so on, or Markdown headings), and says which;
- `find_symbol` says where a name is defined (file and line range) and, on request, the lines that use it (at most 50), from the language support when it answers, otherwise from the same plain rules and a whole-word search, code before documentation;
- `search_text` takes, besides plain text, an optional **regular expression** (run by the extension's own engine, whose time grows only with the text's length, so no pattern can freeze VS Code; look-around and back-references are refused), a **files-only** mode with the count per file, up to 5 **context lines** around each match, a **file pattern** (`*.rs`), and **pages** of 50 lines; a page that is not the last says so;
- the search, `find_files` and `find_symbol` skip what the project's `.gitignore` files (and `.git/info/exclude`) leave out, besides `.git` and `node_modules`; a folder asked for by name is searched even when it is ignored. A search visits at most 20000 files within 15 seconds and says when it stopped.

**Memory and long work** (0.9.0). A long piece of work keeps its thread with a small local model:

- **The project's own instructions.** With the tools on, each request carries the project's instructions for coding agents: the first that exists of `AGENTS.md` and `CLAUDE.md` at the root of the first workspace folder, read again at every request, after the extension's own short instructions. It takes at most an eighth of the model's window (8192 characters for 32768 tokens); a longer file is cut after a whole line and the model is told that the rest can be read with `read_file`. A line above the input names the file (and says when only its start is read). The file follows the same rules as the tools (inside the folder, not a link that leads outside, a text file under 1 MB). The model changes it only by proposing an edit, like any other file.
- **A summary when the conversation grows.** When the earlier messages would fill more than three quarters of what a request may hold, one extra request asks the chosen model itself for a short summary of them (the newest exchange stays whole); the following requests send the summary in their place. The saved conversation keeps every message: the summary only changes what is sent. It appears, folded, above the answer it was written for; the answer says **Summarising the earlier messages** while it is written, and **Stop** stops it. If it fails, the request goes on without it. Its log line carries `summary=` (how many turns it covers) and the next requests `summarised=`.
- **Many calls at once.** A model may ask for several tools in one step: at most 8 of them run, and their results share half of a request's room (a single call keeps its quarter of the window); the model is told to make the others in its next step. Before 0.9.0 a model that asked for 32 files at once filled the window.
- **When the model engine fails.** Now and then the engine behind the server ends a request with an error or an empty answer (about one request in twenty with `gpt-oss:20b`). The panel sends that request again, up to three times, with a lower temperature, removes what the failed answer wrote, and says under the answer how many times it happened; no tool is run twice. If it still fails, the answer shows **Continue**, which carries on from the steps already done. Other failures (a busy or unreachable server, a conversation too long) are not resent. (Since 0.10.0 this depends on the failure's kind: see below.)
- **Continue.** An answer stopped at the step limit shows a **Continue** button: it sends a short message that asks the model to carry on from where it stopped (typing your own message works too). Since 0.10.0 the limit is a ceiling of 100 steps that the panel reaches without you.

**Reasoning and work without you** (0.10.0). You can do something else while the agent works:

- **The model's own reasoning.** A model that reasons before it answers writes that reasoning first; while it does, the answer says **Thinking**. On a server that offers it (`reasoning_round_trip`, package 0.1.15 and later) the panel keeps each step's reasoning and gives it back, unchanged, with that step's calls in the next requests of the same answer: the server measured that `gpt-oss:20b` breaks its tool calls far less often when it sees its own reasoning (0.4 % of requests failed instead of 12.5 %). The reasoning is saved with the conversation on this computer; the log holds its length only. It is not shown yet.
- **No stop at 25 steps.** The loop goes on by itself, up to 100 steps for one message, without adding any message of its own (a message would make the model forget its reasoning). It ends earlier, with a note, when it **goes round in circles**: three steps in a row whose calls were all refused (the same call a third time, or too many calls in one step). Then send a message to guide it.
- **A long answer stays within the window.** When even leaving out old results is not enough, the chosen model writes a short summary of the answer's own first steps (all but the three newest), which stands in their place in the next requests; the conversation keeps every step.
- **A failure of the engine, by its kind.** The server now names the kind of a failure. A tool call the engine could not read, or an answer with nothing readable, is sent again at once; an engine whose runner stopped or ran out of memory is given 10 seconds first (the answer counts them down; **Stop** cuts the wait short); a reasoning that reached the output ceiling, the engine's own time-out and a model that is not installed are not sent again, and the answer says why. When three resends fail, the panel waits 10 seconds and tries the step again, then 30 seconds and once more; only then does **Continue** appear. When the engine itself refuses a conversation longer than the window, the panel writes one summary and sends the request once more.

**Each tool:**

- `read_file` reads a text file of the project, with line numbers, at most 400 lines and 40000 characters per call (the model asks for the next part); `list_files` lists a folder (without `.git` and `node_modules`, at most 200 entries); `search_text`, `find_files`, `outline` and `find_symbol` as above.
- `propose_edit` proposes to replace one exact passage of a file (or to create a missing file). **Nothing is written before you decide**: VS Code opens the change in its diff view, and the tool's line in the panel shows three icons, **Show the change** (opens the diff again), **Reject** (the file stays as it is and the model is told) and **Accept** (the change is applied by VS Code, the file is saved and shown; **Edit > Undo** or Cmd+Z / Ctrl+Z in that file takes it back, then save). A file you changed without saving, or that changed since the proposal, is not touched and the model is told why.
- Each call is one line in the answer: an icon, a verb (**Read**, **List**, **Search**, **Find**, **Outline**, **Symbol**, **Edit**), the path, the pattern, the name or the searched text, and a short note (lines read, matches, why it failed). A listing of the project folder itself shows the folder's name. The file's content is never shown there. While the model waits, the answer says **Using a tool** or **Waiting for your decision**; **Stop** ends the loop at once, and a change that waits is then not applied.
- **Only inside the project.** A path is resolved on the disk, symbolic links included, and must lie inside one of the open workspace folders: anything outside, a file over 1 MB and a binary file are refused before being read, and the model reads why.
- **Off** in a folder that is not trusted (VS Code's Restricted Mode), with no folder open, or with a model that does not report tool calling: the panel then says so and is a plain chat.

**Images** (0.6.0), with a model whose server entry reports **vision** (on the Mac's server of 29 November 2026, for example `gemma4:12b`, `ministral-3:3b`, `qwen3.8:27b`):

- **Paste** a picture in the input (Cmd+V / Ctrl+V, for example a screen capture), or click the **paper clip** at the bottom left of the input frame and choose PNG, JPEG, WebP or GIF files in VS Code's file dialog. Each picture waits as a small thumbnail above the input, with a cross to remove it, and goes with your next message. Its type is checked on its first bytes, never on its name; a picture larger than 8 MB, another type, or a ninth picture for one message is refused with a short note.
- **The images stay with the conversation**: saved on this computer beside the conversation (in the same private storage), shown again after a reload, deleted with the conversation. While the model can see, every image of the conversation goes again with each message, so you can ask about it later. One request carries at most **8 images** (the server's default limit): beyond that the oldest are left out, a short text stands in their place, and the panel says so once.
- **The tool `view_image`**: in a trusted folder, a model that can see and calls tools also gets this eighth tool and one more sentence of instruction. It looks at a PNG, JPEG, WebP or GIF file of the project (the same rules as the other tools: inside the workspace folders only, at most 8 MB, the type checked on the bytes); its line in the answer reads **View** and the path. The image goes to the model in the message that follows the tool's result.
- **With a model that cannot see** the paper clip is greyed out (its tooltip says why), a pasted picture is not attached, `view_image` is not offered, and a message with pictures still waiting is not sent (the panel says so; your text and pictures stay). The images of an earlier message are replaced by a short text for such a model.

What it does not do yet: no terminal and no document such as a PDF (a later release adds documents, and a description of a picture for a model that cannot see). Dragging a file into the panel is not supported: paste it or use the paper clip.

## Install

Build the package, then install it from the file (no marketplace is involved):

```bash
npm ci
npm run package
```

In VS Code open the Extensions view, choose the `...` menu, then **Install from VSIX...** and pick `assistant-cabinet-coder-0.10.0.vsix`. Then open the panel **Assistant Cabinet Coder** in the right side bar (see **The chat panel**).

On the computer that runs the server nothing needs to be typed except the key, when the server demands one: the extension reads the server's settings file and uses `http://127.0.0.1:<port>`, which the server always opens in plain HTTP, even when HTTPS is on for the network and even when the network address changes or the cable is unplugged. Only a server set to listen on all addresses (`0.0.0.0`) with HTTPS on is reached over HTTPS, on the first name of its certificate, with its own `ca.pem`. From another computer, set `assistantCabinetCoder.serverUrl`.

## Commands

All commands are in the Command Palette under the category **Assistant Cabinet Coder**.

| Command id                             | Title           | What it does                                                                                              |
| -------------------------------------- | --------------- | --------------------------------------------------------------------------------------------------------- |
| `assistantCabinetCoder.manage`         | Manage          | A menu of the five commands below. The status bar item opens it.                                          |
| `assistantCabinetCoder.setKey`         | Set API Key     | Asks for the key (hidden as you type) and keeps it in VS Code's secret storage, one per server address.   |
| `assistantCabinetCoder.clearKey`       | Clear API Key   | Removes the key of the current server from the secret storage.                                            |
| `assistantCabinetCoder.selectCaFile`   | Select CA File  | Picks the public authority file. It refuses a file that is not a certificate or that holds a private key. |
| `assistantCabinetCoder.testConnection` | Test Connection | Calls `GET /health`, then `GET /ide/v1/models`, and shows the result or what to do.                       |
| `assistantCabinetCoder.showOutput`     | Show Output     | Opens the log. Each line holds time, call, status, duration and a machine code. Never text, never a key.  |

## Settings

All settings are **machine-scoped**: a repository's `.vscode/settings.json` cannot point your key at another host.

| Setting                                       | Default | Meaning                                                                                                                                                                                                   |
| --------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `assistantCabinetCoder.serverUrl`             | empty   | Address of the server, for example `http://192.168.1.83:8090`. Empty: use the server installed on this computer, if any.                                                                                  |
| `assistantCabinetCoder.caFile`                | empty   | The public authority file, used for an HTTPS address only. Empty: for a server installed on this computer and reached over HTTPS, its own `ca.pem`; otherwise the authorities your system already trusts. |
| `assistantCabinetCoder.autoDiscover`          | `true`  | Read the settings file (`server.env`, which holds no secret) of a server installed on this computer to find its address.                                                                                  |
| `assistantCabinetCoder.requestTimeoutSeconds` | `900`   | How long to wait with no byte received before a request is abandoned. A long prompt delays the first byte, so the default is generous.                                                                    |

## Privacy and security

- No telemetry. The only network calls go to the server you configured.
- **The chat panel saves its conversations** (your messages and their pictures, the model's answers, and what its tools read or looked at, which the model needs again for the next message) on this computer, in VS Code's private storage for the workspace, readable by your user account only, so that they survive a reload. That is the only thing the extension writes by itself. Delete a conversation from the list of saved conversations (the clock icon, then the bin icon); its pictures are deleted with it.
- **Pictures** go to your server only, inside the request, and only for a model that reports vision. The picture you attach with the paper clip is read by the extension from the file you chose in VS Code's dialog; a pasted one comes from the clipboard. Their names and paths are never sent or logged.
- **A change to your files is written only after your click on Accept**, by VS Code's own edit mechanism (so Undo works). The tools read only inside the open workspace folders, and only in a trusted folder.
- **The copy icon** writes the code block's text to the system clipboard, and only when you click it.
- Nothing else is written anywhere: no code, message, file, image, file name, tool argument or tool result reaches the log or an error message. The log holds codes, durations and counts only (for the tools: their names, among the extension's five, and what became of each call; for a request with pictures: how many and their size in bytes; since 0.9.0, the size in characters of the project instructions sent, never their text, and how many turns a summary covers, never the summary; since 0.10.0, the length of the model's reasoning and of the reasoning given back, never their text, and the kind of an engine's failure).
- **The project's instructions file** (`AGENTS.md` or `CLAUDE.md`) is read only in a trusted folder with the tools on, and sent to your server with each request, like what the tools read. A summary is written by your server's model and saved with the conversation, on this computer.
- What the tools read is sent to your server with the next request, like your messages.
- The API key lives only in VS Code's secret storage and is never printed.
- The extension changes only its own settings and never disables another extension.
- VS Code itself has telemetry settings (`telemetry.telemetryLevel` and four others): review them in VS Code; this extension does not change them.
- **Plain HTTP.** An Assistant Cabinet server speaks plain HTTP unless its administrator turned HTTPS on, and the tower runs with no authentication. Once the editor surface is on, anyone who can reach the server's port can use it, and your source code crosses the network in clear text. On any shared network, ask the administrator for HTTPS (then use **Select CA File** with the `ca.pem` file) and for a key.

## Known limits

- **No inline completion** (the grey suggestions while you type) and **no semantic search**: VS Code needs a Copilot plan for both.
- **Not in VS Code's own chat any more.** Versions 0.2.x offered the server's models in VS Code's chat (Ask, Agent, Plan); there the editor's own prompt took two thirds of a 32768-token window, retried every failure five times and did not pass the stop button on to the extension (measured on VS Code 1.147.0). Since 0.5.0 that part is removed: use the panel.
- **The quality of the agent depends on the model.** A small model may loop, call tools badly or write its calls as plain text (then it never uses a tool). The panel's requests are small (585 to 1 387 prompt tokens in the measured tasks), so a 32768-token window is enough for small and medium tasks.
- **The chat panel's placement is measured on VS Code 1.147.0 only**; older versions may not know the right side bar for extensions and are untested.
- **Remote windows are untested.** The extension runs on the machine where VS Code's window is (`extensionKind` is `ui`), so the key and the local network stay there. SSH and WSL windows have not been tried.
- **macOS: the panel is measured there** (VS Code 1.147.0, November 2026); Windows is untested for the panel. Discovery uses the folder the server's macOS layout names; on Linux there is no discovery and the extension is untested, set `assistantCabinetCoder.serverUrl`.
- **Pictures in the panel are untested on Windows** (0.6.0). A conversation saved with pictures by 0.6.0 cannot be read by 0.5.0, which says so and leaves it untouched; one without pictures still can.
- The declared minimum is VS Code 1.140.0.

## Development

```bash
npm ci
npm test          # cleans the build output, builds, then runs the tests with Node's built-in runner
npm run lint
npm run format
npm run stub      # a stub gateway for demonstrations, see below
```

The modules, their jobs, the data flow of one chat request and where to add a feature are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). The server's contract is [docs/IDE-CONTRACT.md](docs/IDE-CONTRACT.md); it is copied from the server project and never edited here.

`npm run stub -- --mode ok` starts a stub of the server on port 8099. Modes: `ok`, `version-mismatch`, `off`, `key-needed`, `oversize`, `redirect`, `small-model` (like `ok`, plus the model `cabinet-small`), `newer-server` (like `ok`, plus what server package 0.1.14 adds to the model list: the stop flag and each model's maximum window), `reasoning-server` (like `newer-server`, plus the flag of package 0.1.15 that the server takes the reasoning back). Add `--key SECRET` to require a bearer key, `--https FOLDER` to speak HTTPS with a throw-away authority (its public file is written to `FOLDER/ca.pem`), and `--port N` to change the port.

In the panel, start a message with a marker to choose what the stub answers: `[stub:text]` (the default), `[stub:long]` (about a minute of text, to try the stop button), `[stub:markup]` (headings, lists, code blocks and hostile markup that must show as text), `[stub:table]` (a table and two code blocks to copy), `[stub:cut]` (the server drops the connection mid-answer), `[stub:error]`, `[stub:error-http]`, `[stub:empty]`, `[stub:slow]` (the first word comes after 30 seconds with `npm run stub`, to try **Stop** before it), `[stub:split]`, `[stub:tool-call]` (calls one of the tools the request offers, then closes), and `[stub:refuse:CODE]` (the server's refusal of that error code with its status, for example `[stub:refuse:server_busy]`; `context_too_large` carries the guard's numbers). For the panel's tools: `[stub:agent-steps:PATH]` (lists the folder, reads PATH, searches for "a", then answers), `[stub:agent-edit:PATH]` (reads PATH, then proposes to add " [edited by the stub]" to its first non-empty line, or to create PATH when it does not exist), `[stub:agent-loop:PATH]` (reads PATH at every step, one step every 5 seconds with `npm run stub`, to try **Stop**; from its third step the call is the same as before, so the panel answers it "not run again", and since 0.10.0 the loop ends by itself after three such steps, going round in circles), `[stub:agent-bad-args]` (a call whose arguments are not JSON, then an answer), `[stub:agent-reason:PATH]` (reasoning before each of two reads of PATH; with mode `reasoning-server` it closes normally, otherwise it says its earlier reasoning did not come back), `[stub:fail:KIND]` and `[stub:fail-stream:KIND]` (the engine's failure of that kind, for example `tool_call_parse` or `runner_stopped`, as a refusal or inside the stream) and `[stub:engine-overflow]` (the engine's own refusal of a conversation longer than the window). `npm run stub` prints one line per chat request and per answer's end (a number, the scenario, the model, the count of tools, the duration), never a message. The stub's models are `cabinet-chat` (tools), `cabinet-code` (tools and vision) and `cabinet-plain` (neither); mode `small-model` adds `cabinet-small` (window 32768, output ceiling 16384, tools, no vision), the shape of a server's 32768-token code models.
