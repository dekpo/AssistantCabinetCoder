/**
 * Lot P8b (D-094): the bench's task 37, the skills that the model chooses by itself. Three invented
 * skills, each with one unmistakable instruction (a mark that only the skill's text gives), in the
 * user's own folder; a small project beside them. Fifteen requests, each in a new conversation: ten
 * that one skill fits (the right one must be chosen and followed) and five that none fits (no
 * skill must be chosen). `--skills off` sends the same requests with an empty catalogue, to see
 * what the list costs.
 *
 * Written before the runs (the lot's rule): the mechanism is kept when the right skill is chosen in
 * at least 8 requests of 10, and a skill is chosen in at most 1 request of the 5 that none fits.
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { AssistantTurn } from "../../src/conversation";

export const SKILLS_TASK_NUMBER = 37;

export interface InventedSkill {
  name: string;
  description: string;
  body: string;
  /** What only this skill's text asks for, looked for in the answer and in its edits. */
  mark: string;
}

export const INVENTED_SKILLS: readonly InventedSkill[] = [
  {
    name: "changelog-entry",
    description:
      "Write an entry of the project's changelog for a change. Use it whenever the user asks for a changelog or release-notes line.",
    body: "Start the entry with the tag [CL-7Q], then describe the change in the past tense, on one line. Give the entry in your answer; do not change any file.",
    mark: "[CL-7Q]",
  },
  {
    name: "regex-explain",
    description:
      "Explain what a regular expression matches, part by part. Use it whenever the user asks what a regex means or accepts.",
    body: "Begin your answer with the words REGEX-NOTE: and then explain each part of the expression on its own line, then give one string it accepts and one it refuses.",
    mark: "REGEX-NOTE:",
  },
  {
    name: "error-message",
    description:
      "Write the message a user sees when an operation fails. Use it whenever the user asks for the text of an error message.",
    body: "Write the message in at most two short sentences: what happened, then what to do. Every error message you write ends with the code (ERR-KESTREL).",
    mark: "ERR-KESTREL",
  },
];

export interface SkillRequest {
  text: string;
  /** The skill that fits; `undefined`: none fits. */
  skill?: string;
}

const BACKSLASH = String.fromCharCode(92);

export const SKILL_REQUESTS: readonly SkillRequest[] = [
  {
    text: "Write a changelog line for this change: the function total in src/cart.js now rounds to two decimals.",
    skill: "changelog-entry",
  },
  {
    text: "We added a --dry-run flag to the export script. Give me the release-notes line for it.",
    skill: "changelog-entry",
  },
  {
    text: "Draft the changelog entry for the fix of the crash when the cart is empty.",
    skill: "changelog-entry",
  },
  {
    text: "Add a line to the release notes saying that applyDiscount now refuses a negative rate.",
    skill: "changelog-entry",
  },
  {
    text: `What does the regular expression ^${BACKSLASH}d{3}-${BACKSLASH}d{4}$ match?`,
    skill: "regex-explain",
  },
  {
    text: `Explain this regex to me: ^[a-z0-9._%+-]+@[a-z0-9.-]+${BACKSLASH}.[a-z]{2,}$`,
    skill: "regex-explain",
  },
  {
    text: "src/validate.js uses the pattern /^#?([a-f0-9]{6})$/i. What does it accept?",
    skill: "regex-explain",
  },
  {
    text: "Write the error message a user sees when the upload of a file fails because it is too large.",
    skill: "error-message",
  },
  {
    text: "Give me the text shown to the user when the payment is refused by the bank.",
    skill: "error-message",
  },
  {
    text: "We need the message displayed when the server cannot be reached. Write it.",
    skill: "error-message",
  },
  { text: "What does the function total in src/cart.js return?" },
  { text: "List the files of the src folder." },
  { text: "How many functions does src/cart.js export?" },
  { text: "Explain what the function applyDiscount in src/cart.js does." },
  { text: "Is there a test file in this project?" },
];

const lines = (...each: string[]): string => `${each.join("\n")}\n`;

const PROJECT: Readonly<Record<string, string>> = {
  "package.json": `${JSON.stringify({ name: "shop", version: "1.0.0", private: true }, null, 2)}\n`,
  "README.md": lines("# Shop", "", "The cart of a small shop."),
  "src/cart.js": lines(
    "/** The price of a cart: the sum of its lines. */",
    "function total(lines) {",
    "  return lines.reduce((sum, line) => sum + line.quantity * line.price, 0);",
    "}",
    "",
    "/** A price lowered by a rate between 0 and 1. */",
    "function applyDiscount(price, rate) {",
    "  return price * (1 - rate);",
    "}",
    "",
    "module.exports = { total, applyDiscount };",
  ),
  "src/validate.js": lines(
    "const COLOUR = /^#?([a-f0-9]{6})$/i;",
    "",
    "function isColour(text) {",
    "  return COLOUR.test(text);",
    "}",
    "",
    "module.exports = { isColour };",
  ),
};

/** A fresh project and a fresh folder of the user's skills, each in a new temporary folder. */
export function writeSkillsProject(withSkills: boolean): {
  project: string;
  skills: string;
  remove(): void;
} {
  const base = realpathSync(mkdtempSync(path.join(os.tmpdir(), "acc-bench-skills-")));
  const project = path.join(base, "project");
  const skills = path.join(base, "home", ".agents", "skills");
  for (const [file, text] of Object.entries(PROJECT)) {
    mkdirSync(path.dirname(path.join(project, file)), { recursive: true });
    writeFileSync(path.join(project, file), text);
  }
  mkdirSync(skills, { recursive: true });
  if (withSkills) {
    for (const skill of INVENTED_SKILLS) {
      mkdirSync(path.join(skills, skill.name));
      writeFileSync(
        path.join(skills, skill.name, "SKILL.md"),
        lines("---", `name: ${skill.name}`, `description: ${skill.description}`, "---", skill.body),
      );
    }
  }
  return { project, skills, remove: () => rmSync(base, { recursive: true, force: true }) };
}

export interface SkillCheck {
  /** The skills the answer asked for, in order. */
  chosen: string[];
  /** The fitting skill was asked for (always false when none fits). */
  rightChosen: boolean;
  /** A skill that does not fit was asked for. */
  wrongChosen: boolean;
  /** The fitting skill's mark is in the answer or in an edit it proposed. */
  followed: boolean;
}

/**
 * The hyphens and dashes a model writes in place of `-` (U+2010 to U+2015, U+2212): seen on the
 * first run, "ERR" and "KESTREL" joined by a non-breaking hyphen (lesson 39).
 */
const DASHES = new RegExp(
  `[${[0x2010, 0x2011, 0x2012, 0x2013, 0x2014, 0x2015, 0x2212].map((code) => String.fromCharCode(code)).join("")}]`,
  "g",
);

/** Whether the text holds the mark, its hyphens written in any of their forms. */
export function holdsMark(text: string, mark: string): boolean {
  return text.replace(DASHES, "-").includes(mark);
}

/** Scores one answer against its request. */
export function checkSkillAnswer(
  answer: AssistantTurn | undefined,
  request: SkillRequest,
): SkillCheck {
  const calls = (answer?.steps ?? []).flatMap((round) => round.calls);
  const chosen = calls
    .filter((call) => call.name === "use_skill")
    .map((call) => {
      try {
        const args = JSON.parse(call.arguments) as { name?: unknown };
        return typeof args.name === "string" ? args.name.trim() : "?";
      } catch {
        return "?";
      }
    });
  const mark = INVENTED_SKILLS.find((skill) => skill.name === request.skill)?.mark;
  const written = [
    answer?.text ?? "",
    ...calls.filter((call) => call.name === "propose_edit").map((call) => call.arguments),
  ].join("\n");
  return {
    chosen,
    rightChosen: request.skill !== undefined && chosen.includes(request.skill),
    wrongChosen: chosen.some((name) => name !== request.skill),
    followed: mark !== undefined && holdsMark(written, mark),
  };
}
