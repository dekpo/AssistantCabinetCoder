# Human test M3: a requirement verified on the panel's own runs (about 25 minutes)

This test proves in the real VS Code what Lot M3 built (decision D-139):

- (a) in a project whose test fails before the change and passes after, the panel writes the test first, runs it (it fails), then the implementation, runs it again (it passes), and the card says **Verified**, without a click on any command;
- (b) in a project with no test command, nothing runs, and the card says so instead of calling anything verified;
- (c) a check stopped with **Stop** is shown as interrupted, never as passed;
- (d) in a folder VS Code does not trust, no command runs and no mission begins (D-139 point 8: the plan's "asks" cannot happen there, the panel's tools are off);
- (e) the log carries `call=verify` with kinds and outcomes only, never a command, an output or a file name.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action needs to be faster than about 20 seconds, and no screenshot file needs renaming. **The owner gets one step at a time in the thread**, with every text to paste written in full there.

## How this test is built (the agent prepares it)

- **A separate VS Code profile** on the Windows PC, `C:\Users\elise\m3-test\data` and `C:\Users\elise\m3-test\ext`, with package 1.4.0 installed there only, the server address `http://127.0.0.1:8099`, the editor's own AI features off, **workspace trust on** (step 4 needs it), theme Dark Modern. The normal VS Code and Cursor are not touched.
- **The stub**, started by the agent on this PC (`node out/test/stub-gateway/run.js --mode range-server --port 8099`), plays the model with its scenario `agent-verify`: it lists one requirement with `test_first`, writes `test/total.test.js` in the test step, then replaces `return 0;` in `src/total.js` after the panel's message. The model shown is `coder-mid` (never a `cabinet-*` model).
- **Four invented projects** under `C:\Users\elise\m3-test\`:
  - `total`: `package.json` (`"test": "node --test"`) and `src/total.js`, whose `total` returns 0;
  - `no-tests`: `src/total.js` only, no `package.json`;
  - `slow`: `package.json` (`"test": "node slow.js"`), and `slow.js`, which waits 90 seconds before it ends;
  - `untrusted`: a copy of `total`, never trusted.
- The terminal the panel opens is VS Code's own, with PowerShell (the PC's default).

## The steps

| Step | The owner does                                                                                                                                                                                                                                                 | What must be seen                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | **File > Open Folder...**, `C:\Users\elise\m3-test\total`; **Yes, I trust the authors**; in the **Cabinet Coder** panel the mode button, **Accept edits**; paste the text, Enter; wait for the end (about 30 seconds); a screenshot                            | A terminal **Cabinet Coder** that ran `npm test` three times; in the thread the creation of `test/total.test.js`, the line **The panel ran the new tests, then asked for the implementation.**, then the edit of `src/total.js`; the card **R1 Verified** with **Last check: npm test: passed (exit code 0)**; under the answer **Tests passed after the last change: npm test (exit code 0).**, with no **Check now** |
| 2    | **File > Open Folder...**, `C:\Users\elise\m3-test\no-tests`; **Yes, I trust the authors**; **Accept edits**; paste the same text, Enter; a screenshot                                                                                                         | No terminal; the edit of `src/total.js`; the card **R1 Implemented, not verified**, and the line **This project has no test command the panel can run, so no requirement of code can be verified by a test.**                                                                                                                                                                                                          |
| 3    | **File > Open Folder...**, `C:\Users\elise\m3-test\slow`; **Yes, I trust the authors**; **Accept edits**; paste the same text, Enter; when the line above the input says **Running a check of the mission: npm test**, click the square **Stop**; a screenshot | The terminal stopped; the card with **Before the work: npm test: interrupted (stopped before its end)**, the mission **stopped**, no edit of `src/total.js`                                                                                                                                                                                                                                                            |
| 4    | **File > Open Folder...**, `C:\Users\elise\m3-test\untrusted`; **No, I don't trust the authors**; paste the same text, Enter; a screenshot                                                                                                                     | No mission card, no terminal, the panel's own line that its tools are off in a folder VS Code does not trust; the mode button greyed on **Manual**; the answer **I was not offered a tool to read or change files.**                                                                                                                                                                                                   |

The agent reads the log itself (purpose e) in the profile's log files, and the projects' files after each step. The folders `total`, `no-tests` and `slow` were trusted during the agent's walk, so VS Code may not ask again: **Yes, I trust the authors** only if it asks. The panel may show the agent's earlier conversations as tabs: each step starts with the **+** (New conversation) at the top of the panel.

## The text to paste

```text
[stub:agent-verify:src/total.js] Make total add the numbers of its list.
```

## The agent's walk, before the owner (lesson 147)

Played by the agent on 27 December 2026 in the test profile, through the window's DevTools port, with the stub, before the owner's first step. The four steps were played in order, the projects reset between the first play and the second.

- **Step 1, first play: two faults.** The engine ran `npm test` three times (the baseline "not run, the command found no test", the new test failing before, passing after) and the card said **R1 Verified**. But the line under the answer said **Not checked: 2 files changed, and no test, build or lint ran after the last change.** with **Check now** (P8a's line read only the model's own steps), and the card's **Last check** showed the editor's problems that could not be read instead of the run that passed. The baseline's line read "not run (exit code 0)". Corrected with tests (D-139 point 13, lesson 188): the engine's runs now count as the answer's checks, a verified line shows what proved it, and a run that found no test shows no exit code.
- **Step 1, second play (package rebuilt): as expected.** The thread: the creation of `test/total.test.js`, **The panel ran the new tests, then asked for the implementation.**, the edit of `src/total.js`; under the answer **Tests passed after the last change: npm test (exit code 0).**, no Check now; the card **R1 Verified**, **Last check: npm test: passed (exit code 0)**, **Before the work: npm test: not run (the command found no test)**.
- **Step 2: as expected.** No terminal; the edit applied; **Implemented, not verified**, **Last check: command: impossible (no test command in the project)**, and the no-test-command line. Under the answer **Not checked** with Check now, which is right here.
- **Step 3: as expected.** The phase line **Running a check of the mission: npm test**; after Stop: **Before the work: npm test: interrupted (stopped before its end)**, **The mission stopped before its end.**, **Stopped.**, R1 **Not started**, `src/total.js` unchanged, the terminal's command stopped.
- **Step 4: one fault of the stub.** No mission card, no terminal, the file unchanged, and the panel's line **Tools are off: this workspace is not trusted...**; the mode button is greyed and stays on **Manual** (it cannot be changed in such a folder). The stub answered with a call though no tool was offered, so the answer was empty; it now answers in words (**I was not offered a tool to read or change files.**), with its test.
- **Purpose (e), read by the agent in the profile's log:** the lines `call=verify` hold `kind=`, `outcome=`, `exit=`, `before=1` and `ms=` only, for example `call=verify ms=0 exit=1 before=1 kind=test_first outcome=failed`; no command, output or file name.
- Opening a folder from VS Code's command line did not always show the trust question at once; with **File > Open Folder...** it is asked. A folder already trusted is not asked again: the owner's steps say "if VS Code asks".

## Run record

27 December 2026, Windows PC, package 1.4.0 in the separate profile, the stub on port 8099. The owner sent one screenshot per step, in order: the first shows step 1, the second step 2, the third step 3, the fourth step 4.

- **Step 1: passed.** The terminal **Cabinet Coder** ran `npm test`; the answer **total now adds the numbers of its list.**; under it **Tests passed after the last change: npm test (exit code 0).**, no **Check now**; the card **1 requirement, 1 verified**, **R1 Verified**, **Last check: npm test: passed (exit code 0)**, **Before the work: npm test: not run (the command found no test)**; **2 files changed +8 -1**. The log: `kind=test_first outcome=failed exit=1 before=1`, then `kind=test_first outcome=passed exit=0`, `kind=file_changed outcome=passed`, `kind=problems_clean outcome=not_run`, `call=mission requirements=1 verified=1`. `src/total.js` adds the numbers; `test/total.test.js` written.
- **Step 2: passed.** No terminal; the edit **applied automatically**; **R1 Implemented, not verified**, **Last check: command: impossible (no test command in the project)**, the no-test-command line; under the answer **Not checked** with **Check now**, right here. The log: `call=mission requirements=1 verified=0`.
- **Step 3: passed.** The owner clicked Stop during the phase line; the terminal's `npm test` stopped; the card **The mission stopped before its end.**, **R1 Not started**, **Before the work: npm test: interrupted (stopped before its end)**, then **Stopped.** The log: `kind=command outcome=interrupted`. `src/total.js` still returns 0.
- **Step 4: passed.** Restricted Mode; no mission card, no terminal; the line **Tools are off: this workspace is not trusted, so the model can only chat.**; the mode button greyed on **Manual**; the answer **I was not offered a tool to read or change files.** The log: one `call=chat` with no `tools=`. `src/total.js` unchanged.
- **Purpose (e):** no log file of the profile holds a file name, the command, or the request's words: only codes, durations and counts.

The human test passed.
