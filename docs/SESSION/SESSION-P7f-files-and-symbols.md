# Lot P7f: delete and move files, rename a symbol, with the undo

> **Ready to launch once P8a is merged into `develop`** (the order of D-090). It waits for no other project. Written on 17 December 2026 (D-083). P8a's report must count a file deleted or moved as a change. After it: `SESSION-P8b-skills-by-the-model.md`.

Branch: `feat/p7f-files-and-symbols`, from `develop`. Version: the next minor one. Estimate: 6 hours, and 15 minutes of test.

## Goal and why

Today the agent deletes or moves a file only with a command, which **Undo** and **Rewind** do not put back. A rename across files is a series of edits that a small model gets wrong. The editor knows how to do both.

It was not built in the night of 16 December on purpose: it changes what Undo and Rewind rest on, and a mistake there loses the user's work.

## Facts read in the code (17 December 2026)

- `modes.AppliedEdit` has two kinds, `create` and `edit`; `planUndo` answers `replace` or `delete`; `SavedEdit` adds the place of the call. The digests before and after decide whether a file may be touched again.
- The checkpoint file has its own format number (`history.CHECKPOINT_FORMAT` 1) and bounds: 1 000 000 characters for an edit, 20 000 000 for a conversation (D-058).
- `SessionWorkspace.applyProposal` and `revertEdit` (`src/extension.ts`) use `WorkspaceEdit`, which also has `deleteFile` and `renameFile`.
- `changes.fileChanges` and `textBefore` walk the edits to count lines: they must learn the new kinds.
- **From P8a (0.33.0, D-092):** `src/report.ts` says under an answer what was checked after its last change. A change is `isChange`: an accepted `propose_edit` that was not undone (`UNDONE_NOTE`), and `files` counts the distinct `path`s. The three new tools must be changes there too (a move counts its two paths as one file), each with a test in `test/report.test.ts` (an edit, then a move, then tests: passed; tests, then a delete: checked before the last change only). `report.ts` imports nothing but the types of `conversation` (lesson 120). Next free: decision D-093, lesson 124, bench task 35.
- VS Code gives a rename of a symbol by the command `vscode.executeDocumentRenameProvider` (a `WorkspaceEdit`, not applied). Check it in the pinned `@types/vscode` and in the real editor first.

## Tasks

1. **The records first, with their tests, before any tool:** the kinds `delete` (the whole text is kept, within the bound) and `move` (from, to). Their undo: create again only if nothing is there; move back only if the file has not changed and its old place is free. The rewind crosses a chain (edit, move, edit, delete) in the right order. An older extension that reads the file must not lose the rest: raise the format or leave the new records out, and say which.
2. **`delete_file`** (`path`): a file only, never a folder, never one that the safety check refuses; text of at most 1 000 000 characters, otherwise the card says that it cannot be undone. It asks in **every** mode, Auto included.
3. **`move_file`** (`path`, `to`): the target must not exist. Manual asks; Accept edits and Auto do it at once inside the project. The result reminds the model that the uses of the old path are not changed, or applies the editor's own update if it offers one.
4. **`rename_symbol`** (`path`, `line`, `name`, `new_name`): the editor's own edit, shown as one review for all its files (`changes`), applied whole or not at all, recorded as one edit for each file. Without a language service: a refusal that names `search_text`.
5. The cards, the modes, Plan (none of the three), the role word `edit`, the log codes, the line of the changed files.
6. README (it says "The agent cannot delete, rename or move a file"), decision, lessons, human test.

## The measure

On the bench, `coder-medium`, five times each: "rename the function `x` everywhere" on a project of ten files, with and without `rename_symbol`; "remove the unused file".

## To decide with the owner at the start

1. Delete asks in Auto too (recommended).
2. A moved file in Accept edits: at once, with its Undo (recommended).

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
