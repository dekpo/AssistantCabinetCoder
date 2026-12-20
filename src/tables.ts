/**
 * Lot P6c (D-082): an exact figure from a spreadsheet, computed by the desktop application's engine
 * and never by a language model. The question goes through the application's local channel (its
 * verb `table.compute`; contract: section 9.3 of its `docs/handoffs/CODER-EXTENSION.md`), in words
 * and in the application's language; the answer is a figure with its source, or why there is none.
 * Nothing is written anywhere, and no question, name or figure reaches a log.
 *
 * **The engine can leave out a part of a question without saying so** (measured on 16 December
 * 2026: a condition "> 1000" ignored, "except X" answered for X alone). So every result says what
 * was really computed, and `doubtsOf` looks in the question for what the answer does not show.
 *
 * Pure apart from the channel it is given: what the model reads is built here, what the user reads
 * is in `messages.ts`.
 */
import { ChannelError, type Channel } from "./channel";
import { Fingerprints, DESKTOP_WORKBOOK_EXTENSIONS, type DesktopFiles } from "./desktop";
import { describeTableFilter } from "./messages";

export const COMPUTE_TABLE = "compute_table";
/** The capability the application names when it can compute. */
export const TABLE_CAPABILITY = "table_compute";
/** The longest question of the contract. */
export const MAX_TABLE_QUESTION_CHARS = 2_000;
const MAX_TABLE_PATH_CHARS = 1_024;
/** The most rows of the contract, and the most columns a card keeps. */
export const MAX_TABLE_ROWS = 50;
export const CARD_COLUMNS = 12;
const MAX_CELL_CHARS = 200;
const MAX_NAME_CHARS = 255;

/** How long the application may take to say whether it computes, before a message goes. */
export const TABLE_PROBE_MS = 1_000;
/** How long one calculation may take (measured: 1 to 4 s, once 27 s after a start). */
export const TABLE_COMPUTE_MS = 60_000;
/** Questions about one file that gave no figure in a row, in one answer, before no more is asked. */
export const MAX_TABLE_MISSES = 3;

/** The endings of the files the engine computes on: the workbooks, and CSV. */
export const TABLE_EXTENSIONS: readonly string[] = [...DESKTOP_WORKBOOK_EXTENSIONS, "csv"];

export function isTableFile(file: string): boolean {
  const ending = /\.([^./\\]+)$/.exec(file)?.[1]?.toLowerCase();
  return ending !== undefined && TABLE_EXTENSIONS.includes(ending);
}

// --- What the application answers -----------------------------------------------------------------

export interface TableFilter {
  column: string;
  /** `equals`, `contains`, `greater_than`, `month`...; the list is not closed. */
  kind: string;
  values: string[];
}

/**
 * Why a figure may not be the one asked: a number of the question that the answer does not show, a
 * group or a condition it does not show, an exclusion (the engine has none), rows counted where no
 * count was asked, or one figure where the question asks for a calculation between two. `unread`
 * (Lot P7e) is the engine's own word: a part of the question it did not read.
 */
export const TABLE_DOUBTS = [
  "number",
  "group",
  "condition",
  "exclusion",
  "count",
  "operation",
  "column",
  "unread",
] as const;
export type TableDoubtKind = (typeof TABLE_DOUBTS)[number];
export interface TableDoubt {
  kind: TableDoubtKind;
  /** The number, or the part that was not read, as the question writes it. */
  text?: string;
}

/** A figure, or a table of figures, with its source. Saved with the conversation, for its card. */
export interface ComputedTable {
  kind: string;
  columns: string[];
  rows: string[][];
  total?: string;
  /** How many rows the whole result has; more than `rows` when it was cut. */
  resultRows: number;
  /** Columns of the result that the card does not keep. */
  columnsLeftOut?: number;
  unit?: string;
  /** Absent for an operation typed with its figures: no file was read. */
  sheet?: string;
  filters: TableFilter[];
  rowsCounted?: number;
  totalRowsLeftOut?: number;
  hiddenRowsCounted?: number;
  cellsLeftOut?: number;
  doubts: TableDoubt[];
  /** The question put to the engine, when it is not the model's own (`withAskedGroup`). */
  asked?: string;
}

export type TableReply =
  | { outcome: "computed"; table: ComputedTable }
  | {
      outcome: "not_computable";
      reason: string;
      candidates: string[];
      sheets: { name: string; columns: string[] }[];
    }
  /** A machine code: the application's, or the channel's. */
  | { outcome: "failed"; code: string };

function recordOf(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function textOf(value: unknown, most: number): string | undefined {
  return typeof value === "string" ? value.slice(0, most) : undefined;
}

function textsOf(value: unknown, count: number, most = MAX_NAME_CHARS): string[] {
  return Array.isArray(value)
    ? value
        .filter((each): each is string => typeof each === "string")
        .slice(0, count)
        .map((each) => each.slice(0, most))
    : [];
}

function wholeOf(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

/** A figure with at most six decimals, the engine's own rule for a typed operation. */
export function figureText(cell: string): string {
  if (!/^-?\d{1,15}\.\d{7,}$/.test(cell)) {
    return cell;
  }
  return Number(cell)
    .toFixed(6)
    .replace(/\.?0+$/, "");
}

/** The application's reply, checked; an outcome this extension does not know computes nothing. */
export function parseTableReply(payload: Record<string, unknown>, question: string): TableReply {
  if (payload["outcome"] === "not_computable") {
    const reason = payload["reason"];
    const sheets = Array.isArray(payload["sheets"]) ? payload["sheets"] : [];
    return {
      outcome: "not_computable",
      reason: typeof reason === "string" && /^[a-z_]{1,64}$/.test(reason) ? reason : "unknown",
      candidates: textsOf(payload["candidates"], 50),
      sheets: sheets.slice(0, 50).flatMap((each) => {
        const sheet = recordOf(each);
        const name = textOf(sheet?.["name"], MAX_NAME_CHARS);
        return name === undefined ? [] : [{ name, columns: textsOf(sheet?.["columns"], 64) }];
      }),
    };
  }
  const table = recordOf(payload["table"]);
  const columns = textsOf(table?.["columns"], 64);
  const list = table?.["rows"];
  if (payload["outcome"] !== "computed" || columns.length === 0 || !Array.isArray(list)) {
    return { outcome: "failed", code: "channel_unknown" };
  }
  const rows = list
    .slice(0, MAX_TABLE_ROWS)
    .map((row) =>
      columns.map((_, index) =>
        figureText(textOf(Array.isArray(row) ? row[index] : undefined, MAX_CELL_CHARS) ?? ""),
      ),
    );
  const filters = (Array.isArray(payload["filters"]) ? payload["filters"] : [])
    .slice(0, 20)
    .flatMap((each): TableFilter[] => {
      const filter = recordOf(each);
      const column = textOf(filter?.["column"], MAX_NAME_CHARS);
      const kind = textOf(filter?.["kind"], 32);
      return column === undefined || kind === undefined
        ? []
        : [
            {
              column,
              kind,
              // A threshold of 1000 comes as `1000.0`.
              values: textsOf(filter?.["values"], 20).map((value) =>
                value.replace(/^(-?\d+)\.0$/, "$1"),
              ),
            },
          ];
    });
  const resultRows = wholeOf(payload["result_rows"]) ?? rows.length;
  const computed: ComputedTable = {
    kind: textOf(payload["kind"], 64) ?? "",
    columns,
    rows,
    // The cut is said by a field of its own too: either one is enough.
    resultRows: Math.max(resultRows, table?.["truncated"] === true ? rows.length + 1 : rows.length),
    filters,
    doubts: [],
  };
  const total = textOf(table?.["total"], MAX_CELL_CHARS);
  const optional: [keyof ComputedTable, string | number | undefined][] = [
    ["total", total === undefined ? undefined : figureText(total)],
    ["unit", textOf(payload["unit"], 32)],
    ["sheet", textOf(payload["sheet"], MAX_NAME_CHARS)],
    ["rowsCounted", wholeOf(payload["rows_counted"])],
    ["totalRowsLeftOut", wholeOf(payload["total_rows_left_out"])],
    ["hiddenRowsCounted", wholeOf(payload["hidden_rows_counted"])],
    ["cellsLeftOut", wholeOf(payload["cells_left_out"])],
  ];
  for (const [key, value] of optional) {
    if (value !== undefined && value !== "" && value !== 0) {
      Object.assign(computed, { [key]: value });
    }
  }
  computed.doubts = withUnread(
    doubtsOf(question, computed),
    textsOf(payload["not_understood"], MAX_UNREAD_PARTS, MAX_UNREAD_CHARS),
  );
  return { outcome: "computed", table: computed };
}

// --- What the question asked and the answer does not show ----------------------------------------

/** Lower case, without accents: the question's words compared with the engine's two languages. */
function plain(text: string): string {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
}

/** Words of the two languages the engine reads (French, then English), without accents. */
const GROUP_WORDS =
  /(?<!divisee? |multipliee? |divided |multiplied )\b(?:par|selon|pour chaque|by|per|for each)\b/;
/**
 * A group in the words of a message, up to the file or the next clause: "by Client", never "sent by
 * Paul" nor "by default". The second capture is the name that follows the word.
 */
const ASKED_GROUP =
  /(?<![\p{L}\d])(?<!(?:fourni|envoy.|cr..|calcul.|sign.|.crit|remis|re.u|sent|made|given|written|signed|created|provided|computed)(?:es?|s)? )(?:par|selon|pour chaque|by|per|for each) (?!exemple|rapport|d.faut|example|default|hand|the way)([^\s,.;:?!()]+(?: (?!(?:dans|sur|pour|avec|et|depuis|in|from|on|for|with|and|of)(?![\p{L}\d]))[^\s,.;:?!()/]+){0,3})(?![^\s,;:?!]*[/.]\p{L})/iu;
/** Words that ask for a second figure: a difference, a ratio, or a count beside a total. */
const OPERATION_WORDS =
  /(?<!au )\bmoins\b(?! de \d)|\b(?:divisee?|multipliee?|difference|ratio|minus|divided|multiplied)\b/;
const SECOND_COUNT = /\b(?:nombre de|combien de|number of|how many)\b/;
const CONDITION_WORDS = /\b(?:pour|ou|dont|quand|avec|for|where|when|whose|with)\b|[<>=]/;
const EXCLUSION_WORDS =
  /\b(?:sauf|hors|excepte|sans|exclure|excluant|pas|autres? que|different|except|excluding|without|not|other than)\b|!=|<>/;
/** An exclusion in the words of a message, where "not" and "without" have many other uses. */
const ASKED_EXCLUSION =
  /\b(?:sauf|hors(?! tax)|excepte|excluant|sans les?|sans la|except|excluding)\b/;
const COUNT_WORDS = /\b(?:combien|nombre|compte|compter|how many|number|count)\b/;

/** A condition on a figure: what stands between its first word and its comparison is a column. */
const COMPARED =
  /\b(?:pour|ou|dont|quand|avec|for|where|when|whose|with) (?:les? |la |the )?(.+?) (?:est |is )?(?:superieure?s?|inferieure?s?|plus de|moins de|greater|higher|lower|more|less|over|under|above|below|[<>])/;

const COMPARISON =
  /\b(?:superieure?s?|inferieure?s?|plus de|moins de|greater|higher|lower|more than|less than|over|under|above|below)\b|[<>]/;

/** A calculation writes the condition of one figure in its heading: `sum(Credit)[month.1]`. */
export function hasOwnConditions(table: Pick<ComputedTable, "columns">): boolean {
  return table.columns.some((column) => column.endsWith("]"));
}

/** Every number in a text, as figures: `1 000,5` is 1000.5 and `2026-01-10` gives 2026, 1, 10. */
function numbersIn(text: string): { text: string; value: number }[] {
  return [
    ...text.matchAll(
      /(?<![\p{L}\d.,])\d{1,3}(?: \d{3})+(?:[.,]\d+)?|(?<![\p{L}\d])\d+(?:[.,]\d+)?/gu,
    ),
  ].map((match) => ({
    text: match[0],
    value: Number(match[0].replace(/ /g, "").replace(",", ".")),
  }));
}

/**
 * What the question holds that the result does not show. A doubt is a warning beside the figure,
 * never a refusal: it errs on the side of saying something.
 */
export function doubtsOf(question: string, table: ComputedTable): TableDoubt[] {
  if (table.kind === "arithmetic") {
    return [];
  }
  // The names the answer shows are taken out first: a column may be called "Cost per unit".
  const names = [
    ...table.columns.map((column) => /\((.*)\)/.exec(column)?.[1] ?? column),
    ...table.filters.flatMap((filter) => [filter.column, ...filter.values]),
    ...(table.sheet === undefined ? [] : [table.sheet]),
  ]
    .map((name) => plain(name).trim())
    .filter((name) => /\p{L}{2}/u.test(name))
    .sort((a, b) => b.length - a.length);
  let asked = plain(question);
  for (const name of names) {
    asked = asked.split(name).join(" # ");
  }
  const doubts: TableDoubt[] = [];
  const shown = new Set<number>([
    ...table.filters.flatMap((filter) =>
      filter.values.flatMap((value) => [
        Number(value),
        ...value.split(/[^\d]+/).map((part) => (part === "" ? NaN : Number(part))),
      ]),
    ),
    // "The 5 largest groups": as many rows as asked.
    ...(table.columns.length > 1 ? [table.rows.length] : []),
  ]);
  for (const number of numbersIn(asked)) {
    if (!shown.has(number.value) && !doubts.some((doubt) => doubt.text === number.text)) {
      doubts.push({ kind: "number", text: number.text });
    }
  }
  // The first column is a group's unless its heading is one of the engine's figures.
  const heading = table.columns[0] ?? "";
  const grouped =
    /^(?:month|quarter|year|week|weekday|day)\(/.test(heading) ||
    !/^(?:[a-z_]+\(.*\)(?:\[.*\])?|count|difference|sum|ratio|percent)$/.test(heading);
  if (GROUP_WORDS.test(asked) && !grouped) {
    doubts.push({ kind: "group" });
  }
  if (EXCLUSION_WORDS.test(asked)) {
    doubts.push({ kind: "exclusion" });
  } else if (
    CONDITION_WORDS.test(asked) &&
    table.filters.length === 0 &&
    !grouped &&
    !hasOwnConditions(table)
  ) {
    doubts.push({ kind: "condition" });
  }
  // "Total of Credit for Debit below 1000": the engine puts the comparison on the column it adds up.
  const compared = COMPARED.exec(plain(question))?.[1];
  if (
    compared !== undefined &&
    table.filters.some(
      (filter) =>
        /^(?:greater|less)_than$/.test(filter.kind) &&
        !compared.includes(plain(filter.column).trim()),
    )
  ) {
    doubts.push({ kind: "column" });
  }
  if ((table.kind === "count" || table.kind === "row_count") && !COUNT_WORDS.test(asked)) {
    doubts.push({ kind: "count" });
  }
  if (
    (OPERATION_WORDS.test(asked) && table.kind !== "calculation") ||
    (SECOND_COUNT.test(asked) && !table.columns.some((column) => /^count\b/.test(column)))
  ) {
    doubts.push({ kind: "operation" });
  }
  return doubts;
}

/** The most parts of a question named as not read, and the longest one, in characters. */
const MAX_UNREAD_PARTS = 5;
const MAX_UNREAD_CHARS = 64;

/**
 * Lot P7e (D-087): the parts of the question that the engine itself says it did not read (its
 * contract 9.3, `not_understood`, application 0.2.8). It names a group and a date only, so our own
 * doubts stay; the ones that say the same thing less exactly give way.
 */
function withUnread(doubts: readonly TableDoubt[], parts: readonly string[]): TableDoubt[] {
  const unread = parts.map((part) => part.trim()).filter((part) => part !== "");
  const numbers = unread.flatMap((part) => numbersIn(part).map((number) => number.value));
  return [
    ...unread.map((text): TableDoubt => ({ kind: "unread", text })),
    ...doubts.filter(
      (each) =>
        !(each.kind === "group" && unread.some((part) => GROUP_WORDS.test(plain(part)))) &&
        !(
          each.kind === "number" &&
          numbersIn(each.text ?? "").every((number) => numbers.includes(number.value))
        ),
    ),
  ];
}

// --- What the model reads ------------------------------------------------------------------------

/** What each doubt tells the model. */
const DOUBT_TEXTS: Readonly<Record<TableDoubtKind, string>> = {
  number: "the question's number is not part of what was computed",
  group: "no group was applied",
  condition: "no condition was applied",
  exclusion: "the engine cannot exclude a value: one that the question names is the one it kept",
  count: "rows were counted, although the question does not ask for a count",
  operation: "a part of the calculation was left out",
  column: "the condition was put on another column than the one of the question",
  unread: "a part of the question was not read",
};

/** How to ask again, for the questions the engine was seen to misread and has a way for. */
const COUNT_HINT =
  "To count the rows above or below a figure, call compute_table for the total of that column above or below it: the result says how many rows were counted.";

function againHint(table: ComputedTable): string {
  const kinds = new Set(table.doubts.map((doubt) => doubt.kind));
  if (kinds.has("exclusion") || (kinds.has("operation") && table.filters.length > 0)) {
    return "The engine cannot leave a value out: tell the user so, and do not subtract figures yourself.";
  }
  if (table.columns[0] === "count" && kinds.has("number")) {
    return COUNT_HINT;
  }
  return "Call compute_table once more, in simpler words.";
}

function doubtText(doubt: TableDoubt): string {
  switch (doubt.kind) {
    case "number":
      return `the number ${doubt.text ?? ""} of the question is not part of what was computed`;
    case "unread":
      return `the engine did not read "${doubt.text ?? ""}", so the figure is without that part`;
    default:
      return DOUBT_TEXTS[doubt.kind];
  }
}

/**
 * A computed result for the model: its source and what was computed come first, so that a long
 * table cut to the window never loses them.
 */
export function computedResult(display: string, table: ComputedTable): string {
  const lines: string[] = [];
  if (table.kind === "arithmetic") {
    lines.push(
      "Computed exactly from the figures of the question. No file was read: name no source.",
    );
  } else {
    const facts = [
      ...(table.rowsCounted === undefined ? [] : [`${table.rowsCounted} rows counted`]),
      ...(table.filters.length > 0
        ? [`conditions applied: ${table.filters.map(describeTableFilter).join("; ")}`]
        : hasOwnConditions(table)
          ? []
          : ["no condition applied"]),
      ...(table.unit === undefined ? [] : [`unit ${table.unit}`]),
      ...(table.totalRowsLeftOut === undefined
        ? []
        : [`${table.totalRowsLeftOut} total rows written in the sheet left out`]),
      ...(table.hiddenRowsCounted === undefined
        ? []
        : [`${table.hiddenRowsCounted} hidden rows counted`]),
      ...(table.cellsLeftOut === undefined
        ? []
        : [`${table.cellsLeftOut} cells that are not figures left out`]),
    ];
    lines.push(
      `Computed exactly by the desktop application from ${display}${table.sheet === undefined ? "" : `, sheet "${table.sheet}"`} (${facts.join("; ")}):`,
    );
  }
  if (table.asked !== undefined) {
    lines.push(`Question put to the engine: ${table.asked}`);
  }
  if (table.doubts.length > 0) {
    lines.push(`WARNING: this is not the figure asked: ${table.doubts.map(doubtText).join("; ")}.`);
  }
  const left = table.resultRows - table.rows.length;
  if (left > 0) {
    lines.push(
      `[Only ${table.rows.length} of ${table.resultRows} rows are shown: never add them up nor complete a figure from them.]`,
    );
  }
  if (table.total !== undefined) {
    lines.push(`total of every row: ${table.total}`);
  }
  if (table.rows.length === 1) {
    const row = table.rows[0] ?? [];
    // A figure under a condition wears it: a small model reads the last lines best.
    const only =
      table.filters.length === 0
        ? ""
        : `, only for ${table.filters.map(describeTableFilter).join("; ")},`;
    lines.push(...table.columns.map((column, index) => `${column}${only} = ${row[index] ?? ""}`));
  } else {
    lines.push(table.columns.join(" | "), ...table.rows.map((row) => row.join(" | ")));
  }
  if (table.doubts.length > 0) {
    lines.push(
      `Never present this as the answer. ${againHint(table)} In the end, tell the user which part the engine left out.`,
    );
  }
  return lines.join("\n");
}

/** The user's step for a file the application does not hold, in the words of its window. */
const COPY_AND_ANALYSE =
  "Tell the user to copy the file into the Data folder of the desktop application and to press Analyse there, then to ask again.";
const NO_GUESS = "Do not compute the figure yourself and do not guess it.";

/** Why a question gave no figure, for the reasons the contract names; any other is not computed. */
const REASON_TEXTS: Readonly<Record<string, string>> = {
  column_not_found: "a column of the question is not in the file",
  value_not_found: "a value of the question is not in the file",
  which_column: "the question does not say which column to compute",
  ambiguous_sheet_name: "the sheet is not clear",
  // This module's own: the engine says `not_recognised` for a sheet that does not exist.
  sheet_not_found: "the file has no sheet of that name",
  empty_sheet: "no row matches the question",
  grouping_not_supported: "this group is not one the engine makes",
  not_recognised: "the engine did not understand the question",
  needs_model: "it asks for an explanation or a description, not for a calculation",
  rows_disabled:
    "it lists rows, which the user keeps on the computer; a total or a count can still be computed",
  one_workbook_only: "the question names another file: name no file in it",
  shown_in_the_application:
    "this report is shown only in the desktop application's window, where the user can ask for it",
  workbook_unreadable: "the desktop application could not read the file",
};

/** The reasons another question cannot help with. */
const FINAL_REASONS = new Set(["needs_model", "shown_in_the_application", "workbook_unreadable"]);

/** The most names of columns given to word a better question. */
const MAX_NAMED_COLUMNS = 40;

/** A question without a figure, for the model: why, and the names a better question can use. */
export function notComputedResult(
  display: string,
  reply: Extract<TableReply, { outcome: "not_computable" }>,
  question = "",
): string {
  const why = Object.hasOwn(REASON_TEXTS, reply.reason)
    ? REASON_TEXTS[reply.reason]
    : `the engine gives the reason ${reply.reason.replace(/_/g, " ")}`;
  const lines = [`Not computed from ${display}: ${why}.`];
  if (reply.candidates.length > 0) {
    lines.push(`Choose between: ${reply.candidates.join(", ")}.`);
  }
  for (const sheet of reply.sheets) {
    const more = sheet.columns.length - MAX_NAMED_COLUMNS;
    lines.push(
      `Sheet "${sheet.name}", columns: ${sheet.columns.slice(0, MAX_NAMED_COLUMNS).join(", ")}${more > 0 ? ` and ${more} more` : ""}.`,
    );
  }
  const asked = plain(question);
  if (COUNT_WORDS.test(asked) && COMPARISON.test(asked)) {
    lines.push(COUNT_HINT);
  }
  lines.push(
    FINAL_REASONS.has(reply.reason)
      ? `Say so to the user. ${NO_GUESS}`
      : `Call compute_table again once, in simpler words and with these names. If what the user asked for is not among them, or if it fails again, tell the user so. ${NO_GUESS}`,
  );
  return lines.join("\n");
}

/** The words a failed calculation is logged and shown by (`tools.ToolReason`). */
export type TableReason =
  | "desktop_outside"
  | "desktop_not_analysed"
  | "desktop_changed"
  | "desktop_busy"
  | "desktop_closed"
  | "desktop_licence"
  | "desktop_failed";

/** A failure of the channel or of the application: its word, and what the model is told. */
export function tableFailure(code: string): { reason: TableReason; result: string } {
  const told = (reason: TableReason, why: string) => ({
    reason,
    result: `Not computed: ${why} ${NO_GUESS}`,
  });
  switch (code) {
    case "document_not_in_folders":
      return told(
        "desktop_outside",
        `this file is not in the desktop application's folders, so its engine does not know it. ${COPY_AND_ANALYSE}`,
      );
    case "document_unknown":
      return told(
        "desktop_not_analysed",
        "the desktop application has not analysed this file. Tell the user to press Analyse there, then to ask again.",
      );
    case "document_changed":
      return told(
        "desktop_changed",
        "this file changed since the desktop application analysed it. Tell the user to press Analyse there again, then to ask again.",
      );
    // A minute without an answer: the application is open and slow, so its switch is not the matter.
    case "channel_silent":
    case "busy":
      return told(
        "desktop_busy",
        "the desktop application is busy with other work. Do not call compute_table again for this message: tell the user to ask again in a moment.",
      );
    case "licence_required":
      return told(
        "desktop_licence",
        "calculations need an active Workstation licence of the desktop application. Tell the user to open its Settings, then Licence.",
      );
    case "channel_no_application":
    case "channel_closed":
    case "channel_lost":
      return told(
        "desktop_closed",
        "the desktop application does not answer. Tell the user to check that it is open, then to ask again.",
      );
    default:
      return told(
        "desktop_failed",
        "the desktop application could not do this calculation. Tell the user.",
      );
  }
}

/** The result once several questions about a file gave no figure in a row. */
export const TOO_MANY_MISSES_RESULT = `Not run: the last questions about this file gave no figure. Tell the user that it could not be computed, and what you asked. ${NO_GUESS}`;

/**
 * The model's question with the group that the user's message asks for and that the question lost;
 * `undefined` when it has a group, or when none was asked. The name is the user's own; the word
 * before it is the one of the engine's language.
 */
export function withAskedGroup(
  message: string,
  question: string,
  language: string | undefined,
): string | undefined {
  const name = GROUP_WORDS.test(plain(question)) ? undefined : ASKED_GROUP.exec(message)?.[1];
  if (name === undefined) {
    return undefined;
  }
  // "Total of Amount for Client", without a value: the group half lost, so its end is replaced.
  let rest = question.trim().replace(/[.?!]+$/, "");
  if (plain(rest).endsWith(` ${plain(name)}`) && plain(rest).length === rest.length) {
    rest = rest.slice(0, -name.length - 1).replace(/ (?:pour|de|du|et|for|of|and)$/i, "");
  }
  return `${rest} ${language === "French" ? "par" : "per"} ${name}`;
}

/** The engine reads a comparison in words, never as a sign: "> 1000" is "plus de 1000". */
export function comparisonInWords(question: string, language: string | undefined): string {
  const [more, less] = language === "French" ? ["plus de", "moins de"] : ["more than", "less than"];
  return question.replace(
    /(?<![<>=!]) ?([<>]) ?(?=\d)/g,
    (_, sign: string) => ` ${sign === ">" ? more : less} `,
  );
}

/** "Number of rows where Amount is above 1000", in the two languages: the column, then the figure. */
const ROWS_COMPARED =
  /^(?:nombre|combien|number|how many|count)(?![\p{L}]).*? (?:pour|o.|dont|avec|for|where|with|whose) (?:les? |la |the )?(.+?)(?: est| is)? (plus de|moins de|sup.rieure?s? .|inf.rieure?s? .|more than|less than|greater than|over|under|above|below) (\d+(?:[.,]\d+)?)[ .?]*$/iu;

interface RowsCompared {
  column: string;
  above: boolean;
  figure: string;
  question: string;
}

/**
 * The engine reads no comparison in a count, but a total under a comparison says how many rows it
 * counted: the total is asked, and the rows it counted are the answer.
 */
function rowsCompared(question: string, language: string | undefined): RowsCompared | undefined {
  const found = ROWS_COMPARED.exec(question.trim());
  const [, column, word, figure] = found ?? [];
  if (column === undefined || word === undefined || figure === undefined) {
    return undefined;
  }
  const above = /^(?:plus|sup|more|greater|over|above)/i.test(word);
  const value = figure.replace(",", ".");
  return {
    column,
    above,
    figure: value,
    question:
      language === "French"
        ? `Total de ${column} pour ${column} ${above ? "plus" : "moins"} de ${value}`
        : `Total of ${column} for ${column} ${above ? "more" : "less"} than ${value}`,
  };
}

/** The count a total gives, only when its one condition is exactly the one asked. */
function countOf(table: ComputedTable, asked: RowsCompared): ComputedTable | undefined {
  const [filter, ...others] = table.filters;
  return filter !== undefined &&
    others.length === 0 &&
    table.kind === "sum" &&
    table.rowsCounted !== undefined &&
    filter.kind === (asked.above ? "greater_than" : "less_than") &&
    plain(filter.column) === plain(asked.column) &&
    Number(filter.values[0]) === Number(asked.figure)
    ? {
        kind: "count",
        columns: ["count"],
        rows: [[String(table.rowsCounted)]],
        resultRows: 1,
        ...(table.sheet === undefined ? {} : { sheet: table.sheet }),
        filters: table.filters,
        rowsCounted: table.rowsCounted,
        doubts: [],
      }
    : undefined;
}

/** `a - b` on figures written with a point, without a rounding: "21825.3" and "7942.83". */
export function exactDifference(a: string, b: string): string | undefined {
  const parts = [a, b].map((text) => /^(-?)(\d+)(?:\.(\d+))?$/.exec(text));
  const scale = Math.max(...parts.map((part) => part?.[3]?.length ?? 0));
  const [first, second] = parts.map((part) =>
    part === null ? undefined : BigInt(`${part[1]}${part[2]}${(part[3] ?? "").padEnd(scale, "0")}`),
  );
  if (first === undefined || second === undefined) {
    return undefined;
  }
  const left = first - second;
  const digits = (left < 0n ? -left : left).toString().padStart(scale + 1, "0");
  const whole = digits.slice(0, digits.length - scale);
  const rest = digits.slice(digits.length - scale).replace(/0+$/, "");
  return `${left < 0n ? "-" : ""}${whole}${rest === "" ? "" : `.${rest}`}`;
}

/**
 * The engine leaves nothing out: asked for a total without a value, it gives the total of that
 * value. The question that gives the whole, when this is what happened; a small model invents the
 * difference, so `without` makes it.
 */
function wholeQuestion(table: ComputedTable, language: string | undefined): string | undefined {
  const [filter, ...others] = table.filters;
  const french = language === "French";
  if (
    filter?.kind !== "equals" ||
    filter.values.length !== 1 ||
    others.length > 0 ||
    table.columns.length !== 1 ||
    table.rows.length !== 1 ||
    table.doubts.some((each) => each.kind !== "exclusion" && each.kind !== "operation")
  ) {
    return undefined;
  }
  if (table.kind === "count") {
    return french ? "Nombre de lignes" : "Number of rows";
  }
  const column =
    table.kind === "sum" ? /^sum\((.+)\)$/.exec(table.columns[0] ?? "")?.[1] : undefined;
  return column === undefined ? undefined : french ? `Total de ${column}` : `Total of ${column}`;
}

/**
 * Whether the message leaves out this value and says nothing else: with another condition, a group or
 * a second value, what the engine kept may not be what the user leaves out.
 */
function leavesOut(message: string, value: string | undefined): boolean {
  const said = plain(message);
  const found =
    /\b(?:sauf|hors|excepte|excluant|sans|autres? que|except|excluding|without|other than) (.*)$/s.exec(
      said,
    );
  const name = plain(value ?? "").trim();
  const before = found?.[1]?.split(name)[0] ?? "";
  return (
    name !== "" &&
    found?.[1] !== undefined &&
    found[1].includes(name) &&
    before.split(" ").length <= 5 &&
    !GROUP_WORDS.test(said) &&
    !/\b(?:pour|avec|dont|quand|et|ou|ni|for|where|when|whose|with|and|or|nor)\b|[<>=]/.test(
      said,
    ) &&
    !/[,;]/.test(found[1])
  );
}

/** The whole without the part of one value, both computed by the engine; `undefined`: not sure. */
function without(whole: ComputedTable, part: ComputedTable): ComputedTable | undefined {
  const figure = exactDifference(whole.rows[0]?.[0] ?? "", part.rows[0]?.[0] ?? "");
  const [filter] = part.filters;
  return figure === undefined ||
    filter === undefined ||
    whole.filters.length > 0 ||
    whole.doubts.length > 0 ||
    whole.kind !== part.kind ||
    whole.sheet !== part.sheet ||
    whole.columns.join() !== part.columns.join() ||
    whole.rowsCounted === undefined ||
    part.rowsCounted === undefined
    ? undefined
    : {
        ...whole,
        rows: [[figure]],
        filters: [{ ...filter, kind: "not_equals" }],
        rowsCounted: whole.rowsCounted - part.rowsCounted,
      };
}

function doubt(table: ComputedTable, kind: TableDoubtKind): void {
  if (!table.doubts.some((each) => each.kind === kind)) {
    table.doubts.push({ kind });
  }
}

/** The sentence of the system prompt, only when the tool is offered. */
export const COMPUTE_TABLE_PROMPT =
  "For any figure from a spreadsheet or a CSV file (a total, a count, an average, a share), call compute_table: never compute it yourself, from rows or from other figures, and never guess it. Give the figure with its file and sheet; when it cannot be computed, say so.";

/** Example questions in the two languages of the engine, with invented column names. */
const EXAMPLES: Readonly<Record<string, string>> = {
  French:
    '"Total de Amount", "Moyenne de Amount par Client", "Total de Amount pour Client = Alpha", "Total de Amount sans Client Alpha"',
  English:
    '"Total of Amount", "Average of Amount per Client", "Total of Amount for Client = Alpha", "Total of Amount without Client Alpha"',
};

/** The tool as the model reads it: the question's language is the application's. */
export function computeTableDefinition(language: string) {
  return {
    type: "function" as const,
    function: {
      name: COMPUTE_TABLE as typeof COMPUTE_TABLE,
      description:
        "Computes one exact figure, or one table of figures, from a spreadsheet or CSV file of the project, with the desktop application's engine.",
      parameters: {
        type: "object" as const,
        properties: {
          path: {
            type: "string",
            description: `Path of the file (${TABLE_EXTENSIONS.map((ending) => `.${ending}`).join(", ")}).`,
          },
          question: {
            type: "string",
            description: `The whole calculation asked for, written in ${language}, in short words: the column, then its group or its condition when the user gives one (never drop it). Column names exactly as the file writes them, without the file's name. Examples: ${EXAMPLES[language] ?? EXAMPLES["English"] ?? ""}. One condition at most.`,
          },
          sheet: {
            type: "string",
            description: "Leave it out, unless a result named several sheets.",
          },
        },
        required: ["path", "question"],
      },
    },
  };
}

// --- The application's engine --------------------------------------------------------------------

export interface TableRequest {
  /** The file's real, absolute path. */
  absolute: string;
  question: string;
  sheet?: string | undefined;
  signal?: AbortSignal | undefined;
}

export interface TableEngine {
  /**
   * The language a question is asked in, when the application is open and computes; `undefined`
   * otherwise: the tool is then not offered.
   */
  language(): Promise<string | undefined>;
  /**
   * Lot P8e (D-099): why the last `language()` found no calculation, or `undefined` when it found
   * one (or was never asked).
   */
  missing?(): TableMissing | undefined;
  compute(request: TableRequest): Promise<TableReply>;
}

/**
 * Lot P8e (D-099): why exact figures could not be offered. `closed`: no application answered (not
 * open, or its extension channel off); `old`: an application too old to compute for the extension;
 * `none`: no such application on this kind of computer.
 */
export const TABLE_MISSING = ["closed", "old", "none"] as const;
export type TableMissing = (typeof TABLE_MISSING)[number];

export function isTableMissing(value: unknown): value is TableMissing {
  return typeof value === "string" && (TABLE_MISSING as readonly string[]).includes(value);
}

/** The reason of a failed probe, from the channel's code. */
export function tableMissingOf(error: unknown): TableMissing {
  if (error instanceof ChannelError) {
    if (error.code === "channel_old") {
      return "old";
    }
    if (error.code === "channel_no_application") {
      return "none";
    }
  }
  return "closed";
}

export interface TableEngineOptions {
  /** Opens the application's channel (`channel.openChannel`), within `openMs`. */
  open(openMs?: number): Promise<Channel>;
  files: Pick<DesktopFiles, "stamp" | "sha256">;
  /** The name of the language of a locale (`language.answerLanguageOf`). */
  languageOf(locale: string): string;
  computeMs?: number;
}

/**
 * The engine of one editor window. The application makes one calculation at a time, so the tabs of
 * the window wait for each other here; one connection serves one calculation and is closed after it.
 */
export function createTableEngine(options: TableEngineOptions): TableEngine {
  const fingerprints = new Fingerprints(options.files);
  let last: Promise<unknown> = Promise.resolve();

  async function ask(request: TableRequest): Promise<TableReply> {
    if (request.signal?.aborted === true) {
      return { outcome: "failed", code: "cancelled" };
    }
    let channel: Channel | undefined;
    let timer: NodeJS.Timeout | undefined;
    let stop: (() => void) | undefined;
    try {
      const sha256 = await fingerprints.of(request.absolute);
      if (sha256 === undefined) {
        return {
          outcome: "not_computable",
          reason: "workbook_unreadable",
          candidates: [],
          sheets: [],
        };
      }
      channel = await options.open();
      if (!channel.hello.capabilities.includes(TABLE_CAPABILITY)) {
        return { outcome: "failed", code: "not_offered" };
      }
      const open = channel;
      const ended = new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new ChannelError("channel_silent")),
          options.computeMs ?? TABLE_COMPUTE_MS,
        );
        stop = () => reject(new ChannelError("cancelled"));
        request.signal?.addEventListener("abort", stop, { once: true });
        if (request.signal?.aborted === true) {
          stop();
        }
      });
      const put = async (sheet: string | undefined): Promise<TableReply> => {
        const { reply } = open.request("table.compute", {
          file: {
            ...(request.absolute.length <= MAX_TABLE_PATH_CHARS ? { path: request.absolute } : {}),
            sha256,
          },
          question: request.question,
          ...(sheet === undefined ? {} : { sheet }),
        });
        // A late failure of a calculation that was given up is nobody's: never unhandled.
        reply.catch(() => undefined);
        return parseTableReply(await Promise.race([reply, ended]), request.question);
      };
      const { sheet } = request;
      const answered = await put(sheet);
      // A small model invents the sheet's name (`Sheet1`), and the engine only says that it did not
      // understand. With one sheet there is nothing to choose: the question goes without the name.
      if (
        sheet === undefined ||
        answered.outcome !== "not_computable" ||
        answered.sheets.length === 0 ||
        answered.sheets.some((each) => each.name === sheet)
      ) {
        return answered;
      }
      return answered.sheets.length === 1
        ? await put(undefined)
        : { ...answered, reason: "sheet_not_found" };
    } catch (error) {
      return {
        outcome: "failed",
        code: error instanceof ChannelError ? error.code : "file_unreadable",
      };
    } finally {
      clearTimeout(timer);
      if (stop !== undefined) {
        request.signal?.removeEventListener("abort", stop);
      }
      // Closing the connection also drops what the application still computes.
      channel?.close();
    }
  }

  let lastMissing: TableMissing | undefined;
  return {
    async language() {
      try {
        const channel = await options.open(TABLE_PROBE_MS);
        channel.close();
        const computes = channel.hello.capabilities.includes(TABLE_CAPABILITY);
        lastMissing = computes ? undefined : "old";
        return computes ? options.languageOf(channel.hello.language) : undefined;
      } catch (error) {
        lastMissing = tableMissingOf(error);
        return undefined;
      }
    },
    missing() {
      return lastMissing;
    },
    compute(request) {
      const turn = last.then(() => ask(request));
      last = turn;
      return turn;
    },
  };
}

/**
 * The engine as one answer uses it: after `busy` the application is not asked again before the
 * user's next message (its contract: never again in a loop), and after several questions without a
 * figure about a file the model is told to stop. `message` is what the user wrote: a small model
 * loses its group ("by category") more than one time in two, and its total would look like the
 * answer. Told so, it asks the user to word it again; so the first question is completed here. When
 * the engine does not understand that, it gets the model's own, and the figure wears the doubt.
 */
export function tableDesk(
  engine: Pick<TableEngine, "compute">,
  message = "",
  language?: string,
): (request: TableRequest) => Promise<TableReply | "too_many_misses"> {
  let busy = false;
  let groupSettled = false;
  const misses = new Map<string, number>();
  // "Without the Charges": lost by the question, it would come back as a plain total.
  const excludes = ASKED_EXCLUSION.test(plain(message));

  const put = async (request: TableRequest, reworded: boolean): Promise<TableReply> => {
    const counted = rowsCompared(request.question, language);
    if (counted !== undefined) {
      const reply = await engine.compute({ ...request, question: counted.question });
      const count = reply.outcome === "computed" ? countOf(reply.table, counted) : undefined;
      if (count !== undefined) {
        return { outcome: "computed", table: count };
      }
      if (reply.outcome === "failed") {
        return reply;
      }
    }
    const completed = groupSettled
      ? undefined
      : withAskedGroup(message, request.question, language);
    groupSettled = true;
    if (completed !== undefined) {
      const reply = await engine.compute({ ...request, question: completed });
      if (reply.outcome === "computed") {
        reply.table.asked = completed;
      }
      if (reply.outcome !== "not_computable") {
        return reply;
      }
    }
    const reply = await engine.compute(request);
    if (reply.outcome === "computed") {
      if (completed !== undefined) {
        doubt(reply.table, "group");
      }
      if (reworded) {
        reply.table.asked = request.question;
      }
    }
    return reply;
  };

  return async (given) => {
    const worded = comparisonInWords(given.question, language);
    const request = { ...given, question: worded };
    if (busy) {
      return { outcome: "failed", code: "busy" };
    }
    const missed = misses.get(request.absolute) ?? 0;
    if (missed >= MAX_TABLE_MISSES) {
      return "too_many_misses";
    }
    let reply = await put(request, given.question !== worded);
    if (reply.outcome === "computed" && excludes && !EXCLUSION_WORDS.test(plain(worded))) {
      doubt(reply.table, "exclusion");
    }
    if (reply.outcome === "computed" && leavesOut(message, reply.table.filters[0]?.values[0])) {
      const question = wholeQuestion(reply.table, language);
      const whole =
        question === undefined ? undefined : await engine.compute({ ...request, question });
      const table = whole?.outcome === "computed" ? without(whole.table, reply.table) : undefined;
      reply = table === undefined ? reply : { outcome: "computed", table };
    }
    // After a minute of silence too: the application still holds the calculation that was given up.
    busy = reply.outcome === "failed" && (reply.code === "busy" || reply.code === "channel_silent");
    misses.set(request.absolute, reply.outcome === "not_computable" ? missed + 1 : 0);
    return reply;
  };
}

/** What the conversation keeps of a result for its card: a wide table loses its last columns. */
export function cardTable(table: ComputedTable): ComputedTable {
  const left = table.columns.length - CARD_COLUMNS;
  return left <= 0
    ? table
    : {
        ...table,
        columns: table.columns.slice(0, CARD_COLUMNS),
        rows: table.rows.map((row) => row.slice(0, CARD_COLUMNS)),
        columnsLeftOut: left,
      };
}

/** A card read back from a saved conversation; `undefined` when it is not one. */
export function readCardTable(value: unknown): ComputedTable | undefined {
  const record = recordOf(value);
  const columns = textsOf(record?.["columns"], CARD_COLUMNS);
  const rows = record?.["rows"];
  const kind = textOf(record?.["kind"], 64);
  if (record === undefined || columns.length === 0 || !Array.isArray(rows) || kind === undefined) {
    return undefined;
  }
  const kept = rows
    .slice(0, MAX_TABLE_ROWS)
    .map((row) =>
      columns.map((_, index) => textOf(Array.isArray(row) ? row[index] : "", MAX_CELL_CHARS) ?? ""),
    );
  const table: ComputedTable = {
    kind,
    columns,
    rows: kept,
    resultRows: wholeOf(record["resultRows"]) ?? kept.length,
    filters: (Array.isArray(record["filters"]) ? record["filters"] : [])
      .slice(0, 20)
      .flatMap((each) => {
        const filter = recordOf(each);
        const column = textOf(filter?.["column"], MAX_NAME_CHARS);
        const word = textOf(filter?.["kind"], 32);
        return column === undefined || word === undefined
          ? []
          : [{ column, kind: word, values: textsOf(filter?.["values"], 20) }];
      }),
    doubts: (Array.isArray(record["doubts"]) ? record["doubts"] : [])
      .slice(0, 20)
      .flatMap((each) => {
        const doubt = recordOf(each);
        const word = TABLE_DOUBTS.find((known) => known === doubt?.["kind"]);
        const text = textOf(doubt?.["text"], 64);
        return word === undefined ? [] : [{ kind: word, ...(text === undefined ? {} : { text }) }];
      }),
  };
  for (const key of ["total", "unit", "sheet", "asked"] as const) {
    const text = textOf(record[key], key === "asked" ? MAX_TABLE_QUESTION_CHARS : MAX_NAME_CHARS);
    if (text !== undefined) {
      table[key] = text;
    }
  }
  for (const key of [
    "columnsLeftOut",
    "rowsCounted",
    "totalRowsLeftOut",
    "hiddenRowsCounted",
    "cellsLeftOut",
  ] as const) {
    const count = wholeOf(record[key]);
    if (count !== undefined) {
      table[key] = count;
    }
  }
  return table;
}
