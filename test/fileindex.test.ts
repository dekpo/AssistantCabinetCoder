/**
 * The rows of the `@` menu (Lot P2f, D-062) over a real temporary project, through the tools' own
 * walk: the substring search, the folders derived from the paths, the fixed exclusions, the
 * project's `.gitignore`, directory navigation, the files open first, the limit of 100, a source
 * that fails, and two workspace folders.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import {
  isMenuExcludedName,
  MENU_EXCLUDE_GLOB,
  searchMenu,
  walkSource,
  type FileSource,
  type MenuRules,
} from "../src/fileindex";
import { MENU_ITEMS } from "../src/mentions";
import { nodeWorkspaceFs } from "../src/workspace";

let root: string;
let second: string;
const FS = nodeWorkspaceFs;
const NONE: MenuRules = { open: [] };

async function put(base: string, file: string, text = "x\n"): Promise<void> {
  await fs.mkdir(path.dirname(path.join(base, file)), { recursive: true });
  await fs.writeFile(path.join(base, file), text);
}

before(async () => {
  root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-menu-")));
  second = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-menu2-")));
  for (const file of [
    "src/app.ts",
    "src/util/helpers.ts",
    "src/util/README.md",
    "docs/guide.md",
    "docs/Readme.txt",
    "node_modules/pkg/index.js",
    ".git/config",
    "dist/out.js",
    "debug.log",
    ".env",
    ".env.local",
    "ignored/secret.ts",
    "notes#1.md",
    "my notes.md",
    "Makefile",
  ]) {
    await put(root, file);
  }
  await put(root, ".gitignore", "ignored/\n");
  await put(second, "src/app.ts");
});

after(async () => {
  await fs.rm(root, { recursive: true, force: true });
  await fs.rm(second, { recursive: true, force: true });
});

function menu(query: string, rules: MenuRules = NONE, roots: string[] = [root]) {
  return searchMenu(walkSource(FS, roots), FS, roots, query, rules);
}

describe("the rows of the @ menu", () => {
  it("finds a name as a case-insensitive substring of the path, files and folders together", async () => {
    const result = await menu("readme");
    assert.deepEqual(
      result.items.map((item) => `${item.dir}/${item.name}`),
      ["docs/Readme.txt", "src/util/README.md"],
    );
    assert.equal(result.complete, true);
  });

  it("derives the folders from the paths found, and gives them a closing slash", async () => {
    const result = await menu("util");
    const rows = result.items.map((item) => [item.kind, item.insert]);
    assert.deepEqual(rows, [
      ["folder", "@src/util/"],
      ["file", "@src/util/helpers.ts "],
      ["file", "@src/util/README.md "],
    ]);
  });

  it("sorts the whole by path", async () => {
    const result = await menu("s");
    const paths = result.items.map((item) => `${item.dir}/${item.name}`);
    assert.deepEqual(
      paths,
      [...paths].sort((a, b) => a.localeCompare(b)),
    );
  });

  it("leaves out the fixed list, the project's .gitignore and a path with a hash", async () => {
    const all = (await menu("")).items.map((item) => item.insert).join("\n");
    const found = (await menu("e")).items.map((item) => item.insert).join("\n");
    for (const text of [all, found]) {
      for (const hidden of [
        "node_modules",
        ".git/",
        "dist",
        "debug.log",
        ".env",
        "ignored",
        "notes#1",
      ]) {
        assert.equal(text.includes(hidden), false, hidden);
      }
    }
    assert.ok(found.includes("my notes.md") === false || found.includes('"my notes.md"'));
  });

  it("quotes a name with a space or without a dot", async () => {
    const spaced = (await menu("my notes")).items[0];
    assert.equal(spaced?.insert, '@"my notes.md" ');
    const plain = (await menu("makefile")).items[0];
    assert.equal(plain?.insert, '@"Makefile" ');
  });

  it("names the fixed list by one rule for the file search and one for the walk", () => {
    for (const name of ["node_modules", ".git", "x.log", ".env", ".env.local", "npm-debug.log.1"]) {
      assert.equal(isMenuExcludedName(name), true, name);
    }
    assert.equal(isMenuExcludedName("src"), false);
    assert.equal(isMenuExcludedName("environment.ts"), false);
    assert.ok(MENU_EXCLUDE_GLOB.includes("**/node_modules/**"));
  });

  it("lists a folder's own entries for a query that ends with a slash, folders first", async () => {
    const result = await menu("src/");
    assert.deepEqual(
      result.items.map((item) => [item.kind, item.insert]),
      [
        ["folder", "@src/util/"],
        ["file", "@src/app.ts "],
      ],
    );
  });

  it("narrows a folder's entries by what follows the slash", async () => {
    const result = await menu("src/ut");
    assert.deepEqual(
      result.items.map((item) => item.insert),
      ["@src/util/"],
    );
  });

  it("lists the top of the project for an empty query, the open files first", async () => {
    const open = path.join(root, "docs", "guide.md");
    const result = await menu("", {
      open: [open, path.join(root, "node_modules", "pkg", "index.js")],
    });
    assert.equal(result.items[0]?.insert, "@docs/guide.md ");
    assert.equal(
      result.items.some((item) => item.insert.includes("node_modules")),
      false,
    );
    assert.ok(result.items.some((item) => item.insert === "@src/"));
  });

  it("puts an open file that matches before the others", async () => {
    const result = await menu("md", { open: [path.join(root, "src", "util", "README.md")] });
    assert.equal(result.items[0]?.insert, "@src/util/README.md ");
  });

  it("shows at most 100 rows", async () => {
    const many = await fs.mkdtemp(path.join(os.tmpdir(), "acc-menu-many-"));
    try {
      for (let index = 0; index < MENU_ITEMS + 40; index += 1) {
        await put(many, `lib/file-${String(index).padStart(3, "0")}.ts`);
      }
      const result = await searchMenu(walkSource(FS, [many]), FS, [many], "file-", NONE);
      assert.equal(result.items.length, MENU_ITEMS);
    } finally {
      await fs.rm(many, { recursive: true, force: true });
    }
  });

  it("gives no rows and says it is incomplete when the source fails, without throwing", async () => {
    const broken: FileSource = {
      find: () => Promise.reject(new Error("the editor's search failed")),
    };
    const result = await searchMenu(broken, FS, [root], "app", NONE);
    assert.deepEqual(result, { items: [], complete: false, indexed: 0 });
  });

  it("passes on that the source could not look at every file", async () => {
    const partial: FileSource = {
      find: () =>
        Promise.resolve({ files: [path.join(root, "src", "app.ts")], complete: false, indexed: 3 }),
    };
    const result = await searchMenu(partial, FS, [root], "app", NONE);
    assert.equal(result.complete, false);
    assert.equal(result.items.length, 1);
  });

  it("drops what the source gives that is not in the project, or does not match, or is excluded", async () => {
    const wild: FileSource = {
      find: () =>
        Promise.resolve({
          files: [
            path.join(second, "src", "app.ts"),
            path.join(root, "node_modules", "pkg", "index.js"),
            path.join(root, "src", "util", "helpers.ts"),
            path.join(root, "ignored", "secret.ts"),
          ],
          complete: true,
          indexed: 4,
        }),
    };
    const result = await searchMenu(wild, FS, [root], "s", NONE);
    assert.deepEqual(
      result.items.map((item) => item.insert),
      ["@src/", "@src/util/", "@src/util/helpers.ts "],
    );
  });

  it("names the folder only when two workspace folders hold the same relative path", async () => {
    const result = await menu("src/app", NONE, [root, second]);
    assert.equal(result.items.length, 2);
    assert.deepEqual(
      result.items.map((item) => item.folder).sort(),
      [path.basename(root), path.basename(second)].sort(),
    );
    const single = await menu("helpers", NONE, [root, second]);
    assert.equal(single.items[0]?.folder, undefined);
  });
});
