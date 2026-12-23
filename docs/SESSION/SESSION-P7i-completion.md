# Lot P7i: completion while typing

> **The server answered on 21 December 2026** (its `docs/handoffs/CODER-EXTENSION.md` section 15, branch `feat/coder-completion`, D-163): yes on the Mac with `granite-code:3b` (Apache 2.0), first piece 579 ms, 30 tokens 863 ms at a new place and 417 ms at the next key, the first line right to the letter 15 times of 50 (a strict measure). The route `POST /ide/v1/completions` (`features.completion`, the model named by `data[].completion: true`) is proposed, not built. **The owner said yes on 21 December 2026** to building it, because the route does not depend on one model: a better completion model replaces `granite-code:3b` later on the server's side, measured the same way, with no change of ours. Still: do not launch this lot before the server announces `features.completion` in a build.
>
> **Before that answer:** do not launch before the server project has answered `docs/handoffs/SERVER.md` section 29 with a route, a flag and its measure. Written on 17 December 2026 (D-083). If its first completion takes more than about one second, this lot is not launched: say so to the owner.

> **Aligned at the end of the day of 21 December 2026 (D-106):** still waiting for the server (the coordinating agent's message of 10:15 confirms it). Baseline when it starts: version 0.45.0 (P7d web pages D-112, P8n read aloud D-113, merged from `feat/p8-day`), 2 247 tests (2 236 pass, 10 skipped, 1 fail: the French words of `docs/handoffs/DESKTOP.md`, not a lot's); next free decision D-114, lesson 152, bench task 47. The lessons of the day that touch this lot: 150 (search the tests before naming a word of a closed list) and 151 (the webview tests hold the page's shape: run them all before the full suite).

> **Aligned again after Lot P7j (21 December 2026, D-115):** the tools of other programs (MCP) built on `feat/p7j-mcp`, version 0.46.0. Baseline once that branch is merged into `develop`: version 0.46.0, **2 294 tests (2 284 pass, 10 skipped, 0 fail)**; next free decision **D-117** (D-116: web pages and reading aloud tested with the real desktop, no code changed), **lesson 153**, bench task 47. Lesson 152 touches this lot: a test that waits on a real process states its order and bounds its start apart from its request.

> **Aligned again after Lot P7k (21 December 2026, D-117):** searching known sites built on `feat/p7k-web-search`, version 0.47.0. Baseline once that branch is merged into `develop`: version 0.47.0, **2 316 tests (2 306 pass, 10 skipped, 0 fail)**; next free decision **D-118**, lesson **154**, bench task **48**. Lesson 153 touches this lot: in a measure, read each answer itself, not its status.

> **Launch it: the route is built (21 December 2026, the server's D-170, its lot 73).** Read, read only, section 17 of the server's `docs/handoffs/CODER-EXTENSION.md` on its branch `feat/core-completion-route` (commit `991ee0fb`, on GitHub `dekpo/AssistantCabinetServer`; the local folder `../AssistantCabinetServer` is on another branch, never change it): the exact contract is its `docs/IDE-CONTRACT.md` **section 9**, with two additive fields in section 2 (`features.completion`, the card's `completion`). **First step of this lot, before any code:** copy that file over our `docs/IDE-CONTRACT.md` (a vendored file: a change is made there and copied over), on this lot's branch, then run the contract's comparison test and say what it shows.
>
> **The server to use:** the server's development server on the Mac, **`http://192.168.75.1:1976`** (no key, a test licence, the installed server's `coder-*` models and `coder-complete`; the owner starts and stops it; if it does not answer, ask her). The installed server stays `:1975`, without the route until the series of packages that goes with the desktop 0.3.0. On this PC, `:1976` is the server of this lot's tests, its measure and its human test (a separate profile whose `assistantCabinetCoder.serverUrl` is `http://192.168.75.1:1976`). **Checked by the agent of P7j at 18:10 (Paris):** `GET /ide/v1/models` says `features.completion: true`, `coder-complete` has `"completion": true` and every other card `false`; a Python completion (`def add` with its docstring, `max_tokens` 32, `stop` `"\n\n"`) answered `return a + b` in 0.13 s, then 0.05 s at once; a conversation naming `coder-complete` is refused `invalid_request` 422 on `body.model`.
>
> **What section 17.1 asks of us, in short:** send nothing unless `features.completion` is true; leave the completion card out of the conversation picker (`capabilities.tools: false`); `POST /ide/v1/completions` with `prompt`, `suffix`, `language`, `max_tokens` 1 to 64 (32), `stop` (a string or at most 4), `temperature` (0), `model` optional; about 2 000 tokens before the cursor and 400 after it, cut by us (window 4 096; beyond it `context_too_large` 413); the reply is not streamed, an empty `text` shows nothing; **never a wait, never a resend:** `user_busy` 429 (`data.limit` 1), `server_busy` 503 `completion_busy` or `completion_not_loaded` show nothing and ask again at the next key; **close the previous request at each key**; key and licence as for the conversation (401, 402 `licence_required`). The installed server's `1975` and the release are not this lot's: P7k's human test may still run on `:1975` meanwhile.

Branch: `feat/p7i-completion`, from `develop`. Version: the next minor one (0.48.0). Estimate: 8 hours, and 20 minutes of test.

## Goal and why

The grey text that a developer accepts with Tab. Copilot and Continue have it; it is the first thing a developer looks for. We believed that VS Code kept it for Copilot: it does not (lesson 108). `vscode.languages.registerInlineCompletionItemProvider` is open to every extension.

## Tasks

1. **`src/completion.ts`, pure:** the text before and after the cursor, cut to the window the server gives; when not to ask (inside a word, after a deletion, in a file too large, a selection); the cleaning of the answer (a repeat of what follows, a fence, too many lines); a small memory of the last answers.
2. **The call:** its own function beside `chat.streamChat`, without the line of the conversations, given up at the next key, one at a time, 250 ms after the last key, and never again for one minute after three failures.
3. **The provider** in `extension.ts`, thin. Off in an untrusted folder, in a file that `.gitignore`, `files.exclude` or `search.exclude` leaves out, and in `.env` and its like.
4. **Settings:** one switch, **off by default** in the first version (each key sends code to the server), and the languages. A mark in the status bar, with one click to pause it.
5. Another provider of completions (Copilot) may be on: ours never disables it; the README says what is seen.
6. The server's flag absent: no provider is registered, and the README says why.
7. The log: counts and durations only, at most one line a minute.

## The measure

Fifty places cut in invented and public code of three languages: the share that is right to the letter, the share accepted as it is by a reader, the time to the answer (median and the slowest tenth), alone and while a conversation runs.

## To decide with the owner at the start

Off by default (recommended), or asked once at the first start.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
