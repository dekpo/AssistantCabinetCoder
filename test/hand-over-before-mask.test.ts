/**
 * Lot R4 (D-149, step 4f): `coder-mini` writes back, as the texts of its next edits, whatever the
 * request shows in place of an earlier edit's texts: the marker (54 times in one run with the
 * refusal of step 4a), then the field of step 4c. With the option on, a request never carries an
 * earlier step without its texts: the open answer's steps before the newest are handed over in one
 * short text, the one P2w's last rung already writes. With it off, nothing changes.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import type { ChatResult, streamChat } from "../src/chat";
import type { ChatBody } from "../src/conversation";
import type { CallRecord } from "../src/log";
import type { HostMessage } from "../src/protocol";
import {
  ChatSession,
  HAND_OVER_BEFORE_MASK,
  type SessionHost,
  type SessionOptions,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import { HANDOVER_LEAD } from "../src/summary";
import type { EditDecision } from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { startStub, type Stub } from "./stub-gateway/stub";
import { readText } from "./support/repo";

let stub: Stub;
let parent: string;
const sessions: ChatSession[] = [];
const stores: FileStore[] = [];

before(async () => {
  stub = await startStub({});
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-handover-")));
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
  logged = 0;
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
    this.logged += record.call === undefined ? 0 : 1;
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
}

/**
 * A model that writes one edit out of proportion with the window (refused, and always sent without
 * its texts), then creates two small files, then says it is done.
 */
function script(bodies: ChatBody[]): NonNullable<SessionOptions["send"]> {
  let at = 0;
  return ((_options, body, handlers): Promise<ChatResult> => {
    bodies.push(JSON.parse(JSON.stringify(body)) as ChatBody);
    handlers.onFirstEvent();
    at += 1;
    if (at > 3) {
      handlers.onText("Done.");
      return Promise.resolve({ outcome: "complete", phase: "answering", durationMs: 1 });
    }
    const args =
      at === 1
        ? { path: "a.txt", old_text: "", new_text: "x".repeat(400_000) }
        : { path: `b${at}.txt`, old_text: "", new_text: "small\n" };
    return Promise.resolve({
      outcome: "complete",
      phase: "answering",
      durationMs: 1,
      toolCalls: [{ id: `call_${at}`, name: "propose_edit", arguments: JSON.stringify(args) }],
    });
  }) as typeof streamChat;
}

let counter = 0;

/** The requests of one message, as texts. */
async function requests(handOverBeforeMask?: boolean): Promise<string[]> {
  counter += 1;
  const project = path.join(parent, `project-${counter}`);
  await fs.mkdir(project, { recursive: true });
  const store = new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  const host = new Host(store, new Project(project));
  const bodies: ChatBody[] = [];
  const session = new ChatSession(host, {
    answerUpdateMs: 5,
    saveEveryMs: 20,
    send: script(bodies),
    ...(handOverBeforeMask === undefined ? {} : { handOverBeforeMask }),
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model: "cabinet-chat" });
  await session.receive({ type: "selectMode", mode: "edit" });
  await session.receive({ type: "send", text: "work" });
  await session.flush();
  assert.equal(bodies.length, 4);
  return bodies.map((body) => JSON.stringify(body.messages));
}

const MARKER = /edit text of 400000 characters left out/;

describe("the earlier steps handed over rather than sent without their texts", () => {
  it("is off for a session built without the option: the marker stays in every later request", async () => {
    assert.equal(HAND_OVER_BEFORE_MASK, false);
    const [, second, third, fourth] = await requests();
    for (const sent of [second, third, fourth]) {
      assert.match(sent ?? "", MARKER);
      assert.equal((sent ?? "").includes(HANDOVER_LEAD), false);
    }
  });

  it("keeps the newest step as it is, then hands the earlier ones over", async () => {
    const [, second, third, fourth] = await requests(true);
    // The step just made is the newest: its call is still there, with what it was told.
    assert.match(second ?? "", MARKER);
    assert.equal((second ?? "").includes(HANDOVER_LEAD), false);
    // One step later it is handed over: no marker, one line says what was not done.
    for (const sent of [third, fourth]) {
      assert.doesNotMatch(sent ?? "", MARKER);
      assert.ok((sent ?? "").includes(HANDOVER_LEAD));
      assert.match(
        sent ?? "",
        /Not done: propose_edit a\.txt: Not run: this call's arguments hold/,
      );
    }
    // The newest step of each request stays a call with its result.
    assert.match(third ?? "", /b2\.txt/);
    assert.match(fourth ?? "", /"tool_calls"/);
  });

  it("is a switch of the bench, off in the panel until its measure", () => {
    assert.match(
      readText("test/bench/context-bench.ts"),
      /handOverBeforeMask: step4\.has\("hand-over"\)/,
    );
    assert.doesNotMatch(readText("src/panel.ts"), /handOverBeforeMask/);
  });
});
