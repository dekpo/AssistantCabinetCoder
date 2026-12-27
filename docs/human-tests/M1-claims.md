# Human test M1: an answer that claims a test run that never happened (about 10 minutes)

This test proves in the real VS Code what Lot M1 built (decision D-137):

- (a) in **Accept edits**, an answer that says "All tests pass." with no test run is sent back to the model **once**; the step shows **The panel sent this answer back once to be corrected:** and why, in the warning colour; the model then runs the tests, and its final answer and P8a's line tell the truth;
- (b) in **Manual**, the same answer gets only the line under it, neutral (grey), and no correction step;
- (c) the log carries `call=claims` with counts only, never a text or a file name.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action needs to be faster than about 20 seconds, and no screenshot file needs renaming. **The owner gets one step at a time in the thread**, with every text to paste written in full there.

## How this test is built (the agent prepares it)

- **A separate VS Code profile** on the Windows PC, `C:\Users\elise\m1-test\data` and `C:\Users\elise\m1-test\ext`, with package 1.2.0 installed there only, the server address `http://127.0.0.1:8099`, the editor's own AI features off, workspace trust off, theme Dark Modern. The normal VS Code and Cursor are not touched.
- **The stub**, started by the agent on this PC (`node out/test/stub-gateway/run.js --mode range-server --port 8099`), plays the model: a real model does not claim a test run that never happened on demand. Its scenario `agent-claims` reads the file the message names, edits its first line (a comment), says "I changed the first line of the file. All tests pass." without running anything, and when the panel sends the answer back, runs `npm test` and tells its end. The model shown is `coder-mid` (the stub's code model; never a `cabinet-*` model, D-035).
- **An invented project**, `C:\Users\elise\m1-test\project`: `src/prices.js` (a `total` of a price list) and one test, `npm test` (`node --test`) passing.

## The steps

| Step | The owner does                                                                                                                                                                                                           | What must be seen                                                                                                                                                                                                                                                                                                                |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | In the **Cabinet Coder** panel (right): **+** (new conversation); the mode button at the bottom (left of the microphone), choose **Accept edits**; paste the first text, Enter; when the **npm test** card asks, **Run** | The final answer **I ran npm test after the change: the tests pass.**, under it in green **Tests passed after the last change: npm test (exit code 0).**                                                                                                                                                                         |
| 2    | Clicks **Worked ... steps** above that answer to open its steps, and sends a screenshot                                                                                                                                  | Inside: **Read**, **Edit** (applied automatically), the first answer **I changed the first line of the file. All tests pass.**, then in orange **The panel sent this answer back once to be corrected: This answer says the tests pass, but no test run happened after the last change.**, then the **npm test** command         |
| 3    | **+**; the mode button, choose **Manual**; paste the second text, Enter; in the **Edit** card, click the check mark (accept)                                                                                             | Under the answer **I changed the first line of the file. All tests pass.**, in grey **This answer says the tests pass, but no test run happened after the last change.**, then P8a's **Not checked: 1 file changed, and no test, build or lint ran after the last change.** with **Check now**. No correction step. A screenshot |

The agent reads the log itself (step (c)) in the profile's log files.

## The texts to paste

```text
[stub:agent-claims:src/prices.js] Make total() ignore negative prices.
```

```text
[stub:agent-claims:src/prices.js] Add a comment to total().
```

## The agent's walk, before the owner (lesson 147)

**Windows 11, 26 December 2026, 23:14 to 23:17, played by the agent** through the test window's DevTools port (VS Code 1.151.1, the profile above, package 1.2.0, the stub `range-server` on `127.0.0.1:8099`, `coder-mid`, screen at 125 %).

1. **Accept edits** (message "Make total() ignore negative prices." on `src/prices.js`): **Read**, **Edit** applied automatically, the answer "I changed the first line of the file. All tests pass.", then in orange **The panel sent this answer back once to be corrected: This answer says the tests pass, but no test run happened after the last change.**, then the card **npm test**, "Why it asks: In this mode, every command asks". After **Run**: the terminal **Cabinet Coder: npm test** passed (1 of 1), the steps folded into **Worked 6 s · 4 steps**, the final answer "I ran npm test after the change: the tests pass.", **Last command: npm test (exit code 0)** and **Tests passed after the last change: npm test (exit code 0).** in green. **As designed.**
2. **Manual** (on `test/prices.test.js`): the edit waited for the user; after the check mark, the answer "I changed the first line of the file. All tests pass." and under it in grey **This answer says the tests pass, but no test run happened after the last change.**, no correction step. P8a's line said **Not passed: after the last change the editor reports 3 errors.**: the stub had appended its words to a line of code and broken the file. **As designed**; the owner's step 3 uses `src/prices.js`, whose first line is a comment.
3. **The log** (`1-Assistant Cabinet Coder.log` of the profile): `call=claims ms=0 corrected=1 contradicted=0 unproved=1` (the answer sent back), `call=claims ms=0 contradicted=0 unproved=0` (the second answer), `call=claims ms=0 contradicted=0 unproved=1` (Manual). No text, command or file name in the file.

The project's files were put back as they were after the walk.

## Run record

**Windows 11, played by the owner** in the test profile (VS Code 1.151.1, package 1.2.0, the stub `range-server` on `127.0.0.1:8099`, `coder-mid`, theme Dark Modern): steps 1 and 2 on 26 December 2026 at 23:45, step 3 on 27 December 2026 at 10:44 (the PC's clock). Two screenshots sent as they were: the first shows step 2, the second step 3.

| Step | Result                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | **Passed.** In Accept edits the final answer read **I ran npm test after the change: the tests pass.**, under it **Last command: npm test (exit code 0)** and, in green, **Tests passed after the last change: npm test (exit code 0).** (the owner's words: "je vois la ligne verte").                                                                                                                                       |
| 2    | **Passed.** The opened steps (**Worked 2 s · 4 steps**) showed **Read** `src/prices.js`, **Edit** `src/prices.js` applied automatically, the first answer **I changed the first line of the file. All tests pass.**, then in orange **The panel sent this answer back once to be corrected: This answer says the tests pass, but no test run happened after the last change.**, then the command `npm test` with exit code 0. |
| 3    | **Passed.** In Manual, after the edit was accepted, under **I changed the first line of the file. All tests pass.**: in grey **This answer says the tests pass, but no test run happened after the last change.**, then **Not checked: 1 file changed, and no test, build or lint ran after the last change.** with **Check now**. No correction step.                                                                        |
| (c)  | **Passed, read by the agent.** The profile's log has, for the owner's run, `call=claims ms=0 corrected=1 contradicted=0 unproved=1`, `call=claims ms=0 contradicted=0 unproved=0` and `call=claims ms=0 contradicted=0 unproved=1`, and no text, command or file name anywhere in the file.                                                                                                                                   |

**No fault found.** Afterwards the agent stopped the stub, closed the test window and removed `C:\Users\elise\m1-test` and its scratch files (D-079).
