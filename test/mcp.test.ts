/**
 * Lot P7j (D-115): the one module that starts a program, against `test/support/fake-mcp.ts` run by
 * Node.js itself (no shell, no network). A few real starts only (lesson 123): each test starts the
 * program once or twice.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { formatCallLine } from "../src/log";
import {
  MCP_CLIENT_NAME,
  McpConnection,
  McpFailure,
  ProgramBook,
  ProgramDesk,
  programTools,
  spawnProgram,
  type McpRecord,
  type ProgramLaunch,
} from "../src/mcp";
import {
  foreignResult,
  switched,
  toolFingerprint,
  withTicks,
  type KnownTool,
  type ProgramEntry,
} from "../src/programs";
import { readText } from "./support/repo";

const FAKE = path.join(__dirname, "support", "fake-mcp.js");

let folder: string;

before(async () => {
  folder = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-mcp-")));
});

after(async () => {
  // On Windows a folder stays held while a program stopped a moment ago still runs in it.
  await fs.rm(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
});

const launch = (flags: string[] = [], env: Record<string, string> = {}): ProgramLaunch => ({
  command: process.execPath,
  args: [FAKE, ...flags],
  cwd: folder,
  env,
});

const entry = (flags: string[] = [], env: Record<string, string> = {}): ProgramEntry => ({
  name: "fake",
  command: process.execPath,
  args: [FAKE, ...flags],
  env,
  on: true,
  tools: [],
});

const textOf = (result: unknown): string =>
  foreignResult("fake", "t", result)?.text.split("\n\n").slice(1).join("\n\n") ?? "";

describe("a program started", () => {
  it("is started without a shell, said hello to, and lists its tools over two pages", async () => {
    const connection = await McpConnection.open(launch([], { FAKE_TOKEN: "t-123" }), "9.9.9");
    try {
      const tools = await connection.listTools();
      assert.deepEqual(
        tools.map((tool) => tool.name),
        [
          "echo_text",
          "add_numbers",
          "show_picture",
          "fail_tool",
          "slow_tool",
          "long_text",
          "env_value",
          "received",
        ],
      );
      assert.equal(
        textOf(await connection.callTool("echo_text", { text: "$HOME ~ *" })),
        "$HOME ~ *",
      );
      assert.equal(textOf(await connection.callTool("add_numbers", { a: 2, b: 3 })), "5");
      // The user's value joins the editor's environment, in the first folder of the workspace.
      assert.equal(
        textOf(await connection.callTool("env_value", { name: "FAKE_TOKEN" })),
        `t-123 in ${folder}`,
      );
      assert.equal(
        textOf(await connection.callTool("received", {})),
        "initialize,notifications/initialized,tools/list,tools/list,tools/call,tools/call,tools/call,tools/call",
      );
      assert.equal(
        foreignResult("fake", "fail_tool", await connection.callTool("fail_tool", {}))?.failed,
        true,
      );
    } finally {
      connection.close();
    }
    assert.equal(connection.open, false);
  });

  it("is never given to a shell: its arguments reach it as written", () => {
    const source = readText("src/mcp.ts");
    assert.match(source, /shell: false/);
    assert.equal(/shell: true|exec\(|execSync|spawnSync|execFile/.test(source), false);
    assert.equal(MCP_CLIENT_NAME, "assistant-cabinet-coder");
  });

  it("fails as a code when it cannot start, speaks no JSON, or ends at a call", async () => {
    await assert.rejects(
      McpConnection.open({ ...launch(), command: path.join(folder, "missing-program") }, "1"),
      (error: unknown) => error instanceof McpFailure && error.end === "not_started",
    );
    await assert.rejects(
      McpConnection.open(launch(["--junk"]), "1"),
      (error: unknown) => error instanceof McpFailure && error.end === "invalid",
    );
    const crashing = await McpConnection.open(launch(["--crash"]), "1");
    await assert.rejects(
      crashing.callTool("echo_text", { text: "x" }),
      (error: unknown) => error instanceof McpFailure && error.end === "exited",
    );
    assert.equal(crashing.open, false);
  });

  it("is stopped when a request is not answered in time, and a Stop tells the program", async () => {
    // The bound holds the start too: wide enough for a start under the full suite's load.
    const silent = await McpConnection.open(launch(), "1", { requestMs: 3_000 });
    const started = Date.now();
    await assert.rejects(
      silent.callTool("slow_tool", {}),
      (error: unknown) => error instanceof McpFailure && error.end === "timeout",
    );
    assert.ok(Date.now() - started < 10_000);
    assert.equal(silent.open, false);
    const stopped = await McpConnection.open(launch(), "1");
    try {
      const controller = new AbortController();
      const call = stopped.callTool("slow_tool", {}, controller.signal);
      setTimeout(() => controller.abort(), 50);
      await assert.rejects(
        call,
        (error: unknown) => error instanceof McpFailure && error.end === "stopped",
      );
      assert.match(textOf(await stopped.callTool("received", {})), /notifications\/cancelled/);
    } finally {
      stopped.close();
    }
  });

  it("says when its tools changed, and they are read again", async () => {
    const connection = await McpConnection.open(launch(["--changed"]), "1");
    try {
      const first = await connection.listTools();
      assert.equal(connection.stale, false);
      await connection.callTool("echo_text", { text: "x" });
      await new Promise((resolve) => setTimeout(resolve, 50));
      assert.equal(connection.stale, true);
      const second = await connection.listTools();
      assert.notEqual(first[0]?.description, second[0]?.description);
      assert.equal(connection.stale, false);
    } finally {
      connection.close();
    }
  });
});

describe("the window's programs", () => {
  it("start once at the first need, stop when unused, switched off or at the window's end, and log codes only", async () => {
    const records: McpRecord[] = [];
    const desk = new ProgramDesk({
      version: "1",
      cwd: () => folder,
      log: (record) => void records.push(record),
      idleMs: 300,
    });
    const program = entry([], { FAKE_TOKEN: "SECRET-VALUE" });
    const [tools, again] = await Promise.all([desk.tools(program, 3), desk.tools(program, 3)]);
    assert.equal(tools.length, 8);
    assert.equal(again, tools);
    const result = await desk.call(program, 3, "echo_text", { text: "SECRET-ARGUMENT" });
    assert.equal(textOf(result), "SECRET-ARGUMENT");
    assert.equal(desk.isRunning("fake"), true);
    await new Promise((resolve) => setTimeout(resolve, 800));
    assert.equal(desk.isRunning("fake"), false, "stopped after its idle time");
    await desk.call(program, 3, "fail_tool", {});
    desk.stop("fake", "off");
    assert.equal(desk.isRunning("fake"), false);
    await desk.tools(program, 3);
    desk.stopAll();
    assert.deepEqual(
      records.map((record) => [record.end, record.server, record.listed]),
      [
        ["listed", 3, 8],
        ["done", 3, undefined],
        ["idle", 3, undefined],
        ["failed", 3, undefined],
        ["off", 3, undefined],
        ["listed", 3, 8],
        ["window", 3, undefined],
      ],
    );
    const lines = records
      .map((record) =>
        formatCallLine(
          {
            call: "mcp",
            server: record.server,
            programTools: record.listed,
            durationMs: record.durationMs,
            end: record.end,
          },
          new Date(0),
        ),
      )
      .join("\n");
    assert.match(lines, /call=mcp ms=\d+ server=3 tools=8 end=listed/);
    assert.equal(/SECRET|fake|echo|STDERR|node/i.test(lines), false);
  });

  it("starts a program again when its entry changed", async () => {
    const records: McpRecord[] = [];
    const desk = new ProgramDesk({
      version: "1",
      cwd: () => folder,
      log: (r) => void records.push(r),
    });
    try {
      await desk.tools(entry(), 1);
      await desk.tools(entry(["--changed"]), 1);
      assert.deepEqual(
        records.map((record) => record.end),
        ["listed", "off", "listed"],
      );
    } finally {
      desk.stopAll();
    }
  });

  it("uses the real start of the module by default", () => {
    assert.equal(typeof spawnProgram, "function");
  });
});

describe("the tools the panel is given", () => {
  it("offers what was ticked, runs it, and refuses a tool changed, gone or switched off", async () => {
    const saved: string[] = [];
    const book = new ProgramBook({
      loadProgramList: () => Promise.resolve(undefined),
      saveProgramList: (text) => {
        saved.push(text);
        return Promise.resolve();
      },
    });
    await book.load();
    const records: McpRecord[] = [];
    const desk = new ProgramDesk({
      version: "1",
      cwd: () => folder,
      log: (r) => void records.push(r),
    });
    try {
      const first = entry(["--changed"]);
      const listed = await desk.tools(first, 1);
      const ticked = withTicks([first], "fake", listed, new Set(["echo_text", "add_numbers"]));
      assert.ok(ticked !== undefined);
      const gone = { ...known("gone"), ticked: true };
      await book.save([{ ...ticked[0]!, tools: [...ticked[0]!.tools, gone] }]);
      const tools = programTools(book, desk);
      const offered = (): string[] => tools.offer().map((offer) => offer.name);
      assert.deepEqual(offered(), ["fake__echo_text", "fake__add_numbers", "fake__gone"]);
      const offer = (name: string) => tools.offer().find((each) => each.name === name)!;
      const echoOffer = offer("fake__echo_text");
      const done = await tools.call(echoOffer, { text: "hello" }, new AbortController().signal);
      assert.ok("result" in done);
      assert.equal(textOf(done.result), "hello");
      // The program now describes echo_text otherwise: not run, and no longer offered.
      const again = await tools.call(echoOffer, { text: "hello" }, new AbortController().signal);
      assert.deepEqual(again, { failure: "changed" });
      assert.deepEqual(offered(), ["fake__add_numbers", "fake__gone"]);
      assert.ok(saved.at(-1)?.includes('"changed": true'));
      const sum = await tools.call(
        offer("fake__add_numbers"),
        { a: 1, b: 2 },
        new AbortController().signal,
      );
      assert.ok("result" in sum);
      assert.equal(textOf(sum.result), "3");
      assert.deepEqual(await tools.call(offer("fake__gone"), {}, new AbortController().signal), {
        failure: "missing",
      });
      const adding = offer("fake__add_numbers");
      await book.save(switched(book.entries(), "fake", false));
      assert.deepEqual(tools.offer(), []);
      assert.deepEqual(await tools.call(adding, { a: 1, b: 2 }, new AbortController().signal), {
        failure: "off",
      });
      assert.deepEqual(
        records.map((record) => record.end),
        ["listed", "done", "listed", "changed", "done", "missing"],
      );
    } finally {
      desk.stopAll();
    }
  });
});

const known = (name: string): KnownTool => {
  const tool = { name, description: "", parameters: { type: "object" } };
  return { ...tool, fingerprint: toolFingerprint(tool), ticked: false };
};
