/**
 * Lot R8 (D-153): the desktop application first, as the panel lives it, over real sessions, one
 * store and the stub (the server's section 22 names, not yet in its contract). A request refused
 * `desktop_first` or stopped `stopped_for_desktop` goes again after `retry_after_seconds` and a
 * random part, with no limit of tries while Stop is not pressed, whether the server announces the
 * flag or not; it is neither a failure of the model nor a retry; what a stopped request showed is
 * dropped, so nothing is shown twice and no call of it runs; the panel and the tab say why the step
 * waits; the log line carries the reason's word.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { streamChat, type ChatResult } from "../src/chat";
import { formatCallLine, type CallRecord } from "../src/log";
import { SERVER_PANEL } from "../src/messages";
import type { HostMessage, ViewState, ViewTurn } from "../src/protocol";
import {
  ChatSession,
  type SessionHost,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
} from "../src/session";
import { FileStore, newConversationId } from "../src/store";
import { ConversationTabs, type SharedHost } from "../src/tabs";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import {
  STUB_DESKTOP_HALF_REASONING,
  STUB_DESKTOP_HALF_TEXT,
  STUB_LINE_TEXT,
  startStub,
  type ChatEvent,
  type Stub,
  type StubOptions,
} from "./stub-gateway/stub";

let parent: string;
const stubs: Stub[] = [];
const stores: FileStore[] = [];
const all: ChatSession[] = [];

before(async () => {
  parent = await fs.mkdtemp(path.join(os.tmpdir(), "acc-desktop-first-"));
});

after(async () => {
  await Promise.all(all.map((session) => session.flush()));
  await Promise.all(stores.map((store) => store.idle()));
  await Promise.all(stubs.map((stub) => stub.close()));
  closeAgents();
  await fs.rm(parent, { recursive: true, force: true });
});

/** A project folder of the agent's tools: reading works, nothing is ever applied. */
class FakeWorkspace implements SessionWorkspace {
  readonly fs = nodeWorkspaceFs;
  constructor(private readonly root: string) {}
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
  applyProposal(): Promise<"applied"> {
    return Promise.resolve("applied");
  }
  revertEdit(): Promise<"undone"> {
    return Promise.resolve("undone");
  }
}

interface Panel {
  tabs: ConversationTabs;
  posted: HostMessage[];
  logs: CallRecord[];
  chats: ChatEvent[];
  /** The pauses asked for, in milliseconds. */
  pauses: number[];
}

let counter = 0;

async function panel(
  stubOptions: StubOptions,
  options: {
    holdPauses?: boolean;
    /** Answers the session's request itself, or `undefined` to send it to the stub. */
    scripted?: (log: (record: CallRecord) => void) => ChatResult | undefined;
  } = {},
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
  const project = path.join(parent, `project-${counter}`);
  await fs.mkdir(project, { recursive: true });
  await fs.writeFile(path.join(project, "README.md"), "# A project\n");
  const posted: HostMessage[] = [];
  const logs: CallRecord[] = [];
  const pauses: number[] = [];
  let now = 1_700_000_000_000;
  const resolution: SessionResolution = {
    ok: true,
    options: { baseUrl: stub.url, timeoutSeconds: 10 },
  };
  const base: SharedHost = {
    resolve: () => Promise.resolve(resolution),
    confirmDelete: () => Promise.resolve(true),
    log: (record) => logs.push(record),
    preferredModel: () => undefined,
    rememberModel: () => undefined,
    newId: (at) => newConversationId(at),
    clock: () => (now += 10),
    workspace: new FakeWorkspace(project),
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
        send: (connection, body, handlers, signal, log, clock) => {
          const scripted = options.scripted?.(log);
          return scripted !== undefined
            ? Promise.resolve(scripted)
            : streamChat(connection, body, handlers, signal, log, clock);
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
  await until(() => (states(posted).at(-1)?.models.length ?? 0) > 0);
  return { tabs, posted, logs, chats, pauses };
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

function saved(session: ChatSession) {
  const turn = session.conversation.turns.at(-1);
  assert.ok(turn?.role === "assistant", "the last turn is an answer");
  return turn;
}

function desktopLines(page: Panel): CallRecord[] {
  return page.logs.filter((record) => record.call === "chat" && record.desktop !== undefined);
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

describe("a request the desktop application refused (Lot R8, desktop_first)", () => {
  it("goes again after retry_after_seconds and a random part, with no failure", async () => {
    const page = await panel({ mode: "also-first-server" });
    await say(page, "[stub:desktop-first] go");
    // 5 seconds and half of the 2-second random part.
    assert.deepEqual(page.pauses, [6_000]);
    assert.equal(page.chats.length, 2);
    assert.equal(saved(page.tabs.session).text, STUB_LINE_TEXT);
    assert.equal(saved(page.tabs.session).state, "complete");
    assert.equal(answerOf(page).failure, undefined);
    assert.equal(answerOf(page).resendNote, undefined);
    assert.equal(saved(page.tabs.session).retries, undefined);
    assert.equal(saved(page.tabs.session).resends, undefined);
    assert.ok(sentences(page).includes(SERVER_PANEL.desktopFirst));
    assert.equal(states(page.posted).at(-1)?.server, undefined, "the sentence goes with the wait");
  });

  it("writes the reason's word on its own chat line, and nothing of the request's text", async () => {
    const page = await panel({ mode: "also-first-server" });
    await say(page, "[stub:desktop-first] a secret-ish sentence");
    const lines = desktopLines(page);
    assert.equal(lines.length, 1);
    const line = formatCallLine(lines[0] as CallRecord, new Date(0));
    assert.match(line, / desktop=desktop_first\b/);
    assert.match(line, / code=server_busy\b/);
    assert.equal(line.includes("secret-ish"), false);
    assert.equal(
      page.logs.filter((record) => record.call === "chat" && record.retry !== undefined).length,
      0,
    );
  });

  it("waits the server's seconds, and 5 when it gives none", async () => {
    const long = await panel({ mode: "also-first-server", retryAfterSeconds: 25 });
    await say(long, "[stub:desktop-first] go");
    assert.deepEqual(long.pauses, [26_000]);
    const none = await panel({ mode: "also-first-server", retryAfterSeconds: null });
    await say(none, "[stub:desktop-first] go");
    assert.deepEqual(none.pauses, [6_000]);
  });

  it("is sent again by a server that does not announce the flag too", async () => {
    const page = await panel({ mode: "newer-server" });
    await say(page, "[stub:desktop-first] go");
    assert.deepEqual(page.pauses, [6_000]);
    assert.equal(saved(page.tabs.session).text, STUB_LINE_TEXT);
  });

  it("goes again with no limit of tries while Stop is not pressed", async () => {
    let refused = 0;
    const page = await panel(
      { mode: "also-first-server" },
      {
        // Seven refusals in a row: more than any limit of the line's or the model's tries.
        scripted: (log) => {
          if (refused >= 7) {
            return undefined;
          }
          refused += 1;
          log({ call: "chat", durationMs: 1, code: "server_busy", status: 503 });
          return {
            outcome: "failed",
            phase: "reading",
            code: "server_busy",
            status: 503,
            busy: { reason: "desktop_first", retryAfterSeconds: 1 },
            durationMs: 1,
          };
        },
      },
    );
    await say(page, "hello");
    assert.equal(page.pauses.length, 7);
    assert.ok(page.pauses.every((ms) => ms === 2_000));
    assert.equal(desktopLines(page).length, 7);
    assert.equal(saved(page.tabs.session).state, "complete");
    assert.equal(answerOf(page).failure, undefined);
    assert.equal(saved(page.tabs.session).retries, undefined);
  });

  it("stops at once when the user stops the wait, and the tab says why it waited", async () => {
    const page = await panel({ mode: "also-first-server" }, { holdPauses: true });
    const sending = say(page, "[stub:desktop-first] go");
    await until(() => page.pauses.length === 1);
    assert.equal(states(page.posted).at(-1)?.server, SERVER_PANEL.desktopFirst);
    assert.deepEqual(page.tabs.session.inLine, { desktop: true });
    await until(() =>
      page.posted.some(
        (message) =>
          message.type === "tabs" &&
          message.tabs.some((tab) => tab.status === "line" && tab.note === SERVER_PANEL.desktopTab),
      ),
    );
    await page.tabs.receive({ type: "stop" });
    await sending;
    assert.equal(saved(page.tabs.session).state, "stopped");
    assert.equal(page.chats.length, 1);
    assert.equal(page.tabs.session.inLine, undefined);
  });
});

describe("a request the desktop application stopped in its stream (Lot R8, stopped_for_desktop)", () => {
  it("drops what it showed and sends the same request again: nothing is shown twice", async () => {
    const page = await panel({ mode: "also-first-server", phaseMs: 60 });
    await say(page, "[stub:stopped-for-desktop] go");
    assert.equal(page.chats.length, 2);
    // The half text was shown while the request ran...
    const drawn = page.posted.filter(
      (message) => message.type === "answer" || message.type === "state",
    );
    const shownAt = drawn.findIndex((message) =>
      JSON.stringify(message).includes(STUB_DESKTOP_HALF_TEXT),
    );
    assert.ok(shownAt >= 0, "the half text was drawn");
    const last = drawn.at(-1);
    assert.equal(JSON.stringify(last).includes(STUB_DESKTOP_HALF_TEXT), false);
    // Once dropped, it is never drawn again.
    const droppedAt = drawn.findIndex(
      (message, index) =>
        index > shownAt && !JSON.stringify(message).includes(STUB_DESKTOP_HALF_TEXT),
    );
    assert.ok(droppedAt > shownAt);
    assert.equal(
      drawn
        .slice(droppedAt)
        .some((message) => JSON.stringify(message).includes(STUB_DESKTOP_HALF_TEXT)),
      false,
    );
    // ...and is gone from the answer, which holds the second request's text once.
    const answer = saved(page.tabs.session);
    assert.equal(answer.text, STUB_LINE_TEXT);
    assert.equal(answer.state, "complete");
    assert.equal(JSON.stringify(answer).includes(STUB_DESKTOP_HALF_TEXT), false);
    assert.equal(JSON.stringify(answer).includes(STUB_DESKTOP_HALF_REASONING), false);
    assert.equal(answerOf(page).failure, undefined);
    assert.equal(answer.retries, undefined);
    assert.equal(answer.resends, undefined);
    assert.ok(sentences(page).includes(SERVER_PANEL.desktopFirst));
  });

  it("runs no call of the stopped request, though a whole one had arrived", async () => {
    const page = await panel({ mode: "also-first-server" });
    await say(page, "[stub:stopped-for-desktop] go");
    assert.ok((page.chats[0]?.tools ?? 0) > 0, "the request offered tools");
    assert.equal(
      page.logs.some((record) => record.call === "tool"),
      false,
    );
    assert.equal((saved(page.tabs.session).steps ?? []).length, 0);
    const lines = desktopLines(page);
    assert.equal(lines.length, 1);
    assert.equal(lines[0]?.desktop, "stopped_for_desktop");
  });

  it("does the same on a server that streams its phases", async () => {
    const page = await panel({ mode: "queue-server", phaseMs: 30 });
    await say(page, "[stub:stopped-for-desktop] go");
    assert.equal(page.chats[0]?.phases, true);
    assert.equal(saved(page.tabs.session).text, STUB_LINE_TEXT);
    assert.deepEqual(page.pauses, [6_000]);
  });
});
