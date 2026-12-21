/**
 * Lot P7j (D-114, D-115): the tools of other programs in the panel's session: offered only with
 * the option, at most ten, never in Plan nor with a role; each call asks on a card with its
 * arguments in full, in Auto too, unless the tool was allowed for the conversation; the result is
 * bounded material; the log names no program, tool, argument or result.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import type { ChatResult, streamChat } from "../src/chat";
import type { ChatBody } from "../src/conversation";
import { formatCallLine, type CallRecord } from "../src/log";
import { PROGRAM_PANEL, describeProgramCall, describeProgramEnd } from "../src/messages";
import {
  FOREIGN_TOOLS_PROMPT,
  MAX_FOREIGN_RESULT_CHARS,
  MAX_FOREIGN_TOOLS,
  REJECTED_FOREIGN_RESULT,
  foreignFailureResult,
  offerOf,
  resultLead,
  toolFingerprint,
  type ForeignOffer,
  type KnownTool,
  type McpEnd,
  type ProgramEntry,
  type ProgramTools,
} from "../src/programs";
import type { HostMessage, ViewCall, ViewState, ViewTurn } from "../src/protocol";
import {
  ChatSession,
  type SessionHost,
  type SessionResolution,
  type SessionWorkspace,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { STUB_AGENTS, startStub, type Stub } from "./stub-gateway/stub";

const known = (name: string, ticked = true): KnownTool => {
  const tool = {
    name,
    description: `The tool ${name}.`,
    parameters: { type: "object", properties: { text: { type: "string" } } },
  };
  return { ...tool, fingerprint: toolFingerprint(tool), ticked };
};

/** Two programs, twelve tools ticked: ten are offered. */
const ENTRIES: ProgramEntry[] = [
  {
    name: "notes",
    command: "node",
    args: ["notes.js"],
    env: {},
    on: true,
    tools: [known("echo_text"), known("add_numbers"), known("unticked", false)],
  },
  {
    name: "extra",
    command: "node",
    args: ["extra.js"],
    env: {},
    on: true,
    tools: Array.from({ length: 10 }, (_, index) => known(`tool_${String(index)}`)),
  },
];

type Answer = { result: unknown } | { failure: McpEnd };

class Programs implements ProgramTools {
  calls: { name: string; args: Record<string, unknown> }[] = [];
  answer: (offer: ForeignOffer, args: Record<string, unknown>) => Answer = () => ({
    result: { content: [{ type: "text", text: "forty-two" }] },
  });
  offer(): ForeignOffer[] {
    return offerOf(ENTRIES);
  }
  call(offer: ForeignOffer, args: Record<string, unknown>): Promise<Answer> {
    this.calls.push({ name: offer.name, args });
    return Promise.resolve(this.answer(offer, args));
  }
}

let parent: string;
let stub: Stub;
let agentsStub: Stub;
const stores: FileStore[] = [];
const sessions: ChatSession[] = [];

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-programs-")));
  stub = await startStub({});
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

interface Run {
  session: ChatSession;
  programs: Programs;
  bodies: ChatBody[];
  logs: CallRecord[];
  state(): ViewState;
}

let counter = 0;

async function start(
  steps: { name: string; args: object }[][],
  options: { offer?: boolean; agents?: boolean } = {},
): Promise<Run> {
  counter += 1;
  const project = path.join(parent, `project-${String(counter)}`);
  await fs.mkdir(project, { recursive: true });
  const store = new FileStore(path.join(parent, `store-${String(counter)}`));
  stores.push(store);
  const programs = new Programs();
  const workspace: SessionWorkspace = {
    availability: () => "on",
    roots: () => [project],
    fs: nodeWorkspaceFs,
    programs,
    showProposal: () => Promise.resolve(),
    closeProposal: () => Promise.resolve(),
    applyProposal: () => Promise.resolve("applied"),
  };
  const posted: HostMessage[] = [];
  const logs: CallRecord[] = [];
  const bodies: ChatBody[] = [];
  let now = 1_700_000_000_000;
  const server = options.agents === true ? agentsStub : stub;
  const host: SessionHost = {
    store: store as ConversationStore,
    workspace,
    resolve: (): Promise<SessionResolution> =>
      Promise.resolve({ ok: true, options: { baseUrl: server.url, timeoutSeconds: 10 } }),
    post: (message) => void posted.push(message),
    confirmDelete: () => Promise.resolve(true),
    log: (record) => void logs.push(record),
    preferredModel: () => undefined,
    rememberModel: () => undefined,
    newId: (at) => newConversationId(at),
    clock: () => ++now,
  };
  let at = 0;
  const send = ((_options, body, handlers): Promise<ChatResult> => {
    bodies.push(JSON.parse(JSON.stringify(body)) as ChatBody);
    handlers.onFirstEvent();
    const calls = steps[at++];
    if (calls === undefined || calls.length === 0) {
      handlers.onText("Done.");
      return Promise.resolve({ outcome: "complete", phase: "answering", durationMs: 1 });
    }
    return Promise.resolve({
      outcome: "complete",
      phase: "answering",
      durationMs: 1,
      toolCalls: calls.map((call, index) => ({
        id: `call_${String(at)}_${String(index)}`,
        name: call.name,
        arguments: JSON.stringify(call.args),
      })),
    });
  }) as typeof streamChat;
  const session = new ChatSession(host, {
    answerUpdateMs: 5,
    saveEveryMs: 20,
    send,
    ...(options.offer === false ? {} : { offerPrograms: true }),
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model: "cabinet-chat" });
  return {
    session,
    programs,
    bodies,
    logs,
    state: () => {
      const last = posted.filter((message) => message.type === "state").pop();
      assert.ok(last?.type === "state");
      return last.state;
    },
  };
}

async function until(condition: () => boolean): Promise<void> {
  const started = Date.now();
  while (!condition()) {
    if (Date.now() - started > 5000) {
      throw new Error("timed out");
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

const answerOf = (state: ViewState): Extract<ViewTurn, { role: "assistant" }> => {
  const turn = state.turns.at(-1);
  assert.ok(turn?.role === "assistant");
  return turn;
};
const callsOf = (state: ViewState): ViewCall[] =>
  (answerOf(state).steps ?? []).flatMap((round) => round.calls);
const asking = (run: Run): ViewCall | undefined =>
  run.state().turns.at(-1)?.role === "assistant"
    ? callsOf(run.state()).find((call) => call.command?.state === "asking")
    : undefined;
const toolNames = (body: ChatBody | undefined): string[] =>
  (body?.tools ?? []).map((tool) => (tool as { function: { name: string } }).function.name);
const systemOf = (body: ChatBody | undefined): string => String(body?.messages[0]?.content ?? "");
const lastResult = (run: Run): string => {
  const messages = run.bodies.at(-1)?.messages ?? [];
  return String(messages.at(-1)?.content ?? "");
};
const echo = (text: string) => ({ name: "notes__echo_text", args: { text } });

/** Sends a message and answers the first card with `click`. */
async function answered(run: Run, click: "commandRun" | "commandReject" | "commandList") {
  const sent = run.session.receive({ type: "send", text: "Use the notes program" });
  await until(() => asking(run) !== undefined);
  const card = asking(run)?.command;
  await run.session.receive({ type: click, ask: card?.ask });
  await sent;
  return card;
}

describe("the tools of other programs offered to the model", () => {
  it("are not offered by a session built without the option", async () => {
    const run = await start([], { offer: false });
    await run.session.receive({ type: "send", text: "Hello" });
    assert.equal(
      toolNames(run.bodies[0]).some((name) => name.includes("__")),
      false,
    );
    assert.equal(systemOf(run.bodies[0]).includes(FOREIGN_TOOLS_PROMPT), false);
  });

  it("are offered after the panel's own tools, ten at most, with their sentence", async () => {
    const run = await start([]);
    await run.session.receive({ type: "send", text: "Hello" });
    const names = toolNames(run.bodies[0]);
    const foreign = names.filter((name) => name.includes("__"));
    assert.equal(foreign.length, MAX_FOREIGN_TOOLS);
    assert.deepEqual(foreign.slice(0, 2), ["notes__echo_text", "notes__add_numbers"]);
    assert.equal(foreign.includes("notes__unticked"), false);
    assert.deepEqual(names.slice(-foreign.length), foreign, "after the panel's own");
    assert.ok(systemOf(run.bodies[0]).includes(FOREIGN_TOOLS_PROMPT));
  });

  it("are not offered in Plan", async () => {
    const run = await start([]);
    await run.session.receive({ type: "selectMode", mode: "plan" });
    await run.session.receive({ type: "send", text: "Plan it" });
    assert.equal(
      toolNames(run.bodies[0]).some((name) => name.includes("__")),
      false,
    );
  });

  it("are not offered with a role, which never names them", async () => {
    const run = await start([], { agents: true });
    await until(() => (run.state().roles ?? []).length > 0);
    await run.session.receive({ type: "selectRole", role: "reviewer" });
    await run.session.receive({ type: "send", text: "Review it" });
    assert.equal(
      toolNames(run.bodies[0]).some((name) => name.includes("__")),
      false,
    );
  });
});

describe("a call to another program's tool", () => {
  it("asks on a card in every mode but Plan, Auto too, with the arguments in full", async () => {
    const long = "word ".repeat(500);
    for (const mode of ["manual", "edit", "auto"]) {
      const run = await start([[echo(long)]]);
      await run.session.receive({ type: "selectMode", mode });
      const sent = run.session.receive({ type: "send", text: "Use the notes program" });
      await until(() => asking(run) !== undefined);
      assert.equal(run.programs.calls.length, 0, mode);
      const call = asking(run);
      assert.equal(call?.label, PROGRAM_PANEL.toolLabel);
      assert.equal(call?.target, "notes: echo_text");
      const card = call?.command;
      assert.equal(card?.text, JSON.stringify({ text: long }, undefined, 2));
      assert.equal(card?.program, true);
      assert.equal(card?.about, true);
      assert.deepEqual(card?.reasons, [
        PROGRAM_PANEL.cardWhat("notes", "echo_text"),
        PROGRAM_PANEL.cardRights,
      ]);
      await run.session.receive({ type: "commandRun", ask: card?.ask });
      await sent;
      assert.deepEqual(run.programs.calls, [{ name: "notes__echo_text", args: { text: long } }]);
      assert.ok(lastResult(run).startsWith(resultLead("notes", "echo_text")));
      assert.ok(lastResult(run).endsWith("forty-two"));
      const [ended] = callsOf(run.state());
      assert.equal(ended?.status, "done");
      assert.equal(ended?.note, describeProgramCall(false, 0));
      assert.equal(ended?.command, undefined, "no card once answered");
    }
  });

  it("is not run when the user rejects it, and the model is told", async () => {
    const run = await start([[echo("hi")]]);
    await answered(run, "commandReject");
    assert.equal(run.programs.calls.length, 0);
    assert.equal(lastResult(run), REJECTED_FOREIGN_RESULT);
    const [call] = callsOf(run.state());
    assert.equal(call?.status, "rejected");
    assert.equal(call?.note, PROGRAM_PANEL.rejected);
  });

  it("runs without asking again once allowed, in this conversation only", async () => {
    const run = await start([[echo("one")], [echo("two")], [], [echo("three")]]);
    await answered(run, "commandList");
    assert.deepEqual(
      run.programs.calls.map((call) => call.args["text"]),
      ["one", "two"],
    );
    await run.session.receive({ type: "newConversation" });
    const again = run.session.receive({ type: "send", text: "Once more" });
    await until(() => asking(run) !== undefined);
    await run.session.receive({ type: "commandReject", ask: asking(run)?.command?.ask });
    await again;
    assert.equal(run.programs.calls.length, 2);
  });

  it("gives a picture's place as a line, and a failure the program says as a failed call", async () => {
    const run = await start([[echo("picture")]]);
    run.programs.answer = () => ({
      result: {
        isError: true,
        content: [
          { type: "image", data: "AAAA", mimeType: "image/png" },
          { type: "text", text: "no such note" },
        ],
      },
    });
    await answered(run, "commandRun");
    const [call] = callsOf(run.state());
    assert.equal(call?.status, "failed");
    assert.equal(call?.note, describeProgramCall(true, 1));
    assert.equal(lastResult(run).includes("AAAA"), false);
    assert.ok(lastResult(run).includes("no such note"));
  });

  it("bounds a long result, its beginning and its end kept", async () => {
    const run = await start([[echo("long")]]);
    run.programs.answer = () => ({
      result: { content: [{ type: "text", text: `START${"x".repeat(50_000)}END` }] },
    });
    await answered(run, "commandRun");
    const result = lastResult(run);
    assert.ok(result.length <= MAX_FOREIGN_RESULT_CHARS + 400, String(result.length));
    assert.ok(result.includes("START"));
    assert.ok(result.endsWith("END"));
  });

  it("says why a tool gave no result: changed since ticked, or the program's own end", async () => {
    for (const end of ["changed", "timeout", "not_started", "exited"] as const) {
      const run = await start([[echo("x")]]);
      run.programs.answer = () => ({ failure: end });
      await answered(run, "commandRun");
      const [call] = callsOf(run.state());
      assert.equal(call?.status, "failed", end);
      assert.equal(call?.note, describeProgramEnd(end), end);
      assert.equal(lastResult(run), foreignFailureResult(end, "notes", "echo_text"), end);
    }
  });

  it("is an unknown tool when the request did not offer it, and nothing is called", async () => {
    const run = await start([[{ name: "notes__unticked", args: {} }]]);
    await run.session.receive({ type: "send", text: "Use it" });
    assert.equal(run.programs.calls.length, 0);
    assert.equal(callsOf(run.state())[0]?.status, "failed");
  });

  it("is stopped with the answer while its card asks", async () => {
    const run = await start([[echo("x")]]);
    const sent = run.session.receive({ type: "send", text: "Use the notes program" });
    await until(() => asking(run) !== undefined);
    await run.session.receive({ type: "stop" });
    await sent;
    assert.equal(run.programs.calls.length, 0);
  });

  it("leaves no program, tool, argument or result in the log (the no-store rule)", async () => {
    const secret = "PROGRAM-SECRET-5c1e";
    const run = await start([[echo(`${secret}-argument`)], [echo("again")]]);
    run.programs.answer = (_offer, args) =>
      args["text"] === "again"
        ? { failure: "timeout" }
        : { result: { content: [{ type: "text", text: `${secret}-result` }] } };
    await answered(run, "commandList");
    const lines = run.logs.map((record) => formatCallLine(record, new Date(0))).join("\n");
    assert.match(lines, /call=tool .*tool=other/);
    assert.match(lines, /reason=program_failed/);
    assert.equal(/notes|echo|secret|again/i.test(lines), false, lines);
    assert.equal(JSON.stringify(run.state().notice ?? "").includes(secret), false);
  });
});
