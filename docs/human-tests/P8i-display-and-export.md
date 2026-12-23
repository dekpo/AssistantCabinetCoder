# Human test P8i: colours, a code block's words, a diagram, an export (about 10 minutes)

Lot P8i (decision D-104, the night of 20 to 21 December 2026) coloured the code of an answer, added **Insert** and **New File** to a code block, **Open the Diagram** to a `mermaid` block, and the export of a conversation as Markdown. This test proves in the real VS Code for Windows what the owner can see of them:

- (a) the code of an answer is coloured, in Dark Modern and in Light Modern, and readable;
- (b) **Insert** puts a block at the editor's cursor, **New File** opens it in an untitled file;
- (c) **Open the Diagram** shows the drawing in VS Code's Markdown preview;
- (d) **Export** in History saves a Markdown file, without the tools' results unless chosen.

The agent walked first what it can without the owner's screen: the build, the package, the new test file `test/display-export.test.ts` (2 190 tests, 0 fail), the hostile texts, and the time of the page in the tests' fake document (3 000 lines coloured in about 20 ms). The contrast of the colours was computed from VS Code's defaults (D-104 point 3); the screenshots of step 1 show them as they are. Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action needs to be faster than about 20 seconds, and no screenshot file needs renaming. **The owner gets one step at a time in the thread**, with every text to paste written in full there.

## How this test is built (the agent prepares it)

- **The same separate VS Code profile** as the night's other tests, `C:\Users\elise\p8-night-test`, with the night's last package, the server `http://192.168.75.1:1975`, theme Dark Modern; the project `C:\Users\elise\p8-night-test\project` with `src/shop.js` open.
- **The model:** `coder-medium`. Never a `cabinet-*` model (D-035).

## The steps

| Step | The owner does                                                                                                                                                                                    | What must be seen                                                                                                                                    |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | **New** tab, mode **Manual**; pastes text 1, Enter; a screenshot once the answer ended; then Ctrl+K Ctrl+T, chooses **Light Modern**, a second screenshot; Ctrl+K Ctrl+T again, **Dark Modern**   | Three coloured blocks (TypeScript, Python, SQL): comments, texts, numbers, keywords each in their colour, readable in both themes                    |
| 2    | Clicks in `src/shop.js` at the end of the file; in the panel, **Insert** on the TypeScript block of step 1; a screenshot; Ctrl+Z in the file; then **New File** on the Python block; a screenshot | The block at the end of `shop.js`, gone after Ctrl+Z; an untitled Python file with the block, not saved                                              |
| 3    | **New** tab, mode **Manual**; pastes text 2, Enter; once it answered, **Open the Diagram** on its block; a screenshot                                                                             | A Markdown preview (a tab of the editor), with the diagram drawn (three boxes and arrows)                                                            |
| 4    | The history button; on the row of the conversation of step 1, **Export** (shown when the pointer is on the row); **Without the tools' results**; in the save box, Enter; a screenshot of the file | A file `export-check-...md` in the project, opened by a double click in the Explorer: `## You`, the question, `## Answer (coder-medium)`, the answer |

## The texts to paste

Text 1:

```text
Export check: show me three short examples, each in its own code block: a TypeScript function with a comment, a Python function with a string, and a SQL query with a number.
```

Text 2:

```text
Diagram check: write a mermaid flowchart of three steps, Order, Pay, Ship, in one mermaid code block, nothing else.
```

The agent checks by itself, after each step: the log (`call=export insert=1` after step 4, never a text), the file written by the export, and, at the end, that the exported file and the untitled file are gone with the profile (the profile is removed with the test).

## Run record

- **Date and VS Code version:** 21 December 2026, 00:33 to 00:42 (Paris), VS Code 1.151.1 for Windows, the profile `C:\Users\elise\p8-night-test`, package 0.42.0, `coder-medium` on the Mac's server. **Played by the agent through the window's DevTools port** (lesson 147). For step 4 only, the test profile had `files.simpleDialog.enable` on, so that the save box was VS Code's own and not the system's (which the DevTools cannot reach); the extension's path is the same `showSaveDialog`.
- **Matched:** step 1 (three blocks `ts`, `python`, `sql`, each with **Insert**, **New File** and the copy icon; spans `tok-comment`, `tok-keyword`, `tok-name` in the first, `tok-string` in the second, `tok-number` in the third; readable in Dark Modern and Light Modern, the light colours read on the page: comment `#5c5c5c`, keyword `#0000ff`, name `#8b3ea0`, string `#a31515`, number `#0a6b45`); step 2 (**Insert** put the TypeScript block at the end of `shop.js`, unsaved, Ctrl+Z took it away; **New File** opened `Untitled-1` in Python with the block, not saved); step 3 (**Open the Diagram** opened an untitled Markdown document and its preview, the three boxes Order, Pay, Ship joined by arrows); step 4 (**Export** shown on the row under the pointer; **Without the tools' results** and **With the tools' results** offered; the save box proposed `C:\Users\elise\p8-night-test\project\export-check-show-me-three-short-examples-each-in-its-own-co.md`; the file: the title, "Exported from Cabinet Coder on …, model coder-medium.", `## You`, the question, `## Answer (coder-medium)`, the three blocks). Log: `call=export ms=9617 insert=1 chars=749`, no text.
- **Deviated:** (1) step 4, the export said **2026-12-20** at 00:36 on the 21st: the day was the UTC one. **Corrected:** `export.exportDay` gives the user's day; new test in `test/display-export.test.ts`; exported again: "on 2026-12-21". (2) Step 3, in the panel's narrow width the language of the `mermaid` block was drawn on two lines, "merma / id", since the new words took its room. **Corrected** in `media/panel.css` (the language and the words never cut, the bar goes to a second line); new test; seen whole after. (3) The test said the preview opens "beside"; it opens as a tab of the editor (D-104 says only `markdown.showPreview`): the test's words were changed.
- **Not shown:** nothing. Not of this lot, owed: `repositories.copyDay` (P7, D-083) also gives a UTC day.
