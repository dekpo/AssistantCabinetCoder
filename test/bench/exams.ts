/**
 * Lot L02 (D-146): the exams, named. The 13 exam tasks of the bench (38 to 45, 50 to 54) and the
 * panel's questions (tasks 1 to 11, asked twice: the "22 panel questions") are what a model is
 * judged on; a model trained to imitate accepted runs must never have seen them (the Desktop's
 * plan, D-144, D-145 point 2). This file computes the list the workshop's dataset builder refuses,
 * and writes it to `test/bench/exams.json`; `test/exams.test.ts` fails when a task of the list
 * changes without the list (`node out/test/bench/exams.js --write` writes it again).
 *
 * The format and the hashes are written in `docs/BENCH-TASK-FORMAT.md` (section "The exam list").
 *
 *   node out/test/bench/exams.js --write        writes test/bench/exams.json
 *   node out/test/bench/exams.js                prints the list
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import { MISSION_TASKS } from "./mission-list";
import { isMission } from "./mission-tasks";
import { PANEL_QUESTIONS } from "./panel-questions";
import { REAL_TASKS } from "./real-list";
import type { RealTask } from "./real-tasks";

/** The version of the exam list's format. */
export const EXAMS_FORMAT = 1;

/** How many times each panel question is asked in a trial (11 questions, 22 points). */
export const PANEL_QUESTIONS_ASKED = 22;

/** The module of each exam task, from the repository's root. */
export const EXAM_SOURCES: Readonly<Record<number, string>> = {
  38: "test/bench/real-web.ts",
  39: "test/bench/real-api.ts",
  40: "test/bench/real-bug.ts",
  41: "test/bench/real-add-tests.ts",
  42: "test/bench/real-split.ts",
  43: "test/bench/real-security.ts",
  44: "test/bench/real-library.ts",
  45: "test/bench/real-questions.ts",
  50: "test/bench/mission-notes.ts",
  51: "test/bench/mission-auth.ts",
  52: "test/bench/mission-durations.ts",
  53: "test/bench/mission-form.ts",
  54: "test/bench/mission-warehouse.ts",
};

/** The projects' files shorter than this are too common (`package.json`...) to be a copy's mark. */
export const MIN_MARKED_FILE_CHARS = 400;

/** Where the list is kept, from the repository's root. */
export const EXAMS_FILE = "test/bench/exams.json";

/** One exam task, with what the dataset builder compares a training task to. */
export interface ExamTask {
  number: number;
  name: string;
  /** `textHash` of the request, as typed in the panel. */
  request: string;
  /** The task's module, and `fileHash` of its text: hidden tests and scorers live there. */
  source: string;
  source_hash: string;
  /** The project's files as the agent finds them, by path, with `fileHash` of each one's text. */
  files: Readonly<Record<string, string>>;
  /** For a mission: `textHash` of each requirement's label, in the order of the request. */
  requirements: readonly string[];
}

export interface ExamsFile {
  format: number;
  /** How `request`, `requirements` and the questions are hashed. */
  text_hash: string;
  /** How `source_hash` and `files` are hashed. */
  file_hash: string;
  tasks: readonly ExamTask[];
  questions: {
    /** The questions, 1 to 11; each is asked twice in a trial. */
    asked: number;
    texts: readonly { task: number; hash: string }[];
  };
}

/**
 * SHA-256, lower-case hexadecimal, of a text after Unicode NFC, lower-casing, trimming and
 * collapsing every run of white space to one space: a request retyped with another spacing or
 * case has the same hash.
 */
export function textHash(text: string): string {
  const plain = text.normalize("NFC").toLowerCase().trim().replace(/\s+/g, " ");
  return createHash("sha256").update(plain, "utf8").digest("hex");
}

/** SHA-256, lower-case hexadecimal, of a file's text with its line ends written `\n`. */
export function fileHash(text: string): string {
  return createHash("sha256").update(text.replace(/\r\n/g, "\n"), "utf8").digest("hex");
}

function examOf(task: RealTask, root: string): ExamTask {
  const source = EXAM_SOURCES[task.number];
  if (source === undefined) {
    throw new Error(`Task ${String(task.number)} has no module in EXAM_SOURCES.`);
  }
  return {
    number: task.number,
    name: task.name,
    request: textHash(task.request),
    source,
    source_hash: fileHash(readFileSync(path.join(root, ...source.split("/")), "utf8")),
    files: Object.fromEntries(
      Object.entries(task.project)
        .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
        .map(([name, text]) => [name, fileHash(text)]),
    ),
    requirements: isMission(task)
      ? task.requirements.map((requirement) => textHash(requirement.label))
      : [],
  };
}

/** The list, computed from the tasks as they are now. `root` is the repository's root. */
export function examList(root: string): ExamsFile {
  return {
    format: EXAMS_FORMAT,
    text_hash:
      "sha256 hex of the text in Unicode NFC, lower-cased, trimmed, every run of white space one space",
    file_hash: "sha256 hex of the file's text with its line ends written as LF",
    tasks: [...REAL_TASKS, ...MISSION_TASKS]
      .sort((left, right) => left.number - right.number)
      .map((task) => examOf(task, root)),
    questions: {
      asked: PANEL_QUESTIONS_ASKED,
      texts: PANEL_QUESTIONS.map((text, index) => ({ task: index + 1, hash: textHash(text) })),
    },
  };
}

/** The serialized list: two spaces, a final line end. */
export function examText(list: ExamsFile): string {
  return `${JSON.stringify(list, null, 2)}\n`;
}

/** The repository's root, from a compiled copy in `out/test/bench`. */
export function repositoryRoot(): string {
  return path.resolve(__dirname, "..", "..", "..");
}

/** The list kept in the repository, or `undefined` when it is not beside this copy. */
export function readExams(root: string = repositoryRoot()): ExamsFile | undefined {
  try {
    return JSON.parse(readFileSync(path.join(root, ...EXAMS_FILE.split("/")), "utf8")) as ExamsFile;
  } catch {
    return undefined;
  }
}

/**
 * Why a training task copies an exam, or `undefined`: its request is an exam's (or a panel
 * question), or one of its project's long files is the same text as an exam project's file.
 */
export function copyOfExam(
  exams: ExamsFile,
  request: string,
  project: Readonly<Record<string, string>>,
): string | undefined {
  const asked = textHash(request);
  const same = exams.tasks.find((task) => task.request === asked);
  if (same !== undefined) {
    return `its request is the request of exam task ${String(same.number)}`;
  }
  if (exams.questions.texts.some((question) => question.hash === asked)) {
    return "its request is one of the panel's questions";
  }
  const marks = new Map<string, number>();
  for (const task of exams.tasks) {
    for (const hash of Object.values(task.files)) {
      marks.set(hash, task.number);
    }
  }
  for (const [name, text] of Object.entries(project)) {
    const found = text.length < MIN_MARKED_FILE_CHARS ? undefined : marks.get(fileHash(text));
    if (found !== undefined) {
      return `its file ${name} is a file of exam task ${String(found)}`;
    }
  }
  return undefined;
}

if (require.main === module) {
  const root = repositoryRoot();
  const text = examText(examList(root));
  if (process.argv.includes("--write")) {
    writeFileSync(path.join(root, ...EXAMS_FILE.split("/")), text);
    process.stdout.write(`${EXAMS_FILE} written.\n`);
  } else {
    process.stdout.write(text);
  }
}
