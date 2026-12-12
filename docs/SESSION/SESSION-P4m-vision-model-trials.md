# Lot P4m: the panel's trials of the four models that see

> **Status: written on 11 December 2026, after Lot P4f**, at the request of the server project (its decision D-150, the file `docs/handoffs/CODER-PROMPT-vision-candidates-trials.md` of its `develop`) and with the owner's yes to a lot before 1.0.0. The "m" stands for models, as in P2m. This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French, the question dialog included, in plain words; every file stays English. Open with the task list (at most eight lines, an estimate each), name every question to another project still unanswered (lesson 57; none was at the end of P4f), then ask the open questions below, recommended option first. **No model is called before the owner's go for the sitting.**

Branch: `feat/p4m-vision-model-trials`, created by the owner from `develop` at `e3fb519` (P4f merged) with this prompt's commit on it. Check `git log --oneline -3` and `git status`; if the branch or the commit is missing, stop and tell the owner. Base of every `git diff --stat`: `develop`. **Version unchanged, 0.23.0:** this lot measures the panel as it ships and changes nothing the extension runs. Baseline: **1 284 tests**. Estimate: 3 to 4 hours of agent work, 1 hour 30 to 2 hours of machine time in three sittings, then the owner's test (about 20 minutes).

## Read first

- Here: `AGENTS.md`, `docs/PRODUCT-VISION.md`, `docs/SESSION/COMMON-RULES.md`, `docs/LESSONS.md` (all; 17, 30, 36, 40, 43, 46, 57, 62, 74 and 76 above all), `docs/DECISIONS.md` (D-044, D-045, D-054 (14), D-064, D-067, D-070), `docs/handoffs/SERVER.md` sections 10, 19 and 24, `docs/human-tests/P2m-model-trials.md`, `test/bench/context-bench.ts` (its head comment is the manual), `test/bench/answer-check.ts`, `test/bench/edit-task.ts`, `test/bench/problems-task.ts`.
- In the server project, **read only, never changed, no fetch, no checkout** (`git -C /Users/ydekpo/Documents/CURSOR/AssistantCabinetServer show develop:<path>`; `develop` was at `d4cad6f`): `docs/handoffs/CODER-PROMPT-vision-candidates-trials.md` (the request; read it again, it may have moved), `docs/MODEL-REGISTER.md` sections 2, 3 and 8, `docs/VISION-MODELS.md` sections 1, 2 and 10, `docs/CODE-MODELS.md` section 8, `docs/DECISIONS.md` D-150.

## Goal

`cabinet-xxl`, the best model of our trials, does not see images. The server found four models that see and pass all its benches, which can no longer rank them. Our panel on real projects ranks them, and answers three questions:

1. **The large place** (a Mac with 128 GB): does `qwen3.5:122b` or `qwen3.5:35b` do as well as `cabinet-xxl`? Is `qwen3.5:122b` clearly better than `qwen3.5:35b`? Otherwise its 80 GB buy nothing.
2. **The place for 32 to 64 GB**: does one of `qwen3.5:35b`, `gemma4:26b` and `gemma4:31b` do better than `coder-large`, which already sees images?
3. **Which of the four to remove** from the server.

Running the two references again also tells whether the agent itself lost anything between 0.8.0 and 0.23.0.

## The models (the Mac's server 0.1.19, read on 11 December 2026; read `GET /ide/v1/models` again first)

| Alias | Loaded GB | Window | Sees | What is known |
| --- | ---: | ---: | --- | --- |
| `coder-large` (reference) | 27 | 32 768 | yes | 20 right, 2 partial, 0 wrong of 22 (panel 0.8.0); task 24: 10 of 10, then 4 of 4 |
| `cabinet-xxl` (reference) | 65 | **131 072** | no | 21 right, 1 partial, 0 wrong of 22 (panel 0.8.0) |
| `gemma4:26b` | 24.8 | 32 768 | yes | the fastest; the server saw its edit task fail twice in one pass |
| `gemma4:31b` | 27.9 | 32 768 | yes | the rival of `gemma4:26b`, about half as fast |
| `qwen3.5:35b` | 25.9 | 32 768 | yes | equal to `qwen3.5:122b` on the server's benches, in a third of the memory loaded |
| `qwen3.5:122b` | 79.8 | 32 768 | yes | about a minute to load |

- The four candidates are Mac-only files, Apache 2.0, listed for the editor only. They have no place in the tested range yet (`coding_range` null).
- Check that `gemma4:31b` still shows 32 768. If it does not, stop: the server's chat gives the owner the command.
- **Watch the `qwen3.5` family**: `qwen3.5:9b` gave 10 empty answers of 22 on 30 November 2026 (server 0.1.14, panel 0.8.0).
- `cabinet-xxl`'s window is four times larger than the others'. Say so beside every comparison, and give its largest prompt: if it stays under 32 768, the window did not help it.

## Tasks

1. **The facts of the day**, read only: `GET /health`, `GET /ide/v1/models` (aliases, windows, `vision`, `reasoning`), the model count and the engine's process number. They are read before, between and after the sittings; a sitting during which they changed is void (lessons 40, 43 and 46).
2. **Two throw-away copies, in the scratchpad, at the commits of P2m**, so that the expected answers of `answer-check.ts` hold and the numbers stay comparable with section 10: the server's `src`, `docs` and `tests` at `f6cf1ed` (`git archive`), and the desktop application's project at `b77d0aa` (`git archive` too, since its working tree has moved; its private notes, its secrets and its files over 2 MB left out; its `node_modules` copied with `rsync`). Check the expected lines of section 10 on the copies before any run, and write in the run record what the `node_modules` of today change, if anything. Both commits were still in the two repositories on 11 December 2026.
3. **One task with a picture, new: task 26** (`test/bench/image-task.ts`, with its own tests that need no network). The bench has none. A small project written for each run, with a picture of a screen (a PNG under 200 kB, invented, no real name) that shows a wrong value, and the code that produces it. The question needs **both**: what the picture shows, and the file and line at fault. The question never says what the picture shows, and no file says it either, so a model that does not look cannot be right. Check: `view_image` called, the value read, the file and the line. `cabinet-xxl` does not run it: the server says it does not see.
4. **The runs**, one model at a time, with `--warmup` (the load counted apart), `--answers-file` in the scratchpad, no `--effort` (each model at the level the server gives it) and the English questions as they are:
   - **reading**: tasks 1 to 11, two runs (the 22 points the server asks for);
   - **editing**, three runs each: task 15 and task 24, both with `--mode edit`, 24 with `--problems both`, as the panel ships. The two references already reach 21 and 20 of 22 on reading, so reading alone hardly separates good models, and the server doubts `gemma4:26b`'s edit;
   - **the picture**: task 26, two runs.

   The agent reads a sample of the answers itself to check the check.
5. **The human test**, if the owner keeps it: `docs/human-tests/P4m-vision-model-trials.md`, about 20 minutes, the best two models in VS Code, package 0.23.0, a separate test profile, a throw-away project. Two tasks each: a change that breaks callers, accepted and seen fixed; a question with a picture pasted in the composer. Played one part at a time; no action faster than about 20 seconds; the agent reads the log itself.
6. **The report**: `docs/handoffs/SERVER.md`, new section **25**, titled "The panel's trials of the candidates that see (server D-150)", with all that the server asks (list below) and the recommendation. Then the owner's verdict as decision **D-071**, lessons if any, `docs/SESSION/PLAN-EXTENSION.md`, and `docs/SESSION/SESSION-P4b-release.md` (its baseline, its next free numbers), and the prompt of the next lot, P5a (see "The end").

## What the server wants, per model

1. Right, partial and wrong of 22; median steps and seconds. Editing and the picture in columns of their own, never added to the 22.
2. Tool calls valid and invalid, names not in the list, calls written as text.
3. `provider_error` and `empty_answer`, with the step. Give also the tries the panel made again by itself (`retries`): since P2r a failure can be repaired without showing, and 0.8.0 did not do that.
4. The picture: right or not, the time.
5. The reasoning level used: the server's default for the alias, read in `GET /ide/v1/models`.
6. The language of the answers against the question's.
7. The largest `prompt_tokens`.
8. The time window (date, start, end, Paris time) and the alias.

At the end: one model for the large place, one for 32 to 64 GB, and those to remove. A tie is said as a tie: with 22 tasks, one or two points are not a difference.

## The sittings, without harm to the desktop application

The server is shared with the desktop application. Before each sitting, say which models will be loaded and for how long, and **wait for the owner's go: the desktop application must not be in use.** One model at a time, never two benches together.

| Sitting | Models, in order | About |
| --- | --- | --- |
| 1 | `coder-large`, `gemma4:26b`, `gemma4:31b`, `qwen3.5:35b` | 50 to 60 min |
| 2 | `cabinet-xxl` | 15 min |
| 3 | `qwen3.5:122b` | 20 to 25 min |

**`qwen3.5:122b` and `cabinet-xxl` do not fit together in 128 GB.** The engine keeps an unused model for 30 minutes (`OLLAMA_KEEP_ALIVE`). So sitting 3 starts **at least 35 minutes after the last request of sitting 2** (the time to read the answers and write the tables), and the agent checks first, read only, that the memory is free. If the wait does not suit the owner, the server's chat gives the command that unloads a model; nothing is unloaded from here. The same wait separates sittings 1 and 2 if the memory is not free.

The times are estimates (on 30 November 2026 two runs of tasks 1 to 11 took 5 to 9 minutes per model of this size); correct them after the first model and tell the owner.

## Open questions (ask at the start, recommended option first)

1. **A model that fails the first run.** Recommended: it stops there when it has 6 wrong answers or more of 11, or 3 engine failures or more that the panel could not repair; the report says so, with one run instead of two. Alternative: two full runs for all, as the server's request asks.
2. **The human test.** Recommended: yes, with the best two, about 20 minutes. Alternative: the bench alone.
3. **The sittings.** Recommended: the three in one half day, each on the owner's go. Alternative: sitting 3 another day.

## Files this lot may change or create

`test/bench/` (the new task and the bench's options), new tests under `test/` for it, one picture under `test/fixtures/`, `docs/handoffs/SERVER.md`, `docs/human-tests/P4m-vision-model-trials.md` (new), `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/SESSION/PLAN-EXTENSION.md`, `docs/SESSION/SESSION-P4b-release.md`, `docs/SESSION/SESSION-P5a-commands-design.md` (new), the identifier tables of `AGENTS.md` and `docs/SESSION/COMMON-RULES.md` (task 26 only).

**Untouchable:** all of `src/` and `media/`, `package.json`, `package-lock.json`, every existing test, `test/guards.test.ts`, `test/support/pki.ts`, the bench's existing tasks and their checks (the numbers must stay comparable), `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SPIKE-FINDINGS.md`, the earlier run records, and everything in the server and desktop projects. A fault found in the panel is written down for a later lot, not fixed here.

**Nothing changes on the server**: no setting, no restart, no model pulled, removed or unloaded. A need is written in `docs/handoffs/SERVER.md` and the owner carries it. Test projects only, never a real practice's files.

## Done means

- The six models measured, or stopped by the owner's rule, with their time windows; server state the same before and after.
- Section 25 written with the eight points and the recommendation; the owner's verdict recorded as D-071.
- The human test played and recorded, if kept.
- The full suite, `npm run lint` and `npm run format` clean once at the end; `git diff --stat develop -- src media package.json package-lock.json` empty.
- The scratchpad copies and the test profile removed, with the owner told.

## The end

Give the owner the git commands in full (never run them, no attribution): the commit on `feat/p4m-vision-model-trials`, then its merge into `develop` with `--no-ff`. Say that section 25 of `docs/handoffs/SERVER.md` is ready to carry to the server's chat (its lot 67, Part D). **The next lot is P5a, the commands** (the owner, 12 December 2026: P5a then P5b before the release P4b; record this order in D-071 too, since it replaces D-065's). Before stopping, write its prompt, `docs/SESSION/SESSION-P5a-commands-design.md`, from its row in `docs/SESSION/PLAN-EXTENSION.md` and the lines E12 to E16, D7 and section 5 of `docs/AUDIT-FEATURES.md`: it stands on its own, its measures use the models these trials recommend, and its first message asks the owner for screenshot 10. Include it in the lot's commit and name it as the file to launch.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
