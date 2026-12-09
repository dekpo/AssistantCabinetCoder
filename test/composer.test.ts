/**
 * Lot P4d (D-068): the composer's pure rules (`src/composer.ts`), the joined message in the
 * request and in the summary, the saved queue and joined text (format 2 unchanged, read strictly),
 * the webview's new messages and the log's new fields.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canJoin,
  checkSize,
  guardTokens,
  notWhole,
  queuedText,
  recordParts,
  withoutInvisible,
} from "../src/composer";
import {
  JOINED_LEAD,
  agentRequestBody,
  beginTurn,
  closeOpenCalls,
  newConversation,
  recordCalls,
  type AssistantTurn,
  type Conversation,
  type MentionRecord,
} from "../src/conversation";
import { HISTORY_FORMAT, parseConversation, serializeConversation } from "../src/history";
import { formatCallLine } from "../src/log";
import { COMPOSER_PANEL, MODE_PANEL } from "../src/messages";
import { MAX_MESSAGE_CHARS, MAX_QUEUED_MESSAGES, parseWebviewMessage } from "../src/protocol";
import { readText } from "./support/repo";

const T0 = 1_700_000_000_000;

function record(overrides: Partial<MentionRecord>): MentionRecord {
  return {
    token: "@a.ts",
    kind: "file",
    path: "a.ts",
    state: "whole",
    header: "[a.ts]",
    body: "text",
    ...overrides,
  } as MentionRecord;
}

describe("the queue's rules", () => {
  it("joins the queued texts in order, a blank line between two", () => {
    assert.equal(queuedText([]), "");
    assert.equal(
      queuedText([
        { text: "one", at: 1 },
        { text: "two", at: 2 },
      ]),
      "one\n\ntwo",
    );
  });

  it("lets a queue join the running answer only without an @ reference", () => {
    assert.equal(canJoin([]), false);
    assert.equal(canJoin([{ text: "also the tests", at: 1 }]), true);
    assert.equal(
      canJoin([{ text: "mail me at a@b.c", at: 1 }]),
      true,
      "an address is no reference",
    );
    assert.equal(
      canJoin([
        { text: "fine", at: 1 },
        { text: "see @src/app.ts", at: 2 },
      ]),
      false,
    );
  });

  it("bounds the queue at 20 messages", () => {
    assert.equal(MAX_QUEUED_MESSAGES, 20);
  });
});

describe("the size check of a message", () => {
  it("adds the fixed part, the earlier messages and the message's parts against the limit", () => {
    const check = checkSize(
      1_000,
      5_000,
      [
        { kind: "text", chars: 2_000 },
        { kind: "reference", chars: 0 },
      ],
      10_000,
    );
    assert.deepEqual(check, {
      fits: true,
      chars: 8_000,
      limit: 10_000,
      heaviest: { kind: "conversation", chars: 5_000 },
    });
  });

  it("names the heaviest part when the message does not fit", () => {
    const check = checkSize(
      1_000,
      0,
      [
        { kind: "text", chars: 3_000 },
        { kind: "selection", chars: 70_000 },
      ],
      58_982,
    );
    assert.equal(check.fits, false);
    assert.equal(check.chars, 74_000);
    assert.deepEqual(check.heaviest, { kind: "selection", chars: 70_000 });
    assert.equal(checkSize(0, 0, [], 10).heaviest, undefined);
    assert.equal(checkSize(10, 0, [], 10).fits, true, "the limit itself fits");
  });

  it("counts a reference as the model receives it, and tokens at the guard's ratio", () => {
    const bare: Partial<MentionRecord> = record({ kind: "selection" });
    delete bare.body;
    assert.deepEqual(recordParts([record({}), bare as MentionRecord]), [
      { kind: "reference", chars: "[a.ts]".length + 1 + 4 },
      { kind: "selection", chars: "[a.ts]".length + 1 },
    ]);
    assert.equal(guardTokens(5, 2), 3);
    assert.equal(guardTokens(58_982, 2), 29_491);
  });
});

describe("what a sent message lost on the way", () => {
  it("counts the excerpts and the pointers of size, never those of another cause", () => {
    assert.equal(notWhole(undefined), 0);
    assert.equal(notWhole([record({})]), 0);
    assert.equal(notWhole([record({ state: "excerpt" })]), 1);
    assert.equal(notWhole([record({ kind: "selection", state: "excerpt" })]), 1);
    assert.equal(notWhole([record({ state: "pointer" })]), 1);
    assert.equal(notWhole([record({ kind: "folder", state: "pointer" })]), 1);
    assert.equal(notWhole([record({ kind: "open_file", state: "pointer" })]), 0);
    assert.equal(notWhole([record({ state: "outside" })]), 0);
  });
});

describe("the invisible characters", () => {
  it("takes out the reference's list and counts them; keeps the zero width joiner", () => {
    const codes = [
      0x00ad, 0x061c, 0x200b, 0x200c, 0x200e, 0x200f, 0x202a, 0x202e, 0x2060, 0x2064, 0x2066,
      0x2069, 0xfeff,
    ];
    const text = `a${codes.map((code) => String.fromCharCode(code)).join("")}b`;
    assert.deepEqual(withoutInvisible(text), { text: "ab", removed: codes.length });
    const tag = String.fromCodePoint(0xe0041);
    assert.deepEqual(withoutInvisible(`x${tag}y`), { text: "xy", removed: 1 });
    const zwj = String.fromCharCode(0x200d);
    assert.deepEqual(withoutInvisible(`a${zwj}b`), { text: `a${zwj}b`, removed: 0 });
    assert.deepEqual(withoutInvisible("plain"), { text: "plain", removed: 0 });
  });

  it("is the same list in the webview (built from the same codes)", () => {
    const script = readText("media/panel.js");
    for (const code of ["0x00ad", "0x061c", "0x200b", "0x2069", "0xfeff", "0xe0000", "0xe007f"]) {
      assert.ok(script.includes(code), code);
    }
    assert.equal(script.includes("0x200d"), false, "the joiner stays");
  });
});

function joinedConversation(): Conversation {
  const conversation = newConversation("mi9xk2ab-0123abcd", T0, "cabinet-chat");
  beginTurn(conversation, "explain main.py", "cabinet-chat", T0 + 1);
  const [first] = recordCalls(conversation, [
    { id: "call_1", name: "read_file", arguments: '{"path":"main.py"}' },
  ]);
  assert.ok(first !== undefined);
  first.result = "print(1)";
  first.status = "done";
  const answer = conversation.turns[1] as AssistantTurn;
  const round = answer.steps?.[0];
  assert.ok(round !== undefined);
  round.joined = "also look at the tests";
  return conversation;
}

describe("a message joined to the running answer", () => {
  it("goes after the step's tool results, under its lead", () => {
    const conversation = joinedConversation();
    closeOpenCalls(conversation, "Not run.", "stopped");
    const body = agentRequestBody(conversation, "cabinet-chat", "SYSTEM", []);
    const roles = body.messages.map((message) => message.role);
    assert.deepEqual(roles, ["system", "user", "assistant", "tool", "user"]);
    assert.deepEqual(body.messages[4], {
      role: "user",
      content: `${JOINED_LEAD}\nalso look at the tests`,
    });
  });

  it("is saved and read back with its step; a blank one is dropped", () => {
    const conversation = joinedConversation();
    const text = serializeConversation(conversation);
    const parsed = parseConversation(text);
    const answer = parsed?.turns[1] as AssistantTurn | undefined;
    assert.equal(answer?.steps?.[0]?.joined, "also look at the tests");
    const raw = JSON.parse(text) as { format: number; turns: { steps?: { joined?: unknown }[] }[] };
    assert.equal(raw.format, HISTORY_FORMAT);
    const step = raw.turns[1]?.steps?.[0];
    assert.ok(step !== undefined);
    step.joined = "   ";
    const blank = parseConversation(JSON.stringify(raw))?.turns[1] as AssistantTurn | undefined;
    assert.equal(blank?.steps?.[0]?.joined, undefined);
    step.joined = 42;
    const wrong = parseConversation(JSON.stringify(raw))?.turns[1] as AssistantTurn | undefined;
    assert.equal(wrong?.steps?.[0]?.joined, undefined);
  });
});

describe("the saved queue", () => {
  it("is read back exactly, and absent when empty", () => {
    const conversation = newConversation("mi9xk2ab-0123abcd", T0, "cabinet-chat");
    assert.equal("queued" in JSON.parse(serializeConversation(conversation)), false);
    conversation.queued = [];
    assert.equal("queued" in JSON.parse(serializeConversation(conversation)), false);
    conversation.queued = [
      { text: "one", at: T0 + 1 },
      { text: "two", at: T0 + 2 },
    ];
    assert.deepEqual(parseConversation(serializeConversation(conversation))?.queued, [
      { text: "one", at: T0 + 1 },
      { text: "two", at: T0 + 2 },
    ]);
  });

  it("is dropped whole when malformed: other keys, a blank text, too many, too long", () => {
    const base = JSON.parse(
      serializeConversation(newConversation("mi9xk2ab-0123abcd", T0, "cabinet-chat")),
    ) as Record<string, unknown>;
    const read = (queued: unknown): unknown =>
      parseConversation(JSON.stringify({ ...base, queued }))?.queued;
    assert.equal(read([{ text: "x", at: 1, extra: true }]), undefined);
    assert.equal(read([{ text: "  ", at: 1 }]), undefined);
    assert.equal(read([{ text: "x" }]), undefined);
    assert.equal(read([]), undefined);
    assert.equal(read("x"), undefined);
    assert.equal(
      read(Array.from({ length: MAX_QUEUED_MESSAGES + 1 }, (_, at) => ({ text: "x", at }))),
      undefined,
    );
    assert.equal(read([{ text: "x".repeat(MAX_MESSAGE_CHARS + 1), at: 1 }]), undefined);
    // The conversation itself is still read.
    assert.ok(parseConversation(JSON.stringify({ ...base, queued: 7 })) !== undefined);
  });
});

describe("the webview's new messages", () => {
  it("reads the queue's messages and the whole text's", () => {
    assert.deepEqual(parseWebviewMessage({ type: "queue", text: "hi" }), {
      type: "queue",
      text: "hi",
    });
    assert.deepEqual(parseWebviewMessage({ type: "queueRemove", index: 2 }), {
      type: "queueRemove",
      index: 2,
    });
    assert.deepEqual(parseWebviewMessage({ type: "queueEdit", index: 0 }), {
      type: "queueEdit",
      index: 0,
    });
    assert.deepEqual(parseWebviewMessage({ type: "queueSendNow" }), { type: "queueSendNow" });
    assert.deepEqual(parseWebviewMessage({ type: "textBack", turn: 4 }), {
      type: "textBack",
      turn: 4,
    });
  });

  it("refuses them with a wrong shape", () => {
    for (const message of [
      { type: "queue" },
      { type: "queue", text: 3 },
      { type: "queue", text: "x".repeat(MAX_MESSAGE_CHARS + 1) },
      { type: "queue", text: "x", extra: 1 },
      { type: "queueRemove", index: -1 },
      { type: "queueRemove", index: 1.5 },
      { type: "queueEdit" },
      { type: "queueSendNow", now: true },
      { type: "textBack", turn: "0" },
    ]) {
      assert.equal(parseWebviewMessage(message), undefined, JSON.stringify(message));
    }
  });

  it("reads a send of images alone and Send anyway; an empty text needs the images flag", () => {
    assert.deepEqual(parseWebviewMessage({ type: "send", text: "", images: true }), {
      type: "send",
      text: "",
      images: true,
    });
    assert.deepEqual(parseWebviewMessage({ type: "send", text: "x", force: true }), {
      type: "send",
      text: "x",
      force: true,
    });
    assert.equal(parseWebviewMessage({ type: "send", text: "" }), undefined);
    assert.equal(parseWebviewMessage({ type: "send", text: "x", images: false }), undefined);
    assert.equal(parseWebviewMessage({ type: "send", text: "x", force: "yes" }), undefined);
  });
});

describe("the composer's texts and log", () => {
  it("names the mode as the reference does since 3 December 2026", () => {
    assert.equal(MODE_PANEL.modeEdit, "Accept edits");
  });

  it("says the figures of a held message with the thousands grouped", () => {
    assert.equal(
      COMPOSER_PANEL.held(35_000, 29_491, COMPOSER_PANEL.heaviestText(34_000)),
      "Not sent: this message would take about 35,000 tokens of the model's window, where about 29,491 fit. The text you typed weighs about 34,000. Shorten it, remove a reference or the context, or send it anyway.",
    );
    assert.match(
      COMPOSER_PANEL.held(1, 1, "", "coder-large"),
      /The model coder-large has a larger window\./,
    );
    assert.equal(
      COMPOSER_PANEL.notWhole(1),
      "One reference or the selection was too large and did not reach the model whole.",
    );
    assert.match(COMPOSER_PANEL.notWhole(3), /^3 references/);
  });

  it("writes the queue's, the hold's and the whole text's lines with counts only", () => {
    const at = new Date(0);
    assert.equal(
      formatCallLine({ call: "queue", durationMs: 0, queued: 2 }, at),
      "1970-01-01T00:00:00.000Z call=queue ms=0 queued=2",
    );
    assert.equal(
      formatCallLine({ call: "queue", durationMs: 0, joined: 1 }, at),
      "1970-01-01T00:00:00.000Z call=queue ms=0 joined=1",
    );
    assert.equal(
      formatCallLine({ call: "held", durationMs: 0, chars: 70_000, limit: 58_982 }, at),
      "1970-01-01T00:00:00.000Z call=held ms=0 chars=70000 limit=58982",
    );
    assert.equal(
      formatCallLine({ call: "text_back", durationMs: 0, insert: 1 }, at),
      "1970-01-01T00:00:00.000Z call=text_back ms=0 insert=1",
    );
  });
});
