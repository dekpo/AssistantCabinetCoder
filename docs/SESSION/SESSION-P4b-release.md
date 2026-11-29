# Lot P4b: security review, release 1.0.0 and the full human test

> **Status of this file: planned on 29 November 2026 by the planning chat; to be aligned at the end of Lot P4a** (COMMON-RULES section 9). This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French; every file stays English. It replaces the goal of the paused `SESSION-X4-release-and-test.md` (kept as a record; its compatibility table and security notes are reused).
>
> **Read first:** `docs/VIBE-CODING-PRACTICES.md`, `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`, all of `docs/` (every decision, every lesson, every run record of `docs/human-tests/`), `docs/IDE-CONTRACT.md`, `docs/handoffs/SERVER.md`, and read-only the server's `docs/handoffs/CODER-EXTENSION.md` and its user guide's editor chapter (`git -C ../AssistantCabinetServer show develop:<path>`).

Branch: `feat/p4b-release`, from `develop` once `feat/p4a-reliability-and-models` is merged into it. Estimate: 6 hours of agent work, then the owner's full human test (about 45 minutes, on the Mac, and on the Windows PC if the owner wants). Version: the owner's choice, proposed **1.0.0**.

## Tasks

1. **Security review of the whole extension** (a written report in `docs/SECURITY.md`): the webview (CSP, nonce, `createElement` only, every message validated), the file rules of every tool (containment, symlinks, sizes, no write outside `WorkspaceEdit` after Accept), the key (secret storage only), the network (only the configured server; plain HTTP on a network address warned), the saved conversations (the user's storage only, file permissions), the supply chain (zero runtime dependency, pinned dev dependencies, `npm audit` of the dev tree). A finding is fixed here with its test, or written down with the owner's decision.
2. **The README as a user's guide**: install from the `.vsix`, connect (discovery on Mac, Windows and Linux, or the URL; HTTPS and the authority file; the key), the panel, the agent and its approvals, images, documents, roles, the tested range of code models and how an administrator installs another code model from Ollama's library (`sudo cabinet models pull <tag>`, its licence shown and accepted, the model kept for the editor: server D-120, extension D-035), why the desktop catalogue `cabinet-*` never appears in the panel, the limits, privacy, troubleshooting. A compatibility table: extension version, `ide_api`, the server versions and settings each feature needs (Mac 0.1.14 or newer, 0.1.15 or newer for the two families of D-120; Windows MSI 0.1.42 or newer; Linux when shipped).
3. **The leftovers of the editor-chat era**: the note of **Test Connection** about a model without tool calling on VS Code 1.143.1 (D-034 left it), and any text that still names the editor's own chat.
4. **The package**: `assistant-cabinet-coder-<version>.vsix`, its file list checked (no test, no source map unless decided, no fixture), its size, its SHA-256 written in the run record.
5. **The full human test** (`docs/human-tests/P4b-release.md`, about 45 minutes): install in a clean profile, connect, a plain chat, the three agent tasks with Accept, Reject and Undo, a stop, an image, a document, a role, a reload with the conversation kept, then the same on the Windows PC with Git Bash commands if the owner wants (MSI 0.1.42 or newer; the editor door was never tested on a Windows MSI before this lot, so check it first).
6. Decisions, lessons, `docs/ARCHITECTURE.md`, `docs/handoffs/SERVER.md` (the release and its compatibility table for the server's guide), `docs/SESSION/PLAN-EXTENSION.md`.

## The end

After the owner's validation: the merge of `feat/p4b-release` into `develop`, then of `develop` into `main`, and the tag `v<version>` (all as commands for the owner, no attribution). Then propose to the owner what comes after the release (`docs/SESSION/PLAN-EXTENSION.md`, section "After the release").

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
