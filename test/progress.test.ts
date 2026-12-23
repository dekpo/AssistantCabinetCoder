/**
 * Lot P2s (D-055): the living answer. The pure parts (the durations, the line that closes a long
 * answer, the bounded reasoning, the words of the running tool, the groups' titles), what the
 * conversation records (a step's time, the answer's working time without the user's waits) and
 * what the saved file keeps, the panel against the stub (the setting applied at once, the request
 * body byte for byte the same whatever the display, the reasoning that comes, the log's privacy),
 * and the webview (the phase word and its dots, the thread, the groups, the folds, the three
 * displays, the live region for screen readers, the stylesheet's motion rules).
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as vm from "node:vm";
import { after, before, describe, it } from "node:test";
import { streamChat } from "../src/chat";
import {
  MAX_RECORDED_MS,
  addRoundTime,
  beginTurn,
  finishAnswer,
  newConversation,
  recordCalls,
  type AssistantTurn,
  type ChatBody,
  type ToolRound,
  type ToolStep,
} from "../src/conversation";
import { parseConversation, serializeConversation } from "../src/history";
import { formatCallLine, type CallRecord } from "../src/log";
import { PANEL, PROGRESS_PANEL, describeWorked, formatDuration } from "../src/messages";
import {
  MAX_MESSAGE_CHARS,
  PROGRESS_DISPLAYS,
  isProgressDisplay,
  type HostMessage,
  type ProgressDisplay,
  type ViewState,
  type ViewTurn,
} from "../src/protocol";
import {
  ChatSession,
  FOLD_MIN_STEPS,
  LIVE_REASONING_CHARS,
  MAX_VIEW_REASONING_CHARS,
  MAX_VIEW_REASONING_TOTAL,
  activityOf,
  labels,
  liveTail,
  viewCall,
  viewReasoning,
  viewTurn,
  type SessionHost,
  type SessionResolution,
  type SessionWorkspace,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { fakeWindow, type FakeElement, type FakeWindow } from "./support/fake-dom";
import { startStub, stubReasoning, type Stub } from "./stub-gateway/stub";
import { readText } from "./support/repo";

const SECRET = "PROGRESS-SECRET-7d3f1";
const T0 = 1_700_000_000_000;
const SCRIPT = readText("media/panel.js");
const STYLE = readText("media/panel.css");

function step(name: string, file: string, status: ToolStep["status"] = "done"): ToolStep {
  return {
    id: `c-${name}-${file}`,
    name,
    arguments: JSON.stringify({ path: file }),
    result: "x",
    status,
  };
}

function answerWith(
  rounds: { text?: string; calls: ToolStep[]; reasoning?: string; ms?: number }[],
  overrides: Partial<AssistantTurn> = {},
): AssistantTurn {
  return {
    role: "assistant",
    text: "Final text.",
    at: T0,
    model: "cabinet-chat",
    state: "complete",
    steps: rounds.map((round) => ({ text: round.text ?? "", ...round })),
    ...overrides,
  };
}

function assistantView(turn: ViewTurn): Extract<ViewTurn, { role: "assistant" }> {
  assert.ok(turn.role === "assistant");
  return turn;
}

describe("the durations and the closing line", () => {
  it("writes a duration the way the thread shows it", () => {
    assert.equal(formatDuration(0), "0 s");
    assert.equal(formatDuration(14_400), "14 s");
    assert.equal(formatDuration(59_600), "1 min 00 s");
    assert.equal(formatDuration(134_000), "2 min 14 s");
    assert.equal(formatDuration(3_900_000), "1 h 05 min");
    assert.equal(formatDuration(-5), "0 s");
  });

  it("closes a long answer with its time, its steps and its summaries", () => {
    const dot = String.fromCharCode(0xb7);
    assert.equal(
      describeWorked(134_000, 18, 1),
      `Worked 2 min 14 s ${dot} 18 steps ${dot} 1 summary`,
    );
    assert.equal(describeWorked(5000, 3, 0), `Worked 5 s ${dot} 3 steps`);
    assert.equal(describeWorked(undefined, 1, 2), `Worked ${dot} 1 step ${dot} 2 summaries`);
  });

  it("keeps the messages file plain ASCII, the middle dot being built from its code", () => {
    const odd = [...readText("src/messages.ts")].filter((char) => char.charCodeAt(0) > 127);
    assert.deepEqual(odd, []);
  });
});

describe("the setting", () => {
  it("is one of three values, full first", () => {
    assert.deepEqual([...PROGRESS_DISPLAYS], ["full", "reduced", "off"]);
    for (const value of PROGRESS_DISPLAYS) {
      assert.equal(isProgressDisplay(value), true);
    }
    assert.equal(isProgressDisplay("Full"), false);
    assert.equal(isProgressDisplay(""), false);
    assert.equal(isProgressDisplay(undefined), false);
  });

  it("is declared machine-scoped with its three values and full by default", () => {
    const manifest = JSON.parse(readText("package.json")) as {
      contributes: { configuration: { properties: Record<string, Record<string, unknown>> } };
    };
    const setting = manifest.contributes.configuration.properties[
      "assistantCabinetCoder.progressDisplay"
    ] as Record<string, unknown>;
    assert.equal(setting["scope"], "machine");
    assert.equal(setting["default"], "full");
    assert.deepEqual(setting["enum"], ["full", "reduced", "off"]);
  });

  it("is read by the adapter and applied at once when it changes, without a reload", () => {
    const adapter = readText("src/extension.ts");
    assert.match(adapter, /getConfiguration\(PREFIX\)\s*\.get<string>\(\s*"progressDisplay"/);
    assert.match(adapter, /affectsConfiguration\(`\$\{PREFIX\}\.progressDisplay`\)/);
    assert.match(adapter, /session\.progressChanged\(\)/);
  });
});

describe("what the display receives of a turn", () => {
  it("gives every call the key of the title of its group", () => {
    const keys = ["read_file", "list_files", "search_text", "propose_edit"].map(
      (name) => viewCall(step(name, "a")).group,
    );
    assert.deepEqual(keys, ["groupRead", "groupList", "groupSearch", "groupEdit"]);
    assert.equal(viewCall(step("find_files", "a")).group, "groupFind");
    assert.equal(viewCall(step("outline", "a")).group, "groupOutline");
    assert.equal(viewCall(step("find_symbol", "a")).group, "groupSymbol");
    assert.equal(viewCall(step("view_image", "a")).group, "groupView");
    assert.equal(viewCall(step("made_up", "a")).group, "groupOther");
    for (const key of ["groupRead", "groupList", "groupSearch", "groupEdit", "groupOther"]) {
      assert.match(labels()[key] ?? "", /\{n\}/, key);
    }
  });

  it("names what the running tool does, and nothing for an unknown tool", () => {
    const running = (name: string): AssistantTurn =>
      answerWith([{ calls: [{ id: "c", name, arguments: "{}" }] }], { state: "pending" });
    assert.equal(activityOf(running("read_file")), PROGRESS_PANEL.doingRead);
    assert.equal(activityOf(running("search_text")), PROGRESS_PANEL.doingSearch);
    assert.equal(activityOf(running("find_symbol")), PROGRESS_PANEL.doingSymbol);
    assert.equal(activityOf(running("made_up")), undefined);
    assert.equal(activityOf(answerWith([{ calls: [step("read_file", "a")] }])), undefined);
    assert.equal(activityOf(undefined), undefined);
    assert.equal(activityOf({ role: "user", text: "q", at: T0 }), undefined);
  });

  it("folds only an answer that took enough steps and is no longer coming", () => {
    const rounds = (count: number) =>
      Array.from({ length: count }, (_, index) => ({ calls: [step("read_file", `f${index}`)] }));
    const long = assistantView(
      viewTurn(
        answerWith(rounds(FOLD_MIN_STEPS), { workedMs: 134_000, summary: { text: "s", turns: 2 } }),
      ),
    );
    assert.equal(long.worked, describeWorked(134_000, FOLD_MIN_STEPS, 1));
    assert.equal(assistantView(viewTurn(answerWith(rounds(FOLD_MIN_STEPS - 1)))).worked, undefined);
    assert.equal(
      assistantView(viewTurn(answerWith(rounds(FOLD_MIN_STEPS), { state: "pending" }))).worked,
      undefined,
      "an answer that is coming has no closing line",
    );
    const failed = assistantView(
      viewTurn(answerWith(rounds(FOLD_MIN_STEPS), { state: "failed", code: "provider_error" })),
    );
    assert.equal(typeof failed.worked, "string", "a failed or stopped answer folds as well");
  });

  it("gives each step its time and its bounded reasoning", () => {
    const view = assistantView(
      viewTurn(
        answerWith([
          { calls: [step("read_file", "a")], ms: 3200, reasoning: "short thought" },
          { calls: [step("read_file", "b")] },
        ]),
      ),
    );
    assert.equal(view.steps?.[0]?.ms, 3200);
    assert.equal(view.steps?.[0]?.reasoning, "short thought");
    assert.equal(view.steps?.[1]?.ms, undefined);
    assert.equal(view.steps?.[1]?.reasoning, undefined);
  });

  it("bounds a long reasoning at a word and an answer's reasonings in total, newest first", () => {
    const long = `${"word ".repeat(1000)}end`;
    const cut = viewReasoning(long);
    assert.ok(cut.length <= MAX_VIEW_REASONING_CHARS + 3);
    assert.ok(cut.endsWith("..."));
    assert.equal(cut.includes("endd"), false);
    assert.equal(viewReasoning("short"), "short");
    const many = Array.from({ length: 60 }, (_, index) => ({
      calls: [step("read_file", `f${index}`)],
      reasoning: `${index} ${"x".repeat(MAX_VIEW_REASONING_CHARS)}`,
    }));
    const view = assistantView(viewTurn(answerWith(many)));
    const total = (view.steps ?? []).reduce(
      (sum, round) => sum + (round.reasoning?.length ?? 0),
      0,
    );
    assert.ok(total <= MAX_VIEW_REASONING_TOTAL + 3 * 60);
    assert.ok(view.steps?.[59]?.reasoning !== undefined, "the newest step keeps its reasoning");
    assert.equal(view.steps?.[0]?.reasoning, undefined, "the oldest are left out first");
  });

  it("shows the end of a reasoning that is coming, from a whole word", () => {
    const text = `${"alpha beta gamma ".repeat(60)}omega`;
    const tail = liveTail(text);
    assert.ok(tail.length <= LIVE_REASONING_CHARS + 3);
    assert.ok(tail.startsWith("..."));
    assert.ok(tail.endsWith("omega"));
    assert.equal(tail.startsWith("...lpha"), false);
    assert.equal(liveTail("brief"), "brief");
  });

  it("gives an answer that ended its reasoning, bounded, and one that is coming the live lines", () => {
    const ended = assistantView(viewTurn(answerWith([], { reasoning: "thought it through" })));
    assert.equal(ended.reasoning, "thought it through");
    const coming = assistantView(
      viewTurn(answerWith([], { state: "pending", reasoning: "saved" }), undefined, {
        thinking: "live lines",
      }),
    );
    assert.equal(coming.reasoning, "live lines");
    const quiet = assistantView(viewTurn(answerWith([], { state: "pending" })));
    assert.equal(quiet.reasoning, undefined);
  });
});

describe("what the conversation records", () => {
  it("keeps a step's request time, then adds its tools' time", () => {
    const conversation = newConversation("mi9xk2ab-0123abcd", T0, "cabinet-chat");
    beginTurn(conversation, "q", "cabinet-chat", T0);
    recordCalls(conversation, [{ id: "c1", name: "read_file", arguments: "{}" }], "why", 1200);
    addRoundTime(conversation, 300);
    addRoundTime(conversation, 500);
    const round = (conversation.turns[1] as AssistantTurn).steps?.[0];
    assert.equal(round?.ms, 2000);
    assert.equal(round?.reasoning, "why");
  });

  it("bounds a time and ignores one with no step", () => {
    const conversation = newConversation("mi9xk2ab-0123abcd", T0, "cabinet-chat");
    beginTurn(conversation, "q", "cabinet-chat", T0);
    addRoundTime(conversation, 100);
    recordCalls(conversation, [{ id: "c1", name: "read_file", arguments: "{}" }], undefined, -50);
    addRoundTime(conversation, 10 ** 12);
    assert.equal((conversation.turns[1] as AssistantTurn).steps?.[0]?.ms, MAX_RECORDED_MS);
  });

  it("keeps how long an answer worked, without the user's waits, only when it took steps", () => {
    const conversation = newConversation("mi9xk2ab-0123abcd", T0, "cabinet-chat");
    beginTurn(conversation, "q", "cabinet-chat", T0);
    recordCalls(conversation, [{ id: "c1", name: "read_file", arguments: "{}" }]);
    finishAnswer(
      conversation,
      { outcome: "complete", phase: "answering", waitedMs: 40_000 },
      T0 + 100_000,
    );
    assert.equal((conversation.turns[1] as AssistantTurn).workedMs, 60_000);
    const plain = newConversation("mi9xk2ab-0123abcd", T0, "cabinet-chat");
    beginTurn(plain, "q", "cabinet-chat", T0);
    finishAnswer(plain, { outcome: "complete", phase: "answering" }, T0 + 5000);
    assert.equal((plain.turns[1] as AssistantTurn).workedMs, undefined);
  });

  it("saves them and reads a file of 0.11.0 and a damaged value without refusing the file", () => {
    const conversation = newConversation("mi9xk2ab-0123abcd", T0, "cabinet-chat");
    beginTurn(conversation, "q", "cabinet-chat", T0);
    recordCalls(conversation, [{ id: "c1", name: "read_file", arguments: "{}" }], undefined, 2500);
    finishAnswer(conversation, { outcome: "complete", phase: "answering" }, T0 + 9000);
    const saved = serializeConversation(conversation);
    const back = parseConversation(saved);
    const turn = back?.turns[1] as AssistantTurn;
    assert.equal(turn.workedMs, 9000);
    assert.equal(turn.steps?.[0]?.ms, 2500);
    const json = JSON.parse(saved) as { format: number; turns: Record<string, unknown>[] };
    assert.equal(json.format, 2, "the format stays 2");
    const old = JSON.parse(saved) as typeof json;
    delete old.turns[1]?.["workedMs"];
    delete (old.turns[1]?.["steps"] as Record<string, unknown>[])[0]?.["ms"];
    const read = parseConversation(JSON.stringify(old));
    assert.ok(read !== undefined, "a file with no time is read");
    assert.equal((read.turns[1] as AssistantTurn).workedMs, undefined);
    const odd = JSON.parse(saved) as typeof json;
    odd.turns[1]!["workedMs"] = "long";
    (odd.turns[1]!["steps"] as Record<string, unknown>[])[0]!["ms"] = -4;
    const reread = parseConversation(JSON.stringify(odd));
    assert.ok(reread !== undefined, "a damaged time is dropped, the file is read");
    assert.equal((reread.turns[1] as AssistantTurn).workedMs, undefined);
    assert.equal((reread.turns[1] as AssistantTurn).steps?.[0]?.ms, undefined);
  });
});

// The panel against the stub and a real temporary project.

let parent: string;
let storeParent: string;
let stub: Stub;
let reasoningStub: Stub;
const sessions: ChatSession[] = [];
const stores: FileStore[] = [];

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-progress-")));
  storeParent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-progress-store-")));
  await fs.mkdir(path.join(parent, "src"), { recursive: true });
  await fs.writeFile(
    path.join(parent, "src", "a.py"),
    `def add(a, b):\n    return a + b\n# ${SECRET}\n`,
  );
  stub = await startStub({ mode: "newer-server" });
  reasoningStub = await startStub({ mode: "reasoning-server" });
});

after(async () => {
  await Promise.all(sessions.map((session) => session.flush()));
  await Promise.all(stores.map((store) => store.idle()));
  await stub.close();
  await reasoningStub.close();
  closeAgents();
  await fs.rm(parent, { recursive: true, force: true });
  await fs.rm(storeParent, { recursive: true, force: true });
});

class FakeWorkspace implements SessionWorkspace {
  readonly fs = nodeWorkspaceFs;
  availability(): "on" {
    return "on";
  }
  roots(): string[] {
    return [parent];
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
}

class Host implements SessionHost {
  readonly posted: HostMessage[] = [];
  readonly logs: CallRecord[] = [];
  readonly store: ConversationStore;
  readonly workspace = new FakeWorkspace();
  now = T0;
  display: ProgressDisplay | undefined;

  constructor(
    store: FileStore,
    private readonly url: string,
  ) {
    this.store = store;
  }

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
    return undefined;
  }
  rememberModel(): void {
    // Not needed here.
  }
  newId(now: number): string {
    return newConversationId(now);
  }
  clock(): number {
    this.now += 7;
    return this.now;
  }
  progressDisplay(): ProgressDisplay | undefined {
    return this.display;
  }
  lines(): string {
    return this.logs.map((record) => formatCallLine(record, new Date(0))).join("\n");
  }
  states(): ViewState[] {
    return this.posted.flatMap((message) => (message.type === "state" ? [message.state] : []));
  }
  lastState(): ViewState {
    const last = this.states().at(-1);
    assert.ok(last !== undefined);
    return last;
  }
}

let counter = 0;

async function setup(
  display: ProgressDisplay | undefined,
  url = stub.url,
): Promise<{ host: Host; session: ChatSession; bodies: ChatBody[] }> {
  counter += 1;
  // Apart from the project folder, whose listing is part of the request.
  const store = new FileStore(path.join(storeParent, `store-${counter}`));
  stores.push(store);
  const host = new Host(store, url);
  host.display = display;
  const bodies: ChatBody[] = [];
  const session = new ChatSession(host, {
    answerUpdateMs: 2,
    saveEveryMs: 20,
    send: (options, body, ...rest) => {
      bodies.push(JSON.parse(JSON.stringify(body)) as ChatBody);
      return streamChat(options, body, ...rest);
    },
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model: "cabinet-chat" });
  return { host, session, bodies };
}

const STEPS_MESSAGE = "[stub:agent-steps:src/a.py] look around";

describe("the panel against the stub", () => {
  it("applies the setting at once, with no reload, and says nothing for the full display", async () => {
    const { host, session } = await setup(undefined);
    await session.receive({ type: "newConversation" });
    assert.equal(host.lastState().progress, undefined);
    host.display = "off";
    session.progressChanged();
    assert.equal(host.lastState().progress, "off");
    host.display = "reduced";
    session.progressChanged();
    assert.equal(host.lastState().progress, "reduced");
    host.display = "full";
    session.progressChanged();
    assert.equal(host.lastState().progress, undefined);
  });

  it("sends the same request body, byte for byte, whatever the display", async () => {
    const seen: string[] = [];
    for (const display of [undefined, "full", "reduced", "off"] as const) {
      const { host, session, bodies } = await setup(display);
      await session.receive({ type: "send", text: STEPS_MESSAGE });
      await session.flush();
      assert.equal(host.lastState().phase, "idle");
      seen.push(JSON.stringify(bodies));
    }
    assert.ok(seen[0] !== undefined && seen[0].length > 100);
    for (const body of seen) {
      assert.equal(body, seen[0]);
    }
    const everything = seen.join("");
    for (const word of [PROGRESS_PANEL.thought, "Worked", "progress", "worked"]) {
      assert.equal(everything.includes(word), false, word);
    }
  });

  it("closes an answer of four steps with its line, and keeps each step's time", async () => {
    const { host, session } = await setup("full");
    await session.receive({ type: "send", text: STEPS_MESSAGE });
    await session.flush();
    const turn = assistantView(host.lastState().turns[1] as ViewTurn);
    assert.equal(turn.steps?.length, 3);
    assert.ok(turn.worked?.startsWith("Worked"));
    assert.ok(turn.worked?.includes("3 steps"));
    for (const round of turn.steps ?? []) {
      assert.equal(typeof round.ms, "number");
    }
    const saved = session.conversation.turns[1] as AssistantTurn;
    assert.equal(typeof saved.workedMs, "number");
  });

  it("names what the running tool does while the phase is a tool", async () => {
    const { host, session } = await setup("full");
    await session.receive({ type: "send", text: STEPS_MESSAGE });
    await session.flush();
    const doing = host
      .states()
      .filter((state) => state.phase === "tool")
      .map((state) => state.activity);
    assert.ok(doing.length > 0);
    assert.ok(doing.includes(PROGRESS_PANEL.doingList), "the first step lists a folder");
    assert.ok(doing.includes(PROGRESS_PANEL.doingRead));
    assert.ok(doing.includes(PROGRESS_PANEL.doingSearch));
    assert.equal(host.lastState().activity, undefined, "nothing once the answer ended");
  });

  it("shows the reasoning that comes only in the full display, and never logs it", async () => {
    const live = async (display: ProgressDisplay): Promise<string[]> => {
      const { host, session } = await setup(display, reasoningStub.url);
      await session.refreshModels();
      await session.receive({ type: "send", text: "[stub:agent-reason:src/a.py] go" });
      await session.flush();
      assert.equal(host.lines().includes("Reasoning of step"), false, "never in the log");
      return host.posted.flatMap((message) =>
        message.type === "answer" && message.turn.role === "assistant" && message.turn.pending
          ? [message.turn.reasoning ?? ""]
          : [],
      );
    };
    const full = await live("full");
    assert.ok(
      full.some((text) => text.includes(stubReasoning(0).slice(0, 20))),
      "the full display receives the lines",
    );
    assert.deepEqual(
      (await live("reduced")).filter((text) => text !== ""),
      [],
    );
    assert.deepEqual(
      (await live("off")).filter((text) => text !== ""),
      [],
    );
  });

  it("puts nothing of the display, no text and no secret, in the log", async () => {
    const { host, session } = await setup("full");
    await session.receive({ type: "send", text: STEPS_MESSAGE });
    await session.flush();
    const lines = host.lines();
    assert.equal(lines.includes(SECRET), false);
    assert.equal(lines.includes("Worked"), false);
    assert.equal(/progress|activity|worked/i.test(lines), false);
  });
});

// The webview, in the fake document.

function start(): FakeWindow {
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

function state(overrides: Partial<ViewState> = {}): ViewState {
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

function one(page: FakeWindow, className: string): FakeElement {
  const found = page.app.byClass(className)[0];
  assert.ok(found !== undefined, className);
  return found;
}

function readRounds(count: number, extra: Partial<ToolStep> = {}): ToolRound[] {
  return Array.from({ length: count }, (_, index) => ({
    text: "",
    calls: [{ ...step("read_file", `src/f${index}.py`), ...extra }],
    ms: 1000 + index,
  }));
}

function show(page: FakeWindow, turn: AssistantTurn, overrides: Partial<ViewState> = {}): void {
  page.receive({
    type: "state",
    state: state({
      turns: [{ role: "user", text: "q" }, viewTurn(turn)],
      ...overrides,
    }),
  });
}

describe("the phase word and its dots", () => {
  it("keeps the word and the seconds in one text and draws three dots with CSS only", () => {
    const page = start();
    show(page, answerWith([], { state: "pending", text: "" }), {
      phase: "answering",
      since: Date.now(),
    });
    const phase = one(page, "phase");
    assert.deepEqual(
      phase.children.map((child) => (child as FakeElement).className),
      ["pulse", "phase-text", "dots"],
    );
    assert.equal(one(page, "dots").children.length, 3);
    assert.equal(one(page, "dots").textContent, "", "the dots are drawn by the stylesheet");
    assert.match(one(page, "phase-text").textContent, new RegExp(`^${PANEL.answering} \\(0 s\\)$`));
  });

  it("says what the running tool does", () => {
    const page = start();
    show(
      page,
      answerWith([{ calls: [{ id: "c", name: "read_file", arguments: "{}" }] }], {
        state: "pending",
      }),
      { phase: "tool", since: Date.now(), activity: PROGRESS_PANEL.doingRead },
    );
    assert.ok(one(page, "phase-text").textContent.startsWith(`${PROGRESS_PANEL.doingRead} (`));
    show(page, answerWith([], { state: "pending", text: "" }), {
      phase: "tool",
      since: Date.now(),
    });
    assert.ok(
      one(page, "phase-text").textContent.startsWith("Using a tool ("),
      "no word for the tool: the plain phase word",
    );
  });

  it("draws no motion with the display off", () => {
    const page = start();
    show(page, answerWith([], { state: "pending", text: "" }), {
      phase: "answering",
      since: Date.now(),
      progress: "off",
    });
    assert.equal(one(page, "phase").className, "phase answering plain");
    assert.match(STYLE, /\.phase\.plain \.dots \{\s*display: none;/);
    assert.match(STYLE, /\.phase\.plain \.pulse \{\s*animation: none;/);
  });

  it("tells screen readers the word once, politely, not at every second or dot", () => {
    const page = start();
    const status = one(page, "sr-status");
    assert.equal(status.attributes.get("role"), "status");
    assert.equal(status.attributes.get("aria-live"), "polite");
    show(page, answerWith([], { state: "pending", text: "" }), { phase: "thinking", since: 1 });
    assert.equal(status.textContent, PANEL.thinking);
    show(page, answerWith([], { state: "pending", text: "" }), { phase: "thinking", since: 2 });
    assert.equal(status.textContent, PANEL.thinking);
    show(page, answerWith([], { state: "pending", text: "" }), { phase: "answering", since: 3 });
    assert.equal(status.textContent, PANEL.answering);
    assert.equal(one(page, "dots").attributes.get("aria-hidden"), "true");
  });

  it("honours the reduced motion VS Code gives the webview and the media query", () => {
    assert.match(STYLE, /body\.vscode-reduce-motion \.dot/);
    assert.match(STYLE, /body\.vscode-reduce-motion \.pulse/);
    assert.match(
      STYLE,
      /@media \(prefers-reduced-motion: reduce\) \{\s*\.dot \{\s*animation: none;/,
    );
    assert.match(STYLE, /@keyframes dot-rise/);
  });

  it("starts no timer of its own for the dots", () => {
    assert.equal(
      /setInterval\(/.test(SCRIPT.replace(/ticker = setInterval\(drawPhase, 1000\)/, "")),
      false,
    );
  });
});

describe("the thread", () => {
  it("runs along an answer that has steps, up to the live phase line", () => {
    const page = start();
    show(page, answerWith([{ calls: [step("read_file", "a")] }], { state: "pending", text: "" }), {
      phase: "answering",
      since: Date.now(),
    });
    assert.equal(one(page, "answer").className, "answer threaded live");
    assert.match(STYLE, /\.answer\.threaded\.live::before/);
    show(page, answerWith([{ calls: [step("read_file", "a")] }]));
    assert.equal(one(page, "answer").className, "answer threaded");
  });

  it("gives every node the mark of its end", () => {
    for (const status of ["running", "awaiting", "failed", "rejected", "stopped"]) {
      assert.match(STYLE, new RegExp(`\\.threaded \\.tool-call\\.${status}::before`), status);
    }
    assert.match(STYLE, /\.threaded \.tool-call::before/);
  });

  it("shows a step's time from two seconds, and never while its calls still run", () => {
    const page = start();
    show(
      page,
      answerWith([
        { calls: [step("read_file", "a")], ms: 3200 },
        { calls: [step("read_file", "b")], ms: 900 },
        { calls: [{ id: "r", name: "read_file", arguments: "{}" }], ms: 5000 },
      ]),
    );
    const times = page.app.byClass("step-time").map((node) => node.textContent);
    assert.deepEqual(times, ["3 s"]);
    show(page, answerWith([{ calls: [step("read_file", "a")], ms: 134_000 }]));
    assert.deepEqual(
      page.app.byClass("step-time").map((node) => node.textContent),
      ["2:14"],
    );
  });

  it("folds a step's reasoning under its label, closed, and keeps it one click away", () => {
    const page = start();
    show(page, answerWith([{ calls: [step("read_file", "a")], reasoning: "because of this" }]));
    const fold = one(page, "step-reasoning");
    assert.equal(fold.children[0]?.textContent, PROGRESS_PANEL.thought);
    assert.equal(fold.textContent.includes("because of this"), true);
    assert.equal((fold as unknown as { open?: boolean }).open, undefined);
  });

  it("shows the reasoning that comes, faded, in the full display only", () => {
    const pending = answerWith([], { state: "pending", text: "", reasoning: "newest lines" });
    const view = viewTurn(pending, undefined, { thinking: "newest lines" });
    for (const progress of [undefined, "reduced", "off"] as const) {
      const page = start();
      page.receive({
        type: "state",
        state: state({
          turns: [{ role: "user", text: "q" }, view],
          phase: "thinking",
          since: Date.now(),
          ...(progress === undefined ? {} : { progress }),
        }),
      });
      assert.equal(
        page.app.byClass("live-reasoning").length,
        progress === undefined ? 1 : 0,
        String(progress),
      );
    }
    assert.match(STYLE, /-webkit-line-clamp: 3;/);
  });

  it("puts a finished answer's reasoning above its text, folded", () => {
    const page = start();
    show(page, answerWith([], { reasoning: "thought it through" }));
    assert.equal(page.app.byClass("step-reasoning").length, 1);
    assert.equal(one(page, "answer").textContent, "Final text.");
  });
});

describe("the groups", () => {
  it("fold four or more finished calls of one kind in a row into one node that opens", () => {
    const page = start();
    show(page, answerWith(readRounds(2)));
    assert.equal(page.app.byClass("tool-group").length, 0, "two calls stay as they are");
    show(page, answerWith(readRounds(4)));
    // Four steps also fold into the closing line, which is how the thread ends.
    const group = one(page, "tool-group");
    assert.equal(group.children[0]?.textContent, "Read 4 files");
    assert.equal(page.app.byClass("tool-call").length, 4, "the calls are inside the group");
  });

  it("title a run by its count, whatever its length", () => {
    const page = start();
    show(page, answerWith(readRounds(12)));
    assert.equal(one(page, "tool-group-title").textContent, "Read 12 files");
  });

  it("never group an edit, a running call, a step with text, or calls of different kinds", () => {
    const page = start();
    show(
      page,
      answerWith([
        ...readRounds(3),
        { text: "I will look here.", calls: [step("read_file", "x")] },
        ...readRounds(3),
      ]),
    );
    assert.equal(page.app.byClass("tool-group").length, 0, "no run of four without text between");
    show(page, answerWith(readRounds(5, { name: "propose_edit" })));
    assert.equal(page.app.byClass("tool-group").length, 0, "an edit stays in view");
    show(
      page,
      answerWith([
        ...readRounds(2),
        { text: "", calls: [step("search_text", "q")] },
        ...readRounds(2),
      ]),
    );
    assert.equal(page.app.byClass("tool-group").length, 0, "another kind breaks the run");
    show(
      page,
      answerWith([
        ...readRounds(4),
        { text: "", calls: [{ id: "x", name: "read_file", arguments: "{}" }] },
      ]),
      {
        phase: "tool",
      },
    );
    assert.equal(page.app.byClass("tool-group").length, 1, "the finished four group");
    assert.equal(page.app.byClass("tool-call").length, 5);
  });

  it("keeps a hundred steps as a handful of nodes", () => {
    const page = start();
    const turn = answerWith(readRounds(100));
    show(page, turn);
    assert.equal(page.app.byClass("tool-group").length, 1);
    assert.equal(one(page, "tool-group-title").textContent, "Read 100 files");
    // The group and the fold are the only nodes drawn at the top of the answer.
    assert.equal(one(page, "work-body").children.length, 1);
  });
});

describe("the closing line", () => {
  it("folds the steps of a long answer above its final text, and opens on a click", () => {
    const page = start();
    show(page, answerWith(readRounds(4), { workedMs: 134_000 }));
    const work = one(page, "work");
    assert.equal((work.children[0] as FakeElement | undefined)?.className, "work-title");
    assert.equal(work.children[0]?.textContent, describeWorked(134_000, 4, 0));
    assert.equal(one(page, "answer").textContent, "Final text.", "the final text stays in view");
    assert.equal((work as unknown as { open?: boolean }).open, undefined, "folded");
    assert.equal(one(page, "work-body").className, "work-body threaded");
    assert.equal(
      one(page, "answer").className,
      "answer",
      "no line beside the final text of an answer whose steps are folded away",
    );
  });

  it("leaves a short answer as it was, with no line", () => {
    const page = start();
    show(page, answerWith(readRounds(2)));
    assert.equal(page.app.byClass("work").length, 0);
    assert.equal(one(page, "answer").children.length, 3);
  });

  it("is the same line after a reload, drawn from what was saved", () => {
    const conversation = newConversation("mi9xk2ab-0123abcd", T0, "cabinet-chat");
    beginTurn(conversation, "q", "cabinet-chat", T0);
    for (const round of readRounds(5) ?? []) {
      recordCalls(
        conversation,
        round.calls.map((call) => ({ id: call.id, name: call.name, arguments: call.arguments })),
      );
    }
    finishAnswer(conversation, { outcome: "complete", phase: "answering" }, T0 + 61_000);
    const back = parseConversation(serializeConversation(conversation));
    assert.ok(back !== undefined);
    const view = assistantView(viewTurn(back.turns[1] as AssistantTurn));
    assert.equal(view.worked, describeWorked(61_000, 5, 0));
  });

  it("keeps the code blocks of the steps first, so a copy icon names the right block", () => {
    const page = start();
    const rounds = readRounds(4) ?? [];
    rounds[0] = { ...rounds[0]!, text: "```\nstep code\n```" };
    show(page, answerWith(rounds, { text: "```\nfinal code\n```" }));
    const copies = page.app.byClass("copy-code");
    assert.equal(copies.length, 2);
    for (const button of copies) {
      button.dispatch("click");
    }
    const asked = page.posted
      .filter((message) => (message as { type: string }).type === "copyCode")
      .map((message) => (message as unknown as { block: number }).block);
    assert.deepEqual(
      asked,
      [0, 1],
      "the step's block is 0 and the final text's is 1, folded or not",
    );
    const first = copies[0] as FakeElement;
    const folded = one(page, "work");
    assert.ok(folded.byClass("copy-code").includes(first), "the first copy icon is in the fold");
  });
});

describe("the displays", () => {
  it("reduced keeps the thread and the word, and no reasoning text while it comes", () => {
    const page = start();
    show(page, answerWith(readRounds(2), { state: "pending", text: "" }), {
      phase: "reading",
      since: Date.now(),
      progress: "reduced",
    });
    assert.equal(one(page, "answer").className, "answer threaded live");
    assert.equal(page.app.byClass("dots").length, 1);
    assert.equal(page.app.byClass("live-reasoning").length, 0);
  });

  it("off folds the steps of the answer that is coming behind one line, with no thread", () => {
    const page = start();
    show(page, answerWith(readRounds(2), { state: "pending", text: "" }), {
      phase: "reading",
      since: Date.now(),
      progress: "off",
    });
    assert.equal(one(page, "work").children[0]?.textContent, "Working: 2 steps so far");
    assert.equal(one(page, "answer").className, "answer");
    assert.equal(one(page, "work-body").className, "work-body");
    assert.equal(one(page, "phase").className, "phase reading plain");
  });

  it("off never hides a change that waits for the user: its fold is open", () => {
    const page = start();
    const waiting: AssistantTurn = answerWith(
      [{ calls: [{ id: "e", name: "propose_edit", arguments: JSON.stringify({ path: "a.py" }) }] }],
      { state: "pending", text: "" },
    );
    page.receive({
      type: "state",
      state: state({
        turns: [{ role: "user", text: "q" }, viewTurn(waiting, "e")],
        phase: "approval",
        since: Date.now(),
        progress: "off",
      }),
    });
    assert.equal((one(page, "work") as unknown as { open?: boolean }).open, true);
    assert.equal(page.app.byClass("decision").length, 3);
  });

  it("off ends with the folded line, which still opens", () => {
    const page = start();
    show(page, answerWith(readRounds(4), { workedMs: 9000 }), { progress: "off" });
    assert.equal(one(page, "work").children[0]?.textContent, describeWorked(9000, 4, 0));
    assert.equal(page.app.byClass("tool-group").length, 1);
  });

  it("changes at once when the state does, with the turns untouched", () => {
    const page = start();
    const turn = answerWith(readRounds(2), { state: "pending", text: "" });
    show(page, turn, { phase: "reading", since: Date.now() });
    assert.equal(page.app.byClass("work").length, 0);
    show(page, turn, { phase: "reading", since: Date.now(), progress: "off" });
    assert.equal(page.app.byClass("work").length, 1);
    show(page, turn, { phase: "reading", since: Date.now() });
    assert.equal(page.app.byClass("work").length, 0);
  });
});

describe("the labels and the guards", () => {
  it("sends every text of the living answer with the other labels", () => {
    const sent = labels();
    for (const key of Object.keys(PROGRESS_PANEL)) {
      assert.equal(typeof sent[key], "string", key);
    }
    assert.equal(
      Object.keys(PROGRESS_PANEL).some((key) => key in PANEL),
      false,
      "no clash",
    );
  });

  it("writes the webview with no sentence of its own for the thread", () => {
    for (const sentence of ["Worked", "Thought", "files", "so far", "Reading"]) {
      assert.equal(SCRIPT.includes(`"${sentence}`), false, sentence);
    }
  });

  it("is neutral: no profession, no organisation, in any new text", () => {
    const texts = Object.values(PROGRESS_PANEL).join(" ");
    assert.equal(/lawyer|doctor|firm|cabinet|client|patient/i.test(texts), false);
  });
});

// The conversation is never cut at the bottom (D-048): the thread grows inside the answer and the
// phase line sits at its foot. The fake document has no layout: the heights are played here.

interface Scrolling {
  page: FakeWindow;
  turns: FakeElement;
  /** The conversation grows by this much (a new node, the reasoning's lines, a fold opened). */
  grow(pixels: number): void;
  hidden(): number;
  scrollTo(top: number): void;
}

function scrolling(): Scrolling {
  const page = start();
  const turns = one(page, "turns");
  let content = 1000;
  let top = 0;
  const view = 500;
  Object.defineProperties(turns, {
    scrollHeight: { get: () => content },
    clientHeight: { get: () => view },
    scrollTop: {
      get: () => top,
      set: (value: number) => {
        top = Math.max(0, Math.min(value, content - view));
      },
    },
  });
  return {
    page,
    turns,
    grow: (pixels) => {
      content += pixels;
    },
    hidden: () => content - top - view,
    scrollTo: (value) => {
      top = Math.max(0, Math.min(value, content - view));
      turns.dispatch("scroll");
    },
  };
}

describe("the end of the conversation with the living answer", () => {
  const steps = (count: number): AssistantTurn =>
    answerWith(readRounds(count), { state: "pending", text: "" });

  it("stays in view while the thread, the live reasoning and the phase line grow", () => {
    const view = scrolling();
    show(view.page, steps(1), { phase: "reading", since: Date.now() });
    view.scrollTo(10_000);
    assert.equal(view.hidden(), 0);
    for (let count = 2; count <= 6; count++) {
      view.grow(40);
      view.page.receive({
        type: "answer",
        index: 1,
        turn: viewTurn(steps(count)),
        phase: "reading",
      });
      assert.equal(view.hidden(), 0, `after ${count} steps`);
    }
    // The block of faded lines is taller than the reader's margin: the room comes with the redraw
    // itself, as in the editor, so the follow decision is taken before it.
    const old = view.page.app.byClass("turn")[1];
    assert.ok(old !== undefined);
    const replace = old.replaceWith.bind(old);
    old.replaceWith = (...nodes) => {
      view.grow(60);
      replace(...nodes);
    };
    view.page.receive({
      type: "answer",
      index: 1,
      turn: viewTurn(steps(6), undefined, { thinking: "the model reasons about the next file" }),
      phase: "thinking",
    });
    assert.equal(view.hidden(), 0, "the faded lines of the reasoning");
    assert.equal(view.page.app.byClass("live-reasoning").length, 1);
  });

  it("stays in view when the answer ends and its steps fold into one line", () => {
    const view = scrolling();
    show(view.page, steps(5), { phase: "reading", since: Date.now() });
    view.scrollTo(10_000);
    view.grow(-300);
    show(view.page, answerWith(readRounds(5), { workedMs: 8000 }));
    assert.equal(view.hidden(), 0);
    assert.equal(view.page.app.byClass("work").length, 1);
  });

  it("leaves a reader who scrolled up where they are while the thread grows", () => {
    const view = scrolling();
    show(view.page, steps(1), { phase: "reading", since: Date.now() });
    view.scrollTo(100);
    for (let count = 2; count <= 4; count++) {
      view.grow(40);
      view.page.receive({
        type: "answer",
        index: 1,
        turn: viewTurn(steps(count)),
        phase: "reading",
      });
    }
    assert.equal((view.turns as unknown as { scrollTop: number }).scrollTop, 100);
  });

  it("lets a long task redraw only its own turn, not the whole conversation", () => {
    const view = scrolling();
    show(view.page, steps(1), { phase: "reading", since: Date.now() });
    const before = view.page.app.byClass("turn").slice();
    view.page.receive({ type: "answer", index: 1, turn: viewTurn(steps(30)), phase: "reading" });
    const after = view.page.app.byClass("turn");
    assert.equal(after[0], before[0], "the user's message is the same node");
    assert.notEqual(after[1], before[1], "the open answer was drawn again");
    assert.equal(after.length, before.length);
  });
});
