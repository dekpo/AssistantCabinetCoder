# Lot R2: the panel's rules for the owner's new range, and version 1.7.0 published

> **Written on 30 December 2026, after the trial of the candidate models and the 8 GB sitting (D-144, D-145) and Lot L02 (D-146).** Launch in a new chat tab, on the Windows PC, once `feat/bench-traces` is merged into `develop` (L02's chat gives those commands). Branch `feat/r2-release`, from `develop`. Read `AGENTS.md` and what it lists first, then D-143 to D-146 in `docs/DECISIONS.md` (D-144 point 8 and D-145 above all), `docs/MODEL-PROFILES.md`, `docs/handoffs/SERVER.md` section 35.3, `src/profiles.ts`, `test/profiles.test.ts`, `test/session-profiles.test.ts`, `.github/workflows/publish.yml`, and the last release lot `docs/SESSION/SESSION-P9a-after-release.md` with D-135 (how 1.1.0 was published).

Version **1.6.0** in `develop`; the stores hold **1.1.0** (26 December 2026). This lot makes **1.7.0**. Next free decision **D-147**, lesson **200**, bench task **55**.

## Why

The owner wants the extension's update shipped soon ("time presses", 30 December 2026). `develop` holds five versions never published (1.2.0 to 1.6.0: the answer's claims, the mission and its card, the engine's checks, one requirement at a time, the rules per model). One thing is missing before they ship: the panel's rules must follow the range the owner decided on 30 December 2026 (D-145 point 1).

## The owner's range (D-145, not to be reopened)

- **64 GB and more:** `qwen4:35b-a3b` enters the code range, profile `full`, **once its licence is read**.
- **32 GB:** `coder-large` stays, `full`. `gemma4:26b` kept on the server, out of the range.
- **16 GB:** `coder-medium` stays, `careful`. `qwen3.5:9b` kept on the server, out of the range (the base of the training series' trial 2).
- **8 GB:** `coder-compact`, `coder-mini`, and `bonsai-2:4b` (the future `coder-nano`) measured on 30 December 2026; no alias decided; all `careful`.

## Tasks

1. **The licence of `qwen4:35b-a3b`, read on the exact tag** (the owner's condition). Read the licence layer of the tag the Mac AI server serves (the Ollama library's page of `qwen4:35b-a3b`, its "license" file) and the model's own card at its publisher. The server's `docs/MODEL-REGISTER.md` already says Apache 2.0, from a guide, not from the tag: read it, never change it (the server projects are never changed from here). Free means Apache 2.0, MIT or OpenMDW-1.1 (the server's D-062). Write what was read, with its address and the day, in D-147. **If it is not free, stop and tell the owner**: `qwen4:35b-a3b` does not enter the range, and the rest of the lot waits for her word.
2. **The profiles** (`src/profiles.ts`, `MEASURED_PROFILES`), each entry with its reason in the comment, from D-144 and D-145 only:
   - `qwen4:35b-a3b`: `full` (95 % of the requirements, no requirement wrongly verified, steady by run). The server has not named its alias yet (SERVER.md 35.3 asks it); the raw name is what the Mac AI server lists today. When the server names the alias, a later lot adds that name.
   - `coder-compact`, `coder-mini`: `careful`, now measured (71 % and 57 %, every mission lost); an explicit entry so that a later measure changes each alone.
   - `qwen3.5:9b`, `gemma4:26b`: `careful` (out of the range, but a user may pick them from the server's list: `gemma4:26b` wrongly verified a requirement; `qwen3.5:9b` lost its large missions).
   - The others unchanged. New tests in `test/profiles.test.ts` for each new entry. **An existing test is never edited to make it pass**: if one fixes the exact list, stop and tell the owner.
3. **`docs/MODEL-PROFILES.md`**: `qwen4:35b-a3b` gets a section of its own (its figures of the trial, task 26, its profile and why), and the 8 GB models' profiles are said as measured.
4. **What a user sees of the range.** Check with the stub (mode `profiles-server` or a new list) that the model menu shows `qwen4:35b-a3b` as the server lists it, and that a mission with it gets the orchestrator and the word verified, and one with `coder-compact` gets neither. The menu's classes come from the server's `coding_range` (the server's to change, SERVER.md 35.3): nothing of it is decided here.
5. **Version 1.7.0**: `package.json`, `package-lock.json`, `test/manifest.test.ts`, the README's install line, the bench's `extensionVersion` in `test/bench/context-bench.ts`; the README's description of what the panel does, read again against 1.2.0 to 1.7.0 (missions, checks, rules per model) and brought up to date in plain words; `publish.yml`'s SHA-256 at the very end, after the owner's yes.
6. **The full suite, `npm run lint`, `npm run format`**; the package built **once** (lesson 167), its file list, size and SHA-256 written in the human test's file.
7. **The human test** (`docs/human-tests/R2-release.md`, one step per message, every text to paste written in full in that message, no step faster than 20 seconds, screenshots sent as they are): on the Windows PC, a separate VS Code profile as in `docs/human-tests/M4c-models.md`, the package installed there, the real Mac AI server (check `GET /ide/v1/status` first: nothing else holds it): (a) a small mission with `qwen4:35b-a3b`: the card, one requirement at a time, verified where its checks prove it; (b) the same with `coder-compact`: the card, never "verified"; (c) a plain question with `coder-large`. The agent plays the stub's part first (lesson 195: its own profile, never the owner's).
8. **The release**, as 1.1.0 (D-135, the memory of how): the owner's yes to the exact SHA-256; `publish.yml` changed and shown whole; her commit; `develop` merged into `main` **through `git worktree add`** (lesson 174: another session may be working uncommitted in the same folder; never a `git checkout` of another branch there); her tag `v1.7.0` and her GitHub release with that very file attached; the agent checks the run and both stores (Visual Studio Marketplace, Open VSX) show 1.7.0.

## Not in this lot

No change of the panel's behaviour beyond the profiles' table; no measure (the figures are D-144's and D-145's); nothing on the server's side (its aliases, windows and `coding_range` are SERVER.md 35.3's request); no training task.

## Done means

D-147 with the licence read and the profiles; the tests; `docs/MODEL-PROFILES.md`; the human test passed; 1.7.0 in both stores, `main` and `develop` holding it; the cleanup (D-079: the test profile, the package's copies, the scratch folder).
