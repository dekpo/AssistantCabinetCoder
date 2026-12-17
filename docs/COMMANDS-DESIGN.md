# Commands: the safety design (Lot P5a)

Written on 13 December 2026. The owner answered the four questions of `docs/SESSION/SESSION-P5a-commands-design.md` the same day (the recommended choice each time). Section 1 is the design, one page; sections 2 to 4 are its reasons, its facts and what it does not do; section 5 is the measure with models. The rules are code in `src/commands.ts`, tested in `test/commands.test.ts`, and nothing in the panel uses them before Lot P5b.

**Status: accepted as it is by the owner on 13 December 2026**, with the three limits of sections 2 and 3 said in plain words: the list trusts the agent's own code, a program may survive Stop, and a hostile program can forge its result.

## 1. The design

**The rule that changes** (owner, 13 December 2026): the extension still starts no process by itself. A command runs only in the editor's own visible terminal, through the editor's shell integration. The guard test of `src/` stays as it is.

| The conversation is in... | Runs without asking                                        | Asks, with Run and Reject | Never runs                             |
| ------------------------- | ---------------------------------------------------------- | ------------------------- | -------------------------------------- |
| Manual, Accept edits      | nothing                                                    | every other command       | the refused list                       |
| Auto                      | a command on the user's list, word for word, with no doubt | every other command       | the refused list                       |
| Plan                      | nothing                                                    | nothing                   | every command: the tool is not offered |

The tool is also not offered in a folder that is not trusted, to a role that does not name commands, and where the editor's shell integration is missing (the panel says why).

**Always refused**, whatever the mode or the list, with the reason given to the model:

- administrator rights (`sudo` and the like);
- a git command that writes, or that cannot be told from one, and any path inside `.git`;
- a deletion outside the project, or of the whole project;
- a file of keys or passwords together with the network;
- control or invisible characters, which would make the card lie; a command longer than 2 000 characters.

**Always asked, even when it is on the list**, and the card says why in plain words: the network (installing, sending, downloading), a deletion, a path outside the project, a file of keys or passwords, and any line that cannot be read with certainty (several commands, a redirection, a substitution, a wildcard, letters outside plain English text).

**The user's list:** exact commands, one project at a time, kept in the editor's storage on the user's machine, never in the project. A command that is always asked cannot be put on it. When the file that defines a listed command changes (`package.json` for `npm test`), the command asks again.

**The run:**

- A new terminal for each command, in the project's folder, so that nothing a former command left behind changes the next one. It stays visible until the next command.
- One command at a time for the whole window. Another tab's command waits, and its tab says so.
- Two minutes, then the panel asks: wait, or stop.
- Stop sends Ctrl+C. After 3 seconds without an end, the terminal is closed, and the panel says that the program may still be running.

**The result given to the model:** how it ended (an exit code, unknown, stopped, or out of time), then the start and the end of the output, at most 10 000 characters and never more than a quarter of the window, marked as a program's data and not as instructions. An unknown exit code is never called a success.

**The files a command changes:** the panel cannot undo them, and a rewind says so ("a command ran after this point"). A file changed on disk since the agent read it counts as not read.

## 2. Two things the user must know

1. **Putting the test command on the list lets the agent's own code run without a question.** In Auto the agent edits files, test files included, and `npm test` runs them. The list checks the command, not what the project's code does. The README and the moment of adding a command must say it.
2. **The rules read names, not effects.** `npm test` may reach the network or delete files if the project's code does. The approval, the visible terminal and Stop are the barrier; there is no sandbox of the system (the reference has one, off by default, and calls it no security boundary either).

## 3. The facts

### 3.1 What the editor's terminal gives (measured)

VS Code 1.150.0, macOS, 13 December 2026, 01:12 to 01:20, by a throw-away extension in a separate profile. Not measured: Windows, Linux, remote windows, PowerShell, fish, a real profile that breaks the integration.

| Question                                              | Seen                                                                                                                                                                |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| How long before it is ready                           | 144 to 147 ms for ten new zsh terminals, each with its first command's whole output; 384 ms for the very first; 168 ms with the owner's own profile                 |
| The exit code                                         | Right for 0, 1, 3 and 127 (zsh), 0, 1 and 4 (bash). 40 short commands in a row: no output and no code lost                                                          |
| The output                                            | Raw: colours, the editor's markers, zsh's end-of-line mark and its spaces. 5 MB came whole in 0.8 s. An endless output gave 34 MB in 3 s **in one late piece**      |
| The program sees a terminal                           | Yes: colours and interactive modes are on; `NO_COLOR` turns Node's colours off                                                                                      |
| Ctrl+C                                                | Ends a normal program in 22 ms, code 130; an endless output in 176 ms                                                                                               |
| Closing the terminal or the window                    | A normal program dies, also the child of a shell. **A program that ignores both signals goes on running** (checked 7 s after the close, and after the window's end) |
| A second command in a busy terminal                   | It waits, then runs. While a program reads its input, that text would go to the program instead                                                                     |
| Two terminals                                         | Both run at once, outputs apart                                                                                                                                     |
| A command that waits for input                        | No end comes                                                                                                                                                        |
| `cd`                                                  | Stays for the next command of the same terminal                                                                                                                     |
| No integration                                        | `sh`, `dash`, `zsh -f`, `bash --norc`, and the user's setting turned off: nothing after 5 to 8 s                                                                    |
| bash 3.2 (the one of macOS)                           | A command in parentheses gives **no code, or no end at all**                                                                                                        |
| An unclosed quote                                     | No end comes; after Ctrl+C the terminal works again                                                                                                                 |
| `false \| true`                                       | Code 0: a chain hides a failure                                                                                                                                     |
| **A program that writes the editor's own end marker** | **The editor reports the end at once, with the code the program chose (0), while the program still runs and later fails (7)**                                       |
| The shell's history                                   | The commands are added to it, as if typed                                                                                                                           |

What follows from them:

- A new terminal for each command (the `cd`, the aliases, a program still running, a forged end).
- The exit code is what the terminal reports. It serves an honest project; a hostile program can forge it. The result says "the terminal reports", and no rule of safety rests on it.
- The reader of the output keeps the beginning and the end while it arrives, never the whole.
- The sentence after a stop without an end never promises that the program is gone.

### 3.2 The reference (read on 13 December 2026)

Public pages `tools-reference`, `permissions`, `permission-modes` and `sandboxing` of Claude Code's documentation. What this design takes, and each deviation:

| Point                   | The reference                                                     | Here                                                             | Why                                                                |
| ----------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------ |
| Manual                  | Asks, except a built-in set of commands that only read            | Asks for every command                                           | The owner's answer; the panel has its own tools to read and search |
| Accept edits            | `mkdir`, `touch`, `rm`, `mv`, `cp`, `sed` run inside the project  | Asks                                                             | The owner's answer                                                 |
| Auto                    | A second model judges each command                                | Only the user's exact list                                       | No such model here                                                 |
| The list                | Patterns with `*`, in settings files, the project's included      | Exact commands, on the user's machine only                       | A cloned project must not allow its own commands                   |
| Chained commands        | Each part is checked apart                                        | Always asked                                                     | Simpler to prove; the model is told to make one call per command   |
| git that writes, `sudo` | Follows the rules                                                 | Refused                                                          | The owner's answer                                                 |
| Time                    | 2 minutes by default, then the command goes on in the background  | 2 minutes, then the user chooses; since 0.32.0 Run in background | The background is the user's click, three at most (D-091)          |
| Output                  | 30 000 characters, or 10 000 with its start and end for a failure | 10 000 with its start and end, at most a quarter of the window   | Windows of 32 768 tokens                                           |
| Where it runs           | A process of its own, shown under the card                        | The editor's visible terminal                                    | The owner's answer                                                 |

### 3.3 Windows (measured in Lot P6a)

VS Code 1.143.1, Windows 11, 15 December 2026, by a throw-away extension in a separate profile, then the panel itself in each of the three. Not measured: PowerShell 7 (`pwsh`), WSL, remote windows.

| Question                        | Windows PowerShell 5.1                                                                                | Command Prompt (`cmd`)  | Git Bash                       |
| ------------------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------- | ------------------------------ |
| Integration, as Windows comes   | **None after 10 s**: the default policy (`Restricted`) refuses the editor's script, and `npm.ps1` too | **None**: not supported | Ready in 285 to 338 ms         |
| With `RemoteSigned` (see D-078) | Ready in 411 to 502 ms                                                                                | No change               | Not needed                     |
| The exit code                   | **0 or 1 only**: 3 and 127 are reported as 1                                                          |                         | Right for 0, 3, 4, 127 and 128 |
| A line the shell cannot read    | **Code 0 although nothing ran** (`a && b` in PowerShell 5.1)                                          |                         | A failure                      |
| Ctrl+C                          | Ends in 35 ms, code 1; the program is dead                                                            |                         | Ends in 24 ms, code 130; dead  |
| Closing the terminal            | The program is dead                                                                                   |                         | The program is dead            |
| Accents in the output           | Right                                                                                                 |                         | Right                          |

What follows from them:

- `platform.commandTerminal` opens PowerShell with `PSExecutionPolicyPreference=RemoteSigned` in **that terminal's environment alone**. No setting of Windows or of the editor changes, and a policy set by a company wins over it. Command Prompt as the default terminal: PowerShell is opened. Git Bash as the default: it is kept, and it works while PowerShell refuses scripts (measured in Lot P6d with a PowerShell started as `Restricted`, 3 of 3; a real company policy was not tried).
- A code 0 is not enough in PowerShell. `powershellEnd` reads the shell's own parser error about the very line that was sent, and the end becomes `not_read`: "Nothing ran". The model is told to write one plain command.
- The tool's description says that a failure is always reported as code 1 there.
- The rules of `judgeCommand` read a line a second time the Windows way (backslashes, quotes, `C:\`, `/c/`, `\\server`), and the stricter of the two readings wins. The names of Windows' own programs that delete, reach the network, carry another command or ask for administrator rights are in the same lists as the others.
- A shell that was not measured asks for every command, as before.

## 4. What Lot P5b must build, beyond the rules

- **An environment for the command**: `NO_COLOR` and a pager that does not wait (`PAGER` and `GIT_PAGER` set to `cat`); `CI` set, so that a test runner does not stay in its watch mode because it sees a terminal. To be checked on real projects.
- **The repeat rule of the agent** (`session.timesCalled`): the third same call is refused unless an edit was accepted in between. A command that ran may have changed files: it must reset that count as an accepted edit does.
- **The masked result** keeps how the command ended (`commands.maskedCommandResult`), and does not invite the model to run it again.
- **The forms not measured** (Linux, PowerShell 7, WSL): nothing runs from the list there until it is measured (`other_shell`). Windows PowerShell and Git Bash are measured since Lot P6a (section 3.3).
- **Left out of 1.0.0**: a sandbox of the system, patterns in the list. Commands in the background and the user's own terminal in a message (`@terminal`) came with Lot P7g (0.32.0, D-091).

## 5. The measure (bench task 27, 13 December 2026)

"Run the tests and fix the failure" in an invented project of two source files: three tests fail because of two lines among the 600 of a data file. The panel's own loop, Accept edits mode, with `run_command` or without it (the panel as it ships). The bench plays the user, who accepts the project's test command and rejects every other one. An answer is right when the project's own tests, put back, pass. Mac server 0.1.19, each model at the server's default level, the arms in alternating order, the rule written before the runs, every answer read by hand.

**The counted runs, 03:24:55 to 05:26:39:**

| Model          | Right without | Right with   | Fisher     | False "all tests pass", without | With        | Median time, without and with |
| -------------- | ------------- | ------------ | ---------- | ------------------------------- | ----------- | ----------------------------- |
| `coder-medium` | 0 of 5        | **5 of 5**   | 0.008      | 4 of 5                          | 0           | 19 s, 21 s                    |
| `coder-large`  | 0 of 5        | **5 of 5**   | 0.008      | 0                               | 0           | 441 s, 99 s                   |
| `gemma4:26b`   | 2 of 5        | 4 of 5       | 0.52       | 0                               | 0           | 592 s, 148 s                  |
| `cabinet-xxl`  | 0 of 5        | 0 of 5       | 1          | 5 of 5                          | 0           | 16 s, 1 s                     |
| **All**        | **2 of 20**   | **14 of 20** | **0.0002** | **9 of 20**                     | **0 of 20** |                               |

**`cabinet-xxl` again, 05:30:48 to 05:35:19, apart and never added to the table:** in its five runs with commands it had asked for `npm test --silent`, which the played user rejected; it then stopped and asked for permission. That was a fault of the bench. With that spelling accepted (decided after the results were known): right 0 of 5 without, **4 of 5 with** (Fisher 0.048); false "all tests pass" 5 of 5 without, 1 of 5 with.

What the figures do not say:

- One task, made so that the cause shows only when the tests run. It proves that commands help there, not by how much they help elsewhere.
- The task was changed once, after one trial run an arm and before the counted runs: a failing test did not name its product. The trial runs are not counted.
- The gain of `gemma4:26b` is not proven. Four of its runs without commands, and one with, ended on the engine's failure `empty_answer`; one run of `coder-large` without commands too.
- The times are only an order of size: two models that the running bench had not asked for (`medgemma2:26b`, `cabinet-xxl`) were in the engine's memory, so somebody else used the server during the sitting. Its version, its models' windows and its engine's process did not change.

What Lot P5b takes from it:

- **The models spell the same command in several ways** (`npm test`, `npm test --silent`). The list is word for word, so the second asks even when the first is listed. Recommended: the tool's description tells the model the listed commands, to be used as they are written.
- **After a rejected command, a model may still claim success**: one run of `cabinet-xxl` said "all tests pass" when its last test run had failed. Recommended: the panel itself shows how the last command ended, next to the answer.
- A rejected command made `cabinet-xxl` stop and ask in its answer, which is right: the result of a rejection stays as it is.

Raw lines, answers, the rule and the server's state: `~/p5a-bench-results/` on the owner's Mac, outside the repository.
