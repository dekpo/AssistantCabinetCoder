/**
 * Lot P8d (D-097): the guard of the extension's own skills, the folder `skills/` shipped in the
 * package and read as the third place of P8b's catalogue. No skill met its measure in P8d, so the
 * folder is absent and the rules below wait for the first one. Whatever skills the folder holds, each
 * must follow the Agent Skills standard (its name, its description) and this repository's rules:
 * a body under 1 500 tokens, no dead link between its files, its sources named, English in plain
 * ASCII, neutral about who the user is, no model or maker named, no version quoted from memory.
 */
import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, it } from "node:test";
import { readFrontMatter } from "../src/slash";
import {
  EXTENSION_SKILLS_FOLDER,
  MAX_SKILL_DESCRIPTION_CHARS,
  offerSkills,
  readSkills,
  skillLimitChars,
} from "../src/skills";
import { nodeWorkspaceFs } from "../src/workspace";
import { ROOT, listFiles, readJson, readText } from "./support/repo";

/** The standard's rule for a name: 1 to 64 small letters, figures and single hyphens inside. */
const STANDARD_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/** The body's bound, in tokens, counted as four characters each (an estimate that errs high). */
const MAX_BODY_TOKENS = 1_500;
const CHARS_PER_TOKEN = 4;
/** The standard asks for a `SKILL.md` under 500 lines. */
const MAX_SKILL_LINES = 500;

/** Words that would say who the user is, or name a model, a maker or another assistant. */
const NOT_NEUTRAL =
  /\b(lawyer|attorney|notary|doctor|medical|patient|accountant|law firm|employee|claude|anthropic|openai|chatgpt|gpt|gemini|llama|qwen|mistral|deepseek|copilot|cursor|ollama|coder-(compact|mini|medium|large))\b/i;

const FOLDER = path.join(ROOT, EXTENSION_SKILLS_FOLDER);

function skillNames(): string[] {
  if (!existsSync(FOLDER)) {
    return [];
  }
  return readdirSync(FOLDER)
    .filter((name) => statSync(path.join(FOLDER, name)).isDirectory())
    .sort();
}

/** Every file of a skill, relative to the repository, `/` between folders. */
function filesOf(name: string): string[] {
  return listFiles(`${EXTENSION_SKILLS_FOLDER}/${name}`, [""]);
}

describe("the extension's own skills", () => {
  // D-097: no skill met its measure in Lot P8d, so the folder is absent and the package does not
  // name it (the packager refuses a pattern that matches nothing). A skill that meets its measure
  // later ships with the folder and `skills/**` in the package's files, which this test then asks.
  it("are shipped in the package when there are some, and the folder holds only skill folders", () => {
    const manifest = readJson<{ files: string[] }>("package.json");
    assert.equal(manifest.files.includes(`${EXTENSION_SKILLS_FOLDER}/**`), skillNames().length > 0);
    if (existsSync(FOLDER)) {
      assert.deepEqual(readdirSync(FOLDER).sort(), skillNames());
    }
  });

  for (const name of skillNames()) {
    describe(name, () => {
      const file = `${EXTENSION_SKILLS_FOLDER}/${name}/SKILL.md`;
      const text = existsSync(path.join(ROOT, file)) ? readText(file) : "";
      const { fields, body } = readFrontMatter(text);

      it("has a SKILL.md whose name follows the standard and is its folder's", () => {
        assert.notEqual(text, "");
        assert.equal(fields.get("name"), name);
        assert.match(name, STANDARD_NAME);
        assert.ok(name.length <= 64);
      });

      it("has a description that the panel shows whole, saying when to use it", () => {
        const description = fields.get("description") ?? "";
        assert.ok(description.length > 0);
        assert.ok(description.length <= MAX_SKILL_DESCRIPTION_CHARS, String(description.length));
        assert.match(description, /\b(Use|Call this first) when\b/);
      });

      it("is under the extension's licence", () => {
        assert.equal(fields.get("license"), "MIT");
      });

      it("keeps its body under 1 500 tokens and its file under 500 lines", () => {
        assert.ok(body.trim().length > 0);
        assert.ok(body.length / CHARS_PER_TOKEN <= MAX_BODY_TOKENS, String(body.length));
        assert.ok(text.split("\n").length < MAX_SKILL_LINES);
      });

      it("points only to files that exist, one level deep, and every reference is pointed to", () => {
        const files = filesOf(name);
        const pointed = new Set(
          [...body.matchAll(/`(references\/[A-Za-z0-9_.-]+)`/g)].map((match) => match[1]),
        );
        for (const target of pointed) {
          assert.ok(files.includes(`${EXTENSION_SKILLS_FOLDER}/${name}/${target}`), target);
        }
        const references = files.filter((each) => each.includes(`/${name}/references/`));
        for (const each of references) {
          const relative = each.slice(`${EXTENSION_SKILLS_FOLDER}/${name}/`.length);
          assert.equal(relative.split("/").length, 2, relative);
          if (!relative.endsWith("SOURCES.md")) {
            assert.ok(pointed.has(relative), `${relative} is not pointed to by SKILL.md`);
          }
        }
      });

      it("names its sources with their address, licence and date", () => {
        const sources = `${EXTENSION_SKILLS_FOLDER}/${name}/references/SOURCES.md`;
        assert.ok(existsSync(path.join(ROOT, sources)));
        const rows = readText(sources)
          .split("\n")
          .filter(
            (line) =>
              line.startsWith("| ") && !line.startsWith("| Source") && !line.startsWith("| ---"),
          );
        assert.ok(rows.length > 0);
        for (const row of rows) {
          const cells = row.split("|").map((cell) => cell.trim());
          assert.match(cells[2] ?? "", /^https:\/\//, row);
          assert.notEqual(cells[3] ?? "", "", row);
          assert.match(cells[4] ?? "", /^\d{1,2} [A-Z][a-z]+ \d{4}$/, row);
        }
        assert.match(readText(sources), /MIT/);
      });

      it("is plain ASCII English, neutral, and quotes no version from memory", () => {
        for (const each of filesOf(name)) {
          const content = readText(each);
          assert.equal(
            [...content].every((char) => char.charCodeAt(0) < 0x80),
            true,
            each,
          );
          assert.equal(
            /\b(le|la|les|des|est|avec|pour)\b/i.test(content.replace(/`[^`]*`/g, "")),
            false,
            each,
          );
          if (!each.endsWith("SOURCES.md")) {
            assert.equal(NOT_NEUTRAL.test(content), false, each);
            assert.equal(/\bv?\d+\.\d+\.\d+\b/.test(content), false, each);
          }
        }
      });
    });
  }

  const none = skillNames().length === 0 ? "no skill has met its measure yet (D-097)" : false;

  it(
    "are read by the panel's own reader as the extension's place, and all fit a small window",
    { skip: none },
    async () => {
      const skills = await readSkills(nodeWorkspaceFs, [{ place: "extension", folder: FOLDER }]);
      assert.deepEqual(
        skills.map((skill) => skill.name),
        skillNames(),
      );
      assert.ok(skills.every((skill) => skill.place === "extension" && skill.model));
      const offer = offerSkills(skills, new Set(), skillLimitChars(32_768, 2));
      assert.equal(offer.offered.length, skills.length);
      assert.equal(offer.leftOut, 0);
    },
  );

  it("give way to a project's skill of the same name", { skip: none }, async () => {
    const name = skillNames()[0] ?? "";
    const project = mkdtempSync(path.join(os.tmpdir(), "acc-skills-"));
    try {
      mkdirSync(path.join(project, name));
      writeFileSync(
        path.join(project, name, "SKILL.md"),
        `---\nname: ${name}\ndescription: The project's own method.\n---\n\nThe project's text.\n`,
      );
      const skills = await readSkills(nodeWorkspaceFs, [
        { place: "extension", folder: FOLDER },
        { place: "project", folder: realpathSync(project) },
      ]);
      const chosen = skills.find((skill) => skill.name === name);
      assert.equal(chosen?.place, "project");
      assert.equal(skills.length, skillNames().length);
    } finally {
      rmSync(project, { recursive: true, force: true });
    }
  });
});
