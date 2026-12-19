/**
 * Lot P7f (D-093): the panel deletes, moves and renames through the editor: a deletion asks in
 * every mode, Auto included; a move and a rename are applied at once in Accept edits and Auto and
 * wait in Manual; Plan offers none of them; Undo and Rewind take each back, in the right order,
 * only when the files are as the operation left them. A scripted model and a played editor on a
 * temporary folder, no editor and no network.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import type { ChatResult, streamChat } from "../src/chat";
import type { ChatBody } from "../src/conversation";
import type { CallRecord } from "../src/log";
import { FILE_OPERATION_NOTES, RISK_NOTES } from "../src/messages";
import { planRecordUndo, planUndo, type AppliedEdit } from "../src/modes";
import type { HostMessage, ViewCall, ViewState, ViewTurn } from "../src/protocol";
import {
  ChatSession,
  OFFER_RENAME,
  type SessionHost,
  type SessionOptions,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
  type UndoOutcome,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import {
  ALIASED_RENAME_RESULT,
  type EditDecision,
  type EditProposal,
  type FileOperation,
  type RenameAnswer,
} from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { startStub, type Stub } from "./stub-gateway/stub";

let parent: string;
let stub: Stub;
const stores: FileStore[] = [];
const sessions: ChatSession[] = [];

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-files-")));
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

const A_TEXT = "function oldName() {\n  return 1;\n}\nmodule.exports = oldName;\n";
const B_TEXT = "const oldName = require('./a');\noldName();\n";

async function textAt(file: string): Promise<string | undefined> {
  return fs.readFile(file, "utf8").catch(() => undefined);
}

/** The editor's side, played on the disk, as the adapter does it. */
class Project implements SessionWorkspace {
  readonly fs = nodeWorkspaceFs;
  readonly operations: FileOperation[] = [];
  readonly shownOperations: FileOperation[] = [];
  oneFile = false;
  aliased = false;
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
  async applyProposal(proposal: EditProposal): Promise<EditDecision> {
    await fs.writeFile(proposal.absolute, proposal.after);
    return "applied";
  }
  async applyFiles(operation: FileOperation): Promise<EditDecision> {
    this.operations.push(operation);
    if (operation.kind === "delete") {
      if ((await textAt(operation.absolute)) !== operation.text) {
        return "file_changed";
      }
      await fs.rm(operation.absolute);
      return "applied";
    }
    if (operation.kind === "move") {
      if ((await textAt(operation.to)) !== undefined) {
        return "file_changed";
      }
      await fs.mkdir(path.dirname(operation.to), { recursive: true });
      await fs.rename(operation.absolute, operation.to);
      return "applied";
    }
    for (const file of operation.files) {
      if ((await textAt(file.absolute)) !== file.before) {
        return "file_changed";
      }
    }
    for (const file of operation.files) {
      await fs.writeFile(file.absolute, file.after);
    }
    return "applied";
  }
  showFileOperation(operation: FileOperation): Promise<void> {
    this.shownOperations.push(operation);
    return Promise.resolve();
  }
  async renameSymbol(asked: string, _offset: number, newName: string): Promise<RenameAnswer> {
    if (this.aliased) {
      return "aliased";
    }
    const files: { absolute: string; before: string; after: string }[] = [];
    for (const name of await fs.readdir(path.join(this.root, "src"))) {
      // As a language service that links no use in the other files: the file asked about only.
      if (this.oneFile && path.join(this.root, "src", name) !== asked) {
        continue;
      }
      const absolute = path.join(this.root, "src", name);
      const before = await fs.readFile(absolute, "utf8");
      const after = before.replace(/\boldName\b/g, newName);
      if (after !== before) {
        files.push({ absolute, before, after });
      }
    }
    return files.length === 0 ? "none" : { files };
  }
  async revertEdit(edit: AppliedEdit): Promise<UndoOutcome> {
    if (edit.kind === "delete") {
      const plan = planRecordUndo(edit, await textAt(edit.absolute));
      if (!plan.ok || plan.kind !== "recreate") {
        return "file_changed";
      }
      await fs.writeFile(edit.absolute, plan.text);
      return "undone";
    }
    if (edit.kind === "move") {
      const to = edit.to ?? "";
      const free = (await textAt(edit.absolute)) === undefined;
      const plan = planRecordUndo(edit, await textAt(to), free);
      if (!plan.ok) {
        return "file_changed";
      }
      await fs.rename(to, edit.absolute);
      return "undone";
    }
    const current = await textAt(edit.absolute);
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

/** The same editor with no language service for the rename. */
function without(name: "renameSymbol" | "applyFiles"): (root: string) => Project {
  return (root) => {
    const project = new Project(root);
    // An own property hides the method, as an editor without it would have none.
    Object.defineProperty(project, name, { value: undefined });
    return project;
  };
}

class Host implements SessionHost {
  readonly posted: HostMessage[] = [];
  readonly logs: CallRecord[] = [];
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
  state(): ViewState {
    const last = this.posted.filter((message) => message.type === "state").pop();
    assert.ok(last !== undefined && last.type === "state");
    return last.state;
  }
}

interface Call {
  name: string;
  args: Record<string, unknown>;
}
type Step = Call[] | { text: string };

const DONE: Step = { text: "Done." };

function model(steps: Step[], bodies: ChatBody[]): NonNullable<SessionOptions["send"]> {
  let at = 0;
  return ((_options, body, handlers, _signal, log): Promise<ChatResult> => {
    bodies.push(JSON.parse(JSON.stringify(body)) as ChatBody);
    handlers.onFirstEvent();
    const step = steps[at] ?? DONE;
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
  project: Project;
  bodies: ChatBody[];
  root: string;
  at(file: string): string;
}

let counter = 0;

async function setup(
  steps: Step[],
  mode: string,
  workspace: (root: string) => Project = (root) => new Project(root),
  // rename_symbol is not offered by default (D-093); these tests offer it unless told otherwise.
  offerRename = true,
): Promise<Setup> {
  counter += 1;
  const root = path.join(parent, `project-${counter}`);
  await fs.mkdir(path.join(root, "src"), { recursive: true });
  await fs.writeFile(path.join(root, "src", "a.js"), A_TEXT);
  await fs.writeFile(path.join(root, "src", "b.js"), B_TEXT);
  await fs.writeFile(path.join(root, "src", "unused.js"), "// nothing uses this\n");
  await fs.writeFile(path.join(root, ".env"), "KEY=1\n");
  const store = new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  const project = workspace(root);
  const host = new Host(store, project);
  const bodies: ChatBody[] = [];
  const session = new ChatSession(host, {
    answerUpdateMs: 5,
    saveEveryMs: 20,
    send: model(steps, bodies),
    pauses: { resendMs: 0, retryMs: [0, 0] },
    sleep: () => Promise.resolve(),
    offerRename,
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model: "cabinet-chat" });
  await session.receive({ type: "selectMode", mode });
  return {
    host,
    session,
    project,
    bodies,
    root,
    at: (file) => path.join(root, ...file.split("/")),
  };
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

function answerOf(state: ViewState, index = -1): Extract<ViewTurn, { role: "assistant" }> {
  const turn = state.turns.at(index);
  assert.ok(turn?.role === "assistant");
  return turn;
}

function callsOf(state: ViewState, index = -1): ViewCall[] {
  return (answerOf(state, index).steps ?? []).flatMap((round) => round.calls);
}

/** Whether the first call of the newest answer waits for the user (no answer yet: no). */
function firstWaits(run: Setup): boolean {
  if (!run.host.posted.some((message) => message.type === "state")) {
    return false;
  }
  const last = run.host.state().turns.at(-1);
  return last?.role === "assistant" && last.steps?.[0]?.calls[0]?.status === "awaiting";
}

/** Sends a message; each call that waits is answered with `accept` (true: Accept). */
async function send(run: Setup, text: string, accept = true): Promise<number> {
  const sending = run.session.receive({ type: "send", text });
  let waits = 0;
  let done = false;
  void sending.finally(() => {
    done = true;
  });
  const answered = new Set<string>();
  while (!done) {
    const state = run.host.posted.some((message) => message.type === "state")
      ? run.host.state()
      : undefined;
    const last = state?.turns.at(-1);
    const waiting =
      last?.role === "assistant"
        ? (last.steps ?? [])
            .flatMap((round, r) => round.calls.map((call, c) => ({ call, key: `${r}/${c}` })))
            .find((each) => each.call.status === "awaiting")
        : undefined;
    if (waiting !== undefined && !answered.has(waiting.key)) {
      answered.add(waiting.key);
      waits += 1;
      await run.session.receive({ type: accept ? "acceptEdit" : "rejectEdit" });
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  await sending;
  return waits;
}

function resultsOf(run: Setup): string[] {
  const last = run.bodies.at(-1);
  return (last?.messages ?? [])
    .filter((message) => message.role === "tool")
    .map((message) => (typeof message.content === "string" ? message.content : ""));
}

const toolNames = (body: ChatBody | undefined): string[] =>
  (body?.tools ?? []).map((tool) => (tool as { function: { name: string } }).function.name);

describe("delete_file", () => {
  for (const mode of ["manual", "edit", "auto"]) {
    it(`asks the user in ${mode}, and Undo creates the file again`, async () => {
      const run = await setup([[{ name: "delete_file", args: { path: "src/unused.js" } }]], mode);
      const waits = await send(run, "remove the unused file");
      assert.equal(waits, 1, "the deletion waited for the user");
      assert.equal(await textAt(run.at("src/unused.js")), undefined);
      assert.match(
        resultsOf(run)[0] ?? "",
        /^The user accepted: src[/\\]unused\.js was deleted\.$/,
      );
      const call = callsOf(run.host.state())[0];
      assert.equal(call?.label, "Delete");
      assert.equal(call?.undo, true);
      await run.session.receive({ type: "undoEdit", turn: 1, round: 0, call: 0 });
      assert.equal(await textAt(run.at("src/unused.js")), "// nothing uses this\n");
      assert.ok(run.host.logs.some((record) => record.tool === "delete_file"));
    });
  }

  it("a rejected deletion leaves the file", async () => {
    const run = await setup([[{ name: "delete_file", args: { path: "src/unused.js" } }]], "auto");
    await send(run, "remove it", false);
    assert.equal(await textAt(run.at("src/unused.js")), "// nothing uses this\n");
    assert.equal(run.project.operations.length, 0);
  });

  it("never deletes a protected file, nor a folder", async () => {
    const run = await setup(
      [
        [
          { name: "delete_file", args: { path: ".env" } },
          { name: "delete_file", args: { path: "src" } },
        ],
      ],
      "auto",
    );
    const waits = await send(run, "clean up");
    assert.equal(waits, 0);
    assert.equal(await textAt(run.at(".env")), "KEY=1\n");
    const [protectedResult, folderResult] = resultsOf(run);
    assert.match(protectedResult ?? "", /^Not deleted: this file may hold secrets/);
    assert.match(folderResult ?? "", /^Error/);
    assert.equal(run.project.operations.length, 0);
  });

  it("a file too long to keep says, while it waits, that it cannot be undone", async () => {
    const run = await setup([[{ name: "delete_file", args: { path: "src/big.js" } }]], "manual");
    await fs.writeFile(run.at("src/big.js"), "x".repeat(1_000_001));
    const sending = run.session.receive({ type: "send", text: "remove big.js" });
    await until(() => firstWaits(run));
    assert.equal(callsOf(run.host.state())[0]?.risk, FILE_OPERATION_NOTES.deleteNotKept);
    await run.session.receive({ type: "acceptEdit" });
    await sending;
    assert.equal(await textAt(run.at("src/big.js")), undefined);
    assert.equal(callsOf(run.host.state())[0]?.undo, undefined, "no Undo for it");
  });
});

describe("move_file", () => {
  const move: Step = [{ name: "move_file", args: { path: "src/a.js", to: "lib/a.js" } }];

  for (const mode of ["edit", "auto"]) {
    it(`is applied at once in ${mode}, and its result names the old path`, async () => {
      const run = await setup([move], mode);
      const waits = await send(run, "move a.js");
      assert.equal(waits, 0);
      assert.equal(await textAt(run.at("src/a.js")), undefined);
      assert.equal(await textAt(run.at("lib/a.js")), A_TEXT);
      const result = resultsOf(run)[0] ?? "";
      assert.match(result, /^src[/\\]a\.js was moved to lib[/\\]a\.js\./);
      // From the human test: how a path is written, the moved file's own paths, and the lines
      // that name the file (b.js loads it as `./a`, without its extension).
      assert.match(result, /without its extension/);
      assert.match(result, /now start from lib[/\\], not src[/\\]/);
      assert.match(result, /Every line where a is written now/);
      assert.match(result, /b\.js/);
      assert.match(callsOf(run.host.state())[0]?.target ?? "", /src[/\\]a\.js to lib[/\\]a\.js/);
    });
  }

  it("waits in Manual, and Undo moves the file back", async () => {
    const run = await setup([move], "manual");
    assert.equal(await send(run, "move a.js"), 1);
    assert.match(resultsOf(run)[0] ?? "", /^The user accepted: /);
    await run.session.receive({ type: "undoEdit", turn: 1, round: 0, call: 0 });
    assert.equal(await textAt(run.at("src/a.js")), A_TEXT);
    assert.equal(await textAt(run.at("lib/a.js")), undefined);
  });

  it("Undo leaves the file where it is when its old place is taken, or it changed", async () => {
    const run = await setup([move], "edit");
    await send(run, "move a.js");
    await fs.writeFile(run.at("src/a.js"), "new\n");
    await run.session.receive({ type: "undoEdit", turn: 1, round: 0, call: 0 });
    assert.equal(await textAt(run.at("lib/a.js")), A_TEXT, "not moved back onto a new file");
    await fs.rm(run.at("src/a.js"));
    await fs.writeFile(run.at("lib/a.js"), "changed\n");
    await run.session.receive({ type: "undoEdit", turn: 1, round: 0, call: 0 });
    assert.equal(await textAt(run.at("lib/a.js")), "changed\n", "a changed file stays");
  });

  it("refuses a target that exists", async () => {
    const run = await setup(
      [[{ name: "move_file", args: { path: "src/a.js", to: "src/b.js" } }]],
      "auto",
    );
    await send(run, "move a.js");
    assert.equal(await textAt(run.at("src/b.js")), B_TEXT);
    assert.match(resultsOf(run)[0] ?? "", /already exists/);
  });

  it("waits, with its reason, when a path is risky", async () => {
    const run = await setup(
      [[{ name: "move_file", args: { path: "src/unused.js", to: ".vscode/x.js" } }]],
      "auto",
    );
    const sending = run.session.receive({ type: "send", text: "move it" });
    await until(() => firstWaits(run));
    assert.equal(callsOf(run.host.state())[0]?.risk, RISK_NOTES.editor_settings);
    await run.session.receive({ type: "rejectEdit" });
    await sending;
    assert.equal(await textAt(run.at("src/unused.js")), "// nothing uses this\n");
  });
});

describe("rename_symbol", () => {
  const rename: Step = [
    {
      name: "rename_symbol",
      args: { path: "src/a.js", line: 1, name: "oldName", new_name: "fresh" },
    },
  ];

  it("waits in Manual with the list of its files, then changes them all; Undo takes all back", async () => {
    const run = await setup([rename], "manual");
    const sending = run.session.receive({ type: "send", text: "rename oldName" });
    await until(() => firstWaits(run));
    assert.match(
      callsOf(run.host.state())[0]?.risk ?? "",
      /^Changes 2 files: src[/\\]a\.js, src[/\\]b\.js\.$/,
    );
    assert.equal(run.project.shownOperations.length, 1, "its files shown in the editor");
    await run.session.receive({ type: "acceptEdit" });
    await sending;
    assert.equal(await textAt(run.at("src/a.js")), A_TEXT.replace(/oldName/g, "fresh"));
    assert.equal(await textAt(run.at("src/b.js")), B_TEXT.replace(/oldName/g, "fresh"));
    assert.match(
      resultsOf(run)[0] ?? "",
      /oldName was renamed to fresh in 2 files:\n- src[/\\]a\.js\n- src[/\\]b\.js$/,
    );
    await run.session.receive({ type: "undoEdit", turn: 1, round: 0, call: 0 });
    assert.equal(await textAt(run.at("src/a.js")), A_TEXT);
    assert.equal(await textAt(run.at("src/b.js")), B_TEXT);
  });

  it("is applied at once in Accept edits", async () => {
    const run = await setup([rename], "edit");
    assert.equal(await send(run, "rename oldName"), 0);
    assert.equal(await textAt(run.at("src/b.js")), B_TEXT.replace(/oldName/g, "fresh"));
  });

  it("tells the model where the old name is still written after the editor's rename", async () => {
    const run = await setup([rename], "edit", (root) => {
      const project = new Project(root);
      project.oneFile = true;
      return project;
    });
    await send(run, "rename oldName");
    const result = resultsOf(run)[0] ?? "";
    assert.match(
      result,
      /in 1 file:\n- src[/\\]a\.js\n\noldName is still written in 1 file: src[/\\]b\.js\./,
    );
    assert.match(result, /propose_edit/);
    assert.equal(await textAt(run.at("src/b.js")), B_TEXT);
  });

  it("changes nothing when the editor would keep the old name by an alias", async () => {
    const run = await setup([rename], "auto", (root) => {
      const project = new Project(root);
      project.aliased = true;
      return project;
    });
    assert.equal(await send(run, "rename oldName"), 0);
    const result = resultsOf(run)[0] ?? "";
    assert.ok(result.startsWith(ALIASED_RENAME_RESULT));
    // The whole list of its uses, to edit one by one.
    assert.match(
      result,
      /Every line where oldName is written now, to change one by one:\n4 matching lines:/,
    );
    assert.match(result, /src[/\\]b\.js/);
    assert.equal(await textAt(run.at("src/a.js")), A_TEXT);
    assert.equal(run.project.operations.length, 0);
  });

  it("Undo changes nothing when one of its files changed since", async () => {
    const run = await setup([rename], "edit");
    await send(run, "rename oldName");
    await fs.writeFile(run.at("src/b.js"), "edited by hand\n");
    await run.session.receive({ type: "undoEdit", turn: 1, round: 0, call: 0 });
    assert.equal(await textAt(run.at("src/a.js")), A_TEXT.replace(/oldName/g, "fresh"));
    assert.equal(await textAt(run.at("src/b.js")), "edited by hand\n");
  });

  it("without a language service, says so and names search_text", async () => {
    const run = await setup([rename], "edit", without("renameSymbol"));
    await send(run, "rename oldName");
    assert.match(resultsOf(run)[0] ?? "", /search_text/);
    assert.equal(await textAt(run.at("src/a.js")), A_TEXT);
  });

  it("refuses a name that is not on the line given", async () => {
    const run = await setup(
      [
        [
          {
            name: "rename_symbol",
            args: { path: "src/a.js", line: 2, name: "oldName", new_name: "x" },
          },
        ],
      ],
      "edit",
    );
    await send(run, "rename oldName");
    assert.match(resultsOf(run)[0] ?? "", /is not on line 2/);
  });
});

describe("the modes and the chain", () => {
  it("Plan offers none of the three tools; the other modes offer all three", async () => {
    const plan = await setup([DONE], "plan");
    await send(plan, "look");
    for (const name of ["delete_file", "move_file", "rename_symbol"]) {
      assert.equal(toolNames(plan.bodies[0]).includes(name), false, name);
    }
    const edit = await setup([DONE], "edit");
    await send(edit, "look");
    for (const name of ["delete_file", "move_file", "rename_symbol"]) {
      assert.equal(toolNames(edit.bodies[0]).includes(name), true, name);
    }
  });

  it("by default offers delete_file and move_file, not rename_symbol, which is then unknown", async () => {
    assert.equal(OFFER_RENAME, false);
    const rename: Step = [
      {
        name: "rename_symbol",
        args: { path: "src/a.js", line: 1, name: "oldName", new_name: "fresh" },
      },
    ];
    const run = await setup([rename, DONE], "edit", (root) => new Project(root), false);
    await send(run, "rename oldName");
    const names = toolNames(run.bodies[0]);
    assert.equal(names.includes("delete_file"), true);
    assert.equal(names.includes("move_file"), true);
    assert.equal(names.includes("rename_symbol"), false);
    assert.equal(JSON.stringify(run.bodies[0]?.messages[0]).includes("rename_symbol"), false);
    const result = resultsOf(run)[0] ?? "";
    assert.match(result, /no tool with that name/);
    assert.match(result, /move_file/);
    assert.equal(result.includes("rename_symbol"), false);
    assert.equal(await fs.readFile(run.at("src/a.js"), "utf8"), A_TEXT);
    assert.equal(run.project.operations.length, 0);
  });

  it("a workspace that cannot apply them is not offered them", async () => {
    const run = await setup([DONE], "auto", without("applyFiles"));
    await send(run, "look");
    assert.equal(toolNames(run.bodies[0]).includes("move_file"), false);
  });

  it("Rewind takes back an edit, a move, an edit and a deletion, in the right order", async () => {
    const run = await setup(
      [
        [
          {
            name: "propose_edit",
            args: { path: "src/a.js", old_text: "return 1;", new_text: "return 2;" },
          },
        ],
        [{ name: "move_file", args: { path: "src/a.js", to: "lib/a.js" } }],
        [
          {
            name: "propose_edit",
            args: { path: "lib/a.js", old_text: "return 2;", new_text: "return 3;" },
          },
        ],
        [{ name: "delete_file", args: { path: "lib/a.js" } }],
      ],
      "edit",
    );
    await send(run, "do it all");
    assert.equal(await textAt(run.at("lib/a.js")), undefined);
    assert.equal(await textAt(run.at("src/a.js")), undefined);
    const files = run.host.state().files ?? [];
    assert.deepEqual(
      files.map((file) => [
        file.display.replace(/\\/g, "/"),
        file.deleted,
        file.movedFrom?.replace(/\\/g, "/"),
      ]),
      [["lib/a.js", true, "src/a.js"]],
      "one file, followed through its move",
    );
    await run.session.receive({ type: "checkpoint", turn: 0, action: "rewind" });
    let back: string | undefined;
    await until(() => {
      void textAt(run.at("src/a.js")).then((text) => {
        back = text;
      });
      return back === A_TEXT;
    });
    assert.equal(await textAt(run.at("src/a.js")), A_TEXT);
    assert.equal(await textAt(run.at("lib/a.js")), undefined);
  });
});
