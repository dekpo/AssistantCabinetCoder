/**
 * The chat panel with file references (Lot P2f, D-062) against a real temporary project: what the
 * model receives for each kind of reference (a block before the text, in the same message), what
 * the panel shows (marks, never a body), the draft's marks, the menu and its log line, opening a
 * mark, a file read through a reference counting as read for Edit automatically, the window's
 * ladder leaving old bodies out, and the privacy of the log.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import type { ChatHandlers, ChatResult } from "../src/chat";
import { MENTION_LEAD, type ChatBody } from "../src/conversation";
import { formatCallLine, type CallRecord } from "../src/log";
import { MENTION_PANEL, RISK_NOTES } from "../src/messages";
import type { HostMessage, ViewState } from "../src/protocol";
import {
  ChatSession,
  type SessionHost,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import type { EditDecision, EditProposal } from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { startStub, type Stub } from "./stub-gateway/stub";
import { imageBytes, SIGNATURES } from "./support/images";

const SECRET = "REFERENCED-CONTENT-SECRET-91bd";
const QUERY_SECRET = "typedquerysecret";

let parent: string;
let stub: Stub;

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-mention-session-")));
  stub = await startStub({});
});

const sessions: ChatSession[] = [];
const stores: FileStore[] = [];

after(async () => {
  await Promise.all(sessions.map((session) => session.flush()));
  await Promise.all(stores.map((store) => store.idle()));
  await stub.close();
  closeAgents();
  await fs.rm(parent, { recursive: true, force: true });
});

class FakeWorkspace implements SessionWorkspace {
  readonly fs = nodeWorkspaceFs;
  readonly opened: { absolute: string; folder: boolean; line: number | undefined }[] = [];
  unsaved = new Set<string>();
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

  async applyProposal(proposal: EditProposal): Promise<EditDecision> {
    const current = await fs.readFile(proposal.absolute, "utf8").catch(() => undefined);
    if ((current ?? "") !== proposal.before) {
      return "file_changed";
    }
    await fs.writeFile(proposal.absolute, proposal.after);
    return "applied";
  }

  isUnsaved(absolute: string): boolean {
    return this.unsaved.has(absolute);
  }

  openPath(absolute: string, folder: boolean, line?: number): Promise<void> {
    this.opened.push({ absolute, folder, line });
    return Promise.resolve();
  }
}

class Host implements SessionHost {
  readonly posted: HostMessage[] = [];
  readonly logs: CallRecord[] = [];
  now = 1_700_000_000_000;

  constructor(
    readonly store: ConversationStore,
    readonly workspace: FakeWorkspace,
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

  lastState(): ViewState {
    const states = this.posted.filter((message) => message.type === "state");
    const last = states[states.length - 1];
    assert.ok(last !== undefined && last.type === "state");
    return last.state;
  }
}

let counter = 0;

interface Setup {
  host: Host;
  session: ChatSession;
  project: string;
  bodies: ChatBody[];
}

type Script = (step: number, body: ChatBody) => { calls?: string } | undefined;

async function setup(model = "cabinet-chat", script?: Script, scripted = true): Promise<Setup> {
  counter += 1;
  const project = path.join(parent, `project-${counter}`);
  await fs.mkdir(path.join(project, "src", "util"), { recursive: true });
  await fs.writeFile(
    path.join(project, "src", "main.py"),
    `def add(a, b):\n    return a + b\n# ${SECRET}\n`,
  );
  await fs.writeFile(path.join(project, "src", "util", "helpers.py"), "def helper():\n    pass\n");
  await fs.writeFile(path.join(project, "src", "AGENTS.md"), "Rule: keep the functions short.\n");
  await fs.writeFile(
    path.join(project, "big.txt"),
    `first line is unique\n${`${"b".repeat(79)}\n`.repeat(500)}`,
  );
  await fs.writeFile(path.join(project, "report.pdf"), "%PDF-1.4 stub");
  await fs.writeFile(path.join(project, "pic.png"), imageBytes(SIGNATURES.png));
  await fs.mkdir(path.join(project, "notes"), { recursive: true });
  for (let index = 0; index < 12; index += 1) {
    await fs.writeFile(
      path.join(project, "notes", `n${index}.txt`),
      `${"w".repeat(95)}\n`.repeat(70),
    );
  }
  const outside = path.join(parent, `outside-${counter}.txt`);
  await fs.writeFile(outside, `${SECRET}-outside\n`);
  const store = new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  const host = new Host(store, new FakeWorkspace(project));
  const bodies: ChatBody[] = [];
  let step = 0;
  const session = new ChatSession(host, {
    answerUpdateMs: 5,
    saveEveryMs: 20,
    // Without a script the request goes to the stub (the log then has its real chat lines).
    ...(!scripted
      ? {}
      : {
          send: (
            _options: unknown,
            body: ChatBody,
            handlers: ChatHandlers,
          ): Promise<ChatResult> => {
            bodies.push(JSON.parse(JSON.stringify(body)) as ChatBody);
            step += 1;
            handlers.onFirstEvent();
            const scripted = script?.(step, body);
            if (scripted?.calls !== undefined) {
              return Promise.resolve({
                outcome: "complete",
                phase: "answering",
                durationMs: 1,
                toolCalls: [{ id: "call_1", name: "propose_edit", arguments: scripted.calls }],
              });
            }
            handlers.onText("done");
            return Promise.resolve({ outcome: "complete", phase: "answering", durationMs: 1 });
          },
        }),
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model });
  return { host, session, project, bodies };
}

function textOf(message: unknown): string {
  const content = (message as { content?: unknown } | undefined)?.content;
  if (typeof content === "string") {
    return content;
  }
  return Array.isArray(content)
    ? content.map((part) => (part as { type: string; text?: string }).text ?? "").join("")
    : "";
}

function firstUser(body: ChatBody | undefined): string {
  return textOf(body?.messages.find((message) => message.role === "user"));
}

function lastUser(body: ChatBody | undefined): string {
  const users = (body?.messages ?? []).filter((message) => message.role === "user");
  return textOf(users[users.length - 1]);
}

describe("what the model receives for a reference", () => {
  it("gets the block before the text in the same message, and the panel shows marks only", async () => {
    const { host, session, bodies } = await setup();
    await session.receive({ type: "send", text: "explain @src/main.py please" });
    const sent = lastUser(bodies[0]);
    assert.ok(sent.startsWith(MENTION_LEAD));
    assert.ok(sent.includes(`3\t# ${SECRET}`), "the lines are numbered as read_file numbers them");
    assert.ok(
      sent.endsWith("explain @src/main.py please"),
      "the user's text is last and unchanged",
    );
    const turns = host.lastState().turns;
    const user = turns[0];
    assert.ok(user?.role === "user");
    assert.equal(user.text, "explain @src/main.py please");
    assert.deepEqual(user.mentions, [{ label: "src/main.py", kind: "file", state: "whole" }]);
    assert.equal(JSON.stringify(host.lastState()).includes(SECRET), false, "no body in the view");
  });

  it("adds the instruction file of the referenced file's folder, not as a mark", async () => {
    const { host, session, bodies } = await setup();
    await session.receive({ type: "send", text: "look at @src/main.py" });
    assert.ok(lastUser(bodies[0]).includes("Rule: keep the functions short."));
    const user = host.lastState().turns[0];
    assert.ok(user?.role === "user");
    assert.equal(user.mentions?.length, 1);
  });

  it("gives exactly the lines asked for", async () => {
    const { session, bodies } = await setup();
    await session.receive({ type: "send", text: "what is @src/main.py#1-2 for" });
    const sent = lastUser(bodies[0]);
    assert.ok(sent.includes("1\tdef add(a, b):"));
    assert.ok(sent.includes("2\t    return a + b"));
    assert.equal(sent.includes(SECRET), false);
  });

  it("gives a folder as a list, never the content of its files", async () => {
    const { session, bodies } = await setup();
    await session.receive({ type: "send", text: "what is in @src/util" });
    const sent = lastUser(bodies[0]);
    assert.ok(sent.includes("helpers.py"));
    assert.equal(sent.includes("def helper"), false);
  });

  it("gives a pointer, not the content, for a file larger than the message's share", async () => {
    const { host, session, bodies } = await setup();
    await session.receive({ type: "send", text: "read @big.txt" });
    const sent = lastUser(bodies[0]);
    assert.match(sent, /big\.txt \(501 lines, \d+ characters\): not included/);
    assert.equal(sent.includes("bbbbbbbbbb"), false);
    const user = host.lastState().turns[0];
    assert.ok(user?.role === "user");
    assert.deepEqual(user.mentions, [{ label: "big.txt", kind: "file", state: "pointer" }]);
  });

  it("gives a pointer for a PDF, and says that a reference outside the project is not read", async () => {
    const { host, session, bodies } = await setup();
    const outside = path.join(parent, `outside-${counter}.txt`);
    await session.receive({ type: "send", text: `see @report.pdf and @${outside}` });
    const sent = lastUser(bodies[0]);
    assert.match(sent, /report\.pdf.*not included/);
    assert.match(sent, /outside the project folder, not read/);
    assert.equal(
      sent.includes(`${SECRET}-outside`),
      false,
      "its content never reached the request",
    );
    const user = host.lastState().turns[0];
    assert.ok(user?.role === "user");
    assert.deepEqual(
      user.mentions?.map((mark) => [mark.kind, mark.state]),
      [
        ["document", "pointer"],
        ["outside", "outside"],
      ],
    );
  });

  it("leaves a path that does not exist as plain text: no block, no mark", async () => {
    const { host, session, bodies } = await setup();
    await session.receive({ type: "send", text: "what about @nothing/here.ts and me@example.com" });
    assert.equal(lastUser(bodies[0]), "what about @nothing/here.ts and me@example.com");
    const user = host.lastState().turns[0];
    assert.ok(user?.role === "user");
    assert.equal(user.mentions, undefined);
  });

  it("attaches an image to a model that can look, and points to it for one that cannot", async () => {
    const sees = await setup("cabinet-code");
    await sees.session.receive({ type: "send", text: "what is @pic.png" });
    const parts = (sees.bodies[0]?.messages.find((m) => m.role === "user") as { content: unknown })
      .content;
    assert.ok(Array.isArray(parts));
    assert.equal(parts.filter((part) => (part as { type: string }).type === "image_url").length, 1);
    assert.match(lastUser(sees.bodies[0]), /pic\.png.*attached to this message/);
    const blind = await setup("cabinet-chat");
    await blind.session.receive({ type: "send", text: "what is @pic.png" });
    assert.match(lastUser(blind.bodies[0]), /cannot look at images/);
    assert.equal(JSON.stringify(blind.bodies[0]).includes("image_url"), false);
  });

  it("keeps the block in the next requests of the conversation, as it was when sent", async () => {
    const { session, project, bodies } = await setup();
    await session.receive({ type: "send", text: "explain @src/main.py" });
    await fs.writeFile(path.join(project, "src", "main.py"), "changed on disk\n");
    await session.receive({ type: "send", text: "and then?" });
    const first = firstUser(bodies[1]);
    assert.ok(first.includes(SECRET), "the first message's block is as it was");
    assert.equal(first.includes("changed on disk"), false);
    assert.equal(lastUser(bodies[1]), "and then?");
  });

  it("notes that the editor holds unsaved changes, and reads the saved file", async () => {
    const { host, session, project, bodies } = await setup();
    host.workspace.unsaved.add(path.join(project, "src", "main.py"));
    await session.receive({ type: "send", text: "explain @src/main.py" });
    assert.ok(lastUser(bodies[0]).includes(SECRET));
    const user = host.lastState().turns[0];
    assert.ok(user?.role === "user");
    assert.deepEqual(user.mentions, [
      { label: "src/main.py", kind: "file", state: "whole", unsaved: true },
    ]);
  });

  it("saves the references with the conversation and shows the marks after a reload", async () => {
    const { host, session, bodies } = await setup();
    await session.receive({ type: "send", text: "explain @src/main.py" });
    await session.flush();
    const store = host.store as FileStore;
    await store.idle();
    const other = new ChatSession(host, {
      answerUpdateMs: 5,
      send: (_options, body, handlers): Promise<ChatResult> => {
        bodies.push(JSON.parse(JSON.stringify(body)) as ChatBody);
        handlers.onFirstEvent();
        handlers.onText("again");
        return Promise.resolve({ outcome: "complete", phase: "answering", durationMs: 1 });
      },
    });
    sessions.push(other);
    await other.receive({ type: "ready" });
    await other.receive({ type: "openConversation", id: session.conversation.id });
    const user = host.lastState().turns[0];
    assert.ok(user?.role === "user");
    assert.deepEqual(user.mentions, [{ label: "src/main.py", kind: "file", state: "whole" }]);
    await other.receive({ type: "send", text: "continue" });
    assert.ok(firstUser(bodies[bodies.length - 1]).includes(SECRET));
  });
});

describe("the draft and the menu", () => {
  it("marks the draft's references by their metadata, and clears them when they go", async () => {
    const { host, session } = await setup();
    await session.receive({
      type: "draft",
      text: "check @src/main.py#2 and @big.txt and @nope.ts",
    });
    assert.deepEqual(host.lastState().mentions, [
      { label: "src/main.py#2", kind: "file", state: "whole" },
      { label: "big.txt", kind: "file", state: "pointer" },
    ]);
    assert.equal(JSON.stringify(host.lastState()).includes(SECRET), false);
    await session.receive({ type: "draft", text: "nothing" });
    assert.equal(host.lastState().mentions, undefined);
  });

  it("answers a menu query with rows, and logs counts only", async () => {
    const { host, session } = await setup();
    await session.receive({ type: "mentionQuery", id: 7, query: "helpers" });
    const answer = host.posted.find((message) => message.type === "mentionResults");
    assert.ok(answer !== undefined && answer.type === "mentionResults");
    assert.equal(answer.id, 7);
    assert.deepEqual(
      answer.items.map((item) => item.insert),
      ["@src/util/helpers.py "],
    );
    const menu = host.logs.find((record) => record.call === "mention_menu");
    assert.equal(menu?.results, 1);
    assert.ok((menu?.indexed ?? 0) > 0);
    await session.receive({ type: "mentionQuery", id: 8, query: QUERY_SECRET });
    const lines = host.logs.map((record) => formatCallLine(record, new Date(0))).join("\n");
    assert.equal(lines.includes("helpers"), false);
    assert.equal(lines.includes(QUERY_SECRET), false);
    assert.match(lines, /call=mention_menu ms=\d+ .*results=0/);
  });

  it("opens the file of a mark at its line, and a folder in the explorer, from the turn and place", async () => {
    const { host, session, project } = await setup();
    await session.receive({ type: "send", text: "see @src/main.py#2-3 and @src/util" });
    await session.receive({ type: "openMention", turn: 0, mention: 0 });
    await session.receive({ type: "openMention", turn: 0, mention: 1 });
    assert.deepEqual(host.workspace.opened, [
      { absolute: path.join(project, "src", "main.py"), folder: false, line: 2 },
      { absolute: path.join(project, "src", "util"), folder: true, line: undefined },
    ]);
  });

  it("opens nothing for a place that is not a mark, a turn that is not a message, or a mark outside", async () => {
    const { host, session } = await setup();
    const outside = path.join(parent, `outside-${counter}.txt`);
    await session.receive({ type: "send", text: `see @src/main.py and @${outside}` });
    for (const [turn, mention] of [
      [0, 5],
      [1, 0],
      [9, 0],
      [0, 1],
    ] as const) {
      await session.receive({ type: "openMention", turn, mention });
    }
    assert.deepEqual(host.workspace.opened, []);
  });
});

describe("found in the human test (5 December 2026)", () => {
  it("opens the mark of a PDF or an image in the editor's own viewer (no line)", async () => {
    const { host, session, project } = await setup();
    await session.receive({ type: "send", text: "see @report.pdf and @pic.png" });
    await session.receive({ type: "openMention", turn: 0, mention: 0 });
    await session.receive({ type: "openMention", turn: 0, mention: 1 });
    assert.deepEqual(host.workspace.opened, [
      { absolute: path.join(project, "report.pdf"), folder: false, line: undefined },
      { absolute: path.join(project, "pic.png"), folder: false, line: undefined },
    ]);
  });

  it("marks again the references of a message a fork puts back in the composer", async () => {
    const { host, session } = await setup();
    await session.receive({ type: "send", text: "see @report.pdf and @big.txt" });
    await session.receive({ type: "draft", text: "@src/main.py" });
    await session.receive({ type: "checkpoint", turn: 0, action: "fork" });
    const started = Date.now();
    while ((host.lastState().mentions ?? []).length !== 2) {
      if (Date.now() - started > 5000) {
        throw new Error("timed out");
      }
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    assert.deepEqual(
      host.lastState().mentions?.map((mark) => mark.label),
      ["report.pdf", "big.txt"],
    );
  });

  it("clears the draft's marks with a new conversation", async () => {
    const { host, session } = await setup();
    await session.receive({ type: "draft", text: "@src/main.py" });
    assert.equal(host.lastState().mentions?.length, 1);
    await session.receive({ type: "newConversation" });
    assert.equal(host.lastState().mentions, undefined);
  });
});

describe("a file given by a reference counts as read", () => {
  const edit = JSON.stringify({
    path: "src/main.py",
    old_text: "return a + b",
    new_text: "return b + a",
  });

  it("lets Edit automatically apply at once a change to a file whose content a reference gave", async () => {
    const { host, session, project } = await setup("cabinet-chat", (step) =>
      step === 1 ? { calls: edit } : undefined,
    );
    await session.receive({ type: "selectMode", mode: "edit" });
    await session.receive({ type: "send", text: "swap the operands in @src/main.py" });
    assert.match(await fs.readFile(path.join(project, "src", "main.py"), "utf8"), /return b \+ a/);
    assert.equal(
      host.logs.some((record) => record.risk === "not_read"),
      false,
    );
  });

  it("still waits when the reference was only a pointer (no content was given)", async () => {
    const { host, session, project } = await setup("cabinet-chat", (step) =>
      step === 1
        ? {
            calls: JSON.stringify({
              path: "big.txt",
              old_text: "first line is unique",
              new_text: "c",
            }),
          }
        : undefined,
    );
    await session.receive({ type: "selectMode", mode: "edit" });
    const before = await fs.readFile(path.join(project, "big.txt"), "utf8");
    const sending = session.receive({ type: "send", text: "change @big.txt" });
    const started = Date.now();
    while (host.lastState().phase !== "approval") {
      if (Date.now() - started > 5000) {
        throw new Error("timed out");
      }
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    assert.equal(await fs.readFile(path.join(project, "big.txt"), "utf8"), before);
    await session.receive({ type: "rejectEdit" });
    await sending;
    assert.ok(host.logs.some((record) => record.risk === "not_read"));
    assert.ok(RISK_NOTES.not_read.length > 0);
  });
});

describe("the window", () => {
  it("summarises the earlier messages before the references fill it, keeping what each one was", async () => {
    const { host, session, bodies } = await setup();
    for (let index = 0; index < 11; index += 1) {
      await session.receive({ type: "send", text: `read @notes/n${index}.txt` });
    }
    await session.receive({ type: "send", text: "last one @notes/n11.txt" });
    const body = bodies[bodies.length - 1];
    assert.ok(lastUser(body).includes("w".repeat(95)), "the newest message keeps its content");
    assert.ok(
      textOf(body?.messages.find((message) => message.role === "user")).startsWith(
        "[Summary of the earlier part",
      ),
      "the earlier messages stand as a summary",
    );
    // The request that wrote the summary saw what each reference was, never a body.
    const summarising = bodies.find((each) => JSON.stringify(each).includes("Referred to:"));
    assert.ok(summarising !== undefined);
    assert.match(
      JSON.stringify(summarising),
      /Referred to: File notes\/n0\.txt \(lines 1-70 of 70\)/,
    );
    assert.equal(JSON.stringify(summarising).includes("w".repeat(95)), false);
    assert.ok(
      bodies.every((each) => JSON.stringify(each).length < 48_000),
      "no request went past the window's share",
    );
    // The view still has every mark.
    const marked = host
      .lastState()
      .turns.filter((turn) => turn.role === "user" && (turn.mentions?.length ?? 0) > 0);
    assert.equal(marked.length, 12);
  });
});

describe("the log", () => {
  it("carries the counts of a message's references and never a path or a content", async () => {
    const { host, session } = await setup("cabinet-chat", undefined, false);
    await session.receive({
      type: "send",
      text: "look at @src/main.py and @big.txt and @report.pdf",
    });
    const chat = host.logs.find((record) => record.call === "chat");
    assert.equal(chat?.mentions, 1);
    assert.equal(chat?.mentionPointers, 2);
    assert.ok((chat?.mentionChars ?? 0) > 0);
    const lines = host.logs.map((record) => formatCallLine(record, new Date(0))).join("\n");
    for (const forbidden of [SECRET, "main.py", "big.txt", "report.pdf", "look at"]) {
      assert.equal(lines.includes(forbidden), false, forbidden);
    }
    assert.match(lines, /mentions=1 mention_chars=\d+ mention_pointers=2/);
  });

  it("writes no field for a message without references", async () => {
    const { host, session } = await setup("cabinet-chat", undefined, false);
    await session.receive({ type: "send", text: "plain" });
    const lines = host.logs.map((record) => formatCallLine(record, new Date(0))).join("\n");
    assert.equal(/mentions=|mention_chars=|mention_pointers=/.test(lines), false);
  });

  it("has a label for every sentence the panel shows for the menu", () => {
    for (const text of Object.values(MENTION_PANEL)) {
      assert.ok(text.length > 0);
    }
  });
});
