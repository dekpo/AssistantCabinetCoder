/**
 * File references with `@` (Lot P2f, D-062), the pure side: the words of a message, what the menu
 * puts in it, the budget, what a reference names on a real temporary folder, what the model receives
 * for each, and the counts of the log. No editor, no network.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { mentionBlock, MENTION_CUT, MENTION_LEAD, MENTION_LEFT_OUT } from "../src/conversation";
import {
  gaveContent,
  inspectMention,
  insertText,
  instructionRecords,
  markedRecords,
  MAX_EXAMINED,
  menuQuery,
  mentionBudget,
  mentionCounts,
  mentionLabel,
  parseMentions,
  planMentions,
  splitQuery,
  uniqueMentions,
  viewMentions,
  type Inspected,
  type PlanContext,
} from "../src/mentions";
import { nodeWorkspaceFs } from "../src/workspace";
import { imageBytes, SIGNATURES } from "./support/images";

let root: string;
let outside: string;
const FS = nodeWorkspaceFs;

before(async () => {
  root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-mentions-")));
  await fs.mkdir(path.join(root, "src", "deep"), { recursive: true });
  await fs.mkdir(path.join(root, "docs"), { recursive: true });
  const lines = Array.from({ length: 30 }, (_, index) => `line ${index + 1}`);
  await fs.writeFile(path.join(root, "src", "a.ts"), `${lines.join("\n")}\n`);
  await fs.writeFile(path.join(root, "src", "deep", "b.ts"), "export const b = 1;\n");
  await fs.writeFile(path.join(root, "src", "AGENTS.md"), "Use tabs in src.\n");
  await fs.writeFile(path.join(root, "src", "deep", "CLAUDE.md"), "Deep rules.\n");
  await fs.writeFile(path.join(root, "AGENTS.md"), "Root memory.\n");
  await fs.writeFile(path.join(root, "my file.txt"), "spaced\n");
  await fs.writeFile(path.join(root, "pic.png"), imageBytes(SIGNATURES.png));
  await fs.writeFile(path.join(root, "report.pdf"), "%PDF-1.4 not really");
  await fs.writeFile(path.join(root, "blob.bin"), Buffer.from([0, 1, 2, 255, 254, 0, 0, 9]));
  await fs.writeFile(path.join(root, "big.txt"), "x".repeat(40_000));
  await fs.writeFile(path.join(root, "mid.txt"), `${"m".repeat(100)}\n`.repeat(5));
  outside = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-mentions-out-")));
  await fs.writeFile(path.join(outside, "secret.txt"), "outside\n");
});

after(async () => {
  await fs.rm(root, { recursive: true, force: true });
  await fs.rm(outside, { recursive: true, force: true });
});

describe("the words of a message that are references", () => {
  it("reads a path, a quoted path, and lines (one or a range)", () => {
    const tokens = parseMentions(
      'look at @src/a.ts and @"my file.txt" then @src/a.ts#5-10 and @src/a.ts#7',
    );
    assert.deepEqual(
      tokens.map((token) => mentionLabel(token)),
      ["src/a.ts", "my file.txt", "src/a.ts#5-10", "src/a.ts#7"],
    );
    assert.deepEqual(tokens[2]?.range, { from: 5, to: 10 });
    assert.deepEqual(tokens[3]?.range, { from: 7, to: 7 });
    assert.equal(tokens[0]?.index, 8);
  });

  it("does not take an e-mail address, a decorator, a package scope or a home path for one", () => {
    assert.deepEqual(parseMentions("write to me@example.com"), []);
    assert.deepEqual(parseMentions("@Injectable() and @auth"), []);
    assert.deepEqual(parseMentions("install @types/node and @babel/core"), []);
    assert.deepEqual(parseMentions("see @~/secret and @~"), []);
  });

  it("takes a word after an opening bracket and drops a closing mark at its end", () => {
    const tokens = parseMentions("(see @src/a.ts), then (@docs/). Done @src/deep/b.ts.");
    assert.deepEqual(
      tokens.map((token) => token.path),
      ["src/a.ts", "docs/", "src/deep/b.ts"],
    );
  });

  it("refuses a path that holds a hash of its own, and keeps each path and lines once", () => {
    assert.deepEqual(parseMentions("@a#b/c.ts"), []);
    const tokens = uniqueMentions(parseMentions("@src/a.ts @src/a.ts @src/a.ts#2-3 @src/a.ts#2-3"));
    assert.deepEqual(
      tokens.map((token) => mentionLabel(token)),
      ["src/a.ts", "src/a.ts#2-3"],
    );
  });

  it("looks at 100 @ at most, and stays fast on a hostile text", () => {
    const many = "@x ".repeat(MAX_EXAMINED + 50) + "@src/a.ts";
    assert.deepEqual(parseMentions(many), []);
    const hostile = "@" + '"'.repeat(200_000) + " " + "@a".repeat(100_000);
    const started = Date.now();
    parseMentions(hostile);
    assert.ok(Date.now() - started < 1000);
  });
});

describe("what the menu puts in the message", () => {
  it("ends a file with a space, leaves a folder open, and quotes a name with a space or no dot", () => {
    assert.equal(insertText("src/a.ts", "file"), "@src/a.ts ");
    assert.equal(insertText("src/", "folder"), "@src/");
    assert.equal(insertText("my file.txt", "file"), '@"my file.txt" ');
    assert.equal(insertText("Makefile", "file"), '@"Makefile" ');
    assert.equal(insertText("my docs/", "folder"), '@"my docs/');
    // What it inserts is read back as the same reference.
    assert.equal(parseMentions(insertText("Makefile", "file"))[0]?.path, "Makefile");
    assert.equal(parseMentions(insertText("my file.txt", "file"))[0]?.path, "my file.txt");
  });

  it("cuts a query at its last slash, and matches as a case-insensitive substring", () => {
    assert.deepEqual(splitQuery("src/dee"), { folder: "src", name: "dee" });
    assert.deepEqual(splitQuery("readme"), { folder: "", name: "readme" });
    const query = menuQuery("ReadMe");
    assert.equal(query.matches("docs/README.md"), true);
    assert.equal(query.matches("docs/other.md"), false);
    assert.match(query.glob, /^\*\*\/\*\[rR\]\[eE\]/);
  });

  it("turns a glob character of the query into a one-character wildcard", () => {
    const query = menuQuery("a*b{c}");
    assert.equal(query.glob.includes("*b"), false);
    assert.equal(query.glob.includes("{"), false);
    assert.equal(query.matches("xa*b{c}y"), true);
    assert.equal(query.matches("xaXb{c}y"), false);
  });
});

describe("the share of the window", () => {
  it("gives a quarter of a 32k window to one message and half of that to one reference", () => {
    assert.deepEqual(mentionBudget(32_768, 2), { totalChars: 16_384, itemChars: 8_192 });
  });

  it("never goes above the reference's ceilings, and never below a floor", () => {
    const large = mentionBudget(1_000_000, 2);
    assert.equal(large.itemChars, 25_000 * 2);
    assert.ok(large.itemChars <= 256 * 1024);
    assert.ok(mentionBudget(100, 2).totalChars >= 1000);
  });
});

function context(overrides: Partial<PlanContext> = {}): PlanContext {
  return {
    budget: mentionBudget(32_768, 2),
    vision: false,
    imagesUsed: 0,
    imagesMax: 4,
    ...overrides,
  };
}

async function inspect(text: string, withBytes = true): Promise<Inspected[]> {
  const out: Inspected[] = [];
  for (const token of uniqueMentions(parseMentions(text))) {
    out.push(await inspectMention(FS, [root], token, withBytes));
  }
  return out;
}

describe("what a reference names", () => {
  it("knows a file, a folder, an image, a document, a binary file and a missing path", async () => {
    const items = await inspect("@src/a.ts @src/ @pic.png @report.pdf @blob.bin @nothing/here.ts");
    assert.deepEqual(
      items.map((item) => item.kind),
      ["file", "folder", "image", "document", "binary", "missing"],
    );
  });

  it("calls a path that leads outside the project outside, and a missing one missing", async () => {
    const items = await inspect(`@${outside}/secret.txt @../elsewhere.txt`);
    assert.deepEqual(
      items.map((item) => item.kind),
      ["outside", "missing"],
    );
  });

  it("keeps an image's bytes only when asked", async () => {
    assert.ok((await inspect("@pic.png", true))[0]?.imageBytes !== undefined);
    assert.equal((await inspect("@pic.png", false))[0]?.imageBytes, undefined);
  });
});

describe("what the model receives", () => {
  it("gives a small file whole with its lines numbered, and marks it", async () => {
    const plan = planMentions(await inspect("@src/deep/b.ts"), context());
    assert.equal(plan.records.length, 1);
    const record = plan.records[0];
    assert.equal(record?.state, "whole");
    assert.equal(record?.path, "src/deep/b.ts");
    assert.match(record?.body ?? "", /1\texport const b = 1;/);
    assert.equal(plan.withContent, 1);
    assert.equal(plan.pointers, 0);
    assert.ok(plan.chars > 0);
  });

  it("gives exactly the lines asked for, one line or a range", async () => {
    const plan = planMentions(await inspect("@src/a.ts#5-7 @src/a.ts#12"), context());
    assert.equal(plan.records[0]?.line, 5);
    assert.match(plan.records[0]?.body ?? "", /5\tline 5\n6\tline 6\n7\tline 7/);
    assert.equal((plan.records[0]?.body ?? "").includes("line 8"), false);
    assert.match(plan.records[1]?.body ?? "", /12\tline 12/);
    assert.equal((plan.records[1]?.body ?? "").includes("line 13"), false);
  });

  it("says that the lines asked for do not exist, with the file's length", async () => {
    const plan = planMentions(await inspect("@src/a.ts#400-410"), context());
    assert.equal(plan.records[0]?.state, "pointer");
    assert.match(plan.records[0]?.header ?? "", /no lines in that range; the file has 30 lines/);
  });

  it("gives a folder as list_files gives it, never the files' contents", async () => {
    const plan = planMentions(await inspect("@src/"), context());
    const record = plan.records[0];
    assert.equal(record?.kind, "folder");
    assert.match(`${record?.header}\n${record?.body}`, /a\.ts/);
    assert.equal(`${record?.header}\n${record?.body}`.includes("line 1"), false);
  });

  it("gives a pointer, with the size, for a file larger than the reference's share", async () => {
    const plan = planMentions(await inspect("@big.txt"), context());
    assert.equal(plan.records[0]?.state, "pointer");
    assert.equal(plan.records[0]?.body, undefined);
    assert.match(plan.records[0]?.header ?? "", /not included, it is larger/);
    assert.match(plan.records[0]?.header ?? "", /read_file/);
    assert.equal(plan.pointers, 1);
  });

  it("gives the first references their content and a pointer to the one that no longer fits", async () => {
    const items = await inspect("@src/a.ts @mid.txt");
    const tight = context({ budget: { totalChars: 700, itemChars: 700 } });
    const plan = planMentions(items, tight);
    assert.equal(plan.records[0]?.state, "whole");
    assert.equal(plan.records[1]?.state, "pointer");
    assert.match(plan.records[1]?.header ?? "", /already fill its share/);
  });

  it("gives pointers for a PDF, a binary file and a reference outside; none carries a body", async () => {
    const plan = planMentions(
      await inspect(`@report.pdf @blob.bin @${outside}/secret.txt`),
      context(),
    );
    assert.deepEqual(
      plan.records.map((record) => [record.kind, record.state, record.body]),
      [
        ["document", "pointer", undefined],
        ["binary", "pointer", undefined],
        ["outside", "outside", undefined],
      ],
    );
    assert.match(plan.records[0]?.header ?? "", /desktop application/);
    assert.match(plan.records[2]?.header ?? "", /outside the project folder, not read/);
    assert.equal(plan.records[2]?.path, undefined);
  });

  it("attaches an image to a model that can see, and says so to one that cannot", async () => {
    const items = await inspect("@pic.png");
    const sees = planMentions(items, context({ vision: true }));
    assert.equal(sees.images.length, 1);
    assert.equal(sees.records[0]?.state, "whole");
    assert.equal(sees.images[0]?.record, 0);
    const blind = planMentions(items, context({ vision: false }));
    assert.equal(blind.images.length, 0);
    assert.match(blind.records[0]?.header ?? "", /cannot look at images/);
    const full = planMentions(items, context({ vision: true, imagesUsed: 4 }));
    assert.equal(full.images.length, 0);
    assert.match(full.records[0]?.header ?? "", /already carries as many images/);
  });

  it("gives nothing for a path that does not exist: it stays plain text", async () => {
    const plan = planMentions(await inspect("@nothing/here.ts"), context());
    assert.deepEqual(plan.records, []);
  });

  it("notes the unsaved changes of the editor", async () => {
    const plan = planMentions(await inspect("@src/deep/b.ts"), context({ unsaved: () => true }));
    assert.equal(plan.records[0]?.unsaved, true);
    assert.equal(viewMentions(plan.records)[0]?.unsaved, true);
  });
});

describe("the instruction files of the folders referred to", () => {
  it("adds those of the folder chain, outermost first, but not the root's (the project memory)", async () => {
    const records = await instructionRecords(
      FS,
      [root],
      [{ display: "src/deep/b.ts", folder: false }],
      20_000,
    );
    assert.deepEqual(
      records.map((record) => record.path),
      ["src/AGENTS.md", "src/deep/CLAUDE.md"],
    );
    assert.match(records[0]?.body ?? "", /Use tabs in src/);
    assert.match(records[0]?.header ?? "", /Instructions of the folder src/);
    assert.equal(markedRecords(records).length, 0, "they are not marked");
  });

  it("adds each file once, and stays inside its room", async () => {
    const twice = await instructionRecords(
      FS,
      [root],
      [
        { display: "src/a.ts", folder: false },
        { display: "src", folder: true },
      ],
      20_000,
    );
    assert.equal(twice.length, 1);
    assert.deepEqual(
      await instructionRecords(FS, [root], [{ display: "src/a.ts", folder: false }], 100),
      [],
    );
  });
});

describe("the block before the message's text", () => {
  const records = [
    {
      label: "a.ts",
      kind: "file" as const,
      state: "whole" as const,
      header: "File a.ts (2 lines):",
      body: "1\tx\n2\ty",
    },
    {
      label: "big.txt",
      kind: "file" as const,
      state: "pointer" as const,
      header: "File big.txt: not included.",
    },
  ];

  it("is empty with no reference, and leads with its sentence otherwise", () => {
    assert.equal(mentionBlock(undefined), "");
    assert.equal(mentionBlock([]), "");
    const block = mentionBlock(records);
    assert.ok(block.startsWith(MENTION_LEAD));
    assert.ok(block.includes("File a.ts (2 lines):\n1\tx\n2\ty"));
    assert.ok(block.includes("File big.txt: not included."));
  });

  it("leaves a body out for an old message, and cuts a long one", () => {
    const left = mentionBlock(records, { leftOut: true });
    assert.ok(left.includes(MENTION_LEFT_OUT));
    assert.equal(left.includes("1\tx"), false);
    assert.ok(left.includes("File big.txt: not included."), "a pointer stays as it was");
    const cut = mentionBlock(records, { cut: 3 });
    assert.ok(cut.includes(MENTION_CUT));
    assert.ok(cut.includes("1\tx"));
    assert.equal(cut.includes("2\ty"), false);
  });

  it("keeps its sentences free of the product's name (the neutrality rule)", () => {
    for (const text of [MENTION_LEAD, MENTION_LEFT_OUT, MENTION_CUT]) {
      assert.equal(/office|cabinet|assistant cabinet/i.test(text), false, text);
    }
  });
});

describe("the marks and the counts", () => {
  it("shows a mark without any body, and counts what gave content and what is a pointer", async () => {
    const plan = planMentions(await inspect("@src/deep/b.ts @big.txt @report.pdf"), context());
    const marks = viewMentions(plan.records);
    assert.deepEqual(
      marks.map((mark) => [mark.label, mark.kind, mark.state]),
      [
        ["src/deep/b.ts", "file", "whole"],
        ["big.txt", "file", "pointer"],
        ["report.pdf", "document", "pointer"],
      ],
    );
    assert.equal(JSON.stringify(marks).includes("export const b"), false);
    const counts = mentionCounts(plan.records);
    assert.equal(counts?.mentions, 1);
    assert.equal(counts?.pointers, 2);
    assert.equal(mentionCounts(undefined), undefined);
    assert.equal(mentionCounts([]), undefined);
  });

  it("counts a file given whole or in part as read, and nothing else", async () => {
    const plan = planMentions(await inspect("@src/a.ts#2-3 @big.txt @src/"), context());
    assert.deepEqual(plan.records.map(gaveContent), [true, false, false]);
  });
});
