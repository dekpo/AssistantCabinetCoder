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

## 3. Part 2: the human test

**How it runs.** The agent prepares each machine itself and gives the owner one step per message, with the text to paste ready to copy. Nothing needs to be done faster than about 20 seconds. Screenshots are sent as they are, never renamed; the agent writes here which step each one shows. What the agent can check itself (the log, the files, the stub's console) is never asked of her. Every step for the Mac goes into one file that the agent puts on the Mac itself; the thread only names that file.

**The Mac's part is played by an agent on the Mac** (the owner, 22 December 2026), from `docs/SESSION/SESSION-P4b-mac.md`: it checks the Mac itself (its screen, the log, the files), so the owner sends no screenshot from the Mac. The PC's agent put the test's material in `~/p4b-test` on the Mac (the package, SHA-256 `57dc29cd...c20fb`, a test project, a launcher for a clean VS Code), then took back its own access to the Mac (lesson 163).

**The Mac's server, read on 22 December 2026:** package 0.1.21, `http://192.168.75.1:1975` (plain HTTP on the travelling switch, `AUTH_MODE=off`), the editor's default `coder-medium`, licence active; `server.env` is `-rw-r--r-- root` (F13 accepts it).

### 3.1 On the Mac (VS Code in a clean profile, the Mac's server)

| #   | Step                                                                                                                                                                   | What the agent checks                                                                        | Result |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------ |
| 1   | Install the package in a clean profile; the first start's notice; **Open the Panel**.                                                                                  | The notice; the status bar **Cabinet: connected** (screenshot).                              |        |
| 2   | **Test Connection**.                                                                                                                                                   | The report with the plain-HTTP warning (F1): the Mac's server is `http://192.168.75.1:1975`. |        |
| 3   | A plain question in a new conversation.                                                                                                                                | The answer, its timings.                                                                     |        |
| 4   | The three agent tasks of the test project: one **Accept**, one **Reject**, one **Undo**; one stopped with the stop button.                                             | The files after each; the log's `call=` lines.                                               |        |
| 5   | An edit of three changes: one rejected in the panel, the others accepted, then **Undo**.                                                                               | The file before and after.                                                                   |        |
| 6   | Ask the agent to change `.github/workflows/ci.yml` in **Accept edits** (F4).                                                                                           | The edit waits, with "Waiting for you: another program runs this file later...".             |        |
| 7   | A picture attached, enlarged, walked, closed with Escape; a document (a PDF) read.                                                                                     | Screenshot.                                                                                  |        |
| 8   | A role chosen; an `@` reference; the open file and a selection as context; the Effort row.                                                                             | The log's `role=1`, `mentions=`, `selection=`, `effort=`.                                    |        |
| 9   | An edit that breaks a caller, seen through the editor's problems; **Fix with Cabinet Coder** on an error.                                                              | The problems' note ("1 error in 1 open file").                                               |        |
| 10  | A message queued while the agent works; a message too long, held.                                                                                                      | The queue, the held line.                                                                    |        |
| 11  | Two tabs, each with a task; one closed and reopened from History; a reload of the window.                                                                              | The tabs and conversations kept.                                                             |        |
| 12  | **Cmd+Esc** (Focus Input).                                                                                                                                             | Whether the key reaches VS Code (P4d's question); if not, the README's other key.            |        |
| 13  | A test that fails, corrected and passing, with its two clicks on **Run**; a long command stopped; a command in the background.                                         | The cards, the terminal.                                                                     |        |
| 14  | One outside repository copied, then `/review`.                                                                                                                         | The copy in the extension's storage; the copy's git settings (F10).                          |        |
| 15  | In **Plan**: a plan, **Carry Out the Plan**; then a short answer that is not a plan, without the choices.                                                              | The choices only under the plan (the fixed fault).                                           |        |
| 16  | A licence refusal against the server project's test server of the Mac (prepared by that project).                                                                      | The sentence with its date; nothing sent again.                                              |        |
| 17  | Dictation and one calculation, if the desktop application of the day offers them; otherwise said as waiting for the desktop 0.3.0 (not a fault, the owner's answer 6). | The cards.                                                                                   |        |
| 18  | Owed by P8m: the walk from nothing (download to first useful answer).                                                                                                  | The times.                                                                                   |        |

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
