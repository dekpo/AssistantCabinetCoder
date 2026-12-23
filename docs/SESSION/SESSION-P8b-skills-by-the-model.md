# Lot P8b: skills that the model chooses by itself

> **Ready to launch once P7f is merged into `develop`.** It waits for no other project. Written on 17 December 2026 (D-090). P8c measures, P8d writes our own skills: this lot builds the mechanism only.

Branch: `feat/p8b-skills`, from `develop`. Version: the next minor one. Estimate: 6 hours, and 10 minutes of test.

## Goal and why

A skill is a method written down: how to write tests, how to review a form for accessibility. Since P7 a user can call one by its name with `/`. The owner wants more: the agent finds the right one for the task, reads it, and follows it, without filling a small window (line U2 of `docs/AUDIT-FEATURES.md` section 10.5).

## Facts

- **The open standard** is Agent Skills (`https://agentskills.io/specification`, read on 17 December 2026): a folder with `SKILL.md`; `name` (64 characters, small letters, figures, hyphens, the folder's own name) and `description` (1 024 characters: what it does and when to use it) are required; `license`, `compatibility`, `metadata`, `allowed-tools` are optional; `references/`, `scripts/`, `assets/` beside it. It loads in three steps: names and descriptions at the start, the body when it is chosen (under 5 000 tokens), the other files when needed.
- `src/slash.ts` already reads `.agents/skills`, `.claude/skills` and `.claude/commands` of the first folder, through the workspace's rules, with a small reader of the front matter (`readFrontMatter`).
- A model may be offered 20 skills at about 100 tokens each: 2 000 tokens of a window of 32 768, in every request.
- The panel sends more tools than the bench, and the model reads other words around each (lesson 106).
- **From P7f (0.34.0, D-093):** two more tools outside Plan, `delete_file` and `move_file` (role word `edit`, offered when the workspace has `applyFiles`), with one more sentence in the system prompt (`tools.FILE_TOOLS_PROMPT`): the request's fixed part is larger than when this lot was written, so measure the skills' share against today's request. A third, `rename_symbol`, is written and tested but **not offered** (`session.OFFER_RENAME` false, the owner's choice after the measure: 4 right in 15 with it, 5 in 5 without); do not count it in the request. The bench offers it only with task 35 `--rename on`. Next free: decision D-094, lesson 129, bench task 37; version 0.35.0.

## Tasks

1. **`src/skills.ts`, pure:** the catalogue (the project's, then the user's, then ours); the first one of a name wins; bounds: 30 skills, 200 characters of description each in the request, and a share of the window (propose one sixteenth). What does not fit is left out and said in the panel, never in silence (D-079).
2. **Where the user's own skills live:** `~/.agents/skills`, read only, links refused as in the project. Check first what the other assistants read there.
3. **One tool, `use_skill`** (`name`), whose definition holds the list: it gives the body, bounded, and the names of the files beside it. **`read_file` on those files** goes through the same runners as a copy of `open_repository` (`tools.inRepository`): outside the project, read only.
4. **A skill gives no right.** `allowed-tools` is ignored and the README says so. Its scripts are files like others: running one is a command, with its card. A skill of the **project** comes from whoever wrote the project: in an untrusted folder none is offered.
5. `disable-model-invocation: true` keeps a skill for the user's `/`; `user-invocable: false` keeps it for the model. Check the two words on the day.
6. **The panel:** a line "Skill: name" in the steps; in **Manage**, the list of the skills with their place and a switch for each, kept for the workspace.
7. The role word `read`; modes: all four; the log with a count only, never a name of the project's.
8. README, decision, lessons, human test.

## The measure, before it is called done

Three invented skills with one unmistakable instruction each, ten requests, `coder-medium`, in the panel: the right one chosen; none chosen when none fits (five requests); the same tasks with the catalogue empty, to see what the list costs. Written down before the runs: kept if the right one is chosen 8 times of 10 and a wrong one never more than once of five. Otherwise the panel proposes the skill with a click instead, and the decision says why.

## To decide with the owner at the start

1. The user's folder `~/.agents/skills`: yes (recommended) or the project's only.
2. A project's skills: offered at once in a trusted folder (recommended, as `AGENTS.md` is read today), or after a first click.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
