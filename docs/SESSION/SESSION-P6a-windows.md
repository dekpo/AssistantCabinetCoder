# Lot P6a: the extension on Windows

> **Ready to launch** (written on 15 December 2026 on the Mac, D-077). It runs **on the owner's Windows PC**, in a new chat tab. It stands on its own: the agent's memory of the Mac does not exist on the PC, so what mattered in it is in the section "What the Mac's agent knew". Talk to the owner in French, question dialogs included; every file stays English.

Branch: `feat/p6a-windows`, from `develop`. Version: 0.27.0 to **0.28.0**. Baseline on the Mac: **1 622 tests, all passing**. On Windows the number is unknown.

## Goal and why

The panel, its tools, its commands and its review were built and tested on the Mac only. The first version must work on Windows as well, and most of the customers' workstations run Windows. This lot finds what breaks there, corrects it with a test, and writes down what is proved.

## Read first

`AGENTS.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/PRODUCT-VISION.md`, `docs/SESSION/COMMON-RULES.md`, `docs/DECISIONS.md` (D-073 to D-077 at least), `docs/LESSONS.md` (all of it), `docs/ARCHITECTURE.md`, `docs/HUMAN-TESTS-PROTOCOL.md`, `docs/SPIKE-FINDINGS.md`. Then, read only, the desktop project's `docs/SESSION-BILLING/12-CODER-personal-edition-check.md`.

## The PC, before the first line of code

- Git for Windows (Git Bash), Node 22 or newer (24 recommended, the version of the types), VS Code 1.140 or newer.
- The three repositories side by side in one folder: `AssistantCabinetCoder`, `AssistantCabinetServer`, `AssistantCabinetDesktop`, each on `develop`. The contract guard and the desktop drift test read the neighbours; the second is skipped without them.
- `.gitattributes` keeps LF line ends in this repository. If `npx prettier --check .` reports every file, the clone has CR LF: say so before changing anything.
- `npm ci`, `npm test`, `npm run lint`. **Write down the first result as it is**, before any correction.
- Which server the PC uses (the Mac's over the network, or one installed on the PC) is the owner's choice: ask. Never change a server's setting.

## Known before starting (read in the code, not seen on Windows)

- **Tests that create symbolic links** (`test/images`, `workspace`, `memory-summary`, `checkpoints`) fail with `EPERM` unless Windows' Developer Mode is on. Turning it on is the owner's step.
- File permissions (`0600`, `0700`) are not checked on Windows by the tests: the user's profile protects these folders. To confirm for the security review.
- `extension.posixShell` is true on macOS with zsh or bash only: on Windows **every command must ask**, one of the list included (D-074). PowerShell, `cmd` and Git Bash are untried.
- Paths: backslashes, the drive letter's case, `\\server\share`, paths over 260 characters, names that differ by case only.
- Files with CR LF: an edit of several lines keeps them since P5c (D-075), tested without Windows.
- The desktop's files: `index.sqlite3` in `%LOCALAPPDATA%\com.assistantcabinetai.desktop`, `settings.json` in `%APPDATA%\com.assistantcabinetai.desktop`. Written and tested by pure functions, never opened on Windows.
- Keys: **Alt+Y** focuses the input, **Alt+K** inserts a reference, **Ctrl+Esc** belongs to Windows (the Start menu).

## Tasks

1. **The suite on Windows**: the first result, then each failure sorted: a fault of the extension (corrected, with a test), or a test that assumes the Mac. An existing test is never edited to make it pass: name it to the owner first.
2. **The package** built on Windows, its file list compared with the Mac's (49 files in 0.27.0), installed in a separate profile.
3. **The panel walked by the agent** in a window of its own, against the stub: chat, tools, an edit accepted, rejected and undone, the review change by change with **Ctrl+S**, `@` references, pictures pasted, tabs, a reload, the licence refusal.
4. **The commands**: a test that fails, corrected and run again; a long command stopped; in PowerShell and in Git Bash. What VS Code's shell integration gives in each is measured, not assumed (`docs/COMMANDS-DESIGN.md`).
5. **The server and the desktop application**: discovery, the status bar, a document analysed by the desktop read through the bridge, the language of the answers.
6. **The desktop's check with the Personal edition** (half a day, owed to that project): its questions answered in our run record and given to the owner for the desktop project.
7. **The human test** on Windows (`docs/human-tests/P6a-windows.md`), about 30 minutes, one part per message.
8. **Documents**: the README's lines that say Windows is untested, decisions, lessons, `SESSION-P6b-dictation.md` and `SESSION-P4b-release.md` aligned.

A lot above about six hours is split: after tasks 1 to 4, propose to the owner to merge and to continue in a second lot if time is short.

## Open questions (ask at the start, recommended option first)

1. **The server for this test**: the Mac's over the network (recommended, the code models are there), or one on the PC.
2. **The shell to support first** for the commands: PowerShell, which VS Code opens by default on Windows (recommended), then Git Bash; or Git Bash first.

## What the Mac's agent knew

The owner's ways of working, beyond `AGENTS.md`:

- **Git commands are always given and never run by the agent**, and nothing names an AI in a commit, a branch or a merge, whatever the agent's own tool suggests.
- **Human tests are played in the chat**, one part per message, waiting for the owner. Each text to paste is in the message. Say where to look first, then what stands there. No Terminal command for a gesture of two clicks.
- **The owner's test time goes to what works, not to cosmetics.** Small visual remarks go in the run record.
- A part that proved less than planned is said, explained from the logs, and played again (P4l, 15 December 2026).
- **The composer and the editor's features follow Claude Code's extension.** Each difference is named with its reason.
- **The agent works on without the user**, and small windows (32k tokens) are the design case.
- Benches and reports name the models as the server's catalogue does (`coder-medium`, `coder-large`), not as their library does.
- **The server is shared with the desktop application**: nothing that disturbs it without the owner's agreement.
- A question to another project that is unanswered is named to the owner in the first message of a lot.

On the Mac only, and not needed here: the raw results of the benches (`~/p4m-bench-results`, `~/p5a-bench-results`, `~/p5c-bench-results`). Their conclusions are in the documents.

**Waiting for another project:** the desktop's answer to `docs/handoffs/DESKTOP.md` section 12, needed by P6b; and the server's real licence refusal (`docs/handoffs/SERVER.md` section 26), needed by P4b.

## Files this lot may change or create

Any module of `src/` and `media/` where a fault on Windows is shown, new tests, `package.json`, `test/manifest.test.ts` (version), `README.md`, `AGENTS.md` and `docs/SESSION/COMMON-RULES.md` (identifier tables only), `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/COMMANDS-DESIGN.md`, `docs/handoffs/`, `docs/SESSION/PLAN-EXTENSION.md`, the prompts of P6b, P6c and P4b, `docs/human-tests/P6a-windows.md`. **Untouchable:** `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SPIKE-FINDINGS.md`, the earlier run records, `test/guards.test.ts`, `test/support/pki.ts`, and everything in the neighbouring repositories.

## Done means

The suite, lint and the formatter clean on Windows; the human test passed and its run record written; every fault found corrected or written down with the owner's decision; nothing broken on the Mac (said plainly if it was not run there again); the handoff written; the git commands given.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
