# Handoff from the extension to the desktop project

Written by the extension project (`AssistantCabinetCoder`) for the desktop project (`AssistantCabinetDesktop`), which reads it read-only (`git -C ../AssistantCabinetCoder show <branch>:docs/handoffs/DESKTOP.md`). The extension never changes the desktop project; the desktop writes its answer in its own repository (for example a `docs/handoffs/CODER-EXTENSION.md`), and the owner carries a one-line message between the two chats, as with the server (extension D-032). Decisions of the extension behind this file: D-039 (the product vision) and **D-042** (the extension and the desktop application work together on documents).

## 1. Who asks, and why (29 November 2026)

Assistant Cabinet Coder is a VS Code extension: a coding agent in a chat panel, against the server's `/ide/v1` door, for developers. Its job is code, on large projects, with local models of small windows. The owner decided (D-039, D-042) that the extension does **not** read PDF, Word, Excel or PowerPoint files itself: when a user's request is about such a document, the extension uses the work the desktop application has already done (its text, OCR included, its structure, its tabular engine) and points the user to the desktop application, or to LibreOffice with the Assistant Cabinet extension, for the tasks they do well.

Today (extension 0.7.0) the extension only refuses such a file, with a sentence that names the desktop application. Its next step on documents is Lot P2e, "the desktop bridge", after two coding lots; nothing is asked of the desktop before its own planning allows it.

## 2. Rules the extension takes on (from the desktop's own rules)

- **The desktop application always has priority** (desktop `AGENTS.md`, owner instruction of 27 October 2026, written for the LibreOffice extension "and any other later"): the extension never stops, delays or alters what the desktop does; on a shared resource the desktop wins and the extension gets `busy` or is stopped.
- When the extension reads the desktop's index itself (way A below): read-only, a few milliseconds per read, never inside an open transaction, no busy wait (it gives up at once and says the desktop is busy), the columns and versions checked before use, the text used only when its `sha256` matches the file on disk.
- No telemetry; no network call but to the configured server; no document text in any log; nothing of the desktop's data written by the extension.
- The extension speaks HTTPS to the server already (`node:https`, the server's authority file).

## 3. What the extension needs (to be designed by the desktop project)

In order of value for a coding agent. For each: what the agent would ask, and what it needs back.

1. **Is this file known, and ready?** Given a file's absolute path: whether it is inside the desktop's folders, whether it is analysed, its `sha256` as analysed, its kind (text document, workbook), its page count, its reading quality (`origin` per page, OCR confidence), and the text version. This is what lets the extension tell "already in the index, ready to read" from "from outside: open it in the desktop application" (D-042 (1)).
2. **The document's outline.** Its sections (`doc_sections`: level, title, page range) and its card, so the agent reads a long document by section and by page range, as it reads a large source file by outline and line range.
3. **The text of a page range or a section,** as the desktop's cleaned Markdown (`doc_text`), bounded by a character count the extension gives (its model's window), with a flag when cut.
4. **A long document read the desktop's way.** The summaries the desktop already keeps (`whole_document_parts`), and, when none exist, either the desktop's own long reading (as `long.read.begin` does for LibreOffice) or the extension reading part by part itself.
5. **Workbooks:** the card (structure only, no cell) and **the deterministic engine's answers** (count, sum, mean, median, groups, filter, sort) with their provenance, or `NOT_DETERMINISTICALLY_ANSWERABLE`. This cannot be had by reading the index: it needs a verb of the application.
6. **Where to send the user.** For a task that the desktop or the LibreOffice extension does well (a question over many documents, filling a template, a chart, a cleaned table...), a short, stable list of what each can do, so the extension names the right tool instead of doing the task badly.

## 4. Three ways, all wanted (D-042 (8))

- **A. The index read directly** (`index.sqlite3`, with Node's built-in `node:sqlite`, read-only). It needs nothing from the desktop to start, but the tables are the application's own with no promise of stability (desktop `src/index_store.rs:330-333`). **Asked:** a small, versioned, read-only contract for the tables the extension may read (at least `documents`, `doc_text`, `doc_sections`, `document_cards`, `whole_document_parts`, `tabular_inventories`), with a schema version the extension checks, and any rule about locks the desktop wants readers to follow.
- **B. A channel for the extension,** as the plugin channel serves LibreOffice. Today `hello` requires `office_version` and the channel is shaped for LibreOffice. **Asked:** a client kind for the coding extension (or a second door), read-only verbs that cover section 3 (above all items 1, 2, 3 and 5), the same `busy` rule, a version the extension checks, and the desktop's own masking and audit kept on what leaves through it. How the extension finds the channel and proves itself (the HMAC challenge, the pairing) is the desktop's design.
- **C. The Markdown copy** the viewer can already write into the generated folder (`src/reference_text/command.rs`): a plain file the extension reads with `node:fs`. **Asked:** whether that folder's place and the file's name are stable enough for the extension to look there, read-only.

## 5. Questions to the desktop project

1. Which of A, B and C does the desktop project prefer to support first, and in which package?
2. For A: which tables, which columns, and which version marker; and is a reader that never waits (no busy timeout) safe for the application's Analyse, in rollback-journal mode?
3. For B: does a second client kind fit the channel's design (one request at a time, 30 per minute), and is the channel on by default once the user pairs the extension?
4. Masking: the desktop replaces identifier-like values before a document's text leaves the workstation. The owner's position (D-042 (6)): the text stays local, the server keeps nothing, HTTPS is available. Should the extension apply the desktop's masking to document text it sends to the server, and can the desktop give it (through B) rather than the extension copying the patterns?
5. Windows and macOS: are the index's path (`%LOCALAPPDATA%\com.assistantcabinetai.desktop\`, `~/Library/Application Support/com.assistantcabinetai.desktop/`) and the `settings.json` holding the folders stable to rely on?

## 6. When

Nothing is urgent: the extension's Lot P2e comes after its Lots P2c and P2d (navigation in large projects, memory and plan). The extension's prompt for P2e (`docs/SESSION/SESSION-P2e-desktop-bridge.md`) is aligned with the desktop's answer before it starts; without an answer, P2e builds way A alone, read-only, under the rules of section 2.

## 7. What the extension built (Lot P2e, extension 0.15.0, 4 December 2026)

No answer had come from the desktop project (its `develop` at `b77d0aa`), so the extension built **way A alone** (extension decision D-059). What the desktop project should know:

- **What is read, and how.** `index.sqlite3` in the application's local data folder (`com.assistantcabinetai.desktop`), opened with Node's `node:sqlite`, `readOnly: true` and no busy timeout; no transaction; one short statement at a time (pages 40 per statement); the connection closed after each lookup. Tables and columns, checked with `PRAGMA table_info` before any use: `documents` (`relative_path`, `sha256`, `unreadable_reason`), `doc_text` (`relative_path`, `sha256`, `text_version`, `page_number`, `origin`, `confidence`, `printed_label`, `markdown`; text version 1 only), `doc_sections` (`relative_path`, `position`, `level`, `title`, `first_page`, `last_page`; optional) and `tabular_inventories` (`relative_path`, `workbook_id`, `inventory_json`: sheets, `rowCount`, columns' `name`, `index`, `inferredType`, `unit` only, never a cell). `settings.json` (`workFolder`, `dataFolder`) in the configuration folder, only to explain a refusal. Nothing else is read; nothing is ever written.
- **How a document is found:** by the SHA-256 of the file's bytes (the desktop's own `documents.sha256` and `tabular_inventories.workbook_id`), so a copy of an analysed document inside a developer's project is read like the original; the desktop's key rule (`file_key.rs`) is followed only to say "outside the folders", "not analysed" or "changed since".
- **Priority:** a statement that meets the application's lock fails at once (`SQLITE_BUSY`, measured 0 ms) and the agent is told that the desktop application is busy and to try again later; the application's own 3-second wait can therefore meet at most one short statement of the extension. A test of the extension holds a real exclusive lock and checks that the reader gives way at once, writes nothing and leaves no journal beside the file.
- **What would break it:** a renamed or removed column of the four tables, another `text_version`, a change of `file_key.rs` or of the folders' setting names, or of the identifier `com.assistantcabinetai.desktop`. Each is refused by the extension with a sentence asking to update both programs, never guessed. **A versioned read contract (section 4, way A) is still asked**, so that the two projects change these together.
- **Still asked (unchanged):** questions 1 to 5 of section 5, above all way B (a channel for the coding extension) for the deterministic engine's answers on workbooks and the desktop's own masking, which way A cannot give; and whether the desktop's privacy file should mention that the coding extension reads document text from the index (the owner's choice, D-059 (3): not masked, sent only to the configured server).

## 8. The extension reads the desktop's language (since extension 0.16.0, written 6 December 2026, extension D-061 and D-064)

**Nothing is asked; please keep this in mind when you change your settings file.** Since version 0.16.0 the coding extension reads the field `locale` of the desktop application's `settings.json` (the same file it already reads for the analysed folders, in the application's local data folder `com.assistantcabinetai.desktop`), **read only**, at each message, to choose the language its models answer in: a tag starting with `fr` gives French, with `en` English, and anything else, a missing field or a file that cannot be read gives English. This follows the owner's rule for the suite (extension D-061): the desktop application is the user's central interface and the models answer in the language set there.

**What would break it silently:** renaming the field `locale`, moving it into a nested object, writing a value that is not a BCP 47 tag (`fr-FR`, `en`), or moving `settings.json`. The extension would not fail: its answers would come back in English without a word. If one of these changes is planned, please write it in this file's answer or in a note to the extension, so that both programs change together; a field for the language in the versioned read contract asked in section 4 (way A) would settle it for good.

**Still unanswered (unchanged since section 7):** the versioned read contract of way A and the channel of way B (section 5).

## 9. After the extension's audit: one small request, a versioned read contract (7 December 2026, extension D-065)

The extension's way A still reads your `develop` of 7 December 2026 (`67ff40c2`) correctly: the extension compared every table, column, text version, key rule and settings field it reads with your code, read only. Your new page origin `engine_error` (commit `bcfaa1dd`) is shown as an empty page with a note. Nothing in your project answers sections 5, 7 and 8 yet.

**We ask one thing now, and nothing else: a short, versioned read contract** for what the extension reads, kept in your repository (for example `docs/handoffs/CODER-EXTENSION.md`). It would hold:

1. **The four tables and their columns:**
   - `documents`: `relative_path`, `sha256`, `unreadable_reason`;
   - `doc_text`: `relative_path`, `sha256`, `text_version`, `page_number`, `origin`, `confidence`, `printed_label`, `markdown`;
   - `doc_sections`: `relative_path`, `position`, `level`, `title`, `first_page`, `last_page`;
   - `tabular_inventories`: `relative_path`, `workbook_id`, `inventory_json`, with `rowCount` and the columns' `name`, `index`, `inferredType`, `unit`.
2. **The closed list of `doc_text.origin` values.**
3. **The `settings.json` fields** `workFolder`, `dataFolder` and `locale`, and where they live.
4. **A version marker the extension can read**, for example `PRAGMA user_version` or a one-row table, raised on any change that would break a reader.
5. **Your rule for readers:** no WAL, the 3-second wait, a reader that never waits.

**One question:** will the masked Markdown copies of your 0.2.8 anonymisation programme have a stable place and name the extension could read (way C)?

**Way B**, a channel for the coding extension, stays wanted. It is not asked now.
