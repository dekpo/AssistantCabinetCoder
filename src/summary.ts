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
import type {
  AssistantTurn,
  ChatBody,
  CheckpointNote,
  Conversation,
  ToolRound,
  Turn,
} from "./conversation";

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
  /** Lot P2k: the user asked for it (**Summarize up to here**), so the panel marks its place. */
  asked?: true;
}

/**
 * Lot P2k (D-058): the line a checkpoint note gives the model before the next message: what is true
 * of the files now, with their paths, never their text (the text of an earlier edit may have been
 * left out of the request).
 */
export function checkpointNoteText(note: CheckpointNote): string {
  // Lot P5b: what a command changed is not undone, and the panel does not know which files.
  if (note.kind === "command") {
    return "[A command ran after the point the user went back to. What it changed in the files was not undone. Read a file again before changing it.]";
  }
  const parts = [
    note.kind === "rewind"
      ? "The user put the code back to an earlier point of this conversation."
      : "The user took this conversation back to an earlier point; the code was not put back.",
  ];
  const list = (paths: readonly string[]): string => paths.join(", ");
  if (note.back.length > 0) {
    parts.push(`These files are again as they were at that point: ${list(note.back)}.`);
  }
  if (note.removed.length > 0) {
    parts.push(`These files, created after that point, no longer exist: ${list(note.removed)}.`);
  }
  if (note.changed.length > 0) {
    parts.push(
      note.kind === "rewind"
        ? `These files were left as they are, because they changed since: ${list(note.changed)}.`
        : `These files still hold changes made after that point: ${list(note.changed)}.`,
    );
  }
  if (note.missing.length > 0) {
    parts.push(
      `These files may still hold changes made after that point, which could not be put back: ${list(note.missing)}.`,
    );
  }
  parts.push("Read a file again before changing it.");
  return `[${parts.join(" ")}]`;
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

/**
 * Lot P2w: the start of a call's arguments, and of a step's text, the transcript keeps: a model
 * that wrote a whole file into an edit must not fill the summary's request with it.
 */
export const TRANSCRIPT_ARGUMENT_CHARS = 600;

/** The start of a long text, with its size. */
function startOf(text: string, chars: number): string {
  return text.length <= chars ? text : `${text.slice(0, chars)} [... ${text.length} characters]`;
}

/** The lines of one step of an answer; `results` keeps the start of each tool result. */
function roundLines(round: ToolRound, results: boolean): string[] {
  const lines: string[] = [];
  if (round.text.trim() !== "") {
    lines.push(`Assistant: ${startOf(round.text.trim(), MAX_SUMMARY_CHARS)}`);
  }
  for (const call of round.calls) {
    lines.push(
      `Assistant called ${call.name} ${startOf(call.arguments, TRANSCRIPT_ARGUMENT_CHARS)}`,
    );
    if (call.result !== undefined) {
      const result = !results
        ? RESULT_LEFT_OUT
        : call.result.length > TRANSCRIPT_RESULT_CHARS
          ? `${call.result.slice(0, TRANSCRIPT_RESULT_CHARS)} [...]`
          : call.result;
      lines.push(`Result: ${result}`);
    }
  }
  // Lot P4d: a message the user sent while the answer ran, joined after this step.
  if (round.joined !== undefined) {
    lines.push(`User: ${round.joined}`);
  }
  return lines;
}

/** The lines of one turn in the transcript; `results` keeps the start of each tool result. */
function turnLines(turn: Turn, results: boolean): string {
  // Lot P2k: the checkpoint notes go with the turn that holds them, so a summary keeps them.
  const notes = (turn.notes ?? []).map(checkpointNoteText);
  if (turn.role === "user") {
    // Lot P2f: the headers of the references stay in a summary, never their bodies.
    const referred = (turn.mentions ?? []).map((record) => `Referred to: ${record.header}`);
    return [...notes, ...referred, `User: ${turn.text}`].join("\n");
  }
  const lines: string[] = [];
  for (const round of turn.steps ?? []) {
    lines.push(...roundLines(round, results));
  }
  if (turn.text.trim() !== "") {
    lines.push(`Assistant: ${turn.text.trim()}`);
  }
  lines.push(...notes);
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

/**
 * Lot P2r: the text before the summary of an answer's own first steps, where the requests send it
 * (an assistant message, never a user message: the model would then start a new turn and no
 * longer read its reasoning).
 */
export const STEPS_SUMMARY_LEAD =
  "[Summary of my earlier steps on this task, written to replace them:]";

/** The instructions after the transcript of the steps to summarise. */
export const STEPS_SUMMARY_INSTRUCTIONS = [
  "Write the summary of the assistant's steps above in at most 300 words, so that it can go on with the task without them.",
  "Keep every file path, line number, name and value that was found; every change that was proposed and whether it was accepted; and what is still to do.",
  "Write it in the language of the user's message.",
].join(" ");

/** The newest steps of an answer that its own summary leaves whole. */
export const KEEP_STEPS = 3;

/**
 * How many of the open answer's first steps a new summary of its own steps would cover (Lot
 * P2r): every step but the newest `KEEP_STEPS`, when that covers at least `KEEP_STEPS` steps its
 * previous summary does not; `undefined` otherwise.
 */
export function stepsSummaryCut(answer: AssistantTurn): number | undefined {
  const steps = answer.steps?.length ?? 0;
  const cut = steps - KEEP_STEPS;
  const covered = answer.stepsSummary?.rounds ?? 0;
  return cut - covered >= KEEP_STEPS ? cut : undefined;
}

/**
 * The body of the request that summarises the open answer's first `to` steps (Lot P2r): no tools;
 * the user's message, the previous summary of these steps, then the steps not yet covered, each
 * tool result's start when that fits, bounded to `maxChars`; then the instructions.
 */
export function stepsSummaryRequestBody(
  question: string,
  answer: AssistantTurn,
  model: string,
  to: number,
  maxChars: number,
): ChatBody {
  const room = Math.max(
    0,
    maxChars - SUMMARY_SYSTEM.length - STEPS_SUMMARY_INSTRUCTIONS.length - 4,
  );
  const from = answer.stepsSummary?.rounds ?? 0;
  const head = [`User: ${question}`];
  if (answer.stepsSummary !== undefined) {
    head.push(`${STEPS_SUMMARY_LEAD}\n${answer.stepsSummary.text}`);
  }
  const rounds = (answer.steps ?? []).slice(from, to);
  let text = "";
  for (const results of [true, false]) {
    text = [...head, ...rounds.map((round) => roundLines(round, results).join("\n"))].join("\n\n");
    if (text.length <= room) {
      break;
    }
  }
  if (text.length > room) {
    // The newest steps that fit, after the question and the previous summary.
    const kept: string[] = [];
    let size = head.join("\n\n").length + LEFT_OUT.length + 4;
    for (let index = rounds.length - 1; index >= 0; index -= 1) {
      const lines = roundLines(rounds[index] as ToolRound, false).join("\n");
      if (size + lines.length + 2 > room) {
        break;
      }
      kept.unshift(lines);
      size += lines.length + 2;
    }
    text = [...head, LEFT_OUT, ...kept].join("\n\n").slice(0, room);
  }
  return {
    model,
    messages: [
      { role: "system", content: SUMMARY_SYSTEM },
      { role: "user", content: `${text}\n\n${STEPS_SUMMARY_INSTRUCTIONS}` },
    ],
    stream: true,
    stream_options: { include_usage: true },
  };
}

/**
 * Lot P2w (D-056): the first line of the hand-over that stands for an answer's steps once they no
 * longer fit the model's window (the last rung of the ladder). It is kept as the answer's summary
 * of its own steps, so the saved format does not change, and it names the fresh window.
 */
export const HANDOVER_LEAD =
  "[Continued in a fresh window: what was done so far on this task, in place of the earlier steps.]";

/** Whether a summary of an answer's steps is a hand-over to a fresh window. */
export function isHandOver(text: string | undefined): boolean {
  return text !== undefined && text.startsWith(HANDOVER_LEAD);
}

/** The start of each line of the hand-over: a call's target and the first line of its result. */
const HANDOVER_TARGET_CHARS = 200;
const HANDOVER_RESULT_CHARS = 160;
/** The end of the newest text of the answer the hand-over keeps: what the model said was left. */
const HANDOVER_LEFT_CHARS = 600;
const HANDOVER_LINES_LEFT_OUT = "[earlier lines left out]";

/** What a call worked on: its path, query, pattern or name, short. */
function callTarget(args: string): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(args);
  } catch {
    return "";
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return "";
  }
  const fields = parsed as Record<string, unknown>;
  for (const key of ["path", "query", "pattern", "name", "command", "url"]) {
    const value = fields[key];
    if (typeof value === "string" && value !== "") {
      return value.slice(0, HANDOVER_TARGET_CHARS);
    }
  }
  return "";
}

/** The first line of a result, short. */
function firstLine(text: string | undefined): string {
  const line = (text ?? "").split("\n").find((piece) => piece.trim() !== "") ?? "";
  return line.trim().slice(0, HANDOVER_RESULT_CHARS);
}

/**
 * Lot P2w (D-056): the hand-over of the open answer's first `upTo` steps to a fresh window, built
 * without asking the model (so it cannot fail): the previous summary of these steps, one line per
 * call (what it worked on, and the first line of its result: the files read, searched and
 * changed, and the changes not made), the last error, and the end of the newest text the model
 * wrote (what it said was left). Bounded to `maxChars`, the newest lines kept first. The user's
 * request is the user message the window keeps, so it is not written again.
 */
export function handOver(answer: AssistantTurn, upTo: number, maxChars: number): string {
  const steps = (answer.steps ?? []).slice(0, upTo);
  const from = Math.min(answer.stepsSummary?.rounds ?? 0, steps.length);
  const head = [HANDOVER_LEAD];
  const previous = answer.stepsSummary?.text;
  if (previous !== undefined) {
    const before = isHandOver(previous) ? previous.slice(HANDOVER_LEAD.length).trim() : previous;
    head.push(`Before that: ${startOf(before, Math.floor(maxChars / 3))}`);
  }
  const lines: string[] = [];
  let lastError: string | undefined;
  for (const round of steps.slice(from)) {
    for (const call of round.calls) {
      const target = callTarget(call.arguments);
      const what = target === "" ? call.name : `${call.name} ${target}`;
      const result = firstLine(call.result);
      let line: string;
      if (call.status === "accepted") {
        line = `Changed: ${what}: ${result}`;
      } else if (call.command !== undefined) {
        // Lot P5b: a command that ran, whatever its end (the first line of its result says it).
        line = `Ran: ${what}: ${result}`;
        if (call.command !== "passed") {
          lastError = line;
        }
      } else if (call.status === "done") {
        line = `Done: ${what}: ${result}`;
      } else {
        line = `Not done: ${what}: ${result}`;
        lastError = line;
      }
      if (lines[lines.length - 1] !== line) {
        lines.push(line);
      }
    }
    // Lot P4d: what the user asked in the middle of the work is handed over too.
    if (round.joined !== undefined) {
      lines.push(`The user then wrote: ${startOf(round.joined, Math.floor(maxChars / 3))}`);
    }
  }
  const tail: string[] = [];
  if (lastError !== undefined) {
    tail.push(`Last error: ${lastError}`);
  }
  const said = [...steps]
    .reverse()
    .map((round) => round.text.trim())
    .find((text) => text !== "");
  if (said !== undefined) {
    const end =
      said.length > HANDOVER_LEFT_CHARS ? `... ${said.slice(-HANDOVER_LEFT_CHARS)}` : said;
    tail.push(`What I wrote last: ${end}`);
  }
  tail.push("Go on with the task from here; read again whatever you need.");
  const fixed = [...head, ...tail].join("\n").length + HANDOVER_LINES_LEFT_OUT.length + 2;
  const kept: string[] = [];
  let size = fixed;
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index] as string;
    if (size + line.length + 1 > maxChars) {
      break;
    }
    kept.unshift(line);
    size += line.length + 1;
  }
  const body = kept.length < lines.length ? [HANDOVER_LINES_LEFT_OUT, ...kept] : kept;
  return [...head, ...body, ...tail].join("\n").slice(0, maxChars);
}
