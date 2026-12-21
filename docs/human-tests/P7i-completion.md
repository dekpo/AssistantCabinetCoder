# Human test P7i: completion while typing (about 20 minutes)

Lot P7i (decision D-118) shows a short grey suggestion at the cursor while one types, from the server's model `coder-complete`, accepted with **Tab**. This test proves in the real VS Code for Windows:

- (a) with the setting on and a server that offers completion, the mark **Complete** shows in the status bar;
- (b) after a pause in typing, a grey suggestion appears at the cursor, and **Tab** writes it;
- (c) a file whose name says it holds secrets (`.env`) and a file that `.gitignore` leaves out get nothing;
- (d) one click on the mark pauses it (nothing grey), a second click resumes it;
- (e) the log holds counts and durations only: no code, no file name, no language;
- (f) the owner's judgement: is the grey text helpful or in the way, fast enough, in a file of her own choice.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action faster than about 20 seconds, no screenshot to rename.

## How this test is built (the agent prepares it)

- **A separate VS Code profile** (`--user-data-dir`, `--extensions-dir`) in the agent's temporary folder, with the package 0.48.0, the settings `assistantCabinetCoder.serverUrl` `http://192.168.75.1:1976` (the server's development server on the Mac), `assistantCabinetCoder.completion` `true`, theme Dark Modern, workspace trust off for the test folder, and VS Code's own AI features off (`chat.disableAIFeatures`), so that no other suggestion mixes in.
- **A project folder** holding `shop.py` (two functions, each with only its docstring), `.env` (one invented line), `.gitignore` (`build/`) and `build/gen.py`.
- **The server:** the development server `:1976` must be started on the Mac (the owner's part); `GET /ide/v1/models` says `features.completion: true`.

## The steps

| Step | The owner does                                                                                                                            | What must be seen                                                                          |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| 1    | Starts the test window with the command the agent gives; waits until the status bar shows **Cabinet: connected**; a screenshot            | **Complete** with a small sparkle at the right of the status bar                           |
| 2    | In `shop.py`, clicks at the end of line 5 (`"""Return the sum of a and b."""`), presses **Enter**, waits a few seconds; a screenshot      | A grey `return a + b` on the new line                                                      |
| 3    | Presses **Tab**                                                                                                                           | The line is written in normal colour                                                       |
| 4    | Opens `.env` in the Explorer, clicks at the end of its line, presses **Enter**, types `API_`, waits a few seconds; a screenshot           | Nothing grey                                                                               |
| 5    | Opens `build` then `gen.py` in the Explorer, clicks at the end of its last line, presses **Enter**, waits; a screenshot                   | Nothing grey                                                                               |
| 6    | Clicks **Complete** in the status bar; back in `shop.py`, clicks at the end of the last docstring, presses **Enter**, waits; a screenshot | The mark shows a crossed circle; nothing grey                                              |
| 7    | Clicks the mark again; presses **Escape**, then **Enter** once more, waits; a screenshot                                                  | The sparkle is back; a grey suggestion appears                                             |
| 8    | Opens a code file of her own choice (any project, any language), types normally for two or three minutes                                  | Her judgement in a sentence or two: helpful or in the way, fast enough, right often enough |

The agent checks by itself: the screenshots and the extension's log (`call=completion` with counts and durations only, at most one line a minute; never a word of code or a file name).

## Run record

- **Date and versions:** 21 December 2026, 19:15 to 19:19 (Paris), VS Code for Windows (the user installation of this PC), a profile in the agent's temporary folder, package 0.48.0, `coder-complete` on the Mac's development server `:1976` (`status ok`, 17 models). **Played by the agent through the window's DevTools port** (lesson 147): real clicks and key presses in the editor, the grey text read from the editor's page, a screenshot after each step.
- **Matched:** step 1 (the mark **Complete** with its sparkle, its tooltip "Assistant Cabinet Coder completes while you type: the code around the cursor is sent to the server at each pause. Click to pause."); steps 2 and 3 (after the docstring of `add` and **Enter**, the grey `return a + b`; **Tab** wrote it); step 4 (`.env`: nothing grey after **Enter**, four spaces and `API_`); step 5 (`build/gen.py`: nothing grey); step 6 (one click: the mark became a crossed circle, its tooltip "Completion while typing is paused: nothing is sent..."; **Enter** at the end of `shop.py` gave nothing); step 7 (a second click: the sparkle back; after the docstring of `total`, a grey suggestion; **Escape** took it away). The log: `call=completion ms=205 asked=2 shown=1 cached=0 cancelled=0 busy=0 failed=0 paused=0 slow_ms=205`, then one line a minute later with `asked=1 shown=1`; no word of the code, no file name, no language in it. The two requests of the first minute are step 2 and the one VS Code asks by itself after **Tab** (an empty answer, shown as nothing); none for `.env` nor `gen.py`.
- **Deviated:** at step 7 the model suggested `return sum(idades)` (a Portuguese word in place of `prices`): a fault of the model at that place, not of the extension; to be seen again in the owner's own files (step 8).
- **Not shown:** step 8 (the owner's judgement); another completion extension (GitHub Copilot) side by side; an untrusted folder; a server without completion (nothing registered: tested without the editor, `test/completion.test.ts`); a busy server; the panel's model list without `coder-complete` (tested without the editor); macOS.

## Run record by the owner

- **Date and versions:** 21 December 2026, evening (Paris), the same test profile started by the owner with the agent's command, package 0.48.0, `coder-complete` on the Mac's development server `:1976`. Seven screenshots sent as they were: the window ready (step 1), the grey `return a + b` (step 2), the line written by **Tab** (step 3), `.env` (step 4), `build/gen.py` (step 5), `shop.py` paused (step 6), the grey suggestion after the resume (step 7).
- **Matched:** step 1 (**Cabinet: connected** and **Complete** with its sparkle); steps 2 and 3 (the grey `return a + b` after the docstring of `add`, written by **Tab**); step 4 (nothing grey in `.env`; the list "abc API_URL" seen there is VS Code's own word suggestions, not ours); step 5 (nothing grey in `build/gen.py`); step 6 (nothing grey after the pause); step 7 (a grey suggestion again after the second click). Step 8, her judgement in her own words: "useful and fast enough, but sometimes wrong".
- **Deviated:** at step 7 the model suggested `return sum(idades)` again, the same wrong word as in the agent's run: the model's answer at that place is stable, and wrong (D-118 point 6). The screenshots of steps 6 and 7 cut the right of the status bar, so the crossed circle was not seen on them; the pause and the resume are shown by what was and was not suggested.
- **Not shown:** as in the agent's run, apart from step 8.
