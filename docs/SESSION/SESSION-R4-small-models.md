# Lot R4: what holds the 8 GB models back, read, then the first fixes measured

Version **1.8.0** in `develop` (merge `f729cdb`, the commit the workshop pins). This lot makes **1.9.0** only if it ships code; the server's fields promised for 1.9.0 in `docs/handoffs/SERVER.md` section 37 (`also_first_for_gb`, `desktop_first`, `stopped_for_desktop`) then move to 1.10.0, and the server is told so in section 38. Next free decision **D-149**, lesson **202**, bench task **55**. Branch `feat/r4-small-models`, from `develop`.

Ordered by the owner on 31 December 2026 at 09:40: "a working day is ahead of us, we must move, and fast". She wants the results of `coder-compact` and `coder-mini` improved, and each measure to locate their weaknesses and steer the work. One chat runs the whole day. The agent asks her only for the Mac AI server's leave and for the git commands she runs.

## What R3's night showed (D-148 point 7, lesson 201; lines in `docs/measures/trials/*.after-rejected-facts*.jsonl`)

1. **Building a feature from nothing fails every time.** Tasks 50 (a notes API) and 51 (sign-up and sign-in) lose nearly every requirement, on both models, in all three runs.
2. **`coder-mini` gets stuck.** 18 of its 39 runs end on `circles` (8) or `stepLimit` (10). It averages 47 steps a run; `coder-compact` averages 15. It runs `npm test` again with no file changed since the last run. Battery task 27 went from 3 of 3 right to 0 of 3, without any rejected command.
3. **Shell where a panel tool exists, and `2>&1`.** 20 of `coder-mini`'s 23 repeated rejections carry `2>&1`. The other rejections are `ls`, `cat`, `mkdir`, `touch` and `node -e`, which the bench's played user refuses because they are not test commands.

## The day, in order

**Step 1: the traced reading (Mac AI server, about 1 hour, only with the owner's leave, asked first thing).** As soon as she says yes:

- run tasks 50, 51 (`--arm verify --profiles off`) and battery task 27 (`--problems both`), two runs each, `coder-compact` then `coder-mini`;
- use the same flags as R3 (`--mode edit --commands on --rename off`) plus `--trace <folder>` (L02, `docs/BENCH-TRACE-FORMAT.md`);
- read `GET /ide/v1/status` before the first run, and write "finished, the engine is empty" at the end;
- follow lesson 199: play each unit once against the stub, from the very copy that will run it, before using the Mac.

While it runs, step 2 is built on the PC, since its content does not depend on the reading.

**Step 2: the first fixes (code, on the PC, stub only).** Each fix sits behind a `SessionOptions` switch that is off by default (lesson 140); the panel and the bench pass `true`. Each has its own tests, needs neither VS Code nor the network, and edits no existing test (stop and tell the owner if one would need it). The fixes:

1. **`2>&1` named.** The one-command fact says "without |, >, 2>&1, ; or &&", and the fact applies whenever the command holds one of them (lesson 201).
2. **The panel's tool, named.** When the rejected command is `ls`/`dir`, `cat`/`head`/`tail`/`type`, `grep`/`rg`/`findstr`, `find`, or `mkdir`/`touch`, one more fact names the tool that does it: `list_files`, `read_file`, `search_text`, `find_files`, or `propose_edit`.
   - Before writing the `propose_edit` fact, check in the code that applying an edit which creates a new file also creates its missing folders (`WorkspaceEdit` `createFile`).
   - Still never a guess of why the person rejected.
3. **The same command, nothing changed.** When a command is asked again with the same spelling (one spelling of its spaces) and no file was edited, created, deleted or moved since its last run in this answer, the panel does not ask again and does not run it. Its result is the earlier result, with one line saying it was not run again because no file changed since.
   - This applies only to a command that ended (passed or failed). A command that is still running, in the background or stopped is never reused.
   - Write in the decision whether a person sees this on the command's card, and what they see.
   - The log gets one count only.

**Step 3: read the traces, then the evening measure.**

- Write what the traces show for tasks 50, 51 and 27 into a new decision (D-149). For each requirement lost, write the step where the model left the path: it never planned, never created a file, failed on a tool's argument, looped, or stopped early.
- From the reading, propose step 4 to the owner in French, in plain words, with its measure rule. The probable direction is one requirement at a time for these models, with the orchestrator, which the `careful` profile turns off today (D-143). It is measured alone.
- Then ask her leave for step 2's measure, if possible in the evening.

## Step 2's measure (its rule, written before its first run)

**Before:** R3's lines, `docs/measures/trials/<model>.after-rejected-facts*.jsonl`. **After:** the same sitting as R3 with this lot's compiled copy, `coder-compact` then `coder-mini`, about four and a half hours; traces stay off. **Step 2 is kept if, for each model:**

- the rejected commands per run fall;
- the same rejected command asked again falls;
- the runs ending on `circles` or `stepLimit` do not rise, and for `coder-mini` they fall;
- the requirements met are not under the before figure by more than 8 of 243;
- the battery's right answers are not under the before figure by more than 2 of 24;
- no requirement is wrongly verified, read by hand.

Every figure is split by whether the change could reach it (lesson 201). Otherwise the lines are read, the cause is recorded, and the owner decides.

## At the end of the day

- **The report, in French:** the traces' findings, step 2's verdict if measured, and step 4's proposal.
- **The registers:** D-149, the lessons, `AGENTS.md`'s identifiers row, `docs/ARCHITECTURE.md`, the README if a person sees something new.
- **The server:** section 38 of `docs/handoffs/SERVER.md` if the version promised in section 37 moves.
- **For the workshop:** the commit to pin, if a measure ran on new code.
- **Git:** the full git commands, in Git Bash, `/c/Users/...` paths.
- **Cleanup:** everything put outside the repository removed, and said so.
