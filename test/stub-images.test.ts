/**
 * The stub's additions of Lot P2a: the server's image limits (`payload_too_large` above eight
 * images or eight MiB, `invalid_request` for a part that is not a `data:` URL of the four types),
 * the image counts it tells `onChat` (never the bytes), and the scenario `agent-image`.
 */
import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { failureFromResponse } from "../src/client";
import { parseSse, type SseEvent } from "../src/sse";
import { closeAgents, open } from "../src/transport";
import {
  AGENT_SCENARIOS,
  SCENARIOS,
  STUB_IDE_MAX_BODY_BYTES,
  STUB_MAX_IMAGES,
  STUB_MAX_IMAGE_BYTES,
  startStub,
  type ChatEvent,
} from "./stub-gateway/stub";

after(() => closeAgents());

const VIEW_IMAGE_TOOL = {
  type: "function",
  function: { name: "view_image", parameters: { type: "object", properties: {} } },
};

function imagePart(data = "iVBORw0K", type = "png"): unknown {
  return { type: "image_url", image_url: { url: `data:image/${type};base64,${data}` } };
}

async function post(
  body: Record<string, unknown>,
  seen: ChatEvent[] = [],
): Promise<{ status: number; text: string; events: SseEvent[] }> {
  const stub = await startStub({
    onChat: (event) => seen.push(event),
    maxBodyBytes: STUB_IDE_MAX_BODY_BYTES,
  });
  try {
    const reply = await open(
      { baseUrl: stub.url, timeoutSeconds: 5 },
      {
        method: "POST",
        path: "/ide/v1/chat/completions",
        body: JSON.stringify({ model: "cabinet-code", stream: true, ...body }),
        accept: "text/event-stream",
      },
    );
    if (reply.status !== 200) {
      return { status: reply.status, text: await reply.text(), events: [] };
    }
    const events: SseEvent[] = [];
    for await (const event of parseSse(reply.chunks())) {
      events.push(event);
    }
    return { status: 200, text: "", events };
  } finally {
    await stub.close();
  }
}

describe("the stub's image limits", () => {
  it("refuses more than eight images, or one larger than eight MiB, like the server", async () => {
    assert.equal(STUB_MAX_IMAGES, 8);
    assert.equal(STUB_MAX_IMAGE_BYTES, 8 * 1024 * 1024);
    const nine = Array.from({ length: 9 }, () => imagePart());
    const many = await post({
      messages: [{ role: "user", content: [{ type: "text", text: "x" }, ...nine] }],
    });
    assert.equal(many.status, 413);
    assert.equal(failureFromResponse(many.status, many.text, "ide").code, "payload_too_large");
    const large = "A".repeat(Math.ceil((STUB_MAX_IMAGE_BYTES + 3) / 3) * 4);
    const big = await post({ messages: [{ role: "user", content: [imagePart(large)] }] });
    assert.equal(big.status, 413);
    const eight = Array.from({ length: 8 }, () => imagePart());
    assert.equal((await post({ messages: [{ role: "user", content: eight }] })).status, 200);
  });

  it("refuses an image part that is not a data URL of the four types", async () => {
    for (const part of [
      { type: "image_url", image_url: { url: "https://example.org/a.png" } },
      imagePart("iVBORw0K", "bmp"),
      imagePart("abc"),
      { type: "image_url", image_url: {} },
    ]) {
      const reply = await post({ messages: [{ role: "user", content: [part] }] });
      assert.equal(reply.status, 422, JSON.stringify(part));
      assert.equal(failureFromResponse(reply.status, reply.text, "ide").code, "invalid_request");
    }
  });

  it("tells onChat the count of images and their bytes, never the bytes", async () => {
    const seen: ChatEvent[] = [];
    await post(
      {
        messages: [
          {
            role: "user",
            content: [{ type: "text", text: "x" }, imagePart(), imagePart("iVBORw==")],
          },
        ],
      },
      seen,
    );
    const start = seen.find((event) => event.phase === "start");
    assert.deepEqual([start?.images, start?.imageBytes], [2, 6 + 4]);
    assert.equal(JSON.stringify(seen).includes("iVBOR"), false);
    const plain: ChatEvent[] = [];
    await post({ messages: [{ role: "user", content: "text only" }] }, plain);
    assert.equal(plain[0]?.images, undefined);
  });
});

describe("the scenario agent-image", () => {
  it("is listed with the agent scenarios", () => {
    assert.ok(AGENT_SCENARIOS.includes("agent-image"));
    assert.ok(SCENARIOS.includes("agent-image"));
  });

  it("calls view_image of the path when it is offered, then closes", async () => {
    const first = await post({
      messages: [{ role: "user", content: "[stub:agent-image:docs/a.png]" }],
      tools: [VIEW_IMAGE_TOOL],
    });
    const call = JSON.stringify(first.events);
    assert.match(call, /view_image/);
    assert.match(call, /docs\/a/);
    const second = await post({
      messages: [
        { role: "user", content: "[stub:agent-image:docs/a.png]" },
        {
          role: "assistant",
          content: null,
          tool_calls: [
            { id: "c1", type: "function", function: { name: "view_image", arguments: "{}" } },
          ],
        },
        { role: "tool", tool_call_id: "c1", content: "Image." },
        { role: "user", content: [{ type: "text", text: "The image:" }, imagePart()] },
      ],
      tools: [VIEW_IMAGE_TOOL],
    });
    assert.equal(JSON.stringify(second.events).includes("tool_calls"), false);
  });

  it("closes at once when view_image is not offered", async () => {
    const reply = await post({ messages: [{ role: "user", content: "[stub:agent-image:a.png]" }] });
    assert.equal(JSON.stringify(reply.events).includes("tool_calls"), false);
  });
});
