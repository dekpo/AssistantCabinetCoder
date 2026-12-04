/**
 * What lives with the conversation for the references with `@` (Lot P2f, D-062): the request's body
 * (the block before the text, old bodies left out, the newest cut only at the last rung), the saved
 * file (read strictly, a file of 0.16.0 still read), a fork, the summary's transcript, the webview
 * messages, and the log line (counts only).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  beginTurn,
  finishAnswer,
  forkConversation,
  mentionBlock,
  MENTION_LEAD,
  MENTION_LEFT_OUT,
  MENTION_CUT,
  newConversation,
  requestBody,
  type Conversation,
  type MentionRecord,
} from "../src/conversation";
import { HISTORY_FORMAT, parseConversation, serializeConversation } from "../src/history";
import { formatCallLine } from "../src/log";
import { parseWebviewMessage, MAX_MENU_QUERY_CHARS } from "../src/protocol";
import { transcript } from "../src/summary";

const T0 = 1_700_000_000_000;

const WHOLE: MentionRecord = {
  label: "src/a.ts",
  kind: "file",
  state: "whole",
  path: "src/a.ts",
  line: 1,
  header: "File src/a.ts (2 lines):",
  body: "1\tconst secret = 1;\n2\tconst other = 2;",
};
const POINTER: MentionRecord = {
  label: "big.txt",
  kind: "file",
  state: "pointer",
  path: "big.txt",
  header: "File big.txt (900 lines, 40000 characters): not included.",
};

function conversationWith(records: MentionRecord[]): Conversation {
  const conversation = newConversation("mi9xk2ab-0123abcd", T0, "cabinet-chat");
  beginTurn(conversation, "first question", "cabinet-chat", T0 + 1, [], "manual", records);
  conversation.turns[1]!.text = "first answer";
  finishAnswer(conversation, { outcome: "complete", phase: "answering" }, T0 + 2);
  beginTurn(conversation, "second question", "cabinet-chat", T0 + 3);
  return conversation;
}

function content(message: unknown): string {
  const value = (message as { content: unknown }).content;
  return typeof value === "string" ? value : JSON.stringify(value);
}

describe("the request's body", () => {
  it("puts the block before the message's text, in the same user message", () => {
    const body = requestBody(conversationWith([WHOLE, POINTER]), "cabinet-chat");
    const first = content(body.messages[0]);
    assert.ok(first.startsWith(MENTION_LEAD));
    assert.ok(first.endsWith("first question"));
    assert.ok(first.indexOf("const secret = 1;") < first.indexOf("first question"));
    assert.ok(first.includes("File big.txt (900 lines, 40000 characters): not included."));
    assert.equal(content(body.messages[2]), "second question");
  });

  it("is the same body as before for a conversation without references", () => {
    const plain = conversationWith([]);
    const body = requestBody(plain, "cabinet-chat");
    assert.deepEqual(
      body.messages.map((message) => content(message)),
      ["first question", "first answer", "second question"],
    );
  });

  it("leaves the bodies of the older messages out when the window asks, and keeps the pointers", () => {
    const conversation = conversationWith([WHOLE, POINTER]);
    beginTurn(conversation, "x", "cabinet-chat", T0 + 9);
    const body = requestBody(conversation, "cabinet-chat", undefined, undefined, undefined, {
      mentionsBefore: 2,
    });
    const first = content(body.messages[0]);
    assert.ok(first.includes(MENTION_LEFT_OUT));
    assert.equal(first.includes("const secret"), false);
    assert.ok(first.includes(WHOLE.header), "the header stays: the model knows what was shown");
    assert.ok(first.includes(POINTER.header));
  });

  it("cuts the newest message's block only when asked to", () => {
    const conversation = newConversation("mi9xk2ab-0123abcd", T0, "cabinet-chat");
    beginTurn(conversation, "look", "cabinet-chat", T0, [], "manual", [WHOLE]);
    const cut = requestBody(conversation, "cabinet-chat", undefined, undefined, undefined, {
      resultsCut: { from: 0, chars: 10 },
    });
    const text = content(cut.messages[0]);
    assert.ok(text.includes(MENTION_CUT));
    assert.equal(text.includes("const other"), false);
  });

  it("never changes what a block says by itself: it is a pure function of the records", () => {
    assert.equal(mentionBlock([WHOLE, POINTER]), mentionBlock([WHOLE, POINTER]));
    assert.equal(mentionBlock([WHOLE]).includes("src/a.ts"), true);
  });
});

describe("the saved conversation", () => {
  it("reads back the references exactly, and a fork keeps its own copy", () => {
    const conversation = conversationWith([
      { ...WHOLE, unsaved: true },
      POINTER,
      {
        label: "src/AGENTS.md",
        kind: "instructions",
        state: "whole",
        path: "src/AGENTS.md",
        header: "Instructions of the folder src:",
        body: "Use tabs.",
      },
    ]);
    const parsed = parseConversation(serializeConversation(conversation));
    assert.deepEqual(parsed, conversation);
    const fork = forkConversation(conversation, 2, "mi9xk2ab-ffffabcd", T0 + 50);
    assert.deepEqual(fork.turns[0], conversation.turns[0]);
    const turn = fork.turns[0];
    assert.ok(turn?.role === "user" && turn.mentions !== undefined);
    turn.mentions[0]!.label = "changed";
    assert.equal(
      (conversation.turns[0] as { mentions: MentionRecord[] }).mentions[0]?.label,
      "src/a.ts",
    );
  });

  it("still reads a file written by 0.16.0, which has no such field", () => {
    const raw = JSON.parse(serializeConversation(conversationWith([]))) as Record<string, unknown>;
    assert.equal(raw["format"], HISTORY_FORMAT);
    assert.equal(JSON.stringify(raw).includes("mentions"), false);
    const parsed = parseConversation(JSON.stringify(raw));
    assert.ok(parsed !== undefined);
  });

  it("reads the field strictly: a damaged entry drops the marks, never the conversation", () => {
    const raw = JSON.parse(serializeConversation(conversationWith([WHOLE]))) as {
      turns: { mentions?: Record<string, unknown>[] }[];
    };
    const damaged = (change: (entry: Record<string, unknown>) => void): unknown => {
      const copy = structuredClone(raw);
      change(
        (copy.turns[0] as { mentions: Record<string, unknown>[] }).mentions[0] as Record<
          string,
          unknown
        >,
      );
      const parsed = parseConversation(JSON.stringify(copy));
      assert.ok(parsed !== undefined, "the conversation is still read");
      return (parsed.turns[0] as { mentions?: unknown }).mentions;
    };
    assert.equal(
      damaged((entry) => (entry["kind"] = "script")),
      undefined,
    );
    assert.equal(
      damaged((entry) => (entry["state"] = "everything")),
      undefined,
    );
    assert.equal(
      damaged((entry) => (entry["header"] = 7)),
      undefined,
    );
    assert.equal(
      damaged((entry) => (entry["line"] = 0)),
      undefined,
    );
    assert.equal(
      damaged((entry) => (entry["body"] = { x: 1 })),
      undefined,
    );
    assert.notEqual(
      damaged((entry) => (entry["extra"] = "ignored")),
      undefined,
    );
  });
});

describe("the summary of the earlier messages", () => {
  it("keeps what each reference was (its header), never its body", () => {
    const conversation = conversationWith([WHOLE, POINTER]);
    const text = transcript(conversation, 2, 20_000);
    assert.ok(text.includes("Referred to: File src/a.ts (2 lines):"));
    assert.ok(
      text.includes("Referred to: File big.txt (900 lines, 40000 characters): not included."),
    );
    assert.equal(text.includes("const secret"), false);
    assert.ok(text.includes("User: first question"));
  });
});

describe("the webview's messages for the menu", () => {
  it("accepts a query with its number, and nothing else on it", () => {
    assert.deepEqual(parseWebviewMessage({ type: "mentionQuery", id: 3, query: "src/ap" }), {
      type: "mentionQuery",
      id: 3,
      query: "src/ap",
    });
    assert.deepEqual(parseWebviewMessage({ type: "mentionQuery", id: 0, query: "" }), {
      type: "mentionQuery",
      id: 0,
      query: "",
    });
  });

  it("refuses a query that is too long, has a NUL, or a bad number or extra field", () => {
    for (const message of [
      { type: "mentionQuery", id: 1, query: "x".repeat(MAX_MENU_QUERY_CHARS + 1) },
      { type: "mentionQuery", id: 1, query: "a\0b" },
      { type: "mentionQuery", id: -1, query: "a" },
      { type: "mentionQuery", id: 1.5, query: "a" },
      { type: "mentionQuery", id: 2 ** 40, query: "a" },
      { type: "mentionQuery", id: 1, query: 7 },
      { type: "mentionQuery", id: 1, query: "a", extra: true },
      { type: "mentionQuery", query: "a" },
    ]) {
      assert.equal(parseWebviewMessage(message), undefined, JSON.stringify(message));
    }
  });

  it("accepts the opening of a mark by places, and refuses anything else", () => {
    assert.deepEqual(parseWebviewMessage({ type: "openMention", turn: 0, mention: 2 }), {
      type: "openMention",
      turn: 0,
      mention: 2,
    });
    for (const message of [
      { type: "openMention", turn: -1, mention: 0 },
      { type: "openMention", turn: 0, mention: "a/b.ts" },
      { type: "openMention", turn: 0 },
      { type: "openMention", turn: 0, mention: 0, path: "/etc/passwd" },
    ]) {
      assert.equal(parseWebviewMessage(message), undefined, JSON.stringify(message));
    }
  });
});

describe("the log line", () => {
  const now = new Date(0);

  it("carries only counts for a request and for a menu search", () => {
    const request = formatCallLine(
      { call: "chat", durationMs: 5, mentions: 2, mentionChars: 1234, mentionPointers: 1 },
      now,
    );
    assert.match(request, /call=chat .*mentions=2 mention_chars=1234 mention_pointers=1/);
    const menu = formatCallLine(
      { call: "mention_menu", durationMs: 12, results: 40, indexed: 2549 },
      now,
    );
    assert.match(menu, /call=mention_menu ms=12 .*results=40 indexed=2549/);
  });

  it("drops a field that is not a count, so a path or a text cannot ride on it", () => {
    const line = formatCallLine(
      {
        call: "mention_menu",
        durationMs: 1,
        results: "src/secret.ts" as unknown as number,
        indexed: -1,
        mentions: 1.5,
        mentionChars: Number.NaN,
      },
      now,
    );
    assert.equal(line.includes("secret"), false);
    assert.equal(/results=|indexed=|mentions=|mention_chars=/.test(line), false);
  });
});
