# The morning of 21 December 2026: the human tests of the night's lots, then git

> **Launch in a new chat tab**, on the Windows PC, in this repository, on the branch `feat/p8-night` (nothing of the night is committed yet: the owner commits at the end of this session). Written at the end of the night of 20 to 21 December 2026 (D-101).

## Read first, once

`AGENTS.md`, `docs/HUMAN-TESTS-PROTOCOL.md`, `docs/LESSONS.md` (all of it, lessons 143 to 146 are the night's), then the night's log in `docs/SESSION/SESSION-P8-night.md` (section **The night log**) and the decisions D-102 to D-105 in `docs/DECISIONS.md`.

## The starting point

- **Done in the night, not yet tested by the owner:** P8g (0.39.0, D-102), P8h (0.40.0, D-103), P8i (0.41.0, D-104), P8j (0.42.0, D-105). Tests 2 197 (2 187 pass, 10 skipped, 0 fail), `npm run lint` clean, `npm run format` run. The package `assistant-cabinet-coder-0.42.0.vsix` is at the repository's root (built at 23:36).
- **Left out, whole:** P8k and P8l, because their measures need a model and the Mac's server refused every connection all night (from 22:36 to 23:33 at least). Their files are aligned (`SESSION-P8k-official-documentation.md`, `SESSION-P8l-see-the-page.md`; P8l's step 1, the finding on Windows, is written there).
- **Measures made once the Mac woke (21 December, 00:09 to 00:25):** task 46 in French, as often as in English (D-102 point 6); Edit Selection's twenty changes, `coder-mini` 17 of 20 and `coder-medium` 19 of 20, every change under 1.6 s (D-103 point 10, new bench `test/bench/inplace-task.ts` and its test). Tests now 2 199 (2 189 pass, 10 skipped, 0 fail). **Still owed:** `propose_memory` (not built; listed in `SESSION-P8m-dress-rehearsal.md`).

## The order

1. **The server.** The agent checks itself that `http://192.168.75.1:1975` answers (`curl -s -o /dev/null -w "%{http_code}" --max-time 5 http://192.168.75.1:1975/health`). If it does not, one line to the owner: the tests need the Mac's server running; nothing else is asked, no command for the Mac is written in the thread.
2. **The test profile, prepared by the agent alone:** a separate VS Code profile `C:\Users\elise\p8-night-test` (its own `--user-data-dir` and `--extensions-dir` below it, as `C:\Users\elise\p8f-test` was for P8f), the package 0.42.0 installed in it, the server's address, the theme Dark Modern, the editor's own chat hidden; the invented projects each test file describes, written by the agent. The normal VS Code and Cursor are never touched. The agent starts and closes the window itself.
3. **The human tests, in the lots' order**, each from its file, **one step per message**, every text to paste written in full in the message that asks for it:
   1. `docs/human-tests/P8g-rules-and-memory.md` (about 15 minutes);
   2. `docs/human-tests/P8h-edit-in-place.md`;
   3. `docs/human-tests/P8i-display-and-export.md` (about 10 minutes);
   4. `docs/human-tests/P8j-accessibility.md` (about 10 minutes): **the message that asks to turn the Narrator on says, in the same message, that Ctrl+Windows+Enter turns it on and the same keys turn it off**, that nothing is installed and no setting stays changed.
4. After each test, the agent writes its **run record** in the test's file (as P8f's), from the screenshots, the log and the files, never from what the owner is asked to have seen in a few seconds. A fault found is corrected on the branch, with its test, before the next lot's test, or written as owed.
5. **The night's choices.** After the tests, the agent shows the owner the list below in one message and asks which, if any, she wants undone; nothing is undone without her word.
6. **Git, once, at the end** (after reading `git status` and `git log` again): the full commands below, adjusted to what the morning changed, in one message, in their own code block.
7. **Clean up:** the profile `C:\Users\elise\p8-night-test` and everything in it, the files the agent put in its scratchpad; say what was removed. Then align `SESSION-P8m-dress-rehearsal.md` with the morning's results.

## Every choice of the night, marked (chosen)

- **P8g (D-102):** the user's rules in a file `my-rules.md` in the extension's own storage, opened by **Manage > Your Rules**; a folder's `AGENTS.md` sent only with `read_file` and `propose_edit` in that folder; the heading `## Remembered for the agent` in the project's file; the project's file is the one the agent reads (`CLAUDE.md` when it is alone); **Remember this** on the user's messages only; `propose_memory` not built (no measure possible).
- **P8h (D-103):** a box at the top (`showInputBox`), not a comment thread; the key **Ctrl+Alt+K** (**Cmd+Option+K** on macOS), since Ctrl+Shift+I is taken and Ctrl+Alt+E is AltGr+E, the euro sign of a French keyboard; the model's least reasoning level; 30 lines of context on each side; 40 000 characters at most; **Accept** writes into the open document without saving it; the editor's context menu left out (a test of P5c keeps that menu for the review).
- **P8i (D-104):** the five kinds of colour and what counts as a name; the debugger's value colours as the theme's, three made darker in light themes; the diff of an edit's card left without colours; words, not icons, for **Insert**, **New File**, **Open the Diagram** and **Export**; **Export** shown on hover in History, and a command for the tab shown.
- **P8j (D-105):** headings with no text, placed after a message's images; nothing said when another tab is shown; **Go to the Last Answer** with no key of its own.

## The git commands (as the night leaves the tree; the morning agent writes them again after `git status`)

In Git Bash:

```bash
cd /c/Users/elise/Documents/CURSOR/AssistantCabinetCoder
git status
git add src media package.json package-lock.json test
git commit -m "feat: add your rules, Edit Selection, coloured code with export, and the panel for the keyboard and screen readers (0.42.0)"
git add AGENTS.md README.md docs
git commit -m "docs: record the night's lots P8g to P8j, their decisions, lessons and human tests (D-102 to D-105)"
git push -u origin feat/p8-night
```

After the four human tests passed and the owner validated them:

```bash
cd /c/Users/elise/Documents/CURSOR/AssistantCabinetCoder
git checkout develop
git merge --no-ff feat/p8-night -m "chore: merge the night's lots P8g to P8j (0.42.0) into develop"
git push origin develop
```

No attribution of any kind in a commit, a branch or a push.

## The morning log (21 December 2026, 00:20 to 01:15)

The owner asked for the morning to run to the end without a question. The Mac's server answered (`/health` 200). The agent made the profile `C:\Users\elise\p8-night-test` (package 0.42.0, the server's address, Dark Modern, the editor's own chat off), started its window with a DevTools port and **played the four human tests itself**, with real keys and clicks, reading a screenshot after each step (lesson 147). Each test's run record is in its file.

- **P8g:** passed after one correction (Remember this did not show `AGENTS.md`; now it opens it at the new line).
- **P8h:** passed, nothing changed.
- **P8i:** passed after two corrections (the export's day was the UTC one; the bar of a code block cut "mermaid" in two in the narrow panel); the test's "beside" changed.
- **P8j:** passed after two corrections (Go to the Last Answer lost the keyboard and moved the whole page; a long file's pill was wider than the panel), its step 1 rewritten (Shift+Tab in the message box changes the mode). **Open for the owner:** the Narrator's voice (steps 2 and 3), which the agent cannot hear.
- **Tests:** 2 205 (2 195 pass, 10 skipped, 0 fail), from 2 199; `npm run lint` clean, `npm run format` run. One full run saw `test/session-background.test.ts` time out once while the test window was busy; alone it passed three times out of three, and the next full run passed.
- **The package** `assistant-cabinet-coder-0.42.0.vsix` was built again with the corrections (same version).
- **The night's choices:** listed to the owner; none undone without her word.
- **Owed, outside the night's lots:** `repositories.copyDay` gives the UTC day (D-083); in a fresh profile the panel starts on `cabinet-small`, the server's default alias (`models.startModel`, D-064, against D-035).
- **Cleaned:** the profile `C:\Users\elise\p8-night-test` (window closed, folder removed) and the scratchpad (driver scripts, screenshots, the suite's output).

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
