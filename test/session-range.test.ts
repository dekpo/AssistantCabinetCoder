/**
 * Lot R2 (D-147): the panel's rules for the owner's range of 30 December 2026. `qwen4:35b-a3b`
 * (64 GB and more) and `coder-xl`, the alias the owner chose for it, get the full profile; the
 * models the trial measured but the owner kept out of the table (`coder-compact`, `coder-mini`,
 * `qwen3.5:9b`, `gemma4:26b`) keep the careful profile every unnamed model gets. Seen in the
 * profiles' table, in the model menu as the server lists it, and in the panel's session: a mission
 * with the first two gets the orchestrator and the word verified, a mission with the others
 * neither. A scripted model, a played terminal and a small list of models; no editor, no network
 * beyond the loopback.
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
import { MISSION_PANEL, PROFILE_PANEL } from "../src/messages";
import { modelMenu } from "../src/models";
import { FINISH_REQUIREMENT } from "../src/orchestrator";
import { MEASURED_PROFILES, isMeasured, modelProfileOf } from "../src/profiles";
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

describe("the profiles' table, with the owner's range (D-147)", () => {
  it("gives qwen4:35b-a3b and its alias coder-xl the full profile", () => {
    for (const model of ["qwen4:35b-a3b", "coder-xl"]) {
      assert.equal(isMeasured(model), true, model);
      const profile = modelProfileOf(model);
      assert.equal(profile.name, "full", model);
      assert.equal(profile.mission, true, model);
      assert.equal(profile.orchestrator, true, model);
      assert.equal(profile.verified, true, model);
      assert.equal(profile.testFirst, true, model);
    }
  });

  it("lists no other model of the trial: they keep the careful profile as unnamed models", () => {
    for (const model of ["coder-compact", "coder-mini", "qwen3.5:9b", "gemma4:26b"]) {
      assert.equal(isMeasured(model), false, model);
      const profile = modelProfileOf(model);
      assert.equal(profile.name, "careful", model);
      assert.equal(profile.orchestrator, false, model);
      assert.equal(profile.verified, false, model);
      assert.equal(profile.testFirst, false, model);
    }
  });

  it("names only the owner's two new entries on top of the earlier ones", () => {
    assert.deepEqual(
      Object.entries(MEASURED_PROFILES)
        .filter(([, profile]) => profile === "full")
        .map(([model]) => model)
        .sort(),
      ["cabinet-xxl", "coder-large", "coder-xl", "qwen4:35b-a3b"],
    );
  });

  it("is spelled exactly: another case or a tag of the model is not the model", () => {
    for (const model of [
      "Qwen4:35b-a3b",
      "qwen4",
      "qwen4:35b",
      "coder-xl ",
      "CODER-XL",
      "coder-xxl",
    ]) {
      assert.equal(isMeasured(model), false, JSON.stringify(model));
      assert.equal(modelProfileOf(model).name, "careful", JSON.stringify(model));
    }
  });
});

describe("the model menu with the model as the server lists it", () => {
  it("shows qwen4:35b-a3b among the others when the server marks no range", () => {
    const menu = modelMenu([
      { id: "coder-large" },
      { id: "coder-medium" },
      { id: "qwen4:35b-a3b" },
      { id: "coder-compact" },
    ]);
    assert.deepEqual(menu.order, ["coder-large", "coder-medium", "qwen4:35b-a3b", "coder-compact"]);
    assert.equal(menu.hidden, 0);
  });

  it("puts it in the range, after the 32 GB model, once the server marks it for 64 GB", () => {
    const menu = modelMenu([
      { id: "coder-medium", codingRange: { profileGb: 16, rank: 1 } },
      { id: "qwen4:35b-a3b", codingRange: { profileGb: 64, rank: 1 } },
      { id: "coder-large", codingRange: { profileGb: 32, rank: 1 } },
      { id: "gemma4:26b", codingRange: null },
      { id: "cabinet-xxl", codingRange: null },
    ]);
    assert.deepEqual(menu.order, ["coder-medium", "coder-large", "qwen4:35b-a3b", "gemma4:26b"]);
    assert.deepEqual(
      menu.range.map((entry) => entry.id),
      ["coder-medium", "coder-large", "qwen4:35b-a3b"],
    );
    assert.equal(menu.hidden, 1, "cabinet-xxl is the desktop's, left out of the menu");
  });
});

let parent: string;
let server: http.Server;
let url: string;
const stores: FileStore[] = [];
const sessions: ChatSession[] = [];

/** What a server of the owner's range lists, the raw name of the new model among them. */
const MODELS = ["qwen4:35b-a3b", "coder-xl", "coder-large", "coder-medium", "coder-compact"];

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-range-")));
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
  available(): boolean {
    return true;
  }
  posixShell(): boolean {
    return true;
  }
  start(
    _line: string,
    _folder: string,
    onOutput: (piece: string) => void,
  ): Promise<RunningCommand> {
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
  store: FileStore;
}

let counter = 0;
const ADD = "(list) => list.reduce((a, b) => a + b, 0)";
const LENGTH = "(list) => list.length";
const TEST = "require('node:test');\n";

async function setup(modelId: string, list: string, steps: Step[]): Promise<Setup> {
  counter += 1;
  const root = path.join(parent, `project-${counter}`);
  await fs.mkdir(path.join(root, "src"), { recursive: true });
  await fs.writeFile(
    path.join(root, "package.json"),
    JSON.stringify({ scripts: { test: "node --test" } }),
  );
  await fs.writeFile(path.join(root, "src", "total.js"), "export const total = () => 0;\n");
  await fs.writeFile(path.join(root, "src", "count.js"), "export const count = () => 0;\n");
  const store = new FileStore(path.join(parent, `store-${counter}`));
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
    modelProfiles: true,
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  assert.deepEqual(
    host.state().models,
    MODELS,
    "the menu shows the models as the server lists them",
  );
  await session.receive({ type: "selectModel", model: modelId });
  assert.equal(host.state().model, modelId, "the model is chosen");
  await session.receive({ type: "selectMode", mode: "edit" });
  return { host, session, bodies, store };
}

const REQUEST = "Make total add the numbers. Make count give the length.";
const TWO = JSON.stringify({
  requirements: [
    wanted("Make total add the numbers", ["src/total.js"], 1),
    wanted("Make count give the length", ["src/count.js"], 2),
  ],
});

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
  [edit("test/total.test.js", "", TEST)],
  [read("src/count.js")],
  [edit("src/count.js", "() => 0", LENGTH)],
  [edit("test/count.test.js", "", TEST)],
  says("total adds the numbers and count gives the length."),
];

const toolNames = (body: ChatBody | undefined): string[] =>
  ((body?.tools ?? []) as { function: { name: string } }[]).map((tool) => tool.function.name);
const states = (card: ViewMission): string[] =>
  card.requirements.map((requirement) => requirement.state);
const lastMissionLine = (given: Setup): string =>
  given.host.logs
    .filter((record) => record.call === "mission")
    .map((record) => formatCallLine(record, new Date(0)))
    .at(-1) ?? "";

describe("a mission with the models of the 64 GB place (full)", () => {
  for (const modelId of ["qwen4:35b-a3b", "coder-xl"]) {
    it(`${modelId}: one requirement at a time, and the word verified`, async () => {
      const given = await setup(modelId, TWO, ORCHESTRATED);
      await given.session.receive({ type: "send", text: REQUEST });
      assert.ok(toolNames(given.bodies[0]).includes(FINISH_REQUIREMENT), "the orchestrator leads");
      const card = given.host.mission();
      assert.deepEqual(states(card), ["verified", "verified"]);
      assert.ok(card.gate !== undefined, "the gate's line is on the card");
      assert.equal(card.note, MISSION_PANEL.missionDone);
      const saved = await given.store.loadMission(given.session.conversation.id);
      assert.equal(saved[0]?.profile, "full");
      assert.match(lastMissionLine(given), /verified=2 .*gate=verified profile=full/);
    });
  }
});

describe("a mission with the 8 GB model the owner put first (coder-compact, careful)", () => {
  it("keeps the ledger, no orchestrator, never the word verified", async () => {
    const given = await setup("coder-compact", TWO, WHOLE);
    await given.session.receive({ type: "send", text: REQUEST });
    for (const body of given.bodies) {
      assert.equal(toolNames(body).includes(FINISH_REQUIREMENT), false);
    }
    const card = given.host.mission();
    assert.deepEqual(states(card), ["implemented", "implemented"]);
    assert.equal(card.gate, undefined, "no gate without the orchestrator");
    assert.equal(card.note, PROFILE_PANEL.missionDoneCareful);
    const saved = await given.store.loadMission(given.session.conversation.id);
    assert.equal(saved[0]?.profile, "careful");
    assert.match(lastMissionLine(given), /verified=0 .*profile=careful/);
  });
});
