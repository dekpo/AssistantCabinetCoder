# Lot P1, second tab: the human test of the finished panel, then the merge into `develop`

> **Status of this file: written on 29 November 2026 by the planning chat** (COMMON-RULES section 9), after a pause of six days during which the server project shipped Mac package 0.1.14 and started its Linux platform. This tab starts in a **new chat tab** and stands on its own. Talk to the owner in French; every file stays English. Walk the human test with no action of the owner faster than about 20 seconds (AGENTS.md), one part per message, and wait for the owner after each part.
>
> **Read first:**
> - `docs/VIBE-CODING-PRACTICES.md`, `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`;
> - `docs/DECISIONS.md` D-031 to D-035 and `docs/LESSONS.md` (all of it, up to lesson 31);
> - `docs/ARCHITECTURE.md`, `docs/HUMAN-TESTS-PROTOCOL.md`;
> - `docs/SESSION/SESSION-P1-panel-finish.md` (the lot file this tab finishes) and **`docs/human-tests/P1-panel-finish.md`** (the script to play);
> - `docs/handoffs/SERVER.md`, and read-only `git -C ../AssistantCabinetServer show develop:docs/handoffs/CODER-EXTENSION.md` (no fetch, no checkout).

## Where the lot stands (facts of 29 November 2026)

- **The build of Lot P1 is done** (D-034, version 0.5.0): the editor-chat provider removed, tables, the copy icon on code blocks, the List line's folder name, the language sentence of the system prompt, the server's stop flag and model maximum. Before this tab the owner committed it on **`feat/p1-panel-finish`** (created from `develop` at `97f9a4e`) and pushed it. Check with `git status` (clean) and `git log --oneline -3`; if the branch or the commit is missing, stop and tell the owner.
- **Baseline:** `npm test` gives **395 tests, 395 passing**; `npm run lint` and `npx prettier --check .` are clean (checked on 29 November 2026). Run them first.
- **The human test was never played.** Nothing of the editor side is shown yet (run record absent).
- **The Mac's server is now 0.1.14** (read-only `GET /health` and `GET /ide/v1/models` on 29 November 2026): `features.stop_at_every_stage: true`; every model entry has `max_context_window` (for example `gpt-oss:20b` window 32768, maximum 131072; `qwen2.5-coder:14b` 32768 and 32768); `max_output_tokens` is 8192 for the 32768-token models (it was 16384); `document_analysis` and `image_description` are still false; `default_model_alias` is `gpt-oss:20b`; 23 chat aliases, the same names as on 21 November plus a few (read the list again, do not trust this one). So **step 3 of Part 2 (a stop before the first word on the real server) is played**, not skipped, and the overflow sentence with the model's maximum can be seen on the real server too if a cheap way exists (otherwise the stub's `newer-server` mode of Part 1 stays the proof).

## Tasks

1. Baseline (above). Read the human-test script in full and **correct it before playing** where the facts above make it wrong (the expected `"version":"0.1.13"` and the expected model line of Part 2 become those of 0.1.14; step 3 of Part 2 is now played). A correction of the script is recorded in its run record; the script's earlier parts are not rewritten after they are played.
2. Play the script part by part (Part 0 is yours: you build the package with `npm run package`, write the scratch project, install 0.5.0 in the throw-away profile only, take the settings hash). Before Part 2, **warn the owner about the desktop application** (loading `gpt-oss:20b`) and let the owner choose the moment.
3. Append the **run record** to `docs/human-tests/P1-panel-finish.md`: what matched, what deviated, what was not shown, the measures read in the log.
4. A deviation is a finding about the product or the test first. A defect of the product that is small and inside P1's scope (its file list in `SESSION-P1-panel-finish.md`) is fixed here, with its test, and the part that showed it is played again; anything bigger is written down for the next lot and the owner decides. Write a lesson the moment a mistake is found.
5. The owner's verdict on 0.5.0 goes in `docs/DECISIONS.md` (next free number, **D-036**; D-035 records the server's D-120 and the owner's choices on it).
6. Update `docs/handoffs/SERVER.md`: what the extension saw on 0.1.14 (the stop flag, the maximum), and keep section 2's questions that the server has not answered yet.
7. Align `docs/SESSION/SESSION-P2a-images.md` (COMMON-RULES section 9: the baseline count, the start branch, anything the run changed) and name it to the owner as the next tab.

## Files this tab may change

`docs/human-tests/P1-panel-finish.md` (the corrections before the run and the run record), `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/handoffs/SERVER.md`, `docs/SESSION/PLAN-EXTENSION.md`, `docs/SESSION/SESSION-P2a-images.md`; and, only for a small defect of task 4, the P1 files named in `SESSION-P1-panel-finish.md` with a new test. **Untouchable:** everything else, above all the untouchable list of `SESSION-P1-panel-finish.md`.

## The end

Give the owner, after reading `git status` and `git log`:

- the commit of the run record on `feat/p1-panel-finish` (`docs: record the human test of the finished panel (0.5.0)` or what fits), and its push;
- once the owner validated the lot: `git switch develop`, `git merge --no-ff feat/p1-panel-finish -m "chore: merge the finished panel (0.5.0) into develop"`, `git push origin develop`;
- only if the owner says 0.5.0 is good enough as a version: `git switch main`, `git merge --no-ff develop -m "chore: merge the finished panel (0.5.0) into main"`, `git push origin main`.

No attribution anywhere. Then name the next tab: `docs/SESSION/SESSION-P2a-images.md`.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
