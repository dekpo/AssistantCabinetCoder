# Human test P6b: dictation in the message box (about 10 minutes)

This test proves in the real VS Code for Windows, with the owner's voice and the real desktop application, what Lot P6b built (decision D-081). The agent has already walked every state of the microphone button in a window of its own, with a scripted desktop application.

- (a) a click on the microphone, a text spoken in French, a second click: the text is in the message box and nothing was sent;
- (b) the same with **Alt+D**, beside a text already there;
- (c) **Escape** drops a dictation;
- (d) the same text in English, once the voice language of the desktop application is English;
- (e) the rate of words to correct, French and English, code words apart (computed by the agent from (a) and (d));
- (f) the microphone blocked by Windows: the sentence and its code, then everything put back.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action needs to be faster than about 20 seconds, and no screenshot file needs renaming. **The owner gets one step at a time in the thread.**

## How this test is built

- **A separate VS Code profile**, `C:\Users\elise\p6b-test`, with package 0.29.0. The normal VS Code and Cursor are not touched. VS Code's own chat is hidden there.
- **An invented project**, `C:\Users\elise\p6b-test\project`: two short files.
- **The desktop application**: the development build running on this PC (it names itself 0.2.7, the installed version; its channel answers as the contract of 0.2.8 says).
- The agent reads the message box itself after each dictation: the owner copies nothing.

## The texts to read aloud

French:

```text
Dans le fichier userStore.ts, ajoute une fonction getUserEmail qui renvoie l'adresse du client, ou undefined si le client n'existe pas. Ensuite, dans formatDate.ts, corrige le format pour que le jour vienne avant le mois, et ajoute un test dans le dossier src.
```

English:

```text
In the file userStore.ts, add a function named getUserEmail that returns the address of a customer, or undefined when the customer does not exist. Then, in formatDate.ts, fix the format so that the day comes before the month, and add a test in the src folder.
```

Code words of each text: `userStore.ts`, `getUserEmail`, `undefined`, `formatDate.ts`, `src`.

## The agent's walk (16 December 2026)

VS Code 1.143.1, Windows 11, the owner's PC, a scripted desktop application on a real Windows pipe.

| What                                                                           | Result                                                                                  |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| Application closed, with the files an application that stopped badly leaves    | The sentence that names the application and its switch, at once                         |
| Click, speak, click; the text at the caret between two words                   | Right, with its spaces; nothing sent                                                    |
| Alt+D with real key strokes of Windows, six times                              | **Dead at first** (VS Code's `focusedView` stays empty for this view); repaired, 6 of 6 |
| Escape while it listens                                                        | Dropped, `cancel` received, the text of the box untouched                               |
| Older application, voice off, no licence, no microphone, connection cut, limit | One sentence each, no new try                                                           |
| Another tab opened while it listens                                            | The text waits in the first tab, and the panel says so                                  |
| `hello` to the real application                                                | 6 ms, `fr-FR`, `dictation` and `table_compute` offered; its microphone was not opened   |

## Run record

**Passed on 16 December 2026**, on the owner's PC (Windows 11), VS Code 1.143.1, with the development build of the desktop application (its `develop`, channel on). Package 0.29.0: 379 251 bytes, SHA-256 `0159121060b7be94333e3cc60c7afa8673e26d35242a3e4356b363663d4ddd9e`.

| Step    | Result | Shown by                                                                                                                                    |
| ------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| **(a)** | passed | the agent read the message box: the French text, nothing sent                                                                               |
| **(b)** | passed | the agent: the sentence after the first text, without a fault, the first text untouched                                                     |
| **(c)** | passed | the agent: the box unchanged; log `end=cancelled`                                                                                           |
| **(d)** | passed | the agent: the English text, nothing sent                                                                                                   |
| **(e)** | done   | French 5 of 42 (12 %), English 7 of 46 (15 %); all five code words wrong in both                                                            |
| **(f)** | passed | the owner's screenshot: the sentence that names the Windows setting; log `end=speech_no_microphone` in 216 ms; put back, a dictation worked |
| Log     | passed | the agent: six lines for the six dictations, codes and durations only; no dictated word in any log of the window                            |

**The package changed once during the test**, between (c) and (d): the line that listens no longer names a language (D-081, point 5). Steps (a) to (c) were played on the package before; nothing they prove was touched.

**After the test**, the microphone was moved to the right at the owner's request (the style sheet only, and one test). The package of the lot is then 379 320 bytes, SHA-256 `4e803bf4e15fb1628495f2b488dc1493d7d47551edb2c8edef0266ed6db864be`; the agent measured its place in VS Code, and the dictation was not played again.

**What was heard.** French: "Dans le fichier userstore.ts, ajoute une fonction getUserE mail qui renvoie l'adresse du client ou undefine si le client n'existe pas. Ensuite, dans format.ts, corrige le format pour que le jour vienne avant le mois. Et ajoute un test dans le dossier SRC." English: "In the file user store.ts add a function name get user email that returns the address of a customer or undefine when the customer does not exist then in format date.txt the format so that the day comes before the month and add a test in the SLC folder."

**The computer:** the Windows microphone access and the voice language were put back, and the agent read both settings afterwards.

**Suite:** 1 711 tests, 1 702 passed, 8 skipped with their reason, 1 failed (the contract guard, D-080). Lint and formatter clean.

**Removed from the computer by the agent at the end:** the test profile, its project, the scripts and the screenshots.
