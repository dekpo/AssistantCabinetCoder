/**
 * The panel's images enlarged, scrolled and walked (Lot P4i, D-072), run in the fake document: the
 * lines of images that scroll sideways and keep their place, the thumbnails as buttons, the
 * enlarged view (its size, its walk, how it follows the state, its keys and its focus). The fake
 * document has no layout: the sizes are played here.
 */
import assert from "node:assert/strict";
import * as vm from "node:vm";
import { afterEach, describe, it } from "node:test";
import { PANEL } from "../src/messages";
import { MAX_MESSAGE_CHARS, type ViewImage, type ViewState, type ViewTurn } from "../src/protocol";
import { labels } from "../src/session";
import { FakeElement, fakeWindow, type FakeWindow } from "./support/fake-dom";
import { SIGNATURES, imageBytes } from "./support/images";
import { readText } from "./support/repo";

const SCRIPT = readText("media/panel.js");
const DATA = imageBytes(SIGNATURES.png).toString("base64");
/** The stage of the enlarged view, as the page would lay it out. */
const STAGE = { width: 400, height: 600 };
const ROW_WIDTH = 900;

interface Bitmap {
  width: number;
  height: number;
  closed: boolean;
  close(): void;
}

interface KeyEvent {
  key: string;
  prevented: boolean;
  stopped: boolean;
}

interface Page extends FakeWindow {
  bitmaps: Bitmap[];
  /** Every drawing: the bitmap (still open when drawn) and the other arguments. */
  drawings: { bitmap: Bitmap; args: number[] }[];
  /** Plays the size observer. */
  resized(): void;
  /** A key as the page's window gets it first, before any element. */
  key(name: string, extra?: Record<string, unknown>): KeyEvent;
  focused(): FakeElement | undefined;
}

const prototype = FakeElement.prototype as unknown as Record<string, unknown>;
const plainFocus = prototype["focus"];

afterEach(() => {
  delete prototype["getContext"];
  prototype["focus"] = plainFocus;
});

/** The script in the fake document; every image decodes to `size`, or fails when it is undefined. */
function start(size: { width: number; height: number } | undefined, ratio = 1): Page {
  const page = fakeWindow();
  const bitmaps: Bitmap[] = [];
  const drawings: Page["drawings"] = [];
  const document = page.sandbox["document"] as Record<string, unknown>;
  prototype["getContext"] = () => ({
    drawImage: (bitmap: Bitmap, ...args: number[]) => {
      assert.equal(bitmap.closed, false, "a closed bitmap is never drawn");
      drawings.push({ bitmap, args });
    },
  });
  prototype["focus"] = function (this: FakeElement): void {
    document["activeElement"] = this;
  };
  page.sandbox["atob"] = atob;
  page.sandbox["Uint8Array"] = Uint8Array;
  page.sandbox["Blob"] = Blob;
  page.sandbox["createImageBitmap"] = () => {
    if (size === undefined) {
      return Promise.reject(new Error("not an image"));
    }
    const bitmap: Bitmap = {
      ...size,
      closed: false,
      close() {
        this.closed = true;
      },
    };
    bitmaps.push(bitmap);
    return Promise.resolve(bitmap);
  };
  let resized = (): void => undefined;
  page.sandbox["ResizeObserver"] = class {
    constructor(callback: () => void) {
      resized = callback;
    }
    observe(): void {
      // The test calls the callback itself.
    }
  };
  const window = page.sandbox["window"] as {
    devicePixelRatio?: number;
    addEventListener(type: string, listener: (event: unknown) => void, capture?: boolean): void;
  };
  window.devicePixelRatio = ratio;
  const listen = window.addEventListener.bind(window);
  const keys: ((event: unknown) => void)[] = [];
  window.addEventListener = (type, listener, capture) => {
    if (type === "keydown") {
      assert.equal(capture, true, "before every element's own listener");
      keys.push(listener);
    } else {
      listen(type, listener);
    }
  };
  vm.runInNewContext(SCRIPT, page.sandbox);
  page.receive({
    type: "labels",
    labels: labels(),
    maxChars: MAX_MESSAGE_CHARS,
    tooLong: PANEL.tooLong(MAX_MESSAGE_CHARS),
    maxImageBytes: 1000,
  });
  Object.assign(one(page, "viewer-stage"), {
    offsetWidth: STAGE.width,
    offsetHeight: STAGE.height,
  });
  return Object.assign(page, {
    bitmaps,
    drawings,
    resized: () => {
      resized();
    },
    key: (name: string, extra: Record<string, unknown> = {}): KeyEvent => {
      const outcome: KeyEvent = { key: name, prevented: false, stopped: false };
      for (const listener of keys) {
        listener({
          key: name,
          altKey: false,
          ctrlKey: false,
          metaKey: false,
          shiftKey: false,
          preventDefault: () => {
            outcome.prevented = true;
          },
          stopPropagation: () => {
            outcome.stopped = true;
          },
          ...extra,
        });
      }
      return outcome;
    },
    focused: () => document["activeElement"] as FakeElement | undefined,
  });
}

function state(overrides: Partial<ViewState> = {}): ViewState {
  return {
    conversationId: "c1",
    turns: [],
    phase: "idle",
    since: undefined,
    models: ["cabinet-code"],
    model: "cabinet-code",
    history: [],
    notice: undefined,
    draft: undefined,
    vision: true,
    ...overrides,
  };
}

const image = (key: string): ViewImage => ({ key, mediaType: "image/png" });
const waiting = (...numbers: number[]): ViewImage[] => numbers.map((n) => image(`pending:${n}`));
const sent = (...numbers: number[]): ViewImage[] => numbers.map((n) => image(`c1:${n}.png`));
const message = (images: ViewImage[]): ViewTurn => ({ role: "user", text: "look", images });

const tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

/** Sends the bytes of the images, then the state, and waits for the decoding. */
async function show(page: Page, images: ViewImage[], overrides: Partial<ViewState>): Promise<void> {
  if (images.length > 0) {
    page.receive({ type: "images", images: images.map((one) => ({ ...one, data: DATA })) });
  }
  page.receive({ type: "state", state: state(overrides) });
  await tick();
}

/** The fake element has no sideways scroll of its own: the script and the tests give it one. */
type Scrolled = FakeElement & { scrollLeft?: number };

function one(page: FakeWindow, className: string): Scrolled {
  const found = page.app.byClass(className)[0];
  assert.ok(found !== undefined, className);
  return found;
}

const thumbs = (page: Page): FakeElement[] => page.app.byClass("thumb-button");
const isOpen = (page: Page): boolean => !one(page, "viewer").hidden;
const place = (page: Page): string => one(page, "viewer-place").textContent;
const types = (page: Page): string[] =>
  page.posted.map((posted) => (posted as { type: string }).type);

/** Clicks an image's button, as a user would, and waits for its drawing. */
async function enlarge(page: Page, index: number): Promise<void> {
  thumbs(page)[index]?.dispatch("click");
  await tick();
}

describe("the images on one line", () => {
  it("never wrap, scroll sideways and take a fixed height (D-048)", () => {
    const css = readText("media/panel.css");
    const at = css.indexOf(".attachments,\n.user-images {");
    assert.ok(at >= 0);
    const block = css.slice(at, css.indexOf("}", at));
    assert.match(block, /overflow-x: auto;/);
    assert.match(block, /overflow-y: hidden;/);
    assert.equal(/flex-wrap/.test(block), false);
    const own = css.indexOf("\n.attachments {");
    assert.match(css.slice(own, css.indexOf("}", own)), /flex: none;/);
  });

  it("leave the waiting line as it is when a state changes none of them", async () => {
    const page = start({ width: 200, height: 100 });
    await show(page, waiting(1, 2, 3), { attachments: waiting(1, 2, 3) });
    const row = one(page, "attachments");
    row.scrollLeft = 70;
    const before = [...row.children];
    await show(page, [], { attachments: waiting(1, 2, 3), notice: "n" });
    assert.deepEqual(row.children, before, "the same elements");
    assert.equal(row.scrollLeft, 70);
  });

  it("bring a new waiting image into view, and keep the place when one is removed", async () => {
    const page = start({ width: 200, height: 100 });
    const row = one(page, "attachments");
    Object.defineProperty(row, "scrollWidth", { get: () => ROW_WIDTH });
    await show(page, waiting(1, 2), { attachments: waiting(1, 2) });
    await show(page, waiting(3), { attachments: waiting(1, 2, 3) });
    assert.equal(row.scrollLeft, ROW_WIDTH);
    row.scrollLeft = 70;
    await show(page, [], { attachments: waiting(1, 3) });
    assert.equal(row.scrollLeft, 70);
    // The remove button still names the place of its image.
    page.app.byClass("attachment-remove")[1]?.dispatch("click");
    assert.deepEqual(page.posted[page.posted.length - 1], { type: "removeAttachment", index: 1 });
  });

  it("keep their place in a message through a redraw", async () => {
    const page = start({ width: 200, height: 100 });
    const turns = [message(sent(1, 2, 3)), message(sent(4, 5))];
    await show(page, sent(1, 2, 3, 4, 5), { turns });
    (page.app.byClass("user-images")[1] as Scrolled).scrollLeft = 55;
    await show(page, [], { turns, phase: "answering" });
    const rows = page.app.byClass("user-images");
    assert.deepEqual(
      rows.map((row: Scrolled) => row.scrollLeft ?? 0),
      [0, 55],
    );
  });
});

describe("a thumbnail", () => {
  it("is a button named for what it does and for its place", async () => {
    const page = start({ width: 200, height: 100 });
    await show(page, waiting(1, 2), { attachments: waiting(1, 2) });
    const [first] = thumbs(page);
    assert.equal(first?.tagName, "BUTTON");
    assert.equal(first?.getAttribute("aria-label"), `${PANEL.enlargeImage}, 1 of 2`);
    await show(page, [], { attachments: waiting(1) });
    assert.equal(thumbs(page)[0]?.getAttribute("aria-label"), PANEL.enlargeImage);
  });

  it("keeps the shape of a very wide or very tall image: cut to the frame, not squeezed", async () => {
    for (const [size, expected] of [
      // 48 high and at most 144 wide: three times as wide as high, around the middle.
      [{ width: 2000, height: 100 }, [850, 0, 300, 100, 0, 0, 144, 48]],
      // At least 16 wide: a third as wide as high.
      [{ width: 100, height: 3000 }, [0, 1350, 100, 300, 0, 0, 16, 48]],
      [{ width: 200, height: 100 }, [0, 0, 200, 100, 0, 0, 96, 48]],
    ] as const) {
      const page = start(size);
      await show(page, waiting(1), { attachments: waiting(1) });
      const drawn = page.drawings[0]?.args.map((value) => Math.round(value));
      assert.deepEqual(drawn, expected);
    }
  });

  it("gets its focus back when its message is drawn again", async () => {
    const page = start({ width: 200, height: 100 });
    const turns = [message(sent(1, 2))];
    await show(page, sent(1, 2), { turns });
    thumbs(page)[1]?.focus();
    await show(page, [], { turns, phase: "answering" });
    assert.equal(page.focused(), thumbs(page)[1]);
  });
});

describe("the enlarged view", () => {
  it("opens over the panel as a named dialog that takes the focus, and the rest is inert", async () => {
    const page = start({ width: 200, height: 100 });
    await show(page, waiting(1), { attachments: waiting(1) });
    assert.equal(isOpen(page), false);
    await enlarge(page, 0);
    const viewer = one(page, "viewer");
    assert.equal(isOpen(page), true);
    assert.equal(viewer.getAttribute("role"), "dialog");
    assert.equal(viewer.getAttribute("aria-modal"), "true");
    assert.equal(viewer.getAttribute("aria-label"), PANEL.viewerTitle);
    assert.equal(page.focused(), viewer);
    for (const name of ["header", "turns", "attachments", "composer"]) {
      assert.equal(one(page, name).getAttribute("inert"), "", name);
    }
    // The phase is still said to screen readers.
    assert.equal(one(page, "sr-status").getAttribute("inert"), null);
    one(page, "viewer-close").dispatch("click");
    assert.equal(isOpen(page), false);
    assert.equal(one(page, "composer").getAttribute("inert"), null);
    assert.equal(page.focused(), thumbs(page)[0]);
  });

  it("fits a large image at the screen's sharpness and does not blow up a small one", async () => {
    const large = start({ width: 1600, height: 1200 }, 2);
    await show(large, waiting(1), { attachments: waiting(1) });
    await enlarge(large, 0);
    let canvas = one(large, "viewer-canvas") as unknown as {
      width: number;
      height: number;
      style: Record<string, string>;
    };
    assert.deepEqual([canvas.style["width"], canvas.style["height"]], ["400px", "300px"]);
    assert.deepEqual([canvas.width, canvas.height], [800, 600]);
    const small = start({ width: 120, height: 80 }, 2);
    await show(small, waiting(1), { attachments: waiting(1) });
    await enlarge(small, 0);
    canvas = one(small, "viewer-canvas") as unknown as typeof canvas;
    assert.deepEqual([canvas.style["width"], canvas.style["height"]], ["120px", "80px"]);
    assert.deepEqual([canvas.width, canvas.height], [120, 80], "no more pixels than the image has");
    // It is already whole: a click on it changes nothing.
    one(small, "viewer-picture").dispatch("click", { detail: 1 });
    assert.equal(canvas.style["width"], "120px");
    assert.equal(one(small, "viewer-stage").className, "viewer-stage");
  });

  it("shows the real size at a click, then fits again", async () => {
    const page = start({ width: 1600, height: 1200 });
    await show(page, waiting(1), { attachments: waiting(1) });
    await enlarge(page, 0);
    const picture = one(page, "viewer-picture");
    const stage = one(page, "viewer-stage");
    const canvas = one(page, "viewer-canvas");
    assert.equal(picture.title, PANEL.viewerRealSize);
    Object.defineProperty(canvas, "clientWidth", {
      get: () => parseInt(canvas.style["width"] ?? "0", 10),
    });
    Object.assign(stage, { clientWidth: 390, clientHeight: 590 });
    picture.dispatch("click", { detail: 1, offsetX: 300, offsetY: 200 });
    assert.equal(canvas.style["width"], "1600px");
    assert.ok(stage.className.split(" ").includes("real"));
    // Around the place clicked: 300 of 400 is 1200 of 1600.
    assert.deepEqual([stage.scrollLeft, stage.scrollTop], [1200 - 195, 800 - 295]);
    assert.equal(picture.title, PANEL.viewerFit);
    picture.dispatch("click", { detail: 1, offsetX: 5, offsetY: 5 });
    assert.equal(canvas.style["width"], "400px");
    assert.equal(stage.className, "viewer-stage");
  });

  it("bounds the canvas of a huge image at its real size", async () => {
    const page = start({ width: 20_000, height: 10_000 });
    await show(page, waiting(1), { attachments: waiting(1) });
    await enlarge(page, 0);
    one(page, "viewer-picture").dispatch("click", { detail: 1 });
    const canvas = one(page, "viewer-canvas") as unknown as {
      width: number;
      height: number;
      style: Record<string, string>;
    };
    assert.equal(canvas.style["width"], "20000px");
    assert.ok(canvas.width * canvas.height <= 16_777_216);
    assert.ok(canvas.width <= 16_384 && canvas.width > 5000);
  });

  it("follows the panel's size, and is not drawn again for the same size", async () => {
    const page = start({ width: 1600, height: 1200 });
    await show(page, waiting(1), { attachments: waiting(1) });
    await enlarge(page, 0);
    const drawn = page.drawings.length;
    page.resized();
    assert.equal(page.drawings.length, drawn);
    Object.assign(one(page, "viewer-stage"), { offsetWidth: 200 });
    page.resized();
    assert.equal(one(page, "viewer-canvas").style["width"], "200px");
    assert.equal(page.drawings.length, drawn + 1);
  });

  it("closes at a click beside the image, not on it", async () => {
    const page = start({ width: 200, height: 100 });
    await show(page, waiting(1), { attachments: waiting(1) });
    await enlarge(page, 0);
    const stage = one(page, "viewer-stage");
    stage.dispatch("click", { target: one(page, "viewer-canvas") });
    assert.equal(isOpen(page), true);
    stage.dispatch("click", { target: stage });
    assert.equal(isOpen(page), false);
  });

  it("says so when an image cannot be decoded or its bytes are missing, and walks on", async () => {
    const page = start(undefined);
    const turns = [message(sent(1, 2))];
    await show(page, sent(1), { turns });
    await enlarge(page, 0);
    const text = one(page, "viewer-message");
    assert.equal(text.textContent, PANEL.viewerCannotShow);
    assert.equal(text.hidden, false);
    assert.equal(one(page, "viewer-picture").hidden, true);
    page.key("ArrowRight");
    assert.equal(place(page), "2 of 2");
    assert.equal(text.textContent, PANEL.viewerCannotShow);
    // Known by then: a thumbnail drawn again is marked at once.
    page.key("Escape");
    page.receive({ type: "state", state: state({ turns }) });
    assert.ok(one(page, "thumb").className.split(" ").includes("failed"));
  });
});

describe("the walk", () => {
  it("goes through the images of the same message with the buttons and stops at each end", async () => {
    const page = start({ width: 200, height: 100 });
    const turns = [message(sent(1, 2, 3)), message(sent(4, 5))];
    await show(page, sent(1, 2, 3, 4, 5), { turns, attachments: [] });
    await enlarge(page, 1);
    const previous = one(page, "viewer-previous");
    const next = one(page, "viewer-next");
    const off = (): (string | null)[] => [
      previous.getAttribute("aria-disabled"),
      next.getAttribute("aria-disabled"),
    ];
    assert.equal(place(page), "2 of 3");
    assert.deepEqual(off(), ["false", "false"]);
    next.dispatch("click");
    assert.equal(place(page), "3 of 3");
    assert.deepEqual(off(), ["false", "true"]);
    next.dispatch("click");
    assert.equal(place(page), "3 of 3");
    previous.dispatch("click");
    previous.dispatch("click");
    previous.dispatch("click");
    assert.equal(place(page), "1 of 3");
    assert.deepEqual(off(), ["true", "false"]);
  });

  it("shows no button and no place for one image", async () => {
    const page = start({ width: 200, height: 100 });
    await show(page, waiting(1), { attachments: waiting(1), turns: [] });
    await enlarge(page, 0);
    assert.equal(one(page, "viewer-previous").hidden, true);
    assert.equal(one(page, "viewer-next").hidden, true);
    assert.equal(place(page), "");
  });

  it("fits the next image again after one seen at its real size", async () => {
    const page = start({ width: 1600, height: 1200 });
    await show(page, waiting(1, 2), { attachments: waiting(1, 2) });
    await enlarge(page, 0);
    one(page, "viewer-picture").dispatch("click", { detail: 1 });
    page.key("ArrowRight");
    assert.equal(one(page, "viewer-canvas").style["width"], "400px");
    assert.equal(one(page, "viewer-stage").className, "viewer-stage");
  });
});

describe("the keys of the enlarged view", () => {
  it("close it with Escape and walk with the arrows, and the answer goes on", async () => {
    const page = start({ width: 200, height: 100 });
    const turns = [message(sent(1, 2))];
    await show(page, sent(1, 2), { turns, phase: "answering" });
    await enlarge(page, 0);
    const before = page.posted.length;
    assert.deepEqual(page.key("ArrowRight"), { key: "ArrowRight", prevented: true, stopped: true });
    assert.equal(place(page), "2 of 2");
    page.key("ArrowLeft");
    assert.equal(place(page), "1 of 2");
    assert.deepEqual(page.key("Escape"), { key: "Escape", prevented: true, stopped: true });
    assert.equal(isOpen(page), false);
    assert.equal(page.posted.length, before, "nothing is stopped, sent or changed");
    assert.equal(page.focused(), thumbs(page)[0], "where it was opened");
  });

  it("leave every other key, and every key while it is closed, to the page and the editor", async () => {
    const page = start({ width: 200, height: 100 });
    await show(page, waiting(1, 2), { attachments: waiting(1, 2) });
    assert.equal(page.key("Escape").stopped, false);
    assert.equal(page.key("ArrowRight").prevented, false);
    await enlarge(page, 0);
    const before = page.posted.length;
    for (const [name, extra] of [
      ["Enter", {}],
      ["Tab", { shiftKey: true }],
      ["ArrowRight", { metaKey: true }],
      ["Escape", { metaKey: true }],
    ] as const) {
      const outcome = page.key(name, extra);
      assert.deepEqual([outcome.prevented, outcome.stopped], [false, false], name);
    }
    assert.equal(isOpen(page), true);
    assert.equal(place(page), "1 of 2");
    assert.equal(page.posted.length, before);
  });
});

describe("the enlarged view while the state changes", () => {
  it("stays through the states of an answer without being drawn again", async () => {
    const page = start({ width: 200, height: 100 });
    const turns = [message(sent(1, 2))];
    await show(page, sent(1, 2), { turns });
    await enlarge(page, 1);
    const canvas = one(page, "viewer-canvas");
    const width = canvas.style["width"];
    canvas.style["width"] = "marked";
    for (let count = 0; count < 5; count++) {
      await show(page, [], { turns, phase: "answering" });
    }
    assert.equal(isOpen(page), true);
    assert.equal(place(page), "2 of 2");
    assert.equal(canvas.style["width"], "marked");
    assert.notEqual(width, "marked");
  });

  it("follows the count when an image is added, and goes to the neighbour when its own leaves", async () => {
    const page = start({ width: 200, height: 100 });
    await show(page, waiting(1, 2), { attachments: waiting(1, 2) });
    await enlarge(page, 1);
    await show(page, waiting(3), { attachments: waiting(1, 2, 3) });
    assert.equal(place(page), "2 of 3");
    await show(page, [], { attachments: waiting(1, 3) });
    assert.equal(place(page), "2 of 2");
    assert.equal(page.bitmaps[1]?.closed, true, "the one that left is closed");
    await show(page, [], { attachments: waiting(1) });
    assert.equal(isOpen(page), true);
    assert.equal(place(page), "");
    await show(page, [], { attachments: [] });
    assert.equal(isOpen(page), false);
    assert.equal(page.focused(), one(page, "input"));
  });

  it("closes when the waiting images are sent: their keys become the conversation's", async () => {
    const page = start({ width: 200, height: 100 });
    await show(page, waiting(1, 2), { attachments: waiting(1, 2) });
    await enlarge(page, 0);
    await show(page, sent(1, 2), { turns: [message(sent(1, 2))], phase: "reading" });
    assert.equal(isOpen(page), false);
    assert.equal(one(page, "composer").getAttribute("inert"), null);
  });

  it("closes when its message leaves, even if another takes its place", async () => {
    const page = start({ width: 200, height: 100 });
    await show(page, sent(1, 2), { turns: [message(sent(1, 2))] });
    await enlarge(page, 0);
    await show(page, sent(3), { turns: [message(sent(3))] });
    assert.equal(isOpen(page), false);
  });

  it("closes when another tab is shown, whose waiting images may have the same keys", async () => {
    const page = start({ width: 200, height: 100 });
    const tabs = [
      { tab: "t1", title: "One" },
      { tab: "t2", title: "Two" },
    ];
    page.receive({ type: "tabs", tabs, active: "t1", open: [] });
    await show(page, waiting(1, 2), { attachments: waiting(1, 2) });
    await enlarge(page, 0);
    page.receive({ type: "tabs", tabs, active: "t2", open: [] });
    assert.equal(isOpen(page), false);
    const first = page.bitmaps[0];
    await show(page, waiting(1), { attachments: waiting(1), conversationId: "c2" });
    assert.equal(first?.closed, true, "the other tab's image is let go");
    await enlarge(page, 0);
    assert.equal(page.drawings[page.drawings.length - 1]?.bitmap, page.bitmaps[2]);
  });

  it("closes for Focus Input and for a reference inserted from the editor", async () => {
    const page = start({ width: 200, height: 100 });
    await show(page, waiting(1), { attachments: waiting(1) });
    for (const sentByHost of [{ type: "focus" }, { type: "insert", texts: ["@src/app.ts"] }]) {
      await enlarge(page, 0);
      assert.equal(isOpen(page), true);
      page.receive(sentByHost);
      assert.equal(isOpen(page), false, sentByHost.type);
      assert.equal(page.focused(), one(page, "input"), sentByHost.type);
    }
  });

  it("closes a bitmap that was decoded after its image left", async () => {
    const page = start({ width: 200, height: 100 });
    page.receive({ type: "images", images: [{ ...image("pending:1"), data: DATA }] });
    page.receive({ type: "state", state: state({ attachments: waiting(1) }) });
    page.receive({ type: "state", state: state({ attachments: [] }) });
    await tick();
    assert.equal(page.bitmaps[0]?.closed, true);
    assert.equal(page.drawings.length, 0);
  });
});

describe("the privacy of the enlarged view", () => {
  it("posts nothing to the extension, whatever is done in it", async () => {
    const page = start({ width: 1600, height: 1200 });
    await show(page, waiting(1, 2), { attachments: waiting(1, 2) });
    const before = types(page);
    await enlarge(page, 0);
    one(page, "viewer-next").dispatch("click");
    one(page, "viewer-picture").dispatch("click", { detail: 1 });
    page.key("Escape");
    assert.deepEqual(types(page), before);
  });
});
