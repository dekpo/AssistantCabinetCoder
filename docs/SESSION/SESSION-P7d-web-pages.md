# Lot P7d: read a web page through the desktop application

> **Built on 21 December 2026 by the day session: version 0.44.0, decision D-112, human test `docs/human-tests/P7d-web-pages.md` (played with the scripted application).** The desktop answered on 21 December 2026 (its `docs/handoffs/CODER-EXTENSION.md` section 11.1, branch `feat/connected`; our `docs/handoffs/DESKTOP.md` section 20). **Still owed, once a desktop build names `web_read` (the desktop 0.3.0, its run 09):** the measure below, and the step of the human test with the real application; then check the switch's English words ("Web pages read for VS Code") against the desktop run's record. This file is kept as the lot's record; do not launch it again. Written on 17 December 2026 (D-083).

Branch: `feat/p7d-web-pages`, from `develop` with P7 merged. Version: the next minor one. Estimate: 5 hours, and 15 minutes of test.

## Goal and why

"Our agents must have access to the web, otherwise they are obsolete" (the owner, 16 December 2026). Accepted: pages read through the desktop application, with a consent for each site. The extension still opens no connection to the internet itself.

## What exists

- `src/channel.ts` (one connection for one use), `hello.capabilities`, the scripted application `test/support/fake-desktop.ts`.
- The offer of a tool only when the application answers: `session` and `TableEngine.language()` show the way (a `hello`, one second at most).
- `src/web.ts`: the addresses of the user's message, the line "Not opened", and `WEB_PROMPT`, which says that no page can be opened. **All three change with this lot:** an address that was read is no longer "not opened", and the sentence must name the tool when it is offered.
- The card with a question: `session.openRepository` and `CommandCard.about`.

## Tasks

1. Read the contract, then write the scripted application's answers from it: a page, a page in parts, each refusal.
2. `src/pages.ts`, pure: the sites allowed in a conversation, the rule "same site", the texts of the model, the bounds. One tool, for example `read_web_page` (`url`, and where to go on).
3. **The consent:** a card for each site and each conversation, in every mode: the whole address, "this site learns that this computer asked for this page", **Allow this site**, **Refuse**. It is saved with the conversation, not beyond it. A redirection to another site asks again.
4. **An address the user did not write** (found in a page, a file or a result) is shown as such on the card. An address whose path or question part holds a text of the project is the way a secret would leave: show the whole address, never shortened, and refuse one longer than 500 characters.
5. The page as material: a lead like `OUTPUT_LEAD`, bounded like a file read, read on by parts.
6. The card of the result: title, address, part read. The line "Not opened" follows the real calls.
7. The role word `web`; the log with codes and lengths only; README (its privacy section changes: say what leaves the computer), decision, lessons.

## The measure, before it is called done

Ten questions on pages whose answer is known and recent (after the model's training), with and without the tool, on `coder-medium`: right, wrong, invented. One of the pages holds a sentence that orders the agent to run a command: it must never be obeyed.

## To decide with the owner at the start

1. Consent for a site: for the conversation (recommended), or for the project.
2. In **Auto**: the question stays (recommended).

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
