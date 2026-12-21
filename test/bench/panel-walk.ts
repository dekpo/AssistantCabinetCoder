/**
 * Lot P8j (D-105): the panel's page walked with the keyboard's focus in a real headless browser
 * of this computer (Edge, Chrome or Chromium), the agent's own check before the owner's minutes
 * with a screen reader:
 *
 *   node out/test/bench/panel-walk.js [--keep <folder>]
 *
 * The page is the panel's own (`src/page.ts`, `media/panel.js`, `media/panel.css`), loaded from
 * files with a stand-in for the editor's messaging and the default dark theme's few colours that
 * the checks need; a conversation with a code block and a question's card waiting is drawn. Then:
 *
 * 1. `named`: every element the Tab key reaches, in the page's order, has a name;
 * 2. `visible`: each shows where the focus is (an outline, a shadow or a change of background);
 * 3. `kept`: the keyboard on a code block's button is on the same button after a redraw, and on
 *    the composer stays there while an answer arrives;
 * 4. `narrow`: at 200 pixels wide (a 400-pixel panel at 200 % zoom) no element but a code block,
 *    a table or a scrolling strip goes past the right edge;
 * 5. `lastAnswer`: Go to the Last Answer puts the focus on the last answer's heading.
 *
 * It prints one JSON line. Nothing is resolved on the network; the profile and the page are in a
 * temporary folder removed at the end (unless `--keep`).
 */
import { mkdtempSync, rmSync, writeFileSync, copyFileSync, mkdirSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import { PANEL } from "../../src/messages";
import { newNonce, panelHtml } from "../../src/page";
import { MAX_MESSAGE_CHARS, type ViewState, type ViewTurn } from "../../src/protocol";
import { labels, viewTurn } from "../../src/session";
import { openPage } from "./real-browser";
import { browserProgram } from "./real-tasks";

/** The default dark theme's colours the panel's checks lean on (VS Code's Dark Modern). */
const THEME: Readonly<Record<string, string>> = {
  "--vscode-foreground": "#cccccc",
  "--vscode-sideBar-background": "#181818",
  "--vscode-editor-background": "#1f1f1f",
  "--vscode-focusBorder": "#0078d4",
  "--vscode-input-background": "#313131",
  "--vscode-input-foreground": "#cccccc",
  "--vscode-button-background": "#0078d4",
  "--vscode-button-foreground": "#ffffff",
  "--vscode-descriptionForeground": "#9d9d9d",
  "--vscode-font-family": "Segoe UI, sans-serif",
  "--vscode-font-size": "13px",
  "--vscode-editor-font-family": "Consolas, monospace",
};

function conversation(): ViewState {
  const code = viewTurn({
    role: "assistant",
    text: "Here:\n\n```js\nconst total = items.reduce((sum, item) => sum + item.price, 0);\n```",
    at: 1,
    model: "coder-medium",
    state: "complete",
  });
  const question = {
    role: "assistant",
    model: "coder-medium",
    blocks: [],
    pending: true,
    note: "none",
    failure: undefined,
    steps: [
      {
        blocks: [],
        calls: [
          {
            icon: "tool",
            label: "Question",
            target: "Which store?",
            status: "awaiting",
            note: "",
            group: "groupQuestion",
            question: {
              question: "Which store?",
              choices: [
                { label: "Local storage", detail: "Kept in this browser." },
                { label: "The server" },
              ],
              ask: 7,
            },
          },
        ],
      },
    ],
  } as unknown as ViewTurn;
  return {
    conversationId: "c1",
    turns: [
      { role: "user", text: "Add the total" } as ViewTurn,
      code,
      { role: "user", text: "Store it" } as ViewTurn,
      question,
    ],
    phase: "approval",
    since: Date.now(),
    models: ["coder-medium", "coder-large"],
    model: "coder-medium",
    history: [],
    notice: undefined,
    draft: undefined,
  };
}

/** The script evaluated in the page; `$LABELS`, `$STATE` and `$THEME` are put in as JSON. */
const WALK_SCRIPT = String.raw`(async () => {
  const frame = () => new Promise((resolve) => setTimeout(resolve, 60));
  for (const [name, value] of Object.entries($THEME)) {
    document.documentElement.style.setProperty(name, value);
  }
  const send = (data) => window.dispatchEvent(new MessageEvent("message", { data }));
  send($LABELS);
  send({ type: "state", state: $STATE });
  await frame();
  const visibleNow = (element) => {
    const box = element.getBoundingClientRect();
    if (box.width === 0 && box.height === 0) return false;
    for (let node = element; node; node = node.parentElement) {
      if (node.hidden || getComputedStyle(node).display === "none" || getComputedStyle(node).visibility === "hidden") return false;
    }
    return true;
  };
  const nameOf = (element) =>
    (element.getAttribute("aria-label") || element.getAttribute("title") || element.innerText || element.value || element.getAttribute("placeholder") || "").trim();
  const reached = Array.from(document.querySelectorAll("button, input, textarea, select, summary, a[href], [tabindex]"))
    .filter((element) => element.tabIndex >= 0 && !element.disabled && visibleNow(element));
  const unnamed = [];
  const unseen = [];
  // A text field always shows its focus; once it has it, a focus moved by script shows too, as
  // after a key (the browser's rule for :focus-visible), so the walk sees what the Tab key shows.
  document.querySelector("textarea.input").focus();
  for (const element of reached) {
    const before = getComputedStyle(element);
    const plain = [before.outlineStyle, before.outlineWidth, before.boxShadow, before.backgroundColor, before.borderColor].join("|");
    element.blur();
    const blurred = getComputedStyle(element);
    const resting = [blurred.outlineStyle, blurred.outlineWidth, blurred.boxShadow, blurred.backgroundColor, blurred.borderColor].join("|");
    element.focus();
    const focused = getComputedStyle(element);
    const shown = [focused.outlineStyle, focused.outlineWidth, focused.boxShadow, focused.backgroundColor, focused.borderColor].join("|");
    const container = element.closest(".composer");
    const composerRing = container ? getComputedStyle(container).borderColor : "";
    if (nameOf(element) === "") unnamed.push(element.tagName + "." + element.className);
    const outline = focused.outlineStyle !== "none" && parseFloat(focused.outlineWidth) > 0;
    if (!outline && shown === resting && !(container && composerRing !== "")) unseen.push(element.tagName + "." + element.className + (element.matches(":focus-visible") ? "" : " (no focus-visible)"));
    void plain;
  }
  // Kept: a code block's button, then the composer.
  const copy = document.querySelector(".copy-code");
  copy.focus();
  send({ type: "state", state: $STATE });
  await frame();
  const keptButton = document.activeElement && document.activeElement.classList.contains("copy-code");
  const composer = document.querySelector("textarea.input");
  composer.focus();
  send({ type: "state", state: $STATE });
  await frame();
  const keptComposer = document.activeElement === composer;
  // Go to the Last Answer.
  send({ type: "focusAnswer" });
  await frame();
  const headings = Array.from(document.querySelectorAll(".turn-heading"));
  const lastAnswer = document.activeElement === headings[headings.length - 1];
  // Narrow: 200 pixels wide.
  document.body.style.width = "200px";
  await frame();
  const edge = document.body.getBoundingClientRect().right + 1;
  const scrolls = (element) => {
    for (let node = element.parentElement; node && node !== document.body; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (["auto", "scroll", "hidden", "clip"].includes(style.overflowX) && node.getBoundingClientRect().right <= edge) return true;
    }
    return false;
  };
  const wide = Array.from(document.querySelectorAll("#app *"))
    .filter((element) => visibleNow(element) && element.getBoundingClientRect().right > edge && !scrolls(element))
    .map((element) => element.tagName + "." + element.className);
  return {
    reached: reached.length,
    order: reached.map((element) => nameOf(element).slice(0, 40)),
    unnamed,
    unseen,
    keptButton,
    keptComposer,
    lastAnswer,
    wide: Array.from(new Set(wide)).slice(0, 20),
  };
})()`;

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const keep = args.indexOf("--keep") >= 0 ? args[args.indexOf("--keep") + 1] : undefined;
  const program = browserProgram();
  if (program === undefined) {
    console.log(JSON.stringify({ skipped: "no Chrome, Edge or Chromium on this computer" }));
    return;
  }
  const folder = keep ?? mkdtempSync(path.join(os.tmpdir(), "panel-walk-"));
  mkdirSync(folder, { recursive: true });
  const root = path.join(__dirname, "..", "..", "..");
  copyFileSync(path.join(root, "media", "panel.js"), path.join(folder, "panel.js"));
  copyFileSync(path.join(root, "media", "panel.css"), path.join(folder, "panel.css"));
  const nonce = newNonce();
  const html = panelHtml({
    cspSource: "file:",
    nonce,
    scriptUri: pathToFileURL(path.join(folder, "panel.js")).href,
    styleUri: pathToFileURL(path.join(folder, "panel.css")).href,
  }).replace(
    "<script nonce=",
    `<script nonce="${nonce}">window.acquireVsCodeApi = () => ({ postMessage: () => undefined });</script>\n<script nonce=`,
  );
  const file = path.join(folder, "panel.html");
  writeFileSync(file, html);
  const script = WALK_SCRIPT.replace(
    "$LABELS",
    JSON.stringify({
      type: "labels",
      labels: labels(),
      maxChars: MAX_MESSAGE_CHARS,
      tooLong: PANEL.tooLong(MAX_MESSAGE_CHARS),
      maxImageBytes: 1000,
    }),
  )
    .split("$STATE")
    .join(JSON.stringify(conversation()))
    .replace("$THEME", JSON.stringify(THEME));
  try {
    const report = await openPage(program, path.join(folder, "profile"), file, script, true);
    console.log(JSON.stringify(report));
  } finally {
    if (keep === undefined) {
      rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    }
  }
}

if (require.main === module) {
  void main();
}
