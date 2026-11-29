/**
 * The chat panel's four workspace tools (Lot P0b) and the image tool `view_image` (Lot P2a, only
 * for a model that reports vision): what the model is told about them, how a call's arguments are
 * checked, and how a call is run. Pure: the file system, the workspace folders and the user's
 * decision on an edit are passed in (`ToolDeps`).
 *
 * Every text here is read by the model only. It is neutral about who the user is (no profession,
 * no organisation): a guard test sits beside this file. Names are short and plain, chosen for
 * small local models. Nothing here writes: `propose_edit` only plans a change and asks the user;
 * the editor applies it after the click (the adapter `extension`).
 *
 * Malformed arguments are never thrown: they become a result the model reads
 * ("invalid arguments: ...") so that it can correct itself.
 */
import { TOOL_NOTES } from "./messages";
import {
  MAX_QUERY_CHARS,
  WorkspaceError,
  listFolder,
  planEdit,
  readFileExcerpt,
  readWorkspaceImage,
  readWorkspaceText,
  resolvePath,
  searchText,
  type EditReason,
  type ImageMediaType,
  type WorkspaceFs,
  type WorkspaceReason,
} from "./workspace";

/** The four tools offered to every model that reports tool calling. */
export const TOOL_NAMES = ["read_file", "list_files", "search_text", "propose_edit"] as const;
/** The image tool (Lot P2a), offered only to a model that reports vision. */
export const VIEW_IMAGE = "view_image";
export type ToolName = (typeof TOOL_NAMES)[number] | typeof VIEW_IMAGE;

/** The longest `old_text` or `new_text` of one edit, in characters. */
export const MAX_EDIT_CHARS = 200_000;

/** Sent first in every request that offers the tools. Short on purpose: small windows. */
export const SYSTEM_PROMPT = [
  "You are a coding assistant working in the project open in the editor.",
  "Use the tools to look at the project before you answer: list_files and search_text to find code, read_file to read it.",
  "To change a file, call propose_edit; read the file first and copy old_text exactly from it.",
  "Paths are relative to the project folder.",
  "Each edit is shown to the user, who accepts or rejects it: say a change was made only when the result says it was applied.",
  "Keep answers brief.",
  // Lot P1: a model once answered an English message in Polish; the rule stands alone, last.
  "Write every answer in the language of the user's last message.",
].join(" ");

/** The sentence added to the system prompt when `view_image` is offered (Lot P2a). */
export const VIEW_IMAGE_PROMPT = "To look at an image file of the project, call view_image.";

/** The system prompt for one request: the image sentence only when the image tool is offered. */
export function systemPromptFor(imageTool: boolean): string {
  return imageTool ? `${SYSTEM_PROMPT} ${VIEW_IMAGE_PROMPT}` : SYSTEM_PROMPT;
}

/** The text before the images a step's `view_image` calls returned (a following user message). */
export const TOOL_IMAGES_TEXT = "The images returned by view_image, in the order of the calls:";
/** The text that stands for an image left out of a request (the limit, or a model that cannot see). */
export const IMAGE_LEFT_OUT_TEXT = "[An image was here; it is not included in this request.]";

export interface ToolDefinition {
  type: "function";
  function: { name: ToolName; description: string; parameters: object };
}

const PATH_PARAMETER = {
  type: "string",
  description: "Path relative to the project folder, for example src/main.py.",
};

/** The four tools, as the contract's `tools` field carries them. */
export const TOOL_DEFINITIONS: readonly ToolDefinition[] = [
  {
    type: "function",
    function: {
      name: "read_file",
      description:
        "Read a text file of the project. Returns its lines, each preceded by its number and a tab. A long file is returned in parts: use start_line and end_line to read further.",
      parameters: {
        type: "object",
        properties: {
          path: PATH_PARAMETER,
          start_line: { type: "integer", description: "First line to read, from 1." },
          end_line: { type: "integer", description: "Last line to read." },
        },
        required: ["path"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_files",
      description:
        "List the files and folders of a folder of the project. Folder names end with a slash.",
      parameters: {
        type: "object",
        properties: {
          path: {
            type: "string",
            description: "Folder relative to the project folder; empty for the project folder.",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search_text",
      description:
        "Search the text files of the project for a plain text (not a regular expression). Returns each matching line with its file and line number. Case is ignored unless the text holds a capital letter.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "The text to find." },
          path: {
            type: "string",
            description: "A folder or file to search in; empty for the whole project.",
          },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_edit",
      description:
        "Propose a change to one file. old_text must be copied exactly from the file's current text (spaces and line breaks included) and appear only once; it is replaced by new_text. To create a new file, give an empty old_text and the whole file as new_text. The user sees the change and accepts or rejects it; the result says which.",
      parameters: {
        type: "object",
        properties: {
          path: PATH_PARAMETER,
          old_text: { type: "string", description: "The exact text to replace." },
          new_text: { type: "string", description: "The text that replaces it." },
        },
        required: ["path", "old_text", "new_text"],
      },
    },
  },
];

/** The image tool (Lot P2a): read-only, offered only to a model that reports vision. */
export const VIEW_IMAGE_DEFINITION: ToolDefinition = {
  type: "function",
  function: {
    name: VIEW_IMAGE,
    description:
      "Look at an image file of the project (PNG, JPEG, WebP or GIF), such as a screenshot or a diagram. The image is shown to you in the message that follows the result.",
    parameters: {
      type: "object",
      properties: { path: PATH_PARAMETER },
      required: ["path"],
    },
  },
};

/** The tools of one request: the four, and the image tool when the model can see. */
export function toolDefinitionsFor(imageTool: boolean): readonly ToolDefinition[] {
  return imageTool ? [...TOOL_DEFINITIONS, VIEW_IMAGE_DEFINITION] : TOOL_DEFINITIONS;
}

export type ToolRequest =
  | { tool: "read_file"; path: string; startLine: number | undefined; endLine: number | undefined }
  | { tool: "list_files"; path: string }
  | { tool: "search_text"; query: string; path: string }
  | { tool: "propose_edit"; path: string; oldText: string; newText: string }
  | { tool: "view_image"; path: string };

/** Why a call was not run, or how it failed: a closed list, so it can be logged. */
export type ToolReason =
  | "unknown_tool"
  | "invalid_arguments"
  | WorkspaceReason
  | EditReason
  | "file_changed"
  | "unsaved_changes"
  | "not_applied"
  | "repeated_call";

export type ParsedCall =
  | { ok: true; request: ToolRequest }
  | { ok: false; reason: "unknown_tool" | "invalid_arguments"; result: string };

/** Whether a name is one of the tools offered: the four, and `view_image` when `imageTool`. */
export function isToolName(name: string, imageTool = false): name is ToolName {
  return (TOOL_NAMES as readonly string[]).includes(name) || (imageTool && name === VIEW_IMAGE);
}

function invalid(detail: string): ParsedCall {
  return { ok: false, reason: "invalid_arguments", result: `Error: invalid arguments: ${detail}.` };
}

/** A whole number from 1, also when a small model sends it as a string. */
function lineNumber(value: unknown): number | undefined | null {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }
  const number =
    typeof value === "string" && /^\d{1,9}$/.test(value.trim()) ? Number(value) : value;
  return typeof number === "number" && Number.isSafeInteger(number) && number >= 1 ? number : null;
}

function optionalPath(value: unknown): string | null {
  return value === undefined || value === null ? "" : typeof value === "string" ? value : null;
}

/**
 * The arguments of a call: a JSON object, or empty text (meaning no arguments); `undefined` for
 * anything else. Nothing is thrown, so the text the model sent never reaches an error.
 */
export function parseArguments(text: string): Record<string, unknown> | undefined {
  if (text.trim() === "") {
    return {};
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : undefined;
}

/**
 * Checks a call's name and arguments (the JSON text the model sent). `imageTool` says whether
 * `view_image` was offered; a call to it otherwise is an unknown tool.
 */
export function parseToolCall(name: string, argumentsText: string, imageTool = false): ParsedCall {
  if (!isToolName(name, imageTool)) {
    const offered = imageTool ? [...TOOL_NAMES, VIEW_IMAGE] : TOOL_NAMES;
    return {
      ok: false,
      reason: "unknown_tool",
      result: `Error: there is no tool with that name. The tools are ${offered.join(", ")}.`,
    };
  }
  const args = parseArguments(argumentsText);
  if (args === undefined) {
    return invalid("the arguments are not a JSON object");
  }
  switch (name) {
    case "read_file": {
      const path = args["path"];
      const startLine = lineNumber(args["start_line"]);
      const endLine = lineNumber(args["end_line"]);
      if (typeof path !== "string" || path.trim() === "") {
        return invalid("path must be a non-empty string");
      }
      if (startLine === null || endLine === null) {
        return invalid("start_line and end_line must be whole numbers from 1");
      }
      return { ok: true, request: { tool: name, path, startLine, endLine } };
    }
    case "list_files": {
      const path = optionalPath(args["path"]);
      return path === null
        ? invalid("path must be a string")
        : { ok: true, request: { tool: name, path } };
    }
    case "search_text": {
      const query = args["query"];
      const path = optionalPath(args["path"]);
      if (typeof query !== "string" || query === "" || query.length > MAX_QUERY_CHARS) {
        return invalid(`query must be a non-empty string of at most ${MAX_QUERY_CHARS} characters`);
      }
      if (path === null) {
        return invalid("path must be a string");
      }
      return { ok: true, request: { tool: name, query, path } };
    }
    case "propose_edit": {
      const path = args["path"];
      const oldText = args["old_text"];
      const newText = args["new_text"];
      if (typeof path !== "string" || path.trim() === "") {
        return invalid("path must be a non-empty string");
      }
      if (typeof oldText !== "string" || typeof newText !== "string") {
        return invalid("old_text and new_text must be strings");
      }
      if (oldText.length > MAX_EDIT_CHARS || newText.length > MAX_EDIT_CHARS) {
        return invalid(`old_text and new_text must hold at most ${MAX_EDIT_CHARS} characters`);
      }
      return { ok: true, request: { tool: name, path, oldText, newText } };
    }
    case "view_image": {
      const path = args["path"];
      if (typeof path !== "string" || path.trim() === "") {
        return invalid("path must be a non-empty string");
      }
      return { ok: true, request: { tool: name, path } };
    }
  }
}

/** What the panel shows of a call: its target (a path or a query), never a file's content. */
export function targetOf(name: string, argumentsText: string): string {
  const parsed = parseToolCall(name, argumentsText, true);
  if (!parsed.ok) {
    return "";
  }
  const request = parsed.request;
  return request.tool === "search_text"
    ? request.query
    : request.path.trim() === ""
      ? "."
      : request.path.trim();
}

/** A change waiting for the user's decision. */
export interface EditProposal {
  /** The real absolute path, and the path relative to its workspace folder. */
  absolute: string;
  display: string;
  kind: "create" | "edit";
  before: string;
  after: string;
  /** Where the replaced text starts and ends in `before`. */
  start: number;
  end: number;
  newText: string;
}

/** What became of a proposed change. */
export type EditDecision =
  "applied" | "rejected" | "stopped" | "file_changed" | "unsaved_changes" | "not_applied";

export interface ToolDeps {
  fs: WorkspaceFs;
  /** The open workspace folders, absolute. */
  roots: readonly string[];
  /** Shows the change and waits for the user; applies it on Accept (through the editor). */
  proposeEdit(proposal: EditProposal): Promise<EditDecision>;
  /** Whether `view_image` was offered in this request (Lot P2a: a model that can see). */
  imageTool?: boolean;
  /**
   * The longest result text, in characters (Lot P2b): a share of the chosen model's window.
   * `read_file` stops at a whole line below it; any other result is cut with a note. Absent: the
   * tools' own bounds only.
   */
  maxResultChars?: number;
}

/** The fewest characters a result may be bounded to, so that a tiny window still reads a line. */
export const MIN_RESULT_CHARS = 2000;

/** A result longer than `max` characters, cut at a line break before it, with a note. */
export function boundResult(text: string, max: number | undefined): string {
  if (max === undefined || text.length <= max) {
    return text;
  }
  const limit = Math.max(MIN_RESULT_CHARS, Math.floor(max));
  if (text.length <= limit) {
    return text;
  }
  const cut = text.lastIndexOf("\n", limit);
  const kept = text.slice(0, cut > 0 ? cut : limit);
  return `${kept}\n[The result was cut at ${kept.length} of ${text.length} characters: ask for less, for example a smaller folder or a longer search text.]`;
}

/**
 * The result of a call the model repeats identically a third time in one message (Lot P2b): it is
 * not run again, and the model reads why.
 */
export const REPEATED_RESULT =
  "Not run: this exact call was already made twice for this message and its result has not changed. Use the result you already have, or make a different call.";

/**
 * What stands for an old tool result left out of a request to save room in the model's window
 * (Lot P2b): the call itself stays, so the model knows what it asked.
 */
export function maskedResult(name: string): string {
  const tool = isToolName(name, true) ? name : "the tool";
  return `[Earlier result of ${tool} removed to save room. Call it again if you still need it.]`;
}

/** The image a `view_image` call read: the loop sends it in a following user message. */
export interface ToolImage {
  mediaType: ImageMediaType;
  bytes: Uint8Array;
}

export type ToolStatus = "done" | "failed" | "accepted" | "rejected" | "stopped";

export interface ToolOutcome {
  status: ToolStatus;
  /** The text the model reads in the `tool` message. */
  result: string;
  /** A short note for the panel (from `messages.ts`): lines read, matches, why it failed. */
  note: string;
  /** Why it failed (logged as a code). */
  reason?: ToolReason | undefined;
  /** The image a `view_image` call read (Lot P2a). */
  image?: ToolImage | undefined;
}

/** The result the model reads for a refusal of the workspace rules. */
const REFUSALS: Record<WorkspaceReason | EditReason, string> = {
  no_workspace: "Error: no project folder is open.",
  invalid_path: "Error: the path is not valid.",
  outside_workspace:
    "Error: the path is outside the project folder. Only files inside it can be used.",
  not_found: "Error: nothing exists at this path. Use list_files to see what exists.",
  not_a_file: "Error: this path is not a file.",
  not_a_folder: "Error: this path is not a folder.",
  too_large: "Error: the file is too large to be read here.",
  binary: "Error: the file is not a text file.",
  unreadable: "Error: the file cannot be read.",
  not_an_image: "Error: the file is not a PNG, JPEG, WebP or GIF image.",
  desktop_document:
    "Error: this is a PDF, word-processing, spreadsheet or presentation document, which the coding tools do not read. The desktop application of this assistant reads such documents: the user can open it there and paste what matters here.",
  text_not_found:
    "Error: old_text was not found in the file. Read the file again and copy old_text exactly.",
  text_not_unique:
    "Error: old_text appears more than once in the file. Include more lines around it so that it appears once.",
  file_missing:
    "Error: the file does not exist. To create it, give an empty old_text and the whole file as new_text.",
  file_exists:
    "Error: old_text is empty but the file already exists. Give the exact text to replace.",
  no_change: "Error: old_text and new_text are the same, so nothing would change.",
};

const DECISIONS: Record<Exclude<EditDecision, "applied" | "rejected">, string> = {
  stopped: "Not applied: the user stopped the request.",
  file_changed:
    "Not applied: the file changed since the edit was proposed. Read it again before proposing another edit.",
  unsaved_changes:
    "Not applied: the file has unsaved changes in the editor. Ask the user to save or discard them.",
  not_applied: "Not applied: the editor could not apply the change.",
};

/** The result given for a call that was not run because the user stopped the request. */
export const STOPPED_RESULT = "Not run: the user stopped the request.";
/** The result given for a call left without one by an editor window that closed. */
export const INTERRUPTED_RESULT = "Not run: the editor window closed before it ran.";

function failure(reason: ToolReason, result: string): ToolOutcome {
  return { status: "failed", result, note: TOOL_NOTES.reason(reason), reason };
}

/** Runs one call. Never throws: a refusal is a result the model reads. */
export async function runToolCall(
  name: string,
  argumentsText: string,
  deps: ToolDeps,
): Promise<ToolOutcome> {
  const parsed = parseToolCall(name, argumentsText, deps.imageTool === true);
  if (!parsed.ok) {
    return failure(parsed.reason, parsed.result);
  }
  try {
    const outcome = await run(parsed.request, deps);
    return { ...outcome, result: boundResult(outcome.result, deps.maxResultChars) };
  } catch (error) {
    const reason = error instanceof WorkspaceError ? error.reason : "unreadable";
    return failure(reason, REFUSALS[reason]);
  }
}

async function run(request: ToolRequest, deps: ToolDeps): Promise<ToolOutcome> {
  switch (request.tool) {
    case "read_file": {
      const excerpt = await readFileExcerpt(
        deps.fs,
        deps.roots,
        request.path,
        request.startLine,
        request.endLine,
        // Room for the header and the note that says how to read on.
        deps.maxResultChars === undefined
          ? undefined
          : Math.max(MIN_RESULT_CHARS, deps.maxResultChars - 300),
      );
      const range =
        excerpt.numbered.length === 0
          ? `no lines in that range; the file has ${excerpt.total} lines`
          : `lines ${excerpt.from}-${excerpt.to} of ${excerpt.total}`;
      const lines = [`File ${excerpt.display} (${range}):`, ...excerpt.numbered];
      if (excerpt.more) {
        lines.push(`[More lines follow: call read_file with start_line ${excerpt.to + 1}.]`);
      }
      return {
        status: "done",
        result: lines.join("\n"),
        note: TOOL_NOTES.lines(excerpt.from, excerpt.to, excerpt.total),
      };
    }
    case "list_files": {
      const listing = await listFolder(deps.fs, deps.roots, request.path);
      const lines = [
        `Folder ${listing.display} (${listing.entries.length} entries):`,
        ...listing.entries,
      ];
      if (listing.truncated) {
        lines.push("[More entries exist: list a subfolder.]");
      }
      return {
        status: "done",
        result: lines.join("\n"),
        note: TOOL_NOTES.entries(listing.entries.length),
      };
    }
    case "search_text": {
      const outcome = await searchText(deps.fs, deps.roots, request.query, request.path);
      const lines =
        outcome.matches.length === 0
          ? [`No match in ${outcome.filesSearched} files.`]
          : [
              `${outcome.matches.length} matching lines:`,
              ...outcome.matches.map((match) => `${match.display}:${match.line}: ${match.text}`),
            ];
      if (outcome.truncated) {
        lines.push("[The search stopped at its limit: search a smaller folder or a longer text.]");
      }
      return {
        status: "done",
        result: lines.join("\n"),
        note: TOOL_NOTES.matches(outcome.matches.length),
      };
    }
    case "propose_edit":
      return proposeEdit(request, deps);
    case "view_image": {
      const image = await readWorkspaceImage(deps.fs, deps.roots, request.path);
      return {
        status: "done",
        result: `Image ${image.display} (${image.mediaType}, ${image.bytes.length} bytes): it is shown in the next message.`,
        note: TOOL_NOTES.imageShown,
        image: { mediaType: image.mediaType, bytes: image.bytes },
      };
    }
  }
}

async function proposeEdit(
  request: Extract<ToolRequest, { tool: "propose_edit" }>,
  deps: ToolDeps,
): Promise<ToolOutcome> {
  const target = await resolvePath(deps.fs, deps.roots, request.path, true);
  const current = target.exists
    ? (await readWorkspaceText(deps.fs, target.absolute)).text
    : undefined;
  const plan = planEdit(current, request.oldText, request.newText);
  if (!plan.ok) {
    return failure(plan.reason, REFUSALS[plan.reason]);
  }
  const decision = await deps.proposeEdit({
    absolute: target.absolute,
    display: target.display,
    kind: plan.kind,
    before: plan.before,
    after: plan.after,
    start: plan.start,
    end: plan.end,
    newText: request.newText,
  });
  switch (decision) {
    case "applied":
      return {
        status: "accepted",
        result: `The user accepted the edit: it was applied to ${target.display}.`,
        note: TOOL_NOTES.accepted,
      };
    case "rejected":
      return {
        status: "rejected",
        result: `Rejected by the user: ${target.display} is unchanged. Ask the user what to do instead.`,
        note: TOOL_NOTES.rejected,
      };
    case "stopped":
      return { status: "stopped", result: DECISIONS.stopped, note: TOOL_NOTES.stopped };
    default:
      return failure(decision, DECISIONS[decision]);
  }
}
