/**
 * Lot R6 (D-151, D-150 points 8.4 and 8.5): two refusals of an edit that say more.
 *
 * "old_text and new_text are the same" came 22 times in R5's 104 `careful` runs; `coder-compact`
 * sent a whole file as both texts five times in one run of task 52, its reasoning holding the
 * right fix, and ended in circles. With the option, the result says that the change is not in
 * `new_text` and, where a whole file may be replaced (D-149, step 4d), how to send it alone.
 *
 * The panel's note in place of an earlier edit's text is refused as an edit's text (D-149, step
 * 4a) only in the panel's own form, "N characters"; `coder-compact` wrote it back as
 * `[edit text of 46 lines left out]`. With the option, the guard reads the forms a model invents.
 * Both are off for a session built without them (lesson 140).
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { INVENTED_LEFT_OUT_TEXT, SAME_TEXTS_ADVICE } from "../src/session";
import {
  LEFT_OUT_EDIT_RESULT,
  isLeftOutText,
  runToolCall,
  sameTextsResult,
  type EditProposal,
  type ToolDeps,
} from "../src/tools";
import { nodeWorkspaceFs } from "../src/workspace";
import { readText } from "./support/repo";

let root: string;
const proposals: EditProposal[] = [];
const BEFORE = "one\ntwo\nthree\n";
const PLAIN = "Error: old_text and new_text are the same, so nothing would change.";

before(async () => {
  root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-waysout-")));
  await fs.writeFile(path.join(root, "a.txt"), BEFORE);
});

after(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

function deps(options: Partial<ToolDeps> = {}): ToolDeps {
  return {
    fs: nodeWorkspaceFs,
    roots: [root],
    proposeEdit: (proposal) => {
      proposals.push(proposal);
      return Promise.resolve("applied");
    },
    ...options,
  };
}

const edit = (oldText: string, newText: string, options?: Partial<ToolDeps>) =>
  runToolCall(
    "propose_edit",
    JSON.stringify({ path: "a.txt", old_text: oldText, new_text: newText }),
    deps(options),
  );

describe("an edit whose two texts are the same", () => {
  it("keeps its words without the option", async () => {
    assert.equal(SAME_TEXTS_ADVICE, false);
    for (const options of [{}, { sameTextsAdvice: false }, { wholeFileEdits: true }]) {
      const outcome = await edit("two\n", "two\n", options);
      assert.equal(outcome.status, "failed");
      assert.equal(outcome.result, PLAIN);
    }
  });

  it("is told that the change is not in new_text, and what to send", async () => {
    const outcome = await edit(BEFORE, BEFORE, { sameTextsAdvice: true });
    assert.equal(outcome.status, "failed");
    assert.equal(outcome.reason, "no_change");
    assert.equal(outcome.result, sameTextsResult(false));
    assert.ok(outcome.result.startsWith(PLAIN.slice(0, 43)));
    assert.match(outcome.result, /the change you mean is not in new_text/);
    assert.doesNotMatch(outcome.result, /leave old_text empty/);
    assert.equal(proposals.length, 0);
  });

  it("names the whole file sent alone where an empty old_text replaces a file", async () => {
    const outcome = await edit(BEFORE, BEFORE, { sameTextsAdvice: true, wholeFileEdits: true });
    assert.equal(outcome.result, sameTextsResult(true));
    assert.match(
      outcome.result,
      /leave old_text empty and write the whole new file in new_text\.$/,
    );
    assert.equal(/[^\x20-\x7e]/.test(sameTextsResult(true)), false);
  });

  it("changes no other refusal", async () => {
    const missing = await edit("four\n", "4\n", { sameTextsAdvice: true });
    assert.match(missing.result, /^Error: old_text was not found in the file\./);
  });
});

describe("the panel's note written back in a form of the model's own", () => {
  const INVENTED = [
    "[edit text of 46 lines left out]",
    "  [edit text of 3 words left out]",
    "[text of 1738 characters left out]",
    "[Edit text of 12 Lines left out]\nrest",
  ];

  it("is not read by the guard without the option, as before", async () => {
    assert.equal(INVENTED_LEFT_OUT_TEXT, false);
    for (const text of INVENTED) {
      assert.equal(isLeftOutText(text), false, text);
      assert.equal(isLeftOutText(text, false), false, text);
    }
    const outcome = await edit(INVENTED[0] as string, "x", { refuseLeftOutText: true });
    assert.match(outcome.result, /^Error: old_text was not found in the file\./);
  });

  it("is read with it, with the panel's own form, and nothing else is", () => {
    for (const text of [...INVENTED, "[edit text of 1738 characters left out]"]) {
      assert.equal(isLeftOutText(text, true), true, text);
    }
    for (const text of [
      "",
      "[text left out]",
      "const a = 1; // [edit text of 46 lines left out]",
      "[edit text of many lines left out]",
      "[edit text of 46 lines]",
      "[46 lines left out]",
      "# text of 46 lines left out",
    ]) {
      assert.equal(isLeftOutText(text, true), false, text);
    }
  });

  it("is refused with the true reason, in either text, and for a whole file", async () => {
    const both = { refuseLeftOutText: true, inventedLeftOutText: true };
    const pairs: [string, string][] = [
      [INVENTED[0] as string, "x"],
      ["two\n", INVENTED[0] as string],
    ];
    for (const [oldText, newText] of pairs) {
      const outcome = await edit(oldText, newText, both);
      assert.equal(outcome.status, "failed");
      assert.equal(outcome.result, LEFT_OUT_EDIT_RESULT);
    }
    const whole = await edit("", INVENTED[0] as string, { ...both, wholeFileEdits: true });
    assert.equal(whole.result, LEFT_OUT_EDIT_RESULT);
    assert.equal(await fs.readFile(path.join(root, "a.txt"), "utf8"), BEFORE);
  });

  it("needs the guard itself: alone, the option refuses nothing", async () => {
    const outcome = await edit(INVENTED[0] as string, "x", { inventedLeftOutText: true });
    assert.match(outcome.result, /^Error: old_text was not found in the file\./);
  });
});

describe("the switches of the two refusals", () => {
  it("are the bench's words same-texts and marker-forms, off in the panel until their measure", () => {
    const bench = readText("test/bench/context-bench.ts");
    assert.match(bench, /sameTextsAdvice: r6\.has\("same-texts"\)/);
    assert.match(bench, /inventedLeftOutText: r6\.has\("marker-forms"\)/);
    const panel = readText("src/panel.ts");
    assert.doesNotMatch(panel, /sameTextsAdvice|inventedLeftOutText/);
    const session = readText("src/session.ts");
    assert.match(session, /this\.sameTextsAdvice \? \{ sameTextsAdvice: true \}/);
    assert.match(session, /this\.inventedLeftOutText \? \{ inventedLeftOutText: true \}/);
  });
});
