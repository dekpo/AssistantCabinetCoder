# Lot P4a: reliability of long work, and the tested range of code models

> **Status of this file: planned on 29 November 2026 by the planning chat, revised the same day after the server's D-120 (extension D-035); to be aligned at the end of Lot P3** (COMMON-RULES section 9). **Do not start before server Lot 46 has answered**: its `docs/handoffs/CODER-EXTENSION.md` section 7 and its prompt `docs/handoffs/CODER-PROMPT-P-code-models.md` (read-only in `../AssistantCabinetServer`) give the tested range of code models and their names, how the panel recognises them (an additive field of `GET /ide/v1/models` or a name prefix), the Qwen finding, the recipe's ratio and the answer on Linux; Mac package 0.1.15 carries them. If they are missing, stop and tell the owner. Already settled (D-035): the gateway never converts a tool call written as text and the extension does not read one out of a model's text; the warning below a window is dropped; the guard's default ratio stays 2. This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French; every file stays English.
>
> **Read first:** `docs/VIBE-CODING-PRACTICES.md`, `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/ARCHITECTURE.md`, `docs/HUMAN-TESTS-PROTOCOL.md`, every run record of `docs/human-tests/P*.md`, `docs/handoffs/SERVER.md`, and read-only `git -C ../AssistantCabinetServer show develop:docs/handoffs/CODER-EXTENSION.md` (no fetch, no checkout).

## Note of 30 November 2026 (Lot P2d, extension D-047): the server has answered

The server's lot 46 answered (its `docs/handoffs/CODER-EXTENSION.md` section 7 and its decision D-122, on branch `feat/core-code-models-two-families`; read them again where they are merged when this lot starts). What it changes here, to fold into the tasks below at alignment:

- **Tasks 1 and 2 are done** (the window budget by P2b, D-040 and D-041; Continue after 25 steps by P2d, D-046): drop them, keep only what P2d's measures leave (a masked result that keeps its first line; the language effect of a memory file).
- **Task 5, the menu:** read `data[].coding_range` of `GET /ide/v1/models` (`{"profile_gb": 8 | 16 | 32 | 128, "rank": 1 | 2}`, `null` otherwise, additive, `ide_api` 1): the range first, sorted by `profile_gb` then `rank`; **hide a `cabinet-*` alias only when its field is `null`** (not every `cabinet-*`: `cabinet-small` and `cabinet-xxl` are qualified for coding); every other code model after the range. The names: `coder-compact`, `coder-mini`, `coder-medium`, `cabinet-small`, `coder-large`, `cabinet-xxl`. The field is set only when the alias's window is at least 32 768 tokens on that server. Mac package 0.1.15 carries it; before it, the list has the library names and no field. The start model of a new profile: one of the range (D-045 (6)), to put to the owner.
- **Reliability, new measures to put to the owner:** one retry by the panel of a request that failed before any tool call ran (the server finds it harmless; the panel never retries today, D-026), and the editor's reasoning off for `coder-mini` and `coder-compact` (`IDE_MODEL_THINK` on the server, the owner's go): `gpt-oss:20b` failed in about one message of three in P2d's long work.
- **The Mac keeps three models loaded** (`OLLAMA_MAX_LOADED_MODELS=3`, the embedding model counts): a test with one code model no longer pushes the desktop's model out; a test that switches models still may, and keeps the warning.
- **Server D-123** (extension D-049; merged into the server's `develop`, built by its lot 46b, Mac package 0.1.15): `GET /ide/v1/models` itself leaves out every `cabinet-*` alias that is not qualified (hidden, not forbidden), so the panel's own hiding rule only matters for an older server; a chat model installed from now on is kept for the editor when it is not a desktop `cabinet-*` model (an installed server keeps its state); the editor door counts the `arguments` of earlier tool calls in its size estimate, ratio still 2 (the extension's `conversation.requestChars` already counts them).
- **The engine's failures** are answered since P2d (D-050): the panel resends a request failed by `provider_error` or `empty_answer` up to three times and offers **Continue** after. The retry of the list above is done; what is left is to measure it against the server's range.

Branch: `feat/p4a-reliability-and-models`, from `develop` once `feat/p3-agents` is merged into it. Estimate: 6 hours of agent work, then the owner's test (about 30 minutes, mostly waiting for models). Version **0.9.0**.

## Goal

The panel must hold a real working session (a long conversation, many tool steps, a busy or restarting server, a fresh server with no chat model) without a dead end, and offer a short list of code models that were measured to work (D-031 (5)).

## Tasks

1. **The window budget.** On 29 November 2026 the panel sends the whole conversation every time and never measures it against the model's `context_window` (`conversation.requestBody`, `agentRequestBody`): a long conversation ends refused (`context_too_large`) or silently cut by the engine. Build a budget (the contract's ratio, the tools' JSON counted, an eighth of the window kept for the answer as D-023 did for the provider): the oldest turns and the oldest tool results are left out of the request first (never the system prompt, the role's instructions or the last user message), the user is told once, and the saved conversation keeps everything. Read `usage.prompt_tokens` back to show how full the window is (a small gauge in the panel).
2. **The agent's long tasks.** `agent.MAX_STEPS` is 12: when the loop stops there, offer a **Continue** button that runs 12 more steps on the same message, rather than raising the bound silently. Large tool results (a long file, a broad search) are already bounded in `workspace`: check the bounds against a 32768-token window and say so in the README.
3. **A server with no chat model** (server D-102 (4): a fresh install serves no chat model, `DEFAULT_MODEL_ALIAS` empty), a server whose runtime is down (every model `tools: false`), `server_busy` and a gateway restarted in the middle of a turn: each ends in a sentence that says what to do, tested against the stub.
4. **Linux discovery.** The server is gaining Linux (server Lots L0 to L2, a `.deb` for Ubuntu 24.04 and Debian 12; `server.env` in `/etc/assistant-cabinet-server/`, per the server's `src/cabinet_server/paths.py`). Add the Linux branch of `platform.ts` (a named exception to the untouchable list, with its tests), only if the server's Linux layout is merged in its `develop` when this lot starts; otherwise leave it to P4b and say so.
5. **The model menu after D-120 (D-035).**
   - **Hide the desktop catalogue:** an alias whose name starts with `cabinet-` is never offered, unless the server marks it as fit for coding (the field server Lot 46 designed, if any). A pure rule in the session's model list, with tests (an older server that still lists `cabinet-*`, a qualified one, none). The connection's details may count what was hidden, never name it in the log.
   - **The tested range first:** the aliases the server marks (field or prefix, as server Lot 46 decided) come first in the menu with a small mark and a tooltip from `messages`; every other code model the editor door lists stays offered after them (D-120 (7): many models, not a closed list); a model without tool calling keeps the plain chat.
   - **Check the range through the panel**, not measure it again from scratch: the server measured it; play the panel's three tasks of P0b (read, search, edit with approval) once on one small and one large model of the range on the Mac, and record what the panel saw in `docs/handoffs/SERVER.md`.
   - **Note of Lot P2m (30 November 2026, D-045):** the range was measured through the real panel and chosen by the owner: `ornith:9b`, `qwen3.5:4b` (8 GB), `gpt-oss:20b`, `gemma4:e4b` (16 GB), `qwen3.6:27b-coding` (32 GB), `gpt-oss:120b` (Mac 128 GB), first choice of each profile first (`docs/handoffs/SERVER.md` section 10). What is left for this lot: list that range first from the field of `GET /ide/v1/models` once server lot 46 builds it (with the names the server gives them, D-120 (6)); decide which model a new profile starts with (today the pill shows the first model of the list, `devstral-2` on the Mac, not the server's `default_model_alias`, D-045 (6)); the edit task of P0b on the range was not part of P2m's bench (every model passed it in the server's triage), so the check above keeps it. The tests' baseline is P2m's 549 plus what P2d to P3 add.
   - **The Qwen coders:** follow the server's finding. If the server found an engine-side way (a corrected template, a model of its own, a later Qwen coder that calls tools), check it with the same three tasks. If not, and only then, measure whether a change of the panel's own system prompt or tool definitions makes them call tools natively (a measure only; any change it suggests is put to the owner with its effect on `gpt-oss:20b`). No reading of a tool call out of text (D-035 (2)).
6. **Version 0.9.0**, README, `docs/ARCHITECTURE.md`, decisions, lessons, `docs/human-tests/P4a-reliability-and-models.md`, then align `SESSION-P4b-release.md`.

## Open questions (ask at the start)

1. Which models of the range the panel checks, and on which machine (the Mac only, or the Windows PC too).
2. The Continue button (task 2), or a larger fixed bound.
3. The look of the tested range in the menu (a mark, a separate group, or both), if server Lot 46 left it to the extension.

## Files this lot may change or create

The panel's modules in `src/`, `src/client.ts` (by addition), `src/platform.ts` (task 4 only, named exception), `media/panel.js`, `media/panel.css`, `package.json`, the stub (additions only), `README.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/handoffs/SERVER.md`, `docs/SESSION/PLAN-EXTENSION.md`, `docs/SESSION/SESSION-P4b-release.md`; new tests, `docs/human-tests/P4a-reliability-and-models.md`. **Untouchable:** `src/transport.ts`, `src/sse.ts`, `src/keys.ts`, `src/store.ts`, `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SPIKE-FINDINGS.md`, the earlier run records, `test/guards.test.ts`, `test/support/pki.ts`.

## Human test (about 30 minutes)

Against the stub: a long conversation that would overflow (the left-out note, the gauge), the Continue button, a server with no chat model, a gateway stopped during a turn. Against the stub: a list holding `cabinet-*` aliases (hidden), one marked fit for coding (shown), and the tested range first. On the Mac (0.1.15 or newer): the menu shows no `cabinet-*` alias and the range first; the three tasks on the models chosen at question 1, one at a time, with the warning about the desktop application before each model is loaded.

## Done means

As in P3; `SESSION-P4b-release.md` aligned and named.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
