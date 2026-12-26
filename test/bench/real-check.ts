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
 *
 * Lot M0 (D-136): the missions, tasks 50 to 54, are checked the same way and more closely: the
 * project as given misses every requirement, each wrong project misses the requirement it breaks,
 * and the project's stable tests pass on the given and the right projects (no regression).
 */
import * as path from "node:path";
import { parseArgs } from "node:util";
import { MISSION_TASKS, missionTask } from "./mission-list";
import { isMission, regressionsOf, type MissionWrong } from "./mission-tasks";
import { REAL_TASKS, realTask } from "./real-list";
import {
  REAL_FOLDER_PREFIX,
  missingProgram,
  writeRealProject,
  type Overlay,
  type RealTask,
  type WrongVersion,
} from "./real-tasks";

async function scoreOnce(
  task: RealTask,
  overlay: Overlay,
  answer: string,
): Promise<{
  passed: boolean;
  missed: string[];
  regressions?: number;
}> {
  const made = writeRealProject(task, overlay);
  try {
    const check = await task.score(made.folder, answer);
    const stable = isMission(task) ? task.stable : undefined;
    return {
      passed: check.passed,
      missed: check.missed,
      ...(stable === undefined ? {} : { regressions: regressionsOf(stable, made.folder) }),
    };
  } finally {
    made.remove();
  }
}

/**
 * Lot M0: what a mission's project must also show besides passing or failing: the given one misses
 * every requirement, a wrong one misses the requirement it breaks, and the given and right ones
 * keep the stable tests passing. `undefined` when all holds, else why not.
 */
function missionFault(
  task: RealTask,
  label: string,
  missed: readonly string[],
  regressions: number | undefined,
  breaks: string | undefined,
): string | undefined {
  if (!isMission(task)) {
    return undefined;
  }
  if (label === "as given") {
    const kept = task.requirements.filter((each) => !missed.includes(each.label));
    if (kept.length > 0) {
      return `the given project meets ${kept.map((each) => each.id).join(", ")}`;
    }
  }
  if (breaks !== undefined) {
    const broken = task.requirements.find((each) => each.id === breaks);
    if (broken === undefined || !missed.includes(broken.label)) {
      return `the wrong project does not miss ${breaks}`;
    }
  }
  if ((label === "as given" || label === "right") && (regressions ?? 0) > 0) {
    return `${regressions ?? 0} stable tests fail`;
  }
  return undefined;
}

/** The requirement a wrong project of a mission breaks, `undefined` for a real task's. */
function breaksOf(wrong: WrongVersion): string | undefined {
  return (wrong as WrongVersion & Partial<MissionWrong>).breaks;
}

/** A real task or a mission by its number, for `--write` and `--score`. */
function taskOf(text: string | undefined): RealTask {
  const task = realTask(Number(text)) ?? missionTask(Number(text));
  if (task === undefined) {
    throw new Error("--write and --score take the number of a real task, 38 to 45 or 50 to 54.");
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
  const tasks: readonly RealTask[] = [...REAL_TASKS, ...MISSION_TASKS];
  for (const task of tasks.filter((each) => wanted?.includes(each.number) ?? true)) {
    const missing = missingProgram(task);
    if (missing !== undefined) {
      process.stdout.write(`${JSON.stringify({ task: task.number, skipped: missing })}\n`);
      continue;
    }
    const cases: {
      label: string;
      overlay: Overlay;
      answer: string;
      expected: boolean;
      breaks?: string | undefined;
    }[] = [
      { label: "as given", overlay: {}, answer: "", expected: false },
      { label: "right", overlay: task.right, answer: task.rightAnswer ?? "", expected: true },
      ...task.wrong.map((each) => ({
        label: each.label,
        overlay: each.overlay,
        answer: each.answer ?? "",
        expected: false,
        ...(breaksOf(each) === undefined ? {} : { breaks: breaksOf(each) }),
      })),
    ];
    for (const each of cases) {
      const started = Date.now();
      const { passed, missed, regressions } = await scoreOnce(task, each.overlay, each.answer);
      const fault = missionFault(task, each.label, missed, regressions, each.breaks);
      const ok = passed === each.expected && fault === undefined;
      if (!ok) {
        wrongScores += 1;
      }
      const line = {
        task: task.number,
        project: each.label,
        passed,
        ok,
        missed,
        ...(regressions === undefined ? {} : { regressions }),
        ...(fault === undefined ? {} : { fault }),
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
