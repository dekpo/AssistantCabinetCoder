# Human test P2m: the best code models in the real panel, on the Mac (about 20 minutes)

This test checks in the real VS Code what the agent's bench (decision D-044, `docs/handoffs/SERVER.md` section 10) cannot show: the three models the bench ranked first, one per machine profile, working in the panel 0.8.0 as it ships, with VS Code's TypeScript service behind `find_symbol` (`via=language`, which the bench without the editor never reaches), on two tasks each:

- **(a)** a `find_symbol` on TypeScript, with a TypeScript tab of the project open (lesson 38);
- **(b)** every caller of a function in the Rust code (task 11 of the bench, the task the models found hardest).

The models: **`gpt-oss:20b`** (profile B, 16 GB), **`qwen3.6:27b-coding`** (profile C, 32 GB), **`gpt-oss:120b`** (profile D, the Mac with 128 GB).

Follows `docs/HUMAN-TESTS-PROTOCOL.md`, lessons 1, 2, 6, 10, 16, 22, 34, 36 and 38 of `docs/LESSONS.md`, and the owner's rule: **no action of yours needs to be faster than about 20 seconds**; the agent checks the log and the saved conversations of the test profile itself and asks you only for unhurried clicks and texts to paste (given ready to copy). Every command is a Terminal (zsh) command on the Mac; **the agent runs every command that needs no click or `sudo`**. This test has no stop step and asks for no screenshot, except one if something looks wrong.

## How this test is built

- **A separate VS Code profile**: `/Users/ydekpo/p2m-vscode-data` and `/Users/ydekpo/p2m-vscode-ext`, and a throw-away project `/Users/ydekpo/p2m-test-workspace`: a copy of the desktop application's project (read only, the project itself is not touched) at the bench's commit `b77d0aa`, without its `.git`, its private notes, its secrets and its files over 2 MB, with its `node_modules` (about 11 500 files). Package 0.8.0 is installed **in the test profile only**; your normal window is not touched (lesson 10). A hash of your settings file is taken before and after.
- **The Mac's server, no setting changed**: version 0.1.14 read before the run. The three models are loaded one after the other (12.9, 27 and 65 GB): the Mac keeps at most two models, so the desktop application's model is pushed out and its next answer is slow. **Choose the moment.**
- **The answers are checked by the agent**, from the test profile's saved conversations (a throw-away project, in the test profile's own storage) with the bench's check (`test/bench/answer-check.ts`), and the tools from the log.
- **Left out on purpose:** the other eight models (the bench), editing with approval (P0b and P1 proved it; every model of the server's triage passed it), Windows.

## Part 0: prepare (agent, about 4 minutes)

**Terminal: Terminal (zsh)**, run by the agent.

**You start with:** every VS Code test window quit; your normal window open, with no blue **Update** button in its title bar (lesson 1).
**You leave with:** the package 0.8.0 built, the project copy, the test profile pointed at the Mac's server by discovery, the package installed there, the test window open.

```bash
pgrep -f "p2m-vscode-data" | wc -l
```

Expected: `0`.

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --version
```

```bash
shasum -a 256 "/Users/ydekpo/Library/Application Support/Code/User/settings.json"
```

```bash
ls /Users/ydekpo/.vscode/extensions | grep -i cabinet
```

```bash
git -C /Users/ydekpo/Documents/CURSOR/AssistantCabinetDesktop rev-parse --short HEAD && git -C /Users/ydekpo/Documents/CURSOR/AssistantCabinetDesktop status --short | wc -l
```

Expected: `b77d0aa` and `0` (the bench's copy). If not, the run record notes the commit, and the agent computes the expected answers again on the new copy before Part 1.

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && npm run package
```

Expected: ends with `assistant-cabinet-coder-0.8.0.vsix`.

```bash
rm -rf /Users/ydekpo/p2m-test-workspace /Users/ydekpo/p2m-vscode-data /Users/ydekpo/p2m-vscode-ext
```

```bash
mkdir -p /Users/ydekpo/p2m-test-workspace /Users/ydekpo/p2m-vscode-data/User /Users/ydekpo/p2m-vscode-ext && printf '{}\n' > /Users/ydekpo/p2m-vscode-data/User/settings.json
```

```bash
rsync -a --max-size=2m --exclude .git --exclude .agent-memory --exclude docs/private --exclude '.env*' --exclude '*.pem' --exclude '*.p12' /Users/ydekpo/Documents/CURSOR/AssistantCabinetDesktop/ /Users/ydekpo/p2m-test-workspace/ && find /Users/ydekpo/p2m-test-workspace -type f | wc -l
```

Expected: 11 537.

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p2m-vscode-data --extensions-dir /Users/ydekpo/p2m-vscode-ext --install-extension /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder/assistant-cabinet-coder-0.8.0.vsix
```

```bash
curl -s http://127.0.0.1:1975/health | grep -o '"version": *"[^"]*"'
```

Expected: `"version":"0.1.14"`. After your "go" (the models' loading, above):

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p2m-vscode-data --extensions-dir /Users/ydekpo/p2m-vscode-ext --new-window /Users/ydekpo/p2m-test-workspace
```

## Part 1: the window and the TypeScript service (you, about 3 minutes)

**Terminal:** none for you.

**You start with:** the test window open.
**You leave with:** the TypeScript service checked through the editor's own command, a TypeScript tab left open.

1. **Make sure this is the test window (lesson 2):** its title contains `p2m-test-workspace` and the Extensions view lists only **Assistant Cabinet Coder** (version **0.8.0**). Click **Continue without Signing In** if asked, then **Yes, I trust the authors**. The status bar reads **Cabinet: connected**.
2. In the Explorer open `apps/desktop/src/lib/ipc.ts` (a click on the file) and **leave its tab open** for the whole test. Wait 20 seconds.
3. Press **Cmd+T** (Go to Symbol in Workspace), type `mergeEntities` and wait until the list shows it (lesson 38: the service answers before the panel asks it). Press **Escape**.

**Answer:** "ready", or a screenshot `p2m-cmdt.png` if the list stays empty after 20 seconds.

## Part 2: three models, two tasks each (you, about 15 minutes)

**Terminal:** none for you.

**You start with:** the test window, `ipc.ts` open, the TypeScript service answering.
**You leave with:** six answers saved in the test profile, three models used.

Each round is the same: the agent tells you which model; you click **+** (a new conversation) in the tab **Assistant Cabinet Coder** of the right side bar, choose the model in the model pill and **check that the pill shows it before you send** (the pill first shows the first model of the list), say "ready"; the agent puts the first task in your clipboard; you click in the input, press **Cmd+V**, send, and wait for the end (the arrow comes back; the first task of a large model may take a minute, while it loads); you say "done". Then **+** again, "ready", the second task, "done". The agent reads the log and the saved conversation after each task before giving the next.

**Task (a)**, the same for the three models:

```bash
printf '%s' "Use find_symbol with references true to find where the TypeScript function mergeEntities is defined and every line that uses it. Give the files and lines." | pbcopy
```

Expected: the definition in `apps/desktop/src/lib/ipc.ts` at line 3641, and the uses in `apps/desktop/src/components/knowledge/EntitySheet.tsx` lines 10 and 620 and `apps/desktop/src/lib/ipc.manage.test.ts` lines 21 and 110 (`grep -rnw mergeEntities apps/desktop/src` on the copy); the log line `tool=find_symbol outcome=done via=language`.

**Task (b)**, the same for the three models (task 11 of the bench, without naming a tool):

```bash
printf '%s' "List every file under apps/desktop/src-tauri that calls a function named open_index (not open_index_in). Give the complete list of files." | pbcopy
```

Expected: the nine files `src/commands.rs`, `src/file_import_commands.rs`, `src/glossary_commands.rs`, `src/plugin/live/seam_tests.rs`, `src/reference_text/command.rs`, `src/whole_document/command.rs`, `src/whole_document/files.rs`, `tests/analysis_timings.rs` and `tests/speech_repair.rs` (all under `apps/desktop/src-tauri`), and no other.

The order of the rounds: **`gpt-oss:20b`**, then **`qwen3.6:27b-coding`**, then **`gpt-oss:120b`**.

**What the agent reads after each task (lesson 22):** the last lines of the test profile's log (the model, the tools, `via=language` for task (a), no `code=` of a failure, no path or text in any line) and the saved conversation (the answer, scored with `test/bench/answer-check.ts`):

```bash
find /Users/ydekpo/p2m-vscode-data/logs -name "*Cabinet*.log" -exec grep -h "call=" {} \; | tail -30
```

```bash
find /Users/ydekpo/p2m-vscode-data/User/workspaceStorage -path "*assistant-cabinet-coder*" -name "*.json" -newer /Users/ydekpo/p2m-vscode-data/User/settings.json
```

(If a task ends with an engine failure, `provider_error` or `empty_answer`, the run record notes it and the task is sent once more in a new conversation.)

**Answer:** "ready" and "done" for each of the six tasks.

## Part 3: clean up (you, then the agent, about 2 minutes)

1. **Quit the test instance from its own Dock icon** (right-click, **Quit**; lesson 16). Say "quit".

```bash
pgrep -f "p2m-vscode-data" | wc -l
```

Expected: `0`; nothing below runs before it (lesson 6).

```bash
shasum -a 256 "/Users/ydekpo/Library/Application Support/Code/User/settings.json"
```

Expected: the same hash as in Part 0.

```bash
ls /Users/ydekpo/.vscode/extensions | grep -i cabinet
```

Expected: the same list as in Part 0.

```bash
rm -rf /Users/ydekpo/p2m-test-workspace /Users/ydekpo/p2m-vscode-data /Users/ydekpo/p2m-vscode-ext
```

Nothing was changed on the server, so nothing is undone there.

## Walked by the agent before the run (30 November 2026)

- The bench on the eleven models (`docs/handoffs/SERVER.md` section 10): three sittings on 30 November 2026, the numbers per model and their time windows there.
- The expected answers of tasks (a) and (b) computed on the bench's copy of the desktop project (commit `b77d0aa`) with `grep`.
- `npm test`: **548 tests, all passing** before the run (522 at the start of the lot; 26 added in `test/answer-check.test.ts` for the bench's check), `npm run lint` and `npx prettier --check .` clean; nothing under `src/`, `media/`, `package.json` or `package-lock.json` changed (`git diff --stat develop` empty for them).
- **Not walked**, the owner's part: everything in the editor, above all the answers of VS Code's TypeScript service (`via=language`) to models other than `gpt-oss:20b`.

## Run record (30 November 2026, played by the owner on the Mac, walked step by step in the chat)

**Verdict: passed.** Each of the three models answered both tasks right, with every tool call valid, no engine failure and `via=language` for every `find_symbol`.

- **Date and versions:** 30 November 2026, 14:50 to 15:02 (Paris); VS Code 1.148.0; server `"version":"0.1.14"`; package 0.8.0 (34 files, 127.73 KB) installed in the test profile only; the project copy 11 537 files at the desktop project's commit `b77d0aa`, clean.
- **Part 0** (agent): no test instance running; settings hash `b73ff1fc…ec11ab`; extensions of the normal profile `assistant-cabinet-coder-0.2.1`; no update waiting.
- **Part 1:** the test window showed 0.8.0 and **Cabinet: connected**; `ipc.ts` opened and left open; Cmd+T found `mergeEntities()` in `apps/desktop/src/lib/ipc.ts` at once (the owner's screenshot): the TypeScript service answered before the panel asked it (lesson 38).
- **Part 2**, each answer read in the saved conversation and on the owner's screenshots, the tools in the log:

  | Model                | Task (a) `find_symbol` on TypeScript                                                                                       | Task (b) every caller of `open_index`                                                                                  |
  | -------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
  | `gpt-oss:20b`        | right: 3641 to 3643 and the four uses; `find_symbol` (`via=language`, 29 ms), `read_file`, two `search_text`; 5 steps, 8 s | right: the nine files, none other; three `search_text` (the last files only); 4 steps, 7 s                             |
  | `qwen3.6:27b-coding` | right; one `find_symbol` (`via=language`, 25 ms); 2 steps, 7 s with the model's loading                                    | right; two `search_text`; 3 steps, 12 s                                                                                |
  | `gpt-oss:120b`       | right; `find_symbol` (`via=language`, 25 ms) and `read_file`; 3 steps, 23 s with 17 s of loading                           | right files, **its sentence in Chinese** to the English question; two `search_text` and two `read_file`; 5 steps, 16 s |

- **Deviated:** (1) the first send of task (a) went to `devstral-2`, the model the pill showed when the window opened (the first in the list), before the owner chose `gpt-oss:20b`: an extra conversation, right too (`find_symbol` `via=language`, 2 steps); the script now says to check the pill before every send. (2) `gpt-oss:120b` answered task (b) with a Chinese sentence above the list: the bench's language check knew no Chinese, so it learned it (`zh`, told by its characters, one test added). (3) Cosmetic, left for later (lesson 34): `gpt-oss:120b` wrote `\n` as text inside a table cell of its answer to task (a).
- **The log:** 31 lines over the run; no `code=` of a failure; no path, file name, symbol or text in any line.
- **Part 3:** the test instance quit by the owner; `pgrep` 0; the settings hash the same as in Part 0; the normal profile's extensions unchanged; the test folders deleted. Nothing was changed on the server.
