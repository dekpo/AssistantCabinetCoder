# Lot P8e: the small faults that disappoint

> **Ready to launch: P8d is merged into `develop`.** Written on 17 December 2026 (D-090), aligned by Lot P8d on 20 December 2026.

> **The owner asks no question to be put to her during this lot (D-098, 20 December 2026).** She is away during the steps and has validated in advance every recommendation of this file. Where the rules (`COMMON-RULES.md` section 4) would stop and ask, follow the section "Decided in advance" below; where a doubt remains, take the recommended option, write it in the decision, and **list every choice made this way in the message that opens the human test**, so that she can undo one then. Never use the tool that asks the owner a question in this lot.

Branch: `feat/p8e-finish`, from `develop` after P8d's merge. Version: 0.37.0 (`package.json`, `package-lock.json`, `test/manifest.test.ts`, the README's install line; the bench's `extensionVersion` in `test/bench/context-bench.ts`). Estimate: 6 hours, and 15 minutes of test.

Where P8d left it: version 0.36.0; the suite counts 2 047 tests (2 037 pass, 10 skipped, 0 fail); next free decision **D-099** (D-098 is the owner's rule above), next free lesson 134, next free bench task 46. P8d shipped no skill (D-097): its point 6 asks a later lot to measure first what offering any skill costs (lesson 133); that is not this lot's work, but task 7's list names it so that the owner can place it.

## Goal and why

"We will not have a second chance to make a first impression" (the owner, 17 December 2026). Each lot noted faults outside its own work. This one corrects them.

## Tasks

1. **A file that is not UTF-8.** `workspace.ts` decodes with `fatal: true`, so a Windows-1252 file is "not a text file": CSV exports and old sources in French or German cannot be read. VS Code has `workspace.decode` and `encode` (in the pinned types, to check in the real editor), which follow the user's setting. Reading first. **Writing** must keep the file's encoding or be refused in plain words: a file turned into UTF-8 without a word is a damage. Search and the outline follow the same rule.
2. **The narrow panel (290 points):** the model's name cannot be read while an answer runs; tables are cramped (scroll inside the table, the first column readable); the mode chip is cut (D-064).
3. **The selected row of the `/` and `@` menus:** the description's contrast is too low. Measured in the light, dark and high contrast themes: 4.5 to 1 at least.
4. **The card of a repository** says "Why it asks" above two sentences that are not reasons: another heading.
5. **The edition named by the server** (its section 12.6; the note (5) in `SESSION-P4b-release.md`): read `edition` in `/ide/v1/models`; absent means `server`. Taken here instead of P4b: cross it out there.
6. **The rest of P7's walk, point 10**, with the desktop application open (the owner agreed on 17 December that the agent starts and closes it; see "Decided in advance" for an application that already runs). See the card name the words that were not understood; then whether `coder-medium` calls `compute_table` with the tools P7 to P8c added (P8d added none): five runs of question (a) of `docs/human-tests/P6c-spreadsheets.md`. If it does not, that is a fault to correct (lesson 106). Then remove `C:\Users\elise\p7-test`, if it is still there, and say so.
7. **Everything else noted and never placed:** read `docs/DECISIONS.md` from D-064 for "found, not changed", "cosmetic", "later" and the human tests' records. Make the list first, with the cost of each line, and write it in the lot's decision. Correct what is below an hour.

## Done means

Each fault with its test; pictures at 290, 400 and 600 points in a light and a dark theme, looked at by the agent before the owner; the full suite, `npm run lint` and `npm run format` at the end; the run record, the decision, the lessons, the human test `docs/human-tests/P8e-finish.md`, and the next lot's prompt aligned.

## Decided in advance (the owner, 20 December 2026, D-098)

- **Task 6, the desktop application:** look whether it runs. If it runs, it is the owner's: use it as it is and never close it (lesson 81). If it does not, start it, and close at the end only the one you started (its process proved yours by its command line). If it cannot be started or reached, leave point 6 out and say why.
- **Task 7, the list:** made first, with the cost of each line, written in the lot's decision (D-099) instead of being shown to the owner; correct every line under an hour, each with its test; the others stay in the decision, ordered by what they cost the user, for the owner to place later. D-097's point 6 (measure what offering a skill costs) is one of those lines and is not done here.
- **Version 0.37.0** with its named tests; no dependency, no download; the Mac's server at any hour, our server only, its line read before and after.
- **Not lifted:** an existing test is never edited to make it pass (leave the part out and say why); the server is never changed; git stays the owner's; the human test asks clicks and screenshots only, one step at a time.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
