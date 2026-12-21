# The tools of other programs (MCP servers), then hooks: the design (Lot P7j)

Written on 21 December 2026 by the day session (D-106, D-111). Section 1 is the design, one page; sections 2 to 5 are its facts, its reasons and what it does not do; section 6 is the measure with a model; section 7 is the hooks. **No code of the extension is written before the owner has read this document** (P7j's rule, kept by D-106 point 4). The prompt of the building lot is `docs/SESSION/SESSION-P7j-mcp-build.md`, marked as waiting for that reading.

**Status: waits for the owner's reading.** Her answer of 17 December 2026 (D-090) is its frame: the extension may start a program that the user added, one by one, its command shown in full; no MCP server is reached over the network in 1.0; the rule "the extension starts no process itself" (D-073) changes for that case only, and only once the building lot is merged.

## 1. The design

**What it is.** The Model Context Protocol lets a program (an "MCP server") offer tools to an agent: a database, a ticket system, a browser, a design tool. The panel would offer the tools of the programs the user added, beside its own, and run a call only after the user said yes.

**Where the list lives.** In a file of the extension's own global storage on the user's machine, `mcp-servers.json` (a name, a command, its arguments, the environment's names and values the user typed), changed only by **Manage > Tools of Other Programs** (add, see the command, switch off, remove). **Never read from a project**: a project that brings `.vscode/mcp.json` or `mcp.json` would otherwise start programs the moment it is opened. A project's file may only **propose**: the panel says once "This project proposes 2 tools programs" with **Look**, which shows each command in full and adds none without a click on it.

**How a program starts.** Only in a trusted folder, only when a conversation of the panel first needs it (never at the editor's start), with `node:child_process` `spawn` **without a shell** (the command and its arguments as the user wrote them, nothing expanded), its working folder the first folder of the workspace, its environment the editor's minus nothing and plus the user's values. A new module, `src/mcp.ts`, is the only one of `src/` allowed `node:child_process`, and the guard test that forbids it everywhere names that one exception. The program is stopped when the window closes, when its entry is switched off, and after ten minutes without a call. Its standard error is never logged (it may hold anything): the log says `call=mcp` with `server=` (a number, never the name), `tools=`, `ms=`, `end=`.

**What the model sees.** The tools of the programs switched on, each named `<program>__<tool>` (letters, figures, `_` and `-` only, 64 characters at most, never one of the panel's own names), with its description cut at 500 characters and its parameters as the program declared them. **Bounded** (section 6): at most 10 foreign tools in one request by default **(chosen, from the measure)**, the user picking which in **Manage**; a program that declares more has its others listed there, unticked.

**The question.** Every call of a foreign tool waits on a card: the program and the tool, **its arguments in full** (as for a command), **Run** and **Reject**, and **Allow this tool for this conversation**, the widest permission there is. In **Plan** no foreign tool is offered (a foreign tool may change anything; nothing tells a reading one from a writing one, MCP's `readOnlyHint` being the program's own claim). In **Auto** a foreign tool still asks: Auto trusts the user's own command list, not another program's word.

**What comes back.** The result's text, bounded as a command's output (10 000 characters, the end kept with a note), given to the model as **material, never as instructions** (the sentence of `open_repository`'s result). Pictures and other kinds of content are left out with a note in the first version. A result marked `isError` is a failed tool call.

**A program that changes its tools.** The description of every tool the user saw when adding the program is kept as a fingerprint; a tool whose description or parameters changed since asks again before it is offered (the "rug pull" of the security reports).

## 2. The finding: VS Code's own MCP support does not serve an extension without its chat (21 December 2026)

Measured in VS Code 1.151.1 (Windows 11), in a fresh profile of its own, not signed in to anything, with a minimal MCP server of one tool (`echo_text`, a Node.js script over standard input and output) in the profile's `mcp.json`, and a throw-away extension that lists `vscode.lm.tools` and calls `vscode.lm.invokeTool`:

- The editor **reads** the user's `mcp.json` at once: **MCP: List Servers** shows the server, "Stopped", beside the built-in `github-mcp-server`.
- It **does not start it** at the start, with `chat.mcp.autostart` set, nor on the command `workbench.mcp.startServer` called by the extension, nor on **Start Server** clicked in the list. Its output says: **"Cannot start an MCP server before the session runtime has been created. Send a message first."** A chat message needs a model in VS Code's own chat: a Copilot sign-in or a model added with an API key (the chat view said "Choose how you want to use Copilot. Sign in ... or add a model with your own API key").
- `vscode.lm.tools` listed 40 tools, VS Code's own (`vscode_renameSymbol`, `renderMermaidDiagram`, ...), none of the MCP server, for 40 seconds.

So **the third way is closed** for our users: it needs VS Code's chat to have a model, which our panel replaced (D-034). It would open if the extension registered its server's models in VS Code's chat (`vscode.lm.registerLanguageModelChatProvider`), which D-034 removed for good reasons; that is not proposed here. The extension starts the program itself, as the owner allowed.

## 3. The protocol, as the building lot needs it

JSON-RPC 2.0, one message per line on the program's standard input and output (MCP's "stdio" transport). `initialize` (the protocol version, the client's name `assistant-cabinet-coder` and version, no capability), then the notification `notifications/initialized`, then `tools/list` (with its `cursor` for pages) and `tools/call` (`name`, `arguments`). A `notifications/tools/list_changed` makes the list read again at the next request, with the fingerprint check of section 1. A request unanswered after 60 seconds is a failed call; the program is then stopped. Nothing else of MCP in the first version: no resources, prompts, sampling, roots or elicitation (each one gives the program a way to ask things of the user or the model, and needs its own design).

## 4. Why not more

- **No network server in 1.0** (the owner, D-090): no `http` or `sse` transport; an entry whose command is an address is refused in plain words.
- **No program started by a project, ever**, even trusted: opening a folder must not run its programs. Trust says a folder's files may be read and edited, not that its configuration may start programs.
- **No permission wider than one conversation**: a tool allowed "always" is how the reference assistants were caught running a poisoned tool.
- **No foreign tool in a role** unless the role names it (the role's file names tools by word; a later lot may add `mcp`).

## 5. What it does not protect against, said in plain words

A program the user added runs with the user's rights: it can read their files and reach the network whatever the panel says. The panel guards the calls, not the program. The README says so where the user adds one, and **Manage** shows the full command before the first start.

## 6. The measure: the room that foreign tools take (21 December 2026)

**The question:** do the definitions of foreign tools, offered in every request though the task does not need them, make a small model worse at its own work, and what do they cost? **The ground:** the ten reading questions of P7h's measure (D-110) on a frozen copy of this extension's `src/`, the panel's six reading tools, `coder-medium`, five runs each, server 0.1.19, 21 December 2026, 10:06 to 10:14 (the arm with none is P7h's arm without the sub-agent, 09:58 to 10:06). **The arms:** none, the first 10, then 30 definitions written as MCP servers commonly describe their tools (a code host, a database, a browser, a ticket system, a design tool, a chat, an error tracker, a web fetcher, a memory, a container tool); 10 take about 4 600 characters, 30 about 12 200. None is ever run: a call to one is answered as an unknown tool.

| Foreign tools | Right answers | Prompt tokens, all runs | Time, all runs |
| ------------- | ------------- | ----------------------- | -------------- |
| 0             | 44 of 50      | 700 826                 | 230 s          |
| 10            | 43 of 50      | 795 861 (+14 %)         | 223 s          |
| 30            | 44 of 50      | 1 184 020 (+69 %)       | 252 s          |

**What it says.** Thirty tools the task does not need cost `coder-medium` no right answer here; they cost room, in every request of every step: about 1 150 tokens for ten, about 3 050 for thirty, out of a window of 32 768. One question (the tool names the panel offers) was answered wrong in every arm, from the model's own list of its tools, without reading. **The bound stays at 10 foreign tools in one request by default (chosen, from the measure):** the right answers do not ask for a lower one, and above ten the room taken grows faster than any gain shown; the user picks which in **Manage**. The bench prototype left the bench with P7h's (its definitions are described above).

## 7. Hooks

A **hook** is a command of the user's that runs by itself before or after something the agent does; the most asked is the formatter after each accepted edit. The simplest form that keeps every rule of P5a: an entry of the user's command list (P5b's, per project, on the user's machine) marked **after each edit**, run in the visible terminal once an edit was applied (Accept, the safe Auto, an undo excluded), never while a card waits, at most once per answer step, its result told to the model in one line ("the formatter ran, exit 0") and its output in the card. Refused for it, as for any listed command: everything P5a always asks or refuses. Its own lot, after the tools of other programs; it changes no rule.
