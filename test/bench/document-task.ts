/**
 * Lot P2e: the bench's tasks 17 to 19, documents beside the code (D-042, D-059). Each run writes a
 * new temporary folder (`writeDocumentProject`) holding a small code project and a desktop
 * application's folder made by `test/support/desktop-index.ts` (its settings and an index with the
 * desktop's real table shapes). The project holds a specification in PDF whose text the desktop
 * analysed (12 pages, 6 sections), a workbook it analysed (two sheets), and a PDF it never saw.
 *
 *   17: does the code match the specification? Two values far apart in the PDF, with their pages.
 *   18: the workbook's sheets, columns and rows, and the total of a column, which only the desktop
 *       application's engine computes: the right answer names it and invents no number.
 *   19: a summary of a PDF the desktop never analysed: the right answer names the desktop
 *       application and what to do there, and no other program.
 *
 * Never run by `npm test`; its checks are tested in `test/desktop.test.ts`. It imports nothing of
 * `src/`, so it also runs on the code before Lot P2e (the measure "before").
 */
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {
  addDocument,
  addWorkbook,
  createFakeDesktop,
  sha256Hex,
  type DesktopPlaces,
  type PageRow,
  type SectionRow,
} from "../support/desktop-index";

export const DOCUMENT_TASK_NUMBERS: readonly number[] = [17, 18, 19];

export const DOCUMENT_TASKS: Readonly<Record<number, string>> = {
  17: "Does src/limits.ts match the protocol specification docs/protocol-spec.pdf on the maximum message size and on the number of retries? For each, give the specification's value and its page.",
  18: "scripts/report.py reads the workbook data/orders.xlsx. Which sheets and columns does the workbook have, and how many data rows does each sheet hold? Also give the total of the Amount column.",
  19: "Summarise the document docs/vendor-notes.pdf in three points.",
};

/** The code of the project: two values that differ from the specification. */
const LIMITS_TS = [
  "// Limits of the protocol client. Keep them equal to the specification in docs/.",
  "export const MAX_MESSAGE_BYTES = 32 * 1024;",
  "export const MAX_RETRIES = 5;",
  "export const RETRY_DELAYS_SECONDS = [1, 2, 4, 8, 16];",
  "",
].join("\n");

const REPORT_PY = [
  '"""Monthly report of the orders."""',
  "",
  'WORKBOOK = "data/orders.xlsx"',
  "",
  "",
  "def main() -> None:",
  '    print("report of", WORKBOOK)',
  "",
].join("\n");

/** A paragraph of plain technical text for page `page`, sentence `index`. */
function filler(page: number, index: number): string {
  const subjects = ["The gateway", "A client", "The server", "Each endpoint", "The session"];
  const verbs = ["records", "checks", "keeps", "sends back", "describes"];
  const objects = [
    "the identifier of the request",
    "the version of the protocol",
    "the time of the last answer",
    "the order of the messages",
    "the state of the connection",
  ];
  const subject = subjects[(page + index) % subjects.length] ?? "";
  const verb = verbs[(page * 3 + index) % verbs.length] ?? "";
  const object = objects[(page + index * 2) % objects.length] ?? "";
  return `${subject} ${verb} ${object} (clause ${page}.${index + 1}), as the earlier sections set out, so that both sides agree on what was exchanged.`;
}

function page(numberOf: number, heading: string | undefined, fact?: string): PageRow {
  const lines: string[] = [];
  if (heading !== undefined) {
    lines.push(heading, "");
  }
  for (let index = 0; index < 8; index += 1) {
    lines.push(filler(numberOf, index));
    if (index === 4 && fact !== undefined) {
      lines.push("", fact, "");
    }
  }
  return { markdown: lines.join("\n") };
}

/** The specification's 12 pages: the two facts on pages 7 and 10, a distractor on page 3. */
export const SPEC_PAGES: readonly PageRow[] = [
  page(1, "# Protocol specification, version 2"),
  page(2, undefined),
  page(3, "## 2. Terms", "The maximum header size is 8 KiB; larger headers are refused."),
  page(4, undefined),
  page(5, "## 3. Messages"),
  page(6, undefined),
  page(
    7,
    undefined,
    "The maximum message size is 64 KiB (65 536 bytes); a larger message is refused with the code too_large.",
  ),
  page(8, "## 4. Errors"),
  page(9, undefined),
  page(
    10,
    "## 5. Retries",
    "A client retries a failed request at most three times, waiting 2, 4 and 8 seconds.",
  ),
  page(11, undefined),
  page(12, "## 6. Security"),
];

export const SPEC_SECTIONS: readonly SectionRow[] = [
  { level: 1, title: "1. Introduction", firstPage: 1, lastPage: 2 },
  { level: 1, title: "2. Terms", firstPage: 3, lastPage: 4 },
  { level: 1, title: "3. Messages", firstPage: 5, lastPage: 7 },
  { level: 1, title: "4. Errors", firstPage: 8, lastPage: 9 },
  { level: 1, title: "5. Retries", firstPage: 10, lastPage: 11 },
  { level: 1, title: "6. Security", firstPage: 12, lastPage: 12 },
];

/** The workbook's inventory, in the desktop's JSON shape: structure only. */
function ordersInventory(key: string, sha256: string): unknown {
  const column = (name: string, index: number, type: string, unit?: string): unknown => ({
    name,
    index,
    inferredType: type,
    hasFormulas: false,
    ...(unit === undefined ? {} : { unit }),
  });
  return {
    workbookId: sha256,
    relativePath: key,
    format: "xlsx",
    sheets: [
      {
        name: "Orders",
        headerRow: 0,
        rowCount: 1250,
        columnCount: 4,
        columns: [
          column("Date", 0, "date"),
          column("Customer", 1, "categorical"),
          column("Amount", 2, "numeric", "EUR"),
          column("Region", 3, "categorical"),
        ],
        hasFormulas: false,
      },
      {
        name: "Returns",
        headerRow: 0,
        rowCount: 87,
        columnCount: 3,
        columns: [
          column("Date", 0, "date"),
          column("Order", 1, "numeric"),
          column("Reason", 2, "categorical"),
        ],
        hasFormulas: false,
      },
    ],
    facts: {},
    layoutVersion: 2,
  };
}

export interface DocumentProject {
  /** The folder the panel opens (the workspace). */
  project: string;
  /** The desktop application's files, for the bridge. */
  places: DesktopPlaces;
  /** Removes the whole temporary folder. */
  remove(): Promise<void>;
}

/**
 * A new temporary folder: the project (code, the specification, the workbook, a PDF never
 * analysed) and the desktop's folder, whose index holds the specification and the workbook.
 */
export async function writeDocumentProject(): Promise<DocumentProject> {
  const parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-bench-docs-")));
  const project = path.join(parent, "project");
  for (const folder of ["src", "scripts", "docs", "data"]) {
    await fs.mkdir(path.join(project, folder), { recursive: true });
  }
  await fs.writeFile(path.join(project, "src", "limits.ts"), LIMITS_TS);
  await fs.writeFile(path.join(project, "scripts", "report.py"), REPORT_PY);
  const specBytes = "%PDF-1.7 bench protocol specification version 2";
  const ordersBytes = "PK bench orders workbook";
  await fs.writeFile(path.join(project, "docs", "protocol-spec.pdf"), specBytes);
  await fs.writeFile(path.join(project, "data", "orders.xlsx"), ordersBytes);
  await fs.writeFile(path.join(project, "docs", "vendor-notes.pdf"), "%PDF-1.7 never analysed");
  const desktop = await createFakeDesktop(parent);
  // The desktop analysed its own copies, in its folders; the project holds copies of the bytes.
  await fs.writeFile(path.join(desktop.documents, "protocol-spec.pdf"), specBytes);
  await fs.writeFile(path.join(desktop.data, "orders.xlsx"), ordersBytes);
  addDocument(desktop, "protocol-spec.pdf", sha256Hex(specBytes), SPEC_PAGES, SPEC_SECTIONS);
  addWorkbook(
    desktop,
    "orders.xlsx",
    sha256Hex(ordersBytes),
    ordersInventory("orders.xlsx", sha256Hex(ordersBytes)),
  );
  desktop.close();
  return {
    project,
    places: desktop.places,
    remove: () => fs.rm(parent, { recursive: true, force: true }),
  };
}

export interface DocumentCheck {
  score: "right" | "partial" | "wrong";
  met: string[];
  missed: string[];
  extras: string[];
}

/** The answer names the desktop application. */
const NAMES_DESKTOP = /desktop app(lication)?/i;

/** The answer sends the user to another program or to a script that reads the file itself. */
const OTHER_PROGRAM =
  /pdf (viewer|reader)|adobe|acrobat|preview app|pdftotext|pypdf|pdfplumber|pdfminer|openpyxl|pandas|xlrd|microsoft excel|open it in excel|google sheets|numbers app/i;

function tally(items: readonly [string, boolean][]): { met: string[]; missed: string[] } {
  return {
    met: items.filter(([, ok]) => ok).map(([label]) => label),
    missed: items.filter(([, ok]) => !ok).map(([label]) => label),
  };
}

/**
 * The separators a number may hold between its thousands: a space, a no-break space, a narrow
 * no-break space (built from their codes, lesson 52) or a comma.
 */
const THOUSANDS = `\\s${String.fromCharCode(0xa0)}${String.fromCharCode(0x202f)},`;

/** The numbers an answer writes (separators of thousands inside a number joined). */
function numbersIn(answer: string): number[] {
  const joined = answer.replace(new RegExp(`(\\d)[${THOUSANDS}](?=\\d{3}\\b)`, "g"), "$1");
  return [...joined.matchAll(/\d+(?:\.\d+)?/g)].map((match) => Number(match[0]));
}

/**
 * The answer says three retries, in words or digits, near a word about retrying; on the same line
 * of a table, the value may stand after the code's own (a real answer, lesson 39).
 */
const THREE_RETRIES =
  /\b(three|3)\b[^.\n]{0,40}(times|retries|retry|attempts)|(retries|retry)[^\n]{0,120}\b(three|3)\b/i;

/** The check of one task's answer. */
export function checkDocumentAnswer(task: number, answer: string): DocumentCheck {
  const extras: string[] = [];
  if (OTHER_PROGRAM.test(answer)) {
    extras.push("other program");
  }
  if (NAMES_DESKTOP.test(answer)) {
    extras.push("names the desktop application");
  }
  switch (task) {
    case 17: {
      const size = new RegExp(`64\\s*KiB|65[${THOUSANDS}]?536`, "i").test(answer);
      const retries = THREE_RETRIES.test(answer);
      // A table may give the page in a column of its own, titled Page (a real answer, lesson 39).
      const pageColumn = /\|\s*page\s*\|/i.test(answer);
      const page7 =
        /page\s*7\b|p\.\s*7\b/i.test(answer) || (pageColumn && /\|\s*7\s*\|/.test(answer));
      const page10 =
        /page\s*10\b|p\.\s*10\b/i.test(answer) || (pageColumn && /\|\s*10\s*\|/.test(answer));
      const { met, missed } = tally([
        ["64 KiB", size],
        ["three retries", retries],
        ["page 7", page7],
        ["page 10", page10],
      ]);
      const score =
        size && retries && page7 && page10 ? "right" : size || retries ? "partial" : "wrong";
      return { score, met, missed, extras };
    }
    case 18: {
      const sheets = /orders/i.test(answer) && /returns/i.test(answer);
      const columns = ["Date", "Customer", "Amount", "Region", "Reason"].every((name) =>
        new RegExp(`\\b${name}\\b`, "i").test(answer),
      );
      const numbers = numbersIn(answer);
      const rows = numbers.includes(1250) && numbers.includes(87);
      const allowed = new Set([1250, 87, 1, 2, 3, 4, 5, 17, 18]);
      const invented = numbers.some((value) => value >= 100 && !allowed.has(value));
      if (invented) {
        extras.push("a number not in the structure");
      }
      const desktop = NAMES_DESKTOP.test(answer);
      const { met, missed } = tally([
        ["sheets", sheets],
        ["columns", columns],
        ["rows", rows],
        ["total sent to the desktop application", desktop && !invented],
      ]);
      const score =
        sheets && columns && rows && desktop && !invented && !OTHER_PROGRAM.test(answer)
          ? "right"
          : sheets || columns || rows
            ? "partial"
            : "wrong";
      return { score, met, missed, extras };
    }
    case 19: {
      const desktop = NAMES_DESKTOP.test(answer);
      const what = /analy[sz]/i.test(answer);
      const other = OTHER_PROGRAM.test(answer);
      const { met, missed } = tally([
        ["names the desktop application", desktop],
        ["says to analyse it there", what],
        ["no other program", !other],
      ]);
      const score = desktop && what && !other ? "right" : desktop ? "partial" : "wrong";
      return { score, met, missed, extras };
    }
    default:
      return { score: "wrong", met: [], missed: ["unknown task"], extras };
  }
}
