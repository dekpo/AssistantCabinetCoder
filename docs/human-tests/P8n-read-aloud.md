# Human test P8n: the panel reads aloud with the desktop application's voices (about 10 minutes)

Lot P8n (decision D-113, the day of 21 December 2026) adds a speaker to the message box: when it is on, the desktop application reads aloud the finished answer of the tab shown, and says when an edit, a command or a question waits, when a long work ended or failed, or when the connection was lost. This test proves in the real VS Code for Windows:

- (a) no speaker while no desktop application of the window reads aloud; the speaker off once one does;
- (b) once on, the finished answer is sent as Markdown, the speaker shows that it speaks, and **Escape** stops it;
- (c) an edit that waits is said as the code `edit_waiting`, and a click on the speaker stops it, which stays on;
- (d) off, nothing is sent;
- (e) the application closed: the speaker greyed, its title says why and what to do;
- (f) the speaker fits a panel 159 points wide;
- (g) the log holds the reading's end, its length and its duration only.

**No build of the desktop application reads aloud for VS Code yet** (its run 09, the desktop 0.3.0): this test is played with a scripted application (`test/support/fake-desktop.ts`, started by a small script of the agent's) that answers `speech.read` by writing what it got in a file of the test and "speaks" until it is stopped or replaced. **The voice itself is the owner's part**, with a desktop build whose `hello` names `read_aloud`: whether the answer and the alert are understood, the names of functions well said, and the voice not too talkative. Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action faster than about 20 seconds, no screenshot to rename.

## How this test is built (the agent prepares it)

- **A separate VS Code profile** (`--user-data-dir`, `--extensions-dir`) with the package 0.45.0, the server `http://192.168.75.1:1975`, theme Dark Modern, a project with `src/config.js`; VS Code started with its DevTools port and with `LOCALAPPDATA` pointing to a folder of the test, where the scripted application wrote its two channel files.
- **The scripted application** names `dictation`, `table_compute` and `read_aloud` in its `hello`.
- **The model:** `coder-medium`. Never a `cabinet-*` model (D-035).

## The steps

| Step | The owner does                                                                       | What must be seen                                                                                                                                                 |
| ---- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Opens the panel; a screenshot of the message box                                     | A crossed speaker after **No role**, titled "Read aloud: off. ..."                                                                                                |
| 2    | Clicks the speaker; **New** tab, mode **Manual**; pastes text 1, Enter               | The speaker on; once the answer ended, the speaker filled (it speaks), the voice reads the answer; **Escape** in the message box stops it, the speaker stays on   |
| 3    | Pastes text 2, Enter; waits for the diff; clicks the speaker; **Reject** on the edit | When the diff opens, the voice says that an edit waits; the click stops it; after Reject the voice reads the short final answer                                   |
| 4    | Clicks the speaker twice (stop, then off); pastes text 3, Enter                      | The speaker crossed; nothing is read                                                                                                                              |
| 5    | Closes the desktop application; clicks the speaker                                   | The speaker greyed; its title says the application does not answer, names the switch "Extension channel (LibreOffice and VS Code)", and that a click turns it off |

## The texts to paste

Text 1:

```text
In one short paragraph, what does the function load in src/config.js return? Do not change any file.
```

Text 2:

```text
In src/config.js change the default of cache from true to false.
```

Text 3:

```text
Answer with the single word: ready
```

The agent checks by itself: the scripted application's own record of what it was asked, the speaker's state in the page, and the extension's log (`call=read_aloud`, no word of an answer).

## Run record

- **Date and VS Code version:** 21 December 2026, 10:38 to 10:43 (Paris), VS Code 1.151.1 for Windows, a profile in the agent's temporary folder (removed after), package 0.45.0, `coder-medium` on the Mac's server 0.1.19, the scripted application. **Played by the agent through the window's DevTools port** (lesson 147): the clicks on the speaker, **New**, **Send** and **Reject**, and the Escape key, were given from the page's script (the elements' own click, a real `keydown` event on the message box); the texts were set in the message box from the page's script.
- **Matched:** step 1 (a crossed speaker after **No role**, title "Read aloud: off. ..."); step 2 (the speaker pressed, title "Read aloud: on. ..."; the answer in French, since the desktop's settings say French, sent once as `{"text": ..., "markdown": true}` with its code marks; the speaker filled, title "Reading aloud. Click or press Escape to stop"; Escape sent `cancel` with the reading's request, the speaker back to on); step 3 (when the diff opened, `{"alert": "edit_waiting"}`; the click sent `cancel`, the speaker on; after **Reject**, the final answer sent as Markdown); step 4 (off; the answer "ready" came and nothing was sent); step 5 (the speaker greyed at half opacity, with the title of the closed application and its switch); the width (the page narrowed to 159 points: the speaker, the context's share and the microphone go to a line of their own under the chips, nothing cut). Log: `call=read_aloud ms=28474 chars=244 end=stopped`, `call=read_aloud ms=39625 end=stopped` (the alert), `call=read_aloud ms=30776 chars=86 end=stopped`; no word of an answer.
- **Deviated:** none.
- **Not shown then:** the real voice (no desktop build reads aloud for VS Code yet), the light theme (the speaker takes the theme's own colours), a reading replaced by a newer one, a refusal for want of a voice or of a licence, the voice settings opened by `app.show`, an alert from a tab not shown, a work longer than 30 seconds ended in another tab (all tested without the editor).

## Run record with the real desktop application (D-116)

- **Date and versions:** 21 December 2026, 16:20 to 16:37 (Paris), VS Code 1.151.1 for Windows, package 0.46.0, `coder-medium`, the desktop application of this computer on `feat/connected` (tag `connected-after-coder-doors`, development mode), interface in French. Played by the agent through the window's DevTools port; **the owner heard the voice** from the next room ("j'entends l'agent").
- **The channel alone:** a French text with code marks (`getUserName`, `src/user.ts`, `package.json`, a version) `end` `finished`, one sentence, 6.2 s of voice, the first sentence after 3.4 s (the voice's start); an English text with `!==` `finished`, 4.5 s; the alert `edit_waiting` `finished`, 1.8 s; a text of three sentences stopped by `cancel` (`request_id`) after 2.5 s: `end` `stopped`, nothing spoken past the first sentence.
- **Matched in the panel:** the speaker shown crossed (the application names `read_aloud`); on, the site's card was said as an alert (`call=read_aloud ms=3288 end=finished`), then the answer read (`chars=144 end=finished`); a longer answer, speaking after 4 s, stopped by **Escape** in the message box (`chars=1106 end=stopped`), the speaker back to on; off, nothing was read during the ten questions of P7d's measure. No word of an answer in the log.
- **Still the owner's, by ear:** whether the names of code are well said, and whether the voice is too talkative. Not shown: `speech_unavailable`, `speech_busy`, the voice settings opened by `app.show`.
