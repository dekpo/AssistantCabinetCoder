/**
 * Lot P4d (D-068): the composer's own rules, pure. The queue of the messages typed while an answer
 * runs (the reference's, read on 8 December 2026: `docs/AUDIT-FEATURES.md` section 9.4), the size
 * check that holds a message too long for the model's window before anything is sent, what a sent
 * message lost on the way (so the panel can give the whole text back), and the invisible characters
 * taken out of what the user sends. No sentence lives here: the texts are in `messages.ts`.
 */
import type { MentionRecord, QueuedMessage } from "./conversation";
import { parseMentions } from "./mentions";

// --- The queue ----------------------------------------------------------------------------------
// The bound of the queue, `MAX_QUEUED_MESSAGES`, lives in `protocol` with the webview's limits.

/**
 * The text that goes for the queued messages: one message, the texts in the order they were typed,
 * a blank line between two. Empty for an empty queue.
 */
export function queuedText(queue: readonly QueuedMessage[]): string {
  return queue.map((entry) => entry.text).join("\n\n");
}

/** Lot P7c: whether a message may start a command with `/` (`slash.slashOf` decides). */
export function startsCommand(text: string): boolean {
  return /^\s*\/[A-Za-z0-9]/.test(text);
}

/**
 * Whether queued messages may join the running answer between two steps (the reference's rule:
 * after the tool calls that run, before the next request). A text with a reference (`@`) waits for
 * the end of the answer, so that its references are read and sent as with any message. Lot P7c: so
 * does a text that may start a command with `/`.
 */
export function canJoin(queue: readonly QueuedMessage[]): boolean {
  return (
    queue.length > 0 &&
    queue.every((entry) => parseMentions(entry.text).length === 0 && !startsCommand(entry.text))
  );
}

// --- The size of a message against the window -----------------------------------------------------

/** What a part of a message is, for the line that says what weighs most (never its name or text). */
export type SizePartKind = "text" | "reference" | "selection" | "conversation";

export interface SizePart {
  kind: SizePartKind;
  chars: number;
}

export interface SizeCheck {
  /** Whether the message fits the room the window leaves. */
  fits: boolean;
  /** The characters the request would hold with the message, as the server's guard counts them. */
  chars: number;
  /** The most the request should hold (the panel's own limit, below the guard). */
  limit: number;
  /** The heaviest part of the message (or the conversation before it, when that weighs most). */
  heaviest: SizePart | undefined;
}

/**
 * The size check of a message before it is sent: `fixed` (the system message and the tools),
 * `earlier` (what the earlier messages still take once the panel shrank them as far as it can) and
 * the message's own parts, against `limit`. Pure: the session gives the numbers.
 */
export function checkSize(
  fixed: number,
  earlier: number,
  parts: readonly SizePart[],
  limit: number,
): SizeCheck {
  const all: SizePart[] = [...parts.filter((part) => part.chars > 0)];
  if (earlier > 0) {
    all.push({ kind: "conversation", chars: earlier });
  }
  const chars = fixed + all.reduce((sum, part) => sum + part.chars, 0);
  let heaviest: SizePart | undefined;
  for (const part of all) {
    if (heaviest === undefined || part.chars > heaviest.chars) {
      heaviest = part;
    }
  }
  return { fits: chars <= limit, chars, limit, heaviest };
}

/** The parts of a message's references and editor context, as the model would receive them. */
export function recordParts(records: readonly MentionRecord[]): SizePart[] {
  return records.map((record) => ({
    kind: record.kind === "selection" ? "selection" : "reference",
    chars: record.header.length + 1 + (record.body?.length ?? 0),
  }));
}

/** Characters to tokens at the server guard's ratio (2 characters per token), rounded up. */
export function guardTokens(chars: number, charsPerToken: number): number {
  return Math.ceil(chars / charsPerToken);
}

// --- What a sent message lost on the way --------------------------------------------------------

/**
 * How many of a message's references and editor context did not reach the model whole because of
 * their size: a file or a folder given as a pointer line, a reference or a selection cut. The
 * pointers of another cause (a document, a binary file, an image, a path outside) are not counted:
 * no shorter message would have changed them.
 */
export function notWhole(records: readonly MentionRecord[] | undefined): number {
  return (records ?? []).filter(
    (record) =>
      (record.state === "excerpt" && (record.kind === "file" || record.kind === "selection")) ||
      (record.state === "pointer" && (record.kind === "file" || record.kind === "folder")),
  ).length;
}

// --- Invisible characters -------------------------------------------------------------------------

/**
 * The invisible characters taken out of what the user sends (the reference removes them from a
 * paste and from anything sent): zero width space and non-joiner, the word joiner, the byte order
 * mark, the soft hyphen, the marks and embeddings of the writing direction, and the Unicode tags.
 * The zero width joiner stays: it joins the parts of an emoji. Built from their codes, so this
 * file stays ASCII (lesson 52).
 */
const INVISIBLE_CODES: readonly number[] = [
  0x00ad, 0x061c, 0x200b, 0x200c, 0x200e, 0x200f, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2060,
  0x2061, 0x2062, 0x2063, 0x2064, 0x2066, 0x2067, 0x2068, 0x2069, 0xfeff,
];
const INVISIBLE = new RegExp(
  `[${INVISIBLE_CODES.map((code) => String.fromCharCode(code)).join("")}${String.fromCodePoint(0xe0000)}-${String.fromCodePoint(0xe007f)}]`,
  "gu",
);

/** The text without its invisible characters, and how many were taken out. */
export function withoutInvisible(text: string): { text: string; removed: number } {
  let removed = 0;
  const cleaned = text.replace(INVISIBLE, () => {
    removed += 1;
    return "";
  });
  return { text: cleaned, removed };
}
