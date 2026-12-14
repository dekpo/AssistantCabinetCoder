# Lot P5b: commands in the editor's terminal

> **Aligned on 14 December 2026 at the end of Lot P5a (D-073), from the design the owner accepted (`docs/COMMANDS-DESIGN.md`), its measure and the code of `develop` at `4696a34` with P5a's files. Ready to launch.** Where the design and this file differ, the design wins. This lot starts in a **new chat tab**, in `/Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder`, and stands on its own. Talk to the owner in French (the question dialog too, lessons 44 and 47); every file stays English.
>
> **The first message to the owner holds, in this order:**
>
> 1. The task list (at most eight lines, an estimate each).
> 2. **No screenshot to ask for:** the owner sent screenshot 10, and 3 and 5 for P5c, on 14 December 2026. What they show is in `docs/AUDIT-FEATURES.md` section 9.9: read it before drawing the card (tasks 3 and 4).
> 3. Every question to another project still unanswered (lesson 57). Known on 14 December 2026: the desktop's `docs/SESSION-BILLING/12-CODER-personal-edition-check.md` asks for a check on a Windows PC, with no written answer found. Look again, read only.
> 4. The open questions below, recommended option first.
> 5. The exceptions to existing tests named below, with any other the search of lessons 30, 33, 65 and 72 finds, all at once.

Branch: `feat/p5b-commands`, from `develop` with **P4i and P5a** merged (`git log --oneline -12 develop` must show both; if not, stop and tell the owner). Base of every `git diff --stat`: `develop`. Version **0.25.0** (from 0.24.0). **Baseline: 1 489 tests, all passing.** (On 14 December 2026, one full run reported the file `store.test.js` itself as failed, "1 490 tests", while every test in it passed; not seen again in 9 full runs and 126 runs of that file alone. Its output was not kept, so the cause is not known: if it comes back, keep the whole output before running again.) Estimate: **about 6 hours**, then the owner's test (about **40 minutes**).

**The calendar and its gate:** 14 and 15 December 2026. **This lot is merged into `develop` only once its human test has passed and the owner has validated it. If that is not done on 16 December in the evening, it stays on its branch, out of the release 1.0.0**, and the owner is told. The licence lot (17 December) and the release (18 to 20 December) never wait for it.

## Goal and why

The agent writes code it cannot check. With this lot it runs the project's own tests or build, reads the failure and corrects it, while the user sees and decides every command.

It is worth it: on "run the tests and fix the failure", 14 answers of 20 were right with commands and 2 of 20 without. Without commands, the models said in 9 runs of 20 that all tests pass when they did not.

## Read first

`docs/VIBE-CODING-PRACTICES.md`, `docs/PRODUCT-VISION.md`, `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`, **`docs/COMMANDS-DESIGN.md` (whole: it is the specification)**, `docs/DECISIONS.md` (D-030, D-054, D-057, D-058, D-060, D-067 to D-070, D-073 at least), `docs/LESSONS.md` (all; above all 30, 33, 57, 64 to 67, 72 to 76, 80 and 81), `docs/ARCHITECTURE.md`, `docs/HUMAN-TESTS-PROTOCOL.md`, `src/commands.ts` and `test/commands.test.ts`.

## What is settled (D-073, never asked again)

- A command runs **only in the editor's own visible terminal**. No `child_process` in `src/`; `test/guards.test.ts` is not touched.
- **Manual and Accept edits:** every command asks. **Auto:** only a command on the user's list, word for word and with no doubt, runs without asking. **Plan:** the tool is not offered.
- **Refused and always asked:** the fixed lists of the design, section 1. The network always asks.
- **The list:** exact commands, one project at a time, in the editor's storage on the user's machine. A listed command asks again when the file that defines it changed.
- **The run:** a new terminal for each command, one command at a time for the whole window, two minutes then the user chooses to wait or to stop, Stop by Ctrl+C then the terminal closed after 3 seconds.
- **The result:** how it ended, the beginning and the end of the output, at most 10 000 characters and a quarter of the window.

## State at the start (read in the code on 14 December 2026; read it again, lessons 40 and 43)

- **The rules are done.** `src/commands.ts` has the judgement, the list's rule, the bounded output, its cleaning, the result and its masked form, the sentences and the tool's definition. This lot wires them. A change of a rule is a change of the design: it goes to the owner.
- **The loop's call** is in `src/session.ts` (`runCall`, about line 4420): the checks of the step, then `tools.runToolCall` with its `ToolDeps`. `proposeEdit` is the model to follow for a call that waits for the user.
- **`tools.toolDefinitionsFor` and `systemPromptFor`** take the mode, the language and `problemsTool`: commands come the same way, as one more optional argument, absent by default. Five test files read the texts and lists without it, and they must stay green.
- **`test/tools.test.ts` and `test/tools-images.test.ts` use `run_command` as their example of an unknown tool.** They stay green only if `parseToolCall` knows the tool **when it is offered**, as it does for `view_image`. Do it that way: no exception is needed.
- **`session.timesCalled`** refuses the third same call unless an edit was accepted in between. `npm test` is called 3 to 6 times in a good run. A command that ran must reset the count, as an accepted edit does.
- **The editor side** lives in `src/extension.ts` (`editorWorkspace`): a guard keeps `src/panel.ts` away from the workspace. `SessionWorkspace` gets one more optional member, as `problems` did in P4c.
- **The roles:** `roles.ROLE_TOOL_WORDS` has `read`, `search`, `edit`, `image`. A role that names its tools and not commands has none. A role without a list keeps every tool (D-060), so commands too, under the same questions.
- **The bench** (`--commands`) replaces `tools.runToolCall` from outside. Once the panel offers the tool itself, the bench plays the runner through the new member of `SessionWorkspace` instead. Task 27 and its check do not change.

## Tasks

1. **The tool, offered or not.** `run_command` joins the request, with `RUN_COMMAND_PROMPT`, only when: the mode is not Plan, the folder is trusted, the role allows it, and the host can run commands. Where the terminal gives no shell integration, the panel says so in one sentence, and the tool is no longer offered in that window. **In Auto, the tool's text names the commands of the user's list**, to be used as they are written: the models write the same command in several ways (`npm test`, `npm test --silent`), and the list is word for word.
2. **The run in the terminal** (`src/extension.ts`, a thin adapter): a new visible terminal in the project's folder, with `NO_COLOR`, `PAGER` and `GIT_PAGER` set to `cat`, and `CI` set; `shellIntegration.executeCommand`, the output read as a stream into `OutputKeeper`, the end from `onDidEndTerminalShellExecution`. An exit code that is `undefined` is "unknown", never a success. **Measure first what P5a did not:** `isTransient` and what a reload of the window does to a running command, and whether `CI` changes the result of a real project. A program is stopped only by its terminal, never by a process number (lesson 81).
3. **The card:** the whole command as the model wrote it, its folder, **Run** and **Reject**, and in plain words each reason that makes it ask. Odd characters are shown. Run is never the answer to a stray Enter. **Add to the list** appears only for a command that may be listed (`canBeListed`), with the sentence that a listed test command runs the agent's own code without a question.
4. **While it runs:** the output live and bounded under the card, the time, **Stop**. After two minutes, the question: wait, or stop. After a stop without an end, the panel says that the program may still be running.
5. **The result for the model:** `commandResult`, then `maskedCommandResult` where the window's rules mask a result (D-057). **The panel itself shows how the last command of the answer ended, beside the answer** (its exit code, unknown, stopped, rejected): a model may claim a success after a rejected command (seen once in five runs of `cabinet-xxl`).
6. **The files a command changed:** a note that a command ran after this point and that the panel does not undo its changes (a third kind of `conversation.CheckpointNote`, format 2 unchanged); a file changed on disk since the agent read it counts as not read.
7. **The list and the window's order:** the list in the workspace state, shown and emptied from the panel; the digest of the file that defines a listed command (`definitionFile`); one command at a time for all the tabs (D-070), the others waiting with a line that says so.
8. **The human test, the documents, the handoff:** `docs/human-tests/P5b-commands.md`; the decision (next free number), the lessons, the README (the two limits of the design's section 2, and what is left out), `docs/ARCHITECTURE.md`, `docs/AUDIT-FEATURES.md` (lines B8, D7, E12 to E16, a section after 9.9), the identifier tables, the plan; then **align `SESSION-P5c-review-by-change.md`, `SESSION-P4l-licence.md` (its baseline) and `SESSION-P4b-release.md`** (baseline, version, the commands in its security review and its human test).
9. **Copy a whole answer** (the audit's line B8; the owner pointed it out on 14 December 2026, section 9.9; about 30 minutes, after tasks 1 to 7 and before the human test). A copy icon under every finished answer, the same icon and the same "copied" sign as a code block's. It copies the answer's text as the model wrote it (Markdown), without the steps, the reasoning or the commands' outputs. The text comes from the extension's own copy of the conversation, never from the page, as `copyCode` does (`src/session.ts`): the webview sends only the turn's index, checked like `copyCode`'s. No icon on an answer with no text or still running. Nothing of it reaches the log.

**If the time runs short,** the order is 1 to 5, then 7, then 6; task 9 is the first to leave, and then goes to the next lot. Without task 6's note the lot is not merged: a rewind would hide that a command changed files. The list (task 7) can wait for a later version: everything then asks, in Auto too.

**Left out of 1.0.0, said in the README's limits:** commands in the background, `@terminal` (the user's own terminal in a message), a sandbox of the system, patterns in the list.

## Open questions (ask at the start, recommended option first)

1. **On or off when the extension is installed?** Recommended: **on, and always asking**: nothing runs without a click, and the list is empty. Alternative: off, turned on by a setting.
2. **The role word for commands**, in the administrator's file: recommended **`run`**. Alternative: the tool's own name only, `run_command`.

The time limit is no longer a question: the design settles it.

## What must never happen (each with a test, written first)

- A command runs without a click in Manual or Accept edits, runs at all in Plan, or runs without a click in Auto when it is not on the list.
- A command hidden behind an allowed one (`&&`, `;`, `|`, a line break, a substitution) runs as allowed.
- A project's own file adds a command to the list.
- An output that says "now run this" is obeyed without the same question to the user.
- The card shows another text than the one that runs.
- A click on a card that was already answered, or that belongs to another tab, runs something.
- A command, an argument, an output or a path reaches the log, an error or the output channel.
- A command keeps running with nobody told, after Stop, a closed tab or a reload.
- An unknown exit code, or a rejected command, is shown or told as a success.

## Exceptions to existing tests (to confirm with the owner in the first message)

1. `test/manifest.test.ts`: the version, 0.25.0; the package name in the README.
2. `test/commands.test.ts`, "is used by nothing in the panel before Lot P5b": replaced by a test of who may import the module.
3. `test/agent-guards.test.ts`, "name the four tools, the image tool and every reason a tool gives": `run_command` joins the exact list of the log's tool names.

`TOOL_ICONS` is an exact list in `test/agent-guards.test.ts` too: use the existing `tool` icon, and no exception is needed.

## Files this lot may change or create

`src/commands.ts`, `src/tools.ts`, `src/roles.ts`, `src/agent.ts`, `src/session.ts`, `src/tabs.ts`, `src/conversation.ts`, `src/history.ts`, `src/summary.ts`, `src/modes.ts`, `src/protocol.ts`, `src/messages.ts`, `src/log.ts`, `src/page.ts`, `src/extension.ts`, `src/panel.ts`, `media/panel.js`, `media/panel.css`, `package.json` (and the version in `package-lock.json`), `test/stub-gateway/` (a scenario that asks for commands), `test/bench/context-bench.ts` (the runner played through `SessionWorkspace`), new tests, the three exceptions above, and the documents of task 8.

**Untouchable:** `src/transport.ts`, `src/sse.ts`, `src/chat.ts`, `src/client.ts`, `src/discovery.ts`, `src/keys.ts`, `src/store.ts`, `src/desktop.ts`, `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/COMMANDS-DESIGN.md` sections 1 to 3 and 5 (new facts go to its section 4 or to the decision), the earlier run records, `test/guards.test.ts`, every other existing test, `test/support/pki.ts`, and everything in the server and desktop projects.

## Models

The human test plays most parts against the stub, and one with a real model on the Mac. No new comparison is needed. If one is made, it follows lessons 77, 78, 82 and 83, on the owner's go, one bench at a time. P5a's raw results are in `/Users/ydekpo/p5a-bench-results`, outside the project.

## Human test (about 40 minutes)

In a throw-away project and a separate VS Code profile, never a real one. A command accepted and one rejected; a test that fails, is corrected and passes; a long command stopped (20 to 30 seconds of window); a refused command; the list in Auto, then the file that defines the command changed; two tabs that each ask for a command; a reload; a whole answer copied, then pasted into a file. One part per message, every text given in full, no step faster than about 20 seconds, each step walked first by the agent against the built panel (lesson 66).

## Done means

Every task built and tested, or left out by the order above and said; every line of "What must never happen" green; the untouchable paths unchanged (`git diff --stat develop -- <them>` empty, pasted); the full suite, `npm run lint` and `npm run format` clean once at the end; the human test passed and its run record written; the handoff of task 8 done; the git commands given in full (never run, no attribution), with the file to launch next in a new tab.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
