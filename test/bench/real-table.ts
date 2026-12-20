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
 */
import { readFileSync } from "node:fs";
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
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
