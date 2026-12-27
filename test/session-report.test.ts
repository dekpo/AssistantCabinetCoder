/**
 * Lot P8a (D-092): the panel says what was checked after an answer's last change, from the steps,
 * offers **Check now** when nothing was, tells the model nothing more (the measure of D-092), and
 * treats a tool call the engine lost as a failure of the engine (the server's section 13.3). A
 * scripted model and a played terminal, no editor and no network.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import type { ChatResult, streamChat } from "../src/chat";
import {
  RUN_COMMAND,
  type CommandEnd,
  type CommandRunner,
  type RunningCommand,
} from "../src/commands";
import type { ChatBody } from "../src/conversation";
import { formatCallLine, type CallRecord } from "../src/log";
import { FAILURE_MESSAGES } from "../src/messages";
import {
  parseWebviewMessage,
  type HostMessage,
  type ViewState,
  type ViewTurn,
} from "../src/protocol";
import {
  ChatSession,
  type SessionHost,
  type SessionOptions,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import type { EditDecision, EditProposal } from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { startStub, type Stub } from "./stub-gateway/stub";

let parent: string;
let stub: Stub;
const stores: FileStore[] = [];
const sessions: ChatSession[] = [];

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-report-")));
  stub = await startStub({});
});

after(async () => {
  sessions.forEach((session) => session.stop());
  await Promise.all(sessions.map((session) => session.flush()));
  await Promise.all(stores.map((store) => store.idle()));
  await stub.close();
  closeAgents();
  await fs.rm(parent, { recursive: true, force: true });
});

const lineOf = (record: CallRecord): string => formatCallLine(record, new Date(0));

/** A terminal that ends each command at once with the end the test gives. */
class Terminal implements CommandRunner {
  readonly starts: string[] = [];
  constructor(private readonly end: CommandEnd) {}
  available(): boolean {
    return true;
  }
  posixShell(): boolean {
    return true;
  }
  start(line: string, _folder: string, onOutput: (piece: string) => void): Promise<RunningCommand> {
    this.starts.push(line);
    onOutput("done\n");
    return Promise.resolve({ ended: Promise.resolve(this.end), stop: () => Promise.resolve(true) });
  }
}

class Project implements SessionWorkspace {
  readonly fs = nodeWorkspaceFs;
  readonly applied: string[] = [];
  constructor(
    readonly root: string,
    readonly commands: CommandRunner,
  ) {}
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
    this.applied.push(proposal.absolute);
    await fs.writeFile(proposal.absolute, proposal.after);
    return "applied";
  }
}

class Host implements SessionHost {
  readonly posted: HostMessage[] = [];
  readonly logs: CallRecord[] = [];
  now = 1_700_000_000_000;
  constructor(
    readonly store: ConversationStore,
    readonly workspace: Project,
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
  commandList(): unknown {
    return undefined;
  }
  saveCommandList(): void {
    // Not needed here.
  }
  state(): ViewState {
    const last = this.posted.filter((message) => message.type === "state").pop();
    assert.ok(last !== undefined && last.type === "state");
    return last.state;
  }
}

interface Call {
  name: string;
  args: Record<string, unknown>;
}
/** One step of the scripted model: calls, or a final text with its finish reason. */
type Step = Call[] | { text: string; finish?: string };

const run = (command: string): Call => ({ name: RUN_COMMAND, args: { command } });
const read = (file: string): Call => ({ name: "read_file", args: { path: file } });
const edit = (file: string, from: string, to: string): Call => ({
  name: "propose_edit",
  args: { path: file, old_text: from, new_text: to },
});
const DONE: Step = { text: "Done: the tests pass.", finish: "stop" };
/**
 * Lot M1 (D-137, the owner's go-ahead of 26 December 2026): an end that claims no check, where a
 * claimed test run that never happened would now be sent back once in Accept edits.
 */
const UNCLAIMED: Step = { text: "Done.", finish: "stop" };

function model(steps: Step[], bodies: ChatBody[]): NonNullable<SessionOptions["send"]> {
  let at = 0;
  return ((_options, body, handlers, _signal, log): Promise<ChatResult> => {
    bodies.push(JSON.parse(JSON.stringify(body)) as ChatBody);
    handlers.onFirstEvent();
    const step = steps[Math.min(at, steps.length - 1)] ?? DONE;
    at += 1;
    log({ call: "chat", durationMs: 1, status: 200 });
    if (!Array.isArray(step)) {
      handlers.onText(step.text);
      return Promise.resolve({
        outcome: "complete",
        phase: "answering",
        durationMs: 1,
        ...(step.finish === undefined ? {} : { finish: step.finish }),
      });
    }
    return Promise.resolve({
      outcome: "complete",
      phase: "answering",
      durationMs: 1,
      finish: "tool_calls",
      toolCalls: step.map((call, index) => ({
        id: `call_${at}_${index}`,
        name: call.name,
        arguments: JSON.stringify(call.args),
      })),
    });
  }) as typeof streamChat;
}

interface Setup {
  host: Host;
  session: ChatSession;
  terminal: Terminal;
  project: Project;
  bodies: ChatBody[];
  storeRoot: string;
}

let counter = 0;

async function setup(
  steps: Step[],
  options: { mode?: string; end?: CommandEnd } = {},
): Promise<Setup> {
  counter += 1;
  const root = path.join(parent, `project-${counter}`);
  await fs.mkdir(path.join(root, "src"), { recursive: true });
  await fs.writeFile(path.join(root, "package.json"), '{"scripts":{"test":"node --test"}}\n');
  await fs.writeFile(path.join(root, "src", "a.js"), "const a = 1;\n");
  await fs.writeFile(path.join(root, "src", "b.js"), "const b = 1;\n");
  const storeRoot = path.join(parent, `store-${counter}`);
  const store = new FileStore(storeRoot);
  stores.push(store);
  const terminal = new Terminal(options.end ?? { kind: "exit", code: 0 });
  const project = new Project(root, terminal);
  const host = new Host(store, project);
  const bodies: ChatBody[] = [];
  const session = new ChatSession(host, {
    answerUpdateMs: 5,
    saveEveryMs: 20,
    send: model(steps, bodies),
    pauses: { resendMs: 0, retryMs: [0, 0] },
    sleep: () => Promise.resolve(),
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model: "cabinet-chat" });
  await session.receive({ type: "selectMode", mode: options.mode ?? "edit" });
  return { host, session, terminal, project, bodies, storeRoot };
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

function answerOf(state: ViewState, index = -1): Extract<ViewTurn, { role: "assistant" }> {
  const turn = state.turns.at(index);
  assert.ok(turn?.role === "assistant");
  return turn;
}

/** Sends a message and clicks Run on every command card, as the user would. */
async function send(setup: Setup, text: string): Promise<void> {
  const sending = setup.session.receive({ type: "send", text });
  const answered = new Set<number>();
  let done = false;
  void sending.then(() => {
    done = true;
  });
  while (!done) {
    const turn = setup.host.state().turns.at(-1);
    const calls =
      turn?.role === "assistant" ? (turn.steps ?? []).flatMap((round) => round.calls) : [];
    const card = calls.find((call) => call.command?.state === "asking")?.command;
    if (card?.ask !== undefined && !answered.has(card.ask)) {
      answered.add(card.ask);
      await setup.session.receive({ type: "commandRun", ask: card.ask });
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  await sending;
}

const change = [[read("src/a.js")], [edit("src/a.js", "const a = 1;", "const a = 2;")]];

describe("the line under an answer that changed files", () => {
  it("says the tests passed after the last change, and offers nothing", async () => {
    const setup_ = await setup([...change, [run("npm test")], DONE]);
    await send(setup_, "change a");
    const check = answerOf(setup_.host.state()).check;
    assert.deepEqual(check, {
      line: "Tests passed after the last change: npm test (exit code 0).",
      verdict: "passed",
    });
  });

  it("says when the tests failed, with the exit code", async () => {
    const setup_ = await setup([...change, [run("npm test")], DONE], {
      end: { kind: "exit", code: 1 },
    });
    await send(setup_, "change a");
    assert.equal(
      answerOf(setup_.host.state()).check?.line,
      "Tests failed after the last change: npm test (exit code 1).",
    );
  });

  it("says not checked, whatever the model claims, and offers Check now on the last answer", async () => {
    const setup_ = await setup([...change, DONE]);
    await send(setup_, "change a");
    const check = answerOf(setup_.host.state()).check;
    assert.equal(
      check?.line,
      "Not checked: 1 file changed, and no test, build or lint ran after the last change.",
    );
    assert.equal(check?.verdict, "unchecked");
    assert.equal(check?.checkNow, true);
  });

  it("says checked too early when the code changed after the tests", async () => {
    const setup_ = await setup([
      ...change,
      [run("npm test")],
      [read("src/b.js")],
      [edit("src/b.js", "const b = 1;", "const b = 2;")],
      DONE,
    ]);
    await send(setup_, "change a and b");
    assert.equal(answerOf(setup_.host.state()).check?.verdict, "early");
    assert.equal(answerOf(setup_.host.state()).check?.checkNow, true);
  });

  it("draws no line under an answer that changed nothing", async () => {
    const setup_ = await setup([[run("npm test")], DONE]);
    await send(setup_, "run the tests");
    assert.equal(answerOf(setup_.host.state()).check, undefined);
  });

  it("puts no command or file name in the log", async () => {
    const setup_ = await setup([...change, DONE]);
    await send(setup_, "change a");
    const lines = setup_.host.logs.map(lineOf).join("\n");
    assert.equal(/a\.js|npm|Not checked/.test(lines), false);
  });
});

describe("Check now", () => {
  it("is a message of the page, parsed strictly", () => {
    assert.deepEqual(parseWebviewMessage({ type: "checkNow", turn: 3 }), {
      type: "checkNow",
      turn: 3,
    });
    assert.equal(parseWebviewMessage({ type: "checkNow", turn: 3, text: "x" }), undefined);
    assert.equal(parseWebviewMessage({ type: "checkNow", turn: -1 }), undefined);
  });

  it("sends /fix-tests with the project's test command as the user's message", async () => {
    const setup_ = await setup([...change, UNCLAIMED, [run("npm test")], DONE]);
    await send(setup_, "change a");
    const asked = setup_.bodies.length;
    const clicking = setup_.session.receive({ type: "checkNow", turn: 1 });
    await until(() => {
      const turn = setup_.host.state().turns.at(-1);
      const calls =
        turn?.role === "assistant" ? (turn.steps ?? []).flatMap((round) => round.calls) : [];
      return calls.some((call) => call.command?.state === "asking");
    });
    const card = answerOf(setup_.host.state())
      .steps?.flatMap((round) => round.calls)
      .find((call) => call.command?.state === "asking")?.command;
    assert.ok(card?.ask !== undefined);
    await setup_.session.receive({ type: "commandRun", ask: card.ask });
    await clicking;
    const user = setup_.session.conversation.turns[2];
    assert.ok(user?.role === "user");
    assert.equal(user.text, "/fix-tests npm test");
    assert.ok(setup_.bodies.length > asked, "a request was sent");
    // The earlier answer is no longer the last: no button there; the new one passed.
    const state = setup_.host.state();
    assert.equal(answerOf(state, 1).check?.checkNow, undefined);
    assert.equal(answerOf(state).check, undefined, "the check changed no file");
  });

  it("sends nothing for an answer that is not the last, or whose change was checked", async () => {
    const setup_ = await setup([...change, [run("npm test")], DONE]);
    await send(setup_, "change a");
    const sent = setup_.bodies.length;
    await setup_.session.receive({ type: "checkNow", turn: 1 });
    await setup_.session.receive({ type: "checkNow", turn: 0 });
    await setup_.session.receive({ type: "checkNow", turn: 9 });
    assert.equal(setup_.bodies.length, sent);
    assert.equal(setup_.session.conversation.turns.length, 2);
  });
});

describe("the model is told nothing more (the measure of D-092)", () => {
  it("ends an answer with unchecked changes without one more request", async () => {
    const setup_ = await setup([...change, UNCLAIMED]);
    await send(setup_, "change a");
    assert.equal(setup_.bodies.length, 3, "the read, the edit, the end");
    assert.equal(answerOf(setup_.host.state()).check?.verdict, "unchecked");
    const last = setup_.bodies.at(-1)?.messages.at(-1);
    assert.equal(last?.role, "tool");
  });
});

describe("a tool call the engine lost (the server's section 13.3)", () => {
  const LOST: Step = { text: '{"path": "src/a.js"}', finish: "stop" };

  it("is never shown, never given back, never run, and the step goes again", async () => {
    const setup_ = await setup([LOST, { text: "The file holds one constant.", finish: "stop" }]);
    await send(setup_, "What does src/a.js hold?");
    assert.equal(setup_.bodies.length, 2);
    assert.equal(JSON.stringify(setup_.bodies[1]).includes('{\\"path\\": \\"src/a.js\\"}'), false);
    const turn = setup_.session.conversation.turns[1];
    assert.ok(turn?.role === "assistant");
    assert.equal(turn.text, "The file holds one constant.");
    assert.equal(turn.steps, undefined, "nothing ran as a call");
    assert.equal(setup_.terminal.starts.length, 0);
    const lines = setup_.host.logs.map(lineOf);
    assert.ok(lines.some((line) => /lost_call=1/.test(line)));
    assert.ok(lines.some((line) => /resend=1/.test(line)));
    assert.equal(lines.join("\n").includes("src/a.js"), false);
  });

  it("ends as a failure of the engine when every try is lost", async () => {
    const setup_ = await setup([LOST]);
    await send(setup_, "What does src/a.js hold?");
    const turn = setup_.session.conversation.turns[1];
    assert.ok(turn?.role === "assistant");
    assert.equal(turn.state, "failed");
    assert.equal(turn.text, "");
    assert.equal(answerOf(setup_.host.state()).failure, FAILURE_MESSAGES.tool_call_parse);
    assert.equal(setup_.project.applied.length, 0);
  });

  it("lets a JSON answer pass when the user asked for JSON", async () => {
    const setup_ = await setup([LOST]);
    await send(setup_, "Give the file's path as a JSON object, nothing else.");
    assert.equal(setup_.bodies.length, 1);
    const turn = setup_.session.conversation.turns[1];
    assert.ok(turn?.role === "assistant");
    assert.equal(turn.text, '{"path": "src/a.js"}');
    assert.equal(turn.state, "complete");
  });
});
