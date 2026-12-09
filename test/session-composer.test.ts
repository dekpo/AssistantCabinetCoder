/**
 * Lot P4d (D-068): the composer's behaviour in the session, against the stub: the queue of the
 * messages typed while an answer runs (sent at its end, joined between two steps of the agent,
 * Remove, Edit, Send now, Stop, kept unsent across a reload), the message held before sending
 * when it is too long for the window, the whole text given back, the invisible characters, the
 * badge of a hidden panel, and Focus Input. Never a text in the log.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { JOINED_LEAD, newConversation } from "../src/conversation";
import { formatCallLine, type CallRecord } from "../src/log";
import { COMPOSER_PANEL } from "../src/messages";
import type { HostMessage, ViewState, ViewTurn } from "../src/protocol";
import {
  ChatSession,
  type SessionHost,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import type { EditDecision, EditProposal } from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { startStub, type ChatEvent, type Stub } from "./stub-gateway/stub";

let parent: string;
let stub: Stub;
const events: ChatEvent[] = [];
const SECRET = "QUEUED-TEXT-SECRET-41c9";

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-composer-")));
  stub = await startStub({
    longChunkMs: 10,
    longChunks: 60,
    loopStepMs: 30,
    onChat: (event) => events.push(event),
  });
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
  constructor(private readonly root: string) {}

  availability(): ToolsAvailability {
    return "on";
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
    await fs.writeFile(proposal.absolute, proposal.after);
    return "applied";
  }
}

class Host implements SessionHost {
  readonly posted: HostMessage[] = [];
  readonly logs: CallRecord[] = [];
  readonly badges: (string | undefined)[] = [];
  readonly store: ConversationStore;
  readonly workspace?: SessionWorkspace;
  escape: boolean | undefined;
  now = 1_700_000_000_000;
  resolution: SessionResolution;

  constructor(store: FileStore, workspace: SessionWorkspace | undefined) {
    this.store = store;
    if (workspace !== undefined) {
      this.workspace = workspace;
    }
    this.resolution = { ok: true, options: { baseUrl: stub.url, timeoutSeconds: 10 } };
  }

  resolve(): Promise<SessionResolution> {
    return Promise.resolve(this.resolution);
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

  badge(tooltip: string | undefined): void {
    this.badges.push(tooltip);
  }

  escapeStops(): boolean | undefined {
    return this.escape;
  }

  lastState(): ViewState {
    const states = this.posted.filter((message) => message.type === "state");
    const last = states[states.length - 1];
    assert.ok(last !== undefined && last.type === "state");
    return last.state;
  }

  lines(): string {
    return this.logs.map((record) => formatCallLine(record, new Date(0))).join("\n");
  }
}

let counter = 0;

interface Setup {
  host: Host;
  session: ChatSession;
  project: string;
  store: FileStore;
}

async function setup(
  options: { agent?: boolean; store?: FileStore; ready?: boolean } = {},
): Promise<Setup> {
  counter += 1;
  const project = path.join(parent, `project-${counter}`);
  await fs.mkdir(path.join(project, "src"), { recursive: true });
  await fs.writeFile(path.join(project, "src", "main.py"), "def add(a, b):\n    return a + b\n");
  const store = options.store ?? new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  const host = new Host(store, options.agent === true ? new FakeWorkspace(project) : undefined);
  const session = new ChatSession(host, { answerUpdateMs: 5, saveEveryMs: 20 });
  sessions.push(session);
  if (options.ready !== false) {
    await session.receive({ type: "ready" });
  }
  return { host, session, project, store };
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

function assistant(turn: ViewTurn | undefined): Extract<ViewTurn, { role: "assistant" }> {
  assert.ok(turn !== undefined && turn.role === "assistant");
  return turn;
}

function startsSince(mark: number): ChatEvent[] {
  return events.slice(mark).filter((event) => event.phase === "start");
}

function userTexts(session: ChatSession): string[] {
  return session.conversation.turns.filter((turn) => turn.role === "user").map((turn) => turn.text);
}

describe("the queue of messages typed while an answer runs (plain chat)", () => {
  it("sends a message queued while idle at once, as a send", async () => {
    const { session } = await setup();
    await session.receive({ type: "queue", text: "hello" });
    await session.flush();
    assert.deepEqual(userTexts(session), ["hello"]);
    assert.equal(session.conversation.queued, undefined);
  });

  it("shows the queue, and sends it as one message when the answer ends", async () => {
    const { host, session } = await setup();
    const mark = events.length;
    const sending = session.receive({ type: "send", text: "[stub:long]" });
    await until(() => session.busy && host.posted.some((m) => m.type === "answer"));
    await session.receive({ type: "queue", text: `first ${SECRET}` });
    await session.receive({ type: "queue", text: "second" });
    assert.deepEqual(host.lastState().queue, [`first ${SECRET}`, "second"]);
    await sending;
    await until(() => !session.busy && session.conversation.turns.length === 4);
    assert.deepEqual(userTexts(session), ["[stub:long]", `first ${SECRET}\n\nsecond`]);
    assert.equal(startsSince(mark).length, 2);
    assert.equal(host.lastState().queue, undefined);
    assert.match(host.lines(), /call=queue ms=0 queued=1/);
    assert.match(host.lines(), /call=queue ms=0 queued=2/);
    assert.equal(host.lines().includes(SECRET), false);
  });

  it("Remove takes a message out; Edit puts it back after the draft", async () => {
    const { host, session } = await setup();
    const sending = session.receive({ type: "send", text: "[stub:long]" });
    await until(() => session.busy && host.posted.some((m) => m.type === "answer"));
    await session.receive({ type: "queue", text: "one" });
    await session.receive({ type: "queue", text: "two" });
    await session.receive({ type: "queue", text: "three" });
    await session.receive({ type: "queueRemove", index: 0 });
    assert.deepEqual(host.lastState().queue, ["two", "three"]);
    await session.receive({ type: "draft", text: "typing" });
    await session.receive({ type: "queueEdit", index: 1 });
    const state = host.lastState();
    assert.deepEqual(state.queue, ["two"]);
    assert.equal(state.draft, "typing\n\nthree");
    // An index past the end changes nothing.
    await session.receive({ type: "queueRemove", index: 5 });
    assert.deepEqual(host.lastState().queue, ["two"]);
    await session.receive({ type: "queueRemove", index: 0 });
    session.stop();
    await sending;
    await session.flush();
    assert.deepEqual(userTexts(session), ["[stub:long]"], "nothing left to send");
  });

  it("Stop ends the answer and sends the queue at once", async () => {
    const { host, session } = await setup();
    const sending = session.receive({ type: "send", text: "[stub:long]" });
    await until(() => session.busy && host.posted.some((m) => m.type === "answer"));
    await session.receive({ type: "queue", text: "after the stop" });
    await session.receive({ type: "stop" });
    await sending;
    await until(() => !session.busy && session.conversation.turns.length === 4);
    const first = session.conversation.turns[1];
    assert.ok(first?.role === "assistant" && first.state === "stopped");
    assert.deepEqual(userTexts(session), ["[stub:long]", "after the stop"]);
  });

  it("Send now stops an answer that is only writing and sends the queue", async () => {
    const { host, session } = await setup();
    const sending = session.receive({ type: "send", text: "[stub:long]" });
    await until(() => session.busy && host.posted.some((m) => m.type === "answer"));
    await session.receive({ type: "queue", text: "now please" });
    await session.receive({ type: "queueSendNow" });
    await sending;
    await until(() => !session.busy && session.conversation.turns.length === 4);
    const first = session.conversation.turns[1];
    assert.ok(first?.role === "assistant" && first.state === "stopped");
    assert.deepEqual(userTexts(session), ["[stub:long]", "now please"]);
  });

  it("refuses a 21st message with a sentence, and keeps it in the composer", async () => {
    const { host, session } = await setup();
    const sending = session.receive({ type: "send", text: "[stub:long]" });
    await until(() => session.busy && host.posted.some((m) => m.type === "answer"));
    for (let index = 0; index < 20; index += 1) {
      await session.receive({ type: "queue", text: `message ${index}` });
    }
    await session.receive({ type: "queue", text: "one too many" });
    const state = host.lastState();
    assert.equal(state.queue?.length, 20);
    assert.equal(state.notice, COMPOSER_PANEL.queueFull);
    assert.equal(state.draft, "one too many");
    for (let index = 0; index < 20; index += 1) {
      await session.receive({ type: "queueRemove", index: 0 });
    }
    session.stop();
    await sending;
  });

  it("comes back unsent after a reload, and Send now sends it", async () => {
    const root = path.join(parent, `store-reload-${(counter += 1)}`);
    const store = new FileStore(root);
    stores.push(store);
    const conversation = newConversation(
      newConversationId(1_700_000_000_000),
      1_700_000_000_000,
      undefined,
    );
    conversation.queued = [{ text: "waiting since yesterday", at: 1_700_000_000_001 }];
    await store.save(conversation);
    const { host, session } = await setup({ store });
    const mark = events.length;
    await session.receive({ type: "openConversation", id: conversation.id });
    assert.deepEqual(host.lastState().queue, ["waiting since yesterday"]);
    await session.flush();
    assert.equal(startsSince(mark).length, 0, "nothing goes by itself");
    await session.receive({ type: "queueSendNow" });
    await session.flush();
    assert.deepEqual(userTexts(session), ["waiting since yesterday"]);
    assert.equal(session.conversation.queued, undefined);
  });
});

describe("a message queued while the agent works (Lot P4d, the reference's rule)", () => {
  it("joins the answer after the current tools, in the same turn", async () => {
    const { host, session } = await setup({ agent: true });
    const mark = events.length;
    const sending = session.receive({ type: "send", text: "[stub:agent-edit:src/main.py] edit" });
    await until(() => host.lastState().phase === "approval");
    await session.receive({ type: "queue", text: `also ${SECRET}` });
    await session.receive({ type: "acceptEdit" });
    await sending;
    await session.flush();
    // One user message: the queued one went inside the answer, after the edit's result.
    assert.deepEqual(userTexts(session), ["[stub:agent-edit:src/main.py] edit"]);
    const answer = session.conversation.turns[1];
    assert.ok(answer?.role === "assistant");
    assert.equal(
      (answer.steps ?? []).filter((round) => round.joined === `also ${SECRET}`).length,
      1,
    );
    const joinedRequest = startsSince(mark).find((event) =>
      (event.lastUserText ?? "").includes(SECRET),
    );
    assert.ok(joinedRequest !== undefined, "a request carried the queued text");
    assert.ok((joinedRequest.lastUserText ?? "").startsWith(JOINED_LEAD));
    const view = assistant(host.lastState().turns[1]);
    assert.ok((view.steps ?? []).some((round) => round.joined === `also ${SECRET}`));
    assert.equal(host.lastState().queue, undefined);
    assert.match(host.lines(), /call=queue ms=0 joined=1/);
    assert.equal(host.lines().includes(SECRET), false);
  });

  it("a queued message with an @ reference waits for the end of the answer", async () => {
    const { host, session } = await setup({ agent: true });
    const sending = session.receive({ type: "send", text: "[stub:agent-edit:src/main.py] edit" });
    await until(() => host.lastState().phase === "approval");
    await session.receive({ type: "queue", text: "look at @src/main.py" });
    await session.receive({ type: "acceptEdit" });
    await sending;
    await until(() => !session.busy && userTexts(session).length === 2);
    await session.flush();
    assert.deepEqual(userTexts(session), [
      "[stub:agent-edit:src/main.py] edit",
      "look at @src/main.py",
    ]);
    const answer = session.conversation.turns[1];
    assert.ok(answer?.role === "assistant");
    assert.ok((answer.steps ?? []).every((round) => round.joined === undefined));
  });
});

describe("a message too long for the window (Lot P4d)", () => {
  it("is held in the composer with figures, on the plain chat too; Send anyway sends it", async () => {
    const { host, session } = await setup();
    const huge = `${"x".repeat(200_000)} ${SECRET}`;
    const mark = events.length;
    await session.receive({ type: "send", text: huge });
    assert.equal(startsSince(mark).length, 0);
    assert.equal(session.conversation.turns.length, 0);
    const state = host.lastState();
    assert.equal(state.draft, huge);
    assert.match(state.held ?? "", /^Not sent: /);
    assert.equal(host.lines().includes(SECRET), false);
    // Typing changes the message: the line goes.
    await session.receive({ type: "draft", text: "short" });
    assert.equal(host.lastState().held, undefined);
    await session.receive({ type: "draft", text: huge });
    await session.receive({ type: "send", text: huge, force: true });
    await session.flush();
    assert.equal(startsSince(mark).length, 1, "Send anyway went past the check");
  });

  it("a held queued message comes back after the user's draft", async () => {
    const { host, session } = await setup();
    const sending = session.receive({ type: "send", text: "[stub:long]" });
    await until(() => session.busy && host.posted.some((m) => m.type === "answer"));
    const huge = "y".repeat(200_000);
    await session.receive({ type: "queue", text: huge });
    await session.receive({ type: "draft", text: "mine" });
    await sending;
    await until(() => !session.busy && host.lastState().held !== undefined);
    assert.equal(host.lastState().draft, `mine\n\n${huge}`);
    assert.deepEqual(userTexts(session), ["[stub:long]"]);
    assert.match(host.lines(), /call=held ms=0 queued=1 chars=\d+ limit=\d+/);
  });
});

describe("the whole text back (Lot P4d)", () => {
  it("is offered under an answer whose reference did not reach the model whole", async () => {
    const { host, session, project } = await setup({ agent: true });
    await fs.writeFile(path.join(project, "src", "big.ts"), "// line\n".repeat(30_000));
    const text = "what is in @src/big.ts";
    await session.receive({ type: "send", text });
    await session.flush();
    const view = assistant(host.lastState().turns[1]);
    assert.deepEqual(view.textBack, { line: COMPOSER_PANEL.notWhole(1), turn: 0 });
    await session.receive({ type: "draft", text: "" });
    await session.receive({ type: "textBack", turn: 0 });
    assert.equal(host.lastState().draft, text);
    assert.match(host.lines(), /call=text_back ms=0 insert=1/);
  });

  it("is not offered when everything reached the model", async () => {
    const { host, session } = await setup({ agent: true });
    await session.receive({ type: "send", text: "what is in @src/main.py" });
    await session.flush();
    assert.equal(assistant(host.lastState().turns[1]).textBack, undefined);
  });
});

describe("the composer's small rules (Lot P4d)", () => {
  it("takes invisible characters out of what is sent, and keeps the zero width joiner", async () => {
    const { session } = await setup();
    const zws = String.fromCharCode(0x200b);
    const bom = String.fromCharCode(0xfeff);
    const zwj = String.fromCharCode(0x200d);
    await session.receive({ type: "send", text: `he${zws}llo${bom} a${zwj}b` });
    await session.flush();
    assert.deepEqual(userTexts(session), [`hello a${zwj}b`]);
  });

  it("a message of invisible characters only is not sent", async () => {
    const { session } = await setup();
    await session.receive({ type: "send", text: String.fromCharCode(0x200b, 0x2060) });
    await session.flush();
    assert.equal(session.conversation.turns.length, 0);
  });

  it("signs the panel's icon when an answer ends while it is hidden, and clears it when shown", async () => {
    const { host, session } = await setup();
    session.viewHidden();
    await session.receive({ type: "send", text: "hello" });
    await session.flush();
    assert.deepEqual(host.badges, [COMPOSER_PANEL.badge]);
    await session.receive({ type: "ready" });
    assert.deepEqual(host.badges, [COMPOSER_PANEL.badge, undefined]);
  });

  it("no sign while the panel is shown", async () => {
    const { host, session } = await setup();
    await session.receive({ type: "send", text: "hello" });
    await session.flush();
    assert.deepEqual(host.badges, []);
  });

  it("signs a change that waits for a decision while the panel is hidden", async () => {
    const { host, session } = await setup({ agent: true });
    session.viewHidden();
    const sending = session.receive({ type: "send", text: "[stub:agent-edit:src/main.py] edit" });
    await until(() => host.badges.length > 0);
    assert.equal(host.badges[0], COMPOSER_PANEL.badgeWaiting);
    await session.receive({ type: "ready" });
    await session.receive({ type: "acceptEdit" });
    await sending;
  });

  it("says when Escape must not stop, from the setting", async () => {
    const { host, session } = await setup();
    assert.equal(host.lastState().escapeStops, undefined);
    host.escape = false;
    await session.receive({ type: "draft", text: "x" });
    await session.receive({ type: "send", text: "x" });
    await session.flush();
    assert.equal(host.lastState().escapeStops, false);
  });

  it("Focus Input focuses the composer at once, or when the view is ready", async () => {
    const shown = await setup();
    shown.session.focusInput();
    assert.ok(shown.host.posted.some((message) => message.type === "focus"));
    const hidden = await setup({ ready: false });
    hidden.session.focusInput();
    assert.equal(
      hidden.host.posted.some((message) => message.type === "focus"),
      false,
    );
    await hidden.session.receive({ type: "ready" });
    assert.ok(hidden.host.posted.some((message) => message.type === "focus"));
  });

  it("the new conversation's key opens a new conversation, never while an answer runs", async () => {
    const { host, session } = await setup();
    await session.receive({ type: "send", text: "hello" });
    await session.flush();
    const first = session.conversation.id;
    const sending = session.receive({ type: "send", text: "[stub:long]" });
    await until(() => session.busy && host.posted.some((m) => m.type === "answer"));
    session.newConversationKey();
    assert.equal(session.conversation.id, first);
    session.stop();
    await sending;
    session.newConversationKey();
    assert.notEqual(session.conversation.id, first);
  });
});
