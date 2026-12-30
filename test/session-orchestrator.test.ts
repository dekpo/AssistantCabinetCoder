/**
 * Lot M4 (D-140): the orchestrator in the panel's session. A mission of two requirements or more is
 * worked one requirement at a time: a focused system message and `finish_requirement`, the
 * requirement's checks after its step, a failed check sent back once with its evidence, then
 * blocked; a step that ended with nothing nudged once; the gate and its line on the card; the final
 * text asked after it. Stop, a reload in the middle, a message joined during the work, a rewind,
 * and Undo inside a mission. A scripted model and a played terminal, no editor, no network.
 */
import assert from "node:assert/strict";
import { promises as fs, readFileSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import type { ChatResult, streamChat } from "../src/chat";
import type { CommandEnd, CommandRunner, RunningCommand } from "../src/commands";
import type { ChatBody, Conversation } from "../src/conversation";
import { parseConversation, serializeConversation } from "../src/history";
import { DECOMPOSITION_LEAD, type Requirement } from "../src/ledger";
import { formatCallLine, type CallRecord } from "../src/log";
import { ORCHESTRATOR_PANEL, VERIFY_PANEL, describeFocus } from "../src/messages";
import { FINISH_REQUIREMENT, INHERITED_NOTE, focusText } from "../src/orchestrator";
import type { HostMessage, ViewMission, ViewState } from "../src/protocol";
import {
  ChatSession,
  type SessionHost,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
  type UndoOutcome,
} from "../src/session";
import { planUndo, type AppliedEdit } from "../src/modes";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import type { EditDecision, EditProposal } from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import {
  STUB_AGENTS,
  STUB_EDIT_SUFFIX,
  STUB_FOCUS_PATTERN,
  STUB_ORCHESTRATOR_DONE,
  startStub,
  type Stub,
} from "./stub-gateway/stub";

let parent: string;
let stub: Stub;
let agentsStub: Stub;
const stores: FileStore[] = [];
const sessions: ChatSession[] = [];

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-orchestrator-")));
  stub = await startStub({ loopStepMs: 0 });
  agentsStub = await startStub({ agents: STUB_AGENTS });
});

after(async () => {
  sessions.forEach((session) => session.stop());
  await Promise.all(sessions.map((session) => session.flush()));
  await Promise.all(stores.map((store) => store.idle()));
  await stub.close();
  await agentsStub.close();
  closeAgents();
  await fs.rm(parent, { recursive: true, force: true });
});

/** The window's terminal, played: each run of a line ends as `plays` says (`undefined`: never). */
class Terminal implements CommandRunner {
  readonly starts: string[] = [];
  onStart: ((line: string) => void) | undefined;
  constructor(public plays: (line: string, run: number) => CommandEnd | undefined) {}
  available(): boolean {
    return true;
  }
  posixShell(): boolean {
    return true;
  }
  start(line: string, _folder: string, onOutput: (piece: string) => void): Promise<RunningCommand> {
    const run = this.starts.length;
    this.starts.push(line);
    const end = this.plays(line, run);
    onOutput(
      end?.kind === "exit" && end.code !== 0
        ? "ℹ tests 2\nℹ fail 1\nAssertionError: 2 !== 3\n"
        : "ℹ tests 2\nℹ fail 0\n",
    );
    this.onStart?.(line);
    let stopped: (end: CommandEnd) => void = () => undefined;
    const ended =
      end === undefined
        ? new Promise<CommandEnd>((resolve) => {
            stopped = resolve;
          })
        : Promise.resolve(end);
    return Promise.resolve({
      ended,
      stop: () => {
        stopped({ kind: "stopped", ended: true });
        return Promise.resolve(true);
      },
    });
  }
}

class Project implements SessionWorkspace {
  readonly fs = nodeWorkspaceFs;
  state: ToolsAvailability = "on";
  constructor(
    readonly root: string,
    readonly commands: Terminal,
  ) {}
  availability(): ToolsAvailability {
    return this.state;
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
    await fs.mkdir(path.dirname(proposal.absolute), { recursive: true });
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
  now = 1_700_000_000_000;
  url = stub.url;
  constructor(
    readonly store: ConversationStore,
    readonly workspace: Project,
  ) {}
  resolve(): Promise<SessionResolution> {
    return Promise.resolve({ ok: true, options: { baseUrl: this.url, timeoutSeconds: 10 } });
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
  states(): ViewState[] {
    return this.posted.flatMap((message) => (message.type === "state" ? [message.state] : []));
  }
  state(): ViewState {
    const last = this.states().pop();
    assert.ok(last !== undefined);
    return last;
  }
  mission(): ViewMission {
    const mission = this.state().mission;
    assert.ok(mission !== undefined, "the card is shown");
    return mission;
  }
}

interface Call {
  name: string;
  args: Record<string, unknown>;
}
type Step = Call[] | { text: string };

const read = (file: string): Call => ({ name: "read_file", args: { path: file } });
const edit = (file: string, from: string, to: string): Call => ({
  name: "propose_edit",
  args: { path: file, old_text: from, new_text: to },
});
const finish = (requirement: string, state = "implemented", note = ""): Call => ({
  name: FINISH_REQUIREMENT,
  args: { requirement, state, note },
});
const says = (text: string): Step => ({ text });

function wanted(text: string, files: string[], sentence: number): Record<string, unknown> {
  return {
    text,
    priority: "must",
    depends_on: [],
    acceptance: [`${text} is done.`],
    files,
    sentences: [sentence],
    test_first: false,
  };
}

const listed = (...requirements: Record<string, unknown>[]): string =>
  JSON.stringify({ requirements });

interface Sent {
  bodies: ChatBody[];
  lists: ChatBody[];
}

function model(
  list: string,
  steps: Step[],
  sent: Sent,
  onStep?: (index: number) => void,
): typeof streamChat {
  let at = 0;
  return ((_options, body, handlers, _signal, log): Promise<ChatResult> => {
    const copy = JSON.parse(JSON.stringify(body)) as ChatBody;
    handlers.onFirstEvent();
    log({ call: "chat", durationMs: 1, status: 200 });
    const done = (text: string): Promise<ChatResult> => {
      handlers.onText(text);
      return Promise.resolve({
        outcome: "complete",
        phase: "answering",
        durationMs: 1,
        finish: "stop",
      });
    };
    if (String(copy.messages[0]?.content ?? "").startsWith(DECOMPOSITION_LEAD)) {
      sent.lists.push(copy);
      return done(list);
    }
    sent.bodies.push(copy);
    onStep?.(sent.bodies.length - 1);
    const step = steps[Math.min(at, steps.length - 1)]!;
    at += 1;
    if (!Array.isArray(step)) {
      return done(step.text);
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
  terminal: Terminal;
  sent: Sent;
  root: string;
  store: FileStore;
}

let counter = 0;

const TOTAL = "export const total = () => 0;\n";
const COUNT = "export const count = () => 0;\n";

async function setup(
  list: string,
  steps: Step[],
  options: {
    plays?: (line: string, run: number) => CommandEnd | undefined;
    orchestrator?: boolean;
    onStep?: (index: number, given: Setup) => void;
    store?: FileStore;
    root?: string;
    agents?: boolean;
    /** The stub's own scenario answers, not the scripted model. */
    real?: boolean;
  } = {},
): Promise<Setup> {
  counter += 1;
  const root = options.root ?? path.join(parent, `project-${counter}`);
  if (options.root === undefined) {
    await fs.mkdir(path.join(root, "src"), { recursive: true });
    await fs.writeFile(
      path.join(root, "package.json"),
      JSON.stringify({ scripts: { test: "node --test" } }),
    );
    await fs.writeFile(path.join(root, "src", "total.js"), TOTAL);
    await fs.writeFile(path.join(root, "src", "count.js"), COUNT);
  }
  const store = options.store ?? new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  const terminal = new Terminal(options.plays ?? (() => ({ kind: "exit", code: 0 })));
  const project = new Project(root, terminal);
  const host = new Host(store, project);
  if (options.agents === true) {
    host.url = agentsStub.url;
  }
  const sent: Sent = { bodies: [], lists: [] };
  const holder: { given?: Setup } = {};
  const session = new ChatSession(host, {
    answerUpdateMs: 5,
    saveEveryMs: 20,
    ...(options.real === true
      ? {}
      : {
          send: model(list, steps, sent, (index) => options.onStep?.(index, holder.given as Setup)),
        }),
    pauses: { resendMs: 0, retryMs: [0, 0] },
    sleep: () => Promise.resolve(),
    offerMission: true,
    offerOrchestrator: options.orchestrator ?? true,
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model: "cabinet-chat" });
  await session.receive({ type: "selectMode", mode: "edit" });
  const given = { host, session, project, terminal, sent, root, store };
  holder.given = given;
  return given;
}

const REQUEST = "Make total add the numbers. Make count give the length.";
const TWO = listed(
  wanted("Make total add the numbers", ["src/total.js"], 1),
  wanted("Make count give the length", ["src/count.js"], 2),
);
const ADD = "(list) => list.reduce((a, b) => a + b, 0)";
const LENGTH = "(list) => list.length";

const system = (body: ChatBody | undefined): string => String(body?.messages[0]?.content ?? "");
const toolNames = (body: ChatBody | undefined): string[] =>
  ((body?.tools ?? []) as { function: { name: string } }[]).map((tool) => tool.function.name);
const missionLines = (given: Setup): string[] =>
  given.host.logs
    .filter((record) => record.call === "mission")
    .map((record) => formatCallLine(record, new Date(0)));

/** The steps of a whole mission done right: R1, then R2, then the final text. */
const RIGHT: Step[] = [
  [read("src/total.js")],
  [edit("src/total.js", "() => 0", ADD)],
  [finish("R1")],
  [read("src/count.js")],
  [edit("src/count.js", "() => 0", LENGTH)],
  [finish("R2")],
  says("total adds the numbers and count gives the length."),
];

describe("a mission of two requirements", () => {
  it("is worked one requirement at a time, each checked, then the gate and the final text", async () => {
    const given = await setup(TWO, RIGHT);
    await given.session.receive({ type: "send", text: REQUEST });

    const bodies = given.sent.bodies;
    assert.equal(bodies.length, 7, "no request after a finish_requirement");
    // R1's steps: its focus and the finishing tool.
    assert.match(
      system(bodies[0]),
      /This step of the mission: R1 only: Make total add the numbers/,
    );
    assert.doesNotMatch(system(bodies[0]), /R2 only/);
    assert.ok(toolNames(bodies[0]).includes(FINISH_REQUIREMENT));
    // R2's steps: the editor's message, then its focus.
    assert.match(system(bodies[3]), /This step of the mission: R2 only/);
    assert.match(
      JSON.stringify(bodies[3]?.messages),
      /The editor took the next requirement of the mission: R2/,
    );
    assert.match(JSON.stringify(bodies[3]?.messages), /Recorded: R1 is implemented/);
    // The final text: asked after the gate, without the finishing tool.
    assert.match(JSON.stringify(bodies[6]?.messages), /Write the final answer for the user/);
    assert.doesNotMatch(system(bodies[6]), /This step of the mission/);
    assert.equal(toolNames(bodies[6]).includes(FINISH_REQUIREMENT), false);

    // The baseline, each requirement's check, then every check once at the gate.
    assert.deepEqual(given.terminal.starts, ["npm test", "npm test", "npm test", "npm test"]);
    assert.equal(
      await fs.readFile(path.join(given.root, "src", "count.js"), "utf8"),
      `export const count = ${LENGTH};\n`,
    );

    // Lot M4b (D-142): the suite passes, but no test was written for either: implemented.
    const card = given.host.mission();
    assert.deepEqual(
      card.requirements.map((requirement) => requirement.state),
      ["implemented", "implemented"],
    );
    assert.equal(card.state, "done");
    assert.equal(card.gate, ORCHESTRATOR_PANEL.gateUnverified);
    const answer = given.host.state().turns.find((turn) => turn.role === "assistant");
    const saved = given.session.conversation.turns.at(-1);
    assert.equal(
      saved?.role === "assistant" ? saved.text : "",
      "total adds the numbers and count gives the length.",
    );
    const lines = (answer?.steps ?? []).flatMap((round) =>
      round.nextStep === undefined ? [] : [round.nextStep],
    );
    assert.deepEqual(lines, [
      describeFocus({ kind: "next", requirement: "R2" }),
      ORCHESTRATOR_PANEL.focusSummary,
    ]);
    // The finishing call's line: the requirement and its state, never its note.
    const finishing = (answer?.steps ?? [])
      .flatMap((round) => round.calls)
      .find((call) => call.label === ORCHESTRATOR_PANEL.toolFinish);
    assert.equal(finishing?.target, "R1: implemented");
    // The log: counts and the gate's word only.
    assert.match(missionLines(given).at(-1) ?? "", /requirements=2 verified=0 .*gate=unverified/);
    for (const line of missionLines(given)) {
      assert.doesNotMatch(line, /total|count|npm/);
    }
  });

  // Lot M4b (D-142): "verifies" became "passes its check": no test was written for it.
  it("sends a failed check back once with its evidence, and the second attempt passes its check", async () => {
    const given = await setup(
      TWO,
      [
        [read("src/total.js")],
        [edit("src/total.js", "() => 0", "(list) => list.length")],
        [finish("R1")],
        [edit("src/total.js", "(list) => list.length", ADD)],
        [finish("R1")],
        [read("src/count.js")],
        [edit("src/count.js", "() => 0", LENGTH)],
        [finish("R2")],
        says("Both are done."),
      ],
      { plays: (_line, run) => ({ kind: "exit", code: run === 1 ? 1 : 0 }) },
    );
    await given.session.receive({ type: "send", text: REQUEST });
    const retry = JSON.stringify(given.sent.bodies[3]?.messages);
    assert.match(
      retry,
      /The editor checked R1 and a check does not pass: npm test: failed \(exit code 1\)/,
    );
    assert.match(retry, /AssertionError: 2 !== 3/);
    assert.match(retry, /attempt 2 of 2 for R1/);
    assert.match(system(given.sent.bodies[3]), /R1 only/);
    const card = given.host.mission();
    assert.deepEqual(
      card.requirements.map((requirement) => requirement.state),
      ["implemented", "implemented"],
    );
    const answer = given.host.state().turns.find((turn) => turn.role === "assistant");
    assert.ok(
      answer?.steps?.some(
        (round) => round.nextStep === describeFocus({ kind: "retry", requirement: "R1" }),
      ),
    );
  });

  it("blocks a requirement whose check fails twice, goes on with the other, and the gate says it", async () => {
    const given = await setup(
      TWO,
      [
        [read("src/total.js")],
        [edit("src/total.js", "() => 0", "(list) => list.length")],
        [finish("R1")],
        [edit("src/total.js", "(list) => list.length", "(list) => list.length + 1")],
        [finish("R1")],
        [read("src/count.js")],
        [edit("src/count.js", "() => 0", LENGTH)],
        [finish("R2")],
        says("count is done; total still fails its test."),
      ],
      { plays: (_line, run) => ({ kind: "exit", code: run === 1 || run === 2 ? 1 : 0 }) },
    );
    await given.session.receive({ type: "send", text: REQUEST });
    const card = given.host.mission();
    assert.equal(card.requirements[0]?.state, "blocked");
    assert.match(card.requirements[0]?.note ?? "", /npm test: failed \(exit code 1\)/);
    // Lot M4b (D-142): no test was written for R2: implemented.
    assert.equal(card.requirements[1]?.state, "implemented");
    assert.equal(card.gate, ORCHESTRATOR_PANEL.gateIncomplete);
    assert.match(JSON.stringify(given.sent.bodies.at(-1)?.messages), /- R1: blocked/);
    assert.match(missionLines(given).at(-1) ?? "", /blocked=1 .*gate=incomplete/);
  });

  it("takes the model's blocked with its sentence, and runs no check of it", async () => {
    const given = await setup(TWO, [
      [read("src/total.js")],
      [finish("R1", "blocked", "It needs a database the project does not have.")],
      [read("src/count.js")],
      [edit("src/count.js", "() => 0", LENGTH)],
      [finish("R2")],
      says("count is done; total needs a database."),
    ]);
    await given.session.receive({ type: "send", text: REQUEST });
    const card = given.host.mission();
    assert.equal(card.requirements[0]?.state, "blocked");
    assert.equal(card.requirements[0]?.note, "It needs a database the project does not have.");
    assert.equal(given.terminal.starts.length, 3, "the baseline, R2's check, the gate's");
  });

  it("nudges a step that ended without a change or its finish, once", async () => {
    const given = await setup(TWO, [
      [read("src/total.js")],
      says("I looked at total."),
      [edit("src/total.js", "() => 0", ADD)],
      [finish("R1")],
      [read("src/count.js")],
      [edit("src/count.js", "() => 0", LENGTH)],
      [finish("R2")],
      says("Both are done."),
    ]);
    await given.session.receive({ type: "send", text: REQUEST });
    assert.match(
      JSON.stringify(given.sent.bodies[2]?.messages),
      /Your step ended without a change and without finish_requirement for R1/,
    );
    // Lot M4b (D-142): no test was written for it: implemented.
    assert.equal(given.host.mission().requirements[0]?.state, "implemented");
  });

  it("refuses a finish of another requirement, and the step goes on", async () => {
    const given = await setup(TWO, [
      [read("src/total.js")],
      [finish("R2")],
      [edit("src/total.js", "() => 0", ADD)],
      [finish("R1")],
      [read("src/count.js")],
      [edit("src/count.js", "() => 0", LENGTH)],
      [finish("R2")],
      says("Both are done."),
    ]);
    await given.session.receive({ type: "send", text: REQUEST });
    assert.match(
      JSON.stringify(given.sent.bodies[2]?.messages),
      /the requirement of this step is R1/,
    );
    // Lot M4b (D-142): no test was written for either: implemented.
    assert.deepEqual(
      given.host.mission().requirements.map((requirement) => requirement.state),
      ["implemented", "implemented"],
    );
  });

  // Lot M4b (D-142): a test written in a requirement's own step is its proof, and nobody else's.
  it("verifies a requirement whose own step wrote a test for it, and only that one", async () => {
    const given = await setup(TWO, [
      [read("src/total.js")],
      [edit("src/total.js", "() => 0", ADD)],
      [edit("test/total.test.js", "", "require('node:test');\n")],
      [finish("R1")],
      [read("src/count.js")],
      [edit("src/count.js", "() => 0", LENGTH)],
      [finish("R2")],
      says("total adds the numbers and count gives the length."),
    ]);
    await given.session.receive({ type: "send", text: REQUEST });
    const card = given.host.mission();
    assert.deepEqual(
      card.requirements.map((requirement) => requirement.state),
      ["verified", "implemented"],
    );
    assert.equal(card.gate, ORCHESTRATOR_PANEL.gateUnverified);
    assert.match(card.requirements[0]?.check ?? "", /^Last check: npm test: passed/);
    assert.ok((card.requirements[1]?.check ?? "").endsWith(VERIFY_PANEL.suiteOnly));
    assert.match(missionLines(given).at(-1) ?? "", /verified=1 .*gate=unverified/);
  });

  it("says done when each requirement's own step wrote a test for it", async () => {
    const given = await setup(TWO, [
      [read("src/total.js")],
      [edit("src/total.js", "() => 0", ADD)],
      [edit("test/total.test.js", "", "require('node:test');\n")],
      [finish("R1")],
      [read("src/count.js")],
      [edit("src/count.js", "() => 0", LENGTH)],
      [edit("test/count.test.js", "", "require('node:test');\n")],
      [finish("R2")],
      says("total adds the numbers and count gives the length."),
    ]);
    await given.session.receive({ type: "send", text: REQUEST });
    const card = given.host.mission();
    assert.deepEqual(
      card.requirements.map((requirement) => requirement.state),
      ["verified", "verified"],
    );
    assert.equal(card.gate, ORCHESTRATOR_PANEL.gateVerified);
  });

  it("notes on the card a step that changed only another requirement's files", async () => {
    const given = await setup(TWO, [
      [read("src/count.js")],
      [edit("src/count.js", "() => 0", LENGTH)],
      [finish("R1")],
      [finish("R2")],
      says("Done."),
    ]);
    await given.session.receive({ type: "send", text: REQUEST });
    const card = given.host.mission();
    assert.equal(
      card.requirements[0]?.offTopic,
      ORCHESTRATOR_PANEL.offTopic.replace("{ids}", "R2"),
    );
  });
});

describe("a mission of one requirement", () => {
  it("runs as before, without a focused step or the finishing tool", async () => {
    const given = await setup(listed(wanted("Make total add the numbers", ["src/total.js"], 1)), [
      [read("src/total.js")],
      [edit("src/total.js", "() => 0", ADD)],
      says("total adds."),
    ]);
    await given.session.receive({ type: "send", text: "Make total add the numbers." });
    for (const body of given.sent.bodies) {
      assert.equal(toolNames(body).includes(FINISH_REQUIREMENT), false);
      assert.doesNotMatch(system(body), /This step of the mission: R1 only/);
    }
    assert.equal(given.host.mission().gate, undefined);
  });
});

describe("the option", () => {
  it("is off for a session built without it: the mission runs as in M3", async () => {
    const given = await setup(TWO, [[read("src/total.js")], says("Looked.")], {
      orchestrator: false,
    });
    await given.session.receive({ type: "send", text: REQUEST });
    for (const body of given.sent.bodies) {
      assert.equal(toolNames(body).includes(FINISH_REQUIREMENT), false);
    }
    assert.equal(given.sent.bodies.length, 2);
  });
});

describe("Stop and a reload in the middle of a mission", () => {
  it("ends at once, without the gate, and the card comes back stopped after a reload", async () => {
    const given = await setup(TWO, RIGHT, {
      // The baseline ends; R1's check never ends by itself.
      plays: (_line, run) => (run === 0 ? { kind: "exit", code: 0 } : undefined),
    });
    given.terminal.onStart = () => {
      if (given.terminal.starts.length === 2) {
        setImmediate(() => void given.session.receive({ type: "stop" }));
      }
    };
    await given.session.receive({ type: "send", text: REQUEST });
    await given.session.flush();
    assert.equal(given.sent.bodies.length, 3, "nothing after the Stop");
    const card = given.host.mission();
    assert.equal(card.state, "stopped");
    assert.equal(card.gate, undefined);
    assert.notEqual(card.requirements[0]?.state, "verified");
    assert.equal(card.requirements[1]?.state, "pending");

    const id = given.session.conversation.id;
    await given.store.idle();
    const again = await setup(TWO, RIGHT, { store: given.store, root: given.root });
    await again.session.receive({ type: "openConversation", id });
    const back = again.host.mission();
    assert.equal(back.state, "stopped");
    assert.deepEqual(
      back.requirements.map((requirement) => requirement.state),
      card.requirements.map((requirement) => requirement.state),
    );
  });
});

describe("a message sent during the work", () => {
  it("joins the mission as a decision the next steps read", async () => {
    const given = await setup(TWO, RIGHT, {
      onStep: (index, setup) => {
        if (index === 3) {
          void setup.session.receive({ type: "queue", text: "Also keep the code short." });
        }
      },
    });
    await given.session.receive({ type: "send", text: REQUEST });
    await given.session.flush();
    await given.store.idle();
    const later = given.sent.bodies.slice(5).map(system).join("\n");
    assert.match(later, /Also keep the code short\./);
    const saved = await given.store.loadMission(given.session.conversation.id);
    assert.ok(
      saved[0]?.decisions.some(
        (decision) => decision.kind === "message" && decision.text === "Also keep the code short.",
      ),
    );
  });
});

describe("going back inside a mission", () => {
  it("a rewind of the code puts the files back, the requirements pending, the gate gone", async () => {
    const given = await setup(TWO, RIGHT);
    await given.session.receive({ type: "send", text: REQUEST });
    // Lot M4b (D-142): no test was written: the gate is "unverified", then gone after the rewind.
    assert.equal(given.host.mission().gate, ORCHESTRATOR_PANEL.gateUnverified);
    await given.session.receive({ type: "checkpoint", turn: 0, action: "rewind" });
    assert.equal(await fs.readFile(path.join(given.root, "src", "total.js"), "utf8"), TOTAL);
    assert.equal(await fs.readFile(path.join(given.root, "src", "count.js"), "utf8"), COUNT);
    const card = given.host.mission();
    assert.deepEqual(
      card.requirements.map((requirement) => requirement.state),
      ["pending", "pending"],
    );
    assert.equal(card.gate, undefined);
  });

  it("Undo of one edit puts its file back as before", async () => {
    const given = await setup(TWO, RIGHT);
    await given.session.receive({ type: "send", text: REQUEST });
    const answer = given.host.state().turns.findIndex((turn) => turn.role === "assistant");
    const turn = given.host.state().turns[answer];
    const rounds = turn?.role === "assistant" ? (turn.steps ?? []) : [];
    const round = rounds.findIndex((each) =>
      each.calls.some((call) => call.undo === true && call.target === "src/total.js"),
    );
    assert.ok(round >= 0, "the edit of total can be undone");
    await given.session.receive({ type: "undoEdit", turn: answer, round, call: 0 });
    assert.equal(await fs.readFile(path.join(given.root, "src", "total.js"), "utf8"), TOTAL);
  });
});

describe("the steps the orchestrator opened, saved", () => {
  it("come back with their focus, and a malformed focus is dropped, its line kept", async () => {
    const given = await setup(TWO, RIGHT);
    await given.session.receive({ type: "send", text: REQUEST });
    const text = serializeConversation(given.session.conversation);
    const back = parseConversation(text);
    assert.ok(back !== undefined);
    const focusOf = (conversation: Conversation): unknown[] =>
      conversation.turns.flatMap((turn) =>
        turn.role === "assistant"
          ? (turn.steps ?? [])
              .filter((round) => round.focus !== undefined)
              .map((round) => round.focus)
          : [],
      );
    assert.deepEqual(focusOf(back), [{ kind: "next", requirement: "R2" }, { kind: "summary" }]);
    const raw = JSON.parse(text) as {
      turns: { steps?: { focus?: unknown; nextStep?: string }[] }[];
    };
    for (const turn of raw.turns) {
      for (const round of turn.steps ?? []) {
        if (round.focus !== undefined) {
          round.focus = { kind: "elsewhere", requirement: "R2" };
        }
      }
    }
    const wrong = parseConversation(JSON.stringify(raw));
    assert.ok(wrong !== undefined);
    assert.deepEqual(focusOf(wrong), []);
    const lines = wrong.turns.flatMap((turn) =>
      turn.role === "assistant" ? (turn.steps ?? []).flatMap((round) => round.nextStep ?? []) : [],
    );
    assert.equal(lines.length, 2, "the editor's messages stay");
  });
});

describe("the stub's agent-orchestrator, for the agent's walk", () => {
  it("knows the focused step as the orchestrator writes it", () => {
    const requirement = {
      id: "R12",
      text: "Make one say one",
      priority: "must",
      state: "in_progress",
      dependsOn: [],
      acceptance: ["It says one."],
      files: ["src/one.js"],
      sentences: [1],
      evidence: [],
      attempts: 0,
    } as unknown as Requirement;
    const text = focusText(requirement);
    assert.equal(STUB_FOCUS_PATTERN.exec(text)?.[1], "R12");
    assert.equal(/Its files: (\S+?)[.,](?:\s|$)/.exec(text)?.[1], "src/one.js");
  });

  it("works three requirements one by one through the real stub, then closes", async () => {
    const given = await setup("", [], { real: true });
    const request = [1, 2, 3]
      .map(
        (n) =>
          `[stub:agent-orchestrator:src/${["", "one", "two", "three"][n]}.js] Change file ${n}.`,
      )
      .join(" ");
    for (const name of ["one", "two", "three"]) {
      await fs.writeFile(path.join(given.root, "src", `${name}.js`), `// ${name}\n`);
    }
    await given.session.receive({ type: "send", text: request });
    assert.equal(given.host.mission().requirements.length, 3);
    await given.session.receive({ type: "missionApprove", turn: 0 });
    for (const name of ["one", "two", "three"]) {
      assert.equal(
        await fs.readFile(path.join(given.root, "src", `${name}.js`), "utf8"),
        `// ${name}${STUB_EDIT_SUFFIX}\n`,
      );
    }
    const card = given.host.mission();
    assert.equal(
      card.requirements.some((requirement) =>
        ["pending", "in_progress"].includes(requirement.state),
      ),
      false,
    );
    assert.ok(card.gate !== undefined);
    const last = given.session.conversation.turns.at(-1);
    assert.ok(last?.role === "assistant");
    assert.match(last.text, new RegExp(STUB_ORCHESTRATOR_DONE));
  });

  // Lot M4b (D-142): the stub writes no test, so the human test sees every requirement implemented,
  // the suite's line on each, and the gate "unverified".
  it("writes no test: every requirement ends implemented, the gate unverified", async () => {
    const given = await setup("", [], { real: true });
    const request = ["one", "two"]
      .map((name) => `[stub:agent-orchestrator:src/${name}.js] Change ${name}.js.`)
      .join(" ");
    for (const name of ["one", "two"]) {
      await fs.writeFile(path.join(given.root, "src", `${name}.js`), `// ${name}\n`);
    }
    await given.session.receive({ type: "send", text: request });
    await given.session.receive({ type: "missionApprove", turn: 0 });
    const card = given.host.mission();
    assert.deepEqual(
      card.requirements.map((requirement) => requirement.state),
      ["implemented", "implemented"],
    );
    for (const requirement of card.requirements) {
      assert.ok((requirement.check ?? "").endsWith(VERIFY_PANEL.suiteOnly), requirement.check);
    }
    assert.equal(card.gate, ORCHESTRATOR_PANEL.gateUnverified);
  });

  // Lot M4c (D-143): with the orchestrator off (a careful model), the stub works the whole mission
  // in one loop after the Start, so the human test sees the same files changed without its steps.
  it("works the whole mission in one loop when the orchestrator does not lead it", async () => {
    const given = await setup("", [], { real: true, orchestrator: false });
    const names = ["one", "two", "three"];
    for (const name of names) {
      await fs.writeFile(path.join(given.root, "src", `${name}.js`), `// ${name}\n`);
    }
    const request = names
      .map((name) => `[stub:agent-orchestrator:src/${name}.js] Change ${name}.js.`)
      .join(" ");
    await given.session.receive({ type: "send", text: request });
    await given.session.receive({ type: "missionApprove", turn: 0 });
    for (const name of names) {
      assert.equal(
        await fs.readFile(path.join(given.root, "src", `${name}.js`), "utf8"),
        `// ${name}${STUB_EDIT_SUFFIX}\n`,
      );
    }
    const card = given.host.mission();
    assert.deepEqual(
      card.requirements.map((requirement) => requirement.state),
      ["implemented", "implemented", "implemented"],
    );
    assert.equal(card.gate, undefined);
    const last = given.session.conversation.turns.at(-1);
    assert.ok(last?.role === "assistant");
    assert.equal(
      (last.steps ?? []).some((round) => round.focus !== undefined),
      false,
    );
  });
});

describe("a project's suite that a blocked requirement left failing", () => {
  it("does not send back nor block the next requirement for it, and says why", async () => {
    let root = "";
    const given = await setup(
      TWO,
      [
        [read("src/total.js")],
        [edit("src/total.js", "() => 0", "(list) => list.length")],
        [finish("R1")],
        [edit("src/total.js", "(list) => list.length", "(list) => list.length + 1")],
        [finish("R1")],
        [read("src/count.js")],
        [edit("src/count.js", "() => 0", LENGTH)],
        [finish("R2")],
        says("count is done; total still fails its test."),
      ],
      {
        plays: () => {
          const text = readFileSync(path.join(root, "src", "total.js"), "utf8");
          return { kind: "exit", code: text.includes("length") ? 1 : 0 };
        },
      },
    );
    root = given.root;
    await given.session.receive({ type: "send", text: REQUEST });
    const card = given.host.mission();
    assert.equal(card.requirements[0]?.state, "blocked");
    assert.equal(card.requirements[1]?.state, "implemented");
    assert.equal(card.requirements[1]?.note, `${INHERITED_NOTE} R1`);
    assert.equal(card.gate, ORCHESTRATOR_PANEL.gateIncomplete);
    const asked = given.sent.bodies.map((body) => JSON.stringify(body.messages.at(-1)));
    assert.equal(
      asked.some((text) => text.includes("The editor checked R2")),
      false,
      "R2 is never sent back for R1's failure",
    );
    assert.equal(given.sent.bodies.length, 9, "no relaunch");
  });
});

describe("a test written first that is wrong (found by M3's measure)", () => {
  it("is refused once, then applied when asked again, and no longer proves 'fails before'", async () => {
    const TEST = "test/total.test.js";
    const given = await setup(
      listed({ ...wanted("Make total add the numbers", ["src/total.js"], 1), test_first: true }),
      [
        // The test step: a test written with another runner's words.
        [edit(TEST, "", "describe('total', () => expect(total([1, 2])).toBe(3));\n")],
        says("The test is written."),
        // The implementation: its correction refused once, then applied.
        [
          edit(
            TEST,
            "describe('total', () => expect(total([1, 2])).toBe(3));",
            "test('total', () => {});",
          ),
        ],
        [read(TEST)],
        [
          edit(
            TEST,
            "describe('total', () => expect(total([1, 2])).toBe(3));",
            "test('total', () => {});",
          ),
        ],
        [read("src/total.js")],
        [edit("src/total.js", "() => 0", ADD)],
        says("total adds the numbers; the test now uses node's runner."),
      ],
      // The baseline passes, the new test fails before, then everything passes.
      { plays: (_line, run) => ({ kind: "exit", code: run === 1 ? 1 : 0 }) },
    );
    await given.session.receive({ type: "send", text: "Make total add the numbers." });
    const results = given.sent.bodies.map((body) => JSON.stringify(body.messages.at(-1)));
    assert.ok(
      results.some((text) => text.includes("propose its change once more")),
      "the first correction is refused and says how to go on",
    );
    assert.equal(
      await fs.readFile(path.join(given.root, TEST), "utf8"),
      "test('total', () => {});\n",
      "the second is applied",
    );
    await given.session.flush();
    await given.store.idle();
    const saved = await given.store.loadMission(given.session.conversation.id);
    const requirement = saved.at(-1)?.requirements[0];
    assert.equal(
      requirement?.verification.some((kind) => kind.kind === "test_first"),
      false,
      "the changed tests no longer prove that the work failed before",
    );
  });
});

describe("a role inside a mission", () => {
  it("never removes finish_requirement, which a role without edit still gets", async () => {
    const given = await setup(
      TWO,
      [
        [finish("R1", "blocked", "This role cannot edit.")],
        [finish("R2", "blocked", "This role cannot edit.")],
        says("Nothing could be changed with this role."),
      ],
      { agents: true },
    );
    const started = Date.now();
    while ((given.host.state().roles ?? []).length === 0) {
      assert.ok(Date.now() - started < 5000, "the roles arrive");
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    await given.session.receive({ type: "selectRole", role: "reviewer" });
    await given.session.receive({ type: "send", text: REQUEST });
    const names = toolNames(given.sent.bodies[0]);
    assert.ok(names.includes(FINISH_REQUIREMENT));
    assert.equal(names.includes("propose_edit"), false);
    assert.deepEqual(
      given.host.mission().requirements.map((requirement) => requirement.state),
      ["blocked", "blocked"],
    );
  });
});
