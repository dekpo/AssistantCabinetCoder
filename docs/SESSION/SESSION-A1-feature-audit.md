# Lot A1: feature audit against the reference, and the state of the desktop bridge

> **Asked by the owner on 7 December 2026, right after Lot P4a was merged (`2108e5a`) and before the release lot P4b.** The owner's words (translated): "before I launch P4b, I want a complete audit lot that checks point by point, feature by feature, what Claude Code's extension for VS Code can do and what ours can do; a complete state of play, and above all what the reference does that ours does not, to prepare possible new lots so that we align as much as possible. There is also the bridge between our extension and the desktop application: I do not know exactly where it stands and where we must improve and go deeper, or not."
>
> This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French, in plain words (the question dialog too, lessons 44 and 47); every file stays English. **This lot writes documents only: no code, no test, no version change.**

Branch: `docs/a1-feature-audit`, from `develop` at `2108e5a` or later (check `git log --oneline -3 develop`; P4a's merge must be there). Base of every `git diff --stat`: `develop`. Version: unchanged, **0.19.0**. Baseline: **1 094 tests, 1 094 passing**; the lot ends on the same count, since no code changes. Estimate: **5 to 6 hours** of agent work, then about **20 minutes** of the owner's reading and choices. No human test: nothing is built.

## Read first

`docs/VIBE-CODING-PRACTICES.md`, `docs/PRODUCT-VISION.md` (the frame of every recommendation), `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`, `docs/DECISIONS.md` (all of it: many decisions already record what was read in the reference's documentation and where we deviate on purpose: D-052, D-054, D-055, D-056, D-058, D-062, D-063, D-064), `docs/LESSONS.md` (all of it), `docs/ARCHITECTURE.md`, `docs/SESSION/PLAN-EXTENSION.md` (the lots done, `P2p` not placed, "After the release"), `docs/handoffs/DESKTOP.md` (all eight sections), `docs/handoffs/SERVER.md` (sections 12 to 16), `docs/STUDY-LARGE-CODEBASES.md`, and the run records of `docs/human-tests/`.

## The two rules of this audit

1. **Nothing about the reference is written from memory.** What the agent believes it knows about Claude Code is not a source: a model's knowledge is dated and the reference changes every week. Every line of the reference's inventory carries the **page it was read on and the date read**. A feature that cannot be found in the documentation is written "not found in the documentation", never assumed present or absent. If the web cannot be reached, stop and tell the owner; do not fill the table from memory.
2. **Nothing about our extension is written from the README or from intent.** Every line of our inventory names the module, the test that proves it, and the human test where the owner saw it (lessons 64 and 66: an expectation written from intent was wrong twice). A feature that is built but was never seen in a human test is marked so.

## Open questions for the owner (ask at once, recommended option first)

1. **How far the reference's inventory goes.** Recommended: everything a user can do **from the VS Code extension**, plus the features of the reference's command line that the extension gives access to (its documentation says which). The cloud-only services (remote sessions, the web application, accounts and billing) are listed in one short table as "not applicable to a local server", with the reason, not audited in depth.
2. **Screenshots of the reference.** The owner uses the reference every day. Recommended: the agent works from the documentation alone, and at the end gives a short list (at most ten) of points the documentation leaves unclear; the owner then sends screenshots of those only, unhurried, as they are.
3. **The desktop bridge: read the desktop project's code or not.** Recommended: yes, read only (`git -C /Users/ydekpo/Documents/CURSOR/AssistantCabinetDesktop show develop:<path>` and `log`; no fetch, no checkout, no write), to say what the desktop offers today that the extension does not use.

## Tasks

### 1. The reference's inventory (about 2 hours)

Read the reference's documentation on the web, starting from its VS Code page and following every page it links to that describes something a user of the extension can do. Known starting points (read in earlier lots; check they still exist): `code.claude.com/docs/en/vs-code`, `.../interactive-mode`, `.../permission-modes`, `.../settings`, and the documentation's index of pages. Also read its changelog or release notes for the last months, for features newer than the pages.

Write one line per feature, grouped by area. **Areas to cover at least** (this list is a checklist of where to look, written without checking: confirm, correct or remove each from what the pages really say, and add what is missing):

- installing and signing in; the panel's places in the editor; several conversations at once (tabs, windows); the history and resuming a conversation;
- the composer: references with `@`, the editor's selection and open file, images and other attachments, drag and drop, keyboard shortcuts, commands typed with `/`, a prompt queue or messages sent while the agent works;
- the modes and permissions: every mode, the rules that allow or refuse a tool or a command, where they are stored, the safety checks;
- the tools the agent has: reading, searching, editing (single and multiple files, creating, deleting, renaming), **running commands in a terminal**, running tests, reading the terminal's output and the editor's diagnostics, the web (search, fetch), notebooks, a task list the agent keeps, background tasks;
- reviewing edits: the diff view, accepting part of an edit, editing the proposal before accepting;
- going back: checkpoints, rewind, fork;
- long work: the summary or compaction of a conversation, the project memory files and their places, memory the agent writes itself, plans, sub-agents, parallel work, work trees;
- extending it: MCP servers, plugins, skills, hooks, custom commands, custom agents or roles;
- models: the picker, the reasoning level, a fast mode, the context window shown;
- git and review: commits, pull requests, code review, a review of security;
- the display: the living answer, the thread of steps, the reasoning shown, usage and cost, notifications;
- settings and administration: the settings list, managed settings for a team, privacy;
- accessibility and languages.

For each line: the feature in one sentence, the page, the date read, and "extension", "command line through the extension" or "cloud only".

### 2. Our inventory (about 1 hour)

From the code, the tests and the run records, the same areas, the same grain: one line per feature, with its module, its test file, the human test that showed it (or "never seen by the owner"), its decision number, and its known limits (the decisions' "not built" and "candidates" lists: D-058's Summarize from here, D-062, D-063, D-064's candidates, `P2p`, "After the release" in the plan). Include what **ours has and the reference has not** (the desktop bridge, the server's roles, the tested range of local models, the engineering for small windows, the answers' language from the desktop): the owner asked for both directions.

### 3. The comparison (about 1 hour 30)

One table, one line per feature of either side, with a status:

- **same** (with any small difference named);
- **partial** (what is missing, precisely);
- **missing** in ours;
- **deviation on purpose** (the decision that says why: a small window, a repository rule, the local server);
- **not applicable** (needs the reference's cloud or account; the reason in a few words);
- **ours only**.

Then, for every **missing** and **partial** line, an assessment written for the owner's choice:

- what it would give a developer on a large code base with local models (the product vision's question);
- whether local models of the tested range can use it (a feature that needs a model stronger than `coder-large` is said so; propose a measure on the bench before any build, lesson 17);
- what it needs from the server or the desktop project (a handoff), and what it changes for safety (a tool that runs commands is a safety design of its own);
- a rough size (one lot of about six hours, half a lot, several lots);
- a priority: **before the release**, **soon after**, **later**, or **not for us**, with one sentence of reason.

No recommendation is hidden in the table: the three to six gaps that matter most are named first, in plain words, at the top of the report.

### 4. The desktop bridge: where it stands (about 1 hour)

A chapter of its own in the report, readable alone:

- **What works today**, with its evidence: way A (the index read only by the bytes' SHA-256, `read_file` and `outline` on analysed documents and workbooks' inventories, the desktop's priority, the pointer to the desktop for a file from outside, the desktop's `locale` for the answers' language); the bench's tasks 17 to 19 and the human test of P2e.
- **What does not exist**: way B (a channel: the deterministic engine's answers on workbooks, the desktop's masking, asking the desktop to analyse a file), way C (the Markdown copy), a versioned read contract; what a user cannot do today because of each.
- **The questions without an answer** (`DESKTOP.md` sections 5 and 7), and what the desktop project's `develop` shows today, read only: its plugin channel as it is now (client kinds, verbs, pairing), any document or commit that answers the extension, any change of the tables the extension reads (`documents`, `doc_text`, `doc_sections`, `tabular_inventories`), of `file_key.rs`, of `settings.json`. **Check that way A still reads the current desktop's index layout**; a drift is the report's first line.
- **The risks of staying on way A alone** (no contract: a desktop update can break the reads without a word until a user meets the refusal sentence).
- **The options, with a recommendation**: stay as it is for the release; ask the desktop for the read contract only; build way B with the desktop project (who builds what, in which order, what the extension can prepare alone). For each: the value for a developer (not an office worker: the product vision's section 2), the cost on both sides, and the text of the request to add to `docs/handoffs/DESKTOP.md` for the owner to carry.

### 5. The proposed lots (about 30 minutes)

From tasks 3 and 4, a list of candidate lots for the owner: a name, a branch, one paragraph of content, an estimate, what it needs first (a measure, a handoff answered, a safety design), and a proposed order **relative to the release lot P4b**: which gaps, if any, should be closed before 1.0.0, and which make a 1.1. The owner chooses; **no lot is started and no session prompt of a new lot is written here** beyond one line each in the plan.

### 6. Documents (about 30 minutes)

- **`docs/AUDIT-FEATURES.md`** (new): the summary for the owner first (at most one page: the gaps that matter, the bridge in five lines, the proposed lots), then the comparison table, the two inventories, the bridge chapter, the sources (every page read, with its date), and the points the documentation left unclear.
- `docs/DECISIONS.md`: one decision recording the audit, the owner's answers to the questions above and, once given, the owner's choices among the proposed lots.
- `docs/SESSION/PLAN-EXTENSION.md`: this lot's line, the candidate lots as proposed (marked "proposed, the owner chooses"), and the order with P4b.
- `docs/handoffs/DESKTOP.md`: a new section only if the bridge chapter ends with a request the owner agrees to carry.
- `docs/LESSONS.md`: only if a mistake was made.
- **`docs/SESSION/SESSION-P4b-release.md`: aligned at the end** (its state, its baseline, and anything the owner moved before or after the release), or, if the owner places other lots before P4b, the first of them gets its prompt file from the planning that follows, and this lot's final message says which file to launch next.

## Files

- **May be written:** `docs/AUDIT-FEATURES.md` (new), `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/SESSION/PLAN-EXTENSION.md`, `docs/SESSION/SESSION-P4b-release.md`, `docs/handoffs/DESKTOP.md`, `docs/handoffs/SERVER.md` (only for a question the audit raises). Tracked files change only through the edit and write tools (lessons 62 and 66).
- **Never touched:** everything under `src/`, `media/`, `test/`, `package.json`, the README, `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SPIKE-FINDINGS.md`, the run records of `docs/human-tests/`, and the projects `AssistantCabinetServer`, `AssistantCabinetDesktop` and `AssistantCabinetAI` (read only, without `git fetch`).
- **The network:** the reference's public documentation pages only, read; nothing about the owner, the project or its code goes into a search or a request (a search names the reference's features, never ours). The Mac's server is not needed and is not called, except a read of `GET /health` if the bridge chapter needs the server's version.

## Done when

- `docs/AUDIT-FEATURES.md` exists, with every line of the reference sourced (page and date) and every line of ours evidenced (module, test, human test);
- its first page lets the owner decide without reading the rest;
- the bridge chapter says, in plain words, what works, what is missing, whether way A still matches the desktop's current index, and what is recommended;
- the candidate lots are in the plan as proposals, with an order relative to P4b;
- `npm test` still gives 1 094 of 1 094 (run once at the end, to show nothing moved), `npx prettier --check .` is clean, `git diff --stat develop` lists documents only;
- the final message, in French: the summary in plain words, the questions left for the owner (which lots, in which order, the bridge's option), the screenshots wanted if any, the git commands in full (branch `docs/a1-feature-audit`, Conventional Commit subjects, the merge into `develop`), and the file to launch next in a new tab.
