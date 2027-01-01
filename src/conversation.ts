/**
 * One conversation of the chat panel: its turns, the request body built from them, and the rules
 * of one request at a time. Pure: no clock, no disk, no network (the caller passes the time).
 * A plain chat sends the user's and the model's turns only; the agent loop (Lot P0b) adds a short
 * system prompt, the tool definitions and the steps taken with tools (`agentRequestBody`).
 */
import {
  isMachineCode,
  type FailureReason,
  type LicenceFacts,
  type MachineCode,
  type OverflowNumbers,
} from "./codes";
import {
  MAX_BACKGROUND_ENDS,
  NO_TERMINAL_RESULT,
  RUN_COMMAND,
  TERMINAL_BACK_RESULT,
  backgroundEndText,
  oneSpelling,
  TIMED_OUT_END,
  type BackgroundEnd,
  type CommandState,
} from "./commands";
import type { ClaimFault, ClaimRecord } from "./claims";
import type { OpenRequirement } from "./verify";
import type { Mode } from "./modes";
import type { AnswerNote } from "./protocol";
import type { QuestionAnswer } from "./questions";
import { OPEN_REPOSITORY } from "./repositories";
import {
  STEPS_SUMMARY_LEAD,
  SUMMARY_LEAD,
  checkpointNoteText,
  latestSummary,
  type SummaryRecord,
} from "./summary";
import type { ComputedTable, TableMissing } from "./tables";
import { IMAGE_EXTENSIONS, type ImageMediaType } from "./workspace";

/** The phase of one request to the model: before or after the first event of its answer. */
export type RequestPhase = "reading" | "answering";

/** How an answer ended. `pending` is an answer still coming (or cut off by a closed window). */
export type AnswerState = "pending" | "complete" | "stopped" | "failed" | "interrupted";

/**
 * The most images one request carries: the contract's default `IDE_MAX_IMAGES_PER_REQUEST` (Lot
 * P2a). A conversation with more sends its newest ones and a short text in place of the others.
 */
export const MAX_IMAGES_PER_REQUEST = 8;
/**
 * The most image bytes (decoded) one request carries, so that their text form (a third larger)
 * stays well under the contract's default body ceiling `IDE_MAX_REQUEST_BODY_BYTES` (32 MiB) and
 * leaves room for the conversation's text.
 */
export const MAX_REQUEST_IMAGE_BYTES = 18 * 1024 * 1024;
/** The name of a saved image: its number in the conversation and its type's ending. */
export const IMAGE_NAME_PATTERN = /^[1-9][0-9]{0,4}\.(png|jpg|webp|gif)$/;

/** An image of the conversation (Lot P2a): the bytes are kept apart, by the store. */
export interface ImageAttachment {
  /** `<n>.<ext>`, unique in its conversation (`IMAGE_NAME_PATTERN`). */
  name: string;
  mediaType: ImageMediaType;
  /** The decoded size. */
  bytes: number;
}

export interface UserTurn {
  role: "user";
  text: string;
  at: number;
  /** The images the user attached to this message (Lot P2a); absent for a text-only message. */
  images?: ImageAttachment[];
  /**
   * Lot P2t: the mode the message was sent with, when it was not `manual` (absent: `manual`, as
   * every message before Lot P2t).
   */
  mode?: Exclude<Mode, "manual">;
  /**
   * Lot P2k: what became of the files when the user went back to an earlier point and nothing of
   * the conversation was left before this message (a fork or a restore of the first message); the
   * requests send it before the message's text.
   */
  notes?: CheckpointNote[];
  /**
   * Lot P2f (D-062): the files and folders the message referred to with `@`, as they were when it
   * was sent (what the model received for each, and the marks the panel draws). The requests send
   * their block before the message's text; a version before 0.17.0 ignores the field.
   */
  mentions?: MentionRecord[];
}

/** What a reference with `@` names. */
export type MentionKind =
  "file" | "folder" | "image" | "document" | "binary" | "missing" | "outside";
/** What the model receives for a reference that is not missing. */
export type MentionState = "whole" | "excerpt" | "pointer" | "outside";
/** Lot P2g: the editor's context that goes with a message (the selection, or the open file). */
export type EditorContextKind = "selection" | "open_file";

/**
 * Lot P2f (D-062): one reference as kept on the user's turn: what the panel marks and what the
 * model reads. A pointer line, an image and a reference outside have no body.
 */
export interface MentionRecord {
  /** The reference as typed (the path, then the lines): the mark's text. */
  label: string;
  /**
   * `instructions`: the instruction file of a referenced folder, added to the block, not marked.
   * Lot P2g: `selection` and `open_file`, the editor's context sent with the message.
   * Lot P7c: `command`, the task of the command typed with `/`, not marked either.
   * Lot P7g: `terminal`, the last command of a user's terminal and the end of its output.
   */
  kind: MentionKind | "instructions" | "command" | EditorContextKind | "terminal";
  state: MentionState;
  /** The path relative to its workspace folder, to open it at the mark; absent when outside. */
  path?: string;
  /** The first line shown or asked for, to open the file there. */
  line?: number;
  /** The first line of the entry, kept when the body is left out to fit the window. */
  header: string;
  body?: string;
  /** The editor holds changes to the file that are not saved: the saved file was read. */
  unsaved?: true;
}

/** The most references one message keeps, and the longest header or body of one (saved strictly). */
export const MAX_SAVED_MENTIONS = 150;
export const MAX_MENTION_ENTRY_CHARS = 1_000_000;

export const MENTION_LEAD =
  "The user referred to these files and folders with @. Their content is as it was when the message was sent; it may or may not be related to the question.";
export const MENTION_LEFT_OUT =
  "[Left out to keep the request within the window; read it again with read_file.]";
export const MENTION_CUT =
  "[The rest of this reference was left out to fit the window; read it with read_file.]";

/**
 * The block that stands before a message's text in a request: a lead sentence, then each entry
 * (its header, then its body). `leftOut` replaces every body by the sentence that says it was left
 * out (the header stays); `cut` keeps only that many characters of a longer body. Empty when the
 * message referred to nothing, so a request without a reference is byte for byte what it was.
 */
export function mentionBlock(
  records: readonly MentionRecord[] | undefined,
  shape: { leftOut?: boolean; cut?: number } = {},
): string {
  if (records === undefined || records.length === 0) {
    return "";
  }
  const entry = (record: MentionRecord): string => {
    if (record.body === undefined) {
      return record.header;
    }
    if (shape.leftOut === true) {
      // Lot P7c: the task of an earlier message is over; no file stands for it.
      return record.kind === "command"
        ? `${record.header} [left out]`
        : `${record.header}\n${MENTION_LEFT_OUT}`;
    }
    if (shape.cut !== undefined && record.body.length > shape.cut) {
      return `${record.header}\n${record.body.slice(0, shape.cut)}\n${MENTION_CUT}`;
    }
    return `${record.header}\n${record.body}`;
  };
  // Lot P2g: the editor's context first, under its own sentences; the lead about @ only when the
  // message referred to something with @.
  // Lot P7g: a terminal's output has its own sentences too: it is not a file of the project.
  const own = (record: MentionRecord): boolean =>
    record.kind === "selection" || record.kind === "open_file" || record.kind === "terminal";
  const context = records.filter(own);
  const referred = records.filter((record) => !own(record) && record.kind !== "command");
  const parts = context.map(entry);
  if (referred.length > 0) {
    parts.push(`${MENTION_LEAD}\n\n${referred.map(entry).join("\n\n")}`);
  }
  // Lot P7c: the command's task last, right before the message that started it.
  parts.push(...records.filter((record) => record.kind === "command").map(entry));
  return parts.join("\n\n");
}

/**
 * Lot P2k (D-058): what is true of the files after the user went back to an earlier point of the
 * conversation, kept on the answer before the next message (or on that message, when no answer is
 * left before it) and sent to the model before that message's text, so that the model never takes
 * a change for made when it is gone, or for gone when it is still there. Paths only, never text.
 */
export interface CheckpointNote {
  /**
   * `rewind`: the code was put back; `kept`: the conversation went back and the code did not;
   * `command` (Lot P5b): a command ran after that point, and what it changed is not undone (its
   * lists are empty: the panel does not know those files).
   */
  kind: "rewind" | "kept" | "command";
  /** Files back as they were before that point. */
  back: string[];
  /** Files created after that point, now removed. */
  removed: string[];
  /** Files that still hold changes made after that point (changed since by the user, or kept). */
  changed: string[];
  /** Files whose change could not be put back: nothing of it was kept. */
  missing: string[];
}

/** The most notes one turn keeps (the oldest go first), and the most paths one list names. */
export const MAX_CHECKPOINT_NOTES = 10;
export const MAX_NOTE_PATHS = 50;
export const MAX_NOTE_PATH_CHARS = 1024;

export interface AssistantTurn {
  role: "assistant";
  text: string;
  at: number;
  model: string;
  state: AnswerState;
  /** For a stopped answer: whether a word had arrived when the stop came. */
  stoppedWhile?: "reading" | "answering";
  /** For a failed answer: the machine code (the sentence is chosen when it is shown). */
  code?: MachineCode;
  overflow?: OverflowNumbers;
  /** The finish reason the server gave, when it is not a plain stop. */
  finish?: "length";
  promptTokens?: number;
  completionTokens?: number;
  durationMs?: number;
  firstMs?: number;
  /**
   * The steps of the agent loop that ended with tool calls (Lot P0b), in order: each holds the text
   * the model wrote before its calls, and the calls with their results. `text` above is then the
   * text of the step that is still coming or that ended the answer.
   */
  steps?: ToolRound[];
  /** The loop reached its step limit before a final answer. */
  stepLimit?: true;
  /** Lot P2d: how many requests of this answer the engine failed and were sent again. */
  resends?: number;
  /**
   * Lot P2d: the summary written while this answer was coming, which replaces the conversation's
   * first `turns` turns in this request and the next ones (the turns themselves are kept).
   */
  summary?: SummaryRecord;
  /** Lot P2r: the model's reasoning before `text` (the steps keep their own). */
  reasoning?: string;
  /** Lot P2r: for a failed answer, the kind of the engine's failure, as the server named it. */
  failure?: FailureReason;
  /**
   * Lot P4l: for an answer refused `licence_required`, the refusal's reason and the end date of
   * `ended`, so that the sentence is the same after a reload. Saved (format 2 unchanged: an older
   * version ignores the field).
   */
  licence?: LicenceFacts;
  /**
   * Lot P8e (D-099): why the desktop application's exact figures were not offered to this answer
   * (closed or its channel off, too old, none here); absent when they were, or when no tool was.
   * Saved (format 2 unchanged).
   */
  tablesMissing?: TableMissing;
  /**
   * Lot P8f (D-100): the plan's text as the user changed it in its document, so that a closed
   * window loses only the comments; absent while it was not changed. Saved (format 2 unchanged).
   */
  planText?: string;
  /** Lot P2r: how many times a step was tried again after its resends failed. */
  retries?: number;
  /** Lot P2r: the loop ended by itself because it went round in circles. */
  circles?: true;
  /**
   * Lot P2r: the summary of this answer's own first `rounds` steps, written while it came so that
   * a long answer stays within the window; the requests send it in their place, never as a user
   * message (a user message would start a new turn, and the model would no longer read its
   * reasoning). The steps themselves are kept.
   */
  stepsSummary?: StepsSummaryRecord;
  /**
   * Lot P2s: how long the answer took from the send to its end, in milliseconds, kept only for an
   * answer that took steps with tools, for the line that closes it. Only for the display.
   */
  workedMs?: number;
  /**
   * Lot P4f: where the answer's time went, the server's own durations summed over its requests;
   * absent when the server sends none. Only for the display. Saved (format 2 unchanged: an older
   * version ignores the field).
   */
  timings?: AnswerTimings;
  /**
   * Lot P2k: what became of the files when the user went back to an earlier point after this
   * answer (the requests send it before the next message's text).
   */
  notes?: CheckpointNote[];
  /**
   * Lot P7g (D-091): the commands in the background that ended while this answer was the last one,
   * in the order they ended: drawn under it, sent before the next message's text (format 2
   * unchanged: an older version ignores the field).
   */
  backgroundEnds?: BackgroundEnd[];
  /**
   * Lot M1 (D-137): what the answer's claims came to against what the panel saw when it ended (a
   * named file's existence and the words left change later, so they are kept as they were then).
   * Saved (format 2 unchanged: an older version ignores the field).
   */
  claims?: ClaimRecord;
  /**
   * Lot M2 (D-138): the mission this answer belongs to, by the index of the user's message that
   * asked for it (its ledger is in `<id>.mission.json`). Saved (format 2 unchanged: an older
   * version ignores the field).
   */
  mission?: number;
}

/**
 * Lot P4f: an answer's time in milliseconds: waiting (in the server's line and for the model to
 * load), reading the request, reasoning, and writing (the reasoning left out).
 */
export interface AnswerTimings {
  waitedMs: number;
  readMs: number;
  thoughtMs: number;
  wroteMs: number;
}

/** Lot P4f: the durations of one more request of an answer, added to those it has. */
export function addTimings(
  total: AnswerTimings | undefined,
  one: {
    queuedMs?: number;
    loadMs?: number;
    promptMs?: number;
    reasoningMs?: number;
    outputMs?: number;
  },
): AnswerTimings {
  const thought = one.reasoningMs ?? 0;
  const add = (sum: number, more: number): number => Math.min(MAX_RECORDED_MS, sum + more);
  return {
    waitedMs: add(total?.waitedMs ?? 0, (one.queuedMs ?? 0) + (one.loadMs ?? 0)),
    readMs: add(total?.readMs ?? 0, one.promptMs ?? 0),
    thoughtMs: add(total?.thoughtMs ?? 0, thought),
    // The server's `output_ms` counts all the writing, the reasoning included.
    wroteMs: add(total?.wroteMs ?? 0, Math.max(0, (one.outputMs ?? 0) - thought)),
  };
}

/** The summary of an answer's own first steps (Lot P2r). */
export interface StepsSummaryRecord {
  text: string;
  /** How many of the answer's steps, from the first, it stands for. */
  rounds: number;
}

/**
 * The longest reasoning kept for one step (Lot P2r), in characters: far above what an output
 * ceiling of 16 384 tokens lets a model write. A longer one is dropped whole, never cut, because
 * it is given back unchanged.
 */
export const MAX_REASONING_CHARS = 262_144;

/** One tool call of the model and what became of it. */
export interface ToolStep {
  /** The call's id, as the model gave it. */
  id: string;
  name: string;
  /** The arguments as the model sent them (a JSON text). */
  arguments: string;
  /** The text the model read back; absent while the call has not run. */
  result?: string;
  status?: ToolStepStatus;
  /** The short note the panel shows beside the call (from `messages.ts`). */
  note?: string;
  /** The image a `view_image` call read (Lot P2a), sent in a user message after the results. */
  image?: ImageAttachment;
  /** Lot P5b: what became of a command that started; absent when none did (format 2 unchanged). */
  command?: CommandState;
  /** Lot P7g: the number of a command that went to the background (format 2 unchanged). */
  background?: number;
  /**
   * Lot P6d: how many changes of an accepted edit the user refused in its review; absent when none
   * was (format 2 unchanged).
   */
  refused?: number;
  /** Lot P6c: the figures a calculation gave, for its card (format 2 unchanged). */
  table?: ComputedTable;
  /**
   * Lot P8f (D-100): what the user answered to an `ask_user` question, for its card; the question
   * and its choices are the call's arguments (format 2 unchanged).
   */
  answer?: QuestionAnswer;
}

export type ToolStepStatus = "done" | "failed" | "accepted" | "rejected" | "stopped";

/** One step of the loop that ended with tool calls. */
export interface ToolRound {
  text: string;
  calls: ToolStep[];
  /** Lot P2r: the model's reasoning before this step's text and calls, absent when none. */
  reasoning?: string;
  /**
   * Lot P2s: how long the step took, in milliseconds: the model's request, then its tools. Only
   * for the display; never sent to the model.
   */
  ms?: number;
  /**
   * Lot P4d (D-068): the text of the messages the user queued while the answer ran, joined after
   * this step's results (the reference's rule); absent when none. Saved (format 2 unchanged: an
   * older version ignores the field and loses only that the message joined).
   */
  joined?: string;
  /**
   * Lot M1 (D-137): this step is an answer whose claims the panel found false or unproved, with no
   * call: `correction` is the text the model then read (`claims.correctionText`), `claims` the
   * faults it says, for the line drawn under it. Saved (format 2 unchanged).
   */
  correction?: string;
  claims?: ClaimFault[];
  /**
   * Lot R6 (D-151): this step is a mission's answer the panel sent back once because a requirement
   * that names a file was open or a check failed: `correction` is the text the model then read
   * (`verify.returnText`), `open` the requirements it names (ids and a kind), for the line drawn
   * under it. Saved (format 2 unchanged).
   */
  open?: OpenRequirement[];
  /**
   * Lot M3 (D-139): this step, with no call, ended a mission's test step: `nextStep` is the
   * editor's message the model then read (what the run of the new tests showed, then the
   * implementation). Saved (format 2 unchanged).
   */
  nextStep?: string;
  /**
   * Lot M4 (D-140): with `nextStep`, the step the orchestrator opened: the requirement it works on
   * and why (`next`, `retry` after a check that failed, `nudge`), or `summary` for the final text
   * after the gate. Only for the line in the thread. Saved (format 2 unchanged).
   */
  focus?: RoundFocus;
}

/** Lot M4 (D-140): why the orchestrator opened a step, for its line in the thread. */
export const FOCUS_KINDS = ["next", "retry", "nudge", "summary"] as const;
export interface RoundFocus {
  kind: (typeof FOCUS_KINDS)[number];
  /** The requirement's id; absent for `summary`. */
  requirement?: string;
}

/** The longest time kept for a step or an answer (Lot P2s): about 11 days, far above any real one. */
export const MAX_RECORDED_MS = 1_000_000_000;

export type Turn = UserTurn | AssistantTurn;

export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  model: string | undefined;
  turns: Turn[];
  /**
   * Lot P3 (D-060): the id of the role chosen for the conversation in the server's catalogue;
   * absent for none. Saved with it (format 2 unchanged: an older version ignores the field) and
   * copied by a fork.
   */
  role?: string;
  /**
   * Lot P4a (D-064): the reasoning level chosen for the conversation, one word of its model's
   * card; absent for Auto (the administrator's level, nothing sent). Saved with it (format 2
   * unchanged), copied by a fork, dropped when the model changes.
   */
  effort?: string;
  /**
   * Lot P4d (D-068): the messages typed while an answer ran, not sent yet, in order; absent when
   * none. Saved with the conversation, so a reload gives them back unsent (the reference's 2.1.339);
   * format 2 unchanged (an older version ignores the field). Not copied by a fork.
   */
  queued?: QueuedMessage[];
}

/** Lot P4d: one message typed while an answer ran, kept with its conversation until it goes. */
export interface QueuedMessage {
  text: string;
  /** When it was queued (milliseconds since the epoch). */
  at: number;
}

/** The longest title kept, in characters. */
export const MAX_TITLE_CHARS = 80;

/** The title of a conversation: its first message on one line, shortened. */
export function titleFrom(text: string): string {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length <= MAX_TITLE_CHARS ? line : `${line.slice(0, MAX_TITLE_CHARS - 3)}...`;
}

/**
 * Lot P4e: the title the user gave a conversation (a double click on its tab), on one line with
 * its blanks folded, 1 to `MAX_TITLE_CHARS` characters; `undefined` when it is not one. A title set
 * this way stays: the first message names only a conversation whose title is still empty.
 */
export function userTitle(text: string): string | undefined {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length >= 1 && line.length <= MAX_TITLE_CHARS ? line : undefined;
}

export function newConversation(id: string, now: number, model: string | undefined): Conversation {
  return { id, title: "", createdAt: now, updatedAt: now, model, turns: [] };
}

/** The open answer, if the last turn is one. */
export function pendingAnswer(conversation: Conversation): AssistantTurn | undefined {
  const last = conversation.turns[conversation.turns.length - 1];
  return last?.role === "assistant" && last.state === "pending" ? last : undefined;
}

/** Every image of a conversation, in order: the user's, and those the tools returned. */
export function imagesOf(conversation: Conversation): ImageAttachment[] {
  const out: ImageAttachment[] = [];
  for (const turn of conversation.turns) {
    if (turn.role === "user") {
      out.push(...(turn.images ?? []));
      continue;
    }
    for (const round of turn.steps ?? []) {
      for (const call of round.calls) {
        if (call.image !== undefined) {
          out.push(call.image);
        }
      }
    }
  }
  return out;
}

function highestImageNumber(conversation: Conversation): number {
  let highest = 0;
  for (const image of imagesOf(conversation)) {
    highest = Math.max(highest, Number.parseInt(image.name, 10) || 0);
  }
  return highest;
}

/** The name for the next image of a conversation: one more than the highest number used. */
export function nextImageName(conversation: Conversation, mediaType: ImageMediaType): string {
  return `${highestImageNumber(conversation) + 1}.${IMAGE_EXTENSIONS[mediaType]}`;
}

/** An image the user attaches to a message: its type and decoded size (the bytes are kept apart). */
export interface NewImage {
  mediaType: ImageMediaType;
  bytes: number;
}

/**
 * Adds the user's message and an empty answer to come. Refused (returns `false`) while another
 * answer is open: one request at a time. Attached images get their names here, in order.
 */
export function beginTurn(
  conversation: Conversation,
  text: string,
  model: string,
  now: number,
  images: readonly NewImage[] = [],
  mode: Mode = "manual",
  mentions: readonly MentionRecord[] = [],
): boolean {
  if (pendingAnswer(conversation) !== undefined) {
    return false;
  }
  if (conversation.title === "") {
    conversation.title = titleFrom(text);
  }
  conversation.model = model;
  const turn: UserTurn = { role: "user", text, at: now };
  if (mode !== "manual") {
    turn.mode = mode;
  }
  if (mentions.length > 0) {
    turn.mentions = mentions.map((record) => ({ ...record }));
  }
  if (images.length > 0) {
    const first = highestImageNumber(conversation) + 1;
    turn.images = images.map((image, index) => ({
      name: `${first + index}.${IMAGE_EXTENSIONS[image.mediaType]}`,
      mediaType: image.mediaType,
      bytes: image.bytes,
    }));
  }
  conversation.turns.push(turn);
  conversation.turns.push({ role: "assistant", text: "", at: now, model, state: "pending" });
  conversation.updatedAt = now;
  return true;
}

export interface RequestToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

/** A part of a user message that carries images (docs/IDE-CONTRACT.md section 3). */
export type ContentPart =
  { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

export type RequestMessage =
  | { role: "user" | "assistant"; content: string }
  | { role: "user"; content: ContentPart[] }
  | { role: "system"; content: string }
  | {
      role: "assistant";
      content: string | null;
      tool_calls: RequestToolCall[];
      /** Lot P2r: the step's reasoning, given back unchanged (contract section 3). */
      reasoning?: string;
    }
  | { role: "tool"; tool_call_id: string; content: string };

/**
 * How a request carries the conversation's images (Lot P2a). Without it, images are ignored and
 * every user message is plain text (the requests of Lots P0a to P1, byte for byte).
 */
export interface RequestImages {
  /** Whether the model reports vision; when it does not, every image is left out. */
  vision: boolean;
  /** The base64 text of a kept image, by name; `undefined` when it is not available. */
  data(name: string): string | undefined;
  /** The text that stands for an image left out (the limit, no vision, not available). */
  leftOutText: string;
  /** The text before the images a step's tools returned, in the following user message. */
  toolImagesText: string;
  maxImages?: number;
  maxBytes?: number;
}

/**
 * The images a request sends: the newest first, while they fit the count and the bytes, and only
 * those whose bytes are available. Returns their names.
 */
export function selectImages(conversation: Conversation, images: RequestImages): Set<string> {
  const chosen = new Set<string>();
  if (!images.vision) {
    return chosen;
  }
  const maxImages = images.maxImages ?? MAX_IMAGES_PER_REQUEST;
  const maxBytes = images.maxBytes ?? MAX_REQUEST_IMAGE_BYTES;
  let bytes = 0;
  const all = imagesOf(conversation);
  for (let index = all.length - 1; index >= 0 && chosen.size < maxImages; index -= 1) {
    const image = all[index] as ImageAttachment;
    if (bytes + image.bytes > maxBytes || images.data(image.name) === undefined) {
      continue;
    }
    chosen.add(image.name);
    bytes += image.bytes;
  }
  return chosen;
}

function imagePart(
  image: ImageAttachment,
  chosen: ReadonlySet<string>,
  images: RequestImages,
): ContentPart {
  const data = chosen.has(image.name) ? images.data(image.name) : undefined;
  return data === undefined
    ? { type: "text", text: images.leftOutText }
    : { type: "image_url", image_url: { url: `data:${image.mediaType};base64,${data}` } };
}

/** What a request body carries in images: how many, and their decoded bytes (for the log). */
export function imageCounts(body: ChatBody): { images: number; bytes: number } {
  let images = 0;
  let bytes = 0;
  for (const message of body.messages) {
    if (message.role !== "user" || typeof message.content === "string") {
      continue;
    }
    for (const part of message.content) {
      if (part.type === "image_url") {
        images += 1;
        const data = part.image_url.url.slice(part.image_url.url.indexOf(",") + 1);
        const padding = data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0;
        bytes += (data.length / 4) * 3 - padding;
      }
    }
  }
  return { images, bytes };
}

export interface ChatBody {
  model: string;
  messages: RequestMessage[];
  stream: true;
  stream_options: { include_usage: true };
  /** The tool definitions, when the panel's tools are on (Lot P0b). */
  tools?: readonly object[];
  /** Lot P2d: set only on a request sent again after the engine failed it. */
  temperature?: number;
  /**
   * Lot P4a (server D-133): the reasoning level the user chose for the conversation, one word of
   * the model card's `reasoning.levels`; absent, the administrator's level, byte for byte.
   */
  reasoning_effort?: string;
  /**
   * Lot R4 (D-149, step 4b): a ceiling on the answer, set only on the request that lists a
   * mission's requirements (the contract clamps it; any other request sends none).
   */
  max_tokens?: number;
}

/** Which images a request sends, and how it says the others were left out. */
interface ImagePlan {
  images: RequestImages;
  chosen: ReadonlySet<string>;
}

/**
 * Which old tool results a request leaves out (Lot P2b): the results of the first `before` rounds
 * of the conversation (every answer's steps, in order) are replaced by `text(name, result)`. The
 * calls themselves stay, so the model knows what it asked; the saved conversation keeps everything.
 */
export interface ResultMask {
  before: number;
  /** Lot P5b: `result` is the one left out: a command's keeps how it ended. */
  text(name: string, result: string): string;
}

/** Counts the rounds a request has gone through, across the turns, for the mask. */
interface RoundCounter {
  seen: number;
  masked: number;
  /** Lot P2w: the calls whose arguments were left out. */
  argumentsMasked?: number;
}

/**
 * Lot P2w (D-056): which calls' arguments a request leaves out. A call of the first `before`
 * rounds, and any call whose arguments hold more than `limit` characters (the newest included),
 * is sent with `text(name, arguments)` in their place; the call keeps its name and its id.
 */
export interface ArgumentsMask {
  before: number;
  limit: number;
  text(name: string, args: string): string;
}

/**
 * Lot P2w (D-056): the newest rounds' tool results cut, as the last rung of the window's ladder:
 * every result of the rounds from `from` on keeps its first `chars` characters.
 */
export interface ResultsCut {
  from: number;
  chars: number;
}

/**
 * The messages of the steps that ended with tool calls: each step's calls, then their results,
 * then (Lot P2a) one user message with the images that step's `view_image` calls returned, as the
 * contract asks of a tool's image.
 */
function roundMessages(
  rounds: readonly ToolRound[],
  plan: ImagePlan | undefined,
  mask?: ResultMask,
  counter?: RoundCounter,
  reasoning = false,
  shape: RequestShape = {},
): RequestMessage[] {
  const messages: RequestMessage[] = [];
  for (const round of rounds) {
    const place = counter?.seen ?? 0;
    const hidden = mask !== undefined && counter !== undefined && place < mask.before;
    if (counter !== undefined) {
      counter.seen += 1;
    }
    const args = shape.arguments;
    const tool_calls: RequestToolCall[] = round.calls.map((call) => {
      let sent = call.arguments;
      // Lot P2w: an earlier call's arguments, or a call out of proportion, are left out.
      if (args !== undefined && (place < args.before || call.arguments.length > args.limit)) {
        sent = args.text(call.name, call.arguments);
        if (sent !== call.arguments && counter !== undefined) {
          counter.argumentsMasked = (counter.argumentsMasked ?? 0) + 1;
        }
      }
      return { id: call.id, type: "function", function: { name: call.name, arguments: sent } };
    });
    // Lot P2w: a step's text out of proportion keeps only its start, like a call's arguments.
    const text =
      args !== undefined && round.text.length > args.limit
        ? `${round.text.slice(0, Math.floor(args.limit / 4))}\n[text of ${round.text.length} characters left out]`
        : round.text;
    const content = text === "" ? null : text;
    // Lot P2r: the reasoning goes back with its calls, unchanged, only when asked for; Lot P2w:
    // not for the first `reasoningBefore` rounds, when the window needs the room.
    const given = reasoning && place >= (shape.reasoningBefore ?? 0) ? (round.reasoning ?? "") : "";
    // Lot M1 (D-137): a step with no call is an answer the panel sent back once to be corrected:
    // the model's words, then what the panel saw, as the next user message. Like a final answer,
    // it goes back without its reasoning.
    if (round.calls.length === 0) {
      messages.push({ role: "assistant", content: text });
      const correction = [
        round.correction ?? "",
        // Lot M3 (D-139): the editor's message after a mission's test step.
        round.nextStep ?? "",
        round.joined === undefined ? "" : `${JOINED_LEAD}\n${round.joined}`,
      ]
        .filter((part) => part !== "")
        .join("\n\n");
      if (correction !== "") {
        messages.push({ role: "user", content: correction });
      }
      continue;
    }
    messages.push(
      given !== ""
        ? { role: "assistant", content, tool_calls, reasoning: given }
        : { role: "assistant", content, tool_calls },
    );
    const cut = shape.resultsCut;
    for (const call of round.calls) {
      let content =
        hidden && mask !== undefined && call.result !== undefined
          ? mask.text(call.name, call.result)
          : (call.result ?? "");
      if (content !== (call.result ?? "") && counter !== undefined) {
        counter.masked += 1;
      }
      // Lot P2w: the last rung cuts the newest results to their start.
      if (cut !== undefined && place >= cut.from && content.length > cut.chars) {
        content = `${content.slice(0, cut.chars)}\n[the rest of this result was left out to fit the window]`;
      }
      messages.push({ role: "tool", tool_call_id: call.id, content });
    }
    const returned = round.calls.flatMap((call) => (call.image === undefined ? [] : [call.image]));
    // Lot P4d: the user's messages that joined the answer after this step's results go in the
    // same user message as the step's images, after them, so no template sees two in a row.
    const joined = round.joined === undefined ? "" : `${JOINED_LEAD}\n${round.joined}`;
    if (plan !== undefined && returned.length > 0) {
      messages.push({
        role: "user",
        content: [
          { type: "text", text: plan.images.toolImagesText },
          ...returned.map((image) => imagePart(image, plan.chosen, plan.images)),
          ...(joined === "" ? [] : [{ type: "text" as const, text: joined }]),
        ],
      });
    } else if (joined !== "") {
      messages.push({ role: "user", content: joined });
    }
  }
  return messages;
}

/**
 * Lot P4d (D-068): the line before a message the user sent while the answer ran, joined after a
 * step's results. Model-facing (neutrality guard): it says the message came in the middle of the
 * work, so the model takes it into account before its next step.
 */
export const JOINED_LEAD =
  "[The user sent this message while you were working. Take it into account before your next step.]";

/**
 * A user turn as a message: plain text, or (with images) the text and then each image. Lot P2k:
 * the checkpoint notes before it (`notesBefore`) lead its text.
 */
function userMessage(
  turn: UserTurn,
  plan: ImagePlan | undefined,
  notes: string,
  block = "",
): RequestMessage {
  // Lot P2k: the checkpoint notes first; Lot P2f: then the block of the references, then the text.
  const lead = [notes, block].filter((part) => part !== "").join("\n\n");
  const text = lead === "" ? turn.text : `${lead}\n\n${turn.text}`;
  const images = turn.images ?? [];
  if (plan === undefined || images.length === 0) {
    return { role: "user", content: text };
  }
  return {
    role: "user",
    content: [
      // Lot P4d: a message of images alone has no text part (an empty one says nothing).
      ...(text === "" ? [] : [{ type: "text" as const, text }]),
      ...images.map((image) => imagePart(image, plan.chosen, plan.images)),
    ],
  };
}

/**
 * Lot P2k: the notes that stand before the user's message at `index`: those of the answer before
 * it, then the message's own; each on its own line, in the system's words (`checkpointNoteText`).
 * Empty when there are none, so a conversation without them is sent exactly as before.
 */
export function notesBefore(conversation: Conversation, index: number): string {
  const previous = conversation.turns[index - 1];
  const own = conversation.turns[index];
  const notes = [
    ...(previous?.role === "assistant" ? (previous.notes ?? []) : []),
    ...(own?.role === "user" ? (own.notes ?? []) : []),
  ];
  // Lot P7g: the commands in the background that ended before this message.
  const ends = previous?.role === "assistant" ? (previous.backgroundEnds ?? []) : [];
  return [...notes.map(checkpointNoteText), ...ends.map(backgroundEndText)].join("\n");
}

/**
 * Lot P7g (D-091): keeps the ends of commands in the background on the conversation's last ended
 * answer, where the next message's request reads them; an end already kept is not kept twice.
 * Whether the conversation changed (to be saved): not when no ended answer is last, nor when
 * every end was kept already.
 */
export function addBackgroundEnds(
  conversation: Conversation,
  ends: readonly BackgroundEnd[],
): boolean {
  const last = conversation.turns[conversation.turns.length - 1];
  if (last?.role !== "assistant" || last.state === "pending") {
    return false;
  }
  const known = new Set(
    conversation.turns.flatMap((turn) =>
      turn.role === "assistant" ? (turn.backgroundEnds ?? []).map((end) => end.callId) : [],
    ),
  );
  const fresh = ends.filter((end) => !known.has(end.callId));
  if (fresh.length === 0) {
    return false;
  }
  last.backgroundEnds = [...(last.backgroundEnds ?? []), ...fresh].slice(-MAX_BACKGROUND_ENDS);
  return true;
}

/**
 * Lot P7g: the calls of a conversation whose command went to the background and whose end it does
 * not hold yet.
 */
export function backgroundWithoutEnd(conversation: Conversation): ToolStep[] {
  const ended = new Set(
    conversation.turns.flatMap((turn) =>
      turn.role === "assistant" ? (turn.backgroundEnds ?? []).map((end) => end.callId) : [],
    ),
  );
  return conversation.turns.flatMap((turn) =>
    turn.role === "assistant"
      ? (turn.steps ?? [])
          .flatMap((round) => round.calls)
          .filter((call) => call.command === "background" && !ended.has(call.id))
      : [],
  );
}

/**
 * The request body for the open answer: every user turn, and every earlier answer that holds text
 * (a stopped answer's words included, so the model sees what it said). The open answer is left out,
 * except the steps it already took with tools, which the next step of the loop needs.
 * With `images` (Lot P2a), a turn that holds images carries them as parts; a text-only turn stays a
 * plain string, so a conversation without images gives the same body as before.
 */
export function requestBody(
  conversation: Conversation,
  model: string,
  images?: RequestImages,
  mask?: ResultMask,
  counter?: { seen: number; masked: number },
  shape: RequestShape = {},
): ChatBody {
  const plan =
    images === undefined ? undefined : { images, chosen: selectImages(conversation, images) };
  const messages: RequestMessage[] = [];
  // Lot P2d: the newest summary stands for the turns it covers, which are not sent.
  const summary = latestSummary(conversation);
  if (summary !== undefined) {
    messages.push({ role: "user", content: `${SUMMARY_LEAD}\n${summary.text}` });
  }
  const first = summary?.turns ?? 0;
  // Lot P2f: the references' bodies of the older messages are left out when the window asks for it;
  // the newest message's are cut only by the last rung.
  let newest = -1;
  for (const [index, turn] of conversation.turns.entries()) {
    if (turn.role === "user") {
      newest = index;
    }
  }
  for (const [offset, turn] of conversation.turns.slice(first).entries()) {
    if (turn.role === "user") {
      const at = first + offset;
      const block = mentionBlock(turn.mentions, {
        leftOut: shape.mentionsBefore !== undefined && at < shape.mentionsBefore,
        ...(at === newest && shape.resultsCut !== undefined ? { cut: shape.resultsCut.chars } : {}),
      });
      messages.push(userMessage(turn, plan, notesBefore(conversation, at), block));
      continue;
    }
    // Lot P2r: only the open answer gives its reasoning back; the models' templates do not read
    // the reasoning of an answer before the last user message.
    const reasoning = shape.reasoning === true && turn.state === "pending";
    messages.push(...answerSteps(turn, plan, mask, counter, reasoning, shape));
    if (turn.state !== "pending" && turn.text !== "") {
      messages.push({ role: "assistant", content: turn.text });
    }
  }
  return { model, messages, stream: true, stream_options: { include_usage: true } };
}

/**
 * Where the summary of an answer's own first steps stands in a request (Lot P2r): an assistant
 * text right after the user's message, or the text of the first step kept. Never a user message.
 */
export type StepsSummaryPlace = "after_user" | "first_step";
export const STEPS_SUMMARY_PLACE: StepsSummaryPlace = "after_user";

/** How a request is shaped beyond its turns (Lot P2r). */
export interface RequestShape {
  /** Give back the reasoning of the open answer's steps (the server's `reasoning_round_trip`). */
  reasoning?: boolean;
  /** Where the summary of an answer's first steps stands (`STEPS_SUMMARY_PLACE` by default). */
  stepsSummaryPlace?: StepsSummaryPlace;
  /** Lot P2w: which calls' arguments are left out (none by default). */
  arguments?: ArgumentsMask;
  /** Lot P2w: the reasoning of the first rounds is not given back (0 by default). */
  reasoningBefore?: number;
  /** Lot P2w: the newest rounds' results cut to their start (none by default). */
  resultsCut?: ResultsCut;
  /**
   * Lot P2f: the bodies of the references of the user messages before this turn index are left out
   * (their headers stay); the last rung's cut also cuts the newest message's references.
   */
  mentionsBefore?: number;
}

/** The messages of an answer's steps, its own summary of its first steps in their place. */
function answerSteps(
  turn: AssistantTurn,
  plan: ImagePlan | undefined,
  mask: ResultMask | undefined,
  counter: RoundCounter | undefined,
  reasoning: boolean,
  shape: RequestShape,
): RequestMessage[] {
  const place = shape.stepsSummaryPlace ?? STEPS_SUMMARY_PLACE;
  const all = turn.steps ?? [];
  const covered = Math.min(turn.stepsSummary?.rounds ?? 0, all.length);
  const messages = roundMessages(all.slice(covered), plan, mask, counter, reasoning, shape);
  if (turn.stepsSummary === undefined || covered === 0) {
    return messages;
  }
  const lead = `${STEPS_SUMMARY_LEAD}\n${turn.stepsSummary.text}`;
  const first = messages[0];
  if (place === "first_step" && first?.role === "assistant" && "tool_calls" in first) {
    first.content = first.content === null ? lead : `${lead}\n\n${first.content}`;
    return messages;
  }
  return [{ role: "assistant", content: lead }, ...messages];
}

/** The request body of the agent loop: the system prompt first, and the tools. */
export function agentRequestBody(
  conversation: Conversation,
  model: string,
  systemPrompt: string,
  tools: readonly object[],
  images?: RequestImages,
): ChatBody {
  return maskedAgentRequest(conversation, model, systemPrompt, tools, images).body;
}

/** The name of a tool's definition as the request carries it. */
function toolName(tool: object): string | undefined {
  return (tool as { function?: { name?: string } }).function?.name;
}

/** The agent loop's body with the first `mask.before` rounds' results left out, and their count. */
export function maskedAgentRequest(
  conversation: Conversation,
  model: string,
  systemPrompt: string,
  tools: readonly object[],
  images?: RequestImages,
  mask?: ResultMask,
  shape: RequestShape = {},
): { body: ChatBody; masked: number; argumentsMasked: number } {
  const counter: RoundCounter = { seen: 0, masked: 0 };
  const body = requestBody(conversation, model, images, mask, counter, shape);
  body.messages.unshift({ role: "system", content: systemPrompt });
  body.tools = tools;
  // Lot P6d: "no terminal" was true of an earlier window only, when commands are offered now.
  if (tools.some((tool) => toolName(tool) === RUN_COMMAND)) {
    for (const message of body.messages) {
      if (message.role === "tool" && message.content === NO_TERMINAL_RESULT) {
        message.content = TERMINAL_BACK_RESULT;
      }
    }
  }
  return { body, masked: counter.masked, argumentsMasked: counter.argumentsMasked ?? 0 };
}

/**
 * How many rounds (steps that ended with tool calls) a request of the conversation sends: every
 * answer's, after the turns its newest summary covers (Lot P2d).
 */
export function roundCount(conversation: Conversation): number {
  let rounds = 0;
  for (const turn of conversation.turns.slice(latestSummary(conversation)?.turns ?? 0)) {
    if (turn.role === "assistant") {
      const steps = turn.steps?.length ?? 0;
      // Lot P2r: the steps an answer's own summary stands for are not sent.
      rounds += steps - Math.min(turn.stepsSummary?.rounds ?? 0, steps);
    }
  }
  return rounds;
}

/**
 * The characters of a request as the server's guard counts them (docs/IDE-CONTRACT.md section 3:
 * every text content, the reasoning given back (Lot P2r), the arguments of earlier calls and the
 * JSON of `tools`). An image's bytes are not text.
 */
export function requestChars(body: ChatBody): number {
  let chars = body.tools === undefined ? 0 : JSON.stringify(body.tools).length;
  for (const message of body.messages) {
    if (typeof message.content === "string") {
      chars += message.content.length;
    } else if (Array.isArray(message.content)) {
      for (const part of message.content) {
        chars += part.type === "text" ? part.text.length : 0;
      }
    }
    if ("tool_calls" in message) {
      for (const call of message.tool_calls) {
        chars += call.function.name.length + call.function.arguments.length;
      }
      chars += message.reasoning?.length ?? 0;
    }
  }
  return chars;
}

/** The newest rounds always sent whole, and the size of the batches in which masking moves. */
export const KEEP_ROUNDS = 3;
export const MASK_BATCH = 4;

/**
 * The fewest old rounds to mask so that the request fits `limitChars` (Lot P2b). Masking moves in
 * batches of `MASK_BATCH` rounds, so the start of the request stays the same for several steps
 * and the engine can reuse what it already read; the newest `KEEP_ROUNDS` rounds stay whole while
 * possible, and the newest round always does. `build(before)` builds the body for a mask.
 * Returns 0 when nothing needs masking.
 */
export function maskToFit(
  rounds: number,
  limitChars: number,
  build: (before: number) => ChatBody,
): number {
  if (rounds <= 1 || requestChars(build(0)) <= limitChars) {
    return 0;
  }
  const most = Math.max(0, rounds - KEEP_ROUNDS);
  for (let before = MASK_BATCH; before <= most; before += MASK_BATCH) {
    if (requestChars(build(before)) <= limitChars) {
      return before;
    }
  }
  if (most > 0 && requestChars(build(most)) <= limitChars) {
    return most;
  }
  // Nothing smaller fits: every round but the newest is masked; the server judges the rest.
  return rounds - 1;
}

/** A tool call as the stream delivered it: its id, its name and its arguments' text. */
export interface RawToolCall {
  id: string;
  name: string;
  arguments: string;
}

/**
 * The open answer's step ended with tool calls: its text so far and the calls become a step, and
 * the text of the next step starts empty. Returns the new step's calls.
 */
export function recordCalls(
  conversation: Conversation,
  calls: readonly RawToolCall[],
  reasoning?: string,
  ms?: number,
): ToolStep[] {
  const answer = pendingAnswer(conversation);
  if (answer === undefined) {
    return [];
  }
  const steps = calls.map((call) => ({ id: call.id, name: call.name, arguments: call.arguments }));
  const round: ToolRound = { text: answer.text, calls: steps };
  // Lot P2r: the step keeps the reasoning that came before its calls.
  if (reasoning !== undefined && reasoning !== "") {
    round.reasoning = reasoning;
  }
  // Lot P2s: and the time its request took; its tools add theirs (`addRoundTime`).
  if (ms !== undefined) {
    round.ms = boundedMs(ms);
  }
  answer.steps = [...(answer.steps ?? []), round];
  answer.text = "";
  return steps;
}

/** A time kept for the display: a whole number of milliseconds, never negative, never absurd. */
function boundedMs(ms: number): number {
  return Math.min(MAX_RECORDED_MS, Math.max(0, Math.round(ms)));
}

/** Adds the time a tool took to the newest step of the open answer (Lot P2s). */
export function addRoundTime(conversation: Conversation, ms: number): void {
  const steps = pendingAnswer(conversation)?.steps;
  const round = steps?.[steps.length - 1];
  if (round !== undefined) {
    round.ms = boundedMs((round.ms ?? 0) + ms);
  }
}

/** A call that will never run (the request was stopped) gets the result that says so. */
export function closeOpenCalls(conversation: Conversation, result: string, note: string): void {
  const answer = pendingAnswer(conversation);
  for (const round of answer?.steps ?? []) {
    for (const call of round.calls) {
      if (call.result === undefined) {
        call.result = result;
        call.status = "stopped";
        call.note = note;
      }
    }
  }
}

export interface AnswerEnd {
  outcome: "complete" | "stopped" | "failed";
  /** The phase the request was in when it ended (for a stop: before or after the first word). */
  phase: RequestPhase;
  code?: MachineCode | undefined;
  overflow?: OverflowNumbers | undefined;
  finish?: string | undefined;
  promptTokens?: number | undefined;
  completionTokens?: number | undefined;
  durationMs?: number | undefined;
  firstMs?: number | undefined;
  /** The agent loop reached its step limit (Lot P0b; the ceiling of one message since Lot P2r). */
  stepLimit?: boolean | undefined;
  /** Lot P2r: the reasoning before the answer's final text. */
  reasoning?: string | undefined;
  /** Lot P2r: the kind of the engine's failure. */
  reason?: FailureReason | undefined;
  /** Lot P4l: what a `licence_required` refusal said. */
  licence?: LicenceFacts | undefined;
  /** Lot P2r: the loop ended by itself, going round in circles. */
  circles?: boolean | undefined;
  /** Lot P2s: how long the answer waited for the user's decisions, left out of its working time. */
  waitedMs?: number | undefined;
}

/** Closes the open answer. The words already received stay, whatever the outcome. */
export function finishAnswer(conversation: Conversation, end: AnswerEnd, now: number): void {
  const answer = pendingAnswer(conversation);
  if (answer === undefined) {
    return;
  }
  answer.state = end.outcome;
  if (end.outcome === "stopped") {
    answer.stoppedWhile = end.phase;
  }
  if (end.outcome === "failed" && end.code !== undefined && isMachineCode(end.code)) {
    answer.code = end.code;
    if (end.overflow !== undefined) {
      answer.overflow = end.overflow;
    }
    if (end.reason !== undefined) {
      answer.failure = end.reason;
    }
    if (end.code === "licence_required" && end.licence !== undefined) {
      const kept: LicenceFacts = {};
      if (end.licence.reason !== undefined) {
        kept.reason = end.licence.reason;
      }
      if (end.licence.validUntil !== undefined) {
        kept.validUntil = end.licence.validUntil;
      }
      if (Object.keys(kept).length > 0) {
        answer.licence = kept;
      }
    }
  }
  if (end.outcome !== "failed" && end.reasoning !== undefined && end.reasoning !== "") {
    answer.reasoning = end.reasoning;
  }
  if (end.circles === true) {
    answer.circles = true;
  }
  if (end.finish === "length") {
    answer.finish = "length";
  }
  if (end.promptTokens !== undefined) {
    answer.promptTokens = end.promptTokens;
  }
  if (end.completionTokens !== undefined) {
    answer.completionTokens = end.completionTokens;
  }
  if (end.durationMs !== undefined) {
    answer.durationMs = end.durationMs;
  }
  if (end.firstMs !== undefined) {
    answer.firstMs = end.firstMs;
  }
  if (end.stepLimit === true) {
    answer.stepLimit = true;
  }
  // Lot P2s: how long the answer worked, for the line that closes it (steps with tools only).
  if (answer.steps !== undefined && answer.steps.length > 0) {
    answer.workedMs = boundedMs(now - answer.at - (end.waitedMs ?? 0));
  }
  conversation.updatedAt = now;
}

/** An answer left open by a window that closed: it is marked interrupted when read again. */
export function closeInterrupted(conversation: Conversation): boolean {
  let changed = false;
  for (const turn of conversation.turns) {
    if (turn.role === "assistant" && turn.state === "pending") {
      turn.state = "interrupted";
      changed = true;
    }
  }
  return changed;
}

/** The note under an answer: which stop sentence it gives, or why it ended early. */
export function noteOf(turn: AssistantTurn): AnswerNote {
  switch (turn.state) {
    case "stopped":
      return turn.stoppedWhile === "reading" ? "stoppedReading" : "stoppedAnswering";
    case "interrupted":
      return "interrupted";
    case "failed":
      return "failed";
    default:
      return turn.stepLimit === true
        ? "stepLimit"
        : turn.circles === true
          ? "circles"
          : turn.finish === "length"
            ? "lengthReached"
            : "none";
  }
}

/** The phase of a request: `reading` until the first event of the answer, then `answering`. */
export function phaseAfter(firstEventSeen: boolean): RequestPhase {
  return firstEventSeen ? "answering" : "reading";
}

/**
 * Lot P2k (D-058): a new conversation made of the turns before the user's message at `at` (a fork
 * from that message), copied so that nothing done in one changes the other. Its title is the
 * original's; the original is left as it is.
 */
export function forkConversation(
  conversation: Conversation,
  at: number,
  id: string,
  now: number,
): Conversation {
  return {
    id,
    title: conversation.title,
    createdAt: now,
    updatedAt: now,
    model: conversation.model,
    turns: structuredClone(conversation.turns.slice(0, Math.max(0, at))),
    // Lot P3: the role chosen stays with the copy.
    ...(conversation.role === undefined ? {} : { role: conversation.role }),
    // Lot P4a: and so does the reasoning level.
    ...(conversation.effort === undefined ? {} : { effort: conversation.effort }),
  };
}

/**
 * Lot P2k: cuts the conversation at the user's message at `at` (that message and every later turn
 * go); the turns before it stay as they are, so the places of their calls do not move.
 */
export function cutConversation(conversation: Conversation, at: number, now: number): void {
  conversation.turns.splice(Math.max(0, at));
  conversation.updatedAt = now;
}

/** A note's lists, each bounded to `MAX_NOTE_PATHS` paths of `MAX_NOTE_PATH_CHARS` at most. */
export function boundedNote(note: CheckpointNote): CheckpointNote {
  const bound = (paths: readonly string[]): string[] =>
    paths.filter((path) => path.length <= MAX_NOTE_PATH_CHARS).slice(0, MAX_NOTE_PATHS);
  return {
    kind: note.kind,
    back: bound(note.back),
    removed: bound(note.removed),
    changed: bound(note.changed),
    missing: bound(note.missing),
  };
}

/** Whether a note says anything (a list that is not empty, or a command that ran). */
export function noteSaysSomething(note: CheckpointNote): boolean {
  return (
    note.kind === "command" ||
    note.back.length + note.removed.length + note.changed.length + note.missing.length > 0
  );
}

/** Lot P5b: the note of a command that ran after the point the user went back to. */
export const COMMAND_NOTE: CheckpointNote = {
  kind: "command",
  back: [],
  removed: [],
  changed: [],
  missing: [],
};

/**
 * Whether a call ran a command that may have changed the project. The copy of an outside repository
 * (Lot P7b) runs in the same terminal and changes nothing there.
 */
export function ranCommand(call: Pick<ToolStep, "name" | "command">): boolean {
  return call.command !== undefined && call.name !== OPEN_REPOSITORY;
}

/**
 * Lot R4 (D-149, step 2 point 3): a command asked again, with nothing changed since it last ran.
 *
 * `coder-mini` ran `npm test` again with no file changed since the last run, 47 steps a run (R3,
 * lesson 201). A command that ended, passed or failed, and is asked again with the same spelling
 * of its spaces, when no edit, creation, deletion or move was accepted since and no other command
 * ran (a command may change files), is not asked and not run: the model reads the earlier result
 * with one line that says so. A command still running, in the background, stopped or of an unknown
 * end is never reused. Pure: it reads the answer's steps, the order they came in.
 */
/** The line before the earlier result: what the panel did and why, nothing about the user. */
export const RERUN_LEAD =
  "Not run again: no file was edited, created, deleted or moved since this command last ran. Its result then:";

/** The command a `run_command` step asked, as the model wrote it; `undefined` for another call. */
function commandOf(step: Pick<ToolStep, "name" | "arguments">): string | undefined {
  if (step.name !== RUN_COMMAND) {
    return undefined;
  }
  try {
    const parsed: unknown = JSON.parse(step.arguments);
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      const command = (parsed as { command?: unknown }).command;
      return typeof command === "string" ? command : undefined;
    }
  } catch {
    // Arguments that are not JSON ask nothing.
  }
  return undefined;
}

/** Whether a step's command ended with an exit code the panel read: the only ones reused. */
function endedCommand(step: ToolStep): boolean {
  return step.command === "passed" || step.command === "failed";
}

/**
 * The earlier run of `command` this answer may reuse: the last run of the same spelling that ended,
 * when after it no edit was accepted and no other command ran; `undefined` otherwise.
 */
export function earlierRun(rounds: readonly ToolRound[], command: string): ToolStep | undefined {
  const wanted = oneSpelling(command);
  let last: ToolStep | undefined;
  for (const round of rounds) {
    for (const step of round.calls) {
      if (step.status === "accepted") {
        // A file was edited, created, deleted or moved.
        last = undefined;
        continue;
      }
      const asked = commandOf(step);
      if (asked === undefined || !ranCommand(step)) {
        continue;
      }
      // A command that ran: the same one, ended, is the candidate; any other may have changed a file.
      last =
        oneSpelling(asked) === wanted && endedCommand(step) && step.result !== undefined
          ? step
          : undefined;
    }
  }
  return last;
}

/** What the model reads when the earlier result is given again. */
export function rerunResult(earlier: ToolStep): string {
  return `${RERUN_LEAD}\n${earlier.result ?? ""}`;
}

/**
 * Lot R4 (D-149, step 4e): a command stopped twice at the time limit and asked a third time with
 * nothing changed. `coder-mini` ran a test that never ended 22 times in one run of task 50, ten of
 * them in a row without a change, two thirds of the run's time. The first time may be a slow start
 * (a cache to fill), so it may be run a second time; the third is not run.
 */
export const TIMED_OUT_TWICE_RESULT =
  "Not run again: this command was stopped twice because it took too long, and no file was edited, created, deleted or moved since, so it would be stopped again. A test that never ends usually waits for a server, a thread or an input that nothing closes: read the test and the code it starts, change them, then run the command.";

/** Whether a step's command was stopped at the time limit. */
function timedOut(step: ToolStep): boolean {
  return step.command === "stopped" && (step.result ?? "").startsWith(TIMED_OUT_END);
}

/**
 * Whether `command`, in the same spelling, was stopped at the time limit at least twice since the
 * last accepted edit, creation, deletion or move, and since the last command that ended otherwise
 * (which may have changed a file). Pure, like `earlierRun`.
 */
export function timedOutTwice(rounds: readonly ToolRound[], command: string): boolean {
  return stopsOf(rounds, command, false).times >= 2;
}

/**
 * Lot R6 (D-151, D-150 point 8.3): the stops of `command` at the time limit that still count, and
 * with `acrossOneFile` the one file edited between them. Without it, as `timedOutTwice`: any
 * accepted change starts the count again. With it, one stop stays counted across edits of one and
 * the same file: such an edit lets the command through once, not twice (`coder-compact`, task 51:
 * seven stops in one run, around small edits of the same test file; D-149 point 12: "4e lets two
 * runs through after every change"). It is never refused for good: each edit gives one run. A
 * change of another file, a creation, a deletion or a move, and a command that ended by itself,
 * still start the count again.
 */
export function stopsOf(
  rounds: readonly ToolRound[],
  command: string,
  acrossOneFile: boolean,
): { times: number; file?: string } {
  const wanted = oneSpelling(command);
  let times = 0;
  let file: string | undefined;
  for (const round of rounds) {
    for (const step of round.calls) {
      if (step.status === "accepted") {
        const edited = acrossOneFile && times > 0 ? editedFileOf(step) : undefined;
        if (edited !== undefined && (file === undefined || plainPath(file) === plainPath(edited))) {
          // One stop stays counted: the edit lets one run through, not two.
          file = edited;
          times = 1;
        } else {
          times = 0;
          file = undefined;
        }
        continue;
      }
      const asked = commandOf(step);
      if (asked === undefined || !ranCommand(step)) {
        continue;
      }
      if (endedCommand(step) || step.command === "unknown") {
        // A command that ended by itself may have changed a file.
        times = 0;
        file = undefined;
      } else if (timedOut(step) && oneSpelling(asked) === wanted) {
        times += 1;
      }
    }
  }
  return file === undefined ? { times } : { times, file };
}

function plainPath(path: string): string {
  return path.trim().replace(/\\/g, "/").replace(/^\.\//, "").toLowerCase();
}

/** The file an accepted `propose_edit` changed when it existed before (never a creation). */
function editedFileOf(step: ToolStep): string | undefined {
  if (step.name !== "propose_edit") {
    return undefined;
  }
  try {
    const parsed: unknown = JSON.parse(step.arguments);
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      const { path, old_text: oldText } = parsed as { path?: unknown; old_text?: unknown };
      return typeof path === "string" &&
        path.trim() !== "" &&
        typeof oldText === "string" &&
        oldText !== ""
        ? path
        : undefined;
    }
  } catch {
    // Arguments that are not JSON name no file.
  }
  return undefined;
}

/** Lot R6: at most this many characters of the file's path in `timedOutAcrossResult`. */
const MAX_STOP_FILE_CHARS = 200;

/**
 * Lot R6: what the model reads when a run is refused across an edit of one file: the true reason
 * (that edit did not make the command end) and the way out.
 */
export function timedOutAcrossResult(file: string): string {
  return `Not run again: this command was stopped because it took too long before and after the edit of ${file.slice(0, MAX_STOP_FILE_CHARS)}, and nothing changed since its last stop, so it would be stopped again. A test that never ends usually waits for a server, a thread or an input that nothing closes: find what stays open in the test and the code it starts and close it, then run the command.`;
}

/** Lot P5b: whether a command started in an answer after the turn at `index`. */
export function commandRanAfter(conversation: Conversation, index: number): boolean {
  return conversation.turns.some(
    (turn, place) =>
      place > index &&
      turn.role === "assistant" &&
      (turn.steps ?? []).some((round) => round.calls.some(ranCommand)),
  );
}

/**
 * Lot P2k: keeps a checkpoint note on the conversation's last answer, where the next message's
 * request reads it. Returns `false` when no answer is left (the caller then keeps it for the next
 * message).
 */
export function addNote(conversation: Conversation, note: CheckpointNote): boolean {
  const last = conversation.turns[conversation.turns.length - 1];
  if (last?.role !== "assistant" || last.state === "pending") {
    return false;
  }
  last.notes = [...(last.notes ?? []), boundedNote(note)].slice(-MAX_CHECKPOINT_NOTES);
  return true;
}
