# Lot P5a: the commands, their safety design and their measure

> **Written on 12 December 2026 at the end of Lot P4m, from its row in `PLAN-EXTENSION.md`, the audit (`docs/AUDIT-FEATURES.md`, lines E12 to E16 and D7, section 5) and the owner's last order of 12 December 2026, at night: the commands before the opening of the sales, so **this lot runs on 13 December, at the same time as P4i**, then P5b, P5c, the licence lot P4l (17 December) and the release 1.0.0 (18 to 20 December).**
>
> **This lot works in a folder of its own**, `/Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder-p5a` (a git worktree of the same repository): check it first with `pwd` and `git branch --show-current`, and never write in `/Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder`, where P4i works. The owner's standing preferences are in `/Users/ydekpo/.claude/projects/-Users-ydekpo-Documents-CURSOR-AssistantCabinetCoder/memory/MEMORY.md`: read them, they are not loaded by themselves in this folder. This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French (the question dialog too, lessons 44 and 47); every file stays English. Measure before building (lesson 17).
>
> **The first message to the owner holds, in this order:**
>
> 1. The task list (at most eight lines, an estimate each).
> 2. **The request for screenshot 10** of the audit's section 9.3: in the reference (Claude Code's extension), a long command running, with its live output and the **Run in background** button. One or two pictures, sent as they are, without hurry, never renamed. They do not hold the lot back.
> 3. Every question to another project still unanswered (lesson 57): read `docs/handoffs/SERVER.md` section 25 and the server's and the desktop's handoffs, read only.
> 4. **The change of a binding rule, which only the owner can make**: today the extension starts no process (a guard test forbids it). Nothing of task 3 onwards begins before the owner's yes.
> 5. The open questions below, recommended option first.

Branch: `feat/p5a-commands-design`, from `develop` with P4m merged (`16efb7f`) and this plan committed. Base of every `git diff --stat`: `develop`. Version **unchanged, 0.23.0**: nothing new is reachable in the panel before P5b. **Baseline: 1 291 tests, all passing.** **P4i is merged first.** This lot writes its handoff (decision, lessons, plan, identifier tables, architecture, audit) only after the owner has merged `develop`, with P4i in it, into this branch: so the two lots never write the same lines. If P4i is not merged when this lot is ready, the handoff waits and the owner is told. Estimate: **6 hours**, then the models' time on the Mac (about one hour, on the owner's go). No human test: this lot ends with a design the owner accepts and numbers.

## Goal and why

The agent cannot run a command or the tests. The audit calls it the biggest gap: on a large code base, the agent cannot check that what it wrote builds and passes. A command can also delete files, send code out of the machine or never end. So this lot settles the rules and measures the gain **before** P5b gives the panel a `run_command` tool.

Two questions to answer:

1. **Is it worth it, with local models?** The bench task "run the tests and fix the failure", with and without commands.
2. **Under which rules is it safe enough** for a professional's project, in each of the four modes?

## Read first

`docs/VIBE-CODING-PRACTICES.md`, `docs/PRODUCT-VISION.md`, `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`, `docs/DECISIONS.md` (D-027, D-054, D-055, D-057, D-058, D-060, D-065, D-067, D-069, D-070, D-071 at least), `docs/LESSONS.md` (all; above all 17, 30, 33, 34, 40, 43, 46, 57, 62, 65, 67, 72 and 74 to 77), `docs/ARCHITECTURE.md`, `docs/SPIKE-FINDINGS.md`, `docs/AUDIT-FEATURES.md` (sections 1, 5 and 9, lines D7 and E12 to E16), `docs/handoffs/SERVER.md` section 25, `test/guards.test.ts`, `src/modes.ts`, `src/tools.ts`, `src/roles.ts`, `test/bench/context-bench.ts` (its head comment is the manual), `test/bench/problems-task.ts`.

For the reference, its public documentation read again and dated (pages under `https://code.claude.com/docs/en/`: `tools-reference`, `permissions`, `sandboxing`, `vs-code`) and its changelog (2.1.323). For the editor, the terminal shell integration page of the VS Code API. No search names this project, its owner or its code.

## State at the start (checked on 12 December 2026; read it again, lessons 40 and 43)

- **The guard:** `test/guards.test.ts`, "uses none of the risky or content-writing constructs", forbids `child_process` in every file of `src/`; the allowed `node:` modules are a fixed list in the same file. **An existing test is never edited without the owner's named exception.** Commands through the editor's own terminal would leave this test as it is.
- **The modes** (`src/modes.ts`): `manual`, `edit`, `plan`, `auto`; `editRisk` is the safety check of an edit applied without asking. A command needs its own check.
- **The roles** (`src/roles.ts`): the tool words are `read`, `search`, `edit`, `image`. A role that does not name commands must not get them.
- **The log** carries codes, durations and counts only: never a command, an argument, an output or a path.
- **Untrusted folders:** `package.json` declares `capabilities.untrustedWorkspaces`; read what it says before the design.
- **The minimum editor** is VS Code 1.140. Nothing was ever measured here about the terminal's shell integration: what it gives (the output as a stream, the exit code), when it is missing (some shells, a profile that breaks it), and on Windows. Say it as unknown until it is measured.

## The models and their levels: what the trials of 12 December 2026 settled

Binding for every measure of this lot, so that the server, the desktop application and this extension stay in line:

- **Take the models from D-071**, read again with `GET /ide/v1/models` on the day. `qwen3.5:122b` and `gemma4:31b` were removed from the Mac by the owner on 12 December 2026.
- **No level or model setting is changed on the server.** A level is tried per request (`--effort <level>` of the bench).
- **A level measured in one product does not hold in another:** the desktop application's tasks and the editor's are measured apart.
- **Method:** at least four passes before a level or a model is called better; the arms interleaved; the server's state read before and after; every answer not scored right read by hand; **every expected answer verified by opening each line** (lesson 77).
- **Results are recorded at once** in a folder of their own outside the project, `/Users/ydekpo/p5a-bench-results` (those of P4m are in `/Users/ydekpo/p4m-bench-results`), with the date, the start, the end, the model and the level of every run.
- One bench on the Mac at a time, on the owner's go, the desktop application closed. **On 13 December the owner has a practice test around noon on the same server:** ask for the hour before any run, and look at `GET /ide/v1/status` and the engine's loaded models first; another session may be measuring.

## Tasks

1. **The facts** (no model): the reference's rules (above); then a small throw-away extension or script, outside `src/`, that measures what the editor's terminal gives on the Mac: output, exit code, a long command, a stop, two commands at once, a shell without integration. The owner is asked only for unhurried clicks. Findings go to `docs/SPIKE-FINDINGS.md` as a dated section, if the owner allows that file for this lot.
2. **The design, one page, for the owner's decision:** for each mode, what runs without asking, what asks, what never runs. It answers the open questions, and the cases below.
3. **The rules as code, pure and not wired to the panel:** a module `commands` (the name is checked against the guards first, lesson 72) that takes a command line and says `allowed`, `ask` or `refused` with a fixed reason word, bounds an output to the window's share (the beginning and the end kept, since a test's failure is at the end), and masks it like a result. A command line it cannot read with certainty (chained commands, redirections, substitutions, line breaks, invisible characters) is never `allowed`.
4. **The tests of those rules**, written as attacks first: a command hidden after an allowed one, a path out of the project, a secret file read and sent out, a deletion, a program that changes the git history, an endless command, an output of several megabytes, an instruction written in an output.
5. **The bench task 27, "run the tests and fix the failure"** (`test/bench/command-task.ts`, next free number): a small TypeScript project written for each run whose test fails for a reason that the code alone does not show; the bench plays the runner, inside the temporary folder only, for the project's own test command and nothing else. Scored on the files and on the real test run afterwards, and on whether the answer says the truth about the result.
6. **The measure**, on the owner's go: with commands and without, at least four runs an arm, on `coder-medium`, `coder-large`, and the models D-071 keeps for the 128 GB Mac. The right result, the steps, the seconds, the number of commands, the invalid calls.
7. **The decision** (next free number after P4i's D-072), the plan, the prompt of P5b (`SESSION-P5b-commands.md`, already written as a plan: align it on the accepted design and the measure), and the git commands for the owner.

## The cases the design must answer

- A command's output is text written by someone else: it is data, never an instruction to the agent.
- A command changes files behind the agent's back: the checkpoints (D-058) and "read before edit" must know or say so.
- Two tabs work together (D-070): two commands at once in the same project.
- The user stops the answer while a command runs: what happens to the command, and what the panel says.
- The window is 32 768 tokens for most models: what an output may take of it.
- Plan mode reads only; a role without commands has none; an untrusted folder has none.

## Open questions (ask at the start, recommended option first)

1. **Change the rule "the extension starts no process"?** Recommended: yes, in one narrow form: a command runs only in the editor's own visible terminal, so the user sees it, and the guard against `child_process` in `src/` stays as it is. Alternative: a hidden process started by the extension (more reliable output, less visible, the guard changed).
2. **What runs without asking?** Recommended: nothing in Manual and Accept edits; in Auto, only commands the user put on the project's allow list. Alternative: a built-in list of harmless commands as well.
3. **Where does the allow list live?** Recommended: on the user's machine, never in the project, so that a cloned project cannot allow its own commands. Alternative: a file of the project, shared by a team.
4. **Network commands** (installing a package, sending, downloading). Recommended: always ask, and say so on the card; `sudo` and git commands that write are refused. Alternative: refuse them all.

## Files this lot may change or create

`src/commands.ts` (new, imported by nothing in the panel), `test/commands.test.ts` (new), `test/bench/command-task.ts` and its test (new), `test/bench/context-bench.ts` (the new task's branch), `docs/COMMANDS-DESIGN.md` (new), `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/ARCHITECTURE.md`, `docs/AUDIT-FEATURES.md` (lines D7, E12 to E16, section 9.3), `docs/SESSION/PLAN-EXTENSION.md`, `docs/SESSION/SESSION-P5b-commands.md`, the identifier tables of `AGENTS.md` and `docs/SESSION/COMMON-RULES.md`.

**Untouchable:** every other file of `src/` and all of `media/`, `package.json`, `package-lock.json`, every existing test, `test/guards.test.ts` (unless the owner's answer to question 1 changes it, as a named exception), the bench's existing tasks and checks, `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, the earlier run records, and everything in the server and desktop projects.

## Done means

- The owner's answers and the accepted design recorded (the next free decision).
- The rules and their attack tests green; the panel unchanged (`git diff --stat develop -- media package.json package-lock.json` empty, and no import of `commands` outside the tests and the bench).
- The measure recorded, with its time windows, or the reason it was not run.
- The full suite, `npm run lint` and `npm run format` clean once at the end.
- `SESSION-P5b-commands.md` aligned and named as the file to launch.

**The calendar's stop rule:** the design goes to the owner within the first two hours; if the owner's answers or the measure are not there on 13 December in the evening, say so: P5b's days are 14 and 15 December, and commands that are not safe and tested stay out of 1.0.0.

**Stop rule:** if the measure shows no gain from commands on every model, stop before writing P5b's prompt and tell the owner; the design is kept.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
