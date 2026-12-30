/**
 * Lot L02 (D-146): the bench's trace of a run (`test/bench/trace.ts`, `docs/BENCH-TRACE-FORMAT.md`)
 * and its two guards: the panel has no switch that writes a trace, and the browser's profile of
 * task 38 is removed as a project is (lesson 118, lesson 199). A scripted model and a real
 * `ChatSession`, no network.
 */
import assert from "node:assert/strict";
import { promises as fs, readFileSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import type { ChatResult, streamChat } from "../src/chat";
import type { ChatBody } from "../src/conversation";
import type { CallRecord } from "../src/log";
import type { HostMessage, ViewState } from "../src/protocol";
import {
  ChatSession,
  type SessionHost,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import type { EditDecision } from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { startStub, type Stub } from "./stub-gateway/stub";
import { removeProfile } from "./bench/real-browser";
import {
  RunTrace,
  TRACE_FORMAT,
  freeTraceFile,
  traceFileName,
  tracedLog,
  tracedSend,
} from "./bench/trace";
import { listFiles, readText } from "./support/repo";

let parent: string;
let stub: Stub;

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-trace-")));
  stub = await startStub({});
});

after(async () => {
  await stub.close();
  closeAgents();
  await fs.rm(parent, { recursive: true, force: true });
});

interface Line {
  n: number;
  t: number;
  kind: string;
  [field: string]: unknown;
}

function linesOf(file: string): Line[] {
  return readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line) as Line);
}

const HEADER = {
  task: 38,
  run: 2,
  model: "qwen4:35b-a3b",
  arm: "verify",
  switches: { mode: "edit", profiles: "off" },
  extension: "1.6.0",
  server: "0.3.2",
  started: "2026-12-30T10:00:00.000Z",
};

function body(...messages: ChatBody["messages"]): ChatBody {
  return {
    model: "m",
    messages,
    stream: true,
    stream_options: { include_usage: true },
    tools: [{ type: "function", function: { name: "read_file" } }],
  };
}

describe("the file of a run's trace", () => {
  it("is named by the task, the model, the run and the message, with nothing a file system refuses", () => {
    assert.equal(traceFileName(38, "qwen4:35b-a3b", 2), "task38.qwen4_35b-a3b.run2.jsonl");
    assert.equal(traceFileName(12, "coder-large", 1, 3), "task12.m3.coder-large.run1.jsonl");
    assert.equal(traceFileName(1001, "../x/y", 1), "task1001..._x_y.run1.jsonl");
  });
});

describe("a run's trace", () => {
  it("begins with its header and numbers every line in order", () => {
    const file = path.join(parent, "a", "one.jsonl");
    let now = 1000;
    const trace = new RunTrace(file, HEADER, () => (now += 5));
    trace.request(body({ role: "user", content: "hello" }));
    const lines = linesOf(file);
    assert.deepEqual(
      lines.map((line) => [line.n, line.kind]),
      [
        [0, "header"],
        [1, "request"],
      ],
    );
    assert.equal(lines[0]?.["format"], TRACE_FORMAT);
    for (const [key, value] of Object.entries(HEADER)) {
      assert.deepEqual(lines[0]?.[key], value, key);
    }
    assert.equal(trace.lines, 2);
    assert.ok((lines[1]?.t ?? 0) > 0);
  });

  it("writes each tool result once, just before the first request that carries it", () => {
    const file = path.join(parent, "b.jsonl");
    const trace = new RunTrace(file, HEADER);
    const asked: ChatBody["messages"][number] = {
      role: "assistant",
      content: null,
      tool_calls: [
        { id: "c1", type: "function", function: { name: "read_file", arguments: '{"path":"a"}' } },
      ],
    };
    const user: ChatBody["messages"][number] = { role: "user", content: "go" };
    trace.request(body(user));
    const result: ChatBody["messages"][number] = { role: "tool", tool_call_id: "c1", content: "A" };
    trace.request(body(user, asked, result));
    trace.request(body(user, asked, result, { role: "user", content: "again" }));
    const kinds = linesOf(file).map((line) => line.kind);
    assert.deepEqual(kinds, ["header", "request", "tool_result", "request", "request"]);
    const found = linesOf(file)[2];
    assert.equal(found?.["id"], "c1");
    assert.equal(found?.["name"], "read_file");
    assert.equal(found?.["content"], "A");
  });

  it("keeps the request exactly as sent, tools and parameters included", () => {
    const file = path.join(parent, "c.jsonl");
    const trace = new RunTrace(file, HEADER);
    const sent = {
      ...body({ role: "system", content: "rules" }),
      temperature: 0.2,
      reasoning_effort: "low",
    };
    trace.request(sent);
    assert.deepEqual(linesOf(file)[1]?.["body"], JSON.parse(JSON.stringify(sent)));
  });

  it("never overwrites nor appends to the trace of another run: it takes the next free name", () => {
    const file = path.join(parent, "g", "same.jsonl");
    const first = new RunTrace(file, HEADER);
    const second = new RunTrace(file, HEADER);
    const third = new RunTrace(file, HEADER);
    assert.equal(first.file, file);
    assert.equal(second.file, path.join(parent, "g", "same.2.jsonl"));
    assert.equal(third.file, path.join(parent, "g", "same.3.jsonl"));
    assert.equal(
      freeTraceFile(path.join(parent, "g", "other.jsonl")),
      path.join(parent, "g", "other.jsonl"),
    );
    for (const trace of [first, second, third]) {
      assert.equal(linesOf(trace.file).length, 1);
    }
  });

  it("ends once, with the run's own line, and never writes a line again after it", () => {
    const file = path.join(parent, "d.jsonl");
    const trace = new RunTrace(file, HEADER);
    trace.end({ passed: true, task: 38 });
    trace.end({ passed: false });
    const lines = linesOf(file);
    assert.equal(lines.length, 2);
    assert.deepEqual(lines[1]?.["line"], { passed: true, task: 38 });
  });
});

describe("the streamed call with a trace around it", () => {
  const scripted = (
    steps: { reasoning?: string; text?: string; calls?: ChatResult["toolCalls"] }[],
  ): typeof streamChat => {
    let at = 0;
    return ((_options, _body, handlers): Promise<ChatResult> => {
      const step = steps[Math.min(at, steps.length - 1)] ?? {};
      at += 1;
      handlers.onFirstEvent();
      for (const piece of (step.reasoning ?? "").match(/.{1,4}/g) ?? []) {
        handlers.onReasoning?.(piece);
      }
      for (const piece of (step.text ?? "").match(/.{1,3}/g) ?? []) {
        handlers.onText(piece);
      }
      return Promise.resolve({
        outcome: "complete",
        phase: "answering",
        durationMs: 7,
        finish: step.calls === undefined ? "stop" : "tool_calls",
        promptTokens: 11,
        completionTokens: 5,
        ...(step.calls === undefined ? {} : { toolCalls: step.calls }),
      });
    }) as typeof streamChat;
  };
  const options = { baseUrl: "http://x", timeoutSeconds: 1 };

  it("writes the request, then the answer with its reasoning apart, its text and its calls", async () => {
    const file = path.join(parent, "e.jsonl");
    const holder = { current: new RunTrace(file, HEADER) };
    const heard = { text: "", reasoning: "" };
    const send = tracedSend(
      scripted([
        {
          reasoning: "I should look first.",
          text: "Looking.",
          calls: [{ id: "c9", name: "read_file", arguments: '{"path":"a.js"}' }],
        },
      ]),
      holder,
    );
    const result = await send(
      options,
      body({ role: "user", content: "go" }),
      {
        onFirstEvent: () => undefined,
        onText: (piece) => (heard.text += piece),
        onReasoning: (piece) => (heard.reasoning += piece),
      },
      new AbortController().signal,
      () => undefined,
    );
    assert.equal(result.outcome, "complete");
    // The session's own handlers heard everything as before.
    assert.equal(heard.text, "Looking.");
    assert.equal(heard.reasoning, "I should look first.");
    const [, request, answer] = linesOf(file);
    assert.equal(request?.kind, "request");
    assert.equal(answer?.kind, "assistant");
    assert.equal(answer?.["reasoning"], "I should look first.");
    assert.equal(answer?.["text"], "Looking.");
    assert.deepEqual(answer?.["tool_calls"], [
      { id: "c9", name: "read_file", arguments: '{"path":"a.js"}' },
    ]);
    assert.equal(answer?.["finish"], "tool_calls");
    assert.equal(answer?.["prompt_tokens"], 11);
    assert.equal(answer?.["completion_tokens"], 5);
    assert.equal(answer?.["duration_ms"], 7);
  });

  it("passes a call through untouched when no trace is in progress", async () => {
    const holder: { current?: RunTrace } = {};
    const seen: ChatBody[] = [];
    const inner = ((_o, sent) => {
      seen.push(sent);
      return Promise.resolve({ outcome: "complete", phase: "answering", durationMs: 1 });
    }) as typeof streamChat;
    const send = tracedSend(inner, holder);
    const asked = body({ role: "user", content: "x" });
    await send(
      options,
      asked,
      { onFirstEvent: () => undefined, onText: () => undefined },
      new AbortController().signal,
      () => undefined,
    );
    assert.equal(seen[0], asked);
  });

  it("tells the trace each record of the panel's log, in order with the requests", () => {
    const file = path.join(parent, "f.jsonl");
    const holder = { current: new RunTrace(file, HEADER) };
    const kept: CallRecord[] = [];
    const log = tracedLog((record) => kept.push(record), holder);
    const record: CallRecord = {
      call: "tool",
      durationMs: 3,
      tool: "propose_edit",
      reason: "tests_only",
    };
    log(record);
    assert.deepEqual(kept, [record]);
    const found = linesOf(file)[1];
    assert.equal(found?.kind, "event");
    assert.deepEqual(found?.["record"], record);
    holder.current = undefined as never;
    log(record);
    assert.equal(linesOf(file).length, 2);
  });
});

// --- A whole panel session, traced ------------------------------------------------------------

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
    private readonly logTo: (record: CallRecord) => void,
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
    this.logTo(record);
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

describe("a panel session run with the trace on", () => {
  it("leaves every request, every answer, every tool result and the log's records, in order", async () => {
    const root = path.join(parent, "project");
    await fs.mkdir(root, { recursive: true });
    await fs.writeFile(path.join(root, "a.js"), "const a = 1;\n");
    const store = new FileStore(path.join(parent, "store"));
    const file = path.join(parent, "session", "run.jsonl");
    const holder: { current?: RunTrace } = { current: new RunTrace(file, HEADER) };
    const steps: { text?: string; calls?: ChatResult["toolCalls"]; reasoning?: string }[] = [
      {
        reasoning: "Read the file first.",
        calls: [{ id: "call_1", name: "read_file", arguments: '{"path":"a.js"}' }],
      },
      { text: "The file holds one constant." },
    ];
    let at = 0;
    const inner = ((_o, _b, handlers): Promise<ChatResult> => {
      const step = steps[Math.min(at, steps.length - 1)] ?? {};
      at += 1;
      handlers.onFirstEvent();
      if (step.reasoning !== undefined) {
        handlers.onReasoning?.(step.reasoning);
      }
      if (step.text !== undefined) {
        handlers.onText(step.text);
      }
      return Promise.resolve({
        outcome: "complete",
        phase: "answering",
        durationMs: 2,
        finish: step.calls === undefined ? "stop" : "tool_calls",
        ...(step.calls === undefined ? {} : { toolCalls: step.calls }),
      });
    }) as typeof streamChat;
    const kept: CallRecord[] = [];
    const host = new Host(
      store,
      new Project(root),
      tracedLog((record) => kept.push(record), holder),
    );
    const session = new ChatSession(host, {
      send: tracedSend(inner, holder),
      answerUpdateMs: 5,
      saveEveryMs: 20,
      pauses: { resendMs: 0, retryMs: [0, 0] },
      sleep: () => Promise.resolve(),
    });
    await session.receive({ type: "ready" });
    await session.receive({ type: "selectModel", model: "cabinet-chat" });
    await session.receive({ type: "selectMode", mode: "edit" });
    await session.receive({ type: "send", text: "What does a.js hold?" });
    holder.current?.end({ passed: true });
    await session.flush();
    await store.idle();

    const lines = linesOf(file);
    assert.deepEqual(
      lines.map((line) => line.n),
      lines.map((_line, index) => index),
    );
    const kinds = lines.map((line) => line.kind);
    assert.equal(kinds[0], "header");
    assert.equal(kinds.at(-1), "end");
    assert.deepEqual(
      kinds.filter((kind) => kind !== "event"),
      ["header", "request", "assistant", "tool_result", "request", "assistant", "end"],
    );
    // Each request is in front of the answer to it, and the tool result in front of the request that
    // carries it.
    const firstRequest = lines.find((line) => line.kind === "request");
    const sentMessages = (firstRequest?.["body"] as ChatBody).messages;
    assert.equal(sentMessages.at(-1)?.role, "user");
    assert.ok(JSON.stringify(sentMessages).includes("What does a.js hold?"));
    const answer = lines.find((line) => line.kind === "assistant");
    assert.equal(answer?.["reasoning"], "Read the file first.");
    assert.deepEqual(answer?.["tool_calls"], [
      { id: "call_1", name: "read_file", arguments: '{"path":"a.js"}' },
    ]);
    const result = lines.find((line) => line.kind === "tool_result");
    assert.equal(result?.["id"], "call_1");
    assert.equal(result?.["name"], "read_file");
    assert.match(String(result?.["content"]), /const a = 1;/);
    // The second request carries that result exactly as the trace says the tool returned it.
    const second = lines.filter((line) => line.kind === "request")[1];
    const carried = (second?.["body"] as ChatBody).messages.find(
      (message) => message.role === "tool",
    );
    assert.equal(carried?.content, result?.["content"]);
    // The panel's own log reached the trace, record for record.
    const events = lines.filter((line) => line.kind === "event").map((line) => line["record"]);
    assert.deepEqual(events, JSON.parse(JSON.stringify(kept)));
    assert.ok(events.length > 0);
  });
});

// --- The panel never writes a trace ----------------------------------------------------------------

describe("the panel", () => {
  it("has no switch, no option and no code that writes a trace", () => {
    const sources = listFiles("src", [".ts"]);
    assert.ok(sources.length > 50);
    for (const file of sources) {
      const text = readText(file);
      assert.doesNotMatch(text, /bench\/trace|RunTrace|TRACE_FORMAT|tracedSend|tracedLog/, file);
      assert.doesNotMatch(text, /from "\.\.\/test|from "\.\.\/\.\.\/test/, file);
    }
    // The session's options and the panel's session: no trace field, and the streamed call is the
    // real one (the bench alone passes its own).
    const options = /export interface SessionOptions \{[\s\S]*?\n\}\n/.exec(
      readText("src/session.ts"),
    );
    assert.ok(options !== null);
    assert.doesNotMatch(options[0], /trace/i);
    const made = /makeSession: \(host\) =>\s*new ChatSession\(host, \{[\s\S]*?\}\),/.exec(
      readText("src/panel.ts"),
    );
    assert.ok(made !== null);
    assert.doesNotMatch(made[0], /\bsend\b|trace/i);
    assert.doesNotMatch(readText("package.json"), /trace/i);
  });
});

// --- The browser's profile (lesson 118, lesson 199) -------------------------------------------------

describe("the browser's profile of task 38", () => {
  it("is removed as a project is, and left alone, without an error, when Windows still holds it", () => {
    const seen: string[] = [];
    assert.equal(
      removeProfile("profile-a", ((target: string) => {
        seen.push(target);
      }) as never),
      true,
    );
    assert.deepEqual(seen, ["profile-a"]);
    for (const code of ["EPERM", "EBUSY", "ENOTEMPTY"]) {
      const held = (() => {
        throw Object.assign(new Error("held"), { code });
      }) as never;
      assert.equal(removeProfile("profile-b", held), false, code);
    }
    const other = (() => {
      throw Object.assign(new Error("other"), { code: "EACCES" });
    }) as never;
    assert.throws(() => removeProfile("profile-c", other), /other/);
  });

  it("is removed through that tolerance, never by a bare removal that could end a finished run", () => {
    const source = readText("test/bench/real-browser.ts");
    assert.match(source, /removeProfile\(profile\)/);
    assert.doesNotMatch(source, /rmSync\(profile/);
  });
});
