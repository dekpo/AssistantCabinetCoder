# Lot P8f: a question with choices, and a plan one can comment

> **Ready to launch once P8e is merged into `develop`.** It waits for no other project. Written on 17 December 2026 (D-090).
>
> **Aligned at the end of P8e (20 December 2026, D-099).** The baseline is **2 081 tests, 2 071 pass, 10 skipped, 0 fail**; next free decision **D-100**, lesson **140**, bench task **46**; version **0.38.0** (`package.json`, `package-lock.json`, `test/manifest.test.ts`, the README's install line and the bench's `extensionVersion`). D-098's "no questions" held for P8e only: this lot asks its two questions at the start, as written below. What P8e leaves for it to know:
>
> - **The measure in the panel** starts from fresh conversations: the panel holds eight tabs at most and refuses a ninth in silence; close the tabs first and check `action=new` in the log for each run (lesson 136).
> - **A tool result is a place to tell the model again what it must not do** (P8e's `TABLE_ROWS_NOTE` after a CSV's rows held 5 of 5 where the prompt alone did not); a question card is one more tool, so lesson 133 applies: measured on the real tasks, not only on its own.
> - **P8e's list of what is left** (D-099 point 7, table) is the owner's to place; none of its lines is in this lot.

Branch: `feat/p8f-questions-and-plan`, from `develop`. Version: 0.38.0. Estimate: 7 hours, and 15 minutes of test.

## Goal and why

A good agent asks before it builds the wrong thing. Today our model asks in its text, at the end of an answer, and the user types. And a plan can only be taken or refused: to change its third point, the user writes a message about it. Five of the assistants of the inventory have the first (line S4), one the second (lines C4 and D6).

## Facts

- The panel already waits for a person inside an answer: `SessionHost.waitFor`, the card of an edit, the card of a command. A question is one card more.
- `carryOutPlan` and `planChoices` start a plan; a plan is the text of an answer. `assistant-cabinet-coder-role` shows a read-only document; P5c's proposals are writable documents in memory, with comments of the editor (`createCommentController`).
- Small models call a tool they are offered too often: a question at each step would be worse than none.
- One screenshot of the reference is still to ask, in the first message: number 4 of `docs/AUDIT-FEATURES.md` section 9.3 (Plan mode, the plan as a document with comments). Sent as it is, without hurry.

## Tasks

1. **`ask_user`** (`question`, two to four `choices`, each a few words and an optional sentence): a card with a button for each, a free answer always possible, and **Skip** ("decide yourself"). One question at a time, three in an answer at most. No time limit. The tab shows "waiting".
2. The reply goes back to the model as the tool's result. Saved with the step; the card stays in the thread with what was chosen. Reload, Stop, rewind, fork: as the card of a command.
3. The keyboard: figures 1 to 4, Enter, Escape is never an answer.
4. **The plan as a document:** a button **Open the plan** on a plan's answer opens it beside, writable. The user changes its text or puts comments on its lines; **Start** then sends the plan as it was changed, and the comments with the line each one is about. **Ask for a new plan** sends the comments and stays in Plan.
5. The document is in memory; a window closed loses no more than the comments, and says so first.
6. README, decision, lessons, human test.

## The measure

`coder-medium`, five times each: three requests that miss something that matters (it must ask), five that are clear (it must not). Kept as a tool if it asks at least 10 times of 15 and at most 3 of 25; otherwise the sentence of the definition is worked on, then the tool is offered in Plan only, where a question costs least.

## To decide with the owner at the start

1. `ask_user` in Auto too (recommended: yes, the user chose to be asked less, not never), or not.
2. The plan's document: opened by the button (recommended), or by itself.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
