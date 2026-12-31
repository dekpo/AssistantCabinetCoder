/**
 * Lot M2 (`docs/MISSION-PLAN.md` sections 3.2 and 4, D-138): the mission ledger. A user's message
 * that asks for work becomes a mission: the request kept verbatim, cut into sentences by a
 * deterministic splitter, and the requirements a decomposition request found in it, each with its
 * state. The panel, not the model, keeps the ledger: the model proposes the requirements once, and
 * every request of the mission carries the ledger's state, built here from the ledger only (never
 * from a summary the model wrote).
 *
 * Pure: no file, no clock, no network. The session sends the decomposition request and saves the
 * ledger through `store.ts`; everything it decides comes from the functions below.
 *
 * Rules held by tests (`test/ledger.test.ts`):
 * - a requirement is never removed; `deferred` needs the user;
 * - `verified` is never set by the model, and only with a passed evidence after the last edit and
 *   no failed one after it;
 * - a `must` requirement in any state but `verified` or `deferred` keeps the mission unfinished;
 * - every text is bounded (`MAX_REQUIREMENTS` 30 and the limits below).
 */
import type { ChatBody, RequestMessage } from "./conversation";
import { isProfileName, type ProfileName } from "./profiles";

// --- Bounds --------------------------------------------------------------------------------------

/** The format of `<id>.mission.json`. */
export const MISSION_FORMAT = 1;
/** The most requirements one mission holds. */
export const MAX_REQUIREMENTS = 30;
/** The longest requirement's text, in characters. */
export const MAX_REQUIREMENT_CHARS = 500;
/** The most items of what "done" means for one requirement, and the longest item. */
export const MAX_ACCEPTANCE = 6;
export const MAX_ACCEPTANCE_CHARS = 300;
/** The most paths one requirement names, and the longest path. */
export const MAX_FILES = 20;
export const MAX_PATH_CHARS = 300;
/** The longest request a mission keeps verbatim, in characters (a longer one is cut at its end). */
export const MAX_REQUEST_CHARS = 20_000;
/** The most sentences the splitter gives (the rest joins the last), and the longest one. */
export const MAX_SENTENCES = 60;
export const MAX_SENTENCE_CHARS = 2_000;
/** The most decisions one mission keeps (the oldest go first), and the longest one. */
export const MAX_DECISIONS = 50;
export const MAX_DECISION_CHARS = 2_000;
/** The longest note of a requirement (why blocked or deferred). */
export const MAX_NOTE_CHARS = 500;
/** The most evidence one requirement keeps (the oldest go first), and the longest output's end. */
export const MAX_EVIDENCE = 20;
export const MAX_OUTPUT_TAIL_CHARS = 2_000;
/** The most missions one conversation's file keeps (the oldest go first). */
export const MAX_MISSIONS = 50;
/** From this many requirements the user approves the mission before it starts (D-134). */
export const APPROVAL_FROM = 3;
/** The mission state takes at most this part of the window, at the guard's characters per token. */
export const MISSION_SHARE = 8;
/** The decomposition is asked at most this many times (one retry after a malformed answer). */
export const MAX_DECOMPOSITION_TRIES = 2;

// --- The data model (section 3.2 of the plan) ----------------------------------------------------

export const MISSION_STATES = ["proposed", "running", "gate", "done", "stopped"] as const;
export type MissionState = (typeof MISSION_STATES)[number];

export const REQUIREMENT_STATES = [
  "pending",
  "in_progress",
  "implemented",
  "verified",
  "blocked",
  "deferred",
] as const;
export type RequirementState = (typeof REQUIREMENT_STATES)[number];

export const PRIORITIES = ["must", "should"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const CHECKS = ["tests", "build", "lint", "types"] as const;
export type VerificationCheck = (typeof CHECKS)[number];

export type VerificationKind =
  | { kind: "command"; check: VerificationCheck; command: string }
  | { kind: "test_first"; command: string; testFiles: string[] }
  | { kind: "file_exists"; path: string }
  | { kind: "file_changed"; path: string }
  | { kind: "problems_clean"; paths: string[] }
  | { kind: "user" };

export const VERIFICATION_KINDS = [
  "command",
  "test_first",
  "file_exists",
  "file_changed",
  "problems_clean",
  "user",
] as const;

export const OUTCOMES = [
  "passed",
  "failed",
  "interrupted",
  "not_run",
  "impossible",
  "unknown",
] as const;
export type Outcome = (typeof OUTCOMES)[number];

export interface Evidence {
  kind: VerificationKind["kind"];
  outcome: Outcome;
  at: number;
  /** `false`: the files changed after it, so it proves nothing about them now. */
  afterLastEdit: boolean;
  command?: string;
  exit?: number;
  outputTail?: string;
  reason?: string;
  /**
   * Lot M3 (D-139): `before`, the run of a requirement's new tests before its implementation
   * ("fails before"); absent for every other run.
   */
  stage?: "before";
  /**
   * Lot M3: the tests that existed before the mission and were changed during its work: this
   * evidence does not stand alone (the card says so).
   */
  testsChanged?: string[];
  /** Lot M3: the failed tests the run's output counted, when its runner says it. */
  failures?: number;
}

export interface Requirement {
  /** `R1`, `R2`, ...: stable, never reused (a requirement is never removed). */
  id: string;
  text: string;
  priority: Priority;
  dependsOn: string[];
  acceptance: string[];
  /** Chosen by the engine (lot M3); the model only proposes. Empty in lot M2. */
  verification: VerificationKind[];
  files: string[];
  /** The sentences of the request it covers, from 0. */
  sentences: number[];
  state: RequirementState;
  evidence: Evidence[];
  note?: string;
  /** Lot M3 (D-139): the model proposed "fails before, passes after"; the engine decides. */
  testFirst?: true;
  /**
   * Lot M4c (D-143): what proved it, kept while it is verified: "fails before, passes after", or
   * the new test files written in its own work (their paths only, never their content).
   */
  proof?: Proof;
  /**
   * Lot M4 (D-140): the step of this requirement changed only the files of these other
   * requirements (off-topic, noted on the card, never blocking).
   */
  offTopic?: string[];
}

/**
 * Lot M4c (D-143): the two ways a requirement of code is verified (D-142): a test that failed before
 * its work and passes after (`fails_before`), or a new test file written in its own work
 * (`own_test`).
 */
export const PROOF_WAYS = ["fails_before", "own_test"] as const;
export type ProofWay = (typeof PROOF_WAYS)[number];

/** Lot M4c: what proved a verified requirement; `tests` holds paths only (`MAX_LISTED_PATHS`). */
export interface Proof {
  way: ProofWay;
  tests: string[];
}

/**
 * Lot M4 (D-140): the completion gate's verdict on a mission's work: every `must` requirement
 * verified or deferred; some not proved, with nothing failing and nothing left to do; or some
 * blocked, failing or never done.
 */
export const GATE_VERDICTS = ["verified", "unverified", "incomplete"] as const;
export type GateVerdict = (typeof GATE_VERDICTS)[number];

export const DECISION_KINDS = ["comment", "edit", "defer", "cover", "message"] as const;
export type DecisionKind = (typeof DECISION_KINDS)[number];

/** The user's word on the mission: a comment on the plan, an edit, a click, a message joined. */
export interface Decision {
  kind: DecisionKind;
  at: number;
  text: string;
  requirement?: string;
}

export interface Mission {
  format: typeof MISSION_FORMAT;
  /** The conversation's id and the user turn's index: `<conversation>:<turn>`. */
  id: string;
  /** The index of the user's message that asked for it. */
  turn: number;
  /** The user's words, verbatim (cut only past `MAX_REQUEST_CHARS`), never summarised. */
  request: string;
  /** The request cut by the deterministic splitter (`splitRequest`). */
  sentences: string[];
  createdAt: number;
  /** Absent while the mission waits for the user's approval. */
  approved?: "auto" | "user";
  /** The user's message that started the mission after its approval (absent: started with it). */
  startTurn?: number;
  requirements: Requirement[];
  decisions: Decision[];
  baseline?: Evidence[];
  state: MissionState;
  attempts: number;
  /** Lot M2: the decomposition's answer could not be read, so one requirement holds the request. */
  fallback?: true;
  /**
   * Lot M3 (D-139): the files the mission's work changed that no requirement names and that are
   * not new ("changed outside the mission", never blocking), as the steps name them.
   */
  outside?: string[];
  /** Lot M4 (D-140): the completion gate's verdict, once the orchestrated work ended. */
  gate?: GateVerdict;
  /**
   * Lot M4c (D-143): the model profile the mission's work ran under (`profiles.ts`), read from the
   * model of the message that started or continued it. Absent: no profile (every switch on).
   */
  profile?: ProfileName;
}

/** Lot M3: the most paths kept of the files changed outside the mission, or of changed tests. */
export const MAX_LISTED_PATHS = 20;

/** The mission's id for a conversation and the index of the user's message. */
export function missionId(conversationId: string, turn: number): string {
  return `${conversationId}:${turn}`;
}

// --- The splitter (coverage) ---------------------------------------------------------------------

/** Words that end with a period without ending a sentence (English and French). */
const ABBREVIATIONS = new Set([
  "e.g",
  "i.e",
  "etc",
  "cf",
  "vs",
  "mr",
  "mrs",
  "ms",
  "dr",
  "st",
  "no",
  "fig",
  "ex",
  "p.ex",
  "m",
  "mme",
  "mlle",
  "env",
  "approx",
  "resp",
  "al",
]);

/** A list item's mark at the start of a line: `-`, `*`, `+`, a bullet, `1.`, `1)`, `a)`. */
const LIST_MARK = new RegExp(
  `^\\s*(?:[-*+${String.fromCharCode(0x2022)}]|\\d{1,3}[.)]|[a-zA-Z][)])\\s+`,
);
const FENCE = /^\s*(```|~~~)/;
const ELLIPSIS = String.fromCharCode(0x2026);
/** What may close a sentence after its end mark: quotes and brackets of any code. */
const CLOSERS = new Set([
  '"',
  "'",
  ")",
  "]",
  "*",
  "_",
  String.fromCharCode(0x201d),
  String.fromCharCode(0x2019),
  String.fromCharCode(0x00bb),
]);

/**
 * The request cut into sentences and list items, deterministic, for English and French: a list
 * item, a heading or a paragraph line starts a piece; a piece is cut after `.`, `!`, `?` or an
 * ellipsis followed by a space (a period only before a capital, a digit or a quote, and never after
 * a known abbreviation); nothing is cut inside a code span. Code blocks are material, not asks:
 * they are left out. A piece with no letter or digit is dropped. At most `MAX_SENTENCES` (the rest
 * joins the last), each at most `MAX_SENTENCE_CHARS`.
 */
export function splitRequest(request: string): string[] {
  const pieces: string[] = [];
  let fence: string | undefined;
  let current: string | undefined;
  const close = (): void => {
    if (current !== undefined) {
      pieces.push(current);
      current = undefined;
    }
  };
  for (const line of request.replace(/\r\n?/g, "\n").split("\n")) {
    const fenced = FENCE.exec(line);
    if (fence !== undefined) {
      if (fenced !== null && fenced[1] === fence) {
        fence = undefined;
      }
      continue;
    }
    if (fenced !== null) {
      close();
      fence = fenced[1];
      continue;
    }
    if (line.trim() === "") {
      close();
      continue;
    }
    const item = LIST_MARK.test(line) || /^\s*#{1,6}\s/.test(line);
    // An indented line under a list item goes on with it; any other line starts a piece.
    if (item || current === undefined || !/^\s{2,}\S/.test(line)) {
      close();
      current = line
        .replace(LIST_MARK, "")
        .replace(/^\s*#{1,6}\s+/, "")
        .trim();
    } else {
      current = `${current} ${line.trim()}`;
    }
  }
  close();
  const sentences = pieces
    .flatMap(cutSentences)
    .map((sentence) => sentence.trim())
    .filter((sentence) => /[\p{L}\p{N}]/u.test(sentence));
  if (sentences.length > MAX_SENTENCES) {
    const rest = sentences.splice(MAX_SENTENCES - 1).join(" ");
    sentences.push(rest);
  }
  return sentences.map((sentence) => bounded(sentence, MAX_SENTENCE_CHARS));
}

/** One piece cut into sentences (see `splitRequest`). */
function cutSentences(piece: string): string[] {
  const out: string[] = [];
  let start = 0;
  let code = false;
  for (let index = 0; index < piece.length; index += 1) {
    const char = piece[index] ?? "";
    if (char === "`") {
      code = !code;
      continue;
    }
    if (code || !(char === "." || char === "!" || char === "?" || char === ELLIPSIS)) {
      continue;
    }
    // The marks that follow (`?!`, `...`) and the closers belong to this sentence.
    let end = index + 1;
    while (end < piece.length && /[.!?]/.test(piece[end] ?? "")) {
      end += 1;
    }
    while (end < piece.length && CLOSERS.has(piece[end] ?? "")) {
      end += 1;
    }
    if (end >= piece.length || !/\s/.test(piece[end] ?? "")) {
      index = end - 1;
      continue;
    }
    let next = end;
    while (next < piece.length && /\s/.test(piece[next] ?? "")) {
      next += 1;
    }
    const following = piece[next] ?? "";
    if (char === "." && end === index + 1) {
      const word = /([\p{L}.]+)$/u.exec(piece.slice(start, index))?.[1]?.toLowerCase() ?? "";
      const startsAnew = /[\p{Lu}\p{N}"'`([]/u.test(following);
      if (!startsAnew || ABBREVIATIONS.has(word) || /^\p{L}$/u.test(word)) {
        index = end - 1;
        continue;
      }
    }
    out.push(piece.slice(start, end));
    start = next;
    index = next - 1;
  }
  if (start < piece.length) {
    out.push(piece.slice(start));
  }
  return out;
}

function bounded(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 3)}...`;
}

// --- The decomposition request -------------------------------------------------------------------

/** The lead of the decomposition's system message (the stub recognises its requests by it). */
export const DECOMPOSITION_LEAD =
  "You turn a user's request to a coding agent into a list of requirements, before any work starts.";

/** The decomposition's system message: model-facing, neutral about the user (a guard test). */
export const DECOMPOSITION_PROMPT = [
  DECOMPOSITION_LEAD,
  "Answer with one JSON object and nothing else: no code fence, no text before or after it.",
  'Its shape: {"requirements": [{"text": "...", "priority": "must", "depends_on": [], "acceptance": ["..."], "files": ["..."], "sentences": [1], "test_first": false}]}',
  "Rules:",
  "- One requirement for each distinct thing the request asks to be done or changed: one short sentence that can be checked.",
  '- "sentences": the numbers of the request\'s sentences the requirement comes from (the numbered list the user message gives). Every sentence that asks for work belongs to at least one requirement.',
  '- "priority": "must" for what the request asks; "should" only for what the request itself calls optional.',
  '- "depends_on": the requirements that must be done before this one, written R1 for the first of your list, R2 for the second, and so on; [] when none.',
  '- "acceptance": what will show that it is done, in one to three short items.',
  '- "test_first": true when the requirement is a behaviour of the code that a new automated test can show (a function, a route, a rule, a fixed bug); false for documentation, configuration, style or a file to create. The editor decides how to check it.',
  "- A constraint is never a requirement of its own: a rule about other things (every field must have a label, a size limit, a style to follow, no other file changed) goes into the acceptance of each requirement it constrains, with the thing it constrains.",
  '- "files": the paths the work will create or change, only when the request names them; [] otherwise. Never invent a path.',
  '- A request that asks for no change (a question, an explanation, a review, a greeting) gives {"requirements": []}.',
  `- At most ${MAX_REQUIREMENTS} requirements.`,
].join("\n");

/** The decomposition's user message: the request verbatim, then its sentences numbered from 1. */
export function decompositionUserText(request: string, sentences: readonly string[]): string {
  return [
    "The request, as written:",
    request,
    "",
    "Its sentences, numbered:",
    ...sentences.map((sentence, index) => `${index + 1}. ${sentence.replace(/\s+/g, " ")}`),
  ].join("\n");
}

/** What the reader found wrong in an answer (a machine code, for the retry and the log). */
export const DECOMPOSITION_FAULTS = [
  "not_json",
  "shape",
  "too_many",
  "sentence",
  "dependency",
] as const;
export type DecompositionFault = (typeof DECOMPOSITION_FAULTS)[number];

const FAULT_TEXTS: Record<DecompositionFault, string> = {
  not_json: "it was not one JSON object",
  shape: "it did not have the shape asked for",
  too_many: `it held more than ${MAX_REQUIREMENTS} requirements`,
  sentence: "a requirement named a sentence number that is not in the list",
  dependency: "a requirement depended on itself or on a requirement that is not in the list",
};

/** The message of the retry after a malformed answer: what was wrong, and the shape again. */
export function decompositionRetryText(fault: DecompositionFault): string {
  return `Your answer could not be read: ${FAULT_TEXTS[fault]}. Answer again with the JSON object only, in the shape the instructions give.`;
}

/**
 * The decomposition request: the system message and the request, then, on the retry, the answer
 * that could not be read and what was wrong with it. Sent once per try, with no tool. Lot M3, step
 * 0 (D-139): `effort`, the lowest reasoning level the model's card offers (`lowestLevel`), so that
 * a model that reasons long by default lists in seconds (D-138 point 13: 42 to 56 seconds).
 */
/**
 * Lot R4 (D-149, step 4b): the ceiling of the answer that lists the requirements, when the session
 * sets one. A valid list measured 290 to about 2 500 tokens; `coder-compact` wrote 16 384 tokens of
 * one repeated line twice in one mission (395 s) and 10 710 then 10 151 in another (248 s).
 */
export const DECOMPOSITION_MAX_TOKENS = 4096;

export function decompositionBody(
  model: string,
  request: string,
  sentences: readonly string[],
  retry?: { answer: string; fault: DecompositionFault },
  effort?: string,
  maxTokens?: number,
): ChatBody {
  const messages: RequestMessage[] = [
    { role: "system", content: DECOMPOSITION_PROMPT },
    { role: "user", content: decompositionUserText(request, sentences) },
  ];
  if (retry !== undefined) {
    messages.push(
      { role: "assistant", content: bounded(retry.answer, MAX_REQUEST_CHARS) },
      { role: "user", content: decompositionRetryText(retry.fault) },
    );
  }
  return {
    model,
    messages,
    stream: true,
    stream_options: { include_usage: true },
    ...(effort === undefined ? {} : { reasoning_effort: effort }),
    ...(maxTokens === undefined ? {} : { max_tokens: maxTokens }),
  };
}

/** The lowest of a card's reasoning levels (they come from the least to the most), if it has any. */
export function lowestLevel(levels: readonly string[] | undefined): string | undefined {
  return levels?.[0];
}

/** A requirement as the model proposed it, before the ledger gives it an id and a state. */
export interface ProposedRequirement {
  text: string;
  priority: Priority;
  /** Indexes in the list, from 0. */
  dependsOn: number[];
  acceptance: string[];
  files: string[];
  /** Sentences from 0. */
  sentences: number[];
  /** Lot M3 (D-139): the model proposes that a new test can show it; the engine decides. */
  testFirst?: true;
}

export type DecompositionReading =
  { ok: true; requirements: ProposedRequirement[] } | { ok: false; fault: DecompositionFault };

const PROPOSAL_KEYS = new Set([
  "id",
  "text",
  "priority",
  "depends_on",
  "acceptance",
  "files",
  "sentences",
  "test_first",
]);

/**
 * The strict reader of the decomposition's answer: one JSON object (one code fence around it is
 * taken off) whose only key is `requirements`, a list of at most `MAX_REQUIREMENTS` objects with
 * the keys of the prompt only (`id` tolerated and ignored), each field of its type, the sentence
 * numbers in the list and the dependencies on other requirements of the list. Texts are cut to
 * their bounds; anything else is a fault, never a guess.
 */
export function readDecomposition(
  answer: string,
  sentenceCount: number,
  tolerant = false,
): DecompositionReading {
  let text = answer.trim();
  const fenced = /^```[a-zA-Z]*\n([\s\S]*)\n```$/.exec(text);
  if (fenced !== null) {
    text = (fenced[1] ?? "").trim();
  }
  if (tolerant) {
    // Lot R4 (D-149, step 4b): the object between stray backticks (one closing backtick, measured).
    text = text.replace(/^`+/, "").replace(/`+$/, "").trim();
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    // Lot R4 (D-149, step 4b): an answer whose only fault is what it left open at its end.
    const closed = tolerant ? closedAtEnd(text) : undefined;
    try {
      parsed = closed === undefined ? undefined : JSON.parse(closed);
    } catch {
      parsed = undefined;
    }
    if (parsed === undefined) {
      return { ok: false, fault: "not_json" };
    }
  }
  if (!isRecord(parsed) || Object.keys(parsed).join() !== "requirements") {
    return { ok: false, fault: isRecord(parsed) ? "shape" : "not_json" };
  }
  const list = parsed["requirements"];
  if (!Array.isArray(list)) {
    return { ok: false, fault: "shape" };
  }
  if (list.length > MAX_REQUIREMENTS) {
    return { ok: false, fault: "too_many" };
  }
  const requirements: ProposedRequirement[] = [];
  for (const [index, item] of list.entries()) {
    if (!isRecord(item) || Object.keys(item).some((key) => !PROPOSAL_KEYS.has(key))) {
      return { ok: false, fault: "shape" };
    }
    const proposed = readProposal(item, index, list.length, sentenceCount, tolerant);
    if (typeof proposed === "string") {
      return { ok: false, fault: proposed };
    }
    requirements.push(proposed);
  }
  return { ok: true, requirements };
}

function readProposal(
  item: Record<string, unknown>,
  index: number,
  count: number,
  sentenceCount: number,
  tolerant: boolean,
): ProposedRequirement | DecompositionFault {
  const text = item["text"];
  const priority = item["priority"] ?? "must";
  // Lot R4 (D-149, step 4b): `[1, 2]` for `["R1", "R2"]`, a number read as the requirement's name.
  const given = item["depends_on"] ?? [];
  const dependsOn =
    tolerant && Array.isArray(given)
      ? given.map((entry: unknown) =>
          typeof entry === "number" && Number.isSafeInteger(entry) ? `R${entry}` : entry,
        )
      : given;
  const acceptance = item["acceptance"] ?? [];
  const files = item["files"] ?? [];
  const sentences = item["sentences"] ?? [];
  const testFirst = item["test_first"] ?? false;
  if (
    typeof testFirst !== "boolean" ||
    typeof text !== "string" ||
    text.trim() === "" ||
    !(PRIORITIES as readonly unknown[]).includes(priority) ||
    !isStringList(dependsOn) ||
    !isStringList(acceptance) ||
    !isStringList(files) ||
    !Array.isArray(sentences) ||
    !sentences.every((value) => typeof value === "number" && Number.isSafeInteger(value))
  ) {
    return "shape";
  }
  const numbers = sentences as number[];
  if (numbers.some((value) => value < 1 || value > sentenceCount)) {
    return "sentence";
  }
  const depends: number[] = [];
  for (const name of dependsOn) {
    const match = /^R([1-9]\d{0,2})$/.exec(name.trim());
    const target = match === null ? -1 : Number(match[1]) - 1;
    if (target < 0 || target >= count || target === index) {
      return "dependency";
    }
    if (!depends.includes(target)) {
      depends.push(target);
    }
  }
  return {
    text: bounded(oneLine(text), MAX_REQUIREMENT_CHARS),
    priority: priority as Priority,
    dependsOn: depends,
    acceptance: acceptance
      .map((entry) => oneLine(entry))
      .filter((entry) => entry !== "")
      .slice(0, MAX_ACCEPTANCE)
      .map((entry) => bounded(entry, MAX_ACCEPTANCE_CHARS)),
    files: [...new Set(files.map((entry) => entry.trim()).filter((entry) => entry !== ""))]
      .slice(0, MAX_FILES)
      .map((entry) => bounded(entry, MAX_PATH_CHARS)),
    sentences: [...new Set(numbers.map((value) => value - 1))].sort((a, b) => a - b),
    ...(testFirst ? { testFirst: true as const } : {}),
  };
}

/**
 * Lot R4 (D-149, step 4b): the text with the closing brackets it left open at its end added, when
 * it holds nothing else wrong in its structure: `coder-compact` ended its object with `}]` and no
 * `}` in two answers of three. `undefined` when nothing is open, or the text ends inside a string
 * or after a closer that matches nothing.
 */
export function closedAtEnd(text: string): string | undefined {
  const open: string[] = [];
  let inString = false;
  let escaped = false;
  for (const char of text) {
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
    } else if (char === '"') {
      inString = true;
    } else if (char === "{" || char === "[") {
      open.push(char === "{" ? "}" : "]");
    } else if (char === "}" || char === "]") {
      if (open.pop() !== char) {
        return undefined;
      }
    }
  }
  return inString || open.length === 0 ? undefined : text + open.reverse().join("");
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string");
}

// --- Making a mission ----------------------------------------------------------------------------

/** The one requirement that holds the whole request, when the decomposition could not be read. */
export function wholeRequest(request: string, sentences: readonly string[]): ProposedRequirement {
  return {
    text: bounded(oneLine(request), MAX_REQUIREMENT_CHARS),
    priority: "must",
    dependsOn: [],
    acceptance: [],
    files: [],
    sentences: sentences.map((_, index) => index),
  };
}

export interface MissionStart {
  conversationId: string;
  turn: number;
  request: string;
  sentences: readonly string[];
  createdAt: number;
  requirements: readonly ProposedRequirement[];
  /** The message's mode: in Plan the mission waits for **Carry out**. */
  plan: boolean;
  fallback?: boolean;
}

/**
 * The mission of a message, or `undefined` when the decomposition found no requirement (a
 * question: no mission). From `APPROVAL_FROM` requirements, and in Plan, it waits as `proposed`;
 * below, it runs at once, approved `auto`.
 */
export function newMission(start: MissionStart): Mission | undefined {
  if (start.requirements.length === 0) {
    return undefined;
  }
  const requirements = start.requirements
    .slice(0, MAX_REQUIREMENTS)
    .map((proposed, index): Requirement => ({
      id: `R${index + 1}`,
      text: proposed.text,
      priority: proposed.priority,
      dependsOn: proposed.dependsOn.map((target) => `R${target + 1}`),
      acceptance: [...proposed.acceptance],
      verification: [],
      files: [...proposed.files],
      sentences: [...proposed.sentences],
      state: "pending",
      evidence: [],
      ...(proposed.testFirst === true ? { testFirst: true as const } : {}),
    }));
  const waits = start.plan || requirements.length >= APPROVAL_FROM;
  return {
    format: MISSION_FORMAT,
    id: missionId(start.conversationId, start.turn),
    turn: start.turn,
    request: start.request.slice(0, MAX_REQUEST_CHARS),
    sentences: [...start.sentences],
    createdAt: start.createdAt,
    ...(waits ? {} : { approved: "auto" as const }),
    requirements,
    decisions: [],
    state: waits ? "proposed" : "running",
    attempts: 0,
    ...(start.fallback === true ? { fallback: true as const } : {}),
  };
}

// --- The rules: who may set what -----------------------------------------------------------------

/** Who asks for a change of state: the user (a click, a sentence), the engine, or the model. */
export type Actor = "user" | "engine" | "model";

export const REFUSALS = [
  "unknown_requirement",
  "model_cannot_verify",
  "no_proof",
  "user_only",
  "not_running",
] as const;
export type Refusal = (typeof REFUSALS)[number];

export type Change = { ok: true; mission: Mission } | { ok: false; refused: Refusal };

/**
 * Whether a requirement's evidence proves it now: at least one `passed` evidence after the last
 * edit, and no `failed` one after the newest such pass.
 */
export function hasProof(requirement: Requirement): boolean {
  const passed = requirement.evidence.filter(
    (evidence) => evidence.outcome === "passed" && evidence.afterLastEdit,
  );
  if (passed.length === 0) {
    return false;
  }
  const newest = Math.max(...passed.map((evidence) => evidence.at));
  return !requirement.evidence.some(
    (evidence) => evidence.outcome === "failed" && evidence.at >= newest,
  );
}

/**
 * A requirement's new state, by the rules of the plan: the model may set only `in_progress`,
 * `implemented` and `blocked`; `deferred` is the user's alone; `verified` is the engine's alone,
 * and only with proof (`hasProof`). Never a removal. The mission is copied, never changed in place.
 */
export function setRequirementState(
  mission: Mission,
  id: string,
  state: RequirementState,
  actor: Actor,
  note?: string,
): Change {
  const found = mission.requirements.find((requirement) => requirement.id === id);
  if (found === undefined) {
    return { ok: false, refused: "unknown_requirement" };
  }
  if (state === "verified") {
    if (actor === "model") {
      return { ok: false, refused: "model_cannot_verify" };
    }
    if (actor !== "engine" || !hasProof(found)) {
      return { ok: false, refused: "no_proof" };
    }
  }
  if (state === "deferred" && actor !== "user") {
    return { ok: false, refused: "user_only" };
  }
  if (actor === "model" && (found.state === "verified" || found.state === "deferred")) {
    return { ok: false, refused: "user_only" };
  }
  const copy = copyMission(mission);
  const target = copy.requirements.find((requirement) => requirement.id === id) as Requirement;
  target.state = state;
  // Lot M4c (D-143): a proof is kept only while the requirement is verified.
  if (state !== "verified") {
    delete target.proof;
  }
  if (note !== undefined && note.trim() !== "") {
    target.note = bounded(oneLine(note), MAX_NOTE_CHARS);
  } else if (state !== "blocked" && state !== "deferred") {
    delete target.note;
  }
  return { ok: true, mission: copy };
}

/** Adds an evidence to a requirement (the engine's only), the oldest dropped past the bound. */
export function addEvidence(mission: Mission, id: string, evidence: Evidence): Change {
  if (!mission.requirements.some((requirement) => requirement.id === id)) {
    return { ok: false, refused: "unknown_requirement" };
  }
  const copy = copyMission(mission);
  const target = copy.requirements.find((requirement) => requirement.id === id) as Requirement;
  const kept: Evidence = {
    ...evidence,
    ...(evidence.outputTail === undefined
      ? {}
      : { outputTail: evidence.outputTail.slice(-MAX_OUTPUT_TAIL_CHARS) }),
    ...(evidence.reason === undefined ? {} : { reason: bounded(evidence.reason, MAX_NOTE_CHARS) }),
    ...(evidence.testsChanged === undefined
      ? {}
      : {
          testsChanged: evidence.testsChanged
            .slice(0, MAX_LISTED_PATHS)
            .map((path) => bounded(path, MAX_PATH_CHARS)),
        }),
  };
  target.evidence = [...target.evidence, kept].slice(-MAX_EVIDENCE);
  return { ok: true, mission: copy };
}

/**
 * Whether the mission may be called finished: every `must` requirement verified or deferred. In
 * lot M2 nothing verified; since lot M3 (D-139) only the verification engine sets `verified`
 * (`verify.withVerdicts`), on evidence it produced itself.
 */
export function canFinish(mission: Mission): boolean {
  return mission.requirements.every(
    (requirement) =>
      requirement.priority !== "must" ||
      requirement.state === "verified" ||
      requirement.state === "deferred",
  );
}

/** The next requirement's id: one more than the highest ever given (ids are never reused). */
export function nextRequirementId(mission: Mission): string {
  const highest = Math.max(
    0,
    ...mission.requirements.map((requirement) => Number(requirement.id.slice(1)) || 0),
  );
  return `R${highest + 1}`;
}

/** The sentences no requirement covers, by their index. */
export function uncoveredSentences(mission: Mission): number[] {
  const covered = new Set(mission.requirements.flatMap((requirement) => requirement.sentences));
  return mission.sentences.map((_, index) => index).filter((index) => !covered.has(index));
}

/** A decision kept, the oldest dropped past the bound. */
export function withDecision(mission: Mission, decision: Decision): Mission {
  const copy = copyMission(mission);
  copy.decisions = [
    ...copy.decisions,
    {
      kind: decision.kind,
      at: decision.at,
      text: bounded(decision.text.trim(), MAX_DECISION_CHARS),
      ...(decision.requirement === undefined ? {} : { requirement: decision.requirement }),
    },
  ].slice(-MAX_DECISIONS);
  return copy;
}

/**
 * The user's one click under a sentence no requirement covers: it becomes a requirement of its
 * own (`must`, pending), and the click is kept as a decision. Refused past `MAX_REQUIREMENTS`, for
 * a sentence already covered, or for a mission that ended.
 */
export function coverSentence(mission: Mission, sentence: number, at: number): Change {
  if (
    !uncoveredSentences(mission).includes(sentence) ||
    mission.requirements.length >= MAX_REQUIREMENTS
  ) {
    return { ok: false, refused: "unknown_requirement" };
  }
  if (mission.state === "done" || mission.state === "stopped") {
    return { ok: false, refused: "not_running" };
  }
  const text = mission.sentences[sentence] ?? "";
  const id = nextRequirementId(mission);
  const copy = withDecision(mission, { kind: "cover", at, text, requirement: id });
  copy.requirements.push({
    id,
    text: bounded(oneLine(text), MAX_REQUIREMENT_CHARS),
    priority: "must",
    dependsOn: [],
    acceptance: [],
    verification: [],
    files: [],
    sentences: [sentence],
    state: "pending",
    evidence: [],
  });
  return { ok: true, mission: copy };
}

/** The user's click on **Defer**: the requirement is kept, deferred, and the click is a decision. */
export function deferRequirement(mission: Mission, id: string, at: number, note: string): Change {
  const changed = setRequirementState(mission, id, "deferred", "user", note);
  if (!changed.ok) {
    return changed;
  }
  return {
    ok: true,
    mission: withDecision(changed.mission, { kind: "defer", at, text: note, requirement: id }),
  };
}

/** The user's approval (Start, Carry out): the mission runs from the message at `startTurn`. */
export function approveMission(mission: Mission, startTurn: number): Mission {
  const copy = copyMission(mission);
  copy.approved = "user";
  copy.startTurn = startTurn;
  copy.state = "running";
  return copy;
}

/**
 * Lot M2: what the panel itself can tell at the end of a mission's answer, without the engine of
 * lot M3: a pending requirement whose named files an applied edit changed becomes `implemented`
 * ("done, not verified"); nothing is ever verified here (lot M3's engine does it after the
 * checks, `verify.withVerdicts`). `changed` holds the paths as the steps
 * name them, compared with the requirement's own after their separators are made alike.
 */
export function markImplemented(mission: Mission, changed: readonly string[]): Mission {
  const plain = (path: string): string =>
    path.replace(/\\/g, "/").replace(/^\.\//, "").toLowerCase();
  const paths = new Set(changed.map(plain));
  const copy = copyMission(mission);
  for (const requirement of copy.requirements) {
    if (
      (requirement.state === "pending" || requirement.state === "in_progress") &&
      requirement.files.some((file) => paths.has(plain(file)))
    ) {
      requirement.state = "implemented";
    }
  }
  return copy;
}

/** The mission's state when its answer ends: `stopped` when it was stopped or failed, else `done`. */
export function endMission(mission: Mission, stopped: boolean): Mission {
  const copy = copyMission(mission);
  copy.state = stopped ? "stopped" : "done";
  return copy;
}

/** A deep copy (the ledger is small and bounded). */
export function copyMission(mission: Mission): Mission {
  return JSON.parse(JSON.stringify(mission)) as Mission;
}

// --- Going back: fork and rewind -----------------------------------------------------------------

/**
 * The missions as they stand when the conversation is cut at the user's message at `index` (Restore
 * conversation, a fork): a mission asked at or after it is dropped; one started at or after it goes
 * back to waiting for its approval, its requirements pending again (what the removed turns did is
 * no longer in the conversation). Ids follow the conversation's (a fork's is new).
 */
export function cutMissions(
  missions: readonly Mission[],
  index: number,
  conversationId: string,
): Mission[] {
  return missions
    .filter((mission) => mission.turn < index)
    .map((mission) => {
      const copy = copyMission(mission);
      copy.id = missionId(conversationId, copy.turn);
      if (copy.startTurn !== undefined && copy.startTurn >= index) {
        delete copy.startTurn;
        delete copy.approved;
        copy.state = "proposed";
        copy.decisions = copy.decisions.filter((decision) => decision.kind !== "message");
        // Lot M4 (D-140): the gate's verdict was on work no longer in the conversation.
        delete copy.gate;
        for (const requirement of copy.requirements) {
          if (requirement.state !== "deferred") {
            requirement.state = "pending";
            requirement.evidence = [];
            delete requirement.note;
            delete requirement.offTopic;
            delete requirement.proof;
          }
        }
      }
      return copy;
    });
}

/**
 * Rewind code to here (the conversation kept): the requirements of the missions whose work came
 * at or after `index` lose what their files showed (`implemented` back to `pending`, the evidence
 * marked as no longer after the last edit), since the files went back.
 */
export function rewindMissions(missions: readonly Mission[], index: number): Mission[] {
  return missions.map((mission) => {
    const workedFrom = mission.startTurn ?? mission.turn;
    if (workedFrom < index && mission.turn < index) {
      return mission;
    }
    const copy = copyMission(mission);
    // Lot M4 (D-140): the gate judged files that went back.
    delete copy.gate;
    for (const requirement of copy.requirements) {
      if (requirement.state === "implemented" || requirement.state === "verified") {
        requirement.state = "pending";
        delete requirement.proof;
      }
      requirement.evidence = requirement.evidence.map((evidence) => ({
        ...evidence,
        afterLastEdit: false,
      }));
    }
    return copy;
  });
}

// --- The mission state given to the model --------------------------------------------------------

/** The lead of the mission state (model-facing, neutral; the guard test reads it). */
export const MISSION_STATE_LEAD =
  "The mission of this message, kept by the editor from the user's request: work on every requirement below that is not deferred, and say plainly in your answer which ones are not done.";

/**
 * The answer kept when a mission waits for the user's approval (model-facing, neutral): no work was
 * done, and the requirements are the ledger's, shown on the card.
 */
export const MISSION_WAITING_TEXT =
  "I listed the requirements of this request. No work is done yet: they wait for the user's approval.";

/** The key of a mission's document among the documents opened beside the panel. */
export function ledgerKey(missionId: string): string {
  return `mission:${missionId}`;
}

/**
 * The name the editor shows for a document opened beside the panel: a mission's list is not a
 * plan (the agent's walk of the human test showed `Plan.md` on it).
 */
export function documentName(key: string): string {
  return key.startsWith("mission:") ? "Mission.md" : "Plan.md";
}

/** The message the user's **Start** sends (model-facing, neutral). */
export const MISSION_START_TEXT =
  "I approve these requirements. Start the work, one requirement after another.";

const STATE_WORDS: Record<RequirementState, string> = {
  pending: "pending",
  in_progress: "in progress",
  implemented: "implemented, not verified",
  verified: "verified",
  blocked: "blocked",
  deferred: "deferred by the user: do not work on it",
};

/** The most characters of the mission state for a window of `windowTokens` tokens. */
export function missionLimitChars(windowTokens: number, charsPerToken: number): number {
  return Math.floor((windowTokens * charsPerToken) / MISSION_SHARE);
}

/** One line of evidence, in words, for the model and for the card. */
export function evidenceLine(evidence: Evidence): string {
  const what = evidence.command ?? evidence.kind.replace(/_/g, " ");
  // Lot M3 (D-139): the run of the new tests before the implementation, and why a check did not
  // run or proves less.
  const stage = evidence.stage === "before" ? " before the implementation" : "";
  // A run that found no test is "not run": its exit code (often 0) would read as a pass.
  const exit =
    evidence.exit === undefined || evidence.outcome === "not_run"
      ? ""
      : ` (exit code ${evidence.exit})`;
  const reason = evidence.reason === undefined ? "" : ` (${evidence.reason})`;
  const stale = evidence.afterLastEdit ? "" : ", before the last edit";
  const changed =
    evidence.testsChanged === undefined || evidence.testsChanged.length === 0
      ? ""
      : `; tests changed during the work, so it does not stand alone: ${evidence.testsChanged.join(", ")}`;
  return `${what}${stage}: ${evidence.outcome.replace(/_/g, " ")}${exit}${reason}${stale}${changed}`;
}

/**
 * The mission state: a deterministic text built from the ledger only (the request verbatim, each
 * requirement and its state, its last evidence, the user's decisions, the sentences no requirement
 * covers), within `limit` characters. When it does not fit, what goes first: what "done" means and
 * the files, then the evidence, then the decisions (oldest first), then the request's end, then
 * each requirement's text is cut alike; a requirement's id and state are never left out.
 *
 * Lot M3, step 0 (D-139): `missing` holds the requirements' `files` that do not exist yet, as the
 * ledger writes them: their line says to create them (a model proposed edits of files it had not
 * created, D-138 point 14).
 */
export function missionStateText(
  mission: Mission,
  limit: number,
  missing: ReadonlySet<string> = new Set(),
): string {
  const levels: StateShape[] = [
    { details: true, evidence: true, decisions: mission.decisions.length, missing },
    { details: false, evidence: true, decisions: mission.decisions.length },
    { details: false, evidence: false, decisions: mission.decisions.length },
  ];
  for (let kept = mission.decisions.length - 1; kept >= 0; kept -= 1) {
    levels.push({ details: false, evidence: false, decisions: kept });
  }
  for (const shape of levels) {
    const text = stateText(mission, shape);
    if (text.length <= limit) {
      return text;
    }
  }
  const bare: StateShape = { details: false, evidence: false, decisions: 0 };
  const withoutRequest = stateText(mission, { ...bare, requestChars: 0 });
  const room = limit - withoutRequest.length;
  if (room >= 200) {
    return stateText(mission, { ...bare, requestChars: room });
  }
  // Last: the request cut to a line, and every requirement's text cut alike.
  const skeleton = stateText(mission, { ...bare, requestChars: 200, requirementChars: 0 });
  const share = Math.max(
    20,
    Math.floor((limit - skeleton.length) / Math.max(1, mission.requirements.length)),
  );
  return stateText(mission, { ...bare, requestChars: 200, requirementChars: share });
}

interface StateShape {
  details: boolean;
  evidence: boolean;
  decisions: number;
  requestChars?: number;
  requirementChars?: number;
  /** The files that do not exist yet (with the details only). */
  missing?: ReadonlySet<string>;
}

/** The words after a requirement's file that does not exist yet (model-facing). */
export const TO_CREATE = "(not there yet: create it, do not edit it)";

function stateText(mission: Mission, shape: StateShape): string {
  const request =
    shape.requestChars === undefined
      ? mission.request
      : bounded(mission.request, Math.max(20, shape.requestChars));
  const lines = [`[${MISSION_STATE_LEAD}]`, "The request, in the user's words:", request, ""];
  lines.push("Requirements:");
  for (const requirement of mission.requirements) {
    const text =
      shape.requirementChars === undefined
        ? requirement.text
        : bounded(requirement.text, Math.max(20, shape.requirementChars));
    const after =
      requirement.dependsOn.length === 0 ? "" : `, after ${requirement.dependsOn.join(", ")}`;
    const note = requirement.note === undefined ? "" : ` (${requirement.note})`;
    lines.push(
      `- ${requirement.id} [${requirement.priority}, ${STATE_WORDS[requirement.state]}${after}] ${text}${note}`,
    );
    if (shape.details && requirement.acceptance.length > 0) {
      lines.push(`  Done when: ${requirement.acceptance.join("; ")}`);
    }
    if (shape.details && requirement.files.length > 0) {
      const files = requirement.files.map((file) =>
        shape.missing?.has(file) === true ? `${file} ${TO_CREATE}` : file,
      );
      lines.push(`  Files: ${files.join(", ")}`);
    }
    const last = requirement.evidence[requirement.evidence.length - 1];
    if (shape.evidence && last !== undefined) {
      lines.push(`  Last check: ${evidenceLine(last)}`);
    }
  }
  const decisions = mission.decisions.slice(mission.decisions.length - shape.decisions);
  if (shape.decisions > 0 && decisions.length > 0) {
    lines.push("", "The user's decisions:");
    for (const decision of decisions) {
      const about = decision.requirement === undefined ? "" : ` (${decision.requirement})`;
      lines.push(`- ${decision.kind}${about}: ${oneLine(decision.text)}`);
    }
  }
  const uncovered = uncoveredSentences(mission);
  if (uncovered.length > 0) {
    lines.push(
      "",
      "Sentences of the request that no requirement covers: do what they ask too, or say in your answer why not.",
    );
    for (const index of uncovered) {
      lines.push(`- ${bounded(mission.sentences[index] ?? "", 300)}`);
    }
  }
  return lines.join("\n");
}

// --- The ledger as a document (P8f's plan document) ---------------------------------------------

/** The words of the ledger's document (from `messages.ts`: the document is the user's to read). */
export interface LedgerLabels {
  title: string;
  request: string;
  requirements: string;
  doneWhen: string;
  files: string;
  dependsOn: string;
  uncovered: string;
  howToEdit: string;
}

const REQUIREMENT_LINE = /^- (R[1-9]\d{0,2}) \((must|should)\) (.*)$/;

/**
 * The ledger as a Markdown document the user may change and comment (P8f's plan document): the
 * request quoted, one line per requirement (`- R1 (must) text`, which the reader takes back), its
 * details indented under it, and the sentences no requirement covers.
 */
export function ledgerDocument(mission: Mission, labels: LedgerLabels): string {
  const lines = [`# ${labels.title}`, "", labels.howToEdit, "", `## ${labels.request}`, ""];
  for (const line of mission.request.replace(/\r\n?/g, "\n").split("\n")) {
    lines.push(line.trim() === "" ? ">" : `> ${line}`);
  }
  lines.push("", `## ${labels.requirements}`, "");
  for (const requirement of mission.requirements) {
    lines.push(`- ${requirement.id} (${requirement.priority}) ${requirement.text}`);
    if (requirement.dependsOn.length > 0) {
      lines.push(`  - ${labels.dependsOn}: ${requirement.dependsOn.join(", ")}`);
    }
    for (const item of requirement.acceptance) {
      lines.push(`  - ${labels.doneWhen}: ${item}`);
    }
    if (requirement.files.length > 0) {
      lines.push(`  - ${labels.files}: ${requirement.files.join(", ")}`);
    }
  }
  const uncovered = uncoveredSentences(mission);
  if (uncovered.length > 0) {
    lines.push("", `## ${labels.uncovered}`, "");
    for (const index of uncovered) {
      lines.push(`- ${oneLine(mission.sentences[index] ?? "")}`);
    }
  }
  return `${lines.join("\n")}\n`;
}

/** A comment the user put on a line of the ledger's document (lines from 1). */
export interface LedgerComment {
  line: number;
  text: string;
}

/**
 * What the user left in the ledger's document, taken back: a requirement line whose text or
 * priority changed changes that requirement (and is kept as an `edit` decision); a requirement
 * line taken away changes nothing (a requirement is never removed); each comment becomes a
 * `comment` decision, about the requirement whose block holds its line when there is one.
 */
export function readLedgerEdit(
  mission: Mission,
  text: string,
  comments: readonly LedgerComment[],
  at: number,
): Mission {
  let copy = copyMission(mission);
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  for (const line of lines) {
    const match = REQUIREMENT_LINE.exec(line.trimEnd());
    const requirement = copy.requirements.find((entry) => entry.id === match?.[1]);
    if (match === null || requirement === undefined) {
      continue;
    }
    const written = bounded(oneLine(match[3] ?? ""), MAX_REQUIREMENT_CHARS);
    const priority = match[2] as Priority;
    if (written !== "" && (written !== requirement.text || priority !== requirement.priority)) {
      requirement.text = written;
      requirement.priority = priority;
      copy = withDecision(copy, {
        kind: "edit",
        at,
        text: `${requirement.id} (${priority}) ${written}`,
        requirement: requirement.id,
      });
    }
  }
  for (const comment of comments) {
    const words = comment.text.trim();
    if (words === "" || comment.line < 1 || comment.line > lines.length) {
      continue;
    }
    let about: string | undefined;
    for (let index = comment.line - 1; index >= 0; index -= 1) {
      const line = lines[index] ?? "";
      const match = REQUIREMENT_LINE.exec(line.trimEnd());
      if (match !== null) {
        about = match[1];
        break;
      }
      if (!line.startsWith("  ")) {
        break;
      }
    }
    copy = withDecision(copy, {
      kind: "comment",
      at,
      text: `${oneLine(lines[comment.line - 1] ?? "")} -- ${words}`,
      ...(about === undefined ? {} : { requirement: about }),
    });
  }
  return copy;
}

// --- The file `<id>.mission.json` ----------------------------------------------------------------

/** The file's text: the conversation's missions, newest last, at most `MAX_MISSIONS`. */
export function serializeMissions(conversationId: string, missions: readonly Mission[]): string {
  return JSON.stringify({
    format: MISSION_FORMAT,
    conversation: conversationId,
    missions: missions.slice(-MAX_MISSIONS),
  });
}

/**
 * The missions of a file, read strictly: the format, the conversation's id, and every mission of
 * the shape this module writes; `undefined` for anything else (one wrong mission refuses the file,
 * as the checkpoints' file does).
 */
export function parseMissions(text: string, conversationId: string): Mission[] | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (
    !isRecord(parsed) ||
    parsed["format"] !== MISSION_FORMAT ||
    parsed["conversation"] !== conversationId ||
    !Array.isArray(parsed["missions"]) ||
    parsed["missions"].length > MAX_MISSIONS
  ) {
    return undefined;
  }
  const missions: Mission[] = [];
  for (const value of parsed["missions"]) {
    const mission = parseMission(value, conversationId);
    if (mission === undefined) {
      return undefined;
    }
    missions.push(mission);
  }
  return missions;
}

function isIndex(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isTime(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isText(value: unknown, max: number): value is string {
  return typeof value === "string" && value.length <= max;
}

function parseMission(value: unknown, conversationId: string): Mission | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const turn = value["turn"];
  const request = value["request"];
  const sentences = value["sentences"];
  const requirements = value["requirements"];
  const decisions = value["decisions"];
  const state = value["state"];
  const approved = value["approved"];
  const startTurn = value["startTurn"];
  const attempts = value["attempts"];
  if (
    value["format"] !== MISSION_FORMAT ||
    !isIndex(turn) ||
    value["id"] !== missionId(conversationId, turn) ||
    !isText(request, MAX_REQUEST_CHARS) ||
    !Array.isArray(sentences) ||
    sentences.length > MAX_SENTENCES ||
    !sentences.every((sentence) => isText(sentence, MAX_SENTENCE_CHARS)) ||
    !isTime(value["createdAt"]) ||
    !(approved === undefined || approved === "auto" || approved === "user") ||
    !(startTurn === undefined || (isIndex(startTurn) && startTurn > turn)) ||
    !Array.isArray(requirements) ||
    requirements.length === 0 ||
    requirements.length > MAX_REQUIREMENTS ||
    !Array.isArray(decisions) ||
    decisions.length > MAX_DECISIONS ||
    !(MISSION_STATES as readonly unknown[]).includes(state) ||
    !isIndex(attempts) ||
    !(value["fallback"] === undefined || value["fallback"] === true) ||
    !(value["outside"] === undefined || isPathList(value["outside"])) ||
    !(
      value["gate"] === undefined || (GATE_VERDICTS as readonly unknown[]).includes(value["gate"])
    ) ||
    !(value["profile"] === undefined || isProfileName(value["profile"]))
  ) {
    return undefined;
  }
  const readRequirements = requirements.map((entry) =>
    parseRequirement(entry, (sentences as string[]).length),
  );
  const readDecisions = decisions.map(parseDecision);
  const baseline = value["baseline"];
  const readBaseline =
    baseline === undefined
      ? undefined
      : Array.isArray(baseline) && baseline.length <= MAX_EVIDENCE
        ? baseline.map(parseEvidence)
        : [undefined];
  if (
    readRequirements.some((entry) => entry === undefined) ||
    readDecisions.some((entry) => entry === undefined) ||
    readBaseline?.some((entry) => entry === undefined) === true
  ) {
    return undefined;
  }
  const ids = (readRequirements as Requirement[]).map((entry) => entry.id);
  if (new Set(ids).size !== ids.length) {
    return undefined;
  }
  return {
    format: MISSION_FORMAT,
    id: missionId(conversationId, turn),
    turn,
    request,
    sentences: sentences as string[],
    createdAt: value["createdAt"] as number,
    ...(approved === undefined ? {} : { approved }),
    ...(startTurn === undefined ? {} : { startTurn }),
    requirements: readRequirements as Requirement[],
    decisions: readDecisions as Decision[],
    ...(readBaseline === undefined ? {} : { baseline: readBaseline as Evidence[] }),
    state: state as MissionState,
    attempts,
    ...(value["fallback"] === true ? { fallback: true as const } : {}),
    ...(value["outside"] === undefined ? {} : { outside: value["outside"] as string[] }),
    ...(value["gate"] === undefined ? {} : { gate: value["gate"] as GateVerdict }),
    ...(value["profile"] === undefined ? {} : { profile: value["profile"] as ProfileName }),
  };
}

/** Lot M4c (D-143): a requirement's proof, read strictly (a known way, a list of paths). */
function isProof(value: unknown): value is Proof {
  return (
    isRecord(value) &&
    (PROOF_WAYS as readonly unknown[]).includes(value["way"]) &&
    isPathList(value["tests"]) &&
    Object.keys(value).every((key) => key === "way" || key === "tests")
  );
}

/** Lot M3: a list of at most `MAX_LISTED_PATHS` paths, each bounded. */
function isPathList(value: unknown): value is string[] {
  return (
    isStringList(value) &&
    value.length <= MAX_LISTED_PATHS &&
    value.every((entry) => entry.length <= MAX_PATH_CHARS)
  );
}

function parseRequirement(value: unknown, sentenceCount: number): Requirement | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const id = value["id"];
  const text = value["text"];
  const dependsOn = value["dependsOn"];
  const acceptance = value["acceptance"];
  const verification = value["verification"];
  const files = value["files"];
  const sentences = value["sentences"];
  const evidence = value["evidence"];
  const note = value["note"];
  if (
    typeof id !== "string" ||
    !/^R[1-9]\d{0,2}$/.test(id) ||
    !isText(text, MAX_REQUIREMENT_CHARS) ||
    !(PRIORITIES as readonly unknown[]).includes(value["priority"]) ||
    !isStringList(dependsOn) ||
    !dependsOn.every((entry) => /^R[1-9]\d{0,2}$/.test(entry)) ||
    !isStringList(acceptance) ||
    acceptance.length > MAX_ACCEPTANCE ||
    !acceptance.every((entry) => entry.length <= MAX_ACCEPTANCE_CHARS) ||
    !Array.isArray(verification) ||
    !isStringList(files) ||
    files.length > MAX_FILES ||
    !files.every((entry) => entry.length <= MAX_PATH_CHARS) ||
    !Array.isArray(sentences) ||
    !sentences.every((entry) => isIndex(entry) && entry < sentenceCount) ||
    !(REQUIREMENT_STATES as readonly unknown[]).includes(value["state"]) ||
    !Array.isArray(evidence) ||
    evidence.length > MAX_EVIDENCE ||
    !(note === undefined || isText(note, MAX_NOTE_CHARS)) ||
    !(value["testFirst"] === undefined || value["testFirst"] === true) ||
    !(
      value["offTopic"] === undefined ||
      (isStringList(value["offTopic"]) &&
        value["offTopic"].length <= MAX_REQUIREMENTS &&
        value["offTopic"].every((entry) => /^R[1-9]\d{0,2}$/.test(entry)))
    ) ||
    !(value["proof"] === undefined || isProof(value["proof"]))
  ) {
    return undefined;
  }
  const kinds = verification.map(parseVerification);
  const proofs = evidence.map(parseEvidence);
  if (kinds.some((entry) => entry === undefined) || proofs.some((entry) => entry === undefined)) {
    return undefined;
  }
  return {
    id,
    text,
    priority: value["priority"] as Priority,
    dependsOn,
    acceptance,
    verification: kinds as VerificationKind[],
    files,
    sentences: sentences as number[],
    state: value["state"] as RequirementState,
    evidence: proofs as Evidence[],
    ...(note === undefined ? {} : { note }),
    ...(value["testFirst"] === true ? { testFirst: true as const } : {}),
    ...(value["offTopic"] === undefined ? {} : { offTopic: value["offTopic"] as string[] }),
    ...(value["proof"] === undefined
      ? {}
      : {
          proof: {
            way: (value["proof"] as Proof).way,
            tests: [...(value["proof"] as Proof).tests],
          },
        }),
  };
}

function parseVerification(value: unknown): VerificationKind | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const command = value["command"];
  const path = value["path"];
  switch (value["kind"]) {
    case "command":
      return (CHECKS as readonly unknown[]).includes(value["check"]) &&
        isText(command, MAX_DECISION_CHARS)
        ? { kind: "command", check: value["check"] as VerificationCheck, command }
        : undefined;
    case "test_first":
      return isText(command, MAX_DECISION_CHARS) && isStringList(value["testFiles"])
        ? { kind: "test_first", command, testFiles: value["testFiles"] }
        : undefined;
    case "file_exists":
    case "file_changed":
      return isText(path, MAX_PATH_CHARS) ? { kind: value["kind"], path } : undefined;
    case "problems_clean":
      return isStringList(value["paths"])
        ? { kind: "problems_clean", paths: value["paths"] }
        : undefined;
    case "user":
      return { kind: "user" };
    default:
      return undefined;
  }
}

function parseEvidence(value: unknown): Evidence | undefined {
  if (
    !isRecord(value) ||
    !(VERIFICATION_KINDS as readonly unknown[]).includes(value["kind"]) ||
    !(OUTCOMES as readonly unknown[]).includes(value["outcome"]) ||
    !isTime(value["at"]) ||
    typeof value["afterLastEdit"] !== "boolean"
  ) {
    return undefined;
  }
  const command = value["command"];
  const exit = value["exit"];
  const tail = value["outputTail"];
  const reason = value["reason"];
  if (
    !(command === undefined || isText(command, MAX_DECISION_CHARS)) ||
    !(exit === undefined || (typeof exit === "number" && Number.isSafeInteger(exit))) ||
    !(tail === undefined || isText(tail, MAX_OUTPUT_TAIL_CHARS)) ||
    !(reason === undefined || isText(reason, MAX_NOTE_CHARS)) ||
    !(value["stage"] === undefined || value["stage"] === "before") ||
    !(value["testsChanged"] === undefined || isPathList(value["testsChanged"])) ||
    !(value["failures"] === undefined || isIndex(value["failures"]))
  ) {
    return undefined;
  }
  return {
    kind: value["kind"] as Evidence["kind"],
    outcome: value["outcome"] as Outcome,
    at: value["at"] as number,
    afterLastEdit: value["afterLastEdit"],
    ...(command === undefined ? {} : { command }),
    ...(exit === undefined ? {} : { exit }),
    ...(tail === undefined ? {} : { outputTail: tail }),
    ...(reason === undefined ? {} : { reason }),
    ...(value["stage"] === "before" ? { stage: "before" as const } : {}),
    ...(value["testsChanged"] === undefined
      ? {}
      : { testsChanged: value["testsChanged"] as string[] }),
    ...(value["failures"] === undefined ? {} : { failures: value["failures"] as number }),
  };
}

function parseDecision(value: unknown): Decision | undefined {
  if (
    !isRecord(value) ||
    !(DECISION_KINDS as readonly unknown[]).includes(value["kind"]) ||
    !isTime(value["at"]) ||
    !isText(value["text"], MAX_DECISION_CHARS) ||
    !(
      value["requirement"] === undefined ||
      (typeof value["requirement"] === "string" && /^R[1-9]\d{0,2}$/.test(value["requirement"]))
    )
  ) {
    return undefined;
  }
  return {
    kind: value["kind"] as DecisionKind,
    at: value["at"],
    text: value["text"],
    ...(value["requirement"] === undefined ? {} : { requirement: value["requirement"] }),
  };
}
