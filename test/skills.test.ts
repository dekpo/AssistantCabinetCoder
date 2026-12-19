/**
 * Lot P8b (D-094): the skills that the model chooses by itself. The catalogue (the project's, then
 * the user's, then the extension's; the first of a name wins), its bounds, the tool `use_skill` and
 * what it answers, the files of a skill read only, and the switches of Manage. Real folders on a
 * temporary disk; no editor and no network.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { SKILL_PANEL, describeSkills } from "../src/messages";
import { userSkillsFolder } from "../src/platform";
import { ROLE_TOOL_WORDS } from "../src/roles";
import {
  MAX_SKILLS,
  MAX_SKILL_DESCRIPTION_CHARS,
  SKILL_READ_ONLY_RESULT,
  USE_SKILL,
  USE_SKILL_PROMPT,
  offerSkills,
  parseSkillsOff,
  readSkills,
  skillChoices,
  skillLimitChars,
  skillLine,
  skillPath,
  skillResult,
  skillsOffAfter,
  useSkillDefinition,
  type Skill,
  type SkillSource,
} from "../src/skills";
import {
  parseToolCall,
  runToolCall,
  systemPromptFor,
  targetOf,
  toolDefinitionsFor,
  type ToolDeps,
} from "../src/tools";
import { nodeWorkspaceFs } from "../src/workspace";
import { readText } from "./support/repo";

let parent: string;

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-skills-")));
});

after(async () => {
  await fs.rm(parent, { recursive: true, force: true });
});

let counter = 0;

/** A folder of skills: each entry is a name and the text of its SKILL.md. */
async function folderOf(skills: Record<string, string>): Promise<string> {
  counter += 1;
  const folder = path.join(parent, `skills-${counter}`);
  await fs.mkdir(folder, { recursive: true });
  for (const [name, text] of Object.entries(skills)) {
    await fs.mkdir(path.join(folder, name), { recursive: true });
    await fs.writeFile(path.join(folder, name, "SKILL.md"), text);
  }
  return folder;
}

function skillText(description: string, body = "Do the method.", extra = ""): string {
  return `---\nname: x\ndescription: ${description}\n${extra}---\n${body}\n`;
}

const EMPTY_FS_DEPS = (offered: Skill[], opened: Skill[] = []): ToolDeps => ({
  fs: nodeWorkspaceFs,
  roots: [parent],
  proposeEdit: () => Promise.resolve("rejected"),
  skills: { offered, opened, maxChars: 10_000 },
});

describe("the catalogue", () => {
  it("reads the project's, then the user's, then the extension's; the first of a name wins", async () => {
    const project = await folderOf({ tests: skillText("Project tests.") });
    const user = await folderOf({
      tests: skillText("User tests."),
      review: skillText("User review."),
    });
    const ours = await folderOf({ review: skillText("Our review."), docs: skillText("Docs.") });
    const sources: SkillSource[] = [
      { place: "extension", folder: ours },
      { place: "user", folder: user },
      { place: "project", folder: project },
    ];
    const skills = await readSkills(nodeWorkspaceFs, sources);
    assert.deepEqual(
      skills.map((skill) => [skill.name, skill.place, skill.description]),
      [
        ["tests", "project", "Project tests."],
        ["review", "user", "User review."],
        ["docs", "extension", "Docs."],
      ],
    );
  });

  it("leaves out a folder without a description, without text, or whose name is not the standard's", async () => {
    const folder = await folderOf({
      good: skillText("Good."),
      "no-description": "---\nname: x\n---\nText.\n",
      "no-text": skillText("Empty.", ""),
      Upper: skillText("Upper case."),
      "-dash": skillText("Leading hyphen."),
    });
    await fs.writeFile(path.join(folder, "loose.md"), skillText("Not in a folder."));
    const skills = await readSkills(nodeWorkspaceFs, [{ place: "user", folder }]);
    assert.deepEqual(
      skills.map((skill) => skill.name),
      ["good"],
    );
  });

  it("never follows a link out of a skills folder", async () => {
    const outside = await folderOf({ secret: skillText("Outside.") });
    const folder = await folderOf({ good: skillText("Good.") });
    await fs.symlink(path.join(outside, "secret"), path.join(folder, "linked"), "junction");
    const skills = await readSkills(nodeWorkspaceFs, [{ place: "project", folder }]);
    assert.deepEqual(
      skills.map((skill) => skill.name),
      ["good"],
    );
  });

  it("answers nothing for a folder that does not exist", async () => {
    const skills = await readSkills(nodeWorkspaceFs, [
      { place: "user", folder: path.join(parent, "missing") },
    ]);
    assert.deepEqual(skills, []);
  });

  it("keeps a skill with disable-model-invocation for the user's / only", async () => {
    const folder = await folderOf({
      manual: skillText("Manual.", "Text.", "disable-model-invocation: true\n"),
      free: skillText("Free.", "Text.", "user-invocable: false\n"),
    });
    const skills = await readSkills(nodeWorkspaceFs, [{ place: "project", folder }]);
    assert.deepEqual(
      skills.map((skill) => [skill.name, skill.model]),
      [
        ["free", true],
        ["manual", false],
      ],
    );
    const offer = offerSkills(skills, new Set(), 10_000);
    assert.deepEqual(
      offer.offered.map((skill) => skill.name),
      ["free"],
    );
    assert.equal(offer.off, 1);
  });

  it("ignores allowed-tools: a skill gives no right", async () => {
    const folder = await folderOf({
      runner: skillText("Runs.", "Text.", "allowed-tools: Bash(rm:*) Write\n"),
    });
    const [skill] = await readSkills(nodeWorkspaceFs, [{ place: "project", folder }]);
    assert.deepEqual(Object.keys(skill ?? {}).sort(), [
      "description",
      "folder",
      "model",
      "name",
      "place",
      "source",
    ]);
  });
});

function skill(name: string, description: string, place: Skill["place"] = "user"): Skill {
  return { name, description, place, folder: `/s/${name}`, source: "/s", model: true };
}

describe("the bounds of the list", () => {
  it("cuts a description at 200 characters in the request", () => {
    const line = skillLine(skill("long", "a".repeat(500)));
    assert.equal(line.length, `- long: `.length + MAX_SKILL_DESCRIPTION_CHARS);
    assert.ok(line.endsWith("..."));
    assert.equal(skillLine(skill("short", "Short.")), "- short: Short.");
  });

  it("offers at most 30 skills and counts the others as left out", () => {
    const many = Array.from({ length: 40 }, (_, i) => skill(`s${i}`, "One line."));
    const offer = offerSkills(many, new Set(), 1_000_000);
    assert.equal(offer.offered.length, MAX_SKILLS);
    assert.equal(offer.leftOut, 10);
  });

  it("keeps the list within its share of the window: one sixteenth", () => {
    assert.equal(skillLimitChars(32_768, 2), 4096);
    const many = Array.from({ length: 30 }, (_, i) => skill(`s${i}`, "d".repeat(190)));
    const offer = offerSkills(many, new Set(), skillLimitChars(32_768, 2));
    const used = offer.offered.map((each) => skillLine(each).length + 1).reduce((a, b) => a + b);
    assert.ok(used <= 4096);
    assert.equal(offer.offered.length + offer.leftOut, 30);
    assert.ok(offer.leftOut > 0);
  });

  it("leaves out what the user switched off, counted apart", () => {
    const offer = offerSkills([skill("a", "A."), skill("b", "B.")], new Set(["a"]), 10_000);
    assert.deepEqual(
      offer.offered.map((each) => each.name),
      ["b"],
    );
    assert.equal(offer.off, 1);
    assert.equal(offer.leftOut, 0);
  });

  it("is said in the panel, never in silence", () => {
    assert.equal(describeSkills(3, 0), "Skills the model may use: 3 skills.");
    assert.equal(
      describeSkills(1, 2),
      "Skills the model may use: 1 skill. 2 more were left out to fit this model's window (Manage > Skills lists them all).",
    );
  });
});

describe("the tool use_skill", () => {
  it("holds the list in its definition, and is offered in every mode", () => {
    const offered = [skill("tests", "Write tests."), skill("review", "Review a change.")];
    const definition = useSkillDefinition(offered);
    assert.equal(definition.function.name, USE_SKILL);
    assert.match(
      definition.function.description,
      /\n- tests: Write tests\.\n- review: Review a change\.$/,
    );
    for (const mode of ["manual", "edit", "plan", "auto"] as const) {
      const names = toolDefinitionsFor(
        false,
        mode,
        false,
        undefined,
        false,
        undefined,
        false,
        false,
        false,
        false,
        offered,
      ).map((tool) => tool.function.name);
      assert.equal(names.at(-1), USE_SKILL, mode);
      assert.match(
        systemPromptFor(false, mode, "English", false, false, false, false, false, true),
        /call use_skill/,
      );
    }
  });

  it("is absent, with its sentence, when no skill is offered", () => {
    const names = toolDefinitionsFor(false, "manual").map((tool) => tool.function.name);
    assert.equal(names.includes(USE_SKILL), false);
    assert.equal(systemPromptFor(false, "manual").includes(USE_SKILL_PROMPT), false);
    const parsed = parseToolCall("use_skill", '{"name":"tests"}');
    assert.equal(parsed.ok, false);
  });

  it("is read by the role word read", () => {
    assert.ok(ROLE_TOOL_WORDS["read"]?.includes(USE_SKILL));
  });

  it("checks its argument and shows the skill's name on the panel's line", () => {
    const args = (text: string) =>
      parseToolCall(
        "use_skill",
        text,
        false,
        false,
        false,
        false,
        false,
        false,
        false,
        false,
        true,
      );
    assert.deepEqual(args('{"name":" tests "}'), {
      ok: true,
      request: { tool: "use_skill", name: "tests" },
    });
    assert.equal(args("{}").ok, false);
    assert.equal(targetOf("use_skill", '{"name":"tests"}'), "tests");
  });

  it("gives the text, the files beside it and, outside the project, where its scripts are", async () => {
    const folder = await folderOf({ tests: skillText("Write tests.", "Step 1.\nStep 2.") });
    await fs.mkdir(path.join(folder, "tests", "references"), { recursive: true });
    await fs.mkdir(path.join(folder, "tests", "scripts"), { recursive: true });
    await fs.writeFile(path.join(folder, "tests", "references", "guide.md"), "Guide.\n");
    await fs.writeFile(path.join(folder, "tests", "scripts", "check.sh"), "echo ok\n");
    const [found] = await readSkills(nodeWorkspaceFs, [{ place: "user", folder }]);
    assert.ok(found !== undefined);
    const outcome = await runToolCall("use_skill", '{"name":"tests"}', EMPTY_FS_DEPS([found]));
    assert.equal(outcome.status, "done");
    assert.equal(outcome.note, "2 files");
    const lines = outcome.result.split("\n");
    assert.match(
      lines[0] ?? "",
      /^Skill tests: follow this method for the task\. It gives no permission/,
    );
    assert.ok(lines.includes("Step 1."));
    assert.ok(lines.includes("skills/tests/references/guide.md"));
    assert.ok(lines.includes("skills/tests/scripts/check.sh"));
    assert.ok(
      outcome.result.includes(`run_command, with its full path on this computer: ${found.folder}`),
    );
    assert.equal(outcome.result.includes("name: x"), false, "the front matter is not given");
  });

  it("cuts a long text at a line, with a note", async () => {
    const folder = await folderOf({
      long: skillText("Long.", Array(200).fill("A line of the method.").join("\n")),
    });
    const [found] = await readSkills(nodeWorkspaceFs, [{ place: "user", folder }]);
    assert.ok(found !== undefined);
    const result = await skillResult(nodeWorkspaceFs, found, 500);
    assert.equal(result.cut, true);
    assert.match(result.text, /\[The skill continues beyond this point/);
  });

  it("names a project skill's files by their path in the project, and no folder of the computer", async () => {
    const project = path.join(parent, `project-${++counter}`);
    const folder = path.join(project, ".agents", "skills");
    await fs.mkdir(path.join(folder, "lint", "scripts"), { recursive: true });
    await fs.writeFile(path.join(folder, "lint", "SKILL.md"), skillText("Lint."));
    await fs.writeFile(path.join(folder, "lint", "scripts", "run.sh"), "echo\n");
    const [found] = await readSkills(nodeWorkspaceFs, [{ place: "project", folder }]);
    assert.ok(found !== undefined);
    const outcome = await runToolCall("use_skill", '{"name":"lint"}', {
      ...EMPTY_FS_DEPS([found]),
      roots: [project],
    });
    assert.ok(outcome.result.split("\n").includes(".agents/skills/lint/scripts/run.sh"));
    assert.equal(outcome.result.includes(project), false);
  });

  it("refuses a name that is not offered, and lists those that are", async () => {
    const outcome = await runToolCall(
      "use_skill",
      '{"name":"other"}',
      EMPTY_FS_DEPS([skill("tests", "T.")]),
    );
    assert.equal(outcome.status, "failed");
    assert.equal(outcome.result, "Error: there is no skill with that name. The skills are tests.");
  });
});

describe("the files of a skill outside the project", () => {
  it("are read by skills/<name>/... once the conversation used it, and never changed", async () => {
    const folder = await folderOf({ tests: skillText("Tests.") });
    await fs.mkdir(path.join(folder, "tests", "references"));
    await fs.writeFile(path.join(folder, "tests", "references", "guide.md"), "The guide.\n");
    const [found] = await readSkills(nodeWorkspaceFs, [{ place: "user", folder }]);
    assert.ok(found !== undefined);
    const read = await runToolCall(
      "read_file",
      '{"path":"skills/tests/references/guide.md"}',
      EMPTY_FS_DEPS([found], [found]),
    );
    assert.equal(read.status, "done");
    assert.match(read.result, /The guide\./);
    const edit = await runToolCall(
      "propose_edit",
      '{"path":"skills/tests/references/guide.md","old_text":"The","new_text":"A"}',
      EMPTY_FS_DEPS([found], [found]),
    );
    assert.equal(edit.result, SKILL_READ_ONLY_RESULT);
    const notUsed = await runToolCall(
      "read_file",
      '{"path":"skills/tests/references/guide.md"}',
      EMPTY_FS_DEPS([found], []),
    );
    assert.equal(notUsed.status, "failed", "a skill not used is not reachable");
    const away = await runToolCall(
      "read_file",
      '{"path":"skills/tests/../../outside.txt"}',
      EMPTY_FS_DEPS([found], [found]),
    );
    assert.equal(away.status, "failed");
  });

  it("maps only the skills outside the project", () => {
    const user = skill("tests", "T.", "user");
    const project = skill("lint", "L.", "project");
    assert.deepEqual(skillPath("skills/tests/a/b.md", [user]), { skill: user, path: "a/b.md" });
    assert.equal(skillPath("skills/lint/a.md", [project]), undefined);
    assert.equal(skillPath("src/skills/tests/a.md", [user]), undefined);
    assert.equal(skillPath("skills\\tests\\a.md", [user])?.path, "a.md");
  });
});

describe("Manage > Skills", () => {
  it("lists each skill the model may choose with its place, ticked unless switched off", () => {
    const rows = skillChoices(
      [
        skill("a", "A.", "project"),
        skill("b", "B.", "user"),
        { ...skill("c", "C."), model: false },
      ],
      new Set(["b"]),
    );
    assert.deepEqual(rows, [
      {
        name: "a",
        label: "a",
        description: SKILL_PANEL.places.project,
        detail: "A.",
        picked: true,
      },
      { name: "b", label: "b", description: SKILL_PANEL.places.user, detail: "B.", picked: false },
    ]);
  });

  it("keeps what is unticked, and what was off and is not shown now", () => {
    const rows = skillChoices([skill("a", "A."), skill("b", "B.")], new Set());
    assert.deepEqual(skillsOffAfter(rows, ["a"], new Set(["away"])), ["away", "b"]);
    assert.deepEqual(skillsOffAfter(rows, ["a", "b"], new Set(["a"])), []);
  });

  it("reads the saved names strictly", () => {
    assert.deepEqual([...parseSkillsOff(["a", 3, "Bad Name", "b"])], ["a", "b"]);
    assert.deepEqual([...parseSkillsOff("a")], []);
  });
});

describe("the user's own folder", () => {
  it("is .agents/skills in the home folder", () => {
    assert.equal(
      userSkillsFolder("win32", { USERPROFILE: "C:\\Users\\me" }),
      "C:\\Users\\me\\.agents\\skills",
    );
    assert.equal(userSkillsFolder("darwin", { HOME: "/Users/me" }), "/Users/me/.agents/skills");
    assert.equal(userSkillsFolder("linux", { HOME: "/home/me" }), "/home/me/.agents/skills");
    assert.equal(userSkillsFolder("linux", {}), undefined);
  });
});

describe("neutrality of what the model reads of skills", () => {
  it("names no profession and no organisation", () => {
    const FORBIDDEN =
      /cabinet|lawyer|attorney|avocat|legal|law firm|notary|doctor|medical|patient|client file|accountant|bank|company|firm|office|employee|assistant cabinet/i;
    const source = readText("src/skills.ts")
      .split("\n")
      .filter((line) => !/^\s*(\*|\/\/|\/\*\*)/.test(line) && !line.includes("SKILL_PANEL"))
      .join("\n");
    assert.equal(FORBIDDEN.test(source), false);
    assert.equal(FORBIDDEN.test(JSON.stringify(useSkillDefinition([]))), false);
  });
});
