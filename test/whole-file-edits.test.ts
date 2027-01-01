/**
 * Lot R4 (D-149, step 4d): `coder-mini` rewrites a whole file at once. With the file's old text and
 * its new one, its call was out of proportion with the window (14 334, 18 268, 20 568 characters
 * for a bound of 8 192), was refused, and the model then sent back the short form the history
 * showed of its own call, whatever that form was (steps 4a and 4c). With the option on, an edit
 * with an empty `old_text` replaces a file that exists, so the same change is half as long, and the
 * refusal says so; with it off, nothing changes.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { editRisk } from "../src/modes";
import { WHOLE_FILE_EDITS } from "../src/session";
import {
  LEFT_OUT_EDIT_RESULT,
  WHOLE_FILE_ADVICE,
  oversizedCallResult,
  runToolCall,
  type EditProposal,
  type ToolDeps,
} from "../src/tools";
import { nodeWorkspaceFs, planEdit } from "../src/workspace";
import { readText } from "./support/repo";

let root: string;
const proposals: EditProposal[] = [];
const BEFORE = "one\ntwo\nthree\n";

before(async () => {
  root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-wholefile-")));
  await fs.writeFile(path.join(root, "a.txt"), BEFORE);
});

after(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

function deps(wholeFile?: boolean): ToolDeps {
  return {
    fs: nodeWorkspaceFs,
    roots: [root],
    proposeEdit: (proposal) => {
      proposals.push(proposal);
      return Promise.resolve("applied");
    },
    ...(wholeFile === undefined ? {} : { wholeFileEdits: wholeFile }),
  };
}

describe("the plan of an edit with an empty old text", () => {
  it("is refused on a file that exists, as before, without the option", () => {
    assert.deepEqual(planEdit("full", "", "y"), { ok: false, reason: "file_exists" });
    assert.deepEqual(planEdit("full", "", "y", false), { ok: false, reason: "file_exists" });
  });

  it("replaces the whole file with the option, as one change from its start to its end", () => {
    assert.deepEqual(planEdit(BEFORE, "", "1\n2\n", true), {
      ok: true,
      kind: "edit",
      before: BEFORE,
      after: "1\n2\n",
      start: 0,
      end: BEFORE.length,
    });
  });

  it("says so when the new file is the file as it is", () => {
    assert.deepEqual(planEdit(BEFORE, "", BEFORE, true), { ok: false, reason: "no_change" });
  });

  it("changes nothing else: a creation, an empty file, a replacement of some lines", () => {
    assert.deepEqual(planEdit(undefined, "", "new\n", true), planEdit(undefined, "", "new\n"));
    assert.deepEqual(planEdit("", "", "text", true), planEdit("", "", "text"));
    assert.deepEqual(planEdit(BEFORE, "two\n", "2\n", true), planEdit(BEFORE, "two\n", "2\n"));
    assert.deepEqual(planEdit(BEFORE, "x", "y", true), { ok: false, reason: "text_not_found" });
  });
});

describe("the edit that replaces a whole file", () => {
  it("is refused when the option is off or absent, and nothing is proposed", async () => {
    proposals.length = 0;
    for (const choice of [undefined, false]) {
      const outcome = await runToolCall(
        "propose_edit",
        JSON.stringify({ path: "a.txt", old_text: "", new_text: "1\n" }),
        deps(choice),
      );
      assert.equal(outcome.status, "failed");
      assert.equal(outcome.reason, "file_exists");
    }
    assert.deepEqual(proposals, []);
    assert.equal(WHOLE_FILE_EDITS, false);
  });

  it("is proposed like any edit with the option on: the user's review and risks see all of it", async () => {
    proposals.length = 0;
    const outcome = await runToolCall(
      "propose_edit",
      JSON.stringify({ path: "a.txt", old_text: "", new_text: "1\n2\n" }),
      deps(true),
    );
    assert.equal(outcome.status, "accepted");
    assert.equal(proposals.length, 1);
    const proposal = proposals[0] as EditProposal;
    assert.equal(proposal.kind, "edit");
    assert.equal(proposal.before, BEFORE);
    assert.equal(proposal.after, "1\n2\n");
    assert.equal(proposal.start, 0);
    assert.equal(proposal.end, BEFORE.length);
  });

  it("still waits for the user when it empties the file or removes many lines", () => {
    const long = "line\n".repeat(80);
    const facts = { display: "a.txt", kind: "edit" as const, read: true, start: 0 };
    assert.equal(
      editRisk({ ...facts, before: long, after: "", end: long.length, newText: "" }),
      "empties_file",
    );
    assert.equal(
      editRisk({ ...facts, before: long, after: "x\n", end: long.length, newText: "x\n" }),
      "large_deletion",
    );
    assert.equal(
      editRisk({
        ...facts,
        before: long,
        after: long + "x\n",
        end: long.length,
        newText: long + "x\n",
      }),
      undefined,
    );
  });

  it("never replaces a file by the panel's own note, whatever the other option says", async () => {
    proposals.length = 0;
    const outcome = await runToolCall(
      "propose_edit",
      JSON.stringify({
        path: "a.txt",
        old_text: "",
        new_text: "[edit text of 40 characters left out]",
      }),
      deps(true),
    );
    assert.equal(outcome.status, "failed");
    assert.equal(outcome.result, LEFT_OUT_EDIT_RESULT);
    assert.deepEqual(proposals, []);
  });
});

describe("the refusal of an edit out of proportion", () => {
  it("keeps its words without the option", () => {
    const told = oversizedCallResult("propose_edit", 14334, 8192);
    assert.equal(told, oversizedCallResult("propose_edit", 14334, 8192, false));
    assert.doesNotMatch(told, /replace the whole file/);
  });

  it("says how to replace the whole file with the option, for an edit only", () => {
    const told = oversizedCallResult("propose_edit", 14334, 8192, true);
    assert.ok(told.endsWith(WHOLE_FILE_ADVICE));
    assert.match(told, /14334 characters, more than the 8192/);
    assert.match(WHOLE_FILE_ADVICE, /empty old_text and the whole new file as new_text/);
    assert.equal(/[^\x20-\x7e]/.test(WHOLE_FILE_ADVICE), false);
    assert.equal(
      oversizedCallResult("search_text", 9000, 8192, true),
      oversizedCallResult("search_text", 9000, 8192),
    );
  });

  it("is a switch of the bench, on in the panel since Lot R6 (D-151)", () => {
    assert.match(
      readText("test/bench/context-bench.ts"),
      /wholeFileEdits: step4\.has\("whole-file"\)/,
    );
    assert.match(readText("src/panel.ts"), /wholeFileEdits: true/);
    assert.match(
      readText("src/session.ts"),
      /oversizedCallResult\([^)]*this\.wholeFileEdits,?\s*\)/,
    );
    assert.match(readText("src/session.ts"), /this\.wholeFileEdits \? \{ wholeFileEdits: true \}/);
  });
});
