# Lot P8g: the user's rules, the rules of a folder, and what the agent may remember

> **Ready to launch once P8f is merged into `develop`.** It waits for no other project. Written on 17 December 2026 (D-090).

Branch: `feat/p8g-rules-and-memory`, from `develop`. Version: the next minor one. Estimate: 7 hours, and 15 minutes of test.

## Goal and why

A developer says once "four spaces, no semicolon, tests with Vitest", and expects it to hold tomorrow and in every project. Today one file at the root is read (`AGENTS.md`, else `CLAUDE.md`), and those of the folders that a reference names. And the agent learns nothing from a day's work (lines U3 and U4 of `docs/AUDIT-FEATURES.md` section 10.5).

## Facts

- `memory.readProjectMemory`, `memoryPrompt`: an eighth of the window for the project's file. `mentions.instructionRecords` already reads the files of the folders above a referenced file.
- The vision asks for small requests: every rule is paid in every request.
- D-027 and `store.ts`, the only writer: what is kept lies on the user's machine.
- The owner's brief: "never turn an answer or an experience that was not checked into a reference".

## Tasks

1. **The user's rules:** one file on the machine, for every project. Find out on the day whether a shared place exists (`~/.agents/AGENTS.md`, `~/.claude/CLAUDE.md`, to check in the documentation of the others); a command in **Manage** opens it and creates it if needed. The project's file comes after it and wins.
2. **The rules of a folder:** when a tool reads or edits a file in a folder that has its own `AGENTS.md`, its text goes once with that result, bounded, not twice in a conversation, again after a summary.
3. **All of it inside the eighth** of the window: the user's a quarter of it at most. What is cut is said in the panel.
4. **`propose_memory`** (`text`, at most 300 characters, and its kind: a convention of the project, a preference of the user, a way that worked): a card with the sentence, which the user can correct, then **Save in the project**, **Save for me**, **No**. Nothing is ever kept without this click, in every mode.
5. **Where it goes:** the project's in a section of its own of `AGENTS.md`, as an ordinary edit with its Undo; the user's in the file of task 1. No hidden memory: both are files that the user reads, changes and deletes. A date on each line.
6. **Safety:** a memory asked by the text of a page, a copy or a file would be a door for a hostile order. The card says where the idea comes from when the answer read something outside the project, and `propose_memory` is not offered in a conversation in an untrusted folder.
7. A secret is never kept: the same look as `sends_secret`.
8. README, decision, lessons, human test.

## The measure

`coder-medium`: five conversations where the user corrects the agent once ("we use pnpm here"): is it proposed? Ten without anything to keep: is it silent? Kept as a tool if it proposes at least 3 of 5 and at most 1 of 10. Otherwise only the user's gesture stays: **Remember this** in the menu of a message.

## To decide with the owner at the start

Where a project's memory goes: in `AGENTS.md` (recommended: shared with the team and seen in git), or in a file of its own that git ignores.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
