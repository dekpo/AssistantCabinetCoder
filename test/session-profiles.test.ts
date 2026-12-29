/**
 * Lot M4c (D-143): the model profiles in the panel's session. Each message reads its model's
 * profile: `coder-large` (full) is driven one requirement at a time and may be verified;
 * `coder-medium` (careful) keeps its ledger, works without the orchestrator, and is never called
 * verified, its card saying why; a model no measure ran gets the careful profile; a session built
 * without the option runs as before. The mission keeps its profile and its proof after a reload.
 * A scripted model, a played terminal and a small list of models; no editor, no network beyond the
 * loopback.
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
import { MISSION_PANEL, PROFILE_PANEL, VERIFY_PANEL } from "../src/messages";
import { FINISH_REQUIREMENT } from "../src/orchestrator";
import type { HostMessage, ViewMission, ViewState } from "../src/protocol";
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

let parent: string;
let server: http.Server;
let url: string;
const stores: FileStore[] = [];
const sessions: ChatSession[] = [];

/** The models the small server lists: two measured ones and one no measure ran. */
const MODELS = ["coder-large", "coder-medium", "other-model"];

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-profiles-")));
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
  options: { profiles?: boolean; store?: FileStore; root?: string } = {},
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

describe("the full profile (coder-large)", () => {
  it("drives the mission one requirement at a time, and may call it verified", async () => {
    const given = await setup("coder-large", TWO, ORCHESTRATED);
    await given.session.receive({ type: "send", text: REQUEST });
    assert.ok(toolNames(given.bodies[0]).includes(FINISH_REQUIREMENT));
    assert.match(system(given.bodies[0]), /This step of the mission: R1 only/);
    const card = given.host.mission();
    assert.deepEqual(states(card), ["verified", "verified"]);
    assert.ok(card.gate !== undefined, "the gate's line is on the card");
    assert.equal(card.note, MISSION_PANEL.missionDone);
    const saved = await given.store.loadMission(given.session.conversation.id);
    assert.equal(saved[0]?.profile, "full");
    assert.match(lastMissionLine(given), /verified=2 .*gate=verified profile=full/);
  });
});

describe("the careful profile (coder-medium)", () => {
  it("keeps the ledger, works without the orchestrator, and never says verified", async () => {
    const given = await setup("coder-medium", TWO, WHOLE);
    await given.session.receive({ type: "send", text: REQUEST });
    for (const body of given.bodies) {
      assert.equal(toolNames(body).includes(FINISH_REQUIREMENT), false);
      assert.doesNotMatch(system(body), /This step of the mission/);
    }
    assert.equal(given.bodies.length, 5, "one run, as in M3");
    const card = given.host.mission();
    assert.deepEqual(states(card), ["implemented", "implemented"]);
    assert.equal(card.gate, undefined, "no gate without the orchestrator");
    assert.equal(card.note, PROFILE_PANEL.missionDoneCareful);
    const saved = await given.store.loadMission(given.session.conversation.id);
    assert.equal(saved[0]?.profile, "careful");
    assert.match(lastMissionLine(given), /verified=0 .*profile=careful/);
  });

  it("leaves implemented a requirement a test of its own proves, and says why", async () => {
    const given = await setup("coder-medium", ONE, ONE_WITH_TEST);
    await given.session.receive({ type: "send", text: ONE_REQUEST });
    const card = given.host.mission();
    assert.deepEqual(states(card), ["implemented"]);
    const line = card.requirements[0]?.check ?? "";
    assert.ok(line.endsWith(PROFILE_PANEL.notForThisModel), line);
    assert.ok(!line.includes(VERIFY_PANEL.suiteOnly));
    const saved = await given.store.loadMission(given.session.conversation.id);
    assert.equal(saved[0]?.requirements[0]?.proof, undefined);
  });

  it("is what the same work gets with coder-large: verified, its proof kept", async () => {
    const given = await setup("coder-large", ONE, ONE_WITH_TEST);
    await given.session.receive({ type: "send", text: ONE_REQUEST });
    assert.deepEqual(states(given.host.mission()), ["verified"]);
    await given.session.flush();
    await given.store.idle();
    const saved = await given.store.loadMission(given.session.conversation.id);
    assert.deepEqual(saved[0]?.requirements[0]?.proof, {
      way: "own_test",
      tests: ["test/total.test.js"],
    });
  });
});

describe("the test step (D-143 point 11)", () => {
  const TEST_FIRST = listed({
    ...wanted("Make total add the numbers", ["src/total.js"], 1),
    test_first: true,
  });
  const TEST_STEP = /write the automated tests only/;

  it("is off under the careful profile: the code change is applied at once", async () => {
    const steps: Step[] = [
      [read("src/total.js")],
      [edit("src/total.js", "() => 0", ADD)],
      says("total adds the numbers."),
    ];
    const given = await setup("coder-medium", TEST_FIRST, steps);
    await given.session.receive({ type: "send", text: ONE_REQUEST });
    for (const body of given.bodies) {
      assert.doesNotMatch(system(body), TEST_STEP);
    }
    assert.ok((await fs.readFile(path.join(given.root, "src", "total.js"), "utf8")).includes(ADD));
    assert.deepEqual(states(given.host.mission()), ["implemented"]);
    await given.session.flush();
    await given.store.idle();
    const saved = await given.store.loadMission(given.session.conversation.id);
    const kinds = (saved[0]?.requirements[0]?.verification ?? []).map((kind) => kind.kind);
    assert.equal(kinds.includes("test_first"), false, kinds.join(","));
  });
});

describe("a model no measure ran", () => {
  it("gets the careful profile", async () => {
    const given = await setup("other-model", TWO, WHOLE);
    await given.session.receive({ type: "send", text: REQUEST });
    assert.equal(toolNames(given.bodies[0]).includes(FINISH_REQUIREMENT), false);
    assert.equal(given.host.mission().note, PROFILE_PANEL.missionDoneCareful);
    const saved = await given.store.loadMission(given.session.conversation.id);
    assert.equal(saved[0]?.profile, "careful");
  });
});

describe("the option", () => {
  it("is off for a session built without it: coder-medium is driven as before", async () => {
    const given = await setup("coder-medium", TWO, ORCHESTRATED, { profiles: false });
    await given.session.receive({ type: "send", text: REQUEST });
    assert.ok(toolNames(given.bodies[0]).includes(FINISH_REQUIREMENT));
    assert.deepEqual(states(given.host.mission()), ["verified", "verified"]);
    const saved = await given.store.loadMission(given.session.conversation.id);
    assert.equal(saved[0]?.profile, undefined);
    assert.doesNotMatch(lastMissionLine(given), /profile=/);
  });
});

describe("a reload", () => {
  it("keeps the mission's profile, so the card still says why it is not verified", async () => {
    const first = await setup("coder-medium", ONE, ONE_WITH_TEST);
    await first.session.receive({ type: "send", text: ONE_REQUEST });
    await first.session.flush();
    await first.store.idle();
    const id = first.session.conversation.id;
    // A new window on the same store, the model now coder-large: the card is the mission's.
    const again = await setup("coder-large", ONE, [says("Nothing.")], {
      store: first.store,
      root: first.root,
    });
    await again.session.receive({ type: "open", id });
    const card = again.host.mission();
    assert.deepEqual(states(card), ["implemented"]);
    assert.ok((card.requirements[0]?.check ?? "").endsWith(PROFILE_PANEL.notForThisModel));
    assert.equal(card.note, PROFILE_PANEL.missionDoneCareful);
  });
});
