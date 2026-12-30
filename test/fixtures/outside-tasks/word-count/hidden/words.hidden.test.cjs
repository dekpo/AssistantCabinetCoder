const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const words = require(path.join(process.cwd(), "src", "words.js"));

test("countWords counts words split by any white space", () => {
  assert.equal(words.countWords("one two\tthree\nfour  five"), 5);
});

test("countWords gives 0 for a blank text", () => {
  assert.equal(words.countWords("   \n "), 0);
  assert.equal(words.countWords(""), 0);
});

test("longestWord gives the first of the longest words", () => {
  assert.equal(words.longestWord("a tree house of tiles"), "house");
});

test("longestWord gives an empty string without words", () => {
  assert.equal(words.longestWord("  "), "");
});

test("shout still shouts", () => {
  assert.equal(words.shout("hi"), "HI!");
});
