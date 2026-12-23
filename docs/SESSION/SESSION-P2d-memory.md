# Lot P2d: memory and plan

> **Status: written on 30 November 2026 at the end of Lot P2c** (decisions D-040 (3) and D-043). This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French; every file stays English. Open with the task list, ask the open questions at once (with the search for pinned values of lessons 30 and 33 done first), measure before building (lesson 17).
>
> **Read first:** `docs/PRODUCT-VISION.md`, `docs/STUDY-LARGE-CODEBASES.md` (sections 2, 3 and 6, ranks 9 and 10), `docs/VIBE-CODING-PRACTICES.md`, `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`, `docs/DECISIONS.md` (D-030, D-039 to D-043 at least), `docs/LESSONS.md` (all, lessons 35 to 37 above all: every change to a tracked file goes through the editing tool, and every command asked of the owner is written in full in that very message), `docs/ARCHITECTURE.md` (sections "The window budget of the agent loop" and "Finding one's way in a large project"), the run record of `docs/human-tests/P2c-navigation.md`.

Branch: `feat/p2d-memory`, from `develop` once `feat/p2m-model-trials` is merged into it (Lot P2m, the trials of the server's code models, D-044, comes first; check `git log --oneline -3 develop`; if the merge is missing, stop and tell the owner). **The model of this lot's measures is `gpt-oss:20b`** (D-045 (3), the owner's choice at the end of P2m: the 16 GB machine, the most common, and numbers comparable with P2b and P2c), with **`qwen3.6:27b-coding`** as a check on the key tasks (the best of the range for its size, about twice as slow). Base of every `git diff --stat`: `develop`. Version **0.9.0** (from 0.8.0). Baseline: **549 tests** (522 after P2c; 27 added by P2m for the bench's check, `test/answer-check.test.ts`). Estimate: 6 hours of agent work, then the owner's test (about 20 minutes).

## Goal

A long piece of work on a large project keeps its thread with a small local model: the project's own instructions are known from the first message, the agent keeps a short plan of what it is doing and has done, and a conversation that outgrows the window is summarised instead of losing its start (`docs/STUDY-LARGE-CODEBASES.md` section 2: Claude Code's memory file, todo list and compaction; section 6, rank 9). Code first (D-039): documents stay with the desktop application (P2e).

## What P2c leaves to this lot (facts, from its bench and run record)

- Seven tools (eight with `view_image`); every request is about 380 prompt tokens larger than in 0.7.0. `gpt-oss:20b` reaches for `search_text` first and rarely chooses `outline` or `find_symbol` by itself (D-043 (8)). **Every new tool or prompt sentence of this lot is measured against that cost**, and a feature that needs no new tool is preferred.
- Masking old results (P2b) keeps each request within the window, but a long conversation still loses its early results; there is no summary yet.
- The engine's own failures (`provider_error`, `empty_answer`) occur in about one task in ten on `gpt-oss:20b`, at any step (`docs/handoffs/SERVER.md` sections 7, 8 and 10; none on `qwen3.6:27b-coding` in P2m's 22 tasks); answers sometimes come in another language than the question (one in 22 on `gpt-oss:20b` in P2m).
- **P2m's bench is the tool of this lot's measures** (D-045 (4)): `--runs`, `--warmup`, `--server-copy` and `--desktop-copy`, `--answers-file`, the automatic check `test/bench/answer-check.ts` (right, partial, wrong; calls as text; names not in the list; language) and `test/bench/rescore.ts`. Its throw-away copies are rebuilt at the commits of `docs/handoffs/SERVER.md` section 10 (the server's `f6cf1ed`, the desktop's `b77d0aa`) so that the numbers compare. Lesson 39: a check is calibrated on real answers before its numbers are reported.

## Tasks (to confirm with the owner)

1. **Measure first** with `test/bench/context-bench.ts`: add tasks that span several messages of one conversation (a follow-up that needs an early result, a task over 25 steps) and one that needs a project rule written in the memory file; run them on the code of `develop` against the Mac's `gpt-oss:20b` (the owner's go first: it loads a model on the shared server) and again at the end. The bench sends one message per task today: it needs a way to send a follow-up.
2. **The project memory file:** read at the start of each request from the project's root (a bounded share of the window, as P2b bounds results), sent after the system prompt so that the prefix cache holds; shown to the user (a line in the panel says which file was read); never written by the agent except through `propose_edit` and the user's Accept.
3. **A plan the agent keeps:** a short task list in the conversation (a tool, or a convention in the answer's text, decided with the bench), shown in the panel, saved with the conversation (a field read back strictly by `history`, a format change named as an exception if needed).
4. **A summary when the window fills:** when masking alone cannot keep a request under P2b's limit, or a conversation passes a number of rounds, one extra request asks the model for a summary that replaces the oldest rounds in the requests (the saved conversation keeps everything, as P2b's masking does); shown in the panel; its cost logged (`call=chat` with a field of its own).
5. **"Continue" after the step limit** (D-040 (4) moved it here from P4a): when 25 steps stop a message, a button or a follow-up carries on from the plan.
6. Tests (the neutrality guard reads every new model-facing text; the privacy guards: no memory or summary text in a log), version 0.9.0, README, `docs/ARCHITECTURE.md`, decisions, lessons, `docs/human-tests/P2d-memory.md`, `docs/handoffs/SERVER.md` (the measures), then align `SESSION-P2e-desktop-bridge.md` with the desktop project's answer to `docs/handoffs/DESKTOP.md` (COMMON-RULES section 9).

## Open questions (ask at the start, recommended option first)

1. **Which file is the project memory?** Recommended: the first that exists of `AGENTS.md`, then `CLAUDE.md`, at the root of the first workspace folder (the conventions developers already keep; the owner's own projects have `AGENTS.md`), bounded to a share of the window with a note when it is cut. Alternatives: a file of the extension's own name, or a setting.
2. **A tool for the plan, or none?** Recommended: decide with the bench (P2c's finding: small models use few tools; a tool costs tokens at every step).
3. **Who writes the summary?** Recommended: the chosen model itself, in one extra request on the same server slot (the server serves a small team, `docs/PRODUCT-VISION.md` section 3), never a second model.

## Files this lot may change or create

The panel's modules in `src/` (except the untouchables), `media/panel.js`, `media/panel.css`, `package.json`, the stub (additions only), new tests and `test/bench/`, `README.md`, `AGENTS.md` and `docs/SESSION/COMMON-RULES.md` (their identifier tables only), `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/handoffs/SERVER.md`, `docs/SESSION/PLAN-EXTENSION.md`, the next prompts. **Untouchable:** `src/transport.ts`, `src/sse.ts`, `src/discovery.ts`, `src/platform.ts`, `src/keys.ts`, `src/chat.ts`, `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SPIKE-FINDINGS.md`, the earlier run records, `test/guards.test.ts`, `test/support/pki.ts`.

## Server

Nothing new is needed from the server: no setting, no restart. The bench and the human test load `gpt-oss:20b` (12.9 GB) and `qwen3.6:27b-coding` (27 GB) on the shared Mac server: warn the owner first (COMMON-RULES section 7). The owner's request about more than two models loaded at once (`docs/handoffs/SERVER.md` section 9) was answered the same day: the Mac keeps three (`OLLAMA_MAX_LOADED_MODELS=3`, the embedding model counted, server D-122 (7), extension D-047 (3)), so one code model no longer pushes out the desktop's model; switching between `gpt-oss:20b` and `qwen3.6:27b-coding` still may. The three editor only models dropped by D-045 (2) may be gone from the Mac by then: read `GET /ide/v1/models` first.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
