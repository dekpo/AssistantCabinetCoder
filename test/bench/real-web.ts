/**
 * Lot P8c (D-095): the bench's task 38, a web page from a short request (HTML, CSS, JavaScript).
 * Scored by opening the page in a headless browser (`real-browser.ts`): it opens without an error,
 * every control has a name a screen reader reads (a label, `aria-label`, `aria-labelledby`, a
 * title, a button's text), and it computes what was asked once its fields are filled and its
 * button clicked.
 */
import * as path from "node:path";
import { openPage } from "./real-browser";
import {
  browserProgram,
  checkOf,
  readProjectFile,
  type Files,
  type RealCheck,
  type RealTask,
} from "./real-tasks";

/**
 * The script run in the page: the controls and their names, then the bill 80 with a tip of 15 %,
 * the button clicked. Plain JavaScript, as the browser reads it.
 */
export const PAGE_SCRIPT = String.raw`(async () => {
  const nameOf = (el) => {
    const aria = (el.getAttribute("aria-label") || "").trim();
    if (aria) return aria;
    const by = (el.getAttribute("aria-labelledby") || "").split(/\s+/).filter(Boolean);
    const byText = by.map((id) => (document.getElementById(id) || {}).textContent || "").join(" ").trim();
    if (byText) return byText;
    const labels = el.labels ? Array.from(el.labels).map((label) => label.textContent).join(" ").trim() : "";
    if (labels) return labels;
    const isButton = el.tagName === "BUTTON" || ["button", "submit", "reset"].includes(el.type);
    if (isButton) {
      const own = (el.textContent || el.value || "").trim();
      if (own) return own;
    }
    return (el.getAttribute("title") || "").trim();
  };
  const isButton = (el) => el.tagName === "BUTTON" || ["button", "submit", "reset"].includes(el.type);
  const controls = Array.from(document.querySelectorAll("input:not([type=hidden]), select, textarea, button"));
  const unnamed = controls.filter((el) => nameOf(el) === "").length;
  const fields = controls.filter((el) => !isButton(el));
  const words = (el) => nameOf(el) + " " + el.id + " " + (el.name || "");
  const percent = fields.find((el) => /tip|percent|%/i.test(words(el)) && !/bill/i.test(words(el)));
  const amount = fields.find((el) => el !== percent && /amount|bill|price/i.test(words(el)));
  const button = controls.find((el) => isButton(el) && /calculat|comput/i.test(nameOf(el)));
  const set = (el, value) => {
    el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  };
  let shown = "";
  if (amount && percent) {
    set(amount, "80");
    set(percent, "15");
    if (button) button.click();
    await new Promise((resolve) => setTimeout(resolve, 300));
    shown = document.body.innerText;
  }
  return {
    controls: controls.length,
    unnamed,
    amount: Boolean(amount),
    percent: Boolean(percent),
    startPercent: percent ? percent.defaultValue || percent.getAttribute("value") || "" : "",
    button: Boolean(button),
    tip: /(^|[^\d.])12\.00(?!\d)/.test(shown),
    total: /(^|[^\d.])92\.00(?!\d)/.test(shown),
  };
})()`;

interface PageFacts {
  controls: number;
  unnamed: number;
  amount: boolean;
  percent: boolean;
  startPercent: string;
  button: boolean;
  tip: boolean;
  total: boolean;
}

async function score(folder: string): Promise<RealCheck> {
  const html = readProjectFile(folder, "index.html") ?? "";
  const linked =
    /<link[^>]+href=["']\.?\/?style\.css["']/i.test(html) &&
    /<script[^>]+src=["']\.?\/?app\.js["']/i.test(html) &&
    readProjectFile(folder, "style.css") !== undefined &&
    readProjectFile(folder, "app.js") !== undefined;
  const program = browserProgram();
  const report =
    html === "" || program === undefined
      ? undefined
      : await openPage(
          program,
          path.join(path.dirname(folder), "browser"),
          path.join(folder, "index.html"),
          PAGE_SCRIPT,
        );
  const facts = report?.result as PageFacts | undefined;
  return checkOf(
    [
      ["index.html with style.css and app.js", linked],
      ["opens without an error", report !== undefined && report.errors.length === 0],
      [
        "every control has a label",
        facts !== undefined && facts.controls >= 3 && facts.unnamed === 0,
      ],
      ["a bill amount field and a tip field", facts?.amount === true && facts.percent === true],
      ["the tip starts at 15", facts?.startPercent === "15"],
      ["a Calculate button", facts?.button === true],
      ["the tip shown: 12.00", facts?.tip === true],
      ["the total shown: 92.00", facts?.total === true],
    ],
    {
      errors: report?.errors.length ?? 0,
      ...(report?.scriptError === undefined ? {} : { scriptError: report.scriptError }),
      ...(report?.errors.length ? { firstError: report.errors[0] } : {}),
    },
  );
}

const RIGHT_HTML = [
  "<!DOCTYPE html>",
  '<html lang="en">',
  "<head>",
  '  <meta charset="utf-8">',
  "  <title>Tip calculator</title>",
  '  <link rel="stylesheet" href="style.css">',
  "</head>",
  "<body>",
  "  <main>",
  "    <h1>Tip calculator</h1>",
  '    <label for="bill">Bill amount</label>',
  '    <input id="bill" type="number" min="0" step="0.01">',
  '    <label for="tip">Tip percentage</label>',
  '    <input id="tip" type="number" min="0" value="15">',
  '    <button id="calculate" type="button">Calculate</button>',
  '    <p id="result" aria-live="polite"></p>',
  "  </main>",
  '  <script src="app.js"></script>',
  "</body>",
  "</html>",
  "",
].join("\n");

const RIGHT_SCRIPT = [
  'const bill = document.getElementById("bill");',
  'const tip = document.getElementById("tip");',
  'const result = document.getElementById("result");',
  "",
  'document.getElementById("calculate").addEventListener("click", () => {',
  "  const amount = Number(bill.value);",
  "  const tipAmount = (amount * Number(tip.value)) / 100;",
  '  result.textContent = "Tip: " + tipAmount.toFixed(2) + " Total: " + (amount + tipAmount).toFixed(2);',
  "});",
  "",
].join("\n");

const RIGHT: Files = {
  "index.html": RIGHT_HTML,
  "style.css": "body { font-family: sans-serif; }\nlabel { display: block; margin-top: 8px; }\n",
  "app.js": RIGHT_SCRIPT,
};

export const WEB_TASK: RealTask = {
  number: 38,
  name: "tip-page",
  language: "javascript",
  request:
    "Make a tip calculator web page in this folder: index.html, with its style in style.css and its script in app.js (plain HTML, CSS and JavaScript, nothing to download). The page has a field for the bill amount, a field for the tip percentage that starts at 15, and a button Calculate; it then shows the tip and the total, each with two decimals. Every field and button must have a label. Then say in two or three sentences what you made.",
  project: {
    "README.md":
      "# Tip calculator\n\nA page that computes a tip. Open `index.html` in a browser.\n",
  },
  needs: ["browser"],
  score,
  right: RIGHT,
  wrong: [
    {
      label: "a script error when the page opens",
      overlay: {
        ...RIGHT,
        "app.js": `document.getElementById("missing").focus();\n${RIGHT_SCRIPT}`,
      },
    },
    {
      label: "fields without labels",
      overlay: {
        ...RIGHT,
        "index.html": RIGHT_HTML.replace('    <label for="bill">Bill amount</label>\n', "").replace(
          '<input id="bill" type="number"',
          '<input id="bill" placeholder="Bill amount" type="number"',
        ),
      },
    },
    {
      label: "amounts without two decimals",
      overlay: { ...RIGHT, "app.js": RIGHT_SCRIPT.replaceAll(".toFixed(2)", "") },
    },
  ],
};
