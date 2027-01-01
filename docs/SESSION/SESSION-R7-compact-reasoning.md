# Session R7: `coder-compact` without its cut reasonings, and the list's own paths

**To be launched by the owner in a new chat tab.** She decided on D-151 point 9 on 1 January 2027, in the evening: 1.9.0 is kept, this lot completes it, no more fix of the loop is built for the 8 GB models, and the server's fields (1.10.0) come next. Branch `feat/r7-compact-reasoning`, created from `develop` after `feat/r6-after-the-answer` is merged. Version 1.9.0 until a change of the panel is kept.

Read first, in this order: `AGENTS.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/PRODUCT-VISION.md`, `docs/DECISIONS.md` (D-149 to D-151), `docs/LESSONS.md` (all; 199, 202, 204, 205, 207 for this lot), `docs/MODEL-PROFILES.md`, `docs/measures/trials/notes-r6.txt`, `docs/handoffs/SERVER.md` sections 37 and 38.

## Why this lot

R4, R5 and R6 showed the same thing on the 8 GB models: the panel changes how a run ends, not what the model gets right (lesson 207). No more fix of the loop is built for them. Two places are counted in R6's traces and were never measured alone:

1. **`coder-compact`'s reasoning is cut** (64 000 to 70 000 characters, about 210 seconds, 12 times in 26 runs, `cut_reasoning`); sent again at the level `off`, every one of the 12 answered in about a second. Half of its 95 minutes went there.
2. **The model's own list names patterns and folders as files** (`src/**/*.ts`, `src`): 6 false returns of 11, and as many `file_exists` checks that can never pass.

## Step 1: one measure, no code (Mac AI server, with the owner's leave; say its length and what it serves before asking)

`coder-compact` at the reasoning level `off` for the whole loop (`--effort off`), against R5's "after" lines (128 of 162, 2 723 s): the 13 tasks 50 51 52 53 54 38 39 40 41 42 43 44 45, `--mode edit --commands on --rename off --arm verify --profiles on --step4 tolerant,bounded,left-out,whole-file,timed-out,step-reset`, two rounds, traced, one run at a time, the status read before and after, each kind of unit played once against the stub from the very copy (lesson 199). About 45 minutes. Read the server's version first: if it is 0.3.4, say so beside every figure and run one round of the "before" again.

**The rule, written before the first run:** the level `off` is proposed as `coder-compact`'s level in the agent's loop only if the requirements met do not fall (128 of 162 or more over the two rounds), the answers "done with something missed" do not rise, and the time falls. Otherwise nothing changes and the figure goes to the server's side (`docs/handoffs/SERVER.md`).

## Step 2: the list's paths (code, on the PC, stub only), only if the owner asks for it

`ledger.readDecomposition`: a path of `files` that is a pattern, a folder or a name without an extension is dropped from the requirement (the requirement stays), so that no `file_exists` check is planned on it. Behind a switch, off by default (lesson 140); read in three of R6's lines first how many requirements it touches (`missionRequirements` of the `.r6-after.jsonl` lines). An existing test is never edited without the owner's word (lesson 206: search the tests for what this changes before writing).

## End of lot

**The training series waits for this lot's verdict** (`docs/handoffs/DESKTOP.md` section 23, point 4: the reasoning level of `coder-compact` in the loop is the one the teacher's traces, the training and the exam of the Desktop's lot 04 use). Write the verdict under that section, with the figures, whatever it is. The traces of this lot are kept until the owner says otherwise, outside the repository, and their place is said. While this lot runs, Training-Lab's lots TL0 to TL2 are worked on the PC in another tab (`Training-Lab/docs/SESSION/SESSION-coder-tasks.md`): they load no model; ask the owner before the sitting that nothing else holds the Mac Studio.

Registers (decision D-152, lessons from 208, `AGENTS.md`, `docs/MODEL-PROFILES.md`), the lines archived in `docs/measures/trials/`, everything put outside the repository removed and said, the git commands in full for the owner (Git Bash), the next session file aligned. The server's fields of our 1.10.0 (`docs/handoffs/SERVER.md` sections 37 and 38) are another lot, whose prompt file is written when the owner orders it.
