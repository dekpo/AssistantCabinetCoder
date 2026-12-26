# Lot P9a: what the release left, and version 1.1.0 published

> **Written on 23 December 2026, after 1.0.0 was published in both stores and merged into `main` (`1482015`, D-127).** Read `docs/SESSION/COMMON-RULES.md`, `AGENTS.md` and what it lists first. The list of this lot comes from D-124 point 5, D-125 point 2, D-126 point 4 and D-127 point 3: nothing new is added to it without the owner.

Branch: `feat/p9a-after-release`, from `develop` (which holds 1.0.0). Version: **1.1.0** (`package.json`, `package-lock.json`, `test/manifest.test.ts`, the README's install line; the bench's `extensionVersion` in `test/bench/context-bench.ts`; `VSIX` and `VSIX_SHA256` of `.github/workflows/publish.yml` at the very end, after the owner's yes). Minor and not patch: point 2 changes what the agent sees. Estimate: 5 hours, then the human test (about 30 minutes on the PC), then the publication (about 30 minutes).

Where P4b left it: version 1.0.0; the suite counts 2 445 tests (2 434 pass, 11 skipped, 0 fail on the Windows PC); next free decision **D-128**, lesson **169**, bench task **50**.

## Goal and why

1.0.0 is in the hands of users. Its human test found a few faults that were left for after the release on purpose; this lot corrects them and publishes 1.1.0 through the pipeline, with no token where Trusted Publishing allows it.

## Tasks

1. **The model after a change of server (D-125 point 2, the owner's answer).** When the user never chose a model herself, a change of server starts again on the new server's default (`default_model`, else D-119's `startModel`); a model the user chose is kept while the new server offers it, as today. Seen on Windows: the panel kept `coder-mini` from the PC's server on the Mac's server, whose default is `coder-medium`. So the saved choice (`assistantCabinetCoder.panelModel`) must say whether the user chose it or the panel did; an old saved value without that word is read as the panel's choice. Tests for the four cases (chosen and offered, chosen and not offered, not chosen, old value).
2. **A window of several folders (D-124 point 5).** Today a short path is read in the first folder only, and the model is not told of the others. The agent is told every folder of the window (name and place, in the system prompt's workspace part); a short path is looked for in each folder, in the window's order, and a path found in two folders is refused with a sentence that asks for the folder's name. Writing follows the same rule. When a folder is added, VS Code keeps the conversations and the model per set of folders: say it in one line of the panel when the set changes, or carry them over (choose by what VS Code allows; write the choice in the decision). The README's **Known limits** line "Open your project's folder itself" is changed to match.
3. **"UTF-8 with BOM" in the status bar on a proposal's view (D-124 point 5).** The in-memory document of `assistant-cabinet-coder-proposal` shows the wrong encoding for a plain UTF-8 file. Find why (capture the real window, lesson 168) and correct it, or write why it cannot be.
4. **The README's Install (D-127 point 3):** one sentence: in editors that use Open VSX (Cursor, VSCodium, Windsurf), search for `assistantcabinet` or the identifier `assistantcabinet.assistant-cabinet-coder`, since that registry ranks by downloads.
5. **Open VSX by Trusted Publishing (D-126 point 4).** The owner's part, by her clicks, one step per message: the public issue that claims the ownership of the namespace `assistantcabinet` at `github.com/EclipseFdn/open-vsx.org` (the agent writes its text in a file of the scratchpad, she posts it from her account; the agent never posts it), then, once an Eclipse person granted it, the trusted publisher in **Settings > Trusted Publishers** (repository, workflow `publish.yml`, environment `publish`). Ask her at the start whether the issue is already answered. If the ownership is not granted when 1.1.0 is ready, 1.1.0 reaches Open VSX by hand as 1.0.0 did (one token typed in her own terminal, revoked at once, her yes first), never by a token stored in GitHub.
6. **The pipeline names the version once.** `publish.yml` holds the file name and its SHA-256 by hand. Keep the SHA-256 by hand (it is the owner's yes), but take the file name from the tag (`assistant-cabinet-coder-${TAG#v}.vsix`). The changed file is shown to her whole before her yes, as at P4b.
7. **The candidates of D-064 still open.** Read D-064 and P8e's decision (D-099) and list which of these are still true: a resend of `server_busy` after its `Retry-After`; a retry note of its own for a lost connection; the "no model" sentence at once when the list is empty; the mode chip cut in a narrow panel. Correct what is below an hour, with its test; write the rest in the decision for the owner to place.
8. **The release 1.1.0.** The full suite, `npm run lint` and `npm run format`; the package built **once** (lesson 167), its file list, size and SHA-256 written in the human test's file; the human test on the PC (below); the owner's yes to the exact SHA-256; `publish.yml`'s SHA-256 changed and her commit; her tag `v1.1.0` and her GitHub release with that file attached; the agent checks the run, then the file downloaded back from each store (same SHA-256), as at P4b section 4.

## Not in this lot

- **The web pages (P7d) and the searches of known sites (P7k) seen with the desktop application 0.3.0** (D-123 point 6): a lot of its own, P9b, after this one; it needs the desktop open and the Mac's server, and its measures.
- **The licence refusal** (W2, step 16 of the Mac): it waits for the server project's test server.
- **Another editor than the VS Code family** (Zed, JetBrains): the extension runs in VS Code and its family only (Cursor, VSCodium, Windsurf). Another editor is a product decision of the owner, not a fault.

## The human test (`docs/human-tests/P9a-after-release.md`, to write)

On the PC, VS Code portable in the scratchpad (lesson 158), the package of the day installed from its file. Every step written from the captured window (lesson 168, D-125 point 4); no server restarted or changed (they serve the desktop application too). Steps: the model after a change of server, the user's choice and not (the PC's server, then the Mac's on `192.168.75.1:1975`); a window of two folders (a file of the second folder read by its short path; the same name in both refused with its sentence); a proposal's view without "UTF-8 with BOM"; the README's Install line on the package's page in the editor.

## Done means

Each point with its test (or its written reason); the full suite, lint and format clean; the run record, decision D-128 and the next ones, the lessons; the human test passed; 1.1.0 published in both stores with the SHA-256 the owner said yes to; `docs/handoffs/DESKTOP.md` told if anything it names changed; P9b's prompt written. The agent cleans everything it put outside the repository (D-079) and says so. Git stays the owner's: at the end, the branch, the commit subjects and the full commands, then her merges (`feat/p9a-after-release` into `develop`, then `develop` into `main`).
