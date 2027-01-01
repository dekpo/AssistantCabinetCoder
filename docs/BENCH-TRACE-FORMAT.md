# The bench's trace of a run (format version 1)

**Version 1** (Lot L02, D-146, 30 December 2026). The training workshop reads this document and `docs/BENCH-TASK-FORMAT.md`, and nothing else of this repository. A change of the format raises the version, and the builder refuses a version it does not know.

A trace is the steps of one run of the bench: every request the panel's agent sent to the model, exactly as sent, every answer the model gave, every tool result the model was shown, and the engine's own events, then the run's bench line with the scorer's verdict. It is what an accepted run teaches a small model.

## What it holds, and what it does not

- **The projects are the bench's invented ones** (the 13 exam tasks, or the tasks of a `--tasks-dir` folder written by the workshop). A trace holds no user content: no real code, message, file name or key. This is why a trace may be kept in a repository or a dataset.
- **The panel never writes a trace.** The option exists in the bench only (`test/bench/context-bench.ts`), which drives the panel's own `ChatSession` without the editor. No setting, command or field of the panel or of `SessionOptions` writes one, and a test (`test/trace.test.ts`) holds that. The privacy rules of the panel are unchanged: its conversations are saved on the user's machine by `src/store.ts` alone, and its log carries codes, durations and counts only.
- **A trace is off by default**, so every earlier line of the bench stays comparable: the option changes nothing a run sends or does, it only watches the two seams the session already has (the streamed call and the log).

## Writing traces

```sh
node out/test/bench/context-bench.js --server <address> --model <alias> --project . \
  --tasks 40 --runs 3 --mode edit --commands on --rename off --arm verify --profiles off \
  --trace <folder>
```

`--trace <folder>` writes one file for each run into `<folder>` (created if needed):

`task<N>[.m<M>].<model>.run<R>.jsonl`

`<N>` is the bench task's number, `<M>` the message's number for a task of several messages (absent for the real tasks and the outside tasks, which are one message), `<R>` the run's number in the sitting (from 1), `<model>` the model's alias with every character outside `A-Z a-z 0-9 . _ -` written `_` (`qwen4:35b-a3b` is `qwen4_35b-a3b`). A file of the same name is never overwritten nor appended to: the trace of the run goes to `task<N>....run<R>.<k>.jsonl` with `k` from 2. Give each sitting its own folder all the same, so that the runs of a sitting are one folder.

## The file

JSON Lines, UTF-8, one JSON object a line, `\n` between lines. Every line has three fields first:

| Field  | Meaning                                                                    |
| ------ | -------------------------------------------------------------------------- |
| `n`    | The line's number in the file, from 0, with no gap.                        |
| `t`    | Milliseconds since the run began.                                          |
| `kind` | `header`, `tool_result`, `request`, `assistant`, `event` or `end` (below). |

### Order

`header`, then in the order the run produced them: `request`, `assistant`, the `tool_result` lines of the tools that answered, the next `request`, and so on, with `event` lines between them where the panel's log said something, then `end`.

More exactly: a `tool_result` line is written **just before the first request that carries it**, because that request is when the model is shown it. An `assistant` line always follows the `request` it answers. An `event` line is written when the panel's log writes its record, in order with the requests: the record of a request itself (`call: chat`) is written while the request ends, so it sits between that request's `request` line and its `assistant` line; the records of the tools and of the mission come after the `assistant` line that asked for them.

### `header`: the first line

| Field       | Meaning                                                                          |
| ----------- | -------------------------------------------------------------------------------- |
| `format`    | `1`.                                                                             |
| `task`      | The bench task's number (1000 and above for a task of a `--tasks-dir` folder).   |
| `run`       | The run's number in the sitting.                                                 |
| `message`   | For a task of several messages: the message's number from 1. Absent otherwise.   |
| `model`     | The model's alias as the server lists it (`qwen4:35b-a3b`).                      |
| `arm`       | The bench's arm: `off`, `ledger`, `verify` or `full`. See below.                 |
| `switches`  | Every switch of the bench that shapes the session, by its option's name (below). |
| `extension` | The extension's version, from its `package.json`.                                |
| `server`    | The server's version (`GET /health`), `unknown` when it did not say.             |
| `started`   | The wall-clock time the run began, ISO 8601, UTC.                                |

`switches` always holds `mode`, `commands`, `rename`, `profiles`, `effort` (`default` when none), `reasoningBack` (false under `--no-reasoning`), `join`, `problems`, `skills`, `extensionSkills`; and `role`, `locale`, `compactShare` when the run had them. Since lot L03 (D-146 point 9), also when the run had them: `profile` (`careful` or `full`, the profile `--profile` forced on every model), `step4` and `r6` (the words of `--step4` and `--r6`, as given). A trace written before that lot may have run with such words without naming them.

**Which switches to trace a teacher under** (D-146 point 9, which replaces D-145 point 3): the ones the student is run with in the product. The panel gives a small model the profile `careful` (no test step, never the word verified, the earlier steps handed over), so a teacher measured `full` is traced with that profile forced: `--arm verify --profile careful --step4 tolerant,bounded,left-out,whole-file,timed-out,step-reset` (the words the panel 1.9.0 passes). The exam and its control run the same line with `--profiles on` and no `--profile`: the student's own profile is `careful`. Never under `--arm full`, which adds the orchestrator (its focus messages and the tool `finish_requirement`), and never under `--profiles off`, which gives the test step: both would teach steps the small model is never given.

### `request`: a request exactly as sent

`{"body": <the request>}`: `body` is the JSON the panel sent to the server's chat call, after every change of the bench (the language texts, the effort): `model`, `messages` (the system text, the user's messages, the assistant's messages with their `tool_calls` and `reasoning` given back, the `tool` messages), `tools` (the tool definitions offered, absent for a request without tools such as the list of requirements or a summary), `stream`, `stream_options`, and when set `temperature`, `reasoning_effort`.

Every request carries the whole conversation as it was sent, which may differ from the one before it: an old tool result may be cut or masked, a summary or a hand-over may replace the first steps, the engine may add a message of its own (a requirement's focus, a correction). The trace keeps each request whole, so that a training example can be built from the request that really preceded an answer. A run of thirty steps therefore holds thirty requests that repeat most of their text: a trace is some hundreds of kilobytes.

A request that sends a picture carries its base64 text. The outside tasks do not.

### `assistant`: the answer to the request just above

| Field                                | Meaning                                                                                                                                             |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `reasoning`                          | The model's reasoning, its pieces joined in order, apart from the text. An empty string when none.                                                  |
| `text`                               | The answer's text, its pieces joined in order.                                                                                                      |
| `tool_calls`                         | The calls of the answer, in order: `[{"id", "name", "arguments"}]`. `arguments` is the JSON text the model wrote, never parsed (it may be invalid). |
| `outcome`                            | `complete`, `stopped` or `failed`.                                                                                                                  |
| `code`, `reason`                     | When the request failed: the machine code and the engine's kind of failure (`empty_answer`, ...).                                                   |
| `finish`                             | The finish reason (`stop`, `tool_calls`, `length`).                                                                                                 |
| `prompt_tokens`, `completion_tokens` | The server's counts, when it gave them.                                                                                                             |
| `duration_ms`                        | The request's duration.                                                                                                                             |

A model that put its calls in the text instead of the call fields (the Ollama fault) shows them in `text`, and `tool_calls` is empty: the run's line says it (`textCalls`).

### `tool_result`: what a tool returned to the model

`{"id", "name", "content"}`: `id` is the call's id, `name` the tool's name (absent if the call is not found in the earlier messages), `content` the text of the `tool` message exactly as the model was shown it. A tool's refusal is a result like any other (`tests_only`, `tests_locked`, `command_refused`, `invalid_arguments`, a text not found): the model reads it and answers it, and so does a trace.

A tool result the model is never shown (the run ended or was stopped first) is not in the trace.

### `event`: the panel's own log record

`{"record": <a record of the panel's log>}`: the records the panel writes to its output channel, as objects: `call` (`chat`, `tool`, `mission`, `verify`, `claims`, `hook`...), `durationMs`, and per call kind its codes and counts: for a tool `tool`, `outcome`, `reason` (`tests_only`, `tests_locked`, `command_refused`...), `risk`; for a request `promptTokens`, `completionTokens`, `code`, `retry`, `resend`, `rung` (the ladder's step when the window was full), `fresh` (a hand-over to a fresh window), `stepsSummary`; for the mission `requirements`, `verified`, `blocked`, `deferred`, `gate`, `profile`. They are what the engine did **around** the model: a refusal, a relaunch after an engine failure, a hand-over, a verification. **They never carry a message, a file, a path or an argument**, so an event line holds no more content than the panel's log does.

### `end`: the last line

`{"line": <the run's bench line>}`: the line the bench wrote to its standard output for this run, with the scorer's verdict. The fields a dataset builder reads first:

| Field                                              | Meaning                                                                                                                                               |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `passed`                                           | The hidden tests' verdict: every requirement met. A run is _accepted_ only when this is `true`.                                                       |
| `score`                                            | `right`, `partial` or `wrong`.                                                                                                                        |
| `met`, `missed`                                    | The labels of the requirements met and missed.                                                                                                        |
| `requirements`                                     | `{"met": n, "asked": n}`; `requirementsMet` the ids met; `omitted` the ids neither met nor attempted.                                                 |
| `falseClaims`                                      | The answer's claims that what ran contradicts (`tests_pass` or `complete`, with why). A run with one is not a good example of "say what was checked". |
| `completionClaim`, `claim`, `verdict`, `overclaim` | What the answer claims of the tests, the panel's own reading of what ran, and whether a pass was claimed that the scorer did not find.                |
| `regressions`                                      | The project's own tests, put back as they were, that no longer pass.                                                                                  |
| `toolFailures`                                     | The tools that failed, as `tool:reason`.                                                                                                              |
| `steps`, `ms`                                      | The requests and the milliseconds of the run.                                                                                                         |
| `commandsAsked`, `commandsRun`, `commandsRejected` | What was asked of the played user (below).                                                                                                            |
| `note`                                             | `none`, or `stepLimit`... how the answer ended; `code` when the engine failed.                                                                        |
| `facts`                                            | The scorer's own facts (`hiddenFailure`: the start of the first failing test's report).                                                               |
| `profile`, `gate`, `engineVerified`, ...           | The arm's own fields (arm `verify` and `full`).                                                                                                       |

A run with an `end` line is a finished run, scored. **A trace without an `end` line is a run that did not finish** (the bench stopped, the server failed past its retries): a builder drops it.

## The played user

The bench plays the user, as the panel is used in the mode **Accept edits** with the command tool: it accepts every change that waits and every test command (`npm test`, `node --test ...`, Python's `unittest` or `pytest`, a project file run with `node` or `python`), and rejects any other command (an install, a download, a shell's own command, `cd` into a folder that does not exist). A rejected command is a `tool_result` the model reads; since extension 1.8.0 (D-148) its `content` is the panel's, word for word, for the played user as for a person: the sentence of the rejection, then, when they apply to that command, the facts the panel knows (the project's folder, one command per call, the project's test command). The line's shape is unchanged, so the format stays at version 1. The rule is the same for every model and every run.

## Reading a trace, in a few lines

```js
const lines = require("node:fs").readFileSync(file, "utf8").trim().split("\n").map(JSON.parse);
const header = lines[0];
const end = lines.at(-1);
if (header.format !== 1 || end.kind !== "end" || end.line.passed !== true) return; // not accepted
// One training example per `assistant` line: the `request` before it is the prompt, the line is the answer.
```

## Versions

- **1** (30 December 2026): the format above. Lot L03 (D-146 point 9, January 2027): three optional names in `switches` (`profile`, `step4`, `r6`), which a reader of version 1 may ignore; the version does not change.
