/**
 * Lot P4f: the server's line as the panel lives it, over real sessions, one store and the stub:
 * the sentences of the phases and the durations of the answer; a refused request sent again by the
 * server's rule, shown as waiting, ended by Stop; the tabs sending together when the server shares
 * its line, and one at a time when it does not; the workstation's label; a server with a line and
 * no phases; a connection that went silent.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { formatCallLine, type CallRecord } from "../src/log";
import { SERVER_PANEL, describeCode } from "../src/messages";
import type { HostMessage, ViewState, ViewTurn } from "../src/protocol";
import { ChatSession, type SessionHost, type SessionResolution } from "../src/session";
import { FileStore, newConversationId } from "../src/store";
import { ConversationTabs, type SharedHost } from "../src/tabs";
import { closeAgents } from "../src/transport";
import {
  STUB_LINE_TEXT,
  startStub,
  type ChatEvent,
  type Stub,
  type StubOptions,
} from "./stub-gateway/stub";

const LABEL = "0f8b2c1e-5a7d-4e19-9c3b-2d6a8f4b1e70";

let parent: string;
const stubs: Stub[] = [];
const stores: FileStore[] = [];
const all: ChatSession[] = [];

before(async () => {
  parent = await fs.mkdtemp(path.join(os.tmpdir(), "acc-line-"));
});

after(async () => {
  await Promise.all(all.map((session) => session.flush()));
  await Promise.all(stores.map((store) => store.idle()));
  await Promise.all(stubs.map((stub) => stub.close()));
  closeAgents();
  await fs.rm(parent, { recursive: true, force: true });
});

interface Panel {
  tabs: ConversationTabs;
  stub: Stub;
  posted: HostMessage[];
  logs: CallRecord[];
  chats: ChatEvent[];
  /** The pauses asked for, in milliseconds. */
  pauses: number[];
}

let counter = 0;

async function panel(
  stubOptions: StubOptions,
  options: { silenceSeconds?: number; holdPauses?: boolean } = {},
): Promise<Panel> {
  counter += 1;
  const chats: ChatEvent[] = [];
  const stub = await startStub({
    ...stubOptions,
    onChat: (event) => {
      if (event.phase === "start") {
        chats.push(event);
      }
    },
  });
  stubs.push(stub);
  const store = new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  const posted: HostMessage[] = [];
  const logs: CallRecord[] = [];
  const pauses: number[] = [];
  let now = 1_700_000_000_000;
  const resolution: SessionResolution = {
    ok: true,
    options: {
      baseUrl: stub.url,
      timeoutSeconds: 10,
      ...(options.silenceSeconds === undefined ? {} : { silenceSeconds: options.silenceSeconds }),
    },
  };
  const base: SharedHost = {
    resolve: () => Promise.resolve(resolution),
    confirmDelete: () => Promise.resolve(true),
    log: (record) => logs.push(record),
    preferredModel: () => undefined,
    rememberModel: () => undefined,
    newId: (at) => newConversationId(at),
    clock: () => (now += 10),
    workstationId: () => LABEL,
  };
  const tabs = new ConversationTabs({
    base,
    store,
    post: (message) => posted.push(message),
    makeSession: (host: SessionHost) => {
      const session = new ChatSession(host, {
        answerUpdateMs: 5,
        saveEveryMs: 20,
        pauses: { resendMs: 5, retryMs: [5, 5] },
        random: () => 0.5,
        statusEveryMs: 20,
        // The pauses are written down, not waited out; a held one ends only at Stop.
        sleep: (ms, signal) => {
          pauses.push(ms);
          return new Promise((resolve) => {
            if (options.holdPauses === true) {
              signal.addEventListener("abort", () => resolve());
            } else {
              setTimeout(resolve, 5);
            }
          });
        },
      });
      all.push(session);
      return session;
    },
    savedTabs: () => undefined,
    saveTabs: () => undefined,
    confirmClose: () => Promise.resolve(true),
    badge: () => undefined,
  });
  await tabs.receive({ type: "ready" });
  await until(() => tabs.session.conversation.model !== undefined || states(posted).length > 0);
  await until(() => (states(posted).at(-1)?.models.length ?? 0) > 0);
  return { tabs, stub, posted, logs, chats, pauses };
}

function states(posted: readonly HostMessage[]): ViewState[] {
  return posted.flatMap((message) => (message.type === "state" ? [message.state] : []));
}

/** The server's sentences the page was told, in order, each once in a row. */
function sentences(page: Panel): string[] {
  const out: string[] = [];
  for (const state of states(page.posted)) {
    if (state.server !== undefined && out.at(-1) !== state.server) {
      out.push(state.server);
    }
  }
  return out;
}

function answerOf(page: Panel): Extract<ViewTurn, { role: "assistant" }> {
  const turn = states(page.posted).at(-1)?.turns.at(-1);
  assert.ok(turn?.role === "assistant", "the last turn is an answer");
  return turn;
}

function written(session: ChatSession): string {
  const turn = session.conversation.turns.at(-1);
  return turn?.role === "assistant" ? turn.text : "";
}

function stateOfAnswer(session: ChatSession): string | undefined {
  const turn = session.conversation.turns.at(-1);
  return turn?.role === "assistant" ? turn.state : undefined;
}

async function until(condition: () => boolean, ms = 5000): Promise<void> {
  const started = Date.now();
  while (!condition()) {
    if (Date.now() - started > ms) {
      throw new Error("timed out");
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

async function say(page: Panel, text: string): Promise<void> {
  await page.tabs.receive({ type: "send", text });
  await page.tabs.flush();
}

describe("a request the panel follows through its phases (Lot P4f)", () => {
  it("says each one in the owner's words, then where the time went", async () => {
    const page = await panel({ mode: "queue-server", phaseMs: 60 });
    await say(page, "[stub:phases] go");
    assert.deepEqual(sentences(page), [
      "Waiting in line (2nd)",
      "Waiting in line (1st)",
      "Loading the model",
      "Waiting for the model (2 requests ahead)",
      "Writing a change (16 pieces)",
    ]);
    // Thinking and Answering are the panel's own words, by its phases.
    const phases = states(page.posted).map((state) => state.phase);
    assert.ok(phases.includes("thinking") && phases.includes("answering"));
    assert.equal(states(page.posted).at(-1)?.server, undefined);
    assert.match(answerOf(page).timings ?? "", /^waited 0\.2 s .* read 0\.1 s .* wrote 0\.1 s$/);
  });

  it("asks for them and carries the label, which no log line holds", async () => {
    const page = await panel({ mode: "queue-server" });
    await say(page, "[stub:phases] go");
    assert.equal(page.chats[0]?.phases, true);
    const chat = page.stub.requests.find((request) => request.path.endsWith("completions"));
    assert.equal(chat?.actor, LABEL);
    const log = page.logs.map((record) => formatCallLine(record, new Date(0))).join("\n");
    assert.equal(log.includes(LABEL), false);
  });

  it("sends a server without the flags what it sent before", async () => {
    const page = await panel({ mode: "newer-server" });
    await say(page, "hello");
    assert.equal(page.chats[0]?.phases, undefined);
    assert.equal(page.chats[0]?.labelled, undefined);
    assert.ok(page.stub.requests.every((request) => request.actor === undefined));
    assert.ok(page.stub.requests.every((request) => request.path !== "/ide/v1/status"));
    assert.deepEqual(sentences(page), []);
    assert.equal(answerOf(page).timings, undefined);
  });
});

describe("a request the server's line refuses (Lot P4f)", () => {
  it("goes again after the server's wait, said as waiting, with no failure", async () => {
    const page = await panel({ mode: "queue-server" });
    await say(page, "[stub:busy] go");
    assert.deepEqual(page.pauses, [2000]);
    assert.equal(page.chats.length, 2);
    assert.ok(sentences(page).includes(SERVER_PANEL.inLine));
    assert.equal(written(page.tabs.session), STUB_LINE_TEXT);
    assert.equal(answerOf(page).failure, undefined);
    assert.equal(answerOf(page).resendNote, undefined);
  });

  it("waits longer when the line is full", async () => {
    const page = await panel({ mode: "queue-server" });
    await say(page, "[stub:busy:full] go");
    assert.deepEqual(page.pauses, [17500]);
    assert.equal(written(page.tabs.session), STUB_LINE_TEXT);
  });

  it("stops at once when the user stops the wait", async () => {
    const page = await panel({ mode: "queue-server" }, { holdPauses: true });
    const sending = say(page, "[stub:busy:full] go");
    await until(() => page.pauses.length === 1);
    assert.equal(states(page.posted).at(-1)?.server, SERVER_PANEL.inLine);
    await page.tabs.receive({ type: "stop" });
    await sending;
    assert.equal(stateOfAnswer(page.tabs.session), "stopped");
    assert.equal(page.chats.length, 1);
  });

  it("says so when the workstation's line is full and nothing of this window is in it", async () => {
    const page = await panel({ mode: "queue-server" });
    await say(page, "[stub:refuse:user_busy] go");
    assert.equal(page.chats.length, 1);
    assert.equal(answerOf(page).failure, describeCode("user_busy"));
  });

  it("is shown as before for a server without the line", async () => {
    const page = await panel({ mode: "newer-server" });
    await say(page, "[stub:refuse:server_busy] go");
    assert.equal(page.chats.length, 1);
    assert.deepEqual(page.pauses, []);
    assert.equal(answerOf(page).failure, describeCode("server_busy"));
  });
});

describe("the tabs on a server that shares its line (Lot P4f)", () => {
  it("send together, and a request over the workstation's limit goes when another ends", async () => {
    const page = await panel({ mode: "queue-server", phaseMs: 80 });
    const first = page.tabs.session;
    const one = page.tabs.receive({ type: "send", text: "[stub:phases] one" });
    await until(() => page.chats.length === 1);
    await page.tabs.receive({ type: "newConversation" });
    const second = page.tabs.session;
    assert.notEqual(second, first);
    const two = page.tabs.receive({ type: "send", text: "[stub:user-busy] two" });
    // Sent at once, not kept for later: the server refuses it, and the tab waits in line.
    await until(() => page.chats.length === 2);
    assert.equal(first.working, true);
    await until(() => second.inLine !== undefined);
    assert.deepEqual(second.conversation.queued ?? [], []);
    const strip = page.posted.filter((message) => message.type === "tabs").at(-1);
    assert.ok(strip?.type === "tabs");
    assert.equal(strip.tabs[1]?.status, "line");
    await Promise.all([one, two]);
    await page.tabs.flush();
    assert.equal(stateOfAnswer(first), "complete");
    assert.equal(stateOfAnswer(second), "complete");
    assert.equal(page.chats.length, 3, "sent again once, when the first ended, never on a timer");
    assert.deepEqual(page.pauses, []);
  });

  it("show the place of a tab in the line on its mark", async () => {
    const page = await panel({ mode: "queue-server", phaseMs: 60 });
    await say(page, "[stub:phases] go");
    const notes = page.posted.flatMap((message) =>
      message.type === "tabs" ? message.tabs.flatMap((tab) => tab.note ?? []) : [],
    );
    assert.ok(notes.includes("Waiting in line (2nd)"));
  });

  it("keep one at a time on a server without the flag", async () => {
    const page = await panel({ mode: "newer-server", longChunkMs: 10, longChunks: 40 });
    const one = page.tabs.receive({ type: "send", text: "[stub:long] one" });
    await until(() => page.chats.length === 1);
    await page.tabs.receive({ type: "newConversation" });
    const second = page.tabs.session;
    await page.tabs.receive({ type: "send", text: "two" });
    assert.equal(second.conversation.queued?.length, 1);
    assert.equal(page.chats.length, 1);
    await one;
    await until(() => stateOfAnswer(second) === "complete");
  });
});

describe("a server with a line and no phases (Lot P4f)", () => {
  it("is asked about its line while the request waits, and the panel says it waits", async () => {
    const page = await panel({ mode: "status-server", phaseMs: 300 });
    await say(page, "[stub:phases] go");
    assert.equal(page.chats[0]?.phases, undefined);
    assert.ok(page.stub.requests.some((request) => request.path === "/ide/v1/status"));
    assert.deepEqual(sentences(page), [SERVER_PANEL.inLine]);
    assert.equal(written(page.tabs.session), STUB_LINE_TEXT);
  });
});

describe("a connection that went silent (Lot P4f)", () => {
  it("is taken as lost: the request goes again, and the panel says so", async () => {
    const page = await panel({ mode: "queue-server", silentMs: 3000 }, { silenceSeconds: 0.2 });
    await say(page, "[stub:silent] go");
    assert.equal(page.chats.length, 2);
    assert.equal(written(page.tabs.session), STUB_LINE_TEXT);
    assert.equal(states(page.posted).at(-1)?.notice, SERVER_PANEL.silentResent);
    assert.equal(answerOf(page).resendNote, undefined);
  });
});
