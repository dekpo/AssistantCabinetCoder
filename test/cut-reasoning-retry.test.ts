/**
 * Lot R6 (D-151, D-150 point 8.2): a request whose reasoning reached the ceiling with no answer
 * (`cut_reasoning`) is never sent again as it is: the same request would be cut again. In R5,
 * `coder-compact` lost three runs of 26 this way (209 s each, 16 requirements), one at its fifth
 * step. With the option, it goes again once, another way: the card's lowest reasoning level when
 * it has levels and that level was not the one in force (the one sent, else the card's default);
 * else the resend's temperature and one line that asks for the next tool call. A second cut is the failure it is today. Off for a session
 * built without the option (lesson 140).
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import type { ChatResult, streamChat } from "../src/chat";
import type { ChatBody } from "../src/conversation";
import type { CallRecord } from "../src/log";
import type { HostMessage } from "../src/protocol";
import {
  CUT_REASONING_LINE,
  ChatSession,
  NOT_RESENT_REASONS,
  RESEND_TEMPERATURE,
  RETRY_CUT_REASONING,
  type SessionHost,
  type SessionOptions,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import type { EditDecision } from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { startStub, type Stub } from "./stub-gateway/stub";
import { readText } from "./support/repo";

let stub: Stub;
let parent: string;
const sessions: ChatSession[] = [];
const stores: FileStore[] = [];

before(async () => {
  stub = await startStub({ mode: "profiles-server" });
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-cut-retry-")));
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
  applyProposal(): Promise<EditDecision> {
    return Promise.resolve("applied");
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
}

const CUT: ChatResult = {
  outcome: "failed",
  phase: "answering",
  durationMs: 1,
  code: "empty_answer",
  reason: "cut_reasoning",
};

/** A model whose request number `cuts` (from 1) end on a cut reasoning; the others answer. */
function script(bodies: ChatBody[], cuts: readonly number[]): NonNullable<SessionOptions["send"]> {
  return ((_options, body, handlers, _signal, log): Promise<ChatResult> => {
    bodies.push(JSON.parse(JSON.stringify(body)) as ChatBody);
    handlers.onFirstEvent();
    if (cuts.includes(bodies.length)) {
      handlers.onReasoning?.("I wonder, and wonder again.");
      log({ call: "chat", durationMs: 1, status: 200, failure: "cut_reasoning" });
      return Promise.resolve(CUT);
    }
    log({ call: "chat", durationMs: 1, status: 200 });
    handlers.onText("Here is the answer.");
    return Promise.resolve({ outcome: "complete", phase: "answering", durationMs: 1 });
  }) as typeof streamChat;
}

let counter = 0;

interface Played {
  bodies: ChatBody[];
  host: Host;
}

async function play(
  cuts: readonly number[],
  options: { retry?: boolean; model?: string; effort?: string } = {},
): Promise<Played> {
  counter += 1;
  const project = path.join(parent, `project-${counter}`);
  await fs.mkdir(project, { recursive: true });
  const store = new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  const host = new Host(store, new Project(project));
  const bodies: ChatBody[] = [];
  const session = new ChatSession(host, {
    answerUpdateMs: 5,
    saveEveryMs: 20,
    send: script(bodies, cuts),
    pauses: { resendMs: 0, retryMs: [0, 0] },
    sleep: () => Promise.resolve(),
    ...(options.retry === undefined ? {} : { retryCutReasoning: options.retry }),
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model: options.model ?? "coder-medium" });
  if (options.effort !== undefined) {
    await session.receive({ type: "selectEffort", level: options.effort });
  }
  await session.receive({ type: "selectMode", mode: "edit" });
  await session.receive({ type: "send", text: "work" });
  await session.flush();
  return { bodies, host };
}

function lastTurn(played: Played): { failure: string | undefined; blocks: string } {
  const state = played.host.posted.flatMap((message) =>
    message.type === "state" ? [message.state] : [],
  );
  const turn = state.at(-1)?.turns.at(-1);
  assert.ok(turn !== undefined && turn.role === "assistant");
  return { failure: turn.failure, blocks: JSON.stringify(turn.blocks) };
}

describe("a reasoning cut with no answer", () => {
  it("is never sent again by a session built without the option", async () => {
    assert.equal(RETRY_CUT_REASONING, false);
    assert.ok(NOT_RESENT_REASONS.has("cut_reasoning"));
    const played = await play([1]);
    assert.equal(played.bodies.length, 1);
    assert.ok(lastTurn(played).failure !== undefined);
  });

  it("goes again once with the card's lowest level, and nothing else changed", async () => {
    // The stub's models have the levels low, medium and high, and low as their default.
    const played = await play([1], { retry: true, model: "coder-large", effort: "high" });
    assert.equal(played.bodies.length, 2);
    const [first, second] = played.bodies;
    assert.equal(first?.reasoning_effort, "high");
    assert.equal(second?.reasoning_effort, "low");
    assert.equal(second?.temperature, undefined);
    assert.deepEqual(second?.messages, first?.messages);
    const shown = lastTurn(played);
    assert.equal(shown.failure, undefined);
    assert.ok(shown.blocks.includes("Here is the answer."));
  });

  it("asks for the next tool call, at the resend's temperature, when no lower level exists", async () => {
    // Already at the lowest level: the level cannot be what changes.
    const lowest = await play([1], { retry: true, model: "coder-large", effort: "low" });
    // No level asked: the card's default is in force, and it is the lowest.
    const none = await play([1], { retry: true, model: "coder-medium" });
    for (const played of [lowest, none]) {
      assert.equal(played.bodies.length, 2);
      const [first, second] = played.bodies;
      assert.equal(second?.temperature, RESEND_TEMPERATURE);
      assert.equal(second?.reasoning_effort, first?.reasoning_effort);
      assert.deepEqual(second?.messages.slice(0, -1), first?.messages);
      assert.deepEqual(second?.messages.at(-1), { role: "user", content: CUT_REASONING_LINE });
      assert.equal(lastTurn(played).failure, undefined);
    }
    assert.equal(/[^\x20-\x7e]/.test(CUT_REASONING_LINE), false);
    assert.match(CUT_REASONING_LINE, /make the next tool call now, or write the answer/);
  });

  it("is the failure it was when the second request is cut too: once, never more", async () => {
    const played = await play([1, 2], { retry: true, model: "coder-large", effort: "medium" });
    assert.equal(played.bodies.length, 2);
    assert.ok(lastTurn(played).failure !== undefined);
  });

  it("never leaves the line in the conversation: the next message goes without it", async () => {
    const played = await play([1], { retry: true });
    const saved = JSON.stringify(played.host.posted.at(-1));
    assert.equal(saved.includes("reached the output ceiling before any answer. Reason"), false);
  });

  it("is logged as a request sent again, with the level it named", async () => {
    const played = await play([1], { retry: true, model: "coder-large", effort: "medium" });
    const chats = played.host.logs.filter((record) => record.call === "chat");
    assert.equal(chats.length, 2);
    assert.equal(chats[1]?.resend, 1);
    assert.equal(chats[1]?.effort, "low");
  });

  it("is the bench's word cut-retry, off in the panel until its measure", () => {
    assert.match(
      readText("test/bench/context-bench.ts"),
      /retryCutReasoning: r6\.has\("cut-retry"\)/,
    );
    assert.doesNotMatch(readText("src/panel.ts"), /retryCutReasoning/);
  });
});
