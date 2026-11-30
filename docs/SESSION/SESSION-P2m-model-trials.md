# Lot P2m: the panel's trials of the server's code models

> **Status: written on 30 November 2026 at the end of Lot P2c**, at the request of the server project (its lot 46, task 3b) and with the owner's choices already made (decision **D-044**). This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French; every file stays English. Open with the task list and the few open questions left (below), measure, report.
>
> **Read first:** `docs/PRODUCT-VISION.md`, `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`, `docs/DECISIONS.md` (D-031, D-035, D-040, D-043, **D-044**), `docs/LESSONS.md` (all, lessons 36 to 38 above all: every command asked of the owner is written in full in that very message; every change to a tracked file goes through the editing tool; a service's real answers are checked before an explanation is given), `docs/handoffs/SERVER.md` sections 7 to 9 (what the bench saw with `gpt-oss:20b`), the run record of `docs/human-tests/P2c-navigation.md`, and `test/bench/context-bench.ts`.
>
> **Read in the server project, read only, never changed** (`/Users/ydekpo/Documents/CURSOR/AssistantCabinetServer`, from the branch that holds them: `git -C /Users/ydekpo/Documents/CURSOR/AssistantCabinetServer show feat/core-code-models-two-families:<path>`, or `develop:<path>` once merged there): `docs/handoffs/CODER-PROMPT-code-model-trials.md` (the server's request: what it wants to know per model, and how to run without harming the desktop application), `docs/CODE-MODELS.md` (its triage of 49 models, sections 1 to 4), `docs/DECISIONS.md` **D-120** and **D-121**, `docs/MODEL-LICENCE-EVIDENCE.md` section "Code models".

Branch: `feat/p2m-model-trials`, created by the owner from `develop` at `e1f1754` (P2c merged) with this prompt's commit on it (check `git log --oneline -3`; if the branch or the commit is missing, stop and tell the owner). Base of every `git diff --stat`: `develop`. **Version unchanged, 0.8.0:** this lot measures the panel as it ships and changes nothing the extension runs. Baseline: **522 tests**. Estimate: 4 hours of agent work, about 4 hours of machine time in two or three sittings the owner chooses, then the owner's test (about 20 minutes).

## Goal

Find, with the real panel on real projects, which of the server's code models work well enough to enter the tested range (server D-120 (4) to (6)), one to three per machine profile, and which to drop. The server's triage used a stand-in of the P0b loop (four tools, three easy tasks): it proves that a model calls tools natively, not how well it works with 0.8.0's seven tools, the window budget and large projects. The answer also settles two questions of this project: which model P2d measures with, and whether P2c's new tools (`find_files`, `outline`, `find_symbol`) are used by models other than `gpt-oss:20b` (D-043 (8)).

## The owner's choices (30 November 2026, D-044)

1. **The form:** the agent's bench for every model, with an automatic check of the answers, **then a short human test** in VS Code (about 20 minutes) with the best two or three models.
2. **The place:** this lot, before P2d. P2d then measures with the model this lot recommends.
3. **`devstral-2`:** one run of the eleven tasks, as a comparison (it is slow and the triage gave it 6 of 9); every other model two runs.

## The models (on the Mac AI server, 30 November 2026; check with `GET /ide/v1/models` first)

| Alias | Machine profile | Window | Loaded GB at 32K | Server triage (of 9) | Note |
| --- | --- | ---: | ---: | ---: | --- |
| `granite4:3b-h` | A, 8 GB | 32 768 | 2.5 | 7 | editor only |
| `qwen3.5:4b` | A, 8 GB | 32 768 | 6.9 | 9 | |
| `ornith:9b` | A, 8 GB | 32 768 | 5.7 | 9 | editor only |
| `qwen3.5:9b` | B, 16 GB | 32 768 | 10.4 | 9 | |
| `gemma4:e4b` | B, 16 GB | 32 768 | 11.5 | 9 | sees images |
| `gpt-oss:20b` | B, 16 GB | 32 768 | 12.9 | 9 | the panel's model from P0b to P2c |
| `devstral-small-2:24b` | C, 24 GB | 32 768 | 15.2 (weights) | 9 | editor only; sees images |
| `qwen3.6:27b-coding` | C, 32 GB | 32 768 | 27.0 | 9 | editor only |
| `qwen3-coder-next` | C, 64 GB | 32 768 | 52.7 | 9 | editor only |
| `gpt-oss:120b` | D, Mac 128 GB | 131 072 | 64.5 | 9 | |
| `devstral-2` | D, Mac 128 GB | 65 536 | 86.1 | 6 | one run only (D-044 (3)) |

Never in the trials: a `cabinet-*` alias (server D-120 (1)) and the `qwen2.5-coder` family (server D-121).

## Tasks

1. **Check the facts of the day:** `GET /health` (version), `GET /ide/v1/models` (the eleven aliases and their windows), with the commands run by the agent (no `sudo`, no key needed on the Mac's loopback; if a key is needed, ask the owner). A model missing from the list is reported, never pulled from here.
2. **Two throw-away projects, fixed for the whole lot**, in the scratchpad, never the owner's real files:
   - a copy of the server project's `src`, `docs` and `tests` **at one commit** (`git -C /Users/ydekpo/Documents/CURSOR/AssistantCabinetServer archive <commit> src docs tests | tar -x -C <folder>`), its commit recorded, for tasks 1 to 5;
   - a copy of the desktop application's project, as in `docs/human-tests/P2c-navigation.md` Part 0 (`rsync` without `.git`, its private notes, secrets and files over 2 MB, with its `node_modules`), for tasks 6 to 11.
3. **An automatic check of the answers** (`test/bench/`, a pure module with its own tests under `test/`): per task, what a right answer holds (files, lines, names), **computed from the two copies before the runs** (with `grep` and the outline rules, written in the run record with the commit) rather than copied from older notes; a score right, partial or wrong. The same module also finds:
   - a **call written as text**: a final answer that holds a JSON object with a tool's name or its arguments;
   - a **name not in the list** (the bench's `invented`);
   - the **answer's language** against the question's (English): a simple word-frequency heuristic for French, German, Italian and Spanish, tested on short samples.
   The agent still reads a sample of the answers itself to check the check.
4. **The bench extended, not the panel:** a `--runs` option, a warm-up request before a model's first task whose time is counted apart (loading the large ones takes about a minute), one JSON line per task with the check's result, the start and end time (Paris), and a short summary per model (right per task, median steps and seconds, tool calls valid and invalid, calls as text, `provider_error` and `empty_answer` with their step, the largest `prompt_tokens`, whether the window budget held, which tools were chosen). **The panel's system prompt and tools stay as they ship** (server prompt; extension D-035 (2)).
5. **The runs, one model at a time**, from the smallest to the largest, in two or three sittings: before each sitting, the owner says that the desktop application is not in use (the engine keeps two models; a code model pushes the desktop's model out, COMMON-RULES section 7). Two runs of the eleven tasks per model, one for `devstral-2`. Record each model's time window (date, start, end, Paris time, alias) for the server's register.
6. **The human test** `docs/human-tests/P2m-model-trials.md`, about 20 minutes, written after the bench and played step by step in the chat: the best two or three models (one per profile among B, C and D, as the numbers say), the package 0.8.0 in a separate test profile (as in P2c's test), two tasks each in VS Code (one `find_symbol` on TypeScript, with the editor's TypeScript tab open; one "every caller" task), the agent reading the log.
7. **Report:** `docs/handoffs/SERVER.md` new section 10, "The panel's trials of the code models (server lot 46, task 3b)": the table per model, the time windows, the recommendation (one to three models per profile for the tested range, any model to drop), and what the trials say about the server's open questions (engine failures, language). The owner's verdict on the range as an extension decision (D-045). `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/SESSION/PLAN-EXTENSION.md`, then align `SESSION-P2d-memory.md` (the model its measures use) and note in `SESSION-P4a-reliability-and-models.md`, if it exists, or in the plan's P4a row, what is left for P4a (the panel listing the server's range from the field of `GET /ide/v1/models`, once the server's lot 46 builds it).

## Open questions (ask at the start, recommended option first)

1. **The sittings:** recommended, three sittings of about 80 minutes (profiles A and B; C; D), each started on the owner's go when the desktop application is idle. Alternative: one long sitting.
2. **A partial answer** (for example 7 of 9 files): recommended, counted apart (right, partial, wrong) and shown in the table, the ranking by right answers first.

## Files this lot may change or create

`test/bench/` (the bench and the new check module), new tests under `test/` for the check module, the stub (additions only, if a test needs it), `docs/handoffs/SERVER.md`, `docs/human-tests/P2m-model-trials.md` (new), `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/SESSION/PLAN-EXTENSION.md`, `docs/SESSION/COMMON-RULES.md` (its versions line only), the next prompts. **Untouchable:** everything in `src/`, `media/`, `package.json` and `package-lock.json` (the panel is measured as it ships; a need found there is written down for a later lot), `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SPIKE-FINDINGS.md`, the earlier run records, `test/guards.test.ts`, `test/support/pki.ts`, and everything in the server project and in `../AssistantCabinetDesktop`.

## Server

Nothing is changed in the server project from here: no setting, no restart, no model pulled or removed. A need on the server's side is written in `docs/handoffs/SERVER.md` and the owner carries it. After the trials, the five **editor only** models are kept or removed by the owner's choice, with commands the server's tab gives the owner. The runs load models on the shared Mac server: warn the owner before each sitting.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
