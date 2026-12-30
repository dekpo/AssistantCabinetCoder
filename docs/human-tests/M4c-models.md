# Human test M4c: the rules adapted to each model (about 15 minutes)

This test proves in the real VS Code what Lot M4c built (decision D-143):

- (a) with `coder-medium` (profile **careful**) a requirement whose checks pass, even with a test written for it, stays **Implemented, not verified**, its line says that this model's measures do not let the panel call its work verified, and the card's note says the panel never says verified for this model;
- (b) with `coder-large` (profile **full**) the same work is **Verified**, with the usual note;
- (c) with `coder-large` a mission of three requirements is worked one requirement at a time by the orchestrator and ends with the completion gate's line;
- (d) with `coder-medium` the same mission is worked in one go, without the orchestrator: no gate line, every requirement **Implemented, not verified** with the careful line;
- (e) the log carries `profile=full` or `profile=careful` on `call=mission`, and counts only.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action needs to be faster than about 20 seconds, and no screenshot file needs renaming. **The owner gets one step at a time in the thread**, with every text to paste written in full there.

## How this test is built (the agent prepares it)

- **A separate VS Code profile** on the Windows PC, `C:\Users\elise\m4c-test\data` and `C:\Users\elise\m4c-test\ext`, with package `assistant-cabinet-coder-1.6.0.vsix` installed there only, the server address `http://127.0.0.1:8099`, discovery off, the first mode **Accept edits**, workspace trust off (every folder trusted), the editor's own AI features off, theme Dark Modern. The normal VS Code and Cursor are not touched.
- **The stub**, started by the agent on this PC (`node out/test/stub-gateway/run.js --mode profiles-server --port 8099`), lists `coder-large` and `coder-medium` (the server's default) and plays the model:
  - scenario `agent-verify` (one requirement): writes `test/total.test.js` in the panel's test step, then replaces `return 0;` in `src/total.js`;
  - scenario `agent-orchestrator` (three requirements): in each step of the orchestrator, adds ` [edited by the stub]` to the first line of the requirement's file, then calls `finish_requirement`; without the orchestrator (since this lot), the same three changes in one go after **Start**. Its closing sentence is the same in both cases ("Each requirement was worked in its own step."): a text of the stub, not of the panel.
- **Two invented projects**: `C:\Users\elise\m4c-test\total` (`package.json` with `"test": "node --test"`, `src/total.js` whose `total` returns 0) and `C:\Users\elise\m4c-test\mission` (the same `package.json`, `src/one.js` to `src/three.js` each starting with a comment of its name, and `test/basic.test.js`, a test that always passes).
- The agent opens the window on `total` itself; the owner's steps begin with that window open.

## The steps

| Step | The owner does                                                                                                                                                                                                                                                                                                                            | What must be seen                                                                                                                                                                                                                                                                                                                                                                       |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | If the **Cabinet Coder** panel is not open on the right, press **Alt+Y**; in the panel, check that the model is **coder-medium** and the mode **Accept edits**; paste text A, Enter; wait about 30 seconds, until the square Stop button turns back into the arrow; a screenshot                                                          | The card **1 requirement, 1 implemented**; R1 **Implemented, not verified** with **Last check: npm test: passed (exit code 0). Its checks passed, but the measures of this model do not let the panel call its work verified: check it yourself.**; the card's note **The work ended. For this model the panel never says verified, whatever its checks show (its measures, D-143)...** |
| 2    | Click **Undo all** under the card; click the **+** at the top of the panel; in the model list choose **coder-large**; paste text A again, Enter; wait about 30 seconds; a screenshot                                                                                                                                                      | The card **1 requirement, 1 verified**; R1 **Verified** with **Last check: npm test: passed (exit code 0)**; the card's note **The work ended. Verified means the panel's own checks passed after the last change and a test proves the requirement itself...**                                                                                                                         |
| 3    | **File > Open Folder...**, `C:\Users\elise\m4c-test\mission`, **Select Folder**; in the panel choose **coder-large**; paste text B, Enter; the card **Mission, 3 requirements** appears: click **Start**; wait about a minute and a half, until the arrow is back; click **Worked ... steps** above the answer to unfold it; a screenshot | In the unfolded steps, the lines **The panel moved on to R2.** and **R3**; the card **3 requirements, 3 implemented**, each **Implemented, not verified** with **The project's tests pass, but no test written for this requirement proves it, so it is not verified.**; the gate's line **Nothing failed, but some requirements are done without proof from the panel's checks.**      |
| 4    | Click **Undo all**; click the **+**; choose **coder-medium**; paste text B again, Enter; click **Start**; wait about a minute; a screenshot                                                                                                                                                                                               | No line **The panel moved on to...** in the steps; the card **3 requirements, 3 implemented**, each **Implemented, not verified** with **Its checks passed, but the measures of this model do not let the panel call its work verified: check it yourself.**; the careful note; **no gate line** under the requirements                                                                 |

The agent reads the log itself (purpose e) in the profile's log files, and the projects' files after each step: after **Undo all** `src/total.js` returns 0 again and `src/one.js` to `src/three.js` start again with their own comment.

## The texts to paste

Text A:

```text
[stub:agent-verify:src/total.js] Make total add the numbers of its list.
```

Text B:

```text
[stub:agent-orchestrator:src/one.js] Change one.js. [stub:agent-orchestrator:src/two.js] Change two.js. [stub:agent-orchestrator:src/three.js] Change three.js.
```

## The agent's walk, before the owner (lesson 147)

Played by the agent on 28 December 2026 (23:28 to 23:37, Paris time) in the installed VS Code 1.151.1 started with its own `--user-data-dir` and `--extensions-dir` in the agent's scratch folder (lesson 195: the owner's profile still holds 1.0.0, checked after the install), with `assistant-cabinet-coder-1.6.0.vsix` installed there, the settings above, the stub on port 8099 and the two projects made as above. Driven through the window's DevTools port; the webview's text read in its frame.

- **Step 1: as expected.** `coder-medium` shown by default, **Accept edits**; the card **1 requirement, 1 implemented**, R1 **Implemented, not verified** with the careful line, the careful note; the terminal **Cabinet Coder: npm test** passed.
- **Undo all:** `src/total.js` back to `return 0;`, the test file removed.
- **Step 2: as expected.** On `coder-large`: R1 **Verified**, **Last check: npm test: passed (exit code 0)**, the usual note.
- **Step 3: as expected.** On `coder-large`, after **Start**: **3 requirements, 3 implemented**, each with the `suiteOnly` line, the gate's line **Nothing failed, but some requirements are done without proof from the panel's checks.**, about one minute, 12 steps.
- **Step 4: a fault of the stub found, then as expected.** The first try on `coder-medium` changed nothing: the stub's scenario worked only in the orchestrator's steps, so a mission the orchestrator does not lead got its closing text at once and the card showed three requirements **Not started**. The stub now works the whole mission in one go when no step of the orchestrator is open (`wholeMissionCall`), with a test in `test/session-orchestrator.test.ts` ("works the whole mission in one loop when the orchestrator does not lead it"). Played again: the three files changed in one go (6 steps, 40 s), **3 requirements, 3 implemented**, each with the careful line, the careful note, no gate line.
- **Purpose (e), read in the profile's log:** `call=mission ... verified=0 ... profile=careful` (steps 1 and 4), `... verified=1 ... profile=full` (step 2), `... gate=unverified profile=full` (step 3); `call=verify` lines with `kind=`, `outcome=`, `exit=` only; no line holds a file name, a command or the request's words.

## Run record

Played by the owner on 29 December 2026 (10:30 to 10:47, Paris time) in the window the agent opened on the test profile `C:\Users\elise\m4c-test` (`assistant-cabinet-coder-1.6.0.vsix`, the stub in mode `profiles-server` on port 8099). Four screenshots, one per step, sent as they were. **Passed.**

- **Step 1 (first screenshot): as expected.** On `coder-medium`: **1 requirement, 1 implemented**; R1 **Implemented, not verified** with **Last check: npm test: passed (exit code 0). Its checks passed, but the measures of this model do not let the panel call its work verified: check it yourself.**; the careful note on the card. Log: `call=mission ... verified=0 ... profile=careful`.
- **Step 2 (second screenshot): as expected.** On `coder-large`, in a new tab: **1 requirement, 1 verified**; R1 **Verified**, **Last check: npm test: passed (exit code 0)**; the usual note. Log: `... verified=1 ... profile=full`.
- **Step 3 (third screenshot): as expected.** On `coder-large` in `mission`, after **Start**: 12 steps in 1 min 01 s, **The panel moved on to R2.** and **The panel moved on to R3.** between them; **3 requirements, 3 implemented**, R1's line **The project's tests pass, but no test written for this requirement proves it, so it is not verified.** (R2 and R3 below the screenshot's edge). The gate's line was below the edge too: the agent read it in the log, `... gate=unverified profile=full`.
- **Step 4 (fourth screenshot): as expected.** On `coder-medium`, after **Start**: 6 steps in 41 s, no line **The panel moved on to...**; **3 requirements, 3 implemented**, R1 to R3 each with the careful line; the careful note; no gate line. Log: `... verified=0 ... profile=careful`, no `gate=`.
- **Purpose (e):** the profile's log holds no file name, command or request text (searched for `one.js`, `two.js`, `total.js`, `Change ` and `npm test`: nothing).
- The stub's closing sentence **Each requirement was worked in its own step.** shows in step 4 as well, where the orchestrator did not lead: it is the stub's fixed text, not the panel's; nothing to fix.
