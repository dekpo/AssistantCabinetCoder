# Lot P2c: finding one's way in a large project

> **Status: written on 29 November 2026 at the end of Lot P2b** (decisions D-039, D-040, D-041). This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French; every file stays English. Open with the task list, ask the open questions at once (with the search for pinned values of lessons 30 and 33 done first), measure before building (lesson 17).
>
> **Read first:** `docs/PRODUCT-VISION.md` (the owner's vision: code first, rival the large vendors' tools), `docs/STUDY-LARGE-CODEBASES.md` (the techniques, ranked, with sources), `docs/VIBE-CODING-PRACTICES.md`, `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`, `docs/DECISIONS.md` (D-030, D-034, D-039 to D-042 at least), `docs/LESSONS.md` (all, lessons 35 and 36 above all: every command asked of the owner is written in full in that very message), `docs/ARCHITECTURE.md` (section "The window budget of the agent loop"), the run record of `docs/human-tests/P2b-context.md`.

Branch: `feat/p2c-navigation`, from `develop` once `feat/p2b-context` is merged into it (check `git log --oneline -3 develop`; if the merge is missing, stop and tell the owner). Base of every `git diff --stat`: `develop`. Version **0.8.0** (from 0.7.0). Baseline: the final count of P2b (472 tests after its build; read the run record for the count after its human test). Estimate: 6 hours of agent work, then the owner's test (about 20 minutes).

## Goal

On a project of thousands of files and files of thousands of lines, the agent finds the right place quickly with few tokens, as the leading assistants do with agentic search (`docs/STUDY-LARGE-CODEBASES.md` sections 2 and 6, ranks 4 to 8): see a large file's shape before reading it, find files by pattern, jump to a definition and its references, search precisely.

**Not in this lot: documents.** PDF, office files and workbooks go through the desktop application (D-042); that is Lot P2e, "the desktop bridge" (`docs/SESSION/SESSION-P2e-desktop-bridge.md`, a plan), whose request to the desktop project is `docs/handoffs/DESKTOP.md`. Two things of P2c serve it later and are designed with it in mind: the outline-then-range way of reading (P2e reads a long document by its sections and page ranges the same way) and keeping the tool list short. `find_files` and `search_text` keep skipping office files (P2b).

## Tasks (to confirm with the owner; ranks of the study)

1. **Measure first** with `test/bench/context-bench.ts` (P2b): add tasks that need navigation in a large file and across files, run them on the code of `develop` against the Mac's `gpt-oss:20b` (the owner's go first: it loads a model on the shared server) and again at the end.
2. **`outline`** of a file (rank 4): the symbols with their line ranges from `vscode.executeDocumentSymbolProvider` (through the adapter `extension`, like `editorWorkspace`), with a plain fallback when no language extension answers (for example lines that start a function or a class in common languages); the tool's text tells the model to read by range next.
3. **`find_files`** by glob pattern (rank 6): `vscode.workspace.findFiles` honours `files.exclude` only, so the extension reads `.gitignore` itself (a small parser in a pure module, tested); at most 100 paths, truncation said.
4. **Definitions and references** (rank 5): `vscode.executeWorkspaceSymbolProvider`, `vscode.executeDefinitionProvider`, `vscode.executeReferenceProvider`, bounded, paths relative to the project; what to do when the language server is not ready.
5. **A finer `search_text`** (rank 7): an optional regular expression (time-bounded, safe against catastrophic patterns), a files-only mode, context lines, paging; results that say how to narrow. Still in Node (D-040 (6): no ripgrep).
6. **Few tools for small models** (rank 8): keep the tool list short and the descriptions brief; decide with the bench whether the new tools replace or join the four; the system prompt (pinned at 528 characters by `test/tools.test.ts`) and `TOOL_NAMES` (pinned) change only with named exceptions approved by the owner.
7. Tests (the neutrality guard reads every new model-facing text), version 0.8.0, README, `docs/ARCHITECTURE.md`, decisions, lessons, `docs/human-tests/P2c-navigation.md`, `docs/handoffs/SERVER.md` (the measures), then write the prompt of P2d (memory and plan, D-040 (3)) and note in `SESSION-P2e-desktop-bridge.md` anything P2c changed that it relies on (the tool list, the outline's shape).

## Open questions (ask at the start, recommended option first)

1. **Do the new tools join the four or replace some?** Recommended: decide from the bench (a short list helps small models; `list_files` may give way to `find_files`).
2. **The language servers' answers depend on installed extensions** (TypeScript and JavaScript are built in; Python needs the Python extension). Recommended: use them when they answer, fall back to plain text rules otherwise, and say which in the tool's result.

## Files this lot may change or create

As P2b (`docs/SESSION/SESSION-P2b-context.md`), plus `src/extension.ts` for the editor side of the new tools. **Untouchable:** `src/transport.ts`, `src/sse.ts`, `src/discovery.ts`, `src/platform.ts`, `src/keys.ts`, `src/chat.ts`, `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SPIKE-FINDINGS.md`, the earlier run records, `test/guards.test.ts`, `test/support/pki.ts`.

## Server

Nothing new is needed from the server: no setting, no restart. The bench and the human test load `gpt-oss:20b` on the shared Mac server: warn the owner first (COMMON-RULES section 7).

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
