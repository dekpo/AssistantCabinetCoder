/**
 * Lot P9a (D-128): a window of several folders. A short path is looked for in each folder, in the
 * window's order; a path found in two folders is refused with a sentence that asks for the
 * folder's name; a path that starts with a folder's name is read in that folder; a new file goes to
 * the first folder unless its path names another. The model is told every folder (its name and
 * place); a window of one folder is told nothing new. Real files in a temporary folder; no editor.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { streamChat } from "../src/chat";
import type { ChatBody } from "../src/conversation";
import { LOG_TOOL_REASONS } from "../src/log";
import { inspectMention, parseMentions } from "../src/mentions";
import { PANEL, TOOL_NOTES } from "../src/messages";
import type { HostMessage } from "../src/protocol";
import {
  ChatSession,
  type SessionHost,
  type SessionResolution,
  type SessionWorkspace,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import { foldersPrompt, runToolCall, type EditProposal } from "../src/tools";
import { closeAgents } from "../src/transport";
import { WorkspaceError, folderName, nodeWorkspaceFs, resolvePath } from "../src/workspace";
import { startStub } from "./stub-gateway/stub";

let parent = "";
let front = "";
let back = "";

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-folders-")));
  front = path.join(parent, "frontend");
  back = path.join(parent, "backend");
  await fs.mkdir(path.join(front, "src"), { recursive: true });
  await fs.mkdir(path.join(back, "src"), { recursive: true });
  await fs.writeFile(path.join(front, "src", "app.ts"), "export const app = 1;\n");
  await fs.writeFile(path.join(back, "src", "server.ts"), "export const server = 2;\n");
  await fs.writeFile(path.join(front, "README.md"), "front\n");
  await fs.writeFile(path.join(back, "README.md"), "back\n");
});

after(async () => {
  await fs.rm(parent, { recursive: true, force: true });
});

async function reason(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof WorkspaceError);
    return error.reason;
  }
  return "resolved";
}

describe("a short path in a window of several folders", () => {
  it("is found in the second folder when the first does not hold it", async () => {
    const found = await resolvePath(nodeWorkspaceFs, [front, back], "src/server.ts");
    assert.equal(found.absolute, path.join(back, "src", "server.ts"));
    assert.equal(found.display, "src/server.ts");
  });

  it("is found in the first folder when only it holds it", async () => {
    const found = await resolvePath(nodeWorkspaceFs, [front, back], "src/app.ts");
    assert.equal(found.absolute, path.join(front, "src", "app.ts"));
  });

  it("is refused when two folders hold it, and read in the folder its name gives", async () => {
    assert.equal(
      await reason(resolvePath(nodeWorkspaceFs, [front, back], "README.md")),
      "ambiguous_path",
    );
    assert.equal(
      await reason(resolvePath(nodeWorkspaceFs, [front, back], "src")),
      "ambiguous_path",
      "a folder as well",
    );
    const named = await resolvePath(nodeWorkspaceFs, [front, back], "backend/README.md");
    assert.equal(named.absolute, path.join(back, "README.md"));
    const other = await resolvePath(nodeWorkspaceFs, [front, back], "frontend\\README.md");
    assert.equal(other.absolute, path.join(front, "README.md"));
    const folder = await resolvePath(nodeWorkspaceFs, [front, back], "backend");
    assert.equal(folder.absolute, back);
  });

  it("keeps the project folder itself the first folder", async () => {
    const found = await resolvePath(nodeWorkspaceFs, [front, back], ".");
    assert.equal(found.absolute, front);
  });

  it("puts a new file in the first folder, or in the folder its path names", async () => {
    const plain = await resolvePath(nodeWorkspaceFs, [front, back], "src/new.ts", true);
    assert.equal(plain.absolute, path.join(front, "src", "new.ts"));
    assert.equal(plain.exists, false);
    const named = await resolvePath(nodeWorkspaceFs, [front, back], "backend/src/new.ts", true);
    assert.equal(named.absolute, path.join(back, "src", "new.ts"));
    assert.equal(named.exists, false);
  });

  it("never leaves the folders through another folder's name", async () => {
    assert.equal(
      await reason(resolvePath(nodeWorkspaceFs, [front, back], "backend/../../outside.txt")),
      "outside_workspace",
    );
    assert.equal(
      await reason(resolvePath(nodeWorkspaceFs, [front, back], "../outside.txt")),
      "outside_workspace",
    );
  });

  it("reads a window of one folder as before", async () => {
    assert.equal(await reason(resolvePath(nodeWorkspaceFs, [front], "src/server.ts")), "not_found");
    const found = await resolvePath(nodeWorkspaceFs, [front], "README.md");
    assert.equal(found.absolute, path.join(front, "README.md"));
  });
});

describe("the tools in a window of several folders", () => {
  const deps = (proposals: EditProposal[] = []) => ({
    fs: nodeWorkspaceFs,
    roots: [front, back],
    proposeEdit: (proposal: EditProposal) => {
      proposals.push(proposal);
      return Promise.resolve("rejected" as const);
    },
  });

  it("read a file of the second folder by its short path", async () => {
    const outcome = await runToolCall("read_file", '{"path":"src/server.ts"}', deps());
    assert.equal(outcome.status, "done");
    assert.match(outcome.result, /export const server = 2;/);
  });

  it("refuse a path two folders hold, with a sentence that asks for the folder's name", async () => {
    const outcome = await runToolCall("read_file", '{"path":"README.md"}', deps());
    assert.equal(outcome.status, "failed");
    assert.equal(outcome.reason, "ambiguous_path");
    assert.match(outcome.result, /more than one folder/);
    assert.match(outcome.result, /name of the folder/);
    assert.equal(outcome.note, TOOL_NOTES.reason("ambiguous_path"));
    assert.ok((LOG_TOOL_REASONS as readonly string[]).includes("ambiguous_path"));
  });

  it("write by the same rule", async () => {
    const proposals: EditProposal[] = [];
    const refused = await runToolCall(
      "propose_edit",
      '{"path":"README.md","old_text":"back","new_text":"BACK"}',
      deps(proposals),
    );
    assert.equal(refused.reason, "ambiguous_path");
    assert.equal(proposals.length, 0);
    await runToolCall(
      "propose_edit",
      '{"path":"src/server.ts","old_text":"2","new_text":"3"}',
      deps(proposals),
    );
    assert.equal(proposals[0]?.absolute, path.join(back, "src", "server.ts"));
  });
});

describe("what the model is told of the folders", () => {
  it("names every folder and its place, in the window's order", () => {
    const said = foldersPrompt([front, back]);
    assert.match(said, /^The project has 2 folders, in this order: frontend \(/);
    assert.ok(said.includes(`frontend (${front}), backend (${back}).`), said);
    assert.match(said, /for example backend\/src\/main\.py\./);
    assert.match(said, /A new file goes to the first folder/);
    assert.equal(folderName(back), "backend");
  });

  it("says nothing for a window of one folder or none", () => {
    assert.equal(foldersPrompt([front]), "");
    assert.equal(foldersPrompt([]), "");
  });
});

describe("the panel's request in a window of several folders", () => {
  class Host implements SessionHost {
    readonly posted: HostMessage[] = [];
    now = 1_700_000_000_000;
    readonly workspace: SessionWorkspace;
    constructor(
      readonly store: ConversationStore,
      private readonly url: string,
      roots: string[],
    ) {
      this.workspace = {
        fs: nodeWorkspaceFs,
        availability: () => "on",
        roots: () => roots,
        showProposal: () => Promise.resolve(),
        closeProposal: () => Promise.resolve(),
        applyProposal: () => Promise.resolve("applied"),
      };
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
    log(): void {
      // Not read here.
    }
    preferredModel(): string | undefined {
      return undefined;
    }
    rememberModel(): void {
      // Not read here.
    }
    newId(now: number): string {
      return newConversationId(now);
    }
    clock(): number {
      this.now += 1;
      return this.now;
    }
  }

  async function systemOf(roots: string[]): Promise<string> {
    const stub = await startStub({ mode: "ok" });
    const store = new FileStore(path.join(parent, `store-${roots.length}`));
    const bodies: ChatBody[] = [];
    const session = new ChatSession(new Host(store, stub.url, roots), {
      answerUpdateMs: 5,
      saveEveryMs: 20,
      send: (connection, body, ...rest) => {
        bodies.push(JSON.parse(JSON.stringify(body)) as ChatBody);
        return streamChat(connection, body, ...rest);
      },
    });
    try {
      await session.receive({ type: "ready" });
      await session.receive({ type: "selectModel", model: "cabinet-code" });
      await session.receive({ type: "send", text: "hello" });
      await session.flush();
      await store.idle();
    } finally {
      await stub.close();
      closeAgents();
    }
    const system = bodies[0]?.messages[0];
    assert.ok(system !== undefined && typeof system.content === "string");
    return system.content;
  }

  it("says in one line why a new set of folders has no conversation, until the first message", async () => {
    const noticeOf = (host: Host): string | undefined => {
      const states = host.posted.filter((message) => message.type === "state");
      const last = states[states.length - 1];
      assert.ok(last !== undefined && last.type === "state");
      return last.state.notice;
    };
    const stub = await startStub({ mode: "ok" });
    try {
      const two = new Host(new FileStore(path.join(parent, "notice-two")), stub.url, [front, back]);
      const session = new ChatSession(two, { answerUpdateMs: 5, saveEveryMs: 20 });
      await session.start();
      await session.receive({ type: "ready" });
      assert.equal(noticeOf(two), PANEL.severalFolders);
      await session.receive({ type: "selectModel", model: "cabinet-chat" });
      await session.receive({ type: "send", text: "hello" });
      await session.flush();
      assert.equal(noticeOf(two), undefined, "gone with the first message");

      const one = new Host(new FileStore(path.join(parent, "notice-one")), stub.url, [front]);
      const alone = new ChatSession(one, { answerUpdateMs: 5, saveEveryMs: 20 });
      await alone.start();
      await alone.receive({ type: "ready" });
      assert.equal(noticeOf(one), undefined, "a window of one folder says nothing");
    } finally {
      await stub.close();
      closeAgents();
    }
  });

  it("tells the model every folder, and a window of one folder nothing new", async () => {
    const two = await systemOf([front, back]);
    assert.ok(two.includes(foldersPrompt([front, back])), "the folders are named");
    const one = await systemOf([front]);
    assert.equal(one.includes("The project has"), false);
  });
});

describe("a reference with @ in a window of several folders", () => {
  it("is still read in the first folder when two folders hold the same path", async () => {
    const [token] = parseMentions("look at @README.md");
    assert.ok(token !== undefined);
    const inspected = await inspectMention(nodeWorkspaceFs, [front, back], token, false);
    assert.equal(inspected.kind, "file");
    assert.equal(inspected.absolute, path.join(front, "README.md"));
  });
});
