# Lot P8d: our first skills, few and measured

> **Ready to launch once P8b and P8c are merged into `develop`.** It needs the Mac's server for half a day. Written on 17 December 2026 (D-090).

Branch: `feat/p8d-skills-library`, from `develop`. Version: the next minor one. Estimate: 8 hours, and 15 minutes of test.

## Goal and why

A developer who does not master every technology must get work that holds: tests that test, pages that are clean and usable by everyone, no open door. Local models know less than the large ones; a short method at the right moment is the cheapest way to help them. "A first set, limited but of great quality, rather than a gigantic library" (the owner's brief).

## The first five (P8c's list of faults may change them)

| Skill                | What it must change                                                                                                                                |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `write-tests`        | Tests that fail when the code is wrong; the edges; the project's own test tool found first                                                         |
| `debug`              | Reproduce, find the cause, correct it, prove it; never a change at random                                                                          |
| `security-review`    | The entries of the program, secrets, rights, SQL, paths, HTML; each finding with its attack                                                        |
| `design-interface`   | Screens, states (loading, empty, error), spacing and type scales, contrast, keyboard, small screens; what exists in the project first              |
| `plan-a-new-project` | From one sentence ("a dashboard for clients and invoices") to the screens, the data and the first slice that runs, asking what is missing, inventing no business rule |

Later, each on its own measure: `rest-api`, `database-schema`, `refactor`, `upgrade-a-framework`, then one for each framework users really have.

## Rules

- **Written by us**, under the extension's licence; the sources read are named in `references/SOURCES.md` with their address, licence and date. No text copied from a source whose licence does not allow it. No line left from a generated draft that was not checked.
- **Body under 1 500 tokens** (the standard allows 5 000; our windows are small). Details in `references/`, one file for a subject.
- Commands a user would run on Windows and on macOS both.
- No framework version quoted from memory: the skill says where to read it in the project (`package.json`, `pyproject.toml`, `composer.json`).
- Neutral about who the user is; no model or maker named.

## Tasks

1. The folder `skills/` in the package, read as the third place of P8b's catalogue; the size of the `.vsix` said before and after.
2. Each skill in this order: the faults of P8c, a draft, five runs, a correction, five runs. **Kept if** it passes at least two runs more of ten than without it on its task, and spoils none of the others by more than one. A skill that does not is left out, and the decision says its figures.
3. `design-interface`: the score counts what can be counted (labels, contrast, states, no sideways scroll at 360 points); the owner looks at the pictures of five pages made with and without it, not knowing which is which.
4. A guard test: names, lengths, no dead link between files, English, the standard's own rules.
5. README: the list, how to switch one off, how to write one's own. Decision, lessons, human test.

## To decide with the owner at the start

The five names above, or others after P8c's table.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
