# Lot P2b: the agent within its window

> **Status: replanned on 29 November 2026 in the chat of the former P2b** (decisions D-039 and D-040). It replaces `SESSION-P2b-documents.md`, kept as a record. Talk to the owner in French; every file stays English.
>
> **Read first:** `docs/PRODUCT-VISION.md`, `docs/STUDY-LARGE-CODEBASES.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`, `docs/DECISIONS.md` (D-030, D-034, D-037, D-039, D-040), `docs/LESSONS.md`, `docs/ARCHITECTURE.md`.

Branch: `feat/p2b-context`, from `develop` (merge `3821dc6` and the verdict D-038 in it). Base of every `git diff --stat`: `develop`. Version **0.7.0**. Baseline: 453 tests, 453 passing, lint and format clean.

## Goal

Local models have small windows (often 32 768 tokens) and get worse as their input grows (context rot). The agent must keep each request small and useful on a large project: bounded results, old results masked, the window's fill known, no loop of identical calls, enough steps for real work.

## Tasks

1. **Measure first** (agent only, never shipped): a bench script `test/bench/context-bench.ts` that drives `ChatSession` without the editor against the Mac's server, on a throw-away copy of `../AssistantCabinetServer/src` and `docs`, with a few code questions; it prints per task the steps, each step's `prompt_tokens`, the largest, the duration and the outcome. Run on the code of `develop` before any change (the owner's go first: it loads a model on the shared server), and again at the end.
2. **Bounded results**: each tool result at most a share of the chosen model's window (a quarter of the window in characters at the server's guard ratio of 2, never more than `read_file`'s 40 000 characters); `read_file` cuts at a line and says how to read on.
3. **Old results masked** at request time only (the saved conversation and the panel keep everything): when the request reaches about 60 % of the window (the guard's character estimate, or the last step's `usage.prompt_tokens`), the results of older rounds become a one-line placeholder; the rounds kept move in batches so the engine's prefix cache survives. The chat log line gains `masked=`.
4. **The window's fill** (the last `prompt_tokens` against the model's window) shown in the composer as a percentage.
5. **A repeated identical call** (same tool, same arguments) is not run a third time in one message, unless an edit was accepted in between; the model reads why (`repeated_call`).
6. **25 steps** per message (`agent.MAX_STEPS`).
7. **Office files** (PDF, Word, Excel, PowerPoint, OpenDocument, RTF) named to `read_file`: a clear result that the desktop application reads them (`office_document`); search skips them.
8. Tests, version 0.7.0, README, `docs/ARCHITECTURE.md`, decisions, lessons, `docs/human-tests/P2b-context.md`, `docs/handoffs/SERVER.md` (the measures), then write `SESSION-P2c-navigation.md`.

## Named exceptions (approved by the owner)

`test/manifest.test.ts` (version 0.7.0) and `test/agent.test.ts` (`MAX_STEPS` 25), both approved on 29 November 2026. `test/agent-guards.test.ts` (log tool names) was approved for the former plan and is not needed.

## Files this lot may change or create

The panel's modules in `src/` (except the untouchables), `media/panel.js`, `media/panel.css`, `package.json`, the stub (additions only), new tests and `test/bench/`, `README.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/handoffs/SERVER.md`, `docs/SESSION/PLAN-EXTENSION.md`, the next prompts. **Untouchable:** `src/transport.ts`, `src/sse.ts`, `src/discovery.ts`, `src/platform.ts`, `src/keys.ts`, `src/chat.ts`, `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SPIKE-FINDINGS.md`, the earlier run records, `test/guards.test.ts`, `test/support/pki.ts`.

## Human test (about 20 minutes, the Mac, a throw-away profile)

On the Mac's server, no setting changed: a long task on a copy of a large project with `gpt-oss:20b` (window 32768): more than 12 steps, old results masked (log `masked=`), the fill shown and never refused for overflow; a PDF named to the agent gets the desktop application's answer.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
