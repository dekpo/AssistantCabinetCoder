/**
 * Lot P7c (D-086): the commands typed with `/`: which text starts one, the project's own skills and
 * commands read through the workspace's rules, what the model receives, and the menu in the fake
 * document. A command is a text: it never changes the mode, runs anything or leaves the project.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import * as vm from "node:vm";
import type { ChatResult, streamChat } from "../src/chat";
import { canJoin } from "../src/composer";
import { mentionBlock, MENTION_LEAD, type ChatBody } from "../src/conversation";
import { MENTION_PANEL, PANEL, SLASH_DESCRIPTIONS } from "../src/messages";
import { markedRecords, mentionCounts } from "../src/mentions";
import {
  MAX_MESSAGE_CHARS,
  parseWebviewMessage,
  type HostMessage,
  type ViewMenuItem,
  type ViewState,
} from "../src/protocol";
import { ChatSession, labels, type SessionHost, type SessionWorkspace } from "../src/session";
import {
  asksNoChange,
  BUILT_IN_COMMANDS,
  readFrontMatter,
  slashMenu,
  slashOf,
  slashRecord,
} from "../src/slash";
import { FileStore, newConversationId } from "../src/store";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { startStub, type Stub } from "./stub-gateway/stub";
import { readText } from "./support/repo";
import { fakeWindow, type FakeElement, type FakeWindow } from "./support/fake-dom";

let parent: string;
let project: string;
let stub: Stub;
const stores: FileStore[] = [];
const sessions: ChatSession[] = [];

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-slash-")));
  stub = await startStub({});
  project = path.join(parent, "project");
  const files: Record<string, string> = {
    ".agents/skills/release/SKILL.md":
      "---\nname: release\ndescription: >\n  Prepare a\n  release\n---\n\n# Release\nPrepare the version $ARGUMENTS.\n",
    ".claude/skills/release/SKILL.md": "---\ndescription: the second one\n---\nNever read.\n",
    ".claude/skills/hidden/SKILL.md": "---\nuser-invocable: false\n---\nOnly for a model.\n",
    ".claude/skills/empty/SKILL.md": "---\ndescription: nothing\n---\n",
    ".claude/commands/review.md": "Review as this project wants it.\n",
    ".claude/commands/bad name.md": "Not a name.\n",
    ".claude/commands/notes.txt": "Not a command.\n",
  };
  for (const [file, text] of Object.entries(files)) {
    const target = path.join(project, ...file.split("/"));
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, text);
  }
});

after(async () => {
  sessions.forEach((session) => session.stop());
  await Promise.all(sessions.map((session) => session.flush()));
  await Promise.all(stores.map((store) => store.idle()));
  await stub.close();
  closeAgents();
  await fs.rm(parent, { recursive: true, force: true });
});

describe("what starts a command", () => {
  it("is a name right after a slash at the start, never a path or a comment", () => {
    assert.deepEqual(slashOf("/review src/a.ts and b"), { name: "review", rest: "src/a.ts and b" });
    assert.deepEqual(slashOf("  /fix-tests\n"), { name: "fix-tests", rest: "" });
    for (const text of ["/usr/bin/env", "// a comment", "/", "see /review", "/ review", "/a.b"]) {
      assert.equal(slashOf(text), undefined, text);
    }
  });

  it("waits for the end of the running answer when it was queued", () => {
    assert.equal(canJoin([{ text: "/review", at: 1 }]), false);
    assert.equal(canJoin([{ text: "use 1/2 of it", at: 1 }]), true);
  });
});

describe("a command's file", () => {
  it("gives its fields, folded on several lines or between quotes, and its text", () => {
    const { fields, body } = readFrontMatter(
      '---\r\ndescription: "Say: hello"\r\nnote: |\r\n  one\r\n  two\r\n---\r\nThe text\r\n',
    );
    assert.equal(fields.get("description"), "Say: hello");
    assert.equal(fields.get("note"), "one two");
    assert.equal(body, "The text");
    assert.equal(readFrontMatter("---\nnever closed").body, "---\nnever closed");
  });
});

describe("the menu's rows", () => {
  it("list the built-in commands without a project, then the project's, whose names win", async () => {
    const bare = await slashMenu(undefined, [], "");
    assert.deepEqual(
      bare.map((row) => row.name),
      BUILT_IN_COMMANDS.map((name) => `/${name}`),
    );
    assert.equal(bare[0]?.dir, SLASH_DESCRIPTIONS.review);
    const rows = await slashMenu(nodeWorkspaceFs, [project], "re");
    assert.deepEqual(
      rows.map((row) => [row.name, row.dir]),
      [
        ["/release", "Prepare a release - .agents/skills/release/SKILL.md"],
        ["/review", ".claude/commands/review.md"],
      ],
    );
    const all = (await slashMenu(nodeWorkspaceFs, [project], "")).map((row) => row.name);
    assert.equal(
      all.includes("/hidden") || all.includes("/empty") || all.includes("/notes"),
      false,
    );
  });

  it("never read a file that a link leads out of the project", async (context) => {
    const outside = path.join(parent, "outside");
    const linked = path.join(parent, "linked");
    await fs.mkdir(path.join(outside, "leak"), { recursive: true });
    await fs.writeFile(path.join(outside, "leak", "SKILL.md"), "Secret task\n");
    await fs.mkdir(path.join(linked, ".claude"), { recursive: true });
    try {
      await fs.symlink(outside, path.join(linked, ".claude", "skills"), "junction");
    } catch {
      context.skip("links cannot be made here");
      return;
    }
    assert.equal(await slashRecord("/leak", nodeWorkspaceFs, [linked], 5000), undefined);
  });
});

describe("what the model receives", () => {
  it("is the command's task with its words, then the message; a name that is none adds nothing", async () => {
    const record = await slashRecord("/release 2.1 today", nodeWorkspaceFs, [project], 5000);
    assert.equal(record?.kind, "command");
    assert.match(record?.header ?? "", /\/release.*\.agents\/skills\/release\/SKILL\.md/);
    assert.equal(record?.body, "# Release\nPrepare the version 2.1 today.");
    assert.equal(await slashRecord("/nothing here", nodeWorkspaceFs, [project], 5000), undefined);
    const own = await slashRecord("/review", nodeWorkspaceFs, [project], 5000);
    assert.equal(own?.body, "Review as this project wants it.");
  });

  it("asks for the task now, and keeps the project's file of the command out of the work", async () => {
    // Seen in VS Code (Lot P7, coder-medium): told only where the task came from, the model
    // tried to change the command's file instead of doing the task, 5 runs of 5.
    const own = await slashRecord("/release 2.1", nodeWorkspaceFs, [project], 5000);
    assert.match(own?.header ?? "", /carry out its task below now/);
    // The same trial: "Write one line" was then read as a file to write, 3 runs of 5.
    assert.match(
      own?.header ?? "",
      /Unless the task names a file to change, give the result as your answer here/,
    );
    assert.match(
      own?.header ?? "",
      /\.agents\/skills\/release\/SKILL\.md, which is only its source: do not change it/,
    );
    const built = await slashRecord("/review", undefined, [], 5000);
    assert.match(
      built?.header ?? "",
      /^The user typed the command \/review: carry out its task below now/,
    );
    assert.doesNotMatch(built?.header ?? "", /project's file/);
  });

  it("tells a project's command that names no file and no change to change no file", async () => {
    // Seen in the owner's test (Lot P7, coder-medium, a long conversation about src/cart.js):
    // "Write one line that says..." was written into the file open in the editor, 1 run of 12.
    const sentence =
      /This task names no file and asks for no change: change no file, not even the one open in the editor/;
    assert.equal(
      asksNoChange(
        'Write one line that says "Welcome to the small cart, Alpha!" and nothing else.',
      ),
      true,
    );
    assert.equal(asksNoChange("Prepare the version 2.1."), true);
    for (const task of [
      "Write the notes in CHANGELOG.md.",
      "Look at src/cart.js and say what it does.",
      "List what is in docs/ today.",
      "Fix the failing test.",
      "Add a line to the notes.",
      "REMOVE the old option.",
    ]) {
      assert.equal(asksNoChange(task), false, task);
    }
    const plain = await slashRecord("/release 2.1", nodeWorkspaceFs, [project], 5000);
    assert.match(plain?.header ?? "", sentence);
    const named = await slashRecord("/release src/a.js", nodeWorkspaceFs, [project], 5000);
    assert.doesNotMatch(named?.header ?? "", sentence);
    // A built-in command keeps its own words: /fix-tests and /conflicts change files.
    for (const name of BUILT_IN_COMMANDS) {
      const built = await slashRecord(`/${name}`, undefined, [], 5000);
      assert.doesNotMatch(built?.header ?? "", sentence, name);
    }
  });

  it("is cut at a line, and says so, in a small window", async () => {
    const record = await slashRecord("/review", undefined, [], 200);
    assert.equal(record?.state, "excerpt");
    assert.match(record?.body ?? "", /the rest was left out to fit the window/);
  });

  it("stands last in the block, without the sentence about @, and is no mark and no reference", async () => {
    const record = await slashRecord("/init", undefined, [], 5000);
    assert.ok(record !== undefined);
    const block = mentionBlock([record]);
    assert.equal(block.includes(MENTION_LEAD), false);
    assert.equal(block, `${record.header}\n${record.body}`);
    assert.equal(mentionBlock([record], { leftOut: true }), `${record.header} [left out]`);
    assert.deepEqual(markedRecords([record]), []);
    assert.equal(mentionCounts([record]), undefined);
  });

  it("is neutral, and never asks the model to commit or to finish a merge", async () => {
    for (const name of BUILT_IN_COMMANDS) {
      const body = (await slashRecord(`/${name}`, undefined, [], 50_000))?.body ?? "";
      assert.ok(body.length > 100, name);
      assert.equal(/lawyer|cabinet|office|profession/i.test(body), false, name);
      assert.equal(/`git (commit|push|add|merge|checkout|reset)/.test(body), false, name);
    }
  });
});

describe("a command sent from the panel", () => {
  it("goes as the message's task, is saved with it, and leaves the mode as it was", async () => {
    const store = new FileStore(path.join(parent, "store"));
    stores.push(store);
    const bodies: ChatBody[] = [];
    const posted: HostMessage[] = [];
    let now = 1_700_000_000_000;
    let trusted = true;
    let hold = false;
    let release: (() => void) | undefined;
    const workspace: SessionWorkspace = {
      availability: () => (trusted ? "on" : "untrusted"),
      roots: () => [project],
      fs: nodeWorkspaceFs,
      showProposal: () => Promise.resolve(),
      closeProposal: () => Promise.resolve(),
      applyProposal: () => Promise.resolve("applied"),
    };
    const host: SessionHost = {
      store,
      workspace,
      resolve: () =>
        Promise.resolve({ ok: true, options: { baseUrl: stub.url, timeoutSeconds: 10 } }),
      post: (message) => void posted.push(message),
      confirmDelete: () => Promise.resolve(true),
      log: () => undefined,
      preferredModel: () => undefined,
      rememberModel: () => undefined,
      newId: (at) => newConversationId(at),
      clock: () => ++now,
    };
    const session = new ChatSession(host, {
      answerUpdateMs: 5,
      saveEveryMs: 20,
      send: (async (_options, body, handlers): Promise<ChatResult> => {
        bodies.push(JSON.parse(JSON.stringify(body)) as ChatBody);
        handlers.onFirstEvent();
        if (hold) {
          await new Promise<void>((resolve) => (release = resolve));
        }
        handlers.onText("Done.");
        return Promise.resolve({ outcome: "complete", phase: "answering", durationMs: 1 });
      }) as typeof streamChat,
    });
    sessions.push(session);
    await session.receive({ type: "ready" });
    await session.receive({ type: "selectModel", model: "cabinet-chat" });
    const state = (): ViewState => {
      const last = posted.filter((message) => message.type === "state").pop();
      assert.ok(last?.type === "state");
      return last.state;
    };
    await session.receive({ type: "send", text: "/release 3.0" });
    const sent = String(bodies[0]?.messages.at(-1)?.content);
    assert.match(sent, /Its task:\n# Release\nPrepare the version 3\.0\.\n\n\/release 3\.0$/);
    const user = state().turns[0];
    assert.ok(user?.role === "user");
    assert.equal(user.text, "/release 3.0");
    assert.equal(user.mentions, undefined);
    assert.equal(user.mode, undefined);
    await session.flush();
    await store.idle();
    const loaded = await store.load(state().conversationId ?? "");
    assert.ok(typeof loaded === "object");
    const saved = loaded.turns[0];
    assert.ok(saved?.role === "user");
    assert.deepEqual(
      saved.mentions?.map((record) => [record.kind, record.label]),
      [["command", "/release"]],
    );

    await session.receive({ type: "slashQuery", id: 7, query: "rel" });
    const rows = posted.filter((message) => message.type === "mentionResults").pop();
    assert.ok(rows?.type === "mentionResults");
    assert.equal(rows.id, 7);
    assert.deepEqual(
      rows.items.map((row) => row.insert),
      ["/release "],
    );
    // Queued while an answer runs, each command goes as a message of its own, never as plain text.
    hold = true;
    const running = session.receive({ type: "send", text: "First" });
    while (release === undefined) {
      await new Promise((resolve) => setTimeout(resolve, 2));
    }
    for (const text of ["Check the README", "/release 4.0", "/review"]) {
      await session.receive({ type: "queue", text });
    }
    hold = false;
    release();
    await running;
    assert.deepEqual(
      bodies.slice(2).map((body) => String(body.messages.at(-1)?.content).split("\n\n").pop()),
      ["Check the README", "/release 4.0", "/review"],
    );
    assert.match(String(bodies[3]?.messages.at(-1)?.content), /Prepare the version 4\.0\./);
    // A folder the user does not trust gives none of its commands.
    trusted = false;
    await session.receive({ type: "send", text: "/release 3.0" });
    assert.equal(String(bodies.at(-1)?.messages.at(-1)?.content), "/release 3.0");
  });

  it("asks the menu with a message as strict as the others", () => {
    assert.deepEqual(parseWebviewMessage({ type: "slashQuery", id: 1, query: "re" }), {
      type: "slashQuery",
      id: 1,
      query: "re",
    });
    assert.equal(parseWebviewMessage({ type: "slashQuery", id: 1, query: 2 }), undefined);
    assert.equal(parseWebviewMessage({ type: "slashQuery", id: 1, query: "", x: 1 }), undefined);
  });
});

// --- The menu in the page ------------------------------------------------------------------------

function start(): FakeWindow {
  const page = fakeWindow();
  vm.runInNewContext(readText("media/panel.js"), page.sandbox);
  page.receive({
    type: "labels",
    labels: labels(),
    maxChars: MAX_MESSAGE_CHARS,
    tooLong: PANEL.tooLong(MAX_MESSAGE_CHARS),
  });
  const state: ViewState = {
    conversationId: undefined,
    turns: [],
    phase: "idle",
    since: undefined,
    models: ["cabinet-code"],
    model: "cabinet-code",
    history: [],
    notice: undefined,
    draft: undefined,
  };
  page.receive({ type: "state", state });
  return page;
}

function one(page: FakeWindow, className: string): FakeElement {
  const found = page.app.byClass(className)[0];
  assert.ok(found !== undefined, className);
  return found;
}

function type(page: FakeWindow, text: string): FakeElement {
  const input = one(page, "input");
  input.value = text;
  input.setSelectionRange(text.length, text.length);
  input.dispatch("input");
  return input;
}

async function query(page: FakeWindow): Promise<{ id: number; query: string }> {
  const started = Date.now();
  for (;;) {
    const last = [...page.posted]
      .reverse()
      .find((message) => (message as { type?: string }).type === "slashQuery");
    if (last !== undefined) {
      return last as { id: number; query: string };
    }
    if (Date.now() - started > 2000) {
      throw new Error("no query posted");
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

const enter = (input: FakeElement): void =>
  input.dispatch("keydown", { key: "Enter", preventDefault: () => undefined });
const sentBy = (page: FakeWindow): unknown[] =>
  page.posted.filter((message) => (message as { type?: string }).type === "send");
const ROWS: ViewMenuItem[] = [
  { kind: "command", name: "/review", dir: "Look", insert: "/review " },
  { kind: "command", name: "/release", dir: "Prepare", insert: "/release " },
];

describe("the menu of /", () => {
  it("opens on a slash at the start only, under its own title", async () => {
    const page = start();
    for (const text of ["1/2", "see /re", "/usr/bin", "// no"]) {
      type(page, text);
      assert.equal(one(page, "mention-menu").hidden, true, text);
    }
    type(page, "/re");
    assert.equal(one(page, "mention-menu").hidden, false);
    assert.equal(one(page, "mention-menu-title").textContent, MENTION_PANEL.slashTitle);
    const asked = await query(page);
    assert.equal(asked.query, "re");
    page.receive({ type: "mentionResults", id: asked.id, items: ROWS, complete: true });
    const input = one(page, "input");
    enter(input);
    assert.equal(input.value, "/review ");
    assert.equal(sentBy(page).length, 0, "choosing never sends");
    assert.equal(one(page, "mention-menu").hidden, true);
  });

  it("replaces the whole name when the caret stands inside it, and keeps the words after it", async () => {
    const page = start();
    const input = one(page, "input");
    input.value = "/re src/a.ts";
    input.setSelectionRange(2, 2);
    input.dispatch("input");
    const asked = await query(page);
    assert.equal(asked.query, "re");
    page.receive({ type: "mentionResults", id: asked.id, items: ROWS, complete: true });
    enter(input);
    assert.equal(input.value, "/review src/a.ts");
    assert.equal(sentBy(page).length, 0);
  });

  it("lets Enter send a complete name that has words after it", async () => {
    const page = start();
    const input = one(page, "input");
    input.value = "/review src/a.ts";
    input.setSelectionRange(3, 3);
    input.dispatch("input");
    const asked = await query(page);
    page.receive({ type: "mentionResults", id: asked.id, items: ROWS, complete: true });
    enter(input);
    assert.equal(sentBy(page).length, 1);
  });

  it("shows what a command does from its first word, never cut at its start like a path", async () => {
    // Seen in VS Code at 290 points (Lot P7): the path's style cut "Look for problems" to "...s in".
    const page = start();
    type(page, "/");
    const asked = await query(page);
    page.receive({ type: "mentionResults", id: asked.id, items: ROWS, complete: true });
    const row = one(page, "mention-menu").byClass("mention-item")[0];
    assert.ok(row !== undefined);
    assert.equal(row.byClass("mention-item-dir").length, 0);
    assert.equal(row.byClass("mention-item-about")[0]?.textContent, "Look");
    const css = readText("media/panel.css");
    const rule = /\.mention-item-about\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    assert.doesNotMatch(rule, /direction:\s*rtl/);
    assert.match(rule, /white-space:\s*normal/);
  });

  it("lets Enter send a command typed to its end, and a word that is none", async () => {
    for (const [text, items] of [
      ["/release", ROWS],
      ["/nothing", []],
    ] as const) {
      const page = start();
      const input = type(page, text);
      const asked = await query(page);
      page.receive({ type: "mentionResults", id: asked.id, items: [...items], complete: true });
      enter(input);
      assert.equal(sentBy(page).length, 1, text);
    }
  });
});
