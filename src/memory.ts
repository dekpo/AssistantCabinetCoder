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

// --- Lot P8g (D-102): the user's rules, and what the user asks the agent to remember ------------

/** The user's rules take at most this part of the memory's share: a quarter. */
export const USER_RULES_SHARE = 4;

/** The user's own rules for every project, bounded: the text sent and whether it was cut. */
export interface UserRules {
  text: string;
  cut: boolean;
  lastLine?: number;
}

/** The most characters of the user's rules for a memory share of `memoryChars`. */
export function userRulesLimitChars(memoryChars: number): number {
  return Math.floor(memoryChars / USER_RULES_SHARE);
}

/**
 * The user's rules from the text of their file, within `maxChars`, cut at a whole line;
 * `undefined` for an empty file or no file.
 */
export function userRulesOf(text: string | undefined, maxChars: number): UserRules | undefined {
  if (text === undefined || text.trim() === "") {
    return undefined;
  }
  const bounded = cutAtLine(text, maxChars);
  const rules: UserRules = { text: bounded.text, cut: bounded.cut };
  if (bounded.lastLine !== undefined) {
    rules.lastLine = bounded.lastLine;
  }
  return rules;
}

/** What the model reads of the user's rules: they hold in every project, the project's win. */
export function userRulesPrompt(rules: UserRules): string {
  const lead =
    "The user's own rules, for every project (follow them; where the project's instructions below say otherwise, the project's win):";
  const tail = rules.cut ? "\n[The user's rules continue: the rest was left out to fit.]" : "";
  return `${lead}\n${rules.text}${tail}`;
}

/**
 * The system message with the user's rules, then the project's memory: without the user's rules
 * it is exactly `withMemory`, so a request without them is the one before.
 */
export function withRules(
  systemPrompt: string,
  rules: UserRules | undefined,
  memory: ProjectMemory | undefined,
): string {
  const start = rules === undefined ? systemPrompt : `${systemPrompt}\n\n${userRulesPrompt(rules)}`;
  return withMemory(start, memory);
}

/** Where Remember this keeps a sentence: the project's `AGENTS.md`, or the user's own file. */
export const REMEMBER_PLACES = ["project", "user"] as const;
export type RememberPlace = (typeof REMEMBER_PLACES)[number];

/** The longest sentence kept by Remember this. */
export const MAX_REMEMBERED_CHARS = 300;

/** The heading of the section that holds what was remembered, in `AGENTS.md` and the user's file. */
export const REMEMBERED_HEADING = "## Remembered for the agent";

/**
 * The sentence to keep, from the text the user gave: one line, its spaces folded, at most
 * `MAX_REMEMBERED_CHARS` characters (cut at a word); `undefined` when nothing is left.
 */
export function rememberedText(text: string): string | undefined {
  const line = text.replace(/\s+/g, " ").trim();
  if (line === "") {
    return undefined;
  }
  if (line.length <= MAX_REMEMBERED_CHARS) {
    return line;
  }
  const cut = line.slice(0, MAX_REMEMBERED_CHARS);
  const space = cut.lastIndexOf(" ");
  return (space > MAX_REMEMBERED_CHARS / 2 ? cut.slice(0, space) : cut).trimEnd();
}

/** The line written: a list item with its day (`YYYY-MM-DD`, the user's clock). */
export function rememberedLine(text: string, day: Date): string {
  const pad = (value: number): string => String(value).padStart(2, "0");
  const date = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
  return `- ${date}: ${text}`;
}

/**
 * The file's text with `line` added at the end of its section `REMEMBERED_HEADING`, the section
 * made at the file's end when it is not there. The file's own line ends are kept.
 */
export function withRemembered(fileText: string, line: string): string {
  const eol = fileText.includes("\r\n") ? "\r\n" : "\n";
  const lines = fileText === "" ? [] : fileText.split(/\r?\n/);
  const heading = lines.findIndex((each) => each.trim() === REMEMBERED_HEADING);
  if (heading < 0) {
    while (lines.length > 0 && lines[lines.length - 1]?.trim() === "") {
      lines.pop();
    }
    const head = lines.length === 0 ? [] : [...lines, ""];
    return [...head, REMEMBERED_HEADING, "", line, ""].join(eol);
  }
  // The section ends at the next heading of its level or above, or at the file's end.
  let end = lines.length;
  for (let index = heading + 1; index < lines.length; index += 1) {
    if (/^#{1,2}\s/.test(lines[index] ?? "")) {
      end = index;
      break;
    }
  }
  let last = end;
  while (last > heading + 1 && (lines[last - 1] ?? "").trim() === "") {
    last -= 1;
  }
  const before = lines.slice(0, last);
  const after = lines.slice(last);
  if (before.length === heading + 1) {
    before.push("");
  }
  const rest = after.length === 0 ? [""] : after;
  return [...before, line, ...rest].join(eol);
}

/**
 * What a secret looks like in a sentence to keep: a word of keys or passwords with a value, a key
 * block, or a long run of letters and figures as tokens are. Remember this refuses it; the user
 * writes such a thing elsewhere.
 */
export function looksSecret(text: string): boolean {
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(text)) {
    return true;
  }
  if (
    /\b(password|passwd|pwd|secret|token|api[_ -]?key|private[_ -]?key|access[_ -]?key|client[_ -]?secret)\b\s*[:=]\s*\S+/i.test(
      text,
    )
  ) {
    return true;
  }
  if (
    /\b(sk|pk|rk)-[A-Za-z0-9_-]{16,}|\bgh[pousr]_[A-Za-z0-9]{20,}|\bAKIA[0-9A-Z]{16}\b|\bxox[abprs]-[A-Za-z0-9-]{10,}/.test(
      text,
    )
  ) {
    return true;
  }
  // A token: 32 characters or more of letters and figures run together, with four of each at least.
  return (text.match(/[A-Za-z0-9+=]{32,}/g) ?? []).some(
    (word) =>
      (word.match(/[0-9]/g) ?? []).length >= 4 && (word.match(/[A-Za-z]/g) ?? []).length >= 4,
  );
}
