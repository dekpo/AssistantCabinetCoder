# Lot P8j: the panel without a mouse and without eyes

> **Carried by `docs/SESSION/SESSION-P8-night.md` (D-101), on the branch `feat/p8-night`:** that file wins over this one for the launch, the branch and what was to be decided with the owner.
>
> **Ready to launch once P8i is merged into `develop`**: after the lots that draw new things. Written on 17 December 2026 (D-090).

Branch: `feat/p8j-accessibility`, from `develop`. Version: the next one. Estimate: 6 hours, and 15 minutes of test.

## Goal and why

Our skill `design-interface` tells others to care for everyone: our own panel must hold. Public buyers ask for it too. Line C6 of `docs/AUDIT-FEATURES.md` section 10.6 and N1 of section 2.N: "partial: no live announcements, no turn headings".

## Tasks

1. **The inventory first:** every control of the page, its name, its role, its state, its place in the order of Tab, in a table made by a script on the fake document, so that the next control without a name fails a test.
2. **Announced, once and briefly:** the answer is starting; a card waits for a decision (which one); the answer is finished; an error. Never the text as it is written, word by word.
3. **Headings** on the turns, "You" and the model's name for a reader; a command **Go to the last answer**.
4. **The keyboard alone:** each card (Accept, Reject, Run, the choices of P8f), the menus, the tabs, the picture viewer, the history. The focus never lost when the page is drawn again, never stolen while the user types.
5. `prefers-reduced-motion`: nothing moves. The editor's zoom at 200 %: nothing is cut at 400 points.
6. Contrasts in the light, dark and the two high contrast themes: 4.5 to 1 for text, 3 to 1 for the edges of controls; nothing said by the colour alone.
7. The README: one paragraph, only what was tried, with what.
8. Decision, lessons, human test.

## What the agent does and what the owner does

The agent plays the whole keyboard walk in a test window and reads the tree that the system gives to readers (through the window's debugging port, as in P7's walk). The owner does one thing: a request and its card with the Narrator of Windows or VoiceOver on, for five minutes, and says whether it could be followed. Say how to turn it on and off in the same message.

## Done means

The table without a hole, the tests that keep it so, the two themes of high contrast in pictures.

---

Binding rules, identifiers and VS Code facts: `docs/SESSION/COMMON-RULES.md`.
