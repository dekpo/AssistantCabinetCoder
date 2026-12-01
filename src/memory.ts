/**
 * The project memory file (Lot P2d, D-046): the instructions a project keeps for coding agents, read
 * at every request of the agent loop and sent after the system prompt, in the same system message,
 * so that the start of every request stays the same and the engine reuses what it already read.
 *
 * The file is the first that exists of `MEMORY_FILES`, at the root of the first workspace folder,
 * read through the workspace's path rules (a symbolic link that leads outside is refused) and its
 * text checks (size, binary). It is bounded to a share of the model's window and cut at a whole
 * line, with a note that says where the rest is. Nothing here writes: the agent changes the file
 * only through `propose_edit` and the user's Accept.
 *
 * Every text here is read by the model: it is neutral about who the user is (a guard test reads
 * this file). Pure: the file system is passed in.
 */
import { WorkspaceError, readWorkspaceText, resolvePath, type WorkspaceFs } from "./workspace";

/** The names looked for, in order: the conventions developers already keep. */
export const MEMORY_FILES = ["AGENTS.md", "CLAUDE.md"] as const;
export type MemoryFileName = (typeof MEMORY_FILES)[number];

/** The memory's share of the window, in the guard's characters (2 per token): an eighth. */
export const MEMORY_WINDOW_SHARE = 8;

/** The fewest characters the memory may take, whatever the window. */
export const MIN_MEMORY_CHARS = 1000;

export interface ProjectMemory {
  file: MemoryFileName;
  /** The text sent: the file's, cut at a whole line when it was too long. */
  text: string;
  /** The file was longer than the share: `text` is its start. */
  cut: boolean;
  /** The last line sent, when cut (the model reads on from the next one). */
  lastLine?: number;
}

/** The most characters of the memory for a window of `windowTokens`. */
export function memoryLimitChars(windowTokens: number, guardCharsPerToken: number): number {
  return Math.max(
    MIN_MEMORY_CHARS,
    Math.floor((windowTokens * guardCharsPerToken) / MEMORY_WINDOW_SHARE),
  );
}

/**
 * The start of `text` within `maxChars`, cut after a whole line (a single line longer than the
 * limit is cut where the limit falls).
 */
export function cutAtLine(
  text: string,
  maxChars: number,
): { text: string; cut: boolean; lastLine?: number } {
  if (text.length <= maxChars) {
    return { text, cut: false };
  }
  const head = text.slice(0, maxChars);
  const end = head.lastIndexOf("\n");
  const kept = end > 0 ? head.slice(0, end) : head;
  const lastLine = kept.split("\n").length;
  return { text: kept, cut: true, lastLine };
}

/**
 * The project memory of the first workspace folder, bounded to `maxChars`; `undefined` when no
 * memory file exists or none can be read (a folder of that name, a binary or too large file, a
 * link that leads outside). Never throws.
 */
export async function readProjectMemory(
  fs: WorkspaceFs,
  roots: readonly string[],
  maxChars: number,
): Promise<ProjectMemory | undefined> {
  const first = roots[0];
  if (first === undefined) {
    return undefined;
  }
  for (const file of MEMORY_FILES) {
    let text: string;
    try {
      const resolved = await resolvePath(fs, [first], file);
      text = (await readWorkspaceText(fs, resolved.absolute)).text;
    } catch (error) {
      if (error instanceof WorkspaceError && error.reason === "not_found") {
        continue;
      }
      return undefined;
    }
    if (text.trim() === "") {
      continue;
    }
    const bounded = cutAtLine(text, maxChars);
    const memory: ProjectMemory = { file, text: bounded.text, cut: bounded.cut };
    if (bounded.lastLine !== undefined) {
      memory.lastLine = bounded.lastLine;
    }
    return memory;
  }
  return undefined;
}

/**
 * What the model reads after the system prompt: the file's name, its text, and, when it was cut,
 * where the rest is.
 */
export function memoryPrompt(memory: ProjectMemory): string {
  const lead = `The project's own instructions, from its file ${memory.file} (follow them unless the user asks otherwise):`;
  const tail =
    memory.cut && memory.lastLine !== undefined
      ? `\n[${memory.file} continues after line ${memory.lastLine}: read it with read_file when the rest is needed.]`
      : "";
  return `${lead}\n${memory.text}${tail}`;
}

/**
 * The system message of a request: the system prompt, then the project memory when there is one.
 * Measured (D-046 (1)): saying the rule on the answer's language again after the memory, or putting
 * the memory first, did not give clearly better answers on the bench; the plain order stays.
 */
export function withMemory(systemPrompt: string, memory: ProjectMemory | undefined): string {
  return memory === undefined ? systemPrompt : `${systemPrompt}\n\n${memoryPrompt(memory)}`;
}
