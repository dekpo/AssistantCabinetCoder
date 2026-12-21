# Human test P7k: searching known sites (about 10 minutes)

Lot P7k (decision D-117) lets the agent search one site of a fixed list (package registries, language documentation, Stack Overflow, GitHub issues) through the desktop application's `web.read`. This test proves in the real VS Code for Windows:

- (a) every search waits on a card, **Auto** included, that shows the words in full and names the site and its address;
- (b) **Search** reads the site's results and the answer uses them;
- (c) when the agent chose the words itself, the card says so;
- (d) **Refuse** sends nothing, and the model is told;
- (e) the log holds codes and durations only: no word, site, address or result.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action faster than about 20 seconds, no screenshot to rename.

## How this test is built (the agent prepares it)

- **A separate VS Code profile** (`--user-data-dir`, `--extensions-dir`) with the package 0.47.0, the server `http://192.168.75.1:1975`, theme Dark Modern, a project folder holding one `package.json`; VS Code started with its DevTools port.
- **The desktop application of this computer**, its channel and "Pages web lues pour VS Code" on (D-116).
- **The model:** `coder-medium`. Never a `cabinet-*` model (D-035).

## The steps

| Step | The owner does                                                                                    | What must be seen                                                                                                                                                                         |
| ---- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Mode **Auto**, model `coder-medium`; pastes text 1, Enter; once the card shows, a screenshot      | A card **Web search** with `vite` in full, "These words are sent to npm (registry.npmjs.org), through the desktop application...", **Search** and **Refuse**; no "You did not write" line |
| 2    | **Search**                                                                                        | The note "10 results on npm"; the answer gives the version the registry gives that day                                                                                                    |
| 3    | **New** tab, mode **Manual**; pastes text 2, Enter; once the card shows, a screenshot; **Refuse** | The card holds the words the agent chose and the line "You did not write these words: the agent chose them..."; after Refuse the note "search refused" and nothing read                   |

## The texts to paste

Text 1:

```text
Search npm for the package vite and tell me its latest version.
```

Text 2:

```text
What is the newest version of the most popular Go library for building command-line tools? Use the web search.
```

The agent checks by itself: the page, the screenshots and the extension's log (`tool=search_web`, `outcome=`, no word).

## Run record

- **Date and versions:** 21 December 2026, 17:22 to 17:26 (Paris), VS Code 1.151.1 for Windows, a profile in the agent's temporary folder (removed after), package 0.47.0, `coder-medium` on the Mac's server 0.1.20, the desktop application of this computer on `feat/connected` (D-116), its settings in French (so the answers came in French). **Played by the agent through the window's DevTools port** (lesson 147): the texts typed with real key events in the panel, **Search** and **Refuse** given as real mouse clicks at their places; the mode and the model chosen from the page's script.
- **Matched:** step 1 (in Auto, the card **Web search** with `vite`, the sentence naming npm and `registry.npmjs.org`, the sentence on the ten results and the site's own consent, no "You did not write" line since the user wrote the word); step 2 (the note "10 results on npm"; the answer "8.4.5 (published 21 December 2026)", the registry's own figure that day); step 3 (Manual: the agent chose `cobra latest version` on Go packages, `pkg.go.dev`; the card held the line "You did not write these words: the agent chose them. Check that they hold nothing of your project that should stay private."; after **Refuse**, the note "search refused" in red, and the answer said it could not search, then gave v1.7.1 from its own memory, saying a newer one may exist). Log: `call=tool ms=29176 tool=search_web outcome=done mode=auto`, `call=tool ms=28034 tool=search_web outcome=rejected`; none of `vite`, `cobra`, `npm`, `pkg.go`, `registry` anywhere in it.
- **Deviated:** none of the lot's. Two things to note: the model again put "latest version" in its words (D-117 point 6), and after a refusal it answered from memory with an old version, with a warning; the extension gives no line of its own under that answer.
- **Not shown:** words longer than 200 characters or a site off the list (refused without a card; tested without the editor, `test/search.test.ts`), the switch "Web pages read for VS Code" off (`web_read_disabled`, tested without the editor), PyPI in the panel (measured by the bench, D-117 point 6), a role with the word `websearch`, the light theme.

## Run record by the owner

- **Date and versions:** 21 December 2026, 17:42 to 17:57 (Paris), the owner's own VS Code for Windows, package 0.47.0 installed from the VSIX, `coder-medium`, the desktop application of this computer (D-116), its reading aloud on. Five screenshots sent as they were: the panel ready (Auto, `coder-medium`, "Cabinet: connected"), the card of step 1, the answer of step 2, the card of step 3, the answer after **Refuse**.
- **Matched:** step 1 (in Auto, the card with `vite`, npm and `registry.npmjs.org` named, **Search** and **Refuse**, no "You did not write" line); step 2 ("10 results on npm"; the answer 8.4.5, published 21 December 2026); step 3 (the card held the words the agent chose, `most popular Go library for building command-line tools latest version`, Go packages `pkg.go.dev`, and the line "You did not write these words: the agent chose them..."; after **Refuse**, "search refused" in red and an answer saying it could not search, with no version invented). The agent read the log itself: three `tool=search_web` calls, `outcome=done` twice and `outcome=rejected` once; none of the words, sites or results anywhere in it.
- **Deviated:** none of the lot's. Step 1 was played twice (the first time without its screenshot); each search asked again. Step 3 stayed in **Auto** instead of **Manual**: the card asked all the same, which is the rule (D-117 point 3). The agent again put "latest version" in its words (D-117 point 6).
