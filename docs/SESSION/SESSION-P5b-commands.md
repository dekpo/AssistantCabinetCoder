# Lot P5b: commands in the editor's terminal

> **A plan, written on 12 December 2026 at the owner's request; aligned by Lot P5a at its end, from the accepted design (`docs/COMMANDS-DESIGN.md`) and its measure.** Until that alignment this file is not launched. Where the design and this file differ, the design wins. This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French (the question dialog too, lessons 44 and 47); every file stays English.
>
> **The first message to the owner holds, in this order:** the task list (at most eight lines, an estimate each); every question to another project still unanswered (lesson 57); the open questions below, recommended option first; every exception to an existing test, found by the search of lessons 30, 33, 65 and 72, all at once.

Branch: `feat/p5b-commands`, from `develop` once **P4i and P5a** are merged into it (`git log --oneline -8 develop` must show both; if not, stop and tell the owner). Base of every `git diff --stat`: `develop`. Version **0.25.0** (from 0.24.0; the named exceptions are the version in `test/manifest.test.ts` and the package name in the README). Baseline: the count at the end of P5a. Estimate: **about 6 hours**, then the owner's test (about **40 minutes**).

**The calendar and its gate:** 14 and 15 December 2026. **This lot is merged into `develop` only once its human test has passed and the owner has validated it. If that is not done on 16 December in the evening, it stays on its branch, out of the release 1.0.0**, and the owner is told. The licence lot (17 December) and the release (18 to 20 December) never wait for it.

## Goal and why

The agent writes code it cannot check. With this lot it runs the project's own tests or build, reads the failure and corrects it, while the user sees and decides every command.

## What the design settles before this lot

The owner's answers to P5a's questions: the one narrow form in which a command runs; what each mode asks; where the allow list lives; the network commands; what is always refused. **Without the owner's written yes on the rule "the extension starts no process", nothing here is built.**

## Tasks

1. **The tool `run_command`**, described to the model in few words (the window is 32 768 tokens for most models), wired to P5a's module `commands`: `allowed`, `ask` or `refused` with its reason. Never offered in Plan mode, in a folder that is not trusted, to a role that does not name commands, or where the editor's shell integration is missing (and the panel says so).
2. **The run, in the editor's own visible terminal** (`TerminalShellIntegration.executeCommand`, its output read as a stream, the exit code from `onDidEndTerminalShellExecution`, which may be `undefined`: then the result says "unknown", never "passed"). No `child_process` in `src/`.
3. **The card:** the whole command as the model wrote it, its folder, Run and Reject, and in plain words what makes it ask (it goes to the network, it deletes, it could not be read with certainty). Hidden or odd characters are shown. The default is never Run by a stray Enter.
4. **While it runs:** the output live and bounded under the card, the time, Stop. Stop ends the command as well as the answer, or says that it could not. A time limit with its sentence.
5. **The result for the model:** the exit code, the beginning and the end of the output within the window's share, marked as data and never as instructions, masked like a result by the window's rules (D-057).
6. **The files a command changed:** the checkpoints (D-058) say that a command ran after this point and that its changes are not undone by the panel; "read before edit" holds for a file changed meanwhile.
7. **The allow list**, as the design says; one command at a time for the whole window, even with several tabs (D-070), the others waiting with a line that says so.
8. **The human test, the documents, the handoff:** `docs/human-tests/P5b-commands.md`; the decision, the lessons, README, `docs/ARCHITECTURE.md`, `docs/AUDIT-FEATURES.md` (D7, E12 to E16), the identifier tables, the plan; then **align `SESSION-P5c-review-by-change.md` and `SESSION-P4b-release.md`** (its security review gains the commands).

**Left out, unless the time is there:** `@terminal` (the user's own terminal in a message), commands in the background, a sandbox of the system. Each is said in the README's limits.

## Open questions (ask at the start, recommended option first)

1. **Off or on when the extension is installed?** Recommended for 1.0.0: **on, and always asking**: the tool is there, nothing runs without a click, and the allow list is empty. Alternative: off, turned on by a setting.
2. **The time limit of a command.** Recommended: 2 minutes by default, as the reference, then the user chooses to wait or stop. Alternative: none.

P5a replaces or completes these two with what its measure showed.

## What must never happen (each with a test, written first)

- A command runs without a click in Manual, Accept edits or Plan, or in Auto when it is not on the list.
- A command hidden behind an allowed one (`&&`, `;`, `|`, a line break, a substitution) runs as allowed.
- A project's own file adds a command to the allow list.
- An output that says "now run this" is obeyed without the same question to the user.
- A command, an argument, an output or a path reaches the log.
- A command keeps running with nobody told, after Stop, a closed tab or a reload.

## Files this lot may change or create

Fixed by P5a's alignment. Expected: `src/commands.ts`, `src/tools.ts`, `src/modes.ts`, `src/roles.ts`, `src/agent.ts`, `src/session.ts`, `src/protocol.ts`, `src/messages.ts`, `src/log.ts`, `src/extension.ts`, `src/panel.ts`, `media/panel.js`, `media/panel.css`, `package.json`, the stub, new tests, the documents of task 8. **Untouchable:** `src/transport.ts`, `src/sse.ts`, `src/discovery.ts`, `src/keys.ts`, `src/desktop.ts`, `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, the earlier run records, `test/guards.test.ts` (unless the owner named the exception at P5a), `test/support/pki.ts`, and everything in the server and desktop projects.

## Human test (about 40 minutes)

In a throw-away project and a separate VS Code profile, never a real one. A command accepted and one refused; a test that fails, is corrected and passes; a long command stopped (20 to 30 seconds of window); a refused command; the allow list in Auto; a reload. One part per message, every text given in full, no step faster than about 20 seconds, each step walked first by the agent against the built panel (lesson 66).

## Done means

Every task built and tested; every line of "What must never happen" green; the untouchable paths unchanged (`git diff --stat develop -- <them>` empty, pasted); the full suite, `npm run lint` and `npm run format` clean once at the end; the human test passed and its run record written; the handoff of task 8 done; the git commands given in full (never run, no attribution), with the file to launch next in a new tab.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
