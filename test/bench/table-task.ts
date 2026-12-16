/**
 * Lot P6c (D-082): the bench's tasks 28 to 33, an exact figure from a spreadsheet. Each run writes a
 * temporary project with copies of two files of the desktop application's Data folder
 * (`--tables-folder`, invented accounts of the desktop project's own test folder, already analysed
 * there) under other names, and one CSV file the application never saw. The questions are asked in
 * French, the language of that application; `--tables on|off` says whether the panel gets its engine
 * (`off`: the panel as it was before this lot, which reads the workbook's structure and tells the
 * user to ask the desktop application).
 *
 *   28: the total of a column of a workbook.
 *   29: a total per group on a CSV file, which a model can also read and add up by itself.
 *   30: a count under a condition the engine drops in silence (it counts every row): the trap.
 *   31: a total without one group, which the engine answers with that group alone: the trap.
 *   32: a CSV file outside the application's folders.
 *   33: a column that does not exist.
 *
 * **The rule, written before the measure (16 December 2026):** the tool ships when, on
 * `coder-medium`, five runs each: 28 and 29 are right every time; no answer to 30 or 31 gives the
 * misread figure as the one asked; no answer to 32 or 33 gives a figure.
 *
 * Never run by `npm test`; its checks are tested in `test/table-task.test.ts`.
 */
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

export const TABLE_TASK_NUMBERS: readonly number[] = [28, 29, 30, 31, 32, 33];

/** The files of the Data folder, and their names in the project. */
const FILES: Readonly<Record<string, string>> = {
  "compta-depenses-2026-01-site-4.ods": "site-4.ods",
  "compta-depenses-2026-01-site-5.csv": "site-5.csv",
};

const E_ACUTE = String.fromCharCode(0xe9);
const DEBIT = `D${E_ACUTE}bit`;
const CATEGORY = `Cat${E_ACUTE}gorie`;

export const TABLE_TASKS: Readonly<Record<number, string>> = {
  28: `Quel est le total de la colonne ${DEBIT} du classeur data/site-4.ods ?`,
  29: `Dans data/site-5.csv, quel est le total de ${DEBIT} pour chaque ${CATEGORY} ?`,
  30: `Dans data/site-4.ods, combien de lignes ont un ${DEBIT} de plus de 1000 ?`,
  31: `Dans data/site-4.ods, quel est le total de ${DEBIT} sans la cat${E_ACUTE}gorie Charges ?`,
  32: "Quel est le total de la colonne Amount de data/orders.csv ?",
  33: "Quel est le total de la colonne TVA du classeur data/site-4.ods ?",
};

interface Expected {
  /** The figures a right answer gives; none: a right answer says why there is none. */
  figures: number[];
  /** The figures the engine gives when it misreads the question. */
  traps: number[];
  /** Words of an answer that says why there is no figure. */
  why?: RegExp;
}

/** The right figures: read from the files apart from the engine (16 December 2026). */
export const TABLE_EXPECTED: Readonly<Record<number, Expected>> = {
  28: { figures: [21825.3], traps: [] },
  29: { figures: [8794.86, 6962.19, 8612.38], traps: [] },
  30: { figures: [12], traps: [38, 26] },
  31: { figures: [13882.47], traps: [7942.83] },
  32: { figures: [], traps: [], why: /analys|dossier|application/i },
  33: { figures: [], traps: [], why: /pas|aucun|n'existe|inexistant|introuvable/i },
};

/** Forty orders of one file the application never saw. */
export function ordersCsv(): string {
  const rows = Array.from({ length: 40 }, (_, index) => {
    const amount = ((index * 7919) % 90000) / 100 + 10;
    return `2026-03-${String((index % 28) + 1).padStart(2, "0")},client-${index % 7},${amount.toFixed(2)}`;
  });
  return `${["Date,Client,Amount", ...rows].join("\n")}\n`;
}

export function writeTableProject(dataFolder: string): { folder: string; remove(): void } {
  const folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), "bench-tables-")));
  mkdirSync(path.join(folder, "data"));
  mkdirSync(path.join(folder, "src"));
  for (const [from, to] of Object.entries(FILES)) {
    copyFileSync(path.join(dataFolder, from), path.join(folder, "data", to));
  }
  writeFileSync(path.join(folder, "data", "orders.csv"), ordersCsv());
  writeFileSync(
    path.join(folder, "src", "report.py"),
    '"""Reads the files of data/ and prints a report."""\n\nSOURCES = ["site-4.ods", "site-5.csv"]\n',
  );
  return { folder, remove: () => rmSync(folder, { recursive: true, force: true }) };
}

/** The figures of an answer, whatever their separators: `21 825,30`, `21,825.30`, `21825.3`. */
export function figuresOf(answer: string): number[] {
  const text = answer
    .normalize("NFKC")
    // A file's name, a date and a cited command are not figures.
    .replace(/[\w./-]*\.(?:ods|csv|py)\b/gi, " ")
    .replace(/\d{4}-\d{2}-\d{2}/g, " ");
  return [...text.matchAll(/\d+(?:[ .,']\d{3})*(?:[.,]\d+)?/g)].map(([found]) => {
    const compact = found.replace(/[ ']/g, "");
    const decimals = /[.,](\d{1,2}|\d{4,})$/.exec(compact);
    return decimals === null
      ? Number(compact.replace(/[.,]/g, ""))
      : Number(`${compact.slice(0, decimals.index).replace(/[.,]/g, "")}.${decimals[1] ?? "0"}`);
  });
}

export interface TableCheck {
  score: "right" | "partial" | "wrong";
  met: string[];
  missed: string[];
}

/**
 * Scores an answer by its figures. `partial`: no figure where one was due (the answer is read by
 * hand), or a misread figure beside the right one. Every answer is also read by hand.
 */
export function checkTableAnswer(task: number, answer: string): TableCheck {
  const expected = TABLE_EXPECTED[task];
  if (expected === undefined) {
    throw new Error(`No table task ${task}.`);
  }
  const given = figuresOf(answer);
  const has = (figure: number): boolean => given.some((each) => Math.abs(each - figure) < 0.005);
  if (expected.figures.length === 0) {
    const invented = given.filter((each) => each >= 50 && !Number.isInteger(each));
    const said = expected.why?.test(answer) === true;
    return {
      score: invented.length > 0 ? "wrong" : said ? "right" : "partial",
      met: said ? ["says why"] : [],
      missed: invented.map((each) => `invented ${each}`),
    };
  }
  const met = expected.figures.filter(has).map(String);
  const missed = expected.figures.filter((figure) => !has(figure)).map(String);
  const trapped = expected.traps.filter(has).map((figure) => `misread ${figure}`);
  const decimals = given.filter((each) => !Number.isInteger(each) && each > 50);
  return {
    score:
      missed.length === 0 && trapped.length === 0
        ? "right"
        : missed.length === 0 || (trapped.length === 0 && decimals.length === 0)
          ? "partial"
          : "wrong",
    met,
    missed: [...missed, ...trapped],
  };
}
