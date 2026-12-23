/**
 * Lot P7j (D-114, D-115): the client of the programs the user added (MCP servers), and **the only
 * module of the sources allowed to start a process** (a guard test holds it to that, D-090). A
 * program is started without a shell (its command and arguments as the user wrote them, nothing
 * expanded), in the first folder of the workspace, with the editor's environment and the user's
 * values; it speaks JSON-RPC 2.0 on its standard input and output, one message per line (MCP's
 * "stdio" transport). Nothing else of MCP is spoken: no resources, prompts, sampling, roots or
 * elicitation; a request of the program is answered "method not found", except `ping`.
 *
 * A request unanswered after `MCP_REQUEST_MS` fails and the program is stopped. A program is also
 * stopped after `MCP_IDLE_MS` without a call, when its entry is switched off or removed, and when
 * the window closes. Its standard error is read and thrown away: it may hold anything, and nothing
 * of it reaches a log, an error or the model. A log line carries the program's place in the list,
 * counts, a duration and an end (`programs.MCP_ENDS`), never a name, an argument or a result.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import {
  MCP_REQUEST_SECONDS,
  offerOf,
  parseProgramList,
  parseToolPage,
  programEnvironment,
  serializeProgramList,
  toolFingerprint,
  type ListedTool,
  type McpEnd,
  type ProgramEntry,
  type ProgramTools,
} from "./programs";

/** The protocol version this client asks for (the program may answer an older one it speaks). */
export const MCP_PROTOCOL_VERSION = "2025-06-18";
/** The client's name in `initialize`. */
export const MCP_CLIENT_NAME = "assistant-cabinet-coder";
/** How long one request may wait for its answer. */
export const MCP_REQUEST_MS = MCP_REQUEST_SECONDS * 1_000;
/** How long a program may stay unused before it is stopped. */
export const MCP_IDLE_MS = 600_000;
/** The longest line a program may write, in bytes; a longer one stops it. */
export const MAX_MCP_LINE_BYTES = 4 * 1024 * 1024;
/** The most pages of `tools/list` read. */
export const MAX_TOOL_PAGES = 20;

/** A failure of a program, as its end; never a text of the program's. */
export class McpFailure extends Error {
  constructor(readonly end: McpEnd) {
    super(end);
    this.name = "McpFailure";
  }
}

/** How a program is started. */
export interface ProgramLaunch {
  command: string;
  args: readonly string[];
  /** The first folder of the workspace; `undefined`: the editor's own. */
  cwd: string | undefined;
  /** Added to the few values it inherits from the editor's environment (Lot P4b, F6). */
  env: Readonly<Record<string, string>>;
}

/** Starts the process; the tests give the real one too, on a program of their own. */
export type Spawner = (launch: ProgramLaunch) => ChildProcess;

/** Without a shell, its window hidden on Windows, its three streams piped. */
export const spawnProgram: Spawner = (launch) =>
  spawn(launch.command, [...launch.args], {
    cwd: launch.cwd,
    // Lot P4b (F6): never the editor's whole environment, only what a program needs.
    env: programEnvironment(process.env, launch.env),
    shell: false,
    windowsHide: true,
    stdio: ["pipe", "pipe", "pipe"],
  });

interface Pending {
  resolve(result: unknown): void;
  reject(error: McpFailure): void;
  timer: ReturnType<typeof setTimeout>;
}

/** Splits a stream into lines, bounded. */
class Lines {
  private parts: Buffer[] = [];
  private size = 0;

  push(chunk: Buffer): string[] | undefined {
    const lines: string[] = [];
    let rest = chunk;
    for (;;) {
      const end = rest.indexOf(0x0a);
      const piece = end < 0 ? rest : rest.subarray(0, end);
      if (this.size + piece.length > MAX_MCP_LINE_BYTES) {
        return undefined;
      }
      this.parts.push(piece);
      this.size += piece.length;
      if (end < 0) {
        return lines;
      }
      lines.push(Buffer.concat(this.parts).toString("utf8").replace(/\r$/, ""));
      this.parts = [];
      this.size = 0;
      rest = rest.subarray(end + 1);
    }
  }
}

/** One started program, after `initialize`. */
export class McpConnection {
  private readonly pending = new Map<number, Pending>();
  private counter = 0;
  private ended: McpEnd | undefined;
  private readonly lines = new Lines();
  /** A `notifications/tools/list_changed` came: the tools are read again before the next call. */
  stale = false;
  /** Called once, when the program ended or was stopped, with how. */
  onEnd: ((end: McpEnd) => void) | undefined;

  private constructor(
    private readonly child: ChildProcess,
    private readonly requestMs: number,
  ) {
    child.stdout?.on("data", (chunk: Buffer) => this.read(chunk));
    // Read and thrown away: it may hold anything, and a full pipe would block the program.
    child.stderr?.on("data", () => undefined);
    child.stdin?.on("error", () => undefined);
    child.on("error", () => this.end("not_started"));
    child.on("exit", () => this.end("exited"));
  }

  /** Starts a program and says hello; a failure is an `McpFailure`. */
  static async open(
    launch: ProgramLaunch,
    version: string,
    options: { spawner?: Spawner; requestMs?: number; signal?: AbortSignal } = {},
  ): Promise<McpConnection> {
    let child: ChildProcess;
    try {
      child = (options.spawner ?? spawnProgram)(launch);
    } catch {
      throw new McpFailure("not_started");
    }
    const connection = new McpConnection(child, options.requestMs ?? MCP_REQUEST_MS);
    try {
      await connection.request(
        "initialize",
        {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: {},
          clientInfo: { name: MCP_CLIENT_NAME, version },
        },
        options.signal,
      );
      connection.notify("notifications/initialized");
    } catch (error) {
      connection.close(error instanceof McpFailure ? error.end : "invalid");
      throw error instanceof McpFailure ? error : new McpFailure("invalid");
    }
    return connection;
  }

  /** Whether the program still runs. */
  get open(): boolean {
    return this.ended === undefined;
  }

  /** Every tool, page after page (at most `MAX_TOOL_PAGES`). */
  async listTools(signal?: AbortSignal): Promise<ListedTool[]> {
    const tools: ListedTool[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < MAX_TOOL_PAGES; page += 1) {
      const result = await this.request(
        "tools/list",
        cursor === undefined ? {} : { cursor },
        signal,
      );
      const parsed = parseToolPage(result);
      if (parsed === undefined) {
        throw new McpFailure("invalid");
      }
      tools.push(...parsed.tools);
      if (parsed.next === undefined) {
        break;
      }
      cursor = parsed.next;
    }
    this.stale = false;
    return tools;
  }

  /** One call of a tool; its raw result, which `programs.foreignResult` reads. */
  callTool(name: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<unknown> {
    return this.request("tools/call", { name, arguments: args }, signal);
  }

  /** Stops the program (its input closed, then the process ended). */
  close(end: McpEnd = "stopped"): void {
    if (this.ended !== undefined) {
      return;
    }
    this.end(end);
    try {
      this.child.stdin?.end();
    } catch {
      // Already closed.
    }
    this.child.kill();
  }

  private end(end: McpEnd): void {
    if (this.ended !== undefined) {
      return;
    }
    this.ended = end;
    for (const waiting of this.pending.values()) {
      clearTimeout(waiting.timer);
      waiting.reject(new McpFailure(end === "stopped" ? "stopped" : end));
    }
    this.pending.clear();
    this.onEnd?.(end);
    if (this.child.exitCode === null && this.child.signalCode === null) {
      this.child.kill();
    }
  }

  private write(message: Record<string, unknown>): void {
    if (this.ended !== undefined) {
      return;
    }
    try {
      this.child.stdin?.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
    } catch {
      this.end("exited");
    }
  }

  private notify(method: string, params?: Record<string, unknown>): void {
    this.write(params === undefined ? { method } : { method, params });
  }

  private request(
    method: string,
    params: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<unknown> {
    if (this.ended !== undefined) {
      return Promise.reject(new McpFailure(this.ended));
    }
    if (signal?.aborted === true) {
      return Promise.reject(new McpFailure("stopped"));
    }
    this.counter += 1;
    const id = this.counter;
    return new Promise((resolve, reject) => {
      const onAbort = (): void => {
        const waiting = this.pending.get(id);
        if (waiting === undefined) {
          return;
        }
        clearTimeout(waiting.timer);
        this.pending.delete(id);
        // The program is told; it may still finish what it started.
        this.notify("notifications/cancelled", { requestId: id, reason: "The user stopped." });
        reject(new McpFailure("stopped"));
      };
      const timer = setTimeout(() => {
        this.pending.delete(id);
        signal?.removeEventListener("abort", onAbort);
        reject(new McpFailure("timeout"));
        // An unanswered request stops the program (docs/MCP-DESIGN.md section 3).
        this.close("timeout");
      }, this.requestMs);
      this.pending.set(id, {
        resolve: (result) => {
          signal?.removeEventListener("abort", onAbort);
          resolve(result);
        },
        reject: (error) => {
          signal?.removeEventListener("abort", onAbort);
          reject(error);
        },
        timer,
      });
      signal?.addEventListener("abort", onAbort, { once: true });
      this.write({ id, method, params });
    });
  }

  private read(chunk: Buffer): void {
    const lines = this.lines.push(chunk);
    if (lines === undefined) {
      this.close("too_long");
      return;
    }
    for (const line of lines) {
      if (line.trim() !== "") {
        this.take(line);
      }
    }
  }

  private take(line: string): void {
    let message: unknown;
    try {
      message = JSON.parse(line);
    } catch {
      // A program that writes anything else on its output does not speak the protocol.
      this.close("invalid");
      return;
    }
    if (typeof message !== "object" || message === null || Array.isArray(message)) {
      return;
    }
    const record = message as Record<string, unknown>;
    const method = record["method"];
    if (typeof method === "string") {
      if (record["id"] === undefined) {
        if (method === "notifications/tools/list_changed") {
          this.stale = true;
        }
        return;
      }
      // A request of the program: only `ping` is answered; the rest is not spoken here.
      this.write(
        method === "ping"
          ? { id: record["id"], result: {} }
          : { id: record["id"], error: { code: -32601, message: "Method not found" } },
      );
      return;
    }
    const id = record["id"];
    const waiting = typeof id === "number" ? this.pending.get(id) : undefined;
    if (waiting === undefined || typeof id !== "number") {
      return;
    }
    clearTimeout(waiting.timer);
    this.pending.delete(id);
    if (record["error"] !== undefined) {
      waiting.reject(new McpFailure("failed"));
      return;
    }
    waiting.resolve(record["result"]);
  }
}

/** What a log line of `call=mcp` carries. */
export interface McpRecord {
  /** The program's place in the list, from 1. */
  server: number;
  /** The tools it listed, on `end=listed` (the log's `tools=`). */
  listed?: number;
  durationMs: number;
  end: McpEnd;
}

/** A fingerprint of how a program is started: a changed entry starts a new process. */
function launchKey(entry: ProgramEntry): string {
  return createHash("sha256")
    .update(JSON.stringify([entry.name, entry.command, entry.args, entry.env]))
    .digest("hex");
}

interface Running {
  key: string;
  place: number;
  connection: McpConnection;
  tools: ListedTool[] | undefined;
  listing?: Promise<ListedTool[]> | undefined;
  idle: ReturnType<typeof setTimeout> | undefined;
}

export interface DeskOptions {
  /** The extension's version, given in `initialize`. */
  version: string;
  /** The first folder of the workspace, read at each start. */
  cwd(): string | undefined;
  log(record: McpRecord): void;
  clock?(): number;
  spawner?: Spawner;
  requestMs?: number;
  idleMs?: number;
}

/**
 * The window's programs: each started at its first need, kept while it is used, stopped after
 * `MCP_IDLE_MS` unused, when switched off or removed, and when the window closes.
 */
export class ProgramDesk {
  private readonly running = new Map<string, Running>();
  private readonly starting = new Map<string, Promise<Running>>();
  private readonly clock: () => number;

  constructor(private readonly options: DeskOptions) {
    this.clock = options.clock ?? Date.now;
  }

  /** The tools of a program, read from it (started if needed) unless known and not stale. */
  async tools(entry: ProgramEntry, place: number, signal?: AbortSignal): Promise<ListedTool[]> {
    const running = await this.start(entry, place, signal);
    return this.listed(running, signal);
  }

  /** One call; its raw result. A failure is an `McpFailure`, and is logged. */
  async call(
    entry: ProgramEntry,
    place: number,
    tool: string,
    args: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<unknown> {
    const running = await this.start(entry, place, signal);
    const started = this.clock();
    try {
      const result = await running.connection.callTool(tool, args, signal);
      this.options.log({
        server: place,
        durationMs: this.clock() - started,
        end: isFailedResult(result) ? "failed" : "done",
      });
      return result;
    } catch (error) {
      const end = error instanceof McpFailure ? error.end : "invalid";
      this.options.log({ server: place, durationMs: this.clock() - started, end });
      throw error instanceof McpFailure ? error : new McpFailure("invalid");
    } finally {
      this.rest(running);
    }
  }

  /** A line of the log for an end found outside a request (a tool changed, or gone). */
  note(place: number, end: McpEnd): void {
    this.options.log({ server: place, durationMs: 0, end });
  }

  /** Whether a program of this name runs now. */
  isRunning(name: string): boolean {
    return this.running.has(name);
  }

  /** Stops one program (switched off, removed, changed in the list, unused, or the window). */
  stop(name: string, end: McpEnd = "off"): void {
    const running = this.running.get(name);
    if (running !== undefined) {
      this.running.delete(name);
      clearTimeout(running.idle);
      running.connection.close(end);
      this.options.log({ server: running.place, durationMs: 0, end });
    }
  }

  /** Stops every program: the window closes. */
  stopAll(): void {
    for (const name of [...this.running.keys()]) {
      this.stop(name, "window");
    }
  }

  private listed(running: Running, signal?: AbortSignal): Promise<ListedTool[]> {
    if (running.tools !== undefined && !running.connection.stale) {
      return Promise.resolve(running.tools);
    }
    // Two needs at once share one reading.
    running.listing ??= this.list(running, signal).finally(() => {
      running.listing = undefined;
    });
    return running.listing;
  }

  private async list(running: Running, signal?: AbortSignal): Promise<ListedTool[]> {
    const started = this.clock();
    try {
      running.tools = await running.connection.listTools(signal);
      this.options.log({
        server: running.place,
        listed: running.tools.length,
        durationMs: this.clock() - started,
        end: "listed",
      });
      return running.tools;
    } catch (error) {
      const end = error instanceof McpFailure ? error.end : "invalid";
      this.options.log({ server: running.place, durationMs: this.clock() - started, end });
      throw error instanceof McpFailure ? error : new McpFailure("invalid");
    } finally {
      this.rest(running);
    }
  }

  private async start(entry: ProgramEntry, place: number, signal?: AbortSignal): Promise<Running> {
    const key = launchKey(entry);
    const known = this.running.get(entry.name);
    if (known !== undefined && known.key === key && known.connection.open) {
      clearTimeout(known.idle);
      known.idle = undefined;
      known.place = place;
      return known;
    }
    if (known !== undefined) {
      this.stop(entry.name, "off");
    }
    const waiting = this.starting.get(entry.name);
    if (waiting !== undefined) {
      return waiting;
    }
    const started = this.clock();
    const promise = McpConnection.open(
      {
        command: entry.command,
        args: entry.args,
        cwd: this.options.cwd(),
        env: entry.env,
      },
      this.options.version,
      {
        ...(this.options.spawner === undefined ? {} : { spawner: this.options.spawner }),
        ...(this.options.requestMs === undefined ? {} : { requestMs: this.options.requestMs }),
        ...(signal === undefined ? {} : { signal }),
      },
    ).then(
      (connection) => {
        const running: Running = { key, place, connection, tools: undefined, idle: undefined };
        this.running.set(entry.name, running);
        connection.onEnd = (end) => {
          if (this.running.get(entry.name) === running) {
            this.running.delete(entry.name);
            clearTimeout(running.idle);
          }
          // The panel's own stops are logged by them; an end of the program's own is logged here.
          if (end === "exited" || end === "too_long" || end === "invalid") {
            this.options.log({ server: running.place, durationMs: 0, end });
          }
        };
        return running;
      },
      (error: unknown) => {
        const end = error instanceof McpFailure ? error.end : "not_started";
        this.options.log({ server: place, durationMs: this.clock() - started, end });
        throw error instanceof McpFailure ? error : new McpFailure("not_started");
      },
    );
    this.starting.set(entry.name, promise);
    try {
      return await promise;
    } finally {
      this.starting.delete(entry.name);
    }
  }

  /** After a use: the program is stopped once it stayed unused for `MCP_IDLE_MS`. */
  private rest(running: Running): void {
    clearTimeout(running.idle);
    if (!running.connection.open) {
      return;
    }
    running.idle = setTimeout(() => {
      const name = nameOf(this.running, running);
      if (this.running.get(name) === running) {
        this.stop(name, "idle");
      }
    }, this.options.idleMs ?? MCP_IDLE_MS);
    // A program left unused never keeps the extension host alive by its timer alone.
    running.idle.unref?.();
  }
}

/** Where the list is kept: the extension's global storage, written only by `store.ts`. */
export interface ProgramListFile {
  loadProgramList(): Promise<string | undefined>;
  saveProgramList(text: string): Promise<void>;
}

/**
 * The user's list in memory, read once from its file and written back at each change made in
 * Manage (or a tool found changed). Never read from a project.
 */
export class ProgramBook {
  private list: ProgramEntry[] = [];
  private loaded: Promise<void> | undefined;

  constructor(private readonly file: ProgramListFile) {}

  /** Reads the file once; a file that cannot be read, or is not a list, is an empty list. */
  load(): Promise<void> {
    this.loaded ??= this.file
      .loadProgramList()
      .then((text) => {
        this.list = text === undefined ? [] : (parseProgramList(text)?.entries ?? []);
      })
      .catch(() => undefined);
    return this.loaded;
  }

  entries(): readonly ProgramEntry[] {
    return this.list;
  }

  async save(entries: readonly ProgramEntry[]): Promise<void> {
    this.list = entries.map((entry) => ({ ...entry }));
    await this.file.saveProgramList(serializeProgramList(this.list));
  }
}

/**
 * The tools of the user's programs as the panel's session reads them: the offer of the list, and
 * a call checked against what the user ticked: a tool its program now describes otherwise is
 * marked changed and not run (asked again in Manage), one it no longer has is not run.
 */
export function programTools(book: ProgramBook, desk: ProgramDesk): ProgramTools {
  return {
    offer: () => offerOf(book.entries()),
    call: async (offer, args, signal) => {
      const entries = book.entries();
      const place = entries.findIndex((entry) => entry.name === offer.program);
      const entry = entries[place];
      const known = entry?.tools.find((tool) => tool.name === offer.tool);
      if (entry === undefined || !entry.on || known === undefined || !known.ticked) {
        return { failure: "off" };
      }
      if (known.changed === true || known.fingerprint !== offer.fingerprint) {
        return { failure: "changed" };
      }
      try {
        const listed = await desk.tools(entry, place + 1, signal);
        const live = listed.find((tool) => tool.name === offer.tool);
        if (live === undefined) {
          desk.note(place + 1, "missing");
          return { failure: "missing" };
        }
        if (toolFingerprint(live) !== known.fingerprint) {
          desk.note(place + 1, "changed");
          await book
            .save(
              entries.map((each) =>
                each !== entry
                  ? each
                  : {
                      ...each,
                      tools: each.tools.map((tool) =>
                        tool === known ? { ...tool, changed: true as const } : tool,
                      ),
                    },
              ),
            )
            .catch(() => undefined);
          return { failure: "changed" };
        }
        return { result: await desk.call(entry, place + 1, offer.tool, args, signal) };
      } catch (error) {
        return { failure: error instanceof McpFailure ? error.end : "invalid" };
      }
    },
  };
}

function nameOf(map: ReadonlyMap<string, Running>, running: Running): string {
  for (const [name, each] of map) {
    if (each === running) {
      return name;
    }
  }
  return "";
}

/** Whether a `tools/call` result says the tool failed (`isError`). */
function isFailedResult(result: unknown): boolean {
  return (
    typeof result === "object" &&
    result !== null &&
    (result as Record<string, unknown>)["isError"] === true
  );
}
