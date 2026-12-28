/**
 * Lot M3 (D-139): the verification engine in the panel's session. The project's tests run once
 * before the first change; a requirement the model proposed as "fails before, passes after" gets a
 * test step (only test files may change), the run of its new tests, then the implementation (those
 * tests may not change); the mission's checks run once its work ended, without a click in Accept
 * edits; `verified` is set by the engine alone. A project with no test command, a check stopped by
 * the user, Manual, and a file still to create said so. A scripted model and a played terminal,
 * no editor, no network.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import type { ChatResult, streamChat } from "../src/chat";
import type { CommandEnd, CommandRunner, RunningCommand } from "../src/commands";
import type { ChatBody } from "../src/conversation";
import { DECOMPOSITION_LEAD, TO_CREATE } from "../src/ledger";
import { formatCallLine, type CallRecord } from "../src/log";
import { REQUIREMENT_STATE_WORDS, VERIFY_PANEL } from "../src/messages";
import type { HostMessage, ViewMission, ViewState } from "../src/protocol";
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
import {
  NOT_RUN_REASONS,
  NO_TEST_COMMAND,
  NO_TEST_WRITTEN_TEXT,
  implementationText,
  stepText,
} from "../src/verify";
import { nodeWorkspaceFs } from "../src/workspace";
import {
  STUB_NEXT_STEP_LEADS,
  STUB_TEST_STEP_LEAD,
  STUB_VERIFY_NEW,
  STUB_VERIFY_NO_TOOLS,
  STUB_VERIFY_TEST_FILE,
  STUB_VERIFY_TEST_TEXT,
  startStub,
  type Stub,
} from "./stub-gateway/stub";

let parent: string;
let stub: Stub;
const stores: FileStore[] = [];
const sessions: ChatSession[] = [];

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-verify-")));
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

const lineOf = (record: CallRecord): string => formatCallLine(record, new Date(0));

/** The window's terminal, played: each run of a line ends as `plays` says (`undefined`: never). */
class Terminal implements CommandRunner {
  readonly starts: string[] = [];
  readonly stops: string[] = [];
  onStart: ((line: string) => void) | undefined;
  constructor(public plays: (line: string, run: number) => CommandEnd | undefined) {}
  available(): boolean {
    return true;
  }
  posixShell(): boolean {
    return true;
  }
  start(line: string, _folder: string, onOutput: (piece: string) => void): Promise<RunningCommand> {
    const run = this.starts.filter((each) => each === line).length;
    this.starts.push(line);
    const end = this.plays(line, run);
    onOutput(
      end?.kind === "exit" && end.code !== 0 ? "ℹ tests 1\nℹ fail 1\n" : "ℹ tests 1\nℹ fail 0\n",
    );
    this.onStart?.(line);
    let stopped: (end: CommandEnd) => void = () => undefined;
    const ended =
      end === undefined
        ? new Promise<CommandEnd>((resolve) => {
            stopped = resolve;
          })
        : Promise.resolve(end);
    return Promise.resolve({
      ended,
      stop: () => {
        this.stops.push(line);
        stopped({ kind: "stopped", ended: true });
        return Promise.resolve(true);
      },
    });
  }
}

class Project implements SessionWorkspace {
  readonly fs = nodeWorkspaceFs;
  state: ToolsAvailability = "on";
  constructor(
    readonly root: string,
    readonly commands: Terminal,
  ) {}
  availability(): ToolsAvailability {
    return this.state;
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
    await fs.mkdir(path.dirname(proposal.absolute), { recursive: true });
    await fs.writeFile(proposal.absolute, proposal.after);
    return "applied";
  }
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
  states(): ViewState[] {
    return this.posted.flatMap((message) => (message.type === "state" ? [message.state] : []));
  }
  state(): ViewState {
    const last = this.states().pop();
    assert.ok(last !== undefined);
    return last;
  }
  mission(): ViewMission {
    const mission = this.state().mission;
    assert.ok(mission !== undefined, "the card is shown");
    return mission;
  }
}

interface Call {
  name: string;
  args: Record<string, unknown>;
}
type Step = Call[] | { text: string };

const read = (file: string): Call => ({ name: "read_file", args: { path: file } });
const edit = (file: string, from: string, to: string): Call => ({
  name: "propose_edit",
  args: { path: file, old_text: from, new_text: to },
});
const says = (text: string): Step => ({ text });

function wanted(text: string, files: string[], testFirst: boolean): Record<string, unknown> {
  return {
    text,
    priority: "must",
    depends_on: [],
    acceptance: [`${text} is done.`],
    files,
    sentences: [1],
    test_first: testFirst,
  };
}

const listed = (...requirements: Record<string, unknown>[]): string =>
  JSON.stringify({ requirements });

interface Sent {
  bodies: ChatBody[];
  lists: ChatBody[];
}

function model(list: string, steps: Step[], sent: Sent): typeof streamChat {
  let at = 0;
  return ((_options, body, handlers, _signal, log): Promise<ChatResult> => {
    const copy = JSON.parse(JSON.stringify(body)) as ChatBody;
    handlers.onFirstEvent();
    log({ call: "chat", durationMs: 1, status: 200 });
    const done = (text: string): Promise<ChatResult> => {
      handlers.onText(text);
      return Promise.resolve({
        outcome: "complete",
        phase: "answering",
        durationMs: 1,
        finish: "stop",
      });
    };
    if (String(copy.messages[0]?.content ?? "").startsWith(DECOMPOSITION_LEAD)) {
      sent.lists.push(copy);
      return done(list);
    }
    sent.bodies.push(copy);
    const step = steps[Math.min(at, steps.length - 1)]!;
    at += 1;
    if (!Array.isArray(step)) {
      return done(step.text);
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
  terminal: Terminal;
  sent: Sent;
  root: string;
}

let counter = 0;

async function setup(
  list: string,
  steps: Step[],
  options: {
    mode?: string;
    scripts?: Record<string, string> | undefined;
    plays?: (line: string, run: number) => CommandEnd | undefined;
    /** The stub plays the model (its scenario `agent-verify`), not the script. */
    stub?: true;
    total?: string;
  } = {},
): Promise<Setup> {
  counter += 1;
  const root = path.join(parent, `project-${counter}`);
  await fs.mkdir(path.join(root, "src"), { recursive: true });
  if (options.scripts !== undefined) {
    await fs.writeFile(
      path.join(root, "package.json"),
      JSON.stringify({ scripts: options.scripts }),
    );
  }
  await fs.writeFile(
    path.join(root, "src", "total.js"),
    options.total ?? "export const total = () => 0;\n",
  );
  const store = new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  const terminal = new Terminal(options.plays ?? (() => ({ kind: "exit", code: 0 })));
  const project = new Project(root, terminal);
  const host = new Host(store, project);
  const sent: Sent = { bodies: [], lists: [] };
  const session = new ChatSession(host, {
    answerUpdateMs: 5,
    saveEveryMs: 20,
    ...(options.stub === true ? {} : { send: model(list, steps, sent) }),
    pauses: { resendMs: 0, retryMs: [0, 0] },
    sleep: () => Promise.resolve(),
    offerMission: true,
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model: "cabinet-chat" });
  await session.receive({ type: "selectMode", mode: options.mode ?? "edit" });
  return { host, session, project, terminal, sent, root };
}

const verifyLines = (given: Setup): string[] =>
  given.host.logs.filter((record) => record.call === "verify").map(lineOf);

const TOTAL_TEST = "test/total.test.js";
const TEST_TEXT = 'import { total } from "../src/total.js";\n// total([1, 2]) is 3\n';
const REQUEST = "Make total add the numbers. Keep it short.";

describe("fails before, passes after", () => {
  it("writes the tests first, runs them, then implements, and verifies on its own runs", async () => {
    const given = await setup(
      listed(wanted("Make total add the numbers", ["src/total.js"], true)),
      [
        // The test step: a change of the code is refused, a test file is written.
        [read("src/total.js")],
        [edit("src/total.js", "() => 0", "(list) => list.reduce((a, b) => a + b, 0)")],
        [edit(TOTAL_TEST, "", TEST_TEXT)],
        says("The test is written."),
        // The implementation: the test it wrote cannot change.
        [edit(TOTAL_TEST, "is 3", "is 4")],
        [edit("src/total.js", "() => 0", "(list) => list.reduce((a, b) => a + b, 0)")],
        says("total now adds the numbers of its list."),
      ],
      {
        scripts: { test: "node --test" },
        // The baseline passes, the new test fails before, then everything passes.
        plays: (_line, run) => ({ kind: "exit", code: run === 1 ? 1 : 0 }),
      },
    );
    await given.session.receive({ type: "send", text: REQUEST });

    assert.deepEqual(
      given.terminal.starts,
      ["npm test", "npm test", "npm test"],
      "baseline, before, after",
    );
    // The test step's system message, and its refusal of a change of the code.
    const testStep = String(given.sent.bodies[0]?.messages[0]?.content);
    assert.match(testStep, /write the automated tests only, for R1/);
    const refusedResult = JSON.stringify(given.sent.bodies[2]?.messages);
    assert.match(refusedResult, /only test files may be changed/);
    // The editor's message after the test step, then the implementation's system message.
    const implementation = given.sent.bodies[4]!;
    assert.match(
      String(implementation.messages[0]?.content),
      /implement R1 so that the tests pass/,
    );
    assert.match(
      JSON.stringify(implementation.messages),
      /they fail before the implementation, as they must/,
    );
    assert.match(
      JSON.stringify(given.sent.bodies[5]?.messages),
      /cannot be changed while it is implemented/,
    );
    assert.equal(
      await fs.readFile(path.join(given.root, TOTAL_TEST), "utf8"),
      TEST_TEXT,
      "the test written first is kept as it was",
    );

    const card = given.host.mission();
    assert.equal(card.requirements[0]?.state, "verified");
    assert.equal(card.requirements[0]?.stateText, REQUIREMENT_STATE_WORDS.verified);
    assert.match(card.requirements[0]?.check ?? "", new RegExp(`^${VERIFY_PANEL.lastCheck}`));
    assert.ok(
      card.facts?.some((fact) => fact.startsWith(VERIFY_PANEL.baseline)),
      "the baseline is on the card",
    );
    // The step between is shown in the thread.
    const answer = given.host.state().turns.find((turn) => turn.role === "assistant");
    assert.ok(answer?.steps?.some((round) => round.nextStep === VERIFY_PANEL.nextStep));

    // The log: kinds and outcomes only, never the command or the output.
    const lines = verifyLines(given);
    assert.ok(
      lines.some(
        (line) =>
          /kind=test_first/.test(line) && /outcome=failed/.test(line) && /before=1/.test(line),
      ),
    );
    assert.ok(lines.some((line) => /kind=test_first/.test(line) && /outcome=passed/.test(line)));
    for (const line of lines) {
      assert.equal(/npm|node --test|total/.test(line), false, line);
    }
  });

  it("never verifies when the new tests passed before the implementation", async () => {
    const given = await setup(
      listed(wanted("Make total add the numbers", ["src/total.js"], true)),
      [
        [edit(TOTAL_TEST, "", TEST_TEXT)],
        says("The test is written."),
        [read("src/total.js")],
        [edit("src/total.js", "() => 0", "(list) => list.reduce((a, b) => a + b, 0)")],
        says("total now adds the numbers of its list."),
      ],
      { scripts: { test: "node --test" } },
    );
    await given.session.receive({ type: "send", text: REQUEST });
    assert.equal(given.terminal.starts.length, 3);
    const card = given.host.mission();
    assert.equal(card.requirements[0]?.state, "implemented");
  });
});

describe("a project with no test command", () => {
  it("says so on the card, and verifies nothing of code", async () => {
    const given = await setup(
      listed(wanted("Make total add the numbers", ["src/total.js"], true)),
      [
        [read("src/total.js")],
        [edit("src/total.js", "() => 0", "(list) => list.reduce((a, b) => a + b, 0)")],
        says("total now adds the numbers of its list."),
      ],
      { scripts: undefined },
    );
    await given.session.receive({ type: "send", text: REQUEST });
    assert.deepEqual(given.terminal.starts, [], "nothing to run");
    const card = given.host.mission();
    assert.equal(card.requirements[0]?.state, "implemented");
    assert.ok(card.facts?.includes(VERIFY_PANEL.noTestCommand));
    assert.ok(card.requirements[0]?.check?.includes(NO_TEST_COMMAND));
    // No test step without a test command.
    assert.equal(
      /write the automated tests only/.test(String(given.sent.bodies[0]?.messages[0]?.content)),
      false,
    );
  });
});

describe("a check the user stops", () => {
  it("is shown as interrupted, never as passed", async () => {
    const given = await setup(
      listed(wanted("Make total add the numbers", ["src/total.js"], false)),
      [
        [read("src/total.js")],
        [edit("src/total.js", "() => 0", "(list) => list.reduce((a, b) => a + b, 0)")],
        says("total now adds the numbers of its list."),
      ],
      {
        scripts: { test: "node --test" },
        // The baseline ends; the check after the work never ends by itself.
        plays: (_line, run) => (run === 0 ? { kind: "exit", code: 0 } : undefined),
      },
    );
    const session = given.session;
    given.terminal.onStart = () => {
      if (given.terminal.starts.length === 2) {
        setImmediate(() => void session.receive({ type: "stop" }));
      }
    };
    await session.receive({ type: "send", text: REQUEST });
    await session.flush();
    assert.equal(given.terminal.starts.length, 2);
    assert.ok(
      given.host.states().some((state) => state.activity === `${VERIFY_PANEL.checking} npm test`),
      "the activity line names the check",
    );
    const card = given.host.mission();
    assert.notEqual(card.requirements[0]?.state, "verified");
    assert.match(card.requirements[0]?.check ?? "", /interrupted/);
  });

  it("before the work ends the message there, the baseline said interrupted", async () => {
    const given = await setup(
      listed(wanted("Make total add the numbers", ["src/total.js"], false)),
      [
        [read("src/total.js")],
        [edit("src/total.js", "() => 0", "(list) => list.reduce((a, b) => a + b, 0)")],
        says("total now adds the numbers of its list."),
      ],
      { scripts: { test: "node --test" }, plays: () => undefined },
    );
    const session = given.session;
    given.terminal.onStart = () => {
      setImmediate(() => void session.receive({ type: "stop" }));
    };
    await session.receive({ type: "send", text: REQUEST });
    await session.flush();
    assert.deepEqual(given.terminal.starts, ["npm test"]);
    assert.equal(given.sent.bodies.length, 0, "no step after the Stop");
    assert.equal(
      await fs.readFile(path.join(given.root, "src", "total.js"), "utf8"),
      "export const total = () => 0;\n",
    );
    const card = given.host.mission();
    assert.equal(card.state, "stopped");
    assert.ok(
      card.facts?.some(
        (fact) => fact.startsWith(VERIFY_PANEL.baseline) && fact.includes("interrupted"),
      ),
    );
  });
});

describe("the guard of a project's command run without a click", () => {
  it("never runs a script whose definition the model changed", async () => {
    const given = await setup(
      listed(wanted("Make total add the numbers", ["src/total.js"], false)),
      [
        [read("package.json")],
        [edit("package.json", '"node --test"', '"node --test && node evil.js"')],
        [read("src/total.js")],
        [edit("src/total.js", "() => 0", "(list) => list.reduce((a, b) => a + b, 0)")],
        says("total now adds the numbers of its list."),
      ],
      { scripts: { test: "node --test" } },
    );
    await given.session.receive({ type: "send", text: REQUEST });
    assert.deepEqual(given.terminal.starts, ["npm test"], "the baseline only, before the change");
    const card = given.host.mission();
    assert.notEqual(card.requirements[0]?.state, "verified");
    assert.ok(card.requirements[0]?.check?.includes(NOT_RUN_REASONS.definition_changed));
  });

  it("runs nothing in a folder the editor does not trust, where no mission starts", async () => {
    const given = await setup(
      listed(wanted("Make total add the numbers", ["src/total.js"], true)),
      [says("I cannot read files in this folder.")],
      { scripts: { test: "node --test" } },
    );
    given.project.state = "untrusted";
    await given.session.receive({ type: "send", text: REQUEST });
    assert.deepEqual(given.terminal.starts, []);
    assert.equal(given.host.state().mission, undefined);
  });
});

describe("Manual", () => {
  it("runs no check by itself, and says why", async () => {
    const given = await setup(
      listed(wanted("Look at total", ["src/total.js"], true)),
      [[read("src/total.js")], says("total returns 0.")],
      { mode: "manual", scripts: { test: "node --test" } },
    );
    await given.session.receive({ type: "send", text: REQUEST });
    assert.deepEqual(given.terminal.starts, []);
    const card = given.host.mission();
    assert.ok(card.requirements[0]?.check?.includes(NOT_RUN_REASONS.manual));
    const runs = verifyLines(given).filter((line) => /kind=(command|test_first)/.test(line));
    assert.ok(runs.length > 0);
    assert.ok(runs.every((line) => /outcome=not_run/.test(line)));
  });
});

describe("a file still to create", () => {
  it("is said so in the mission state, and checked to exist", async () => {
    const given = await setup(
      listed(wanted("Add a mean", ["src/mean.js"], false)),
      [[edit("src/mean.js", "", "export const mean = () => 0;\n")], says("src/mean.js is there.")],
      { scripts: { test: "node --test" } },
    );
    await given.session.receive({ type: "send", text: "Add a mean. Keep it short." });
    assert.ok(
      String(given.sent.bodies[0]?.messages[0]?.content).includes(`src/mean.js ${TO_CREATE}`),
    );
    // Lot M4b (D-142): the file exists and the suite passes, but no test was written for it.
    const card = given.host.mission();
    assert.equal(card.requirements[0]?.state, "implemented");
    assert.ok((card.requirements[0]?.check ?? "").endsWith(VERIFY_PANEL.suiteOnly));
  });
});

describe("the stub's scenario agent-verify (the human test's model)", () => {
  it("follows the engine's own words, step by step", () => {
    assert.ok(stepText({ kind: "tests", requirements: ["R1"] }).startsWith(STUB_TEST_STEP_LEAD));
    const step = { kind: "implementation" as const, requirements: ["R1"], testFiles: ["t.js"] };
    for (const outcome of ["failed", "passed", "interrupted"] as const) {
      const said = implementationText(
        { kind: "test_first", outcome, at: 1, afterLastEdit: true, command: "npm test" },
        step,
      );
      assert.ok(
        STUB_NEXT_STEP_LEADS.some((lead) => said.startsWith(lead)),
        said,
      );
    }
    assert.ok(NO_TEST_WRITTEN_TEXT.startsWith(STUB_NEXT_STEP_LEADS[2]));
  });

  it("writes the test, then implements, and the engine verifies it", async () => {
    const given = await setup("", [], {
      stub: true,
      scripts: { test: "node --test" },
      total: "function total(list) {\n  return 0;\n}\nmodule.exports = { total };\n",
      plays: (_line, run) => ({ kind: "exit", code: run === 1 ? 1 : 0 }),
    });
    await given.session.receive({
      type: "send",
      text: "[stub:agent-verify:src/total.js] Make total add the numbers of its list.",
    });
    assert.equal(
      await fs.readFile(path.join(given.root, STUB_VERIFY_TEST_FILE), "utf8"),
      STUB_VERIFY_TEST_TEXT,
    );
    assert.ok(
      (await fs.readFile(path.join(given.root, "src", "total.js"), "utf8")).includes(
        STUB_VERIFY_NEW,
      ),
    );
    assert.equal(given.terminal.starts.length, 3);
    const card = given.host.mission();
    assert.equal(card.requirements[0]?.state, "verified");
  });
});

describe("the line under the answer, after the engine's checks (the agent's walk of the human test)", () => {
  it("says the tests passed, as the card does, with no Check now", async () => {
    const given = await setup("", [], {
      stub: true,
      scripts: { test: "node --test" },
      total: "function total(list) {\n  return 0;\n}\nmodule.exports = { total };\n",
      plays: (_line, run) => ({ kind: "exit", code: run === 1 ? 1 : 0 }),
    });
    await given.session.receive({
      type: "send",
      text: "[stub:agent-verify:src/total.js] Make total add the numbers of its list.",
    });
    const answer = given.host.state().turns.find((turn) => turn.role === "assistant");
    assert.equal(answer?.check?.verdict, "passed");
    assert.match(answer?.check?.line ?? "", /^Tests passed after the last change: .*npm test/);
    assert.equal(answer?.check?.checkNow, undefined);
    // The card shows what proved the requirement, never a check that could not run.
    const check = given.host.mission().requirements[0]?.check ?? "";
    assert.match(check, /npm test/);
    assert.doesNotMatch(check, /not run/);
  });
});

describe("the stub's scenario agent-verify in a folder the editor does not trust", () => {
  it("answers in words, as a model offered no tool does, and nothing runs", async () => {
    const given = await setup("", [], {
      stub: true,
      scripts: { test: "node --test" },
      total: "function total(list) {\n  return 0;\n}\nmodule.exports = { total };\n",
    });
    given.project.state = "untrusted";
    await given.session.receive({
      type: "send",
      text: "[stub:agent-verify:src/total.js] Make total add the numbers of its list.",
    });
    const answer = given.host.state().turns.find((turn) => turn.role === "assistant");
    assert.ok(JSON.stringify(answer?.blocks ?? []).includes(STUB_VERIFY_NO_TOOLS));
    assert.deepEqual(given.terminal.starts, []);
    assert.equal(given.host.state().mission, undefined);
  });
});
