# Lot P2e: the desktop bridge

> **Status: a plan, written on 29 November 2026 during Lot P2b (decision D-042).** It is aligned at the end of Lot P2d (COMMON-RULES section 9) with the desktop project's answer to `docs/handoffs/DESKTOP.md`, the real branch, the test count and the version. This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French; every file stays English. Open with the task list, ask the open questions at once, measure before building (lesson 17).
>
> **Read first:** `docs/PRODUCT-VISION.md`, `docs/DECISIONS.md` (D-039, D-041, **D-042**), `docs/STUDY-LARGE-CODEBASES.md` section 1 (every fact about the desktop's index, with the desktop's file and line), `docs/handoffs/DESKTOP.md` (what the extension asked) and the desktop project's answer, `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`, `docs/LESSONS.md` (all), `docs/ARCHITECTURE.md`. In the desktop project (`../AssistantCabinetDesktop`, **read only, never changed**): its `AGENTS.md` (the priority rule), `docs/PRIVACY-AND-SECURITY.md`, `apps/desktop/src-tauri/src/reference_text/store.rs`, `src/index_store.rs`, `src/plugin/protocol.rs`.

Branch: `feat/p2e-desktop-bridge`, from `develop` once `feat/p2d-memory` is merged into it. Version **0.10.0** (to confirm at alignment). Estimate: 6 hours of agent work, then the owner's test (about 20 minutes), on a Mac where the desktop application is installed and has analysed a few test documents (a text PDF, a scan, a workbook), never the owner's real documents.

## What Lot P2c changed that this lot relies on (30 November 2026, D-043)

- **The tool list** is now seven (`read_file`, `list_files`, `search_text`, `propose_edit`, `find_files`, `outline`, `find_symbol`; `view_image` eighth), about 380 prompt tokens more than 0.7.0 at every step. A ninth tool costs again: prefer extending `read_file` and `outline` to a new tool (open question 3).
- **The outline's shape**, which a long document's sections can reuse: `navigation.OutlineEntry` (`name`, `kind`, `start`, `end`, `depth`), written by `tools.outlineResult` as one line per entry, `start-end kind name`, indented by depth, with a header that says where the answer came from and a footer that says to read a part with `read_file`, `start_line` and `end_line`. A document's sections could be `kind` `heading` with page ranges in place of lines, and a source of their own beside `language` and `text` (`navigation.Source`, logged `via=`).
- **PDF and office files** are still refused by `read_file` and `outline` (`desktop_document`) and skipped by `find_files`, `search_text` and `find_symbol`; `workspace.isDesktopDocument` names the test for modules whose every line the neutrality guard reads.
- **The walk** (`workspace.walkFiles`) honours `.gitignore`: a document under an ignored folder is not found by `find_files`; a path given by the user still is.

## Goal

When the user's request is about a PDF, office document or workbook, the agent uses what the desktop application already did, exactly and without disturbing it: it tells an indexed document from a file from outside, reads a long document by its sections and page ranges, gets workbook facts from the desktop's deterministic engine when the desktop offers it, and names the desktop application (or LibreOffice with the Assistant Cabinet extension) for the tasks they do well.

## Tasks (to confirm with the owner and the desktop's answer)

1. **Measure first:** a few bench tasks about documents of the test folder, on the code of `develop` (today: refused with `desktop_document`).
2. **Way A, the index read-only** (`node:sqlite`, `DatabaseSync` opened read-only): find the index per platform; check the tables, columns and version (refuse and say so when they differ); find the document by its path relative to the desktop's folders (from its `settings.json`); compare `sha256` with the file on disk; read the outline (`doc_sections`) and a page range of `doc_text`, bounded by the model's window (P2b's budget). **Priority to the desktop:** each read a few milliseconds, no open transaction, no busy wait: when the file is busy, the tool answers that the desktop application is working and to try again.
3. **Indexed or outside** (D-042 (1)): a file outside the desktop's folders, never analysed, or changed since (`sha256` differs) gets a result that names the desktop application and what to do there. Found in P2b's human test: with the refusal of 0.7.0, `gpt-oss:20b` told the user to open the PDF "in a PDF viewer" instead of naming the desktop application; the new wording is measured on the bench until the model passes it on.
4. **Workbooks:** the card from `tabular_inventories` (structure only); facts and values from the deterministic engine only through the desktop's channel when it exists (way B); otherwise the agent names the desktop application.
5. **Ways B and C** as far as the desktop's answer allows (a channel for the extension; the Markdown copy read-only, with a named exception to the workspace path rules).
6. **Where to send the user:** a short list of what the desktop application and the LibreOffice extension do well, in the tool results or the system prompt (neutrality guard: no profession, no organisation, no product name in model-facing text, see D-041 (4)).
7. Tests (a temporary SQLite index built by the test with the desktop's real table shapes; no real index ever read by a test), the privacy guards (no document text, path or title in a log), README, `docs/ARCHITECTURE.md`, decisions, lessons, `docs/human-tests/P2e-desktop-bridge.md`, `docs/handoffs/DESKTOP.md` (the run record), then align the next prompt.

## Open questions (ask at the start, recommended option first)

1. **`node:sqlite` and the lowest VS Code version.** `package.json` says `^1.140.0`; `node:sqlite` is checked on 1.148 (Node 24.22.1) only. Recommended: check the Node version of 1.140, and raise the minimum if needed (an owner's choice).
2. **Masking of identifiers** in document text sent to the server (D-042 (6)). Recommended: follow the desktop project's answer to `docs/handoffs/DESKTOP.md` question 4; through the channel, the desktop's own masking.
3. **A new tool or an extended `read_file`?** Recommended: decide with the bench (few tools help small models, P2c's finding).

## Files this lot may change or create

To list at alignment (the modules `workspace`, `tools`, `session`, a new pure module for the desktop index, the adapter `extension`, `src/messages.ts`, tests, docs). **Untouchable:** as in P2c, plus everything in `../AssistantCabinetDesktop`.

## Server and desktop

Nothing from the server. The desktop application is only read: never written, never restarted, its index never opened for writing; its analysis may run during the test and must not be slowed (the owner checks it in the desktop's own window).

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
