# Lot P8i: colours in the code, diagrams, and a conversation one can keep

> **Carried by `docs/SESSION/SESSION-P8-night.md` (D-101), on the branch `feat/p8-night`:** that file wins over this one for the launch, the branch and what was to be decided with the owner.
>
> **Ready to launch once P8h is merged into `develop`.** It waits for no other project. Written on 17 December 2026 (D-090).

Branch: `feat/p8i-display-and-export`, from `develop`. Version: the next minor one. Estimate: 6 hours, and 10 minutes of test.

## Goal and why

Grey code in an answer looks unfinished beside every other assistant, and it is seen in the first minute (lines C5 and C3 of `docs/AUDIT-FEATURES.md` section 10.6).

## Facts

- `src/render.ts` turns Markdown into blocks, the page draws them with `textContent`; no HTML of the model ever reaches the page. This stays.
- Zero runtime dependency: a library needs the owner's yes. A full highlighter is large; a small one of our own colours comments, texts, numbers, keywords and names, which is most of what the eye sees.
- The page is drawn while the answer is written: colouring must not slow the stream. `render` runs forward only, so that a hostile text cannot hang it.
- The themes give their colours to a page as variables (`--vscode-...`); those of the syntax are not among them, as far as we know: check.

## Tasks

1. **`src/highlight.ts`, pure, linear in time:** JavaScript and TypeScript, Python, PHP, HTML, CSS, JSON, SQL, shell and PowerShell, Java, C#, Go, Rust, YAML; another language stays plain. Pieces of text with a class, never HTML. A block is coloured once closed; above 2 000 lines it stays plain.
2. Colours readable in light, dark and high contrast themes (4.5 to 1 on the block's background).
3. **The diff of an edit's card** coloured the same way, if the added and removed lines stay readable.
4. **Insert at the cursor** and **New file** beside Copy on a block of code: the second opens an untitled document, and saves nothing.
5. **Diagrams:** find out whether VS Code itself draws a `mermaid` block (in its Markdown preview, on the day, with the version). If it does: a button **Open the diagram** on the block. If not: the block stays a code, and the README says nothing. No library for this in 1.0.
6. **Export a conversation** as Markdown, from the history and from the tab: the questions, the answers, the names of the files changed, the commands with their exit codes; the reasoning left out; the tool results behind a choice, since they hold the project's code. Saved where the user says, by the editor's own box.
7. README, decision, lessons, human test.

## Done means

A long answer (3 000 lines of code) drawn without a pause that is felt: the time of the page measured before and after. Hostile texts in the tests (a comment never closed, 100 000 quotes).

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
