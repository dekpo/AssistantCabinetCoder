/**
 * Lot P8c (D-095): the check of the real tasks' scorers, run by hand before a sitting (lesson 126):
 * for each task, the project as given is scored (it must fail: there is work to do), a right
 * project must pass, and each of three wrong ones must fail. It runs the same programs as the
 * scorers (Python, Node, a headless browser), so it is not part of `npm test` (lesson 123).
 *
 *   node out/test/bench/real-check.js [--tasks 38,39]
 *
 * It prints one line per project and ends with a non-zero code when a scorer was wrong.
 *
 * For a trial in the panel (lesson 106), it also writes a task's project and scores it afterwards:
 *
 *   node out/test/bench/real-check.js --write 40          (prints the project's folder)
 *   node out/test/bench/real-check.js --score 40 --folder <that folder>
 */
import * as path from "node:path";
import { parseArgs } from "node:util";
import { REAL_TASKS, realTask } from "./real-list";
import {
  REAL_FOLDER_PREFIX,
  missingProgram,
  writeRealProject,
  type Overlay,
  type RealTask,
} from "./real-tasks";

async function scoreOnce(
  task: RealTask,
  overlay: Overlay,
  answer: string,
): Promise<{
  passed: boolean;
  missed: string[];
}> {
  const made = writeRealProject(task, overlay);
  try {
    const check = await task.score(made.folder, answer);
    return { passed: check.passed, missed: check.missed };
  } finally {
    made.remove();
  }
}

/** A real task by its number, for `--write` and `--score`. */
function taskOf(text: string | undefined): RealTask {
  const task = realTask(Number(text));
  if (task === undefined) {
    throw new Error("--write and --score take the number of a real task, 38 to 45.");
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
    },
  });
  if (values.write !== undefined) {
    process.stdout.write(`${writeRealProject(taskOf(values.write)).folder}\n`);
    return;
  }
  if (values.score !== undefined) {
    const task = taskOf(values.score);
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
  for (const task of REAL_TASKS.filter((each) => wanted?.includes(each.number) ?? true)) {
    const missing = missingProgram(task);
    if (missing !== undefined) {
      process.stdout.write(`${JSON.stringify({ task: task.number, skipped: missing })}\n`);
      continue;
    }
    const cases: { label: string; overlay: Overlay; answer: string; expected: boolean }[] = [
      { label: "as given", overlay: {}, answer: "", expected: false },
      { label: "right", overlay: task.right, answer: task.rightAnswer ?? "", expected: true },
      ...task.wrong.map((each) => ({
        label: each.label,
        overlay: each.overlay,
        answer: each.answer ?? "",
        expected: false,
      })),
    ];
    for (const each of cases) {
      const started = Date.now();
      const { passed, missed } = await scoreOnce(task, each.overlay, each.answer);
      const ok = passed === each.expected;
      if (!ok) {
        wrongScores += 1;
      }
      const line = {
        task: task.number,
        project: each.label,
        passed,
        ok,
        missed,
        ms: Date.now() - started,
      };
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
