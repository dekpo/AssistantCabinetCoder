/**
 * Lot P8h (D-103): Edit Selection, the edit in place: the pure parts of `inplace` (the part sent,
 * the function around the cursor, the request, the reading of the answer, the review), then the
 * session's one request, the log, Continue in the Panel, and the manifest's command and key.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import type { ChatResult, streamChat } from "../src/chat";
import type { ChatBody } from "../src/conversation";
import {
  CONTEXT_LINES,
  INPLACE_ENDS,
  INPLACE_PROMPT,
  MAX_INPLACE_PROBLEMS,
  commonIndent,
  contextAround,
  continueText,
  fenceFor,
  functionAround,
  inPlaceDesk,
  inPlaceMessages,
  inPlaceProposal,
  instructionOf,
  lineOf,
  readInPlaceAnswer,
  reindent,
  wholeLines,
  type InPlaceRequest,
} from "../src/inplace";
import { formatCallLine, type CallRecord } from "../src/log";
import { INPLACE_PANEL } from "../src/messages";
import type { HostMessage } from "../src/protocol";
import {
  ChatSession,
  type SessionHost,
  type SessionOptions,
  type SessionResolution,
  type SessionWorkspace,
} from "../src/session";
import { nodeWorkspaceFs } from "../src/workspace";
import { FileStore, newConversationId } from "../src/store";
import { ConversationTabs, type SavedTabs, type SharedHost } from "../src/tabs";
import { closeAgents } from "../src/transport";
import { readText } from "./support/repo";
import { startStub, type Stub } from "./stub-gateway/stub";

const FILE = [
  "import x from 'x';",
  "",
  "export class Shop {",
  "  total(items) {",
  "    let sum = 0;",
  "    for (const item of items) sum += item.price;",
  "    return sum;",
  "  }",
  "}",
  "",
].join("\n");

function partOf(text: string, first: string, last: string): ReturnType<typeof wholeLines> {
  const start = text.indexOf(first);
  const end = text.indexOf(last) + last.length;
  return wholeLines(text, start, end);
}

describe("the part of an edit in place, pure", () => {
  it("is the whole lines a selection touches, without the last line's end", () => {
    // A selection from the middle of a line to the middle of another.
    const part = wholeLines(FILE, FILE.indexOf("sum = 0"), FILE.indexOf("item.price"));
    assert.equal(
      FILE.slice(part.start, part.end),
      "    let sum = 0;\n    for (const item of items) sum += item.price;",
    );
    assert.deepEqual([part.fromLine, part.toLine], [5, 6]);
    // A selection that ends at the very start of a line leaves that line out, as the editor shows.
    const lineStart = FILE.indexOf("    return sum;");
    const upTo = wholeLines(FILE, FILE.indexOf("    let"), lineStart);
    assert.deepEqual([upTo.fromLine, upTo.toLine], [5, 6]);
    // Windows line ends are not part of the text either.
    const crlf = FILE.replace(/\n/g, "\r\n");
    const windows = wholeLines(crlf, crlf.indexOf("let"), crlf.indexOf("let") + 3);
    assert.equal(crlf.slice(windows.start, windows.end), "    let sum = 0;");
    assert.equal(lineOf(FILE, 0), 1);
  });

  it("is the innermost function around the cursor, or nothing", () => {
    const outline = [
      {
        kind: "class",
        startLine: 2,
        endLine: 8,
        children: [{ kind: "method", startLine: 3, endLine: 7 }],
      },
      { kind: "function", startLine: 10, endLine: 20 },
      { kind: "variable", startLine: 22, endLine: 22 },
    ];
    assert.deepEqual(functionAround(outline, 5), { startLine: 3, endLine: 7 });
    assert.deepEqual(functionAround(outline, 12), { startLine: 10, endLine: 20 });
    // In a class but outside its methods, on a variable, or outside everything: none.
    assert.equal(functionAround(outline, 2), undefined);
    assert.equal(functionAround(outline, 22), undefined);
    assert.equal(functionAround(outline, 40), undefined);
  });

  it("carries some lines before and after, for context only", () => {
    const long = Array.from({ length: 100 }, (_, index) => `line ${index + 1}`).join("\n");
    const part = partOf(long, "line 50", "line 51");
    const { before, after } = contextAround(long, part);
    assert.equal(before.split("\n").length, CONTEXT_LINES);
    assert.ok(before.endsWith("line 49"));
    assert.ok(after.startsWith("line 52"));
    assert.equal(after.split("\n").length, CONTEXT_LINES);
  });
});

function request(text = FILE, instruction = "make it use reduce"): InPlaceRequest {
  return {
    display: "src/shop.js",
    language: "javascript",
    text,
    part: partOf(text, "    let sum", "return sum;"),
    instruction,
    problems: [{ line: 6, severity: "warning", message: "Prefer reduce." }],
  };
}

describe("the request of an edit in place, pure", () => {
  it("is one system message and one user message: the part, its context, the problems, the words", () => {
    const messages = inPlaceMessages(request(), `${INPLACE_PROMPT}\n\nRULES`);
    assert.equal(messages.length, 2);
    assert.equal(messages[0]?.role, "system");
    assert.ok(String(messages[0]?.content).endsWith("RULES"));
    const user = String(messages[1]?.content);
    assert.ok(user.startsWith("File: src/shop.js (javascript)."));
    assert.ok(user.includes("The part to change, lines 5 to 7:\n```javascript\n    let sum = 0;"));
    assert.ok(user.includes("Lines before the part, for context only"));
    assert.ok(user.includes("  total(items) {\n```"));
    assert.ok(
      user.includes("Lines after the part, for context only (do not repeat them):\n```\n  }\n}"),
    );
    assert.ok(user.includes("- line 6, warning: Prefer reduce."));
    assert.ok(user.endsWith("Instruction: make it use reduce"));
    // No tool is ever offered.
    assert.equal(JSON.stringify(messages).includes("tool"), false);
  });

  it("fences the code with more backticks than it holds, and bounds the problems", () => {
    assert.equal(fenceFor("no ticks"), "```");
    assert.equal(fenceFor("a ```` b"), "`````");
    const many = {
      ...request(),
      problems: Array.from({ length: 30 }, (_, index) => ({
        line: 5,
        severity: "error",
        message: `problem ${index}`,
      })),
    };
    const user = String(inPlaceMessages(many, "S")[1]?.content);
    assert.equal(user.split("- line 5, error").length - 1, MAX_INPLACE_PROBLEMS);
  });

  it("takes the user's words trimmed, and none when there are none", () => {
    assert.equal(instructionOf(undefined), undefined);
    assert.equal(instructionOf("   "), undefined);
    assert.equal(instructionOf("  make it async "), "make it async");
    assert.equal(instructionOf("x".repeat(5000))?.length, 2000);
  });
});

describe("the answer of an edit in place, pure", () => {
  const asked = request();

  it("is the code of its one fenced block, without the fence", () => {
    const read = readInPlaceAnswer(
      "```javascript\n    return items.reduce((sum, item) => sum + item.price, 0);\n```\n",
      asked,
    );
    assert.deepEqual(read, {
      ok: true,
      text: "    return items.reduce((sum, item) => sum + item.price, 0);",
    });
  });

  it("puts the part's own indentation back when the model dropped it", () => {
    const read = readInPlaceAnswer(
      "```js\nconst sum = items.reduce((total, item) => {\n  return total + item.price;\n}, 0);\nreturn sum;\n```",
      asked,
    );
    assert.ok(read.ok);
    assert.equal(
      read.text,
      "    const sum = items.reduce((total, item) => {\n      return total + item.price;\n    }, 0);\n    return sum;",
    );
    assert.equal(commonIndent(["  a", "", "    b"]), "  ");
    assert.deepEqual(reindent(["      deeper"], ["    x"]), ["      deeper"]);
  });

  it("takes an answer without a fence that does not talk, and keeps the file's line ends", () => {
    const windows = request(FILE.replace(/\n/g, "\r\n"));
    const read = readInPlaceAnswer("let sum = 0;\nreturn sum;", windows);
    assert.deepEqual(read, { ok: true, text: "    let sum = 0;\r\n    return sum;" });
  });

  it("refuses words, two blocks, words around the code, an empty answer and no change", () => {
    assert.deepEqual(readInPlaceAnswer("Sure! Here is the code you asked for.", asked), {
      ok: false,
      end: "not_code",
    });
    assert.deepEqual(readInPlaceAnswer("```js\na\n```\n\n```js\nb\n```", asked), {
      ok: false,
      end: "not_code",
    });
    assert.deepEqual(readInPlaceAnswer("I changed it:\n```js\nreturn 1;\n```", asked), {
      ok: false,
      end: "not_code",
    });
    assert.deepEqual(readInPlaceAnswer("```js\n\n```", asked), { ok: false, end: "empty" });
    assert.deepEqual(readInPlaceAnswer("   ", asked), { ok: false, end: "empty" });
    const same = FILE.slice(asked.part.start, asked.part.end);
    assert.deepEqual(readInPlaceAnswer(`\`\`\`js\n${same}\n\`\`\``, asked), {
      ok: false,
      end: "unchanged",
    });
  });

  it("takes any text in a prose file, words around included", () => {
    const text = "# Title\n\nSome text here.\n";
    const notes: InPlaceRequest = {
      display: "README.md",
      language: "markdown",
      text,
      part: partOf(text, "Some", "here."),
      instruction: "say it better",
    };
    assert.deepEqual(readInPlaceAnswer("Sure, a clearer sentence.", notes), {
      ok: true,
      text: "Sure, a clearer sentence.",
    });
  });
});

describe("the review of an edit in place, pure", () => {
  const asked = request();
  const newText = "    return items.reduce((sum, item) => sum + item.price, 0);";

  it("is a proposal of the part replaced, the rest as it was", () => {
    const proposal = inPlaceProposal("/p/src/shop.js", "src/shop.js", FILE, asked.part, newText);
    assert.equal(proposal.kind, "edit");
    assert.equal(proposal.before, FILE);
    assert.equal(
      proposal.after,
      FILE.slice(0, asked.part.start) + newText + FILE.slice(asked.part.end),
    );
    assert.deepEqual(
      [proposal.start, proposal.end, proposal.newText],
      [asked.part.start, asked.part.end, newText],
    );
  });

  it("settles once with what the review leaves, or nothing on Reject", () => {
    const proposal = inPlaceProposal("/p/src/shop.js", "src/shop.js", FILE, asked.part, newText);
    const settled: unknown[] = [];
    let changed = 0;
    const desk = inPlaceDesk(proposal, {
      changed: () => {
        changed += 1;
      },
      settle: (edit) => settled.push(edit),
    });
    assert.ok(desk.review.changes.length >= 1);
    desk.typed(proposal.after.replace("0);", "0); // total"));
    assert.equal(changed, 1);
    desk.accept();
    desk.accept();
    desk.reject();
    assert.equal(settled.length, 1);
    const edit = settled[0] as { after: string };
    assert.ok(edit.after.includes("// total"));
    assert.equal(desk.answered, true);
    // Once answered, nothing moves any more.
    desk.typed("anything");
    assert.equal(changed, 1);

    const refused: unknown[] = [];
    const other = inPlaceDesk(proposal, {
      changed: () => undefined,
      settle: (e) => refused.push(e),
    });
    other.reject();
    assert.deepEqual(refused, [undefined]);
  });

  it("continues in the panel with the part's reference and the same words", () => {
    assert.equal(
      continueText("@src/shop.js:5-7", "make it async"),
      "@src/shop.js:5-7 make it async",
    );
    assert.equal(continueText(undefined, "make it async"), "make it async");
  });
});

describe("the log of an edit in place", () => {
  it("has its end and counts, never a text, and an unknown end is other", () => {
    const line = formatCallLine(
      {
        call: "edit_in_place",
        durationMs: 12,
        end: "shown",
        firstMs: 3,
        changes: 2,
        problems: 1,
        chars: 120,
      },
      new Date(0),
    );
    for (const part of [
      "call=edit_in_place",
      "end=shown",
      "changes=2",
      "problems=1",
      "chars=120",
    ]) {
      assert.ok(line.includes(part), part);
    }
    const odd = formatCallLine(
      { call: "edit_in_place", durationMs: 1, end: "make it async" },
      new Date(0),
    );
    assert.ok(odd.includes("end=other"));
    assert.equal(odd.includes("async"), false);
    // A dictation's ends are still its own.
    assert.ok(
      formatCallLine({ call: "dictation", durationMs: 1, end: "shown" }, new Date(0)).includes(
        "end=other",
      ),
    );
  });

  it("has a sentence for every end that is said", () => {
    for (const end of INPLACE_ENDS) {
      if (end === "shown" || end === "no_instruction") {
        continue;
      }
      assert.ok(INPLACE_PANEL.ends[end].length > 0, end);
    }
  });
});

// --- The session's one request ---------------------------------------------------------------------

let parent = "";
let stub: Stub;
let ranged: Stub;
const stores: FileStore[] = [];
const sessions: ChatSession[] = [];
const tabsList: ConversationTabs[] = [];

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-inplace-")));
  stub = await startStub({});
  ranged = await startStub({ mode: "range-server" });
});

after(async () => {
  tabsList.forEach((tabs) => tabs.stop());
  await Promise.all(tabsList.map((tabs) => tabs.flush()));
  sessions.forEach((session) => session.stop());
  await Promise.all(sessions.map((session) => session.flush()));
  await Promise.all(stores.map((store) => store.idle()));
  await stub.close();
  await ranged.close();
  closeAgents();
  await fs.rm(parent, { recursive: true, force: true });
});

let counter = 0;

function sender(
  reply: { text: string; finish?: string; outcome?: ChatResult["outcome"] },
  bodies: ChatBody[],
): NonNullable<SessionOptions["send"]> {
  return ((_options, body, handlers, signal, log): Promise<ChatResult> => {
    bodies.push(JSON.parse(JSON.stringify(body)) as ChatBody);
    log({ call: "chat", durationMs: 1, status: 200 });
    if (signal.aborted) {
      return Promise.resolve({ outcome: "stopped", phase: "reading", durationMs: 1 });
    }
    handlers.onFirstEvent();
    handlers.onText(reply.text);
    return Promise.resolve({
      outcome: reply.outcome ?? "complete",
      phase: "answering",
      durationMs: 1,
      finish: reply.finish ?? "stop",
    });
  }) as typeof streamChat;
}

function hostFor(url: string, logs: CallRecord[], rules?: string): SessionHost {
  counter += 1;
  const store = new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  let now = 1_700_000_000_000;
  return {
    resolve: (): Promise<SessionResolution> =>
      Promise.resolve({ ok: true, options: { baseUrl: url, timeoutSeconds: 10 } }),
    store,
    post: () => undefined,
    confirmDelete: () => Promise.resolve(true),
    log: (record) => logs.push(record),
    preferredModel: () => undefined,
    rememberModel: () => undefined,
    newId: (at) => newConversationId(at),
    clock: () => (now += 1),
    ...(rules === undefined ? {} : { userRules: () => Promise.resolve(rules) }),
  };
}

describe("the session's request of an edit in place", () => {
  it("carries the user's rules and the project's file in a trusted folder", async () => {
    counter += 1;
    const root = path.join(parent, `project-${counter}`);
    await fs.mkdir(root, { recursive: true });
    await fs.writeFile(path.join(root, "AGENTS.md"), "Use pnpm.\n");
    const bodies: ChatBody[] = [];
    const host = hostFor(stub.url, [], "Use tabs.\n");
    host.workspace = {
      availability: () => "on",
      roots: () => [root],
      fs: nodeWorkspaceFs,
    } as unknown as SessionWorkspace;
    const session = new ChatSession(host, { send: sender({ text: "```\nx\n```" }, bodies) });
    sessions.push(session);
    await session.receive({ type: "ready" });
    await session.receive({ type: "selectModel", model: "cabinet-chat" });
    await session.editInPlace(request(), new AbortController().signal, () => undefined);
    const system = String(bodies[0]?.messages[0]?.content);
    assert.ok(system.startsWith(INPLACE_PROMPT));
    assert.ok(system.indexOf("Use tabs.") > 0);
    assert.ok(system.indexOf("Use tabs.") < system.indexOf("Use pnpm."));
    assert.equal(bodies[0]?.tools, undefined);
  });

  it("is one request with the tab's model, no tool, no conversation", async () => {
    const bodies: ChatBody[] = [];
    const logs: CallRecord[] = [];
    const session = new ChatSession(hostFor(stub.url, logs, "Use tabs.\n"), {
      send: sender({ text: "```js\nreturn 1;\n```" }, bodies),
    });
    sessions.push(session);
    await session.receive({ type: "ready" });
    await session.receive({ type: "selectModel", model: "cabinet-chat" });
    let first = 0;
    const outcome = await session.editInPlace(request(), new AbortController().signal, () => {
      first += 1;
    });
    assert.deepEqual(outcome, { ok: true, answer: "```js\nreturn 1;\n```" });
    assert.equal(first, 1);
    assert.equal(bodies.length, 1);
    const body = bodies[0] as ChatBody;
    assert.equal(body.model, "cabinet-chat");
    assert.equal(body.tools, undefined);
    assert.equal(body.messages.length, 2);
    // Without a workspace, the user's rules are not read: the panel's rule for every request.
    assert.ok(String(body.messages[0]?.content).startsWith(INPLACE_PROMPT));
    // No conversation was made or saved.
    assert.deepEqual(await (session as unknown as { host: SessionHost }).host.store.list(), []);
  });

  it("asks for the model's least reasoning level", async () => {
    const bodies: ChatBody[] = [];
    const session = new ChatSession(hostFor(ranged.url, []), {
      send: sender({ text: "```\nx\n```" }, bodies),
    });
    sessions.push(session);
    await session.receive({ type: "ready" });
    await session.receive({ type: "selectModel", model: "coder-mid" });
    await session.editInPlace(request(), new AbortController().signal, () => undefined);
    assert.equal(bodies[0]?.reasoning_effort, "low");
  });

  it("says stopped, failed and a cut answer in its own words, and no model", async () => {
    const stopped = new ChatSession(hostFor(stub.url, []), {
      send: sender({ text: "x" }, []),
    });
    sessions.push(stopped);
    await stopped.receive({ type: "ready" });
    await stopped.receive({ type: "selectModel", model: "cabinet-chat" });
    const controller = new AbortController();
    controller.abort();
    assert.deepEqual(await stopped.editInPlace(request(), controller.signal, () => undefined), {
      ok: false,
      end: "stopped",
    });

    for (const reply of [
      { text: "x", outcome: "failed" as const },
      { text: "```js\nreturn", finish: "length" },
    ]) {
      const session = new ChatSession(hostFor(stub.url, []), { send: sender(reply, []) });
      sessions.push(session);
      await session.receive({ type: "ready" });
      await session.receive({ type: "selectModel", model: "cabinet-chat" });
      assert.deepEqual(
        await session.editInPlace(request(), new AbortController().signal, () => undefined),
        { ok: false, end: "failed" },
      );
    }

    const none = await startStub({ mode: "no-models" });
    try {
      const empty = new ChatSession(hostFor(none.url, []), { send: sender({ text: "x" }, []) });
      sessions.push(empty);
      assert.deepEqual(
        await empty.editInPlace(request(), new AbortController().signal, () => undefined),
        { ok: false, end: "no_model" },
      );
    } finally {
      await none.close();
    }
  });
});

describe("Continue in the Panel", () => {
  it("opens a new conversation with the reference and the words in its composer, not sent", async () => {
    counter += 1;
    const store = new FileStore(path.join(parent, `tabs-${counter}`));
    stores.push(store);
    const posted: HostMessage[] = [];
    const logs: CallRecord[] = [];
    let now = 1_700_000_000_000;
    let saved: unknown;
    const base: SharedHost = {
      resolve: () =>
        Promise.resolve({ ok: true, options: { baseUrl: stub.url, timeoutSeconds: 10 } }),
      confirmDelete: () => Promise.resolve(true),
      log: (record) => logs.push(record),
      preferredModel: () => "cabinet-chat",
      rememberModel: () => undefined,
      newId: (at) => newConversationId(at),
      clock: () => (now += 1),
    };
    const tabs = new ConversationTabs({
      base,
      store,
      post: (message) => posted.push(message),
      makeSession: (host: SessionHost) =>
        new ChatSession(host, { answerUpdateMs: 5, saveEveryMs: 20 }),
      savedTabs: () => saved,
      saveTabs: (list: SavedTabs) => {
        saved = list;
      },
      confirmClose: () => Promise.resolve(true),
      badge: () => undefined,
    });
    tabsList.push(tabs);
    await tabs.receive({ type: "ready" });
    await tabs.receive({ type: "send", text: "an earlier conversation" });
    await tabs.flush();
    const mark = posted.length;
    const chats = logs.filter((record) => record.call === "chat").length;
    assert.equal(chats, 1);
    await tabs.continueInPanel("@src/shop.js:5-7 make it async");
    const after = posted.slice(mark);
    const strip = after.filter((message) => message.type === "tabs").pop();
    assert.ok(strip !== undefined && strip.type === "tabs");
    assert.equal(strip.tabs.length, 2);
    const inserted = after.filter((message) => message.type === "insert");
    assert.deepEqual(
      inserted.map((message) => (message.type === "insert" ? message.texts : [])),
      [["@src/shop.js:5-7 make it async"]],
    );
    // Nothing was sent: the only request is the earlier conversation's.
    assert.equal(logs.filter((record) => record.call === "chat").length, chats);
  });
});

describe("the manifest's Edit Selection", () => {
  it("has its command, its key on both systems, and Escape while it writes", () => {
    const manifest = JSON.parse(readText("package.json")) as {
      contributes: {
        commands: { command: string; title: string }[];
        keybindings: { command: string; key: string; mac?: string; when?: string }[];
        menus: Record<string, { command: string; when?: string }[]>;
      };
    };
    const { commands, keybindings, menus } = manifest.contributes;
    assert.ok(
      commands.some(
        (each) =>
          each.command === "assistantCabinetCoder.editSelection" && each.title === "Edit Selection",
      ),
    );
    const key = keybindings.find((each) => each.command === "assistantCabinetCoder.editSelection");
    assert.equal(key?.key, "ctrl+alt+k");
    assert.equal(key?.mac, "cmd+alt+k");
    assert.ok(key?.when?.includes("editorTextFocus"));
    assert.ok(key?.when?.includes("!inSearchEditor"));
    const stop = keybindings.find((each) => each.command === "assistantCabinetCoder.stopEdit");
    assert.equal(stop?.key, "escape");
    assert.ok(stop?.when?.startsWith("assistantCabinetCoder.editingInPlace"));
    // Not in the editor's context menu: that menu holds the review's commands alone (P5c's test).
    assert.equal(
      (menus["editor/context"] ?? []).some(
        (each) => each.command === "assistantCabinetCoder.editSelection",
      ),
      false,
    );
    // The taken keys are not used: VS Code's Agent mode and developer tools hold Ctrl+Shift+I,
    // and Ctrl+Alt+E is AltGr+E, the euro sign, on a French keyboard.
    for (const taken of ["ctrl+shift+i", "ctrl+i", "ctrl+k", "ctrl+alt+e"]) {
      assert.equal(
        keybindings.some((each) => each.key === taken),
        false,
        taken,
      );
    }
  });
});
