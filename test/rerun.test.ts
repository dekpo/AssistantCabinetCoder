/**
 * Lot R4 (D-149, step 2): the three first fixes for the 8 GB models, each behind its own switch.
 * 1. The one-command fact names `2>&1`. 2. A command a tool does (`ls`, `cat`, `grep`, `find`,
 * `mkdir`, `touch`) gets one more fact naming the tool. 3. The same command asked again with no
 * file changed since is given its earlier result, not asked and not run. First the pure texts and
 * the pure reading of the answer's steps, then the panel with a scripted model and a played
 * terminal: the switches off and on, what changes a file, what never counts, and the log.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import type { ChatResult, streamChat } from "../src/chat";
import {
  REJECTED_COMMAND_RESULT,
  REJECTED_FACT_TEXTS,
  REJECTED_NAMED_TEXTS,
  RUN_COMMAND,
  judgeCommand,
  rejectedCommandResult,
  shellToolOf,
  type CommandEnd,
  type CommandRunner,
  type RunningCommand,
} from "../src/commands";
import {
  RERUN_LEAD,
  earlierRun,
  rerunResult,
  type ChatBody,
  type ToolRound,
  type ToolStep,
} from "../src/conversation";
import { formatCallLine, type CallRecord } from "../src/log";
import { TOOL_NOTES } from "../src/messages";
import type { HostMessage, ViewState } from "../src/protocol";
import {
  ChatSession,
  RERUN_COMMANDS,
  REJECTED_NAMED,
  type SessionHost,
  type SessionOptions,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import type { EditDecision } from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { startStub, type Stub } from "./stub-gateway/stub";
import { readText } from "./support/repo";

const FOLDER = "/work/project";

function namedResult(command: string, named: boolean): string {
  const judged = judgeCommand(command, {
    mode: "edit",
    allowList: [],
    roots: [FOLDER],
    posixShell: true,
  });
  assert.equal(judged.verdict, "ask", command);
  return rejectedCommandResult(command, {
    folder: FOLDER,
    reasons: judged.verdict === "ask" ? judged.reasons : [],
    named,
  });
}

describe("the facts that name a symbol and a tool", () => {
  it("names 2>&1 in the one-command fact, whatever the command", () => {
    for (const command of ["npm test 2>&1", "npm test | head", "cd x && npm test", "a; b"]) {
      const result = namedResult(command, true);
      assert.ok(result.includes(REJECTED_NAMED_TEXTS.plain), command);
      assert.ok(!result.includes(REJECTED_FACT_TEXTS.plain), command);
    }
    assert.match(REJECTED_NAMED_TEXTS.plain, /\|, >, 2>&1, ; or &&/);
  });

  it("keeps the R3 text word for word when the switch is off", () => {
    const result = namedResult("npm test 2>&1", false);
    assert.ok(result.includes(REJECTED_FACT_TEXTS.plain));
    assert.ok(!result.includes("2>&1."));
    assert.equal(namedResult("ls", false), REJECTED_COMMAND_RESULT);
  });

  it("names the tool that does what ls, cat, grep, find, mkdir and touch do", () => {
    const expected: [string, string][] = [
      ["ls", "list_files"],
      ["ls -la src", "list_files"],
      ["dir", "list_files"],
      ["cat README.md", "read_file"],
      ["head -n 20 a.py", "read_file"],
      ["tail -5 log.txt", "read_file"],
      ["type notes.txt", "read_file"],
      ["grep -rn foo src", "search_text"],
      ["rg foo", "search_text"],
      ["findstr foo a.txt", "search_text"],
      ["find . -name '*.py'", "find_files"],
      ["mkdir -p tests", "mkdir"],
      ["touch tests/__init__.py", "touch"],
      ["cd /testbed && ls", "list_files"],
      ["ls | head", "list_files"],
    ];
    for (const [command, tool] of expected) {
      assert.equal(shellToolOf(command), tool, command);
    }
    assert.ok(namedResult("ls", true).includes(REJECTED_NAMED_TEXTS.list_files));
    assert.ok(namedResult("cat a.txt", true).includes(REJECTED_NAMED_TEXTS.read_file));
    assert.ok(namedResult("grep x y", true).includes(REJECTED_NAMED_TEXTS.search_text));
    assert.ok(namedResult("find . -name x", true).includes(REJECTED_NAMED_TEXTS.find_files));
    assert.ok(namedResult("mkdir -p tests", true).includes(REJECTED_NAMED_TEXTS.mkdir));
    assert.ok(namedResult("touch a.txt", true).includes(REJECTED_NAMED_TEXTS.touch));
  });

  it("names no tool for a command no tool does, nor when the switch is off", () => {
    for (const command of [
      "npm test",
      "node -e 1",
      "python -m unittest",
      "cd /testbed && pytest",
    ]) {
      assert.equal(shellToolOf(command), undefined, command);
    }
    assert.equal(shellToolOf("npm test | head"), undefined, "the first program decides");
    assert.equal(namedResult("node -e 1", true), REJECTED_COMMAND_RESULT);
    assert.ok(!namedResult("ls", false).includes("list_files"));
  });

  it("states what the panel knows and never a reason or a wish of the user", () => {
    const texts = Object.values(REJECTED_NAMED_TEXTS).join("\n");
    // eslint-disable-next-line no-control-regex
    assert.equal(/[^\x00-\x7f]/.test(texts), false, "plain English characters");
    for (const word of [
      "because",
      "probably",
      "prefer",
      "wish",
      "want",
      "maybe",
      "afraid",
      "unsafe",
    ]) {
      assert.equal(new RegExp(`\\b${word}\\b`, "i").test(texts), false, word);
    }
    // Each tool a fact names is a tool the panel has.
    const tools = readText("src/tools.ts");
    for (const name of ["list_files", "read_file", "search_text", "find_files", "propose_edit"]) {
      assert.ok(tools.includes(`"${name}"`) || tools.includes(`${name}`), name);
    }
  });
});

// The pure reading of an answer's steps.

let id = 0;
function commandStep(command: string, state: ToolStep["command"], result = "output"): ToolStep {
  id += 1;
  return {
    id: `c${id}`,
    name: RUN_COMMAND,
    arguments: JSON.stringify({ command }),
    result,
    status: state === "failed" ? "failed" : "done",
    ...(state === undefined ? {} : { command: state }),
  };
}
function editStep(status: ToolStep["status"] = "accepted"): ToolStep {
  id += 1;
  return {
    id: `e${id}`,
    name: "propose_edit",
    arguments: JSON.stringify({ path: "a.txt", old_text: "", new_text: "x" }),
    result: "ok",
    status,
  };
}
function readStep(): ToolStep {
  id += 1;
  return {
    id: `r${id}`,
    name: "read_file",
    arguments: '{"path":"a.txt"}',
    result: "x",
    status: "done",
  };
}
function rounds(...steps: ToolStep[]): ToolRound[] {
  return steps.map((step) => ({ text: "", calls: [step] }));
}

describe("the earlier run of a command", () => {
  it("is the last run of the same spelling, nothing changed since", () => {
    const first = commandStep("npm test", "failed", "1 failing");
    assert.equal(earlierRun(rounds(first), "npm test"), first);
    assert.equal(
      earlierRun(rounds(first, readStep()), "npm  test "),
      first,
      "one spelling of spaces",
    );
    const passed = commandStep("npm test", "passed", "all pass");
    assert.equal(earlierRun(rounds(first, readStep(), passed), "npm test"), passed);
  });

  it("is gone after an edit, a creation, a deletion or a move was accepted", () => {
    const first = commandStep("npm test", "passed");
    assert.equal(earlierRun(rounds(first, editStep()), "npm test"), undefined);
    // An edit the user rejected, or that failed, changed nothing.
    assert.equal(earlierRun(rounds(first, editStep("rejected")), "npm test"), first);
    assert.equal(earlierRun(rounds(first, editStep("failed")), "npm test"), first);
    // A file tool's accepted step is read like an edit's.
    const moved: ToolStep = {
      ...editStep(),
      name: "move_file",
      arguments: '{"from":"a","to":"b"}',
    };
    assert.equal(earlierRun(rounds(first, moved), "npm test"), undefined);
  });

  it("is gone after another command ran, which may have changed a file", () => {
    const first = commandStep("npm test", "passed");
    assert.equal(
      earlierRun(rounds(first, commandStep("npm install", "passed")), "npm test"),
      undefined,
    );
    // A command that did not run (rejected: no state) changed nothing.
    const rejected: ToolStep = { ...commandStep("ls", undefined), status: "rejected" };
    assert.equal(earlierRun(rounds(first, rejected), "npm test"), first);
  });

  it("never reuses a command that did not end, ran in the background or was stopped", () => {
    for (const state of ["running", "background", "stopped", "still_running", "unknown"] as const) {
      assert.equal(
        earlierRun(rounds(commandStep("npm test", state)), "npm test"),
        undefined,
        state,
      );
    }
  });

  it("never reuses another command, and an earlier answer's run is not in the steps given", () => {
    assert.equal(earlierRun(rounds(commandStep("npm test", "passed")), "npm run build"), undefined);
    assert.equal(earlierRun([], "npm test"), undefined);
  });

  it("gives the result after one line that says why", () => {
    const first = commandStep("npm test", "failed", "Exit code 1\n1 failing");
    const result = rerunResult(first);
    assert.equal(result, `${RERUN_LEAD}\nExit code 1\n1 failing`);
    // eslint-disable-next-line no-control-regex
    assert.equal(/[^\x00-\x7f]/.test(RERUN_LEAD), false);
    assert.equal(/\b(because you|you rejected|you wanted)\b/i.test(RERUN_LEAD), false);
  });
});

// The panel, with a scripted model and a played terminal.

let parent: string;
let stub: Stub;
const stores: FileStore[] = [];
const sessions: ChatSession[] = [];

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-rerun-")));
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

class Terminal implements CommandRunner {
  readonly starts: string[] = [];
  constructor(private readonly code: number | (() => number) = 0) {}
  available(): boolean {
    return true;
  }
  posixShell(): boolean {
    return true;
  }
  start(line: string): Promise<RunningCommand | undefined> {
    this.starts.push(line);
    const code = typeof this.code === "function" ? this.code() : this.code;
    const end: CommandEnd = { kind: "exit", code };
    return Promise.resolve({ ended: Promise.resolve(end), stop: () => Promise.resolve(true) });
  }
}

class Project implements SessionWorkspace {
  readonly fs = nodeWorkspaceFs;
  constructor(
    readonly root: string,
    readonly commands: CommandRunner,
  ) {}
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
  applyProposal(): Promise<EditDecision> {
    return Promise.resolve("applied");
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
  state(): ViewState {
    const last = this.posted.filter((message) => message.type === "state").pop();
    assert.ok(last !== undefined && last.type === "state");
    return last.state;
  }
}

/** One scripted call: a command, or the edit that creates `a.txt`. */
type Call = { command: string } | { edit: string };

/** A model that makes the calls of each step in turn, then says it is done. */
function script(steps: Call[][], bodies: ChatBody[]): NonNullable<SessionOptions["send"]> {
  let at = 0;
  return ((_options, body, handlers): Promise<ChatResult> => {
    bodies.push(JSON.parse(JSON.stringify(body)) as ChatBody);
    handlers.onFirstEvent();
    const calls = steps[at];
    at += 1;
    if (calls === undefined) {
      handlers.onText("Done.");
      return Promise.resolve({ outcome: "complete", phase: "answering", durationMs: 1 });
    }
    return Promise.resolve({
      outcome: "complete",
      phase: "answering",
      durationMs: 1,
      toolCalls: calls.map((call, index) =>
        "command" in call
          ? { id: `call_${at}_${index}`, name: RUN_COMMAND, arguments: JSON.stringify(call) }
          : {
              id: `call_${at}_${index}`,
              name: "propose_edit",
              arguments: JSON.stringify({ path: call.edit, old_text: "", new_text: `x${at}\n` }),
            },
      ),
    });
  }) as typeof streamChat;
}

let counter = 0;

interface Played {
  host: Host;
  terminal: Terminal;
  bodies: ChatBody[];
  asked: string[];
}

/** Runs one message; the user clicks Run on every command card, and the card's text is kept. */
async function play(
  steps: Call[][],
  options: { rerunCommands?: boolean; rejectedNamed?: boolean; terminal?: Terminal } = {},
): Promise<Played> {
  counter += 1;
  const project = path.join(parent, `project-${counter}`);
  await fs.mkdir(project, { recursive: true });
  const store = new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  const terminal = options.terminal ?? new Terminal();
  const host = new Host(store, new Project(project, terminal));
  const bodies: ChatBody[] = [];
  const session = new ChatSession(host, {
    answerUpdateMs: 5,
    saveEveryMs: 20,
    send: script(steps, bodies),
    ...(options.rerunCommands === undefined ? {} : { rerunCommands: options.rerunCommands }),
    ...(options.rejectedNamed === undefined ? {} : { rejectedNamed: options.rejectedNamed }),
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model: "cabinet-chat" });
  await session.receive({ type: "selectMode", mode: "edit" });
  const asked: string[] = [];
  let finished = false;
  const sending = session.receive({ type: "send", text: "work" }).finally(() => {
    finished = true;
  });
  const started = Date.now();
  const clicked = new Set<number>();
  while (!finished) {
    if (Date.now() - started > 8000) {
      throw new Error("timed out");
    }
    const last = host.posted.filter((message) => message.type === "state").pop();
    if (last?.type === "state") {
      const turn = last.state.turns.at(-1);
      const calls = turn?.role === "assistant" ? (turn.steps ?? []).flatMap((r) => r.calls) : [];
      const card = calls.find((call) => call.command?.state === "asking")?.command;
      if (card?.ask !== undefined && !clicked.has(card.ask)) {
        clicked.add(card.ask);
        asked.push(card.text);
        await session.receive({ type: "commandRun", ask: card.ask });
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  await sending;
  return { host, terminal, bodies, asked };
}

/** The tool messages the model read, in order. */
function toolResults(bodies: ChatBody[]): string[] {
  const last = bodies.at(-1);
  assert.ok(last !== undefined);
  return last.messages
    .filter((message) => message.role === "tool")
    .map((message) => (typeof message.content === "string" ? message.content : ""));
}

describe("the panel's command asked again", () => {
  it("is off for a session built without the option: every command is asked and run", async () => {
    assert.equal(RERUN_COMMANDS, false);
    assert.equal(REJECTED_NAMED, false);
    const played = await play([[{ command: "npm test" }], [{ command: "npm test" }]]);
    assert.deepEqual(played.terminal.starts, ["npm test", "npm test"]);
    assert.deepEqual(played.asked, ["npm test", "npm test"]);
  });

  it("gives the earlier result, asks nothing and runs nothing when no file changed", async () => {
    const played = await play(
      [[{ command: "npm test" }], [{ command: "npm  test" }], [{ command: "npm test" }]],
      { rerunCommands: true },
    );
    assert.deepEqual(played.terminal.starts, ["npm test"], "run once");
    assert.deepEqual(played.asked, ["npm test"], "asked once");
    const [first, second, third] = toolResults(played.bodies);
    assert.ok(first !== undefined && second !== undefined && third !== undefined);
    assert.ok(!first.startsWith(RERUN_LEAD));
    assert.ok(second.startsWith(RERUN_LEAD), second);
    assert.ok(second.endsWith(first), "the earlier result, whole");
    // The third asking of the same spelling is given the same earlier result, not run.
    assert.ok(third.startsWith(RERUN_LEAD), third);
    assert.ok(third.endsWith(first), "the same earlier result");
  });

  it("shows the reused call as a line with its note, with no question and no outcome", async () => {
    const played = await play([[{ command: "npm test" }], [{ command: "npm test" }]], {
      rerunCommands: true,
    });
    const turn = played.host.state().turns.at(-1);
    assert.ok(turn !== undefined && turn.role === "assistant");
    const calls = (turn.steps ?? []).flatMap((round) => round.calls);
    assert.equal(calls.length, 2);
    assert.equal(calls[0]?.command?.end, "passed", "the first run has its card and its end");
    // The call's line shows the command as one that did not start does: ended, no buttons, no end.
    assert.equal(calls[1]?.command?.state, "ended");
    assert.equal(calls[1]?.command?.ask, undefined);
    assert.equal(calls[1]?.command?.end, undefined);
    assert.equal(calls[1]?.status, "done");
    assert.equal(calls[1]?.note, TOOL_NOTES.notRunAgain);
  });

  it("runs the command again once a file was edited or created, or another command ran", async () => {
    const edited = await play(
      [[{ command: "npm test" }], [{ edit: "a.txt" }], [{ command: "npm test" }]],
      { rerunCommands: true },
    );
    assert.deepEqual(edited.terminal.starts, ["npm test", "npm test"]);
    const other = await play(
      [[{ command: "npm test" }], [{ command: "npm install" }], [{ command: "npm test" }]],
      { rerunCommands: true },
    );
    assert.deepEqual(other.terminal.starts, ["npm test", "npm install", "npm test"]);
  });

  it("gives a failed run's result as it was, and the tool step is failed too", async () => {
    const played = await play([[{ command: "npm test" }], [{ command: "npm test" }]], {
      rerunCommands: true,
      terminal: new Terminal(1),
    });
    assert.deepEqual(played.terminal.starts, ["npm test"]);
    const turn = played.host.state().turns.at(-1);
    assert.ok(turn !== undefined && turn.role === "assistant");
    const calls = (turn.steps ?? []).flatMap((round) => round.calls);
    assert.equal(calls[0]?.status, "failed");
    assert.equal(calls[1]?.status, "failed");
    const results = toolResults(played.bodies);
    assert.ok(results[1]?.startsWith(RERUN_LEAD));
  });

  it("logs one count and no command", async () => {
    const played = await play([[{ command: "npm test" }], [{ command: "npm test" }]], {
      rerunCommands: true,
    });
    const lines = played.host.logs.map((record) => formatCallLine(record, new Date(0)));
    assert.equal(lines.filter((line) => /\brerun=1\b/.test(line)).length, 1);
    const text = lines.join("\n");
    assert.equal(text.includes("npm test"), false);
    assert.equal(text.includes(RERUN_LEAD), false);
  });

  it("is on in the panel and in the bench, which plays the panel", () => {
    for (const file of ["src/panel.ts", "test/bench/context-bench.ts"]) {
      const text = readText(file);
      assert.match(text, /\brerunCommands: true,/, file);
      assert.match(text, /\brejectedNamed: true,/, file);
    }
  });
});
