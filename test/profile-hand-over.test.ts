/**
 * Lot R6 (D-151, the owner's yes on D-150 point 7): the hand-over before a masked call (D-149,
 * step 4f) follows the model's profile. A session that reads profiles hands the earlier steps
 * over for a `careful` model (the 8 GB models write the panel's marker back as the text of their
 * next edit) and not for a `full` one (`qwen4:35b-a3b` never wrote it); the option set to `true`
 * (the bench's word `hand-over`) forces it for every model; a session that reads no profile and
 * has no option stays as it was.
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
import { MEASURED_PROFILES, modelProfileOf, PROFILES } from "../src/profiles";
import {
  ChatSession,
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
  stub = await startStub({ mode: "profiles-server" });
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-profile-handover-")));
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

/** The requests of one message to a model, as texts. */
async function requests(
  model: string,
  options: Pick<SessionOptions, "modelProfiles" | "handOverBeforeMask">,
): Promise<string[]> {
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
    ...options,
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model });
  await session.receive({ type: "selectMode", mode: "edit" });
  await session.receive({ type: "send", text: "work" });
  await session.flush();
  assert.equal(bodies.length, 4);
  assert.equal(bodies[0]?.model, model);
  return bodies.map((body) => JSON.stringify(body.messages));
}

const MARKER = /edit text of 400000 characters left out/;

function handedOver(sent: string[]): void {
  const [, second, third, fourth] = sent;
  // The newest step stays a call; one step later it is told in the short text.
  assert.match(second ?? "", MARKER);
  for (const request of [third, fourth]) {
    assert.doesNotMatch(request ?? "", MARKER);
    assert.ok((request ?? "").includes(HANDOVER_LEAD));
  }
}

function masked(sent: string[]): void {
  const [, second, third, fourth] = sent;
  for (const request of [second, third, fourth]) {
    assert.match(request ?? "", MARKER);
    assert.equal((request ?? "").includes(HANDOVER_LEAD), false);
  }
}

describe("the hand-over before a masked call, by the model's profile", () => {
  it("is a switch of each profile: careful on, full off", () => {
    assert.equal(PROFILES.careful.handOver, true);
    assert.equal(PROFILES.full.handOver, false);
    for (const model of ["coder-compact", "coder-mini", "coder-medium", "a-model-never-measured"]) {
      assert.equal(modelProfileOf(model).handOver, true, model);
    }
    for (const model of ["coder-xl", "qwen4:35b-a3b", "coder-large", "cabinet-xxl"]) {
      assert.equal(MEASURED_PROFILES[model], "full", model);
      assert.equal(modelProfileOf(model).handOver, false, model);
    }
  });

  it("hands over for a careful model when the session reads profiles", async () => {
    handedOver(await requests("coder-medium", { modelProfiles: true }));
  });

  it("keeps the history of a full model when the session reads profiles", async () => {
    masked(await requests("coder-large", { modelProfiles: true }));
  });

  it("is forced for every model by the option, as the bench's word does", async () => {
    handedOver(await requests("coder-large", { modelProfiles: true, handOverBeforeMask: true }));
    handedOver(await requests("coder-large", { handOverBeforeMask: true }));
  });

  it("takes the profile's word when the option is false, as the bench without its word", async () => {
    handedOver(await requests("coder-medium", { modelProfiles: true, handOverBeforeMask: false }));
    masked(await requests("coder-large", { modelProfiles: true, handOverBeforeMask: false }));
  });

  it("changes nothing for a session that reads no profile", async () => {
    masked(await requests("coder-medium", {}));
  });

  it("is read from the profile, never passed by the panel; the bench keeps its word", () => {
    assert.doesNotMatch(readText("src/panel.ts"), /handOverBeforeMask/);
    assert.match(readText("src/panel.ts"), /modelProfiles: true/);
    assert.match(readText("src/session.ts"), /this\.handsOver\(model\) &&/);
    assert.match(
      readText("test/bench/context-bench.ts"),
      /handOverBeforeMask: step4\.has\("hand-over"\)/,
    );
  });
});
