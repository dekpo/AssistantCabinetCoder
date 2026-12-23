# Human test P5b: the agent's commands in the editor's terminal (about 30 minutes)

This test proves what Lot P5b built (decision D-074) in the real VS Code. The agent has already walked every part on the same set-up, with real clicks, before giving it.

- (a) a command is **shown whole and asked** before it runs; **Run** and **Reject**;
- (b) it runs **in the visible terminal**; the model receives its output and its exit code; a failing test is corrected and run again;
- (c) the line **Last command**, and the **copy of a whole answer**;
- (d) a **refused** command, and **Stop** on a command that lasts;
- (e) the **list** of commands that run without a question in Auto, and the question that comes back when the file defining the command changed;
- (f) two conversations: **one command at a time**; a window reloaded while a command runs;
- (g) the whole loop with **a real model**.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action needs to be faster than about 20 seconds, the texts to paste are given ready to copy, and no screenshot file needs renaming.

## How this test is built

- **A separate VS Code profile**: `/Users/ydekpo/p5b-vscode-data` and `/Users/ydekpo/p5b-vscode-ext`, and two throw-away projects, `/Users/ydekpo/p5b-test-workspace` (parts 1 to 4) and `/Users/ydekpo/p5b-real-workspace` (part 5). Package 0.25.0 is installed in the test profile only; your normal VS Code is not touched. The test profile trusts every folder, so that the trust question does not come.
- **The stub** on `127.0.0.1:8099`, started and stopped by the agent, scenario `agent-commands`: a line `$ command` asks for a command, `< file` reads, `~ file | old | new` edits. The commands really run in the terminal; only the model is played.
- **Part 5 uses the Mac's real server** and `coder-medium`, for about 20 seconds of work.
- **Left out on purpose** (walked by the agent, or tested): the question after two minutes, the stubborn program that Stop cannot end, a terminal without shell integration, an untrusted folder, the Plan mode.

## Part 0: prepare (agent)

**Terminal: Terminal (zsh)**, run by the agent: `npm run package`, the installation in the test profile, the two projects, the stub, the test window.

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && node out/test/stub-gateway/run.js --mode queue-server --port 8099
```

## Part 1: a test that fails, corrected (you, about 8 minutes)

**You start with:** the window `p5b-test-workspace` open, the mode **Manual**. **You leave with:** three screenshots.

1. Open **Cabinet Coder** in the right side bar. Paste and send:

```text
[stub:agent-commands]
< src/total.js
$ npm test
~ src/total.js | price, 1) | price, 0)
$ npm test
```

2. **(a)** A card shows `npm test`, its folder and why it asks. **Take a screenshot.** Click **Run**.
3. **(b)** The command runs in the terminal named `Cabinet Coder` and the card says **exit code 1**. An edit of `src/total.js` then waits: click **Accept**.
4. A second card comes: click **Run**. It says **exit code 0**.
5. **(c)** Under the answer: **Last command: npm test (exit code 0)**. **Take a screenshot.**
6. Click the small copy icon under the answer, open a new file (Cmd+N with the cursor in the editor) and paste (Cmd+V): the whole answer is there. **Take a screenshot.**
7. Paste and send, then click **Reject**:

```text
[stub:agent-commands]
$ ls
```

Expected: as written; the rejected command does not appear in the terminal.

## Part 2: a refused command, and Stop (you, about 3 minutes)

**You leave with:** one screenshot.

1. Paste and send:

```text
[stub:agent-commands]
$ git push
$ node slow.js
```

2. **(d)** `git push` is refused at once, with no button. A card asks for `node slow.js`: click **Run**.
3. Wait 20 to 30 seconds: one line a second comes in the terminal and in the card. **Take a screenshot.**
4. Click **Stop** in the card (the program would go on for ten minutes: there is no hurry).

Expected: the command is stopped, and the answer ends by itself.

## Part 3: the list (you, about 6 minutes)

**You leave with:** two screenshots.

1. Choose the mode **Auto**. Paste and send:

```text
[stub:agent-commands]
$ npm test
$ npm test
```

2. **(e)** On the first card click **Add to the list**, then **Run**. The second one runs without a question. **Take a screenshot** at the end.
3. Paste and send:

```text
[stub:agent-commands]
< package.json
~ package.json | 1.0.0 | 1.0.1
$ npm test
```

4. The card asks again: the file that defines the command has changed. **Take a screenshot**, then click **Reject**.
5. Above the message box, open the line **1 command runs without a question in Auto** and click **Empty the list**. Go back to the mode **Manual**.

## Part 4: two conversations, and a reload (you, about 6 minutes)

**You leave with:** two screenshots.

1. Click **+** for a new conversation. Paste and send, then click **Run**:

```text
[stub:agent-commands]
$ node slow.js
```

2. Click **+** again. Paste and send, then click **Run**:

```text
[stub:agent-commands]
$ npm test
```

3. **(f)** It says it waits for the command of another conversation. **Take a screenshot.**
4. Go back to the tab before and click **Stop** in its card. In the last tab, `npm test` then runs by itself.
5. In the last tab, paste and send, then click **Run**:

```text
[stub:agent-commands]
$ node slow.js
```

6. Press Cmd+Shift+P, type `Reload Window`, press Enter. When the window is back, open **Cabinet Coder**. **Take a screenshot.**

Expected: the card says that the result of the command is unknown; no `slow.js` is left running (checked by the agent).

## Part 5: a real model (you, about 5 minutes)

The agent points the test profile at the Mac's server and opens `p5b-real-workspace`.

**You leave with:** one screenshot.

1. Choose the model **coder-medium** and the mode **Accept edits**. Paste and send:

```text
Run the tests and fix the failure.
```

2. **(g)** Click **Run** on each command that you find right. **Take a screenshot** at the end.

Expected: the last command passes, and the answer says no more than what was shown. The model chooses its commands: a first wrong one is not a failure of this test, if the model reads the error and goes on.

## Part 6: clean up (agent)

The agent closes the test window it opened and stops the stub. The four throw-away folders are then removed with:

```bash
rm -rf /Users/ydekpo/p5b-test-workspace /Users/ydekpo/p5b-real-workspace /Users/ydekpo/p5b-vscode-data /Users/ydekpo/p5b-vscode-ext
```

## Run record

| Part     | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | What the agent read                                                                                                                                                                                                                                                                                  |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0        | Done on 14 December 2026, VS Code 1.150.0. Package 0.25.0 (333.06 KB, 48 files, SHA-256 `0c8a99801c752e92f1e177fbeb0032c6477e9a41ad127ab0742e8427f60ec214`), installed in the test profile only. Parts 1 to 5 walked by the agent.                                                                                                                                                                                                                                                                            | Part 5 walked once on `coder-medium`: 13 s; it tried `pytest -q` (exit code 127), read the project, corrected `src/stock.js`, ran `node test/stock.test.js` (exit code 0) and said no more.                                                                                                          |
| 1        | **Passed** on 14 December 2026 (five screenshots, and the owner's words). The card shown whole with its folder and its reason; `npm test` with exit code 1 in red; the edit proposed in the diff and accepted; the second run with exit code 0; the line Last command in green; the whole answer pasted in a new file; `ls` rejected.                                                                                                                                                                         | The last screenshot shows the panel only: that `ls` did not run comes from the extension's log (`outcome=rejected`) and the owner's words. The log holds codes, durations and counts only. Stub console: seven requests, all complete, none in error.                                                |
| 2        | **Passed** on 14 December 2026 (three screenshots, and the owner's words). `git push` refused at once, with its reason and no button; `node slow.js` asked, run, its newest lines in the card with the time; Stop after 32 s: `^C` in the terminal, the prompt back, the card and the last line say stopped, the answer ended by itself.                                                                                                                                                                      | No `node slow.js` left on the Mac. Extension's log: codes and durations only.                                                                                                                                                                                                                        |
| 3        | **First run, 14 December 2026: not proven, to be played again.** It was played in Manual instead of Auto (four screenshots, and the owner's words), so every command asked, which is right in Manual; and the edit of `package.json` was rejected. Shown all the same: Add to the list, the list's line, Empty the list. **A fault found**: after Empty the list, the waiting card still said that the command was on the list. Corrected, with two tests.                                                    | Package rebuilt and installed in the test profile only: 333.21 KB, 48 files, SHA-256 `63efeafea5b546ce5e677d1782cd75ab18a16a7eaceb907380af5ea6bf22adb6`. The agent walked Part 3 again in Auto, the list emptied while the card waits included. The test profile now starts in Auto (`initialMode`). |
| 3, again | **Passed** on 14 December 2026, in Auto, with the corrected package (two screenshots, and the owner's words). `npm test` added to the list and run, the second one run without a question; `package.json` edited automatically, then the card asked again: on the list, but the file that defines it has changed since. Rejected, the list emptied.                                                                                                                                                           | The extension's log holds the second run's time, too short for a click, and codes only.                                                                                                                                                                                                              |
| 4        | **Passed** on 14 December 2026, in Auto (two screenshots, and the owner's words). The second conversation said that it waited for the command of another conversation, and ran `npm test` by itself once the first one was stopped (exit code 0); after the reload, the card and the last line say that the window closed while the command ran, result unknown.                                                                                                                                              | `npm test` ended 0.3 s after the stop of the other command. No `node slow.js` left on the Mac after the reload.                                                                                                                                                                                      |
| 5        | **Passed** on 14 December 2026 on `coder-medium`, in Accept edits (two screenshots, and the owner's words). Two wrong commands (`pytest -q`, `python -m pytest -q`, exit code 127), then the project read, `node test/stock.test.js` (exit code 1), `src/stock.js` corrected. The owner clicked **Reject** on the last run: the model said that the tests had not been run after the change and asked whether to run them. After `Yes, run the tests.`: exit code 0, and the answer says that the tests pass. | The rejected command was not planned: it shows that no success is claimed for a command that did not run. The agent ran the two tests apart on the corrected project: both pass.                                                                                                                     |
| 6        | The test window closed and the stub stopped by the agent. The four folders are left to the owner, who removes them with the command of Part 6.                                                                                                                                                                                                                                                                                                                                                                | The agent's own removal was held back by a safety check of its tools, so it was not run.                                                                                                                                                                                                             |

**What the run changed in the code or the documents:** the waiting card no longer says that its command is on the list once the list was emptied (`src/session.ts`, two tests in `test/session-commands.test.ts`). The package that passed parts 3 to 5 is the one of SHA-256 `63efeafe...`; parts 1 and 2 were played on the one before, and the correction touches only what a waiting card says of the list.
