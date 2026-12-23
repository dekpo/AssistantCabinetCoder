/**
 * Lot P8n (D-113): the panel reads aloud with the desktop application's voices. No editor, no
 * sound and no network: the application is scripted (`test/support/fake-desktop.ts`). First what
 * must never happen: a word read while the button is off, a text of the answer in the log, a tab's
 * title read, a speaker shown when no application of this window reads aloud.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, afterEach, before, describe, it } from "node:test";
import { openChannel, type Channel } from "../src/channel";
import type { ChatResult, streamChat } from "../src/chat";
import { CALL_NAMES, LOG_READ_ENDS, formatCallLine, type CallRecord } from "../src/log";
import { READ_ALOUD_PANEL } from "../src/messages";
import { SPEAKER_ICONS, panelHtml } from "../src/page";
import {
  READ_ALOUD_CLICKS,
  parseWebviewMessage,
  type HostMessage,
  type ViewReadAloud,
} from "../src/protocol";
import {
  LONG_WORK_MS,
  MAX_READS_PER_MINUTE,
  MAX_READ_CHARS,
  READ_ALERTS,
  ReadAloud,
  spokenFor,
  spokenText,
  unavailableOf,
  type ReadEvent,
} from "../src/readaloud";
import {
  ChatSession,
  type SessionHost,
  type SessionResolution,
  type SessionWorkspace,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import { ConversationTabs, type SharedHost } from "../src/tabs";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { startStub, type Stub } from "./stub-gateway/stub";
import {
  startFakeDesktop,
  type FakeDesktop,
  type FakeDesktopOptions,
} from "./support/fake-desktop";

const ANSWER = "SECRET-ANSWER: the function `parseOrder` now checks the amount.";
const READING = ["dictation", "table_compute", "read_aloud"];
const PARTS = {
  cspSource: "vscode-resource:",
  nonce: "n0nce",
  scriptUri: "s.js",
  styleUri: "s.css",
};
const running: FakeDesktop[] = [];

afterEach(async () => {
  for (const desktop of running.splice(0)) {
    await desktop.close();
  }
});

async function desktop(options: FakeDesktopOptions): Promise<FakeDesktop> {
  const started = await startFakeDesktop(options);
  running.push(started);
  return started;
}

function opener(to: FakeDesktop): () => Promise<Channel> {
  return () =>
    openChannel({
      places: to.places,
      platform: process.platform,
      extensionVersion: "0.45.0",
      readText: (file) => fs.readFile(file, "utf8").catch(() => undefined),
    });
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

interface Voice {
  reader: ReadAloud;
  views: ViewReadAloud[];
  logs: CallRecord[];
  saved: boolean[];
}

function voice(open: () => Promise<Channel>, on = false): Voice {
  const views: ViewReadAloud[] = [];
  const logs: CallRecord[] = [];
  const saved: boolean[] = [];
  let stored = on;
  const reader = new ReadAloud({
    open,
    changed: (view) => views.push(view),
    log: (record) => logs.push(record),
    clock: () => Date.now(),
    saved: () => stored,
    save: (value) => {
      stored = value;
      saved.push(value);
    },
  });
  return { reader, views, logs, saved };
}

const reads = (app: FakeDesktop) =>
  app.requests.filter((request) => request.verb === "speech.read");

describe("what is read (Lot P8n)", () => {
  it("reads the answer of the tab shown, a long work elsewhere, a failure everywhere", () => {
    const done = { outcome: "complete" as const, text: ANSWER, workedMs: 1_000 };
    assert.deepEqual(spokenFor(done, true), { text: ANSWER });
    assert.equal(spokenFor(done, false), undefined);
    assert.deepEqual(spokenFor({ ...done, workedMs: LONG_WORK_MS }, false), {
      alert: "work_ended",
    });
    // An answer with no words is announced only when it was long.
    assert.equal(spokenFor({ ...done, text: "  " }, true), undefined);
    assert.deepEqual(spokenFor({ ...done, text: "", workedMs: LONG_WORK_MS }, true), {
      alert: "work_ended",
    });
    assert.deepEqual(spokenFor({ ...done, outcome: "failed" }, false), { alert: "work_failed" });
    assert.deepEqual(spokenFor({ ...done, outcome: "failed", lost: true }, true), {
      alert: "connection_lost",
    });
    // What the user stopped says nothing.
    assert.equal(spokenFor({ ...done, outcome: "stopped", workedMs: 99_000 }, true), undefined);
  });

  it("keeps a long text within the contract, at a paragraph's end, a code block closed", () => {
    const paragraph = `${"word ".repeat(1_000).trim()}\n\n`;
    const long = `${paragraph.repeat(5)}\`\`\`ts\n${"const a = 1;\n".repeat(2_000)}\`\`\`\n`;
    const kept = spokenText(long);
    assert.ok(kept.length <= MAX_READ_CHARS);
    const fences = kept.split("\n").filter((line) => line.startsWith("```")).length;
    assert.equal(fences % 2, 0);
    assert.equal(spokenText("  short  "), "short");
  });

  it("names the six alerts of the contract, and why the button is greyed", () => {
    assert.deepEqual(
      [...READ_ALERTS],
      [
        "edit_waiting",
        "command_waiting",
        "question_waiting",
        "work_ended",
        "work_failed",
        "connection_lost",
      ],
    );
    assert.equal(unavailableOf("speech_unavailable"), "voice");
    assert.equal(unavailableOf("licence_required"), "licence");
    assert.equal(unavailableOf("not_offered"), "old");
    assert.equal(unavailableOf("channel_closed"), "closed");
    // Busy, a window of the application, a refused message: nothing for the user to fix.
    for (const code of ["speech_busy", "busy", "window", "invalid_message", "rate_limited"]) {
      assert.equal(unavailableOf(code), undefined);
    }
  });

  it("is asked by two messages of the page, with no field; the speaker has its two icons", () => {
    for (const type of READ_ALOUD_CLICKS) {
      assert.deepEqual(parseWebviewMessage({ type }), { type });
      assert.equal(parseWebviewMessage({ type, text: "x" }), undefined);
    }
    assert.deepEqual(Object.keys(SPEAKER_ICONS), ["speaker", "speakerOff"]);
    assert.ok(panelHtml(PARTS).includes('<div id="speaker-icons" hidden>'));
  });
});

describe("the voice on the application's channel", () => {
  it("shows no speaker when the application does not read aloud, nor reads anything", async () => {
    const app = await desktop({ capabilities: ["dictation", "table_compute"] });
    const { reader, views } = voice(opener(app));
    await reader.probe();
    assert.equal(reader.state.state, "absent");
    await reader.read({ text: ANSWER });
    assert.equal(reads(app).length, 0);
    assert.deepEqual(views, []);
  });

  it("reads nothing while off, then the answer as Markdown once on, on one connection", async () => {
    const app = await desktop({ capabilities: READING, speaks: () => ({ end: "finished" }) });
    const { reader, views, logs, saved } = voice(opener(app));
    await reader.probe();
    assert.equal(reader.state.state, "off");
    assert.equal(reader.state.title, READ_ALOUD_PANEL.off);
    await reader.read({ text: ANSWER });
    assert.equal(reads(app).length, 0);
    await reader.toggle();
    assert.deepEqual(saved, [true]);
    assert.equal(reader.state.state, "on");
    await reader.read({ text: ANSWER });
    assert.deepEqual(reads(app)[0]?.payload, { text: ANSWER, markdown: true });
    // The first progress said the voice started; the end put the button back to on.
    assert.ok(views.some((view) => view.state === "speaking"));
    assert.equal(reader.state.state, "on");
    await reader.read({ alert: "edit_waiting" });
    assert.deepEqual(reads(app)[1]?.payload, { alert: "edit_waiting" });
    // No connection kept between two readings.
    await until(() => app.open() === 0);
    const lines = logs.map((record) => formatCallLine(record, new Date(0))).join("\n");
    assert.match(lines, /call=read_aloud ms=\d+ chars=\d+ end=finished/);
    assert.equal(lines.includes("SECRET"), false);
    assert.equal(lines.includes("parseOrder"), false);
  });

  it("replaces what is read by a newer reading, and stops it at a click", async () => {
    const app = await desktop({ capabilities: READING, speaks: () => undefined });
    const { reader, logs } = voice(opener(app), true);
    const first = reader.read({ text: "first" });
    await until(() => reader.state.state === "speaking");
    const second = reader.read({ alert: "command_waiting" });
    await first;
    await until(() => reads(app).length === 2);
    assert.equal(logs[0]?.end, "replaced");
    assert.equal(reader.state.state, "speaking");
    // The click on the speaker while it speaks stops it, and the button stays on.
    await reader.toggle();
    await second;
    const cancel = app.requests.find((request) => request.verb === "cancel");
    assert.equal(cancel?.payload["request_id"], reads(app)[1]?.id);
    assert.equal(logs[1]?.end, "stopped");
    assert.equal(reader.state.state, "on");
  });

  it("greys the button with the application's reason, and opens the voice settings", async () => {
    const app = await desktop({
      capabilities: [...READING, "show_voice_settings"],
      speaks: () => "speech_unavailable",
    });
    const { reader, saved } = voice(opener(app), true);
    await reader.read({ text: ANSWER });
    assert.deepEqual(reader.state, {
      state: "unavailable",
      title: READ_ALOUD_PANEL.unavailableVoiceSettings,
    });
    await reader.toggle();
    const shown = app.requests.find((request) => request.verb === "app.show");
    assert.deepEqual(shown?.payload, { view: "voice_settings" });
    assert.deepEqual(saved, [false]);
    assert.equal(reader.state.state, "off");
  });

  it("says a licence, a closed application, an old one; busy changes nothing", async () => {
    const licence = await desktop({ capabilities: READING, speaks: () => "licence_required" });
    const one = voice(opener(licence), true);
    await one.reader.read({ text: ANSWER });
    assert.equal(one.reader.state.title, READ_ALOUD_PANEL.unavailable.licence);

    const busy = await desktop({ capabilities: READING, speaks: () => "speech_busy" });
    const two = voice(opener(busy), true);
    await two.reader.read({ text: ANSWER });
    assert.equal(two.reader.state.state, "on");
    assert.equal(two.logs[0]?.end, "speech_busy");

    const old = await desktop({ capabilities: ["dictation"] });
    const three = voice(opener(old), true);
    await three.reader.probe();
    assert.equal(three.reader.state.title, READ_ALOUD_PANEL.unavailable.old);

    const closed = await desktop({ capabilities: READING });
    await closed.close();
    const four = voice(opener(closed), true);
    await four.reader.read({ alert: "work_ended" });
    assert.equal(four.reader.state.title, READ_ALOUD_PANEL.unavailable.closed);
  });

  it("asks at most 30 readings a minute", async () => {
    const app = await desktop({ capabilities: READING, speaks: () => ({ end: "finished" }) });
    const { reader, logs } = voice(opener(app), true);
    for (let index = 0; index <= MAX_READS_PER_MINUTE; index += 1) {
      await reader.read({ alert: "work_ended" });
    }
    assert.equal(reads(app).length, MAX_READS_PER_MINUTE);
    assert.equal(logs.at(-1)?.end, "limit");
  });

  it("logs a reading by its end and its length only", () => {
    assert.ok((CALL_NAMES as readonly string[]).includes("read_aloud"));
    assert.ok((LOG_READ_ENDS as readonly string[]).includes("replaced"));
    assert.equal(
      formatCallLine({ call: "read_aloud", durationMs: 1, end: "SECRET words" }, new Date(0)),
      "1970-01-01T00:00:00.000Z call=read_aloud ms=1 end=other",
    );
  });
});

// --- In the tabs ---------------------------------------------------------------------------------

describe("the speaker in the tabs", () => {
  const folders: string[] = [];
  const panels: ConversationTabs[] = [];

  afterEach(async () => {
    for (const tabs of panels.splice(0)) {
      tabs.stop();
      await tabs.flush();
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
    for (const folder of folders.splice(0)) {
      await fs.rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    }
  });

  async function panel(
    open: () => Promise<Channel>,
    withVoice: boolean,
  ): Promise<{ tabs: ConversationTabs; posted: HostMessage[]; kept: boolean[] }> {
    const folder = await fs.mkdtemp(path.join(os.tmpdir(), "acc-readaloud-"));
    folders.push(folder);
    const store = new FileStore(folder);
    const posted: HostMessage[] = [];
    const kept: boolean[] = [];
    const base: SharedHost = {
      resolve: () => Promise.resolve({ reason: "not_found" } as never),
      confirmDelete: () => Promise.resolve(true),
      log: () => undefined,
      preferredModel: () => undefined,
      rememberModel: () => undefined,
      newId: (now) => newConversationId(now),
      clock: () => Date.now(),
    };
    const tabs = new ConversationTabs({
      base,
      store,
      post: (message) => posted.push(message),
      makeSession: (host) => new ChatSession(host),
      savedTabs: () => undefined,
      saveTabs: () => undefined,
      confirmClose: () => Promise.resolve(true),
      badge: () => undefined,
      openChannel: open,
      ...(withVoice
        ? { readAloud: { saved: () => kept.at(-1) ?? false, save: (on) => kept.push(on) } }
        : {}),
    });
    panels.push(tabs);
    await tabs.receive({ type: "ready" });
    return { tabs, posted, kept };
  }

  const told = (posted: HostMessage[]): ViewReadAloud | undefined =>
    posted.flatMap((message) => (message.type === "readAloud" ? [message.readAloud] : [])).at(-1);

  it("shows the speaker once the application reads aloud, and keeps the user's choice", async () => {
    const app = await desktop({ capabilities: READING, speaks: () => ({ end: "finished" }) });
    const { tabs, posted, kept } = await panel(opener(app), true);
    await until(() => told(posted)?.state === "off");
    await tabs.receive({ type: "readAloudToggle" });
    assert.equal(told(posted)?.state, "on");
    assert.deepEqual(kept, [true]);
    // Escape asks a stop: nothing reads now, and the button stays on.
    await tabs.receive({ type: "readAloudStop" });
    assert.equal(told(posted)?.state, "on");
  });

  it("has no speaker without its option, and asks nothing of the application", async () => {
    const app = await desktop({ capabilities: READING, speaks: () => ({ end: "finished" }) });
    const { tabs, posted } = await panel(opener(app), false);
    await tabs.receive({ type: "readAloudToggle" });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(told(posted), undefined);
    assert.equal(app.connections(), 0);
  });
});

// --- In a session --------------------------------------------------------------------------------

describe("what a session gives to read", () => {
  let parent: string;
  let stub: Stub;
  const sessions: ChatSession[] = [];
  const stores: FileStore[] = [];

  before(async () => {
    parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-readaloud-s-")));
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

  async function start(
    steps: { name: string; args: object }[][],
  ): Promise<{ session: ChatSession; events: ReadEvent[]; project: string }> {
    const project = path.join(parent, `project-${String(sessions.length)}`);
    await fs.mkdir(project, { recursive: true });
    await fs.writeFile(path.join(project, "order.js"), "const amount = 1;\n");
    const store = new FileStore(path.join(parent, `store-${String(sessions.length)}`));
    stores.push(store);
    const workspace: SessionWorkspace = {
      availability: () => "on",
      roots: () => [project],
      fs: nodeWorkspaceFs,
      showProposal: () => Promise.resolve(),
      closeProposal: () => Promise.resolve(),
      applyProposal: () => Promise.resolve("applied"),
    };
    const events: ReadEvent[] = [];
    let now = 1_700_000_000_000;
    const host: SessionHost = {
      store: store as ConversationStore,
      workspace,
      resolve: (): Promise<SessionResolution> =>
        Promise.resolve({ ok: true, options: { baseUrl: stub.url, timeoutSeconds: 10 } }),
      post: () => undefined,
      confirmDelete: () => Promise.resolve(true),
      log: () => undefined,
      preferredModel: () => undefined,
      rememberModel: () => undefined,
      newId: (at) => newConversationId(at),
      clock: () => (now += 1_000),
      readAloud: (event) => events.push(event),
    };
    let at = 0;
    const send = ((_options, _body, handlers): Promise<ChatResult> => {
      handlers.onFirstEvent();
      const calls = steps[at++];
      if (calls === undefined || calls.length === 0) {
        handlers.onText(ANSWER);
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
    const session = new ChatSession(host, { answerUpdateMs: 5, saveEveryMs: 20, send });
    sessions.push(session);
    await session.receive({ type: "ready" });
    await session.receive({ type: "selectModel", model: "cabinet-chat" });
    return { session, events, project };
  }

  it("gives the answer's text and how long it worked, at its end", async () => {
    const { session, events } = await start([[]]);
    await session.receive({ type: "send", text: "check the amount" });
    await until(() => events.length === 1);
    const event = events[0];
    assert.ok(event !== undefined && "end" in event);
    assert.equal(event.end.outcome, "complete");
    assert.equal(event.end.text, ANSWER);
    assert.equal(event.end.lost, false);
    assert.ok(event.end.workedMs > 0);
  });

  it("says that an edit waits for the user", async () => {
    const edit = {
      name: "propose_edit",
      args: { path: "order.js", old_text: "amount = 1", new_text: "amount = 2" },
    };
    const { session, events } = await start([[edit], []]);
    void session.receive({ type: "send", text: "change the amount" });
    await until(() => events.some((event) => "alert" in event));
    assert.deepEqual(events[0], { alert: "edit_waiting" });
    session.stop();
  });
});
