/**
 * Lot P4f: the server's phases and durations, below the session: the objects of the stream read
 * apart from the answer, a request that asks for them (and one that does not, as before), the short
 * silence counted as a lost connection, the rule of a refusal of the server's line, what the
 * window's requests share, the workstation's label, the words, the saved durations, and what the
 * panel's script draws of all that.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { after, before, describe, it } from "node:test";
import {
  PHASE_SILENCE_SECONDS,
  WindowLine,
  busyPause,
  readServerEvent,
  streamChat,
  type ChatResult,
  type ServerPhase,
} from "../src/chat";
import { getModels, getStatus, parseStatus, type ClientOptions } from "../src/client";
import { busyFrom, SERVER_PHASES } from "../src/codes";
import { addTimings, newConversation, type ChatBody } from "../src/conversation";
import { parseConversation, serializeConversation } from "../src/history";
import { formatCallLine, type CallRecord } from "../src/log";
import {
  MODEL_PANEL,
  SERVER_PANEL,
  TABS_PANEL,
  describeInLine,
  describeTimings,
  describeWaitingModel,
  describeWritingChange,
  formatPlace,
} from "../src/messages";
import type { ViewState, ViewTurn } from "../src/protocol";
import { labels, resendKind } from "../src/session";
import { ACTOR_HEADER, closeAgents } from "../src/transport";
import { fakeWindow, type FakeWindow } from "./support/fake-dom";
import { readText } from "./support/repo";
import { STUB_LINE_TEXT, startStub, type ChatEvent, type Stub } from "./stub-gateway/stub";

const DOT = String.fromCharCode(0xb7);

let queue: Stub;
let plain: Stub;
const events: ChatEvent[] = [];

before(async () => {
  queue = await startStub({
    mode: "queue-server",
    phaseMs: 15,
    silentMs: 3000,
    onChat: (event) => events.push(event),
  });
  plain = await startStub({ mode: "newer-server" });
});

after(async () => {
  await queue.close();
  await plain.close();
  closeAgents();
});

function body(text: string): ChatBody {
  return {
    model: "cabinet-tested",
    messages: [{ role: "user", content: text }],
    stream: true,
    stream_options: { include_usage: true },
  };
}

interface Sent {
  result: ChatResult;
  phases: ServerPhase[];
  /** The answer's pieces and the first event, in the order they came. */
  trace: string[];
  text: string;
  logs: CallRecord[];
}

async function send(options: ClientOptions, text: string): Promise<Sent> {
  const phases: ServerPhase[] = [];
  const trace: string[] = [];
  const logs: CallRecord[] = [];
  let written = "";
  const result = await streamChat(
    options,
    body(text),
    {
      onFirstEvent: () => trace.push("first"),
      onText: (delta) => {
        written += delta;
        trace.push("text");
      },
      onReasoning: () => trace.push("reasoning"),
      onPhase: (phase) => {
        phases.push(phase);
        trace.push(phase.phase);
      },
    },
    new AbortController().signal,
    (record) => logs.push(record),
  );
  return { result, phases, trace, text: written, logs };
}

const withPhases = (): ClientOptions => ({ baseUrl: queue.url, timeoutSeconds: 10, phases: true });

describe("the objects the server adds to a stream (Lot P4f)", () => {
  it("reads a phase with its numbers, and an end with its durations", () => {
    assert.deepEqual(
      readServerEvent({ event: "phase", phase: "queued", position: 2, running: 1, limit: 1 }),
      { kind: "phase", phase: { phase: "queued", position: 2 } },
    );
    assert.deepEqual(readServerEvent({ event: "phase", phase: "reading", model_ahead: 3 }), {
      kind: "phase",
      phase: { phase: "reading", modelAhead: 3 },
    });
    assert.deepEqual(readServerEvent({ event: "phase", phase: "calling", pieces: 566 }), {
      kind: "phase",
      phase: { phase: "calling", pieces: 566 },
    });
    assert.deepEqual(
      readServerEvent({
        event: "end",
        reason: "stop",
        timings: { queued_ms: 13374, load_ms: null, prompt_ms: 410, output_ms: 8650 },
      }),
      { kind: "end", timings: { queuedMs: 13374, promptMs: 410, outputMs: 8650 } },
    );
  });

  it("passes over what it does not know, and never takes a chunk for one", () => {
    assert.deepEqual(readServerEvent({ event: "phase", phase: "dreaming" }), { kind: "other" });
    assert.deepEqual(readServerEvent({ event: "news" }), { kind: "other" });
    assert.equal(readServerEvent({ event: "phase", choices: [] }), undefined);
    assert.equal(readServerEvent({ choices: [] }), undefined);
    assert.equal(readServerEvent("phase"), undefined);
  });

  it("reads the numbers of a refusal of the line, only on its two codes", () => {
    assert.deepEqual(busyFrom("server_busy", { reason: "queue_timeout", running: 1, limit: 1 }), {
      reason: "queue_timeout",
      running: 1,
      limit: 1,
    });
    assert.deepEqual(busyFrom("user_busy", { limit: 4 }), { limit: 4 });
    assert.equal(busyFrom("provider_error", { limit: 4 }), undefined);
  });
});

describe("a request that asks for its phases (Lot P4f)", () => {
  it("gets every phase in order, the answer, and the durations", async () => {
    const mark = events.length;
    const sent = await send(withPhases(), "[stub:phases] go");
    assert.equal(sent.result.outcome, "complete");
    assert.equal(events[mark]?.phases, true);
    assert.deepEqual(
      sent.phases.map((phase) => phase.phase),
      [
        "queued",
        "queued",
        "loading",
        "reading",
        "reading",
        "reasoning",
        "reasoning",
        "writing",
        "writing",
        "calling",
        "writing",
      ],
    );
    assert.deepEqual(
      sent.phases.slice(0, 2).map((phase) => phase.position),
      [2, 1],
    );
    assert.equal(sent.phases[3]?.modelAhead, 2);
    assert.equal(sent.text, `${STUB_LINE_TEXT} The change is written.`);
    assert.deepEqual(sent.result.timings, {
      queuedMs: 30,
      loadMs: 15,
      promptMs: 30,
      reasoningMs: 15,
      outputMs: 45,
    });
  });

  it("counts the answer as begun when the model writes, not when the stream opens", async () => {
    const sent = await send(withPhases(), "[stub:phases] go");
    const first = sent.trace.indexOf("first");
    assert.ok(first > sent.trace.lastIndexOf("loading"));
    assert.equal(sent.trace[first + 1], "reasoning", "just before the phase that opened it");
    assert.equal(sent.result.phase, "answering");
  });

  it("logs the durations and the furthest place as numbers, never a text", async () => {
    const sent = await send(withPhases(), "[stub:phases] a secret sentence");
    const line = formatCallLine(sent.logs[0] as CallRecord, new Date(0));
    assert.match(line, / position=2 /);
    assert.match(line, /queued_ms=30 load_ms=15 prompt_ms=30 think_ms=15 output_ms=45/);
    assert.equal(line.includes("secret"), false);
  });

  it("is refused in the line as an event of the stream, with the reason", async () => {
    const sent = await send(withPhases(), "[stub:busy] go");
    assert.equal(sent.result.outcome, "failed");
    assert.equal(sent.result.code, "server_busy");
    assert.equal(sent.result.busy?.reason, "queue_timeout");
    assert.equal(sent.result.phase, "reading");
    assert.match(formatCallLine(sent.logs[0] as CallRecord, new Date(0)), /phase=queued/);
    // The stub refuses every other one: leave its count even for the next test.
    assert.equal((await send(withPhases(), "[stub:busy] go")).result.outcome, "complete");
  });

  it("counts a short silence as a lost connection", async () => {
    assert.equal(PHASE_SILENCE_SECONDS, 15);
    const sent = await send({ ...withPhases(), silenceSeconds: 0.2 }, "[stub:silent] go");
    assert.equal(sent.result.outcome, "failed");
    assert.equal(sent.result.code, "server_silent");
    assert.equal(resendKind(sent.result), "after_pause");
    assert.equal((await send(withPhases(), "[stub:silent] go")).result.outcome, "complete");
  });

  it("is not asked of a server that has none: the request is what it was", async () => {
    const mark = events.length;
    const sent = await send({ baseUrl: queue.url, timeoutSeconds: 10 }, "[stub:phases] go");
    assert.equal(events[mark]?.phases, undefined);
    assert.equal(events[mark]?.labelled, undefined);
    assert.deepEqual(sent.phases, []);
    assert.equal(sent.result.timings, undefined);
    assert.equal(sent.result.outcome, "complete");
  });
});

describe("the server's flags and its line (Lot P4f)", () => {
  it("reads the three flags, and says nothing of them for a server without them", async () => {
    const found = await getModels({ baseUrl: queue.url, timeoutSeconds: 10 });
    assert.equal(found.features.callerFairness, true);
    assert.equal(found.features.queueStatus, true);
    assert.equal(found.features.phases, true);
    const older = await getModels({ baseUrl: plain.url, timeoutSeconds: 10 });
    assert.equal("callerFairness" in older.features, false);
    assert.equal("queueStatus" in older.features, false);
    assert.equal("phases" in older.features, false);
  });

  it("reads the status, numbers only", async () => {
    assert.deepEqual(await getStatus({ baseUrl: queue.url, timeoutSeconds: 10 }), {
      limit: 1,
      waitSeconds: 120,
      ownWaiting: 0,
    });
    assert.deepEqual(parseStatus({ gate: { limit: "one" }, caller: { waiting: -1 } }), {});
    assert.deepEqual(parseStatus(null), {});
  });

  it("waits by the server's rule before a refused request goes again", () => {
    const timeout = { reason: "queue_timeout" as const };
    const full = { reason: "queue_full" as const };
    assert.equal(
      busyPause(timeout, { timeout: 0, full: 0 }, () => 0),
      1000,
    );
    assert.equal(
      busyPause(timeout, { timeout: 2, full: 0 }, () => 0.999),
      2998,
    );
    assert.equal(
      busyPause(timeout, { timeout: 3, full: 0 }, () => 0),
      undefined,
      "three at most",
    );
    assert.deepEqual(
      [0, 1, 2, 3].map((tried) => busyPause(full, { timeout: 0, full: tried }, () => 0)),
      [15000, 30000, 60000, undefined],
    );
    assert.equal(
      busyPause(full, { timeout: 0, full: 0 }, () => 0.5),
      17500,
    );
    assert.equal(
      busyPause({ limit: 4 }, { timeout: 0, full: 0 }, () => 0),
      undefined,
    );
    assert.equal(
      busyPause(undefined, { timeout: 0, full: 0 }, () => 0),
      undefined,
    );
  });

  it("wakes a waiting request when another of the window ends, not when one is refused", async () => {
    const line = new WindowLine();
    const running = line.begin();
    const refused = line.begin();
    let woken = false;
    const waiting = line.oneEnded(new AbortController().signal).then(() => {
      woken = true;
    });
    refused(true);
    await Promise.resolve();
    assert.equal(woken, false, "a refusal frees no place");
    assert.equal(line.count, 1);
    running();
    running();
    await waiting;
    assert.equal(woken, true);
    assert.equal(line.count, 0, "an end is counted once");
  });

  it("wakes it too when nothing of the window is left, and at Stop", async () => {
    const line = new WindowLine();
    const only = line.begin();
    const waiting = line.oneEnded(new AbortController().signal);
    only(true);
    await waiting;
    const controller = new AbortController();
    const stopped = line.oneEnded(controller.signal);
    controller.abort();
    await stopped;
    await line.oneEnded(controller.signal);
  });

  it("reads the line once for every tab, then again once it is old", async () => {
    const line = new WindowLine();
    let reads = 0;
    const read = () => {
      reads += 1;
      return Promise.resolve({ ownWaiting: reads });
    };
    assert.deepEqual(await line.readStatus(read, 1000, 5000), { ownWaiting: 1 });
    assert.deepEqual(await line.readStatus(read, 5999, 5000), { ownWaiting: 1 });
    assert.deepEqual(await line.readStatus(read, 6000, 5000), { ownWaiting: 2 });
    const failed = () => Promise.reject(new Error("down"));
    assert.equal(await line.readStatus(failed, 20000, 5000), undefined);
  });
});

describe("the workstation's label (Lot P4f)", () => {
  const label = "0f8b2c1e-5a7d-4e19-9c3b-2d6a8f4b1e70";

  it("goes on the editor's routes only, and only when it has the server's shape", async () => {
    assert.equal(ACTOR_HEADER, "X-Assistant-Cabinet-Actor");
    const mark = queue.requests.length;
    await getModels({ baseUrl: queue.url, timeoutSeconds: 10, actor: label });
    await getModels({ baseUrl: queue.url, timeoutSeconds: 10, actor: "a name with spaces" });
    await getModels({ baseUrl: queue.url, timeoutSeconds: 10, actor: "x".repeat(41) });
    await getModels({ baseUrl: queue.url, timeoutSeconds: 10 });
    assert.deepEqual(
      queue.requests.slice(mark).map((request) => request.actor),
      [label, undefined, undefined, undefined],
    );
  });

  it("is never in a log line", async () => {
    const sent = await send({ ...withPhases(), actor: label }, "[stub:phases] go");
    assert.equal(JSON.stringify(sent.logs).includes(label), false);
  });
});

describe("the words and the durations (Lot P4f)", () => {
  it("names the place in the line, the requests ahead and the change being written", () => {
    assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22].map(formatPlace), [
      "1st",
      "2nd",
      "3rd",
      "4th",
      "11th",
      "12th",
      "13th",
      "21st",
      "22nd",
    ]);
    assert.equal(describeInLine(2), "Waiting in line (2nd)");
    assert.equal(describeInLine(), "Waiting in line");
    assert.equal(describeWaitingModel(1), "Waiting for the model (1 request ahead)");
    assert.equal(describeWaitingModel(2), "Waiting for the model (2 requests ahead)");
    assert.match(describeWritingChange(566), /^Writing a change \(566 pieces\)$/);
    assert.equal(describeWritingChange(), "Writing a change");
  });

  it("sums the requests of an answer, the reasoning counted apart from the writing", () => {
    const one = { queuedMs: 13000, loadMs: 400, promptMs: 410, reasoningMs: 300, outputMs: 9000 };
    const twice = addTimings(addTimings(undefined, one), { promptMs: 90 });
    assert.deepEqual(twice, { waitedMs: 13400, readMs: 500, thoughtMs: 300, wroteMs: 8700 });
    assert.equal(
      describeTimings(twice),
      `waited 13 s ${DOT} read 0.5 s ${DOT} thought 0.3 s ${DOT} wrote 8.7 s`,
    );
    assert.equal(
      describeTimings({ waitedMs: 0, readMs: 400, thoughtMs: 0, wroteMs: 1200 }),
      `read 0.4 s ${DOT} wrote 1.2 s`,
    );
    assert.equal(describeTimings({ waitedMs: 0, readMs: 0, thoughtMs: 0, wroteMs: 0 }), undefined);
  });

  it("saves them with the answer and reads a file without them, or with damaged ones", () => {
    const conversation = newConversation("lx1abc-0000000a", 1, "cabinet-tested");
    const timings = { waitedMs: 1, readMs: 2, thoughtMs: 3, wroteMs: 4 };
    conversation.turns.push(
      { role: "user", text: "hello", at: 1 },
      { role: "assistant", text: "hi", at: 2, model: "cabinet-tested", state: "complete", timings },
    );
    const read = parseConversation(serializeConversation(conversation));
    const answer = read?.turns[1];
    assert.ok(answer?.role === "assistant");
    assert.deepEqual(answer.timings, timings);
    const damaged = parseConversation(
      serializeConversation(conversation).replace('"readMs":2', '"readMs":"two"'),
    );
    const kept = damaged?.turns[1];
    assert.ok(kept?.role === "assistant");
    assert.equal(kept.timings, undefined);
    assert.equal(kept.text, "hi");
  });

  it("logs a phase only as a word of the list", () => {
    for (const phase of SERVER_PHASES) {
      assert.ok(
        formatCallLine({ call: "chat", durationMs: 0, phase }, new Date(0)).endsWith(
          `phase=${phase}`,
        ),
      );
    }
    const odd = formatCallLine(
      { call: "chat", durationMs: 0, phase: "my text" as never },
      new Date(0),
    );
    assert.equal(odd.includes("my text"), false);
  });
});

// --- What the panel's script draws ---------------------------------------------------------------

function start(): FakeWindow {
  const page = fakeWindow();
  vm.runInNewContext(readText("media/panel.js"), page.sandbox);
  page.receive({ type: "labels", labels: labels(), maxChars: 1000, tooLong: "too long" });
  return page;
}

function viewState(overrides: Partial<ViewState> = {}): ViewState {
  return {
    conversationId: "lx1abc-0000000a",
    turns: [],
    phase: "idle",
    since: undefined,
    models: ["cabinet-tested"],
    model: "cabinet-tested",
    history: [],
    notice: undefined,
    draft: undefined,
    ...overrides,
  };
}

function answer(overrides: Record<string, unknown> = {}): ViewTurn {
  return {
    role: "assistant",
    model: "cabinet-tested",
    blocks: [],
    pending: false,
    note: undefined,
    failure: undefined,
    ...overrides,
  } as unknown as ViewTurn;
}

const textOf = (page: FakeWindow, className: string): string =>
  page.app.byClass(className)[0]?.textContent ?? "";

/** The state of an answer that is coming, in this phase. */
function coming(overrides: Partial<ViewState>): ViewState {
  return viewState({ since: 1, turns: [answer({ pending: true })], ...overrides });
}

describe("what the panel draws of them (Lot P4f)", () => {
  it("says the server's sentence while the request is with it", () => {
    const page = start();
    page.receive({
      type: "state",
      state: coming({ phase: "reading", server: describeInLine(2) }),
    });
    assert.match(textOf(page, "phase"), /^Waiting in line \(2nd\) \(/);
    page.receive({ type: "state", state: coming({ phase: "reading" }) });
    assert.equal(textOf(page, "phase").includes("Waiting in line"), false);
  });

  it("keeps its own word for its own phases", () => {
    const page = start();
    page.receive({
      type: "state",
      state: coming({ phase: "approval", server: SERVER_PANEL.loading }),
    });
    assert.notEqual(textOf(page, "phase"), "");
    assert.equal(textOf(page, "phase").includes(SERVER_PANEL.loading), false);
  });

  it("drops the sentence when an answer's update changes the phase", () => {
    const page = start();
    page.receive({
      type: "state",
      state: coming({ phase: "reading", server: SERVER_PANEL.loading }),
    });
    assert.ok(textOf(page, "phase").includes(SERVER_PANEL.loading));
    page.receive({
      type: "answer",
      index: 0,
      turn: answer({ pending: true }),
      phase: "answering",
    });
    assert.notEqual(textOf(page, "phase"), "");
    assert.equal(textOf(page, "phase").includes(SERVER_PANEL.loading), false);
  });

  it("writes where the time went under a short answer, and not while it comes", () => {
    const page = start();
    page.receive({
      type: "state",
      state: viewState({ turns: [answer({ timings: "read 0.4 s" })] }),
    });
    assert.equal(textOf(page, "timings"), "read 0.4 s");
    page.receive({
      type: "state",
      state: viewState({ turns: [answer({ timings: "read 0.4 s", pending: true })] }),
    });
    assert.equal(page.app.byClass("timings").length, 0);
  });

  it("marks a tab in the server's line with its place", () => {
    const page = start();
    page.receive({ type: "state", state: viewState() });
    page.receive({
      type: "tabs",
      tabs: [
        { tab: "t1", title: "Alpha", status: "line", note: describeInLine(2) },
        { tab: "t2", title: "Beta", status: "line" },
      ],
      active: "t1",
      open: [],
    });
    const marks = page.app.byClass("tab-status");
    assert.equal(marks[0]?.getAttribute("aria-label"), "Waiting in line (2nd)");
    assert.equal(marks[1]?.getAttribute("aria-label"), TABS_PANEL.tabInLine);
    assert.ok(readText("media/panel.css").includes(".tab-status.line"));
  });

  it("calls the least level Fast and the most Deep, with the server's word beside", () => {
    const page = start();
    page.receive({
      type: "state",
      state: viewState({ effort: { levels: ["off", "on"], default: "on", chosen: "off" } }),
    });
    assert.match(textOf(page, "mode-chip"), new RegExp(MODEL_PANEL.effortFast));
    page.app.byClass("mode-chip")[0]?.dispatch("click");
    const levels = page.app.byClass("effort-level");
    assert.deepEqual(
      levels.map((item) => item.getAttribute("aria-label")),
      [null, "Fast (off)", "Deep (on)"],
    );
  });
});
