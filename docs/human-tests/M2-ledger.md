# Human test M2: a message of four requirements, approved, reloaded, forked and rewound (about 10 minutes)

This test proves in the real VS Code what Lot M2 built (decision D-138):

- (a) a message that asks for four things gets a **Mission** card of four requirements that waits for **Start**; nothing is done before it;
- (b) **Defer** keeps a requirement but leaves it out of the work, and the card is the same after a reload of the window;
- (c) **Start** runs the work: the requirement whose file changed reads **Implemented, not verified**, the deferred one stays deferred, the others say honestly **Not started**;
- (d) **Fork conversation from here** at the Start message gives a copy whose card waits for Start again, the input left empty;
- (e) **Rewind code to here** at the Start message puts the file back and the requirement back to **Not started**;
- (f) the log carries `call=mission` with counts only, never a text or a file name.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action needs to be faster than about 20 seconds, and no screenshot file needs renaming. **The owner gets one step at a time in the thread**, with every text to paste written in full there.

## How this test is built (the agent prepares it)

- **A separate VS Code profile** on the Windows PC, `C:\Users\elise\m2-test\data` and `C:\Users\elise\m2-test\ext`, with package 1.3.0 installed there only, the server address `http://127.0.0.1:8099`, the editor's own AI features off, workspace trust off, theme Dark Modern. The normal VS Code and Cursor are not touched.
- **The stub**, started by the agent on this PC (`node out/test/stub-gateway/run.js --mode range-server --port 8099`), plays the model: it lists one requirement for each sentence of the message, and after **Start** its scenario `agent-edit` reads `src/notes.txt` and edits its first line. The model shown is `coder-mid` (the stub's code model; never a `cabinet-*` model, D-035).
- **An invented project**, `C:\Users\elise\m2-test\project`: `src/notes.txt` (a title line and three tasks) and a `package.json`.

## The steps

| Step | The owner does                                                                                                                                                                            | What must be seen                                                                                                                                                                                                                                                                           |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | In the **Cabinet Coder** panel (right): the mode button at the bottom (left of the microphone), choose **Accept edits**; paste the text, Enter; then **Defer** under **R4**; a screenshot | The answer **I listed the requirements of this request. No work is done yet: they wait for the user's approval.**, under it the **Mission** card: R1 to R3 **Not started**, R4 struck through and **Deferred**, the buttons **Start** and **Open as a Document**. `src/notes.txt` unchanged |
| 2    | `Ctrl+Shift+P`, paste `Developer: Reload Window`, Enter; when the window is back, `Ctrl+Shift+P`, paste `Cabinet Coder: Focus Input`, Enter; a screenshot                                 | The same card, R4 still **Deferred**, **Start** still there                                                                                                                                                                                                                                 |
| 3    | The mode button, choose **Accept edits** again (a reload puts the starting mode back); **Start**; a screenshot                                                                            | A message **I approve these requirements. Start the work, one requirement after another.**, then **Read** and **Edit** `src/notes.txt` (applied automatically); on the card **R1 Implemented, not verified**, R2 and R3 **Not started**, R4 **Deferred**                                    |
| 4    | Above that message **I approve these requirements...**, the round arrow at its top right; **Fork conversation from here**; a screenshot                                                   | A new tab **Fork: ...**, the note **This is a new conversation, forked from that message**, the card waiting again with **Start**, R4 still **Deferred**, and the input empty                                                                                                               |
| 5    | Click the tab just left of the **Fork** tab (the original); the round arrow of the message **I approve these requirements...**; **Rewind code to here**; a screenshot                     | The note **Code rewound to here: 1 file back as they were.**, the edit **undone**, `src/notes.txt` back to `Notes for the week` on its first line, **R1 Not started**                                                                                                                       |

The agent reads the log itself (step (f)) in the profile's log files.

## The text to paste

```text
[stub:agent-edit:src/notes.txt] Put a title at the top of src/notes.txt. Keep the three tasks as they are. Add no new file. Say in one line what changed.
```

## The agent's walk, before the owner (lesson 147)

**Windows 11, 27 December 2026, 11:35 to 11:50, played by the agent** through the test window's DevTools port (VS Code 1.151.1, the profile above, package 1.3.0, the stub `range-server` on `127.0.0.1:8099`, `coder-mid`).

1. **The card** (Accept edits, the text above): the answer **I listed the requirements of this request...**, the card **Mission, 4 requirements**, R1 to R4 **Not started** with **Details** and **Defer**, **Start** and **Open as a Document**. **Details** of R1 showed **Done when The change is made.**, **Files src/notes.txt**, **Checks No check yet.** **As designed.**
2. **The reload: a fault.** After **Defer** on R4 and **Developer: Reload Window**, the conversation came back without its card: no file `<id>.mission.json` had been written. The tabs' store (`tabs.ts`, `storeFor`) passed the conversation, its pictures and its checkpoints to the real store, but not the mission. **Corrected**: the tabs' store passes `saveMission` and `loadMission`; a test through the tabs (`session-mission.test.ts`, "reaches its file through the panel's tabs") failed before and passes after. Played again: after the reload the card came back with R4 **Deferred**.
3. **Start** (after choosing Accept edits again: a reload puts back the starting mode, as before this lot): **Read** and **Edit** `src/notes.txt` applied automatically, the card **4 requirements, 1 implemented, 1 deferred**, R1 **Implemented, not verified**, R2 and R3 **Not started**, R4 **Deferred**; P8a's **Not checked** line under the answer. **As designed.** Seen there: the message sent by Start read "The user approved the requirements...", the user spoken of in the third person in the user's own bubble. **Corrected**: "I approve these requirements. Start the work, one requirement after another." (as Plan's "Carry out the plan you presented.").
4. **The fork at the Start message: a fault.** The copy had its card waiting for **Start**, R4 **Deferred**, but the panel's own Start text came back in the input, as if the user had typed it. **Corrected**: a fork or a restore at the Start message leaves the input as it was (`backInComposer`); a test failed before and passes after.
5. **The stub, not the extension**: with `notes.txt` open in the editor, the stub answered its plain text after Start: it looked for the Start text at the very start of the message, where the panel puts the open file first. **Corrected in the stub** (anywhere in the message).
6. **The rewind** at the Start message: **Code rewound to here: 1 file back as they were.**, the edit **undone**, the file back, R1 **Not started**. **As designed.**
7. **Open as a Document: a fault.** The list opened beside the panel as **Plan.md**. **Corrected**: a mission's document is **Mission.md** (`ledger.documentName`, tested), a plan keeps **Plan.md**.
8. **The log** (`1-Assistant Cabinet Coder.log` of the profile): lines such as `call=mission ms=11 requirements=4 attempts=1` (the list made) and `call=mission ms=0 requirements=4 verified=0 blocked=0 deferred=1 attempts=0` (the work ended). No text, command or file name of the message in any of the profile's log files.

The project's file was put back and the profile's conversations removed after the walk.

## Run record

The owner ran the five steps on 27 December 2026, on Windows, with the 1.3.0 package and the stub. Passed.

1. The first screenshot shows the request, the line "I listed the requirements of this request. No work is done yet", and the card: R1 to R3 Not started, R4 struck through and Deferred ("deferred by the user"), Start and Open as a Document (purpose a).
2. The second, after Developer: Reload Window: the same card, R4 still Deferred, Start still waiting (purpose b). The mode came back to Manual, the setting's starting mode, as designed.
3. The third, after Accept edits and Start: the message "I approve these requirements. Start the work, one requirement after another.", Read then Edit of `src/notes.txt` applied automatically, the line "Not checked", and the card with R1 Implemented, not verified, R2 and R3 Not started, R4 Deferred, no Start (purpose c).
4. The fourth, after Fork conversation from here on the Start message: a new tab "Fork: ...", its card waiting again with Start, the input empty, and the note that the code was kept (purpose d).
5. The fifth, after Rewind code to here in the first tab: "Code rewound to here: 1 file back as they were", the edit marked undone, R1 back to Not started (purpose e).

The agent checked itself: `src/notes.txt` holds its four first lines again, and the extension's log after the reload carries one `call=mission` line with counts only (`requirements=4 verified=0 blocked=0 deferred=1 attempts=0`), and no word of the file, the request or the requirements (purpose f).
