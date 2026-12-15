# Human test P4l: the server without a valid licence (about 10 minutes)

This test proves what Lot P4l built (decision D-076) in the real VS Code, against the stub. The agent has already walked every step in a window of its own.

- (a) the panel says why the server refuses, and who can act;
- (b) a refusal in the middle of the agent's work keeps the steps done, and the message queued meanwhile stays unsent;
- (c) all of it is still there after a reload of the window;
- (d) once the licence is back, the next message works, and the queued one follows.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action needs to be faster than about 20 seconds, the texts to paste are given ready to copy, and no screenshot file needs renaming.

## How this test is built

- **A separate VS Code profile**: `/Users/ydekpo/p4l-vscode-data` and `/Users/ydekpo/p4l-vscode-ext`, and a throw-away project `/Users/ydekpo/p4l-test-workspace` with one invented file. Package 0.27.0 is installed in the test profile only; your normal VS Code is not touched. VS Code's own chat is hidden in that profile (`chat.disableAIFeatures`), so that only **Cabinet Coder** is on the right.
- **The stub** on `127.0.0.1:8099`, mode `ok`, started and stopped by the agent. No model, no server: nothing is loaded on the Mac, and the licence of the real server is not touched.
- The words between square brackets tell the stub what to answer; a real server decides by itself.
- **Left out on purpose** (shown by `test/licence.test.ts` and the agent's walk): the other reasons, the refusal of a summary, two tabs, an unknown reason. **A real refusal** by the server project's test server is looked at in the release's test (D-076 (2)).

## Part 0: prepare (agent)

**You start with:** no test window open. **You leave with:** the package installed in the test profile, the stub running, the test window open on an empty conversation.

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && npm run package
```

Expected: ends with `assistant-cabinet-coder-0.27.0.vsix`.

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p4l-vscode-data --extensions-dir /Users/ydekpo/p4l-vscode-ext --install-extension /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder/assistant-cabinet-coder-0.27.0.vsix --force
```

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && node out/test/stub-gateway/run.js --mode ok --port 8099
```

## Part 1: the reason, in plain words (you, about 3 minutes)

**You start with:** the window whose title contains `p4l-test-workspace`, the panel **Cabinet Coder** on the right. **You leave with:** one screenshot.

1. In the message box at the bottom of the panel, paste this and press Enter:

```text
[stub:licence:ended] Explain this project
```

2. Then paste this and press Enter:

```text
[stub:licence:this_computer_only] Explain this project
```

3. **(a)** **Take a screenshot** of the panel.

Expected: two red sentences. The first says that the licence ended on 1 December 2026, the date written in your own format; the second that the server answers only on its own computer, with no date. Each one says to ask the person who manages the server. The model `cabinet-chat` is still shown under the message box.

## Part 2: a refusal in the middle of the work (you, about 6 minutes)

**You leave with:** two screenshots.

1. At the top right of the panel, click the **+** (a new conversation). Paste this and press Enter: the agent works for about 45 seconds, then the server refuses.

```text
[stub:agent-licence:src/app.ts] Review this file
```

2. While it works (lines **Read src/app.ts** appear one after the other), paste this and press Enter:

```text
Look at @src/app.ts and explain it
```

3. Wait for the red sentence. **(b)** **Take a screenshot.**

Expected: above the red sentence, the line **Worked 45 s** with 8 steps. Under it, just above the message box, your message **Look at @src/app.ts and explain it** waits in a dashed frame, with **Edit**, **Remove** and **Send now**. It was not sent.

4. **(c)** Reload the window: press Cmd+Shift+P, type `Reload Window`, press Enter. The panel comes back as it was: the red sentence and the waiting message.
5. **(d)** The licence is back. Paste this and press Enter:

```text
[stub:markup] The licence is back
```

6. **Take a screenshot** once the answers have come.

Expected: an answer that starts with **Stub heading**, then your waiting message sent by itself, with its own answer. Nothing waits any more.

## Part 3: clean up (agent)

The agent reads the extension's log (the code and the reason, never the date nor a text) and the stub's console (one request refused each time, none sent again), closes the test window it opened and stops the stub. The three throw-away folders are then removed by the owner with:

```bash
rm -rf /Users/ydekpo/p4l-test-workspace /Users/ydekpo/p4l-vscode-data /Users/ydekpo/p4l-vscode-ext
```

## Run record

**Passed on 15 December 2026**, on the Mac, VS Code 1.150.0, package 0.27.0 (358 958 bytes, SHA-256 `3f7f5baeec822fd97a0b6449604b0f8a9e7668c48a174f92c4b9d5cec058e4cc`), against the stub.

| Step    | Result | Shown by                                                                                                                |
| ------- | ------ | ----------------------------------------------------------------------------------------------------------------------- |
| **(a)** | passed | the owner's screenshots: both sentences, the date with the first only, the model still shown                            |
| **(b)** | passed | the owner's screenshots: **Worked 45 s**, 8 steps, the red sentence; the waiting message in the second run (below)      |
| **(c)** | passed | the owner's screenshot after the reload of the second run: the red sentence and the waiting message                     |
| **(d)** | passed | the owner's screenshot: the new message answered, then the waiting one sent by itself and answered                      |
| Log     | passed | the agent: the code and the reason on each refusal; no date, no text, no file name; each refused request sent only once |

**The first run of part 2 proved less than planned.** The waiting message left 4.6 seconds after the refusal, so the screenshot showed it already answered. The agent looked for a fault: the code sends the queue there only on a gesture of the user (**Send now**, or **Edit** then Enter), and the same steps played again without these buttons, with the same two changes of tab, left the message waiting. The log does not say which gesture it was. The owner then played the reload and the return of the licence again from that state, and both passed.

**Still to see:** a real refusal, on the server project's test server (D-076 (2)), in the release's test.
