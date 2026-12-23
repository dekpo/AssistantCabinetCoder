/**
 * The editor's context in the chat panel's script (Lot P2g) in the fake document: the pill and its
 * X, Backspace in an empty input, the references the extension puts in the composer (at the caret,
 * never twice), and a drop of files played with each format the editor and the system hand over.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { describe, it } from "node:test";
import { EDITOR_PANEL, PANEL } from "../src/messages";
import { MAX_MESSAGE_CHARS, type ViewState } from "../src/protocol";
import { labels } from "../src/session";
import { fakeWindow, type FakeElement, type FakeWindow } from "./support/fake-dom";
import { readText } from "./support/repo";

const SCRIPT = readText("media/panel.js");

function state(overrides: Partial<ViewState> = {}): ViewState {
  return {
    conversationId: undefined,
    turns: [],
    phase: "idle",
    since: undefined,
    models: ["cabinet-chat", "cabinet-code"],
    model: "cabinet-code",
    history: [],
    notice: undefined,
    draft: undefined,
    ...overrides,
  };
}

function start(overrides: Partial<ViewState> = {}): FakeWindow {
  const page = fakeWindow();
  page.sandbox["btoa"] = btoa;
  vm.runInNewContext(SCRIPT, page.sandbox);
  page.receive({
    type: "labels",
    labels: labels(),
    maxChars: MAX_MESSAGE_CHARS,
    tooLong: PANEL.tooLong(MAX_MESSAGE_CHARS),
    maxImageBytes: 1_000_000,
  });
  page.receive({ type: "state", state: state(overrides) });
  return page;
}

function one(page: FakeWindow, className: string): FakeElement {
  const found = page.app.byClass(className)[0];
  assert.ok(found !== undefined, className);
  return found;
}

function postedOf(page: FakeWindow, type: string): Record<string, unknown>[] {
  return page.posted.filter((message) => (message as { type?: string }).type === type) as Record<
    string,
    unknown
  >[];
}

/** A played `DataTransfer`: its types, its data by type and its files. */
function transfer(
  data: Record<string, string>,
  files: { type: string; size: number }[] = [],
): Record<string, unknown> {
  const played = files.map((file) => ({
    ...file,
    arrayBuffer: () => Promise.resolve(new Uint8Array([1, 2, 3]).buffer),
  }));
  return {
    types: [...Object.keys(data), ...(files.length > 0 ? ["Files"] : [])],
    getData: (type: string) => data[type] ?? "",
    files: played,
    dropEffect: "none",
  };
}

function drop(page: FakeWindow, dataTransfer: Record<string, unknown>): { prevented: boolean } {
  const seen = { prevented: false };
  page.app.dispatch("drop", {
    dataTransfer,
    preventDefault: () => {
      seen.prevented = true;
    },
    stopPropagation: () => undefined,
  });
  return seen;
}

const A = "file:///work/project/src/app.ts";
const B = "file:///work/project/README.md";

describe("the pill of the editor's context", () => {
  it("shows nothing without a context, the file's name, or the name and the lines", () => {
    const page = start();
    assert.equal(one(page, "context-line").hidden, true);
    page.receive({
      type: "state",
      state: state({ editorContext: { kind: "file", name: "app.ts" } }),
    });
    assert.equal(one(page, "context-line").hidden, false);
    assert.equal(one(page, "context-name").textContent, "app.ts");
    page.receive({
      type: "state",
      state: state({ editorContext: { kind: "selection", name: "app.ts", from: 5, to: 10 } }),
    });
    assert.equal(one(page, "context-name").textContent, "app.ts#5-10");
    page.receive({
      type: "state",
      state: state({ editorContext: { kind: "selection", name: "app.ts", from: 7, to: 7 } }),
    });
    assert.equal(one(page, "context-name").textContent, "app.ts#7");
  });

  it("says when only the path will go", () => {
    const page = start({ editorContext: { kind: "file", name: "key.ts", pathOnly: true } });
    assert.equal(one(page, "context-note").textContent, EDITOR_PANEL.contextPathOnly);
  });

  it("asks the extension to leave it out with the X, and with Backspace in an empty input", () => {
    const page = start({ editorContext: { kind: "selection", name: "app.ts", from: 1, to: 2 } });
    one(page, "context-remove").dispatch("click");
    const input = one(page, "input");
    input.value = "";
    let prevented = false;
    input.dispatch("keydown", {
      key: "Backspace",
      preventDefault: () => {
        prevented = true;
      },
    });
    assert.equal(prevented, true);
    assert.deepEqual(postedOf(page, "detachContext"), [
      { type: "detachContext", what: "selection" },
      { type: "detachContext", what: "selection" },
    ]);
  });

  it("lets Backspace erase a letter as usual when the input holds text", () => {
    const page = start({ editorContext: { kind: "file", name: "app.ts" } });
    const input = one(page, "input");
    input.value = "a";
    input.dispatch("keydown", { key: "Backspace" });
    assert.deepEqual(postedOf(page, "detachContext"), []);
  });
});

describe("references the extension puts in the composer", () => {
  it("inserts each at the caret with a space, a space before one touching a word, never twice", () => {
    const page = start();
    const input = one(page, "input");
    input.value = "look at and";
    input.setSelectionRange(7, 7);
    page.receive({ type: "insert", texts: ["@src/app.ts#5-10", "@src/app.ts#5-10", "@b.md"] });
    assert.equal(input.value, "look at @src/app.ts#5-10 @b.md  and");
    assert.equal(input.focused, true);
    // Sent again: the reference is already in the text.
    page.receive({ type: "insert", texts: ["@b.md"] });
    assert.equal(input.value, "look at @src/app.ts#5-10 @b.md  and");
    // The draft goes to the extension, which marks the references (lesson 61).
    const drafts = postedOf(page, "draft");
    assert.equal(drafts.at(-1)?.text, "look at @src/app.ts#5-10 @b.md  and");
  });

  it("inserts in an empty input without a leading space", () => {
    const page = start();
    page.receive({ type: "insert", texts: ["@src/app.ts"] });
    assert.equal(one(page, "input").value, "@src/app.ts ");
  });
});

describe("a drop of files on the panel", () => {
  it("reads the editor's own list first and passes the addresses on", () => {
    const page = start();
    const seen = drop(
      page,
      transfer({
        "application/vnd.code.uri-list": `${A}\r\n${B}\n${A}`,
        "text/uri-list": "file:///other",
      }),
    );
    assert.equal(seen.prevented, true);
    assert.deepEqual(postedOf(page, "dropFiles"), [
      { type: "dropFiles", uris: [A, B], files: false },
    ]);
  });

  it("reads the editor's JSON lists of resources and of editors", () => {
    const page = start();
    drop(page, transfer({ resourceurls: JSON.stringify([A]) }));
    drop(
      page,
      transfer({
        codeeditors: JSON.stringify([
          { resource: { external: B } },
          { resource: { scheme: "vscode-remote", authority: "ssh-remote+box", path: "/x/y.ts" } },
          { resource: 42 },
        ]),
      }),
    );
    drop(page, transfer({ resourceurls: "not json" }));
    assert.deepEqual(
      postedOf(page, "dropFiles").map((message) => message.uris),
      [[A], [B, "vscode-remote://ssh-remote+box/x/y.ts"]],
    );
  });

  it("falls back on the plain address list, without its comments", () => {
    const page = start();
    drop(page, transfer({ "text/uri-list": `# a comment\n${A}\n` }));
    assert.deepEqual(postedOf(page, "dropFiles")[0]?.uris, [A]);
  });

  it("bounds the addresses it passes on", () => {
    const page = start();
    const many = Array.from({ length: 150 }, (_, index) => `file:///p/f${index}.ts`);
    drop(page, transfer({ "text/uri-list": [...many, `file:///${"x".repeat(5000)}`].join("\n") }));
    const uris = postedOf(page, "dropFiles")[0]?.uris as string[];
    assert.equal(uris.length, 100);
    assert.ok(uris.every((uri) => uri.length <= 4096));
  });

  it("tells the extension the system's files came, and attaches them when it says so", async () => {
    const page = start({ vision: true });
    drop(
      page,
      transfer({ "text/uri-list": "file:///Users/me/photo.png" }, [{ type: "image/png", size: 3 }]),
    );
    assert.deepEqual(postedOf(page, "dropFiles")[0], {
      type: "dropFiles",
      uris: ["file:///Users/me/photo.png"],
      files: true,
    });
    assert.deepEqual(postedOf(page, "attachImage"), []);
    page.receive({ type: "insert", texts: [], attachFiles: true });
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(postedOf(page, "attachImage").length, 1);
  });

  it("attaches the system's files at once when no address came with them", async () => {
    const page = start({ vision: true });
    drop(page, transfer({}, [{ type: "image/png", size: 3 }]));
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.deepEqual(postedOf(page, "dropFiles"), []);
    assert.equal(postedOf(page, "attachImage").length, 1);
  });

  it("says how to add a file the system's file manager gave without an address, and attaches only pictures", async () => {
    // Found in the human test: a .js file dragged from the Finder was taken for a picture.
    const page = start();
    drop(page, transfer({}, [{ type: "text/javascript", size: 3 }]));
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.deepEqual(postedOf(page, "dropFiles"), []);
    assert.deepEqual(postedOf(page, "attachImage"), []);
    assert.equal(one(page, "local-error").textContent, EDITOR_PANEL.dropNotReference);
    assert.equal(one(page, "local-error").hidden, false);
    const seeing = start({ vision: true });
    drop(
      seeing,
      transfer({}, [
        { type: "text/javascript", size: 3 },
        { type: "image/png", size: 3 },
      ]),
    );
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(postedOf(seeing, "attachImage").length, 1);
    assert.equal(one(seeing, "local-error").textContent, EDITOR_PANEL.dropNotReference);
  });

  it("leaves a drag of something else alone", () => {
    const page = start();
    const seen = drop(page, { types: ["text/plain"], getData: () => "hello", files: [] });
    assert.equal(seen.prevented, false);
    assert.deepEqual(postedOf(page, "dropFiles"), []);
  });

  it("covers the view while files are over it, and asks for the hint after a quick pass without Shift", () => {
    const page = start();
    const overlay = one(page, "drop-overlay");
    const data = transfer({ "application/vnd.code.uri-list": A });
    page.app.dispatch("dragenter", { dataTransfer: data, shiftKey: false });
    assert.equal(overlay.hidden, false);
    assert.equal(overlay.textContent, EDITOR_PANEL.dropOverlay);
    // Moving over an element of the panel is not leaving it.
    page.app.dispatch("dragleave", { dataTransfer: data, relatedTarget: one(page, "input") });
    assert.equal(overlay.hidden, false);
    page.app.dispatch("dragleave", { dataTransfer: data, relatedTarget: null });
    assert.equal(overlay.hidden, true);
    assert.equal(postedOf(page, "dropHint").length, 1);
    // With Shift held, no hint.
    page.app.dispatch("dragenter", { dataTransfer: data, shiftKey: true });
    page.app.dispatch("dragleave", { dataTransfer: data, relatedTarget: null });
    assert.equal(postedOf(page, "dropHint").length, 1);
  });

  it("takes no room: the overlay is out of the flow and lets the pointer through", () => {
    const css = readText("media/panel.css");
    const rule = /\.drop-overlay\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    assert.match(rule, /position:\s*fixed/);
    assert.match(rule, /pointer-events:\s*none/);
  });
});
