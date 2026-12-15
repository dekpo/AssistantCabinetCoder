/**
 * The chat panel with the editor's context (Lot P2g) against a real temporary project and a played
 * editor: what the model receives for the open file and the selection (with every message, at the
 * moment of Send), the pill and its X, the two settings, a window with no folder or not trusted,
 * the project's ignore rules, Alt+K, Add to Chat and a drop putting references in the composer (a
 * ready view, a hidden one, the order kept), the window's share with references besides, and the
 * privacy of the log.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import type { ChatHandlers, ChatResult } from "../src/chat";
import { MENTION_LEAD, requestChars, type ChatBody } from "../src/conversation";
import { CONTEXT_TEXTS, type ContextSettings, type EditorFacts } from "../src/editorcontext";
import { formatCallLine, type CallRecord } from "../src/log";
import { EDITOR_PANEL } from "../src/messages";
import type { HostMessage, ViewState } from "../src/protocol";
import {
  ChatSession,
  DROP_HINT_EVERY_MS,
  MAX_QUEUED_INSERTS,
  type EditorSource,
  type SessionHost,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import type { EditDecision } from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { startStub, type Stub } from "./stub-gateway/stub";

const SECRET = "SELECTED-TEXT-SECRET-5c1e";
const PATH_SECRET = "pathsecret7d";

let parent: string;
let stub: Stub;

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-editor-session-")));
  stub = await startStub({});
});

const sessions: ChatSession[] = [];
const stores: FileStore[] = [];

after(async () => {
  await Promise.all(sessions.map((session) => session.flush()));
  await Promise.all(stores.map((store) => store.idle()));
  await stub.close();
  closeAgents();
  await fs.rm(parent, { recursive: true, force: true });
});

class FakeWorkspace implements SessionWorkspace {
  readonly fs = nodeWorkspaceFs;
  availabilityNow: ToolsAvailability = "on";
  folders: string[];
  constructor(root: string) {
    this.folders = [root];
  }

  availability(): ToolsAvailability {
    return this.availabilityNow;
  }

  roots(): string[] {
    return this.folders;
  }

  showProposal(): Promise<void> {
    return Promise.resolve();
  }

  closeProposal(): Promise<void> {
    return Promise.resolve();
  }

  applyProposal(): Promise<EditDecision> {
    return Promise.resolve("not_applied");
  }
}

/** The played editor: its facts and settings are set by each test. */
class FakeEditor implements EditorSource {
  current: EditorFacts | undefined;
  options: ContextSettings = { attachOpenFile: true, attachSelection: true };
  excludedPaths = new Set<string>();
  /** The bound the session asked for the selection's text, at the last look with text. */
  askedChars: number | undefined;

  facts(selectionChars?: number): EditorFacts | undefined {
    if (this.current === undefined) {
      return undefined;
    }
    if (selectionChars === undefined) {
      if (this.current.selection === undefined) {
        return { ...this.current };
      }
      const { fromLine, toLine } = this.current.selection;
      return { ...this.current, selection: { fromLine, toLine } };
    }
    this.askedChars = selectionChars;
    const selection = this.current.selection;
    return selection === undefined
      ? { ...this.current }
      : {
          ...this.current,
          selection: { ...selection, text: (selection.text ?? "").slice(0, selectionChars) },
        };
  }

  settings(): ContextSettings {
    return { ...this.options };
  }

  excluded(relative: string): boolean {
    return this.excludedPaths.has(relative);
  }
}

class Host implements SessionHost {
  readonly posted: HostMessage[] = [];
  readonly logs: CallRecord[] = [];
  readonly notes: { kind: string; text: string }[] = [];
  reveals = 0;
  now = 1_700_000_000_000;
  platform: NodeJS.Platform = process.platform;

  constructor(
    readonly store: ConversationStore,
    readonly workspace: FakeWorkspace,
    readonly editor: FakeEditor,
  ) {}

  resolve(): Promise<SessionResolution> {
    return Promise.resolve({ ok: true, options: { baseUrl: stub.url, timeoutSeconds: 10 } });
  }

  post(message: HostMessage): void {
    this.posted.push(message);
  }

  confirmDelete(): Promise<boolean> {
    return Promise.resolve(true);
  }

  log(record: CallRecord): void {
    this.logs.push(record);
  }

  preferredModel(): string | undefined {
    return undefined;
  }

  rememberModel(): void {
    // Not needed here.
  }

  newId(now: number): string {
    return newConversationId(now);
  }

  clock(): number {
    this.now += 1;
    return this.now;
  }

  revealView(): void {
    this.reveals += 1;
  }

  notify(kind: "warning" | "information", text: string): void {
    this.notes.push({ kind, text });
  }

  lastState(): ViewState {
    const states = this.posted.filter((message) => message.type === "state");
    const last = states[states.length - 1];
    assert.ok(last !== undefined && last.type === "state");
    return last.state;
  }

  inserts(): Extract<HostMessage, { type: "insert" }>[] {
    return this.posted.filter(
      (message): message is Extract<HostMessage, { type: "insert" }> => message.type === "insert",
    );
  }
}

let counter = 0;

interface Setup {
  host: Host;
  session: ChatSession;
  project: string;
  editor: FakeEditor;
  bodies: ChatBody[];
}

async function setup(model = "cabinet-chat", ready = true, scripted = true): Promise<Setup> {
  counter += 1;
  const project = path.join(parent, `project-${counter}-${PATH_SECRET}`);
  await fs.mkdir(path.join(project, "src"), { recursive: true });
  await fs.mkdir(path.join(project, "ignored"), { recursive: true });
  await fs.writeFile(path.join(project, ".gitignore"), "ignored/\n");
  await fs.writeFile(path.join(project, "src", "app.ts"), "const a = 1;\n".repeat(40));
  await fs.writeFile(path.join(project, "ignored", "key.ts"), `${SECRET}\n`);
  for (let index = 0; index < 6; index += 1) {
    await fs.writeFile(path.join(project, `big${index}.txt`), `${"z".repeat(79)}\n`.repeat(90));
  }
  const store = new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  const editor = new FakeEditor();
  const host = new Host(store, new FakeWorkspace(project), editor);
  const bodies: ChatBody[] = [];
  const session = new ChatSession(host, {
    answerUpdateMs: 5,
    saveEveryMs: 20,
    // Without a script the request goes to the stub (the log then has its real chat lines).
    ...(!scripted
      ? {}
      : {
          send: (
            _options: unknown,
            body: ChatBody,
            handlers: ChatHandlers,
          ): Promise<ChatResult> => {
            bodies.push(JSON.parse(JSON.stringify(body)) as ChatBody);
            handlers.onFirstEvent();
            handlers.onText("done");
            return Promise.resolve({ outcome: "complete", phase: "answering", durationMs: 1 });
          },
        }),
  });
  sessions.push(session);
  if (ready) {
    await session.receive({ type: "ready" });
  } else {
    await session.refreshModels();
  }
  await session.receive({ type: "selectModel", model });
  return { host, session, project, editor, bodies };
}

function textOf(message: unknown): string {
  const content = (message as { content?: unknown } | undefined)?.content;
  if (typeof content === "string") {
    return content;
  }
  return Array.isArray(content)
    ? content.map((part) => (part as { type: string; text?: string }).text ?? "").join("")
    : "";
}

function lastUser(body: ChatBody | undefined): string {
  const users = (body?.messages ?? []).filter((message) => message.role === "user");
  return textOf(users[users.length - 1]);
}

function openOn(editor: FakeEditor, absolute: string, selection?: EditorFacts["selection"]): void {
  editor.current = {
    absolute,
    name: absolute,
    untitled: false,
    languageId: "typescript",
    lineCount: 40,
    cursorLine: 1,
    dirty: false,
    ...(selection === undefined ? {} : { selection }),
  };
}

function chatLines(host: Host): CallRecord[] {
  return host.logs.filter((record) => record.call === "chat");
}

describe("the open file and the selection reach the model", () => {
  it("sends the open file's sentence with its path before the text, never its content", async () => {
    const { host, session, project, editor, bodies } = await setup();
    openOn(editor, path.join(project, "src", "app.ts"));
    await session.editorChanged();
    assert.deepEqual(host.lastState().editorContext, { kind: "file", name: "app.ts" });
    await session.receive({ type: "send", text: "what does this file do" });
    const sent = lastUser(bodies[0]);
    assert.equal(sent, `${CONTEXT_TEXTS.openFile("src/app.ts")}\n\nwhat does this file do`);
    assert.equal(sent.includes("const a"), false);
    const user = host.lastState().turns[0];
    assert.ok(user?.role === "user");
    assert.equal(user.text, "what does this file do", "the view shows the text as typed");
    assert.deepEqual(user.mentions, [{ label: "app.ts", kind: "open_file", state: "pointer" }]);
  });

  it("writes the counts of the context on the request's log line, never more", async () => {
    const { host, session, project, editor } = await setup("cabinet-chat", true, false);
    openOn(editor, path.join(project, "src", "app.ts"));
    await session.receive({ type: "send", text: "hello" });
    const line = chatLines(host)[0];
    assert.equal(line?.openFile, 1);
    assert.equal(line?.selection, undefined);
    assert.equal(line?.contextChars, CONTEXT_TEXTS.openFile("src/app.ts").length);
    openOn(editor, path.join(project, "src", "app.ts"), { fromLine: 2, toLine: 2, text: "abc" });
    await session.receive({ type: "send", text: "again" });
    const second = chatLines(host).at(-1);
    assert.equal(second?.selection, 1);
    assert.equal(second?.openFile, undefined);
  });

  it("sends the selection's text under its header, read at the moment of Send", async () => {
    const { host, session, project, editor, bodies } = await setup();
    openOn(editor, path.join(project, "src", "app.ts"), {
      fromLine: 3,
      toLine: 4,
      text: `const b = 2;\n// ${SECRET}`,
    });
    await session.editorChanged();
    assert.deepEqual(host.lastState().editorContext, {
      kind: "selection",
      name: "app.ts",
      from: 3,
      to: 4,
    });
    assert.equal(JSON.stringify(host.lastState()).includes(SECRET), false, "no text in the view");
    await session.receive({ type: "send", text: "what does this do" });
    assert.equal(
      lastUser(bodies[0]),
      `${CONTEXT_TEXTS.selection("src/app.ts", 3, 4)}\nconst b = 2;\n// ${SECRET}\n\nwhat does this do`,
    );
    assert.equal(editor.askedChars, 8193, "an eighth of a 32 768-token window, and one more");
  });

  it("goes with every message, as the reference's does", async () => {
    const { session, project, editor, bodies } = await setup();
    openOn(editor, path.join(project, "src", "app.ts"));
    await session.receive({ type: "send", text: "first" });
    await session.receive({ type: "send", text: "second" });
    assert.ok(lastUser(bodies[1]).startsWith(CONTEXT_TEXTS.openFile("src/app.ts")));
    // The first message keeps its own sentence in the second request.
    const users = (bodies[1]?.messages ?? []).filter((message) => message.role === "user");
    assert.equal(users.length, 2);
    assert.ok(textOf(users[0]).startsWith(CONTEXT_TEXTS.openFile("src/app.ts")));
  });

  it("goes with a message after a reload before any look at the editor", async () => {
    const { session, project, editor, bodies } = await setup("cabinet-chat", false);
    openOn(editor, path.join(project, "src", "app.ts"));
    await session.receive({ type: "send", text: "hello" });
    assert.ok(lastUser(bodies[0]).startsWith(CONTEXT_TEXTS.openFile("src/app.ts")));
  });

  it("puts the context before the references, which share what is left of their part", async () => {
    const { session, project, editor, bodies } = await setup();
    openOn(editor, path.join(project, "src", "app.ts"), {
      fromLine: 1,
      toLine: 2,
      text: "x",
    });
    await session.receive({ type: "send", text: "compare @big0.txt" });
    const sent = lastUser(bodies[0]);
    assert.ok(sent.startsWith(CONTEXT_TEXTS.selection("src/app.ts", 1, 2)));
    assert.ok(sent.indexOf(MENTION_LEAD) > 0);
  });

  it("sends nothing of a kind whose setting is off", async () => {
    const { session, project, editor, bodies } = await setup();
    openOn(editor, path.join(project, "src", "app.ts"), { fromLine: 1, toLine: 1, text: "x" });
    editor.options = { attachOpenFile: false, attachSelection: false };
    await session.receive({ type: "send", text: "plain" });
    assert.equal(lastUser(bodies[0]), "plain");
    editor.options = { attachOpenFile: true, attachSelection: false };
    await session.receive({ type: "send", text: "file only" });
    assert.equal(lastUser(bodies[1]), `${CONTEXT_TEXTS.openFile("src/app.ts")}\n\nfile only`);
  });

  it("is attached with no folder open and in an untrusted window, by the editor's path", async () => {
    const { host, session, project, editor, bodies } = await setup();
    const file = path.join(project, "src", "app.ts");
    openOn(editor, file, { fromLine: 1, toLine: 1, text: "only line" });
    host.workspace.folders = [];
    host.workspace.availabilityNow = "no_folder";
    await session.receive({ type: "send", text: "no folder" });
    assert.ok(lastUser(bodies[0]).startsWith(CONTEXT_TEXTS.selection(file, 1, 1)));
    host.workspace.folders = [project];
    host.workspace.availabilityNow = "untrusted";
    await session.receive({ type: "send", text: "untrusted" });
    assert.ok(lastUser(bodies[1]).startsWith(CONTEXT_TEXTS.selection("src/app.ts", 1, 1)));
  });

  it("gives a file the .gitignore or the editor's exclude leaves out its path only", async () => {
    const { host, session, project, editor, bodies } = await setup();
    openOn(editor, path.join(project, "ignored", "key.ts"), {
      fromLine: 1,
      toLine: 1,
      text: SECRET,
    });
    await session.editorChanged();
    assert.equal(host.lastState().editorContext?.pathOnly, true);
    await session.receive({ type: "send", text: "look" });
    assert.equal(lastUser(bodies[0]).includes(SECRET), false);
    assert.ok(lastUser(bodies[0]).startsWith(CONTEXT_TEXTS.pathOnly("ignored/key.ts", 1, 1)));
    openOn(editor, path.join(project, "src", "app.ts"), { fromLine: 1, toLine: 1, text: SECRET });
    editor.excludedPaths.add("src/app.ts");
    await session.receive({ type: "send", text: "again" });
    assert.equal(lastUser(bodies[1]).includes(SECRET), false);
  });

  it("stays within the window with the largest selection and five large references (lesson 51)", async () => {
    const { session, project, editor, bodies, host } = await setup();
    const huge = Array.from({ length: 4000 }, (_, index) => `${index} ${"q".repeat(70)}`).join(
      "\n",
    );
    openOn(editor, path.join(project, "src", "app.ts"), { fromLine: 1, toLine: 4000, text: huge });
    await session.receive({
      type: "send",
      text: "@big0.txt @big1.txt @big2.txt @big3.txt @big4.txt what now",
    });
    assert.equal(bodies.length, 1);
    const answer = host.lastState().turns[1];
    assert.ok(answer?.role === "assistant" && !answer.pending && answer.failure === undefined);
    // A quarter of the window for the references and the selection together, at 2 characters per
    // token, plus the system prompt and the tools: far below the guard's limit.
    assert.ok(requestChars(bodies[0] as ChatBody) / 2 < 32768 * 0.9);
    const sent = lastUser(bodies[0]);
    assert.match(sent, /\[Only lines up to \d+ of the selection are included/);
  });
});

describe("the pill and its X", () => {
  it("leaves the context out of the next message only, and the X of a selection leaves the file", async () => {
    const { host, session, project, editor, bodies } = await setup();
    openOn(editor, path.join(project, "src", "app.ts"), { fromLine: 2, toLine: 3, text: "two" });
    await session.editorChanged();
    await session.receive({ type: "detachContext", what: "selection" });
    assert.deepEqual(host.lastState().editorContext, { kind: "file", name: "app.ts" });
    await session.receive({ type: "detachContext", what: "file" });
    assert.equal(host.lastState().editorContext, undefined);
    await session.receive({ type: "send", text: "without" });
    assert.equal(lastUser(bodies[0]), "without");
    // The next message has it again.
    await session.receive({ type: "send", text: "with" });
    assert.ok(lastUser(bodies[1]).startsWith(CONTEXT_TEXTS.selection("src/app.ts", 2, 3)));
  });

  it("comes back when other lines are selected or another file is open", async () => {
    const { host, session, project, editor } = await setup();
    const file = path.join(project, "src", "app.ts");
    openOn(editor, file, { fromLine: 2, toLine: 3, text: "two" });
    await session.editorChanged();
    await session.receive({ type: "detachContext", what: "selection" });
    openOn(editor, file, { fromLine: 5, toLine: 6, text: "five" });
    await session.editorChanged();
    assert.equal(host.lastState().editorContext?.kind, "selection");
    await session.receive({ type: "detachContext", what: "selection" });
    await session.receive({ type: "detachContext", what: "file" });
    openOn(editor, path.join(project, "big0.txt"));
    await session.editorChanged();
    assert.deepEqual(host.lastState().editorContext, { kind: "file", name: "big0.txt" });
  });

  it("does not remove a pill that no longer shows what the X was for", async () => {
    const { host, session, project, editor } = await setup();
    openOn(editor, path.join(project, "src", "app.ts"));
    await session.editorChanged();
    await session.receive({ type: "detachContext", what: "selection" });
    assert.deepEqual(host.lastState().editorContext, { kind: "file", name: "app.ts" });
  });
});

describe("references put in the composer", () => {
  it("Alt+K inserts the file and its lines, or the bare file, and reveals the view", async () => {
    const { host, session, project, editor } = await setup();
    openOn(editor, path.join(project, "src", "app.ts"), { fromLine: 5, toLine: 10 });
    session.insertReference();
    openOn(editor, path.join(project, "src", "app.ts"));
    session.insertReference();
    assert.deepEqual(
      host.inserts().map((message) => message.texts),
      [["@src/app.ts#5-10"], ["@src/app.ts"]],
    );
    assert.equal(host.reveals, 2);
    assert.deepEqual(
      host.logs
        .filter((record) => record.call === "insert_reference")
        .map((record) => record.insert),
      [1, 1],
    );
  });

  it("Alt+K warns about a path that cannot be a reference and inserts nothing", async () => {
    const { host, session, project, editor } = await setup();
    await fs.writeFile(path.join(project, "a#b.ts"), "x");
    openOn(editor, path.join(project, "a#b.ts"));
    session.insertReference();
    assert.deepEqual(host.inserts(), []);
    assert.deepEqual(host.notes, [{ kind: "warning", text: EDITOR_PANEL.cannotRefer(1) }]);
    editor.current = undefined;
    session.insertReference();
    assert.equal(host.notes.length, 1, "no editor: nothing at all");
  });

  it("Alt+K uses the file the pill shows when the editor gives none at the key, and logs a key that found nothing", async () => {
    // Found in the human test (macOS, 1.149.0): the key ran the command and nothing came.
    const { host, session, project, editor } = await setup();
    openOn(editor, path.join(project, "src", "app.ts"), { fromLine: 2, toLine: 3 });
    await session.editorChanged();
    editor.current = undefined;
    session.insertReference();
    assert.deepEqual(
      host.inserts().map((message) => message.texts),
      [["@src/app.ts#2-3"]],
    );
    await session.editorChanged();
    session.insertReference();
    assert.equal(host.inserts().length, 1, "no file shown any more: nothing inserted");
    assert.deepEqual(
      host.logs
        .filter((record) => record.call === "insert_reference")
        .map((record) => record.insert),
      [1, 0],
    );
    assert.deepEqual(host.notes, []);
  });

  it("Add to Chat inserts one reference per file or folder, the folder without a slash", async () => {
    const { host, session, project } = await setup();
    session.addToChat([
      `file://${path.join(project, "src", "app.ts")}`,
      `file://${path.join(project, "src")}`,
      `file://${path.join(project, "src", "app.ts")}`,
      `file://${path.join(project, "x%23y.ts")}`,
    ]);
    // A bare name is quoted, so that the parser of P2f reads it as a reference (`@src` is a word).
    assert.deepEqual(
      host.inserts().map((message) => message.texts),
      [["@src/app.ts", '@"src"']],
    );
    assert.equal(host.notes[0]?.text, EDITOR_PANEL.cannotRefer(1));
    const line = host.logs.find((record) => record.call === "add_to_chat");
    assert.equal(line?.insert, 2);
    assert.equal(line?.skipped, 1);
  });

  it("keeps the references for a hidden view, in order, and puts them in the draft at its ready", async () => {
    const { host, session, project } = await setup();
    session.viewHidden();
    session.addToChat([`file://${path.join(project, "src", "app.ts")}`]);
    session.addToChat([`file://${path.join(project, "big0.txt")}`]);
    session.addToChat([`file://${path.join(project, "src", "app.ts")}`]);
    assert.deepEqual(host.inserts(), [], "nothing posted to a view that is not there");
    await session.receive({ type: "ready" });
    const state = host.posted.filter((message) => message.type === "state");
    const drafts = state.map((message) => (message.type === "state" ? message.state.draft : ""));
    assert.ok(drafts.includes("@src/app.ts @big0.txt "));
    // Ready again: the next one goes to the composer at once.
    session.addToChat([`file://${path.join(project, "big1.txt")}`]);
    assert.deepEqual(
      host.inserts().map((message) => message.texts),
      [["@big1.txt"]],
    );
  });

  it("keeps at most a bounded number of references for a view that is not there", async () => {
    const { session, project, host } = await setup();
    session.viewHidden();
    for (let index = 0; index < MAX_QUEUED_INSERTS + 20; index += 1) {
      await fs.writeFile(path.join(project, `q${index}.txt`), "x");
      session.addToChat([`file://${path.join(project, `q${index}.txt`)}`]);
    }
    await session.receive({ type: "ready" });
    const last = host.lastState();
    const draft = host.posted
      .filter((message) => message.type === "state")
      .map((message) => (message.type === "state" ? (message.state.draft ?? "") : ""))
      .find((text) => text.includes("@q0.txt"));
    assert.ok(draft !== undefined && last !== undefined);
    assert.equal((draft.match(/@q\d+\.txt/g) ?? []).length, MAX_QUEUED_INSERTS);
    assert.ok(draft.includes(`@q${MAX_QUEUED_INSERTS - 1}.txt`));
    assert.equal(draft.includes(`@q${MAX_QUEUED_INSERTS}.txt`), false);
  });
});

describe("a drop on the panel", () => {
  it("inserts a reference for each file of the project, and drops other addresses silently", async () => {
    const { host, session, project } = await setup();
    await session.receive({
      type: "dropFiles",
      uris: [
        `file://${path.join(project, "src", "app.ts")}`,
        "untitled:Untitled-1",
        `file://${encodeURI(path.join(project, "src"))}`,
      ],
      files: false,
    });
    assert.deepEqual(host.inserts(), [{ type: "insert", texts: ["@src/app.ts", '@"src"'] }]);
    assert.deepEqual(host.notes, []);
    const line = host.logs.find((record) => record.call === "drop");
    assert.equal(line?.drop, 3);
    assert.equal(line?.insert, 2);
  });

  it("warns about a path that cannot be a reference and still inserts the others", async () => {
    const { host, session, project } = await setup();
    await session.receive({
      type: "dropFiles",
      uris: [
        `file://${path.join(project, "a%23b.ts")}`,
        `file://${path.join(project, "big0.txt")}`,
      ],
      files: false,
    });
    assert.deepEqual(host.inserts()[0]?.texts, ["@big0.txt"]);
    assert.equal(host.notes[0]?.kind, "warning");
  });

  it("attaches the system's files outside the project instead of a reference it would not read", async () => {
    const { host, session, project } = await setup();
    await session.receive({
      type: "dropFiles",
      uris: [
        `file://${path.join(parent, "photo.png")}`,
        `file://${path.join(project, "big0.txt")}`,
      ],
      files: true,
    });
    assert.deepEqual(host.inserts(), [{ type: "insert", texts: ["@big0.txt"], attachFiles: true }]);
    await session.receive({ type: "dropFiles", uris: ["untitled:x"], files: true });
    assert.deepEqual(host.inserts()[1], { type: "insert", texts: [], attachFiles: true });
  });

  it("gives the Shift hint at most once in a while", async () => {
    const { host, session } = await setup();
    await session.receive({ type: "dropHint" });
    await session.receive({ type: "dropHint" });
    assert.deepEqual(host.notes, [{ kind: "information", text: EDITOR_PANEL.dropHint }]);
    host.now += DROP_HINT_EVERY_MS;
    await session.receive({ type: "dropHint" });
    assert.equal(host.notes.length, 2);
  });
});

describe("the privacy of the editor's context", () => {
  it("never writes a selected text, a path or a dropped address to the log or a sentence", async () => {
    const { host, session, project, editor } = await setup();
    const file = path.join(project, "src", "app.ts");
    openOn(editor, file, { fromLine: 1, toLine: 1, text: SECRET });
    await session.editorChanged();
    await session.receive({ type: "send", text: "x" });
    session.insertReference();
    session.addToChat([`file://${file}`, `file://${path.join(project, "q#.ts")}`]);
    await session.receive({ type: "dropFiles", uris: [`file://${file}`], files: true });
    const lines = host.logs.map((record) => formatCallLine(record, new Date(0))).join("\n");
    for (const secret of [SECRET, PATH_SECRET, "app.ts", "file:"]) {
      assert.equal(lines.includes(secret), false, secret);
      assert.equal(JSON.stringify(host.notes).includes(secret), false, secret);
    }
    const states = JSON.stringify(host.posted.filter((message) => message.type === "state"));
    assert.equal(states.includes(SECRET), false);
    assert.equal(states.includes(PATH_SECRET), false, "the pill names the file, never its path");
  });
});
