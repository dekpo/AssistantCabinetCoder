# Lot R6: the fixes of D-149 turned on, and a mission that does not end with something open

Branch `feat/r6-after-the-answer`, created from `develop` after the owner merged Lot R5's branch `feat/r5-product-configuration` into it (check with `git log`; if the branch is not there, give her the commands in full before anything else). Version **1.8.0** (D-150). This lot makes **1.9.0**; the server's fields promised for 1.9.0 in `docs/handoffs/SERVER.md` section 37 then move to 1.10.0 (write section 38).

Read first: `AGENTS.md`, `docs/PRODUCT-VISION.md`, D-143, D-149 and D-150 in `docs/DECISIONS.md`, lessons 140, 199, 201 to 205, `docs/MODEL-PROFILES.md` (the section of R5). The owner is spoken to in French, in plain words; she is told every thirty minutes of a sitting what was measured and what it brings to the product.

**The owner said yes on 1 January 2027 (D-150 point 10): all of point 7 and all of point 8, in the order written.** Steps 1 and 2 are built without a question to her. Two things still go through her: a sitting on the Mac AI server (ask with its length and what it serves), and any existing test that would have to be edited. The pre-existing failure of the contract guard ("byte-identical to the server's copy", D-149 point 4) is not this lot's: say it, do not touch `docs/IDE-CONTRACT.md`.

## Step 1: what D-150 point 7 turns on (code, on the PC, stub only)

- `boundedDecomposition`, `wholeFileEdits`, `refuseThirdTimeout`, `repeatsAfterNextStep`: the panel passes `true` (`src/panel.ts`), for every model.
- `handOverBeforeMask` by the model's profile: a new field of `profiles.ModelProfile` (`handOver`; `careful` true, `full` false), read by the session where it reads `handOverBeforeMask` today; the bench keeps its word `hand-over`, which forces it on, and gets the profile's value with `--profiles on` and no word.
- No existing test is edited (stop and tell the owner if one would need it); tests of the new field in `test/profiles.test.ts`'s neighbours, not in it (the owner's word of 30 December 2026: ask before touching an existing test).
- What a person then sees: a whole file replaced by one edit on its review, "not run again" on a command stopped twice. `README.md`, and a human test (`docs/human-tests/R6-release.md`), each expected line walked by the agent first (lesson 200).

## Step 2: the next fixes (D-150 point 8), each behind its own switch, off by default (lesson 140)

In the order the traces give, each read in two or three of R5's traces before it is written (lesson 202; the traces are in `C:\Users\elise\trials-measure\r5\traces` until this lot ends):

1. **A mission that ends with a requirement open or a check failed is sent back once** (`session.loopWithMission`, the loop without the orchestrator): after `checkMission`, when a requirement that names a file is not implemented or one of its checks failed, one more stretch of the loop with the ledger's own lines, at most once a message (as `claims.MAX_CLAIM_RETRIES`). Never for a requirement that only asks for the answer's words. What the thread shows: the same line as the claims' "sent back" (`ViewRound.sentBack`), no new design; show it to the owner at the human test.
2. **A reasoning cut with no answer is tried again another way** (`cut_reasoning`, in `session.NOT_RESENT_REASONS` today): once, with the card's lowest reasoning level when it has levels, else the resend's temperature and a line that asks for the next tool call.
3. **A command stopped at the time limit says that it is not a pass**, names the last line written before the stop, and 4e counts a stop across an edit of the same file.
4. **"old_text and new_text are the same" says the way out** (with `wholeFileEdits`: an empty `old_text` and the whole new file).
5. **The marker's guard reads the forms a model invents** (`tools.isLeftOutText`).

## The measure (Mac AI server, with the owner's leave; say its length and what it serves before asking)

Rule written before the first run, in the product's own configuration (lesson 204): `--mode edit --commands on --rename off --arm verify --profiles on`, the 13 tasks, traced, one run at a time, status read before, "finished, the engine is empty" after, each unit played once against the stub from the very copy (lesson 199). Before: R5's "after" lines count as the before of step 1's switches only if step 1 changed nothing else; otherwise one round again. After: each fix of step 2 first on one traced run of the task it targets (lesson 203: `coder-mini` task 38 and 50 for the return, `coder-compact` task 52 for the cut and the same texts, task 51 for the stopped command), then two rounds of `coder-compact` and `coder-mini` with all that the traces kept (about two hours), and one round of `qwen4:35b-a3b` under `--arm full` (the panel's own loop for it, which R5 did not run). **Kept if the requirements met rise** (lesson 205: a symptom that falls is not the rule), the answers that say "done" with something missed do not rise, and no requirement is wrongly verified, read by hand.

## End of lot

Registers (decision D-151, lessons from 206, `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/MODEL-PROFILES.md`), the lines archived in `docs/measures/trials/`, everything put outside the repository removed and said (R5's traces and compiled copy included), the git commands in full for the owner (Git Bash), the next session file aligned.
