# Lot P7k: search the web

> **The desktop answered on 21 December 2026** (its `docs/handoffs/CODER-EXTENSION.md` section 11.1, question 4; our `docs/handoffs/DESKTOP.md` section 20): **no search service is planned on its side.** A search inside a documentation site goes through P7d's `web.read` on the site's own search page (`https://docs.example.org/search?q=...`), under that site's consent: no key, no service, no new consent. This is the third way below, the owner's choice. A search page built by a script answers `link_no_text`: the measure says which sites this way serves. A search across the web stays the owner's choice, not in the desktop 0.3.0.
>
> **P7d is built and merged (0.44.0, D-112), but no desktop build reads pages yet.** Do not launch before a desktop build names `web_read` (the desktop 0.3.0): this lot's measure needs real pages. The owner has chosen (17 December 2026): the third way below, searches inside known documentation sites, without a key; then the measure of what is missing, before any paid service. Written on 17 December 2026 (D-083).

> **Unblocked on 21 December 2026 (D-116):** the desktop application of the owner's Windows computer runs `feat/connected` (tag `connected-after-coder-doors`) in development mode, its channel and "Pages web lues pour VS Code" on, and its `hello` names `web_read`; it is released with the desktop 0.3.0. P7d's measure is done (9 right of 10 with `read_web_page`, 0 without). Two sites seen that day: PyPI's project pages answer a robot check as a page ("Client Challenge"), and the Rust blog's `releases/latest` a redirection written in the page; this lot's measure says which search pages answer text. Baseline: version 0.46.0, 2 294 tests (2 284 pass, 10 skipped, 0 fail); next free decision D-117, lesson 153, bench task 47. Lesson 147: the agent plays its human test itself, in a separate profile, through the window's DevTools port.

Branch: `feat/p7k-web-search`, from `develop`. Version: the next minor one (0.47.0). Estimate: 4 hours.

## Goal and why

P7d reads an address that the user gives. A search finds the address: "what does this error of the new version mean?". Claude Code, Cursor, Codex and Gemini CLI have it.

## What must be settled first, by the owner

A search sends **the words of the question** to a company. With a page, only the address leaves. Three ways:

1. **A search service with a key**, paid by the user or by the owner, called by the desktop application. The surest results. The choice of the company, its price and what it keeps must be checked on the day.
2. **A search engine of one's own** (for example SearXNG, AGPL licence: to be checked against the rule on licences) beside the server. Nothing is paid, the words still reach the engines behind it, and somebody has to keep it running.
3. **Searches inside known sites**: the documentation of the languages and of the package registries, by their own public addresses. No company in the middle and no key, but it finds only what is there.

**Recommended:** start with the third, which serves code best and costs nothing, then measure what is missing before paying for the first.

## Tasks

1. The desktop's answer to question 4 of `docs/handoffs/DESKTOP.md` section 18; its contract.
2. A tool `search_web` (`query`): titles, addresses, two lines each, ten at most. A page is then read by P7d's tool, with its own consent.
3. The card: the words that leave the computer, in full, and to whom. A question holding a piece of the project's code is shown as it is.
4. The measure: ten questions about things newer than the model, with P7d alone and with the search.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
