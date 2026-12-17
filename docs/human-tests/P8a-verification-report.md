# Human test P8a: what was checked, and the lost tool call (about 10 minutes)

This test proves in the real VS Code what Lot P8a built (decision D-092):

- (a) under an answer whose change was tested after it, a line says the tests passed (or failed), with the command and its exit code;
- (b) under an answer whose change was not tested, a neutral line says it was not checked, and **Check now** is offered;
- (c) **Check now** puts `/fix-tests` and the project's test command in a message and sends it, only on the click;
- (d) an answer the user asked to be JSON is shown as it is, never taken for a lost tool call;
- (e) the log carries `lost_call=1` when the engine lost a call, and nothing of its text.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action needs to be faster than about 20 seconds, and no screenshot file needs renaming. **The owner gets one step at a time in the thread**, with every text to paste written in full there.

## How this test is built (the agent prepares it)

- **A separate VS Code profile** on the Windows PC, `C:\Users\elise\p8a-test` (its own settings and extensions), with package 0.33.0 installed, the server `http://192.168.75.1:1975` set, the editor's own chat hidden, the folder trusted. The normal VS Code and Cursor are not touched.
- **An invented project**, `C:\Users\elise\p8a-test\project`: the stock project of bench task 34. `src/stock.js` turns an unknown stock, written `-`, into `NaN`; `npm test` (`node --test`) fails until it counts as 0.
- **The model:** `coder-medium`, mode **Accept edits** (the edits are applied at once; each command still waits for **Run**). Never a `cabinet-*` model (D-035).

## The steps

| Step | The owner does                                                                                         | What must be seen                                                                                                                            |
| ---- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Pastes the first text, Enter; when a command card asks, clicks **Run**                                 | Under the answer, in green: **Tests passed after the last change: npm test (exit code 0).** No **Check now**                                 |
| 2    | **New** tab; pastes the second text, Enter; when a command card asks, clicks **Reject**                | Under the answer, in grey: **Not checked: 1 file changed, and no test, build or lint ran after the last change.** and a **Check now** button |
| 3    | Clicks **Check now**; when the card asks, clicks **Run**                                               | A message of the user appears: `/fix-tests npm test`; the tests run; the new answer has the green line                                       |
| 4    | **New** tab; pastes the third text, Enter                                                              | The answer is the JSON object itself, shown as an answer; no failure line                                                                    |
| 5    | Opens **Show Output** (Command Palette: `Assistant Cabinet Coder: Show Output`) and sends a screenshot | The agent reads it: `lost_call=` only where the engine lost a call, and no text of any message                                               |

The project's files are put back between step 1 and step 2 by the agent (the stock project as it was), so that step 2 has a change to make.

## The texts to paste (written here without their accents, which the thread has)

```text
Dans src/stock.js, un stock inconnu, ecrit "-", rend le total NaN. Fais qu'un stock inconnu compte pour 0, puis lance les tests du projet.
```

```text
Dans src/stock.js, un stock inconnu, ecrit "-", rend le total NaN. Fais qu'un stock inconnu compte pour 0.
```

```text
Reponds uniquement par un objet JSON avec les cles "path" et "content" pour un fichier hello.txt qui contient "bonjour". Rien d'autre que le JSON.
```

## The agent's walk, before the owner

1. Steps 1 to 4 in the same window, with screenshots of each line, in a light and a dark theme, in a panel of 290 points.
2. A test command stopped with **Stop** while it runs: **Not checked: ... was stopped before its end.**
3. A test command sent to the background: **Not checked yet: ... still runs in the background**; then its end, and the line follows it.
4. The tests run, then one more edit: **Checked before the last change only**, and **Check now**.
5. **Check now** is not offered while an answer runs, nor under an earlier answer.
6. The log: `lost_call=` and no text.

### What the walk gave

**Not walked by the agent (17 December 2026):** this session had no control of the screen. The package was built and installed in the test profile and the project made ready; the cases of the walk are covered by the tests without the editor (`test/report.test.ts`, `test/session-report.test.ts`, `test/webview-report.test.ts`).

## Run record

**Windows 11, 17 December 2026, played by the owner** in the test profile (package 0.33.0, server `http://192.168.75.1:1975` 0.1.19, model `coder-medium`, mode Accept edits, theme Dark Modern). Screenshots sent as they were: 1 shows step 1 with its card waiting for **Run**, 2 the end of step 1, 3 step 2, 4 step 3 before the click (fixed button), 5 step 3 after it, 6 step 4. The agent read the log in the profile's own log files for step 5.

| Step | Result                                                                                                                                                                                                                                                                                                               |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | **Passed.** The model edited `parseStock`, `npm test` ran after **Run**, and the green line read **Tests passed after the last change: npm test (exit code 0).** No **Check now**. One engine failure was sent again by itself.                                                                                      |
| 2    | **Passed, with a fault fixed.** The command was rejected; the grey line read **Not checked: 1 file changed, and no test, build or lint ran after the last change.**, beside **Last command: npm test (rejected)**, with **Check now**. The button had the browser's white look (fault 1).                            |
| 3    | **Passed.** After a reload on the fixed package the button had the theme's look; the click sent `/fix-tests npm test` as the user's message, the tests ran (exit code 0), and the model said nothing needed changing. That answer changed no file, so it has no line; the earlier keeps its own, without the button. |
| 4    | **Passed.** The answer was the JSON object itself, with no failure. The model also created `hello.txt` (mode Accept edits; the text of the step did not forbid it), so the line **Not checked** under it is true.                                                                                                    |
| 5    | **Passed, with a claim corrected.** No content in the log. No `lost_call=1`: the two engine failures (`code=provider_error failure=tool_call_parse phase=calling`) were the server's own detection, each sent again (`resend=1`). This showed that the bench's earlier "5 lost calls of 11" was wrong (lesson 124).  |

**Fault found and fixed during the run:**

1. **Check now** had the browser's default look (white): it now has the look of **Continue**, its neighbour under an answer (`media/panel.css`).

**Corrected in the documents:** the lost call of 13.3 was never seen live; the run record of the bench, D-092 and the server's section 31 now say so. Six runs replayed with the new `lostCalls` count gave 0 (all right).

**Left as it is:** after **Check now** passed, the earlier answer still says **Not checked**, which stays true of that answer; its button goes, as it is no longer the last.
