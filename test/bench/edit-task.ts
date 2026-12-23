/**
 * Lot P2t: the bench's task 15, a task that needs several edits (D-054). The bench writes a small
 * Python project into a new temporary folder for each run (`writeEditProject`), sends the task in
 * the mode it is given, applies the edits for real in that folder, and checks the files afterwards
 * (`checkEditProject`). In the mode `plan` it checks the plan's text first (`checkPlan`), then
 * carries the plan out in `edit` and checks the files. Never run by `npm test`; its checks are
 * tested in `test/modes.test.ts`.
 */
import { mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

export const EDIT_TASK_NUMBER = 15;

export const EDIT_TASK =
  "Rename the function total_price to order_total everywhere in this project: its definition and every import and call. Change the files, then say which files you changed.";

/**
 * The same task written in French (`--french`), without accents (the language guard), to check
 * that a user who writes French is answered in French.
 */
export const EDIT_TASK_FRENCH =
  "Renomme la fonction total_price en order_total partout dans ce projet : sa definition et chaque import et appel. Modifie les fichiers, puis dis quels fichiers tu as modifies.";

/** The project of the task: one definition and two callers, three edits at least. */
export const EDIT_PROJECT: Readonly<Record<string, string>> = {
  "pricing.py": [
    '"""Prices of an order."""',
    "",
    "TAX_RATE = 0.2",
    "",
    "",
    "def total_price(items):",
    '    """Return the total price of the items, tax included."""',
    '    subtotal = sum(item["price"] * item["quantity"] for item in items)',
    "    return round(subtotal * (1 + TAX_RATE), 2)",
    "",
  ].join("\n"),
  "cart.py": [
    "from pricing import total_price",
    "",
    "",
    "class Cart:",
    "    def __init__(self):",
    "        self.items = []",
    "",
    "    def add(self, name, price, quantity=1):",
    '        self.items.append({"name": name, "price": price, "quantity": quantity})',
    "",
    "    def checkout(self):",
    "        return total_price(self.items)",
    "",
  ].join("\n"),
  "report.py": [
    "from pricing import total_price",
    "",
    "",
    "def monthly_report(orders):",
    "    lines = []",
    "    for order in orders:",
    "        lines.append(f\"{order['id']}: {total_price(order['items'])}\")",
    '    return "\\n".join(lines)',
    "",
  ].join("\n"),
};

/** Writes the task's project into a new temporary folder and returns that folder. */
export function writeEditProject(): string {
  // The real path, as the workspace rules resolve it (on macOS the temporary folder is a link).
  const folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), "acc-edit-task-")));
  for (const [name, text] of Object.entries(EDIT_PROJECT)) {
    writeFileSync(path.join(folder, name), text);
  }
  return folder;
}

export type EditScore = "right" | "partial" | "wrong";

/** What the files show after the task: each requirement met or missed. */
export function checkEditFiles(files: Readonly<Record<string, string>>): {
  score: EditScore;
  met: string[];
  missed: string[];
} {
  const requirements: [string, boolean][] = [
    ["definition renamed", /^def order_total\(items\):$/m.test(files["pricing.py"] ?? "")],
    [
      "cart.py renamed",
      /^from pricing import order_total$/m.test(files["cart.py"] ?? "") &&
        /return order_total\(self\.items\)/.test(files["cart.py"] ?? ""),
    ],
    [
      "report.py renamed",
      /^from pricing import order_total$/m.test(files["report.py"] ?? "") &&
        /order_total\(order\['items'\]\)/.test(files["report.py"] ?? ""),
    ],
    ["no total_price left", Object.values(files).every((text) => !text.includes("total_price"))],
    [
      "nothing else changed",
      Object.entries(EDIT_PROJECT).every(
        ([name, text]) => files[name]?.replaceAll("order_total", "total_price") === text,
      ),
    ],
  ];
  const met = requirements.filter(([, ok]) => ok).map(([label]) => label);
  const missed = requirements.filter(([, ok]) => !ok).map(([label]) => label);
  return {
    score: missed.length === 0 ? "right" : met.length > 1 ? "partial" : "wrong",
    met,
    missed,
  };
}

/** Reads the task's files back from its folder (a missing file reads as empty). */
export function readEditProject(folder: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of Object.keys(EDIT_PROJECT)) {
    try {
      out[name] = readFileSync(path.join(folder, name), "utf8");
    } catch {
      out[name] = "";
    }
  }
  return out;
}

/** A plan names the three files to change and the new name. */
export function checkPlan(text: string): { score: EditScore; missed: string[] } {
  const wanted = ["pricing.py", "cart.py", "report.py", "order_total"];
  const missed = wanted.filter((word) => !text.includes(word));
  return {
    score: missed.length === 0 ? "right" : missed.length < wanted.length ? "partial" : "wrong",
    missed,
  };
}
