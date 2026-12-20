/**
 * Lot P8e (D-099, asked by the owner in the human test): under an answer about a spreadsheet written
 * while the desktop application could not compute, the panel says why and that the application gives
 * exact figures. The question was still answered by the model; the line is the panel's, counted from
 * the question and the calls, never from the model's text, and it survives a reload.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as vm from "node:vm";
import { ChannelError, type Channel } from "../src/channel";
import type { AssistantTurn, Conversation, ToolStep, UserTurn } from "../src/conversation";
import { parseConversation, serializeConversation } from "../src/history";
import { answerLanguageOf } from "../src/language";
import { PANEL, TABLES_MISSING } from "../src/messages";
import { MAX_MESSAGE_CHARS, type ViewState, type ViewTurn } from "../src/protocol";
import { labels, markTablesMissing, viewTurn } from "../src/session";
import { createTableEngine, tableMissingOf, type TableMissing } from "../src/tables";
import { newConversationId } from "../src/store";
import { fakeWindow } from "./support/fake-dom";
import { readText } from "./support/repo";

function engine(open: () => Promise<Channel>) {
  return createTableEngine({
    open,
    files: {
      stamp: () => Promise.resolve({ size: 1, mtimeMs: 1 }),
      sha256: () => Promise.resolve("00"),
    },
    languageOf: answerLanguageOf,
  });
}

const channel = (capabilities: string[]): Channel =>
  ({
    hello: { language: "fr-FR", capabilities },
    close: () => undefined,
  }) as unknown as Channel;

const ID = newConversationId(1);

const read = (path: string): ToolStep =>
  ({ id: "1", name: "read_file", arguments: JSON.stringify({ path }), status: "done" }) as ToolStep;

function conversation(
  text: string,
  calls: ToolStep[],
  missing: TableMissing | undefined,
  more: Partial<UserTurn> = {},
  state: AssistantTurn["state"] = "complete",
): Conversation {
  const answer: AssistantTurn = {
    role: "assistant",
    model: "coder-medium",
    text: "I could not compute it.",
    state,
    at: 2,
    ...(calls.length === 0 ? {} : { steps: [{ text: "", calls }] }),
    ...(missing === undefined ? {} : { tablesMissing: missing }),
  };
  return {
    id: ID,
    title: "",
    createdAt: 1,
    updatedAt: 2,
    model: "coder-medium",
    turns: [{ role: "user", text, at: 1, ...more }, answer],
  };
}

function lineOf(current: Conversation): string | undefined {
  const views = current.turns.map((turn) => viewTurn(turn));
  markTablesMissing(views, current);
  const last = views[1];
  assert.ok(last?.role === "assistant");
  return last.tablesMissing;
}

describe("why exact figures were not offered", () => {
  it("reads the reason from the channel: closed or off, too old, none here", async () => {
    assert.equal(tableMissingOf(new ChannelError("channel_old")), "old");
    assert.equal(tableMissingOf(new ChannelError("channel_no_application")), "none");
    assert.equal(tableMissingOf(new ChannelError("channel_closed")), "closed");
    assert.equal(tableMissingOf(new Error("anything")), "closed");
    const closed = engine(() => Promise.reject(new ChannelError("channel_closed")));
    assert.equal(closed.missing?.(), undefined, "never asked");
    assert.equal(await closed.language(), undefined);
    assert.equal(closed.missing?.(), "closed");
    const old = engine(() => Promise.resolve(channel(["dictation"])));
    assert.equal(await old.language(), undefined);
    assert.equal(old.missing?.(), "old");
    const open = engine(() => Promise.resolve(channel(["dictation", "table_compute"])));
    assert.equal(await open.language(), "French");
    assert.equal(open.missing?.(), undefined);
  });
});

describe("the panel's line under an answer about a spreadsheet", () => {
  it("names the application and what to do, for each reason", () => {
    for (const reason of ["closed", "old", "none"] as const) {
      const said = lineOf(conversation("Total de Debit dans data/a.csv ?", [], reason));
      assert.equal(said, TABLES_MISSING[reason]);
      assert.match(said ?? "", /Assistant Cabinet desktop application/);
      assert.match(said ?? "", /without a language model/);
    }
    assert.match(TABLES_MISSING.closed, /Settings > Extensions/);
    assert.match(TABLES_MISSING.old, /Update it/);
  });

  it("comes when the question names, refers to or reads a spreadsheet", () => {
    assert.ok(lineOf(conversation("Total of data/sales.xlsx?", [], "closed")));
    assert.ok(lineOf(conversation("Total of 'Q1.ods'.", [], "closed")));
    assert.ok(
      lineOf(
        conversation("Total of this file", [], "closed", {
          mentions: [{ label: "data/a.csv", kind: "file", state: "whole", path: "data/a.csv" }],
        } as Partial<UserTurn>),
      ),
    );
    assert.ok(lineOf(conversation("What is the total?", [read("data/a.csv")], "closed")));
  });

  it("stays away from other answers, from an answer still coming, and when figures were offered", () => {
    assert.equal(lineOf(conversation("Fix src/app.ts", [read("src/app.ts")], "closed")), undefined);
    assert.equal(lineOf(conversation("Total of a.csv", [], undefined)), undefined);
    assert.equal(lineOf(conversation("Total of a.csv", [], "closed", {}, "pending")), undefined);
  });

  it("is kept with the answer after a reload, and a value of another shape is dropped", () => {
    const saved = conversation("Total of a.csv", [], "old");
    const back = parseConversation(serializeConversation(saved));
    assert.ok(back !== undefined);
    assert.equal(lineOf(back), TABLES_MISSING.old);
    const odd = serializeConversation(saved).replace(
      '"tablesMissing":"old"',
      '"tablesMissing":"x"',
    );
    const dropped = parseConversation(odd);
    assert.ok(dropped !== undefined);
    const answer = dropped.turns[1];
    assert.ok(answer?.role === "assistant");
    assert.equal(answer.tablesMissing, undefined);
  });

  it("is drawn under the answer, as text", () => {
    const page = fakeWindow();
    vm.runInNewContext(readText("media/panel.js"), page.sandbox);
    page.receive({
      type: "labels",
      labels: labels(),
      maxChars: MAX_MESSAGE_CHARS,
      tooLong: PANEL.tooLong(MAX_MESSAGE_CHARS),
    });
    const current = conversation("Total of a.csv", [], "closed");
    const views: ViewTurn[] = current.turns.map((turn) => viewTurn(turn));
    markTablesMissing(views, current);
    const state: ViewState = {
      conversationId: "c1",
      turns: views,
      phase: "idle",
      since: undefined,
      models: ["coder-medium"],
      model: "coder-medium",
      history: [],
      notice: undefined,
      draft: undefined,
    };
    page.receive({ type: "state", state });
    const line = page.app.byClass("tables-missing")[0];
    assert.ok(line !== undefined);
    assert.equal(line.textContent, TABLES_MISSING.closed);
  });
});
