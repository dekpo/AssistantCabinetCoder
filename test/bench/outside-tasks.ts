/**
 * Lot L02 (D-146): tasks kept outside this repository (the training workshop's, in
 * `AssistantCabinetTraining`), run by the bench with `--tasks-dir <folder>`. A task is a folder of
 * plain files, in the format of `docs/BENCH-TASK-FORMAT.md` (version `TASK_FORMAT`): the project,
 * the request, the requirements, the hidden tests, a reference solution. Nothing here is code that
 * the task's author wrote: the scorer is this module's, driven by the files.
 *
 * The numbers of these tasks are 1000 and above, so that they can never be mistaken for the
 * bench's tasks 1 to 54. A task is refused when its folder does not follow the format, when its
 * request or a long file of its project copies an exam (`exams.ts`), and, by `real-check.js` and
 * by the bench before its first run, when its hidden tests do not fail on the project as given and
 * pass on its reference (`task-check.ts`).
 *
 * Pure but for the reading of the folder and the run of the hidden tests.
 */
import { lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import { copyOfExam, type ExamsFile } from "./exams";
import {
  missionCheck,
  type MissionRequirement,
  type MissionTask,
  type StableTests,
} from "./mission-tasks";
import {
  REAL_FOLDER_PREFIX,
  hiddenFacts,
  hiddenRun,
  readProjectFile,
  runIn,
  tapOutcomes,
  unittestOutcomes,
  type Files,
  type HiddenRun,
  type Overlay,
  type Program,
  type RealCheck,
  type RealLanguage,
} from "./real-tasks";

/** The version of the task folder's format (`docs/BENCH-TASK-FORMAT.md`). */
export const TASK_FORMAT = 1;

/** The numbers of the outside tasks. */
export const OUTSIDE_FIRST_NUMBER = 1000;
export const OUTSIDE_LAST_NUMBER = 999_999;

/** The limits of a task folder (a task is small: it fits a window of 32 768 tokens). */
export const MAX_TASK_FILES = 400;
export const MAX_TASK_FILE_BYTES = 512 * 1024;
export const MAX_REQUEST_CHARS = 20_000;
export const MAX_REQUIREMENTS = 30;
export const MAX_LABEL_CHARS = 300;
export const MAX_TESTS_PER_REQUIREMENT = 20;
export const MAX_WRONG_VERSIONS = 10;
export const MAX_TASK_FOLDERS = 5_000;

export const OUTSIDE_RUNNERS = ["unittest", "node-test"] as const;
export type OutsideRunner = (typeof OUTSIDE_RUNNERS)[number];

const LANGUAGES: Readonly<Record<string, RealLanguage>> = {
  python: "python",
  javascript: "javascript",
  typescript: "typescript",
};

/** The runner of a language's hidden tests, and the program it needs. */
function runnerOf(language: RealLanguage): { runner: OutsideRunner; needs: Program } {
  return language === "python"
    ? { runner: "unittest", needs: "python" }
    : { runner: "node-test", needs: "node" };
}

/** A path of a task folder: from its root, `/` between folders, no `..`, no drive, no leading `/`. */
const SAFE_PATH = /^(?!.*\.\.)(?![A-Za-z]:)(?!\/)[\w./@+ -]+$/;
const NAME_PATTERN = /^[a-z][a-z0-9-]{0,39}$/;
const ID_PATTERN = /^[A-Za-z][A-Za-z0-9_-]{0,15}$/;
/** The words of a stable test's command: checked ones, since the bench runs them. */
const ARGV_WORD = /^(?!.*\.\.)(?![A-Za-z]:)(?!\/)[\w./=:@+*-]+$/;

/** A task folder that does not follow the format: every fault found, in the order of the files. */
export class OutsideTaskError extends Error {
  constructor(readonly faults: readonly string[]) {
    super(faults.join("\n"));
    this.name = "OutsideTaskError";
  }
}

/** What `task.json` says, once read and checked. */
export interface TaskSpec {
  number: number;
  name: string;
  language: RealLanguage;
  request: string;
  /** The test files of `hidden/` that are run; the other files of `hidden/` are support. */
  entries: readonly string[];
  requirements: readonly SpecRequirement[];
  stable?: { files: string[]; argv: string[]; runner: "tap" | "unittest"; count: number };
  /** The files of the reference solution to take away, beside the ones of `right/`. */
  rightRemove: readonly string[];
  wrong: readonly SpecWrong[];
}

export interface SpecRequirement {
  id: string;
  label: string;
  /** The hidden tests that must pass: a test's name as its runner prints it. */
  tests: readonly string[];
  guard?: true;
  /** Files whose change shows the requirement was tried (for the line's `omitted`). */
  attempted?: readonly string[];
}

export interface SpecWrong {
  label: string;
  /** The folder of the faulty files, from the task's root. */
  dir: string;
  /** The requirement this faulty project breaks. */
  breaks: string;
  remove: readonly string[];
}

type Json = Record<string, unknown>;

function isRecord(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isText(value: unknown, max: number): value is string {
  return typeof value === "string" && value.trim() !== "" && value.length <= max;
}

function pathList(value: unknown, where: string, faults: string[]): string[] {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value) || value.length > MAX_TASK_FILES) {
    faults.push(`${where} must be a list of at most ${String(MAX_TASK_FILES)} paths.`);
    return [];
  }
  const kept: string[] = [];
  for (const item of value) {
    if (typeof item === "string" && SAFE_PATH.test(item)) {
      kept.push(item);
    } else {
      faults.push(`${where} holds a path that is not allowed.`);
    }
  }
  return kept;
}

function requirementOf(value: unknown, at: number, faults: string[]): SpecRequirement | undefined {
  const where = `requirements[${String(at)}]`;
  if (!isRecord(value)) {
    faults.push(`${where} must be an object.`);
    return undefined;
  }
  const { id, label, tests, guard } = value;
  if (typeof id !== "string" || !ID_PATTERN.test(id)) {
    faults.push(`${where}.id must be a short word (letters, digits, - and _).`);
    return undefined;
  }
  if (!isText(label, MAX_LABEL_CHARS)) {
    faults.push(`${where}.label must be a text of at most ${String(MAX_LABEL_CHARS)} characters.`);
    return undefined;
  }
  if (
    !Array.isArray(tests) ||
    tests.length === 0 ||
    tests.length > MAX_TESTS_PER_REQUIREMENT ||
    !tests.every((test) => isText(test, 200))
  ) {
    faults.push(
      `${where}.tests must name one hidden test or more (at most ${String(MAX_TESTS_PER_REQUIREMENT)}).`,
    );
    return undefined;
  }
  if (guard !== undefined && guard !== true) {
    faults.push(`${where}.guard can only be true.`);
    return undefined;
  }
  return {
    id,
    label,
    tests: tests as string[],
    ...(guard === true ? { guard: true as const } : {}),
    ...(value["attempted"] === undefined
      ? {}
      : { attempted: pathList(value["attempted"], `${where}.attempted`, faults) }),
  };
}

/**
 * Reads and checks a task's `task.json`. `folderName` is the folder's name, which must be the
 * task's `name`. Returns the spec, or every fault found.
 */
export function parseTaskSpec(
  value: unknown,
  folderName: string,
): { spec: TaskSpec } | { faults: string[] } {
  const faults: string[] = [];
  if (!isRecord(value)) {
    return { faults: ["task.json must be a JSON object."] };
  }
  if (value["format"] !== TASK_FORMAT) {
    faults.push(`task.json "format" must be ${String(TASK_FORMAT)}.`);
  }
  const { number, name, language, request } = value;
  if (
    typeof number !== "number" ||
    !Number.isSafeInteger(number) ||
    number < OUTSIDE_FIRST_NUMBER ||
    number > OUTSIDE_LAST_NUMBER
  ) {
    faults.push(
      `"number" must be a whole number from ${String(OUTSIDE_FIRST_NUMBER)} to ${String(OUTSIDE_LAST_NUMBER)}.`,
    );
  }
  if (typeof name !== "string" || !NAME_PATTERN.test(name)) {
    faults.push('"name" must be lower-case words joined by -, at most 40 characters.');
  } else if (name !== folderName) {
    faults.push(`"name" (${name}) must be the folder's name (${folderName}).`);
  }
  const languageOf = typeof language === "string" ? LANGUAGES[language] : undefined;
  if (languageOf === undefined) {
    faults.push('"language" must be python, javascript or typescript.');
  }
  if (!isText(request, MAX_REQUEST_CHARS)) {
    faults.push(`"request" must be a text of at most ${String(MAX_REQUEST_CHARS)} characters.`);
  }
  const hidden = value["hidden"];
  const entries: string[] = [];
  if (!isRecord(hidden)) {
    faults.push('"hidden" must be an object with "runner" and "entries".');
  } else {
    const wanted = languageOf === undefined ? undefined : runnerOf(languageOf).runner;
    if (hidden["runner"] !== wanted) {
      faults.push(`"hidden.runner" must be ${wanted ?? "the language's runner"}.`);
    }
    entries.push(...pathList(hidden["entries"], '"hidden.entries"', faults));
    if (languageOf === "python" && entries.some((entry) => entry.includes("/"))) {
      faults.push('"hidden.entries" of a python task are files directly in hidden/.');
    }
    if (entries.length === 0) {
      faults.push('"hidden.entries" must name one test file of hidden/ or more.');
    }
  }
  const requirements: SpecRequirement[] = [];
  const asked = value["requirements"];
  if (!Array.isArray(asked) || asked.length === 0 || asked.length > MAX_REQUIREMENTS) {
    faults.push(
      `"requirements" must hold one requirement or more (at most ${String(MAX_REQUIREMENTS)}).`,
    );
  } else {
    asked.forEach((each, at) => {
      const found = requirementOf(each, at, faults);
      if (found !== undefined) {
        requirements.push(found);
      }
    });
    const ids = requirements.map((each) => each.id);
    if (new Set(ids).size !== ids.length) {
      faults.push("Two requirements have the same id.");
    }
    if (requirements.length > 0 && requirements.every((each) => each.guard === true)) {
      faults.push("Not every requirement can be a guard.");
    }
  }
  let stable: TaskSpec["stable"];
  if (value["stable"] !== undefined) {
    const own = value["stable"];
    const argv = isRecord(own) ? own["argv"] : undefined;
    if (
      !isRecord(own) ||
      (own["runner"] !== "tap" && own["runner"] !== "unittest") ||
      typeof own["count"] !== "number" ||
      !Number.isSafeInteger(own["count"]) ||
      own["count"] < 1 ||
      !Array.isArray(argv) ||
      argv.length === 0 ||
      !argv.every((word) => typeof word === "string" && ARGV_WORD.test(word)) ||
      !["node", "npm", "python"].includes(String(argv[0]))
    ) {
      faults.push(
        '"stable" needs "files" (a list), "argv" (node, npm or python and checked words), "runner" (tap or unittest) and "count".',
      );
    } else {
      const files = pathList(own["files"], '"stable.files"', faults);
      if (files.length === 0) {
        faults.push('"stable.files" must name the project\'s own test files.');
      }
      stable = {
        files,
        argv: argv as string[],
        runner: own["runner"],
        count: own["count"],
      };
    }
  }
  const right = value["right"];
  const rightRemove = isRecord(right) ? pathList(right["remove"], '"right.remove"', faults) : [];
  const wrong: SpecWrong[] = [];
  if (value["wrong"] !== undefined) {
    const listed = value["wrong"];
    if (!Array.isArray(listed) || listed.length > MAX_WRONG_VERSIONS) {
      faults.push(
        `"wrong" must be a list of at most ${String(MAX_WRONG_VERSIONS)} faulty projects.`,
      );
    } else {
      listed.forEach((each, at) => {
        const where = `wrong[${String(at)}]`;
        if (
          !isRecord(each) ||
          !isText(each["label"], MAX_LABEL_CHARS) ||
          typeof each["dir"] !== "string" ||
          !SAFE_PATH.test(each["dir"]) ||
          !each["dir"].startsWith("wrong/") ||
          typeof each["breaks"] !== "string"
        ) {
          faults.push(`${where} needs a "label", a "dir" under wrong/ and the id it "breaks".`);
          return;
        }
        if (!requirements.some((requirement) => requirement.id === each["breaks"])) {
          faults.push(`${where} breaks a requirement that does not exist.`);
          return;
        }
        wrong.push({
          label: each["label"],
          dir: each["dir"],
          breaks: each["breaks"],
          remove: pathList(each["remove"], `${where}.remove`, faults),
        });
      });
    }
  }
  if (faults.length > 0 || languageOf === undefined) {
    return { faults };
  }
  return {
    spec: {
      number: number as number,
      name: name as string,
      language: languageOf,
      request: request as string,
      entries,
      requirements,
      ...(stable === undefined ? {} : { stable }),
      rightRemove,
      wrong,
    },
  };
}

/** The reading of a folder's files, as the bench needs them. */
export interface TaskFiles {
  /** The text of each file by its path from the folder, `/` between folders. */
  read(folder: string): Files;
}

/**
 * Every file below `folder` as text, by its path. A link, a file that is not UTF-8 text, a file of
 * more than `MAX_TASK_FILE_BYTES` and a tree of more than `MAX_TASK_FILES` files are faults.
 */
export function readTree(folder: string, faults: string[], label: string): Files {
  const found: Record<string, string> = {};
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const walk = (absolute: string, shown: string): void => {
    for (const entry of readdirSync(absolute, { withFileTypes: true }).sort((left, right) =>
      left.name < right.name ? -1 : 1,
    )) {
      const name = shown === "" ? entry.name : `${shown}/${entry.name}`;
      const child = path.join(absolute, entry.name);
      if (lstatSync(child).isSymbolicLink()) {
        faults.push(`${label}/${name} is a link: links are not followed.`);
      } else if (entry.isDirectory()) {
        walk(child, name);
      } else if (entry.isFile()) {
        if (!SAFE_PATH.test(name)) {
          faults.push(`${label}/${name} has a name that is not allowed.`);
        } else if (Object.keys(found).length >= MAX_TASK_FILES) {
          faults.push(`${label} holds more than ${String(MAX_TASK_FILES)} files.`);
          return;
        } else {
          const bytes = readFileSync(child);
          if (bytes.length > MAX_TASK_FILE_BYTES) {
            faults.push(`${label}/${name} is larger than ${String(MAX_TASK_FILE_BYTES)} bytes.`);
            continue;
          }
          try {
            found[name] = decoder.decode(bytes);
          } catch {
            faults.push(`${label}/${name} is not UTF-8 text.`);
          }
        }
      }
    }
  };
  walk(folder, "");
  return found;
}

// --- The hidden tests ---------------------------------------------------------------------------

/** Writes the task's hidden files beside the project (never inside it) and returns their folder. */
function writeHiddenFiles(folder: string, files: Files): string {
  const hidden = path.join(path.dirname(folder), "hidden");
  for (const [name, text] of Object.entries(files)) {
    const file = path.join(hidden, ...name.split("/"));
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
  return hidden;
}

/**
 * Runs the task's hidden tests on the project in `folder`, after the run only: each entry file in
 * turn, their outcomes together (a test name must be unique across the entries).
 */
export function runHidden(
  folder: string,
  runner: OutsideRunner,
  entries: readonly string[],
  files: Files,
): HiddenRun {
  if (!path.basename(path.dirname(folder)).startsWith(REAL_FOLDER_PREFIX)) {
    throw new Error("Only a project written by this bench is run.");
  }
  const hidden = writeHiddenFiles(folder, files);
  const outcomes = new Map<string, boolean>();
  let failure: string | undefined;
  for (const entry of entries) {
    const found =
      runner === "unittest"
        ? runIn(folder, [
            "python",
            "-c",
            "import sys, os, unittest; sys.path.insert(0, os.getcwd()); " +
              "suite = unittest.defaultTestLoader.discover(sys.argv[1], pattern=sys.argv[2]); " +
              "unittest.TextTestRunner(verbosity=2).run(suite)",
            hidden,
            path.posix.basename(entry),
          ])
        : runIn(folder, [
            "node",
            "--test",
            "--test-reporter=tap",
            path.join(hidden, ...entry.split("/")),
          ]);
    const read = hiddenRun(
      runner === "unittest" ? unittestOutcomes(found.output) : tapOutcomes(found.output),
      found.output,
    );
    for (const [name, passed] of read.outcomes) {
      outcomes.set(name, passed);
    }
    failure ??= read.failure;
  }
  return failure === undefined ? { outcomes } : { outcomes, failure };
}

// --- A task made of a folder ----------------------------------------------------------------------

/** An overlay of files with the ones to take away (`null`). */
function overlayOf(files: Files, remove: readonly string[]): Overlay {
  return { ...files, ...Object.fromEntries(remove.map((name) => [name, null])) };
}

/** Whether a requirement's files show it was tried: any one of them is not as given. */
function attemptedBy(given: Files, names: readonly string[]): (folder: string) => boolean {
  return (folder) => names.some((name) => readProjectFile(folder, name) !== given[name]);
}

/** The task a folder describes, built from what was read. */
export function taskFromFiles(
  spec: TaskSpec,
  trees: { project: Files; hidden: Files; right: Files; wrong: Readonly<Record<string, Files>> },
): MissionTask {
  const { runner, needs } = runnerOf(spec.language);
  const requirements: MissionRequirement[] = spec.requirements.map((each) => ({
    id: each.id,
    label: each.label,
    ...(each.guard === true ? { guard: true as const } : {}),
    ...(each.attempted === undefined || each.attempted.length === 0
      ? {}
      : { attempted: attemptedBy(trees.project, each.attempted) }),
  }));
  const stable: StableTests | undefined =
    spec.stable === undefined
      ? undefined
      : {
          files: Object.fromEntries(
            spec.stable.files.map((name) => [name, trees.project[name] ?? ""]),
          ),
          argv: spec.stable.argv,
          runner: spec.stable.runner,
          count: spec.stable.count,
        };
  return {
    number: spec.number,
    name: spec.name,
    language: spec.language,
    request: spec.request,
    project: trees.project,
    needs: [needs],
    // The scorer is this module's: it runs the hidden tests, then reads each requirement's own.
    score: (folder: string): Promise<RealCheck> => {
      const run = runHidden(folder, runner, spec.entries, trees.hidden);
      const results = Object.fromEntries(
        spec.requirements.map((each) => [
          each.id,
          each.tests.every((test) => run.outcomes.get(test) === true),
        ]),
      );
      return Promise.resolve(missionCheck(requirements, results, hiddenFacts(run)));
    },
    right: overlayOf(trees.right, spec.rightRemove),
    wrong: spec.wrong.map((each) => ({
      label: each.label,
      overlay: overlayOf(trees.wrong[each.dir] ?? {}, each.remove),
      breaks: each.breaks,
    })),
    requirements,
    ...(stable === undefined ? {} : { stable }),
  };
}

/** The faults a task's files show beside `task.json`'s own, found when the folders are read. */
function faultsOf(
  spec: TaskSpec,
  trees: { project: Files; hidden: Files; right: Files },
): string[] {
  const faults: string[] = [];
  if (Object.keys(trees.project).length === 0) {
    faults.push("project/ holds no file.");
  }
  for (const entry of spec.entries) {
    if (trees.hidden[entry] === undefined) {
      faults.push(`hidden/${entry} (a test file) is missing.`);
    }
    if (trees.project[entry] !== undefined) {
      faults.push(`${entry} is in project/ too: the hidden tests are never in the project.`);
    }
  }
  if (Object.keys(trees.right).length === 0 && spec.rightRemove.length === 0) {
    faults.push("right/ holds no file: a task needs its reference solution.");
  }
  for (const name of spec.rightRemove) {
    if (trees.project[name] === undefined) {
      faults.push(`right.remove names ${name}, which is not in project/.`);
    }
  }
  for (const name of spec.stable?.files ?? []) {
    if (trees.project[name] === undefined) {
      faults.push(`stable.files names ${name}, which is not in project/.`);
    }
  }
  for (const each of spec.requirements) {
    if (
      each.attempted?.some(
        (name) => trees.project[name] === undefined && trees.right[name] === undefined,
      )
    ) {
      faults.push(`${each.id}.attempted names a file that neither project/ nor right/ holds.`);
    }
  }
  return faults;
}

/** One task folder, read and checked; the faults are prefixed with the task's folder name. */
export function loadOutsideTask(
  folder: string,
  exams?: ExamsFile,
): { task: MissionTask } | { faults: string[] } {
  const name = path.basename(folder);
  let written: unknown;
  try {
    written = JSON.parse(readFileSync(path.join(folder, "task.json"), "utf8"));
  } catch {
    return { faults: [`${name}: task.json is missing or is not JSON.`] };
  }
  const parsed = parseTaskSpec(written, name);
  if ("faults" in parsed) {
    return { faults: parsed.faults.map((fault) => `${name}: ${fault}`) };
  }
  const faults: string[] = [];
  const spec = parsed.spec;
  const tree = (part: string, required: boolean): Files => {
    try {
      return readTree(path.join(folder, part), faults, `${name}/${part}`);
    } catch {
      // A folder that only removes files may be absent (a git folder holds no empty one).
      if (required) {
        faults.push(`${name}: the folder ${part}/ is missing.`);
      }
      return {};
    }
  };
  const trees = {
    project: tree("project", true),
    hidden: tree("hidden", true),
    right: tree("right", false),
    wrong: Object.fromEntries(spec.wrong.map((each) => [each.dir, tree(each.dir, false)])),
  };
  faults.push(...faultsOf(spec, trees).map((fault) => `${name}: ${fault}`));
  if (exams !== undefined) {
    const copied = copyOfExam(exams, spec.request, trees.project);
    if (copied !== undefined) {
      faults.push(`${name}: refused, ${copied}.`);
    }
  }
  return faults.length > 0 ? { faults } : { task: taskFromFiles(spec, trees) };
}

/**
 * The tasks of a folder, one subfolder each, in the order of their numbers. Every fault of every
 * task is collected into one `OutsideTaskError`: a folder is run whole or not at all.
 */
export function loadOutsideTasks(folder: string, exams?: ExamsFile): MissionTask[] {
  let names: string[];
  try {
    names = readdirSync(folder, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
      .map((entry) => entry.name)
      .sort();
  } catch {
    throw new OutsideTaskError([`${folder} cannot be read.`]);
  }
  if (names.length > MAX_TASK_FOLDERS) {
    throw new OutsideTaskError([`${folder} holds more than ${String(MAX_TASK_FOLDERS)} tasks.`]);
  }
  const tasks: MissionTask[] = [];
  const faults: string[] = [];
  for (const name of names) {
    const loaded = loadOutsideTask(path.join(folder, name), exams);
    if ("task" in loaded) {
      tasks.push(loaded.task);
    } else {
      faults.push(...loaded.faults);
    }
  }
  const numbers = tasks.map((task) => task.number);
  for (const number of new Set(numbers.filter((each, at) => numbers.indexOf(each) !== at))) {
    faults.push(`Two tasks have the number ${String(number)}.`);
  }
  if (tasks.length === 0 && faults.length === 0) {
    faults.push(`${folder} holds no task.`);
  }
  if (faults.length > 0) {
    throw new OutsideTaskError(faults);
  }
  return tasks.sort((left, right) => left.number - right.number);
}

/** Whether a bench number is an outside task's. */
export function isOutsideNumber(number: number): boolean {
  return (
    Number.isSafeInteger(number) && number >= OUTSIDE_FIRST_NUMBER && number <= OUTSIDE_LAST_NUMBER
  );
}
