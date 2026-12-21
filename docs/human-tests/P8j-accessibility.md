# Human test P8j: the panel with the keyboard and the Narrator (about 10 minutes)

Lot P8j (decision D-105, the night of 20 to 21 December 2026) gave each message a heading a screen reader jumps to, says once how an answer ended, keeps the keyboard's place while an answer is drawn again, shows the focus on every control, stops every motion when the system asks for less, and added **Go to the Last Answer**. This test proves in the real VS Code for Windows what the owner can hear and see of it:

- (a) with the keyboard alone, the panel can be used from the message box to a card's buttons and back, the focus always shown;
- (b) the Narrator reads the headings **You** and **Answer from coder-medium**, and says **Answer finished.** once at the end;
- (c) **Go to the Last Answer** puts the keyboard on the last answer.

The agent walked first what it can without the owner's screen: the build, the package, the new test file `test/accessibility.test.ts` (2 197 tests, 0 fail), and the real page in headless Edge (`test/bench/panel-walk.ts`: 16 controls reached, all named, all showing their focus, the place kept through a redraw, the composer never left, nothing past 200 pixels wide but code and tables). What only a person can judge is here: what the Narrator says, and how it feels. Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action needs to be faster than about 20 seconds, the owner is never asked what they heard during a few seconds (the Narrator's words are checked by the agent in the log of the steps and the screenshots), and no screenshot file needs renaming. **The owner gets one step at a time in the thread**, with every text to paste written in full there.

## How this test is built (the agent prepares it)

- **The same separate VS Code profile** as the night's other tests, `C:\Users\elise\p8-night-test`, with the night's last package, the server `http://192.168.75.1:1975`, theme Dark Modern; the project `C:\Users\elise\p8-night-test\project` with `src/shop.js` open.
- **The model:** `coder-medium`. Never a `cabinet-*` model (D-035).
- **The Narrator** is Windows' own screen reader. **Ctrl+Windows+Enter** turns it on, and the same keys turn it off; nothing is installed and no setting of the computer stays changed. The message that asks to turn it on says how to turn it off, in the same message.

## The steps

| Step | The owner does                                                                                                                                                                                                                                                                                   | What must be seen                                                                                                                    |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| 1    | **New** tab, mode **Manual**; pastes text 1, Enter; once it answered, **Ctrl+Shift+P**, types `Go to the Last Answer`, Enter; then presses **Tab** a few times, slowly, and takes a screenshot when the focus is on a code block's **Copy** (Shift+Tab in the message box changes the mode, P2t) | A visible frame around the button the keyboard is on, at every press                                                                 |
| 2    | Turns the Narrator on (**Ctrl+Windows+Enter**); clicks in the message box; pastes text 2, Enter; waits until the answer ended; then turns the Narrator off (**Ctrl+Windows+Enter** again) and takes a screenshot                                                                                 | The Narrator says **Answer finished.** once at the end (the agent checks the end in the screenshot and the log, not the owner's ear) |
| 3    | Narrator on again; in the panel, presses **H** a few times (the Narrator's key for the next heading); then Narrator off                                                                                                                                                                          | The Narrator says **You**, then **Answer from coder-medium**, at each message                                                        |
| 4    | **Ctrl+Shift+P**, types `Go to the Last Answer`, Enter; a screenshot                                                                                                                                                                                                                             | The last answer framed in the focus colour, the panel shown                                                                          |

## The texts to paste

Text 1:

```text
Keyboard check: show me a short JavaScript function that adds two numbers, in one code block.
```

Text 2:

```text
Narrator check: answer in one short sentence: what does a function return when it has no return statement in JavaScript?
```

The agent checks by itself, after each step: the log (one chat line per answer, no text), the screenshots, and that the Narrator is off at the end (its window closed in the last screenshot). If the Narrator was not turned off, the last message says again: **Ctrl+Windows+Enter**.

## Run record

- **Date and VS Code version:** 21 December 2026, 00:42 to 00:55 (Paris), VS Code 1.151.1 for Windows, the profile `C:\Users\elise\p8-night-test`, package 0.42.0, `coder-medium` on the Mac's server. **Played by the agent through the window's DevTools port** (lesson 147), without the Narrator: what a screen reader is given was read in the accessibility tree that Chromium hands to Windows (`Accessibility.getFullAXTree`), and the announcements in the page's live region.
- **Matched:** step 1 as rewritten (after **Go to the Last Answer**, Tab went from the answer's **Thought** to **Insert**, **New File**, **Copy**, **Copy the answer**, each with the focus frame, solid, in the focus colour); step 2 (the live region, `status`, polite, atomic, said "Answering" then "Answer finished." once, and nothing more for 16 s); step 3 (the tree has two headings of level 2, **You** and **Answer from coder-medium**, and no text of their own on the page); step 4 after the corrections below (the keyboard on the last answer's heading, the answer framed, the panel's top bar in place).
- **Deviated:** (1) step 1 as written: Shift+Tab in the message box changes the mode (P2t, by design): eight presses went Accept edits, Plan, Auto, Manual twice round, the focus never left the box. The step was rewritten (Go to the Last Answer, then Tab). (2) Step 4: **Go to the Last Answer** left the keyboard on the page's body, since VS Code gives the page the focus back after the command, and its scroll into view moved the whole page up, cutting the tab bar. **Corrected** in `media/panel.js`: the heading is given the focus again when the page gets it back (as the composer was since P6a), and only the list of messages scrolls; two new tests in `test/accessibility.test.ts`. (3) With a long file name, the pill of the open file was 12 pixels wider than the panel and the page scrolled both ways (a fault of P2g's style, seen here). **Corrected** in `media/panel.css` (`box-sizing`); new test; page and panel of the same width after.
- **Not shown:** what the Narrator says aloud and how it feels to the ear: the agent cannot hear. The names and the announcement it would read are the ones above; the owner's five minutes with the Narrator (steps 2 and 3, Ctrl+Windows+Enter on and off) stay open for her.
