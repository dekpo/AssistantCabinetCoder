/**
 * Lot L03 (D-146 point 9): the bench's forced profile. A session built with `forcedProfile`
 * runs every model under that profile, whatever its own and whether or not it reads profiles:
 * `coder-large` (measured full) forced careful keeps its ledger, gets no orchestrator and no test
 * step, and is never called verified, so that a teacher's run shows the steps a careful student
 * is given. The panel never passes the option. The harness is the one of
 * `session-profiles.test.ts`: a scripted model, a played terminal and a small list of models; no
 * editor, no network beyond the loopback.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as http from "node:http";
import type { AddressInfo } from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import type { ChatResult, streamChat } from "../src/chat";
import type { CommandEnd, CommandRunner, RunningCommand } from "../src/commands";
import type { ChatBody } from "../src/conversation";
import { DECOMPOSITION_LEAD } from "../src/ledger";
import { formatCallLine, type CallRecord } from "../src/log";
import { PROFILE_PANEL } from "../src/messages";
import { FINISH_REQUIREMENT } from "../src/orchestrator";
import type { HostMessage, ViewMission, ViewState } from "../src/protocol";
import {
  ChatSession,
  type SessionHost,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
} from "../src/session";
import type { ProfileName } from "../src/profiles";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import type { EditDecision, EditProposal } from "../src/tools";
import { closeAgents } from "../src/transport";
import { readText } from "./support/repo";
import { nodeWorkspaceFs } from "../src/workspace";

let parent: string;
let server: http.Server;
let url: string;
const stores: FileStore[] = [];
const sessions: ChatSession[] = [];

/** The models the small server lists: two measured ones and one no measure ran. */
const MODELS = ["coder-large", "coder-medium", "other-model"];

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-forced-profile-")));
  server = http.createServer((request, response) => {
    const send = (status: number, body: unknown): void => {
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify(body));
    };
    if (request.url === "/ide/v1/models") {
      send(200, {
        object: "list",
        ide_api: 1,
        features: {},
        data: MODELS.map((id) => ({
          id,
          object: "model",
          created: 1761500000,
          owned_by: "assistant-cabinet",
          context_window: 32768,
          max_output_tokens: 8192,
          capabilities: { tools: true, vision: false },
        })),
      });
      return;
    }
    if (request.url === "/health") {
      send(200, { status: "ok" });
      return;
    }
    send(404, { detail: "Not Found" });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const scheme = "http:";
  url = `${scheme}//127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  sessions.forEach((session) => session.stop());
  await Promise.all(sessions.map((session) => session.flush()));
  await Promise.all(stores.map((store) => store.idle()));
  await new Promise<void>((resolve) => server.close(() => resolve()));
  closeAgents();
  await fs.rm(parent, { recursive: true, force: true });
});

/** The window's terminal, played: every run passes. */
class Terminal implements CommandRunner {
  readonly starts: string[] = [];
  available(): boolean {
    return true;
  }
  posixShell(): boolean {
    return true;
  }
  start(line: string, _folder: string, onOutput: (piece: string) => void): Promise<RunningCommand> {
    this.starts.push(line);
    onOutput("tests 2\npass 2\nfail 0\n");
    const end: CommandEnd = { kind: "exit", code: 0 };
    return Promise.resolve({ ended: Promise.resolve(end), stop: () => Promise.resolve(true) });
  }
}

class Project implements SessionWorkspace {
  readonly fs = nodeWorkspaceFs;
  constructor(
    readonly root: string,
    readonly commands: Terminal,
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
    return Promise.resolve({ ok: true, options: { baseUrl: url, timeoutSeconds: 10 } });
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
    const last = this.posted
      .flatMap((message) => (message.type === "state" ? [message.state] : []))
      .pop();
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
const finish = (requirement: string): Call => ({
  name: FINISH_REQUIREMENT,
  args: { requirement, state: "implemented", note: "" },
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

/** A scripted model: the decomposition gets `list`, every other request the next step. */
function model(list: string, steps: Step[], bodies: ChatBody[]): typeof streamChat {
  let at = 0;
  return ((_options, body, handlers, _signal, log): Promise<ChatResult> => {
    const copy = JSON.parse(JSON.stringify(body)) as ChatBody;
    handlers.onFirstEvent();
    log({ call: "chat", durationMs: 1, status: 200 });
    const done = (text: string): Promise<ChatResult> => {
      handlers.onText(text);
      return Promise.resolve({ outcome: "complete", phase: "answering", durationMs: 1 });
    };
    if (String(copy.messages[0]?.content ?? "").startsWith(DECOMPOSITION_LEAD)) {
      return done(list);
    }
    bodies.push(copy);
    const step = steps[Math.min(at, steps.length - 1)] as Step;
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
  bodies: ChatBody[];
  root: string;
  store: FileStore;
}

let counter = 0;
const TOTAL = "export const total = () => 0;\n";
const COUNT = "export const count = () => 0;\n";
const ADD = "(list) => list.reduce((a, b) => a + b, 0)";
const LENGTH = "(list) => list.length";
const TEST = "require('node:test');\n";

async function setup(
  modelId: string,
  list: string,
  steps: Step[],
  options: { profiles?: boolean; forced?: ProfileName; store?: FileStore; root?: string } = {},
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
  const host = new Host(store, new Project(root, new Terminal()));
  const bodies: ChatBody[] = [];
  const session = new ChatSession(host, {
    answerUpdateMs: 5,
    saveEveryMs: 20,
    send: model(list, steps, bodies),
    pauses: { resendMs: 0, retryMs: [0, 0] },
    sleep: () => Promise.resolve(),
    offerMission: true,
    offerOrchestrator: true,
    modelProfiles: options.profiles ?? true,
    ...(options.forced === undefined ? {} : { forcedProfile: options.forced }),
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model: modelId });
  assert.equal(host.state().model, modelId, "the model is chosen");
  await session.receive({ type: "selectMode", mode: "edit" });
  return { host, session, bodies, root, store };
}

const REQUEST = "Make total add the numbers. Make count give the length.";
const TWO = listed(
  wanted("Make total add the numbers", ["src/total.js"], 1),
  wanted("Make count give the length", ["src/count.js"], 2),
);
const ONE_REQUEST = "Make total add the numbers.";
// The decomposition numbers the request's sentences from 1.
const ONE = listed(wanted("Make total add the numbers", ["src/total.js"], 1));

/** Two requirements, each step writing a test of its own, as the orchestrator drives them. */
const ORCHESTRATED: Step[] = [
  [read("src/total.js")],
  [edit("src/total.js", "() => 0", ADD)],
  [edit("test/total.test.js", "", TEST)],
  [finish("R1")],
  [read("src/count.js")],
  [edit("src/count.js", "() => 0", LENGTH)],
  [edit("test/count.test.js", "", TEST)],
  [finish("R2")],
  says("total adds the numbers and count gives the length."),
];

/** The same work in one run, without the finishing tool (no orchestrator). */
const WHOLE: Step[] = [
  [read("src/total.js")],
  [edit("src/total.js", "() => 0", ADD)],
  [read("src/count.js")],
  [edit("src/count.js", "() => 0", LENGTH)],
  says("total adds the numbers and count gives the length."),
];

/** One requirement whose work writes a test for it. */
const ONE_WITH_TEST: Step[] = [
  [read("src/total.js")],
  [edit("src/total.js", "() => 0", ADD)],
  [edit("test/total.test.js", "", TEST)],
  says("total adds the numbers; a test checks it."),
];

const system = (body: ChatBody | undefined): string => String(body?.messages[0]?.content ?? "");
const toolNames = (body: ChatBody | undefined): string[] =>
  ((body?.tools ?? []) as { function: { name: string } }[]).map((tool) => tool.function.name);
const lastMissionLine = (given: Setup): string =>
  given.host.logs
    .filter((record) => record.call === "mission")
    .map((record) => formatCallLine(record, new Date(0)))
    .at(-1) ?? "";
const states = (card: ViewMission): string[] =>
  card.requirements.map((requirement) => requirement.state);

describe("a full model forced careful (the teacher traced as the student is run)", () => {
  it("keeps the ledger, gets no orchestrator, and is never called verified", async () => {
    const given = await setup("coder-large", TWO, WHOLE, { forced: "careful" });
    await given.session.receive({ type: "send", text: REQUEST });
    for (const body of given.bodies) {
      assert.equal(toolNames(body).includes(FINISH_REQUIREMENT), false);
      assert.doesNotMatch(system(body), /This step of the mission/);
    }
    const card = given.host.mission();
    assert.deepEqual(states(card), ["implemented", "implemented"]);
    assert.equal(card.note, PROFILE_PANEL.missionDoneCareful);
    const saved = await given.store.loadMission(given.session.conversation.id);
    assert.equal(saved[0]?.profile, "careful");
    assert.match(lastMissionLine(given), /verified=0 .*profile=careful/);
  });

  it("leaves implemented a requirement a test of its own proves", async () => {
    const given = await setup("coder-large", ONE, ONE_WITH_TEST, { forced: "careful" });
    await given.session.receive({ type: "send", text: ONE_REQUEST });
    const card = given.host.mission();
    assert.deepEqual(states(card), ["implemented"]);
    assert.ok((card.requirements[0]?.check ?? "").endsWith(PROFILE_PANEL.notForThisModel));
  });

  it("is given no test step: the code change is applied at once", async () => {
    const testFirst = listed({
      ...wanted("Make total add the numbers", ["src/total.js"], 1),
      test_first: true,
    });
    const steps: Step[] = [
      [read("src/total.js")],
      [edit("src/total.js", "() => 0", ADD)],
      says("total adds the numbers."),
    ];
    const given = await setup("coder-large", testFirst, steps, { forced: "careful" });
    await given.session.receive({ type: "send", text: ONE_REQUEST });
    for (const body of given.bodies) {
      assert.doesNotMatch(system(body), /write the automated tests only/);
    }
    assert.ok((await fs.readFile(path.join(given.root, "src", "total.js"), "utf8")).includes(ADD));
    assert.deepEqual(states(given.host.mission()), ["implemented"]);
  });

  it("holds for a session that does not read profiles", async () => {
    const given = await setup("coder-large", TWO, WHOLE, { profiles: false, forced: "careful" });
    await given.session.receive({ type: "send", text: REQUEST });
    assert.equal(toolNames(given.bodies[0]).includes(FINISH_REQUIREMENT), false);
    const saved = await given.store.loadMission(given.session.conversation.id);
    assert.equal(saved[0]?.profile, "careful");
  });
});

describe("a model without a measure forced full", () => {
  it("is driven one requirement at a time and may be called verified", async () => {
    const given = await setup("other-model", TWO, ORCHESTRATED, { forced: "full" });
    await given.session.receive({ type: "send", text: REQUEST });
    assert.ok(toolNames(given.bodies[0]).includes(FINISH_REQUIREMENT));
    assert.deepEqual(states(given.host.mission()), ["verified", "verified"]);
    const saved = await given.store.loadMission(given.session.conversation.id);
    assert.equal(saved[0]?.profile, "full");
  });
});

describe("the option", () => {
  it("is the bench's alone: the panel never passes it, the bench does with --profile", () => {
    assert.doesNotMatch(readText("src/panel.ts"), /forcedProfile/);
    const bench = readText("test/bench/context-bench.ts");
    assert.match(bench, /profile: \{ type: "string" \}/);
    assert.match(bench, /--profile takes careful or full\./);
    assert.match(bench, /\{ forcedProfile \}/);
    assert.match(bench, /\{ profile: forcedProfile \}/);
  });
});
