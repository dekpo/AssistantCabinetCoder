/**
 * Lot P8b (D-094): the skills through the panel. The project's skills and the user's are offered
 * with `use_skill` in every mode, the log says how many and never which, the panel's line reads
 * "Skill: name", the files of a user's skill are read once it was used, a skill switched off in
 * Manage is not offered, and nothing is offered outside a trusted folder. A scripted model and a
 * played editor on a temporary folder, no editor and no network.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import type { ChatResult, streamChat } from "../src/chat";
import type { ChatBody } from "../src/conversation";
import { formatCallLine, type CallRecord } from "../src/log";
import type { HostMessage, ViewCall, ViewState } from "../src/protocol";
import {
  ChatSession,
  type SessionHost,
  type SessionOptions,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
} from "../src/session";
import { USE_SKILL, USE_SKILL_PROMPT, type SkillSource } from "../src/skills";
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
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-session-skills-")));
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

class Project implements SessionWorkspace {
  readonly fs = nodeWorkspaceFs;
  trust: ToolsAvailability = "on";
  off = new Set<string>();
  skills: NonNullable<SessionWorkspace["skills"]>;
  constructor(
    readonly root: string,
    userFolder: string,
  ) {
    this.skills = {
      sources: (): SkillSource[] => [{ place: "user", folder: userFolder }],
      off: () => this.off,
    };
  }
  availability(): ToolsAvailability {
    return this.trust;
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

function model(steps: Step[], bodies: ChatBody[]): NonNullable<SessionOptions["send"]> {
  let at = 0;
  return ((_options, body, handlers, _signal, log): Promise<ChatResult> => {
    bodies.push(JSON.parse(JSON.stringify(body)) as ChatBody);
    handlers.onFirstEvent();
    const step = steps[at] ?? { text: "Done." };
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

const SKILL = (description: string, body: string): string =>
  `---\nname: x\ndescription: ${description}\n---\n${body}\n`;

async function setup(steps: Step[], mode: string, project = true): Promise<Setup> {
  counter += 1;
  const root = path.join(parent, `project-${counter}`);
  const user = path.join(parent, `home-${counter}`, ".agents", "skills");
  await fs.mkdir(path.join(root, "src"), { recursive: true });
  await fs.writeFile(path.join(root, "src", "a.js"), "module.exports = 1;\n");
  if (project) {
    await fs.mkdir(path.join(root, ".agents", "skills", "release-notes"), { recursive: true });
    await fs.writeFile(
      path.join(root, ".agents", "skills", "release-notes", "SKILL.md"),
      SKILL("Write release notes from the changes.", "List each change in one line."),
    );
  }
  await fs.mkdir(path.join(user, "unit-tests", "references"), { recursive: true });
  await fs.writeFile(
    path.join(user, "unit-tests", "SKILL.md"),
    SKILL("Write unit tests for a function.", "Read references/style.md first."),
  );
  await fs.writeFile(path.join(user, "unit-tests", "references", "style.md"), "SECRET-STYLE-77\n");
  const store = new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  const workspace = new Project(root, user);
  const host = new Host(store, workspace);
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
  await session.receive({ type: "selectMode", mode });
  return { host, session, project: workspace, bodies };
}

const toolNames = (body: ChatBody | undefined): string[] =>
  (body?.tools ?? []).map((tool) => (tool as { function: { name: string } }).function.name);

function systemOf(body: ChatBody | undefined): string {
  const first = body?.messages[0];
  return typeof first?.content === "string" ? first.content : "";
}

function callsOf(state: ViewState): ViewCall[] {
  const turn = state.turns.at(-1);
  assert.ok(turn?.role === "assistant");
  return (turn.steps ?? []).flatMap((round) => round.calls);
}

function resultsOf(body: ChatBody | undefined): string[] {
  return (body?.messages ?? [])
    .filter((message) => message.role === "tool")
    .map((message) => (typeof message.content === "string" ? message.content : ""));
}

describe("skills in the panel", () => {
  for (const mode of ["manual", "edit", "plan", "auto"]) {
    it(`offers use_skill with the project's and the user's skills in ${mode}`, async () => {
      const run = await setup([], mode);
      await run.session.receive({ type: "send", text: "hello" });
      const body = run.bodies[0];
      assert.equal(toolNames(body).at(-1), USE_SKILL);
      const definition = JSON.stringify(body?.tools);
      assert.ok(definition.includes("- release-notes: Write release notes from the changes."));
      assert.ok(definition.includes("- unit-tests: Write unit tests for a function."));
      assert.ok(systemOf(body).includes(USE_SKILL_PROMPT));
      const chat = run.host.logs.find(
        (record) => record.call === "chat" && record.skills !== undefined,
      );
      assert.equal(chat?.skills, 2);
      const line = formatCallLine(chat ?? { call: "chat", durationMs: 0 }, new Date());
      assert.match(line, /skills=2/);
      assert.equal(/release-notes|unit-tests/.test(line), false, "never a skill's name");
    });
  }

  it("shows the call as Skill with its name, and gives the model its text", async () => {
    const run = await setup([[{ name: "use_skill", args: { name: "release-notes" } }]], "manual");
    await run.session.receive({ type: "send", text: "write the release notes" });
    const call = callsOf(run.host.state())[0];
    assert.equal(call?.label, "Skill");
    assert.equal(call?.target, "release-notes");
    const result = resultsOf(run.bodies.at(-1))[0] ?? "";
    assert.match(result, /^Skill release-notes: follow this method/);
    assert.ok(result.includes("List each change in one line."));
    assert.ok(run.host.logs.some((record) => record.tool === "use_skill"));
  });

  it("reads a user's skill's file by skills/<name>/... once the skill was used", async () => {
    const run = await setup(
      [
        [{ name: "read_file", args: { path: "skills/unit-tests/references/style.md" } }],
        [{ name: "use_skill", args: { name: "unit-tests" } }],
        [{ name: "read_file", args: { path: "skills/unit-tests/references/style.md" } }],
      ],
      "manual",
    );
    await run.session.receive({ type: "send", text: "write a test" });
    const results = resultsOf(run.bodies.at(-1));
    assert.equal(results[0]?.includes("SECRET-STYLE-77"), false, "not before the skill is used");
    assert.ok(results[1]?.includes("skills/unit-tests/references/style.md"));
    assert.ok(results[2]?.includes("SECRET-STYLE-77"));
    for (const record of run.host.logs) {
      assert.equal(formatCallLine(record, new Date()).includes("SECRET-STYLE-77"), false);
    }
  });

  it("says on the line under the conversation how many skills the model may use", async () => {
    const run = await setup([], "manual");
    await run.session.receive({ type: "send", text: "hello" });
    assert.match(run.host.state().memoryNote ?? "", /Skills the model may use: 2 skills\./);
  });

  it("does not offer a skill switched off in Manage", async () => {
    const run = await setup([], "manual");
    run.project.off = new Set(["unit-tests"]);
    await run.session.receive({ type: "send", text: "hello" });
    const definition = JSON.stringify(run.bodies[0]?.tools);
    assert.equal(definition.includes("unit-tests"), false);
    assert.ok(definition.includes("release-notes"));
  });

  it("offers no tool and logs no count when no skill is found or all are off", async () => {
    const run = await setup([], "manual", false);
    run.project.off = new Set(["unit-tests"]);
    await run.session.receive({ type: "send", text: "hello" });
    assert.equal(toolNames(run.bodies[0]).includes(USE_SKILL), false);
    assert.equal(systemOf(run.bodies[0]).includes(USE_SKILL_PROMPT), false);
    assert.ok(run.host.logs.every((record) => record.skills === undefined));
    assert.equal((run.host.state().memoryNote ?? "").includes("Skills"), false);
  });

  it("reads no skill outside a trusted folder", async () => {
    const run = await setup([], "manual");
    run.project.trust = "untrusted";
    assert.equal(await run.session.readSkillOffer("cabinet-chat"), undefined);
  });
});
