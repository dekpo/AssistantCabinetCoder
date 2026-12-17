# Prompt for the desktop project: give the coding extension a web page to read

> To launch in a new chat tab **of the project `AssistantCabinetDesktop`**, when its plan allows it (its 0.2.8 comes first). Written on 17 December 2026 by the extension project, which changed nothing there. The desktop's own rules and plan win over this file.

## The request

Read `docs/handoffs/DESKTOP.md` section 18 of the repository `AssistantCabinetCoder`, beside this one (read only). The owner decided on 16 December 2026 that the coding agent must reach the web through this application, with a consent for each site.

## What was read in your code at `0ca9e45a`, to check again

- `apps/desktop/src-tauri/src/web_access.rs`: `read_link` and `fetch_in` read a page under `Policy::user_link()`; `MAX_PAGE_CHARS` is 24 000.
- `readers/html_text.rs`: `squeeze` puts the lines of a `pre` block on one line.
- `plugin/protocol.rs`: `Verb::open_to` lists the verbs open to `ClientKind::Coding`; no verb reads a page.

## Suggested tasks

1. Answer the four questions of section 18 in `docs/handoffs/CODER-EXTENSION.md`, in a new section, with the contract of the verb, its capability, its reply and its codes. **This alone unblocks the extension's design.**
2. The text of a page for code: `pre` blocks kept line by line with their indentation, `text/markdown` and `application/json` accepted, the rest of a long page given on request, the links of the page. Check that the answers of the window about ordinary pages do not change.
3. The verb, open to `coding` only, with a switch of its own that is off by default, the same protections as the window, one page at a time, and the window always first.
4. Contract tests and an example file that the extension copies for its scripted application.

## To ask the owner

Whether this door needs the Workstation licence, and where the consent is asked (recommended: in the panel of the extension, where the question was born, the application keeping its own switch).
