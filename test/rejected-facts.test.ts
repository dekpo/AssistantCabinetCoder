/**
 * Lot R3 (D-148, the Desktop's IM-7): a rejected command's result adds the facts the panel knows,
 * each only when it applies to that command, and never a guess of why the user said no. First the
 * pure text (each fact alone, none, the neutral words), then the panel: the option on and off, the
 * project's test command read as the mission's checks read it, and a log with no folder or command.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import type { ChatResult, streamChat } from "../src/chat";
import {
  REJECTED_COMMAND_RESULT,
  REJECTED_FACTS_LEAD,
  REJECTED_FACT_TEXTS,
  RUN_COMMAND,
  judgeCommand,
  rejectedCommandResult,
  type CommandEnd,
  type CommandRunner,
  type RunningCommand,
} from "../src/commands";
import type { ChatBody } from "../src/conversation";
import { formatCallLine, type CallRecord } from "../src/log";
import type { HostMessage, ViewState } from "../src/protocol";
import {
  ChatSession,
  REJECTED_FACTS,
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

const FOLDER = "/work/project";

/** The ask reasons the panel's own judgement gives this command, in Edit mode. */
function reasonsOf(command: string): readonly string[] {
  const judged = judgeCommand(command, {
    mode: "edit",
    allowList: [],
    roots: [FOLDER],
    posixShell: true,
  });
  assert.equal(judged.verdict, "ask");
  return judged.verdict === "ask" ? judged.reasons : [];
}

function resultOf(command: string, testCommand?: string): string {
  const judged = judgeCommand(command, {
    mode: "edit",
    allowList: [],
    roots: [FOLDER],
    posixShell: true,
  });
  assert.equal(judged.verdict, "ask");
  return rejectedCommandResult(command, {
    folder: FOLDER,
    reasons: judged.verdict === "ask" ? judged.reasons : [],
    testCommand,
  });
}

describe("the facts of a rejected command", () => {
  it("is the old result word for word when no fact applies", () => {
    assert.equal(resultOf("npm run build"), REJECTED_COMMAND_RESULT);
    // The test command itself, rejected: nothing to add.
    assert.equal(resultOf("npm test", "npm test"), REJECTED_COMMAND_RESULT);
    assert.equal(resultOf("npm   test ", " npm test"), REJECTED_COMMAND_RESULT);
  });

  it("names the project's folder only for a path outside it", () => {
    assert.ok(reasonsOf("ls /testbed").includes("outside_project"));
    const outside = resultOf("ls /testbed");
    assert.ok(outside.includes(REJECTED_FACT_TEXTS.folder(FOLDER)));
    assert.ok(!outside.includes(REJECTED_FACT_TEXTS.plain));
    assert.equal(resultOf("ls src"), REJECTED_COMMAND_RESULT);
    assert.equal(resultOf(`ls ${FOLDER}/src`), REJECTED_COMMAND_RESULT);
    assert.ok(resultOf("cat ../other/file.txt").includes(REJECTED_FACT_TEXTS.folder(FOLDER)));
  });

  it("says one command per call only for a pipe, a redirection or a chain", () => {
    for (const command of [
      "pytest | head -40",
      "pytest > out.txt",
      "npm install && npm test",
      "pytest; echo done",
    ]) {
      const result = resultOf(command);
      assert.ok(result.includes(REJECTED_FACT_TEXTS.plain), command);
      assert.ok(!result.includes(REJECTED_FACT_TEXTS.folder(FOLDER)), command);
    }
    assert.equal(resultOf("pytest -x"), REJECTED_COMMAND_RESULT);
  });

  it("gives the project's test command when another command was rejected", () => {
    const result = resultOf("python -m pytest tests/test_api.py", "npm test");
    assert.ok(result.includes(REJECTED_FACT_TEXTS.tests("npm test")));
    assert.equal(resultOf("pytest", undefined), REJECTED_COMMAND_RESULT);
    assert.equal(resultOf("pytest", "  "), REJECTED_COMMAND_RESULT);
  });

  it("puts every fact that applies after the old result, in a fixed order", () => {
    const result = resultOf("cd /testbed && python -m pytest 2>&1 | tail -40", "npm test");
    assert.equal(
      result,
      [
        REJECTED_COMMAND_RESULT,
        REJECTED_FACTS_LEAD,
        `- ${REJECTED_FACT_TEXTS.folder(FOLDER)}`,
        `- ${REJECTED_FACT_TEXTS.plain}`,
        `- ${REJECTED_FACT_TEXTS.tests("npm test")}`,
      ].join("\n"),
    );
  });

  it("states facts only: no guess of why, neutral about who the user is, no product", () => {
    const texts = [
      REJECTED_FACTS_LEAD,
      REJECTED_FACT_TEXTS.folder("x"),
      REJECTED_FACT_TEXTS.plain,
      REJECTED_FACT_TEXTS.tests("x"),
    ].join(" ");
    assert.equal(/because|reason|wants?|prefers?|instead|should|please|why/i.test(texts), false);
    assert.equal(/cabinet|doctor|lawyer|patient|client|company|developer/i.test(texts), false);
    // eslint-disable-next-line no-control-regex
    assert.equal(/[^\x00-\x7f]/.test(texts), false, "plain English characters");
  });
});

// The panel, with a scripted model and a played terminal.

let parent: string;
let stub: Stub;
const stores: FileStore[] = [];
const sessions: ChatSession[] = [];
const SECRET = "REJECTED-SECRET-5c1e";

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-rejected-")));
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
  available(): boolean {
    return true;
  }
  posixShell(): boolean {
    return true;
  }
  start(line: string): Promise<RunningCommand | undefined> {
    this.starts.push(line);
    const end: CommandEnd = { kind: "exit", code: 0 };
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

/** A model that asks for one command, then reads what came back in the next request. */
function model(command: string, bodies: ChatBody[]): NonNullable<SessionOptions["send"]> {
  let at = 0;
  return ((_options, body, handlers): Promise<ChatResult> => {
    bodies.push(JSON.parse(JSON.stringify(body)) as ChatBody);
    handlers.onFirstEvent();
    at += 1;
    if (at > 1) {
      handlers.onText("Understood.");
      return Promise.resolve({ outcome: "complete", phase: "answering", durationMs: 1 });
    }
    return Promise.resolve({
      outcome: "complete",
      phase: "answering",
      durationMs: 1,
      toolCalls: [{ id: "call_0", name: RUN_COMMAND, arguments: JSON.stringify({ command }) }],
    });
  }) as typeof streamChat;
}

let counter = 0;

/** Runs one message whose command the user rejects; returns what the model read back. */
async function rejectOne(
  command: string,
  options: { rejectedFacts?: boolean; packageJson?: string } = {},
): Promise<{ result: string; project: string; host: Host; terminal: Terminal }> {
  counter += 1;
  const project = path.join(parent, `project-${counter}`);
  await fs.mkdir(project, { recursive: true });
  if (options.packageJson !== undefined) {
    await fs.writeFile(path.join(project, "package.json"), options.packageJson);
  }
  const store = new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  const terminal = new Terminal();
  const host = new Host(store, new Project(project, terminal));
  const bodies: ChatBody[] = [];
  const session = new ChatSession(host, {
    answerUpdateMs: 5,
    saveEveryMs: 20,
    send: model(command, bodies),
    ...(options.rejectedFacts === undefined ? {} : { rejectedFacts: options.rejectedFacts }),
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model: "cabinet-chat" });
  const sending = session.receive({ type: "send", text: `run it ${SECRET}` });
  const started = Date.now();
  let ask: number | undefined;
  while (ask === undefined) {
    if (Date.now() - started > 5000) {
      throw new Error("timed out");
    }
    const last = host.posted.filter((message) => message.type === "state").pop();
    if (last?.type === "state") {
      const turn = last.state.turns.at(-1);
      const calls = turn?.role === "assistant" ? (turn.steps ?? []).flatMap((r) => r.calls) : [];
      ask = calls.find((call) => call.command?.state === "asking")?.command?.ask;
    }
    if (ask === undefined) {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
  }
  await session.receive({ type: "commandReject", ask });
  await sending;
  const second = bodies[1];
  assert.ok(second !== undefined, "the model was asked again after the rejection");
  const tool = second.messages.filter((message) => message.role === "tool").pop();
  assert.ok(tool !== undefined && typeof tool.content === "string");
  return { result: tool.content, project, host, terminal };
}

describe("the panel's rejected command", () => {
  it("is off for a session built without the option", async () => {
    assert.equal(REJECTED_FACTS, false);
    const { result, terminal } = await rejectOne("cd /testbed && pytest | head", {
      packageJson: '{"scripts":{"test":"node --test"}}\n',
    });
    assert.equal(result, REJECTED_COMMAND_RESULT);
    assert.deepEqual(terminal.starts, [], "a rejected command never starts");
  });

  it("adds the folder, the one command and the project's test command when on", async () => {
    const { result, project, terminal } = await rejectOne("cd /testbed && pytest | head", {
      rejectedFacts: true,
      packageJson: '{"scripts":{"test":"node --test"}}\n',
    });
    assert.equal(
      result,
      [
        REJECTED_COMMAND_RESULT,
        REJECTED_FACTS_LEAD,
        `- ${REJECTED_FACT_TEXTS.folder(project)}`,
        `- ${REJECTED_FACT_TEXTS.plain}`,
        `- ${REJECTED_FACT_TEXTS.tests("npm test")}`,
      ].join("\n"),
    );
    assert.deepEqual(terminal.starts, [], "a rejected command never starts");
  });

  it("adds no test command when the project has none, nor for the test command itself", async () => {
    const none = await rejectOne("pytest -x", { rejectedFacts: true });
    assert.equal(none.result, REJECTED_COMMAND_RESULT);
    const placeholder = await rejectOne("pytest -x", {
      rejectedFacts: true,
      packageJson: '{"scripts":{"test":"echo \\"Error: no test specified\\" && exit 1"}}\n',
    });
    assert.equal(placeholder.result, REJECTED_COMMAND_RESULT);
    const itself = await rejectOne("npm test", {
      rejectedFacts: true,
      packageJson: '{"scripts":{"test":"node --test"}}\n',
    });
    assert.equal(itself.result, REJECTED_COMMAND_RESULT);
  });

  it("is on in the panel and in the bench, which plays the panel", () => {
    for (const file of ["src/panel.ts", "test/bench/context-bench.ts"]) {
      assert.match(readText(file), /\brejectedFacts: true,/, file);
    }
  });

  it("writes no command, folder or fact in the log", async () => {
    const { host, project } = await rejectOne(`cat /elsewhere/${SECRET}.txt | head`, {
      rejectedFacts: true,
      packageJson: '{"scripts":{"test":"node --test"}}\n',
    });
    const text = host.logs.map((record) => formatCallLine(record, new Date(0))).join("\n");
    assert.ok(text.length > 0);
    for (const word of [SECRET, project, "elsewhere", "head", "npm test", REJECTED_FACTS_LEAD]) {
      assert.equal(text.includes(word), false, word);
    }
  });
});
