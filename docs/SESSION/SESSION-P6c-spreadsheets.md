# Lot P6c: the desktop's deterministic engine on spreadsheet files

> **A plan, written on 15 December 2026 (D-077); aligned at the end of P6b**, whose channel client it reuses. Not launched before the desktop project has answered `docs/handoffs/DESKTOP.md` section 12. New chat tab, the owner addressed in French, files in English.

Branch: `feat/p6c-spreadsheets`, from `develop` with P6b merged. Version **0.30.0**. Estimate: 6 hours for the figures; the other treatments may ask for a second lot.

## Goal and why

A language model that adds up a column makes mistakes. The desktop application has an engine that computes without a model and says where each figure comes from, or that it cannot answer. The owner wants the extension to reach it for every treatment it can do on spreadsheet files (D-042, D-077).

Today (P2e) the extension reads only a workbook's structure from the desktop's index: sheets, columns, row counts, never a cell.

## What exists (read in the desktop's code, `02214923`, nothing was run)

- The engine (`src/tabular/`): counts, sums, statistics, groups, filters, joins, comparison of two tables, cleaning, quality checks, formula checks, charts, export.
- The channel reaches part of it, for LibreOffice: `question.ask` (a question in words, about an analysed workbook given by its path, or a copy of cells sent before), the `plan.*` verbs (a change proposed, previewed, approved, written in a new file), `formula.check`.
- **Missing for us:** a verb that takes an exact operation and answers with the figure or a refusal, with no model in between. It is asked in section 12.

## Order proposed

1. **Read and compute** (this lot): one tool of the agent, with an exact operation (sheet, column, filter, group), the figure, its source and the refusals in the result. Bounded like every result.
2. **Treatments that write** (cleaning, joining, comparing, charts): always into a new file, always behind a click, through the desktop's own preview and approval. A second lot if needed.

## Tasks

1. The operations offered by the desktop, read in its answer, and the tool's definition: short, since a small window pays for each word.
2. The tool, its card in the thread, its place in the modes (Plan reads only) and in the roles.
3. The instruction: for a figure from a spreadsheet, the engine and never a calculation by the model. Measured on `coder-medium`, with and without the tool, on invented workbooks whose right answers are known.
4. A file that the desktop has not analysed, or changed since: said, with what to do.
5. Documents, the human test, the next prompts.

## To decide with the owner at the start

1. **CSV files of a developer's project** are outside the desktop's folders, so the desktop does not know them. Recommended: ask the desktop to accept a file by its path for one question; otherwise the user copies it into the Documents or Data folder.
2. **What the model may see:** the figure and its source only (recommended), or rows as well, within the desktop's own setting for rows.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
