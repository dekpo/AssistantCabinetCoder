# Lot P6c: the desktop's deterministic engine on spreadsheet files

> **Ready to launch once P6b is merged into `develop`.** Aligned on 16 December 2026 at the end of P6b (D-081). It needs the desktop application with its channel on: 0.2.8, or the development build (see below). The contract is `../AssistantCabinetDesktop/docs/handoffs/CODER-EXTENSION.md` sections 9 and 10 (read only); it wins over this file. New chat tab, on the owner's Windows PC, the owner addressed in French, files in English.

Branch: `feat/p6c-spreadsheets`, from `develop` with P6b merged. Version **0.30.0**. Estimate: 6 hours for the figures; the other treatments may ask for a second lot. **Baseline on this PC:** 1 711 tests, 1 702 passed, 8 skipped with their reason, 1 failed: the contract guard, because the server's clone is behind (D-080). Any other failure is new.

## Goal and why

A language model that adds up a column makes mistakes. The desktop application has an engine that computes without a model and says where each figure comes from, or that it cannot answer. The owner wants the extension to reach it for every treatment it can do on spreadsheet files (D-042, D-077).

Today (P2e) the extension reads only a workbook's structure from the desktop's index: sheets, columns, row counts, never a cell.

## What the desktop built for us: `table.compute` (its section 9.3, 15 December 2026)

- **No model is ever asked**, by the application or its server. It answers with a figure and its source, or says why not. Nothing is written.
- **It takes a question in words, not an operation.** At most 2 000 characters, **in the `language` of the `hello` reply**, with the file's own column names and **without the file's name**, for example « Total de Débit par Catégorie ». An English question to a French application is not computed. The desktop refused a structured form for now: if our measure shows that the models word it badly, send it the sentences.
- **The file:** `path` and `sha256` (64 lowercase hexadecimal characters), always both. Outside the user's two folders, a file is computed **only when the folders hold the same bytes**: a copy inside a project works, an unknown file answers `document_not_in_folders`. `sheet` is optional, an exact name.
- **`computed`:** `file`, `sheet`, `kind`, `table` (at most 50 rows and 64 columns, figures as text with a point), `result_rows`, `truncated`, `filters`, `rows_counted`, and when present `unit`, `total_rows_left_out`, `hidden_rows_counted`, `cells_left_out`. Computed columns are named by codes (`sum(Amount)`, `mean(Amount)`, `count`, `share_percent`).
- **Two more kinds, read on 15 December 2026 (its section 9.3 at `c10b395`), to read again at the start:** `calculation` (a difference, a sum, a ratio or a percentage between two figures, with `not_computed`, `not_understood` and `unreadable_cells`) and `arithmetic` (no `sheet` and no `rows_counted`: there is no source to name, and the result must say so).
- **`not_computable`:** a `reason`, with `candidates` or `sheets` and their columns. `column_not_found`, `value_not_found`, `which_column`, `ambiguous_sheet_name`: ask again **once** with the names given. `not_recognised`: simpler words, the application's language. `needs_model`: not a calculation. `rows_disabled`: the user keeps the rows on the computer; totals still work. `one_workbook_only`, `shown_in_the_application`, `workbook_unreadable`. The list is not closed: an unknown reason is "not computed".
- **Codes of a failure:** `document_not_in_folders` (put it in the Data folder, then Analyse), `document_unknown` (Analyse), `document_changed` (Analyse again), `busy` (never again in a loop; at most one new try, on the user's action), `licence_required`, `invalid_message` (our defect).
- **Offered only** when the capability `table_compute` is in the `hello` reply.
- **Measured by the desktop on the owner's PC:** 1.6 s then 0.9 s for a workbook of 38 rows; 5.7 s then 1.3 to 4.1 s for a CSV of 52 040 rows found by its SHA-256.

## What P6b leaves to this lot (D-081)

- **The client is there:** `src/channel.ts`. `openChannel({places, platform, extensionVersion, readText})` gives a `Channel`: `hello` (`language`, `capabilities`), `request("table.compute", payload)` whose `reply` resolves with the payload or throws a `ChannelError` with its `code`, and `close()`. `TabsHost.openChannel` is wired by `extension`. One connection for one use, closed at its end. `node:net` stays in that module alone.
- **`hello.language` is the language of the interface**, and it is the one that the question must be written in. It is not the language of the voice.
- **The scripted application** `test/support/fake-desktop.ts` answers `not_supported` to `table.compute`: add its script there.
- **The sentences** of the channel's failures in `messages.describeDictation` speak of dictation and of the microphone. Do not reuse them for a figure: share what is common, word the rest.
- **`licence_required`:** the sentence names the Workstation licence (a server's licence does not cover it). Never received from the real application: a development build does not give it.
- **Dictation and a calculation may ask at the same time:** two connections. Check what the application answers (`busy`) and say it.
- **The development build on this PC** (its section 10): the owner closes the installed application, then in Git Bash `cd /c/Users/elise/Documents/CURSOR/AssistantCabinetDesktop/apps/desktop && pnpm tauri dev`, and the channel is switched on in "Settings" > "Extensions". It works on the owner's real settings and index: nothing is written there. The 0.2.8 installer was planned for 20 December 2026, not guaranteed.
- **First task, agreed by the owner on 16 December 2026, not to ask again:** the shortcut New Conversation (Ctrl+N, off by default) does not work after a click in the panel. In `package.json`, replace `focusedView == assistantCabinetCoder.chat` by `assistantCabinetCoder.panelFocused` in its condition, and the same text in `test/editorcontext.test.ts` (that line only). Try it with a real key in the real editor (lesson 101).
- **A walk in the real editor:** lessons 101 to 103.

## Order

1. **Read and compute** (this lot): one tool of the agent, in every mode, read only: the file, the question, the sheet; the figure, its source and the refusals in the result.
2. **Treatments that write** (cleaning, joining, comparing, charts): the `plan.*` verbs are **closed** to us. Not decided: a later lot, the owner to ask first, then the desktop project.

## Tasks

1. The tool's definition: short, since a small window pays for each word. It must say: the language of the question, the column names as the file writes them, no file name in the question, one question for one calculation, and never compute or complete a figure from the rows when `truncated` is true.
2. The tool, its card in the thread (the figure, then the file, the sheet, the filters, the rows counted; the cut is said), its place in the modes and in the roles (the word `read`).
3. The instruction: for a figure from a spreadsheet, the engine and never a calculation by the model; when it cannot be computed, say so and never guess. Measured on `coder-medium`, with and without the tool, on invented workbooks whose right answers are known, with the question written in the application's language.
4. `read_file` on a workbook (`tools.workbookResult`) tells the user to ask the desktop application: it names the new tool instead, when it is offered.
5. A file that the desktop has not analysed, or changed since: said, with what to do.
6. Documents, the human test, the next prompts. **On the owner's PC:** « Total de Débit » on `compta-depenses-2026-01-site-4.ods` of their Data folder is **21 825.30** (the bridge of P2e found this workbook in the index on 15 December 2026).

## Settled, not to ask again

- **What the model may see** (the owner, the desktop's C-1433): the figure, the group names and at most 50 rows.
- **CSV and workbooks of a project:** by the same bytes in the user's folders, or the sentence that says to copy the file into the Data folder and to press Analyse.

## To decide with the owner at the start

Whether the treatments that write get a lot before the release (recommended: no, after it).

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
