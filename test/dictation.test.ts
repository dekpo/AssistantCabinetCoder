/**
 * Lot P6b (D-081): the window's one dictation over a scripted desktop application: start, finish,
 * drop, the limit, every refusal, a silence; then in the tabs: where the text goes when the tab or
 * the panel was left, and the command; and that no text, secret or address reaches the log.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, afterEach, describe, it } from "node:test";
import { ChannelError, openChannel, type Channel } from "../src/channel";
import { Dictation, afterDraft, dictatedText } from "../src/dictation";
import { formatCallLine, type CallRecord } from "../src/log";
import { DICTATION_PANEL, describeDictation } from "../src/messages";
import {
  DICTATION_CLICKS,
  FOCUS_CHANGES,
  parseWebviewMessage,
  type HostMessage,
  type ViewDictation,
} from "../src/protocol";
import { ChatSession } from "../src/session";
import { FileStore, newConversationId } from "../src/store";
import { ConversationTabs, type SharedHost } from "../src/tabs";
import { closeAgents } from "../src/transport";
import {
  startFakeDesktop,
  type FakeDesktop,
  type FakeDesktopOptions,
} from "./support/fake-desktop";

const SPOKEN = "SECRET-SPOKEN open src/userStore.ts";
const running: FakeDesktop[] = [];
const panels: { tabs: ConversationTabs; store: FileStore; folder: string }[] = [];

after(() => closeAgents());
afterEach(async () => {
  for (const desktop of running.splice(0)) {
    await desktop.close();
  }
  for (const { tabs, store, folder } of panels.splice(0)) {
    tabs.stop();
    // The sessions' first reads and last saves end before the folder goes.
    await new Promise((resolve) => setTimeout(resolve, 50));
    await store.idle();
    await fs.rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});

async function desktop(options: FakeDesktopOptions = {}): Promise<FakeDesktop> {
  const started = await startFakeDesktop(options);
  running.push(started);
  return started;
}

function opener(to: FakeDesktop): () => Promise<Channel> {
  return () =>
    openChannel({
      places: to.places,
      platform: process.platform,
      extensionVersion: "0.29.0",
      readText: async (file) => fs.readFile(file, "utf8").catch(() => undefined),
    });
}

async function until(condition: () => boolean, what: string): Promise<void> {
  const limit = Date.now() + 5_000;
  while (!condition()) {
    assert.ok(Date.now() < limit, what);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

interface Played {
  dictation: Dictation;
  views: ViewDictation[];
  texts: string[];
  lines: string[];
}

function play(
  open: () => Promise<Channel>,
  times: { silenceMs?: number; writingMs?: number } = {},
): Played {
  const views: ViewDictation[] = [];
  const texts: string[] = [];
  const lines: string[] = [];
  const dictation = new Dictation({
    open,
    changed: (view) => views.push(view),
    deliver: (text) => {
      texts.push(text);
      return undefined;
    },
    log: (record: CallRecord) => lines.push(formatCallLine(record, new Date(0))),
    clock: () => Date.now(),
    system: "windows",
    ...times,
  });
  return { dictation, views, texts, lines };
}

const phases = (played: Played): string[] => [...new Set(played.views.map((view) => view.phase))];

describe("a dictation (Lot P6b)", () => {
  it("listens, shows the seconds and the loudness, writes out and gives the text once", async () => {
    const app = await desktop({ text: ` ${SPOKEN}\n ` });
    const played = play(opener(app));
    const over = played.dictation.start();
    await until(() => played.dictation.state.level === 37, "progress");
    assert.deepEqual(played.dictation.state, {
      phase: "listening",
      seconds: 2,
      left: 118,
      level: 37,
    });
    // A second start while one runs changes nothing.
    await played.dictation.start();
    played.dictation.finish();
    await over;
    assert.deepEqual(phases(played), ["starting", "listening", "writing", "off"]);
    assert.deepEqual(played.texts, [SPOKEN]);
    assert.deepEqual(played.dictation.state, { phase: "off" });
    assert.deepEqual(
      app.requests.map((request) => request.verb),
      ["hello", "speech.start", "speech.stop"],
    );
    assert.deepEqual(app.requests[1]?.payload, { purpose: "dictation", target: "question" });
    await until(() => app.open() === 0, "the connection is closed");
  });

  it("dropped, gives no text, tells the application and closes", async () => {
    const app = await desktop();
    const played = play(opener(app));
    const over = played.dictation.start();
    await until(() => played.dictation.state.phase === "listening", "listening");
    played.dictation.cancel();
    await over;
    assert.deepEqual(played.texts, []);
    assert.deepEqual(played.dictation.state, { phase: "off" });
    await until(() => app.requests.some((request) => request.verb === "cancel"), "cancel");
    assert.deepEqual(app.requests.at(-1)?.payload, { request_id: "r2" });
    await until(() => app.open() === 0, "closed");
    assert.match(played.lines[0] ?? "", /call=dictation .*end=cancelled$/);
  });

  it("stopped while the application is being opened, never listens", async () => {
    const app = await desktop();
    const played = play(opener(app));
    const over = played.dictation.start();
    played.dictation.finish();
    await over;
    assert.ok(!app.requests.some((request) => request.verb === "speech.start"));
    await until(() => app.open() === 0, "closed");
  });

  it("at the application's limit, keeps the text and says that it was cut", async () => {
    const app = await desktop({ endsWith: { end: "limit", text: "the start", audio_ms: 120000 } });
    const played = play(opener(app));
    await played.dictation.start();
    assert.deepEqual(played.texts, ["the start"]);
    assert.equal(played.dictation.state.note, DICTATION_PANEL.dictationLimit);
    assert.match(played.lines[0] ?? "", /audio_ms=120000 end=limit$/);
  });

  it("says each refusal, and tries nothing again by itself", async () => {
    const atStart = [
      "busy",
      "speech_busy",
      "speech_unavailable",
      "language_not_supported",
      "licence_required",
      "not_supported",
      "something_new",
    ];
    const cases: [FakeDesktopOptions, string][] = [
      [{ helloCode: "invalid_message" }, "channel_old"],
      [{ capabilities: ["table_compute"] }, "not_offered"],
      [{ closeAt: "listening" }, "channel_lost"],
      [{ endsWith: { end: "window", audio_ms: 900 } }, "window"],
      [{ endsWith: { end: "failed", code: "speech_not_heard" } }, "speech_not_heard"],
      [{ endsWith: { end: "failed", code: "speech_no_microphone" } }, "speech_no_microphone"],
      [{ endsWith: { end: "stopped", text: "  " } }, "speech_not_heard"],
      [{ endsWith: { end: "something_new" } }, "internal_error"],
      ...atStart.map((code): [FakeDesktopOptions, string] => [{ startCode: code }, code]),
    ];
    for (const [options, code] of cases) {
      const app = await desktop(options);
      const played = play(opener(app));
      await played.dictation.start();
      assert.deepEqual(played.texts, [], code);
      const expected = { phase: "off", note: describeDictation(code) };
      assert.deepEqual(played.dictation.state, expected, code);
      assert.equal(app.connections(), 1, code);
      assert.equal(played.lines.length, 1, code);
      await until(() => app.open() === 0, `closed after ${code}`);
    }
  });

  it("ends when the application goes silent, while it listens and while it writes", async () => {
    const app = await desktop({ silentAfterStart: true });
    const listening = play(opener(app), { silenceMs: 60 });
    await listening.dictation.start();
    assert.equal(listening.dictation.state.note, describeDictation("channel_silent"));

    const writing = play(opener(app), { writingMs: 60 });
    const over = writing.dictation.start();
    await until(() => writing.dictation.state.phase === "listening", "listening");
    writing.dictation.finish();
    assert.equal(writing.dictation.state.phase, "writing");
    await over;
    assert.equal(writing.dictation.state.note, describeDictation("channel_silent"));
    assert.deepEqual(writing.texts, []);
  });

  it("writes no word, secret or address in the log or in what the page is told", async () => {
    const app = await desktop({ text: SPOKEN });
    const played = play(opener(app));
    const over = played.dictation.start();
    await until(() => played.dictation.state.phase === "listening", "listening");
    played.dictation.finish();
    await over;
    const broken = play(() => Promise.reject(new Error(`SECRET ${app.secret}`)));
    await broken.dictation.start();
    const everything = [
      ...played.lines,
      ...broken.lines,
      JSON.stringify([played.views, broken.views]),
    ].join("\n");
    assert.match(everything, /call=dictation ms=\d+ audio_ms=2000 end=stopped/);
    for (const secret of ["SECRET", app.secret, "pipe", "userStore", path.basename(app.folder)]) {
      assert.equal(everything.includes(secret), false);
    }
    assert.equal(
      formatCallLine({ call: "dictation", durationMs: 1, end: "SECRET words" }, new Date(0)),
      "1970-01-01T00:00:00.000Z call=dictation ms=1 end=other",
    );
  });

  it("cleans the text and sets it apart from a draft", () => {
    assert.equal(dictatedText(` a${String.fromCharCode(0x200b)}b \n c `), "ab c");
    assert.equal(dictatedText(5), "");
    assert.equal(afterDraft("", "x"), "x");
    assert.equal(afterDraft("a", "x"), "a x");
    assert.equal(afterDraft("a\n", "x"), "a\nx");
  });

  it("is asked by three messages of the page, with no field", () => {
    for (const type of DICTATION_CLICKS) {
      assert.deepEqual(parseWebviewMessage({ type }), { type });
      assert.equal(parseWebviewMessage({ type, text: "x" }), undefined);
    }
  });
});

describe("the dictation in the tabs (Lot P6b)", () => {
  interface Panel {
    tabs: ConversationTabs;
    posted: HostMessage[];
    last(type: string): Record<string, unknown> | undefined;
    /** The last word on the dictation the page received. */
    told(): ViewDictation | undefined;
    drafts(): (string | undefined)[];
    firstTab(): string | undefined;
    revealed(): number;
    focus: boolean[];
  }

  async function panel(open: () => Promise<Channel>): Promise<Panel> {
    const folder = await fs.mkdtemp(path.join(os.tmpdir(), "acc-dictation-"));
    const store = new FileStore(folder);
    const posted: HostMessage[] = [];
    let reveals = 0;
    const focus: boolean[] = [];
    const base: SharedHost = {
      resolve: () => Promise.resolve({ reason: "not_found" } as never),
      confirmDelete: () => Promise.resolve(true),
      log: () => undefined,
      preferredModel: () => undefined,
      rememberModel: () => undefined,
      newId: (now) => newConversationId(now),
      clock: () => Date.now(),
      revealView: () => {
        reveals += 1;
      },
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
      focused: (has) => focus.push(has),
    });
    panels.push({ tabs, store, folder });
    const last = (type: string): Record<string, unknown> | undefined =>
      posted.filter((message) => message.type === type).at(-1) as
        Record<string, unknown> | undefined;
    return {
      tabs,
      posted,
      last,
      told: () => last("dictation")?.["dictation"] as ViewDictation | undefined,
      drafts: () =>
        posted.flatMap((message) => (message.type === "state" ? [message.state.draft] : [])),
      firstTab: () => (last("tabs")?.["tabs"] as { tab: string }[] | undefined)?.[0]?.tab,
      revealed: () => reveals,
      focus,
    };
  }

  async function listening(shown: Panel): Promise<void> {
    await shown.tabs.receive({ type: "dictateStart" });
    await until(() => shown.told()?.phase === "listening", "listening");
  }

  it("puts the text in the composer shown and sends nothing", async () => {
    const shown = await panel(opener(await desktop({ text: "two words" })));
    await shown.tabs.receive({ type: "ready" });
    await listening(shown);
    await shown.tabs.receive({ type: "dictateStop" });
    await until(() => shown.told()?.phase === "off", "off");
    assert.deepEqual(shown.last("dictated"), { type: "dictated", text: "two words" });
    assert.deepEqual(shown.tabs.session.conversation.turns, []);
  });

  it("hidden, the panel stops listening and the text waits in the draft", async () => {
    const app = await desktop({ text: "kept" });
    const shown = await panel(opener(app));
    await shown.tabs.receive({ type: "ready" });
    await shown.tabs.receive({ type: "draft", text: "before" });
    await listening(shown);
    shown.tabs.viewHidden();
    await until(() => app.open() === 0, "the dictation is over");
    assert.equal(shown.last("dictated"), undefined);
    await shown.tabs.receive({ type: "ready" });
    assert.ok(shown.drafts().includes("before kept"));
    assert.deepEqual(shown.told(), { phase: "off" });
  });

  it("left for another tab, gives its text to the tab it began in, and says so once", async () => {
    const shown = await panel(opener(await desktop({ text: "for the first" })));
    await shown.tabs.receive({ type: "ready" });
    const first = shown.tabs.session;
    // A tab with a text is not empty: New opens another one.
    await shown.tabs.receive({ type: "draft", text: "first" });
    await listening(shown);
    await shown.tabs.receive({ type: "newConversation" });
    assert.notEqual(shown.tabs.session, first);
    await until(() => shown.told()?.phase === "off", "off");
    assert.match(shown.told()?.note ?? "", /in the message box of the other tab/);
    assert.equal(shown.last("dictated"), undefined);
    await shown.tabs.receive({ type: "selectTab", tab: shown.firstTab() });
    assert.equal(shown.tabs.session, first);
    assert.ok(shown.drafts().includes("first for the first"));
    assert.deepEqual(shown.told(), { phase: "off" });
  });

  it("is dropped with the tab it began in", async () => {
    const app = await desktop();
    const shown = await panel(opener(app));
    await shown.tabs.receive({ type: "ready" });
    await listening(shown);
    await shown.tabs.receive({ type: "closeTab", tab: shown.firstTab() });
    await until(() => app.requests.some((request) => request.verb === "cancel"), "cancel");
    assert.equal(shown.last("dictated"), undefined);
  });

  it("by its command, shows the panel first, then starts, and the same command finishes", async () => {
    const shown = await panel(opener(await desktop({ text: "by the key" })));
    await shown.tabs.start();
    shown.tabs.dictate();
    assert.equal(shown.revealed(), 1);
    assert.equal(shown.told(), undefined);
    await shown.tabs.receive({ type: "ready" });
    await until(() => shown.told()?.phase === "listening", "listening");
    shown.tabs.dictate();
    await until(() => shown.told()?.phase === "off", "off");
    assert.deepEqual(shown.last("dictated"), { type: "dictated", text: "by the key" });
  });

  it("tells the editor when the panel gets and loses the keyboard, for its key", async () => {
    const shown = await panel(() => Promise.reject(new ChannelError("channel_closed")));
    for (const type of FOCUS_CHANGES) {
      assert.equal(parseWebviewMessage({ type, on: 1 }), undefined);
      await shown.tabs.receive({ type });
    }
    await shown.tabs.receive({ type: "panelFocus" });
    shown.tabs.viewHidden();
    assert.deepEqual(shown.focus, [true, false, true, false]);
  });

  it("says why when the application is closed", async () => {
    const shown = await panel(() => Promise.reject(new ChannelError("channel_closed")));
    await shown.tabs.receive({ type: "ready" });
    await shown.tabs.receive({ type: "dictateStart" });
    await until(() => shown.told()?.phase === "off", "off");
    assert.match(shown.told()?.note ?? "", /does not answer\. Open it on this computer/);
  });
});
