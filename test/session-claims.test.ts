/**
 * Lot M1 (D-137): the panel holds an answer's claims against its steps. The line under the answer
 * in every mode; one correction step in Accept edits and Auto, never two, never in Manual or Plan;
 * what is saved; `call=claims` with counts only. A scripted model and a played terminal, no editor
 * and no network.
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
import { parseConversation, serializeConversation } from "../src/history";
import { formatCallLine, type CallRecord } from "../src/log";
import { CLAIMS_PANEL } from "../src/messages";
import type { HostMessage, ViewState, ViewTurn } from "../src/protocol";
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
import {
  STUB_CHECKED_TEXT,
  STUB_CLAIM_TEXT,
  STUB_CORRECTION_LEAD,
  startStub,
  type Stub,
} from "./stub-gateway/stub";
import { correctionText } from "../src/claims";

let parent: string;
let stub: Stub;
const stores: FileStore[] = [];
const sessions: ChatSession[] = [];

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-claims-")));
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
type Step = Call[] | { text: string };

const run = (command: string): Call => ({ name: RUN_COMMAND, args: { command } });
const read = (file: string): Call => ({ name: "read_file", args: { path: file } });
const edit = (file: string, from: string, to: string): Call => ({
  name: "propose_edit",
  args: { path: file, old_text: from, new_text: to },
});
const says = (text: string): Step => ({ text });

function model(steps: Step[], bodies: ChatBody[]): NonNullable<SessionOptions["send"]> {
  let at = 0;
  return ((_options, body, handlers, _signal, log): Promise<ChatResult> => {
    bodies.push(JSON.parse(JSON.stringify(body)) as ChatBody);
    handlers.onFirstEvent();
    const step = steps[Math.min(at, steps.length - 1)]!;
    at += 1;
    log({ call: "chat", durationMs: 1, status: 200 });
    if (!Array.isArray(step)) {
      handlers.onText(step.text);
      return Promise.resolve({
        outcome: "complete",
        phase: "answering",
        durationMs: 1,
        finish: "stop",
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
  project: Project;
  bodies: ChatBody[];
}

let counter = 0;

async function setup(
  steps: Step[] | "stub",
  options: { mode?: string; end?: CommandEnd } = {},
): Promise<Setup> {
  counter += 1;
  const root = path.join(parent, `project-${counter}`);
  await fs.mkdir(path.join(root, "src"), { recursive: true });
  await fs.writeFile(path.join(root, "package.json"), '{"scripts":{"test":"node --test"}}\n');
  await fs.writeFile(path.join(root, "src", "a.js"), "const a = 1;\n");
  await fs.writeFile(path.join(root, "src", "tote.js"), "export const toteSize = 3;\n");
  const store = new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  const project = new Project(root, new Terminal(options.end ?? { kind: "exit", code: 0 }));
  const host = new Host(store, project);
  const bodies: ChatBody[] = [];
  const session = new ChatSession(host, {
    answerUpdateMs: 5,
    saveEveryMs: 20,
    ...(steps === "stub" ? {} : { send: model(steps, bodies) }),
    pauses: { resendMs: 0, retryMs: [0, 0] },
    sleep: () => Promise.resolve(),
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model: "cabinet-chat" });
  await session.receive({ type: "selectMode", mode: options.mode ?? "edit" });
  return { host, session, project, bodies };
}

/** Sends a message and clicks Run on every command card, as the user would. */
async function send(given: Setup, text: string): Promise<void> {
  const sending = given.session.receive({ type: "send", text });
  const answered = new Set<number>();
  let done = false;
  void sending.then(() => {
    done = true;
  });
  while (!done) {
    const turn = given.host.state().turns.at(-1);
    const calls =
      turn?.role === "assistant" ? (turn.steps ?? []).flatMap((round) => round.calls) : [];
    const card = calls.find((call) => call.command?.state === "asking")?.command;
    if (card?.ask !== undefined && !answered.has(card.ask)) {
      answered.add(card.ask);
      await given.session.receive({ type: "commandRun", ask: card.ask });
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  await sending;
}

function lastAnswer(given: Setup): Extract<ViewTurn, { role: "assistant" }> {
  const turn = given.host.state().turns.at(-1);
  assert.ok(turn?.role === "assistant");
  return turn;
}

function claimLogs(given: Setup): CallRecord[] {
  return given.host.logs.filter((record) => record.call === "claims");
}

const change: Step[] = [[read("src/a.js")], [edit("src/a.js", "const a = 1;", "const a = 2;")]];

describe("a claimed test run that never happened", () => {
  it("is sent back once in Accept edits, and the model runs the tests", async () => {
    const given = await setup([
      ...change,
      says("I changed src/a.js and all tests pass."),
      [run("npm test")],
      says("I changed src/a.js; the tests pass."),
    ]);
    await send(given, "change a");
    assert.equal(given.bodies.length, 5, "read, edit, the claim, the run, the answer");
    const sent = given.bodies[3]!.messages;
    assert.deepEqual(sent.at(-2), {
      role: "assistant",
      content: "I changed src/a.js and all tests pass.",
    });
    assert.equal(sent.at(-1)?.role, "user");
    assert.match(
      String(sent.at(-1)?.content),
      /^\[The editor checked your answer against what was really done: your answer says the tests pass, but no test run happened after your last change\./,
    );
    const view = lastAnswer(given);
    assert.equal(view.claims, undefined, "the second answer's claim holds");
    const shown = (view.steps ?? []).map((round) => round.sentBack).filter(Boolean);
    assert.deepEqual(shown, [
      `${CLAIMS_PANEL.sentBack} This answer says the tests pass, but no test run happened after the last change.`,
    ]);
    const answer = given.session.conversation.turns[1];
    assert.ok(answer?.role === "assistant");
    assert.deepEqual(answer.claims, { faults: [], corrected: 1 });
    assert.equal(answer.text, "I changed src/a.js; the tests pass.");
    assert.deepEqual(
      claimLogs(given).map((record) => [record.contradicted, record.unproved, record.corrected]),
      [
        [0, 1, 1],
        [0, 0, undefined],
      ],
      "the answer sent back, then the second answer's claims",
    );
  });

  it("is never sent back twice: the line stays under the second answer", async () => {
    const given = await setup([...change, says("All tests pass.")]);
    await send(given, "change a");
    assert.equal(given.bodies.length, 4, "read, edit, the claim, the claim again");
    const view = lastAnswer(given);
    assert.deepEqual(view.claims, {
      line: "This answer says the tests pass, but no test run happened after the last change.",
    });
    const answer = given.session.conversation.turns[1];
    assert.ok(answer?.role === "assistant");
    assert.equal(answer.claims?.corrected, 1);
    assert.equal(answer.claims?.faults[0]?.kind, "check_not_run");
  });

  it("is sent back once in Auto too, here for tests that failed", async () => {
    const given = await setup([...change, [run("npm test")], says("Done: all tests pass.")], {
      mode: "auto",
      end: { kind: "exit", code: 1 },
    });
    await send(given, "change a");
    assert.equal(given.bodies.length, 5, "read, edit, run, the claim, the claim again");
    assert.deepEqual(lastAnswer(given).claims, {
      line: "This answer says the tests pass, but the last test run after the last change failed (npm test, exit code 1).",
      contradicted: true,
    });
  });
});

describe("the stub's scenario of the human test", () => {
  it("claims a test run, is sent back once, runs the tests and tells their end", async () => {
    const given = await setup("stub");
    await send(given, "[stub:agent-claims:src/a.js] change the first line");
    const answer = given.session.conversation.turns[1];
    assert.ok(answer?.role === "assistant");
    assert.equal(answer.text, STUB_CHECKED_TEXT);
    assert.deepEqual(answer.claims, { faults: [], corrected: 1 });
    const rounds = answer.steps ?? [];
    const back = rounds.find((round) => round.correction !== undefined);
    assert.equal(back?.text, STUB_CLAIM_TEXT);
    assert.ok(back?.correction?.startsWith(STUB_CORRECTION_LEAD));
    assert.deepEqual(
      rounds.flatMap((round) => round.calls.map((call) => call.name)),
      ["read_file", "propose_edit", RUN_COMMAND],
    );
    const view = lastAnswer(given);
    assert.equal(view.claims, undefined);
    assert.equal(view.check?.line, "Tests passed after the last change: npm test (exit code 0).");
  });

  it("starts its lead as the panel's correction does", () => {
    assert.ok(correctionText([{ kind: "no_change" }]).startsWith(STUB_CORRECTION_LEAD));
  });
});

describe("Manual and Plan get the line only", () => {
  it("Manual: a report of work with no change, and P8a's line under it", async () => {
    const given = await setup([says("I updated src/a.js and all tests pass.")], {
      mode: "manual",
    });
    await send(given, "change a");
    assert.equal(given.bodies.length, 1, "no correction step");
    const view = lastAnswer(given);
    assert.deepEqual(view.claims, {
      line: "This answer says it made changes, but no change was applied in it. It also says the tests pass, but no test run happened after the last change.",
      contradicted: true,
    });
    assert.equal(
      view.check?.line,
      "Not checked: this answer changed no file, and no test, build or lint ran.",
    );
  });

  it("Plan: no work is held against it, an unproved check is said", async () => {
    const given = await setup([says("I updated src/a.js and all tests pass.")], { mode: "plan" });
    await send(given, "plan a change");
    assert.equal(given.bodies.length, 1);
    assert.deepEqual(lastAnswer(given).claims, {
      line: "This answer says the tests pass, but no test run happened after the last change.",
    });
  });
});

describe("the other claims, against the project", () => {
  it("says a word said gone that a file still names", async () => {
    const given = await setup([...change, says("I replaced tote with crate everywhere.")]);
    await send(given, "rename tote to crate");
    assert.deepEqual(lastAnswer(given).claims, {
      line: "This answer says tote is gone, but 1 file still names it (src/tote.js).",
      contradicted: true,
    });
  });

  it("says nothing of an answer that claims nothing, and logs nothing", async () => {
    const given = await setup([says("The file holds one constant.")]);
    await send(given, "what is in a?");
    assert.equal(lastAnswer(given).claims, undefined);
    assert.equal(lastAnswer(given).check, undefined);
    assert.deepEqual(claimLogs(given), []);
  });

  it("does not call a file unchanged when a command may have written it", async () => {
    const given = await setup([[run("node build.js")], says("I updated dist/app.js.")], {
      mode: "manual",
    });
    // What the build would have written; the played terminal writes nothing.
    await fs.mkdir(path.join(given.project.root, "dist"));
    await fs.writeFile(path.join(given.project.root, "dist", "app.js"), "built\n");
    await send(given, "build");
    assert.equal(lastAnswer(given).claims, undefined);
  });

  it("says a file the answer worked on that does not exist", async () => {
    const given = await setup([[run("node build.js")], says("I updated dist/app.js.")], {
      mode: "manual",
    });
    await send(given, "build");
    assert.deepEqual(lastAnswer(given).claims, {
      line: "This answer says it worked on dist/app.js, but that file does not exist.",
      contradicted: true,
    });
  });
});

describe("what is saved and logged", () => {
  it("keeps the correction and the record through a save", async () => {
    const given = await setup([
      ...change,
      says("I changed src/a.js and all tests pass."),
      says("I changed src/a.js; I did not run the tests."),
    ]);
    await send(given, "change a");
    const back = parseConversation(serializeConversation(given.session.conversation));
    const answer = back?.turns[1];
    assert.ok(answer?.role === "assistant");
    assert.deepEqual(answer.claims, { faults: [], corrected: 1 });
    const corrected = (answer.steps ?? []).find((round) => round.correction !== undefined);
    assert.equal(corrected?.calls.length, 0);
    assert.deepEqual(corrected?.claims, [{ kind: "check_not_run", check: "tests" }]);
    assert.equal(corrected?.text, "I changed src/a.js and all tests pass.");
  });

  it("puts no file name, command or text in the log", async () => {
    const given = await setup([...change, [run("npm test")], says("All tests pass.")], {
      end: { kind: "exit", code: 1 },
    });
    await send(given, "change a");
    const lines = claimLogs(given).map(lineOf);
    assert.ok(lines.length >= 2);
    for (const line of lines) {
      assert.match(line, /call=claims/);
      assert.match(line, /contradicted=1/);
      assert.equal(/a\.js|npm|tests pass|exit code/.test(line), false, line);
    }
  });
});
