/**
 * Lot P2d (D-046): the project memory file, the summary of a long conversation and Continue after
 * the step limit. The pure functions, the panel's logic against a scripted model (the model list
 * comes from the stub's `small-model` mode, a 32768-token window), the saved format, the webview,
 * the log's new fields, the neutrality of the new texts the model reads, and the privacy of the
 * log (no memory or summary text in any line).
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as vm from "node:vm";
import { after, before, describe, it } from "node:test";
import { MAX_STEPS } from "../src/agent";
import type { ChatResult } from "../src/chat";
import type { MachineCode } from "../src/codes";
import {
  requestBody,
  roundCount,
  type AssistantTurn,
  type ChatBody,
  type Conversation,
  type UserTurn,
} from "../src/conversation";
import { HISTORY_FORMAT, parseConversation, serializeConversation } from "../src/history";
import { formatCallLine, type CallRecord } from "../src/log";
import {
  MEMORY_FILES,
  cutAtLine,
  memoryLimitChars,
  memoryPrompt,
  readProjectMemory,
  withMemory,
} from "../src/memory";
import {
  AGENT_PANEL,
  PANEL,
  describeMemory,
  describeResends,
  describeRetries,
  describeSummary,
} from "../src/messages";
import {
  MAX_MESSAGE_CHARS,
  parseWebviewMessage,
  type HostMessage,
  type ViewState,
  type ViewTurn,
} from "../src/protocol";
import {
  ChatSession,
  MAX_CALLS_PER_STEP,
  MAX_RESENDS,
  MAX_RETRIES,
  PAUSES,
  RESEND_TEMPERATURE,
  RESENT_CODES,
  STEP_RESULT_SHARE,
  labels,
  viewTurn,
  type SessionHost,
  type SessionResolution,
} from "../src/session";
import {
  SUMMARY_INSTRUCTIONS,
  SUMMARY_LEAD,
  SUMMARY_SYSTEM,
  TRANSCRIPT_RESULT_CHARS,
  latestSummary,
  summaryCut,
  summaryRequestBody,
  transcript,
} from "../src/summary";
import { CONTINUE_TEXT, SYSTEM_PROMPT, tooManyCallsResult } from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { startStub, type Stub } from "./stub-gateway/stub";
import { fakeWindow, type FakeElement, type FakeWindow } from "./support/fake-dom";
import { NO_LINKS, tryLink } from "./support/links";
import { readText } from "./support/repo";

/** A text that must never reach a log line. */
const SECRET = "MEMORY-SECRET-7f3a91";
const SUMMARY_SECRET = "SUMMARY-SECRET-55c2e0";
const MEMORY_TEXT = `# Project rules\n\n- Run the tests with make check-${SECRET}.\n- Keep answers short.\n`;
const LINE = "y".repeat(599);

let root: string;
let bare: string;
let outside: string;
let stub: Stub;

before(async () => {
  root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-memory-")));
  bare = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-bare-")));
  outside = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-outside-")));
  await fs.writeFile(path.join(root, "AGENTS.md"), MEMORY_TEXT);
  for (const folder of [root, bare]) {
    for (let index = 1; index <= 6; index += 1) {
      await fs.writeFile(path.join(folder, `big${index}.txt`), `${LINE}\n`.repeat(30));
    }
  }
  stub = await startStub({ mode: "small-model" });
});

after(async () => {
  await stub.close();
  closeAgents();
  for (const folder of [root, bare, outside]) {
    await fs.rm(folder, { recursive: true, force: true });
  }
});

async function folderWith(files: Record<string, string | Uint8Array>): Promise<string> {
  const folder = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-mem-case-")));
  for (const [name, content] of Object.entries(files)) {
    await fs.writeFile(path.join(folder, name), content);
  }
  return folder;
}

describe("the project memory file", () => {
  it("takes an eighth of the window at the guard's 2 characters per token, never below 1000", () => {
    assert.equal(memoryLimitChars(32768, 2), 8192);
    assert.equal(memoryLimitChars(131072, 2), 32768);
    assert.equal(memoryLimitChars(2048, 2), 1000);
  });

  it("is cut after a whole line, and says after which line", () => {
    assert.deepEqual(cutAtLine("abc\ndef\n", 100), { text: "abc\ndef\n", cut: false });
    assert.deepEqual(cutAtLine("abc\ndef\nghi", 9), { text: "abc\ndef", cut: true, lastLine: 2 });
    // A single line longer than the limit is cut where the limit falls.
    assert.deepEqual(cutAtLine("abcdefgh", 3), { text: "abc", cut: true, lastLine: 1 });
  });

  it("is AGENTS.md first, then CLAUDE.md, at the root of the first folder", async () => {
    assert.deepEqual(MEMORY_FILES, ["AGENTS.md", "CLAUDE.md"]);
    const both = await folderWith({ "AGENTS.md": "agents\n", "CLAUDE.md": "claude\n" });
    const claude = await folderWith({ "CLAUDE.md": "claude\n" });
    const emptyAgents = await folderWith({ "AGENTS.md": " \n", "CLAUDE.md": "claude\n" });
    const none = await folderWith({ "README.md": "readme\n" });
    try {
      assert.equal((await readProjectMemory(nodeWorkspaceFs, [both], 1000))?.file, "AGENTS.md");
      assert.equal((await readProjectMemory(nodeWorkspaceFs, [claude], 1000))?.text, "claude\n");
      assert.equal(
        (await readProjectMemory(nodeWorkspaceFs, [emptyAgents], 1000))?.file,
        "CLAUDE.md",
      );
      assert.equal(await readProjectMemory(nodeWorkspaceFs, [none], 1000), undefined);
      // Only the first folder counts.
      assert.equal(await readProjectMemory(nodeWorkspaceFs, [none, both], 1000), undefined);
      assert.equal(await readProjectMemory(nodeWorkspaceFs, [], 1000), undefined);
    } finally {
      for (const folder of [both, claude, emptyAgents, none]) {
        await fs.rm(folder, { recursive: true, force: true });
      }
    }
  });

  it("refuses a link that leads outside", async (t) => {
    await fs.writeFile(path.join(outside, "AGENTS.md"), "outside\n");
    const linked = await folderWith({});
    try {
      if (!(await tryLink(path.join(outside, "AGENTS.md"), path.join(linked, "AGENTS.md")))) {
        t.skip(NO_LINKS);
        return;
      }
      assert.equal(await readProjectMemory(nodeWorkspaceFs, [linked], 1000), undefined);
    } finally {
      await fs.rm(linked, { recursive: true, force: true });
    }
  });

  it("refuses a binary file and a folder of that name", async () => {
    const binary = await folderWith({ "AGENTS.md": new Uint8Array([65, 0, 66, 10]) });
    const folder = await folderWith({});
    await fs.mkdir(path.join(folder, "AGENTS.md"));
    try {
      assert.equal(await readProjectMemory(nodeWorkspaceFs, [binary], 1000), undefined);
      assert.equal(await readProjectMemory(nodeWorkspaceFs, [folder], 1000), undefined);
    } finally {
      for (const each of [binary, folder]) {
        await fs.rm(each, { recursive: true, force: true });
      }
    }
  });

  it("follows the system prompt in the same message, with a note when it was cut", async () => {
    const long = await folderWith({ "AGENTS.md": "rule one\nrule two\nrule three\n" });
    try {
      const memory = await readProjectMemory(nodeWorkspaceFs, [long], 18);
      assert.deepEqual(memory, {
        file: "AGENTS.md",
        text: "rule one\nrule two",
        cut: true,
        lastLine: 2,
      });
      assert.ok(memory !== undefined);
      const prompt = memoryPrompt(memory);
      assert.match(prompt, /^The project's own instructions, from its file AGENTS\.md/);
      assert.match(prompt, /AGENTS\.md continues after line 2: read it with read_file/);
      assert.equal(withMemory("SYSTEM", undefined), "SYSTEM");
      assert.equal(withMemory("SYSTEM", memory), `SYSTEM\n\n${prompt}`);
    } finally {
      await fs.rm(long, { recursive: true, force: true });
    }
  });
});

function user(text: string): UserTurn {
  return { role: "user", text, at: 1 };
}

function answer(text: string, extra: Partial<AssistantTurn> = {}): AssistantTurn {
  return { role: "assistant", text, at: 1, model: "m", state: "complete", ...extra };
}

function conversationOf(turns: Conversation["turns"]): Conversation {
  return { id: "mi9xk2ab-0123abcd", title: "t", createdAt: 1, updatedAt: 1, model: "m", turns };
}

const READ_ROUND = {
  text: "",
  calls: [
    {
      id: "c1",
      name: "read_file",
      arguments: '{"path":"a.py"}',
      result: "r".repeat(3000),
      status: "done" as const,
    },
  ],
};

describe("the summary in the requests", () => {
  it("replaces the turns it covers; the conversation keeps them", () => {
    const conversation = conversationOf([
      user("first"),
      answer("one", { steps: [READ_ROUND] }),
      user("second"),
      answer("two", { summary: { text: "S", turns: 2 } }),
      user("third"),
      answer("", { state: "pending" }),
    ]);
    const body = requestBody(conversation, "m");
    assert.deepEqual(body.messages, [
      { role: "user", content: `${SUMMARY_LEAD}\nS` },
      { role: "user", content: "second" },
      { role: "assistant", content: "two" },
      { role: "user", content: "third" },
    ]);
    assert.equal(roundCount(conversation), 0, "the rounds of covered turns are not sent");
    assert.equal(conversation.turns.length, 6);
    assert.deepEqual(latestSummary(conversation), { text: "S", turns: 2 });
  });

  it("is cut on a user message, before the newest exchange kept whole", () => {
    const turns = [user("a"), answer("1"), user("b"), answer("2"), user("c"), answer("")];
    assert.equal(summaryCut(conversationOf(turns), 4, 1), 2);
    assert.equal(summaryCut(conversationOf(turns), 2, 1), undefined, "nothing before the kept one");
    assert.equal(summaryCut(conversationOf(turns), 4, 0), 4);
    const covered = conversationOf([
      user("a"),
      answer("1"),
      user("b"),
      answer("2", { summary: { text: "S", turns: 2 } }),
      user("c"),
      answer(""),
    ]);
    assert.equal(summaryCut(covered, 4, 1), undefined, "already covered");
  });

  it("is asked with a bounded transcript, no tools and the instructions last", () => {
    const conversation = conversationOf([
      user("first question"),
      answer("first answer", { steps: [READ_ROUND] }),
      user("second question"),
      answer(""),
    ]);
    const text = transcript(conversation, 2, 100_000);
    assert.match(text, /^User: first question\n\nAssistant called read_file \{"path":"a.py"\}/);
    assert.ok(text.includes(`Result: ${"r".repeat(TRANSCRIPT_RESULT_CHARS)} [...]`));
    assert.ok(text.endsWith("Assistant: first answer"));
    assert.ok(!text.includes("second question"));
    const small = transcript(conversation, 2, 200);
    assert.ok(small.includes("Result: [result left out]"));
    assert.ok(small.length <= 200);
    const tiny = transcript(conversation, 2, 60);
    assert.ok(tiny.startsWith("[Earlier messages left out.]"));
    const body = summaryRequestBody(conversation, "m", 2, 100_000);
    assert.equal(body.tools, undefined);
    assert.deepEqual(body.messages[0], { role: "system", content: SUMMARY_SYSTEM });
    const content = body.messages[1]?.content;
    assert.ok(typeof content === "string" && content.endsWith(SUMMARY_INSTRUCTIONS));
  });

  it("puts the previous summary first in the next transcript", () => {
    const conversation = conversationOf([
      user("a"),
      answer("1"),
      user("b"),
      answer("2", { summary: { text: "OLD", turns: 2 } }),
      user("c"),
      answer("3"),
      user("d"),
      answer(""),
    ]);
    const text = transcript(conversation, 6, 100_000);
    assert.ok(text.startsWith(`${SUMMARY_LEAD}\nOLD\n\nUser: b`));
    assert.ok(!text.includes("User: a"));
  });
});

describe("the saved summary", () => {
  it("is read back, and the format of a conversation without images stays 2", () => {
    const conversation = conversationOf([
      user("a"),
      answer("1"),
      user("b"),
      answer("2", { summary: { text: "S", turns: 2 } }),
    ]);
    const text = serializeConversation(conversation);
    assert.equal((JSON.parse(text) as { format: number }).format, HISTORY_FORMAT);
    assert.equal(HISTORY_FORMAT, 2);
    assert.deepEqual(parseConversation(text), conversation);
  });

  it("drops a summary of another shape, and keeps the rest of the file", () => {
    for (const summary of [
      { text: "S", turns: 3 },
      { text: "S", turns: 0 },
      { text: "", turns: 2 },
      { text: 5, turns: 2 },
      { text: "S", turns: 4 },
      "S",
    ]) {
      const file = JSON.parse(
        serializeConversation(conversationOf([user("a"), answer("1"), user("b"), answer("2")])),
      ) as { turns: Record<string, unknown>[] };
      (file.turns[3] as Record<string, unknown>)["summary"] = summary;
      const read = parseConversation(JSON.stringify(file));
      assert.ok(read !== undefined, JSON.stringify(summary));
      assert.equal((read.turns[3] as AssistantTurn).summary, undefined, JSON.stringify(summary));
    }
  });
});

describe("the protocol's continue message", () => {
  it("is accepted with no other field", () => {
    assert.deepEqual(parseWebviewMessage({ type: "continue" }), { type: "continue" });
    assert.equal(parseWebviewMessage({ type: "continue", text: "x" }), undefined);
  });
});

describe("the log's new fields", () => {
  it("writes counts only, and drops a value of another shape", () => {
    const line = formatCallLine(
      { call: "chat", durationMs: 1, memory: 120, summary: 4, summarised: 2 },
      new Date(0),
    );
    assert.match(line, / memory=120 summary=4 summarised=2$/);
    const bad = formatCallLine(
      { call: "chat", durationMs: 1, memory: "x" as unknown as number, summary: -1 },
      new Date(0),
    );
    assert.equal(/memory=|summary=/.test(bad), false);
  });
});

describe("neutrality guard of the new texts the model reads", () => {
  const FORBIDDEN =
    /cabinet|lawyer|attorney|avocat|legal|law firm|notary|doctor|medical|patient|client file|accountant|bank|company|firm|office|employee|assistant cabinet/i;

  it("holds in memory.ts, summary.ts and the Continue text", () => {
    for (const file of ["src/memory.ts", "src/summary.ts"]) {
      const source = readText(file)
        .split("\n")
        .filter((line) => !/^\s*(\*|\/\/|\/\*\*)/.test(line))
        .join("\n");
      assert.equal(FORBIDDEN.test(source), false, file);
    }
    assert.equal(FORBIDDEN.test(CONTINUE_TEXT), false);
  });
});

/** One scripted reply of the model: tool calls, or a final text. */
type Reply = { calls: { name: string; arguments: string }[] } | { text: string };

interface Script {
  replies: Reply[];
  /** What the summary's request answers. */
  summary: ChatResult["outcome"] | "empty";
  bodies: ChatBody[];
  summaries: ChatBody[];
}

function scripted(script: Script): ConstructorParameters<typeof ChatSession>[1] {
  let index = 0;
  return {
    send: (_options, body, handlers, _signal, log): Promise<ChatResult> => {
      const copy = JSON.parse(JSON.stringify(body)) as ChatBody;
      const promptTokens = Math.ceil(JSON.stringify(body).length / 3.5);
      if (body.tools === undefined) {
        script.summaries.push(copy);
        const outcome = script.summary;
        log({
          call: "chat",
          status: outcome === "failed" ? 504 : 200,
          durationMs: 1,
          promptTokens,
          ...(outcome === "failed" ? { code: "provider_error" as const } : {}),
        });
        if (outcome === "complete") {
          handlers.onFirstEvent();
          handlers.onText(`Summary ${SUMMARY_SECRET}`);
        }
        return Promise.resolve(
          outcome === "failed"
            ? { outcome: "failed", phase: "reading", durationMs: 1, code: "provider_error" }
            : outcome === "stopped"
              ? { outcome: "stopped", phase: "reading", durationMs: 1 }
              : { outcome: "complete", phase: "answering", durationMs: 1, promptTokens },
        );
      }
      script.bodies.push(copy);
      log({ call: "chat", status: 200, durationMs: 1, promptTokens });
      handlers.onFirstEvent();
      const reply = script.replies[index] ?? { text: "done" };
      index += 1;
      if ("text" in reply) {
        handlers.onText(reply.text);
        return Promise.resolve({
          outcome: "complete",
          phase: "answering",
          durationMs: 1,
          promptTokens,
        });
      }
      return Promise.resolve({
        outcome: "complete",
        phase: "answering",
        durationMs: 1,
        promptTokens,
        toolCalls: reply.calls.map((call, position) => ({
          id: `call_${index}_${position}`,
          ...call,
        })),
      });
    },
  };
}

class Host implements SessionHost {
  readonly posted: HostMessage[] = [];
  readonly logs: CallRecord[] = [];
  now = 1_700_000_000_000;
  availability: "on" | "untrusted" = "on";
  readonly saved: string[] = [];
  readonly store = {
    list: () => Promise.resolve([]),
    load: () => Promise.resolve("missing" as const),
    save: (conversation: Conversation) => {
      this.saved.push(serializeConversation(conversation));
      return Promise.resolve();
    },
    remove: () => Promise.resolve(),
  };
  readonly workspace;

  constructor(folder: string) {
    this.workspace = {
      availability: () => this.availability,
      roots: () => [folder],
      fs: nodeWorkspaceFs,
      showProposal: () => Promise.resolve(),
      closeProposal: () => Promise.resolve(),
      applyProposal: () => Promise.resolve("not_applied" as const),
    };
  }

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
    return "cabinet-small";
  }

  rememberModel(): void {
    // Not needed here.
  }

  newId(now: number): string {
    return `${now.toString(36)}-0123abcd`;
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

function script(replies: Reply[], summary: Script["summary"] = "complete"): Script {
  return { replies, summary, bodies: [], summaries: [] };
}

const read = (file: string): Reply => ({
  calls: [{ name: "read_file", arguments: JSON.stringify({ path: file }) }],
});

/** Three messages, each reading two large files: the third asks for a summary first. */
const THREE_MESSAGES: Reply[] = [
  read("big1.txt"),
  read("big2.txt"),
  { text: "one" },
  read("big3.txt"),
  read("big4.txt"),
  { text: "two" },
  { text: "three" },
];

async function sendThree(session: ChatSession): Promise<void> {
  await session.refreshModels();
  await session.receive({ type: "send", text: "first message" });
  await session.receive({ type: "send", text: "second message" });
  await session.receive({ type: "send", text: "third message" });
}

function logLines(host: Host): string {
  return host.logs.map((record) => formatCallLine(record, new Date(0))).join("\n");
}

describe("the panel with a project memory file", () => {
  it("sends it after the system prompt, names it in the panel and logs its size only", async () => {
    const host = new Host(root);
    const run = script([{ text: "ok" }]);
    const session = new ChatSession(host, scripted(run));
    await session.refreshModels();
    await session.receive({ type: "send", text: "hello" });
    const system = run.bodies[0]?.messages[0];
    assert.deepEqual(system, {
      role: "system",
      content: withMemory(SYSTEM_PROMPT, {
        file: "AGENTS.md",
        text: MEMORY_TEXT,
        cut: false,
      }),
    });
    const chat = host.logs.find((record) => record.call === "chat");
    assert.equal(chat?.memory, MEMORY_TEXT.length);
    assert.equal(
      host.lastState().memoryNote,
      describeMemory("AGENTS.md", false, MEMORY_TEXT.length),
    );
    assert.equal(logLines(host).includes(SECRET), false, "no memory text in the log");
    assert.equal(logLines(host).includes("AGENTS"), false, "no file name in the log");
    await session.flush();
  });

  it("is named as soon as the panel is shown, before any message", async () => {
    const host = new Host(root);
    const session = new ChatSession(host, scripted(script([])));
    await session.refreshModels();
    await session.receive({ type: "ready" });
    assert.equal(
      host.lastState().memoryNote,
      describeMemory("AGENTS.md", false, MEMORY_TEXT.length),
    );
    await session.flush();
  });

  it("sends the system prompt alone without one, and reads nothing when the tools are off", async () => {
    const host = new Host(bare);
    const run = script([{ text: "ok" }]);
    const session = new ChatSession(host, scripted(run));
    await session.refreshModels();
    await session.receive({ type: "send", text: "hello" });
    assert.deepEqual(run.bodies[0]?.messages[0], { role: "system", content: SYSTEM_PROMPT });
    assert.equal(host.lastState().memoryNote, undefined);
    assert.equal(host.logs.find((record) => record.call === "chat")?.memory, undefined);
    const untrusted = new Host(root);
    untrusted.availability = "untrusted";
    const plain = new ChatSession(untrusted, scripted(script([{ text: "ok" }])));
    assert.equal(await plain.readMemory("cabinet-small"), undefined);
    await session.flush();
  });

  it("says when the file was cut to its share of the window", async () => {
    const big = await folderWith({ "CLAUDE.md": `${"rule line of the project\n".repeat(600)}` });
    try {
      const host = new Host(big);
      const session = new ChatSession(host, scripted(script([{ text: "ok" }])));
      await session.refreshModels();
      await session.receive({ type: "send", text: "hello" });
      const sent = host.logs.find((record) => record.call === "chat")?.memory ?? 0;
      assert.ok(sent > 8000 && sent <= 8192, String(sent));
      assert.equal(host.lastState().memoryNote, describeMemory("CLAUDE.md", true, sent));
      await session.flush();
    } finally {
      await fs.rm(big, { recursive: true, force: true });
    }
  });
});

describe("the panel's summary of a long conversation", () => {
  it("is asked once the earlier messages fill half the limit, and replaces them after", async () => {
    const host = new Host(bare);
    const run = script(THREE_MESSAGES);
    const session = new ChatSession(host, scripted(run));
    await sendThree(session);
    assert.equal(run.summaries.length, 1);
    const asked = run.summaries[0] as ChatBody;
    const transcriptText = asked.messages[1]?.content;
    assert.ok(
      typeof transcriptText === "string" && transcriptText.startsWith("User: first message"),
    );
    assert.ok(!transcriptText.includes("second message"), "the newest exchange stays whole");
    const third = run.bodies[run.bodies.length - 1] as ChatBody;
    assert.deepEqual(third.messages[1], {
      role: "user",
      content: `${SUMMARY_LEAD}\nSummary ${SUMMARY_SECRET}`,
    });
    assert.deepEqual(third.messages[2], { role: "user", content: "second message" });
    assert.equal(
      third.messages.some((message) => message.content === "first message"),
      false,
    );
    const conversation = session.conversation;
    assert.equal(conversation.turns.length, 6, "the saved conversation keeps every turn");
    assert.deepEqual((conversation.turns[5] as AssistantTurn).summary, {
      text: `Summary ${SUMMARY_SECRET}`,
      turns: 2,
    });
    const view = host.lastState().turns[5];
    assert.ok(view?.role === "assistant");
    assert.equal(view.summary?.title, describeSummary(2));
    const summaryLine = host.logs.find((record) => record.summary !== undefined);
    assert.equal(summaryLine?.summary, 2);
    const lastChat = host.logs.filter((record) => record.call === "chat").pop();
    assert.equal(lastChat?.summarised, 2);
    assert.equal(logLines(host).includes(SUMMARY_SECRET), false, "no summary text in the log");
    await session.flush();
    const saved = parseConversation(host.saved[host.saved.length - 1] ?? "");
    assert.deepEqual((saved?.turns[5] as AssistantTurn).summary?.turns, 2);
  });

  it("is not asked while the conversation is small", async () => {
    const host = new Host(bare);
    const run = script([{ text: "one" }, { text: "two" }, { text: "three" }]);
    const session = new ChatSession(host, scripted(run));
    await sendThree(session);
    assert.equal(run.summaries.length, 0);
    assert.equal(
      host.logs.some((record) => record.summary !== undefined),
      false,
    );
    await session.flush();
  });

  it("leaves the conversation as it was when the summary fails, and stops with Stop", async () => {
    const failing = new Host(bare);
    const failed = script(THREE_MESSAGES, "failed");
    const session = new ChatSession(failing, scripted(failed));
    await sendThree(session);
    const last = session.conversation.turns[5] as AssistantTurn;
    assert.equal(last.summary, undefined);
    assert.equal(last.state, "complete");
    assert.equal(last.text, "three");
    assert.equal(failed.bodies[failed.bodies.length - 1]?.messages[1]?.content, "first message");
    await session.flush();

    const stopping = new Host(bare);
    const stopped = script(THREE_MESSAGES, "stopped");
    const other = new ChatSession(stopping, scripted(stopped));
    await sendThree(other);
    const end = other.conversation.turns[5] as AssistantTurn;
    assert.equal(end.state, "stopped");
    assert.equal(end.summary, undefined);
    await other.flush();
  });
});

describe("Continue after the ceiling of steps (Lot P2r)", () => {
  it("is offered only at the ceiling: the loop went on by itself past 25 steps", async () => {
    const host = new Host(bare);
    // Every call is a new one (a missing file each time), so the loop never goes in circles.
    const loop: Reply[] = Array.from({ length: MAX_STEPS }, (_, index) =>
      read(`missing${index}.txt`),
    );
    const run = script([...loop, { text: "finished" }]);
    const session = new ChatSession(host, scripted(run));
    await session.refreshModels();
    // Continue before any limit sends nothing.
    await session.receive({ type: "continue" });
    assert.equal(run.bodies.length, 0);
    await session.receive({ type: "send", text: "a long task" });
    assert.equal(run.bodies.length, MAX_STEPS, "no stop for the user after 25 steps");
    for (const body of run.bodies) {
      assert.equal(
        body.messages.filter((message) => message.role === "user").length,
        1,
        "no user message is added while the loop goes on",
      );
    }
    const limited = host.lastState().turns[1];
    assert.ok(limited?.role === "assistant");
    assert.equal(limited.note, "stepLimit");
    assert.equal(limited.canContinue, true);
    await session.receive({ type: "continue" });
    const turns = session.conversation.turns;
    assert.equal(turns.length, 4);
    assert.deepEqual([turns[2]?.role, (turns[2] as UserTurn).text], ["user", CONTINUE_TEXT]);
    assert.equal((turns[3] as AssistantTurn).text, "finished");
    const after = host.lastState().turns;
    assert.equal((after[1] as { canContinue?: true }).canContinue, undefined);
    assert.equal((after[3] as { canContinue?: true }).canContinue, undefined);
    await session.flush();
  });
});

describe("the calls of one step", () => {
  it("run at most 8, share two results' worth of the window, and the rest are made again", async () => {
    const host = new Host(bare);
    const many: Reply = {
      calls: Array.from({ length: 10 }, (_, index) => ({
        name: "read_file",
        arguments: JSON.stringify({ path: `big${(index % 6) + 1}.txt`, start_line: index + 1 }),
      })),
    };
    const run = script([many, { text: "done" }]);
    const session = new ChatSession(host, scripted(run));
    await session.refreshModels();
    await session.receive({ type: "send", text: "read them all" });
    const calls = (session.conversation.turns[1] as AssistantTurn).steps?.[0]?.calls ?? [];
    assert.equal(calls.length, 10);
    // 32768 tokens at 2 characters each: a result's share is 16384; eight calls share twice that.
    for (const call of calls.slice(0, MAX_CALLS_PER_STEP)) {
      assert.equal(call.status, "done");
      assert.ok((call.result?.length ?? 0) <= (STEP_RESULT_SHARE * 16_384) / 8, call.result);
    }
    for (const call of calls.slice(MAX_CALLS_PER_STEP)) {
      assert.deepEqual([call.status, call.result], ["failed", tooManyCallsResult(8)]);
    }
    const reasons = host.logs.filter((record) => record.call === "tool").map((r) => r.reason);
    assert.deepEqual(reasons.slice(-2), ["too_many_calls", "too_many_calls"]);
    const second = run.bodies[1] as ChatBody;
    assert.ok(JSON.stringify(second).length < 0.9 * 2 * 32768, "the next request fits the window");
    await session.flush();
  });

  it("keep the whole share for one or two calls", async () => {
    const host = new Host(bare);
    const run = script([read("big1.txt"), { text: "done" }]);
    const session = new ChatSession(host, scripted(run));
    await session.refreshModels();
    await session.receive({ type: "send", text: "read one" });
    const result = (session.conversation.turns[1] as AssistantTurn).steps?.[0]?.calls[0]?.result;
    assert.ok((result?.length ?? 0) > 8192, "a single call keeps a quarter of the window");
    await session.flush();
  });
});

/** One attempt of a flaky engine: a failure (with words written first), or a reply. */
type Attempt = { fail: MachineCode; wrote?: string } | Reply;

function flaky(
  attempts: Attempt[],
  bodies: ChatBody[],
  stopAt?: () => AbortSignal | void,
): ConstructorParameters<typeof ChatSession>[1] {
  let index = 0;
  return {
    send: (_options, body, handlers, _signal, log): Promise<ChatResult> => {
      bodies.push(JSON.parse(JSON.stringify(body)) as ChatBody);
      const attempt = attempts[index] ?? { text: "done" };
      index += 1;
      stopAt?.();
      if ("fail" in attempt) {
        if (attempt.wrote !== undefined) {
          handlers.onFirstEvent();
          handlers.onText(attempt.wrote);
        }
        log({ call: "chat", durationMs: 1, code: attempt.fail });
        return Promise.resolve({
          outcome: "failed",
          phase: attempt.wrote === undefined ? "reading" : "answering",
          durationMs: 1,
          code: attempt.fail,
        });
      }
      log({ call: "chat", durationMs: 1 });
      handlers.onFirstEvent();
      if ("text" in attempt) {
        handlers.onText(attempt.text);
        return Promise.resolve({ outcome: "complete", phase: "answering", durationMs: 1 });
      }
      return Promise.resolve({
        outcome: "complete",
        phase: "answering",
        durationMs: 1,
        toolCalls: attempt.calls.map((call, position) => ({
          id: `call_${index}_${position}`,
          ...call,
        })),
      });
    },
  };
}

describe("a request the engine failed", () => {
  it("is sent again with a lower temperature, without the failed words, and says so", async () => {
    const host = new Host(bare);
    const bodies: ChatBody[] = [];
    const session = new ChatSession(
      host,
      flaky(
        [read("big1.txt"), { fail: "provider_error", wrote: "half" }, { text: "whole" }],
        bodies,
      ),
    );
    await session.refreshModels();
    await session.receive({ type: "send", text: "go" });
    assert.equal(bodies.length, 3);
    assert.equal(bodies[1]?.temperature, undefined, "a first send sets no temperature");
    assert.deepEqual(bodies[2], { ...bodies[1], temperature: RESEND_TEMPERATURE });
    assert.equal(RESEND_TEMPERATURE, 0.2);
    const turn = session.conversation.turns[1] as AssistantTurn;
    assert.deepEqual([turn.state, turn.text, turn.resends], ["complete", "whole", 1]);
    assert.equal(turn.steps?.length, 1, "the tool ran once");
    assert.equal(host.logs.filter((record) => record.call === "tool").length, 1);
    const lines = host.logs.filter((record) => record.call === "chat");
    assert.deepEqual(
      lines.map((record) => record.resend),
      [undefined, undefined, 1],
    );
    assert.match(formatCallLine(lines[2] as CallRecord, new Date(0)), / resend=1/);
    const view = host.lastState().turns[1];
    assert.ok(view?.role === "assistant");
    assert.equal(view.resendNote, describeResends(1));
    assert.equal(view.canContinue, undefined);
    await session.flush();
    assert.equal(
      (parseConversation(host.saved[host.saved.length - 1] ?? "")?.turns[1] as AssistantTurn)
        .resends,
      1,
    );
  });

  it("is sent four times, then tried twice more after pauses; Continue then carries on (Lot P2r)", async () => {
    const host = new Host(bare);
    const bodies: ChatBody[] = [];
    const slept: number[] = [];
    const failure: Attempt = { fail: "empty_answer" };
    const failures = Array.from({ length: 1 + MAX_RESENDS + MAX_RETRIES }, () => failure);
    const session = new ChatSession(host, {
      ...flaky([read("big1.txt"), ...failures, { text: "carried on" }], bodies),
      sleep: (ms) => {
        slept.push(ms);
        return Promise.resolve();
      },
    });
    await session.refreshModels();
    await session.receive({ type: "send", text: "go" });
    assert.equal(MAX_RESENDS, 3);
    assert.equal(MAX_RETRIES, 2);
    assert.equal(bodies.length, 7, "one step, the request, three resends and two new tries");
    assert.deepEqual(
      slept,
      [...PAUSES.retryMs],
      "a pause before each new try, none before a resend",
    );
    assert.deepEqual(PAUSES.retryMs, [10_000, 30_000]);
    assert.deepEqual(
      host.logs.filter((record) => record.call === "chat").map((record) => record.retry),
      [undefined, undefined, undefined, undefined, undefined, 1, 2],
    );
    const failed = session.conversation.turns[1] as AssistantTurn;
    assert.deepEqual(
      [failed.state, failed.code, failed.resends, failed.retries],
      ["failed", "empty_answer", 3, 2],
    );
    const view = host.lastState().turns[1];
    assert.ok(view?.role === "assistant" && view.canContinue === true);
    assert.equal(view.resendNote, `${describeResends(3)} ${describeRetries(2)}`);
    await session.receive({ type: "continue" });
    const next = bodies[7] as ChatBody;
    assert.ok(
      next.messages.some((message) => message.role === "tool"),
      "the step is sent",
    );
    assert.deepEqual(next.messages[next.messages.length - 1], {
      role: "user",
      content: CONTINUE_TEXT,
    });
    assert.equal((session.conversation.turns[3] as AssistantTurn).text, "carried on");
    await session.flush();
  });

  it("is not sent again for another failure, and Continue is not offered then", async () => {
    const host = new Host(bare);
    const bodies: ChatBody[] = [];
    const session = new ChatSession(host, flaky([{ fail: "server_busy" }], bodies));
    await session.refreshModels();
    await session.receive({ type: "send", text: "go" });
    assert.equal(bodies.length, 1);
    const view = host.lastState().turns[1];
    assert.ok(view?.role === "assistant");
    assert.equal(view.canContinue, undefined);
    assert.equal(view.resendNote, undefined);
    await session.receive({ type: "continue" });
    assert.equal(bodies.length, 1);
    assert.deepEqual([...RESENT_CODES], ["provider_error", "empty_answer"]);
    await session.flush();
  });

  it("is not sent again once Stop was clicked", async () => {
    const host = new Host(bare);
    const bodies: ChatBody[] = [];
    const holder: { session?: ChatSession } = {};
    const session = new ChatSession(
      host,
      flaky([{ fail: "provider_error" }], bodies, () => holder.session?.stop()),
    );
    holder.session = session;
    await session.refreshModels();
    await session.receive({ type: "send", text: "go" });
    assert.equal(bodies.length, 1);
    await session.flush();
  });

  it("shows the note and the Continue button under the failure in the webview", () => {
    const page = startPage();
    const failed: ViewTurn = {
      ...viewTurn(answer("", { state: "failed", code: "provider_error", resends: 3 })),
      canContinue: true,
    } as ViewTurn;
    page.receive({
      type: "state",
      state: viewState({ turns: [{ role: "user", text: "q" }, failed] }),
    });
    assert.equal(only(page, "resend-note").textContent, describeResends(3));
    const turn = page.app.byClass("assistant")[0];
    assert.ok(turn !== undefined);
    const order = turn.children.map((child) => (child as FakeElement).className);
    assert.ok(order.indexOf("failure") < order.indexOf("continue"), order.join(" "));
  });
});

const SCRIPT = readText("media/panel.js");

function startPage(): FakeWindow {
  const page = fakeWindow();
  vm.runInNewContext(SCRIPT, page.sandbox);
  page.receive({
    type: "labels",
    labels: labels(),
    maxChars: MAX_MESSAGE_CHARS,
    tooLong: PANEL.tooLong(MAX_MESSAGE_CHARS),
  });
  return page;
}

function viewState(overrides: Partial<ViewState> = {}): ViewState {
  return {
    conversationId: "mi9xk2ab-0123abcd",
    turns: [],
    phase: "idle",
    since: undefined,
    models: ["cabinet-chat"],
    model: "cabinet-chat",
    history: [],
    notice: undefined,
    draft: undefined,
    ...overrides,
  };
}

function only(page: FakeWindow, className: string): FakeElement {
  const found = page.app.byClass(className)[0];
  assert.ok(found !== undefined, className);
  return found;
}

describe("the webview of Lot P2d", () => {
  it("shows the memory line, the folded summary and the Continue button", () => {
    const page = startPage();
    const limited: ViewTurn = {
      ...viewTurn(
        answer("partial", {
          stepLimit: true,
          summary: { text: "Earlier: **found** `x`.\n\n```\ncode\n```", turns: 4 },
        }),
      ),
      canContinue: true,
    } as ViewTurn;
    page.receive({
      type: "state",
      state: viewState({
        turns: [{ role: "user", text: "q" }, limited],
        memoryNote: describeMemory("AGENTS.md", false, 10),
      }),
    });
    const note = only(page, "memory-note");
    assert.equal(note.hidden, false);
    assert.equal(note.textContent, "Project instructions: AGENTS.md.");
    const fold = only(page, "summary");
    assert.equal(fold.tagName, "DETAILS");
    assert.equal(only(page, "summary-title").textContent, describeSummary(4));
    assert.ok(only(page, "summary-text").textContent.includes("found"));
    assert.equal(page.app.byClass("copy-code").length, 0, "no copy icon in a summary");
    const button = only(page, "continue");
    assert.equal(button.textContent, AGENT_PANEL.continueTask);
    button.dispatch("click");
    assert.deepEqual(page.posted[page.posted.length - 1], { type: "continue" });
    page.receive({ type: "state", state: viewState() });
    assert.equal(only(page, "memory-note").hidden, true);
    assert.equal(page.app.byClass("continue").length, 0);
  });

  it("names the summary's phase", () => {
    const page = startPage();
    page.receive({
      type: "state",
      state: viewState({
        phase: "summary",
        since: Date.now(),
        turns: [{ role: "user", text: "q" }, viewTurn(answer("", { state: "pending" }))],
      }),
    });
    assert.ok(only(page, "phase-text").textContent.startsWith(AGENT_PANEL.summarising));
  });
});
