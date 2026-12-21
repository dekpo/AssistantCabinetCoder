/**
 * Lot P8g (D-102): the user's own rules, the rules of a folder, and Remember this: the pure parts
 * of `memory`, then the session through `receive`, then the page's menu entry.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as vm from "node:vm";
import { after, before, describe, it } from "node:test";
import type { ChatResult, streamChat } from "../src/chat";
import type { ChatBody } from "../src/conversation";
import type { CallRecord } from "../src/log";
import {
  MAX_REMEMBERED_CHARS,
  REMEMBERED_HEADING,
  looksSecret,
  rememberedLine,
  rememberedText,
  userRulesLimitChars,
  userRulesOf,
  withMemory,
  withRemembered,
  withRules,
  type RememberPlace,
} from "../src/memory";
import { MEMORY_PANEL, PANEL, describeUserRules } from "../src/messages";
import {
  MAX_MESSAGE_CHARS,
  parseWebviewMessage,
  type HostMessage,
  type ViewState,
  type ViewTurn,
} from "../src/protocol";
import {
  ChatSession,
  labels,
  type SessionHost,
  type SessionOptions,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import type { EditDecision, EditProposal } from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { fakeWindow, type FakeWindow } from "./support/fake-dom";
import { readText } from "./support/repo";
import { startStub, type Stub } from "./stub-gateway/stub";

describe("the user's rules, pure", () => {
  it("are bounded to a quarter of the memory's share and cut at a line", () => {
    assert.equal(userRulesLimitChars(8000), 2000);
    assert.equal(userRulesOf(undefined, 100), undefined);
    assert.equal(userRulesOf("  \n ", 100), undefined);
    assert.deepEqual(userRulesOf("Four spaces.\n", 100), { text: "Four spaces.\n", cut: false });
    const long = userRulesOf("one\ntwo\nthree\n", 9);
    assert.deepEqual(long, { text: "one\ntwo", cut: true, lastLine: 2 });
  });

  it("come before the project's memory, which wins, and change nothing when absent", () => {
    const memory = { file: "AGENTS.md" as const, text: "Use pnpm.", cut: false };
    assert.equal(withRules("SYSTEM", undefined, memory), withMemory("SYSTEM", memory));
    assert.equal(withRules("SYSTEM", undefined, undefined), "SYSTEM");
    const both = withRules("SYSTEM", { text: "Use npm.", cut: false }, memory);
    assert.ok(both.startsWith("SYSTEM\n\nThe user's own rules, for every project"));
    assert.ok(both.indexOf("Use npm.") < both.indexOf("Use pnpm."));
    assert.ok(both.includes("the project's win"));
    const cut = withRules("S", { text: "a", cut: true, lastLine: 1 }, undefined);
    assert.ok(cut.endsWith("[The user's rules continue: the rest was left out to fit.]"));
  });
});

describe("what is remembered, pure", () => {
  it("is one line of at most 300 characters, cut at a word, with its day", () => {
    assert.equal(rememberedText("  we use\n pnpm   here "), "we use pnpm here");
    assert.equal(rememberedText(" \n "), undefined);
    const long = rememberedText(`${"word ".repeat(100)}end`);
    assert.ok(long !== undefined && long.length <= MAX_REMEMBERED_CHARS);
    assert.ok(long.endsWith("word"));
    assert.equal(rememberedLine("Use pnpm.", new Date(2026, 11, 3)), "- 2026-12-03: Use pnpm.");
  });

  it("goes in a section of its own, made at the end, the file's line ends kept", () => {
    const line = "- 2026-12-20: Use pnpm.";
    assert.equal(withRemembered("", line), `${REMEMBERED_HEADING}\n\n${line}\n`);
    assert.equal(
      withRemembered("# Rules\n\nTabs.\n\n", line),
      `# Rules\n\nTabs.\n\n${REMEMBERED_HEADING}\n\n${line}\n`,
    );
    assert.equal(
      withRemembered("# Rules\r\nTabs.\r\n", line),
      `# Rules\r\nTabs.\r\n\r\n${REMEMBERED_HEADING}\r\n\r\n${line}\r\n`,
    );
  });

  it("joins the section's other lines, before the next heading", () => {
    const first = withRemembered("# Rules\n", "- 2026-12-19: One.");
    const second = withRemembered(`${first}\n## Later\n\nMore.\n`, "- 2026-12-20: Two.");
    assert.equal(
      second,
      `# Rules\n\n${REMEMBERED_HEADING}\n\n- 2026-12-19: One.\n- 2026-12-20: Two.\n\n## Later\n\nMore.\n`,
    );
    // A third level heading belongs to the section.
    const sub = withRemembered(`${REMEMBERED_HEADING}\n\n### Kept\n- a\n`, "- b");
    assert.equal(sub, `${REMEMBERED_HEADING}\n\n### Kept\n- a\n- b\n`);
  });

  it("never keeps what looks like a secret", () => {
    for (const secret of [
      "password: hunter22",
      "the API key = abc123",
      "token=xyz",
      "-----BEGIN OPENSSH PRIVATE KEY-----",
      "use sk-abcdefghijklmnop1234 for tests",
      "ghp_abcdefghijklmnopqrstuvwxyz0123",
      "AKIAABCDEFGHIJKLMNOP",
      "the hash 3f9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d3e2f1a",
    ]) {
      assert.equal(looksSecret(secret), true, secret);
    }
    for (const plain of [
      "We use pnpm here.",
      "Tests run with Vitest, four spaces, no semicolon.",
      "The token parser lives in src/lexer/tokens.ts",
      "src/components/forms/very-long-component-name-for-addresses.tsx",
      "Keep the password field hidden in the login form.",
    ]) {
      assert.equal(looksSecret(plain), false, plain);
    }
  });
});

// --- The session ---------------------------------------------------------------------------------

let parent = "";
let stub: Stub;
const stores: FileStore[] = [];
const sessions: ChatSession[] = [];

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-rules-memory-")));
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
  readonly applied: EditProposal[] = [];
  trusted = true;
  constructor(readonly root: string) {}
  availability(): ToolsAvailability {
    return this.trusted ? "on" : "untrusted";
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
    this.applied.push(proposal);
    const now = proposal.kind === "create" ? "" : await fs.readFile(proposal.absolute, "utf8");
    assert.equal(now, proposal.before);
    const after = now.slice(0, proposal.start) + proposal.newText + now.slice(proposal.end);
    assert.equal(after, proposal.after);
    await fs.writeFile(proposal.absolute, after);
    return "applied";
  }
}

class Host implements SessionHost {
  readonly posted: HostMessage[] = [];
  readonly logs: CallRecord[] = [];
  readonly notes: { kind: string; text: string }[] = [];
  readonly asked: { text: string; places: readonly RememberPlace[] }[] = [];
  readonly userLines: string[] = [];
  rules: string | undefined;
  answer: { text: string; place: RememberPlace } | undefined;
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
  notify(kind: "warning" | "information", text: string): void {
    this.notes.push({ kind, text });
  }
  userRules(): Promise<string | undefined> {
    return Promise.resolve(this.rules);
  }
  askRemember(
    text: string,
    places: readonly RememberPlace[],
  ): Promise<{ text: string; place: RememberPlace } | undefined> {
    this.asked.push({ text, places });
    return Promise.resolve(this.answer);
  }
  rememberForUser(fileLine: string): Promise<boolean> {
    this.userLines.push(fileLine);
    return Promise.resolve(true);
  }
  async rememberInProject(proposal: EditProposal): Promise<boolean> {
    return (await this.workspace.applyProposal(proposal)) === "applied";
  }
  state(): ViewState {
    const last = this.posted.filter((message) => message.type === "state").pop();
    assert.ok(last !== undefined && last.type === "state");
    return last.state;
  }
}

type Step = { name: string; args: Record<string, unknown> }[] | { text: string };

function model(steps: Step[], bodies: ChatBody[]): NonNullable<SessionOptions["send"]> {
  let at = 0;
  return ((_options, body, handlers, _signal, log): Promise<ChatResult> => {
    bodies.push(JSON.parse(JSON.stringify(body)) as ChatBody);
    handlers.onFirstEvent();
    const step = steps[at] ?? { text: "Done." };
    at += 1;
    log({ call: "chat", durationMs: 1, status: 200 });
    if (!Array.isArray(step)) {
      handlers.onText(step.text);
      return Promise.resolve({
        outcome: "complete",
        phase: "answering",
        durationMs: 1,
        finish: "stop",
      });
    }
    return Promise.resolve({
      outcome: "complete",
      phase: "answering",
      durationMs: 1,
      finish: "tool_calls",
      toolCalls: step.map((call, index) => ({
        id: `call_${at}_${index}`,
        name: call.name,
        arguments: JSON.stringify(call.args),
      })),
    });
  }) as typeof streamChat;
}

interface Setup {
  host: Host;
  session: ChatSession;
  bodies: ChatBody[];
  root: string;
}

let counter = 0;

async function setup(
  steps: Step[],
  options: { folderRules?: boolean; files?: Record<string, string>; rules?: string } = {},
): Promise<Setup> {
  counter += 1;
  const root = path.join(parent, `project-${counter}`);
  await fs.mkdir(path.join(root, "src", "api"), { recursive: true });
  await fs.writeFile(path.join(root, "src", "api", "routes.js"), "module.exports = [];\n");
  await fs.writeFile(path.join(root, "src", "api", "users.js"), "module.exports = {};\n");
  for (const [name, text] of Object.entries(options.files ?? {})) {
    await fs.writeFile(path.join(root, name), text);
  }
  const store = new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  const host = new Host(store, new Project(root));
  host.rules = options.rules;
  const bodies: ChatBody[] = [];
  const session = new ChatSession(host, {
    answerUpdateMs: 5,
    saveEveryMs: 20,
    send: model(steps, bodies),
    pauses: { resendMs: 0, retryMs: [0, 0] },
    sleep: () => Promise.resolve(),
    ...(options.folderRules === undefined ? {} : { folderRules: options.folderRules }),
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model: "cabinet-chat" });
  return { host, session, bodies, root };
}

function systemOf(body: ChatBody | undefined): string {
  const first = body?.messages[0];
  return typeof first?.content === "string" ? first.content : "";
}

function resultsOf(body: ChatBody | undefined): string[] {
  return (body?.messages ?? [])
    .filter((message) => message.role === "tool")
    .map((message) => (typeof message.content === "string" ? message.content : ""));
}

describe("the user's rules in a request", () => {
  it("go before the project's file, said in the panel, and nothing changes without them", async () => {
    const without = await setup([], { files: { "AGENTS.md": "Use pnpm.\n" } });
    await without.session.receive({ type: "send", text: "hello" });
    assert.equal(systemOf(without.bodies[0]).includes("The user's own rules"), false);
    assert.equal(without.host.state().memoryNote?.includes(describeUserRules(false)), false);

    const run = await setup([], { files: { "AGENTS.md": "Use pnpm.\n" }, rules: "Use npm.\n" });
    await run.session.receive({ type: "send", text: "hello" });
    const system = systemOf(run.bodies[0]);
    assert.ok(system.includes("The user's own rules, for every project"));
    assert.ok(system.indexOf("Use npm.") < system.indexOf("Use pnpm."));
    assert.ok(run.host.state().memoryNote?.startsWith(describeUserRules(false)));
  });

  it("take a quarter of the memory's share at most, and the panel says they were cut", async () => {
    const rules = Array.from({ length: 4000 }, (_, index) => `Rule ${index}.`).join("\n");
    const run = await setup([], { rules });
    await run.session.receive({ type: "send", text: "hello" });
    const system = systemOf(run.bodies[0]);
    assert.ok(system.includes("Rule 0."));
    assert.equal(system.includes("Rule 3999."), false);
    assert.ok(system.includes("[The user's rules continue"));
    assert.ok(run.host.state().memoryNote?.includes(describeUserRules(true)));
  });

  it("are not read in a folder that is not trusted, where the agent has no tools", async () => {
    const run = await setup([], { rules: "Use npm.\n" });
    run.host.workspace.trusted = false;
    await run.session.receive({ type: "send", text: "hello" });
    assert.equal(systemOf(run.bodies[0]).includes("Use npm."), false);
  });
});

describe("the rules of a folder", () => {
  const read = (file: string): Step => [{ name: "read_file", args: { path: file } }];
  const files = { "src/api/AGENTS.md": "Every route checks the session.\n" };

  it("go once with a file read in that folder, never twice in a conversation", async () => {
    const run = await setup(
      [read("src/api/routes.js"), read("src/api/users.js"), { text: "OK." }],
      {
        folderRules: true,
        files,
      },
    );
    await run.session.receive({ type: "send", text: "look at the routes" });
    const results = resultsOf(run.bodies[2]);
    assert.ok(results[0]?.includes("Instructions of the folder src/api (from src/api/AGENTS.md"));
    assert.ok(results[0]?.includes("Every route checks the session."));
    assert.equal(results[1]?.includes("Every route checks the session."), false);
    // The next message of the same conversation does not get them again.
    const before = run.bodies.length;
    await run.session.receive({ type: "send", text: "and the users" });
    const later = resultsOf(run.bodies.at(-1)).slice(2);
    assert.ok(run.bodies.length > before);
    assert.equal(
      later.some((result) => result.includes("Every route checks")),
      false,
    );
  });

  it("are not added for a session built without the option, nor for the root's file", async () => {
    const off = await setup([read("src/api/routes.js"), { text: "OK." }], { files });
    await off.session.receive({ type: "send", text: "look" });
    assert.equal(resultsOf(off.bodies[1])[0]?.includes("Every route"), false);

    const root = await setup([read("src/api/routes.js"), { text: "OK." }], {
      folderRules: true,
      files: { "AGENTS.md": "Root rules.\n" },
    });
    await root.session.receive({ type: "send", text: "look" });
    assert.equal(resultsOf(root.bodies[1])[0]?.includes("Instructions of the folder"), false);
  });
});

describe("Remember this", () => {
  it("is parsed for a turn only", () => {
    assert.deepEqual(parseWebviewMessage({ type: "remember", turn: 0 }), {
      type: "remember",
      turn: 0,
    });
    assert.equal(parseWebviewMessage({ type: "remember", turn: 0, text: "x" }), undefined);
    assert.equal(parseWebviewMessage({ type: "remember", turn: -1 }), undefined);
  });

  async function answered(text = "we use pnpm here"): Promise<Setup> {
    const run = await setup([{ text: "Noted." }]);
    await run.session.receive({ type: "send", text });
    return run;
  }

  it("is in the message's menu where the editor can show its box", async () => {
    const run = await answered();
    const user = run.host.state().turns[0];
    assert.ok(user?.role === "user");
    assert.equal(user.menu?.remember, true);
  });

  it("keeps the corrected sentence in AGENTS.md, in its section, with its day", async () => {
    const run = await answered("  we use\npnpm here ");
    run.host.answer = { text: "We use pnpm, never npm.", place: "project" };
    await run.session.receive({ type: "remember", turn: 0 });
    assert.deepEqual(run.host.asked, [{ text: "we use pnpm here", places: ["project", "user"] }]);
    const text = await fs.readFile(path.join(run.root, "AGENTS.md"), "utf8");
    assert.match(
      text,
      /^## Remembered for the agent\n\n- \d{4}-\d{2}-\d{2}: We use pnpm, never npm\.\n$/,
    );
    assert.equal(run.host.workspace.applied[0]?.kind, "create");
    assert.deepEqual(run.host.notes, [{ kind: "information", text: MEMORY_PANEL.savedProject }]);
    const record = run.host.logs.find((each) => each.call === "remember");
    assert.equal(record?.insert, 1);
  });

  it("adds to the file the agent reads: CLAUDE.md when it is the only one, only the new part", async () => {
    const run = await setup([{ text: "Noted." }], {
      files: { "CLAUDE.md": "# Project\n\nTabs.\n" },
    });
    await run.session.receive({ type: "send", text: "use tabs" });
    run.host.answer = { text: "Indent with tabs.", place: "project" };
    await run.session.receive({ type: "remember", turn: 0 });
    const text = await fs.readFile(path.join(run.root, "CLAUDE.md"), "utf8");
    assert.ok(text.startsWith("# Project\n\nTabs.\n\n## Remembered for the agent\n\n- "));
    await assert.rejects(fs.stat(path.join(run.root, "AGENTS.md")));
    const proposal = run.host.workspace.applied[0];
    assert.equal(proposal?.kind, "edit");
    assert.equal(proposal?.start, "# Project\n\nTabs.\n".length);
  });

  it("keeps it for the user in their own file", async () => {
    const run = await answered();
    run.host.answer = { text: "Four spaces.", place: "user" };
    await run.session.receive({ type: "remember", turn: 0 });
    assert.equal(run.host.userLines.length, 1);
    assert.match(run.host.userLines[0] ?? "", /^- \d{4}-\d{2}-\d{2}: Four spaces\.$/);
    await assert.rejects(fs.stat(path.join(run.root, "AGENTS.md")));
  });

  it("keeps nothing on No, nor a secret, nor for an answer's turn", async () => {
    const run = await answered();
    run.host.answer = undefined;
    await run.session.receive({ type: "remember", turn: 0 });
    run.host.answer = { text: "password: hunter22", place: "project" };
    await run.session.receive({ type: "remember", turn: 0 });
    await run.session.receive({ type: "remember", turn: 1 });
    await assert.rejects(fs.stat(path.join(run.root, "AGENTS.md")));
    assert.equal(run.host.asked.length, 2);
    assert.deepEqual(run.host.notes, [{ kind: "warning", text: MEMORY_PANEL.secret }]);
    const kept = run.host.logs
      .filter((each) => each.call === "remember")
      .map((each) => each.insert);
    assert.deepEqual(kept, [0, 0]);
  });

  it("offers only the user's file in a folder that is not trusted", async () => {
    const run = await answered();
    run.host.workspace.trusted = false;
    run.host.answer = { text: "Four spaces.", place: "project" };
    await run.session.receive({ type: "remember", turn: 0 });
    assert.deepEqual(run.host.asked.at(-1)?.places, ["user"]);
    await assert.rejects(fs.stat(path.join(run.root, "AGENTS.md")));
    assert.equal(run.host.userLines.length, 0);
  });
});

describe("Remember this in the page", () => {
  const SCRIPT = readText("media/panel.js");
  function page(menu: Record<string, unknown>): FakeWindow {
    const window = fakeWindow();
    vm.runInNewContext(SCRIPT, window.sandbox);
    window.receive({
      type: "labels",
      labels: labels(),
      maxChars: MAX_MESSAGE_CHARS,
      tooLong: PANEL.tooLong(MAX_MESSAGE_CHARS),
      maxImageBytes: 1000,
    });
    const state: ViewState = {
      conversationId: "c1",
      turns: [{ role: "user", text: "we use pnpm", menu } as unknown as ViewTurn],
      phase: "idle",
      since: undefined,
      models: ["cabinet-code"],
      model: "cabinet-code",
      history: [],
      notice: undefined,
      draft: undefined,
    };
    window.receive({ type: "state", state });
    window.app.byClass("message-actions")[0]?.dispatch("click");
    return window;
  }

  it("is the menu's last entry, after a line, and asks the extension", () => {
    const window = page({ remember: true });
    const items = window.app.byClass("message-menu-item");
    assert.equal(items.length, 7);
    const last = items.at(-1);
    assert.equal(last?.getAttribute("data-action"), "remember");
    assert.equal(last?.textContent, `${MEMORY_PANEL.remember}${MEMORY_PANEL.rememberLine}`);
    last?.dispatch("click");
    assert.ok(
      window.posted.some(
        (message) =>
          (message as { type?: string; turn?: number }).type === "remember" &&
          (message as { turn?: number }).turn === 0,
      ),
    );
  });

  it("is not there where the editor cannot show its box", () => {
    assert.equal(page({}).app.byClass("message-menu-item").length, 6);
  });
});

describe("Remember this in the editor", () => {
  const adapter = readText("src/extension.ts");

  // The morning's human test of P8g (21 December 2026): the project's file was written but not
  // shown, so its Undo was not one key away.
  it("shows the project's file once the line is written, the panel keeping the focus", () => {
    const write =
      /rememberInProject: async \(proposal\) => \{[\s\S]*?\n {4}\},\n/.exec(adapter)?.[0] ?? "";
    assert.match(write, /applyProposal\(proposal\)/);
    assert.ok(write.indexOf("showRemembered(") > write.indexOf("applyProposal("));
    assert.match(
      write,
      /return false;[\s\S]*showRemembered\(vscode\.Uri\.file\(proposal\.absolute\)\)/,
    );
    const show = /const showRemembered = async[\s\S]*?\n {2}\};\n/.exec(adapter)?.[0] ?? "";
    assert.match(show, /showTextDocument\(document, \{[^}]*preserveFocus: true/);
  });
});
