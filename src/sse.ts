/**
 * Incremental parser of the server's event stream (docs/IDE-CONTRACT.md section 3).
 * Pure. Lines may be split across chunks; `: comment` lines are ignored; `data: [DONE]` ends;
 * a `{"error":...}` event and invalid JSON are typed errors that never carry the payload.
 */
import { StringDecoder } from "node:string_decoder";
import {
  busyFrom,
  codeFromEnvelope,
  overflowFrom,
  reasonFrom,
  type BusyNumbers,
  type FailureReason,
  type MachineCode,
  type OverflowNumbers,
} from "./codes";

/**
 * An error event keeps its code and, from its envelope's `data` (Lot P2r), only the kind of an
 * engine's failure and the numbers of a window overflow, and (Lot P4f) those of a refusal of the
 * editor's line, each present only when the server sent one of the contract's shapes. A phase or
 * an end of the server's (Lot P4f) is a `data` event like any other: the caller reads it.
 */
export type SseEvent =
  | { kind: "data"; value: unknown }
  | { kind: "done" }
  | {
      kind: "error";
      code: MachineCode;
      reason?: FailureReason;
      overflow?: OverflowNumbers;
      busy?: BusyNumbers;
    };

/**
 * Lot P4b (finding F9 of `docs/SECURITY.md`): the most characters one event may hold, its lines
 * and the line still being received together. A faulty server's endless line ends the stream as
 * damaged instead of growing the memory without end.
 */
export const MAX_EVENT_CHARS = 16 * 1024 * 1024;

export class SseParser {
  private buffer = "";
  private dataLines: string[] = [];
  private dataChars = 0;
  /** How much of `buffer` is known to hold no line end, so it is not searched again. */
  private scanned = 0;
  private finished = false;

  /** True once `[DONE]` or an error event was seen: nothing after it is read. */
  get done(): boolean {
    return this.finished;
  }

  push(chunk: string): SseEvent[] {
    const events: SseEvent[] = [];
    if (this.finished) {
      return events;
    }
    this.buffer += chunk;
    for (;;) {
      const end = this.nextLineEnd();
      if (end === undefined) {
        break;
      }
      const line = this.buffer.slice(0, end.index);
      this.buffer = this.buffer.slice(end.index + end.length);
      this.scanned = 0;
      const event = this.readLine(line);
      if (event !== undefined) {
        events.push(event);
        if (this.finished) {
          break;
        }
      }
    }
    if (!this.finished && this.buffer.length + this.dataChars > MAX_EVENT_CHARS) {
      this.finished = true;
      this.buffer = "";
      this.dataLines = [];
      this.dataChars = 0;
      events.push({ kind: "error", code: "invalid_stream" });
    }
    return events;
  }

  /** A trailing event without its blank line is dropped: the caller checks `done`. */
  end(): SseEvent[] {
    this.buffer = "";
    this.dataLines = [];
    this.dataChars = 0;
    this.scanned = 0;
    return [];
  }

  private nextLineEnd(): { index: number; length: number } | undefined {
    const pattern = /\r\n|\n|\r/g;
    pattern.lastIndex = this.scanned;
    const match = pattern.exec(this.buffer);
    if (match === null) {
      this.scanned = this.buffer.length;
      return undefined;
    }
    // A lone CR at the very end may be the first half of a CRLF split across chunks.
    if (match[0] === "\r" && match.index + 1 === this.buffer.length) {
      this.scanned = match.index;
      return undefined;
    }
    return { index: match.index, length: match[0].length };
  }

  private readLine(line: string): SseEvent | undefined {
    if (line === "") {
      return this.dispatch();
    }
    if (line.startsWith(":")) {
      return undefined;
    }
    const colon = line.indexOf(":");
    const field = colon < 0 ? line : line.slice(0, colon);
    if (field !== "data") {
      return undefined;
    }
    let value = colon < 0 ? "" : line.slice(colon + 1);
    if (value.startsWith(" ")) {
      value = value.slice(1);
    }
    this.dataLines.push(value);
    this.dataChars += value.length + 1;
    return undefined;
  }

  private dispatch(): SseEvent | undefined {
    if (this.dataLines.length === 0) {
      return undefined;
    }
    const data = this.dataLines.join("\n");
    this.dataLines = [];
    this.dataChars = 0;
    if (data === "[DONE]") {
      this.finished = true;
      return { kind: "done" };
    }
    let value: unknown;
    try {
      value = JSON.parse(data);
    } catch {
      this.finished = true;
      return { kind: "error", code: "invalid_stream" };
    }
    if (typeof value === "object" && value !== null && "error" in value) {
      this.finished = true;
      const envelope = (value as { error: unknown }).error;
      const fields =
        typeof envelope === "object" && envelope !== null
          ? (envelope as { code?: unknown; data?: unknown })
          : undefined;
      const code = codeFromEnvelope(fields?.code) ?? "stream_error";
      const reason = reasonFrom(code, fields?.data);
      const overflow = code === "context_too_large" ? overflowFrom(fields?.data) : undefined;
      const busy = busyFrom(code, fields?.data);
      return {
        kind: "error",
        code,
        ...(reason === undefined ? {} : { reason }),
        ...(overflow === undefined ? {} : { overflow }),
        ...(busy === undefined ? {} : { busy }),
      };
    }
    return { kind: "data", value };
  }
}

/** Parses a byte stream (UTF-8 characters split across chunks are handled). */
export async function* parseSse(chunks: AsyncIterable<Buffer>): AsyncGenerator<SseEvent> {
  const parser = new SseParser();
  const decoder = new StringDecoder("utf8");
  for await (const chunk of chunks) {
    for (const event of parser.push(decoder.write(chunk))) {
      yield event;
    }
    if (parser.done) {
      return;
    }
  }
  for (const event of parser.push(decoder.end())) {
    yield event;
  }
  parser.end();
  if (!parser.done) {
    yield { kind: "error", code: "stream_truncated" };
  }
}
