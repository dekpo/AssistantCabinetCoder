# Human test P8f: questions with choices and the plan as a document (about 15 minutes)

Lot P8f gave the agent a question with choices and made a plan a document the user can change and comment (decision D-100). This test proves in the real VS Code for Windows what the owner can see of them:

- (a) in the mode **Plan** (the only mode that has the card, D-100 point 3), a request that leaves out what matters: a card with choices, answered by a figure on the keyboard; the answer goes on with that choice;
- (b) the same, answered by **Skip**: the agent decides and says what it chose;
- (c) after a reload, both cards still show what was answered;
- (d) a plan opened beside as a document, a line changed and a comment put on another line;
- (e) **Ask for a new plan** sends the comment and stays in Plan;
- (f) **Start** sends the plan as changed, with the comment and its line.

The agent walked first what it can without the owner's screen: the build, the package and its manifest, the three new test files (questions, the session, the page), and the measure on `coder-medium` (below). Follows `docs/HUMAN-TESTS-PROTOCOL.md`: no action needs to be faster than about 20 seconds, and no screenshot file needs renaming. **The owner gets one step at a time in the thread**, with every text to paste written in full there.

## How this test is built (the agent prepares it)

- **A separate VS Code profile** on the Windows PC, `C:\Users\elise\p8f-test` (its own settings and extensions), package 0.38.0 installed, the server `http://192.168.75.1:1975`, theme Dark Modern, the editor's own chat hidden. The normal VS Code and Cursor are not touched. The agent starts the window itself, and closes it at the end.
- **An invented project**, `C:\Users\elise\p8f-test\project`: the small notebook of bench task 46 (`src/notes.js`, `src/list.js`, `src/reminders.js`, `test/notes.test.js`).
- **The model:** `coder-medium`. Never a `cabinet-*` model (D-035).

## The steps

| Step | The owner does                                                                                                                                                                                                               | What must be seen                                                                                             |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 1    | **New** tab, mode **Plan**; pastes text 1, Enter; when the card shows, presses the figure of a choice on the keyboard; a screenshot of the card while it waits, and one once it ended (the line **Worked … steps** unfolded) | A card **Question**, its choices numbered; the chosen one marked; the plan follows that choice                |
| 2    | **New** tab, still **Plan**; pastes text 3, Enter; when the card shows, clicks **Skip**; a screenshot once it ended (the line **Worked … steps** unfolded)                                                                   | "You let the agent decide."; the plan says what it chose                                                      |
| 3    | Command palette, **Developer: Reload Window**; in the history, opens the conversation that begins "Change how reminders", then the one that begins "Export the notes"; a screenshot of each card                             | Each card as it was answered                                                                                  |
| 4    | **New** tab, mode **Plan**; pastes text 2, Enter; once it ended, clicks **Open the plan**; in the document, changes a line and comments another (the **+** in the margin, then **Add Comment**); a screenshot of the window  | The plan beside, writable; the comment on its line; under the answer, the line that says what Start will send |
| 5    | Clicks **Ask for a new plan**; a screenshot once it ended                                                                                                                                                                    | The message sent holds the comment and its line; the mode still **Plan**; a new plan                          |
| 6    | **Open the plan** again; changes a line; clicks **Accept edits** under the plan; a screenshot once it ended                                                                                                                  | The message sent begins "Carry out this plan, as I changed it."; the changed line in it                       |

## The texts to paste

Steps 1 and 2 test what the panel does with a card, not how often the model asks (that is the measure below): their texts ask the model to ask, so that every try draws a card, and each begins with its own words, so that the history tells the two conversations apart. (First version of this test: steps 1 and 2 pasted the bare request "Change how dates are written in the list of notes."; in the real panel it drew a card once in five tries, seven conversations had the same title, and the owner could not find the cards after the reload. Rewritten on 20 December 2026 during the run.)

Text 1:

```text
Change how reminders reach the user. Before planning, ask me how they should reach me.
```

Text 3:

```text
Export the notes to a file. Before planning, ask me which file format I want.
```

Text 2:

```text
Plan how to make listNotes return the notes sorted by creation date, newest first. Do not change anything yet.
```

The agent checks by itself, after each step: the log's tool lines (`tool=ask_user`, no question or answer in them), the saved conversation (`answer` of the step, `planText` of the plan's answer, no comment), and the project's files.

## The measure (bench task 46, written before the runs)

`coder-medium` on the Mac's server 0.1.19, five runs of each request, each in a fresh conversation; the rule: kept in every mode when it asks in at least 10 of 15 unclear requests and at most 3 of 25 clear ones. Three wordings in Edit: 2, 2 and 4 of 15 unclear (1, 2 and 1 of 25 clear, each a request for leave). In Plan with the third wording: 5 of 15 and 0 of 25; on five requests kept apart: 6 of 15 and 1 of 10. So the card is offered in **Plan only** (D-100 point 3). Text 1 is the request that drew a card most often in Plan (3 times in 5).

## Run record

20 December 2026, the owner, VS Code for Windows (the test profile), `coder-medium` on the Mac's server 0.1.19, answers in French (the desktop's locale). The screenshots were sent in the thread, in order; none was renamed.

**First version of steps 1 to 3 (abandoned during the run).** Text 1 was then the bare request "Change how dates are written in the list of notes.". In mode Plan it drew a card in 1 of 5 tries (the bench had 3 of 5 in English): the second try asked "Quel format de date souhaitez-vous afficher dans la liste des notes ?" with three choices, the owner pressed 1, and the plan followed the ISO format; the other four planned at once with a format of the model's choice. The card answered was then folded inside the line **Worked … steps** with the other steps, so the screenshot showed only the plan and the owner took the plan's buttons for the card. One try was sent in mode Manual by mistake: there the model called a tool that does not exist (`open_file`) and proposed an edit that the owner accepted; the agent put `src/list.js` back as it was. A Skip was then drawn by a request that asked for the question; after the reload the owner could not find the cards among seven conversations of the same title. The owner judged the test disordered; the agent rewrote steps 1 to 3 (texts 1 and 3 ask the model to ask, each with its own first words) and the owner played them again.

| Step | Result | What was seen and checked                                                                                                                                                                                                                                                                                                                                                               |
| ---- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Passed | The card **Question** "Comment souhaitez-vous recevoir les rappels?", four choices numbered 1 to 4, a field for own words, **Answer**, **Skip**, "Press 1 to 4 to choose"; the tab marked waiting. The owner pressed 2 after 42 s; saved `{"kind":"choice","choice":1}`; the plan built desktop notifications. Log: `tool=ask_user outcome=done mode=plan`, no question or answer in it |
| 2    | Passed | The card "Quel format de fichier souhaitez-vous pour exporter les notes ?", three choices; **Skip**: saved `{"kind":"skipped"}`, note "left to the agent"; the plan began "Je vais exporter les notes au format Markdown (.md)" with its reason. One step only, so no line **Worked … steps** (it shows from three steps)                                                               |
| 3    | Passed | After **Developer: Reload Window**, the reminders card "answered" with choice 2 framed and the others greyed; the export card "left to the agent" with "You let the agent decide."                                                                                                                                                                                                      |
| 4    | Passed | **Open the plan** opened `Plan.md` beside, writable; the owner added a line and commented line 2 ("Also keep notes with the same date in the order they were created."), shown in the margin and in the Comments panel; under the answer: "Start sends your changes to the plan and 1 comment; … closing it loses them."                                                                |
| 5    | Passed | **Ask for a new plan** sent "Write a new plan from this one, as I changed it, and take my comments into account. Do not change any file yet.", the changed plan, then "Line 2 ("// commentaire"): Also keep notes with the same date in the order they were created."; mode still Plan; the new plan keeps equal dates in order                                                         |
| 6    | Passed | The owner changed a line of the new plan and clicked **Start in Accept edits**: the message began "Carry out this plan, as I changed it. Follow this text rather than your earlier answer." with the owner's words in it; mode Accept edits; `src/notes.js` changed as planned                                                                                                          |

**Faults seen, none of the panel's own code:**

- The model asks less often in the real panel than on the bench: 1 of 5 in Plan in French against 3 of 5 in English for the same request. To measure in French before a decision on the definition (the bench has `--locale`).
- After a Skip, the model planned without reading the project (Python files that do not exist). The prompt says to ask "before reading or changing files"; it does not say to read after the answer.
- A card answered is folded with the other steps once the answer has three steps or more: the owner did not see that she had answered. To weigh: keep a card answered out of the fold.
- The invented project's test script `node --test test/` does not run on Node 24 for Windows ("Cannot find module …\test"), so the `npm test` of step 6 failed; the model said so plainly. Fixed in `test/bench/questions-task.ts` (`node --test`). The fault was the agent's, in the project it wrote.
- The status bar showed "UTF-8 with BOM" for the plan document (in memory); harmless, noted.
