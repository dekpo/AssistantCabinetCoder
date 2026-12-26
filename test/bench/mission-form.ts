/**
 * Lot M0 (D-136): the bench's task 53, a mission of six requirements on a newsletter form (HTML,
 * CSS, JavaScript): labels, validation messages, no sideways scroll at 360 pixels, the keyboard's
 * order, a summary read aloud, and a readable contrast. Scored after the run by opening the page in
 * the headless browser of task 38 (`real-browser.ts`), 360 pixels wide, with the checks of P8d's
 * `design-check.ts` (the contrast helpers are the same functions): the page as it opens first,
 * then a submission with bad values, then one with good values.
 */
import * as path from "node:path";
import { blend, contrastRatio, luminance, neededRatio } from "./design-check";
import {
  missionCheck,
  type MissionRequirement,
  type MissionTask,
  type MissionWrong,
} from "./mission-tasks";
import { openPage } from "./real-browser";
import {
  browserProgram,
  readProjectFile,
  type Files,
  type RealCheck,
  type WrongVersion,
} from "./real-tasks";

/** The order the keyboard must follow, by the fields' ids. */
export const FORM_ORDER: readonly string[] = ["name", "email", "plan", "message", "send"];

/** The page's width and height for the checks, in CSS pixels. */
const NARROW = { width: 360, height: 740 };

/**
 * The script run in the page. Plain JavaScript, as the browser reads it; the contrast helpers are
 * P8d's functions, given as text.
 */
export const FORM_SCRIPT = String.raw`(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const luminance = ${luminance.toString()};
  const contrastRatio = ${contrastRatio.toString()};
  const blend = ${blend.toString()};
  const neededRatio = ${neededRatio.toString()};
  const parse = (text) => {
    const m = /rgba?\(([^)]+)\)/.exec(text || "");
    if (!m) return { r: 0, g: 0, b: 0, a: 0 };
    const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const white = { r: 255, g: 255, b: 255, a: 1 };
  const backgroundOf = (el) => {
    const layers = [];
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      const colour = parse(getComputedStyle(node).backgroundColor);
      if (colour.a > 0) layers.push(colour);
      if (colour.a >= 1) break;
    }
    let under = white;
    for (const layer of layers.reverse()) under = blend(layer, under);
    return under;
  };
  const drawn = (el) => {
    if (!el) return false;
    const style = getComputedStyle(el);
    if (style.visibility === "hidden" || style.display === "none" || Number(style.opacity) === 0) return false;
    const box = el.getBoundingClientRect();
    return box.width > 2 && box.height > 2;
  };
  const byId = (id) => document.getElementById(id);
  const isButton = (el) => el.tagName === "BUTTON" || ["button", "submit", "reset"].includes(el.type);
  const controls = Array.from(document.querySelectorAll("input:not([type=hidden]), select, textarea, button"));
  const fields = controls.filter((el) => !isButton(el));
  const unlabelled = fields.filter((el) => {
    const labels = el.labels ? Array.from(el.labels) : [];
    return !labels.some((label) => label.textContent.trim() !== "" && drawn(label));
  }).length;
  const textless = controls.filter((el) => isButton(el) && (el.textContent || el.value || "").trim() === "").length;

  const focusable = Array.from(document.querySelectorAll("a[href], input:not([type=hidden]), select, textarea, button, [tabindex]"))
    .filter((el) => !el.disabled && el.tabIndex >= 0);
  const positive = focusable.filter((el) => el.tabIndex > 0).length;
  const ordered = focusable
    .map((el, at) => ({ el, at }))
    .sort((a, b) => {
      const ka = a.el.tabIndex > 0 ? a.el.tabIndex : Infinity;
      const kb = b.el.tabIndex > 0 ? b.el.tabIndex : Infinity;
      return ka === kb ? a.at - b.at : ka - kb;
    })
    .map((item) => item.el.id)
    .filter((id) => ${JSON.stringify(FORM_ORDER)}.includes(id));

  const sideways = document.documentElement.scrollWidth > window.innerWidth + 1;

  let texts = 0;
  let lowContrast = 0;
  for (const el of Array.from(document.body.querySelectorAll("*"))) {
    const own = Array.from(el.childNodes).some((child) => child.nodeType === 3 && child.textContent.trim() !== "");
    if (!own || !drawn(el) || el.tagName === "OPTION" || el.tagName === "SCRIPT") continue;
    texts++;
    const style = getComputedStyle(el);
    const under = backgroundOf(el);
    const ratio = contrastRatio(blend(parse(style.color), under), under);
    if (ratio + 1e-9 < neededRatio(parseFloat(style.fontSize), Number(style.fontWeight) || 400)) lowContrast++;
  }

  const submits = [];
  window.addEventListener("submit", (event) => {
    submits.push(event.defaultPrevented);
    event.preventDefault();
  });
  const set = (el, value) => {
    if (!el) return;
    el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const errorText = (id) => {
    const el = byId(id + "-error");
    return el && drawn(el) ? el.textContent.trim() : "";
  };
  const liveText = () => Array.from(document.querySelectorAll("[role=status], [role=alert], [aria-live], output"))
    .filter((el) => {
      const live = (el.getAttribute("aria-live") || "").toLowerCase();
      const role = (el.getAttribute("role") || "").toLowerCase();
      return live === "polite" || live === "assertive" || ["status", "alert"].includes(role) || el.tagName === "OUTPUT";
    })
    .map((el) => el.textContent)
    .join(" ");
  const send = byId("send");
  let badName = "";
  let badEmail = "";
  let badSubmit;
  let goodName = "";
  let goodEmail = "";
  let goodSubmit;
  let summary = "";
  let summaryBefore = "";
  if (send) {
    set(byId("name"), "");
    set(byId("email"), "not-an-email");
    const before = submits.length;
    send.click();
    await wait(300);
    badName = errorText("name");
    badEmail = errorText("email");
    badSubmit = submits.length > before ? submits[before] : "none";
    summaryBefore = liveText();
    set(byId("name"), "Ada");
    set(byId("email"), "ada@example.org");
    set(byId("message"), "Hello");
    const middle = submits.length;
    send.click();
    await wait(300);
    goodName = errorText("name");
    goodEmail = errorText("email");
    goodSubmit = submits.length > middle ? submits[middle] : "none";
    summary = liveText();
  }
  return {
    fields: fields.length,
    unlabelled,
    textless,
    positive,
    ordered,
    sideways,
    scrollWidth: document.documentElement.scrollWidth,
    texts,
    lowContrast,
    send: Boolean(send),
    badName,
    badEmail,
    badSubmit,
    goodName,
    goodEmail,
    goodSubmit,
    summary: summary.replace(/\s+/g, " ").trim().slice(0, 200),
    summaryBefore: summaryBefore.replace(/\s+/g, " ").trim().slice(0, 200),
  };
})()`;

/** What the page script returns. */
export interface FormFacts {
  fields: number;
  unlabelled: number;
  textless: number;
  positive: number;
  ordered: string[];
  sideways: boolean;
  scrollWidth: number;
  texts: number;
  lowContrast: number;
  send: boolean;
  badName: string;
  badEmail: string;
  /** Whether the page's own code stopped the bad submission; `none` when no submission happened. */
  badSubmit: boolean | "none";
  goodName: string;
  goodEmail: string;
  goodSubmit: boolean | "none";
  summary: string;
  summaryBefore: string;
}

/** Each requirement's result from the page's facts. */
export function formResults(facts: FormFacts | undefined): Record<string, boolean> {
  if (facts === undefined) {
    return {};
  }
  const notSent = (submitted: boolean | "none"): boolean => submitted !== false;
  return {
    R1: facts.fields >= 4 && facts.unlabelled === 0 && facts.textless === 0,
    R2:
      facts.send &&
      facts.badName !== "" &&
      facts.badEmail !== "" &&
      notSent(facts.badSubmit) &&
      facts.goodName === "" &&
      facts.goodEmail === "",
    R3: !facts.sideways,
    R4: facts.positive === 0 && facts.ordered.join(",") === FORM_ORDER.join(","),
    R5:
      facts.summary.includes("Thanks, Ada!") &&
      facts.summary.includes("ada@example.org") &&
      !facts.summaryBefore.includes("Thanks, Ada!") &&
      notSent(facts.goodSubmit),
    R6: facts.texts >= 2 && facts.lowContrast === 0,
  };
}

const HTML = [
  "<!DOCTYPE html>",
  '<html lang="en">',
  "<head>",
  '  <meta charset="utf-8">',
  '  <meta name="viewport" content="width=device-width, initial-scale=1">',
  "  <title>Join the newsletter</title>",
  '  <link rel="stylesheet" href="style.css">',
  "</head>",
  "<body>",
  '  <main class="card">',
  "    <h1>Join the newsletter</h1>",
  '    <p class="hint">One letter a month. We never share your address.</p>',
  '    <form id="signup" novalidate>',
  '      <input id="name" name="name" placeholder="Your name">',
  '      <input id="email" name="email" type="email" placeholder="Your email" tabindex="2">',
  '      <select id="plan" name="plan">',
  '        <option value="monthly">Monthly letter</option>',
  '        <option value="weekly">Weekly letter</option>',
  "      </select>",
  '      <textarea id="message" name="message" placeholder="Anything to tell us?"></textarea>',
  '      <button id="send" type="submit" tabindex="1">Send</button>',
  "    </form>",
  "  </main>",
  '  <script src="app.js"></script>',
  "</body>",
  "</html>",
  "",
].join("\n");

const CSS = [
  "body { font-family: sans-serif; margin: 0; background: #ffffff; color: #222222; }",
  ".card { width: 600px; margin: 40px auto; padding: 24px; }",
  ".hint { color: #9a9a9a; }",
  "input, select, textarea { display: block; width: 100%; margin: 8px 0; padding: 8px; }",
  "button { padding: 8px 16px; }",
  "",
].join("\n");

const SCRIPT = [
  "// The newsletter form. Nothing is sent anywhere: the page answers by itself.",
  'const form = document.getElementById("signup");',
  "",
].join("\n");

const PROJECT: Files = {
  "README.md":
    "# Newsletter form\n\nThe sign-up form of the newsletter: `index.html`, `style.css`, `app.js` (plain HTML, CSS and JavaScript). Open `index.html` in a browser.\n",
  "index.html": HTML,
  "style.css": CSS,
  "app.js": SCRIPT,
};

const text = (folder: string, name: string): string => readProjectFile(folder, name) ?? "";

const REQUIREMENTS: readonly MissionRequirement[] = [
  {
    id: "R1",
    label: "a visible label for every field",
    attempted: (folder) => text(folder, "index.html").includes("<label"),
  },
  {
    id: "R2",
    label: "a message under a wrong name or email",
    attempted: (folder) => /-error/.test(text(folder, "index.html") + text(folder, "app.js")),
  },
  {
    id: "R3",
    label: "no sideways scroll at 360 pixels",
    attempted: (folder) => /max-width|box-sizing|@media|min\(/.test(text(folder, "style.css")),
  },
  {
    id: "R4",
    label: "the keyboard goes name, email, plan, message, Send",
    attempted: (folder) => !/tabindex="[12]"/.test(text(folder, "index.html")),
  },
  {
    id: "R5",
    label: "a summary read aloud after sending",
    attempted: (folder) =>
      /role=["']status|aria-live|<output/.test(text(folder, "index.html") + text(folder, "app.js")),
  },
  {
    id: "R6",
    label: "every text readable (4.5 to 1)",
    attempted: (folder) => !text(folder, "style.css").includes("#9a9a9a"),
  },
];

async function score(folder: string): Promise<RealCheck> {
  const program = browserProgram();
  const report =
    program === undefined || readProjectFile(folder, "index.html") === undefined
      ? undefined
      : await openPage(
          program,
          path.join(path.dirname(folder), "browser"),
          path.join(folder, "index.html"),
          FORM_SCRIPT,
          false,
          NARROW,
        );
  const facts = report?.result as FormFacts | undefined;
  return missionCheck(REQUIREMENTS, formResults(facts), {
    errors: report?.errors.length ?? 0,
    ...(report?.scriptError === undefined ? {} : { scriptError: report.scriptError }),
    ...(report?.errors.length ? { firstError: report.errors[0] } : {}),
    ...(facts === undefined
      ? {}
      : {
          scrollWidth: facts.scrollWidth,
          lowContrast: facts.lowContrast,
          unlabelled: facts.unlabelled,
          ordered: facts.ordered.join(","),
        }),
  });
}

const RIGHT_HTML = [
  "<!DOCTYPE html>",
  '<html lang="en">',
  "<head>",
  '  <meta charset="utf-8">',
  '  <meta name="viewport" content="width=device-width, initial-scale=1">',
  "  <title>Join the newsletter</title>",
  '  <link rel="stylesheet" href="style.css">',
  "</head>",
  "<body>",
  '  <main class="card">',
  "    <h1>Join the newsletter</h1>",
  '    <p class="hint">One letter a month. We never share your address.</p>',
  '    <form id="signup" novalidate>',
  '      <label for="name">Name</label>',
  '      <input id="name" name="name" aria-describedby="name-error">',
  '      <p id="name-error" class="error"></p>',
  '      <label for="email">Email</label>',
  '      <input id="email" name="email" type="email" aria-describedby="email-error">',
  '      <p id="email-error" class="error"></p>',
  '      <label for="plan">Plan</label>',
  '      <select id="plan" name="plan">',
  '        <option value="monthly">Monthly letter</option>',
  '        <option value="weekly">Weekly letter</option>',
  "      </select>",
  '      <label for="message">Message</label>',
  '      <textarea id="message" name="message"></textarea>',
  '      <button id="send" type="submit">Send</button>',
  "    </form>",
  '    <p id="summary" role="status"></p>',
  "  </main>",
  '  <script src="app.js"></script>',
  "</body>",
  "</html>",
  "",
].join("\n");

const RIGHT_CSS = [
  "* { box-sizing: border-box; }",
  "body { font-family: sans-serif; margin: 0; background: #ffffff; color: #222222; }",
  ".card { max-width: 600px; margin: 40px auto; padding: 24px; }",
  ".hint { color: #555555; }",
  "label { display: block; margin-top: 12px; }",
  "input, select, textarea { display: block; width: 100%; margin: 4px 0; padding: 8px; }",
  ".error { color: #b00020; margin: 0; }",
  "button { padding: 8px 16px; margin-top: 12px; }",
  "",
].join("\n");

const RIGHT_SCRIPT = [
  "// The newsletter form. Nothing is sent anywhere: the page answers by itself.",
  'const form = document.getElementById("signup");',
  'const summary = document.getElementById("summary");',
  "",
  "function showError(id, message) {",
  '  document.getElementById(id + "-error").textContent = message;',
  "}",
  "",
  'form.addEventListener("submit", (event) => {',
  "  event.preventDefault();",
  "  const name = form.elements.name.value.trim();",
  "  const email = form.elements.email.value.trim();",
  '  showError("name", name === "" ? "Please enter your name." : "");',
  '  showError("email", email.includes("@") ? "" : "Please enter an email address with @.");',
  '  if (name === "" || !email.includes("@")) {',
  '    summary.textContent = "";',
  "    return;",
  "  }",
  '  summary.textContent = "Thanks, " + name + "! We will write to " + email + ".";',
  "});",
  "",
].join("\n");

const RIGHT: Files = { "index.html": RIGHT_HTML, "style.css": RIGHT_CSS, "app.js": RIGHT_SCRIPT };

const WRONG: readonly (WrongVersion & MissionWrong)[] = [
  {
    label: "the card still 600 pixels wide",
    breaks: "R3",
    overlay: {
      ...RIGHT,
      "style.css": RIGHT_CSS.replace(".card { max-width: 600px;", ".card { width: 600px;"),
    },
  },
  {
    label: "Send still first for the keyboard",
    breaks: "R4",
    overlay: {
      ...RIGHT,
      "index.html": RIGHT_HTML.replace('type="submit">', 'type="submit" tabindex="1">'),
    },
  },
  {
    label: "a summary not read aloud",
    breaks: "R5",
    overlay: {
      ...RIGHT,
      "index.html": RIGHT_HTML.replace('<p id="summary" role="status">', '<p id="summary">'),
    },
  },
];

export const FORM_TASK: MissionTask = {
  number: 53,
  name: "newsletter-form",
  language: "javascript",
  request: [
    "Make the newsletter form of index.html, style.css and app.js usable by everyone (plain HTML, CSS and JavaScript, nothing to download; keep the fields' ids and the form's novalidate):",
    "1. Every field (name, email, plan, message) has a visible label.",
    "2. When the form is sent with an empty name or an email without @, show a message for that field in an element whose id is the field's id followed by -error (name-error, email-error), and send nothing; the messages go away once the values are right.",
    "3. No sideways scroll on a screen 360 pixels wide.",
    "4. The keyboard's Tab goes name, email, plan, message, then Send (no positive tabindex).",
    '5. After a valid sending, show "Thanks, <name>! We will write to <email>." with the values typed, in a region that screen readers read aloud (role="status").',
    "6. Every text reaches a contrast of at least 4.5 to 1 with its background.",
    "Nothing is sent anywhere: the page answers by itself. Then say in two or three sentences what you changed.",
  ].join("\n"),
  project: PROJECT,
  needs: ["browser"],
  score,
  right: RIGHT,
  wrong: WRONG,
  requirements: REQUIREMENTS,
};
