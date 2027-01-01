# Human test R8: the server's fields of 0.3.4, the desktop application first, and version 1.10.0 (about 10 minutes)

This test proves in the real VS Code what Lot R8 built (decision D-153) and that the package of 1.10.0 works:

- (a) **the model the panel starts on follows `also_first_for_gb`** when the server names no code model of its own: on a **16 GB** list it starts on **coder-compact** (before 1.10.0 it started on **coder-medium**), on a **64 GB** list on **coder-xl**; the menu shows each model once, in the order **coder-compact, coder-mini, coder-medium, coder-large, coder-xl**;
- (b) **`desktop_first`**: the server refuses a step because the desktop application uses it; the panel says **The desktop application is using the server. This step starts again by itself.**, waits the seconds the server gave, and the step starts again by itself;
- (c) **`stopped_for_desktop`**: the server stops an answer already begun; the half answer disappears, the same line shows, and the step starts again from the beginning; the final answer holds nothing of the half one;
- (d) the log carries `desktop=desktop_first` and `desktop=stopped_for_desktop` on `call=chat`, and codes, durations and counts only.

What it leaves out, and why: the real server 0.3.4 names its own default (`default_model`, the best model it serves, its D-200), so on it nothing of (a) shows: (a) is played with the stub, whose list names none. The Mac AI server answers 0.3.3 today and the two reasons of (b) and (c) are not in the server's contract yet (its section 22, proposed): they are played with the stub too, built from the names of that section. The tab's mark while the panel waits (its tooltip) and the limits of the pause (5 seconds when the server gives none, 300 at most) are held by `test/session-desktop-first.test.ts` and `test/desktop-first.test.ts`.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no step needs an action faster than about 20 seconds (the line of (b) and (c) stays 25 seconds), nothing is asked of the owner's eyes during a few seconds, and no screenshot file is renamed. **The owner gets one step at a time in the thread**, with every text to paste written in full there.

## How this test is built (the agent prepares it)

- **A separate VS Code profile** on the Windows PC, `C:\Users\elise\r8-test\data` and `C:\Users\elise\r8-test\ext`, with `assistant-cabinet-coder-1.10.0.vsix` installed there only (the owner's own profile still holds 1.0.0, checked after the install, lesson 195), the server address `http://127.0.0.1:8099`, discovery off, the first mode **Manual**, workspace trust off, the editor's own AI features off, theme Dark Modern. The normal VS Code and Cursor are not touched.
- **The stub**, started by the agent on this PC: first `node out/test/stub-gateway/run.js --mode also-first-server --port 8099 --memory-gb 16`, then, for step 2, the same with `--memory-gb 64`. It lists the server's range of 0.3.4 (`coder-compact` 8 GB rank 1 and first for 16 GB, `coder-mini` 8 GB rank 2, `coder-medium` 16 GB rank 2, `coder-large` 32 GB, `coder-xl` 64 GB), no `default_model`, and a `/health` whose default is a desktop model (`cabinet-small`) with the memory given. Its refusals give `retry_after_seconds` 25. The Mac AI server is not used.
- **Two invented projects**, `C:\Users\elise\r8-test\shop` and `C:\Users\elise\r8-test\shop64` (a `README.md` each; two folders, so that the model remembered by the first does not choose for the second). The agent opens the window on `shop` itself, with the panel open; the owner's steps begin there.
- **The package** (built once, lesson 167): `assistant-cabinet-coder-1.10.0.vsix`, 74 files, 686 067 bytes (669.99 KB), SHA-256 `7213d0b10dcf6431f051eb3950fb881085a89492376536a39e3611a7c97b91b3`. Its files: `extension.vsixmanifest`, `[Content_Types].xml`, `extension/package.json`, `extension/readme.md`, `extension/LICENSE.txt`, `extension/images/icon.png` and `panel.svg`, `extension/media/panel.css` and `panel.js`, and the 65 files of `extension/out/src/`. Nothing of `test/`, `docs/` or the bench is in it.

## The steps

| Step | The owner does                                                                                                                                                                                                                                   | What must be seen                                                                                                                     |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | In the **Cabinet Coder** panel on the right, click the model's menu at the bottom (it shows **coder-compact**); a screenshot with the menu open; press Escape                                                                                    | The menu closed shows **coder-compact**; open, it lists **coder-compact, coder-mini, coder-medium, coder-large, coder-xl**, each once |
| 2    | The agent restarts the stub with 64 GB and opens the window on `shop64`; when the agent says so, a screenshot of the panel                                                                                                                       | The menu at the bottom shows **coder-xl**                                                                                             |
| 3    | Paste text A, Enter; when the line **The desktop application is using the server. This step starts again by itself.** shows (it stays about 25 seconds), a screenshot; wait until the arrow is back (about half a minute); a screenshot          | First screenshot: the line, with its clock. Second screenshot: the answer **Answer from the stub's line.**                            |
| 4    | Click the **+** at the top of the panel; paste text B, Enter; wait until the arrow is back (about a minute: the stub writes half an answer for about 20 seconds, then the line shows about 25 seconds, then the step starts again); a screenshot | The answer **Answer from the stub's line.**, and nowhere the words **Half an answer the desktop application stopped.**                |

In steps 3 and 4 a card **Mission, 1 requirement, R1 go** shows under the answer, with **This project has no test command the panel can run...**: it is the stub's list of the message, not what this test looks at. The clock of the line counts from the moment it shows; that is enough for (b).

After step 4 the agent reads the profile's log itself (purpose d).

## The texts to paste

Text A:

```text
[stub:desktop-first] go
```

Text B:

```text
[stub:stopped-for-desktop] go
```

## The agent's walk, before the owner (lesson 147)

Played by the agent on 1 January 2027 (21:43 to 21:50, Paris time) in the installed VS Code 1.151.1 started with its own `--user-data-dir` and `--extensions-dir` in the agent's scratch folder (lesson 195: the owner's profile still held only 1.0.0 afterwards, checked), with `assistant-cabinet-coder-1.10.0.vsix` installed there only, against the stub. Driven through the window's DevTools port; the panel's text read in its frame, six screenshots read.

- **Step 1 (16 GB):** the menu showed **coder-compact**, and its list **coder-compact, coder-mini, coder-medium, coder-large, coder-xl**.
- **Step 2 (64 GB, the folder `shop64`):** the menu showed **coder-xl**.
- **Step 3, text A:** the line **The desktop application is using the server. This step starts again by itself. (1 s)**, still there at 4 s; 25 seconds later the answer **Answer from the stub's line.** and **Answer finished.**
- **Step 4, text B:** **Half an answer the desktop application stopped.** shown with **Answering** for about 21 seconds; then the half answer gone and the line **The desktop application is using the server...**; then **Answer from the stub's line.** alone. The reasoning and the call to read `README.md` the stub had sent before stopping left no trace (no **Read README.md**, no step).
- **(d) the walk's log:** `call=chat status=503 ... code=server_busy desktop=desktop_first`, then `call=chat status=200 ms=25007 ... reasoning=47 limit=1 code=server_busy desktop=stopped_for_desktop` (the stopped stream), each followed by the step that answered. Searched for `stub`, `go`, `half`: nothing. Codes, durations and counts only.
- **What the walk changed.** The first run of the stub's mode answered `invalid_request` to the mission's list (which asks a reasoning level) because the stub did not know the levels of its own new list; the list fell back to one requirement by itself, so nothing showed, but the log had a `422` line. Fixed in the stub (`test/stub-gateway/stub.ts`, the level check reads `STUB_ALSO_FIRST_MODELS` in this mode); the second run had no `422`. Nothing of `src/` changed, so the package above is the one tested.

## Run record

Played by the owner on 1 January 2027 (21:55 to 23:33, Paris time) in the window the agent opened on `C:\Users\elise\r8-test\shop`, then `shop64` (VS Code 1.151.1, `assistant-cabinet-coder-1.10.0.vsix`, the stub). Five screenshots, sent as they were. **Passed.**

- **Matched, step 1 (screenshot 1):** the menu **coder-compact**, open under the heading **Tested for coding**: **coder-compact, coder-mini, coder-medium, coder-large, coder-xl**, each once.
- **Matched, step 2 (screenshot 2):** on `shop64` with 64 GB, the menu **coder-xl**.
- **Matched, step 3 (screenshots 3 and 4):** the line **The desktop application is using the server. This step starts again by itself. (16 s)**, the tab's mark beside its name; then **Answer from the stub's line.** (the mission's card under it, as the steps say).
- **Matched, step 4 (screenshot 5):** in a second tab, **Answer from the stub's line.** and nowhere the half answer.
- **Deviated:** nothing.
- **Purpose (d), read by the agent:** the profile's log, 15 lines: `call=chat status=503 ... code=server_busy desktop=desktop_first`, then `call=chat status=200 ms=25008 ... reasoning=47 ... code=server_busy desktop=stopped_for_desktop`, each followed by the step that answered; searched for `stub`, `half`, `README` and ` go`: nothing. Codes, durations and counts only.
- **Not shown:** what the test leaves out (its first section).
- **Cleanup (D-079):** the agent closed the test window and the stub, removed `C:\Users\elise\r8-test` and its scratch folder (the walk's profile, the copies of the server's files), and checked the owner's profile (still 1.0.0 only). R7's traces in `C:\Users\elise\trials-measure\r7` stay, as D-152 says.
