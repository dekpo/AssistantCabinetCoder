/**
 * Lot M2 (D-138): the mission ledger in the panel's session. The decomposition request before the
 * first step; below three requirements the work starts at once, from three it waits for Start;
 * Plan's Carry out starts the plan's mission; the mission state in every step's system message (a
 * correction step and the steps after a summary of the steps too); the card and its clicks; the
 * file `<id>.mission.json`, read back after a reload, copied by a fork, cut by a restore, and
 * changed by a rewind; `call=mission` with counts only. A scripted model, no editor, no network.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import type { ChatResult, streamChat } from "../src/chat";
import type { ChatBody } from "../src/conversation";
import {
  DECOMPOSITION_LEAD,
  MISSION_START_TEXT,
  MISSION_STATE_LEAD,
  MISSION_WAITING_TEXT,
} from "../src/ledger";
import { formatCallLine, type CallRecord } from "../src/log";
import { MISSION_PANEL, REQUIREMENT_STATE_WORDS } from "../src/messages";
import type { HostMessage, ViewMission, ViewState } from "../src/protocol";
import {
  ChatSession,
  type SessionHost,
  type SessionOptions,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
  type UndoOutcome,
} from "../src/session";
import { planUndo, type AppliedEdit } from "../src/modes";
import { SUMMARY_SYSTEM } from "../src/summary";
import { ConversationTabs, type SavedTabs } from "../src/tabs";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import type { EditDecision, EditProposal } from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import {
  STUB_DECOMPOSITION_LEAD,
  STUB_MISSION_START_LEAD,
  STUB_MISSION_UNREADABLE,
  decompositionAnswer,
  startStub,
  type Stub,
} from "./stub-gateway/stub";

let parent: string;
let stub: Stub;
const stores: FileStore[] = [];
const sessions: ChatSession[] = [];

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-mission-")));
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
  constructor(readonly root: string) {}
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

/** A requirement of the decomposition's answer, as the model writes it. */
function wanted(text: string, sentence: number, files: string[] = []): Record<string, unknown> {
  return {
    text,
    priority: "must",
    depends_on: [],
    acceptance: [`${text} is done.`],
    files,
    sentences: [sentence],
  };
}

const listed = (...requirements: Record<string, unknown>[]): string =>
  JSON.stringify({ requirements });

/** A decomposition request the engine ends without an answer (the model's reasoning cut). */
const EMPTY_LIST = "\u0000empty_answer";

interface Script {
  /** The answers of the decomposition requests, in order (the last one again when they run out). */
  lists: string[];
  steps: Step[];
}

interface Sent {
  bodies: ChatBody[];
  lists: ChatBody[];
  summaries: ChatBody[];
}

const isList = (body: ChatBody): boolean =>
  String(body.messages[0]?.content ?? "").startsWith(DECOMPOSITION_LEAD);
const isSummary = (body: ChatBody): boolean => body.messages[0]?.content === SUMMARY_SYSTEM;

function model(script: Script, sent: Sent): NonNullable<SessionOptions["send"]> {
  let at = 0;
  let listedAt = 0;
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
    if (isList(copy)) {
      sent.lists.push(copy);
      const answer = script.lists[Math.min(listedAt, script.lists.length - 1)] ?? listed();
      listedAt += 1;
      if (answer === EMPTY_LIST) {
        return Promise.resolve({
          outcome: "failed",
          phase: "answering",
          durationMs: 1,
          code: "empty_answer",
          reason: "cut_reasoning",
        });
      }
      return done(answer);
    }
    if (isSummary(copy)) {
      sent.summaries.push(copy);
      return done("The first steps read src/a.js.");
    }
    sent.bodies.push(copy);
    const step = script.steps[Math.min(at, script.steps.length - 1)]!;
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
  store: FileStore;
  project: Project;
  sent: Sent;
}

let counter = 0;

async function setup(
  script: Script | "stub",
  options: { mode?: string; offer?: boolean; compactShare?: number; store?: FileStore } = {},
): Promise<Setup> {
  counter += 1;
  const root = path.join(parent, `project-${counter}`);
  await fs.mkdir(path.join(root, "src"), { recursive: true });
  await fs.writeFile(path.join(root, "src", "a.js"), "const a = 1;\n");
  await fs.writeFile(path.join(root, "src", "b.js"), "const b = 1;\n");
  const store = options.store ?? new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  const project = new Project(root);
  const host = new Host(store, project);
  const sent: Sent = { bodies: [], lists: [], summaries: [] };
  const session = new ChatSession(host, {
    answerUpdateMs: 5,
    saveEveryMs: 20,
    ...(script === "stub" ? {} : { send: model(script, sent) }),
    pauses: { resendMs: 0, retryMs: [0, 0] },
    sleep: () => Promise.resolve(),
    ...(options.offer === false ? {} : { offerMission: true }),
    ...(options.compactShare === undefined ? {} : { compactShare: options.compactShare }),
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model: "cabinet-chat" });
  await session.receive({ type: "selectMode", mode: options.mode ?? "edit" });
  return { host, session, store, project, sent };
}

async function send(given: Setup, text: string): Promise<void> {
  await given.session.receive({ type: "send", text });
}

/** The missions of a conversation as its file holds them, once the saves on their way landed. */
async function savedOf(given: Setup, id: string = given.session.conversation.id) {
  await given.session.flush();
  await given.store.idle();
  return given.store.loadMission(id);
}

const systemOf = (body: ChatBody): string => String(body.messages[0]?.content ?? "");

function missionLogs(given: Setup): CallRecord[] {
  return given.host.logs.filter((record) => record.call === "mission");
}

const twoThings = "Change a to 2 in src/a.js. Change b to 2 in src/b.js.";
const fourThings =
  "Change a to 2 in src/a.js. Change b to 2 in src/b.js. Add a comment to src/a.js. Keep the style.";
const twoListed = listed(
  wanted("Set a to 2", 1, ["src/a.js"]),
  wanted("Set b to 2", 2, ["src/b.js"]),
);
const threeListed = listed(
  wanted("Set a to 2", 1, ["src/a.js"]),
  wanted("Set b to 2", 2, ["src/b.js"]),
  wanted("Comment src/a.js", 3, ["src/a.js"]),
);

describe("a message below three requirements", () => {
  it("lists them first, then works at once with the mission state in every step", async () => {
    const given = await setup({
      lists: [twoListed],
      steps: [
        [read("src/a.js")],
        [edit("src/a.js", "const a = 1;", "const a = 2;")],
        says("I set a to 2. b is not done."),
      ],
    });
    await send(given, twoThings);
    assert.equal(given.sent.lists.length, 1, "one decomposition request");
    const list = given.sent.lists[0]!;
    assert.equal(list.tools, undefined, "the list is asked with no tool");
    assert.match(String(list.messages[1]?.content), /1\. Change a to 2 in src\/a\.js\./);
    assert.equal(given.sent.bodies.length, 3);
    for (const body of given.sent.bodies) {
      const system = systemOf(body);
      assert.ok(system.includes(`[${MISSION_STATE_LEAD}]`), "the mission state is in the step");
      assert.ok(system.includes("R1") && system.includes("R2"));
      assert.ok(system.includes(twoThings), "the request verbatim");
    }
    const card = given.host.mission();
    assert.equal(card.state, "done");
    assert.equal(card.start, undefined, "no Start below three");
    assert.deepEqual(
      card.requirements.map((requirement) => [requirement.id, requirement.stateText]),
      [
        ["R1", REQUIREMENT_STATE_WORDS.implemented],
        ["R2", REQUIREMENT_STATE_WORDS.pending],
      ],
      "an applied edit of a named file: implemented, never verified",
    );
    assert.equal(card.turn, 1, "under the answer");
    assert.equal(card.note, MISSION_PANEL.missionDone);
    const saved = await savedOf(given);
    assert.equal(saved.length, 1);
    assert.equal(saved[0]?.approved, "auto");
    const lines = missionLogs(given).map((record) => formatCallLine(record, new Date(0)));
    assert.equal(lines.length, 2, "listed, then ended");
    assert.match(lines[0]!, / call=mission .*requirements=2 .*attempts=1/);
    for (const line of lines) {
      assert.ok(!line.includes("Set a"), "counts only, never a requirement's text");
    }
  });

  it("is made for no message while the option is off (the tests' requests stay as they were)", async () => {
    const given = await setup({ lists: [twoListed], steps: [says("Done.")] }, { offer: false });
    await send(given, twoThings);
    assert.equal(given.sent.lists.length, 0);
    assert.ok(!systemOf(given.sent.bodies[0]!).includes(MISSION_STATE_LEAD));
    assert.equal(given.host.state().mission, undefined);
  });
});

describe("a question", () => {
  it("gets no requirement, so no mission and no card", async () => {
    const given = await setup({ lists: [listed()], steps: [says("It returns 1.")] });
    await send(given, "What does src/a.js return?");
    assert.equal(given.sent.lists.length, 1);
    assert.equal(given.sent.bodies.length, 1);
    assert.ok(!systemOf(given.sent.bodies[0]!).includes(MISSION_STATE_LEAD));
    assert.equal(given.host.state().mission, undefined);
    assert.deepEqual(await savedOf(given), []);
  });
});

describe("an answer that cannot be read", () => {
  it("is asked once more, then one requirement holds the whole message", async () => {
    const given = await setup({ lists: ["not json", "still not json"], steps: [says("Done.")] });
    await send(given, twoThings);
    assert.equal(given.sent.lists.length, 2, "one retry, never more");
    assert.match(String(given.sent.lists[1]!.messages.at(-1)?.content), /could not be read/);
    const card = given.host.mission();
    assert.equal(card.requirements.length, 1);
    assert.equal(card.requirements[0]?.text, twoThings, "the request is never lost");
    assert.ok(card.note.startsWith(MISSION_PANEL.missionFallback));
    assert.match(formatCallLine(missionLogs(given)[0]!, new Date(0)), / attempts=2 .*fallback=1/);
  });
});

describe("a decomposition the engine ends without an answer", () => {
  it("does not end the message: one requirement holds the whole message and the work goes on", async () => {
    const given = await setup({ lists: [EMPTY_LIST], steps: [says("Done.")] });
    await send(given, twoThings);
    assert.equal(given.sent.bodies.length, 1, "the work ran");
    assert.ok(systemOf(given.sent.bodies[0]!).includes(MISSION_STATE_LEAD));
    const card = given.host.mission();
    assert.equal(card.requirements.length, 1);
    assert.equal(card.requirements[0]?.text, twoThings, "the request is never lost");
    assert.ok(card.note.startsWith(MISSION_PANEL.missionFallback));
    assert.match(formatCallLine(missionLogs(given)[0]!, new Date(0)), / attempts=1 .*fallback=1/);
  });
});

describe("a message of three requirements or more", () => {
  it("waits for Start; Defer and Make It a Requirement change the ledger; Start runs it", async () => {
    const given = await setup({
      lists: [threeListed],
      steps: [
        [read("src/a.js")],
        [edit("src/a.js", "const a = 1;", "const a = 2;")],
        says("I set a to 2."),
      ],
    });
    await send(given, fourThings);
    assert.equal(given.sent.bodies.length, 0, "no step before the approval");
    const answer = given.session.conversation.turns[1];
    assert.ok(answer?.role === "assistant");
    assert.equal(answer.text, MISSION_WAITING_TEXT);
    assert.equal(answer.state, "complete");
    let card = given.host.mission();
    assert.equal(card.state, "proposed");
    assert.equal(card.start, true);
    assert.equal(card.note, MISSION_PANEL.missionWaiting);
    assert.deepEqual(
      card.uncovered?.map((sentence) => [sentence.index, sentence.text, sentence.cover]),
      [[3, "Keep the style.", true]],
      "the sentence no requirement covers, with its one click",
    );
    await given.session.receive({ type: "missionDefer", turn: 0, requirement: "R2" });
    await given.session.receive({ type: "missionCover", turn: 0, sentence: 3 });
    card = given.host.mission();
    assert.equal(card.requirements[1]?.stateText, REQUIREMENT_STATE_WORDS.deferred);
    assert.equal(card.requirements[3]?.id, "R4");
    assert.equal(card.requirements[3]?.text, "Keep the style.");
    assert.equal(card.uncovered, undefined);
    // Details of one requirement, then hidden by the same click.
    await given.session.receive({ type: "missionShow", turn: 0, requirement: "R1" });
    assert.deepEqual(given.host.mission().requirements[0]?.shown?.files, ["src/a.js"]);
    await given.session.receive({ type: "missionShow", turn: 0, requirement: "R1" });
    assert.equal(given.host.mission().requirements[0]?.shown, undefined);
    // A click on a card that is not the newest changes nothing.
    await given.session.receive({ type: "missionDefer", turn: 5, requirement: "R1" });
    assert.notEqual(given.host.mission().requirements[0]?.state, "deferred");
    await given.session.receive({ type: "missionApprove", turn: 0 });
    const start = given.session.conversation.turns[2];
    assert.ok(start?.role === "user");
    assert.equal(start.text, MISSION_START_TEXT);
    assert.equal(given.sent.lists.length, 1, "Start lists nothing again");
    const system = systemOf(given.sent.bodies[0]!);
    assert.match(system, /R2 \[must, deferred by the user: do not work on it\]/);
    assert.match(system, /R4 \[must, pending\] Keep the style\./);
    card = given.host.mission();
    assert.equal(card.turn, 3, "the card moves under the answer that worked");
    assert.equal(card.state, "done");
    const saved = await savedOf(given);
    assert.equal(saved[0]?.approved, "user");
    assert.equal(saved[0]?.startTurn, 2);
    assert.deepEqual(
      saved[0]?.decisions.map((decision) => [decision.kind, decision.requirement]),
      [
        ["defer", "R2"],
        ["cover", "R4"],
      ],
    );
  });

  it("is read back after a reload, waiting as it was", async () => {
    const first = await setup({ lists: [threeListed], steps: [says("Done.")] });
    await send(first, fourThings);
    const id = first.session.conversation.id;
    await first.session.flush();
    await first.store.idle();
    const again = await setup(
      { lists: [threeListed], steps: [says("Done.")] },
      { store: first.store },
    );
    await again.session.receive({ type: "openConversation", id });
    const card = again.host.mission();
    assert.equal(card.state, "proposed");
    assert.equal(card.start, true);
    assert.equal(card.requirements.length, 3);
  });

  it("reaches its file through the panel's tabs, and comes back after a reload", async () => {
    // The agent's walk of the human test: the tabs' store forwarded no mission, so the card was
    // gone after a reload of the window.
    counter += 1;
    const root = path.join(parent, `project-${counter}`);
    await fs.mkdir(path.join(root, "src"), { recursive: true });
    await fs.writeFile(path.join(root, "src", "a.js"), "const a = 1;\n");
    const store = new FileStore(path.join(parent, `store-${counter}`));
    stores.push(store);
    const project = new Project(root);
    const sent: Sent = { bodies: [], lists: [], summaries: [] };
    const saved: { value: unknown } = { value: undefined };
    const opened = async (): Promise<{ tabs: ConversationTabs; posted: HostMessage[] }> => {
      const posted: HostMessage[] = [];
      let now = 1_700_000_000_000;
      const tabs = new ConversationTabs({
        base: {
          resolve: () =>
            Promise.resolve({ ok: true, options: { baseUrl: stub.url, timeoutSeconds: 10 } }),
          confirmDelete: () => Promise.resolve(true),
          log: () => undefined,
          preferredModel: () => "cabinet-chat",
          rememberModel: () => undefined,
          newId: (at) => newConversationId(at),
          clock: () => (now += 1),
          workspace: project,
        },
        // The store as the adapter gives it: the editor's own FileStore.
        store,
        post: (message) => posted.push(message),
        makeSession: (host: SessionHost) => {
          const session = new ChatSession(host, {
            answerUpdateMs: 5,
            saveEveryMs: 20,
            send: model({ lists: [threeListed], steps: [says("Done.")] }, sent),
            pauses: { resendMs: 0, retryMs: [0, 0] },
            sleep: () => Promise.resolve(),
            offerMission: true,
          });
          sessions.push(session);
          return session;
        },
        savedTabs: () => saved.value,
        saveTabs: (list: SavedTabs) => {
          saved.value = list;
        },
        confirmClose: () => Promise.resolve(true),
        badge: () => undefined,
      });
      await tabs.receive({ type: "ready" });
      return { tabs, posted };
    };
    const lastMission = (posted: HostMessage[]): ViewMission | undefined => {
      const last = posted.filter((message) => message.type === "state").pop();
      return last !== undefined && last.type === "state" ? last.state.mission : undefined;
    };
    const first = await opened();
    await first.tabs.receive({ type: "selectMode", mode: "edit" });
    await first.tabs.receive({ type: "send", text: fourThings });
    assert.equal(lastMission(first.posted)?.state, "proposed");
    await first.tabs.flush();
    first.tabs.stop();
    await store.idle();
    const index = await store.list();
    const id = index[0]?.id;
    assert.ok(id !== undefined);
    assert.equal((await store.loadMission(id)).length, 1, "the mission reached its file");
    const again = await opened();
    await again.tabs.receive({ type: "openConversation", id });
    const card = lastMission(again.posted);
    assert.equal(card?.state, "proposed");
    assert.equal(card?.start, true);
    assert.equal(card?.requirements.length, 3);
    await again.tabs.flush();
    again.tabs.stop();
  });
});

describe("going back", () => {
  async function started(): Promise<Setup> {
    const given = await setup({
      lists: [threeListed],
      steps: [
        [read("src/a.js")],
        [edit("src/a.js", "const a = 1;", "const a = 2;")],
        says("I set a to 2."),
      ],
    });
    await send(given, fourThings);
    await given.session.receive({ type: "missionApprove", turn: 0 });
    assert.equal(given.host.mission().requirements[0]?.state, "implemented");
    return given;
  }

  it("a fork before Start gives the copy its mission, waiting for Start again", async () => {
    const given = await started();
    const original = given.session.conversation.id;
    await given.session.receive({ type: "checkpoint", turn: 2, action: "fork" });
    const fork = given.session.conversation;
    assert.notEqual(fork.id, original);
    const card = given.host.mission();
    assert.equal(card.state, "proposed");
    assert.equal(card.start, true);
    assert.ok(card.requirements.every((requirement) => requirement.state === "pending"));
    await given.session.flush();
    const copied = await given.store.loadMission(fork.id);
    assert.equal(copied[0]?.id, `${fork.id}:0`);
    const kept = await given.store.loadMission(original);
    assert.equal(kept[0]?.state, "done", "the original keeps its own");
  });

  it("a fork or a restore at Start leaves the input as it was: the card's Start sends again", async () => {
    // The agent's walk of the human test: the panel's own Start text came back in the input, as
    // if the user had typed it.
    const forked = await started();
    await forked.session.receive({ type: "checkpoint", turn: 2, action: "fork" });
    assert.equal(forked.host.state().draft ?? "", "");
    assert.equal(forked.host.mission().start, true);
    const restored = await started();
    await restored.session.receive({ type: "checkpoint", turn: 2, action: "restore" });
    assert.equal(restored.host.state().draft ?? "", "");
    assert.equal(restored.host.mission().start, true);
  });

  it("a restore before the message removes its mission", async () => {
    const given = await started();
    await given.session.receive({ type: "checkpoint", turn: 0, action: "restore" });
    assert.equal(given.host.state().mission, undefined);
    await given.session.flush();
    assert.deepEqual(await savedOf(given), []);
  });

  it("a rewind of the code takes back what the files showed", async () => {
    const given = await started();
    await given.session.receive({ type: "checkpoint", turn: 2, action: "rewind" });
    assert.equal(
      await fs.readFile(path.join(given.project.root, "src", "a.js"), "utf8"),
      "const a = 1;\n",
    );
    assert.equal(given.host.mission().requirements[0]?.state, "pending");
  });
});

describe("Plan", () => {
  it("lists the plan's mission, and Carry out starts it", async () => {
    const plan = [
      "1. Set a to 2 in src/a.js.",
      "2. Set b to 2 in src/b.js.",
      "3. Add a comment to src/a.js.",
      "Each step is small and the files are named; nothing else changes in the project.",
    ].join("\n");
    const given = await setup(
      { lists: [threeListed], steps: [says(plan), says("Done as planned.")] },
      { mode: "plan" },
    );
    await send(given, fourThings);
    assert.equal(given.sent.bodies.length, 1, "the plan is written");
    assert.ok(!systemOf(given.sent.bodies[0]!).includes(MISSION_STATE_LEAD), "nothing runs yet");
    let card = given.host.mission();
    assert.equal(card.state, "proposed");
    assert.equal(card.start, undefined, "in Plan, Carry out starts it");
    assert.equal(card.note, MISSION_PANEL.missionWaitingPlan);
    await given.session.receive({ type: "carryOutPlan", mode: "edit" });
    assert.ok(systemOf(given.sent.bodies[1]!).includes(MISSION_STATE_LEAD));
    card = given.host.mission();
    assert.equal(card.state, "done");
    const saved = await savedOf(given);
    assert.equal(saved[0]?.startTurn, 2);
  });
});

describe("the requirements are never lost", () => {
  it("a correction step of M1 carries the mission state", async () => {
    const given = await setup({
      lists: [twoListed],
      steps: [
        [read("src/a.js")],
        [edit("src/a.js", "const a = 1;", "const a = 2;")],
        says("I changed src/a.js and all tests pass."),
        says("I changed src/a.js; I did not run the tests."),
      ],
    });
    await send(given, twoThings);
    assert.equal(given.sent.bodies.length, 4, "the read, the edit, the claim, the correction");
    const correction = given.sent.bodies[3]!;
    assert.match(String(correction.messages.at(-1)?.content), /^\[The editor checked your answer/);
    assert.ok(systemOf(correction).includes("R1") && systemOf(correction).includes("R2"));
  });

  it("the steps after a summary of the first steps carry every requirement", async () => {
    const given = await setup(
      {
        lists: [twoListed],
        steps: [
          ...Array.from({ length: 8 }, (_, step) => [
            read(step % 2 === 0 ? "src/a.js" : "src/b.js"),
          ]),
          says("Read."),
        ],
      },
      { compactShare: 0.01 },
    );
    await send(given, twoThings);
    assert.ok(given.sent.summaries.length > 0, "the first steps were summarised");
    for (const summary of given.sent.summaries) {
      assert.ok(!systemOf(summary).includes(MISSION_STATE_LEAD), "a summary never writes it");
    }
    const answer = given.session.conversation.turns[1];
    assert.ok(answer?.role === "assistant" && answer.stepsSummary !== undefined);
    const last = given.sent.bodies.at(-1)!;
    assert.ok(systemOf(last).includes("R1 [must"));
    assert.ok(systemOf(last).includes("R2 [must"));
  });
});

describe("the stub's decomposition", () => {
  it("starts with the panel's lead and answers in the shape the reader takes", async () => {
    assert.ok(DECOMPOSITION_LEAD.startsWith(STUB_DECOMPOSITION_LEAD));
    const text = decompositionAnswer(
      "The request, as written:\nx\n\nIts sentences, numbered:\n1. Do a. [stub:agent-edit:src/a.js]\n2. Why?",
    );
    assert.deepEqual(JSON.parse(text), {
      requirements: [
        {
          text: "Do a.",
          priority: "must",
          depends_on: [],
          acceptance: ["The change is made."],
          files: ["src/a.js"],
          sentences: [1],
        },
      ],
    });
    assert.throws(() => JSON.parse(decompositionAnswer(`1. a ${STUB_MISSION_UNREADABLE}`)));
  });

  it("runs a whole mission through the stub, its scenario going on after Start", async () => {
    assert.ok(MISSION_START_TEXT.startsWith(STUB_MISSION_START_LEAD));
    const given = await setup("stub");
    await send(
      given,
      "[stub:agent-edit:src/a.js] Change the first line of src/a.js. Make it shorter. Keep the names. Add no file.",
    );
    let card = given.host.mission();
    assert.equal(card.requirements.length, 4);
    assert.equal(card.start, true);
    await given.session.receive({ type: "missionApprove", turn: 0 });
    card = given.host.mission();
    assert.equal(card.state, "done");
    assert.equal(card.requirements[0]?.state, "implemented", "the stub edited the named file");
    assert.notEqual(
      await fs.readFile(path.join(given.project.root, "src", "a.js"), "utf8"),
      "const a = 1;\n",
    );
  });
});
