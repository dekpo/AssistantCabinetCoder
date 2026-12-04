# Lot P4a: the code models' menu, the reasoning level, and the server's hard cases

> **Rewritten on 4 December 2026 at the end of Lot P3 (D-060, D-061), from the real state of the code and of the server; it replaces the plan of 29 November 2026** (its tasks 1 and 2 were done by P2b and P2d, its reliability measures by P2r). This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French (the question dialog too, lessons 44 and 47); every file stays English. Open with the task list (at most eight lines, an estimate each), **then name to the owner, in that first message, every question to another project still unanswered (lesson 57)**, then ask the open questions below at once (recommended option first), after the search of lessons 30 and 33. Measure before building (lesson 17).

Branch: `feat/p4a-reliability-and-models`, from `develop` once `feat/p3-agents` is merged into it (check `git log --oneline -3 develop`; if the merge of `feat/p3-agents` is missing, stop and tell the owner). Base of every `git diff --stat`: `develop`. Version **0.17.0** (from 0.16.0; the named exceptions are the version in `test/manifest.test.ts` and the package name in the README). **Baseline: 868 tests, 868 passing.** Estimate: **7 hours** of agent work, then the owner's test (about **30 minutes**, mostly waiting for models).

## Read first

`docs/VIBE-CODING-PRACTICES.md`, `docs/PRODUCT-VISION.md`, `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`, `docs/DECISIONS.md` (D-045, D-047, D-049, D-050, D-053, D-054, D-057, D-060, D-061 at least), `docs/LESSONS.md` (all; above all 17, 30, 33, 36, 40, 43, 44, 47, 48, 56, 57, 58, 59), `docs/ARCHITECTURE.md`, `docs/HUMAN-TESTS-PROTOCOL.md`, the run record of `docs/human-tests/P3-agents.md`, `docs/handoffs/SERVER.md` sections 10 to 14, `docs/IDE-CONTRACT.md` section 2 (`data[].coding_range`, `data[].reasoning`) and section 3 (`reasoning_effort`), and read-only `git -C ../AssistantCabinetServer show develop:docs/handoffs/CODER-EXTENSION.md` (sections 7 and 8 at least; no fetch, no checkout).

## State at the start (checked on 4 December 2026 at the end of P3)

- **The Mac's server**: 0.1.17. During P3's human test the model count moved from 22 to **26** and the engine restarted (process 24076); that came from outside the lot. Read the state again at the start (lessons 40, 43). The sample catalogue `config/ide-agents.json` was **kept** by the owner (roles Reviewer and Implementer published). The server is shared with the desktop application (COMMON-RULES section 7): every server step is the owner's, with `sudo`, announced with what it changes and how to undo it.
- **`GET /ide/v1/models` on the Mac** (read on 4 December 2026), the coding range by `coding_range`: `coder-compact` (8 GB, rank 1), `coder-mini` (8 GB, rank 2), `coder-medium` (16 GB, rank 1), `cabinet-small` (16 GB, rank 2), `coder-large` (32 GB, rank 1), `cabinet-xxl` (128 GB, rank 1, window 131 072); every other model has `coding_range: null`. The server already leaves out the unqualified `cabinet-*` aliases (its D-123). **The panel reads neither `coding_range` nor `reasoning` yet** (`grep coding_range src` is empty); the menu shows the server's order, and a new profile starts on the first model of the list (`session.chooseModel`, D-045 (6)).
- **The reasoning levels (server D-133)**: every model of the range publishes contract words (`["off", "on"]` or, for `gpt-oss`, `["low", "medium", "high"]`). Other models publish `"xhigh"`, `"max"`, or an empty list: asked to the server in `docs/handoffs/SERVER.md` section 14 (an open word list? an empty list the same as absent?). Until it answers, show the words as they come, in order, and treat an empty list as absent.
- **The server's Linux layout is merged** in its `develop` (`src/cabinet_server/paths.py`: configuration `/etc/assistant-cabinet-server/`, a `.deb`). `src/platform.ts` has no Linux branch.
- **Questions to other projects still unanswered (lesson 57), to name in the first message:** (1) **way B**, the desktop application's channel for the extension (`docs/handoffs/DESKTOP.md` sections 4 and 5, asked on 29 November 2026; the owner keeps the routing to the desktop for now, D-059 (16)); (2) the desktop's versioned read contract for its index (way A, same file); (3) the two D-133 remarks of `SERVER.md` section 14. Check first, read only: `git -C /Users/ydekpo/Documents/CURSOR/AssistantCabinetDesktop log --oneline -5 develop`, a search of its `docs` for `CODER` or `AssistantCabinetCoder`, and the server's `CODER-EXTENSION.md` for a section after 8. **To tell the desktop project** (a note in `docs/handoffs/DESKTOP.md`, section 8): since 0.16.0 the extension reads the `locale` of the desktop's `settings.json` (read only) to choose the answers' language (D-061); a change of that field's name or place would silently bring the answers back to English.

## What exists that this lot meets (read the code, not this list)

- **The model list** (`session.ts`: the refresh, `chooseModel`, the model card fields read in `client.ts`), the select in `media/panel.js` (since P3's human test, the mode and role chips sit right after it; the model list gives up its room first, `media/panel.css`).
- **The failures** (D-050, D-053): resends of `provider_error` and `empty_answer` by kind, then two new tries after 10 s and 30 s (`session.MAX_RETRIES` 2); `PANEL.noModels` when the server offers no model; the tools' note (`toolsNote`) when a model cannot call tools.
- **A role's `model`** (D-060) selects a model when the role is chosen: the start model rule below must not undo it.
- **The reasoning given back** (D-053) is unchanged by a level: the level only adds `reasoning_effort` to the request.

## Tasks (to confirm with the owner)

1. **The menu from `coding_range`** (pure rules with tests): the range first, sorted by `profile_gb` then `rank`, with a small mark and a tooltip from `messages`; every other model after it, in the server's order; the panel hides a `cabinet-*` alias only when its `coding_range` is `null` (for an older server that still lists them; D-047). The log may count what was hidden, never name it. A server without the field: the list as today.
2. **The model a new profile starts with** (D-045 (6)): open question 1.
3. **The reasoning level picker (server D-133)**: shown only for a model whose card has two or more `levels`; filled from `levels` alone, the card's `default` marked; the choice sends `reasoning_effort`; none chosen sends nothing (the administrator's level, byte for byte). A `422 invalid_request` on `body.reasoning_effort` falls back to no level once, with a sentence. Where it sits and what it is kept with: open question 2. Measure first on the bench (lesson 17): `coder-medium` at `low` and `high`, `coder-mini` at `off` and `on`, on tasks 12 to 14, server state before and after each sitting.
4. **The server's hard cases**, each ending in a sentence that says what to do, tested against the stub: a server with no chat model (D-102 (4)); a runtime down (every model `tools: false`, no `reasoning`); `server_busy`; a gateway restarted in the middle of a turn. Read what exists first: keep what works, fill only the gaps.
5. **Linux discovery**: the Linux branch of `src/platform.ts` from the server's `paths.py` (a named exception to the untouchable list, with its tests); `platform.desktopPlaces` stays without Linux unless the desktop project has a Linux layout (check, read only).
6. **The range through the panel**: the panel's three tasks of P0b (read, search, edit with approval) once on one small and one large model of the range on the Mac, the warning about the desktop application before each model is loaded; record what the panel saw in `docs/handoffs/SERVER.md`.
7. **Documents**: README, `docs/ARCHITECTURE.md`, decisions, lessons, `docs/handoffs/DESKTOP.md` section 8 (above), `docs/human-tests/P4a-reliability-and-models.md`, the identifier tables, `docs/SESSION/PLAN-EXTENSION.md`, then align `docs/SESSION/SESSION-P4b-release.md` from the real state.

## Open questions (ask at the start, recommended option first)

1. **The start model of a new profile.** Recommended: the server's `default_model_alias` when it is in the range, else the first model of the range in the menu's order, else the first model listed. Alternative: the first of the range always.
2. **The reasoning level picker.** Recommended: a third chip after the role chip (hidden for a model with fewer than two levels), the choice kept per conversation and saved with it (format 2, an optional field, copied by a fork), reset to the card's default when the model changes. Alternative: a setting per model, not per conversation.
3. **The mark of the range in the menu.** Recommended: a separate group at the top (`<optgroup>`, "Tested for coding") with the profile size in the label; alternative: a mark on each name only.
4. **Which models the panel checks in task 6.** Recommended: `coder-medium` and `coder-large` on the Mac only.

## Files this lot may change or create

The panel's modules in `src/` (above all `session`, `client` by addition, `protocol`, `messages`, `conversation`, `history`, `log`), `src/platform.ts` (task 5 only, named exception), `media/panel.js`, `media/panel.css`, `package.json`, the stub (additions only), new tests and `test/bench/`, `README.md`, `AGENTS.md` and `docs/SESSION/COMMON-RULES.md` (their identifier tables only), `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/handoffs/SERVER.md`, `docs/handoffs/DESKTOP.md`, `docs/SESSION/PLAN-EXTENSION.md`, `docs/SESSION/SESSION-P4b-release.md`, `docs/human-tests/P4a-reliability-and-models.md`. **Untouchable:** `src/transport.ts`, `src/sse.ts`, `src/discovery.ts`, `src/keys.ts`, `src/chat.ts`, `src/desktop.ts`, `src/store.ts`, `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SPIKE-FINDINGS.md`, the earlier run records, `test/guards.test.ts`, `test/support/pki.ts`, and everything in `../AssistantCabinetServer` and `../AssistantCabinetDesktop`.

## Human test (about 30 minutes)

Against the stub: a list with a range and other models (the range first, marked), a server with no chat model, a runtime down, a gateway stopped during a turn. On the Mac: the menu shows the range first; a new profile starts on the model of question 1; the level picker on `coder-medium` (`low`, `high`) and its absence on a model without levels; the three tasks of task 6, one model at a time, with the warning about the desktop application before each model is loaded. No step needs an action faster than about 20 seconds; any step during another program's work is written only after that work was measured (lesson 56).

## Done means

Every task built and tested, the full suite, `npm run lint` and `npm run format` clean once at the end, the untouchable paths unchanged (`git diff --stat develop -- <them>` empty), the human test played and its run record written, decisions and lessons written, `SESSION-P4b-release.md` aligned and named to the owner, and the git commands given (never run).

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
