/**
 * Lot R4 (D-149, step 4b): `coder-compact`'s mission fell back to one requirement in three missions
 * of four because its decomposition ended its object with `}]` and no `}`, or wrote `depends_on`
 * as numbers. With the option on, those two faults are read; anything else stays a fault. First
 * the pure reading, then the panel: the option on and off, and the mission it makes.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import type { ChatResult, streamChat } from "../src/chat";
import type { ChatBody } from "../src/conversation";
import { DECOMPOSITION_LEAD, closedAtEnd, readDecomposition } from "../src/ledger";
import type { CallRecord } from "../src/log";
import type { HostMessage, ViewState } from "../src/protocol";
import {
  ChatSession,
  TOLERANT_DECOMPOSITION,
  type SessionHost,
  type SessionOptions,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import type { EditDecision } from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { startStub, type Stub } from "./stub-gateway/stub";
import { readText } from "./support/repo";

const item = (text: string, sentence: number, depends = "[]"): string =>
  `{"text":"${text}","priority":"must","depends_on":${depends},"acceptance":["done"],"files":[],"sentences":[${sentence}]}`;
const THREE = [item("first", 1), item("second", 2, "[1]"), item("third", 3, "[1,2]")];
/** The answer as `coder-compact` wrote it: the object's closing brace missing. */
const UNCLOSED = `{"requirements":[${THREE.join(",")}]`;
const NUMBERS = `{"requirements":[${THREE.join(",")}]}`;
const STRINGS = `{"requirements":[${[item("first", 1), item("second", 2, '["R1"]'), item("third", 3, '["R1","R2"]')].join(",")}]}`;

describe("the decomposition read tolerantly", () => {
  it("closes what the answer left open at its end, and nothing else", () => {
    assert.equal(closedAtEnd(UNCLOSED), `${UNCLOSED}}`);
    assert.equal(closedAtEnd('{"a":[1,{"b":2}'), '{"a":[1,{"b":2}]}');
    assert.equal(closedAtEnd('{"a":1}'), undefined, "nothing open");
    assert.equal(closedAtEnd('{"a":"text'), undefined, "ends inside a string");
    assert.equal(closedAtEnd('{"a":1}}'), undefined, "a closer that matches nothing");
    assert.equal(closedAtEnd('{"a":[1}'), undefined, "a closer that matches another opener");
    assert.equal(closedAtEnd('{"a":"} ]","b":['), '{"a":"} ]","b":[]}', "brackets in a string");
    assert.equal(closedAtEnd('{"a":"say \\"{\\"","b":['), '{"a":"say \\"{\\"","b":[]}');
  });

  it("reads an unclosed answer and numbers in depends_on with the option, never without it", () => {
    for (const answer of [UNCLOSED, NUMBERS]) {
      const strict = readDecomposition(answer, 3);
      assert.equal(strict.ok, false, answer);
      const tolerant = readDecomposition(answer, 3, true);
      assert.ok(tolerant.ok, answer);
      if (tolerant.ok) {
        assert.equal(tolerant.requirements.length, 3);
        assert.deepEqual(
          tolerant.requirements.map((requirement) => requirement.dependsOn),
          [[], [0], [0, 1]],
        );
      }
    }
    assert.deepEqual(readDecomposition(UNCLOSED, 3), { ok: false, fault: "not_json" });
    assert.deepEqual(readDecomposition(NUMBERS, 3), { ok: false, fault: "shape" });
  });

  it("reads the strings the contract asks for the same, with or without the option", () => {
    const strict = readDecomposition(STRINGS, 3);
    const tolerant = readDecomposition(STRINGS, 3, true);
    assert.ok(strict.ok);
    assert.deepEqual(tolerant, strict);
  });

  it("stays a fault for every other mistake", () => {
    const broken = `{"requirements":[${item("a", 1)} ${item("b", 2)}]`;
    assert.deepEqual(readDecomposition(broken, 3, true), { ok: false, fault: "not_json" });
    assert.deepEqual(readDecomposition(`${UNCLOSED}}}`, 3, true), { ok: false, fault: "not_json" });
    // A number that names no requirement, a fraction, a text that is neither: faults as before.
    const bad = (depends: string): string =>
      `{"requirements":[${item("a", 1)},${item("b", 2, depends)}]}`;
    assert.deepEqual(readDecomposition(bad("[5]"), 3, true), { ok: false, fault: "dependency" });
    assert.deepEqual(readDecomposition(bad("[2]"), 3, true), { ok: false, fault: "dependency" });
    assert.deepEqual(readDecomposition(bad("[1.5]"), 3, true), { ok: false, fault: "shape" });
    assert.deepEqual(readDecomposition(bad("[true]"), 3, true), { ok: false, fault: "shape" });
    assert.deepEqual(readDecomposition(bad("1"), 3, true), { ok: false, fault: "shape" });
    // The sentence numbers are still checked.
    assert.deepEqual(readDecomposition(`{"requirements":[${item("a", 9)}]`, 3, true), {
      ok: false,
      fault: "sentence",
    });
  });
});

// The panel, with a scripted model.

let parent: string;
let stub: Stub;
const stores: FileStore[] = [];
const sessions: ChatSession[] = [];

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-tolerant-")));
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

class Project implements SessionWorkspace {
  readonly fs = nodeWorkspaceFs;
  constructor(readonly root: string) {}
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
  applyProposal(): Promise<EditDecision> {
    return Promise.resolve("applied");
  }
}

class Host implements SessionHost {
  readonly posted: HostMessage[] = [];
  readonly logs: CallRecord[] = [];
  now = 1_700_000_000_000;
  constructor(
    readonly store: ConversationStore,
    readonly workspace: Project,
  ) {}
  resolve(): Promise<SessionResolution> {
    return Promise.resolve({ ok: true, options: { baseUrl: stub.url, timeoutSeconds: 10 } });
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
    this.now += 1;
    return this.now;
  }
  state(): ViewState {
    const last = this.posted.filter((message) => message.type === "state").pop();
    assert.ok(last !== undefined && last.type === "state");
    return last.state;
  }
}

/** A model that answers every decomposition request with `answer`, and every step with a text. */
function model(answer: string, lists: ChatBody[]): NonNullable<SessionOptions["send"]> {
  return ((_options, body, handlers, _signal, log): Promise<ChatResult> => {
    handlers.onFirstEvent();
    log({ call: "chat", durationMs: 1, status: 200 });
    const copy = JSON.parse(JSON.stringify(body)) as ChatBody;
    if (String(copy.messages[0]?.content ?? "").startsWith(DECOMPOSITION_LEAD)) {
      lists.push(copy);
      handlers.onText(answer);
    } else {
      handlers.onText("Done.");
    }
    return Promise.resolve({
      outcome: "complete",
      phase: "answering",
      durationMs: 1,
      finish: "stop",
    });
  }) as typeof streamChat;
}

let counter = 0;

async function mission(answer: string, tolerant: boolean | undefined) {
  counter += 1;
  const root = path.join(parent, `project-${counter}`);
  await fs.mkdir(root, { recursive: true });
  const store = new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  const host = new Host(store, new Project(root));
  const lists: ChatBody[] = [];
  const session = new ChatSession(host, {
    answerUpdateMs: 5,
    saveEveryMs: 20,
    send: model(answer, lists),
    pauses: { resendMs: 0, retryMs: [0, 0] },
    sleep: () => Promise.resolve(),
    offerMission: true,
    ...(tolerant === undefined ? {} : { tolerantDecomposition: tolerant }),
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model: "cabinet-chat" });
  await session.receive({ type: "selectMode", mode: "edit" });
  await session.receive({
    type: "send",
    text: "Change a to 2 in src/a.js. Change b to 2 in src/b.js. Add a comment to src/a.js.",
  });
  const logged = host.logs.filter((record) => record.call === "mission");
  return { lists, logged, view: host.state().mission };
}

describe("the panel's mission with a decomposition left open", () => {
  it("falls back to one requirement without the option, after its two tries", async () => {
    assert.equal(TOLERANT_DECOMPOSITION, false);
    const without = await mission(UNCLOSED, undefined);
    assert.equal(without.lists.length, 2, "asked twice");
    assert.equal(without.logged[0]?.requirements, 1);
    assert.equal(without.logged[0]?.fallback, 1);
  });

  it("makes the three requirements at the first try with the option", async () => {
    for (const answer of [UNCLOSED, NUMBERS]) {
      const withIt = await mission(answer, true);
      assert.equal(withIt.lists.length, 1, "asked once");
      assert.equal(withIt.logged[0]?.requirements, 3);
      assert.equal(withIt.logged[0]?.fallback, undefined);
      assert.equal(withIt.logged[0]?.attempts, 1);
    }
  });

  it("is on in the panel; the bench turns it on with --step4 tolerant, so it is measured alone", () => {
    assert.match(readText("src/panel.ts"), /\btolerantDecomposition: true,/);
    assert.match(
      readText("test/bench/context-bench.ts"),
      /tolerantDecomposition: step4\.has\("tolerant"\),/,
    );
  });
});
