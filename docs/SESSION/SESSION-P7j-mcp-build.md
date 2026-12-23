# Lot P7j, the building: the tools of other programs (MCP servers)

> **The owner said yes on 21 December 2026** to the design of `docs/MCP-DESIGN.md`, as summarised to her by the coordinating agent: only the user adds a program (Manage > Tools of Other Programs, its command shown in full before the first start), a project only proposes; every call on a card with its arguments in full, Run, Reject, Allow this tool for this conversation, Auto still asks, nothing in Plan; at most 10 foreign tools in one request; the README says that a program added runs with the user's rights; the rule "the extension starts no process itself" (D-073) changes for the programs the user added only. **Launch it.** Its first step writes her yes as the next free decision (D-114, unless a later file took it), before any code. Written on 21 December 2026 by the day session (D-111).

Branch: `feat/p7j-mcp`, from `develop`. Version: the next minor one. Estimate: 10 hours, split in two chats if it grows (the list and the process first, the panel's card second), and 20 minutes of test.

## Read first

`AGENTS.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/PRODUCT-VISION.md`, `docs/MCP-DESIGN.md` (the whole design, its measure and the owner's answer), `docs/COMMANDS-DESIGN.md` (the card a command waits on, which a foreign tool's card copies), `docs/DECISIONS.md` D-073, D-074, D-083, D-090, D-111 and after, `docs/LESSONS.md` (all of it), `docs/ARCHITECTURE.md`, `docs/SESSION/COMMON-RULES.md`.

## Goal and why

The agent gets the tools of the programs the user added (a database, a ticket system, a browser), each call on a card with its arguments in full, so that each such connection is no longer a lot of ours. All the reference assistants speak MCP.

## Tasks

1. **`src/mcp.ts`, the only module with `node:child_process`:** the program started by `spawn` without a shell, the stdio transport (one JSON message per line, a line bounded), `initialize`, `notifications/initialized`, `tools/list` with its pages, `tools/call`, `notifications/tools/list_changed`, a request bounded at 60 seconds, the program stopped with the window, when switched off, and after ten minutes unused. A fake program in `test/support/` (a Node.js script) for the tests; no network.
2. **The guard test** of `src/` that forbids `child_process` names `mcp.ts` as its one exception (the owner's yes of D-090, written in the lot's decision as a named change of an existing test).
3. **The list:** `mcp-servers.json` in the extension's global storage, **Manage > Tools of Other Programs** (add with the full command shown, switch off, remove, the tools sent ticked one by one), never read from a project; a project's `.vscode/mcp.json` or `mcp.json` only proposed, once, with **Look**.
4. **The model's side:** the names `<program>__<tool>`, the descriptions cut at 500 characters, at most the number of foreign tools the measure of D-111 chose in one request, off for a session built without its option (lesson 140), not in Plan, not in an untrusted folder, not for a role that does not name them.
5. **The card:** the program, the tool, the arguments in full, **Run**, **Reject**, **Allow this tool for this conversation**; Auto still asks; the result bounded and given as material; pictures left out with a note; `isError` a failed call; the fingerprint of each tool asked again when it changed.
6. **The log:** `call=mcp`, `server=` a number, `tools=`, `ms=`, `end=`; never a name, an argument, a result or the program's standard error (the no-store test gains a foreign tool's call).
7. README (what a program the user adds can do, section 5 of the design), decision, lessons, the human test played by the agent in a separate profile (lesson 147) with a fake program of the test's own.

## Done means

A program added in **Manage** offers its tools in the panel, each call asks with its arguments, the result comes back bounded, nothing starts from a project, and the full suite, the linter and the formatter pass.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
