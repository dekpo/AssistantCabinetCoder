/**
 * Lot P6c (D-082): an exact figure from a spreadsheet, asked of the desktop application's engine.
 * First what the engine was seen to leave out in silence (16 December 2026) and how a question is
 * checked against its answer; then the reply, the texts the model reads, the engine over a real
 * local pipe against a scripted application, and the whole path through a conversation.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { openChannel, type Channel } from "../src/channel";
import type { ChatResult, streamChat } from "../src/chat";
import type { ChatBody, ToolStep } from "../src/conversation";
import { nodeDesktopFiles, type DesktopBridge } from "../src/desktop";
import { parseConversation, serializeConversation } from "../src/history";
import { answerLanguageOf } from "../src/language";
import { LOG_TOOL_REASONS, formatCallLine, type CallRecord } from "../src/log";
import { TABLE_NOTES, TOOL_NOTES, describeNotComputed } from "../src/messages";
import type { HostMessage, ViewCall, ViewState } from "../src/protocol";
import { roleTools } from "../src/roles";
import {
  ChatSession,
  type SessionHost,
  type SessionOptions,
  type SessionResolution,
  type SessionWorkspace,
} from "../src/session";
import { FileStore, newConversationId } from "../src/store";
import {
  CARD_COLUMNS,
  COMPUTE_TABLE,
  COMPUTE_TABLE_PROMPT,
  MAX_TABLE_MISSES,
  MAX_TABLE_QUESTION_CHARS,
  MAX_TABLE_ROWS,
  TOO_MANY_MISSES_RESULT,
  cardTable,
  comparisonInWords,
  computeTableDefinition,
  doubtsOf,
  exactDifference,
  withAskedGroup,
  computedResult,
  createTableEngine,
  figureText,
  isTableFile,
  notComputedResult,
  parseTableReply,
  readCardTable,
  tableDesk,
  tableFailure,
  type ComputedTable,
  type TableEngine,
  type TableReply,
} from "../src/tables";
import {
  parseToolCall,
  runToolCall,
  systemPromptFor,
  toolDefinitionsFor,
  type ToolDeps,
} from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { startStub, type Stub } from "./stub-gateway/stub";
import {
  startFakeDesktop,
  type FakeDesktop,
  type FakeDesktopOptions,
} from "./support/fake-desktop";
import { listFiles, readText } from "./support/repo";

/** An accented letter, by its code: the repository holds plain text only. */
const letter = (code: number): string => String.fromCharCode(code);

/** A reply of the engine, as the real one wrote it (names changed). */
function reply(more: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    outcome: "computed",
    file: "site.ods",
    sheet: "Journal",
    kind: "sum",
    table: { columns: ["sum(Amount)"], rows: [["21825.3"]], truncated: false },
    result_rows: 1,
    filters: [],
    rows_counted: 26,
    ...more,
  };
}

const COUNT = {
  kind: "count",
  table: { columns: ["count"], rows: [["38"]], truncated: false },
  rows_counted: 38,
};
const GROUPS = {
  kind: "group_sums",
  table: {
    columns: ["Client", "sum(Amount)"],
    rows: [
      ["Alpha", "120.5"],
      ["Beta", "80"],
    ],
    total: "200.5",
    truncated: false,
  },
  result_rows: 2,
  rows_counted: 14,
};

function computed(question: string, more: Record<string, unknown> = {}): ComputedTable {
  const parsed = parseTableReply(reply(more), question);
  assert.ok(parsed.outcome === "computed");
  return parsed.table;
}

const doubts = (question: string, more: Record<string, unknown> = {}): string[] =>
  computed(question, more).doubts.map((doubt) =>
    doubt.text === undefined ? doubt.kind : `${doubt.kind} ${doubt.text}`,
  );

describe("what a question holds and the answer does not show (measured on the real engine)", () => {
  it("is said: a condition, a group, an exclusion, a number, a second calculation", () => {
    assert.deepEqual(doubts(`Nombre de lignes o${letter(0xf9)} Amount > 1000`, COUNT), [
      "number 1000",
      "condition",
    ]);
    assert.deepEqual(doubts("Les 5 plus grands Amount", COUNT), ["number 5", "count"]);
    assert.deepEqual(doubts("Total de Amount par vendeur"), ["group"]);
    const alpha = { filters: [{ column: "Client", kind: "equals", values: ["Alpha"] }] };
    assert.deepEqual(doubts("Total de Amount sauf Alpha", alpha), ["exclusion"]);
    assert.deepEqual(doubts("Total of Amount except Alpha", alpha), ["exclusion"]);
    const month = { filters: [{ column: "Date", kind: "month", values: ["1"] }] };
    assert.deepEqual(doubts("Total de Amount entre le 10 janvier et le 20 janvier", month), [
      "number 10",
      "number 20",
    ]);
    assert.deepEqual(doubts("Total de Amount pour Client = Alpha et Amount > 500", alpha), [
      "number 500",
    ]);
    assert.deepEqual(doubts("Total de Amount moins total de Amount pour Alpha", alpha), [
      "operation",
    ]);
    assert.deepEqual(doubts("Total de Amount et nombre de lignes par Client", GROUPS), [
      "operation",
    ]);
  });

  it("is not invented: the questions the engine answered as asked raise no doubt", () => {
    assert.deepEqual(doubts("Total de Amount"), []);
    assert.deepEqual(doubts("Total of Amount per Client", GROUPS), []);
    assert.deepEqual(doubts("Nombre de lignes", { ...COUNT, kind: "row_count" }), []);
    assert.deepEqual(
      doubts(`Total de Amount sup${letter(0xe9)}rieur ${letter(0xe0)} 1 000`, {
        filters: [
          { column: "Amount", kind: "greater_than", values: ["1.0"] },
          { column: "Amount", kind: "greater_than", values: ["1000.0"] },
        ],
      }),
      [],
    );
    assert.deepEqual(
      doubts("Total de Amount en janvier 2026", {
        filters: [
          { column: "Date", kind: "month", values: ["1"] },
          { column: "Date", kind: "year", values: ["2026"] },
        ],
      }),
      [],
    );
    assert.deepEqual(
      doubts("Total of Amount from 2026-01-10 to 2026-01-20", {
        filters: [{ column: "Date", kind: "date_range", values: ["2026-01-10", "2026-01-20"] }],
      }),
      [],
    );
    const ratio = {
      kind: "calculation",
      table: {
        columns: ["sum(Amount)", "sum(Tax)", "ratio"],
        rows: [["200", "40", "5"]],
        truncated: false,
      },
    };
    assert.deepEqual(doubts(`Total de Amount divis${letter(0xe9)} par total de Tax`, ratio), []);
    assert.deepEqual(doubts("Total of Amount divided by total of Tax", ratio), []);
    const months = {
      kind: "table",
      table: {
        columns: ["month(Date)", "sum(Amount)"],
        rows: [["2026-01", "5"]],
        truncated: false,
      },
    };
    assert.deepEqual(doubts("Total de Amount par mois", months), []);
    assert.deepEqual(
      doubts("2766,61 - 21825,3", {
        kind: "arithmetic",
        sheet: undefined,
        rows_counted: undefined,
        table: { columns: ["operation", "result"], rows: [["a", "b"]], truncated: false },
      }),
      [],
    );
  });

  it("does not take a column's own name for a condition", () => {
    const named = {
      table: { columns: ["sum(Cost per unit for 2026)"], rows: [["5"]], truncated: false },
    };
    assert.deepEqual(doubts("Total of Cost per unit for 2026", named), []);
  });
});

describe("a reply of the engine", () => {
  it("gives the figure with its source, and nothing for a count of zero", () => {
    assert.deepEqual(computed("Total de Amount", { total_rows_left_out: 2, cells_left_out: 0 }), {
      kind: "sum",
      columns: ["sum(Amount)"],
      rows: [["21825.3"]],
      resultRows: 1,
      filters: [],
      doubts: [],
      sheet: "Journal",
      rowsCounted: 26,
      totalRowsLeftOut: 2,
    });
  });

  it("rounds only what a division left with a long tail", () => {
    assert.equal(figureText("839.4346153846154"), "839.434615");
    assert.equal(figureText("0.30000000000000004"), "0.3");
    assert.equal(figureText("-2.0000000000000001"), "-2");
    for (const kept of ["21825.3", "38", "2026-01-12", "Alpha 1.23456789", "", "0.123456"]) {
      assert.equal(figureText(kept), kept);
    }
  });

  it("is checked: another shape computes nothing, a longer one is bounded", () => {
    for (const payload of [
      {},
      { outcome: "soon" },
      { outcome: "computed" },
      { outcome: "computed", table: { columns: [], rows: [] } },
      { outcome: "computed", table: { columns: ["a"], rows: "x" } },
    ]) {
      assert.deepEqual(parseTableReply(payload, "q"), {
        outcome: "failed",
        code: "channel_unknown",
      });
    }
    const many = computed("Total of Amount per Client", {
      table: {
        columns: ["Client", "sum(Amount)"],
        rows: Array.from({ length: 70 }, (_, index) => [`c${index}`, 5]),
        truncated: true,
      },
      result_rows: undefined,
    });
    assert.equal(many.rows.length, MAX_TABLE_ROWS);
    assert.ok(many.resultRows > many.rows.length, "a cut is never lost");
    assert.equal(many.rows[0]?.[1], "", "a cell that is not a text is not shown as a figure");
  });

  it("gives the reason and the names when there is no figure, and keeps an unknown reason", () => {
    const refused = parseTableReply(
      {
        outcome: "not_computable",
        reason: "which_column",
        candidates: ["Amount", "Tax", 5],
        sheets: [{ name: "Sheet1", columns: ["Client", "Amount"] }, { columns: [] }],
      },
      "Total",
    );
    assert.deepEqual(refused, {
      outcome: "not_computable",
      reason: "which_column",
      candidates: ["Amount", "Tax"],
      sheets: [{ name: "Sheet1", columns: ["Client", "Amount"] }],
    });
    const odd = parseTableReply({ outcome: "not_computable", reason: "<b>C:\\x</b>" }, "q");
    assert.ok(odd.outcome === "not_computable" && odd.reason === "unknown");
    const later = { outcome: "not_computable", reason: "new_reason", candidates: [], sheets: [] };
    assert.match(notComputedResult("a.ods", later as never), /^Not computed from a\.ods/);
    assert.equal(describeNotComputed("new_reason"), "not computed");
    assert.equal(describeNotComputed("toString"), "not computed");
  });

  it("is what a card keeps after a reload, and a malformed one is dropped", () => {
    const wide = computed("Total of Amount", {
      table: {
        columns: Array.from({ length: 20 }, (_, index) => `c${index}`),
        rows: [Array.from({ length: 20 }, () => "1")],
        truncated: false,
      },
    });
    const card = cardTable(wide);
    assert.equal(card.columns.length, CARD_COLUMNS);
    assert.equal(card.rows[0]?.length, CARD_COLUMNS);
    assert.equal(card.columnsLeftOut, 20 - CARD_COLUMNS);
    const full = {
      ...computed("Total de Amount par vendeur 7", {
        unit: "EUR",
        hidden_rows_counted: 3,
        filters: [{ column: "Paid", kind: "equals", values: ["no"] }],
      }),
      total: "5",
    };
    for (const table of [card, full]) {
      assert.deepEqual(readCardTable(JSON.parse(JSON.stringify(table))), table);
    }
    for (const bad of [undefined, null, 5, {}, { kind: "sum", columns: [], rows: [] }]) {
      assert.equal(readCardTable(bad), undefined);
    }
  });
});

describe("what the model reads of a calculation", () => {
  it("is the source first, what was computed, then the figure", () => {
    assert.equal(
      computedResult("data/site.ods", computed("Total de Amount", { total_rows_left_out: 1 })),
      [
        'Computed exactly by the desktop application from data/site.ods, sheet "Journal" (26 rows counted; no condition applied; 1 total rows written in the sheet left out):',
        "sum(Amount) = 21825.3",
      ].join("\n"),
    );
    const text = computedResult(
      "site.ods",
      computed("Total of Amount per Client for Paid = no", {
        ...GROUPS,
        result_rows: 80,
        filters: [{ column: "Paid", kind: "equals", values: ["no"] }],
      }),
    );
    assert.match(text, /conditions applied: Paid = no/);
    assert.match(text, /\[Only 2 of 80 rows are shown: never add them up/);
    assert.match(text, /total of every row: 200\.5\nClient \| sum\(Amount\)\nAlpha \| 120\.5/);
  });

  it("warns before the figure when something of the question is missing", () => {
    const text = computedResult("a.ods", computed("Total de Amount par vendeur"));
    assert.ok(text.indexOf("WARNING") < text.indexOf("sum(Amount) ="));
    assert.match(
      text,
      /no group was applied[^]*Never present this as the answer.*Call compute_table once more/,
    );
    const hint = (question: string, more: Record<string, unknown>): string =>
      computedResult("a.ods", computed(question, more));
    // The way round the real engine answers, and the one a model spoiled: told to ask for three
    // figures, it subtracted two of them itself, wrongly (16 December 2026).
    assert.match(
      hint("How many rows with Amount > 1000", COUNT),
      /says how many rows were counted/,
    );
    assert.match(
      hint("Total of Amount except Alpha", {
        filters: [{ column: "Client", kind: "equals", values: ["Alpha"] }],
      }),
      /cannot leave a value out: tell the user so/,
    );
  });

  it("names no source for an operation typed with its figures", () => {
    const text = computedResult(
      "site.ods",
      computed("2 + 2", {
        kind: "arithmetic",
        sheet: undefined,
        rows_counted: undefined,
        table: { columns: ["operation", "result"], rows: [["2 + 2", "4"]], truncated: false },
      }),
    );
    assert.equal(text.includes("site.ods"), false);
    assert.match(text, /name no source/);
  });

  it("never invites a guess, and asks again only where it can help", () => {
    const none = (reason: string): string =>
      notComputedResult("a.ods", {
        outcome: "not_computable",
        reason,
        candidates: [],
        sheets: [],
      });
    for (const reason of ["not_recognised", "which_column", "value_not_found"]) {
      assert.match(none(reason), /again once.*do not guess it/);
    }
    for (const reason of ["needs_model", "shown_in_the_application", "workbook_unreadable"]) {
      assert.doesNotMatch(none(reason), /again once/);
      assert.match(none(reason), /do not guess it/);
    }
    assert.match(TOO_MANY_MISSES_RESULT, /do not guess it/);
  });

  it("says for each refusal of the application what the user can do", () => {
    const said: Record<string, [string, RegExp]> = {
      document_not_in_folders: ["desktop_outside", /Data folder.*Analyse/],
      document_unknown: ["desktop_not_analysed", /press Analyse/],
      document_changed: ["desktop_changed", /press Analyse there again/],
      busy: ["desktop_busy", /Do not call compute_table again/],
      licence_required: ["desktop_licence", /Workstation licence.*Settings, then Licence/],
      channel_no_application: ["desktop_closed", /check that it is open/],
      channel_closed: ["desktop_closed", /check that it is open/],
      channel_lost: ["desktop_closed", /check that it is open/],
      channel_silent: ["desktop_busy", /Do not call compute_table again/],
      a_new_code: ["desktop_failed", /could not do/],
    };
    for (const [code, [reason, words]] of Object.entries(said)) {
      const failure = tableFailure(code);
      assert.equal(failure.reason, reason, code);
      assert.match(failure.result, words);
      assert.match(failure.result, /do not guess it/);
      assert.ok((LOG_TOOL_REASONS as readonly string[]).includes(failure.reason));
    }
    // A longer note would be lost when the conversation is read back.
    assert.ok(Object.values(TABLE_NOTES).every((note) => note !== "" && note.length <= 200));
  });

  it("is neutral about who the user is", () => {
    const FORBIDDEN =
      /lawyer|attorney|notary|solicitor|accountant|doctor|physician|law firm|your (company|firm|office)/i;
    assert.doesNotMatch(readText("src/tables.ts"), FORBIDDEN);
    assert.doesNotMatch(JSON.stringify(computeTableDefinition("French")), FORBIDDEN);
  });
});

describe("compute_table as a tool", () => {
  it("is offered, with its sentence, only when the application computes, and in every mode", () => {
    for (const mode of ["manual", "edit", "plan", "auto"] as const) {
      const names = (language?: string): string[] =>
        toolDefinitionsFor(false, mode, false, undefined, false, language).map(
          (tool) => tool.function.name,
        );
      assert.equal(names().includes(COMPUTE_TABLE), false);
      assert.equal(names("French").at(-1), COMPUTE_TABLE);
      assert.equal(systemPromptFor(false, mode).includes(COMPUTE_TABLE_PROMPT), false);
      assert.ok(
        systemPromptFor(false, mode, "English", false, false, true).endsWith(COMPUTE_TABLE_PROMPT),
      );
    }
  });

  it("names the language of the application, and stays short", () => {
    const french = JSON.stringify(computeTableDefinition("French"));
    const english = JSON.stringify(computeTableDefinition("English"));
    assert.match(french, /written in French.*Total de Amount/);
    assert.match(english, /written in English.*Total of Amount/);
    assert.ok(french.length < 1400, String(french.length));
  });

  it("checks its arguments", () => {
    const parse = (args: Record<string, unknown>) =>
      parseToolCall(COMPUTE_TABLE, JSON.stringify(args), false, false, false, true);
    assert.deepEqual(parse({ path: "a.ods", question: " Total de Amount ", sheet: " " }), {
      ok: true,
      request: {
        tool: COMPUTE_TABLE,
        path: "a.ods",
        question: "Total de Amount",
        sheet: undefined,
      },
    });
    for (const args of [
      {},
      { path: "a.ods" },
      { path: "a.ods", question: "  " },
      { path: "a.ods", question: "x".repeat(MAX_TABLE_QUESTION_CHARS + 1) },
      { path: "a.ods", question: "q", sheet: 5 },
      { path: "a.pdf", question: "q" },
      { path: "a", question: "q" },
    ]) {
      assert.equal(parse(args).ok, false, JSON.stringify(args).slice(0, 60));
    }
    const unknown = parseToolCall(COMPUTE_TABLE, "{}");
    assert.ok(!unknown.ok && unknown.reason === "unknown_tool");
    for (const file of ["a.xlsx", "a.XLS", "b/c.ods", "a.xlsm", "a.csv"]) {
      assert.ok(isTableFile(file), file);
    }
    assert.equal(isTableFile("a.csv/b"), false);
  });

  it("is one of the reading tools of a role", () => {
    assert.equal(roleTools(["read"]).allowed?.has(COMPUTE_TABLE), true);
    assert.equal(roleTools(["search"]).allowed?.has(COMPUTE_TABLE), false);
    assert.equal(roleTools([COMPUTE_TABLE]).allowed?.has(COMPUTE_TABLE), true);
  });
});

let parent: string;
let stub: Stub;
let counter = 0;
const desktops: FakeDesktop[] = [];
const sessions: ChatSession[] = [];
const stores: FileStore[] = [];
const SECRET = "FIGURE-SECRET-4471";

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-tables-")));
  stub = await startStub({});
});

after(async () => {
  sessions.forEach((session) => session.stop());
  await Promise.all(sessions.map((session) => session.flush()));
  await Promise.all(stores.map((store) => store.idle()));
  await Promise.all(desktops.map((desktop) => desktop.close()));
  await stub.close();
  closeAgents();
  await fs.rm(parent, { recursive: true, force: true });
});

async function engineOf(
  options: FakeDesktopOptions,
  computeMs?: number,
): Promise<{ desktop: FakeDesktop; engine: TableEngine; file: string; sha256: string }> {
  const desktop = await startFakeDesktop(options);
  desktops.push(desktop);
  counter += 1;
  const file = path.join(parent, `book-${counter}.ods`);
  await fs.writeFile(file, `bytes ${counter}`);
  const engine = createTableEngine({
    open: (openMs) =>
      openChannel({
        places: desktop.places,
        platform: process.platform,
        extensionVersion: "0.30.0",
        readText: async (name) => fs.readFile(name, "utf8").catch(() => undefined),
        ...(openMs === undefined ? {} : { openMs }),
      }),
    files: nodeDesktopFiles,
    languageOf: answerLanguageOf,
    ...(computeMs === undefined ? {} : { computeMs }),
  });
  const sha256 = createHash("sha256").update(`bytes ${counter}`).digest("hex");
  return { desktop, engine, file, sha256 };
}

async function until(condition: () => boolean, ms = 5000): Promise<void> {
  const started = Date.now();
  while (!condition()) {
    if (Date.now() - started > ms) {
      throw new Error("timed out");
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

describe("the engine, over a real local pipe", () => {
  it("is there only when the application is open and names the capability", async () => {
    const french = await engineOf({});
    assert.equal(await french.engine.language(), "French");
    await until(() => french.desktop.open() === 0);
    assert.deepEqual(
      french.desktop.requests.map((request) => request.verb),
      ["hello"],
      "nothing is asked to find out",
    );
    assert.equal(await (await engineOf({ language: "en-US" })).engine.language(), "English");
    assert.equal(
      await (await engineOf({ capabilities: ["dictation"] })).engine.language(),
      undefined,
    );
    const closed = await engineOf({});
    await closed.desktop.close();
    assert.equal(await closed.engine.language(), undefined);
  });

  it("sends the file's path, its SHA-256 and the question, then closes its connection", async () => {
    const { desktop, engine, file, sha256 } = await engineOf({ computes: () => reply() });
    const found = await engine.compute({ absolute: file, question: "Total de Amount" });
    assert.ok(found.outcome === "computed" && found.table.rows[0]?.[0] === "21825.3");
    await engine.compute({ absolute: file, question: "Total de Amount", sheet: "Journal" });
    assert.deepEqual(
      desktop.requests.filter((each) => each.verb === "table.compute").map((each) => each.payload),
      [
        { file: { path: file, sha256 }, question: "Total de Amount" },
        { file: { path: file, sha256 }, question: "Total de Amount", sheet: "Journal" },
      ],
    );
    await until(() => desktop.open() === 0);
  });

  it("asks one question at a time for the window, whatever the tabs do", async () => {
    let running = 0;
    let most = 0;
    const order: unknown[] = [];
    const engine = createTableEngine({
      open: () =>
        Promise.resolve({
          hello: { language: "fr-FR", capabilities: ["table_compute"] },
          request: (_verb: string, payload: Record<string, unknown>) => {
            running += 1;
            most = Math.max(most, running);
            order.push(payload["question"]);
            const answered = new Promise((resolve) => setTimeout(resolve, 10)).then(() => {
              running -= 1;
              return reply();
            });
            return { reply: answered };
          },
          close: () => undefined,
        } as unknown as Channel),
      files: {
        stamp: () => Promise.resolve({ size: 1, mtimeMs: 1 }),
        sha256: () => Promise.resolve("00"),
      },
      languageOf: answerLanguageOf,
    });
    const all = await Promise.all(
      ["a", "b", "c"].map((question) => engine.compute({ absolute: "/a.ods", question })),
    );
    assert.ok(all.every((each) => each.outcome === "computed"));
    assert.deepEqual(order, ["a", "b", "c"]);
    assert.equal(most, 1);
  });

  it("asks without the sheet's name a model invented, when the file has only one", async () => {
    const sheets = (names: string[]) => names.map((name) => ({ name, columns: ["Amount"] }));
    const of = (names: string[]) => (payload: Record<string, unknown>) =>
      payload["sheet"] === undefined || names.includes(payload["sheet"] as string)
        ? reply()
        : { outcome: "not_computable", reason: "not_recognised", sheets: sheets(names) };
    const single = await engineOf({ computes: of(["Journal"]) });
    const ask = (from: typeof single, sheet: string) =>
      from.engine.compute({ absolute: from.file, question: "Total de Amount", sheet });
    assert.equal((await ask(single, "Sheet1")).outcome, "computed");
    const several = await engineOf({ computes: of(["May", "June"]) });
    const refused = await ask(several, "Sheet1");
    assert.ok(refused.outcome === "not_computable" && refused.reason === "sheet_not_found");
    assert.match(notComputedResult("a.ods", refused), /no sheet of that name.*"May".*"June"/s);
    assert.equal((await ask(several, "May")).outcome, "computed");
  });

  it("gives the application's code, a lost connection and a silence, and then works again", async () => {
    const codes = await engineOf({ computes: () => "document_changed" });
    assert.deepEqual(await codes.engine.compute({ absolute: codes.file, question: "q" }), {
      outcome: "failed",
      code: "document_changed",
    });
    const lost = await engineOf({ closeAt: "hello" });
    const answer = await lost.engine.compute({ absolute: lost.file, question: "q" });
    assert.ok(answer.outcome === "failed" && tableFailure(answer.code).reason === "desktop_closed");
    let quiet = true;
    const silent = await engineOf({ computes: () => (quiet ? undefined : reply()) }, 80);
    assert.deepEqual(await silent.engine.compute({ absolute: silent.file, question: "q" }), {
      outcome: "failed",
      code: "channel_silent",
    });
    await until(() => silent.desktop.open() === 0);
    quiet = false;
    const next = await silent.engine.compute({ absolute: silent.file, question: "q" });
    assert.equal(next.outcome, "computed");
  });

  it("is dropped at once by Stop, whose connection closes", async () => {
    const { desktop, engine, file } = await engineOf({ computes: () => undefined });
    const controller = new AbortController();
    const asked = engine.compute({ absolute: file, question: "q", signal: controller.signal });
    await until(() => desktop.requests.some((each) => each.verb === "table.compute"));
    controller.abort();
    assert.deepEqual(await asked, { outcome: "failed", code: "cancelled" });
    await until(() => desktop.open() === 0);
    const before = desktop.connections();
    await engine.compute({ absolute: file, question: "q", signal: controller.signal });
    assert.equal(desktop.connections(), before, "a stopped request opens nothing");
  });

  it("reads no file that is gone", async () => {
    const { desktop, engine } = await engineOf({ computes: () => reply() });
    const gone = await engine.compute({ absolute: path.join(parent, "gone.ods"), question: "q" });
    assert.deepEqual(gone, { outcome: "failed", code: "file_unreadable" });
    assert.equal(desktop.connections(), 0);
  });
});

describe("the calculations of one answer", () => {
  const scripted = (replies: TableReply[]) => {
    const asked: string[] = [];
    const engine: Pick<TableEngine, "compute"> = {
      compute: (request) => {
        asked.push(request.question);
        return Promise.resolve(replies.shift() ?? { outcome: "failed", code: "x" });
      },
    };
    return { asked, desk: tableDesk(engine) };
  };
  const MISS: Extract<TableReply, { outcome: "not_computable" }> = {
    outcome: "not_computable",
    reason: "not_recognised",
    candidates: [],
    sheets: [],
  };

  it("never ask again an application that said it was busy", async () => {
    const { asked, desk } = scripted([{ outcome: "failed", code: "busy" }]);
    for (const question of ["a", "b", "c"]) {
      assert.deepEqual(await desk({ absolute: "/a.ods", question }), {
        outcome: "failed",
        code: "busy",
      });
    }
    assert.deepEqual(asked, ["a"]);
  });

  it("never ask an application again after a minute of silence", async () => {
    const silent: TableReply = { outcome: "failed", code: "channel_silent" };
    const { asked, desk } = scripted([silent]);
    await desk({ absolute: "/a.ods", question: "a" });
    const second = await desk({ absolute: "/a.ods", question: "b" });
    assert.deepEqual(second, { outcome: "failed", code: "busy" });
    assert.deepEqual(asked, ["a"]);
  });

  it("complete the first question that lost the group of the message", async () => {
    const asked: string[] = [];
    const figure = (): TableReply => ({
      outcome: "computed",
      table: {
        kind: "sum",
        columns: ["sum(Amount)"],
        rows: [["1"]],
        resultRows: 1,
        filters: [],
        doubts: [],
      },
    });
    const engine = (understands: boolean): Pick<TableEngine, "compute"> => ({
      compute: (request) => {
        asked.push(request.question);
        return Promise.resolve(
          understands || !request.question.includes("par Client") ? figure() : MISS,
        );
      },
    });
    const said = "What is the total of Amount by Client in data/a.ods?";
    const lost = { absolute: "/a.ods", question: "Total de Amount" };
    const desk = tableDesk(engine(true), said, "French");
    const first = await desk(lost);
    assert.ok(first !== "too_many_misses" && first.outcome === "computed");
    assert.equal(first.table.asked, "Total de Amount par Client");
    assert.match(computedResult("a.ods", first.table), /Question put to the engine: .*par Client/);
    assert.equal(readCardTable(first.table)?.asked, first.table.asked);
    // The next question of the same answer is the model's own.
    await desk(lost);
    assert.deepEqual(asked, ["Total de Amount par Client", "Total de Amount"]);
    // Not understood: the model's question, and the doubt beside the figure.
    const other = await tableDesk(engine(false), said, "French")(lost);
    assert.ok(other !== "too_many_misses" && other.outcome === "computed");
    assert.equal(other.table.asked, undefined);
    assert.deepEqual(other.table.doubts, [{ kind: "group" }]);
  });

  it("word a comparison as the engine reads it", () => {
    const words = (question: string, language = "French") => comparisonInWords(question, language);
    assert.equal(
      words("Total de Amount pour Amount > 1000"),
      "Total de Amount pour Amount plus de 1000",
    );
    assert.equal(
      words("Total de Amount pour Amount<1000"),
      "Total de Amount pour Amount moins de 1000",
    );
    assert.equal(
      words("Total of Amount where Amount > 5", "English"),
      "Total of Amount where Amount more than 5",
    );
    for (const same of ["Amount >= 1000", "Amount <> 1000", "Client = Alpha", "a > b"]) {
      assert.equal(words(same), same);
    }
  });

  it("doubt a condition that the engine put on another column", () => {
    const table = {
      kind: "sum",
      columns: ["sum(Credit)"],
      rows: [["1"]],
      resultRows: 1,
      filters: [{ column: "Credit", kind: "less_than", values: ["1000"] }],
      doubts: [],
    };
    const kinds = (question: string) => doubtsOf(question, table).map((doubt) => doubt.kind);
    assert.deepEqual(kinds("Total de Credit pour Debit moins de 1000"), ["column"]);
    assert.deepEqual(kinds("Total de Credit pour Credit moins de 1000"), []);
    assert.deepEqual(kinds("Total of Credit where Debit is less than 1000"), ["column"]);
    assert.deepEqual(kinds("Total de Credit inferieur a 1000"), []);
  });

  it("say how to count the rows above a figure", () => {
    assert.match(
      notComputedResult("a.ods", MISS, "Nombre de lignes avec Amount > 5"),
      /To count the rows above or below/,
    );
    assert.doesNotMatch(notComputedResult("a.ods", MISS, "Nombre de lignes"), /To count the rows/);
  });

  it("count the rows above a figure through the total that counts them", async () => {
    const asked: string[] = [];
    const answering = (column: string): Pick<TableEngine, "compute"> => ({
      compute: (request) => {
        asked.push(request.question);
        return Promise.resolve(
          request.question.startsWith("Total")
            ? {
                outcome: "computed",
                table: {
                  kind: "sum",
                  columns: ["sum(Amount)"],
                  rows: [["15453.79"]],
                  resultRows: 1,
                  filters: [{ column, kind: "greater_than", values: ["1000"] }],
                  rowsCounted: 12,
                  doubts: [],
                },
              }
            : MISS,
        );
      },
    });
    const question = "Nombre de lignes avec Amount > 1000";
    const right = await tableDesk(
      answering("Amount"),
      "",
      "French",
    )({ absolute: "/a.ods", question });
    assert.ok(right !== "too_many_misses" && right.outcome === "computed");
    assert.deepEqual([right.table.columns, right.table.rows], [["count"], [["12"]]]);
    assert.deepEqual(asked, ["Total de Amount pour Amount plus de 1000"]);
    // The condition landed elsewhere: that count is not the one asked.
    const other = await tableDesk(
      answering("Rate"),
      "",
      "French",
    )({ absolute: "/a.ods", question });
    assert.deepEqual(other, MISS);
  });

  it("warn when the question lost an exclusion of the message", async () => {
    const engine: Pick<TableEngine, "compute"> = {
      compute: () =>
        Promise.resolve({
          outcome: "computed",
          table: {
            kind: "sum",
            columns: ["sum(Amount)"],
            rows: [["1"]],
            resultRows: 1,
            filters: [],
            doubts: [],
          },
        }),
    };
    const kinds = async (message: string) => {
      const reply = await tableDesk(
        engine,
        message,
        "English",
      )({ absolute: "/a.ods", question: "Total of Amount" });
      return reply !== "too_many_misses" && reply.outcome === "computed"
        ? reply.table.doubts.map((each) => each.kind)
        : undefined;
    };
    assert.deepEqual(await kinds("Total of Amount except Client Alpha"), ["exclusion"]);
    assert.deepEqual(await kinds("Total of Amount, without a comment"), []);
  });

  it("subtract exactly", () => {
    assert.equal(exactDifference("21825.3", "7942.83"), "13882.47");
    assert.equal(exactDifference("10", "10.00"), "0");
    assert.equal(exactDifference("1.5", "2"), "-0.5");
    assert.equal(exactDifference("0.3", "0.1"), "0.2");
    assert.equal(exactDifference("12 %", "1"), undefined);
  });

  it("give a total without one value, from the two totals of the engine", async () => {
    const run = async (message: string, question: string) => {
      const asked: string[] = [];
      const engine: Pick<TableEngine, "compute"> = {
        compute: (request) => {
          asked.push(request.question);
          const part = request.question.includes("Alpha");
          return Promise.resolve(
            parseTableReply(
              part
                ? reply({
                    table: { columns: ["sum(Amount)"], rows: [["7942.83"]] },
                    filters: [{ column: "Client", kind: "equals", values: ["Alpha"] }],
                    rows_counted: 10,
                  })
                : reply({
                    table: { columns: ["sum(Amount)"], rows: [["21825.3"]] },
                    rows_counted: 26,
                  }),
              request.question,
            ),
          );
        },
      };
      const given = await tableDesk(engine, message, "French")({ absolute: "/a.ods", question });
      assert.ok(given !== "too_many_misses" && given.outcome === "computed");
      return { asked, table: given.table };
    };
    const said = "Quel est le total de Amount sans le client Alpha dans a.ods ?";
    for (const question of [
      "Total de Amount pour Client != Alpha",
      "Total de Amount moins total de Amount pour Client = Alpha",
      "Total de Amount pour Client = Alpha",
    ]) {
      const { asked, table } = await run(said, question);
      assert.deepEqual(table.rows, [["13882.47"]], question);
      assert.equal(table.rowsCounted, 16);
      assert.deepEqual(table.doubts, []);
      assert.deepEqual(asked, [question, "Total de Amount"]);
      assert.match(computedResult("a.ods", table), /only for Client other than Alpha, = 13882.47/);
    }
    const comma = await run(
      "Dans a.ods, quel est le total de Amount sans le client Alpha ?",
      "Total de Amount sans Client Alpha",
    );
    assert.deepEqual(comma.table.rows, [["13882.47"]]);
    // Anything more in the message: the part stays a part, with its warning.
    for (const more of [
      "total de Amount sans le client Alpha pour le site Nyon",
      "total de Amount sans les clients Alpha et Beta",
      "total de Amount pour le client Alpha, sans commentaire",
    ]) {
      const { table } = await run(more, "Total de Amount pour Client != Alpha");
      assert.deepEqual(table.rows, [["7942.83"]], more);
      assert.equal(table.doubts[0]?.kind, "exclusion");
    }
  });

  it("see a group only where the message asks for one", () => {
    const total = "Total de Amount";
    const complete = (message: string, question = total, language = "French") =>
      withAskedGroup(message, question, language);
    assert.equal(complete("total de Amount par Client dans a.ods ?"), "Total de Amount par Client");
    assert.equal(
      complete("total par Type de frais dans a.ods"),
      "Total de Amount par Type de frais",
    );
    assert.equal(
      complete("Amount for each Client, please", "Total of Amount", "English"),
      "Total of Amount per Client",
    );
    assert.equal(
      complete("total par Client", "Total de Amount pour Client"),
      "Total de Amount par Client",
    );
    for (const none of [
      "le total de Amount",
      "par exemple le total de Amount",
      "total of Amount in the file sent by Paul",
      "Amount, by the way",
      "Amount divided by",
    ]) {
      assert.equal(complete(none), undefined, none);
    }
    assert.equal(complete("Amount by Client", "Total de Amount par Client"), undefined);
  });

  it("stop after several questions in a row without a figure, for that file only", async () => {
    const { asked, desk } = scripted(Array.from({ length: MAX_TABLE_MISSES + 1 }, () => MISS));
    for (let index = 0; index < MAX_TABLE_MISSES; index++) {
      assert.deepEqual(await desk({ absolute: "/a.ods", question: "q" }), MISS);
    }
    assert.equal(await desk({ absolute: "/a.ods", question: "q" }), "too_many_misses");
    assert.equal(asked.length, MAX_TABLE_MISSES);
    assert.deepEqual(await desk({ absolute: "/b.ods", question: "q" }), MISS);
  });
});

/** The panel's host, with the figures of a scripted engine. */
class Host implements SessionHost {
  readonly posted: HostMessage[] = [];
  readonly logs: CallRecord[] = [];
  now = 1_700_000_000_000;
  constructor(
    readonly store: FileStore,
    readonly workspace: SessionWorkspace,
  ) {}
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
  state(): ViewState {
    const last = this.posted.filter((message) => message.type === "state").pop();
    assert.ok(last !== undefined && last.type === "state");
    return last.state;
  }
}

/** A model that asks these questions, one per step, then answers. */
function model(questions: string[], bodies: ChatBody[]): NonNullable<SessionOptions["send"]> {
  let at = 0;
  return ((_options, body, handlers): Promise<ChatResult> => {
    bodies.push(JSON.parse(JSON.stringify(body)) as ChatBody);
    handlers.onFirstEvent();
    const question = questions[at];
    at += 1;
    const result = { outcome: "complete", phase: "answering", durationMs: 1 } as const;
    if (question === undefined) {
      handlers.onText("The total is there.");
      return Promise.resolve(result);
    }
    const args = JSON.stringify({ path: `${SECRET}.ods`, question });
    return Promise.resolve({
      ...result,
      toolCalls: [{ id: `call_${at}`, name: COMPUTE_TABLE, arguments: args }],
    });
  }) as typeof streamChat;
}

async function ask(
  questions: string[],
  options: FakeDesktopOptions,
  mode = "manual",
): Promise<{ host: Host; session: ChatSession; bodies: ChatBody[]; desktop: FakeDesktop }> {
  const { desktop, engine } = await engineOf(options);
  counter += 1;
  const root = path.join(parent, `project-${counter}`);
  await fs.mkdir(root);
  await fs.writeFile(path.join(root, `${SECRET}.ods`), "a workbook");
  const store = new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  const host = new Host(store, {
    availability: () => "on",
    roots: () => [root],
    fs: nodeWorkspaceFs,
    showProposal: () => Promise.resolve(),
    closeProposal: () => Promise.resolve(),
    applyProposal: () => Promise.resolve("applied"),
    tables: engine,
  });
  const bodies: ChatBody[] = [];
  const session = new ChatSession(host, {
    answerUpdateMs: 5,
    saveEveryMs: 20,
    send: model(questions, bodies),
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model: "cabinet-chat" });
  await session.receive({ type: "selectMode", mode });
  await session.receive({ type: "send", text: "How much?" });
  return { host, session, bodies, desktop };
}

const steps = (session: ChatSession): ToolStep[] =>
  session.conversation.turns.flatMap((turn) =>
    turn.role === "assistant" ? (turn.steps ?? []).flatMap((round) => round.calls) : [],
  );

function lastAnswer(host: Host) {
  const turn = host.state().turns.at(-1);
  assert.ok(turn?.role === "assistant");
  const calls: ViewCall[] = (turn.steps ?? []).flatMap((round) => round.calls);
  return { turn, calls };
}

describe("a figure in a conversation", () => {
  it("comes with its card and its source, in Plan too, and survives a reload", async () => {
    const { host, session, bodies } = await ask(
      ["Total de Amount"],
      { computes: () => reply() },
      "plan",
    );
    assert.ok(JSON.stringify(bodies[0]?.tools).includes(COMPUTE_TABLE));
    assert.ok(JSON.stringify(bodies[0]?.messages).includes("call compute_table"));
    const { turn, calls } = lastAnswer(host);
    assert.equal(calls[0]?.status, "done");
    assert.deepEqual(calls[0]?.table, {
      question: "Total de Amount",
      columns: ["sum(Amount)"],
      rows: [["21825.3"]],
      source: [`${SECRET}.ods`, "sheet Journal", "26 rows counted", "no condition"],
    });
    assert.equal(turn.tableDoubt, undefined);
    const again = parseConversation(serializeConversation(session.conversation));
    assert.deepEqual(again, session.conversation);
    assert.notEqual(steps(session)[0]?.table, undefined);
  });

  it("is not offered when the application is closed; a call made anyway says so", async () => {
    const { host, bodies, desktop } = await ask(["Total de Amount"], {
      capabilities: ["dictation"],
    });
    assert.equal(JSON.stringify(bodies[0]?.tools).includes(COMPUTE_TABLE), false);
    assert.equal(JSON.stringify(bodies[0]?.messages).includes(COMPUTE_TABLE), false);
    const { calls } = lastAnswer(host);
    assert.equal(calls[0]?.note, TABLE_NOTES.desktop_failed);
    assert.equal(
      desktop.requests.some((each) => each.verb === "table.compute"),
      false,
    );
  });

  it("wears its warning on the card and under the answer, until a better question", async () => {
    const answers = (payload: Record<string, unknown>) =>
      payload["question"] === "Total de Amount par Client" ? reply(GROUPS) : reply();
    const first = await ask(["Total de Amount par vendeur"], { computes: answers });
    const shown = lastAnswer(first.host);
    assert.match(shown.calls[0]?.table?.warning ?? "", /Check this figure.*no group was made/);
    assert.equal(shown.turn.tableDoubt, shown.calls[0]?.table?.warning);
    const second = await ask(["Total de Amount par vendeur", "Total de Amount par Client"], {
      computes: answers,
    });
    const better = lastAnswer(second.host);
    assert.notEqual(better.calls[0]?.table?.warning, undefined);
    assert.equal(better.calls[1]?.table?.warning, undefined);
    assert.equal(better.turn.tableDoubt, undefined);
  });

  it("says what to do when there is none, and asks a busy application once", async () => {
    const outside = await ask(["Total de Amount"], { computes: () => "document_not_in_folders" });
    const shown = lastAnswer(outside.host).calls[0];
    assert.equal(shown?.status, "failed");
    assert.equal(shown?.note, TABLE_NOTES.desktop_outside);
    assert.deepEqual(shown?.table, { question: "Total de Amount" });
    const busy = await ask(["a", "b"], { computes: () => "busy" });
    assert.equal(busy.desktop.requests.filter((each) => each.verb === "table.compute").length, 1);
    assert.equal(steps(busy.session)[1]?.result, tableFailure("busy").result);
  });

  it("writes no name, no question and no figure in the log", async () => {
    const { host } = await ask([`Total de ${SECRET}`], { computes: () => reply() });
    const lines = host.logs.map((record) => formatCallLine(record, new Date(0)));
    const line = lines.find((each) => each.includes("call=tool"));
    assert.match(line ?? "", /tool=compute_table/);
    assert.match(line ?? "", /via=desktop/);
    assert.equal(lines.join("\n").includes(SECRET), false);
    assert.equal(lines.join("\n").includes("21825"), false);
  });
});

describe("a workbook read as a file", () => {
  const workbook: DesktopBridge = {
    lookUp: () =>
      Promise.resolve({
        kind: "workbook",
        sheets: [{ name: "Journal", rows: 38, columns: [] }],
      } as never),
  };
  const read = async (more: Partial<ToolDeps>): Promise<string> => {
    await fs.writeFile(path.join(parent, "read.ods"), "x");
    const outcome = await runToolCall("read_file", JSON.stringify({ path: "read.ods" }), {
      fs: nodeWorkspaceFs,
      roots: [parent],
      proposeEdit: () => Promise.resolve("rejected"),
      desktop: workbook,
      ...more,
    });
    assert.equal(outcome.note, TOOL_NOTES.sheets(1));
    return outcome.result;
  };

  it("names compute_table when it is offered, else the application", async () => {
    assert.match(await read({ tableTool: true }), /call compute_table with these column names/);
    assert.match(await read({}), /tell the user to ask it there/);
    const search = roleTools(["read_file"]).allowed;
    assert.ok(search !== undefined);
    assert.match(
      await read({ tableTool: true, roleTools: search }),
      /tell the user to ask it there/,
    );
  });
});

describe("the module's own limits", () => {
  it("opens no connection itself and writes nothing", () => {
    const source = readText("src/tables.ts");
    assert.doesNotMatch(source, /node:|writeFile|console\./);
    const users = listFiles("src", [".ts"]).filter((file) =>
      readText(file).includes("table.compute"),
    );
    assert.deepEqual(
      users.map((file) => path.basename(file)),
      ["tables.ts"],
    );
  });
});
