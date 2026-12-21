# Lot P4b-prep: the part of the release that needs no package of the day (on the Mac, beside P7l)

> **Written on 21 December 2026 by the Coder chat of the Windows PC**, at the coordinating agent's question, with the owner's yes to publishing 1.0 on Open VSX and on the Visual Studio Marketplace (the note at the top of `SESSION-P4b-release.md`). It runs **on the Mac, in its own chat tab, while Lot P7l (hooks and the start model, D-119) is built on the PC** in the same repository. It does tasks 1, 2 and 4 of `SESSION-P4b-release.md` as far as they can be done on `develop` at 0.48.0, and prepares the two publications. It publishes nothing, writes no version and does not play the release's human test: those stay with P4b, after P8m (D-090).

Branch: `feat/p4b-prep`, from `origin/develop` at **`7a2b2e4`** (the merge of 0.48.0) or later. If `git log --oneline -1 origin/develop` on the Mac does not show `7a2b2e4` or a later commit, stop and tell the owner that `develop` was not pushed from the PC yet. Estimate: half a day, plus the owner's time for the two accounts.

Talk to the owner in French, in plain words. Every file stays English. Commands for the owner are for **Terminal (zsh) on the Mac**, with `/Users/...` paths, each written in full in the message that asks for it (lesson 36).

## Read first

`docs/VIBE-CODING-PRACTICES.md`, `docs/PRODUCT-VISION.md`, `AGENTS.md`, `docs/SESSION/COMMON-RULES.md`, `docs/DECISIONS.md` (all of it), `docs/LESSONS.md` (all of it), `docs/ARCHITECTURE.md`, then the whole of `docs/SESSION/SESSION-P4b-release.md` (its notes at the top and its tasks 1, 2 and 4 are this lot's tasks), `docs/SESSION/SESSION-P8m-dress-rehearsal.md` and `docs/SESSION/SESSION-P7l-hooks.md` (to know what the PC is changing).

## Step 0: the stash of the Mac's folder (read only, first)

The Mac's working folder holds a stash of about 22 old documentation files. The PC could not read it (no SSH key accepted by the Mac on 21 December 2026). Before anything else:

1. `git stash list`, then for each entry `git stash show --stat --include-untracked <entry>`; for each file, compare its stashed text with `origin/develop`'s (`git diff origin/develop <entry> -- <path>`, and `git show <entry>^3:<path>` for an untracked file).
2. Give the owner one table: file, what the stash has that `develop` lacks (a sentence, or "nothing: older than develop"), and a recommendation (keep, nothing to keep).
3. **Never** apply, pop or drop the stash, and never copy its text into a file, without the owner's yes on that table. What she keeps goes into this branch's documents, in English, with its source named.

## Why it can run beside P7l without conflict

P7l changes on the PC: `src/` (`client`, `commands`, `extension`, `log`, `messages`, `models`, `modes`, `panel`, `protocol`, `session`, a new `hooks`), `media/panel.js` and `panel.css`, `test/`, one paragraph of `README.md` (**The first model**, in the section on the models and the effort) and likely one new paragraph on **Run After Each Edit**, `docs/DECISIONS.md` (from D-119), `docs/LESSONS.md` (from 155), `package.json`'s `version` (0.49.0), `AGENTS.md`'s identifier table.

So this lot keeps to its own files and numbers:

- **It may change or create:** `docs/SECURITY.md` (new), `README.md`, `package.json` (only `description`, `categories`, `keywords`, `galleryBanner`, `private`, `bugs`, `homepage`, the `package` script's flags and, after the owner's yes, the dev dependency `ovsx`; **never** `version`, `contributes`, `main`, `engines`, `activationEvents`), `package-lock.json` (for `ovsx` only), `.vscodeignore` (new), a new test `test/package-files.test.ts`, `docs/DECISIONS.md` and `docs/LESSONS.md` (appended at their end, with the reserved numbers below), `docs/SESSION/SESSION-P4b-release.md`, `docs/handoffs/DESKTOP.md` (only if the owner reserved the store names and wants the desktop told), a run record `docs/human-tests/P4b-prep.md`.
- **Reserved numbers:** decisions **D-130 to D-139**, lessons **170 to 179**. P7l takes D-119 onward and 155 onward; the gap is left on purpose and said in the first decision written here.
- **Never:** any file of `src/`, `media/` or an existing test; `AGENTS.md`, `docs/SESSION/COMMON-RULES.md`, `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`; the servers' and the desktop's projects. A security finding that needs code is **written** in `docs/SECURITY.md` with its fix proposed, never made here: P4b makes it once P7l is merged.
- **The README conflicts with P7l in two places** (the paragraph **The first model**, and the hooks text). Leave **The first model** where it is, word for word as on `origin/develop`; leave a place for the hooks in the section on commands. Before the end, the owner merges `develop` into `feat/p4b-prep` if P7l was merged meanwhile (give her the commands), and this chat resolves the README by hand, P7l's words kept. `feat/p4b-prep` is merged into `develop` **after** `feat/p7l-hooks`, never before.

## Tasks

1. **Security review** (`SESSION-P4b-release.md` task 1, every point of its list), on the code of `origin/develop` at 0.48.0, into `docs/SECURITY.md`. Name the commit reviewed. Add a section **Still to review** for what P7l adds (a hook runs a command of the user's list after each applied edit, in the visible terminal, and its changes of files are folded into the edit's Undo): P4b reviews it on the merged code.
2. **The README as a user's guide** (task 2 of `SESSION-P4b-release.md`), with what changed since that task was written: Open VSX and the Marketplace as the first way to install (search **Assistant Cabinet Coder** in the Extensions view; the `.vsix` stays as the way without a store); the store page **is** the README, so no SVG picture, every picture and link absolute or given a base (see task 3); a first paragraph that says plainly that the extension needs an Assistant Cabinet server (its licence) and sends nothing to any other host; the "16 GB for `coder-mini`" sentence in **Without administrator rights** (its twin in `messages.PANEL.noModelsPersonal` stays for P4b, since P7l changes `src/messages.ts`). P8m will read this README as a stranger: write it for that reader.
3. **The package, prepared** (task 4 of `SESSION-P4b-release.md`, at 0.48.0, as a trial): `.vscodeignore` (no test, no fixture, no source map unless the owner decides, no `docs/`, no bench); the `package` script without `--allow-missing-repository` once the repository address is public, or with `--baseContentUrl` and `--baseImagesUrl` if it stays private (ask the owner whether `github.com/dekpo/AssistantCabinetCoder` will be public; the store page's links depend on it); `private: true` in `package.json` checked against what `vsce publish` and `ovsx publish` accept, and changed only if they refuse it; a test `test/package-files.test.ts` that reads `.vscodeignore` and the README and fails on an SVG picture, a relative picture without a base, or a test file let into the package; `npx vsce ls` and `npm run package`, then the file list, the size and the SHA-256 written in the run record. The trial `.vsix` is deleted at the end.
4. **The two publications, prepared, not made.**
   - **Ask the owner, in the first message,** for her yes to the dev dependency `ovsx` (Eclipse Public Licence 2.0), pinned to an exact version, no install script (`.npmrc` keeps `ignore-scripts=true`).
   - **The accounts are hers alone**: (a) the Visual Studio Marketplace: a Microsoft account, an Azure DevOps organisation, a personal access token with the scope **Marketplace > Manage**, and the publisher **`assistantcabinet`** created at `https://marketplace.visualstudio.com/manage` (check first that it is free); (b) Open VSX: an Eclipse account, the publisher agreement signed, an access token at `https://open-vsx.org`, and the namespace **`assistantcabinet`** (made with `npx ovsx create-namespace assistantcabinet`, her token typed by her). Guide her by clicks, one step per message. **A token is never pasted in this chat, never written in a file of the repository, a log or a shell history file**: she types it herself (`npx vsce login assistantcabinet`, and for Open VSX an environment variable set in her own Terminal session).
   - Check both, without publishing: `npx vsce verify-pat assistantcabinet` and `npx ovsx verify-pat assistantcabinet`, each given to her in full.
   - Write in `SESSION-P4b-release.md` the two publishing commands for P4b's end, in full (`npx vsce publish --packagePath assistant-cabinet-coder-<version>.vsix`, `npx ovsx publish assistant-cabinet-coder-<version>.vsix`), and that they run only after the human test passed and the owner said yes to that exact file.
5. **Tell the desktop**, if the owner wants it once both names are reserved: one short section in `docs/handoffs/DESKTOP.md` with the publisher's name in both stores and that 1.0 comes after P8m, so the LibreOffice card can name VS Code in the desktop's version after 0.3.0.

## Done means

- The stash's table given to the owner, and what she kept written down.
- `docs/SECURITY.md` on 0.48.0 with **Still to review** for the hooks; the README rewritten; `.vscodeignore` and its test; a trial package listed, measured and deleted; both tokens verified by the owner, the names `assistantcabinet` held in both stores.
- `SESSION-P4b-release.md` aligned: what this lot did, what is left to P4b (the hooks' review and README text, the 16 GB sentence in `messages.ts`, the version 1.0.0, the package of the day, the human test, the two publications, the desktop told the public addresses).
- The full suite, `npm run lint` and `npm run format` pass on the Mac.
- At the end: the branch name, one-line Conventional Commit subjects, and the owner's full commands (Terminal, zsh), written after reading `git status` and `git log`; the list of everything put outside the repository, removed (AGENTS.md, D-079).

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
