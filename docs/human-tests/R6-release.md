# Human test R6: what a person sees of the switches turned on, and version 1.9.0 (about 10 minutes)

This test proves in the real VS Code what Lot R6 turned on in the panel (decision D-151 points 1 and 2) and that the package of 1.9.0 works:

- (a) **a whole file replaced by one edit** (an empty old text on a file that exists) opens **on its review**, with the lines it changes, and is applied on **Accept**;
- (b) **a command stopped twice at its time limit is not run a third time**: the panel answers the model itself and says so under the answer;
- (c) the log carries `rerun=1` on that call, and codes and counts only.

What it leaves out, and why: the bounded list of a mission and the count of repeats that starts again at a mission's next step show nothing on the screen (held by `test/bounded-decomposition.test.ts` and `test/repeats-after-next-step.test.ts`); the hand-over of a `careful` model needs a conversation that fills the window (held by `test/profile-hand-over.test.ts`, measured in R5). **None of the five fixes of D-151 point 3 is in this test: the measure kept none (D-151 point 8), they are off in the panel.**

Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no step needs an action faster than about 20 seconds, nothing is asked of the owner's eyes during a few seconds, and no screenshot file is renamed. **The owner gets one step at a time in the thread**, with every text to paste written in full there.

## How this test is built (the agent prepares it)

- **A separate VS Code profile** on the Windows PC, `C:\Users\elise\r6-test\data` and `C:\Users\elise\r6-test\ext`, with `assistant-cabinet-coder-1.9.0.vsix` installed there only (the owner's own profile still holds 1.0.0, checked after the install, lesson 195), the server address `http://127.0.0.1:8099`, discovery off, the first mode **Manual**, workspace trust off, the editor's own AI features off, theme Dark Modern. The normal VS Code and Cursor are not touched.
- **The stub**, started by the agent on this PC (`node out/test/stub-gateway/run.js --mode profiles-server --port 8099`), lists `coder-medium` (the default, profile **careful**) and `coder-large`, and plays the model with its scenario `agent-commands`: each line of the fenced script in the message is one call of the model (`<` reads a file, `~` proposes an edit, `$` asks for a command). The Mac AI server is not used.
- **One invented project**, `C:\Users\elise\r6-test\shop`: `package.json`, `notes.txt` (three lines of opening hours) and `wait.js` (a program that writes one line with the time and never ends). The agent opens the window on `shop` itself, with the panel open; the owner's steps begin there.
- **The package** (built once, lesson 167): `assistant-cabinet-coder-1.9.0.vsix`, 74 files, 683 150 bytes (667.14 KB), SHA-256 `52b3ec45daaed46286668d7d263ef140a8c496c3e6eaac4ac34142a2d9c1d34b`. Its files: `extension.vsixmanifest`, `[Content_Types].xml`, `extension/package.json`, `extension/readme.md`, `extension/LICENSE.txt`, `extension/images/icon.png` and `panel.svg`, `extension/media/panel.css` and `panel.js`, and the 65 files of `extension/out/src/`. Nothing of `test/`, `docs/` or the bench is in it.

## The steps

| Step | The owner does                                                                                                                                                                                                                                                                                                                                                                                                                                      | What must be seen                                                                                                                                                                                                                                                                                                                                                                 |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | In the **Cabinet Coder** panel on the right, paste text A, Enter; wait until the middle of the window shows **notes.txt (proposed change)**; a screenshot; then click the green tick **Accept** on the line **Edit notes.txt** in the panel; wait until the arrow is back; a screenshot                                                                                                                                                             | First screenshot: the review of the whole file, line 2 in red (**Monday to Friday, 9 to 17**) and in green (**Monday to Saturday, 9 to 18**), the two other lines unchanged. Second screenshot: **Edit notes.txt, accepted**; under the answer **1 file changed, +1 -1, notes.txt**                                                                                               |
| 2    | Click the **+** at the top of the panel; paste text B, Enter; on the card **Command, node wait.js** click **Run**; wait about two minutes, until the card says **The command has run for a long time. Wait, or stop it?**; click **Stop** on that card (not the blue square at the bottom); a second card asks: click **Run**; wait about two minutes for the same question; click **Stop** on the card; wait until the arrow is back; a screenshot | Two cards **Command, stopped after a long time, node wait.js**, and **no third card**; the stub's answer begins **The last result I read starts with: Not run again: this command was stopped twice because it took too long, and no file was edited, created, deleted or moved since...**; under it **Last command: node wait.js (not run again, no file changed)**; **3 steps** |

In both steps a card **Mission, 1 requirement, R1 The change** shows under the answer, with **Not covered by a requirement: Can you play this script?**: it is the stub's list of the message (one requirement for the fenced script), not what this test looks at.

After step 2 the agent reads the profile's log itself (purpose c) and `notes.txt`.

## The texts to paste

Text A:

````text
Can you play this script? [stub:agent-commands]
```
< notes.txt
~ notes.txt |  | Opening hours\nMonday to Saturday, 9 to 18\nClosed on Sunday\n
```
````

Text B (the second command line holds two spaces after `node`: the same command in another spelling):

````text
Can you play this script? [stub:agent-commands]
```
$ node wait.js
$ node  wait.js
$ node wait.js
```
````

## The agent's walk, before the owner (lesson 147)

Played by the agent on 1 January 2027 (18:20 to 18:50, Paris time) in the installed VS Code started with its own `--user-data-dir` and `--extensions-dir` in the agent's scratch folder (lesson 195: the owner's profile still held only 1.0.0 afterwards, checked), with `assistant-cabinet-coder-1.9.0.vsix` installed there only, against the stub. Driven through the window's DevTools port; the panel's text read in its frame, three screenshots read.

- **Step 1, text A:** **Read notes.txt, lines 1-3 of 3**, then **Edit notes.txt** waiting, and the editor opened **notes.txt (proposed change)** with line 2 red and green and lines 1 and 3 unchanged. After **Accept**: **Edit notes.txt, accepted**, the stub's answer **The last result I read starts with: The user accepted the edit: it was applied to notes.txt.**, the line **Not checked: 1 file changed, and no test, build or lint ran after the last change.**, **1 file changed, +1 -1, notes.txt**; the file on disk holds the three new lines.
- **Step 2, text B:** two cards stopped after a long time (2:08 each on the card's clock), no third card, **Worked 4 min 17 s · 3 steps**, the answer and the line **Last command: node wait.js (not run again, no file changed)** as the table says. Log: `call=tool ... tool=run_command outcome=stopped` twice, then `call=tool ms=0 rerun=1 tool=run_command outcome=failed`.
- **What the walk changed in the test (three tries before the right one).** A first text A without a fence gave a card **Mission, 3 requirements** waiting for **Start**: the script goes in a fence, which the list does not split. A first text B asked `node wait.js` three times alike: the third was refused by the older guard (**same call repeated, not run again**, since P2r), before the rule of this lot is ever asked. A second one put `node --version` between the runs: a command that ended by itself starts the count of stops again (it may have changed a file), so the third run was asked. **The rule of D-149 reaches a person only when the model asks the same command in another spelling** (as `coder-compact` did on task 51 in R5): text B's second line does that with two spaces. Written in D-151 point 10.
- **(c) the walk's log:** 71 lines; searched for `wait.js`, `notes.txt`, `Opening`, `Saturday`, `4010` and `node --version`: nothing. Codes, durations and counts only.

## Run record

Played by the owner on 1 January 2027 (19:37 to 19:49, Paris time) in the window the agent opened on `C:\Users\elise\r6-test\shop` (VS Code 1.151.1, `assistant-cabinet-coder-1.9.0.vsix`, the stub). Five screenshots, sent as they were. **Passed.**

- **Matched, step 1 (screenshots 1 and 2):** the review **notes.txt (proposed change)** with line 2 red (**Monday to Friday, 9 to 17**) and green (**Monday to Saturday, 9 to 18**), lines 1 and 3 unchanged; after **Accept**, **Edit notes.txt · accepted**, the stub's answer, **Not checked: 1 file changed...**, **1 file changed +1 -1**. The owner played the step twice: she missed the first screenshot, went back with a fork of the conversation (the file put back as it was) and played it again in the tab **Fork: Can you play th...**; both runs are in the log (`tool=propose_edit outcome=accepted` twice, `call=tab ... action=fork` between them). `notes.txt` on disk holds the three new lines.
- **Matched, step 2 (screenshots 3 to 5):** the first card at its question **The command has run for a long time. Wait, or stop it?** (2:09), then the first card **stopped after a long time** and the second (`node  wait.js`, two spaces) at the same question, then **Worked 5 min 03 s · 3 steps**, the answer **The last result I read starts with: Not run again: this command was stopped twice because it took too long...** and **Last command: node wait.js (not run again, no file changed)**; no third card, and the terminal shows two runs only.
- **Deviated:** nothing.
- **Purpose (c), read by the agent:** the profile's log, 37 lines: `tool=run_command outcome=stopped` twice, then `call=tool ms=0 rerun=1 tool=run_command outcome=failed`; searched for `wait.js`, `notes.txt`, `Opening`, `Saturday`, `4010` and `play this`: nothing. Codes, durations and counts only.
- **Not shown:** what the test leaves out (its first section).
- **Cleanup (D-079):** the agent closed the test window and the stub, removed `C:\Users\elise\r6-test`, its scratch folder and the measures' folders outside the repository, and checked the owner's profile (still 1.0.0 only).
