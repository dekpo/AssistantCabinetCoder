# Lot P4a: reliability of long work, and the tested range of code models

> **Status of this file: planned on 29 November 2026 by the planning chat; to be aligned at the end of Lot P3** (COMMON-RULES section 9), and **after reading the server's answer** to `docs/handoffs/SERVER.md` section 2 (items 2 to 4: plain-text tool calls, the range of code models, the ratio and the warning). On 29 November 2026 the server had not answered: its Lot 46 (the coding recipe and the measures) was never run, and its plan still says it waits for the extension's P0b measures, which `docs/handoffs/SERVER.md` section 1 already gives. This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French; every file stays English.
>
> **Read first:** `docs/VIBE-CODING-PRACTICES.md`, `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/ARCHITECTURE.md`, `docs/HUMAN-TESTS-PROTOCOL.md`, every run record of `docs/human-tests/P*.md`, `docs/handoffs/SERVER.md`, and read-only `git -C ../AssistantCabinetServer show develop:docs/handoffs/CODER-EXTENSION.md` (no fetch, no checkout).

Branch: `feat/p4a-reliability-and-models`, from `develop` once `feat/p3-agents` is merged into it. Estimate: 6 hours of agent work, then the owner's test (about 30 minutes, mostly waiting for models). Version **0.9.0**.

## Goal

The panel must hold a real working session (a long conversation, many tool steps, a busy or restarting server, a fresh server with no chat model) without a dead end, and offer a short list of code models that were measured to work (D-031 (5)).

## Tasks

1. **The window budget.** On 29 November 2026 the panel sends the whole conversation every time and never measures it against the model's `context_window` (`conversation.requestBody`, `agentRequestBody`): a long conversation ends refused (`context_too_large`) or silently cut by the engine. Build a budget (the contract's ratio, the tools' JSON counted, an eighth of the window kept for the answer as D-023 did for the provider): the oldest turns and the oldest tool results are left out of the request first (never the system prompt, the role's instructions or the last user message), the user is told once, and the saved conversation keeps everything. Read `usage.prompt_tokens` back to show how full the window is (a small gauge in the panel).
2. **The agent's long tasks.** `agent.MAX_STEPS` is 12: when the loop stops there, offer a **Continue** button that runs 12 more steps on the same message, rather than raising the bound silently. Large tool results (a long file, a broad search) are already bounded in `workspace`: check the bounds against a 32768-token window and say so in the README.
3. **A server with no chat model** (server D-102 (4): a fresh install serves no chat model, `DEFAULT_MODEL_ALIAS` empty), a server whose runtime is down (every model `tools: false`), `server_busy` and a gateway restarted in the middle of a turn: each ends in a sentence that says what to do, tested against the stub.
4. **Linux discovery.** The server is gaining Linux (server Lots L0 to L2, a `.deb` for Ubuntu 24.04 and Debian 12; `server.env` in `/etc/assistant-cabinet-server/`, per the server's `src/cabinet_server/paths.py`). Add the Linux branch of `platform.ts` (a named exception to the untouchable list, with its tests), only if the server's Linux layout is merged in its `develop` when this lot starts; otherwise leave it to P4b and say so.
5. **The range of code models (D-031 (5)).** With the server's answer (if any) and the Mac's list of that day, run the panel's three tasks of P0b (read, search, edit with approval) on candidates small, medium and large (for example `gpt-oss:20b`, `gpt-oss:120b`, and those the server proposes; `qwen2.5-coder` only if the server now turns its text calls into `tool_calls`). Record times, valid calls and results in `docs/handoffs/SERVER.md`. If the server added a field that marks the range, the model menu lists those first; otherwise the README names the tested range and the menu stays the server's list.
6. **Version 0.9.0**, README, `docs/ARCHITECTURE.md`, decisions, lessons, `docs/human-tests/P4a-reliability-and-models.md`, then align `SESSION-P4b-release.md`.

## Open questions (ask at the start)

1. Which candidates the owner wants measured, and on which machine (the Mac only, or the Windows PC too).
2. The Continue button (task 2), or a larger fixed bound.

## Files this lot may change or create

The panel's modules in `src/`, `src/client.ts` (by addition), `src/platform.ts` (task 4 only, named exception), `media/panel.js`, `media/panel.css`, `package.json`, the stub (additions only), `README.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/handoffs/SERVER.md`, `docs/SESSION/PLAN-EXTENSION.md`, `docs/SESSION/SESSION-P4b-release.md`; new tests, `docs/human-tests/P4a-reliability-and-models.md`. **Untouchable:** `src/transport.ts`, `src/sse.ts`, `src/keys.ts`, `src/store.ts`, `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SPIKE-FINDINGS.md`, the earlier run records, `test/guards.test.ts`, `test/support/pki.ts`.

## Human test (about 30 minutes)

Against the stub: a long conversation that would overflow (the left-out note, the gauge), the Continue button, a server with no chat model, a gateway stopped during a turn. On the Mac: the three tasks on each candidate of the range, one at a time, with the warning about the desktop application before each model is loaded.

## Done means

As in P3; `SESSION-P4b-release.md` aligned and named.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
