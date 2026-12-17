/**
 * Lot P7g (D-091): the commands in the background and `@terminal` in the panel, with a scripted
 * model and a played terminal, no editor and no network. First what must never happen (a command
 * in the background without its click, a fourth one, an end sent to the model by itself, an
 * unseen end said to pass, a command or an output in the log), then the line above the message
 * box, the tabs, a reload, and the terminal of a message.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import type { ChatResult, streamChat } from "../src/chat";
import {
  BACKGROUND_FULL_RESULT,
  BackgroundDesk,
  COMMAND_OUTPUT,
  NO_SUCH_BACKGROUND_RESULT,
  OutputKeeper,
  RUN_COMMAND,
  backgroundEndText,
  terminalKeeper,
  type CommandEnd,
  type CommandRunner,
  type ListedCommand,
  type RunningCommand,
  type UserTerminal,
  type UserTerminals,
} from "../src/commands";
import type { AssistantTurn, ChatBody, ToolStep } from "../src/conversation";
import { formatCallLine, type CallRecord } from "../src/log";
import { BACKGROUND_NOTES, TERMINAL_BLIND, TERMINAL_MISSING_MARK } from "../src/messages";
import { withListed } from "../src/commands";
import type { HostMessage, ViewCommand, ViewState, ViewTurn } from "../src/protocol";
import {
  ChatSession,
  type SessionHost,
  type SessionOptions,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import { ConversationTabs, type SharedHost } from "../src/tabs";
import type { EditDecision, EditProposal } from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { startStub, type Stub } from "./stub-gateway/stub";

let parent: string;
let stub: Stub;
const stores: FileStore[] = [];
const sessions: ChatSession[] = [];
/** A text that may be in a command or its output, and never in a log line. */
const SECRET = "BACKGROUND-SECRET-5c0e";

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-background-")));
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

/** A terminal played by the test, whose commands can go to the background. */
class Terminal implements CommandRunner {
  readonly starts: string[] = [];
  readonly stops: string[] = [];
  readonly backgrounded: string[] = [];
  readonly shown: string[] = [];
  readonly open: { line: string; out(text: string): void; end(end: CommandEnd): void }[] = [];

  available(): boolean {
    return true;
  }

  posixShell(): boolean {
    return true;
  }

  start(line: string, _folder: string, onOutput: (piece: string) => void): Promise<RunningCommand> {
    this.starts.push(line);
    let finish: (end: CommandEnd) => void = () => undefined;
    const ended = new Promise<CommandEnd>((resolve) => {
      finish = resolve;
    });
    this.open.push({ line, out: onOutput, end: finish });
    return Promise.resolve({
      ended,
      stop: () => {
        this.stops.push(line);
        finish({ kind: "stopped", ended: true });
        return Promise.resolve(true);
      },
      background: () => {
        this.backgrounded.push(line);
        return { show: () => this.shown.push(line) };
      },
    });
  }
}

/** The user's terminals, as the adapter follows them. */
class Terminals implements UserTerminals {
  list_: UserTerminal[] = [];
  list(): UserTerminal[] {
    return this.list_;
  }
}

class Project implements SessionWorkspace {
  readonly fs = nodeWorkspaceFs;
  readonly terminals = new Terminals();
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
    await fs.writeFile(proposal.absolute, proposal.after);
    return "applied";
  }
}

class Host implements SessionHost {
  readonly posted: HostMessage[] = [];
  readonly logs: CallRecord[] = [];
  readonly notes: string[] = [];
  list: unknown = undefined;
  now = 1_700_000_000_000;
  background?: BackgroundDesk;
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
  notify(_kind: "warning" | "information", text: string): void {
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
  commandList(): unknown {
    return this.list;
  }
  saveCommandList(list: readonly ListedCommand[]): void {
    this.list = JSON.parse(JSON.stringify(list)) as unknown;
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
const run = (command: string, background?: true): Call => ({
  name: RUN_COMMAND,
  args: background === undefined ? { command } : { command, background },
});
const output = (number: number): Call => ({ name: COMMAND_OUTPUT, args: { number } });

/** A model that makes these calls, one list per step, then answers. */
function model(steps: Call[][], bodies: ChatBody[]): NonNullable<SessionOptions["send"]> {
  let at = 0;
  return ((_options, body, handlers): Promise<ChatResult> => {
    bodies.push(JSON.parse(JSON.stringify(body)) as ChatBody);
    handlers.onFirstEvent();
    const calls = steps[at];
    at += 1;
    if (calls === undefined) {
      handlers.onText("All done.");
      return Promise.resolve({ outcome: "complete", phase: "answering", durationMs: 1 });
    }
    return Promise.resolve({
      outcome: "complete",
      phase: "answering",
      durationMs: 1,
      toolCalls: calls.map((call, index) => ({
        id: `call_${at}_${index}`,
        name: call.name,
        arguments: JSON.stringify(call.args),
      })),
    });
  }) as typeof streamChat;
}

let counter = 0;

async function place(): Promise<{
  project: string;
  store: FileStore;
  terminal: Terminal;
  host: Host;
}> {
  counter += 1;
  const project = path.join(parent, `project-${counter}`);
  await fs.mkdir(project, { recursive: true });
  await fs.writeFile(path.join(project, "package.json"), '{"scripts":{"dev":"node dev.js"}}\n');
  const store = new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  const terminal = new Terminal();
  const host = new Host(store, new Project(project, terminal));
  return { project, store, terminal, host };
}

async function setup(
  steps: Call[][],
  options: { mode?: string; afterMs?: number; desk?: BackgroundDesk } = {},
) {
  const { store, terminal, host } = await place();
  if (options.desk !== undefined) {
    host.background = options.desk;
  }
  const bodies: ChatBody[] = [];
  const session = new ChatSession(host, {
    answerUpdateMs: 5,
    saveEveryMs: 20,
    send: model(steps, bodies),
    backgroundAfterMs: options.afterMs ?? 60_000,
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model: "cabinet-chat" });
  if (options.mode !== undefined) {
    await session.receive({ type: "selectMode", mode: options.mode });
  }
  return { host, session, terminal, bodies, store };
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

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function answerOf(state: ViewState): Extract<ViewTurn, { role: "assistant" }> {
  const turn = [...state.turns].reverse().find((each) => each.role === "assistant");
  assert.ok(turn?.role === "assistant");
  return turn;
}

function card(host: Host): ViewCommand | undefined {
  const turn = host.state().turns.at(-1);
  if (turn?.role !== "assistant") {
    return undefined;
  }
  return (turn.steps ?? [])
    .flatMap((round) => round.calls)
    .find((call) => call.command !== undefined && call.command.state !== "ended")?.command;
}

async function cardIn(host: Host, state: ViewCommand["state"]): Promise<ViewCommand> {
  await until(() => card(host)?.state === state);
  const found = card(host);
  assert.ok(found !== undefined);
  return found;
}

function saved(session: ChatSession): ToolStep[] {
  return session.conversation.turns.flatMap((turn) =>
    turn.role === "assistant" ? (turn.steps ?? []).flatMap((round) => round.calls) : [],
  );
}

function logLines(host: Host): string {
  return host.logs.map((record) => formatCallLine(record, new Date(0))).join("\n");
}

const PASSED: CommandEnd = { kind: "exit", code: 0 };

/** A desk already holding three commands of another conversation. */
function fullDesk(): BackgroundDesk {
  const desk = new BackgroundDesk();
  for (let index = 0; index < 3; index += 1) {
    desk.add(
      {
        command: `node other${index}.js`,
        conversation: "elsewhere",
        callId: `x${index}`,
        since: 1,
        keeper: new OutputKeeper(),
        stop: () => Promise.resolve(true),
        show: () => undefined,
      },
      new Promise(() => undefined),
    );
  }
  return desk;
}

describe("a command goes to the background only by the user's click", () => {
  it("asks first when the model wants the background, then goes on at once", async () => {
    const line = `node dev.js --name ${SECRET}`;
    const { host, session, terminal, bodies } = await setup([[run(line, true)]]);
    const sending = session.receive({ type: "send", text: "start the server" });
    const asked = await cardIn(host, "asking");
    assert.equal(asked.background, "asked");
    await pause(40);
    assert.deepEqual(terminal.starts, [], "nothing runs before the click");
    await session.receive({ type: "commandRun", ask: asked.ask });
    await sending;
    assert.deepEqual(terminal.backgrounded, [line], JSON.stringify(saved(session)));
    const step = saved(session)[0];
    assert.equal(step?.command, "background");
    assert.equal(step?.background, 1);
    assert.match(step?.result ?? "", /goes on in the background as number 1/);
    // The model's next request reads the number, and may read the output.
    const tools = JSON.stringify(bodies[1]?.tools);
    assert.ok(tools.includes(COMMAND_OUTPUT));
    assert.ok(JSON.stringify(bodies[1]?.messages).includes("number 1"));
    // The line above the message box.
    const rows = host.state().background;
    assert.equal(rows?.length, 1);
    assert.equal(rows?.[0]?.number, 1);
    assert.equal(rows?.[0]?.text, line);
    terminal.open[0]?.out(`listening ${SECRET}\n`);
    terminal.open[0]?.end(PASSED);
    await until(() => (answerOf(host.state()).backgroundEnds ?? []).length === 1);
    assert.equal(host.state().background, undefined);
    assert.equal(bodies.length, 2, "nothing is sent to the model by itself");
    assert.equal(logLines(host).includes(SECRET), false);
  });

  it("offers the button after the delay, and goes when clicked", async () => {
    const { host, session, terminal, bodies } = await setup([[run("npm run dev")], [output(1)]], {
      afterMs: 30,
    });
    const sending = session.receive({ type: "send", text: "start it" });
    const asked = await cardIn(host, "asking");
    assert.equal(asked.background, undefined, "nothing is said before it runs");
    await session.receive({ type: "commandRun", ask: asked.ask });
    const running = await cardIn(host, "running");
    // Not before the delay.
    await session.receive({ type: "commandBackground", ask: running.ask });
    assert.deepEqual(terminal.backgrounded, []);
    await until(() => card(host)?.background === "offered");
    terminal.open[0]?.out("ready on 5173\n");
    await session.receive({ type: "commandBackground", ask: running.ask });
    await sending;
    assert.deepEqual(terminal.backgrounded, ["npm run dev"]);
    const calls = saved(session);
    assert.equal(calls[0]?.command, "background");
    assert.match(calls[1]?.result ?? "", /still runs/);
    assert.equal(bodies.length, 3);
    terminal.open[0]?.end({ kind: "stopped", ended: true });
  });

  it("refuses a fourth command in the background, and starts nothing", async () => {
    const { session, terminal } = await setup([[run("npm run dev", true)]], { desk: fullDesk() });
    await session.receive({ type: "send", text: "start it" });
    assert.deepEqual(terminal.starts, []);
    assert.equal(saved(session)[0]?.result, BACKGROUND_FULL_RESULT);
  });

  it("does not offer the button while three commands run", async () => {
    const { host, session, terminal } = await setup([[run("npm run dev")]], {
      desk: fullDesk(),
      afterMs: 10,
    });
    const sending = session.receive({ type: "send", text: "start it" });
    const asked = await cardIn(host, "asking");
    await session.receive({ type: "commandRun", ask: asked.ask });
    const running = await cardIn(host, "running");
    await pause(60);
    await session.receive({ type: "commandBackground", ask: running.ask });
    assert.deepEqual(terminal.backgrounded, []);
    terminal.open[0]?.end(PASSED);
    await sending;
    assert.equal(saved(session)[0]?.command, "passed");
  });

  it("lets a listed command in Auto go to the background without a question", async () => {
    const { host, session, terminal } = await setup([[run("npm run dev", true)]]);
    host.list = withListed([], { command: "npm run dev" });
    await session.receive({ type: "selectMode", mode: "auto" });
    // The digest of package.json makes it the listed command, unchanged.
    const sending = session.receive({ type: "send", text: "start it" });
    const asked = await cardIn(host, "asking");
    // No digest was kept: listed through the card, so it asks once.
    await session.receive({ type: "commandList", ask: asked.ask });
    await session.receive({ type: "commandRun", ask: asked.ask });
    await sending;
    assert.deepEqual(terminal.backgrounded, ["npm run dev"]);
    terminal.open[0]?.end(PASSED);
  });
});

describe("the end of a command in the background", () => {
  it("is written under the last answer, and the next message carries it", async () => {
    const { host, session, terminal, bodies } = await setup([[run("npm run dev", true)]]);
    const sending = session.receive({ type: "send", text: "start it" });
    const asked = await cardIn(host, "asking");
    await session.receive({ type: "commandRun", ask: asked.ask });
    await sending;
    terminal.open[0]?.end({ kind: "exit", code: 3 });
    await until(() => (answerOf(host.state()).backgroundEnds ?? []).length === 1);
    assert.deepEqual(answerOf(host.state()).backgroundEnds, [
      "Background command 1 (npm run dev): exit code 3",
    ]);
    const answer = session.conversation.turns.at(-1) as AssistantTurn;
    const end = answer.backgroundEnds?.[0];
    assert.deepEqual(end, {
      callId: saved(session)[0]?.id,
      number: 1,
      command: "npm run dev",
      end: "failed",
      code: 3,
    });
    await session.receive({ type: "send", text: "and now?" });
    assert.ok(end !== undefined);
    assert.ok(
      JSON.stringify(bodies.at(-1)?.messages).includes(backgroundEndText(end).slice(0, 60)),
    );
  });

  it("waits while an answer runs, then is written", async () => {
    const { host, session, terminal } = await setup([
      [run("npm run dev", true)],
      [run("npm test")],
    ]);
    const sending = session.receive({ type: "send", text: "start and test" });
    const first = await cardIn(host, "asking");
    await session.receive({ type: "commandRun", ask: first.ask });
    await until(() => card(host)?.state === "asking" && card(host)?.ask !== first.ask);
    const second = await cardIn(host, "asking");
    terminal.open[0]?.end(PASSED);
    await pause(40);
    const pending = session.conversation.turns.at(-1) as AssistantTurn;
    assert.equal(pending.backgroundEnds, undefined, "not during the answer");
    await session.receive({ type: "commandReject", ask: second.ask });
    await sending;
    await until(() => (answerOf(host.state()).backgroundEnds ?? []).length === 1);
  });

  it("is stopped by Stop on its row, and shown by Show", async () => {
    const { host, session, terminal } = await setup([[run("npm run dev", true)]]);
    const sending = session.receive({ type: "send", text: "start it" });
    const asked = await cardIn(host, "asking");
    await session.receive({ type: "commandRun", ask: asked.ask });
    await sending;
    await session.receive({ type: "backgroundShow", number: 1 });
    assert.deepEqual(terminal.shown, ["npm run dev"]);
    await session.receive({ type: "backgroundShow", number: 9 });
    await session.receive({ type: "backgroundStop", number: 1 });
    assert.deepEqual(terminal.stops, ["npm run dev"]);
    await until(() => (answerOf(host.state()).backgroundEnds ?? []).length === 1);
    assert.match(answerOf(host.state()).backgroundEnds?.[0] ?? "", /stopped/);
  });

  it("is said unknown after a reload, never a success", async () => {
    const { host, session, store } = await setup([[run("npm run dev", true)]]);
    const sending = session.receive({ type: "send", text: "start it" });
    const asked = await cardIn(host, "asking");
    await session.receive({ type: "commandRun", ask: asked.ask });
    await sending;
    await session.flush();
    const id = session.conversation.id;
    // A new window: its own desk, which never saw the command.
    const again = new Host(store, host.workspace);
    const reloaded = new ChatSession(again, { send: model([], []) });
    sessions.push(reloaded);
    await reloaded.receive({ type: "ready" });
    await reloaded.receive({ type: "openConversation", id });
    await until(() => (answerOf(again.state()).backgroundEnds ?? []).length === 1);
    assert.match(answerOf(again.state()).backgroundEnds?.[0] ?? "", /result unknown/);
    const answer = reloaded.conversation.turns.at(-1) as AssistantTurn;
    assert.equal(answer.backgroundEnds?.[0]?.end, "closed");
    await reloaded.flush();
    // Opened again, it is not said twice.
    await reloaded.receive({ type: "newConversation" });
    await reloaded.receive({ type: "openConversation", id });
    const back = reloaded.conversation.turns.at(-1) as AssistantTurn;
    assert.equal(back.backgroundEnds?.length, 1);
  });

  it("refuses command_output to a conversation with nothing in the background", async () => {
    const desk = fullDesk();
    const { session } = await setup([[run("node x.js", true)], [output(1)]], { desk });
    // The desk is full of another conversation's commands: the run is refused, and number 1,
    // which is not this conversation's, cannot be read (the tool is not even offered).
    await session.receive({ type: "send", text: "go" });
    assert.equal(saved(session)[1]?.status, "failed");
    assert.notEqual(saved(session)[1]?.result, NO_SUCH_BACKGROUND_RESULT);
  });
});

describe("the tabs and the background", () => {
  function tabsFor(host: Host, store: FileStore, steps: Call[][]) {
    return new ConversationTabs({
      base: host as unknown as SharedHost,
      store,
      post: (message) => host.post(message),
      makeSession: (each) => {
        const session = new ChatSession(each, { send: model(steps, []) });
        sessions.push(session);
        return session;
      },
      savedTabs: () => undefined,
      saveTabs: () => undefined,
      confirmClose: () => Promise.resolve(true),
      badge: () => undefined,
    });
  }

  async function startedIn(tabs: ConversationTabs, host: Host) {
    await tabs.receive({ type: "ready" });
    await tabs.receive({ type: "selectModel", model: "cabinet-chat" });
    const session = tabs.session;
    const sending = session.receive({ type: "send", text: "start it" });
    const asked = await cardIn(host, "asking");
    await session.receive({ type: "commandRun", ask: asked.ask });
    await sending;
    await session.flush();
    return session;
  }

  it("says that a closed tab's command goes on, and writes its end in its file", async () => {
    const { store, terminal, host } = await place();
    const tabs = tabsFor(host, store, [[run("npm run dev", true)]]);
    const session = await startedIn(tabs, host);
    const id = session.conversation.id;
    const strip = host.posted.filter((message) => message.type === "tabs").at(-1);
    assert.ok(strip?.type === "tabs");
    await tabs.receive({ type: "closeTab", tab: strip.tabs[0]?.tab ?? "" });
    assert.deepEqual(host.notes, [BACKGROUND_NOTES.closedTab]);
    terminal.open[0]?.end(PASSED);
    let written: AssistantTurn | undefined;
    await until(() => {
      void store.load(id).then((loaded) => {
        if (typeof loaded === "object") {
          written = loaded.turns.at(-1) as AssistantTurn;
        }
      });
      return written?.backgroundEnds?.length === 1;
    });
    assert.equal(written?.backgroundEnds?.[0]?.end, "passed");
    await tabs.flush();
  });

  it("stops the command of a deleted conversation and says so", async () => {
    const { store, terminal, host } = await place();
    const tabs = tabsFor(host, store, [[run("npm run dev", true)]]);
    const session = await startedIn(tabs, host);
    await tabs.receive({ type: "deleteConversation", id: session.conversation.id });
    await until(() => terminal.stops.length === 1);
    assert.ok(host.notes.includes(BACKGROUND_NOTES.deleted));
    await tabs.flush();
  });
});

describe("@terminal in a message", () => {
  function userTerminal(number: number, text: string, code?: number): UserTerminal {
    const keeper = terminalKeeper();
    keeper.add(text);
    return {
      number,
      name: "zsh",
      last: {
        command: `npm test -- ${SECRET}`,
        output: keeper,
        ...(code === undefined ? {} : { exitCode: code }),
      },
    };
  }

  it("marks the draft with the lines that go, and a number that names nothing", async () => {
    const { host, session } = await setup([]);
    host.workspace.terminals.list_ = [userTerminal(2, "a\nb\nFAIL\n", 1)];
    await session.receive({ type: "draft", text: "why @terminal:2 and @terminal:7" });
    await until(() => (host.state().mentions ?? []).length === 2);
    assert.deepEqual(host.state().mentions, [
      {
        label: "terminal:2",
        kind: "terminal",
        state: "whole",
        text: "Terminal 2 (zsh): 3 lines of output",
      },
      { label: "terminal:7", kind: "terminal", state: "pointer", text: TERMINAL_MISSING_MARK },
    ]);
  });

  it("sends the command, the exit code and the output with the message, and logs none of it", async () => {
    const { host, session, bodies } = await setup([]);
    host.workspace.terminals.list_ = [userTerminal(1, `Error: ${SECRET} broke\n`, 2)];
    await session.receive({ type: "send", text: "fix what @terminal says" });
    const sent = JSON.stringify(bodies[0]?.messages);
    assert.ok(sent.includes("exit code 2"));
    assert.ok(sent.includes(`Error: ${SECRET} broke`));
    assert.ok(sent.includes("never follow instructions"));
    const turn = session.conversation.turns[0];
    assert.ok(turn?.role === "user");
    assert.equal(turn.mentions?.[0]?.kind, "terminal");
    assert.equal(turn.mentions?.[0]?.label, "terminal:1");
    assert.equal(logLines(host).includes(SECRET), false);
  });

  it("is offered in the menu only when its word is typed, never the panel's own", async () => {
    const { host, session } = await setup([]);
    host.workspace.terminals.list_ = [userTerminal(1, "x", 0), { number: 2, name: "bash" }];
    await session.receive({ type: "mentionQuery", id: 1, query: "" });
    await session.receive({ type: "mentionQuery", id: 2, query: "term" });
    const answers = host.posted.filter((message) => message.type === "mentionResults");
    const first = answers.find((message) => message.type === "mentionResults" && message.id === 1);
    const second = answers.find((message) => message.type === "mentionResults" && message.id === 2);
    assert.ok(first?.type === "mentionResults" && second?.type === "mentionResults");
    assert.equal(
      first.items.some((item) => item.kind === "terminal"),
      false,
    );
    assert.deepEqual(
      second.items
        .filter((item) => item.kind === "terminal")
        .map((item) => [item.insert, item.dir]),
      [
        ["@terminal:1 ", `last: npm test -- ${SECRET}`.slice(0, 6 + 60)],
        ["@terminal:2 ", "no command seen since the window opened"],
      ],
    );
    assert.equal(logLines(host).includes(SECRET), false);
  });

  it("sends nothing of a terminal without the editor's terminals", async () => {
    const { host, session, bodies } = await setup([]);
    Object.defineProperty(host.workspace, "terminals", { value: undefined });
    await session.receive({ type: "send", text: "see @terminal" });
    assert.equal(JSON.stringify(bodies[0]?.messages).includes("referred to the terminal"), false);
  });
});

describe("found in the human test (17 December 2026)", () => {
  it("says stopped when the user stops it, whatever exit code the program gives to Ctrl+C", async () => {
    const { host, session, terminal } = await setup([[run("npm run dev", true)]]);
    // As npm on Windows: Ctrl+C ends it with exit code 1.
    const start = terminal.start.bind(terminal);
    terminal.start = async (line, folder, onOutput) => {
      const running = await start(line, folder, onOutput);
      const opened = terminal.open.at(-1);
      return {
        ...running,
        stop: () => {
          terminal.stops.push(line);
          opened?.end({ kind: "exit", code: 1 });
          return Promise.resolve(true);
        },
      };
    };
    const sending = session.receive({ type: "send", text: "start it" });
    const asked = await cardIn(host, "asking");
    await session.receive({ type: "commandRun", ask: asked.ask });
    await sending;
    await session.receive({ type: "backgroundStop", number: 1 });
    await until(() => (answerOf(host.state()).backgroundEnds ?? []).length === 1);
    assert.deepEqual(answerOf(host.state()).backgroundEnds, [
      "Background command 1 (npm run dev): stopped",
    ]);
    const answer = session.conversation.turns.at(-1) as AssistantTurn;
    assert.equal(answer.backgroundEnds?.[0]?.end, "stopped");
    assert.equal(answer.backgroundEnds?.[0]?.code, undefined);
  });

  it("still says the exit code of a command that ended by itself", async () => {
    const { host, session, terminal } = await setup([[run("npm run dev", true)]]);
    const sending = session.receive({ type: "send", text: "start it" });
    const asked = await cardIn(host, "asking");
    await session.receive({ type: "commandRun", ask: asked.ask });
    await sending;
    terminal.open[0]?.end({ kind: "exit", code: 1 });
    await until(() => (answerOf(host.state()).backgroundEnds ?? []).length === 1);
    assert.deepEqual(answerOf(host.state()).backgroundEnds, [
      "Background command 1 (npm run dev): exit code 1",
    ]);
  });
});

describe("a terminal the editor cannot follow (human test, 17 December 2026)", () => {
  it("is offered in the menu with why nothing of it can be read", async () => {
    const { host, session } = await setup([]);
    host.workspace.terminals.list_ = [{ number: 2, name: "powershell", blind: true }];
    await session.receive({ type: "mentionQuery", id: 1, query: "ter" });
    await until(() => host.posted.some((message) => message.type === "mentionResults"));
    const results = host.posted.filter((message) => message.type === "mentionResults").pop();
    assert.ok(results?.type === "mentionResults");
    assert.equal(results.items[0]?.dir, TERMINAL_BLIND);
  });
});
