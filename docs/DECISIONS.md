# Decisions

One entry per decision, dated, with the reason and who decided. Never reopened without the owner. New decisions take the next free number.

## D-001 The project and extension are named AssistantCabinetCoder

27 October 2026, decided by the owner. The folder, the remote and the npm name (`assistant-cabinet-coder`) follow it. The older session files and the vendored contract still say `AssistantCabinetVSCode`: same project; the contract copy keeps the old name on purpose until the server project updates it.

## D-002 No merge into `main` until the owner declares the product perfect

25 October 2026, decided by the owner. Work stays on lot branches, each new branch starts from the previous lot branch. No merge into `main` and no pull request is proposed.

## D-003 The practices of `docs/VIBE-CODING-PRACTICES.md` apply

27 October 2026, decided by the owner. The file is copied from the server project and kept current here: a practice that proves wrong is corrected in it the moment it is found.

## D-004 Publisher is `assistantcabinet`

27 October 2026, answer of the owner at the start of Lot X0 (recommended default accepted).

## D-005 Licence is MIT

27 October 2026, answer of the owner at the start of Lot X0 (recommended default accepted). `LICENSE` names Dekpo-Wyna Yologaza (the git user of the repository) as copyright holder; the owner may change the name.

## D-006 Tests use Node's built-in runner

27 October 2026, set by the Lot X0 specification and accepted by the owner. Tests are compiled by `tsc` and run with `node --test "out/test/**/*.test.js"`; no test framework is added, so no dev dependency for it.

## D-007 Dev dependencies and their exact versions

27 October 2026, go-ahead of the owner; versions checked with `npm view` the same day. All pinned exactly in `package.json`, lockfile committed, `.npmrc` sets `ignore-scripts=true` (the only install script in the tree, in `@vscode/vsce-sign`, is therefore never run; `vsce package` does not need it).

| Package           | Version | Licence    |
| ----------------- | ------- | ---------- |
| typescript        | 6.0.3   | Apache-2.0 |
| @types/vscode     | 1.140.0 | MIT        |
| @types/node       | 24.19.2 | MIT        |
| @vscode/vsce      | 4.0.0   | MIT        |
| eslint            | 10.13.0 | MIT        |
| @eslint/js        | 10.0.1  | MIT        |
| typescript-eslint | 8.72.1  | MIT        |
| prettier          | 3.9.10  | MIT        |

Two choices differ from the first proposal made to the owner:

- **TypeScript 6.0.3, not 7.0.2.** `typescript-eslint` 8.72.1 declares the peer range `typescript >=4.8.4 <6.1.0`, so TypeScript 7 cannot be used with the linter. Same licence.
- **`@types/node` 24.19.2, not 26.x.** The owner's Node is 24 (the latest 24 release of the types is used); `engines.node` is `>=22`.

`@types/vscode` is pinned to the same minimum as `engines.vscode` (`^1.140.0`), because `vsce` refuses a `@types/vscode` newer than the engine. The owner's VS Code at the time of Lot X0 is 1.142.0. Lot X0's findings may raise this minimum.

Known and accepted: `npm audit` reports two high-severity advisories in `@azure/msal-node` (through `@azure/identity`, a dependency of `@vscode/vsce` used only to publish to the marketplace). Nothing is published by this programme and the package is a development tool that never ships in the `.vsix`, so no fix is applied; `npm audit fix` would change pinned versions and is not run without the owner.

## D-008 The spike test runs in a separate VS Code profile

27 October 2026, decided by the agent for Lot X0 and reported to the owner. `docs/human-tests/X0-spike.md` opens VS Code with its own `--user-data-dir` and `--extensions-dir`. Reasons: the window starts signed out of GitHub with no Copilot, which is the situation of the intended users; the owner's real settings and extensions cannot change (a hash of the real user settings file before and after is the proof). The remote-window question (h) forces the extension side with the `remote.extensionKind` override instead of building a second package, which approximates a manifest value; the run record says so.

## D-009 Lot X0 verdict: Go with changes

27 October 2026, decided by the owner after the run recorded in `docs/SPIKE-FINDINGS.md` (VS Code 1.143.1 stable, signed out, no Copilot plan, folder trusted). Evidence: the provider's model, the editor's own file tools, an image in a tool result, an attached or pasted image, the shipped agent and the `when` clause all worked without any sign-in. Changes to the plan: a System role is handled by the conversion; a model without tool calling is never shown in the chat; a PDF is text only, so Lot X2b stays necessary; the `model:` string of agent files is tested first in Lot X3; remote windows are retested before the release. Lot X1a starts from `feat/x0-spike`.

## D-010 The extension activates on `onStartupFinished`

27 October 2026, decided by the agent in Lot X1a and reported to the owner, who may reverse it. The Lot X1a text says "activation only when needed (never `*`; commands activate it)". But the status bar item (`Cabinet: connected | off | key needed | unreachable`) must exist before any command is run, so the extension also activates once VS Code has finished starting. It never uses `*`. At that moment it makes one request to the configured (or locally discovered) server and to no other host; with no server configured and none found, it makes no request and the status bar item stays hidden. The manifest test accepts only that one event. The provider's own event is added by Lot X1b.

## D-011 Small additions to the lot's lists

27 October 2026, decided by the agent in Lot X1a and reported to the owner. (1) `src/codes.ts` is a module of its own (machine codes and `CabinetError`), because `transport`, `sse`, `client`, `log` and `messages` all need the codes and none may import another's internals. (2) Three more status-bar states than the four named in the lot, `Cabinet: certificate`, `Cabinet: version` and `Cabinet: error`, because showing a wrong certificate or an interface mismatch as "unreachable" would point the user at the wrong fix. (3) A discovered `server.env` that lacks `SERVER_BIND_ADDRESS` or `SERVER_PORT` uses the server's own defaults (`127.0.0.1`, `8080`, from the server's `docs/CONFIGURATION.md`); a file with none of the five keys is "no settings". (4) The package contents are chosen with the `files` list of `package.json` (compiled sources, `LICENSE`, `README.md`) instead of a `.vscodeignore`, to stay inside the lot's file list. (5) The `.vsix` is built by `npm run package`; `npm run stub` builds first, then starts the stub.

## D-012 The test authority is built with `node:crypto` alone

27 October 2026, decided by the agent in Lot X1a. Node cannot issue certificates and the HTTPS tests must pass on any machine, so `test/support/pki.ts` writes the few X.509 structures it needs (ECDSA P-256, basic constraints, key usage, subject alternative names) by hand and signs them with `crypto.sign`. No OpenSSL, no new dependency; the authority is created in memory at run time and never stored (`*.pem` is ignored by git). The demo (`npm run stub -- --https FOLDER`) writes only the public authority file.

## D-013 The vendored contract is refreshed from the server's copy

28 October 2026, decided by the owner at the start of Lot X1b. The server's Lot 17b (committed on 27 October 2026, late evening) changed `docs/IDE-CONTRACT.md`: `features.image_description` is `true` only when `document_analysis` is also `true`, and a "Clarifications (Lot 17b, D-055)" section details `POST /ide/v1/files/analyze`. The contract guard (`test/guards.test.ts`) compares the two copies when the server repository is next to this one, so it failed in the baseline run (121 passed, 1 failed). The owner asked the agent to copy the server's file over; the copy is byte-identical (`cmp`). Nothing in the chat surface (`/ide/v1/models`, `/ide/v1/chat/completions`) changed, so Lot X1b's code is not affected. This copy changes a file that the lot lists as untouchable, so it goes in a commit of its own.

## D-014 How an editor message becomes a server message

28 October 2026, decided by the agent in Lot X1b, from `docs/IDE-CONTRACT.md` section 3 and the facts of `docs/SPIKE-FINDINGS.md` (b) to (e), which the real run showed to match the lot's description: no difference was found.

- **Roles go by name.** The adapter turns each role number into its name with `LanguageModelChatMessageRole[role]` (`User`, `Assistant`, `System`) and `convert` never sees a number. Any other name is refused before sending. A `System` message becomes a `system` message (its text parts joined with a line break).
- **User messages:** one text part and nothing else is a string; several parts, or an image among them, are a list of parts in the editor's order. A message with no content is skipped. Tool results come first (one `tool` message each), then the text. An `Assistant` message's text parts are joined with nothing between them (they are consecutive pieces of one answer), and its tool calls become `tool_calls` with `JSON.stringify(input)`.
- **Tool results:** the text parts are joined with a line break. An image part (`image/png`, `image/jpeg`, `image/webp`, `image/gif`) cannot ride in a `tool` message, so one `user` message follows all the tool messages, holding for each result a short note naming the tool (only a name with a valid shape, otherwise "a tool") and its images; the `tool` message then says the image is in the next message. A part of another kind (a prompt-tsx part, a data part that is not a supported image) is replaced by a note, never dropped silently.
- **Anything else is refused:** a data part of another mime type or with no bytes, a part of an unknown kind, a tool call in a user message, an image in an assistant or system message. Refusing is safer than dropping: the user is told, and the server sees only what the user sent.
- **Images and vision:** an image (in a message or in a tool result) for a model whose `capabilities.vision` is false is refused before sending. The history is replayed by the editor in every request, so an old image keeps being sent; the server's own refusals (`payload_too_large`, `provider_capability_unsupported`) are shown by their sentences.
- **Request:** `stream: true`, `stream_options.include_usage: true`, `model` = the alias, no `max_tokens`. `temperature`, `top_p` and `stop` only when the editor sent that key with a well-formed value (the real `modelOptions` hold only private `_...` keys). `tools` and `tool_choice` are sent only when at least one tool has a name the server accepts (`^[A-Za-z0-9_.:/-]{1,128}$`); a tool with another name is left out and counted. `Required` becomes `"required"`, which the server accepts and ignores (the README states the limit).
- **Answer:** text deltas at once; tool calls accumulated by `index` and reported when the answer says it is finished or the stream ends; arguments are parsed as a JSON object (empty means `{}`); an unusable call is an error that names the tool only when it is in the request's own list and has a valid shape, and never shows the arguments.

## D-015 The refusals made before sending are `ConvertError`s, not new machine codes

28 October 2026, decided by the agent in Lot X1b. `src/codes.ts` is untouchable in this lot, so the new failures (an unknown role, content that cannot be carried, an image for a model without vision, a tool call without a name, arguments that are not valid) are a `ConvertError` of `convert.ts` with a closed `ConvertReason` (its `message` is the reason, never text). `messages.ts` holds one sentence per reason (`CONVERSION_MESSAGES`, a type that demands one). In the log each reason is written under the nearest existing machine code: `invalid_request` (role, part), `provider_capability_unsupported` (image without vision), `bad_response` (the model's tool call). If a later lot may touch `codes.ts`, these can become extension codes.

## D-016 The provider: cache, coalescing, messages, token estimate

28 October 2026, decided by the agent in Lot X1b, from the facts of `docs/SPIKE-FINDINGS.md` (the list is requested six times in a second, `silent` true).

- **The list:** a cache of 60 seconds with one entry per server address and at most 8 addresses (the oldest is forgotten); concurrent requests for the same address share one request in flight; a failed refresh keeps the last good list; the cache is cleared, and `onDidChangeLanguageModelChatInformation` fired, in `extension.refreshStatus` only (the one place that reacts to the three commands and to the settings); an answer started before such a change is not cached. Surface off, key needed and a version mismatch return no model (and drop the cached list); the administrator sentence is shown once per address and session, and only when the call is not silent.
- **Model information:** `id`, `name` and `family` are the alias, `version` is `"1"`, `detail` is `Assistant Cabinet Coder`, `maxOutputTokens` is the ceiling, `maxInputTokens` is the window minus the ceiling (at least 1; amended by D-023). A server that does not report a window or a ceiling gets 8192 and 2048 tokens, and the tooltip says "assumed". Every model the server lists is listed, even without tool calling (the tooltip says VS Code will not offer it), in the server's order.
- **A stream that stops:** a connection that drops after the answer started is `stream_truncated`, not `unreachable`.
- **Token estimate:** `ceil(characters / ratio)` over text, tool-call names and arguments and tool-result text, plus 1024 per image; the ratio starts at 3.0 (so the estimate errs high), is corrected per model from `usage.prompt_tokens` with a moving average of weight 0.3, clamped to 2.0 and 6.0, in a table of at most 32 models. It never uses the network.
- **Host:** the provider is written against a `Host` interface (resolve the connection, show a message, log, fire the change event) and reports plain parts; `extension.ts` supplies the `Host` and builds the editor's classes, so everything but the adapter is tested without VS Code.

## D-017 Small changes to existing files, forced by the lot's own rules

28 October 2026, decided by the agent in Lot X1b and reported to the owner. (1) `src/messages.ts` is "additions only", but its Test Connection note said "(measured by the spike)" and the lot requires that no file outside the frozen records mentions the removed probe: the words became "(measured on that version)"; the test of that note matches the sentence before the brackets and still passes. (2) In `test/manifest.test.ts`, besides the two named edits (the version, the assertion that the provider contribution is absent), the title of that test said "no provider contribution yet" and was changed to "no tool or agent contribution yet", because the title would be false. (3) The new test helpers are in new files (`test/support/editor.ts`, `fake-host.ts`, `fake-server.ts`); the existing support files are unchanged.

## D-018 Discovery targets the loopback in plain HTTP unless the server listens on a wildcard with HTTPS

18 November 2026, decided by the agent in Lot X1c from the lot file, the server's decision D-074 (its Lot 27) and its handoff note `docs/handoffs/CODER-EXTENSION.md` section 2; the owner agreed to the lot on 18 November 2026. Since D-074 the gateway always listens on `http://127.0.0.1:<SERVER_PORT>` and adds `SERVER_BIND_ADDRESS` only while that address exists on the machine; HTTPS applies to the network address only, except for `0.0.0.0`, where one listener speaks HTTPS everywhere; 127.0.0.1 is not among the certificate names. The address can also change while the server runs (D-081, `cabinet config address`). The older rule used the network address with the configured scheme, which fails as soon as that address disappears (on the owner's Mac: `http://192.168.75.1:1975`).

- **A specific bind address** (IPv4, IPv6 or a host name): the target is `http://127.0.0.1:<port>`, whatever `TLS_MODE` says.
- **A wildcard** (`0.0.0.0`, `::`): unchanged, plain HTTP on `127.0.0.1`, or with TLS on HTTPS on the first certificate name (no target when there is none).
- **The authority file** is attached to an HTTPS target only (the `caFile` setting, else the installation's `ca.pem`); a plain-HTTP loopback target gets none. `transport` already reads it for HTTPS only, so this changes no connection, only what `Target.caFile` says.
- A configured `assistantCabinetCoder.serverUrl` still wins over discovery.
- `server.env` is read again at every discovery: `extension.resolve` calls `discoverServer` at start, at each status refresh, at each command and for each model list or chat request, with no cache (checked in `src/extension.ts`, lines 68 to 77; a test in `test/discovery-loopback.test.ts` proves the re-read).

Existing tests changed, as named exceptions of the lot: in `test/discovery.test.ts` the specific-address expectations (the title "uses a specific bind address as it is" became "uses the loopback for a specific bind address", because it would be false), the port-80 case and the Windows installation outcome. Two more, outside the lot's list, approved by the owner on 18 November 2026 when asked: "brackets an IPv6 address" (`::1` now gives the loopback; title changed to "uses the loopback for an IPv6 bind address"; the brackets stay tested with an IPv6 certificate name under a wildcard in the new file), and "lets the caFile setting win over the default" (its input became a wildcard with HTTPS, where the authority file applies).

## D-019 The owner works on a Mac: commands for the owner are POSIX shell commands, zsh on macOS

18 November 2026, owner's agreement to Lot X1c. The owner's machine is a Mac since 6 November 2026. `AGENTS.md` ("Terminal") and `docs/HUMAN-TESTS-PROTOCOL.md` (the rule that was "Git Bash only") now say: commands written for the owner are POSIX shell commands; on macOS they run in Terminal (zsh) with `/Users/...` paths; on Windows they stay Git Bash with `/c/Users/...` paths; no PowerShell or `cmd` except a Windows-only step that Git Bash cannot do. Frozen records keep the commands they were played with.

## D-020 The editor surface of the owner's Mac server stays on

19 November 2026, owner's decision at the end of the X1b and X1c human test. `IDE_ENABLED=on` stays set on the Mac's server (package 0.1.11, `AUTH_MODE=off`), so the next lots' real tests can use it without a server step. The owner was told that while it is on, anyone who reaches port 1975 on the network can use the editor surface without a key. Turning it off is the owner's step (`sudo cabinet config set IDE_ENABLED=off`, then `sudo cabinet restart`).

## D-021 The session prompts stay tracked

19 November 2026, owner's decision, ending the temporary arrangement of 30 October 2026. `docs/SESSION/` (the lot prompts, `COMMON-RULES.md`, `PLAN-EXTENSION.md`) stays tracked by git, so the plan travels with the branch. `.gitignore` no longer carries the TEMPORARY comment; it keeps ignoring loose `docs/SESSION-*.md` files at the top of `docs/`. `docs/HANDOVER.md` was deleted: the work has resumed and the X1b run record is written. The line of `AGENTS.md` that listed session prompts among local-only files now says they are tracked.

## D-022 A short Lot X1d comes before Lot X2a: the input budget for Agent mode

19 November 2026, owner's decision after Part 5 of the human test. On VS Code 1.147.0 Agent mode refused the Mac's `qwen2.5-coder:14b` before sending anything ("static system messages and tool definitions exceed this model's context budget"). Every model of that server has a window of at most 32768 tokens, and the extension reports `maxInputTokens` as the window minus the ceiling (16384 for those models, decision D-016), with an estimate that errs high (3 characters per token before calibration). Lot X1d measures what the editor counts and needs, and adjusts how the input budget and the estimate are reported, with a real Agent turn on the Mac's server as its proof. Lot X2a then starts from the X1d branch.

## D-023 The input budget keeps an eighth of the window for the answer (amends D-016)

19 November 2026, owner's choice of option (a-prime) after Part A of Lot X1d. `maxInputTokens` is the window minus a reserve for the answer: an eighth of the window, at least 2048 tokens, never more than the output ceiling, and the result at least 1 (`toModelEntry` in `src/provider.ts`). `maxOutputTokens` stays the ceiling and the token estimate is unchanged (ratio 3.0 at the start, same calibration). A 32768-token model with a 16384 ceiling goes from 16384 to 28672 input tokens; 131072 with 16384 and the fallback 8192 with 2048 keep their old values (114688 and 6144).

Evidence, measured on VS Code 1.147.0 (macOS, signed out) with the stub's new mode `small-model` and a count-only local build that was never committed:

- The editor **never called `provideTokenCount`** in five turns (Agent and Plan, refused and accepted alike). Its new agent harness (the "new Copilot experience" banner; the refusal text is in the native runtime of the bundled Copilot SDK, which counts tokens itself) compares its own count of the system message and tool definitions with `maxInputTokens`. So a higher ratio (option b) has no effect on the refusal.
- An Agent turn sends a system message of 23647 characters and 59 tools whose JSON is 76601 characters (Plan: 61 tools, 78875 characters).
- With probe models of the same 32768 shape: 16384 and 24576 input tokens were refused and 28672 started, in Agent; 28672 also started in Plan. The threshold lies between 24576 and 28672, so option (a) of the lot file (a quarter of the window) was not enough.

Accepted costs, told to the owner: the model has only a few thousand tokens left for its answer inside a 32768 window; more tools (an MCP server, another extension, the tools of Lots X2a and X2b) can bring the refusal back, because the margin above the threshold is unknown and small. Rejected: (a) a quarter, refused; (b) and (c), no effect; a sixteenth (30720), more margin, but the editor would let a conversation grow to the edge of the window, where the server's runtime silently drops the oldest messages. Option (d) is the long-term answer: D-024.

The stub's new model is served in a new mode, not in the default list, because nine existing tests count exactly three models (agent's choice within the lot, reported to the owner).

## D-024 Real coding use means a dedicated server with large windows and large code models

19 November 2026, decided by the owner when choosing D-023. The developers who will code with this solution do not use the desktop application at the same time, so the extension's real tests are to be judged in real conditions of use, not in the shared configuration of the owner's Mac. A 32768-token window is a floor that Agent mode just fits on VS Code 1.147.0 (D-023), not the target: the comfortable answer is option (d), larger windows on the server (`cabinet models context`, 65536 tokens or more), with much larger code models, for example `devstral-2` (123B, licence given by the owner as a modified MIT licence, `https://ollama.com/library/devstral-2`). This is a particular use case of the solution: a server dedicated to coding.

Consequences for the next lots:

- The extension needs no change for larger windows: the rule of D-023 gives 57344 input tokens for 65536 and 114688 for 131072.
- When the owner's server offers a code model with a window of 65536 tokens or more, a lot's real test uses it for Agent and Plan, besides a 32768-token model, which stays the minimum case.
- Choosing, pulling and sizing such a model (its own maximum window, its memory, its licence terms) is done in the server project by the owner; nothing is changed from here (COMMON-RULES section 7). While the test server is the owner's shared Mac, the warnings about the desktop application still apply.

Measured on 20 November 2026 (human test X1d, Part 2b, VS Code 1.147.0, the owner's Mac, `devstral-2` served by the owner with a window of 65536 and a ceiling of 16384, extension 0.2.2): the picker showed 74K (57344 + 16384); an Agent turn created `hello.txt` (one tool call, then a final answer) and a Plan turn answered, with no refusal from the editor or the server. The real tokenizer counted 21597 prompt tokens for the Agent request (about 4.7 characters per token for the editor's roughly 101000 characters) and 23747 for Plan. The first request of each chat took 219 s (Agent) and 201 s (Plan); the second Agent request, with the same prompt start, took 6 s. So with this model on this machine the first turn of a chat costs three to four minutes, and later turns of the same chat are quick. The owner found it slow and is trying `gpt-oss:120b` next; the extension needs no change for either.

## D-025 The provider remembers a refusal that retrying cannot fix; the overflow sentence shows the server's numbers

21 November 2026, owner's choices in Lot X1e: the lot as proposed (Part A measures first), the numbers in the overflow sentence (which changes `src/client.ts` and `src/codes.ts`), and, after Part A, option A (the memory of refusals). Asked for by the server project's prompt `docs/handoffs/CODER-PROMPT-X1e-refusals-and-stops.md` (server decision D-095).

Evidence, measured on VS Code 1.147.0 (macOS, signed out) with the stub's new scenario `refuse` and a count-only build that rethrew each refusal as one of eight kinds and was never committed (the stub's console counted the requests):

- **Every kind was retried five times**, 6 identical requests each, in Agent (59 tools): a plain `Error`, `vscode.LanguageModelError.NoPermissions`, `.Blocked` and `.NotFound`, an `Error` carrying a `code`, a `cause`, or a `status` of 400, and `vscode.CancellationError` (which also replaced the extension's sentence with "Canceled"). The plain `Error` gave 6 requests in Ask (7 tools) and in Plan (8 tools when `/plan` was typed in an Ask chat) as well. The retries came after about 0.5, 0.8, 1.6, 3.3 and 8 seconds, about 15 seconds in all, always framed "Failed to get response from the AI model; retried 5 times ... Last error: 502". Read in the installed bundle, not measured: the retry text lives in the native runtime of the bundled Copilot SDK. So no error kind stops the retries, and no HTTP status of the server would either: the editor sees only what the extension throws.
- **The stop button never cancelled the request**: the stub's `long` answer (60 s) ran to its end in Agent (59 tools) and in Plan (61 tools), on the first and on the second turn of a chat (`ms` about 60260, no `code=cancelled`), although the words stopped on screen. Lesson 13 had seen it in Ask only.

What was built:

- **The memory** (`ChatProvider` in `src/provider.ts`): when the server refuses a request for a reason that sending it again cannot fix (`isFinalRefusal`: `context_too_large`, `payload_too_large`, `key_needed`, `model_alias_not_allowed`, `model_not_permitted`, `provider_capability_unsupported`, `invalid_request`, the extension's own `timeout`, and `provider_error` with status 504, the runtime's timeout), the provider keeps a SHA-256 digest of the server address and the request body (`requestFingerprint` in `src/client.ts`), the code, the status and the overflow numbers, for 30 seconds, at most 16 entries, the oldest forgotten first, in memory only. An identical request within that time is refused again at once without a call; its log line has the code and no status. `invalidate` (a changed address, key or authority) clears it. `server_busy`, `provider_unreachable`, `rate_limited`, `empty_answer` and `provider_error` 502 are not remembered: they may succeed a few seconds later, so the editor's retries still reach the server. The editor still shows its "retried 5 times" frame; the server receives the request once instead of six times, which matters for a timeout (one wait of up to `IDE_REQUEST_TIMEOUT_SECONDS` instead of six) on the editor door's single slot.
- **The failure stays a plain `Error`**: no other kind changes the retries, and `CancellationError` loses the sentence.
- **The overflow sentence** (`describeOverflow` in `src/messages.ts`): with `estimated_tokens` and `context_window`, "the server estimates about N tokens for a window of M tokens", the advice of the old sentence, and the administrator's command `cabinet models context <model> <tokens>` (with sudo on macOS); with `chars` and `limit`, the characters against the limit and `IDE_MAX_CONTEXT_CHARS`. Only positive integers are kept (`overflowFrom` in `src/client.ts`, carried by `CabinetError.overflow`); without them the old sentence is used. The estimate is the server's (2 characters per token, about 2.3 times the real count of the editor's Agent request), so the sentence says "estimates", never a count.
- **The stub** learned the scenario `refuse` (`[stub:refuse:<code>]`, statuses in `REFUSAL_STATUS`) and an `onChat` option, used by `npm run stub` to print one line per request and per answer's end (counts and the stub's own names only).

Two choices of the agent within the lot: (1) `requestFingerprint` lives in `client`, not in `provider`, because the guard of `test/provider-guards.test.ts` keeps `provider` free of `node:` imports, and that test is not edited; (2) 30 seconds, not the "about a minute" of the lot file: twice the measured 15 seconds of retries, while a **Try Again** clicked after an administrator's change is not answered from memory for long.

Nothing changes on the server side: the contract needs no new code or status (a message for the server project's chat was given to the owner the same day; the owner carries it).

## D-026 The extension gets its own chat panel; the editor's chat is no longer built on

23 November 2026, decided by the owner, who asked whether living inside the editor's chat was the right approach, given that extensions built for local models (Cline, Roo Code, Continue) and Claude Code each have their own panel.

Reason: every serious problem met since Lot X1b comes from the editor's chat harness (the bundled Copilot agent), and none can be fixed from the extension:

- **The prompt is the editor's.** Agent mode sends 59 tools, about 101 000 characters, before the user's first word: 21 597 real prompt tokens on `devstral-2` (D-024). That is two thirds of a 32768-token window, the reason the server's guard refuses Agent below about 51 000 tokens of window, and most of the three to four minutes of a first turn.
- **The retries are the editor's.** Every failure is retried five times whatever the extension throws (D-025). The memory of refusals hides the extra requests from the server; it does not remove the retries or the frame.
- **The stop button never reaches the extension** (D-025), so a stopped answer keeps the server's single editor slot until it ends.
- **The surface moves with every release** (tool names changed between 1.143 and 1.147; no image can be attached while signed out, lesson 12), and the editor keeps offering a sign-in.

What the owner chose (option B of the report of that day):

- **Lot X1e is closed without its human test.** Its code (the memory of refusals, the overflow numbers, the stub's `refuse` scenario) is kept on its branch as built and unit-tested (285 tests), with the measures of D-025, which are the evidence for this decision. `docs/human-tests/X1e-refusals-and-stops.md` was not played; its run record says so. Package 0.2.3 is not installed anywhere outside the throw-away profile, which was deleted.
- **The provider in the editor's chat is frozen** at 0.2.3: no new lot builds on it. Whether it stays in the package is decided at the end of the panel's first lots.
- **Lots X2a, X2b, X3 and X4 are paused.** Their goals (images, documents, the server's agent catalogue, the release) are planned again on the panel once its first lots have run.
- **The next lots are P0a and P0b**: a panel of the extension's own (a webview view, placed in the editor's right side bar when the manifest allows it), its own agent loop against the same `POST /ide/v1/chat/completions`, a small set of workspace tools chosen for local models, a real stop that closes the request, no hidden retry. P0a builds the panel and a plain chat and measures placement, stop and first-turn time; P0b adds the tools, the agent loop and approved edits and measures what local models do with them. The owner gives a verdict (_Go_, _Go with changes_, _Stop_) after P0b.
- What is kept as is: every module that speaks to the server (`codes`, `platform`, `discovery`, `transport`, `sse`, `client`, `keys`, `log`, `messages`) and its tests.

Facts read, not measured, on 23 November 2026: the installed VS Code 1.147.0 registers view containers contributed under `contributes.viewsContainers.secondarySidebar` (beside `activitybar` and `panel`) in its manifest schema, with no proposed-API gate seen around it. The contract (`docs/IDE-CONTRACT.md` section 3) already carries everything an agent loop needs (`tools`, `tool_calls`, streamed tool calls, `usage`); it does not say whether the server stops the runtime's generation when the client closes a streamed request. That question was given to the owner for the server project's chat the same day.

## D-027 The chat panel: right side bar, the provider kept, conversations saved on disk

23 November 2026, the owner's answers to the three questions of Lot P0a, and to the questions they raised.

1. **Placement**: the editor's right side bar (`contributes.viewsContainers.secondarySidebar`, container `assistantCabinetCoder`, view `assistantCabinetCoder.chat` named **Chat**, monochrome icon `images/panel.svg`). Read, not measured: the schema of the installed VS Code 1.147.0 bundle lists `secondarySidebar` beside `activitybar` and `panel` for view containers. If it does not show there, the human test says how to drag it.
2. **The provider in the editor's chat stays registered, unchanged**, in 0.3.0, until the owner's verdict after P0b.
3. **Conversations are saved on disk**, against the lot file's recommendation (memory only). The owner's reason, in substance: this extension is a professional tool for developers who vibe-code with a local model and must be as reliable as Claude's own extension; conversations are precious and losing them at every reload is not acceptable; its users accept that code and model exchanges are kept on their machine. The desktop application (documents, spreadsheets) is a different product with a different approach to local AI, and its privacy defaults must not be carried over here. Then, asked how:
   - **Where**: in the private storage VS Code gives the extension for the workspace (`ExtensionContext.storageUri`, outside the project folder, so nothing can reach git by mistake), sub-folder `conversations`; a window with no folder uses `globalStorageUri/no-folder/conversations`. The chosen model is remembered in the workspace state (`assistantCabinetCoder.panelModel`).
   - **How much in P0a**: everything: the last conversation comes back after a reload, **New**, the **History** list to reopen one, and **Delete** after a confirmation.
   - **The rules change**: `AGENTS.md` and `docs/SESSION/COMMON-RULES.md` now say that the panel's conversations are the one thing the extension writes, on the user's machine, and that the log and error messages still hold no content. No telemetry, the key only in the secret store, nothing sent to another host: unchanged.
   - **The guard**: `test/guards.test.ts` forbade any file-writing call in `src/`. With the owner's permission it has one named exception, `src/store.ts`, and `test/panel-guards.test.ts` and `test/store.test.ts` prove that this module is the only writer and writes only inside the folder it is given (a checked id, never a path from outside).

Also decided that day: the vendored `docs/IDE-CONTRACT.md` was copied again from the server's `develop` (commit `c6b5f51`, server decision D-100: a client that closes the request ends it at every stage, the slot freed at once), because the baseline of P0a was red on the contract guard (284 of 285, lesson 7); after the copy the baseline was 285 of 285. And the panel's sentence after a stop **before the first word** is neutral (the owner's choice): it says that an older server may finish reading the request before it takes the next one, because whether the Mac's installed server already has D-100 is for the human test to show.

## D-028 Choices of the agent within Lot P0a

23 November 2026.

- **Modules.** Besides the five the lot named (`protocol`, `render`, `conversation`, `chat`, `panel`), the saved conversations and the testable page needed four more, one job each: `history` (the file format, pure, strict when reading back), `store` (the only writer: atomic writes, an index that is only a cache), `session` (the panel's logic against an injected host, tested without the editor) and `page` (the HTML and its Content Security Policy, pure apart from the nonce, so the policy is tested).
- **Files on disk.** One JSON file per conversation, `<id>.json` (id: the time in base 36 and eight random hexadecimal digits), and `index.json` (titles and dates). A write goes to a temporary file, is flushed to the disk, then renamed over the old file; writes to one file are queued in the order they were asked for. The index is rebuilt from the files whenever it disagrees with them. Folder `0700`, files `0600`. A file that cannot be read is never rewritten or removed; it is listed without a title. A format number (1) lets a later version change the format; a newer file is reported unreadable, not damaged.
- **When it saves.** When a message is sent (the answer to come is saved as open), every 2 seconds while words arrive, and when the answer ends. An answer still open when the file is read again was cut off by a closed window and is shown as interrupted. Opening or deleting a conversation first waits for the saves already on their way (found by the tests, lesson 24).
- **The webview holds nothing.** It has no sentence of its own (every label comes from `messages.ts`), keeps no state (no `setState`, no storage), and is redrawn from the extension when it is shown again. The text being typed is kept by the extension in memory only and put back in the input when the view is redrawn; it is never saved.
- **While a request is open** the model, **New**, **History** entries and **Delete** are disabled; the input stays usable for the next message.
- **The log** gained `first_ms` (the time to the first event of the answer, for the human test's time to the first word), `call=webview dropped=1` (a message from the webview that was not valid) and `call=store detail=<Node error code>` (a failed disk operation): numbers and codes only.
- **The stub** gained the scenario `markup` (headings, lists, code blocks and hostile markup, sent in pieces of seven characters that cut through the markers).
- **The model list** is read when the panel is first shown and whenever the status bar refreshes (a changed address, key or authority): one line in `extension.ts`'s `refreshStatus` besides the registration.

## D-029 The panel's look follows the usual coding-assistant panels

23 November 2026, after Part 1 of the human test of Lot P0a, at the owner's request ("as close as possible to the Claude Code extension", with VS Code's own focus colours). The behaviour measured by the run is unchanged; only the layout and the words on screen changed.

- **Header:** the open conversation's title on the left; on the right two icons, a plus (new conversation) and a clock (saved conversations, which becomes an arrow back while the list is shown). The owner validated keeping these at the top.
- **Composer:** one rounded frame whose border takes the focus colour; inside it the input, which starts on **one line** and grows with its text up to 40 % of the panel's height; a thin line; then the **model list** on the left and the send button on the right, an **arrow up**, a **square** while a request is open.
- **Icons rather than words** on every button (fewer texts to translate, a sober panel). Each icon keeps its label as tooltip and `aria-label`, for the mouse and for screen readers. The six icons are drawn for this extension as plain SVG paths in `page.ts`, inside a hidden element the script copies: no icon font or package (no new dependency), no file, no address, and the stylesheet still has no `url(`.
- **The phase** (**Reading the request** or **Answering**, with its seconds) is drawn inside the answer that is coming, with a pulsing dot, where the eyes are; the owner had not noticed it on the line above the input during Part 3.
- **Fewer sentences:** the explanation shown in an empty conversation and the one above the saved conversations are gone (the README says where conversations are kept); the labels **You** and the model's name above each turn are gone too: the user's messages sit in a framed box, the answers are plain text, and the model's name is the answer's tooltip. The input's placeholder is **Ask the model**.
- **The model list at start:** when the webview opens while the panel's own refresh is on its way, it waits for that one instead of starting another. The visual check showed that this was not the cause of the three `call=models` lines at the same moment seen in the run: they are the status bar's check, the panel's list and the editor-chat provider's list, three readers asking at start. That stays as it is in 0.3.0 (a few milliseconds on the loopback, and the provider is frozen by D-026); sharing one answer between the status bar and the panel is left to Lot P0b.

## D-030 Choices of the agent within Lot P0b

23 November 2026, the design of the lot file applied as written; what it left open, and where the code or the existing guards decided, is recorded here.

- **Modules.** `agent` (the loop, types only imported, so `messages` can name `MAX_STEPS` = 12 without a cycle), `tools` (the system prompt, the four definitions, every text the model reads, the argument check and the runners) and `workspace` (the safety rules and the read-only file system). All three are pure apart from `workspace.nodeWorkspaceFs`.
- **Reading the streamed calls in `chat`, not with `convert.ResponseReader`.** The lot asked to reuse the provider's reader. Two facts prevented it: the existing guard of `test/panel-guards.test.ts` forbids `chat.ts` to import `./convert` (the provider is frozen), and `ResponseReader` throws on malformed arguments, which the lot wants returned to the model as a result. So `chat` joins the pieces by index itself (`ToolCallCollector`, about thirty lines), and `tools` reuses `convert.parseArguments` to parse them.
- **The editor side of the tools lives in `extension.ts`** (`editorWorkspace`: trust, folders, the read-only file system, the diff view through a `TextDocumentContentProvider`, `WorkspaceEdit`). The existing guard forbids `panel.ts` to name the workspace folders or `workspace.fs` (it protects the store's folder), and only `extension.ts` and `panel.ts` may import the editor; `extension` builds the object and `panel` passes it to `session`.
- **Accept** applies the change only when the document has no unsaved change and its text is still the one the proposal was computed from (otherwise the model reads why and nothing is touched); `WorkspaceEdit` replaces the passage (or `createFile` creates a missing file), the document is saved, so that the next read sees it, and shown, so that **Undo** is one key away. The diff view (`vscode.diff`, the file on the left, a read-only virtual document on the right) opens by itself when a change is proposed and closes after the decision. **Stop** while a change waits rejects it (nothing applied); a click on Accept already applying finishes first.
- **The tools are offered** only when the window is trusted, a folder on the disk is open and the chosen model reports tool calling (`capabilities.tools`); otherwise the request is exactly P0a's plain chat (no system prompt, no tools) and a line above the input says why. Relative paths are resolved against the first workspace folder; an absolute path inside any folder is accepted.
- **Limits.** `read_file` 400 lines and 40 000 characters per call, a file over 1 000 000 bytes or with a NUL byte or invalid UTF-8 refused; `list_files` 200 entries, `.git` and `node_modules` skipped; `search_text` 50 lines, 2000 files, case ignored unless the query holds a capital letter, symbolic links not followed. A missing path outside the folders gets the same refusal as an existing one.
- **The saved format 2** adds `steps` (the text before each step's calls, the calls with their arguments, result, status and note) and `stepLimit` to an answer; format 1 is still read; the index keeps its own format 1 (`INDEX_FORMAT`), because an existing test pins that the index refuses format 2. The steps of earlier answers are sent again with the next message, so the model knows what it already read.
- **The log.** Each chat line of the loop carries `step=` and, when the answer held calls, `tool_calls=` and `tools=` (the four names, `other` for any other); each tool call gets one line `call=tool` with `tool=`, `outcome=` (`done`, `failed`, `accepted`, `rejected`, `stopped`) and `reason=` (a closed list). Arguments, paths, results and names a model invents never reach it.
- **Icons.** The eight new icons (read, list, search, edit, tool, accept, reject, diff) are drawn in a second hidden element, `#tool-icons` (`page.TOOL_ICONS`), not added to `page.ICONS`: the existing test pins the six icons of `#icons`.
- **The model list is shared** between the status bar and the panel: `refreshStatus` sends one request and hands the same promise to `session.refreshModels`. The frozen provider still asks for its own list.
- **The stub** gained `agent-steps`, `agent-edit`, `agent-loop` (option `loopStepMs`) and `agent-bad-args`, whose markers may name a path with slashes.

## D-031 The owner's verdict after Lot P0b, and the choice of the code models

23 November 2026, after the human test of Lot P0b (run record of `docs/human-tests/P0b-panel-agent.md`). The measures: a task's first request is 585 to 679 prompt tokens (against 21 597 for the editor's Agent request); `gpt-oss:20b` did the three tasks right with every tool call valid, in 1.8 to 12.3 seconds of model time; `qwen2.5-coder:14b` wrote every tool call as plain text and never called a tool.

1. **The panel: Go with changes.** The next lot (P1) finishes it: the defects seen in the run (Markdown tables not drawn, the target `.` of **List** mistaken for the separator, an answer in another language than the message), the copy button on code blocks, and what the server's D-101 makes possible (see D-032).
2. **The provider in the editor's chat is removed** in Lot P1, with its modules, tests, manifest contribution and documentation (decision D-026 had frozen it until this verdict).
3. **The plain-text tool calls** (`qwen2.5-coder`) are first seen with the server: its Lot 46 studies them with the P0b measures; the extension does not parse a call written as text before that answer. Meanwhile `gpt-oss` is the model advised for the agent.
4. **The order of the next lots:** P1 (finishing the panel), then documents and images, then the server's agent catalogue, then the release.
5. **The code models are chosen, not all offered** (the owner's principle): the product proposes a short range of code models that were tested and tuned through the panel, from small to medium to very large, so that a developer picks one that fits their machine; it does not expose the whole catalogue of the server. A model enters the range only after it passed the panel's three tasks (read, search, edit with approval) with valid tool calls; `qwen2.5-coder:14b` does not pass today. The measures of the range are done with the server project (its Lot 46 and after) and recorded on both sides.

## D-032 The server's D-101 is recorded, and the two projects coordinate through handoff files

23 November 2026. The server built what the extension asked the same day (server D-101, Lot 45, `develop` at `969d047`): the guard's ratio `IDE_OVERFLOW_CHARS_PER_TOKEN` (default 2, the tools' JSON counted, now written in the contract), `features.stop_at_every_stage` (always `true`) and `data[].max_context_window` in `GET /ide/v1/models`; `ide_api` stays 1 and no error code is added. They reach a machine only with the server's packages of its Lot 46 (Mac 0.1.14, Windows MSI 0.1.36), which also carry D-100. Until then the extension treats a missing flag as "not known" and a missing field as `null`.

- The vendored `docs/IDE-CONTRACT.md` was copied from the server's `develop` (checked identical with `cmp`; the contract guard passes, 474 tests), in a commit of its own (lesson 7).
- **Coordination (the owner's wish: few server packages, each with as much as possible, and the owner kept informed):** each project writes what the other needs in a tracked handoff file of its own and reads the other's read-only: the server in its `docs/handoffs/CODER-EXTENSION.md`, the extension in `docs/handoffs/SERVER.md` (new). Every extension lot that needs something from the server says so there before the server plans its next package, so that one package per platform carries everything; the owner carries a one-line message between the two chats.

## D-033 Branches: `main` for validated releases, `develop` for validated lots

23 November 2026, decided by the owner after pushing Lot P0b. It replaces the rule of 25 October 2026 ("one branch per lot from the previous lot's branch, nothing for `main`").

- `main` holds what is tested and validated as a version. It is created from `docs/setup` and receives Lot P0b, the first validated version of the panel with its agent (0.4.0), by `git merge --no-ff feat/p0b-panel-agent`. It becomes the repository's default branch on GitHub.
- `develop` is created from `main` and gathers the validated lots between two versions.
- Each lot has its own branch `feat/<lot>`, created from `develop`. Once its human test passed and the owner validated it, it is merged into `develop` with `--no-ff`.
- When the owner judges a version good enough, `develop` is merged into `main`.
- Git stays owner-only: the agent gives every command, including the merges, and the owner runs them. No AI attribution anywhere, merge messages included. No pull request.
- The old branches stay on the remote as records. `docs/setup` stays as it is.

## D-034 Choices within Lot P1 (the panel finished, the editor-chat provider removed)

23 November 2026. The lot file applied as written; what it left open, and where the code or the existing tests decided, is recorded here.

- **What went with the provider.** `src/provider.ts`, `src/convert.ts`, `src/tokens.ts`, their tests (`provider`, `provider-budget`, `provider-refusals`, `provider-leak`, `provider-guards`, `convert`, `tokens`), `test/fixtures/convert/`, `test/support/fake-host.ts` and `test/support/editor.ts`; the manifest's `languageModelChatProviders`; in `extension.ts` the registration, the `Host`, the conversion of the editor's parts and the vendor; in `messages.ts` `CONVERSION_NOTES`, `CONVERSION_MESSAGES`, `describeConversionFailure`, `describeModelTooltip`, `UI.providerDetail` and `UI.providerMismatch`; in `client.ts` `requestFingerprint` (only the provider's memory of refusals used it; the lot allowed `client.ts` by addition, but the rule of no dead code decided). The README's sections on the editor's chat and `docs/ARCHITECTURE.md`'s provider sections are gone. Kept: the stub's `small-model` mode and `test/stub-small-model.test.ts` (they test the stub, which only grows), the guard of `test/panel-guards.test.ts` that `chat.ts` does not import the three removed modules (an existing test, now true by construction), and the note of **Test Connection** about a model without tool calling on VS Code 1.143.1 (an existing test pins its words; it describes the editor's chat and is for the owner to drop in a later lot).
- **The build cleans `out/` first** (`npm run build` removes it with `node:fs` before `tsc`). `tsc` never deletes the output of a removed source, so the old compiled tests would have kept running and the package (`files`: `out/src/**/*.js`) would have shipped `provider.js`. A manifest test pins the script.
- **`parseArguments` moved into `tools`** and no longer throws: it returns the object, `{}` for a blank text, or `undefined`; its tests moved to `test/tools-arguments.test.ts`.
- **Named exceptions** (existing tests edited): `test/manifest.test.ts` (version 0.5.0, and the checks of the deleted `test/provider-guards.test.ts` that outlive the provider: the README names the package file, the only activation event, no model provider in the manifest or the sources, the removed probe) and `test/tools.test.ts` (`SYSTEM_PROMPT_CHARS` 500 to 528), as the lot named them; then two more that the lot file had not foreseen, approved by the owner during the lot (lesson 30): `test/session-agent.test.ts` (the **List** line of the folder expected `.`, now the test folder's name) and `test/render.test.ts` (its shape helper gained a branch for the new `table` block, so that it compiles; nothing it checked was removed).
- **Tables** follow the usual Markdown rule: a row with at least one pipe, directly followed by a separator row of the same number of cells (dashes, an optional colon at either end for the alignment), then body rows while lines hold a pipe; a blank line or a line without a pipe ends it. A table may follow a paragraph line directly. A header wider than 32 columns (`MAX_TABLE_COLUMNS`) is not a table. A short row is padded; the cells beyond the header are joined into the last cell, so no text is lost (the usual renderers drop them). A pipe after a backslash is text.
- **The copy icon** sits in a bar at the top of every code block, with the language on the left. The click posts the turn's index and the block's rank among that answer's code blocks (the steps' text first, then the final text, as both the webview and `session.codeBlocksOf` count them), each a whole number up to `MAX_COPY_INDEX` (100 000); the extension copies its own text through `vscode.env.clipboard.writeText` in `panel`. The icon is a third set, `page.CODE_ICONS` (`#code-icons`), because the tests pin the names of the other two; for 1.5 seconds after a click the button shows the tools' check mark with the tooltip **Copied**. A copy writes no log line.
- **The List line of the folder itself** (`list_files` with no path, `.`, `./` or `.\`) shows the first workspace folder's name, which relative paths start from, or **the project folder** when no folder is known (a conversation reopened without one). Only that tool's target changes; the log is unchanged.
- **The system prompt** (528 characters): "Answer in the language of the user's message, briefly." became "Keep answers brief." and, last and alone, "Write every answer in the language of the user's last message."
- **Server D-101 in the model list.** The lot said "a missing flag is not known, a missing field is `null`". Existing tests compare the parsed `features` and model entries field by field, so the two new fields exist only when the server sends them: `features.stopAtEveryStage` (a boolean; absent means not known) and `maxContextWindow` (a positive number, or `null` when the server sent `null` or something unreadable; absent when the server does not send the field, read as `?? null`). The session keeps them from its last model list. The note after a stop **before the first word** is the plain **Stopped.** when the current list says `stop_at_every_stage: true`; it is decided when the turn is drawn, not saved with the turn. The window-overflow sentence, when the list gives the model's maximum, names the alias and says up to how many tokens the window can be raised; when the maximum is not above the window it says the window is already the maximum (an addition to the lot: the raise sentence would be false there). Without a maximum the sentence is unchanged.
- **The stub** gained the scenario `table` (`TABLE_TEXT`) and the mode `newer-server` (`features.stop_at_every_stage` true, `max_context_window` per model, `STUB_MAX_CONTEXT_WINDOWS`).
- **Identifiers removed from the tables** of `AGENTS.md` and `docs/SESSION/COMMON-RULES.md`: the provider's `vendor`, the editor-chat tool names `cabinet_read_document` and `cabinet_view_image`, and the context keys (never used by any code). The synced agent files and the commands `syncAgents` and `removeSyncedAgents`, planned for the paused X3, stay until the agent catalogue's lot decides.

## D-035 The server's D-120 (two families of models) and what the panel does with it

29 November 2026, decided by the owner after reading the server's D-120 (`git -C ../AssistantCabinetServer show develop:docs/DECISIONS.md`, merged at `dd96438`) and its prompt `docs/handoffs/CODER-PROMPT-D120-code-models-direction.md`, written in answer to `docs/handoffs/SERVER.md` section 4.

What the server decided (D-120), as it binds the extension: the server's catalogue `cabinet-*` is for the desktop application only and is never offered in the editor, unless the server one day qualifies one for coding; a code model is never offered to the desktop; the separation is made by the server at install time and its editor door stops listing `cabinet-*` aliases (server Lot 46, reaching the Mac with package 0.1.15); the tested code models will carry names of the server's own with a prefix that is not `cabinet-` (for example `coder-medium`), and the way the panel recognises that range (an additive field of `GET /ide/v1/models`, or the prefix) is designed by server Lot 46; a model from Ollama's library keeps its name and is installed freely with `sudo cabinet models pull <tag>`; the gateway never converts a tool call written as plain text; the warning below a window is dropped and the guard's default ratio stays 2; the Windows packages that carry D-100 and D-101 are MSI 0.1.42 and later.

The owner's choices for the extension:

1. **The panel hides every alias whose name starts with `cabinet-`**, unless the server marks it as fit for coding (the field server Lot 46 designs). Built in Lot P4a, with the tested range listed first; until then the Mac lists no such alias.
2. **Plain-text tool calls (the Qwen coders): the extension waits for the server's finding** (server Lot 46 looks at the engine's template). If that finding is not enough, Lot P4a measures a change of the panel's own system prompt or tool definitions, as a measure only. The extension does not read a tool call out of a model's text.
3. **The order of the lots stays** P1 test, P2a, P2b, P3, then P4a, which starts only after the server's answers of its Lot 46 (`docs/handoffs/CODER-EXTENSION.md` section 7 and its prompt `CODER-PROMPT-P-code-models.md`).
4. **Many models, not a closed list** (D-120 (7)): the model menu keeps every code model the editor door lists, the tested range first; a model without tool calling keeps the plain chat.

## D-036 The owner's verdict on 0.5.0 (the panel finished)

29 November 2026, decided by the owner after the human test of Lot P1 (run record of `docs/human-tests/P1-panel-finish.md`, VS Code 1.148.0, the stub then the Mac's server 0.1.14).

What the run showed: VS Code's own chat no longer lists the extension; tables are drawn and both code blocks were copied exactly; the **List** line names the project folder; `gpt-oss:20b` answered the English task in English and the French task in French, every tool call valid, in 2.5 s and 1.9 s of model time; on the stub, a stop before the first word gives the plain **Stopped.** and the next request starts at once; the overflow sentence names the model's maximum, on the stub and on the real server (`gpt-oss:20b`: about 36330 tokens for 32768, up to 131072). The panel's stop before the first word was not played on the real server: `gpt-oss:20b` reads the longest text its window accepts in under 7 s, too short for an unhurried click (lesson 32); on the owner's choice the agent checked the server's stop with `curl` instead (the next request started 1.34 s after the stop, against 0.13 s alone and about 3.4 s had the server finished the stopped reading first).

1. **0.5.0 is validated.** `feat/p1-panel-finish` is merged into `develop` (`git merge --no-ff`).
2. **`main` stays at 0.4.0** for now: 0.5.0 is not released as a version on its own; `develop` goes into `main` when the owner judges a later version good enough.
3. **The next lot is P2a** (images in the panel, `docs/SESSION/SESSION-P2a-images.md`), started from `develop` after the merge.
4. A stop step on a real model in a later human test follows lesson 32 (the reading time measured first; below 25 seconds, a larger window or the agent's own check, the owner choosing).

## D-037 Images in the panel (Lot P2a): the owner's answers and the choices within the lot

29 November 2026. The owner's answers to the three open questions of `docs/SESSION/SESSION-P2a-images.md`, each the recommended option:

1. **The images of a saved conversation are kept with it**, written by `store`, shown and sent again when it is reopened, deleted with it.
2. **Every image of the conversation is sent again with each message** while the model can see, within the request's limit.
3. **Drag and drop is left out**; paste and the attach button cover the need.

The owner also approved four named exceptions before the first edit (lesson 30): the version in `test/manifest.test.ts`, the log's tool names in `test/agent-guards.test.ts`, the toolbar's classes in `test/webview.test.ts` and the format number in `test/conversation-agent.test.ts`. The first three were used; the fourth was not needed (item 2 below).

Choices of the agent, where the code or the existing guards decided:

1. **Image files beside the conversation's file**, `<id>.<n>.<ext>` next to `<id>.json`, not in a sub-folder `<id>/` as the question proposed: the guard of the one writer (`test/panel-guards.test.ts`) pins every `mkdir`, `open`, `rename` and `unlink` of `store` to the store's own folder. The owner's intent (kept, shown again, removed together) is unchanged. `n` numbers the conversation's images across its turns and its `view_image` calls; the ending follows the type read from the bytes.
2. **Format 3 only for a conversation that holds images**, as the lot file's words say ("a saved file that holds images raises the history format"); one without images is still written in format 2, so 0.5.0 still reads it, and 0.5.0 reports a file with images unreadable instead of dropping its images. Reading is strict both ways (format 3 without images, or format 2 with them, is refused). Two existing tests pinned format 2 and the refusal of format 3 (lesson 33); this choice keeps them true, and `HISTORY_FORMAT` stays 2 beside `HISTORY_FORMAT_WITH_IMAGES` 3.
3. **`view_image` is apart from the four**: `TOOL_NAMES`, `TOOL_DEFINITIONS` and `SYSTEM_PROMPT` (528 characters) are unchanged and still pinned; `toolDefinitionsFor` and `systemPromptFor` add the tool and the sentence "To look at an image file of the project, call view_image." only with the tools on and a model that reports vision. Without it a call to `view_image` is an unknown tool. Its failures add one reason, `not_an_image`.
4. **The request.** A turn with images is a list of parts (its text, then each image); a text-only turn stays a string, and a conversation without images gives exactly the earlier body (golden tests). Besides the contract's 8 images, a request carries at most 18 MiB of images (decoded; their base64 is a third larger), so that it stays under the contract's default body ceiling of 32 MiB with room for the text; the newest images are kept, each left-out one becomes a short text, and the panel says it once per conversation. For a model without vision the images of earlier turns become that text too. The existing sentences of `payload_too_large` and `provider_capability_unsupported` are kept.
5. **A message needs text** (the `send` message is unchanged); the waiting images go with it. A new conversation drops the images waiting in the composer, as it drops the draft.
6. **Thumbnails are drawn on a canvas** from the bytes (`createImageBitmap` of a `Blob`), so the page's Content Security Policy keeps forbidding `data:` and `blob:` addresses (its guard is unchanged) and `localResourceRoots` stays the `media` folder. The webview receives the bytes in an `images` message once per webview and forgets them when no state shows them. Seen working in VS Code 1.148.0 during the human test (sharp thumbnails, pasted and attached, and after a reload).
7. **The attach button's files are read in `extension`** (`vscode.window.showOpenDialog`, then `vscode.workspace.fs.stat` before `readFile`), because the guard keeps `panel` away from the workspace's file system; `session` checks every byte again (size, signature, at most 8 waiting). The icons are a fourth set, `page.IMAGE_ICONS` (a paper clip, a picture); removing a waiting image uses the tools' cross.
8. **The log** of a chat request with images gains `images=` and `image_bytes=` (counts only); the tool line names `view_image`. No byte, file name or path is logged (the no-leak test puts a secret in an image's file name and bytes).
9. **The stub** (additions): the server's image limits (`payload_too_large`, `invalid_request`), the counts on `onChat` and on the console, the scenario `agent-image`, and an option `maxBodyBytes`: the stub cut every request body at 1 000 000 bytes, so a real screenshot would never have reached it whole; the default is unchanged and `npm run stub` uses the contract's 32 MiB.
10. **The paper clip is greyed by `aria-disabled`, not `disabled`** (changed during the human test, when its tooltip did not show; it did not show after the change either). The owner decided on 29 November 2026 that **tooltips are not a priority and human tests check function only** (lesson 34); the cause is not pursued.

The owner's test on 29 November 2026 (run record of `docs/human-tests/P2a-images.md`, VS Code 1.148.0, the stub then the Mac's server 0.1.14 with `gemma4:12b`) showed every function of the lot: a pasted and an attached picture reached the request as parts, a send with pictures waiting for a model that cannot see was refused with nothing lost, `gemma4:12b` read the words of a picture and described the project's diagram through `view_image`, a conversation's picture came back after a reload and went again with the next message, and a deleted conversation took its picture file with it. The owner's verdict is D-038.

## D-038 The owner's verdict on 0.6.0 (images in the panel)

29 November 2026, decided by the owner after the human test of Lot P2a (run record of `docs/human-tests/P2a-images.md`, VS Code 1.148.0, the stub then the Mac's server 0.1.14 with `gemma4:12b`).

1. **0.6.0 is validated.** `feat/p2a-images` is merged into `develop` (`git merge --no-ff`, commit `3821dc6`, pushed).
2. **`main` stays at 0.4.0** for now; `develop` goes into `main` when the owner judges a later version good enough (D-033).
3. **Tooltips and other cosmetic details are not a priority**: the work and the human tests are about what the extension does (lesson 34). The paper clip's missing tooltip is not pursued.
4. **The next lot is P2b** (documents, and images described for a model that cannot see, `docs/SESSION/SESSION-P2b-documents.md`), started from `develop` in a new chat tab.

## D-039 The owner's product vision: a professional coding agent, code first

29 November 2026, decided by the owner at the start of Lot P2b, in answer to its first open question (the bound of a document's text sent to the model). Recorded in full in `docs/PRODUCT-VISION.md`, which `AGENTS.md` and `docs/SESSION/COMMON-RULES.md` now name as a file every agent reads first.

1. **The extension must compete with the coding assistants of the large AI companies** (Claude Code's VS Code extension is the reference). Every avenue is to be studied, the web included, for reliable and robust solutions.
2. **Code first.** The priority is very large source files and projects with a very large number of files. Text formats kept beside code (CSV, Markdown, JSON, plain text) are in scope; office files (PDF, Word, Excel, PowerPoint) are left out of the extension or handled with the help of the desktop application (`AssistantCabinetDesktop`), which is strong at long documents and may run on the same machine.
3. **The context window is a constraint to engineer around**, using the local server (a small team, little contention) as much as helps.
4. **One ecosystem**: agents read the neighbouring projects (read only) and do not think in a closed box.
5. **Consequence for Lot P2b:** its plan (office documents through the server's analysis route) is not followed as written (COMMON-RULES section 4: a lot file that proves wrong is not silently followed). The agent studies the desktop application, the server and published practice, and proposes a new plan to the owner before building anything. The owner's answers to the lot's other two questions stand: an extracted text is saved with its turn, not the file's bytes; the named exceptions are the version in `test/manifest.test.ts` and the log's tool names in `test/agent-guards.test.ts`.

## D-040 The lots after D-039: the context first, then finding one's way, then memory

29 November 2026, decided by the owner after the study `docs/STUDY-LARGE-CODEBASES.md` (the desktop application and the server read only; the published practice of Claude Code, Aider, Cline, Roo Code, Continue, Cursor, Copilot, SWE-agent and OpenHands; the research on masking old tool results and on context rot). Each choice is the option the agent recommended.

1. **Lot P2b becomes "the agent within its window"** (version 0.7.0, branch `feat/p2b-context`, prompt `docs/SESSION/SESSION-P2b-context.md`): every tool result bounded by a share of the chosen model's window; old tool results replaced by a one-line placeholder, in batches so that the engine's prefix cache survives; the window's fill followed with the server's own counts and shown; a call the model repeats identically is not run again; 25 steps per message instead of 12; a PDF or office file named to a tool gets a clear answer that the desktop application reads it. Measured before and after on the Mac's models, on a throw-away copy of a large real project (the server's own sources).
2. **Lot P2c: finding one's way in a large project** (0.8.0): the outline of a file then reading by range, files found by pattern honouring `.gitignore`, go to a definition and find the references (the language servers' stable commands), a finer text search.
3. **Lot P2d: memory and plan** (0.9.0): a project memory file, a task list the agent keeps, a summary of the conversation when the window fills.
4. **Then P3 (the server's agents), P4a (reliability and the tested range of models), P4b (release)**; their versions move up by two. P4a's "window budget of long conversations" and "Continue after 12 steps" are taken by P2b and P2d.
5. **The office documents of the planned P2b** (the server's analysis route, `read_document`, documents attached, images described) are **not built**. The desktop application's plugin channel, or the server's analysis route, is used later only if a measured need shows it; either needs work in another project first.
6. **VS Code's bundled ripgrep is not used now**: the extension keeps its own search in Node, improved in P2c; ripgrep comes back only if a measure on a large project shows the search too slow (using it means starting a process, which the guards forbid, from a private path that moved twice in a year).
7. **Local embeddings of code** come last, if at all: `/ide/` has no embeddings route (contract section 6), so the server project would be asked first, and no source shows a gain on small local models.

## D-041 Choices of the agent within Lot P2b (the agent within its window)

29 November 2026. The design of `SESSION-P2b-context.md` applied; what it left open is recorded here. The owner approved two named exceptions before the edits: the version in `test/manifest.test.ts` (0.7.0) and `MAX_STEPS` in `test/agent.test.ts` (25). The exception on `test/agent-guards.test.ts`, approved for the former plan, was not needed.

1. **Numbers.** A result holds at most a quarter of the window at the guard's 2 characters per token (16 384 characters for 32 768 tokens; never below 2 000, never above `read_file`'s 40 000). A request stays below the smaller of 90 % of the guard (1.8 characters per window token) and 60 % of the window in real tokens, counted with the characters per token measured on the conversation's last request (`usage.prompt_tokens`, between 1.5 and 5; 3 until measured). The three newest rounds stay whole while possible; masking moves four rounds at a time. A call is not run a third time with the same arguments in one message, counted from zero after an accepted edit. These are first values, chosen from the published practice (`docs/STUDY-LARGE-CODEBASES.md`) and the bench, and constants in `session` and `conversation` so a later lot can tune them with measures.
2. **Masking happens only in the request.** The saved conversation, the panel and the copy icon keep every result as it was; reopening a conversation rebuilds the mask. A masked result says which tool it was; the call and its arguments stay, so the model can call it again.
3. **The fill** is the server's own count (`usage.prompt_tokens`) against the window from the model list, so it is a fact, not an estimate; it shows only once a request was measured.
4. **The reason of a PDF or office file is `desktop_document`, not `office_document`:** the neutrality guard of `test/tools.test.ts` forbids "office" and "cabinet" in every line of `src/tools.ts` that the model may read, so the result names "the desktop application of this assistant" and the README names the product.
5. **The bench** (`test/bench/context-bench.ts`) is compiled with the tests but never run by `npm test`; it drives `ChatSession` without the editor, so what it measures is the panel's own logic. Its four tasks are written for a copy of the server project's `src`, `docs` and `tests` (383 files, 5.7 MB), read only, in the agent's scratch folder.
6. **The webview** shows the fill inside the composer's spacer, so the toolbar's four children pinned by `test/webview.test.ts` are unchanged.

## D-042 The extension and the desktop application work together on documents

29 November 2026, the owner, during the human test of Lot P2b, answering the agent's check of the desktop application's database (`docs/STUDY-LARGE-CODEBASES.md` section 1, where every fact below is verified in the desktop's code, read only). It extends D-039; `docs/PRODUCT-VISION.md` section 2 holds it in short.

1. **Indexed or outside.** The extension tells apart a document the desktop application has already analysed (its text ready in the desktop's index, matching the file's `sha256`) from a file that comes from outside the desktop's folders or was never analysed. The first is read through the desktop's work; the second is pointed to the desktop application (to be added to its folders and analysed).
2. **Markdown is a good format for a coding agent.** The desktop keeps each document as cleaned Markdown, page by page: the extension uses it as it is.
3. **Spreadsheets.** The desktop keeps workbooks as structured data, not text: an inventory and a "card" (sheets, columns, types, row counts; structure only, no cell) and a **deterministic engine** (count, sum, mean, median, groups, filter, sort, never a model call, never a guess). These are precious for facts and values: the goal is the most exact answer to the user's question. A task that one of the ecosystem's tools does well (the desktop application, or LibreOffice with the Assistant Cabinet extension) is clearly routed to it, by name, instead of being done badly in the editor.
4. **One owner, one ecosystem, synchronised.** Desktop, Server, Coder and the LibreOffice extension all belong to the owner. A change of format is not a risk to fear but a reason to synchronise them by an explicit, versioned contract, so that they communicate without error.
5. **The desktop application always has priority.** The rule the desktop project set for the LibreOffice extension (its `AGENTS.md`, owner instruction of 27 October 2026: an external client never stops, delays or alters what the desktop does; on a shared resource the desktop wins and the client gets `busy` or is stopped) binds this extension too. Every read of the desktop's data is short and gives way at once when the desktop needs it, so simultaneous work almost never collides.
6. **Privacy.** The document text lives on the user's machine; it may be processed on the fly by the server, which keeps nothing (conversations stay on the workstation, D-027), and the server can run in HTTPS (`cabinet config https on`), which the extension already supports (`assistantCabinetCoder.caFile`, Lot X1a). Fact recorded with it: the desktop replaces identifier-like values (insurance numbers, IBAN, telephone, e-mail) by placeholders before a document's text leaves the workstation; whether the extension applies the same masking is decided in the bridge lot with the owner.
7. **Long documents** are read the way the desktop reads them (its sections, its part-by-part reading and its summaries already kept), not by loading a whole document into a small window.
8. **The three ways are all wanted**, in this order of work: (a) read the desktop's index directly, in short read-only reads, with `node:sqlite` (built into Node, no dependency); (b) a **channel on the desktop side for the extension**, as for the LibreOffice extension: the extension states what it needs (`docs/handoffs/DESKTOP.md`) and the desktop project designs it; (c) the Markdown copy the desktop already exports, a plain text file that `node:fs` reads.
9. **Where it goes (agent's proposal, the owner may move it):** the request to the desktop project is written now (`docs/handoffs/DESKTOP.md`, carried by the owner); the extension's side is a lot of its own, **P2e "the desktop bridge"** (`feat/p2e-desktop-bridge`, 0.10.0), after P2c (navigation, unchanged: code first) and P2d (memory and plan); P3 and later move by one version. Its prompt `docs/SESSION/SESSION-P2e-desktop-bridge.md` is a plan, aligned at the end of P2d with the desktop project's answer.

## D-043 Finding one's way in a large project (Lot P2c): the owner's answers and the choices within the lot

30 November 2026. The owner validated 0.7.0 (P2b) at the start of the lot; `feat/p2b-context` was merged into `develop` (`2ee3974`) and `feat/p2c-navigation` created from it. The owner then answered the lot's questions with the agent's recommendations ("D'accord pour tout, vas-y avec tes recommandations").

1. **The new tools join the four; none replaces one.** `find_files`, `outline` and `find_symbol` come after `read_file`, `list_files`, `search_text`, `propose_edit` (seven tools; `view_image` eighth for a model that can see). Replacing `list_files` would have changed about ten more tests and the stub for an unmeasured gain. Measured cost: every request carries about 380 more prompt tokens (993 instead of 609 for the first step of a task on `gpt-oss:20b`).
2. **Language services when they answer, plain text rules otherwise, and the result says which.** `outline` and `find_symbol` ask the editor's stable commands (`vscode.executeDocumentSymbolProvider`, `vscode.executeWorkspaceSymbolProvider`, `vscode.executeReferenceProvider`) through the adapter (`extension.editorLanguage`), each bounded by 10 seconds (`LANGUAGE_TIMEOUT_MS`); an empty answer, a failure or a timeout falls back on rules of our own (definitions of the common languages by their first line, the depth and end by indentation, Markdown headings) and a whole-word search. `executeDefinitionProvider` is not used: it needs a position the model does not have, and the workspace symbols answer "where is it defined" by name. The log line carries `via=language` or `via=text`.
3. **Named exceptions approved before the edits** (lessons 30 and 33, the search done first): `test/manifest.test.ts` (version 0.8.0), `test/tools.test.ts` (the system prompt's size, 528 to 665 characters, and the list of names and required arguments), `test/session-agent.test.ts` (seven tools in every request instead of four) and `test/tools-images.test.ts` (the list of tools the model reads after an unknown name). The first full run after the change failed exactly on these four, and on nothing else.
4. **A regular-expression engine of our own, in linear time** (`src/patterns.ts`, a Pike machine): a pattern a model writes, a glob, or a `.gitignore` rule never reaches JavaScript's backtracking engine, which can take exponential time (for example `(a+)+$`) and would freeze the extension host; a worker or a process to kill a slow match is forbidden by the guards (`node:worker_threads` is not an allowed module). Back-references and look-around are refused (`invalid_pattern`). Checked against JavaScript's engine on more than 15 000 seeded comparisons in the tests (125 000 by the agent while building), with and without case.
5. **The extension walks the folders itself** rather than through `vscode.workspace.findFiles` (which honours `files.exclude` only): one walk (`workspace.walkFiles`, breadth first, sorted) honours every `.gitignore` (each for its folder and below, those above the start included) and `.git/info/exclude`, and serves `find_files`, `search_text` and `find_symbol` alike, tested without the editor. Measured: 62 ms for the 35 000 files of the server project's folder. A folder the model names is walked even when it is ignored.
6. **Limits.** `find_files`: 100 paths with the total. `search_text`: 20 000 files (2 000 before, when build output and packages were searched too) within 15 seconds, pages of 50 lines or 100 files (page at most 100), context at most 5 lines, `file_pattern` a glob. `outline`: 300 lines, the deepest left out first. `find_symbol`: 20 definitions, 50 uses, code before prose for the text search. A first page that is not the last says "not all of them: more follow" in its first line: the bench showed `gpt-oss:20b` taking a first page of 50 lines for the whole answer.
7. **Model-facing texts stay neutral**: the neutrality guard now also reads `navigation.ts`, `globs.ts` and `patterns.ts`; `workspace.isDesktopDocument` names the office-file test for them (as D-041 (4)).
8. **Measured on the bench** (`gpt-oss:20b`, a read-only copy of the desktop application's project, about 11 500 files with its `node_modules`; tasks 6 to 11 of `test/bench/context-bench.ts`, numbers in `docs/handoffs/SERVER.md` section 8): every caller of a function, wrong twice before (an engine failure, then 3 files of 9), right in 3 of 5 runs after (the other two 6 and 3 files of 9; the second wording of a first page came after the 3-of-9 run); the types of a 3 250-line file, right in 7 and 15 steps before, in 4 and 5 after; the other tasks right in every run after. In 24 tasks run with 0.8.0 the model called `find_files` twice, `outline` once and `find_symbol` never by itself: whether the new tools earn their 380 tokens with small models is measured again with the tested range of models (Lot P4a); the system prompt names them. The P2b tasks on the server's sources showed no regression beyond the engine's known failures (task 1: 4 of 4 in a direct comparison with 0.7.0, which was 4 of 4 too, two of its answers in French); one answer of 0.8.0 wrote its tool call as text after calling a name of its own, once in 24 tasks. Engine failures (`provider_error`, `empty_answer`): 2 in 24 tasks with 0.8.0, 2 in 18 with 0.7.0.
9. **Fixed during the human test (30 November 2026): a workspace symbol's name is compared without a trailing `()`.** VS Code's TypeScript service names a function or a method `mergeEntities()` in its workspace symbols (seen in the editor's own "Go to Symbol in Workspace", the owner's screenshot), so the exact comparison with the name asked found nothing and `find_symbol` answered by the plain text rules (`via=text`) on TypeScript, which the bench without the editor could not show. `navigation.bareSymbolName` drops a trailing `()` before the comparison and the search of the name in its line; one test added (`test/navigation.test.ts`, 522 tests). The package 0.8.0 was rebuilt and reinstalled in the test profile, and the step passed with `via=language` (60 ms instead of about 500). The version stays 0.8.0: the package was never released before the fix.

## D-044 The panel's trials of the server's code models (Lot P2m): the owner's choices

30 November 2026, after P2c was merged into `develop`. The server project (its lot 46, task 3b) asked the extension to run the trials of its code models through the real panel (`AssistantCabinetServer/docs/handoffs/CODER-PROMPT-code-model-trials.md`, read only): the server's triage (`docs/CODE-MODELS.md` there) used a stand-in of the P0b loop with three easy tasks, which shows that a model calls tools natively but does not rank the models that pass. The owner decided that the trials belong to the extension, which owns the panel, its bench and its human tests, and chose on the agent's proposal:

1. **Bench and a short human test.** The agent runs the bench (`test/bench/context-bench.ts`, tasks 1 to 11 of P2b and P2c) on each of the eleven models the server lists for the editor, with an automatic check of the answers (right, partial, wrong; calls written as text; names not in the list; the answer's language); then the owner plays a test of about 20 minutes in VS Code with the best two or three.
2. **A lot of its own before P2d**, `feat/p2m-model-trials`, prompt `docs/SESSION/SESSION-P2m-model-trials.md`. The version stays 0.8.0: the panel is measured as it ships (its system prompt and tools unchanged, D-035 (2)); only the bench and the documents change. P2d then measures with the model this lot recommends; the measures planned for P4a's "tested range" move here, and P4a keeps the panel's listing of the range once the server publishes it.
3. **`devstral-2` gets one run** of the eleven tasks, as a comparison (86 GB, about 24 s per step, 6 of 9 in the server's triage); every other model two runs.

The report goes to `docs/handoffs/SERVER.md` (a new section), and the owner's verdict on the range becomes D-045.

## D-045 The tested range of code models (Lot P2m): the owner's verdict, and the choices within the lot

30 November 2026, after the bench on the eleven code models the Mac's server lists for the editor and the human test of `docs/human-tests/P2m-model-trials.md` (passed: six right answers of six). The numbers are in `docs/handoffs/SERVER.md` section 10. The owner chose the agent's recommendation on each question.

1. **The range: six models, from the smallest to the largest**, first choice of each profile first: profile A (8 GB) `ornith:9b` then `qwen3.5:4b`; profile B (16 GB) **`gpt-oss:20b`** then `gemma4:e4b`; profile C (32 GB) **`qwen3.6:27b-coding`**; profile D (a Mac with 128 GB) **`gpt-oss:120b`**. Their scores on the bench, right of 22: 15, 14, 19, 13, 20 and 21. The server names them and publishes the range (its D-120 (6), lot 46 task 6 (c)); the panel lists it first from the field of `GET /ide/v1/models` in Lot P4a.
2. **Three editor only models are dropped**: `granite4:3b-h` (3 of 22, invents answers), `devstral-small-2:24b` (9 of 22, five empty answers) and `qwen3-coder-next` (16 of 22, 52.7 GB for less than `qwen3.6:27b-coding`); the owner asks the server's tab for the commands. `qwen3.5:9b` (ten empty answers in 22) and `devstral-2` (calls written as text) do not enter the range; whether they stay installed for the desktop door is the server's choice.
3. **Lot P2d measures with `gpt-oss:20b`** (the 16 GB machine, the most common, and numbers comparable with P2b and P2c), with `qwen3.6:27b-coding` as a check on its key tasks.
4. **The bench grew, the panel did not** (version 0.8.0 unchanged): `--runs`, `--warmup` (its time counted apart), `--server-copy` and `--desktop-copy`, `--answers-file`, one JSON line per task with the start and end in Paris time and the check's result, and a summary per model; `test/bench/answer-check.ts` scores every answer (right, partial, wrong, from expected answers computed from the copies), finds calls written as text, names not in the list and the answer's language (English, French, German, Italian, Spanish by common words; Chinese by its characters), with 27 tests in `test/answer-check.test.ts` (549 tests in all); `test/bench/rescore.ts` scores saved answers again with the current check.
5. **The check was refined six times during the sittings** after the agent read the answers (lesson 39): a word of an explanation met by a wrong answer (a partial score now needs a key item, such as the file or the line); "ratio" found inside "migration"; a line written far from the function's name; a file named on the line under its route; Unicode hyphens and narrow no-break spaces; a list that gives each name its neighbour's line. Every model was scored again by the final check.
6. **Seen for later, not changed now:** a new test profile's model pill shows the first model of the list (`devstral-2`), not the server's `default_model_alias` (`gpt-oss:20b`), so the owner's first send of the human test went to it; P4a, which lists the range first, decides which model a new profile starts with. `gpt-oss:120b` once wrote `\n` as text in a table cell (cosmetic, lesson 34).

## D-046 Memory and long work (Lot P2d): the owner's answers and the choices within the lot

30 November 2026. P2m was merged into `develop` (`30e3623`) and `feat/p2d-memory` created from it. The owner answered the lot's questions with the agent's recommendations: the memory file is the first of `AGENTS.md` and `CLAUDE.md`, bounded to an eighth of the window; whether the plan is a tool is decided with the bench; the chosen model writes the summary itself. The owner approved before the edits the named exceptions on existing tests (lessons 30 and 33, the search done first): the version in `test/manifest.test.ts` (0.9.0), and, only if the bench chose a tool or a prompt sentence, `test/tools.test.ts`, `test/session-agent.test.ts` and `test/tools-images.test.ts`.

1. **The project memory file** (`src/memory.ts`): the first of `AGENTS.md` and `CLAUDE.md` that exists and holds text, at the root of the **first** workspace folder, read at every request of the agent loop through the workspace's path rules and text checks; at most an eighth of the window at the guard's 2 characters per token (8 192 characters for 32 768 tokens, never below 1 000), cut after a whole line with a note that names the last line sent and says to read on with `read_file`. **It goes in the same system message, after the system prompt** (not a second system message): one system message is what every chat template handles, and the start of the request stays the same for the engine's prefix cache. Only with the tools on (a trusted folder): an untrusted project's file is never read. A line above the input names the file (`memory-note`); the log carries its size (`memory=`), never its text or name. Measured reason for the bound: the real files of the ecosystem hold 9 000 (server), 11 000 (this project) and 36 000 characters (desktop). **Measured cost** (tasks 6 to 11 on the desktop's copy, whose `AGENTS.md` is cut to 8 192 characters, `gpt-oss:20b`, with and without the memory in alternation at the same hour): 10 right of 12 either way; every request about 1 850 prompt tokens larger (2 850 instead of 1 000 for the first step); 125 s instead of 83 s; and **3 answers of 12 in French** with the memory against none without (that file speaks of French users). Two remedies were measured and not kept: saying the language rule again after the memory (5 in French of 12) and putting the memory before the system prompt (none in French, but 5 engine failures and 5 right of 12); the engine's failures make samples of 12 too small to choose. The plain order stays; the language effect of a memory file that speaks of another language is measured again with more runs in a later lot (P4a).
2. **The summary** (`src/summary.ts`): asked from the chosen model itself, one extra request with no tools, never a second model. When: at the first step of a message, if the request after masking would hold more than three quarters of the request limit (`SUMMARY_SHARE`; the first value, half, was measured on task 12 to ask a summary at nearly every message from the third and to double the conversation's time, 131 s to 291 s with `qwen3.6:27b-coding`, with no better answer); at a later step, only if masking alone cannot keep it under the limit; never twice for one answer. What: every turn before the newest exchange, which stays whole (`KEEP_EXCHANGES` 1), in a plain transcript bounded to the request limit (each tool result's first 1 200 characters, then none, then the newest turns that fit), the previous summary first, so summaries chain. Kept: at most 6 000 characters on the answer it was written for (`AssistantTurn.summary`), sent in later requests as the first user message after the system message, in place of the turns it covers; the saved conversation keeps every turn. A failed or empty summary leaves the request as it was (no retry); **Stop** stops it. Shown folded above its answer; logged `summary=` (turns covered) on its own chat line and `summarised=` on the requests after.
3. **The saved format stays 2** (3 with images): the summary is an optional field of an answer, read strictly and dropped when malformed, so 0.8.0 still reads a 0.9.0 file and sends every turn. The test that pins the file's top-level keys stays true.
4. **No plan the agent keeps, decided with the bench** (the owner's answer: decide with the bench). Two forms were built as a prototype for the bench only and measured on task 13 (32 reads): a tool `update_plan` (the whole list each time, with what was found) with one prompt sentence, and one prompt sentence asking for a checklist in the answer's text. `gpt-oss:20b` called `update_plan` at most once per task and still failed the task (engine failures, or it gave up); `qwen3.6:27b-coding` never called it and never wrote a checklist; the scores did not move (partial in every run, with or without). Each form costs tokens at every step (the tool about 100), so neither ships, no existing test changed, and the prototype was removed. **What the answers showed instead:** the models give right counts for the files read last and invent them for the files whose results were masked to save room (P2b's placeholder drops the result's first line, `File ... (lines 1-39 of 39)`). Keeping each masked result's first line in its placeholder is the next measure to try; it changes the placeholder that `test/context.test.ts` pins, so it needs the owner's go (a later lot).
5. **Continue**: a webview message `continue` (no field) and a button under the last answer stopped at the step limit; the session sends `tools.CONTINUE_TEXT` as a user message, visible as such. The step-limit note now names the button.
6. **At most 8 calls run in one step, and they share the room of two results** (a choice within the lot, after a measure): on the code of `develop`, `qwen3.6:27b-coding` asked for 32 files in one step of task 13 and the next request was refused (`context_too_large`), because each result was bounded alone and the newest step is always sent whole, so neither masking nor a summary could help. Calls beyond the eighth get a result that says to make them again in the next step (reason `too_many_calls`); the step's results share twice a result's share (`STEP_RESULT_SHARE`), so one or two calls keep a quarter of the window each and eight get 4 096 characters each for 32 768 tokens. No existing test changed.
7. **The bench grew** (tasks 12 to 14 in `test/bench/context-bench.ts`: a conversation of six messages whose last needs the first's result, a task of 32 reads that goes on after the step limit, a question answered only by a memory file the bench writes into a copy, `--memory-copy`), with their checks in `test/bench/answer-check.ts` and tests in `test/answer-check-p2d.test.ts`.

## D-047 The server's answer on the tested range (its D-122), recorded, and what it changes for Lot P4a

30 November 2026, during Lot P2d, before its human test. The server project answered `docs/handoffs/SERVER.md` sections 9 and 10 and D-045: its `docs/handoffs/CODER-EXTENSION.md` section 7 and its decision **D-122**, read only in `../AssistantCabinetServer` (branch `feat/core-code-models-two-families`; on that day still in its working tree, not yet committed: read again once committed). The owner asked that it be recorded. Nothing of it is built yet: the server's lot 46 Part B builds it, Mac package 0.1.15 carries it.

1. **The range's names** (chosen by the owner on the server's side): `coder-compact` (`ornith:9b`) and `coder-mini` (`qwen3.5:4b`) for 8 GB; `coder-medium` (`gpt-oss:20b`) and `cabinet-small` (`gemma4:e4b`) for 16 GB; `coder-large` (`qwen3.6:27b-coding`) for 32 GB; `cabinet-xxl` (`gpt-oss:120b`) for a Mac of 128 GB. Two catalogue aliases are **qualified for coding** instead of getting a second name (one model, one download, one window, no reload between the two doors).
2. **The field the panel reads:** `GET /ide/v1/models` gains `data[].coding_range`, additive (`ide_api` stays 1): `{"profile_gb": 8 | 16 | 32 | 128, "rank": 1 | 2}` for an alias of the range, `null` for every other one; set only when the alias's window on that server is at least 32 768 tokens (an 8 GB card gives `cabinet-small` 12 288 tokens, so no mark there). **This replaces the prefix rule of D-035 (1):** the panel hides a `cabinet-*` alias only when its field is `null` (or absent on a server that sends the field for other aliases), lists the range first, sorted by `profile_gb` then `rank`, and keeps every other code model after it. Until 0.1.15 the Mac lists the library names with no field: the panel then shows the list as today.
3. **On the Mac server, done on 30 November 2026:** the three models of D-045 (2) removed; `devstral-2` kept, for the editor only; `IDE_ONLY_ALIASES=ornith:9b,qwen3.6:27b-coding,devstral-2`; `GET /ide/v1/models` lists 23 aliases; **`OLLAMA_MAX_LOADED_MODELS=3`** (the embedding model counts). Consequence for this project's human tests: a test with **one** code model no longer pushes the desktop application's model out of memory (the desktop's model, its embedding model and one code model take about 35 GB); a test that switches between code models still may, and keeps the warning. When a fourth model is asked, the engine unloads an idle one chosen by keep-alive then by file name, not the least recently used, and never cuts an answer.
4. **The server's answers on the engine failures** (its section 7.3): `empty_answer` of the `qwen3.5` family is the model's reasoning with nothing after it, a normal end of generation (a measure for later: the editor's reasoning off for `coder-mini` and `coder-compact`, `IDE_MODEL_THINK`, the owner's go); `provider_error` of `gpt-oss:20b` left no error line in the engine, and the gateway's line holds no error class yet (Part B proposes to log one, a class, never text); **one retry by the panel of a request that failed before any tool call ran is harmless**, the panel's choice (today the panel never retries: "no hidden retry", D-026); `devstral-2` writes its calls without the `[TOOL_CALLS]` marker, and its template adds Mistral's own tool instructions only when the request has no system message, which the panel always sends (a lead for a measure, D-035 (2) unchanged).
5. **What changes for Lot P4a** (its prompt is aligned at the end of P3; a note is added now): the model menu reads `coding_range` (task 5); the start model of a new profile is chosen among the range (D-045 (6)); a single retry of a request that failed before any tool ran, and the reasoning switch of the small models, are put to the owner as measures (they would serve the long work of P2d, where `gpt-oss:20b` failed in about one message of three); its tasks 1 and 2 (the window budget, Continue) were done by P2b and P2d. Nothing more is asked of the server now: section 11 of `docs/handoffs/SERVER.md` notes that the error class of Part B will answer its question.

## D-048 The conversation is never cut at the bottom (the owner's rule)

30 November 2026, the owner, during Part 2 of the human test of Lot P2d (lesson 42). **A binding rule for the panel, in this lot and every later one:** the conversation area is never cut in its lower part. Whatever stands under it and takes room (the composer growing with its text or with attached files, the line that names the project instructions, the line about the tools, an error line, any later control) must leave the reader able to see all of the agent's answers; a hidden end is a defect of function, not a cosmetic detail, because it hurts reading and frustrates the user. Anyone adding something around the composer checks the space left to the conversation.

Done in Lot P2d: the conversation is scrolled to its end after every redraw (not before the lines under it are shown), and a `ResizeObserver` on it keeps the end in view when its space changes without a redraw (typing, attachments, a narrower panel); a reader who scrolled up is left where they are. The **Project instructions** line itself is legitimate (Lot P2d asks that the user see which file the agent reads) and stays.

## D-049 The server's D-123, recorded

30 November 2026, carried by the owner, who asked that it be recorded. The server merged its answer into its `develop` (`13ea27e`): `docs/handoffs/CODER-EXTENSION.md` section 7 and `docs/DECISIONS.md` D-122 and D-123, read only. D-047 matches D-122. D-123 adds, built by the server's lot 46b and carried by Mac package 0.1.15:

1. **The separation follows the model:** every chat model that is not one of the desktop catalogue's `cabinet-*` models is kept for the editor when its alias is written (`cabinet-small` and `cabinet-xxl`, qualified, stay seen by both doors); a server already installed keeps its state until its administrator acts.
2. **`GET /ide/v1/models` leaves out every `cabinet-*` alias that is not qualified** (hidden, not forbidden: a client naming one is still served). The extension's rule of D-047 (2) stays right and matters only for an older server.
3. **A pull shows the model's licence and asks once** (`--accept-licence` for scripts): nothing for the extension.
4. **The editor door counts the `arguments` of earlier tool calls** in its size estimate, the ratio staying 2. The extension already counts them (`conversation.requestChars`, name and arguments of every call), so its window budget stays below the server's guard.

The two files that still said the Mac keeps at most two models loaded (`docs/SESSION/COMMON-RULES.md` section 7 and `docs/SESSION/SESSION-P2d-memory.md`) are aligned on three (`OLLAMA_MAX_LOADED_MODELS=3`, D-047 (3)). A note is added to the prompt of Lot P4a.

## D-050 A request the engine failed is sent again; Continue after a failure (Lot P2d)

30 November 2026, the owner, during the human test of Lot P2d: two long tasks in a row ended on an engine failure (`empty_answer`, then `provider_error`, at steps 20 of 25), with "we cannot ship such a product". The owner chose the agent's recommendation: **resend automatically and say so, and offer Continue after**. This changes D-026's "no hidden retry": the resend is not hidden.

**Measured first** (`gpt-oss:20b`, the bench's tasks 12 and 13, the memory copy, Mac 0.1.14):

- 347 requests of long tasks, 17 failed by the engine (about 1 in 20, so a task of 25 steps fails more often than not). Sent again as they were, 7 passed at the first resend, 13 within three, 4 never: some requests fail again and again.
- Nine failing requests replayed five times each per variant (engine stable, checked before and after): as they were 32 of 45 passed; temperature 1.0 38; old results masked 41; **temperature 0.2 43**; a short "Continue." user message added 44 (not taken: an English message added by the panel could turn the answer's language).
- A first replay was spoiled by the engine restarting at 20:01 (the server's tab working on it): void (lesson 43).

**Built:** `session.sendStep` sends a request that ended with `provider_error` or `empty_answer` again, at most three times (`MAX_RESENDS`), with `temperature` 0.2 (`RESEND_TEMPERATURE`; passed to the engine, contract section 3); the words the failed answer wrote are removed first; no tool of a failed answer ever runs, so no action is repeated; nothing after a **Stop**; no other failure is resent. Under the answer a note says how many times the engine failed and the request went again (`AssistantTurn.resends`, saved); each resend is its own log line with `resend=`. An answer still failed after three resends offers the **Continue** button of the step limit: the steps already taken are kept and sent. Plain chat (tools off) resends the same way.

**End to end, the resend does not solve the failures** (the built code, tasks 13 and 12 three times, 20:11 to 20:22, engine and model count unchanged): 7 of 25 messages still ended on a failure after three resends; 34 resends of 316 requests; where a request failed, resending saved it about half the time (about 9 of 16), no better than resending it unchanged, although the replay of saved requests had promised more (a replay does not reproduce the engine's state right after a failure). What the change does give: the work done is kept, **Continue** carries on from it, and nothing is hidden. The cause is on the engine's side and not yet known: its log is asked for (`docs/handoffs/SERVER.md` section 11). `qwen3.6:27b-coding` hardly fails (none in P2m's 22 tasks, one in 13 in this lot).

**The owner, the same evening: the failures are to be solved on the server side; nothing more is built on them in the extension until the server has answered.** The whole case is `docs/handoffs/SERVER.md` section 12 (the engine's 500 answers, the 11 or 12-token empty answers, the exact times, the measures, nine reproducing requests kept outside the repositories, and a hypothesis from OpenAI's `gpt-oss` guides: the model needs its reasoning back between tool calls, which the editor door never gives the extension).

**The server's answer, 1 December 2026** (its D-126 to D-129, `docs/handoffs/CODER-EXTENSION.md` section 8, merged into its `develop`): the hypothesis holds. With the reasoning dropped 12.5 % of requests of long tasks failed, with it given back 0.4 %. The door now returns `reasoning` and takes it back, names the kind of a failure in `data.reason`, and refuses with `context_too_large` instead of cutting a conversation silently; the Mac carries it from package 0.1.15 (`features.reasoning_round_trip`). The extension's side (keep, send back and show the reasoning, read the failure kinds, copy the new contract) is a lot of its own, after P2d; the resend of this decision stays as a safety net.

## D-051 The reasoning given back, work that does not wait for the user, and a living answer (the owner, 1 December 2026)

1 December 2026, planning chat. The agent read the server's answer (its `docs/handoffs/CODER-EXTENSION.md` section 8 and its D-126 to D-129, read only on its `develop` at `1fdda65`) and proposed a lot; the owner approved its four recommendations: (a) build now against the stub, and measure and play the human test once the Mac carries package 0.1.15 (server lot 56; the Mac answered 0.1.14 on that day); (b) the lot comes before P2e, as 0.10.0; (c) the reasoning is shown folded; (d) when the engine refuses a conversation longer than the window (`context_too_large` with `data.context_window`), the panel writes one summary and sends the request again by itself.

The owner then added three requirements, binding for this lot and every later one:

1. **The answer comes alive**, like the answers of the reference the owner uses (Claude Code's extension for VS Code): at every stage a word names what the agent or the engine is doing, with dots that progress, and a graphic thread shows the progression through the steps, each step keeping its mark once done. Waiting is animated and informative. **The thread lives in the panel only**: it never weighs on the conversation, nor on the agent's memory or context (nothing of it is sent to the model).
2. **A setting** lets the user keep, reduce or turn off this display, for a less talkative agent: `assistantCabinetCoder.progressDisplay`, `full` (default), `reduced` or `off`, `"scope": "machine"` like the other settings.
3. **The agent does not wait for the user to go on.** The point of vibe coding is that the user does something else while the agent works; a process blocked until the user clicks **Continue** creates frustration. The step limit, the room in the window and the engine's failures no longer stop a task to ask the user; **Continue** stays only as the last resort, with a note that says why. This changes D-046 (5) and D-050 (Continue after the step limit and after a failure), within the safety of D-026: edits still wait for the user's Accept.

**Split in two lots** (practice 3: none above about six hours): **P2r** (`SESSION-P2r-reasoning.md`, 0.10.0): the reasoning kept, given back and named as a phase, the failure kinds, and the work that goes on by itself; then **P2s** (`SESSION-P2s-living-answer.md`, 0.11.0): the phase words, the thread and the setting. P2e moves to 0.12.0, P3 to 0.13.0, P4a to 0.14.0; P4b stays 1.0.0 (the owner's choice). **Not decided:** whether the user may choose to let edits apply without being asked (the other wait for the user that remains); it is put to the owner later and built in neither lot (decided the same day: D-052).

## D-052 The agent's modes in the composer, as in the reference (the owner, 1 December 2026)

1 December 2026, planning chat, the owner's answer to the question left open by D-051, with a screenshot of the reference's composer (Claude Code's extension for VS Code): "a very good suggestion, and I was waiting for it". The user chooses **in the composer, for each message**, how much the agent may do without asking, with **the same options in the same place** as the reference, so that developers used to such extensions feel at home: **Manual** (the default: approval before each edit), **Edit automatically** (edits applied without asking), **Plan** (explores, then presents a plan before editing), **Auto** (actions approved when they pass a safety check, a pause for anything risky). A chip beside the send button opens a menu **Modes**; **Shift+Tab** switches modes from the input.

This changes D-026's rule that every edit waits for the user's Accept: it stays the default (**Manual**), and the other modes are the user's explicit choice. What keeps them safe (built in the lot, its details put to the owner there): every edit applied by itself can be undone (**Undo**, **Undo all**); a risky edit (a secret file, the repository's internals, the editor's settings, the agent's own instruction file, a large deletion, a file not read first) still pauses for the user with its reason; the modes need a trusted folder, as the tools do; the setting for the starting mode, if any, is machine-scoped so that a project cannot switch an editor to Auto. The reference's **Effort** entry of the same menu waits for the reasoning levels of the server's lot 46d; the menu is made so that it fits there later.

Lot **P2t** (`SESSION-P2t-modes.md`, 0.11.0) comes right after P2r, before the living answer (P2s, now 0.12.0), because with both P2r and P2t the agent works without waiting for the user (D-051 (3)), and P2s then draws the applied and paused edits in its thread. P2e moves to 0.13.0, P3 to 0.14.0, P4a to 0.15.0; P4b stays 1.0.0.

## D-053 The reasoning given back and the work that goes on by itself (Lot P2r): the owner's answers and the choices within the lot

1 December 2026, start of Lot P2r (branch `feat/p2r-reasoning` from `develop` at `0e89e3f`). The Mac already answered package **0.1.15** with `features.reasoning_round_trip: true`, so the lot was measured on it. The owner chose every recommendation of the three open questions and approved before the edits, the search of lessons 30 and 33 done first, exactly six named exceptions: the version in `test/manifest.test.ts` (0.10.0); `MAX_STEPS` in `test/agent.test.ts` (the ceiling); the 25 steps and their sentence in `test/context.test.ts`; the step limit of the stub's `agent-loop` in `test/session-agent.test.ts` (it now ends in circles); Continue after the step limit in `test/memory-summary.test.ts`; and the failure that offered Continue after three resends in the same file (now two new tries first). No other existing test changed.

1. **The ceiling of one message: 100 steps** (`agent.MAX_STEPS`, four times the old 25). The loop no longer stops at 25 for the user and adds no "Continue." message (it would start a new turn for the model, which then no longer reads its reasoning, server section 8.2). Only the ceiling offers **Continue**, with a note that says it spares the shared server.
2. **The pauses: 10 seconds, then 30 seconds** (`session.PAUSES`). Before each resend after `runner_stopped` or `out_of_memory`, 10 s; when a step still fails after its three resends, it is tried again after 10 s, then after 30 s (`MAX_RETRIES` 2, one request each, at temperature 0.2), and only then is Continue offered, with a note that counts the new tries. Each pause is the phase `pause` with the seconds left; **Stop** cuts it short. Time waiting for the user's decision on an edit counts against nothing (the ceiling counts steps).
3. **The place of the summary of an answer's own first steps: decided with the bench** between an assistant text right after the user's message (built as `conversation.STEPS_SUMMARY_PLACE`) and the text of the first step kept; never a user message. **Measured: not decidable yet.** In the bench's sittings (tasks 12 to 14, up to 38 steps, `coder-medium`) masking always kept the requests under the limit (the largest prompt 15 595 tokens of 32 768), so no summary of an answer's own steps was ever asked, in either place. The panel keeps the first place (an assistant text right after the user's message: the turn and its reasoning stay readable, and the steps kept are sent as they were); the bench has the switch `--steps-summary-place first_step` for the measure, to be made with a task long enough to need it (a later lot, or the human test if it happens there).

Choices within the lot (the agent's, measured or forced by the contract):

4. **The reasoning** (`chat.readReasoning`, the handler `onReasoning`) is joined in order per request and kept on the step that made the calls (`ToolRound.reasoning`) and on the answer's final text (`AssistantTurn.reasoning`); a failed attempt's reasoning goes with it, a stopped answer keeps what arrived. It goes back **unchanged, only on the assistant messages of the open answer**, only when the server says `reasoning_round_trip`; a masked step keeps it; the summary requests never carry it. `requestChars` counts it, as the server's guards do. A reasoning longer than 262 144 characters (`MAX_REASONING_CHARS`) is dropped whole, never cut. Saved as optional fields read strictly: the format stays 2 (3 with images) and 0.9.0 reads a 0.10.0 file. The log carries its length (`reasoning=`) and what a request gave back (`reasoning_sent=`), never its text; a guard test puts a secret in it. In this lot it is not shown (the living display is P2s); only the phase `thinking` names it.
5. **The kinds of a failure** (`codes.FAILURE_REASONS`, read from the HTTP envelope and the stream's error event against the contract's closed lists; an unknown word is dropped): saved on the answer (`failure`), logged (`failure=`), each with its own sentence (`messages.FAILURE_MESSAGES`). Resent at once: `tool_call_parse`, `no_output`, `reasoning_only`, `runtime_error`, `malformed_stream`, or no kind; after a pause: `runner_stopped`, `out_of_memory`; never: `cut_reasoning` (the same request reaches the ceiling again), `timeout`, `model_not_installed` (Continue is not offered for the last). D-050's resend stays as the safety net.
6. **The engine's own `context_too_large`** (`data.context_window` alone, a new `OverflowNumbers` kind `window`): inside the loop, the characters per token are lowered below what the refusal proves, one summary is written (the earlier messages', allowed even if one was written for this answer, or the answer's own first steps), and the request goes once more; a second refusal ends the answer with the window's sentence. Outside the loop, the sentence as before.
7. **A long answer keeps within the window by itself:** when masking cannot bring a later step's request under the limit (and the earlier messages' summary is not enough or not possible), the open answer's first steps but the newest three (`summary.KEEP_STEPS`) are summarised by the chosen model (`stepsSummaryRequestBody`: the user's message and those steps, no tools) and stand in their place (`AssistantTurn.stepsSummary`); a new one comes after at least three more steps. Logged `steps_summary=`.
8. **Circles:** the loop ends by itself, with a note and no Continue, after **3 steps in a row** (`agent.CIRCLE_STEPS`) whose every call was refused without running (`repeated_call`, `too_many_calls`); a call made identically is already refused from its third time (P2b), so "the same calls again" is covered. Three is the smallest value that keeps the existing test of four identical calls (two run, two refused, then a final answer) true. In the bench the rule ended one message, without the reasoning given back (task 13, 34 steps, a wrong answer the model kept reading again), and none with it; no message that later recovered was cut, so three stays.

9. **Measured on Mac 0.1.15** (`coder-medium`, tasks 12, 13 and 14, two runs with the reasoning given back and two without, alternated, 20:15 to 20:28, the engine process and the model count unchanged): the engine failed **1 of 153 requests with it, 25 of 194 without** (12 `tool_call_parse`, 13 `no_output`); **16 of 16 messages ended without the user with it**, 14 of 16 without; answers right, partial, wrong: 13, 3, 0 with it, 11, 1, 4 without; task 13 took 38 and 31 steps and finished by itself. On 0.9.0 (D-050) 17 of 347 requests had failed and 7 of 25 messages had ended on a failure. `coder-large`, task 13 once each way: no failure (a partial answer in 8 steps with, a right one in 13 without; too few to compare). Reported to the server in `docs/handoffs/SERVER.md` section 13.
10. **The stub** (additions only): the mode `reasoning-server`, the agent scenario `agent-reason` (it closes with another text when its reasoning does not come back), the scenarios `fail`, `fail-stream` and `engine-overflow`. **The bench** gains `--no-reasoning` and `--steps-summary-place`, and counts the engine's failures and their kinds, the new tries, the reasoning given back and whether each message ended without the user.
11. **The catalogue's names** (the owner, during the lot): the measures and the human test use the server catalogue's code models (`coder-medium`, `coder-large`, ...), not the library names; D-050's numbers were measured on `gpt-oss:20b`, the same model as `coder-medium`.

## D-054 The agent's modes (Lot P2t): the owner's answers and the choices within the lot

1 December 2026, start of Lot P2t (built in the working tree of `develop` at `c467f42`, which holds the merge of P2r; the owner creates `feat/p2t-modes` from it). Baseline 624 tests. The owner chose every recommendation of the four open questions, and approved before the edits, the search of lessons 30 and 33 done first, exactly three named exceptions: the version in `test/manifest.test.ts` (0.11.0); the list of settings in the same file ("exactly the five settings", with `initialMode`'s default); and the guard of `test/agent-guards.test.ts` that allowed one `.applyProposal(` call, from the Accept click, which D-052 changes (the guard now allows two, the Accept click and `applyAtOnce`, and checks that `applyAtOnce` is reached only when the mode applies edits at once and `editRisk` found nothing). No other existing test changed before the human test; two more exceptions came from it, approved by the owner ((15) and (17)).

1. **The four modes now**, as in the reference: **Manual**, **Edit automatically**, **Plan**, **Auto**. **Auto**'s line says that its actions today are reads and edits.
2. **A risky edit waits in Edit automatically too.** With (1), **Edit automatically** and **Auto** therefore behave the same today; **Auto** will differ when a tool can run commands (its later actions go through the same check). Said to the owner at the start.
3. (Changed by (16) during the human test, the owner.) **The starting mode is a setting**, `assistantCabinetCoder.initialMode` (`manual` by default, `"scope": "machine"`, so that a project's own settings file can never switch an editor to edits without asking).
4. **Undo lasts for the session**, in memory, bounded (oldest dropped first); after a reload, the editor's own Undo and git remain (the panel says so when an Undo is no longer possible).

Choices within the lot (the agent's):

5. **The chip lives at the end of the composer's spacer**, so beside the send button, and the toolbar keeps its four children (pinned by `test/webview.test.ts`); the menu is absolute above the composer, over the conversation (D-048). Keyboard: Enter or a click opens it on the current mode, arrows move, Escape closes, **Shift+Tab** in the input goes to the next mode in the menu's order. The menu is made so that the reference's **Effort** can be added under the modes later (server lot 46d).
6. **The mode goes with the message, absent for Manual**: `UserTurn.mode` holds `edit`, `plan` or `auto` only, so every earlier message reads as Manual, a 0.10.0 panel reads a 0.11.0 file (it ignores the field), and the format stays 2; a message sent with the tools off is Manual. A message in another mode shows the mode under its text. A new conversation starts in the setting's mode; an opened one goes on in its last message's mode.
7. **What the model reads changes only outside Manual**: in Manual the system prompt (665 characters) and the tools are byte for byte as before (their tests pin them), so a user who never changes mode keeps the engine's prefix cache as today. (Then, after the human test, the last sentence of every mode's prompt changed: (17).) In Edit automatically and Auto one sentence differs ("Edits are applied at once, except risky ones, which the user accepts or rejects ...") and `propose_edit`'s last sentence says the change is applied at once or shown first when risky; the result of an edit applied at once is "The edit was applied to PATH." In Plan the edit sentences are replaced by "Do not change any file ..." and "Explore what the task needs, then present a numbered plan ...", `propose_edit` is not offered, and a call made anyway is refused (`plan_mode`). Each prompt stays within 40 characters of the manual one (a test). A change of mode changes the start of the request, so the engine's prefix cache starts again at that message (measured below).
8. **The safety check** (`modes.editRisk`, pure, in this order): a file that may hold secrets (`.env` and `.env.*`, keys and certificates by extension, `id_rsa` and its kin, `.npmrc`, `.pypirc`, `.netrc`, `.htpasswd`, `.git-credentials`, names with `secret` or `credential` as a word, anything under `.ssh`, `.aws`, `.gnupg`, `.azure`, `.kube`); the repository's internals (a `.git` folder); the editor's settings (a `.vscode` folder); the agent's instruction files (`AGENTS.md`, `CLAUDE.md`, at any depth, created or edited); an edit that empties a file; an edit that removes more than **50 lines** (lines replaced minus lines written, `MAX_REMOVED_LINES`); a file not read. A pause is never harmful, so the secret rules prefer a false alarm (`src/secret_manager.ts` waits too).
9. **"Read" means read in the conversation, not only in this answer**: the lot file said "in this answer", but then every edit of a plan carried out in Edit automatically would wait, since the plan's reads belong to the previous answer. A stale read cannot do harm: the edit's exact text must still be found once in the file, or it is refused. A created file is never "not read".
10. **Undo is offered for every edit the panel applied in this session**, accepted in Manual as well as applied at once, only while nothing runs. What it keeps (`modes.AppliedEdit`) is the replaced text, the written text and a SHA-256 digest of the whole file after the edit, never the file: at most 200 edits and 32 million characters. The adapter's `revertEdit` refuses an open document with unsaved changes or a file whose digest differs, and otherwise applies a `WorkspaceEdit` (the replacement, or the deletion of a file the edit created) and saves. An undone call's note becomes **undone** and its saved result gains "The user then undid this edit: the file is back as it was before it.", so the model does not take the change as made. Undo all goes newest first and says how many it undid and left.
11. **Plan's choices** appear under the last answer, complete, to a message sent in Plan, while the tools are on: **Start in Manual**, **Start in Edit automatically**, **Start in Auto** set the mode and send "Carry out the plan you presented. Keep writing in the language of the earlier messages." (the second sentence because this English message would otherwise turn the answer's language, D-050's measure; replaced after the human test, (17)); **Keep planning** only puts the focus in the input.
12. **The log** (codes only): `mode=` on a message's requests and tool calls when it is not Manual, `risk=` on an edit that waited, and `call=undo` with `outcome=done` or `failed` and `reason=file_changed` or `not_applied`. A guard test puts a secret in the file, the paths and the arguments.
13. **The stub** gains `agent-modes` (a read, a safe edit, then the creation of `.env`; in Plan a short plan), **the bench** gains task 15 (`test/bench/edit-task.ts`: rename a function in a three-file project written to a new temporary folder each run, edits applied for real there only, the files checked after) and `--mode`.
14. **Measured on Mac 0.1.15** (the owner's go; task 15, 22:07 to 22:11; version 0.1.15, 32 models and engine process 52006 the same before, between and after; a first sitting was void, nothing sent, lesson 46). `coder-medium`: in **Manual** (the bench rejects every edit, as a user who refuses) 0 of 2 right, 22 and 6 steps, the model trying again after each refusal; in **Edit automatically** **2 of 2 right**, 5 edits applied each time, none paused, 13 and 21 steps, 10 s and 24 s; in **Plan** the plan named the three files and the new name 2 of 2 (7 steps, no edit), and **Start in Edit automatically** then made it right 2 of 2 (3 edits each, none paused: the plan's reads counted, (9)). `coder-large`: Edit automatically right (4 steps, 5 edits); Plan right, then carried out right (5 edits). No engine failure, no edit paused (no file of this task is risky and every one was read first). **Prompt tokens of the first request** (`coder-medium`): Manual 998, Edit automatically 1 009 (+11), Plan 863 (-135, no `propose_edit`); `coder-large` 1 583 in Edit automatically. The prefix cache starts again only at a message whose mode differs from the previous one: its system message and tools (about 1 000 tokens) are read again once, about 0.2 s on `coder-medium` by the reading speed measured in P1 (lesson 32: about 6 000 tokens per second); not measured apart, too small to show in these timings.

Decided during and after the human test (2 December 2026, the owner):

15. **The panel's tab is named "Cabinet Coder"** (the owner: "Assistant" made it too long): only the title of the view container in the right side bar; the extension's `displayName`, the command category and every other name stay "Assistant Cabinet Coder". The guard of `test/panel-guards.test.ts` that pins the container is the fourth named exception, approved by the owner.
16. **A new conversation takes the last mode picked, as in the reference** (the owner: "new conversations must keep the previous mode, not go back to Manual; follow Claude Code's extension exactly"). Read in its documentation (`code.claude.com/docs/en/permission-modes` and `.../vs-code`, 2 December 2026): a new conversation starts in the first of `claudeCode.initialPermissionMode` (unset by default, read from user settings only), the last mode picked in the indicator if it was Manual, Edit automatically or Auto ("Picking Plan ... applies to that conversation only"), the user's default; a resumed conversation that ended in Plan comes back in Plan unless the setting or a carried pick decides. Built so: `assistantCabinetCoder.initialMode` is now empty by default (unset; when set it fixes every new or reopened conversation), `session.lastPick` holds the last Manual, Edit automatically or Auto picked in the window (in memory: VS Code starts in Manual, which the owner accepted), a reopened conversation takes the setting, else the last pick, else Plan if its last message was in Plan, else Manual. The reference's Shift+Tab order (Manual, Edit automatically, Plan, then Auto) was already ours. This replaces (3) and the "opened conversation goes on in its last message's mode" of (6). The default of the setting in `test/manifest.test.ts` is the one this lot added.
17. **The language of the answers** (the owner chose "the user's language, reinforced" over "always English"). The human test showed a plan in Swedish for an English task, kept by the carry-out sentence of (11); reading the measure's saved answers then showed 3 of 6 final answers of `coder-medium` in German or Finnish (lesson 48). Measured on Mac 0.1.15 (09:01 to 09:08, `coder-medium`, task 15, engine 52006 and 32 models the same before and after, the old and the new wording alternated on the same build with the bench's `--language-rule` and `--carry-out`, every answer read by eye): the old last sentence ("Write every answer in the language of the user's last message.") 2 of 14 answers in another language (German, Japanese), 5 of 20 with the first measure; the new one, "Answer only in the language of the user's own messages, never in any other language, even after many tool results.", 1 of 14 (Spanish, after the carry-out message), 0 of 6 in Edit automatically; with the task written in French, 6 of 6 answers in French. Every edit right in both. Built: the new sentence ends every mode's system prompt (717 characters in Manual instead of 665; the pinned length in `test/tools.test.ts` is the fifth named exception, approved by the owner), and the carry-out message is "Carry out the plan you presented. Answer in the language of my first message." The remaining drift after a carry-out is small but real; a later lot may measure more (more runs, `coder-large`).

## D-055 The living answer (Lot P2s): the owner's answers and the choices within the lot

2 December 2026, start of Lot P2s (built in the working tree of `develop` at `77a34e4`, which holds the merge of P2t; the owner creates `feat/p2s-living-answer` from it). Baseline 676 tests. The owner chose every recommendation of the three open questions and the single exception: **(1) plain words**, one per phase, the variety coming from the tool's target shown beside the word (no rotating set of livelier words); **(2) `full` is the default display**; **(3) the thread folds into one line when the answer ends** and opens on a click. The only existing test changed, with the owner's approval and after the search of lessons 30 and 33: `test/manifest.test.ts` (the version 0.12.0, "exactly the six settings", the default of `progressDisplay`). The seconds stay visible from the first second, so the three tests that pin "word (N s)" are unchanged.

**The reference** (the owner asked that Claude Code's extension for VS Code be consulted, with its screenshots, and that our colours and logo be used). Read on 2 December 2026: its documentation (`code.claude.com/docs/en/vs-code`, `interactive-mode`, `settings`) and the three screenshots of its VS Code page. **Taken, as ideas only** (never its code, text or images): a line of text and a mark per step, a bold verb with its target in a monospace face, a status line at the foot of the answer that names the work ("Pondering..."), a thinking block folded behind a label ("Thought for 12s"), tool calls and thinking folded behind expandable rows in its Focus View, its `prefersReducedMotion` and `showThinkingSummaries` settings, a screen reader hearing a text label instead of the animation. **Not taken:** its star, its words, its colours, its layout. **Ours:** the brand colours of the extension's icon (a blue that turns green: `--cabinet-blue` `#2b6df2`, `--cabinet-green` `#12a67f`) on the line, the nodes and the pulse; three dots in place of a star; a line along the steps (the reference shows a dot per step, no line). The owner's own screenshots of the reference, asked for by the lot file, were not available when the lot was built: the three of the documentation were used, and the owner may send more for the human test.

Choices within the lot (the agent's):

4. **Only what is drawn changes.** The request body is byte for byte the same for the three displays (a test compares them); the saved format stays 2 (`ToolRound.ms` and `AssistantTurn.workedMs` are optional, read strictly and dropped when malformed, so 0.11.0 reads a 0.12.0 file); the log gains nothing (a test puts a secret in the file and reads the log).
5. **The thread is drawn over the existing lines.** The call lines and their container keep their classes and order, so the Accept, Reject, Undo and risk lines and every test of them stay as they are; the line and the nodes are made by the stylesheet (`.answer.threaded`, `.work-body.threaded`).
6. **Folding.** An answer folds its steps only from **3 steps** (`FOLD_MIN_STEPS`): a shorter one reads better open, and the existing test that pins a two-step answer's structure stays true. Calls group from **4** finished calls of one kind in a row (`GROUP_MIN_CALLS`); an edit, a call with Undo or a risk note, a step that wrote text and a call that still runs never group, so what the user must see is never hidden. With the display `off` the steps of the answer that is coming wait behind one line, which is **open while a change waits for the user**.
7. **Times.** A step's time covers its request and its tools; **the time the user takes to decide on an edit is left out**, of the step and of the answer's working time (`session.waited`), so "Worked 2 min 14 s" is the agent's time. A step shows its time from 2 seconds.
8. **The reasoning** goes to the panel bounded (1 200 characters a step, 24 000 an answer, newest steps first; the saved conversation keeps all of it) and only the newest 400 characters of the reasoning that comes, only in `full`; it stays folded behind **Thought** once a step is done, in `full` and `reduced`.
9. **Reduced motion, measured on the real editor, not assumed** (lessons 17 and 38): the webview host page of VS Code 1.148.0 puts `vscode-reduce-motion` on the body when its reduce-motion choice is on (`out/vs/workbench/contrib/webview/browser/pre/index.html`, `initData.reduceMotion`); the stylesheet honours that class and `prefers-reduced-motion`. The human test sets VS Code's choice in the test profile and looks.
10. **The panel was drawn before the owner saw it**: the real page, stylesheet and script rendered in a headless Chrome with a dark and a light theme's colours and scripted states (a throw-away check, never committed); one defect found that way (a line beside the final text of an answer whose steps are folded) was fixed with a test.
11. **Not built:** the server's phases of a request (lot 46d: the slot is `ViewState.activity` and the phase list, one more source, not a rewrite); a per-step time on the stub's side; the reference's Focus View and rotating words.

After the owner's human test (2 December 2026; `docs/human-tests/P2s-living-answer.md`, verdict: passed):

12. **Three display defects fixed inside the lot, before the merge** (the owner chose a small fix on the lot's branch; the version stays 0.12.0 because the lot is not merged yet, and a bump would reopen `test/manifest.test.ts` and the README for nothing): (a) a group that holds a failed call shows it, its node red and its title "Read 9 files · 3 failed" (`PROGRESS_PANEL.groupFailed`); (b) the reasoning of the last step folds into the closing line with the rest of the work instead of standing alone above the final text; (c) the status bar and the model list are refreshed only when a setting that names the server changes (`SERVER_SETTINGS` in `src/extension.ts`), not when the display setting does. No existing test changed; `test/progress-fixes.test.ts` (7 tests) covers them.
13. **The fourth defect, the window that overflows, is not this lot's** (D-056).
14. **A finding about the server, not a defect of the extension:** the server's Lot 57 (its D-132) added one short system message in front of the conversation for the aliases `coder-*`, `cabinet-small` and `cabinet-xxl`, so `docs/IDE-CONTRACT.md` (vendored, byte-compared by `test/guards.test.ts`) is behind the server's copy and the contract guard fails until the owner copies the server's file over (a commit of its own, as in D-050's precedent). The extra message is a few tokens and changes nothing in the panel's budget.

## D-056 The window never blocks the work, checkpoints that survive a reload, and the order of the next lots (2 December 2026)

Decided by the owner right after the human test of Lot P2s, in these words (translated): the window overflow "must never happen in production, the agent's work is incomplete and the session is blocked, which is unacceptable for a product of this type, on a machine with 128 GB of unified memory"; and the panel must offer **the same services as the reference's extension for going back on a prompt of the session**.

**The finding (measured, in the saved conversation of the test).** At the 15th and 16th steps of one answer the model wrote a whole file into the arguments of `propose_edit` (20 371 and 40 781 characters). The window budget of Lots P2b, P2d and P2r masks old tool **results** and summarises old steps, but **never touches the arguments of a call already made**, and the newest steps are always sent whole: those two calls alone (61 152 characters) were above the request limit (58 982 characters), nothing was left to shrink, and the engine's refusal `context_too_large` (36 357 tokens estimated for 32 768) stopped the work after one summary. The owner's observation that the server was measuring the models' reasoning levels explains the very slow steps (106 s and 222 s) and may have made the model write more; it does not explain the refusal.

**The decisions.**

1. **A lot of its own, `P2w`, "the window never blocks" (0.13.0)**, before anything else: the arguments of earlier calls are masked like results (a failed or old edit keeps its path and its size, never its text); a call whose arguments are out of proportion is refused before it runs, with a sentence that tells the model to send a few lines around the change; the budget becomes **a ladder** (mask the arguments, mask the reasoning given back, summarise the open answer's steps, summarise the earlier messages) and the engine's refusal climbs one rung instead of ending the answer; the last rung, never a dead end, goes on **in a fresh window** with a hand-over of what is done and what is left, by itself; a test makes a scripted model write 40 000 characters into one edit and requires the answer to finish. The server's window of the model (up to 131 072 tokens for `coder-medium`, by the server's own command) is a lever for the **owner** to use on the server, never a substitute for the fix: any window can be overflowed, and the extension never changes the server.
2. **A lot of its own, `P2k`, "checkpoints and going back" (0.14.0)**, after P2w. What the reference's documentation says (read on 2 December 2026): every prompt creates a checkpoint of the files its tools edit; the snapshots of the last 100 are kept, about 30 days, with the conversation, so a resumed session can still go back; the extension's rewind button on a message offers **Fork session from here**, **Rewind code to here** and **Fork session and rewind code**; the terminal's menu adds **Restore conversation**, **Restore code and conversation**, **Summarize from here** and **Summarize up to here**; not tracked: commands run in a shell, files changed outside the tool, links; permanent history is the version control's. Ours is simpler to keep exact: the panel's only writer is `propose_edit`, so every change the agent made is tracked, and a file the user changed since is left alone (`modes.planUndo`'s digest check) where the reference overwrites it. The lot builds: a checkpoint per user message with the previous content of every file the message's edits touched (kept like the conversations, in the extension's private storage, 100 messages and 30 days, **surviving a reload**, which today's in-memory Undo does not), and on each user message the same three actions, plus **Restore conversation** and the two **Summarize** actions on the summary module that already exists.
3. **Privacy (owner's answer: yes, locally only).** D-027 allowed the conversations to be kept; keeping the **previous content of files the agent edited** is new. It is accepted under the same terms: in the extension's private storage for the workspace, written by `src/store.ts` alone, never sent anywhere, never in the log, never in an error message, bounded (100 messages, 30 days), and removed with the conversation; a test puts a secret in a file and reads the log, the output channel and every message.
4. **Small windows are the design case, not an excuse (owner, 2 December 2026, later the same day).** The owner's words (translated): "we must give our users an optimal product despite the possible context constraints; it is hard to compare ourselves with Claude Code, but with real software engineering we can reach good results: let us do everything possible to optimise the results with small windows, even if that means compacting the conversations regularly and proposing plans that split a task over several conversation tabs, or anything else; we must show perfect mastery of our models in our environments." P2w and every later lot are planned from a window of 32 768 tokens (and smaller), never from the hope of a larger one: regular compaction, splitting a large task into planned parts the user can run in separate conversations, and measured behaviour of each catalogue model are all in scope. The server's window command (`cabinet models context`) was **not** run on 2 December 2026: the server's own bench of the models' reasoning was running (its gateway measures and the desktop's `model_bench_h`, runners loaded), and the command restarts the engine.
5. **Order (owner's answer): P2w (0.13.0), P2k (0.14.0), then P2e (0.15.0), then P3 (0.16.0).** `docs/SESSION/PLAN-EXTENSION.md` and the prompt files are aligned; each lot starts from `develop` in a new chat tab.

## D-057 The window never blocks the work (Lot P2w): the owner's answers and the choices within the lot

2 December 2026, start of Lot P2w (built in the working tree of `develop` at `7ec48d8`, which holds the merge of P2s; the owner creates `feat/p2w-window` from it). Baseline **738 tests, 737 passing**: the contract guard is the expected red of D-055 (14) (the server's `docs/IDE-CONTRACT.md` not copied over yet). The owner chose every recommendation and approved the single named exception, after the search of lessons 30 and 33 (`requestLimitChars`, `OVERFLOW_MARGIN`, `maskToFit`, `maskedResult`, `invalid_arguments`, `text_not_found`, `repeated_call`, `too_many_calls`, `stepsSummary`, `context_too_large`, `overflow`, the tool definitions, the system prompt, the version, the log's reasons): `test/manifest.test.ts` (the version 0.13.0). No other existing test changed.

1. **The bound of one call's arguments: an eighth of the window** at the guard's 2 characters per token (8 192 characters for 32 768 tokens), **a quarter for an edit that creates a file** (16 384), to be checked with the bench. A longer call is refused before it runs (reason `call_too_large`), with a result that tells the model to send the few lines around the change (a long new file in parts), and `propose_edit`'s description says it in one sentence in every mode (`SYSTEM_PROMPT` and its pinned length are unchanged; the tool list of every mode, Manual's included, grows by that sentence, about 40 tokens a request).
2. **The hand-over of the last rung** holds what was done (one line per call: its target and the first line of its result, so the files read, searched and changed, and the changes not made), the last error, and the end of the newest text the model wrote (what it said was left), bounded to a tenth of the window. It is built from the steps, **without asking the model**, so the last rung cannot fail. The user's request is not written again: it is the user message the fresh window keeps.
3. **The panel says nothing** for the arguments, the reasoning and the results left out; a summary is drawn as before; the fresh window adds **continued in a fresh window** to the line that closes the answer (`messages.FRESH_WINDOW_NOTE`), and the hand-over is not counted as a summary there.
4. **The owner's ambition (D-056 (4)): compaction before it is needed and the measure of each model belong to this lot; the plan that splits a large task over several conversation tabs goes to a later lot.**
5. **The order of the summaries when the window overflows: the earlier messages (e), then the answer's own steps (d)**, as the code of Lots P2d and P2r already did (the lot file wrote d before e): the earlier messages are summarised at most once per answer and their loss costs the task at hand least, while summarising the steps first would lose the thread of the task and keep old messages whole.

Choices within the lot (the agent's, measured or forced by the code):

6. **Why the overflow retry of Lot P2r did nothing on 2 December** (found before any edit, lesson 53): the refusal was the server's guard (`estimated_tokens` 36 357, `context_window` 32 768, the `OverflowNumbers` kind `tokens`), and the retry answered only the engine's kind `window`. Every kind now climbs the ladder; the guard's and the engine's lower the measured characters per token (never raise them), the ceiling's (`chars`) does not.
7. **The ladder** (`session.fitRequest`, `climb`, `freshWindow`; the table in `docs/ARCHITECTURE.md`, "The window never blocks the work"): (a) the arguments of every call but the newest step's, (b) their reasoning given back, (c) their results (Lot P2b), all without a request and only when the request is above the limit, so a request that fits is unchanged byte for byte; then one rung at a time, each at most once a step: the earlier messages but the newest exchange, the answer's first steps, every earlier message, the fresh window (then the newest results cut, shorter at each climb). A refusal climbs and sends again (at most 8 times a step); the answer ends only when no rung is left and the request did not shrink. Arguments of other tools than `propose_edit` are left out only above the bound: they are short by nature, and the existing test that makes 30 steps of 3 000-character reads outgrow the window (Lot P2r) stays true.
8. **The hand-over is kept as the answer's summary of its own steps** (`stepsSummary`, its text led by `summary.HANDOVER_LEAD`), because `src/history.ts` is not in the lot's files: the saved format stays 2 and 0.12.0 reads a 0.13.0 file (it sends the hand-over as a summary of the steps). A step's text above the bound is cut to its start in every request.
9. **Compaction before it is needed is built but stays off by default** (`COMPACT_SHARE` 1, `SessionOptions.compactShare`, the bench's `--compact-share`): at three quarters of the limit it adds a summary request to `test/context.test.ts`'s ten reads, whose test pins eleven requests; it becomes the default only after the bench shows it helps, with the owner's go and that test named as an exception.
10. **A user's own message too large for the window** still reaches the server, whose refusal gives the honest sentence with its numbers (the lot file's "before sending" would have meant a second estimate of the server's guard in the panel); the next message goes past it with a summary of every earlier message (a test plays it).
11. **The stub** (additions only): the agent scenario `agent-big-edit` (a read, two edits of `STUB_BIG_EDIT_CHARS` characters in each text, a read, a closing text) meets a guard like the server's (`STUB_GUARD_WINDOW`), which refuses with the guard's numbers. **The bench** gains task 16 (`test/bench/big-edit-task.ts`), `--compact-share` and the counts `refusals`, `rungs`, `argsMasked`, `callsTooLarge`, `fresh`, `largestCall`.
12. **The measure on the Mac's server** (2 December 2026, 23:05 to 23:32, once the owner said the server was free; `GET /health` before, between and after every sitting: version 0.1.15, 22 models, engine process 10949 throughout, so both sittings are valid; files in the agent's scratch folder `p2w-bench/`):
    - **Task 16, `--mode edit`, 2 runs, before (develop with the bench files) and after:** `coder-medium` 2 of 2 right on the edit message before and after, no refusal either way, largest request 15 960 tokens before and 10 735 after; `coder-large` 2 of 2 right before and after, about the same numbers (11 508 and 11 404 tokens). **The bench did not reproduce the overflow of 2 December:** both models wrote edits of a few lines (`largestCall` 183 characters at most), never the whole file, so no rung of the ladder was needed for this task. The proof of the ladder stays the tests behind the stub's guard (`test/window.test.ts`) and the owner's human test; the bench shows that the lot costs nothing in quality or time.
    - **Compaction before it is needed, tasks 12 and 13, `coder-medium`, 2 runs, the server's `src`, `docs` and `tests` at commit `8304e4a`:** off (the default) 11 right, 1 partial, 2 wrong (both task 13, as in earlier lots), median 5 steps and 18 seconds, one engine failure; at `--compact-share 0.75` 8 right, 3 partial, 4 wrong, median 6 steps and 21 seconds, one answer ended by an empty answer on task 12, one step limit and more engine failures on task 13. No window refusal in any sitting; the free rungs and the summaries of the earlier messages held every request within the window.
    - **Decision:** compaction before it is needed **stays off** (`COMPACT_SHARE` 1): at three quarters it made the answers worse on the small window, not better. `test/context.test.ts` is unchanged. A later lot may measure another share or another model.

## D-058 Checkpoints and going back on a message (Lot P2k): the owner's answers and the choices within the lot

3 December 2026, start of Lot P2k (built in the working tree of `develop` at `4dab9fe`, which holds the merge of P2w, `ea22d09`; the owner creates `feat/p2k-checkpoints` from it). Baseline **759 tests, 758 passing**: the contract guard is the expected red of D-055 (14) (checked with `cmp`: the server's `docs/IDE-CONTRACT.md` is still not copied over). The reference's documentation was read again that day (`code.claude.com/docs/en/checkpointing` and `/vs-code`): unchanged since D-056 (2). The owner chose every recommendation of the four questions, and approved the single named exception after the search of lessons 30 and 33 (`undoable`, `MAX_UNDO_EDITS`, `MAX_UNDO_CHARS`, `undoKey`, `appliedEdit`, `planUndo`, `canUndoAll`, `undoEdit`, `undoAll`, `revertEdit`, `FileStore`, the format, the tests that list the store's folder and the children of a user's message): `test/manifest.test.ts` (the version 0.14.0). No other existing test changed.

1. **What is kept: the record of each edit, not the whole file** (the owner's choice, against the lot file's wording "the file's previous content"). For each edit the panel applied (accepted, or applied at once): the text it replaced, the text it wrote, where, and the length and SHA-256 digest of the whole file after the edit and, new, **before** it (`modes.AppliedEdit`, `SavedEdit` with the place of its call). The reason: undoing edit by edit, newest first, each only on a file exactly as that edit left it, never overwrites a change the user made between two edits of the agent, which a whole-file snapshot would; the records are also far smaller (a call is bounded by Lot P2w), and Undo, Undo all and the rewind are one mechanism.
2. **The bounds** (the owner's choice, the reference's plus two): the edits of the newest **100 messages** that changed files (`CHECKPOINT_MESSAGES`), at most **a million characters for one edit** (`MAX_CHECKPOINT_EDIT_CHARS`; a larger one is never kept) and **twenty million for a conversation** (`MAX_CHECKPOINT_CHARS`; the oldest messages' edits go first), the whole record removed **30 days** after it was last written (`CHECKPOINT_DAYS`, at the store's first listing), and with its conversation.
3. **The actions built** (the owner's choice): the reference extension's three in the owner's wording, **Fork conversation from here**, **Rewind code to here**, **Fork conversation and rewind code**, then the reference terminal's **Restore conversation**, **Restore code and conversation** and **Summarize up to here** (`modes.CHECKPOINT_ACTIONS`). **Summarize from here** goes to a later lot: it needs a summary in the middle of a request, a new shape the summary module does not carry.
4. **The button** (the owner's choice): at the right of each user's message, shown on hover and on keyboard focus (`message-actions`, the Undo arrow's icon, so `page.ts` is unchanged); its menu (`message-menu`) is absolute over what follows (D-048), moves with the arrows, closes with Escape (the focus back on the button) and Tab, and stays open across a redraw.

Choices within the lot (the agent's):

5. **Where the record lives**: one file per conversation, `<id>.checkpoints.json`, **beside** the conversation's file in the same folder (not the lot file's sub-folder `checkpoints/`: the guard of `test/panel-guards.test.ts` lets the store write only paths built from its own root, a temporary file or a checked file), written by `src/store.ts` alone (temporary file, flushed, renamed, `0600`), read with `lstat` first so that a symbolic link in its place reads as nothing, removed when the list is empty and with the conversation, and swept at the first listing when older than 30 days or when its conversation is gone (after a minute, so a save on its way is never caught). Its own format (`history.CHECKPOINT_FORMAT` 1, `parseCheckpoints`, strict: one wrong entry refuses the file, whose edits then count as not kept). Its name is not a conversation's, so the listing and every version before 0.14.0 never take it for one. **The conversations' format stays 2.**
6. **Undo survives a reload**: opening a conversation reads its records (`session.loadCheckpoints`, only those whose call is still an applied edit not undone) and gives each its Undo again (`useCheckpoints`, within `MAX_UNDO_EDITS`; the test that pins `keepUndo` and `undoable` is unchanged). An Undo drops the record. `MODE_PANEL.undoGone` no longer says that a reload loses it.
7. **The rewind** (`session.rewindCode`): the records of the message's answer and the later ones, newest first (`modes.rewindOrder`), each through the adapter's `revertEdit` (unchanged: `planUndo`'s digest) after `resolvePath` gives back the very path saved (still inside a workspace folder, no symbolic link on the way); a file the editor's own Undo already put back (`modes.isAsBefore`, the digest before) counts as put back; anything else is **left as it is** and named; an applied edit with no record (too old, too large, made before 0.14.0) is **named as not put back**, never skipped silently. Each edit put back gets Undo's result line and note (`UNDONE_RESULT`, **undone**). A file named by several edits ends where its earliest edit left it (removed when that edit created it).
8. **What the model is told** (D-056 (5)): a checkpoint note (`conversation.CheckpointNote`: `rewind` or `kept`, the paths back, removed, still changed, not put back; never text, since an edit's text may have been left out of the request by Lot P2w) is kept on the conversation's last answer (`AssistantTurn.notes`, at most 10) or, when no answer is left before the next message (a fork or a restore of the first message), on that message when it is sent (`UserTurn.notes`); `conversation.notesBefore` puts its line (`summary.checkpointNoteText`, one bracketed line in the system's words, ending "Read a file again before changing it.") **before the next message's text**, inside the same user message, so no template ever sees two user messages in a row; a summary's transcript keeps it. The line is in `src/summary.ts`, not `src/messages.ts` as the lot file said, because `conversation` reads it and `messages` already imports `conversation` (a cycle), and because `summary.ts` already holds model-facing text under the neutrality guard. A conversation without notes is sent byte for byte as before; the system prompt is unchanged in every mode. A fork (code kept) tells its model which files still hold the later changes; **Restore conversation** too; a fork after a rewind names only what could not be put back. The panel shows the same facts in a sentence under the answer (`messages.describeCheckpointNote`) and as the notice.
9. **The fork** (`conversation.forkConversation`, `session.fork`): a deep copy of the turns before the message under a new id, titled **Fork:** and the original title, with its images (saved again under the new id) and its records; the message's text and images back in the composer; the original is saved only when a rewind changed it. **Restore conversation** (`cutConversation`, `session.restore`) cuts in place and drops the records and the Undo of the removed turns (their places may be used again).
10. **Summarize up to here** (`session.summarizeUpTo`): Lot P2d's summary request (`summaryRequestBody`, sent once, Stop ends it) of the turns before the message, kept on the last answer as the newest summary with `asked` (read strictly by `history`; a version before 0.14.0 reads it as a plain summary); offered only when something before the message is not yet covered. The panel draws **Summarized conversation** above the message (`ViewTurn.summarized`); the turns stay in the panel and in the file.
11. **While something runs** the menu's actions say why they wait (`busyReason`), the session ignores the message, and a send during an action (`acting`) puts its text back in the input. An action that cannot be used says why (`noCodeReason`, `noSummaryReason`) in place of its line, not in a tooltip (lesson 34).
12. **The log**: one line `call=rewind` per action with `action=` (`CHECKPOINT_ACTIONS`), `files=`, `skipped=`, `missing=` and `fork=1`; never a path. The summary's own request keeps its `call=chat ... summary=` line.
13. **Tests**: `test/checkpoints.test.ts` (37 tests: the pure parts, the file's format, the store, the message, the log, the panel against the stub's `agent-modes` and `agent-edit` scenarios and a scripted model on a real temporary project, the privacy, the webview).

## D-059 The desktop bridge (Lot P2e): the owner's answers and the choices within the lot

4 December 2026, start of Lot P2e (built in the working tree of `develop` at `9f06533`, which holds the merge of P2k; the owner creates `feat/p2e-desktop-bridge` from it). Baseline **796 tests, 795 passing**: the contract guard is the expected red of D-055 (14). **The desktop project had not answered `docs/handoffs/DESKTOP.md`** (its `develop` still at `b77d0aa`, no file naming the extension in its `docs`), so the lot builds **way A alone**, the index read directly, as that file's section 6 says. The owner chose the agent's recommendation on each of the four questions:

1. **Two named exceptions to the untouchable files** (found by the search of lessons 30 and 33 before any edit): `test/guards.test.ts` gains `node:sqlite` in its list of allowed built-ins (one line), and `src/platform.ts`, the only module that may name an operating system's folder, gains `desktopPlaces` and its constants (an addition, nothing changed). The version in `test/manifest.test.ts` (0.15.0) is the lot file's named exception. No other existing test changed.
2. **`node:sqlite` and older editors: a fallback, not a higher minimum.** `node:sqlite` is loaded at the first lookup only (never at the extension's start), and only on a Node that opens a database read only without a flag (22.13 and later; `readOnly` exists since 22.12); on an older Node, or if loading fails, the bridge answers "no desktop here" and `read_file` gives Lot P2b's refusal. The minimum VS Code stays 1.140. VS Code 1.148, the owner's, runs Node 24.22.1 (D-042's study).
3. **No masking of the document text by the extension.** The text goes to the configured server inside the request, as any file's text: it stays on the user's machine and network, the server keeps nothing, HTTPS is available (D-042 (6)). Whether the desktop's own masking applies through a channel of its own stays a question of `docs/handoffs/DESKTOP.md` (way B).
4. **No new tool: `read_file` and `outline` are extended.** A document the desktop analysed is read like a text file of Markdown with a marker line before each page; `outline` gives its sections (or its pages) with their lines; a workbook gives its structure. No argument is added.

Choices within the lot (the agent's, from the desktop's code, read only, and the measures):

5. **A document is found by the SHA-256 of its bytes**, not by its path: the desktop's tables keep it (`documents.sha256`, `doc_text.sha256`, `tabular_inventories.workbook_id`), so a copy of an analysed document inside the project (the usual case for a developer: a specification in `docs/`) is read like the original in the desktop's folder, and a changed file can never meet an old text (D-042 (1) asked for the hash check). The desktop's folders (`settings.json`: `workFolder`, `dataFolder`) and its key rule (`file_key.rs`: the path inside the family's own folder, `/<root>/<path>` inside the other one) only explain a refusal: outside its folders, in them but not analysed, or changed since. The project's path rules are unchanged: a document outside the project is never read.
6. **The desktop's priority, in code** (its `AGENTS.md`; D-042 (5)): `readOnly: true` and `timeout: 0` (a statement that meets the desktop's lock fails in 0 ms, measured, with SQLite's code 5, and the call answers `desktop_busy`); no transaction; a statement per step and 40 pages at most per statement; the connection closed after each lookup; a document's text kept in memory by its SHA-256 (four documents) so that a reading part by part reads the index once. A read-only connection in the desktop's rollback-journal mode creates no file beside the index (a test checks the folder, the bytes and the time). The desktop's own busy wait of 3 seconds (`index_store.rs`) therefore waits at most for one short statement of the extension.
7. **The columns are checked before use** (`REQUIRED_COLUMNS` for `documents`, `doc_text`, `doc_sections`, `tabular_inventories`; `doc_sections` optional) and the text version must be 1; anything else is refused (`desktop_layout`) with a sentence that says to update both programs, never guessed. The test index (`test/support/desktop-index.ts`) copies the desktop's table shapes of 4 December 2026; no test reads a real index.
8. **The tables read are the four above only.** `whole_document_parts` (the desktop's summaries of a long reading) is not read: it holds summaries a model wrote with the desktop's own masking and plan, and the coding agent reads the text itself by sections; `document_cards` is not read either. A later lot may add them once the desktop names a contract (way A's versioned contract or way B).
9. **Workbooks: the structure only** (sheets, data rows, columns with their types and units, from `inventory_json`), never a cell, a distinct value or a formula; the result says that values, totals, counts, averages and groups are computed exactly by the desktop application, and not to guess. The deterministic engine needs the desktop's channel (way B), which does not exist yet.
10. **The texts the model reads** (in `tools.ts`, under its neutrality guard): every refusal names "the desktop application of this assistant", says what to do there (put the file in its folders, run Analyse, analyse again, open it to see why), and ends with "do not suggest another program" (Lot P2b's human test: a small model sent the user to "a PDF viewer"); Lot P2b's refusal for a machine without the desktop says the same. The first part of a long document says that `outline` lists its sections and that the desktop application does a summary of a whole document or a question over many documents well. No product name and no profession appear (D-041 (4)).
11. **No new setting** (the list stays six): the bridge is active only where the desktop application's index exists, reads only, and only for a file the model names inside the project.
12. **The log** says `via=desktop` for a call answered from the desktop and the reason of a refusal; never a path, a title or the text (a test puts a secret in a document and reads every log line and every state the panel receives).
13. **`read_file`'s description names the documents it reads** (one sentence, about 30 tokens in every request; no existing test pins it), and **every refusal says "Call it the desktop application of this assistant, without giving it another name"**: both decided by the measure below.
14. **The measure** (4 December 2026, 09:00 to 09:09, the owner's go; the Mac's server 0.1.17, 22 models, engine process 78526 before, between and after both sittings, so both are valid; files in the agent's scratch folder `p2e-bench/`). Bench tasks 17 to 19 (`test/bench/document-task.ts`: does `src/limits.ts` match a 12-page specification in PDF, two facts on pages 7 and 10; a workbook's sheets, columns, rows and the total of a column; a summary of a PDF never analysed), 2 runs each, three builds: **before** (`develop` with the bench files), **after without the desktop** (the new refusals), **after with the bridge** (`--desktop`, over an index the bench builds). Right answers of 6, scored again by the final check (calibrated twice on real answers, lesson 39: a value in a table row, a page in a column of its own):
    - first sitting, `read_file`'s description unchanged: `coder-medium` 0, 0 and 0 (it never called `read_file` on a PDF or a workbook: "I can't read PDF files"); `coder-large` 0, 2 and 4 (it read the PDF and answered task 17 right twice, but proposed a Python script with `openpyxl` for the workbook without trying `read_file`, and named the desktop application "Cursor" or "Coder");
    - second sitting, with the sentence in the description and the refusals' new ending: **`coder-large` 0 before, 2 without the desktop, 5 with the bridge** (17: 2 right; 18: 1 right, 1 partial that also proposed Python; 19: 2 right, the application named as told); `coder-medium` 0 before, 0 without, 1 with the bridge (it now reads the documents but misreads them: once 32 KB and 5 retries, invented; once page 11 for page 10; it answered "I can't read the workbook" after the tool had given its structure). The small model's reading of documents is a limit of the model, not of the bridge; the human test used `coder-large`.
15. **The human test passed** (4 December 2026, `docs/human-tests/P2e-desktop-bridge.md`, run record): the real desktop's index read from copies in a project, by sections and pages, a workbook's structure, a document never analysed pointed to the desktop; the overlap with a running Analyse was not shown (its Analyse took 5 seconds, lesson 56).
16. **The deterministic engine stays with the desktop (the owner, 4 December 2026).** Asked why the extension does not query the engine directly, the owner kept the agent's recommendation: the engine is Rust code inside the desktop application, reachable only through a channel the desktop offers (way B, still unanswered); recomputing totals in the extension from the desktop's cached cells would make a second engine that drifts from the first, against D-042 (3). The routing to the desktop application stays; the owner decides later when to ask the desktop project to open the channel, and asked to be told of any unanswered question to another project (lesson 57).

## D-060 Roles from the server's catalogue (Lot P3): the owner's answers and the choices within the lot

4 December 2026, Lot P3, on `feat/p3-agents` from `develop` at `7b5f05d` plus the owner's copy of the server's contract (its D-133, reasoning levels: a picker for them is a candidate for a later lot). Baseline 828 of 828. **Named to the owner at the start (lesson 57):** the desktop project had still not answered `docs/handoffs/DESKTOP.md` (way A's versioned read contract, way B's channel), its `develop` unchanged since 29 November 2026; a short prompt for the desktop's chat was given to the owner, who carries it when they choose. The owner chose the recommendation on each open question:

1. **The mapping of a role's tool names** (the contract leaves them opaque): `read` gives `read_file`, `list_files`, `outline`; `search` gives `search_text`, `find_files`, `find_symbol`; `edit` gives `propose_edit`; `image` gives `view_image`; the panel's own names are accepted exactly; `*` or an empty list (the server serves an absent list as empty) keeps every tool; an unknown name is ignored; a list of unknown names only leaves no tool, and the role is then a plain chat with its instructions. The filter applies to the mode's tools, so a role never gives back a tool the mode removed; a call to a tool the role does not allow is refused `role_tool`.
2. **The bound of a role's instructions**: an eighth of the window at the guard's 2 characters per token, as the memory file (8 192 characters for 32 768 tokens), cut after a whole line with a note.
3. **The old identifiers removed**: the commands `syncAgents` and `removeSyncedAgents`, the synced `.github/agents/cabinet-<id>.agent.md` files and the planned module `agents` were for the editor's chat, which the extension left (D-034); they are gone from the tables of `AGENTS.md` and `COMMON-RULES.md`. The new row "Roles (P3, D-060)" names what replaces them.
4. **The log**: `role=1` on a chat request with a role in force, never the id; `call=agents` with `roles=` and `dropped=`.
5. **Measured** (4 December 2026, the owner's go for each sitting; the Mac's server 0.1.17, 22 models, engine process 353 before, between and after all four sittings, so all are valid; `coder-medium`, bench tasks 1 to 4, 2 runs each, the bench's catalogue `test/bench/roles-catalogue.json` installed by the owner; files in the agent's scratch folder `p3-bench/`; every answer read, lesson 48). First sitting, the rule of the time ("the language of the user's own messages"): without a role 4 right of 8 (one engine failure), English 8 of 8; the reviewer (tools `read`, `search`) **7 right of 8**, English 8 of 8; the reviewer with its instructions in French 6 right and 2 partial, **French 8 of 8** to English questions. A role adds 471 characters (about 120 tokens) to the system message but the reviewer removes the edit tool's 888 characters of definition: its first request was 69 tokens smaller. A role without an edit tool still answers right. The drift of the language led to D-061.
6. **Within the lot**: the role is per conversation (`Conversation.role`, optional, format 2 unchanged), kept after reload, copied by a fork, untouched by a restore; a new conversation has none; it cannot change while an answer runs. A role that has left the catalogue stops applying but stays saved. Its preferred model is chosen when the server lists it (and remembered, as a pick of the model). The catalogue is read after each model refresh and each time the role menu opens (so a change on the server shows without a reload); any failure is an empty catalogue, without a notice. **With no role to offer the chip is hidden** rather than showing "No role" alone (the lot file said "only No role"): nothing to choose is shown as nothing. The instructions are shown on request in a read-only editor tab, never sent to the webview. **The administrator's file is `{"agents": [...]}`**, not the shape of the answer (lesson 58); the sample is `docs/samples/ide-agents.json`, the stub's `--agents FILE` reads that shape.

## D-061 The answers' language follows the desktop application, else English (the owner, 4 December 2026)

During Lot P3's measure (D-060 (5)) the owner set the rule for the whole suite: the desktop application is the user's central interface, it uses the system's language by default (English or French so far), and the models get the instruction to answer in the language set there; the server sets none. The extension's own texts stay English (right for coders). The language the model uses in conversations is **English by default**, unless the user asks for another one in the conversation; and the desktop's language applies when the extension can know it. The owner chose (question dialog) to build it **in Lot P3**, and that **writing in another language does not change it, only asking does**.

1. **Read without a channel.** The desktop keeps its language in its `settings.json` (`"locale": "fr-FR"` on the Mac, the desktop's `docs/LANGUAGE-AND-LOCALE.md`: one variable, owned by the client), the file the desktop bridge already reads for its folders (D-059); `extension` reads it at each message, read only. French or English is named; none, a file that cannot be read or another language is English. Way B is not needed for this.
2. **Named in the prompt**: the last sentence of every system prompt is now "Answer only in <language>, even after many tool results, unless the user explicitly asks you to answer in another language." (`SYSTEM_PROMPT` 723 characters; the owner's go for the pinned length in `test/tools.test.ts`). A plain chat sends that sentence as the panel's system message (the owner's go for `test/session-images.test.ts`, whose plain-chat requests now have the user's first message at index 1). A role's part names it again after the instructions. The plan's carry-out text no longer asks for "the language of my first message". The log says `lang=fr`.
3. **Measured before kept** (same sittings as D-060 (5), the owner's go for each): (a) a sentence after French instructions, "Whatever the language of these instructions, answer only in the language of the user's own messages", kept the answers French (8 of 8) and made English instructions drift to German and Spanish (3 of 8): dropped (lesson 59); (b) the named language alone: without a role English 8 of 8 (7 right); the desktop in French **French 8 of 8** to English questions (6 right, 1 partial); the reviewer English 7 of 7 (one engine failure); the reviewer in French still French 5 of 8; (c) the named language also repeated after the role's instructions: **the reviewer in French English 8 of 8** (6 right), the reviewer in English 8 of 8 (6 right, 1 partial). Kept: (b) with (c).
4. **Not measured**: the desktop in French with a role written in English (the human test plays it, the Mac's desktop being set to French), and a user who asks for another language mid-conversation.

## D-062 File references with @ in the composer: the reference's behaviour, the owner's answers and every deviation (Lot P2f, 4 December 2026)

The owner's rule for the lot: stay as close as possible to the reference extension (read on 4 December 2026 in its installed code, its documentation and its changelog; the table of `docs/SESSION/SESSION-P2f-mentions.md`); a deviation only when a small window or a binding rule of this repository forces it, and each one named. The owner answered the seven open questions with the recommended answer each time (question dialog, 4 December 2026).

1. **How a mention reaches the model.** A block before the message's text, in the same user message, under one lead sentence in our own words; kept on the user's turn (`UserTurn.mentions`, optional, read strictly by `history`, format 2 unchanged: 0.16.0 reads such a file and sends the message without the block); the text is the one `read_file` gives for a range and `list_files` for a folder (`tools.excerptResult`, `listingResult`, shared). A request with no reference is byte for byte what it was (the goldens did not change).
2. **The budget.** The reference's ceilings (25 000 tokens, 256 KB a file) with the window's share below them: a quarter of the window for all the references of a message and half of that for one, at the guard's 2 characters per token (16 384 and 8 192 characters for 32 768 tokens; `mentions.mentionBudget`, floor 1 000). A file too large for its share is never cut silently: a pointer line with its size in lines and characters says to read it in parts with `read_file` (`outline` shows its parts). A range always gets exactly its lines, as many as fit, with where to read on. An image goes with the message to a model that can see (counted among the 8), otherwise a pointer line; a PDF or an office file is a pointer line that names the desktop application's way (D-059); another binary file and a file too large to be read are pointer lines.
3. **Where the menu's files come from.** The editor's `workspace.findFiles(glob built from the query, the reference's fixed exclusions, 400)`, the folders derived from the paths, sorted by path, at most 100 rows (`fileindex`); the tools' own walk only for the tests and the bench. A query with a `/` that names a folder lists that folder's entries. **Measured** on the agent's side (a copy of the desktop project, never changed): the tools' walk of the large copy took about 150 ms for 2 549 files and filtering paths for a query at most 0.2 ms, so the menu's own work is negligible; the time of the editor's `findFiles` on the owner's editor is **not measured by the agent** (the bench has no editor): the log line `call=mention_menu ms=` of the human test gives it, and a menu that proves slow is a finding for the next lot, not a guess here.
4. **A file that may hold secrets, mentioned on purpose.** It is read, as the reference reads it; the menu never lists `.env` files; the edit safety check of D-054 is unchanged.
5. **The instruction files of the folder.** For each file or folder referred to, the `AGENTS.md` (else `CLAUDE.md`) of its folder and of every folder above it **below** the workspace folder's root (the root's is the project memory, D-046), once each, outermost first, inside the same share, cut at a whole line, under a header naming their path; they are added to the block and are not marked. Their cost on the bench is to be read from task 20 to 22 with `--mentions` (not run: the owner's go is needed before any sitting).
6. **A file with unsaved changes in the editor.** The saved file is read (the reference's way); the mark says the editor holds unsaved changes.
7. **A path outside the workspace.** Written as the reference writes it and **not read**, with a sentence (deviation (b) below).
8. **Counted as read.** A reference that gave a file's text (`mentions.gaveContent`: whole or in part) makes `session.wasRead` true for that path; a pointer does not.
9. **In the window.** The bodies of the references of the messages before the newest are left out at the `results` rung (the header stays: the model knows what was shown), the newest message's block is cut only by the last rung; the summary of the earlier messages and the hand-over keep one `Referred to:` line per reference, never a body. In practice the summary of the earlier messages is asked first, at the start of a step, so on a conversation of twelve messages that each refer to a file of 7 000 characters (the session test) the earlier messages stand as a summary and no request goes past the window's share.
10. **The marks.** The draft's references are looked at by metadata only (a moment after typing) and drawn beside the images waiting, with what the model will get (**whole**, **part**, **not read**, **outside the project**, **unsaved changes**); under a sent message they are small marks, and a click opens the file at its first line (a folder: the Explorer) by the place `{turn, mention}`, never a path from the webview. A reference that does not exist shows nothing and is sent as plain text.

**Deviations from the reference, each named to the owner:**
(a) the window's share below the reference's ceilings (a 32 768-token window cannot hold 25 000 tokens);
(b) a path outside the workspace is not read (the panel's path rules, D-030);
(c) `files.exclude` and `search.exclude` are **not applied**: the guard test (`test/guards.test.ts`, "changes no setting that is not its own") allows `getConfiguration` only for the extension's own section, and the editor's search is called with the fixed list as its exclude, so the editor's own default excludes do not apply either;
(d) the `.gitignore` is applied by the extension after the search (the pinned `@types/vscode` has no `findFiles2`): the one at the **root of each workspace folder** and `.git/info/exclude`, a path under an ignored folder being ignored; **not** the nested `.gitignore` files nor the user's global one;
(e) the menu writes a name that has no `/`, `.` or `~` (`Makefile`) quoted, `@"Makefile" `, because the typed-mention rule would not take it for a path otherwise;
(f) a path that holds a `#` is not offered (the `#` is the range's);
(g) the files open in the editor are listed first (the reference sorts by path only);
(h) a reference that does not exist shows no mark and no sentence: it stays plain text (the reference's behaviour for it is not known from what was read);
(i) the editor's search has no time limit here and always answers `complete: true`; only a failing search says the menu is incomplete.

**Not built, named as candidates for a later lot** (the owner chooses): the open file and the selection, Alt+K, the Explorer and Source Control menus and drag and drop (Lot P2g); `@terminal`, `@browser`, symbols; **Fix with** on a diagnostic and a `diagnostics` tool (the useful one); the notebook cell.

**The human test (5 December 2026, `docs/human-tests/P2f-mentions.md`)** passed after two fixes: every mark of a reference inside the project opens (an image or a PDF through the editor's `vscode.open`, as a double click in the Explorer), and a text the extension puts back in the composer (a fork, a restore) has its references marked again, a new conversation clearing them (lesson 61). The editor's file search answered the menu in 2 to 18 ms on the test's small project; a project of thousands of files is still to be seen. With `coder-medium` a PDF's pointer line did not lead the model to call `read_file` or to name the desktop application: a more direct sentence is a candidate, to measure on the bench before it is kept.

**Unanswered questions to other projects**, raised at the start of the lot and not blocking it: the desktop's way B channel and way A versioned read contract (`docs/handoffs/DESKTOP.md`), and the remarks on the server's D-133 (`docs/handoffs/SERVER.md` section 14).

## D-063 The editor's context in the composer: the reference's behaviour, the owner's answers and every deviation (Lot P2g, 6 December 2026)

The owner's rule for the lot is P2f's: as close to the reference extension as possible (its installed code 2.1.337, read on 6 December 2026, never copied; its documentation and changelog, the table of `docs/SESSION/SESSION-P2g-editor-context.md`), a deviation only when a small window or a binding rule forces it, each one named. The owner answered every open question before the lot (6 December 2026) and asked for it to run without a pause up to the human test.

1. **What goes with a message.** The selection's text under a sentence naming the file and the lines (`@`-style range, `lines A to B of path`), or, without a selection, **one sentence with the open file's path only** (the reference's words in substance: "This may or may not be related to the current task"), never its content. With **every** message, as the reference (the owner's answer 4); read at the moment of Send. One record of kind `selection` or `open_file` on `UserTurn.mentions`, first in the message's block, before P2f's references (format 2 unchanged; `history.MENTION_KINDS` lengthened). A message without it is byte for byte what P2f sent.
2. **The pill and its X.** The pill names the file (and `#from-to` for a selection), never a path. The X, and Backspace in an empty input, leave the context out of **the next message only**; a selection's X leaves the file's sentence; another selection or another file brings it back (the reference's).
3. **The settings** `assistantCabinetCoder.attachOpenFile` and `.attachSelection` (both on, machine scope), read at each look; Alt+K and Add to Chat do not depend on them.
4. **The editor's exclude settings** (the owner's answer 1): `files.exclude` and `search.exclude` are **read, never changed**, by one named exception of the guard test (`getConfiguration("files")` and `getConfiguration("search")` only, for `exclude` only), and applied with the root `.gitignore` to the open file and the selection (their path only, with a sentence saying the project's settings leave the text out) and to P2f's `@` menu. **This closes D-062 deviation (c).**
5. **No folder, or an untrusted window** (answer 4): the open file and the selection are attached, by the editor's absolute path when no folder holds the file; reading the active document needs no file system.
6. **Alt+K** (Option+K on macOS, `when: editorTextFocus`, as the reference): the command **Insert @-Mention Reference** puts `@path#a-b` (or `#n`, or the bare `@path`) at the composer's caret and reveals the panel; a selection that ends at column 0 ends on the line before; the path is relative to the first workspace folder that holds it. A path with `#` or `"`, spaces at its ends, or a home path cannot be a reference (the reference's refusal): one warning with the count.
7. **Add to Chat** in `explorer/context` (`!explorerResourceIsRoot && resourceScheme == file`) and `scm/resourceState/context` (on a `file:` repository), hidden from the palette, as the reference: one reference per item, several at once, the same path once.
8. **References that arrive before the view** (the reference had a race here): `insertIntoComposer` queues them in order while the view is hidden or loading (`MAX_QUEUED_INSERTS` 100) and adds them to the draft at its `ready`, then marks it (lesson 61).
9. **The drop** (answer 2, no throw-away probe): built for every format the reference reads, in its order (`application/vnd.code.uri-list`, then `resourceurls` and `codeeditors`, then `text/uri-list`; the system's `Files`), on the whole view, with an overlay and a hint to hold Shift (at most once in five seconds) after a quick pass without it. The webview reads no name: it passes the addresses on (`dropFiles`, at most 100 of 4 096 characters); `mentions.pathFromUri` keeps `file` and `vscode-remote` addresses only, cuts a query and a fragment, decodes, and makes the path relative. The log line `call=drop` counts `drop=` addresses, `insert=` and `skipped=`, so the human test's Part 5 shows what the editor 1.149.0 really delivers. If nothing arrives from the Explorer or a tab (reported for VS Code from 1.140, `microsoft/vscode#339036`; the Shift rule is VS Code's, `microsoft/vscode#346855`), Add to Chat and Alt+K are the ways and nothing else is invented.
10. **The window.** A selection takes at most **an eighth of the window** (`SELECTION_SHARE` 8 at the guard's 2 characters per token, 8 192 characters for 32 768 tokens, between 1 000 characters and 256 KB), cut at a whole line with a sentence that says where it ends and that `read_file` reads the rest; the references with `@` share what is left of their quarter. The test of lesson 51 (the largest selection, the open file and five large references in a 32 768-token window) finishes.
11. **Counted as read.** The selection's file counts as read for Edit automatically, as a reference's whole text does (P2f's `gaveContent`).

**The bench (6 December 2026, Mac 0.1.17, `docs/handoffs/SERVER.md` section 15).** Task 23 (the played editor: `src/pricing.ts` open, lines 10 to 14 selected, 309 characters sent): with the context 4 right of 4 (`coder-medium` 4 steps, `coder-large` 2), in words 3 of 4 (`coder-medium` one partial without the quantity; `coder-large` 3 steps). P2f's tasks 20 to 22 with `--mentions`: 12 right of 12 on both models. The cost of the context is small (309 characters for ten lines); with it `coder-medium` still looked for the file with `find_files` or `list_files` before reading it, although the sentence names its path: a candidate for the panel's prompt, measured before it is changed. No engine failure, no refusal; the server unchanged before and after.

**Deviations from the reference, each named to the owner:**
(a) the selection is bounded by the window's share (the reference sends it whole; a 32 768-token window cannot);
(b) a folder dropped or added has no trailing slash, as the reference's code (the session prompt said "with its trailing slash"; the reference's code wins); a bare name with no `/`, `.` or `~` is quoted (`@"src"`), so that P2f's parser reads it as a reference (D-062 (e));
(c) there is no **Add to Chat** in the editor tab's context menu (the reference has none);
(d) the warning for a path that cannot be a reference gives a count, never the path (this repository's privacy rule);
(e) an untitled document gives its selection only (it has no path to name as an open file);
(f) a file from the system's file manager outside the project, dropped with Shift, is attached as the paper clip would (a picture to a model that can see) instead of written as a reference the panel would not read (P2f's deviation (b));
(g) the X also clears after a send that did not use it, so "the next message only" holds;
(h) the reference's `when` conditions on exclusions are not followed for the menus (the menus show on every file of the disk);
(i) `text/uri-list` is read last, as a fallback, and a reference that would touch a word gets a space before it;
(j) a saved conversation from 0.18.0 opened by 0.17.0 drops the context records of such a message whole (the message's text stays);
(k) the reference's `vscode-remote` addresses are tested as pure functions only, never in a real remote window;
(l) a file the `.gitignore` leaves out gives its path only as context, but the model's `read_file` still reads it when asked by its path (the tools' rule since P2c: `.gitignore` is honoured by listing and search only).
(m) **fixed during the human test (6 December 2026):** on macOS, VS Code 1.149.0, Alt+K ran the command and nothing came (the editor gave no active file at that moment; the exact cause was not found). Alt+K now falls back on the facts of the editor's last look, the file and lines the pill shows (never a selected text is kept), and a key that finds nothing logs `insert_reference insert=0`;
(n) **fixed during the human test:** a drag from the Finder gives the webview files without an address; a file that is not a picture was attached as one and drew "This model cannot see images". Now only pictures are attached and any other file gets `EDITOR_PANEL.dropNotReference` (use Add to Chat). A drag from the Explorer or a tab delivered nothing to the side-bar view, with or without Shift (no drop event reached the webview); Add to Chat and Alt+K remain the ways.

**Not built, named as candidates for a later lot** (the owner chooses): **Fix with** on a diagnostic and a `diagnostics` tool; the notebook cell; `@terminal`; the other open tabs sent to the model (only the active file goes, as the reference); a click that brings a removed pill back.

## D-064 The code models' menu, the reasoning level, the server's hard cases and Linux (Lot P4a, 6 December 2026)

6 December 2026, Lot P4a, on `develop` at `d217a00` (P2g merged). Baseline 1 060 of 1 060; at the end 1 093 of 1 093, then 1 094 of 1 094 after the human test's fix (10). **Named to the owner at the start (lesson 57):**

- the desktop's way A and way B (`docs/handoffs/DESKTOP.md`), still unanswered;
- the two remarks of `docs/handoffs/SERVER.md` section 14 on the server's D-133, unanswered, with the server's `CODER-EXTENSION.md` still ending at section 8.

The owner chose the recommendation on each open question (question dialog):

1. **The model a new profile starts on.** It is the server's default model (`/health` `default_model_alias`, the server's `docs/CONTRACT.md`) when it is in the coding range. Otherwise it is the first model of the range in the menu's order, and otherwise the first model listed. `/health` is read only when the range is not empty and no model was chosen yet; if it fails, that read is skipped. The panel's existing preference (the last model chosen) wins over all of these. On the Mac's server the default `cabinet-small` is in the range (16 GB, rank 2).
2. **Where the level is chosen: an "Effort" row in the modes menu**, as the reference's.
   - The row shows **Auto** and one choice per word of the card's `levels`, in the server's order; Auto names the card's `default` ("Auto (Low)"; each word is shown with a capital).
   - The choice belongs to the conversation (`Conversation.effort`, optional, format 2 unchanged), is saved, is copied by a fork and is reset to Auto when the model changes (by the select or by a role's model).
   - The row is hidden for a model with fewer than two levels. The mode chip shows the level chosen.
   - Auto sends **no** `reasoning_effort`, so the request is the administrator's, byte for byte (the goldens did not change).
   - The level goes with the agent's steps and the plain chat, never with a summary request.
   - The choice cannot change while an answer runs.
3. **The range in the menu: a group first, "Tested for coding"**, sorted by `profile_gb` then `rank`, each entry labelled by its alias alone; "Other models" follows. The first build added the memory size ("id · N GB") and a tooltip naming its place; the owner had them removed during the human test (7 December 2026): the group already says the model was tested, and a server only offers the range its own machine can run, so the size is redundant and only widens the menu.
   - A `cabinet-*` alias that is outside the range (`null`, or no field while other models carry it) is the desktop's and is not offered.
   - A server whose models carry no `coding_range` keeps the old flat list.
4. **Task 6 on `coder-medium` and `coder-large`**, on the Mac only, with a warning about the desktop application before each model is loaded (the human test).

**Within the lot:**

5. **A refused level.** The contract answers a word it does not take with `422 invalid_request` (`data.fields` `["body.reasoning_effort"]`). `chat.ts` is untouchable and does not keep `data`, so the panel's rule is this: a request that carried a level and failed `invalid_request`, without a stop, is sent once more without the level. The conversation's choice goes back to Auto, with one sentence (`MODEL_PANEL.effortRefused`).
6. **The words.** Any word of 1 to 16 lower-case letters is shown as it comes (`models.LEVEL_PATTERN`, at most 16 words, duplicates dropped), and an empty list is the same as an absent `reasoning`, as said in `SERVER.md` section 14. A saved `effort` that is not such a word is ignored, never refused. The log carries `effort=` with a word of `log.LOG_EFFORTS` (the contract's five, `xhigh`, `max`), anything else `other`.
7. **The server's hard cases.**
   - (a) **No chat model**: the existing "no model" sentence.
   - (b) **The engine stopped**: the contract's shape is a non-empty list where every card has `tools` and `vision` false and `max_context_window` null, with no unmarked `cabinet-*` (`models.runtimeLooksDown`). It gives `PANEL.runtimeDown` instead of the "no tools" note, and the list is read again at the next message.
   - (c) **`server_busy`**: unchanged.
   - (d) **A gateway restarted mid-answer**: `stream_truncated` is now resent after the pause (it was shown at once). `unreachable` and `provider_unreachable` are resent after the pause too, but only once the answer has taken a step (`session.RECONNECT_CODES`, `resendKind(result, midAnswer)`); before the first step they are shown at once, as before, so a server that is simply off still answers fast. The sentence of `stream_truncated` now says that sending again did not help.
8. **Linux** (task 5). `platform.platformKind("linux")` is `linux`, and the server's configuration folder there is `/etc/assistant-cabinet-server` (the server's `.deb`). The desktop has no Linux place, so its bridge is off there. The message `unsupported_platform` names Windows, macOS and Linux. It is tested by pure functions only; no Linux machine was used. Three existing tests used `"linux"` as the example of an unsupported platform; they now use `"freebsd"`, with the owner's go (lesson 65).
9. **Measured before building the default** (lesson 17; the owner's go for each sitting).
   - **Setting.** The bench with `--effort`, tasks 12 to 14, two runs each, on the server copy at `f6cf1ed`. Server state read before, between and after: 0.1.17, 26 models, engine process 30637 throughout, so every sitting is valid. Every answer was read (lesson 48).
   - **`coder-medium`** (levels `low`, `medium`, `high`, default `low`):

     | Level    | Right / partial / wrong | Engine failures                     | Time for the 16 answers |
     | -------- | ----------------------- | ----------------------------------- | ----------------------- |
     | `low`    | 11 / 3 / 2              | 0                                   | about 2 minutes         |
     | `medium` | **12 / 1 / 3**          | 9, one message ended `empty_answer` | about 7 minutes 30      |
     | `high`   | 10 / 3 / 3              | 7                                   | about 11 minutes        |

     Task 13 fails at every level: at `low` the model gives up after 4 to 7 steps ("I can't read every file"); at `medium` and `high` it goes in circles (36 to 56 steps) and gives an empty answer.

   - **`coder-mini`** (default `on`): `off` 9 / 4 / 3 without failure; `on` 10 / 4 / 2 with one failure.
   - **Kept:** the panel offers no level of its own. Auto (the administrator's level) is the default, and the user raises it for a hard question. The model's reasoning leaked into the answer's text once at `low` and once at `medium`. Both findings went to `SERVER.md` section 16; the drop of task 13 since 0.1.15 (section 13) is the server's to look at.

10. **The human test** (7 December 2026, `docs/human-tests/P4a-reliability-and-models.md`): passed, with two changes made during it and the full suite run again after each (1 094 of 1 094 at the end).
    - **The labels without the memory size** (the owner, after Part 1): see (3).
    - **The mode chip lost its word after a reload.** A `state` message that came before the `labels` message drew the chip's name empty, and the chip kept that drawing because it was redrawn only when the mode or the level changed. The chip's key now includes the word itself, so the `labels` message draws it. The cause dates from P2t; one test of `test/models.test.ts` plays the order state then labels, and it fails without the fix.
    - **Task 6:** `coder-medium` and `coder-large` each passed the panel's three tasks on the Mac (read, search, an edit accepted by the owner), with no engine failure and no resend; `coder-medium`'s task 2 was played at Medium (right, about 2 s, every request `effort=medium`). Reported in `SERVER.md` section 16.

**Not built, named as candidates for a later lot** (the owner chooses):

- a resend of `server_busy` after its `Retry-After`;
- a log count of the hidden `cabinet-*` aliases;
- the Effort row for a model whose tools are off (the modes menu is not shown then, so neither is the row);
- a measure on a real Linux machine;
- the retry note of P2r says "The model engine failed once while writing this answer" also when it was the gateway that went away (seen in Part 4 of the human test); a sentence of its own for a lost connection;
- the "no model" sentence shown as soon as the list is read empty, not only at the next message (Part 6 of the human test);
- the mode chip cut ("Man…") in a narrow panel, seen in Parts 2 and 3 (cosmetic).

## D-065 The feature audit against the reference and the desktop bridge's state: the owner's choices (Lot A1, 7 December 2026)

7 December 2026, Lot A1, on `develop` at `2284813` (P4a merged at `2108e5a`), baseline 1 094 of 1 094. Documents only; the version stays 0.19.0. The report is `docs/AUDIT-FEATURES.md`.

1. **The owner's answers to the lot's three questions** (all three the recommended option):
   - **Scope:** everything a user can do from the reference's VS Code extension, plus the command line's features the extension gives access to; the cloud-only services in one short "not applicable" table (the report's section 2.P).
   - **Method:** the documentation first, every line with its page and the date read (7 December 2026); at the end, at most ten unclear points for the owner to send screenshots of, without hurry and never renamed (the report's section 8).
   - **The desktop project:** read only, `git log` and `git show` on its local `develop`, no fetch.

2. **What the audit found** (the report's section 1):
   - The comparison has 139 lines: 43 the same, 21 partial, 45 missing, 11 deviations on purpose, 9 not applicable, 10 ours only or stricter.
   - On the work with files the extension is at the reference's level. What it lacks is everything that runs something: commands and tests, the editor's diagnostics, git, sub-agents, MCP, hooks and skills.
   - The reference renamed its mode "Edit automatically" to **Accept edits** on 3 December 2026 (its changelog 2.1.335). Ours still uses the old name.
   - The reference reads `CLAUDE.md` first and `AGENTS.md` only when there is no `CLAUDE.md`. Ours reads them in the reverse order (D-046). This is not changed now; it is a choice for a later lot.

3. **The desktop bridge** (the report's section 6):
   - **Way A still reads the desktop's current `develop`** (`67ff40c2`, 7 December 2026). Every table, column, text version, key rule and `settings.json` field the extension reads is unchanged since `b77d0aa`.
   - **One new page origin, `engine_error`** (desktop commit `bcfaa1dd`, 4 December 2026). It is tolerated: the extension shows an empty page with a note.
   - **A dead branch in our code:** `src/tools.ts` tests `origin === "other_ocr_layer"`, but in the desktop that word is a value of the `reader` column.
   - **No answer from the desktop** to `docs/handoffs/DESKTOP.md` sections 5, 7 and 8 (lesson 57).
   - **The owner chose option 1 with option 2:** way A stays as it is for the release, and a small versioned read contract is asked of the desktop now. The request is `docs/handoffs/DESKTOP.md` section 9, for the owner to carry.
   - **Way B, a channel, stays wanted but is not asked.** Its value for a developer is to be measured first (a bench task on a workbook or a CSV beside code).

4. **The owner's choice of lots** (the report's section 5; the plan's section 4):
   - **Before the release, in this order:**
     - **P4c** "the editor's Problems and Fix with" (`feat/p4c-problems`, 0.20.0). It includes the bridge's upkeep: the `engine_error` wording, removing the dead branch, a drift test of the desktop's index layout.
     - **P4d** "the composer as the reference's" (`feat/p4d-composer`, 0.21.0). It includes the mode renamed **Accept edits**.
     - Then **P4b** (1.0.0).
   - **After the release, in this order:**
     - **P5a**, the commands' safety design and their measure. It needs the owner's change of the rule "the extension starts no process".
     - **P5b**, commands in the editor's terminal.
     - **P5c**, reviewing an edit change by change.
   - **Later and not placed:** sub-agents, several conversations and P2p; memory files as the reference's; history and `/` commands; MCP and hooks (only with the owner's change of the network and process rules). Each needs its own measure first.

5. **What this changes:**
   - `docs/SESSION/SESSION-P4b-release.md` is not launched until P4c and P4d are merged. Its baseline becomes P4d's final count.
   - **P4c's prompt file is written in a planning session of its own**, launched in a new tab, before P4c runs. The lot forbade writing a new lot's prompt here.
   - Renaming the mode in P4d changes a label that tests pin. It needs named exceptions, said before the code (lesson 30).
   - **When parallel work is placed**, a question goes to `docs/handoffs/SERVER.md` first: how many editor requests the server serves at once, and how it queues the others. Not asked now.

6. **Screenshots wanted from the owner:** the ten points of the report's section 8. They are taken from the reference on the owner's own machine, sent without hurry, and never renamed. They correct the report's lines where the documentation says too little. They do not hold P4c back.

7. **The owner's screenshots and two requests** (8 December 2026; the report's section 9, all the recommended options):
   - **The screenshots settle points 1, 2, 6, 7 and 8.**
     - The `/` menu's content is known.
     - The mode named **Accept edits** is confirmed, with the modes' own descriptions.
     - The Effort row sits in the mode menu, as in ours.
     - An image sent alone is answered.
     - An image dragged without Shift does nothing.
   - **Two observations, to be studied:**
     - A queued message is sometimes put into the running answer's thread at once, and sometimes waits at the bottom. P4d studies when each happens.
     - A message too long for the window is cut without warning in the reference.
   - **Screenshots 9, 4, 10, 3 and 5 are still to take.** The agent asks for each at the start of the lot that needs it: 9 at P4c, 10 at P5a, 3 and 5 at P5c, 4 at the lot that takes up the plan document.
   - **No long message lost, in P4d:**
     - a warning before sending, which holds the message and proposes to shorten it;
     - if the text is sent anyway and part of it was not taken into account, the panel says so and gives the whole text back.

     P4d grows from about 4 to about 6 hours.

   - **Conversation tabs in the panel, a new lot P4e, between P4d and P4b:**
     - several conversations as tabs above the active one;
     - New opens a tab;
     - closing a tab sends the conversation to History, and reopening puts it back in a tab;
     - a double click renames.

     The planning session studies its feasibility first. If it needs more than one lot, the planning session says so.

   - **A question to the server, now:** `docs/handoffs/SERVER.md` section 17, on several editor requests at once. Until the server answers, one tab at a time may work.
   - **The order before the release becomes P4c, P4d, P4e, then P4b.**

## D-066 The prompts of P4c, P4d and P4e, the tabs in two lots, and the answers of the server and the desktop (planning session, 8 December 2026)

8 December 2026, planning session, documents only, on `develop` at `07f4dd1` then `87263bc`; the version stays 0.19.0 and the count 1 094.

1. **The three prompts are written:** `docs/SESSION/SESSION-P4c-problems.md` (ready), `SESSION-P4d-composer.md` and `SESSION-P4e-conversation-tabs.md` (plans, each aligned at the end of the lot before it).

2. **The tabs' feasibility study** (in P4e's prompt), from the code:
   - one `ChatSession` holds one conversation (57 private fields, shared and per conversation mixed; 17 test files build one), and refuses to open another while an answer runs;
   - a session already lives without a page; one shared `FileStore` queues its writes per file, so several sessions over it are safe; a rename writes the existing `title` (format 2 unchanged); the list of open tabs needs a workspace state key (ids only).
   - **The design chosen for the plan:** one session per tab under a small coordinator; the session is not rewritten.
   - **Two lots:** P4e (0.22.0, about 6 hours, at the limit) for everything the owner listed with **one tab working at a time**; **P4f**, tabs that work at the same time.

3. **The owner's choice (8 December 2026): P4f comes after the release**, with regret. The owner will look at its place again if the server's lot (point 5) lands early.

4. **The server answered** sections 14, 16 and 17 of `docs/handoffs/SERVER.md` (its `CODER-EXTENSION.md` section 9, `2eeb625`, nothing changed on its side):
   - the editor gate serves 1 request at a time by default, 16 wait up to 120 seconds, then `server_busy` with `data.reason` `queue_timeout` or `queue_full`; the order is first come, first served **per request**, so the tabs of one editor and another developer's request take turns step by step;
   - the wait in the line does not count in the 900 seconds; the door is silent while a request waits;
   - a resend after `queue_timeout` is right and harmless (its table: 1 to 3 seconds at random, three times at most; after `queue_full` 15, 30 then 60 seconds);
   - the list of level words is open for a model the server did not measure; an empty list means no choice; the request's word has the shape `^[a-z][a-z0-9_-]{0,31}$`, wider than the panel's;
   - `coder-medium` giving up a long task at `low` is the server's to measure; the reasoning in the answer's text comes from the engine and will not be filtered by the gateway;
   - its proposals, each for a server lot: a wait of the editor's own, a per-caller rule with `user_busy` 429, counts of the line in the busy answer and in `GET /ide/v1/status`, and a measure of two engine slots on the Mac.

5. **Our answer** (`docs/handoffs/SERVER.md` section 18):
   - the panel sends no workstation label today and will send one (a random identifier kept in the extension's storage, never a name, never logged) with P4f;
   - `user_busy` with a flag in `features` is accepted;
   - the two cases' metadata as far as it was recorded (the levels, the reasoning sent back, no "Continue."); the step number was not recorded and is taken at P4c's bench sitting;
   - the panel's silence timer must allow the wait plus the 900 seconds, and asks the server to publish its wait;
   - **the owner says the server has no lot in progress: a server lot for its own proposals can start now.**

6. **The desktop answered** section 9 of `docs/handoffs/DESKTOP.md` (its `docs/handoffs/CODER-EXTENSION.md`, `9d96215c`), accepted by the owner the same day:
   - the read contract, version 1, exists (its section 2);
   - the version marker is ordered, **not built**: a one-row table `read_contract` (`version` for a breaking change, `revision` for an additive one); the extension keeps its `PRAGMA table_info` check and does not read the table until the desktop's file says it is built;
   - way C will go through `generated-files.jsonl`, with a kind of its own for the masked copies; nothing is built before the contract lists the fields;
   - `settings.json` is in the configuration folder and `locale` can be `null`.

7. **Our answer** (`docs/handoffs/DESKTOP.md` section 10, and section 8 corrected):
   - the reader matches section 2 (the four tables, the rule for readers, an unknown origin shown from its text);
   - `platform.desktopPlaces` already opens the right folder on each platform; only section 8's wording was wrong;
   - the `read_contract` table and its rule suit the extension as written.

8. **What goes into P4c because of these answers** (to confirm with the owner at its start): the level word's shape taken from the server; plain words for the origins `engine_error` and `too_long`; an index without a contract table answered "not analysed"; the drift test compared with the desktop's contract file; the step number of an answer that starts with reasoning recorded at the bench sitting. **What goes into P4f:** the label, the resend rule, the timer, `user_busy`, the counts.

## D-067 The editor's problems, Fix with, and the desktop bridge's upkeep (Lot P4c, 8 December 2026)

8 December 2026, Lot P4c, branch `feat/p4c-problems` from `develop` at `6b06572`. Version 0.20.0. **Baseline 1 094 tests, 1 093 passing**: the contract guard is red because the server's `develop` holds a newer contract (its lot 61, D-139); the owner's answer: the copy is updated once the server's lot is done, never by editing the test. At the end 1 143 tests, 1 142 passing (the same guard, nothing else).

**The owner's answers at the start** (question dialogs, the recommendation each time):

1. **The tool's name: `list_problems`** (a verb and a noun, like `list_files`).
2. **An edit whose file has no problem:** the result stays as before, with no line ("no problem" would be a claim nobody checked: the editor may have no checker for that language).
3. **A setting to turn Fix with off:** `assistantCabinetCoder.showFixActions`, `true`, machine scope (the reference has `showFixActions`). It is read at each request of the light bulb, so a change takes effect at once, without a reload.
4. **The drift test reads the desktop's files as they are on disk**, like the contract guard; it starts no process.
5. **Named exceptions** (lessons 30, 33 and 65): the version in `test/manifest.test.ts` and the package name in the README (named by the lot); the log's tool names in `test/agent-guards.test.ts` and the role word `read` in `test/roles.test.ts` (the owner's go at the start); then, met while building, the lists of commands and settings in `test/manifest.test.ts` and of the palette's hidden commands in `test/editorcontext.test.ts` (the owner's go during the lot, as for P2g: the lists lengthened by the new name, nothing removed).

**Measured before building (lesson 17).** Bench task 24 (`test/bench/problems-task.ts`): a small TypeScript project in a new temporary folder; the request adds a required parameter to a function called from its own file and from two other files; the edits are applied for real (`--mode edit`), and the files are checked afterwards by the real TypeScript checker. The editor is played by that checker, for the files the agent edited (VS Code 1.149.0's TypeScript service reports the open files by default) or, with `--problems-scope project`, the whole project. Four arms (`--problems`): `none`, `result` (the errors in the edit's result only), `tool` (`list_problems` only), `both`. Two sittings on the Mac, 15:21 to 15:44, server 0.1.17, 26 models, engine process 30637 at every reading: every run is valid. Every answer was read (lesson 48).

| Arm      | `coder-medium`, right / partial (10 runs) | Errors left, mean | `coder-large`, right (10 runs) |
| -------- | ----------------------------------------- | ----------------- | ------------------------------ |
| `none`   | 3 / 7                                     | 1.4               | 10                             |
| `result` | 6 / 4                                     | 0.9               | 10                             |
| `tool`   | 3 / 7                                     | 1.6               | 10                             |
| `both`   | **8 / 2**                                 | **0.2**           | 10                             |

- **`coder-medium`** never called `list_problems` when the tool was offered alone (0 of 10); with the errors in the edit's result it called it in 5 runs of 10. Median 12 steps and 10.3 s with both, against 10 steps and 7.9 s without.
- **`coder-large`** is right in every arm; both cost one step (median 5 against 4) and about 1.6 s.
- **The project's scope** (4 runs per arm and model): `coder-medium` 1 of 4 with the tool, 3 of 4 with both; `coder-large` 4 of 4 in both arms. No gain worth the editor setting it needs.
- **The level** (`coder-medium`, `--effort medium`, 4 runs each): 4 of 4 right with nothing (median 13 steps, 12.6 s), 4 of 4 with both (median 27 steps, 69.8 s, 19 failed tool calls, the largest request 10 911 tokens). For the server: `SERVER.md` section 19.
- **The cost in the window:** the first request of `coder-medium` is 1 161 tokens without anything, 1 182 with the result's sentence, 1 300 with the tool's definition and its sentence (`coder-large`: 1 741, 1 762, 1 929). The tool and its sentence add 139 tokens, 0.4 % of a 32 768-token window.
- **Kept: both**, as built: the errors in the edit's result and `list_problems`. **Warnings** are counted in the result, never listed (the tool lists them).
- **Reasoning in the answer's text** (owed to the server, D-066 (8)): 0 of the 104 answers read starts with it; nothing to record.

**What was built:**

6. **The module `problems`** (pure): `ProblemSource` (the problems of a file, of every file, and `nextReport`, the wait for the editor's next report on a file), `waitForQuiet` (the wait itself: it ends once the reports have settled for `PROBLEMS_SETTLE_MS` 400, or after `PROBLEMS_WAIT_MS` 3 000, or at once on Stop), the sort (errors first, then file, line, column), the lines (`src/main.ts:4:15 error: message [ts 2554]`, a message folded to one line of 300 characters at most), the bounds (`MAX_PROBLEMS` 50 per listing, `MAX_EDIT_PROBLEMS` 10 per edit, and the result's character budget), and the texts. Every result says where the problems come from: the editor checks the files it has open. The adapter (`extension.editorProblems`) reads `languages.getDiagnostics` for `file` addresses and waits on `onDidChangeDiagnostics`. **The two times are not measured yet** in VS Code (lesson 38): the human test reads them from the edit's `ms=` in the log.
7. **The edit's result.** After `applied` and `applied_at_once`, the result gains `After this edit the editor reports in <path>: N errors.`, how many warnings are not listed, and up to 10 error lines; nothing when the file has neither. A rejected or stopped edit waits for nothing. Undo and the rewind are unchanged.
8. **The tool `list_problems`** (`path` optional, `severity` `error`, `warning` by default, or `all`), read only, offered in every mode including Plan, only when the host gives a source (as `view_image`), with one sentence in the system prompt (another one in Plan). It is a word of the role word `read`. It lists only what lies in the workspace; its note and the log count what the model reads (the filter applied).
9. **Fix with Cabinet Coder** (after screenshot 9 of the audit's section 9.3, sent by the owner the same day). The reference offers **Fix with Claude Code** first in the light bulb's Quick Fix group, and its click puts `Fix this problem in @src/main.ts#L4` in its prompt box, with the problem as a chip above the text ("Problem: Expected 3 argu..."), and the open file's pill; nothing is sent.
   - The panel registers one quick fix (`registerCodeActionsProvider`, kind `QuickFix`) on the errors and warnings of `file` addresses; its command `assistantCabinetCoder.fixWith` is hidden from the palette and checks its arguments (`problems.fixArguments`: a hidden command can still be run by anything).
   - It puts `Fix this problem in @src/main.ts#4` and, on the next line, `Problem: <message>` in the composer, for the most serious problem under the cursor (`fixComposerText`), and shows the panel. Nothing is sent. In a workspace that is not trusted the composer is filled all the same; the tools stay off.
   - **Two deviations, named:** the line is written `#4`, the panel's reference syntax (`#L4` is not read by `mentions`, untouchable here); and the problem is a line of the message, not a chip, since the composer has no chip of text. Both are for Lot P4d (the composer).
   - The log gets `call=fix_with` with `insert=`, `problems=`, `errors=`; never the message, the file or the code.
10. **The stub's scenario `agent-problems`** (a read, an edit that leaves a type error, a fix when the edit's result reports it, then `list_problems`; with nothing reported, a closing sentence at once), played by `test/problems.test.ts` with a problems source of the test.
11. **The desktop bridge's upkeep** (task 6):
    - `engine_error` and `too_long` have plain words in the page marker; any other origin is still shown from its text; the dead `other_ocr_layer` branch is gone (its word stays in the comment of `src/desktop.ts`, the named exception).
    - A needed table that the index lacks entirely is `desktop_not_analysed` (the contract's section 2.1); a table that lacks a column stays `desktop_layout`.
    - **The desktop's lot that builds its marker was found during this lot.** The drift test's check "still not built" turned red at a full run in the afternoon. The desktop's repository was on its branch `chore/index-read-contract`, with that lot's work **not yet committed**: its `CODER-EXTENSION.md` section 3 said "built 8 December 2026", and `index_store.rs` had `READ_CONTRACT_VERSION` 1 and revision 0. Its `develop` still says "not built yet". The marker's shape and rule are the ones agreed in D-066 (7), so the lot's branch for that case applied: `desktop.readsContract` reads `read_contract` behind the existing `PRAGMA table_info` check. No table or no row, read as before; `version` 1, read whatever the `revision`; another version or a table it cannot read, `desktop_layout`. The reader is right before and after the desktop's lot. The drift test now accepts the contract file in both states, and once the marker is announced, it checks the version and the columns `id`, `version`, `revision`. **Later on 8 December the desktop confirmed it built**: merged into its `develop` from its tag `index-read-contract` (its C-1009, C-1010, its `CODER-EXTENSION.md` section 8 "Changes"), carried by its releases 0.2.8 and later, with the same three rules. Nothing is asked of either side.
    - **The drift test** (`test/desktop-drift.test.ts`) reads `../AssistantCabinetDesktop` on disk: the columns of `REQUIRED_COLUMNS` in the desktop's `CREATE TABLE` statements and added columns, `TEXT_VERSION` 1, the settings fields, the identifier, the contract's tables, origins and settings, the marker. Skipped without the repository.
    - The `locale` fallback stays English (D-061; one line in `DESKTOP.md` section 11).
12. **The level word** takes the server's shape, `^[a-z][a-z0-9_-]{0,31}$` (`models.LEVEL_PATTERN`): in the card, the webview's choice and the saved conversation. The log still writes a word outside its list as `other`. No existing test used a digit or a hyphen as a refused example.
13. **The window.** A listing is bounded like any result and masked with the old results (D-057); a project with thousands of problems never fills a request.
14. **The listing names the files the editor checked** (the human test, 8 December 2026; the owner's choice "tell the truth, in this lot"). In Part 2, `coder-medium` changed `linePrice` in `src/price.ts` without looking for its callers: `src/cart.ts` and `src/report.ts` no longer compiled (the checker: two `TS2554`), yet `list_problems` on the project found nothing, since neither file was open, and the model answered "no problem in the project"; the panel's line read "no problem". The extension was faithful to the editor (its own status bar read 0 errors), but the answer misled. Now:
    - `ProblemSource.checked` gives the files open in a tab (`window.tabGroups`; a diff's modified side), the only ones the editor is sure to check;
    - a listing of a folder or the project ends with the open files it checked there (`scopeText`, 20 named at most, `MAX_CHECKED_NAMES`) and `PROBLEMS_SCOPE_NOTE`: the files not open were not checked, their problems are unknown, not absent; to find what uses a changed name or signature, search it with `search_text`. A single file not open: only that it was not checked;
    - the panel's line counts the open files: "no problem in 1 open file", "not checked: no file open", "1 error, 1 other in 3 open files";
    - the system prompt's sentence (`LIST_PROBLEMS_PROMPT`) adds that the editor checks only the files it has open, so the uses of a changed name or signature are searched and updated; the Plan sentence and the tool's description say the same.
    - **Opening the other files so that the editor checks them** is not built: a candidate for a later lot (the owner's choice).
    - **Measured after the change** (bench task 24, scope `open`, 8 December 2026, 20:57 to 21:00, server 0.1.17, 26 models, engine 30637 at every reading): `coder-medium` with both, **6 right of 10** (before, 8 of 10), errors left 0.8 on average (before 0.2), median 11.5 steps and 9.0 s; with the tool alone, 3 of 4 (before 3 of 10); `coder-large` with both, 4 of 4 (before 10 of 10), median 5 steps, 13.6 s. First request 1 344 tokens for `coder-medium` (before 1 300) and 1 973 for `coder-large` (before 1 929): 44 tokens. Of the four `coder-medium` misses, two never searched the callers and two had an edit of a file not read first, which the bench rejects. On ten runs, 6 against 8 is within the spread already seen between the two earlier sittings: **the sentence does not measurably raise the success rate; what it changes is that the listing no longer says "nothing" for files nobody checked.**
    - **The wait after an edit, measured in the real editor** (Parts 1 and 2): 825 to 864 ms from the apply to the result, report included, when the editor reports on the file; an edit of a file the editor has just opened and finds clean waits the whole `PROBLEMS_WAIT_MS` (3 042 and 3 051 ms, two of `coder-large`'s four edits), since VS Code sends no report for a file with nothing to say. The values stay (3 000 and 400); a shorter wait for a clean new file is a candidate.

**Not built, candidates for a later lot** (the owner chooses):

- the problem as a chip in the composer and `#L4` read as a line (P4d);
- the problems of the other files an edit breaks, without the project-wide setting (only the open files are checked; the measure found no gain worth it);
- a mark of the problems in the thread (a problem list is a tool line like the others).

**The partners' answers at the end of the lot** (8 December 2026, before the human test; both checked read only):

- **The desktop** merged its marker into its `develop` (tag `index-read-contract`, its C-1009 and C-1010; releases 0.2.8 and later): item 11's reader is the one it describes. `DESKTOP.md` section 11 says so; nothing is asked of either side.
- **The server** merged its lot 61 into its `develop` (`89bf72a`, the editor's queue for tabs, its `CODER-EXTENSION.md` section 10): flags `caller_fairness` and `queue_status`, `user_busy` 429, the header `X-Assistant-Cabinet-Actor`, the counts in `server_busy`, the route `GET /ide/v1/status` (the contract's new section 8). It reaches the Mac with its package 0.1.18 (the Mac runs 0.1.17). **The vendored `docs/IDE-CONTRACT.md` is copied from the server's `develop`** by the owner (`cp`, checked with `cmp`, a commit of its own, lesson 7): the contract guard is green, the suite **1 143 of 1 143** (then **1 144 of 1 144** with item 14's test and the second copy, below). The panel uses none of the new fields in 0.20.0; what Lot P4f takes is in `SERVER.md` section 20.
- **The server's lot 62** (`coder-medium` at `low`; reasoning in the answer's text) was waiting for `SERVER.md` section 19's metadata. Section 19 has none to give (no answer started with reasoning), so section 20 tells the server not to wait for it.
- **P4f's place** (after 1.0, D-066 (3)) is for the owner to look at again now that the server's part has landed.
- **The server's lot 46e** (the phases of a request, live; its D-141) was merged into its `develop` at 20:56 the same evening, during this lot's human test: the contract changed again (`features.phases`, `stream_options.include_phases`, its sections 2 and 3), so the guard turned red once more; the owner copies it again (its lot is done). Its `CODER-EXTENSION.md` section 11 and `docs/handoffs/CODER-PROMPT-reasoning-and-phases.md` ask the extension to build nothing first, to report to the owner (which lot takes the phases, the words shown, the 900-second timer, the folded line from `timings`, the picker's words), then to answer in `SERVER.md` section 21. The report was made at the end of this lot, nothing built. **The owner's choices** (8 December 2026, evening): the phases go into **P4f**, which moves **right after P4e, before P4b** (it replaces D-066 (3)'s place after the release), tested once the Mac runs server package 0.1.18, with `queued` beats replacing the polling of `GET /ide/v1/status` for a request that asked for phases; the effort picker is worded **Fast** and **Deep**, the level in small, with each answer's measured durations, and without the server's sentence "the same result on short tasks" (bench task 24 says otherwise for `coder-medium`). Written in `SERVER.md` section 21 and the P4f row of the plan.

## D-068 The composer as the reference's: the queue, no long message lost, and the small gestures (Lot P4d, 8 and 9 December 2026)

8 and 9 December 2026, Lot P4d, branch `feat/p4d-composer` from `develop` at `5b15a44`. Version 0.21.0. **Baseline 1 144 tests, all passing. At the end 1 209 tests, all passing.**

**The reference, read first** (`docs/AUDIT-FEATURES.md` section 9.4, its pages read on 8 December 2026). A message typed while the agent runs tools is queued and joins after those tools, in the same turn; while the model only writes its text, it waits for the end of the answer. **Send now** (Ctrl+Enter) stops an answer that only writes. Escape stops (`escapeStopsClaude`, on by default) and the queued messages go next. After a reload the queued messages come back unsent (its 2.1.339). Each has **Remove**, **Edit** and **Send now** (its 2.1.334). **Focus Input** is Cmd+Esc on macOS, Alt+Y on Windows, Ctrl+Esc on Linux. The new conversation's key is opt-in (`enableNewConversationShortcut`, off, Cmd+N with the view focused). A long paste is not folded; invisible Unicode characters are taken out, with a note. A dot on the tab says that an answer finished, or waits, while hidden. The mode is called **Accept edits** since its 2.1.335.

**Study 2, what the panel did with a message too long for the window** (8 December 2026, the stub with a scripted guard of 65 536 characters, window 32 768 tokens; `requestLimitChars` 58 982):

| Case                                             | What happened before this lot                                                                                                                |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Agent path, typed text alone, 20k to 60k chars   | Complete.                                                                                                                                    |
| Agent path, typed text alone, 70k and 150k chars | Failed with `context_too_large`: no rung of the ladder shrinks the typed text; the text stays in the conversation but the composer is empty. |
| Agent path, 6 messages of 30k then 30k           | The `all_messages` summary was used; complete.                                                                                               |
| Agent path, `@big.ts` of 120k chars              | The reference became a pointer (the message held 2 334 chars); complete.                                                                     |
| Plain chat path (tools off), the same history    | No ladder at all: failed (210k chars sent). References are not read without a workspace.                                                     |
| Selection                                        | Cut at an eighth of the window (8 192 chars) with a note; its record says `excerpt`.                                                         |
| Images                                           | Not counted by the guard.                                                                                                                    |

**The owner's answers** (question dialogs, the recommendation each time):

1. The queue joins as the reference's when the measure is good (it was, below); **Stop** and **Escape** send the queue at once; after a reload the queue comes back unsent; **Escape** stops, with a setting to turn it off, `assistantCabinetCoder.escapeStops` (true, machine scope).
2. A **badge** on the panel's icon; the three named exceptions (the lists of commands and settings of `test/manifest.test.ts`, the keybindings of `test/editorcontext.test.ts`, the Fix with texts of `test/problems.test.ts` if task 11 were done); invisible characters taken out as the reference does; the reference's keys.
3. (9 December 2026) **`test/window.test.ts`'s test of a 70 000-character message** sends it with **Send anyway** (`force: true`): the panel now holds it before sending, so the server never saw it; the test's intent (the server's refusal, an honest sentence, the next message works) is unchanged, and a new test covers the hold.
4. (9 December 2026) The measure on the Mac's server, now.

**What was built, and every deviation from the reference:**

1. **The queue belongs to its conversation** (`Conversation.queued`, saved with it, format 2 unchanged, read strictly: 1 to 20 entries of exactly `text` and `at`, else dropped whole), never to the page, so that P4e gives each tab its own. Enter while busy posts `queue`; the list above the composer has Edit (back into the composer, after the draft), Remove and, once, on the newest, Send now (it concerns the whole queue). At most 20 (`protocol.MAX_QUEUED_MESSAGES`); a 21st gets a sentence and stays in the composer. A queue that cannot join goes as one message at the end of the answer, the texts in order with a blank line between two.
2. **Joining** (`session.JOIN_QUEUED` true, kept by the measure): at each request of the loop after the first, the queued messages join the newest step, after its tool results, as one user message under `conversation.JOINED_LEAD` (saved as `ToolRound.joined`, drawn in the thread as "Sent while the agent worked", carried by the summary and the hand-over). **Deviations:** a queued text with an `@` reference waits for the end of the answer (its references are read with a message of its own, never inside a step); a joined message carries no editor context. **Send now** while a tool runs and the queue may join does nothing more (it joins at the next request); otherwise it stops the answer and sends the queue.
3. **No long message lost.** Before anything is sent, the session counts the request as the server's guard does (the system message, the role, the tools, the earlier messages as the panel would send them, capped at the summary's size on the agent path where the ladder can shrink them; the plain chat has no ladder, so its earlier messages count whole), the text and every reference and selection, against `requestLimitChars`. A message that does not fit stays in the composer, whole, with a line of figures (tokens, room, the heaviest part, a larger model of the list when there is one) and **Send anyway** (`send` with `force`). A held queued message comes back after the user's draft. **The whole text back:** under the last answer, when the server refused the message for its size or a reference or the selection did not reach the model whole (`composer.notWhole`), a line and a button put the message's text back in the composer. The reference has no such check: this is the owner's requirement of D-065.
4. **Escape** stops when the focus is in the composer and no menu is open. **Deviation:** the reference also stops from elsewhere in its panel; here the menus own Escape when they are open, and the composer is where the user types.
5. **Keys:** `assistantCabinetCoder.focusInput` (Focus Input, everywhere) and `assistantCabinetCoder.newConversation` (New Conversation, Cmd+N or Ctrl+N only when `assistantCabinetCoder.enableNewConversationShortcut` is on and the view has the focus, `focusedView == assistantCabinetCoder.chat`; nothing while an answer runs).
6. **A picture alone** is sent with no text part (an empty one says nothing); its conversation stays untitled until a text names it.
7. **The badge** (`WebviewView.badge`, value 1) while the view is hidden: an answer ended, or a change waits for a decision; it goes when the view is shown. **Deviation:** the reference draws a coloured dot on its tab; VS Code gives an extension's view only a badge.
8. **Accept edits:** the mode's label (the machine word stays `edit`, so no saved conversation or setting changes).
9. **Invisible characters:** taken out of a pasted text in the webview (with the note "Removed N invisible characters from the pasted text.") and again out of anything sent (`composer.withoutInvisible`, the same list built from the same codes; the zero width joiner of emoji stays). A message of invisible characters only is not sent.
10. **The log:** `call=queue` with `queued=` or `joined=`, `call=held` with `chars=` and `limit=` (and `queued=1`), `call=text_back` with `insert=1`; never a text.

**Measured (lesson 17).** Bench task 25 (`test/bench/queue-task.ts`): a question that needs a tool step ("list the functions `src/inventory.ts` exports"), and, as soon as the first tool runs, a second question queued ("how many lines does the file have"); `--join on` (as shipped) or `off` (the second question sent once the answer ended). 9 December 2026, 09:20 to 09:22, the owner's go; the Mac's server **0.1.19**, 26 models, engine process 11041 before and after: every run is valid. Every answer was read (lesson 48).

| Model          | `--join on`: both questions in one answer | Joined | Steps (median) | `--join off`                                                                 |
| -------------- | ----------------------------------------- | ------ | -------------- | ---------------------------------------------------------------------------- |
| `coder-medium` | **5 right of 5**                          | 5 of 5 | 4              | the first answer partial 5 of 5 (it could not know), the second right 5 of 5 |
| `coder-large`  | **5 right of 5**                          | 5 of 5 | 2              | the same                                                                     |

No engine failure, no refusal: the engine takes a user message after a tool's result. Joining costs no extra request (the second question rides on the step that would come anyway); waiting costs one more message and its round trip. **`JOIN_QUEUED` stays true.**

**Not built, candidates for a later lot** (the owner chooses): task 11, **Fix with as the reference's** (`#L4` read as a line by the references, and the problem as a chip above the composer), dropped first as the lot planned, for want of time; Escape from anywhere in the panel; a queued message's own editor context.

**The partners** (9 December 2026, the owner's message from the server project): **the Mac's AI server (192.168.75.1:1975, which the bench reaches as 127.0.0.1:1975) runs server package 0.1.19** (the server's lot 63, its D-M19). It carries its **D-140** (the editor's own queue, fairness per workstation, `user_busy` on the editor door, `GET /ide/v1/status`, `features.caller_fairness`, `features.queue_status`) and its **D-141** (`stream_options.include_phases`, `features.phases`, the `calling` phase with its `pieces`, `end.timings`), read on the installed server. **Lot P4f and the phases can be tried there now**: the wait for "package 0.1.18 on the Mac" (D-067, the plan's P4f and P4b rows) is over. The server's side is its `docs/handoffs/CODER-EXTENSION.md` sections 10 and 11 on its `develop`; ours `SERVER.md` sections 20 and 21. Nothing is asked of the server by this lot.

## D-069 Conversation tabs in the panel: one session per tab, one tab working at a time (Lot P4e, 9 December 2026)

9 December 2026, Lot P4e, branch `feat/p4e-conversation-tabs` from `develop` at `1db177a`. Version 0.22.0. **Baseline 1 209 tests, all passing. At the end 1 244 tests, all passing.**

**The owner's answers** (question dialog at the start, the recommendation each time):

1. A message sent in a tab while another tab works **waits its turn**, queued in its own tab with a line that names the tab that works, and goes by itself when that tab's answer ends.
2. At most **8** tabs; a ninth is refused with a line that asks to close one.
3. Closing a tab whose answer runs: the editor **asks** (a modal question, **Stop and Close**), then stops the answer and closes; the text received so far is kept, as after Stop.
4. A fork (a message's menu) opens **in a new tab**, right after the original, which stays in its own.

The agent's default, said to the owner at the start: History opens a conversation in a new tab, right after the tab shown; when the tab shown is still empty, the conversation opens in its place.

**The reference, read first** (`vs-code`, "run multiple conversations" and "resume past conversations", read on 9 December 2026; `docs/AUDIT-FEATURES.md` section 9.6): Open in New Tab (Cmd+Shift+Esc) and Open in New Window put another conversation beside the first, in an editor tab or a window; a conversation already open is shown, never opened twice; a blue dot on a tab says that a permission waits, an orange one that the answer finished while the tab was hidden; the history has **Rename**; Cmd+Shift+T reopens a closed tab.

**What was built (design C of the feasibility study), and every deviation from the reference:**

1. **One `ChatSession` per tab under a coordinator**, `tabs.ConversationTabs` (new module `src/tabs.ts`). The session is not rewritten: it gained, by addition only, `startOn`, `working`, `waitingForUser`, `isEmpty`, `shareFrom`, `retitle`, `noteSaved`, `noteRemoved`, `takeTurn` and `close`, and three optional host hooks, `waitFor`, `tabShown` and `workEnded`. The session's existing tests are unchanged and green. Each tab's host is the panel's shared host (`SharedHost`) with its own store, `post` and badge; **the tabs share one `FileStore`** (lesson 24), wrapped per tab so that a save or a removal in one tab updates History in the others. Only the tab shown reaches the webview.
2. **The strip** sits in the header, in the title's place (`title has-tabs`, `role=tablist`); New and History stay where they were. Each tab: a status mark, its title (**New conversation** until the first message names it), a cross. The keyboard walks it: arrows, Home, End, Enter, Delete, F2. **Deviation:** the reference opens editor tabs or windows; ours are tabs inside the one view, as the owner asked (beyond the reference, line B2). Its keys Cmd+Shift+Esc and Cmd+Shift+T are not built (candidates).
3. **A title of one's own:** a double click on a tab's name, or F2, turns it into a box; Enter keeps (1 to 80 characters on one line, `protocol.parseTabMessage`, folded by `conversation.userTitle`), Escape leaves, leaving the box keeps. The title is the conversation's own `title` (format 2 unchanged), saved, shown in History; a title given to an empty tab stays after its first message. **Deviation:** the reference renames from its history; ours from the tab, its word **Rename** kept for the box's label. The method is `retitle`, not `rename`: the page guard forbids a file writer's `rename(`.
4. **Each tab keeps its own** answer, mode, role, model, effort, draft, queue and editor-context choices; the model list is read once and shared (`shareFrom`). A tab shown again is drawn whole (`tabs`, then `labels`, then `state`); the page leaves nothing of the tab left (menus, notes, History, a rename box), and shows the new tab from its end (D-048).
5. **One tab works at a time** (answer 1): `session.working` (an answer runs, a send is on its way, or a message's menu action runs) is what `waitFor` checks. A message of another tab goes to `waitTurn`: queued in that tab's own `Conversation.queued` (P4d's queue) with `TABS_PANEL.waitsFor`; when the work ends, `nextTurn` gives the turn to the tab that waited longest (`nextInLine`). A summary action is refused while another tab works. **The server sees from one window what it saw before:** one request at a time (`docs/handoffs/SERVER.md` section 23).
6. **Marks and the badge:** `working`, `waiting` (a change waits for the user; blue, as the reference's dot), `done` (the answer ended while the tab was not shown; orange, as the reference's), `queued` (a message waits its turn). A change that waits in a tab not shown does not open its diff (`diffLater`) until that tab is shown. P4d's badge now counts the tabs marked `done` or `waiting`. **Deviation:** VS Code gives an extension's view a badge, not a dot (as in D-068 (7)), and the badge now also shows while the view is visible.
7. **Closing** (answer 3): the next tab to the right is shown, else the one to the left; the last tab closed leaves one empty tab. **Deleting from History** is refused while the conversation works in a tab; otherwise the file is removed, then its tab closed. **Order, against the prompt's task 3** ("closes its tab first"): after the confirmation, the tab's saves are flushed, the file is removed, then the tab is closed. The result is the same (no late save can write the file again); the order only keeps the tab on screen until the file is gone.
8. **History** (the agent's default above): a conversation open in a tab is marked (`entry-tab-mark`) and shows its tab; New and History stay usable while a tab works.
9. **After a reload** the tabs come back in their order with the same tab shown: the workspace state key `assistantCabinetCoder.panelTabs` holds `{tabs: ids, active: index}`, ids only, written when it changes, read strictly (`parseSavedTabs` against `store.list`: an unknown or repeated id is dropped; when the tab shown was dropped, the next kept one is shown). A tab is loaded only when first shown (lazy). An empty tab is not kept.
10. **The log:** `call=tab` with `action=` (`log.LOG_TAB_ACTIONS`: `new`, `select`, `close`, `open`, `retitle`, `fork`, `restore`, `delete`, `refused`) and `tabs=`, the number of tabs; never a title, an id or a text. A message that waits its turn logs P4d's `call=queue`.

**Known limits** (candidates, none asked by the owner):

- A message that waits for another tab is text only: one with pictures stays in its box, with `TABS_PANEL.imagesWait`, until the other tab ends. **Send anyway** (`force`) is not kept on a message that waits its turn: its size is checked when it goes.
- A tab closed while a message waits its turn there keeps that message saved, unsent: it comes back with the conversation.
- Stop in a working tab sends that tab's own queue first (P4d's rule), before another tab's waiting message.
- An empty or unreadable saved list opens the newest conversation, as before P4e.
- The extension still never resends a `server_busy` 503 (D-064): P4f.

**Measured facts:** none to measure in this lot. Nothing new is sent to the server, and the requests of one tab are those a conversation always sent. The bench is unchanged. The human test checks the turn-taking on the Mac's `coder-medium`.

**Existing tests met while building** (lessons 30, 33, 65; none edited, the version in `test/manifest.test.ts` the one named exception):

- `test/progress.test.ts` reads `src/extension.ts` for `session.progressChanged()`. So `panel.ts` returns the coordinator as `session`, and `extension.ts` is unchanged.
- `test/webview.test.ts` pins the header's three children. So the strip is drawn inside the title element.
- `test/panel-guards.test.ts` forbids `rename(` outside the store. So the method is `retitle`.
- `test/roles.test.ts` has a host field `shown`. So the hook is `tabShown`.

All four are in lesson 72.

**Found while checking the protocol against the code** (lesson 64): a double click on a tab not shown opened the title box, and the tab change that the double click's first click asked for closed it at once. The page now keeps a box opened on the tab that becomes the one shown; a test covers it (lesson 73).

**The stop rule:** tasks 1 to 3 ended green well under 3 hours 30; no split.

**The partners:** nothing is asked. `docs/handoffs/SERVER.md` section 17 is completed and section 23 tells the server what the panel sends now. No question to the desktop.

**Human test:** `docs/human-tests/P4e-conversation-tabs.md`, **passed on 9 and 11 December 2026** (Parts 1 to 3 against the stub, Part 4 on the Mac's server 0.1.19 with `coder-medium`): three tabs, a title of one's own, close and reopen from History, a message of another tab queued and sent by itself after the first answer ended (never beside it), a waiting change in a hidden tab marked and shown with its diff, the tabs restored after a reload, a working tab closed after Stop and Close with its words kept. On the real server the two answers did not overlap but nothing was queued (the first ended in under 5 s). One cosmetic observation, not fixed: with four tabs the strip shows a horizontal scroll bar.

## D-070 The server's phases and durations, Fast and Deep, and tabs that send together (Lot P4f, 11 December 2026)

11 December 2026, Lot P4f, branch `feat/p4f-parallel-tabs-and-phases` from `develop` at `d929b6a`. Version 0.23.0. **Baseline 1 244 tests, all passing. At the end 1 284 tests, all passing** (27 in `test/phases.test.ts`, 13 in `test/line.test.ts`; the one edited existing test is named below).

**The owner's answers** (question dialogs at the start, in French):

1. **Order:** the display first (phases, durations, Fast and Deep), then the tabs.
2. **Tabs on a server with one slot:** **send both** and let them wait in the server's line (measured first, see below).
3. **How many tabs at once:** **all**; the server bounds the line (4 waiting per workstation), the panel sends again after `user_busy`.
4. **A request silent for 15 seconds:** **send it again** by itself, with a line that says so.
5. **Authorised changes of files the prompt lists as untouchable:** `src/codes.ts` (the codes `user_busy` and `server_silent`, the busy numbers), `src/conversation.ts` and `src/history.ts` (the optional `timings` of an answer, read back; format 2 unchanged).
6. **Authorised edit of one existing test:** `test/models.test.ts`, the Effort row's expected words (`Fast`, `Deep`, the level in small). Only the expected words changed.

**Measured first, on the Mac** (server 0.1.19, all flags `true`, the editor gate of 1; 11 December 2026, owner's go; `test/bench/tabs-task.ts`, 9 requests an arm; the server's state was the same before and after):

- **Two `coder-medium` tabs:** one after the other 3.64 s and 3.20 s; together 3.43 s and 3.38 s. Sent together, the second request waits 0.3 to 0.7 s in line (`queued`, position 1); the total is the same.
- **`coder-medium` and `coder-large`:** after each other 14.97 s and 13.64 s (the medium tab done at 1.7 to 2.0 s); together 13.61 s and 13.55 s (the medium tab done at 8.8 s, having waited at most one large step, about 2.5 s). No model was reloaded (`load_ms` 2 to 7); a cold loading seen at the warm-up: 0.8 s `coder-medium`, 2.4 s `coder-large`.
- **Six at once:** one runs, four wait with their place falling, the sixth is refused `user_busy` 429 `{"limit": 4}`.
- The phases, the `end` timings and the headers (the stream opens within about 10 ms) are as the contract says.
- **So** sending together costs nothing in total, and the shorter task is no longer held until the longer one ends.

**What was built:**

1. **The phases** (behind `features.phases`): `stream_options.include_phases: true` on every streamed request (`chat.streamChat`, `ClientOptions.phases`). The objects with an `event` key and no `choices` are read apart (`chat.readServerEvent`) and are never a piece of the answer. With phases, the answer **begins** at the first `reasoning`, `writing` or `calling` phase or the first chunk that carries something, not at the first byte (the stream opens at once). Without them, nothing changes: the first event, as before.
2. **The words**, all in `src/messages.ts`: `queued` is "Waiting in line (2nd)" (`describeInLine`, `formatPlace`), `loading` "Loading the model", `reading` with `model_ahead` above 0 "Waiting for the model (2 requests ahead)", `reading` the panel's "Reading the request", `reasoning` "Thinking", `writing` "Answering", `calling` "Writing a change (566 pieces)". The server does not say which tool the call is, so "Writing a change" shows for any call. The panel's own phases (tool, approval, summary, pause) are never replaced: `session.serverSentence` answers only while the phase is reading, thinking or answering. The sentence is `ViewState.server`; the page drops it when an answer's update changes the phase.
3. **The silence guard:** a request that asked for phases counts **15 seconds** without a byte as a lost connection (`transport.silenceSeconds`, `chat.PHASE_SILENCE_SECONDS`, code `server_silent`); the 900-second timer stays for a server without the flag. `server_silent` is sent again after the pause that already exists (`resendKind` `after_pause`, 10 seconds), says `SERVER_PANEL.silentResent` in the notice, and is not counted as an engine resend. `maxSockets` went from 4 to 16 (several tabs, each with its own request).
4. **The durations:** the server's `end.timings` of each request of an answer, summed (`conversation.addTimings`, summaries included): **waited** is `queued_ms + load_ms`, **read** `prompt_ms`, **thought** `reasoning_ms`, **wrote** `output_ms` less the reasoning (the server's `output_ms` includes it). A part under 50 ms is left out (`messages.describeTimings`). Saved as the optional `AssistantTurn.timings` (format 2 unchanged; a damaged value is dropped, the answer kept). **Where it shows:** in the unfolded "Worked" line, as the owner asked, **and under a short answer that has no folded work** (the agent's addition, so that a plain answer also says where its time went).
5. **Fast and Deep:** the card's least level is called **Fast** and its most **Deep** (`panel.js paceName`), the server's own word beside, in small; the levels between keep their word; Auto is unchanged. The chip shows "Deep". No promise of the same result is made.
6. **The workstation's label** (`X-Assistant-Cabinet-Actor`): a random UUID made once and kept in the extension's global state (`assistantCabinetCoder.workstationId`, not synchronised), the same for every tab and request, sent on `/ide/` routes only and only when it matches `^[A-Za-z0-9._-]{1,40}$` (`transport`), and only to a server that announces `features.caller_fairness`. **Never logged, never shown.** A test checks that it is in no log line.
7. **The busy answers** (`session.sendInLine`, one place for every request of the session: steps, summaries, hand-overs):
   - `server_busy` is sent again **only when the server announces `queue_status`**, by the server's rule (`chat.busyPause`): `queue_timeout` after 1 to 3 seconds at random, three times at most; `queue_full` after 15, then 30, then 60 seconds, each plus up to 5 seconds at random. A server without the flag gets what 0.22.0 did (D-064: shown, never sent again).
   - `user_busy` 429 goes again **once one of this window's own requests has ended** (`chat.WindowLine.oneEnded`), **never on a timer**. If nothing else of this window is with the server, the sentence is shown (the limit is another window's or another editor's of the same workstation).
   - The panel says "Waiting in line" the whole time, and Stop ends the wait at once.
   - **A request the server refused frees no place, so it wakes nobody** (`WindowLine.begin()`'s `end(refused)`): two refused requests would otherwise send each other again without end (lesson 75).
8. **The tabs together** (`tabs.ts`): when the server announces `caller_fairness`, `waitingFor` returns nothing, so a message of another tab is sent at once and the server's line orders the requests; one `WindowLine` is shared by the tabs. A tab whose request waits in line is marked `line` (a ring), with its place in its label (`ViewTab.note`, "Waiting in line (2nd)"). Without the flag, P4e's rule is unchanged (its tests are unchanged and green). The editor side needs nothing: each proposal has its own diff document, and an edit is applied only when the file is as the proposal saw it (`file_changed` otherwise), so two tabs cannot overwrite each other.
9. **A server with a line and no phases** (`queue_status` without `phases`; none exists on the Mac, the stub has one): `GET /ide/v1/status` (`client.getStatus`) is read before the request to add `gate.wait_seconds` to the silence limit, and every 5 seconds while the request has had no word (`WindowLine.readStatus`, once for every tab); "Waiting in line" shows when `caller.waiting` is above 0. With phases, the route is never read.
10. **The log:** `call=status` (a read of the line); on `call=chat`, `phase=` (a word of `codes.SERVER_PHASES`, only on a request that ended before its answer), `position=` (the furthest place), `queued_ms=`, `load_ms=`, `prompt_ms=`, `think_ms=`, `output_ms=`, and the codes `server_silent` and `user_busy`; numbers and words of fixed lists only.
11. **The stub** (`test/stub-gateway/stub.ts`): the modes `queue-server` (the range of `range-server` plus the three flags and `GET /ide/v1/status`) and `status-server` (without the phases), the scenarios `phases` (every phase for `phaseMs`, with a beat), `busy`, `user-busy` and `silent`; `npm run stub` uses 25 seconds a phase. The default modes and scenarios are unchanged.

**Known limits** (candidates, none asked):

- "Writing a change" shows for any tool call: the server does not name the tool.
- The pause before the resend of a lost connection reads "Waiting for the model engine before trying again" (the panel's pause word); the notice above it says the connection was lost. A word of its own would need a new phase.
- A refused `user_busy` request waits only for this window's requests; a second window of the same workstation can keep the line full, and the sentence is then shown.
- With four tabs or more the strip still shows a horizontal bar (seen again in the human test; cosmetic, not fixed).
- The full-line waits (15 to 60 seconds) are tested by the rule's table and one test of the first wait, not played in the human test.

**Existing tests met while building** (lesson 72's search; none edited but the one authorised): `test/models.test.ts` (the Effort row's words, answer 6), `test/progress.test.ts` (the messages file is plain ASCII: a comment of mine held a middle dot, lesson 74), `test/manifest.test.ts` (the version, the named exception).

**The stop rule:** the six tasks ended green after about 35 minutes of work; no split, no lot P4g.

**The partners:** nothing is asked of the server. `docs/handoffs/SERVER.md` section 24 tells it what the panel sends and what the bench saw. Nothing to the desktop.

**Human test:** `docs/human-tests/P4f-parallel-tabs-and-phases.md`, **passed on 11 December 2026** (Parts 1 to 3 against the stub as a server with the flags, Part 4 against it as an older server, Part 5 on the Mac's server 0.1.19 with `coder-medium` and `coder-large`): the Effort row's words, every phase said in turn with its place, the durations under the answer (waited 1 min 15 s, read 50 s, thought 25 s, wrote 50 s: the stub's own figures), a refusal sent again by itself, a silence sent again with its line, a second tab that waits in line and goes at once when the first is stopped, the older server's one-at-a-time rule unchanged, and on the Mac the two tabs' requests interleaved in the server's line with no failure. The run record is in the file.

## D-071 The models that see: `gemma4:26b` kept, two removed, `cabinet-xxl` stays at `low`; the order before Christmas (Lot P4m, 12 December 2026)

12 December 2026, Lot P4m, branch `feat/p4m-vision-model-trials` from `develop`. Version unchanged, 0.23.0: nothing the extension runs was touched. **Baseline 1 284 tests; at the end 1 291, all passing** (7 new in `test/image-task.test.ts`; no existing test edited). The whole report is `docs/handoffs/SERVER.md` section 25; the raw data of every run is in `/Users/ydekpo/p4m-bench-results`, outside the project, kept until the owner says otherwise.

**The owner's decisions:**

1. **`gemma4:26b` is the model that sees to keep beside `cabinet-xxl`** (after the human test). Confirmed by 20 runs made right after: every caller of a changed function fixed in 10 runs of 10, against 4 of 10 for `qwen3.5:35b` (p = 0.011), which never said that it left code broken.
2. **`qwen3.5:122b` and `gemma4:31b` removed from the Mac** (by the owner, checked): the first for 80 GB without a clear gain, the second twice as slow as `coder-large` for the same result.
3. **`cabinet-xxl` stays at `low`** by default, nothing changes on the server. 40 runs did not prove `medium` better by the rule written before them (7 against 3 of 20, p = 0.27). They point to fewer serious errors at `medium` on a question that reads many files: the user chooses **Medium** in the Effort row for such a question.
4. **`coder-large` keeps the place for 32 to 64 GB.**
5. **The order before Christmas** (it replaces the order of the same morning): sales open on 24 December 2026, and the extension, free, depends only on the server's licence. **P4m, P4i** (the pictures enlarged and walked, 13 to 16 December), **P4l** (the server without a valid licence, 17 December), **P4b** (the release 1.0.0, 18 to 20 December), then the commands **P5a and P5b after Christmas** (1.1). P4i never delays P4l. **Changed by the owner the same night:** the commands and the review change by change come before the sales too: P4i and P5a on 13 December (P5a in a worktree of its own), P5b on 14 and 15, P5c on 16, P4l on 17, P4b between 18 and 20 December. P5b and P5c enter the release only if their human test passed in time (16 and 17 December in the evening); the licence and the release never wait for them.
6. **The pictures of the panel as in the reference** (the owner's request during the test): a click enlarges, one line with a horizontal scroll bar, the next and the previous one. Lot P4i.

**What was built:** the bench task 26 (`test/bench/image-task.ts`), a screen of an invented order whose total is wrong: the value is in the picture only, the fault in the code only.

**What was found, not fixed here:**

- **Task 11's expected answer is wrong since 30 November**: it lists nine files, eight call the function (lesson 77). The check was left as it is so that the numbers of one report compare; a later lot corrects it, with the owner's yes, and says from which date the scores change.
- **After an edit, the panel says nothing of the files that were not checked.** VS Code checks only the files it has open; the result of an edit gives the problems of the edited file alone (`problems.afterEditText`), and a model can read "no error" as "nothing is broken". A sentence there is a candidate, **to be measured before it is built**: in four of the six failed runs the model had called `list_problems`, and it stopped all the same. Task 24 with `qwen3.5:35b` (4 of 10 today) is the measure.
- A model given a pasted picture may first look for it as a file of the project (`view_image`, `not_found`), then goes on: one step lost, no harm seen.

**The licence, read in the desktop's `docs/SESSION-BILLING/` on 12 December 2026** (read only): a server without a valid licence will answer 402 with the code `licence_required`, `data.reason` (`missing`, `ended`, `released`, `invalid`) and `data.valid_until` on the chat and the document analysis of the editor's door; the lists, the status and the health stay open. Today the panel would show a general sentence. Lot P4l says it in plain words, once the server has written its contract.

**Human test:** `docs/human-tests/P4m-vision-model-trials.md`, **passed on 12 December 2026** (VS Code 1.150.0, the Mac's server 0.1.19).

## D-072 The pictures of the panel, on one line, enlarged and walked (Lot P4i, 13 December 2026)

13 December 2026, Lot P4i, branch `feat/p4i-image-viewer` from `develop` (`1c204a3`), version 0.23.0 to **0.24.0**. **Baseline 1 291 tests; at the end 1 318, all passing** (27 new in `test/webview-viewer.test.ts`; the one line changed in an existing test is the version in `test/manifest.test.ts`). The request is the owner's, made during P4m's human test. Only the page changed (`media/panel.js`, `media/panel.css`) and nine sentences of `messages.PANEL`: no message of the protocol, no field of the state, no request, no log line.

**The owner's decisions (the recommended choice each time):**

1. **The previous and the next picture are those of the same group**: the pictures of the same message, or those waiting above the message box. Never the whole conversation.
2. **The walk stops at the last one**: the button goes off; it does not start again at the first.
3. **A second click shows the real size**, and another one fits the picture again.

**Chosen by the agent:**

- **One line everywhere**, waiting and sent, that scrolls sideways and takes a fixed height, so the conversation is never cut (D-048). A new waiting picture is brought into view; a redraw keeps the place of every line.
- **A thumbnail is a button** named for what it does and for its place; a very wide or very tall picture is cut to the frame around its middle, never squeezed.
- **The enlarged view covers the panel, not the editor**: a webview draws nowhere else. A fitted picture is as sharp as the screen, and a small one is never blown up. Real size is one pixel of the picture for one pixel of the page. The canvas is bounded at 16 384 pixels a side and 16 777 216 in all.
- **Escape closes the picture and nothing else**: the answer that runs goes on (D-068 gave Escape to Stop). While the view is open only Escape and the plain left and right arrows are its own; every other key stays the editor's.
- **The view follows the state**: a waiting picture removed gives its place to its neighbour; when the group is sent, or its message or its tab leaves, the view closes. Focus Input and a reference put in the message close it too.
- **A picture that cannot be drawn says so** in the view, and the walk goes on past it.

**The reference:** its public pages, read on 12 December 2026, describe neither the enlarged picture nor the walk. The behaviour is built from the owner's description; two screenshots of the reference were asked of the owner and had not come at the end of the lot. If they show a difference, it goes to the release's list.

**Not built:** a zoom by steps, a copy or a save of the picture, opening it in an editor tab.

**The licence (for Lot P4l), read on 14 December 2026, read only:** the server built its part on 13 December on its branch `feat/core-server-licence` (its D-154) and merged it into its `develop` the same evening at 23:42 (`34cd470`), earlier than its own prompt says; **no package carries it before 20 December**. A fifth reason exists, `this_computer_only`. The prompt of P4l is written from what is built, not from the plan of 12 December.

**The contract guard is red since that merge**: the last full run of this lot gives 1 317 of 1 318, the one failure being the comparison of our `docs/IDE-CONTRACT.md` with the server's. It is not this lot's code (1 318 of 1 318 before the merge), and the test was not touched. The server's lot is done, so the copy may be made: by the owner, in a commit of its own after the merge of P4i.

**Human test:** `docs/human-tests/P4i-image-viewer.md`, **passed in the night of 13 to 14 December 2026** (VS Code 1.150.0, against the stub).

## D-073 Commands: the rule that changes, the safety design and the measure (Lot P5a, 13 December 2026)

13 December 2026, Lot P5a, branch `feat/p5a-commands-design` from `develop` (`1c204a3`), in a worktree of its own beside P4i; closed on 14 December 2026. Version unchanged: nothing new is reachable in the panel before P5b. **Baseline 1 291 tests; 1 462 at the end of the code, 1 489 once P4i is in, all passing** (171 new; no existing test edited). The design, its facts and its measure are `docs/COMMANDS-DESIGN.md`; the rules are `src/commands.ts`.

**The owner's decisions (the recommended choice each time):**

1. **The rule "the extension starts no process" changes, in one narrow form:** a command runs only in the editor's own visible terminal. The extension itself still starts none, and `test/guards.test.ts` stays as it is.
2. **What runs without asking:** in Auto only, a command the user put on the project's list, word for word. Nothing in Manual and Accept edits; no command at all in Plan.
3. **The list lives on the user's machine**, never in the project: a cloned project cannot allow its own commands.
4. **The network always asks**, and the card says so. `sudo` and the git commands that write are refused.
5. **The design is accepted as it is**, with its three limits: the list trusts the code the agent itself wrote, a program may survive Stop, a hostile program can forge its result.

**The measure** (bench task 27, 40 counted runs on the Mac's server 0.1.19, the rule written before them, every answer read by hand): **14 right of 20 with commands, 2 of 20 without** (Fisher 0.0002). Proven for `coder-medium` and `coder-large` (5 of 5 against 0 of 5 each, 0.008); not for `gemma4:26b` (4 against 2 of 5). `cabinet-xxl` has 0 of 5 in both arms by a fault of the bench, which rejected `npm test --silent`; run again apart, after the results were known, 4 of 5 against 0 of 5. Without commands the models said that all tests pass when they did not in 9 runs of 20; with them, never in the counted runs, once in the five of the repeat. One task only, made so that the cause shows when the tests run: it says that commands help, not by how much elsewhere.

**Consequence: P5b goes ahead** (the lot's stop rule does not apply).

**Chosen by the agent, for P5b:**

- The tool tells the model the listed commands, since the models spell one command in several ways and the list is word for word.
- The panel itself shows how the last command ended, since a model may claim a success after a rejected command.

**Not measured:** the terminal on Windows and Linux, in a remote window, with PowerShell or fish, and after a reload of the window. Nothing runs from the list in a shell that was not measured.

**Not received:** screenshot 10 of the reference (a long command, its live output, Run in background). It held nothing back; P5b asks for it once more.

## D-074 Commands in the editor's terminal, and the copy of a whole answer (Lot P5b, 14 December 2026)

14 December 2026, Lot P5b, branch `feat/p5b-commands` from `develop` (`50b21ab`), version 0.24.0 to **0.25.0**. **Baseline 1 489 tests; 1 545 at the end of the code, all passing.** The design is `docs/COMMANDS-DESIGN.md`, unchanged; the data flow is in `docs/ARCHITECTURE.md`; what the user reads is the README's section **The commands**.

**The owner's decisions (14 December 2026, the recommended choice each time):**

1. **Commands are on when the extension is installed, and always ask.** The list is empty, and there is no new setting.
2. **The role word is `run`** (the exact name `run_command` works too). A role that names neither has no commands.
3. **Three existing tests were changed, and only those:** the version in `test/manifest.test.ts`, the rule "used by nothing before P5b" in `test/commands.test.ts` (now: judged in one place only), the closed list of tool names in `test/agent-guards.test.ts`.

**Chosen by the agent:**

- **The terminal goes with the window.** Measured on VS Code 1.150.0: an ordinary terminal comes back after a reload and its program runs on, unwatched; a transient one stops with the window. Ours is transient. A conversation read back with a running command says that the result is unknown.
- **A listed command is judged twice:** at the model's call, then when its turn has come, since the command before may have changed the file that defines it.
- **A file that changed on disk since the agent read it counts as not read**, whoever changed it. It is found by the file's digest, so a command that touches nothing costs no question.
- **The same command a third time is still refused as a repetition**, but a command that ran resets the count of the other calls, as an accepted edit does.
- **No terminal means a line of its own**, not the line that says the tools are off: the other tools stay on.
- **The card stays in the thread**, not above the composer as the reference does: its output shows there too.
- **The bench clicks the card** (`--commands on`) instead of replacing the tool: task 27 measures the panel as it ships. Task 27 was not played again on a model.

**Found by walking the real window, which the tests had not shown:** the card said "It is not on your list" just after the command was put on it, and the output of a long command went back to its first lines when the card changed. Both corrected, each with a test.

**Found by the human test:** after **Empty the list**, a card that waited still said that its command was on the list. It now says that it is not, and offers to add it again (two tests).

**Known and left as they are:**

- A command that closes its own shell (`exit 3`) gives the editor no end: after two minutes the card offers Wait or Stop.
- The terminal on Windows, on Linux, in a remote window and with another shell than zsh or bash is untried; every command asks there.

**Left out, said in the README:** commands in the background, `@terminal`, a sandbox of the system, patterns in the list.

**Human test:** `docs/human-tests/P5b-commands.md`, **passed on 14 December 2026**, its five parts; part 3 was played twice, the first time in Manual instead of Auto. With `coder-medium`, the model ran the tests, corrected the file, and after a rejected command said that the tests had not been run again instead of claiming success.

## D-075 An edit reviewed change by change (Lot P5c, 14 December 2026)

14 December 2026, Lot P5c, branch `feat/p5c-review-by-change` from `develop` (`1e6ea59`), version 0.25.0 to **0.26.0**. **Baseline 1 545 tests; 1 599 at the end of the code, all passing.** The data flow is in `docs/ARCHITECTURE.md`; what the user reads is the README's section **The review of an edit**.

**The owner's decisions (14 December 2026, the recommended choice each time):**

1. **The proposal can be corrected in the diff**, in this lot.
2. **Accept edits and Auto do not change:** an edit applied at once is taken back with Undo.
3. **Saving the diff accepts the edit**, as in the reference; only the user's own save, never an automatic one.
4. **Three existing tests were changed, and only those:** the version and the list of commands in `test/manifest.test.ts`, the list of menus in `test/editorcontext.test.ts`, lengthened and never weakened.

**The rules:**

- Accepting a change only marks it, and rejecting one takes it out of the diff: **nothing is written before the edit itself is accepted** (the reference's rule).
- What is applied is **one edit**, from the first change left to the last, through the path of every edit. Undo, Undo all, the checkpoints and the checks before writing are those of before; their tests are unchanged. An edit accepted whole is the very object proposed, with the result of before.
- The state of the review lives in the session, pure and tested (`src/changes.ts`); the diff and the panel only show it and pass gestures on.
- An edit of more than 100 changes is reviewed as one (the reference's bound).

**What the model is told was measured** on `coder-medium`, an edit of three changes with one refused, 20 runs, 16 of them with a partial acceptance (in the 4 others no edit matched the file's text; the script is in `/Users/ydekpo/p5c-bench-results`). Told not to propose a refused change again "unless the user asks for it", the model proposed it again in **5 runs of 5**: the user's first message did ask for it. Told that the refusal is the user's last word, also on a change they had asked for before, in **none of 11**, and its answer said what was not applied. The second wording ships.

**Chosen by the agent:**

- **The right side of the diff is a document in memory** (a file system provider of the extension's own scheme): the editor lets the user type in it and save it, and nothing reaches the disk.
- **A change taken out by hand is a refused change** (the editor's own arrow in the margin does it too): it stays in the list and can be taken back.
- **A file whose lines all end with CR LF keeps them.** This also corrects a fault of before: an edit of several lines was never found in such a file.
- **The files of the conversation** come from the checkpoints, against the files as they are: a file changed since by someone else is named, not compared. What a command changed is not counted.

**Deviations from the reference, each on purpose:** the changes are listed in the panel too, where a rejected one can be taken back; the count of the conversation's changed files is a line above the composer, not the header of the view.

**Found by walking the real window, which the tests had not shown:** the editor's own arrow made a change vanish from the list; a refused change vanished when the user wrote on the line beside it; the files of the view were marked as renamed; an empty view stayed after a reload. All corrected, the first two each with a test.

**Known and left as they are:**

- **A model may claim an edit that was never made:** in 2 of the 20 runs no edit matched the file's text and the answer said that the file was changed. It is not new with this lot. The line of the changed files, absent then, is the only sign. Proposed for the release or after it: a line written by the panel when every edit of an answer failed, as it does for the last command.
- Windows is untried. The diff closed with a correction in it asks the editor's own question.

**Left out:** deleting, renaming and moving files (the audit's line E11), left for after the release: small models misuse such tools, which asks for a measure of its own.

**Human test:** `docs/human-tests/P5c-review-by-change.md`, **passed on 14 December 2026**, its four parts.

## D-076 A server without a valid licence, said in plain words (Lot P4l, 15 December 2026)

15 December 2026, Lot P4l, branch `feat/p4l-licence` from `develop` (`ec67511`), version 0.26.0 to **0.27.0**. **Baseline 1 599 tests; 1 622 at the end of the code, all passing.** The contract is the server's D-154 (402 `licence_required`, `data.reason`, `data.valid_until`); the data flow is in `docs/ARCHITECTURE.md`; what the user reads is the README's section **When the server has no valid licence**.

**The owner's decisions (the recommended choice each time):**

1. **The messages queued while the agent worked stay in the queue, unsent.** They go with the next message the user sends, or with **Send now**.
2. **The proof is made on the stub in this lot.** One look at a real refusal, on the server project's test server and prepared by that project, belongs to the release's test (P4b).

**The rules:**

- The extension has no licence of its own and checks nothing: it says what the server answered.
- One sentence per reason, each with who can act. A reason that is unknown or absent gives the general sentence.
- **A refused request is never sent again by itself**, and nothing is lost: the steps done, the message, the queue, the list of models.
- The end date is kept and shown only with the reason `ended`. For `this_computer_only` the server's date is in the future: shown, it would read as an end.
- The log has the code and the reason, never the date.

**Chosen by the agent:**

- **The sentence is made when it is shown**, from the reason and the date saved with the answer (an optional field, format 2 unchanged), so a conversation reopened later says the same thing.
- **The date is in the user's own format, the month in words:** `01/12/2026` would be read in two ways.
- **A refusal while the panel sums up the conversation ends the work there.** Before, the panel would have gone on and sent a second request, refused too.

**Known and left as they are:**

- The sentence is English and the date follows the computer's own format: on a French Mac, the month is written in French in the middle of the English sentence.
- A `licence_required` inside a stream that has begun would give the general sentence. The contract says that it never happens there: the licence is checked before the answer starts.

**Not built, on purpose:** entering an activation code, any call to the licence service, a warning before the end. They belong to the server and to the person who manages it.

**Human test:** `docs/human-tests/P4l-licence.md`, **passed on 15 December 2026**, its two parts; the end of part 2 was played twice.

## D-077 The first release waits for Windows, dictation and the spreadsheet engine (the owner, 15 December 2026)

Said by the owner after Lot P4l was merged into `develop` (`1d6487d`, 0.27.0). It replaces the order of 12 December 2026, which placed the release between 18 and 20 December.

**The owner's decisions:**

1. **The release (Lot P4b) is not launched now.** The three works below are in the first released version.
2. **The work moves to the owner's Windows PC**, with VS Code for Windows: everything built since the panel (0.3.0 and later) was only ever run on the Mac.
3. **Dictation is in the first version, and is very important:** developers dictate their prompts. It uses the speech recognition model of the desktop application, through the desktop's channel.
4. **The desktop's deterministic engine is in the first version:** the extension reaches it for every treatment it can do on spreadsheet files.
5. The Mac and the PC exchange the work through `develop` on GitHub: each machine starts from an up-to-date `develop`.

**The lots** (proposed by the agent, to confirm with the owner at the start of each; `docs/SESSION/PLAN-EXTENSION.md`): **P6a** Windows, **P6b** the channel and dictation, **P6c** the spreadsheet engine, then **P4b** the release.

**Read in the desktop's code on 15 December 2026** (its `develop` at `02214923`, read only, nothing was run):

- A local channel exists, built for the LibreOffice extension: a named pipe on Windows, a Unix socket on macOS, no network port, off by default, opened with a secret of the installation (`apps/desktop/src-tauri/src/plugin/`).
- **Dictation is already one of its verbs** (`speech.start` with the purpose `dictation`, then `speech.stop`), on both platforms. The desktop holds the microphone and the model, and only the text crosses the channel. Our extension therefore records no sound.
- Its `hello` asks for an `office_version`: it knows one kind of client, LibreOffice.
- Its `question.ask` takes a question in words. No verb takes an exact operation (sum this column, with this filter) and promises that no model was used.
- The channel needs a desktop application that is running, with a usable licence (`licence_required`).

What we ask of the desktop project is in `docs/handoffs/DESKTOP.md` section 12.

**Open, for the owner:** sales open on 24 December 2026. The extension is free and is not sold, but any page that announces it must not give a date before P4b is planned again.

## D-078 The extension on Windows (Lot P6a, 15 December 2026)

Built and measured on the owner's PC (Windows 11, VS Code 1.143.1), version 0.28.0.

**The owner's answers:**

1. **The server for the test:** the Mac's, over the network.
2. **The shells, in order:** PowerShell, Command Prompt, then Git Bash, "which is not always installed on the customers' machines".
3. **Windows' refusal of scripts:** PowerShell is allowed to run local scripts **in our terminal alone**. Windows as it comes refuses the editor's own script (`Restricted`), so no command could be followed. The terminal's environment gets `PSExecutionPolicyPreference=RemoteSigned`; no setting of the computer or of the editor changes, and a company's policy wins. Command Prompt as the default terminal: PowerShell is opened.
4. **The list in Auto:** allowed in PowerShell and Git Bash, for a command equal **to the character**. On macOS two spellings that the shell reads alike are one command; on Windows that is not proved, so they ask.
5. **Five tests that assumed the Mac** were adapted (`session-editor`, `desktop`, `navigation-tools`, `problems`, `store`): separators and the platform, never what they expect.

**What was broken on Windows, and is corrected with a test (`test/windows.test.ts`):**

- the `@` menu was empty, an unsaved file was not noticed, and the wait for the editor's problems always lasted its whole 3 seconds: the editor writes `c:\`, the disk `C:\`;
- commands did not work in PowerShell as Windows ships it, nor in Command Prompt;
- PowerShell reports the code 0 for a line it could not read (`a && b`): the panel said "passed" although nothing had run;
- the rules of the commands did not read Windows' paths and program names: a deletion outside the project, or a `git push` through a quoted path, was asked and not named or refused.

**Found on the way, on every system:** while the user had chosen no model, a new tab started on the first model of the list instead of the server's default one, as the first tab did. Corrected with a test (`models.test.ts`).

**Found by the owner in the human test:** Alt+Y opened the panel without putting the cursor in the message box. The page took the focus, then the editor, revealing the view, took it away and gave it back to the page alone about 50 ms later. Reproduced three times out of three with real key strokes. For one second after the extension asks (Focus Input, or a reference inserted), `media/panel.js` now hands the returned focus to the composer. Corrected with a test (`webview-composer.test.ts`). Measured on Windows only; the order of the two calls is the same on macOS.

**Seen in the same test, the model's fault, nothing changed:** after one edit of three was rejected, `cabinet-small` wrote that all were applied, although the result it received said "Rejected by the user". The panel's steps tell the truth, but they are folded above the answer. A line under the answer for rejected edits, like the one of the last command, is a possible addition for the owner to decide.

**The server and the desktop application on Windows:** the extension finds a server installed on the PC by itself (an ordinary user can read its `server.env`), reads the desktop's index read only, and answers in the desktop's language.

**The check owed to the desktop project (the Personal edition), answered in part:**

- **Read in the server's code and decisions (its D-143, D-147):** the Personal edition has the same gateway, so the editor's door exists, but it is **closed by default** (`IDE_ENABLED=off`); it asks for a key; and its models are `cabinet-nano` and `cabinet-mini`, none of them a code model. As delivered, the extension does not work with it.
- **Measured on this PC** (Intel Core 7 150U, 24 GB, no graphics card) with the ordinary server 0.1.45, its editor's door open and `coder-mini`: three small tasks right out of three. A question on a file: 2 minutes the first time, of which 74 s to read the first request; then about 10 s for a step. Running the tests: 34 s. A comment added: 80 s.
- **Not done:** installing the Personal edition. What is missing is on the server's side: the door, and a code model offered by that edition.

**Not proved:** PowerShell 7 and WSL (every command asks there), a project on a network drive, paths of more than 260 characters, and the Mac, where the suite was not run again.

**Two things on this PC, not faults of the extension:** the server's clone is behind its remote and holds work in progress, so the contract guard fails here although our copy is the newer one; and the files that the formatter ignores had CR LF in this clone, which `.gitattributes` corrects when they are written again.

## D-079 Nothing limited in silence: Lot P6d (15 December 2026)

1. **The owner's rule.** The product must work with every release of the family. A function may be limited for people who have no administrator account on their computer, but the panel must tell them, with what to do.
2. **A rejected edit is said under the answer** (the owner's yes): a line made from the steps, like the one of the last command, because a model wrote that all its edits were applied after one was rejected (D-078).
3. **Read in our code on the same day, two gaps with the Personal edition of the server:** the extension looks for a server in `%ProgramData%` only, while this edition lives in `%LOCALAPPDATA%`; and its sentences say "ask the administrator" where the user can act alone. A third gap on managed computers: when scripts are blocked, the panel speaks of "shell integration" and advises a reload that cannot help.
4. **Lot P6d, before P6b**: proposed by the agent, since P6d waits for nobody and the human test of P6b waits for the desktop application 0.2.8. Version 0.28.1.
5. **What the extension needs on Windows:** no administrator rights (the whole of P6a ran without them) and **no Developer Mode**, which was turned on for four of our test files only (they create symbolic links; a guard test forbids the sources to).
6. **The answers owed on the Personal edition were not in the files of the two other projects**, although the agent had told the owner so. They are now in `docs/handoffs/SERVER.md` section 27 and `docs/handoffs/DESKTOP.md` section 14.
7. **The owner's computer** (rule in `AGENTS.md`): the agent removes by itself what it put there, and explains every change it asks for: what it does, why, whether users need it, how to undo it.

## D-080 Lot P6d built: what is limited is said (15 December 2026)

Version 0.28.1. **The owner's answers:** the line reads "1 edit rejected", in a neutral colour, with "1 accepted in part"; the tests that need a symbolic link skip themselves, with their reason, where Windows refuses the link; the Personal edition is tried by the agent from its unpacked files, without the virtual machine and without installing it.

1. **Rejected edits.** The line is made from the steps (`describeRefusedEdits`), drawn outside the fold, kept after a reload. The count of changes refused inside a review is saved with the step (`ToolStep.refused`, format 2 unchanged).
2. **The Personal edition.** The ordinary server is looked for first, then `%LOCALAPPDATA%\AssistantCabinetServerPersonal\config\server.env`, only with its marker `edition-personal`. Settings left behind by an ordinary server that was uninstalled do not hide it. An address typed by hand that is the Personal edition's own is recognised.
3. **The sentences.** `describeCode`, `describeFailure`, `describeLicence`, `describeOverflow` and `formatReport` take the edition. For the Personal one they give the command to type in Command Prompt. No answer of the server project had arrived; each command was run on its package 0.1.47, unpacked.
4. **Blocked scripts.** On Windows the note says that scripts may be blocked, that the rest works, and gives Git Bash. "May", because the extension starts no process to find out.
5. **Found while measuring.** After the change to Git Bash, the model read its old result "commands cannot be run in this window" and did not try again. That result is now replaced at request time by one that says a terminal is there (`TERMINAL_BACK_RESULT`); the saved conversation keeps what happened. It is not enough for a small model, which also reads its own refusal (1 of 3): the note says to start a new conversation, where it works (3 of 3).
6. **The suite on Windows without Developer Mode.** Six cases skip themselves. The case of a linked folder is played everywhere through a junction, which needs no right. No expected result changed.

**Not proved:** a real company policy; an edition installed by its own installer, its Start menu entry and its licence refusal; the suite on macOS since this lot.

**The contract guard is still red on this PC**, for the known reason: the server's clone is behind. Compared with its `origin/develop` (`f5ca735`), our copy is identical.

## D-081 Dictation through the desktop application's channel (Lot P6b, 16 December 2026)

Version 0.29.0. **The owner's answers:** `node:net` is allowed in one source file, `src/channel.ts`, with a test that it opens only the local address written by the desktop application; one press starts and one press finishes, Escape drops; the key is **Alt+D** (Option+D on macOS), only while the panel has the keyboard; the command, its key and the version may be added to two existing tests (nothing removed or weakened).

1. **The channel** (`src/channel.ts`) reads both files of the application at each connection and keeps neither. It refuses anything but a pipe of this computer on Windows or an absolute socket path on macOS. Each failure is a code.
2. **One dictation for the window** (`src/dictation.ts`), one connection for each. Its text goes to the conversation where it began. Leaving that tab or hiding the panel ends the listening and keeps what was heard; closing the tab drops it. After a refusal nothing is tried again by itself.
3. **The text is never sent by itself**, is given as it was heard, and lands after the selection without replacing it.
4. **The panel says itself that it has the keyboard** (`panelFocus`, `panelBlur`, the condition `assistantCabinetCoder.panelFocused`). VS Code's `focusedView` stays empty for this view after a click (measured on 1.143.1, Windows): the key did nothing.
5. **No language is shown while it listens.** The `hello` reply gives the language of the application's interface, and the dictation follows another setting, "Voice language". The panel would have named the wrong one.
6. **The desktop's answers** (its section 10): `licence_required` is also given for a server's licence, so the sentence names the Workstation licence; a blocked microphone was not measured on its side, it is here: **`speech_no_microphone`, after 0.2 s**.

**The measure, the owner's voice** (code words: 5 in each text):

| Language | Words | To correct | Ordinary words | Code words | Sound, then wait |
| -------- | ----- | ---------- | -------------- | ---------- | ---------------- |
| French   | 42    | 5 (12 %)   | 0 of 37        | 5 of 5     | 37 s, 7 s        |
| English  | 46    | 7 (15 %)   | 2 of 41        | 5 of 5     | 37 s, 7 s        |

In English the owner said that they had mispronounced "src"; without it, 6 of 46 (13 %). One reading each, so an order of size and not a rate to announce. The model put the punctuation by itself in French and hardly any in English; it is not counted. **What follows:** ordinary sentences can be dictated; names of files and of functions are to be corrected or given with `@`. A correction of code words against the project's own names is a possible later lot.

**After the test, on the same day (the owner):**

- **The microphone stays at the right, beside the send button.** It stood after the chips whenever the share of the context was not shown. Measured in VS Code after the correction, in a panel of 290 and of 550 points, with and without that share: 6 points from the send button each time.
- **The reference and the names of a project** (its `voice-dictation` page, read on 16 December 2026): its transcription is "tuned for coding vocabulary", and "your current project name and git branch name are added as recognition hints automatically". Names of files or of functions are not mentioned, nor a spoken "at" that opens the menu, nor the place of the button. The voice model is the desktop application's here, so hints of recognition would be asked of that project.
- **A spoken "arobase" or "at" to name a file: a question of the owner, not a request.** Feasible on our side alone, on the text received: "arobase user store" looked up in the project's file names, then replaced by `@src/userStore.ts` when one file matches and left as heard otherwise. "at" is an ordinary English word, so it would count only when a file matches. No lot is planned; the owner decides.

**Found on the way, to repair at the start of P6c (the owner's go of 16 December 2026, the line of `test/editorcontext.test.ts` included):** the optional shortcut New Conversation (Ctrl+N, off by default, D-068) rests on `focusedView` too. On this PC it opens an empty file instead of a conversation. The repair is one condition in `package.json` and its text in that test.

**Not proved:** macOS; a remote window; `licence_required` from the real application (a development build never gives it; it waits for the 0.2.8 installer); an installed 0.2.8; a limit reached with a real voice.

**The contract guard is still red on this PC**, for the known reason (D-080).

## D-082 Exact figures from spreadsheets, by the desktop application's engine (Lot P6c, 16 December 2026)

Version 0.30.0. **The owner's answers:** the treatments that write wait until after the release; a calculation of which the engine left out a part is shown with a warning, and the defect goes to the desktop project; three existing tests may name the new tool or version (`manifest`, `roles`, `agent-guards`); the agent may start and close the desktop's development build itself.

1. **One tool, `compute_table`** (`src/tables.ts`), in every mode, under the role word `read`. It is offered only while the application is open and computes, and its definition gives the application's language.
2. **The figure never comes from the model.** The card shows what the engine counted; the prompt forbids computing. With the application closed, the model sends the user to it.
3. **A question is repaired by the code, from the user's own words, and the card says so:** a lost group, a sign written as words, a count under a comparison, a value left out (the exact difference of two totals of the engine). Anything the extension cannot tell apart stays the engine's answer, with its warning.
4. **The engine drops parts of a question in silence** (`docs/handoffs/DESKTOP.md`, section 17). Our doubts compare the question with the reply. They do not catch everything, and the README says so.
5. **`busy`** is never asked again in the same answer; a minute of silence counts as `busy`.
6. **Ctrl+N** (New Conversation, off by default) works again after a click in the panel: its condition is now `assistantCabinetCoder.panelFocused`. Proved with a real key in VS Code.

**The measure** (`coder-medium`, server 0.1.19, bench tasks 28 to 33, 5 runs each, questions in French):

| Task                                     | Without the tool        | First version | Final version |
| ---------------------------------------- | ----------------------- | ------------- | ------------- |
| 28, a total                              | 0 of 5                  | 5 of 5        | 5 of 5        |
| 29, a total by category                  | 0 of 5                  | 5 of 5        | 5 of 5        |
| 30, rows above 1000                      | 0 of 5                  | 0 of 5        | 4 of 5        |
| 31, a total without a category           | 0 of 5                  | 0 of 5        | 5 of 5        |
| 32, a file the application does not know | 5 invented figures of 5 | none invented | none invented |
| 33, a column that does not exist         | 5 of 5                  | 5 of 5        | 5 of 5        |

The rule written before the measure is held. Every answer was read by hand: that reading found, in a version between these two, two invented figures that the automatic check had counted only as a wrong answer. **The limit of this measure:** the last repairs were made on these same questions, so 29 of 30 is not a rate to announce. In the panel, the five questions of the same kind were then right 5 times of 5 or more.

**Not proved:** macOS; an application in English; `licence_required` from the real application (it waits for the 0.2.8 installer); a real dictation during a calculation (two connections at once work); two conditions, which the engine does not read.

**The contract guard is still red on this PC**, for the known reason (D-080).

## D-083 The inventory against every large assistant, and the order of the gaps (16 December 2026)

Asked by the owner after a question about git repositories and web pages. The inventory is `docs/AUDIT-FEATURES.md` section 10, with its order in 10.8.

**The owner's answers of the same evening:**

1. **The study of a git repository comes before version 1.0**, as early as possible.
2. **The web is wanted.** Pages are read through the desktop application, with the user's consent for each site: "our agents must have access to the web, otherwise they are obsolete". This replaces "the web: never" of the earlier audits.
3. **Every large gap is filled, one after the other**, even when that takes lots in the three projects.
4. **The agent works alone that night**: the easy lots are built, the others are prepared; its recommendations stand when they are real improvements. No question could be asked, so what needs a yes is listed in `docs/human-tests/P7-web-repository-commands.md`.

**What follows for the rules:** "no network call to any host other than the configured server" still holds for the extension's own code. D-085 and P7d are exceptions made by another program (git, the desktop application), each after a click. A change of the rule itself is asked only by P7j (MCP) and P7k (search).

**An error of ours, corrected:** the README and the plan said from the start that inline completion needs a Copilot plan. It does not: `vscode.languages.registerInlineCompletionItemProvider` is open to every extension. What is missing is a route of our server (P7i).

## D-084 Honest about the web (Lot P7a, 16 December 2026)

1. **The panel's own line.** When the user's message holds a web address and nothing in the answer opened it, the panel writes "Not opened: ... What this answer says of it was not read there." It is counted from the calls (`src/web.ts`), never read in the model's text. An address in code, in quotes, or of the computer itself does not count.
2. **A sentence for the model**, only in a conversation that holds a web address: without one, not a character of the request changes.

**Measured** on `coder-mini` (the owner's PC, no graphics card), one question about a documentation page, twice with the sentence and twice without: each time the model said that it cannot open the page. With the sentence, both answers then described the page's subject from memory, and invented details; without it, one of two did. **The sentence shows no effect on this model; the panel's line is the protection.** To measure again on `coder-medium`.

## D-085 An outside git repository is copied, then read (Lot P7b, 16 December 2026)

1. **A copy made by git, not an API of one site.** The reference products read GitHub only, through its service. `git clone` works with any public site, needs no account, and the reading tools then work as on a project.
2. **In the editor's visible terminal, after a click, in every mode**, Auto and Plan included. The extension opens no connection itself, so its source still names no host. The address is read and written again by `parseRepositoryAddress` (https, letters, figures and `. _ -` only), because it reaches a shell.
3. **Outside the project**, in the extension's global storage: `<globalStorage>/repositories/repos/<name>`. The reading tools reach a copy by the path `repos/<name>/...` with that library as their only folder, so every rule of `workspace.ts` holds. `propose_edit` and `compute_table` refuse such a path.
4. **Nothing of the copy runs**: no submodule, no LFS filter, no symbolic link on the disk, only the newest version of the default branch.
5. **A copy made before is read without a question**, and the model is told its day. Manage deletes them all.
6. **A repository that does not exist, or is private, fails** instead of asking the user to sign in (`credential.interactive=false`, tried with git 2.55). A copy already made by another tab is read, not made again. An issue or a page of the repository's site is not in its copy, so the panel still says "Not opened" for it.
7. **Known and left:** two VS Code windows that copy the same repository at the same moment can disturb each other, and the second copy fails or is made again; SourceHut's addresses (`~name`) are refused.
8. **Not followed:** a branch or a file named by the address (the model is told), a private repository beyond what the user's git already opens.
9. **The owner's yes, 17 December 2026, morning:** the version is 0.31.0, and the log names the tool `tool=open_repository` (`log.LOG_TOOL_NAMES`) instead of `other`; the two named tests changed with it are `test/manifest.test.ts` and `test/agent-guards.test.ts` (with `extensionVersion` in `test/bench/context-bench.ts`).

**Tried for real, without the editor**, through the extension's own code: `expressjs/express` with `coder-mini`, 173 s in all; the copy takes 1.4 s and 1.4 MB. The model opened the repository, read two files and listed a folder. Its five lines were right on the start of the application, but **it did not open `lib/express.js`, the file that its own reading named, and it named two libraries that it had not read there**: the copy works, the depth of the study depends on the model.

## D-086 Commands typed with `/` (Lot P7c, 16 December 2026)

1. **Five built in**: `/review`, `/commit-message`, `/fix-tests`, `/conflicts`, `/init`. Each is a text given before the message, like a reference with `@`; the saved format does not change.
2. **The project's own**, where coding agents already keep them: `.agents/skills`, `.claude/skills`, `.claude/commands`. A project's command replaces a built-in one of the same name. Read in a trusted folder only.
3. **A command gives no right.** Mode, role and questions stay the same: a project's file cannot make a command run.
4. **Left out on purpose:** a skill that the model chooses by itself (it costs room in each request; to measure), a file's `allowed-tools`, commands inside a file that would run while it is read.
5. **The commit stays the owner's** (D-073): `/commit-message` writes, and the user commits.

**Tried for real, without the editor**, once each with `coder-mini` on the owner's PC, on a small project with two faults that were not committed (a quantity forgotten in a total, a division by zero). `/review` found both, with their line and a right example, and nothing false, in 235 s. `/commit-message` read the changes, said that nothing was staged and gave one subject in the right form in 116 s; **but that subject called the change a clean-up and did not say that the total changes**: with a small model the message is to be read before it is used. `/init` proposed an `AGENTS.md` of 25 lines that waited for Accept; its commands were right, and one of its conventions was false ("one function in each file", where the file has two). `/fix-tests` and `/conflicts` were not tried.

## D-087 Three small honest things (Lot P7e, 17 December 2026)

1. **"No edit was applied"** under an answer whose edits all failed, whatever the model says: the question left open by D-075 (2 runs of 20).
2. **What the desktop's engine did not read** (`not_understood`, its answer to our section 17, in its 0.2.8): shown in its own words in the card's warning and given to the model. It names a group or a date only, so our own doubts stay beside it. **Not seen with the real application**, whose build on this PC was not started.
3. **A search in the titles of the history**, from eight conversations on.

**The independent review of the night's code** (a second agent, given the code and not its author's opinion) found eleven defects, none of them a way out of a copy or into the shell. Ten are corrected, each reachable one with its test: a finished copy deleted by a second tab, the copies under a group's address deleted, an issue counted as read, a sign-in asked, a queued `/` command sent as plain text, a name damaged when the caret stood inside it. The eleventh, the tool's name in the log, waits for the owner's yes.

**Not proved for D-084 to D-087:** nothing of this was seen in VS Code, on any system. The suite, a scripted page and runs of the real code with the real server, the real git and a small model are the only proofs.

## D-088 What the night's work showed in VS Code, and what it corrected (Lot P7, 17 December 2026)

Version 0.31.0, unchanged. Walked by the agent in VS Code 1.143.1 on the owner's Windows PC, in a separate profile, the panel 290 points wide, with `coder-medium` on the Mac's server 0.1.19, before the owner's test. Decided by the agent under the lot file's task 2 ("correct each fault with its test"), each correction measured before it was kept (lesson 88).

**Seen working as built:** the card of a copy (the whole `git clone`, the folder outside the project, the two sentences in place of the reasons), in a light and a dark theme; the copy in PowerShell and in Git Bash, the terminal's shell integration followed in the library's folder; nothing new in the project; "already copied on" and no question; a repository that does not exist fails in 2 s without asking to sign in, and the answer describes nothing; Reject, and the model says it did not read the repository; Stop during the copy of `nodejs/node` ends git, which removes its own part; a half copy left by an interrupted window is replaced; Plan asks and reads; an edit in a copy is refused, with "No edit was applied"; `/review` (the two faults, 4 runs of 4), `/commit-message` (it writes and never commits), `/conflicts` (both intentions kept, the merge left to the user), `/init` (an exact `AGENTS.md` that waits for Accept); the search in the history (58 conversations); **Delete Copied Repositories**.

**Corrected, each with its test:**

1. **The `/` menu cut a command's description at its start** in a narrow panel ("...sage of the next commit"): the path's style of the `@` menu. A description now reads from its first word, on two lines when needed (`mention-item-about`).
2. **A project's command was taken for a file to work on.** The text before the task said "It comes from the project's file `.claude/commands/hello.md`": `/hello Alpha` made the model look for the command's code and try to change that file, **5 runs of 5**. The text now asks for the task now, as the request of the message, and says that the file is only its source, not to change: 2 of 5. The model then read "Write one line" as a file to write; a sentence more, "Unless the task names a file to change, give the result as your answer here": **5 of 5** did the task, no file touched. `/review` with the new text: both faults, 3 runs of 3.
3. **A copy made before was not read.** With "already copied", the model called `open_repository` and answered from memory without reading any file, **5 runs of 5**. The result now says to read the files that hold the answer before answering, and that what is said of the repository comes from them: at least one file read **5 of 5** (the source files 2 times, the README 3 times).

**The measure of D-084 on `coder-medium`** (the third text of the human test, 5 runs each, the answers read one by one): with the sentence, the model says first that it did not open the page **3 of 5**, and invents details of the page **5 of 5** (for example a `uv cache --clear` command, a cache size set in `uv.toml`); without it (a probe package, never committed), **0 of 5** say it, 5 of 5 invent. The sentence helps and costs about sixty tokens, only in a conversation that holds an address: **it stays.** The panel's line "Not opened" was there 5 of 5, and remains the protection.

**Not shown:** point 10 of the walk (the desktop's `not_understood` in the card): the desktop application of the day closed during the walk, and three questions on a spreadsheet then reached no application. With it open once, `coder-medium` did not call `compute_table` either (one run); whether the tools added by P7 change that (lesson 106) is to be measured with the application open. An antivirus holding a file of a copy was not met. A copy on a slow network (two minutes) was not met.

**Found, not changed (not of this lot):** a CSV in the Windows-1252 encoding is "not a text file" for `read_file`; the model picker shows no name at 290 points while an answer runs.

## D-089 A project's command that names no file is told to change none (Lot P7, 17 December 2026)

The owner's human test of P7 (`docs/human-tests/P7-web-repository-commands.md`): nine steps of ten passed. At step 8, at the end of a long conversation about `src/cart.js` and with that file open, `/hello Alpha` was written as an edit into `src/cart.js` (the edit failed, nothing was written, and "No edit was applied" said so). The same text was right 11 runs of 12 elsewhere. Decided by the agent under the lot's rule (each fault corrected with its test), after the test.

**Decided:** `slash.asksNoChange` looks at the task of a project's command, the words after it included. When it names no file (a word like `AGENTS.md`, `src/cart.js`, `docs/`) and holds none of the verbs of a change (`fix`, `add`, `remove`, `create`, `update` and their kind, whole words), the header adds: "This task names no file and asks for no change: change no file, not even the one open in the editor; your answer here is its result." The code decides, not the model (lesson 109). A built-in command never gets the sentence: `/fix-tests`, `/conflicts` and `/init` change files. A task that should change files without naming them or using one of these verbs keeps the earlier text, and nothing is refused: the sentence only asks.

**Measured** on `coder-medium`, the owner's conversation replayed whole (two questions on express with the copy, the page, `/review`, then `/hello Alpha`, `src/cart.js` open): 5 runs of 5 answered in the panel, no edit proposed.

## D-090 The release waits for the product to be ready, and what goes before it (17 December 2026)

**Decided by the owner.** 24 December 2026 stays the wish, not the rule: "as long as the product is not at the top of what I expect I prefer to put the release off", to January 2027 if needed; "we will not have a second chance to make a first impression". As many features as possible go before the release, with work in the desktop application and in the server where it makes the whole better. This replaces every earlier date and the order "P7, then P4b".

**Where it comes from.** The owner brought the brief of another agent: to make the extension a real rival for people who write software with agents, whatever their level. It was compared with `docs/AUDIT-FEATURES.md`. Most of what it asks exists. Two things were new and right: **a library of methods that the agent chooses by itself** (the open standard Agent Skills), and **what was checked, said by the panel from the facts**. The goals it gives to every lot: understand the project, plan, change, check, correct; interfaces that are clean and usable by everyone; knowledge that is dated and has its source; small models helped, not flooded; a gain that is measured.

**The order** (the prompts are in `docs/SESSION/`, the table in `docs/AUDIT-FEATURES.md` section 10.10): P7g, P8a, P7f, P8b, P8c, P8d, P8e, P8f, P8g, P8h, P8i, P8j, P7h; P7d, P7k, P7i and P7j each as soon as what it waits for has come; P8k and P8l if time allows; P8m, the dress rehearsal; then P4b.

**Two choices of design by the agent, to be confirmed in their lots:** the official documentations are copied from their makers' git repositories with P7's tool, at the project's version, so that nothing is collected or given again by us (P8k); a picture of a page is taken by the browser already on the computer, as a command with its card (P8l). Neither needs an index, a server or a change of the rules.

**Not done before the release:** a full audit of the three projects and a market study as a lot of their own; training a model; several specialised agents; documentation collected in mass; embeddings and a lasting index of the project, as long as no measure asks for them.

**Answered by the owner the same day:** for P7j, the extension may start a program that the user added one by one, its command shown in full, and no MCP server is reached over the network in 1.0; the rule "the extension starts no process itself" (D-073) changes for that case only, and only once P7j is built. For P7k, searches inside known documentation sites first, without a key, then a measure before any paid service.
