/**
 * One streamed chat call of the panel: `POST /ide/v1/chat/completions`, sent **once**. No retry,
 * automatic or hidden: a failure is returned to the caller, which shows it once. A stop aborts the
 * request's signal, which closes the connection at once; nothing more is read after it.
 * Composes `transport.open` and `sse.parseSse`; maps a refusal with `client.failureFromResponse`.
 * It does not use the frozen provider of the editor's chat (`provider`, `convert`, `tokens`): the
 * small duplication of the stream loop is accepted and written in docs/ARCHITECTURE.md.
 * One log line per call: codes, status, durations and counts only.
 * Lot P4f: a call that asks for its phases (`options.phases`) tells where the server has it, and
 * counts a short silence as a lost connection. The rule of a refusal of the server's line
 * (`busyPause`) and the count of the window's own requests (`WindowLine`) live here too; the
 * caller applies them.
 */
import { failureFromResponse, type ClientOptions, type LineStatus } from "./client";
import {
  CabinetError,
  SERVER_PHASES,
  codeOf,
  type BusyNumbers,
  type FailureReason,
  type LicenceFacts,
  type MachineCode,
  type OverflowNumbers,
  type ServerPhaseWord,
} from "./codes";
import { MAX_REASONING_CHARS, type ChatBody, type RawToolCall } from "./conversation";
import { toolNamesForLog, type CallRecord } from "./log";
import { parseSse } from "./sse";
import { open } from "./transport";

export const CHAT_PATH = "/ide/v1/chat/completions";

/**
 * Lot P4f: with its phases asked, a request that gets nothing for this long has lost its
 * connection (contract section 3, **Phases**: the server says its phase again every 5 seconds).
 */
export const PHASE_SILENCE_SECONDS = 15;

/** Lot P4f: where the server has a request: one word and the numbers that go with it. */
export interface ServerPhase {
  phase: ServerPhaseWord;
  /** `queued`: the place in the line, from 1. */
  position?: number;
  /** `loading` and `reading`: the requests that reached the same model first. */
  modelAhead?: number;
  /** `calling`: the pieces of the tool call written so far. */
  pieces?: number;
}

/** Lot P4f: the server's durations of a completed request; a value it did not give is absent. */
export interface ServerTimings {
  queuedMs?: number;
  loadMs?: number;
  promptMs?: number;
  reasoningMs?: number;
  outputMs?: number;
}

export interface ChatHandlers {
  /** The first event of the answer arrived: the server has read the request. */
  onFirstEvent(): void;
  /** A piece of the answer's text, in order. */
  onText(delta: string): void;
  /** Lot P2r: a piece of the model's reasoning, in order (before the text and the calls). */
  onReasoning?(delta: string): void;
  /** Lot P4f: a phase of the request, and each of its beats. */
  onPhase?(phase: ServerPhase): void;
  /**
   * Lot R8 (D-153): everything this request showed and kept is dropped (its text, its reasoning),
   * since the same request goes again: the desktop application stopped it. Called by the session's
   * line (`sendInLine`) before it sends again; `streamChat` itself never calls it.
   */
  onDropped?(): void;
}

export interface ChatResult {
  outcome: "complete" | "stopped" | "failed";
  /** Whether the first event had arrived when the call ended. */
  phase: "reading" | "answering";
  code?: MachineCode | undefined;
  overflow?: OverflowNumbers | undefined;
  status?: number | undefined;
  finish?: string | undefined;
  promptTokens?: number | undefined;
  completionTokens?: number | undefined;
  durationMs: number;
  firstMs?: number | undefined;
  /** The tool calls of the answer, complete, in the order of their index (Lot P0b). */
  toolCalls?: RawToolCall[] | undefined;
  /**
   * Lot P2r: the model's reasoning, its pieces joined in order; absent when it wrote none, or
   * when it was longer than `MAX_REASONING_CHARS` (it is then dropped whole, never cut, since it is
   * given back unchanged).
   */
  reasoning?: string | undefined;
  /** Lot P2r: the kind of an engine's failure, as the server named it. */
  reason?: FailureReason | undefined;
  /** Lot P4f: what a refusal of the server's line said. */
  busy?: BusyNumbers | undefined;
  /** Lot P4f: the server's durations, when the request asked for its phases and completed. */
  timings?: ServerTimings | undefined;
  /** Lot P4l: what a `licence_required` refusal said (its reason, the end date of `ended`). */
  licence?: LicenceFacts | undefined;
}

type Loose = Record<string, unknown>;

/** The longest call id and tool name kept from the stream; longer ones are cut. */
const MAX_CALL_FIELD_CHARS = 256;

/** One piece of a tool call in a stream chunk (the server sends whole calls; split ones are joined). */
export interface ToolCallDelta {
  index: number;
  id: string | undefined;
  name: string | undefined;
  arguments: string;
}

/** The tool call pieces a stream chunk carries, as the contract's section 3 describes them. */
export function readToolCallDeltas(value: unknown): ToolCallDelta[] {
  const record = asRecord(value);
  const choice = Array.isArray(record?.["choices"]) ? asRecord(record["choices"][0]) : undefined;
  const calls = asRecord(choice?.["delta"])?.["tool_calls"];
  if (!Array.isArray(calls)) {
    return [];
  }
  const out: ToolCallDelta[] = [];
  calls.forEach((item: unknown, position: number) => {
    const call = asRecord(item);
    if (call === undefined) {
      return;
    }
    const fn = asRecord(call["function"]);
    const id = call["id"];
    const name = fn?.["name"];
    const args = fn?.["arguments"];
    out.push({
      index: count(call["index"]) ?? position,
      id: typeof id === "string" ? id.slice(0, MAX_CALL_FIELD_CHARS) : undefined,
      name: typeof name === "string" ? name.slice(0, MAX_CALL_FIELD_CHARS) : undefined,
      arguments: typeof args === "string" ? args : "",
    });
  });
  return out;
}

/** Joins the pieces of the tool calls by index, keeping the first id and name of each. */
export class ToolCallCollector {
  private readonly calls = new Map<number, RawToolCall>();

  add(deltas: readonly ToolCallDelta[]): void {
    for (const delta of deltas) {
      const call = this.calls.get(delta.index) ?? { id: "", name: "", arguments: "" };
      if (call.id === "" && delta.id !== undefined) {
        call.id = delta.id;
      }
      if (call.name === "" && delta.name !== undefined) {
        call.name = delta.name;
      }
      call.arguments += delta.arguments;
      this.calls.set(delta.index, call);
    }
  }

  /** The complete calls; a call without an id gets one from its index. */
  done(): RawToolCall[] {
    return [...this.calls.entries()]
      .sort(([a], [b]) => a - b)
      .map(([index, call]) => ({ ...call, id: call.id === "" ? `call_${index}` : call.id }));
  }
}

function asRecord(value: unknown): Loose | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Loose)
    : undefined;
}

function count(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

/** What one stream chunk carries for a plain chat: text, a finish reason, usage. */
export function readChunk(value: unknown): {
  text: string;
  finish: string | undefined;
  usage: { prompt: number | undefined; completion: number | undefined } | undefined;
} {
  const record = asRecord(value);
  const choice = Array.isArray(record?.["choices"]) ? asRecord(record["choices"][0]) : undefined;
  const delta = asRecord(choice?.["delta"]);
  const content = delta?.["content"];
  const finish = choice?.["finish_reason"];
  const usage = asRecord(record?.["usage"]);
  return {
    text: typeof content === "string" ? content : "",
    finish: typeof finish === "string" && /^[a-z_]{1,32}$/.test(finish) ? finish : undefined,
    usage:
      usage === undefined
        ? undefined
        : { prompt: count(usage["prompt_tokens"]), completion: count(usage["completion_tokens"]) },
  };
}

/**
 * The piece of reasoning one stream chunk carries (Lot P2r, `delta.reasoning`), or `""`. Read
 * apart from `readChunk`, whose shape is pinned.
 */
export function readReasoning(value: unknown): string {
  const record = asRecord(value);
  const choice = Array.isArray(record?.["choices"]) ? asRecord(record["choices"][0]) : undefined;
  const reasoning = asRecord(choice?.["delta"])?.["reasoning"];
  return typeof reasoning === "string" ? reasoning : "";
}

const TIMING_FIELDS = [
  ["queued_ms", "queuedMs"],
  ["load_ms", "loadMs"],
  ["prompt_ms", "promptMs"],
  ["reasoning_ms", "reasoningMs"],
  ["output_ms", "outputMs"],
] as const;

/**
 * Lot P4f: what a chunk of the stream says of the request itself, an object with an `event` key
 * and no `choices` (contract section 3, **Phases**): a phase, the end with its durations, or
 * something this version does not know (`other`). `undefined` for a chunk of the answer.
 */
export function readServerEvent(
  value: unknown,
):
  | { kind: "phase"; phase: ServerPhase }
  | { kind: "end"; timings: ServerTimings }
  | { kind: "other" }
  | undefined {
  const record = asRecord(value);
  const event = record?.["event"];
  if (record === undefined || typeof event !== "string" || "choices" in record) {
    return undefined;
  }
  if (event === "phase") {
    const word = SERVER_PHASES.find((each) => each === record["phase"]);
    if (word === undefined) {
      return { kind: "other" };
    }
    const phase: ServerPhase = { phase: word };
    const position = count(record["position"]);
    const modelAhead = count(record["model_ahead"]);
    const pieces = count(record["pieces"]);
    if (position !== undefined) {
      phase.position = position;
    }
    if (modelAhead !== undefined) {
      phase.modelAhead = modelAhead;
    }
    if (pieces !== undefined) {
      phase.pieces = pieces;
    }
    return { kind: "phase", phase };
  }
  if (event === "end") {
    const given = asRecord(record["timings"]);
    const timings: ServerTimings = {};
    for (const [field, name] of TIMING_FIELDS) {
      const ms = count(given?.[field]);
      if (ms !== undefined) {
        timings[name] = ms;
      }
    }
    return { kind: "end", timings };
  }
  return { kind: "other" };
}

/** Lot P4f: the phases in which the model produces: the request is no longer only read. */
const ANSWERING_PHASES: ReadonlySet<ServerPhaseWord> = new Set(["reasoning", "writing", "calling"]);

/** Whether a chunk carries something the model wrote, or ends the answer. */
function carriesAnswer(value: unknown): boolean {
  const piece = readChunk(value);
  return (
    piece.text !== "" ||
    piece.finish !== undefined ||
    readReasoning(value) !== "" ||
    readToolCallDeltas(value).length > 0
  );
}

/** Lot P4f: the longest random part added to a pause after a full line. */
const BUSY_JITTER_MS = 5_000;
/** Lot P4f (server's `CODER-EXTENSION.md` 9.3): the pauses after `queue_full`, in order. */
export const BUSY_FULL_PAUSES_MS: readonly number[] = [15_000, 30_000, 60_000];
/** Lot P4f: how many times a request that waited the whole wait (`queue_timeout`) goes again. */
export const BUSY_TIMEOUT_TRIES = 3;

/**
 * Lot P4f: the pause before a request the server's line refused goes again, by the server's rule:
 * after `queue_timeout` 1 to 3 seconds at random, three times at most; after `queue_full` 15,
 * then 30, then 60 seconds, each with a random part. `undefined`: it is not sent again. `tried`
 * counts the refusals of each kind already answered; `random` is in [0, 1).
 */
export function busyPause(
  busy: BusyNumbers | undefined,
  tried: { timeout: number; full: number },
  random: () => number,
): number | undefined {
  if (busy?.reason === "queue_timeout") {
    return tried.timeout < BUSY_TIMEOUT_TRIES ? Math.round(1_000 + random() * 2_000) : undefined;
  }
  if (busy?.reason === "queue_full") {
    const base = BUSY_FULL_PAUSES_MS[tried.full];
    return base === undefined ? undefined : Math.round(base + random() * BUSY_JITTER_MS);
  }
  return undefined;
}

/** Lot R8 (D-153): the wait of the desktop's two reasons when `retry_after_seconds` is missing. */
export const DESKTOP_RETRY_SECONDS = 5;
/** Lot R8: the longest wait the panel takes from `retry_after_seconds` (Stop ends it at once). */
export const MAX_DESKTOP_RETRY_SECONDS = 300;
/** Lot R8: the longest random part added to that wait. */
export const DESKTOP_JITTER_MS = 2_000;

/**
 * Lot R8 (D-153, the server's `CODER-EXTENSION.md` 22.5): the pause before a request the desktop
 * application refused or stopped goes again: `retry_after_seconds` (5 when missing or unreadable,
 * at most 300) plus a random part. There is no limit of tries: it goes again until it is served
 * or the person presses Stop. `random` is in [0, 1).
 */
export function desktopPause(busy: BusyNumbers | undefined, random: () => number): number {
  const seconds = Math.min(
    busy?.retryAfterSeconds ?? DESKTOP_RETRY_SECONDS,
    MAX_DESKTOP_RETRY_SECONDS,
  );
  return seconds * 1_000 + Math.round(random() * DESKTOP_JITTER_MS);
}

/** Lot P4f (contract section 8): the line is read at most this often, whatever the tabs ask. */
export const STATUS_EVERY_MS = 5_000;

/**
 * Lot P4f: what the tabs of one window share about the server's line: how many of their requests
 * are with the server now (a request refused `user_busy` goes again once one of them has ended,
 * never on a timer), and the last read of `GET /ide/v1/status`, shared so that it is asked once
 * for all of them.
 */
export class WindowLine {
  private running = 0;
  private waiters = new Set<() => void>();
  private status: { at: number; read: Promise<LineStatus | undefined> } | undefined;

  /**
   * A request goes to the server; the function returned says it has ended (once). One the line
   * refused freed no place, so it wakes nobody (two refused requests would otherwise resend each
   * other without end), unless nothing else of this window is with the server.
   */
  begin(): (refused?: boolean) => void {
    this.running += 1;
    let ended = false;
    return (refused = false) => {
      if (ended) {
        return;
      }
      ended = true;
      this.running -= 1;
      if (refused && this.running > 0) {
        return;
      }
      for (const wake of [...this.waiters]) {
        wake();
      }
    };
  }

  /** The requests of this window that are with the server. */
  get count(): number {
    return this.running;
  }

  /** Resolves when one of the window's requests ends, or the signal aborts. */
  oneEnded(signal: AbortSignal): Promise<void> {
    return new Promise((resolve) => {
      if (signal.aborted) {
        resolve();
        return;
      }
      const wake = (): void => {
        this.waiters.delete(wake);
        signal.removeEventListener("abort", wake);
        resolve();
      };
      this.waiters.add(wake);
      signal.addEventListener("abort", wake);
    });
  }

  /** The line as read last, read again once it is older than `everyMs`; a failed read is empty. */
  readStatus(
    read: () => Promise<LineStatus>,
    now: number,
    everyMs: number = STATUS_EVERY_MS,
  ): Promise<LineStatus | undefined> {
    if (this.status === undefined || now - this.status.at >= everyMs) {
      this.status = { at: now, read: read().catch(() => undefined) };
    }
    return this.status.read;
  }
}

/** Sends the body once and streams the answer. Never throws: the outcome says what happened. */
export async function streamChat(
  options: ClientOptions,
  body: ChatBody,
  handlers: ChatHandlers,
  signal: AbortSignal,
  log: (record: CallRecord) => void,
  clock: () => number = Date.now,
): Promise<ChatResult> {
  const started = clock();
  const record: CallRecord = { call: "chat", alias: body.model, durationMs: 0 };
  const result: ChatResult = { outcome: "complete", phase: "reading", durationMs: 0 };
  const collector = new ToolCallCollector();
  let reasoning = "";
  // Lot P4f: the phase the server named last, and the furthest place in its line.
  let serverPhase: ServerPhaseWord | undefined;
  let position: number | undefined;
  const asked = options.phases === true;
  const answering = (): void => {
    if (result.phase === "reading") {
      result.phase = "answering";
      result.firstMs = clock() - started;
      handlers.onFirstEvent();
    }
  };
  try {
    const reply = await open(
      asked
        ? { ...options, silenceSeconds: options.silenceSeconds ?? PHASE_SILENCE_SECONDS }
        : options,
      {
        method: "POST",
        path: CHAT_PATH,
        body: JSON.stringify(
          asked
            ? { ...body, stream_options: { ...body.stream_options, include_phases: true } }
            : body,
        ),
        accept: "text/event-stream",
        signal,
      },
    );
    result.status = reply.status;
    if (reply.status < 200 || reply.status >= 300) {
      throw failureFromResponse(reply.status, await reply.text(), "ide");
    }
    try {
      for await (const event of parseSse(reply.chunks())) {
        const said = event.kind === "data" ? readServerEvent(event.value) : undefined;
        if (said !== undefined) {
          // What the server says of the request is never a piece of the answer.
          if (said.kind === "phase") {
            serverPhase = said.phase.phase;
            if (said.phase.position !== undefined) {
              position = Math.max(position ?? 0, said.phase.position);
            }
            if (ANSWERING_PHASES.has(said.phase.phase)) {
              answering();
            }
            handlers.onPhase?.(said.phase);
          } else if (said.kind === "end") {
            result.timings = said.timings;
          }
          continue;
        }
        // With phases, the stream opens before the model has written anything: the answer begins
        // with its first piece. Without them, with the first event, as before.
        if (!asked || (event.kind === "data" && carriesAnswer(event.value))) {
          answering();
        }
        if (event.kind === "error") {
          throw new CabinetError(event.code, {
            ...(event.reason === undefined ? {} : { reason: event.reason }),
            ...(event.overflow === undefined ? {} : { overflow: event.overflow }),
            ...(event.busy === undefined ? {} : { busy: event.busy }),
          });
        }
        if (event.kind === "done") {
          break;
        }
        const thought = readReasoning(event.value);
        if (thought !== "") {
          reasoning += thought;
          handlers.onReasoning?.(thought);
        }
        const piece = readChunk(event.value);
        if (piece.text !== "") {
          handlers.onText(piece.text);
        }
        collector.add(readToolCallDeltas(event.value));
        result.finish = piece.finish ?? result.finish;
        if (piece.usage !== undefined) {
          result.promptTokens = piece.usage.prompt;
          result.completionTokens = piece.usage.completion;
        }
      }
    } catch (error) {
      // A connection that drops after the answer started is a stream that stopped.
      if (error instanceof CabinetError && error.code === "unreachable") {
        throw new CabinetError("stream_truncated");
      }
      throw error;
    } finally {
      if (signal.aborted) {
        reply.destroy();
      }
    }
    if (signal.aborted) {
      throw new CabinetError("cancelled");
    }
  } catch (error) {
    const code = signal.aborted ? "cancelled" : codeOf(error);
    result.outcome = code === "cancelled" ? "stopped" : "failed";
    result.code = code;
    if (error instanceof CabinetError && error.overflow !== undefined && code !== "cancelled") {
      result.overflow = error.overflow;
    }
    if (error instanceof CabinetError && error.reason !== undefined && code !== "cancelled") {
      result.reason = error.reason;
      record.failure = error.reason;
    }
    if (error instanceof CabinetError && error.busy !== undefined && code !== "cancelled") {
      result.busy = error.busy;
      record.limit = error.busy.limit;
    }
    // Lot P4l: the log keeps the reason only, never the date.
    if (error instanceof CabinetError && error.licence !== undefined && code !== "cancelled") {
      result.licence = error.licence;
      record.licence = error.licence.reason;
    }
  }
  record.position = position;
  if (result.outcome !== "complete") {
    record.phase = serverPhase;
  }
  if (result.timings !== undefined) {
    record.queuedMs = result.timings.queuedMs;
    record.loadMs = result.timings.loadMs;
    record.promptMs = result.timings.promptMs;
    record.thinkMs = result.timings.reasoningMs;
    record.outputMs = result.timings.outputMs;
  }
  if (reasoning !== "") {
    record.reasoning = reasoning.length;
    if (reasoning.length <= MAX_REASONING_CHARS) {
      result.reasoning = reasoning;
    }
  }
  const calls = collector.done();
  if (calls.length > 0 && result.outcome === "complete") {
    result.toolCalls = calls;
    record.toolCalls = calls.length;
    record.tools = toolNamesForLog(calls.map((call) => call.name));
  }
  result.durationMs = clock() - started;
  record.durationMs = result.durationMs;
  record.status = result.status;
  record.promptTokens = result.promptTokens;
  record.completionTokens = result.completionTokens;
  record.firstMs = result.firstMs;
  record.code = result.code;
  log(record);
  return result;
}
