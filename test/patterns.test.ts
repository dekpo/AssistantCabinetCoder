/**
 * The linear-time regular expressions (Lot P2c): the same answers as JavaScript's engine on the
 * supported syntax (a seeded comparison over many patterns and texts), the refusals, and patterns
 * that make a backtracking engine take exponential time, answered at once.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MAX_PROGRAM_SIZE,
  compileRegex,
  escapeRegex,
  hasCapital,
  type SafePattern,
} from "../src/patterns";

function compiled(source: string, ignoreCase = false): SafePattern {
  const result = compileRegex(source, ignoreCase);
  assert.ok(result.ok, `${source} should compile`);
  return result.pattern;
}

/** A small deterministic generator, so that the comparison is the same at every run. */
function generator(seed: number): (limit: number) => number {
  let state = seed;
  return (limit) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state % limit;
  };
}

const ATOMS = ["a", "b", ".", "[ab]", "[^a]", "\\d", "\\w", "\\s", "\\b", "^", "$", "x"];
const MORE_ATOMS = ["(a|b)", "(?:ab)", "[a-c]", "\\.", "\\W", "(^)", "[A-C]"];
const QUANTIFIERS = ["", "", "", "*", "+", "?", "{2}", "{1,3}", "{0,}", "*?"];

function randomPattern(next: (limit: number) => number, depth: number): string {
  let out = "";
  const length = 1 + next(4);
  for (let index = 0; index < length; index += 1) {
    const pool = [...ATOMS, ...MORE_ATOMS];
    let atom = pool[next(pool.length)] as string;
    if (depth < 2 && next(5) === 0) {
      const inner = randomPattern(next, depth + 1);
      atom = next(2) === 0 ? `(${inner})` : `(${inner}|${randomPattern(next, depth + 1)})`;
    }
    const anchor = atom === "^" || atom === "$" || atom === "\\b";
    out += atom + (anchor ? "" : (QUANTIFIERS[next(QUANTIFIERS.length)] as string));
  }
  return out;
}

describe("the linear-time regular expressions", () => {
  it("answer as JavaScript's engine does, with and without case, on thousands of patterns", () => {
    const next = generator(20261129);
    let compared = 0;
    for (let round = 0; round < 3000; round += 1) {
      const source = randomPattern(next, 0);
      const ignoreCase = round % 3 === 0;
      const native = new RegExp(source, ignoreCase ? "i" : "");
      const ours = compileRegex(source, ignoreCase);
      if (!ours.ok) {
        assert.equal(ours.reason, "too_complex", source);
        continue;
      }
      for (let text = 0; text < 6; text += 1) {
        let sample = "";
        for (let char = next(9); char > 0; char -= 1) {
          sample += "abAB x.1_c"[next(10)] as string;
        }
        assert.equal(ours.pattern.test(sample), native.test(sample), `${source} on ${sample}`);
        compared += 1;
      }
    }
    assert.ok(compared > 15_000, `${compared} comparisons`);
  });

  it("finds a pattern anywhere in a line, with anchors, classes, escapes and counted repeats", () => {
    assert.equal(compiled("fn\\s+open_index\\(").test("pub fn  open_index(app)"), true);
    assert.equal(compiled("^def ").test("  def x"), false);
    assert.equal(compiled("x$").test("abx"), true);
    assert.equal(compiled("\\bopen\\b").test("reopen"), false);
    assert.equal(compiled("a{2,3}b").test("aab"), true);
    assert.equal(compiled("a{2,3}b").test("ab"), false);
    assert.equal(compiled("[^\\d]x").test("1x"), false);
    assert.equal(compiled("\\x41\\u0042").test("AB"), true);
    assert.equal(compiled("(?<name>ab)+c").test("ababc"), true);
    assert.equal(compiled("a.c").test("a\nc"), false);
  });

  it("ignores case on demand, a negated class included", () => {
    assert.equal(compiled("open_index", true).test("OPEN_INDEX"), true);
    assert.equal(compiled("[^a]", true).test("A"), false);
    assert.equal(compiled("[A-C]x", true).test("bX"), true);
    assert.equal(compiled("open_index").test("OPEN_INDEX"), false);
  });

  it("refuses back-references, look-around and broken syntax, and says why", () => {
    const reasons = (source: string): string => {
      const result = compileRegex(source, false);
      return result.ok ? "ok" : result.reason;
    };
    assert.equal(reasons("(a)\\1"), "unsupported");
    assert.equal(reasons("(?=a)b"), "unsupported");
    assert.equal(reasons("(?<!a)b"), "unsupported");
    assert.equal(reasons("\\p{L}"), "unsupported");
    for (const broken of ["(", ")", "[abc", "a**", "*a", "[z-a]", "a{3,1}", "\\"]) {
      assert.equal(reasons(broken), "invalid", broken);
    }
    assert.equal(reasons("a{101}"), "too_complex");
    assert.equal(reasons(`(${"a{100}"}){100}`), "too_complex");
    assert.ok(MAX_PROGRAM_SIZE >= 1000);
  });

  it("answer at once on patterns that freeze a backtracking engine", () => {
    const long = `${"a".repeat(20_000)}!`;
    const started = Date.now();
    for (const source of ["(a+)+$", "^(a|aa)*$", "(a*)*b", "(.*a){12}x", "^(\\w+\\s?)*$"]) {
      assert.equal(compiled(source).test(long), false, source);
    }
    assert.ok(Date.now() - started < 3000, `${Date.now() - started} ms`);
  });

  it("tell a capital letter from an escape, and escape a text to match itself", () => {
    assert.equal(hasCapital("\\W\\S\\D\\B"), false);
    assert.equal(hasCapital("Open"), true);
    const text = "a.b*c(d)[e]{f}|g^h$i\\j/k-l?m+";
    assert.equal(compiled(escapeRegex(text)).test(`x${text}y`), true);
  });
});
