/**
 * Lot P5c (D-075): the review of an edit change by change in the panel, against the stub and a real
 * temporary project: what a partial acceptance writes and tells the model, a refusal of everything,
 * a text corrected in the diff, the clicks that must do nothing, Undo, Undo all and the rewind of a
 * partial edit, the list of the files the conversation changed, and the privacy of the log.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import type { FileChanges } from "../src/changes";
import { streamChat } from "../src/chat";
import type { ChatBody } from "../src/conversation";
import { formatCallLine, type CallRecord } from "../src/log";
import { CHANGE_PANEL, REVIEW_EDITOR, TOOL_NOTES, describeReview } from "../src/messages";
import { planUndo, type AppliedEdit } from "../src/modes";
import {
  parseWebviewMessage,
  type HostMessage,
  type ViewCall,
  type ViewReview,
  type ViewState,
} from "../src/protocol";
import {
  ChatSession,
  labels,
  type ReviewDesk,
  type SessionHost,
  type SessionResolution,
  type SessionWorkspace,
  type UndoOutcome,
} from "../src/session";
import { FileStore, newConversationId } from "../src/store";
import { runToolCall, type EditDecision, type EditProposal, type ToolDeps } from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { startStub, type Stub } from "./stub-gateway/stub";

const SECRET = "REVIEW-FILE-SECRET-93ab";
const ORIGINAL = `# ${SECRET}\nalpha = 1\nkeep one\nbeta = 2\nkeep two\ngamma = 3\nend\n`;
const ALL = ORIGINAL.replace("alpha = 1", "alpha = 10")
  .replace("beta = 2", "beta = 20")
  .replace("gamma = 3", "gamma = 30");
const WITHOUT_BETA = ALL.replace("beta = 20", "beta = 2");
const EDIT =
  "~ src/main.py | alpha = 1\\nkeep one\\nbeta = 2\\nkeep two\\ngamma = 3 | alpha = 10\\nkeep one\\nbeta = 20\\nkeep two\\ngamma = 30";
const MESSAGE = `[stub:agent-commands]\n< src/main.py\n${EDIT}`;

/** The editor's side, played on the disk; the diff is the desk it was given. */
class FakeWorkspace implements SessionWorkspace {
  readonly fs = nodeWorkspaceFs;
  desk: ReviewDesk | undefined;
  shown: (number | undefined)[] = [];
  updates = 0;
  views: FileChanges[][] = [];
  constructor(private readonly root: string) {}

  availability(): "on" {
    return "on";
  }

  roots(): string[] {
    return [this.root];
  }

  showProposal(_proposal: EditProposal, desk?: ReviewDesk, change?: number): Promise<void> {
    this.desk = desk;
    this.shown.push(change);
    return Promise.resolve();
  }

  updateProposal(): Promise<void> {
    this.updates += 1;
    return Promise.resolve();
  }

  showFiles(files: readonly FileChanges[]): Promise<void> {
    this.views.push([...files]);
    return Promise.resolve();
  }

  closeProposal(): Promise<void> {
    return Promise.resolve();
  }

  /** As the editor does it: the range replaced by the text, only in the very file it was made on. */
  async applyProposal(proposal: EditProposal): Promise<EditDecision> {
    const current = await fs.readFile(proposal.absolute, "utf8").catch(() => undefined);
    if ((current ?? "") !== proposal.before) {
      return "file_changed";
    }
    const text =
      proposal.before.slice(0, proposal.start) +
      proposal.newText +
      proposal.before.slice(proposal.end);
    assert.equal(text, proposal.after, "the range and the whole text say the same");
    await fs.writeFile(proposal.absolute, text);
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

let stub: Stub;
let parent: string;
const sessions: ChatSession[] = [];
const stores: FileStore[] = [];
let counter = 0;

before(async () => {
  stub = await startStub();
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "review-")));
});

after(async () => {
  for (const session of sessions) {
    // A test that failed may have left an edit waiting.
    await session.receive({ type: "stop" });
    await session.flush();
  }
  for (const store of stores) {
    await store.idle();
  }
  closeAgents();
  await stub.close();
  await fs.rm(parent, { recursive: true, force: true });
});

class Host implements SessionHost {
  readonly posted: HostMessage[] = [];
  readonly logs: CallRecord[] = [];
  readonly notes: string[] = [];
  now = 1_700_000_000_000;

  constructor(
    readonly store: FileStore,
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

  notify(_kind: string, text: string): void {
    this.notes.push(text);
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
  workspace: FakeWorkspace;
  project: string;
  storeRoot: string;
  file: string;
  bodies: ChatBody[];
}

async function open(project: string, storeRoot: string): Promise<Setup> {
  const store = new FileStore(storeRoot);
  stores.push(store);
  const workspace = new FakeWorkspace(project);
  const host = new Host(store, workspace);
  const bodies: ChatBody[] = [];
  const session = new ChatSession(host, {
    answerUpdateMs: 5,
    saveEveryMs: 20,
    send: (options, body, ...rest) => {
      bodies.push(JSON.parse(JSON.stringify(body)) as ChatBody);
      return streamChat(options, body, ...rest);
    },
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model: "cabinet-chat" });
  const file = path.join(project, "src", "main.py");
  return { host, session, workspace, project, storeRoot, file, bodies };
}

async function setup(text = ORIGINAL): Promise<Setup> {
  counter += 1;
  const project = path.join(parent, `project-${counter}`);
  await fs.mkdir(path.join(project, "src"), { recursive: true });
  await fs.writeFile(path.join(project, "src", "main.py"), text);
  return open(project, path.join(parent, `store-${counter}`));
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

function callsOf(state: ViewState): ViewCall[] {
  return state.turns.flatMap((turn) =>
    turn.role === "assistant" ? (turn.steps ?? []).flatMap((round) => round.calls) : [],
  );
}

function waiting(run: Setup): ViewCall | undefined {
  return callsOf(run.host.lastState()).find((call) => call.status === "awaiting");
}

function reviewOf(run: Setup): ViewReview {
  const review = waiting(run)?.review;
  assert.ok(review !== undefined);
  return review;
}

/** Sends a message whose edit waits, and gives the end of the whole request. */
async function ask(run: Setup, text = MESSAGE): Promise<{ done: Promise<void> }> {
  const done = run.session.receive({ type: "send", text });
  await until(() => waiting(run) !== undefined);
  return { done };
}

/** Accepts the edit that waits, and waits for the next one of the same request. */
async function acceptThenNext(run: Setup): Promise<void> {
  const { desk } = run.workspace;
  await run.session.receive({ type: "acceptEdit" });
  await until(() => run.workspace.desk !== desk && waiting(run) !== undefined);
}

async function click(
  run: Setup,
  type: "changeAccept" | "changeReject" | "changeShow",
  index: number,
): Promise<void> {
  const review = reviewOf(run);
  const change = review.changes[index];
  assert.ok(change !== undefined);
  await run.session.receive({ type, ask: review.ask, change: change.id });
}

const read = (run: Setup): Promise<string> => fs.readFile(run.file, "utf8");

/** The result of the last tool call, as the model's next request carries it. */
function told(run: Setup): string {
  const messages = run.bodies[run.bodies.length - 1]?.messages ?? [];
  const results = messages.filter((message) => message.role === "tool");
  const content = results[results.length - 1]?.content;
  assert.ok(typeof content === "string");
  return content;
}

const logText = (run: Setup): string =>
  run.host.logs.map((record) => formatCallLine(record, new Date(0))).join("\n");

describe("an edit that waits, change by change", () => {
  it("lists its changes with their places and counts, and never their text", async () => {
    const run = await setup();
    const { done } = await ask(run);
    const review = reviewOf(run);
    assert.equal(review.title, describeReview(3, 0));
    assert.deepEqual(
      review.changes.map((each) => [each.place, each.added, each.removed, each.state]),
      [
        ["Line 2", 1, 1, "open"],
        ["Line 4", 1, 1, "open"],
        ["Line 6", 1, 1, "open"],
      ],
    );
    assert.equal(JSON.stringify(run.host.posted).includes(SECRET), false);
    assert.equal(JSON.stringify(review).includes("alpha"), false);
    await run.session.receive({ type: "rejectEdit" });
    await done;
  });

  it("writes the changes kept, and tells the model which were refused and what the file reads", async () => {
    const run = await setup();
    const { done } = await ask(run);
    await click(run, "changeReject", 1);
    assert.equal(await read(run), ORIGINAL, "a choice writes nothing");
    assert.equal(reviewOf(run).title, describeReview(3, 1));
    assert.equal(run.workspace.updates, 1, "the diff follows");
    await click(run, "changeAccept", 0);
    assert.deepEqual(
      reviewOf(run).changes.map((each) => each.state),
      ["kept", "refused", "open"],
    );
    await run.session.receive({ type: "acceptEdit" });
    await done;
    assert.equal(await read(run), WITHOUT_BETA);
    const result = told(run);
    assert.match(result, /^The user accepted the edit in part: 2 of its 3 changes applied to /);
    assert.match(result, /Refused, line 4 still read:\nbeta = 2\n/);
    const call = callsOf(run.host.lastState())[1];
    assert.deepEqual([call?.status, call?.note], ["accepted", TOOL_NOTES.reviewed(2, 3, 0)]);
    assert.equal(call?.review, undefined, "nothing to choose once it is answered");
  });

  it("takes a refused change back", async () => {
    const run = await setup();
    const { done } = await ask(run);
    await click(run, "changeReject", 1);
    await click(run, "changeAccept", 1);
    await run.session.receive({ type: "acceptEdit" });
    await done;
    assert.equal(await read(run), ALL);
    assert.equal(told(run), "The user accepted the edit: it was applied to src/main.py.");
  });

  it("is a rejection when every change is refused", async () => {
    const run = await setup();
    const { done } = await ask(run);
    for (const index of [0, 1, 2]) {
      await click(run, "changeReject", index);
    }
    assert.equal(reviewOf(run).title, describeReview(3, 3));
    await run.session.receive({ type: "acceptEdit" });
    await done;
    assert.equal(await read(run), ORIGINAL);
    assert.equal(callsOf(run.host.lastState())[1]?.status, "rejected");
    assert.match(told(run), /^Rejected by the user: /);
    assert.equal(run.host.lastState().files, undefined);
  });

  it("accepted whole is the edit of before this lot: the same result, no count in the log", async () => {
    const run = await setup();
    const { done } = await ask(run);
    await run.session.receive({ type: "acceptEdit" });
    await done;
    assert.equal(await read(run), ALL);
    assert.equal(told(run), "The user accepted the edit: it was applied to src/main.py.");
    assert.equal(/ (changes|refused|corrected)=/.test(logText(run)), false);
  });

  it("with one change has no list: Accept and Reject alone", async () => {
    const run = await setup();
    const { done } = await ask(
      run,
      "[stub:agent-commands]\n< src/main.py\n~ src/main.py | beta = 2 | beta = 20",
    );
    assert.equal(waiting(run)?.review, undefined);
    await run.session.receive({ type: "acceptEdit" });
    await done;
    assert.equal(await read(run), ORIGINAL.replace("beta = 2", "beta = 20"));
  });

  it("shows one change in the diff, without choosing it", async () => {
    const run = await setup();
    const { done } = await ask(run);
    await click(run, "changeShow", 2);
    assert.equal(run.workspace.shown.at(-1), reviewOf(run).changes[2]?.id);
    assert.equal(reviewOf(run).changes[2]?.state, "open");
    await run.session.receive({ type: "rejectEdit" });
    await done;
  });

  it("does nothing for a click on another edit, or a gesture of the diff after the answer", async () => {
    const run = await setup();
    const { done } = await ask(run, `${MESSAGE}\n~ src/main.py | end | the end`);
    const first = reviewOf(run);
    const desk = run.workspace.desk;
    assert.ok(desk !== undefined);
    await run.session.receive({ type: "changeReject", ask: first.ask + 1, change: 1 });
    await run.session.receive({ type: "changeReject", ask: first.ask, change: 99 });
    assert.equal(reviewOf(run).title, describeReview(3, 0));
    await acceptThenNext(run);
    // The first edit is answered: its clicks, its bars, its typing and its save name nothing.
    await run.session.receive({ type: "changeReject", ask: first.ask, change: 1 });
    desk.decide(1, "refused");
    desk.typed("something else");
    desk.accept();
    desk.reject();
    assert.equal(await read(run), ALL);
    assert.equal(waiting(run)?.status, "awaiting", "the second still waits");
    await run.session.receive({ type: "rejectEdit" });
    await done;
    assert.equal(await read(run), ALL);
  });

  it("writes nothing when the file changed meanwhile, as a whole edit", async () => {
    const run = await setup();
    const { done } = await ask(run);
    await click(run, "changeReject", 0);
    await fs.writeFile(run.file, "changed elsewhere\n");
    await run.session.receive({ type: "acceptEdit" });
    await done;
    assert.equal(await read(run), "changed elsewhere\n");
    assert.match(told(run), /changed/);
  });
});

describe("a proposal corrected in the diff", () => {
  it("writes the user's text, and says which lines are theirs", async () => {
    const run = await setup();
    const { done } = await ask(run);
    const desk = run.workspace.desk;
    assert.ok(desk !== undefined);
    const mine = ALL.replace("beta = 20", "beta = 25");
    desk.typed(mine);
    const own = reviewOf(run).changes.find((each) => each.own === true);
    assert.deepEqual([own?.place, own?.state], ["Line 4", "open"]);
    desk.accept();
    await done;
    assert.equal(await read(run), mine);
    assert.match(told(run), /2 of its 3 changes applied to .*, 0 refused, 1 written by the user\./);
    assert.match(told(run), /Written by the user, line 4 now read:\nbeta = 25\n/);
    assert.equal(told(run).includes("refused change"), false, "nothing was refused");
    assert.equal(callsOf(run.host.lastState())[1]?.note, TOOL_NOTES.reviewed(2, 3, 1));
  });

  it("leaves the agent able to change the file again without reading it", async () => {
    const run = await setup();
    const { done } = await ask(run, `${MESSAGE}\n~ src/main.py | end | the end`);
    await click(run, "changeReject", 1);
    await acceptThenNext(run);
    assert.equal(waiting(run)?.risk, undefined);
    await run.session.receive({ type: "acceptEdit" });
    await done;
    assert.equal(await read(run), WITHOUT_BETA.replace("end\n", "the end\n"));
  });
});

describe("the line under the answer (Lot P6d)", () => {
  const lineOf = (run: Setup): string | undefined => {
    const last = run.host.lastState().turns.at(-1);
    return last?.role === "assistant" ? last.refusedEdits : undefined;
  };

  it("says a rejected edit, and one accepted in part, also after a reload", async () => {
    const run = await setup();
    const { done } = await ask(run, `${MESSAGE}\n~ src/main.py | end | the end`);
    await click(run, "changeReject", 1);
    await acceptThenNext(run);
    assert.equal(lineOf(run), undefined, "not before the answer ends");
    await run.session.receive({ type: "rejectEdit" });
    await done;
    assert.equal(lineOf(run), "1 edit rejected, 1 accepted in part");
    await run.session.flush();
    await (run.host.store as FileStore).idle();
    const again = await open(run.project, run.storeRoot);
    assert.equal(lineOf(again), "1 edit rejected, 1 accepted in part");
  });

  it("says nothing when every edit was accepted whole", async () => {
    const run = await setup();
    const { done } = await ask(run);
    await run.session.receive({ type: "acceptEdit" });
    await done;
    assert.equal(lineOf(run), undefined);
  });
});

describe("going back on an edit accepted in part", () => {
  async function partial(): Promise<Setup> {
    const run = await setup();
    const { done } = await ask(run);
    await click(run, "changeReject", 1);
    run.workspace.desk?.typed(WITHOUT_BETA.replace("gamma = 30", "gamma = 33"));
    await run.session.receive({ type: "acceptEdit" });
    await done;
    assert.equal(await read(run), WITHOUT_BETA.replace("gamma = 30", "gamma = 33"));
    return run;
  }

  it("Undo puts the very file back", async () => {
    const run = await partial();
    await run.session.receive({ type: "undoEdit", turn: 1, round: 1, call: 0 });
    assert.equal(await read(run), ORIGINAL);
  });

  it("Undo all puts it back too", async () => {
    const run = await setup();
    const { done } = await ask(run, `${MESSAGE}\n~ src/main.py | end | the end`);
    await click(run, "changeReject", 1);
    await acceptThenNext(run);
    await run.session.receive({ type: "acceptEdit" });
    await done;
    await run.session.receive({ type: "undoAll", turn: 1 });
    assert.equal(await read(run), ORIGINAL);
  });

  it("the rewind puts it back, also after a reload", async () => {
    const run = await partial();
    await run.session.flush();
    await (run.host.store as FileStore).idle();
    const again = await open(run.project, run.storeRoot);
    await again.session.receive({ type: "checkpoint", turn: 0, action: "rewind" });
    assert.equal(await read(again), ORIGINAL);
  });
});

describe("the files a conversation changed", () => {
  it("are listed with their counts, shown in the editor, and gone with an Undo", async () => {
    const run = await setup();
    const { done } = await ask(run);
    await click(run, "changeReject", 1);
    await run.session.receive({ type: "acceptEdit" });
    await done;
    await until(() => run.host.lastState().files !== undefined);
    assert.deepEqual(run.host.lastState().files, [
      { display: "src/main.py", added: 2, removed: 2 },
    ]);
    await run.session.receive({ type: "showChanges" });
    await run.session.receive({ type: "showFileChanges", file: 0 });
    assert.deepEqual(
      run.workspace.views.map((files) => files.map((file) => [file.absolute, file.before])),
      [[[run.file, ORIGINAL]], [[run.file, ORIGINAL]]],
    );
    await run.session.receive({ type: "undoEdit", turn: 1, round: 1, call: 0 });
    await until(() => run.host.lastState().files === undefined);
    await run.session.receive({ type: "showChanges" });
    assert.deepEqual(run.host.notes, [REVIEW_EDITOR.nothing]);
  });

  it("say when a file moved on, and leave with the conversation", async () => {
    const run = await setup();
    const { done } = await ask(run);
    await run.session.receive({ type: "acceptEdit" });
    await done;
    await until(() => run.host.lastState().files !== undefined);
    await fs.appendFile(run.file, "mine\n");
    await run.session.receive({ type: "showChanges" });
    assert.deepEqual(run.host.lastState().files, [
      { display: "src/main.py", added: 0, removed: 0, changed: true },
    ]);
    assert.equal(run.workspace.views.length, 0);
    const id = run.session.conversation.id;
    await run.session.receive({ type: "newConversation" });
    assert.equal(run.host.lastState().files, undefined);
    await run.session.receive({ type: "openConversation", id });
    await until(() => run.host.lastState().files !== undefined);
  });
});

describe("the messages, the labels and the log of a review", () => {
  it("accept the numbers alone", () => {
    for (const message of [
      { type: "changeAccept", ask: 1, change: 2 },
      { type: "changeReject", ask: 1, change: 2 },
      { type: "changeShow", ask: 1, change: 2 },
      { type: "showChanges" },
      { type: "showFileChanges", file: 0 },
    ]) {
      assert.deepEqual(parseWebviewMessage(message), message);
    }
    for (const message of [
      { type: "changeAccept", ask: 1 },
      { type: "changeAccept", ask: 0, change: 1 },
      { type: "changeReject", ask: 1, change: 1.5 },
      { type: "changeReject", ask: 1, change: 1, text: "x" },
      { type: "changeShow", ask: "1", change: 1 },
      { type: "showChanges", file: 0 },
      { type: "showFileChanges", file: -1 },
      { type: "showFileChanges", file: "src/main.py" },
    ]) {
      assert.equal(parseWebviewMessage(message), undefined, JSON.stringify(message));
    }
  });

  it("go to the webview with the others", () => {
    const sent = labels();
    for (const [key, value] of Object.entries(CHANGE_PANEL)) {
      assert.equal(sent[key], value);
    }
  });

  it("write counts only", async () => {
    const run = await setup();
    const { done } = await ask(run);
    await click(run, "changeReject", 1);
    run.workspace.desk?.typed(WITHOUT_BETA.replace("gamma = 30", "gamma = 33"));
    await run.session.receive({ type: "acceptEdit" });
    await done;
    const text = logText(run);
    assert.match(text, / changes=3 refused=1 corrected=1/);
    for (const forbidden of [SECRET, "main.py", "alpha", "gamma"]) {
      assert.equal(text.includes(forbidden), false, forbidden);
    }
  });
});

describe("an edit of a file whose lines end with CR LF", () => {
  it("is found, keeps the file's line ends, and can be undone", async () => {
    const original = ORIGINAL.replaceAll("\n", "\r\n");
    const run = await setup(original);
    const { done } = await ask(run);
    assert.equal(reviewOf(run).changes.length, 3);
    await click(run, "changeReject", 1);
    await run.session.receive({ type: "acceptEdit" });
    await done;
    assert.equal(await read(run), WITHOUT_BETA.replaceAll("\n", "\r\n"));
    await run.session.receive({ type: "undoEdit", turn: 1, round: 1, call: 0 });
    assert.equal(await read(run), original);
  });

  it("leaves a file of mixed line ends as the model wrote it", async () => {
    const run = await setup("one\r\ntwo\nthree\n");
    let seen: EditProposal | undefined;
    const deps: ToolDeps = {
      fs: nodeWorkspaceFs,
      roots: [run.project],
      proposeEdit: (proposal) => {
        seen = proposal;
        return Promise.resolve("rejected");
      },
    };
    await runToolCall(
      "propose_edit",
      JSON.stringify({ path: "src/main.py", old_text: "two\n", new_text: "2\n" }),
      deps,
    );
    assert.equal(seen?.after, "one\r\n2\nthree\n");
  });
});
