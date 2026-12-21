/**
 * Lot P4a (D-064): the model menu from the tested range (`coding_range`), the model a new profile
 * starts with, the reasoning levels and their Effort row, the server's hard cases (no chat model,
 * an engine that is down, a gateway that goes away in the middle of a turn) and the Linux layout.
 * Everything runs against pure functions, the stub gateway and the fake page: no editor, no
 * network beyond the loopback.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as vm from "node:vm";
import { after, before, describe, it } from "node:test";
import { streamChat, type ChatResult } from "../src/chat";
import { getHealth, getModels, parseModels } from "../src/client";
import { forkConversation, newConversation, type ChatBody } from "../src/conversation";
import { parseConversation, serializeConversation } from "../src/history";
import { formatCallLine, LOG_EFFORTS, type CallRecord } from "../src/log";
import {
  CODE_MESSAGES,
  MODE_PANEL,
  MODEL_PANEL,
  NO_SERVER_MESSAGES,
  PANEL,
  SERVER_PANEL,
  describeCode,
} from "../src/messages";
import {
  choosableLevels,
  modelMenu,
  parseCodingRange,
  listedStartModel,
  parseReasoning,
  runtimeLooksDown,
  startModel,
} from "../src/models";
import { desktopPlaces, platformKind, publicCaFile, serverEnvFile } from "../src/platform";
import { parseWebviewMessage, type HostMessage, type ViewState } from "../src/protocol";
import {
  ChatSession,
  labels,
  resendKind,
  type SessionHost,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { fakeWindow, type FakeElement, type FakeWindow } from "./support/fake-dom";
import { readText } from "./support/repo";
import {
  STUB_MODES,
  STUB_RANGE_DEFAULT,
  STUB_RANGE_MODELS,
  startStub,
  type StubMode,
  type Stub,
} from "./stub-gateway/stub";

// The pure rules.

describe("the tested range's field", () => {
  it("reads a profile and a rank, and null for anything else", () => {
    assert.deepEqual(parseCodingRange({ profile_gb: 16, rank: 1 }), { profileGb: 16, rank: 1 });
    assert.equal(parseCodingRange(null), null);
    assert.equal(parseCodingRange({ profile_gb: 16 }), null);
    assert.equal(parseCodingRange({ profile_gb: "16", rank: 1 }), null);
    assert.equal(parseCodingRange({ profile_gb: 0, rank: 1 }), null);
    assert.equal(parseCodingRange([16, 1]), null);
  });
});

describe("the reasoning levels of a card", () => {
  it("keeps the words in order, any word, once each, and the default when it is one of them", () => {
    assert.deepEqual(parseReasoning({ levels: ["low", "medium", "high"], default: "medium" }), {
      levels: ["low", "medium", "high"],
      default: "medium",
    });
    assert.deepEqual(parseReasoning({ levels: ["off", "low", "medium", "xhigh"] }), {
      levels: ["off", "low", "medium", "xhigh"],
    });
    assert.deepEqual(parseReasoning({ levels: ["off", "on", "on"], default: "default" }), {
      levels: ["off", "on"],
    });
  });

  it("reads an empty list, a bad word or a missing card as absent", () => {
    assert.equal(parseReasoning({ levels: [], default: "default" }), undefined);
    assert.equal(parseReasoning({ levels: ["Low"] }), undefined);
    assert.equal(parseReasoning({ levels: ["low", 3] }), undefined);
    assert.equal(parseReasoning({ levels: "low" }), undefined);
    assert.equal(parseReasoning(undefined), undefined);
    assert.equal(
      parseReasoning({ levels: Array.from({ length: 17 }, (_, i) => `l${"a".repeat(i)}`) }),
      undefined,
    );
  });

  it("offers a choice only with two levels or more", () => {
    assert.equal(choosableLevels(undefined), undefined);
    assert.equal(choosableLevels({ levels: ["medium"], default: "medium" }), undefined);
    assert.deepEqual(choosableLevels({ levels: ["off", "on"] }), ["off", "on"]);
  });
});

describe("the model menu", () => {
  it("is the server's list as it is when no alias carries the field", () => {
    const menu = modelMenu([{ id: "cabinet-chat" }, { id: "b" }, { id: "a" }]);
    assert.deepEqual(menu, { order: ["cabinet-chat", "b", "a"], range: [], hidden: 0 });
  });

  it("puts the range first by profile then rank, hides an unmarked cabinet alias", () => {
    const menu = modelMenu([
      { id: "cabinet-small", codingRange: { profileGb: 16, rank: 2 } },
      { id: "cabinet-speed", codingRange: null },
      { id: "cabinet-other" },
      { id: "coder-large", codingRange: { profileGb: 32, rank: 1 } },
      { id: "coder-medium", codingRange: { profileGb: 16, rank: 1 } },
      { id: "coder-mini", codingRange: { profileGb: 8, rank: 2 } },
      { id: "devstral-2", codingRange: null },
      { id: "coder-compact", codingRange: { profileGb: 8, rank: 1 } },
      { id: "mistral:7b" },
    ]);
    assert.deepEqual(menu.order, [
      "coder-compact",
      "coder-mini",
      "coder-medium",
      "cabinet-small",
      "coder-large",
      "devstral-2",
      "mistral:7b",
    ]);
    assert.deepEqual(
      menu.range.map((entry) => `${entry.id}:${entry.profileGb}:${entry.rank}`),
      [
        "coder-compact:8:1",
        "coder-mini:8:2",
        "coder-medium:16:1",
        "cabinet-small:16:2",
        "coder-large:32:1",
      ],
    );
    assert.equal(menu.hidden, 2);
  });

  it("keeps the server's order for two aliases of the same place", () => {
    const menu = modelMenu([
      { id: "z", codingRange: { profileGb: 8, rank: 1 } },
      { id: "a", codingRange: { profileGb: 8, rank: 1 } },
    ]);
    assert.deepEqual(menu.order, ["z", "a"]);
  });

  it("starts a new profile on the server's default when it is of the range", () => {
    const menu = modelMenu([
      { id: "cabinet-small", codingRange: { profileGb: 16, rank: 2 } },
      { id: "coder-compact", codingRange: { profileGb: 8, rank: 1 } },
      { id: "other", codingRange: null },
    ]);
    assert.equal(startModel(menu, "cabinet-small"), "coder-compact");
    assert.equal(startModel(menu, "other"), "coder-compact", "a default outside the range");
    assert.equal(startModel(menu, undefined), "coder-compact");
    assert.equal(startModel(modelMenu([{ id: "x" }, { id: "y" }]), "y"), "x", "no range");
    assert.equal(startModel(modelMenu([]), undefined), undefined);
  });

  it("starts on the machine's best coder model, never on a cabinet alias (D-119)", () => {
    // The Mac's server of 21 December 2026: 128 GB, its default `cabinet-small` at 16 GB rank 2.
    const mac = modelMenu([
      { id: "cabinet-small", codingRange: { profileGb: 16, rank: 2 } },
      { id: "cabinet-xxl", codingRange: { profileGb: 128, rank: 1 } },
      { id: "coder-large", codingRange: { profileGb: 32, rank: 1 } },
      { id: "coder-large-2", codingRange: { profileGb: 32, rank: 2 } },
      { id: "coder-medium", codingRange: { profileGb: 16, rank: 1 } },
      { id: "coder-mini", codingRange: { profileGb: 8, rank: 1 } },
    ]);
    assert.equal(startModel(mac, "cabinet-small", 128), "coder-large");
    assert.equal(startModel(mac, "cabinet-small", 24), "coder-medium", "the largest that fits");
    assert.equal(startModel(mac, "cabinet-small", 4), "coder-medium", "none fits: the default's");
    assert.equal(startModel(mac, "cabinet-small"), "coder-medium", "no memory: the default's");
    assert.equal(startModel(mac, "cabinet-xxl"), "coder-mini", "no coder at the default's profile");
    // The Windows PC's server: only `coder-mini`.
    const pc = modelMenu([
      { id: "cabinet-mini", codingRange: { profileGb: 8, rank: 2 } },
      { id: "coder-mini", codingRange: { profileGb: 8, rank: 1 } },
    ]);
    assert.equal(startModel(pc, "cabinet-mini", 24), "coder-mini");
    assert.equal(startModel(pc, "cabinet-mini"), "coder-mini");
    // Only cabinet aliases in the range: as before.
    const desk = modelMenu([
      { id: "cabinet-a", codingRange: { profileGb: 8, rank: 1 } },
      { id: "cabinet-b", codingRange: { profileGb: 16, rank: 1 } },
    ]);
    assert.equal(startModel(desk, "cabinet-b", 64), "cabinet-b");
    assert.equal(startModel(desk, undefined, 64), "cabinet-a");
  });

  it("starts on the editor's default the list names, never on a cabinet alias (D-121)", () => {
    const mac = modelMenu([
      { id: "cabinet-small", codingRange: { profileGb: 16, rank: 2 } },
      { id: "coder-large", codingRange: { profileGb: 32, rank: 1 } },
      { id: "coder-medium", codingRange: { profileGb: 16, rank: 1 } },
      { id: "other", codingRange: null },
    ]);
    assert.equal(listedStartModel(mac, "coder-medium"), "coder-medium");
    assert.equal(listedStartModel(mac, "other"), "other", "an administrator's choice");
    assert.equal(listedStartModel(mac, "cabinet-small"), undefined, "a desktop's alias");
    assert.equal(listedStartModel(mac, "coder-gone"), undefined, "not in the menu");
    assert.equal(listedStartModel(mac, undefined), undefined, "an older server");
  });

  it("tells an engine that is down from a list of models without tools", () => {
    const down = { tools: false, vision: false, maxContextWindow: null };
    assert.equal(runtimeLooksDown([down, down]), true);
    assert.equal(runtimeLooksDown([]), false, "no chat model is another case");
    assert.equal(runtimeLooksDown([{ tools: false, vision: false }]), false, "an older server");
    assert.equal(runtimeLooksDown([down, { ...down, maxContextWindow: 32768 }]), false);
    assert.equal(runtimeLooksDown([down, { ...down, tools: true }]), false);
  });
});

describe("the model list and the health of a server that marks its range", () => {
  it("reads the range and the levels only when the server sends them", () => {
    const result = parseModels({
      ide_api: 1,
      data: [
        {
          id: "a",
          coding_range: { profile_gb: 8, rank: 1 },
          reasoning: { levels: ["off", "on"], default: "on", measured: true },
        },
        { id: "b", coding_range: null, reasoning: { levels: [], default: "default" } },
        { id: "c" },
      ],
    });
    assert.deepEqual(result.models[0]?.codingRange, { profileGb: 8, rank: 1 });
    assert.deepEqual(result.models[0]?.reasoning, { levels: ["off", "on"], default: "on" });
    assert.equal(result.models[1]?.codingRange, null);
    assert.equal("reasoning" in (result.models[1] ?? {}), false);
    assert.equal("codingRange" in (result.models[2] ?? {}), false);
  });

  it("reads the server's default model, and none while it has no chat model", async () => {
    const ranged = await startStub({ mode: "range-server" });
    const empty = await startStub({ mode: "no-models" });
    const plain = await startStub();
    try {
      const at = (stub: Stub) => ({ baseUrl: stub.url, timeoutSeconds: 10 });
      assert.deepEqual(await getHealth(at(ranged)), { defaultModel: STUB_RANGE_DEFAULT });
      assert.deepEqual(await getHealth(at(empty)), {});
      assert.deepEqual(await getHealth(at(plain)), {});
      const models = await getModels(at(ranged));
      assert.deepEqual(
        models.models.map((model) => model.id),
        STUB_RANGE_MODELS.map((model) => model.id),
      );
      assert.ok(STUB_MODES.includes("range-server"));
    } finally {
      await Promise.all([ranged.close(), empty.close(), plain.close()]);
      closeAgents();
    }
  });
});

describe("the level in the saved conversation, the protocol and the log", () => {
  it("is saved, read back, copied by a fork, and dropped when malformed", () => {
    const conversation = newConversation(newConversationId(1), 1, "coder-mid");
    conversation.turns.push({ role: "user", text: "hi", at: 2 });
    conversation.effort = "high";
    const text = serializeConversation(conversation);
    assert.equal(JSON.parse(text).effort, "high");
    assert.equal(parseConversation(text)?.effort, "high");
    assert.equal(forkConversation(conversation, 1, newConversationId(3), 3).effort, "high");
    delete conversation.effort;
    assert.equal("effort" in JSON.parse(serializeConversation(conversation)), false);
    const bad = { ...JSON.parse(text), effort: "High!" };
    const read = parseConversation(JSON.stringify(bad));
    assert.ok(read !== undefined, "the conversation is still read");
    assert.equal(read.effort, undefined);
  });

  it("accepts a lower-case word or null, nothing else", () => {
    assert.deepEqual(parseWebviewMessage({ type: "selectEffort", level: "xhigh" }), {
      type: "selectEffort",
      level: "xhigh",
    });
    assert.deepEqual(parseWebviewMessage({ type: "selectEffort", level: null }), {
      type: "selectEffort",
      level: null,
    });
    for (const bad of [
      { type: "selectEffort", level: "High" },
      { type: "selectEffort", level: "" },
      { type: "selectEffort", level: 1 },
      { type: "selectEffort" },
      { type: "selectEffort", level: "low", extra: 1 },
    ]) {
      assert.equal(parseWebviewMessage(bad), undefined);
    }
  });

  it("names the level on a chat line, a strange word as other", () => {
    const at = new Date("2026-12-06T10:00:00.000Z");
    const line = (record: Partial<CallRecord>) =>
      formatCallLine({ call: "chat", ...record } as CallRecord, at);
    assert.match(line({ effort: "high" }), / effort=high$/);
    assert.match(line({ effort: "xhigh" }), / effort=xhigh$/);
    assert.match(line({ effort: "secret-word" }), / effort=other$/);
    assert.equal(line({}).includes("effort="), false);
    assert.ok(LOG_EFFORTS.includes("max"));
  });
});

describe("the gateway that goes away in the middle of a turn", () => {
  const failed = (code: ChatResult["code"]): ChatResult => ({
    outcome: "failed",
    phase: "reading",
    code,
    durationMs: 1,
  });

  it("sends a cut stream again after a pause, and an unreachable server only mid-answer", () => {
    assert.equal(resendKind(failed("stream_truncated")), "after_pause");
    assert.equal(resendKind(failed("unreachable")), "never");
    assert.equal(resendKind(failed("unreachable"), true), "after_pause");
    assert.equal(resendKind(failed("provider_unreachable"), true), "after_pause");
    assert.equal(resendKind(failed("provider_unreachable")), "never");
    assert.equal(resendKind(failed("server_busy"), true), "never", "a busy server is unchanged");
    assert.equal(resendKind(failed("provider_error")), "now", "unchanged");
  });

  it("says what to do when the stream stays cut", () => {
    assert.match(CODE_MESSAGES.stream_truncated, /Try again in a moment/);
  });
});

describe("Linux", () => {
  it("finds the server's settings in /etc/assistant-cabinet-server and no desktop", () => {
    assert.equal(platformKind("linux"), "linux");
    assert.equal(serverEnvFile("linux", {}), "/etc/assistant-cabinet-server/server.env");
    assert.equal(
      publicCaFile("linux", { HOME: "/home/someone" }),
      "/etc/assistant-cabinet-server/ca.pem",
    );
    assert.equal(desktopPlaces("linux", { HOME: "/home/someone" }), undefined);
    assert.match(NO_SERVER_MESSAGES.unsupported_platform, /Windows, macOS and Linux/);
  });
});

// The panel against the stub.

let parent = "";
const stubs: Stub[] = [];
const sessions: ChatSession[] = [];
const stores: FileStore[] = [];

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-models-")));
});

after(async () => {
  await Promise.all(sessions.map((session) => session.flush()));
  await Promise.all(stores.map((store) => store.idle()));
  await Promise.all(stubs.map((stub) => stub.close()));
  closeAgents();
  await fs.rm(parent, { recursive: true, force: true });
});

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

class Host implements SessionHost {
  readonly posted: HostMessage[] = [];
  readonly logs: CallRecord[] = [];
  readonly store: ConversationStore;
  now = 1_700_000_000_000;
  constructor(
    store: FileStore,
    readonly workspace: FakeWorkspace,
    private readonly url: string,
    private readonly preferred: string | undefined,
  ) {
    this.store = store;
  }
  resolve(): Promise<SessionResolution> {
    return Promise.resolve({
      ok: true,
      options: {
        baseUrl: this.url,
        timeoutSeconds: 10,
        onCall: (summary) => this.logs.push({ ...summary }),
      },
    });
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
    return this.preferred;
  }
  rememberModel(): void {
    // The tests read the model from the state.
  }
  newId(now: number): string {
    return newConversationId(now);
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

interface Setup {
  host: Host;
  session: ChatSession;
  bodies: ChatBody[];
  stub: Stub;
}

let counter = 0;

async function setup(
  mode: StubMode,
  options: {
    preferred?: string;
    send?: (body: ChatBody) => ChatResult | undefined;
    memoryGb?: number;
    defaultModel?: string;
  } = {},
): Promise<Setup> {
  counter += 1;
  const stub = await startStub({
    mode,
    ...(options.memoryGb === undefined ? {} : { memoryGb: options.memoryGb }),
    ...(options.defaultModel === undefined ? {} : { defaultModel: options.defaultModel }),
  });
  stubs.push(stub);
  const project = path.join(parent, `project-${counter}`);
  await fs.mkdir(path.join(project, "src"), { recursive: true });
  await fs.writeFile(path.join(project, "src", "main.py"), "def add(a, b):\n    return a + b\n");
  const store = new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  const host = new Host(store, new FakeWorkspace(project), stub.url, options.preferred);
  const bodies: ChatBody[] = [];
  const session = new ChatSession(host, {
    answerUpdateMs: 5,
    saveEveryMs: 20,
    pauses: { resendMs: 0, retryMs: [0, 0] },
    send: (connection, body, ...rest) => {
      bodies.push(JSON.parse(JSON.stringify(body)) as ChatBody);
      const scripted = options.send?.(body);
      return scripted !== undefined
        ? Promise.resolve(scripted)
        : streamChat(connection, body, ...rest);
    },
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  return { host, session, bodies, stub };
}

const READ = "[stub:agent-steps:src/main.py] look at it";

describe("the panel's model menu against a server that marks its range", () => {
  it("lists the range first, hides the unmarked cabinet alias, and starts on the default", async () => {
    const { host } = await setup("range-server");
    const state = host.lastState();
    assert.deepEqual(state.models, ["coder-small", "coder-mid", "cabinet-tested", "other-model"]);
    assert.deepEqual(state.range, [
      { id: "coder-small", profileGb: 8, rank: 1 },
      { id: "coder-mid", profileGb: 16, rank: 1 },
      { id: "cabinet-tested", profileGb: 16, rank: 2 },
    ]);
    assert.equal(state.model, "coder-mid");
    assert.ok(
      host.logs.some((record) => record.call === "health"),
      "the default was read",
    );
    assert.equal(JSON.stringify(host.logs).includes("cabinet-hidden"), false);
  });

  it("keeps the model last picked, without reading the health", async () => {
    const { host } = await setup("range-server", { preferred: "coder-mid" });
    assert.equal(host.lastState().model, "coder-mid");
    assert.equal(
      host.logs.some((record) => record.call === "health"),
      false,
    );
  });

  it("starts a new tab on the server's default model as well (Lot P6a)", async () => {
    const { host, session } = await setup("range-server");
    const second = new ChatSession(host);
    sessions.push(second);
    second.shareFrom(session);
    assert.equal(host.lastState().model, "coder-mid");
  });

  it("starts on the largest coder model the server's memory holds (D-119)", async () => {
    const { host } = await setup("range-server", { memoryGb: 128 });
    assert.equal(host.lastState().model, "coder-mid");
    const small = await setup("range-server", { memoryGb: 8 });
    assert.equal(small.host.lastState().model, "coder-small");
    const tiny = await setup("range-server", { memoryGb: 4 });
    assert.equal(tiny.host.lastState().model, "coder-mid", "none fits: the default's profile");
  });

  it("starts on the list's default_model without reading the health (D-121)", async () => {
    const { host, session } = await setup("range-server", {
      defaultModel: "coder-small",
      memoryGb: 128,
    });
    assert.equal(host.lastState().model, "coder-small", "the list wins over the memory");
    assert.equal(
      host.logs.some((record) => record.call === "health"),
      false,
    );
    const second = new ChatSession(host);
    sessions.push(second);
    second.shareFrom(session);
    assert.equal(host.lastState().model, "coder-small", "a new tab as well");
    const picked = await setup("range-server", {
      defaultModel: "coder-small",
      preferred: "coder-mid",
    });
    assert.equal(picked.host.lastState().model, "coder-mid", "the user's pick wins");
    const desk = await setup("range-server", { defaultModel: "cabinet-tested", memoryGb: 128 });
    assert.equal(desk.host.lastState().model, "coder-mid", "a cabinet default: D-119 decides");
    const gone = await setup("range-server", { defaultModel: "coder-gone" });
    assert.equal(gone.host.lastState().model, "coder-mid", "a default outside the menu");
  });

  it("reads default_model from the list, and nothing from an empty or odd value (D-121)", () => {
    const base = { ide_api: 1, features: {}, data: [{ id: "coder-medium" }] };
    assert.equal(
      parseModels({ ...base, default_model: "coder-medium" }).defaultModel,
      "coder-medium",
    );
    assert.equal("defaultModel" in parseModels({ ...base, default_model: "" }), false);
    assert.equal("defaultModel" in parseModels({ ...base, default_model: 3 }), false);
    assert.equal("defaultModel" in parseModels(base), false);
  });

  it("reads the server's memory from its health, and nothing from a bad value (D-119)", async () => {
    const stub = await startStub({ mode: "range-server", memoryGb: 128 });
    stubs.push(stub);
    assert.deepEqual(await getHealth({ baseUrl: stub.url, timeoutSeconds: 10 }), {
      defaultModel: STUB_RANGE_DEFAULT,
      memoryGb: 128,
    });
    const bad = await startStub({ mode: "range-server", memoryGb: -1 });
    stubs.push(bad);
    assert.deepEqual(await getHealth({ baseUrl: bad.url, timeoutSeconds: 10 }), {
      defaultModel: STUB_RANGE_DEFAULT,
    });
  });

  it("draws nothing new for a server that marks no range", async () => {
    const { host } = await setup("ok");
    const state = host.lastState();
    assert.equal(state.model, "cabinet-chat");
    assert.equal(state.range, undefined);
    assert.equal(state.effort, undefined);
    assert.equal(
      host.logs.some((record) => record.call === "health"),
      false,
    );
  });
});

describe("the reasoning level against the stub", () => {
  it("offers the model's levels, sends the one chosen on every step, and none for Auto", async () => {
    const { host, session, bodies } = await setup("range-server");
    await session.receive({ type: "selectModel", model: "coder-mid" });
    assert.deepEqual(host.lastState().effort, {
      levels: ["low", "medium", "high"],
      default: "low",
    });
    await session.receive({ type: "selectEffort", level: "max" });
    assert.equal(host.lastState().effort?.chosen, undefined, "a level the model does not offer");
    await session.receive({ type: "selectEffort", level: "high" });
    assert.equal(host.lastState().effort?.chosen, "high");
    await session.receive({ type: "send", text: READ });
    assert.ok(bodies.length >= 2);
    assert.ok(bodies.every((body) => body.reasoning_effort === "high"));
    const chats = host.logs.filter((record) => record.call === "chat");
    assert.ok(chats.length >= 2 && chats.every((record) => record.effort === "high"));
    assert.equal(host.lastState().notice, undefined, "the stub accepted the level");
    // Lesson 54: the saves on their way land before the file is read.
    await session.flush();
    await (host.store as FileStore).idle();
    const saved = (await (host.store as FileStore).load(host.lastState().conversationId ?? "")) as {
      effort?: string;
    };
    assert.equal(saved.effort, "high");
    await session.receive({ type: "selectEffort", level: null });
    bodies.length = 0;
    await session.receive({ type: "send", text: READ });
    assert.ok(bodies.length >= 1 && bodies.every((body) => !("reasoning_effort" in body)));
  });

  it("goes back to Auto when the model changes, and hides the row without levels", async () => {
    const { host, session } = await setup("range-server");
    await session.receive({ type: "selectModel", model: "coder-mid" });
    await session.receive({ type: "selectEffort", level: "medium" });
    await session.receive({ type: "selectModel", model: "coder-small" });
    assert.deepEqual(host.lastState().effort, { levels: ["off", "on"], default: "on" });
    await session.receive({ type: "selectModel", model: "other-model" });
    assert.equal(host.lastState().effort, undefined);
  });

  it("drops a level the server refuses, says so once, and sends the step without it", async () => {
    let refused = 0;
    const { host, session, bodies } = await setup("range-server", {
      send: (body) => {
        if (body.reasoning_effort !== undefined) {
          refused += 1;
          return {
            outcome: "failed",
            phase: "reading",
            code: "invalid_request",
            status: 422,
            durationMs: 1,
          };
        }
        return undefined;
      },
    });
    await session.receive({ type: "selectModel", model: "coder-mid" });
    await session.receive({ type: "selectEffort", level: "high" });
    await session.receive({ type: "send", text: READ });
    assert.equal(refused, 1);
    assert.equal(bodies[0]?.reasoning_effort, "high");
    assert.ok(bodies.slice(1).every((body) => body.reasoning_effort === undefined));
    const state = host.lastState();
    assert.equal(state.notice, MODEL_PANEL.effortRefused);
    assert.equal(state.effort?.chosen, undefined);
    const last = state.turns[state.turns.length - 1];
    assert.equal(last?.role === "assistant" ? last.failure : "", undefined, "the answer finished");
  });
});

describe("the server's hard cases against the stub", () => {
  it("says the engine is down instead of blaming the model, and reads the list again", async () => {
    const { host, session } = await setup("runtime-down");
    const state = host.lastState();
    assert.equal(state.notice, PANEL.runtimeDown);
    assert.equal(state.toolsNote, undefined);
    const before = host.logs.filter((record) => record.call === "models").length;
    await session.receive({ type: "send", text: "hello" });
    const after = host.logs.filter((record) => record.call === "models").length;
    assert.equal(after, before + 1, "the list is read again before the message");
    assert.deepEqual(state.models, ["coder-mid", "coder-small", "other-model"]);
    const last = host.lastState().turns.at(-1);
    assert.equal(
      last?.role === "assistant" ? last.failure : undefined,
      CODE_MESSAGES.provider_unreachable,
    );
  });

  it("says the server offers no model", async () => {
    const { host, session } = await setup("no-models");
    assert.deepEqual(host.lastState().models, []);
    await session.receive({ type: "send", text: "hello" });
    assert.equal(host.lastState().notice, PANEL.noModels);
  });

  it("says the server offers no model as soon as the list is read, before any message (Lot P8e)", async () => {
    const { host } = await setup("no-models");
    assert.deepEqual(host.lastState().models, []);
    assert.equal(host.lastState().notice, PANEL.noModels);
  });

  it("says both to the user of a Personal edition, who can act alone (Lot P6d)", async () => {
    for (const [mode, sentence] of [
      ["no-models", PANEL.noModelsPersonal],
      ["runtime-down", PANEL.runtimeDownPersonal],
    ] as const) {
      const { host, session } = await setup(mode);
      const found = host.resolve.bind(host);
      host.resolve = async () => ({ ...(await found()), edition: "personal" }) as SessionResolution;
      await session.refreshModels();
      await session.receive({ type: "send", text: "hello" });
      const last = host.lastState().turns.at(-1);
      const said = last?.role === "assistant" ? last.failure : host.lastState().notice;
      if (mode === "no-models") {
        assert.equal(said, sentence);
      } else {
        assert.equal(host.lastState().notice, sentence);
        assert.equal(said, describeCode("provider_unreachable", "personal"));
      }
    }
  });

  it("goes on by itself when the gateway answers again in the middle of a turn", async () => {
    let calls = 0;
    const { host, session } = await setup("ok", {
      send: () => {
        calls += 1;
        // The second request (the step after the first tool call) meets a gateway that restarts.
        return calls === 2
          ? { outcome: "failed", phase: "reading", code: "unreachable", durationMs: 1 }
          : undefined;
      },
    });
    await session.receive({ type: "selectModel", model: "cabinet-chat" });
    await session.receive({ type: "send", text: READ });
    const last = host.lastState().turns.at(-1);
    assert.ok(last?.role === "assistant");
    assert.equal(last.failure, undefined, "the answer finished");
    assert.ok(calls >= 3);
  });

  it("says a lost connection, not a failure of the engine, when it sends again (Lot P8e)", async () => {
    for (const code of ["unreachable", "stream_truncated"] as const) {
      let calls = 0;
      const { host, session } = await setup("ok", {
        send: () => {
          calls += 1;
          return calls === 2
            ? { outcome: "failed", phase: "reading", code, durationMs: 1 }
            : undefined;
        },
      });
      await session.receive({ type: "selectModel", model: "cabinet-chat" });
      await session.receive({ type: "send", text: READ });
      const last = host.lastState().turns.at(-1);
      assert.ok(last?.role === "assistant");
      assert.equal(last.failure, undefined, code);
      assert.equal(last.resendNote, undefined, code);
      assert.equal(host.lastState().notice, SERVER_PANEL.silentResent, code);
    }
  });

  it("fails at once when the server is unreachable before the first step", async () => {
    let calls = 0;
    const { host, session } = await setup("ok", {
      send: () => {
        calls += 1;
        return { outcome: "failed", phase: "reading", code: "unreachable", durationMs: 1 };
      },
    });
    await session.receive({ type: "send", text: "hello" });
    assert.equal(calls, 1);
    const last = host.lastState().turns.at(-1);
    assert.equal(last?.role === "assistant" ? last.failure : undefined, CODE_MESSAGES.unreachable);
  });
});

// The webview.

function viewState(overrides: Partial<ViewState> = {}): ViewState {
  return {
    conversationId: undefined,
    turns: [],
    phase: "idle",
    since: undefined,
    models: ["coder-small", "coder-mid", "other-model"],
    model: "coder-mid",
    history: [],
    notice: undefined,
    draft: undefined,
    ...overrides,
  };
}

function start(): FakeWindow {
  const page = fakeWindow();
  vm.runInNewContext(readText("media/panel.js"), page.sandbox);
  page.receive({ type: "labels", labels: labels(), maxChars: 1000, tooLong: "too long" });
  return page;
}

function one(page: FakeWindow, className: string): FakeElement {
  const found = page.app.byClass(className);
  assert.equal(found.length, 1, className);
  return found[0] as FakeElement;
}

function sent(page: FakeWindow): unknown[] {
  return page.posted.filter(
    (message) => !["ready", "draft"].includes((message as { type: string }).type),
  );
}

const RANGE = [
  { id: "coder-small", profileGb: 8, rank: 1 },
  { id: "coder-mid", profileGb: 16, rank: 1 },
];

describe("the webview's model menu", () => {
  it("groups the range at the top by alias alone, the others after", () => {
    const page = start();
    page.receive({ type: "state", state: viewState({ range: RANGE }) });
    const select = one(page, "model");
    const groups = select.children as FakeElement[];
    assert.equal(groups.length, 2);
    assert.equal((groups[0] as unknown as { label: string }).label, MODEL_PANEL.rangeGroup);
    assert.equal((groups[1] as unknown as { label: string }).label, MODEL_PANEL.otherGroup);
    const ranged = groups[0]?.children as FakeElement[];
    assert.deepEqual(
      ranged.map((option) => option.textContent),
      ["coder-small", "coder-mid"],
    );
    assert.deepEqual(
      ranged.map((option) => (option as unknown as { value: string }).value),
      ["coder-small", "coder-mid"],
    );
    assert.equal(ranged[0]?.title ?? "", "");
    assert.equal((ranged[1] as unknown as { selected: boolean }).selected, true);
    assert.deepEqual(
      (groups[1]?.children as FakeElement[]).map((option) => option.textContent),
      ["other-model"],
    );
  });

  it("draws the mode's word when the labels come after the state (P4a run)", () => {
    const page = fakeWindow();
    vm.runInNewContext(readText("media/panel.js"), page.sandbox);
    page.receive({ type: "state", state: viewState() });
    page.receive({ type: "labels", labels: labels(), maxChars: 1000, tooLong: "too long" });
    assert.equal(one(page, "mode-name").textContent, MODE_PANEL.modeManual);
  });

  it("keeps a flat list without a range", () => {
    const page = start();
    page.receive({ type: "state", state: viewState() });
    const options = one(page, "model").children as FakeElement[];
    assert.deepEqual(
      options.map((option) => option.textContent),
      ["coder-small", "coder-mid", "other-model"],
    );
  });
});

describe("the webview's Effort row", () => {
  const effort = { levels: ["low", "medium", "high"], default: "low", chosen: "high" };

  it("sits under the modes with Auto first, and posts the choice", () => {
    const page = start();
    page.receive({ type: "state", state: viewState({ effort }) });
    assert.match(one(page, "mode-chip").textContent, /Deep/);
    one(page, "mode-chip").dispatch("click");
    assert.equal(one(page, "mode-menu").hidden, false);
    assert.equal(page.app.byClass("mode-item").length, 4, "the four modes are unchanged");
    const levels = page.app.byClass("effort-level");
    assert.deepEqual(
      levels.map((item) => item.getAttribute("data-level")),
      ["", "low", "medium", "high"],
    );
    assert.deepEqual(
      levels.map((item) => item.textContent),
      ["Auto (Low)", "Fastlow", "Medium", "Deephigh"],
    );
    assert.equal(levels[3]?.getAttribute("aria-checked"), "true");
    levels[2]?.dispatch("click");
    assert.equal(one(page, "mode-menu").hidden, true);
    one(page, "mode-chip").dispatch("click");
    page.app.byClass("effort-level")[0]?.dispatch("click");
    assert.deepEqual(sent(page), [
      { type: "selectEffort", level: "medium" },
      { type: "selectEffort", level: null },
    ]);
  });

  it("is absent for a model without levels", () => {
    const page = start();
    page.receive({ type: "state", state: viewState() });
    one(page, "mode-chip").dispatch("click");
    assert.equal(page.app.byClass("effort-row").length, 0);
    assert.equal(page.app.byClass("effort-name").length, 0);
  });
});
