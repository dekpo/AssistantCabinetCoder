/**
 * Lot R4 (D-149, step 4c): `coder-mini` wrote the marker the panel puts in place of an earlier
 * edit's text (`[edit text of N characters left out]`) as the text of its next edits, with sizes of
 * its own, and went on after the panel refused them (54 times in one run of task 50). What stands
 * in the place of a text is read as a text. With the option on, an earlier edit's long texts leave
 * the request with nothing in their place, and the call says so with a field no text can hold;
 * with it off, nothing changes.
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
  MASK_WITHOUT_NOTE,
  type SessionHost,
  type SessionOptions,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import {
  TEXTS_NOT_REPEATED,
  isLeftOutText,
  maskedArguments,
  type EditDecision,
} from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { startStub, type Stub } from "./stub-gateway/stub";
import { readText } from "./support/repo";

const LONG = "x".repeat(500);

describe("an earlier edit's texts taken out without a marker", () => {
  it("keeps the marker when the option is off, as before", () => {
    const edit = JSON.stringify({ path: "a.txt", old_text: LONG, new_text: LONG });
    assert.equal(
      maskedArguments("propose_edit", edit, 8192),
      maskedArguments("propose_edit", edit, 8192, false),
    );
    const fields = JSON.parse(maskedArguments("propose_edit", edit, 8192)) as Record<
      string,
      string
    >;
    assert.equal(isLeftOutText(fields["old_text"] ?? ""), true);
    assert.equal(isLeftOutText(fields["new_text"] ?? ""), true);
  });

  it("takes the long texts out and says so with a field no text can hold", () => {
    const edit = JSON.stringify({ path: "a.txt", old_text: LONG, new_text: LONG });
    const masked = maskedArguments("propose_edit", edit, 8192, true);
    assert.deepEqual(JSON.parse(masked), { path: "a.txt", [TEXTS_NOT_REPEATED]: true });
    assert.doesNotMatch(masked, /left out/);
    assert.doesNotMatch(masked, /\[/);
  });

  it("keeps a short text as it is, and the path", () => {
    const edit = JSON.stringify({ path: "a.txt", old_text: "one", new_text: LONG });
    assert.deepEqual(JSON.parse(maskedArguments("propose_edit", edit, 8192, true)), {
      path: "a.txt",
      old_text: "one",
      [TEXTS_NOT_REPEATED]: true,
    });
    const short = JSON.stringify({ path: "a.txt", old_text: "one", new_text: "two" });
    assert.equal(maskedArguments("propose_edit", short, 8192, true), short);
  });

  it("says the same of an edit it cannot read or that stays too long", () => {
    const broken = `{"path":"a.txt","old_text":"${"y".repeat(9000)}`;
    assert.deepEqual(JSON.parse(maskedArguments("propose_edit", broken, 8192, true)), {
      [TEXTS_NOT_REPEATED]: true,
    });
    const wide = JSON.stringify({ path: "a.txt", old_text: LONG, extra: "z".repeat(9000) });
    assert.deepEqual(JSON.parse(maskedArguments("propose_edit", wide, 8192, true)), {
      path: "a.txt",
      [TEXTS_NOT_REPEATED]: true,
    });
  });

  it("changes nothing for another tool", () => {
    const search = JSON.stringify({ query: "q".repeat(9000) });
    assert.equal(
      maskedArguments("search_text", search, 8192, true),
      maskedArguments("search_text", search, 8192),
    );
    const read = JSON.stringify({ path: "a.txt" });
    assert.equal(maskedArguments("read_file", read, 8192, true), read);
  });
});

let stub: Stub;
let parent: string;
const sessions: ChatSession[] = [];
const stores: FileStore[] = [];

before(async () => {
  stub = await startStub({});
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-nonote-")));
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

/** A model that writes one edit out of proportion with the window, then says it is done. */
function script(bodies: ChatBody[]): NonNullable<SessionOptions["send"]> {
  let at = 0;
  return ((_options, body, handlers): Promise<ChatResult> => {
    bodies.push(JSON.parse(JSON.stringify(body)) as ChatBody);
    handlers.onFirstEvent();
    at += 1;
    if (at > 1) {
      handlers.onText("Done.");
      return Promise.resolve({ outcome: "complete", phase: "answering", durationMs: 1 });
    }
    return Promise.resolve({
      outcome: "complete",
      phase: "answering",
      durationMs: 1,
      toolCalls: [
        {
          id: "call_1",
          name: "propose_edit",
          arguments: JSON.stringify({ path: "a.txt", old_text: "", new_text: "x".repeat(400_000) }),
        },
      ],
    });
  }) as typeof streamChat;
}

let counter = 0;

/** The arguments of the edit as the second request carries them. */
async function carried(maskWithoutNote?: boolean): Promise<string> {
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
    ...(maskWithoutNote === undefined ? {} : { maskWithoutNote }),
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model: "cabinet-chat" });
  await session.receive({ type: "selectMode", mode: "edit" });
  await session.receive({ type: "send", text: "work" });
  await session.flush();
  const last = bodies.at(-1);
  assert.equal(bodies.length, 2);
  for (const message of last?.messages ?? []) {
    const calls = (message as { tool_calls?: { function: { arguments: string } }[] }).tool_calls;
    if (calls !== undefined && calls[0] !== undefined) {
      return calls[0].function.arguments;
    }
  }
  throw new Error("the second request carries no call");
}

describe("the session's requests", () => {
  it("carry the marker for a session built without the option", async () => {
    assert.equal(MASK_WITHOUT_NOTE, false);
    const sent = JSON.parse(await carried()) as Record<string, unknown>;
    assert.equal(isLeftOutText(String(sent["new_text"])), true);
  });

  it("carry no marker with the option on", async () => {
    const sent = await carried(true);
    assert.deepEqual(JSON.parse(sent), { path: "a.txt", old_text: "", [TEXTS_NOT_REPEATED]: true });
  });

  it("is a switch of the bench, off in the panel until its measure", async () => {
    const bench = readText("test/bench/context-bench.ts");
    assert.match(bench, /maskWithoutNote: step4\.has\("no-note"\)/);
    const panel = readText("src/panel.ts");
    assert.doesNotMatch(panel, /maskWithoutNote/);
  });
});
