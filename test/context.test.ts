/**
 * The agent within its window (Lot P2b, D-040): bounded tool results, old results masked in
 * batches at request time only, the window's fill, a repeated identical call not run again, the
 * step limit of 25, PDF and office documents left to the desktop application, and the log.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as vm from "node:vm";
import { after, before, describe, it } from "node:test";
import { MAX_STEPS } from "../src/agent";
import type { ChatResult } from "../src/chat";
import {
  KEEP_ROUNDS,
  MASK_BATCH,
  agentRequestBody,
  maskToFit,
  maskedAgentRequest,
  requestChars,
  roundCount,
  type AssistantTurn,
  type ChatBody,
  type Conversation,
  type ToolRound,
} from "../src/conversation";
import { LOG_TOOL_REASONS, formatCallLine, type CallRecord } from "../src/log";
import { AGENT_PANEL, PANEL, TOOL_NOTES } from "../src/messages";
import { MAX_MESSAGE_CHARS, type HostMessage, type ViewState } from "../src/protocol";
import {
  ChatSession,
  REPEAT_LIMIT,
  labels,
  timesCalled,
  type SessionHost,
  type SessionResolution,
} from "../src/session";
import {
  MIN_RESULT_CHARS,
  REPEATED_RESULT,
  SYSTEM_PROMPT,
  TOOL_DEFINITIONS,
  boundResult,
  maskedResult,
  runToolCall,
} from "../src/tools";
import { closeAgents } from "../src/transport";
import {
  MAX_READ_CHARS,
  isOfficeDocument,
  nodeWorkspaceFs,
  readFileExcerpt,
  searchText,
} from "../src/workspace";
import { startStub, type Stub } from "./stub-gateway/stub";
import { fakeWindow, type FakeElement, type FakeWindow } from "./support/fake-dom";
import { readText } from "./support/repo";

let root: string;
let stub: Stub;
const LINE = "x".repeat(599);

before(async () => {
  root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-context-")));
  for (let index = 1; index <= 12; index += 1) {
    await fs.writeFile(path.join(root, `f${index}.txt`), `${LINE}\n`.repeat(40));
  }
  await fs.writeFile(path.join(root, "spec.pdf"), "needle in a document\n");
  await fs.writeFile(path.join(root, "Notes.DOCX"), "needle\n");
  await fs.writeFile(path.join(root, "code.ts"), "const needle = 1;\n");
  stub = await startStub({ mode: "small-model" });
});

after(async () => {
  await stub.close();
  closeAgents();
  await fs.rm(root, { recursive: true, force: true });
});

const deps = {
  fs: nodeWorkspaceFs,
  roots: [] as string[],
  proposeEdit: () => Promise.resolve("rejected" as const),
};

describe("bounded tool results", () => {
  it("cuts a long result at a line break, with a note, and leaves a short one alone", () => {
    const text = Array.from({ length: 400 }, (_, index) => `line ${index}`).join("\n");
    assert.equal(boundResult(text, undefined), text);
    assert.equal(boundResult("short", 10), "short");
    const cut = boundResult(text, MIN_RESULT_CHARS);
    assert.ok(cut.length < text.length);
    assert.match(cut, /\n\[The result was cut at \d+ of \d+ characters: ask for less/);
    const kept = cut.slice(0, cut.lastIndexOf("\n["));
    assert.ok(text.startsWith(kept) && kept.length <= MIN_RESULT_CHARS);
    assert.ok(text.split("\n").includes(kept.split("\n").pop() ?? ""), "a whole line ends it");
  });

  it("never bounds below the smallest share, so a tiny window still reads lines", () => {
    const text = "a\n".repeat(3000);
    assert.ok(boundResult(text, 10).length >= MIN_RESULT_CHARS);
  });

  it("makes read_file stop at a whole line below the model's share and say how to read on", async () => {
    const outcome = await runToolCall("read_file", '{"path":"f1.txt"}', {
      ...deps,
      roots: [root],
      maxResultChars: 5000,
    });
    assert.equal(outcome.status, "done");
    assert.ok(outcome.result.length <= 5000, String(outcome.result.length));
    assert.match(outcome.result, /\[More lines follow: call read_file with start_line \d+\.\]$/);
    const whole = await runToolCall("read_file", '{"path":"f1.txt"}', { ...deps, roots: [root] });
    assert.ok(whole.result.length > 20_000, "without a share the tool's own bound applies");
  });

  it("never reads more than the tool's own bound, whatever the share", async () => {
    const big = await readFileExcerpt(
      nodeWorkspaceFs,
      [root],
      "f1.txt",
      1,
      40,
      10 * MAX_READ_CHARS,
    );
    const chars = big.numbered.reduce((sum, line) => sum + line.length + 1, 0);
    assert.ok(chars <= MAX_READ_CHARS + 1);
  });
});

describe("PDF and office documents", () => {
  it("are known by their ending, whatever its case", () => {
    for (const name of ["a.pdf", "b.DOCX", "c.xlsx", "d.pptx", "e.odt", "f.rtf", "g.xls"]) {
      assert.equal(isOfficeDocument(name), true, name);
    }
    for (const name of ["a.ts", "b.csv", "c.md", "d.json", "e.txt", "pdf", "f.pdf.ts"]) {
      assert.equal(isOfficeDocument(name), false, name);
    }
  });

  it("are not read by read_file, which points to the desktop application", async () => {
    const outcome = await runToolCall("read_file", '{"path":"spec.pdf"}', {
      ...deps,
      roots: [root],
    });
    assert.equal(outcome.status, "failed");
    assert.equal(outcome.reason, "desktop_document");
    assert.match(outcome.result, /desktop application/);
    assert.equal(outcome.note, TOOL_NOTES.reason("desktop_document"));
    assert.ok((LOG_TOOL_REASONS as readonly string[]).includes("desktop_document"));
  });

  it("are skipped by the search, which still finds the code", async () => {
    const found = await searchText(nodeWorkspaceFs, [root], "needle", "");
    assert.deepEqual(
      found.matches.map((match) => match.display),
      ["code.ts"],
    );
  });
});

function round(index: number, size: number): ToolRound {
  return {
    text: "",
    calls: [
      {
        id: `call_${index}`,
        name: "read_file",
        arguments: `{"path":"f${index}.txt"}`,
        result: `${index}:`.padEnd(size, "r"),
        status: "done",
      },
    ],
  };
}

function conversationWith(rounds: number, size: number): Conversation {
  const answer: AssistantTurn = {
    role: "assistant",
    text: "",
    at: 2,
    model: "m",
    state: "pending",
    steps: Array.from({ length: rounds }, (_, index) => round(index + 1, size)),
  };
  return {
    id: "mi9xk2ab-0123abcd",
    title: "t",
    createdAt: 1,
    updatedAt: 2,
    model: "m",
    turns: [{ role: "user", text: "read them", at: 1 }, answer],
  };
}

function build(conversation: Conversation): (before: number) => ChatBody {
  return (before) =>
    maskedAgentRequest(conversation, "m", SYSTEM_PROMPT, TOOL_DEFINITIONS, undefined, {
      before,
      text: maskedResult,
    }).body;
}

function toolContents(body: ChatBody): string[] {
  return body.messages.flatMap((message) => (message.role === "tool" ? [message.content] : []));
}

describe("old tool results masked at request time", () => {
  it("leaves a request that fits exactly as before (golden)", () => {
    const conversation = conversationWith(5, 1000);
    const limit = requestChars(build(conversation)(0)) + 1;
    assert.equal(maskToFit(roundCount(conversation), limit, build(conversation)), 0);
    assert.deepEqual(
      build(conversation)(0),
      agentRequestBody(conversation, "m", SYSTEM_PROMPT, TOOL_DEFINITIONS),
    );
  });

  it("masks the oldest rounds in batches and keeps the newest whole", () => {
    const conversation = conversationWith(10, 10_000);
    const rounds = roundCount(conversation);
    assert.equal(rounds, 10);
    const limit = 70_000;
    const before = maskToFit(rounds, limit, build(conversation));
    assert.equal(before % MASK_BATCH, 0);
    assert.ok(before > 0 && before <= rounds - KEEP_ROUNDS);
    const { body, masked } = maskedAgentRequest(
      conversation,
      "m",
      SYSTEM_PROMPT,
      TOOL_DEFINITIONS,
      undefined,
      { before, text: maskedResult },
    );
    assert.equal(masked, before);
    assert.ok(requestChars(body) <= limit);
    const contents = toolContents(body);
    assert.deepEqual(contents.slice(0, before), Array(before).fill(maskedResult("read_file")));
    for (const content of contents.slice(before)) {
      assert.equal(content.length, 10_000);
    }
    // The calls themselves stay, so the model knows what it asked.
    const calls = body.messages.filter((message) => "tool_calls" in message);
    assert.equal(calls.length, rounds);
    // The conversation itself is untouched: the saved file keeps every result.
    assert.equal(
      conversation.turns[1]?.role === "assistant" &&
        conversation.turns[1].steps?.[0]?.calls[0]?.result?.length,
      10_000,
    );
  });

  it("keeps the same mask while the request still fits, so the start of the request stays", () => {
    const small = conversationWith(9, 10_000);
    const larger = conversationWith(10, 10_000);
    const limit = 75_000;
    const first = maskToFit(roundCount(small), limit, build(small));
    const second = maskToFit(roundCount(larger), limit, build(larger));
    assert.equal(first, second);
  });

  it("masks every round but the newest when nothing smaller fits", () => {
    const conversation = conversationWith(5, 30_000);
    assert.equal(maskToFit(roundCount(conversation), 35_000, build(conversation)), 4);
    assert.equal(maskToFit(1, 10, build(conversationWith(1, 30_000))), 0);
  });

  it("names the tool in the placeholder, never a name a model invented", () => {
    assert.match(maskedResult("search_text"), /search_text/);
    assert.equal(maskedResult("<script>").includes("<script>"), false);
  });

  it("counts the characters as the server's guard does", () => {
    const body: ChatBody = {
      model: "m",
      messages: [
        { role: "system", content: "abc" },
        {
          role: "user",
          content: [
            { type: "text", text: "de" },
            { type: "image_url", image_url: { url: "data:image/png;base64,AAAA" } },
          ],
        },
        {
          role: "assistant",
          content: null,
          tool_calls: [{ id: "1", type: "function", function: { name: "ab", arguments: "{}" } }],
        },
        { role: "tool", tool_call_id: "1", content: "xyz" },
      ],
      stream: true,
      stream_options: { include_usage: true },
      tools: [{ a: 1 }],
    };
    assert.equal(requestChars(body), 3 + 2 + 4 + 3 + JSON.stringify([{ a: 1 }]).length);
  });
});

describe("a repeated identical call", () => {
  function answerWith(
    calls: { name: string; arguments: string; status: "done" | "accepted" }[],
  ): AssistantTurn {
    return {
      role: "assistant",
      text: "",
      at: 1,
      model: "m",
      state: "pending",
      steps: [
        {
          text: "",
          calls: calls.map((call, index) => ({ id: `c${index}`, ...call, result: "r" })),
        },
      ],
    };
  }

  it("is counted whatever the order and spacing of its arguments", () => {
    const answer = answerWith([
      { name: "read_file", arguments: '{"path":"a","start_line":1}', status: "done" },
      { name: "read_file", arguments: '{ "start_line": 1, "path": "a" }', status: "done" },
      { name: "read_file", arguments: '{"path":"b"}', status: "done" },
    ]);
    const again = { id: "x", name: "read_file", arguments: '{"start_line":1,"path":"a"}' };
    assert.equal(timesCalled(answer, again), 2);
    assert.equal(timesCalled(answer, { ...again, name: "search_text" }), 0);
    assert.equal(REPEAT_LIMIT, 2);
  });

  it("is counted again from zero after an edit the user accepted", () => {
    const answer = answerWith([
      { name: "read_file", arguments: '{"path":"a"}', status: "done" },
      { name: "read_file", arguments: '{"path":"a"}', status: "done" },
      { name: "propose_edit", arguments: '{"path":"a"}', status: "accepted" },
      { name: "read_file", arguments: '{"path":"a"}', status: "done" },
    ]);
    assert.equal(timesCalled(answer, { id: "x", name: "read_file", arguments: '{"path":"a"}' }), 1);
  });
});

/** A scripted model: a list of calls per step, then a final text; it records every body. */
function scriptedSend(
  steps: { name: string; arguments: string }[][],
  bodies: ChatBody[],
): ConstructorParameters<typeof ChatSession>[1] {
  return {
    send: (_options, body, handlers, _signal, log): Promise<ChatResult> => {
      bodies.push(JSON.parse(JSON.stringify(body)) as ChatBody);
      const index = bodies.length - 1;
      const promptTokens = Math.ceil(requestChars(body) / 3.5);
      log({ call: "chat", status: 200, durationMs: 1, promptTokens });
      handlers.onFirstEvent();
      const calls = steps[index];
      if (calls === undefined) {
        handlers.onText("done");
        return Promise.resolve({
          outcome: "complete",
          phase: "answering",
          durationMs: 1,
          promptTokens,
        });
      }
      return Promise.resolve({
        outcome: "complete",
        phase: "answering",
        durationMs: 1,
        promptTokens,
        toolCalls: calls.map((call, position) => ({ id: `call_${index}_${position}`, ...call })),
      });
    },
  };
}

class Host implements SessionHost {
  readonly posted: HostMessage[] = [];
  readonly logs: CallRecord[] = [];
  now = 1_700_000_000_000;
  readonly store = {
    list: () => Promise.resolve([]),
    load: () => Promise.resolve("missing" as const),
    save: () => Promise.resolve(),
    remove: () => Promise.resolve(),
  };
  readonly workspace = {
    availability: () => "on" as const,
    roots: () => [root],
    fs: nodeWorkspaceFs,
    showProposal: () => Promise.resolve(),
    closeProposal: () => Promise.resolve(),
    applyProposal: () => Promise.resolve("not_applied" as const),
  };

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
    return "cabinet-small";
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
}

describe("the agent loop within a 32768-token window", () => {
  it("bounds each result, masks old ones in the request, logs it and shows the fill", async () => {
    const host = new Host();
    const bodies: ChatBody[] = [];
    const reads = Array.from({ length: 10 }, (_, index) => [
      { name: "read_file", arguments: `{"path":"f${index + 1}.txt"}` },
    ]);
    const session = new ChatSession(host, scriptedSend(reads, bodies));
    await session.refreshModels();
    assert.equal(host.lastState().model, "cabinet-small");
    await session.receive({ type: "send", text: "read the ten files" });
    assert.equal(bodies.length, 11);
    // A quarter of the window at the guard's 2 characters per token: 16384 characters a result.
    const answer = session.conversation.turns[1] as AssistantTurn;
    for (const step of answer.steps ?? []) {
      assert.ok((step.calls[0]?.result?.length ?? 0) <= 16_384);
      assert.ok((step.calls[0]?.result?.length ?? 0) > 10_000, "the saved result is whole");
    }
    // Every request stays below 90 % of the guard's limit (2 characters per token).
    for (const body of bodies) {
      assert.ok(requestChars(body) <= 0.9 * 2 * 32768, String(requestChars(body)));
    }
    const last = bodies[bodies.length - 1] as ChatBody;
    const contents = toolContents(last);
    assert.ok(
      contents.filter((content) => content === maskedResult("read_file")).length >= MASK_BATCH,
    );
    for (const content of contents.slice(-KEEP_ROUNDS)) {
      assert.notEqual(content, maskedResult("read_file"));
    }
    const masked = host.logs.filter((record) => record.call === "chat" && (record.masked ?? 0) > 0);
    assert.ok(masked.length > 0);
    assert.match(formatCallLine(masked[0] as CallRecord, new Date(0)), / masked=\d+ /);
    const state = host.lastState();
    const lastTokens = Math.ceil(requestChars(last) / 3.5);
    assert.equal(state.contextFill, Math.round((lastTokens / 32768) * 100));
    await session.flush();
  });

  it("does not run a call repeated a third time, and the model reads why", async () => {
    const host = new Host();
    const bodies: ChatBody[] = [];
    const same = [{ name: "read_file", arguments: '{"path":"code.ts"}' }];
    const session = new ChatSession(host, scriptedSend([same, same, same, same], bodies));
    await session.refreshModels();
    await session.receive({ type: "send", text: "read it" });
    const answer = session.conversation.turns[1] as AssistantTurn;
    const results = (answer.steps ?? []).map((step) => step.calls[0]?.result);
    assert.equal(results.length, 4);
    assert.match(results[0] ?? "", /^File code\.ts/);
    assert.match(results[1] ?? "", /^File code\.ts/);
    assert.deepEqual(results.slice(2), [REPEATED_RESULT, REPEATED_RESULT]);
    const tools = host.logs.filter((record) => record.call === "tool");
    assert.deepEqual(
      tools.map((record) => record.reason),
      [undefined, undefined, "repeated_call", "repeated_call"],
    );
    assert.equal(answer.state, "complete");
    await session.flush();
  });

  it("allows 100 steps for one message (Lot P2r, D-053)", () => {
    assert.equal(MAX_STEPS, 100);
    assert.match(AGENT_PANEL.stepLimit, /100 steps/);
  });
});

describe("the window's fill in the composer", () => {
  function page(): FakeWindow {
    const window = fakeWindow();
    vm.runInNewContext(readText("media/panel.js"), window.sandbox);
    window.receive({
      type: "labels",
      labels: labels(),
      maxChars: MAX_MESSAGE_CHARS,
      tooLong: PANEL.tooLong(MAX_MESSAGE_CHARS),
    });
    return window;
  }

  function state(overrides: Partial<ViewState> = {}): ViewState {
    return {
      conversationId: undefined,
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

  function fill(window: FakeWindow): FakeElement {
    const found = window.app.byClass("context-fill")[0];
    assert.ok(found !== undefined);
    return found;
  }

  it("is shown in percent beside the model, marked when it is high, hidden when unknown", () => {
    const window = page();
    window.receive({ type: "state", state: state() });
    assert.equal(fill(window).hidden, true);
    window.receive({ type: "state", state: state({ contextFill: 42 }) });
    assert.equal(fill(window).hidden, false);
    assert.equal(fill(window).textContent, "42 %");
    assert.equal(fill(window).title, PANEL.contextFill);
    assert.equal(fill(window).className.includes("high"), false);
    window.receive({ type: "state", state: state({ contextFill: 85 }) });
    assert.equal(fill(window).className.includes("high"), true);
    const toolbar = window.app.byClass("toolbar")[0] as FakeElement;
    assert.deepEqual(
      toolbar.children.map((child) => (child as FakeElement).className),
      ["attach", "model", "spacer", "send"],
    );
  });
});
