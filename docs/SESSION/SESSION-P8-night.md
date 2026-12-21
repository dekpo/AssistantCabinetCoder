# The night of 20 to 21 December 2026: lots P8g to P8l in a row, without the owner

> **Ready to launch:** P8f is merged into `develop` (`1dfa6ab`, 0.38.0) and the owner created the branch `feat/p8-night` from `develop` before going to bed. Written on 20 December 2026 at the end of P8f, from decision **D-101** (read it first: it says what this night lifts and what it does not).

The owner is asleep. **No question is put to her during the night, in any form** (no question tool, no "shall I", no waiting for an answer): she validated the recommendations in advance. Where a doubt remains, take the recommended option, mark it **(chosen)** in the lot's decision, and list it in the morning file so that she can undo it.

## Read first, once

`AGENTS.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/PRODUCT-VISION.md`, `docs/DECISIONS.md` (at least D-090 and D-094 to D-101), `docs/LESSONS.md` (all of it; 140 to 143 were written by P8f), `docs/ARCHITECTURE.md`, `docs/HUMAN-TESTS-PROTOCOL.md`, `docs/SPIKE-FINDINGS.md`, `docs/SESSION/COMMON-RULES.md`. Then each lot's own file when its turn comes; this file wins over theirs where they differ (their "Ready to launch", their branch, their "To decide with the owner").

## The starting point

- Branch `feat/p8-night` (check with `git branch --show-current`; if it is not there, work on nothing, write the reason in the night log and stop: git is the owner's).
- Baseline: **2 120 tests, 2 110 pass, 10 skipped, 0 fail**. Next free decision **D-102**, lesson **144**, bench task **47**. Version 0.38.0.
- The Mac's server `http://192.168.75.1:1975` (0.1.19), models `coder-mini`, `coder-medium`, `coder-large` (sees), `coder-compact`; never a `cabinet-*` model for the panel (D-035). If the server cannot be reached, a measure waits: the lot's tool is then **not offered** by default (lesson 140's switch), and the log says the measure is owed.

## The order

Each lot is **finished before the next begins** (D-101 point 3): code, tests, full suite (`npm test`), `npm run lint`, `npm run format`, the README's part, its decision, its lessons, its human test written in `docs/human-tests/` (not played), its version, the night log below. A lot that cannot be finished cleanly is left out whole (its files put back with the editing tool) and the log says why; then go on with the next.

| Order | Lot                                   | File                                         | Version | Estimate |
| ----- | ------------------------------------- | -------------------------------------------- | ------- | -------- |
| 0     | What P8f's human test left            | this file, below                             | 0.39.0  | 1 hour   |
| 1     | P8g, rules and memory                 | `SESSION-P8g-rules-and-memory.md`            | 0.39.0  | 7 hours  |
| 2     | P8h, edit in place                    | `SESSION-P8h-edit-in-place.md`               | 0.40.0  | 7 hours  |
| 3     | P8i, colours, diagrams, export        | `SESSION-P8i-display-and-export.md`          | 0.41.0  | 6 hours  |
| 4     | P8j, accessibility                    | `SESSION-P8j-accessibility.md`               | 0.42.0  | 6 hours  |
| 5     | P8k, official documentation (if time) | `SESSION-P8k-official-documentation.md`      | 0.43.0  | 6 hours  |
| 6     | P8l, see the page (if time)           | `SESSION-P8l-see-the-page.md`                | 0.44.0  | 8 hours  |

A version is the one of the last lot finished: if P8i is the last, the package is 0.41.0. The version's named places: `package.json`, `package-lock.json`, `test/manifest.test.ts`, the README's install line, the bench's `extensionVersion`.

## Step 0: what P8f's human test left (with P8g's version)

1. **A question answered stays in sight.** Today a card of `ask_user` answered is folded with the other steps once the answer has three steps or more (`session.FOLD_MIN_STEPS`), and the owner did not see that she had answered. Keep it out of the fold: below the line **Worked … steps**, the card answered (its question and the choice, the words or "You let the agent decide."), the rest folded as now. New tests in `test/webview-questions.test.ts` and `test/session-questions.test.ts`; no existing test edited.
2. **Measure the card in French.** Bench task 46, `--questions plan --mode plan --locale fr`, five runs of each request, then `--questions-set held`; write the figures beside D-100's table (in English: 5 of 15 and 0 of 25). Change the sentences only if a new wording raises French without lowering English (both measured again, five runs, the held-out set too) and never asks on a clear request more than once in 25; otherwise the figures alone go in the decision.
3. **After a Skip, read before planning.** `questions.SKIPPED_RESULT` says "decide yourself, say in your answer what you chose and why, and go on". If no existing test pins its words, add that the model reads what the work needs before it plans; if a test pins them, leave them and say so.

## Decided in advance (D-101 point 2)

- **P8g, where a project's memory goes:** in a section of its own of `AGENTS.md` (the recommendation: shared with the team, seen in git). The user's file: the place found on the day in the documentation of the others (read their pages; give the address and the date in the decision); without a shared place, a file in the extension's global storage, opened by **Manage**. `propose_memory` is kept as a tool only on its measure (at least 3 of 5, at most 1 of 10); otherwise **Remember this** in a message's menu alone.
- **P8h, the key:** the agent lists the keys that are free on Windows and macOS (VS Code's defaults, read in its keybindings on the day) and takes the first free one of `ctrl+shift+i`, `ctrl+alt+e`, `ctrl+alt+k` (`cmd` on macOS) **(chosen)**; the editor's context menu has the command too.
- **P8i:** no library (zero runtime dependency). The `mermaid` button only if VS Code itself draws the block, checked on the day with its version; otherwise nothing, and the README says nothing.
- **P8j:** the owner's five minutes with the Narrator go into the morning's human test, with how to turn it on and off in the same message.
- **P8k:** the measure of need first; no gain, no lot (the decision says so and the lot ends there, which counts as finished).
- **P8l:** each picture asks, with its card (the recommendation); the browser found on the day on Windows (Edge) through the visible terminal only; on macOS the finding is written as "to check", not claimed.
- **Any new existing-test change** beyond those named in D-101 point 4: not made; the part is left out and the log says why.

## Rules that bit before, in one line each

- A new tool is off for a session built without its option, the panel turns it on (lesson 140).
- A bench sitting runs from its own copy of `out/`, with `NODE_PATH` set to the project's `node_modules`, removed after (lesson 141).
- A tracked file, and every new file of a lot, is changed with the editing tool only: never `sed -i`, never a script that writes a file of the repository (lessons 125 and 142).
- A human test gives texts that ask the model plainly for what a step needs, each conversation with its own first words; the agent checks each step before the next (lesson 143).
- Never claim what was not shown; the editor's steps are the owner's, in the morning.
- Clean up after each lot what was put outside the repository (temporary folders, copies of `out/`, test profiles); nothing is left for the owner to find (D-079).

## The night log

Updated at the end of each lot and whenever the work stops: the next session, or the same one after its context was summarised, starts from here. One block per lot: state (finished, left out, measure owed), version, tests (total, pass, skipped, fail), the files changed, the choices marked **(chosen)**, the human test's file, what was cleaned up.

**Server.** The Mac's server `http://192.168.75.1:1975` refused every connection from 22:36 on 20 December (the Mac answered ping; port 1975 closed); this PC's own server (127.0.0.1:1975, 0.1.47) serves only `cabinet-*` models, never for the panel (D-035). Every measure of the night that needs a model is owed.

**Step 0 and P8g: finished, measures owed.** Version 0.39.0. Tests 2 144 (2 134 pass, 10 skipped, 0 fail), from 2 120. Decision D-102, lesson 144. Files: `src/memory.ts`, `src/session.ts`, `src/protocol.ts`, `src/messages.ts`, `src/questions.ts`, `src/log.ts`, `src/panel.ts`, `src/extension.ts`, `media/panel.js`, new `test/rules-and-memory.test.ts`, new tests in `test/session-questions.test.ts` and `test/webview-questions.test.ts`; the version in `package.json`, `package-lock.json`, `test/manifest.test.ts`, `test/bench/context-bench.ts`, the README; `README.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`. **(chosen):** the file `my-rules.md` in the extension's storage; a folder's rules after `read_file` and `propose_edit` only; the heading `## Remembered for the agent`; the project's file is the one the agent reads (`CLAUDE.md` when alone); Remember this on the user's messages only; `propose_memory` not built (no measure possible). Owed: task 46 in French; `propose_memory`. Human test: `docs/human-tests/P8g-rules-and-memory.md`. Cleaned: nothing put outside the repository.

**P8h: finished, the editor's menu left out, measure owed.** Version 0.40.0. Tests 2 166 (2 156 pass, 10 skipped, 0 fail), from 2 144. Decision D-103, lesson 145. Files: new `src/inplace.ts`, `src/session.ts`, `src/tabs.ts`, `src/log.ts`, `src/messages.ts`, `src/extension.ts`, `package.json` (two commands, two keys, the palette), new `test/inplace.test.ts`; the night's named inventories in `test/manifest.test.ts` and `test/editorcontext.test.ts`; the version in its places; `README.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`. The server still refused connections at 22:53. **(chosen):** a box at the top (`showInputBox`), not a comment thread; the key `ctrl+alt+k` / `cmd+alt+k` (`ctrl+shift+i` taken; `ctrl+alt+e` is AltGr+E, the euro sign, on a French keyboard); the least reasoning level; 30 lines of context each side; 40 000 characters at most; Accept applies to the open document unsaved. **Left out:** the editor's context menu, because `test/webview-review.test.ts` (not a named inventory) keeps that menu for the review's commands. **A slip:** a `sed -i` changed two import lines of `src/extension.ts`; read at once in the diff, only those two lines, line ends kept (lesson 145). Owed: the twenty small changes and the time to the first change. Human test: `docs/human-tests/P8h-edit-in-place.md`. Cleaned: nothing put outside the repository (the suite's output is in the session's scratchpad, removed at the end).

**P8i: finished.** Version 0.41.0. Tests 2 190 (2 180 pass, 10 skipped, 0 fail), from 2 166. Decision D-104, no new lesson. Files: new `src/highlight.ts`, new `src/export.ts`, `src/render.ts` (`renderText`, `Block.spans`), `src/session.ts`, `src/tabs.ts`, `src/panel.ts`, `src/protocol.ts`, `src/messages.ts`, `src/log.ts`, `src/extension.ts`, `media/panel.js`, `media/panel.css`, `package.json` (one command), new `test/display-export.test.ts`; the night's named inventory in `test/manifest.test.ts`; the version in its places; `README.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`. Checked on the day: VS Code 1.151.1 ships **Mermaid Markdown Features**, so **Open the Diagram** is built. **(chosen):** the five kinds and what a name is; the debugger's value colours as the theme's, three fixed darker in light themes; the diff of an edit's card left plain; words, not icons, for Insert, New File, Open the Diagram and Export (every icon set is pinned by a test); Export on hover in History and a command for the tab shown. Measured in the fake document: 3 000 lines drawn in 11 to 23 ms coloured. Human test: `docs/human-tests/P8i-display-and-export.md`. Cleaned: nothing outside the repository but the scratchpad (a measuring script there, removed at the end).

**P8j: finished.** Version 0.42.0. Tests 2 197 (2 187 pass, 10 skipped, 0 fail), from 2 190. Decision D-105, lesson 146. Files: `media/panel.js` (headings, the end announced, the keyboard's place, Go to the Last Answer), `media/panel.css` (the heading, focus shown, less motion), `src/messages.ts` (`ACCESS_PANEL`), `src/session.ts`, `src/tabs.ts`, `src/protocol.ts` (`focusAnswer`), `src/extension.ts`, `package.json` (one command), new `test/accessibility.test.ts`, `test/support/fake-dom.ts` (`contains`), new bench `test/bench/panel-walk.ts`, `test/bench/real-browser.ts` (`focused`); the night's named inventory in `test/manifest.test.ts`; the version in its places; `README.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md` (and D-104's date put right: 20 December), `docs/LESSONS.md`. The real page walked in headless Edge at 23:30: 16 controls, all named, focus shown, place kept, composer kept, nothing past 200 pixels. The server still refused connections at 23:33. **(chosen):** headings with no text, after a message's images; nothing said on a tab change; Go to the Last Answer with no key. Human test: `docs/human-tests/P8j-accessibility.md` (with the Narrator, on and off by Ctrl+Windows+Enter). Cleaned: the walk's page and browser profile are in a temporary folder the bench removes itself.

**P8k: left out, whole.** Its first task is the measure of need on `coder-medium`; with the Mac's server down, neither the lot nor its "no gain, no lot" could be decided. Nothing started; its file aligned.

**P8l: left out, whole; its step 1 made.** Its tool is kept or not on a measure with the models that see, impossible without the server. The finding on Windows (Edge from Git Bash and PowerShell, `--virtual-time-budget` needed for a page a script draws, PowerShell's `&` that does not wait) is written in its file with the date. Its file aligned.

**End of the night (23:40).** Package `assistant-cabinet-coder-0.42.0.vsix` built. `SESSION-P8-morning.md` written; `SESSION-P8m-dress-rehearsal.md`, `SESSION-P8n-read-aloud.md`, `SESSION-P8k-official-documentation.md` and `SESSION-P8l-see-the-page.md` aligned (baseline 0.42.0, 2 197 tests, next free decision D-106, lesson 147, bench task 47). Cleaned: the session's scratchpad (the suite's outputs, the measuring script of P8i, the pictures and browser profiles of P8l's finding), removed; nothing else was put outside the repository.

**After midnight: two owed measures made.** The Mac had gone to sleep; woken, its server answered at 00:05 on 21 December (0.1.19, its line empty). Task 46 in French: unclear 5 of 15, clear 0 of 25; held-out set 8 of 15, 0 of 10 (D-102 point 6). Edit Selection: new bench `test/bench/inplace-task.ts` (twenty changes run and checked) and its test `test/inplace-task.test.ts`; `coder-mini` 17 of 20 (median 0.31 s), `coder-medium` 19 of 20 (median 0.82 s), all under 1.6 s (D-103 point 10). Tests 2 199 (2 189 pass, 10 skipped, 0 fail). Still owed: `propose_memory`. The package 0.42.0 is unchanged (the bench is not in it). Cleaned: the compiled copies and outputs in the scratchpad, removed.

## At the end of the night

1. Write `docs/SESSION/SESSION-P8-morning.md`: the human tests to play, in the lots' order, each prepared by the agent (a separate VS Code profile with the last package, an invented project, as in `docs/human-tests/P8f-questions-and-plan.md`), one step per message; the list of every **(chosen)** to undo if the owner wishes; then the git commands, written after reading `git status` and `git log`, in full (Git Bash, `/c/Users/...`), with no attribution: one `feat:` commit for the code and one `docs:` commit for the records of the night, the push of `feat/p8-night`, and, after the tests pass, the merge into `develop` (`git merge --no-ff`).
2. Align the files of the lots not carried (`SESSION-P8m-dress-rehearsal.md`, `SESSION-P8n-read-aloud.md`, and P8k or P8l if the night did not reach them): baseline, next numbers, what the night leaves for them.
3. Clean up, then stop. The last message, in French and short: what was done, what was not and why, the file to launch in the morning.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
