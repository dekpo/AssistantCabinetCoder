/**
 * The saved conversations of the chat panel on disk (decision D-027). **The only module of the
 * extension that writes files**, and only inside the folder it is given: the private storage that
 * VS Code gives the extension for the workspace. A file name is built from a checked id only.
 * Every write goes to a temporary file that is flushed to the disk and then renamed over the old
 * one, so a crash or a full disk never leaves a half-written conversation. Writes to one file are
 * queued in order. Nothing here logs or throws text: a failure carries a Node error code only.
 */
import { randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import * as path from "node:path";
import { IMAGE_NAME_PATTERN, type Conversation } from "./conversation";
import {
  isConversationId,
  parseCheckpoints,
  parseConversation,
  parseIndex,
  serializeCheckpoints,
  serializeConversation,
  serializeIndex,
  sortSummaries,
  summaryOf,
  type ConversationSummary,
} from "./history";
import { parseMissions, serializeMissions, type Mission } from "./ledger";
import { CHECKPOINT_DAYS, type SavedEdit } from "./modes";
import { PROGRAM_LIST_FILE } from "./programs";

/** Lot P7j: the user's list of programs is not read above this size. */
export const MAX_PROGRAM_LIST_BYTES = 4 * 1024 * 1024;

/** A conversation file larger than this is not read (it is reported unreadable). */
export const MAX_FILE_BYTES = 64 * 1024 * 1024;
const INDEX_FILE = "index.json";
const TEMPORARY = /^\..+\.[a-f0-9]{8}\.tmp$/;
/** A temporary file older than this was left by a crash and is removed. */
const STALE_TEMPORARY_MS = 60_000;

/** An image file larger than this is not read back (the contract's largest image, 8 MiB). */
export const MAX_IMAGE_FILE_BYTES = 8 * 1024 * 1024;

/**
 * Lot P2k: the ending of a conversation's checkpoint file, `<id>.checkpoints.json`. Its name is not
 * a conversation's, so the listing (and every version before 0.14.0) never takes it for one.
 */
const CHECKPOINTS_ENDING = ".checkpoints.json";
/** A checkpoint file larger than this is not read (twenty million characters, with room). */
export const MAX_CHECKPOINT_FILE_BYTES = 64 * 1024 * 1024;
/**
 * Lot M2 (D-138): the ending of a conversation's missions file, `<id>.mission.json`; like the
 * checkpoints', its name is never taken for a conversation's.
 */
const MISSIONS_ENDING = ".mission.json";
/** A missions file larger than this is not read (the ledgers are bounded far below it). */
export const MAX_MISSION_FILE_BYTES = 16 * 1024 * 1024;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Windows refuses to rename over a file that someone reads at that moment (the panel itself, an
 * antivirus): `EPERM`, `EACCES` or `EBUSY`. The rename is tried again, a little later each time,
 * for about ten seconds at most (found in the human test of Lot P7g, 17 December 2026: half the
 * saves made during reads failed, and the end of a command was lost).
 */
export const RENAME_TRIES = 10;
const RENAME_PAUSE_MS = 10;
const RENAME_BUSY = new Set(["EPERM", "EACCES", "EBUSY"]);

/**
 * Whether a refused rename is tried again: only a target held by a reader, after a pause that
 * doubles each time; `false` once the tries are spent or for any other error.
 */
async function renameAgain(error: unknown, attempt: number): Promise<boolean> {
  const code = (error as NodeJS.ErrnoException).code;
  if (attempt >= RENAME_TRIES || code === undefined || !RENAME_BUSY.has(code)) {
    return false;
  }
  await new Promise((resolve) => setTimeout(resolve, RENAME_PAUSE_MS * 2 ** (attempt - 1)));
  return true;
}

export type LoadResult = Conversation | "missing" | "unreadable";

export interface ConversationStore {
  list(): Promise<ConversationSummary[]>;
  load(id: string): Promise<LoadResult>;
  save(conversation: Conversation): Promise<void>;
  /** Removes a conversation and its images. */
  remove(id: string): Promise<void>;
  /**
   * The images of a conversation (Lot P2a), one file each beside the conversation's file. A store
   * without them keeps no image: a reopened conversation then says the image is not available.
   */
  saveImage?(id: string, name: string, bytes: Uint8Array): Promise<void>;
  /** An image's bytes, or `undefined` when it is missing or cannot be read. */
  loadImage?(id: string, name: string): Promise<Uint8Array | undefined>;
  /**
   * Lot P2k (D-058): the checkpoints of a conversation (the record of each edit the panel applied),
   * one file beside the conversation's, removed with it. An empty list removes the file. A store
   * without them keeps none: a rewind then says that nothing was kept.
   */
  saveCheckpoints?(id: string, edits: readonly SavedEdit[]): Promise<void>;
  /** The checkpoints of a conversation; an empty list when there are none or they cannot be read. */
  loadCheckpoints?(id: string): Promise<SavedEdit[]>;
  /**
   * Lot M2 (D-138): the missions of a conversation (their ledgers), one file beside the
   * conversation's, written whole at each change, removed with it. An empty list removes the file.
   * A store without them keeps none: a reload then shows no mission card.
   */
  saveMission?(id: string, missions: readonly Mission[]): Promise<void>;
  /** The missions of a conversation; an empty list when there are none or they cannot be read. */
  loadMission?(id: string): Promise<Mission[]>;
}

/** A failed disk operation. `detail` is a Node error code such as `ENOSPC`, never a path. */
export class StoreError extends Error {
  readonly detail: string | undefined;

  constructor(detail: string | undefined) {
    super("store_failed");
    this.name = "StoreError";
    this.detail = detail;
  }
}

function nodeCode(error: unknown): string | undefined {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && /^[A-Z0-9_]{1,32}$/.test(code) ? code : undefined;
}

function storeError(error: unknown): StoreError {
  return error instanceof StoreError ? error : new StoreError(nodeCode(error));
}

/** A new id: the time in base 36 and eight random hexadecimal digits. */
export function newConversationId(now: number): string {
  return `${Math.max(0, Math.floor(now)).toString(36).padStart(6, "0")}-${randomBytes(4).toString("hex")}`;
}

export class FileStore implements ConversationStore {
  private readonly root: string;
  private index: Map<string, ConversationSummary> | undefined;
  private loading: Promise<void> | undefined;
  private readonly queues = new Map<string, Promise<void>>();

  /** `root` must be an absolute folder; it is created when needed. */
  constructor(root: string) {
    if (!path.isAbsolute(root)) {
      throw new StoreError(undefined);
    }
    this.root = path.resolve(root);
  }

  /** The file of a conversation. An id that is not one the store creates is refused. */
  fileOf(id: string): string {
    if (!isConversationId(id)) {
      throw new StoreError(undefined);
    }
    return path.join(this.root, `${id}.json`);
  }

  /**
   * The file of one image of a conversation (Lot P2a): `<id>.<n>.<ext>` beside `<id>.json`, built
   * from a checked id and a checked name only.
   */
  imageFileOf(id: string, name: string): string {
    if (!isConversationId(id) || !IMAGE_NAME_PATTERN.test(name)) {
      throw new StoreError(undefined);
    }
    return path.join(this.root, `${id}.${name}`);
  }

  async saveImage(id: string, name: string, bytes: Uint8Array): Promise<void> {
    const file = path.basename(this.imageFileOf(id, name));
    const data = Uint8Array.from(bytes);
    try {
      await this.enqueue(file, () => this.writeAtomic(file, data));
    } catch (error) {
      throw storeError(error);
    }
  }

  /** Lot P2k: the checkpoint file of a conversation, built from a checked id only. */
  checkpointFileOf(id: string): string {
    if (!isConversationId(id)) {
      throw new StoreError(undefined);
    }
    return path.join(this.root, `${id}${CHECKPOINTS_ENDING}`);
  }

  async saveCheckpoints(id: string, edits: readonly SavedEdit[]): Promise<void> {
    const file = this.checkpointFileOf(id);
    const name = path.basename(file);
    const text = edits.length === 0 ? undefined : serializeCheckpoints(id, edits);
    try {
      await this.enqueue(name, async () => {
        if (text !== undefined) {
          await this.writeAtomic(name, text);
          return;
        }
        try {
          await fs.unlink(file);
        } catch (error) {
          if (nodeCode(error) !== "ENOENT") {
            throw error;
          }
        }
      });
    } catch (error) {
      throw storeError(error);
    }
  }

  /** A symbolic link in the checkpoint file's place is never followed: it reads as none. */
  async loadCheckpoints(id: string): Promise<SavedEdit[]> {
    const file = this.checkpointFileOf(id);
    try {
      const info = await fs.lstat(file);
      if (!info.isFile() || info.size > MAX_CHECKPOINT_FILE_BYTES) {
        return [];
      }
      return parseCheckpoints(await fs.readFile(file, "utf8"), id) ?? [];
    } catch {
      return [];
    }
  }

  /** Lot M2: the missions file of a conversation, built from a checked id only. */
  missionFileOf(id: string): string {
    if (!isConversationId(id)) {
      throw new StoreError(undefined);
    }
    return path.join(this.root, `${id}${MISSIONS_ENDING}`);
  }

  async saveMission(id: string, missions: readonly Mission[]): Promise<void> {
    const file = this.missionFileOf(id);
    const name = path.basename(file);
    const text = missions.length === 0 ? undefined : serializeMissions(id, missions);
    try {
      await this.enqueue(name, async () => {
        if (text !== undefined) {
          await this.writeAtomic(name, text);
          return;
        }
        try {
          await fs.unlink(file);
        } catch (error) {
          if (nodeCode(error) !== "ENOENT") {
            throw error;
          }
        }
      });
    } catch (error) {
      throw storeError(error);
    }
  }

  /** A symbolic link in the missions file's place is never followed: it reads as none. */
  async loadMission(id: string): Promise<Mission[]> {
    const file = this.missionFileOf(id);
    try {
      const info = await fs.lstat(file);
      if (!info.isFile() || info.size > MAX_MISSION_FILE_BYTES) {
        return [];
      }
      return parseMissions(await fs.readFile(file, "utf8"), id) ?? [];
    } catch {
      return [];
    }
  }

  async loadImage(id: string, name: string): Promise<Uint8Array | undefined> {
    const file = this.imageFileOf(id, name);
    try {
      const info = await fs.stat(file);
      if (!info.isFile() || info.size > MAX_IMAGE_FILE_BYTES) {
        return undefined;
      }
      return await fs.readFile(file);
    } catch {
      return undefined;
    }
  }

  async list(): Promise<ConversationSummary[]> {
    try {
      await fs.mkdir(this.root, { recursive: true, mode: 0o700 });
      const names = await fs.readdir(this.root);
      await this.removeStaleTemporaries(names);
      await this.removeOldCheckpoints(names);
      await this.removeOrphanMissions(names);
      const ids = names
        .filter((name) => name.endsWith(".json") && name !== INDEX_FILE)
        .map((name) => name.slice(0, -".json".length))
        .filter(isConversationId);
      const cached = await this.readIndex();
      const same =
        cached !== undefined &&
        cached.length === ids.length &&
        cached.every((entry) => ids.includes(entry.id));
      const entries = same ? cached : await this.rebuild(ids);
      this.index = new Map(entries.map((entry) => [entry.id, entry]));
      if (!same) {
        // The index is only a cache: its rewrite is queued, not awaited, so that a save waiting
        // for this listing is never waited for in turn.
        this.enqueue(INDEX_FILE, () => this.writeIndex()).catch(() => undefined);
      }
      return sortSummaries(entries);
    } catch (error) {
      throw storeError(error);
    }
  }

  async load(id: string): Promise<LoadResult> {
    const file = this.fileOf(id);
    try {
      const info = await fs.stat(file);
      if (!info.isFile() || info.size > MAX_FILE_BYTES) {
        return "unreadable";
      }
      const conversation = parseConversation(await fs.readFile(file, "utf8"));
      return conversation !== undefined && conversation.id === id ? conversation : "unreadable";
    } catch (error) {
      if (nodeCode(error) === "ENOENT") {
        return "missing";
      }
      throw storeError(error);
    }
  }

  /**
   * Saves a conversation. The order of the writes is fixed when this is called (the text is taken
   * now), so the last call always wins, even before the index was first read.
   */
  async save(conversation: Conversation): Promise<void> {
    const name = path.basename(this.fileOf(conversation.id));
    const text = serializeConversation(conversation);
    const summary = summaryOf(conversation);
    const ready = this.ensureIndex();
    const written = this.enqueue(name, async () => {
      await ready;
      await this.writeAtomic(name, text);
    });
    const indexed = this.enqueue(INDEX_FILE, async () => {
      await written;
      this.index?.set(summary.id, summary);
      await this.writeIndex();
    });
    try {
      await indexed;
    } catch (error) {
      throw storeError(error);
    }
  }

  async remove(id: string): Promise<void> {
    const file = this.fileOf(id);
    const ready = this.ensureIndex();
    const removed = this.enqueue(path.basename(file), async () => {
      await ready;
      try {
        await fs.unlink(file);
      } catch (error) {
        if (nodeCode(error) !== "ENOENT") {
          throw error;
        }
      }
      await this.removeImages(id);
      await this.saveCheckpoints(id, []);
      await this.saveMission(id, []);
    });
    const indexed = this.enqueue(INDEX_FILE, async () => {
      await removed;
      this.index?.delete(id);
      await this.writeIndex();
    });
    try {
      await indexed;
    } catch (error) {
      throw storeError(error);
    }
  }

  /** Removes every image file of a conversation, each after the writes queued on it. */
  private async removeImages(id: string): Promise<void> {
    const prefix = `${id}.`;
    const names = (await fs.readdir(this.root)).filter(
      (name) => name.startsWith(prefix) && IMAGE_NAME_PATTERN.test(name.slice(prefix.length)),
    );
    for (const name of names) {
      await this.enqueue(name, async () => {
        const file = this.imageFileOf(id, name.slice(prefix.length));
        try {
          await fs.unlink(file);
        } catch (error) {
          if (nodeCode(error) !== "ENOENT") {
            throw error;
          }
        }
      });
    }
  }

  /**
   * Lot P7j (D-115): the user's list of the programs whose tools the panel offers,
   * `mcp-servers.json`, in this store's folder (the extension's global storage, a store of its
   * own: no conversation is kept there). Written as a conversation is: whole, then renamed.
   */
  async saveProgramList(text: string): Promise<void> {
    try {
      await this.enqueue(PROGRAM_LIST_FILE, () => this.writeAtomic(PROGRAM_LIST_FILE, text));
    } catch (error) {
      throw storeError(error);
    }
  }

  /** The list's text; `undefined` when it is missing, too large, a link or unreadable. */
  async loadProgramList(): Promise<string | undefined> {
    const file = path.join(this.root, PROGRAM_LIST_FILE);
    try {
      const info = await fs.lstat(file);
      if (!info.isFile() || info.size > MAX_PROGRAM_LIST_BYTES) {
        return undefined;
      }
      return await fs.readFile(file, "utf8");
    } catch {
      return undefined;
    }
  }

  /** Resolves when every queued write has ended (tests, and before the window closes). */
  async idle(): Promise<void> {
    while (this.queues.size > 0) {
      await Promise.all([...this.queues.values()]);
    }
  }

  /** Reads the index once; a failed read is tried again at the next call. */
  private ensureIndex(): Promise<void> {
    if (this.index !== undefined) {
      return Promise.resolve();
    }
    this.loading ??= this.list().then(
      () => undefined,
      (error: unknown) => {
        this.loading = undefined;
        throw error;
      },
    );
    return this.loading;
  }

  /** Runs `task` after every earlier task on the same file name, even a failed one. */
  private enqueue(name: string, task: () => Promise<void>): Promise<void> {
    const previous = this.queues.get(name) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(task);
    const settled = next.catch(() => undefined);
    this.queues.set(name, settled);
    void settled.then(() => {
      if (this.queues.get(name) === settled) {
        this.queues.delete(name);
      }
    });
    return next;
  }

  private async writeAtomic(name: string, content: string | Uint8Array): Promise<void> {
    await fs.mkdir(this.root, { recursive: true, mode: 0o700 });
    const temporary = path.join(this.root, `.${name}.${randomBytes(4).toString("hex")}.tmp`);
    try {
      const handle = await fs.open(temporary, "w", 0o600);
      try {
        if (typeof content === "string") {
          await handle.writeFile(content, "utf8");
        } else {
          await handle.writeFile(content);
        }
        await handle.sync();
      } finally {
        await handle.close();
      }
      for (let attempt = 1; ; attempt += 1) {
        try {
          await fs.rename(temporary, path.join(this.root, name));
          break;
        } catch (error) {
          if (!(await renameAgain(error, attempt))) {
            throw error;
          }
        }
      }
    } catch (error) {
      await fs.unlink(temporary).catch(() => undefined);
      throw error;
    }
  }

  private writeIndex(): Promise<void> {
    return this.writeAtomic(INDEX_FILE, serializeIndex([...(this.index?.values() ?? [])]));
  }

  private async readIndex(): Promise<ConversationSummary[] | undefined> {
    try {
      return parseIndex(await fs.readFile(path.join(this.root, INDEX_FILE), "utf8"));
    } catch {
      return undefined;
    }
  }

  /** The index from the files themselves; a file that cannot be read is listed without a title. */
  private async rebuild(ids: readonly string[]): Promise<ConversationSummary[]> {
    const entries: ConversationSummary[] = [];
    for (const id of ids) {
      const loaded = await this.load(id).catch(() => "unreadable" as const);
      if (loaded === "missing") {
        continue;
      }
      if (loaded === "unreadable") {
        const info = await fs.stat(this.fileOf(id)).catch(() => undefined);
        entries.push({ id, title: "", updatedAt: Math.floor(info?.mtimeMs ?? 0) });
        continue;
      }
      entries.push(summaryOf(loaded));
    }
    return entries;
  }

  /**
   * Lot P2k: removes the checkpoint files saved last more than `CHECKPOINT_DAYS` days ago (as the
   * reference removes its snapshots), and those whose conversation is gone, each after the writes
   * queued on it.
   */
  private async removeOldCheckpoints(names: readonly string[]): Promise<void> {
    const now = Date.now();
    for (const name of names.filter((candidate) => candidate.endsWith(CHECKPOINTS_ENDING))) {
      const id = name.slice(0, -CHECKPOINTS_ENDING.length);
      if (!isConversationId(id)) {
        continue;
      }
      await this.enqueue(name, async () => {
        const file = this.checkpointFileOf(id);
        const info = await fs.lstat(file).catch(() => undefined);
        if (info === undefined) {
          return;
        }
        const age = now - info.mtimeMs;
        const orphan = !names.includes(`${id}.json`) && age > STALE_TEMPORARY_MS;
        if (age > CHECKPOINT_DAYS * DAY_MS || orphan) {
          await fs.unlink(file).catch(() => undefined);
        }
      });
    }
  }

  /**
   * Lot M2: removes the missions files whose conversation is gone (after a minute, so that a save
   * on its way is never caught), each after the writes queued on it.
   */
  private async removeOrphanMissions(names: readonly string[]): Promise<void> {
    const now = Date.now();
    for (const name of names.filter((candidate) => candidate.endsWith(MISSIONS_ENDING))) {
      const id = name.slice(0, -MISSIONS_ENDING.length);
      if (!isConversationId(id) || names.includes(`${id}.json`)) {
        continue;
      }
      await this.enqueue(name, async () => {
        const file = this.missionFileOf(id);
        const info = await fs.lstat(file).catch(() => undefined);
        if (info !== undefined && now - info.mtimeMs > STALE_TEMPORARY_MS) {
          await fs.unlink(file).catch(() => undefined);
        }
      });
    }
  }

  private async removeStaleTemporaries(names: readonly string[]): Promise<void> {
    const now = Date.now();
    for (const name of names.filter((candidate) => TEMPORARY.test(candidate))) {
      const file = path.join(this.root, name);
      const info = await fs.stat(file).catch(() => undefined);
      if (info !== undefined && now - info.mtimeMs > STALE_TEMPORARY_MS) {
        await fs.unlink(file).catch(() => undefined);
      }
    }
  }
}
