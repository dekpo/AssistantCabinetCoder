/**
 * Lot R6 (D-151, D-150 point 8.1): a mission worked without the orchestrator whose answer ends
 * with a requirement that names a file not done, or a check failed, is sent back once with the
 * ledger's own lines. In R5's traces the checks ran after the model's last answer and nothing told
 * it: `coder-mini` ended task 38 after its first file with two files never created,
 * `qwen4:35b-a3b` left task 50's README undone in both rounds. Never for a requirement that names
 * no file (it asks for the answer's words), never twice in a message, never in Manual; off for a
 * session built without the option (lesson 140). A scripted model and a played terminal.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import type { ChatResult, streamChat } from "../src/chat";
import type { CommandEnd, CommandRunner, RunningCommand } from "../src/commands";
import type { ChatBody } from "../src/conversation";
import { parseConversation, serializeConversation } from "../src/history";
import { DECOMPOSITION_LEAD, type Mission, type Requirement } from "../src/ledger";
import { formatCallLine, type CallRecord } from "../src/log";
import { CLAIMS_PANEL, MISSION_PANEL, describeOpen } from "../src/messages";
import type { HostMessage, ViewMission, ViewState } from "../src/protocol";
import {
  ChatSession,
  RETURN_OPEN_MISSION,
  type SessionHost,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import type { EditDecision, EditProposal } from "../src/tools";
import { closeAgents } from "../src/transport";
import {
  MAX_MISSION_RETURNS,
  MAX_OPEN_NAMED,
  openAtEnd,
  parseOpenRequirements,
  returnText,
  type ChangedFile,
} from "../src/verify";
import { nodeWorkspaceFs } from "../src/workspace";
import { readText } from "./support/repo";
import { startStub, type Stub } from "./stub-gateway/stub";

let parent: string;
let stub: Stub;
const stores: FileStore[] = [];
const sessions: ChatSession[] = [];

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-mission-return-")));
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

/** The window's terminal, played: each run of a line ends as `plays` says (`undefined`: never). */
class Terminal implements CommandRunner {
  readonly starts: string[] = [];
  readonly stops: string[] = [];
  onStart: ((line: string) => void) | undefined;
  constructor(public plays: (line: string, run: number) => CommandEnd | undefined) {}
  available(): boolean {
    return true;
  }
  posixShell(): boolean {
    return true;
  }
  start(line: string, _folder: string, onOutput: (piece: string) => void): Promise<RunningCommand> {
    const run = this.starts.filter((each) => each === line).length;
    this.starts.push(line);
    const end = this.plays(line, run);
    onOutput(
      end?.kind === "exit" && end.code !== 0 ? "ℹ tests 1\nℹ fail 1\n" : "ℹ tests 1\nℹ fail 0\n",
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
        this.stops.push(line);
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
const says = (text: string): Step => ({ text });

function wanted(text: string, files: string[], testFirst: boolean): Record<string, unknown> {
  return {
    text,
    priority: "must",
    depends_on: [],
    acceptance: [`${text} is done.`],
    files,
    sentences: [1],
    test_first: testFirst,
  };
}

const listed = (...requirements: Record<string, unknown>[]): string =>
  JSON.stringify({ requirements });

interface Sent {
  bodies: ChatBody[];
  lists: ChatBody[];
}

function model(list: string, steps: Step[], sent: Sent): typeof streamChat {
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
}

let counter = 0;

async function setup(
  list: string,
  steps: Step[],
  options: {
    mode?: string;
    scripts?: Record<string, string> | undefined;
    plays?: (line: string, run: number) => CommandEnd | undefined;
    /** The switch of the return; absent: the session is built without it. */
    returns?: boolean;
  } = {},
): Promise<Setup> {
  counter += 1;
  const root = path.join(parent, `project-${counter}`);
  await fs.mkdir(path.join(root, "src"), { recursive: true });
  if (options.scripts !== undefined) {
    await fs.writeFile(
      path.join(root, "package.json"),
      JSON.stringify({ scripts: options.scripts }),
    );
  }
  await fs.writeFile(path.join(root, "src", "total.js"), "export const total = () => 0;\n");
  const store = new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  const terminal = new Terminal(options.plays ?? (() => ({ kind: "exit", code: 0 })));
  const project = new Project(root, terminal);
  const host = new Host(store, project);
  const sent: Sent = { bodies: [], lists: [] };
  const session = new ChatSession(host, {
    answerUpdateMs: 5,
    saveEveryMs: 20,
    send: model(list, steps, sent),
    pauses: { resendMs: 0, retryMs: [0, 0] },
    sleep: () => Promise.resolve(),
    offerMission: true,
    ...(options.returns === undefined ? {} : { returnOpenMission: options.returns }),
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model: "cabinet-chat" });
  await session.receive({ type: "selectMode", mode: options.mode ?? "edit" });
  return { host, session, project, terminal, sent, root };
}

/** The newest answer of the thread: its lines "sent back" and its text. */
function lastAnswer(given: Setup): { sentBack: string[]; text: string } {
  const turn = given.host.state().turns.at(-1);
  assert.ok(turn !== undefined && turn.role === "assistant");
  return {
    sentBack: (turn.steps ?? []).flatMap((round) =>
      round.sentBack === undefined ? [] : [round.sentBack],
    ),
    text: JSON.stringify(turn.blocks),
  };
}

const lastUser = (body: ChatBody | undefined): string => {
  const users = (body?.messages ?? []).filter((message) => message.role === "user");
  return String(users[users.length - 1]?.content ?? "");
};

const TWO = listed(
  wanted("Add a mean", ["src/mean.js"], false),
  wanted("Add a median", ["src/median.js"], false),
);
const MEAN = edit("src/mean.js", "", "export const mean = () => 0;\n");
const MEDIAN = edit("src/median.js", "", "export const median = () => 0;\n");
const REQUEST = "Add a mean. Add a median.";

function requirement(id: string, given: Partial<Requirement> = {}): Requirement {
  return {
    id,
    text: `Do ${id}`,
    priority: "must",
    dependsOn: [],
    acceptance: [],
    verification: [],
    files: [`src/${id}.js`],
    sentences: [0],
    state: "pending",
    evidence: [],
    ...given,
  };
}

function missionOf(...requirements: Requirement[]): Mission {
  return {
    format: 1,
    id: "m1",
    conversationId: "c1",
    request: "Do it.",
    sentences: ["Do it."],
    requirements,
    decisions: [],
    state: "running",
    attempts: 1,
    askedAt: 0,
  } as unknown as Mission;
}

const changed = (...paths: string[]): ChangedFile[] =>
  paths.map((file) => ({ path: file, created: false, step: "work" }));

const failed = (at: number, outcome: "failed" | "interrupted" | "passed" = "failed") => ({
  kind: "command" as const,
  outcome,
  at,
  afterLastEdit: true,
  command: "npm test",
  exit: outcome === "passed" ? 0 : 1,
  outputTail: "not ok 1 - adds",
});

describe("the requirements open when a mission's work ended", () => {
  it("names one whose files no change reached, and one whose newest check fails", () => {
    const mission = missionOf(
      requirement("R1"),
      requirement("R2"),
      requirement("R3", { evidence: [failed(5)] }),
      requirement("R4", { evidence: [failed(5, "interrupted")] }),
      requirement("R5", { evidence: [failed(5), failed(6, "passed")] }),
    );
    assert.deepEqual(openAtEnd(mission, changed("src/R1.js", "src/R3.js", "src/R5.js")), [
      { requirement: "R2", kind: "not_done" },
      { requirement: "R3", kind: "check_failed" },
      { requirement: "R4", kind: "check_stopped" },
    ]);
  });

  it("never names a requirement with no file: it asks for the answer's words", () => {
    const mission = missionOf(
      requirement("R1", { files: [] }),
      requirement("R2", { files: [], evidence: [failed(5)] }),
    );
    assert.deepEqual(openAtEnd(mission, []), []);
  });

  it("never calls not done a requirement that names a pattern or a folder (the measure's false returns)", () => {
    const mission = missionOf(
      requirement("R1", { files: ["src/**/*.ts"] }),
      requirement("R2", { files: ["src/"] }),
      requirement("R3", { files: ["src/R3.js", "**/*.test.ts"] }),
      requirement("R4", { files: ["src/**/*"], evidence: [failed(5)] }),
      requirement("R5", { files: ["src"] }),
      requirement("R6", { files: ["src\\lib\\"] }),
    );
    // R4's run check failed: that is read whatever its files are named.
    assert.deepEqual(openAtEnd(mission, []), [{ requirement: "R4", kind: "check_failed" }]);
  });

  it("leaves the deferred, the blocked and the verified alone, and a check before the last edit", () => {
    const mission = missionOf(
      requirement("R1", { state: "deferred" }),
      requirement("R2", { state: "blocked" }),
      requirement("R3", { state: "verified" }),
      requirement("R4", { state: "implemented" }),
      requirement("R5", { evidence: [{ ...failed(5), afterLastEdit: false }] }),
    );
    assert.deepEqual(openAtEnd(mission, changed("src/R5.js")), []);
  });

  it("says the ledger's own lines, a failed check once with the end of its output", () => {
    const mission = missionOf(
      requirement("R1"),
      requirement("R2", { evidence: [failed(5)] }),
      requirement("R3", { evidence: [failed(5)] }),
    );
    const text = returnText(mission, openAtEnd(mission, changed("src/R2.js", "src/R3.js")));
    assert.match(text, /^\[The editor ran the mission's checks after your answer/);
    assert.match(text, /- R1 is not done: no change was made to src\/R1\.js\./);
    assert.match(text, /- A check of R2, R3 does not pass: npm test: failed \(exit code 1\)\./);
    assert.equal(text.split("not ok 1 - adds").length, 2, "the output's end is said once");
    assert.match(text, /or say plainly in your answer what is not done and why\.\]$/);
    assert.equal(/[^\x20-\x7e\n]/.test(text), false);
  });

  it("names a bounded number of requirements and counts the others", () => {
    const many = Array.from({ length: MAX_OPEN_NAMED + 3 }, (_, index) =>
      requirement(`R${index + 1}`),
    );
    const text = returnText(missionOf(...many), openAtEnd(missionOf(...many), []));
    assert.equal(text.split(" is not done: ").length - 1, MAX_OPEN_NAMED);
    assert.match(text, /- 3 more requirements are not done\./);
  });

  it("reads its saved list strictly", () => {
    const open = [
      { requirement: "R2", kind: "not_done" },
      { requirement: "R10", kind: "check_failed" },
    ];
    assert.deepEqual(parseOpenRequirements(open), open);
    for (const wrong of [
      undefined,
      [],
      "R1",
      [{ requirement: "R0", kind: "not_done" }],
      [{ requirement: "R1", kind: "other" }],
      [{ requirement: "src/a.js", kind: "not_done" }],
      [null],
      Array.from({ length: 31 }, () => ({ requirement: "R1", kind: "not_done" })),
    ]) {
      assert.equal(parseOpenRequirements(wrong), undefined);
    }
  });

  it("is said to the user in one sentence of ids", () => {
    assert.equal(
      describeOpen([
        { requirement: "R2", kind: "not_done" },
        { requirement: "R3", kind: "not_done" },
        { requirement: "R4", kind: "check_failed" },
        { requirement: "R5", kind: "check_stopped" },
      ]),
      "R2 and R3 were not done; a check of R4 failed; a check of R5 was stopped before its end.",
    );
    assert.equal(describeOpen([{ requirement: "R1", kind: "not_done" }]), "R1 was not done.");
  });
});

describe("a mission's answer that ends with a file never written", () => {
  it("stands as it is for a session built without the option", async () => {
    assert.equal(RETURN_OPEN_MISSION, false);
    const given = await setup(TWO, [[MEAN], says("The mean is there.")]);
    await given.session.receive({ type: "send", text: REQUEST });
    assert.equal(given.sent.bodies.length, 2);
    assert.equal(given.host.mission().requirements[1]?.state, "pending");
    assert.equal(
      given.host.logs.some((record) => record.sentBack !== undefined),
      false,
    );
  });

  it("is sent back once with the ledger's lines, and the work goes on", async () => {
    assert.equal(MAX_MISSION_RETURNS, 1);
    const given = await setup(
      TWO,
      [[MEAN], says("The mean is there."), [MEDIAN], says("Both are there.")],
      { returns: true },
    );
    await given.session.receive({ type: "send", text: REQUEST });
    assert.equal(given.sent.bodies.length, 4);
    const back = lastUser(given.sent.bodies[2]);
    assert.match(back, /^\[The editor ran the mission's checks after your answer/);
    assert.match(back, /- R2 is not done: src\/median\.js does not exist\./);
    assert.doesNotMatch(back, /R1 is not done/);
    // The model's own words stay before it, as an answer.
    const messages = given.sent.bodies[2]?.messages ?? [];
    assert.equal(messages[messages.length - 2]?.content, "The mean is there.");
    await fs.access(path.join(given.root, "src", "median.js"));
    const card = given.host.mission();
    assert.deepEqual(
      card.requirements.map((one) => one.state),
      ["implemented", "implemented"],
    );
    // What the thread shows: the claims' line, with the mission's words.
    const shown = lastAnswer(given);
    assert.deepEqual(shown.sentBack, [`${MISSION_PANEL.missionSentBack} R2 was not done.`]);
    assert.notEqual(MISSION_PANEL.missionSentBack, CLAIMS_PANEL.sentBack);
    assert.ok(shown.text.includes("Both are there."));
    // The log: a count, never an id or a path.
    const line = given.host.logs.map(lineOf).find((one) => one.includes("sent_back="));
    assert.match(line ?? "", /call=mission .*requirements=2 .*sent_back=1/);
    assert.doesNotMatch(line ?? "", /median|R2/);
  });

  it("is never sent back twice in a message", async () => {
    const given = await setup(
      TWO,
      [[MEAN], says("The mean is there."), says("The median is not done: I stopped.")],
      { returns: true },
    );
    await given.session.receive({ type: "send", text: REQUEST });
    assert.equal(given.sent.bodies.length, 3);
    assert.equal(given.host.mission().requirements[1]?.state, "pending");
    assert.ok(lastAnswer(given).text.includes("The median is not done: I stopped."));
  });

  it("is kept with the conversation: the line is there after a reload", async () => {
    const given = await setup(TWO, [[MEAN], says("The mean is there."), says("Not done.")], {
      returns: true,
    });
    await given.session.receive({ type: "send", text: REQUEST });
    await given.session.flush();
    const id = given.host.state().conversationId;
    assert.ok(id !== undefined && id !== null);
    const saved = await given.host.store.load(String(id));
    assert.ok(typeof saved !== "string");
    const again = parseConversation(serializeConversation(saved));
    const rounds = (again?.turns ?? []).flatMap((turn) =>
      turn.role === "assistant" ? (turn.steps ?? []) : [],
    );
    assert.deepEqual(
      rounds.flatMap((round) => (round.open === undefined ? [] : [round.open])),
      [[{ requirement: "R2", kind: "not_done" }]],
    );
  });

  it("is left alone in Manual, where every edit waits for the user", async () => {
    const given = await setup(TWO, [says("I would add both.")], { returns: true, mode: "manual" });
    await given.session.receive({ type: "send", text: REQUEST });
    assert.equal(given.sent.bodies.length, 1);
  });
});

describe("a mission's answer that ends with only words left to say", () => {
  it("is not sent back for a requirement that names no file", async () => {
    const given = await setup(
      listed(wanted("Add a mean", ["src/mean.js"], false), wanted("Say what changed", [], false)),
      [[MEAN], says("Done.")],
      { returns: true },
    );
    await given.session.receive({ type: "send", text: "Add a mean. Say what changed." });
    assert.equal(given.sent.bodies.length, 2);
    assert.equal(given.host.mission().requirements[1]?.state, "pending");
  });
});

describe("a mission's answer that ends with a check failed", () => {
  it("is sent back with the check and the end of its output, then checked again", async () => {
    const given = await setup(
      listed(wanted("Make total add", ["src/total.js"], false)),
      [
        // Read first: an edit of a file not read waits for the user.
        [read("src/total.js")],
        [edit("src/total.js", "() => 0", "() => 1")],
        says("total adds now."),
        [edit("src/total.js", "() => 1", "(a) => a.reduce((x, y) => x + y, 0)")],
        says("total sums its numbers now."),
      ],
      {
        returns: true,
        scripts: { test: "node --test" },
        // The baseline passes, the check after the first answer fails, the one after the return passes.
        plays: (_line, run) => ({ kind: "exit", code: run === 1 ? 1 : 0 }),
      },
    );
    await given.session.receive({ type: "send", text: "Make total add the numbers." });
    assert.equal(given.sent.bodies.length, 5);
    const back = lastUser(given.sent.bodies[3]);
    assert.match(back, /- A check of R1 does not pass: npm test: failed \(exit code 1\)\./);
    assert.match(back, /The end of its output:\n[^\n]*tests 1\n[^\n]*fail 1/);
    assert.doesNotMatch(back, /R1 is not done/);
    assert.deepEqual(given.terminal.starts, ["npm test", "npm test", "npm test"]);
    assert.deepEqual(lastAnswer(given).sentBack, [
      `${MISSION_PANEL.missionSentBack} a check of R1 failed.`,
    ]);
    assert.match(given.host.mission().requirements[0]?.check ?? "", /passed/);
  });
});

describe("the switch of the return", () => {
  it("is the bench's word send-back, off in the panel until its measure", () => {
    assert.match(
      readText("test/bench/context-bench.ts"),
      /returnOpenMission: r6\.has\("send-back"\)/,
    );
    assert.doesNotMatch(readText("src/panel.ts"), /returnOpenMission/);
  });
});
