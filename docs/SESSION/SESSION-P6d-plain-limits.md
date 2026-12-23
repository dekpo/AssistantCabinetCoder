# Lot P6d: nothing limited in silence (computers without administrator rights, the Personal edition, rejected edits)

> **Ready to launch** (written on 15 December 2026 after the merge of P6a, D-079). New chat tab, **on the owner's Windows PC**, the owner addressed in French, files in English. It waits for nobody: neither the desktop application 0.2.8 nor an answer of the server project.

Branch: `feat/p6d-plain-limits`, from `develop` with P6a merged (`59ec4bd`). Version 0.28.0 to **0.28.1**. Baseline: the suite of P6a, green but for the contract guard, red on this PC because the server's clone is behind (D-078).

## Read first

`AGENTS.md`, `docs/SESSION/COMMON-RULES.md`, `docs/DECISIONS.md` (D-074, D-076, D-078, **D-079**), `docs/LESSONS.md` (92 to 98), `docs/handoffs/SERVER.md` section 27, `docs/handoffs/DESKTOP.md` section 14. Then, **read only**, the server's `docs/handoffs/CODER-EXTENSION.md` and the desktop's: an answer to these two sections wins over this file. The server's clone on this PC is behind and holds work in progress: read its `origin/develop` with `git show`, change nothing there.

## Goal and why

The owner, 15 December 2026: some functions may be limited for people who have no administrator account, but **they must be told**, in words that say what to do. And a rejected edit must be visible even when the model writes that everything was applied.

## Tasks

1. **Rejected edits, under the answer.** A line like the one of the last command (`ViewTurn.lastCommand`), made from the steps and never from the model's text: "1 edit rejected", "2 edits rejected", and the edits partly refused in the review ("1 of 2 changes accepted" is already on its card). Drawn while the steps are folded, kept after a reload, read by screen readers. Nothing when no edit was rejected.
2. **The Personal edition found by itself.** `platform.serverConfigFolder` reads `%ProgramData%` only. The Personal edition keeps its `server.env` in `%LOCALAPPDATA%\AssistantCabinetServerPersonal\config`, and the marker `edition-personal` in `%LOCALAPPDATA%\Programs\AssistantCabinetServerPersonal` (server D-147, its `paths.py`). Look for the server edition first, then for this one, and remember which one answered.
3. **Sentences for the right person.** Today `ide_surface_off`, `key_needed`, `noModels` and others say "ask the administrator". With a Personal edition found on this computer, the user is the one who can act and needs no administrator rights: the sentence gives what to do. Use the server project's answer to section 27; without one, the commands of its `CLI-REFERENCE.md`, each **tried first** on a real Personal edition or marked as not tried.
4. **Commands blocked by an organisation.** `COMMAND_PANEL.noTerminal` says "no shell integration" and "Reload the window", which helps nobody when a company's policy blocks the scripts. On Windows, say that scripts may be blocked on this computer, that everything else works, and that Git Bash, as the default terminal, is another way. The extension starts no process to find out: the sentence says "may". Measure that Git Bash works while PowerShell is refused.
5. **The README: "Without administrator rights".** One short table: what works, what depends on the organisation, what the panel then says. Only facts that were measured or read; the rest is marked as not tried.
6. **The suite without Developer Mode.** Four test files create symbolic links, which Windows refuses without Developer Mode (`images`, `workspace`, `memory-summary`, `checkpoints`). Propose to the owner that these cases announce themselves as skipped, with their reason, when the system refuses the link. They stay required on macOS. No existing test is changed without the owner's yes.

## To decide with the owner at the start

1. The wording of the line of task 1 (recommended: "1 edit rejected", neutral colour, not red: it was the user's choice).
2. Task 6: yes or no.
3. Is a machine with the Personal edition at hand (the server project used the virtual machine `acai-win10`)? Without it, tasks 2 and 3 are proved by tests with a folder that imitates it, and said so.

## Done means

Suite, lint and formatter clean; the human test under 10 minutes (one edit rejected and one accepted, then the answer read; the panel with the scripts blocked; nothing asked that changes the computer); the run record, the decision, the next prompt (P6b) aligned; **everything the lot put on the computer removed by the agent, and said** (AGENTS.md, "The owner's computer").

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
