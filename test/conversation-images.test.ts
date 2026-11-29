/**
 * Images in a conversation (Lot P2a): their names, the request's parts (only when a turn has
 * images; a text-only request is byte-identical to the earlier lots'), the limit and the text that
 * stands for a left-out image, a tool's image in a following user message, the saved format 3
 * (format 2 still read), and the store's image files on a real temporary folder.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import {
  MAX_IMAGES_PER_REQUEST,
  agentRequestBody,
  beginTurn,
  finishAnswer,
  imageCounts,
  imagesOf,
  newConversation,
  nextImageName,
  recordCalls,
  requestBody,
  selectImages,
  type Conversation,
  type ContentPart,
  type RequestImages,
} from "../src/conversation";
import {
  HISTORY_FORMAT,
  HISTORY_FORMAT_WITH_IMAGES,
  parseConversation,
  serializeConversation,
} from "../src/history";
import { FileStore, StoreError } from "../src/store";
import { IMAGE_LEFT_OUT_TEXT, TOOL_IMAGES_TEXT } from "../src/tools";
import { SIGNATURES, imageBytes } from "./support/images";

const T0 = 1_700_000_000_000;
const ID = "mi9xk2ab-0123abcd";

function images(data: Record<string, string>, vision = true): RequestImages {
  return {
    vision,
    data: (name) => data[name],
    leftOutText: IMAGE_LEFT_OUT_TEXT,
    toolImagesText: TOOL_IMAGES_TEXT,
  };
}

/** A conversation of two text turns, then a turn with two images, its answer still coming. */
function withImages(): Conversation {
  const conversation = newConversation(ID, T0, "cabinet-code");
  beginTurn(conversation, "hello", "cabinet-code", T0 + 1);
  finishAnswer(conversation, { outcome: "complete", phase: "answering" }, T0 + 2);
  (conversation.turns[1] as { text: string }).text = "Hi.";
  beginTurn(conversation, "what is this?", "cabinet-code", T0 + 3, [
    { mediaType: "image/png", bytes: 10 },
    { mediaType: "image/jpeg", bytes: 20 },
  ]);
  return conversation;
}

describe("the images of a conversation", () => {
  it("get their names in order, numbered across the conversation", () => {
    const conversation = withImages();
    assert.deepEqual(imagesOf(conversation), [
      { name: "1.png", mediaType: "image/png", bytes: 10 },
      { name: "2.jpg", mediaType: "image/jpeg", bytes: 20 },
    ]);
    assert.equal(nextImageName(conversation, "image/webp"), "3.webp");
    finishAnswer(conversation, { outcome: "complete", phase: "answering" }, T0 + 4);
    beginTurn(conversation, "and this?", "cabinet-code", T0 + 5, [
      { mediaType: "image/gif", bytes: 5 },
    ]);
    assert.deepEqual(
      imagesOf(conversation).map((image) => image.name),
      ["1.png", "2.jpg", "3.gif"],
    );
  });

  it("leave a text-only turn without an images field", () => {
    const conversation = newConversation(ID, T0, "m");
    beginTurn(conversation, "plain", "m", T0 + 1, []);
    assert.deepEqual(conversation.turns[0], { role: "user", text: "plain", at: T0 + 1 });
  });
});

describe("the request with images", () => {
  it("is byte-identical to the earlier lots' when no turn has an image", () => {
    const conversation = newConversation(ID, T0, "m");
    beginTurn(conversation, "first", "m", T0 + 1);
    finishAnswer(conversation, { outcome: "complete", phase: "answering" }, T0 + 2);
    (conversation.turns[1] as { text: string }).text = "One.";
    beginTurn(conversation, "second", "m", T0 + 3);
    const golden = JSON.stringify(requestBody(conversation, "m"));
    assert.equal(JSON.stringify(requestBody(conversation, "m", images({}))), golden);
    assert.equal(
      golden,
      '{"model":"m","messages":[{"role":"user","content":"first"},{"role":"assistant","content":"One."},{"role":"user","content":"second"}],"stream":true,"stream_options":{"include_usage":true}}',
    );
    const agent = agentRequestBody(conversation, "m", "S", [{ type: "function" }]);
    assert.equal(
      JSON.stringify(agentRequestBody(conversation, "m", "S", [{ type: "function" }], images({}))),
      JSON.stringify(agent),
    );
  });

  it("carries the text, then each image as a data URL, only in the turns that have images", () => {
    const body = requestBody(
      withImages(),
      "cabinet-code",
      images({ "1.png": "AAAA", "2.jpg": "BBBB" }),
    );
    assert.deepEqual(body.messages, [
      { role: "user", content: "hello" },
      { role: "assistant", content: "Hi." },
      {
        role: "user",
        content: [
          { type: "text", text: "what is this?" },
          { type: "image_url", image_url: { url: "data:image/png;base64,AAAA" } },
          { type: "image_url", image_url: { url: "data:image/jpeg;base64,BBBB" } },
        ],
      },
    ]);
    assert.deepEqual(imageCounts(body), { images: 2, bytes: 6 });
  });

  it("puts a short text in place of an image the model cannot see or that is not available", () => {
    const blind = requestBody(
      withImages(),
      "m",
      images({ "1.png": "AAAA", "2.jpg": "BBBB" }, false),
    );
    const parts = (blind.messages[2] as { content: ContentPart[] }).content;
    assert.deepEqual(parts, [
      { type: "text", text: "what is this?" },
      { type: "text", text: IMAGE_LEFT_OUT_TEXT },
      { type: "text", text: IMAGE_LEFT_OUT_TEXT },
    ]);
    assert.deepEqual(imageCounts(blind), { images: 0, bytes: 0 });
    const missing = requestBody(withImages(), "m", images({ "2.jpg": "BBBB" }));
    assert.deepEqual((missing.messages[2] as { content: ContentPart[] }).content[1], {
      type: "text",
      text: IMAGE_LEFT_OUT_TEXT,
    });
  });

  it("sends the newest images within the count limit and leaves the oldest out", () => {
    const conversation = newConversation(ID, T0, "m");
    const data: Record<string, string> = {};
    for (let turn = 0; turn < 5; turn += 1) {
      beginTurn(conversation, `turn ${turn}`, "m", T0 + turn * 2, [
        { mediaType: "image/png", bytes: 3 },
        { mediaType: "image/png", bytes: 3 },
      ]);
      finishAnswer(conversation, { outcome: "complete", phase: "answering" }, T0 + turn * 2 + 1);
    }
    for (const image of imagesOf(conversation)) {
      data[image.name] = "AAAA";
    }
    const chosen = selectImages(conversation, images(data));
    assert.equal(chosen.size, MAX_IMAGES_PER_REQUEST);
    assert.equal(chosen.has("1.png"), false);
    assert.equal(chosen.has("2.png"), false);
    assert.equal(chosen.has("10.png"), true);
    const body = requestBody(conversation, "m", images(data));
    assert.equal(imageCounts(body).images, MAX_IMAGES_PER_REQUEST);
    const first = (body.messages[0] as { content: ContentPart[] }).content;
    assert.deepEqual(first.slice(1), [
      { type: "text", text: IMAGE_LEFT_OUT_TEXT },
      { type: "text", text: IMAGE_LEFT_OUT_TEXT },
    ]);
  });

  it("sends the newest images within the bytes limit", () => {
    const conversation = withImages();
    const data = { "1.png": "AAAA", "2.jpg": "BBBB" };
    const chosen = selectImages(conversation, { ...images(data), maxBytes: 25 });
    assert.deepEqual([...chosen], ["2.jpg"]);
  });

  it("puts a tool's image in a user message right after that step's results", () => {
    const conversation = newConversation(ID, T0, "cabinet-code");
    beginTurn(conversation, "look at the diagram", "cabinet-code", T0 + 1);
    const calls = recordCalls(conversation, [
      { id: "c1", name: "view_image", arguments: '{"path":"d.png"}' },
      { id: "c2", name: "read_file", arguments: '{"path":"a.py"}' },
    ]);
    const [view, read] = calls;
    assert.ok(view !== undefined && read !== undefined);
    view.result = "Image d.png (image/png, 30 bytes): it is shown in the next message.";
    view.status = "done";
    view.image = { name: "1.png", mediaType: "image/png", bytes: 30 };
    read.result = "File a.py (lines 1-1 of 1):\n1\tx";
    read.status = "done";
    const body = agentRequestBody(
      conversation,
      "cabinet-code",
      "S",
      [],
      images({ "1.png": "CCCC" }),
    );
    assert.deepEqual(
      body.messages.map((message) => message.role),
      ["system", "user", "assistant", "tool", "tool", "user"],
    );
    assert.deepEqual(body.messages[5], {
      role: "user",
      content: [
        { type: "text", text: TOOL_IMAGES_TEXT },
        { type: "image_url", image_url: { url: "data:image/png;base64,CCCC" } },
      ],
    });
    // Without the images (the earlier lots' call), the steps are sent as before.
    assert.deepEqual(
      agentRequestBody(conversation, "cabinet-code", "S", []).messages.map((m) => m.role),
      ["system", "user", "assistant", "tool", "tool"],
    );
  });
});

describe("the saved format with images", () => {
  it("is 3 for a conversation with images and reads back exactly", () => {
    const conversation = withImages();
    const text = serializeConversation(conversation);
    assert.equal((JSON.parse(text) as { format: number }).format, HISTORY_FORMAT_WITH_IMAGES);
    assert.equal(HISTORY_FORMAT_WITH_IMAGES, 3);
    assert.deepEqual(parseConversation(text), conversation);
  });

  it("stays 2 for a conversation without images, which an older version still reads", () => {
    const conversation = newConversation(ID, T0, "m");
    beginTurn(conversation, "plain", "m", T0 + 1);
    const text = serializeConversation(conversation);
    assert.equal((JSON.parse(text) as { format: number }).format, HISTORY_FORMAT);
    assert.equal(HISTORY_FORMAT, 2);
  });

  it("keeps a tool's image with its call", () => {
    const conversation = newConversation(ID, T0, "cabinet-code");
    beginTurn(conversation, "look", "cabinet-code", T0 + 1);
    const [call] = recordCalls(conversation, [
      { id: "c1", name: "view_image", arguments: '{"path":"d.png"}' },
    ]);
    assert.ok(call !== undefined);
    call.result = "Image.";
    call.status = "done";
    call.image = { name: "1.gif", mediaType: "image/gif", bytes: 9 };
    const text = serializeConversation(conversation);
    assert.equal((JSON.parse(text) as { format: number }).format, 3);
    assert.deepEqual(parseConversation(text), conversation);
  });

  it("refuses a wrong image record, format 3 without images and format 2 with them", () => {
    const good = JSON.parse(serializeConversation(withImages())) as {
      turns: Record<string, unknown>[];
    };
    const withTurnImages = (list: unknown): string =>
      JSON.stringify({
        ...good,
        turns: [good.turns[0], good.turns[1], { ...good.turns[2], images: list }],
      });
    for (const list of [
      "no",
      [],
      [{ name: "../1.png", mediaType: "image/png", bytes: 1 }],
      [{ name: "1.png", mediaType: "image/bmp", bytes: 1 }],
      [{ name: "1.jpg", mediaType: "image/png", bytes: 1 }],
      [{ name: "0.png", mediaType: "image/png", bytes: 1 }],
      [{ name: "1.png", mediaType: "image/png", bytes: -1 }],
      [{ name: "1.png", mediaType: "image/png", bytes: 9 * 1024 * 1024 }],
      [{ name: "1.png", mediaType: "image/png" }],
    ]) {
      assert.equal(parseConversation(withTurnImages(list)), undefined, JSON.stringify(list));
    }
    assert.equal(parseConversation(JSON.stringify({ ...good, format: 2 })), undefined);
    const plain = newConversation(ID, T0, "m");
    beginTurn(plain, "plain", "m", T0 + 1);
    const plainFile = JSON.parse(serializeConversation(plain)) as Record<string, unknown>;
    assert.equal(parseConversation(JSON.stringify({ ...plainFile, format: 3 })), undefined);
    assert.equal(parseConversation(JSON.stringify({ ...plainFile, format: 4 })), undefined);
  });
});

describe("the store's image files", () => {
  let root: string;

  before(async () => {
    root = path.join(await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-imgs-"))), "c");
  });

  after(async () => {
    await fs.rm(path.dirname(root), { recursive: true, force: true });
  });

  it("are written beside the conversation, read back, and removed with it", async () => {
    const store = new FileStore(root);
    const conversation = withImages();
    const png = imageBytes(SIGNATURES.png);
    await store.saveImage(ID, "1.png", png);
    await store.saveImage(ID, "2.jpg", imageBytes(SIGNATURES.jpeg));
    await store.save(conversation);
    assert.deepEqual((await fs.readdir(root)).sort(), [
      "index.json",
      `${ID}.1.png`,
      `${ID}.2.jpg`,
      `${ID}.json`,
    ]);
    if (process.platform !== "win32") {
      assert.equal((await fs.stat(path.join(root, `${ID}.1.png`))).mode & 0o777, 0o600);
    }
    assert.deepEqual(Buffer.from((await store.loadImage(ID, "1.png")) ?? []), png);
    assert.equal(await store.loadImage(ID, "3.png"), undefined);
    assert.deepEqual(await store.list(), [
      { id: ID, title: "hello", updatedAt: conversation.updatedAt },
    ]);
    // Another conversation's images stay when this one is removed.
    const other = "mi9xk2ab-89abcdef";
    await store.saveImage(other, "1.png", png);
    await store.remove(ID);
    await store.idle();
    assert.deepEqual((await fs.readdir(root)).sort(), ["index.json", `${other}.1.png`]);
  });

  it("refuse a name or an id that is not one the store makes", async () => {
    const store = new FileStore(root);
    for (const [id, name] of [
      [ID, "../x.png"],
      [ID, "1.png/../../x"],
      [ID, "1.exe"],
      [ID, "x.png"],
      ["../escape", "1.png"],
    ] as const) {
      assert.throws(() => store.imageFileOf(id, name), StoreError);
      await assert.rejects(store.saveImage(id, name, Buffer.from("x")), StoreError);
    }
  });
});
