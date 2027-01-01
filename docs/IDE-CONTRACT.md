# IDE API contract (`/ide/v1`, `ide_api` = 1)

Single source of truth shared by the gateway (`AssistantCabinetServer`, Lots 15 to 19) and the VS Code extension (`AssistantCabinetVSCode`, Lots X0 to X4). The server's Lot 15 commits this file as `docs/IDE-CONTRACT.md`; the extension repository vendors a copy as `docs/IDE-CONTRACT.md` and a test compares the two when both are present. English, like the whole repository.

This surface is **additive**. It does not change `docs/CONTRACT.md`: every route, field, status and error code the desktop app relies on keeps its current behaviour.

The surface grows lot by lot. Each section says which lot delivers it; a server that has not got a feature says so in `features` (section 2) and the extension must tolerate that. `ide_api` stays `1` for every additive change; it changes only for a break.

## 1. Availability

- Controlled by `IDE_ENABLED` (`off` by default). The routes are **mounted only when it is `on`**. When it is `off` the application is the same object graph as today: a request to `/ide/...` gets exactly the answer any unknown path gets (the framework's own `404`, `{"detail":"Not Found"}`), not a custom error. The extension reads that `404` as "the editor surface is not enabled on this server".
- Same transport and protection as `/v1`: the gateway's address and port, HTTP or HTTPS (`TLS_MODE`), `Authorization: Bearer <key>` when `AUTH_MODE=required`, the rate limit, the security and no-store headers, no CORS.
- `GET /health` is unchanged (liveness, answers without a key); the extension may call it first and learns nothing IDE-specific from it.
- The server never fetches a URL on a client's behalf and never stores what it receives: code, messages, tool definitions, tool arguments, tool results, images and files exist in memory for the duration of the request only.

## 2. `GET /ide/v1/models` (Lot 15)

Every **chat alias** the gateway serves (`MODEL_ALIASES` minus the embedding alias; `:cloud` models refused as everywhere), including the aliases of `IDE_ONLY_ALIASES`, **except an alias of the desktop catalogue (`cabinet-...`) whose `coding_range` is `null`** (D-123). From 0.3.4 no name of the desktop catalogue is in the code range (D-198), so none is listed, with two exceptions: `basic_chat` below (D-M25), and `cabinet-small` and `cabinet-xxl` on a server that serves no `coder-*` conversation model (`coding_range` below). Such an alias is hidden here, not forbidden: a request that names it on `/ide/v1/chat/completions` is served. Aliases only: no runtime weight name, digest or size ever appears.

```json
{
  "object": "list",
  "ide_api": 1,
  "edition": "server",
  "default_model": "coder-medium",
  "features": {
    "agents": false,
    "document_analysis": false,
    "image_description": false,
    "stop_at_every_stage": true,
    "reasoning_round_trip": true,
    "caller_fairness": true,
    "queue_status": true,
    "phases": true,
    "licence": true,
    "completion": false
  },
  "data": [
    {
      "id": "coder-medium",
      "object": "model",
      "created": 1761500000,
      "owned_by": "assistant-cabinet",
      "context_window": 131072,
      "max_output_tokens": 16384,
      "max_context_window": 262144,
      "capabilities": { "tools": true, "vision": false },
      "coding_range": { "profile_gb": 16, "rank": 2, "also_first_for_gb": [] },
      "completion": false,
      "reasoning": { "levels": ["low", "medium", "high"], "default": "medium", "measured": true }
    }
  ]
}
```

| Field | Meaning |
| --- | --- |
| `ide_api` | Integer version. The extension refuses any other value than the one it knows. |
| `default_model` | From D-171: the alias a conversation request that names no `model` gets, the editor's own default: `IDE_DEFAULT_MODEL_ALIAS` when it names a conversation alias of the editor, else the best model of the code range that is served (`coder-xl`, then `coder-large`, `coder-compact`, `coder-medium`, `coder-mini`; from 0.3.4, D-200), else the desktop's `DEFAULT_MODEL_ALIAS` (`""` on a server without a chat model). Never a model of completion. A client starts on it. Absent on an older server: read `default_model_alias` of `GET /health`. Additive: `ide_api` stays 1. |
| `edition` | `"server"` or `"personal"`, the edition installed (D-157): the Personal edition is installed in one person's profile, listens on this computer only and runs on the processor. `GET /health` says the same. Absent on an older server: read it as `"server"`. Additive: `ide_api` stays 1. |
| `features.agents` | `true` from Lot 16 when `GET /ide/v1/agents` is available. |
| `features.document_analysis` | `true` from Lot 17 when `IDE_DOCUMENT_ANALYSIS=on` and `POST /ide/v1/files/analyze` is mounted. |
| `features.image_description` | `true` from Lot 17 when `IDE_VISION_ALIAS` names a vision-capable alias (so the analysis route can describe images and scanned pages) **and `features.document_analysis` is also `true`**: the flag says what the route can do, so it is `false` while the route is not mounted. Asked again at each call of this route: the runtime must report `vision` for the weight now. |
| `features.reasoning_round_trip` | Always `true` from lot 46c (D-126): answers carry the model's reasoning (`reasoning`, section 3) and an assistant message may give it back. A server without the flag neither sends nor reads it. |
| `features.caller_fairness` | Always `true` from lot 61 (D-140): the editor gate counts each workstation (section 3, **Concurrency**) and may answer `user_busy` 429. A server without the flag counts every request alike and never answers `user_busy` on this door. |
| `features.queue_status` | Always `true` from lot 61 (D-140): `GET /ide/v1/status` exists (section 8) and `server_busy` carries the counts of the line (section 3, **Errors**). |
| `features.phases` | Always `true` from lot 46e (D-141): a streamed request may ask for the phases of its processing with `stream_options.include_phases` (section 3, **Phases**). A server without the flag ignores that option and streams as before. |
| `features.licence` | Always `true` from lot 69 (D-154): this server checks its licence, and answers `licence_required` 402 without a usable one (section 3, **Errors**). It says nothing of the licence itself: `GET /health` does (`licence`, `docs/CONTRACT.md`). |
| `features.completion` | From lot 73 (D-170): `true` when `POST /ide/v1/completions` has a model to run, that is when an alias of `IDE_COMPLETION_ALIASES` is served and the runtime holds its model; asked again at each call of this route. `false` otherwise, and on a server without the route (absent there: read it as `false`). Additive: `ide_api` stays 1. |
| `features.stop_at_every_stage` | Always `true` from Lot 45 (D-101): the server stops a request whose client closes the connection, at every stage (waiting for a slot, prompt evaluation, answer, streamed or not; section 3, **Stop**, D-100). A server without the flag may keep a request it no longer needs until its first token. |
| `data[].id` | The alias, sorted ascending. |
| `data[].context_window` | Tokens one request may hold (prompt + answer): `min(configured window, the model's own maximum)` (`effective_context_window`). The gateway sends exactly this value to the runtime as `num_ctx` on every request and **never varies it for an alias**, because a runtime reloads a model whose context size changes between requests. |
| `data[].max_output_tokens` | `min(IDE_MAX_OUTPUT_TOKENS, context_window // 2)`. |
| `data[].max_context_window` | From Lot 45 (D-101): the model's own maximum, in tokens, as the runtime reports it from the weight's metadata (cached per model), or `null` when the runtime cannot say (down, or no such metadata). Information only: the gateway never sends more than `context_window`; a larger window is the administrator's choice (`cabinet models context`). Asked in the same parallel round as the capabilities. |
| `data[].capabilities.tools` | `true` when the runtime reports the `tools` capability for the weight behind the alias (model metadata, cached per model); `false` when it does not, or cannot say, and always `false` for a model of completion (`completion: true`). Never an error. |
| `data[].capabilities.vision` | `true` when the runtime reports the `vision` capability for the weight; `false` otherwise. |
| `data[].coding_range` | `{"profile_gb": 8 \| 16 \| 32 \| 64, "rank": 1 \| 2, "also_first_for_gb": [...]}` for an alias of the tested range of code models (D-122; the range of 30 December 2026, D-198), `null` for every other alias. `profile_gb` is the machine the model is meant for (64: 64 GB and more), `rank` 1 the first choice of a profile: a client lists the marked aliases first, by profile then rank. An alias is marked only while the runtime serves exactly the tested files for it and its `context_window` is at least 32 768; so also `null` while the runtime is down (and an unmarked `cabinet-...` alias is then absent). Additive: `ide_api` stays 1. **`also_first_for_gb`** (from 0.3.4, D-198, additive; absent on an older server): the other profiles in which this alias is the first choice too, whole numbers, ascending; `[]` for an alias that is first nowhere else. The range: `coder-compact` `{8, 1, [16]}`, `coder-mini` `{8, 2, []}`, `coder-medium` `{16, 2, []}`, `coder-large` `{32, 1, []}`, `coder-xl` `{64, 1, []}`; no alias holds `{16, 1}`: the first choice of 16 GB is `coder-compact`. **A server updated from 0.3.3 or before that serves no `coder-*` conversation model** keeps the mark `cabinet-small` (`{16, 2, []}`) and `cabinet-xxl` (`{128, 1, []}`) had, so that an editor that used one is not left with an empty list; the first `coder-*` conversation model installed takes both out of the list. `128` appears nowhere else, and a client offers neither as a code model. |

| `data[].basic_chat` | From D-M25, present and `true` only on `cabinet-nano`, and only when this server has no other conversation model for the editor and its computer holds no code model (under 16 GB of memory, as a rule). It is the desktop's smallest model, not one of the tested range (`coding_range` `null`) and not a code model: a client offers it for a plain conversation, with no tool and no agent, and says so. `capabilities` are `false` whatever the weight reports. Absent on every other card and on an older server, where the alias is not listed. |
| `data[].completion` | From lot 73 (D-170): `true` for a model of completion while typing (an alias of `IDE_COMPLETION_ALIASES`), served on `POST /ide/v1/completions` only (section 9): a client leaves it out of its conversation picker, and `POST /ide/v1/chat/completions` refuses it (`invalid_request` 422, `data.fields` `["body.model"]`). `false` for every other alias. Absent on an older server: read it as `false`. Additive: `ide_api` stays 1. |
| `data[].reasoning` | From D-133, only for a model that can reason: `levels`, the reasoning levels a request may choose in `reasoning_effort` (section 3), from the least reasoning to the most, in the words `"off"`, `"low"`, `"medium"`, `"high"`, `"on"`; `default`, the level a request that names none gets (`IDE_MODEL_THINK`, `IDE_THINK`, else the engine's own default; `"default"` when it cannot be told); `measured`, `true` when the levels were measured on the engine by us (every `coder-*`, and `cabinet-small` and `cabinet-xxl`, measured when they were in the range), `false` when they are what the model declares, which the engine may not honour. A model without a switch has two levels (`["off", "on"]`), a `gpt-oss` model three (`["low", "medium", "high"]`, it cannot turn its reasoning off). With `IDE_REASONING_CHOICE=off` the administrator has locked the choice: `levels` holds the default alone. Absent: the model cannot reason, or the runtime is down. A client shows a level picker filled from `levels` only. **An empty `levels` offers no choice, like an absent `reasoning`; the one difference is that such a model may still reason by itself, so a `reasoning` field can arrive with its answers** (a model of Ollama's library that reports the capability and declares no value, `measured: false`; any `reasoning_effort` sent to it is refused 422 with `data.levels: []`). **The words are open for a model with `measured: false`**: it carries the words the model itself declares (`xhigh`, `max`...), in the model's order; the five words above are those of our measured models. A client shows any word as it comes, in the order given. Additive: `ide_api` stays 1. |

Errors: the usual envelope (`unauthorized` 401, `rate_limited` 429). If the runtime is down the list is still returned (aliases come from configuration) with `tools: false`, `vision: false`, the configured window and `max_context_window: null` and `coding_range: null`.

A client reads only the fields it knows: Lot 45 added `max_context_window` and `features.stop_at_every_stage`, lot 61 `features.caller_fairness` and `features.queue_status`, lot 46e `features.phases`, lot 69 `features.licence`, lot 73 `features.completion` and `data[].completion`, and an older extension ignores them.

## 3. `POST /ide/v1/chat/completions` (Lot 15)

OpenAI Chat Completions shape, with tool calling and images. **No output-language directive, no `output_locale`, and no system prompt of the server's own, with one additive exception (D-132, lot 57): for an alias of ours (`coder-*`, `cabinet-small`, `cabinet-xxl`), **and only when the last user message asks who or which model it is** (« who are you », « which model are you », « what are you based on », « qui es-tu »..., D-139), the server puts one short system message in front of the conversation, saying the alias's name and the family it is based on (« coder-medium, based on gpt-oss »), so that the model answers truthfully. Any other request gets no such message. The client's own messages, system messages included, follow it unchanged; an alias that is not ours (a model installed with `models pull`) gets nothing.** Beyond that message the client's messages are the whole conversation. Unknown request fields are ignored.

### Request

| Field | Accepted | Notes |
| --- | --- | --- |
| `model` | string | An alias. Absent means the editor's default, `default_model` of the list (section 2; from D-171: before it, `DEFAULT_MODEL_ALIAS`); on a server that has no default model (only code models, D-157) an absent alias is refused like an unknown one, with `data.requested` empty and the names in `data.allowed`. Unknown alias: `model_alias_not_allowed` 400. Embedding alias: refused the same way. |
| `messages` | non-empty list | Roles `system`, `user`, `assistant`, `tool`. |
| `messages[].content` | string, `null`, or list of parts | `null` is allowed for an assistant message that only carries `tool_calls`. Parts: `{"type":"text","text":...}` and `{"type":"image_url","image_url":{"url":"data:image/png;base64,..."}}`. Any other part type is `invalid_request` 422 (field name only). |
| image parts | `user` messages only | Only `data:` URLs with media type `image/png`, `image/jpeg`, `image/webp` or `image/gif` and valid base64. **An `http(s)` URL is refused** (`invalid_request` 422): the server fetches nothing. Limits: `IDE_MAX_IMAGES_PER_REQUEST`, `IDE_MAX_IMAGE_BYTES` per image (`payload_too_large` 413). An image sent to a model whose `capabilities.vision` is false is `provider_capability_unsupported` 400 (with `data.capability: "vision"`). A client that has an image to return from a tool puts it in a following `user` message, as OpenAI requires. |
| `messages[].reasoning` | assistant messages, string | From lot 46c (D-126): the `reasoning` this server returned with that answer, given back **unchanged, with its tool calls**, for as long as the task's tool calls go on. The runtime renders it before the message's calls, as the model's maker asks for tool work; the models' templates leave out the reasoning of messages before the last user message, so a client may drop it there. Counted with the other characters of the request (limits below). Ignored on the other roles. Never stored nor logged. |
| `messages[].tool_calls` | assistant messages | `[{"id","type":"function","function":{"name","arguments":"<JSON string>"}}]`. |
| `messages[].tool_call_id` | `tool` messages | The id of the call this message answers. |
| `tools` | list | `[{"type":"function","function":{"name","description"?,"parameters"?}}]`. An empty list means no tools. A missing `parameters` is read as `{"type":"object","properties":{}}`. Tool names: `^[A-Za-z0-9_.:/-]{1,128}$`. |
| `tool_choice` | `"auto"`, `"none"`, `"required"`, `{"type":"function",...}` | `"none"` drops the tools from the request. The other values are **accepted and ignored**: the runtime cannot force a call. Documented limit. |
| `stream` | bool | Default `false`. |
| `stream_options.include_usage` | bool | Streaming only. |
| `stream_options.include_phases` | bool | Streaming only, from lot 46e (D-141): the stream opens at once and says the phases of the request (below, **Phases**). Absent or `false`: the stream is what it was, byte for byte. Ignored by a whole answer. |
| `temperature`, `top_p`, `stop` (string or list), `seed` | optional | Passed to the runtime as options. |
| `max_tokens`, `max_completion_tokens` | optional | A ceiling, clamped: `min(requested or ceiling, IDE_MAX_OUTPUT_TOKENS, max_output_tokens)`. Out of range (`<1`, `-1`, too large) is read as "not asked". The VS Code extension sends none. |
| `n` | `1` or absent | Other values: `invalid_request` 422 with field `n`. |
| `reasoning_effort` | a level word, optional | From D-133: one of the levels the model card publishes (`data[].reasoning.levels`, section 2), for this request only; for example `"high"` for `coder-medium`, `"off"` for `coder-mini`. Absent: the administrator's level (`IDE_MODEL_THINK`, `IDE_THINK`), as before, byte for byte. A word the model does not offer (OpenAI's `"minimal"` or `"none"` included, and `"high"` for a model that only switches its reasoning on and off), any word but the default while `IDE_REASONING_CHOICE=off`, or a model that cannot reason: `invalid_request` 422 with `data`: `{"fields": ["body.reasoning_effort"], "levels": [...]}`, the levels it offers; never mapped to another, as the engine itself would silently. A value that is not a lower-case word: `invalid_request` 422 with `{"fields": ["body.reasoning_effort"]}`. Checked before a place in the line is taken. A chosen level that reasons is still given back in `messages[].reasoning` as above. |
| anything else | ignored | `parallel_tool_calls`, `response_format`, penalties, `user`, ... |

Limits (on top of the existing ones, only for `/ide/`): body at most `IDE_MAX_REQUEST_BODY_BYTES`; the characters of all text contents, of the `reasoning` given back on assistant messages, of the `arguments` of the tool calls of earlier messages and of the JSON of `tools` at most `IDE_MAX_CONTEXT_CHARS` (`context_too_large` 413 with `chars` and `limit`); a request whose characters (the same count: every text content, **the arguments of earlier tool calls, as compact JSON,** and the JSON of `tools`) divided by `IDE_OVERFLOW_CHARS_PER_TOKEN` (default `2`, from Lot 45, D-101) already exceed the alias's `context_window` is refused `context_too_large` 413 with `estimated_tokens` (those characters divided by the ratio, rounded up) and `context_window` (a certain overflow only: the runtime would silently cut the oldest messages otherwise). The ratio 2 is cautious for every language; English, JSON and code measured about 3.5 characters per token, so an administrator whose editors send those may raise it. Passing the guard does not guarantee fit: the client budgets with the `context_window` it was given and reads `usage.prompt_tokens` back.

**Concurrency.** A gate separate from the desktop's: at most `IDE_MAX_CONCURRENT_GENERATIONS` (default 1) editor requests run at once, and at most `MAX_QUEUED_GENERATIONS` (16, shared setting, a line of its own) wait. IDE traffic can never take a desktop slot, and the reverse. The file analysis (section 5) takes a place in the same line.

- **The wait.** A request waits at most `IDE_QUEUE_WAIT_SECONDS`, counted from its arrival (from lot 61, D-140; unset: the shared `QUEUE_WAIT_SECONDS`, 120), then `server_busy` 503 with `data.reason: "queue_timeout"`; a full line refuses at once with `queue_full`. The editor door is silent while a request waits: no header and no byte until the runtime's first piece, unless the request asked for its phases (below, **Phases**): its stream then opens at once and says its place in the line. The wait does not count in `IDE_REQUEST_TIMEOUT_SECONDS` (default 900), which is the longest silence of the runtime once the request runs (loading the model and reading the prompt, then between two pieces), not the desktop's `LLM_REQUEST_TIMEOUT_SECONDS`. So the first byte can come up to the wait plus that timeout after the request was sent; `wait_seconds` of `GET /ide/v1/status` (section 8) gives the wait.
- **Fairness per workstation** (from lot 61, D-140, `features.caller_fairness`; the desktop gate's rule, D-069). One workstation runs at most `IDE_PER_CALLER_CONCURRENCY` requests at once (unset: the gate's size less one, at least 1); its next request waits behind its own while the other workstations go ahead. One workstation keeps at most `IDE_PER_CALLER_QUEUE` requests waiting (default 4); one more is refused at once with **`user_busy` 429, `data.limit`** (that number). Inside those limits the order is first come, first served, per request: an agent step that ends gives its slot back and the tab's next step enters at the back of the line.
- **What identifies a workstation**, never a tab: with `AUTH_MODE=required`, the name of the key (one key per workstation; the header is ignored); otherwise the header **`X-Assistant-Cabinet-Actor`**, a stable label per workstation reduced to ASCII letters, digits and `-_.`, 40 characters at most (a random identifier kept by the client; never a person's or a machine's name); **without a usable label, the client's address**, so that developers without a label never share one limit. The address is used by the gate only, in memory: it is never published, logged or registered (the register keeps the label, or `anonymous`, as before). A label can be forged: this is fairness between colleagues, not a protection; keys are.

### Response, `stream: false`

```json
{
  "id": "chatcmpl-<hex>",
  "object": "chat.completion",
  "created": 1761500000,
  "model": "cabinet-code",
  "choices": [{
    "index": 0,
    "message": {
      "role": "assistant",
      "content": null,
      "tool_calls": [{"id": "call_<hex>", "type": "function",
                      "function": {"name": "read_file", "arguments": "{\"path\":\"a.py\"}"}}]
    },
    "finish_reason": "tool_calls"
  }],
  "usage": {"prompt_tokens": 812, "completion_tokens": 24, "total_tokens": 836}
}
```

- `content` is the text, or `null` when there is only `tool_calls`. `tool_calls` is absent when there are none.
- `reasoning` (from lot 46c, D-126): the reasoning the model wrote before this answer, a string, absent when it wrote none. The name is the one Ollama's own OpenAI door uses. **Keep it with the message and give it back** on that assistant message in the next requests of the same task: measured on `gpt-oss:20b`, long tool work fails in 12.5 % of requests without it and 0.4 % with it, and every reasoning model of the tested range answers better (`docs/CODE-MODELS.md` section 9). Show it if you wish; the server keeps only its length.
- `finish_reason`: `"tool_calls"` when at least one call was returned; `"length"` when the runtime stopped on the output ceiling; otherwise `"stop"`.
- `arguments` is always a JSON **string** (the runtime's object, serialised, non-ASCII kept). `id` is `call_` + 24 hex digits, generated by the gateway when the runtime gives none.
- `name` (from D-162): a token of the model's template that the runtime left in it (`open_file<|channel|>commentary`, seen on `gpt-oss`) is cut at its first `<|` when what is left is the name of a tool the request offered; any other name is passed as the runtime gave it, and the client refuses it as an unknown tool. The same in a stream.
- No text **and** no tool call is `empty_answer` 502 (existing code). Only tool calls is a success. The weight name never appears: `model` is the alias.

### Response, `stream: true` (`text/event-stream`)

`data: {json}\n\n` lines ending with `data: [DONE]\n\n`, in this order:

1. `{"object":"chat.completion.chunk","choices":[{"index":0,"delta":{"role":"assistant","content":""},"finish_reason":null}]}`
2. zero or more text chunks `delta: {"content": "..."}`, and before them, as the model writes it, zero or more reasoning chunks `delta: {"reasoning": "..."}` (from lot 46c, D-126; a client joins them in order to get the message's `reasoning`);
3. for each tool call, **one** chunk carrying the whole call: `delta: {"tool_calls":[{"index":0,"id":"call_...","type":"function","function":{"name":"...","arguments":"{...}"}}]}` (`index` increments per call; the runtime delivers calls complete, so they are never split; a client must still accept split calls, accumulating by `index`);
4. one chunk with an empty `delta` and the `finish_reason`;
5. only if `stream_options.include_usage` is true: one chunk with `"choices": []` and `"usage": {...}`;
6. `data: [DONE]`.

The status code and headers are sent after the first chunk of the runtime is received (an unreachable runtime is an HTTP error with a code, not a broken stream), exactly as the desktop route does. A long prompt therefore delays the headers: clients use a generous first-byte timeout (the extension's default is 900 seconds). An error after the stream started is one `data: {"error": {"code","message","data"}}` event followed by `data: [DONE]`.

**Phases** (from lot 46e, D-141, `features.phases`; asked with `stream_options.include_phases: true`). The stream opens at once (200, `text/event-stream`), before any wait, and carries, besides the chunks above, objects with an `event` key and no `choices`:

- `{"event": "phase", "phase": "<word>", "elapsed_ms": n, "phase_ms": n, ...}`: where the request stands. `elapsed_ms` counts from its arrival, `phase_ms` from the start of this phase. The words, in the order a request meets them: `queued` (waiting for a place at the editor gate; with `position`, 1-based, and the line's `running`, `waiting` and `limit`, as `GET /ide/v1/status` counts them), `loading` (the model is not in the engine's memory with this request's window; the engine loads it), `reading` (the engine has the request and has not written yet: it reads the prompt, or serves first the requests ahead on the same model), `reasoning` (reasoning pieces come), `writing` (text comes) and `calling` (the model writes a tool call, which the engine holds until it is whole; with `pieces`, the pieces written so far). `loading` and `reading` carry `model_ahead`: how many requests of this server, on either door, run on the same model and reached it before this one; the engine serves one request of a model at a time unless its administrator gave it more slots, so a `reading` with `model_ahead` above 0 is mostly a wait for the model, not a reading. A phase comes before the piece that opened it. The engine gives no progress of a load or of the reading of a prompt: nothing is guessed.
- **A beat:** with nothing else to send for 5 seconds, the current phase is sent again with its numbers updated (`phase_ms`, `position`, `model_ahead`, `pieces`). A client may use it as a sign of life: a silence of more than 15 seconds is a lost connection.
- **The end:** before the chunk that carries `finish_reason`, `{"event": "end", "reason": "<finish_reason>", "timings": {...}}`, the durations of the request, numbers only: `queued_ms`, `reasoning_ms` and `total_ms` on the gateway's clock; `load_ms`, `prompt_ms` (the reading of the prompt) and `output_ms` (all the writing, reasoning included) on the engine's; `prompt_tokens` and `output_tokens`. A value the engine did not give is `null`. An answer that fails has no `end`.
- **Errors:** a refusal decided at once (`user_busy`, `server_busy` with `queue_full`, any validation) stays an HTTP error. Anything after the stream opened is the in-stream error event followed by `data: [DONE]`: `server_busy` with `queue_timeout` and the same `data` as the HTTP answer (reason and counts), an unreachable runtime, and every failure of section **Errors**.
- **The cost:** with tools in the request, the gateway asks the engine for a sign of every piece (Ollama's `logprobs`) to see a call being written; it reads only their number. Measured on the Mac AI server (8 December 2026, Ollama 0.40.12): the same answer, byte for byte, 1 to 4.5 % slower (`coder-mini` 1 %, `coder-medium` 2 to 3 %, `coder-compact` 4.5 %); without it, a call of 500 to 1 100 pieces was 5.8 to 9.8 seconds of silence. A request without tools is not changed.

A stream with phases, read on the branch's gateway on 8 December 2026 (`coder-medium`, not loaded, one tool; the texts shortened, the repeated chunks left out):

```text
data: {"event":"phase","phase":"loading","elapsed_ms":1,"phase_ms":0,"model_ahead":0}
data: {"id":"chatcmpl-...","object":"chat.completion.chunk",...,"delta":{"role":"assistant","content":""},...}
data: {"event":"phase","phase":"loading","elapsed_ms":5020,"phase_ms":5020,"model_ahead":0}
data: {"event":"phase","phase":"reading","elapsed_ms":6022,"phase_ms":0,"model_ahead":0}
data: {"event":"phase","phase":"reasoning","elapsed_ms":6028,"phase_ms":0}
data: {...,"delta":{"reasoning":"..."},...}
data: {"event":"phase","phase":"calling","elapsed_ms":6352,"phase_ms":0,"pieces":16}
data: {"event":"phase","phase":"calling","elapsed_ms":11354,"phase_ms":5002,"pieces":566}
data: {...,"delta":{"tool_calls":[{"index":0,"id":"call_p9kn9ci4","type":"function","function":{"name":"write_file","arguments":"{...}"}}]},...}
data: {"event":"end","reason":"tool_calls","timings":{"queued_ms":0,"load_ms":5587,"prompt_ms":410,"prompt_tokens":166,"reasoning_ms":323,"output_ms":8650,"output_tokens":952,"total_ms":14651}}
data: {...,"delta":{},"finish_reason":"tool_calls"}
data: [DONE]
```

A request that waited behind another (same day, `coder-medium`, gate of one): `{"event":"phase","phase":"queued","elapsed_ms":0,"phase_ms":0,"position":1,"running":1,"waiting":1,"limit":1}` every 5 seconds, then `reading` at 13.4 s, `reasoning`, `writing`, and `timings.queued_ms` 13 374.

**Stop** (D-100). A client that closes the connection before the answer ends (an editor's Stop button) ends the request at once, at every stage, streamed or not: a request still waiting for a slot gives its place back and never reaches the runtime; during the prompt evaluation or the answer, the gateway closes its request to the runtime, which stops generating, and the slot is free for the next request at once. Nothing more is sent to the closed connection, and the register records the outcome `client_closed`. No error code is involved.

### Errors

The usual envelope `{"error":{"code","message","data"}}`. Codes used: `invalid_request` (422, field names only), `model_alias_not_allowed` 400, `model_not_permitted` 400, `context_too_large` 413, `payload_too_large` 413, `provider_capability_unsupported` 400, `provider_unreachable` 503, `provider_error` 502/504, `empty_answer` 502, `server_busy` 503, `user_busy` 429 (from lot 61), `rate_limited` 429, `unauthorized` 401, `licence_required` 402 (from lot 69). **No error code of this contract is new to the gateway**: each one also exists on the desktop door (`docs/CONTRACT.md`); `user_busy` is the desktop's own code since D-069, used on this door from lot 61 (D-140).

What `data` says of a refusal of the gate (from lot 61, D-140), numbers only, never a model, a label or a text:

- `server_busy` 503: `data.reason` (`queue_full` or `queue_timeout`), and the line as it stands at the refusal, the refused request left out: `data.running` (requests running), `data.waiting` (requests waiting) and `data.limit` (the gate's size, `IDE_MAX_CONCURRENT_GENERATIONS`). A client that resends waits for a random pause first: after `queue_timeout` 1 to 3 seconds, three times at most; after `queue_full` 15, then 30, then 60 seconds, each with a random part.
- `user_busy` 429: `data.limit`, the workstation's `IDE_PER_CALLER_QUEUE`; this workstation already has that many requests waiting. Resend once one of its own requests has ended.

What `data` says of `licence_required` 402 (from lot 69, D-154), on `POST /ide/v1/chat/completions`, `POST /ide/v1/files/analyze` and `POST /ide/v1/completions` (from lot 73) only: `data.reason` is `missing`, `ended`, `released`, `invalid` or `this_computer_only` (the server's licence has no shared server, and this request comes from another computer); an unknown word is read as the general case. `data.valid_until` (Unix seconds, UTC) is there whenever the server holds a verified licence, so also with `this_computer_only`, where it is in the future. It always comes before any stream opens, never inside one. 402 and not 401: no key mends it. Nothing is gained by sending the request again before a person has acted. `GET /ide/v1/models`, `/status` and `/agents` stay open.

What `data` says of a failure of the runtime (from lot 46c, D-127 and D-128), machine words only, never a text of the runtime or of the model:

- `provider_error`: `data.reason` names the kind its error text gave: `tool_call_parse` (the model wrote a tool call the runtime could not read; on `gpt-oss`, a call begun with no reasoning before it, section 3 `reasoning`), `runner_stopped`, `out_of_memory`, `runtime_error` (any other failure inside the stream), `timeout`, `malformed_stream`, `model_not_installed`; `data.upstream_status` when the runtime answered with an HTTP error. A resend of a request that failed with `tool_call_parse` before any byte reached the client is harmless (no tool ran).
- `empty_answer`: `data.reason` is `cut_reasoning` (the output ceiling cut the reasoning), `reasoning_only` (the model ended inside its reasoning) or `no_output` (nothing the runtime could read, such as a call header it never finished).
- `context_too_large` 413 also comes **from the runtime**, with `data.context_window`: the gateway sends `truncate: false`, so a conversation longer than the window is refused instead of having its first messages, the user's question included, dropped without a word. Passing the guard above does not prevent it; the client then shortens the conversation (a summary) as for the guard. No error, log line or register entry contains message text, tool names with arguments, tool results, tool definitions, image bytes or file content.

## 4. `GET /ide/v1/agents` (Lot 16)

The catalogue of **agent profiles** the administrator publishes for code work: a role, its instructions, the tools it may use and, optionally, the model alias it prefers. The gateway only serves the file; it applies nothing itself.

Source: `ide-agents.json` in the `config` folder (next to `server.env`; an administrator edits it with Notepad; read at each request when its modification time changes, so no restart is needed). A missing file is an empty catalogue. A malformed file is an empty catalogue plus one log metadata line (`ide_agents_unusable`), never an error to the client.

```json
{
  "object": "list",
  "ide_api": 1,
  "data": [
    {
      "id": "reviewer",
      "name": "Reviewer",
      "description": "Reviews a change and reports problems without editing files",
      "model": "cabinet-code",
      "tools": ["read", "search"],
      "instructions": "Review the change. Do not edit files. ...",
      "user_invocable": true
    }
  ]
}
```

| Field | Rules |
| --- | --- |
| `id` | `^[a-z0-9][a-z0-9-]{0,47}$`, unique. |
| `name`, `description` | Non-empty strings, at most 80 and 300 characters. |
| `model` | `null`, or an alias that is in the IDE alias set; otherwise the entry is dropped (and counted in the log metadata). |
| `tools` | List of at most 64 strings `^[A-Za-z0-9_.:/*-]{1,128}$`. The names are the editor's, opaque to the server. |
| `instructions` | Markdown text, at most 20 000 characters. |
| `user_invocable` | Boolean, default `true`. |

The file is **data written by the administrator**, not a constant of the product: the server ships no agent text. A file entry that does not validate is dropped; the others are served.

## 5. `POST /ide/v1/files/analyze` (Lot 17, only when `IDE_DOCUMENT_ANALYSIS=on`)

Turns a document or an image that lives on the developer's machine into text the model can use. The extension reads the file locally (the server cannot) and sends the bytes; the server returns text and keeps nothing.

```json
{ "filename": "report.pdf", "media_type": "application/pdf",
  "content_base64": "<base64>", "mode": "extract", "question": null }
```

```json
{ "object": "file_analysis", "filename": "report.pdf", "media_type": "application/pdf",
  "pages": 12, "text": "...", "truncated": false,
  "images": [ { "index": 0, "page": 3, "description": "..." } ],
  "warnings": [ "scanned_pages_described:4" ] }
```

| Input | Rules |
| --- | --- |
| `media_type` | `application/pdf`; the OOXML types for `.docx`, `.xlsx`, `.pptx`; `text/plain`, `text/markdown`, `text/csv`, `application/json`; `image/png`, `image/jpeg`, `image/webp`, `image/gif`. Anything else: `provider_capability_unsupported` 400 with `data.media_type`. The server trusts neither the file name nor the declared type: it checks the content's signature and refuses a mismatch (`invalid_request` 422, field `media_type`). |
| `mode` | `"extract"` (text, tables as Markdown, notes) or `"describe"` (images and scanned pages through `IDE_VISION_ALIAS`; with `question`, the description answers it). `"describe"` without a vision alias: `provider_capability_unsupported` 400 with `data.capability: "vision"`. |
| limits | `IDE_MAX_FILE_BYTES`, `IDE_MAX_FILE_PAGES`, `IDE_MAX_ANALYSIS_CHARS` (text beyond it is cut, `truncated: true`); `payload_too_large` 413. |
| safety | Parsed in a **separate worker process** with a time and memory limit; macros, external links, embedded objects and scripts are neither run nor followed; zip-based formats are checked for size and ratio before reading. A worker that fails or times out is `provider_error` 502 with `data.reason: "analysis_failed"`; the gateway keeps running. The file is never written to disk by the gateway. |
| `warnings` | Machine codes with an optional `:count`, never prose. |

Counts toward the IDE gate and rate limit like a chat request.

### Clarifications (Lot 17b, D-055)

These fix what the text above leaves open. Nothing here adds an error code.

- **Request.** `filename` is optional, is echoed in the answer (`null` when absent) and is never read, logged or recorded. `question` is optional, at most 2000 characters, and is used only by `"describe"`. `mode` is `"extract"` by default. Unknown fields are ignored. A malformed request is `invalid_request` 422 with the field names (`body.mode`, `body.question`, `body.media_type`, `content_base64`).
- **`pages`** is the page count of a PDF, the sheet count of a workbook, the slide count of a presentation, `1` for an image, and **`null` for a Word file and a text file** (no page count exists without laying the text out). A client must accept `null`.
- **`mode: "extract"`**: the text of every format. An image gives `text: ""`, `images: []` and the warning `image_not_described` (describing is `"describe"`'s job). The scanned pages of a PDF (fewer than ten visible characters) are only listed, in the warning `scanned_pages:N`.
- **`mode: "describe"`** needs `IDE_VISION_ALIAS` to name an alias of the editor whose weight reports `vision`; otherwise `provider_capability_unsupported` 400 with `data.capability: "vision"` (checked before the file is read). Per format:
  - an image: one description, which is both `text` and the single entry of `images` (`{"index": 0, "page": 1, "description": "..."}`); a failure of the model is the model's error (`provider_unreachable`, `empty_answer`, ...), because there is no text to keep; an image over `IDE_MAX_IMAGE_BYTES` is `payload_too_large` 413 with `data.limit`;
  - a PDF: the pages that have text are read as in `"extract"`, and up to `min(8, IDE_MAX_IMAGES_PER_REQUEST)` scanned pages are drawn and described, one model call per page; each description is written in `text` under its `--- Page N ---` line, after the line `[Image description]`, and is an entry of `images` (`index` counts from 0, `page` is the PDF page); a model failure on a page leaves the page as it was and is counted; a runtime that is unreachable or times out is asked once, not once per page;
  - any other supported format (Word, Excel, PowerPoint, text): `invalid_request` 422, field `mode`.
- **Warning codes**, each `code` or `code:N`: `pages_truncated:N` (pages beyond `IDE_MAX_FILE_PAGES` or slides, left out; `truncated` is `true`), `sheets_truncated:N`, `sheet_truncated`, `decoded_as_cp1252`, `scanned_pages:N`, `scanned_pages_described:N`, `scanned_pages_skipped:N` (scanned pages beyond the ceiling above), `description_failed:N` (pages whose description failed or was empty), `image_not_described`. Text longer than `IDE_MAX_ANALYSIS_CHARS` (descriptions included) is cut and `truncated` is `true`.
- **Which refusal gives which error.** The declared `media_type` is not one of the twelve: `provider_capability_unsupported` 400, `data.media_type`. An old Office file (`.doc`, `.xls`, `.ppt`) under any declared type: the same. The content contradicts the declared type, or a text type holds binary data: `invalid_request` 422, field `media_type`. Bad base64, an empty file, a damaged, encrypted, protected or booby-trapped file: `invalid_request` 422, field `content_base64`. Larger than `IDE_MAX_FILE_BYTES`: `payload_too_large` 413, `data.limit`. A worker that fails, is killed or times out: `provider_error` 502, `data.reason: "analysis_failed"`. A full editor gate: `server_busy` 503 or `user_busy` 429, as in section 3.
- **One slot of the editor gate** is held for the whole request, the reading and every description included.

## 6. What the surface deliberately does not do

Fetch URLs; store anything; the Ollama native API (`/api/*`); embeddings (the desktop `/v1/embeddings` stays the only route); a streamed completion while typing; force a tool call; read, create or write files on a client machine (that is done by the editor and the extension, with the user's approval). Adding any of these later is a new, additive version of this file. (Lot 46c removed "expose the runtime's own hidden reasoning" from this list: the reasoning is now returned and taken back, never stored, D-126. Lot 73 removed "inline (fill-in-the-middle) completion": section 9, D-170.)

## 7. Settings

All optional, documented in `docs/CONFIGURATION.md` and `docs/USER-GUIDE.md`, edited with `cabinet config set KEY=VALUE` (Lot 11) or Notepad, applied by `cabinet restart`.

| Setting | Default | Lot | Meaning |
| --- | --- | --- | --- |
| `IDE_ENABLED` | `off` | 15 | `on` mounts the `/ide/v1` routes. |
| `IDE_ONLY_ALIASES` | empty | 15 | Chat aliases **hidden from the desktop** (not in `GET /health` `aliases` / `context_windows` and not in `GET /v1/models`), still served on `/ide`. Empty hides nothing. Must be chat aliases of `MODEL_ALIASES` and must not contain `DEFAULT_MODEL_ALIAS` (`config check`). |
| `IDE_MAX_OUTPUT_TOKENS` | `16384` | 15 | Ceiling of one IDE answer. |
| `IDE_MAX_CONTEXT_CHARS` | `1500000` | 15 | Ceiling of the text characters of one IDE request (messages + tools). Keep it above `IDE_OVERFLOW_CHARS_PER_TOKEN` × the largest editor window, or it refuses first. |
| `IDE_OVERFLOW_CHARS_PER_TOKEN` | `2` | 45 | Characters counted as one token by the certain-overflow guard (section 3): a decimal from `1` to `8` (`config check`). `config show` prints the default as `2.0`. |
| `IDE_MAX_REQUEST_BODY_BYTES` | `33554432` | 15 | Body ceiling for paths under `/ide/` (elsewhere `MAX_REQUEST_BODY_BYTES` is unchanged). |
| `IDE_MAX_IMAGES_PER_REQUEST` | `8` | 15 | |
| `IDE_MAX_IMAGE_BYTES` | `8388608` | 15 | Per image, decoded. |
| `IDE_MAX_CONCURRENT_GENERATIONS` | `1` | 15 | Separate gate for IDE generations. |
| `IDE_QUEUE_WAIT_SECONDS` | unset | 61 | The editor gate's longest wait, in seconds, above 0 (`config check`). Unset: `QUEUE_WAIT_SECONDS`, so the desktop's wait can stay short while the editor's is longer. |
| `IDE_PER_CALLER_CONCURRENCY` | unset | 61 | Editor requests one workstation runs at once, at least 1. Unset: `IDE_MAX_CONCURRENT_GENERATIONS` less one, at least 1. |
| `IDE_PER_CALLER_QUEUE` | `4` | 61 | Editor requests one workstation keeps waiting, 0 or more; one more is `user_busy` 429. |
| `IDE_REQUEST_TIMEOUT_SECONDS` | `900` | 15 | Runtime time limit for IDE generations. |
| `IDE_THINK`, `IDE_MODEL_THINK` | unset, empty | 15c | The editor's default reasoning, for every model and per alias (D-052). |
| `IDE_REASONING_CHOICE` | `on` | 46d | `off` locks each model to the level above: its card publishes that level alone and `reasoning_effort` may name no other (D-133). |
| `IDE_COMPLETION_ALIASES` | empty | 73 | The models of completion while typing (section 9), `alias,alias`; the first is the one a request that names no model gets. Each must be a chat alias of `MODEL_ALIASES` that is also in `IDE_ONLY_ALIASES` (`config check`: `not_a_chat_alias`, `not_editor_only`). `models remove` and `models rename` carry it along. Empty: the route refuses every request and is not announced. |
| `IDE_DEFAULT_MODEL_ALIAS` | empty | 73 | The editor's default model (D-171, section 2, `default_model`): a conversation alias of the editor (`config check`: `not_a_chat_alias`, `completion_alias`). Empty: the best model of the code range that is served (`coder-xl`, then `coder-large`, `coder-compact`, `coder-medium`, `coder-mini`; from 0.3.4, D-200), else `DEFAULT_MODEL_ALIAS`. `models remove` clears it and `models rename` carries it. |
| `IDE_COMPLETION_CONCURRENCY` | `2` | 73 | Completions running at once on the whole server, at least 1; one more is `server_busy` 503 `completion_busy`, never a wait. |
| `IDE_DOCUMENT_ANALYSIS` | `off` | 17 | `on` mounts `POST /ide/v1/files/analyze`. |
| `IDE_VISION_ALIAS` | empty | 17 | A chat alias whose weight reports `vision`; used to describe images and scanned pages. |
| `IDE_MAX_FILE_BYTES` | `20971520` | 17 | |
| `IDE_MAX_FILE_PAGES` | `300` | 17 | |
| `IDE_MAX_ANALYSIS_CHARS` | `400000` | 17 | |
| `IDE_ANALYSIS_TIMEOUT_SECONDS` | `120` | 17 | Worker time limit. |
| `OLLAMA_FLASH_ATTENTION`, `OLLAMA_KV_CACHE_TYPE`, `OLLAMA_NUM_PARALLEL` | unset | 18 | Runtime tuning for large contexts, passed by the launcher only when set (verified against the pinned Ollama release). |

Windows per alias stay in `MODEL_CONTEXT_WINDOWS` / `DEFAULT_CONTEXT_WINDOW` (`cabinet models context`). An alias meant for Agent or Plan should get 32 768 tokens or more; a professional code model on a large machine, 131 072 or more.

## 8. `GET /ide/v1/status` (lot 61)

The editor gate's line, read from the gateway's memory: the runtime is not asked, so the answer is immediate whatever the runtime does. Announced by `features.queue_status` (section 2). Same transport, key, rate limit and refusals as the other `/ide/v1` routes (section 1); absent with `IDE_ENABLED=off` like them. Placed after the settings so that the numbers of sections 4 to 7 stay.

```json
{
  "gate": { "limit": 1, "running": 1, "waiting": 3, "max_waiting": 16, "wait_seconds": 600 },
  "caller": { "running": 0, "waiting": 2, "concurrency": 1, "queue": 4 }
}
```

| Field | Meaning |
| --- | --- |
| `gate.limit` | Requests the editor gate runs at once (`IDE_MAX_CONCURRENT_GENERATIONS`). |
| `gate.running`, `gate.waiting` | Editor requests running and waiting now, every workstation together (chat and file analysis). |
| `gate.max_waiting` | Places in the line (`MAX_QUEUED_GENERATIONS`); past it, `server_busy` `queue_full`. |
| `gate.wait_seconds` | The longest wait in the line, in whole seconds, rounded up (`IDE_QUEUE_WAIT_SECONDS`, else `QUEUE_WAIT_SECONDS`). A client adds it to its own silence timer (section 3, **Concurrency**). |
| `caller` | The workstation that asks (section 3, **What identifies a workstation**): `running` and `waiting` are its own requests; `concurrency` and `queue` are its two limits (`IDE_PER_CALLER_CONCURRENCY` as applied, `IDE_PER_CALLER_QUEUE`). |

Numbers only: never a model, a label, an address or a text. A client reads it while one of its requests waits, at most every 5 seconds, not in a loop of its own: each read counts against `RATE_LIMIT_PER_MINUTE` when that limit is on. The live place of one request inside a waiting stream is another feature (server lot 46e).

## 9. `POST /ide/v1/completions` (lot 73)

Completion while typing (D-163, D-170): the text before the cursor and the text after it, and the reply is the text to insert there. Announced by `features.completion` (section 2); the model is the one whose card says `completion: true`. The route depends on no model: a better model of completion replaces the present one through `IDE_COMPLETION_ALIASES`, with nothing to change on the client's side. Same transport, key and rate limit as the other `/ide/v1` routes (section 1); absent with `IDE_ENABLED=off` like them. The shape is that of OpenAI's legacy completions, which carry a text after the cursor (`suffix`).

### Request

```json
{
  "model": "coder-complete",
  "prompt": "def total(items):\n    ",
  "suffix": "\n\nprint(total([1, 2]))\n",
  "language": "python",
  "max_tokens": 32,
  "stop": ["\n\n"],
  "temperature": 0
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `prompt` | yes | The text before the cursor, without any marker. |
| `suffix` | no, default `""` | The text after the cursor, without any marker. The model's own markers (each family writes "before" and "after" in its own words) are written by the server's side. |
| `model` | no | A completion alias (`completion: true`). Absent: the first of `IDE_COMPLETION_ALIASES`. Any other alias, or any request while none is set: `invalid_request` 422 with `data.fields` `["body.model"]`. |
| `language` | no | The editor's language identifier (`python`, `typescript`...), at most 64 characters. Accepted and not sent to the model today. |
| `max_tokens` | no, default `32` | From 1 to 64. |
| `stop` | no | One string or a list of at most 4, each from 1 to 64 characters: the answer ends before the first one. |
| `temperature` | no, default `0` | From 0 to 2. |
| `stream` | no | Only `false`: a completion is not streamed. |

Other fields of OpenAI's request are ignored. A field out of its range is `invalid_request` 422 naming it in `data.fields` (`body.max_tokens`...), never quoting its value. The characters of `prompt` and `suffix` together face `IDE_MAX_CONTEXT_CHARS`, then an overflow of the model's window that is certain at 8 characters a token (`context_too_large` 413 with `data.estimated_tokens` and `data.context_window`); code runs about 4 characters a token, so the rest is checked by the runtime itself, which refuses a text longer than the window instead of cutting its beginning (`context_too_large` 413 with `data.context_window`). The model's window is small (4 096 tokens for `coder-complete`): the client sends about 2 000 tokens before the cursor and 400 after it, cut by itself (measured: 7 000 + 1 400 characters of Python are 2 121 tokens).

### Response

```json
{
  "id": "cmpl-...",
  "object": "text_completion",
  "created": 1766300000,
  "model": "coder-complete",
  "choices": [{ "index": 0, "text": "return sum(items)", "logprobs": null, "finish_reason": "stop" }],
  "usage": { "prompt_tokens": 2410, "completion_tokens": 6, "total_tokens": 2416 }
}
```

`model` is the alias, never a weight name. `text` is inserted at the cursor as it is; it may be empty (the model had nothing to add), which is an answer, not an error. `finish_reason` is `length` when `max_tokens` ended it, `stop` otherwise.

### Never a wait

A completion is worth nothing after a second, so it never waits in a line:

- **One at a time per workstation** (section 3, **What identifies a workstation**): a second one while the first still runs is `user_busy` 429 at once, `data.limit` 1. The client closes the previous request at each key, which frees its place at once (below).
- **`IDE_COMPLETION_CONCURRENCY` on the whole server** (default 2): one more is `server_busy` 503 at once, `data.reason` `completion_busy`, with `data.running` and `data.limit`.
- **Never a swap of models:** when the model of completion is not in the runtime's memory and a request of the server (the desktop's or the editor's) is running, the completion is refused at once with `server_busy` 503, `data.reason` `completion_not_loaded`: loading it could put aside the model answering (17 s measured on a card of 8 GB, D-163 (9)). When nothing runs, it is loaded and served (1 s on the Mac Studio, 6 s on the Tower), and the runtime keeps it for the next ones.
- Completions take no place in the editor gate nor in the desktop's: a conversation is never refused because of them, nor the reverse.

After any of these refusals the client shows nothing and asks again at the next key; it never resends the same request. `completion_busy` and `completion_not_loaded` are new reasons of `server_busy`, a code of the desktop door; no error code is new.

### Stop

A client that closes the connection stops the runtime at once (D-100): the request is given up at the next key most of the time, so its place and the runtime are free for the next one. The register records it as `client_closed`.

### Errors and what is kept

Errors: those of section 3 (**Errors**), with `licence_required` 402 as on `POST /ide/v1/chat/completions` (its `data` as there) and `unauthorized` 401 without a key when `AUTH_MODE=required`. Nothing is stored: the register entry `ide_completion` holds the alias, the characters before and after the cursor, the characters given back, the tokens, the outcome and the duration; never a text, not even its hash, and never the language.
