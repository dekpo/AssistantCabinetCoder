# Lot P4i: the pictures of the panel, enlarged, scrolled and walked

> **Written on 12 December 2026 at the end of Lot P4m, on the owner's request of the same day.** This lot starts in a **new chat tab** and stands on its own. Talk to the owner in French (the question dialog too, lessons 44 and 47); every file stays English.
>
> **The first message to the owner holds, in this order:**
>
> 1. The task list (at most eight lines, an estimate each).
> 2. **The request for two screenshots of the reference** (Claude Code's extension), sent as they are, without hurry, never renamed: several pictures waiting above its message box, with the horizontal scroll bar; one picture enlarged, with what it shows to go to the next. They do not hold the lot back.
> 3. Every question to another project still unanswered (lesson 57): `docs/handoffs/SERVER.md` section 25, and whether the server has written its `docs/handoffs/CODER-PROMPT-licence.md` (task 7).
> 4. The open questions below, recommended option first, and the exceptions found by the search of lessons 30, 33 and 65, all at once.

Branch: `feat/p4i-image-viewer`, from `develop` once `feat/p4m-vision-model-trials` is merged into it (`git log --oneline -5 develop` must show that merge; if not, stop and tell the owner). Base of every `git diff --stat`: `develop`. Version **0.24.0** (from 0.23.0; the named exceptions are the version in `test/manifest.test.ts` and the package name in the README). **Baseline: 1 291 tests, all passing.** Estimate: **about 4 hours** of agent work, then the owner's test (about **15 minutes**).

**The calendar (changed by the owner on 12 December 2026, at night):** this lot is finished on **13 December** if possible. **Lot P5a runs at the same time in a folder of its own** (a git worktree, `/Users/ydekpo/Documents/CURSOR/AssistantCabinetCoder-p5a`); it touches no file of `media/` and wires nothing to the panel. This lot is merged first and takes the decision **D-072** and the lessons from **79**; P5a takes the numbers after them. Then P5b (14 and 15 December), P5c (16 December), the licence lot P4l (17 December), and the release 1.0.0 (18 to 20 December). This lot never delays the licence.

## Goal and why

The owner's request, 12 December 2026, during P4m's human test, after the reference's behaviour:

1. **A click on a picture enlarges it**, waiting above the message box or in a sent message.
2. **Several pictures stay on one line** with a horizontal scroll bar when they are wider than the panel.
3. **From the enlarged picture, go to the next and the previous one**, to look through them without knowing their names.

## State at the start (read in the code on 12 December 2026; read it again, lessons 40 and 43)

- **The bytes are already in the page.** `session.postImages` sends the whole picture of every image a state shows (`images`, base64), and `media/panel.js` keeps it in `imageCache` with its decoded bitmap. So nothing new is asked of the server, and no new message between the page and the extension is needed.
- **Thumbnails are canvases** (`thumbnail`, `drawBitmap`): 48 px high above the composer (`COMPOSER_THUMB_PX`), 96 px in a message (`TURN_THUMB_PX`), at most three times as wide as high: a wider picture is squeezed today. A click does nothing. Without bytes or a decoder, an icon stands for the picture (`image-chip`).
- **Two rows, both `flex-wrap: wrap`** (`.attachments`, `.user-images` in `media/panel.css`): with many pictures they go to the next line, and the composer grows.
- **At most 8 pictures** go with one request (`conversation.MAX_IMAGES_PER_REQUEST`), 8 MiB each (`workspace.MAX_IMAGE_BYTES`).
- **The page's policy** allows `img-src` from the extension's own files only: no `data:`, no `blob:` (D-037). The enlarged picture is therefore a canvas too, and the policy does not change.
- **Escape** stops an answer from the composer (`escapeStops`, P4d), and closes the menus.

## What to watch (each with a test)

1. **The page is redrawn often.** `drawAttachments` and `turnNode` make new elements at every state, many times a second while an answer comes. The enlarged view lives outside what is redrawn, and a row keeps its scroll position through a redraw.
2. **`pruneImages` closes a bitmap** that no state shows any more. The enlarged view closes, or goes to the neighbour, when its picture leaves (removed, message sent, another tab, another conversation). It never draws a closed bitmap.
3. **A key that waits becomes a key that is sent.** `pending:n` becomes a key of the conversation at the send: say what the enlarged view does then.
4. **Escape closes the enlarged view and nothing else:** it must not stop the answer. The same for Enter, the arrows and Shift+Tab.
5. **The size.** A large picture is drawn to fit the panel, at the screen's own sharpness, with a bound on the canvas. A picture smaller than the panel is not blown up.
6. **The keyboard and the reader's voice.** A thumbnail is a button (Tab, Enter or Space), the enlarged view is a dialog with a name, the arrows walk, and the focus goes back where it was.
7. **The conversation is never cut at the bottom (D-048).** One line of pictures above the composer takes less height than today's wrap.
8. **Privacy.** Nothing is written or logged: no file for "open in the editor", no picture name, at most a count.

## Tasks

1. **The rows on one line:** `.attachments` and `.user-images` scroll sideways, never wrap, keep their position through a redraw; a picture just added is brought into view. The remove button stays reachable.
2. **The thumbnails as buttons**, and their shape kept for a very wide picture (cut to the frame, not squeezed).
3. **The enlarged view:** over the whole panel, fitted, closed by a cross, Escape or a click beside the picture. A picture that cannot be drawn says so in a sentence of `src/messages.ts`.
4. **The walk:** previous and next buttons, the left and right arrows, "2 of 5"; no button when there is one picture.
5. **The tests**, in new files, with the fake document of the existing webview tests; then the panel walked by the agent before the owner (lesson 66).
6. **The human test** (`docs/human-tests/P4i-image-viewer.md`, about 15 minutes, against the stub: no model is needed).
7. **The handoff:** the decision (next free number), lessons, README, `docs/ARCHITECTURE.md`, the identifier tables, `docs/SESSION/PLAN-EXTENSION.md`, `docs/SESSION/SESSION-P4b-release.md` aligned (baseline, version, feature list), and **the prompt of the licence lot** (`docs/SESSION/SESSION-P4l-licence.md`), written from the server's `docs/handoffs/CODER-PROMPT-licence.md` (read only; it was written on 12 December 2026 at 21:25 and was not yet in the server's `develop`: read it there with `git -C /Users/ydekpo/Documents/CURSOR/AssistantCabinetServer show develop:docs/handoffs/CODER-PROMPT-licence.md`, or from the server's folder if it is still not there, and say which). It is the contract as planned, not built.

## Open questions (ask at the start, recommended option first)

1. **Which pictures the next and previous walk through.** Recommended: those of the same message, or those waiting above the message box. Alternative: every picture of the conversation.
2. **After the last picture, next.** Recommended: it stops there (the button goes off). Alternative: it goes back to the first.
3. **A second click on the enlarged picture.** Recommended: it shows the picture at its real size, which can be moved with the scroll bars; another click fits it again (a side panel is narrow, and a screenshot's small text cannot be read once fitted). Alternative: fitted only.

## Existing tests this lot will meet (search again in the first hour, lessons 30, 33, 65 and 72)

- `test/webview-images.test.ts`: the strip's children, `attachment-remove`, `thumb` (an `aria-label`, 96 px by 192 px for a picture twice as wide as high), `user-images` the first child of a message, `image-chip` with its titles, one decoding and one drawing for each state.
- `test/panel-guards.test.ts`: no sentence in the page, the policy, elements made with `createElement`.
- `test/webview-composer.test.ts`: the composer with a picture alone.
- The names pinned for `IMAGE_ICONS`, and the version in `test/manifest.test.ts`.

An existing test is never edited without the owner's named exception.

## Files this lot may change or create

`media/panel.js`, `media/panel.css`, `src/messages.ts`, `src/page.ts` (icons and labels), new tests, `package.json` and `package-lock.json` (the version), `test/manifest.test.ts` (the version), `README.md`, `AGENTS.md` and `docs/SESSION/COMMON-RULES.md` (their identifier tables only), `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/LESSONS.md`, `docs/SESSION/PLAN-EXTENSION.md`, `docs/SESSION/SESSION-P4b-release.md`, `docs/SESSION/SESSION-P4l-licence.md` (new), `docs/human-tests/P4i-image-viewer.md` (new).

**Untouchable:** every other file of `src/` (a need found there is put to the owner first), `docs/IDE-CONTRACT.md`, `docs/VIBE-CODING-PRACTICES.md`, `docs/SPIKE-FINDINGS.md`, the earlier run records, `test/guards.test.ts`, `test/support/pki.ts`, and everything in `../AssistantCabinetServer` and `../AssistantCabinetDesktop`.

## Read first

`docs/VIBE-CODING-PRACTICES.md`, `docs/PRODUCT-VISION.md`, `docs/SESSION/COMMON-RULES.md`, `AGENTS.md`, `docs/DECISIONS.md` (D-037, D-048, D-055, D-068, D-069, D-071 at least), `docs/LESSONS.md` (all), `docs/HUMAN-TESTS-PROTOCOL.md`, `docs/human-tests/P2a-images.md`, `test/webview-images.test.ts`. For the reference: its page `vs-code` (under `https://code.claude.com/docs/en/`) and its changelog, read and dated. No search names this project, its owner or its code.

## Human test (about 15 minutes, against the stub)

Walk every step against the built panel first (lesson 66). One part per message; every text to paste given in full; no step needs an action faster than about 20 seconds; the pictures are made by the agent and put in the clipboard or in a folder the owner opens in the Finder.

1. **Six pictures above the message box:** one line, the scroll bar, one enlarged, the walk to the last, one removed.
2. **Sent:** the same in the message, the small text of a screenshot read at its real size.
3. **While a slow answer runs:** a picture enlarged, then Escape: the picture closes and the answer goes on (the agent checks it in the log).

## Done means

Every task built and tested; the existing tests unchanged but the version; the full suite, `npm run lint` and `npm run format` clean once at the end; the untouchable paths unchanged (`git diff --stat develop -- <them>` empty, pasted); the human test played and its run record written; the handoff of task 7 done; the git commands given in full in the last message (never run, no attribution), with the file to launch next in a new tab.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
