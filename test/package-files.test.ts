// Lot P4b-prep (D-130): what goes into the package, and the README that is the stores' page.
//
// The package is made from the allow-list `files` of package.json. A `.vscodeignore` beside it is
// refused by vsce ("VSCE does not support combining both strategies"), so the allow-list is the
// one place that decides, and this file holds it.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import * as path from "node:path";
import { describe, it } from "node:test";
import { ROOT, readJson, readText } from "./support/repo";

interface Manifest {
  icon: string;
  license: string;
  repository: { type: string; url: string };
  scripts: Record<string, string>;
  files: string[];
}

const manifest = readJson<Manifest>("package.json");
const tsconfig = readJson<{ compilerOptions: { sourceMap?: boolean; outDir: string } }>(
  "tsconfig.json",
);

/** What never belongs in the package: tests, fixtures, the bench, sources, maps, documents. */
const LEFT_OUT = [
  /(^|\/)test(\/|$)/,
  /fixtures?/,
  /bench/,
  /(^|\/)docs(\/|$)/,
  /(^|\/)src\/.*\.ts$/,
  /\.ts$/,
  /\.map$/,
  /stub/,
  /node_modules/,
  /\.vsix$/,
  /(^|\/)\.env/,
];

/** The pictures of a Markdown text: `![alt](address)` and `<img src="address">`. */
function picturesOf(markdown: string): string[] {
  const found: string[] = [];
  for (const match of markdown.matchAll(/!\[[^\]]*\]\(\s*<?([^)\s>]+)>?[^)]*\)/g)) {
    found.push(match[1] ?? "");
  }
  for (const match of markdown.matchAll(/<img\b[^>]*\bsrc\s*=\s*["']?([^"'\s>]+)/gi)) {
    found.push(match[1] ?? "");
  }
  return found;
}

/** The width and height written in a PNG file's header. */
function pngSize(file: string): { width: number; height: number } {
  const bytes = readFileSync(path.join(ROOT, file));
  assert.equal(bytes.subarray(1, 4).toString("latin1"), "PNG", `${file} is not a PNG`);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

describe("the package's files (Lot P4b-prep)", () => {
  it("is decided by the allow-list of package.json alone", () => {
    assert.ok(Array.isArray(manifest.files) && manifest.files.length > 0);
    assert.equal(existsSync(path.join(ROOT, ".vscodeignore")), false);
  });

  it("lets in no test, fixture, bench, source, map or document", () => {
    for (const pattern of manifest.files) {
      for (const refused of LEFT_OUT) {
        assert.equal(refused.test(pattern), false, `${pattern} lets in ${refused}`);
      }
    }
  });

  it("takes the compiled sources only, never the compiled tests", () => {
    const compiled = manifest.files.filter((pattern) =>
      pattern.startsWith(tsconfig.compilerOptions.outDir),
    );
    assert.deepEqual(compiled, ["out/src/**/*.js"]);
  });

  it("builds no source map", () => {
    assert.notEqual(tsconfig.compilerOptions.sourceMap, true);
  });

  it("carries the licence, the README and an icon of at least 128 pixels", () => {
    assert.equal(manifest.license, "MIT");
    for (const needed of ["LICENSE", "README.md", manifest.icon]) {
      assert.ok(manifest.files.includes(needed), `${needed} is not in the package`);
      assert.ok(existsSync(path.join(ROOT, needed)), `${needed} is missing`);
    }
    assert.match(manifest.icon, /\.png$/);
    const size = pngSize(manifest.icon);
    assert.ok(size.width >= 128 && size.height >= 128, `${size.width} x ${size.height}`);
  });
});

describe("the README as the stores' page (Lot P4b-prep)", () => {
  const readme = readText("README.md");

  it("shows no SVG picture, which the stores refuse", () => {
    for (const picture of picturesOf(readme)) {
      assert.equal(/\.svg([?#]|$)/i.test(picture), false, picture);
    }
  });

  it("gives every picture an absolute https address", () => {
    for (const picture of picturesOf(readme)) {
      assert.match(picture, /^https:\/\//, picture);
    }
  });

  it("has a public repository from which the relative links are written again", () => {
    assert.match(manifest.repository.url, /^https:\/\/github\.com\/[^/]+\/[^/]+\.git$/);
    assert.equal(/--allow-missing-repository/.test(manifest.scripts["package"] ?? ""), false);
  });

  it("says first that a server is needed and that nothing goes to another host", () => {
    const opening = readme.split(/\n## /)[0] ?? "";
    assert.match(opening, /Assistant Cabinet server/);
    assert.match(opening, /licence/);
    assert.match(opening, /no other host/);
  });

  it("names the stores and the package file as the way without a store", () => {
    const install = readme.split(/\n## /).find((part) => part.startsWith("Install")) ?? "";
    assert.match(install, /Visual Studio Marketplace/);
    assert.match(install, /Open VSX/);
    assert.match(install, /Install from VSIX/);
  });

  it("finds the pictures this test looks for", () => {
    assert.deepEqual(picturesOf("![a](https://x/y.png) <img src='z.svg'>"), [
      "https://x/y.png",
      "z.svg",
    ]);
  });
});
