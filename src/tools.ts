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
import { reviewOutcome, reviewResult, withLineEndsOf, type Review } from "./changes";
import {
  COMMAND_OUTPUT,
  COMMAND_OUTPUT_DEFINITION,
  REFUSED_RESULTS,
  RUN_COMMAND,
  RUN_COMMAND_DEFINITION,
  RUN_COMMAND_PROMPT,
  commandDescription,
  type CommandState,
} from "./commands";
import {
  UNCERTAIN_BELOW,
  type DesktopBridge,
  type DesktopPage,
  type DesktopReason,
  type DesktopText,
  type DesktopWorkbook,
} from "./desktop";
import { encodingName, unwritable, type TextEncoding } from "./encoding";
import { MAX_GLOB_CHARS } from "./globs";
import { DEFAULT_ANSWER_LANGUAGE, languageSentence } from "./language";
import { TABLE_NOTES, TOOL_NOTES, describeNotComputed } from "./messages";
import { MAX_CHECKPOINT_EDIT_CHARS, appliesAtOnce, pathRisk, type Mode } from "./modes";
import {
  PROBLEMS_SETTLE_MS,
  PROBLEMS_WAIT_MS,
  afterEditText,
  checkedIn,
  inWorkspace,
  isProblemFilter,
  isUnder,
  keeps,
  listingText,
  problemCounts,
  type ProblemFilter,
  type ProblemSource,
} from "./problems";
import { READ_WEB_PAGE, READ_WEB_PAGE_DEFINITION, READ_WEB_PAGE_PROMPT } from "./pages";
import {
  isSearchSite,
  SEARCH_WEB,
  SEARCH_WEB_DEFINITION,
  SEARCH_WEB_PROMPT,
  UNKNOWN_SITE_RESULT,
  type SearchSite,
} from "./search";
import {
  DELETED_COPY_RESULT,
  OPEN_REPOSITORY,
  OPEN_REPOSITORY_DEFINITION,
  REPOSITORY_READ_ONLY_RESULT,
  repositoryPath,
  repositoryRoot,
} from "./repositories";
import {
  ASK_USER,
  ASK_USER_DEFINITION,
  ASK_USER_PROMPT,
  parseQuestion,
  type Question,
  type QuestionAnswer,
} from "./questions";
import {
  SKILL_READ_ONLY_RESULT,
  USE_SKILL,
  USE_SKILL_PROMPT,
  skillPath,
  skillResult,
  unknownSkillResult,
  useSkillDefinition,
  type Skill,
} from "./skills";
import {
  MAX_SYMBOL_CHARS,
  findSymbol,
  outlineFile,
  symbolName,
  type LanguageService,
  type Outline,
  type SymbolReport,
  type Source,
} from "./navigation";
import {
  COMPUTE_TABLE,
  COMPUTE_TABLE_PROMPT,
  MAX_TABLE_QUESTION_CHARS,
  TABLE_EXTENSIONS,
  TOO_MANY_MISSES_RESULT,
  cardTable,
  computeTableDefinition,
  computedResult,
  isTableFile,
  notComputedResult,
  tableFailure,
  type ComputedTable,
  type TableReason,
  type TableReply,
  type TableRequest,
} from "./tables";
import {
  MAX_CONTEXT_LINES,
  MAX_QUERY_CHARS,
  WorkspaceError,
  decodeText,
  excerptOf,
  findFiles,
  folderName,
  isDesktopDocument,
  listFolder,
  planEdit,
  readFileExcerpt,
  readWorkspaceImage,
  readWorkspaceText,
  resolvePath,
  searchText,
  splitLines,
  type EditReason,
  type FileExcerpt,
  type FolderListing,
  type ImageMediaType,
  type SearchOptions,
  type SearchOutcome,
  type WorkspaceFs,
  type WorkspaceReason,
} from "./workspace";
import { escapeRegex } from "./patterns";

/**
 * The tools offered to every model that reports tool calling: the four of Lot P0b, then the three
 * that find one's way in a large project (Lot P2c, D-043).
 */
export const TOOL_NAMES = [
  "read_file",
  "list_files",
  "search_text",
  "propose_edit",
  "find_files",
  "outline",
  "find_symbol",
] as const;
/** The image tool (Lot P2a), offered only to a model that reports vision. */
export const VIEW_IMAGE = "view_image";
/**
 * Lot P4c (D-067): the editor's problems, read only, offered only when the editor gives them (the
 * adapter's `ProblemSource`; never in the bench or the tests unless played).
 */
export const LIST_PROBLEMS = "list_problems";
/**
 * `run_command` (Lot P5b, D-073) is offered only when the editor's terminal can run commands, and
 * never in the mode `plan`. `compute_table` (Lot P6c, D-082) is offered only when the desktop
 * application is open and computes; it reads only, so in every mode. `open_repository` (Lot P7b,
 * D-085) is offered where commands can run; it changes nothing of the project, so in every mode.
 */
export type ToolName =
  | (typeof TOOL_NAMES)[number]
  | typeof VIEW_IMAGE
  | typeof LIST_PROBLEMS
  | typeof RUN_COMMAND
  | typeof COMPUTE_TABLE
  | typeof OPEN_REPOSITORY
  // Lot P7g: offered once a command of the conversation runs, or ran, in the background.
  | typeof COMMAND_OUTPUT
  // Lot P7f: offered where the editor changes files for the panel, never in Plan.
  | FileToolName
  // Lot P8b: offered when at least one skill is, in every mode.
  | typeof USE_SKILL
  // Lot P8f: a question with choices, in every mode, whatever the role.
  | typeof ASK_USER
  // Lot P7d: a web page read by the desktop application, in every mode, when it reads pages.
  | typeof READ_WEB_PAGE
  // Lot P7k: a search inside a known site, through the same reader, with the panel's option.
  | typeof SEARCH_WEB;

/**
 * Lot P7f (D-093): delete a file, move a file, rename a name in every file. Offered only where the
 * editor applies them (the adapter's `applyFiles`), never in Plan; each is undone as an edit is.
 */
export const DELETE_FILE = "delete_file";
export const MOVE_FILE = "move_file";
export const RENAME_SYMBOL = "rename_symbol";
export const FILE_TOOLS = [DELETE_FILE, MOVE_FILE, RENAME_SYMBOL] as const;
export type FileToolName = (typeof FILE_TOOLS)[number];

export function isFileTool(name: string): name is FileToolName {
  return (FILE_TOOLS as readonly string[]).includes(name);
}

/**
 * Lot P7f: the most bytes of a file that is deleted or moved (read once, for its digest and, when
 * it is text of at most `MAX_CHECKPOINT_EDIT_CHARS` characters, for its undo).
 */
export const MAX_FILE_OPERATION_BYTES = 64 * 1024 * 1024;
/**
 * Lot P7f: the most files one rename may change (its names are bounded as `find_symbol`'s, by
 * `navigation.MAX_SYMBOL_CHARS`).
 */
export const MAX_RENAMED_FILES = 500;

/** Which of the tools offered only sometimes a request offers (Lot P2a, Lot P4c). */
export interface OptionalTools {
  imageTool?: boolean;
  problemsTool?: boolean;
}

/** The longest `old_text` or `new_text` of one edit, in characters. */
export const MAX_EDIT_CHARS = 200_000;

const PROMPT_START = [
  "You are a coding assistant working in the project open in the editor.",
  // Lot P2c: find before reading; a long file is read by its outline, then by range.
  "Look at the project before you answer: find_files finds files by name, search_text finds text, find_symbol finds where a name is defined and used, list_files lists a folder.",
  "For a long file, call outline first, then read_file with start_line and end_line.",
];
const PROMPT_EDIT = [
  "To change a file, call propose_edit; read the file first and copy old_text exactly from it.",
  "Paths are relative to the project folder.",
];
/**
 * The end of every prompt: brevity, then the answer's language, which stands alone, last (Lot P1: a
 * model once answered an English message in Polish). Lot P3 (D-061): the language is named (the
 * desktop application's, else English, `language.ts`); a rule that named none let a role's French
 * instructions make every answer French (D-060 (5)).
 */
function promptEnd(language: string): string[] {
  return ["Keep answers brief.", languageSentence(language)];
}

const PROMPT_MANUAL = [
  ...PROMPT_START,
  ...PROMPT_EDIT,
  "Each edit is shown to the user, who accepts or rejects it: say a change was made only when the result says it was applied.",
];
const PROMPT_AT_ONCE = [
  ...PROMPT_START,
  ...PROMPT_EDIT,
  "Edits are applied at once, except risky ones, which the user accepts or rejects: say a change was made only when the result says it was applied.",
];
const PROMPT_PLAN = [
  ...PROMPT_START,
  "Do not change any file: there is no edit tool in this mode. Paths are relative to the project folder.",
  "Explore what the task needs, then present a numbered plan: each file to change and what changes in it. The user then chooses how to carry it out.",
];

/**
 * Sent first in every request that offers the tools, with answers in English. Short on purpose:
 * small windows.
 */
export const SYSTEM_PROMPT = [...PROMPT_MANUAL, ...promptEnd(DEFAULT_ANSWER_LANGUAGE)].join(" ");

/**
 * Lot P2t: the system prompt of the modes that apply edits at once (`edit`, `auto`): only the
 * sentence on what becomes of an edit differs from the manual one.
 */
export const SYSTEM_PROMPT_AT_ONCE = [
  ...PROMPT_AT_ONCE,
  ...promptEnd(DEFAULT_ANSWER_LANGUAGE),
].join(" ");

/**
 * Lot P2t: the system prompt of the mode `plan`: no edit tool, and a plan at the end instead of
 * changes.
 */
export const SYSTEM_PROMPT_PLAN = [...PROMPT_PLAN, ...promptEnd(DEFAULT_ANSWER_LANGUAGE)].join(" ");

/** Lot P7f: the sentence added to the system prompt when the file tools are offered. */
export const FILE_TOOLS_PROMPT = "To delete or move a file, call delete_file or move_file.";
/**
 * Lot P7f (D-093): the sentence added when `rename_symbol` is offered too. It is not, by default
 * (the owner's choice of 17 December 2026 after the measure: `session.OFFER_RENAME`).
 */
export const RENAME_SYMBOL_PROMPT =
  "To rename a function, class or variable in every file, call rename_symbol.";

/** The sentence added to the system prompt when `view_image` is offered (Lot P2a). */
export const VIEW_IMAGE_PROMPT = "To look at an image file of the project, call view_image.";

/** Lot P4c: the sentence added to the system prompt when `list_problems` is offered. */
export const LIST_PROBLEMS_PROMPT =
  "An edit's result lists the errors the editor then reports in its file: fix them before you finish. The editor checks only the files it has open: when you change a name or a signature, search its uses with search_text and update them; list_problems shows the errors and warnings of the open files.";
/** Lot P4c: the same sentence in Plan, which edits nothing. */
export const LIST_PROBLEMS_PROMPT_PLAN =
  "list_problems shows the errors and warnings the editor reports in the files it has open; it does not check the others.";

/**
 * The system prompt for one request: the mode's (Lot P2t), with the image sentence only when the
 * image tool is offered, answering in `language` (Lot P3; English by default, `SYSTEM_PROMPT`),
 * the problems' sentence only when `list_problems` is offered (Lot P4c), the commands' only when
 * `run_command` is (Lot P5b), and the calculations' only when `compute_table` is (Lot P6c).
 */
export function systemPromptFor(
  imageTool: boolean,
  mode: Mode = "manual",
  language: string = DEFAULT_ANSWER_LANGUAGE,
  problemsTool = false,
  commandsTool = false,
  tablesTool = false,
  filesTool = false,
  renameTool = false,
  skillsTool = false,
  questionsTool = false,
  webTool = false,
  searchTool = false,
): string {
  const start =
    mode === "plan" ? PROMPT_PLAN : appliesAtOnce(mode) ? PROMPT_AT_ONCE : PROMPT_MANUAL;
  return [
    ...start,
    ...promptEnd(language),
    ...(imageTool ? [VIEW_IMAGE_PROMPT] : []),
    ...(problemsTool ? [mode === "plan" ? LIST_PROBLEMS_PROMPT_PLAN : LIST_PROBLEMS_PROMPT] : []),
    // Lot P5b: no command runs in Plan, so nothing is said of them there.
    ...(commandsTool && mode !== "plan" ? [RUN_COMMAND_PROMPT] : []),
    ...(tablesTool ? [COMPUTE_TABLE_PROMPT] : []),
    // Lot P7f: no file changes in Plan either.
    ...(filesTool && mode !== "plan" ? [FILE_TOOLS_PROMPT] : []),
    ...(filesTool && renameTool && mode !== "plan" ? [RENAME_SYMBOL_PROMPT] : []),
    // Lot P8b: a method is read in every mode, Plan included.
    ...(skillsTool ? [USE_SKILL_PROMPT] : []),
    // Lot P8f: a question in every mode, Plan included.
    ...(questionsTool ? [ASK_USER_PROMPT] : []),
    // Lot P7d: a page is read in every mode, Plan included.
    ...(webTool ? [READ_WEB_PAGE_PROMPT] : []),
    // Lot P7k: a search in every mode too.
    ...(searchTool ? [SEARCH_WEB_PROMPT] : []),
  ].join(" ");
}

/**
 * Lot P9a (D-128): what the model is told of a window of several folders (each one's name and
 * place, in the window's order, and how a short path is read); nothing for a window of one folder.
 */
export function foldersPrompt(roots: readonly string[]): string {
  const second = roots[1];
  if (second === undefined) {
    return "";
  }
  const list = roots.map((root) => `${folderName(root)} (${root})`).join(", ");
  return [
    `The project has ${roots.length} folders, in this order: ${list}.`,
    "A short path is looked for in each folder; when it exists in more than one, start it with the folder's name, for example",
    `${folderName(second)}/src/main.py.`,
    "A new file goes to the first folder unless its path starts with a folder's name.",
    "The project folder itself means the first folder; list another folder by its name.",
  ].join(" ");
}

/**
 * Lot P2t: the message the panel sends when the user chooses how to carry out a plan (a new
 * request of the user's, visible as such). Lot P3 (D-061): it no longer names a language, since the
 * system prompt names the answers' language; "the language of my first message" would have asked
 * for another language than the one set.
 */
export const CARRY_OUT_PLAN_TEXT = "Carry out the plan you presented.";

/**
 * Lot P2t: added to an applied edit's result once the user undid it, so the model's next request
 * does not take the change as made.
 */
export const UNDONE_RESULT = "The user then undid this edit: the file is back as it was before it.";

/** Lot P2t: the result of a `propose_edit` a model calls in the mode `plan` anyway. */
export const PLAN_MODE_RESULT =
  "Not available: no file can be changed in this mode. Present the plan instead; the user then chooses how to carry it out.";

/** Lot P3: the result of a call to a tool the conversation's role does not allow. */
export const ROLE_TOOL_RESULT =
  "Not available: this tool is not part of the role chosen for this conversation. Use the tools offered.";

/**
 * The message the Continue button sends after an answer stopped at the step limit (Lot P2d): the
 * conversation already holds the calls made, so the model carries on from there.
 */
export const CONTINUE_TEXT =
  "Continue the task from where you stopped, without repeating the calls already made.";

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
        "Read a text file of the project. Returns its lines, each preceded by its number and a tab. A long file is returned in parts: use start_line and end_line to read further. It also reads PDF, word-processing, presentation and spreadsheet files, from what the desktop application of this assistant made of them.",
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
        "Search the text files of the project. Returns each matching line with its file and line number, 50 per page. Case is ignored unless the query holds a capital letter. Files ignored by .gitignore are skipped.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "The text to find: plain text unless regex is true.",
          },
          path: {
            type: "string",
            description: "A folder or file to search in; empty for the whole project.",
          },
          regex: {
            type: "boolean",
            description:
              "Treat query as a regular expression (no look-around, no back-references).",
          },
          files_only: {
            type: "boolean",
            description: "List only the matching files, each with its number of matching lines.",
          },
          context: {
            type: "integer",
            description: "Lines to show before and after each match, up to 5.",
          },
          file_pattern: {
            type: "string",
            description: "Search only the files whose path matches this glob, for example *.py.",
          },
          page: { type: "integer", description: "The page of results, from 1." },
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
        "Propose a change to one file. old_text must be copied exactly from the file's current text (spaces and line breaks included) and appear only once; it is replaced by new_text. old_text and new_text hold only the few lines around the change, never the whole file: a call that is too long is not run. To create a new file, give an empty old_text and the whole file as new_text; write a long new file in parts. The user sees the change and accepts or rejects it; the result says which.",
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
  {
    type: "function",
    function: {
      name: "find_files",
      description:
        "Find the files whose path matches a glob pattern, such as *.py, src/**/*.ts or test_*. A pattern without a slash matches file names in every folder. Files ignored by .gitignore are skipped. Returns at most 100 paths.",
      parameters: {
        type: "object",
        properties: {
          pattern: { type: "string", description: "The glob pattern." },
          path: {
            type: "string",
            description: "A folder to search in; empty for the whole project.",
          },
        },
        required: ["pattern"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "outline",
      description:
        "List the functions, classes and other definitions of a file with their line ranges, without reading the file. Use it before reading a long file, then read only the part you need with read_file.",
      parameters: {
        type: "object",
        properties: { path: PATH_PARAMETER },
        required: ["path"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "find_symbol",
      description:
        "Find where a function, class, type or other name is defined, with its file and line range; with references true, also the lines that use it.",
      parameters: {
        type: "object",
        properties: {
          name: {
            type: "string",
            description: "The name, for example parse_config or UserService.",
          },
          references: { type: "boolean", description: "Also list the lines that use the name." },
        },
        required: ["name"],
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

/** Lot P4c: the editor's problems, read only, offered only when the editor gives them. */
export const LIST_PROBLEMS_DEFINITION: ToolDefinition = {
  type: "function",
  function: {
    name: LIST_PROBLEMS,
    description:
      "List the problems the editor reports (errors, warnings) for a file, a folder or the whole project, errors first, each with its file, line and column. The editor checks only the files it has open: a file that is not open shows nothing, whatever it holds.",
    parameters: {
      type: "object",
      properties: {
        path: {
          type: "string",
          description:
            "A file or folder relative to the project folder; empty for the whole project.",
        },
        severity: {
          type: "string",
          enum: ["error", "warning", "all"],
          description:
            "error for errors only, warning for errors and warnings (the default), all to add information and hints.",
        },
      },
    },
  },
};

/**
 * Lot P7f (D-093): the three file tools, as the model reads them in Manual. `delete_file` always
 * waits for the user; the other two say what becomes of them in the modes that act at once
 * (`fileToolDefinitions`).
 */
const FILE_TOOL_DECIDED_BY_USER = "The user accepts or rejects it; the result says which.";
const FILE_TOOL_AT_ONCE =
  "It is done at once, or shown to the user first when it is risky; the result says which.";

export const DELETE_FILE_DEFINITION: ToolDefinition = {
  type: "function",
  function: {
    name: DELETE_FILE,
    description:
      "Delete one file of the project, never a folder. Search first that nothing still uses it. The user is always asked first; the result says whether it was deleted.",
    parameters: {
      type: "object",
      properties: { path: PATH_PARAMETER },
      required: ["path"],
    },
  },
};

export const MOVE_FILE_DEFINITION: ToolDefinition = {
  type: "function",
  function: {
    name: MOVE_FILE,
    description: `Move or rename one file of the project, never a folder. The new path must not exist; its folders are created. Other files that refer to the old path are not changed: search for it and update them with propose_edit. ${FILE_TOOL_DECIDED_BY_USER}`,
    parameters: {
      type: "object",
      properties: {
        path: PATH_PARAMETER,
        to: {
          type: "string",
          description: "The new path, relative to the project folder, for example src/lib/util.py.",
        },
      },
      required: ["path", "to"],
    },
  },
};

export const RENAME_SYMBOL_DEFINITION: ToolDefinition = {
  type: "function",
  function: {
    name: RENAME_SYMBOL,
    description: `Rename a function, class, variable or other name everywhere it is used, in one change across every file, through the editor's language service. Give a file and a line where the name appears. ${FILE_TOOL_DECIDED_BY_USER}`,
    parameters: {
      type: "object",
      properties: {
        path: PATH_PARAMETER,
        line: { type: "integer", description: "A line of that file where the name appears." },
        name: { type: "string", description: "The name as it is now." },
        new_name: { type: "string", description: "The new name." },
      },
      required: ["path", "line", "name", "new_name"],
    },
  },
};

/** Lot P7f: the file tools of a mode (none in Plan); `rename_symbol` only when `rename`. */
function fileToolDefinitions(mode: Mode, rename: boolean): ToolDefinition[] {
  if (mode === "plan") {
    return [];
  }
  const told = (tool: ToolDefinition): ToolDefinition =>
    appliesAtOnce(mode)
      ? {
          type: "function",
          function: {
            ...tool.function,
            description: tool.function.description.replace(
              FILE_TOOL_DECIDED_BY_USER,
              FILE_TOOL_AT_ONCE,
            ),
          },
        }
      : tool;
  return [
    DELETE_FILE_DEFINITION,
    told(MOVE_FILE_DEFINITION),
    ...(rename ? [told(RENAME_SYMBOL_DEFINITION)] : []),
  ];
}

/** The last sentence of `propose_edit`'s description, in the manual mode and in the others. */
const EDIT_DECIDED_BY_USER =
  "The user sees the change and accepts or rejects it; the result says which.";
const EDIT_APPLIED_AT_ONCE =
  "The change is applied at once, or shown to the user first when it is risky; the result says which.";

/** Lot P2t: the tools of the modes that apply edits at once, `propose_edit` told so. */
const TOOL_DEFINITIONS_AT_ONCE: readonly ToolDefinition[] = TOOL_DEFINITIONS.map((tool) =>
  tool.function.name === "propose_edit"
    ? {
        type: "function",
        function: {
          ...tool.function,
          description: tool.function.description.replace(
            EDIT_DECIDED_BY_USER,
            EDIT_APPLIED_AT_ONCE,
          ),
        },
      }
    : tool,
);

/** Lot P2t: the tools of the mode `plan`: every one but `propose_edit`. */
const TOOL_DEFINITIONS_PLAN: readonly ToolDefinition[] = TOOL_DEFINITIONS.filter(
  (tool) => tool.function.name !== "propose_edit",
);

/**
 * The tools of one request: the mode's (Lot P2t; the manual mode's are `TOOL_DEFINITIONS`), the
 * image tool when the model can see, and `list_problems` when the editor gives its problems (Lot
 * P4c; read only, so in Plan too). Lot P5b: `commands` is given when the editor's terminal can run
 * commands; it holds the user's listed commands, which the tool's text names in Auto. Never in Plan.
 * Lot P6a: `powershell` when that terminal is Windows PowerShell, which the tool's text then says.
 * Lot P6c: `tableLanguage`, the language a calculation is asked in, when the desktop application
 * computes; `compute_table` is then offered, and its text names that language. Lot P7b:
 * `repositories` when the window can copy a repository; `open_repository` is then offered.
 * Lot P7g: `background` when a command of the conversation went to the background in this window;
 * `command_output` is then offered, in every mode (it only reads what the command wrote).
 */
export function toolDefinitionsFor(
  imageTool: boolean,
  mode: Mode = "manual",
  problemsTool = false,
  commands?: readonly string[],
  powershell = false,
  tableLanguage?: string,
  repositories = false,
  background = false,
  files = false,
  rename = false,
  skills: readonly Skill[] = [],
  questions = false,
  web = false,
  search = false,
): readonly ToolDefinition[] {
  const commandsTool = commands !== undefined && mode !== "plan";
  const filesTool = files && mode !== "plan";
  const tools =
    mode === "plan"
      ? TOOL_DEFINITIONS_PLAN
      : appliesAtOnce(mode)
        ? TOOL_DEFINITIONS_AT_ONCE
        : TOOL_DEFINITIONS;
  if (
    !imageTool &&
    !problemsTool &&
    !commandsTool &&
    tableLanguage === undefined &&
    !repositories &&
    !background &&
    !filesTool &&
    skills.length === 0 &&
    !questions &&
    !web &&
    !search
  ) {
    return tools;
  }
  return [
    ...tools,
    // Lot P7f: right after the edit tools' list, before the tools offered only sometimes.
    ...(filesTool ? fileToolDefinitions(mode, rename) : []),
    ...(imageTool ? [VIEW_IMAGE_DEFINITION] : []),
    ...(problemsTool ? [LIST_PROBLEMS_DEFINITION] : []),
    ...(commandsTool ? [runCommandDefinition(mode === "auto" ? commands : [], powershell)] : []),
    ...(tableLanguage === undefined ? [] : [computeTableDefinition(tableLanguage)]),
    ...(repositories ? [OPEN_REPOSITORY_DEFINITION] : []),
    ...(background ? [COMMAND_OUTPUT_DEFINITION as unknown as ToolDefinition] : []),
    // Lot P8b (D-094): last, so that the fixed tools keep their place in every request.
    ...(skills.length > 0 ? [useSkillDefinition(skills) as ToolDefinition] : []),
    // Lot P8f (D-100): after every other, so that the fixed tools keep their place.
    ...(questions ? [ASK_USER_DEFINITION as unknown as ToolDefinition] : []),
    // Lot P7d: the last, so that every other tool keeps its place.
    ...(web ? [READ_WEB_PAGE_DEFINITION as unknown as ToolDefinition] : []),
    // Lot P7k: after the page, so that every other tool keeps its place.
    ...(search ? [SEARCH_WEB_DEFINITION as unknown as ToolDefinition] : []),
  ];
}

/** Lot P5b: `run_command` as the model reads it, with the commands that run without a question. */
function runCommandDefinition(listed: readonly string[], powershell: boolean): ToolDefinition {
  const description = commandDescription(listed, powershell);
  return { type: "function", function: { ...RUN_COMMAND_DEFINITION.function, description } };
}

export type ToolRequest =
  | { tool: "read_file"; path: string; startLine: number | undefined; endLine: number | undefined }
  | { tool: "list_files"; path: string }
  | { tool: "search_text"; query: string; path: string; options?: SearchOptions }
  | { tool: "propose_edit"; path: string; oldText: string; newText: string }
  | { tool: "find_files"; pattern: string; path: string }
  | { tool: "outline"; path: string }
  | { tool: "find_symbol"; name: string; references: boolean }
  | { tool: "view_image"; path: string }
  | { tool: "list_problems"; path: string; filter: ProblemFilter }
  | { tool: "run_command"; command: string; background?: true }
  | { tool: "compute_table"; path: string; question: string; sheet: string | undefined }
  | { tool: "open_repository"; url: string }
  | { tool: "command_output"; number: number }
  | { tool: "delete_file"; path: string }
  | { tool: "move_file"; path: string; to: string }
  | { tool: "rename_symbol"; path: string; line: number; name: string; newName: string }
  | { tool: "use_skill"; name: string }
  | { tool: "ask_user"; question: Question }
  | { tool: "read_web_page"; url: string; part: number }
  | { tool: "search_web"; query: string; site: SearchSite };

/** Why a call was not run, or how it failed: a closed list, so it can be logged. */
export type ToolReason =
  | "unknown_tool"
  | "invalid_arguments"
  | WorkspaceReason
  | EditReason
  | "file_changed"
  | "unsaved_changes"
  | "not_applied"
  | "repeated_call"
  | "too_many_calls"
  | "plan_mode"
  // Lot M3 (D-139): a file a step of the mission's "fails before, passes after" refuses.
  | "tests_only"
  | "tests_locked"
  // Lot P3: a tool the conversation's role does not allow.
  | "role_tool"
  // Lot P2w: a call whose arguments are out of proportion with the window, not run.
  | "call_too_large"
  // Lot P5b: a command the rules never run, and a terminal that cannot run one.
  | "command_refused"
  | "no_terminal"
  // Lot P6c: a calculation the desktop application's engine did not do.
  | "not_computed"
  // Lot P7f: a file the agent may not delete, a move onto a path that exists, a name the language
  // service cannot change, or no service at all, a name not on the line given.
  | "protected_file"
  | "target_exists"
  | "no_rename"
  | "name_not_found"
  // Lot P7d: a web page the desktop application did not read.
  | "not_read"
  // Lot P7j (D-115): a tool of another program that gave no result.
  | "program_failed"
  | TableReason
  // Lot P2e: a document the desktop application did not give.
  | DesktopReason;

export type ParsedCall =
  | { ok: true; request: ToolRequest }
  | { ok: false; reason: "unknown_tool" | "invalid_arguments"; result: string };

/**
 * Whether a name is one of the tools offered: the seven, `view_image` when `imageTool`, and
 * `list_problems` when `problemsTool` (Lot P4c), `run_command` when `commandsTool` (Lot P5b),
 * `compute_table` when `tablesTool` (Lot P6c), `open_repository` when `repositoriesTool` (Lot P7b).
 */
export function isToolName(
  name: string,
  imageTool = false,
  problemsTool = false,
  commandsTool = false,
  tablesTool = false,
  repositoriesTool = false,
  backgroundTool = false,
  filesTool = false,
  renameTool = false,
  skillsTool = false,
  questionsTool = false,
  webTool = false,
  searchTool = false,
): name is ToolName {
  return (
    (searchTool && name === SEARCH_WEB) ||
    (webTool && name === READ_WEB_PAGE) ||
    (questionsTool && name === ASK_USER) ||
    (skillsTool && name === USE_SKILL) ||
    (TOOL_NAMES as readonly string[]).includes(name) ||
    (imageTool && name === VIEW_IMAGE) ||
    (problemsTool && name === LIST_PROBLEMS) ||
    (commandsTool && name === RUN_COMMAND) ||
    (tablesTool && name === COMPUTE_TABLE) ||
    (repositoriesTool && name === OPEN_REPOSITORY) ||
    (backgroundTool && name === COMMAND_OUTPUT) ||
    (filesTool && isFileTool(name) && (renameTool || name !== RENAME_SYMBOL))
  );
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

/** An optional yes-or-no, also when a small model sends it as text; `null` when it is neither. */
function optionalFlag(value: unknown): boolean | undefined | null {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }
  if (typeof value === "boolean") {
    return value;
  }
  return value === "true" ? true : value === "false" ? false : null;
}

/** The highest page of `search_text` a call may ask for. */
export const MAX_SEARCH_PAGE = 100;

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
export function parseToolCall(
  name: string,
  argumentsText: string,
  imageTool = false,
  problemsTool = false,
  commandsTool = false,
  tablesTool = false,
  repositoriesTool = false,
  backgroundTool = false,
  filesTool = false,
  renameTool = false,
  skillsTool = false,
  questionsTool = false,
  webTool = false,
  searchTool = false,
): ParsedCall {
  if (
    !isToolName(
      name,
      imageTool,
      problemsTool,
      commandsTool,
      tablesTool,
      repositoriesTool,
      backgroundTool,
      filesTool,
      renameTool,
      skillsTool,
      questionsTool,
      webTool,
      searchTool,
    )
  ) {
    const offered = [
      ...TOOL_NAMES,
      ...(filesTool ? FILE_TOOLS.filter((tool) => renameTool || tool !== RENAME_SYMBOL) : []),
      ...(imageTool ? [VIEW_IMAGE] : []),
      ...(problemsTool ? [LIST_PROBLEMS] : []),
      ...(commandsTool ? [RUN_COMMAND] : []),
      ...(tablesTool ? [COMPUTE_TABLE] : []),
      ...(repositoriesTool ? [OPEN_REPOSITORY] : []),
      ...(backgroundTool ? [COMMAND_OUTPUT] : []),
      ...(skillsTool ? [USE_SKILL] : []),
      ...(questionsTool ? [ASK_USER] : []),
      ...(webTool ? [READ_WEB_PAGE] : []),
      ...(searchTool ? [SEARCH_WEB] : []),
    ];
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
      const regex = optionalFlag(args["regex"]);
      const filesOnly = optionalFlag(args["files_only"]);
      if (regex === null || filesOnly === null) {
        return invalid("regex and files_only must be true or false");
      }
      const context =
        args["context"] === 0 || args["context"] === "0" ? 0 : lineNumber(args["context"]);
      if (context === null || (context !== undefined && context > MAX_CONTEXT_LINES)) {
        return invalid(`context must be a whole number from 0 to ${MAX_CONTEXT_LINES}`);
      }
      const page = lineNumber(args["page"]);
      if (page === null || (page !== undefined && page > MAX_SEARCH_PAGE)) {
        return invalid(`page must be a whole number from 1 to ${MAX_SEARCH_PAGE}`);
      }
      const filePattern = optionalPath(args["file_pattern"]);
      if (filePattern === null || filePattern.length > MAX_GLOB_CHARS) {
        return invalid(`file_pattern must be a string of at most ${MAX_GLOB_CHARS} characters`);
      }
      const options: SearchOptions = {};
      if (regex !== undefined) {
        options.regex = regex;
      }
      if (filesOnly !== undefined) {
        options.filesOnly = filesOnly;
      }
      if (context !== undefined) {
        options.context = context;
      }
      if (filePattern.trim() !== "") {
        options.filePattern = filePattern;
      }
      if (page !== undefined) {
        options.page = page;
      }
      return Object.keys(options).length === 0
        ? { ok: true, request: { tool: name, query, path } }
        : { ok: true, request: { tool: name, query, path, options } };
    }
    case "find_files": {
      const pattern = args["pattern"];
      const path = optionalPath(args["path"]);
      if (typeof pattern !== "string" || pattern.trim() === "" || pattern.length > MAX_GLOB_CHARS) {
        return invalid(
          `pattern must be a non-empty string of at most ${MAX_GLOB_CHARS} characters`,
        );
      }
      if (path === null) {
        return invalid("path must be a string");
      }
      return { ok: true, request: { tool: name, pattern, path } };
    }
    case "outline": {
      const path = args["path"];
      if (typeof path !== "string" || path.trim() === "") {
        return invalid("path must be a non-empty string");
      }
      return { ok: true, request: { tool: name, path } };
    }
    case "find_symbol": {
      const symbol = args["name"];
      const references = optionalFlag(args["references"]);
      if (
        typeof symbol !== "string" ||
        symbolName(symbol) === "" ||
        symbol.length > MAX_SYMBOL_CHARS
      ) {
        return invalid(`name must be a non-empty string of at most ${MAX_SYMBOL_CHARS} characters`);
      }
      if (references === null) {
        return invalid("references must be true or false");
      }
      return { ok: true, request: { tool: name, name: symbol, references: references === true } };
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
    case "list_problems": {
      const path = optionalPath(args["path"]);
      const severity = args["severity"];
      if (path === null) {
        return invalid("path must be a string");
      }
      if (
        severity !== undefined &&
        severity !== null &&
        severity !== "" &&
        !isProblemFilter(severity)
      ) {
        return invalid("severity must be error, warning or all");
      }
      return {
        ok: true,
        request: { tool: name, path, filter: isProblemFilter(severity) ? severity : "warning" },
      };
    }
    case "run_command": {
      const command = args["command"];
      if (typeof command !== "string") {
        return invalid("command must be a text");
      }
      // Lot P7g: the model may ask for the background; the card says so.
      const background = optionalFlag(args["background"]);
      if (background === null) {
        return invalid("background must be true or false");
      }
      // One text from here on: the one judged, shown on the card and given to the terminal.
      return {
        ok: true,
        request: {
          tool: name,
          command: command.trim(),
          ...(background === true ? { background: true as const } : {}),
        },
      };
    }
    case "command_output": {
      const number = lineNumber(args["number"]);
      if (number === undefined || number === null) {
        return invalid("number must be the command's number, a whole number from 1");
      }
      return { ok: true, request: { tool: name, number } };
    }
    case "delete_file": {
      const path = args["path"];
      if (typeof path !== "string" || path.trim() === "") {
        return invalid("path must be a non-empty string");
      }
      return { ok: true, request: { tool: name, path } };
    }
    case "move_file": {
      const path = args["path"];
      const to = args["to"];
      if (typeof path !== "string" || path.trim() === "") {
        return invalid("path must be a non-empty string");
      }
      if (typeof to !== "string" || to.trim() === "") {
        return invalid("to must be a non-empty string");
      }
      return { ok: true, request: { tool: name, path, to } };
    }
    case "rename_symbol": {
      const path = args["path"];
      const line = lineNumber(args["line"]);
      const symbol = args["name"];
      const newName = args["new_name"];
      if (typeof path !== "string" || path.trim() === "") {
        return invalid("path must be a non-empty string");
      }
      if (line === undefined || line === null) {
        return invalid("line must be a whole number from 1");
      }
      for (const [field, value] of [
        ["name", symbol],
        ["new_name", newName],
      ] as const) {
        if (
          typeof value !== "string" ||
          value.trim() === "" ||
          value.trim().length > MAX_SYMBOL_CHARS ||
          /\s/.test(value.trim())
        ) {
          return invalid(`${field} must be one name, without spaces`);
        }
      }
      return {
        ok: true,
        request: {
          tool: name,
          path,
          line,
          name: (symbol as string).trim(),
          newName: (newName as string).trim(),
        },
      };
    }
    case "compute_table": {
      const path = args["path"];
      const question = args["question"];
      const sheet = optionalPath(args["sheet"]);
      if (typeof path !== "string" || path.trim() === "") {
        return invalid("path must be a non-empty string");
      }
      if (!isTableFile(path.trim())) {
        return invalid(
          `path must be a spreadsheet or CSV file (${TABLE_EXTENSIONS.map((ending) => `.${ending}`).join(", ")})`,
        );
      }
      if (
        typeof question !== "string" ||
        question.trim() === "" ||
        question.length > MAX_TABLE_QUESTION_CHARS
      ) {
        return invalid(
          `question must be a non-empty string of at most ${MAX_TABLE_QUESTION_CHARS} characters`,
        );
      }
      if (sheet === null) {
        return invalid("sheet must be a string");
      }
      return {
        ok: true,
        request: {
          tool: name,
          path,
          question: question.trim(),
          sheet: sheet.trim() === "" ? undefined : sheet.trim(),
        },
      };
    }
    case "open_repository": {
      const url = args["url"];
      if (typeof url !== "string" || url.trim() === "") {
        return invalid("url must be a non-empty string");
      }
      return { ok: true, request: { tool: name, url: url.trim() } };
    }
    case "read_web_page": {
      const url = args["url"];
      const part = lineNumber(args["part"]);
      if (typeof url !== "string" || url.trim() === "") {
        return invalid("url must be a non-empty string");
      }
      if (part === null) {
        return invalid("part must be a whole number from 1");
      }
      return { ok: true, request: { tool: name, url: url.trim(), part: part ?? 1 } };
    }
    case "search_web": {
      const query = args["query"];
      const site = args["site"];
      if (typeof query !== "string" || query.trim() === "") {
        return invalid("query must be a non-empty string");
      }
      if (typeof site !== "string" || !isSearchSite(site.trim())) {
        return { ok: false, reason: "invalid_arguments", result: UNKNOWN_SITE_RESULT };
      }
      return {
        ok: true,
        request: { tool: name, query: query.trim(), site: site.trim() as SearchSite },
      };
    }
    case "use_skill": {
      const skill = args["name"];
      if (typeof skill !== "string" || skill.trim() === "") {
        return invalid("name must be a non-empty string");
      }
      return { ok: true, request: { tool: name, name: skill.trim() } };
    }
    case "ask_user": {
      const question = parseQuestion(args);
      return typeof question === "string"
        ? invalid(question)
        : { ok: true, request: { tool: name, question } };
    }
  }
}

/** What the panel shows of a call: its target (a path or a query), never a file's content. */
export function targetOf(name: string, argumentsText: string): string {
  const parsed = parseToolCall(
    name,
    argumentsText,
    true,
    true,
    true,
    true,
    true,
    true,
    true,
    true,
    true,
    true,
    // Lot P7k: the page keeps its target as before (none); a search shows its words.
    false,
    true,
  );
  if (!parsed.ok) {
    return "";
  }
  const request = parsed.request;
  switch (request.tool) {
    case "search_web":
      return request.query;
    case "command_output":
      return String(request.number);
    case "use_skill":
      return request.name;
    case "ask_user":
      return request.question.question;
    case "search_text":
      return request.query;
    case "find_files":
      return request.pattern;
    case "find_symbol":
      return request.name;
    case "run_command":
      return request.command;
    case "open_repository":
    case "read_web_page":
      return request.url;
    default:
      return request.path.trim() === "" ? "." : request.path.trim();
  }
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
  /**
   * Lot P8e (D-099): the file's encoding when it is not UTF-8; the editor opens and saves the file
   * in it, so the file keeps it. Absent: UTF-8, as before.
   */
  encoding?: Exclude<TextEncoding, "utf8" | "utf8bom">;
}

/**
 * Lot P8e (D-099): an edit refused because the file's encoding cannot hold some of its characters;
 * the model is told which, and what it can do.
 */
export function unwritableResult(encoding: TextEncoding, characters: readonly string[]): string {
  const listed = characters.map((character) => JSON.stringify(character)).join(", ");
  return `Error: the file is saved in the ${encodingName(encoding)} encoding, which cannot hold these characters of new_text: ${listed}. Nothing was changed. Write the text without them (for example plain quotes and hyphens), or ask the user to convert the file to UTF-8 first.`;
}

/** Lot P7f: one file of a rename, its whole text before and after. */
export interface RenamedFile {
  absolute: string;
  display: string;
  before: string;
  after: string;
}

/**
 * Lot P7f (D-093): a change of files waiting for the user's decision, or applied at once. `text`
 * is the file's whole content as read when the call was planned (decoded as UTF-8 whatever it
 * holds): the editor refuses to go on when the file changed since. `kept`: the deletion can be
 * undone (a text file of at most `MAX_CHECKPOINT_EDIT_CHARS` characters).
 */
export type FileOperation =
  | { kind: "delete"; absolute: string; display: string; text: string; kept: boolean }
  | {
      kind: "move";
      absolute: string;
      display: string;
      to: string;
      toDisplay: string;
      text: string;
    }
  | { kind: "rename"; name: string; newName: string; files: RenamedFile[] };

/**
 * Lot P7f: what the editor's language service answers for a rename: the whole text before and
 * after of each file it changes, or why there is none (`none`: no service could, or it changed
 * nothing; `unsaved`: a file it would change has unsaved changes in the editor).
 */
export type RenameAnswer =
  | { files: { absolute: string; before: string; after: string }[] }
  | "none"
  | "unsaved"
  // Lot P7f (D-093): the editor would keep the old name through an alias (an edit whose text is
  // not the new name alone, such as `computeTotal: sumOrder`) instead of renaming every use.
  | "aliased";

/**
 * What became of a proposed change: `applied` after the user's Accept, `applied_at_once` without
 * asking (Lot P2t: a mode that applies edits at once, the safety check passed).
 */
export type EditDecision =
  | "applied"
  | "applied_at_once"
  | "rejected"
  | "stopped"
  | "file_changed"
  | "unsaved_changes"
  | "not_applied"
  // Lot M3 (D-139): a step of a mission's "fails before, passes after" refuses the file.
  | "tests_only"
  | "tests_locked"
  | ReviewedDecision;

/**
 * Lot P5c: applied after the user refused some of its changes or corrected its text: the review,
 * which says what is in the file and what the model is told.
 */
export interface ReviewedDecision {
  review: Review;
}

export interface ToolDeps {
  fs: WorkspaceFs;
  /** The open workspace folders, absolute. */
  roots: readonly string[];
  /**
   * Applies the change at once or shows it and waits for the user (through the editor, applied
   * on Accept), as the message's mode and the safety check say.
   */
  proposeEdit(proposal: EditProposal): Promise<EditDecision>;
  /** Lot P2t: the message's mode is `plan`: no edit is proposed (`propose_edit` is refused). */
  planMode?: boolean;
  /**
   * Lot R4 (D-149, step 4a): an edit whose `old_text` or `new_text` is the panel's note about an
   * earlier edit's text is refused with the true reason, not as a text not found.
   */
  refuseLeftOutText?: boolean;
  /** Lot R6 (D-151): with `refuseLeftOutText`, the forms of the note a model invents are refused too. */
  inventedLeftOutText?: boolean;
  /** Lot R6 (D-151): an edit whose two texts are the same is told its way out (`sameTextsResult`). */
  sameTextsAdvice?: boolean;
  /**
   * Lot R4 (D-149, step 4d): whether an edit with an empty `old_text` replaces a file that exists
   * (`workspace.planEdit(..., true)`). `coder-mini` rewrites a whole file at once; with the old
   * text and the new one its call was out of proportion with the window, and was refused.
   */
  wholeFileEdits?: boolean;
  /** Whether `view_image` was offered in this request (Lot P2a: a model that can see). */
  imageTool?: boolean;
  /**
   * Lot P3: the tools the conversation's role allows; a call to another of the panel's tools is
   * refused (`role_tool`). Absent: no role, or a role that keeps every tool.
   */
  roleTools?: ReadonlySet<ToolName>;
  /**
   * The longest result text, in characters (Lot P2b): a share of the chosen model's window.
   * `read_file` stops at a whole line below it; any other result is cut with a note. Absent: the
   * tools' own bounds only.
   */
  maxResultChars?: number;
  /**
   * The editor's language services (Lot P2c), for `outline` and `find_symbol`. Absent (the bench,
   * the tests): the plain text rules answer.
   */
  language?: LanguageService;
  /**
   * Lot P2e: the desktop application's work on PDF, office documents and workbooks, for
   * `read_file` and `outline`. Absent (the bench without it, most tests): such a file is refused.
   */
  desktop?: DesktopBridge;
  /**
   * Lot P4c (D-067): the editor's problems, read only, for `list_problems` and for what an applied
   * edit's result says of its file. Absent (the bench without it, most tests): neither.
   */
  problems?: ProblemSource;
  /** Lot P4c: the request's Stop, which ends the wait for the editor's report at once. */
  signal?: AbortSignal;
  /**
   * Lot P5b (D-073): judges the command, asks the user when the rules say so, and runs it in the
   * editor's terminal. Absent (no terminal, most tests): `run_command` is an unknown tool.
   */
  runCommand?(command: string, background?: true): Promise<ToolOutcome>;
  /**
   * Lot P7g (D-091): what a command of the conversation in the background wrote since the last
   * read. Absent (no such command in this window): `command_output` is an unknown tool.
   */
  commandOutput?(number: number): ToolOutcome;
  /**
   * Lot P6c (D-082): asks the desktop application's engine for a figure (`tables.tableDesk`).
   * Absent (no such application here, most tests): `compute_table` is an unknown tool. Present but
   * the application closed since: the call says so.
   */
  computeTable?(request: TableRequest): Promise<TableReply | "too_many_misses">;
  /** Lot P6c: `compute_table` was offered, so a workbook's structure names it. */
  tableTool?: boolean;
  /**
   * Lot P7b (D-085): the copies of outside repositories. `open` asks the user, then copies; absent
   * (no terminal, most tests): `open_repository` is an unknown tool. `opened` names the copies the
   * conversation may read, whose paths lead to `folder` in place of the project's folders.
   */
  repositories?: {
    folder: string;
    opened: readonly string[];
    open?(url: string): Promise<ToolOutcome>;
  };
  /**
   * Lot P7d: asks the user for the site when the conversation has not allowed it, then reads the
   * part through the desktop application. Absent (the application does not read pages, most tests):
   * `read_web_page` is an unknown tool.
   */
  readWebPage?(url: string, part: number): Promise<ToolOutcome>;
  /**
   * Lot P7k: shows the user the words and the site, then searches it through the desktop
   * application. Absent (the panel's option off, the application does not read pages, most tests):
   * `search_web` is an unknown tool.
   */
  searchWeb?(query: string, site: SearchSite): Promise<ToolOutcome>;
  /**
   * Lot P7f (D-093): asks the user, or applies at once, a deletion, a move or a rename, as the mode
   * says (a deletion always asks). Absent (the editor cannot, Plan, most tests): the three tools
   * are unknown.
   */
  fileOperation?(operation: FileOperation): Promise<EditDecision>;
  /**
   * Lot P7f: the editor's rename of the name that starts at `offset` in the file. Absent (the
   * bench, the tests unless played): `rename_symbol` is refused with a pointer to search_text.
   */
  renameSymbol?(absolute: string, offset: number, newName: string): Promise<RenameAnswer>;
  /**
   * Lot P7f (D-093): `rename_symbol` was offered. Without it the tool is unknown, like any tool not
   * offered: by default it is not (`session.OFFER_RENAME`).
   */
  renameTool?: boolean;
  /**
   * Lot P8b (D-094): the skills this request offers (`use_skill` is offered when there is one), the
   * skills outside the project the conversation used (their files are read by `skills/<name>/...`),
   * and the longest text of a skill, in characters. Absent: `use_skill` is an unknown tool.
   */
  /**
   * Lot P8f (D-100): shows the question's card and waits for the user's answer (a choice, words of
   * their own, or Skip). Absent (the tool not offered): `ask_user` is an unknown tool.
   */
  askUser?(question: Question): Promise<ToolOutcome>;
  skills?: {
    offered: readonly Skill[];
    opened: readonly Skill[];
    maxChars: number;
  };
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
 * The result of a call beyond the most that one step runs (Lot P2d): the model makes it again in
 * its next step, where it gets its full share of the window.
 */
export function tooManyCallsResult(max: number): string {
  return `Not run: at most ${max} calls are run in one step, so that their results fit the window. Make this call again in your next step.`;
}

/** Lot R4 (D-149, step 4d): what a refused edit out of proportion is told when a file can be replaced. */
export const WHOLE_FILE_ADVICE =
  "Do not send the old text of the whole file. Either send old_text and new_text with only the few lines around the change (old_text must still appear once in the file), or replace the whole file: give an empty old_text and the whole new file as new_text. To create a long file, create it with its first part and add the rest in later edits.";

/**
 * Lot P2w (D-056): the result of a call whose arguments hold more than `limit` characters, refused
 * before it runs: the next requests of the answer must not carry such a call whole, and a model
 * that wrote a whole file into an edit is told how to make the same change in a few lines.
 */
export function oversizedCallResult(
  name: string,
  chars: number,
  limit: number,
  wholeFile = false,
): string {
  const what =
    name === "propose_edit"
      ? wholeFile
        ? WHOLE_FILE_ADVICE
        : "Send old_text and new_text again with only the few lines around the change (old_text must still appear once in the file); to create a long file, create it with its first part and add the rest in later edits."
      : "Make the call again with shorter arguments.";
  return `Not run: this call's arguments hold ${chars} characters, more than the ${limit} this conversation can carry. ${what}`;
}

/** Lot P2w: what stands for a long text of a call's arguments left out of a request. */
function leftOutText(kind: string, chars: number): string {
  return `[${kind} of ${chars} characters left out]`;
}

/**
 * Lot R4 (D-149, step 4a): whether a text of an edit's arguments is the panel's own note in place
 * of an earlier edit's text (`leftOutText("edit text", n)`). `coder-mini` wrote that note as the
 * `old_text` and `new_text` of its next edit (61 of 62 such calls failed, in three runs).
 */
export function isLeftOutText(text: string, invented = false): boolean {
  return (invented ? INVENTED_LEFT_OUT : /^\s*\[edit text of \d+ characters left out\]/).test(text);
}

/**
 * Lot R6 (D-151, D-150 point 8.5): the note as a model writes it back with a unit or a word of its
 * own (`[edit text of 46 lines left out]`, `coder-compact`, R5; the note of a step's text,
 * `[text of N characters left out]`): a bracket that opens the text, "text of", a number, one
 * word, "left out".
 */
const INVENTED_LEFT_OUT = /^\s*\[(?:edit )?text of \d+ [a-z]+ left out\]/i;

/** Lot R4: what the model reads when its edit's text is that note. */
export const LEFT_OUT_EDIT_RESULT =
  "Error: old_text or new_text is the note the panel puts in the history in place of an earlier edit's text. It is not text of a file, and nothing was applied. Read the file again with read_file, copy the lines to replace exactly as they are in the file for old_text, and write the new lines in new_text.";

/** Lot R4 (step 4c): the field that says an earlier edit's texts are not in the request. */
export const TEXTS_NOT_REPEATED = "texts_not_repeated";

/** A text of an edit's arguments longer than this is left out when the call's arguments are. */
const KEEP_EDIT_TEXT_CHARS = 120;

/**
 * Lot P2w (D-056): the arguments of an earlier call as a request carries them once they are left
 * out to save room in the model's window: still a JSON object, so the request stays valid for the
 * engine, with the path kept and each long text replaced by a marker that gives its size. An
 * edit's `old_text` and `new_text` are left out; another call's arguments are left out whole when
 * they hold more than `limit` characters, and returned unchanged otherwise. The saved conversation
 * keeps every argument; only what the model reads shrinks.
 *
 * Lot R4 (D-149, step 4c): with `withoutNote`, an edit's long texts are not replaced by a marker
 * but taken out, and the call says so with `texts_not_repeated: true`, a value no text argument
 * can hold. `coder-mini` wrote the marker as its next edits' texts, and went on after the panel
 * refused them (54 times in one run): what stands in the place of a text is read as a text.
 */
export function maskedArguments(
  name: string,
  text: string,
  limit: number,
  withoutNote = false,
): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = undefined;
  }
  const fields =
    typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : undefined;
  if (name === "propose_edit" && fields !== undefined) {
    const kept: Record<string, unknown> = {};
    let changed = false;
    for (const [key, value] of Object.entries(fields)) {
      if (
        (key === "old_text" || key === "new_text") &&
        typeof value === "string" &&
        value.length > KEEP_EDIT_TEXT_CHARS
      ) {
        if (!withoutNote) {
          kept[key] = leftOutText("edit text", value.length);
        }
        changed = true;
      } else {
        kept[key] = value;
      }
    }
    const masked = JSON.stringify(
      changed && withoutNote ? { ...kept, [TEXTS_NOT_REPEATED]: true } : kept,
    );
    if (changed && masked.length <= limit) {
      return masked;
    }
    if (!changed && text.length <= limit) {
      return text;
    }
  } else if (text.length <= limit) {
    return text;
  }
  const path = fields?.["path"];
  return JSON.stringify({
    ...(typeof path === "string" && path.length <= 1000 ? { path } : {}),
    ...(withoutNote && name === "propose_edit"
      ? { [TEXTS_NOT_REPEATED]: true }
      : { left_out: leftOutText("arguments", text.length) }),
  });
}

/**
 * What stands for an old tool result left out of a request to save room in the model's window
 * (Lot P2b): the call itself stays, so the model knows what it asked.
 */
export function maskedResult(name: string): string {
  const tool = isToolName(name, true, true, false, true) ? name : "the tool";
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
  /** Where `outline` and `find_symbol` found their answer (Lot P2c, logged as a code). */
  source?: Source | undefined;
  /**
   * Lot P4c: how many problems the result listed and how many were errors (logged as counts,
   * never a path or a message): `list_problems`, and an applied edit when the editor gives them.
   */
  problems?: { problems: number; errors: number } | undefined;
  /** Lot P5b: what became of a command that started; absent when none did. */
  command?: CommandState | undefined;
  /** Lot R4 (D-149): a command given its earlier result and not run again (logged as a count). */
  rerun?: true | undefined;
  /** Lot P5c: an edit accepted in part or corrected: its counts, for the log. */
  review?: { changes: number; refused: number; corrected: number } | undefined;
  /** Lot P6c: the figures a calculation gave, for its card. */
  table?: ComputedTable | undefined;
  /** Lot P8f: what the user answered to a question, for its card. */
  answer?: QuestionAnswer | undefined;
}

/** The result the model reads for a refusal of the workspace rules. */
const REFUSALS: Record<WorkspaceReason | EditReason, string> = {
  no_workspace: "Error: no project folder is open.",
  invalid_path: "Error: the path is not valid.",
  outside_workspace:
    "Error: the path is outside the project folder. Only files inside it can be used.",
  not_found: "Error: nothing exists at this path. Use list_files to see what exists.",
  ambiguous_path:
    "Error: this path exists in more than one folder of the project. Start the path with the name of the folder you mean, for example backend/src/main.py.",
  not_a_file: "Error: this path is not a file.",
  not_a_folder: "Error: this path is not a folder.",
  too_large: "Error: the file is too large to be read here.",
  binary: "Error: the file is not a text file.",
  unreadable: "Error: the file cannot be read.",
  not_an_image: "Error: the file is not a PNG, JPEG, WebP or GIF image.",
  desktop_document:
    "Error: this is a PDF, word-processing, spreadsheet or presentation document, which the coding tools do not read. The desktop application of this assistant reads such documents: once the file is in its folders and analysed there, its text can be read here. Call it the desktop application of this assistant, without giving it another name, and do not suggest another program.",
  invalid_pattern:
    "Error: the pattern is not valid, or uses something not supported here (look-around, back-references). Use a simpler pattern or plain text.",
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

/**
 * Lot R6 (D-151, D-150 point 8.4): what the model reads when its edit's two texts are the same,
 * with the way out. 22 times in R5's 104 `careful` runs; `coder-compact` sent a whole file as both
 * texts five times in one run, its reasoning holding the right fix, and ended in circles. With
 * `wholeFile` (D-149, step 4d), the whole new file may be sent alone.
 */
export function sameTextsResult(wholeFile: boolean): string {
  const whole = wholeFile
    ? " To rewrite the whole file, leave old_text empty and write the whole new file in new_text."
    : "";
  return `Error: old_text and new_text are the same, character for character, so nothing would change: the change you mean is not in new_text. Send the edit again with, in new_text, the lines as they must be after the change, and in old_text only the lines of the file they replace.${whole}`;
}

/** What the user is told to do, at the end of every refusal of a document (Lot P2e). */
const NAME_THE_DESKTOP =
  "Call it the desktop application of this assistant, without giving it another name, and do not suggest another program.";

/**
 * Lot P2e (D-042 (1)): why a PDF, office document or workbook was not read from the desktop
 * application, and what the user can do there. Each names the desktop application, because a small
 * model told only "not readable" sent the user to "a PDF viewer" (Lot P2b's human test).
 */
const DESKTOP_REFUSALS: Record<DesktopReason, string> = {
  desktop_busy:
    "Error: the desktop application of this assistant is working on its index right now, and it has priority. Try this call again in a moment, or go on with other work first.",
  desktop_outside: `Error: the desktop application of this assistant has not analysed this document: the file is outside its folders. The user can put it in a folder of the desktop application and run Analyse there; its text can then be read here. ${NAME_THE_DESKTOP}`,
  desktop_not_analysed: `Error: this document is in the folders of the desktop application of this assistant, but its text is not ready: the user can run Analyse in the desktop application, then this call can be made again. ${NAME_THE_DESKTOP}`,
  desktop_changed: `Error: this file changed since the desktop application of this assistant analysed it, so the text it keeps is out of date. The user can run Analyse again in the desktop application, then this call can be made again. ${NAME_THE_DESKTOP}`,
  desktop_unreadable: `Error: the desktop application of this assistant could not read this document. The user can open it in the desktop application to see why. ${NAME_THE_DESKTOP}`,
  desktop_layout:
    "Error: the desktop application of this assistant keeps its analyses in a version these tools do not read. The user can update the desktop application and this extension.",
  desktop_kind: `Error: this kind of document is not read by the coding tools, nor by the desktop application of this assistant. The user can save it as PDF, .docx or .xlsx and put it in a folder of the desktop application. ${NAME_THE_DESKTOP}`,
};

/** The columns of one sheet listed, at most. */
const MAX_WORKBOOK_COLUMNS = 60;

/**
 * Lot P4c: the origins of a page without text that the desktop's read contract (section 2.2) names,
 * in plain words a model understands; any other origin is shown by its word.
 */
const ORIGIN_NOTES: Readonly<Record<string, string>> = {
  engine_error: "the desktop application could not read this page",
  too_long: "the desktop application ran out of time reading this page",
};

/** The marker line that starts each page of a document's text. */
export function pageMarker(page: DesktopPage): string {
  const notes: string[] = [];
  if (page.printed !== undefined) {
    notes.push(`printed ${page.printed}`);
  }
  const plain = Object.prototype.hasOwnProperty.call(ORIGIN_NOTES, page.origin)
    ? ORIGIN_NOTES[page.origin]
    : undefined;
  if (page.origin === "ocr") {
    notes.push(
      page.confidence !== undefined && page.confidence < UNCERTAIN_BELOW
        ? "text recognised from a scan, uncertain"
        : "text recognised from a scan",
    );
  } else if (plain !== undefined) {
    notes.push(plain);
  } else if (page.origin !== "text_layer" && page.origin !== "") {
    notes.push(page.origin.replace(/_/g, " "));
  }
  return notes.length === 0 ? `[Page ${page.page}]` : `[Page ${page.page}, ${notes.join(", ")}]`;
}

/**
 * A document's text as lines, read like a text file: each page starts with a marker line, then the
 * page's Markdown. `starts` gives the line of each page's marker (from 1).
 */
export function documentLines(text: DesktopText): { lines: string[]; starts: Map<number, number> } {
  const lines: string[] = [];
  const starts = new Map<number, number>();
  for (const page of text.pages) {
    starts.set(page.page, lines.length + 1);
    lines.push(pageMarker(page));
    lines.push(...splitLines(page.markdown));
  }
  return { lines, starts };
}

function countOf(count: number, one: string, many: string): string {
  return count === 1 ? `1 ${one}` : `${count} ${many}`;
}

function pagesText(text: DesktopText): string {
  return countOf(text.pages.length + text.pagesLeftOut, "page", "pages");
}

/** `read_file` on a document the desktop application analysed. */
function documentPart(
  display: string,
  text: DesktopText,
  request: { startLine: number | undefined; endLine: number | undefined },
  maxChars: number | undefined,
): ToolOutcome {
  const { lines } = documentLines(text);
  const excerpt = excerptOf(display, lines, request.startLine, request.endLine, maxChars);
  const range =
    excerpt.numbered.length === 0
      ? `no lines in that range; it has ${excerpt.total} lines`
      : `lines ${excerpt.from}-${excerpt.to} of ${excerpt.total}`;
  const result = [
    `Document ${display}: the text the desktop application of this assistant read from it, as Markdown (${pagesText(text)}; ${range}). A line such as [Page 2] starts each page.`,
    ...excerpt.numbered,
  ];
  if (excerpt.more) {
    result.push(`[More lines follow: call read_file with start_line ${excerpt.to + 1}.]`);
  } else if (text.pagesLeftOut > 0) {
    result.push(
      `[The text of the last ${countOf(text.pagesLeftOut, "page", "pages")} is too long to be read here.]`,
    );
  }
  if (excerpt.from === 1 && excerpt.more) {
    result.push(
      `[outline lists its ${text.sections.length > 0 ? "sections" : "pages"} with their lines. A summary of the whole document, or a question over many documents, is done well by the desktop application.]`,
    );
  }
  return {
    status: "done",
    result: result.join("\n"),
    note: TOOL_NOTES.lines(excerpt.from, excerpt.to, excerpt.total),
    source: "desktop",
  };
}

/** `outline` on a document: its sections with their lines and pages, else its pages. */
function documentOutline(display: string, text: DesktopText): ToolOutcome {
  const { lines, starts } = documentLines(text);
  const pages = text.pages.map((page) => page.page);
  const endOfPage = (page: number): number => {
    const next = pages.find((other) => other > page);
    const start = next === undefined ? undefined : starts.get(next);
    return start === undefined ? lines.length : start - 1;
  };
  const firstOnOrAfter = (page: number): number | undefined => pages.find((other) => other >= page);
  const lastOnOrBefore = (page: number): number | undefined =>
    [...pages].reverse().find((other) => other <= page);
  const entries: string[] = [];
  for (const section of text.sections) {
    const first = firstOnOrAfter(section.firstPage);
    const last = lastOnOrBefore(section.lastPage);
    if (first === undefined || last === undefined || last < first) {
      continue;
    }
    const pageRange =
      section.firstPage === section.lastPage
        ? `page ${section.firstPage}`
        : `pages ${section.firstPage}-${section.lastPage}`;
    entries.push(
      `${"  ".repeat(Math.max(0, Math.min(8, section.level - 1)))}${starts.get(first) ?? 1}-${endOfPage(last)} section ${section.title} (${pageRange})`,
    );
  }
  const head = `${pagesText(text)}, ${lines.length} lines`;
  let header: string;
  if (entries.length > 0) {
    header = `Sections of ${display} (from the desktop application's analysis: ${head}, ${countOf(entries.length, "section", "sections")}):`;
  } else {
    header = `Pages of ${display} (from the desktop application's analysis: ${head}; no sections were found):`;
    for (const page of pages) {
      entries.push(`${starts.get(page) ?? 1}-${endOfPage(page)} page ${page}`);
    }
  }
  const shown = entries.slice(0, MAX_OUTLINE_ENTRIES);
  const result = [header, ...shown];
  if (shown.length < entries.length) {
    result.push(
      `[${entries.length - shown.length} more are not listed: read a part with read_file to see them.]`,
    );
  }
  result.push("[Read a part with read_file, start_line and end_line.]");
  return {
    status: "done",
    result: result.join("\n"),
    note: TOOL_NOTES.definitions(entries.length),
    source: "desktop",
  };
}

/**
 * `read_file` or `outline` on a workbook: its structure only, never a cell. Lot P6c: `computes`
 * when `compute_table` is offered, which the last line then names.
 */
function workbookResult(
  display: string,
  workbook: DesktopWorkbook,
  computes: boolean,
): ToolOutcome {
  const result = [
    `Workbook ${display}: its structure as the desktop application of this assistant analysed it (${countOf(workbook.sheets.length, "sheet", "sheets")}; no cell is read here).`,
  ];
  for (const sheet of workbook.sheets) {
    result.push(
      `Sheet "${sheet.name}": ${countOf(sheet.rows, "data row", "data rows")}, ${countOf(sheet.columns.length, "column", "columns")}`,
    );
    for (const column of sheet.columns.slice(0, MAX_WORKBOOK_COLUMNS)) {
      const unit = column.unit === undefined ? "" : `, unit ${column.unit}`;
      result.push(`  column ${column.position}: ${column.name} (${column.type}${unit})`);
    }
    if (sheet.columns.length > MAX_WORKBOOK_COLUMNS) {
      result.push(`  [${sheet.columns.length - MAX_WORKBOOK_COLUMNS} more columns]`);
    }
  }
  result.push(
    computes
      ? "[For a total, a count, an average or a group of this workbook, call compute_table with these column names; never guess a value.]"
      : "[Values, totals, counts, averages and groups of this workbook are computed exactly by the desktop application of this assistant: tell the user to ask it there, and never guess a value.]",
  );
  return {
    status: "done",
    result: result.join("\n"),
    note: TOOL_NOTES.sheets(workbook.sheets.length),
    source: "desktop",
  };
}

/**
 * Lot P8e (D-099): after the rows of a CSV read while compute_table is offered. Seen in the panel:
 * the engine left out a part of the question, the model read the rows and wrote totals of its own,
 * wrong ones.
 */
export const TABLE_ROWS_NOTE =
  "[These rows are to read, not to count: a total, a count, an average or a group of them comes from compute_table only. Never add them up yourself. When compute_table did not compute what was asked, say so and give no figure of your own.]";

/**
 * Lot P2e: `read_file` and `outline` on a PDF, office document or workbook ask the desktop
 * application's index first. `undefined`: no desktop here, so the refusal of Lot P2b stands.
 */
async function fromDesktop(
  request: Extract<ToolRequest, { tool: "read_file" | "outline" }>,
  deps: ToolDeps,
): Promise<ToolOutcome | undefined> {
  if (deps.desktop === undefined) {
    return undefined;
  }
  const target = await resolvePath(deps.fs, deps.roots, request.path);
  if (!isDesktopDocument(target.absolute)) {
    return undefined;
  }
  const found = await deps.desktop.lookUp(target.absolute);
  switch (found.kind) {
    case "absent":
      return undefined;
    case "refused":
      return failure(found.reason, DESKTOP_REFUSALS[found.reason]);
    case "workbook":
      return workbookResult(
        target.display,
        found,
        deps.tableTool === true && (deps.roleTools?.has(COMPUTE_TABLE) ?? true),
      );
    case "text":
      return request.tool === "outline"
        ? documentOutline(target.display, found)
        : documentPart(target.display, found, request, documentBound(deps));
  }
}

/**
 * The bound of a part of a document: a share of the window, less room for its header and its
 * notes, which are longer than a file's.
 */
function documentBound(deps: ToolDeps): number | undefined {
  return deps.maxResultChars === undefined
    ? undefined
    : Math.max(MIN_RESULT_CHARS, deps.maxResultChars - 600);
}

const DECISIONS: Record<
  Exclude<EditDecision, "applied" | "applied_at_once" | "rejected" | ReviewedDecision>,
  string
> = {
  stopped: "Not applied: the user stopped the request.",
  file_changed:
    "Not applied: the file changed since the edit was proposed. Read it again before proposing another edit.",
  unsaved_changes:
    "Not applied: the file has unsaved changes in the editor. Ask the user to save or discard them.",
  not_applied: "Not applied: the editor could not apply the change.",
  // Lot M3 (D-139): the steps of "fails before, passes after".
  tests_only:
    "Not applied: in this step of the mission only test files may be changed. Write the tests first; the implementation comes in the next step.",
  tests_locked:
    "Not applied: the tests written for this requirement cannot be changed while it is implemented. Change the code so that they pass. Only if a test itself is wrong (another test runner, a wrong expectation), propose its change once more: the editor then applies it, and those tests no longer count as proof that the work failed before.",
};

/** The result given for a call that was not run because the user stopped the request. */
export const STOPPED_RESULT = "Not run: the user stopped the request.";
/** The result given for a call left without one by an editor window that closed. */
export const INTERRUPTED_RESULT = "Not run: the editor window closed before it ran.";

/** The text of a search: matching lines (with their context lines), or files and their counts. */
function searchResult(outcome: SearchOutcome): string {
  // A first page must not read as the whole answer (a model once listed 3 files of 9 from it).
  const page =
    (outcome.page > 1 ? ` (page ${outcome.page})` : "") +
    (outcome.more ? ", not all of them: more follow" : "");
  const lines: string[] = [];
  if (outcome.files !== undefined) {
    lines.push(
      outcome.files.length === 0
        ? `No match in ${outcome.filesSearched} files${page}.`
        : `${outcome.files.length} files match${page}:`,
      ...outcome.files.map((file) => `${file.display} (${file.count})`),
    );
  } else if (outcome.matches.length === 0) {
    lines.push(`No match in ${outcome.filesSearched} files${page}.`);
  } else {
    lines.push(`${outcome.matches.length} matching lines${page}:`);
    // Context lines are written once, `file-12- text`, and blocks apart are separated by `--`.
    let lastFile = "";
    let lastLine = 0;
    for (const match of outcome.matches) {
      const block = [
        ...(match.before ?? []).map((line) => ({ ...line, hit: false })),
        { line: match.line, text: match.text, hit: true },
        ...(match.after ?? []).map((line) => ({ ...line, hit: false })),
      ];
      const withContext = match.before !== undefined;
      for (const entry of block) {
        if (match.display === lastFile && entry.line <= lastLine) {
          continue;
        }
        if (
          withContext &&
          lastFile !== "" &&
          (match.display !== lastFile || entry.line > lastLine + 1)
        ) {
          lines.push("--");
        }
        lines.push(
          entry.hit
            ? `${match.display}:${entry.line}: ${entry.text}`
            : `${match.display}-${entry.line}- ${entry.text}`,
        );
        lastFile = match.display;
        lastLine = entry.line;
      }
    }
  }
  if (outcome.more) {
    lines.push(
      outcome.files === undefined
        ? `[More results: call search_text again with page ${outcome.page + 1}, or with files_only true to list every matching file.]`
        : `[More files: call search_text again with page ${outcome.page + 1}.]`,
    );
  }
  if (outcome.stoppedEarly) {
    lines.push("[The search stopped at its limit: search a smaller folder or a longer text.]");
  }
  return lines.join("\n");
}

/** The most definitions an outline lists; deeper ones are left out first. */
export const MAX_OUTLINE_ENTRIES = 300;

function sourceText(source: Source, timedOut: boolean): string {
  return source === "language"
    ? "from the language service"
    : timedOut
      ? "found by plain text rules, which may miss some; the language service did not answer in time"
      : "found by plain text rules, which may miss some";
}

/** The text of an outline: one line per definition, `start-end kind name`, indented by depth. */
function outlineResult(outline: Outline): string {
  const source = sourceText(outline.source, outline.timedOut);
  if (outline.entries.length === 0) {
    return `No definition was found in ${outline.display} (${outline.totalLines} lines, ${source}). Read it with read_file, start_line and end_line.`;
  }
  let shownEntries = outline.entries;
  for (let depth = 8; shownEntries.length > MAX_OUTLINE_ENTRIES && depth >= 0; depth -= 1) {
    shownEntries = outline.entries.filter((entry) => entry.depth <= depth);
  }
  shownEntries = shownEntries.slice(0, MAX_OUTLINE_ENTRIES);
  const lines = [
    `Outline of ${outline.display} (${outline.totalLines} lines, ${outline.entries.length} definitions, ${source}):`,
    ...shownEntries.map(
      (entry) =>
        `${"  ".repeat(entry.depth)}${entry.start}-${entry.end} ${entry.kind} ${entry.name}`,
    ),
  ];
  if (shownEntries.length < outline.entries.length) {
    lines.push(
      `[${outline.entries.length - shownEntries.length} more definitions, nested or later, are not listed: read a part with read_file to see them.]`,
    );
  }
  lines.push("[Read a part with read_file, start_line and end_line.]");
  return lines.join("\n");
}

/** The text of `find_symbol`: the definitions, then the uses when they were asked for. */
function symbolResult(report: SymbolReport): string {
  const lines: string[] = [];
  const source = sourceText(report.definitionsSource, report.timedOut);
  if (report.definitions.length === 0) {
    lines.push(`No definition of ${report.name} was found (${source}). Try search_text.`);
  } else {
    lines.push(`Definitions of ${report.name} (${source}):`);
    for (const definition of report.definitions) {
      const container = definition.container === undefined ? "" : ` in ${definition.container}`;
      lines.push(
        `${definition.display}:${definition.start}-${definition.end} ${definition.kind} ${definition.name}${container}`,
      );
    }
    if (report.moreDefinitions) {
      lines.push("[More definitions exist: give a more precise name, or use search_text.]");
    }
  }
  if (report.references !== undefined) {
    const how =
      report.referencesSource === "language"
        ? "from the language service"
        : "whole-word text matches, which may include other things of the same name";
    lines.push(
      report.references.length === 0
        ? `No use of ${report.name} was found (${how}).`
        : `Uses of ${report.name} (${report.references.length}${report.moreReferences === true ? " shown, more exist" : ""}; ${how}):`,
      ...report.references.map((use) => `${use.display}:${use.line}: ${use.text}`),
    );
    if (report.moreReferences === true) {
      lines.push(
        "[More uses exist: search_text with files_only lists every file that holds the name.]",
      );
    }
  }
  if (report.definitions.length > 0) {
    lines.push("[Read a definition with read_file, start_line and end_line.]");
  }
  return lines.join("\n");
}

function failure(reason: ToolReason, result: string): ToolOutcome {
  return { status: "failed", result, note: TOOL_NOTES.reason(reason), reason };
}

/**
 * The text `read_file` answers for an excerpt: a header with the lines and the total, the numbered
 * lines, and where to read on. Lot P2f (D-062): a reference to a file with `@` gives the model the
 * same text for the same range, so it reads one format.
 */
export function excerptResult(excerpt: FileExcerpt): string {
  const range =
    excerpt.numbered.length === 0
      ? `no lines in that range; the file has ${excerpt.total} lines`
      : `lines ${excerpt.from}-${excerpt.to} of ${excerpt.total}`;
  const lines = [`File ${excerpt.display} (${range}):`, ...excerpt.numbered];
  if (excerpt.more) {
    lines.push(`[More lines follow: call read_file with start_line ${excerpt.to + 1}.]`);
  }
  return lines.join("\n");
}

/** The text `list_files` answers for a folder (shared with the references to a folder, Lot P2f). */
export function listingResult(listing: FolderListing): string {
  const lines = [
    `Folder ${listing.display} (${listing.entries.length} entries):`,
    ...listing.entries,
  ];
  if (listing.truncated) {
    lines.push("[More entries exist: list a subfolder.]");
  }
  return lines.join("\n");
}

/** Runs one call. Never throws: a refusal is a result the model reads. */
export async function runToolCall(
  name: string,
  argumentsText: string,
  deps: ToolDeps,
): Promise<ToolOutcome> {
  const parsed = parseToolCall(
    name,
    argumentsText,
    deps.imageTool === true,
    deps.problems !== undefined,
    deps.runCommand !== undefined,
    deps.computeTable !== undefined,
    deps.repositories?.open !== undefined,
    deps.commandOutput !== undefined,
    deps.fileOperation !== undefined || deps.planMode === true,
    deps.renameTool === true,
    (deps.skills?.offered.length ?? 0) > 0,
    deps.askUser !== undefined,
    deps.readWebPage !== undefined,
    deps.searchWeb !== undefined,
  );
  if (!parsed.ok) {
    return failure(parsed.reason, parsed.result);
  }
  // Lot P8f: a question is no capability of a role: every role may ask one.
  if (
    deps.roleTools !== undefined &&
    parsed.request.tool !== ASK_USER &&
    !deps.roleTools.has(parsed.request.tool)
  ) {
    return failure("role_tool", ROLE_TOOL_RESULT);
  }
  try {
    const inSkillFolder = await inSkill(parsed.request, deps);
    if ("status" in inSkillFolder) {
      return inSkillFolder;
    }
    const inCopy = await inRepository(inSkillFolder.request, inSkillFolder.deps);
    if ("status" in inCopy) {
      return inCopy;
    }
    const outcome = await run(inCopy.request, inCopy.deps);
    return { ...outcome, result: boundResult(outcome.result, deps.maxResultChars) };
  } catch (error) {
    const reason = error instanceof WorkspaceError ? error.reason : "unreadable";
    return failure(reason, REFUSALS[reason]);
  }
}

/**
 * Lot P7b: a call whose path names a copied repository reads there, with the library as its only
 * folder and the plain text rules (the editor and the desktop application know nothing of a copy).
 * Every other call is returned as it is.
 */
async function inRepository(
  request: ToolRequest,
  deps: ToolDeps,
): Promise<{ request: ToolRequest; deps: ToolDeps } | ToolOutcome> {
  const copies = deps.repositories;
  if (copies === undefined || copies.opened.length === 0 || !("path" in request)) {
    return { request, deps };
  }
  let wanted = request;
  // A model often writes the folder in the pattern itself: `repos/owner/name/**/*.ts`.
  if (wanted.tool === "find_files" && wanted.path.trim() === "") {
    const star = wanted.pattern.search(/[*?[{]/);
    const slash = wanted.pattern.lastIndexOf("/", star < 0 ? undefined : star);
    if (slash > 0) {
      wanted = {
        ...wanted,
        path: wanted.pattern.slice(0, slash),
        pattern: wanted.pattern.slice(slash + 1),
      };
    }
  }
  const found = repositoryPath(wanted.path, copies.opened);
  if (found === undefined) {
    return { request, deps };
  }
  if (
    wanted.tool === "propose_edit" ||
    wanted.tool === "compute_table" ||
    isFileTool(wanted.tool)
  ) {
    return failure("outside_workspace", REPOSITORY_READ_ONLY_RESULT);
  }
  const copy = await resolvePath(deps.fs, [copies.folder], repositoryRoot(found.name)).catch(
    () => undefined,
  );
  if (copy === undefined) {
    return failure("not_found", DELETED_COPY_RESULT);
  }
  return {
    request: { ...wanted, path: found.path },
    // Only what reads a file: no service of the editor, no desktop application, no edit.
    deps: {
      fs: deps.fs,
      roots: [copies.folder],
      proposeEdit: deps.proposeEdit,
      ...(deps.maxResultChars === undefined ? {} : { maxResultChars: deps.maxResultChars }),
      ...(deps.signal === undefined ? {} : { signal: deps.signal }),
    },
  };
}

/**
 * Lot P8b (D-094): a call whose path names a file of a skill outside the project, among those the
 * conversation used, reads there, with the skill's folder as its only root and the plain text rules.
 * Nothing of it can be changed. Every other call is returned as it is.
 */
async function inSkill(
  request: ToolRequest,
  deps: ToolDeps,
): Promise<{ request: ToolRequest; deps: ToolDeps } | ToolOutcome> {
  const opened = deps.skills?.opened ?? [];
  if (opened.length === 0 || !("path" in request)) {
    return { request, deps };
  }
  const found = skillPath(request.path, opened);
  if (found === undefined) {
    return { request, deps };
  }
  if (
    request.tool === "propose_edit" ||
    request.tool === "compute_table" ||
    isFileTool(request.tool)
  ) {
    return failure("outside_workspace", SKILL_READ_ONLY_RESULT);
  }
  return {
    request: { ...request, path: found.path },
    deps: {
      fs: deps.fs,
      roots: [found.skill.folder],
      proposeEdit: deps.proposeEdit,
      ...(deps.maxResultChars === undefined ? {} : { maxResultChars: deps.maxResultChars }),
      ...(deps.signal === undefined ? {} : { signal: deps.signal }),
    },
  };
}

/** Lot P8b: the text of a skill the request offers, and the files beside it. */
async function useSkill(name: string, deps: ToolDeps): Promise<ToolOutcome> {
  const offered = deps.skills?.offered ?? [];
  const skill = offered.find((each) => each.name === name);
  if (skill === undefined || deps.skills === undefined) {
    return failure("not_found", unknownSkillResult(offered));
  }
  // A skill of the project is read by its path in the project, as any of its files.
  const display =
    skill.place === "project"
      ? (await resolvePath(deps.fs, deps.roots, skill.folder).catch(() => undefined))?.display
      : undefined;
  const result = await skillResult(deps.fs, skill, deps.skills.maxChars, display);
  return { status: "done", result: result.text, note: TOOL_NOTES.files(result.files) };
}

async function run(request: ToolRequest, deps: ToolDeps): Promise<ToolOutcome> {
  switch (request.tool) {
    case "ask_user":
      return (
        (await deps.askUser?.(request.question)) ??
        failure("unknown_tool", "Error: no question can be asked here.")
      );
    case "use_skill":
      return useSkill(request.name, deps);
    case "open_repository":
      return (
        (await deps.repositories?.open?.(request.url)) ??
        failure("unknown_tool", "Error: no repository can be copied here.")
      );
    case "read_web_page":
      return (
        (await deps.readWebPage?.(request.url, request.part)) ??
        failure("unknown_tool", "Error: no web page can be read here.")
      );
    case "search_web":
      return (
        (await deps.searchWeb?.(request.query, request.site)) ??
        failure("unknown_tool", "Error: no search can be made here.")
      );
    case "read_file": {
      const document = await fromDesktop(request, deps);
      if (document !== undefined) {
        return document;
      }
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
      // Lot P8e (D-099): rows of a CSV, readable whatever their encoding, are not a figure; while the
      // engine computes, the model is told again where a figure comes from.
      const computes =
        deps.tableTool === true &&
        deps.computeTable !== undefined &&
        (deps.roleTools?.has(COMPUTE_TABLE) ?? true) &&
        isTableFile(request.path.trim());
      return {
        status: "done",
        result: computes ? `${excerptResult(excerpt)}\n${TABLE_ROWS_NOTE}` : excerptResult(excerpt),
        note: TOOL_NOTES.lines(excerpt.from, excerpt.to, excerpt.total),
      };
    }
    case "list_files": {
      const listing = await listFolder(deps.fs, deps.roots, request.path);
      return {
        status: "done",
        result: listingResult(listing),
        note: TOOL_NOTES.entries(listing.entries.length),
      };
    }
    case "search_text": {
      const outcome = await searchText(
        deps.fs,
        deps.roots,
        request.query,
        request.path,
        request.options,
      );
      return {
        status: "done",
        result: searchResult(outcome),
        note:
          outcome.files === undefined
            ? TOOL_NOTES.matches(outcome.matches.length)
            : TOOL_NOTES.files(outcome.files.length),
      };
    }
    case "propose_edit":
      return proposeEdit(request, deps);
    case "find_files": {
      const found = await findFiles(deps.fs, deps.roots, request.pattern, request.path);
      const where = found.display === "." ? "the project" : found.display;
      const lines =
        found.total === 0
          ? [
              `No file matches ${request.pattern.trim()} in ${where} (files ignored by .gitignore are skipped).`,
            ]
          : [`${found.total} files match ${request.pattern.trim()} in ${where}:`, ...found.paths];
      if (found.total > found.paths.length) {
        lines.push(
          `[Only the first ${found.paths.length} are listed: use a narrower pattern or a folder.]`,
        );
      }
      if (!found.complete) {
        lines.push(
          "[The project is very large: the search stopped before its end. Give a folder.]",
        );
      }
      return { status: "done", result: lines.join("\n"), note: TOOL_NOTES.files(found.total) };
    }
    case "outline": {
      const document = await fromDesktop(request, deps);
      if (document !== undefined) {
        return document;
      }
      const outline = await outlineFile(deps.fs, deps.roots, request.path, deps.language);
      return {
        status: "done",
        result: outlineResult(outline),
        note: TOOL_NOTES.definitions(outline.entries.length),
        source: outline.source,
      };
    }
    case "find_symbol": {
      const report = await findSymbol(
        deps.fs,
        deps.roots,
        request.name,
        request.references,
        deps.language,
      );
      return {
        status: "done",
        result: symbolResult(report),
        note: TOOL_NOTES.definitions(report.definitions.length),
        source: report.definitionsSource,
      };
    }
    case "view_image": {
      const image = await readWorkspaceImage(deps.fs, deps.roots, request.path);
      return {
        status: "done",
        result: `Image ${image.display} (${image.mediaType}, ${image.bytes.length} bytes): it is shown in the next message.`,
        note: TOOL_NOTES.imageShown,
        image: { mediaType: image.mediaType, bytes: image.bytes },
      };
    }
    case "list_problems":
      return listProblems(request, deps);
    case "run_command":
      // In Plan the tool is not offered; a call made anyway is refused before anything else.
      if (deps.planMode === true || deps.runCommand === undefined) {
        return failure("plan_mode", REFUSED_RESULTS.plan_mode);
      }
      return deps.runCommand(request.command, request.background);
    case "command_output":
      return deps.commandOutput === undefined
        ? failure("unknown_tool", `Error: there is no tool named ${COMMAND_OUTPUT}.`)
        : deps.commandOutput(request.number);
    case "delete_file":
      return deleteFile(request, deps);
    case "move_file":
      return moveFile(request, deps);
    case "rename_symbol":
      return renameSymbol(request, deps);
    case "compute_table":
      return computeTable(request, deps);
  }
}

/** Lot P6c (D-082): `compute_table`, one figure or one table of figures with its source. */
async function computeTable(
  request: Extract<ToolRequest, { tool: "compute_table" }>,
  deps: ToolDeps,
): Promise<ToolOutcome> {
  const target = await resolvePath(deps.fs, deps.roots, request.path);
  if ((await deps.fs.stat(target.absolute)).kind !== "file") {
    throw new WorkspaceError("not_a_file");
  }
  const { signal } = deps;
  const reply = (await deps.computeTable?.({
    absolute: target.absolute,
    question: request.question,
    sheet: request.sheet,
    signal,
  })) ?? { outcome: "failed" as const, code: "channel_closed" };
  if (signal?.aborted === true) {
    return { status: "stopped", result: STOPPED_RESULT, note: TOOL_NOTES.stopped };
  }
  if (reply === "too_many_misses") {
    return {
      status: "failed",
      result: TOO_MANY_MISSES_RESULT,
      note: TABLE_NOTES.misses,
      reason: "not_computed",
    };
  }
  switch (reply.outcome) {
    case "computed":
      return {
        status: "done",
        result: computedResult(target.display, reply.table),
        note: "",
        source: "desktop",
        table: cardTable(reply.table),
      };
    case "not_computable":
      return {
        status: "failed",
        result: notComputedResult(target.display, reply, request.question),
        note: describeNotComputed(reply.reason),
        reason: "not_computed",
        source: "desktop",
      };
    case "failed": {
      const { reason, result } = tableFailure(reply.code);
      return { status: "failed", result, note: TABLE_NOTES[reason], reason };
    }
  }
}

/** Lot P4c: `list_problems` of a file, a folder or the whole project. */
async function listProblems(
  request: Extract<ToolRequest, { tool: "list_problems" }>,
  deps: ToolDeps,
): Promise<ToolOutcome> {
  const source = deps.problems;
  if (source === undefined) {
    return failure("unknown_tool", "Error: the editor gives no problems here.");
  }
  const wanted = request.path.trim();
  const target = wanted === "" ? undefined : await resolvePath(deps.fs, deps.roots, wanted);
  const isFile = target !== undefined && (await deps.fs.stat(target.absolute)).kind === "file";
  const raw = isFile ? source.ofFile(target.absolute) : source.all();
  const where = target === undefined ? "." : target.display;
  // The note and the log count what the model reads: the problems the filter keeps.
  const found = (await inWorkspace(deps.fs, deps.roots, raw)).filter(
    (problem) =>
      (isFile || isUnder(problem.display, where)) && keeps(request.filter, problem.severity),
  );
  const counts = problemCounts(found);
  // Which open files the editor checked here: the listing names them, the others are unknown.
  const checked = (await checkedIn(deps.fs, deps.roots, source.checked())).filter((display) =>
    isFile ? display === where : isUnder(display, where),
  );
  return {
    status: "done",
    result: listingText(where, found, request.filter, deps.maxResultChars, {
      file: isFile,
      checked,
    }),
    note: TOOL_NOTES.problems(counts.errors, counts.problems, checked.length),
    problems: counts,
  };
}

/**
 * Lot P4c: what an applied edit's result adds of the editor's problems in its file, after the
 * editor's next report (bounded wait, cut short by Stop); empty without a source or a problem.
 */
async function problemsAfterEdit(
  absolute: string,
  display: string,
  deps: ToolDeps,
): Promise<{ text: string; counts?: { problems: number; errors: number } }> {
  const source = deps.problems;
  if (source === undefined) {
    return { text: "" };
  }
  await source.nextReport(absolute, PROBLEMS_SETTLE_MS, PROBLEMS_WAIT_MS, deps.signal);
  const found = await inWorkspace(deps.fs, deps.roots, source.ofFile(absolute));
  const text = afterEditText(display, found);
  return { text, counts: problemCounts(found) };
}

async function proposeEdit(
  request: Extract<ToolRequest, { tool: "propose_edit" }>,
  deps: ToolDeps,
): Promise<ToolOutcome> {
  if (deps.planMode === true) {
    return failure("plan_mode", PLAN_MODE_RESULT);
  }
  // Lot R6 (D-151): with `inventedLeftOutText`, the forms of the note a model invents too.
  const invented = deps.inventedLeftOutText === true;
  if (
    deps.refuseLeftOutText === true &&
    (isLeftOutText(request.oldText, invented) || isLeftOutText(request.newText, invented))
  ) {
    return failure("invalid_arguments", LEFT_OUT_EDIT_RESULT);
  }
  const target = await resolvePath(deps.fs, deps.roots, request.path, true);
  const read = target.exists ? await readWorkspaceText(deps.fs, target.absolute) : undefined;
  const current = read?.text;
  // Lot P5c: the model reads and writes plain line ends; the file keeps its own.
  const newText = withLineEndsOf(current, request.newText);
  // Lot P8e (D-099): a file that is not UTF-8 keeps its encoding, or the edit is not made.
  const lost = read === undefined ? [] : unwritable(newText, read.encoding);
  if (read !== undefined && lost.length > 0) {
    return failure("not_applied", unwritableResult(read.encoding, lost));
  }
  const wholeFile = deps.wholeFileEdits === true;
  // Lot R4 (step 4d): a whole file is never replaced by the panel's own note, switch or not.
  if (wholeFile && request.oldText === "" && isLeftOutText(request.newText, invented)) {
    return failure("invalid_arguments", LEFT_OUT_EDIT_RESULT);
  }
  const plan = planEdit(current, withLineEndsOf(current, request.oldText), newText, wholeFile);
  if (!plan.ok) {
    // Lot R6 (D-151): the same text sent twice is told its way out.
    return failure(
      plan.reason,
      plan.reason === "no_change" && deps.sameTextsAdvice === true
        ? sameTextsResult(wholeFile)
        : REFUSALS[plan.reason],
    );
  }
  const decision = await deps.proposeEdit({
    absolute: target.absolute,
    display: target.display,
    kind: plan.kind,
    before: plan.before,
    after: plan.after,
    start: plan.start,
    end: plan.end,
    newText,
    ...(read === undefined || read.encoding === "utf8" || read.encoding === "utf8bom"
      ? {}
      : { encoding: read.encoding }),
  });
  if (typeof decision === "object") {
    const problems = await problemsAfterEdit(target.absolute, target.display, deps);
    const told = reviewResult(target.display, decision.review);
    const { proposed, applied, refused, corrected } = reviewOutcome(decision.review);
    return {
      status: "accepted",
      result: problems.text === "" ? told : `${told}\n${problems.text}`,
      note: TOOL_NOTES.reviewed(applied, proposed, corrected.length),
      review: { changes: proposed, refused: refused.length, corrected: corrected.length },
      ...(problems.counts === undefined ? {} : { problems: problems.counts }),
    };
  }
  switch (decision) {
    case "applied":
    case "applied_at_once": {
      // Lot P4c: the errors the editor then reports in the file follow, when it gives them.
      const after = await problemsAfterEdit(target.absolute, target.display, deps);
      const applied =
        decision === "applied"
          ? `The user accepted the edit: it was applied to ${target.display}.`
          : `The edit was applied to ${target.display}.`;
      return {
        status: "accepted",
        result: after.text === "" ? applied : `${applied}\n${after.text}`,
        note: decision === "applied" ? TOOL_NOTES.accepted : TOOL_NOTES.appliedAtOnce,
        ...(after.counts === undefined ? {} : { problems: after.counts }),
      };
    }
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

// --- Lot P7f (D-093): delete a file, move a file, rename a name in every file ---------------------

/** Lot P7f: a file the agent may not delete (`modes.pathRisk`): the user does it. */
export const PROTECTED_FILE_RESULT =
  "Not deleted: this file may hold secrets, or belongs to the repository's internals, the editor's settings or the agent's instructions. Ask the user to delete it themselves.";
/** Lot P7f: no language service could rename the name. */
export const NO_RENAME_RESULT =
  "Not available: no language service can rename this name here. Use search_text to find each use, then propose_edit to change each one.";
/**
 * Lot P7f (D-093, measured): the editor's rename would keep the old name through an alias. Nothing
 * is changed: on the bench, an aliased rename followed by edits broke the project in 4 runs of 5,
 * and search with edits alone renamed it right in 5 of 5.
 */
export const ALIASED_RENAME_RESULT =
  "Not done: the editor's rename would keep the old name through an alias (for example in an export) instead of renaming its uses in the other files, so nothing was changed. Use search_text to find each use of the name, then propose_edit to change each one.";
/**
 * Lot P7f: the reminder of every move: the editor changes no other file. From its human test (18
 * December 2026): the first reminder named the whole path, which code rarely writes (`../src/cart`,
 * no extension), so the model found nothing and stopped with two paths broken; the reminder now
 * says how a path is written, and the moved file's own relative paths when its folder changed.
 */
export function movedReminder(from: string, to: string): string {
  const folderOf = (display: string): string => {
    const cut = Math.max(display.lastIndexOf("/"), display.lastIndexOf("\\"));
    return cut < 0 ? "." : display.slice(0, cut);
  };
  const own =
    folderOf(from) === folderOf(to)
      ? ""
      : ` The relative paths written in ${to} itself (its imports, includes or requires) now start from ${folderOf(to)}/, not ${folderOf(from)}/: check each one.`;
  return `No other file was changed. A file that loads ${from} usually writes it as a relative path and often without its extension, so a search for the whole path finds nothing: update every line below that refers to it with propose_edit, then run the tests if the project has them.${own}`;
}

/** Lot P7f: the name of a file without its folder and its last extension (`src/cart.js`: `cart`). */
export function fileStem(display: string): string {
  const name = display.slice(Math.max(display.lastIndexOf("/"), display.lastIndexOf("\\")) + 1);
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
}

/**
 * Lot P7f: the whole content of a file that is deleted or moved, read once: as UTF-8 whatever it
 * holds (for its digest), and whether it is text that can be written back by an undo.
 */
async function wholeFile(
  deps: ToolDeps,
  absolute: string,
): Promise<{ text: string; isText: boolean }> {
  const stat = await deps.fs.stat(absolute).catch(() => undefined);
  if (stat === undefined) {
    throw new WorkspaceError("not_found");
  }
  if (stat.kind !== "file") {
    throw new WorkspaceError("not_a_file");
  }
  if (stat.size > MAX_FILE_OPERATION_BYTES) {
    throw new WorkspaceError("too_large");
  }
  const bytes = await deps.fs.readFile(absolute).catch(() => undefined);
  if (bytes === undefined) {
    throw new WorkspaceError("unreadable");
  }
  try {
    return { text: decodeText(bytes), isText: true };
  } catch {
    return { text: new TextDecoder("utf-8").decode(bytes), isText: false };
  }
}

/** Lot P7f: the result of a file operation that was not done, by its decision. */
function notDone(decision: EditDecision, unchanged: string): ToolOutcome | undefined {
  if (typeof decision === "object" || decision === "applied" || decision === "applied_at_once") {
    return undefined;
  }
  switch (decision) {
    case "rejected":
      return {
        status: "rejected",
        result: `Rejected by the user: ${unchanged}. Ask the user what to do instead.`,
        note: TOOL_NOTES.rejected,
      };
    case "stopped":
      return { status: "stopped", result: DECISIONS.stopped, note: TOOL_NOTES.stopped };
    default:
      return failure(decision, DECISIONS[decision]);
  }
}

async function deleteFile(
  request: Extract<ToolRequest, { tool: "delete_file" }>,
  deps: ToolDeps,
): Promise<ToolOutcome> {
  if (deps.planMode === true || deps.fileOperation === undefined) {
    return failure("plan_mode", PLAN_MODE_RESULT);
  }
  const target = await resolvePath(deps.fs, deps.roots, request.path);
  if (target.display === ".") {
    return failure("not_a_file", REFUSALS.not_a_file);
  }
  if (pathRisk(target.display) !== undefined) {
    return failure("protected_file", PROTECTED_FILE_RESULT);
  }
  const file = await wholeFile(deps, target.absolute);
  const kept = file.isText && file.text.length <= MAX_CHECKPOINT_EDIT_CHARS;
  const decision = await deps.fileOperation({
    kind: "delete",
    absolute: target.absolute,
    display: target.display,
    text: file.text,
    kept,
  });
  return (
    notDone(decision, `${target.display} is still there`) ?? {
      status: "accepted",
      result: `The user accepted: ${target.display} was deleted.`,
      note: TOOL_NOTES.accepted,
    }
  );
}

async function moveFile(
  request: Extract<ToolRequest, { tool: "move_file" }>,
  deps: ToolDeps,
): Promise<ToolOutcome> {
  if (deps.planMode === true || deps.fileOperation === undefined) {
    return failure("plan_mode", PLAN_MODE_RESULT);
  }
  const from = await resolvePath(deps.fs, deps.roots, request.path);
  if (from.display === ".") {
    return failure("not_a_file", REFUSALS.not_a_file);
  }
  const file = await wholeFile(deps, from.absolute);
  const to = await resolvePath(deps.fs, deps.roots, request.to, true);
  if (to.exists || to.display === ".") {
    return failure(
      "target_exists",
      `Error: something already exists at ${to.display}. Choose a path that does not exist.`,
    );
  }
  const decision = await deps.fileOperation({
    kind: "move",
    absolute: from.absolute,
    display: from.display,
    to: to.absolute,
    toDisplay: to.display,
    text: file.text,
  });
  const done = notDone(decision, `${from.display} is still where it was`);
  if (done !== undefined) {
    return done;
  }
  const reminder =
    movedReminder(from.display, to.display) + (await usesOf(deps, fileStem(from.display)));
  return decision === "applied"
    ? {
        status: "accepted",
        result: `The user accepted: ${from.display} was moved to ${to.display}. ${reminder}`,
        note: TOOL_NOTES.accepted,
      }
    : {
        status: "accepted",
        result: `${from.display} was moved to ${to.display}. ${reminder}`,
        note: TOOL_NOTES.appliedAtOnce,
      };
}

/** Lot P7f: the most files named in the note of the uses a rename left. */
export const MAX_LEFT_FILES = 20;

/**
 * Lot P7f: the note after a rename when the old name is still a whole word somewhere in the
 * project. The editor's rename follows what its language service links: an export may keep its
 * name by an alias (VS Code's default for JavaScript and TypeScript), and files it does not link
 * are left. Empty when nothing is left, or the search could not tell.
 */
async function stillNamed(deps: ToolDeps, name: string): Promise<string> {
  try {
    const outcome = await searchText(deps.fs, deps.roots, `\\b${escapeRegex(name)}\\b`, "", {
      regex: true,
      filesOnly: true,
    });
    const files = outcome.files ?? [];
    if (files.length === 0) {
      return "";
    }
    const named = files.slice(0, MAX_LEFT_FILES).map((file) => file.display);
    const more = files.length > MAX_LEFT_FILES || outcome.more ? ", ..." : "";
    return `\n\n${name} is still written in ${files.length === 1 ? "1 file" : `${files.length} files`}: ${named.join(", ")}${more}. The language service did not link those uses to this name (an export may keep its old name through an alias, as in "${name}: ..."). If they are the same function, class or variable, update them with propose_edit.`;
  } catch {
    return "";
  }
}

/**
 * Lot P7f (D-093, measured): every line where a name is written as a whole word, after a rename the
 * editor would only have done by an alias, so that the model has the whole list to edit. Empty when
 * the search could not tell.
 */
async function usesOf(deps: ToolDeps, name: string): Promise<string> {
  try {
    const outcome = await searchText(deps.fs, deps.roots, `\\b${escapeRegex(name)}\\b`, "", {
      regex: true,
    });
    return `\n\nEvery line where ${name} is written now, to change one by one:\n${searchResult(outcome)}`;
  } catch {
    return "";
  }
}

/** Lot P7f: where a name starts on a line of a text, as a whole word; `undefined`: not there. */
export function nameOffset(text: string, line: number, name: string): number | undefined {
  let start = 0;
  for (let index = 1; index < line; index += 1) {
    const next = text.indexOf("\n", start);
    if (next < 0) {
      return undefined;
    }
    start = next + 1;
  }
  const end = text.indexOf("\n", start);
  const content = text.slice(start, end < 0 ? undefined : end);
  const word = /[\p{L}\p{N}_$]/u;
  for (let at = content.indexOf(name); at >= 0; at = content.indexOf(name, at + 1)) {
    const before = content[at - 1];
    const after = content[at + name.length];
    if (
      (before === undefined || !word.test(before)) &&
      (after === undefined || !word.test(after))
    ) {
      return start + at;
    }
  }
  return undefined;
}

async function renameSymbol(
  request: Extract<ToolRequest, { tool: "rename_symbol" }>,
  deps: ToolDeps,
): Promise<ToolOutcome> {
  if (deps.planMode === true || deps.fileOperation === undefined) {
    return failure("plan_mode", PLAN_MODE_RESULT);
  }
  const target = await resolvePath(deps.fs, deps.roots, request.path);
  const { text } = await readWorkspaceText(deps.fs, target.absolute);
  const offset = nameOffset(text, request.line, request.name);
  if (offset === undefined) {
    return failure(
      "name_not_found",
      `Error: ${request.name} is not on line ${request.line} of ${target.display}. Read the file, or call find_symbol, to find a line where it appears.`,
    );
  }
  if (deps.renameSymbol === undefined) {
    return failure("no_rename", NO_RENAME_RESULT);
  }
  const answer = await deps.renameSymbol(target.absolute, offset, request.newName);
  if (answer === "unsaved") {
    return failure("unsaved_changes", DECISIONS.unsaved_changes);
  }
  if (answer === "aliased") {
    return failure("no_rename", `${ALIASED_RENAME_RESULT}${await usesOf(deps, request.name)}`);
  }
  if (answer === "none" || answer.files.length === 0 || answer.files.length > MAX_RENAMED_FILES) {
    return failure("no_rename", NO_RENAME_RESULT);
  }
  // Every file of the rename must be inside the project, or none is changed.
  const files: RenamedFile[] = [];
  for (const file of answer.files) {
    const place = await resolvePath(deps.fs, deps.roots, file.absolute);
    files.push({ ...file, absolute: place.absolute, display: place.display });
  }
  files.sort((a, b) => (a.display < b.display ? -1 : a.display > b.display ? 1 : 0));
  const decision = await deps.fileOperation({
    kind: "rename",
    name: request.name,
    newName: request.newName,
    files,
  });
  const done = notDone(decision, "no file was changed");
  if (done !== undefined) {
    return done;
  }
  const lead = decision === "applied" ? "The user accepted: " : "";
  const list = files.map((file) => `- ${file.display}`).join("\n");
  const left = await stillNamed(deps, request.name);
  return {
    status: "accepted",
    result: `${lead}${request.name} was renamed to ${request.newName} in ${files.length === 1 ? "1 file" : `${files.length} files`}:\n${list}${left}`,
    note: decision === "applied" ? TOOL_NOTES.accepted : TOOL_NOTES.appliedAtOnce,
  };
}
