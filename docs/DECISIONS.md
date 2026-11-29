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
