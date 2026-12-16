/**
 * The image rules of Lot P2a: the type read from the first bytes, an image file of the workspace
 * (a real temporary folder: inside, outside, a symbolic link that leads outside, too large, wrong
 * signature), and the webview's image messages validated by `protocol` (hostile, oversized, wrong
 * type, bad base64).
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import {
  MAX_ATTACHMENTS,
  MAX_IMAGE_DATA_CHARS,
  base64Bytes,
  parseWebviewMessage,
} from "../src/protocol";
import {
  IMAGE_MEDIA_TYPES,
  MAX_IMAGE_BYTES,
  WorkspaceError,
  imageTypeOf,
  isImageMediaType,
  nodeWorkspaceFs,
  readWorkspaceImage,
} from "../src/workspace";
import { SIGNATURES, imageBytes } from "./support/images";
import { NO_LINKS, tryLink } from "./support/links";

let parent: string;
let root: string;
let links = false;

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-images-")));
  root = path.join(parent, "project");
  await fs.mkdir(path.join(root, "docs"), { recursive: true });
  await fs.writeFile(path.join(root, "docs", "shot.png"), imageBytes(SIGNATURES.png));
  await fs.writeFile(path.join(root, "docs", "photo.jpg"), imageBytes(SIGNATURES.jpeg));
  // A text file named like a picture: the name is never trusted.
  await fs.writeFile(path.join(root, "docs", "fake.png"), "not a picture\n");
  // A real picture named like text: the bytes decide.
  await fs.writeFile(path.join(root, "docs", "picture.txt"), imageBytes(SIGNATURES.gif89));
  await fs.writeFile(path.join(parent, "outside.png"), imageBytes(SIGNATURES.png));
  links = await tryLink(path.join(parent, "outside.png"), path.join(root, "docs", "link.png"));
  const big = Buffer.alloc(MAX_IMAGE_BYTES + 1);
  Buffer.from(SIGNATURES.png).copy(big);
  await fs.writeFile(path.join(root, "docs", "big.png"), big);
});

after(async () => {
  await fs.rm(parent, { recursive: true, force: true });
});

async function refusal(requested: string): Promise<string> {
  try {
    await readWorkspaceImage(nodeWorkspaceFs, [root], requested);
  } catch (error) {
    assert.ok(error instanceof WorkspaceError);
    assert.equal(error.message, error.reason, "the error holds the reason only, never a path");
    return error.reason;
  }
  assert.fail(`${requested} was read`);
}

describe("the type of an image", () => {
  it("is read from the first bytes, for the four types the server accepts", () => {
    assert.deepEqual(IMAGE_MEDIA_TYPES, ["image/png", "image/jpeg", "image/webp", "image/gif"]);
    assert.equal(imageTypeOf(imageBytes(SIGNATURES.png)), "image/png");
    assert.equal(imageTypeOf(imageBytes(SIGNATURES.jpeg)), "image/jpeg");
    assert.equal(imageTypeOf(imageBytes(SIGNATURES.gif87)), "image/gif");
    assert.equal(imageTypeOf(imageBytes(SIGNATURES.gif89)), "image/gif");
    assert.equal(imageTypeOf(imageBytes(SIGNATURES.webp)), "image/webp");
  });

  it("is nothing for other bytes, a cut signature or another RIFF file", () => {
    assert.equal(imageTypeOf(Buffer.from("plain text")), undefined);
    assert.equal(imageTypeOf(new Uint8Array()), undefined);
    assert.equal(imageTypeOf(Buffer.from(SIGNATURES.png.slice(0, 7))), undefined);
    assert.equal(imageTypeOf(Buffer.from([0x47, 0x49, 0x46, 0x38, 0x38, 0x61])), undefined);
    const wave = [0x52, 0x49, 0x46, 0x46, 0x10, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45];
    assert.equal(imageTypeOf(Buffer.from(wave)), undefined, "a RIFF file that is not WebP");
    assert.equal(imageTypeOf(Buffer.from([0x42, 0x4d, 0x00, 0x00])), undefined, "BMP");
  });

  it("names only the four media types", () => {
    for (const type of IMAGE_MEDIA_TYPES) {
      assert.equal(isImageMediaType(type), true);
    }
    for (const other of ["image/bmp", "image/svg+xml", "text/plain", "", 5, null, "IMAGE/PNG"]) {
      assert.equal(isImageMediaType(other), false, String(other));
    }
  });
});

describe("an image file of the workspace", () => {
  it("is read inside the folder, its type from its bytes, not from its name", async () => {
    const png = await readWorkspaceImage(nodeWorkspaceFs, [root], "docs/shot.png");
    assert.equal(png.display, "docs/shot.png");
    assert.equal(png.mediaType, "image/png");
    assert.deepEqual(Buffer.from(png.bytes), imageBytes(SIGNATURES.png));
    const named = await readWorkspaceImage(nodeWorkspaceFs, [root], "docs/picture.txt");
    assert.equal(named.mediaType, "image/gif");
    const absolute = await readWorkspaceImage(
      nodeWorkspaceFs,
      [root],
      path.join(root, "docs", "photo.jpg"),
    );
    assert.equal(absolute.mediaType, "image/jpeg");
  });

  it("is refused outside the folder, too large, or not an image", async () => {
    assert.equal(await refusal("../outside.png"), "outside_workspace");
    assert.equal(await refusal(path.join(parent, "outside.png")), "outside_workspace");
    assert.equal(await refusal("docs/big.png"), "too_large");
    assert.equal(await refusal("docs/fake.png"), "not_an_image");
    assert.equal(await refusal("docs"), "not_a_file");
    assert.equal(await refusal("docs/missing.png"), "not_found");
    assert.equal(await refusal(`a${String.fromCharCode(0)}b.png`), "invalid_path");
  });

  it("is refused through a symbolic link that leads outside", async (t) => {
    if (!links) {
      t.skip(NO_LINKS);
      return;
    }
    assert.equal(await refusal("docs/link.png"), "outside_workspace");
  });

  it("checks the size before reading the bytes", async () => {
    let reads = 0;
    const counting = {
      ...nodeWorkspaceFs,
      readFile: (target: string) => {
        reads += 1;
        return nodeWorkspaceFs.readFile(target);
      },
    };
    await assert.rejects(readWorkspaceImage(counting, [root], "docs/big.png"));
    assert.equal(reads, 0);
  });
});

describe("the webview's image messages", () => {
  const png = imageBytes(SIGNATURES.png).toString("base64");

  it("accept a pasted image of one of the four types, as well-formed base64", () => {
    assert.deepEqual(
      parseWebviewMessage({ type: "attachImage", mediaType: "image/png", data: png }),
      {
        type: "attachImage",
        mediaType: "image/png",
        data: png,
      },
    );
    assert.deepEqual(parseWebviewMessage({ type: "pickImage" }), { type: "pickImage" });
    assert.deepEqual(parseWebviewMessage({ type: "removeAttachment", index: 0 }), {
      type: "removeAttachment",
      index: 0,
    });
    assert.deepEqual(
      parseWebviewMessage({ type: "removeAttachment", index: MAX_ATTACHMENTS - 1 }),
      { type: "removeAttachment", index: MAX_ATTACHMENTS - 1 },
    );
  });

  it("drop hostile, oversized, mistyped and malformed ones", () => {
    const oversized = "A".repeat(MAX_IMAGE_DATA_CHARS + 4);
    const justOver = "A".repeat(Math.ceil((MAX_IMAGE_BYTES + 3) / 3) * 4);
    const dropped: unknown[] = [
      { type: "attachImage", mediaType: "image/bmp", data: png },
      { type: "attachImage", mediaType: "image/svg+xml", data: png },
      { type: "attachImage", mediaType: "image/png" },
      { type: "attachImage", mediaType: "image/png", data: png, name: "secret.png" },
      { type: "attachImage", mediaType: "image/png", data: "" },
      { type: "attachImage", mediaType: "image/png", data: "abc" },
      { type: "attachImage", mediaType: "image/png", data: "ab!d" },
      { type: "attachImage", mediaType: "image/png", data: "data:image/png;base64,iVBO" },
      { type: "attachImage", mediaType: "image/png", data: "ab=d" },
      { type: "attachImage", mediaType: "image/png", data: oversized },
      { type: "attachImage", mediaType: "image/png", data: justOver },
      { type: "attachImage", mediaType: "image/png", data: ["iVBO"] },
      { type: "attachImage", mediaType: 5, data: png },
      { type: "pickImage", path: "/etc/passwd" },
      { type: "removeAttachment" },
      { type: "removeAttachment", index: -1 },
      { type: "removeAttachment", index: MAX_ATTACHMENTS },
      { type: "removeAttachment", index: 1.5 },
      { type: "removeAttachment", index: "0" },
    ];
    for (const message of dropped) {
      assert.equal(parseWebviewMessage(message), undefined, JSON.stringify(message).slice(0, 90));
    }
  });

  it("measure the decoded size of base64 text", () => {
    assert.equal(base64Bytes("iVBORw=="), 4);
    assert.equal(base64Bytes("iVBORw0="), 5);
    assert.equal(base64Bytes("iVBORw0K"), 6);
    assert.equal(base64Bytes(""), undefined);
    assert.equal(base64Bytes("iVBORw="), undefined);
    assert.equal(base64Bytes("iV=ORw=="), undefined);
  });
});
