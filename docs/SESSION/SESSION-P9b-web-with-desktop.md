# Lot P9b: web pages and searches of known sites, seen with the desktop application 0.3.0

> **Written on 23 December 2026, at the end of Lot P9a (D-128). Waits (D-129, 26 December 2026):** the owner first runs a session of improvements from a prompt of her own, and 1.1.0 is not published yet. Before starting this lot, read D-129 and what her session left (its decisions, its version, whether it published), and correct the lines below that it made untrue. Read `docs/SESSION/COMMON-RULES.md`, `AGENTS.md` and what it lists first. The list of this lot comes from D-123 point 6 and P9a's prompt ("Not in this lot"): nothing new is added to it without the owner.

Branch: `feat/p9b-web-with-desktop`, from `develop` once P9a and the owner's session of improvements are merged (1.1.0 or later; published only if that session did it, D-129). The owner creates it (lesson 155). Version: unchanged (1.1.0) if the lot changes nothing in `src/`, `media/` or the README; otherwise **1.1.1** for a correction, **1.2.0** for a new behaviour, with `package.json`, `package-lock.json`, `test/manifest.test.ts`, the README's install line, the bench's `extensionVersion` (`test/bench/context-bench.ts`), and `publish.yml`'s `VSIX_SHA256` at the very end, after the owner's yes. Since P9a the pipeline takes the file's name from the tag. Estimate: 4 hours, then the human test (about 30 minutes), then a publication only if the package changed.

Where P9a left it: version 1.1.0; the suite counts **2 470 tests (2 459 pass, 11 skipped, 0 fail on the Windows PC)**; next free decision **D-134** (D-129 is the deferred publication, D-130 to D-133 are P4b-prep's), lesson **173**, bench task **50**. Open VSX's ownership claim, issue #17793 of `EclipseFdn/open-vsx.org` (D-128 point 5), was **granted** (D-129 point 4): unless a session before this one did it, register the trusted publisher with her (**Settings > Trusted Publishers**: repository `dekpo/AssistantCabinetCoder`, workflow `publish.yml`, environment `publish`), one click per message.

## Goal and why

The web pages (P7d, D-112) and the searches of known sites (P7k, D-117) go through the desktop application's `web.read`. Both were seen only with a development build of the desktop (D-116, P7k's run record). The desktop 0.3.0 is now installed by its own installer on the PC and on the Mac: this lot sees both features with it, plays what was "not shown", runs again the two measures, and corrects what it finds.

## Tasks

1. **Read the facts first.** The desktop project's `docs/` for its release 0.3.0 (read only, never changed): the `web_read` capability, the switch "Web pages read for VS Code" (its French label in the desktop), what it refuses (private addresses, schemes, sizes), its answer to a robot check and to a redirection written in the page (`docs/handoffs/DESKTOP.md` section 21 told it). The extension's `pages.ts`, `search.ts` and `web.ts`. What changed since D-116 is written in the decision.
2. **The channel alone** with the installed 0.3.0 (a small script of the agent's over `src/channel.ts`, as D-116 did): `hello` and its capabilities; a page in parts; a missing page; `http://` and a private address refused; a JSON address; PyPI's project page and the Rust blog's `releases/latest` (were "Client Challenge" and "Redirect" pages, D-116): what 0.3.0 gives now.
3. **The "not shown" of P7d and P7k**, each seen or written why not: the switch off (`web_read_disabled`), a redirection to another site, PyPI in the panel (the JSON look-up of one exact name), a role with the word `websearch`, the light theme of the cards.
4. **The two measures again** on `coder-medium` (the Mac's server): P7d's ten questions newer than the model (D-116: 0 of 10 without the tool, 9 of 10 with it) and bench task 47 (`test/bench/search-task.ts`, `--search on|off`). Lesson 153: read each call's result, not only its status. A score that falls is a finding about the desktop 0.3.0 or the extension, written for the owner.
5. **Corrections:** what is the extension's and costs less than an hour, with its test; the rest written in the decision for the owner to place; what is the desktop's goes to `docs/handoffs/DESKTOP.md` (the owner carries it).

## Not in this lot

- The licence refusal (W2): it waits for the server project's test server.
- Another editor than the VS Code family.
- D-099 point 7's table (a) to (v): the owner places those lines.

## The human test (`docs/human-tests/P9b-web-with-desktop.md`, to write)

On the PC, VS Code portable in the scratchpad (lesson 158), the package of the day (or 1.1.0 from the store if nothing changed), the desktop application 0.3.0 open with its channel and its web switch on. Every step written from the captured window (lesson 168); no server restarted or changed (they serve the desktop application too). Steps: a web page read after **Allow this site**; a search on a known site after **Search**; the switch off in the desktop, then the panel's sentence; one search refused by **Refuse**.

## Done means

Each point seen or its reason written; the full suite, lint and format clean; the run record, the decision and the lessons; the human test passed; a publication only if the package changed, with the SHA-256 the owner said yes to; `docs/handoffs/DESKTOP.md` told what concerns the desktop. The agent cleans everything it put outside the repository (D-079) and says so. Git stays the owner's: at the end, the branch, the commit subjects and the full commands.
