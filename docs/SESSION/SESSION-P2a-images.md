# Lot P2a: images in the panel, for the models that can see

> **Status of this file: planned on 29 November 2026 by the planning chat; aligned the same day at the end of the P1 test tab** (COMMON-RULES section 9; see "What P1 left" below). This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French; every file stays English. Open with the task list, ask at once the questions this file leaves open (section "Open questions"), and walk the human test with no action of the owner faster than about 20 seconds.
>
> **Read first:**
> - `docs/VIBE-CODING-PRACTICES.md`, `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`;
> - `docs/DECISIONS.md` (D-026 to the last, above all D-027, D-030, D-031, D-034, D-035 and the P1 verdict D-036);
> - `docs/LESSONS.md` (all of it);
> - `docs/ARCHITECTURE.md` (above all "Where to add a feature"), `docs/HUMAN-TESTS-PROTOCOL.md`;
> - `docs/IDE-CONTRACT.md` section 3 (image parts: `user` messages only, `data:` URLs, the four media types, `IDE_MAX_IMAGES_PER_REQUEST` 8 and `IDE_MAX_IMAGE_BYTES` 8 MiB by default, a tool's image goes in a following `user` message, `provider_capability_unsupported` for a model without vision) and section 7;
> - `docs/SESSION/SESSION-X2a-view-image.md` (paused record: its safety rules are reused, its editor-chat parts are not);
> - `docs/SPIKE-FINDINGS.md` and lesson 12 (no picture could be put in the editor's own chat: the panel is the way now).

Branch: `feat/p2a-images`, from `develop` once `feat/p1-panel-finish` is merged into it (D-033, D-036). Check first with `git log --oneline -3 develop`: its newest commit must be the merge "chore: merge the finished panel (0.5.0) into develop"; if it is missing, stop and tell the owner. The base of every `git diff --stat` is `develop`. Estimate: 6 hours of agent work, then the owner's test (about 20 minutes). Version **0.6.0** (from 0.5.0). Needs nothing new from the server: the Mac's 0.1.14 lists vision models (on 29 November 2026: `gemma4:12b`, `gemma4:e4b`, `ministral-3:3b`, `muse-glimmer:30b`, the `qwen3.5` models, `qwen3.8:27b`; read `GET /ide/v1/models` again, do not trust this list).

## What P1 left (facts of 29 November 2026)

- **Baseline:** `npm test` gives **395 tests, 395 passing** on `develop` after the merge; `npm run lint` and `npx prettier --check .` are clean. Run them first; a red baseline is reported to the owner before anything is built (lesson 7).
- **Verdict D-036:** 0.5.0 validated and merged into `develop`; `main` stays at 0.4.0. The P1 run record (`docs/human-tests/P1-panel-finish.md`) is now one of the earlier run records: untouchable.
- **Seen in the P1 run:** VS Code is **1.148.0** on the Mac (read `code --version` again); the panel sits in the right side bar next to VS Code's own **Chat** tab; tables, copy icons, the **List** folder name and the answer's language all worked; `gpt-oss:20b` did both tasks in 3 steps each, `prompt_tokens` about 600 at step 1. The Mac's server is 0.1.14; `GET /ide/v1/models` gives `max_output_tokens` 16384 for the 32768-token models (not 8192 as `/health` says; asked of the server in `docs/handoffs/SERVER.md` section 6).
- **For this lot's human test:** the agent can put a text in the owner's clipboard with `pbcopy` and read it with `pbpaste`; for an image, the clipboard needs a real picture (lesson 12: a screen capture with Cmd+Ctrl+Shift+4, or a picture file put there by the agent with `osascript -e 'set the clipboard to (read (POSIX file "<path>") as {class PNGf})'`, which the agent tries itself first). A stop step on a real model follows lesson 32 (measure the reading time first). The scratch-file and long-text folders are deleted in the cleanup part.

## Goal

The owner wants a coding assistant that can look at a screenshot, a diagram or a mock-up. The server takes images in a `user` message for a model whose `capabilities.vision` is true. This lot gives the panel two ways to bring an image to such a model, with the safety rules of the paused X2a and of P0b's `workspace`:

1. **The user attaches an image** to the message: pasted into the composer, or chosen with an attach button (the editor's file dialog, opened by the extension).
2. **The agent looks at an image of the workspace**: a fifth tool, `view_image` (path inside the workspace, read-only), whose image the loop puts in a following `user` message as the contract asks.

Documents (PDF, Word, spreadsheets) and the server's description of an image for a model that cannot see are **Lot P2b**.

## Tasks

1. **The attachment, from the webview.** A paste of an image in the composer and an attach button (a new icon set of `page`; the tests pin the names of `ICONS`, `TOOL_ICONS` and `CODE_ICONS`). The webview shows small thumbnails above the composer with a remove button each. The bytes travel to the extension in a validated message of `protocol` (media type one of the four, base64 checked, size at most the limit); the extension checks the signature again (never trust the webview, never trust a file name). The attach button asks the extension, which opens `vscode.window.showOpenDialog` filtered to the four image types; a file chosen there is read by the extension, not the webview.
2. **Only with a model that can see.** With a model whose `vision` is false (or unknown), the attach button is disabled with a tooltip from `messages`, a paste of an image shows a short note and attaches nothing, and the `view_image` tool is not offered. Changing to a model without vision while images wait in the composer: the send is refused with a clear note, nothing is lost.
3. **The request.** `conversation` builds `user` content as a list of parts (`text`, then `image_url` with a `data:` URL) only when the turn has images; a text-only turn keeps its plain string (golden: the requests of P0b and P1 stay byte-identical). The limits are the contract's defaults, as constants (8 images per request, 8 MiB per image, decoded): a request that would carry more images leaves out the oldest ones and puts a short text in their place, said to the user once; a `payload_too_large` or `provider_capability_unsupported` answer becomes a sentence of `messages`.
4. **The tool `view_image`.** Definition, argument check and runner in `tools`; the file rules in `workspace` (inside the workspace, `realpath`, no symlink escape, size before reading, signature check, the four types); the runner returns a short text result for the `tool` message, and the loop appends a `user` message with the image right after the tool results of that step (contract section 3). Its name in `log.LOG_TOOL_NAMES`, its failure reasons in `log.LOG_TOOL_REASONS`, its icon in `page.TOOL_ICONS` (a named exception if a test pins that set), its verb in `messages.AGENT_PANEL`, its line in `session.viewCall`. The neutrality guard reads its description. The system prompt says one short sentence about it only when the tool is offered.
5. **Saving.** Images are part of a conversation (D-027: a professional tool, conversations survive a reload). Follow the owner's answer to open question 1. Whatever the answer: `store` stays the only module that writes; a saved file that holds images raises the history format (`HISTORY_FORMAT` 3) and an older saved file still reads; deleting a conversation deletes its images.
6. **Privacy and the log.** No image byte, file name or path reaches the log, an error message or the output channel; the log line of a request may carry the count of images and their total bytes. The no-store test gets a unique secret in an image's file name and bytes.
7. **Stub and tests.** The stub accepts image parts, can answer `provider_capability_unsupported` and `payload_too_large`, and prints only counts. Tests: protocol validation (hostile messages, oversized, wrong type, bad base64), the signature check, the request shape (parts only when images, golden text-only requests), the limit and the left-out note, `view_image` on a real temporary folder (inside, outside, symlink, too big, wrong signature), the loop's following `user` message, saving and reading back (format 3, format 2 still read), the disabled state without vision, no-leak.
8. **Version 0.6.0**, README, `docs/ARCHITECTURE.md`, decisions (next free number), lessons, `docs/human-tests/P2a-images.md`, `docs/handoffs/SERVER.md` if anything changes for the server, then align `SESSION-P2b-documents.md`.

## Open questions (ask the owner at the start, in one message, with the recommended option first)

1. **Where the images of a saved conversation live.** Recommended: in the conversation's own folder (`<storage>/conversations/<id>/<n>.<ext>`), written by `store`, removed with the conversation, so that a reopened conversation still shows and still sends them. Alternative: not saved; a reopened conversation shows "image not kept" and sends only the text.
2. **Images sent again in later turns.** Recommended: every image of the conversation is sent again with the history while the model can see (the model needs it to answer a follow-up), within the limit of task 3. Alternative: an image is sent only in the turn where it was attached.
3. **Drag and drop** from the editor's file explorer is left out of this lot (the webview receives a URI list whose behaviour differs by platform); paste and the attach button cover the need. Confirm.

Before the first edit, search the tests for every value and type this lot changes (the `Turn` content type, the request bodies, `HISTORY_FORMAT`, the tool sets, the system prompt's size `SYSTEM_PROMPT_CHARS`, the `TOOL_ICONS` names, the version) and **ask the owner for all the named exceptions at once** (lesson 30).

## Files this lot may change or create

- Change: `src/` panel modules (`protocol`, `conversation`, `history`, `store`, `session`, `page`, `panel`, `tools`, `workspace`, `agent` only if the following `user` message cannot live elsewhere, `messages`, `log`, `extension`), `media/panel.js`, `media/panel.css`, `package.json`, the stub (additions only), `README.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/handoffs/SERVER.md`, `docs/SESSION/PLAN-EXTENSION.md`, `docs/SESSION/SESSION-P2b-documents.md`.
- Create: new tests, `docs/human-tests/P2a-images.md`.
- Existing tests: only by addition, apart from the named exceptions the owner approved.
- **Untouchable** (an empty `git diff --stat develop -- <paths>` in the report): `src/transport.ts`, `src/sse.ts`, `src/discovery.ts`, `src/platform.ts`, `src/keys.ts`, `src/codes.ts` (unless a new code is needed: ask), `src/client.ts`, `src/chat.ts`, `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SPIKE-FINDINGS.md`, the run records of the earlier human tests (P1's included), `test/guards.test.ts`, `test/support/pki.ts`.

## Human test (about 20 minutes, the Mac, a throw-away profile `p2a-vscode-*`)

Built as in P1: the agent writes a scratch project with two small images of its own making (a PNG with a few words of text, a diagram), runs every command and reads the stub's console and the log. Show: (a) against the stub, a pasted image and an attached image reach the request as parts (the stub prints counts), the attach button is disabled with a model without vision; (b) on the Mac's server with one vision model chosen from the list read that day, the model reads the words of the attached PNG; (c) the agent, asked about the diagram of the scratch project, calls `view_image` and describes it; (d) the conversation is reopened after a reload and its images are still there (per the answer to question 1). Warn the owner about the desktop application before loading a vision model.

## Done means

Tests green (count against the baseline), lint and format clean, the `.vsix` builds, the human test written, walked as far as possible without VS Code, then played with the owner; run record appended; `SESSION-P2b-documents.md` aligned and named.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
