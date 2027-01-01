/**
 * Lot R4 (D-149, step 4a): `coder-mini` wrote the panel's note about an earlier edit's text
 * (`[edit text of N characters left out]`) as the `old_text` and `new_text` of its next edit, and
 * 61 of those 62 calls failed as "text not found". With the option on, such an edit is refused
 * with the true reason before the file is read; with it off, nothing changes.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import {
  LEFT_OUT_EDIT_RESULT,
  isLeftOutText,
  maskedArguments,
  runToolCall,
  type EditProposal,
  type ToolDeps,
} from "../src/tools";
import { REFUSE_LEFT_OUT_TEXT } from "../src/session";
import { nodeWorkspaceFs } from "../src/workspace";
import { readText } from "./support/repo";

let root: string;
const proposals: EditProposal[] = [];

before(async () => {
  root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-leftout-")));
  await fs.writeFile(path.join(root, "a.txt"), "one\ntwo\nthree\n");
});

after(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

function deps(refuse?: boolean): ToolDeps {
  return {
    fs: nodeWorkspaceFs,
    roots: [root],
    proposeEdit: (proposal) => {
      proposals.push(proposal);
      return Promise.resolve("applied");
    },
    ...(refuse === undefined ? {} : { refuseLeftOutText: refuse }),
  };
}

describe("the panel's note in place of an edit's text", () => {
  it("is what the history carries for a long edit text, and only that", () => {
    const long = "x".repeat(500);
    const masked = maskedArguments(
      "propose_edit",
      JSON.stringify({ path: "a.txt", old_text: long, new_text: long }),
      100_000,
    );
    const fields = JSON.parse(masked) as { old_text: string; new_text: string };
    assert.equal(isLeftOutText(fields.old_text), true, fields.old_text);
    assert.equal(isLeftOutText(fields.new_text), true);
    for (const text of [
      "one",
      "",
      "[edit text of x characters left out]",
      "see [edit text of 5 characters left out]",
    ]) {
      assert.equal(isLeftOutText(text), false, text);
    }
    assert.equal(isLeftOutText("  [edit text of 1738 characters left out]"), true);
  });

  it("is refused with its true reason when the option is on, and nothing is applied", async () => {
    proposals.length = 0;
    const note = "[edit text of 40 characters left out]";
    for (const args of [
      { path: "a.txt", old_text: note, new_text: "x" },
      { path: "a.txt", old_text: "two", new_text: note },
      { path: "a.txt", old_text: note, new_text: note },
    ]) {
      const outcome = await runToolCall("propose_edit", JSON.stringify(args), deps(true));
      assert.equal(outcome.status, "failed");
      assert.equal(outcome.reason, "invalid_arguments");
      assert.equal(outcome.result, LEFT_OUT_EDIT_RESULT);
    }
    assert.deepEqual(proposals, []);
    assert.match(LEFT_OUT_EDIT_RESULT, /read_file/);
    assert.equal(/[^\x20-\x7e]/.test(LEFT_OUT_EDIT_RESULT), false);
  });

  it("changes nothing for a real edit, with the option on", async () => {
    proposals.length = 0;
    const outcome = await runToolCall(
      "propose_edit",
      JSON.stringify({ path: "a.txt", old_text: "two", new_text: "2" }),
      deps(true),
    );
    assert.equal(outcome.status, "accepted");
    assert.equal(proposals.length, 1);
  });

  it("is a text not found, as before, when the option is off or absent", async () => {
    const note = "[edit text of 40 characters left out]";
    for (const choice of [undefined, false]) {
      const outcome = await runToolCall(
        "propose_edit",
        JSON.stringify({ path: "a.txt", old_text: note, new_text: "x" }),
        deps(choice),
      );
      assert.equal(outcome.status, "failed");
      assert.equal(outcome.reason, "text_not_found");
    }
    assert.equal(REFUSE_LEFT_OUT_TEXT, false);
  });

  it("is on in the panel; the bench turns it on with --step4 left-out, so it is measured alone", () => {
    assert.match(readText("src/panel.ts"), /\brefuseLeftOutText: true,/);
    const bench = readText("test/bench/context-bench.ts");
    assert.match(bench, /refuseLeftOutText: step4\.has\("left-out"\),/);
    assert.match(bench, /step4: \{ type: "string", default: "" \}/);
  });
});
