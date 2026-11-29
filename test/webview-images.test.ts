/**
 * The webview's images (Lot P2a), run in the fake document: the attach button (disabled with its
 * tooltip for a model without vision), a pasted image read and posted, the refusals of a paste,
 * the images waiting above the composer with their remove buttons, the images of a message, the
 * bytes kept only while a state shows them, and the page's fourth icon set.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { describe, it } from "node:test";
import { PANEL } from "../src/messages";
import { CODE_ICONS, ICONS, IMAGE_ICONS, TOOL_ICONS, newNonce, panelHtml } from "../src/page";
import { MAX_MESSAGE_CHARS, type ViewState } from "../src/protocol";
import { labels } from "../src/session";
import { FakeElement, fakeWindow, type FakeWindow } from "./support/fake-dom";
import { SIGNATURES, imageBytes } from "./support/images";
import { readText } from "./support/repo";

const SCRIPT = readText("media/panel.js");
const MAX_IMAGE = 1000;

interface Drawing {
  decoded: number;
  drawn: number;
}

/** The script in the fake document; with `canDraw`, a fake bitmap decoder and canvas context. */
function start(canDraw = false): { page: FakeWindow; drawing: Drawing } {
  const page = fakeWindow();
  const drawing: Drawing = { decoded: 0, drawn: 0 };
  page.sandbox["btoa"] = btoa;
  page.sandbox["Uint8Array"] = Uint8Array;
  if (canDraw) {
    page.sandbox["atob"] = atob;
    page.sandbox["Blob"] = Blob;
    page.sandbox["createImageBitmap"] = () => {
      drawing.decoded += 1;
      return Promise.resolve({ width: 200, height: 100, close: () => undefined });
    };
    const prototype = FakeElement.prototype as unknown as { getContext?: () => unknown };
    prototype.getContext = () => ({
      drawImage: () => {
        drawing.drawn += 1;
      },
    });
  }
  vm.runInNewContext(SCRIPT, page.sandbox);
  page.receive({
    type: "labels",
    labels: labels(),
    maxChars: MAX_MESSAGE_CHARS,
    tooLong: PANEL.tooLong(MAX_MESSAGE_CHARS),
    maxImageBytes: MAX_IMAGE,
  });
  return { page, drawing };
}

function state(overrides: Partial<ViewState> = {}): ViewState {
  return {
    conversationId: undefined,
    turns: [],
    phase: "idle",
    since: undefined,
    models: ["cabinet-chat", "cabinet-code"],
    model: "cabinet-code",
    history: [],
    notice: undefined,
    draft: undefined,
    ...overrides,
  };
}

function one(page: FakeWindow, className: string): FakeElement {
  const found = page.app.byClass(className)[0];
  assert.ok(found !== undefined, className);
  return found;
}

function iconOf(element: FakeElement): string | null {
  const svg = element.children[0];
  return svg instanceof FakeElement ? svg.getAttribute("data-icon") : null;
}

interface PastedFile {
  type: string;
  size: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}

function pasted(
  type: string,
  bytes: Uint8Array,
): { kind: string; type: string; getAsFile(): PastedFile } {
  return {
    kind: "file",
    type,
    getAsFile: () => ({
      type,
      size: bytes.length,
      arrayBuffer: () => Promise.resolve(new Uint8Array(bytes).buffer),
    }),
  };
}

function paste(page: FakeWindow, items: unknown[]): { prevented: boolean } {
  const outcome = { prevented: false };
  one(page, "input").dispatch("paste", {
    clipboardData: { items },
    preventDefault: () => {
      outcome.prevented = true;
    },
  });
  return outcome;
}

const tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

describe("the attach button", () => {
  it("is disabled with its tooltip for a model without vision", () => {
    const { page } = start();
    page.receive({ type: "state", state: state() });
    const attach = one(page, "attach");
    assert.equal(iconOf(attach), "attach");
    // Greyed out by its attribute, never `disabled`: the editor shows no tooltip on a disabled
    // button (seen in the P2a run, lesson 34).
    assert.equal(attach.disabled, false);
    assert.equal(attach.getAttribute("aria-disabled"), "true");
    assert.equal(attach.title, PANEL.attachNeedsVision);
    assert.equal(attach.getAttribute("aria-label"), PANEL.attachNeedsVision);
    attach.dispatch("click");
    assert.equal(
      page.posted.some((message) => (message as { type: string }).type === "pickImage"),
      false,
    );
  });

  it("asks the extension for the file dialog with a model that can see", () => {
    const { page } = start();
    page.receive({ type: "state", state: state({ vision: true }) });
    const attach = one(page, "attach");
    assert.equal(attach.disabled, false);
    assert.equal(attach.getAttribute("aria-disabled"), "false");
    assert.equal(attach.title, PANEL.attach);
    assert.equal(attach.textContent, "");
    attach.dispatch("click");
    assert.deepEqual(page.posted[page.posted.length - 1], { type: "pickImage" });
  });
});

describe("a pasted image", () => {
  it("is read and posted as base64 text with its type, and nothing else is pasted", async () => {
    const { page } = start();
    page.receive({ type: "state", state: state({ vision: true }) });
    const bytes = imageBytes(SIGNATURES.png);
    const outcome = paste(page, [pasted("image/png", bytes)]);
    assert.equal(outcome.prevented, true);
    await tick();
    assert.deepEqual(page.posted[page.posted.length - 1], {
      type: "attachImage",
      mediaType: "image/png",
      data: bytes.toString("base64"),
    });
  });

  it("is refused with a short note for a model without vision, another type or too large", async () => {
    const cases: [Partial<ViewState>, ReturnType<typeof pasted>, string][] = [
      [{}, pasted("image/png", imageBytes(SIGNATURES.png)), PANEL.attachNeedsVision],
      [{ vision: true }, pasted("image/bmp", Buffer.from("BM")), PANEL.imageType],
      [{ vision: true }, pasted("image/png", Buffer.alloc(MAX_IMAGE + 1)), PANEL.imageTooLarge],
    ];
    for (const [overrides, item, note] of cases) {
      const { page } = start();
      page.receive({ type: "state", state: state(overrides) });
      const before = page.posted.length;
      assert.equal(paste(page, [item]).prevented, true);
      await tick();
      assert.equal(page.posted.length, before, note);
      assert.equal(one(page, "local-error").textContent, note);
      assert.equal(one(page, "local-error").hidden, false);
    }
  });

  it("leaves a paste of text to the input", () => {
    const { page } = start();
    page.receive({ type: "state", state: state({ vision: true }) });
    const before = page.posted.length;
    const outcome = paste(page, [{ kind: "string", type: "text/plain", getAsFile: () => null }]);
    assert.equal(outcome.prevented, false);
    assert.equal(page.posted.length, before);
  });
});

describe("the images drawn", () => {
  it("wait above the composer, each with a remove button that names its place", () => {
    const { page } = start();
    page.receive({
      type: "images",
      images: [{ key: "pending:1", mediaType: "image/png", data: "iVBORw0K" }],
    });
    page.receive({
      type: "state",
      state: state({
        vision: true,
        attachments: [
          { key: "pending:1", mediaType: "image/png" },
          { key: "pending:2", mediaType: "image/gif" },
        ],
      }),
    });
    const strip = one(page, "attachments");
    assert.equal(strip.hidden, false);
    assert.equal(strip.children.length, 2);
    const removes = page.app.byClass("attachment-remove");
    assert.equal(iconOf(removes[1] as FakeElement), "reject");
    assert.equal((removes[1] as FakeElement).title, PANEL.removeImage);
    (removes[1] as FakeElement).dispatch("click");
    assert.deepEqual(page.posted[page.posted.length - 1], { type: "removeAttachment", index: 1 });
    // Without a decoder (this fake document) an image shows as an icon; without bytes, as missing.
    const chips = page.app.byClass("image-chip");
    assert.deepEqual(
      chips.map((chip) => [chip.className, chip.title]),
      [
        ["image-chip", PANEL.image],
        ["image-chip missing", PANEL.imageMissing],
      ],
    );
    page.receive({ type: "state", state: state({ vision: true }) });
    assert.equal(one(page, "attachments").hidden, true);
  });

  it("are drawn on a canvas from their bytes, decoded once, and forgotten when no state shows them", async () => {
    const { page, drawing } = start(true);
    const image = { key: "c1:1.png", mediaType: "image/png" as const };
    const turn = { role: "user" as const, text: "look", images: [image] };
    page.receive({
      type: "images",
      images: [{ ...image, data: imageBytes(SIGNATURES.png).toString("base64") }],
    });
    page.receive({ type: "state", state: state({ turns: [turn] }) });
    await tick();
    page.receive({ type: "state", state: state({ turns: [turn] }) });
    await tick();
    const canvas = one(page, "thumb");
    assert.equal(canvas.getAttribute("aria-label"), PANEL.image);
    assert.equal(canvas.style["height"], "96px");
    assert.equal(canvas.style["width"], "192px");
    assert.equal(drawing.decoded, 1, "decoded once");
    assert.equal(drawing.drawn, 2, "drawn in both states");
    const userNode = page.app.byClass("user")[0] as FakeElement;
    assert.equal((userNode.children[0] as FakeElement).className, "user-images");
    page.receive({ type: "state", state: state() });
    page.receive({ type: "state", state: state({ turns: [turn] }) });
    assert.equal(page.app.byClass("thumb").length, 0);
    assert.equal(one(page, "image-chip").title, PANEL.imageMissing);
    delete (FakeElement.prototype as unknown as { getContext?: unknown }).getContext;
  });

  it("show the image tool's line with its own icon", () => {
    const { page } = start();
    page.receive({
      type: "state",
      state: state({
        turns: [
          { role: "user", text: "look" },
          {
            role: "assistant",
            model: "cabinet-code",
            blocks: [],
            pending: false,
            note: "none",
            failure: undefined,
            steps: [
              {
                blocks: [],
                calls: [
                  {
                    icon: "image",
                    label: "View",
                    target: "docs/diagram.png",
                    status: "done",
                    note: "shown to the model",
                  },
                ],
              },
            ],
          },
        ],
      }),
    });
    const mark = one(page, "tool-icon");
    assert.equal(iconOf(mark), "image");
  });
});

describe("the page's icons of images", () => {
  it("are plain paths in a fourth hidden element, the other three unchanged", () => {
    const html = panelHtml({
      cspSource: "vscode-webview://abc",
      nonce: newNonce(),
      scriptUri: "vscode-webview://abc/media/panel.js",
      styleUri: "vscode-webview://abc/media/panel.css",
    });
    const block = /<div id="image-icons" hidden>([\s\S]*?)<\/div>/.exec(html);
    assert.ok(block !== null);
    const names = [...(block[1] ?? "").matchAll(/<svg data-icon="([a-z]+)"/g)].map((m) => m[1]);
    assert.deepEqual(names, ["attach", "image"]);
    assert.deepEqual(Object.keys(IMAGE_ICONS), names);
    for (const pathData of Object.values(IMAGE_ICONS)) {
      assert.match(pathData, /^[MmLlHhVvZzAaCc0-9 .,-]+$/);
    }
    assert.deepEqual(
      [Object.keys(ICONS).length, Object.keys(TOOL_ICONS).length, Object.keys(CODE_ICONS).length],
      [6, 8, 1],
    );
  });
});
