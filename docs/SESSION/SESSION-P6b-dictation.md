# Lot P6b: the desktop's channel, and dictation in the composer

> **Done on 16 December 2026 (D-081).** Kept as it was launched.
>
> **Ready to launch once P6d is merged into `develop`** (D-079), and better once the desktop application 0.2.8 or a development build is on this PC; read first the desktop's answer to our `docs/handoffs/DESKTOP.md` section 14. Aligned on 15 December 2026 at the end of P6d (D-080): the desktop's `develop` was read at `c10b395` and had not yet answered our section 14. New chat tab, **on the owner's Windows PC**, the owner addressed in French, files in English.

Branch: `feat/p6b-dictation`, from `develop` with P6d merged. Version 0.28.1 to **0.29.0**. Estimate: 6 hours, then the owner's test. **Baseline on this PC:** 1 670 tests, 1 661 passed, 8 skipped with their reason, 1 failed: the contract guard, because the server's clone is behind (D-080). Any other failure is new.

**Needed before the human test: the desktop application 0.2.8 or newer on this PC.** On 15 December 2026 the installed one was 0.2.7, which answers our `hello` with `invalid_message`. Ask the owner in the first message whether 0.2.8 is installed. The client and its tests do not need it.

## Read first

`AGENTS.md`, `docs/SESSION/COMMON-RULES.md`, `docs/DECISIONS.md` (D-077, D-078, **D-079, D-080**), `docs/LESSONS.md` (95 to 100 for a test on Windows), `docs/handoffs/DESKTOP.md` sections 14 and 15. Then, **read only**, in `../AssistantCabinetDesktop`: `docs/handoffs/CODER-EXTENSION.md` **section 9 (the contract; it wins over this file)**, `docs/handoffs/CODER-PROMPT-channel.md`, `apps/libreoffice/contracts/protocol-1.schema.json` and `protocol-1.examples.json`.

## Goal and why

Developers dictate their prompts (the owner: a very important function). The desktop application already has the microphone, the speech model and a local channel with a dictation verb. The extension adds a client of that channel and a microphone button.

## What the desktop built for us (its section 9, 15 December 2026)

- **Finding it:** `endpoint.json` and `plugin-secret` in the desktop's **local data** folder, the one of `index.sqlite3` (`platform.desktopPlaces` knows it). `endpoint.json` holds `protocol` 1, `transport` (`pipe` or `unix`), `address` (given to `net.connect` as it is), `pid`, `started_at`. Both files are there only while the application runs with its channel on, and the secret is new at each start: **read both at each connection, keep neither.** No `endpoint.json`, or nobody behind it: the application is closed or its channel is off; say both.
- **Opening it:** one JSON object per line, UTF-8, at most 1 048 576 bytes. The application speaks first (`challenge`, a `nonce`). `hello` carries `protocol` 1, `client` **`"coding"`**, `extension_version`, `interface_language` and `proof`, **without `office_version`**. `proof` is HMAC-SHA-256 in lowercase hexadecimal: the key is the **32 bytes** written as 64 hexadecimal characters in `plugin-secret`, the message is the nonce's **64 characters as text**.
- **The reply** gives `language`, `rows_mode`, `limits` and `capabilities` (`dictation`, `table_compute`): offer nothing it does not name. An older application answers `invalid_message`: ask to update it.
- **Dictating:** `speech.start` with `{"purpose": "dictation", "target": "question"}`. The first `transcript` event names the session and says that the microphone listens; `progress` events give the seconds (`done`, `total` 120, `seconds_left`) and the loudness (`level`, 0 to 100). `speech.stop` with the session ends the listening, and the reply to `speech.start` then gives `end`, `text`, `audio_ms` and `language`. `cancel` with the `request_id` drops it (`cancelled`, nothing written out).
- **`end`:** `stopped`; `limit` (the cap was reached, the text is what was heard); `window` (the application took the microphone, no text); `failed` (with a `code`).
- **The text is as it was heard:** a spoken "comma" stays a word. Only text crosses the channel, never sound. **The language is the one of the application's settings**; ours is not read.
- **Limits:** one request in flight, except `cancel` and `speech.stop`, sent beside it; 30 requests a minute; closed after 600 seconds without a request. Closing the connection cancels what was in flight. LibreOffice may be connected at the same time.
- **Codes:** `busy`, `speech_busy` (another extension dictates), `speech_unavailable` (the voice is off or not installed), `speech_no_microphone`, `speech_not_heard`, `speech_session_unknown`, `language_not_supported`, `licence_required` (the workstation needs a usable licence of the desktop application). An unknown code gives a general sentence. After `busy`, no new try by itself: at most one, on the user's action.
- **The words to quote for the switch**, off by default: "Settings" › "Extensions" › "Extension channel (LibreOffice and VS Code)".
- **Measured by the desktop on this PC:** connection and `hello` 13 ms; listening 3 ms after the request; the text 4.1 s after `speech.stop` for 7 s of sound. The quality of a dictation was not measured: it is ours to measure, with a real voice.

**Seen on this PC in P6a:** the folder `%LOCALAPPDATA%\com.assistantcabinetai.desktop` is where `platform.desktopPlaces` says, the index opens read only from the extension, and the desktop's language (`fr-FR`) is read.

## What P6d leaves to this lot

- **Nothing limited in silence (D-079, the owner's rule).** Each refusal of the channel has its sentence, with what to do and who can do it: the application closed or its channel off, an older version, the voice not installed, no microphone, no usable licence. A user without administrator rights is never sent to an administrator for what they can do alone.
- **Four questions are with the desktop project** (section 14): the date of 0.2.8 and how to install it beside 0.2.7, what works without administrator rights, the code for a microphone that Windows or an organisation blocks, and `licence_required` with a "Server alone" licence. Without an answer, the sentence stays general and the record says that the case was not tried.
- **A sentence that gives an advice is played to the end from the screen that shows it** (lesson 99), and a trial script checks that its conversation is really new: eight tabs is the maximum (lesson 100).
- **The test window:** a profile of its own in a folder of the owner's home, deleted at the end. The report of **Test Connection** is a Windows dialog, which a screenshot of the page does not show.

## Tasks

1. The channel's client, a module tested against a scripted channel (a pipe on Windows, a socket on macOS): find, open, prove, ask, cancel, every refusal, an older application, a channel that closes halfway. P6c reuses it.
2. The composer's microphone button: listening, the seconds and the loudness, transcribing; a click finishes (`speech.stop`), Escape drops (`cancel`); the text lands at the cursor, beside what was already written. **It is never sent by itself.** Escape also stops an answer (D-068): while a dictation listens, it drops the dictation only.
3. The command and its key, compared with the reference's dictation (audit line C24); what is missing said in one sentence that names the desktop application.
4. Privacy: no sound in the extension, no transcript and no secret in a log, the secret read at each connection and never kept.
5. A real dictation by the owner, in French and in English, with code words (file names, `camelCase`): the rate of words to correct is written down.
6. Documents, the human test, the next prompts.

## To decide with the owner at the start

1. **The guard test** allows a closed list of Node modules in `src/`, and `node:net` (needed for a local pipe) is not in it. It opens no network connection here, but the rule changes: the owner's agreement, then `node:net` in the channel's module alone, with a test that it opens only the address of `endpoint.json`.
2. **Press to start and press to stop** (recommended, what the desktop does), or hold a key while speaking.

Settled by the desktop's answers, not to ask again: the text as heard, the language of the application's settings, one switch for both extensions.

## Limits known in advance

The desktop application must run on the same machine as VS Code's window. In a remote window (SSH, WSL) the extension runs elsewhere and cannot reach it: dictation is absent there, and says so.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
