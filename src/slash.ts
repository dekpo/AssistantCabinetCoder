/**
 * Lot P7c (D-086): the commands typed with `/` at the start of a message. Five are built in; the
 * others are the project's own, in the places developers already use for coding agents: a skill
 * (`.agents/skills/<name>/SKILL.md`, `.claude/skills/<name>/SKILL.md`) or a command file
 * (`.claude/commands/<name>.md`).
 *
 * A command is a text, never a program: it goes before the user's message as that message's task,
 * and the mode, the role and every question to the user stay what they were. A command runs only
 * because the user typed its name. Pure: the file system is passed in, read through the workspace's
 * rules. The texts the model reads are neutral about who the user is (a guard test reads them).
 */
import { SLASH_DESCRIPTIONS } from "./messages";
import type { MentionRecord } from "./conversation";
import { cutAtLine } from "./memory";
import type { ViewMenuItem } from "./protocol";
import { readWorkspaceText, resolvePath, type WorkspaceFs } from "./workspace";

/** The built-in commands, in the order of the menu. */
export const BUILT_IN_COMMANDS = [
  "review",
  "commit-message",
  "fix-tests",
  "conflicts",
  "init",
] as const;
export type BuiltInCommand = (typeof BUILT_IN_COMMANDS)[number];

/** The most commands of a project that are looked at. */
export const MAX_PROJECT_COMMANDS = 100;
/** The longest description shown in the menu, in characters. */
const MAX_DESCRIPTION_CHARS = 160;

const NAME = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

/** A word that looks like a file's name or path: `AGENTS.md`, `src/cart.js`, `docs/`. */
const FILE_WORD = /[A-Za-z0-9_-]\.[A-Za-z][A-Za-z0-9]{0,9}\b|[A-Za-z0-9_.-]\/[A-Za-z0-9_.-]?/;
/** The verbs of a task that changes the project, whole words, any case. */
const CHANGE_VERBS =
  /\b(fix|fixes|correct|change|edit|modify|update|refactor|rename|implement|add|remove|delete|create|apply|migrate|replace|move|format|save)\b/i;

/**
 * Lot P7 (D-088): whether a project's command can be told to change no file. True only when its
 * task names no file and holds none of the verbs of a change: "write one line that says..." asks
 * for an answer, and a small model wrote that line into the file open in the editor (1 run of 12).
 */
export function asksNoChange(task: string): boolean {
  return !FILE_WORD.test(task) && !CHANGE_VERBS.test(task);
}

const TASKS: Readonly<Record<BuiltInCommand, string>> = {
  review: [
    "Review the changes of this project that are not committed yet. The words after the command, if any, narrow what to review.",
    "1. See what changed: run `git status --short`, then `git diff HEAD`, one file at a time when the diff is long. If no command can be run, say so and ask which files to review.",
    "2. Read the code around each change, and the uses of what changed, before you judge it.",
    "3. Report only real problems: a wrong behaviour, a case not handled, a risk for the data or the security, a change of behaviour without a test. For each one, give the file and the line, the case in which it goes wrong, and the correction in one sentence. The most serious first.",
    "If you find no problem, say so in one sentence. Give no compliment and no preference of style. Do not change any file.",
  ].join("\n"),
  "commit-message": [
    "Write the message of the next commit.",
    "1. Run `git diff --staged`. If it shows nothing, run `git diff` and say that nothing is staged yet. Run `git log --oneline -10` to follow the project's usual form.",
    "2. Give one message in a code block: a subject of at most 72 characters that says what the change does, then, only when the reason is not obvious, a blank line and a short body that gives it.",
    "Describe only what the diff shows. Name no tool and no author. Do not commit: the user does it.",
  ].join("\n"),
  "fix-tests": [
    "Make the project's failing tests pass. The words after the command, if any, name the tests or the command to use.",
    "1. Find how the project runs its tests (its package file, its README, its instructions) and run them.",
    "2. For each failure, read the test and the code it checks, and find the cause before you change anything.",
    "3. Correct the code, not the test. If a test itself is wrong, do not change it: say why and ask the user.",
    "4. Run the tests again. If the same test fails twice after a correction, stop and explain what you found.",
    "Say at the end how the last run ended, as its output gave it.",
  ].join("\n"),
  conflicts: [
    "Resolve the merge conflicts of this project.",
    "1. Find them: run `git diff --name-only --diff-filter=U`, or search the text `<<<<<<<` in the files.",
    "2. For each one, read the whole function or section around it and say in one sentence what each side wanted.",
    "3. Edit the file so that both intentions are kept. If the two sides contradict each other, do not choose: ask the user.",
    "4. Check that no line starting with `<<<<<<<`, `=======` or `>>>>>>>` is left.",
    "Do not finish the merge: tell the user which files are ready to be added.",
  ].join("\n"),
  init: [
    "Write the file AGENTS.md at the root of the project: the instructions a coding agent reads first. If it exists, correct it where the project has changed and keep what the user wrote.",
    "1. Look at the folders, the package or build files, the README, the tests and two or three typical source files.",
    "2. Write at most 60 lines: what the project is, the exact commands to build, test and check it, where things are, and the conventions the code really follows.",
    "Write only what you read in the files: no general advice, no guess.",
  ].join("\n"),
};

/** A command as the menu lists it and as a message starts it. */
export interface SlashCommand {
  name: string;
  description: string;
  /** The project's file that holds it, relative to its folder; absent for a built-in one. */
  path?: string;
}

/** The words that start a message: the command's name, then what follows it. */
export function slashOf(text: string): { name: string; rest: string } | undefined {
  const match = /^\/([A-Za-z0-9][A-Za-z0-9_-]{0,63})(?:\s+([\s\S]*))?$/.exec(text.trim());
  return match === null ? undefined : { name: match[1] ?? "", rest: (match[2] ?? "").trim() };
}

/** The start of a command's file: what stands between its two `---` lines, then its text. */
export function readFrontMatter(text: string): { fields: Map<string, string>; body: string } {
  const fields = new Map<string, string>();
  // `trim` takes off the mark some editors write at the start of a file.
  const lines = text.split(/\r?\n/);
  const end =
    lines[0]?.trim() === "---" ? lines.findIndex((l, i) => i > 0 && l.trim() === "---") : -1;
  if (end < 0) {
    return { fields, body: lines.join("\n").trim() };
  }
  let current: string | undefined;
  for (const line of lines.slice(1, end)) {
    const match = /^([A-Za-z][A-Za-z0-9_-]*):\s*(.*)$/.exec(line);
    if (match !== null) {
      current = (match[1] ?? "").toLowerCase();
      const value = (match[2] ?? "").trim();
      // `>` and `|` announce a text on the next lines.
      fields.set(current, /^[>|][+-]?$/.test(value) ? "" : value.replace(/^(["'])(.*)\1$/, "$2"));
    } else if (current !== undefined && /^\s+\S/.test(line)) {
      fields.set(current, `${fields.get(current) ?? ""} ${line.trim()}`.trim());
    }
  }
  return {
    fields,
    body: lines
      .slice(end + 1)
      .join("\n")
      .trim(),
  };
}

/** The places a project keeps its commands in, the first found wins for a name. */
const PLACES: readonly { folder: string; file(entry: string): string | undefined }[] = [
  { folder: ".agents/skills", file: (entry) => `${entry}/SKILL.md` },
  { folder: ".claude/skills", file: (entry) => `${entry}/SKILL.md` },
  {
    folder: ".claude/commands",
    file: (entry) => (entry.endsWith(".md") ? entry : undefined),
  },
];

interface ProjectCommand extends SlashCommand {
  path: string;
  body: string;
}

/** The project's own commands. Never throws: a file that cannot be read is not a command. */
async function projectCommands(
  fs: WorkspaceFs,
  roots: readonly string[],
): Promise<ProjectCommand[]> {
  const root = roots[0];
  const found = new Map<string, ProjectCommand>();
  if (root === undefined) {
    return [];
  }
  for (const place of PLACES) {
    let entries: string[];
    try {
      const folder = await resolvePath(fs, [root], place.folder);
      entries = (await fs.readDir(folder.absolute)).map((entry) => entry.name).sort();
    } catch {
      continue;
    }
    for (const entry of entries) {
      const file = place.file(entry);
      const name = entry.replace(/\.md$/, "");
      if (file === undefined || !NAME.test(name) || found.has(name)) {
        continue;
      }
      if (found.size >= MAX_PROJECT_COMMANDS) {
        return [...found.values()];
      }
      try {
        const target = await resolvePath(fs, [root], `${place.folder}/${file}`);
        const { fields, body } = readFrontMatter(
          (await readWorkspaceText(fs, target.absolute)).text,
        );
        if (body !== "" && fields.get("user-invocable") !== "false") {
          found.set(name, {
            name,
            description: (fields.get("description") ?? "").slice(0, MAX_DESCRIPTION_CHARS),
            path: target.display,
            body,
          });
        }
      } catch {
        // Not a file that can be read: not a command.
      }
    }
  }
  return [...found.values()];
}

/** Every command: the project's, then the built-in ones whose name the project does not use. */
async function allCommands(
  fs: WorkspaceFs | undefined,
  roots: readonly string[],
): Promise<(SlashCommand & { body: string })[]> {
  const own = fs === undefined ? [] : await projectCommands(fs, roots);
  const taken = new Set(own.map((command) => command.name));
  return [
    ...BUILT_IN_COMMANDS.filter((name) => !taken.has(name)).map((name) => ({
      name,
      description: SLASH_DESCRIPTIONS[name],
      body: TASKS[name],
    })),
    ...own,
  ];
}

/** The rows of the menu for what the user typed after `/`: the names that start with it first. */
export async function slashMenu(
  fs: WorkspaceFs | undefined,
  roots: readonly string[],
  query: string,
): Promise<ViewMenuItem[]> {
  const wanted = query.toLowerCase();
  const commands = (await allCommands(fs, roots)).filter((command) =>
    command.name.toLowerCase().includes(wanted),
  );
  const starts = (command: SlashCommand): number =>
    command.name.toLowerCase().startsWith(wanted) ? 0 : 1;
  return commands
    .sort((a, b) => starts(a) - starts(b))
    .map((command) => ({
      kind: "command",
      name: `/${command.name}`,
      dir:
        command.path === undefined
          ? command.description
          : [command.description, command.path].filter((part) => part !== "").join(" - "),
      insert: `/${command.name} `,
    }));
}

/**
 * The record that goes before a message that starts a command: its task, within `maxChars`;
 * `undefined` when the message starts none (a path, or a name that is no command).
 */
export async function slashRecord(
  text: string,
  fs: WorkspaceFs | undefined,
  roots: readonly string[],
  maxChars: number,
): Promise<MentionRecord | undefined> {
  const typed = slashOf(text);
  if (typed === undefined) {
    return undefined;
  }
  const command = (await allCommands(fs, roots)).find((each) => each.name === typed.name);
  if (command === undefined) {
    return undefined;
  }
  const bounded = cutAtLine(
    command.body.replaceAll("$ARGUMENTS", () => typed.rest),
    maxChars,
  );
  // Lot P7: told only where the task came from, a model took the command's file for the work to do
  // (coder-medium, 5 runs of 5): the task is asked now, and its file is kept out of the work.
  const origin =
    command.path === undefined
      ? ""
      : ` The task is written in the project's file ${command.path}, which is only its source: do not change it. The files the task names are relative to that file's folder.${
          asksNoChange(bounded.text)
            ? " This task names no file and asks for no change: change no file, not even the one open in the editor; your answer here is its result."
            : ""
        }`;
  return {
    label: `/${command.name}`,
    kind: "command",
    state: bounded.cut ? "excerpt" : "whole",
    header: `The user typed the command /${command.name}: carry out its task below now, as the request of this message. Unless the task names a file to change, give the result as your answer here.${origin} Its task:`,
    body: bounded.cut
      ? `${bounded.text}\n[The task continues beyond this point; the rest was left out to fit the window.]`
      : bounded.text,
  };
}
