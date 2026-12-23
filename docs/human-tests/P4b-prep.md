# Run record P4b-prep: the release's preparation, on the Mac (21 December 2026)

Lot P4b-prep (decisions D-130 to D-133) has no human test of the extension: it changes no code. This record holds what was measured on the Mac and what the owner did for the two stores. The release's human test stays with P4b, after P8m.

## Step 0: the Mac's stash

`git stash list` showed one entry, `stash@{0}` ("On develop: Mac docs not committed, before 21 Dec 2026"), made on `b07544c` (17 December 2026), 22 tracked documents and no untracked file. `origin/develop` was 52 commits ahead (`eec16fc`). Table given to the owner (in French), and her answer:

| File                                                             | What the stash has that `develop` lacks                                                                                                                                                                                                                           | Kept?                                                                    |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `docs/DECISIONS.md`                                              | A decision "D-093 the short road" (release with the desktop 0.3.0, no date, mail and calendar not the extension's); `develop` gives D-093 to P7f, and the order is overtaken                                                                                      | No; its rule on the mail and the calendar is respected (nothing written) |
| `docs/AUDIT-FEATURES.md` 10.10, `docs/SESSION/PLAN-EXTENSION.md` | The order of the short road                                                                                                                                                                                                                                       | No: overtaken                                                            |
| 16 files `SESSION-P7d` to `SESSION-P8l`                          | One line "AFTER THE RELEASE" each                                                                                                                                                                                                                                 | No: most of these lots are built                                         |
| `SESSION-P8e-finish.md`                                          | The short road's additions and a list of small faults; P8e is built (D-099), the flaky test was found (lesson 118); still open: the `@` menu's title **Files and folders** with terminals, "1 error, 0 others", Plan's choices under an answer that is not a plan | **Yes**: the three open faults, in `SESSION-P4b-release.md`              |
| `SESSION-P4b-release.md`                                         | The README's compatibility table (the desktop 0.3.0, the server's two packages, macOS, Windows 10 22H2, Windows 11, each only if seen); the security review's additions                                                                                           | **Yes**: the table in the README and in P4b; the review covers the rest  |
| `SESSION-P8m-dress-rehearsal.md`                                 | A task 0 "what is delivered, tried for real" (the desktop's channel, `compute_table`, the server's two packages installed by their installers, the licence refusal seen, the `.vsix` on three clean systems, what to hand back)                                   | **Yes**: in `SESSION-P4b-release.md`, for P8m                            |

The owner chose "keep the three" (21 December 2026). The stash was neither applied nor dropped.

## Baseline on the Mac (`develop` at `eec16fc`, 0.48.0)

`npm test`: **2 350 tests, 2 335 pass, 4 skipped, 11 fail.** Two causes, both older than this lot:

- **The contract guard** (`test/guards.test.ts`, "is byte-identical to the server's copy when both are present"): the server's `docs/IDE-CONTRACT.md` now has `default_model` (its D-171). Known kind of failure: the copy is made once the server's lot is done, never by editing the test.
- **`test/session-questions.test.ts` is flaky**: alone, three runs gave 2, 0 and 2 failures ("no question card"; the suite's hook then fails on `ENOTEMPTY` while it removes its temporary folder). Its helper `waitForCard` waits a fixed number of turns of the event loop (2 000 `setImmediate`), not a time: on a loaded machine the card is drawn later. Not edited (an existing test); for P4b, with the owner's yes (lesson 118: a suite that fails by chance cannot prove a release).

## The suite at the end of the lot

`npm test`: **2 360 tests, 2 348 pass, 4 skipped, 8 fail**: the same two causes as the baseline (the contract guard; `test/session-questions.test.ts`, which failed 7 times in this run against 9 in the baseline), and the 11 tests of the new `test/package-files.test.ts` pass. `npm run lint` and `npx prettier --check .` are clean. `git diff --stat origin/develop -- src media test AGENTS.md docs/SESSION/COMMON-RULES.md docs/IDE-CONTRACT.md docs/VIBE-CODING-PRACTICES.md` is empty apart from the new test file, which is untracked.

## The trial package (0.48.0)

`npx vsce ls --no-dependencies`, then `npm run package` with the script without `--allow-missing-repository`:

- **69 files, 574 565 bytes** (vsce: 561.1 KB; 2 034 982 bytes unpacked).
- **SHA-256** `137d24e49fd794bd3594d8ea32638f03fecc3fa3bb3e95cfa057b17532a89d0f` (a trial, never installed).
- **Files:** `extension.vsixmanifest`, `[Content_Types].xml`, `extension/LICENSE.txt`, `extension/readme.md`, `extension/package.json`, `extension/images/icon.png`, `extension/images/panel.svg` (the side bar's icon, not a picture of the README), `extension/media/panel.css`, `extension/media/panel.js`, and the 60 files `extension/out/src/*.js`. No test, fixture, bench, source, map or document.
- The README's relative links were written again by vsce on the public repository (`https://github.com/dekpo/AssistantCabinetCoder/blob/HEAD/docs/ARCHITECTURE.md`, `.../docs/IDE-CONTRACT.md`).
- The file was deleted after the measure. An older `assistant-cabinet-coder-0.27.0.vsix`, not made by this lot, stays in the folder (ignored by git).

## The two stores

Filled in as the owner went through each step (the agent cannot see her screen).

| Step                                                                                                                        | State                                            |
| --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Marketplace: the name `assistantcabinet` free before (public query)                                                         | free, 21 December 2026                           |
| Open VSX: the name `assistantcabinet` free before (`GET /api/assistantcabinet`)                                             | 404, free, 21 December 2026                      |
| Marketplace: publisher **Assistant Cabinet AI**, identifier `assistantcabinet`, owned by the organisation's contact address | made by the owner, 21 December 2026              |
| Open VSX: GitHub sign-in `dekpo` linked to the organisation's Eclipse account, Publisher Agreement signed                   | made by the owner, 21 December 2026              |
| Tokens (Marketplace, Open VSX)                                                                                              | not made, on purpose (D-133: Trusted Publishing) |
| Open VSX: namespace `assistantcabinet`                                                                                      | created on the day of the publication (D-133)    |

The owner's message of 21 December 2026, in the evening, gave these facts (the agent saw no screen). Azure DevOps retires its global tokens on 27 January 2027, so 1.0 is published by Trusted Publishing and no token is asked for (D-133). The desktop is not told yet (task 5): its condition, both names reserved, waits for the Open VSX namespace.
