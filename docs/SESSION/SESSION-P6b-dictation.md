# Lot P6b: the desktop's channel, and dictation in the composer

> **A plan, written on 15 December 2026 (D-077); aligned at the end of P6a.** Not launched before the desktop project has answered `docs/handoffs/DESKTOP.md` section 12. New chat tab, the owner addressed in French, files in English.

Branch: `feat/p6b-dictation`, from `develop` with P6a merged. Version **0.29.0**. Estimate: 6 hours, then the owner's test.

## Goal and why

Developers dictate their prompts (the owner: a very important function). The desktop application already has the microphone, the speech model and a local channel with a dictation verb. The extension adds a client of that channel and a microphone button.

## What exists (read in the desktop's code, `02214923`, nothing was run)

- **Finding it:** `endpoint.json` in the desktop's local data folder (protocol, `pipe` or `unix`, the address, the process). It is written when the channel starts and removed when it stops.
- **Opening it:** the channel sends a nonce; the client answers in `hello` with an HMAC-SHA-256 made from the file `plugin-secret`. One JSON object per line.
- **Dictating:** `speech.start` with the purpose `dictation` and the target `question` (the text as heard) or `document` (spoken punctuation applied). Events give the session, the seconds, the loudness, then `transcribing`; the reply gives `text` and `language`. `speech.stop` ends the listening, `cancel` drops it.
- **Limits:** one request at a time on a connection, 30 a minute, closed after 10 minutes without a request. The desktop's own window has priority and stops our dictation.
- **Refusals to say in plain words:** the application closed, the channel off, no microphone, no speech model installed, busy, nothing heard, no usable licence, another protocol version.

## Tasks

1. The channel's client, a pure module tested against a scripted channel: find, open, prove, ask, cancel, every refusal, a channel that closes halfway.
2. The composer's microphone button: listening, the seconds, transcribing; a click or Escape stops; the text lands at the cursor, beside what was already written. **It is never sent by itself.**
3. The command and its key, compared with the reference's dictation (audit line C24); what is missing said in one sentence that names the desktop application.
4. Privacy: no sound in the extension, no transcript and no secret in a log, the secret read at each connection and never kept.
5. A real dictation by the owner, in French and in English, with code words (file names, `camelCase`): the rate of words to correct is written down.
6. Documents, the human test, the next prompts.

## To decide with the owner at the start

1. **The guard test** allows a closed list of Node modules in `src/`, and `node:net` (needed for a local pipe) is not in it. It opens no network connection here, but the rule changes: the owner's agreement, then `node:net` in the channel's module alone, with a test that it opens only the address of `endpoint.json`.
2. **Press to start and press to stop** (recommended, what the desktop does), or hold a key while speaking.
3. **The target:** `question` (recommended: the words as heard), or `document` (spoken punctuation applied).

## Limits known in advance

The desktop application must run on the same machine as VS Code's window. In a remote window (SSH, WSL) the extension runs elsewhere and cannot reach it: dictation is absent there, and says so.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
