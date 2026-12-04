# Lot P3: the server's agent catalogue in the panel

> **Aligned on 4 December 2026, at the end of Lot P2e (D-059); this paragraph overrides the branch, version and baseline lines below.** Branch `feat/p3-agents` from `develop` once `feat/p2e-desktop-bridge` is merged into it (check `git log --oneline -3 develop`; if the merge is missing, stop and tell the owner); base of every `git diff --stat`: `develop`; version **0.16.0** (from 0.15.0; the version in `test/manifest.test.ts` and the package name in the README are the named exceptions; the settings list is still six). **Baseline: 828 tests, 827 passing** at the end of P2e (the contract guard stays red until the owner copies the server's `docs/IDE-CONTRACT.md` over, D-055 (14)); read the run record of `docs/human-tests/P2e-desktop-bridge.md` for any change its human test made. Read every lot's record since P2b, not only this file's plan: the tools are now seven (eight with `view_image`), the modes (D-054), the living answer (D-055), the window ladder (D-057), the checkpoints (D-058) and the desktop bridge (D-059) all exist. What P2e built that this lot meets: **`read_file` and `outline` also read PDF, office documents and workbooks** through the desktop bridge (`src/desktop.ts`, `ToolDeps.desktop`, `SessionWorkspace.desktop`); a role whose `tools` leave out `read_file` leaves documents out too; **`read_file`'s description is one sentence longer** (the documents it reads) and every document refusal names "the desktop application of this assistant": a role's `instructions` must not contradict it (the neutrality guard reads model-facing text); `node:sqlite` is in the guard's allowed list and loaded only through `process.getBuiltinModule`; the log has `via=desktop` and seven `desktop_*` reasons; lesson 55 (a non-ASCII character in any source is built with `String.fromCharCode` from the first draft), lesson 56 (a step during another program's work is written only after that work's length was measured) and **lesson 57: in the lot's first message, tell the owner which questions to other projects are still unanswered** (at the end of P2e: way B, the desktop's channel for the extension, `docs/handoffs/DESKTOP.md` sections 4 and 5, which the deterministic engine's totals need; the owner decides when to open it, D-059 (16)), with what each blocks and a recommended next step. The P2e human test passed (its run record lists three things for later: an empty document's sentence, an answer's language, way B).

> **Status of this file: planned on 29 November 2026 by the planning chat; to be aligned at the end of Lot P2b** (COMMON-RULES section 9): the baseline count, the start commit of `develop`, the tools that really exist after P2a and P2b, their decisions and run records. This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French; every file stays English.
>
> **Read first:**
> - `docs/VIBE-CODING-PRACTICES.md`, `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`;
> - `docs/DECISIONS.md` (D-026 to the last), `docs/LESSONS.md` (all of it);
> - `docs/ARCHITECTURE.md`, `docs/HUMAN-TESTS-PROTOCOL.md`;
> - `docs/IDE-CONTRACT.md` section 2 (`features.agents`) and **section 4** (`GET /ide/v1/agents`: `id`, `name`, `description`, `model` or `null`, `tools` opaque to the server, `instructions` up to 20 000 characters, `user_invocable`; a missing or malformed file is an empty catalogue; read again when the file changes, no restart);
> - `docs/SESSION/SESSION-X3-agents.md` (paused record for the editor's chat: its `.agent.md` files and sync commands do not apply to the panel; its sample-catalogue idea does).

Branch: `feat/p3-agents`, from `develop` once `feat/p2b-documents` is merged into it. Estimate: 5 hours of agent work, then the owner's test (about 20 minutes). Version **0.8.0**.

**Needs on the server (owner's step, with `sudo`, on the Mac):** a catalogue file `/Library/Application Support/AssistantCabinetServer/config/ide-agents.json`. The server ships none. This lot writes a **sample** in the repository (validated by a test against section 4's rules) and gives the owner the `sudo cp` that installs it and the `sudo rm` that removes it. No restart is needed; the desktop application does not read this file. `features.agents` is already true on the Mac (29 November 2026).

## Goal

An administrator publishes roles for code work (a reviewer that never edits, a test writer, an architect that only reads...). The user picks one in the panel; the panel's agent then works with that role's instructions, its allowed tools and, if given, its model.

## Tasks

1. **`client.getAgents`** (by addition): parse and validate each entry as section 4 says (a bad entry is dropped and counted, never shown); `features.agents` false or a `404` means no catalogue. Stub: a catalogue scenario, an empty one, a malformed one.
2. **The picker**: a compact control beside the model pill lists the `user_invocable` agents (name, description as tooltip) plus a default "no role"; the choice is per conversation and saved with it (a field of the saved format; an older file still reads).
3. **What a role changes, and only that**: its `instructions` follow the panel's own system prompt (which stays first and unchanged); its `tools` filter the panel's tools by a mapping the lot defines and documents (for example `read` -> `read_file`, `list_files`; `search` -> `search_text`; `edit` -> `propose_edit`; the image and document tools under `read`; an unknown name is ignored; an empty or missing list keeps every tool); its `model`, when the server lists it, is selected when the role is chosen (the user can still change it). The instructions are the administrator's text: shown to the user on request, never logged, bounded (the contract's 20 000 characters, and a share of the window: say which).
4. **The old identifiers.** The commands `syncAgents` and `removeSyncedAgents` and the synced `.github/agents/cabinet-<id>.agent.md` files of the identifiers table were planned for the editor's chat, which the extension left. Recommended: remove them from the tables of `AGENTS.md` and `COMMON-RULES.md` with a decision. Ask the owner.
5. **Tests**: the parsing against section 4 (every rule, hostile values), the mapping, the system prompt with and without a role (the neutrality guard reads the panel's own text, not the administrator's), saving and reading back, no-leak (a unique secret in the instructions never reaches the log).
6. **Version 0.8.0**, README (how an administrator writes the catalogue, with the sample), `docs/ARCHITECTURE.md`, decisions, lessons, `docs/human-tests/P3-agents.md`, then align `SESSION-P4a-reliability-and-models.md`.

## Files this lot may change or create

The panel's modules in `src/`, `src/client.ts` (by addition), `media/panel.js`, `media/panel.css`, `package.json`, the stub (additions only), `README.md`, `AGENTS.md` and `docs/SESSION/COMMON-RULES.md` (only the identifiers of task 4, after the owner's answer), `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/handoffs/SERVER.md`, `docs/SESSION/PLAN-EXTENSION.md`, `docs/SESSION/SESSION-P4a-reliability-and-models.md`; new tests, the sample catalogue, `docs/human-tests/P3-agents.md`. **Untouchable:** `src/transport.ts`, `src/sse.ts`, `src/discovery.ts`, `src/platform.ts`, `src/keys.ts`, `src/chat.ts`, `src/store.ts` (unless the saved field needs it: ask), `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SPIKE-FINDINGS.md`, the earlier run records, `test/guards.test.ts`, `test/support/pki.ts`.

## Human test (about 20 minutes)

Against the stub, then on the Mac with the sample catalogue installed by the owner: (a) the picker lists the roles; (b) a reviewer role on a scratch project reads and reports without proposing an edit (its tools exclude `propose_edit`); (c) a role that names a model selects it; (d) the catalogue file removed: the picker shows only "no role", without an error. The owner removes the sample at the end unless they keep it.

## Done means

As in P2b; `SESSION-P4a-reliability-and-models.md` aligned and named.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
