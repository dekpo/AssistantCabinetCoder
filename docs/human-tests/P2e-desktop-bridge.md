# Human test P2e: the desktop bridge, on the Mac (about 25 minutes)

This test proves what Lot P2e built (decision D-059) with the real desktop application, its real index and a real model, which the tests can only imitate with an index they build: (a) a PDF the desktop application analysed is read by the agent, by its sections and its pages, from a copy inside a project; (b) a scan is read with its pages marked; (c) a workbook gives its structure, and its values are sent to the desktop application; (d) a PDF the desktop never analysed gets a sentence that names the desktop application; (e) the desktop application is not disturbed: an Analyse that runs while the agent reads ends normally.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`, lessons 1, 2, 6, 10, 16, 34, 36, 40, 43, 44, 47 and 55 of `docs/LESSONS.md`, and the owner's rule: **no action of yours needs to be faster than about 20 seconds**; the agent checks the files, the log and the saved conversations itself and asks you only for unhurried clicks, texts to paste (given ready to copy) and screenshots. **No screenshot file needs renaming**: send it as it is. Every command is a Terminal (zsh) command on the Mac; **the agent runs every command that needs no click or `sudo`**. Looks (a tooltip, a colour) are written in the run record and left for later (lesson 34).

## How this test is built

- **Only fictitious documents**, from the desktop project's own test files (`AssistantCabinetDesktop/fixtures`, read only): `rapport-fictif-42-pages.pdf` (a long text PDF), `echographie-scan.pdf` (a scan), `factures-fournisseurs-2026.xlsx` (a workbook, already in the desktop's Data folder with the same bytes, checked by its SHA-256 on 4 December 2026) and `neurologie.pdf` (never given to the desktop). None of your real documents is used.
- **The desktop application**: its Documents folder is `/Users/ydekpo/AssistantCabinetDesktop-test/Docs` (a test folder, read from its settings on 4 December 2026). The agent copies the long PDF and the scan into a new sub-folder `coder-test` there, and you run the desktop's **Analyse** yourself, in its own window. The extension never writes anything of the desktop's: it opens its index read only.
- **A separate VS Code profile**: `/Users/ydekpo/p2e-vscode-data` and `/Users/ydekpo/p2e-vscode-ext`, and a **throw-away project** `/Users/ydekpo/p2e-test-workspace` holding a small code file and **copies** of the four documents (`docs/rapport.pdf`, `docs/echographie.pdf`, `docs/neurologie.pdf`, `data/factures.xlsx`): the agent finds a document by its content, so a copy in a project is read like the desktop's own file. Package 0.15.0 is installed **in the test profile only**; your normal window is not touched (lesson 10). A hash of your settings file is taken before and after. VS Code **1.148.0**.
- **The Mac's server, no setting changed**; `/health` and the engine process read before and after (lessons 40, 43). The model is the catalogue's **`coder-large`**: on the bench (D-059 (14)) it read the documents right in 5 answers of 6, where `coder-medium` misread them, and this test proves the bridge, not the small model. It is a large model: loaded beside the desktop's own, it can make the desktop's next answer slower. **Choose a moment when nothing else runs on the server.**
- **What the agent reads after each part**: the log lines `call=tool tool=read_file ... via=desktop` or the reason of a refusal (codes only; it checks that no path, title or text of a document is there); the saved conversations in the test profile's private storage (the results the model read).
- **Left out on purpose:** a document changed since its Analyse, an index of another version, an ending the desktop does not read, no `node:sqlite` (the tests play each, `test/desktop.test.ts`); the desktop's lock at the exact moment of a read (the tests hold a real lock; here Part 4 only checks that an Analyse during the agent's reads ends normally); Windows.

## Part 0: prepare (agent, about 4 minutes)

**Terminal: Terminal (zsh)**, run by the agent.

**You start with:** every VS Code test window quit; your normal window open, with no blue **Update** button in its title bar (lesson 1); the desktop application open, idle.
**You leave with:** the package 0.15.0 built, the throw-away project, the two documents copied into the desktop's test folder, the package installed in the test profile.

```bash
pgrep -f "p2e-vscode-data" | wc -l
```

Expected: `0`.

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --version
```

Expected: `1.148.0` on the first line.

```bash
shasum -a 256 "/Users/ydekpo/Library/Application Support/Code/User/settings.json"
```

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && npm run package
```

Expected: ends with `assistant-cabinet-coder-0.15.0.vsix`.

```bash
rm -rf /Users/ydekpo/p2e-test-workspace /Users/ydekpo/p2e-vscode-data /Users/ydekpo/p2e-vscode-ext && mkdir -p /Users/ydekpo/p2e-test-workspace/docs /Users/ydekpo/p2e-test-workspace/data /Users/ydekpo/p2e-test-workspace/src /Users/ydekpo/p2e-vscode-data/User /Users/ydekpo/p2e-vscode-ext && printf '{}\n' > /Users/ydekpo/p2e-vscode-data/User/settings.json
```

```bash
F=/Users/ydekpo/Documents/CURSOR/AssistantCabinetDesktop/fixtures; W=/Users/ydekpo/p2e-test-workspace; cp $F/embedding-load/rapport-fictif-42-pages.pdf $W/docs/rapport.pdf && cp $F/inventory-sandbox/flat/echographie-scan.pdf $W/docs/echographie.pdf && cp $F/inventory-sandbox/flat/neurologie.pdf $W/docs/neurologie.pdf && cp $F/knowledge-sandbox/data/factures-fournisseurs-2026.xlsx $W/data/factures.xlsx && printf 'export const REPORT_TITLE = "Monthly report";\n' > $W/src/report.ts && ls -R $W
```

```bash
F=/Users/ydekpo/Documents/CURSOR/AssistantCabinetDesktop/fixtures; mkdir -p /Users/ydekpo/AssistantCabinetDesktop-test/Docs/coder-test && cp $F/embedding-load/rapport-fictif-42-pages.pdf $F/inventory-sandbox/flat/echographie-scan.pdf /Users/ydekpo/AssistantCabinetDesktop-test/Docs/coder-test/ && ls /Users/ydekpo/AssistantCabinetDesktop-test/Docs/coder-test
```

Expected: `echographie-scan.pdf rapport-fictif-42-pages.pdf`.

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p2e-vscode-data --extensions-dir /Users/ydekpo/p2e-vscode-ext --install-extension /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder/assistant-cabinet-coder-0.15.0.vsix
```

```bash
curl -s http://127.0.0.1:1975/health | grep -o '"version":"[^"]*"\|"model_count":[0-9]*'; ps -o pid=,etime= -p "$(pgrep -f 'ollama serve' | head -1)"
```

Expected: the version, the model count and the engine process, kept for the end (lessons 40, 43).

## Part 1: the desktop analyses the two documents (you, about 4 minutes)

**Terminal:** none for you.

**You start with:** the desktop application open; the folder `coder-test` added to its Documents folder by the agent.
**You leave with:** the two documents analysed by the desktop, one screenshot.

1. In the desktop application, start the **Analyse** of the documents, as you usually do.
2. Wait until it has ended (its window says so). Expected: the two new documents of `coder-test` are read (the long report and the scan); nothing else changes.
3. **Take a screenshot** of the desktop's window at the end of the Analyse.

**Answer:** "done" and the screenshot. The agent checks nothing in the desktop's index at this point: Part 2 shows whether the agent finds the documents.

## Part 2: a long PDF and a scan (you, about 6 minutes)

**Terminal:** none for you. The agent opens the test window after your "go":

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p2e-vscode-data --extensions-dir /Users/ydekpo/p2e-vscode-ext --new-window /Users/ydekpo/p2e-test-workspace
```

**You start with:** the test window open.
**You leave with:** two answers, two screenshots.

1. **Make sure this is the test window (lesson 2):** its title contains `p2e-test-workspace` and the Extensions view lists only **Assistant Cabinet Coder** (version **0.15.0**). Click **Continue without Signing In** if asked, then **Yes, I trust the authors**. The status bar reads **Cabinet: connected**.
2. Open the tab **Cabinet Coder** in the right side bar and choose the model **coder-large** (the mode stays **Manual**: nothing is edited in this test).
3. Paste this text in the input and press **Enter**; wait until the answer has ended:

```text
List the sections of docs/rapport.pdf with the page where each starts, then tell me in two sentences what its last section says.
```

4. **Take a screenshot** of the answer (its tool lines included).
5. Click **+** (new conversation), paste this text and press **Enter**; wait until the answer has ended:

```text
What kind of document is docs/echographie.pdf, and what are its first lines? Say whether the text comes from a scan.
```

6. **Take a screenshot** of the answer.

**Answer:** "done" and the two screenshots. The agent checks: the log lines `tool=outline outcome=done via=desktop` and `tool=read_file outcome=done via=desktop`, with no path, title or text in the log; in the saved conversations, the results that start with `Sections of docs/rapport.pdf` (or `Pages of`, when the desktop found no sections) and `Document docs/echographie.pdf`, with the scan's pages marked `text recognised from a scan`.

## Part 3: a workbook and a PDF never analysed (you, about 5 minutes)

**Terminal:** none for you.

**You start with:** the test window open.
**You leave with:** two answers, two screenshots.

1. Click **+**, paste this text and press **Enter**; wait until the answer has ended:

```text
Which sheets and columns does data/factures.xlsx have, how many rows does each sheet hold, and what is the total of its amounts?
```

2. **Take a screenshot** of the answer. Expected: the sheets, columns and rows of the workbook; for the total, the answer sends you to the desktop application and gives no number of its own.
3. Click **+**, paste this text and press **Enter**; wait until the answer has ended:

```text
Summarise docs/neurologie.pdf in three points.
```

4. **Take a screenshot** of the answer. Expected: the answer says that the desktop application has not analysed this document and what to do there; it names no other program and invents no summary.

**Answer:** "done" and the two screenshots. The agent checks: `tool=read_file outcome=done via=desktop` for the workbook (or the reason `desktop_not_analysed` if the desktop has not analysed that workbook, which the run record then says), and `reason=desktop_outside` for the PDF.

## Part 4: the desktop works while the agent reads (you, about 4 minutes)

**Corrected after the run (lesson 56):** the Analyse of these files took 5 seconds, never measured before; this part cannot show the overlap and needs, at its next use, an Analyse whose length the agent measured first (at least about 25 seconds), or the agent's own check. The workbook is asked again in place of the report, because the report's text is kept in memory since Part 2 and would not touch the index.

**Terminal:** none for you. The agent first copies more fictitious documents (scans among them) into the test folder:

```bash
cp /Users/ydekpo/Documents/CURSOR/AssistantCabinetDesktop/fixtures/gp-sandbox/inbox/* /Users/ydekpo/AssistantCabinetDesktop-test/Docs/coder-test/ && ls /Users/ydekpo/AssistantCabinetDesktop-test/Docs/coder-test | wc -l
```

**You start with:** the test window and the desktop application open.
**You leave with:** one answer, one screenshot of the desktop.

1. In the desktop application, start the **Analyse** again.
2. While it runs (there is no hurry: it lasts more than a minute), click **+** in the test window, paste this text and press **Enter**:

```text
Read docs/rapport.pdf from its first line and tell me the title of the report.
```

3. Wait until both have ended. **Take a screenshot** of the desktop's window at the end of its Analyse. Expected: the Analyse ends normally, with no error.

**Answer:** "done" and the screenshot. The agent checks: the read was answered `via=desktop` (the text was kept in memory from Part 2, or read between two writes of the desktop) or refused `desktop_busy`, whose sentence tells the model to try again; either is right. What matters is the desktop's Analyse, which must end without an error.

## Part 5: clean up (agent, about 2 minutes)

**Terminal: Terminal (zsh)**, run by the agent, after you quit the test window from its own Dock icon.

**You start with:** the test window quit (a "Device or resource busy" message later would mean it is not, lesson 6).
**You leave with:** no test process, no test folder, your settings and the server as they were; the desktop's test folder as you choose.

```bash
pgrep -f "p2e-vscode-data" | wc -l
```

Expected: `0`.

```bash
shasum -a 256 "/Users/ydekpo/Library/Application Support/Code/User/settings.json"
```

Expected: the same hash as in Part 0.

```bash
curl -s http://127.0.0.1:1975/health | grep -o '"version":"[^"]*"\|"model_count":[0-9]*'; ps -o pid=,etime= -p "$(pgrep -f 'ollama serve' | head -1)"
```

Expected: the same version, model count and engine process as in Part 0.

```bash
rm -rf /Users/ydekpo/p2e-test-workspace /Users/ydekpo/p2e-vscode-data /Users/ydekpo/p2e-vscode-ext
```

**Your choice:** the folder `coder-test` in the desktop's Documents folder holds only copies of fictitious test files. Keep it, or let the agent remove it; the desktop then forgets those documents at its next Analyse:

```bash
rm -rf /Users/ydekpo/AssistantCabinetDesktop-test/Docs/coder-test
```

Nothing was changed on the server, so nothing is undone there.

## Walked by the agent before the run (4 December 2026)

- `npm test`: 828 tests, 827 passing (the contract guard, the expected red of D-055 (14)); `npm run lint` and `npm run format` clean; the untouchable paths unchanged.
- On a temporary desktop folder whose index has the desktop's real table shapes (`test/desktop.test.ts`, 32 tests): every lookup and refusal, a real exclusive lock held by the "desktop" (the reader gives way at once, writes nothing, leaves no journal), `read_file` and `outline` on a document, a scan and a workbook, and the loop against the stub with a secret in a document (nothing of it in the log).
- The bench's tasks 17 to 19 on the Mac's server (D-059 (14)): with the bridge, `coder-large` 5 right answers of 6 (0 before the lot), `coder-medium` 1 of 6 (0 before).
- **Not walked**, the owner's part: the real desktop application, its real Analyse and its real index (its sections of a real PDF, its OCR of a real scan, its inventory of a real workbook), VS Code's real extension host (its Node and `node:sqlite`), and an Analyse running while the agent reads.

## Run record (4 December 2026, about 11:14 to 11:52, the owner and the agent)

- **Before:** the lot committed on `feat/p2e-desktop-bridge` (working tree clean); `npm test` 828 tests, 827 passing (the contract guard, D-055 (14)). VS Code **1.148.0**. Settings hash `b73ff1fc...ec11ab`. The Mac had restarted 4 minutes before Part 0: the server 0.1.17, 22 models, engine process 353 (a new process since the bench, which ran on 78526). Package 0.15.0 installed in the test profile only. Model `coder-large`.
- **Part 1 (the desktop's Analyse):** 1 analysed, 1 unreadable, 2 s (screenshot 1). **Deviation (the fixture, not the product):** the fictitious scan `echographie-scan.pdf` (460 bytes) holds no readable image: the desktop's window lists it as unreadable ("the text recognition found no readable text"), but its index keeps it as one page of origin `empty`, not with an `unreadable_reason`. The workbook `factures-fournisseurs-2026.xlsx` was already analysed in the Data folder.
- **Part 2 (the long PDF and the scan):** the report: `read_file` (lines 1-175 of 1303, 42 pages), `outline` (42 sections, `1-31 section Section 1 - note de service fictive (page 1)` and so on), then `read_file` of lines 1273-1303 (page 42), each `via=desktop` in 1 to 10 ms; the answer listed the 42 sections and their pages and summed up the last one right (screenshot 2). The scan: `read_file` `via=desktop` gave `[Page 1, empty]`, and the model said the PDF is empty (screenshot 3): true, but less clear than the desktop's own word "unreadable" (see "For later").
- **Part 3 (the workbook and the PDF never analysed):** the workbook: `read_file` `via=desktop`, sheet "Factures", 39 data rows, 6 columns with their types; for the total the answer sent the user to "the desktop application of this assistant" and gave no number (screenshot 4). The PDF: `reason=desktop_outside` twice (the model tried again once); the answer named the desktop application, said to put the file in its folders and run Analyse, and invented no summary (screenshot 5), **but in French although the question was English** (see "For later").
- **Part 4 (the desktop works while the agent reads):** **deviation (the script, lesson 56):** the desktop's Analyse of the added fictitious files took **5 seconds** (13 analysed, 2 unreadable), never measured before; the owner could not send the message during it ("I am not a robot"), so **the overlap was not shown** in the real applications (the tests hold a real exclusive lock instead, `test/desktop.test.ts`). Shown: the Analyse ended normally, and right after it the workbook was read again `via=desktop` (2 ms) with a right answer (screenshots 6 and 7). The step asked about the workbook in place of the report (the report's text is kept in memory since Part 2 and would not have touched the index).
- **Part 5:** no test process left; the settings hash the same; the server 0.1.17, 22 models, engine process 353 as at Part 0; the test folders and the desktop's `coder-test` folder removed, on the owner's choice.
- **The log** of the whole run held codes, durations and counts only: no file name, title or document text (checked with `grep`).
- **Verdict on the lot's aim:** a document and a workbook the desktop application analysed were read through its work from copies inside a project, by sections and by pages, read only and in a few milliseconds; a document it never analysed was pointed to it by name. Not shown in the real applications: the desktop busy at the moment of a read.
- **For later (not fixed in this lot):** (1) a document whose every page is `empty` (or a failed OCR page, desktop `FAILED_OCR_PAGE_SQL`) could say "the desktop application found no readable text in it", as the desktop's own window does; (2) the answer in French to an English question, to measure in a later lot. The model never read that document's text (both calls were refused, in English); what it saw in French: the names of the files `docs/` lists (`neurologie.pdf`, `echographie.pdf`, `rapport.pdf`), from its `list_files` call. Leads, from the owner's question of 4 December 2026: French file names in a result; the server's `default_output_locale` `fr-FR`; the server's own system message before the conversation for its aliases (contract section 3, its D-132); a language drift already seen in Lots P2d (a memory file about French users) and P2t; (3) **way B (the desktop's channel for the extension) is still unanswered**, so the deterministic engine's totals cannot be reached: the owner asked on 4 December 2026 to be told of it and to decide later when to open the channel (lesson 57); the current routing to the desktop application stays.
