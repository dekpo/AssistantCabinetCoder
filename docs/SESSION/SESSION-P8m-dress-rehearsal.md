# Lot P8m: the dress rehearsal, the first hour of someone who knows nothing of us

> **Do not launch before every lot the owner wants in 1.0 is merged into `develop`.** The last one before `SESSION-P4b-release.md`. Written on 17 December 2026 (D-090).

> **Aligned at the end of the night of 20 to 21 December 2026:** the night carried P8g (0.39.0), P8h (0.40.0), P8i (0.41.0) and P8j (0.42.0) on `feat/p8-night`, to be merged into `develop` after the morning's human tests (`SESSION-P8-morning.md`); P8k and P8l were left out (no model to measure them: the Mac's server refused every connection all night). Baseline after the merge: version 0.42.0, 2 197 tests (2 187 pass, 10 skipped); next free decision D-106, lesson 147, bench task 47. **Owed measure to make before this lot, on the Mac's server:** `propose_memory`'s (D-102: not built until then). Task 46 in French and Edit Selection's twenty changes were measured on 21 December just after midnight (D-102 point 6, D-103 point 10); tests then 2 199 (2 189 pass, 10 skipped). The prompt grew in P8g (the user's rules and a folder's `AGENTS.md`, each bounded): task 4's sizes are measured against that. The night's choices marked **(chosen)** in D-102 to D-105 are listed in `SESSION-P8-morning.md`. **Aligned again after the morning of 21 December:** the four human tests were played by the agent in the real VS Code (lesson 147) and five faults corrected on the branch, each with its test (Remember this shows the file; the export's day is the user's; a code block's bar never cuts a word; Go to the Last Answer keeps the keyboard and scrolls only the messages; the open file's pill stays within the panel). Baseline now: version 0.42.0, **2 205 tests (2 195 pass, 10 skipped, 0 fail)**; next free decision D-106, **lesson 148**, bench task 47. Still open for the owner: her five minutes with the Narrator (P8j steps 2 and 3). Owed, outside the night's lots: `repositories.copyDay` gives the UTC day (D-083); in a fresh profile the panel's model list starts on the server's default alias `cabinet-small` (`models.startModel`, D-064), against D-035. Once a lot plays its human test, the agent plays it first itself through the test window's DevTools port (lesson 147).

> **Aligned at the end of the day of 21 December 2026 (D-106):** the day carried, on `feat/p8-day`, step 0 (0.43.0: `copyDay` gives the user's day, D-107; `propose_memory` measured 0 of 5 and not built; the `coder-*` start model left out for the owner, `test/models.test.ts` pins D-064), P8k, P8l and P7h (measures say no: D-108, D-109, D-110), P7j's design (D-111, `docs/MCP-DESIGN.md`, waiting for the owner's reading), P7d (0.44.0, web pages through the desktop, D-112) and P8n (0.45.0, read aloud, D-113). **Baseline after the merge: version 0.45.0, 2 247 tests (2 236 pass, 10 skipped, 1 fail)**; the one failure is the guard "finds no French diacritics" on `docs/handoffs/DESKTOP.md`, whose author (the coordinating agent) owes its English words. Next free decision **D-114**, **lesson 152**, bench task 47. What the rehearsal must know: the web pages and the speaker show nothing until a desktop build names `web_read` and `read_aloud` (the desktop 0.3.0); a tester without that build sees neither. Owed with the desktop 0.3.0: P7d's measure and its real-application step, P8n's listening step.

> **Aligned again after Lot P7j (21 December 2026, D-115):** version 0.46.0 adds **Manage > Tools of Other Programs** (MCP programs the user adds, each call on a card). Baseline once `feat/p7j-mcp` is merged: **2 294 tests (2 284 pass, 10 skipped, 0 fail)**; next free decision **D-117** (D-116: web pages and reading aloud tested with the real desktop; P7d's measure 9 of 10 with the tool, 0 without; still the owner's, by ear, how the voice says code), **lesson 153**, bench task 47. What the rehearsal must know: a tester sees no foreign tool until they add a program themselves; on Windows a program started by `npx` or a `.cmd` file cannot start (write `node` and the script's path).

Branch: `feat/p8m-rehearsal`, from `develop`. Version: the next one. Estimate: one day with the corrections, and the tester's hour.

## Goal and why

Every human test so far was played by the person who ordered the product. A developer who finds us will have no one to ask. "We will not have a second chance to make a first impression" (the owner, 17 December 2026).

## Tasks

1. **The agent's own walk first, from nothing,** on Windows then on the Mac: a new profile of VS Code, the packages of the day of the server (the Personal edition too) and of the desktop application, the README alone as a guide. Every place where the README was not enough is a fault. The time from the download to the first useful answer is written.
2. **What a newcomer does wrong:** no server; a wrong address; a wrong key; no model; a computer with 8 GB; no folder open; an untrusted folder; the network cut in the middle of an answer; the licence ended. For each, the sentence read is enough to go on.
3. **Three real pieces of work, from the request to the program that runs,** in the panel, by the agent: a small application from one sentence; a bug in a project of somebody else; a feature added to it. Looked at as a customer would: is it good? What was asked that the user could not know?
4. **All the features together:** the size of the tools and of the prompt now, against 0.31.0 (about 1 100 characters of prompt and 5 400 of definitions for the base tools, measured on 17 December 2026), and P8c's whole bench once more. A lot that was good alone may spoil another (lesson 106). If the base tasks lost more than one run of ten, tools are offered only when they can serve.
5. **The tester's hour:** one file for a person who never saw the product, with the package beside it: three things to do, and one page to write what stopped them. Put on their machine by the agent when it can be reached, never given as commands in the thread. The agent reads the answers, sorts them, corrects.
6. The README read whole, once, as a stranger: every promise tried on the day, every picture of the day's version.

## Done means

The table of the faults found, each corrected or accepted by the owner by name; then `SESSION-P4b-release.md` aligned: version, tests, the list of what is in 1.0.

## To decide with the owner at the start

Who the tester is, on which system, and when.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
