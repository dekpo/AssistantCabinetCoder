# Lot P7j: the tools of others (MCP servers), then hooks

> **The owner has answered (17 December 2026): the recommendation below is accepted.** The extension may start a program that the user added, its command shown in full; no MCP server over the network in 1.0. The third way (VS Code's own support) is still the first thing to find out. **Ready to launch** when a place is free in the order of D-090. Written on 17 December 2026 (D-083). The first part is a design, like P5a: no code of the extension before the owner has read it.

Branch: `feat/p7j-mcp-design`, then `feat/p7j-mcp`, from `develop`. Estimate: 3 hours for the design and the measure, 10 for the building.

## Goal and why

MCP is the common way to give an agent the tools of other programs: a database, a ticket system, a browser, a design tool. All seven assistants of the inventory speak it. Without it, each connection is a lot of ours.

## The two rules it would change (the owner's answer first)

1. **"The extension starts no program itself."** An MCP server of the usual kind is a program started by the editor and spoken to by its standard input.
2. **"No network call to any host other than the configured server."** The other kind is reached over the network.

**Recommended:** accept the first only, for servers that the user adds one by one, each with its command shown in full; refuse the second in this version.

**A third way to look at first:** VS Code has MCP support of its own, and offers the tools to extensions (`vscode.lm.tools`, `vscode.lm.invokeTool`). If it works without a Copilot plan, the editor starts the programs, asks the user and keeps the list, and neither rule changes. **The first task is to find out**, in the real editor, and to write the answer with its date (lesson 108).

## Tasks of the design

1. The finding above: which tools are listed, who asks the user, what a call gives back, what happens without Copilot.
2. The list: kept on the user's machine, never read from a project (a project that brings its own servers would start programs when it is opened); a project's file may only propose.
3. The question: each tool asks, with its arguments in full; "allow this tool for this conversation" at most. Plan: none.
4. The room: definitions of twenty tools can fill a small window. A bound, and the user's choice of the tools that are sent. **Measured:** the bench's tasks 1 to 5 with 0, 10 and 30 foreign tools in the request, on `coder-medium`.
5. Results as material, never as instructions; bounded; pictures left out.
6. **Hooks** (a command of the user's before or after an edit, for example the formatter): the simplest form is an entry of the command list of P5b that runs after each accepted edit. Half a page of design, its own lot.

## Done means

`docs/MCP-DESIGN.md`, the measure, the owner's yes, then the prompt of the building lot.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
