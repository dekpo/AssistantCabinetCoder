# Lot P8d: our first skills, few and measured

> **Ready to launch:** P8b and P8c are merged into `develop` (`32a08a0`, 20 December 2026). Written on 17 December 2026 (D-090), aligned with P8c's facts on 20 December 2026.

> **The owner asks no question to be put to her during this lot (D-096, 20 December 2026).** She is away during the steps and has validated in advance every recommendation of this file. Where the rules (`COMMON-RULES.md` section 4) would stop and ask, follow the section "Decided in advance" below; where a doubt remains, take the recommended option, write it in the decision, and **list every choice made this way in the message that opens the human test**, so that she can undo one then. Never use the tool that asks the owner a question in this lot.

Branch: `feat/p8d-skills-library`, from `develop` (`32a08a0`); the base of `git diff --stat` is `develop`. Version: **0.36.0**. Estimate: 8 hours, and 15 minutes of test.

## Goal and why

A developer who does not master every technology must get work that holds: tests that test, pages that are clean and usable by everyone, no open door. Local models know less than the large ones; a short method at the right moment is the cheapest way to help them. "A first set, limited but of great quality, rather than a gigantic library" (the owner's brief).

## Facts from Lot P8c (20 December 2026, D-095), binding

- **The bench of real tasks** is bench tasks 38 to 45 (`docs/REAL-TASKS-BENCH.md`: what each task asks, how it is scored, how to run it again, the baseline and the faults). Run them with `--mode edit --commands on --rename off --answers-file ...`, five runs a task, and build the table with `real-table.js` over the lines and the kept answers. Next free: decision **D-097** (D-096 is the owner's rule above), lesson **132**, bench task **46**; the suite counts **2 037 tests** (2 029 pass, 8 skipped).
- **What exists for skills (P8b, D-094):** `src/skills.ts` already reads the extension's own folder as the third place (`EXTENSION_SKILLS_FOLDER` `skills`), after the project's and the user's. The folder does not exist yet, and `package.json` `files` does not ship it. The bench offers skills only on task 37 (`--skills on|off`, the user's folder): tasks 38 to 45 need a way to offer the extension's folder (an option of the bench, its arms written before the runs).
- **The baseline without skills**, out of 40 (eight tasks, five runs): `coder-compact` 29, `coder-mini` 24, `coder-medium` 25, `coder-large` 38. `coder-large` leaves almost nothing to win (it also passed 5 of 5 in the panel on tasks 40, 43 and 41); **a skill is measured on the three smaller models**, where the room is. The bar "two runs more of ten" means two sittings of five runs against the baseline's five, the same model and the same task.
- **The faults seen most often**, the list that chooses the skills (D-095 point 7):
  - (a) a tool invented to write a file (`write_file`, `create_file`, `open_file`): 38 calls, most in tasks 38 and 39;
  - (b) a part of the request left out: 39 `DELETE` 10 runs of 20; 40 the fix made only for the user's own case (any case of the tier 7, silver 5) → `debug`;
  - (c) a move that changes the behaviour, and edits whose text is not found: 42, 10 of 20 passed, 31 `text_not_found` → `refactor` rises;
  - (d) a path checked by a bare prefix: 43, 8 runs; files left broken by an edit (`coder-medium` 0 of 5 on 43) → `security-review`;
  - (e) tests written outside the asked folder: 41, 3 runs → `write-tests`;
  - (f) a pass claimed that was not true: 21 runs of 160;
  - (g) shell commands where a tool or a test command would do (`mkdir -p`, `python -c`, `cd /testbed`, `cat`, pipes).
- **Little to teach:** 44 (18 of 20) and 45 (20 of 20). 38, the page, passed 18 of 20: its score counts labels and figures, not design, so `design-interface` needs the measure of task 3 below and cannot lean on task 38 alone. No task measures `plan-a-new-project` yet.
- **Lesson 131 and lesson 71:** an escape written with the editing tool arrives as the character itself; a scorer's pattern is checked with `npm run lint` and the ASCII check before it is trusted.

## The first five, chosen from P8c's faults (decided in advance, D-096)

| Skill | Its task | What it must change |
| --- | --- | --- |
| `write-tests` | 41 | Tests that fail when the code is wrong; the edges; the project's own test tool found first; the tests where the request says |
| `debug` | 40 | Reproduce, find the cause, correct it for every case the cause touches (not only the user's), prove it; never a change at random |
| `security-review` | 43 | The entries of the program, secrets, rights, SQL, paths (a folder check with its separator), HTML; each finding with its attack; the files still run after the change |
| `refactor` | 42 | A move that keeps the behaviour: the old output kept as the reference, small edits each checked, the callers and the tests run after; no old name left |
| `design-interface` | 38 | Screens, states (loading, empty, error), spacing and type scales, contrast, keyboard, small screens; what exists in the project first |

`plan-a-new-project` moves later: no task measures it, and a skill is shipped only on its measure. Later, each on its own measure: `plan-a-new-project`, `rest-api` (task 39 can measure it), `database-schema`, `upgrade-a-framework`, then one for each framework users really have.

Faults (a) invented tools, (f) a pass claimed that was not true and (g) shell commands are the panel's own behaviour, not a method: no skill is written for them here. The decision says so and recommends them for a later lot on the tools' prompt.

## Rules

- **Written by us**, under the extension's licence; the sources read are named in `references/SOURCES.md` with their address, licence and date. No text copied from a source whose licence does not allow it. No line left from a generated draft that was not checked.
- **Body under 1 500 tokens** (the standard allows 5 000; our windows are small). Details in `references/`, one file for a subject.
- Commands a user would run on Windows and on macOS both.
- No framework version quoted from memory: the skill says where to read it in the project (`package.json`, `pyproject.toml`, `composer.json`).
- Neutral about who the user is; no model or maker named.

## Tasks

1. The folder `skills/` in the package (`package.json` `files` gets `skills/**`), read as the third place of P8b's catalogue; the size of the `.vsix` said before and after.
2. The bench: an option that offers the extension's `skills/` folder on tasks 38 to 45 (off by default, so that P8c's baseline still means "without any skill").
3. Each skill in this order: the faults of P8c, a draft, five runs, a correction, five runs, on `coder-compact`, `coder-mini` and `coder-medium` (the measure is written in the decision before the runs). **Kept if**, on its task, its ten runs with it pass at least two more than ten without it (P8c's five and five more run the same day), summed over the three models; and with every kept skill offered at once, no other task of 38 to 45 loses more than one run of five on any model. A skill that does not is left out, and the decision says its figures.
4. `design-interface`: the score counts what can be counted (labels, contrast, states, no sideways scroll at 360 points); the pictures of five pages made with it and five without, shuffled, are kept for the human test, where the owner looks at them not knowing which is which.
5. A guard test: names, lengths, no dead link between files, English, the standard's own rules.
6. README: the list, how to switch one off, how to write one's own. Decision, lessons, human test.

## Decided in advance (the owner, 20 December 2026, D-096)

- **The Mac's server** may be used as soon as the lot is ready to measure, at any hour; the owner accepts that the desktop application's model may reload. Read `/ide/v1/status` before and after each model, as P8c did. The server's code and settings are never changed.
- **No distant model**: our server only.
- **The five skills** of the table above; a skill that fails its bar is left out, not forced in.
- **The version is 0.36.0.** The named tests that change with it are allowed, each only for the version or lengthened for the new folder: `test/manifest.test.ts` (the version and, if it checks it, the `files` list), `extensionVersion` in `test/bench/context-bench.ts`. Any other existing test that fails is not edited: the code is corrected, or the part that needs it is left out and the final report says why.
- **No new dependency, no download.** If a step seems to need one, do without it or leave the step out, and say so at the end.
- **Files outside the lot's list:** `src/` changes only if the extension's folder cannot be read as P8b built it; such a change is the smallest that works, covered by a test, and named in the decision.
- **The licence:** the skills are under the extension's licence (MIT); a source is read for ideas only, never copied.
- **The human test** is the only moment the owner is asked anything: unhurried clicks, the blind look at the pages, and the list of the choices made during the lot.

## The files this lot may change

`skills/**` (new), `package.json` (`version`, `files`), `test/bench/context-bench.ts` and new files of `test/bench/`, new tests in `test/`, the two named tests above, `README.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/REAL-TASKS-BENCH.md`, `docs/human-tests/P8d-skills-library.md`, the next lot's prompt; `src/` only as said above.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
