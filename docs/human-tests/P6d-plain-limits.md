# Human test P6d: nothing limited in silence (about 5 minutes)

This test proves in the real VS Code for Windows, with the Mac's server and a real model, what Lot P6d built (decision D-080). The agent has already walked every step in a window of its own.

- (a) an edit you reject is said under the answer, whatever the model writes;
- (b) when the computer blocks scripts, the panel says so, says what still works, and gives another way.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action needs to be faster than about 20 seconds, the texts to paste are given ready to copy, and no screenshot file needs renaming. **Nothing in this test changes the computer.**

## How this test is built

- **A separate VS Code profile**, `C:\Users\elise\p6d-test`, with package 0.28.1. The normal VS Code and Cursor are not touched. VS Code's own chat is hidden there.
- **An invented project**, `C:\Users\elise\p6d-test\project`: an amount and the label of an invoice.
- **The blocked computer is imitated**: the profile's default terminal is PowerShell started with `-ExecutionPolicy Restricted`, so it refuses the editor's script as a company's policy would. A real company policy was not tried.
- **The Mac's server**, `http://192.168.75.1:1975`, model `cabinet-small` (its default). Nothing is changed there.
- **Left out on purpose** (the agent's walk): the Personal edition of the server, and commands in Git Bash while PowerShell refuses.

## Part 1: one edit rejected, one accepted (you, about 2 minutes)

1. Look at the box at the bottom right, **Ask the model**. Paste this and press Enter:

```text
Dans @src/format.js remplace "EUR" par "CHF", puis dans @src/label.js remplace "Invoice" par "Bill". Propose ces deux modifications.
```

2. A first edit waits in the panel, for `src/format.js`: click its **cross** (Reject).
3. A second edit waits, for `src/label.js`: click its **green check** (Accept).
4. **(a)** When the answer is finished, **take a screenshot** of the window.

Expected: under the answer, **1 edit rejected**, in a neutral colour.

## Part 2: a computer that blocks scripts (you, about 2 minutes)

1. Click **+** at the top right of the panel, paste this and press Enter:

```text
Lance la commande npm test
```

2. Click **Run**, then wait: after about 10 seconds the panel writes a note above the message box.
3. **(b)** **Take a screenshot** of the window.

Expected: **not run** on the card, and a note that says that commands are off in this window, that scripts may be blocked on this computer, that everything else works, and how to use Git Bash.

## The agent's walk (15 December 2026)

VS Code 1.143.1, Windows 11, the owner's PC, no administrator rights used.

| What                                                                         | Result                                                                                                      |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| The text of part 1, five new conversations                                   | 5 of 5: two edits proposed, and **1 edit rejected** under the answer                                        |
| `npm test` with PowerShell blocked, three new conversations                  | 3 of 3: not run after 10 s, the note shown                                                                  |
| `npm test` with Git Bash as the default terminal, three new conversations    | 3 of 3: run, exit code 0                                                                                    |
| The same, in the conversation where PowerShell had refused                   | **1 of 3**: the small model repeats its own "I cannot". The note therefore says to start a new conversation |
| The Personal edition, no address typed (package 0.1.47 unpacked in a folder) | Found by itself. Without a key, with the editors' door closed: the sentence for its user, with the command  |
| A question to that edition, `coder-mini`, no graphics card                   | Right answer in 4 min 01 s, 6 steps                                                                         |

## Run record

**Passed on 16 December 2026**, on the owner's PC (Windows 11), VS Code 1.143.1, with the Mac's server and `cabinet-small`. Package 0.28.1: 365 933 bytes, SHA-256 `5b1bfeb73aa2c697c03aaac0c513e1d397f164dfcfcc5186391180f78009c1e8`.

| Step    | Result                | Shown by                                                                                                                                                             |
| ------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **(a)** | passed the first time | the owner's screenshot: `src/format.js` rejected, `src/label.js` accepted, **1 edit rejected** under the answer, in grey; the agent: the files hold `EUR` and `Bill` |
| **(b)** | passed the first time | the owner's screenshot: **not run** after 11 s, and the whole note above the message box                                                                             |
| Log     | passed                | the agent, on the 209 lines of all the windows of the lot: no command, no file name, no path                                                                         |

**Suite:** 1 670 tests, 1 661 passed, 8 skipped with their reason, 1 failed (the contract guard, D-080). Lint and formatter clean.

**Seen in (b), nothing changed:** the model answers "I cannot run system commands", without the reason. The card and the note give it.

**Removed from the computer by the agent at the end:** the test profile and its project, the unpacked Personal edition with its model and its keys, the copy of the server's sources, the scripts and screenshots, and three empty test folders left in the temporary folder.
