/**
 * The summary of a long conversation (Lot P2d, D-046). When the earlier messages fill too much of
 * the model's window, one extra request asks the chosen model itself for a short summary of them;
 * the requests that follow send the summary in their place (`conversation.requestBody`), while the
 * saved conversation, the panel and the copy icon keep every message as it was.
 *
 * This module builds that request: a plain transcript of the turns to summarise (the previous
 * summary first, then each message, the calls with their arguments and the start of their results,
 * the answers), bounded so that the request stays within the window, and the instructions. No
 * tool is offered, so the model can only write. Pure.
 *
 * Every text here is read by the model: it is neutral about who the user is (a guard test reads
 * this file).
 */
import type { ChatBody, Conversation, Turn } from "./conversation";

/** The text before a summary where the requests that follow send it. */
export const SUMMARY_LEAD =
  "[Summary of the earlier part of this conversation, written to replace its first messages:]";

/** The system message of the summary's request. */
export const SUMMARY_SYSTEM =
  "You write the summary of a conversation between a user and a coding assistant, so that the assistant can go on with the work without the original messages. Do not call any tool.";

/** The instructions after the transcript. */
export const SUMMARY_INSTRUCTIONS = [
  "Write the summary of the conversation above in at most 300 words.",
  "Keep what the user asked and decided; every file path, line number, name and value that was found; every change that was proposed and whether it was accepted; and what is still to do.",
  "Write it in the language of the user's messages.",
].join(" ");

/** The start of each tool result the transcript keeps, in characters. */
export const TRANSCRIPT_RESULT_CHARS = 1200;

/** The longest summary kept, in characters (300 words take about 2 000). */
export const MAX_SUMMARY_CHARS = 6000;

/**
 * A request of the agent loop asks for a summary first when, at the start of a message, it would
 * hold more than this share of the request limit (`session.requestLimitChars`); later in the
 * message, only when masking old results alone cannot keep it under the limit. Measured (the
 * bench's task 12): at half the limit a summary came at nearly every message and doubled the time
 * of a conversation, with no better answer; three quarters keeps it for when it is needed.
 */
export const SUMMARY_SHARE = 0.75;

/** The newest exchanges before the message being answered that a summary leaves whole. */
export const KEEP_EXCHANGES = 1;

/** Where the transcript leaves out what it cannot keep. */
const LEFT_OUT = "[Earlier messages left out.]";
const RESULT_LEFT_OUT = "[result left out]";

/** The summary of an earlier request, as `conversation` keeps it on an answer. */
export interface SummaryRecord {
  text: string;
  /** How many turns from the start of the conversation it replaces. */
  turns: number;
}

/** The newest summary of a conversation: on the newest answer that holds one. */
export function latestSummary(conversation: Conversation): SummaryRecord | undefined {
  for (let index = conversation.turns.length - 1; index >= 0; index -= 1) {
    const turn = conversation.turns[index];
    if (turn?.role === "assistant" && turn.summary !== undefined) {
      return turn.summary;
    }
  }
  return undefined;
}

/** The lines of one turn in the transcript; `results` keeps the start of each tool result. */
function turnLines(turn: Turn, results: boolean): string {
  if (turn.role === "user") {
    return `User: ${turn.text}`;
  }
  const lines: string[] = [];
  for (const round of turn.steps ?? []) {
    if (round.text.trim() !== "") {
      lines.push(`Assistant: ${round.text.trim()}`);
    }
    for (const call of round.calls) {
      lines.push(`Assistant called ${call.name} ${call.arguments}`);
      if (call.result !== undefined) {
        const result = !results
          ? RESULT_LEFT_OUT
          : call.result.length > TRANSCRIPT_RESULT_CHARS
            ? `${call.result.slice(0, TRANSCRIPT_RESULT_CHARS)} [...]`
            : call.result;
        lines.push(`Result: ${result}`);
      }
    }
  }
  if (turn.text.trim() !== "") {
    lines.push(`Assistant: ${turn.text.trim()}`);
  }
  return lines.join("\n");
}

/**
 * The transcript of the turns `[from, to)` after the previous summary, within `maxChars`: with the
 * start of every tool result when that fits, otherwise without the results, otherwise the newest
 * turns that fit (the previous summary is always kept when it fits on its own).
 */
export function transcript(conversation: Conversation, to: number, maxChars: number): string {
  const previous = latestSummary(conversation);
  const from = previous?.turns ?? 0;
  const turns = conversation.turns.slice(from, to);
  const head = previous === undefined ? [] : [`${SUMMARY_LEAD}\n${previous.text}`];
  for (const results of [true, false]) {
    const text = [...head, ...turns.map((turn) => turnLines(turn, results))].join("\n\n");
    if (text.length <= maxChars) {
      return text;
    }
  }
  // The newest turns that fit, after the previous summary.
  const kept: string[] = [];
  let size = head.join("").length + LEFT_OUT.length + 4;
  for (let index = turns.length - 1; index >= 0; index -= 1) {
    const lines = turnLines(turns[index] as Turn, false);
    if (size + lines.length + 2 > maxChars) {
      break;
    }
    kept.unshift(lines);
    size += lines.length + 2;
  }
  return [...head, LEFT_OUT, ...kept].join("\n\n").slice(0, maxChars);
}

/** The body of the summary's request: no tools, the transcript, then the instructions. */
export function summaryRequestBody(
  conversation: Conversation,
  model: string,
  to: number,
  maxChars: number,
): ChatBody {
  const room = Math.max(0, maxChars - SUMMARY_SYSTEM.length - SUMMARY_INSTRUCTIONS.length - 4);
  return {
    model,
    messages: [
      { role: "system", content: SUMMARY_SYSTEM },
      {
        role: "user",
        content: `${transcript(conversation, to, room)}\n\n${SUMMARY_INSTRUCTIONS}`,
      },
    ],
    stream: true,
    stream_options: { include_usage: true },
  };
}

/**
 * The turns a new summary would cover before the user's message at `current`: every turn except
 * the newest `keepExchanges` exchanges (a user message and its answer) before it. `undefined` when
 * that covers nothing the newest summary does not already cover.
 */
export function summaryCut(
  conversation: Conversation,
  current: number,
  keepExchanges: number,
): number | undefined {
  const cut = current - 2 * keepExchanges;
  const covered = latestSummary(conversation)?.turns ?? 0;
  // A cut always falls on a user message, so an exchange is never split.
  if (cut <= covered || cut < 2 || conversation.turns[cut]?.role !== "user") {
    return undefined;
  }
  return cut;
}
