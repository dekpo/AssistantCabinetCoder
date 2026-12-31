/**
 * Lot R3 (D-148, the Desktop's IM-7): reads the bench's lines of the 13 tasks (`--arm verify`)
 * for the counts of the measure's rule, written before its first run: the commands the played user
 * rejected per run, the same rejected command asked again in one run, and the requirements met.
 * It also lists the runs to read by hand for a requirement wrongly verified (the engine verified
 * some while the scorer missed one). Never run by `npm test`.
 *
 *   node out/test/bench/rejected-measure.js <lines.jsonl> [<lines.jsonl> ...]
 *
 * A command counts as rejected when the played user of the real tasks would reject it
 * (`real-tasks.acceptedCommand`); the line's own `commandsRejected` is printed beside it as a check.
 */
import { readFileSync } from "node:fs";
import { acceptedCommand } from "./real-tasks";

interface Line {
  model?: string;
  run?: number;
  task?: number;
  met?: string[];
  missed?: string[];
  commandsAsked?: number;
  commandsRejected?: number;
  commandLines?: string[];
  engineVerified?: number;
}

/** One spelling of a command line, to know the same command asked again. */
function oneSpelling(line: string): string {
  return line.trim().replace(/\s+/g, " ");
}

/** The counts of one run: the rejected commands, and those asked again after a rejection. */
export function runCounts(commands: readonly string[]): { rejected: number; again: number } {
  const seen = new Set<string>();
  let rejected = 0;
  let again = 0;
  for (const command of commands) {
    if (acceptedCommand(command) !== undefined) {
      continue;
    }
    rejected += 1;
    const spelled = oneSpelling(command);
    if (seen.has(spelled)) {
      again += 1;
    }
    seen.add(spelled);
  }
  return { rejected, again };
}

export interface ModelCounts {
  model: string;
  runs: number;
  met: number;
  requirements: number;
  asked: number;
  rejected: number;
  rejectedByLine: number;
  again: number;
  rejectedPerRun: number;
  againPerRun: number;
  /** `task/run` of the runs where the engine verified a requirement and the scorer missed one. */
  toRead: string[];
}

export function countLines(lines: readonly Line[]): ModelCounts {
  const runs = lines.filter((line) => typeof line.task === "number" && Array.isArray(line.met));
  const counts: ModelCounts = {
    model: runs[0]?.model ?? "?",
    runs: runs.length,
    met: 0,
    requirements: 0,
    asked: 0,
    rejected: 0,
    rejectedByLine: 0,
    again: 0,
    rejectedPerRun: 0,
    againPerRun: 0,
    toRead: [],
  };
  for (const line of runs) {
    const met = line.met?.length ?? 0;
    const missed = line.missed?.length ?? 0;
    counts.met += met;
    counts.requirements += met + missed;
    counts.asked += line.commandsAsked ?? 0;
    counts.rejectedByLine += line.commandsRejected ?? 0;
    const run = runCounts(line.commandLines ?? []);
    counts.rejected += run.rejected;
    counts.again += run.again;
    if ((line.engineVerified ?? 0) > 0 && missed > 0) {
      counts.toRead.push(`${line.task}/${line.run}`);
    }
  }
  if (counts.runs > 0) {
    counts.rejectedPerRun = Math.round((counts.rejected / counts.runs) * 100) / 100;
    counts.againPerRun = Math.round((counts.again / counts.runs) * 100) / 100;
  }
  return counts;
}

function main(files: readonly string[]): void {
  for (const file of files) {
    const lines = readFileSync(file, "utf8")
      .split("\n")
      .filter((text) => text.trim().startsWith("{"))
      .map((text) => JSON.parse(text) as Line);
    console.log(JSON.stringify({ file, ...countLines(lines) }));
  }
}

if (require.main === module) {
  main(process.argv.slice(2));
}
