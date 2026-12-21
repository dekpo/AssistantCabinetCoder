# Lot P8n: the panel reads aloud, with the desktop application's voices

> **Built on 21 December 2026 by the day session: version 0.45.0, decision D-113, human test `docs/human-tests/P8n-read-aloud.md` (played with the scripted application).** The desktop answered on 21 December 2026 (its `docs/handoffs/CODER-EXTENSION.md` section 11.2, branch `feat/connected`; our `docs/handoffs/DESKTOP.md` section 20); its contract won over this file (no language field, no setting `readAloudReasoning`, D-113 point 4). **Still owed, once a desktop build names `read_aloud` (the desktop 0.3.0, its run 09):** the owner's listening step with the real voice. This file is kept as the lot's record; do not launch it again. Written on 20 December 2026, at the owner's wish, after P8e.

> **Aligned at the end of the night of 20 to 21 December 2026:** P8j is done (0.42.0, D-105), on `feat/p8-night` until the morning's merge. What this lot reuses from it: in `media/panel.js`, `announce(word)` (the live region, said only when the word changes) and `announceEnd(wasBusy, sameConversation)` (once at the end of an answer of the conversation shown: finished, its note, or its failure; nothing on a tab change); the texts in `messages.ACCESS_PANEL`. The alerts read aloud should follow the same events (the phase `approval` for a card waiting, the end of an answer), on the extension's side rather than the page's, since a tab not shown is read too. Baseline: version 0.42.0, 2 197 tests (2 187 pass, 10 skipped); next free decision D-106, lesson 147, bench task 47.

Branch: `feat/p8n-read-aloud`, from `develop`. Version: the next one. Estimate: one day, and 20 minutes of test.

## Goal and why

The owner, 20 December 2026: a speaker button in the composer, after the roles menu, that turns reading aloud on and off. A developer leaves the editor while the agent works; the panel calls them back by voice when they are needed, and reads the finished answer. No coding tool does this well. The voice is the desktop application's (local, nothing leaves the computer), through the channel already used by dictation (P6b, D-081) and calculations (P6c, D-082): the extension sends text, the application speaks. The extension never plays a sound itself.

## What is read

1. **The finished answer** of the tab shown: its text as on screen, sent as Markdown so that the application turns code blocks and large tables into a short note. Never the cards, tool arguments, file contents, command outputs, diffs, timings.
2. **Alerts**, as codes the application says in the user's language (never an English sentence of ours): an edit waits for Accept or Reject; a command waits to be allowed; the agent asks a question (P8f); a long work ended (more than about 30 seconds) or failed; the connection was lost. An alert of another tab is read too, without its title (the user's text).
3. **The reasoning**, only with a new setting `assistantCabinetCoder.readAloudReasoning` (machine scope, off by default): the reasoning shown in each step, cut to a bound to choose by measure.

The language of the voice is the application's settings, the same as the answers' (D-061).

## Tasks

1. **Read the desktop's answer first**; the names below give way to its contract.
2. **A pure module** (for example `readaloud`): what to send and when, from the session's events; one reading at a time; a new answer replaces the one read; an alert replaces a reading; a dictation stops the reading; nothing read while the button is off. All of it tested without VS Code and without the application (`test/support/fake-desktop.ts` extended).
3. **The channel:** the verb, its capability (offered only when the `hello` reply names it), its events and codes; the connection opened as dictation opens it; `busy` and `window` accepted at once.
4. **The button:** a speaker after the roles chip, with three states: off, on (speaking shows a small sign and a click stops), unavailable (greyed, its title says why: application closed or too old, voice off or not installed, no licence, with the words the desktop gives). Its state kept in global state. Escape stops a reading when nothing else holds Escape (P4d's rule).
5. **Texts** in `src/messages.ts` only; identifiers added to `AGENTS.md`; no content in the log: the reading's codes, durations and counts only.
6. **Width:** the button fits the narrowest panel (159 points, lesson 139).
7. Decision, lessons, README, human test.

## What the agent does and what the owner does

The agent plays every case with the scripted application, then with the owner's real application **started by the owner** (lesson 138): the step says which build and gives the command in full. The owner turns the button on, sends one request that ends with an edit to accept, and listens; then says whether the answer and the alert were understood, the names of functions well said, and the voice not too talkative. No step faster than about 20 seconds.

## Done means

An answer read and an alert heard in VS Code with the application's voice; the button's three states in pictures at 159 and 400 points, light and dark; the full suite, lint and format clean.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
