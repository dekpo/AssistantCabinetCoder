# Lot P2b: documents in the panel, and images described for the models that cannot see

> **REPLACED (29 November 2026, decisions D-039 and D-040).** Not built. The owner's product vision puts code first and leaves office documents to the desktop application; Lot P2b is now `SESSION-P2b-context.md`. This file is kept as a record.

> **Status of this file: planned on 29 November 2026 by the planning chat; aligned the same day at the end of Lot P2a** (COMMON-RULES section 9; see "What P2a left" below: its build, its human test and the owner's verdict D-038). This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French; every file stays English. Open with the task list, ask the open questions at once, and walk the human test with no action of the owner faster than about 20 seconds.
>
> **Read first:**
> - `docs/VIBE-CODING-PRACTICES.md`, `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`;
> - `docs/DECISIONS.md` (D-026 to the last, above all P2a's), `docs/LESSONS.md` (all of it);
> - `docs/ARCHITECTURE.md`, `docs/HUMAN-TESTS-PROTOCOL.md`, `docs/human-tests/P2a-images.md` and its run record;
> - `docs/IDE-CONTRACT.md` section 5 **with its clarifications** (the twelve media types, `extract` and `describe`, `pages` may be `null`, the warning codes, which refusal gives which error, one slot of the editor gate for the whole request) and section 7 (`IDE_DOCUMENT_ANALYSIS`, `IDE_VISION_ALIAS`, `IDE_MAX_FILE_BYTES`, `IDE_MAX_FILE_PAGES`, `IDE_MAX_ANALYSIS_CHARS`);
> - `docs/SESSION/SESSION-X2b-read-document.md` (paused record: its tests and its safety rules are reused; the editor-chat parts are not).

Branch: `feat/p2b-documents`, from `develop` once `feat/p2a-images` is merged into it. Check first with `git log --oneline -3 develop`: it must hold the merge "chore: merge images in the panel (0.6.0) into develop" (`3821dc6`, verdict D-038), followed by the commit that records the verdict; if the merge is missing, stop and tell the owner. The base of every `git diff --stat` is `develop`. Estimate: 6 hours of agent work, then the owner's test (about 25 minutes). Version **0.7.0** (from 0.6.0).

## What P2a left (facts of 29 November 2026)

- **Baseline:** `npm test` gives **453 tests, 453 passing** after P2a (395 before it); `npm run lint` and `npx prettier --check .` clean. Run them first; a red baseline is reported to the owner before anything is built (lesson 7).
- **Decision D-037** records what P2a built and why. The pieces P2b builds on:
  - **The attach button** (`page.IMAGE_ICONS.attach`, class `attach`, first in the composer's toolbar) posts `{type: "pickImage"}`; `session` calls the host's `pickImages`, built in `extension.ts`: `vscode.window.showOpenDialog` with one filter, named `PANEL.image`, of the four image endings, then `vscode.workspace.fs.stat` before `readFile`. It returns `PickedImage[]` (bytes, or a refusal `too_large` or `unreadable`). Documents need another filter and another kind of waiting attachment.
  - **Waiting attachments** live in `session` (`PendingImage`: key `pending:<n>`, type, base64, size; at most `protocol.MAX_ATTACHMENTS` 8), checked by `session.addPending` (size, `workspace.imageTypeOf`), shown in `ViewState.attachments` (`ViewImage`: key and type) and drawn by `media/panel.js` above the composer (class `attachments`, remove button `attachment-remove`, which posts `{type: "removeAttachment", index}`). A new conversation drops them.
  - **A model without vision:** the paper clip is disabled (tooltip `PANEL.attachNeedsVision`), a paste is refused in the webview, `attachImage` is refused in `session`, and a send with images waiting is refused (`PANEL.imagesNeedVision`). Task 3 below changes this when `image_description` is on: these are pinned by `test/webview-images.test.ts` ("is disabled with its tooltip for a model without vision", the paste refusal) and `test/session-images.test.ts` ("cannot be given an image, and a send with images waiting is refused with nothing lost"): **name them as exceptions** if their behaviour changes.
  - **The tools:** `tools.TOOL_NAMES` (the four), `TOOL_DEFINITIONS` and `SYSTEM_PROMPT` (528 characters) are unchanged and pinned; a tool offered only sometimes is added by `toolDefinitionsFor(imageTool)` and `systemPromptFor(imageTool)` (one boolean today: P2b will need an options object), and checked by `parseToolCall(name, args, imageTool)` and `ToolDeps.imageTool`. `log.LOG_TOOL_NAMES` is pinned by `test/agent-guards.test.ts` ("name the four tools, the image tool and every reason a tool gives") as `[...TOOL_NAMES, "view_image"]`: **adding `read_document` there is a named exception.** Every reason of `ToolReason` and `WorkspaceReason` must be in `log.LOG_TOOL_REASONS` (P2a added `not_an_image`).
  - **The saved format:** a conversation without images is still written in format 2 (`history.HISTORY_FORMAT`), one with images in format 3 (`HISTORY_FORMAT_WITH_IMAGES`); reading is strict both ways. Tests pin that a file without images is format 2 and that format 3 without images is refused (`test/conversation-agent.test.ts`, `test/session-agent.test.ts`, `test/history.test.ts` with `HISTORY_FORMAT + 1`; lesson 33). Saving an extracted text with a turn (open question 2) is a new field: decide its format number the same way and search the tests for `format` first.
  - **The image files** are `<id>.<n>.<ext>` beside `<id>.json`, written only by `store` (`saveImage`, `loadImage`, removed with the conversation); the guard of the one writer pins every write to the store's folder (no sub-folder).
  - **The request:** `conversation.requestBody(conversation, model, images?)` gives a turn with images a list of parts; a text-only turn stays a string (golden tests). Limits `MAX_IMAGES_PER_REQUEST` 8 and `MAX_REQUEST_IMAGE_BYTES` 18 MiB; a left-out image is `tools.IMAGE_LEFT_OUT_TEXT`. The chat log line carries `images=` and `image_bytes=`.
  - **The stub** gained the image limits, the counts on `onChat` and its console, the scenario `agent-image`, and the option `maxBodyBytes` (default 1 000 000 bytes: a larger body is cut; `npm run stub` uses 32 MiB). A document of several MB sent to the stub's analysis route needs the same care.
- **P2a's human test** (29 November 2026, run record of `docs/human-tests/P2a-images.md`): VS Code 1.148.0; a real picture pasted in the composer and one chosen with the paper clip arrived whole (thumbnails drawn sharp); `gemma4:12b` (32768, tools and vision) read the words of a picture in 2.1 s and called `view_image` the standard way (about 780 to 990 prompt tokens per step); a picture came back after a reload and went again with the next message. The paper clip's tooltip never showed; **the owner decided that tooltips are not a priority and that human tests check function only (lesson 34)**: write no tooltip step. The picture script of that test (a PNG encoder with `node:zlib` and a small bitmap font) can make the PNG of this lot's test; copying a picture to the clipboard on the Mac works with `osascript` and the type `PNGf` (written with octal escapes for the chevrons, see that script).
- **The Mac's server** on 29 November 2026: version 0.1.14, nine vision models with tools (`gemma4:12b`, `gemma4:e2b`, `gemma4:e4b`, `ministral-3:3b`, `muse-glimmer:30b`, `qwen3.5:2b`, `qwen3.5:4b`, `qwen3.5:9b`, `qwen3.8:27b`), `document_analysis` and `image_description` false. Read it again.
- **Named exceptions this lot will need at least** (ask the owner for all of them at once, after the search of lesson 33): the version in `test/manifest.test.ts`, the log's tool names in `test/agent-guards.test.ts`, and any of the P2a tests above whose behaviour task 3 changes.

**Needs on the server (owner's steps, with `sudo`, on the Mac):** `IDE_DOCUMENT_ANALYSIS=on` and, for the description of images, `IDE_VISION_ALIAS=<an alias whose capabilities.vision is true>`, then a restart of the gateway. Both are off on 29 November 2026 (`features.document_analysis` and `features.image_description` false). Give the owner the commands with what they change and how to undo them, and **warn first** (COMMON-RULES section 7): the analysis runs in a separate worker that takes memory and processor time; `describe` loads the vision model, which may push out the model the desktop application uses; `cabinet restart gateway` interrupts a desktop request in progress. The owner chooses the moment, and says at the end whether the settings stay on.

## Goal

Coding first (server D-056): a developer asks about a PDF specification, a spreadsheet of test data, a CSV, a Markdown or JSON file, or a screenshot while using a model that cannot see. The extension reads the file **on the user's machine** and sends its bytes to `POST /ide/v1/files/analyze`; the server returns text and keeps nothing.

## Tasks

1. **`client.analyzeFile`** (an addition to `client.ts`, which P2b may change by addition): the body of contract section 5, its failures mapped with `failureFromResponse`, the warnings kept as machine codes; a `404` or a missing feature means "not available". The stub gains `POST /ide/v1/files/analyze` (scripted answers per media type, `extract` and `describe`, the warnings, `payload_too_large`, `analysis_failed`, `provider_capability_unsupported`, a slow answer) and prints only counts.
2. **The tool `read_document`** (offered only when `features.document_analysis` is true): a workspace path, an optional `question`; the file rules of `workspace` (inside, `realpath`, size before reading, the media type from the extension among the twelve, the server checks the signature); `mode: "extract"`, or `describe` for an image or a scanned PDF when `features.image_description` is true and the chosen model cannot see. The result for the model: a short header (pages, truncation, warnings in plain words) then the text, cut to a bound the loop can carry (say which and why in a decision). An image given to it with a model that can see points to `view_image`.
3. **A document attached by the user**: the attach button of P2a accepts the document types when the feature is on; the extension analyses the file when the message is sent and puts the text in the message (a marked block the user sees as a chip, not the whole text); an image attached for a model that cannot see is described when `image_description` is true, otherwise refused with a clear note.
4. **The panel says what is available**: no document type in the attach dialog and no `read_document` tool when the feature is off; the model menu or the connection's details say whether documents and descriptions are on (sentences in `messages`).
5. **Privacy**: no file name, path, content or extracted text in the log, an error or the output channel; the log line of an analysis carries the mode, the media type's family, the byte count, the page count, the warnings' codes and the duration. A no-store test with a unique secret in a file's name, bytes and in the server's answer.
6. **Tests** as in P2a, plus the extracted text's bound, every warning code turned into words, the refusals of section 5's table, the feature off and on, and the source-scanning test that no tool module writes (`fs.write*`, `fs.rm*`, ...).
7. **Version 0.7.0**, README, `docs/ARCHITECTURE.md`, decisions, lessons, `docs/human-tests/P2b-documents.md`, `docs/handoffs/SERVER.md` (what was seen of the analysis route on the real server), then align `SESSION-P3-agents.md`.

## Open questions (ask at the start, recommended option first)

1. **The bound of the extracted text sent to the model.** Recommended: a share of the chosen model's window (for example a quarter, in characters at the contract's ratio), the rest left out with a note; the user can ask for a page range in a later lot. Alternative: the server's own `IDE_MAX_ANALYSIS_CHARS` only.
2. **Attached documents in a saved conversation.** Recommended: the extracted text is saved with the turn (not the file's bytes), so a reopened conversation does not call the server again.

Before the first edit, search the tests for every value and type the lot changes and ask for all the named exceptions at once (lesson 30).

## Files this lot may change or create

- Change: the panel's modules in `src/` (as P2a), `src/client.ts` (by addition), `media/panel.js`, `media/panel.css`, `package.json`, the stub (additions only), `README.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/handoffs/SERVER.md`, `docs/SESSION/PLAN-EXTENSION.md`, `docs/SESSION/SESSION-P3-agents.md`.
- Create: new tests, `docs/human-tests/P2b-documents.md`, small test documents made by the agent at test time (never the owner's files).
- **Untouchable:** `src/transport.ts`, `src/sse.ts`, `src/discovery.ts`, `src/platform.ts`, `src/keys.ts`, `src/chat.ts`, `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SPIKE-FINDINGS.md`, the run records of the earlier human tests, `test/guards.test.ts`, `test/support/pki.ts`.

## Human test (about 25 minutes, the Mac, a throw-away profile `p2b-vscode-*`)

The agent makes the test files itself (a two-page PDF with text, a one-page scanned PDF made from an image, a small `.xlsx` or `.csv`, a PNG). Show against the stub first, then on the Mac's server with the settings turned on: (a) the agent reads the PDF with `read_document` and answers from it; (b) a spreadsheet or CSV attached by the user; (c) a screenshot described for a model that cannot see (`gpt-oss:20b`); (d) the feature off: no tool, no document type in the dialog. Undo the server settings at the end unless the owner keeps them, and record the answer.

## Done means

As in P2a; `SESSION-P3-agents.md` aligned and named.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
