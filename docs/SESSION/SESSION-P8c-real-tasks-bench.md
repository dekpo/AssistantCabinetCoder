# Lot P8c: a bench of real tasks, before our own skills are written

> **Ready to launch once P8b is merged into `develop`.** It needs the Mac's server for about half a day. Written on 17 December 2026 (D-090). Nothing of `src/` changes.

Branch: `feat/p8c-real-tasks`, from `develop`. Version: unchanged. Estimate: 6 hours of work, and the server's time.

## Goal and why

P8d writes skills. Without a figure before and after, a skill is only a belief (the owner's brief: "check that the knowledge added really improves the results"). The same figures say which model is good for which work.

## Facts

- **From P8b (0.35.0, D-094):** the model may choose a skill by itself (tool `use_skill`, module `src/skills.ts`, offered only when one skill at least is found: the project's `.agents/skills` or `.claude/skills`, the user's `~/.agents/skills`, the extension's `skills`). In the bench no user folder is read except for task 37 (`--skills on|off`), so a baseline "without any skill" means a project with no skills folder. Measured on `coder-medium`: the right skill 24 times of 30, never one where none fits, the first request 200 tokens larger. The suite counted 2 018 tests at the end of P8b, all passing once the contract guard ignored line ends (the owner's yes, D-094 point 10, lesson 129); a red guard at the baseline is now a real change of the contract on the server's side. Next free: decision D-095, lesson 131, bench task 38; the version stays 0.35.0.
- `test/bench/context-bench.ts` and its task files hold 37 tasks; the next free number is **38**. It runs the real agent loop without VS Code. Extend it; do not start a second bench.
- Its tasks prove one feature each. None is a whole piece of work, from a request to a program that runs.
- The bench is not the panel (lesson 106): the winners are tried again in the panel.
- It needs commands: `command-task.ts` already plays `run_command` in a folder of its own.

## Tasks

1. **Eight tasks**, from the twelve of the brief, each an invented project small enough for a window of 32 768, scored by **running something**, never by reading:
   1. a web page from a short request (HTML, CSS, JavaScript): it opens without an error, holds what was asked, its controls have labels;
   2. a REST API on an existing small base: hidden tests call it;
   3. a bug in a project of fifteen files: hidden tests;
   4. tests added to code that has none: they pass on the good code and fail on three copies with a fault;
   5. a function moved and split over several modules: behaviour the same, no old name left;
   6. a security fault (an SQL text built by hand, a path not checked): the attack fails after, the normal use works;
   7. a library's call that changed between two versions, the version written in `package.json`: the right call is used;
   8. questions on an unknown project: five answers known beforehand.
2. **For each run:** passed or not, what was asked of the user, steps, tokens, time, and what the model claimed against what is true (P8a's report).
3. **The languages:** JavaScript or TypeScript for four, Python for three, PHP for one. No package is downloaded: what is needed is on the machine or the task is skipped with its reason.
4. **The baseline:** the models of the range that the server marks as tested, five runs for each task, without any skill. The table goes in the decision and in `docs/samples/` or the bench's own page.
5. The scorers are tested themselves: a right project passes, three wrong ones fail.

## Done means

The table, one page that says how to run it again, and for each task the faults seen most often: **this list chooses the skills of P8d.**

## To decide with the owner at the start

Which day the Mac may be used for half a day, and whether a distant model is measured too (recommended: no, our server only).

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
