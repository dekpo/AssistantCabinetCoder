/**
 * Lot P8f (D-100): the question with choices through the panel. `ask_user` is offered in every mode
 * when the editor asks for it (and in Plan only, or nowhere, as the option says), its card waits
 * for a click, an answer in words (in the card or in the message box) or Skip, the model reads the
 * answer as the result, the tab waits meanwhile, Stop ends it, one question at a time and three in
 * an answer at most, and the card shows what was chosen, also after a reload. A scripted model and
 * a played editor on a temporary folder, no editor and no network.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import type { ChatResult, streamChat } from "../src/chat";
import type { ChatBody } from "../src/conversation";
import { parseConversation } from "../src/history";
import { formatCallLine, type CallRecord } from "../src/log";
import {
  parseWebviewMessage,
  type HostMessage,
  type ViewCall,
  type ViewState,
} from "../src/protocol";
import {
  ASK_USER,
  ASK_USER_PROMPT,
  ONE_AT_A_TIME_RESULT,
  SKIPPED_RESULT,
  TOO_MANY_QUESTIONS_RESULT,
} from "../src/questions";
import {
  ChatSession,
  type PlanDocuments,
  type QuestionModes,
  type SessionHost,
  type SessionOptions,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import {
  CARRY_OUT_PLAN_TEXT,
  STOPPED_RESULT,
  type EditDecision,
  type EditProposal,
} from "../src/tools";
import type { PlanEdit } from "../src/plans";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { startStub, type Stub } from "./stub-gateway/stub";

let parent: string;
let stub: Stub;
const stores: FileStore[] = [];
const sessions: ChatSession[] = [];

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-session-questions-")));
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

/** The editor's plan documents, played: what was shown, what the user left, what was closed. */
class Plans implements PlanDocuments {
  readonly shown: { key: string; text: string }[] = [];
  readonly closed: string[] = [];
  readonly open = new Map<string, PlanEdit>();
  changed: (() => void) | undefined;
  show(key: string, text: string, changed: () => void): Promise<void> {
    this.shown.push({ key, text });
    this.open.set(key, { text, comments: [] });
    this.changed = changed;
    return Promise.resolve();
  }
  read(key: string): PlanEdit | undefined {
    return this.open.get(key);
  }
  close(key: string): Promise<void> {
    this.closed.push(key);
    this.open.delete(key);
    return Promise.resolve();
  }
  /** The user changes the text or comments a line; the editor tells the session. */
  leave(key: string, edit: PlanEdit): void {
    this.open.set(key, edit);
    this.changed?.();
  }
}

class Project implements SessionWorkspace {
  readonly fs = nodeWorkspaceFs;
  plans?: Plans;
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
  bodies: ChatBody[];
  store: FileStore;
}

let counter = 0;

async function setup(
  steps: Step[],
  mode: string,
  offerQuestions: QuestionModes | "default" = "all",
): Promise<Setup> {
  counter += 1;
  const root = path.join(parent, `project-${counter}`);
  await fs.mkdir(path.join(root, "src"), { recursive: true });
  await fs.writeFile(path.join(root, "src", "a.js"), "module.exports = 1;\n");
  const store = new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  const host = new Host(store, new Project(root));
  const bodies: ChatBody[] = [];
  const session = new ChatSession(host, {
    answerUpdateMs: 5,
    saveEveryMs: 20,
    send: model(steps, bodies),
    pauses: { resendMs: 0, retryMs: [0, 0] },
    sleep: () => Promise.resolve(),
    ...(offerQuestions === "default" ? {} : { offerQuestions }),
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model: "cabinet-chat" });
  await session.receive({ type: "selectMode", mode });
  return { host, session, bodies, store };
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

/** Waits until the page was sent a question that takes clicks; its number. */
async function waitForCard(host: Host, after = 0): Promise<number> {
  // Lot P4b (D-123): bounded in time, not in turns of the event loop, which a loaded computer
  // spends faster than the session works (the Mac's flaky runs of 21 December 2026).
  const started = Date.now();
  while (Date.now() - started < 10_000) {
    const last = host.posted.filter((message) => message.type === "state").pop();
    if (last?.type === "state") {
      const turn = last.state.turns.at(-1);
      const open = (turn?.role === "assistant" ? (turn.steps ?? []) : [])
        .flatMap((round) => round.calls)
        .find((call) => (call.question?.ask ?? 0) > after);
      if (open?.question?.ask !== undefined) {
        return open.question.ask;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  throw new Error("no question card");
}

const QUESTION = {
  question: "Which store should the cart use?",
  choices: [
    { label: "Local storage", description: "Kept in this browser only." },
    { label: "The server" },
    "A cookie",
  ],
};
const ASK: Call = { name: ASK_USER, args: QUESTION };

describe("the question with choices in the panel", () => {
  for (const mode of ["manual", "edit", "plan", "auto"]) {
    it(`offers ask_user last, with its sentence, in ${mode}`, async () => {
      const run = await setup([], mode);
      await run.session.receive({ type: "send", text: "hello" });
      assert.equal(toolNames(run.bodies[0]).at(-1), ASK_USER);
      assert.ok(systemOf(run.bodies[0]).includes(ASK_USER_PROMPT));
    });
  }

  it("is not offered without the editor's option, so the request is the one before", async () => {
    const run = await setup([], "manual", "default");
    await run.session.receive({ type: "send", text: "hello" });
    assert.equal(toolNames(run.bodies[0]).includes(ASK_USER), false);
    assert.equal(systemOf(run.bodies[0]).includes(ASK_USER_PROMPT), false);
  });

  it("is offered in Plan only when the option says so", async () => {
    const auto = await setup([], "auto", "plan");
    await auto.session.receive({ type: "send", text: "hello" });
    assert.equal(toolNames(auto.bodies[0]).includes(ASK_USER), false);
    const plan = await setup([], "plan", "plan");
    await plan.session.receive({ type: "send", text: "hello" });
    assert.equal(toolNames(plan.bodies[0]).at(-1), ASK_USER);
  });

  it("waits for a click, gives the choice to the model and keeps it on the card", async () => {
    const run = await setup([[ASK], { text: "Local storage it is." }], "auto");
    const sent = run.session.receive({ type: "send", text: "add a cart" });
    const ask = await waitForCard(run.host);
    // The tab waits for the user, and the card is drawn whole.
    assert.equal(run.session.waitingForUser, true);
    const card = callsOf(run.host.state())[0];
    assert.equal(card?.status, "awaiting");
    assert.equal(card?.label, "Question");
    assert.deepEqual(card?.question, {
      question: QUESTION.question,
      choices: [
        { label: "Local storage", detail: "Kept in this browser only." },
        { label: "The server" },
        { label: "A cookie" },
      ],
      ask,
    });
    // A click on another card names nothing.
    await run.session.receive({ type: "questionAnswer", ask: ask + 100, choice: 1 });
    assert.equal(run.session.waitingForUser, true);
    await run.session.receive({ type: "questionAnswer", ask, choice: 0 });
    await sent;
    assert.equal(run.session.waitingForUser, false);
    assert.equal(
      resultsOf(run.bodies[1])[0],
      "The user chose: Local storage. (Kept in this browser only.)",
    );
    const ended = callsOf(run.host.state())[0];
    assert.equal(ended?.status, "done");
    assert.equal(ended?.note, "answered");
    assert.equal(ended?.question?.chosen, 0);
    assert.equal(ended?.question?.ask, undefined);
    // The log names the tool, never the question or the answer.
    const record = run.host.logs.find((each) => each.tool === ASK_USER);
    assert.ok(record !== undefined);
    const line = formatCallLine(record, new Date());
    assert.equal(/store|Local|cart/i.test(line), false, line);
  });

  it("takes words of the user's own, from the card or from the message box", async () => {
    const card = await setup([[ASK], { text: "OK." }], "manual");
    const first = card.session.receive({ type: "send", text: "add a cart" });
    const ask = await waitForCard(card.host);
    await card.session.receive({ type: "questionAnswer", ask, text: "  IndexedDB, please " });
    await first;
    assert.equal(
      resultsOf(card.bodies[1])[0],
      "The user answered in their own words:\nIndexedDB, please",
    );
    assert.equal(callsOf(card.host.state())[0]?.question?.text, "IndexedDB, please");

    const box = await setup([[ASK], { text: "OK." }], "manual");
    const second = box.session.receive({ type: "send", text: "add a cart" });
    await waitForCard(box.host);
    // What is typed in the message box while a question waits answers it; nothing is queued.
    await box.session.receive({ type: "queue", text: "the server" });
    await second;
    assert.equal(resultsOf(box.bodies[1])[0], "The user answered in their own words:\nthe server");
    assert.equal(box.host.state().queue, undefined);
  });

  it("lets the model decide on Skip", async () => {
    const run = await setup([[ASK], { text: "I chose the server." }], "edit");
    const sent = run.session.receive({ type: "send", text: "add a cart" });
    const ask = await waitForCard(run.host);
    await run.session.receive({ type: "questionAnswer", ask, skip: true });
    await sent;
    assert.equal(resultsOf(run.bodies[1])[0], SKIPPED_RESULT);
    const ended = callsOf(run.host.state())[0];
    assert.equal(ended?.note, "left to the agent");
    assert.equal(ended?.question?.skipped, true);
  });

  it("ends with the answer's Stop", async () => {
    const run = await setup([[ASK]], "manual");
    const sent = run.session.receive({ type: "send", text: "add a cart" });
    await waitForCard(run.host);
    await run.session.receive({ type: "stop" });
    await sent;
    assert.equal(run.session.waitingForUser, false);
    const ended = callsOf(run.host.state())[0];
    assert.equal(ended?.status, "stopped");
    assert.equal(ended?.question?.chosen, undefined);
  });

  it("asks one question at a time: a second of the same step is refused", async () => {
    const run = await setup([[ASK, ASK], { text: "OK." }], "manual");
    const sent = run.session.receive({ type: "send", text: "add a cart" });
    const ask = await waitForCard(run.host);
    await run.session.receive({ type: "questionAnswer", ask, choice: 2 });
    await sent;
    const results = resultsOf(run.bodies[1]);
    assert.equal(results[0], "The user chose: A cookie.");
    assert.equal(results[1], ONE_AT_A_TIME_RESULT);
    assert.equal(callsOf(run.host.state())[1]?.note, "not asked");
  });

  it("asks three questions in an answer at most", async () => {
    const asks = (label: string): Call => ({
      name: ASK_USER,
      args: { question: `Which ${label}?`, choices: ["One", "Two"] },
    });
    const run = await setup(
      [[asks("a")], [asks("b")], [asks("c")], [asks("d")], { text: "OK." }],
      "manual",
    );
    const sent = run.session.receive({ type: "send", text: "do it" });
    let last = 0;
    for (let question = 0; question < 3; question += 1) {
      const ask = await waitForCard(run.host, last);
      last = ask;
      await run.session.receive({ type: "questionAnswer", ask, choice: 1 });
    }
    await sent;
    assert.equal(resultsOf(run.bodies[4]).at(-1), TOO_MANY_QUESTIONS_RESULT);
  });

  it("keeps an answered card out of the fold of a long answer (the night's step 0)", async () => {
    const read: Call = { name: "read_file", args: { path: "src/a.js" } };
    const run = await setup([[read], [ASK], [read], { text: "Done with the server." }], "plan");
    const sent = run.session.receive({ type: "send", text: "add a cart" });
    const ask = await waitForCard(run.host);
    await run.session.receive({ type: "questionAnswer", ask, choice: 1 });
    await sent;
    const turn = run.host.state().turns.at(-1);
    assert.ok(turn?.role === "assistant");
    assert.equal(typeof turn.worked, "string");
    // The card stands below the line, whole with its choice; the fold holds the rest only.
    assert.equal(turn.answered?.length, 1);
    assert.equal(turn.answered?.[0]?.question?.chosen, 1);
    assert.equal(turn.answered?.[0]?.question?.question, QUESTION.question);
    const folded = (turn.steps ?? []).flatMap((round) => round.calls);
    assert.equal(
      folded.some((call) => call.question !== undefined),
      false,
    );
    assert.equal(folded.length, 2);
  });

  it("leaves a stopped question and a short answer as they were drawn", async () => {
    const short = await setup([[ASK], { text: "OK." }], "plan");
    const sent = short.session.receive({ type: "send", text: "add a cart" });
    const ask = await waitForCard(short.host);
    await short.session.receive({ type: "questionAnswer", ask, skip: true });
    await sent;
    const turn = short.host.state().turns.at(-1);
    assert.ok(turn?.role === "assistant");
    // Two steps: nothing is folded, the card stays in its step.
    assert.equal(turn.worked, undefined);
    assert.equal(turn.answered, undefined);
    assert.equal(callsOf(short.host.state())[0]?.question?.skipped, true);

    const read: Call = { name: "read_file", args: { path: "src/a.js" } };
    const stopped = await setup([[read], [read], [ASK]], "plan");
    const going = stopped.session.receive({ type: "send", text: "add a cart" });
    await waitForCard(stopped.host);
    await stopped.session.receive({ type: "stop" });
    await going;
    const ended = stopped.host.state().turns.at(-1);
    assert.ok(ended?.role === "assistant");
    // A card that has no answer is folded with the rest.
    assert.equal(ended.answered, undefined);
  });

  it("keeps the answer with the conversation, read back strictly", async () => {
    const run = await setup([[ASK], { text: "OK." }], "manual");
    const sent = run.session.receive({ type: "send", text: "add a cart" });
    const ask = await waitForCard(run.host);
    await run.session.receive({ type: "questionAnswer", ask, choice: 1 });
    await sent;
    await run.session.flush();
    await run.store.idle();
    const id = run.host.state().conversationId;
    assert.ok(id !== undefined);
    const text = await fs.readFile(run.store.fileOf(id), "utf8");
    const saved = parseConversation(text);
    const turn = saved?.turns.at(-1);
    assert.ok(turn?.role === "assistant");
    const step = turn.steps?.[0]?.calls[0];
    assert.deepEqual(step?.answer, { kind: "choice", choice: 1 });
    // A shape that is not one of the three is dropped, the call kept.
    const broken = parseConversation(text.replace('"kind":"choice"', '"kind":"other"'));
    const call = (broken?.turns.at(-1) as typeof turn | undefined)?.steps?.[0]?.calls[0];
    assert.ok(call !== undefined);
    assert.equal(call.answer, undefined);
  });
});

describe("the page's answer to a question", () => {
  it("is one of a choice, words or Skip, for a card's number", () => {
    assert.deepEqual(parseWebviewMessage({ type: "questionAnswer", ask: 3, choice: 0 }), {
      type: "questionAnswer",
      ask: 3,
      choice: 0,
    });
    assert.deepEqual(parseWebviewMessage({ type: "questionAnswer", ask: 3, text: "yes" }), {
      type: "questionAnswer",
      ask: 3,
      text: "yes",
    });
    assert.deepEqual(parseWebviewMessage({ type: "questionAnswer", ask: 3, skip: true }), {
      type: "questionAnswer",
      ask: 3,
      skip: true,
    });
    for (const wrong of [
      { type: "questionAnswer", ask: 0, choice: 0 },
      { type: "questionAnswer", ask: 3, choice: -1 },
      { type: "questionAnswer", ask: 3, choice: 1.5 },
      { type: "questionAnswer", ask: 3, text: "   " },
      { type: "questionAnswer", ask: 3, text: "x".repeat(4_001) },
      { type: "questionAnswer", ask: 3, skip: false },
      { type: "questionAnswer", ask: 3, choice: 0, skip: true },
      { type: "questionAnswer", ask: 3 },
    ]) {
      assert.equal(parseWebviewMessage(wrong), undefined, JSON.stringify(wrong));
    }
  });

  it("is told apart from the stopped result", () => {
    assert.notEqual(STOPPED_RESULT, SKIPPED_RESULT);
  });
});

const PLAN = ["# Plan", "1. Read the cart.", "2. Add the store.", "3. Test it."].join("\n");

/** A plan answered in Plan mode, with the editor's plan documents played. */
async function planned(steps: Step[] = []): Promise<Setup & { plans: Plans }> {
  const run = await setup([{ text: PLAN }, ...steps], "plan", "none");
  const plans = new Plans();
  run.host.workspace.plans = plans;
  await run.session.receive({ type: "send", text: "plan a cart" });
  return { ...run, plans };
}

function lastTurn(state: ViewState): ViewState["turns"][number] | undefined {
  return state.turns.at(-1);
}

describe("the plan as a document", () => {
  it("offers to open the plan only where the editor can show it", async () => {
    const without = await setup([{ text: PLAN }], "plan", "none");
    await without.session.receive({ type: "send", text: "plan a cart" });
    const plain = lastTurn(without.host.state());
    assert.equal(plain?.role === "assistant" && plain.planChoices, true);
    assert.equal(plain?.role === "assistant" ? plain.planOpen : "user", undefined);
    const run = await planned();
    const turn = lastTurn(run.host.state());
    assert.equal(turn?.role === "assistant" ? turn.planOpen : undefined, true);
    assert.equal(turn?.role === "assistant" ? turn.planDocument : "user", undefined);
  });

  it("opens the plan beside and sends it unchanged as the plain carry out", async () => {
    const run = await planned([{ text: "Done." }]);
    await run.session.receive({ type: "openPlan" });
    assert.equal(run.plans.shown.length, 1);
    assert.equal(run.plans.shown[0]?.text, PLAN);
    const turn = lastTurn(run.host.state());
    assert.match(
      turn?.role === "assistant" ? (turn.planDocument ?? "") : "",
      /^Change the plan's text/,
    );
    await run.session.receive({ type: "carryOutPlan", mode: "edit" });
    const asked = run.bodies[1]?.messages.filter((message) => message.role === "user").at(-1);
    assert.equal(asked?.content, CARRY_OUT_PLAN_TEXT);
    assert.deepEqual(run.plans.closed, [run.plans.shown[0]?.key]);
    assert.equal(run.host.state().mode, "edit");
  });

  it("starts the plan as changed, with the comments and their lines", async () => {
    const run = await planned([{ text: "Done." }]);
    await run.session.receive({ type: "openPlan" });
    const key = run.plans.shown[0]?.key ?? "";
    const text = PLAN.replace("3. Test it.", "3. Test it twice.");
    run.plans.leave(key, { text, comments: [{ line: 3, text: "Use IndexedDB" }] });
    const turn = lastTurn(run.host.state());
    const line = turn?.role === "assistant" ? (turn.planDocument ?? "") : "";
    assert.ok(line.startsWith("Start sends your changes to the plan and 1 comment"), line);
    assert.ok(line.includes("closing it loses them"));
    await run.session.receive({ type: "carryOutPlan", mode: "auto" });
    const asked = run.bodies[1]?.messages.filter((message) => message.role === "user").at(-1);
    const sent = typeof asked?.content === "string" ? asked.content : "";
    assert.ok(sent.startsWith("Carry out this plan, as I changed it."));
    assert.ok(sent.includes("3. Test it twice."));
    assert.ok(sent.endsWith('- Line 3 ("2. Add the store."): Use IndexedDB'));
  });

  it("asks for a new plan from the comments and stays in Plan", async () => {
    const run = await planned([{ text: "A better plan." }]);
    await run.session.receive({ type: "openPlan" });
    const key = run.plans.shown[0]?.key ?? "";
    // Nothing left in the document: nothing to send.
    await run.session.receive({ type: "revisePlan" });
    assert.equal(run.bodies.length, 1);
    run.plans.leave(key, { text: PLAN, comments: [{ line: 4, text: "Which tests?" }] });
    await run.session.receive({ type: "revisePlan" });
    assert.equal(run.bodies.length, 2);
    const asked = run.bodies[1]?.messages.filter((message) => message.role === "user").at(-1);
    const sent = typeof asked?.content === "string" ? asked.content : "";
    assert.ok(sent.startsWith("Write a new plan that takes my comments into account."));
    assert.ok(sent.includes('- Line 4 ("3. Test it."): Which tests?'));
    assert.equal(run.host.state().mode, "plan");
  });

  it("keeps the changed text with the answer, never the comments", async () => {
    const run = await planned();
    await run.session.receive({ type: "openPlan" });
    const key = run.plans.shown[0]?.key ?? "";
    const text = `${PLAN}\n4. Ship.`;
    run.plans.leave(key, { text, comments: [{ line: 1, text: "secret remark" }] });
    await run.session.flush();
    await run.store.idle();
    const id = run.host.state().conversationId ?? "";
    const saved = await fs.readFile(run.store.fileOf(id), "utf8");
    assert.ok(saved.includes("4. Ship."));
    assert.equal(saved.includes("secret remark"), false);
    const turn = parseConversation(saved)?.turns.at(-1);
    assert.equal(turn?.role === "assistant" ? turn.planText : undefined, text);
    // Back as it was: the saved text goes.
    run.plans.leave(key, { text: PLAN, comments: [] });
    await run.session.flush();
    await run.store.idle();
    const again = parseConversation(await fs.readFile(run.store.fileOf(id), "utf8"))?.turns.at(-1);
    assert.equal(again?.role === "assistant" ? again.planText : "user", undefined);
  });
});
