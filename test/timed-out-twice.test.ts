/**
 * Lot R4 (D-149, step 4e): `coder-mini` ran a test that never ended 22 times in one run of task 50,
 * ten of them in a row with no file changed, two thirds of the run's time. A command stopped twice
 * at the time limit, with no file changed since, is not run a third time: the model reads why. The
 * second run stays allowed, because a first run may only be slow to start.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import type { ChatResult, streamChat } from "../src/chat";
import {
  RUN_COMMAND,
  TIMED_OUT_END,
  describeEnd,
  type CommandEnd,
  type CommandRunner,
  type RunningCommand,
} from "../src/commands";
import {
  TIMED_OUT_TWICE_RESULT,
  timedOutTwice,
  type ChatBody,
  type ToolRound,
  type ToolStep,
} from "../src/conversation";
import type { CallRecord } from "../src/log";
import type { HostMessage, ViewState } from "../src/protocol";
import {
  ChatSession,
  REFUSE_THIRD_TIMEOUT,
  type SessionHost,
  type SessionOptions,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import type { EditDecision } from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { startStub, type Stub } from "./stub-gateway/stub";
import { readText } from "./support/repo";

const TIMEOUT: CommandEnd = { kind: "timeout", ended: true };
const LATE = `${describeEnd(TIMEOUT)}\nIt wrote nothing.`;

let id = 0;
function commandStep(command: string, state: ToolStep["command"], result = "output"): ToolStep {
  id += 1;
  return {
    id: `c${id}`,
    name: RUN_COMMAND,
    arguments: JSON.stringify({ command }),
    result,
    status: state === "failed" ? "failed" : "done",
    ...(state === undefined ? {} : { command: state }),
  };
}
function editStep(status: ToolStep["status"] = "accepted"): ToolStep {
  id += 1;
  return {
    id: `e${id}`,
    name: "propose_edit",
    arguments: JSON.stringify({ path: "a.txt", old_text: "", new_text: "x" }),
    result: "ok",
    status,
  };
}
function rounds(...steps: ToolStep[]): ToolRound[] {
  return steps.map((step) => ({ text: "", calls: [step] }));
}
const late = (command: string): ToolStep => commandStep(command, "stopped", LATE);

describe("a command stopped twice at the time limit", () => {
  it("is known by the words of its result, which the commands' module owns", () => {
    assert.ok(describeEnd(TIMEOUT).startsWith(TIMED_OUT_END));
    assert.ok(describeEnd({ kind: "timeout", ended: false }).startsWith(TIMED_OUT_END));
    assert.equal(describeEnd({ kind: "stopped", ended: true }).startsWith(TIMED_OUT_END), false);
  });

  it("is not yet so after one stop: a first run may only be slow to start", () => {
    assert.equal(timedOutTwice(rounds(late("npm test")), "npm test"), false);
    assert.equal(timedOutTwice([], "npm test"), false);
  });

  it("is so after two stops of the same spelling, other stopped commands between or not", () => {
    assert.equal(timedOutTwice(rounds(late("npm test"), late("npm  test")), "npm test"), true);
    assert.equal(
      timedOutTwice(rounds(late("npm test"), late("node --test"), late("npm test")), "npm test"),
      true,
    );
    assert.equal(
      timedOutTwice(rounds(late("npm test"), late("node --test"), late("npm test")), "node --test"),
      false,
    );
  });

  it("starts again once a file changed, or a command ended otherwise (it may change a file)", () => {
    assert.equal(
      timedOutTwice(rounds(late("npm test"), late("npm test"), editStep()), "npm test"),
      false,
    );
    assert.equal(
      timedOutTwice(rounds(late("npm test"), editStep(), late("npm test")), "npm test"),
      false,
    );
    assert.equal(
      timedOutTwice(
        rounds(late("npm test"), late("npm test"), commandStep("npm install", "passed")),
        "npm test",
      ),
      false,
    );
    // An edit that was refused or failed changed no file.
    assert.equal(
      timedOutTwice(rounds(late("npm test"), editStep("failed"), late("npm test")), "npm test"),
      true,
    );
  });

  it("goes on counting across a command the user rejected, which did not run", () => {
    const rejected: ToolStep = { ...commandStep("npm test 2>&1", undefined), status: "rejected" };
    assert.equal(
      timedOutTwice(rounds(late("npm test"), rejected, late("npm test")), "npm test"),
      true,
    );
  });

  it("never counts a command the user stopped, or one that failed", () => {
    const byUser = commandStep(
      "npm test",
      "stopped",
      describeEnd({ kind: "stopped", ended: true }),
    );
    assert.equal(timedOutTwice(rounds(byUser, byUser), "npm test"), false);
    const failed = commandStep("npm test", "failed");
    assert.equal(timedOutTwice(rounds(failed, failed), "npm test"), false);
  });

  it("tells the model what the panel saw and what to do, in plain ASCII", () => {
    assert.match(TIMED_OUT_TWICE_RESULT, /^Not run again: this command was stopped twice/);
    assert.match(TIMED_OUT_TWICE_RESULT, /no file was edited, created, deleted or moved since/);
    assert.equal(/[^\x20-\x7e]/.test(TIMED_OUT_TWICE_RESULT), false);
  });
});

// The panel, with a scripted model and a played terminal.

let parent: string;
let stub: Stub;
const stores: FileStore[] = [];
const sessions: ChatSession[] = [];

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-timedout-")));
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

class Terminal implements CommandRunner {
  readonly starts: string[] = [];
  /** `ends` are the ends of the runs in order; the last one repeats. */
  constructor(private readonly ends: CommandEnd[]) {}
  available(): boolean {
    return true;
  }
  posixShell(): boolean {
    return true;
  }
  start(line: string): Promise<RunningCommand | undefined> {
    this.starts.push(line);
    const end = this.ends[Math.min(this.starts.length, this.ends.length) - 1] as CommandEnd;
    return Promise.resolve({ ended: Promise.resolve(end), stop: () => Promise.resolve(true) });
  }
}

class Project implements SessionWorkspace {
  readonly fs = nodeWorkspaceFs;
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
  applyProposal(): Promise<EditDecision> {
    return Promise.resolve("applied");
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
  state(): ViewState {
    const last = this.posted.filter((message) => message.type === "state").pop();
    assert.ok(last !== undefined && last.type === "state");
    return last.state;
  }
}

/** One scripted call: a command, or the edit that creates `a.txt`. */
type Call = { command: string } | { edit: string };

/** A model that makes the calls of each step in turn, then says it is done. */
function script(steps: Call[][], bodies: ChatBody[]): NonNullable<SessionOptions["send"]> {
  let at = 0;
  return ((_options, body, handlers): Promise<ChatResult> => {
    bodies.push(JSON.parse(JSON.stringify(body)) as ChatBody);
    handlers.onFirstEvent();
    const calls = steps[at];
    at += 1;
    if (calls === undefined) {
      handlers.onText("Done.");
      return Promise.resolve({ outcome: "complete", phase: "answering", durationMs: 1 });
    }
    return Promise.resolve({
      outcome: "complete",
      phase: "answering",
      durationMs: 1,
      toolCalls: calls.map((call, index) =>
        "command" in call
          ? { id: `call_${at}_${index}`, name: RUN_COMMAND, arguments: JSON.stringify(call) }
          : {
              id: `call_${at}_${index}`,
              name: "propose_edit",
              arguments: JSON.stringify({ path: call.edit, old_text: "", new_text: `x${at}\n` }),
            },
      ),
    });
  }) as typeof streamChat;
}

let counter = 0;

interface Played {
  host: Host;
  terminal: Terminal;
  bodies: ChatBody[];
  asked: string[];
}

/** Runs one message; the user clicks Run on every command card, and the card's text is kept. */
async function play(
  steps: Call[][],
  terminal: Terminal,
  refuseThirdTimeout?: boolean,
): Promise<Played> {
  counter += 1;
  const project = path.join(parent, `project-${counter}`);
  await fs.mkdir(project, { recursive: true });
  const store = new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  const host = new Host(store, new Project(project, terminal));
  const bodies: ChatBody[] = [];
  const session = new ChatSession(host, {
    answerUpdateMs: 5,
    saveEveryMs: 20,
    send: script(steps, bodies),
    ...(refuseThirdTimeout === undefined ? {} : { refuseThirdTimeout }),
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model: "cabinet-chat" });
  await session.receive({ type: "selectMode", mode: "edit" });
  const asked: string[] = [];
  let finished = false;
  const sending = session.receive({ type: "send", text: "work" }).finally(() => {
    finished = true;
  });
  const started = Date.now();
  const clicked = new Set<number>();
  while (!finished) {
    if (Date.now() - started > 8000) {
      throw new Error("timed out");
    }
    const last = host.posted.filter((message) => message.type === "state").pop();
    if (last?.type === "state") {
      const turn = last.state.turns.at(-1);
      const calls = turn?.role === "assistant" ? (turn.steps ?? []).flatMap((r) => r.calls) : [];
      const card = calls.find((call) => call.command?.state === "asking")?.command;
      if (card?.ask !== undefined && !clicked.has(card.ask)) {
        clicked.add(card.ask);
        asked.push(card.text);
        await session.receive({ type: "commandRun", ask: card.ask });
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  await sending;
  return { host, terminal, bodies, asked };
}

/** The tool messages the model read, in order. */
function toolResults(bodies: ChatBody[]): string[] {
  const last = bodies.at(-1);
  assert.ok(last !== undefined);
  return last.messages
    .filter((message) => message.role === "tool")
    .map((message) => (typeof message.content === "string" ? message.content : ""));
}

describe("the panel's command stopped at the time limit", () => {
  // The same command a third time, another one between: the count of identical calls (Lot P2b)
  // starts again at the other command, so only this lot's rule can stop the third run.
  const asked: Call[][] = [
    [{ command: "npm test" }],
    [{ command: "node --test" }],
    [{ command: "npm test" }],
    [{ command: "npm test" }],
  ];

  it("is off for a session built without the option: every run is asked and run", async () => {
    assert.equal(REFUSE_THIRD_TIMEOUT, false);
    const played = await play(asked, new Terminal([TIMEOUT]));
    assert.deepEqual(played.terminal.starts, ["npm test", "node --test", "npm test", "npm test"]);
  });

  it("runs twice, then is not run a third time, and the model reads why", async () => {
    const played = await play(asked, new Terminal([TIMEOUT]), true);
    assert.deepEqual(played.terminal.starts, ["npm test", "node --test", "npm test"]);
    assert.equal(played.asked.length, 3);
    const results = toolResults(played.bodies);
    assert.ok((results[0] ?? "").startsWith(TIMED_OUT_END));
    assert.ok((results[2] ?? "").startsWith(TIMED_OUT_END));
    assert.equal(results[3], TIMED_OUT_TWICE_RESULT);
    const logged = played.host.logs.filter((record) => record.call === "tool");
    assert.equal(logged.filter((record) => record.rerun !== undefined).length, 1);
  });

  it("runs again once a file was created", async () => {
    const played = await play(
      [...asked.slice(0, 3), [{ edit: "a.txt" }], [{ command: "npm test" }]],
      new Terminal([TIMEOUT]),
      true,
    );
    assert.equal(played.terminal.starts.length, 4);
  });

  it("leaves a command that ends alone", async () => {
    const played = await play(asked, new Terminal([{ kind: "exit", code: 1 }]), true);
    assert.equal(played.terminal.starts.length, 4);
  });

  it("is a switch of the bench, on in the panel since Lot R6 (D-151)", () => {
    assert.match(
      readText("test/bench/context-bench.ts"),
      /refuseThirdTimeout: step4\.has\("timed-out"\)/,
    );
    assert.match(readText("src/panel.ts"), /refuseThirdTimeout: true/);
  });
});
