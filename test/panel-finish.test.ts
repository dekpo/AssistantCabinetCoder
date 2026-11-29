/**
 * Lot P1, the panel finished: the copy icon of code blocks (the message, the text taken from the
 * extension's own conversation, never from the page), the List line of the workspace folder, the
 * stop flag and the model's maximum window of server D-101, read from the model list.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { parseModels, getModels } from "../src/client";
import type { CallRecord } from "../src/log";
import { AGENT_PANEL, PANEL, describeOverflow } from "../src/messages";
import {
  MAX_COPY_INDEX,
  parseWebviewMessage,
  type HostMessage,
  type ViewState,
  type ViewTurn,
} from "../src/protocol";
import {
  ChatSession,
  codeBlocksOf,
  folderNameOf,
  viewCall,
  viewTurn,
  type SessionHost,
  type SessionResolution,
} from "../src/session";
import { FileStore, newConversationId } from "../src/store";
import { closeAgents } from "../src/transport";
import {
  STUB_MAX_CONTEXT_WINDOWS,
  STUB_MODES,
  SCENARIOS,
  startStub,
  type Stub,
} from "./stub-gateway/stub";

let parent: string;
let stub: Stub;
let newer: Stub;
const sessions: ChatSession[] = [];
const stores: FileStore[] = [];

before(async () => {
  parent = await fs.mkdtemp(path.join(os.tmpdir(), "acc-finish-"));
  stub = await startStub({});
  newer = await startStub({ mode: "newer-server", slowFirstByteMs: 3000 });
});

after(async () => {
  await Promise.all(sessions.map((session) => session.flush()));
  await Promise.all(stores.map((store) => store.idle()));
  await stub.close();
  await newer.close();
  closeAgents();
  await fs.rm(parent, { recursive: true, force: true });
});

class Host implements SessionHost {
  readonly posted: HostMessage[] = [];
  readonly logs: CallRecord[] = [];
  readonly copied: string[] = [];
  now = 1_700_000_000_000;
  constructor(
    readonly store: FileStore,
    private readonly url: string,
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
    return undefined;
  }
  rememberModel(): void {}
  newId(now: number): string {
    return newConversationId(now);
  }
  clock(): number {
    this.now += 1;
    return this.now;
  }
  copyText(text: string): Promise<void> {
    this.copied.push(text);
    return Promise.resolve();
  }
  lastState(): ViewState {
    const states = this.posted.filter((message) => message.type === "state");
    const last = states[states.length - 1];
    assert.ok(last !== undefined && last.type === "state");
    return last.state;
  }
}

let counter = 0;

async function setup(url = stub.url): Promise<{ host: Host; session: ChatSession }> {
  counter += 1;
  const store = new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  const host = new Host(store, url);
  const session = new ChatSession(host, { answerUpdateMs: 5, saveEveryMs: 20 });
  sessions.push(session);
  await session.receive({ type: "ready" });
  return { host, session };
}

function assistant(turn: ViewTurn | undefined): Extract<ViewTurn, { role: "assistant" }> {
  assert.ok(turn !== undefined && turn.role === "assistant");
  return turn;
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

describe("the copyCode message", () => {
  it("is accepted with a turn and a block index only", () => {
    assert.deepEqual(parseWebviewMessage({ type: "copyCode", turn: 1, block: 0 }), {
      type: "copyCode",
      turn: 1,
      block: 0,
    });
    assert.deepEqual(parseWebviewMessage({ type: "copyCode", turn: 0, block: MAX_COPY_INDEX }), {
      type: "copyCode",
      turn: 0,
      block: MAX_COPY_INDEX,
    });
  });

  it("is dropped with text, a missing or extra field, or an index that is not a small whole number", () => {
    for (const message of [
      { type: "copyCode", turn: 1 },
      { type: "copyCode", turn: 1, block: 0, text: "x" },
      { type: "copyCode", turn: -1, block: 0 },
      { type: "copyCode", turn: 1.5, block: 0 },
      { type: "copyCode", turn: "1", block: 0 },
      { type: "copyCode", turn: 1, block: MAX_COPY_INDEX + 1 },
      { type: "copyCode", turn: Number.NaN, block: 0 },
      { type: "copyCode", turn: 1, block: null },
    ]) {
      assert.equal(parseWebviewMessage(message), undefined, JSON.stringify(message));
    }
  });
});

describe("the code blocks of a turn", () => {
  it("come from the steps first, then from the final text, as the webview draws them", () => {
    const blocks = codeBlocksOf({
      role: "assistant",
      text: "Done:\n```\nfinal\n```",
      at: 1,
      model: "m",
      state: "complete",
      steps: [
        { text: "```js\nfirst\n```\nthen\n```\nsecond\n```", calls: [] },
        { text: "no code", calls: [] },
      ],
    });
    assert.deepEqual(blocks, ["first", "second", "final"]);
    assert.deepEqual(codeBlocksOf({ role: "user", text: "```\nmine\n```", at: 1 }), []);
  });
});

describe("copying a code block in the session", () => {
  it("copies the block the click names, from the extension's own conversation", async () => {
    const { host, session } = await setup();
    await session.receive({ type: "send", text: "[stub:table] show" });
    assert.equal(host.lastState().phase, "idle");
    await session.receive({ type: "copyCode", turn: 1, block: 0 });
    await session.receive({ type: "copyCode", turn: 1, block: 1 });
    assert.deepEqual(host.copied, ["def add(a, b):\n    return a + b", "copied from the stub"]);
  });

  it("copies nothing for a user's turn, a missing turn or a missing block, and logs nothing", async () => {
    const { host, session } = await setup();
    await session.receive({ type: "send", text: "[stub:table] show" });
    const logged = host.logs.length;
    for (const [turn, block] of [
      [0, 0],
      [1, 2],
      [5, 0],
    ] as const) {
      await session.receive({ type: "copyCode", turn, block });
    }
    assert.deepEqual(host.copied, []);
    assert.equal(host.logs.length, logged, "a copy writes no log line");
  });

  it("draws the table of the answer as a table block", async () => {
    const { host, session } = await setup();
    await session.receive({ type: "send", text: "[stub:table] show" });
    const answer = assistant(host.lastState().turns[1]);
    assert.deepEqual(
      answer.blocks.map((block) => block.kind),
      ["paragraph", "table", "code", "code"],
    );
  });
});

describe("the List line of the workspace folder", () => {
  const listing = (args: string) => ({
    id: "c1",
    name: "list_files",
    arguments: args,
    status: "done" as const,
    note: "3 entries",
  });

  it("shows the folder's name for the folder itself, never a lone dot", () => {
    for (const args of ["{}", '{"path":""}', '{"path":"."}', '{"path":"./"}', '{"path":" . "}']) {
      assert.equal(viewCall(listing(args), false, "my-project").target, "my-project", args);
      assert.equal(viewCall(listing(args)).target, AGENT_PANEL.projectFolder, args);
    }
    assert.equal(viewCall(listing('{"path":"src"}'), false, "my-project").target, "src");
    assert.equal(viewCall(listing('{"path":"./src"}'), false, "my-project").target, "./src");
  });

  it("names a folder from an absolute path on macOS, Linux and Windows", () => {
    assert.equal(folderNameOf("/Users/someone/work/my-project"), "my-project");
    assert.equal(folderNameOf("/Users/someone/work/my-project/"), "my-project");
    assert.equal(folderNameOf("C:\\Users\\someone\\my-project"), "my-project");
    assert.equal(folderNameOf("/"), undefined);
    assert.equal(folderNameOf("C:\\"), undefined);
  });
});

describe("the server's D-101 in the model list", () => {
  it("reads the stop flag and each model's maximum when the server sends them", () => {
    const result = parseModels({
      ide_api: 1,
      features: { stop_at_every_stage: true },
      data: [
        { id: "a", context_window: 32768, max_context_window: 131072 },
        { id: "b", context_window: 32768, max_context_window: null },
        { id: "c", context_window: 32768, max_context_window: "big" },
        { id: "d", context_window: 32768 },
      ],
    });
    assert.equal(result.features.stopAtEveryStage, true);
    assert.deepEqual(
      result.models.map((model) => [model.id, model.maxContextWindow]),
      [
        ["a", 131072],
        ["b", null],
        ["c", null],
        ["d", undefined],
      ],
    );
    assert.equal("maxContextWindow" in (result.models[3] ?? {}), false, "absent, not known");
  });

  it("leaves the flag not known when the server does not say, or says it badly", () => {
    for (const features of [undefined, {}, { stop_at_every_stage: "yes" }]) {
      const result = parseModels({ ide_api: 1, features, data: [] });
      assert.equal(result.features.stopAtEveryStage, undefined);
      assert.equal("stopAtEveryStage" in result.features, false);
    }
    assert.equal(
      parseModels({ ide_api: 1, features: { stop_at_every_stage: false }, data: [] }).features
        .stopAtEveryStage,
      false,
    );
  });

  it("is what the stub's newer-server mode sends", async () => {
    assert.ok(STUB_MODES.includes("newer-server"));
    assert.ok(SCENARIOS.includes("table"));
    const result = await getModels({ baseUrl: newer.url, timeoutSeconds: 5 });
    assert.equal(result.features.stopAtEveryStage, true);
    for (const model of result.models) {
      assert.equal(model.maxContextWindow, STUB_MAX_CONTEXT_WINDOWS[model.id]);
    }
    const older = await getModels({ baseUrl: stub.url, timeoutSeconds: 5 });
    assert.equal(older.features.stopAtEveryStage, undefined);
    assert.ok(older.models.every((model) => !("maxContextWindow" in model)));
  });
});

describe("the note after a stop before the first word", () => {
  const stopped = {
    role: "assistant" as const,
    text: "",
    at: 1,
    model: "m",
    state: "stopped" as const,
    stoppedWhile: "reading" as const,
  };

  it("is the plain Stopped. when the server stops at every stage", () => {
    assert.equal(
      assistant(viewTurn(stopped, undefined, { stopAtEveryStage: true })).note,
      "stoppedAnswering",
    );
  });

  it("keeps the older-server sentence when the flag is false or not known", () => {
    assert.equal(assistant(viewTurn(stopped)).note, "stoppedReading");
    assert.equal(
      assistant(viewTurn(stopped, undefined, { stopAtEveryStage: false })).note,
      "stoppedReading",
    );
  });

  it("is Stopped. in a session against a server that says so", async () => {
    const { host, session } = await setup(newer.url);
    const sending = session.receive({ type: "send", text: "[stub:slow] new text 1" });
    await until(() => host.lastState().phase === "reading");
    session.stop();
    await sending;
    const answer = assistant(host.lastState().turns[1]);
    assert.equal(answer.note, "stoppedAnswering");
    assert.equal(PANEL.stoppedAnswering, "Stopped.");
  });
});

describe("the overflow sentence with the model's maximum", () => {
  const numbers = { kind: "tokens" as const, estimatedTokens: 50500, contextWindow: 32768 };

  it("says the window can be raised up to the maximum, with the model's alias", () => {
    const text = describeOverflow(numbers, { alias: "gpt-oss:20b", maxContextWindow: 131072 });
    assert.match(text, /about 50500 tokens for a window of 32768 tokens/);
    assert.match(text, /up to its maximum of 131072 tokens/);
    assert.match(text, /cabinet models context gpt-oss:20b <tokens>/);
  });

  it("says the window cannot be raised when it is already the maximum", () => {
    const text = describeOverflow(numbers, { alias: "m", maxContextWindow: 32768 });
    assert.match(text, /already this model's maximum \(32768 tokens\)/);
    assert.equal(text.includes("cabinet models context"), false);
  });

  it("is unchanged when the maximum is not known", () => {
    const plain = describeOverflow(numbers);
    assert.equal(describeOverflow(numbers, { alias: "m", maxContextWindow: null }), plain);
    assert.match(plain, /up to the model's own maximum, with: cabinet models context <model>/);
  });

  it("is shown under a refused answer of a model whose maximum is larger", async () => {
    const { host, session } = await setup(newer.url);
    await session.receive({ type: "send", text: "[stub:refuse:context_too_large] new text 2" });
    const answer = assistant(host.lastState().turns[1]);
    assert.equal(
      answer.failure,
      describeOverflow(numbers, { alias: "cabinet-chat", maxContextWindow: 131072 }),
    );
  });
});
