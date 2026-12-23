/**
 * The chat panel with images (Lot P2a), against the stub and a real temporary folder: a pasted
 * image and a file from the attach button reach the request as parts; a model without vision
 * refuses them and loses nothing; a reopened conversation shows and sends its images again; a
 * deleted one loses its image files; `view_image` is offered only to a model that can see and its
 * image follows the tool results; the limit's note is said once; no image byte, file name or path
 * reaches the log or a sentence.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { streamChat } from "../src/chat";
import type { ChatBody, ContentPart } from "../src/conversation";
import { formatCallLine, type CallRecord } from "../src/log";
import { AGENT_PANEL, PANEL, TOOL_NOTES, describeCode } from "../src/messages";
import type { HostMessage, ImageData, ViewState, ViewTurn } from "../src/protocol";
import {
  ChatSession,
  type PickedImage,
  type SessionHost,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import { SYSTEM_PROMPT, VIEW_IMAGE, VIEW_IMAGE_PROMPT, type EditDecision } from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { startStub, type ChatEvent, type Stub } from "./stub-gateway/stub";
import { SIGNATURES, imageBytes, pngBase64 } from "./support/images";

let parent: string;
let project: string;
let stub: Stub;
const events: ChatEvent[] = [];
const SECRET = "IMAGE-SECRET-5c1e9a";

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-session-img-")));
  project = path.join(parent, "project");
  await fs.mkdir(path.join(project, "docs"), { recursive: true });
  await fs.writeFile(path.join(project, "docs", "diagram.png"), imageBytes(SIGNATURES.png, SECRET));
  await fs.writeFile(
    path.join(project, "docs", `${SECRET}.png`),
    imageBytes(SIGNATURES.png, `bytes-${SECRET}`),
  );
  stub = await startStub({ onChat: (event) => events.push(event) });
});

const sessions: ChatSession[] = [];
const stores: FileStore[] = [];

after(async () => {
  await Promise.all(sessions.map((session) => session.flush()));
  await Promise.all(stores.map((store) => store.idle()));
  await stub.close();
  closeAgents();
  await fs.rm(parent, { recursive: true, force: true });
});

class FakeWorkspace implements SessionWorkspace {
  readonly fs = nodeWorkspaceFs;
  constructor(private readonly root: string) {}

  availability(): ToolsAvailability {
    return "on";
  }

  roots(): string[] {
    return [this.root];
  }

  showProposal(): Promise<void> {
    return Promise.resolve();
  }

  closeProposal(): Promise<void> {
    return Promise.resolve();
  }

  applyProposal(): Promise<EditDecision> {
    return Promise.resolve("rejected");
  }
}

class Host implements SessionHost {
  readonly posted: HostMessage[] = [];
  readonly logs: CallRecord[] = [];
  readonly store: ConversationStore;
  workspace?: SessionWorkspace;
  picked: PickedImage[] = [];
  now = 1_700_000_000_000;

  constructor(store: FileStore, workspace?: SessionWorkspace) {
    this.store = store;
    if (workspace !== undefined) {
      this.workspace = workspace;
    }
  }

  resolve(): Promise<SessionResolution> {
    return Promise.resolve({ ok: true, options: { baseUrl: stub.url, timeoutSeconds: 10 } });
  }

  post(message: HostMessage): void {
    this.posted.push(message);
  }

  confirmDelete(): Promise<boolean> {
    return Promise.resolve(true);
  }

  log(record: CallRecord): void {
    this.logs.push(record);
  }

  preferredModel(): string | undefined {
    return undefined;
  }

  rememberModel(): void {
    // Not needed here.
  }

  newId(now: number): string {
    return newConversationId(now);
  }

  clock(): number {
    this.now += 1;
    return this.now;
  }

  pickImages(): Promise<PickedImage[]> {
    return Promise.resolve(this.picked);
  }

  lastState(): ViewState {
    const states = this.posted.filter((message) => message.type === "state");
    const last = states[states.length - 1];
    assert.ok(last !== undefined && last.type === "state");
    return last.state;
  }

  sentImages(): ImageData[] {
    return this.posted.flatMap((message) => (message.type === "images" ? message.images : []));
  }

  /** Every text the user or the output channel could read. */
  readable(): string {
    const lines = this.logs.map((record) => formatCallLine(record, new Date(0)));
    const sentences = this.posted.flatMap((message) =>
      message.type === "state"
        ? [message.state.notice ?? "", ...message.state.turns.map((turn) => JSON.stringify(turn))]
        : [],
    );
    return [...lines, ...sentences].join("\n");
  }
}

async function setup(
  options: { workspace?: boolean; store?: string } = {},
): Promise<{ host: Host; session: ChatSession; bodies: ChatBody[]; root: string }> {
  const root =
    options.store ?? path.join(await fs.mkdtemp(path.join(parent, "store-")), "conversations");
  const store = new FileStore(root);
  stores.push(store);
  const host = new Host(store, options.workspace === true ? new FakeWorkspace(project) : undefined);
  const bodies: ChatBody[] = [];
  const session = new ChatSession(host, {
    send: (...args: Parameters<typeof streamChat>) => {
      bodies.push(args[1]);
      return streamChat(...args);
    },
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  return { host, session, bodies, root };
}

function userTurn(turn: ViewTurn | undefined): Extract<ViewTurn, { role: "user" }> {
  assert.ok(turn !== undefined && turn.role === "user");
  return turn;
}

// Lot P3 (D-061, owner's go): a plain chat's message 0 is the panel's system message that names
// the answers' language, so the user's first message is message 1.
function parts(body: ChatBody | undefined, index: number): ContentPart[] {
  const content = body?.messages[index]?.content;
  assert.ok(Array.isArray(content), `message ${index} has parts`);
  return content as ContentPart[];
}

describe("an image attached in the panel", () => {
  it("waits in the composer, then reaches the request as a part and is saved", async () => {
    const { host, session, bodies, root } = await setup();
    await session.receive({ type: "selectModel", model: "cabinet-code" });
    assert.equal(host.lastState().vision, true);
    const data = pngBase64();
    await session.receive({ type: "attachImage", mediaType: "image/png", data });
    const waiting = host.lastState().attachments;
    assert.deepEqual(waiting, [{ key: "pending:1", mediaType: "image/png" }]);
    assert.deepEqual(host.sentImages(), [{ key: "pending:1", mediaType: "image/png", data }]);
    const before = events.length;
    await session.receive({ type: "send", text: "what does it say?" });
    const start = events.slice(before).find((event) => event.phase === "start");
    assert.equal(start?.images, 1);
    assert.equal(start?.imageBytes, Buffer.from(data, "base64").length);
    assert.deepEqual(parts(bodies[0], 1), [
      { type: "text", text: "what does it say?" },
      { type: "image_url", image_url: { url: `data:image/png;base64,${data}` } },
    ]);
    const chat = host.logs.find((record) => record.call === "chat");
    assert.equal(chat?.images, 1);
    assert.equal(chat?.imageBytes, Buffer.from(data, "base64").length);
    const state = host.lastState();
    assert.equal(state.attachments, undefined);
    const id = session.conversation.id;
    assert.deepEqual(userTurn(state.turns[0]).images, [
      { key: `${id}:1.png`, mediaType: "image/png" },
    ]);
    assert.ok(host.sentImages().some((image) => image.key === `${id}:1.png`));
    await session.flush();
    assert.deepEqual(
      await fs.readFile(path.join(root, `${id}.1.png`)),
      Buffer.from(data, "base64"),
    );
    const saved = JSON.parse(await fs.readFile(path.join(root, `${id}.json`), "utf8")) as {
      format: number;
    };
    assert.equal(saved.format, 3);
  });

  it("is checked again on its bytes: a type other than the one given, or too many", async () => {
    const { host, session } = await setup();
    await session.receive({ type: "selectModel", model: "cabinet-code" });
    await session.receive({ type: "attachImage", mediaType: "image/jpeg", data: pngBase64() });
    assert.equal(host.lastState().notice, PANEL.imageType);
    assert.equal(host.lastState().attachments, undefined);
    for (let count = 0; count < 9; count += 1) {
      await session.receive({ type: "attachImage", mediaType: "image/png", data: pngBase64() });
    }
    assert.equal(host.lastState().attachments?.length, 8);
    assert.equal(host.lastState().notice, PANEL.tooManyImages);
    await session.receive({ type: "removeAttachment", index: 0 });
    assert.equal(host.lastState().attachments?.length, 7);
    // The refused image took no key: the eight accepted ones are pending:1 to pending:8.
    assert.equal(host.lastState().attachments?.[0]?.key, "pending:2");
    await session.receive({ type: "newConversation" });
    assert.equal(host.lastState().attachments, undefined);
  });

  it("comes from the attach button through the editor, each file checked again", async () => {
    const { host, session } = await setup();
    await session.receive({ type: "selectModel", model: "cabinet-code" });
    host.picked = [
      { bytes: imageBytes(SIGNATURES.webp) },
      { bytes: Buffer.from("text named like a picture") },
      { refused: "too_large" },
      { bytes: imageBytes(SIGNATURES.gif89) },
    ];
    await session.receive({ type: "pickImage" });
    assert.deepEqual(
      host.lastState().attachments?.map((image) => image.mediaType),
      ["image/webp", "image/gif"],
    );
    assert.equal(host.lastState().notice, PANEL.imageType);
    host.picked = [{ refused: "too_large" }];
    await session.receive({ type: "pickImage" });
    assert.equal(host.lastState().notice, PANEL.imageTooLarge);
  });
});

describe("a model without vision", () => {
  it("cannot be given an image, and a send with images waiting is refused with nothing lost", async () => {
    const { host, session } = await setup();
    assert.equal(host.lastState().model, "cabinet-chat");
    assert.equal(host.lastState().vision, undefined);
    await session.receive({ type: "attachImage", mediaType: "image/png", data: pngBase64() });
    assert.equal(host.lastState().notice, PANEL.attachNeedsVision);
    assert.equal(host.lastState().attachments, undefined);
    host.picked = [{ bytes: imageBytes(SIGNATURES.png) }];
    await session.receive({ type: "pickImage" });
    assert.equal(host.lastState().attachments, undefined);
    await session.receive({ type: "selectModel", model: "cabinet-code" });
    await session.receive({ type: "attachImage", mediaType: "image/png", data: pngBase64() });
    await session.receive({ type: "selectModel", model: "cabinet-chat" });
    const before = events.length;
    await session.receive({ type: "send", text: "keep me" });
    assert.equal(events.length, before, "nothing was sent");
    const state = host.lastState();
    assert.equal(state.notice, PANEL.imagesNeedVision);
    assert.equal(state.draft, "keep me");
    assert.equal(state.attachments?.length, 1);
    assert.deepEqual(state.turns, []);
  });

  it("is not offered view_image, and its request is that of Lot P1", async () => {
    const { session, bodies } = await setup({ workspace: true });
    await session.receive({ type: "send", text: "[stub:agent-image:docs/diagram.png]" });
    const body = bodies[0];
    assert.ok(body !== undefined);
    assert.deepEqual(body.messages[0], { role: "system", content: SYSTEM_PROMPT });
    assert.equal(
      (body.tools ?? []).some((tool) => JSON.stringify(tool).includes(VIEW_IMAGE)),
      false,
    );
    assert.equal(bodies.length, 1, "the stub closes at once without the tool");
  });
});

describe("a saved conversation with images", () => {
  it("shows and sends its images again after a reload, and loses them when deleted", async () => {
    const first = await setup();
    await first.session.receive({ type: "selectModel", model: "cabinet-code" });
    const data = pngBase64("kept");
    await first.session.receive({ type: "attachImage", mediaType: "image/png", data });
    await first.session.receive({ type: "send", text: "remember this" });
    await first.session.flush();
    const id = first.session.conversation.id;

    const second = await setup({ store: first.root });
    const shown = userTurn(second.host.lastState().turns[0]).images;
    assert.deepEqual(shown, [{ key: `${id}:1.png`, mediaType: "image/png" }]);
    assert.deepEqual(second.host.sentImages(), [
      { key: `${id}:1.png`, mediaType: "image/png", data },
    ]);
    await second.session.receive({ type: "send", text: "what was in it?" });
    assert.deepEqual(parts(second.bodies[0], 1)[1], {
      type: "image_url",
      image_url: { url: `data:image/png;base64,${data}` },
    });
    await second.session.flush();

    await second.session.receive({ type: "deleteConversation", id });
    await second.session.flush();
    await stores[stores.length - 1]?.idle();
    const left = await fs.readdir(first.root);
    assert.equal(
      left.some((name) => name.startsWith(id)),
      false,
      left.join(","),
    );
  });

  it("says an image is not available when its file is gone, and sends a text in its place", async () => {
    const first = await setup();
    await first.session.receive({ type: "selectModel", model: "cabinet-code" });
    await first.session.receive({ type: "attachImage", mediaType: "image/png", data: pngBase64() });
    await first.session.receive({ type: "send", text: "one" });
    await first.session.flush();
    const id = first.session.conversation.id;
    await fs.rm(path.join(first.root, `${id}.1.png`));
    const second = await setup({ store: first.root });
    assert.deepEqual(second.host.sentImages(), []);
    await second.session.receive({ type: "send", text: "two" });
    assert.deepEqual(parts(second.bodies[0], 1)[1], {
      type: "text",
      text: "[An image was here; it is not included in this request.]",
    });
  });
});

describe("the tool view_image", () => {
  it("is offered to a model that can see, and its image follows the step's results", async () => {
    const { host, session, bodies, root } = await setup({ workspace: true });
    await session.receive({ type: "selectModel", model: "cabinet-code" });
    await session.receive({ type: "send", text: "[stub:agent-image:docs/diagram.png]" });
    const [step1, step2] = bodies;
    assert.ok(step1 !== undefined && step2 !== undefined);
    assert.deepEqual(step1.messages[0], {
      role: "system",
      content: `${SYSTEM_PROMPT} ${VIEW_IMAGE_PROMPT}`,
    });
    assert.ok((step1.tools ?? []).some((tool) => JSON.stringify(tool).includes(VIEW_IMAGE)));
    assert.deepEqual(
      step2.messages.map((message) => message.role),
      ["system", "user", "assistant", "tool", "user"],
    );
    const image = parts(step2, 4)[1];
    assert.equal(image?.type, "image_url");
    const tool = host.logs.find((record) => record.call === "tool");
    assert.deepEqual([tool?.tool, tool?.outcome], ["view_image", "done"]);
    const chat2 = host.logs.filter((record) => record.call === "chat")[1];
    assert.deepEqual([chat2?.step, chat2?.images], [2, 1]);
    const answer = host.lastState().turns[1];
    assert.ok(answer?.role === "assistant");
    const call = answer.steps?.[0]?.calls[0];
    assert.deepEqual(
      [call?.icon, call?.label, call?.target, call?.note],
      ["image", AGENT_PANEL.toolView, "docs/diagram.png", TOOL_NOTES.imageShown],
    );
    await session.flush();
    const id = session.conversation.id;
    assert.deepEqual(
      await fs.readFile(path.join(root, `${id}.1.png`)),
      imageBytes(SIGNATURES.png, SECRET),
    );
  });

  it("answers a refused path as a result the model reads", async () => {
    const { host, session, bodies } = await setup({ workspace: true });
    await session.receive({ type: "selectModel", model: "cabinet-code" });
    await session.receive({ type: "send", text: "[stub:agent-image:../outside.png]" });
    const result = bodies[1]?.messages[3];
    assert.equal(result?.role, "tool");
    assert.match(String(result?.content), /outside the project folder/);
    assert.equal(bodies[1]?.messages.length, 4, "no image message after a refusal");
    const tool = host.logs.find((record) => record.call === "tool");
    assert.deepEqual([tool?.outcome, tool?.reason], ["failed", "outside_workspace"]);
  });
});

describe("the image limit and privacy", () => {
  it("leaves the oldest images out and says so once", async () => {
    const { host, session, bodies } = await setup();
    await session.receive({ type: "selectModel", model: "cabinet-code" });
    for (let count = 0; count < 8; count += 1) {
      await session.receive({ type: "attachImage", mediaType: "image/png", data: pngBase64() });
    }
    await session.receive({ type: "send", text: "eight" });
    assert.equal(host.lastState().notice, undefined);
    await session.receive({ type: "attachImage", mediaType: "image/png", data: pngBase64() });
    await session.receive({ type: "send", text: "nine" });
    assert.equal(host.lastState().notice, PANEL.imagesLeftOut);
    const second = bodies[1];
    assert.ok(second !== undefined);
    assert.equal(
      parts(second, 1).filter((part) => part.type === "image_url").length,
      7,
      "the first message keeps its seven newest images",
    );
    await session.receive({ type: "send", text: "ten" });
    assert.equal(host.lastState().notice, undefined, "said once");
  });

  it("turns the server's refusals into the panel's sentences", async () => {
    const { host, session } = await setup();
    await session.receive({ type: "selectModel", model: "cabinet-code" });
    for (const code of ["payload_too_large", "provider_capability_unsupported"] as const) {
      await session.receive({ type: "attachImage", mediaType: "image/png", data: pngBase64() });
      await session.receive({ type: "send", text: `[stub:refuse:${code}]` });
      const turns = host.lastState().turns;
      const answer = turns[turns.length - 1];
      assert.ok(answer?.role === "assistant");
      assert.equal(answer.failure, describeCode(code));
    }
  });

  it("keeps image bytes, file names and paths out of the log and every sentence", async () => {
    const { host, session } = await setup({ workspace: true });
    await session.receive({ type: "selectModel", model: "cabinet-code" });
    const secretBytes = Buffer.from(imageBytes(SIGNATURES.png, SECRET)).toString("base64");
    await session.receive({ type: "attachImage", mediaType: "image/png", data: secretBytes });
    await session.receive({ type: "send", text: `[stub:agent-image:docs/${SECRET}.png]` });
    await session.receive({ type: "send", text: "[stub:agent-image:docs/diagram.png]" });
    await session.receive({ type: "attachImage", mediaType: "image/jpeg", data: secretBytes });
    const readable = host.readable();
    // The path the model asked for is the tool line's target (as in Lot P0b); nothing else.
    const lines = host.logs.map((record) => formatCallLine(record, new Date(0))).join("\n");
    assert.equal(lines.includes(SECRET), false);
    assert.equal(lines.includes(secretBytes.slice(0, 16)), false);
    assert.equal(readable.includes(Buffer.from(SECRET).toString("base64").slice(0, 12)), false);
    const notices = host.posted.flatMap((message) =>
      message.type === "state" ? [message.state.notice ?? ""] : [],
    );
    assert.equal(notices.join("\n").includes(SECRET), false);
    assert.ok(notices.includes(PANEL.imageType), "the mistyped paste was refused");
    assert.ok(host.logs.some((record) => record.images !== undefined));
  });
});

describe("an image sent with no text (Lot P4d)", () => {
  it("goes alone, as the image part only, and the conversation keeps its untitled title", async () => {
    const { host, session, bodies } = await setup();
    await session.receive({ type: "selectModel", model: "cabinet-code" });
    const data = pngBase64();
    await session.receive({ type: "attachImage", mediaType: "image/png", data });
    await session.receive({ type: "send", text: "", images: true });
    assert.deepEqual(parts(bodies[0], 1), [
      { type: "image_url", image_url: { url: `data:image/png;base64,${data}` } },
    ]);
    const user = userTurn(host.lastState().turns[0]);
    assert.equal(user.text, "");
    assert.equal(user.images?.length, 1);
    assert.equal(session.conversation.title, "");
  });

  it("is refused with no image waiting: an empty message never goes", async () => {
    const { session, bodies } = await setup();
    await session.receive({ type: "selectModel", model: "cabinet-code" });
    await session.receive({ type: "send", text: "", images: true });
    await session.receive({ type: "send", text: "   ", images: true });
    assert.equal(bodies.length, 0);
    assert.equal(session.conversation.turns.length, 0);
  });
});
