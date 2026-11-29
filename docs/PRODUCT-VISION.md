# Product vision (read before planning or building anything)

Written on 29 November 2026 from the owner's own words, at the start of Lot P2b (decision D-039). Every agent of this repository reads it before it plans a lot, writes a recommendation or designs a feature. It is changed only by the owner.

## 1. What the extension is for

Assistant Cabinet Coder is a **professional coding agent** for developers who work with the local AI server of the Assistant Cabinet family. It must be able to compete with the coding assistants of the large AI companies (the owner names Claude Code's VS Code extension as the reference). It is not a document reader.

## 2. Code first

- **The priority is code**: very large source files and projects with a very large number of files. Every lot asks first: "does this make the agent better on a big code base, with local models and their windows?"
- **Text formats** that developers keep next to their code (CSV, Markdown, JSON, plain text) are in scope.
- **Office files** (PDF, Word, Excel, PowerPoint) are **not** the extension's job. They are left out of the extension, or handled with the help of the **desktop application** (`AssistantCabinetDesktop`), which is strong at reading long documents and may be installed on the same machine as VS Code.

## 3. The context window is a constraint to engineer around, not a reason to give up

- Local models have small windows (often 32 768 tokens). The extension must use every technique of software engineering to work well anyway: searching and reading only what is needed, outlines of large files, keeping the conversation within the window, and whatever else research shows to work (the owner asks that every avenue be studied, on the web included, with reliable and robust solutions).
- The local server serves a small team (about 3 to 5 developers), so there is little contention: the extension may use it more (for example several short requests instead of one huge one) when that gives better results.

## 4. One ecosystem, not a closed box

The server (`AssistantCabinetServer`), the desktop application (`AssistantCabinetDesktop`) and this extension form one ecosystem. An agent that plans or builds here does not think in a closed box: it reads the neighbouring projects (read only, never changing them) to find what already exists, and proposes the right place for each feature. A need of the extension that belongs to the server goes to the server project through `docs/handoffs/SERVER.md` (D-032); the owner carries it.

## 5. What does not change

The binding rules of `AGENTS.md` stay: no telemetry, no network call except to the configured server, no content in logs, the key only in the secret store, conversations saved on the user's machine only (D-027), git owner-only, zero runtime dependencies unless the owner approves one, tests for every behaviour.
