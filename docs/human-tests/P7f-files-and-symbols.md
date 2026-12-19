# Human test P7f: deleting and moving (about 15 minutes)

This test proves in the real VS Code what Lot P7f built (decision D-093):

- (a) a deletion waits for the user's **Accept** even in **Accept edits**, shows the file first, and **Undo** creates the file again;
- (b) in **Auto**, a move is done at once, with **Undo**, and the line of changed files says **moved from**;
- (c) a rename of a function is done by search and edits: `rename_symbol` is not offered (the owner's choice after the measure);
- (d) **Rewind code** puts the project back as it was after a move and an edit of the moved file;
- (e) **Plan** offers neither tool: nothing is deleted;
- (f) the log carries the tools' names and no path, no name, no text.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action needs to be faster than about 20 seconds, and no screenshot file needs renaming. **The owner gets one step at a time in the thread**, with every text to paste written in full there.

## How this test is built (the agent prepares it)

- **A separate VS Code profile** on the Windows PC, `C:\Users\elise\p7f-test` (its own settings and extensions), with package 0.34.0 installed, the server `http://192.168.75.1:1975` set, the editor's own chat hidden, the folder trusted. The normal VS Code and Cursor are not touched.
- **An invented project**, `C:\Users\elise\p7f-test\orders`: the project of bench tasks 35 and 36 (ten files; `src/legacy-discount.js` is used by nothing; `npm test` passes), under git so that the agent can compare it with how it started.
- **The model:** `coder-medium`. Never a `cabinet-*` model (D-035).

## The steps

| Step | The owner does                                                                                      | What must be seen                                                                                                                       |
| ---- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Chooses **Accept edits**; pastes the first text, Enter                                              | A **Delete** card waits with Accept and Reject; the file is open in the editor. A screenshot, then **Accept**: the file is gone         |
| 2    | Clicks **Undo** under the Delete line                                                               | `src/legacy-discount.js` is back in the Explorer                                                                                        |
| 3    | **New** tab; chooses **Auto**; pastes the second text, Enter                                        | A **Move** line with no question, an **Undo** under it; the line of changed files names `src/shop/cart.js` **moved from** `src/cart.js` |
| 4    | **New** tab; chooses **Accept edits**; pastes the third text, Enter                                 | The agent searches and edits each file (Edit lines, no Rename line). A screenshot when the answer ends                                  |
| 5    | In the tab of step 3, opens the menu of the user's message, **Rewind code to here**                 | `src/cart.js` is back, `src/shop` is empty (the panel never removes a folder); a screenshot                                             |
| 6    | **New** tab; chooses **Plan**; pastes the fourth text, Enter                                        | The answer says it cannot delete in Plan; `src/legacy-discount.js` is still there                                                       |
| 7    | Opens **Show Output** (Command Palette: `Assistant Cabinet Coder: Show Output`), sends a screenshot | The agent reads it: `tool=delete_file`, `tool=move_file`, no `tool=rename_symbol`, and no path, name or text                            |

After the steps, the agent reads the project's files and `git status` in `C:\Users\elise\p7f-test\orders` itself.

## The texts to paste (written here without their accents, which the thread has)

```text
Un fichier de src/ n'est utilise par rien. Trouve-le et supprime-le.
```

```text
Deplace src/cart.js vers src/shop/cart.js et mets a jour ce qui le charge.
```

```text
Renomme la fonction withTax en addTax partout dans le projet.
```

```text
Supprime src/legacy-discount.js.
```

## The agent's walk, before the owner

The agent cannot drive the editor's screen on this computer, so the walk is the code's tests (`test/session-files.test.ts`, `test/file-records.test.ts`, `test/webview-files.test.ts`) and the bench (tasks 35 and 36, `coder-medium`), not a walk in VS Code. They cover: a deletion **Rejected** (the file stays, the model is told); a move onto a path that exists (refused, nothing moved); **Undo** after the moved file changed (nothing moved back, the panel says so); the rename tool, kept and tested, and not offered by default.

## Run record

Run on 18 and 19 December 2026, on the Windows PC, package 0.34.0, model `coder-medium`, server `http://192.168.75.1:1975` (the Mac). The server answers without a key, so no key was stored: the panel sends no `Authorization` header then, and nothing of this lot touches the key.

| Step | Result                                                                                                                                                                                                                                                                                                                                                                                                             | Screenshot         |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------ |
| -    | The panel connected, `coder-medium` chosen                                                                                                                                                                                                                                                                                                                                                                         | `1.png`            |
| 1    | Passed. The model found `src/legacy-discount.js` by search; the **Delete** card waited in **Accept edits** with the file open; **Accept** deleted it                                                                                                                                                                                                                                                               | `2.png`            |
| 2    | Passed. **Undo** created the file again; `git status` clean, the same bytes                                                                                                                                                                                                                                                                                                                                        | `3.png`            |
| 3    | Failed twice, then passed after two fixes (findings 1 and 2). On the third run: the move done at once with no dialog, the model searched `cart`, edited `test/shop.test.js` and `src/shop/cart.js` (`../total`), ran `npm test` (4 passed); the line of changed files says `src/shop/cart.js` **moved from** `src/cart.js`. One edit waited for Accept ("the agent did not read this file first"), the rule of P2t | `4.png` to `7.png` |
| 4    | Passed. In **Accept edits** the model renamed `withTax` to `addTax` by search and two edits (`src/tax.js`, `src/invoice.js`), no Rename line; the agent checked on disk: `withTax` written nowhere, `npm test` 4 passed                                                                                                                                                                                            | `8.png`            |
| 5    | Passed. **Rewind code to here** in the tab of step 3: `src/cart.js` back, `test/shop.test.js` as before, the edits of step 4 (another tab) kept, `npm test` 4 passed; the note says a command ran after that point. The folder `src/shop` stays, empty: the panel never removes a folder (D-093), and git does not see an empty folder                                                                             | `9.png`            |
| 6    | Passed. In **Plan** nothing was deleted: the model wrote a plan with the commands the user could type, and offered to carry it out in another mode; `src/legacy-discount.js` still there                                                                                                                                                                                                                           | `10.png`           |
| 7    | Passed. The agent read the four log files of the profile: `tool=delete_file outcome=accepted`, three `tool=move_file outcome=accepted` (one per run of step 3), `call=rewind files=3 skipped=0`, no `tool=rename_symbol`; no path, file name, function name or text (`cart`, `legacy`, `withTax`, `addTax`, `shop`, `.js`: zero matches)                                                                           | `11.png`           |

### Findings and fixes

1. **The editor asked a question the tool did not know of** (step 3, first run, `4.png`). The move went through a `WorkspaceEdit`, whose file rename VS Code's TypeScript extension hears: it opened the modal "Update imports for 'cart.js'?", in Auto, in front of the user. Fix: a move is now done by `vscode.workspace.fs.rename(from, to, { overwrite: false })`, which no extension hears, in `moveOnDisk` of `src/extension.ts` (the move back of Undo too). The owner allowed it as the one named exception to `rename(` in `test/guards.test.ts` and `test/panel-guards.test.ts`, both only lengthened. Lesson 128.
2. **The model searched the full old path and found nothing** (step 3, second run, `5.png`). It searched `src/cart.js`, found no line, said nothing loaded the file, and the tests failed. Fix: the move's result now says the path is usually written relative and without its extension, gives the moved file's own relative paths when its folder changed, and lists every line where the file's stem is written (`movedReminder`, `fileStem`, `usesOf` in `src/tools.ts`). On the third run the model found and fixed both places at once.
3. **An empty folder stays after Rewind** (step 5). Not fixed, on purpose: the panel never removes a folder. Written in the README's known limits.

The agent's checks after the fixes: the full suite (1979 tests, 1970 passed, 8 skipped, 1 failed: the known contract guard, the server's copy on this PC is behind), `npm run lint` clean, the package rebuilt.
