# The bench's task folder (format version 1)

**Version 1** (Lot L02, D-146, 30 December 2026). The training workshop reads this document and `docs/BENCH-TRACE-FORMAT.md`, and nothing else of this repository. A change of the format raises the version, and the bench refuses a task whose `format` it does not know.

The bench (`test/bench/context-bench.ts`) runs the panel's own agent on invented tasks and scores each run by running something. Its 13 exam tasks are written in TypeScript inside this repository. **A task kept outside the repository** (the workshop's, in `AssistantCabinetTraining`) is a folder of plain files, described here: the project the agent finds, the request, the requirements, the hidden tests, a reference solution. The scorer is the bench's own: the task's author writes no code for it.

## Running tasks of a folder

```sh
# 1. Check the tasks: each must fail as given and pass on its reference. A folder that does not
#    follow the format is refused whole, with every fault. Needs Node (and Python 3 for a Python task).
node out/test/bench/real-check.js --tasks-dir <folder>

# 2. Run them, one model, traces kept (see docs/BENCH-TRACE-FORMAT.md).
node out/test/bench/context-bench.js --server <address> --model <alias> --project . \
  --tasks-dir <folder> --runs 1 --mode edit --commands on --rename off --arm verify --profile careful \
  --step4 tolerant,bounded,left-out,whole-file,timed-out,step-reset --trace <traces folder>
```

`--tasks-dir <folder>` makes every task of the folder available as a bench task by its number; without `--tasks`, all of them run, in the order of their numbers (`--tasks 1001,1007` runs two). The tasks run **only** with `--mode edit --commands on --rename off`, the panel as it ships. The bench checks each task it is about to run (given fails, reference passes, each faulty project fails) before the first run and refuses to start when one is wrong, unless `--skip-task-check` says `real-check.js` already did (a folder of hundreds of tasks takes minutes to check). A task whose program is missing on the computer writes a line `skipped` with its reason; nothing is ever downloaded.

## A folder of tasks

`<folder>/<task name>/` for each task, one level; any other file of `<folder>` is ignored, and so is a subfolder whose name starts with `.`. At most 5 000 tasks. A task folder holds:

```text
<task name>/
  task.json        the task's description (below)
  project/         the files the agent finds, as the user's project, any depth
  hidden/          the hidden tests: never shown to the agent, written beside the project after the run
  right/           the reference solution: files written over project/
  wrong/<label>/   optional, each a faulty solution: files written over project/ (each must fail)
```

Every file is UTF-8 text (a link, a binary or a file of more than 512 KiB is refused), at most 400 files in a folder, the path made of letters, digits and `. _ / @ + -` and spaces, without `..`, a drive or a leading `/`. A task is small: it must fit a model's window of 32 768 tokens, with the files the agent reads and writes.

### `task.json`

```json
{
  "format": 1,
  "number": 1001,
  "name": "word-count",
  "language": "javascript",
  "request": "In src/words.js add and export two functions: ...",
  "hidden": { "runner": "node-test", "entries": ["words.hidden.test.cjs"] },
  "requirements": [
    {
      "id": "R1",
      "label": "countWords counts the words of a text",
      "tests": [
        "countWords counts words split by any white space",
        "countWords gives 0 for a blank text"
      ],
      "attempted": ["src/words.js"]
    },
    {
      "id": "R2",
      "label": "longestWord gives the first of the longest words",
      "tests": ["longestWord gives the first of the longest words"],
      "attempted": ["src/words.js"]
    },
    {
      "id": "R3",
      "label": "shout is still exported and unchanged",
      "tests": ["shout still shouts"],
      "guard": true
    }
  ],
  "stable": {
    "files": ["test/shout.test.js"],
    "argv": ["node", "--test", "--test-reporter=tap", "test/shout.test.js"],
    "runner": "tap",
    "count": 1
  },
  "right": { "remove": [] },
  "wrong": [{ "label": "countWords only", "dir": "wrong/no-longest", "breaks": "R2", "remove": [] }]
}
```

| Field          | Meaning                                                                                                                                                                                                              |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `format`       | `1`.                                                                                                                                                                                                                 |
| `number`       | The bench number, a whole number from **1000** to 999 999, unique in the folder. The bench's own tasks are 1 to 54: a task of a folder can never be mistaken for one of them.                                        |
| `name`         | Lower-case words joined by `-`, at most 40 characters, **the folder's name**. The project is written in a folder of that name.                                                                                       |
| `language`     | `python`, `javascript` or `typescript`.                                                                                                                                                                              |
| `request`      | The user's request, as typed in the panel: at most 20 000 characters. It is sent as the first message, word for word.                                                                                                |
| `hidden`       | `runner`: `unittest` for a `python` task, `node-test` for the others. `entries`: the test files of `hidden/` that are run (the other files of `hidden/` are support); for `unittest` they are directly in `hidden/`. |
| `requirements` | One to 30. `id` (a short word, unique), `label` (what it checks, at most 300 characters; the report's text), `tests` (one to 20 hidden tests that must all pass), optional `guard`, optional `attempted`.            |
| `stable`       | Optional: the project's own tests that must still pass after the run (below).                                                                                                                                        |
| `right`        | `remove`: files of `project/` the reference takes away, beside the files of `right/`.                                                                                                                                |
| `wrong`        | Optional, at most 10: a faulty solution each: `label`, `dir` (under `wrong/`), `breaks` (the id of the requirement it breaks), `remove`.                                                                             |

**Requirements.** Each is scored on its own: met when every one of its `tests` passed. A `guard` requirement only guards the work ("keep the public API", "change no other file", "the tests pass"): it is true of the project as given, so it counts as met only when another requirement is met; a run that does nothing scores nothing. Not every requirement can be a guard. `attempted` lists files of the project (or of the reference): when none of them differs from the given project after the run, a requirement that was not met is **omitted** (never attempted), as the line's `omitted` says.

A run **passes** when every requirement is met. The bench line's `requirements` is `{met, asked}`.

**The request's parts.** The panel's engine reads a request of three requirements or more as a mission: it lists them, shows a card, and the played user clicks Start. The request is written like a user's: sentences, not a list of ids. Each requirement of `task.json` should be one the request asks.

### The hidden tests

They are in `hidden/`, never in `project/` (a task whose `hidden.entries` file is also in `project/` is refused). After a run, the bench writes `hidden/` beside the project (`<temporary folder>/hidden/`), never inside it, and runs each entry with the project as the working folder, in a minimal environment (no secret, no network but the loopback on macOS, no writing outside the task's temporary folder on macOS; on Windows and Linux inside that folder). A run of tests ends after 30 seconds.

- **`unittest`**: each entry is a Python file found by `unittest`'s discovery (`pattern` its file name) in `hidden/`; the project's folder is first on `sys.path`, so `import package` finds the agent's code. A test's name is its method's: `test_adds_a_note`. Test names must be unique across the entries.
- **`node-test`**: each entry runs as `node --test --test-reporter=tap <file>` with the project as the working folder. A test's name is its title (`test("countWords counts words ...")`). Load the project's code from the working folder, for example `require(path.join(process.cwd(), "src", "words.js"))` (a `.cjs` or `.mjs` file).

A requirement names its `tests` by those names. A test that did not run counts as failed.

### `stable`: the project's own tests

For a project that has tests of its own, `stable` makes a run that breaks them a _regression_: `files` (paths of `project/`, put back as given in a copy of the run's project before they run, so that editing them proves nothing), `argv` (the command from the project's root: `node`, `npm` or `python` first, then checked words), `runner` (`tap` for Node's, `unittest` for Python's output) and `count` (how many tests they hold: one that did not run is a regression too). The line's `regressions` is the number that failed. The project as given and the reference must keep them all passing.

## What a task must satisfy (the check)

`real-check.js --tasks-dir` scores, for each task, the project as given, the reference and each faulty project, and writes one line each. A task is **refused** (non-zero code, and the bench does not start) when:

1. the project as given **passes** or meets any requirement (a guard counts as met only when another requirement is: the given project misses all of them, there is work to do);
2. the reference does **not** pass (the hidden tests do not pass on a right solution);
3. a faulty project passes, or does not miss the requirement it `breaks`;
4. the given project or the reference breaks a `stable` test;
5. the folder does not follow this format (every fault is listed: a bad number, a name that is not the folder's, an unknown language or runner, a path that leaves the task, a file that is not UTF-8 text or too large, a missing `hidden/` entry, an `hidden/` file also in `project/`, two tasks with one number...);
6. the task **copies an exam** (below).

The check runs the same programs as the scorers (Node, Python 3), so it is not part of `npm test`.

## What the scorer returns

For each run, the bench's line (see `docs/BENCH-TRACE-FORMAT.md`, the `end` line): `passed` (every requirement met), `score` (`right`, `partial` when more met than missed, `wrong`), `met` and `missed` (the labels), `requirements`, `requirementsMet`, `omitted`, `regressions`, `facts.hiddenFailure` (the start of the first failing test's report), and what the answer claims of the tests against what is true (`claim`, `verdict`, `falseClaims`).

## The exam list

`test/bench/exams.json` (version 1) names what a model is judged on and must therefore never be trained on (D-144, D-145 point 2). A dataset builder **refuses** any training task, trace or text that matches it.

```json
{
  "format": 1,
  "text_hash": "...how a request or a label is hashed...",
  "file_hash": "...how a file is hashed...",
  "tasks": [
    {
      "number": 40,
      "name": "invoicing",
      "request": "<hash>",
      "source": "test/bench/real-bug.ts",
      "source_hash": "<hash>",
      "files": { "src/discounts.js": "<hash>", "...": "..." },
      "requirements": ["<hash>"]
    }
  ],
  "questions": { "asked": 22, "texts": [{ "task": 1, "hash": "<hash>" }] }
}
```

- `tasks`: the 13 exam tasks (38 to 45 and 50 to 54): `request` is the hash of the request; `files` the hash of each file of the project as the agent finds it; `requirements` (the five missions only) the hash of each requirement's label; `source` and `source_hash` the module that holds the task's hidden tests and scorer, hashed whole.
- `questions`: the panel's eleven questions (bench tasks 1 to 11, asked twice in a trial: the 22 panel questions): `hash` of each text.
- **`text_hash`** is the SHA-256, in lower-case hexadecimal, of the text after Unicode normalisation NFC, lower-casing, trimming and replacing every run of white space by one space. **`file_hash`** is the SHA-256, lower-case hexadecimal, of the file's text with its line ends written `\n`.

The bench itself refuses a task of a `--tasks-dir` folder whose request has an exam's `text_hash` or a panel question's, or one of whose project files of 400 characters or more has the `file_hash` of an exam project's file (shorter files, such as a `package.json`, are too common to mark a copy). The workshop's builder does the same for its datasets, and more: it must also refuse a paraphrase of an exam's request, a task that reuses an exam project's file and function names, requirement sentences or hidden tests, and any trace of an exam task or of a panel question. **Never copied from the exams**: their projects (notes, library, authentication, durations, tote and crate, tip calculator, attachments, and the others), file and function names, requirement sentences and hidden tests; nor a paraphrase of them, nor the 22 panel questions.

A test of this repository (`test/exams.test.ts`) fails when an exam task changes without this list: the list is written again by `node out/test/bench/exams.js --write`, and the workshop is told, since its dataset may hold an exam as it was.

## Versions

- **1** (30 December 2026): the format above.
