# Lot P7: see in the editor what was built in one night, and correct it

> **Ready to launch.** Written on 17 December 2026 at the end of the night without the owner (D-083 to D-087). It is the next file to launch, **before `SESSION-P4b-release.md`**: the owner wants the study of a git repository in version 1.0. New chat tab, on the owner's Windows PC, the owner addressed in French, files in English.

Branch: `feat/p7-web-repository` (it holds the night's work; the owner creates it with the commands of the report of 17 December 2026; check `git log --oneline -3`). Version: **0.31.0** (the owner said yes on 17 December 2026; the log name `open_repository` too, both done). Estimate: 2 hours for the agent, 20 minutes for the owner. **Baseline on this PC:** the count is in `docs/SESSION/PLAN-EXTENSION.md`, line P7; one known failure, the contract guard (D-080). Any other failure is new.

## Goal and why

The night built five things: outside repositories (`open_repository`), honesty about web addresses, commands with `/`, the line "No edit was applied", the search in the history. The suite passes, and the code was run without an editor against the real server, the real git and `coder-mini`. **Nobody has seen any of it in VS Code.** This lot looks, corrects and asks the owner to validate.

## Read first

D-083 to D-087, lessons 106 to 110, the four last sections of `docs/ARCHITECTURE.md`, `docs/human-tests/P7-web-repository-commands.md`.

## Tasks

1. The two first answers at the top of the human test are given and done; only the contract copy remains the owner's.
2. Make the package, open the separate profile, and make **the agent's walk** (ten points in the human test). Correct each fault with its test.
3. **The measure on `coder-medium`** (five times each, point 9 of the walk). If the page's content is still invented under `WEB_PROMPT`, the sentence stays only if it costs nothing; write the figures in D-084.
4. The human test with the owner, one step at a time, and its run record.
5. Clean up: the profile, the project, the copies (`docs/human-tests/P6c-spreadsheets.md` shows how).
6. Align `SESSION-P4b-release.md` (its block of 17 December) and name the next file.

## What is uncertain, to look at first

- **The card of the copy** uses the command's card with two sentences in place of the reasons (`CommandCard.about`): its look was never seen.
- **The terminal's folder.** The command runs in the library's folder, which the editor has just created: shell integration in a folder outside the project was never tried.
- **A copy on a slow network** passes two minutes: the card then offers Wait or Stop, as for a command.
- **An antivirus** may hold a file of the copy while it is deleted.
- **The `/` menu** is drawn by the code of the `@` menu: the width of the descriptions in a narrow panel.

## Settled, not to ask again

- The question is put in every mode, for each repository; a copy already there is read without a question (D-085).
- The commit stays the owner's: `/commit-message` writes only (D-073, D-086).

## Files this lot may change

Those of the night (`git diff --stat develop`), `package.json` and `package-lock.json` (the version), the documents. The two named tests are already changed with the owner's yes.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
