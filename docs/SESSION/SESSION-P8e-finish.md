# Lot P8e: the small faults that disappoint

> **Ready to launch once P8d is merged into `develop`** (it may go earlier if another lot waits). Written on 17 December 2026 (D-090), aligned by Lot P8d on 20 December 2026.

Branch: `feat/p8e-finish`, from `develop` after P8d's merge. Version: 0.37.0 (`package.json`, `package-lock.json`, `test/manifest.test.ts`, the README's install line; the bench's `extensionVersion` in `test/bench/context-bench.ts`). Estimate: 6 hours, and 15 minutes of test.

Where P8d left it: version 0.36.0; the suite counts 2 047 tests (2 037 pass, 10 skipped, 0 fail); next free decision D-098, next free lesson 134, next free bench task 46. P8d shipped no skill (D-097): its point 6 asks a later lot to measure first what offering any skill costs (lesson 133); that is not this lot's work, but task 7's list names it so that the owner can place it.

## Goal and why

"We will not have a second chance to make a first impression" (the owner, 17 December 2026). Each lot noted faults outside its own work. This one corrects them.

## Tasks

1. **A file that is not UTF-8.** `workspace.ts` decodes with `fatal: true`, so a Windows-1252 file is "not a text file": CSV exports and old sources in French or German cannot be read. VS Code has `workspace.decode` and `encode` (in the pinned types, to check in the real editor), which follow the user's setting. Reading first. **Writing** must keep the file's encoding or be refused in plain words: a file turned into UTF-8 without a word is a damage. Search and the outline follow the same rule.
2. **The narrow panel (290 points):** the model's name cannot be read while an answer runs; tables are cramped (scroll inside the table, the first column readable); the mode chip is cut (D-064).
3. **The selected row of the `/` and `@` menus:** the description's contrast is too low. Measured in the light, dark and high contrast themes: 4.5 to 1 at least.
4. **The card of a repository** says "Why it asks" above two sentences that are not reasons: another heading.
5. **The edition named by the server** (its section 12.6; the note (5) in `SESSION-P4b-release.md`): read `edition` in `/ide/v1/models`; absent means `server`. Taken here instead of P4b: cross it out there.
6. **The rest of P7's walk, point 10**, with the desktop application open (the owner agreed on 17 December that the agent starts and closes it, once the work in progress there is finished: ask that it is). See the card name the words that were not understood; then whether `coder-medium` calls `compute_table` with the tools P7 to P8c added (P8d added none): five runs of question (a) of `docs/human-tests/P6c-spreadsheets.md`. If it does not, that is a fault to correct (lesson 106). Then remove `C:\Users\elise\p7-test`, if it is still there, and say so.
7. **Everything else noted and never placed:** read `docs/DECISIONS.md` from D-064 for "found, not changed", "cosmetic", "later" and the human tests' records. Make the list first, with the cost of each line, and show it to the owner. Correct what is below an hour.

## Done means

Each fault with its test; pictures at 290, 400 and 600 points in a light and a dark theme, looked at by the agent before the owner.

## To decide with the owner at the start

The list of task 7.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
