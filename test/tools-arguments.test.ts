/**
 * `tools.parseArguments` (Lot P1): moved from the removed `convert` module with its tests. It never
 * throws, so the arguments a model sent cannot reach an error.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseArguments, parseToolCall } from "../src/tools";

describe("the arguments of a tool call", () => {
  it("parses a blank text as empty and an object as itself", () => {
    assert.deepEqual(parseArguments("  "), {});
    assert.deepEqual(parseArguments(""), {});
    assert.deepEqual(parseArguments('{"a":[1]}'), { a: [1] });
  });

  it("refuses what is not one JSON object, without throwing", () => {
    for (const text of ['{"a": "x', "[1, 2]", '"text"', "42", "null", "true", "{} {}"]) {
      assert.equal(parseArguments(text), undefined, text);
    }
  });

  it("never carries the arguments into the result the model reads back", () => {
    const secret = "SECRET-ARGUMENT-VALUE";
    const parsed = parseToolCall("read_file", `{"path": "${secret}`);
    assert.equal(parsed.ok, false);
    assert.equal(JSON.stringify(parsed).includes(secret), false);
  });
});
