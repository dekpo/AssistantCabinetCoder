# Lot L02: the bench keeps the steps of a run, and reads an outside folder of tasks

> **Written on 30 December 2026, at the end of the trial of the candidate models (D-144, D-145).** Launch in a new chat tab, on the Windows PC, on a new branch `feat/bench-traces` created from `develop` once the owner has merged `feat/model-trials` into it (the git commands are at the end of the model-trials chat). Read `AGENTS.md`, `docs/PRODUCT-VISION.md`, `docs/LESSONS.md` (all of it), D-139 to D-145 in `docs/DECISIONS.md` (D-144 point 8 and D-145 above all), `docs/MODEL-PROFILES.md`, `docs/REAL-TASKS-BENCH.md`, `docs/measures/README.md`, and the bench: `test/bench/context-bench.ts`, `real-tasks.ts`, `real-check.ts`, `real-browser.ts`, `answer-check.ts`.

## Where it comes from

The owner decided on 30 December 2026 to train our own small code models (the Desktop's series "Learning", its plan `AssistantCabinetDesktop/docs/SESSION-LEARNING/00-PLAN.md` on GitHub, branch `develop`): a strong model (`qwen4:35b-a3b`) does invented tasks through this bench, only the runs the hidden tests accept are kept, and a small model is trained to imitate them. This bench is the judge. The lot was proposed by the Desktop's coordinating tab (`02-CODER-bench-traces-handoff.md`, same folder); its content is written here so that this tab needs nothing else.

**Never touch the folder `C:\Users\elise\Documents\CURSOR\AssistantCabinetDesktop` of this PC** (no fetch, no read, no git command in it: a lot is being built there). If a file of the plan is needed, download it with the owner's command, given in full in your message:

```bash
mkdir -p /c/Users/elise/Downloads/learning
gh api "repos/dekpo/AssistantCabinetDesktop/contents/docs/SESSION-LEARNING/00-PLAN.md?ref=develop" -H "Accept: application/vnd.github.raw" > /c/Users/elise/Downloads/learning/00-PLAN.md
```

Version **1.6.0** (the panel does not change: no new package unless it does). Next free decision **D-146**, lesson **200**, bench task **55**.

## Already done in the model-trials chat (do not redo)

- The reading the coordinating tab asked of our lines (its section 5): D-145 point 2.
- The answer to its question on the teacher's switches (its section 4): D-145 point 3, teacher runs under the exam's arm (`--arm verify --profiles off`), never under `full`.
- The 8 GB measure (its section 6, lot 02b): run on 30 December 2026 from 09:48 with the compiled copy of the night before (a copy outside the repository, so this lot's changes to the sources cannot touch it); its figures go to D-145 and `docs/MODEL-PROFILES.md` in the model-trials chat. **This lot may start at once; its proof run (task 6) waits until that measure has ended**, since the Mac AI server runs one thing at a time.

## Tasks

1. **The steps of a run, on request.** A bench option `--trace <folder>`, off by default, so that every earlier line stays comparable. For each run one JSONL file:
   - a first line: the format's version, the task, the run, the model alias, the arm and switches, the extension's version, the server's version;
   - then, in order: every request sent to the model exactly as sent (system text, tools offered, messages, parameters); every assistant message with its reasoning apart, its text and its tool calls; every tool result as returned to the model; the engine's events (a refusal such as `tests_only`, a hand-over, a relaunch);
   - a last line: the run's bench line (requirements met, the hidden test's verdict, `falseClaims`, `toolFailures`, the time).
   The projects are the bench's invented ones, so a trace holds no user content; the format's document says so. **The panel never writes a trace:** the option exists in the bench only, and a test proves that a session of the panel has no such switch (no new `SessionOptions` field reachable from `src/panel.ts`; the privacy rules of `AGENTS.md` unchanged).
2. **An outside folder of tasks.** A bench option `--tasks-dir <folder>` that runs tasks kept outside this repository (they will live in `AssistantCabinetTraining`), in the same format as ours (the project, the request, the requirements, the hidden test, the scorer), numbered in a range of their own (for example 1000 and above) so that they can never be mistaken for tasks 1 to 54. `real-check` works on them as on ours: a task whose hidden test does not fail before and pass on its reference is refused. The tests use a small invented task folder under `test/fixtures/`, never one of the 13 exam tasks.
3. **The formats, written down:** `docs/BENCH-TASK-FORMAT.md` (what a task folder holds, how its hidden test runs, what the scorer returns) and `docs/BENCH-TRACE-FORMAT.md` (task 1), each with a version number. The training workshop reads these two documents and nothing else of this repository.
4. **The exams, named.** A small file (for example `test/bench/exams.json`) listing the exam tasks (38 to 45, 50 to 54) and the 22 panel questions with their hashes, which the workshop's dataset builder refuses. A test fails when a task of that list changes without the list.
5. **The browser profile's fix** (D-144 point 8, D-145 point 5): `test/bench/real-browser.ts` removes its profile as `removeProject` does (lesson 118), tolerating `EPERM`, `EBUSY` and `ENOTEMPTY` with retries, never throwing away a finished run (lesson 199). A test covers it.
6. **The proof:** one traced run of one task on a model already loaded on the Mac AI server, when nothing else holds it (check `GET /ide/v1/status` first; no sitting in this lot). Read the trace by hand against the run's line.
7. **The full suite, lint, format**; the report to the owner (in French, plain words): the two options with their tests, the two format documents, the exam list, the proof run, the decision number used, and the full git commands (a `feat:` for the bench, a `docs:` for the formats).

## What is not asked

No change to the panel, to a profile, to a prompt or to the 13 tasks. No training task written here (they belong to `AssistantCabinetTraining`). No sitting.

## Done means

The two options and the exam list with their tests; the two format documents; the browser fix; one trace read by hand; D-146 written; `docs/measures/README.md` saying how a traced line is archived; the cleanup (D-079).
