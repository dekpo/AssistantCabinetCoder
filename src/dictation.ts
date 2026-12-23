/**
 * Lot P6b (D-081): the window's one dictation. The desktop application holds the microphone and the
 * speech model; this module asks it to listen, follows it, and hands over the text it heard. **No
 * sound exists in the extension**, the text is given to the composer and to nothing else (never
 * sent by itself, never logged), and a failure is a code.
 *
 * One connection of the channel for one dictation: opened by the click, closed at its end, so the
 * application's files are read each time and an idle connection is never kept. After a refusal
 * nothing is tried again by itself: the user clicks.
 */
import { ChannelError, type Channel, type ChannelEvent } from "./channel";
import type { CallRecord } from "./log";
import { DICTATION_PANEL, describeDictation } from "./messages";
import type { ViewDictation } from "./protocol";
import { withoutInvisible } from "./composer";

/** How long the application may say nothing while it listens (it speaks several times a second). */
export const DICTATION_SILENCE_MS = 15_000;
/**
 * How long it may take to write out what was heard, beyond the length of the recording itself: its
 * own limit is 30 seconds and the length of the recording.
 */
export const DICTATION_WRITING_MS = 60_000;
/** The longest text of the contract. */
export const MAX_DICTATED_CHARS = 20_000;

export interface DictationHost {
  open(): Promise<Channel>;
  /** The state changed: the composer draws it. */
  changed(view: ViewDictation): void;
  /** The text heard; returns what to tell the user of where it went, when it must be said. */
  deliver(text: string): string | undefined;
  log(record: CallRecord): void;
  clock(): number;
  system: "windows" | "macos";
  silenceMs?: number;
  writingMs?: number;
}

function whole(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.round(value)
    : undefined;
}

/** The text as the composer takes it: one line, no invisible character, within the contract. */
export function dictatedText(value: unknown): string {
  return typeof value === "string"
    ? withoutInvisible(value).text.replace(/\s+/g, " ").trim().slice(0, MAX_DICTATED_CHARS)
    : "";
}

/** `draft` with the dictated text after it, set apart by a space (a composer that is not shown). */
export function afterDraft(draft: string, text: string): string {
  return draft === "" || /\s$/.test(draft) ? `${draft}${text}` : `${draft} ${text}`;
}

export class Dictation {
  private view: ViewDictation = { phase: "off" };
  /** Each dictation has its number: what comes late for an earlier one is dropped. */
  private turn = 0;
  private startedAt = 0;
  private channel: Channel | undefined;
  private requestId: string | undefined;
  private session: string | undefined;
  private watch: NodeJS.Timeout | undefined;

  constructor(private readonly host: DictationHost) {}

  get state(): ViewDictation {
    return this.view;
  }

  get running(): boolean {
    return this.view.phase !== "off";
  }

  /** The note was shown: it is not said again when the page is drawn anew. */
  noteShown(): void {
    if (this.view.phase === "off") {
      this.view = { phase: "off" };
    }
  }

  /** Asks the application to listen; resolves once the dictation is over, however it ends. */
  async start(): Promise<void> {
    if (this.running) {
      return;
    }
    this.turn += 1;
    const turn = this.turn;
    this.startedAt = this.host.clock();
    this.show({ phase: "starting" });
    let audioMs: number | undefined;
    try {
      const channel = await this.host.open();
      if (turn !== this.turn) {
        channel.close();
        return;
      }
      this.channel = channel;
      if (!channel.hello.capabilities.includes("dictation")) {
        throw new ChannelError("not_offered");
      }
      this.watchFor(this.host.silenceMs ?? DICTATION_SILENCE_MS);
      const { id, reply } = channel.request(
        "speech.start",
        { purpose: "dictation", target: "question" },
        (event) => {
          if (turn === this.turn) {
            this.heard(event);
          }
        },
      );
      this.requestId = id;
      const payload = await reply;
      if (turn !== this.turn) {
        return;
      }
      audioMs = whole(payload["audio_ms"]);
      const end = payload["end"];
      if (end === "window") {
        throw new ChannelError("window");
      }
      if (end !== "stopped" && end !== "limit") {
        const code = payload["code"];
        throw new ChannelError(typeof code === "string" ? code : "internal_error");
      }
      const text = dictatedText(payload["text"]);
      if (text === "") {
        throw new ChannelError("speech_not_heard");
      }
      const where = this.host.deliver(text);
      const notes = [end === "limit" ? DICTATION_PANEL.dictationLimit : undefined, where];
      this.finishTurn(end, notes.filter((note) => note !== undefined).join(" "), audioMs);
    } catch (error) {
      if (turn !== this.turn) {
        return;
      }
      const code = error instanceof ChannelError ? error.code : "internal_error";
      this.finishTurn(code, describeDictation(code, this.host.system), audioMs);
    }
  }

  /** Ends the listening: what was heard is written out. Nothing listens yet: nothing to keep. */
  finish(): void {
    if (this.view.phase === "starting") {
      this.cancel();
      return;
    }
    if (this.view.phase !== "listening" || this.channel === undefined) {
      return;
    }
    const session = this.session;
    this.writing();
    // The text comes with the reply to the start; a session already over changes nothing to it.
    this.channel.request("speech.stop", { session }).reply.catch(() => undefined);
  }

  /** Drops the dictation: nothing is written out. */
  cancel(): void {
    if (!this.running) {
      return;
    }
    if (this.requestId !== undefined) {
      this.channel?.request("cancel", { request_id: this.requestId }).reply.catch(() => undefined);
    }
    this.finishTurn("cancelled", "", undefined);
  }

  private heard(event: ChannelEvent): void {
    const { payload } = event;
    if (this.view.phase === "writing") {
      return;
    }
    if (event.event === "transcript" && typeof payload["session"] === "string") {
      this.session = payload["session"];
      // The language is not shown: `hello` gives the one of the application's interface, and it
      // listens in its own "Voice language" (read in its code on 16 December 2026).
      this.watchFor(this.host.silenceMs ?? DICTATION_SILENCE_MS);
      this.show({
        phase: "listening",
        seconds: 0,
      });
      return;
    }
    if (event.event !== "progress" || this.view.phase !== "listening") {
      return;
    }
    const seconds = whole(payload["done"]) ?? this.view.seconds ?? 0;
    if (payload["stage"] === "transcribing") {
      this.writing();
      return;
    }
    this.watchFor(this.host.silenceMs ?? DICTATION_SILENCE_MS);
    const left = whole(payload["seconds_left"]);
    const level = Math.min(100, whole(payload["level"]) ?? 0);
    const before = this.view;
    if (before.seconds === seconds && before.left === left && before.level === level) {
      return;
    }
    this.show({
      phase: "listening",
      seconds,
      level,
      ...(left === undefined ? {} : { left }),
    });
  }

  private writing(): void {
    const recorded = (this.view.seconds ?? 0) * 1_000;
    this.watchFor((this.host.writingMs ?? DICTATION_WRITING_MS) + recorded);
    this.show({ phase: "writing" });
  }

  /** The application says nothing for this long: the dictation ends, and says so. */
  private watchFor(ms: number): void {
    clearTimeout(this.watch);
    this.watch = setTimeout(() => {
      this.finishTurn(
        "channel_silent",
        describeDictation("channel_silent", this.host.system),
        undefined,
      );
    }, ms);
    this.watch.unref();
  }

  private finishTurn(end: string, note: string, audioMs: number | undefined): void {
    this.turn += 1;
    clearTimeout(this.watch);
    this.channel?.close();
    this.channel = undefined;
    this.requestId = undefined;
    this.session = undefined;
    this.host.log({
      call: "dictation",
      durationMs: Math.max(0, this.host.clock() - this.startedAt),
      end,
      audioMs,
    });
    this.show({ phase: "off", ...(note === "" ? {} : { note }) });
  }

  private show(view: ViewDictation): void {
    this.view = view;
    this.host.changed(view);
  }
}
