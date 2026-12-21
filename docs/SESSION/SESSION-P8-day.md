# The day of 21 December 2026: every lot that can be built today, in a row, without the owner

> **Ready to launch:** the night's lots P8g to P8j are merged into `develop` (`6d4813e`, 0.42.0) and the owner created the branch `feat/p8-day` from `develop`. Written on 21 December 2026 at the end of the morning, from decision **D-106** (read it first: it says what this day lifts and what it does not).

The owner said: "the Mac's server answers, we launch P8k and all the other implementations if there are any, we do the maximum, I agree". **No question is put to her during the day, in any form** (no question tool, no "shall I", no waiting for an answer): she validated the recommendations in advance. Where a doubt remains, take the recommended option, mark it **(chosen)** in the lot's decision, and list it in the day log so that she can undo it.

## Read first, once

`AGENTS.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/PRODUCT-VISION.md`, `docs/DECISIONS.md` (at least D-090, D-101 and D-102 to D-106), `docs/LESSONS.md` (all of it; 144 to 147 were written by the night and the morning), `docs/ARCHITECTURE.md`, `docs/HUMAN-TESTS-PROTOCOL.md`, `docs/SPIKE-FINDINGS.md`, `docs/SESSION/COMMON-RULES.md`, then `docs/SESSION/SESSION-P8-night.md` and `SESSION-P8-morning.md` (how the night and the morning worked, and their logs). Then each lot's own file when its turn comes; this file wins over theirs where they differ (their "Ready to launch", their branch, their "To decide with the owner").

## The starting point

- Branch `feat/p8-day` (check with `git branch --show-current`; if it is not there, work on nothing, write the reason in the day log and stop: git is the owner's).
- Baseline: version 0.42.0, **2 205 tests, 2 195 pass, 10 skipped, 0 fail**. Next free decision **D-107**, lesson **148**, bench task **47**.
- The Mac's server `http://192.168.75.1:1975` answered `/health` at the end of the morning. Models `coder-mini`, `coder-medium`, `coder-large` (sees), `coder-compact`; never a `cabinet-*` model for the panel (D-035). Check it before each measure; if the Mac went to sleep, wait a few minutes and try again; if it stays down, a measure waits: the lot's tool is then **not offered** by default (lesson 140's switch), and the log says the measure is owed.

## What can be built today, and what cannot

Read on 21 December 2026 in the other projects' `docs/handoffs/CODER-EXTENSION.md`: the desktop application answered up to its section 10 (16 December), the server up to its section 14 (17 December). So:

- **Waiting for another project, not in the day:** P7d (the desktop's answer to our section 18), P7k (after P7d), P7i (the server's answer to our section 29), P8n (the desktop's answer to our section 19). Check those two files again at the start: if an answer came, the lot joins the end of the order below.
- **P8m** (the dress rehearsal) waits for every lot of 1.0 to be merged and tested; **P4b** after it.

## The order

Each lot is **finished before the next begins** (D-101 point 3, kept by D-106): code, tests, full suite (`npm test`), `npm run lint`, `npm run format`, the README's part, its decision, its lessons, its human test written in `docs/human-tests/` **and played by the agent itself** in a separate VS Code profile through the DevTools port (lesson 147), its version, the day log below. A lot that cannot be finished cleanly is left out whole (its files put back with the editing tool) and the log says why; then go on with the next.

| Order | Lot                                         | File                                    | Version | Estimate       |
| ----- | ------------------------------------------- | --------------------------------------- | ------- | -------------- |
| 0     | What the night and the morning owe          | this file, below                        | 0.43.0  | 2 hours        |
| 1     | P8k, official documentation                 | `SESSION-P8k-official-documentation.md` | 0.43.0  | 6 hours        |
| 2     | P8l, see the page                           | `SESSION-P8l-see-the-page.md`           | 0.44.0  | 8 hours        |
| 3     | P7h, a sub-agent that reads, measured       | `SESSION-P7h-sub-agent.md`              | 0.45.0  | 3 to 8 hours   |
| 4     | P7j, the tools of others: **design only**   | `SESSION-P7j-mcp.md`                    | none    | 3 hours        |

A version is the one of the last lot finished that changed the package (a lot whose measure says no changes nothing). The version's named places: `package.json`, `package-lock.json`, `test/manifest.test.ts`, the README's install line, the bench's `extensionVersion`.

## Step 0: what the night and the morning owe (with P8k's version)

1. **`propose_memory`, measured** (D-102: not built until its measure). Built only if it reaches at least 3 of 5 where it should propose and at most 1 of 10 where it should not, on `coder-medium`; otherwise D-102's choice stands (Remember this alone), and the figures go in the decision.
2. **The day of a repository's copy is the user's day.** `repositories.copyDay` gives the UTC day (D-083), the same fault the morning corrected in the export (`export.exportDay`). Use the user's local day; a new test with local dates; no existing test edited (if one pins the UTC day, leave it and say so).
3. **A fresh profile starts on a `coder-*` model.** In a new profile the panel's model list starts on the server's default alias `cabinet-small` (`models.startModel`, D-064), against D-035. The start model is a `coder-*` one: the server's default when it is one, else the first of the coding range **(chosen)**. A new test; no existing test edited.

## Decided in advance (D-106 point 2)

- **P8k:** the measure of need first, on `coder-medium`; no gain, no lot (the decision says so and the lot ends there, which counts as finished). The documentation is copied from its makers' git repositories with P7's tool, at the project's version (D-090).
- **P8l:** each picture asks, with its card (the recommendation), it does not enter the command list; the browser found on the day (Edge on Windows) through the visible terminal only; on macOS the finding is written as "to check", not claimed. The tool is kept or not on its measure with `coder-large`.
- **P7h:** the server may be used for the half day of its measure (the owner's yes, D-106); the rule written in its file before the measure decides whether the sub-agent is kept.
- **P7j:** the design and its measure only (`docs/MCP-DESIGN.md`), **no code of the extension**: its file asks that the owner read the design first, and this day does not lift that. The building lot's prompt is written, marked "waits for the owner's reading".
- **Any new existing-test change** beyond those named in D-101 point 4: not made; the part is left out and the log says why.

## Rules that bit before, in one line each

- A new tool is off for a session built without its option, the panel turns it on (lesson 140).
- A bench sitting runs from its own copy of `out/`, with `NODE_PATH` set to the project's `node_modules`, removed after (lesson 141).
- A tracked file, and every new file of a lot, is changed with the editing tool only: never `sed -i`, never a script that writes a file of the repository (lessons 125, 142 and 145).
- A human test gives texts that ask the model plainly for what a step needs, each conversation with its own first words; the agent checks each step before the next (lesson 143).
- The agent plays each human test itself in a separate profile (`--user-data-dir`, `--extensions-dir`, `--remote-debugging-port`), divides the screen's coordinates by its scale, closes the notifications that cover the composer, and writes "played by the agent" in the run record; what it cannot hear or feel is left for the owner and said (lesson 147).
- A day is the user's local day, never the UTC one (the morning's export fault).
- Never claim what was not shown.
- Clean up after each lot what was put outside the repository (temporary folders, copies of `out/`, test profiles, test windows stopped by their own process ids); nothing is left for the owner to find (D-079).

## The day log

Updated at the end of each lot and whenever the work stops: the same session after its context was summarised, or the next one, starts from here. One block per lot: state (finished, left out, measure says no, measure owed), version, tests (total, pass, skipped, fail), the files changed, the choices marked **(chosen)**, the human test's file and what the agent's play found, what was cleaned up.

_(empty: the day has not started)_

## At the end of the day

1. Align the files of the lots not carried (`SESSION-P8m-dress-rehearsal.md`, `SESSION-P8n-read-aloud.md`, `SESSION-P7d-web-pages.md`, `SESSION-P7i-completion.md`, `SESSION-P7k-web-search.md`, and any lot of this day left out): baseline, next numbers, what the day leaves for them.
2. Clean up.
3. The last message, in French and short: what was done, what was not and why; the list of every **(chosen)** (none undone without her word); what is left for her (only what the agent could not see or hear, and the reading of `docs/MCP-DESIGN.md`); then the git commands, written after reading `git status` and `git log`, in full, in one code block (Git Bash, `/c/Users/...`), with no attribution: one `feat:` commit for the code and one `docs:` commit for the records, the push of `feat/p8-day`, and the merge into `develop` (`git merge --no-ff`) with its push.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
