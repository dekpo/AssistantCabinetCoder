# Study: a coding agent on large files and large projects with local models

29 November 2026, at the start of Lot P2b, after the owner's product vision (D-039, `docs/PRODUCT-VISION.md`). Two read-only studies: (1) the neighbouring projects, (2) published practice of the leading coding assistants and research. Labels: **[V]** checked on a primary source or in code; **[S]** secondary sources; **[J]** judgement. This file is a study, not a decision: the owner's choices are recorded in `docs/DECISIONS.md`.

## 1. What the ecosystem already has

- **The desktop application** (`AssistantCabinetDesktop`, Tauri 2, Windows and macOS arm64) reads long documents well [V]: text, PDF (OCR for scans), Word, PowerPoint, spreadsheets; an index on the user's machine (SQLite, full-text plus vectors from the server's `POST /v1/embeddings`); retrieval of at most about 6 passages and 6 000 characters per question; a whole-document reading by sections (parts of at most 12 000 characters, each summarised and checked, up to 3 levels). Heavy work runs only when the user starts it. Its only interface for another local program is the **plugin channel** built for its LibreOffice extension (a Unix socket or named pipe, off by default, HMAC challenge, JSON lines, one request at a time, 30 per minute; verbs such as `question.ask` and `long.read.begin`), shaped for LibreOffice (`hello` requires `office_version`, unknown fields refused) and limited to files inside the application's own folders (`DocumentNotInFolders`). It knows nothing of source code (`.py`, `.ts` are `Unsupported`).
- **The server** has `POST /ide/v1/files/analyze` (contract section 5: raw text of PDF, Office, text formats and images; no cutting, summary or retrieval; off by default) and `POST /v1/embeddings` on the desktop's surface only (contract section 6 leaves embeddings out of `/ide/` on purpose). No retrieval, summarisation or code indexing exists in the server [V].
- **Nothing in the ecosystem indexes code** [V].

## 2. How the leading assistants work on large code

- **Claude Code** [V]: agentic search rather than an index: `Glob` (at most 100 paths, newest first, truncation flagged), `Grep` (content, count or file modes, paging), `Read` (at most about 25 000 tokens; a file over 256 KB needs an offset and a limit), automatic compaction (a summary that keeps the requests and key code), a project memory file read at start, a todo list, sub-agents with a fresh context that return 1 000 to 2 000 tokens. Sources: https://code.claude.com/docs/en/tools-reference, https://code.claude.com/docs/en/how-claude-code-works, https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents, https://www.anthropic.com/engineering/writing-tools-for-agents (paging, ranges, filtering and truncation by default; concise result modes; error texts that say what to do next; few, non-overlapping tools). The team moved from a local vector index to agentic search: better results, no stale index, no copy of the code [S] (https://www.latent.space/p/claude-code).
- **Aider** [V]: a "repo map", files with their key symbols and signatures ranked by a dependency graph, within a budget of about 1 000 tokens (https://aider.chat/docs/repomap.html).
- **Cline** [V]: no index on purpose (https://cline.bot/blog/why-cline-doesnt-index-your-codebase-and-why-thats-a-good-thing); a compact prompt and short tasks for local models (https://docs.cline.bot/running-models-locally/overview).
- **Roo Code** [V]: optional embeddings index (tree-sitter blocks, Ollama embeddings, Qdrant, re-indexing by hash), `list_code_definition_names` with tree-sitter, context condensing at a threshold (https://roocodeinc.github.io/Roo-Code/features/codebase-indexing).
- **Continue** [V]: its embeddings `@Codebase` is deprecated in favour of agent tools (https://docs.continue.dev/reference/deprecated-codebase).
- **Cursor** [V]: semantic search plus grep beat grep alone by 12.5 % on average (https://cursor.com/blog/semsearch). **Copilot** [V]: semantic index, falls back to grep and file search until it is ready.
- **SWE-agent** [V]: a file viewer of about 100 lines per turn works best; search lists matching files; a linter blocks broken edits (https://arxiv.org/abs/2405.15793).

## 3. Context with small windows

- **Masking old tool results** (replacing them by a one-line placeholder) halves the cost of an agent and matches or beats summarisation on SWE-bench Verified [V] (https://arxiv.org/abs/2508.21433).
- **Context rot**: accuracy drops as the input grows, even on easy tasks, on 18 models [V] (https://research.trychroma.com/context-rot). Less context is better, not only cheaper.
- **The engine's prefix cache** [V, Ollama source]: the longest common prefix of the prompt is reused; everything after the first changed token is computed again. A stable system prompt, a stable tool list and a stable window keep it. Changing the window reloads the model [S] (the server never varies it, contract section 2).
- **The engine may cut a conversation silently** when it overflows the window [V]; the server's guard refuses a certain overflow first (contract section 3), so the extension must stay below the window by itself.

## 4. What VS Code gives without a dependency [V]

- `workspace.findFiles(include, exclude, maxResults)`: honours `files.exclude`, not `search.exclude` nor `.gitignore` (the variant that reads ignore files is a proposed API, unusable by a packaged extension).
- `findTextInFiles` is still a proposed API.
- Stable commands of the language servers: `vscode.executeDocumentSymbolProvider` (the outline of a file), `vscode.executeWorkspaceSymbolProvider`, `vscode.executeDefinitionProvider`, `vscode.executeReferenceProvider`, `vscode.executeImplementationProvider`, `vscode.prepareCallHierarchy`, `vscode.executeHoverProvider`; `languages.getDiagnostics` (the Problems list). Their quality depends on the language extensions installed (TypeScript and JavaScript are built in).
- VS Code 1.148 bundles ripgrep and tree-sitter (seen in `/Applications/Visual Studio Code.app`), but using them means starting a process or loading a binary from a private path that moved twice (VS Code 1.122 and 1.130) [V]; the extension's guard forbids starting processes. Not recommended without the owner's decision.

## 5. Local embeddings, if ever

Ollama's embeddings are normalised, so similarity is a dot product [V]. A brute-force search in plain Node over 50 000 chunks of 768 dimensions takes about 32 ms and 154 MB (measured on the owner's Mac) [V]: no vector database is needed. But `/ide/` has no embeddings route (contract section 6), so this needs the server project and a contract change, and the gain is measured only on large cloud models [J]. Last, if at all.

## 6. Ranked techniques for this extension [J]

| Rank | Technique                                                                                                                                             | Benefit                   | Cost            | Where                                        |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | --------------- | -------------------------------------------- |
| 1    | Bound every tool result and mask old ones (keep the last few in full, a one-line placeholder for the others, in batches so the prefix cache survives) | very high                 | small           | extension                                    |
| 2    | Budget the conversation against the window with the server's `usage.prompt_tokens`; act before the server refuses (deeper masking, then a summary)    | high                      | medium          | extension                                    |
| 3    | A stable prompt prefix (same system prompt and tool order; volatile content last)                                                                     | medium                    | small           | extension                                    |
| 4    | `outline` of a file (document symbols; a plain fallback without a language extension), then read by range                                             | high on large files       | small           | extension                                    |
| 5    | Symbol tools: find a symbol in the workspace, go to definition, find references (bounded, relative paths)                                             | high on large projects    | small to medium | extension                                    |
| 6    | `find_files` by glob (honouring `.gitignore`, parsed by the extension)                                                                                | high on large projects    | small           | extension                                    |
| 7    | A better `search_text`: regular expressions, a files-only mode, paging, context lines, results that say how to narrow                                 | medium                    | medium          | extension                                    |
| 8    | Tools and prompt shaped for small models; detection of a repeated identical call; more steps once masking exists                                      | medium                    | small           | extension                                    |
| 9    | A project memory file and a plan or todo the agent keeps                                                                                              | medium                    | small           | extension                                    |
| 10   | An "explore" sub-agent with a fresh context that returns a short summary                                                                              | medium                    | medium          | extension (more requests on one server slot) |
| 11   | A repo map of about 1 000 tokens built from symbols                                                                                                   | medium                    | medium to large | extension                                    |
| 12   | Local embeddings of the code                                                                                                                          | uncertain on small models | large           | server and contract first                    |

Office documents: the extension leaves them to the desktop application (D-039). The smallest step is a clear answer that names the application; the plugin channel could later serve the extension, but it needs work in the desktop project (a client kind other than LibreOffice, an allow-list, a read-only verb for the agent, its privacy file), so it waits for a real need.

## 7. What no source settles

No published benchmark compares a repo map, embeddings and plain search on **small local** models. Every choice above is therefore measured in this project (lesson 17): a bench of tasks on a large real project, run against the Mac's models, before and after each technique.
