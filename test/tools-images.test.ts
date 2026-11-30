/**
 * The tool `view_image` (Lot P2a): its definition and the system prompt's sentence only when it is
 * offered, its argument check, its runner on a real temporary folder, the neutrality of every new
 * text the model reads, and the log's new fields (counts only).
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { formatCallLine, toolNamesForLog, type CallRecord } from "../src/log";
import { TOOL_NOTES } from "../src/messages";
import {
  IMAGE_LEFT_OUT_TEXT,
  SYSTEM_PROMPT,
  TOOL_DEFINITIONS,
  TOOL_IMAGES_TEXT,
  VIEW_IMAGE,
  VIEW_IMAGE_DEFINITION,
  VIEW_IMAGE_PROMPT,
  parseToolCall,
  runToolCall,
  systemPromptFor,
  targetOf,
  toolDefinitionsFor,
  type ToolDeps,
} from "../src/tools";
import { nodeWorkspaceFs } from "../src/workspace";
import { SIGNATURES, imageBytes } from "./support/images";

let parent: string;
let root: string;

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-tool-img-")));
  root = path.join(parent, "project");
  await fs.mkdir(root, { recursive: true });
  await fs.writeFile(path.join(root, "diagram.webp"), imageBytes(SIGNATURES.webp));
  await fs.writeFile(path.join(root, "notes.txt"), "plain text\n");
});

after(async () => {
  await fs.rm(parent, { recursive: true, force: true });
});

function deps(imageTool: boolean): ToolDeps {
  return {
    fs: nodeWorkspaceFs,
    roots: [root],
    proposeEdit: () => Promise.resolve("rejected"),
    imageTool,
  };
}

describe("the image tool's definition", () => {
  it("is added to the four only for a model that can see", () => {
    assert.equal(toolDefinitionsFor(false), TOOL_DEFINITIONS);
    assert.deepEqual(toolDefinitionsFor(true), [...TOOL_DEFINITIONS, VIEW_IMAGE_DEFINITION]);
    assert.equal(VIEW_IMAGE_DEFINITION.function.name, VIEW_IMAGE);
    assert.match(VIEW_IMAGE, /^[A-Za-z0-9_.:/-]{1,128}$/);
    assert.deepEqual(
      (VIEW_IMAGE_DEFINITION.function.parameters as { required: string[] }).required,
      ["path"],
    );
  });

  it("adds one short sentence to the system prompt, only when it is offered", () => {
    assert.equal(systemPromptFor(false), SYSTEM_PROMPT);
    assert.equal(systemPromptFor(true), `${SYSTEM_PROMPT} ${VIEW_IMAGE_PROMPT}`);
    assert.ok(VIEW_IMAGE_PROMPT.length <= 80);
    assert.ok(VIEW_IMAGE_PROMPT.includes(VIEW_IMAGE));
  });

  it("keeps every new text the model reads neutral about who the user is", () => {
    const FORBIDDEN =
      /cabinet|lawyer|attorney|avocat|legal|law firm|notary|doctor|medical|patient|client file|accountant|bank|company|firm|office|employee|assistant cabinet/i;
    for (const text of [
      JSON.stringify(VIEW_IMAGE_DEFINITION),
      VIEW_IMAGE_PROMPT,
      TOOL_IMAGES_TEXT,
      IMAGE_LEFT_OUT_TEXT,
    ]) {
      assert.equal(FORBIDDEN.test(text), false, text);
    }
  });
});

describe("a call to view_image", () => {
  it("is an unknown tool when it was not offered, and named among the tools when it was", () => {
    const refused = parseToolCall(VIEW_IMAGE, '{"path":"a.png"}');
    assert.ok(!refused.ok && refused.reason === "unknown_tool");
    assert.equal(refused.result.includes(VIEW_IMAGE), false);
    const other = parseToolCall("run_command", "{}", true);
    assert.ok(!other.ok);
    assert.match(
      other.result,
      /read_file, list_files, search_text, propose_edit, find_files, outline, find_symbol, view_image/,
    );
    assert.deepEqual(parseToolCall(VIEW_IMAGE, '{"path":"a.png"}', true), {
      ok: true,
      request: { tool: "view_image", path: "a.png" },
    });
    for (const args of ["{not json", '{"path":""}', '{"path":5}', "{}"]) {
      const parsed = parseToolCall(VIEW_IMAGE, args, true);
      assert.ok(!parsed.ok && parsed.reason === "invalid_arguments", args);
    }
    assert.equal(targetOf(VIEW_IMAGE, '{"path":" docs/a.png "}'), "docs/a.png");
  });

  it("reads the image, says it follows, and gives its bytes to the loop", async () => {
    const outcome = await runToolCall(VIEW_IMAGE, '{"path":"diagram.webp"}', deps(true));
    assert.equal(outcome.status, "done");
    assert.equal(outcome.note, TOOL_NOTES.imageShown);
    assert.match(outcome.result, /^Image diagram\.webp \(image\/webp, \d+ bytes\)/);
    assert.equal(outcome.image?.mediaType, "image/webp");
    assert.deepEqual(Buffer.from(outcome.image?.bytes ?? []), imageBytes(SIGNATURES.webp));
  });

  it("refuses a file that is not an image, a path outside, and a call not offered", async () => {
    const text = await runToolCall(VIEW_IMAGE, '{"path":"notes.txt"}', deps(true));
    assert.deepEqual([text.status, text.reason], ["failed", "not_an_image"]);
    assert.equal(text.image, undefined);
    assert.equal(text.note, TOOL_NOTES.reason("not_an_image"));
    const outside = await runToolCall(VIEW_IMAGE, '{"path":"../x.png"}', deps(true));
    assert.equal(outside.reason, "outside_workspace");
    const notOffered = await runToolCall(VIEW_IMAGE, '{"path":"diagram.webp"}', deps(false));
    assert.equal(notOffered.reason, "unknown_tool");
  });
});

describe("the log of images", () => {
  const NOW = new Date("2026-11-29T10:00:00.000Z");

  it("names view_image and writes the count of images and their bytes of a request", () => {
    assert.deepEqual(toolNamesForLog(["view_image", "view_images"]), ["view_image", "other"]);
    assert.equal(
      formatCallLine(
        {
          call: "chat",
          status: 200,
          durationMs: 9,
          alias: "m",
          step: 2,
          images: 3,
          imageBytes: 4096,
        },
        NOW,
      ),
      "2026-11-29T10:00:00.000Z call=chat status=200 ms=9 alias=m images=3 image_bytes=4096 step=2",
    );
    assert.equal(
      formatCallLine(
        {
          call: "tool",
          durationMs: 1,
          tool: "view_image",
          outcome: "failed",
          reason: "not_an_image",
        },
        NOW,
      ),
      "2026-11-29T10:00:00.000Z call=tool ms=1 tool=view_image outcome=failed reason=not_an_image",
    );
  });

  it("drops an image count that could carry text", () => {
    const hostile = {
      call: "chat",
      durationMs: 1,
      images: "data:image/png;base64,SECRET",
      imageBytes: -5,
    } as unknown as CallRecord;
    assert.equal(formatCallLine(hostile, NOW), "2026-11-29T10:00:00.000Z call=chat ms=1");
  });
});
