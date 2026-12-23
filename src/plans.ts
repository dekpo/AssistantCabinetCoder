/**
 * Lot P8f (D-100): a plan opened as a document beside the panel, writable, with comments on its
 * lines. Pure: what the user left in the document, and the message Start or Ask for a new plan
 * sends from it. The document lives in the editor's memory (the adapter); its text, once changed,
 * is kept with the answer (`AssistantTurn.planText`, format 2 unchanged); its comments are not,
 * and the panel says so before they can be lost.
 */

import { CARRY_OUT_PLAN_TEXT } from "./tools";

/** The most comments one plan takes, and the longest comment, in characters. */
export const MAX_PLAN_COMMENTS = 50;
export const MAX_PLAN_COMMENT_CHARS = 2_000;
/** The longest plan the document holds, in characters (a plan is a short text). */
export const MAX_PLAN_CHARS = 100_000;
/** The most characters of a commented line quoted beside its comment. */
export const MAX_QUOTED_LINE_CHARS = 200;

/** A comment the user put on a line of the plan (from 1), and its text. */
export interface PlanComment {
  line: number;
  text: string;
}

/** The plan as the user left it in its document. */
export interface PlanEdit {
  text: string;
  comments: readonly PlanComment[];
}

const CHANGED_PLAN_LEAD =
  "Carry out this plan, as I changed it. Follow this text rather than your earlier answer.";
const REVISE_LEAD =
  "Write a new plan that takes my comments into account. Do not change any file yet.";
const REVISE_CHANGED_LEAD =
  "Write a new plan from this one, as I changed it, and take my comments into account. Do not change any file yet.";
const COMMENTS_LEAD = "My comments on the plan, each with the line it is about:";

/** The comments kept: on a line of the text, not empty, bounded, in the order of their lines. */
export function keptComments(text: string, comments: readonly PlanComment[]): PlanComment[] {
  const lines = text.split(/\r?\n/).length;
  return comments
    .filter(
      (comment) =>
        Number.isSafeInteger(comment.line) &&
        comment.line >= 1 &&
        comment.line <= lines &&
        comment.text.trim() !== "",
    )
    .map((comment) => ({
      line: comment.line,
      text: comment.text.trim().slice(0, MAX_PLAN_COMMENT_CHARS),
    }))
    .sort((a, b) => a.line - b.line)
    .slice(0, MAX_PLAN_COMMENTS);
}

/** Lot P4b: an answer this long is taken as a plan, whatever its shape. */
export const PLAN_MIN_CHARS = 400;

/**
 * Lot P4b (the small fault of P2t's human test): whether an answer given in Plan looks like a
 * plan, so that the plan's choices follow it: a list (numbered or with bullets), a heading, the word
 * "plan", or a long text. A greeting or a short reply gets no choice under it.
 */
export function looksLikePlan(text: string): boolean {
  return (
    /^[ \t]*(\d{1,3}[.)]|[-*•])[ \t]+\S/m.test(text) ||
    /^[ \t]*#{1,6}[ \t]+\S/m.test(text) ||
    /\bplan\b/i.test(text) ||
    text.trim().length >= PLAN_MIN_CHARS
  );
}

/** Whether the user changed the plan's text (line ends and the spaces at its ends aside). */
export function isChanged(original: string, text: string): boolean {
  const plain = (value: string): string => value.replace(/\r\n/g, "\n").trim();
  return plain(original) !== plain(text);
}

/** One line of the comments' list: the line's number, its words quoted, and the comment. */
function commentLine(lines: readonly string[], comment: PlanComment): string {
  const quoted = (lines[comment.line - 1] ?? "").replace(/\s+/g, " ").trim();
  const cut =
    quoted.length > MAX_QUOTED_LINE_CHARS
      ? `${quoted.slice(0, MAX_QUOTED_LINE_CHARS - 3)}...`
      : quoted;
  const body = comment.text.replace(/\r?\n/g, " ");
  return cut === ""
    ? `- Line ${comment.line}: ${body}`
    : `- Line ${comment.line} ("${cut}"): ${body}`;
}

/**
 * The message Start sends: Lot P2t's sentence when the plan is as it was written and has no
 * comment; otherwise the plan as the user left it, then each comment with its line.
 */
export function startMessage(original: string, edit: PlanEdit | undefined): string {
  const text = edit === undefined ? original : edit.text.slice(0, MAX_PLAN_CHARS);
  const comments = edit === undefined ? [] : keptComments(text, edit.comments);
  if (!isChanged(original, text) && comments.length === 0) {
    return CARRY_OUT_PLAN_TEXT;
  }
  return [
    CHANGED_PLAN_LEAD,
    "",
    text.replace(/\r\n/g, "\n").trim(),
    ...commentsPart(text, comments),
  ].join("\n");
}

/**
 * The message Ask for a new plan sends (the conversation stays in Plan): the comments with their
 * lines, after the plan as the user changed it when it was; `undefined` when there is nothing to
 * send (no change, no comment).
 */
export function reviseMessage(original: string, edit: PlanEdit | undefined): string | undefined {
  if (edit === undefined) {
    return undefined;
  }
  const text = edit.text.slice(0, MAX_PLAN_CHARS);
  const comments = keptComments(text, edit.comments);
  const changed = isChanged(original, text);
  if (!changed && comments.length === 0) {
    return undefined;
  }
  const commentsOnly = !changed;
  return [
    commentsOnly ? REVISE_LEAD : REVISE_CHANGED_LEAD,
    ...(commentsOnly ? [] : ["", text.replace(/\r\n/g, "\n").trim()]),
    ...commentsPart(text, comments),
  ].join("\n");
}

function commentsPart(text: string, comments: readonly PlanComment[]): string[] {
  if (comments.length === 0) {
    return [];
  }
  const lines = text.split(/\r?\n/);
  return ["", COMMENTS_LEAD, ...comments.map((comment) => commentLine(lines, comment))];
}
