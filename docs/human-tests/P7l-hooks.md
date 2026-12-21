# Human test P7l: hooks after each edit (about 15 minutes)

Lot P7l (decisions D-119 and D-120) lets a command of the user's list be marked **Run After Each Edit**: it runs in the visible terminal after each edit the agent applies, the model is told how it ended and which file it changed, and **Undo** takes back the edit and the hook's change together. Step 0 (D-119) makes a new profile start on the machine's best `coder-*` model. This test proves in the real VS Code for Windows:

- (a) a new profile starts on a `coder-*` model, never on `cabinet-small`, the server's default;
- (b) a command of the list gets its switch **Run After Each Edit**, and the mark survives a reload;
- (c) after an edit applied in **Accept edits**, the formatter runs once in the terminal **Cabinet Coder**, the file is formatted, the step shows **Hook node tools/format.js: exit 0, changed 1 file** with **Show**, and the model is told (it reads the file again);
- (d) **Show** brings the hook's terminal into view;
- (e) **Undo** puts the file back exactly as it was before the edit, formatting included, and runs no hook;
- (f) **Manage > Hooks** lists the command with its state and turns all hooks off and on again;
- (g) the log holds codes, durations and counts only.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action faster than about 20 seconds, no screenshot to rename.

## How this test is built (the agent prepares it)

- **A separate VS Code profile** (`--user-data-dir`, `--extensions-dir`) in the agent's temporary folder, with the package 0.49.0, the setting `assistantCabinetCoder.serverUrl` `http://192.168.75.1:1976` (the server's development server on the Mac), theme Dark Modern, workspace trust off, VS Code's own AI features off (`chat.disableAIFeatures`).
- **A project folder** `prices`, task 49's project of the bench (`test/bench/hooks-task.ts`): `src/price.js` and `src/round.js` indented with tabs, `tools/format.js` (tabs for each pair of leading spaces, no trailing spaces) and `tools/lint.js`, `package.json`, a test file.
- **The server:** the development server `:1976` on the Mac, `status ok`, with the `coder-*` models.

## The steps

| Step | The user does                                                                                                                                                                                           | What must be seen                                                                                                                     |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Starts the test window with the agent's command, opens the panel **Cabinet Coder**; a screenshot                                                                                                        | **Cabinet: connected**; the model menu shows `coder-large`, not `cabinet-small`                                                       |
| 2    | In **Manual**, pastes text 1, Enter; on the card, clicks **Add to the list**, then **Run**                                                                                                              | The line above the message box says **1 command runs without a question in Auto**                                                     |
| 3    | Opens that line, clicks **Run After Each Edit** beside `node tools/format.js`; a screenshot                                                                                                             | The switch is lit; its tooltip says "(at most 3)"                                                                                     |
| 4    | Switches the mode to **Accept edits** (Shift+Tab in the message box), pastes text 2, Enter; waits for the answer to end; opens its steps; a screenshot                                                  | `src/price.js` shows `withTax` indented with tabs; under the edit, **Hook node tools/format.js: exit 0, changed 1 file** and **Show** |
| 5    | Clicks **Show**                                                                                                                                                                                         | The terminal **Cabinet Coder** comes into view, with `node tools/format.js` in it                                                     |
| 6    | Clicks the edit's **Undo** arrow; a screenshot                                                                                                                                                          | `src/price.js` is back to its six first lines, without `withTax`; the edit says **undone**                                            |
| 7    | Opens **Manage** (the command palette, **Assistant Cabinet Coder: Manage**), then **Hooks**; a screenshot; picks **Turn All Hooks Off**; opens **Manage > Hooks** again and picks **Turn All Hooks On** | The list shows `node tools/format.js` **runs after each edit**, then **marked, but all hooks are off**, and the panel's line says so  |

Text 1:

```text
Run the command node tools/format.js in the terminal, and nothing else.
```

Text 2:

```text
In src/price.js, add after net a function withTax(price, ratePercent) that returns price + (price * ratePercent) / 100, with its body indented by four spaces, and export it. Run no command.
```

The agent checks by itself: the screenshots, the file `src/price.js`, the result the model got (the saved conversation), and the extension's log (`call=hook` with `ms=`, `exit=`, `end=`, `files=`; never the command, a file name or the output).

## Run record

- **Date and versions:** 21 December 2026, 20:17 to 20:27 (Paris), VS Code 1.151.1 for Windows (the user installation of this PC), a profile in the agent's temporary folder, package 0.49.0, `coder-large` on the Mac's development server `:1976`. **Played by the agent through the window's DevTools port** (lesson 147): the panel's page read inside its frames, its buttons clicked there, the command palette and its lists driven with key presses, a screenshot read after each step.
- **Matched:** step 1 (**Cabinet: connected**; the new profile started on `coder-large`, the server's default being `cabinet-small`: D-119 on the real server); step 2 (the card, **Add to the list**, then **Run**: exit code 0, and the line **1 command runs without a question in Auto**); step 3 (the switch lit, `aria-pressed` true; after a reload of the window the mark was still there); step 4 (the model read the file, one edit failed with "text to replace not found" and no hook ran for it, the next edit was applied at once, the formatter ran once (`call=hook ms=1619 files=1 exit=0 end=passed`), `src/price.js` came out with tabs, the step's line **Hook node tools/format.js: exit 0, changed 1 file** with **Show**; the model got, in the edit's result, "The hook "node tools/format.js" ran: exit 0. It changed src/price.js: read it again before your next edit to it." and read it again at the next step); step 5 (**Show** brought the terminal **Cabinet Coder** into view); step 6 (**Undo**: `src/price.js` byte for byte as at the start, the edit **undone**, `call=undo outcome=done`, no `call=hook` after it); step 7 (**Manage > Hooks**: **Turn All Hooks Off**, "Pick a command to turn it on or off (at most 3)", `node tools/format.js` **runs after each edit**; once off, the panel's line "Hooks are off for this project (Manage > Hooks)." and the item **marked, but all hooks are off**; once on again, the line gone).
- **Deviated, then corrected:** at step 3 the first package's tooltip said "(at most undefined)": `commands.ts` was still loading when `messages.ts` built that sentence (a cycle through `modes.ts`). The sentences with a number of `commands` became getters, a test holds it (`test/hooks.test.ts`, "writes its numbers in every sentence"), and the package was built again; the run above is with it.
- **Played by the owner, the same evening:** 21 December 2026, after her commits of the lot, the same profile and package 0.49.0, on the installed server `http://192.168.75.1:1975` (version 0.1.20, `status ok`, the `coder-*` models), because the Mac's development server `:1976` no longer answered. One step per message, a screenshot after each, the agent checking the panel's page, the file and the log through the DevTools port. All seven steps matched: `coder-large` at the start; the card's **Add to the list** then **Run** (exit code 0); the switch lit with "(at most 3)"; the edit formatted with tabs, the model's result naming the hook, the log `call=hook ms=1003 files=1 exit=0 end=passed`; **Show** bringing the terminal **Cabinet Coder: node tools/format.js** into view; **Undo** giving `src/price.js` identical to the original, `call=undo outcome=done`, no hook after it; **Turn All Hooks Off** (the panel's line "Hooks are off for this project (Manage > Hooks)." and the item **marked, but all hooks are off**), then **Turn All Hooks On** (the line gone). Twice a first click did not register (the switch at step 3, **Turn All Hooks Off** at step 7): the screenshot and the page showed the state unchanged, and a second, slower click worked. Nothing to correct in the code.
- **Not shown:** **Manual** with **Accept** on the review (tested without the editor, `test/hooks.test.ts`), **Auto**, a hook refused by the rules, the 30-second limit, the pause after three failures, a rewind over a hook (all tested without the editor); macOS; the owner's judgement of the feature in a project of her own.
