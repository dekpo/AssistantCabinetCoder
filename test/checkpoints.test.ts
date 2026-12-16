/**
 * Lot P2k (D-058): checkpoints and going back on a message. The pure parts (the record of an edit,
 * its bounds, the order of a rewind, the note the model reads), the saved checkpoint file (format,
 * strict reading, the store's file beside the conversation, its removal and its retention), the
 * webview's new message, the log's new fields, the panel against the stub and a real temporary
 * project (Undo after a reload, Rewind code to here, a file changed since, a missing record, two
 * messages on one file, a fork and its independence, Fork and rewind, Restore conversation, Restore
 * code and conversation, Summarize up to here, the menu's states, the model's next request), the
 * privacy of the log and of the states, and the webview (the button, the menu, the keyboard).
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as vm from "node:vm";
import { after, before, describe, it } from "node:test";
import { streamChat, type ChatResult } from "../src/chat";
import {
  MAX_CHECKPOINT_NOTES,
  addNote,
  beginTurn,
  cutConversation,
  finishAnswer,
  forkConversation,
  newConversation,
  notesBefore,
  requestBody,
  type ChatBody,
  type CheckpointNote,
  type Conversation,
} from "../src/conversation";
import {
  CHECKPOINT_FORMAT,
  HISTORY_FORMAT,
  parseCheckpoints,
  parseConversation,
  serializeCheckpoints,
  serializeConversation,
} from "../src/history";
import { formatCallLine, type CallRecord } from "../src/log";
import { CHECKPOINT_PANEL, TOOL_NOTES, describeCheckpointNote } from "../src/messages";
import {
  CHECKPOINT_ACTIONS,
  CHECKPOINT_MESSAGES,
  MAX_CHECKPOINT_CHARS,
  MAX_CHECKPOINT_EDIT_CHARS,
  appliedEdit,
  boundCheckpoints,
  isAsBefore,
  planUndo,
  rewindOrder,
  type AppliedEdit,
  type SavedEdit,
} from "../src/modes";
import {
  parseWebviewMessage,
  type HostMessage,
  type ViewState,
  type ViewTurn,
} from "../src/protocol";
import {
  ChatSession,
  labels,
  type SessionHost,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
  type UndoOutcome,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import { SUMMARY_LEAD, checkpointNoteText, transcript } from "../src/summary";
import { UNDONE_RESULT, type EditDecision, type EditProposal } from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { fakeWindow, type FakeElement, type FakeWindow } from "./support/fake-dom";
import { NO_LINKS, tryLink } from "./support/links";
import { readText } from "./support/repo";
import {
  STUB_EDIT_SUFFIX,
  STUB_SECRET_FILE,
  STUB_SECRET_TEXT,
  startStub,
  type Stub,
} from "./stub-gateway/stub";

const SECRET = "CHECKPOINT-FILE-SECRET-7d2e";
const T0 = 1_700_000_000_000;
const ID = "mi9xk2ab-0123abcd";

function saved(turn: number, overrides: Partial<SavedEdit> = {}): SavedEdit {
  return {
    ...appliedEdit({
      absolute: "/p/a.txt",
      display: "a.txt",
      kind: "edit",
      before: "one\ntwo\n",
      after: "one\nTWO\n",
      start: 4,
      end: 7,
      newText: "TWO",
    }),
    turn,
    round: 0,
    call: 0,
    ...overrides,
  };
}

describe("the record of an applied edit (pure)", () => {
  it("keeps a digest of the file before the edit too, never the file", () => {
    const record = appliedEdit({
      absolute: "/p/a.txt",
      display: "a.txt",
      kind: "edit",
      before: `one\n${SECRET}\n`,
      after: `ONE\n${SECRET}\n`,
      start: 0,
      end: 3,
      newText: "ONE",
    });
    assert.match(record.beforeDigest ?? "", /^[0-9a-f]{64}$/);
    assert.equal(record.beforeLength, `one\n${SECRET}\n`.length);
    assert.equal(record.display, "a.txt");
    assert.equal(JSON.stringify(record).includes(SECRET), false);
  });

  it("knows a file already as it was before the edit, and a created file already gone", () => {
    const record = saved(1);
    assert.equal(isAsBefore(record, "one\ntwo\n"), true);
    assert.equal(isAsBefore(record, "one\nTWO\n"), false);
    assert.equal(isAsBefore(record, undefined), false);
    const created = appliedEdit({
      absolute: "/p/n.txt",
      kind: "create",
      before: "",
      after: "new\n",
      start: 0,
      end: 0,
      newText: "new\n",
    });
    assert.equal(isAsBefore(created, undefined), true);
    assert.equal(isAsBefore(created, "new\n"), false);
    // A record of Lot P2t (no digest before): never taken for put back.
    const old: AppliedEdit = { ...record };
    delete old.beforeDigest;
    delete old.beforeLength;
    assert.equal(isAsBefore(old, "one\ntwo\n"), false);
  });

  it("puts edits back newest first, only those after the message", () => {
    const edits = [saved(1), saved(3, { round: 1 }), saved(3), saved(5, { call: 2 }), saved(5)];
    assert.deepEqual(
      rewindOrder(edits, 2).map((edit) => [edit.turn, edit.round, edit.call]),
      [
        [5, 0, 2],
        [5, 0, 0],
        [3, 1, 0],
        [3, 0, 0],
      ],
    );
    assert.deepEqual(rewindOrder(edits, 6), []);
  });

  it("keeps the newest messages within the bounds, and never an edit too large", () => {
    const many = Array.from({ length: CHECKPOINT_MESSAGES + 5 }, (_, index) =>
      saved(2 * index + 1),
    );
    const kept = boundCheckpoints(many);
    assert.equal(kept.length, CHECKPOINT_MESSAGES);
    assert.equal(kept[0]?.turn, 11, "the five oldest messages' edits went first");
    const huge = saved(1, { oldText: "x".repeat(MAX_CHECKPOINT_EDIT_CHARS + 1) });
    assert.deepEqual(
      boundCheckpoints([huge, saved(3)]).map((edit) => edit.turn),
      [3],
    );
    const big = (turn: number): SavedEdit =>
      saved(turn, { oldText: "y".repeat(MAX_CHECKPOINT_EDIT_CHARS - 100) });
    const total = Array.from({ length: 25 }, (_, index) => big(2 * index + 1));
    const bounded = boundCheckpoints(total);
    const chars = bounded.reduce((sum, edit) => sum + edit.oldText.length + edit.newText.length, 0);
    assert.ok(chars <= MAX_CHECKPOINT_CHARS);
    assert.equal(bounded[bounded.length - 1]?.turn, 49, "the newest is kept");
  });

  it("names the menu's six actions in order", () => {
    assert.deepEqual(
      [...CHECKPOINT_ACTIONS],
      ["fork", "rewind", "fork_rewind", "restore", "restore_rewind", "summarize"],
    );
  });
});

describe("the checkpoint file's format", () => {
  it("reads back what it wrote, strictly", () => {
    const edits = [saved(1), saved(3, { kind: "create", oldText: "" })];
    const text = serializeCheckpoints(ID, edits);
    assert.equal(JSON.parse(text).format, CHECKPOINT_FORMAT);
    assert.deepEqual(parseCheckpoints(text, ID), edits);
    assert.equal(parseCheckpoints(text, "mi9xk2ab-89abcdef"), undefined, "another id");
    for (const wrong of [
      { ...edits[0], afterDigest: "zz" },
      { ...edits[0], absolute: "relative/a.txt" },
      { ...edits[0], turn: 0 },
      { ...edits[0], kind: "delete" },
      { ...edits[0], start: -1 },
    ]) {
      assert.equal(parseCheckpoints(serializeCheckpoints(ID, [wrong as SavedEdit]), ID), undefined);
    }
    assert.equal(parseCheckpoints(JSON.stringify({ format: 2, id: ID, edits: [] }), ID), undefined);
    assert.equal(parseCheckpoints("{not json", ID), undefined);
  });

  it("drops a digest before that is malformed, and keeps the file readable", () => {
    const edit = { ...saved(1), beforeDigest: "nope" };
    const read = parseCheckpoints(serializeCheckpoints(ID, [edit]), ID)?.[0];
    assert.ok(read !== undefined);
    assert.equal(read.beforeDigest, undefined);
    assert.equal(read.beforeLength, undefined);
  });
});

function conversationOf(...texts: string[]): Conversation {
  const conversation = newConversation(ID, T0, "m");
  for (const text of texts) {
    beginTurn(conversation, text, "m", T0);
    const answer = conversation.turns[conversation.turns.length - 1];
    if (answer?.role === "assistant") {
      answer.text = `answer to ${text}`;
    }
    finishAnswer(conversation, { outcome: "complete", phase: "answering" }, T0 + 1);
  }
  return conversation;
}

const REWOUND: CheckpointNote = {
  kind: "rewind",
  back: ["src/a.ts"],
  removed: ["src/new.ts"],
  changed: ["src/user.ts"],
  missing: ["src/old.ts"],
};

describe("the notes the model reads after going back", () => {
  it("say what is true of the files now, with paths and never text", () => {
    const text = checkpointNoteText(REWOUND);
    assert.match(text, /^\[The user put the code back/);
    for (const name of ["src/a.ts", "src/new.ts", "src/user.ts", "src/old.ts"]) {
      assert.ok(text.includes(name), name);
    }
    assert.match(text, /Read a file again before changing it\.\]$/);
    const kept = checkpointNoteText({
      kind: "kept",
      back: [],
      removed: [],
      changed: ["src/a.ts"],
      missing: [],
    });
    assert.match(kept, /the code was not put back.*still hold changes.*src\/a\.ts/);
  });

  it("are neutral about who the user is", () => {
    const text = `${checkpointNoteText(REWOUND)} ${checkpointNoteText({ ...REWOUND, kind: "kept" })}`;
    assert.equal(/\b(lawyer|doctor|firm|company|client|patient|cabinet)\b/i.test(text), false);
  });

  it("lead the next message's text, and leave a conversation without them as before", () => {
    const conversation = conversationOf("first", "second");
    const before = JSON.stringify(requestBody(conversation, "m"));
    assert.equal(notesBefore(conversation, 2), "");
    assert.ok(addNote(conversation, REWOUND));
    beginTurn(conversation, "third", "m", T0 + 2);
    const body = requestBody(conversation, "m");
    const last = body.messages[body.messages.length - 1];
    assert.deepEqual(last, {
      role: "user",
      content: `${checkpointNoteText(REWOUND)}\n\nthird`,
    });
    // The earlier messages are unchanged: only the message after the note carries it.
    assert.equal(
      JSON.stringify(body.messages.slice(0, 4)),
      JSON.stringify(JSON.parse(before).messages),
    );
    // A summary's transcript keeps the note with its answer.
    assert.ok(transcript(conversation, 4, 100_000).includes(checkpointNoteText(REWOUND)));
  });

  it("are bounded on an answer, the oldest going first, and never on an answer still coming", () => {
    const conversation = conversationOf("one");
    for (let index = 0; index < MAX_CHECKPOINT_NOTES + 3; index++) {
      addNote(conversation, { ...REWOUND, back: [`f${index}`] });
    }
    const answer = conversation.turns[1];
    assert.ok(answer?.role === "assistant");
    assert.equal(answer.notes?.length, MAX_CHECKPOINT_NOTES);
    assert.deepEqual(answer.notes?.[0]?.back, ["f3"]);
    beginTurn(conversation, "two", "m", T0);
    assert.equal(addNote(conversation, REWOUND), false);
  });

  it("are saved with the turn, read strictly, and the format stays 2", () => {
    const conversation = conversationOf("one");
    addNote(conversation, REWOUND);
    const text = serializeConversation(conversation);
    assert.equal(JSON.parse(text).format, HISTORY_FORMAT);
    const read = parseConversation(text);
    const answer = read?.turns[1];
    assert.ok(answer?.role === "assistant");
    assert.deepEqual(answer.notes, [REWOUND]);
    const wrong = JSON.parse(text) as { turns: Record<string, unknown>[] };
    (wrong.turns[1] as Record<string, unknown>)["notes"] = [{ kind: "other", back: [] }];
    const dropped = parseConversation(JSON.stringify(wrong));
    assert.ok(dropped !== undefined, "the file is still read");
    assert.equal((dropped.turns[1] as { notes?: unknown }).notes, undefined);
  });

  it("are said to the user in a sentence that lists what was left", () => {
    const sentence = describeCheckpointNote(REWOUND);
    assert.match(sentence, /^Code rewound to here: 1 file back as they were, 1 file removed\./);
    assert.match(sentence, /1 file was left as it is because it changed since: src\/user\.ts\./);
    assert.match(sentence, /1 change could not be put back.*src\/old\.ts/);
    assert.match(
      describeCheckpointNote({ ...REWOUND, changed: ["a", "b"], missing: [] }),
      /2 files were left as they are because they changed since: a, b\./,
    );
  });
});

describe("a fork and a cut of a conversation (pure)", () => {
  it("copies the turns before the message, so that nothing done in one changes the other", () => {
    const original = conversationOf("one", "two", "three");
    const fork = forkConversation(original, 4, "mi9xk2ab-89abcdef", T0 + 9);
    assert.equal(fork.turns.length, 4);
    assert.equal(fork.id, "mi9xk2ab-89abcdef");
    (fork.turns[0] as { text: string }).text = "changed";
    assert.equal((original.turns[0] as { text: string }).text, "one");
    assert.equal(original.turns.length, 6);
    cutConversation(original, 2, T0 + 10);
    assert.equal(original.turns.length, 2);
    assert.equal(original.updatedAt, T0 + 10);
    assert.equal(fork.turns.length, 4);
  });
});

describe("the webview's checkpoint message and the log's fields", () => {
  it("accepts each action on a turn, and nothing else", () => {
    for (const action of CHECKPOINT_ACTIONS) {
      assert.deepEqual(parseWebviewMessage({ type: "checkpoint", turn: 2, action }), {
        type: "checkpoint",
        turn: 2,
        action,
      });
    }
    for (const wrong of [
      { type: "checkpoint", turn: 2 },
      { type: "checkpoint", turn: -1, action: "fork" },
      { type: "checkpoint", turn: 2, action: "delete" },
      { type: "checkpoint", turn: 2, action: "fork", extra: 1 },
      { type: "checkpoint", turn: "2", action: "fork" },
    ]) {
      assert.equal(parseWebviewMessage(wrong), undefined, JSON.stringify(wrong));
    }
  });

  it("writes an action and its counts, and drops anything else", () => {
    const now = new Date("2026-12-03T10:00:00.000Z");
    assert.equal(
      formatCallLine(
        {
          call: "rewind",
          durationMs: 4,
          action: "fork_rewind",
          files: 2,
          skipped: 1,
          missing: 0,
          fork: 1,
        },
        now,
      ),
      "2026-12-03T10:00:00.000Z call=rewind ms=4 files=2 skipped=1 missing=0 fork=1 action=fork_rewind",
    );
    const odd = formatCallLine(
      { call: "rewind", durationMs: 1, action: `src/${SECRET}`, files: -1, skipped: 1.5 },
      now,
    );
    assert.equal(odd, "2026-12-03T10:00:00.000Z call=rewind ms=1");
  });
});

// The store, on a real temporary folder.

let parent: string;
let stub: Stub;

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-checkpoints-")));
  stub = await startStub();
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

let counter = 0;

function folder(name: string): string {
  counter += 1;
  return path.join(parent, `${name}-${counter}`);
}

describe("the store's checkpoint file", () => {
  it("is written beside the conversation, read back, emptied away and removed with it", async () => {
    const root = folder("store");
    const store = new FileStore(root);
    stores.push(store);
    const conversation = conversationOf("one");
    await store.save(conversation);
    await store.saveCheckpoints(ID, [saved(1)]);
    await store.idle();
    assert.deepEqual((await fs.readdir(root)).sort(), [
      "index.json",
      `${ID}.checkpoints.json`,
      `${ID}.json`,
    ]);
    if (process.platform !== "win32") {
      const mode = (await fs.stat(path.join(root, `${ID}.checkpoints.json`))).mode & 0o777;
      assert.equal(mode, 0o600);
    }
    assert.deepEqual(await store.loadCheckpoints(ID), [saved(1)]);
    assert.deepEqual(await store.list(), [
      { id: ID, title: "one", updatedAt: conversation.updatedAt },
    ]);
    await store.saveCheckpoints(ID, []);
    await store.idle();
    assert.deepEqual((await fs.readdir(root)).sort(), ["index.json", `${ID}.json`]);
    await store.saveCheckpoints(ID, [saved(1)]);
    await store.remove(ID);
    await store.idle();
    assert.deepEqual((await fs.readdir(root)).sort(), ["index.json"]);
    await assert.rejects(store.saveCheckpoints("../x", []));
  });

  it("reads a symbolic link as none", async (t) => {
    const root = folder("store");
    const store = new FileStore(root);
    stores.push(store);
    await fs.mkdir(root, { recursive: true });
    const elsewhere = path.join(parent, `elsewhere-${counter}.json`);
    await fs.writeFile(elsewhere, serializeCheckpoints(ID, [saved(1)]));
    if (!(await tryLink(elsewhere, path.join(root, `${ID}.checkpoints.json`)))) {
      t.skip(NO_LINKS);
      return;
    }
    assert.deepEqual(await store.loadCheckpoints(ID), []);
  });

  it("reads a file of another shape as none", async () => {
    const root = folder("store");
    const store = new FileStore(root);
    stores.push(store);
    await fs.mkdir(root, { recursive: true });
    await fs.writeFile(path.join(root, `${ID}.checkpoints.json`), "{}");
    assert.deepEqual(await store.loadCheckpoints(ID), []);
  });

  it("removes a file saved more than 30 days ago, and one whose conversation is gone", async () => {
    const root = folder("store");
    const store = new FileStore(root);
    stores.push(store);
    const kept = "mi9xk2ab-11111111";
    const old = "mi9xk2ab-22222222";
    const orphan = "mi9xk2ab-33333333";
    for (const id of [kept, old]) {
      const conversation = conversationOf("one");
      conversation.id = id;
      await store.save(conversation);
    }
    for (const id of [kept, old, orphan]) {
      await store.saveCheckpoints(id, [saved(1)]);
    }
    const days = (count: number): Date => new Date(Date.now() - count * 24 * 60 * 60 * 1000);
    await fs.utimes(path.join(root, `${old}.checkpoints.json`), days(31), days(31));
    await fs.utimes(path.join(root, `${orphan}.checkpoints.json`), days(1), days(1));
    const fresh = new FileStore(root);
    stores.push(fresh);
    assert.equal(
      (await fresh.list()).length,
      2,
      "the listing never takes the file for a conversation",
    );
    await fresh.idle();
    const names = await fs.readdir(root);
    assert.ok(names.includes(`${kept}.checkpoints.json`));
    assert.equal(names.includes(`${old}.checkpoints.json`), false);
    assert.equal(names.includes(`${orphan}.checkpoints.json`), false);
  });
});

// The panel against the stub and a real temporary project.

/** The editor's side, played on the disk: an edit and its undo, as the adapter does them. */
class FakeWorkspace implements SessionWorkspace {
  availabilityValue: ToolsAvailability = "on";
  readonly fs = nodeWorkspaceFs;
  constructor(private readonly root: string) {}

  availability(): ToolsAvailability {
    return this.availabilityValue;
  }

  roots(): string[] {
    return [this.root];
  }

  showProposal(): Promise<void> {
    return Promise.resolve();
  }

  closeProposal(): Promise<void> {
    return Promise.resolve();
  }

  async applyProposal(proposal: EditProposal): Promise<EditDecision> {
    const current = await fs.readFile(proposal.absolute, "utf8").catch(() => undefined);
    if ((current ?? "") !== proposal.before) {
      return "file_changed";
    }
    await fs.writeFile(proposal.absolute, proposal.after);
    return "applied";
  }

  async revertEdit(edit: AppliedEdit): Promise<UndoOutcome> {
    const current = await fs.readFile(edit.absolute, "utf8").catch(() => undefined);
    const plan = planUndo(edit, current);
    if (!plan.ok) {
      return "file_changed";
    }
    if (plan.kind === "delete") {
      await fs.rm(edit.absolute);
      return "undone";
    }
    const text = current ?? "";
    await fs.writeFile(edit.absolute, text.slice(0, plan.start) + plan.text + text.slice(plan.end));
    return "undone";
  }
}

class Host implements SessionHost {
  readonly posted: HostMessage[] = [];
  readonly logs: CallRecord[] = [];
  now = T0;

  constructor(
    readonly store: ConversationStore,
    readonly workspace: FakeWorkspace,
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

  initialMode(): "edit" {
    return "edit";
  }

  lastState(): ViewState {
    const states = this.posted.filter((message) => message.type === "state");
    const last = states[states.length - 1];
    assert.ok(last !== undefined && last.type === "state");
    return last.state;
  }
}

interface Setup {
  host: Host;
  session: ChatSession;
  store: FileStore;
  storeRoot: string;
  project: string;
  file: string;
  original: string;
  bodies: ChatBody[];
}

const ORIGINAL = `def add(a, b):\n    return a + b\n# ${SECRET}\n`;

async function openSession(
  project: string,
  storeRoot: string,
  send?: ChatSessionSend,
): Promise<Omit<Setup, "project" | "file" | "original" | "storeRoot">> {
  const store = new FileStore(storeRoot);
  stores.push(store);
  const host = new Host(store, new FakeWorkspace(project));
  const bodies: ChatBody[] = [];
  const session = new ChatSession(host, {
    answerUpdateMs: 5,
    saveEveryMs: 20,
    send: (options, body, ...rest) => {
      bodies.push(JSON.parse(JSON.stringify(body)) as ChatBody);
      return (send ?? streamChat)(options, body, ...rest);
    },
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model: "cabinet-chat" });
  return { host, session, store, bodies };
}

type ChatSessionSend = typeof streamChat;

async function setup(send?: ChatSessionSend): Promise<Setup> {
  counter += 1;
  const project = path.join(parent, `project-${counter}`);
  await fs.mkdir(path.join(project, "src"), { recursive: true });
  const file = path.join(project, "src", "main.py");
  await fs.writeFile(file, ORIGINAL);
  const storeRoot = path.join(parent, `panel-store-${counter}`);
  const opened = await openSession(project, storeRoot, send);
  return { ...opened, project, file, storeRoot, original: ORIGINAL };
}

/** A fresh window on the same project and store: what a reload of the editor's window gives. */
async function reload(run: Setup): Promise<Setup> {
  await run.session.flush();
  await run.store.idle();
  const opened = await openSession(run.project, run.storeRoot);
  return { ...run, ...opened };
}

async function until(condition: () => boolean, ms = 5000): Promise<void> {
  const started = Date.now();
  while (!condition()) {
    if (Date.now() - started > ms) {
      throw new Error("timed out");
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

const MODES_MESSAGE = "[stub:agent-modes:src/main.py] change it";
const EDIT_MESSAGE = "[stub:agent-edit:src/main.py] once more";

/** The stub's `agent-modes`: an edit of src/main.py applied at once, then .env accepted. */
async function sendModes(run: Setup): Promise<void> {
  const sending = run.session.receive({ type: "send", text: MODES_MESSAGE });
  await until(() => {
    const last = run.host.lastState().turns.at(-1);
    return last?.role === "assistant" && last.steps?.[2]?.calls[0]?.status === "awaiting";
  });
  await run.session.receive({ type: "acceptEdit" });
  await sending;
}

function userView(state: ViewState, index: number): Extract<ViewTurn, { role: "user" }> {
  const turn = state.turns[index];
  assert.ok(turn !== undefined && turn.role === "user");
  return turn;
}

function assistantView(state: ViewState, index: number): Extract<ViewTurn, { role: "assistant" }> {
  const turn = state.turns[index];
  assert.ok(turn !== undefined && turn.role === "assistant");
  return turn;
}

function lastUserContent(body: ChatBody | undefined): string {
  const users = (body?.messages ?? []).filter((message) => message.role === "user");
  const content = users[users.length - 1]?.content;
  return typeof content === "string" ? content : JSON.stringify(content);
}

function logText(host: Host): string {
  return host.logs.map((record) => formatCallLine(record, new Date(0))).join("\n");
}

describe("Undo after a reload", () => {
  it("comes back with the conversation, and puts the file back", async () => {
    const run = await setup();
    await sendModes(run);
    assert.notEqual(await fs.readFile(run.file, "utf8"), run.original);
    const again = await reload(run);
    const state = again.host.lastState();
    const calls = (assistantView(state, 1).steps ?? []).flatMap((round) => round.calls);
    assert.deepEqual(
      calls.map((call) => call.undo),
      [undefined, true, true],
      "the Undo icons survive the reload",
    );
    assert.equal(assistantView(state, 1).canUndoAll, true);
    await again.session.receive({ type: "undoAll", turn: 1 });
    assert.equal(await fs.readFile(run.file, "utf8"), run.original);
    await assert.rejects(fs.stat(path.join(run.project, STUB_SECRET_FILE)));
    await again.session.flush();
    await again.store.idle();
    assert.deepEqual(await again.store.loadCheckpoints(again.session.conversation.id), []);
  });
});

describe("Rewind code to here", () => {
  it("puts the files back, newest first, tells the model, and keeps the conversation whole", async () => {
    const run = await setup();
    await sendModes(run);
    const id = run.session.conversation.id;
    await run.session.receive({ type: "checkpoint", turn: 0, action: "rewind" });
    assert.equal(await fs.readFile(run.file, "utf8"), run.original);
    await assert.rejects(
      fs.stat(path.join(run.project, STUB_SECRET_FILE)),
      "the created file is gone",
    );
    const state = run.host.lastState();
    assert.equal(state.conversationId, id);
    assert.equal(state.turns.length, 2, "the conversation stays whole");
    assert.equal(
      state.notice,
      describeCheckpointNote({
        kind: "rewind",
        back: ["src/main.py"],
        removed: [STUB_SECRET_FILE],
        changed: [],
        missing: [],
      }),
    );
    const calls = (assistantView(state, 1).steps ?? []).flatMap((round) => round.calls);
    assert.deepEqual(
      calls.map((call) => [call.note, call.undo]),
      [
        [calls[0]?.note, undefined],
        [TOOL_NOTES.undone, undefined],
        [TOOL_NOTES.undone, undefined],
      ],
    );
    assert.deepEqual(assistantView(state, 1).checkpointNotes, [state.notice]);
    assert.equal(userView(state, 0).menu?.code, undefined, "nothing left to rewind");
    const turn = run.session.conversation.turns[1];
    assert.ok(turn?.role === "assistant");
    assert.match(turn.steps?.[1]?.calls[0]?.result ?? "", new RegExp(`${UNDONE_RESULT}$`));
    assert.match(logText(run.host), /call=rewind ms=\d+ files=2 skipped=0 missing=0 action=rewind/);
    // The model's next request says what is true of the files, before the message.
    await run.session.receive({ type: "send", text: "[stub:text] and now?" });
    const content = lastUserContent(run.bodies[run.bodies.length - 1]);
    assert.ok(content.startsWith("[The user put the code back"), content);
    assert.ok(content.includes("src/main.py") && content.includes(STUB_SECRET_FILE));
    assert.ok(content.endsWith("[stub:text] and now?"));
  });

  it("works after a reload, from the saved checkpoints", async () => {
    const run = await setup();
    await sendModes(run);
    const again = await reload(run);
    assert.equal(userView(again.host.lastState(), 0).menu?.code, true);
    await again.session.receive({ type: "checkpoint", turn: 0, action: "rewind" });
    assert.equal(await fs.readFile(run.file, "utf8"), run.original);
    await assert.rejects(fs.stat(path.join(run.project, STUB_SECRET_FILE)));
  });

  it("leaves a file the user changed since, says so, and changes nothing in it", async () => {
    const run = await setup();
    await sendModes(run);
    await fs.appendFile(run.file, "# changed by the user\n");
    const changed = await fs.readFile(run.file, "utf8");
    await run.session.receive({ type: "checkpoint", turn: 0, action: "rewind" });
    assert.equal(await fs.readFile(run.file, "utf8"), changed);
    await assert.rejects(fs.stat(path.join(run.project, STUB_SECRET_FILE)));
    const notice = run.host.lastState().notice ?? "";
    assert.match(notice, /1 file was left as it is because it changed since: src\/main\.py\./);
    assert.match(logText(run.host), /files=1 skipped=1 missing=0/);
    await run.session.receive({ type: "send", text: "[stub:text] next" });
    assert.match(
      lastUserContent(run.bodies[run.bodies.length - 1]),
      /left as they are, because they changed since: src\/main\.py/,
    );
  });

  it("counts a file the editor's own Undo already put back as put back", async () => {
    const run = await setup();
    await sendModes(run);
    await fs.writeFile(run.file, run.original);
    await run.session.receive({ type: "checkpoint", turn: 0, action: "rewind" });
    assert.match(
      run.host.lastState().notice ?? "",
      /^Code rewound to here: 1 file back as they were, 1 file removed\.$/,
    );
  });

  it("says when nothing of an edit was kept, and never does less silently", async () => {
    const run = await setup();
    await sendModes(run);
    await run.session.flush();
    await run.store.idle();
    await fs.rm(path.join(run.storeRoot, `${run.session.conversation.id}.checkpoints.json`));
    const again = await reload(run);
    const before = await fs.readFile(run.file, "utf8");
    await again.session.receive({ type: "checkpoint", turn: 0, action: "rewind" });
    assert.equal(await fs.readFile(run.file, "utf8"), before, "nothing to put it back with");
    const notice = again.host.lastState().notice ?? "";
    assert.match(notice, /2 changes could not be put back, because nothing of them was kept/);
    assert.match(logText(again.host), /files=0 skipped=0 missing=2/);
  });

  it("puts two messages' edits of one file back in order", async () => {
    const run = await setup();
    await run.session.receive({ type: "send", text: EDIT_MESSAGE });
    const afterFirst = await fs.readFile(run.file, "utf8");
    assert.ok(afterFirst.includes(STUB_EDIT_SUFFIX));
    await run.session.receive({ type: "send", text: EDIT_MESSAGE });
    assert.ok((await fs.readFile(run.file, "utf8")).includes(STUB_EDIT_SUFFIX + STUB_EDIT_SUFFIX));
    await run.session.receive({ type: "checkpoint", turn: 2, action: "rewind" });
    assert.equal(await fs.readFile(run.file, "utf8"), afterFirst, "back to after the first");
    await run.session.receive({ type: "checkpoint", turn: 0, action: "rewind" });
    assert.equal(await fs.readFile(run.file, "utf8"), run.original, "back to the start");
  });
});

describe("Fork conversation from here", () => {
  it("makes a second conversation that does not change the first, the message back in the input", async () => {
    const run = await setup();
    await run.session.receive({ type: "send", text: EDIT_MESSAGE });
    await run.session.receive({ type: "send", text: EDIT_MESSAGE.replace("once more", "twice") });
    const original = run.session.conversation.id;
    const fileBefore = await fs.readFile(run.file, "utf8");
    await run.session.receive({ type: "checkpoint", turn: 2, action: "fork" });
    assert.equal(await fs.readFile(run.file, "utf8"), fileBefore, "the code is kept");
    const state = run.host.lastState();
    assert.notEqual(state.conversationId, original);
    assert.equal(state.turns.length, 2);
    assert.equal(state.draft, EDIT_MESSAGE.replace("once more", "twice"));
    assert.equal(state.notice, CHECKPOINT_PANEL.forked);
    assert.equal(state.history.length, 2, "both are in the history");
    assert.ok(state.history.some((entry) => entry.title.startsWith(CHECKPOINT_PANEL.forkTitle)));
    assert.match(logText(run.host), /call=rewind ms=\d+ fork=1 action=fork/);
    // The fork's model learns that the file still holds the later change.
    await run.session.receive({ type: "send", text: "[stub:text] in the fork" });
    const content = lastUserContent(run.bodies[run.bodies.length - 1]);
    assert.match(
      content,
      /^\[The user took this conversation back.*still hold changes.*src\/main\.py/,
    );
    await run.session.flush();
    await run.store.idle();
    const first = await run.store.load(original);
    assert.ok(typeof first !== "string");
    assert.equal(first.turns.length, 4, "the original is as it was");
    assert.equal(
      first.turns.some((turn) => turn.text === "[stub:text] in the fork"),
      false,
    );
  });

  it("with the code rewound: the files back, the original told, a new conversation", async () => {
    const run = await setup();
    await run.session.receive({ type: "send", text: EDIT_MESSAGE });
    const afterFirst = await fs.readFile(run.file, "utf8");
    await run.session.receive({ type: "send", text: EDIT_MESSAGE });
    const original = run.session.conversation.id;
    await run.session.receive({ type: "checkpoint", turn: 2, action: "fork_rewind" });
    assert.equal(await fs.readFile(run.file, "utf8"), afterFirst);
    assert.notEqual(run.host.lastState().conversationId, original);
    await run.session.flush();
    await run.store.idle();
    const first = await run.store.load(original);
    assert.ok(typeof first !== "string");
    const answer = first.turns[3];
    assert.ok(answer?.role === "assistant");
    assert.equal(answer.notes?.[0]?.kind, "rewind");
    assert.deepEqual(answer.notes?.[0]?.back, ["src/main.py"]);
    assert.equal(answer.steps?.[1]?.calls[0]?.note, TOOL_NOTES.undone);
    assert.match(logText(run.host), /files=1 skipped=0 missing=0 fork=1 action=fork_rewind/);
  });
});

describe("Restore conversation", () => {
  it("cuts the conversation at the message, its text back in the input, the code kept", async () => {
    const run = await setup();
    await run.session.receive({ type: "send", text: EDIT_MESSAGE });
    await run.session.receive({ type: "send", text: EDIT_MESSAGE.replace("once more", "again") });
    const kept = await fs.readFile(run.file, "utf8");
    const id = run.session.conversation.id;
    await run.session.receive({ type: "checkpoint", turn: 2, action: "restore" });
    assert.equal(await fs.readFile(run.file, "utf8"), kept);
    const state = run.host.lastState();
    assert.equal(state.conversationId, id);
    assert.equal(state.turns.length, 2);
    assert.equal(state.draft, EDIT_MESSAGE.replace("once more", "again"));
    assert.equal(state.notice, CHECKPOINT_PANEL.restored);
    await run.session.flush();
    await run.store.idle();
    assert.deepEqual(
      (await run.store.loadCheckpoints(id)).map((edit) => edit.turn),
      [1],
      "the removed answer's checkpoints go with it",
    );
    await run.session.receive({ type: "send", text: "[stub:text] after the restore" });
    assert.match(
      lastUserContent(run.bodies[run.bodies.length - 1]),
      /still hold changes made after that point: src\/main\.py/,
    );
  });

  it("with the code: the files back as they were before the message, then the cut", async () => {
    const run = await setup();
    await run.session.receive({ type: "send", text: EDIT_MESSAGE });
    const afterFirst = await fs.readFile(run.file, "utf8");
    await run.session.receive({ type: "send", text: EDIT_MESSAGE });
    await run.session.receive({ type: "checkpoint", turn: 2, action: "restore_rewind" });
    assert.equal(await fs.readFile(run.file, "utf8"), afterFirst);
    const state = run.host.lastState();
    assert.equal(state.turns.length, 2);
    assert.match(
      state.notice ?? "",
      /^Code rewound to here: 1 file back as they were\. The conversation is back/,
    );
    assert.deepEqual(assistantView(state, 1).checkpointNotes?.length, 1);
    await run.session.receive({ type: "send", text: "[stub:text] fresh start" });
    assert.match(
      lastUserContent(run.bodies[run.bodies.length - 1]),
      /^\[The user put the code back.*again as they were at that point: src\/main\.py/,
    );
  });
});

describe("Summarize up to here", () => {
  it("asks the model once, sends the summary in place of the earlier messages, and keeps them", async () => {
    const summaryText = "The user asked two questions about add().";
    const scripted: ChatSessionSend = (_options, body, handlers): Promise<ChatResult> => {
      handlers.onFirstEvent();
      const isSummary = body.tools === undefined && body.messages[0]?.role === "system";
      handlers.onText(isSummary ? summaryText : "fine");
      return Promise.resolve({ outcome: "complete", phase: "answering", durationMs: 1 });
    };
    const run = await setup(scripted);
    for (const text of ["one", "two", "three"]) {
      await run.session.receive({ type: "send", text });
    }
    assert.equal(userView(run.host.lastState(), 0).menu?.summarize, undefined, "nothing before it");
    assert.equal(userView(run.host.lastState(), 4).menu?.summarize, true);
    await run.session.receive({ type: "checkpoint", turn: 4, action: "summarize" });
    const state = run.host.lastState();
    assert.equal(userView(state, 4).summarized, true);
    assert.equal(userView(state, 4).menu?.summarize, undefined, "already summarized");
    assert.equal(state.turns.length, 6, "the messages stay in the panel");
    const summaryBodies = run.bodies.filter((body) => body.tools === undefined);
    assert.equal(summaryBodies.length, 1, "one request, with no tool");
    assert.ok(JSON.stringify(summaryBodies[0]).includes("User: two"));
    assert.equal(JSON.stringify(summaryBodies[0]).includes("User: three"), false);
    assert.match(logText(run.host), /call=rewind ms=\d+ action=summarize/);
    await run.session.receive({ type: "send", text: "four" });
    const body = run.bodies[run.bodies.length - 1];
    const contents = (body?.messages ?? []).map((message) => message.content);
    assert.ok(contents.includes(`${SUMMARY_LEAD}\n${summaryText}`));
    assert.equal(contents.includes("one"), false);
    assert.ok(contents.includes("three"));
    await run.session.flush();
    await run.store.idle();
    const saved = await run.store.load(run.session.conversation.id);
    assert.ok(typeof saved !== "string");
    assert.equal(saved.turns[0]?.text, "one", "the original messages are kept in the file");
  });
});

describe("the menu's states", () => {
  it("offers nothing while an answer is coming, and no code action without a change", async () => {
    const run = await setup();
    await run.session.receive({ type: "send", text: "[stub:text] hello" });
    assert.deepEqual(userView(run.host.lastState(), 0).menu, {});
    const sending = run.session.receive({ type: "send", text: "[stub:long] tell me" });
    await until(() => run.host.lastState().phase !== "idle");
    assert.equal(userView(run.host.lastState(), 0).menu, undefined);
    await run.session.receive({ type: "checkpoint", turn: 0, action: "restore" });
    assert.equal(run.session.conversation.turns.length, 4, "nothing done while it runs");
    run.session.stop();
    await sending;
    await run.session.receive({ type: "checkpoint", turn: 0, action: "rewind" });
    assert.equal(run.host.lastState().notice, CHECKPOINT_PANEL.noCodeReason);
    await run.session.receive({ type: "checkpoint", turn: 1, action: "fork" });
    assert.equal(run.host.lastState().turns.length, 4, "an answer has no menu");
  });
});

describe("the privacy of going back", () => {
  it("writes no file text, path or message in the log, and no file text in any state", async () => {
    const run = await setup();
    await sendModes(run);
    await run.session.receive({ type: "checkpoint", turn: 0, action: "fork_rewind" });
    const log = logText(run.host);
    for (const forbidden of [
      SECRET,
      "main.py",
      STUB_SECRET_FILE,
      STUB_SECRET_TEXT.trim(),
      "change it",
    ]) {
      assert.equal(log.includes(forbidden), false, forbidden);
    }
    assert.equal(JSON.stringify(run.host.posted).includes(SECRET), false);
  });
});

// The webview.

function viewState(overrides: Partial<ViewState> = {}): ViewState {
  return {
    conversationId: "mi9xk2ab-0123abcd",
    turns: [],
    phase: "idle",
    since: undefined,
    models: ["m"],
    model: "m",
    history: [],
    notice: undefined,
    draft: undefined,
    ...overrides,
  };
}

function start(): FakeWindow {
  const page = fakeWindow();
  vm.runInNewContext(readText("media/panel.js"), page.sandbox);
  page.receive({ type: "labels", labels: labels(), maxChars: 1000, tooLong: "too long" });
  return page;
}

function one(page: FakeWindow, className: string): FakeElement {
  const found = page.app.byClass(className);
  assert.equal(found.length, 1, className);
  return found[0] as FakeElement;
}

function sent(page: FakeWindow): unknown[] {
  return page.posted.filter(
    (message) =>
      (message as { type: string }).type !== "ready" &&
      (message as { type: string }).type !== "draft",
  );
}

const ANSWER: ViewTurn = {
  role: "assistant",
  model: "m",
  blocks: [],
  pending: false,
  note: "none",
  failure: undefined,
};

function conversationState(menu: { code?: true; summarize?: true } | undefined): ViewState {
  const user: ViewTurn = { role: "user", text: "q", ...(menu === undefined ? {} : { menu }) };
  return viewState({ turns: [user, ANSWER] });
}

describe("the webview's button and menu on a message", () => {
  it("puts the button last in the message, and opens the six actions with their lines", () => {
    const page = start();
    page.receive({ type: "state", state: conversationState({ code: true }) });
    const userNode = page.app.byClass("user")[0] as FakeElement;
    const button = one(page, "message-actions");
    assert.equal(userNode.children[userNode.children.length - 1], button);
    assert.equal(button.getAttribute("aria-label"), CHECKPOINT_PANEL.messageActions);
    assert.equal(button.getAttribute("aria-haspopup"), "menu");
    button.dispatch("click");
    assert.equal(button.getAttribute("aria-expanded"), "true");
    const items = page.app.byClass("message-menu-item");
    assert.deepEqual(
      items.map((item) => item.getAttribute("data-action")),
      [...CHECKPOINT_ACTIONS],
    );
    assert.deepEqual(
      page.app.byClass("message-menu-name").map((name) => name.textContent),
      [
        CHECKPOINT_PANEL.actionFork,
        CHECKPOINT_PANEL.actionRewind,
        CHECKPOINT_PANEL.actionForkRewind,
        CHECKPOINT_PANEL.actionRestore,
        CHECKPOINT_PANEL.actionRestoreRewind,
        CHECKPOINT_PANEL.actionSummarize,
      ],
    );
    assert.equal(page.app.byClass("message-menu-separator").length, 1);
    assert.equal(items[0]?.focused, true, "the first action has the focus");
    // Summarize is not offered here, and says why; the others are.
    assert.equal(items[5]?.getAttribute("aria-disabled"), "true");
    assert.equal(
      page.app.byClass("message-menu-line")[5]?.textContent,
      CHECKPOINT_PANEL.noSummaryReason,
    );
    items[5]?.dispatch("click");
    assert.deepEqual(sent(page), []);
    items[1]?.dispatch("click");
    assert.deepEqual(sent(page), [{ type: "checkpoint", turn: 0, action: "rewind" }]);
    assert.equal(page.app.byClass("message-menu").length, 0, "closed after a choice");
  });

  it("moves with the arrows, closes with Escape and gives the focus back to the button", () => {
    const page = start();
    page.receive({ type: "state", state: conversationState({}) });
    const button = one(page, "message-actions");
    button.dispatch("click");
    const items = page.app.byClass("message-menu-item");
    items[0]?.dispatch("keydown", { key: "ArrowDown", target: items[0] });
    assert.equal(items[1]?.focused, true);
    items[1]?.dispatch("keydown", { key: "ArrowUp", target: items[1] });
    assert.equal(items[0]?.focused, true);
    items[0]?.dispatch("keydown", { key: "Escape" });
    assert.equal(page.app.byClass("message-menu").length, 0);
    assert.equal(one(page, "message-actions").focused, true);
  });

  it("says why every action waits while an answer is coming, and why a code action is off", () => {
    const page = start();
    page.receive({
      type: "state",
      state: viewState({ ...conversationState(undefined), phase: "reading" }),
    });
    one(page, "message-actions").dispatch("click");
    const lines = page.app.byClass("message-menu-line").map((line) => line.textContent);
    assert.deepEqual(lines, Array(6).fill(CHECKPOINT_PANEL.busyReason));
    page.app.byClass("message-menu-item")[0]?.dispatch("click");
    assert.deepEqual(sent(page), []);
    const idle = start();
    idle.receive({ type: "state", state: conversationState({}) });
    one(idle, "message-actions").dispatch("click");
    const off = idle.app.byClass("message-menu-line").map((line) => line.textContent);
    assert.deepEqual(
      [off[1], off[2], off[4]],
      [CHECKPOINT_PANEL.noCodeReason, CHECKPOINT_PANEL.noCodeReason, CHECKPOINT_PANEL.noCodeReason],
    );
    assert.equal(off[0], CHECKPOINT_PANEL.actionForkLine);
    assert.equal(off[3], CHECKPOINT_PANEL.actionRestoreLine);
  });

  it("stays open across a redraw, and draws the summary's marker and the notes", () => {
    const page = start();
    page.receive({ type: "state", state: conversationState({}) });
    one(page, "message-actions").dispatch("click");
    page.receive({ type: "state", state: conversationState({}) });
    assert.equal(page.app.byClass("message-menu").length, 1);
    const marked = viewState({
      turns: [
        { role: "user", text: "a" },
        { ...ANSWER, checkpointNotes: ["Code rewound to here: 1 file back as they were."] },
        { role: "user", text: "b", summarized: true },
        ANSWER,
      ],
    });
    page.receive({ type: "state", state: marked });
    assert.equal(one(page, "summarized-mark").textContent, CHECKPOINT_PANEL.summarized);
    assert.equal(
      one(page, "checkpoint-note").textContent,
      "Code rewound to here: 1 file back as they were.",
    );
    const turns = one(page, "turns").children as FakeElement[];
    assert.deepEqual(
      turns.map((node) => node.className),
      ["turn user", "turn assistant", "summarized-mark", "turn user", "turn assistant"],
    );
  });
});
