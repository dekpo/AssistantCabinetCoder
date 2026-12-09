/**
 * Lot P2w: the window never ends the user's work (D-056). A scripted model that writes the biggest
 * thing it can into each part of a request (lesson 51), in front of a server guard that refuses a
 * request above the window as the real server does (`context_too_large`, its characters / 2
 * against the window), and the answer must finish. No network beyond the local stub, no editor.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import type { ChatResult } from "../src/chat";
import type { OverflowNumbers } from "../src/codes";
import { requestChars, type AssistantTurn, type ChatBody } from "../src/conversation";
import { LOG_RUNGS, formatCallLine, type CallRecord } from "../src/log";
import { FRESH_WINDOW_NOTE, describeWorked } from "../src/messages";
import { HANDOVER_LEAD, handOver, isHandOver } from "../src/summary";
import type { HostMessage, ViewState } from "../src/protocol";
import {
  ChatSession,
  type SessionHost,
  type SessionOptions,
  type SessionResolution,
} from "../src/session";
import type { Mode } from "../src/modes";
import {
  TOOL_DEFINITIONS,
  maskedArguments,
  oversizedCallResult,
  type EditProposal,
} from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { BIG_EDIT_PROJECT, BIG_EDIT_TARGETS, checkBigEditFiles } from "./bench/big-edit-task";
import {
  AGENT_SCENARIOS,
  STUB_BIG_EDIT_CHARS,
  STUB_GUARD_WINDOW,
  startStub,
  type Stub,
} from "./stub-gateway/stub";

const T0 = 1_700_000_000_000;
/** The window of the stub's `cabinet-chat`, the shape of `coder-medium` on the Mac. */
const WINDOW = 32768;
/** The server's guard: a request whose characters / 2 exceed the window is refused. */
const GUARD_CHARS = 2 * WINDOW;
/** The engine's real count in this test: 3 characters per token. */
const REAL_CHARS_PER_TOKEN = 3;
const SECRET = "WINDOW-SECRET-7d42c";
/** The middle dot between the parts of the closing line, built from its code (lesson 52). */
const DOT = String.fromCharCode(0xb7);

let stub: Stub;
let parent: string;
let bigText = "";

before(async () => {
  stub = await startStub({ mode: "reasoning-server" });
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-window-")));
  await fs.mkdir(path.join(parent, "src"), { recursive: true });
  bigText = Array.from(
    { length: 900 },
    (_, index) => `export const value${index} = ${index}; // a line of the big file\n`,
  ).join("");
  await fs.writeFile(path.join(parent, "src", "big.ts"), bigText);
  for (let index = 0; index < 8; index += 1) {
    await fs.writeFile(path.join(parent, "src", `big${index}.ts`), bigText);
  }
  await fs.writeFile(path.join(parent, "src", "small.ts"), "export const small = 1;\n");
});

after(async () => {
  await stub.close();
  closeAgents();
  await fs.rm(parent, { recursive: true, force: true });
});

/** What the scripted model does at one request of the loop. */
type Attempt =
  | { read: string; think?: string; say?: string; times?: number }
  | { edit: { path: string; old: string; new: string } }
  | { calls: { name: string; arguments: string }[] }
  | { text: string; think?: string };

class Host implements SessionHost {
  readonly posted: HostMessage[] = [];
  readonly logs: CallRecord[] = [];
  readonly applied: string[] = [];
  now = T0;
  readonly store = {
    list: () => Promise.resolve([]),
    load: () => Promise.resolve("missing" as const),
    save: () => Promise.resolve(),
    remove: () => Promise.resolve(),
  };
  readonly workspace = {
    availability: () => "on" as const,
    roots: () => [parent],
    fs: nodeWorkspaceFs,
    showProposal: () => Promise.resolve(),
    closeProposal: () => Promise.resolve(),
    applyProposal: (proposal: EditProposal) => {
      this.applied.push(proposal.display);
      return Promise.resolve("applied" as const);
    },
  };

  constructor(private readonly url: string) {}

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
    return "cabinet-chat";
  }
  rememberModel(): void {
    // Not needed here.
  }
  newId(now: number): string {
    return `${now.toString(36)}-0123abcd`;
  }
  clock(): number {
    this.now += 1;
    return this.now;
  }
  lastState(): ViewState {
    const states = this.posted.filter((message) => message.type === "state");
    const last = states[states.length - 1];
    assert.ok(last !== undefined && last.type === "state");
    return last.state;
  }
  lines(): string {
    return this.logs.map((record) => formatCallLine(record, new Date(0))).join("\n");
  }
}

interface Sent {
  bodies: ChatBody[];
  summaries: ChatBody[];
  refused: number;
  /** When set, every summary request fails, so the ladder must go past the summaries. */
  summaryFails?: boolean;
  /**
   * Lesson 53: the requests of the loop whose place (from 1) is listed are refused with that
   * shape of `context_too_large`, whatever their size: the engine's or the character ceiling's.
   */
  refuseAt?: Map<number, OverflowNumbers>;
}

/**
 * A scripted model behind the server's guard: each request of the loop takes the next attempt; a
 * request without tools is a summary and is answered with a short text. A request above the guard
 * is refused like the server refuses it, and its attempt is kept for the next request.
 */
function scripted(
  attempts: Attempt[],
  sent: Sent,
  charsPerToken = REAL_CHARS_PER_TOKEN,
): SessionOptions {
  let index = 0;
  let callId = 0;
  let loopRequests = 0;
  return {
    sleep: () => Promise.resolve(),
    send: (_options, body, handle, _signal, log): Promise<ChatResult> => {
      const copy = JSON.parse(JSON.stringify(body)) as ChatBody;
      const chars = requestChars(copy);
      if (body.tools !== undefined) {
        loopRequests += 1;
        const shape = sent.refuseAt?.get(loopRequests);
        if (shape !== undefined) {
          sent.refused += 1;
          log({ call: "chat", durationMs: 1, status: 413, code: "context_too_large" });
          return Promise.resolve({
            outcome: "failed",
            phase: "reading",
            durationMs: 1,
            code: "context_too_large",
            overflow: shape,
          });
        }
      }
      if (chars > GUARD_CHARS) {
        sent.refused += 1;
        log({ call: "chat", durationMs: 1, status: 413, code: "context_too_large" });
        return Promise.resolve({
          outcome: "failed",
          phase: "reading",
          durationMs: 1,
          code: "context_too_large",
          overflow: {
            kind: "tokens",
            estimatedTokens: Math.ceil(chars / 2),
            contextWindow: WINDOW,
          },
        });
      }
      const promptTokens = Math.ceil(chars / charsPerToken);
      if (body.tools === undefined) {
        sent.summaries.push(copy);
        if (sent.summaryFails === true) {
          log({ call: "chat", durationMs: 1, code: "provider_error" });
          return Promise.resolve({
            outcome: "failed",
            phase: "reading",
            durationMs: 1,
            code: "provider_error",
          });
        }
        handle.onFirstEvent();
        handle.onText("A short summary of the work so far.");
        log({ call: "chat", durationMs: 1 });
        return Promise.resolve({
          outcome: "complete",
          phase: "answering",
          durationMs: 1,
          promptTokens,
        });
      }
      sent.bodies.push(copy);
      const attempt = attempts[index] ?? { text: "done" };
      index += 1;
      handle.onFirstEvent();
      const think = "think" in attempt ? attempt.think : undefined;
      if (think !== undefined) {
        handle.onReasoning?.(think);
      }
      if ("say" in attempt && attempt.say !== undefined) {
        handle.onText(attempt.say);
      }
      log({ call: "chat", durationMs: 1, promptTokens });
      if ("text" in attempt) {
        handle.onText(attempt.text);
        return Promise.resolve({
          outcome: "complete",
          phase: "answering",
          durationMs: 1,
          promptTokens,
          reasoning: think,
        });
      }
      const calls =
        "calls" in attempt
          ? attempt.calls
          : "edit" in attempt
            ? [
                {
                  name: "propose_edit",
                  arguments: JSON.stringify({
                    path: attempt.edit.path,
                    old_text: attempt.edit.old,
                    new_text: attempt.edit.new,
                  }),
                },
              ]
            : Array.from({ length: attempt.times ?? 1 }, (_, place) => ({
                name: "read_file",
                arguments: JSON.stringify({
                  path: attempt.read,
                  ...(place === 0 ? {} : { start_line: place * 10 }),
                }),
              }));
      return Promise.resolve({
        outcome: "complete",
        phase: "answering",
        durationMs: 1,
        promptTokens,
        reasoning: think,
        toolCalls: calls.map((call) => {
          callId += 1;
          return { id: `call_${callId}`, ...call };
        }),
      });
    },
  };
}

async function conversation(
  // Lot P4d (the owner's go of 9 December 2026): `force` is Send anyway, past the size check.
  messages: { text: string; mode?: Mode; force?: true; attempts: Attempt[] }[],
  summaryFails = false,
  charsPerToken = REAL_CHARS_PER_TOKEN,
  refuseAt?: Map<number, OverflowNumbers>,
): Promise<{ host: Host; session: ChatSession; sent: Sent }> {
  const host = new Host(stub.url);
  const sent: Sent = {
    bodies: [],
    summaries: [],
    refused: 0,
    summaryFails,
    ...(refuseAt === undefined ? {} : { refuseAt }),
  };
  const attempts = messages.flatMap((message) => [...message.attempts]);
  const session = new ChatSession(host, scripted(attempts, sent, charsPerToken));
  await session.refreshModels();
  for (const message of messages) {
    if (message.mode !== undefined) {
      await session.receive({ type: "selectMode", mode: message.mode });
    }
    await session.receive({
      type: "send",
      text: message.text,
      ...(message.force === true ? { force: true as const } : {}),
    });
    await session.flush();
  }
  return { host, session, sent };
}

/** The answers of a conversation, in order. */
function answers(session: ChatSession): AssistantTurn[] {
  return session.conversation.turns.filter(
    (turn): turn is AssistantTurn => turn.role === "assistant",
  );
}

/** An earlier message that reads the big file three times, then answers. */
function readingMessage(text: string): { text: string; attempts: Attempt[] } {
  return {
    text,
    attempts: [
      { read: "src/big.ts" },
      { read: "src/big.ts" },
      { read: "src/small.ts" },
      { text: `Read for: ${text}` },
    ],
  };
}

/** A text the model writes as a whole file: `chars` characters of lines that are not in it. */
function wholeFile(chars: number, tag: string): string {
  const line = `const ${tag} = "a line the model wrote that the file does not hold";\n`;
  return line.repeat(Math.ceil(chars / line.length)).slice(0, chars);
}

describe("the reproduction of 2 December 2026", () => {
  it("finishes an answer whose model wrote 40 000 characters into one edit, twice", async () => {
    const { host, session, sent } = await conversation([
      readingMessage("first"),
      readingMessage("second"),
      readingMessage("third"),
      {
        text: "In the shortest files add a one-line comment at the top.",
        mode: "edit",
        attempts: [
          { read: "src/big.ts" },
          { read: "src/small.ts" },
          {
            edit: {
              path: "src/big.ts",
              old: wholeFile(20_000, "old"),
              new: wholeFile(20_000, "new"),
            },
          },
          {
            edit: {
              path: "src/big.ts",
              old: wholeFile(20_000, "old2"),
              new: wholeFile(20_000, "new2"),
            },
          },
          {
            edit: {
              path: "src/small.ts",
              old: "export const small = 1;\n",
              new: "// The small file.\nexport const small = 1;\n",
            },
          },
          { text: "done" },
        ],
      },
    ]);
    const last = answers(session)[3] as AssistantTurn;
    assert.equal(last.state, "complete", host.lines());
    assert.equal(last.text, "done");
    assert.equal(last.code, undefined);
    assert.deepEqual(host.applied, ["src/small.ts"]);
    // The saved conversation keeps everything the model wrote (the display and Undo unchanged).
    const big = (last.steps ?? []).flatMap((round) => round.calls).map((call) => call.arguments);
    assert.ok(big.filter((text) => text.length > 40_000).length === 2);
    // No request the loop sent was refused.
    assert.equal(sent.refused, 0, host.lines());
    const view = host.lastState().turns[7];
    assert.ok(view?.role === "assistant" && view.failure === undefined);
  });
});

/** Whether an answer ended complete with its closing text, and nothing was refused. */
function finished(
  turn: AssistantTurn | undefined,
  text: string,
  sent: Sent,
  lines: string,
): asserts turn is AssistantTurn {
  assert.ok(turn !== undefined);
  assert.equal(turn.state, "complete", lines);
  assert.equal(turn.text, text, lines);
  assert.equal(sent.refused, 0, lines);
}

/** A step that reads eight different big files at once (each result bounded by its share). */
function eightReads(step: number): Attempt {
  return {
    calls: Array.from({ length: 8 }, (_, index) => ({
      name: "read_file",
      arguments: JSON.stringify({ path: `src/big${index}.ts`, start_line: step * 10 + 1 }),
    })),
  };
}

describe("the reproduction against the real stub", () => {
  it("finishes the big-edit scenario after a conversation of several messages", async () => {
    const host = new Host(stub.url);
    const session = new ChatSession(host, { sleep: () => Promise.resolve() });
    await session.refreshModels();
    for (const text of [
      "[stub:agent-steps:src/big.ts] first",
      "[stub:agent-steps:src/big0.ts] second",
      "[stub:agent-steps:src/big1.ts] third",
    ]) {
      await session.receive({ type: "send", text });
      await session.flush();
    }
    await session.receive({ type: "selectMode", mode: "edit" });
    await session.receive({ type: "send", text: "[stub:agent-big-edit:src/big.ts] comment it" });
    await session.flush();
    const last = answers(session)[3] as AssistantTurn;
    assert.equal(last.state, "complete", host.lines());
    assert.equal(last.text, "Closing answer from the stub.");
    assert.ok(AGENT_SCENARIOS.includes("agent-big-edit"));
    assert.equal(STUB_GUARD_WINDOW, WINDOW);
    const reasons = host.logs.filter((record) => record.call === "tool").map((r) => r.reason);
    assert.equal(reasons.filter((reason) => reason === "call_too_large").length, 2);
    assert.doesNotMatch(host.lines(), /status=413/);
    // The saved steps keep the whole calls.
    const sizes = (last.steps ?? []).flatMap((round) => round.calls.map((c) => c.arguments.length));
    assert.equal(sizes.filter((size) => size > 2 * STUB_BIG_EDIT_CHARS).length, 2);
  });
});

describe("the closed list of what a request holds (lesson 51)", () => {
  it("call arguments of another tool: a search of 30 000 characters, twice, is refused", async () => {
    const query = JSON.stringify({ query: "q".repeat(30_000) });
    const { host, session, sent } = await conversation([
      {
        text: "search",
        attempts: [
          { calls: [{ name: "search_text", arguments: query }] },
          { calls: [{ name: "search_text", arguments: query.replace("q", "r") }] },
          { text: "searched" },
        ],
      },
    ]);
    finished(answers(session)[0], "searched", sent, host.lines());
    const reasons = host.logs.filter((record) => record.call === "tool").map((r) => r.reason);
    assert.deepEqual(reasons, ["call_too_large", "call_too_large"]);
    // The model reads why, and the requests never carry the long arguments again.
    const result = answers(session)[0]?.steps?.[0]?.calls[0]?.result ?? "";
    assert.match(
      result,
      /^Not run: this call's arguments hold 30012 characters, more than the 8192/,
    );
    const last = sent.bodies[sent.bodies.length - 1] as ChatBody;
    assert.ok(requestChars(last) < 20_000, String(requestChars(last)));
    assert.match(host.lines(), / args_masked=2 /);
  });

  it("call results: six steps of eight reads of big files", async () => {
    const { host, session, sent } = await conversation([
      {
        text: "read everything",
        attempts: [...Array.from({ length: 6 }, (_, step) => eightReads(step)), { text: "read" }],
      },
    ]);
    finished(answers(session)[0], "read", sent, host.lines());
    assert.match(host.lines(), / rung=results/);
  });

  it("reasoning given back: 30 000 characters a step, then 80 000 in the newest", async () => {
    const think = (size: number, step: number): string =>
      `${SECRET} step ${step} `.padEnd(size, "r");
    const { host, session, sent } = await conversation([
      {
        text: "think a lot",
        attempts: [
          ...Array.from({ length: 5 }, (_, step): Attempt => ({
            read: `src/big${step}.ts`,
            think: think(30_000, step),
          })),
          { read: "src/small.ts", think: think(80_000, 9) },
          { text: "thought" },
        ],
      },
    ]);
    finished(answers(session)[0], "thought", sent, host.lines());
    // The saved conversation keeps every reasoning whole.
    const kept = (answers(session)[0]?.steps ?? []).map((round) => round.reasoning?.length);
    assert.deepEqual(kept, [30_000, 30_000, 30_000, 30_000, 30_000, 80_000]);
    assert.ok(!host.lines().includes(SECRET));
  });

  it("a step's text: 40 000 characters written before a call, twice", async () => {
    const { host, session, sent } = await conversation([
      {
        text: "talk",
        attempts: [
          { read: "src/big0.ts", say: wholeFile(40_000, "said") },
          { read: "src/big1.ts", say: wholeFile(40_000, "said2") },
          { text: "talked" },
        ],
      },
    ]);
    finished(answers(session)[0], "talked", sent, host.lines());
    assert.equal(answers(session)[0]?.steps?.[1]?.text.length, 40_000);
  });

  it("earlier answers' texts: three answers of 40 000 characters, then a task", async () => {
    const long = (tag: string): { text: string; attempts: Attempt[] } => ({
      text: `write ${tag}`,
      attempts: [{ text: wholeFile(40_000, tag) }],
    });
    const { host, session, sent } = await conversation([
      long("a"),
      long("b"),
      long("c"),
      {
        text: "now read",
        attempts: [{ read: "src/big0.ts" }, { read: "src/big1.ts" }, { text: "fine" }],
      },
    ]);
    finished(answers(session)[3], "fine", sent, host.lines());
  });

  it("a user's message near the limit, then a task in the same conversation", async () => {
    const { host, session, sent } = await conversation([
      {
        text: `${wholeFile(50_000, "paste")}\nWhat is this?`,
        attempts: [{ read: "src/big0.ts" }, { read: "src/big1.ts" }, { text: "a paste" }],
      },
      { text: "and now?", attempts: [{ read: "src/big2.ts" }, { text: "next" }] },
    ]);
    finished(answers(session)[0], "a paste", sent, host.lines());
    finished(answers(session)[1], "next", sent, host.lines());
  });

  it("a user's message too large for the window: an honest sentence, then the next message works", async () => {
    const { host, session, sent } = await conversation([
      // The refused request takes no attempt: the scripted model never read it. Lot P4d: the panel
      // would hold it before sending; the user chose Send anyway (the owner's go, 9 December 2026).
      { text: wholeFile(70_000, "huge"), force: true, attempts: [] },
      { text: "hello", attempts: [{ text: "hi" }] },
    ]);
    const first = answers(session)[0] as AssistantTurn;
    assert.equal(first.state, "failed");
    assert.equal(first.code, "context_too_large");
    const view = host.lastState().turns[1];
    assert.ok(view?.role === "assistant");
    assert.match(view.failure ?? "", /too long/i);
    const second = answers(session)[1] as AssistantTurn;
    assert.equal(second.state, "complete", host.lines());
    assert.equal(second.text, "hi");
    // Only the first message was refused, once: the second went past it with a summary.
    assert.equal(sent.refused, 1);
    assert.ok(second.summary !== undefined);
  });

  it("a user's message too large for the window is held before sending, whole, with figures (Lot P4d)", async () => {
    const huge = wholeFile(70_000, "huge");
    const { host, session, sent } = await conversation([{ text: huge, attempts: [] }]);
    // Nothing went: no answer, no request, the message is back in the composer as it was typed.
    assert.equal(answers(session).length, 0);
    assert.equal(sent.bodies.length, 0);
    assert.equal(sent.refused, 0);
    const state = host.lastState();
    assert.equal(state.draft, huge);
    assert.match(state.held ?? "", /^Not sent: /);
    assert.match(state.held ?? "", /The text you typed weighs about/);
    // The log has the figures, never the text.
    assert.match(host.lines(), /call=held ms=0 chars=\d+ limit=\d+/);
    assert.doesNotMatch(host.lines(), /huge/);
  });

  it("a project memory file far above its share", async () => {
    const memory = path.join(parent, "AGENTS.md");
    await fs.writeFile(memory, `# Rules\n${wholeFile(200_000, "rule")}`);
    try {
      const { host, session, sent } = await conversation([
        readingMessage("first"),
        {
          text: "go on",
          attempts: [...Array.from({ length: 4 }, (_, step) => eightReads(step)), { text: "ok" }],
        },
      ]);
      finished(answers(session)[1], "ok", sent, host.lines());
      assert.match(host.lines(), / memory=8\d{3} /);
    } finally {
      await fs.rm(memory, { force: true });
    }
  });
});

describe("every shape of the window's refusal climbs the ladder (lesson 53)", () => {
  for (const shape of [
    { kind: "tokens", estimatedTokens: 36_357, contextWindow: WINDOW },
    { kind: "window", contextWindow: WINDOW },
    { kind: "chars", chars: 70_000, limit: 65_536 },
  ] as const) {
    it(`goes on after a refusal of the kind ${shape.kind}, twice in a row`, async () => {
      const { host, session, sent } = await conversation(
        [
          readingMessage("first"),
          {
            text: "go on",
            attempts: [
              ...Array.from({ length: 7 }, (_, step): Attempt => ({ read: `src/big${step}.ts` })),
              { text: "went on" },
            ],
          },
        ],
        false,
        REAL_CHARS_PER_TOKEN,
        new Map([
          [11, shape],
          [12, shape],
        ]),
      );
      const answer = answers(session)[1] as AssistantTurn;
      assert.equal(answer.state, "complete", host.lines());
      assert.equal(answer.text, "went on");
      assert.equal(sent.refused, 2);
      // Each refusal climbed one rung: the earlier messages, then the answer's first steps.
      assert.ok(answer.summary !== undefined, host.lines());
      assert.ok(answer.stepsSummary !== undefined, host.lines());
    });
  }
});

describe("the last rung: a fresh window", () => {
  it("hands the work over and goes on by itself when every summary fails", async () => {
    // The engine counts 1.6 characters a token here, so the limit is low and only the last
    // rung brings the newest step in.
    const { host, session, sent } = await conversation(
      [
        readingMessage("first"),
        {
          text: "read the big files",
          attempts: [
            ...Array.from({ length: 5 }, (_, step) => eightReads(step)),
            { text: "all read" },
          ],
        },
      ],
      true,
      1.6,
    );
    const answer = answers(session)[1];
    finished(answer, "all read", sent, host.lines());
    assert.ok(isHandOver(answer.stepsSummary?.text), "the hand-over stands for the first steps");
    assert.ok(sent.summaries.length > 0, "the summaries were tried first");
    assert.match(host.lines(), / rung=fresh/);
    assert.match(host.lines(), / fresh=\d+ /);
    const view = host.lastState().turns[3];
    assert.ok(view?.role === "assistant");
    // The hand-over is named, not counted as a summary (the earlier messages' cover is one).
    assert.match(view.worked ?? "", new RegExp(`1 summary ${DOT} ${FRESH_WINDOW_NOTE}$`));
    // What the model reads: the hand-over as an assistant text, never a user message.
    const last = sent.bodies[sent.bodies.length - 1] as ChatBody;
    const users = last.messages.filter((message) => message.role === "user");
    assert.ok(users.every((message) => !String(message.content).includes(HANDOVER_LEAD)));
    assert.ok(
      last.messages.some(
        (message) =>
          message.role === "assistant" && String(message.content).includes(HANDOVER_LEAD),
      ),
    );
  });

  it("writes the hand-over from the steps alone, bounded, with what was read and changed", () => {
    const answer: AssistantTurn = {
      role: "assistant",
      text: "",
      at: T0,
      model: "m",
      state: "pending",
      steps: [
        {
          text: "",
          calls: [
            {
              id: "1",
              name: "read_file",
              arguments: '{"path":"src/a.ts"}',
              result: "File src/a.ts (lines 1-9 of 9)\nbody",
              status: "done",
            },
          ],
        },
        {
          text: "",
          calls: [
            {
              id: "2",
              name: "propose_edit",
              arguments: JSON.stringify({
                path: "src/a.ts",
                old_text: "x".repeat(9000),
                new_text: "y",
              }),
              result: "The text to replace was not found.",
              status: "failed",
            },
            {
              id: "3",
              name: "propose_edit",
              arguments: JSON.stringify({ path: "src/b.ts", old_text: "a", new_text: "b" }),
              result: "The edit was applied to src/b.ts.",
              status: "accepted",
            },
          ],
        },
        { text: "Next I change src/c.ts.", calls: [] },
      ],
    };
    const text = handOver(answer, 3, 2000);
    assert.ok(text.startsWith(HANDOVER_LEAD));
    assert.match(text, /Done: read_file src\/a\.ts: File src\/a\.ts \(lines 1-9 of 9\)/);
    assert.match(text, /Not done: propose_edit src\/a\.ts: The text to replace was not found\./);
    assert.match(text, /Changed: propose_edit src\/b\.ts: The edit was applied/);
    assert.match(text, /Last error: Not done: propose_edit src\/a\.ts/);
    assert.match(text, /What I wrote last: Next I change src\/c\.ts\./);
    assert.ok(!text.includes("xxxx"), "an edit's text is never handed over");
    assert.ok(handOver(answer, 3, 300).length <= 300);
  });
});

describe("the arguments left out and the call refused", () => {
  it("keeps a valid JSON object with the path and the sizes", () => {
    const edit = JSON.stringify({ path: "src/a.ts", old_text: "o".repeat(5000), new_text: "n" });
    const masked = JSON.parse(maskedArguments("propose_edit", edit, 8192)) as Record<
      string,
      string
    >;
    assert.deepEqual(masked, {
      path: "src/a.ts",
      old_text: "[edit text of 5000 characters left out]",
      new_text: "n",
    });
    const read = '{"path":"src/a.ts"}';
    assert.equal(maskedArguments("read_file", read, 8192), read);
    const broken = `{"path":"src/a.ts","old_text":"${"z".repeat(9000)}`;
    assert.deepEqual(JSON.parse(maskedArguments("propose_edit", broken, 8192)), {
      left_out: `[arguments of ${broken.length} characters left out]`,
    });
    const search = JSON.stringify({ query: "q".repeat(9000), path: "src" });
    assert.deepEqual(JSON.parse(maskedArguments("search_text", search, 8192)), {
      path: "src",
      left_out: `[arguments of ${search.length} characters left out]`,
    });
  });

  it("tells the model to send a few lines around the change", () => {
    assert.match(oversizedCallResult("propose_edit", 40_000, 8192), /few lines around the change/);
    assert.match(oversizedCallResult("search_text", 9000, 8192), /shorter arguments/);
    const edit = TOOL_DEFINITIONS.find((tool) => tool.function.name === "propose_edit");
    assert.match(edit?.function.description ?? "", /never the whole file/);
  });

  it("lets an edit that creates a file hold a quarter of the window", async () => {
    const created = wholeFile(12_000, "created");
    const { host, session, sent } = await conversation([
      {
        text: "create",
        mode: "edit",
        attempts: [
          { edit: { path: "src/new.ts", old: "", new: created } },
          { edit: { path: "src/other.ts", old: "", new: wholeFile(20_000, "other") } },
          { text: "created" },
        ],
      },
    ]);
    finished(answers(session)[0], "created", sent, host.lines());
    const reasons = host.logs.filter((record) => record.call === "tool").map((r) => r.reason);
    assert.notEqual(reasons[0], "call_too_large");
    assert.equal(reasons[1], "call_too_large");
  });

  it("names the rung and the fresh window in the log from closed lists only", () => {
    const line = formatCallLine(
      { call: "chat", rung: "fresh", argsMasked: 3, fresh: 12 } as CallRecord,
      new Date(0),
    );
    assert.match(line, / args_masked=3 fresh=12 rung=fresh$/);
    assert.ok(
      !formatCallLine({ call: "chat", rung: SECRET } as CallRecord, new Date(0)).includes(SECRET),
    );
    assert.deepEqual(
      [...LOG_RUNGS],
      ["arguments", "reasoning", "results", "messages", "steps", "all_messages", "fresh"],
    );
    assert.equal(
      describeWorked(60_000, 9, 1, true),
      `Worked 1 min 00 s ${DOT} 9 steps ${DOT} 1 summary ${DOT} ${FRESH_WINDOW_NOTE}`,
    );
  });
});

describe("the bench's task 16, the big edits", () => {
  it("scores a comment on top of each large file, and nothing else changed", () => {
    const sizes = BIG_EDIT_TARGETS.map((name) => BIG_EDIT_PROJECT[name]?.length ?? 0);
    assert.ok(
      sizes.every((size) => size > 15_000),
      String(sizes),
    );
    assert.deepEqual(
      [...sizes].sort((a, b) => b - a),
      sizes,
      "largest first",
    );
    const original = { ...BIG_EDIT_PROJECT };
    assert.equal(checkBigEditFiles(original).score, "wrong");
    const commented = Object.fromEntries(
      Object.entries(original).map(([name, text]) => [
        name,
        (BIG_EDIT_TARGETS as readonly string[]).includes(name)
          ? `// What ${name} is for.\n${text}`
          : text,
      ]),
    );
    assert.equal(checkBigEditFiles(commented).score, "right");
    const rewritten = { ...commented, "billing.ts": `// For billing.\n${original["shipping.ts"]}` };
    assert.deepEqual(checkBigEditFiles(rewritten).missed, ["billing.ts commented"]);
    assert.equal(checkBigEditFiles(rewritten).score, "partial");
    const touched = { ...commented, "notes.ts": `// Notes.\n${original["notes.ts"]}` };
    assert.deepEqual(checkBigEditFiles(touched).missed, ["notes.ts unchanged"]);
  });
});

describe("privacy guard of the window's ladder", () => {
  it("puts no argument, reasoning, message or memory text in the log", async () => {
    const memory = path.join(parent, "CLAUDE.md");
    await fs.writeFile(memory, `${SECRET}\n${wholeFile(20_000, "memo")}`);
    try {
      const { host } = await conversation(
        [
          {
            text: `${SECRET} please`,
            mode: "edit",
            attempts: [
              { read: "src/big0.ts", think: `${SECRET} thinking`, say: `${SECRET} saying` },
              {
                edit: {
                  path: `src/${SECRET}.ts`,
                  old: `${SECRET}${wholeFile(20_000, "o")}`,
                  new: `${SECRET}${wholeFile(20_000, "n")}`,
                },
              },
              { text: `${SECRET} done` },
            ],
          },
        ],
        true,
        1.6,
      );
      assert.ok(!host.lines().includes(SECRET));
      assert.match(host.lines(), / args_masked=\d+ /);
    } finally {
      await fs.rm(memory, { force: true });
    }
  });
});
