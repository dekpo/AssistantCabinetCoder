# Human test P8h: Edit Selection, the edit in place (about 15 minutes)

Lot P8h (decision D-103, the night of 20 to 21 December 2026) added **Edit Selection**: select lines, press a key, say what should change, and the change comes back in the review's diff, without the panel. This test proves in the real VS Code for Windows what the owner can see of it:

- (a) **Ctrl+Alt+K** on selected lines opens a box at the top, named with the lines; the change comes back in the diff with its bars; **Accept** changes the file, unsaved, and **Ctrl+Z** takes it back;
- (b) without a selection, the function around the cursor is selected before the box opens;
- (c) **Escape** while the model writes stops it, nothing changed;
- (d) **Continue in the Panel** opens a new conversation with the reference and the words in the message box, not sent;
- (e) a file changed before Accept is never overwritten: the editor says so in plain words.

The agent walked first what it can without the owner's screen: the build, the package and its manifest (the key `ctrl+alt+k`, Escape while a change is written), the new test file `test/inplace.test.ts` (2 166 tests, 0 fail). **Measured once the Mac woke (21 December, about 00:20):** the twenty small changes in three languages, run and checked: `coder-mini` 17 of 20 right in 0.31 s (median), `coder-medium` 19 of 20 in 0.82 s, every change under 1.6 s (D-103 point 10). **A choice for the morning:** the command is not in the editor's right-click menu, because a test of the review keeps that menu for the review's commands (D-103 point 3). Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action needs to be faster than about 20 seconds (step 3 gives the model a long text to write, so the 20 seconds are there), and no screenshot file needs renaming. **The owner gets one step at a time in the thread**, with every text to paste written in full there.

## How this test is built (the agent prepares it)

- **A separate VS Code profile** on the Windows PC, `C:\Users\elise\p8-night-test` (its own settings and extensions), the night's last package installed, the server `http://192.168.75.1:1975`, theme Dark Modern, the editor's own chat hidden. The normal VS Code and Cursor are not touched. The agent starts the window itself, with the file below open, and closes it at the end.
- **An invented project**, `C:\Users\elise\p8-night-test\project`, with `src/shop.js`:

```js
export function total(items) {
  let sum = 0;
  for (const item of items) {
    sum += item.price * item.quantity;
  }
  return sum;
}

export function label(item) {
  return item.name + " (" + item.quantity + ")";
}
```

- **The model:** `coder-medium`, chosen in the panel first. Never a `cabinet-*` model (D-035).

## The steps

| Step | The owner does                                                                                                                                                                                                                                                                      | What must be seen                                                                                                                                     |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | In `src/shop.js`, selects lines 2 to 6 (from `let sum` to `return sum;`), presses **Ctrl+Alt+K**, pastes text 1, Enter; when the diff opens, a screenshot; then **Accept** (the check mark in the diff's title); a screenshot of `shop.js`; then **Ctrl+Z** in it, and a screenshot | The box is named **Edit lines 2 to 6**; the diff shows `reduce`; after Accept `shop.js` has it, its tab marked unsaved; after Ctrl+Z the loop is back |
| 2    | Clicks inside `label` (no selection), presses **Ctrl+Alt+K**; a screenshot of the box; pastes text 2, Enter; when the diff opens, **Reject** (the arrow in its title)                                                                                                               | Before the box, lines 9 to 11 are selected and the box says **Edit lines 9 to 11**; after Reject the file is as it was                                |
| 3    | Selects lines 1 to 7, presses **Ctrl+Alt+K**, pastes text 3, Enter; as soon as the notification **Cabinet Coder is ...** shows, clicks in the file and presses **Escape**                                                                                                           | The status bar says **Stopped: nothing was changed.**; no diff opens                                                                                  |
| 4    | Selects lines 9 to 11, presses **Ctrl+Alt+K**, pastes text 2, Enter; when the diff opens, clicks **Continue in the Panel** in the notification at the bottom right; a screenshot of the panel                                                                                       | A new tab in the panel, its message box holding `@src/shop.js#9-11` and the words of text 2, nothing sent                                             |
| 5    | Back in the diff of step 4 (its tab is still open), types any letter at the end of `shop.js` itself (the file's own tab), then **Accept** in the diff; a screenshot                                                                                                                 | A warning: **The file changed while the change was written, or before it was accepted: nothing was applied.**; the file keeps only the typed letter   |

## The texts to paste

Text 1:

```text
use reduce instead of the loop
```

Text 2:

```text
use a template string
```

Text 3:

```text
add a JSDoc comment above each line of these functions explaining it in detail, with an example for each
```

The agent checks by itself, after each step: the log (`call=edit_in_place end=shown` in steps 1, 2 and 4, `end=stopped` in step 3, never a text), that no conversation was saved by steps 1 to 3, and, at the end, that `src/shop.js` is put back (the profile is removed with the test).

## Run record

- **Date and VS Code version:** 21 December 2026, 00:30 to 00:33 (Paris), VS Code 1.151.1 for Windows, the profile `C:\Users\elise\p8-night-test`, package 0.42.0, `coder-medium` on the Mac's server. **Played by the agent through the window's DevTools port**, as P8g's (lesson 147); real keys (Ctrl+G, Shift+Down, Ctrl+Alt+K, Escape, Ctrl+Z) and clicks on the diff's title and the notification.
- **Matched:** step 1 (the box **Edit lines 2 to 6**; the diff `src/shop.js (proposed change)` with the loop's four lines struck and one line `let sum = items.reduce((acc, item) => acc + item.price * item.quantity, 0);`; **Accept**: `shop.js` changed, its tab marked unsaved, the file on disk unchanged, the status bar "Changed. The editor's Undo takes it back."; Ctrl+Z: the loop back, the tab clean); step 2 (a click in `label`, no selection: lines 9 to 11 selected and the box **Edit lines 9 to 11**; the diff with a template string; **Reject**: the file as it was); step 3 (lines 1 to 7, text 3; the notification "Cabinet Coder is writing the change (Escape stops it)"; Escape in the file: **Stopped: nothing was changed.**, no diff, the file unchanged); step 4 (**Continue in the Panel**: a new tab, its message box `@src/shop.js#9-11 use a template string`, the pill `src/shop.js#9-11 whole`, nothing sent); step 5 (a letter typed at the end of `shop.js`, then Accept in the diff: "The file changed while the change was written, or before it was accepted: nothing was applied. Try again on the file as it is now."; the file kept only the letter, taken back after). Log: `call=edit_in_place ... end=shown` (steps 1, 2, 4, with `first_ms=169` to `176`), `end=stopped` (step 3), no text; no conversation saved by steps 1 to 3 (four saved, all P8g's).
- **Deviated:** none of the product. The agent's own first selection of step 1 ended inside line 7 (Home went to the indentation), so the box said **Edit lines 2 to 7**; closed with Escape (`end=no_instruction` in the log) and selected again.
- **Not shown:** nothing. Seen in passing: the notification of a shown change stays after Reject (VS Code cannot close a notification it showed); the diff's document reads "UTF-8 with BOM" in the status bar, as P8f's plan did (in memory, harmless).
