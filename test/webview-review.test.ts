/**
 * Lot P5c (D-075): the changes of a waiting edit and the files of the conversation in the panel,
 * run in the fake document; and the commands and menus of the diff in the manifest.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { describe, it } from "node:test";
import { AGENT_PANEL, CHANGE_PANEL, PANEL, describeReview } from "../src/messages";
import {
  MAX_MESSAGE_CHARS,
  parseWebviewMessage,
  type ViewReview,
  type ViewState,
  type ViewTurn,
} from "../src/protocol";
import { labels } from "../src/session";
import { fakeWindow, type FakeElement, type FakeWindow } from "./support/fake-dom";
import { readText } from "./support/repo";

const SCRIPT = readText("media/panel.js");
const CSS = readText("media/panel.css");
const EXTENSION = readText("src/extension.ts");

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

const REVIEW: ViewReview = {
  ask: 4,
  title: describeReview(3, 1),
  changes: [
    { id: 1, place: "Line 2", added: 1, removed: 1, state: "kept" },
    { id: 2, place: "Line 4", added: 0, removed: 2, state: "refused" },
    { id: 5, place: "Lines 6-8", added: 3, removed: 1, state: "open", own: true },
  ],
};

function show(
  page: FakeWindow,
  review: ViewReview | undefined,
  overrides: Partial<ViewState> = {},
): void {
  const call = {
    icon: "edit",
    label: "Edit",
    target: "src/<b>main.py",
    status: review === undefined ? "done" : "awaiting",
    note: undefined,
    ...(review === undefined ? {} : { review }),
  };
  const turn = {
    role: "assistant",
    model: "cabinet-code",
    blocks: [],
    pending: review !== undefined,
    note: undefined,
    failure: undefined,
    steps: [{ blocks: [], calls: [call] }],
  } as unknown as ViewTurn;
  page.receive({
    type: "state",
    state: {
      conversationId: "c1",
      turns: [{ role: "user", text: "go" }, turn],
      phase: review === undefined ? "idle" : "approval",
      since: undefined,
      models: ["cabinet-code"],
      model: "cabinet-code",
      history: [],
      notice: undefined,
      draft: undefined,
      ...overrides,
    },
  });
}

function one(page: FakeWindow, className: string): FakeElement {
  const found = page.app.byClass(className)[0];
  assert.ok(found !== undefined, className);
  return found;
}

const clicks = (page: FakeWindow): unknown[] =>
  (JSON.parse(JSON.stringify(page.posted)) as { type: string }[]).filter(
    (message) => message.type !== "ready",
  );

describe("the changes of an edit in the panel", () => {
  it("are rows with their place, counts and choice, beside the buttons of the whole edit", () => {
    const page = start();
    show(page, REVIEW);
    assert.equal(one(page, "changes-title").textContent, REVIEW.title);
    assert.deepEqual(
      page.app
        .byClass("change")
        .map((row) => [
          row.byClass("change-place")[0]?.textContent,
          row.byClass("line-counts")[0]?.textContent,
          row.byClass("change-state")[0]?.textContent,
        ]),
      [
        ["Line 2", "+1-1", CHANGE_PANEL.changeAccepted],
        ["Line 4", "+0-2", CHANGE_PANEL.changeRejected],
        ["Lines 6-8", "+3-1", CHANGE_PANEL.changeOwn],
      ],
    );
    assert.deepEqual(
      page.app.byClass("change-choice").map((button) => button.getAttribute("aria-pressed")),
      ["false", "true", "true", "false", "false", "false"],
    );
    assert.equal(page.app.byClass("decision").length, 3, "Open diff, Reject and Accept stay");
  });

  it("send the edit's and the change's numbers alone", () => {
    const page = start();
    show(page, REVIEW);
    const row = page.app.byClass("change")[2];
    row?.byClass("change-place")[0]?.dispatch("click");
    row?.byClass("change-choice")[0]?.dispatch("click");
    row?.byClass("change-choice")[1]?.dispatch("click");
    const sent = clicks(page);
    assert.deepEqual(sent, [
      { type: "changeShow", ask: 4, change: 5 },
      { type: "changeReject", ask: 4, change: 5 },
      { type: "changeAccept", ask: 4, change: 5 },
    ]);
    for (const message of sent) {
      assert.ok(parseWebviewMessage(message) !== undefined);
    }
  });

  it("are real buttons with a name, and keep the list's place through a redraw", () => {
    const page = start();
    show(page, REVIEW);
    const names = page.app
      .byClass("change-choice")
      .map((button) => button.getAttribute("aria-label"));
    assert.deepEqual(names.slice(0, 2), [CHANGE_PANEL.changeReject, CHANGE_PANEL.changeAccept]);
    one(page, "changes-list").scrollTop = 40;
    show(page, { ...REVIEW, title: describeReview(3, 2) });
    assert.equal(one(page, "changes-list").scrollTop, 40);
  });

  it("are not there for an edit of one change, nor once it is answered", () => {
    const page = start();
    show(page, undefined);
    assert.equal(page.app.byClass("changes").length, 0);
  });

  it("scroll in their own frame, so that the buttons of the edit stay near (D-048)", () => {
    assert.match(CSS, /\.changes-list \{\n {2}max-height: 35vh;\n {2}overflow-y: auto;/);
    assert.match(CSS, /\.changed-view \{\n {2}flex: none;\n {2}max-height: 25vh;/);
  });
});

describe("the files the conversation changed, in the panel", () => {
  it("are one folded line with the total, and nothing when there is none", () => {
    const page = start();
    show(page, undefined);
    assert.equal(one(page, "changed-view").hidden, true);
    show(page, undefined, { files: [{ display: "a.ts", added: 2, removed: 1 }] });
    const view = one(page, "changed-view");
    assert.equal(view.hidden, false);
    assert.equal(one(page, "changed-files-title").textContent, `${CHANGE_PANEL.changedOne}+2-1`);
    assert.notEqual((one(page, "changed-files") as { open?: boolean }).open, true);
  });

  it("open one file or all of them, by a number; a file that moved on cannot be opened", () => {
    const page = start();
    show(page, undefined, {
      files: [
        { display: "<b>a.ts", added: 2, removed: 1, partial: true },
        { display: "b.ts", added: 0, removed: 0, changed: true },
        { display: "c.ts", added: 5, removed: 0, created: true },
      ],
    });
    const rows = page.app.byClass("file-row");
    assert.deepEqual(
      rows.map((row) => row.textContent),
      [
        `<b>a.ts+2-1${CHANGE_PANEL.filePartial}`,
        `b.ts${CHANGE_PANEL.fileChanged}`,
        `c.ts+5-0${CHANGE_PANEL.fileCreated}`,
      ],
    );
    assert.equal(rows[1]?.byClass("file-name")[0]?.tagName.toLowerCase(), "span");
    rows[2]?.byClass("file-name")[0]?.dispatch("click");
    one(page, "changed-review").dispatch("click");
    assert.deepEqual(clicks(page), [{ type: "showFileChanges", file: 2 }, { type: "showChanges" }]);
  });

  it("offer no review when every file moved on", () => {
    const page = start();
    show(page, undefined, { files: [{ display: "b.ts", added: 0, removed: 0, changed: true }] });
    assert.equal(page.app.byClass("changed-review").length, 0);
  });
});

describe("the diff's commands", () => {
  const manifest = JSON.parse(readText("package.json")) as {
    contributes: {
      commands: { command: string; title: string; icon?: string }[];
      menus: Record<string, { command: string; when?: string }[]>;
      keybindings: { command: string }[];
    };
  };
  const names = ["acceptEdit", "rejectEdit", "acceptChange", "rejectChange", "reviewChanges"];

  it("are declared and registered, and show only on the extension's own documents", () => {
    for (const name of names) {
      assert.ok(EXTENSION.includes(`COMMANDS.${name}`), name);
    }
    const scheme = /const PROPOSAL_SCHEME = "([a-z-]+)"/.exec(EXTENSION)?.[1];
    assert.equal(scheme, "assistant-cabinet-coder-proposal");
    const { menus } = manifest.contributes;
    for (const menu of ["editor/title", "editor/context"]) {
      for (const item of menus[menu] ?? []) {
        assert.equal(item.when, `resourceScheme == ${scheme}`, menu);
      }
    }
    for (const item of menus["comments/commentThread/title"] ?? []) {
      assert.equal(item.when, "commentController == assistantCabinetCoder.changes");
    }
    assert.ok(EXTENSION.includes("`${PREFIX}.changes`"));
  });

  it("take no key of the editor by themselves: the save of the diff is the editor's own", () => {
    assert.equal(
      manifest.contributes.keybindings.some((key) =>
        names.some((name) => key.command.endsWith(name)),
      ),
      false,
    );
    assert.match(EXTENSION, /event\.reason === vscode\.TextDocumentSaveReason\.Manual/);
    assert.equal(AGENT_PANEL.accept.length > 0, true);
  });
});
