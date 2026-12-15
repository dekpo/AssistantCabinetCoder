/**
 * The tools of Lot P2c as the model sees them: the arguments of `find_files`, `outline`,
 * `find_symbol` and the finer `search_text`, the texts of their results, the log's `via=`, the
 * neutrality of every new text the model reads, and a run of the panel's loop against the stub's
 * `agent-navigate` scenario with a language service played by the test.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { formatCallLine, type CallRecord } from "../src/log";
import { AGENT_PANEL, TOOL_NOTES } from "../src/messages";
import type { LanguageService } from "../src/navigation";
import type { HostMessage, ViewState } from "../src/protocol";
import {
  ChatSession,
  type SessionHost,
  type SessionResolution,
  type SessionWorkspace,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import {
  MAX_OUTLINE_ENTRIES,
  TOOL_DEFINITIONS,
  parseToolCall,
  runToolCall,
  targetOf,
  type ToolDeps,
} from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { readText } from "./support/repo";
import { startStub, type Stub } from "./stub-gateway/stub";

let parent: string;
let root: string;

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-navtools-")));
  root = path.join(parent, "project");
  await fs.mkdir(path.join(root, "src"), { recursive: true });
  await fs.writeFile(
    path.join(root, "src", "main.py"),
    "def add(a, b):\n    return a + b\n\n\nprint(add(1, 2))\n",
  );
  await fs.writeFile(path.join(root, "src", "other.py"), "from main import add\nadd(3, 4)\n");
  await fs.writeFile(
    path.join(root, "src", "many.py"),
    Array.from(
      { length: MAX_OUTLINE_ENTRIES + 20 },
      (_, index) => `def f${index}():\n    pass\n`,
    ).join(""),
  );
});

after(async () => {
  await fs.rm(parent, { recursive: true, force: true });
});

function deps(extra: Partial<ToolDeps> = {}): ToolDeps {
  return {
    fs: nodeWorkspaceFs,
    roots: [root],
    proposeEdit: () => Promise.resolve("rejected"),
    ...extra,
  };
}

describe("the arguments of the new tools", () => {
  it("are accepted in the shapes a small model sends", () => {
    assert.deepEqual(parseToolCall("find_files", '{"pattern":"*.py"}'), {
      ok: true,
      request: { tool: "find_files", pattern: "*.py", path: "" },
    });
    assert.deepEqual(parseToolCall("outline", '{"path":"src/main.py"}'), {
      ok: true,
      request: { tool: "outline", path: "src/main.py" },
    });
    assert.deepEqual(parseToolCall("find_symbol", '{"name":"add","references":"true"}'), {
      ok: true,
      request: { tool: "find_symbol", name: "add", references: true },
    });
    assert.deepEqual(
      parseToolCall(
        "search_text",
        '{"query":"a+","regex":true,"files_only":"false","context":"0","file_pattern":"*.py","page":"2"}',
      ),
      {
        ok: true,
        request: {
          tool: "search_text",
          query: "a+",
          path: "",
          options: { regex: true, filesOnly: false, context: 0, filePattern: "*.py", page: 2 },
        },
      },
    );
  });

  it("are refused, with a reason the model can act on, when malformed", () => {
    for (const [name, args] of [
      ["find_files", "{}"],
      ["find_files", JSON.stringify({ pattern: "x".repeat(201) })],
      ["outline", '{"path":""}'],
      ["find_symbol", '{"name":"  "}'],
      ["find_symbol", '{"name":"add","references":"yes"}'],
      ["search_text", '{"query":"a","regex":"maybe"}'],
      ["search_text", '{"query":"a","context":6}'],
      ["search_text", '{"query":"a","page":101}'],
      ["search_text", '{"query":"a","page":0}'],
      ["search_text", '{"query":"a","file_pattern":5}'],
    ]) {
      const parsed = parseToolCall(name as string, args as string);
      assert.ok(!parsed.ok, `${name} ${args}`);
      assert.equal(parsed.reason, "invalid_arguments");
      assert.match(parsed.result, /^Error: invalid arguments: /);
    }
  });

  it("show their pattern, path or name on the tool line", () => {
    assert.equal(targetOf("find_files", '{"pattern":"src/**/*.ts"}'), "src/**/*.ts");
    assert.equal(targetOf("outline", '{"path":"src/main.py"}'), "src/main.py");
    assert.equal(targetOf("find_symbol", '{"name":"add"}'), "add");
  });
});

describe("the results of the new tools", () => {
  it("find_files lists the paths, or says nothing matched and why", async () => {
    const found = await runToolCall("find_files", '{"pattern":"*.py"}', deps());
    assert.equal(
      found.result,
      "3 files match *.py in the project:\nsrc/main.py\nsrc/many.py\nsrc/other.py",
    );
    assert.equal(found.note, TOOL_NOTES.files(3));
    const none = await runToolCall("find_files", '{"pattern":"*.rs"}', deps());
    assert.match(
      none.result,
      /^No file matches \*\.rs in the project \(files ignored by \.gitignore are skipped\)\.$/,
    );
    const bad = await runToolCall("find_files", '{"pattern":"[a-"}', deps());
    assert.equal(bad.status, "done", "an unclosed bracket is a plain character in a glob");
  });

  it("outline says where its answer came from and how to read on", async () => {
    const plain = await runToolCall("outline", '{"path":"src/main.py"}', deps());
    assert.equal(
      plain.result,
      [
        "Outline of src/main.py (5 lines, 1 definitions, found by plain text rules, which may miss some):",
        "1-2 function add",
        "[Read a part with read_file, start_line and end_line.]",
      ].join("\n"),
    );
    assert.deepEqual([plain.source, plain.note], ["text", TOOL_NOTES.definitions(1)]);
    const language: LanguageService = {
      documentSymbols: () =>
        Promise.resolve([{ name: "add", kind: 11, startLine: 0, endLine: 1, children: [] }]),
      workspaceSymbols: () => Promise.resolve(undefined),
      references: () => Promise.resolve(undefined),
    };
    const served = await runToolCall("outline", '{"path":"src/main.py"}', deps({ language }));
    assert.match(
      served.result,
      /^Outline of src\/main\.py \(5 lines, 1 definitions, from the language service\):\n1-2 function add\n/,
    );
    assert.equal(served.source, "language");
  });

  it("outline lists at most its limit and says what it left out", async () => {
    const long = await runToolCall("outline", '{"path":"src/many.py"}', deps());
    const lines = long.result.split("\n");
    assert.equal(lines.length, 1 + MAX_OUTLINE_ENTRIES + 2);
    assert.match(
      lines[lines.length - 2] ?? "",
      /^\[20 more definitions, nested or later, are not listed/,
    );
  });

  it("find_symbol gives the definitions and, on request, the uses", async () => {
    const found = await runToolCall("find_symbol", '{"name":"add","references":true}', deps());
    assert.equal(
      found.result,
      [
        "Definitions of add (found by plain text rules, which may miss some):",
        "src/main.py:1-2 function add",
        "Uses of add (4; whole-word text matches, which may include other things of the same name):",
        "src/main.py:1: def add(a, b):",
        "src/main.py:5: print(add(1, 2))",
        "src/other.py:1: from main import add",
        "src/other.py:2: add(3, 4)",
        "[Read a definition with read_file, start_line and end_line.]",
      ].join("\n"),
    );
    assert.equal(found.note, TOOL_NOTES.definitions(1));
    const missing = await runToolCall("find_symbol", '{"name":"nothing_here"}', deps());
    assert.equal(
      missing.result,
      "No definition of nothing_here was found (found by plain text rules, which may miss some). Try search_text.",
    );
  });

  it("search_text shows context once, lists files, and says when a page is not all", async () => {
    const context = await runToolCall(
      "search_text",
      '{"query":"add","context":1,"path":"src/main.py"}',
      deps(),
    );
    assert.equal(
      context.result,
      [
        "2 matching lines:",
        "src/main.py:1: def add(a, b):",
        "src/main.py-2- return a + b",
        "--",
        "src/main.py-4- ",
        "src/main.py:5: print(add(1, 2))",
      ].join("\n"),
    );
    const files = await runToolCall(
      "search_text",
      '{"query":"ad+\\\\(","regex":true,"files_only":true}',
      deps(),
    );
    assert.equal(files.result, "2 files match:\nsrc/main.py (2)\nsrc/other.py (1)");
    assert.equal(files.note, TOOL_NOTES.files(2));
    const paged = await runToolCall("search_text", '{"query":"pass","path":"src/many.py"}', deps());
    assert.match(paged.result, /^50 matching lines, not all of them: more follow:\n/);
    assert.match(
      paged.result,
      /\[More results: call search_text again with page 2, or with files_only true to list every matching file\.\]$/,
    );
  });

  it("refuse a pattern the engine cannot run, with its own reason", async () => {
    const outcome = await runToolCall("search_text", '{"query":"(a)\\\\1","regex":true}', deps());
    assert.deepEqual(
      [outcome.status, outcome.reason, outcome.note],
      ["failed", "invalid_pattern", TOOL_NOTES.reason("invalid_pattern")],
    );
    assert.match(outcome.result, /^Error: the pattern is not valid/);
  });

  it("are logged with where the answer came from, never what it was", () => {
    const record: CallRecord = {
      call: "tool",
      durationMs: 3,
      tool: "outline",
      outcome: "done",
      via: "language",
    };
    assert.equal(
      formatCallLine(record, new Date(0)),
      "1970-01-01T00:00:00.000Z call=tool ms=3 tool=outline outcome=done via=language",
    );
    assert.equal(
      formatCallLine({ ...record, via: "src/secret.py" }, new Date(0)),
      "1970-01-01T00:00:00.000Z call=tool ms=3 tool=outline outcome=done",
    );
  });
});

describe("neutrality guard of the new texts the model reads", () => {
  const FORBIDDEN =
    /cabinet|lawyer|attorney|avocat|legal|law firm|notary|doctor|medical|patient|client file|accountant|bank|company|firm|office|employee|assistant cabinet/i;

  it("holds in the definitions and in the modules that name kinds and sources", () => {
    assert.equal(FORBIDDEN.test(JSON.stringify(TOOL_DEFINITIONS)), false);
    for (const file of ["src/navigation.ts", "src/globs.ts", "src/patterns.ts"]) {
      const source = readText(file)
        .split("\n")
        .filter((line) => !/^\s*(\*|\/\/|\/\*\*)/.test(line))
        .join("\n");
      assert.equal(FORBIDDEN.test(source), false, file);
    }
  });
});

describe("the panel's loop with the new tools", () => {
  let stub: Stub;
  const stores: FileStore[] = [];

  before(async () => {
    stub = await startStub();
  });

  after(async () => {
    await Promise.all(stores.map((store) => store.idle()));
    await stub.close();
    closeAgents();
  });

  it("runs them, passes the language service, shows their lines and logs their source", async () => {
    const asked: string[] = [];
    const language: LanguageService = {
      documentSymbols: (absolute) => {
        asked.push(`symbols ${path.relative(root, absolute).split(path.sep).join("/")}`);
        return Promise.resolve([{ name: "add", kind: 11, startLine: 0, endLine: 1, children: [] }]);
      },
      workspaceSymbols: (query) => {
        asked.push(`workspace ${query}`);
        return Promise.resolve([]);
      },
      references: () => Promise.resolve(undefined),
    };
    const workspace: SessionWorkspace = {
      availability: () => "on",
      roots: () => [root],
      fs: nodeWorkspaceFs,
      language,
      showProposal: () => Promise.resolve(),
      closeProposal: () => Promise.resolve(),
      applyProposal: () => Promise.resolve("not_applied"),
    };
    const store = new FileStore(path.join(parent, "store"));
    stores.push(store);
    const posted: HostMessage[] = [];
    const logs: CallRecord[] = [];
    let now = 1_700_000_000_000;
    const host: SessionHost = {
      resolve: (): Promise<SessionResolution> =>
        Promise.resolve({ ok: true, options: { baseUrl: stub.url, timeoutSeconds: 10 } }),
      store: store as ConversationStore,
      post: (message) => posted.push(message),
      confirmDelete: () => Promise.resolve(true),
      log: (record) => logs.push(record),
      preferredModel: () => undefined,
      rememberModel: () => undefined,
      newId: (time) => newConversationId(time),
      clock: () => (now += 1),
      workspace,
    };
    const session = new ChatSession(host, { answerUpdateMs: 5, saveEveryMs: 20 });
    await session.receive({ type: "ready" });
    await session.receive({ type: "selectModel", model: "cabinet-chat" });
    await session.receive({ type: "send", text: "[stub:agent-navigate:src/main.py] find add" });
    await session.flush();
    const states = posted.filter((message) => message.type === "state");
    const last = states[states.length - 1];
    assert.ok(last !== undefined && last.type === "state");
    const state: ViewState = last.state;
    const answer = state.turns[1];
    assert.ok(answer !== undefined && answer.role === "assistant");
    assert.deepEqual(
      (answer.steps ?? [])
        .flatMap((round) => round.calls)
        .map((call) => [call.icon, call.label, call.target, call.status]),
      [
        ["search", AGENT_PANEL.toolFind, "*.py", "done"],
        ["list", AGENT_PANEL.toolOutline, "src/main.py", "done"],
        ["search", AGENT_PANEL.toolSymbol, "add", "done"],
        ["search", AGENT_PANEL.toolSearch, "ad+\\(", "done"],
      ],
    );
    assert.deepEqual(asked, ["symbols src/main.py", "workspace add"]);
    const lines = logs
      .filter((record) => record.call === "tool")
      .map((record) => formatCallLine(record, new Date(0)).replace(/ ms=\d+/, ""));
    assert.deepEqual(lines, [
      "1970-01-01T00:00:00.000Z call=tool tool=find_files outcome=done",
      "1970-01-01T00:00:00.000Z call=tool tool=outline outcome=done via=language",
      "1970-01-01T00:00:00.000Z call=tool tool=find_symbol outcome=done via=text",
      "1970-01-01T00:00:00.000Z call=tool tool=search_text outcome=done",
    ]);
    const chats = logs.filter((record) => record.call === "chat");
    assert.ok(chats.every((record) => !JSON.stringify(record).includes("main.py")));
  });
});
