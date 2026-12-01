/**
 * Lot P2r: the model's reasoning kept and given back, the kinds of an engine's failure, and the
 * work that goes on without the user (the ceiling of steps, circles, the summary of an answer's
 * own first steps, the pauses and new tries). The pure functions, the stream against the stub,
 * the panel's logic against a scripted model and against the stub, the saved file, the log, the
 * privacy guard and the webview. No network beyond the local stub, no editor.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as vm from "node:vm";
import { after, before, describe, it } from "node:test";
import { CIRCLE_STEPS, MAX_STEPS, runAgent, type AgentDriver } from "../src/agent";
import { readReasoning, streamChat, type ChatHandlers, type ChatResult } from "../src/chat";
import { failureFromResponse, overflowFrom, parseModels, reasonFrom } from "../src/client";
import {
  CabinetError,
  EMPTY_ANSWER_REASONS,
  FAILURE_REASONS,
  PROVIDER_ERROR_REASONS,
  failureReasonFrom,
  type FailureReason,
  type MachineCode,
} from "../src/codes";
import {
  MAX_REASONING_CHARS,
  beginTurn,
  finishAnswer,
  maskedAgentRequest,
  noteOf,
  pendingAnswer,
  recordCalls,
  requestBody,
  requestChars,
  roundCount,
  type AssistantTurn,
  type ChatBody,
  type Conversation,
  type RequestMessage,
} from "../src/conversation";
import { HISTORY_FORMAT, parseConversation, serializeConversation } from "../src/history";
import { formatCallLine, type CallRecord } from "../src/log";
import {
  AGENT_PANEL,
  CODE_MESSAGES,
  FAILURE_MESSAGES,
  PANEL,
  describeFailure,
  describeOverflow,
  describeRetries,
} from "../src/messages";
import type { HostMessage, ViewState, ViewTurn } from "../src/protocol";
import {
  ChatSession,
  MAX_RESENDS,
  MAX_RETRIES,
  PAUSES,
  labels,
  viewTurn,
  type SessionHost,
  type SessionOptions,
  type SessionResolution,
} from "../src/session";
import { parseSse, type SseEvent } from "../src/sse";
import {
  KEEP_STEPS,
  STEPS_SUMMARY_INSTRUCTIONS,
  STEPS_SUMMARY_LEAD,
  stepsSummaryCut,
  stepsSummaryRequestBody,
} from "../src/summary";
import { MAX_MESSAGE_CHARS } from "../src/protocol";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import {
  STUB_ENGINE_WINDOW,
  STUB_MODES,
  STUB_REASONING_MISSING,
  SCENARIOS,
  AGENT_SCENARIOS,
  startStub,
  stubReasoning,
  type ChatEvent,
  type Stub,
} from "./stub-gateway/stub";
import { fakeWindow, type FakeElement, type FakeWindow } from "./support/fake-dom";
import { readText } from "./support/repo";

const SECRET = "REASONING-SECRET-5b81e";
const T0 = 1_700_000_000_000;

let reasoningStub: Stub;
let plainStub: Stub;
let parent: string;
const events: ChatEvent[] = [];

before(async () => {
  reasoningStub = await startStub({
    mode: "reasoning-server",
    onChat: (event) => events.push(event),
  });
  plainStub = await startStub({ mode: "newer-server" });
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-reason-")));
  await fs.mkdir(path.join(parent, "src"), { recursive: true });
  await fs.writeFile(path.join(parent, "src", "main.py"), "def add(a, b):\n    return a + b\n");
});

after(async () => {
  await reasoningStub.close();
  await plainStub.close();
  closeAgents();
  await fs.rm(parent, { recursive: true, force: true });
});

describe("the kind of an engine's failure", () => {
  it("is one of the contract's words for its code; any other word is dropped", () => {
    assert.deepEqual(FAILURE_REASONS, [...PROVIDER_ERROR_REASONS, ...EMPTY_ANSWER_REASONS]);
    assert.equal(failureReasonFrom("provider_error", "tool_call_parse"), "tool_call_parse");
    assert.equal(failureReasonFrom("empty_answer", "cut_reasoning"), "cut_reasoning");
    assert.equal(failureReasonFrom("provider_error", "cut_reasoning"), undefined, "other code");
    assert.equal(failureReasonFrom("empty_answer", "runner_stopped"), undefined, "other code");
    assert.equal(failureReasonFrom("server_busy", "timeout"), undefined);
    assert.equal(failureReasonFrom("provider_error", "a new kind"), undefined);
    assert.equal(failureReasonFrom("provider_error", 3), undefined);
  });

  it("is read from the HTTP envelope, with nothing else of its data", () => {
    const body = JSON.stringify({
      error: {
        code: "provider_error",
        message: SECRET,
        data: { reason: "runner_stopped", upstream_status: 500, text: SECRET },
      },
    });
    const error = failureFromResponse(502, body, "ide");
    assert.deepEqual(
      [error.code, error.reason, error.message],
      ["provider_error", "runner_stopped", "provider_error"],
    );
    assert.equal(JSON.stringify(error).includes(SECRET), false);
    assert.equal(reasonFrom("provider_error", null), undefined);
    assert.equal(reasonFrom("empty_answer", { reason: "no_output" }), "no_output");
  });

  it("is read from the stream's error event", async () => {
    const event = `data: ${JSON.stringify({
      error: { code: "empty_answer", message: SECRET, data: { reason: "reasoning_only" } },
    })}\n\n`;
    const out: SseEvent[] = [];
    for await (const item of parseSse(chunks([event]))) {
      out.push(item);
    }
    assert.deepEqual(out, [{ kind: "error", code: "empty_answer", reason: "reasoning_only" }]);
    const unknown: SseEvent[] = [];
    const strange = `data: ${JSON.stringify({ error: { code: "provider_error", data: { reason: "x" } } })}\n\n`;
    for await (const item of parseSse(chunks([strange]))) {
      unknown.push(item);
    }
    assert.deepEqual(unknown, [{ kind: "error", code: "provider_error" }]);
  });

  it("has a sentence of its own for every kind", () => {
    assert.deepEqual(Object.keys(FAILURE_MESSAGES).sort(), [...FAILURE_REASONS].sort());
    assert.equal(describeFailure("provider_error"), CODE_MESSAGES.provider_error);
    assert.equal(describeFailure("empty_answer", "cut_reasoning"), FAILURE_MESSAGES.cut_reasoning);
  });
});

describe("the engine's own refusal of a conversation longer than its window", () => {
  it("is read with the window alone, and the guard's two shapes stay as they were", () => {
    assert.deepEqual(overflowFrom({ context_window: 32768 }), {
      kind: "window",
      contextWindow: 32768,
    });
    assert.deepEqual(overflowFrom({ estimated_tokens: 50500, context_window: 32768 }), {
      kind: "tokens",
      estimatedTokens: 50500,
      contextWindow: 32768,
    });
    assert.deepEqual(overflowFrom({ chars: 9, limit: 8 }), { kind: "chars", chars: 9, limit: 8 });
    assert.equal(overflowFrom({ context_window: 0 }), undefined);
    const error = failureFromResponse(
      413,
      JSON.stringify({ error: { code: "context_too_large", data: { context_window: 32768 } } }),
      "ide",
    );
    assert.deepEqual(error.overflow, { kind: "window", contextWindow: 32768 });
  });

  it("has a sentence that names the window, and how far it can be raised", () => {
    const window = { kind: "window" as const, contextWindow: 32768 };
    assert.match(describeOverflow(window), /window of 32768 tokens/);
    assert.match(
      describeOverflow(window, { alias: "coder-medium", maxContextWindow: 131072 }),
      /cabinet models context coder-medium/,
    );
    assert.doesNotMatch(
      describeOverflow(window, { alias: "coder-medium", maxContextWindow: 32768 }),
      /cabinet models/,
    );
  });
});

describe("the server's flag", () => {
  it("is read when it is a boolean, and absent otherwise", () => {
    const flagged = parseModels({
      ide_api: 1,
      features: { reasoning_round_trip: true },
      data: [],
    });
    assert.equal(flagged.features.reasoningRoundTrip, true);
    for (const features of [undefined, {}, { reasoning_round_trip: "yes" }]) {
      const older = parseModels({ ide_api: 1, features, data: [] });
      assert.equal("reasoningRoundTrip" in older.features, false);
    }
  });
});

describe("the reasoning in the stream", () => {
  it("is read apart from the text, and only as a string", () => {
    assert.equal(readReasoning({ choices: [{ delta: { reasoning: "a" } }] }), "a");
    assert.equal(readReasoning({ choices: [{ delta: { reasoning: 3 } }] }), "");
    assert.equal(readReasoning("nonsense"), "");
  });

  it("is joined in order, comes before the calls, and the log keeps its length only", async () => {
    const logs: CallRecord[] = [];
    const pieces: string[] = [];
    const result = await streamChat(
      { baseUrl: reasoningStub.url, timeoutSeconds: 10 },
      body("[stub:agent-reason:src/main.py] go", true),
      handlers({ onReasoning: (delta) => pieces.push(delta) }),
      new AbortController().signal,
      (record) => logs.push(record),
    );
    assert.equal(result.outcome, "complete");
    assert.equal(result.reasoning, stubReasoning(0));
    assert.equal(pieces.join(""), stubReasoning(0));
    assert.equal(pieces.length, 2);
    assert.equal(result.toolCalls?.length, 1);
    assert.equal(logs[0]?.reasoning, stubReasoning(0).length);
    const line = formatCallLine(logs[0] as CallRecord, new Date(0));
    assert.match(line, / reasoning=\d+/);
    assert.equal(line.includes("Reasoning"), false);
  });

  it("names the kind of a failure in the stream and in an HTTP refusal", async () => {
    for (const [marker, code, reason] of [
      ["fail-stream:tool_call_parse", "provider_error", "tool_call_parse"],
      ["fail:out_of_memory", "provider_error", "out_of_memory"],
      ["fail:cut_reasoning", "empty_answer", "cut_reasoning"],
    ] as const) {
      const logs: CallRecord[] = [];
      const result = await streamChat(
        { baseUrl: reasoningStub.url, timeoutSeconds: 10 },
        body(`[stub:${marker}] go`, false),
        handlers(),
        new AbortController().signal,
        (record) => logs.push(record),
      );
      assert.deepEqual([result.outcome, result.code, result.reason], ["failed", code, reason]);
      assert.match(
        formatCallLine(logs[0] as CallRecord, new Date(0)),
        new RegExp(` failure=${reason}`),
      );
    }
    const overflow = await streamChat(
      { baseUrl: reasoningStub.url, timeoutSeconds: 10 },
      body("[stub:engine-overflow] go", false),
      handlers(),
      new AbortController().signal,
      () => undefined,
    );
    assert.deepEqual(overflow.overflow, { kind: "window", contextWindow: STUB_ENGINE_WINDOW });
  });
});

describe("the reasoning kept and given back", () => {
  it("is kept on each step and given back only for the open answer, with the flag", () => {
    const conversation = withSteps();
    const open = pendingAnswer(conversation) as AssistantTurn;
    assert.equal(open.steps?.[0]?.reasoning, `first ${SECRET}`);
    const given = assistantsWithCalls(
      requestBody(conversation, "m", undefined, undefined, undefined, { reasoning: true }),
    );
    // The earlier answer's step: no reasoning; the open answer's: its own, unchanged.
    assert.deepEqual(
      given.map((message) => message.reasoning),
      [undefined, `first ${SECRET}`],
    );
    const without = assistantsWithCalls(requestBody(conversation, "m"));
    assert.deepEqual(
      without.map((message) => message.reasoning),
      [undefined, undefined],
    );
    const withChars = requestChars(
      requestBody(conversation, "m", undefined, undefined, undefined, { reasoning: true }),
    );
    assert.equal(
      withChars - requestChars(requestBody(conversation, "m")),
      `first ${SECRET}`.length,
    );
  });

  it("is kept when masking hides the step's result", () => {
    const conversation = withSteps();
    const { body: masked } = maskedAgentRequest(
      conversation,
      "m",
      "system",
      [],
      undefined,
      { before: 9, text: () => "[masked]" },
      { reasoning: true },
    );
    assert.equal(assistantsWithCalls(masked)[1]?.reasoning, `first ${SECRET}`);
  });

  it("is saved and read back, and a value of another shape or too long is dropped", () => {
    const conversation = withSteps();
    finishAnswer(
      conversation,
      { outcome: "complete", phase: "answering", reasoning: "final thought" },
      T0 + 9,
    );
    const text = serializeConversation(conversation);
    assert.equal(JSON.parse(text).format, HISTORY_FORMAT);
    const back = parseConversation(text) as Conversation;
    const answer = back.turns[3] as AssistantTurn;
    assert.equal(answer.reasoning, "final thought");
    assert.equal(answer.steps?.[0]?.reasoning, `first ${SECRET}`);
    const file = JSON.parse(text) as { turns: Record<string, unknown>[] };
    (file.turns[3] as { reasoning: unknown }).reasoning = 7;
    const steps = (file.turns[3] as { steps: Record<string, unknown>[] }).steps;
    (steps[0] as { reasoning: unknown }).reasoning = "x".repeat(MAX_REASONING_CHARS + 1);
    const dropped = parseConversation(JSON.stringify(file)) as Conversation;
    assert.ok(dropped !== undefined, "the file is still read");
    assert.equal((dropped.turns[3] as AssistantTurn).reasoning, undefined);
    assert.equal((dropped.turns[3] as AssistantTurn).steps?.[0]?.reasoning, undefined);
  });

  it("is not kept from a failed answer, and a stopped answer keeps what arrived", () => {
    const failed = withSteps();
    finishAnswer(
      failed,
      {
        outcome: "failed",
        phase: "answering",
        code: "provider_error",
        reason: "tool_call_parse",
        reasoning: "lost",
      },
      T0,
    );
    const turn = failed.turns[3] as AssistantTurn;
    assert.deepEqual([turn.reasoning, turn.failure], [undefined, "tool_call_parse"]);
    const stopped = withSteps();
    finishAnswer(stopped, { outcome: "stopped", phase: "answering", reasoning: "half" }, T0);
    assert.equal((stopped.turns[3] as AssistantTurn).reasoning, "half");
  });

  it("reads the other new fields strictly", () => {
    const conversation = withSteps();
    finishAnswer(
      conversation,
      { outcome: "failed", phase: "answering", code: "empty_answer", reason: "no_output" },
      T0,
    );
    const turn = conversation.turns[3] as AssistantTurn;
    turn.retries = 2;
    turn.stepsSummary = { text: "done so far", rounds: 1 };
    const back = parseConversation(serializeConversation(conversation)) as Conversation;
    const read = back.turns[3] as AssistantTurn;
    assert.deepEqual([read.failure, read.retries, read.stepsSummary?.rounds], ["no_output", 2, 1]);
    const file = JSON.parse(serializeConversation(conversation)) as {
      turns: Record<string, unknown>[];
    };
    Object.assign(file.turns[3] as object, {
      failure: "a new kind",
      retries: -1,
      circles: "yes",
      stepsSummary: { text: "x", rounds: 5 },
    });
    const strict = parseConversation(JSON.stringify(file)) as Conversation;
    const kept = strict.turns[3] as AssistantTurn;
    assert.deepEqual(
      [kept.failure, kept.retries, kept.circles, kept.stepsSummary],
      [undefined, undefined, undefined, undefined],
    );
  });
});

describe("the summary of an answer's own first steps", () => {
  it("covers all but the newest steps, never as a user message, in either place", () => {
    const conversation = manySteps(8);
    const open = pendingAnswer(conversation) as AssistantTurn;
    assert.equal(stepsSummaryCut(open), 8 - KEEP_STEPS);
    open.stepsSummary = { text: "what I found", rounds: 5 };
    assert.equal(stepsSummaryCut(open), undefined, "not again before KEEP_STEPS more steps");
    assert.equal(roundCount(conversation), 3);
    const after = requestBody(conversation, "m");
    const users = after.messages.filter((message) => message.role === "user");
    assert.equal(users.length, 1);
    assert.deepEqual(after.messages[1], {
      role: "assistant",
      content: `${STEPS_SUMMARY_LEAD}\nwhat I found`,
    });
    assert.equal(assistantsWithCalls(after).length, 3);
    const first = requestBody(conversation, "m", undefined, undefined, undefined, {
      stepsSummaryPlace: "first_step",
    });
    assert.equal(first.messages.filter((message) => message.role === "user").length, 1);
    const kept = assistantsWithCalls(first)[0];
    assert.ok(kept?.content?.startsWith(`${STEPS_SUMMARY_LEAD}\nwhat I found`));
  });

  it("is asked with the user's message and the steps, no tools, the instructions last", () => {
    const conversation = manySteps(8);
    const open = pendingAnswer(conversation) as AssistantTurn;
    const asked = stepsSummaryRequestBody("the question", open, "m", 5, 50_000);
    assert.equal(asked.tools, undefined);
    const text = asked.messages[1]?.content;
    assert.ok(typeof text === "string" && text.startsWith("User: the question"));
    assert.ok(text.endsWith(STEPS_SUMMARY_INSTRUCTIONS));
    assert.ok(text.includes("file4.txt") && !text.includes("file5.txt"));
    const small = stepsSummaryRequestBody("the question", open, "m", 5, 600);
    assert.ok(requestChars(small) <= 600 + STEPS_SUMMARY_INSTRUCTIONS.length + 300);
  });
});

describe("the loop's own end", () => {
  it("ends after CIRCLE_STEPS steps whose calls were all refused, and not before", async () => {
    const refused = { status: "failed", result: "r", note: "n", reason: "repeated_call" } as const;
    const ran = { status: "done", result: "r", note: "n" } as const;
    const outcomes = [ran, refused, refused, ran, refused, refused, refused];
    let step = 0;
    const driver: AgentDriver = {
      send: () =>
        Promise.resolve({
          outcome: "complete",
          phase: "answering",
          durationMs: 1,
          toolCalls: [{ id: `c${step}`, name: "read_file", arguments: "{}" }],
        }),
      recordCalls: () => undefined,
      runCall: () => Promise.resolve(outcomes[step++] ?? ran),
      recordOutcome: () => undefined,
    };
    const end = await runAgent(driver, new AbortController().signal);
    assert.equal(CIRCLE_STEPS, 3);
    assert.deepEqual(
      [end.outcome, end.steps, end.circles, end.stepLimit],
      ["complete", 7, true, false],
    );
    const conversation = withSteps();
    finishAnswer(conversation, { outcome: "complete", phase: "answering", circles: true }, T0);
    assert.equal(noteOf(conversation.turns[3] as AssistantTurn), "circles");
  });
});

// ---------------------------------------------------------------- the panel, scripted model

type Attempt =
  | { fail: MachineCode; reason?: FailureReason; overflow?: number; think?: string }
  | { read: string; think?: string }
  | { text: string; think?: string };

class Host implements SessionHost {
  readonly posted: HostMessage[] = [];
  readonly logs: CallRecord[] = [];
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
    applyProposal: () => Promise.resolve("not_applied" as const),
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

/** A scripted model: each request of the loop takes the next attempt; a summary is answered. */
function scripted(
  attempts: Attempt[],
  bodies: ChatBody[],
  summaries: ChatBody[] = [],
  extra: SessionOptions = {},
): SessionOptions {
  let index = 0;
  return {
    sleep: () => Promise.resolve(),
    ...extra,
    send: (_options, sent, handle, _signal, log): Promise<ChatResult> => {
      const copy = JSON.parse(JSON.stringify(sent)) as ChatBody;
      if (sent.tools === undefined) {
        summaries.push(copy);
        handle.onFirstEvent();
        handle.onText("summary of the steps");
        log({ call: "chat", durationMs: 1 });
        return Promise.resolve({ outcome: "complete", phase: "answering", durationMs: 1 });
      }
      bodies.push(copy);
      const attempt = attempts[index] ?? { text: "done" };
      index += 1;
      handle.onFirstEvent();
      if (attempt.think !== undefined) {
        handle.onReasoning?.(attempt.think);
      }
      const reasoning = attempt.think;
      if ("fail" in attempt) {
        log({ call: "chat", durationMs: 1, code: attempt.fail, failure: attempt.reason });
        return Promise.resolve({
          outcome: "failed",
          phase: "answering",
          durationMs: 1,
          code: attempt.fail,
          reason: attempt.reason,
          ...(attempt.overflow === undefined
            ? {}
            : { overflow: { kind: "window" as const, contextWindow: attempt.overflow } }),
          reasoning,
        });
      }
      log({ call: "chat", durationMs: 1, reasoning: reasoning?.length });
      if ("text" in attempt) {
        handle.onText(attempt.text);
        return Promise.resolve({
          outcome: "complete",
          phase: "answering",
          durationMs: 1,
          reasoning,
        });
      }
      return Promise.resolve({
        outcome: "complete",
        phase: "answering",
        durationMs: 1,
        reasoning,
        toolCalls: [
          {
            id: `call_${index}`,
            name: "read_file",
            arguments: JSON.stringify({ path: attempt.read }),
          },
        ],
      });
    },
  };
}

async function run(
  attempts: Attempt[],
  extra: SessionOptions = {},
): Promise<{ host: Host; session: ChatSession; bodies: ChatBody[]; summaries: ChatBody[] }> {
  const host = new Host(reasoningStub.url);
  const bodies: ChatBody[] = [];
  const summaries: ChatBody[] = [];
  const session = new ChatSession(host, scripted(attempts, bodies, summaries, extra));
  await session.refreshModels();
  await session.receive({ type: "send", text: "go" });
  await session.flush();
  return { host, session, bodies, summaries };
}

describe("the panel and the kinds of failure", () => {
  it("does not send again a failure that cannot pass, and says why", async () => {
    for (const reason of ["cut_reasoning", "timeout", "model_not_installed"] as const) {
      const code = reason === "cut_reasoning" ? "empty_answer" : "provider_error";
      const { host, session, bodies } = await run([
        { read: "src/main.py" },
        { fail: code, reason },
      ]);
      assert.equal(bodies.length, 2, reason);
      const turn = session.conversation.turns[1] as AssistantTurn;
      assert.deepEqual([turn.state, turn.failure, turn.resends], ["failed", reason, undefined]);
      const view = host.lastState().turns[1] as Extract<ViewTurn, { role: "assistant" }>;
      assert.equal(view.failure, FAILURE_MESSAGES[reason]);
      assert.equal(view.canContinue, reason === "model_not_installed" ? undefined : true, reason);
    }
  });

  it("sends a parse failure again at once, and a stopped runner after a pause", async () => {
    const slept: number[] = [];
    const sleep = (ms: number): Promise<void> => {
      slept.push(ms);
      return Promise.resolve();
    };
    const parse = await run(
      [{ fail: "provider_error", reason: "tool_call_parse" }, { text: "fine" }],
      { sleep },
    );
    assert.equal(parse.bodies.length, 2);
    assert.deepEqual(slept, []);
    const runner = await run(
      [
        { fail: "provider_error", reason: "runner_stopped" },
        { fail: "provider_error", reason: "out_of_memory" },
        { text: "fine" },
      ],
      { sleep },
    );
    assert.equal(runner.bodies.length, 3);
    assert.deepEqual(slept, [PAUSES.resendMs, PAUSES.resendMs]);
    assert.equal(PAUSES.resendMs, 10_000);
    assert.equal((runner.session.conversation.turns[1] as AssistantTurn).text, "fine");
    const phases = runner.host.posted.flatMap((message) =>
      message.type === "state" ? [message.state] : [],
    );
    const paused = phases.find((state) => state.phase === "pause");
    assert.ok(paused !== undefined && typeof paused.until === "number");
  });

  it("stops during a pause at once, and sends nothing more", async () => {
    const host = new Host(reasoningStub.url);
    const bodies: ChatBody[] = [];
    const holder: { session?: ChatSession } = {};
    const sleep = (_ms: number, signal: AbortSignal): Promise<void> => {
      holder.session?.stop();
      assert.equal(signal.aborted, true);
      return Promise.resolve();
    };
    const session = new ChatSession(
      host,
      scripted([{ fail: "provider_error", reason: "runner_stopped" }], bodies, [], { sleep }),
    );
    holder.session = session;
    await session.refreshModels();
    await session.receive({ type: "send", text: "go" });
    assert.equal(bodies.length, 1);
    assert.equal((session.conversation.turns[1] as AssistantTurn).state, "stopped");
    await session.flush();
  });

  it("tries a step again twice after its resends, with pauses, then offers Continue", async () => {
    const slept: number[] = [];
    const failure: Attempt = { fail: "provider_error" };
    const { host, session, bodies } = await run(
      [
        { read: "src/main.py" },
        ...Array.from({ length: 1 + MAX_RESENDS + MAX_RETRIES }, () => failure),
      ],
      {
        sleep: (ms) => {
          slept.push(ms);
          return Promise.resolve();
        },
      },
    );
    assert.equal(bodies.length, 2 + MAX_RESENDS + MAX_RETRIES);
    assert.deepEqual(slept, [10_000, 30_000]);
    const turn = session.conversation.turns[1] as AssistantTurn;
    assert.deepEqual([turn.resends, turn.retries], [3, 2]);
    assert.match(host.lines(), / retry=2/);
    const view = host.lastState().turns[1] as Extract<ViewTurn, { role: "assistant" }>;
    assert.ok(view.resendNote?.endsWith(describeRetries(2)));
    assert.equal(view.canContinue, true, "Continue only as the last resort, after the new tries");
  });
});

describe("the panel keeps the answer within the window by itself", () => {
  it("summarises the open answer's first steps when masking is not enough, never as a user message", async () => {
    // Each call's arguments are long (they are never masked), so 30 steps outgrow the window.
    const long = (index: number): Attempt => ({ read: `missing-${index}-${"x".repeat(3000)}.txt` });
    const { host, session, bodies, summaries } = await run([
      ...Array.from({ length: 30 }, (_, index) => long(index)),
      { text: "finished" },
    ]);
    const turn = session.conversation.turns[1] as AssistantTurn;
    assert.equal(turn.text, "finished");
    assert.ok(turn.stepsSummary !== undefined, "a summary of the first steps was written");
    assert.ok(
      summaries.some((asked) =>
        String(asked.messages[1]?.content).endsWith(STEPS_SUMMARY_INSTRUCTIONS),
      ),
    );
    for (const sent of bodies) {
      assert.equal(sent.messages.filter((message) => message.role === "user").length, 1);
    }
    const last = bodies[bodies.length - 1] as ChatBody;
    assert.ok(
      last.messages.some((message) => String(message.content).startsWith(STEPS_SUMMARY_LEAD)),
    );
    assert.match(host.lines(), / steps_summary=\d+/);
  });

  it("after the engine refused the window: one summary, then the request once more", async () => {
    const reads = Array.from({ length: 7 }, (_, index): Attempt => ({ read: `f${index}.txt` }));
    const { session, bodies, summaries } = await run([
      ...reads,
      { fail: "context_too_large", overflow: 32768 },
      { text: "fitted" },
    ]);
    const turn = session.conversation.turns[1] as AssistantTurn;
    assert.equal(turn.text, "fitted");
    assert.equal(summaries.length, 1);
    assert.equal(turn.stepsSummary?.rounds, 7 - KEEP_STEPS);
    assert.ok(
      requestChars(bodies[bodies.length - 1] as ChatBody) <
        requestChars(bodies[bodies.length - 2] as ChatBody),
    );
  });

  it("does not ask twice: a second refusal ends the answer with its sentence", async () => {
    const { host } = await run([
      { fail: "context_too_large", overflow: 32768 },
      { fail: "context_too_large", overflow: 32768 },
    ]);
    const view = host.lastState().turns[1] as Extract<ViewTurn, { role: "assistant" }>;
    assert.match(view.failure ?? "", /window of 32768 tokens/);
  });
});

describe("the panel's ceiling of steps", () => {
  it("is 100 steps, past the old stop at 25", () => {
    assert.equal(MAX_STEPS, 100);
    assert.match(AGENT_PANEL.stepLimit, /100 steps/);
  });
});

describe("the reasoning against the stub", () => {
  it("goes back to a server with the flag, and the model keeps its thread", async () => {
    const host = new Host(reasoningStub.url);
    const session = new ChatSession(host, { answerUpdateMs: 1 });
    await session.refreshModels();
    await session.receive({ type: "send", text: "[stub:agent-reason:src/main.py] go" });
    await session.flush();
    const turn = session.conversation.turns[1] as AssistantTurn;
    assert.equal(turn.text, "Closing answer from the stub.");
    assert.deepEqual(
      turn.steps?.map((round) => round.reasoning),
      [stubReasoning(0), stubReasoning(1)],
    );
    assert.equal(turn.reasoning, stubReasoning(2));
    assert.match(host.lines(), / reasoning_sent=\d+/);
    assert.equal(host.lines().includes("Reasoning of step"), false);
    const thinking = host.posted.some(
      (message) => message.type === "answer" && message.phase === "thinking",
    );
    assert.ok(thinking, "the phase says the model is thinking");
  });

  it("is not sent to a server without the flag", async () => {
    const host = new Host(plainStub.url);
    const session = new ChatSession(host, { answerUpdateMs: 1 });
    await session.refreshModels();
    await session.receive({ type: "send", text: "[stub:agent-reason:src/main.py] go" });
    await session.flush();
    const turn = session.conversation.turns[1] as AssistantTurn;
    assert.equal(turn.text, STUB_REASONING_MISSING);
    assert.equal(host.lines().includes("reasoning_sent"), false);
  });

  it("is listed among the stub's modes and scenarios", () => {
    assert.ok(STUB_MODES.includes("reasoning-server"));
    for (const scenario of ["fail", "fail-stream", "engine-overflow"] as const) {
      assert.ok(SCENARIOS.includes(scenario), scenario);
    }
    assert.ok(AGENT_SCENARIOS.includes("agent-reason") && SCENARIOS.includes("agent-reason"));
    assert.ok(events.length > 0);
  });
});

describe("privacy guard of the reasoning", () => {
  it("never puts a reasoning's text in a log line, an error or a sentence of the panel", async () => {
    const { host, session } = await run([
      { read: "src/main.py", think: `step ${SECRET}` },
      { fail: "provider_error", reason: "tool_call_parse", think: `failed ${SECRET}` },
      { text: "answer", think: `final ${SECRET}` },
    ]);
    assert.equal(host.lines().includes(SECRET), false, "log");
    assert.equal(
      new CabinetError("provider_error", { reason: "tool_call_parse" }).message.includes(SECRET),
      false,
    );
    const state = host.lastState();
    assert.equal(
      JSON.stringify([state.notice, state.toolsNote, state.memoryNote]).includes(SECRET),
      false,
    );
    const view = state.turns[1] as Extract<ViewTurn, { role: "assistant" }>;
    assert.equal(
      JSON.stringify([view.failure, view.resendNote, view.note]).includes(SECRET),
      false,
    );
    const turn = session.conversation.turns[1] as AssistantTurn;
    assert.equal(turn.steps?.[0]?.reasoning, `step ${SECRET}`, "kept on the user's machine only");
    assert.equal(turn.reasoning, `final ${SECRET}`, "the resend's reasoning, not the failed one's");
  });
});

// ---------------------------------------------------------------- the webview

const SCRIPT = readText("media/panel.js");

function startPage(): FakeWindow {
  const page = fakeWindow();
  vm.runInNewContext(SCRIPT, page.sandbox);
  page.receive({
    type: "labels",
    labels: labels(),
    maxChars: MAX_MESSAGE_CHARS,
    tooLong: PANEL.tooLong(MAX_MESSAGE_CHARS),
  });
  return page;
}

function state(overrides: Partial<ViewState>): ViewState {
  return {
    conversationId: "mi9xk2ab-0123abcd",
    turns: [],
    phase: "idle",
    since: undefined,
    models: ["cabinet-chat"],
    model: "cabinet-chat",
    history: [],
    notice: undefined,
    draft: undefined,
    ...overrides,
  };
}

function only(page: FakeWindow, className: string): FakeElement {
  const found = page.app.byClass(className)[0];
  assert.ok(found !== undefined, className);
  return found;
}

describe("the webview of Lot P2r", () => {
  const pending = viewTurn({ role: "assistant", text: "", at: T0, model: "m", state: "pending" });

  it("names the phase thinking", () => {
    const page = startPage();
    page.receive({
      type: "state",
      state: state({
        turns: [{ role: "user", text: "q" }, pending],
        phase: "thinking",
        since: Date.now(),
      }),
    });
    assert.match(only(page, "phase-text").textContent, new RegExp(`^${PANEL.thinking} \\(`));
  });

  it("counts down a pause", () => {
    const page = startPage();
    page.receive({
      type: "state",
      state: state({
        turns: [{ role: "user", text: "q" }, pending],
        phase: "pause",
        since: Date.now(),
        until: Date.now() + 10_000,
      }),
    });
    assert.match(
      only(page, "phase-text").textContent,
      new RegExp(`^${AGENT_PANEL.pausing} \\(1[0-9] `),
    );
  });

  it("shows the note of a loop that went round in circles", () => {
    const page = startPage();
    const ended = viewTurn({
      role: "assistant",
      text: "",
      at: T0,
      model: "m",
      state: "complete",
      circles: true,
    });
    page.receive({ type: "state", state: state({ turns: [{ role: "user", text: "q" }, ended] }) });
    assert.equal(only(page, "note").textContent, AGENT_PANEL.circles);
    assert.equal(page.app.byClass("continue").length, 0);
  });
});

// ---------------------------------------------------------------- helpers

async function* chunks(texts: string[]): AsyncGenerator<Buffer> {
  for (const text of texts) {
    yield Buffer.from(text, "utf8");
  }
}

function body(text: string, tools: boolean): ChatBody {
  return {
    model: "cabinet-chat",
    messages: [{ role: "user", content: text }],
    stream: true,
    stream_options: { include_usage: true },
    ...(tools
      ? {
          tools: [
            {
              type: "function",
              function: { name: "read_file", parameters: { type: "object", properties: {} } },
            },
          ],
        }
      : {}),
  };
}

function handlers(extra: Partial<ChatHandlers> = {}): ChatHandlers {
  return { onFirstEvent: () => undefined, onText: () => undefined, ...extra };
}

type CallMessage = Extract<RequestMessage, { tool_calls: unknown }>;

function assistantsWithCalls(sent: ChatBody): CallMessage[] {
  return sent.messages.filter((message): message is CallMessage => "tool_calls" in message);
}

/** An earlier answer with one step (and its reasoning), then an open answer with one step. */
function withSteps(): Conversation {
  const conversation: Conversation = {
    id: "mi9xk2ab-0123abcd",
    title: "",
    createdAt: T0,
    updatedAt: T0,
    model: "m",
    turns: [],
  };
  beginTurn(conversation, "earlier", "m", T0);
  recordCalls(conversation, [{ id: "a", name: "read_file", arguments: "{}" }], "old thought");
  (pendingAnswer(conversation)?.steps?.[0]?.calls[0] as { result?: string }).result = "r";
  finishAnswer(conversation, { outcome: "complete", phase: "answering" }, T0 + 1);
  beginTurn(conversation, "now", "m", T0 + 2);
  recordCalls(conversation, [{ id: "b", name: "read_file", arguments: "{}" }], `first ${SECRET}`);
  (pendingAnswer(conversation)?.steps?.[0]?.calls[0] as { result?: string }).result = "r";
  return conversation;
}

/** One open answer with `count` steps, each reading `file<n>.txt`. */
function manySteps(count: number): Conversation {
  const conversation: Conversation = {
    id: "mi9xk2ab-0123abcd",
    title: "",
    createdAt: T0,
    updatedAt: T0,
    model: "m",
    turns: [],
  };
  beginTurn(conversation, "a long task", "m", T0);
  for (let index = 0; index < count; index += 1) {
    const [call] = recordCalls(conversation, [
      {
        id: `c${index}`,
        name: "read_file",
        arguments: JSON.stringify({ path: `file${index}.txt` }),
      },
    ]);
    if (call !== undefined) {
      call.result = `result ${index}`;
      call.status = "done";
    }
  }
  return conversation;
}
