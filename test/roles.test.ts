/**
 * Lot P3 (D-060): the server's catalogue of roles in the panel. The reading of contract section 4
 * (every rule, hostile values), the mapping of a role's tool names, what the model reads with a
 * role in every mode (the panel's prompt first and unchanged, the role's part bounded), the saved
 * field, its reading back and the fork, the webview's new messages, the panel against the stub (a
 * catalogue, none, a malformed one, one that changes), the refusal of a tool the role does not
 * allow, the log (`role=1`, never the id) and the webview's picker.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as vm from "node:vm";
import { after, before, describe, it } from "node:test";
import { getAgents } from "../src/client";
import { streamChat } from "../src/chat";
import {
  forkConversation,
  newConversation,
  type ChatBody,
  type Conversation,
} from "../src/conversation";
import { parseConversation, serializeConversation } from "../src/history";
import {
  ANSWER_LANGUAGES,
  answerLanguageOf,
  languageSentence,
  parseDesktopLocale,
} from "../src/language";
import { formatCallLine, LOG_LANGUAGES, LOG_TOOL_REASONS, type CallRecord } from "../src/log";
import { ROLE_PANEL, TOOL_NOTES } from "../src/messages";
import { MODES, type Mode } from "../src/modes";
import {
  parseWebviewMessage,
  ROLE_ID_PATTERN,
  type HostMessage,
  type ViewState,
} from "../src/protocol";
import {
  MAX_ROLE_INSTRUCTIONS_CHARS,
  MAX_ROLE_TOOLS,
  filterTools,
  parseRole,
  parseRoles,
  roleLimitChars,
  rolePrompt,
  roleTools,
  withRole,
  type Role,
} from "../src/roles";
import {
  ChatSession,
  GUARD_CHARS_PER_TOKEN,
  labels,
  type SessionHost,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import {
  CARRY_OUT_PLAN_TEXT,
  ROLE_TOOL_RESULT,
  SYSTEM_PROMPT,
  runToolCall,
  systemPromptFor,
  toolDefinitionsFor,
  type ToolDeps,
} from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { fakeWindow, type FakeElement, type FakeWindow } from "./support/fake-dom";
import { readText } from "./support/repo";
import { STUB_AGENTS, STUB_AGENTS_MALFORMED, startStub, type Stub } from "./stub-gateway/stub";

const SECRET_ID = "secret-role-7f3a";
const SECRET_TEXT = "ROLE-INSTRUCTIONS-SECRET-90be";

function entry(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "reviewer",
    name: "Reviewer",
    description: "Reviews without editing",
    model: null,
    tools: ["read", "search"],
    instructions: "Review it.",
    user_invocable: true,
    ...overrides,
  };
}

function catalogue(data: unknown[]): unknown {
  return { object: "list", ide_api: 1, data };
}

function role(overrides: Partial<Role> = {}): Role {
  return {
    id: "reviewer",
    name: "Reviewer",
    description: "Reviews without editing",
    model: undefined,
    tools: ["read", "search"],
    instructions: "Review it.",
    userInvocable: true,
    ...overrides,
  };
}

describe("the catalogue's entries (contract section 4)", () => {
  it("reads a whole entry, and the defaults of the optional fields", () => {
    assert.deepEqual(parseRole(entry()), role());
    const bare = parseRole({ id: "a", name: "A", description: "D" });
    assert.deepEqual(bare, {
      id: "a",
      name: "A",
      description: "D",
      model: undefined,
      tools: undefined,
      instructions: "",
      userInvocable: true,
    });
    assert.equal(parseRole(entry({ user_invocable: false }))?.userInvocable, false);
    assert.equal(parseRole(entry({ model: "cabinet-code" }))?.model, "cabinet-code");
    assert.equal(parseRole(entry({ tools: null }))?.tools, undefined);
  });

  it("drops an id that breaks the pattern", () => {
    for (const id of ["", "Reviewer", "-a", "a_b", "a b", "a".repeat(49), 7, null, "__proto__"]) {
      assert.equal(parseRole(entry({ id })), undefined, String(id));
    }
    for (const id of ["a", "0", "a-b-1", "a".repeat(48)]) {
      assert.equal(parseRole(entry({ id }))?.id, id);
      assert.equal(ROLE_ID_PATTERN.test(id), true);
    }
  });

  it("bounds the name and the description in characters, not in code units", () => {
    const wide = String.fromCodePoint(0x1f600);
    assert.equal(parseRole(entry({ name: wide.repeat(80) }))?.name, wide.repeat(80));
    assert.equal(parseRole(entry({ name: "x".repeat(81) })), undefined);
    assert.equal(parseRole(entry({ description: "x".repeat(300) }))?.description.length, 300);
    assert.equal(parseRole(entry({ description: "x".repeat(301) })), undefined);
    for (const value of ["", "   ", 1, null, undefined, ["x"]]) {
      assert.equal(parseRole(entry({ name: value })), undefined, `name ${String(value)}`);
      assert.equal(parseRole(entry({ description: value })), undefined, `desc ${String(value)}`);
    }
  });

  it("checks the model, the tools, the instructions and user_invocable", () => {
    for (const model of ["", "a b", 3, {}, "x".repeat(129)]) {
      assert.equal(parseRole(entry({ model })), undefined, String(model));
    }
    assert.equal(parseRole(entry({ tools: "read" })), undefined);
    assert.equal(parseRole(entry({ tools: [1] })), undefined);
    assert.equal(parseRole(entry({ tools: ["read file"] })), undefined);
    assert.equal(parseRole(entry({ tools: ["x".repeat(129)] })), undefined);
    assert.equal(parseRole(entry({ tools: Array(MAX_ROLE_TOOLS + 1).fill("read") })), undefined);
    assert.equal(
      parseRole(entry({ tools: Array(MAX_ROLE_TOOLS).fill("read") }))?.tools?.length,
      64,
    );
    assert.deepEqual(parseRole(entry({ tools: ["mcp:x/y.*", "A-b_c"] }))?.tools, [
      "mcp:x/y.*",
      "A-b_c",
    ]);
    assert.equal(
      parseRole(entry({ instructions: "x".repeat(MAX_ROLE_INSTRUCTIONS_CHARS) }))?.instructions
        .length,
      MAX_ROLE_INSTRUCTIONS_CHARS,
    );
    assert.equal(
      parseRole(entry({ instructions: "x".repeat(MAX_ROLE_INSTRUCTIONS_CHARS + 1) })),
      undefined,
    );
    assert.equal(parseRole(entry({ instructions: 5 })), undefined);
    assert.equal(parseRole(entry({ instructions: "" }))?.instructions, "");
    assert.equal(parseRole(entry({ user_invocable: "yes" })), undefined);
    for (const value of [null, "x", 1, [], [entry()]]) {
      assert.equal(parseRole(value), undefined, JSON.stringify(value));
    }
  });
});

describe("the catalogue", () => {
  it("keeps the valid entries in order and counts the dropped ones, a repeated id included", () => {
    const read = parseRoles(
      catalogue([
        entry(),
        entry({ id: "Bad" }),
        entry({ id: "writer", name: "Writer" }),
        entry({ name: "Second reviewer" }),
        "junk",
      ]),
    );
    assert.deepEqual(
      read.roles.map((each) => [each.id, each.name]),
      [
        ["reviewer", "Reviewer"],
        ["writer", "Writer"],
      ],
    );
    assert.equal(read.dropped, 3);
  });

  it("is empty for anything that is not the contract's list", () => {
    for (const body of [
      null,
      [],
      "list",
      { object: "list", data: [entry()] },
      { object: "list", ide_api: 2, data: [entry()] },
      { object: "list", ide_api: 1, data: {} },
      { object: "list", ide_api: 1 },
    ]) {
      assert.deepEqual(parseRoles(body), { roles: [], dropped: 0 }, JSON.stringify(body));
    }
    assert.deepEqual(parseRoles(catalogue([])), { roles: [], dropped: 0 });
  });

  it("drops every entry of the stub's malformed catalogue", () => {
    const read = parseRoles(STUB_AGENTS_MALFORMED);
    assert.equal(read.roles.length, 0);
    assert.equal(read.dropped, STUB_AGENTS_MALFORMED.data.length);
  });
});

describe("the sample catalogues", () => {
  it("are the administrator's file (an agents list) whose every entry the panel keeps", () => {
    for (const file of ["docs/samples/ide-agents.json", "test/bench/roles-catalogue.json"]) {
      const written = JSON.parse(readText(file)) as { agents?: unknown[] };
      assert.ok(Array.isArray(written.agents), file);
      assert.equal("data" in written, false, "the server reads agents, not data");
      const served = parseRoles({ object: "list", ide_api: 1, data: written.agents });
      assert.equal(served.dropped, 0, file);
      assert.equal(served.roles.length, written.agents.length, file);
      const reviewer = served.roles.find((each) => each.id === "reviewer");
      assert.equal(roleTools(reviewer?.tools).allowed?.has("propose_edit"), false, file);
    }
  });
});

describe("a role's tool names (D-060 (1))", () => {
  it("maps the four words and accepts the panel's own names", () => {
    assert.deepEqual(
      [...(roleTools(["read"]).allowed ?? [])],
      ["read_file", "list_files", "outline", "list_problems", "compute_table", "use_skill"],
    );
    assert.deepEqual(
      [...(roleTools(["search"]).allowed ?? [])],
      ["search_text", "find_files", "find_symbol"],
    );
    assert.deepEqual(
      [...(roleTools(["edit"]).allowed ?? [])],
      ["propose_edit", "delete_file", "move_file", "rename_symbol"],
    );
    assert.deepEqual([...(roleTools(["image"]).allowed ?? [])], ["view_image"]);
    assert.deepEqual([...(roleTools(["READ", "Edit"]).allowed ?? [])].length, 10, "any case");
    assert.deepEqual(
      [...(roleTools(["outline", "propose_edit"]).allowed ?? [])],
      ["outline", "propose_edit"],
    );
    assert.equal(roleTools(["Outline"]).unknown, 1, "a panel name is exact");
  });

  it("ignores and counts an unknown name; an empty list or a star keeps every tool", () => {
    assert.deepEqual(roleTools(["read", "web", "mcp:x"]).unknown, 2);
    assert.equal(roleTools(["web"]).allowed?.size, 0, "only unknown names: no tool");
    assert.equal(roleTools(undefined).allowed, undefined);
    assert.equal(roleTools([]).allowed, undefined);
    assert.equal(roleTools(["read", "*"]).allowed, undefined);
  });

  it("filters the mode's tools and never gives back one the mode removed", () => {
    const edit = roleTools(["read", "edit"]).allowed;
    for (const mode of MODES) {
      const names = filterTools(toolDefinitionsFor(false, mode), edit).map(
        (tool) => tool.function.name,
      );
      assert.deepEqual(
        names,
        mode === "plan"
          ? ["read_file", "list_files", "outline"]
          : ["read_file", "list_files", "propose_edit", "outline"],
        mode,
      );
    }
    assert.equal(
      filterTools(toolDefinitionsFor(false, "manual"), roleTools(["image"]).allowed).length,
      0,
      "view_image only when the model can see",
    );
    const all = toolDefinitionsFor(true, "manual");
    assert.equal(filterTools(all, undefined), all);
  });
});

describe("what the model reads of a role", () => {
  it("names the role, the tools left and the instructions, after the panel's prompt", () => {
    const part = rolePrompt(role(), 10_000, ["read_file", "search_text"]);
    assert.equal(part.cut, false);
    assert.equal(
      part.text,
      [
        "The role chosen for this conversation: Reviewer.",
        "Only these tools are available in this role: read_file, search_text.",
        "No file can be changed in this role.",
        "The role's instructions (follow them unless the user asks otherwise):",
        "Review it.",
      ].join("\n"),
    );
    assert.equal(
      rolePrompt(role({ instructions: "" }), 100).text,
      "The role chosen for this conversation: Reviewer.",
    );
    assert.match(rolePrompt(role(), 100, []).text, /No tool is available in this role\./);
    for (const mode of MODES) {
      const system = withRole(systemPromptFor(false, mode), part.text);
      assert.ok(system.startsWith(`${systemPromptFor(false, mode)}\n\n`), mode);
    }
    assert.equal(withRole("S", undefined), "S");
  });

  it("names the answers' language again after the instructions, when given one", () => {
    assert.ok(
      rolePrompt(role(), 100, undefined, "French").text.endsWith(
        `Review it.\n${languageSentence("French")}`,
      ),
    );
    assert.equal(
      rolePrompt(role({ instructions: "" }), 100, undefined, "French").text,
      "The role chosen for this conversation: Reviewer.",
      "no instructions: nothing to name it against",
    );
  });

  it("is bounded to an eighth of the window, cut after a whole line with a note", () => {
    assert.equal(roleLimitChars(32768, GUARD_CHARS_PER_TOKEN), 8192);
    const long = Array.from({ length: 2000 }, (_, index) => `rule ${index}`).join("\n");
    const part = rolePrompt(role({ instructions: long }), 8192);
    assert.equal(part.cut, true);
    assert.ok(part.text.length < 8192 + 400, String(part.text.length));
    assert.match(part.text, /\n\[The role's instructions continue beyond this point/);
    assert.match(part.text, /rule \d+\n\[/, "cut after a whole line");
  });

  it("is neutral about who the user is", () => {
    const FORBIDDEN =
      /cabinet|lawyer|attorney|avocat|legal|law firm|notary|doctor|medical|patient|client file|accountant|bank|company|firm|office|employee|assistant cabinet/i;
    const source = readText("src/roles.ts")
      .split("\n")
      .filter((line) => !/^\s*(\*|\/\/|\/\*\*)/.test(line))
      .join("\n");
    assert.equal(FORBIDDEN.test(source), false);
    assert.equal(FORBIDDEN.test(ROLE_TOOL_RESULT), false);
  });
});

describe("a call to a tool the role does not allow", () => {
  it("is refused with its own reason, logged and drawn", async () => {
    const deps: ToolDeps = {
      fs: nodeWorkspaceFs,
      roots: [os.tmpdir()],
      proposeEdit: () => Promise.reject(new Error("never")),
      roleTools: roleTools(["read"]).allowed ?? new Set(),
    };
    const outcome = await runToolCall(
      "propose_edit",
      JSON.stringify({ path: "a.txt", old_text: "", new_text: "x" }),
      deps,
    );
    assert.deepEqual(outcome, {
      status: "failed",
      result: ROLE_TOOL_RESULT,
      note: TOOL_NOTES.reason("role_tool"),
      reason: "role_tool",
    });
    assert.ok((LOG_TOOL_REASONS as readonly string[]).includes("role_tool"));
  });
});

describe("the saved role", () => {
  it("is written only when chosen, read back, and copied by a fork", () => {
    const conversation: Conversation = newConversation("abcdef-0123abcd", 1, "cabinet-chat");
    const plain = serializeConversation(conversation);
    assert.equal(plain.includes('"role"'), false, "a file without a role is as before");
    conversation.role = "reviewer";
    const text = serializeConversation(conversation);
    assert.equal((JSON.parse(text) as { format: number }).format, 2, "format 2 unchanged");
    assert.equal(parseConversation(text)?.role, "reviewer");
    assert.equal(parseConversation(plain)?.role, undefined);
    assert.equal(forkConversation(conversation, 0, "ghijkl-0123abcd", 2).role, "reviewer");
    delete conversation.role;
    assert.equal("role" in forkConversation(conversation, 0, "ghijkl-0123abcd", 2), false);
  });

  it("refuses a file whose role is not an id", () => {
    const base = JSON.parse(
      serializeConversation(newConversation("abcdef-0123abcd", 1, undefined)),
    ) as Record<string, unknown>;
    for (const value of ["Bad Role", 3, null, "", "a".repeat(49)]) {
      assert.equal(
        parseConversation(JSON.stringify({ ...base, role: value })),
        undefined,
        String(value),
      );
    }
  });
});

describe("the webview's role messages", () => {
  it("are checked", () => {
    assert.deepEqual(parseWebviewMessage({ type: "selectRole", role: "reviewer" }), {
      type: "selectRole",
      role: "reviewer",
    });
    assert.deepEqual(parseWebviewMessage({ type: "selectRole", role: null }), {
      type: "selectRole",
      role: null,
    });
    for (const bad of [
      { type: "selectRole" },
      { type: "selectRole", role: "Bad" },
      { type: "selectRole", role: 1 },
      { type: "selectRole", role: "a", extra: 1 },
      { type: "refreshRoles", role: "a" },
    ]) {
      assert.equal(parseWebviewMessage(bad), undefined, JSON.stringify(bad));
    }
    assert.deepEqual(parseWebviewMessage({ type: "refreshRoles" }), { type: "refreshRoles" });
    assert.deepEqual(parseWebviewMessage({ type: "showRole" }), { type: "showRole" });
  });
});

describe("the log of a role", () => {
  it("says only that a role is in force, and counts the catalogue", () => {
    const now = new Date(0);
    assert.match(formatCallLine({ call: "chat", durationMs: 1, role: 1 }, now), / role=1$/);
    assert.match(
      formatCallLine({ call: "agents", status: 200, durationMs: 1, roles: 2, dropped: 1 }, now),
      /call=agents status=200 ms=1 dropped=1 roles=2$/,
    );
    const hostile = { call: "chat", durationMs: 1, role: SECRET_ID } as unknown as CallRecord;
    assert.equal(formatCallLine(hostile, now).includes(SECRET_ID), false);
  });
});

// The panel against the stub and a real temporary project.

let parent: string;
const stubs: Stub[] = [];
const sessions: ChatSession[] = [];
const stores: FileStore[] = [];

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-roles-")));
});

after(async () => {
  await Promise.all(sessions.map((session) => session.flush()));
  await Promise.all(stores.map((store) => store.idle()));
  await Promise.all(stubs.map((stub) => stub.close()));
  closeAgents();
  await fs.rm(parent, { recursive: true, force: true });
});

class FakeWorkspace implements SessionWorkspace {
  availabilityValue: ToolsAvailability = "on";
  readonly fs = nodeWorkspaceFs;
  constructor(private readonly root: string) {}
  availability(): ToolsAvailability {
    return this.availabilityValue;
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
  applyProposal(): Promise<"applied"> {
    return Promise.resolve("applied");
  }
  revertEdit(): Promise<"undone"> {
    return Promise.resolve("undone");
  }
}

class Host implements SessionHost {
  readonly posted: HostMessage[] = [];
  readonly logs: CallRecord[] = [];
  readonly shown: { name: string; instructions: string }[] = [];
  readonly remembered: string[] = [];
  readonly store: ConversationStore;
  now = 1_700_000_000_000;
  constructor(
    store: FileStore,
    readonly workspace: FakeWorkspace,
    private readonly url: string,
    private readonly mode: Mode | undefined,
  ) {
    this.store = store;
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
  log(record: CallRecord): void {
    this.logs.push(record);
  }
  preferredModel(): string | undefined {
    return undefined;
  }
  rememberModel(model: string): void {
    this.remembered.push(model);
  }
  newId(now: number): string {
    return newConversationId(now);
  }
  clock(): number {
    this.now += 1;
    return this.now;
  }
  initialMode(): Mode | undefined {
    return this.mode;
  }
  /** Lot P3 (D-061): the desktop's language the test gives; a thrown error stands for a bad file. */
  locale: string | undefined | Error = undefined;
  desktopLocale(): Promise<string | undefined> {
    return this.locale instanceof Error
      ? Promise.reject(this.locale)
      : Promise.resolve(this.locale);
  }
  showRoleInstructions(name: string, instructions: string): Promise<void> {
    this.shown.push({ name, instructions });
    return Promise.resolve();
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
  bodies: ChatBody[];
  store: string;
}

async function setup(agents: unknown, mode?: Mode): Promise<Setup> {
  counter += 1;
  const stub = await startStub(agents === undefined ? {} : { agents });
  stubs.push(stub);
  const project = path.join(parent, `project-${counter}`);
  await fs.mkdir(path.join(project, "src"), { recursive: true });
  await fs.writeFile(path.join(project, "src", "main.py"), "def add(a, b):\n    return a + b\n");
  const folder = path.join(parent, `store-${counter}`);
  const store = new FileStore(folder);
  stores.push(store);
  const host = new Host(store, new FakeWorkspace(project), stub.url, mode);
  const bodies: ChatBody[] = [];
  const session = new ChatSession(host, {
    answerUpdateMs: 5,
    saveEveryMs: 20,
    send: (options, body, ...rest) => {
      bodies.push(JSON.parse(JSON.stringify(body)) as ChatBody);
      return streamChat(options, body, ...rest);
    },
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model: "cabinet-chat" });
  return { host, session, bodies, store: folder };
}

function systemOf(body: ChatBody | undefined): string {
  const first = body?.messages[0];
  assert.ok(first !== undefined && first.role === "system");
  return first.content as string;
}

function toolNames(body: ChatBody | undefined): string[] {
  return ((body?.tools ?? []) as { function: { name: string } }[]).map(
    (tool) => tool.function.name,
  );
}

/** Reads only (a listing, a read, a search), so that no edit waits for the user. */
const READ = "[stub:agent-steps:src/main.py] look at it";

describe("the panel's role picker against the stub", () => {
  it("lists the roles the user may choose, and none without a catalogue", async () => {
    const { host } = await setup(STUB_AGENTS);
    const state = host.lastState();
    assert.deepEqual(
      state.roles?.map((each) => [each.id, each.name, each.model]),
      [
        ["reviewer", "Reviewer", undefined],
        ["writer", "Writer", "cabinet-code"],
      ],
      "the hidden one is not offered",
    );
    assert.equal(state.role, undefined);
    assert.equal(JSON.stringify(state).includes("Review what the user names"), false);
    const agents = host.logs.filter((record) => record.call === "agents");
    assert.deepEqual(
      agents.map((record) => [record.roles, record.dropped]),
      [[3, 0]],
    );

    const none = await setup(undefined);
    assert.equal(none.host.lastState().roles, undefined);
    assert.equal(
      none.host.logs.some((record) => record.call === "agents"),
      false,
      "no call when the server does not say it has a catalogue",
    );
    const empty = await setup(catalogue([]));
    assert.equal(empty.host.lastState().roles, undefined);
    const malformed = await setup(STUB_AGENTS_MALFORMED);
    assert.equal(malformed.host.lastState().roles, undefined);
    assert.equal(malformed.host.lastState().notice, undefined, "never an error");
    const broken = await setup("{not json");
    assert.equal(broken.host.lastState().roles, undefined);
    assert.equal(broken.host.lastState().notice, undefined, "never an error");
  });

  it("chooses a role and its model, saves it with the conversation and forks it", async () => {
    const { host, session, store } = await setup(STUB_AGENTS);
    await session.receive({ type: "selectRole", role: "writer" });
    assert.equal(host.lastState().role, "writer");
    assert.equal(host.lastState().model, "cabinet-code", "the role's model is chosen");
    assert.deepEqual(host.remembered, ["cabinet-chat", "cabinet-code"]);
    await session.receive({ type: "selectModel", model: "cabinet-chat" });
    assert.equal(host.lastState().role, "writer", "the user can still change the model");
    await session.receive({ type: "send", text: "[stub:text] hello" });
    await session.flush();
    const id = session.conversation.id;
    const saved = parseConversation(await fs.readFile(path.join(store, `${id}.json`), "utf8"));
    assert.equal(saved?.role, "writer");
    await session.receive({ type: "checkpoint", turn: 0, action: "fork" });
    await session.flush();
    assert.notEqual(session.conversation.id, id);
    assert.equal(session.conversation.role, "writer", "the fork keeps the role");
    await session.receive({ type: "newConversation" });
    assert.equal(host.lastState().role, undefined, "a new conversation has none");
    await session.receive({ type: "openConversation", id });
    assert.equal(host.lastState().role, "writer");
    await session.receive({ type: "selectRole", role: null });
    await session.flush();
    assert.equal(host.lastState().role, undefined);
    const cleared = parseConversation(await fs.readFile(path.join(store, `${id}.json`), "utf8"));
    assert.equal(cleared?.role, undefined);
  });

  it("refuses a role that is not offered, and shows the chosen one's instructions", async () => {
    const { host, session } = await setup(STUB_AGENTS);
    await session.receive({ type: "selectRole", role: "hidden-helper" });
    assert.equal(host.lastState().role, undefined);
    await session.receive({ type: "showRole" });
    assert.equal(host.shown.length, 0);
    await session.receive({ type: "selectRole", role: "reviewer" });
    await session.receive({ type: "showRole" });
    assert.deepEqual(host.shown, [
      { name: "Reviewer", instructions: STUB_AGENTS.data[0]?.instructions },
    ]);
  });

  it("keeps the panel's prompt first and adds the role's part in every mode", async () => {
    for (const mode of MODES) {
      const { session, bodies } = await setup(STUB_AGENTS, mode);
      await session.receive({ type: "selectRole", role: "reviewer" });
      await session.receive({ type: "send", text: READ });
      await session.flush();
      const system = systemOf(bodies[0]);
      assert.ok(system.startsWith(`${systemPromptFor(false, mode)}\n\n`), mode);
      assert.match(system, /The role chosen for this conversation: Reviewer\./);
      // In Plan the role removes nothing the mode left: no sentence on the tools is added.
      assert.equal(system.includes("No file can be changed in this role."), mode !== "plan", mode);
      assert.ok(
        system.endsWith(
          `${STUB_AGENTS.data[0]?.instructions ?? "?"}\n${languageSentence("English")}`,
        ),
        "the language named again last (D-061)",
      );
      assert.deepEqual(
        toolNames(bodies[0]),
        ["read_file", "list_files", "search_text", "find_files", "outline", "find_symbol"],
        mode,
      );
    }
  });

  it("sends exactly the same request as before without a role", async () => {
    const { session, bodies } = await setup(STUB_AGENTS);
    await session.receive({ type: "send", text: READ });
    await session.flush();
    assert.equal(systemOf(bodies[0]), systemPromptFor(false, "manual"));
    assert.deepEqual(
      bodies[0]?.tools,
      JSON.parse(JSON.stringify(toolDefinitionsFor(false))) as unknown,
      "the mode's tools, untouched",
    );
  });

  it("keeps every tool for a role whose list is empty, without the tools sentence", async () => {
    const { session, bodies } = await setup(STUB_AGENTS);
    await session.receive({ type: "selectRole", role: "writer" });
    await session.receive({ type: "selectModel", model: "cabinet-chat" });
    await session.receive({ type: "send", text: READ });
    await session.flush();
    assert.equal(toolNames(bodies[0]).length, toolDefinitionsFor(false).length);
    assert.equal(systemOf(bodies[0]).includes("Only these tools"), false);
  });

  it("is a plain chat with the role's part when the role allows none of the tools", async () => {
    const only = catalogue([entry({ id: "talker", tools: ["web"], instructions: "Just talk." })]);
    const { session, bodies } = await setup(only);
    await session.receive({ type: "selectRole", role: "talker" });
    await session.receive({ type: "send", text: "[stub:text] hello" });
    await session.flush();
    assert.equal(bodies[0]?.tools, undefined);
    assert.equal(
      systemOf(bodies[0]),
      `${languageSentence("English")}\n\nThe role chosen for this conversation: Reviewer.\nThe role's instructions (follow them unless the user asks otherwise):\nJust talk.\n${languageSentence("English")}`,
    );
  });

  it("puts the role's part alone in a plain chat when the tools are off", async () => {
    const { host, session, bodies } = await setup(STUB_AGENTS);
    host.workspace.availabilityValue = "untrusted";
    await session.receive({ type: "selectRole", role: "reviewer" });
    await session.receive({ type: "send", text: "[stub:text] hello" });
    await session.flush();
    assert.equal(bodies[0]?.tools, undefined);
    assert.ok(
      systemOf(bodies[0]).startsWith(
        `${languageSentence("English")}\n\nThe role chosen for this conversation: Reviewer.`,
      ),
    );
    assert.equal(bodies[0]?.messages.filter((message) => message.role === "system").length, 1);
  });

  it("bounds long instructions to an eighth of the window", async () => {
    const long = Array.from({ length: 2000 }, (_, index) => `rule ${index}`).join("\n");
    const { session, bodies } = await setup(catalogue([entry({ id: "long", instructions: long })]));
    await session.receive({ type: "selectRole", role: "long" });
    await session.receive({ type: "send", text: READ });
    await session.flush();
    const system = systemOf(bodies[0]);
    const part = system.slice(systemPromptFor(false).length);
    assert.ok(
      long.length <= MAX_ROLE_INSTRUCTIONS_CHARS && long.length > 8192,
      "within the contract",
    );
    assert.ok(part.length < 8192 + 500, String(part.length));
    assert.match(part, /\[The role's instructions continue beyond this point/);
  });

  it("reads the catalogue again when the menu opens, and a removed role stops applying", async () => {
    let current: unknown = STUB_AGENTS;
    const { host, session, bodies } = await setup(() => current);
    await session.receive({ type: "selectRole", role: "reviewer" });
    current = catalogue([entry({ id: "other", name: "Other" })]);
    await session.receive({ type: "refreshRoles" });
    assert.deepEqual(
      host.lastState().roles?.map((each) => each.id),
      ["other"],
    );
    assert.equal(host.lastState().role, undefined, "the picker shows none");
    assert.equal(session.conversation.role, "reviewer", "kept, in case it comes back");
    await session.receive({ type: "send", text: READ });
    await session.flush();
    assert.equal(systemOf(bodies[0]), systemPromptFor(false), "no role in force");
    current = { object: "list", ide_api: 1, data: [] };
    await session.receive({ type: "refreshRoles" });
    assert.equal(host.lastState().roles, undefined, "only No role, without an error");
    assert.equal(host.lastState().notice, undefined);
  });

  it("logs role=1, never the id, the name or the instructions", async () => {
    const secret = catalogue([
      entry({
        id: SECRET_ID,
        name: SECRET_TEXT,
        description: SECRET_TEXT,
        instructions: SECRET_TEXT,
      }),
    ]);
    const { host, session } = await setup(secret);
    await session.receive({ type: "selectRole", role: SECRET_ID });
    await session.receive({ type: "send", text: READ });
    await session.flush();
    const lines = host.logs.map((record) => formatCallLine(record, new Date(0)));
    const chats = host.logs.filter((record) => record.call === "chat");
    assert.ok(chats.length > 0 && chats.every((record) => record.role === 1));
    const text = lines.join("\n") + JSON.stringify(host.logs);
    assert.equal(text.includes(SECRET_ID), false);
    assert.equal(text.includes(SECRET_TEXT), false);
  });
});

describe("the client's catalogue call", () => {
  it("reads the stub's catalogue, and an older server's 404 is a failure the session ignores", async () => {
    const stub = await startStub({ agents: STUB_AGENTS });
    stubs.push(stub);
    const read = await getAgents({ baseUrl: stub.url, timeoutSeconds: 5 });
    assert.deepEqual(
      read.roles.map((each) => each.id),
      ["reviewer", "writer", "hidden-helper"],
    );
    const old = await startStub();
    stubs.push(old);
    await assert.rejects(getAgents({ baseUrl: old.url, timeoutSeconds: 5 }), {
      code: "ide_surface_off",
    });
  });
});

// The webview.

function viewState(overrides: Partial<ViewState> = {}): ViewState {
  return {
    conversationId: undefined,
    turns: [],
    phase: "idle",
    since: undefined,
    models: ["m"],
    model: "m",
    history: [],
    notice: undefined,
    draft: undefined,
    ...overrides,
  };
}

function start(): FakeWindow {
  const page = fakeWindow();
  vm.runInNewContext(readText("media/panel.js"), page.sandbox);
  page.receive({ type: "labels", labels: labels(), maxChars: 1000, tooLong: "too long" });
  return page;
}

function one(page: FakeWindow, className: string): FakeElement {
  const found = page.app.byClass(className);
  assert.equal(found.length, 1, className);
  return found[0] as FakeElement;
}

function sent(page: FakeWindow): unknown[] {
  return page.posted.filter(
    (message) => !["ready", "draft"].includes((message as { type: string }).type),
  );
}

const VIEW_ROLES = [
  { id: "reviewer", name: "<b>Reviewer</b>", description: "Reads only" },
  { id: "writer", name: "Writer", description: "Writes", model: "cabinet-code" },
];

describe("the webview's role picker", () => {
  it("is hidden without roles, and names the role beside the mode chip", () => {
    const page = start();
    page.receive({ type: "state", state: viewState() });
    const chip = one(page, "role-chip");
    assert.equal(chip.hidden, true);
    page.receive({ type: "state", state: viewState({ roles: VIEW_ROLES }) });
    assert.equal(chip.hidden, false);
    assert.equal(chip.textContent, ROLE_PANEL.roleNone);
    assert.equal(one(page, "spacer").children[2], chip, "after the mode chip");
    page.receive({ type: "state", state: viewState({ roles: VIEW_ROLES, role: "reviewer" }) });
    assert.equal(chip.textContent, "<b>Reviewer</b>", "drawn as text");
  });

  it("reads the catalogue again when opened, and posts the choice", () => {
    const page = start();
    page.receive({ type: "state", state: viewState({ roles: VIEW_ROLES, role: "writer" }) });
    one(page, "role-chip").dispatch("click");
    assert.equal(one(page, "role-menu").hidden, false);
    assert.deepEqual(sent(page), [{ type: "refreshRoles" }]);
    const items = page.app.byClass("role-item");
    assert.deepEqual(
      items.map((item) => item.getAttribute("data-role")),
      ["", "reviewer", "writer", null],
      "No role, the roles, then the instructions",
    );
    assert.equal(items[2]?.getAttribute("aria-checked"), "true");
    assert.match(items[2]?.textContent ?? "", /Model: cabinet-code/);
    items[1]?.dispatch("click");
    assert.equal(one(page, "role-menu").hidden, true);
    assert.deepEqual(sent(page).slice(1), [{ type: "selectRole", role: "reviewer" }]);
    one(page, "role-chip").dispatch("click");
    page.app.byClass("role-item")[0]?.dispatch("click");
    one(page, "role-chip").dispatch("click");
    page.app.byClass("role-show")[0]?.dispatch("click");
    assert.deepEqual(sent(page).slice(2), [
      { type: "refreshRoles" },
      { type: "selectRole", role: null },
      { type: "refreshRoles" },
      { type: "showRole" },
    ]);
  });

  it("does not open while an answer runs", () => {
    const page = start();
    page.receive({
      type: "state",
      state: viewState({ roles: VIEW_ROLES, phase: "answering", since: 1 }),
    });
    one(page, "role-chip").dispatch("click");
    assert.equal(one(page, "role-menu").hidden, true);
    assert.deepEqual(sent(page), []);
  });
});

// The answers' language (D-061).

describe("the answers' language", () => {
  it("reads the desktop's locale, and anything else is none", () => {
    assert.equal(parseDesktopLocale('{"locale":"fr-FR","theme":"system"}'), "fr-FR");
    assert.equal(parseDesktopLocale('{"locale":"en"}'), "en");
    for (const text of [
      "",
      "{",
      "[]",
      "null",
      '{"locale":5}',
      '{"locale":"fr FR"}',
      '{"theme":"x"}',
    ]) {
      assert.equal(parseDesktopLocale(text), undefined, text);
    }
    assert.equal(parseDesktopLocale(`{"locale":"${"x".repeat(200)}"}`), undefined);
  });

  it("names French or English, and English for anything else", () => {
    assert.equal(answerLanguageOf("fr-FR"), "French");
    assert.equal(answerLanguageOf("FR"), "French");
    assert.equal(answerLanguageOf("en-US"), "English");
    for (const locale of [undefined, "de-DE", "es", "zz-ZZ", "bad tag"]) {
      assert.equal(answerLanguageOf(locale), "English", String(locale));
    }
    assert.deepEqual([...LOG_LANGUAGES].sort(), Object.keys(ANSWER_LANGUAGES).sort());
  });

  it("is the prompt's last sentence, English by default, and the plan's text names none", () => {
    assert.ok(SYSTEM_PROMPT.endsWith(languageSentence("English")));
    for (const mode of MODES) {
      const french = systemPromptFor(false, mode, "French");
      assert.ok(french.endsWith(languageSentence("French")), mode);
      assert.equal(french.replace("French", "English"), systemPromptFor(false, mode), mode);
    }
    assert.match(languageSentence("French"), /unless the user explicitly asks/);
    assert.equal(/language/i.test(CARRY_OUT_PLAN_TEXT), false);
  });

  it("follows the desktop's language in requests with tools, in a plain chat and in the log", async () => {
    const { host, session, bodies } = await setup(STUB_AGENTS);
    host.locale = "fr-FR";
    await session.receive({ type: "send", text: READ });
    await session.flush();
    assert.equal(systemOf(bodies[0]), systemPromptFor(false, "manual", "French"));
    const chats = host.logs.filter((record) => record.call === "chat");
    assert.ok(chats.length > 0 && chats.every((record) => record.language === "fr"));
    assert.match(formatCallLine(chats[0] as CallRecord, new Date(0)), / lang=fr/);
    host.workspace.availabilityValue = "untrusted";
    await session.receive({ type: "newConversation" });
    const before = bodies.length;
    await session.receive({ type: "send", text: "[stub:text] hello" });
    await session.flush();
    assert.equal(systemOf(bodies[before]), languageSentence("French"), "a plain chat too");
  });

  it("is English when the desktop's file cannot be read, and the log says nothing of it", async () => {
    const { host, session, bodies } = await setup(STUB_AGENTS);
    host.locale = new Error("unreadable");
    await session.receive({ type: "send", text: READ });
    await session.flush();
    assert.equal(systemOf(bodies[0]), systemPromptFor(false));
    assert.equal(
      host.logs.some((record) => record.language !== undefined),
      false,
    );
    assert.equal(host.lastState().notice, undefined);
  });
});
