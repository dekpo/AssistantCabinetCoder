/**
 * Lot R4 (D-149, step 4b, after its first measure): two more ways `coder-compact`'s list of
 * requirements failed. It wrote one closing backtick after a valid object (task 43, twice), and it
 * wrote without end (16 384 tokens of one repeated line twice in task 53, 395 s; 10 710 then 10 151
 * tokens in task 42, 248 s). The tolerant reading takes the stray backticks off; the request may
 * carry a ceiling. Both are off for a session built without them.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DECOMPOSITION_MAX_TOKENS, decompositionBody, readDecomposition } from "../src/ledger";
import { BOUNDED_DECOMPOSITION } from "../src/session";
import { readText } from "./support/repo";

const VALID = JSON.stringify({
  requirements: [
    {
      text: "Fix the search.",
      priority: "must",
      depends_on: [],
      acceptance: ["The search works."],
      files: [],
      sentences: [1],
      test_first: false,
    },
  ],
});

describe("the list of requirements between stray backticks", () => {
  it("is refused as before by the strict reading", () => {
    assert.deepEqual(readDecomposition(`${VALID}\``, 1), { ok: false, fault: "not_json" });
  });

  it("is read by the tolerant reading, like the object alone", () => {
    const alone = readDecomposition(VALID, 1, true);
    assert.equal(alone.ok, true);
    assert.deepEqual(readDecomposition(`${VALID}\``, 1, true), alone);
    assert.deepEqual(readDecomposition(`\`${VALID}\``, 1, true), alone);
    assert.deepEqual(readDecomposition(`\`\`\`${VALID}\`\`\``, 1, true), alone);
  });

  it("still refuses what is not the object", () => {
    assert.deepEqual(readDecomposition("`not json`", 1, true), { ok: false, fault: "not_json" });
  });
});

describe("the ceiling of the request that lists the requirements", () => {
  it("is absent unless given, so the request is byte for byte what it was", () => {
    const body = decompositionBody("coder-compact", "Do A.", ["Do A."]);
    assert.equal("max_tokens" in body, false);
    assert.equal(BOUNDED_DECOMPOSITION, false);
  });

  it("is sent when given, well above a valid list and far under what was measured", () => {
    const body = decompositionBody(
      "coder-compact",
      "Do A.",
      ["Do A."],
      undefined,
      undefined,
      DECOMPOSITION_MAX_TOKENS,
    );
    assert.equal(body.max_tokens, 4096);
    const plain = decompositionBody("coder-compact", "Do A.", ["Do A."]);
    assert.deepEqual({ ...body, max_tokens: undefined }, { ...plain, max_tokens: undefined });
  });

  it("is a switch of the bench, on in the panel since Lot R6 (D-151)", () => {
    assert.match(
      readText("test/bench/context-bench.ts"),
      /boundedDecomposition: step4\.has\("bounded"\)/,
    );
    assert.match(readText("src/panel.ts"), /boundedDecomposition: true/);
    assert.match(
      readText("src/session.ts"),
      /this\.boundedDecomposition \? DECOMPOSITION_MAX_TOKENS : undefined/,
    );
  });
});
