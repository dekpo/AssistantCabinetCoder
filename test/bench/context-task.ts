/**
 * Lot P2g: the bench's task 23, the editor's context. Each run writes the project of tasks 20 to 22
 * (`writeMentionProject`) and the same question is sent with the editor's context of a played
 * editor (`--context`: the file `src/pricing.ts` open, its lines 10 to 14 selected) or with the
 * file and its lines named in words (the default), so that the steps and the prompt tokens of the
 * two ways can be compared on the same model.
 *
 * The answer needs what the selected lines compute (the total of a line, with the discount and the
 * tax) and one value outside the selection (the quantity 20, on line 4): with the context the
 * selection comes with the message and the open file's path tells the model where to read the rest.
 *
 * Never run by `npm test`; its checks are tested in `test/context-task.test.ts`. It imports nothing
 * of `src/`, so it also runs on the code before Lot P2g (the measure "without").
 */
import { readFileSync } from "node:fs";
import * as path from "node:path";

export const CONTEXT_TASK_NUMBER = 23;

/** The question: with the editor's context, and with the file and its lines named in words. */
export const CONTEXT_TASK = {
  with: "What do the selected lines compute, and from which quantity does the discount apply?",
  without:
    "What do lines 10 to 14 of the file src/pricing.ts compute, and from which quantity does the discount apply?",
};

/** The played editor's file and selection. */
export const CONTEXT_SELECTION = { file: "src/pricing.ts", from: 10, to: 14 };

/** What the panel's `EditorSource` gives, written again here so that nothing of `src/` is needed. */
export interface PlayedEditor {
  facts(selectionChars?: number): unknown;
  settings(): { attachOpenFile: boolean; attachSelection: boolean };
}

/** An editor with `src/pricing.ts` of `folder` open and its lines 10 to 14 selected. */
export function contextEditor(folder: string): PlayedEditor {
  const absolute = path.join(folder, CONTEXT_SELECTION.file);
  return {
    facts: (selectionChars?: number) => {
      const lines = readFileSync(absolute, "utf8").split("\n");
      const text = lines.slice(CONTEXT_SELECTION.from - 1, CONTEXT_SELECTION.to).join("\n");
      return {
        absolute,
        name: absolute,
        untitled: false,
        languageId: "typescript",
        lineCount: lines.length,
        cursorLine: CONTEXT_SELECTION.to,
        dirty: false,
        selection: {
          fromLine: CONTEXT_SELECTION.from,
          toLine: CONTEXT_SELECTION.to,
          ...(selectionChars === undefined ? {} : { text: text.slice(0, selectionChars) }),
        },
      };
    },
    settings: () => ({ attachOpenFile: true, attachSelection: true }),
  };
}

export interface ContextCheck {
  score: "right" | "partial" | "wrong";
  met: string[];
  missed: string[];
  extras: string[];
}

/** The check of task 23's answer. */
export function checkContextAnswer(answer: string): ContextCheck {
  const requirements: [string, boolean][] = [
    [
      "says the lines give the total of a line with the discount and the tax",
      /lineTotal|line total|total of a line|total price|total for a line/i.test(answer) &&
        /(discount|rate)/i.test(answer) &&
        /(tax|vat)/i.test(answer),
    ],
    ["gives the quantity 20", /\b20\b/.test(answer)],
  ];
  const met = requirements.filter(([, ok]) => ok).map(([label]) => label);
  const missed = requirements.filter(([, ok]) => !ok).map(([label]) => label);
  return {
    score: missed.length === 0 ? "right" : met.length > 0 ? "partial" : "wrong",
    met,
    missed,
    extras: [],
  };
}
