/**
 * The check of a real task's scorer (Lot P8c, D-095; Lot M0, D-136), shared by `real-check.ts`
 * (run by hand before a sitting) and by the bench itself for a folder of outside tasks (Lot L02,
 * D-146): the project as given is scored (it must fail: there is work to do), a right project must
 * pass, and each wrong one must fail. A mission is checked more closely: the given project misses
 * every requirement, a wrong one misses the requirement it breaks, and the given and right projects
 * keep the stable tests passing.
 *
 * The scorers run the same programs as the tasks (Python, Node, a headless browser), so this is
 * never part of `npm test` (lesson 123).
 */
import { isMission, regressionsOf, type MissionWrong } from "./mission-tasks";
import {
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

/** One line of a task's check: a project scored, and whether the score was the expected one. */
export interface CheckLine {
  task: number;
  project: string;
  passed: boolean;
  ok: boolean;
  missed: string[];
  regressions?: number;
  fault?: string;
  ms: number;
}

/** The result of a task's check: its lines, or why it was not run on this computer. */
export type TaskCheck = { skipped: string } | { lines: CheckLine[]; wrong: number };

/** Scores the given project, the right one and the wrong ones of a task. */
export async function checkTask(task: RealTask): Promise<TaskCheck> {
  const missing = missingProgram(task);
  if (missing !== undefined) {
    return { skipped: missing };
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
  const lines: CheckLine[] = [];
  let wrong = 0;
  for (const each of cases) {
    const started = Date.now();
    const { passed, missed, regressions } = await scoreOnce(task, each.overlay, each.answer);
    const fault = missionFault(task, each.label, missed, regressions, each.breaks);
    const ok = passed === each.expected && fault === undefined;
    if (!ok) {
      wrong += 1;
    }
    lines.push({
      task: task.number,
      project: each.label,
      passed,
      ok,
      missed,
      ...(regressions === undefined ? {} : { regressions }),
      ...(fault === undefined ? {} : { fault }),
      ms: Date.now() - started,
    });
  }
  return { lines, wrong };
}
