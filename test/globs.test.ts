/**
 * Path patterns (Lot P2c): the globs of `find_files` and `file_pattern`, and the rules of
 * `.gitignore` files as git reads them.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { compileGlob, isIgnored, parseIgnoreFile } from "../src/globs";

function matches(glob: string, path: string, ignoreCase = true): boolean {
  const pattern = compileGlob(glob, ignoreCase);
  assert.ok(pattern !== undefined, glob);
  return pattern.test(path);
}

describe("a glob of find_files", () => {
  it("without a slash matches a file name in every folder", () => {
    assert.equal(matches("*.rs", "src/plugin/engine.rs"), true);
    assert.equal(matches("*.rs", "engine.rs"), true);
    assert.equal(matches("*.rs", "engine.rst"), false);
    assert.equal(matches("knowledge_*_walk.rs", "tests/knowledge_manage_walk.rs"), true);
    assert.equal(matches("test_?.py", "a/test_1.py"), true);
  });

  it("with a slash matches the whole path, and ** crosses folders", () => {
    assert.equal(matches("src/*.ts", "src/a.ts"), true);
    assert.equal(matches("src/*.ts", "src/deep/a.ts"), false);
    assert.equal(matches("src/**/*.ts", "src/a.ts"), true);
    assert.equal(matches("src/**/*.ts", "src/deep/er/a.ts"), true);
    assert.equal(matches("**/tests/*.py", "a/b/tests/x.py"), true);
    assert.equal(matches("docs/**", "docs/a/b.md"), true);
    assert.equal(matches("./src/*.ts", "src/a.ts"), true);
  });

  it("offers alternatives and classes, and ignores case unless asked", () => {
    assert.equal(matches("*.{ts,tsx}", "a/b.tsx"), true);
    assert.equal(matches("*.{ts,tsx}", "a/b.js"), false);
    assert.equal(matches("[ab]*.py", "x/beta.py"), true);
    assert.equal(matches("[!ab]*.py", "x/beta.py"), false);
    assert.equal(matches("README*", "docs/readme.md"), true);
    assert.equal(matches("README*", "docs/readme.md", false), false);
    assert.equal(matches("a\\*b", "a*b"), true);
    assert.equal(matches("a\\*b", "axb"), false);
  });

  it("is refused when empty or too long", () => {
    assert.equal(compileGlob("  ", true), undefined);
    assert.equal(compileGlob("a".repeat(201), true), undefined);
  });
});

describe("the rules of a .gitignore file", () => {
  const rules = parseIgnoreFile(
    [
      "# build output",
      "",
      "dist/",
      "*.log",
      "!keep.log",
      "/target",
      "docs/private/",
      "\\#hash",
      "trailing   ",
      "**/cache/**",
    ].join("\n"),
    "",
  );

  it("skip comments and blank lines, and keep each rule's meaning", () => {
    assert.equal(rules.rules.length, 8);
    assert.equal(isIgnored([rules], "dist", true), true);
    assert.equal(isIgnored([rules], "a/dist", true), true);
    assert.equal(isIgnored([rules], "dist", false), false, "dist/ is for folders only");
    assert.equal(isIgnored([rules], "a/b/server.log", false), true);
    assert.equal(isIgnored([rules], "a/keep.log", false), false, "a negation brings it back");
    assert.equal(isIgnored([rules], "target", true), true);
    assert.equal(isIgnored([rules], "a/target", true), false, "a leading slash anchors");
    assert.equal(isIgnored([rules], "docs/private", true), true);
    assert.equal(isIgnored([rules], "x/docs/private", true), false, "a middle slash anchors");
    assert.equal(isIgnored([rules], "#hash", false), true);
    assert.equal(isIgnored([rules], "trailing", false), true);
    assert.equal(isIgnored([rules], "a/cache/x.bin", false), true);
    assert.equal(isIgnored([rules], "src/main.rs", false), false);
  });

  it("apply relative to their own folder, a deeper file winning", () => {
    const top = parseIgnoreFile("*.tmp\n", "");
    const inner = parseIgnoreFile("!special.tmp\nlocal/\n", "apps/web");
    assert.equal(isIgnored([top, inner], "apps/web/special.tmp", false), false);
    assert.equal(isIgnored([top, inner], "apps/other/special.tmp", false), true);
    assert.equal(isIgnored([top, inner], "apps/web/local", true), true);
    assert.equal(isIgnored([top, inner], "local", true), false);
  });
});
