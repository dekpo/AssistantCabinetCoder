# Lot P3: the server's agent catalogue in the panel

> **Rewritten on 4 December 2026 at the end of Lot P2e (D-059), from the real state of the code and of the server; it replaces the plan of 29 November 2026.** This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French (the question dialog too, lessons 44 and 47); every file stays English. Open with the task list (at most eight lines, an estimate each), **then name to the owner, in that first message, every question to another project still unanswered (lesson 57)**, then ask the open questions below at once (recommended option first), after the search of lessons 30 and 33. Measure before building (lesson 17).

Branch: `feat/p3-agents`, from `develop` (at `74a66ae`, the merge of P2e; check `git log --oneline -3 develop`; if the merge of `feat/p2e-desktop-bridge` is missing, stop and tell the owner). Base of every `git diff --stat`: `develop`. Version **0.16.0** (from 0.15.0; the named exceptions are the version in `test/manifest.test.ts` and the package name in the README; the settings list in `test/manifest.test.ts` is still six). **Baseline: 828 tests, 827 passing** (the contract guard red, see below). Estimate: **6 hours** of agent work, then the owner's test (about **25 minutes**).

## Read first

`docs/VIBE-CODING-PRACTICES.md`, `docs/PRODUCT-VISION.md`, `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`, `docs/DECISIONS.md` (D-039 to D-059 at least), `docs/LESSONS.md` (all; above all 17, 30, 33, 36, 39, 40, 43, 44, 47, 48, 51, 53, 55, 56, 57), `docs/ARCHITECTURE.md` (the modes, the window ladder, going back, the desktop bridge), `docs/HUMAN-TESTS-PROTOCOL.md`, the run record of `docs/human-tests/P2e-desktop-bridge.md`, `docs/IDE-CONTRACT.md` sections 2, 3 and **4** (`GET /ide/v1/agents`: `id` `^[a-z0-9][a-z0-9-]{0,47}$` unique, `name` at most 80 and `description` at most 300 characters, `model` `null` or an alias of the editor's set, `tools` at most 64 strings opaque to the server, `instructions` Markdown up to 20 000 characters, `user_invocable` default `true`; a missing or malformed file is an empty catalogue; the file is read again when it changes, no restart), and `docs/SESSION/SESSION-X3-agents.md` (the paused record for the editor's chat: its `.agent.md` files and sync commands do not apply to the panel; its sample-catalogue idea does).

## State at the start (checked on 4 December 2026 at the end of P2e)

- **The contract guard is red because the server's contract moved again**: the server's `docs/IDE-CONTRACT.md` now carries its **D-133** (a model card's `data[].reasoning`: `levels`, `default`, `measured`; a request field `reasoning_effort`; settings `IDE_THINK`, `IDE_MODEL_THINK`, `IDE_REASONING_CHOICE`). Ours does not (`cmp` differs at line 41). Ask the owner, in the first message, to copy it over in a commit of its own (lesson 7), with the full commands:

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && cp ../AssistantCabinetServer/docs/IDE-CONTRACT.md docs/IDE-CONTRACT.md && cmp docs/IDE-CONTRACT.md ../AssistantCabinetServer/docs/IDE-CONTRACT.md && echo identical
```

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && git add docs/IDE-CONTRACT.md && git commit -m "docs: copy the server's contract (its D-133, reasoning levels)"
```

  The baseline is then 828 of 828. A reasoning-level picker in the panel (D-133) is **not** this lot's: name it to the owner as a candidate for a later lot.
- **Questions to other projects still unanswered (lesson 57), to name in the first message:** (1) **way B**, the desktop application's channel for the extension (`docs/handoffs/DESKTOP.md` sections 4 and 5, asked on 29 November 2026): without it the deterministic engine's totals on workbooks cannot be reached; the owner decided on 4 December 2026 to keep the routing to the desktop for now and to decide later when to open the channel (D-059 (16)); recommend a short prompt the owner can carry to the desktop's chat when they choose; (2) the desktop's versioned read contract for its index (way A, same file, section 4). Check `../AssistantCabinetDesktop` (read only) for an answer first: `git -C /Users/ydekpo/Documents/CURSOR/AssistantCabinetDesktop log --oneline -5 develop` and a search of its `docs` for `CODER` or `AssistantCabinetCoder`.
- **The Mac's server** (read at the end of P2e, read again at the start, lessons 40 and 43): 0.1.17, 22 models; `GET /ide/v1/agents` answers 200 with an **empty** catalogue (`"data":[]`): no `ide-agents.json` is installed in `/Library/Application Support/AssistantCabinetServer/config/`. The server is shared with the desktop application (COMMON-RULES section 7): every server step is the owner's, with `sudo`, announced with what it changes and how to undo it.

## What exists that this lot meets (read the code, not this list)

- **Tools** (`src/tools.ts`): `read_file`, `list_files`, `search_text`, `propose_edit`, `find_files`, `outline`, `find_symbol`, and `view_image` for a model that can see. Since P2e, `read_file` and `outline` also read PDF, office documents and workbooks through the desktop bridge (`ToolDeps.desktop`), and `read_file`'s description says so.
- **The system message** (D-046): the panel's system prompt (`tools.systemPromptFor(imageTool, mode)`, its length pinned by `test/tools.test.ts`), then the project memory file (`src/memory.ts`, an eighth of the window), in **one** system message. **The server puts its own short system message before it** for its aliases (contract section 3, its D-132: the alias's name and family). A role's instructions go in the panel's system message too, never a third system message.
- **Modes** (D-054, `src/modes.ts`): `manual`, `edit`, `plan` (no `propose_edit`), `auto`; `toolDefinitionsFor(imageTool, mode)`. A role's tools filter what the mode leaves; a role never gives back a tool the mode removed.
- **The window ladder** (D-057): the system message and the tools are the fixed part of every request; a role's instructions add to it at every step, so they are bounded (open question 2).
- **Going back** (D-058): a fork copies the turns before a message and their records; anything new kept per conversation (the role chosen) is copied in a fork and kept by **Restore conversation**.
- **The saved format** stays 2: a new field of a conversation is optional and read strictly (`src/history.ts`), so 0.15.0 still reads a 0.16.0 file.
- **The log**: codes, durations and counts only; a role's id is the administrator's word and its instructions are text: neither is ever logged (open question 4).
- **The language** (P2d, P2t, P2e run records): a model drifts into French when what it reads is French (a memory file, French file names). A role's instructions in French are a likely cause: the bench measures the answers' language with a role (lesson 48: read the answers).

## Tasks (to confirm with the owner)

1. **`client.getAgents`** (by addition): parse and validate each entry exactly as section 4 says (a bad entry is dropped and counted, never shown); `features.agents` false, a `404` or an empty list means no catalogue. Stub (additions only): a catalogue scenario, an empty one, a malformed one, one that changes between two reads.
2. **The picker**: a compact control in the composer beside the mode chip and the model list, listing the `user_invocable` roles (name; description on demand) and a default "No role"; the choice is per conversation, saved with it, copied by a fork.
3. **What a role changes, and only that**: its `instructions` in the panel's system message after the panel's own prompt (which stays first and byte for byte unchanged); its `tools` filter the panel's tools through a mapping this lot defines and documents (open question 1); its `model`, when the server lists it, is selected when the role is chosen (the user can still change it). The instructions are shown to the user on request, never logged, bounded.
4. **The old identifiers**: the commands `syncAgents` and `removeSyncedAgents` and the synced `.github/agents/cabinet-<id>.agent.md` files of the identifier tables were planned for the editor's chat, which the extension left (D-034). Recommended: remove them from the tables of `AGENTS.md` and `COMMON-RULES.md` with a decision (open question 3).
5. **Measure** (lesson 17), on the bench: a few tasks with and without a reviewer role (does a role with no edit tool still answer right; the answers' language with instructions in English and in French; the prompt tokens a role adds), the Mac's server state read before and after each sitting (lessons 40, 43), the owner's go before any sitting.
6. **Tests**: the parsing against section 4 (every rule, hostile values), the mapping, the system message with and without a role in every mode (the neutrality guard reads the panel's own text, not the administrator's), saving, reading back and forking, the window bound, no-leak (a unique secret in the instructions and in the id never reaches the log or an error).
7. **Documents**: README (how an administrator writes the catalogue, with the sample), `docs/ARCHITECTURE.md`, decisions, lessons, `docs/human-tests/P3-agents.md`, the identifier tables (a row "Roles (P3)"), `docs/SESSION/PLAN-EXTENSION.md`, then align `docs/SESSION/SESSION-P4a-reliability-and-models.md` (it was written on 29 November 2026: rewrite it from the real state, as this file was).

## Open questions (ask at the start, recommended option first)

1. **The mapping of a role's tool names** (the contract leaves them opaque). Recommended: `read` gives `read_file`, `list_files`, `outline` (documents included); `search` gives `search_text`, `find_files`, `find_symbol`; `edit` gives `propose_edit`; `image` gives `view_image`; the panel's own tool names are accepted as they are; an unknown name is ignored and counted; an empty or missing list keeps every tool. Alternative: the panel's tool names only.
2. **The bound of a role's instructions.** Recommended: an eighth of the window at the guard's 2 characters per token (as the memory file, 8 192 characters for 32 768 tokens), cut after a whole line with a note; measured on the bench. Alternative: the contract's 20 000 characters alone.
3. **The old identifiers** (task 4). Recommended: remove them with a decision.
4. **What the log says of a role.** Recommended: `role=1` when a role is in force, never its id. Alternative: the id (an administrator's word, not content).

## Files this lot may change or create

The panel's modules in `src/` (above all `client` by addition, `session`, `tools`, `conversation`, `history`, `protocol`, `messages`, `extension`), `media/panel.js`, `media/panel.css`, `package.json`, the stub (additions only), new tests and `test/bench/`, the sample catalogue, `README.md`, `AGENTS.md` and `docs/SESSION/COMMON-RULES.md` (their identifier tables only), `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/handoffs/SERVER.md`, `docs/SESSION/PLAN-EXTENSION.md`, `docs/SESSION/SESSION-P4a-reliability-and-models.md`, `docs/human-tests/P3-agents.md`. **Untouchable:** `src/transport.ts`, `src/sse.ts`, `src/discovery.ts`, `src/platform.ts`, `src/keys.ts`, `src/chat.ts`, `src/desktop.ts`, `src/store.ts` (unless the saved field needs it: ask), `docs/IDE-CONTRACT.md` (the owner copies it, above), `docs/VIBE-CODING-PRACTICES.md`, `docs/SPIKE-FINDINGS.md`, the earlier run records, `test/guards.test.ts`, `test/support/pki.ts`, and everything in `../AssistantCabinetServer` and `../AssistantCabinetDesktop`.

## Human test (about 25 minutes)

On the Mac, with the sample catalogue installed by the owner (`sudo cp` given in full, and the `sudo rm` that removes it; no restart; the desktop application does not read this file): (a) the picker lists the roles; (b) a reviewer role on a throw-away project reads and reports without proposing an edit; (c) a role that names a model selects it; (d) a fork keeps the role; (e) the catalogue file removed: the picker shows only "No role", without an error. No step needs an action faster than about 20 seconds; any step during another program's work is written only after that work was measured (lesson 56). The owner removes the sample at the end unless they keep it.

## Done means

Every task built and tested, the full suite, `npm run lint` and `npm run format` clean once at the end, the untouchable paths unchanged (`git diff --stat develop -- <them>` empty), the human test played and its run record written, decisions and lessons written, `SESSION-P4a-reliability-and-models.md` rewritten from the real state and named to the owner, and the git commands given (never run).

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
