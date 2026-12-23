/**
 * Finding one's way in a large project (Lot P2c), on real temporary folders: the walk that honours
 * `.gitignore`, files found by pattern, the finer search (regular expressions, files only, context
 * lines, a file pattern, pages, limits), the outline of a file and where a name is defined and
 * used, from a language service when it answers and from the plain text rules otherwise.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import {
  MAX_DEFINITIONS,
  bareSymbolName,
  definitionOn,
  findSymbol,
  flattenSymbols,
  outlineFile,
  symbolName,
  textOutline,
  within,
  wordIndex,
  type LanguageService,
  type ServiceSymbol,
} from "../src/navigation";
import {
  MAX_FIND_RESULTS,
  MAX_SEARCH_FILES_LISTED,
  MAX_SEARCH_RESULTS,
  WorkspaceError,
  findFiles,
  nodeWorkspaceFs,
  searchText,
  walkFiles,
  type WorkspaceReason,
} from "../src/workspace";

let parent: string;
let root: string;

const PYTHON = [
  "import os",
  "",
  "class Store:",
  '    """A store."""',
  "",
  "    def open(self):",
  "        return 1",
  "",
  "    async def close(self):",
  "        pass",
  "",
  "",
  "@decorated",
  "def add(a, b):",
  "    return a + b",
  "",
  "print(add(1, 2))",
].join("\n");

const RUST = [
  "/// A guard.",
  "pub struct SlotGuard(u32);",
  "",
  "impl Drop for SlotGuard {",
  "    fn drop(&mut self) {",
  "        let _ = self.0;",
  "    }",
  "}",
  "",
  "pub(crate) fn open_index(app: &App) -> Result<Index, Error> {",
  "    Index::open(app)",
  "}",
  "",
  "pub enum Mode {",
  "    A,",
  "}",
].join("\n");

const TYPESCRIPT = [
  "export interface Options {",
  "  name: string;",
  "}",
  "",
  "export class Service {",
  "  private count = 0;",
  "",
  "  public async start(options: Options): Promise<void> {",
  "    if (options.name) {",
  "      this.count += 1;",
  "    }",
  "  }",
  "}",
  "",
  "export const handler = async (event: string) => {",
  "  return event;",
  "};",
  "",
  "export function open_index(): number {",
  "  return 1;",
  "}",
].join("\n");

const MARKDOWN = [
  "# Guide",
  "",
  "Intro.",
  "",
  "## Install",
  "",
  "```sh",
  "# not a heading",
  "```",
  "",
  "### On macOS",
  "",
  "## Use",
  "",
  "Text.",
].join("\n");

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-navigation-")));
  root = path.join(parent, "project");
  const files: Record<string, string> = {
    ".gitignore": "build/\n*.log\n!keep.log\n/generated.py\n",
    ".git/info/exclude": "secret-notes.txt\n",
    "src/store.py": PYTHON,
    "src/guard.rs": RUST,
    "src/service.ts": TYPESCRIPT,
    "src/calls.rs":
      "fn main() {\n    let index = open_index(&app);\n    open_index_in(&paths);\n}\n",
    "docs/guide.md": MARKDOWN,
    "docs/notes.md": "We call open_index here.\n",
    "build/out.py": "def add(a, b): pass\n",
    "server.log": "open_index\n",
    "keep.log": "open_index kept\n",
    "generated.py": "def add(): pass\n",
    "sub/generated.py": "def add(): pass\n",
    "secret-notes.txt": "open_index\n",
    "apps/web/.gitignore": "local/\n!special.tmp\n",
    "apps/web/local/x.ts": "export const local = 1;\n",
    "apps/web/page.ts": "export function render() {}\n",
    "node_modules/pkg/index.js": "function add() {}\n",
    "report.pdf": "open_index\n",
  };
  for (const [name, text] of Object.entries(files)) {
    await fs.mkdir(path.dirname(path.join(root, name)), { recursive: true });
    await fs.writeFile(path.join(root, name), text);
  }
});

after(async () => {
  await fs.rm(parent, { recursive: true, force: true });
});

async function refusal(promise: Promise<unknown>): Promise<WorkspaceReason> {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof WorkspaceError, String(error));
    return error.reason;
  }
  assert.fail("expected a refusal");
}

describe("a walk of the project", () => {
  it("skips what .gitignore, .git/info/exclude, .git and node_modules leave out", async () => {
    const walk = await walkFiles(nodeWorkspaceFs, root, root, 1000, Date.now() + 10_000);
    const names = walk.files.map((file) => file.display);
    assert.equal(walk.complete, true);
    for (const kept of ["src/store.py", "keep.log", "sub/generated.py", "apps/web/page.ts"]) {
      assert.ok(names.includes(kept), kept);
    }
    for (const left of [
      "build/out.py",
      "server.log",
      "generated.py",
      "secret-notes.txt",
      "apps/web/local/x.ts",
      "node_modules/pkg/index.js",
      ".git/info/exclude",
    ]) {
      assert.equal(names.includes(left), false, left);
    }
    assert.deepEqual(names.slice(0, 2), [".gitignore", "keep.log"], "shallow files first, sorted");
  });

  it("applies the ignore files above a folder it starts in, and walks an ignored folder asked by name", async () => {
    const inner = await walkFiles(
      nodeWorkspaceFs,
      root,
      path.join(root, "apps", "web"),
      1000,
      Date.now() + 10_000,
    );
    assert.deepEqual(
      inner.files.map((file) => [file.display, file.inner]),
      [
        ["apps/web/.gitignore", ".gitignore"],
        ["apps/web/page.ts", "page.ts"],
      ],
    );
    const asked = await walkFiles(
      nodeWorkspaceFs,
      root,
      path.join(root, "build"),
      10,
      Date.now() + 10_000,
    );
    assert.deepEqual(
      asked.files.map((file) => file.display),
      ["build/out.py"],
    );
  });

  it("stops at its file limit and at its deadline, and says so", async () => {
    const few = await walkFiles(nodeWorkspaceFs, root, root, 2, Date.now() + 10_000);
    assert.deepEqual([few.files.length, few.complete], [2, false]);
    let now = 0;
    const late = await walkFiles(nodeWorkspaceFs, root, root, 1000, 5, () => (now += 10));
    assert.equal(late.complete, false);
  });
});

describe("files found by pattern", () => {
  it("lists the matches, shallow first, without ignored files or office documents", async () => {
    const found = await findFiles(nodeWorkspaceFs, [root], "*.py", "");
    assert.deepEqual(found.paths, ["src/store.py", "sub/generated.py"]);
    assert.deepEqual([found.total, found.complete, found.display], [2, true, "."]);
    const pdf = await findFiles(nodeWorkspaceFs, [root], "*.pdf", "");
    assert.equal(pdf.total, 0);
    const inside = await findFiles(nodeWorkspaceFs, [root], "*.ts", "apps");
    assert.deepEqual(inside.paths, ["apps/web/page.ts"]);
  });

  it("lists at most a hundred paths and counts them all", async () => {
    const many = path.join(root, "many");
    await fs.mkdir(many);
    for (let index = 0; index < MAX_FIND_RESULTS + 7; index += 1) {
      await fs.writeFile(path.join(many, `f${String(index).padStart(3, "0")}.txt`), "x\n");
    }
    const found = await findFiles(nodeWorkspaceFs, [root], "many/*.txt", "");
    assert.deepEqual([found.paths.length, found.total], [MAX_FIND_RESULTS, MAX_FIND_RESULTS + 7]);
    await fs.rm(many, { recursive: true });
  });

  it("refuses a broken pattern, a file given as folder and a path outside", async () => {
    assert.equal(await refusal(findFiles(nodeWorkspaceFs, [root], "  ", "")), "invalid_pattern");
    assert.equal(
      await refusal(findFiles(nodeWorkspaceFs, [root], "*", "src/store.py")),
      "not_a_folder",
    );
    assert.equal(await refusal(findFiles(nodeWorkspaceFs, [root], "*", "..")), "outside_workspace");
  });
});

describe("the finer search", () => {
  it("honours .gitignore and still searches plain text by default", async () => {
    const found = await searchText(nodeWorkspaceFs, [root], "open_index", "");
    const files = [...new Set(found.matches.map((match) => match.display))].sort();
    assert.deepEqual(files, [
      "docs/notes.md",
      "keep.log",
      "src/calls.rs",
      "src/guard.rs",
      "src/service.ts",
    ]);
  });

  it("takes a regular expression, run in linear time, and refuses one it cannot run", async () => {
    const found = await searchText(nodeWorkspaceFs, [root], "open_index\\(", "src", {
      regex: true,
    });
    assert.deepEqual(
      found.matches.map((match) => `${match.display}:${match.line}`),
      ["src/calls.rs:2", "src/guard.rs:10", "src/service.ts:19"],
    );
    assert.equal(
      await refusal(searchText(nodeWorkspaceFs, [root], "(a)\\1", "", { regex: true })),
      "invalid_pattern",
    );
  });

  it("lists only the files with their counts, a page at a time", async () => {
    const found = await searchText(nodeWorkspaceFs, [root], "open_index", "src", {
      filesOnly: true,
    });
    assert.deepEqual(found.files, [
      { display: "src/calls.rs", count: 2 },
      { display: "src/guard.rs", count: 1 },
      { display: "src/service.ts", count: 1 },
    ]);
    assert.deepEqual(found.matches, []);
    assert.ok(MAX_SEARCH_FILES_LISTED >= 50);
  });

  it("shows context lines and filters files by pattern", async () => {
    const found = await searchText(nodeWorkspaceFs, [root], "fn drop", "", {
      context: 1,
      filePattern: "*.rs",
    });
    assert.equal(found.matches.length, 1);
    const match = found.matches[0];
    assert.deepEqual(match?.before, [{ line: 4, text: "impl Drop for SlotGuard {" }]);
    assert.deepEqual(match?.after, [{ line: 6, text: "let _ = self.0;" }]);
    const none = await searchText(nodeWorkspaceFs, [root], "fn drop", "", { filePattern: "*.py" });
    assert.equal(none.matches.length, 0);
  });

  it("pages through many matches and says when more exist", async () => {
    const file = path.join(root, "many.txt");
    await fs.writeFile(file, "needle\n".repeat(MAX_SEARCH_RESULTS + 10));
    const first = await searchText(nodeWorkspaceFs, [root], "needle", "many.txt");
    assert.deepEqual([first.matches.length, first.more, first.page], [MAX_SEARCH_RESULTS, true, 1]);
    const second = await searchText(nodeWorkspaceFs, [root], "needle", "many.txt", { page: 2 });
    assert.deepEqual([second.matches.length, second.more], [10, false]);
    assert.equal(second.matches[0]?.line, MAX_SEARCH_RESULTS + 1);
    await fs.rm(file);
  });

  it("stops at its time limit and says so", async () => {
    let now = 0;
    const found = await searchText(nodeWorkspaceFs, [root], "open_index", "", {
      clock: () => (now += 4000),
    });
    assert.equal(found.stoppedEarly, true);
    assert.equal(found.truncated, true);
  });
});

describe("the plain text rules", () => {
  it("know the definitions of the common languages, and no statement", () => {
    assert.deepEqual(definitionOn("pub(crate) fn open_index(app: &App) {"), {
      kind: "function",
      name: "open_index",
    });
    assert.deepEqual(definitionOn("impl<T> Drop for Guard<T> {"), {
      kind: "impl",
      name: "Drop for Guard<T>",
    });
    assert.deepEqual(definitionOn("func (s *Server) Serve(l Listener) error {"), {
      kind: "function",
      name: "Serve",
    });
    assert.deepEqual(definitionOn("type Config struct {"), { kind: "struct", name: "Config" });
    assert.deepEqual(definitionOn("public sealed class Repository<T>"), {
      kind: "class",
      name: "Repository",
    });
    assert.deepEqual(definitionOn("export default async function main() {"), {
      kind: "function",
      name: "main",
    });
    assert.equal(definitionOn("    if (ready) {"), undefined);
    assert.equal(definitionOn("// fn commented()"), undefined);
    assert.equal(definitionOn("x = def_value"), undefined);
  });

  it("outline Python by indentation, with methods inside the class", () => {
    assert.deepEqual(textOutline(PYTHON.split("\n"), "store.py"), [
      { name: "Store", kind: "class", start: 3, end: 10, depth: 0 },
      { name: "open", kind: "method", start: 6, end: 7, depth: 1 },
      { name: "close", kind: "method", start: 9, end: 10, depth: 1 },
      { name: "add", kind: "function", start: 14, end: 15, depth: 0 },
    ]);
  });

  it("outline Rust and TypeScript, a closing bracket ending a definition", () => {
    assert.deepEqual(
      textOutline(RUST.split("\n"), "guard.rs").map((entry) => [
        entry.name,
        entry.kind,
        entry.start,
        entry.end,
        entry.depth,
      ]),
      [
        ["SlotGuard", "struct", 2, 2, 0],
        ["Drop for SlotGuard", "impl", 4, 8, 0],
        ["drop", "method", 5, 7, 1],
        ["open_index", "function", 10, 12, 0],
        ["Mode", "enum", 14, 16, 0],
      ],
    );
    assert.deepEqual(
      textOutline(TYPESCRIPT.split("\n"), "service.ts").map((entry) => [
        entry.name,
        entry.kind,
        entry.start,
        entry.end,
      ]),
      [
        ["Options", "interface", 1, 3],
        ["Service", "class", 5, 13],
        ["start", "method", 8, 12],
        ["handler", "function", 15, 17],
        ["open_index", "function", 19, 21],
      ],
    );
  });

  it("outline Markdown by its headings, outside fenced code", () => {
    assert.deepEqual(textOutline(MARKDOWN.split("\n"), "guide.md"), [
      { name: "Guide", kind: "heading", start: 1, end: 15, depth: 0 },
      { name: "Install", kind: "heading", start: 5, end: 12, depth: 1 },
      { name: "On macOS", kind: "heading", start: 11, end: 12, depth: 2 },
      { name: "Use", kind: "heading", start: 13, end: 15, depth: 1 },
    ]);
  });

  it("find a name as a whole word, and the last part of a qualified name", () => {
    assert.equal(wordIndex("open_index_in(x); open_index(y)", "open_index"), 18);
    assert.equal(wordIndex("reopen_index", "open_index"), -1);
    assert.equal(symbolName("QuestionSlot::try_claim"), "try_claim");
    assert.equal(symbolName("Service.start"), "start");
    assert.equal(symbolName(" add "), "add");
  });
});

/** A language service played by the test: what an extension would answer. */
function service(overrides: Partial<LanguageService>): LanguageService {
  return {
    documentSymbols: () => Promise.resolve(undefined),
    workspaceSymbols: () => Promise.resolve(undefined),
    references: () => Promise.resolve(undefined),
    ...overrides,
  };
}

describe("the outline of a file", () => {
  it("is the language service's when it answers, without the locals of a function", async () => {
    const symbols: ServiceSymbol[] = [
      {
        name: "Service",
        kind: 4,
        startLine: 4,
        endLine: 12,
        children: [
          {
            name: "start",
            kind: 5,
            startLine: 7,
            endLine: 11,
            children: [{ name: "local", kind: 12, startLine: 8, endLine: 8, children: [] }],
          },
        ],
      },
    ];
    const outline = await outlineFile(
      nodeWorkspaceFs,
      [root],
      "src/service.ts",
      service({ documentSymbols: () => Promise.resolve(symbols) }),
    );
    assert.equal(outline.source, "language");
    assert.deepEqual(outline.entries, [
      { name: "Service", kind: "class", start: 5, end: 13, depth: 0 },
      { name: "start", kind: "method", start: 8, end: 12, depth: 1 },
    ]);
    assert.equal(outline.totalLines, 21);
  });

  it("falls back on the text rules when nothing answers, or too late, and says so", async () => {
    const empty = await outlineFile(nodeWorkspaceFs, [root], "src/store.py", service({}));
    assert.deepEqual([empty.source, empty.timedOut, empty.entries.length], ["text", false, 4]);
    const slow = await outlineFile(
      nodeWorkspaceFs,
      [root],
      "src/store.py",
      service({ documentSymbols: () => new Promise(() => undefined) }),
      20,
    );
    assert.deepEqual([slow.source, slow.timedOut], ["text", true]);
    const failing = await outlineFile(
      nodeWorkspaceFs,
      [root],
      "src/store.py",
      service({ documentSymbols: () => Promise.reject(new Error("no server")) }),
    );
    assert.equal(failing.source, "text");
    const none = await outlineFile(nodeWorkspaceFs, [root], "docs/guide.md", undefined);
    assert.equal(none.entries[0]?.kind, "heading");
  });

  it("keeps the path rules, and leaves PDF and office documents to the desktop application", async () => {
    assert.equal(
      await refusal(outlineFile(nodeWorkspaceFs, [root], "../x.py", undefined)),
      "outside_workspace",
    );
    assert.equal(
      await refusal(outlineFile(nodeWorkspaceFs, [root], "report.pdf", undefined)),
      "desktop_document",
    );
  });

  it("names Markdown headings as headings", () => {
    const entries = flattenSymbols(
      [{ name: "Guide", kind: 14, startLine: 0, endLine: 3, children: [] }],
      true,
    );
    assert.equal(entries[0]?.kind, "heading");
  });

  it("waits for a slow answer only so long", async () => {
    const started = Date.now();
    const answer = await within(() => new Promise<number>(() => undefined), 20);
    assert.deepEqual(answer, { value: undefined, timedOut: true });
    assert.ok(Date.now() - started < 1000);
  });
});

describe("where a name is defined and used", () => {
  it("by the plain text rules: definitions, then whole-word uses, code before prose", async () => {
    const report = await findSymbol(nodeWorkspaceFs, [root], "open_index", true, undefined);
    assert.equal(report.definitionsSource, "text");
    assert.deepEqual(
      report.definitions.map((definition) => [
        definition.display,
        definition.start,
        definition.end,
        definition.kind,
      ]),
      [
        ["src/guard.rs", 10, 12, "function"],
        ["src/service.ts", 19, 21, "function"],
      ],
    );
    assert.equal(report.referencesSource, "text");
    const uses = (report.references ?? []).map((use) => `${use.display}:${use.line}`);
    assert.ok(uses.includes("src/calls.rs:2"));
    assert.equal(uses.includes("src/calls.rs:3"), false, "open_index_in is another name");
    assert.equal(uses[uses.length - 1], "docs/notes.md:1", "prose comes last");
    assert.equal(uses.includes("server.log:1"), false, "ignored files are skipped");
  });

  it("by the language service when it answers, inside the workspace only", async () => {
    const guard = path.join(root, "src", "guard.rs");
    const asked: [string, number, number][] = [];
    const report = await findSymbol(
      nodeWorkspaceFs,
      [root],
      "open_index",
      true,
      service({
        workspaceSymbols: () =>
          Promise.resolve([
            { name: "open_index", kind: 11, absolute: guard, line: 9, character: 0, endLine: 11 },
            {
              name: "open_index",
              kind: 11,
              absolute: path.join(parent, "elsewhere.rs"),
              line: 0,
              character: 0,
              endLine: 1,
            },
            {
              name: "open_index",
              kind: 11,
              absolute: path.join(root, "node_modules", "pkg", "index.js"),
              line: 0,
              character: 0,
              endLine: 1,
            },
            { name: "open_index_in", kind: 11, absolute: guard, line: 0, character: 0, endLine: 0 },
          ]),
        references: (absolute, line, character) => {
          asked.push([absolute, line, character]);
          return Promise.resolve([
            { absolute: path.join(root, "src", "calls.rs"), line: 1, character: 16, endLine: 1 },
            { absolute: path.join(parent, "elsewhere.rs"), line: 3, character: 0, endLine: 3 },
          ]);
        },
      }),
    );
    assert.equal(report.definitionsSource, "language");
    assert.deepEqual(
      report.definitions.map((definition) => [
        definition.display,
        definition.start,
        definition.kind,
      ]),
      [["src/guard.rs", 10, "function"]],
    );
    assert.deepEqual(asked, [[guard, 9, 14]], "asked at the name itself, not the line's start");
    assert.equal(report.referencesSource, "language");
    assert.deepEqual(report.references, [
      { display: "src/calls.rs", line: 2, text: "let index = open_index(&app);" },
    ]);
  });

  it("matches a function the service names with parentheses, as VS Code's TypeScript does", async () => {
    const guard = path.join(root, "src", "guard.rs");
    const asked: [string, number, number][] = [];
    const report = await findSymbol(
      nodeWorkspaceFs,
      [root],
      "open_index",
      true,
      service({
        workspaceSymbols: () =>
          Promise.resolve([
            { name: "open_index()", kind: 11, absolute: guard, line: 9, character: 0, endLine: 11 },
          ]),
        references: (absolute, line, character) => {
          asked.push([absolute, line, character]);
          return Promise.resolve([]);
        },
      }),
    );
    assert.equal(report.definitionsSource, "language");
    assert.deepEqual(
      report.definitions.map((definition) => [definition.display, definition.name]),
      [["src/guard.rs", "open_index"]],
    );
    assert.deepEqual(asked, [[guard, 9, 14]], "asked at the name itself");
    assert.equal(bareSymbolName("open_index()"), "open_index");
    assert.equal(bareSymbolName("Store"), "Store");
  });

  it("falls back on the text rules when the service finds nothing or is too slow", async () => {
    const report = await findSymbol(
      nodeWorkspaceFs,
      [root],
      "Store.open",
      false,
      service({ workspaceSymbols: () => new Promise(() => undefined) }),
      20,
    );
    assert.deepEqual(
      [report.name, report.definitionsSource, report.timedOut],
      ["open", "text", true],
    );
    assert.deepEqual(
      report.definitions.map((definition) => definition.display),
      ["src/store.py"],
    );
    assert.equal(report.references, undefined);
    assert.ok(MAX_DEFINITIONS >= 10);
  });
});
