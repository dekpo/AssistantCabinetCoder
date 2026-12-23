/**
 * Scores the bench's saved answers again with the current check (Lot P2m), so that every model of
 * the trials is judged by the same rules even when the check was refined during the sittings.
 * Never run by `npm test`.
 *
 *   node out/test/bench/rescore.js <base> [<base> ...]
 *
 * Each `<base>` names the two files the bench wrote for one model: `<base>.jsonl` (its standard
 * output: the warm-up, one line per task, the summary) and `<base>.answers.jsonl` (the whole
 * answers, `--answers-file`). It prints each model's summary as one JSON line, then a Markdown
 * table of the models. Lot P2d: a message of a conversation task is matched by its `message`, and
 * scored with the `check` its saved answer names (over the conversation's answers so far when
 * `whole`).
 */
import { readFileSync } from "node:fs";
import { toolDefinitionsFor } from "../../src/tools";
import {
  answerLanguage,
  callsWrittenAsText,
  checkAnswer,
  summarise,
  type ModelSummary,
  type TaskResult,
} from "./answer-check";

interface SavedAnswer {
  run: number;
  task: number;
  answer: string;
  /** Lot P2d: a message of a conversation task, the check it is scored with, and `whole`. */
  message?: number;
  check?: number;
  whole?: boolean;
}

function jsonLines(file: string): Record<string, unknown>[] {
  return readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line) as Record<string, unknown>);
}

function rescore(base: string): ModelSummary {
  const lines = jsonLines(`${base}.jsonl`);
  const answers = jsonLines(`${base}.answers.jsonl`) as unknown as SavedAnswer[];
  const warmup = lines.find((line) => line["warmup"] === true);
  const saved = lines.find((line) => "summary" in line)?.["summary"] as ModelSummary | undefined;
  const tasks = lines.filter((line) => typeof line["task"] === "number") as unknown as TaskResult[];
  // The superset of the tools: a call written as text is one whether or not it was offered.
  const tools = toolDefinitionsFor(true);
  const results = tasks.map((task) => {
    const same = (item: SavedAnswer): boolean => item.run === task.run && item.task === task.task;
    const saved = answers.find((item) => same(item) && item.message === task.message);
    const answer = saved?.answer ?? "";
    // Lot P2d: a list split by the step limit is scored over the conversation's answers so far.
    const scored =
      saved?.whole === true
        ? answers
            .filter((item) => same(item) && (item.message ?? 0) <= (task.message ?? 0))
            .map((item) => item.answer)
            .join("\n")
        : answer;
    return {
      ...task,
      ...checkAnswer(saved?.check ?? task.task, scored),
      language: answerLanguage(answer),
      textCalls: callsWrittenAsText(answer, tools),
    };
  });
  const model = tasks[0]?.model ?? saved?.model ?? base;
  const warmupMs = typeof warmup?.["ms"] === "number" ? warmup["ms"] : undefined;
  return summarise(model, results, saved?.window, warmupMs);
}

function row(summary: ModelSummary): string {
  const failures = summary.failures.map((item) => `${item.code}@t${item.task}s${item.step ?? "?"}`);
  const languages = Object.entries(summary.languages)
    .filter(([language]) => language !== "en")
    .map(([language, count]) => `${language} ${count}`);
  return [
    summary.model,
    `${summary.right}/${summary.partial}/${summary.wrong}`,
    summary.medianSteps,
    summary.medianSeconds,
    summary.warmupMs === undefined ? "-" : Math.round(summary.warmupMs / 100) / 10,
    `${summary.toolCalls - summary.invalidCalls}/${summary.invalidCalls}`,
    summary.textCalls,
    summary.invented,
    failures.join(", ") || "-",
    summary.stepLimits,
    summary.largestPromptTokens,
    summary.budgetHeld ? "yes" : "no",
    languages.join(", ") || "-",
  ].join(" | ");
}

const bases = process.argv.slice(2);
const summaries = bases.map((base) => rescore(base));
for (const summary of summaries) {
  process.stdout.write(`${JSON.stringify(summary)}\n`);
}
process.stdout.write(
  "\n| Model | Right/partial/wrong | Median steps | Median s | Warm-up s | Calls valid/invalid | As text | Invented | Failures | Step limits | Largest prompt | Budget held | Other languages |\n",
);
process.stdout.write(`| ${Array(13).fill("---").join(" | ")} |\n`);
for (const summary of summaries) {
  process.stdout.write(`| ${row(summary)} |\n`);
}
