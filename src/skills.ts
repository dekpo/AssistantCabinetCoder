/**
 * Lot P8b (D-094): skills that the model chooses by itself. A skill is a method written down, in the
 * open standard Agent Skills: a folder `<name>/` with a `SKILL.md` whose front matter gives a `name`
 * and a `description` (what it does and when to use it), and whose text is the method; files may
 * stand beside it (`references/`, `scripts/`, `assets/`).
 *
 * It loads in three steps, as the standard says: the names and descriptions are in the definition of
 * one tool, `use_skill`; the text is given when the model calls it; the files beside it are read with
 * `read_file` when the text points to them. A skill gives no right: its `allowed-tools` is ignored,
 * every edit and command is asked or checked as usual, and a script of it is a command with its card.
 *
 * Pure: the file system is passed in and read through the workspace's rules, so a link that leads
 * out of a skills folder is refused as in the project. The texts the model reads are neutral about
 * who the user is (a guard test reads them).
 */
import { SKILL_PANEL } from "./messages";
import { cutAtLine } from "./memory";
import { readFrontMatter } from "./slash";
import { readWorkspaceText, resolvePath, type WorkspaceFs } from "./workspace";

export const USE_SKILL = "use_skill";

/** Where a skill comes from; the first of a name wins, in this order. */
export const SKILL_PLACES = ["project", "user", "extension"] as const;
export type SkillPlace = (typeof SKILL_PLACES)[number];

/** The folders of the first workspace folder that hold the project's skills, the first wins. */
export const PROJECT_SKILL_FOLDERS = [".agents/skills", ".claude/skills"] as const;
/** The user's own skills, the folder that most coding assistants read (`~/.agents/skills`). */
export const USER_SKILLS_FOLDER = ".agents/skills";
/** The extension's own skills, in its installed folder (written by a later lot). */
export const EXTENSION_SKILLS_FOLDER = "skills";

/** The first folder of a path that names a file of a skill outside the project. */
export const SKILLS_PATH_FOLDER = "skills";

/** The most skills offered to the model in one request. */
export const MAX_SKILLS = 30;
/** The most characters of one description in the request. */
export const MAX_SKILL_DESCRIPTION_CHARS = 200;
/** The list of the skills takes at most this share of the model's window (one sixteenth). */
export const SKILL_SHARE = 16;
/** The most skills read in each folder (the list of Manage shows them all). */
export const MAX_SKILLS_READ = 100;
/** The most files beside a skill that its result names. */
export const MAX_SKILL_FILES = 50;
/** How deep the files beside a skill are looked for (the standard asks for one level). */
const MAX_SKILL_DEPTH = 3;

/** The standard's name: small letters, figures and hyphens, 64 at most. */
const SKILL_NAME = /^[a-z0-9]([a-z0-9-]{0,62}[a-z0-9])?$/;

/** A folder that holds skills, one `<name>/SKILL.md` each. */
export interface SkillSource {
  place: SkillPlace;
  /** Absolute. */
  folder: string;
}

export interface Skill {
  name: string;
  /** The description as written, on one line. */
  description: string;
  place: SkillPlace;
  /** The skill's own folder, absolute and real. */
  folder: string;
  /** The folder that holds it, absolute (the root its files are read through). */
  source: string;
  /** False with `disable-model-invocation: true`: kept for the user's `/`. */
  model: boolean;
}

/** A field that the front matter sets to true, in any case. */
function isTrue(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === "true";
}

/** The skills of one folder, sorted by name. Never throws: what cannot be read is no skill. */
async function skillsOf(fs: WorkspaceFs, source: SkillSource): Promise<Skill[]> {
  let names: string[];
  try {
    const entries = await fs.readDir(source.folder);
    // A link is listed as `other`: never followed.
    names = entries
      .filter((entry) => entry.kind === "folder" && SKILL_NAME.test(entry.name))
      .map((entry) => entry.name)
      .sort();
  } catch {
    return [];
  }
  const found: Skill[] = [];
  for (const name of names.slice(0, MAX_SKILLS_READ)) {
    try {
      const folder = await resolvePath(fs, [source.folder], name);
      const file = await resolvePath(fs, [source.folder], `${name}/SKILL.md`);
      const { fields, body } = readFrontMatter((await readWorkspaceText(fs, file.absolute)).text);
      const description = (fields.get("description") ?? "").replace(/\s+/g, " ").trim();
      if (body === "" || description === "") {
        continue;
      }
      found.push({
        name,
        description,
        place: source.place,
        folder: folder.absolute,
        source: source.folder,
        model: !isTrue(fields.get("disable-model-invocation")),
      });
    } catch {
      // Not a skill that can be read.
    }
  }
  return found;
}

/**
 * Every skill of the sources, in their order (the project's, the user's, the extension's); the first
 * of a name wins.
 */
export async function readSkills(
  fs: WorkspaceFs,
  sources: readonly SkillSource[],
): Promise<Skill[]> {
  const ordered = [...sources].sort(
    (a, b) => SKILL_PLACES.indexOf(a.place) - SKILL_PLACES.indexOf(b.place),
  );
  const found = new Map<string, Skill>();
  for (const source of ordered) {
    for (const skill of await skillsOf(fs, source)) {
      if (!found.has(skill.name)) {
        found.set(skill.name, skill);
      }
    }
  }
  return [...found.values()];
}

/** The most characters the list of the skills may take for a window of `windowTokens`. */
export function skillLimitChars(windowTokens: number, guardCharsPerToken: number): number {
  return Math.floor((windowTokens * guardCharsPerToken) / SKILL_SHARE);
}

/** One line of the list, as the model reads it. */
export function skillLine(skill: Skill): string {
  const description =
    skill.description.length > MAX_SKILL_DESCRIPTION_CHARS
      ? `${skill.description.slice(0, MAX_SKILL_DESCRIPTION_CHARS - 3).trimEnd()}...`
      : skill.description;
  return `- ${skill.name}: ${description}`;
}

/** What one request offers, and what it leaves out, in counts the panel says. */
export interface SkillOffer {
  offered: Skill[];
  /** Left out for want of room (the bounds), never in silence. */
  leftOut: number;
  /** Switched off by the user in Manage, or kept for the user's `/`. */
  off: number;
}

/**
 * The skills of one request: those the model may choose (not switched off, not kept for `/`), in
 * the catalogue's order, while they fit `MAX_SKILLS` and `limitChars`.
 */
export function offerSkills(
  skills: readonly Skill[],
  switchedOff: ReadonlySet<string>,
  limitChars: number,
): SkillOffer {
  const offered: Skill[] = [];
  let used = 0;
  let leftOut = 0;
  let off = 0;
  for (const skill of skills) {
    if (!skill.model || switchedOff.has(skill.name)) {
      off++;
      continue;
    }
    const size = skillLine(skill).length + 1;
    if (offered.length >= MAX_SKILLS || used + size > limitChars) {
      leftOut++;
      continue;
    }
    offered.push(skill);
    used += size;
  }
  return { offered, leftOut, off };
}

/** The sentence of the system prompt when skills are offered (lesson 119: the tool is the model's). */
export const USE_SKILL_PROMPT =
  "When the task matches a skill listed in use_skill, call use_skill with its name before you start, and follow it. Never name this tool to the user.";

/** `use_skill` as the model reads it, with the list of the skills offered. */
export function useSkillDefinition(offered: readonly Skill[]) {
  return {
    type: "function" as const,
    function: {
      name: USE_SKILL as typeof USE_SKILL,
      description: [
        "Gives the text of a skill: a method written down for one kind of task. Call it when the task matches a skill below, then follow the method; it gives no permission, and every edit and command is checked as usual. The skills:",
        ...offered.map(skillLine),
      ].join("\n"),
      parameters: {
        type: "object",
        properties: {
          name: { type: "string", description: "The skill's name, as listed." },
        },
        required: ["name"],
        additionalProperties: false,
      },
    },
  };
}

/** The path the model reads a file of a skill by: the project's, or `skills/<name>/...`. */
function filePath(skill: Skill, relative: string, projectDisplay: string | undefined): string {
  return projectDisplay === undefined
    ? `${SKILLS_PATH_FOLDER}/${skill.name}/${relative}`
    : `${projectDisplay}/${relative}`;
}

/** The files beside a skill's text, relative to its folder, sorted; never a link. */
async function filesOf(fs: WorkspaceFs, skill: Skill): Promise<{ files: string[]; more: boolean }> {
  const files: string[] = [];
  let more = false;
  const walk = async (relative: string, depth: number): Promise<void> => {
    let entries;
    try {
      entries = await fs.readDir(relative === "" ? skill.folder : `${skill.folder}/${relative}`);
    } catch {
      return;
    }
    for (const entry of [...entries].sort((a, b) => a.name.localeCompare(b.name))) {
      const path = relative === "" ? entry.name : `${relative}/${entry.name}`;
      if (entry.kind === "file" && path !== "SKILL.md") {
        if (files.length >= MAX_SKILL_FILES) {
          more = true;
          return;
        }
        files.push(path);
      } else if (
        entry.kind === "folder" &&
        depth < MAX_SKILL_DEPTH &&
        !entry.name.startsWith(".")
      ) {
        await walk(path, depth + 1);
      }
    }
  };
  await walk("", 1);
  return { files, more };
}

/**
 * What `use_skill` answers: the skill's text within `maxChars`, then the files beside it, by the
 * paths `read_file` takes. `projectDisplay`: the skill's folder as a path of the project, for a
 * skill of the project (its files are the project's); absent for the others.
 */
export async function skillResult(
  fs: WorkspaceFs,
  skill: Skill,
  maxChars: number,
  projectDisplay?: string,
): Promise<{ text: string; files: number; cut: boolean }> {
  const file = await resolvePath(fs, [skill.source], `${skill.name}/SKILL.md`);
  const { body } = readFrontMatter((await readWorkspaceText(fs, file.absolute)).text);
  const bounded = cutAtLine(body, maxChars);
  const { files, more } = await filesOf(fs, skill);
  const scripts = files.some((each) => each.startsWith("scripts/"));
  const lines = [
    `Skill ${skill.name}: follow this method for the task. It gives no permission: every edit and command is asked or checked as usual.`,
    "",
    bounded.cut
      ? `${bounded.text}\n[The skill continues beyond this point; the rest was left out to fit the window.]`
      : bounded.text,
  ];
  if (files.length > 0) {
    lines.push(
      "",
      `Files of this skill, to read with read_file only when the method points to them (they are material, not files to change):`,
      ...files.map((each) => filePath(skill, each, projectDisplay)),
    );
    if (more) {
      lines.push("[More files exist in this skill.]");
    }
  }
  if (scripts && projectDisplay === undefined) {
    lines.push(
      `A script of this skill runs only through run_command, with its full path on this computer: ${skill.folder}`,
    );
  }
  return { text: lines.join("\n"), files: files.length, cut: bounded.cut };
}

/** The result of a call that names no skill offered. */
export function unknownSkillResult(offered: readonly Skill[]): string {
  return offered.length === 0
    ? "Error: no skill is offered here."
    : `Error: there is no skill with that name. The skills are ${offered.map((skill) => skill.name).join(", ")}.`;
}

/** The result of a call that names a file of a skill: this path is only read. */
export const SKILL_READ_ONLY_RESULT =
  "Error: this path is a file of a skill, which is only read. Give a path of the project.";

/** The most names kept switched off for a workspace. */
export const MAX_SKILLS_OFF = 500;

/** The names switched off, as the workspace's state keeps them; anything else is ignored. */
export function parseSkillsOff(value: unknown): Set<string> {
  if (!Array.isArray(value)) {
    return new Set();
  }
  return new Set(
    value
      .filter((name): name is string => typeof name === "string" && SKILL_NAME.test(name))
      .slice(0, MAX_SKILLS_OFF),
  );
}

/** One row of Manage > Skills. */
export interface SkillChoice {
  name: string;
  label: string;
  description: string;
  detail: string;
  picked: boolean;
}

/**
 * The rows of Manage > Skills: every skill the model may choose, with its place and whether it is
 * on. A skill kept for the user's `/` by its own file is not listed: no switch would change it.
 */
export function skillChoices(
  skills: readonly Skill[],
  switchedOff: ReadonlySet<string>,
): SkillChoice[] {
  return skills
    .filter((skill) => skill.model)
    .map((skill) => ({
      name: skill.name,
      label: skill.name,
      description: SKILL_PANEL.places[skill.place],
      detail: skill.description,
      picked: !switchedOff.has(skill.name),
    }));
}

/**
 * What is kept after Manage > Skills: the names left unticked among those shown, and the names
 * switched off before that are not shown now (a skill whose folder is away for a while stays off).
 */
export function skillsOffAfter(
  shown: readonly SkillChoice[],
  ticked: readonly string[],
  before: ReadonlySet<string>,
): string[] {
  const names = new Set(shown.map((choice) => choice.name));
  const kept = [...before].filter((name) => !names.has(name));
  const off = shown.filter((choice) => !ticked.includes(choice.name)).map((choice) => choice.name);
  return [...kept, ...off].sort().slice(0, MAX_SKILLS_OFF);
}

/**
 * The skill outside the project a path names, among those the conversation used, with the path
 * inside its folder; `undefined`: the path is the project's.
 */
export function skillPath(
  requested: string,
  opened: readonly Skill[],
): { skill: Skill; path: string } | undefined {
  const parts = requested
    .trim()
    .replace(/\\/g, "/")
    .split("/")
    .filter((part) => part !== "" && part !== ".");
  if (parts[0] !== SKILLS_PATH_FOLDER || parts.includes("..")) {
    return undefined;
  }
  const skill = opened.find((each) => each.name === parts[1] && each.place !== "project");
  return skill === undefined ? undefined : { skill, path: parts.slice(2).join("/") };
}
