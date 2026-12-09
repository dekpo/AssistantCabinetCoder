# Lot P4b: security review, release 1.0.0 and the full human test

> **Not to be launched yet (the owner, 7 December 2026, D-065):** the audit lot A1 is done (`docs/AUDIT-FEATURES.md`). The owner placed three lots before the release, in this order: **P4c** (the editor's Problems and Fix with, 0.20.0), **P4d** (the composer as the reference's, with no long message lost, 0.21.0) and **P4e** (conversation tabs in the panel, 0.22.0; added on 8 December 2026, D-065 (7)). Their prompt files were written on 8 December 2026: `SESSION-P4c-problems.md` (ready), `SESSION-P4d-composer.md` and `SESSION-P4e-conversation-tabs.md` (plans, each aligned at the end of the lot before it). A fourth lot, **P4f** (tabs that work at the same time, and the server's live phases), was **moved before this release by the owner on 8 December 2026** (D-067), right after P4e; the Mac runs server package 0.1.19 since 9 December 2026 (D-068, `docs/handoffs/SERVER.md` section 22), so P4f can be tried there and need not wait. The lines below that say P4e is the last lot before the release are aligned at the end of that last lot. This file is launched only once P4c, P4d and P4e are merged into `develop`, in that order. It is aligned again at the end of P4e: its state, its baseline, its version and its prerequisite merge. Until then, the state, the baseline and the version below are still P4a's. If `git log --oneline develop` shows no merge of `feat/p4e-conversation-tabs`, stop and tell the owner.

> **Planned on 29 November 2026 by the planning chat; aligned on 6 December 2026 at the end of Lot P4a** (D-064), from the real state of the code and of the server. This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French (the question dialog too, lessons 44 and 47); every file stays English. Open with the task list (at most eight lines, an estimate each), **then name to the owner, in that first message, every question to another project still unanswered (lesson 57)**, then ask the open questions below at once (recommended option first), after the search of lessons 30, 33 and 65. It replaces the goal of the paused `SESSION-X4-release-and-test.md` (kept as a record; its compatibility table and security notes are reused).

Branch: `feat/p4b-release`, from `develop` once `feat/p4e-conversation-tabs` is merged into it after its human test (check `git log --oneline develop` for the merges of `feat/p4c-problems`, `feat/p4d-composer` and `feat/p4e-conversation-tabs`; if one is missing, stop and tell the owner). Base of every `git diff --stat`: `develop`. Version: the owner's choice, proposed **1.0.0** (from 0.19.0; the named exceptions are the version in `test/manifest.test.ts` and the package name in the README). **Baseline: 1 094 tests, 1 094 passing** (the count at the end of P4a, after its human test's fix). P4a saw twice a full run with one file-level failure that did not come back (once in `store.test` during the bench, once unnamed at the end, its run record); run the suite three times at the start and, if it comes back, find it before the release. Estimate: **6 hours** of agent work, then the owner's full human test (about **45 minutes** on the Mac, and on the Windows PC if the owner wants).

## Read first

`docs/VIBE-CODING-PRACTICES.md`, `docs/PRODUCT-VISION.md`, `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`, all of `docs/` (every decision, D-065 and those of P4c, P4d and P4e included, every lesson, `docs/AUDIT-FEATURES.md`, every run record of `docs/human-tests/`), `docs/IDE-CONTRACT.md`, `docs/handoffs/SERVER.md` (sections 14 to 17 above all), `docs/handoffs/DESKTOP.md` (sections 5 and 7 to 9), and read-only the server's `docs/handoffs/CODER-EXTENSION.md` and its user guide's editor chapter (`git -C ../AssistantCabinetServer show develop:<path>`; no fetch, no checkout).

## State at the start (written on 6 December 2026 at the end of P4a)

- **The extension**: 0.19.0, `develop` with every lot from P0a to P4a. The panel offers chat, seven tools, images, the modes, the living answer, checkpoints, the desktop bridge (way A), roles, the answers' language, `@` references, the editor's context, the code range first in the menu and the Effort row.
- **The Mac's server**: 0.1.17 on 6 December 2026, 26 models at the engine, 20 on `/ide/v1/models`, default `cabinet-small` (in the range, 16 GB). The range: `coder-compact` and `coder-mini` (8 GB), `coder-medium` and `cabinet-small` (16 GB), `coder-large` (32 GB), `cabinet-xxl` (128 GB). Engine process 30637. Read the state again at the start (lessons 40, 43). The server is shared with the desktop application (COMMON-RULES section 7): every server step is the owner's, with `sudo`, announced with what it changes and how to undo it.
- **The server's other platforms**: its `develop` has Windows archives of the code range (its lot 60) and a Linux `.deb` with tests. The extension's Linux discovery (`/etc/assistant-cabinet-server`) is tested by pure functions only; the editor door was never tested on a Windows MSI.
- **Questions to other projects still unanswered (lesson 57), to name in the first message:**
  1. the desktop's **way B** channel and **way A** versioned read contract (`docs/handoffs/DESKTOP.md` sections 4, 5 and 7);
  2. the desktop's note on the `locale` field (section 8; nothing asked, to confirm it was read);
  3. the server's answer to `SERVER.md` section 14 (are D-133's level words an open list, and is an empty list the same as an absent `reasoning`?);
  4. the server's answer to section 16: `coder-medium` gives up the long task at its default `low`, the model's reasoning leaks into the answer's text, and the higher levels cost time;

  **Update of 8 December 2026 (D-066): both projects answered that day.** Items 3 and 4 are answered by section 9 of the server's `CODER-EXTENSION.md` (our answer: `docs/handoffs/SERVER.md` section 18); the versioned read contract of item 1 exists (the desktop's `docs/handoffs/CODER-EXTENSION.md`; our answer: `docs/handoffs/DESKTOP.md` section 10). Still open, to check and name: the desktop's version marker (the table `read_contract`, ordered, not built when this was written); the server's lot for its own proposals (the editor's own wait, the per-caller rule, the counts of the line, the measures); way B and way C. Lot P4f (tabs that work at the same time) comes after this release (the owner, D-066 (3)).

  Check first, read only: `git -C /Users/ydekpo/Documents/CURSOR/AssistantCabinetDesktop log --oneline -5 develop`, and the server's `CODER-EXTENSION.md` for a section after 8.

## Tasks (to confirm with the owner)

1. **Security review of the whole extension** (a written report in `docs/SECURITY.md`):
   - the webview: CSP, nonce, `createElement` only, every message validated;
   - the file rules of every tool: containment, symlinks, sizes, no write outside `WorkspaceEdit` after Accept or the checked at-once modes of D-054;
   - the desktop index: read only, no journal;
   - the key: secret storage only;
   - the network: only the configured server; plain HTTP on a network address warned;
   - the saved conversations and checkpoints: the user's storage only, file permissions;
   - the editor's settings: read, never changed (the one named exception of D-063);
   - the supply chain: zero runtime dependency, pinned dev dependencies, `npm audit` of the dev tree.

   A finding is fixed here with its test, or written down with the owner's decision.
2. **The README as a user's guide**:
   - install from the `.vsix`;
   - connect: discovery on Mac, Windows and Linux, or the URL; HTTPS and the authority file; the key;
   - the panel, the agent and its modes and approvals, images, documents, roles, references, the editor's context;
   - the tested range of code models, the Effort row, and how an administrator installs another code model from Ollama's library (`sudo cabinet models pull <tag>`, its licence shown and accepted, the model kept for the editor: server D-120, extension D-035);
   - why the desktop's `cabinet-*` aliases outside the range never appear in the panel (D-064 (3));
   - the limits, privacy, troubleshooting.

   Add a compatibility table: extension version, `ide_api`, and the server versions and settings each feature needs (Mac 0.1.14 or newer, 0.1.15 for the reasoning round trip, 0.1.17 for `coding_range` and the levels; the Windows MSI and the Linux `.deb` as the server's documents give them). Today's README grew lot by lot; its status paragraph becomes a short introduction.
3. **The leftovers**:
   - the note of **Test Connection** about a model without tool calling on VS Code 1.143.1 (`src/messages.ts`, D-034 left it);
   - any text that still names the editor's own chat;
   - the README's sentence that the instruction asks for "the language of your own messages" (D-061 changed it).
4. **The package**: `assistant-cabinet-coder-<version>.vsix`, its file list checked (no test, no source map unless decided, no fixture), its size, its SHA-256 written in the run record.
5. **The full human test** (`docs/human-tests/P4b-release.md`, about 45 minutes):
   - On the Mac:
     - install in a clean profile, connect;
     - a plain chat;
     - the three agent tasks with Accept, Reject and Undo, a stop;
     - an image, a document, a role, an `@` reference, the editor's context, the Effort row;
     - a reload with the conversation kept;
     - **Cmd+Esc (Focus Input)**: at P4d's human test (9 December 2026, its run record) the key never reached VS Code on the owner's Mac (VS Code's keyboard troubleshooting log showed only the Meta key), while the command worked from the palette. Check it again (and the Claude Code extension's own Cmd+Esc on the same Mac); if the Mac keeps taking it, the README says how to bind **Focus Input** to another key.
   - Then the same on the Windows PC with Git Bash commands, if the owner wants: check the editor door on the MSI first.
6. **Documents**: decisions, lessons, `docs/ARCHITECTURE.md`, `docs/handoffs/SERVER.md` (the release and its compatibility table for the server's guide), `docs/SESSION/PLAN-EXTENSION.md`.

## Open questions (ask at the start, recommended option first)

1. **The version**: 1.0.0 (recommended: every planned lot is in), or 0.20.0 until the Windows test passes.
2. **Windows in this lot's human test**: yes, after the Mac (recommended if the PC is at hand), or a later lot.
3. **Source maps in the package**: left out (recommended: smaller, no source paths), or kept for debugging.

## Files this lot may change or create

`docs/SECURITY.md` (new), `README.md`, `src/messages.ts` (task 3) and any `src/` module a security finding needs (named to the owner first), `package.json`, `.vscodeignore`, new tests, `AGENTS.md` and `docs/SESSION/COMMON-RULES.md` (their identifier tables only), `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/handoffs/SERVER.md`, `docs/SESSION/PLAN-EXTENSION.md`, `docs/human-tests/P4b-release.md`. **Untouchable:** `src/transport.ts`, `src/sse.ts`, `src/discovery.ts`, `src/keys.ts`, `src/chat.ts`, `src/desktop.ts`, `src/store.ts`, unless a security finding needs it and the owner agrees; always `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SPIKE-FINDINGS.md`, the earlier run records, `test/guards.test.ts`, `test/support/pki.ts`, and everything in `../AssistantCabinetServer` and `../AssistantCabinetDesktop`.

## Done means

- Every task built and tested.
- The full suite, `npm run lint` and `npm run format` clean once at the end.
- The untouchable paths unchanged (`git diff --stat develop -- <them>` empty).
- The security report written.
- The human test played and its run record written.
- Decisions and lessons written.

## The end

After the owner's validation: the merge of `feat/p4b-release` into `develop`, then of `develop` into `main`, and the tag `v<version>` (all as commands for the owner, never run, no attribution). Then propose to the owner what comes after the release. The owner already chose the order P5a, P5b, then P5c (D-065, `docs/SESSION/PLAN-EXTENSION.md` section 4). The section "After the release" and `docs/AUDIT-FEATURES.md` section 5 hold the other candidates.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
