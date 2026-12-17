# Lot P7i: completion while typing

> **Do not launch before the server project has answered** `docs/handoffs/SERVER.md` section 29 with a route, a flag and its measure. Written on 17 December 2026 (D-083). If its first completion takes more than about one second, this lot is not launched: say so to the owner.

Branch: `feat/p7i-completion`, from `develop`. Version: the next minor one. Estimate: 8 hours, and 20 minutes of test.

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
