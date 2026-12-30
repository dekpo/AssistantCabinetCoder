const test = require("node:test");
const assert = require("node:assert/strict");
const { shout } = require("../src/words");

test("shout writes capitals and a mark", () => {
  assert.equal(shout("hello"), "HELLO!");
});
