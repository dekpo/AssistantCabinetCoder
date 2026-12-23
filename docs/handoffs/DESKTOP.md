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
