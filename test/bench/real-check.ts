/**
 * Lot P8c (D-095): the check of the real tasks' scorers, run by hand before a sitting (lesson 126):
 * for each task, the project as given is scored (it must fail: there is work to do), a right
 * project must pass, and each of three wrong ones must fail. It runs the same programs as the
 * scorers (Python, Node, a headless browser), so it is not part of `npm test` (lesson 123).
 *
 *   node out/test/bench/real-check.js [--tasks 38,39] [--tasks-dir <folder>]
 *
 * Lot L02 (D-146): `--tasks-dir` adds the tasks of a folder kept outside the repository (format of
 * `docs/BENCH-TASK-FORMAT.md`, numbers from 1000); with no `--tasks`, only those are checked. A
 * folder that does not follow the format is refused whole; a task whose hidden tests do not fail on
 * the given project and pass on its reference is a scorer scored wrong (non-zero code).
 *
 * It prints one line per project and ends with a non-zero code when a scorer was wrong.
 *
 * For a trial in the panel (lesson 106), it also writes a task's project and scores it afterwards:
 *
 *   node out/test/bench/real-check.js --write 40          (prints the project's folder)
 *   node out/test/bench/real-check.js --score 40 --folder <that folder>
 *
 * Lot M0 (D-136): the missions, tasks 50 to 54, are checked the same way and more closely: the
 * project as given misses every requirement, each wrong project misses the requirement it breaks,
 * and the project's stable tests pass on the given and the right projects (no regression).
 */
import * as path from "node:path";
import { parseArgs } from "node:util";
import { readExams } from "./exams";
import { MISSION_TASKS, missionTask } from "./mission-list";
import { OutsideTaskError, loadOutsideTasks } from "./outside-tasks";
import { REAL_TASKS, realTask } from "./real-list";
import { REAL_FOLDER_PREFIX, writeRealProject, type RealTask } from "./real-tasks";
import { checkTask } from "./task-check";

/** A real task or a mission by its number, for `--write` and `--score`. */
function taskOf(text: string | undefined, outside: readonly RealTask[]): RealTask {
  const task =
    realTask(Number(text)) ??
    missionTask(Number(text)) ??
    outside.find((each) => each.number === Number(text));
  if (task === undefined) {
    throw new Error(
      "--write and --score take the number of a real task, 38 to 45, 50 to 54, or one of --tasks-dir.",
    );
  }
  return task;
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      tasks: { type: "string" },
      write: { type: "string" },
      score: { type: "string" },
      folder: { type: "string" },
      "tasks-dir": { type: "string" },
    },
  });
  // Lot L02 (D-146): the tasks of an outside folder. A folder that does not follow the format is
  // refused whole, with every fault; with no `--tasks`, only those tasks are checked.
  let outside: readonly RealTask[] = [];
  if (values["tasks-dir"] !== undefined) {
    try {
      outside = loadOutsideTasks(path.resolve(values["tasks-dir"]), readExams());
    } catch (error) {
      if (error instanceof OutsideTaskError) {
        process.stderr.write(`${error.faults.join("\n")}\nThe folder is refused.\n`);
        process.exitCode = 1;
        return;
      }
      throw error;
    }
  }
  if (values.write !== undefined) {
    process.stdout.write(`${writeRealProject(taskOf(values.write, outside)).folder}\n`);
    return;
  }
  if (values.score !== undefined) {
    const task = taskOf(values.score, outside);
    const folder = path.resolve(values.folder ?? "");
    if (!path.basename(path.dirname(folder)).startsWith(REAL_FOLDER_PREFIX)) {
      throw new Error("--folder takes a folder that --write printed.");
    }
    const check = await task.score(folder, "");
    process.stdout.write(`${JSON.stringify({ task: task.number, ...check })}\n`);
    return;
  }
  const wanted = values.tasks?.split(",").map(Number);
  let wrongScores = 0;
  const tasks: readonly RealTask[] =
    outside.length > 0 && wanted === undefined
      ? outside
      : [...REAL_TASKS, ...MISSION_TASKS, ...outside];
  for (const task of tasks.filter((each) => wanted?.includes(each.number) ?? true)) {
    const checked = await checkTask(task);
    if ("skipped" in checked) {
      process.stdout.write(`${JSON.stringify({ task: task.number, skipped: checked.skipped })}\n`);
      continue;
    }
    wrongScores += checked.wrong;
    for (const line of checked.lines) {
      process.stdout.write(`${JSON.stringify(line)}\n`);
    }
  }
  if (wrongScores > 0) {
    process.stderr.write(`${wrongScores} projects were scored wrong.\n`);
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
  );
  process.exitCode = 1;
});
