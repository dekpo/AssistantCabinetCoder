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

**Start (08:42).** Branch `feat/p8-day`; baseline 2 205 tests (2 195 pass, 10 skipped, 0 fail). The Mac's server answered `/health` (0.1.19). Read again in the other projects' `docs/handoffs/CODER-EXTENSION.md`: the desktop's last section is still 10 (16 December), the server's 14 (17 December); P7d, P7k, P7i and P8n still wait.

**Step 0: finished, one part left out.** Version 0.43.0 (shared with P8k). Tests 2 207 (2 197 pass, 10 skipped, 0 fail). Decision D-107, lesson 148. Files: `src/repositories.ts` (`copyDay` gives the local day), new `test/copy-day.test.ts`; the version in its places. `propose_memory` measured on `coder-medium`: 0 of 5 where it should, 0 of 10 where it should not; not built, the prototype removed. **Left out:** the `coder-*` start model, because `test/models.test.ts` pins on purpose (D-064) that the server's default of its coding range is the start model, and the real server marks `cabinet-small` so (lesson 148); it waits for the owner's word. No human test: `copyDay` is a pure function, tested at three moments; a copy made after midnight would need a test at night. Cleaned: the measure's output in the scratchpad (removed at the end of the day).

**P8k: measure says no.** No version of its own. Decision D-108, lesson 149. The lot's ground (task 44, an invented library) replaced by six real libraries changed in 2025 and 2026 (Express 5, Next.js 16 twice, Zod 4, Vitest 5, Tailwind 4), five runs each on `coder-medium`: without 0 of 30, with the official documentation copied by hand 1 of 30 (opened in 11 runs). The bench prototype was removed; the documentations copied for it are in the scratchpad, removed at the end of the day. Nothing of the extension changed.

**P8l: measure says no.** No version of its own (0.43.0 stays). Decision D-109. Edge's headless picture works from Node (`spawnSync`, code 0, about 1.6 s); macOS still to check. Five invented pages with one visible fault each, five runs each: `coder-large` 20 of 25 without the pictures, 19 of 25 with them (5 of 25 requests with pictures ended in an empty answer after 140 to 195 s); `coder-mini` 9 of 25 and 9 of 25 (two of them counted by hand, 7 by the words), 6 of 25 failed. The rule (twice as many) is far from met; `look_at_page` is not built. **(chosen)** two answers of `coder-mini` that named the cut title in other words counted found by hand, said in the decision. The prototype `test/bench/page-task.ts` removed. Nothing of the extension changed.

**Seen at 09:43, not the day's work.** Six tracked files changed by another session while this one worked: `docs/AUDIT-FEATURES.md`, `docs/SESSION/PLAN-EXTENSION.md`, `docs/SESSION/SESSION-P7d-web-pages.md`, `docs/SESSION/SESSION-P7k-web-search.md`, `docs/SESSION/SESSION-P8n-read-aloud.md`, `docs/handoffs/DESKTOP.md` (section 20: the desktop answered our sections 18 and 19 on its branch `feat/connected`, section 11). This session did not edit them **(chosen)**. At 10:15 the coordinating agent's message, passed on by the owner, asked that P7d and P8n join the end of this day's order (this file's rule for an answer that came), with a decision of their own: D-112 (P7d) and D-113 (P8n). Its `docs/handoffs/DESKTOP.md` holds French words (« Réglages », « Pages web lues pour VS Code ») that the guard test "finds no French diacritics" refuses: the full suite fails on that file alone until its author changes it; this session leaves it to its author.

**P7h: measure says no.** No version of its own. Decision D-110. The ten questions on a frozen copy of `src/` **(chosen, the ground)**, `coder-medium`, five runs each: without the sub-agent 44 of 50, with it 45 of 50; `explore` was never called. The task list was not measured again **(chosen)**: D-046 stands. The prototype `test/bench/explore-task.ts` removed after P7j's arms.

**P7j: design and measure finished, waiting for the owner's reading.** No version. Decision D-111, `docs/MCP-DESIGN.md` (its section 6 filled), the building lot's prompt `docs/SESSION/SESSION-P7j-mcp-build.md`. VS Code 1.151.1 starts no MCP server for an extension's panel (the third way closed). Foreign tools offered with the ten questions: 0, 10, 30 gave 44, 43, 44 right of 50, prompt tokens +14 % and +69 %; **(chosen, from the measure)** at most 10 in one request. No code of the extension. The probe's profile and window were stopped by their own process ids and are removed at the end of the day.

**P7d: finished.** Version 0.44.0. Decision D-112, lesson 150. Tests 2 228 (2 217 pass, 10 skipped, 1 fail: the French words of `docs/handoffs/DESKTOP.md`, not this lot's). Files: new `src/pages.ts`, `test/pages.test.ts`, `test/webview-pages.test.ts`, `docs/human-tests/P7d-web-pages.md`; changed `src/tools.ts`, `session.ts`, `messages.ts`, `protocol.ts`, `roles.ts`, `log.ts`, `web.ts`, `extension.ts`, `media/panel.js`, `test/support/fake-desktop.ts`, `test/agent-guards.test.ts` (inventory), the version's places, README, `AGENTS.md`. **(chosen)** the command card with a mark `site`; the sites allowed read from the conversation's own calls; `http://` refused; the switch named with the contract's English words; the role word `pages` (lesson 150). Human test played by the agent with a scripted application (the real one reads no page yet): all matched. Measure owed until a desktop build reads pages. Cleaned: the test profile and the scripted application, stopped by their own process ids.

**P8n: finished.** Version 0.45.0. Decision D-113, lesson 151. Tests 2 247 (2 236 pass, 10 skipped, 1 fail: still the French words of `docs/handoffs/DESKTOP.md`). Files: new `src/readaloud.ts`, `test/readaloud.test.ts`, `test/webview-readaloud.test.ts`, `docs/human-tests/P8n-read-aloud.md`; changed `src/tabs.ts`, `session.ts`, `panel.ts`, `page.ts`, `protocol.ts`, `messages.ts`, `log.ts`, `media/panel.js`, `media/panel.css`, `test/support/fake-desktop.ts`, the version's places, README, `AGENTS.md`. **(chosen)** the choice kept in global state, for every window; no `readAloudReasoning` setting (it needs a measure by ear). Human test played by the agent with a scripted application (no desktop build reads aloud yet): all matched; the listening with the real voice is the owner's, with the desktop 0.3.0. The first full run failed 28 tests of two old webview files that hold the page's shape (lesson 151); the code was changed, not the tests. Cleaned: the test window and the scripted application, stopped by their own process ids.

**End of the day (10:50).** Carried: Step 0 (0.43.0), P8k and P8l (measures say no), P7h (measure says no), P7j (design, waiting for the owner's reading), P7d (0.44.0), P8n (0.45.0). Aligned: `SESSION-P8m-dress-rehearsal.md` and `SESSION-P7i-completion.md` (baseline 0.45.0, 2 247 tests, next D-114, lesson 152). The coordinating agent's files (`SESSION-P7d-web-pages.md`, `SESSION-P7k-web-search.md`, `SESSION-P8n-read-aloud.md`, `docs/AUDIT-FEATURES.md`, `docs/SESSION/PLAN-EXTENSION.md`, `docs/handoffs/DESKTOP.md`) are left to it **(chosen)**; P7d and P8n are recorded closed by D-112 and D-113. Removed from outside the repository: the scratchpad's test profile, its copies of `out/`, the scripted applications, the channel files of the test, the screenshots and the suites' outputs; no process of the day left running.

## At the end of the day

1. Align the files of the lots not carried (`SESSION-P8m-dress-rehearsal.md`, `SESSION-P8n-read-aloud.md`, `SESSION-P7d-web-pages.md`, `SESSION-P7i-completion.md`, `SESSION-P7k-web-search.md`, and any lot of this day left out): baseline, next numbers, what the day leaves for them.
2. Clean up.
3. The last message, in French and short: what was done, what was not and why; the list of every **(chosen)** (none undone without her word); what is left for her (only what the agent could not see or hear, and the reading of `docs/MCP-DESIGN.md`); then the git commands, written after reading `git status` and `git log`, in full, in one code block (Git Bash, `/c/Users/...`), with no attribution: one `feat:` commit for the code and one `docs:` commit for the records, the push of `feat/p8-day`, and the merge into `develop` (`git merge --no-ff`) with its push.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
