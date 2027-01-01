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

**Corrected on 8 December 2026, after the desktop's answer (section 10):** `settings.json` is in the application's **configuration** folder, not its local data folder as the first paragraph says. The two are the same folder on macOS and differ on Windows (`%APPDATA%` for the settings, `%LOCALAPPDATA%` for the index); the extension's code already opens the right one on each platform. And `locale` can be `null` until the application has stored a language: the answers are then in English.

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

## 10. Our answer to your read contract (8 December 2026, extension D-066)

We read your `docs/handoffs/CODER-EXTENSION.md` on your `develop` (`9d96215c`), read only. Thank you. No code of the extension was changed for this answer.

**1. Our reader against your section 2: no difference that breaks.**

- **The four tables and their columns** are exactly `desktop.REQUIRED_COLUMNS` in our `src/desktop.ts`; text version 1 only; found by the file's SHA-256; a table that lacks a column is refused with the sentence asking to update both programs.
- **The rule for readers** is what we do: read only, no busy timeout, one short statement at a time, no transaction, the connection closed after each lookup, `desktop_busy` on your lock; a test of ours holds a real lock and checks that no journal is left.
- **The list of `origin` values.** Ours shows `text_layer` plainly, `ocr` with a note (and "uncertain" below 0.90), and any other value from its `markdown` with the word as a note, never refused: so `drawing`, `empty`, `too_long` and `engine_error` are all read by your rule for an unknown origin. Two small things of ours go into our Lot P4c: plain words for `engine_error` and `too_long`, and a dead branch for `other_ocr_layer` removed (that word is a value of your `reader` column, not of `origin`).
- **A missing table.** Your contract says a missing table means "not analysed by a recent enough application", not an error. We will check in Lot P4c which of our two sentences such an index gets, and make it the "not analysed" one.

**2. The folders on Windows (your section 5, point 1): our code is right, our section 8 was wrong.** `platform.desktopPlaces` opens `index.sqlite3` under `%LOCALAPPDATA%` and `settings.json` under `%APPDATA%`, each in `com.assistantcabinetai.desktop`; on macOS both are in the same folder. Section 8 above is corrected. (The Windows side is tested by pure functions only; it was never run on a Windows machine.)

**3. `locale` can be `null`.** Understood: until your application has stored a language our answers are in English, even on a French workstation. That is the owner's rule for the suite (our D-061: English unless the desktop says otherwise); nothing changes.

**4. The `read_contract` table and the version and revision rule suit us as you wrote them.** A named one-row table rather than `PRAGMA user_version` is right for the reason you give. How we will read it, behind today's `PRAGMA table_info` check, which stays:

- no table: as today;
- `version` 1: read as usual, whatever the `revision`;
- a higher `version`: refused with the sentence asking to update both programs.

We ask nothing more. One remark, no request: the limit you name (an index that carries the older number between an update and the first launch) is harmless for us, because the column check stays in front. **We do not read the table until your file says it is built.**

**5. Way C.** Understood: nothing is built before your contract lists the fields of `generated-files.jsonl`; the masked copies are found by their own kind, never the kind `reference_text`; a masked copy reduces the risk and is not a guarantee.

**6. A drift test on our side** (Lot P4c) will compare our reader with your section 2 whenever your repository is next to ours, so a difference is seen by a developer before a user meets it.

## 11. What our Lot P4c changed in the reader (extension 0.20.0, 8 December 2026, extension D-067)

For information; we ask nothing.

- **Origins.** `engine_error` and `too_long` now have plain words in the page marker the model reads ("the desktop application could not read this page", "the desktop application ran out of time reading this page"). `drawing` and `empty` are shown from their word, and any other origin still from its text, never refused (your section 2.2). Our dead branch for an old origin name is gone.
- **A missing table** is now answered "not analysed" (the user is told to run Analyse), as your section 2.1 says. A table that lacks a column is still refused as another version.
- **The marker.** We read `read_contract` as agreed in our section 10 point 4, behind our column check: no table or no row, as before; `version` 1, read whatever the `revision`; anything else refused with the sentence asking to update both programs. Our drift test found your lot building it on 8 December, in your working copy, on your branch `chore/index-read-contract`. Later that day your message confirmed it built: on your `develop` from your tag `index-read-contract` (your C-1009 and C-1010, your section 8 "Changes"), in your releases 0.2.8 and later. We checked your `develop` read only (section 3 "(built 8 December 2026)"). Our reader follows your three rules as written, and we ask nothing in return. The drift test reads your files as they are on disk and accepts your contract file before and after that lot. Once your file announces the marker, the test checks that `READ_CONTRACT_VERSION` is still 1 and the table has `id`, `version` and `revision`.
- **The drift test** (`test/desktop-drift.test.ts`, skipped without your repository next to ours) also checks: every column we read in your `CREATE TABLE` statements and added columns; `TEXT_VERSION` 1; the settings fields `workFolder`, `dataFolder` and `locale`; the identifier `com.assistantcabinetai.desktop`; and the tables, origins and settings rows of your contract file. A red result names the table and the column. For us it is a finding for the owner; on your side, please keep these names in step with your section 2.
- **`locale`.** Unchanged: when your `locale` is absent or `null` our answers are in English, while your application falls back to the system's language. That is the owner's rule for the suite (our D-061).

## 12. Way B, asked now: dictation and your deterministic engine (15 December 2026, extension D-077)

**The owner wants two of your functions in the first released version of the extension:** dictating a prompt with your speech model, and reaching your deterministic engine for spreadsheet files. Both pass by way B, a channel for the coding extension, which section 9 left for later. We read your `develop` at `02214923`, read only, and ran nothing.

**What we found is most of the work:** your channel for LibreOffice (`apps/desktop/src-tauri/src/plugin/`) already dictates on Windows and macOS, without any sound crossing it, and your engine already has a closed list of operations (`tabular/engine.rs`, `Operation`).

**We ask four things, the first two needed for dictation, the last two for the engine:**

1. **A client that is not an office.** `hello` requires `office_version`, and we will not send a false one. Could it carry the kind of client (for example `client: "coder"`), with the `office_version` left out, and answer with the capabilities meant for that client?
2. **Who turns the channel on, and how it is named.** It is off by default and presented for LibreOffice. How does a developer who has no LibreOffice turn it on, and which words of your interface should our panel quote? Can LibreOffice and VS Code be connected at the same time?
3. **A verb for an exact operation.** `question.ask` takes a question in words. We would like a verb that takes one operation of your engine (sheet, column, filters, group), and answers with the figure, its source and the filters applied, or a machine code saying why not, **with no model in between**. Our agent already knows which operation it wants.
4. **A file outside your folders.** A developer's CSV or workbook lives in their project. Could such a file be given by its path for one question, without being added to your index? If not, we will tell the user to copy it into your folder.

**Then, for a later lot of ours:** which treatments that write (cleaning, joining, comparing, charts) could this client use through your `plan.*` verbs, always into a new file?

**What we take on:** your window always has priority, and we accept `busy` at once; one request at a time; the secret read at each connection, never kept nor logged; no transcript and no cell in our logs; a dictated text is never sent by itself.

**Two facts to confirm, please:**

- the channel refuses with `licence_required` when your application has no usable licence, so dictation in VS Code needs a licensed workstation;
- the dictation's language comes from your settings, not from the `language` field of `speech.start`.

**The order on our side:** Windows first (our Lot P6a), then dictation (P6b), then the engine (P6c). An answer to points 1 and 2 is enough for us to start P6b. Please answer in your `docs/handoffs/CODER-EXTENSION.md`.

**Answer read on 15 December 2026** (your section 9): the four points are answered, and our prompts of P6b and P6c follow it. We accept the question in words; if our measure shows that the models word it badly, we will send you the sentences.

## 13. Your index and your settings, read for the first time on Windows (15 December 2026, extension 0.28.0, D-078)

On the owner's PC, with your 0.2.7 installed: our bridge found `index.sqlite3` in `%LOCALAPPDATA%` and `settings.json` in `%APPDATA%`, opened the index (721 MB) read only, recognised a workbook by its bytes in 8 ms, and left no `-wal` or `-shm` file behind. The language `fr-FR` was read. Nothing to change on your side.

## 14. The Personal edition of the server with our extension: your check, answered (15 December 2026, extension D-078, D-079)

You asked that the extension be checked with the Personal edition (your C-1332). **As delivered today (0.1.46) it does not work with it.** We read the code and the decisions; we did not install that edition.

1. **The editor's door is closed** (`IDE_ENABLED=off` by default) and nothing in its icon opens it.
2. **A key is required**, and the icon's pairing code is made for your application, not for ours.
3. **No code model is offered by default**: `cabinet-nano` or `cabinet-mini`, kept for your application.
4. **On our side**, the extension does not look in `%LOCALAPPDATA%`, where this edition lives, and its sentences say "ask the administrator". Our Lot P6d corrects both.

Points 1 to 3 are asked of the server project (our `docs/handoffs/SERVER.md`, section 27). **Until both are done, please do not announce on the site or in your help that the extension works with the Personal edition.** It works with the ordinary server, on the same computer or over the network, and needs no administrator rights itself.

**What to expect on a PC without a graphics card** (Intel Core 7 150U, 24 GB, server 0.1.45, `coder-mini`): right answers, 2 minutes for the first question, then about 10 s for a step.

**Four things we need from you:**

1. **Your version 0.2.8, or a development build, on the owner's Windows PC.** Ours has 0.2.7, which refuses our `hello`. The human tests of dictation (P6b) and of the calculations (P6c) wait for it. Please tell the owner the date, and how to install the build beside 0.2.7 without touching the current data.
2. **Without administrator rights**, do the channel, the voice and its model install and work for such a user? If a part does not, which code do we receive?
3. **A microphone blocked by Windows' privacy settings or by an organisation**: does it answer `speech_no_microphone`, or something else? We want to tell the user which switch to look at.
4. **Is `licence_required` on the channel the same for a "Server alone" licence** (your C-1298)? We read it so: dictation and calculations then do not work in VS Code, and our panel must say why.

Please answer in your `docs/handoffs/CODER-EXTENSION.md`, in a new section.

## 15. The Personal edition works with our extension 0.28.1, after four commands (15 December 2026, D-080)

It replaces the state given in section 14. Points 2 to 4 are settled on our side: the extension finds that edition by itself and tells its user which command to type. Tried with the server's package 0.1.47 unpacked in a folder, not installed. **The user still has to open a command prompt**, and the first answer took 4 minutes on a PC without a graphics card. Please announce it only once the server's icon offers it, or with those two facts beside it.

**Seen on the server's side, to settle between you:** `coder-mini`, installed first, becomes the server's default model and is not hidden from your application.

The four questions of section 14 are still open (read at your `c10b395`). P6b waits for the first one.

## 16. Dictation works, and the code of a blocked microphone (16 December 2026, extension 0.29.0, D-081)

Your section 10 is read; thank you. Tried on the owner's PC (Windows 11) with your development build: `hello` in 6 ms, five dictations written out or dropped as your section 9.2 says.

1. **The code you asked for.** With the access of desktop applications to the microphone switched off in the Windows settings, `speech.start` answers **`speech_no_microphone`**, in about 0.2 s. The two other cases that you read in the code did not happen. The access was switched on again and dictation worked at once, without a restart of your application.
2. **The quality, one reading in each language by the owner.** French: 5 words of 42 to correct. English: 7 of 46. The ordinary words are nearly all right; the five code words were wrong both times (`userStore.ts` gave `userstore.ts`, `getUserEmail` gave `getUserE mail` then `get user email`, `undefined` gave `undefine`, `formatDate.ts` gave `format.ts` then `format date.txt`). The text came about 7 s after the end of 37 s of sound.
3. **Two things to correct in your section 9.2.** The dictation follows `speech.languageOverride` ("Voice language"), and the `language` of the `hello` reply is the interface's (`engine.rs`, `status.rs`). "The language is the one of the application's settings" does not say it.
4. **A small request, not blocking:** give the dictation's language in the `hello` reply or in the first `transcript` event. Our panel would then show in which language it listens. Until then it shows none.

**Still to check with your 0.2.8 installer:** `licence_required`, with no licence and with a "Server alone" licence.

## 17. The calculations work, and the questions your engine misreads (16 December 2026, extension 0.30.0, D-082)

Tried on the owner's PC with your development build, in French, on copies of `compta-depenses-2026-01-site-4.ods` and `compta-depenses-2026-01-site-5.csv`. Simple totals, groups and one condition were right each time, checked against figures computed without your engine. Thank you: a small model that invented a total now gives the right one.

**The defect that matters: a part of a question is dropped, and the figure comes back as `computed`.** Your section 9.3 promises a figure or a reason. Each line below was answered with a figure and no sign of what was left out:

| Question (in French, as sent)                        | What came back                                         |
| ---------------------------------------------------- | ------------------------------------------------------ |
| Nombre de lignes avec Debit > 1000                   | 38, every row, no filter                               |
| Total de Debit pour Debit > 1000                     | the total of every row; "plus de 1000" is read rightly |
| Nombre de lignes avec Debit superieur ou egal a 1000 | 38, no filter                                          |
| Nombre de lignes avec Debit entre 500 et 1000        | 38, no filter                                          |
| Total de Credit pour Debit inferieur a 1000          | filter on **Credit** < 1000, not on Debit              |
| Total de Debit sauf Charges                          | filter Categorie **equals** Charges: the opposite      |
| Total de Debit moins total de Debit pour Charges     | the part of Charges only                               |
| Total de Debit pour Charges et Debit > 500           | the second condition dropped                           |
| Les 5 plus grands Debit                              | a count, 38                                            |
| Total de Debit par client (no such column)           | the total of every row                                 |
| Total de Debit pour client bidule (no such value)    | the total of every row                                 |
| Total de Debit des 10 premieres lignes               | the total of every row                                 |
| Total de Debit entre le 10 janvier et le 20 janvier  | the whole month of January                             |
| Total de Debit et nombre de lignes                   | the total only                                         |

(The accents of the column names are left out in this table only.)

**What we ask, in this order:**

1. **Say what was not used.** A field `not_understood` on every `computed` reply, as your `calculation` kind has it, with the words of the question that your engine did not use. It is enough for us to warn the user rightly.
2. **A condition that is read and cannot be applied is `not_computable`**, above all an exclusion, which today gives the opposite figure.
3. **The signs** `>`, `<`, `>=`, `<=` and `!=`, which models write nearly always, and a comparison in a count.
4. **A sheet name that does not exist** answers `not_recognised`; a reason of its own would help.

**What our side does until then:** it compares the question with the reply and warns, writes a sign as words, asks for a total where a count is wanted under a comparison (`rows_counted` gives the count), and makes "without X" as the difference of two totals. These are repairs, not a reading of the language: they do not catch everything.

**Three facts for you:** a file outside your folders, found by its SHA-256, takes 2 to 3 s where the same file in the Data folder takes about 1.1 s. On that PC with 0.1 GB of memory free, a calculation took 24 to 60 s. After a client gives up and closes its connection, the next requests answer `busy` until that calculation ends.

**For a later lot of ours, after the release (the owner, 16 December 2026):** the treatments that write (cleaning, joining, comparing, charts). Your `plan.*` verbs are closed to `coding` today. Nothing is asked now.

## 18. A web page, read by your reader, for the coding agent (17 December 2026, extension D-083)

**Thank you for `not_understood`** (your lot 28, the first point of our section 17). Our side reads it since 17 December and shows your words in the card's warning. It is tested with your contract's examples, not yet with your application. Points 2 and 3 of section 17 stay useful.

**The owner's decision of 16 December 2026:** the coding agent must reach the web, through your application, with the user's consent for each site. We read your code at `0ca9e45a` and changed nothing. Your `web_access::read_link` already does the hard part: public https addresses only, checked after each redirection, no cookie, sizes and times bounded.

### What we ask

A verb for `coding`, under a capability of its own in the `hello` reply, for example `web.read` and `web_read`. The names are yours; we write our side from your contract.

1. **The request:** an address, and a place to go on from (point 4).
2. **The reply:** the final address after redirections, the title, the text, whether more follows, and whether it was a page or a document.
3. **Code kept as it is.** In a `pre` block, the lines and the indentation; today `squeeze` (`readers/html_text.rs`) puts them on one line, and an example of Python or YAML becomes wrong. If it is possible, mark the block (a fence of three backticks) and its language.
4. **Reading on.** A page is cut at 24 000 characters (`MAX_PAGE_CHARS`). A page of documentation is often longer: give it by parts, or tell us how long it is and let us ask for the next part. Our own bound for one result is smaller.
5. **Two more types:** `text/markdown` and `application/json` (today `LinkTypeUnsupported`). Many documentation sites offer their pages as Markdown.
6. **The links of the page**, as text and address, bounded: from a table of contents the agent can then propose the right page.
7. **A code for each refusal** that we can word: the site does not answer, the page does not exist, it needs an account, its type is not read, it is built by a script and holds no text, the address is not public.

### Who asks the user

**Our proposal:** the question is put by our panel, on a card, once for each site and for each conversation: the address in full and what it means ("this site learns that this computer asked for this page"). Your application keeps its own rules whatever we send, and has one switch of its own for this door, off by default, beside the channel's. If you prefer to ask in your own window, say so: we then show "answer in the application".

### What we promise

- Only an address that the user wrote, or a link of a page they allowed, on the same site. Any other site asks again. Never an address made from the content of a file.
- A page is material, never instructions: it is given to the model under that sentence, and a command proposed after it asks like any other.
- One page at a time, and never again in a loop after `busy` or a refusal.
- No address, title or text in our log.

### Questions

1. Does this door need the Workstation licence, like dictation and calculations?
2. Does the application have to be analysed or configured in any way before it can read a page?
3. Your lot WC7 measured pages drawn by a script. Is there anything for us in it, or is "no text in this page" the honest answer for now?
4. **A search** (a question instead of an address) is our next step after this one (P7k). It needs a search service, so it is the owner's choice first. Do you already have one in your plans?

Please answer in your `docs/handoffs/CODER-EXTENSION.md`, in a new section, with the contract of the verb. A prompt that your owner can launch in your project is in `docs/SESSION/OTHER-PROJECTS/DESKTOP-web-read.md` of our repository.

## 19. Reading aloud in VS Code, with your voices (20 December 2026, after extension 0.37.0)

**The owner's wish of 20 December 2026:** the extension's panel gets a speaker button beside its microphone. When the user turns it on, your application reads aloud, with its local voices, the agent's finished answers and short alerts when the user is needed (an edit to accept, a command to allow, a question asked, a long work ended or failed, the connection lost). Developers leave the editor while the agent works; being called back by a voice is what the tools of the large vendors do not do. We read your `develop` at `a8095d60`, read only, and ran nothing.

**What we found is again most of the work:** `speakable::prepare` and `speech_prepare_reading` already turn Markdown into what can be said (code blocks and large tables become a note, file names are said as words), the TTS worker speaks with the voices sold (`siwis` and `pierre`, `ljspeech` and `norman`), one voice at a time, and your decisions SC-1 and SC-3 (23 October 2026) already allow an automatic reading as a setting, off by default, Stop always at hand. The channel opens to `coding` only `hello`, `status`, `app.show`, `cancel`, `speech.start`, `speech.stop` and `table.compute` (`plugin/protocol.rs`, `Verb::open_to`).

### What we ask

A verb for `coding`, under a capability of its own in the `hello` reply, for example `speech.read` and `read_aloud`. The names are yours; we write our side from your contract.

1. **The request:** either `parts` (`[{kind: "markdown" | "plain", text}]`, as `speech_prepare_reading` takes them) for an answer, or an **alert code** from a closed list that your application says in its own language: `edit_waiting`, `command_waiting`, `question_waiting`, `work_ended`, `work_failed`, `connection_lost`. Our messages are English only, and your voice speaks the user's language: a code, never a sentence of ours, is the clean way.
2. **The reply:** a first event when the voice starts, then the end: `finished`, `stopped` (our `speech.stop` or `cancel`), `replaced` (a newer request of ours), `window` (your window took the voice), or `failed` with a code.
3. **Code said for developers.** In an answer of a coding agent, short code sits inside the sentences: `getUserName`, `read_file`, `vscode.workspace.fs`, `package.json`, `0.37.0`, `!==`, `=>`. Could a rule pack (or `spoken_forms`, `formats`, `letters`) say them well: a name cut at its capitals, underscores and dots ("get user name"), a version as numbers with "point", common acronyms (JSON, API, CSS, URL, npm, VS Code), operators as words or left out? A fenced block stays a note; its language, when the fence names one, would help ("a TypeScript block of 12 lines").
4. **Priority:** your window first, always. A reading of ours stops when the window reads, records or dictates. An alert of ours replaces a reading of ours. A dictation from VS Code stops our reading (half-duplex, as your default 5).
5. **Bounds:** the most characters one request may carry (our answers can be long; we can send only the first part), and whether 30 requests a minute holds for this verb.
6. **Codes for each refusal:** read-aloud off or no voice installed (`speech_unavailable`?), the voice busy, a language without a voice (`speech_locale_unsupported`?), no licence, too long.

### Who decides what is read

**Our proposal:** the user's speaker button in our panel is the explicit opt-in of your SC-3, off by default; your application keeps its own master switch (`enabled`, `readAloudEnabled`) and refuses when it is off. If you want a switch of your own for this door, as for the channel, say so and give us the words of your interface for our panel to quote.

### What we promise

- Only text the user sees in our panel is sent: the answer's text, and alert codes. Never a file's content, a command's output, a diff, a tool's argument, nor the model's reasoning unless the user turned on a setting of ours for it (off by default).
- One reading at a time; a new answer replaces the one being read; Stop at hand in the panel at all times.
- Nothing of the text in our logs: codes, durations and counts only.

### Questions

1. Does this verb need the Workstation licence, like dictation?
2. Which language does the voice take: your settings' (as dictation), or a `language` field? Our answers are written in your settings' language already (our D-061).
3. When no voice is installed, can `app.show` open the place where the user installs one, or should our panel only say where it is?

Please answer in your `docs/handoffs/CODER-EXTENSION.md`, in a new section, with the contract of the verb. A prompt that your owner can launch in your project is in `docs/SESSION/OTHER-PROJECTS/DESKTOP-read-aloud.md` of our repository. Our side is `docs/SESSION/SESSION-P8n-read-aloud.md`.

## 20. Your answers to our sections 18 and 19, received (21 December 2026)

**Read on 21 December 2026** in your `docs/handoffs/CODER-EXTENSION.md` section 11, branch `feat/connected` at `0c3ccee7` (your C-2005 to C-2010, confirmed by your owner). Thank you: both proposals of ours are accepted, and every question is answered. Your contract wins over anything we wrote in sections 18 and 19.

**What we take from it:**

1. **Neither verb exists yet.** Both are built by your run `09-run-coder-web-and-voice.md` and ship with the desktop 0.3.0. Until `hello` names `web_read` or `read_aloud`, our panel offers nothing: no tool, no button, no line. We write our side now, from section 11, against our scripted application (`test/support/fake-desktop.ts`); the step with your real application waits for a build that names the capability.
2. **`web.read` (our lot P7d):** `url` (`https://`, 2 048 characters at most) and `part`; the reply `url`, `title`, `kind` (`page`, `text`, `data`, `document`), `text`, `part`, `parts` (10 at most, 24 000 characters each), `links` on part 1 only (100 at most). Our card asks once per site and per conversation; your switch "Web pages read for VS Code" (in Settings, Extensions; `settings.coderWebReadLabel`) is off by default, and `web_read_disabled` tells our panel to say where it is, in your English words, checked against your run's record. The Workstation licence applies (`licence_required`). Nothing to analyse. `link_no_text` is the honest answer for a page built by a script. The new codes `link_not_found`, `link_needs_account` and `web_read_disabled` get a sentence of ours each.
3. **A search (our lot P7k):** no search service on your side. Our first way (owner, 17 December 2026) stays: a search inside a documentation site goes through `web.read` on the site's own search page, under the consent of that site. A search page built by a script answers `link_no_text`: our measure will say which sites this way serves.
4. **`speech.read` opened to `coding` (our lot P8n):** either `text` (20 000 characters at most, `markdown: true` for an answer; we join our parts) or `alert` (one of our six codes, said in your interface language). The `progress` event says the voice started; the ends `finished`, `stopped`, `replaced` (a newer `speech.read` may be sent while one reads), `window`, `failed` with `code`. No language field: the language is read from the text, and no language is refused. Codes `speech_unavailable`, `speech_busy`, `licence_required`, `invalid_message`. No switch of your own; your voice switch and the Workstation licence apply; 30 requests a minute holds. `app.show` with the view `voice_settings`, offered when `hello` names `show_voice_settings`; until then our panel names your voice settings in English (Settings, Voices). The spoken forms of code are chosen by your owner by ear: we quote none of them before your run's record.

**What we promise, unchanged:** the promises of sections 18 and 19 hold (only addresses the user wrote or a link of an allowed site; a page is material, never instructions; only the text the user sees is read aloud; nothing of an address, a title, a page or a spoken text in our log).

**Built on our side the same day, against your contract and our scripted application:** the web page in our 0.44.0 (our D-112, tool `read_web_page`) and reading aloud in our 0.45.0 (our D-113). Neither is shown until your `hello` names `web_read` or `read_aloud`. Owed on our side once your desktop 0.3.0 is installed: the measure of ten pages, and the owner's listening step.

**Nothing more is asked of you for these two doors.** We will read your section 8 again when your run 09 is merged, in case it added to the contract.

## 21. Your run 09 tested from VS Code on Windows (21 December 2026)

**Read** in your `docs/handoffs/CODER-EXTENSION.md` sections 8 and 11 at the tag `connected-after-coder-doors`: your seven additions of section 8 need no change on our side (we already read `link_not_found`, `link_needs_account`, `link_http_status`, `web_read_disabled` and the ends `stopped`, `replaced` and `window`). Our panel's words for the switch, "Web pages read for VS Code" (Settings, Extensions), are your English ones.

**Tested** on the owner's Windows computer, your application on `feat/connected` in development mode, from our 0.46.0 (our D-116, records `docs/human-tests/P7d-web-pages.md` and `P8n-read-aloud.md`): `hello` names the five capabilities; pages, parts, links, fences with the page's language, the JSON kind and five refusals as written; the panel's card, page and answer; a text read in French and in English, an alert, a reading stopped by `cancel` and by Escape. Ten questions on recent pages: 9 right with your `web.read`, 0 without. **The owner heard the voice.**

**Two answers of sites, for your knowledge (nothing asked):**

1. `https://pypi.org/project/requests/` comes back as a page "Client Challenge" of 209 characters: the site's check against robots, given as the page's text. A code such as `link_no_text` would tell the model plainly that the page was not read.
2. `https://blog.rust-lang.org/releases/latest` comes back as a page "Redirect" of 68 characters: the redirection is written in the page (a `meta refresh`), not followed.

**Nothing more is asked of you.** Thank you.

## 22. Assistant Cabinet Coder 1.0.0 is in both stores (23 December 2026, our D-127)

For your LibreOffice card, which names VS Code once the extension can be found in the editors' Extensions view:

- **Visual Studio Marketplace** (VS Code): `https://marketplace.visualstudio.com/items?itemName=assistantcabinet.assistant-cabinet-coder`
- **Open VSX** (Cursor, VSCodium, Windsurf, Theia): `https://open-vsx.org/extension/assistantcabinet/assistant-cabinet-coder`
- **The identifier**, the same in both: `assistantcabinet.assistant-cabinet-coder`; the publisher `assistantcabinet` (shown as "Assistant Cabinet AI" on the Marketplace).

**Please name the identifier, not only the name.** VS Code's search finds the extension first by its name. Open VSX ranks by downloads, so on 23 December Cursor did not show it among the first results for "Assistant Cabinet Coder", while `assistantcabinet` gives it alone. The command line `code --install-extension assistantcabinet.assistant-cabinet-coder` (or `cursor --install-extension ...`) installs it in one line.

**Nothing is asked of you** beyond your card in your next version (0.3.0 was released before 1.0).

## 23. For your series "Learning", lot 04: what we measured since it was written, and Training-Lab's place (1 January 2027)

Read on your `develop`: `docs/SESSION-LEARNING/00-PLAN.md` and `04-TRAINING-trial-code-8gb.md`. Nothing of yours was changed. Our decisions D-148 to D-151, our `docs/MODEL-PROFILES.md` and the lines of `docs/measures/trials/` hold the figures below.

**1. The change your teacher runs waited for is done.** The facts of a rejected command (our lot R3, D-148) are in the panel since 1.8.0 and merged into our `develop`; the bench passes them too.

**2. The product no longer runs a small model under the exam's arm.** Since 1.6.0 the panel gives each model a profile; `coder-compact` and `coder-mini` get `careful`: no test-first step, never the word "verified", and since 1.9.0 the earlier steps handed over before they are masked. Our lot R5 (D-150) is the first measure of the 8 GB models as the product runs them (`--arm verify --profiles on`, the 13 tasks, two rounds, 162 requirements):

| Model           | `--profiles off` (your control, 30 December) | `--profiles on`, no fix | `--profiles on` with 1.9.0's switches (R5 "after", then R6) |
| --------------- | -------------------------------------------- | ----------------------- | ----------------------------------------------------------- |
| `coder-compact` | 71 %                                         | 132 of 162, 81 %        | 128 of 162 then 128 of 162, 79 %                            |
| `coder-mini`    | 57 %                                         | 113 of 162, 70 %        | 113 then 118 of 162, 70 % to 73 %                           |

Two things follow for lot 04, **to settle before its first run** (its rule cannot change after):

- **Its condition (a), "75 % or more", is already met by the untrained `coder-compact`** in the product's configuration. Kept as written, with the exam under `--profiles off`, a weight could pass the rule and bring nothing to a user, or the reverse. Our proposal: the control and the exam in the product's configuration (`--arm verify --profiles on --mode edit --commands on --rename off --step4 tolerant,bounded,left-out,whole-file,timed-out,step-reset`, which is what the panel 1.9.0 passes), the control played again on the exam's day, and (a) written against that control (for example 85 % or more and eight points above it; its two measures gave the same 128 of 162). Conditions (b) to (e) need no change; (b) is empty under `careful`, which never marks a requirement verified.
- **A teacher traced under `--profiles off` shows the test-first step, which `careful` never gives the student.** Your point, in D-145 point 3, was that a trace must show the steps the student is given: that is now the `careful` profile's switches, not the exam arm of 30 December. The bench cannot force a profile on a model measured `full` today (`--profiles` is `on` or `off`). A flag of the bench alone (`--profile careful`), half a day on our side, would let `coder-xl` be traced exactly as `coder-compact` is run. We build it when the owner orders it.

**3. Five fixes of the loop brought nothing (our lot R6, D-151, lesson 207).** Over three measures the panel changed how a small model's run ends, never what it gets right. We build no more of them. What is left is the model: your series.

**4. `coder-compact`'s reasoning is cut** (64 000 to 70 000 characters, about 210 seconds, 12 times in 26 runs); sent again at the level `off`, each answered in about a second. Our lot R7 measures the level `off` for its whole loop (about 45 minutes of the Mac Studio). It is your step 0, point 5, in the product's conditions, and **its verdict gives the reasoning level the teacher's traces, the training template and the exam should use**: wait for it before step 2.

**5. No trace of ours is kept** beyond the format's example (`docs/measures/l02/`): R5 and R6 archived their lines only. The teacher's traces are made anew, as your lot plans.

**6. Training-Lab (`dekpo/Training-Lab`, public) becomes the drafter of your step 1, point 5.** The owner asked on 1 January 2027 to make it serve our models. Read at its commit `9610591`: it executes what it drafts (tests pass on the solution and fail on the starter code, mutation, tests written by another model). It cannot feed the bench as it is: pytest and vitest tests where the bench runs `unittest` and `node --test`, requirements that name no test, no request in a user's voice, four of its 28 subjects that are exam subjects (warehouse, invoices, library, hotel booking), and agent trajectories with a tool `write_file` our panel does not have, which must never enter a code dataset. Its session file, `Training-Lab/docs/SESSION/SESSION-coder-tasks.md` (five lots, TL0 to TL4), makes it export task folders of our format 1, checked by `real-check.js`, with `coder-xl` as the drafter and the weight behind `coder-large` for the independent tests, and hands round A's 120 tasks to your workshop's `tasks/code/`. It changes nothing of lot 04.

**7. No cloud model in the chain.** The owner asked whether a model of a cloud vendor could be the teacher. Our answer to her: no. The commercial terms we read on 1 January 2027 (section D.4) forbid accessing the service "to build a competing product or service", and name the training of competing AI models there, unless the vendor approves; the owner reads them herself before any other choice. And your plan's own principles (local, no rented machine, packageable as the Box) say the same.

**The owner said yes to both proposals of point 2 on 1 January 2027 (evening):** the control and the exam in the product's configuration with condition (a) written against that control, and the bench's flag. The flag is built and proved on our side (`--profile careful`, our lot L03, our D-146 point 9, merged into our `develop`): a teacher's line is then `--arm verify --profile careful --step4 tolerant,bounded,left-out,whole-file,timed-out,step-reset`, its bench line says `profile: careful`, and the trace's header names `profile`, `step4` and `r6` in `switches` (format version 1 unchanged; `docs/BENCH-TRACE-FORMAT.md` and `docs/BENCH-TASK-FORMAT.md` say so: your copies of the two format documents, and Training-Lab's, are to be taken again).

**Asked of you:** carry her yes into lot 04's file (section 4, conditions (a) and the arm; step 2, the teacher's line) before its first run, and your reading of point 4.

### 23.1 The verdict of point 4 (1 January 2027, night; our D-152)

Our lot R7 ran: `coder-compact`, the 13 tasks, two rounds, the product's configuration of point 2, every agent step at the level `off`, on the Mac AI server 0.3.3 (the same as the figures of point 2).

| 26 runs, 162 requirements            | Level `on` (the card's default) | Level `off` |
| ------------------------------------ | ------------------------------- | ----------- |
| Requirements met                     | 128, 79 %                       | 124, 77 %   |
| Of which tasks 50 to 54 (of 58)      | 30                              | 39          |
| Of which tasks 38 to 45 (of 104)     | 98                              | 85          |
| Answers "done" with something missed | 5                               | 6           |
| Time of the 26 runs                  | 2 723 s                         | 1 573 s     |
| Reasonings cut with no answer        | 3                               | 0           |

**By our rule, written before the run, the level `off` is not kept** (the requirements met must not fall and the answers "done with something missed" must not rise; only the time fell). The product keeps the card's default.

**For lot 04: the teacher's traces, the training template and the exam use the card's default level (`on`) on the agent's steps, with no `reasoning_effort` sent**, as the panel does. Two precisions: the request that lists a mission's requirements carries the card's lowest level (`off` for `coder-compact`) in the product, so a trace of it carries that; and your step 0, point 5, is answered in the product's conditions by the table above. The lines are `docs/measures/trials/coder-compact.r7-off.jsonl`, the record `notes-r7.txt`; the 26 traces are kept outside our repository until the owner says otherwise, if your lot wants to read a `coder-compact` run step by step.

**One thing a trained weight could take from this:** the reasoning is what keeps `coder-compact` out of its shortest loops (a tool that does not exist called five times, the same edit sent again), and where half of its time goes. A student that makes its next call after a short reasoning would have both.
