/**
 * Lot P4e (D-069): the conversation tabs. The pure rules of `tabs` (the saved list, the place of
 * the tab shown after a close, whose turn comes next), the strip's messages of `protocol`, the
 * user's title, the log line, and the coordinator over real sessions, one store and the stub:
 * New, select, close, History, the title, the list kept and put back, one tab working at a time,
 * a working tab closed, a change that waits in a tab not shown, a fork in a tab, the ceiling.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { MAX_TITLE_CHARS, userTitle } from "../src/conversation";
import { CALL_NAMES, formatCallLine, type CallRecord } from "../src/log";
import { COMPOSER_PANEL, PANEL, TABS_PANEL } from "../src/messages";
import type { EditDecision, EditProposal } from "../src/tools";
import {
  parseTabMessage,
  parseWebviewMessage,
  type HostMessage,
  type ViewState,
} from "../src/protocol";
import {
  ChatSession,
  type SessionHost,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import {
  ConversationTabs,
  MAX_TABS,
  activeAfterClose,
  nextInLine,
  parseSavedTabs,
  savedTabsOf,
  type SavedTabs,
  type SharedHost,
} from "../src/tabs";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { startStub, type ChatEvent, type Stub } from "./stub-gateway/stub";

const A = "lx1abc-0000000a";
const B = "lx1abc-0000000b";
const C = "lx1abc-0000000c";

describe("the saved list of tabs (Lot P4e)", () => {
  const known = new Set([A, B, C]);

  it("keeps a list of the right shape, in order, with the tab shown", () => {
    assert.deepEqual(parseSavedTabs({ tabs: [A, B, C], active: 1 }, known), {
      tabs: [A, B, C],
      active: 1,
    });
  });

  it("drops what has no file, what is named twice and what is not an id", () => {
    assert.deepEqual(
      parseSavedTabs({ tabs: [A, "lx1abc-0000000d", A, "../x", 5, C], active: 5 }, known),
      { tabs: [A, C], active: 1 },
    );
  });

  it("shows the next kept tab when the one shown has no file, else the one before", () => {
    assert.deepEqual(parseSavedTabs({ tabs: [A, "lx1abc-0000000d", C], active: 1 }, known), {
      tabs: [A, C],
      active: 1,
    });
    assert.deepEqual(parseSavedTabs({ tabs: [A, B, "lx1abc-0000000d"], active: 2 }, known), {
      tabs: [A, B],
      active: 1,
    });
  });

  it("refuses any other shape, and a list with nothing left", () => {
    for (const value of [
      undefined,
      null,
      "x",
      [A],
      { tabs: [A] },
      { tabs: [A], active: 0, title: "secret" },
      { tabs: A, active: 0 },
      { tabs: [A], active: 1 },
      { tabs: [A], active: -1 },
      { tabs: [A], active: 0.5 },
      { tabs: new Array(MAX_TABS + 1).fill(A), active: 0 },
      { tabs: ["lx1abc-0000000d"], active: 0 },
    ]) {
      assert.equal(parseSavedTabs(value, known), undefined, JSON.stringify(value));
    }
  });

  it("saves only the tabs whose conversation has a file, and where the one shown is", () => {
    assert.deepEqual(savedTabsOf([A, undefined, B], 0), { tabs: [A, B], active: 0 });
    assert.deepEqual(savedTabsOf([A, undefined, B], 1), { tabs: [A, B], active: 1 });
    assert.deepEqual(savedTabsOf([A, B, undefined], 2), { tabs: [A, B], active: 1 });
    assert.deepEqual(savedTabsOf([undefined], 0), { tabs: [], active: 0 });
  });

  it("shows the right neighbour of a closed tab shown, else the left one", () => {
    assert.equal(activeAfterClose(3, 1, 1), 1);
    assert.equal(activeAfterClose(3, 2, 2), 1);
    assert.equal(activeAfterClose(3, 2, 0), 1);
    assert.equal(activeAfterClose(3, 0, 2), 0);
    assert.equal(activeAfterClose(1, 0, 0), 0);
  });

  it("gives the turn to the message that waited longest", () => {
    assert.equal(nextInLine([]), undefined);
    assert.deepEqual(
      nextInLine([
        { name: "x", since: 30 },
        { name: "y", since: 10 },
        { name: "z", since: 20 },
      ]),
      { name: "y", since: 10 },
    );
  });
});

describe("the strip's messages and the user's title (Lot P4e)", () => {
  it("reads exactly the three tab messages", () => {
    assert.deepEqual(parseTabMessage({ type: "selectTab", tab: "t2" }), {
      type: "selectTab",
      tab: "t2",
    });
    assert.deepEqual(parseTabMessage({ type: "closeTab", tab: "t10" }), {
      type: "closeTab",
      tab: "t10",
    });
    assert.deepEqual(parseTabMessage({ type: "retitleTab", tab: "t1", title: "Plan" }), {
      type: "retitleTab",
      tab: "t1",
      title: "Plan",
    });
    for (const value of [
      { type: "selectTab" },
      { type: "selectTab", tab: "t0" },
      { type: "selectTab", tab: "x1" },
      { type: "selectTab", tab: "t1", extra: 1 },
      { type: "retitleTab", tab: "t1", title: "" },
      { type: "retitleTab", tab: "t1", title: "   " },
      { type: "retitleTab", tab: "t1", title: "two\nlines" },
      { type: "retitleTab", tab: "t1", title: "x".repeat(MAX_TITLE_CHARS + 1) },
      { type: "renameTab", tab: "t1", title: "x" },
      { type: "send", text: "hello" },
    ]) {
      assert.equal(parseTabMessage(value), undefined, JSON.stringify(value));
    }
    // The tab messages are the coordinator's: a session never reads them.
    assert.equal(parseWebviewMessage({ type: "selectTab", tab: "t2" }), undefined);
  });

  it("folds a title on one line and keeps 1 to 80 characters", () => {
    assert.equal(userTitle("  My   plan  "), "My plan");
    assert.equal(userTitle("   "), undefined);
    assert.equal(userTitle("x".repeat(MAX_TITLE_CHARS)), "x".repeat(MAX_TITLE_CHARS));
    assert.equal(userTitle("x".repeat(MAX_TITLE_CHARS + 1)), undefined);
  });

  it("logs a tab action with its word and the count, never a name", () => {
    assert.ok((CALL_NAMES as readonly string[]).includes("tab"));
    const line = formatCallLine(
      { call: "tab", durationMs: 0, action: "retitle", tabs: 3 },
      new Date(0),
    );
    assert.equal(line, "1970-01-01T00:00:00.000Z call=tab ms=0 tabs=3 action=retitle");
    const odd = formatCallLine({ call: "tab", durationMs: 0, action: "My plan" }, new Date(0));
    assert.equal(odd.includes("plan"), false);
    // A checkpoint's action word stays the rewind's.
    const rewind = formatCallLine({ call: "rewind", durationMs: 0, action: "fork" }, new Date(0));
    assert.ok(rewind.endsWith("action=fork"));
    assert.equal(
      formatCallLine({ call: "rewind", durationMs: 0, action: "close" }, new Date(0)).includes(
        "action",
      ),
      false,
    );
  });
});

// --- The coordinator over real sessions ----------------------------------------------------------

let parent: string;
let stub: Stub;
const events: ChatEvent[] = [];
const stores: FileStore[] = [];
const all: ChatSession[] = [];

before(async () => {
  parent = await fs.mkdtemp(path.join(os.tmpdir(), "acc-tabs-"));
  stub = await startStub({
    longChunkMs: 20,
    longChunks: 400,
    loopStepMs: 30,
    onChat: (event) => events.push(event),
  });
});

after(async () => {
  await Promise.all(all.map((session) => session.flush()));
  await Promise.all(stores.map((store) => store.idle()));
  await stub.close();
  closeAgents();
  await fs.rm(parent, { recursive: true, force: true });
});

class FakeWorkspace implements SessionWorkspace {
  readonly shown: EditProposal[] = [];
  readonly fs = nodeWorkspaceFs;
  constructor(private readonly root: string) {}

  availability(): ToolsAvailability {
    return "on";
  }

  roots(): string[] {
    return [this.root];
  }

  showProposal(proposal: EditProposal): Promise<void> {
    this.shown.push(proposal);
    return Promise.resolve();
  }

  closeProposal(): Promise<void> {
    return Promise.resolve();
  }

  async applyProposal(proposal: EditProposal): Promise<EditDecision> {
    await fs.writeFile(proposal.absolute, proposal.after);
    return "applied";
  }
}

interface Panel {
  tabs: ConversationTabs;
  posted: HostMessage[];
  logs: CallRecord[];
  notices: string[];
  badges: [number, string | undefined][];
  saved: { value: unknown };
  answers: { close: boolean; remove: boolean };
  store: FileStore;
  loads: string[];
  workspace: FakeWorkspace | undefined;
}

let counter = 0;

async function panel(
  options: { root?: string; saved?: unknown; agent?: boolean } = {},
): Promise<Panel> {
  counter += 1;
  const root = options.root ?? path.join(parent, `store-${counter}`);
  const store = new FileStore(root);
  stores.push(store);
  const loads: string[] = [];
  // The store as the adapter gives it, counting the conversations it loads.
  const counted: ConversationStore = {
    list: () => store.list(),
    load: (id) => {
      loads.push(id);
      return store.load(id);
    },
    save: (conversation) => store.save(conversation),
    remove: (id) => store.remove(id),
    saveImage: (id, name, bytes) => store.saveImage(id, name, bytes),
    loadImage: (id, name) => store.loadImage(id, name),
    saveCheckpoints: (id, edits) => store.saveCheckpoints(id, edits),
    loadCheckpoints: (id) => store.loadCheckpoints(id),
  };
  let workspace: FakeWorkspace | undefined;
  if (options.agent === true) {
    const project = path.join(parent, `project-${counter}`);
    await fs.mkdir(path.join(project, "src"), { recursive: true });
    await fs.writeFile(path.join(project, "src", "main.py"), "def add(a, b):\n    return a + b\n");
    workspace = new FakeWorkspace(project);
  }
  const logs: CallRecord[] = [];
  const notices: string[] = [];
  const posted: HostMessage[] = [];
  const badges: [number, string | undefined][] = [];
  const saved = { value: options.saved };
  const answers = { close: true, remove: true };
  let now = 1_700_000_000_000;
  let preferred: string | undefined = options.agent === true ? "cabinet-chat" : undefined;
  const resolution: SessionResolution = {
    ok: true,
    options: { baseUrl: stub.url, timeoutSeconds: 10 },
  };
  const base: SharedHost = {
    resolve: () => Promise.resolve(resolution),
    confirmDelete: () => Promise.resolve(answers.remove),
    log: (record) => logs.push(record),
    preferredModel: () => preferred,
    rememberModel: (model) => {
      preferred = model;
    },
    newId: (at) => newConversationId(at),
    clock: () => (now += 1),
    notify: (_kind, text) => notices.push(text),
    ...(workspace === undefined ? {} : { workspace }),
  };
  const tabs = new ConversationTabs({
    base,
    store: counted,
    post: (message) => posted.push(message),
    makeSession: (host: SessionHost) => {
      const session = new ChatSession(host, { answerUpdateMs: 5, saveEveryMs: 20 });
      all.push(session);
      return session;
    },
    savedTabs: () => saved.value,
    saveTabs: (list: SavedTabs) => {
      saved.value = list;
    },
    confirmClose: () => Promise.resolve(answers.close),
    badge: (count, tooltip) => badges.push([count, tooltip]),
  });
  await tabs.receive({ type: "ready" });
  return { tabs, posted, logs, notices, badges, saved, answers, store, loads, workspace };
}

function lastState(page: Panel): ViewState {
  const states = page.posted.filter((message) => message.type === "state");
  const last = states[states.length - 1];
  assert.ok(last !== undefined && last.type === "state", "a state was posted");
  return last.state;
}

function lastTabs(page: Panel): Extract<HostMessage, { type: "tabs" }> {
  const strips = page.posted.filter((message) => message.type === "tabs");
  const last = strips[strips.length - 1];
  assert.ok(last !== undefined && last.type === "tabs", "a strip was posted");
  return last;
}

function keyAt(page: Panel, index: number): string {
  const tab = lastTabs(page).tabs[index];
  assert.ok(tab !== undefined, `tab ${String(index)}`);
  return tab.tab;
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

function chatsSince(mark: number): ChatEvent[] {
  return events.slice(mark).filter((event) => event.phase === "start");
}

async function say(page: Panel, text: string): Promise<void> {
  await page.tabs.receive({ type: "send", text });
  await page.tabs.flush();
}

describe("the conversation tabs (Lot P4e)", () => {
  it("starts with one tab on the newest conversation, as the panel always did", async () => {
    const first = await panel();
    await say(first, "[stub:markup] older");
    await first.tabs.receive({ type: "newConversation" });
    await say(first, "[stub:markup] newest");
    await first.store.idle();
    const again = await panel({ root: path.join(parent, `store-${counter}`) });
    const strip = lastTabs(again);
    assert.equal(strip.tabs.length, 1);
    assert.equal(lastState(again).history.length, 2);
    assert.equal(again.tabs.session.conversation.title, "[stub:markup] newest");
  });

  it("opens a new tab with New and keeps the earlier conversation in its own", async () => {
    const page = await panel();
    await say(page, "[stub:markup] first");
    const firstId = page.tabs.session.conversation.id;
    await page.tabs.receive({ type: "newConversation" });
    const strip = lastTabs(page);
    assert.equal(strip.tabs.length, 2);
    assert.equal(strip.active, strip.tabs[1]?.tab);
    assert.deepEqual(
      strip.tabs.map((tab) => tab.title),
      ["[stub:markup] first", ""],
    );
    assert.equal(lastState(page).turns.length, 0, "the new tab is drawn empty");
    assert.equal(lastState(page).draft, "");
    assert.equal(page.tabs.sessions[0]?.conversation.id, firstId);
    // New on a tab that holds nothing yet keeps it: no empty tab is doubled.
    await page.tabs.receive({ type: "newConversation" });
    assert.equal(lastTabs(page).tabs.length, 2);
    assert.ok(page.logs.some((record) => record.call === "tab" && record.action === "new"));
  });

  it("shows a tab whole when selected, and only the tab shown reaches the page", async () => {
    const page = await panel();
    await say(page, "[stub:markup] alpha");
    await page.tabs.receive({ type: "newConversation" });
    await say(page, "[stub:markup] beta");
    const first = keyAt(page, 0);
    const mark = page.posted.length;
    await page.tabs.receive({ type: "selectTab", tab: first });
    const after = page.posted.slice(mark).map((message) => message.type);
    // The strip first (the page resets what is the tab's), then the labels and the state.
    assert.deepEqual(after.slice(0, 3), ["tabs", "labels", "state"]);
    assert.equal(lastState(page).turns[0]?.role, "user");
    assert.equal(page.tabs.session.conversation.title, "[stub:markup] alpha");
    // The other tab's session posts nothing to the page.
    const before = page.posted.length;
    page.tabs.sessions[1]?.toolsChanged();
    assert.equal(page.posted.length, before);
  });

  it("closes a tab, keeps its conversation in History, and replaces the last one", async () => {
    const page = await panel();
    await say(page, "[stub:markup] keep me");
    const id = page.tabs.session.conversation.id;
    await page.tabs.receive({ type: "newConversation" });
    await page.tabs.receive({ type: "closeTab", tab: keyAt(page, 0) });
    assert.equal(lastTabs(page).tabs.length, 1);
    assert.ok(lastState(page).history.some((entry) => entry.id === id));
    await page.tabs.receive({ type: "closeTab", tab: keyAt(page, 0) });
    const strip = lastTabs(page);
    assert.equal(strip.tabs.length, 1, "the last tab closed leaves a new one");
    assert.equal(strip.tabs[0]?.title, "");
    assert.ok((await page.store.list()).some((entry) => entry.id === id));
  });

  it("opens a conversation of History in a tab, or shows the tab that holds it", async () => {
    const page = await panel();
    await say(page, "[stub:markup] one");
    const one = page.tabs.session.conversation.id;
    await page.tabs.receive({ type: "newConversation" });
    await say(page, "[stub:markup] two");
    await page.tabs.receive({ type: "closeTab", tab: keyAt(page, 0) });
    assert.equal(lastTabs(page).tabs.length, 1);
    // Not open: a new tab right after the one shown.
    await page.tabs.receive({ type: "openConversation", id: one });
    let strip = lastTabs(page);
    assert.equal(strip.tabs.length, 2);
    assert.equal(strip.active, strip.tabs[1]?.tab);
    assert.equal(page.tabs.session.conversation.id, one);
    assert.ok(strip.open.includes(one));
    // Open already: shown, never twice.
    await page.tabs.receive({ type: "selectTab", tab: keyAt(page, 0) });
    await page.tabs.receive({ type: "openConversation", id: one });
    strip = lastTabs(page);
    assert.equal(strip.tabs.length, 2);
    assert.equal(strip.active, strip.tabs[1]?.tab);
    // An empty tab takes the conversation in its place.
    await page.tabs.receive({ type: "newConversation" });
    await page.tabs.receive({ type: "closeTab", tab: keyAt(page, 1) });
    const two = page.tabs.sessions[0]?.conversation.id;
    assert.ok(two !== undefined);
    await page.tabs.receive({ type: "closeTab", tab: keyAt(page, 0) });
    assert.equal(lastTabs(page).tabs.length, 1);
    await page.tabs.receive({ type: "openConversation", id: two });
    assert.equal(lastTabs(page).tabs.length, 1);
    assert.equal(page.tabs.session.conversation.id, two);
  });

  it("gives a conversation the user's title, in the tab and in History", async () => {
    const page = await panel();
    await say(page, "[stub:markup] first words");
    const tab = keyAt(page, 0);
    await page.tabs.receive({ type: "retitleTab", tab, title: "  Release   notes " });
    await page.tabs.flush();
    assert.equal(lastTabs(page).tabs[0]?.title, "Release notes");
    assert.equal(lastState(page).history[0]?.title, "Release notes");
    await page.store.idle();
    assert.equal((await page.store.list())[0]?.title, "Release notes");
    assert.ok(page.logs.some((record) => record.call === "tab" && record.action === "retitle"));
    // A refused message changes nothing.
    await page.tabs.receive({ type: "retitleTab", tab, title: "a\nb" });
    assert.equal(lastTabs(page).tabs[0]?.title, "Release notes");
    // The title of a new tab stays once its first message is sent.
    await page.tabs.receive({ type: "newConversation" });
    await page.tabs.receive({ type: "retitleTab", tab: keyAt(page, 1), title: "Mine" });
    await say(page, "[stub:markup] not the title");
    assert.equal(page.tabs.session.conversation.title, "Mine");
    // Nothing of a title reaches the log.
    assert.equal(JSON.stringify(page.logs).includes("Release"), false);
  });

  it("keeps the open tabs, their order and the one shown, and puts them back lazily", async () => {
    const page = await panel();
    await say(page, "[stub:markup] one");
    await page.tabs.receive({ type: "newConversation" });
    await say(page, "[stub:markup] two");
    await page.tabs.receive({ type: "newConversation" });
    await say(page, "[stub:markup] three");
    await page.tabs.receive({ type: "retitleTab", tab: keyAt(page, 1), title: "Second" });
    await page.tabs.receive({ type: "selectTab", tab: keyAt(page, 1) });
    // A new empty tab is not kept: it has no file.
    await page.tabs.receive({ type: "newConversation" });
    await page.tabs.receive({ type: "selectTab", tab: keyAt(page, 1) });
    await page.tabs.flush();
    await page.store.idle();
    const ids = page.tabs.sessions.slice(0, 3).map((session) => session.conversation.id);
    assert.deepEqual(page.saved.value, { tabs: ids, active: 1 });
    // The window reloads: the same list, the same store.
    const again = await panel({
      root: path.join(parent, `store-${counter}`),
      saved: page.saved.value,
    });
    const strip = lastTabs(again);
    assert.deepEqual(
      strip.tabs.map((tab) => tab.title),
      ["[stub:markup] one", "Second", "[stub:markup] three"],
    );
    assert.equal(strip.active, strip.tabs[1]?.tab);
    assert.equal(again.tabs.session.conversation.id, ids[1]);
    // Only the tab shown was loaded; the others load when first shown.
    assert.deepEqual(again.loads, [ids[1]]);
    await again.tabs.receive({ type: "selectTab", tab: keyAt(again, 2) });
    assert.deepEqual(again.loads, [ids[1], ids[2]]);
    assert.ok(again.logs.some((record) => record.call === "tab" && record.action === "restore"));
  });

  it("lets one tab work at a time: another tab's message waits its turn, then goes", async () => {
    const page = await panel();
    const mark = events.length;
    const running = page.tabs.receive({ type: "send", text: "[stub:long]" });
    await until(() => chatsSince(mark).length === 1);
    const working = keyAt(page, 0);
    await page.tabs.receive({ type: "newConversation" });
    assert.equal(lastTabs(page).tabs[0]?.status, "working");
    await page.tabs.receive({ type: "send", text: "[stub:markup] after the other" });
    const waiting = lastState(page);
    assert.equal(waiting.phase, "idle");
    assert.equal(waiting.queue?.[0], "[stub:markup] after the other");
    assert.equal(waiting.notice, TABS_PANEL.waitsFor("[stub:long]"));
    assert.equal(lastTabs(page).tabs[1]?.status, "queued");
    assert.equal(chatsSince(mark).length, 1, "nothing is sent beside the running answer");
    // The working tab is stopped from its own tab; the waiting message then goes by itself.
    await page.tabs.receive({ type: "selectTab", tab: working });
    await page.tabs.receive({ type: "stop" });
    await running;
    await until(() => chatsSince(mark).length === 2);
    await until(() => page.tabs.sessions[1]?.working === false && chatsSince(mark).length === 2);
    await until(() => (page.tabs.sessions[1]?.conversation.turns.length ?? 0) === 2);
    await page.tabs.flush();
    assert.equal(page.tabs.sessions[1]?.conversation.turns[0]?.role, "user");
    assert.equal(lastTabs(page).tabs[1]?.status, "done", "it ended while not shown");
  });

  it("asks before closing a working tab, then stops it and keeps its text", async () => {
    const page = await panel();
    const mark = events.length;
    void page.tabs.receive({ type: "send", text: "[stub:long]" });
    await until(() => chatsSince(mark).length === 1);
    await until(() => page.tabs.session.conversation.turns[1]?.role === "assistant");
    const id = page.tabs.session.conversation.id;
    page.answers.close = false;
    await page.tabs.receive({ type: "closeTab", tab: keyAt(page, 0) });
    assert.equal(page.tabs.session.working, true, "No keeps it running");
    page.answers.close = true;
    await page.tabs.receive({ type: "closeTab", tab: keyAt(page, 0) });
    await page.store.idle();
    const saved = await page.store.load(id);
    assert.ok(saved !== "missing" && saved !== "unreadable");
    const answer = saved.turns[1];
    assert.ok(answer?.role === "assistant");
    assert.equal(answer.state, "stopped");
    assert.equal(lastTabs(page).tabs[0]?.title, "");
  });

  it("opens the diff of a change that waits in a tab not shown once the tab is shown", async () => {
    const page = await panel({ agent: true });
    const workspace = page.workspace;
    assert.ok(workspace !== undefined);
    await say(page, "[stub:markup] hello");
    await page.tabs.receive({ type: "newConversation" });
    const first = keyAt(page, 0);
    const second = keyAt(page, 1);
    await page.tabs.receive({ type: "selectTab", tab: first });
    const sending = page.tabs.receive({
      type: "send",
      text: "[stub:agent-edit:src/main.py] edit",
    });
    // The first tab is left at once: the change will wait there unseen.
    await page.tabs.receive({ type: "selectTab", tab: second });
    await until(() => page.tabs.sessions[0]?.waitingForUser === true);
    assert.equal(workspace.shown.length, 0, "no diff for a tab the user is not looking at");
    assert.equal(lastTabs(page).tabs[0]?.status, "waiting");
    assert.deepEqual(page.badges[page.badges.length - 1], [1, COMPOSER_PANEL.badgeWaiting]);
    await page.tabs.receive({ type: "selectTab", tab: first });
    assert.equal(workspace.shown.length, 1);
    assert.deepEqual(page.badges[page.badges.length - 1], [0, undefined]);
    await page.tabs.receive({ type: "acceptEdit" });
    await sending;
  });

  it("sends a waiting change by itself in a tab not shown, and opens its diff once shown", async () => {
    // The human test's second part, played first (lesson 66): a long answer in the first tab,
    // an edit asked in the second, which waits its turn, then goes while the first tab is shown.
    const page = await panel({ agent: true });
    const workspace = page.workspace;
    assert.ok(workspace !== undefined);
    const mark = events.length;
    const running = page.tabs.receive({ type: "send", text: "[stub:long]" });
    await until(() => chatsSince(mark).length === 1);
    await page.tabs.receive({ type: "newConversation" });
    await page.tabs.receive({ type: "send", text: "[stub:agent-edit:src/main.py] edit" });
    assert.equal(lastTabs(page).tabs[1]?.status, "queued");
    await page.tabs.receive({ type: "selectTab", tab: keyAt(page, 0) });
    await running;
    await until(() => page.tabs.sessions[1]?.waitingForUser === true, 15_000);
    assert.equal(workspace.shown.length, 0, "no diff for a tab the user is not looking at");
    assert.equal(lastTabs(page).tabs[0]?.status, undefined, "it ended while shown: no mark");
    assert.equal(lastTabs(page).tabs[1]?.status, "waiting");
    assert.deepEqual(page.badges[page.badges.length - 1], [1, COMPOSER_PANEL.badgeWaiting]);
    await page.tabs.receive({ type: "selectTab", tab: keyAt(page, 1) });
    assert.equal(workspace.shown.length, 1);
    await page.tabs.receive({ type: "acceptEdit" });
    await until(() => page.tabs.sessions[1]?.working === false);
    await page.tabs.flush();
    assert.equal(lastTabs(page).tabs[1]?.status, undefined);
  });

  it("deletes a conversation from History and closes its tab, not while it works", async () => {
    const page = await panel();
    await say(page, "[stub:markup] doomed");
    const doomed = page.tabs.session.conversation.id;
    await page.tabs.receive({ type: "newConversation" });
    await say(page, "[stub:markup] stays");
    page.answers.remove = false;
    await page.tabs.receive({ type: "deleteConversation", id: doomed });
    assert.equal(lastTabs(page).tabs.length, 2, "No keeps it");
    page.answers.remove = true;
    await page.tabs.receive({ type: "deleteConversation", id: doomed });
    assert.equal(lastTabs(page).tabs.length, 1);
    assert.equal(
      lastState(page).history.some((entry) => entry.id === doomed),
      false,
    );
    assert.equal(
      (await page.store.list()).some((entry) => entry.id === doomed),
      false,
    );
    // A working tab's conversation is not deleted.
    const mark = events.length;
    const running = page.tabs.receive({ type: "send", text: "[stub:long]" });
    await until(() => chatsSince(mark).length === 1);
    const busy = page.tabs.session.conversation.id;
    await page.tabs.receive({ type: "deleteConversation", id: busy });
    assert.deepEqual(page.notices, [TABS_PANEL.deleteWorking]);
    await page.tabs.receive({ type: "stop" });
    await running;
  });

  it("opens a fork in a new tab right after the original", async () => {
    const page = await panel();
    await say(page, "[stub:markup] question one");
    await say(page, "[stub:markup] question two");
    const original = page.tabs.session.conversation.id;
    await page.tabs.receive({ type: "checkpoint", turn: 2, action: "fork" });
    await page.tabs.flush();
    const strip = lastTabs(page);
    assert.equal(strip.tabs.length, 2);
    assert.equal(strip.active, strip.tabs[1]?.tab, "the fork is shown");
    assert.notEqual(page.tabs.session.conversation.id, original);
    assert.equal(lastState(page).draft, "[stub:markup] question two");
    assert.equal(strip.open[0], original, "the original keeps its place");
    await page.tabs.receive({ type: "selectTab", tab: keyAt(page, 0) });
    assert.equal(page.tabs.session.conversation.id, original);
    assert.equal(page.tabs.session.conversation.turns.length, 4);
  });

  it("opens at most eight tabs, and says so for a ninth", async () => {
    const page = await panel();
    for (let index = 0; index < MAX_TABS; index++) {
      await say(page, `[stub:markup] tab ${String(index)}`);
      await page.tabs.receive({ type: "newConversation" });
    }
    assert.equal(lastTabs(page).tabs.length, MAX_TABS);
    assert.deepEqual(page.notices, [TABS_PANEL.tooMany(MAX_TABS)]);
    assert.ok(page.logs.some((record) => record.call === "tab" && record.action === "refused"));
  });

  it("shares the model list read once, and sends the editor's commands to the tab shown", async () => {
    const page = await panel();
    await say(page, "[stub:markup] one");
    const models = lastState(page).models;
    assert.ok(models.length > 0);
    const mark = events.length;
    await page.tabs.receive({ type: "newConversation" });
    assert.deepEqual(lastState(page).models, models, "the new tab has the models");
    assert.equal(lastState(page).model, page.tabs.sessions[0]?.conversation.model);
    assert.equal(chatsSince(mark).length, 0);
    const before = page.posted.length;
    page.tabs.focusInput();
    assert.deepEqual(
      page.posted.slice(before).map((message) => message.type),
      ["focus"],
    );
    // The first tab, not shown, gets nothing of the command.
    assert.equal(lastTabs(page).active, keyAt(page, 1));
    assert.equal(PANEL.untitled, "New conversation");
  });
});
