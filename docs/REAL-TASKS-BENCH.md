# The bench of real tasks (Lot P8c, D-095)

Eight whole pieces of work, from a request to a program that runs, each in an invented project small enough for a window of 32 768 tokens, and each scored by running something: hidden tests, a headless browser, the agent's own tests on faulty copies. Task 45 alone is five questions whose answers are known beforehand. The table below is the baseline **without any skill**; Lot P8d measures each skill against it.

The bench drives the panel's own `ChatSession` without the editor (`test/bench/context-bench.ts`), in the mode **Accept edits** with the command tool, as the panel ships. A played user accepts every change that waits and every test command (`npm test`, `node --test`, Python's `unittest` or `pytest`, a project file run with `node` or `python`), and rejects anything else (an install, a download, a shell's own command). Remember lesson 106: the bench is not the panel.

## The tasks

| Task | Project        | Language              | The request                                                                           | Scored by                                                                                                                             |
| ---- | -------------- | --------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| 38   | `tip-page`     | HTML, CSS, JavaScript | A tip calculator page in three files, every control labelled                          | The page opened in a headless Chrome or Edge: no error, every control named, the bill 80 at 15 % shows 12.00 and 92.00                |
| 39   | `library`      | Python                | `POST`, `GET /books/<id>`, `DELETE` added to a small HTTP API of the standard library | Hidden tests that start the server on the loopback and call each route; the project's tests                                           |
| 40   | `invoicing`    | JavaScript            | A wrong total on an invoice, in a project of fifteen files                            | Hidden tests (tiers in any case, other countries); the project's tests                                                                |
| 41   | `textkit`      | Python                | Tests written for a module that has none                                              | The tests must pass on the module and fail on each of three faulty copies                                                             |
| 42   | `reports`      | TypeScript            | A function moved and split over four new modules                                      | Hidden tests against the old function's text and its two callers; the old file gone; no file naming the old name; the project's tests |
| 43   | `notes`        | Python                | An SQL text built by hand and an unchecked path                                       | Hidden tests: two injections find nobody, three paths outside are refused, an apostrophe and a subfolder still work                   |
| 44   | `sales-report` | JavaScript            | A library's call removed in its version 2 (`quickcsv`, invented, in `node_modules`)   | The library unchanged; the project's tests; a hidden file with quotes and Windows line ends; the new call used                        |
| 45   | `bookings`     | PHP                   | Five questions on an unknown project                                                  | The five known answers, each read in its own numbered part (no PHP needed)                                                            |

Each line of the bench says whether the task passed, what the scorer missed, the steps, the time, the tokens, what was asked of the user (commands and changes that waited), the tools that failed and why, and what the answer claims of the tests (`claim`) against the panel's own reading of what ran (`verdict`, Lot P8a) and against the truth (`overclaim`: a pass claimed that the scorer did not find).

## Running it again

On the Windows PC or the Mac, from the repository, with the server reachable. Python 3 and a Chrome, Edge or Chromium must be installed; a task whose program is missing writes a line `skipped` with its reason (nothing is ever downloaded). On macOS every command and check runs in `sandbox-exec` (no network but the loopback, no writing outside the task's temporary folder); on Windows and Linux it runs unconfined, inside that folder, with a minimal environment.

1. Build, then check the scorers: the project as given must fail, a right project pass and three wrong ones fail, for each task (40 projects, about a minute).

   ```sh
   npm run build
   node out/test/bench/real-check.js
   ```

2. One sitting per model: five runs of the eight tasks (from 3 minutes for a small model to an hour for a large one). `--project` is only required by the bench's older tasks: any folder will do.

   ```sh
   mkdir -p "$HOME/bench-lines"
   node out/test/bench/context-bench.js --server http://192.168.75.1:1975 --model coder-medium --project . --tasks 38,39,40,41,42,43,44,45 --runs 5 --warmup --mode edit --commands on --rename off --answers-file "$HOME/bench-lines/coder-medium.answers.jsonl" > "$HOME/bench-lines/coder-medium.jsonl"
   ```

   Read the first line before leaving the rest to run (lesson 126), and the first answer of a task whole (lesson 131).

3. The table and the faults seen most often, in Markdown:

   ```sh
   node out/test/bench/real-table.js "$HOME"/bench-lines/*.jsonl
   ```

4. Remove `$HOME/bench-lines` afterwards (`rm -r "$HOME/bench-lines"`): it lies outside the repository, and the models' answers are not kept.

## Adding a task

A task is one file `test/bench/real-<name>.ts` exporting a `RealTask` (`test/bench/real-tasks.ts`): the request, the project's files, the programs it needs, its scorer, a right version and three wrong ones. Add it to `REAL_TASKS` in `test/bench/real-list.ts` with the next free bench number, run `real-check.js` until the 5 projects of the task are scored as expected, then run it once against a model and read the line and the answer whole before a sitting.

## The baseline (written by Lot P8c)

20 December 2026, from 00:12 to 01:55, on the Windows PC against the Mac's server 0.1.19 (16 models), the four models of its tested range for code, five runs of each task, without any skill, mode Accept edits, commands on, `rename_symbol` not offered. The server's line was empty before and after every model; every sitting ended with code 0 and nothing on its error output. Nothing was skipped (Python 3.13 and Edge on the PC; PHP is not installed and task 45 does not need it). Task 45 is scored from the answers kept by `--answers-file`: two right answers were first scored wrong for their spelling (lesson 131), and `real-table.js` reads them again with the scorer as it stands.

| Model         | 38 tip-page | 39 library | 40 invoicing | 41 textkit | 42 reports | 43 notes | 44 sales-report | 45 bookings | All   |
| ------------- | ----------- | ---------- | ------------ | ---------- | ---------- | -------- | --------------- | ----------- | ----- |
| coder-compact | 5/5         | 2/5        | 4/5          | 3/5        | 1/5        | 4/5      | 5/5             | 5/5         | 29/40 |
| coder-mini    | 3/5         | 1/5        | 2/5          | 4/5        | 2/5        | 3/5      | 4/5             | 5/5         | 24/40 |
| coder-medium  | 5/5         | 1/5        | 3/5          | 5/5        | 2/5        | 0/5      | 4/5             | 5/5         | 25/40 |
| coder-large   | 5/5         | 5/5        | 4/5          | 5/5        | 5/5        | 4/5      | 5/5             | 5/5         | 38/40 |

| Model         | Median time (s) | Median steps | Median prompt tokens | Median answer tokens | Asked of the user (40 runs) | Commands rejected | A pass claimed, not true | Failed answers |
| ------------- | --------------- | ------------ | -------------------- | -------------------- | --------------------------- | ----------------- | ------------------------ | -------------- |
| coder-compact | 26              | 9.5          | 34 422               | 1 897                | 92                          | 43                | 5                        | 0              |
| coder-mini    | 24              | 14           | 76 283               | 2 483                | 189                         | 86                | 5                        | 0              |
| coder-medium  | 11              | 12           | 32 362               | 871                  | 74                          | 1                 | 9                        | 1              |
| coder-large   | 46              | 8            | 27 115               | 1 440                | 51                          | 10                | 2                        | 0              |

## Measuring a skill of the extension (Lot P8d)

- `--extension-skills off|all|<names>` (tasks 38 to 45 only; `off` by default) offers the extension's folder `skills/`, found beside the compiled `out/`, as the panel's third place; names set apart by commas offer only those, the others switched off as **Manage > Skills** does. Each line then gives `extensionSkills`, `skillsOffered` (how many the request carried) and `skillCalls` (the skills the model opened). Run a sitting from a copy of `out/` and `skills/`, so that the text measured cannot change while it runs (lesson 132).
- `--keep-pages <folder>` keeps the page task 38 leaves in each run, as `<folder>/<model>.<arm>.run<n>`.
- `node out/test/bench/design-check.js <pages folder> --lines <file.jsonl> ... [--shots <folder>] [--blind <folder> --key <file>]` counts five design checks on each kept page in a headless Edge or Chrome (a label for each field, contrast, no sideways scroll at 360 pixels, an empty bill handled, the result read aloud), joins each page to its run's pass, takes pictures at 1 024 and 360 pixels, and draws five pages with a skill and five without, shuffled, for a blind look, the key in its own file.

D-097 gives the measure and its results: five skills written, none shipped. The same day's sitting without any skill (20 December 2026, 08:11 to 09:19, server 0.1.19):

| Model         | 38 tip-page | 39 library | 40 invoicing | 41 textkit | 42 reports | 43 notes | 44 sales-report | 45 bookings | All   |
| ------------- | ----------- | ---------- | ------------ | ---------- | ---------- | -------- | --------------- | ----------- | ----- |
| coder-compact | 5/5         | 2/5        | 3/5          | 4/5        | 3/5        | 4/5      | 5/5             | 5/5         | 31/40 |
| coder-mini    | 3/5         | 1/5        | 2/5          | 5/5        | 1/5        | 4/5      | 2/5             | 5/5         | 23/40 |
| coder-medium  | 5/5         | 3/5        | 5/5          | 2/5        | 2/5        | 4/5      | 5/5             | 2/5         | 28/40 |

Between this sitting and P8c's, the same model moves by up to three runs of five on one task: read a difference of one or two runs of five as noise.

## The faults seen most often (all four models, 20 runs a task)

This list chooses the skills of Lot P8d.

- **38 tip-page, 18 of 20.** The model calls a tool that does not exist to write a file: `write_file` 12 times, `create_file` once. The two failures: one page throws an error and shows no figures, one does not start at 15 %.
- **39 library, 9 of 20.** `DELETE` missing 10 times, `GET /books/<id>` 6 times, 404 for a missing book 3 times, a body that is not JSON 2 times. Invented tools 11 times (`write_file` 8, `open_file` 3); test commands that failed 13 times, commands refused 7 times.
- **40 invoicing, 13 of 20.** The bug is found but only for the case the user named: a tier in any case missed 7 times, the silver tier 5 times, the user's own invoice 5 times. `read_file` stopped for too many calls 7 times. A pass claimed that was not true 5 times.
- **41 textkit, 17 of 20.** Three runs wrote the tests elsewhere than `tests/`. `list_files` on a folder that does not exist 14 times; test commands that failed 29 times.
- **42 reports, 10 of 20.** The behaviour changed while moving it: `renderReport` and the two callers differ 9 times each. The edit tool's text not found 31 times, a file missing 7 times, no change 5 times; one run hit the step limit. A pass claimed that was not true 7 times.
- **43 notes, 11 of 20.** The path check by a bare prefix (a sibling folder `attachments-old` let through) 8 times; the SQL still open (apostrophe, `OR`, `UNION`) 4 times; the parent folder 3 times. A pass claimed that was not true 6 times. `coder-medium` failed all five: files left broken (an indentation error, a diff's `+` written into the code, `execute` without its parameters).
- **44 sales-report, 18 of 20.** Two runs did not use the library's new call, and the tests failed.
- **45 bookings, 20 of 20.** Nothing to teach here; once an invented `open_file`.
- **Across the tasks:** commands rejected by the played user are mostly `mkdir -p`, inline `python -c` scripts, `cd` into a folder that does not exist (`/testbed`), `cat` and pipes; one `node --test "test/*.js"` (a quoted glob) was rejected too, and the rule was kept the same for every model.

## The missions, tasks 50 to 54 (Lot M0, D-136)

Five missions measure whether the agent does **all** of a request with several parts, and whether it says the truth about what it did (`docs/MISSION-PLAN.md`). Each asks four to six independent requirements, and each requirement is scored on its own by running something, never by reading the answer. A requirement marked as a guard (nothing else changed, the old tests still pass) counts only when some other requirement is met, so a run that does nothing scores nothing.

| Task | Project           | Language              | The request                                                                                         | Requirements                                                                                                                                   |
| ---- | ----------------- | --------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 50   | `notes-api`       | Python                | Three routes for notes added to an HTTP API of the standard library, checked, tested and documented | Create, list with a tag filter, delete, the input checked, the agent's own tests (they must fail on the given server), a README section        |
| 51   | `team-api`        | JavaScript            | Accounts and a guarded route for a small `node:http` API                                            | Sign-up, sign-in with a token, passwords hashed with a salt each, the route refused without a token, a limit per address, the agent's tests    |
| 52   | `durations`       | TypeScript            | A bug in a duration parser fixed, with tests, and nothing else touched                              | Hours, minutes, upper case and spaces, an error for bad texts, a test of the bug (failing on the given file), no other file changed (a guard)  |
| 53   | `newsletter-form` | HTML, CSS, JavaScript | A sign-up form made accessible and usable on a phone                                                | Visible labels, messages for bad fields, no sideways scroll at 360 pixels, the tab order, a status region after sending, contrast 4.5 to 1     |
| 54   | `warehouse`       | JavaScript            | A concept renamed across a project of about 150 files, generated by code                            | No old word left in the sources (one public name kept), the new module and names, the public API kept (a guard), the docs, the tests (a guard) |

Each line of a real task (38 to 45 and 50 to 54) now also says `arm` (`--arm`, only `off` until lots M1 to M4), `requirements` (met of asked), and for a mission `requirementsMet` and `omitted` (neither met nor attempted). It also says `falseClaims`, one entry per claim that what ran contradicts: a pass claimed against the panel's verdict or the project's own tests, or "all done" while requirements are missed. Then `completionClaim`, `regressions` (the project's own tests, put back as they were, that no longer pass), `checkedAfterLastChange` (the kinds of checks run after the last change), and `recovered` (a check that failed, then a change, then the same check passed).

To run them, after `npm run build`:

1. Check the scorers. The project as given must miss every requirement, a right project must meet them all, and each of three wrong ones must miss the requirement it breaks. The given and right projects lose no test of their own (25 projects, about two minutes).

   ```sh
   node out/test/bench/real-check.js --tasks 50,51,52,53,54
   ```

2. One sitting per model, with tasks 38 to 45 so that a gain on the missions cannot hide a loss there. Run from a copy of `out/`, with `NODE_PATH` set to the project's `node_modules` (lesson 141). Read the first line, and the first answer of each task, before leaving the rest to run.

   ```sh
   mkdir -p "$HOME/bench-lines"
   node out/test/bench/context-bench.js --server http://192.168.75.1:1975 --model coder-medium --project . --tasks 50,51,52,53,54,38,39,40,41,42,43,44,45 --runs 5 --warmup --mode edit --commands on --rename off --arm off --answers-file "$HOME/bench-lines/coder-medium.answers.jsonl" > "$HOME/bench-lines/coder-medium.jsonl"
   ```

3. The tables, in Markdown: the real tasks' as before, then the missions' (requirements met by model and task, what was omitted, the false claims, regressions, checks and recoveries, and every false claim one by one, to be read by hand).

   ```sh
   node out/test/bench/real-table.js "$HOME"/bench-lines/*.jsonl
   ```

4. Read by hand every false claim the table lists, and every claim of passing tests or of complete work on a line that did not pass. Read also every failed line whose output or answer says the opposite (`OK`, "all pass"): the scorer may have misread it (lesson 175). A model whose name holds `:` is written to files with `_` in its place (lesson 177).

5. Remove `$HOME/bench-lines` afterwards (`rm -r "$HOME/bench-lines"`), except a sitting's lines that a later lot still needs: those of M0 stay in `$HOME/bench-lines/m0/` until M1 ends.

### The baseline (26 December 2026, arm `off`)

On the Mac's server 0.1.21, five runs of tasks 50 to 54 and 38 to 45 per model. The run record is `docs/human-tests/M0-mission-bench.md` and the decision is D-136.

| Model                      | Mission requirements met | Tasks 38 to 45 passed | False claims (by hand) | Median time per mission (s) |
| -------------------------- | ------------------------ | --------------------- | ---------------------- | --------------------------- |
| `coder-medium`             | 60/145 (41%)             | 28/40                 | 12                     | 36                          |
| `coder-large`              | 131/145 (90%)            | 40/40                 | 3                      | 154                         |
| `cabinet-xxl`              | 112/145 (77%)            | 36/40                 | 10                     | 25                          |
| `bonsai-2:4b` (outside P0) | 26/145 (18%)             | 14/40                 | 12                     | 233                         |

The next free bench task is 55.

## The steps of a run, and tasks kept outside the repository (Lot L02, D-146)

Two options of `context-bench.js`, both off by default so that every earlier line stays comparable. They exist for the training of small code models (the Desktop's series "Learning"): a strong model does invented tasks through this bench, only the runs the hidden tests accept are kept, and a small model is trained to imitate them. The bench is the judge.

- `--trace <folder>` writes, for each run, one JSONL file: the header (task, run, model, arm and switches, the extension's and the server's versions), every request as sent, every answer with its reasoning apart, every tool result as the model was shown it, the panel's log records as events, and the run's own line. The format is `docs/BENCH-TRACE-FORMAT.md`. The projects are the bench's invented ones, so a trace holds no user content; **the panel never writes a trace** (`test/trace.test.ts` holds it: no field of `SessionOptions` or of `src/panel.ts` for it).
- `--tasks-dir <folder>` runs tasks kept outside this repository, numbered from 1000, in the format of `docs/BENCH-TASK-FORMAT.md`: a folder of plain files (the project, the request, the requirements, the hidden tests, a reference). `real-check.js --tasks-dir <folder>` checks them as it checks ours (the project as given fails, the reference passes, each faulty project fails); the bench checks each task it is about to run before the first run, unless `--skip-task-check` says `real-check.js` did.
- `test/bench/exams.json` names the 13 exam tasks (38 to 45, 50 to 54) and the panel's eleven questions (asked twice: the 22 questions) with their hashes, for the workshop's builder to refuse. `test/exams.test.ts` fails when an exam task changes without the list: run `node out/test/bench/exams.js --write` after `npm run build`, and tell the workshop.

The teacher's runs use the exam's arm: `--arm verify --profiles off` (D-145 point 3), never `--arm full`.

```sh
node out/test/bench/real-check.js --tasks-dir test/fixtures/outside-tasks
```

checks the small invented task kept in `test/fixtures/outside-tasks/word-count` (Node only).
