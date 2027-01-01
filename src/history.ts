/**
 * The format of the saved conversations of the chat panel (decision D-027). Pure.
 * One JSON file per conversation, and an index of their titles and dates, which is only a cache:
 * it is rebuilt from the conversation files whenever it disagrees with them. Reading is strict: a
 * file of another shape or of a newer format is "unreadable" and is left on disk untouched.
 */
import { parseClaimFaults, parseClaimRecord } from "./claims";
import { parseOpenRequirements } from "./verify";
import {
  isFailureReason,
  isLicenceDate,
  isLicenceReason,
  isMachineCode,
  type LicenceFacts,
  type OverflowNumbers,
} from "./codes";
import { isCommandState, parseBackgroundEnds } from "./commands";
import {
  FOCUS_KINDS,
  IMAGE_NAME_PATTERN,
  MAX_CHECKPOINT_NOTES,
  MAX_MENTION_ENTRY_CHARS,
  MAX_NOTE_PATHS,
  MAX_NOTE_PATH_CHARS,
  MAX_REASONING_CHARS,
  MAX_RECORDED_MS,
  MAX_SAVED_MENTIONS,
  imagesOf,
  type AnswerState,
  type AssistantTurn,
  type CheckpointNote,
  type Conversation,
  type ImageAttachment,
  type MentionRecord,
  type MentionState,
  type QueuedMessage,
  type RoundFocus,
  type ToolRound,
  type ToolStep,
  type ToolStepStatus,
  type Turn,
  type UserTurn,
} from "./conversation";
import { isMode, type SavedEdit } from "./modes";
import { LEVEL_PATTERN } from "./models";
import {
  ALIAS_PATTERN,
  CONVERSATION_ID_PATTERN,
  MAX_MESSAGE_CHARS,
  MAX_QUEUED_MESSAGES,
  ROLE_ID_PATTERN,
} from "./protocol";
import { MAX_PLAN_CHARS } from "./plans";
import { ASK_USER, readQuestionAnswer } from "./questions";
import { isTableMissing, readCardTable } from "./tables";
import { IMAGE_EXTENSIONS, MAX_IMAGE_BYTES, isImageMediaType } from "./workspace";

/**
 * The format this version writes for a conversation without images. A file with a higher number
 * is not read. Format 2 (Lot P0b) adds the steps an answer took with tools; a file of format 1 is
 * still read (it has none).
 */
export const HISTORY_FORMAT = 2;
/**
 * The format of a conversation that holds images (Lot P2a): the images of a user message and of a
 * `view_image` call (their names; the bytes are files of their own, kept by the store). Only such
 * a file is written in format 3, so a conversation without images stays readable by version 0.5.0,
 * and an older version reports one with images unreadable instead of dropping them. Reading is
 * strict both ways: a format 3 file without images, or an older one with images, is refused.
 */
export const HISTORY_FORMAT_WITH_IMAGES = 3;
/** The formats this version reads. */
export const READABLE_FORMATS: readonly number[] = [1, 2, 3];
/** The most images one saved user message may name. */
const MAX_SAVED_IMAGES_PER_TURN = 64;
/** The format of the index, which did not change with the conversations' format 2. */
export const INDEX_FORMAT = 1;
/** The longest call id, tool name, arguments' text and note of a saved tool call. */
const MAX_CALL_ID_CHARS = 256;
const MAX_NOTE_CHARS = 200;
const TOOL_STATUSES: readonly ToolStepStatus[] = [
  "done",
  "failed",
  "accepted",
  "rejected",
  "stopped",
];
/** The longest text of one turn that is read back, in characters. */
export const MAX_TURN_CHARS = 16_000_000;

export interface ConversationSummary {
  id: string;
  title: string;
  updatedAt: number;
}

const STATES: readonly AnswerState[] = ["pending", "complete", "stopped", "failed", "interrupted"];

type Loose = Record<string, unknown>;

function asRecord(value: unknown): Loose | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Loose)
    : undefined;
}

function isTime(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isText(value: unknown, max: number): value is string {
  return typeof value === "string" && value.length <= max;
}

export function isConversationId(value: unknown): value is string {
  return typeof value === "string" && CONVERSATION_ID_PATTERN.test(value);
}

function isAlias(value: unknown): value is string {
  return typeof value === "string" && ALIAS_PATTERN.test(value);
}

function readOverflow(value: unknown): OverflowNumbers | undefined {
  const record = asRecord(value);
  if (record?.["kind"] === "tokens") {
    const estimatedTokens = record["estimatedTokens"];
    const contextWindow = record["contextWindow"];
    return isCount(estimatedTokens) && isCount(contextWindow)
      ? { kind: "tokens", estimatedTokens, contextWindow }
      : undefined;
  }
  if (record?.["kind"] === "chars") {
    const chars = record["chars"];
    const limit = record["limit"];
    return isCount(chars) && isCount(limit) ? { kind: "chars", chars, limit } : undefined;
  }
  if (record?.["kind"] === "window") {
    const contextWindow = record["contextWindow"];
    return isCount(contextWindow) ? { kind: "window", contextWindow } : undefined;
  }
  return undefined;
}

/** One saved image (format 3), strictly: its name's ending must match its type. */
function readImage(value: unknown): ImageAttachment | undefined {
  const record = asRecord(value);
  const name = record?.["name"];
  const mediaType = record?.["mediaType"];
  const bytes = record?.["bytes"];
  if (
    typeof name !== "string" ||
    !IMAGE_NAME_PATTERN.test(name) ||
    !isImageMediaType(mediaType) ||
    !name.endsWith(`.${IMAGE_EXTENSIONS[mediaType]}`) ||
    !isCount(bytes) ||
    bytes > MAX_IMAGE_BYTES
  ) {
    return undefined;
  }
  return { name, mediaType, bytes };
}

function readTurn(value: unknown): Turn | undefined {
  const record = asRecord(value);
  if (record === undefined || !isTime(record["at"]) || !isText(record["text"], MAX_TURN_CHARS)) {
    return undefined;
  }
  const at = record["at"];
  const text = record["text"];
  if (record["role"] === "user") {
    const turn: UserTurn = { role: "user", text, at };
    if (record["images"] !== undefined) {
      const list = record["images"];
      if (!Array.isArray(list) || list.length === 0 || list.length > MAX_SAVED_IMAGES_PER_TURN) {
        return undefined;
      }
      const images: ImageAttachment[] = [];
      for (const item of list) {
        const image = readImage(item);
        if (image === undefined) {
          return undefined;
        }
        images.push(image);
      }
      turn.images = images;
    }
    // Lot P2t: the mode of the message; an unknown value (or `manual`) is dropped, so the message
    // reads as manual. A version before Lot P2t ignores the field.
    const mode = record["mode"];
    if (isMode(mode) && mode !== "manual") {
      turn.mode = mode;
    }
    const notes = readNotes(record["notes"]);
    if (notes !== undefined) {
      turn.notes = notes;
    }
    // Lot P2f: the references of the message; a value of another shape is dropped whole.
    const mentions = readMentions(record["mentions"]);
    if (mentions !== undefined) {
      turn.mentions = mentions;
    }
    return turn;
  }
  if (record["role"] !== "assistant" || !isAlias(record["model"])) {
    return undefined;
  }
  const state = STATES.find((candidate) => candidate === record["state"]);
  if (state === undefined) {
    return undefined;
  }
  const turn: AssistantTurn = { role: "assistant", text, at, model: record["model"], state };
  const stoppedWhile = record["stoppedWhile"];
  if (stoppedWhile === "reading" || stoppedWhile === "answering") {
    turn.stoppedWhile = stoppedWhile;
  }
  if (isMachineCode(record["code"])) {
    turn.code = record["code"];
  }
  const overflow = readOverflow(record["overflow"]);
  if (overflow !== undefined) {
    turn.overflow = overflow;
  }
  if (record["finish"] === "length") {
    turn.finish = "length";
  }
  for (const field of ["promptTokens", "completionTokens", "durationMs", "firstMs"] as const) {
    const count = record[field];
    if (isCount(count)) {
      turn[field] = count;
    }
  }
  if (record["stepLimit"] === true) {
    turn.stepLimit = true;
  }
  // Lot P2d: how many requests were sent again.
  const resends = record["resends"];
  if (isCount(resends) && resends > 0) {
    turn.resends = resends;
  }
  // Lot P2d: the summary written during this answer; a value of another shape is dropped (the
  // requests then send the turns it covered, as version 0.8.0 does).
  const summary = asRecord(record["summary"]);
  if (
    summary !== undefined &&
    isText(summary["text"], MAX_TURN_CHARS) &&
    summary["text"] !== "" &&
    isCount(summary["turns"]) &&
    summary["turns"] >= 2 &&
    summary["turns"] % 2 === 0
  ) {
    turn.summary = { text: summary["text"], turns: summary["turns"] };
    // Lot P2k: a summary the user asked for (Summarize up to here).
    if (summary["asked"] === true) {
      turn.summary.asked = true;
    }
  }
  if (record["steps"] !== undefined) {
    const steps = readSteps(record["steps"]);
    if (steps === undefined) {
      return undefined;
    }
    turn.steps = steps;
  }
  // Lot P2r: the reasoning, the failure's kind, the steps tried again, the end in circles and the
  // summary of the answer's own first steps. Each is optional and read strictly: a value of
  // another shape is dropped and the file is still read, so 0.9.0 reads a 0.10.0 file and the
  // format stays 2.
  const reasoning = readReasoning(record["reasoning"]);
  if (reasoning !== undefined) {
    turn.reasoning = reasoning;
  }
  if (state === "failed" && isFailureReason(record["failure"])) {
    turn.failure = record["failure"];
  }
  // Lot P4l: a refusal for want of a licence keeps its reason, and the end date of `ended`; each
  // read strictly, a value of another shape dropped (the general sentence is then shown).
  const licence = asRecord(record["licence"]);
  if (state === "failed" && turn.code === "licence_required" && licence !== undefined) {
    const kept: LicenceFacts = {};
    if (isLicenceReason(licence["reason"])) {
      kept.reason = licence["reason"];
      if (kept.reason === "ended" && isLicenceDate(licence["validUntil"])) {
        kept.validUntil = licence["validUntil"];
      }
    }
    if (Object.keys(kept).length > 0) {
      turn.licence = kept;
    }
  }
  const retries = record["retries"];
  if (isCount(retries) && retries > 0) {
    turn.retries = retries;
  }
  if (record["circles"] === true) {
    turn.circles = true;
  }
  const stepsSummary = asRecord(record["stepsSummary"]);
  const rounds = stepsSummary?.["rounds"];
  if (
    stepsSummary !== undefined &&
    isText(stepsSummary["text"], MAX_TURN_CHARS) &&
    stepsSummary["text"] !== "" &&
    isCount(rounds) &&
    rounds >= 1 &&
    rounds <= (turn.steps?.length ?? 0)
  ) {
    turn.stepsSummary = { text: stepsSummary["text"], rounds };
  }
  // Lot P2s: how long the answer worked, for the line that closes it; dropped when malformed.
  const workedMs = readMs(record["workedMs"]);
  if (workedMs !== undefined && turn.steps !== undefined && turn.steps.length > 0) {
    turn.workedMs = workedMs;
  }
  // Lot P4f: where the answer's time went; all four durations or nothing.
  const timings = asRecord(record["timings"]);
  const waitedMs = readMs(timings?.["waitedMs"]);
  const readingMs = readMs(timings?.["readMs"]);
  const thoughtMs = readMs(timings?.["thoughtMs"]);
  const wroteMs = readMs(timings?.["wroteMs"]);
  if (
    waitedMs !== undefined &&
    readingMs !== undefined &&
    thoughtMs !== undefined &&
    wroteMs !== undefined
  ) {
    turn.timings = { waitedMs, readMs: readingMs, thoughtMs, wroteMs };
  }
  // Lot P2k: the checkpoint notes after this answer.
  const notes = readNotes(record["notes"]);
  if (notes !== undefined && state !== "pending") {
    turn.notes = notes;
  }
  // Lot P7g: the commands in the background that ended after this answer.
  const ends = parseBackgroundEnds(record["backgroundEnds"]);
  if (ends !== undefined && state !== "pending") {
    turn.backgroundEnds = ends;
  }
  // Lot P8e (D-099): why exact figures were not offered; another value is dropped.
  if (isTableMissing(record["tablesMissing"])) {
    turn.tablesMissing = record["tablesMissing"];
  }
  // Lot P8f (D-100): the plan's text as the user changed it, dropped when it is not one.
  const planText = record["planText"];
  if (state === "complete" && isText(planText, MAX_PLAN_CHARS) && planText.trim() !== "") {
    turn.planText = planText;
  }
  // Lot M1 (D-137): what the answer's claims came to; dropped when malformed.
  const claims = parseClaimRecord(record["claims"]);
  if (claims !== undefined && state !== "pending") {
    turn.claims = claims;
  }
  // Lot M2 (D-138): the mission's index; dropped when it is not one.
  const mission = record["mission"];
  if (typeof mission === "number" && Number.isSafeInteger(mission) && mission >= 0) {
    turn.mission = mission;
  }
  return turn;
}

const MENTION_KINDS: readonly string[] = [
  "file",
  "folder",
  "image",
  "document",
  "binary",
  "outside",
  "instructions",
  "command",
  // Lot P2g: the editor's context of the message (a version before 0.18.0 drops the message's
  // records whole and sends it without them).
  "selection",
  "open_file",
  // Lot P7g: the last command of a user's terminal.
  "terminal",
];
const MENTION_STATES: readonly string[] = ["whole", "excerpt", "pointer", "outside"];

/**
 * Lot P2f (D-062): the references of a user turn, strictly. A value of another shape (a record with
 * a wrong type, an unknown kind or state, too many records) is dropped whole: the file is still
 * read, the message shows no marks and its requests send no block; the format stays 2, and a
 * version before 0.17.0 ignores the field and sends the message without the block.
 */
function readMentions(value: unknown): MentionRecord[] | undefined {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_SAVED_MENTIONS) {
    return undefined;
  }
  const out: MentionRecord[] = [];
  for (const item of value) {
    const record = asRecord(item);
    if (record === undefined) {
      return undefined;
    }
    const { label, kind, state, header } = record;
    if (
      !isText(label, 2000) ||
      typeof kind !== "string" ||
      !MENTION_KINDS.includes(kind) ||
      typeof state !== "string" ||
      !MENTION_STATES.includes(state) ||
      !isText(header, MAX_MENTION_ENTRY_CHARS)
    ) {
      return undefined;
    }
    const mention: MentionRecord = {
      label,
      kind: kind as MentionRecord["kind"],
      state: state as MentionState,
      header,
    };
    const body = record["body"];
    if (body !== undefined) {
      if (!isText(body, MAX_MENTION_ENTRY_CHARS)) {
        return undefined;
      }
      mention.body = body;
    }
    const place = record["path"];
    if (place !== undefined) {
      if (!isText(place, 1100)) {
        return undefined;
      }
      mention.path = place;
    }
    const line = record["line"];
    if (line !== undefined) {
      if (!isCount(line) || line < 1) {
        return undefined;
      }
      mention.line = line;
    }
    if (record["unsaved"] === true) {
      mention.unsaved = true;
    }
    out.push(mention);
  }
  return out;
}

/**
 * Lot P2k: the checkpoint notes of a turn, strictly: a value of another shape is dropped whole (the
 * file is still read, and the format stays 2; a version before 0.14.0 ignores the field).
 */
function readNotes(value: unknown): CheckpointNote[] | undefined {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_CHECKPOINT_NOTES) {
    return undefined;
  }
  const notes: CheckpointNote[] = [];
  for (const item of value) {
    const record = asRecord(item);
    const kind = record?.["kind"];
    if (record === undefined || (kind !== "rewind" && kind !== "kept" && kind !== "command")) {
      return undefined;
    }
    const lists = (["back", "removed", "changed", "missing"] as const).map((key) =>
      readPaths(record[key]),
    );
    const [back, removed, changed, missing] = lists;
    if (
      back === undefined ||
      removed === undefined ||
      changed === undefined ||
      missing === undefined
    ) {
      return undefined;
    }
    notes.push({ kind, back, removed, changed, missing });
  }
  return notes;
}

function readPaths(value: unknown): string[] | undefined {
  if (!Array.isArray(value) || value.length > MAX_NOTE_PATHS) {
    return undefined;
  }
  return value.every((path) => isText(path, MAX_NOTE_PATH_CHARS) && path !== "")
    ? (value as string[])
    : undefined;
}

/** A saved time (Lot P2s): a whole number of milliseconds within what the panel records. */
function readMs(value: unknown): number | undefined {
  return isCount(value) && value <= MAX_RECORDED_MS ? value : undefined;
}

/** A saved reasoning (Lot P2r): a non-empty text no longer than the panel keeps, else nothing. */
function readReasoning(value: unknown): string | undefined {
  return isText(value, MAX_REASONING_CHARS) && value !== "" ? value : undefined;
}

/** The steps an answer took with tools (format 2), strictly: one wrong field refuses the file. */
function readSteps(value: unknown): ToolRound[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const rounds: ToolRound[] = [];
  for (const item of value) {
    const record = asRecord(item);
    if (record === undefined || !isText(record["text"], MAX_TURN_CHARS)) {
      return undefined;
    }
    if (!Array.isArray(record["calls"])) {
      return undefined;
    }
    const calls: ToolStep[] = [];
    for (const entry of record["calls"]) {
      const call = readCall(entry);
      if (call === undefined) {
        return undefined;
      }
      calls.push(call);
    }
    const round: ToolRound = { text: record["text"], calls };
    const reasoning = readReasoning(record["reasoning"]);
    if (reasoning !== undefined) {
      round.reasoning = reasoning;
    }
    // Lot P2s: the step's time, dropped when malformed (the file stays readable).
    const ms = readMs(record["ms"]);
    if (ms !== undefined) {
      round.ms = ms;
    }
    // Lot P4d: the user's text that joined after this step, dropped when malformed.
    const joined = record["joined"];
    if (isText(joined, MAX_TURN_CHARS) && joined.trim() !== "") {
      round.joined = joined;
    }
    // Lot M1 (D-137): an answer sent back once to be corrected, only on a step with no call;
    // dropped when malformed.
    const correction = record["correction"];
    if (calls.length === 0 && isText(correction, MAX_TURN_CHARS) && correction !== "") {
      round.correction = correction;
      const faults = parseClaimFaults(record["claims"]);
      if (faults !== undefined && faults.length > 0) {
        round.claims = faults;
      }
      // Lot R6 (D-151): a mission's answer sent back with something open; dropped when malformed.
      const open = parseOpenRequirements(record["open"]);
      if (open !== undefined) {
        round.open = open;
      }
    }
    // Lot M3 (D-139): the editor's message after a mission's test step, only on a step with no
    // call; dropped when malformed.
    const nextStep = record["nextStep"];
    if (calls.length === 0 && isText(nextStep, MAX_TURN_CHARS) && nextStep !== "") {
      round.nextStep = nextStep;
      // Lot M4 (D-140): the step the orchestrator opened; dropped when malformed.
      const focus = asRecord(record["focus"]);
      const kind = focus?.["kind"];
      const requirement = focus?.["requirement"];
      if (
        (FOCUS_KINDS as readonly unknown[]).includes(kind) &&
        (requirement === undefined ||
          (typeof requirement === "string" && /^R[1-9]\d{0,2}$/.test(requirement)))
      ) {
        round.focus = {
          kind: kind as RoundFocus["kind"],
          ...(requirement === undefined ? {} : { requirement }),
        };
      }
    }
    rounds.push(round);
  }
  return rounds;
}

function readCall(value: unknown): ToolStep | undefined {
  const record = asRecord(value);
  if (
    record === undefined ||
    !isText(record["id"], MAX_CALL_ID_CHARS) ||
    !isText(record["name"], MAX_CALL_ID_CHARS) ||
    !isText(record["arguments"], MAX_TURN_CHARS)
  ) {
    return undefined;
  }
  const call: ToolStep = { id: record["id"], name: record["name"], arguments: record["arguments"] };
  const result = record["result"];
  if (result !== undefined) {
    if (!isText(result, MAX_TURN_CHARS)) {
      return undefined;
    }
    call.result = result;
  }
  const status = TOOL_STATUSES.find((candidate) => candidate === record["status"]);
  if (status !== undefined) {
    call.status = status;
  }
  if (isText(record["note"], MAX_NOTE_CHARS)) {
    call.note = record["note"];
  }
  if (record["image"] !== undefined) {
    const image = readImage(record["image"]);
    if (image === undefined) {
      return undefined;
    }
    call.image = image;
  }
  // Lot P5b: what became of a command, dropped when it is not one of the known words.
  if (isCommandState(record["command"])) {
    call.command = record["command"];
  }
  // Lot P7g: the number of a command that went to the background.
  const background = record["background"];
  if (
    call.command === "background" &&
    typeof background === "number" &&
    Number.isSafeInteger(background) &&
    background > 0
  ) {
    call.background = background;
  }
  // Lot P6d: the refused changes of an accepted edit, dropped when it is not a count.
  const refused = record["refused"];
  if (typeof refused === "number" && Number.isSafeInteger(refused) && refused > 0) {
    call.refused = refused;
  }
  // Lot P6c: the figures of a calculation, dropped when they cannot be drawn.
  const table = readCardTable(record["table"]);
  if (table !== undefined) {
    call.table = table;
  }
  // Lot P8f: what the user answered to a question, dropped when it is not one of its shapes.
  const answer = call.name === ASK_USER ? readQuestionAnswer(record["answer"]) : undefined;
  if (answer !== undefined) {
    call.answer = answer;
  }
  return call;
}

/** The conversation of a file's text, or `undefined` when the file cannot be read as one. */
export function parseConversation(text: string): Conversation | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  const record = asRecord(parsed);
  if (
    record === undefined ||
    !READABLE_FORMATS.includes(record["format"] as number) ||
    !isConversationId(record["id"]) ||
    !isText(record["title"], 1000) ||
    !isTime(record["createdAt"]) ||
    !isTime(record["updatedAt"]) ||
    !Array.isArray(record["turns"])
  ) {
    return undefined;
  }
  const model = record["model"];
  if (model !== undefined && model !== null && !isAlias(model)) {
    return undefined;
  }
  // Lot P3: the role's id, read as strictly as the catalogue's (contract section 4).
  const role = record["role"];
  if (role !== undefined && (typeof role !== "string" || !ROLE_ID_PATTERN.test(role))) {
    return undefined;
  }
  const turns: Turn[] = [];
  for (const item of record["turns"]) {
    const turn = readTurn(item);
    if (turn === undefined) {
      return undefined;
    }
    turns.push(turn);
  }
  // A summary covers only turns before its own answer.
  turns.forEach((turn, index) => {
    if (turn.role === "assistant" && turn.summary !== undefined && turn.summary.turns >= index) {
      delete turn.summary;
    }
  });
  const conversation: Conversation = {
    id: record["id"],
    title: record["title"],
    createdAt: record["createdAt"],
    updatedAt: record["updatedAt"],
    model: typeof model === "string" ? model : undefined,
    turns,
  };
  if (typeof role === "string") {
    conversation.role = role;
  }
  // Lot P4a: the reasoning level, one lower-case word; anything else is dropped, never refused.
  const effort = record["effort"];
  if (typeof effort === "string" && LEVEL_PATTERN.test(effort)) {
    conversation.effort = effort;
  }
  // Lot P4d: the messages queued and not sent yet; a malformed list is dropped, never refused.
  const queued = readQueued(record["queued"]);
  if (queued !== undefined) {
    conversation.queued = queued;
  }
  return formatOf(conversation) === record["format"] ||
    (record["format"] === 1 && imagesOf(conversation).length === 0)
    ? conversation
    : undefined;
}

/**
 * Lot P4d: the saved queue: at most `MAX_QUEUED_MESSAGES` entries, each a text of 1 to
 * `MAX_MESSAGE_CHARS` characters, not blank, and its time; `undefined` for anything else.
 */
function readQueued(value: unknown): QueuedMessage[] | undefined {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_QUEUED_MESSAGES) {
    return undefined;
  }
  const queued: QueuedMessage[] = [];
  for (const item of value) {
    const entry = asRecord(item);
    const text = entry?.["text"];
    const at = entry?.["at"];
    if (
      !isText(text, MAX_MESSAGE_CHARS) ||
      text.trim() === "" ||
      !isTime(at) ||
      Object.keys(entry ?? {}).length !== 2
    ) {
      return undefined;
    }
    queued.push({ text, at });
  }
  return queued;
}

/** The format a conversation is written in: 3 when it holds images, 2 otherwise. */
function formatOf(conversation: Conversation): number {
  return imagesOf(conversation).length > 0 ? HISTORY_FORMAT_WITH_IMAGES : HISTORY_FORMAT;
}

/** The text of a conversation's file. */
export function serializeConversation(conversation: Conversation): string {
  return JSON.stringify({
    format: formatOf(conversation),
    id: conversation.id,
    title: conversation.title,
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
    model: conversation.model ?? null,
    turns: conversation.turns,
    // Lot P3: written only when a role is chosen, so a file without one is as before.
    ...(conversation.role === undefined ? {} : { role: conversation.role }),
    // Lot P4a: written only when a level is chosen.
    ...(conversation.effort === undefined ? {} : { effort: conversation.effort }),
    // Lot P4d: written only while messages wait.
    ...(conversation.queued === undefined || conversation.queued.length === 0
      ? {}
      : { queued: conversation.queued }),
  });
}

export function summaryOf(conversation: Conversation): ConversationSummary {
  return { id: conversation.id, title: conversation.title, updatedAt: conversation.updatedAt };
}

/** Newest first; a tie is broken by the id, so the order is stable. */
export function sortSummaries(entries: readonly ConversationSummary[]): ConversationSummary[] {
  return [...entries].sort((a, b) => b.updatedAt - a.updatedAt || (a.id < b.id ? -1 : 1));
}

/** The entries of the index file, or `undefined` when it cannot be read. */
export function parseIndex(text: string): ConversationSummary[] | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  const record = asRecord(parsed);
  if (record?.["format"] !== INDEX_FORMAT || !Array.isArray(record["entries"])) {
    return undefined;
  }
  const entries: ConversationSummary[] = [];
  for (const item of record["entries"]) {
    const entry = asRecord(item);
    if (
      entry === undefined ||
      !isConversationId(entry["id"]) ||
      !isText(entry["title"], 1000) ||
      !isTime(entry["updatedAt"])
    ) {
      return undefined;
    }
    entries.push({ id: entry["id"], title: entry["title"], updatedAt: entry["updatedAt"] });
  }
  return entries;
}

export function serializeIndex(entries: readonly ConversationSummary[]): string {
  return JSON.stringify({ format: INDEX_FORMAT, entries: sortSummaries(entries) });
}

/**
 * Lot P2k (D-058): the format of a conversation's checkpoints, a file of its own beside the
 * conversation's (`<id>.checkpoints.json`): the record of each edit the panel applied, which a
 * conversation file never holds, so the conversations' format stays 2 and a version before 0.14.0
 * never reads it. A file of another shape or another format is not read: its edits then count as
 * not kept.
 */
export const CHECKPOINT_FORMAT = 1;
/** The most edits one checkpoint file may name, and the longest path it keeps. */
const MAX_SAVED_EDITS = 100_000;
const MAX_SAVED_PATH_CHARS = 4096;
const DIGEST = /^[0-9a-f]{64}$/;

/** An absolute path on macOS, Linux or Windows (no folder is ever named relatively here). */
function isAbsolutePath(value: unknown): value is string {
  return (
    isText(value, MAX_SAVED_PATH_CHARS) &&
    !value.includes("\0") &&
    (value.startsWith("/") || /^[A-Za-z]:[\\/]/.test(value) || value.startsWith("\\\\"))
  );
}

/**
 * One record of the file. `operation`: read from the list `operations` (Lot P7f), which also takes
 * a deleted or moved file and a record that is one part of a call's several.
 */
function readSavedEdit(value: unknown, operation = false): SavedEdit | undefined {
  const record = asRecord(value);
  if (record === undefined) {
    return undefined;
  }
  const { turn, round, call, absolute, kind, start, oldText, newText } = record;
  const { afterLength, afterDigest, beforeLength, beforeDigest, display } = record;
  const { to, toDisplay, part } = record;
  if (
    !isCount(turn) ||
    turn < 1 ||
    !isCount(round) ||
    !isCount(call) ||
    !isAbsolutePath(absolute) ||
    (kind !== "create" &&
      kind !== "edit" &&
      (!operation || (kind !== "delete" && kind !== "move"))) ||
    // Lot P7f: a deleted file keeps its whole text and wrote nothing; a move keeps no text.
    (kind === "delete" && (start !== 0 || newText !== "" || afterLength !== 0)) ||
    (kind === "move" && (!isAbsolutePath(to) || start !== 0 || oldText !== "" || newText !== "")) ||
    (operation && part !== undefined && !isCount(part)) ||
    !isCount(start) ||
    !isText(oldText, MAX_TURN_CHARS) ||
    !isText(newText, MAX_TURN_CHARS) ||
    !isCount(afterLength) ||
    typeof afterDigest !== "string" ||
    !DIGEST.test(afterDigest)
  ) {
    return undefined;
  }
  const edit: SavedEdit = {
    turn,
    round,
    call,
    absolute,
    kind,
    start,
    oldText,
    newText,
    afterLength,
    afterDigest,
  };
  if (isText(display, MAX_SAVED_PATH_CHARS) && display !== "") {
    edit.display = display;
  }
  if (isCount(beforeLength) && typeof beforeDigest === "string" && DIGEST.test(beforeDigest)) {
    edit.beforeLength = beforeLength;
    edit.beforeDigest = beforeDigest;
  }
  if (kind === "move" && typeof to === "string") {
    edit.to = to;
    if (isText(toDisplay, MAX_SAVED_PATH_CHARS) && toDisplay !== "") {
      edit.toDisplay = toDisplay;
    }
  }
  if (operation && isCount(part)) {
    edit.part = part;
  }
  return edit;
}

/**
 * Lot P7f (D-093): whether a record goes in the list every version reads (`edits`): an edit or a
 * creation that is its call's only record, which a version before 0.34.0 reads exactly as this
 * one. A deleted or moved file, and each file of a rename, goes in `operations`, which those
 * versions do not read, so that they keep reading the rest (the format stays 1).
 */
function isPlainEdit(edit: SavedEdit): boolean {
  return (edit.kind === "create" || edit.kind === "edit") && edit.part === undefined;
}

/** The edits of a checkpoint file of conversation `id`, or `undefined` when it cannot be read. */
export function parseCheckpoints(text: string, id: string): SavedEdit[] | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  const record = asRecord(parsed);
  const list = record?.["edits"];
  // Lot P7f: absent in a file written before 0.34.0, or with no such record.
  const operations = record?.["operations"] ?? [];
  if (
    record?.["format"] !== CHECKPOINT_FORMAT ||
    record["id"] !== id ||
    !Array.isArray(list) ||
    !Array.isArray(operations) ||
    list.length + operations.length > MAX_SAVED_EDITS
  ) {
    return undefined;
  }
  const edits: SavedEdit[] = [];
  for (const [items, operation] of [
    [list, false],
    [operations, true],
  ] as const) {
    for (const item of items) {
      const edit = readSavedEdit(item, operation);
      if (edit === undefined) {
        return undefined;
      }
      edits.push(edit);
    }
  }
  if (operations.length === 0) {
    return edits;
  }
  // The two lists back in the order the records were made: by answer, step, call and part.
  return edits.sort(
    (a, b) =>
      a.turn - b.turn || a.round - b.round || a.call - b.call || (a.part ?? 0) - (b.part ?? 0),
  );
}

/**
 * The text of a conversation's checkpoint file. Lot P7f (D-093): the records an older version
 * cannot read go in `operations` (`isPlainEdit`), present only when there is one, so that a file
 * without them is written byte for byte as before.
 */
export function serializeCheckpoints(id: string, edits: readonly SavedEdit[]): string {
  const operations = edits.filter((edit) => !isPlainEdit(edit));
  if (operations.length === 0) {
    return JSON.stringify({ format: CHECKPOINT_FORMAT, id, edits });
  }
  return JSON.stringify({
    format: CHECKPOINT_FORMAT,
    id,
    edits: edits.filter(isPlainEdit),
    operations,
  });
}
