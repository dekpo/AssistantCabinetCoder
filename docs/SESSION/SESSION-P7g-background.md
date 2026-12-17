# Lot P7g: commands in the background, and the user's terminal in a message

> **Ready to launch: the next file** (D-090). P7 is merged into `develop` (`e81e017`, 0.31.0; 1 819 tests, 1 810 passed, 8 skipped, 1 failed, the contract guard of D-080). It waits for no other project. Written on 17 December 2026 (D-083). After it: `SESSION-P8a-verification-report.md`, which reads how a command in the background ended.

Branch: `feat/p7g-background`, from `develop`. Version: the next minor one. Estimate: 6 hours, and 15 minutes of test.

## Goal and why

A developer says "start the server and look at the page's error". Today a command that does not end holds the answer: after two minutes, Wait or Stop. And the user cannot show the agent what their own terminal says (`@terminal`).

## Facts

- `docs/COMMANDS-DESIGN.md` is the design; its rules stay: a click for each command, the editor's visible terminal, no process started by the extension, one command at a time for the window (`CommandTurns`).
- The reference (`docs/AUDIT-FEATURES.md` 9.9): a button **Run in background** on the running command; an indicator while it runs; at its end a line written by the extension, with the exit code; then the model answers.
- One terminal runs one command: a background command needs **a terminal of its own**, named for what it is, and the next command opens another.
- VS Code gives the output of a command through shell integration only (`onDidStartTerminalShellExecution`, `execution.read()`): this holds for the user's own terminals too, for commands started after the extension. What was typed before cannot be read. Check in the pinned `@types/vscode`.

## Tasks

1. **Run in background** on the card, once the command has run for five seconds, and after two minutes as a third choice. The model is told that it goes on, and under which number.
2. The terminal leaves the turn of the window; at most three at a time. A line above the message box names them, each with **Show** and **Stop**.
3. **The output** is kept bounded (`OutputKeeper`). A tool `command_output` (a number) gives what is new, marked as material.
4. **The end** is written in the thread by the panel with the exit code. If the conversation is idle, nothing is sent to the model by itself; the next message carries it.
5. A reload, a closed tab, a deleted conversation: what becomes of the terminal is said, never guessed (an unknown end is not a success).
6. **`@terminal`** in the `@` menu: the last command of a terminal the user chooses, its output (the end of it, bounded), its exit code. Keys and passwords may be in it: the mark under the box shows how many lines go, and it is never offered by itself.
7. Safety: a listed command in Auto may go to the background, and it still counts in the limit of three. Security review of the new way out (`@terminal`), README, decision, lessons, human test on Windows and macOS.

## To decide with the owner at the start

1. May the model ask for the background itself (`background: true`), shown on the card (recommended), or only the user's button?
2. Background commands when VS Code closes: stopped with their terminal (recommended, it is what VS Code does).

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
