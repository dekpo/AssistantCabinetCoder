# Lot P8a: what was checked, said by the panel, and a lost tool call

> **Ready to launch once P7g is merged into `develop`** (P7g built on 17 December 2026, 0.32.0, D-091; its human test `docs/human-tests/P7g-background.md` passed on Windows on 17 December 2026 after four fixes, the macOS run still to come). It waits for no other project. Written on 17 December 2026 (D-090).

Branch: `feat/p8a-verification-report`, from `develop`. Version: the next minor one. Estimate: 5 hours, and 10 minutes of test.

## Goal and why

"Never declare a task finished because the code was changed" (the owner's brief, 17 December 2026). A model says "all tests pass" when it ran none. The server measured it: `coder-medium` at `low` let believe that everything was done in 25 runs of 30 when it was not (its D-152). The panel knows what really happened, so the panel says it (lesson 109).

## Facts

- `ViewTurn.lastCommand` (`session.lastCommandOf`) already gives the last command and its exit code; `ViewState.files` the changed files; `refusedEdits` and `failedEdits` the edits that were not applied; `CommandState` what became of a command. Nothing of the report needs saving: it is made from the steps, like these lines.
- `list_problems` and the problems after an edit give the editor's own errors (D-067).
- **From P7g (0.32.0, D-091):** a command sent to the background is saved with `ToolStep.command` `"background"` and its number (`ToolStep.background`); while it runs it proves nothing. Its end comes later, on the answer that was last then (`AssistantTurn.backgroundEnds`: `passed`, `failed` with `code`, `unknown`, `stopped`, `still_running`, `closed`). `closed` and `unknown` are never a success; a command the user stopped is `stopped` whatever its exit code (found in the human test). `conversation.backgroundWithoutEnd` lists the calls whose end is not known yet.
- A command that passed **before** the last edit proves nothing about the code after it. This order is the heart of the lot.
- The server's `docs/handoffs/CODER-EXTENSION.md` section 13.3 (read only, its `develop`): at `medium`, which becomes the default of `coder-medium` in its packages of 20 December 2026, a tool call can arrive as the final answer: `finish_reason` `stop`, no `tool_calls`, and a whole `content` that is one JSON object holding every required argument of an offered tool (3 runs of 30). Nothing in `src/` handles it today.

## Tasks

1. **`src/report.ts`, pure:** from the steps of an answer, what was changed and what was checked after the last change. Kinds of check: tests, a build or a type check, a lint, the editor's problems. A command is recognised by its words (`npm test`, `pytest`, `cargo test`, `go test`, `dotnet test`, `tsc`, `eslint`...) and by the scripts of `package.json` through `commands.definitionFile`. One that is not recognised is named as a command, never as a test.
2. **The lines under an answer that changed a file:** checked and passed; checked and failed; **checked before the last change only**; **not checked**. Short, in `messages.ts`, with the command and its exit code. No line when nothing was changed.
3. **One button, "Check now"**, when a change was not checked: it sends `/fix-tests` or the project's own test command as a message of the user. Never by itself.
4. **The model is told the truth too:** when it ends an answer with changes that were not checked, the next request carries one short sentence. Measure first whether one more step ("you changed files and checked nothing: check, or say that it was not checked") helps: bench, `coder-medium`, five times with and without. Kept only if it does, once an answer at most, and never in Plan.
5. **The lost tool call** (section 13.3): recognised exactly as the server says, not shown as an answer, not given back to the model, the step sent again by the usual rule of failures (`FAILURE_REASONS`, `MAX_RETRIES`). **Never run as a call.** A real answer that is JSON, asked by the user, must pass: a test for each side.
6. Write in `docs/handoffs/SERVER.md`, next free section, that this lot takes 13.3 (their 13.4 asks for it).
7. README, decision, lessons, human test.

## Done means

Tests for: passed, failed, checked too early, never checked, stopped, still in the background (P7g), end unknown (never "passed"). The human test: one request whose tests are run, one whose tests are not.

## To decide with the owner at the start

1. "Not checked" in a neutral colour (recommended: it is a fact, not a fault) or in yellow.
2. The button of task 3: yes (recommended) or no.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
