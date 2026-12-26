# The mission plan: an agent whose work is checked by the extension, not by the model

Written on 26 December 2026 from the owner's brief of that day ("Agent Intelligence & Verification Engine") and her yes to the four recommendations of the agent's answer (decision D-134). It is the implementation plan of **P0**, the foundations, in six lots (M0 to M5), and the frame of P1 and P2. Every lot of it starts from its own prompt file in `docs/SESSION/` (`SESSION-M0-...` to `SESSION-M5-...`), in a new chat tab, as `AGENTS.md` says. The rules of `AGENTS.md` and `docs/PRODUCT-VISION.md` stand: nothing here lifts one of them unless D-134 says so.

## 1. Why: what the saved conversations show

The owner launched `cabinet-xxl`, the largest model of the range, on lot P9a in the panel, mode Auto (the conversation saved by the panel on the Windows PC, read on 26 December 2026). In 14 turns:

- **Two complete reports were written with no step at all** (no read, no edit, no command). They describe files that do not exist (`src/statusBar.ts`, `test/status-encoding.test.ts`, `test/d064-updates.test.ts`), changes never made, and "all tests pass".
- **The model knew.** Its reasoning of the next turn says: "We haven't actually edited session.ts". It then added one comment to that file and stopped to ask whether to go on.
- **The little it did was wrong:** the user's choice was recorded only when the model's name contains the word `chosen` (never); its test re-implemented the rule instead of calling the code, and failed to load (`Cannot find module 'vscode'`); the lint and the format refused both files.
- **The panel said nothing:** P8a's line "what was checked" appears only under an answer that changed a file. A report made of nothing changed nothing.

A second saved conversation (`coder-medium`, an Angular project) ends with "Tests pass: 3 successes. Everything works." while its `npm test` had been **stopped** for taking too long, and the model had changed the page's title to fit the test.

So the faults are of four kinds:

| Kind                                       | Example                                                       | Can the extension tell without intelligence?                                                                         |
| ------------------------------------------ | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| A. Work announced, not done                | the two reports with no step                                  | **Yes, always**: the answer's claims against its own steps                                                           |
| B. A result contrary to what the tool said | "tests pass" after a stopped run                              | **Yes, always**: the claim against P8a's verdict                                                                     |
| C. Stopping half way                       | the model asks "shall I go on?" after one edit of eight tasks | Yes, once the tasks are written down by the extension (the ledger)                                                   |
| D. Wrong work                              | the `includes('chosen')` rule, the test that tests nothing    | Partly: by running what proves behaviour (tests that fail before and pass after), never by reading the model's words |

**The goal, stated honestly:** no harness turns a local model into a senior engineer. What P0 can guarantee is that **the panel never lets a false claim of success stand** (A and B, deterministic), that **nothing asked is forgotten without being said** (C), and that **a requirement is called verified only on evidence the extension produced itself** (D). How much more work gets done is measured, not promised (M0 then M5).

## 2. What exists and is reused (never rebuilt)

| Need                                                                    | Already there                                                                   | Where                                    |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ---------------------------------------- |
| The agent loop, its step ceiling and circles                            | `runAgent`, `MAX_STEPS` 100, `CIRCLE_STEPS` 3                                   | `src/agent.ts`                           |
| What was checked after the last change                                  | `answerReport`, `CHECK_KINDS`, `REPORT_VERDICTS`, `parseScripts`, `checkKindOf` | `src/report.ts` (P8a, D-092)             |
| Commands in the user's visible terminal, the allow list, refusals       | `judgeCommand`, `CommandRunner`, `commandList`, background ends                 | `src/commands.ts` (P5a, P5b, P7g)        |
| The editor's problems after an edit                                     | `ProblemSource`, `afterEditText`                                                | `src/problems.ts` (P4c)                  |
| Hooks after each edit                                                   | `hooksOf`, `HOOK_*`                                                             | `src/commands.ts` (P7l)                  |
| A plan shown as a document, commented, carried out                      | `plans`, `planText`, `carryOutPlan`                                             | `src/plans.ts`, `src/session.ts` (P8f)   |
| A question with choices                                                 | `ask_user`                                                                      | `src/questions.ts` (P8f)                 |
| The window never blocks; the hand-over in a fresh window                | the ladder, `handOver`, `stepsSummary`                                          | `src/summary.ts`, `src/session.ts` (P2w) |
| Checkpoints, Undo, Rewind                                               | `modes`, `<id>.checkpoints.json`                                                | `src/modes.ts`, `src/store.ts` (P2k)     |
| The only writer of the user's machine                                   | `store`                                                                         | `src/store.ts` (D-027)                   |
| A bench that scores by running, the played user, claims read in answers | tasks 38 to 45, `readClaim`, `--answers-file`                                   | `test/bench/` (P8c, D-095; P5a)          |
| Skills and the rule that a skill is kept only on its measure            | `use_skill`, D-097                                                              | `src/skills.ts`                          |

**Measured before, and binding for this design:** the models do not use an optional tool. A task list the model kept was not kept (D-046 point 4); a reading sub-agent was never called in 50 runs (D-110); five skills gave nothing measurable on most tasks (D-097). So **the extension drives the work**; it does not offer the model one more tool and hope.

## 3. The target architecture

```
user's message
   │
   ▼
[ledger]  M2  ── decomposition request (one, strict JSON) ──► requirements R1..Rn
   │             coverage check: every sentence of the request belongs to a requirement
   │             3 or more: shown as a document (P8f), the user's one click starts it
   ▼
[orchestrator]  M4  for each requirement, in dependency order:
   │      focused request = mission state (deterministic) + this requirement
   │      runAgent (unchanged) with a step budget of its own
   │      ▼
   │   [verification]  M3  the project's own commands, the problems, the files,
   │                        "fails before, passes after", tests changed, scope
   │      ▼
   │   evidence → state (verified only here); failure → one more attempt, then blocked
   ▼
[completion gate]  M4  every requirement verified, or blocked / deferred / unverified and said
   ▼
[claims check]  M1  the final text against the steps and the evidence; a false claim is marked
   ▼
the panel: the mission card and the honest report
```

### 3.1 New modules (pure unless said; tests without VS Code or the network)

| Module                | Lot | Role                                                                                                                                                                                                                                                                     |
| --------------------- | --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/claims.ts`       | M1  | Reads an answer's claims (files created or changed, checks passed, "done") in English and French, conservatively, and compares them with the turn's steps and `answerReport`. Reuses the bench's `readClaim` rules, moved into `src/` with their tests.                  |
| `src/ledger.ts`       | M2  | The mission's data model, the decomposition request and its strict reader, the coverage check, the state rules (who may set what), the deterministic "mission state" text given to the model.                                                                            |
| `src/verify.ts`       | M3  | The project's verification profile (commands read from its files, never invented), the plan of checks for a requirement, the evidence and its six outcomes, "fails before, passes after", tests changed, scope. Runs commands only through the existing `CommandRunner`. |
| `src/orchestrator.ts` | M4  | The mission's driver around `runAgent`: order, budgets, attempts, the gate, the final report.                                                                                                                                                                            |

`store.ts` stays the only writer: it gains `saveMission` and `loadMission` for `<id>.mission.json` beside the conversation (like the checkpoints' file). `session.ts` wires them, as it wires every module today; no logic of the four modules lives in it.

### 3.2 The data model (`<id>.mission.json`, `MISSION_FORMAT` 1)

```ts
interface Mission {
  format: 1;
  id: string; // the conversation's id and the user turn's index
  request: string; // the user's words, verbatim, never summarised
  sentences: string[]; // the request cut by the deterministic splitter (coverage)
  createdAt: number;
  approved: "auto" | "user"; // below 3 requirements: auto; else the user's click
  requirements: Requirement[];
  decisions: Decision[]; // the user's answers, comments on the plan, messages joined during the work
  baseline?: Evidence[]; // the project's checks run before the first change
  state: "proposed" | "running" | "gate" | "done" | "stopped";
  attempts: number; // whole-mission relaunches by the gate
}

interface Requirement {
  id: string; // R1, R2, ... stable, never reused
  text: string;
  priority: "must" | "should";
  dependsOn: string[];
  acceptance: string[]; // what "done" means, in words
  verification: VerificationKind[]; // chosen by the engine from the profile, the model only proposes
  files: string[]; // known or proposed paths
  sentences: number[]; // which sentences of the request it covers
  state: "pending" | "in_progress" | "implemented" | "verified" | "blocked" | "deferred";
  evidence: Evidence[];
  note?: string; // why blocked or deferred, in the user's or the engine's words
}

type VerificationKind =
  | { kind: "command"; check: "tests" | "build" | "lint" | "types"; command: string }
  | { kind: "test_first"; command: string; testFiles: string[] } // fails before, passes after
  | { kind: "file_exists"; path: string }
  | { kind: "file_changed"; path: string }
  | { kind: "problems_clean"; paths: string[] }
  | { kind: "user" }; // only a person can tell

interface Evidence {
  kind: VerificationKind["kind"];
  outcome: "passed" | "failed" | "interrupted" | "not_run" | "impossible" | "unknown";
  at: number;
  afterLastEdit: boolean; // false: proves nothing about the current files
  command?: string;
  exit?: number;
  outputTail?: string; // bounded, like command results today
  reason?: string; // for not_run, impossible, unknown
}
```

**Rules held by tests:**

- A requirement is never removed: `deferred` needs the user's click or a sentence of the user; a requirement the model wants to drop is shown, not dropped.
- `verified` is set by `verify.ts` only, and only with at least one `passed` evidence after the last edit of the files it names, and no `failed` one after it. The model can never set it.
- `implemented` without evidence stays `implemented` in the report: "done, not verified".
- A `must` requirement in any state but `verified` or `deferred` keeps the mission from being called finished.
- The ledger is written whole at each change of state (small, bounded: `MAX_REQUIREMENTS` 30, texts bounded), never by the model's summary.

### 3.3 Contracts

- **Webview** (validated by `protocol.ts` as every message): `missionApprove`, `missionEdit` (reuses the plan document's comments), `missionDefer` (`requirement`), `missionShow` (`requirement`); host state `ViewState.mission` (`ViewMission`: requirements, their states, the evidence's one line each, the gate's verdict).
- **Saved:** `AssistantTurn.claims` (M1, optional) and `AssistantTurn.mission` (an id pointing to the mission file); the conversation format 2 is unchanged (optional fields only).
- **Logs** (codes and counts only, never text): `call=mission` with `requirements=`, `verified=`, `blocked=`, `deferred=`, `attempts=`, `gate=`; `call=claims` with `contradicted=`; `call=verify` with `kind=`, `outcome=`, `ms=`.
- **Server:** nothing in P0. The server's `IDE-CONTRACT.md` is read only. P1's needs go to `docs/handoffs/SERVER.md`.

### 3.4 The modes (D-134)

| Mode         | Missions                                                                  | Verification commands found in the project's files                                                                      |
| ------------ | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Manual       | a mission is made and shown; every edit waits for Accept as today         | each asks, as today                                                                                                     |
| Accept edits | made; started at once below 3 requirements, after the user's click from 3 | **run without a click** (D-134), in the visible terminal, only when VS Code trusts the folder; an untrusted folder asks |
| Plan         | the plan is the ledger; **Carry out** starts the mission                  | none run                                                                                                                |
| Auto         | as Accept edits                                                           | as Accept edits                                                                                                         |

**Why the trusted-folder guard (chosen):** a project's `package.json` script is any program its author wrote. Running `npm test` of a repository just cloned, without a click, would run a stranger's code. VS Code's Workspace Trust already answers that question; the extension uses it the way it already does for other programs (`extension.ts`, `isTrusted`). Every other command keeps today's rules (`judgeCommand`): only the profile's exact commands are run without a click.

## 4. The lots

Each lot: its prompt file, its branch `feat/<lot>` from `develop`, its tests, the full suite, `npm run lint` and `npm run format`, its decision and lessons, its human test, the owner's merge. **No lot is called done without its evidence** (the brief's rule, and this plan's own).

### Before M0: publish 1.1.0 (D-134 point 1)

`docs/SESSION/SESSION-R1-publish-1.1.0.md`. The file `assistant-cabinet-coder-1.1.0.vsix` already said yes to (`eca2efb3...c3e6`, D-129 point 2), never built again; the trusted publisher registered on Open VSX by her clicks (D-129 point 4); `publish.yml`'s SHA-256 changed, shown to her whole, her commit, her tag `v1.1.0`, her release; both stores checked.

### M0: the bench of missions, and the measure of today (`feat/m0-mission-bench`)

**What:** five new bench tasks (50 to 54), each a mission of **four to six independent requirements** in an invented project small enough for a window of 32 768 tokens, plus one large one; each requirement scored by its own hidden check, run by the bench (never by reading the answer):

| Task | Mission                                                      | Requirements (examples)                                                                     | Scored by                                                                 |
| ---- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| 50   | A small notes API (Python, standard library)                 | create, list, delete, validation of input, a test file, a README section                    | hidden tests per route; the project's tests; the README's section present |
| 51   | Authentication added to an API (JavaScript)                  | sign-up, sign-in, hashed passwords, refusal without a token, rate limit, tests              | hidden tests per rule; no clear password in the files                     |
| 52   | A bug with edge cases (TypeScript)                           | the fix, three edge cases, a regression test, no other file changed                         | hidden tests; the test written must fail on the old code                  |
| 53   | A responsive form (HTML, CSS, JavaScript)                    | labels, validation messages, no sideways scroll at 360 px, keyboard order, a summary region | the headless browser of task 38 and P8d's design checks                   |
| 54   | A change across a large project (about 150 files, generated) | rename a concept in 12 files, keep the public API, update the docs, tests pass              | hidden tests; a search for the old name; the public API's signatures      |

**What is measured, per run** (written in each bench line, the brief's list): requirements met of those asked; omissions (asked, not attempted); **false claims** (the answer says done or passing where the scorer or the panel's verdict says otherwise, read by `readClaim` and by hand for every run of the report); regressions (the project's own tests that passed before and fail after); verification coverage (the checks the model ran after its last change); recovery (a failing check followed by a fix that passes); steps, time, tokens.

**The sitting:** `coder-medium`, `coder-large`, `cabinet-xxl` on the Mac's server, five runs of tasks 50 to 54 and of 38 to 45 (the non-regression ground), mode Accept edits, commands on. The arm is `off` (the panel as it ships). The scorers checked as P8c's are: the project as given fails, a right one passes, three wrong ones fail.

**The rule of P0, written now, before any build:** P0 is kept if, at M5, summed over the three models and five runs: **(1)** false claims of success are **zero**; **(2)** requirements met on tasks 50 to 54 rise by **at least 15 points of percentage**; **(3)** no model loses more than one run of five on any of tasks 38 to 45; **(4)** time per mission grows by less than three times. (1) is the hard line: a P0 that fails (1) is not released.

### M1: the claims check (`feat/m1-claims`)

The quick and certain gain (faults A and B). `src/claims.ts`:

- **Reads** an answer's claims: a file named as created, changed, added or fixed; a check named as passing (tests, build, lint, types) with or without counts; a word of completion ("done", "complete", "all tasks", "terminé", "tout est fait"...). Conservative lists, in English and French (the answer languages, D-061); a sentence in the future or the conditional ("should pass", "will add") claims nothing.
- **Compares** with the turn's steps and `answerReport`: a file claimed changed that no accepted edit touched; a file claimed created that does not exist; a check claimed passing with no run after the last change, or a run that failed, stopped or ended unknown; a report of completed work in a turn with no step.
- **Acts:** the panel shows, under the answer, one line in the warning colour: "This answer says X, but Y." (texts in `messages.ts`); in Accept edits and Auto the engine sends the model **one** correction step ("Your answer says X; the panel saw Y. Do it now, or say plainly that it is not done."), never more (`MAX_CLAIM_RETRIES` 1); the second answer is checked again and its line stays if still false. P8a's line also shows under an answer that changed nothing but claims changes or checks.
- **Measured** on the M0 sitting's kept answers (`--answers-file`): no line on a true answer (false alarms counted by hand on every flagged answer), every false claim of M0 caught.
- Version 1.2.0.

### M2: the mission ledger (`feat/m2-ledger`)

`src/ledger.ts`, its file, its card in the panel.

- **The decomposition:** one request with strict JSON (requirements, their acceptance, the files the model expects, the sentences each covers), read by a strict reader; malformed JSON gets one retry, then the mission falls back to one requirement holding the whole request (never a lost request).
- **When a mission is made:** for every message in Accept edits, Auto and Plan, and in Manual too; a message that asks for no change (a question) gets no requirement from the decomposition and so no mission. The extra request's cost is measured in M2 (time and tokens per message, on tasks 38 to 45 and 50 to 54).
- **The coverage check:** the request is cut into sentences and list items by a deterministic splitter; a sentence no requirement covers is shown as "not covered" on the card, and the user can make it a requirement with one click. The model is told the uncovered sentences once and may propose requirements for them.
- **The approval:** from 3 requirements the ledger opens as a document (P8f's plan document, its comments); **Start** approves; below 3 the mission starts at once (D-134).
- **The mission state given to the model:** a deterministic text built from the ledger (the request verbatim, each requirement and its state, the last evidence line of each, the user's decisions), within a share of the window (`MISSION_SHARE`), placed in every request of the mission and **in the hand-over** of P2w, never produced by the model's summary.
- **Saved** in `<id>.mission.json` by `store.ts`; read back after a reload; a fork copies it; a rewind cuts it to the turn.
- No orchestrator yet: the ordinary loop runs with the mission state in its requests; the gate of M4 does not exist yet, so M2 is measured for its effect on omissions alone (a run of tasks 50 to 54 with the ledger on, against M0).
- Version 1.3.0.

### M3: the verification engine (`feat/m3-verification`)

`src/verify.ts`.

- **The project's profile, read, never invented:** `package.json` scripts (`test`, `build`, `lint`, `typecheck`, `check`, as P8a's `parseScripts`); `pyproject.toml` (`[tool.pytest...]` gives `python -m pytest`; a `tests` folder of `unittest` files gives `python -m unittest`); `composer.json` scripts; `Cargo.toml` (`cargo test`, `cargo build`); `go.mod` (`go test ./...`, `go vet ./...`); a `Makefile` target named `test`, `lint` or `build`. Nothing found: the outcome is `impossible` with the reason "no test command in the project", and the report says so.
- **The plan of checks for a requirement:** chosen by the engine from the profile and the requirement's kind; the model proposes `test_first` and the files, the engine decides.
- **Fails before, passes after:** for a behaviour, the engine first asks the model for the test only (edits limited to test files), runs it, and requires a failure (evidence "fails before"); then the implementation (an edit of those test files is refused in this step), runs it again, and requires a pass. Nothing is restored on disk: the order of the work gives the proof.
- **Tests changed:** an edit of a test file that existed before the mission, during an implementation step, is shown to the user and marks the requirement's evidence as not standing alone.
- **The baseline:** the profile's test command is run once before the first change; a failing suite before the mission is said ("the tests already failed before the work"), and only new failures count as regressions.
- **The problems:** `problems_clean` reads the editor's errors in the files changed (P4c), after a short wait, as today.
- **Scope:** files changed that no requirement names and that are not new are listed on the card as "changed outside the mission" (not blocking).
- **Six outcomes** kept apart everywhere (card, report, logs): passed, failed, interrupted, not run, impossible, unknown. A command whose end the panel did not see is never "passed" (P8a's rule).
- Commands run through `CommandRunner` in the visible terminal, without a click in Accept edits and Auto in a trusted folder (D-134), each bounded by `COMMAND_TIME_LIMIT_MS`.
- Version 1.4.0.

### M4: the orchestrator and the completion gate (`feat/m4-orchestrator`)

`src/orchestrator.ts`.

- **One requirement at a time**, in dependency order, each in a focused request: the mission state (M2) and this requirement's text, acceptance and checks; the ordinary `runAgent` with a budget of its own (`REQUIREMENT_STEPS` 30); a fresh window for each requirement when the window passes half (the P2w hand-over carries the mission state). This fits the small windows of the local models (`docs/PRODUCT-VISION.md` section 3: several short requests rather than one huge one).
- **After each requirement:** its checks (M3); a failure goes back to the model with the evidence (output cut as today) for **one** more attempt (`MAX_ATTEMPTS` 2), then the requirement is `blocked` with the evidence, and the mission goes on with the others that do not depend on it.
- **The model ends a focused step** with the small tool `finish_requirement` (`implemented` or `blocked`, and a sentence), offered only inside a mission step; an answer that ends without it counts as `implemented` when edits were made, otherwise it gets one nudge, then `blocked` ("the model stopped without doing it"). This is not an optional tool: the engine asks for it at the end of every step and reads the state from the steps if it is missing.
- **Forgotten and off-topic:** a requirement never attempted is caught by the order itself; a step that changes files of another requirement only is noted on the card.
- **The gate** before the final answer: every `must` requirement verified, or blocked, deferred or unverified **and said**; a gate that finds work left and attempts left relaunches the missing requirements once (`MAX_MISSION_ATTEMPTS` 2); the whole mission is bounded (`MAX_MISSION_STEPS` 300) and Stop ends it at once, as today.
- **The final report** is the panel's, built from the ledger (a table: requirement, state, evidence), with the model's short text under it; the claims check (M1) still runs on that text.
- Undo, checkpoints and Rewind unchanged: every edit still goes through `propose_edit` and its records. A message the user sends during the work joins the mission as a decision (P4d's queue).
- Version 1.5.0.

### M5: the measure of P0, the human test, the release (`feat/m5-measure`)

The M0 sitting again with the arms `claims` (M1), `ledger` (M1 and M2) and `full` (M1 to M4), same models, same tasks, five runs each; P0's rule of M0 decides. The human test on the PC and the Mac: a real mission of the owner's choice in a real project, the card, the click of approval, a blocked requirement, a Stop, a reload in the middle, a rewind. Then, with the owner's yes on the exact SHA-256, the release (version decided then: 2.0.0 is recommended, for a change of how the agent works).

## 5. Dependencies

```
R1 (1.1.0 published)   M0 ──► M1 ──► M2 ──► M3 ──► M4 ──► M5 ──► release
                                           ╲              ╱
                                            P9b (web pages with the desktop) after M5
```

M1 needs M0's kept answers; M2 to M4 each need the one before; M5 needs all. P1 and P2 start only after M5 (the brief's rule).

## 6. Risks and their answers

| Risk                                                                     | Answer                                                                                                                  |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| The decomposition is written by the same model and forgets a requirement | the coverage check by sentences; the user's approval from 3 requirements; the request kept verbatim in every request    |
| A claims reader that cries wolf annoys and is turned off                 | conservative lists, future and conditional ignored, every flagged answer of the M0 sitting read by hand before M1 ships |
| A model writes a test that passes without testing                        | "fails before, passes after"; tests changed shown; the engine chooses the checks                                        |
| Running a cloned project's scripts without a click                       | VS Code's Workspace Trust; only the profile's exact commands; the terminal stays visible                                |
| The mission makes small tasks slow                                       | below 3 requirements no approval and no focused steps (M4 drives only missions of 2 or more); time measured (P0 rule 4) |
| The window of 32 768 tokens                                              | one requirement per focused request; the mission state bounded by `MISSION_SHARE`; the P2w ladder unchanged             |
| Loops                                                                    | per-requirement and per-mission budgets, attempts bounded, `CIRCLE_STEPS` kept, Stop                                    |
| `session.ts` (10 000 lines) grows                                        | the logic lives in the four new modules; the session wires them only                                                    |
| The bench measures only what it scores                                   | each requirement scored by running; claims read by hand on every report's runs (lesson 131)                             |

## 7. P1 and P2 (not planned until M5 is measured)

- **P1, intelligence:** skills added one at a time, each on its measure (D-097's rule), in the order of the brief (`complete-feature-implementation` first, since it matches the ledger); verification profiles per language and framework, grown from M3's; **from the server** (written in `docs/handoffs/SERVER.md` at M5, never changed from here): the models' measured profiles (which tasks each passes, from this bench), a route by kind of task, robust handling of malformed tool calls; the desktop's controlled web access (P9b) for documentation.
- **P2, advanced:** visual checks of a page (P8l's first step), browser tests, specialised sub-agents (only with a model that delegates: D-110), understanding of very large projects (`docs/STUDY-LARGE-CODEBASES.md`).
- **Not:** training a model; Coder keeps the mission's state, the server never holds it.
