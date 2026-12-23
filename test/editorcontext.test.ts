/**
 * The editor's context in the composer (Lot P2g), the pure parts: what goes with a message for the
 * open file and the selection (every case), the selection's lines and its bound, the editor's
 * exclude settings, the debounce of the editor's events, the paths of dropped addresses, the
 * references Alt+K, Add to Chat and a drop write, the block the model reads, the saved records, the
 * protocol's new messages, the log's new fields and the manifest's new entries.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, it } from "node:test";
import {
  MENTION_LEAD,
  beginTurn,
  finishAnswer,
  mentionBlock,
  newConversation,
  type MentionRecord,
} from "../src/conversation";
import {
  CONTEXT_TEXTS,
  DEFAULT_CONTEXT_SETTINGS,
  MAX_SELECTION_LINES,
  MIN_SELECTION_CHARS,
  baseName,
  contextFor,
  contextRecord,
  cutSelection,
  debounce,
  excludePatterns,
  isEditorContext,
  isExcludedPath,
  readEnd,
  sameFile,
  selectionLimitChars,
  selectionLines,
  type EditorFacts,
  type Timers,
} from "../src/editorcontext";
import { isGitIgnored } from "../src/fileindex";
import { parseConversation, serializeConversation } from "../src/history";
import { CALL_NAMES, formatCallLine } from "../src/log";
import {
  appendToDraft,
  contextCounts,
  gaveContent,
  holdsReference,
  insideAny,
  mentionCounts,
  parseMentions,
  pathFromUri,
  referenceText,
  referencesFor,
  viewMentions,
  workingPath,
} from "../src/mentions";
import { EDITOR_PANEL } from "../src/messages";
import { MAX_DROPPED, MAX_DROPPED_URI_CHARS, parseWebviewMessage } from "../src/protocol";
import { labels } from "../src/session";
import { nodeWorkspaceFs } from "../src/workspace";
import { listFiles, readJson, readText } from "./support/repo";

const NOT_NEUTRAL =
  /cabinet|lawyer|attorney|avocat|legal|law firm|notary|doctor|medical|patient|client file|accountant|bank|company|firm|office|employee|assistant cabinet/i;

function facts(overrides: Partial<EditorFacts> = {}): EditorFacts {
  return {
    absolute: "/work/project/src/app.ts",
    name: "/work/project/src/app.ts",
    untitled: false,
    languageId: "typescript",
    lineCount: 40,
    cursorLine: 3,
    dirty: false,
    ...overrides,
  };
}

const SELECTED = { fromLine: 5, toLine: 10, text: "line five\nline six" };
const INSIDE = { display: "src/app.ts", inside: true, pathOnly: false };

describe("what goes with a message (contextFor)", () => {
  it("sends the open file when nothing is selected, and the selection when there is one", () => {
    assert.deepEqual(contextFor(facts(), DEFAULT_CONTEXT_SETTINGS, undefined), {
      kind: "file",
      key: "file:/work/project/src/app.ts",
      name: "app.ts",
    });
    assert.deepEqual(
      contextFor(facts({ selection: SELECTED }), DEFAULT_CONTEXT_SETTINGS, undefined),
      {
        kind: "selection",
        key: "selection:/work/project/src/app.ts:5-10",
        name: "app.ts",
        from: 5,
        to: 10,
      },
    );
  });

  it("sends nothing without an editor", () => {
    assert.equal(contextFor(undefined, DEFAULT_CONTEXT_SETTINGS, undefined), undefined);
  });

  it("follows the two settings: off, nothing of that kind goes", () => {
    const selected = facts({ selection: SELECTED });
    assert.equal(
      contextFor(selected, { attachOpenFile: true, attachSelection: false }, undefined)?.kind,
      "file",
      "with the selection off, the open file still goes",
    );
    assert.equal(
      contextFor(selected, { attachOpenFile: false, attachSelection: true }, undefined)?.kind,
      "selection",
      "with the open file off, the selection (which names its file) still goes",
    );
    assert.equal(
      contextFor(facts(), { attachOpenFile: false, attachSelection: true }, undefined),
      undefined,
    );
    assert.equal(
      contextFor(selected, { attachOpenFile: false, attachSelection: false }, undefined),
      undefined,
    );
  });

  it("leaves out what the X removed: a selection gives way to the open file, the file to nothing", () => {
    const selected = facts({ selection: SELECTED });
    const choice = contextFor(selected, DEFAULT_CONTEXT_SETTINGS, undefined);
    assert.equal(contextFor(selected, DEFAULT_CONTEXT_SETTINGS, choice?.key)?.kind, "file");
    const file = contextFor(facts(), DEFAULT_CONTEXT_SETTINGS, undefined);
    assert.equal(contextFor(facts(), DEFAULT_CONTEXT_SETTINGS, file?.key), undefined);
    assert.equal(contextFor(selected, DEFAULT_CONTEXT_SETTINGS, file?.key), undefined);
    // Other lines selected: the selection comes back.
    const other = facts({ selection: { fromLine: 1, toLine: 2 } });
    assert.equal(contextFor(other, DEFAULT_CONTEXT_SETTINGS, choice?.key)?.kind, "selection");
  });

  it("forgets the X once another file is shown", () => {
    const key = contextFor(facts(), DEFAULT_CONTEXT_SETTINGS, undefined)?.key ?? "";
    assert.equal(sameFile(key, facts()), true);
    assert.equal(sameFile(key, facts({ absolute: "/work/project/b.ts", name: "b.ts" })), false);
    assert.equal(sameFile(key, undefined), false);
    assert.equal(sameFile("selection:/work/project/src/app.ts:5-10", facts()), true);
  });

  it("gives a new document its selection only: it has no path to name", () => {
    const untitled: EditorFacts = {
      name: "Untitled-1",
      untitled: true,
      languageId: "plaintext",
      lineCount: 3,
      cursorLine: 1,
      dirty: true,
    };
    assert.equal(contextFor(untitled, DEFAULT_CONTEXT_SETTINGS, undefined), undefined);
    assert.equal(
      contextFor({ ...untitled, selection: SELECTED }, DEFAULT_CONTEXT_SETTINGS, undefined)?.name,
      "Untitled-1",
    );
    assert.equal(baseName(facts({ absolute: "C:\\dir\\a.ts" })), "a.ts");
  });
});

describe("the record the model reads (contextRecord)", () => {
  it("gives the open file as one sentence with its path, never its content", () => {
    const choice = contextFor(facts(), DEFAULT_CONTEXT_SETTINGS, undefined);
    assert.ok(choice !== undefined);
    const record = contextRecord(choice, facts(), INSIDE, 8000);
    assert.deepEqual(record, {
      label: "app.ts",
      kind: "open_file",
      state: "pointer",
      header: CONTEXT_TEXTS.openFile("src/app.ts"),
      path: "src/app.ts",
    });
    assert.ok(record?.header.includes("src/app.ts"));
  });

  it("gives the selection's text under a header that names the file and the lines", () => {
    const selected = facts({ selection: SELECTED });
    const choice = contextFor(selected, DEFAULT_CONTEXT_SETTINGS, undefined);
    assert.ok(choice !== undefined);
    const record = contextRecord(choice, selected, INSIDE, 8000);
    assert.deepEqual(record, {
      label: "app.ts#5-10",
      kind: "selection",
      state: "whole",
      line: 5,
      header: "The user selected lines 5 to 10 of src/app.ts in the editor:",
      body: "line five\nline six",
      path: "src/app.ts",
    });
    const one = facts({ selection: { fromLine: 7, toLine: 7, text: "x" } });
    const single = contextRecord(
      contextFor(one, DEFAULT_CONTEXT_SETTINGS, undefined) ?? choice,
      one,
      INSIDE,
      8000,
    );
    assert.equal(single?.label, "app.ts#7");
    assert.equal(single?.header, "The user selected line 7 of src/app.ts in the editor:");
  });

  it("cuts a selection larger than its share at a whole line, with a note", () => {
    const text = Array.from(
      { length: 400 },
      (_, index) => `line ${index + 1} ${"x".repeat(40)}`,
    ).join("\n");
    const selected = facts({ selection: { fromLine: 1, toLine: 400, text } });
    const choice = contextFor(selected, DEFAULT_CONTEXT_SETTINGS, undefined);
    assert.ok(choice !== undefined);
    const record = contextRecord(choice, selected, INSIDE, 2000);
    assert.equal(record?.state, "excerpt");
    assert.ok((record?.body?.length ?? 0) < 2300);
    assert.match(record?.body ?? "", /\[Only lines up to \d+ of the selection are included/);
    assert.match(record?.body ?? "", /Read the rest with read_file\.\]$/);
    const lastKept = (record?.body ?? "").split("\n").slice(-2)[0] ?? "";
    assert.match(lastKept, /^line \d+ x+$/, "cut at a whole line");
    // Outside the project read_file cannot read the rest: the note does not say it can.
    const outside = contextRecord(
      choice,
      selected,
      { display: "/elsewhere/app.ts", inside: false, pathOnly: false },
      2000,
    );
    assert.equal(/read_file/.test(outside?.body ?? ""), false);
    assert.equal(outside?.path, undefined, "no path to open: it is outside the project");
  });

  it("gives a file the project's settings leave out its path only", () => {
    const selected = facts({ selection: { fromLine: 2, toLine: 3, text: "SECRET-TEXT" } });
    const choice = contextFor(selected, DEFAULT_CONTEXT_SETTINGS, undefined);
    assert.ok(choice !== undefined);
    const record = contextRecord(choice, selected, { ...INSIDE, pathOnly: true }, 8000);
    assert.equal(record?.state, "pointer");
    assert.equal(record?.body, undefined);
    assert.equal(JSON.stringify(record).includes("SECRET-TEXT"), false);
    assert.match(record?.header ?? "", /Its text is not included/);
  });

  it("says when the editor holds unsaved changes, and gives nothing when the text was not read", () => {
    const selected = facts({ dirty: true, selection: { fromLine: 1, toLine: 1, text: "a" } });
    const choice = contextFor(selected, DEFAULT_CONTEXT_SETTINGS, undefined);
    assert.ok(choice !== undefined);
    assert.equal(contextRecord(choice, selected, INSIDE, 8000)?.unsaved, true);
    const unread = facts({ selection: { fromLine: 1, toLine: 1 } });
    assert.equal(contextRecord(choice, unread, INSIDE, 8000), undefined);
  });

  it("keeps its sentences neutral about who the user is", () => {
    for (const text of [
      CONTEXT_TEXTS.openFile("a.ts"),
      CONTEXT_TEXTS.selection("a.ts", 1, 2),
      CONTEXT_TEXTS.pathOnly("a.ts", 1, 2),
      CONTEXT_TEXTS.cut(3, 9, true),
    ]) {
      assert.equal(NOT_NEUTRAL.test(text), false, text);
    }
  });
});

describe("the selection's lines and its bound", () => {
  it("ends a whole-line selection on the line before, as the reference does", () => {
    assert.deepEqual(selectionLines({ line: 4, character: 0 }, { line: 10, character: 0 }), {
      fromLine: 5,
      toLine: 10,
    });
    assert.deepEqual(selectionLines({ line: 4, character: 2 }, { line: 9, character: 3 }), {
      fromLine: 5,
      toLine: 10,
    });
    assert.deepEqual(selectionLines({ line: 4, character: 0 }, { line: 4, character: 0 }), {
      fromLine: 5,
      toLine: 5,
    });
  });

  it("reads at most a bounded number of lines from the editor", () => {
    const end = readEnd({ line: 0, character: 0 }, { line: 900_000, character: 4 });
    assert.deepEqual(end, { line: MAX_SELECTION_LINES, character: 0 });
    assert.deepEqual(readEnd({ line: 0, character: 0 }, { line: 9, character: 4 }), {
      line: 9,
      character: 4,
    });
  });

  it("gives a selection an eighth of the window, between a floor and the reference's ceiling", () => {
    assert.equal(selectionLimitChars(32768, 2), 8192);
    assert.equal(selectionLimitChars(1000, 2), MIN_SELECTION_CHARS);
    assert.equal(selectionLimitChars(10_000_000, 2), 256 * 1024);
  });

  it("cuts at a whole line, never in the middle when a line break is there", () => {
    assert.deepEqual(cutSelection("ab\ncd\nef", 3, 100), {
      text: "ab\ncd\nef",
      last: 5,
      cut: false,
    });
    assert.deepEqual(cutSelection("ab\ncd\nef", 3, 6), { text: "ab\ncd", last: 4, cut: true });
    assert.deepEqual(cutSelection("abcdef", 1, 3), { text: "abc", last: 1, cut: true });
  });
});

describe("the editor's exclude settings", () => {
  it("reads the patterns whose value is true, and leaves the rest", () => {
    const patterns = excludePatterns([
      { "**/.git": true, "**/node_modules": true, "**/*.js": { when: "$(basename).ts" } },
      { "secret/**": true, "off/**": false },
      "not an object",
      null,
    ]);
    assert.equal(patterns.length, 3);
    assert.equal(isExcludedPath(patterns, "node_modules/a/b.js"), true, "under an excluded folder");
    assert.equal(isExcludedPath(patterns, "src/node_modules/x.js"), true);
    assert.equal(isExcludedPath(patterns, "secret/key.txt"), true);
    assert.equal(isExcludedPath(patterns, "off/a.txt"), false);
    assert.equal(
      isExcludedPath(patterns, "src/app.js"),
      false,
      "a `when` condition is not followed",
    );
    assert.equal(isExcludedPath([], "anything"), false);
  });

  it("is read only: the adapter reads the editor's two sections and never changes them", () => {
    const adapter = readText("src/extension.ts");
    assert.equal([...adapter.matchAll(/getConfiguration\("(files|search)"\)/g)].length, 2);
    assert.equal(
      [...adapter.matchAll(/getConfiguration\("(files|search)"\)\s*\.get<unknown>\("exclude"\)/g)]
        .length,
      2,
    );
    for (const file of listFiles("src", [".ts"])) {
      assert.equal(
        /getConfiguration\("(files|search)"\)\s*\.update/.test(readText(file)),
        false,
        file,
      );
    }
  });

  it("finds a file the root's .gitignore leaves out, under an ignored folder too (lesson 60)", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "acc-context-ignore-"));
    try {
      await fs.writeFile(path.join(root, ".gitignore"), "ignored/\n*.secret\n");
      assert.equal(await isGitIgnored(nodeWorkspaceFs, root, "ignored/deep/a.ts"), true);
      assert.equal(await isGitIgnored(nodeWorkspaceFs, root, "src/key.secret"), true);
      assert.equal(await isGitIgnored(nodeWorkspaceFs, root, "src/app.ts"), false);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });
});

describe("the debounce of the editor's events", () => {
  function fakeTimers(): Timers & { run(): void; pending(): number } {
    let next = 0;
    const waiting = new Map<number, () => void>();
    return {
      set: (callback) => {
        next += 1;
        waiting.set(next, callback);
        return next;
      },
      clear: (handle) => {
        waiting.delete(handle as number);
      },
      run: () => {
        const callbacks = [...waiting.values()];
        waiting.clear();
        callbacks.forEach((callback) => callback());
      },
      pending: () => waiting.size,
    };
  }

  it("looks once after a burst of events, and not after a cancel", () => {
    const timers = fakeTimers();
    let looks = 0;
    const changed = debounce(() => (looks += 1), 150, timers);
    for (let index = 0; index < 20; index += 1) {
      changed();
    }
    assert.equal(timers.pending(), 1);
    timers.run();
    assert.equal(looks, 1);
    changed();
    changed.cancel();
    timers.run();
    assert.equal(looks, 1);
  });
});

describe("the path of a dropped address (pathFromUri)", () => {
  const ROOTS = ["/work/project", "/work/other"];

  it("keeps file addresses, relative to the first folder when inside it", () => {
    assert.equal(pathFromUri("file:///work/project/src/app.ts", ROOTS, "darwin"), "src/app.ts");
    assert.equal(
      pathFromUri("file:///work/other/lib/x.ts", ROOTS, "darwin"),
      "/work/other/lib/x.ts",
      "another folder: absolute, as P2f writes it",
    );
    assert.equal(pathFromUri("file:///tmp/a.txt", ROOTS, "darwin"), "/tmp/a.txt");
    assert.equal(pathFromUri("file:///work/project", ROOTS, "darwin"), "/work/project");
    assert.equal(
      pathFromUri("file:///work/projectile/a.ts", ROOTS, "darwin"),
      "/work/projectile/a.ts",
    );
  });

  it("decodes percent codes and cuts a query or a fragment", () => {
    assert.equal(
      pathFromUri("file:///work/project/my%20notes.md?x=1#frag", ROOTS, "darwin"),
      "my notes.md",
    );
    assert.equal(pathFromUri("file:///work/project/a%2", ROOTS, "darwin"), undefined);
  });

  it("writes a Windows drive in lower case and compares folders without case", () => {
    assert.equal(
      pathFromUri("file:///C:/Users/me/proj/src/a.ts", ["C:\\Users\\me\\proj"], "win32"),
      "src/a.ts",
    );
    assert.equal(
      pathFromUri("file:///c%3A/Users/me/proj/src/a.ts", ["C:\\Users\\Me\\Proj"], "win32"),
      "src/a.ts",
    );
    assert.equal(
      pathFromUri("file:///D:/elsewhere/a.ts", ["C:\\Users\\me\\proj"], "win32"),
      "d:/elsewhere/a.ts",
    );
  });

  it("keeps a remote address's path only, and drops every other scheme silently", () => {
    assert.equal(
      pathFromUri("vscode-remote://ssh-remote%2Bbox/home/me/proj/a.ts", ["/home/me/proj"], "linux"),
      "a.ts",
    );
    assert.equal(pathFromUri("vscode-remote://authority-only", ROOTS, "linux"), undefined);
    assert.equal(pathFromUri("untitled:Untitled-1", ROOTS, "darwin"), undefined);
    assert.equal(pathFromUri("git:/work/project/a.ts", ROOTS, "darwin"), undefined);
    assert.equal(pathFromUri("", ROOTS, "darwin"), undefined);
    assert.equal(pathFromUri("file://", ROOTS, "darwin"), undefined);
    assert.equal(pathFromUri("file:///a%00b", ROOTS, "darwin"), undefined);
  });

  it("reads a host before the path as a share of another machine", () => {
    assert.equal(pathFromUri("file://server/share/a.ts", [], "win32"), "//server/share/a.ts");
  });

  it("stays linear on a hostile address", () => {
    const started = Date.now();
    pathFromUri(`file:///${"%2F".repeat(200_000)}?${"#".repeat(200_000)}`, ROOTS, "darwin");
    pathFromUri(`file:///${"a/".repeat(200_000)}`, ROOTS, "darwin");
    assert.ok(Date.now() - started < 1000);
  });

  it("writes an absolute path relative to the first folder when inside it (Alt+K)", () => {
    assert.equal(workingPath("/work/project/src/a.ts", ROOTS, "darwin"), "src/a.ts");
    assert.equal(workingPath("/work/other/a.ts", ROOTS, "darwin"), "/work/other/a.ts");
    assert.equal(workingPath("/tmp/a.ts", [], "darwin"), "/tmp/a.ts");
    assert.equal(insideAny("src/a.ts", ROOTS, "darwin"), true);
    assert.equal(insideAny("/work/other/a.ts", ROOTS, "darwin"), true);
    assert.equal(insideAny("/tmp/a.ts", ROOTS, "darwin"), false);
  });
});

describe("the reference a path gives (Alt+K, Add to Chat, a drop)", () => {
  it("writes @path, its lines, and quotes a name the typed rules would not take", () => {
    assert.equal(referenceText("src/app.ts"), "@src/app.ts");
    assert.equal(referenceText("src/app.ts", { from: 5, to: 10 }), "@src/app.ts#5-10");
    assert.equal(referenceText("src/app.ts", { from: 7, to: 7 }), "@src/app.ts#7");
    assert.equal(referenceText("my notes.md"), '@"my notes.md"');
    assert.equal(referenceText("Makefile"), '@"Makefile"');
    assert.equal(referenceText("src", { from: 1, to: 2 }), '@"src"#1-2');
  });

  it("refuses a path that would read as another reference", () => {
    for (const bad of ["a#b.ts", " lead.ts", "trail.ts ", "~", "~/notes.md", 'q"uote.ts', ""]) {
      assert.equal(referenceText(bad), undefined, bad);
    }
  });

  it("is read back by the typed rules as the same path and lines", () => {
    for (const [pathText, range] of [
      ["src/app.ts", { from: 5, to: 10 }],
      ["my notes.md", undefined],
      ["Makefile", { from: 3, to: 3 }],
      ["src", undefined],
    ] as const) {
      const text = referenceText(pathText, range);
      const [token] = parseMentions(`see ${text ?? ""} please`);
      assert.equal(token?.path, pathText);
      assert.deepEqual(token?.range, range);
    }
  });

  it("gives each reference once and counts the refused", () => {
    assert.deepEqual(referencesFor(["a.ts", "a.ts", undefined, "b#c.ts", "dir"]), {
      texts: ["@a.ts", '@"dir"'],
      refused: 2,
    });
  });

  it("adds to a hidden composer's draft at its end, each followed by a space, never twice", () => {
    assert.equal(appendToDraft("", ["@a.ts"]), "@a.ts ");
    assert.equal(appendToDraft("look at", ["@a.ts", "@b.ts"]), "look at @a.ts @b.ts ");
    assert.equal(appendToDraft("@a.ts done", ["@a.ts"]), "@a.ts done");
    assert.equal(appendToDraft("@a.tsx ", ["@a.ts"]), "@a.tsx @a.ts ");
    assert.equal(holdsReference("(@a.ts)", "@a.ts"), true);
    assert.equal(holdsReference("x@a.ts", "@a.ts"), false);
  });
});

describe("the block the model reads with the editor's context", () => {
  const openFile: MentionRecord = {
    label: "app.ts",
    kind: "open_file",
    state: "pointer",
    header: CONTEXT_TEXTS.openFile("src/app.ts"),
    path: "src/app.ts",
  };
  const selection: MentionRecord = {
    label: "app.ts#5-6",
    kind: "selection",
    state: "whole",
    path: "src/app.ts",
    line: 5,
    header: CONTEXT_TEXTS.selection("src/app.ts", 5, 6),
    body: "five\nsix",
  };
  const file: MentionRecord = {
    label: "b.ts",
    kind: "file",
    state: "whole",
    path: "b.ts",
    header: "b.ts (lines 1-1 of 1)",
    body: "1\tb",
  };

  it("puts the context first, without the lead about @ when nothing was referred to", () => {
    assert.equal(mentionBlock([openFile]), openFile.header);
    assert.equal(mentionBlock([selection]), `${selection.header}\nfive\nsix`);
    assert.equal(
      mentionBlock([selection, file]),
      `${selection.header}\nfive\nsix\n\n${MENTION_LEAD}\n\n${file.header}\n${file.body ?? ""}`,
    );
  });

  it("is byte for byte P2f's block without the context", () => {
    assert.equal(mentionBlock([file]), `${MENTION_LEAD}\n\n${file.header}\n${file.body ?? ""}`);
    assert.equal(mentionBlock(undefined), "");
  });

  it("leaves an old selection's body out like an old reference's, keeping its header", () => {
    assert.ok(
      mentionBlock([selection], { leftOut: true }).startsWith(`${selection.header}\n[Left out`),
    );
  });

  it("marks the context under the sent message, and counts it apart from the references", () => {
    assert.deepEqual(viewMentions([openFile, selection, file]), [
      { label: "app.ts", kind: "open_file", state: "pointer" },
      { label: "app.ts#5-6", kind: "selection", state: "whole" },
      { label: "b.ts", kind: "file", state: "whole" },
    ]);
    assert.deepEqual(contextCounts([openFile, file]), {
      selection: 0,
      openFile: 1,
      chars: openFile.header.length,
    });
    assert.deepEqual(contextCounts([selection]), {
      selection: 1,
      openFile: 0,
      chars: selection.header.length + 8,
    });
    assert.equal(contextCounts([file]), undefined);
    assert.equal(mentionCounts([openFile]), undefined, "no reference: no mention counts");
    assert.equal(mentionCounts([openFile, file])?.mentions, 1);
    assert.equal(isEditorContext(selection), true);
    assert.equal(isEditorContext(file), false);
  });

  it("counts a selection inside the project as read, never the open file's sentence", () => {
    assert.equal(gaveContent(selection), true);
    assert.equal(gaveContent(openFile), false);
    assert.equal(gaveContent({ ...selection, state: "pointer" }), false);
  });

  it("saves and reads back the two new kinds strictly (format 2 unchanged)", () => {
    const conversation = newConversation("mi9xk2ab-0123abcd", 1_700_000_000_000, "cabinet-chat");
    beginTurn(conversation, "hi", "cabinet-chat", 1_700_000_000_001, [], "manual", [
      openFile,
      selection,
    ]);
    finishAnswer(conversation, { outcome: "complete", phase: "answering" }, 1_700_000_000_002);
    const text = serializeConversation(conversation);
    assert.match(text, /"format": ?2/);
    const read = parseConversation(text);
    assert.ok(read !== undefined);
    const user = read.turns[0];
    assert.ok(user?.role === "user");
    assert.deepEqual(user.mentions, [openFile, selection]);
  });
});

describe("the protocol's new messages", () => {
  it("accepts the X and Backspace's message, and nothing else of that type", () => {
    assert.deepEqual(parseWebviewMessage({ type: "detachContext", what: "file" }), {
      type: "detachContext",
      what: "file",
    });
    assert.deepEqual(parseWebviewMessage({ type: "detachContext", what: "selection" }), {
      type: "detachContext",
      what: "selection",
    });
    for (const bad of [
      { type: "detachContext" },
      { type: "detachContext", what: "all" },
      { type: "detachContext", what: "file", extra: 1 },
    ]) {
      assert.equal(parseWebviewMessage(bad), undefined);
    }
  });

  it("accepts a drop's addresses within their bounds", () => {
    assert.deepEqual(
      parseWebviewMessage({ type: "dropFiles", uris: ["file:///a.ts"], files: false }),
      {
        type: "dropFiles",
        uris: ["file:///a.ts"],
        files: false,
      },
    );
    const many = Array.from({ length: MAX_DROPPED + 1 }, (_, index) => `file:///${index}`);
    for (const bad of [
      { type: "dropFiles", uris: many, files: false },
      { type: "dropFiles", uris: ["x".repeat(MAX_DROPPED_URI_CHARS + 1)], files: false },
      { type: "dropFiles", uris: [""], files: false },
      { type: "dropFiles", uris: ["a\0b"], files: false },
      { type: "dropFiles", uris: [3], files: false },
      { type: "dropFiles", uris: [], files: "yes" },
      { type: "dropFiles", uris: "file:///a", files: false },
    ]) {
      assert.equal(parseWebviewMessage(bad), undefined, JSON.stringify(bad).slice(0, 60));
    }
    assert.deepEqual(parseWebviewMessage({ type: "dropHint" }), { type: "dropHint" });
    assert.equal(parseWebviewMessage({ type: "dropHint", now: 1 }), undefined);
  });

  it("gives the webview the labels of the pill, the marks and the drop", () => {
    const all = labels();
    for (const key of [
      "contextLabel",
      "contextRemove",
      "contextPathOnly",
      "stateSelection",
      "stateOpenFile",
      "dropOverlay",
    ]) {
      assert.equal(typeof all[key], "string", key);
    }
    assert.equal(EDITOR_PANEL.cannotRefer(1).includes("#"), true);
    assert.match(EDITOR_PANEL.cannotRefer(3), /^3 files/);
  });
});

describe("the log's new fields", () => {
  it("writes the context's counts and the three new calls, never a text", () => {
    const line = formatCallLine(
      {
        call: "chat",
        durationMs: 3,
        selection: 1,
        openFile: 1,
        contextChars: 120,
        drop: 4,
        insert: 2,
      },
      new Date("2026-12-06T10:00:00.000Z"),
    );
    assert.match(line, / selection=1 open_file=1 ctx_chars=120 drop=4 insert=2/);
    for (const call of ["insert_reference", "add_to_chat", "drop"] as const) {
      assert.ok((CALL_NAMES as readonly string[]).includes(call));
      assert.match(
        formatCallLine({ call, durationMs: 1 }, new Date(0)),
        new RegExp(`call=${call}`),
      );
    }
    assert.equal(
      formatCallLine(
        { call: "drop", durationMs: 1, drop: "src/a.ts" as never },
        new Date(0),
      ).includes("src/a.ts"),
      false,
    );
  });
});

describe("the manifest's commands, key and menus (Lot P2g)", () => {
  interface Manifest {
    contributes: {
      keybindings?: { command: string; key: string; mac?: string; win?: string; when?: string }[];
      menus?: Record<string, { command: string; when?: string; group?: string }[]>;
      commands: { command: string; title: string }[];
    };
  }
  const manifest = readJson<Manifest>("package.json");

  it("binds Alt+K (Option+K) to Insert @-Mention Reference while the editor has the focus", () => {
    assert.deepEqual(manifest.contributes.keybindings, [
      {
        command: "assistantCabinetCoder.insertReference",
        key: "alt+k",
        mac: "alt+k",
        when: "editorTextFocus",
      },
      // Lot P4d (the owner's go of 8 December 2026: the list lengthened, never weakened): the
      // reference's Focus Input, and its new conversation's key, only when its setting is on.
      {
        command: "assistantCabinetCoder.focusInput",
        key: "ctrl+escape",
        mac: "cmd+escape",
        win: "alt+y",
      },
      {
        command: "assistantCabinetCoder.newConversation",
        key: "ctrl+n",
        mac: "cmd+n",
        when: "config.assistantCabinetCoder.enableNewConversationShortcut && assistantCabinetCoder.panelFocused",
      },
      // Lot P6b (the owner's go of 16 December 2026: the list lengthened, never weakened): the
      // dictation's key, only while the panel has the focus.
      {
        command: "assistantCabinetCoder.dictate",
        key: "alt+d",
        mac: "alt+d",
        when: "assistantCabinetCoder.panelFocused",
      },
      // Lot P8h (D-101, the night's named inventories: the list lengthened, never weakened): Edit
      // Selection, and Escape while an edit in place is written.
      {
        command: "assistantCabinetCoder.editSelection",
        key: "ctrl+alt+k",
        mac: "cmd+alt+k",
        when: "editorTextFocus && !editorReadonly && !inSearchEditor && resourceScheme == file",
      },
      {
        command: "assistantCabinetCoder.stopEdit",
        key: "escape",
        mac: "escape",
        when: "assistantCabinetCoder.editingInPlace && editorTextFocus",
      },
    ]);
    const titles = Object.fromEntries(
      manifest.contributes.commands.map((command) => [command.command, command.title]),
    );
    assert.equal(titles["assistantCabinetCoder.insertReference"], "Insert @-Mention Reference");
    assert.equal(titles["assistantCabinetCoder.addToChat"], "Add to Chat");
  });

  it("offers Add to Chat in the Explorer and on Source Control's changed files, not in the palette", () => {
    const menus = manifest.contributes.menus ?? {};
    assert.deepEqual(Object.keys(menus).sort(), [
      "commandPalette",
      // Lot P8f (the owner's go of 20 December 2026: the list lengthened, never weakened).
      "comments/comment/title",
      "comments/commentThread/context",
      // Lot P5c (the owner's go of 14 December 2026: the list lengthened, never weakened).
      "comments/commentThread/title",
      "editor/context",
      "editor/title",
      "explorer/context",
      "scm/resourceState/context",
    ]);
    assert.equal(menus["explorer/context"]?.[0]?.command, "assistantCabinetCoder.addToChat");
    assert.match(menus["explorer/context"]?.[0]?.when ?? "", /!explorerResourceIsRoot/);
    assert.equal(
      menus["scm/resourceState/context"]?.[0]?.command,
      "assistantCabinetCoder.addToChat",
    );
    assert.deepEqual(menus["commandPalette"], [
      { command: "assistantCabinetCoder.addToChat", when: "false" },
      // Lot P4c (the owner's go of 8 December 2026: the list lengthened, never weakened).
      { command: "assistantCabinetCoder.fixWith", when: "false" },
      // Lot P5c (the owner's go of 14 December 2026: the list lengthened, never weakened).
      ...["acceptEdit", "rejectEdit", "acceptChange", "rejectChange"].map((name) => ({
        command: `assistantCabinetCoder.${name}`,
        when: "resourceScheme == assistant-cabinet-coder-proposal",
      })),
      // Lot P8f (the owner's go of 20 December 2026: the list lengthened, never weakened).
      { command: "assistantCabinetCoder.planComment", when: "false" },
      { command: "assistantCabinetCoder.planCommentDelete", when: "false" },
      // Lot P8h (D-101, the night's named inventories): Stop only while an edit is written.
      { command: "assistantCabinetCoder.stopEdit", when: "assistantCabinetCoder.editingInPlace" },
    ]);
  });

  it("names the key and the menus in the README", () => {
    const readme = readText("README.md");
    assert.match(readme, /Alt\+K/);
    assert.match(readme, /Option\+K/);
    assert.match(readme, /Add to Chat/);
    assert.match(readme, /Shift/);
  });
});
