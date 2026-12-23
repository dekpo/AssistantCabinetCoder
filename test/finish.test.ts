/**
 * Lot P8e (D-099), the small faults of the page: the heading of a repository's card, the toolbar of
 * a narrow panel, the tables that scroll inside themselves, and the description of the selected row
 * of the `/` and `@` menus. The colours were measured in VS Code in four themes; what is checked here
 * is the rule that gives them, so that a later change of the style sheet cannot drop it unseen.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { describe, it } from "node:test";
import { COMMAND_PANEL, MENTION_PANEL, PANEL } from "../src/messages";
import {
  MAX_MESSAGE_CHARS,
  type ViewCommand,
  type ViewState,
  type ViewTurn,
} from "../src/protocol";
import { labels } from "../src/session";
import { fakeWindow, type FakeWindow } from "./support/fake-dom";
import { readText } from "./support/repo";

const SCRIPT = readText("media/panel.js");
const STYLE = readText("media/panel.css");

function start(): FakeWindow {
  const page = fakeWindow();
  vm.runInNewContext(SCRIPT, page.sandbox);
  page.receive({
    type: "labels",
    labels: labels(),
    maxChars: MAX_MESSAGE_CHARS,
    tooLong: PANEL.tooLong(MAX_MESSAGE_CHARS),
    maxImageBytes: 1000,
  });
  return page;
}

function show(page: FakeWindow, command: ViewCommand): void {
  const turn = {
    role: "assistant",
    model: "cabinet-code",
    blocks: [],
    pending: true,
    note: undefined,
    failure: undefined,
    steps: [
      {
        blocks: [],
        calls: [
          {
            icon: "tool",
            label: "Command",
            target: "git clone",
            status: "awaiting",
            note: undefined,
            group: "groupCommand",
            command,
          },
        ],
      },
    ],
  } as unknown as ViewTurn;
  const state: ViewState = {
    conversationId: "c1",
    turns: [{ role: "user", text: "go" }, turn],
    phase: "approval",
    since: undefined,
    models: ["cabinet-code"],
    model: "cabinet-code",
    history: [],
    notice: undefined,
    draft: undefined,
  };
  page.receive({ type: "state", state });
}

const headings = (page: FakeWindow): string[] =>
  page.app.byClass("command-name").map((each) => each.textContent);

/** The declarations of every rule whose selector list ends with `selector`, joined. */
function rule(selector: string, within = STYLE): string {
  const blocks: string[] = [];
  let at = within.indexOf(`${selector} {`);
  while (at >= 0) {
    blocks.push(within.slice(at, within.indexOf("}", at)));
    at = within.indexOf(`${selector} {`, at + 1);
  }
  assert.ok(blocks.length > 0, selector);
  return blocks.join("\n");
}

describe("the heading of a card's sentences", () => {
  const card: ViewCommand = {
    text: "git clone https://example.org/a/b.git",
    state: "asking",
    ask: 3,
    folder: "/storage/repos",
    reasons: ["Git copies the repository into the extension's storage."],
  };

  it("says what the copy does, not why it asks, when the sentences describe it", () => {
    const page = start();
    show(page, { ...card, about: true });
    assert.ok(headings(page).includes(COMMAND_PANEL.commandAbout));
    assert.equal(headings(page).includes(COMMAND_PANEL.commandWhy), false);
  });

  it("keeps Why it asks for a command's reasons", () => {
    const page = start();
    show(page, card);
    assert.ok(headings(page).includes(COMMAND_PANEL.commandWhy));
    assert.equal(headings(page).includes(COMMAND_PANEL.commandAbout), false);
  });
});

describe("the mark of a document named with @", () => {
  it("says the agent reads it with its tools, not that it was not read", () => {
    const page = start();
    page.receive({
      type: "state",
      state: {
        conversationId: undefined,
        turns: [],
        phase: "idle",
        since: undefined,
        models: ["cabinet-code"],
        model: "cabinet-code",
        history: [],
        notice: undefined,
        draft: undefined,
        mentions: [
          { label: "data/accounts.ods", kind: "document", state: "pointer" },
          { label: "big.txt", kind: "file", state: "pointer" },
        ],
      },
    });
    const marks = page.app.byClass("mention-mark").map((mark) => mark.textContent);
    assert.deepEqual(marks, [
      `data/accounts.ods${MENTION_PANEL.stateDocument}`,
      `big.txt${MENTION_PANEL.statePointer}`,
    ]);
  });
});

describe("the style sheet's rules of the lot", () => {
  it("writes the selected row's description in the row's own colour", () => {
    const selected = STYLE.indexOf(".mention-item.selected .mention-item-about");
    assert.ok(selected >= 0);
    const block = STYLE.slice(STYLE.lastIndexOf("}", selected) + 1, STYLE.indexOf("}", selected));
    for (const selector of [
      ".mention-item:hover .mention-item-dir",
      ".mention-item:hover .mention-item-about",
      ".mention-item.selected .mention-item-dir",
      ".mention-item.selected .mention-item-about",
    ]) {
      assert.ok(block.includes(selector), selector);
    }
    assert.match(block, /color:\s*inherit/);
  });

  it("puts the model on its own line in a narrow panel", () => {
    assert.match(rule(".composer"), /container-type:\s*inline-size/);
    const query = STYLE.indexOf("@container (max-width: 360px)");
    assert.ok(query >= 0);
    const inside = STYLE.slice(query);
    assert.match(rule(".toolbar", inside), /flex-wrap:\s*wrap/);
    assert.match(rule(".toolbar .model", inside), /flex:\s*1 1 100%/);
    // Seen in the human test at 159 points: the chips wrap rather than lose their names.
    assert.match(rule(".toolbar .spacer", inside), /flex-wrap:\s*wrap/);
    // And the `/` and `@` menus put a row's description under its name below 220 points.
    const narrowest = STYLE.slice(STYLE.indexOf("@container (max-width: 220px)"));
    assert.ok(narrowest.length > 0 && STYLE.includes("@container (max-width: 220px)"));
    assert.match(rule(".mention-menu .mention-item", narrowest), /flex-wrap:\s*wrap/);
    assert.match(narrowest, /\.mention-menu \.mention-item-dir \{\s*flex-basis:\s*100%/);
  });

  it("shrinks the tabs before the strip scrolls, and shows no bar under them", () => {
    assert.match(rule(".tabs"), /scrollbar-width:\s*none/);
    assert.match(rule(".tabs"), /overflow-x:\s*auto/);
    const tab = rule("\n.tab");
    assert.match(tab, /flex:\s*0 1 auto/);
    assert.match(tab, /min-width:\s*48px/);
    assert.match(SCRIPT, /shown\.scrollIntoView\(\{ block: "nearest", inline: "nearest" \}\)/);
  });

  it("lets a table scroll inside itself with its first column in sight", () => {
    assert.match(rule(".table-wrap table"), /width:\s*max-content/);
    const cells = rule(".table-wrap th,\n.table-wrap td");
    assert.match(cells, /word-break:\s*normal/);
    assert.match(cells, /max-width:\s*22em/);
    const first = rule(".table-wrap th:first-child,\n.table-wrap td:first-child");
    assert.match(first, /position:\s*sticky/);
    assert.match(first, /left:\s*0/);
  });
});
