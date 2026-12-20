# Lot P8h: change a selection in the editor, without the panel

> **Carried by `docs/SESSION/SESSION-P8-night.md` (D-101), on the branch `feat/p8-night`:** that file wins over this one for the launch, the branch and what was to be decided with the owner.
>
> **Ready to launch once P8g is merged into `develop`.** It waits for no other project. Written on 17 December 2026 (D-090).

Branch: `feat/p8h-edit-in-place`, from `develop`. Version: the next minor one. Estimate: 7 hours, and 15 minutes of test.

## Goal and why

Select ten lines, press a key, write "make it async", see the change, accept it. Copilot and Continue have it (line I2 of `docs/AUDIT-FEATURES.md` section 10.4). It is the gesture of every minute; the panel is for larger work.

## Facts

- An extension cannot open VS Code's own inline chat box with another engine, as far as we know: **check it on the day** in the pinned `@types/vscode` and in the editor, with the date (lesson 108). Without it: a box at the top (`showInputBox`), or a comment thread on the lines (`createCommentController`, used by P5c), which stays beside the code.
- P5c already shows a proposal change by change with Accept and Reject in the editor; `replacementOf` and `applyProposal` apply it; the Undo of the editor takes it back.
- The editor's context (D-063) knows the selection and the excluded files.
- The window's turn with the server (`WindowLine`, D-070): an edit in place waits behind the conversations unless it has its own place. Measure the wait.

## Tasks

1. The design in half a page, after the finding above: which box, and what is seen while the model writes.
2. A command **Edit Selection** with a key that nothing else holds on Windows and macOS (`ctrl+i` and `ctrl+k` are taken: check), in the editor's menu too. Without a selection: the function around the cursor, through `outline`, shown before it is sent.
3. **`src/inplace.ts`, pure:** the request (the selection, some lines before and after, the language, the project's rules, the problems of these lines), and the reading of the answer: code alone, the indentation kept, a fence taken off, an answer that is no code refused.
4. One request, no tool, no conversation. Escape stops it. The file changed since: refused in plain words.
5. The result in P5c's review, always, in every mode: it is a proposal.
6. **Continue in the panel**: the same selection and the same words in a new conversation, when the work is larger than it looked.
7. Nothing sent from an excluded file or an untrusted folder. Log: durations and counts.
8. README, decision, lessons, human test.

## The measure

Twenty small changes in three languages on invented code, scored by running it: `coder-mini` and `coder-medium` at their least reasoning level; right, wrong, time to the first change seen. Under about five seconds on the Mac, it is pleasant; the decision says the figures.

## To decide with the owner at the start

The key, after the list of those that are free.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
