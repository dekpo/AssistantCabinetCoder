/**
 * Lot P2t (D-052, D-054): the agent's modes. The pure parts (the modes, the safety check, the undo
 * plan), what the model reads in each mode, the webview's new messages, the saved mode of a
 * message, the log's new fields, the panel against the stub's `agent-modes` scenario and a real
 * temporary project folder (Manual unchanged, Edit automatically, a risky edit that waits, Undo
 * and Undo all, Plan and its choices, the tools off, the starting mode), the privacy of the log,
 * and the webview (the chip, the menu, Shift+Tab, the Undo buttons, the plan's choices).
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as vm from "node:vm";
import { after, before, describe, it } from "node:test";
import { streamChat, type ChatResult } from "../src/chat";
import type { ChatBody } from "../src/conversation";
import { HISTORY_FORMAT, parseConversation, serializeConversation } from "../src/history";
import { formatCallLine, type CallRecord } from "../src/log";
import { MODE_PANEL, RISK_NOTES, TOOL_NOTES, describeUndoAll } from "../src/messages";
import {
  DEFAULT_MODE,
  EDIT_RISKS,
  MAX_REMOVED_LINES,
  MODES,
  appliedEdit,
  appliesAtOnce,
  editRisk,
  isMode,
  nextMode,
  planUndo,
  type AppliedEdit,
  type EditFacts,
  type Mode,
} from "../src/modes";
import { MODE_ICONS, panelHtml } from "../src/page";
import {
  parseWebviewMessage,
  type HostMessage,
  type ViewCall,
  type ViewState,
  type ViewTurn,
} from "../src/protocol";
import {
  ChatSession,
  MAX_UNDO_EDITS,
  labels,
  undoKey,
  type SessionHost,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
  type UndoOutcome,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import {
  CARRY_OUT_PLAN_TEXT,
  PLAN_MODE_RESULT,
  SYSTEM_PROMPT,
  SYSTEM_PROMPT_AT_ONCE,
  SYSTEM_PROMPT_PLAN,
  TOOL_DEFINITIONS,
  UNDONE_RESULT,
  VIEW_IMAGE_PROMPT,
  runToolCall,
  systemPromptFor,
  toolDefinitionsFor,
  type EditDecision,
  type EditProposal,
  type ToolDeps,
} from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { fakeWindow, type FakeElement, type FakeWindow } from "./support/fake-dom";
import {
  AGENT_SCENARIOS,
  SCENARIOS,
  STUB_EDIT_SUFFIX,
  STUB_PLAN_TEXT,
  STUB_SECRET_FILE,
  STUB_SECRET_TEXT,
  startStub,
  type Stub,
} from "./stub-gateway/stub";
import { readText } from "./support/repo";
import {
  EDIT_PROJECT,
  checkEditFiles,
  checkPlan,
  readEditProject,
  writeEditProject,
} from "./bench/edit-task";

const SECRET = "MODES-FILE-SECRET-41c9";

function facts(overrides: Partial<EditFacts> = {}): EditFacts {
  const before = "line one\nline two\n";
  return {
    display: "src/main.py",
    kind: "edit",
    before,
    after: "line one\nline 2\n",
    start: 9,
    end: 17,
    newText: "line 2",
    read: true,
    ...overrides,
  };
}

describe("the modes", () => {
  it("are four, in the menu's order, and Shift+Tab goes round them", () => {
    assert.deepEqual(MODES, ["manual", "edit", "plan", "auto"]);
    assert.equal(DEFAULT_MODE, "manual");
    assert.deepEqual(
      MODES.map((mode) => nextMode(mode)),
      ["edit", "plan", "auto", "manual"],
    );
    assert.deepEqual(
      MODES.map((mode) => appliesAtOnce(mode)),
      [false, true, false, true],
    );
    for (const value of ["manual", "auto"]) {
      assert.equal(isMode(value), true);
    }
    for (const value of ["Manual", "", "ask", 1, undefined, null]) {
      assert.equal(isMode(value), false, String(value));
    }
  });
});

describe("the safety check of an edit", () => {
  it("lets a plain edit of a file read earlier go", () => {
    assert.equal(editRisk(facts()), undefined);
    assert.equal(
      editRisk(facts({ kind: "create", before: "", after: "x\n", start: 0, end: 0, read: false })),
      undefined,
      "a new file cannot have been read",
    );
  });

  it("pauses a file that may hold secrets", () => {
    for (const display of [
      ".env",
      ".env.local",
      "config/.env.production",
      "certs/server.pem",
      "keys/deploy.key",
      "id_rsa",
      ".ssh/config",
      "home/.aws/credentials",
      "secrets.json",
      "config/client_secret.json",
      "credentials.yml",
      ".npmrc",
      "store.p12",
    ]) {
      assert.equal(editRisk(facts({ display })), "secret_file", display);
    }
    for (const display of ["src/environment.ts", "src/keyboard.ts", "docs/secretary.md"]) {
      assert.equal(editRisk(facts({ display })), undefined, display);
    }
  });

  it("pauses the repository's internals, the editor's settings and the agent's instructions", () => {
    assert.equal(editRisk(facts({ display: ".git/config" })), "repository_internals");
    assert.equal(editRisk(facts({ display: "sub/.git/hooks/pre-commit" })), "repository_internals");
    assert.equal(editRisk(facts({ display: ".gitignore" })), undefined);
    assert.equal(editRisk(facts({ display: ".vscode/settings.json" })), "editor_settings");
    assert.equal(editRisk(facts({ display: "AGENTS.md" })), "instructions_file");
    assert.equal(editRisk(facts({ display: "pkg/claude.md" })), "instructions_file");
    assert.equal(
      editRisk(facts({ display: "AGENTS.md", kind: "create", read: false })),
      "instructions_file",
      "creating one waits too",
    );
    assert.equal(editRisk(facts({ display: "win\\.vscode\\launch.json" })), "editor_settings");
  });

  it("pauses an edit that empties a file or removes more than the bound of lines", () => {
    const before = "a\n".repeat(10);
    assert.equal(
      editRisk(facts({ before, after: "", start: 0, end: before.length, newText: "" })),
      "empties_file",
    );
    const long = "x\n".repeat(MAX_REMOVED_LINES + 5);
    const removing = (kept: number): EditFacts => {
      const newText = "y\n".repeat(kept);
      return facts({
        before: long,
        after: newText,
        start: 0,
        end: long.length,
        newText,
      });
    };
    assert.equal(editRisk(removing(4)), "large_deletion", "51 lines removed");
    assert.equal(editRisk(removing(5)), undefined, "exactly the bound");
    assert.equal(editRisk(removing(60)), undefined, "a rewrite of the same length");
  });

  it("pauses an edit of a file the agent did not read, after the other reasons", () => {
    assert.equal(editRisk(facts({ read: false })), "not_read");
    assert.equal(editRisk(facts({ display: ".env", read: false })), "secret_file");
  });

  it("gives every risk its sentence", () => {
    assert.deepEqual(Object.keys(RISK_NOTES).sort(), [...EDIT_RISKS].sort());
    assert.match(RISK_NOTES.large_deletion, new RegExp(String(MAX_REMOVED_LINES)));
  });
});

describe("the undo of an applied edit", () => {
  const plan = {
    absolute: "/p/a.txt",
    kind: "edit" as const,
    before: "one\ntwo\nthree\n",
    after: "one\nTWO!\nthree\n",
    start: 4,
    end: 7,
    newText: "TWO!",
  };

  it("keeps the replaced text and a digest of the file, never the file itself", () => {
    const record = appliedEdit(plan);
    assert.equal(record.oldText, "two");
    assert.equal(record.newText, "TWO!");
    assert.equal(record.afterLength, plan.after.length);
    assert.match(record.afterDigest, /^[0-9a-f]{64}$/);
    assert.equal(JSON.stringify(record).includes("three"), false);
  });

  it("puts the text back only on a file exactly as the edit left it", () => {
    const record = appliedEdit(plan);
    assert.deepEqual(planUndo(record, plan.after), {
      ok: true,
      kind: "replace",
      start: 4,
      end: 8,
      text: "two",
    });
    assert.deepEqual(planUndo(record, `${plan.after}x`), { ok: false, reason: "file_changed" });
    assert.deepEqual(planUndo(record, plan.after.replace("one", "ONE")), {
      ok: false,
      reason: "file_changed",
    });
    assert.deepEqual(planUndo(record, undefined), { ok: false, reason: "file_changed" });
  });

  it("removes a file it created, if it is unchanged", () => {
    const record = appliedEdit({
      ...plan,
      kind: "create",
      before: "",
      after: "new\n",
      start: 0,
      end: 0,
      newText: "new\n",
    });
    assert.deepEqual(planUndo(record, "new\n"), { ok: true, kind: "delete" });
    assert.deepEqual(planUndo(record, "new!\n"), { ok: false, reason: "file_changed" });
  });

  it("says what Undo all did", () => {
    assert.equal(describeUndoAll(2, 0), "2 edits undone.");
    assert.match(describeUndoAll(1, 1), /^1 edit undone; 1 was left/);
    assert.match(describeUndoAll(0, 2), /2 were left as they are/);
  });
});

describe("what the model reads in each mode", () => {
  it("keeps the manual mode's prompt and tools exactly as before", () => {
    assert.equal(systemPromptFor(false), SYSTEM_PROMPT);
    assert.equal(systemPromptFor(false, "manual"), SYSTEM_PROMPT);
    assert.equal(toolDefinitionsFor(false, "manual"), TOOL_DEFINITIONS);
    assert.equal(systemPromptFor(true, "manual"), `${SYSTEM_PROMPT} ${VIEW_IMAGE_PROMPT}`);
  });

  it("tells the model in Edit automatically and Auto that edits are applied at once", () => {
    for (const mode of ["edit", "auto"] as const) {
      assert.equal(systemPromptFor(false, mode), SYSTEM_PROMPT_AT_ONCE);
      const edit = toolDefinitionsFor(false, mode).find(
        (tool) => tool.function.name === "propose_edit",
      );
      assert.match(edit?.function.description ?? "", /applied at once/);
      assert.equal(
        toolDefinitionsFor(false, mode).length,
        TOOL_DEFINITIONS.length,
        "the same tools",
      );
    }
    assert.match(SYSTEM_PROMPT_AT_ONCE, /Edits are applied at once, except risky ones/);
    assert.equal(SYSTEM_PROMPT_AT_ONCE.includes("Each edit is shown to the user"), false);
  });

  it("offers no edit tool in Plan and asks for a plan", () => {
    assert.equal(systemPromptFor(false, "plan"), SYSTEM_PROMPT_PLAN);
    assert.deepEqual(
      toolDefinitionsFor(false, "plan").map((tool) => tool.function.name),
      TOOL_DEFINITIONS.map((tool) => tool.function.name).filter((name) => name !== "propose_edit"),
    );
    assert.equal(SYSTEM_PROMPT_PLAN.includes("propose_edit"), false);
    assert.match(SYSTEM_PROMPT_PLAN, /numbered plan/);
    assert.equal(
      toolDefinitionsFor(true, "plan").some((tool) => tool.function.name === "view_image"),
      true,
    );
  });

  it("keeps each mode's prompt about as short as the manual one", () => {
    for (const prompt of [SYSTEM_PROMPT_AT_ONCE, SYSTEM_PROMPT_PLAN]) {
      assert.ok(prompt.length <= SYSTEM_PROMPT.length + 40, `${prompt.length}`);
    }
  });

  it("is neutral about who the user is", () => {
    const FORBIDDEN =
      /cabinet|lawyer|attorney|avocat|legal|law firm|notary|doctor|medical|patient|client file|accountant|bank|company|firm|office|employee|assistant cabinet/i;
    for (const text of [
      SYSTEM_PROMPT_AT_ONCE,
      SYSTEM_PROMPT_PLAN,
      CARRY_OUT_PLAN_TEXT,
      PLAN_MODE_RESULT,
      UNDONE_RESULT,
      JSON.stringify(toolDefinitionsFor(true, "edit")),
      JSON.stringify(toolDefinitionsFor(true, "plan")),
    ]) {
      assert.equal(FORBIDDEN.test(text), false, text.slice(0, 60));
    }
  });

  it("refuses propose_edit in Plan, and says an edit applied at once was applied", async () => {
    const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-modes-tools-")));
    try {
      await fs.writeFile(path.join(root, "a.txt"), "hello\n");
      const deps = (decision: EditDecision, planMode = false): ToolDeps => ({
        fs: nodeWorkspaceFs,
        roots: [root],
        proposeEdit: () => Promise.resolve(decision),
        ...(planMode ? { planMode: true } : {}),
      });
      const args = JSON.stringify({ path: "a.txt", old_text: "hello", new_text: "bye" });
      const refused = await runToolCall("propose_edit", args, deps("applied", true));
      assert.deepEqual(
        [refused.status, refused.reason, refused.result, refused.note],
        ["failed", "plan_mode", PLAN_MODE_RESULT, TOOL_NOTES.reason("plan_mode")],
      );
      const applied = await runToolCall("propose_edit", args, deps("applied_at_once"));
      assert.deepEqual(
        [applied.status, applied.result, applied.note],
        ["accepted", "The edit was applied to a.txt.", TOOL_NOTES.appliedAtOnce],
      );
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });
});

describe("the webview's mode messages", () => {
  it("are accepted in their exact shapes", () => {
    for (const message of [
      { type: "selectMode", mode: "plan" },
      { type: "carryOutPlan", mode: "auto" },
      { type: "undoEdit", turn: 1, round: 0, call: 2 },
      { type: "undoAll", turn: 3 },
    ]) {
      assert.deepEqual(parseWebviewMessage(message), message);
    }
  });

  it("are dropped in any other shape", () => {
    for (const message of [
      { type: "selectMode" },
      { type: "selectMode", mode: "Auto" },
      { type: "selectMode", mode: "auto", extra: 1 },
      { type: "carryOutPlan", mode: "plan" },
      { type: "undoEdit", turn: 1, round: 0 },
      { type: "undoEdit", turn: -1, round: 0, call: 0 },
      { type: "undoEdit", turn: 1.5, round: 0, call: 0 },
      { type: "undoAll", turn: "1" },
      { type: "send", text: "hi", mode: "auto" },
    ]) {
      assert.equal(parseWebviewMessage(message), undefined, JSON.stringify(message));
    }
  });
});

describe("the mode saved with a message", () => {
  const conversation = {
    id: "mi9xk2ab-0123abcd",
    title: "t",
    createdAt: 1,
    updatedAt: 2,
    model: "m",
    turns: [
      { role: "user" as const, text: "a", at: 1, mode: "plan" as const },
      { role: "assistant" as const, text: "b", at: 2, model: "m", state: "complete" as const },
      { role: "user" as const, text: "c", at: 3 },
    ],
  };

  it("is read back, with the format unchanged", () => {
    const text = serializeConversation(conversation);
    assert.equal((JSON.parse(text) as { format: number }).format, HISTORY_FORMAT);
    assert.equal(HISTORY_FORMAT, 2);
    assert.deepEqual(parseConversation(text), conversation);
  });

  it("is dropped when unknown, and Manual is never written", () => {
    const raw = JSON.parse(serializeConversation(conversation)) as {
      turns: Record<string, unknown>[];
    };
    raw.turns[0] = { ...raw.turns[0], mode: "turbo" };
    raw.turns[2] = { ...raw.turns[2], mode: "manual" };
    const parsed = parseConversation(JSON.stringify(raw));
    assert.ok(parsed !== undefined);
    assert.equal("mode" in (parsed.turns[0] ?? {}), false);
    assert.equal("mode" in (parsed.turns[2] ?? {}), false);
  });
});

describe("the log's mode fields", () => {
  it("writes the mode, a risk and an undo as codes, and drops anything else", () => {
    const line = (record: CallRecord): string => formatCallLine(record, new Date(0));
    assert.match(
      line({
        call: "tool",
        durationMs: 1,
        tool: "propose_edit",
        outcome: "accepted",
        mode: "edit",
        risk: "secret_file",
      }),
      / tool=propose_edit outcome=accepted mode=edit risk=secret_file$/,
    );
    assert.match(
      line({ call: "undo", durationMs: 2, outcome: "failed", reason: "file_changed" }),
      /call=undo ms=2 outcome=failed reason=file_changed$/,
    );
    const odd = line({ call: "tool", durationMs: 1, mode: `auto ${SECRET}`, risk: "x y" });
    assert.equal(odd.includes(SECRET), false);
    assert.equal(/mode=|risk=/.test(odd), false);
  });
});

// The panel against the stub and a real temporary project.

let parent: string;
let stub: Stub;

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-modes-")));
  stub = await startStub();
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

/** The editor's side, played on the disk: an edit and its undo, as the adapter does them. */
class FakeWorkspace implements SessionWorkspace {
  availabilityValue: ToolsAvailability = "on";
  readonly shown: EditProposal[] = [];
  applied = 0;
  readonly fs = nodeWorkspaceFs;
  constructor(private readonly root: string) {}

  availability(): ToolsAvailability {
    return this.availabilityValue;
  }

  roots(): string[] {
    return [this.root];
  }

  showProposal(proposal: EditProposal): Promise<void> {
    this.shown.push(proposal);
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
    this.applied += 1;
    return "applied";
  }

  async revertEdit(edit: AppliedEdit): Promise<UndoOutcome> {
    const current = await fs.readFile(edit.absolute, "utf8").catch(() => undefined);
    const plan = planUndo(edit, current);
    if (!plan.ok) {
      return "file_changed";
    }
    if (plan.kind === "delete") {
      await fs.rm(edit.absolute);
      return "undone";
    }
    const text = current ?? "";
    await fs.writeFile(edit.absolute, text.slice(0, plan.start) + plan.text + text.slice(plan.end));
    return "undone";
  }
}

class Host implements SessionHost {
  readonly posted: HostMessage[] = [];
  readonly logs: CallRecord[] = [];
  readonly store: ConversationStore;
  readonly workspace: FakeWorkspace;
  now = 1_700_000_000_000;
  startMode: Mode | undefined;

  constructor(store: FileStore, workspace: FakeWorkspace) {
    this.store = store;
    this.workspace = workspace;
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

  initialMode(): Mode | undefined {
    return this.startMode;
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
  file: string;
  bodies: ChatBody[];
}

async function setup(startMode?: Mode): Promise<Setup> {
  counter += 1;
  const project = path.join(parent, `project-${counter}`);
  await fs.mkdir(path.join(project, "src"), { recursive: true });
  const file = path.join(project, "src", "main.py");
  await fs.writeFile(file, `def add(a, b):\n    return a + b\n# ${SECRET}\n`);
  const store = new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  const host = new Host(store, new FakeWorkspace(project));
  host.startMode = startMode;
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
  return { host, session, project, file, bodies };
}

function assistant(turn: ViewTurn | undefined): Extract<ViewTurn, { role: "assistant" }> {
  assert.ok(turn !== undefined && turn.role === "assistant");
  return turn;
}

function callsOf(state: ViewState, turn = 1): ViewCall[] {
  return (assistant(state.turns[turn]).steps ?? []).flatMap((round) => round.calls);
}

async function until(condition: () => boolean, ms = 5000): Promise<void> {
  const started = Date.now();
  while (!condition()) {
    if (Date.now() - started > ms) {
      throw new Error("timed out");
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

const MESSAGE = "[stub:agent-modes:src/main.py] change it";

/** Sends the scenario's message and accepts the risky edit when it waits. */
async function sendAndAccept(setupResult: Setup, text = MESSAGE): Promise<void> {
  const { host, session } = setupResult;
  const sending = session.receive({ type: "send", text });
  // The risky edit (.env, the third call) waits for the user.
  await until(() => {
    const last = host.lastState().turns.at(-1);
    return last?.role === "assistant" && last.steps?.[2]?.calls[0]?.status === "awaiting";
  });
  await session.receive({ type: "acceptEdit" });
  await sending;
}

describe("the panel in Manual", () => {
  it("is unchanged: every edit waits, and the request is the manual one", async () => {
    const run = await setup();
    const { host, session, file, bodies } = run;
    const before = await fs.readFile(file, "utf8");
    const sending = session.receive({ type: "send", text: MESSAGE });
    await until(() => host.lastState().phase === "approval");
    assert.equal(await fs.readFile(file, "utf8"), before, "nothing applied before Accept");
    assert.equal(callsOf(host.lastState())[1]?.risk, undefined, "no risk sentence in Manual");
    await session.receive({ type: "rejectEdit" });
    // The second edit (.env) waits in its turn.
    await until(() => callsOf(host.lastState())[2]?.status === "awaiting");
    await session.receive({ type: "rejectEdit" });
    await sending;
    assert.equal(bodies[0]?.messages[0]?.content, SYSTEM_PROMPT);
    assert.deepEqual(bodies[0]?.tools, TOOL_DEFINITIONS);
    assert.equal(host.lastState().mode, undefined, "Manual is the state's default");
    const user = session.conversation.turns[0];
    assert.ok(user?.role === "user" && !("mode" in user));
    assert.equal(
      host.logs.some((record) => record.mode !== undefined),
      false,
    );
  });
});

describe("the panel in Edit automatically", () => {
  it("applies a safe edit at once and pauses the risky one with its reason", async () => {
    const run = await setup();
    const { host, session, file, project, bodies } = run;
    await session.receive({ type: "selectMode", mode: "edit" });
    assert.equal(host.lastState().mode, "edit");
    const sending = session.receive({ type: "send", text: MESSAGE });
    await until(() => host.lastState().phase === "approval");
    // The first edit is already on the disk; the second (.env) waits, told why.
    assert.match(
      await fs.readFile(file, "utf8"),
      new RegExp(STUB_EDIT_SUFFIX.trim().replace(/[[\]]/g, "\\$&")),
    );
    const waiting = callsOf(host.lastState());
    assert.deepEqual(
      [waiting[1]?.status, waiting[1]?.note],
      ["accepted", TOOL_NOTES.appliedAtOnce],
    );
    assert.deepEqual([waiting[2]?.status, waiting[2]?.risk], ["awaiting", RISK_NOTES.secret_file]);
    assert.equal(host.workspace.shown.length, 1, "only the risky edit is shown for a decision");
    await session.receive({ type: "acceptEdit" });
    await sending;
    assert.equal(await fs.readFile(path.join(project, STUB_SECRET_FILE), "utf8"), STUB_SECRET_TEXT);
    // What the model read: the prompt and the tools of the mode, and each result.
    assert.equal(bodies[0]?.messages[0]?.content, SYSTEM_PROMPT_AT_ONCE);
    const turn = session.conversation.turns[1];
    assert.ok(turn?.role === "assistant");
    assert.equal(turn.steps?.[1]?.calls[0]?.result, "The edit was applied to src/main.py.");
    assert.match(turn.steps?.[2]?.calls[0]?.result ?? "", /^The user accepted the edit/);
    // Saved with the message, and logged as codes.
    const user = session.conversation.turns[0];
    assert.ok(user?.role === "user" && user.mode === "edit");
    const tools = host.logs.filter((record) => record.tool === "propose_edit");
    assert.deepEqual(
      tools.map((record) => [record.outcome, record.mode, record.risk]),
      [
        ["accepted", "edit", undefined],
        ["accepted", "edit", "secret_file"],
      ],
    );
    assert.ok(host.logs.filter((record) => record.call === "chat").every((r) => r.mode === "edit"));
  });

  it("applies at once in Auto an edit of a file read first, with nothing shown", async () => {
    const run = await setup();
    const { host, session, file } = run;
    await session.receive({ type: "selectMode", mode: "auto" });
    const before = await fs.readFile(file, "utf8");
    await session.receive({ type: "send", text: "[stub:agent-edit:src/main.py] go" });
    assert.notEqual(await fs.readFile(file, "utf8"), before);
    assert.equal(host.workspace.shown.length, 0);
    assert.equal(callsOf(host.lastState())[1]?.note, TOOL_NOTES.appliedAtOnce);
  });

  it("pauses an edit of a file the agent did not read", async () => {
    const run = await setup();
    const { host, file } = run;
    // A scripted model that edits src/main.py at once, without reading it.
    let step = 0;
    const session = new ChatSession(host, {
      send: (_options, _body, handlers): Promise<ChatResult> => {
        step += 1;
        handlers.onFirstEvent();
        if (step === 1) {
          return Promise.resolve({
            outcome: "complete",
            phase: "answering",
            durationMs: 1,
            toolCalls: [
              {
                id: "call_1",
                name: "propose_edit",
                arguments: JSON.stringify({
                  path: "src/main.py",
                  old_text: "return a + b",
                  new_text: "return b + a",
                }),
              },
            ],
          });
        }
        handlers.onText("done");
        return Promise.resolve({ outcome: "complete", phase: "answering", durationMs: 1 });
      },
    });
    sessions.push(session);
    await session.receive({ type: "ready" });
    await session.receive({ type: "selectModel", model: "cabinet-chat" });
    await session.receive({ type: "selectMode", mode: "edit" });
    const before = await fs.readFile(file, "utf8");
    const sending = session.receive({ type: "send", text: "swap them" });
    await until(() => host.lastState().phase === "approval");
    assert.equal(await fs.readFile(file, "utf8"), before, "nothing applied");
    assert.equal(callsOf(host.lastState())[0]?.risk, RISK_NOTES.not_read);
    await session.receive({ type: "rejectEdit" });
    await sending;
    assert.equal(await fs.readFile(file, "utf8"), before);
    assert.ok(host.logs.some((record) => record.risk === "not_read"));
  });

  it("stops while a risky edit waits, and applies nothing more", async () => {
    const run = await setup();
    const { host, session, project } = run;
    await session.receive({ type: "selectMode", mode: "edit" });
    const sending = session.receive({ type: "send", text: MESSAGE });
    await until(() => host.lastState().phase === "approval");
    session.stop();
    await sending;
    await assert.rejects(fs.stat(path.join(project, STUB_SECRET_FILE)));
    assert.equal(callsOf(host.lastState())[2]?.status, "stopped");
  });
});

describe("Undo and Undo all", () => {
  it("offers Undo on each applied edit and puts a file back as it was", async () => {
    const run = await setup();
    const { host, session, file, project } = run;
    const before = await fs.readFile(file, "utf8");
    await session.receive({ type: "selectMode", mode: "edit" });
    await sendAndAccept(run);
    const state = host.lastState();
    assert.deepEqual(
      callsOf(state).map((call) => call.undo),
      [undefined, true, true],
    );
    assert.equal(assistant(state.turns[1]).canUndoAll, true);
    await session.receive({ type: "undoEdit", turn: 1, round: 1, call: 0 });
    assert.equal(await fs.readFile(file, "utf8"), before);
    const after = host.lastState();
    assert.deepEqual(
      [callsOf(after)[1]?.undo, callsOf(after)[1]?.note],
      [undefined, TOOL_NOTES.undone],
    );
    assert.equal(assistant(after.turns[1]).canUndoAll, undefined, "one edit left");
    const turn = session.conversation.turns[1];
    assert.ok(turn?.role === "assistant");
    assert.match(turn.steps?.[1]?.calls[0]?.result ?? "", new RegExp(`${UNDONE_RESULT}$`));
    assert.match(
      host.logs.map((record) => formatCallLine(record, new Date(0))).join("\n"),
      /call=undo ms=\d+ outcome=done/,
    );
    // The second Undo removes the file the edit created.
    await session.receive({ type: "undoEdit", turn: 1, round: 2, call: 0 });
    await assert.rejects(fs.stat(path.join(project, STUB_SECRET_FILE)));
  });

  it("refuses to undo a file changed since, and changes nothing", async () => {
    const run = await setup();
    const { host, session, file } = run;
    await session.receive({ type: "selectMode", mode: "edit" });
    await sendAndAccept(run);
    await fs.appendFile(file, "# changed by the user\n");
    const changed = await fs.readFile(file, "utf8");
    await session.receive({ type: "undoEdit", turn: 1, round: 1, call: 0 });
    assert.equal(await fs.readFile(file, "utf8"), changed);
    assert.equal(host.lastState().notice, MODE_PANEL.undoFileChanged);
    assert.equal(callsOf(host.lastState())[1]?.undo, undefined, "no longer offered");
    await session.receive({ type: "undoEdit", turn: 1, round: 1, call: 0 });
    assert.equal(host.lastState().notice, MODE_PANEL.undoGone);
  });

  it("undoes an answer's edits newest first and says how many", async () => {
    const run = await setup();
    const { host, session, file, project } = run;
    const before = await fs.readFile(file, "utf8");
    await session.receive({ type: "selectMode", mode: "edit" });
    await sendAndAccept(run);
    await session.receive({ type: "undoAll", turn: 1 });
    assert.equal(await fs.readFile(file, "utf8"), before);
    await assert.rejects(fs.stat(path.join(project, STUB_SECRET_FILE)));
    assert.equal(host.lastState().notice, describeUndoAll(2, 0));
    const undos = host.logs.filter((record) => record.call === "undo");
    assert.equal(undos.length, 2);
  });

  it("offers Undo for an edit accepted in Manual too, and none while a request runs", async () => {
    const run = await setup();
    const { host, session } = run;
    const sending = session.receive({ type: "send", text: MESSAGE });
    await until(() => host.lastState().phase === "approval");
    await session.receive({ type: "acceptEdit" });
    await until(() => callsOf(host.lastState())[2]?.status === "awaiting");
    assert.equal(callsOf(host.lastState())[1]?.undo, undefined, "not while it runs");
    await session.receive({ type: "acceptEdit" });
    await sending;
    assert.deepEqual(
      callsOf(host.lastState()).map((call) => call.undo),
      [undefined, true, true],
    );
  });

  it("keeps a bounded number of undos, dropping the oldest", () => {
    const run = new ChatSession({
      resolve: () => Promise.resolve({ ok: false, reason: "autodiscover_off" }),
      store: {
        list: () => Promise.resolve([]),
        load: () => Promise.resolve("missing" as const),
        save: () => Promise.resolve(),
        remove: () => Promise.resolve(),
      },
      post: () => undefined,
      confirmDelete: () => Promise.resolve(true),
      log: () => undefined,
      preferredModel: () => undefined,
      rememberModel: () => undefined,
      newId: () => "mi9xk2ab-0123abcd",
      clock: () => 1,
    });
    const keep = (
      run as unknown as { keepUndo(key: string, edit: AppliedEdit): void }
    ).keepUndo.bind(run);
    const map = (run as unknown as { undoable: Map<string, AppliedEdit> }).undoable;
    const edit = appliedEdit({
      absolute: "/p/a",
      kind: "edit",
      before: "a",
      after: "b",
      start: 0,
      end: 1,
      newText: "b",
    });
    for (let index = 0; index <= MAX_UNDO_EDITS; index++) {
      keep(undoKey("c", 1, 0, index), edit);
    }
    assert.equal(map.size, MAX_UNDO_EDITS);
    assert.equal(map.has(undoKey("c", 1, 0, 0)), false, "the oldest dropped");
    assert.equal(map.has(undoKey("c", 1, 0, MAX_UNDO_EDITS)), true);
  });
});

describe("the panel in Plan", () => {
  it("offers no edit tool, ends with the plan's choices, and carries it out", async () => {
    const run = await setup();
    const { host, session, file, bodies } = run;
    const before = await fs.readFile(file, "utf8");
    await session.receive({ type: "selectMode", mode: "plan" });
    await session.receive({ type: "send", text: MESSAGE });
    assert.equal(await fs.readFile(file, "utf8"), before, "nothing changed");
    assert.equal(bodies[0]?.messages[0]?.content, SYSTEM_PROMPT_PLAN);
    assert.equal(JSON.stringify(bodies[0]?.tools).includes('"propose_edit"'), false);
    assert.equal(JSON.stringify(bodies[0]?.tools).includes('"read_file"'), true);
    const answer = assistant(host.lastState().turns[1]);
    assert.equal(answer.planChoices, true);
    assert.equal(answer.blocks.length > 0, true);
    assert.equal(session.conversation.turns[1]?.text, STUB_PLAN_TEXT);
    // The user chooses Edit automatically: the mode changes and the plan is carried out.
    await session.receive({ type: "carryOutPlan", mode: "edit" });
    const turns = session.conversation.turns;
    const go = turns[2];
    assert.ok(go?.role === "user");
    assert.equal(go.text, CARRY_OUT_PLAN_TEXT);
    assert.equal(go.mode, "edit");
    assert.equal(host.lastState().mode, "edit");
    assert.equal(bodies[bodies.length - 1]?.messages[0]?.content, SYSTEM_PROMPT_AT_ONCE);
    assert.equal(assistant(host.lastState().turns[3]).planChoices, undefined);
  });

  it("counts the plan's reads for the message that carries it out", async () => {
    const run = await setup();
    const { host, file } = run;
    let step = 0;
    const session = new ChatSession(host, {
      send: (_options, _body, handlers): Promise<ChatResult> => {
        step += 1;
        handlers.onFirstEvent();
        const call = (name: string, args: object): Promise<ChatResult> =>
          Promise.resolve({
            outcome: "complete",
            phase: "answering",
            durationMs: 1,
            toolCalls: [{ id: `call_${step}`, name, arguments: JSON.stringify(args) }],
          });
        if (step === 1) {
          return call("read_file", { path: "src/main.py" });
        }
        if (step === 3) {
          return call("propose_edit", {
            path: "src/main.py",
            old_text: "return a + b",
            new_text: "return b + a",
          });
        }
        handlers.onText(step === 2 ? "1. Swap the operands." : "done");
        return Promise.resolve({ outcome: "complete", phase: "answering", durationMs: 1 });
      },
    });
    sessions.push(session);
    await session.receive({ type: "ready" });
    await session.receive({ type: "selectModel", model: "cabinet-chat" });
    await session.receive({ type: "selectMode", mode: "plan" });
    await session.receive({ type: "send", text: "plan the swap" });
    assert.equal(assistant(host.lastState().turns[1]).planChoices, true);
    await session.receive({ type: "carryOutPlan", mode: "edit" });
    assert.match(await fs.readFile(file, "utf8"), /return b \+ a/);
    assert.equal(host.workspace.shown.length, 0, "applied at once: the plan read the file");
  });

  it("ignores carryOutPlan when the last answer is not a plan", async () => {
    const run = await setup();
    const { session } = run;
    await session.receive({ type: "send", text: "[stub:text] hello" });
    await session.receive({ type: "carryOutPlan", mode: "auto" });
    assert.equal(session.conversation.turns.length, 2);
  });
});

describe("the modes with the tools off, and the starting mode", () => {
  it("send in Manual when the tools are off, and the chip has the line that says why", async () => {
    const run = await setup();
    const { host, session } = run;
    await session.receive({ type: "selectMode", mode: "auto" });
    host.workspace.availabilityValue = "untrusted";
    await session.receive({ type: "send", text: "hello" });
    const user = session.conversation.turns[0];
    assert.ok(user?.role === "user" && user.mode === undefined);
    assert.ok(host.lastState().toolsNote !== undefined);
  });

  it("start every new or opened conversation in the setting's mode when it is set", async () => {
    const run = await setup("plan");
    const { host, session } = run;
    assert.equal(host.lastState().mode, "plan");
    await session.receive({ type: "selectMode", mode: "edit" });
    await session.receive({ type: "send", text: "[stub:text] hello" });
    const id = session.conversation.id;
    await session.receive({ type: "newConversation" });
    assert.equal(host.lastState().mode, "plan", "the setting's mode");
    await session.receive({ type: "openConversation", id });
    assert.equal(host.lastState().mode, "plan", "the setting wins over the saved mode");
  });

  it("carry the last Manual, Edit automatically or Auto picked to a new conversation, never Plan", async () => {
    const run = await setup();
    const { host, session } = run;
    assert.equal(host.lastState().mode, undefined, "Manual when the window starts");
    await session.receive({ type: "selectMode", mode: "auto" });
    await session.receive({ type: "newConversation" });
    assert.equal(host.lastState().mode, "auto", "the last pick carried over");
    await session.receive({ type: "selectMode", mode: "plan" });
    await session.receive({ type: "send", text: "[stub:text] plan it" });
    const planned = session.conversation.id;
    await session.receive({ type: "newConversation" });
    assert.equal(host.lastState().mode, "auto", "Plan applies to its conversation only");
    await session.receive({ type: "openConversation", id: planned });
    assert.equal(host.lastState().mode, "auto", "an opened conversation takes the last pick too");
  });

  it("resume a conversation ended in Plan in Plan when nothing was picked yet", async () => {
    const first = await setup();
    await first.session.receive({ type: "selectMode", mode: "plan" });
    await first.session.receive({ type: "send", text: "[stub:text] plan it" });
    const planned = first.session.conversation.id;
    await first.session.flush();
    // A new window on the same saved conversations: no pick yet.
    const session = new ChatSession(first.host);
    sessions.push(session);
    await session.receive({ type: "ready" });
    await session.receive({ type: "openConversation", id: planned });
    assert.equal(first.host.lastState().mode, "plan");
    await session.receive({ type: "newConversation" });
    assert.equal(first.host.lastState().mode, undefined, "a new one starts in Manual");
  });
});

describe("the privacy of the modes", () => {
  it("writes no file text, path or argument in the log, and no text before an edit in the state", async () => {
    const run = await setup();
    const { host, session } = run;
    await session.receive({ type: "selectMode", mode: "edit" });
    await sendAndAccept(run);
    await session.receive({ type: "undoAll", turn: 1 });
    const lines = host.logs.map((record) => formatCallLine(record, new Date(0))).join("\n");
    for (const forbidden of [SECRET, "main.py", ".env", "STUB_SETTING", "def add", '"path"']) {
      assert.equal(lines.includes(forbidden), false, forbidden);
    }
    const states = JSON.stringify(host.posted);
    assert.equal(states.includes(SECRET), false, "the file's text never reaches the webview");
  });
});

describe("the stub's agent-modes scenario", () => {
  it("is listed with the others", () => {
    assert.ok(AGENT_SCENARIOS.includes("agent-modes") && SCENARIOS.includes("agent-modes"));
  });
});

// The webview.

function labelsMessage(): HostMessage {
  return { type: "labels", labels: labels(), maxChars: 1000, tooLong: "too long" };
}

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
  page.receive(labelsMessage());
  return page;
}

function one(page: FakeWindow, className: string): FakeElement {
  const found = page.app.byClass(className);
  assert.equal(found.length, 1, className);
  return found[0] as FakeElement;
}

function sent(page: FakeWindow): unknown[] {
  return page.posted.filter(
    (message) =>
      (message as { type: string }).type !== "ready" &&
      (message as { type: string }).type !== "draft",
  );
}

describe("the webview's mode chip and menu", () => {
  it("shows the mode beside the send button, without changing the toolbar", () => {
    const page = start();
    page.receive({ type: "state", state: viewState({ mode: "auto" }) });
    const toolbar = one(page, "toolbar");
    assert.deepEqual(
      toolbar.children.map((child) => (child as FakeElement).className),
      ["attach", "model", "spacer", "send"],
    );
    const chip = one(page, "mode-chip");
    assert.equal(one(page, "spacer").children[1], chip, "at the end of the spacer");
    assert.equal(chip.textContent, MODE_PANEL.modeAuto);
    assert.equal(chip.getAttribute("aria-haspopup"), "menu");
    assert.equal(chip.title, MODE_PANEL.modeChip);
  });

  it("opens a menu of the four modes with their lines and a mark on the current one", () => {
    const page = start();
    page.receive({ type: "state", state: viewState({ mode: "plan" }) });
    const menu = one(page, "mode-menu");
    assert.equal(menu.hidden, true);
    one(page, "mode-chip").dispatch("click");
    assert.equal(menu.hidden, false);
    assert.equal(one(page, "mode-chip").getAttribute("aria-expanded"), "true");
    assert.equal(one(page, "mode-menu-title").textContent, MODE_PANEL.modesTitle);
    assert.equal(one(page, "mode-menu-hint").textContent, MODE_PANEL.modesHint);
    const items = page.app.byClass("mode-item");
    assert.deepEqual(
      items.map((item) => item.getAttribute("data-mode")),
      ["manual", "edit", "plan", "auto"],
    );
    assert.deepEqual(
      items.map((item) => item.getAttribute("aria-checked")),
      ["false", "false", "true", "false"],
    );
    assert.equal(items[2]?.focused, true, "the current mode has the focus");
    assert.deepEqual(
      page.app.byClass("mode-item-line").map((line) => line.textContent),
      [
        MODE_PANEL.modeManualLine,
        MODE_PANEL.modeEditLine,
        MODE_PANEL.modePlanLine,
        MODE_PANEL.modeAutoLine,
      ],
    );
    items[2]?.dispatch("keydown", {
      key: "ArrowDown",
      preventDefault: () => undefined,
      target: items[2],
    });
    assert.equal(items[3]?.focused, true);
    items[1]?.dispatch("click");
    assert.deepEqual(sent(page), [{ type: "selectMode", mode: "edit" }]);
    assert.equal(menu.hidden, true);
  });

  it("closes with Escape and goes to the next mode with Shift+Tab", () => {
    const page = start();
    page.receive({ type: "state", state: viewState() });
    one(page, "mode-chip").dispatch("click");
    page.app.byClass("mode-item")[0]?.dispatch("keydown", {
      key: "Escape",
      preventDefault: () => undefined,
    });
    assert.equal(one(page, "mode-menu").hidden, true);
    let prevented = false;
    one(page, "input").dispatch("keydown", {
      key: "Tab",
      shiftKey: true,
      preventDefault: () => {
        prevented = true;
      },
    });
    assert.equal(prevented, true);
    assert.deepEqual(sent(page), [{ type: "selectMode", mode: "edit" }]);
  });

  it("offers no mode while the tools are off, and says why", () => {
    const page = start();
    page.receive({ type: "state", state: viewState({ toolsNote: "Tools are off." }) });
    const chip = one(page, "mode-chip");
    assert.equal(chip.getAttribute("aria-disabled"), "true");
    assert.equal(chip.title, "Tools are off.");
    chip.dispatch("click");
    assert.equal(one(page, "mode-menu").hidden, true);
    one(page, "input").dispatch("keydown", {
      key: "Tab",
      shiftKey: true,
      preventDefault: () => undefined,
    });
    assert.deepEqual(sent(page), []);
  });

  it("has its five icons in a hidden element of the page", () => {
    assert.deepEqual(Object.keys(MODE_ICONS), ["manual", "edit", "plan", "auto", "undo"]);
    const html = panelHtml({
      cspSource: "vscode-resource:",
      nonce: "n",
      scriptUri: "s",
      styleUri: "c",
    });
    const block = /<div id="mode-icons" hidden>([\s\S]*?)<\/div>/.exec(html)?.[1] ?? "";
    assert.equal([...block.matchAll(/<svg data-icon="/g)].length, 5);
    assert.equal(/https?:|url\(/.test(block), false);
  });
});

describe("the webview's Undo, the risk and the plan's choices", () => {
  const plain: ViewCall = {
    icon: "edit",
    label: "Edit",
    target: "src/main.py",
    status: "accepted",
    note: TOOL_NOTES.appliedAtOnce,
  };
  const edited: ViewCall = { ...plain, undo: true };

  function answerWith(extra: Partial<Extract<ViewTurn, { role: "assistant" }>>): ViewTurn {
    return {
      role: "assistant",
      model: "m",
      blocks: [],
      pending: false,
      note: "none",
      failure: undefined,
      steps: [{ blocks: [], calls: [edited, plain] }],
      ...extra,
    };
  }

  it("posts Undo with the call's place, and Undo all with the answer's", () => {
    const page = start();
    page.receive({
      type: "state",
      state: viewState({
        turns: [{ role: "user", text: "go", mode: "edit" }, answerWith({ canUndoAll: true })],
      }),
    });
    const buttons = page.app.byClass("undo-edit");
    assert.equal(buttons.length, 1, "only where the extension offers it");
    buttons[0]?.dispatch("click");
    one(page, "undo-all").dispatch("click");
    assert.deepEqual(sent(page), [
      { type: "undoEdit", turn: 1, round: 0, call: 0 },
      { type: "undoAll", turn: 1 },
    ]);
    assert.equal(one(page, "user-mode").textContent, MODE_PANEL.modeEdit);
  });

  it("shows why a change waits", () => {
    const page = start();
    page.receive({
      type: "state",
      state: viewState({
        phase: "approval",
        turns: [
          { role: "user", text: "go" },
          answerWith({
            pending: true,
            steps: [
              {
                blocks: [],
                calls: [{ ...plain, status: "awaiting", risk: RISK_NOTES.secret_file }],
              },
            ],
          }),
        ],
      }),
    });
    assert.equal(one(page, "tool-risk").textContent, RISK_NOTES.secret_file);
    assert.equal(page.app.byClass("user-mode").length, 0, "Manual is not marked");
  });

  it("offers to carry out a plan in three modes, or to keep planning", () => {
    const page = start();
    page.receive({
      type: "state",
      state: viewState({
        turns: [
          { role: "user", text: "plan it", mode: "plan" },
          answerWith({ planChoices: true, steps: [] }),
        ],
      }),
    });
    const choices = page.app.byClass("plan-choice");
    assert.deepEqual(
      choices.map((choice) => choice.textContent),
      [
        MODE_PANEL.planStartManual,
        MODE_PANEL.planStartEdit,
        MODE_PANEL.planStartAuto,
        MODE_PANEL.planKeep,
      ],
    );
    choices[1]?.dispatch("click");
    choices[3]?.dispatch("click");
    assert.deepEqual(sent(page), [{ type: "carryOutPlan", mode: "edit" }]);
    assert.equal(one(page, "input").focused, true);
  });
});

describe("the bench's edit task (15)", () => {
  const renamed = Object.fromEntries(
    Object.entries(EDIT_PROJECT).map(([name, text]) => [
      name,
      text.replaceAll("total_price", "order_total"),
    ]),
  );

  it("scores the files: right, partial or wrong", () => {
    assert.equal(checkEditFiles(renamed).score, "right");
    assert.equal(checkEditFiles(EDIT_PROJECT).score, "wrong");
    const half = { ...EDIT_PROJECT, "pricing.py": renamed["pricing.py"] ?? "" };
    assert.deepEqual(checkEditFiles(half).met, ["definition renamed", "nothing else changed"]);
    assert.equal(checkEditFiles(half).score, "partial");
    const most = { ...renamed, "report.py": EDIT_PROJECT["report.py"] ?? "" };
    const scored = checkEditFiles(most);
    assert.equal(scored.score, "partial");
    assert.deepEqual(scored.missed, ["report.py renamed", "no total_price left"]);
    const extra = { ...renamed, "cart.py": `${renamed["cart.py"] ?? ""}# more\n` };
    assert.deepEqual(checkEditFiles(extra).missed, ["nothing else changed"]);
  });

  it("writes its project in a new folder and reads it back", async () => {
    const folder = writeEditProject();
    try {
      assert.deepEqual(readEditProject(folder), EDIT_PROJECT);
      assert.equal(folder, await fs.realpath(folder));
    } finally {
      await fs.rm(folder, { recursive: true, force: true });
    }
  });

  it("scores a plan by the files and the name it gives", () => {
    assert.equal(
      checkPlan("1. pricing.py: rename to order_total. 2. cart.py 3. report.py").score,
      "right",
    );
    assert.deepEqual(checkPlan("Change pricing.py and cart.py.").missed, [
      "report.py",
      "order_total",
    ]);
    assert.equal(checkPlan("nothing").score, "wrong");
  });
});
