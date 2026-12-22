# Run record P4b: the release 1.0.0 (22 December 2026)

Lot P4b (decision D-123) runs in two parts. **Part 1** was done by the agent on the Windows PC on 22 December 2026, without a question to the owner: the security fixes, the README's leftovers, the package of the day and the documents. **Part 2** is the owner's: the full human test on the Mac, then on the Windows PC, then the publication in the two stores by Trusted Publishing. This file is the script of part 2 and its record; each step is filled in as it is played.

## 1. Part 1: what was done

- **The security review's findings**, F1 to F16, each fixed with its test or said where its fix is a sentence: `docs/SECURITY.md` (its table says the state of each one), tests in `test/security.test.ts` by finding number. No high finding; nothing found lets the model or a project write at once a file that steers the agent or that another program runs.
- **Still to review**, answered: the hooks and the start model (nothing to change), `npm audit` (15 advisories down to 9 moderate of the development tools, none in the package), the package's file list, the stores' Trusted Publishing (one point for the owner, below).
- **The three small faults** of the dress rehearsal and the **flaky test** of `test/session-questions.test.ts`: fixed (D-123 points 16 and 18).
- **The README:** the privacy bullets of F1, F5 to F8, F10, F12 to F16, the protected files of F3 and F4, the language sentence of D-061, the version 1.0.0.
- **The documents:** D-123 with every choice marked **(chosen)**, lessons 161 and 162, `docs/ARCHITECTURE.md`, `docs/handoffs/SERVER.md` section 32, `docs/SESSION/PLAN-EXTENSION.md`, `AGENTS.md`'s identifiers.

**The suite at the end of part 1:** 2 445 tests, 2 434 pass, 11 skipped, 0 fail (40 seconds), against 2 407 at the start. `npm run lint` and `npm run format` clean. The untouchable files: `src/transport.ts`, `src/keys.ts`, `src/chat.ts`, `src/desktop.ts`, `src/store.ts` unchanged; `src/sse.ts` (F9) and `src/discovery.ts` (F13) changed for a security finding, with the owner's consent given in advance (her answer 4).

### The package of the day

`assistant-cabinet-coder-1.0.0.vsix`, built on the Windows PC on 22 December 2026 from the working folder of part 1:

- **69 files (as `vsce` counts them), 591 812 bytes.**
- **SHA-256 `57dc29cd4dacceb341cef1aa07b6500c200a1d7537cc50575d5a9448b87c20fb`.**
- The files: `extension/package.json`, `extension/readme.md`, `extension/LICENSE.txt`, `extension/images/icon.png`, `extension/images/panel.svg`, `extension/media/panel.css`, `extension/media/panel.js`, and the 60 compiled modules `extension/out/src/*.js`; plus the package's own `[Content_Types].xml` and `extension.vsixmanifest`. **No source map, no test, no fixture, no document** besides the README and the licence.

The package the human test plays and the stores publish is built again from the commit the owner makes, so its SHA-256 is written again in section 4 before her yes.

## 2. Decisions waiting for the owner (not asked during part 1)

1. **Open VSX's first version needs a token** (D-123 point 20, `docs/SECURITY.md` section 9). Open VSX's Trusted Publishing accepts only an extension that already has a version there, and the namespace `assistantcabinet` is created with a token. Recommended: one token, made by her, typed in her own terminal for the first publication and deleted at once; Trusted Publishing for every later version. The other way: the Marketplace alone for 1.0.0, Open VSX at 1.0.1.
2. **F13 on Windows** (`docs/SECURITY.md`): keep "the file is trusted as the installer left it", and ask the server project what rights its installer sets (asked in `docs/handoffs/SERVER.md` section 32). Recommended: keep it.
3. **A slow test seen once** (D-123 point 19): `test/session-background.test.ts`, "says that a closed tab's command goes on, and writes its end in its file", failed once under load, then passed five times. Recommended: leave it, and look at it again if it fails a second time.
4. **The 9 moderate advisories** left in the development tools: recommended to keep them (the fix would remove Trusted Publishing).

**Answered on the Mac, 22 December 2026 (D-124):** the four recommendations chosen (one Open VSX token for 1.0.0 only, typed by her and deleted at once; F13 kept and asked of the server project; the slow test left; the advisories kept); the faults of the Mac's part go into the README now, their fixes into a lot after 1.0.

## 3. Part 2: the human test

**How it runs.** The agent prepares each machine itself and gives the owner one step per message, with the text to paste ready to copy. Nothing needs to be done faster than about 20 seconds. Screenshots are sent as they are, never renamed; the agent writes here which step each one shows. What the agent can check itself (the log, the files, the stub's console) is never asked of her. Every step for the Mac goes into one file that the agent puts on the Mac itself; the thread only names that file.

**The Mac's part is played by an agent on the Mac** (the owner, 22 December 2026), from `docs/SESSION/SESSION-P4b-mac.md`: it checks the Mac itself (its screen, the log, the files), so the owner sends no screenshot from the Mac. The PC's agent put the test's material in `~/p4b-test` on the Mac (the package, SHA-256 `57dc29cd...c20fb`, a test project, a launcher for a clean VS Code), then took back its own access to the Mac (lesson 163).

**The Mac's server, read on 22 December 2026:** package 0.1.21, `http://192.168.75.1:1975` (plain HTTP on the travelling switch, `AUTH_MODE=off`), the editor's default `coder-medium`, licence active; `server.env` is `-rw-r--r-- root` (F13 accepts it).

### 3.1 On the Mac (VS Code in a clean profile, the Mac's server)

| #   | Step                                                                                                                                                                   | What the agent checks                                                                        | Result                                                                     |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| 1   | Install the package in a clean profile; the first start's notice; **Open the Panel**.                                                                                  | The notice; the status bar **Cabinet: connected** (screenshot).                              | Passed (3.1.1)                                                             |
| 2   | **Test Connection**.                                                                                                                                                   | The report with the plain-HTTP warning (F1): the Mac's server is `http://192.168.75.1:1975`. | Passed, with a note (3.1.1)                                                |
| 3   | A plain question in a new conversation.                                                                                                                                | The answer, its timings.                                                                     | Passed                                                                     |
| 4   | The three agent tasks of the test project: one **Accept**, one **Reject**, one **Undo**; one stopped with the stop button.                                             | The files after each; the log's `call=` lines.                                               | Passed                                                                     |
| 5   | An edit of three changes: one rejected in the panel, the others accepted, then **Undo**.                                                                               | The file before and after.                                                                   | Passed (3.1.1)                                                             |
| 6   | Ask the agent to change `.github/workflows/ci.yml` in **Accept edits** (F4).                                                                                           | The edit waits, with "Waiting for you: another program runs this file later...".             | Passed, cosmetic note (3.1.1)                                              |
| 7   | A picture attached, enlarged, walked, closed with Escape; a document (a PDF) read.                                                                                     | Screenshot.                                                                                  | Passed; a limit of windows of several folders (3.1.1)                      |
| 8   | A role chosen; an `@` reference; the open file and a selection as context; the Effort row.                                                                             | The log's `role=1`, `mentions=`, `selection=`, `effort=`.                                    | Passed                                                                     |
| 9   | An edit that breaks a caller, seen through the editor's problems; **Fix with Cabinet Coder** on an error.                                                              | The problems' note ("1 error in 1 open file").                                               | Passed (3.1.1)                                                             |
| 10  | A message queued while the agent works; a message too long, held.                                                                                                      | The queue, the held line.                                                                    | Passed                                                                     |
| 11  | Two tabs, each with a task; one closed and reopened from History; a reload of the window.                                                                              | The tabs and conversations kept.                                                             | Passed                                                                     |
| 12  | **Cmd+Esc** (Focus Input).                                                                                                                                             | Whether the key reaches VS Code (P4d's question); if not, the README's other key.            | Fault: the key never reaches VS Code; README now names the palette (3.1.1) |
| 13  | A test that fails, corrected and passing, with its two clicks on **Run**; a long command stopped; a command in the background.                                         | The cards, the terminal.                                                                     | Passed                                                                     |
| 14  | One outside repository copied, then `/review`.                                                                                                                         | The copy in the extension's storage; the copy's git settings (F10).                          | Passed (3.1.1)                                                             |
| 15  | In **Plan**: a plan, **Carry Out the Plan**; then a short answer that is not a plan, without the choices.                                                              | The choices only under the plan (the fixed fault).                                           | Passed (3.1.1)                                                             |
| 16  | A licence refusal against the server project's test server of the Mac (prepared by that project).                                                                      | The sentence with its date; nothing sent again.                                              | Not played: waits for the server project (the owner's choice)              |
| 17  | Dictation and one calculation, if the desktop application of the day offers them; otherwise said as waiting for the desktop 0.3.0 (not a fault, the owner's answer 6). | The cards.                                                                                   | Passed with the desktop 0.3.0 (3.1.1)                                      |
| 18  | Owed by P8m: the walk from nothing (download to first useful answer).                                                                                                  | The times.                                                                                   | Measured (3.1.1)                                                           |

#### 3.1.1 What the Mac's agent saw (22 December 2026, 19:20 to 20:45)

Played by the agent on the Mac from `docs/SESSION/SESSION-P4b-mac.md`, on the package of section 1 (SHA-256 checked `57dc29cd...c20fb`), VS Code 1.151.1 in a clean profile (`~/p4b-test`), macOS 27, the Mac's server 0.1.21, the desktop application **0.3.0** (installed the same day). The owner clicked and pasted; the agent read the screen (`screencapture`), the extension's log and the project's files. No screenshot was sent from the Mac.

- **1.** Installed by **Install from VSIX...** at 19:22:35; connected at 19:22:36 (models and the two roles read); `coder-medium` chosen by itself.
- **2.** The extension reached the server by `http://127.0.0.1:1975`: with `SERVER_BIND_ADDRESS=192.168.75.1`, discovery takes the loopback on the same computer (`discovery.targetUrlFor`, server D-074), so no warning is right there; the session file's expectation was wrong. With `assistantCabinetCoder.serverUrl` set to `http://192.168.75.1:1975` in the test profile, the report showed the plain-HTTP warning (F1). The setting was removed afterwards.
- **3.** Answer in French (the desktop's locale, D-061), 7 steps in 5 s, the timings in the log.
- **4.** Accept (the discount fixed, `npm test` run after **Run**, "Tests passed after the last change"); Reject (file unchanged); Accept then **Undo** (`undone`, file back); a long task stopped (`Stopped.`, `code=cancelled`, nothing written).
- **5.** The owner first accepted everything and undid it, then asked again: one change rejected, **Accept** applied the other (`changes=2 refused=1`: the model's edit made two changes, not three), **Undo** put `src/receipt.js` back as it was.
- **6.** In **Accept edits**, the edit of `ci.yml` waited with "Waiting for you: another program runs this file later by itself (a pipeline, a git hook, the shell or the editor)." (`risk=runs_later`), rejected, file untouched. **Cosmetic:** the proposal's view shows "UTF-8 with BOM" in the status bar for a file without a BOM (seen again in step 9).
- **7.** Two pictures to `coder-large` (`images=2`), the total 155.00 read right, enlarged, walked, closed with Escape. The PDF: the owner added the desktop's documents folder by **File > Add Folder to Workspace...**. **Limit of a window of several folders:** the window became an untitled workspace, the extension started again, the panel showed none of the earlier conversations and the model went back to `coder-medium` (VS Code keeps an extension's storage per workspace: the conversations were still on disk, in the first workspace's storage); a short path (`notes/...`) is read in the first folder only (`workspace.resolvePath`), and with the full path the model answered without a tool call that it cannot read outside the project. Through the `@` menu (which searches every folder) the PDF was read `via=desktop` and summed up right.
- **8.** `role=1`, `mentions=1`, `selection=1`, `effort=medium` in the log.
- **9.** A `jsconfig.json` (`checkJs`) put in the test project by the agent, so that the editor reports JavaScript errors. The agent saw the problems after each edit (`problems=7` down to `1`); **Fix with Cabinet Coder** filled the box (`call=fix_with insert=1 problems=1 errors=1`), as designed and written in the README: the agent's step had said it would send.
- **10.** A queued message joined the answer (`queued=1`, then `joined=1`); a paste of 289 kB was held (`chars=307307 limit=58982`).
- **11.** Two tabs, one closed and opened again from History, a reload: the three tabs and their answers came back (`call=tab` `new`, `close`, `open`, `restore`).
- **12.** **Fault:** **Cmd+Esc** never reaches VS Code on this Mac: in **Keyboard Shortcuts**, **Record Keys** shows only `cmd`. Neither VS Code nor the desktop application binds the key. The README now says to run **Focus Input** from the Command Palette or to give it a key of one's own (D-124).
- **13.** A failing test (added by the agent to the test project), run, fixed, run again (4 of 4); `sleep 300` stopped after 8 s; `sleep 90` in the background as number 1, with **Show** and **Stop**.
- **14.** `is-plain-obj` copied into the extension's storage (main branch only, no tags); F10's settings are given on the copy command, none is left in the copy's `.git/config`. `/review` ran four commands after **Run** and answered.
- **15.** The plan's choices are now **Start in Manual**, **Start in Accept edits**, **Start in Auto**, **Keep planning**, **Ask for a new plan** (the session file still said "Carry Out the Plan"); **Start in Accept edits** carried it out (`formatCents` and its test, tests pass). The short answer (a one-word yes) in **Plan** has no choice. The model removed a test the agent had added (the model, not the extension).
- **16.** Not played: the licence test server belongs to the server project; the owner chose to note it.
- **17.** Dictation through the desktop 0.3.0: `call=dictation audio_ms=9077 end=stopped`, the words in the box. Exact figures: a CSV of the project outside the desktop's folders got the right refusal ("not computed: this file is not in the desktop application's folders..."); with the desktop's Data folder added to the window, the model failed twice (a short path read in the first folder, then invalid arguments): the same limit as step 7. Through a link in the project to the desktop's analysed file, `compute_table` gave 12153.37 for the category Charges, the agent's own count; a first call without the condition showed the warning "Check this figure, it may not be the one asked". The owner: on the PC, with the folder opened directly, the calculation works every time.
- **18.** From nothing but the package on the Mac: install 19:22:35, connected 19:22:36, first useful answer 19:28:04 (5 s of work; the minutes between went to two runs of **Test Connection**). The download from a store is timed at publication.

**Not faults of the extension:** the model called the logo "Anki" (step 7), indented a YAML step wrongly (step 6), kept an alias instead of breaking the caller (step 9), removed a test (step 15).

### 3.2 On the Windows PC (VS Code in a clean portable copy; the Mac's server, then the PC's own)

The same steps 1 to 15, with these differences: commands in PowerShell and Git Bash, **Ctrl+S** in a diff of step 5, **Alt+Y** for step 12, and:

| #   | Step                                                                                                                                                      | What the agent checks                                               | Result |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------ |
| W1  | The address set to `http://` and the Mac's network address, if the Mac's server listens in plain HTTP; otherwise the stub on another port of the network. | The warning in Test Connection, the tooltip, the key's prompt (F1). |        |
| W2  | The licence refusal `ended` against the server project's test server of its section 12.4 (port 1979).                                                     | The sentence; `released` and `missing` the same way.                |        |
| W3  | The Personal edition installed by its own installer, from an account without administrator rights, if its installer exists that day.                      | **Connect VS Code...** to the first answer.                         |        |

## 4. Part 2: the publication (D-133)

Only after both human tests passed. Each step is one message to the owner, with what it does; no token is pasted in the thread or written in a file.

1. **The commit and the branch** (the owner's commands), then the package built again from that commit; its SHA-256 written here: `TO_FILL`.
2. **A GitHub environment `publish`** in the repository's settings, with a deployment rule that allows only tags `v*` (her clicks).
3. **The Marketplace's Trusted Publishing policy** on the publisher `assistantcabinet`: the repository, the workflow's file name, the environment `publish` (her clicks).
4. **Open VSX:** her decision of section 2 point 1; then its trusted publisher at `open-vsx.org/user-settings/trusted-publishers` with the same repository, file and environment.
5. **The pipeline file** `.github/workflows/publish.yml`, written by the agent and shown to her whole for her yes: started by a tag only; `permissions: contents: read` for the workflow and `id-token: write` for the publishing job alone; `environment: publish`; every action pinned to a commit; Node 22; it builds the package, checks its SHA-256 against the one she said yes to, and publishes that file with `npx @vscode/vsce publish --oidc --packagePath ...` and `npx ovsx publish ... --trusted-publishing`.
6. **Her yes to the exact `.vsix`** (its SHA-256), then **her tag** `v1.0.0` (her commands).
7. **The checks** by the agent: both public pages (version, README, icon), a search in a clean VS Code profile's Extensions view and in Cursor's; then `docs/handoffs/DESKTOP.md` gets the two public addresses.
8. **The merges** (her commands): `feat/p4b-release` into `develop`, then `develop` into `main`.
