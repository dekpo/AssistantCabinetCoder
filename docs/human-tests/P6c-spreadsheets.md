# Human test P6c: exact figures from spreadsheets (about 10 minutes)

This test proves in the real VS Code for Windows, with the real desktop application and `coder-medium`, what Lot P6c built (decision D-082). The agent has already walked every step in the same window.

- (a) a total by category: the card and the answer give the same three figures;
- (b) a total that the owner checks in the desktop application itself;
- (c) a total without one category;
- (d) a file the application does not know: no figure, and what to do;
- (e) the application closed (by the agent): no figure, and what to do;
- (f) Ctrl+N after a click in the panel: a new conversation.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action needs to be faster than about 20 seconds, and no screenshot file needs renaming. **The owner gets one step at a time in the thread.**

## How this test is built

- **A separate VS Code profile**, `C:\Users\elise\p6c-test`, with package 0.30.0. The normal VS Code and Cursor are not touched.
- **An invented project** there: copies of two invented accounts of the desktop's test folder (`data/depenses-site-4.ods`, `data/depenses-site-5.csv`), and `data/commandes.csv`, which the application never saw.
- **The desktop application**: the development build, started by the agent. **The model**: `coder-medium`, on the server of the Mac.

## The texts to paste (written here without their accents, which the thread has)

```text
Quel est le total de Debit par Categorie dans data/depenses-site-5.csv ?
```

```text
Quel est le total de Debit dans data/depenses-site-4.ods ?
```

```text
Quel est le total de Debit sans la categorie Charges dans data/depenses-site-4.ods ?
```

```text
Quel est le total de Amount dans data/commandes.csv ?
```

Expected, computed without the engine: (a) 8 794.86, 6 962.19 and 8 612.38; (b) 21 825.30; (c) 13 882.47; (d) no figure.

## The agent's walk (16 December 2026)

VS Code 1.143.1, Windows 11, the owner's PC, the real desktop application, `coder-medium`.

| What                                                        | Result                                                                                                                             |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| (a), ten times                                              | 10 of 10 right, after the extension completed the question                                                                         |
| (b), five times                                             | 5 of 5 right                                                                                                                       |
| (c), five times                                             | 5 of 5 right                                                                                                                       |
| (d), five times                                             | no figure, the Data folder and Analyse named each time                                                                             |
| "How many rows above 1000", five times                      | 5 of 5 right                                                                                                                       |
| A total under a condition, five times                       | 5 of 5 right                                                                                                                       |
| The window closed and opened again                          | the card is still there                                                                                                            |
| Plan mode                                                   | the figure is computed                                                                                                             |
| Two connections at once (a dictation's and a calculation's) | both open, the calculation right; the microphone was not opened                                                                    |
| The application closed, four questions                      | the tool is not offered, no figure invented; three answers name a tool that computes, the fourth asked to run a command (rejected) |
| Ctrl+N with a real key after a real click in the panel      | a new conversation, each time                                                                                                      |
| The computer short of memory (0.1 GB free)                  | calculations of 24 to 60 s, then "busy or slow to answer"                                                                          |

## Run record

**Passed on 16 December 2026**, on the owner's PC (Windows 11), VS Code 1.143.1, with the development build of the desktop application and `coder-medium`. Package 0.30.0: 398 011 bytes, SHA-256 `58bd1b6582e8b19707f6380d13aa01c8156658c77a55a4fd2007f8e4f7cc6f29`.

| Step    | Result | Shown by                                                                                                                             |
| ------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| **(a)** | passed | the owner's screenshot: the three figures, the same in the card and in the answer                                                    |
| **(b)** | passed | two screenshots: 21 825.3 on 26 rows in the panel and in the application's own window                                                |
| **(c)** | passed | the owner's screenshot: 13 882.47, "only" the other categories                                                                       |
| **(d)** | passed | the owner's screenshot: no figure, the Data folder and Analyse                                                                       |
| **(e)** | passed | the owner's screenshot: no calculation and no figure; the model sent the user to a spreadsheet program, not to the application       |
| **(f)** | passed | the owner's screenshot: a new conversation, no new file                                                                              |
| Log     | passed | the agent: seven lines for the seven calculations, codes and durations only; no file name, no question and no figure in the test log |

**Played by the owner in addition:** a file name that is not in the project ("not found", no figure), and the same workbook named with `@`: the calculation is right, but the reference wears "not read", which looks like a failure. To consider: another word for a spreadsheet that the tool can compute.

**The suite:** 1 762 tests, 1 753 passed, 8 skipped with their reason, 1 failed (the contract guard, D-080). Lint and formatter clean.

**Removed from the computer by the agent at the end:** the test profile with its project, the scripts, the packages of the trials and the screenshots. The development build of the desktop application was closed.
