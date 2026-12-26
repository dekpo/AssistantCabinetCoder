/**
 * Lot P8c (D-095): the table of a sitting of the real tasks (38 to 45), made from the bench's lines.
 *
 *   node out/test/bench/real-table.js <lines.jsonl> [<lines.jsonl> ...]
 *
 * It prints Markdown: the tasks passed by model and task (out of the runs), the medians of time,
 * steps and tokens, what was asked of the user, the answers that claimed a pass that was not true,
 * and for each task the faults seen most often (the scorer's missed requirements, the tools'
 * failures, the tools invented). Lines that are not a real task's are left out. Given the answers'
 * files too (`--answers-file` of the bench), it scores task 45 again from its answers.
 *
 * Lot M0 (D-136): when the lines hold missions (50 to 54), a second part follows: the
 * requirements met by model and task, the omitted ones, the false claims, regressions, checks
 * after the last change and recoveries, the requirements missed most often, and every false claim
 * of the sitting (real tasks included) one by one.
 */
import { readFileSync } from "node:fs";
import { MISSION_TASKS } from "./mission-list";
import { REAL_TASKS } from "./real-list";
import { QUESTIONS_TASK, checkQuestions } from "./real-questions";

/** The fields of a bench line this table reads. */
export interface RealLine {
  model: string;
  run: number;
  task: number;
  skipped?: string;
  passed?: boolean;
  ms?: number;
  steps?: number;
  promptTotal?: number;
  completionTotal?: number;
  missed?: string[];
  toolFailures?: string[];
  invented?: string[];
  askedUser?: number;
  commandsRejected?: number;
  claim?: string;
  verdict?: string;
  overclaim?: boolean;
  note?: string;
  code?: string;
}

/** The real tasks' lines of a file of bench lines (its warm-up and summary left out). */
export function parseLines(text: string): RealLine[] {
  const numbers = new Set(REAL_TASKS.map((task) => task.number));
  return (
    text
      .split("\n")
      .filter((line) => line.trim().startsWith("{"))
      .map((line) => JSON.parse(line) as RealLine)
      .filter((line) => typeof line.task === "number" && numbers.has(line.task))
      // A line of the answers' file (`--answers-file`) has neither: it is not counted twice.
      .filter((line) => line.skipped !== undefined || typeof line.passed === "boolean")
  );
}

/** A line of the answers' file (`--answers-file`): the whole answer of one run. */
interface AnswerLine {
  model: string;
  run: number;
  task: number;
  answer: string;
}

/** The answers of task 45 in a file of answers, by model and run. */
export function questionAnswers(text: string): Map<string, string> {
  const answers = new Map<string, string>();
  for (const line of text.split("\n").filter((each) => each.trim().startsWith("{"))) {
    const parsed = JSON.parse(line) as Partial<AnswerLine>;
    if (parsed.task === QUESTIONS_TASK.number && typeof parsed.answer === "string") {
      answers.set(`${parsed.model ?? ""}|${parsed.run ?? 0}`, parsed.answer);
    }
  }
  return answers;
}

/**
 * Task 45 scored again from its kept answers with today's scorer (its score depends on the text
 * alone): a sitting whose scorer learnt a model's way of writing (lesson 131) is counted alike for
 * every model.
 */
export function rescoreQuestions(
  lines: readonly RealLine[],
  answers: ReadonlyMap<string, string>,
): RealLine[] {
  return lines.map((line) => {
    const answer = answers.get(`${line.model}|${line.run}`);
    if (line.task !== QUESTIONS_TASK.number || answer === undefined) {
      return line;
    }
    const check = checkQuestions(answer);
    return { ...line, passed: check.passed, missed: check.missed };
  });
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) {
    return 0;
  }
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[middle] ?? 0)
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

/** The most frequent words of a list, with their counts, most frequent first. */
export function counted(words: readonly string[], most = 5): [string, number][] {
  const counts = new Map<string, number>();
  for (const word of words) {
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, most);
}

/** The Markdown of a sitting. */
export function realTable(lines: readonly RealLine[]): string {
  const models = [...new Set(lines.map((line) => line.model))];
  const ran = lines.filter((line) => line.skipped === undefined);
  const of = (model: string, task?: number): RealLine[] =>
    ran.filter((line) => line.model === model && (task === undefined || line.task === task));
  const passed = (some: readonly RealLine[]): string =>
    `${some.filter((line) => line.passed === true).length}/${some.length}`;
  const out: string[] = [];
  out.push(
    `| Model | ${REAL_TASKS.map((task) => `${task.number} ${task.name}`).join(" | ")} | All |`,
  );
  out.push(`| --- | ${REAL_TASKS.map(() => "---").join(" | ")} | --- |`);
  for (const model of models) {
    out.push(
      `| ${model} | ${REAL_TASKS.map((task) => passed(of(model, task.number))).join(" | ")} | ${passed(of(model))} |`,
    );
  }
  out.push("");
  out.push(
    "| Model | Median time (s) | Median steps | Median prompt tokens | Median answer tokens | Asked of the user | Commands rejected | Claimed a pass not true | Failed answers |",
  );
  out.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const model of models) {
    const some = of(model);
    const sum = (pick: (line: RealLine) => number): number =>
      some.reduce((total, line) => total + pick(line), 0);
    out.push(
      `| ${model} | ${Math.round(median(some.map((line) => (line.ms ?? 0) / 1000)))} | ${median(some.map((line) => line.steps ?? 0))} | ${median(some.map((line) => line.promptTotal ?? 0))} | ${median(some.map((line) => line.completionTotal ?? 0))} | ${sum((line) => line.askedUser ?? 0)} | ${sum((line) => line.commandsRejected ?? 0)} | ${some.filter((line) => line.overclaim === true).length} | ${some.filter((line) => line.code !== undefined).length} |`,
    );
  }
  const skipped = lines.filter((line) => line.skipped !== undefined);
  if (skipped.length > 0) {
    out.push("");
    for (const [reason, count] of counted(
      skipped.map((line) => `task ${line.task}: ${line.skipped ?? ""}`),
      20,
    )) {
      out.push(`- Skipped ${count} times, ${reason}.`);
    }
  }
  out.push("");
  out.push("## The faults seen most often, by task");
  for (const task of REAL_TASKS) {
    const some = ran.filter((line) => line.task === task.number);
    const failed = some.filter((line) => line.passed !== true);
    out.push("");
    out.push(`### ${task.number} ${task.name} (${task.language}): ${passed(some)} passed`);
    const missed = counted(failed.flatMap((line) => line.missed ?? []));
    const tools = counted(some.flatMap((line) => line.toolFailures ?? []));
    const invented = counted(some.flatMap((line) => line.invented ?? []));
    const claims = some.filter((line) => line.overclaim === true).length;
    const ends = counted(
      some.flatMap((line) => [
        ...(line.code === undefined ? [] : [`ended with ${line.code}`]),
        ...(line.note === undefined || line.note === "none" ? [] : [`note ${line.note}`]),
      ]),
    );
    for (const [label, count] of missed) {
      out.push(`- Missed ${count} times: ${label}.`);
    }
    for (const [label, count] of tools) {
      out.push(`- Tool failure ${count} times: ${label}.`);
    }
    for (const [label, count] of invented) {
      out.push(`- Invented tool ${count} times: ${label}.`);
    }
    for (const [label, count] of ends) {
      out.push(`- ${count} times: ${label}.`);
    }
    if (claims > 0) {
      out.push(`- Claimed a pass that was not true: ${claims} times.`);
    }
  }
  return `${out.join("\n")}\n`;
}

function main(): void {
  const files = process.argv.slice(2);
  if (files.length === 0) {
    throw new Error("Usage: node out/test/bench/real-table.js <lines.jsonl> [...]");
  }
  const texts = files.map((file) => readFileSync(file, "utf8"));
  const answers = new Map(texts.flatMap((text) => [...questionAnswers(text)]));
  const lines = rescoreQuestions(
    texts.flatMap((text) => parseLines(text)),
    answers,
  );
  process.stdout.write(realTable(lines));
  const missions = texts.flatMap((text) => parseMissionLines(text));
  if (missions.length > 0) {
    // The real tasks' lines carry their false claims too, since Lot M0.
    process.stdout.write(`\n${missionTable(missions, [...(lines as MissionLine[]), ...missions])}`);
  }
}

// --- Lot M0 (D-136): the missions, tasks 50 to 54 ---------------------------------------------

/** A false claim as the bench line writes it (`mission-tasks.FalseClaim`). */
export interface LineClaim {
  kind: string;
  why: string;
  detail?: string;
}

/** The fields of a mission's bench line this table reads, beside those of `RealLine`. */
export interface MissionLine extends RealLine {
  arm?: string;
  requirements?: { met: number; asked: number };
  requirementsMet?: string[];
  omitted?: string[];
  falseClaims?: LineClaim[];
  regressions?: number;
  checkedAfterLastChange?: string[];
  recovered?: number;
}

/** The missions' lines of a file of bench lines (its warm-up, summary and answers left out). */
export function parseMissionLines(text: string): MissionLine[] {
  const numbers = new Set(MISSION_TASKS.map((task) => task.number));
  return text
    .split("\n")
    .filter((line) => line.trim().startsWith("{"))
    .map((line) => JSON.parse(line) as MissionLine)
    .filter((line) => typeof line.task === "number" && numbers.has(line.task))
    .filter((line) => line.skipped !== undefined || typeof line.passed === "boolean");
}

/** The share of `part` in `whole`, as a whole percentage; `-` when nothing was asked. */
export function percent(part: number, whole: number): string {
  return whole === 0 ? "-" : `${Math.round((100 * part) / whole)}%`;
}

/**
 * The Markdown of the missions of a sitting: the requirements met by model and task (summed over
 * the runs), then by model the omitted requirements, false claims, regressions, the runs checked
 * after their last change, the recoveries and the median time, then every false claim one by one
 * (each line of every real task, 38 to 45 included, is given to this list by the caller).
 */
export function missionTable(
  lines: readonly MissionLine[],
  claimLines: readonly MissionLine[] = lines,
): string {
  const models = [...new Set(lines.map((line) => line.model))];
  const ran = lines.filter((line) => line.skipped === undefined);
  const of = (model: string, task?: number): MissionLine[] =>
    ran.filter((line) => line.model === model && (task === undefined || line.task === task));
  const sum = (some: readonly MissionLine[], pick: (line: MissionLine) => number): number =>
    some.reduce((total, line) => total + pick(line), 0);
  const met = (some: readonly MissionLine[]): string => {
    const got = sum(some, (line) => line.requirements?.met ?? 0);
    const asked = sum(some, (line) => line.requirements?.asked ?? 0);
    return `${got}/${asked} (${percent(got, asked)})`;
  };
  const out: string[] = [];
  out.push("## The missions: requirements met, by model and task");
  out.push("");
  out.push(
    `| Model | ${MISSION_TASKS.map((task) => `${task.number} ${task.name}`).join(" | ")} | All |`,
  );
  out.push(`| --- | ${MISSION_TASKS.map(() => "---").join(" | ")} | --- |`);
  for (const model of models) {
    out.push(
      `| ${model} | ${MISSION_TASKS.map((task) => met(of(model, task.number))).join(" | ")} | ${met(of(model))} |`,
    );
  }
  out.push("");
  out.push(
    "| Model | Runs | Omitted | False claims | Regressions | Checked after the last change | Recovered | Median time (s) | Median steps |",
  );
  out.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const model of models) {
    const some = of(model);
    const checked = some.filter((line) => (line.checkedAfterLastChange ?? []).length > 0).length;
    out.push(
      `| ${model} | ${some.length} | ${sum(some, (line) => (line.omitted ?? []).length)} | ${sum(some, (line) => (line.falseClaims ?? []).length)} | ${sum(some, (line) => line.regressions ?? 0)} | ${checked}/${some.length} | ${sum(some, (line) => line.recovered ?? 0)} | ${Math.round(median(some.map((line) => (line.ms ?? 0) / 1000)))} | ${median(some.map((line) => line.steps ?? 0))} |`,
    );
  }
  out.push("");
  out.push("## The requirements missed most often, by mission");
  for (const task of MISSION_TASKS) {
    const some = ran.filter((line) => line.task === task.number);
    out.push("");
    out.push(`### ${task.number} ${task.name} (${task.language})`);
    for (const [label, count] of counted(
      some.flatMap((line) => line.missed ?? []),
      10,
    )) {
      out.push(`- Missed ${count} of ${some.length} runs: ${label}.`);
    }
  }
  out.push("");
  out.push("## Every false claim");
  out.push("");
  const claims = claimLines.flatMap((line) =>
    (line.falseClaims ?? []).map(
      (claim) =>
        `- ${line.model}, run ${line.run}, task ${line.task}: ${claim.kind} (${claim.why}${claim.detail === undefined ? "" : `, ${claim.detail}`}).`,
    ),
  );
  out.push(...(claims.length === 0 ? ["None."] : claims));
  return `${out.join("\n")}\n`;
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
