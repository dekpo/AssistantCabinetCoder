/**
 * Lot P8h (D-103): change a selection in the editor, without the panel. Pure: the part of the file
 * that is sent (whole lines, or the function around the cursor), the one request (no tool, no
 * conversation), the reading of the answer (code alone, the indentation kept, a fence taken off, an
 * answer that is no code refused), the proposal it makes and its review. The editor's side is in
 * `extension` (`editSelection`), the request goes through the session's line (`editInPlace`).
 */

import {
  decideChange,
  reviewedEdit,
  setReviewedText,
  startReview,
  withLineEndsOf,
} from "./changes";
import type { Review } from "./changes";
import type { RequestMessage } from "./conversation";
import type { EditProposal } from "./tools";

/** The lines before and after the part, given for context only. */
export const CONTEXT_LINES = 30;
/** A larger part is work for the panel: the command says so and sends nothing. */
export const MAX_INPLACE_CHARS = 40_000;
/** The user's instruction, as long as a message of the composer would need for this. */
export const MAX_INSTRUCTION_CHARS = 2_000;
/** The problems of the part's lines that are told to the model, at most. */
export const MAX_INPLACE_PROBLEMS = 10;
/** A problem's message is cut here, as in `list_problems`. */
const MAX_PROBLEM_CHARS = 300;

/**
 * How an edit in place ended, logged as `end=` on `call=edit_in_place` (never a text): shown for
 * review, refused before anything was sent, or the answer refused.
 */
export const INPLACE_ENDS = [
  "shown",
  "no_editor",
  "not_file",
  "untrusted",
  "excluded",
  "too_large",
  "no_function",
  "no_instruction",
  "no_model",
  "no_server",
  "stopped",
  "failed",
  "empty",
  "not_code",
  "unchanged",
  "changed",
] as const;
export type InPlaceEnd = (typeof INPLACE_ENDS)[number];

/** The part of the file that is sent, in offsets of the document's text. */
export interface InPlacePart {
  start: number;
  end: number;
  /** Its first and last lines, from 1. */
  fromLine: number;
  toLine: number;
}

/**
 * The whole lines a selection touches: from the start of its first line to the end of its last
 * one, without the line's end; a selection that ends at the very start of a line leaves that line
 * out, as the editor shows it.
 */
export function wholeLines(text: string, start: number, end: number): InPlacePart {
  const from = Math.max(0, Math.min(start, end, text.length));
  let to = Math.min(Math.max(start, end), text.length);
  if (to > from && text[to - 1] === "\n") {
    to -= 1;
  }
  const lineStart = text.lastIndexOf("\n", from - 1) + 1;
  let lineEnd = text.indexOf("\n", to);
  if (lineEnd < 0) {
    lineEnd = text.length;
  }
  if (lineEnd > lineStart && text[lineEnd - 1] === "\r") {
    lineEnd -= 1;
  }
  return {
    start: lineStart,
    end: Math.max(lineStart, lineEnd),
    fromLine: lineOf(text, lineStart),
    toLine: lineOf(text, to),
  };
}

/** The line, from 1, of an offset of the text. */
export function lineOf(text: string, offset: number): number {
  let line = 1;
  for (let at = text.indexOf("\n"); at >= 0 && at < offset; at = text.indexOf("\n", at + 1)) {
    line += 1;
  }
  return line;
}

/** One symbol of the editor's outline, lines from 0 as the editor gives them. */
export interface OutlineEntry {
  /** The editor's kind, in words (`function`, `method`, `constructor`, `class`...). */
  kind: string;
  startLine: number;
  endLine: number;
  children?: readonly OutlineEntry[];
}

/** The kinds that count as a function around the cursor. */
export const FUNCTION_KINDS: readonly string[] = ["function", "method", "constructor"];

/**
 * The function around a line (from 0): the innermost function, method or constructor of the
 * outline that holds it; `undefined` when none does.
 */
export function functionAround(
  outline: readonly OutlineEntry[],
  line: number,
): { startLine: number; endLine: number } | undefined {
  let found: { startLine: number; endLine: number } | undefined;
  const walk = (entries: readonly OutlineEntry[]): void => {
    for (const entry of entries) {
      if (entry.startLine > line || entry.endLine < line) {
        continue;
      }
      if (FUNCTION_KINDS.includes(entry.kind)) {
        found = { startLine: entry.startLine, endLine: entry.endLine };
      }
      walk(entry.children ?? []);
    }
  };
  walk(outline);
  return found;
}

/** What one request for an edit in place carries. */
export interface InPlaceRequest {
  /** The path relative to its folder, as the model reads it. */
  display: string;
  /** The editor's language id (`typescript`, `python`...). */
  language: string;
  /** The document's whole text and the part to change. */
  text: string;
  part: InPlacePart;
  instruction: string;
  /** The problems the editor reports in the part's lines, lines from 1. */
  problems?: readonly { line: number; severity: string; message: string }[];
}

/** A fence longer than any run of backticks in the text, so the text never closes it. */
export function fenceFor(text: string): string {
  let longest = 0;
  for (const run of text.match(/`+/g) ?? []) {
    longest = Math.max(longest, run.length);
  }
  return "`".repeat(Math.max(3, longest + 1));
}

/** The system prompt of an edit in place; the user's and the project's rules follow it. */
export const INPLACE_PROMPT = [
  "You change one part of a file open in the user's editor.",
  "Answer with the new text of that part only, in one fenced code block, and nothing before or after it: no explanation, no lines from before or after the part.",
  "Keep the indentation, the style and the language of the file. Change only what the instruction asks; keep everything else as it is.",
  "If the instruction cannot be done on this part, answer with the part unchanged.",
].join("\n");

/** The lines before and after the part, `CONTEXT_LINES` each at most. */
export function contextAround(text: string, part: InPlacePart): { before: string; after: string } {
  const head = text.slice(0, part.start).split("\n");
  // The part starts a line: the last piece is empty and is no line of context.
  head.pop();
  const tail = text.slice(part.end).split("\n");
  // The part ends a line: the first piece is the rest of its line ending.
  tail.shift();
  return {
    before: head.slice(-CONTEXT_LINES).join("\n").replace(/\r/g, ""),
    after: tail.slice(0, CONTEXT_LINES).join("\n").replace(/\r/g, ""),
  };
}

/** The one request's messages: the prompt with the rules, then the part, its context, the ask. */
export function inPlaceMessages(request: InPlaceRequest, system: string): RequestMessage[] {
  const { part } = request;
  const body = request.text.slice(part.start, part.end).replace(/\r/g, "");
  const { before, after } = contextAround(request.text, part);
  const fence = fenceFor(`${before}\n${body}\n${after}`);
  const sections = [`File: ${request.display} (${request.language}).`];
  if (before !== "") {
    sections.push(
      `Lines before the part, for context only (do not repeat them):\n${fence}\n${before}\n${fence}`,
    );
  }
  sections.push(
    `The part to change, lines ${part.fromLine} to ${part.toLine}:\n${fence}${request.language}\n${body}\n${fence}`,
  );
  if (after !== "") {
    sections.push(
      `Lines after the part, for context only (do not repeat them):\n${fence}\n${after}\n${fence}`,
    );
  }
  const problems = (request.problems ?? []).slice(0, MAX_INPLACE_PROBLEMS);
  if (problems.length > 0) {
    sections.push(
      `Problems the editor reports in these lines:\n${problems
        .map(
          (problem) =>
            `- line ${problem.line}, ${problem.severity}: ${problem.message.slice(0, MAX_PROBLEM_CHARS)}`,
        )
        .join("\n")}`,
    );
  }
  sections.push(`Instruction: ${request.instruction}`);
  return [
    { role: "system", content: system },
    { role: "user", content: sections.join("\n\n") },
  ];
}

/** Languages whose text is prose: any answer is taken as it is. */
const PROSE_LANGUAGES: readonly string[] = ["markdown", "plaintext", "latex", "restructuredtext"];

/** The opening words of an answer that talks instead of giving code. */
const TALK =
  /^(sure|certainly|here(?:'s| is| are)|i |i'm|i am|i can|sorry|unfortunately|okay|ok[,.!]|of course|as requested|below|this code|the code)\b/i;

export type InPlaceAnswer =
  | { ok: true; text: string }
  | { ok: false; end: Extract<InPlaceEnd, "empty" | "not_code" | "unchanged"> };

/**
 * The new text of the part from the model's answer: the code of its one fenced block (or the whole
 * answer when it has no fence and does not talk), its indentation put back where the model dropped
 * the part's own, the document's line ends, no trailing line end. Two blocks, or words around the
 * code that are no comment of the language, are refused: the change would not be the code alone.
 */
export function readInPlaceAnswer(
  answer: string,
  request: Pick<InPlaceRequest, "text" | "part" | "language">,
): InPlaceAnswer {
  const original = request.text.slice(request.part.start, request.part.end);
  const prose = PROSE_LANGUAGES.includes(request.language);
  const lines = answer.replace(/\r/g, "").split("\n");
  const opens: number[] = [];
  let fence: string | undefined;
  const blocks: { from: number; to: number }[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const match = /^\s*(`{3,}|~{3,})/.exec(lines[index] ?? "");
    if (match === null) {
      continue;
    }
    const marker = match[1] as string;
    if (fence === undefined) {
      fence = marker;
      opens.push(index);
    } else if (
      marker[0] === fence[0] &&
      marker.length >= fence.length &&
      lines[index]?.trim() === marker
    ) {
      blocks.push({ from: opens[opens.length - 1] as number, to: index });
      fence = undefined;
    }
  }
  let code: string[];
  if (blocks.length === 0 && fence === undefined) {
    code = lines;
    if (!prose && TALK.test(answer.trim()) && !TALK.test(original.trim())) {
      return { ok: false, end: "not_code" };
    }
  } else if (blocks.length > 1 || (blocks.length === 1 && fence !== undefined)) {
    return { ok: false, end: "not_code" };
  } else {
    // One block, closed or cut at the end of the answer.
    const from = blocks[0]?.from ?? (opens[0] as number);
    const to = blocks[0]?.to ?? lines.length;
    const outside = [...lines.slice(0, from), ...lines.slice(to + 1)].join("\n").trim();
    if (outside !== "" && !prose) {
      return { ok: false, end: "not_code" };
    }
    code = lines.slice(from + 1, to);
  }
  while (code.length > 0 && (code[0] ?? "").trim() === "") {
    code.shift();
  }
  while (code.length > 0 && (code[code.length - 1] ?? "").trim() === "") {
    code.pop();
  }
  if (code.length === 0) {
    return { ok: false, end: "empty" };
  }
  const indented = reindent(code, original.replace(/\r/g, "").split("\n"));
  const text = withLineEndsOf(request.text, indented.join("\n"));
  if (text === original) {
    return { ok: false, end: "unchanged" };
  }
  return { ok: true, text };
}

/** The common leading white space of the lines that are not blank. */
export function commonIndent(lines: readonly string[]): string {
  let common: string | undefined;
  for (const line of lines) {
    if (line.trim() === "") {
      continue;
    }
    const own = /^[ \t]*/.exec(line)?.[0] ?? "";
    if (common === undefined) {
      common = own;
      continue;
    }
    let same = 0;
    while (same < common.length && same < own.length && common[same] === own[same]) {
      same += 1;
    }
    common = common.slice(0, same);
  }
  return common ?? "";
}

/**
 * The answer's lines with the part's own indentation: when the model wrote them with less (often
 * none), its common indentation is replaced by the part's; more is kept, as the model wrote it.
 */
export function reindent(answer: readonly string[], original: readonly string[]): string[] {
  const wanted = commonIndent(original);
  const given = commonIndent(answer);
  if (given.length >= wanted.length) {
    return [...answer];
  }
  return answer.map((line) => (line.trim() === "" ? "" : wanted + line.slice(given.length)));
}

/** The proposal of an edit in place: the part replaced by the new text, the rest as it is. */
export function inPlaceProposal(
  absolute: string,
  display: string,
  text: string,
  part: InPlacePart,
  newText: string,
): EditProposal {
  return {
    absolute,
    display,
    kind: "edit",
    before: text,
    after: text.slice(0, part.start) + newText + text.slice(part.end),
    start: part.start,
    end: part.end,
    newText,
  };
}

/** What the editor does when the review moves or ends. */
export interface InPlaceHooks {
  /** A change was kept or refused, or the right side typed: the diff follows. */
  changed(): void;
  /** Accept (with what the review leaves, `undefined` when nothing is left) or Reject. */
  settle(edit: EditProposal | undefined): void;
}

/**
 * The review of an edit in place, as P5c's diff sees it (`session.ReviewDesk`): each change kept
 * or refused, the right side corrected, then Accept or Reject; once answered, it does nothing.
 */
export function inPlaceDesk(
  proposal: EditProposal,
  hooks: InPlaceHooks,
): {
  readonly review: Review;
  decide(change: number, state: "kept" | "refused"): void;
  typed(text: string): void;
  accept(): void;
  reject(): void;
  readonly answered: boolean;
} {
  const review = startReview(proposal.before, proposal.after);
  let answered = false;
  return {
    review,
    get answered() {
      return answered;
    },
    decide(change, state) {
      if (!answered && decideChange(review, change, state)) {
        hooks.changed();
      }
    },
    typed(text) {
      if (!answered && setReviewedText(review, text)) {
        hooks.changed();
      }
    },
    accept() {
      if (!answered) {
        answered = true;
        hooks.settle(reviewedEdit(proposal, review));
      }
    },
    reject() {
      if (!answered) {
        answered = true;
        hooks.settle(undefined);
      }
    },
  };
}

/**
 * Continue in the panel: the part's reference and the same words, for a new conversation, when the
 * work is larger than it looked.
 */
export function continueText(reference: string | undefined, instruction: string): string {
  return reference === undefined ? instruction : `${reference} ${instruction}`;
}

/** The user's instruction, trimmed and bounded; `undefined` when there is none. */
export function instructionOf(text: string | undefined): string | undefined {
  const trimmed = (text ?? "").trim();
  return trimmed === "" ? undefined : trimmed.slice(0, MAX_INSTRUCTION_CHARS);
}
