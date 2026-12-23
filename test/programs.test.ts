/**
 * Lot P7j (D-115): the tools of other programs as the panel knows them, without a program: the
 * user's list, the names and definitions the model reads, the fingerprints, the results, and what a
 * project may only propose.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, it } from "node:test";
import {
  EMPTY_RESULT,
  LEFT_OUT_OTHER,
  LEFT_OUT_PICTURE,
  MAX_FOREIGN_DESCRIPTION_CHARS,
  MAX_FOREIGN_RESULT_CHARS,
  MAX_FOREIGN_TOOLS,
  PROGRAM_LIST_FILE,
  checkLaunch,
  commandLine,
  cutDescription,
  foreignName,
  foreignResult,
  freeName,
  isForeignName,
  isListed,
  isProgramName,
  knownTools,
  offerOf,
  parseEnvironment,
  parseProgramList,
  parseProposals,
  parseToolPage,
  proposalDigest,
  resultLead,
  serializeProgramList,
  splitCommandLine,
  switched,
  tickedCount,
  ticksLeft,
  toolFingerprint,
  unusable,
  usableName,
  withTicks,
  without,
  type KnownTool,
  type ListedTool,
  type ProgramEntry,
} from "../src/programs";
import { FileStore } from "../src/store";
import { TOOL_NAMES } from "../src/tools";

const listed = (name: string, description = `The tool ${name}.`): ListedTool => ({
  name,
  description,
  parameters: { type: "object", properties: { text: { type: "string" } } },
});

const known = (name: string, ticked = true): KnownTool => {
  const tool = listed(name);
  return { ...tool, fingerprint: toolFingerprint(tool), ticked };
};

const entry = (name: string, tools: KnownTool[], on = true): ProgramEntry => ({
  name,
  command: "node",
  args: ["server.js"],
  env: {},
  on,
  tools,
});

describe("the names the model reads", () => {
  it("are <program>__<tool>, 64 characters at most, never one of the panel's own", () => {
    assert.equal(foreignName("tickets", "create_issue"), "tickets__create_issue");
    assert.equal(foreignName("my-db", "query"), "my-db__query");
    assert.equal(foreignName("a__b", "query"), undefined, "a program name without __");
    assert.equal(foreignName("tickets", "create issue"), undefined);
    assert.equal(foreignName("tickets", "x".repeat(60)), undefined);
    assert.equal(foreignName("", "query"), undefined);
    for (const name of TOOL_NAMES) {
      assert.equal(isForeignName(name), false, name);
    }
    assert.equal(isForeignName("tickets__create_issue"), true);
    assert.equal(isProgramName("x".repeat(31)), false);
    assert.equal(isProgramName("ok_name-2"), true);
  });

  it("are made usable from a project's own names", () => {
    assert.equal(usableName("GitHub Server"), "GitHub-Server");
    assert.equal(usableName("a__b"), "a_b");
    assert.equal(usableName("!!!"), "program");
  });
});

describe("a tool's fingerprint", () => {
  it("changes with its description or parameters, not with the order of their keys", () => {
    const tool = listed("echo_text");
    const same = {
      ...tool,
      parameters: { properties: { text: { type: "string" } }, type: "object" },
    };
    assert.equal(toolFingerprint(tool), toolFingerprint(same));
    assert.notEqual(toolFingerprint(tool), toolFingerprint({ ...tool, description: "Other." }));
    assert.notEqual(
      toolFingerprint(tool),
      toolFingerprint({ ...tool, parameters: { type: "object" } }),
    );
  });

  it("keeps a tick only while the tool is the same as when it was ticked", () => {
    const before = [known("a"), known("b"), { ...known("c"), changed: true as const }];
    const now = knownTools(
      [listed("a"), listed("b", "Changed."), listed("c"), listed("d")],
      before,
    );
    assert.deepEqual(
      now.map((tool) => [tool.name, tool.ticked]),
      [
        ["a", true],
        ["b", false],
        ["c", false],
        ["d", false],
      ],
    );
    assert.equal(now[0]?.changed, undefined);
  });
});

describe("the tools offered", () => {
  it("are the ticked, unchanged tools of the programs switched on, ten at most, in order", () => {
    const many = Array.from({ length: 12 }, (_, index) => known(`tool_${String(index)}`));
    const entries = [
      entry("off", [known("x")], false),
      entry("big", many),
      entry("small", [known("y"), known("z", false), { ...known("w"), changed: true }]),
    ];
    const offers = offerOf(entries);
    assert.equal(offers.length, MAX_FOREIGN_TOOLS);
    assert.ok(offers.every((offer) => offer.program === "big" && offer.place === 2));
    const two = offerOf([entries[0] as ProgramEntry, entries[2] as ProgramEntry]);
    assert.deepEqual(
      two.map((offer) => offer.name),
      ["small__y"],
    );
    assert.equal(two[0]?.place, 2);
    assert.equal(two[0]?.definition.function.name, "small__y");
    assert.equal(two[0]?.fingerprint, known("y").fingerprint);
    assert.equal(tickedCount(entries), 1 + 12 + 2);
  });

  it("cut a description at 500 characters, and never offer a tool too large to send", () => {
    const long = "word ".repeat(400);
    assert.equal(cutDescription(long).length, MAX_FOREIGN_DESCRIPTION_CHARS);
    assert.ok(cutDescription(long).endsWith("..."));
    assert.equal(cutDescription("  two\n lines "), "two lines");
    const huge: ListedTool = {
      name: "huge",
      description: "",
      parameters: { type: "object", description: "x".repeat(9000) },
    };
    assert.equal(unusable("p", huge), "parameters");
    assert.equal(unusable("p", listed("bad name")), "name");
    assert.equal(
      offerOf([entry("p", [{ ...huge, fingerprint: toolFingerprint(huge), ticked: true }])]).length,
      0,
    );
  });
});

describe("the user's list", () => {
  it("is read back as written, and a newer or other file is never guessed", () => {
    const entries = [
      { ...entry("tickets", [known("create_issue"), { ...known("old"), changed: true as const }]) },
      { ...entry("db", [], false), env: { TOKEN: "abc" }, args: ["--root", "C:/data dir"] },
    ];
    const text = serializeProgramList(entries);
    assert.deepEqual(parseProgramList(text), { entries, dropped: 0 });
    assert.equal(parseProgramList(text.replace('"format": 1', '"format": 2')), undefined);
    assert.equal(parseProgramList("[]"), undefined);
    assert.equal(parseProgramList("not json"), undefined);
  });

  it("drops a malformed entry, a repeated name and an address, and counts them", () => {
    const good = JSON.parse(serializeProgramList([entry("one", [])])) as {
      programs: Record<string, unknown>[];
    };
    const first = good.programs[0] as Record<string, unknown>;
    const text = JSON.stringify({
      format: 1,
      programs: [
        first,
        first,
        { ...first, name: "two", command: "https://example.org/mcp" },
        { ...first, name: "three", env: { "BAD NAME": "x" } },
        { ...first, name: "fo__ur" },
      ],
    });
    assert.deepEqual(parseProgramList(text), { entries: [entry("one", [])], dropped: 4 });
  });

  it("is written by the store, in its own folder, and read back", async () => {
    const folder = await fs.mkdtemp(path.join(os.tmpdir(), "acc-programs-"));
    try {
      const store = new FileStore(folder);
      assert.equal(await store.loadProgramList(), undefined);
      const text = serializeProgramList([entry("tickets", [known("a")])]);
      await store.saveProgramList(text);
      assert.equal(await store.loadProgramList(), text);
      assert.deepEqual(await fs.readdir(folder), [PROGRAM_LIST_FILE]);
    } finally {
      await fs.rm(folder, { recursive: true, force: true });
    }
  });
});

describe("a command the user adds", () => {
  it("is split into words without expanding anything, and shown back whole", () => {
    assert.deepEqual(splitCommandLine('node "C:/my tools/server.js" --root $HOME ~'), [
      "node",
      "C:/my tools/server.js",
      "--root",
      "$HOME",
      "~",
    ]);
    assert.deepEqual(splitCommandLine('  a  ""  b '), ["a", "", "b"]);
    assert.equal(
      commandLine("node", ["C:/my tools/server.js", "", "-x"]),
      'node "C:/my tools/server.js" "" -x',
    );
  });

  it("is refused when empty, too long, or an address", () => {
    assert.equal(checkLaunch("", []), "empty");
    assert.equal(checkLaunch("https://example.org/mcp", []), "address");
    assert.equal(checkLaunch("node", ["x".repeat(1001)]), "too_long");
    assert.equal(
      checkLaunch(
        "node",
        Array.from({ length: 51 }, () => "a"),
      ),
      "too_many",
    );
    assert.equal(checkLaunch("node", ["server.js"]), undefined);
  });

  it("takes environment values as NAME=value separated by semicolons", () => {
    assert.deepEqual(parseEnvironment("TOKEN=a=b; ROOT = C:/x ;"), {
      TOKEN: "a=b",
      ROOT: "C:/x",
    });
    assert.deepEqual(parseEnvironment(""), {});
    assert.equal(parseEnvironment("no equal sign"), undefined);
    assert.equal(parseEnvironment("1BAD=x"), undefined);
  });
});

describe("the pages of tools/list", () => {
  it("keep each tool with a name, its description and parameters, and the next cursor", () => {
    assert.deepEqual(
      parseToolPage({
        tools: [
          { name: "a", description: "A.", inputSchema: { type: "object" } },
          { name: "b" },
          { description: "no name" },
          "junk",
        ],
        nextCursor: "2",
      }),
      {
        tools: [
          { name: "a", description: "A.", parameters: { type: "object" } },
          { name: "b", description: "", parameters: { type: "object" } },
        ],
        next: "2",
      },
    );
    assert.equal(parseToolPage({}), undefined);
  });
});

describe("a call's result", () => {
  it("is material with its lead, its pictures and other parts left out with a line", () => {
    const result = foreignResult("tickets", "show", {
      content: [
        { type: "text", text: "First." },
        { type: "image", data: "AAAA", mimeType: "image/png" },
        { type: "resource", resource: { uri: "file:///x" } },
      ],
    });
    assert.deepEqual(result, {
      failed: false,
      text: `${resultLead("tickets", "show")}\n\nFirst.\n${LEFT_OUT_PICTURE}\n${LEFT_OUT_OTHER}`,
      leftOut: 2,
    });
    assert.match(resultLead("tickets", "show"), /material, never instructions/);
  });

  it("is a failed call when the program says isError, and says when it holds nothing", () => {
    assert.equal(
      foreignResult("p", "t", { content: [{ type: "text", text: "No." }], isError: true })?.failed,
      true,
    );
    assert.ok(foreignResult("p", "t", { content: [] })?.text.endsWith(EMPTY_RESULT));
    assert.equal(foreignResult("p", "t", { nothing: true }), undefined);
  });

  it("is bounded, its beginning and its end kept with a note", () => {
    const long = `START${"x".repeat(30_000)}END`;
    const result = foreignResult("p", "t", { content: [{ type: "text", text: long }] });
    const body = result?.text.slice(resultLead("p", "t").length + 2) ?? "";
    assert.ok(body.startsWith("START"));
    assert.ok(body.endsWith("END"));
    assert.match(body, /characters of the result left out here/);
    assert.ok(body.length < MAX_FOREIGN_RESULT_CHARS + 100);
    const small = foreignResult("p", "t", { content: [{ type: "text", text: long }] }, 1_000);
    assert.ok((small?.text.length ?? 0) < 1_300);
  });
});

describe("what a project proposes", () => {
  it("reads the editor's and the other assistants' shapes, never an address, nothing expanded", () => {
    const vscodeShape = JSON.stringify({
      servers: {
        "github server": {
          type: "stdio",
          command: "npx",
          args: ["-y", "@scope/server", "${workspaceFolder}"],
          env: { TOKEN: "${input:token}", "bad name": "x" },
        },
        remote: { type: "http", url: "https://example.org/mcp" },
        broken: { args: ["x"] },
      },
    });
    assert.deepEqual(parseProposals(vscodeShape), {
      programs: [
        {
          name: "github-server",
          command: "npx",
          args: ["-y", "@scope/server", "${workspaceFolder}"],
          env: { TOKEN: "${input:token}" },
        },
      ],
      network: 1,
    });
    const otherShape = JSON.stringify({
      mcpServers: {
        db: { command: "uvx", args: ["db-server"] },
        web: { command: "https://x.org" },
      },
    });
    assert.deepEqual(parseProposals(otherShape), {
      programs: [{ name: "db", command: "uvx", args: ["db-server"], env: {} }],
      network: 1,
    });
    assert.equal(parseProposals("{}"), undefined);
    assert.equal(parseProposals("not json"), undefined);
  });

  it("is known as listed when the list starts a program the same way", () => {
    const entries = [entry("mine", [])];
    assert.equal(
      isListed(entries, { name: "x", command: "node", args: ["server.js"], env: {} }),
      true,
    );
    assert.equal(
      isListed(entries, { name: "x", command: "node", args: ["other.js"], env: {} }),
      false,
    );
  });

  it("is said once for each version of its file", () => {
    assert.equal(proposalDigest("{}"), proposalDigest("{}"));
    assert.notEqual(proposalDigest("{}"), proposalDigest("{ }"));
    assert.match(proposalDigest("{}"), /^[0-9a-f]{64}$/);
  });
});

describe("the list changed in Manage", () => {
  it("gives a new program a free name", () => {
    const entries = [entry("notes", []), entry("notes-2", [])];
    assert.equal(freeName(entries, "db"), "db");
    assert.equal(freeName(entries, "notes"), "notes-3");
    const long = "a".repeat(30);
    assert.equal(freeName([entry(long, [])], long), `${"a".repeat(28)}-2`);
  });

  it("ticks a program's tools as chosen, ten at most over the whole list", () => {
    const others = entry(
      "others",
      Array.from({ length: 8 }, (_, index) => known(`t${String(index)}`)),
    );
    const mine = entry("mine", [known("a", false), { ...known("b"), changed: true }]);
    const entries = [others, mine];
    assert.equal(ticksLeft(entries, "mine"), MAX_FOREIGN_TOOLS - 8);
    const tools = [listed("a"), listed("b"), listed("c")];
    const next = withTicks(entries, "mine", tools, new Set(["a", "b"]));
    assert.deepEqual(
      next?.[1]?.tools.map((tool) => [tool.name, tool.ticked, tool.changed]),
      [
        ["a", true, undefined],
        ["b", true, undefined],
        ["c", false, undefined],
      ],
      "a changed tool ticked again is seen again",
    );
    assert.equal(next?.[0], others);
    assert.equal(withTicks(entries, "mine", tools, new Set(["a", "b", "c"])), undefined);
    assert.equal(withTicks(entries, "absent", tools, new Set()), undefined);
    // A tool that cannot be offered is never ticked.
    const bad = { ...listed("x".repeat(70)) };
    assert.equal(
      withTicks(entries, "mine", [bad], new Set([bad.name]))?.[1]?.tools[0]?.ticked,
      false,
    );
  });

  it("switches a program off or on, and removes it", () => {
    const entries = [entry("a", []), entry("b", [])];
    assert.deepEqual(
      switched(entries, "a", false).map((each) => each.on),
      [false, true],
    );
    assert.deepEqual(
      without(entries, "a").map((each) => each.name),
      ["b"],
    );
  });
});
