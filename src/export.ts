/**
 * Lot P8i (D-104): a conversation as a Markdown document one can keep: the questions, the answers,
 * the files the agent changed, the commands with their exit codes. The model's reasoning is left
 * out; the tools' results only on the user's choice, since they hold the project's code. Pure: the
 * editor saves the text where the user says, by its own box.
 */

import type { Conversation, ToolStep } from "./conversation";
import { fenceFor } from "./inplace";

/** The tools that change a file, and the argument that names it. */
const FILE_TOOLS: Readonly<Record<string, string>> = {
  propose_edit: "path",
  delete_file: "path",
  move_file: "path",
  rename_symbol: "path",
};

/** What became of a call, in words. */
const STATUS_WORDS: Readonly<Record<string, string>> = {
  done: "done",
  accepted: "accepted",
  rejected: "rejected",
  failed: "failed",
  stopped: "stopped",
};

function argumentsOf(call: ToolStep): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(call.arguments);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

/** Text in back quotes that no back quote of its own can close. */
function quoted(text: string): string {
  const one = text.replace(/\s+/g, " ").trim();
  let longest = 0;
  for (const run of one.match(/`+/g) ?? []) {
    longest = Math.max(longest, run.length);
  }
  const fence = "`".repeat(longest + 1);
  return longest > 0 ? `${fence} ${one} ${fence}` : `\`${one}\``;
}

/** The exit code a command's result reports, when it does. */
export function exitCodeOf(result: string | undefined): number | undefined {
  const match = /exit code (-?\d+)/i.exec(result ?? "");
  return match === null ? undefined : Number(match[1]);
}

/** One line for one tool call. */
function callLine(call: ToolStep): string {
  const args = argumentsOf(call);
  const status = call.status === undefined ? "" : ` (${STATUS_WORDS[call.status] ?? call.status})`;
  if (call.name === "run_command") {
    const command = typeof args["command"] === "string" ? args["command"] : "";
    const code = exitCodeOf(call.result);
    const end =
      code !== undefined
        ? `, exit code ${code}`
        : call.command !== undefined
          ? `, ${call.command.replace(/_/g, " ")}`
          : status;
    return `- Ran ${quoted(command)}${end}`;
  }
  const pathKey = FILE_TOOLS[call.name];
  if (pathKey !== undefined) {
    const target = typeof args[pathKey] === "string" ? (args[pathKey] as string) : "";
    const to = typeof args["to"] === "string" ? ` to ${quoted(args["to"])}` : "";
    const verb =
      call.name === "delete_file"
        ? "Deleted"
        : call.name === "move_file"
          ? "Moved"
          : call.name === "rename_symbol"
            ? "Renamed a name in"
            : "Changed";
    return `- ${verb} ${quoted(target)}${to}${status}`;
  }
  const named = ["path", "pattern", "query", "name"].find((key) => typeof args[key] === "string");
  return `- ${call.name}${named === undefined ? "" : ` ${quoted(String(args[named]))}`}${status}`;
}

/** A call changed a file the user kept. */
function changedFile(call: ToolStep): string | undefined {
  const key = FILE_TOOLS[call.name];
  if (key === undefined || (call.status !== "accepted" && call.status !== "done")) {
    return undefined;
  }
  const value = argumentsOf(call)[key];
  return typeof value === "string" ? value : undefined;
}

export interface ExportOptions {
  /** The tools' results, in fenced blocks after each call: they hold the project's code. */
  results: boolean;
  /** The day of the export, `YYYY-MM-DD`, on the user's clock (`exportDay`). */
  day: string;
}

/**
 * The day of an export as the user's calendar shows it, never the UTC one (the morning's human test
 * of P8i, 21 December 2026: an export at 00:36 in Paris said the 20th).
 */
export function exportDay(ms: number): string {
  const day = new Date(ms);
  const pad = (value: number): string => String(value).padStart(2, "0");
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}

/** The conversation as Markdown. */
export function conversationMarkdown(conversation: Conversation, options: ExportOptions): string {
  const out: string[] = [
    `# ${conversation.title.trim() === "" ? "Conversation" : conversation.title}`,
  ];
  out.push(
    "",
    `Exported from Cabinet Coder on ${options.day}${conversation.model === undefined ? "" : `, model ${conversation.model}`}.`,
  );
  for (const turn of conversation.turns) {
    if (turn.role === "user") {
      out.push("", "## You", "", turn.text.trim() === "" ? "(no text)" : turn.text.trim());
      continue;
    }
    out.push("", `## Answer (${turn.model})`);
    const changed: string[] = [];
    for (const round of turn.steps ?? []) {
      if (round.text.trim() !== "") {
        out.push("", round.text.trim());
      }
      if (round.calls.length > 0) {
        out.push("");
      }
      for (const call of round.calls) {
        out.push(callLine(call));
        const file = changedFile(call);
        if (file !== undefined && !changed.includes(file)) {
          changed.push(file);
        }
        if (options.results && call.result !== undefined && call.result !== "") {
          const fence = fenceFor(call.result);
          out.push("", `${fence}text`, call.result, fence);
        }
      }
    }
    if (turn.text.trim() !== "") {
      out.push("", turn.text.trim());
    } else if (turn.state === "stopped") {
      out.push("", "(stopped)");
    } else if (turn.state === "failed") {
      out.push("", "(failed)");
    }
    if (changed.length > 0) {
      out.push("", `Files changed: ${changed.map((file) => quoted(file)).join(", ")}.`);
    }
  }
  return `${out.join("\n")}\n`;
}

/** A file name for the export, from the title: letters, figures and dashes only. */
export function exportFileName(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return `${base === "" ? "conversation" : base}.md`;
}
