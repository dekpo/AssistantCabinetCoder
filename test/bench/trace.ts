/**
 * Lot L02 (D-146): the steps of a bench run, kept on request (`--trace <folder>`). One JSONL file
 * for each run; its format is written in `docs/BENCH-TRACE-FORMAT.md` (version `TRACE_FORMAT`).
 *
 * The trace is written by the bench only, never by the panel: it works through the two seams the
 * session already has (`SessionOptions.send`, the streamed call, and `SessionHost.log`, the call
 * records), so no switch of the session or of the panel exists for it (`test/trace.test.ts` holds
 * that). The projects of the bench are invented, so a trace holds no user content.
 *
 * Here: the events and their order, the file name of a run, the writer, and the wrapper of the
 * streamed call. Pure but for the file it appends to.
 */
import { appendFileSync, existsSync, mkdirSync } from "node:fs";
import * as path from "node:path";
import type { ChatHandlers, ChatResult, streamChat } from "../../src/chat";
import type { ChatBody } from "../../src/conversation";
import type { CallRecord } from "../../src/log";

/** The version of the trace's format (`docs/BENCH-TRACE-FORMAT.md`). */
export const TRACE_FORMAT = 1;

/** The kinds of line a trace holds, in the order a run produces them. */
export const TRACE_KINDS = [
  "header",
  "tool_result",
  "request",
  "assistant",
  "event",
  "end",
] as const;
export type TraceKind = (typeof TRACE_KINDS)[number];

/** What a trace says of the run that wrote it: its first line. */
export interface TraceHeader {
  task: number;
  /** The run's number in the sitting, from 1. */
  run: number;
  /** For a task of several messages: the message's number, from 1. */
  message?: number | undefined;
  model: string;
  /** The bench's arm (`off`, `ledger`, `verify`, `full`). */
  arm: string;
  /** Every switch of the bench that shapes the session, by its option's name. */
  switches: Readonly<Record<string, string | number | boolean>>;
  /** The extension's version (`package.json`). */
  extension: string;
  /** The server's version (`GET /health`), `unknown` when it did not say. */
  server: string;
  /** The wall-clock time the run began, ISO 8601. */
  started: string;
}

/** A tool call of an assistant message, as the model wrote it. */
export interface TracedCall {
  id: string;
  name: string;
  /** The arguments as the model wrote them: a JSON text, never parsed here. */
  arguments: string;
}

/** The file name of a run's trace: no character a file system refuses, `:` written as `_`. */
export function traceFileName(task: number, model: string, run: number, message?: number): string {
  const safe = model.replace(/[^A-Za-z0-9._-]/g, "_");
  const part = message === undefined ? "" : `.m${String(message)}`;
  return `task${String(task)}${part}.${safe}.run${String(run)}.jsonl`;
}

interface Sequenced {
  /** The line's number in the file, from 0. */
  n: number;
  /** Milliseconds since the run began. */
  t: number;
  kind: TraceKind;
}

/** The tool call ids and names of the assistant messages sent so far, to name a result. */
type CallNames = Map<string, { name: string; arguments: string }>;

/** The writer of one run's trace. A run that did not start writes nothing. */
export class RunTrace {
  private count = 0;
  private readonly began: number;
  private readonly seen = new Set<string>();
  private readonly calls: CallNames = new Map();
  private ended = false;

  readonly file: string;

  constructor(
    file: string,
    header: TraceHeader,
    private readonly clock: () => number = Date.now,
  ) {
    mkdirSync(path.dirname(file), { recursive: true });
    this.file = freeTraceFile(file);
    this.began = clock();
    this.write("header", { format: TRACE_FORMAT, ...header });
  }

  /** Lines written so far (the header counts). */
  get lines(): number {
    return this.count;
  }

  /**
   * A request as the session sent it. The tool results it carries for the first time are written
   * just before it, each as `tool_result`: they are what the engine's tools returned to the model.
   */
  request(body: ChatBody): void {
    for (const message of body.messages) {
      if (message.role === "assistant" && "tool_calls" in message) {
        for (const call of message.tool_calls) {
          this.calls.set(call.id, {
            name: call.function.name,
            arguments: call.function.arguments,
          });
        }
      }
    }
    for (const message of body.messages) {
      if (message.role === "tool" && !this.seen.has(message.tool_call_id)) {
        this.seen.add(message.tool_call_id);
        const call = this.calls.get(message.tool_call_id);
        this.write("tool_result", {
          id: message.tool_call_id,
          ...(call === undefined ? {} : { name: call.name }),
          content: message.content,
        });
      }
    }
    this.write("request", { body });
  }

  /** The answer to the request just written: reasoning apart, text, calls, how it ended. */
  assistant(answer: {
    reasoning: string;
    text: string;
    calls: readonly TracedCall[];
    result: ChatResult;
  }): void {
    const { result } = answer;
    this.write("assistant", {
      reasoning: answer.reasoning,
      text: answer.text,
      tool_calls: answer.calls,
      outcome: result.outcome,
      ...(result.code === undefined ? {} : { code: result.code }),
      ...(result.reason === undefined ? {} : { reason: result.reason }),
      ...(result.finish === undefined ? {} : { finish: result.finish }),
      ...(result.promptTokens === undefined ? {} : { prompt_tokens: result.promptTokens }),
      ...(result.completionTokens === undefined
        ? {}
        : { completion_tokens: result.completionTokens }),
      duration_ms: result.durationMs,
    });
  }

  /**
   * An event of the engine: a record of the panel's own log (a tool's outcome and reason, a
   * hand-over's rung, a relaunch, the mission's gate). The log never carries a message, a file or
   * an argument, so neither does this line.
   */
  event(record: CallRecord): void {
    this.write("event", { record });
  }

  /** The run's bench line, once the scorer has judged it: the last line. */
  end(line: Readonly<Record<string, unknown>>): void {
    if (!this.ended) {
      this.ended = true;
      this.write("end", { line });
    }
  }

  private write(kind: TraceKind, fields: Record<string, unknown>): void {
    const head: Sequenced = { n: this.count, t: this.clock() - this.began, kind };
    this.count += 1;
    appendFileSync(this.file, `${JSON.stringify({ ...head, ...fields })}\n`);
  }
}

/**
 * The file a trace goes to: `file` itself, or, when a file of that name is there, the same name
 * with `.2`, `.3`... before its extension. A trace is never overwritten nor appended to.
 */
export function freeTraceFile(file: string): string {
  let free = file;
  for (let again = 2; existsSync(free); again += 1) {
    free = file.replace(/\.jsonl$/, `.${String(again)}.jsonl`);
  }
  return free;
}

/** The holder the bench keeps: the trace of the run in progress, or none. */
export interface TraceHolder {
  current?: RunTrace | undefined;
}

/**
 * The streamed call with the run's trace around it: the request is written as the session sends it,
 * the answer when it ends, and the pieces of reasoning and text are collected on the way through
 * the session's own handlers, which are called as before. Without a trace in progress the call is
 * passed through untouched.
 */
export function tracedSend(send: typeof streamChat, holder: TraceHolder): typeof streamChat {
  return async (options, body, handlers, signal, log, clock) => {
    const trace = holder.current;
    if (trace === undefined) {
      return send(options, body, handlers, signal, log, clock);
    }
    trace.request(body);
    let reasoning = "";
    let text = "";
    const watching: ChatHandlers = {
      ...handlers,
      onText: (delta) => {
        text += delta;
        handlers.onText(delta);
      },
      onReasoning: (delta) => {
        reasoning += delta;
        handlers.onReasoning?.(delta);
      },
    };
    const result = await send(options, body, watching, signal, log, clock);
    trace.assistant({
      reasoning,
      text,
      calls: (result.toolCalls ?? []).map((call) => ({
        id: call.id,
        name: call.name,
        arguments: call.arguments,
      })),
      result,
    });
    return result;
  };
}

/** A log that also tells the trace of the run in progress, in order with its requests. */
export function tracedLog(
  log: (record: CallRecord) => void,
  holder: TraceHolder,
): (record: CallRecord) => void {
  return (record) => {
    log(record);
    holder.current?.event(record);
  };
}
