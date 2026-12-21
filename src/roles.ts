/**
 * The roles of the panel (Lot P3, D-060): the server's catalogue of agent profiles
 * (`GET /ide/v1/agents`, contract section 4), read and checked here, and what a role chosen for a
 * conversation changes in a request: a part of the system message after the panel's own prompt
 * (which stays first and unchanged), a filter on the tools the mode offers, and the model it
 * prefers when the server lists it.
 *
 * A role is data written by the server's administrator: its id, name, description and instructions
 * are never logged, never put in an error, and only the instructions and the name reach the model.
 * Every sentence the panel itself adds is neutral about who the user is (a guard test reads this
 * file). Pure: no editor, no network.
 */
import { COMMAND_OUTPUT, RUN_COMMAND } from "./commands";
import { languageSentence } from "./language";
import { cutAtLine, memoryLimitChars } from "./memory";
import { ALIAS_PATTERN, ROLE_ID_PATTERN } from "./protocol";
import { ASK_USER } from "./questions";
import { READ_WEB_PAGE } from "./pages";
import { SEARCH_WEB } from "./search";
import { OPEN_REPOSITORY } from "./repositories";
import { USE_SKILL } from "./skills";
import { COMPUTE_TABLE } from "./tables";
import {
  FILE_TOOLS,
  LIST_PROBLEMS,
  TOOL_NAMES,
  VIEW_IMAGE,
  type ToolDefinition,
  type ToolName,
} from "./tools";

/** Contract section 4: `^[a-z0-9][a-z0-9-]{0,47}$` (kept in `protocol`, which checks it too). */
export { ROLE_ID_PATTERN };
/** Contract section 4: the longest name and description, in characters. */
export const MAX_ROLE_NAME_CHARS = 80;
export const MAX_ROLE_DESCRIPTION_CHARS = 300;
/** Contract section 4: the longest instructions, in characters. */
export const MAX_ROLE_INSTRUCTIONS_CHARS = 20_000;
/** Contract section 4: the most tool names of one role, and the shape of each. */
export const MAX_ROLE_TOOLS = 64;
export const ROLE_TOOL_PATTERN = /^[A-Za-z0-9_.:/*-]{1,128}$/;
/** The most roles kept from one catalogue (the contract sets none; the panel's menu stays usable). */
export const MAX_ROLES = 200;

export interface Role {
  id: string;
  name: string;
  description: string;
  /** The model alias the role prefers; `undefined` for none (`null` in the catalogue). */
  model: string | undefined;
  /** The tool names as the catalogue wrote them; `undefined` when it gave none. */
  tools: string[] | undefined;
  instructions: string;
  /** Offered in the picker (`user_invocable`, `true` when absent). */
  userInvocable: boolean;
}

export interface RoleCatalogue {
  roles: Role[];
  /** Entries left out because they did not follow section 4 (or repeated an id). */
  dropped: number;
}

export const EMPTY_CATALOGUE: RoleCatalogue = { roles: [], dropped: 0 };

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

/** The length in characters as the contract counts them (code points, not UTF-16 units). */
function characters(text: string): number {
  return Array.from(text).length;
}

function boundedText(value: unknown, max: number, empty: boolean): string | undefined {
  if (typeof value !== "string" || characters(value) > max) {
    return undefined;
  }
  return empty || value.trim() !== "" ? value : undefined;
}

/** One entry of the catalogue, or `undefined` when it breaks a rule of section 4. */
export function parseRole(value: unknown): Role | undefined {
  const entry = asRecord(value);
  if (entry === undefined) {
    return undefined;
  }
  const id = entry["id"];
  if (typeof id !== "string" || !ROLE_ID_PATTERN.test(id)) {
    return undefined;
  }
  const name = boundedText(entry["name"], MAX_ROLE_NAME_CHARS, false);
  const description = boundedText(entry["description"], MAX_ROLE_DESCRIPTION_CHARS, false);
  if (name === undefined || description === undefined) {
    return undefined;
  }
  const model = entry["model"];
  if (model !== undefined && model !== null) {
    if (typeof model !== "string" || !ALIAS_PATTERN.test(model)) {
      return undefined;
    }
  }
  const tools = entry["tools"];
  if (tools !== undefined && tools !== null) {
    if (
      !Array.isArray(tools) ||
      tools.length > MAX_ROLE_TOOLS ||
      !tools.every((tool) => typeof tool === "string" && ROLE_TOOL_PATTERN.test(tool))
    ) {
      return undefined;
    }
  }
  const instructions =
    entry["instructions"] === undefined
      ? ""
      : boundedText(entry["instructions"], MAX_ROLE_INSTRUCTIONS_CHARS, true);
  if (instructions === undefined) {
    return undefined;
  }
  const invocable = entry["user_invocable"];
  if (invocable !== undefined && typeof invocable !== "boolean") {
    return undefined;
  }
  return {
    id,
    name,
    description,
    model: typeof model === "string" ? model : undefined,
    tools: Array.isArray(tools) ? [...(tools as string[])] : undefined,
    instructions,
    userInvocable: invocable !== false,
  };
}

/**
 * The body of `GET /ide/v1/agents`. A body that is not the contract's list is an empty catalogue
 * (never an error shown to the user); an entry that breaks a rule, or repeats an id already read,
 * is dropped and counted; the others are kept, in the catalogue's order.
 */
export function parseRoles(body: unknown): RoleCatalogue {
  const record = asRecord(body);
  const data = record?.["data"];
  if (record === undefined || record["ide_api"] !== 1 || !Array.isArray(data)) {
    return { roles: [], dropped: 0 };
  }
  const roles: Role[] = [];
  const seen = new Set<string>();
  let dropped = 0;
  for (const item of data) {
    const role = parseRole(item);
    if (role === undefined || seen.has(role.id) || roles.length >= MAX_ROLES) {
      dropped++;
      continue;
    }
    seen.add(role.id);
    roles.push(role);
  }
  return { roles, dropped };
}

/**
 * The words a role may use for the panel's tools (D-060 (1)): the contract leaves tool names to the
 * editor. The panel's own names are accepted as they are; `*` stands for every tool.
 */
export const ROLE_TOOL_WORDS: Readonly<Record<string, readonly ToolName[]>> = {
  // Lot P4c: the editor's problems are read, like a file.
  // Lot P6c: a figure of a spreadsheet too.
  // Lot P8b: and a skill, a method that is read.
  read: ["read_file", "list_files", "outline", LIST_PROBLEMS, COMPUTE_TABLE, USE_SKILL],
  search: ["search_text", "find_files", "find_symbol"],
  // Lot P7f: deleting, moving and renaming are edits too.
  edit: ["propose_edit", ...FILE_TOOLS],
  image: [VIEW_IMAGE],
  // Lot P5b: commands in the editor's terminal, only for a role that names them. Lot P7g: and what
  // a command in the background wrote.
  run: [RUN_COMMAND, COMMAND_OUTPUT],
  // Lot P7b: an outside repository, copied and read; only for a role that names it.
  repository: [OPEN_REPOSITORY],
  // Lot P7d: a web page read by the desktop application; only for a role that names it. Not `web`:
  // `test/roles.test.ts` (Lot P3) holds that word unknown on purpose.
  pages: [READ_WEB_PAGE],
  // Lot P7k: a search inside a known site; only for a role that names it. Not added to `pages`:
  // `test/pages.test.ts` (Lot P7d) holds that word to the page alone.
  websearch: [SEARCH_WEB],
};

const EVERY_TOOL: readonly ToolName[] = [
  ...TOOL_NAMES,
  VIEW_IMAGE,
  LIST_PROBLEMS,
  RUN_COMMAND,
  COMPUTE_TABLE,
  OPEN_REPOSITORY,
  COMMAND_OUTPUT,
  ...FILE_TOOLS,
  USE_SKILL,
  READ_WEB_PAGE,
  SEARCH_WEB,
];

export interface RoleTools {
  /** The tools the role allows; `undefined` when it keeps every tool (no list, or an empty one). */
  allowed: ReadonlySet<ToolName> | undefined;
  /** The names the panel does not know (ignored). */
  unknown: number;
}

/** The panel's tools a role's list names. */
export function roleTools(tools: readonly string[] | undefined): RoleTools {
  if (tools === undefined || tools.length === 0) {
    return { allowed: undefined, unknown: 0 };
  }
  const allowed = new Set<ToolName>();
  let unknown = 0;
  for (const tool of tools) {
    const word = tool.toLowerCase();
    if (word === "*") {
      return { allowed: undefined, unknown };
    }
    const named = ROLE_TOOL_WORDS[word] ?? EVERY_TOOL.filter((name) => name === tool);
    if (named.length === 0) {
      unknown++;
    }
    for (const name of named) {
      allowed.add(name);
    }
  }
  return { allowed, unknown };
}

/**
 * The tools of a request once a role filtered them: only those the mode already offers and the role
 * allows. A role never gives back a tool the mode removed.
 */
export function filterTools(
  tools: readonly ToolDefinition[],
  allowed: ReadonlySet<ToolName> | undefined,
): readonly ToolDefinition[] {
  return allowed === undefined
    ? tools
    : tools.filter(
        // Lot P8f (D-100): a question is no capability of a role: it stays wherever it is offered.
        (tool) => allowed.has(tool.function.name) || tool.function.name === ASK_USER,
      );
}

/** The most characters of a role's instructions for a window, as the memory file (an eighth). */
export function roleLimitChars(windowTokens: number, guardCharsPerToken: number): number {
  return memoryLimitChars(windowTokens, guardCharsPerToken);
}

/**
 * What the model reads of a role, after the panel's prompt and the project's memory, in the same
 * system message. `offered` is the tools left after the filter, given only when the filter removed
 * some of the mode's. The instructions are cut at a whole line beyond `maxChars`, with a note;
 * `language` (D-061) names the answers' language again after them.
 */
export function rolePrompt(
  role: Role,
  maxChars: number,
  offered?: readonly string[],
  language?: string,
): { text: string; cut: boolean } {
  const lines = [`The role chosen for this conversation: ${role.name}.`];
  if (offered !== undefined) {
    lines.push(
      offered.length === 0
        ? "No tool is available in this role."
        : `Only these tools are available in this role: ${offered.join(", ")}.`,
    );
    if (!offered.includes("propose_edit")) {
      lines.push("No file can be changed in this role.");
    }
  }
  const bounded = cutAtLine(role.instructions, maxChars);
  if (bounded.text.trim() !== "") {
    lines.push("The role's instructions (follow them unless the user asks otherwise):");
    lines.push(bounded.text);
    if (bounded.cut) {
      lines.push("[The role's instructions continue beyond this point; the rest was left out.]");
    }
    // D-061: the answers' language, named again last, after instructions that may be in another.
    if (language !== undefined) {
      lines.push(languageSentence(language));
    }
  }
  return { text: lines.join("\n"), cut: bounded.cut };
}

/** The system message with a role's part after it (the panel's prompt stays first, unchanged). */
export function withRole(systemMessage: string, rolePart: string | undefined): string {
  return rolePart === undefined ? systemMessage : `${systemMessage}\n\n${rolePart}`;
}
