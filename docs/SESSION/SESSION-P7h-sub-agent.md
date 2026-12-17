# Lot P7h: a sub-agent that reads, and a task list: measured, then kept or dropped

> **Ready to launch once P7 is merged into `develop`**, when a server with a fast model is at hand (`coder-medium` or `coder-large`): on a PC without a graphics card the measure would take days. Written on 17 December 2026 (D-083).

Branch: `feat/p7h-sub-agent`, from `develop`. Version: unchanged if the measure says no. Estimate: 3 hours for the prototype and the measure; 5 more if it is kept.

## Goal and why

Every large assistant hands a search to a second agent with a window of its own: it reads thirty files, and gives back ten lines. Our windows are small, so the gain may be larger for us than for them. It may also be nothing: our tools already read by parts, and the window is already cleaned (D-057).

## The rule, written before the measure

- **The sub-agent is kept if**, on the questions below, it gives at least three right answers more out of twenty than without it, or the same number with at least a third fewer tokens in the main conversation, **and** the time does not grow by more than half.
- **The task list is kept if** the long task (bench tasks 9 and 16) ends right at least two times more out of ten. It was measured once and not kept (D-046 (4)).

## Tasks

1. **The prototype on the bench only** (`test/bench/`), nothing in `src/` yet: a tool `explore` (`question`) runs a second loop with the reading tools only (`read_file`, `list_files`, `find_files`, `search_text`, `find_symbol`, `outline`), its own window, at most 25 steps, and gives back a text of at most 4 000 characters with files and lines. Never inside itself.
2. **The questions:** ten on a real large project (an outside repository copied by `open_repository` is a good ground, for example the one of D-085), whose answers need five files or more and were checked by hand.
3. The measure, five runs each, every answer read by hand. The table goes in the decision.
4. If it is kept: one at a time, its steps folded under one line of the thread, Stop ends both, its reading counts in the server's line (D-070), its own time in the answer's timings.
5. If not: the decision says the figures, and the prototype leaves the bench.

## To decide with the owner at the start

Nothing: the rule above decides. The owner only says whether the server may be used for half a day.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
