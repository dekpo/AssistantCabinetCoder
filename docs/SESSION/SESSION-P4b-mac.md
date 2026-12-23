# Lot P4b, part 2 on the Mac: the human test of 1.0.0

Launched by the owner in a new chat on the Mac (22 December 2026), on the branch `feat/p4b-release`. This file stands on its own. Talk to the owner in French, in plain words; every file stays English. Read `AGENTS.md`, `docs/LESSONS.md` (all of it, 161 to 163 above all), D-123 in `docs/DECISIONS.md`, `docs/SECURITY.md` and `docs/human-tests/P4b-release.md` before the first step.

## Where things stand

- **Part 1 is done** on the Windows PC (D-123): every security finding fixed or said, version 1.0.0, 2 445 tests with 0 failure, lint and format clean, the documents written. The branch `feat/p4b-release` holds it.
- **The package to test** is already on this Mac: `~/p4b-test/assistant-cabinet-coder-1.0.0.vsix`, SHA-256 `57dc29cd4dacceb341cef1aa07b6500c200a1d7537cc50575d5a9448b87c20fb` (built on the PC from the branch's content; check the SHA-256 first). Do not build another one for the test: a package built on another machine has another SHA-256.
- **Beside it, in `~/p4b-test`** (put there by the PC's agent, to be removed by you at the end of the Mac's part): `project`, a small Node test project in a git repository of its own (one commit; `npm test` has one failing test on purpose: `applyDiscount` treats 10 as 1000 %; `src/receipt.js` calls it; `.github/workflows/ci.yml` for the protected-file step; two pictures in `images`); and `open-test-vscode.command`, which opens VS Code with its own settings and extensions in `~/p4b-test/vscode-data` and `~/p4b-test/vscode-extensions`, on `project`. The owner's own VS Code is never touched.
- **The Mac's server** (read on 22 December 2026, read only): package 0.1.21, `http://192.168.75.1:1975`, `AUTH_MODE=off`, the editor's default `coder-medium`, licence active. The extension finds it by itself from `server.env`. It is plain HTTP on the network, so **Test Connection must show the new warning** (F1).
- **The server is shared with the desktop application**: never restart or change it; every server step is the owner's.

## How the test runs

- **One step per message** to the owner, each written in full in that message (the commands, the text to paste, where to click); never "as above".
- **The owner sends no screenshot and is never asked what she saw.** You check the Mac yourself: `screencapture` of the screen, the extension's log (in `~/p4b-test/vscode-data/logs/`, its output channel **Assistant Cabinet Coder**), the project's files, `git -C ~/p4b-test/project diff`. You can ask her only for unhurried clicks and texts to paste; nothing faster than about 20 seconds.
- **Git is hers**: read-only `git status`, `git log`, `git diff` only; every other git command is given to her in full.
- **A fault found** is written in the run record with what you saw; a fix is made only if she says yes, on this branch, with its test, the full suite run once at the end, and `npm run lint` and `npm run format` clean. An existing test is never edited to make it pass.

## The steps

The table of section 3.1 of `docs/human-tests/P4b-release.md`, in order, filling its **Result** column. Notes for some steps:

1. **Install:** through the Extensions view's **Install from VSIX...** in the clean VS Code (the newcomer's way), then the first start's notice and **Open the Panel**.
2. **Test Connection:** the plain-HTTP warning, the note that the address came from the server's settings file.
3. to 5. **The agent's work** on `project`: fix the failing test (Accept), a change she rejects, an Undo, a stop; an edit of three changes reviewed change by change.
6. **F4:** ask the agent, in **Accept edits**, to add a step to `.github/workflows/ci.yml`: the edit must wait with "Waiting for you: another program runs this file later by itself...".
7. **Pictures:** attach `images/order-screen.png` and `images/logo.png`, enlarge one, walk, Escape. A document is read only if the desktop application has analysed one; otherwise write "not played".
8. to 15. As written in the table. Step 12: whether **Cmd+Esc** reaches VS Code (P4d's question); if not, say in the record that the README's other key is the way.
16. **The licence refusal:** the test server in `~/server-licence-test` (port 1978) belongs to the server project and is stopped; never start or change it from here. Ask the owner whether the server project can start it; if not, write "not played: waits for the server project".
17. **Dictation and a calculation** need the desktop application 0.3.0: if it is not installed, write "waits for the desktop 0.3.0" (the owner's answer 6: not a fault).
18. **The walk from nothing** (owed by P8m): the times from the install to the first useful answer.

## The decisions waiting for her

Section 2 of `docs/human-tests/P4b-release.md`, four points, each with its recommendation. Ask them one at a time, after the steps, recommended option first; write her answers as D-124 (next free decision; next free lesson 164).

## The end of the Mac's part

1. The run record's section 3.1 filled in, her answers in D-124, lessons if any.
2. `~/p4b-test` removed (the clean VS Code closed first), and anything else you put outside the repository; say so.
3. The git commands for her, in full: add the changed files by name, one commit `docs: record the Mac's part of the release's human test`, `git push`.
4. Tell her that the Windows part (section 3.2) and the publication (section 4) continue on the Windows PC, from `docs/SESSION/SESSION-P4b-release.md`. Publish nothing from the Mac.
