# Human test P2c: finding one's way in a large project, on the Mac (about 20 minutes)

This test proves what Lot P2c built (decision D-043) in the real VS Code, which the agent's bench cannot show (it has no editor, so it only uses the plain text rules): (a) on TypeScript, which VS Code understands without any extension, `find_symbol` and `outline` answer **from the language service**; (b) on Rust, with no Rust extension in the test profile, they answer **from the plain text rules** and say so; (c) a question about every caller of a function, which 0.7.0 answered wrongly on the bench, is answered by the finer search; and `.gitignore` keeps `node_modules` and build output out of the results.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`, lessons 1, 2, 6, 10, 16, 22, 34 and 36 of `docs/LESSONS.md`, and the owner's rule: **no action of yours needs to be faster than about 20 seconds**; the agent checks the log, the files and the screenshots itself and asks you only for unhurried clicks, texts to paste (given ready to copy) and named screenshots. Every command is a Terminal (zsh) command on the Mac; **the agent runs every command that needs no click or `sudo`**. This test has no stop step.

## How this test is built

- **A separate VS Code profile**: `/Users/ydekpo/p2c-vscode-data` and `/Users/ydekpo/p2c-vscode-ext`, and a throw-away project `/Users/ydekpo/p2c-test-workspace`: a copy of the desktop application's project (read only, the project itself is not touched), without its `.git`, its private notes and documents, its secrets and its files over 2 MB, but **with** its `node_modules` (which its `.gitignore` leaves out), about 11 500 files. Package 0.8.0 is installed **in the test profile only**; your normal window is not touched (lesson 10). A hash of your settings file is taken before and after.
- **The Mac's server, no setting changed**: version 0.1.14 read before the run; `gpt-oss:20b` (window 32768, tools). It is loaded by the test (about 13 GB): the Mac keeps at most two models, so the desktop application's model may be pushed out and its next answer be slow. **Choose the moment.**
- **The tasks name the tool to use** (for example "Use find_symbol"): the bench showed that `gpt-oss:20b` reaches for `search_text` first, and this test must see the language service answer. Whether models choose the new tools by themselves is measured by the bench, not here.
- **Left out on purpose:** the stub and the plain text rules of other languages (the unit tests), other models (the bench and Lot P4a), Windows.

## Part 0: prepare (agent, about 4 minutes)

**Terminal: Terminal (zsh)**, run by the agent.

**You start with:** every VS Code test window quit; your normal window open, with no blue **Update** button in its title bar (lesson 1).
**You leave with:** the package 0.8.0 built, the project copy, the test profile pointed at the Mac's server by discovery, the package installed there, the test window open.

```bash
pgrep -f "p2c-vscode-data" | wc -l
```

Expected: `0`.

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --version
```

```bash
shasum -a 256 "/Users/ydekpo/Library/Application Support/Code/User/settings.json"
```

```bash
cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && npm run package
```

Expected: ends with `assistant-cabinet-coder-0.8.0.vsix`.

```bash
rm -rf /Users/ydekpo/p2c-test-workspace /Users/ydekpo/p2c-vscode-data /Users/ydekpo/p2c-vscode-ext
```

```bash
mkdir -p /Users/ydekpo/p2c-test-workspace /Users/ydekpo/p2c-vscode-data/User /Users/ydekpo/p2c-vscode-ext && printf '{}\n' > /Users/ydekpo/p2c-vscode-data/User/settings.json
```

```bash
rsync -a --max-size=2m --exclude .git --exclude .agent-memory --exclude docs/private --exclude '.env*' --exclude '*.pem' --exclude '*.p12' /Users/ydekpo/Documents/CURSOR/AssistantCabinetDesktop/ /Users/ydekpo/p2c-test-workspace/ && find /Users/ydekpo/p2c-test-workspace -type f | wc -l
```

Expected: about 11 500.

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p2c-vscode-data --extensions-dir /Users/ydekpo/p2c-vscode-ext --install-extension /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder/assistant-cabinet-coder-0.8.0.vsix
```

```bash
curl -s http://127.0.0.1:1975/health | grep -o '"version": *"[^"]*"'
```

Expected: `"version":"0.1.14"`. After your "go" (the model's loading, above):

```bash
"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" --user-data-dir /Users/ydekpo/p2c-vscode-data --extensions-dir /Users/ydekpo/p2c-vscode-ext --new-window /Users/ydekpo/p2c-test-workspace
```

## Part 1: (a) TypeScript through the language service (you, about 7 minutes)

**Terminal:** none for you.

**You start with:** the test window open.
**You leave with:** two tasks done by `gpt-oss:20b`, two screenshots.

1. **Make sure this is the test window (lesson 2):** its title contains `p2c-test-workspace` and the Extensions view lists only **Assistant Cabinet Coder** (version **0.8.0**). Click **Continue without Signing In** if asked, then **Yes, I trust the authors**. The status bar reads **Cabinet: connected**.
2. **Wake the TypeScript service:** in the Explorer open `apps/desktop/src/lib/ipc.ts` (a click on the file is enough), wait 20 seconds, then close its tab. (VS Code's TypeScript service answers questions about the whole project only once a TypeScript file was opened.)
3. Open the tab **Assistant Cabinet Coder** in the right side bar, choose **gpt-oss:20b** in the model pill. Say "ready". The agent puts the task in your clipboard:

```bash
printf '%s' "Use find_symbol with references true to find where the TypeScript function mergeEntities is defined and every line that uses it. Give the files and lines." | pbcopy
```

Click in the input, press **Cmd+V** and send. Wait for the end (the arrow comes back). Expected: a tool line **Symbol** `mergeEntities`, then an answer naming `apps/desktop/src/lib/ipc.ts` line 3641 and the files that call it. **Take the screenshot `p2c-a-symbol.png`.**

4. Click **+** (a new conversation). Say "ready". The agent puts the task in your clipboard:

```bash
printf '%s' "Use outline on apps/desktop/src/lib/ipc.ts, then tell me the line range of the function mergeEntities and of the interface AppSettings." | pbcopy
```

Click in the input, press **Cmd+V** and send. Expected: a tool line **Outline** `apps/desktop/src/lib/ipc.ts`, then the two line ranges (`mergeEntities` from line 3641; `AppSettings` from line 139). **Take the screenshot `p2c-a-outline.png`.**

**What the agent reads before calling this part done (lesson 22):** the test profile's log has a line `tool=find_symbol outcome=done via=language` and a line `tool=outline outcome=done via=language`, no path or text in any line:

```bash
find /Users/ydekpo/p2c-vscode-data/logs -name "*Cabinet*.log" -exec grep -h "call=" {} \; | tail -40
```

(If the TypeScript service has not finished loading the project, `find_symbol` may answer `via=text`: the result then says "found by plain text rules". The run record notes it, and the step is played once more after another 20 seconds.)

**Answer:** "ready" twice, "done" after each task, and the two screenshots.

## Part 2: (b) Rust through the plain text rules, and (c) every caller (you, about 7 minutes)

1. Click **+**. Say "ready". The agent puts the task in your clipboard:

```bash
printf '%s' "Use outline on apps/desktop/src-tauri/src/index_store.rs and list every public struct and public enum of that file with its line number." | pbcopy
```

Click in the input, press **Cmd+V** and send. Expected: a tool line **Outline**, then twelve names with their lines (for example `IndexStore` 46, `RefreshWrite` 120, `StoredSection` 2393). **Take the screenshot `p2c-b-rust.png`.**

2. Click **+**. Say "ready". The agent puts the task in your clipboard:

```bash
printf '%s' "List every file under apps/desktop/src-tauri that calls a function named open_index (not open_index_in). Give the complete list of files." | pbcopy
```

Click in the input, press **Cmd+V** and send. Expected: nine files (among them `src/commands.rs`, `src/glossary_commands.rs`, `tests/analysis_timings.rs`, `src/whole_document/files.rs`), no file under `node_modules`. **Take the screenshot `p2c-c-callers.png`.**

**What the agent reads:** the line `tool=outline outcome=done via=text` (no Rust extension in the test profile), the `search_text` and `find_files` lines, no `code=context_too_large`, no path or text in any line (the same command as in Part 1).

**Answer:** "ready" twice, "done" after each task, and the two screenshots.

## Part 3: clean up (you, then the agent, about 2 minutes)

1. **Quit the test instance from its own Dock icon** (right-click, **Quit**; lesson 16). Say "quit".

```bash
pgrep -f "p2c-vscode-data" | wc -l
```

Expected: `0`; nothing below runs before it (lesson 6).

```bash
shasum -a 256 "/Users/ydekpo/Library/Application Support/Code/User/settings.json"
```

Expected: the same hash as in Part 0.

```bash
ls /Users/ydekpo/.vscode/extensions | grep -i cabinet
```

Expected: the same list as before the test.

```bash
rm -rf /Users/ydekpo/p2c-test-workspace /Users/ydekpo/p2c-vscode-data /Users/ydekpo/p2c-vscode-ext
```

Nothing was changed on the server, so nothing is undone there.

## Walked by the agent before the run (30 November 2026)

- `npm test`: **521 tests, all passing** (472 at the start of the lot; 49 added in `test/patterns.test.ts`, `test/globs.test.ts`, `test/navigation.test.ts` and `test/navigation-tools.test.ts`; four existing tests changed with the owner's approval, D-043 (3)); `npm run lint` and `npx prettier --check .` clean; the untouchable paths unchanged (`git diff --stat develop` empty for them).
- The package `assistant-cabinet-coder-0.8.0.vsix` was built: 34 files, 127.55 KB, with `out/src/patterns.js`, `globs.js` and `navigation.js`.
- The new tools were run without a model on the bench's copy of the desktop project: `find_files` of `knowledge_*_walk.rs` (3 files, 181 ms), `*.rs` (435 files, the first 100 listed), `*.js` (1 file: `node_modules` and `dist` left out by `.gitignore`); `outline` of `index_store.rs` (148 definitions by the plain text rules, 4 ms), of `ipc.ts` (339) and of a Markdown guide (18 headings); `find_symbol` of `SlotGuard` and `open_index` with their uses (under 600 ms); `search_text` with a regular expression in files-only mode (1.5 s over the project), with context lines and with a second page.
- The bench (`test/bench/context-bench.ts`, `gpt-oss:20b`), before and after: `docs/handoffs/SERVER.md` section 8 and D-043 (8).
- **Not walked**, the owner's part: everything in the editor, above all the answers of VS Code's language services (`via=language`), which the bench cannot reach.

## Run record (30 November 2026, played by the owner on the Mac, walked step by step in the chat)

**Verdict: passed, after one fix made during the test** (D-043 (9), lesson 38). Every task's answer was right; every behaviour the test names was seen in the log.

- **Part 0** (agent): no test instance running; VS Code 1.148.0; settings hash `90df2fbc…e16143`; extensions of the normal profile: `assistant-cabinet-coder-0.2.1`; server `"version":"0.1.14"`; the project copy 11 537 files; package 0.8.0 installed in the test profile only; the test window opened by the agent after the checks.
- **Part 1, `find_symbol` (a):** first run right (the definition at `ipc.ts` 3641 to 3643 and the four uses in `EntitySheet.tsx` 10 and 620 and `ipc.manage.test.ts` 21 and 110, which `grep` confirms), but logged `via=text`. The agent first guessed that the TypeScript tab had been closed too early (step 2 of this script); the step played again with the tab open gave `via=text` again. The editor's own "Go to Symbol in Workspace" (Cmd+T, screenshot `p2c-a-cmdt.png`) showed the cause: VS Code's TypeScript service names the function `mergeEntities()`. Fixed (`navigation.bareSymbolName`, one test added, 522 tests, lint and format clean), package rebuilt and reinstalled with `--force` in the test profile, window reloaded: the third run logged **`tool=find_symbol outcome=done via=language`** (60 ms instead of 441 and 515), the answer right (screenshot `p2c-a-symbol-3.png`). Closing the tab in step 2 was not a cause.
- **Part 1, `outline` (a):** **`tool=outline outcome=done via=language`** (10 ms, 344 definitions); `mergeEntities` 3641 to 3643 and `AppSettings` 139 to 224, both right (`p2c-a-outline.png`). The outline is cut at 300 lines (D-043 (6)) and `mergeEntities` lies past the cut, so the model found it with one `search_text`: right, and a note for later (an outline of a very long file could say which part was left out).
- **Part 2, Rust (b):** first run `tool=outline outcome=done via=text` (18 ms, 148 definitions), three `read_file` calls, then `code=empty_answer` from the engine (its known failure, `docs/handoffs/SERVER.md` sections 7 and 8); played again: `via=text` (16 ms), two `search_text`, the twelve public structs and enums with their right lines (`p2c-b-rust.png`).
- **Part 2, every caller (c):** four `search_text` calls (one files only), the **nine right files** (the same list as `grep` on the copy), none under `node_modules` (`p2c-c-callers.png`); the largest request 7 358 prompt tokens.
- **The log:** 43 lines over the run; no `code=context_too_large`; no path, file name, symbol or text in any line.
- **Part 3:** the test instance quit by the owner; `pgrep` 0; the normal profile's extensions unchanged. **The settings hash differed** (`b73ff1fc…ec11ab`): VS Code's own local history of the file shows one line added at 11:35 by the normal window, `"claudeCode.preferredLocation": "panel"`, a setting of another extension; the hash before it is `90df2fbc…`, the one read in Part 0. The test profile was separate and the extension writes no setting of another extension: not caused by the test. The test folders deleted. Nothing was changed on the server.
- **Found for the script, not the product:** step 2 of Part 1 (closing the TypeScript tab) is harmless but useless; a later script keeps the tab open and checks the service with Cmd+T first (lesson 38).
