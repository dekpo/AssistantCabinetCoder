# Human test P9a: after the release (about 10 minutes)

Lot P9a (decision D-128, 23 December 2026) brings version 1.1.0. This test proves in the real VS Code for Windows:

- (a) the panel's model follows a change of server when the user never chose one, and keeps the user's own choice when the new server offers it;
- (b) a window of several folders: the notice, a short path found in the second folder, the same name in both folders refused and then read with the folder's name;
- (c) the view of a proposed change says **UTF-8**, not **UTF-8 with BOM**;
- (d) the extension's page shows the README's Install section with the Open VSX search sentence.

Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action faster than about 20 seconds, no screenshot to rename. No server is restarted or changed: both servers also serve the desktop application.

## The package (built once, lesson 167)

- **File:** `assistant-cabinet-coder-1.1.0.vsix`, at the repository's root (ignored by git).
- **Files inside:** 69 (`extension.vsixmanifest`, `[Content_Types].xml`, `extension/LICENSE.txt`, `extension/package.json`, `extension/readme.md`, `extension/images/icon.png` and `panel.svg`, `extension/media/panel.css` and `panel.js`, and the compiled modules `extension/out/src/*.js`).
- **Size:** 594 360 bytes.
- **SHA-256:** `eca2efb3e861eaf26c32a93cc4ebebc5ae35c127f89a3dc26a328623bd4fc3e6`.

## How this test is built (the agent prepares it)

- **A separate copy of VS Code** (portable 1.151.1 in the agent's temporary folder, removed after), started with its DevTools port, with the package 1.1.0 installed, the desktop's AI features off, trust and updates off.
- **Two small projects:** `shop` (`README.md` whose first line is `# shop`, `src/cart.js` with a function `total`) and `billing` (`README.md`, `src/invoice.js` with a tax rate of 20 %), both in one window: **Untitled (Workspace)**.
- **The servers:** the PC's `http://127.0.0.1:1975` (0.1.49 at the agent's walk, its list naming `coder-complete` and `coder-mini`, so the panel started on `coder-mini`; 0.1.50 at the owner's test, its list naming `coder-compact` and `coder-mini`, both of profile 8 GB on a server of 24 GB, so the panel starts on `coder-compact`, rank 1, D-119) and the Mac's `http://192.168.75.1:1975` (0.1.21, `default_model` `coder-medium`). Never a `cabinet-*` model (D-035).

## The steps

| Step | The owner does                                                                                                                                             | What must be seen                                                                                                                                                                |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | In the test window, a new tab (**+**), pastes text 1, Enter; a screenshot once the answer ended                                                            | The step "Read `README.md`" marked "the path exists in two folders", then a read of `shop/README.md` or `billing/README.md`; the answer names the first line of the file it read |
| 2    | **File > Preferences > Settings**, searches `assistantCabinetCoder.serverUrl`, pastes text 2 in its box, clicks outside; a screenshot of the panel's model | The PC's start model (`coder-compact` at the owner's test), since nobody chose a model in this window                                                                            |
| 3    | The same box, pastes text 3, clicks outside; a screenshot of the panel's model                                                                             | The model `coder-medium` again (the Mac's default model)                                                                                                                         |
| 4    | Pastes text 4 in the message box, Enter; when the diff opens, clicks in it; a screenshot of the whole window; then **Reject** in the panel                 | The status bar says **UTF-8**, not **UTF-8 with BOM**; after Reject the step says "rejected"                                                                                     |
| 5    | The Extensions view (Ctrl+Shift+X), **Assistant Cabinet Coder** under Installed, scrolls its page to **Install**; a screenshot                             | The sentence that tells to search Open VSX for `assistantcabinet` or `assistantcabinet.assistant-cabinet-coder`, and the file name `assistant-cabinet-coder-1.1.0.vsix`          |

## The texts to paste

Text 1:

```text
Read README.md and give me its first line.
```

Text 2:

```text
http://127.0.0.1:1975
```

Text 3:

```text
http://192.168.75.1:1975
```

Text 4:

```text
In src/cart.js, add a one-line comment above the function total that says what it returns.
```

The agent checks by itself: the window's captures, the page's state through the DevTools port, and the extension's log (`reason=ambiguous_path`, no file name).

## Run record of the agent's walk (lesson 147)

- **Date and versions:** 23 December 2026, 18:56 to 19:03 (Paris), VS Code 1.151.1 for Windows (portable, in the agent's temporary folder), package 1.1.0 (the file above), the PC's server 0.1.49 and the Mac's 0.1.21. Played by the agent through the window's DevTools port: the messages typed in the message box, the clicks given from the page's script (the screen is at 125 %, so a click at a screenshot's pixel misses).
- **Matched:** opened on `shop` alone, the panel on `coder-mini`, "Cabinet: connected"; the setting moved to the Mac: `coder-medium` (the fix of point 1); `coder-mini` chosen by hand, then the PC, then the Mac: `coder-mini` kept on both (the user's choice, offered by both); `billing` added to the window (**Untitled (Workspace)**): the notice of several folders shown, the model `coder-medium` (VS Code keeps another storage for this set of folders); "Read src/invoice.js and tell me the tax rate": read in `billing`, the answer 20 % (in French, the desktop's locale, D-061); text 1: two reads marked "the path exists in two folders" (log `call=tool tool=read_file outcome=failed reason=ambiguous_path`, twice), a listing of `shop`, then a read of `shop/README.md`, the answer `# shop`; text 4: the diff `src/cart.js (proposed change)` with the comment, the status bar **UTF-8** (not "with BOM"); **Reject**: the step "rejected", "1 edit rejected".
- **Deviated:** the model asked twice for `README.md` before naming the folder; the refusal's text tells it what to do, and it did on its third step.
- **Not shown then:** a reload after a change of server made while the window was closed, and a tab opened after the change (both tested without the editor, `test/server-change.test.ts`).

## Run record of the owner's test

- **Date and versions:** 26 December 2026 (Paris), the same test copy of VS Code 1.151.1 for Windows and the same package 1.1.0 (SHA-256 above), the PC's server now 0.1.50 and the Mac's 0.1.21. Played by the owner, one step per message, with her screenshots.
- **Matched:** step 1 (in a new tab, the read of `README.md` marked "the path exists in two folders", then a listing of `shop`, a search, a read of `shop/README.md`, the answer `# shop`); step 2 (the setting moved to the PC: the model `coder-compact`, the PC's start model, in a menu "Tested for coding" of `coder-compact` and `coder-mini`; the panel connected); step 3 (back to the Mac: `coder-medium`, said by the owner); step 4 (the diff `src/cart.js (proposed change)`, the status bar **UTF-8**; the listing of `src` refused as in two folders, then `shop/src`; after **Reject** the step "rejected", "1 edit rejected"); step 5 (the extension's page, version 1.1.0: the Install section with the Open VSX sentence naming `assistantcabinet` and `assistantcabinet.assistant-cabinet-coder`, and the file `assistant-cabinet-coder-1.1.0.vsix`).
- **Deviated:** the expectation of step 2. The PC's server had moved from 0.1.49 to 0.1.50 since the agent's walk and its list named `coder-compact` instead of `coder-complete` (a completion model, left out of the panel's menu). Both `coder-compact` (rank 1) and `coder-mini` (rank 2) have a profile of 8 GB, within the server's 24 GB, so D-119 starts on `coder-compact`: the extension was right, the step's expectation was written from the older list. Corrected above.
- **Not shown then:** as in the agent's walk.

## Published

Session R1, 26 December 2026 (D-135), branch `feat/r1-publish-1.1.0`. The package was not built again: the file in the PC's working folder had the SHA-256 the owner said yes to (`eca2efb3e861eaf26c32a93cc4ebebc5ae35c127f89a3dc26a328623bd4fc3e6`, 594 360 bytes), checked by the agent and again by the owner before her tag.

1. **Open VSX's trusted publisher, by her clicks:** **Settings > Trusted Publishers** (`/user-settings/trusted-publishers`, the page read from her screenshot first: "No trusted publishers registered yet."), **Add a trusted publisher**, the dialog **Register trusted publisher** with **Namespace** `assistantcabinet`, **Publisher** `GitHub`, **Extension** `assistant-cabinet-coder` (each the only choice), **Organization or User name** `dekpo`, **Repository name** `AssistantCabinetCoder`, **Workflow filename** `publish.yml`, **Environment name (optional)** `publish`, then **Register**. The saved entry: "GitHub · assistantcabinet/assistant-cabinet-coder", "dekpo/AssistantCabinetCoder · workflow: publish.yml · environment: publish". The dialog says "Publishing is allowed from any branch or tag": the environment `publish`, whose rule allows tags `v*` only, is what ties it to her tags. No registration code (a public repository).
2. **`publish.yml`:** `VSIX_SHA256` set to the 1.1.0 package's (the editing tool, one line), the file shown to her whole, her yes; her commit `0a352a5` "ci: expect the SHA-256 of the 1.1.0 package", pushed.
3. **Her tag and her release:** the annotated tag `v1.1.0` on `0a352a5`, the release "Assistant Cabinet Coder 1.1.0" with `assistant-cabinet-coder-1.1.0.vsix` attached (594 360 bytes).
4. **The run** 51949128007, green in about a minute: the package downloaded from the release, `published/assistant-cabinet-coder-1.1.0.vsix: OK` (its SHA-256), "Published assistantcabinet.assistant-cabinet-coder v1.1.0." on the Marketplace at 12:41:38 UTC, and Open VSX **by Trusted Publishing** (no token anywhere) at 12:41:42 UTC.
5. **Checks:** Open VSX's API answered `404` for 1.1.0 for about ninety seconds after the run said "Published", then `200`, `latest` 1.1.0, `verified` true. The file downloaded back from Open VSX and the one from the Marketplace's package address both have the SHA-256 `eca2efb3…c3e6`. Both public pages answer. The Marketplace's query gave 1.0.0 as its latest version until 12:47 UTC, then 1.1.0 from 12:48 UTC (about seven minutes after the run; about an hour for 1.0.0, D-127), and its page says version 1.1.0.
6. **No address or identifier changed:** `docs/handoffs/DESKTOP.md` section 22 stays right as it is.
