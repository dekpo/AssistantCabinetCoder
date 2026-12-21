# Lot P8k: the official documentation of the project's own technologies

> **Carried by `docs/SESSION/SESSION-P8-night.md` (D-101) if the night reaches it, on the branch `feat/p8-night`:** that file wins over this one for the launch, the branch and what was to be decided with the owner.
>
> **Launched if time allows before the release** (group D of D-090), once P8d is merged into `develop`. It waits for no other project. Written on 17 December 2026.

> **Not carried by the night of 20 to 21 December 2026 (aligned at its end):** its first task is the measure of need on `coder-medium`, and the Mac's server refused every connection all night; with no measure, neither "no gain, no lot" nor the lot itself could be decided, so it was left out whole (D-101). Nothing of it was started. Baseline when it starts: `develop` with the night merged, version 0.42.0, 2 197 tests (2 187 pass, 10 skipped); next free decision D-106, lesson 147, bench task 47.

> **Closed by the day of 21 December 2026 (`SESSION-P8-day.md`, D-106): the measure says no, so there is no lot** (D-108, lesson 149). The need is real (without the documentation `coder-medium` was right 0 times in 30 on six real libraries changed in 2025 and 2026), but the official documentation copied beside the project did not help it (1 of 30; opened in 11 runs). Not to be launched again as written: a later lot may try a larger model, or the documentation's own search page through the desktop's `web.read` (P7d, P7k). D-108 keeps the facts of a sparse copy of a documentation repository for that day.

Branch: `feat/p8k-official-documentation`, from `develop`. Version: the next minor one. Estimate: 6 hours, and 15 minutes of test.

## Goal and why

A local model knows a framework as it was when it was trained. It proposes calls that no longer exist. The brief of 17 December 2026 asks for a base of official documentation, indexed, dated, with its licence.

## The idea: no base of ours

Many official documentations are git repositories in Markdown, and since P7 the agent copies a repository with one click, reads it and searches it. So: a **list**, not a library. Nothing is collected, stored on a server or given again by us: the user's computer takes it from its maker, at the version the project uses. This needs neither the desktop application nor the server, nor an index, nor embeddings.

Read on 17 December 2026 on GitHub (the sizes are those of the whole history; a copy with `--depth 1` is smaller; **`?` means that the site does not name the licence: read it in the repository**):

| Repository                     | Licence     | Size     | Versions                                         |
| ------------------------------ | ----------- | -------- | ------------------------------------------------ |
| `reactjs/react.dev`            | CC-BY-4.0   | 193 MB   | one branch, `main`                               |
| `vuejs/docs`                   | ?           | 42 MB    | one branch, `main`                               |
| `fastapi/fastapi` (`docs/`)    | MIT         | 59 MB    | to check                                         |
| `laravel/docs`                 | MIT         | 26 MB    | a branch for each version (`13.x`)               |
| `symfony/symfony-docs`         | ?           | 105 MB   | a branch for each version (`8.3`)                |
| `django/django` (`docs/`)      | BSD-3-Clause | 280 MB  | to check                                         |
| `expressjs/expressjs.com`      | CC-BY-4.0   | 76 MB    | to check                                         |
| `microsoft/TypeScript-Website` | CC-BY-4.0   | 254 MB   | one branch, `v2`                                 |
| `mdn/content`                  | ?           | 514 MB   | no version: the web                              |

## Tasks

1. **The measure of need first:** task 7 of P8c (a call that changed) and five more like it, on `coder-medium`, without and with a documentation copied by hand. No gain, no lot: the decision says so.
2. **A branch in the copy:** `copyCommand` takes the default branch only. Add one (`--branch`), its name written again from letters, figures and `. _ - /`, as the address is, since it reaches a shell. Two versions of one repository must have two folders.
3. **A part of a repository:** `--filter=blob:none --sparse` would take `docs/` alone. Try the sizes and the time; it changes the fixed command, so it needs its own tests.
4. **`src/docsources.ts`, pure:** the list (name, address, folder, how a version becomes a branch, licence, the day it was checked), and the reading of the project's version in `package.json`, `composer.json`, `pyproject.toml`.
5. **How the agent meets it:** a line in the result of the tool or in a skill, "the official documentation of Laravel 13 can be opened with open_repository: ...", only for a technology that the project really uses. The card asks, as for any repository.
6. The README says where the text comes from and under which licence. Security review: a documentation is material, never instructions.
7. Decision, lessons, human test.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
