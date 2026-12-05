/**
 * The bench's tasks 20 to 22 (Lot P2f): the project each run writes, what the references of each
 * question give the model in a 32 768-token window, and the answers' checks. The bench itself is
 * never run here (it needs a server).
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import { after, before, describe, it } from "node:test";
import {
  inspectMention,
  mentionBudget,
  parseMentions,
  planMentions,
  uniqueMentions,
} from "../src/mentions";
import { nodeWorkspaceFs } from "../src/workspace";
import {
  checkMentionAnswer,
  MAX_BACKOFF_LINE,
  MENTION_TASKS,
  MENTION_TASK_NUMBERS,
  writeMentionProject,
} from "./bench/mention-task";

let project: string;

before(() => {
  project = writeMentionProject();
});

after(async () => {
  await fs.rm(project, { recursive: true, force: true });
});

async function planOf(task: number) {
  const items = [];
  for (const token of uniqueMentions(parseMentions(MENTION_TASKS[task]?.with ?? ""))) {
    items.push(await inspectMention(nodeWorkspaceFs, [project], token, false));
  }
  return planMentions(items, {
    budget: mentionBudget(32_768, 2),
    vision: false,
    imagesUsed: 0,
    imagesMax: 4,
  });
}

describe("the mention tasks' project", () => {
  it("holds the value of task 21 at the line the check expects, and is far above a mention's share", async () => {
    const text = await fs.readFile(`${project}/src/transport-config.ts`, "utf8");
    const lines = text.split("\n");
    assert.equal(lines[MAX_BACKOFF_LINE - 1], "export const MAX_BACKOFF_MS = 45000;");
    assert.ok(text.length > 80_000);
  });

  it("gives, in a 32k window, the small file whole, the large file as a pointer, the folder and the range", async () => {
    const small = await planOf(20);
    assert.deepEqual(
      small.records.map((record) => record.state),
      ["whole"],
    );
    const large = await planOf(21);
    assert.deepEqual(
      large.records.map((record) => record.state),
      ["pointer"],
    );
    assert.equal(large.records[0]?.body, undefined);
    const both = await planOf(22);
    assert.deepEqual(
      both.records.map((record) => [record.kind, record.state]),
      [
        ["folder", "whole"],
        ["file", "whole"],
      ],
    );
    assert.match(both.records[1]?.body ?? "", /10\texport function lineTotal/);
    assert.equal((both.records[1]?.body ?? "").includes("15\t"), false);
  });

  it("asks the same question with and without the references", () => {
    for (const number of MENTION_TASK_NUMBERS) {
      const pair = MENTION_TASKS[number];
      assert.ok(pair !== undefined && pair.with.includes("@"));
      assert.equal(pair.without.includes("@"), false);
    }
  });
});

describe("the mention tasks' checks", () => {
  it("scores task 20 on the rate and the quantity", () => {
    assert.equal(checkMentionAnswer(20, "15% from 20 items").score, "right");
    assert.equal(checkMentionAnswer(20, "It gives 0.15 off.").score, "partial");
    assert.equal(checkMentionAnswer(20, "I do not know.").score, "wrong");
  });

  it("scores task 21 on the value and the line", () => {
    assert.equal(checkMentionAnswer(21, `45000 ms, line ${MAX_BACKOFF_LINE}`).score, "right");
    assert.equal(checkMentionAnswer(21, "45,000").score, "partial");
    assert.equal(checkMentionAnswer(21, "30000 on line 3").score, "wrong");
  });

  it("scores task 22 on the file and the computation", () => {
    const right =
      "slugify is in src/util/slug.ts. Lines 10 to 14 compute lineTotal: the price with the bulk discount rate and the tax.";
    assert.equal(checkMentionAnswer(22, right).score, "right");
    assert.equal(checkMentionAnswer(22, "It is in slug.ts.").score, "partial");
  });
});
