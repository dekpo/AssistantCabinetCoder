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

To be written after the walk.

## Run record

To be written after the owner's run.
