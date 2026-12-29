# The archive of the measures

The raw lines of every measure of the panel's missions, kept in the repository so that a figure can always be read again, compared and re-counted (D-143 point 13, the owner's rule of 29 December 2026: "our expertise of the local models is our motto"). The figures drawn from them are in `docs/MODEL-PROFILES.md` (model by model) and in the decision of each lot.

## What each folder holds

| Folder    | Lot, decision     | Date                   | Version, server             | What ran                                                                                                                                                  |
| --------- | ----------------- | ---------------------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `m3/`     | M3, D-139         | 27 to 28 December 2026 | 1.4.0, Mac AI server 0.3.1  | `--arm verify`, `coder-medium`, `cabinet-xxl`, `coder-large`; `rerun/` and `rerun2/` the reruns read by hand                                              |
| `m4/`     | M4, D-140         | 28 December 2026       | 1.5.0                       | `--arm full`, `coder-medium`, 13 runs                                                                                                                     |
| `m4b/`    | M4b, D-142        | 28 December 2026       | 1.5.1                       | `--arm full`, `coder-medium` and `cabinet-xxl` on 13 tasks, `coder-large` on 3, five runs                                                                 |
| `m4c/`    | M4c, D-143        | 29 December 2026       | 1.6.0 before D-143 point 11 | `--arm full --profiles on`, `coder-medium` careful, 13 tasks, five runs                                                                                   |
| `trials/` | D-144, first pass | 29 December 2026       | 1.6.0, Mac AI server 0.3.2  | `--arm verify`, eight candidate models, 13 tasks, one run (`qwen3.5:27b` 3 tasks, stopped on the owner's word); `tools/sum.js` prints each model's totals |

M0 (D-136) and M2 (D-138) were run before this archive existed: their lines were kept outside the repository (`$HOME/bench-lines/`), a folder since removed; their figures stay in their decisions, in `docs/human-tests/M0-mission-bench.md` and in `docs/MODEL-PROFILES.md` (lesson 197).

## The files

- `<model>.jsonl`: one line per run, as `test/bench/context-bench.ts` writes it, plus `run` (the run's number). The fields are the bench's (`requirements`, `missionRequirements`, `falseClaims`, `engineVerified`, `gate`, `profile`, `toolFailures`, `ms`, ...).
- `<model>.answers.jsonl`: the model's final answer of each run, for the hand reading of the claims.
- `sitting.log`: the driver's start and end of each run, the pauses.
- `tools/`: the scripts the sitting was driven and read with (`read.js` prints each run's verdicts and claims: `node docs/measures/m4c/tools/read.js docs/measures/m4c/coder-medium.jsonl`).

The projects are the bench's invented ones (`test/bench/`); nothing here comes from a user. Every new sitting adds its folder here, in the same commit as its decision, before its scratch folder is removed.
