# Lot P4b: security review, release 1.0.0 and the full human test

> **DO NOT LAUNCH YET (the owner, 17 December 2026, in the afternoon, D-090).** The release waits for the lots P7d to P8m, in the order of `docs/AUDIT-FEATURES.md` section 10.10; the last one before this file is `SESSION-P8m-dress-rehearsal.md`, which aligns it. No date below holds: 24 December 2026 is the wish, January 2027 is accepted. The note (5) below on the server's `edition` goes to `SESSION-P8e-finish.md`.

> **Added by the owner on 21 December 2026: 1.0 is published in the stores, Open VSX and the Visual Studio Marketplace** (her answer to the coordinating agent's question; write it as this lot's first decision, before any other work). Why: the desktop application's LibreOffice card names VS Code only once the extension can be found in the editors' Extensions view. VS Code's view searches the Visual Studio Marketplace only; Cursor, VSCodium, Windsurf and Theia search Open VSX. So both, under the one publisher `assistantcabinet` (D-004), the same `.vsix` checked once (task 4), after the human test passed and the owner said yes to that exact file. To add to this lot:
>
> - **ask the owner at the start for the two accounts, made by her and never by the agent:** (1) a Microsoft account, an Azure DevOps organisation, a personal access token with the scope Marketplace > Manage, and the publisher `assistantcabinet` created at `https://marketplace.visualstudio.com/manage` (check first that the name is free; reserve it early); (2) an Eclipse account, the Open VSX publisher agreement signed, an access token at `https://open-vsx.org`, and the namespace `assistantcabinet` created. The tokens are typed by the owner in her own terminal (`vsce login`, an environment variable for `ovsx`), never pasted in the chat, never written in a file of the repository or a log;
> - **a dev dependency to ask the owner for:** `ovsx` (Eclipse Public Licence 2.0), pinned to an exact version, beside `@vscode/vsce` 4.0.0, which already publishes; no install script;
> - **before publishing, the store page is the README:** `package.json` without `--allow-missing-repository` (a public `repository` address, or the README's pictures given an absolute base with `--baseContentUrl` and `--baseImagesUrl`), no SVG picture in the README, `icon` a PNG of at least 128 pixels, `license` MIT with `LICENSE` in the package, `categories` and `keywords` chosen, the `publisher` unchanged; the description says plainly that the extension needs an Assistant Cabinet server (its licence) and sends nothing to any other host;
> - **the commands for the owner** (git and publishing are hers): `npx vsce publish --packagePath assistant-cabinet-coder-1.0.0.vsix` and `npx ovsx publish assistant-cabinet-coder-1.0.0.vsix`, given in full in the message that asks for them; then the agent checks both public pages itself (version, README, icon) and searches for the extension in a clean VS Code profile's Extensions view and in Cursor's;
> - **the namespace's ownership on Open VSX** (an issue the owner opens so the name shows as verified) and the Marketplace's **verified publisher** (a domain of the owner's) are optional, after the release;
> - **tell the desktop** (`docs/handoffs/DESKTOP.md`) the two public addresses once they answer, so that its card names VS Code in its next version (not 0.3.0, released before 1.0).

> **Prepared by Lot P4b-prep on the Mac, 21 December 2026 (D-130 to D-133; run record `docs/human-tests/P4b-prep.md`), beside Lot P7l on the PC.** Done, on `develop` at `eec16fc` (0.48.0), on the branch `feat/p4b-prep`, which is merged into `develop` **after** `feat/p7l-hooks`:
>
> - **task 1, the security review, on 0.48.0:** `docs/SECURITY.md`, 16 findings (no high; medium: F1 plain HTTP to a network address not warned, F2 a UNC path touched before it is checked on Windows, F3 a file named `.git` written at once; then 8 low and 5 notes), each with its fix proposed. **P4b makes the fixes** F1 to F11 with their tests (or the owner accepts one by name), and reviews what P7l added (the section **Still to review**: the hooks, the start model);
> - **task 2, the README:** rewritten for a stranger at its top (the server and its licence, no other host; **Install** from the two stores first, the `.vsix` without a store; **Connect to your server**; **Without administrator rights** with the 16 GB for `coder-mini`; **Compatibility**, only what was seen). The README was merged with P7l's words on `feat/p4b-prep` (its hooks' paragraph and its **The first model** kept, its status paragraph left out like the others, the package's name 0.49.1). Left to P4b: the 16 GB sentence in `messages.PANEL.noModelsPersonal` (P7l changes `src/messages.ts`), the compatibility rows P8m sees (below), and F15, F16 in **Privacy**;
> - **task 4, the package, as a trial at 0.48.0:** no `.vscodeignore` (vsce refuses one beside the allow-list `files`, D-131); `test/package-files.test.ts`; the `package` script without `--allow-missing-repository` (the repository is public); `private` kept; `ovsx` 1.5.0 added; 69 files, 574 565 bytes, deleted. Left to P4b: the version 1.0.0, the package of the day, its file list, size and SHA-256, `npm audit` again;
> - **the two stores (D-133, the owner, 21 December 2026, in the evening; it replaces the tokens of the owner's note above):** the accounts exist (the Marketplace's publisher **Assistant Cabinet AI**, identifier `assistantcabinet`; Open VSX through the GitHub sign-in `dekpo`, linked to the organisation's Eclipse account, Publisher Agreement signed). **No token is made, and none is asked of the owner:** Azure DevOps retires its global tokens on 27 January 2027, so 1.0 is published by **Trusted Publishing**, which both stores offer. **The Open VSX namespace `assistantcabinet` is created on the day of the publication.** P4b reads each store's Trusted Publishing documentation that day and sets it up with the owner by clicks, one step per message. Its pipeline file is new and needs her yes: started by her own tag only, rights reduced to the publishing job, actions pinned to a commit, and the published `.vsix` the one the human test checked (SHA-256). Only after the human test passed and the owner said yes to that exact file. Then the agent checks both public pages itself (version, README, icon), searches for the extension in a clean VS Code profile's Extensions view and in Cursor's, and tells the desktop the two public addresses (`docs/handoffs/DESKTOP.md`). The commands by hand stay as a way back only, if Trusted Publishing fails; they need a token, which goes against D-133 point 2, so only with the owner's new yes:
>
>   ```zsh
>   cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && npx vsce publish --packagePath assistant-cabinet-coder-1.0.0.vsix
>   ```
>
>   ```zsh
>   cd /Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder && npx ovsx publish assistant-cabinet-coder-1.0.0.vsix
>   ```
>
> - **kept from the Mac's stash of 19 December (the owner's choice):**
>   1. **for P8m, a task 0, "what is delivered, tried for real"**: a table in its run record, each line with the version and SHA-256 of the package, the system, seen or not seen; nothing written as working that was not seen. The desktop's channel with a build of the desktop 0.3.0 (one dictation, one calculation, the card that names the words not understood, `licence_required` from the application); `compute_table` among today's tools, five runs of question (a) of `docs/human-tests/P6c-spreadsheets.md` with `coder-medium` (a model that does not call it is a fault, lesson 106); the full server's package and the Personal edition's, each installed by its own installer, the second from an account without administrator rights, with the desktop's `docs/SESSION-BILLING/12-CODER-personal-edition-check.md` and the entry **Connect VS Code...** from the click to the first answer; the licence refusal seen for real in the panel (the server's section 12.4); the `.vsix` on three clean systems, Windows 10 22H2, Windows 11 and a Mac (no earlier record names Windows 10: say it if it stays unproved); the mail and the calendar of the desktop 0.3.0 named nowhere (README, panel, package); and, carried by the owner, what the desktop's file 12 and the server's packages showed;
>   2. **the README's compatibility table holds only what was seen**: the desktop 0.3.0, the server's two packages with their versions, macOS, Windows 10 22H2, Windows 11, each added by P8m or P4b only once seen;
>   3. **three small faults still open** (their run records): the `@` menu's title **Files and folders** when it lists terminals too (P7g); "1 error, 0 others" where "1 error" would do (P4c); in Plan, the plan's choices under an answer that is not a plan (P2t);
> - **found on the Mac's baseline (2 350 tests, 2 335 pass, 4 skipped, 11 fail):** the contract guard (the server's `default_model`, its D-171: the copy is the owner's, once the server's lot is done) and **`test/session-questions.test.ts`, flaky** (its `waitForCard` counts turns of the event loop, not time; 2, 0 and 2 failures in three runs alone). To correct with the owner's yes before the release's suite is trusted (lesson 118).

> **Update of 17 December 2026 (D-083 to D-087): P7 comes first.** The owner wants the study of a git repository in 1.0. **Launch `SESSION-P7-web-repository.md`, then this file** once `feat/p7-web-repository` is merged into `develop`. To add to this lot:
>
> - in the **security review**: the address of a repository reaches a shell (`repositories.parseRepositoryAddress` writes it again from letters, figures and `. _ -`); a copy lies outside the project, is only read, and none of its programs runs; a link in it cannot lead out (`core.symlinks=false`, and `resolvePath`); a project's command file is a text that gives no right;
> - in the **README**, the sections exist, and **Privacy** names git as the one other use of the network;
> - in the **human test**: one repository copied, one `/review`;
> - **settled:** the line "No edit was applied" is built (D-087): the question below, from D-075, is not to ask;
> - **the desktop answered** our section 17, point 1 (`not_understood`): built, to see with its 0.2.8.
> - **P7 done on 17 December 2026** (D-088, D-089): walked by the agent, played by the owner (nine steps of ten, the tenth corrected and measured 5 of 5). The baseline is now **1 819 tests, 1 810 passed, 8 skipped, 1 failed** (the contract guard, D-080, until the owner copies the contract). Still to see: the card's `not_understood` with the desktop application open, and whether `coder-medium` calls `compute_table` among the tools P7 added (lesson 106): measure it five times in this lot's human test if it was not done before. Not of P7, to weigh here: a CSV in Windows-1252 is "not a text file" for `read_file`.
> - **the server answered** our sections 27 and 28 (its `docs/handoffs/CODER-EXTENSION.md`, section 12, D-157, read on its `develop` at `c3d84a1`): (1) the four commands of the Personal edition go **key before model**: our README already has that order, keep it; (2) say **16 GB of memory** for `coder-mini` (no graphics card) before the user types the install command, because the server refuses only after the 3.3 GB download on a computer of 8 to 15 GB: in the README's **Without administrator rights** and in `messages.PANEL.noModelsPersonal`, keeping the words `test/plain-limits.test.ts` checks; (3) in the **human test** on Windows, the licence refusal `ended` against the server of its section 12.4 (port 1979, a temporary folder, no engine, the licence file made again for each trial; `released` and `missing` the same way): the panel was never tried against it; (4) a new server has no default model, and one of 0.1.47 or earlier may keep `coder-mini` as its default: the panel always sends `model` and starts on the first model of the range when the default is empty (`models.startModel`), nothing to change; ~~(5) **the edition named by the server** (its section 12.6, read on its `develop` at `5f83f67`, 17 December 2026): `GET /ide/v1/models` and `GET /health` carry `edition`, `"server"` or `"personal"`, additive (`ide_api` stays 1), in the installers of 20 December. A server of 0.1.47 or earlier does not send it: read it as `"server"` and keep the folder and the marker (`discovery`, Lot P6d), which do not move. In the Personal edition `/health` answers only `{"status": "ok"}` without a key, so read the field from `/ide/v1/models` (`client`). Today the panel knows a Personal edition only when it is installed on this computer (`Target.edition`); the server's word would also name one reached elsewhere. To build here (`client`, `session`, their tests), then try it against an installed edition once the installers exist.~~ **Built in Lot P8e (D-099):** read from `/ide/v1/models` (`client.parseModels`, `ModelsResult.edition`), the server's word wins over this computer's (`session`), absent means as before; `test/edition.test.ts`. Still to try against an installed edition once the installers exist (this release's human test).

> **DO NOT LAUNCH YET (the owner, 15 December 2026, D-077).** The first release waits for four lots: **P6a** (Windows, merged), **P6d** (nothing limited in silence, D-079), **P6b** (the desktop's channel and dictation) and **P6c** (the desktop's spreadsheet engine). The dates given below are void. Each of these lots aligns this file at its end. **P6a is built (0.28.0, D-078); the next file to launch is `SESSION-P6b-dictation.md`.**
>
> **Update of 16 December 2026 (end of P6c, D-082): the four lots are built, and this is the next file to launch**, once `feat/p6c-spreadsheets` is merged into `develop` (`git log --oneline develop`). Version **0.30.0**. These replace every older version and test count below; count the tests again at the start. To add to this lot:
>
> - in the **security review**: the local channel (`channel`, the only module with `node:net`: a local pipe or socket, never a network address, the secret never kept); a calculation (`tables`) sends a path, a SHA-256 and a question to the application of this computer, and gives the model 50 rows at most; the log has codes and durations only;
> - in the **README**, **Dictation** and **Exact figures from spreadsheets** exist: keep "trust the card" and the limits;
> - in the **human test**: one dictation and one calculation; with the 0.2.8 installer of the desktop application, its `licence_required`, never received so far;
> - **read first** the desktop's answer to `docs/handoffs/DESKTOP.md`, section 17 (questions misread without a sign). If it answers with the words not understood, our doubts (`tables.doubtsOf`) follow it;
> - **after the release**, a lot for the treatments that write files (the owner, 16 December 2026).
>
> **From P6a, to add to this lot:** in the **security review**, the terminal of Windows (`platform.commandTerminal`: local scripts allowed in our terminal alone), the rules' second reading of a line, and the rights of the saved conversations, inherited from the user's profile; in the **README**, the paragraph **On Windows** exists; in the **human test**, one pass on each system; and the Mac's own suite, which P6a did not run.

> **Ready to launch once Lot P4f is merged (aligned on 11 December 2026 at the end of Lot P4f, D-070):** the four lots the owner placed before the release are done, in order: **P4c** (the editor's Problems and Fix with, 0.20.0, merged), **P4d** (the composer as the reference's, 0.21.0, merged), **P4e** (conversation tabs, 0.22.0, merged) and **P4f** (the server's phases and durations, Fast and Deep, tabs that send together, 0.23.0, built and tested by the owner on 11 December 2026, whole: there is no P4g). **This file is launched only once `feat/p4f-parallel-tabs-and-phases` is merged into `develop`.** If `git log --oneline develop` shows no merge of it, stop and tell the owner.

> **Update of 12 December 2026, at night: the order before this release (the owner, the last of that day).** Sales open on 24 December 2026 and the extension, free, follows the server's licence. **P4m** (done), then **P4i** (the pictures, 0.24.0) and **P5a** (the commands' design and measure) at the same time on 13 December, **P5b** (commands in the terminal, 0.25.0, 14 and 15 December), **P5c** (review change by change, 0.26.0, 16 December), **P4l** (the server without a valid licence, 17 December), then **this release, between 18 and 20 December**. **Required before it: P4i and P4l. P5b and P5c are in it only if their human test passed and the owner merged them** (P5b by 16 December in the evening, P5c by 17 December in the evening); otherwise they stay on their branch, and this lot goes without them. Each lot aligns this file at its end: the baseline (1 291 tests after P4m), the version, the feature list, the human test. Wherever the text below says that P5a and P5b come after the release, this line replaces it. To add to this lot: the licence refusal, and the commands if they are in, in the security review, the README and the human test; in the README, the models as the server marks them on the day (D-071 says what the panel measured) and the advice on the Effort row (`Medium` for a hard question that reads many files with `cabinet-xxl`).

> **Update of 14 December 2026 (end of P4i, D-072):** P4i is built and its human test passed: version **0.24.0**, **1 318 tests**. Wherever the text below says 0.23.0 or 1 291 tests, read these, then those of the lots merged after it (P5a, P5b, P5c, P4l: each aligns this file). The branch starts from `develop` with **P4i and P4l** merged; if one is missing, stop and tell the owner. To add to this lot:
>
> - in the **README**, the pictures: one line that scrolls, a click to enlarge, a second one for the real size, the arrows, Escape (the bullet **Enlarge a picture** exists);
> - in the **security review**, the enlarged view: it draws on a canvas, posts nothing, and the page's policy is unchanged (no `data:` nor `blob:` address);
> - in the **human test**, one step: two pictures attached, one enlarged, walked, closed with Escape;
> - **two screenshots of the reference's enlarged picture**, asked of the owner at P4i and not received: name them once in the first message; they hold nothing back;
> - **the licence and the contract:** the server merged its lot 69 into its `develop` on 13 December, and no package carries it before 20 December. The contract guard (`test/guards.test.ts`) is red until the owner copies `docs/IDE-CONTRACT.md` from the server's `develop` (asked for right after the merge of P4i): check that it is green. P4l proves the refusal against the stub; a real one can be seen on the server project's test server of this Mac (`/Users/ydekpo/server-licence-test`, port 1978), prepared by that project: ask the owner for it at the start.

> **Update of 14 December 2026 (end of P5b, D-074):** the commands are built: version **0.25.0**, **1 545 tests**. They are in this release only if `feat/p5b-commands` is merged into `develop` (`git log --oneline develop`); if it is not, skip this block and check that the README does not name them. To add to this lot:
>
> - in the **security review**, a part of its own, from `docs/COMMANDS-DESIGN.md` and D-074, each point checked in the code and by its test (`test/commands.test.ts`, `test/session-commands.test.ts`, `test/webview-commands.test.ts`):
>   - nothing runs without a click, but a listed command in Auto; nothing in Plan, in a folder that is not trusted, or for a role that does not name `run`;
>   - one text is judged, shown, run and saved; hidden characters are refused, look-alike letters named;
>   - the list comes from the editor's storage alone, word for word, and asks again when the file that defines the command changed;
>   - no process is started by the extension; the program is stopped through its terminal only;
>   - an output is data: bounded, marked for the model, drawn as text, never logged;
>   - an unknown end is never a success; the limits said to the user: no sandbox, a listed test runs the agent's own code, a program may survive Stop;
> - in the **README**, the section **The commands** exists: keep its two warnings and what is left out;
> - in the **human test**, two steps: a test that fails, is corrected and passes, with its two clicks on Run; a long command stopped; the copy of an answer is one more click;
> - **on Windows**, if the PC is tested: one command accepted and stopped. The terminal there was never tried; every command must ask, also one of the list.

> **Update of 14 December 2026 (end of P5c, D-075):** the review change by change is built: version **0.26.0**, **1 599 tests**, human test passed. It is in this release if `feat/p5c-review-by-change` is merged into `develop`; if it is not, skip this block. To add to this lot:
>
> - in the **security review**: nothing is written before the edit itself is accepted; what is applied is the text the diff shows; a click carries two numbers and one on an answered edit does nothing; only a manual save accepts; the diff's documents are in memory (`extension.memoryDocuments`) and reach no file; the log has counts only;
> - in the **README**, the section **The review of an edit** exists;
> - in the **human test**, one step: an edit of three changes, one rejected in the panel, the others accepted, then Undo; on Windows, the same step and **Ctrl+S** in the diff;
> - **a question for the owner, at the start:** a model sometimes says that it changed a file when every one of its edits failed (2 runs of 20 on `coder-medium`, D-075). Recommended: a line written by the panel under such an answer ("No file was changed"), about one hour, in this release.

> **Update of 15 December 2026 (end of P4l, D-076): this is the next lot, and the last before the release.** The server's licence refusal is built: version **0.27.0**, **1 622 tests**, human test passed. These two numbers replace every older one below. **Launch this file only once `feat/p4l-licence` is merged into `develop`.** The contract copy is made and its guard is green. To add to this lot:
>
> - in the **security review**: the extension checks no licence and calls no licence service; a refused request is never sent again by itself; the log has the reason, never the date;
> - in the **README**, the section **When the server has no valid licence** exists;
> - in the **human test**, one step: a real refusal, seen on the server project's test server of this Mac (`/Users/ydekpo/server-licence-test`, port 1978). Only the server project prepares it: ask the owner for it in the first message, since it takes that project some time. Never change that folder from here.

> **Planned on 29 November 2026 by the planning chat; aligned on 6 December 2026 at the end of Lot P4a** (D-064), from the real state of the code and of the server. This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French (the question dialog too, lessons 44 and 47); every file stays English. Open with the task list (at most eight lines, an estimate each), **then name to the owner, in that first message, every question to another project still unanswered (lesson 57)**, then ask the open questions below at once (recommended option first), after the search of lessons 30, 33 and 65. It replaces the goal of the paused `SESSION-X4-release-and-test.md` (kept as a record; its compatibility table and security notes are reused).

Branch: `feat/p4b-release`, from `develop` once `feat/p4f-parallel-tabs-and-phases` is merged into it after its human test (check `git log --oneline develop` for the merges of `feat/p4c-problems`, `feat/p4d-composer`, `feat/p4e-conversation-tabs` and `feat/p4f-parallel-tabs-and-phases`; if one is missing, stop and tell the owner). Base of every `git diff --stat`: `develop`. Version: the owner's choice, proposed **1.0.0** (from 0.23.0 after P4f; the named exceptions are the version in `test/manifest.test.ts` and the package name in the README). **Baseline: 1 291 tests, all passing at the end of P4m (D-071)**, plus those of the lots after it. P4a saw twice a full run with one file-level failure that did not come back (once in `store.test` during the bench, once unnamed at the end, its run record); run the suite three times at the start and, if it comes back, find it before the release. Estimate: **6 hours** of agent work, then the owner's full human test (about **45 minutes** on the Mac, and on the Windows PC if the owner wants).

## Read first

`docs/VIBE-CODING-PRACTICES.md`, `docs/PRODUCT-VISION.md`, `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`, all of `docs/` (every decision, D-065 and those of P4c, P4d and P4e included, every lesson, `docs/AUDIT-FEATURES.md`, every run record of `docs/human-tests/`), `docs/IDE-CONTRACT.md`, `docs/handoffs/SERVER.md` (sections 14 to 17 above all), `docs/handoffs/DESKTOP.md` (sections 5 and 7 to 9), and read-only the server's `docs/handoffs/CODER-EXTENSION.md` and its user guide's editor chapter (`git -C ../AssistantCabinetServer show develop:<path>`; no fetch, no checkout).

## State at the start (written on 6 December 2026 at the end of P4a; aligned on 9 December 2026 at the end of P4e)

- **The extension**: 0.23.0 at the end of P4f, `develop` with every lot from P0a to P4f (once P4f is merged). P4f added, behind the server's flags: the living answer says where the request is with the server (Waiting in line with its place, Loading the model, Waiting for the model, Writing a change with its pieces), the durations of an answer (waited, read, thought, wrote) under it, the effort levels worded Fast and Deep, the workstation's random label, a refused request sent again by the server's rule (`user_busy` never on a timer), a silent connection sent again after 15 seconds, and **tabs that send together** to a server that shares its line (a tab in the line is marked); a server without the flags gets what 0.22.0 sent (one tab at a time). Its human test on the Mac (0.1.19, `coder-medium` and `coder-large`) passed.
- **Before it (P4e)**: 0.22.0, `develop` with every lot from P0a to P4e. The panel offers chat, the tools (eight with `list_problems`), images, the modes (Manual, **Accept edits**, Plan, Auto), the living answer, checkpoints, the desktop bridge (way A), roles, the answers' language, `@` references, the editor's context, the code range first in the menu and the Effort row; since P4c the editor's problems after each edit and **Fix with Cabinet Coder**; since P4d the queue (joined to a running answer), the message held before sending, Escape, Focus Input, the badge; since P4e **conversation tabs** (up to 8, one working at a time, a title of one's own, restored after a reload).- **The Mac's server**: package **0.1.19** since 9 December 2026 (D-068), with the server's D-140 (the editor's own queue) and D-141 (the phases). Earlier: 0.1.17 on 6 December 2026, 26 models at the engine, 20 on `/ide/v1/models`, default `cabinet-small` (in the range, 16 GB). The range: `coder-compact` and `coder-mini` (8 GB), `coder-medium` and `cabinet-small` (16 GB), `coder-large` (32 GB), `cabinet-xxl` (128 GB). Engine process 30637. Read the state again at the start (lessons 40, 43). The server is shared with the desktop application (COMMON-RULES section 7): every server step is the owner's, with `sudo`, announced with what it changes and how to undo it.
- **The server's other platforms**: its `develop` has Windows archives of the code range (its lot 60) and a Linux `.deb` with tests. The extension's Linux discovery (`/etc/assistant-cabinet-server`) is tested by pure functions only; the editor door was never tested on a Windows MSI.
- **Questions to other projects still unanswered (lesson 57), to name in the first message:**
  1. the desktop's **way B** channel and **way A** versioned read contract (`docs/handoffs/DESKTOP.md` sections 4, 5 and 7);
  2. the desktop's note on the `locale` field (section 8; nothing asked, to confirm it was read);
  3. the server's answer to `SERVER.md` section 14 (are D-133's level words an open list, and is an empty list the same as an absent `reasoning`?);
  4. the server's answer to section 16: `coder-medium` gives up the long task at its default `low`, the model's reasoning leaks into the answer's text, and the higher levels cost time;

  **Update of 8 December 2026 (D-066): both projects answered that day.** Items 3 and 4 are answered by section 9 of the server's `CODER-EXTENSION.md` (our answer: `docs/handoffs/SERVER.md` section 18); the versioned read contract of item 1 exists (the desktop's `docs/handoffs/CODER-EXTENSION.md`; our answer: `docs/handoffs/DESKTOP.md` section 10). Still open, to check and name: the desktop's version marker (the table `read_contract`, ordered, not built when this was written); the server's lot for its own proposals (the editor's own wait, the per-caller rule, the counts of the line, the measures); way B and way C. Lot P4f (tabs that work at the same time) comes after this release (the owner, D-066 (3)).

  **Update of 9 December 2026 (end of P4e, D-069):** the desktop's marker is merged (tag `index-read-contract`, D-067); the server's lot for its proposals is built and installed on the Mac (0.1.19: D-140 and D-141, D-068); P4f was moved **before** this release (D-067). P4e asked nothing of either project (`docs/handoffs/SERVER.md` section 23 is for information). Way B and the desktop's way C wait for the desktop's own lot A2: not a question of ours. **No question to another project is unanswered at the end of P4e**; P4f names what it asks, and aligns this list at its end.

  **Update of 11 December 2026 (end of P4f, D-070):** P4f asked nothing of either project: `docs/handoffs/SERVER.md` section 24 tells the server what the panel sends now and what the bench saw on 0.1.19 (for information). **No question to another project is unanswered at the end of P4f.** The server's `CODER-EXTENSION.md` has no section after 11 that this lot read (read it again at the start). Two small observations for the release's list, none a question: the strip of tabs shows a horizontal bar with four tabs or more (cosmetic), and the pause before the resend of a lost connection reads "Waiting for the model engine before trying again" (D-070's known limits).

  Check first, read only: `git -C /Users/ydekpo/Documents/CURSOR/AssistantCabinetDesktop log --oneline -5 develop`, and the server's `CODER-EXTENSION.md` for a section after 8.

## Tasks (to confirm with the owner)

1. **Security review of the whole extension** (a written report in `docs/SECURITY.md`):
   - the webview: CSP, nonce, `createElement` only, every message validated;
   - the file rules of every tool: containment, symlinks, sizes, no write outside `WorkspaceEdit` after Accept or the checked at-once modes of D-054;
   - the desktop index: read only, no journal;
   - the key: secret storage only;
   - the network: only the configured server; plain HTTP on a network address warned;
   - the saved conversations and checkpoints: the user's storage only, file permissions;
   - the editor's settings: read, never changed (the one named exception of D-063);
   - the supply chain: zero runtime dependency, pinned dev dependencies, `npm audit` of the dev tree.

   A finding is fixed here with its test, or written down with the owner's decision.
2. **The README as a user's guide**:
   - install from the `.vsix`;
   - connect: discovery on Mac, Windows and Linux, or the URL; HTTPS and the authority file; the key;
   - the panel, the agent and its modes and approvals, images, documents, roles, references, the editor's context, the editor's problems and Fix with, the composer (the queue, the held message), the conversation tabs;
   - the tested range of code models, the Effort row, and how an administrator installs another code model from Ollama's library (`sudo cabinet models pull <tag>`, its licence shown and accepted, the model kept for the editor: server D-120, extension D-035);
   - why the desktop's `cabinet-*` aliases outside the range never appear in the panel (D-064 (3));
   - the limits, privacy, troubleshooting.

   Add a compatibility table: extension version, `ide_api`, and the server versions and settings each feature needs (Mac 0.1.14 or newer, 0.1.15 for the reasoning round trip, 0.1.17 for `coding_range` and the levels; the Windows MSI and the Linux `.deb` as the server's documents give them). Today's README grew lot by lot; its status paragraph becomes a short introduction.
3. **The leftovers**:
   - the note of **Test Connection** about a model without tool calling on VS Code 1.143.1 (`src/messages.ts`, D-034 left it);
   - any text that still names the editor's own chat;
   - the README's sentence that the instruction asks for "the language of your own messages" (D-061 changed it).
4. **The package**: `assistant-cabinet-coder-<version>.vsix`, its file list checked (no test, no source map unless decided, no fixture), its size, its SHA-256 written in the run record.
5. **The full human test** (`docs/human-tests/P4b-release.md`, about 45 minutes):
   - On the Mac:
     - install in a clean profile, connect;
     - a plain chat;
     - the three agent tasks with Accept, Reject and Undo, a stop;
     - an image, a document, a role, an `@` reference, the editor's context, the Effort row;
     - an edit that breaks a caller, seen and fixed through the editor's problems; **Fix with Cabinet Coder** on an error;
     - a message queued while the agent works; a message too long, held;
     - two tabs, each with a task (working together on the Mac's server, since P4f), a tab closed and reopened from History;
     - a reload with the conversations and the tabs kept;
     - **Cmd+Esc (Focus Input)**: at P4d's human test (9 December 2026, its run record) the key never reached VS Code on the owner's Mac (VS Code's keyboard troubleshooting log showed only the Meta key), while the command worked from the palette. Check it again (and the Claude Code extension's own Cmd+Esc on the same Mac); if the Mac keeps taking it, the README says how to bind **Focus Input** to another key.
   - Then the same on the Windows PC with Git Bash commands, if the owner wants: check the editor door on the MSI first.
6. **Documents**: decisions, lessons, `docs/ARCHITECTURE.md`, `docs/handoffs/SERVER.md` (the release and its compatibility table for the server's guide), `docs/SESSION/PLAN-EXTENSION.md`.

## Open questions (ask at the start, recommended option first)

1. **The version**: 1.0.0 (recommended: every planned lot is in), or 0.24.0 until the Windows test passes.
2. **Windows in this lot's human test**: yes, after the Mac (recommended if the PC is at hand), or a later lot.
3. **Source maps in the package**: left out (recommended: smaller, no source paths), or kept for debugging.

## Files this lot may change or create

`docs/SECURITY.md` (new), `README.md`, `src/messages.ts` (task 3) and any `src/` module a security finding needs (named to the owner first), `package.json`, `.vscodeignore`, new tests, `AGENTS.md` and `docs/SESSION/COMMON-RULES.md` (their identifier tables only), `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/handoffs/SERVER.md`, `docs/SESSION/PLAN-EXTENSION.md`, `docs/human-tests/P4b-release.md`. **Untouchable:** `src/transport.ts`, `src/sse.ts`, `src/discovery.ts`, `src/keys.ts`, `src/chat.ts`, `src/desktop.ts`, `src/store.ts`, unless a security finding needs it and the owner agrees; always `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SPIKE-FINDINGS.md`, the earlier run records, `test/guards.test.ts`, `test/support/pki.ts`, and everything in `../AssistantCabinetServer` and `../AssistantCabinetDesktop`.

## Done means

- Every task built and tested.
- The full suite, `npm run lint` and `npm run format` clean once at the end.
- The untouchable paths unchanged (`git diff --stat develop -- <them>` empty).
- The security report written.
- The human test played and its run record written.
- Decisions and lessons written.

## The end

After the owner's validation: the merge of `feat/p4b-release` into `develop`, then of `develop` into `main`, and the tag `v<version>` (all as commands for the owner, never run, no attribution). Then propose to the owner what comes after the release. The owner already chose the order P5a, P5b, then P5c (D-065, `docs/SESSION/PLAN-EXTENSION.md` section 4). The section "After the release" and `docs/AUDIT-FEATURES.md` section 5 hold the other candidates.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
