# Lot P7l: hooks, a command of the user's that runs by itself after each edit

> **Asked by the owner on 21 December 2026, for 1.0**, from the design of `docs/MCP-DESIGN.md` section 7 (D-111 point 4: "its own lot after this one"). Written on 21 December 2026 by the chat of P7j. **Launch it after P7i is merged into `develop`** (the two lots share the working folder). Baseline at its start: the version, the tests and the next free decision and lesson as written at the end of `SESSION-P7i-completion.md`'s lot (read the ends of `docs/DECISIONS.md` and `docs/LESSONS.md`; on 21 December 2026 P7k took D-117 and lesson 153; P7i took D-118, lesson 154 and bench task 48, at version 0.48.0, so this lot starts at D-119, lesson 155, bench task 49 and version 0.49.0).

Branch: `feat/p7l-hooks`, from `develop`. Version: the next minor one. Estimate: 5 hours, and 20 minutes of test.

## Step 0, before the hooks: a new profile starts on the machine's best `coder-*` model (the owner's yes, 21 December 2026)

**Decided by the owner on 21 December 2026** (her answer to D-107 point 2): a new profile, and a new tab without a model picked, starts on **the best code model of the machine, never on a `cabinet-*` alias** (D-035), even when the server names a `cabinet-*` alias as its default and marks it in its coding range. Write her yes as the first decision of this lot, before any code. It was left out of the chat of P7j because P7i was changing the same files at the same time.

- **The rule (recommended, from the facts of 21 December 2026):** among the entries of the coding range (`data[].coding_range`) whose id does not start with `cabinet-` (`models.DESKTOP_ALIAS_PREFIX`), take those whose `profile_gb` fits the server's memory (`GET /health` `recommended_reason.memory_gb`, read in `client.getHealth` beside `default_model_alias`), then the largest `profile_gb`, then the lowest `rank`. Without the memory: the entry of rank 1 at the `profile_gb` of the server's default when that default is in the range, else the first `coder-*` entry of the range. Without any such entry: as today (the range's first, then the list's first). A model the user picked is always kept (unchanged).
- **What it gives on 21 December 2026:** the Mac's server (128 GB, default `cabinet-small` at 16 GB rank 2) starts on `coder-large` (32 GB, rank 1, it sees); this PC's server lists only `coder-mini` and starts on it.
- **The existing tests that change, named by the owner's yes:** in `test/models.test.ts`, the assertion `startModel(menu, "cabinet-small")` equal to `"cabinet-small"` in "starts a new profile on the server's default when it is of the range", and the panel tests that expect `STUB_RANGE_DEFAULT` (`cabinet-tested`) as the start model ("lists the range first, hides the unmarked cabinet alias, and starts on the default" and "starts a new tab on the server's default model as well (Lot P6a)"). Change only those assertions and say so in the decision; the stub may give its health a `recommended_reason.memory_gb`.
- The README's sentence on the model a new workspace starts on is corrected the same way.

## Goal and why

The most asked hook of the reference assistants (Claude Code, Cursor, Codex) is the formatter, or the linter, after each change of the agent: the code stays in the project's own shape without the agent asking, and the agent learns at once that its edit breaks the linter. We keep it to the simplest form that changes no rule (D-111): **an entry of the user's command list (P5b) marked "after each edit"**, run in the visible terminal once an edit was applied. No new list, no new process: the command runs where every command runs (D-073: the editor's own terminal; `src/mcp.ts` is not used).

## Read first

`AGENTS.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/PRODUCT-VISION.md`, `docs/MCP-DESIGN.md` section 7, `docs/COMMANDS-DESIGN.md` (the rules P5a measured: what is always refused, always asked), `docs/DECISIONS.md` D-073, D-074 (the card, the list, `assistantCabinetCoder.commandList`), D-054 (the modes), D-058 (checkpoints and Undo), D-075 (the review change by change), D-091 (background commands), D-093 (delete, move, rename), D-111, D-115 and after, `docs/LESSONS.md` (all of it), `docs/ARCHITECTURE.md`, `docs/SESSION/COMMON-RULES.md`. The code: `src/commands.ts` (`ListedCommand`, `parseListed`, `withListed`, `judgeCommand`, `CommandRunner`, `commandResult`), `src/session.ts` (where an edit is applied: `applied_at_once`, the review's Accept; `askCommand`, `commandClick`), `src/modes.ts` (`appliedEdit`, `isAsBefore`, `planUndo`).

## The design, and the points to settle (each with a recommendation; the agent decides them by the recommendation unless the owner says otherwise at the start, and marks them **(chosen)** in the decision)

1. **Where the user marks a hook.** Recommendation: on the command list's own line above the message box (P5b), each listed command gets **Run After Each Edit** (on, off); and **Manage > Hooks** lists the commands so marked with their switch. At most **3** hooks per project. A command is marked only if it is already on the list, so a hook is always a command the user approved by its exact text, and stays per project, on the user's machine (never read from the project).
2. **When it runs.** After an edit **applied** in the step (**Accept** in the review, **Accept edits**, the safe **Auto**), once per answer step however many edits the step applied, after the last one; never for an Undo, a rewind, a refused or failed edit, a plan, nor while a card waits; never in **Plan**. Recommendation: also after `delete_file`, `move_file` and `rename_symbol` (an applied change of files), since a linter's verdict may change.
3. **What it is told.** The rules of any listed command hold (`judgeCommand`: whatever P5a always asks or refuses makes the hook refused, and it says so in Manage); the output bounded and masked like a command's (`commandResult`); a time limit of its own (recommendation: 30 seconds, then stopped, said as such). The model gets one line in the result of the step's last edit, for example "After the edit, the hook `npm run format` ran: exit 0" or "exit 1" with the end of its output (at most 2 000 characters), so that it fixes what the linter found.
4. **The file the hook changed (the hard point).** A formatter rewrites the file the agent just edited: the text the agent and the checkpoint know is then stale. Recommendation: after the hook, read the edited files again; when one changed, (a) tell the model in the same line ("the hook changed src/app.ts: read it again before your next edit to it"), (b) record the hook's change as part of that edit for **Undo** and **Rewind code** (the text after the hook becomes the edit's "after" text, so that `isAsBefore` still holds and Undo takes back the edit and its formatting together). Test both: an Undo after a formatting hook, and a rewind over it.
5. **The card.** No card in Auto or Accept edits (the user marked it); in **Manual**, recommendation: no card either, because the user accepted the edit and marked the hook; the terminal and a small line in the step ("Hook: npm run format, exit 0", with **Show**) say what ran. A hook never runs while the user has not accepted.
6. **Off.** A switch in Manage turns all hooks off for the project; a hook that failed three times in a row in one conversation is paused for that conversation and the panel says so.
7. **The log:** `call=hook`, `ms=`, `exit=` or `end=`, `files=` (how many it changed); never the command, a file name or the output.

## Tasks

1. The pure part (in `src/commands.ts` or a small new module `src/hooks.ts`): the marked entries (a field on `ListedCommand`, kept by `parseListed` and backward compatible with lists saved before), the limit, when a step calls for a hook, the line for the model, the pause after three failures. Tests without VS Code.
2. The session: run the hook after the step's applied edits through the existing `CommandRunner` (never a new process), wait for its end, read the changed files, fold their change into the edit's record (point 4), give the line to the model.
3. The panel: the switch on the list's line, the step's line with **Show**, **Manage > Hooks**. Texts in `src/messages.ts`, webview tests of the page's shape (lesson 151: run them all before the full suite).
4. The bench: a task where the project's formatter changes the agent's edit and its linter refuses a fault; with the hook the answer ends formatted and without the fault; next free bench task at the start.
5. README (what a hook can do: it runs your command with your rights, after every edit, without a question), decision, lessons, the human test played by the agent in a separate profile (lesson 147): a formatter (for example `npx prettier --write .` in a small project, or a script of the test's own) marked, an edit accepted, the file formatted, the model told, then **Undo** that takes back both.

## Files it may change

For step 0: `src/models.ts`, `src/client.ts`, `test/stub-gateway/` (the health's memory), the three named assertions of `test/models.test.ts`. For the hooks: `src/commands.ts`, a new `src/hooks.ts` if the pure part grows, `src/session.ts`, `src/modes.ts`, `src/protocol.ts`, `src/messages.ts`, `src/log.ts`, `src/extension.ts`, `src/panel.ts`, `media/panel.js`, `media/panel.css`, the tests in `test/`, the bench in `test/bench/`, `package.json` and `package-lock.json` (the version), `README.md`, `AGENTS.md` (the identifiers row), `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/human-tests/P7l-hooks.md`, and the next prompt file to align. Existing tests changed only for the version (`test/manifest.test.ts`, the bench's `extensionVersion`), named in the decision.

## Done means

A command of the list marked **Run After Each Edit** runs in the visible terminal after each applied edit and never otherwise; the model gets its exit and the end of its output in one line; a file the hook changed is said to the model and taken back by **Undo** with the edit; nothing runs in Plan, for a refused edit or while a card waits; the log holds codes and counts only; the full suite, the linter and the formatter pass.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
