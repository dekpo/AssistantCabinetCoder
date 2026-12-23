/**
 * Lot P6b: a scripted desktop application: its two files in a temporary folder and its channel on a
 * real local pipe (Windows) or socket (macOS, Linux). It checks the proof as the application does
 * and plays one dictation, or one of the refusals of the contract.
 */
import { createHmac, randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import * as net from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import type { DesktopChannelPlaces } from "../../src/platform";

export interface FakeDesktopOptions {
  /** What the `hello` answers: a code, or the capabilities it names. */
  helloCode?: string;
  capabilities?: string[];
  /** Says nothing at all once connected. */
  mute?: boolean;
  /** Closes the connection at this moment. */
  closeAt?: "connect" | "hello" | "listening";
  /** Refuses `speech.start` with this code, before it listens. */
  startCode?: string;
  /** Listens, then says nothing more, whatever is asked. */
  silentAfterStart?: boolean;
  /** Ends by itself after its first `progress`, with this payload. */
  endsWith?: Record<string, unknown>;
  text?: string;
  /**
   * Lot P6c: answers a `table.compute`: its payload, a code (a string), or `undefined` to say
   * nothing more. Absent: the verb is not supported.
   */
  computes?: (payload: Record<string, unknown>) => Record<string, unknown> | string | undefined;
  /** The language of its settings (`fr-FR` when absent). */
  language?: string;
  /**
   * Lot P7d: answers a `web.read`: its payload, a code (a string), or `undefined` to say nothing
   * more. Absent: the verb is not supported.
   */
  reads?: (payload: Record<string, unknown>) => Record<string, unknown> | string | undefined;
  /**
   * Lot P8n: answers a `speech.read`: a code (a string) refuses it; otherwise a first `progress`
   * comes, then this end payload, or nothing more (`undefined`) until a `cancel` (`stopped`) or a
   * newer `speech.read` (`replaced`). Absent: the verb is not supported.
   */
  speaks?: (payload: Record<string, unknown>) => Record<string, unknown> | string | undefined;
}

interface Asked {
  id: string;
  verb: string;
  payload: Record<string, unknown>;
}

export interface FakeDesktop {
  places: DesktopChannelPlaces;
  folder: string;
  secret: string;
  /** Every request received, in order. */
  requests: Asked[];
  connections(): number;
  /** Connections open at this moment. */
  open(): number;
  /** Closes the channel; `leaveFiles` as an application that stopped without tidying up. */
  close(leaveFiles?: boolean): Promise<void>;
}

const SESSION = "sp-1-0123456789abcdef";
let counter = 0;

function newAddress(): string {
  counter += 1;
  const name = `acc-${String(process.pid)}-${String(counter)}-${randomBytes(4).toString("hex")}`;
  return process.platform === "win32"
    ? `\\\\.\\pipe\\${name}`
    : path.join(os.tmpdir(), `${name}.sock`);
}

/** One connection: the challenge, the proof, then the requests of the script. */
function serve(
  socket: net.Socket,
  options: FakeDesktopOptions,
  secret: string,
  requests: Asked[],
): void {
  const nonce = randomBytes(32).toString("hex");
  let startId: string | undefined;
  /** Lot P8n: the reading that speaks, until its end. */
  let readId: string | undefined;
  const endRead = (end: string): void => {
    if (readId !== undefined) {
      send({ id: readId, ok: true, payload: { end } });
      readId = undefined;
    }
  };
  let buffered = "";
  const send = (message: unknown): void => {
    if (!socket.destroyed) {
      socket.write(`${JSON.stringify(message)}\n`);
    }
  };
  const refuse = (id: string, code: string): void => send({ id, ok: false, code });
  const finish = (payload: Record<string, unknown>): void => {
    if (startId !== undefined) {
      send({ id: startId, ok: true, payload: { session: SESSION, ...payload } });
      startId = undefined;
    }
  };
  const hello = (id: string, payload: Record<string, unknown>): void => {
    if (options.closeAt === "hello") {
      socket.destroy();
      return;
    }
    const proof = createHmac("sha256", Buffer.from(secret, "hex")).update(nonce).digest("hex");
    if (payload["proof"] !== proof) {
      refuse(id, "unauthorised");
      socket.end();
      return;
    }
    if (options.helloCode !== undefined) {
      refuse(id, options.helloCode);
      return;
    }
    send({
      id,
      ok: true,
      payload: {
        protocol: 1,
        engine_version: "0.2.8",
        language: options.language ?? "fr-FR",
        rows_mode: "auto",
        capabilities: options.capabilities ?? ["dictation", "table_compute"],
        limits: {
          max_message_bytes: 1048576,
          max_snapshot_part_bytes: 917504,
          max_requests_per_minute: 30,
          idle_timeout_secs: 600,
        },
      },
    });
  };
  const start = (id: string): void => {
    if (options.startCode !== undefined) {
      refuse(id, options.startCode);
      return;
    }
    startId = id;
    const opening = { session: SESSION, text: "", is_final: false };
    send({ id, event: "transcript", seq: 0, payload: opening });
    if (options.closeAt === "listening") {
      socket.destroy();
      return;
    }
    if (options.silentAfterStart === true) {
      return;
    }
    const progress = { stage: "listening", done: 2, total: 120, seconds_left: 118, level: 37 };
    send({ id, event: "progress", seq: 1, payload: progress });
    if (options.endsWith !== undefined) {
      finish(options.endsWith);
    }
  };
  const handle = (line: string): void => {
    const request = JSON.parse(line) as Asked;
    requests.push(request);
    const { id, verb, payload } = request;
    if (options.mute === true) {
      return;
    }
    switch (verb) {
      case "hello":
        hello(id, payload);
        return;
      case "speech.start":
        start(id);
        return;
      case "speech.stop":
        send({ id, ok: true, payload: {} });
        if (options.silentAfterStart !== true) {
          const text = options.text ?? "ajoute une fonction";
          finish({ end: "stopped", text, audio_ms: 2000, language: "fr-FR" });
        }
        return;
      case "cancel":
        send({ id, ok: true, payload: {} });
        if (readId !== undefined && payload["request_id"] === readId) {
          endRead("stopped");
          return;
        }
        finish({ end: "failed", code: "cancelled" });
        return;
      case "speech.read": {
        if (options.speaks === undefined) {
          refuse(id, "not_supported");
          return;
        }
        endRead("replaced");
        const answered = options.speaks(payload);
        if (typeof answered === "string") {
          refuse(id, answered);
          return;
        }
        send({ id, event: "progress", seq: 0, payload: { done: 0, total: 1, sentence: 0 } });
        if (answered === undefined) {
          readId = id;
        } else {
          send({ id, ok: true, payload: answered });
        }
        return;
      }
      case "app.show":
        send({ id, ok: true, payload: {} });
        return;
      case "table.compute": {
        if (options.computes === undefined) {
          refuse(id, "not_supported");
          return;
        }
        const answered = options.computes(payload);
        if (typeof answered === "string") {
          refuse(id, answered);
        } else if (answered !== undefined) {
          send({ id, ok: true, payload: answered });
        }
        return;
      }
      case "web.read": {
        if (options.reads === undefined) {
          refuse(id, "not_supported");
          return;
        }
        const answered = options.reads(payload);
        if (typeof answered === "string") {
          refuse(id, answered);
        } else if (answered !== undefined) {
          send({ id, ok: true, payload: answered });
        }
        return;
      }
      default:
        refuse(id, "not_supported");
    }
  };
  socket.on("data", (chunk: Buffer) => {
    buffered += chunk.toString("utf8");
    for (let end = buffered.indexOf("\n"); end >= 0; end = buffered.indexOf("\n")) {
      const line = buffered.slice(0, end);
      buffered = buffered.slice(end + 1);
      handle(line);
    }
  });
  if (options.closeAt === "connect") {
    socket.destroy();
  } else if (options.mute !== true) {
    send({ id: "0", event: "challenge", seq: 0, payload: { nonce } });
  }
}

export async function startFakeDesktop(options: FakeDesktopOptions = {}): Promise<FakeDesktop> {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), "acc-desktop-"));
  const places = {
    endpointFile: path.join(folder, "endpoint.json"),
    secretFile: path.join(folder, "plugin-secret"),
  };
  const secret = randomBytes(32).toString("hex");
  const address = newAddress();
  const requests: Asked[] = [];
  const sockets = new Set<net.Socket>();
  let connections = 0;
  const server = net.createServer((socket) => {
    connections += 1;
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("error", () => undefined);
    serve(socket, options, secret, requests);
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(address, resolve);
  });
  const endpoint = {
    protocol: 1,
    transport: process.platform === "win32" ? "pipe" : "unix",
    address,
    pid: process.pid,
    started_at: 1797340000,
  };
  await fs.writeFile(places.endpointFile, JSON.stringify(endpoint));
  await fs.writeFile(places.secretFile, `${secret}\n`);
  return {
    places,
    folder,
    secret,
    requests,
    connections: () => connections,
    open: () => sockets.size,
    close: async (leaveFiles = false) => {
      for (const socket of sockets) {
        socket.destroy();
      }
      if (server.listening) {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
      if (!leaveFiles) {
        await fs.rm(folder, { recursive: true, force: true });
      }
    },
  };
}
