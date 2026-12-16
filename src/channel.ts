/**
 * Lot P6b (D-081): the client of the desktop application's local channel, the one way the extension
 * asks that application to do something (its contract: `docs/handoffs/CODER-EXTENSION.md`,
 * section 9, in the desktop's repository).
 *
 * The channel is a named pipe on Windows and a Unix socket on macOS, of the current user only: no
 * network, no host, no port. **This is the only module of the sources that imports `node:net`** (a
 * guard test holds it to that), and it opens nothing but the address the application wrote in its
 * `endpoint.json`, once that address was checked to be a local pipe or an absolute socket path.
 *
 * The application's two files are read again at each connection and neither is kept: the secret is
 * new at each of its starts. No message, no secret and no address reaches a log or an error: a
 * failure is a code (`ChannelError`), which `messages.ts` turns into a sentence.
 */
import { createHmac } from "node:crypto";
import * as net from "node:net";
import * as path from "node:path";
import { platformKind, type DesktopChannelPlaces } from "./platform";

export const CHANNEL_PROTOCOL = 1;
/** The kind of client this extension is, in the channel's `hello`. */
export const CHANNEL_CLIENT = "coding";
/** The longest line of the channel, in bytes (its contract, 9.1). */
export const MAX_CHANNEL_LINE_BYTES = 1_048_576;
/** How long the connection, its challenge and its `hello` may take (13 ms when measured). */
export const CHANNEL_OPEN_MS = 5_000;

/** What can go wrong before the application answers, or instead of its answer. */
export const CHANNEL_REASONS = [
  /** This system has no desktop application of the family. */
  "channel_no_application",
  /** The application is closed, or its channel is off: nothing tells the two apart. */
  "channel_closed",
  /** An application older than 0.2.8, which does not know this kind of client. */
  "channel_old",
  /** An application newer than this extension, or files it does not know. */
  "channel_unknown",
  /** The connection ended before the answer. */
  "channel_lost",
  /** The application holds the connection and says nothing. */
  "channel_silent",
] as const;
export type ChannelReason = (typeof CHANNEL_REASONS)[number];

/** A failure as a code: one of ours, or the machine code of the application's reply. */
export class ChannelError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "ChannelError";
  }
}

export interface ChannelHello {
  /** The language of the application's settings (a BCP 47 tag). */
  language: string;
  /** What this application can do for us: nothing it does not name is offered. */
  capabilities: readonly string[];
}

export interface ChannelEvent {
  event: string;
  payload: Record<string, unknown>;
}

export interface ChannelRequest {
  id: string;
  /** The payload of the reply, or a `ChannelError` with its code. */
  reply: Promise<Record<string, unknown>>;
}

/** An open connection, after its `hello`. */
export interface Channel {
  readonly hello: ChannelHello;
  request(
    verb: string,
    payload: Record<string, unknown>,
    onEvent?: (event: ChannelEvent) => void,
  ): ChannelRequest;
  /** Ends the connection once what was asked is written; the application drops what still runs. */
  close(): void;
}

export interface ChannelOptions {
  /** Where the application writes its two files (`platform.desktopChannelPlaces`). */
  places: DesktopChannelPlaces | undefined;
  platform: string;
  extensionVersion: string;
  /** The text of a small file, or `undefined` when there is none (the sources' own reader). */
  readText(file: string): Promise<string | undefined>;
  openMs?: number;
}

function recordOf(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

/**
 * The address written in `endpoint.json`, only when it is a pipe of this computer (Windows) or the
 * absolute path of a socket (macOS). Anything else is refused: a host, a port, a pipe of another
 * computer (`\\other\pipe\...`).
 */
export function endpointAddress(text: string, platform: string): string {
  let record: Record<string, unknown> | undefined;
  try {
    record = recordOf(JSON.parse(text));
  } catch {
    record = undefined;
  }
  const address = record?.["address"];
  const local =
    typeof address === "string" &&
    address.length <= 1_024 &&
    !address.includes("\0") &&
    (platformKind(platform) === "windows"
      ? record?.["transport"] === "pipe" && /^\\\\\.\\pipe\\[^\\/]+$/.test(address)
      : record?.["transport"] === "unix" && path.posix.isAbsolute(address));
  if (record?.["protocol"] !== CHANNEL_PROTOCOL || !local) {
    throw new ChannelError("channel_unknown");
  }
  return address;
}

/** The proof of a nonce: HMAC-SHA-256 of its characters, the key being the secret's 32 bytes. */
export function channelProof(secretText: string, nonce: string): string {
  const secret = secretText.trim();
  if (!/^[0-9a-f]{64}$/.test(secret) || !/^[0-9a-f]{64}$/.test(nonce)) {
    throw new ChannelError("channel_unknown");
  }
  return createHmac("sha256", Buffer.from(secret, "hex")).update(nonce, "utf8").digest("hex");
}

/** Cuts a stream into its lines, without its line ends; a line over the limit is a fault. */
export class LineReader {
  private parts: Buffer[] = [];
  private size = 0;

  constructor(private readonly maxBytes = MAX_CHANNEL_LINE_BYTES) {}

  /** The lines completed by this piece. */
  push(chunk: Buffer): string[] {
    const lines: string[] = [];
    let rest = chunk;
    for (;;) {
      const end = rest.indexOf(0x0a);
      const piece = end < 0 ? rest : rest.subarray(0, end);
      if (this.size + piece.length > this.maxBytes) {
        throw new ChannelError("channel_unknown");
      }
      this.parts.push(piece);
      this.size += piece.length;
      if (end < 0) {
        return lines;
      }
      lines.push(Buffer.concat(this.parts).toString("utf8"));
      this.parts = [];
      this.size = 0;
      rest = rest.subarray(end + 1);
    }
  }
}

interface Waiting {
  resolve(payload: Record<string, unknown>): void;
  reject(error: ChannelError): void;
  onEvent: ((event: ChannelEvent) => void) | undefined;
}

class Connection {
  private readonly lines = new LineReader();
  private readonly waiting = new Map<string, Waiting>();
  private counter = 0;
  private ended: ChannelError | undefined;
  private onNonce: ((nonce: string) => void) | undefined;
  private onEnd: ((error: ChannelError) => void) | undefined;

  constructor(private readonly socket: net.Socket) {
    socket.on("data", (chunk: Buffer) => {
      try {
        for (const line of this.lines.push(chunk)) {
          this.take(line);
        }
      } catch (error) {
        this.fail(error instanceof ChannelError ? error : new ChannelError("channel_unknown"));
      }
    });
    socket.on("error", (error: NodeJS.ErrnoException) => {
      // Nobody behind the address (a file left by an application that stopped), or a refusal.
      const nobody = error.syscall === "connect";
      this.fail(new ChannelError(nobody ? "channel_closed" : "channel_lost"));
    });
    socket.on("close", () => this.fail(new ChannelError("channel_lost")));
  }

  /** The application speaks first: its nonce. */
  nonce(): Promise<string> {
    return new Promise((resolve, reject) => {
      if (this.ended !== undefined) {
        reject(this.ended);
        return;
      }
      this.onNonce = resolve;
      this.onEnd = reject;
    });
  }

  request(
    verb: string,
    payload: Record<string, unknown>,
    onEvent?: (event: ChannelEvent) => void,
  ): ChannelRequest {
    this.counter += 1;
    const id = `r${String(this.counter)}`;
    const reply = new Promise<Record<string, unknown>>((resolve, reject) => {
      if (this.ended !== undefined) {
        reject(this.ended);
        return;
      }
      this.waiting.set(id, { resolve, reject, onEvent });
      this.socket.write(`${JSON.stringify({ id, verb, payload })}\n`);
    });
    return { id, reply };
  }

  close(): void {
    this.socket.end();
    // An application that never closes its side does not keep the connection.
    const force = setTimeout(() => this.socket.destroy(), 1_000);
    force.unref();
    this.socket.once("close", () => clearTimeout(force));
  }

  fail(error: ChannelError): void {
    if (this.ended !== undefined) {
      return;
    }
    this.ended = error;
    this.onEnd?.(error);
    const waiting = [...this.waiting.values()];
    this.waiting.clear();
    for (const each of waiting) {
      each.reject(error);
    }
    this.socket.destroy();
  }

  private take(line: string): void {
    if (line.trim() === "" || this.ended !== undefined) {
      return;
    }
    const message = recordOf(JSON.parse(line));
    const id = message?.["id"];
    if (message === undefined || typeof id !== "string") {
      throw new ChannelError("channel_unknown");
    }
    const payload = recordOf(message["payload"]) ?? {};
    const event = message["event"];
    if (typeof event === "string") {
      if (event === "challenge") {
        this.onNonce?.(String(payload["nonce"]));
      } else {
        this.waiting.get(id)?.onEvent?.({ event, payload });
      }
      return;
    }
    const waiting = this.waiting.get(id);
    if (waiting === undefined) {
      return;
    }
    this.waiting.delete(id);
    if (message["ok"] === true) {
      waiting.resolve(payload);
      return;
    }
    const code = message["code"];
    waiting.reject(
      new ChannelError(
        typeof code === "string" && /^[a-z_]{1,64}$/.test(code) ? code : "channel_unknown",
      ),
    );
  }
}

/** Finds the application, opens its channel and says `hello`; throws a `ChannelError`. */
export async function openChannel(options: ChannelOptions): Promise<Channel> {
  const { places } = options;
  if (places === undefined) {
    throw new ChannelError("channel_no_application");
  }
  const endpointText = await options.readText(places.endpointFile);
  if (endpointText === undefined) {
    throw new ChannelError("channel_closed");
  }
  const address = endpointAddress(endpointText, options.platform);
  // `path` always names a pipe or a socket: an address can never be read as a port or a host.
  const connection = new Connection(net.connect({ path: address }));
  const timer = setTimeout(
    () => connection.fail(new ChannelError("channel_silent")),
    options.openMs ?? CHANNEL_OPEN_MS,
  );
  try {
    const nonce = await connection.nonce();
    const secretText = await options.readText(places.secretFile);
    if (secretText === undefined) {
      throw new ChannelError("channel_closed");
    }
    const { reply } = connection.request("hello", {
      protocol: CHANNEL_PROTOCOL,
      client: CHANNEL_CLIENT,
      extension_version: options.extensionVersion,
      interface_language: "en-US",
      proof: channelProof(secretText, nonce),
    });
    const hello = await reply.catch((error: unknown) => {
      const code = error instanceof ChannelError ? error.code : "channel_unknown";
      // An application older than 0.2.8 does not know the field `client`.
      throw new ChannelError(
        code === "invalid_message"
          ? "channel_old"
          : code === "protocol_mismatch"
            ? "channel_unknown"
            : code,
      );
    });
    const capabilities = hello["capabilities"];
    const language = hello["language"];
    return {
      hello: {
        language: typeof language === "string" ? language : "",
        capabilities: Array.isArray(capabilities)
          ? capabilities.filter((each): each is string => typeof each === "string")
          : [],
      },
      request: (verb, payload, onEvent) => connection.request(verb, payload, onEvent),
      close: () => connection.close(),
    };
  } catch (error) {
    const failure = error instanceof ChannelError ? error : new ChannelError("channel_unknown");
    connection.fail(failure);
    throw failure;
  } finally {
    clearTimeout(timer);
  }
}
