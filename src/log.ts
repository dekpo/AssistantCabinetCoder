/**
 * The content-free log: one line per call, built from a closed list of fields. A value that does
 * not have the expected shape is dropped, so no text can reach the output channel through here.
 */
import {
  DESKTOP_REASONS,
  LICENCE_REASONS,
  SERVER_PHASES,
  isFailureReason,
  isMachineCode,
  type MachineCode,
} from "./codes";
import { CHANNEL_REASONS } from "./channel";
import { INPLACE_ENDS } from "./inplace";
import { GATE_VERDICTS, OUTCOMES, VERIFICATION_KINDS } from "./ledger";
import { CHECKPOINT_ACTIONS, EDIT_RISKS, MODES } from "./modes";
import { MCP_ENDS } from "./programs";
import { PROFILE_NAMES } from "./profiles";

export const CALL_NAMES = [
  "health",
  "models",
  "chat",
  "files",
  "webview",
  "store",
  "tool",
  // Lot P2t: the undo of an edit the panel applied.
  "undo",
  // Lot P2k: an action on a user's message (a fork, a rewind, a restore, a summary).
  "rewind",
  // Lot P3: the server's catalogue of roles (`GET /ide/v1/agents`).
  "agents",
  // Lot P2f: one answer of the `@` menu (counts and a duration only, never a query or a name).
  "mention_menu",
  // Lot P2g: a reference put in the composer by Alt+K, by Add to Chat, or by a drop (counts only).
  "insert_reference",
  "add_to_chat",
  "drop",
  // Lot P4c: Fix with Cabinet Coder put a problem in the composer (counts only, never its text).
  "fix_with",
  // Lot P4d: a message queued while the agent works, or joined to the open answer; a message held
  // before sending because it does not fit the window; the whole text put back in the composer.
  "queue",
  "held",
  "text_back",
  // Lot P4e: an action on the conversation tabs (`action=`, `tabs=`), never a tab's name.
  "tab",
  // Lot P4f: a read of the server's line (`GET /ide/v1/status`).
  "status",
  // Lot P6b: a dictation through the desktop application (its end and its length, never its text).
  "dictation",
  // Lot P8g (D-102): Remember this (`insert=1` when a line was kept, 0 otherwise), never the text.
  "remember",
  // Lot P8h (D-103): an edit in place, how it ended (`end=`) and its counts, never a text.
  "edit_in_place",
  // Lot P8i (D-104): a conversation exported (`insert=1` when written, `chars=` its length).
  "export",
  // Lot P8n (D-113): a reading aloud by the desktop application (its end, `chars=` the length of
  // a text read, nothing for an alert), never a word of it.
  "read_aloud",
  // Lot P7j (D-115): a program the user added (`server=` its place in the list, `tools=` the tools
  // it listed, `end=`), never its name, a tool's name, an argument, a result or its own output.
  "mcp",
  // Lot P7i (D-118): completion while typing, at most one line a minute: counts and durations,
  // never the code, the answer, the file or its language.
  "completion",
  // Lot P7l (D-120): a hook run after a step's edits (`end=`, `exit=`, `files=` the files it
  // changed), never its command, a file name or its output.
  "hook",
  // Lot M1 (D-137): an answer's claims held against its steps (`contradicted=`, `unproved=` and
  // `corrected=1` when it was sent back once), counts only, never a claim, a path or a word.
  "claims",
  // Lot M2 (D-138): a mission's ledger (`requirements=`, `verified=`, `blocked=`, `deferred=`,
  // `attempts=` the decomposition's requests, `fallback=1` when its answer could not be read;
  // Lot R6: `sent_back=` the requirements open when its answer was sent back once),
  // counts only, never a requirement, a sentence or a path.
  "mission",
  // Lot M3 (D-139): one check of a mission's verification engine (`kind=` the check's kind,
  // `outcome=` one of the six, `before=1` for the run before an implementation, `exit=`), never
  // its command, a path or its output.
  "verify",
] as const;
export type CallName = (typeof CALL_NAMES)[number];

/**
 * The names a log line may carry for a tool of the panel (Lot P0b): the extension's own four, the
 * three of Lot P2c, the image tool of Lot P2a, the problems' tool of Lot P4c, the commands' tool of
 * Lot P5b, the calculations' tool of Lot P6c, and `other` for any name a model invents (that name is
 * never written).
 */
export const LOG_TOOL_NAMES = [
  "read_file",
  "list_files",
  "search_text",
  "propose_edit",
  "find_files",
  "outline",
  "find_symbol",
  "view_image",
  "list_problems",
  "run_command",
  "compute_table",
  "open_repository",
  // Lot P7g (D-091): what a command in the background wrote.
  "command_output",
  // Lot P7f (D-093): delete a file, move a file, rename a name in every file.
  "delete_file",
  "move_file",
  "rename_symbol",
  // Lot P8b (D-094): the text of a skill; the skill's name is never logged.
  "use_skill",
  // Lot P8f (D-100): a question with choices; neither the question nor the answer is logged.
  "ask_user",
  // Lot P7d: a web page read by the desktop application; neither its address nor its text is logged.
  "read_web_page",
  // Lot P7k: a search inside a known site; neither its words nor its site is logged.
  "search_web",
  "other",
] as const;
/**
 * Where `outline` and `find_symbol` found their answer (Lot P2c): `via=language` or `via=text`;
 * `via=desktop` for `read_file` and `outline` answered from the desktop application (Lot P2e), and
 * for a question its engine answered (Lot P6c).
 */
export const LOG_TOOL_SOURCES = ["language", "text", "desktop"] as const;
export type LogToolName = (typeof LOG_TOOL_NAMES)[number];
/** What became of one tool call. */
export const LOG_TOOL_OUTCOMES = ["done", "failed", "accepted", "rejected", "stopped"] as const;
/** Why a tool call failed: the closed list of `tools.ToolReason`. */
export const LOG_TOOL_REASONS = [
  "unknown_tool",
  "invalid_arguments",
  "no_workspace",
  "invalid_path",
  "outside_workspace",
  "not_found",
  "not_a_file",
  "not_a_folder",
  "too_large",
  "binary",
  "unreadable",
  "not_an_image",
  "desktop_document",
  "invalid_pattern",
  // Lot P9a (D-128): a short path found in two folders of the window.
  "ambiguous_path",
  "repeated_call",
  "too_many_calls",
  "text_not_found",
  "text_not_unique",
  "file_missing",
  "file_exists",
  "no_change",
  "file_changed",
  "unsaved_changes",
  "not_applied",
  // Lot P2t: a `propose_edit` in the mode `plan`.
  "plan_mode",
  // Lot M3 (D-139): a file a step of the mission's "fails before, passes after" refuses.
  "tests_only",
  "tests_locked",
  // Lot P3: a tool the conversation's role does not allow.
  "role_tool",
  // Lot P2w: a call whose arguments are out of proportion with the window.
  "call_too_large",
  // Lot P5b: a command the rules never run, and a terminal that cannot run one.
  "command_refused",
  "no_terminal",
  // Lot P6c: a calculation the desktop application's engine did not do (`tables.TableReason`).
  "not_computed",
  "desktop_closed",
  "desktop_licence",
  "desktop_failed",
  // Lot P7f (D-093): the file tools' refusals.
  "protected_file",
  "target_exists",
  "no_rename",
  "name_not_found",
  // Lot P7d: a web page the desktop application did not read.
  "not_read",
  // Lot P7j (D-115): a tool of another program that gave no result.
  "program_failed",
  // Lot P2e: a document the desktop application did not give (`desktop.DESKTOP_REASONS`).
  "desktop_busy",
  "desktop_outside",
  "desktop_not_analysed",
  "desktop_changed",
  "desktop_unreadable",
  "desktop_layout",
  "desktop_kind",
] as const;

/**
 * Lot P2w (D-056): the rungs of the ladder that keeps a request of the agent loop within the
 * window, in the order they are climbed; a request's log line names the highest it used.
 */
export const LOG_RUNGS = [
  "arguments",
  "reasoning",
  "results",
  "messages",
  "steps",
  "all_messages",
  "fresh",
] as const;

/** A tool name as the log may write it: one of the extension's tools, else `other`. */
export function toolNamesForLog(names: readonly string[]): LogToolName[] {
  return names.map((name) =>
    (LOG_TOOL_NAMES as readonly string[]).includes(name) && name !== "other"
      ? (name as LogToolName)
      : "other",
  );
}

export interface CallRecord {
  call: CallName;
  status?: number | undefined;
  durationMs: number;
  /** The model alias, when known. */
  alias?: string | undefined;
  promptTokens?: number | undefined;
  completionTokens?: number | undefined;
  toolCalls?: number | undefined;
  code?: MachineCode | undefined;
  /** Milliseconds from the start of a chat call to its first event of the answer (the panel). */
  firstMs?: number | undefined;
  /** Messages from the webview dropped because they did not have the expected shape. */
  dropped?: number | undefined;
  /** A Node error code of a failed disk operation of the conversation store, such as `ENOSPC`. */
  detail?: string | undefined;
  /** The step of the panel's agent loop this request is (1, 2, ...). */
  step?: number | undefined;
  /** The names of the tool calls of a chat answer (`toolNamesForLog`). */
  tools?: readonly string[] | undefined;
  /** For `call=tool`: the tool, what became of the call and why it failed. */
  tool?: string | undefined;
  outcome?: string | undefined;
  reason?: string | undefined;
  /** For `call=tool` of `outline` and `find_symbol` (Lot P2c): `language` or `text`. */
  via?: string | undefined;
  /** For a chat request that carries images (Lot P2a): how many, and their decoded bytes. */
  images?: number | undefined;
  imageBytes?: number | undefined;
  /** For a chat request of the agent loop (Lot P2b): how many old tool results it left out. */
  masked?: number | undefined;
  /** For a chat request of the agent loop (Lot P2d): the characters of the project memory sent. */
  memory?: number | undefined;
  /**
   * Lot P8b (D-094): how many skills the request offered to the model. A count only: never a name,
   * since a skill of the project is named by whoever wrote the project.
   */
  skills?: number | undefined;
  /** For the request that wrote a summary of the conversation (Lot P2d): the turns it covers. */
  summary?: number | undefined;
  /** For a request of the agent loop after a summary (Lot P2d): the turns the summary replaced. */
  summarised?: number | undefined;
  /** For a request sent again after the engine failed it (Lot P2d): which resend, from 1. */
  resend?: number | undefined;
  /** Lot P2r: the length in characters of the reasoning the model wrote, never its text. */
  reasoning?: number | undefined;
  /** Lot P2r: the kind of an engine's failure (`codes.FAILURE_REASONS`). */
  failure?: string | undefined;
  /** Lot P2r: a step tried again after its resends failed (1 or 2). */
  retry?: number | undefined;
  /** Lot P2r: the characters of a reasoning given back in the request. */
  reasoningSent?: number | undefined;
  /** Lot P2r: for the request that summarised the open answer's first steps, how many. */
  stepsSummary?: number | undefined;
  /** Lot P2t: the mode of the message, on its requests and calls when it is not `manual`. */
  mode?: string | undefined;
  /** Lot P2t: why an edit waited for the user in a mode that applies edits at once. */
  risk?: string | undefined;
  /** Lot P2w: the highest rung of the window's ladder a request of the loop used (`LOG_RUNGS`). */
  rung?: string | undefined;
  /**
   * Lot P4l: why the server refused for want of a licence (`codes.LICENCE_REASONS`); absent for
   * the general case. The end date is never logged.
   */
  licence?: string | undefined;
  /**
   * Lot R8 (D-153): on `call=chat`, the reason the desktop application refused or stopped the
   * request (`codes.DESKTOP_REASONS`); the panel sends it again.
   */
  desktop?: string | undefined;
  /** Lot P2w: how many earlier calls' arguments a request left out. */
  argsMasked?: number | undefined;
  /** Lot P2w: after a hand-over to a fresh window, how many of the answer's steps it stands for. */
  fresh?: number | undefined;
  /** Lot P2k: for `call=rewind`, the action (`modes.CHECKPOINT_ACTIONS`). */
  action?: string | undefined;
  /** Lot P2k: the files put back, those left because they changed since, the edits not kept. */
  files?: number | undefined;
  skipped?: number | undefined;
  missing?: number | undefined;
  /** Lot P2k: 1 when the action made a new conversation (a fork). */
  fork?: number | undefined;
  /**
   * Lot P3 (D-060 (4)): 1 on a chat request sent with a role in force; never the role's id, name
   * or instructions, which are the administrator's text.
   */
  role?: number | undefined;
  /** Lot P3: on `call=agents`, the roles kept and the entries dropped as malformed. */
  roles?: number | undefined;
  /** Lot P3 (D-061): the answers' language when it is not English (`LOG_LANGUAGES`). */
  language?: string | undefined;
  /**
   * Lot P2f (D-062): on a chat request, how many references of the message gave content, the
   * characters of that content and how many were a pointer line; never a path or a text.
   */
  mentions?: number | undefined;
  mentionChars?: number | undefined;
  mentionPointers?: number | undefined;
  /** Lot P2f: on `call=mention_menu`, the rows shown and the files the search looked at. */
  results?: number | undefined;
  indexed?: number | undefined;
  /**
   * Lot P2g: on a chat request, 1 when the message carried the editor's selection or the open
   * file's sentence, and the characters of that context; never a path, a name or a text.
   */
  selection?: number | undefined;
  openFile?: number | undefined;
  contextChars?: number | undefined;
  /** Lot P2g: on `call=drop`, the addresses a drop carried; on the three calls, the references put in. */
  drop?: number | undefined;
  insert?: number | undefined;
  /**
   * Lot P4a: on a chat request, the reasoning level it named (`LOG_EFFORTS`, any other word
   * `other`); absent when it named none.
   */
  effort?: string | undefined;
  /**
   * Lot P4c: on `call=tool` of `list_problems` and of an applied edit, how many problems of the
   * editor the result held and how many were errors; on `call=fix_with`, the problems put in the
   * composer. Never a path, a message or a code.
   */
  problems?: number | undefined;
  errors?: number | undefined;
  /**
   * Lot P5c: on `call=tool` of an edit accepted in part or corrected by the user: the changes the
   * model proposed, those refused and those the user wrote. Never a path, a line or a text.
   */
  changes?: number | undefined;
  refused?: number | undefined;
  corrected?: number | undefined;
  /**
   * Lot M1 (D-137): on `call=claims`, the faults of an answer's claims that its steps contradict,
   * and those that only lack a run to show for them.
   */
  contradicted?: number | undefined;
  unproved?: number | undefined;
  /**
   * Lot M2 (D-138): on `call=mission`, the requirements of the ledger and how many are verified,
   * blocked and deferred, the decomposition's requests, and `fallback=1` when its answer could
   * not be read and one requirement holds the request.
   */
  requirements?: number | undefined;
  verified?: number | undefined;
  blocked?: number | undefined;
  deferred?: number | undefined;
  attempts?: number | undefined;
  fallback?: number | undefined;
  /**
   * Lot R6 (D-151): on `call=mission`, the requirements open (one that names a file not done, a
   * check failed) when the mission's answer was sent back once; a count only.
   */
  sentBack?: number | undefined;
  /** Lot M4 (D-140): on `call=mission`, the completion gate's verdict (`GATE_VERDICTS`). */
  gate?: string | undefined;
  /** Lot M4c (D-143): on `call=mission`, the model profile its work ran under (`PROFILE_NAMES`). */
  profile?: string | undefined;
  /**
   * Lot P4d: on `call=queue`, the messages waiting, or those that joined the open answer; on
   * `call=held`, the characters the request would have had and the limit it was measured against,
   * and `queued=1` when the held message came from the queue. Never a text.
   */
  queued?: number | undefined;
  joined?: number | undefined;
  chars?: number | undefined;
  limit?: number | undefined;
  /** Lot P4e: on `call=tab`, the tabs open after the action (`action=` one of `LOG_TAB_ACTIONS`). */
  tabs?: number | undefined;
  /**
   * Lot P4f: on a chat request that asked for its phases: the furthest place in the server's line
   * it was told (`position=`), the phase it was in when it did not complete (`phase=`, a word of
   * `codes.SERVER_PHASES`), and the server's durations of a completed one.
   */
  position?: number | undefined;
  phase?: string | undefined;
  queuedMs?: number | undefined;
  loadMs?: number | undefined;
  promptMs?: number | undefined;
  thinkMs?: number | undefined;
  outputMs?: number | undefined;
  /**
   * Lot P6b: on `call=dictation`, how it ended (`LOG_DICTATION_ENDS`) and how long it listened;
   * Lot P8h: on `call=edit_in_place`, how it ended (`inplace.INPLACE_ENDS`).
   */
  end?: string | undefined;
  audioMs?: number | undefined;
  /**
   * Lot P8a (D-092): on a chat request, 1 when its final answer was a tool call the engine lost
   * (the server's section 13.3): not shown, not given back, the step sent again.
   */
  lostCall?: number | undefined;
  /** Lot R4 (D-149): on `call=tool`, 1 when a command was given its earlier result, not run again. */
  rerun?: number | undefined;
  /**
   * Lot P7j: on `call=mcp`, the program's place in the user's list, from 1 (never its name), and
   * the tools it listed, written `tools=` on that line.
   */
  server?: number | undefined;
  programTools?: number | undefined;
  /**
   * Lot P7i: on `call=completion`, for the minute it covers: requests sent, answers shown,
   * answers found in memory, requests given up at the next key, refused as busy, failed, 1 when
   * three failures paused the asking, and the slowest tenth of the answers in milliseconds (`ms=`
   * is their median).
   */
  asked?: number | undefined;
  shown?: number | undefined;
  cached?: number | undefined;
  cancelled?: number | undefined;
  busy?: number | undefined;
  failed?: number | undefined;
  paused?: number | undefined;
  slowMs?: number | undefined;
  /** Lot P7l: on `call=hook`, the exit code the terminal gave. */
  exit?: number | undefined;
  /** Lot M3 (D-139): on `call=verify`, the check's kind (`ledger.VERIFICATION_KINDS`). */
  kind?: string | undefined;
  /** Lot M3: on `call=verify`, 1 for the run of the new tests before an implementation. */
  before?: number | undefined;
}

/**
 * Lot P6b: how a dictation ended: with its text (`stopped`, `limit`), dropped by the user
 * (`cancelled`), by the application's own window (`window`), or by a code of the channel; any other
 * code is `other`.
 */
export const LOG_DICTATION_ENDS = [
  "stopped",
  "limit",
  "cancelled",
  "window",
  "not_offered",
  ...CHANNEL_REASONS,
  "busy",
  "speech_busy",
  "speech_unavailable",
  "speech_no_microphone",
  "speech_not_heard",
  "speech_session_unknown",
  "language_not_supported",
  "licence_required",
  "unauthorised",
  "rate_limited",
  "invalid_message",
  "internal_error",
] as const;

/**
 * Lot P7l (D-120): how a hook ended (`call=hook`), the words of `commands.HOOK_ENDS`, kept here so
 * that the log needs no module of the commands (a test holds the two lists equal).
 */
export const LOG_HOOK_ENDS = [
  "passed",
  "failed",
  "unknown",
  "timeout",
  "stopped",
  "refused",
  "no_terminal",
] as const;

/**
 * Lot P8n (D-113): how a reading aloud ended: the contract's ends (`finished`, `stopped`,
 * `replaced`, `window`), skipped for the rate (`limit`), an application that does not offer it
 * (`not_offered`), or a code of the channel; any other code is `other`. Kept here, as the
 * dictation's, so that the log needs no module of the panel.
 */
export const LOG_READ_ENDS = [
  "finished",
  "stopped",
  "replaced",
  "window",
  "limit",
  "not_offered",
  ...CHANNEL_REASONS,
  "busy",
  "speech_busy",
  "speech_unavailable",
  "licence_required",
  "rate_limited",
  "invalid_message",
  "internal_error",
] as const;

/**
 * Lot P4e: what a `call=tab` line did: a new tab, a tab shown, closed, a conversation opened from
 * History in a tab, retitled, forked into a tab, the tabs put back after a reload, a deletion from
 * History, or an action refused (the ceiling, a working tab).
 */
export const LOG_TAB_ACTIONS = [
  "new",
  "select",
  "close",
  "open",
  "retitle",
  "fork",
  "restore",
  "delete",
  "refused",
] as const;

/** Lot P3: the short codes of the answers' languages a log line may carry. */
export const LOG_LANGUAGES = ["en", "fr"] as const;

/**
 * Lot P4a: the reasoning levels a log line names as they are: the contract's words and the two
 * other words the Mac's server published on 6 December 2026; any other word is `other`.
 */
export const LOG_EFFORTS = ["off", "low", "medium", "high", "on", "xhigh", "max"] as const;

function oneOf(value: unknown, list: readonly string[]): string | undefined {
  return typeof value === "string" && list.includes(value) ? value : undefined;
}

const ALIAS_PATTERN = /^[A-Za-z0-9_.:/-]{1,128}$/;
const DETAIL_PATTERN = /^[A-Z0-9_]{1,32}$/;

function count(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

/** `2026-10-27T10:00:00.000Z call=models status=200 ms=12 code=...`, fields in a fixed order. */
export function formatCallLine(record: CallRecord, now: Date): string {
  const parts: string[] = [now.toISOString()];
  if ((CALL_NAMES as readonly string[]).includes(record.call)) {
    parts.push(`call=${record.call}`);
  }
  const fields: [string, number | undefined][] = [
    ["status", count(record.status)],
    ["ms", count(record.durationMs)],
  ];
  for (const [name, value] of fields) {
    if (value !== undefined) {
      parts.push(`${name}=${value}`);
    }
  }
  if (typeof record.alias === "string" && ALIAS_PATTERN.test(record.alias)) {
    parts.push(`alias=${record.alias}`);
  }
  const tokens: [string, number | undefined][] = [
    ["prompt_tokens", count(record.promptTokens)],
    ["completion_tokens", count(record.completionTokens)],
    ["tool_calls", count(record.toolCalls)],
    ["first_ms", count(record.firstMs)],
    ["dropped", count(record.dropped)],
    ["images", count(record.images)],
    ["image_bytes", count(record.imageBytes)],
    ["masked", count(record.masked)],
    ["memory", count(record.memory)],
    ["skills", count(record.skills)],
    ["summary", count(record.summary)],
    ["summarised", count(record.summarised)],
    ["resend", count(record.resend)],
    ["retry", count(record.retry)],
    ["reasoning", count(record.reasoning)],
    ["reasoning_sent", count(record.reasoningSent)],
    ["steps_summary", count(record.stepsSummary)],
    ["args_masked", count(record.argsMasked)],
    ["fresh", count(record.fresh)],
    ["files", count(record.files)],
    ["skipped", count(record.skipped)],
    ["missing", count(record.missing)],
    ["fork", count(record.fork)],
    ["role", count(record.role)],
    ["roles", count(record.roles)],
    ["mentions", count(record.mentions)],
    ["mention_chars", count(record.mentionChars)],
    ["mention_pointers", count(record.mentionPointers)],
    ["results", count(record.results)],
    ["indexed", count(record.indexed)],
    ["selection", count(record.selection)],
    ["open_file", count(record.openFile)],
    ["ctx_chars", count(record.contextChars)],
    ["drop", count(record.drop)],
    ["insert", count(record.insert)],
    ["problems", count(record.problems)],
    ["errors", count(record.errors)],
    ["changes", count(record.changes)],
    ["refused", count(record.refused)],
    ["corrected", count(record.corrected)],
    ["contradicted", count(record.contradicted)],
    ["unproved", count(record.unproved)],
    ["requirements", count(record.requirements)],
    ["verified", count(record.verified)],
    ["blocked", count(record.blocked)],
    ["deferred", count(record.deferred)],
    ["attempts", count(record.attempts)],
    ["fallback", count(record.fallback)],
    ["sent_back", count(record.sentBack)],
    ["queued", count(record.queued)],
    ["joined", count(record.joined)],
    ["chars", count(record.chars)],
    ["limit", count(record.limit)],
    ["tabs", count(record.tabs)],
    ["position", count(record.position)],
    ["queued_ms", count(record.queuedMs)],
    ["load_ms", count(record.loadMs)],
    ["prompt_ms", count(record.promptMs)],
    ["think_ms", count(record.thinkMs)],
    ["output_ms", count(record.outputMs)],
    ["audio_ms", count(record.audioMs)],
    ["lost_call", count(record.lostCall)],
    ["rerun", count(record.rerun)],
    ["server", count(record.server)],
    ["asked", count(record.asked)],
    ["shown", count(record.shown)],
    ["cached", count(record.cached)],
    ["cancelled", count(record.cancelled)],
    ["busy", count(record.busy)],
    ["failed", count(record.failed)],
    ["paused", count(record.paused)],
    ["slow_ms", count(record.slowMs)],
    ["exit", count(record.exit)],
    ["before", count(record.before)],
  ];
  for (const [name, value] of tokens) {
    if (value !== undefined) {
      parts.push(`${name}=${value}`);
    }
  }
  if (isMachineCode(record.code)) {
    parts.push(`code=${record.code}`);
  }
  if (isFailureReason(record.failure)) {
    parts.push(`failure=${record.failure}`);
  }
  if (typeof record.detail === "string" && DETAIL_PATTERN.test(record.detail)) {
    parts.push(`detail=${record.detail}`);
  }
  const step = count(record.step);
  if (step !== undefined) {
    parts.push(`step=${step}`);
  }
  if (record.call === "mcp") {
    const listed = count(record.programTools);
    if (listed !== undefined) {
      parts.push(`tools=${listed}`);
    }
  } else if (Array.isArray(record.tools) && record.tools.length > 0) {
    const names = record.tools.map((name) => oneOf(name, LOG_TOOL_NAMES) ?? "other");
    parts.push(`tools=${names.join(",")}`);
  }
  const named: [string, string | undefined][] = [
    ["tool", oneOf(record.tool, LOG_TOOL_NAMES)],
    // Lot M3 (D-139): a check's kind and its outcome, one of the six.
    ["kind", record.call === "verify" ? oneOf(record.kind, VERIFICATION_KINDS) : undefined],
    [
      "outcome",
      record.call === "verify"
        ? oneOf(record.outcome, OUTCOMES)
        : oneOf(record.outcome, LOG_TOOL_OUTCOMES),
    ],
    ["reason", oneOf(record.reason, LOG_TOOL_REASONS)],
    ["via", oneOf(record.via, LOG_TOOL_SOURCES)],
    ["mode", oneOf(record.mode, MODES)],
    ["risk", oneOf(record.risk, EDIT_RISKS)],
    ["rung", oneOf(record.rung, LOG_RUNGS)],
    ["gate", oneOf(record.gate, GATE_VERDICTS)],
    ["profile", oneOf(record.profile, PROFILE_NAMES)],
    ["licence", oneOf(record.licence, LICENCE_REASONS)],
    ["desktop", oneOf(record.desktop, DESKTOP_REASONS)],
    [
      "action",
      record.call === "tab"
        ? oneOf(record.action, LOG_TAB_ACTIONS)
        : oneOf(record.action, CHECKPOINT_ACTIONS),
    ],
    ["phase", oneOf(record.phase, SERVER_PHASES)],
    ["lang", oneOf(record.language, LOG_LANGUAGES)],
    [
      "effort",
      typeof record.effort === "string"
        ? (oneOf(record.effort, LOG_EFFORTS) ?? "other")
        : undefined,
    ],
    [
      "end",
      typeof record.end === "string"
        ? (oneOf(
            record.end,
            record.call === "edit_in_place"
              ? INPLACE_ENDS
              : record.call === "read_aloud"
                ? LOG_READ_ENDS
                : record.call === "mcp"
                  ? MCP_ENDS
                  : record.call === "hook"
                    ? LOG_HOOK_ENDS
                    : LOG_DICTATION_ENDS,
          ) ?? "other")
        : undefined,
    ],
  ];
  for (const [name, value] of named) {
    if (value !== undefined) {
      parts.push(`${name}=${value}`);
    }
  }
  return parts.join(" ");
}

export class CallLog {
  constructor(
    private readonly sink: (line: string) => void,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  record(record: CallRecord): void {
    this.sink(formatCallLine(record, this.clock()));
  }
}
