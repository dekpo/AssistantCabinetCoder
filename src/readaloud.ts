/**
 * Lot P8n (D-113): the panel reads aloud, with the desktop application's voices (its contract,
 * section 11.2, `speech.read`). The extension sends text or a code; the application speaks. **No
 * sound exists in the extension**, and nothing of what is read reaches a log line: codes, counts
 * and durations only.
 *
 * What is read: the finished answer of the tab shown (its text as Markdown, which the application
 * turns into speech, code blocks and large tables into a short note of its own), and alerts as
 * codes the application says in the user's language (an edit, a command or a question waits; a
 * long work ended or failed; the connection was lost). Never a card, a tool argument, a file, a
 * command's output, a diff or a timing.
 *
 * One connection of the channel while something is read, closed when nothing is: an idle
 * connection is never kept (the dictation's rule). A newer reading replaces the one read (the
 * contract allows it while one reads); a dictation stops the reading.
 */
import { CHANNEL_REASONS, ChannelError, type Channel, type ChannelEvent } from "./channel";
import type { CallRecord } from "./log";
import { READ_ALOUD_PANEL } from "./messages";
import type { ViewReadAloud } from "./protocol";

/** The capability the `hello` reply names when the application reads aloud for this client. */
export const READ_ALOUD_CAPABILITY = "read_aloud";
/** The capability that lets the panel open the application's voice settings (`app.show`). */
export const VOICE_SETTINGS_CAPABILITY = "show_voice_settings";
/** The codes the application says itself, in the user's language (never a sentence of ours). */
export const READ_ALERTS = [
  "edit_waiting",
  "command_waiting",
  "question_waiting",
  "work_ended",
  "work_failed",
  "connection_lost",
] as const;
export type ReadAlert = (typeof READ_ALERTS)[number];
/** The longest text of the contract. */
export const MAX_READ_CHARS = 20_000;
/** A work longer than this, ended in a tab not shown, is announced. */
export const LONG_WORK_MS = 30_000;
/** The contract's rate: requests in one minute, on this connection's client. */
export const MAX_READS_PER_MINUTE = 30;
/** Why the button is greyed: application closed, too old, no voice, no licence. */
export const UNAVAILABLE_REASONS = ["closed", "old", "voice", "licence"] as const;
export type UnavailableReason = (typeof UNAVAILABLE_REASONS)[number];

/** What is read: a text (Markdown) or an alert's code. */
export type ReadItem = { text: string } | { alert: ReadAlert };

/** What the session knows of an answer that ended. */
export interface AnswerEndFacts {
  outcome: "complete" | "stopped" | "failed";
  /** The answer's text as on screen. */
  text: string;
  workedMs: number;
  /** The failure was the connection's (`session.LOST_CONNECTION_CODES`). */
  lost?: boolean;
}

/** What a session tells the reader: a wait for the user, or an answer that ended. */
export type ReadEvent = { alert: ReadAlert } | { end: AnswerEndFacts };

/**
 * The text sent: the answer as on screen, within the contract's length. A long one is cut at a
 * paragraph's end, and a code block the cut leaves open is closed (the application reads a code
 * block as a short note).
 */
export function spokenText(text: string): string {
  let kept = text.trim();
  if (kept.length > MAX_READ_CHARS) {
    // Room for the fence that may close it.
    const room = MAX_READ_CHARS - 4;
    const paragraph = kept.lastIndexOf("\n\n", room);
    kept = kept.slice(0, paragraph > room / 2 ? paragraph : room).trimEnd();
    const fences = kept.split("\n").filter((line) => /^\s*(```|~~~)/.test(line)).length;
    if (fences % 2 === 1) {
      kept = `${kept}\n\`\`\``;
    }
  }
  return kept;
}

/**
 * What an answer's end gives to read: in the tab shown, its text (a long work without text is
 * announced); in another tab, a long work's end only. A failure is announced wherever it is, as
 * the connection's when it was; an answer the user stopped says nothing.
 */
export function spokenFor(end: AnswerEndFacts, shown: boolean): ReadItem | undefined {
  if (end.outcome === "stopped") {
    return undefined;
  }
  if (end.outcome === "failed") {
    return { alert: end.lost === true ? "connection_lost" : "work_failed" };
  }
  const text = spokenText(end.text);
  if (shown && text !== "") {
    return { text };
  }
  return end.workedMs >= LONG_WORK_MS ? { alert: "work_ended" } : undefined;
}

/** The reason the application gives, as the button says it; `undefined`: not the user's to fix. */
export function unavailableOf(code: string): UnavailableReason | undefined {
  if (code === "speech_unavailable") {
    return "voice";
  }
  if (code === "licence_required") {
    return "licence";
  }
  if (code === "not_offered" || code === "channel_old" || code === "channel_unknown") {
    return "old";
  }
  if ((CHANNEL_REASONS as readonly string[]).includes(code)) {
    return "closed";
  }
  return undefined;
}

export interface ReadAloudHost {
  open(): Promise<Channel>;
  /** The button's state changed: the composer draws it. */
  changed(view: ViewReadAloud): void;
  log(record: CallRecord): void;
  clock(): number;
  /** The user's choice, kept in the editor's global state. */
  saved(): boolean;
  save(on: boolean): void;
}

export class ReadAloud {
  private wanted: boolean;
  /** A `hello` of this window named the capability. */
  private offered = false;
  private settings = false;
  private unavailable: UnavailableReason | undefined;
  private speaking = false;
  private channel: Channel | undefined;
  private opening: Promise<Channel | undefined> | undefined;
  /** The reading in flight, its number and its request; what comes late for an earlier is dropped. */
  private turn = 0;
  private current: string | undefined;
  private inFlight = 0;
  private readonly sent: number[] = [];
  /** What the page was told last; it starts with its speaker hidden. */
  private lastView = JSON.stringify({ state: "absent", title: "" });

  constructor(private readonly host: ReadAloudHost) {
    this.wanted = host.saved();
  }

  get state(): ViewReadAloud {
    if (!this.wanted) {
      return this.offered
        ? { state: "off", title: READ_ALOUD_PANEL.off }
        : { state: "absent", title: "" };
    }
    if (this.unavailable !== undefined) {
      const reason = this.unavailable;
      const title =
        reason === "voice" && this.settings
          ? READ_ALOUD_PANEL.unavailableVoiceSettings
          : READ_ALOUD_PANEL.unavailable[reason];
      return { state: "unavailable", title };
    }
    return this.speaking
      ? { state: "speaking", title: READ_ALOUD_PANEL.speaking }
      : { state: "on", title: READ_ALOUD_PANEL.on };
  }

  get on(): boolean {
    return this.wanted;
  }

  /** Asks the application what it offers, when that is not known yet or the button is greyed. */
  async probe(): Promise<void> {
    if (this.offered && this.unavailable === undefined) {
      return;
    }
    await this.connect();
    this.closeIdle();
    this.show();
  }

  /** The button: off turns on; on turns off; speaking stops; greyed turns off (and opens settings). */
  async toggle(): Promise<void> {
    const view = this.state.state;
    if (view === "speaking") {
      this.stop();
      return;
    }
    if (view === "on" || view === "unavailable") {
      const settings = this.unavailable === "voice" && this.settings;
      this.wanted = false;
      this.host.save(false);
      this.stop();
      if (settings) {
        const channel = await this.connect();
        await channel?.request("app.show", { view: "voice_settings" }).reply.catch(() => undefined);
      }
      this.unavailable = undefined;
      this.closeIdle();
      this.show();
      return;
    }
    this.wanted = true;
    this.host.save(true);
    this.unavailable = undefined;
    await this.connect();
    this.closeIdle();
    this.show();
  }

  /** Stops what is read (the button, Escape, a dictation); the reading ends as `stopped`. */
  stop(): void {
    if (this.current !== undefined) {
      this.channel?.request("cancel", { request_id: this.current }).reply.catch(() => undefined);
      this.current = undefined;
    }
    this.turn += 1;
    if (this.speaking) {
      this.speaking = false;
      this.show();
    }
  }

  /** Reads a text or an alert, replacing what is read; nothing while the button is off. */
  async read(item: ReadItem): Promise<void> {
    if (!this.wanted) {
      return;
    }
    const started = this.host.clock();
    const chars = "text" in item ? item.text.length : undefined;
    const now = started;
    while (this.sent.length > 0 && now - (this.sent[0] ?? now) >= 60_000) {
      this.sent.shift();
    }
    if (this.sent.length >= MAX_READS_PER_MINUTE) {
      this.logEnd("limit", started, chars);
      return;
    }
    this.sent.push(now);
    this.turn += 1;
    const turn = this.turn;
    const channel = await this.connect();
    if (channel === undefined || turn !== this.turn) {
      if (channel === undefined) {
        this.logEnd(this.unavailable === "old" ? "not_offered" : "channel_closed", started, chars);
      }
      this.closeIdle();
      return;
    }
    const payload = "text" in item ? { text: item.text, markdown: true } : { alert: item.alert };
    this.inFlight += 1;
    let end: string;
    try {
      const { id, reply } = channel.request("speech.read", payload, (event: ChannelEvent) => {
        if (turn === this.turn && event.event === "progress" && !this.speaking) {
          this.speaking = true;
          this.show();
        }
      });
      this.current = id;
      const answered = await reply;
      const said = answered["end"];
      const code = answered["code"];
      end =
        said === "failed"
          ? typeof code === "string"
            ? code
            : "internal_error"
          : typeof said === "string"
            ? said
            : "finished";
    } catch (error) {
      end = error instanceof ChannelError ? error.code : "internal_error";
    } finally {
      this.inFlight -= 1;
    }
    this.logEnd(end, started, chars);
    const reason = unavailableOf(end);
    if (reason === "closed") {
      this.drop();
    }
    if (turn === this.turn) {
      this.current = undefined;
      this.speaking = false;
      // Busy, a window, a refusal of the message: nothing for the user to fix, the button stays on.
      if (reason !== undefined) {
        this.unavailable = reason;
      } else if (end === "finished" || end === "stopped" || end === "window") {
        this.unavailable = undefined;
      }
      this.show();
    }
    this.closeIdle();
  }

  /** The panel goes away: what is read stops, the connection closes. */
  close(): void {
    this.stop();
    this.drop();
  }

  /** The connection, opened when there is none; `undefined` with the reason kept. */
  private async connect(): Promise<Channel | undefined> {
    if (this.channel !== undefined) {
      return this.channel;
    }
    this.opening ??= (async () => {
      try {
        const channel = await this.host.open();
        const capabilities = channel.hello.capabilities;
        this.offered = capabilities.includes(READ_ALOUD_CAPABILITY);
        this.settings = capabilities.includes(VOICE_SETTINGS_CAPABILITY);
        if (!this.offered) {
          channel.close();
          this.unavailable = "old";
          return undefined;
        }
        if (this.unavailable === "closed" || this.unavailable === "old") {
          this.unavailable = undefined;
        }
        this.channel = channel;
        return channel;
      } catch (error) {
        this.unavailable =
          unavailableOf(error instanceof ChannelError ? error.code : "channel_closed") ?? "closed";
        return undefined;
      } finally {
        this.opening = undefined;
      }
    })();
    return this.opening;
  }

  private closeIdle(): void {
    if (this.inFlight === 0) {
      this.drop();
    }
  }

  private drop(): void {
    this.channel?.close();
    this.channel = undefined;
  }

  private logEnd(end: string, started: number, chars: number | undefined): void {
    this.host.log({
      call: "read_aloud",
      durationMs: Math.max(0, this.host.clock() - started),
      end,
      ...(chars === undefined ? {} : { chars }),
    });
  }

  private show(): void {
    const view = this.state;
    const key = JSON.stringify(view);
    if (key !== this.lastView) {
      this.lastView = key;
      this.host.changed(view);
    }
  }

  /** The page was drawn anew: it gets the state again (its speaker starts hidden: `absent`). */
  redraw(): void {
    this.lastView = JSON.stringify({ state: "absent", title: "" });
    this.show();
  }
}
