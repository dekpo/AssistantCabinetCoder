/**
 * Lot P9a (D-128): the model after a change of server. A user who never picked a model starts again
 * on the new server's start model; a model the user picked (in the menu, or saved in an earlier
 * session) is kept while the new server offers it. The panel keeps the address of the server whose
 * list it read last, so that a change made while the window was closed is seen after a reload.
 * Everything runs against two stub gateways on the loopback; no editor.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import type { CallRecord } from "../src/log";
import type { HostMessage, ViewState } from "../src/protocol";
import { ChatSession, type SessionHost, type SessionResolution } from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import { closeAgents } from "../src/transport";
import { startStub, type Stub, type StubMode } from "./stub-gateway/stub";

let parent = "";
const stubs: Stub[] = [];
const sessions: ChatSession[] = [];
const stores: FileStore[] = [];
let counter = 0;

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-server-change-")));
});

after(async () => {
  await Promise.all(sessions.map((session) => session.flush()));
  await Promise.all(stores.map((store) => store.idle()));
  await Promise.all(stubs.map((stub) => stub.close()));
  closeAgents();
  await fs.rm(parent, { recursive: true, force: true });
});

/** A host whose server address can change, and which keeps what the editor would keep. */
class Host implements SessionHost {
  readonly posted: HostMessage[] = [];
  readonly logs: CallRecord[] = [];
  now = 1_700_000_000_000;
  constructor(
    readonly store: ConversationStore,
    public url: string,
    public preferred: string | undefined,
    public server: string | undefined,
    private readonly remembers = true,
  ) {}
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
    return this.preferred;
  }
  rememberModel(model: string): void {
    if (this.remembers) {
      this.preferred = model;
    }
  }
  panelServer(): string | undefined {
    return this.server;
  }
  rememberPanelServer(address: string): void {
    this.server = address;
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

async function stub(mode: StubMode, defaultModel?: string): Promise<Stub> {
  const started = await startStub({
    mode,
    ...(defaultModel === undefined ? {} : { defaultModel }),
  });
  stubs.push(started);
  return started;
}

function newStore(): FileStore {
  counter += 1;
  const store = new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  return store;
}

async function open(host: Host): Promise<ChatSession> {
  const session = new ChatSession(host, { answerUpdateMs: 5, saveEveryMs: 20 });
  sessions.push(session);
  await session.receive({ type: "ready" });
  await session.refreshModels();
  return session;
}

describe("the model after a change of server (D-128)", () => {
  it("starts again on the new server's default when the user never picked one", async () => {
    const pc = await stub("range-server", "coder-small");
    const mac = await stub("range-server", "coder-mid");
    const host = new Host(newStore(), pc.url, undefined, undefined);
    const session = await open(host);
    assert.equal(host.lastState().model, "coder-small");
    assert.equal(host.server, pc.url, "the address of the list is kept");

    host.url = mac.url;
    await session.refreshModels();
    assert.equal(host.lastState().model, "coder-mid", "the new server's default");
    assert.equal(host.server, mac.url);
    assert.equal(host.preferred, undefined, "nothing is saved as the user's pick");
  });

  it("keeps a model the user picked while the new server offers it", async () => {
    const pc = await stub("range-server", "coder-small");
    const mac = await stub("range-server", "coder-mid");
    const host = new Host(newStore(), pc.url, undefined, undefined);
    const session = await open(host);
    await session.receive({ type: "selectModel", model: "coder-small" });
    assert.equal(host.preferred, "coder-small");

    host.url = mac.url;
    await session.refreshModels();
    assert.equal(host.lastState().model, "coder-small");
  });

  it("keeps a pick of this session even when the editor saved none", async () => {
    const pc = await stub("range-server", "coder-small");
    const mac = await stub("range-server", "coder-mid");
    const host = new Host(newStore(), pc.url, undefined, undefined, false);
    const session = await open(host);
    await session.receive({ type: "selectModel", model: "other-model" });

    host.url = mac.url;
    await session.refreshModels();
    assert.equal(host.lastState().model, "other-model");
  });

  it("goes to the new server's default when the model picked is not offered there", async () => {
    const pc = await stub("ok");
    const mac = await stub("range-server", "coder-mid");
    const host = new Host(newStore(), pc.url, undefined, undefined);
    const session = await open(host);
    await session.receive({ type: "selectModel", model: "cabinet-chat" });
    assert.equal(host.lastState().model, "cabinet-chat");

    host.url = mac.url;
    await session.refreshModels();
    assert.equal(host.lastState().model, "coder-mid");
    assert.equal(host.preferred, "cabinet-chat", "the pick stays saved for a server that has it");
  });

  it("reads a value saved by an earlier version as the user's pick", async () => {
    const pc = await stub("range-server", "coder-small");
    const mac = await stub("range-server", "coder-mid");
    // Version 1.0.0 saved only the user's picks, as a bare model name, and no address.
    const host = new Host(newStore(), mac.url, "coder-small", pc.url);
    await open(host);
    assert.equal(host.lastState().model, "coder-small");
  });

  it("sees a change of server made while the window was closed", async () => {
    const pc = await stub("range-server", "coder-small");
    const mac = await stub("range-server", "coder-mid");
    const store = newStore();
    const first = new Host(store, pc.url, undefined, undefined);
    const session = await open(first);
    await session.receive({ type: "send", text: "hello" });
    await session.flush();
    assert.equal(first.lastState().model, "coder-small");

    // The window is reloaded on the other server: the saved conversation was on coder-small.
    const second = new Host(store, mac.url, undefined, first.server);
    const again = new ChatSession(second, { answerUpdateMs: 5, saveEveryMs: 20 });
    sessions.push(again);
    await again.start();
    await again.receive({ type: "ready" });
    await again.refreshModels();
    assert.equal(second.lastState().turns.length > 0, true, "the conversation is open");
    assert.equal(second.lastState().model, "coder-mid");
  });

  it("starts a tab opened on the earlier server again as well", async () => {
    const pc = await stub("range-server", "coder-small");
    const mac = await stub("range-server", "coder-mid");
    const host = new Host(newStore(), pc.url, undefined, undefined);
    const session = await open(host);
    const tab = new ChatSession(host);
    sessions.push(tab);
    tab.shareFrom(session);
    assert.equal(host.lastState().model, "coder-small");

    host.url = mac.url;
    await session.refreshModels();
    tab.shareFrom(session);
    assert.equal(host.lastState().model, "coder-mid");
  });

  it("keeps the model when the same server's list is read again", async () => {
    const pc = await stub("range-server", "coder-small");
    const host = new Host(newStore(), pc.url, undefined, undefined);
    const session = await open(host);
    assert.equal(host.lastState().model, "coder-small");
    await session.refreshModels();
    assert.equal(host.lastState().model, "coder-small");
  });
});
