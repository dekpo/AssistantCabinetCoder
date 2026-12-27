/**
 * The thin VS Code adapter: the chat panel's registration, the editor side of its tools, secret
 * storage, commands and the status bar. Everything it calls is tested elsewhere; it holds no logic
 * of its own beyond wiring.
 */
import * as vscode from "vscode";
import {
  activeChanges,
  changeAtLine,
  changePlaces,
  isReviewable,
  replacementOf,
  reviewedText,
  type FileChanges,
} from "./changes";
import {
  checkConnection,
  getModels,
  postCompletion,
  stateFromCode,
  type ClientOptions,
  type ConnectionState,
  type ModelsResult,
} from "./client";
import { openChannel, type Channel } from "./channel";
import { createWebReader } from "./pages";
import { CabinetError, codeOf } from "./codes";
import {
  CompletionDesk,
  isLanguageOn,
  completionPlace,
  whyNotAsk,
  type CompletionModel,
} from "./completion";
import {
  MAX_COMMAND_CHARS,
  hookJudgement,
  parseListed,
  withHook,
  terminalKeeper,
  terminalNameFor,
  type CommandEnd,
  type CommandRunner,
  type UserTerminal,
  type UserTerminals,
} from "./commands";
import { createDesktopBridge, nodeDesktopFiles, openDesktopIndex } from "./desktop";
import {
  discoverServer,
  readSettingsFile,
  readTextFile,
  type NoServerReason,
  type Target,
} from "./discovery";
import {
  debounce,
  excludePatterns,
  isExcludedPath,
  readEnd,
  selectionLines,
  type EditorFacts,
} from "./editorcontext";
import type { SafePattern } from "./patterns";
import { MENU_EXCLUDE_GLOB, isGitIgnored } from "./fileindex";
import { readKey, removeKey, saveKey } from "./keys";
import { answerLanguageOf, parseDesktopLocale } from "./language";
import { documentName } from "./ledger";
import { CallLog, type CallRecord } from "./log";
import {
  describeCode,
  describeNoServer,
  describeProposalTitle,
  formatReport,
  PANEL,
  PROBLEMS_PANEL,
  PLAN_EDITOR,
  REVIEW_EDITOR,
  STATUS_LABELS,
  STATUS_TOOLTIP,
  isPlainNetworkAddress,
  statusTooltip,
  CODE_PANEL,
  COMPLETION_STATUS,
  HOOK_MANAGE,
  describeHookRefusal,
  INPLACE_PANEL,
  MEMORY_PANEL,
  PROGRAM_COMMAND_REFUSALS,
  PROGRAM_MANAGE,
  REPOSITORY_PANEL,
  SKILL_PANEL,
  TERMINAL_NAME,
  UI,
} from "./messages";
import { McpFailure, ProgramBook, ProgramDesk, programTools } from "./mcp";
import {
  MAX_PROGRAMS,
  PROPOSING_FILES,
  checkLaunch,
  commandLine,
  cutDescription,
  freeName,
  isListed,
  isProgramName,
  knownTools,
  parseEnvironment,
  parseProposals,
  proposalDigest,
  splitCommandLine,
  switched,
  ticksLeft,
  unusable,
  withTicks,
  without,
  type ListedTool,
  type ProgramEntry,
  type ProposedProgram,
} from "./programs";
import { FileStore } from "./store";
import {
  MAX_INPLACE_CHARS,
  continueText,
  fenceFor,
  functionAround,
  inPlaceDesk,
  inPlaceProposal,
  instructionOf,
  readInPlaceAnswer,
  wholeLines,
  type InPlaceEnd,
  type InPlacePart,
  type OutlineEntry,
} from "./inplace";
import { referencesFor, workingPath } from "./mentions";
import { MAX_REMEMBERED_CHARS, withRemembered, type RememberPlace } from "./memory";
import {
  EXTENSION_SKILLS_FOLDER,
  PROJECT_SKILL_FOLDERS,
  parseSkillsOff,
  readSkills,
  skillChoices,
  skillsOffAfter,
  type SkillSource,
} from "./skills";
import { isMode, planRecordUndo, planUndo, type AppliedEdit } from "./modes";
import {
  commandTerminal,
  desktopChannelPlaces,
  desktopPlaces,
  samePath,
  userSkillsFolder,
} from "./platform";
import { isProgressDisplay } from "./protocol";
import {
  SYMBOL_KINDS,
  type LanguageService,
  type ServiceLocation,
  type ServiceSymbol,
} from "./navigation";
import { COMMANDS_KEY, HOOKS_OFF_KEY, registerChatView } from "./panel";
import {
  PROBLEM_SEVERITIES,
  fixArguments,
  waitForQuiet,
  type EditorProblem,
  type ProblemSource,
} from "./problems";
import type {
  EditorSource,
  PickedImage,
  PlanDocuments,
  ReviewDesk,
  SessionResolution,
  SessionWorkspace,
} from "./session";
import { REPOSITORIES_FOLDER, repositoryRoot, type RepositoryLibrary } from "./repositories";
import { createTableEngine, type TableEngine } from "./tables";
import type { EditDecision, EditProposal, FileOperation, RenameAnswer, RenamedFile } from "./tools";
import { closeAgents, loadCaFile } from "./transport";
import {
  IMAGE_EXTENSIONS,
  MAX_IMAGE_BYTES,
  decodeFile,
  decodeText,
  nodeWorkspaceFs,
  type WorkspaceFs,
} from "./workspace";
import { unwritable, type TextEncoding } from "./encoding";

/**
 * The attach button of the panel (Lot P2a): the editor's file dialog, filtered to the four image
 * types, and the chosen files read here, size first. Their type is checked on the bytes by the
 * session; no file name or path goes anywhere.
 */
async function pickImages(): Promise<PickedImage[]> {
  const extensions = [...new Set([...Object.values(IMAGE_EXTENSIONS), "jpeg"])];
  const picked = await vscode.window.showOpenDialog({
    canSelectMany: true,
    canSelectFiles: true,
    canSelectFolders: false,
    title: PANEL.attachDialogTitle,
    openLabel: PANEL.attachDialogButton,
    filters: { [PANEL.image]: extensions },
  });
  const out: PickedImage[] = [];
  for (const uri of picked ?? []) {
    try {
      const stat = await vscode.workspace.fs.stat(uri);
      if (stat.size > MAX_IMAGE_BYTES) {
        out.push({ refused: "too_large" });
        continue;
      }
      out.push({ bytes: await vscode.workspace.fs.readFile(uri) });
    } catch {
      out.push({ refused: "unreadable" });
    }
  }
  return out;
}

const PREFIX = "assistantCabinetCoder";
/** Lot P8b (D-094): the skills switched off in Manage, for this workspace (names only). */
const SKILLS_OFF_KEY = `${PREFIX}.skillsOff`;
/**
 * Lot P7j (D-114): the versions of a project's proposing files already said, for this workspace
 * (digests only, the last 20).
 */
const PROPOSALS_KEY = `${PREFIX}.programProposals`;
/** Lot P7j: a proposing file larger than this is not read. */
const MAX_PROPOSAL_BYTES = 1024 * 1024;
/**
 * Lot P8g (D-102): the user's own rules, for every project, in the extension's global storage: no
 * other assistant shares a place for them (read 20 December 2026: Codex `~/.codex/AGENTS.md`, VS
 * Code's Copilot `~/.copilot/`, VS Code's own in its profile).
 */
const USER_RULES_FILE = "my-rules.md";
/** Lot P8g: the most of the user's rules file read (the memory's own bound is smaller). */
const MAX_USER_RULES_BYTES = 262_144;
/** The settings `resolve` reads: a change of one of them asks the server's model list again. */
const SERVER_SETTINGS = ["serverUrl", "caFile", "autoDiscover", "requestTimeoutSeconds"];
/** Lot P2g: the settings of the editor's context; a change draws the pill again. */
const CONTEXT_SETTINGS = ["attachOpenFile", "attachSelection"];
const COMMANDS = {
  manage: `${PREFIX}.manage`,
  setKey: `${PREFIX}.setKey`,
  clearKey: `${PREFIX}.clearKey`,
  selectCaFile: `${PREFIX}.selectCaFile`,
  testConnection: `${PREFIX}.testConnection`,
  showOutput: `${PREFIX}.showOutput`,
  insertReference: `${PREFIX}.insertReference`,
  addToChat: `${PREFIX}.addToChat`,
  fixWith: `${PREFIX}.fixWith`,
  // Lot P4d: the reference's Focus Input and its opt-in key for a new conversation.
  focusInput: `${PREFIX}.focusInput`,
  newConversation: `${PREFIX}.newConversation`,
  // Lot P6b: a dictation started, or finished, from the keyboard.
  dictate: `${PREFIX}.dictate`,
  // Lot P5c: the review of a proposed edit in its diff, and the conversation's changes.
  acceptEdit: `${PREFIX}.acceptEdit`,
  rejectEdit: `${PREFIX}.rejectEdit`,
  acceptChange: `${PREFIX}.acceptChange`,
  rejectChange: `${PREFIX}.rejectChange`,
  reviewChanges: `${PREFIX}.reviewChanges`,
  // Lot P8f: a comment put on a line of a plan's document, and its removal.
  planComment: `${PREFIX}.planComment`,
  planCommentDelete: `${PREFIX}.planCommentDelete`,
  // Lot P8h: the edit in place, and Escape while it is written.
  editSelection: `${PREFIX}.editSelection`,
  stopEdit: `${PREFIX}.stopEdit`,
  // Lot P8i: the conversation of the shown tab as a Markdown file.
  exportConversation: `${PREFIX}.exportConversation`,
  // Lot P8j: the keyboard to the heading of the last answer.
  goToLastAnswer: `${PREFIX}.goToLastAnswer`,
  // Lot P7i: the click on the status bar's mark of completion while typing.
  toggleCompletion: `${PREFIX}.toggleCompletion`,
} as const;

/** Lot P8i (D-104): VS Code's own extension that draws a `mermaid` block (1.104 and later). */
const MERMAID_EXTENSION = "vscode.mermaid-markdown-features";

/** Lot P8i: the fences' short words that are not the editor's language ids. */
const FENCE_LANGUAGES: Readonly<Record<string, string>> = {
  js: "javascript",
  ts: "typescript",
  py: "python",
  sh: "shellscript",
  bash: "shellscript",
  zsh: "shellscript",
  shell: "shellscript",
  ps1: "powershell",
  pwsh: "powershell",
  cs: "csharp",
  "c#": "csharp",
  rs: "rust",
  yml: "yaml",
  md: "markdown",
  golang: "go",
};

/** Lot P8i: the editor's language for a fence's word, plain text when it knows none. */
async function editorLanguageId(fence: string): Promise<string> {
  const word = fence.toLowerCase();
  const id = FENCE_LANGUAGES[word] ?? word;
  const known = await vscode.languages.getLanguages();
  return id !== "" && known.includes(id) ? id : "plaintext";
}

/** Lot P8h: the editor's severities in words, for the problems of an edit in place. */
const SEVERITY_WORDS: readonly string[] = ["error", "warning", "information", "hint"];

/** Lot P8h: the editor's outline as `inplace.functionAround` reads it. */
function outlineOf(symbols: readonly ServiceSymbol[]): OutlineEntry[] {
  return symbols.map((symbol) => ({
    kind: SYMBOL_KINDS[symbol.kind] ?? "symbol",
    startLine: symbol.startLine,
    endLine: symbol.endLine,
    children: outlineOf(symbol.children ?? []),
  }));
}

/**
 * Lot P2g: the patterns of the editor's `files.exclude` and `search.exclude`, read only (the
 * owner's answer of 6 December 2026: the extension reads these two sections, never changes them).
 */
function readExcludes(): SafePattern[] {
  return excludePatterns([
    vscode.workspace.getConfiguration("files").get<unknown>("exclude"),
    vscode.workspace.getConfiguration("search").get<unknown>("exclude"),
  ]);
}

/** Lot P6a: whether the editor's path and the disk's name the same file on this system. */
function isSame(fsPath: string, absolute: string): boolean {
  return samePath(fsPath, absolute, process.platform);
}

/** Lot P4c: a diagnostic's code as text (a number, a word, or a code with a link). */
function codeText(code: vscode.Diagnostic["code"]): string | undefined {
  const value = typeof code === "object" && code !== null ? code.value : code;
  return value === undefined ? undefined : String(value);
}

/** Lot P4c: one of the editor's diagnostics as the module `problems` reads it. */
function toProblem(absolute: string, diagnostic: vscode.Diagnostic): EditorProblem {
  return {
    absolute,
    line: diagnostic.range.start.line,
    character: diagnostic.range.start.character,
    severity: PROBLEM_SEVERITIES[diagnostic.severity] ?? "information",
    source: diagnostic.source,
    code: codeText(diagnostic.code),
    message: diagnostic.message,
  };
}

/**
 * Lot P4c (D-067): the editor's problems, read only (`languages.getDiagnostics`), of files on disk;
 * the wait for its next report on a file follows `onDidChangeDiagnostics`.
 */
function editorProblems(): ProblemSource {
  return {
    ofFile: (absolute) =>
      vscode.languages
        .getDiagnostics(vscode.Uri.file(absolute))
        .map((diagnostic) => toProblem(absolute, diagnostic)),
    all: () =>
      vscode.languages
        .getDiagnostics()
        .filter(([uri]) => uri.scheme === "file")
        .flatMap(([uri, diagnostics]) =>
          diagnostics.map((diagnostic) => toProblem(uri.fsPath, diagnostic)),
        ),
    // The files open in a tab (a diff shows its modified side), the ones the editor checks.
    checked: () =>
      vscode.window.tabGroups.all
        .flatMap((group) => group.tabs)
        .flatMap((tab) =>
          tab.input instanceof vscode.TabInputText
            ? [tab.input.uri]
            : tab.input instanceof vscode.TabInputTextDiff
              ? [tab.input.modified]
              : [],
        )
        .filter((uri) => uri.scheme === "file")
        .map((uri) => uri.fsPath),
    nextReport: (absolute, settleMs, maxMs, signal) =>
      waitForQuiet(
        (listener) => {
          const subscription = vscode.languages.onDidChangeDiagnostics((event) => {
            if (event.uris.some((uri) => uri.scheme === "file" && isSame(uri.fsPath, absolute))) {
              listener();
            }
          });
          return () => subscription.dispose();
        },
        settleMs,
        maxMs,
        signal,
      ),
  };
}

/**
 * Lot P4c, **Fix with Cabinet Coder**: one quick fix (the light bulb) on the errors and warnings
 * of a file on disk under the cursor, unless `showFixActions` is off (read at each request, so the
 * setting takes effect at once). Its command carries the problems; it fills the composer and
 * sends nothing.
 */
function fixActions(): vscode.CodeActionProvider {
  return {
    provideCodeActions: (document, _range, context) => {
      if (
        document.uri.scheme !== "file" ||
        !vscode.workspace.getConfiguration(PREFIX).get<boolean>("showFixActions", true)
      ) {
        return [];
      }
      const chosen = context.diagnostics.filter(
        (diagnostic) =>
          diagnostic.severity === vscode.DiagnosticSeverity.Error ||
          diagnostic.severity === vscode.DiagnosticSeverity.Warning,
      );
      if (chosen.length === 0) {
        return [];
      }
      const action = new vscode.CodeAction(PROBLEMS_PANEL.fixWith, vscode.CodeActionKind.QuickFix);
      action.diagnostics = chosen;
      action.command = {
        command: COMMANDS.fixWith,
        title: PROBLEMS_PANEL.fixWith,
        arguments: [chosen.map((diagnostic) => toProblem(document.uri.fsPath, diagnostic))],
      };
      return [action];
    },
  };
}

/**
 * Lot P2g: the active text editor as the session needs it: a file on disk or a new document (an
 * output pane, a diff's left side or another scheme gives nothing), its selection's lines and, only
 * when asked, a bounded part of its text. Nothing of it is kept here.
 */
function editorSource(excluded: (relative: string) => boolean): EditorSource {
  return {
    facts: (selectionChars) => {
      const editor = vscode.window.activeTextEditor;
      const document = editor?.document;
      if (editor === undefined || document === undefined) {
        return undefined;
      }
      const scheme = document.uri.scheme;
      if (scheme !== "file" && scheme !== "untitled") {
        return undefined;
      }
      const selection = editor.selection;
      const facts: EditorFacts = {
        name: document.fileName,
        untitled: document.isUntitled,
        languageId: document.languageId,
        lineCount: document.lineCount,
        cursorLine: selection.active.line + 1,
        dirty: document.isDirty,
        ...(scheme === "file" ? { absolute: document.uri.fsPath } : {}),
      };
      if (!selection.isEmpty) {
        const lines = selectionLines(selection.start, selection.end);
        const end = readEnd(selection.start, selection.end);
        facts.selection = {
          ...lines,
          ...(selectionChars === undefined
            ? {}
            : {
                text: document
                  .getText(
                    new vscode.Range(selection.start, new vscode.Position(end.line, end.character)),
                  )
                  .slice(0, selectionChars),
              }),
        };
      }
      return facts;
    },
    settings: () => {
      const config = vscode.workspace.getConfiguration(PREFIX);
      return {
        attachOpenFile: config.get<boolean>("attachOpenFile", true) !== false,
        attachSelection: config.get<boolean>("attachSelection", true) !== false,
      };
    },
    excluded,
  };
}

/**
 * Lot P2g, Add to Chat: the addresses of what was right-clicked. The Explorer gives the clicked
 * item and the whole selection; Source Control gives the changed files chosen (each with its
 * address). Only addresses leave here; the session reads none of them as a name to log.
 */
function urisOf(args: readonly unknown[]): string[] {
  const [first, all] = args;
  if (Array.isArray(all) && all.length > 0 && all.every((item) => item instanceof vscode.Uri)) {
    return (all as vscode.Uri[]).map((uri) => uri.toString());
  }
  if (first instanceof vscode.Uri) {
    return [first.toString()];
  }
  const found = new Set<string>();
  for (const item of args.flat()) {
    if (typeof item === "object" && item !== null && "resourceUri" in item) {
      const uri = (item as { resourceUri: unknown }).resourceUri;
      if (uri instanceof vscode.Uri) {
        found.add(uri.toString());
      }
    }
  }
  return [...found];
}

type Resolved =
  { ok: true; target: Target; options: ClientOptions } | { ok: false; reason: NoServerReason };

function toSignal(token: vscode.CancellationToken): AbortSignal {
  const controller = new AbortController();
  if (token.isCancellationRequested) {
    controller.abort();
  } else {
    token.onCancellationRequested(() => controller.abort());
  }
  return controller.signal;
}

/** The scheme of the documents, held in memory only, that show a proposed change in the diff view. */
const PROPOSAL_SCHEME = "assistant-cabinet-coder-proposal";

/** Lot P5c: the texts of those documents that stay once their diff is left (the newest). */
const MAX_ORIGINALS = 60;

/**
 * Lot P5c (D-075): the documents of the diffs, held in memory: the right side of a proposal, which
 * the user may correct, and read-only texts (an empty left side, a file as it was). Nothing reaches
 * the disk: saving such a document only tells the editor that it is saved. Lot P9a (D-128): the
 * bytes are plain UTF-8, without the mark that made the status bar say "UTF-8 with BOM", and each
 * document is opened as UTF-8 before it is shown (`open`), so that no encoding setting of the user
 * changes the text.
 */
function memoryDocuments(): {
  provider: vscode.FileSystemProvider;
  set(uri: vscode.Uri, text: string, readOnly?: boolean): void;
  forget(uri: vscode.Uri): void;
  open(...uris: vscode.Uri[]): Promise<void>;
} {
  const kept = new Map<string, { bytes: Uint8Array; readOnly: boolean; mtime: number }>();
  const changed = new vscode.EventEmitter<vscode.FileChangeEvent[]>();
  const find = (uri: vscode.Uri): { bytes: Uint8Array; readOnly: boolean; mtime: number } => {
    const found = kept.get(uri.toString());
    if (found === undefined) {
      throw vscode.FileSystemError.FileNotFound(uri);
    }
    return found;
  };
  const refuse = (): never => {
    throw vscode.FileSystemError.NoPermissions();
  };
  return {
    provider: {
      onDidChangeFile: changed.event,
      watch: () => ({ dispose: () => undefined }),
      stat: (uri) => {
        const { bytes, readOnly, mtime } = find(uri);
        return {
          type: vscode.FileType.File,
          ctime: 0,
          mtime,
          size: bytes.length,
          ...(readOnly ? { permissions: vscode.FilePermission.Readonly } : {}),
        };
      },
      readFile: (uri) => find(uri).bytes,
      readDirectory: () => [],
      createDirectory: refuse,
      writeFile: (uri, bytes) => {
        const found = find(uri);
        kept.set(uri.toString(), { ...found, bytes, mtime: found.mtime + 1 });
      },
      delete: refuse,
      rename: refuse,
    },
    set: (uri, text, readOnly = false) => {
      kept.set(uri.toString(), {
        bytes: new TextEncoder().encode(text),
        readOnly,
        mtime: kept.get(uri.toString())?.mtime ?? 1,
      });
    },
    forget: (uri) => void kept.delete(uri.toString()),
    open: async (...uris) => {
      for (const uri of uris) {
        if (kept.has(uri.toString())) {
          // An open document keeps its encoding; a refusal (a dirty one) leaves it as it is.
          await vscode.workspace.openTextDocument(uri, { encoding: "utf8" }).then(
            () => undefined,
            () => undefined,
          );
        }
      }
    },
  };
}

/** Lot P8f (D-100): the scheme of the plans' documents, held in memory only. */
const PLAN_SCHEME = "assistant-cabinet-coder-plan";
/** Lot P8f: how long the text of a plan rests before it is saved in memory and the panel told. */
const PLAN_SETTLE_MS = 300;

/** Lot P8f: a plan opened beside the panel: its document, its comments, and whom to tell. */
interface OpenPlan {
  uri: vscode.Uri;
  text: string;
  threads: Set<vscode.CommentThread>;
  changed: () => void;
  timer?: ReturnType<typeof setTimeout>;
}

/**
 * Lot P8f (D-100): a plan as a document beside the panel, writable, with the editor's comments on
 * its lines. Nothing reaches the disk: the text is saved in memory as it is typed (so closing its
 * tab asks nothing), and the comments live in the editor until Start or Ask for a new plan.
 */
function planDocuments(): { plans: PlanDocuments; registration: vscode.Disposable } {
  const documents = memoryDocuments();
  const opened = new Map<string, OpenPlan>();
  const controller = vscode.comments.createCommentController(
    `${PREFIX}.plan`,
    PLAN_EDITOR.controller,
  );
  controller.options = { prompt: PLAN_EDITOR.prompt, placeHolder: PLAN_EDITOR.placeholder };
  let counter = 0;

  const entryOf = (uri: vscode.Uri | undefined): OpenPlan | undefined =>
    uri === undefined
      ? undefined
      : [...opened.values()].find((entry) => entry.uri.toString() === uri.toString());
  const documentOf = (uri: vscode.Uri): vscode.TextDocument | undefined =>
    vscode.workspace.textDocuments.find((each) => each.uri.toString() === uri.toString());

  controller.commentingRangeProvider = {
    provideCommentingRanges: (document) =>
      entryOf(document.uri) === undefined
        ? []
        : [new vscode.Range(0, 0, Math.max(0, document.lineCount - 1), 0)],
  };

  /** The text rests: it is saved in memory (the tab is never dirty) and the panel is told. */
  function settle(entry: OpenPlan): void {
    clearTimeout(entry.timer);
    entry.timer = setTimeout(() => {
      const document = documentOf(entry.uri);
      if (document?.isDirty === true) {
        void document.save().then(undefined, () => undefined);
      }
      entry.changed();
    }, PLAN_SETTLE_MS);
  }

  function bodyText(body: string | vscode.MarkdownString): string {
    return typeof body === "string" ? body : body.value;
  }

  const plans: PlanDocuments = {
    show: async (key, text, changed) => {
      let entry = opened.get(key);
      if (entry === undefined) {
        counter += 1;
        const uri = vscode.Uri.from({
          scheme: PLAN_SCHEME,
          path: `/${documentName(key)}`,
          query: `${counter}`,
        });
        documents.set(uri, text);
        entry = { uri, text, threads: new Set(), changed };
        opened.set(key, entry);
      } else {
        entry.changed = changed;
      }
      const document = await vscode.workspace.openTextDocument(entry.uri, { encoding: "utf8" });
      await vscode.window.showTextDocument(document, {
        viewColumn: vscode.ViewColumn.Beside,
        preview: false,
      });
    },
    read: (key) => {
      const entry = opened.get(key);
      if (entry === undefined) {
        return undefined;
      }
      const comments = [...entry.threads].flatMap((thread) =>
        thread.comments.map((comment) => ({
          line: (thread.range?.start.line ?? 0) + 1,
          text: bodyText(comment.body),
        })),
      );
      return { text: documentOf(entry.uri)?.getText() ?? entry.text, comments };
    },
    close: async (key) => {
      const entry = opened.get(key);
      if (entry === undefined) {
        return;
      }
      opened.delete(key);
      clearTimeout(entry.timer);
      for (const thread of entry.threads) {
        thread.dispose();
      }
      const document = documentOf(entry.uri);
      if (document?.isDirty === true) {
        await document.save();
      }
      const tabs = vscode.window.tabGroups.all
        .flatMap((group) => group.tabs)
        .filter(
          (tab) =>
            tab.input instanceof vscode.TabInputText &&
            tab.input.uri.toString() === entry.uri.toString(),
        );
      if (tabs.length > 0) {
        await vscode.window.tabGroups.close(tabs, true);
      }
      documents.forget(entry.uri);
    },
  };

  // A window closed while a plan was open: its document has nothing to show any more.
  const stale = vscode.window.tabGroups.all
    .flatMap((group) => group.tabs)
    .filter(
      (tab) => tab.input instanceof vscode.TabInputText && tab.input.uri.scheme === PLAN_SCHEME,
    );
  for (const tab of stale) {
    documents.set((tab.input as vscode.TabInputText).uri, "", true);
  }
  if (stale.length > 0) {
    void vscode.window.tabGroups.close(stale, true).then(undefined, () => undefined);
  }

  const registration = vscode.Disposable.from(
    vscode.workspace.registerFileSystemProvider(PLAN_SCHEME, documents.provider, {
      isCaseSensitive: true,
    }),
    controller,
    vscode.workspace.onDidChangeTextDocument((event) => {
      const entry = entryOf(event.document.uri);
      if (entry !== undefined && event.contentChanges.length > 0) {
        entry.text = event.document.getText();
        settle(entry);
      }
    }),
    // The comment written in a thread's box, on a line of a plan.
    vscode.commands.registerCommand(COMMANDS.planComment, (reply: vscode.CommentReply) => {
      const entry = entryOf(reply?.thread?.uri);
      if (entry === undefined || reply.text.trim() === "") {
        return;
      }
      const thread = reply.thread;
      thread.comments = [
        ...thread.comments,
        {
          body: reply.text,
          mode: vscode.CommentMode.Preview,
          author: { name: PLAN_EDITOR.author },
          contextValue: "planComment",
        },
      ];
      thread.collapsibleState = vscode.CommentThreadCollapsibleState.Expanded;
      entry.threads.add(thread);
      settle(entry);
    }),
    vscode.commands.registerCommand(COMMANDS.planCommentDelete, (target: vscode.Comment) => {
      for (const entry of opened.values()) {
        for (const thread of entry.threads) {
          if (!thread.comments.includes(target)) {
            continue;
          }
          thread.comments = thread.comments.filter((comment) => comment !== target);
          if (thread.comments.length === 0) {
            entry.threads.delete(thread);
            thread.dispose();
          }
          settle(entry);
          return;
        }
      }
    }),
  );
  return { plans, registration };
}

/** Lot P5c: a proposal shown in a diff: its two sides, its review and the bars under its changes. */
interface ProposalView {
  proposal: EditProposal;
  left: vscode.Uri;
  right: vscode.Uri;
  desk?: ReviewDesk;
  bars: Map<number, vscode.CommentThread>;
  /** The extension itself is changing the right side: that is not the user's typing. */
  writing: boolean;
  closing: boolean;
  /** The changes of the right side, one after the other. */
  work: Promise<void>;
}

/**
 * Lot P5c (D-075): the diff of a proposed edit, change by change, as the reference shows it: a bar
 * under each change with Accept and Reject, the same for the whole edit in the title, and the right
 * side that the user may correct; saving it accepts the edit. The session holds the review and
 * decides; here each gesture is passed on, and the diff follows.
 */
function proposalDiffs(): {
  show: SessionWorkspace["showProposal"];
  update(proposal: EditProposal): Promise<void>;
  close(proposal: EditProposal): Promise<void>;
  showFiles(files: readonly FileChanges[]): Promise<void>;
  showRename(files: readonly RenamedFile[]): Promise<void>;
  registration: vscode.Disposable;
} {
  const documents = memoryDocuments();
  const views = new Map<EditProposal, ProposalView>();
  const originals: vscode.Uri[] = [];
  const controller = vscode.comments.createCommentController(
    `${PREFIX}.changes`,
    REVIEW_EDITOR.controller,
  );
  let counter = 0;

  function uriOf(display: string, side: string): vscode.Uri {
    counter += 1;
    return vscode.Uri.from({
      scheme: PROPOSAL_SCHEME,
      path: `/${display.replace(/\\/g, "/")}`,
      query: `${side}-${counter}`,
    });
  }

  function viewOf(proposal: EditProposal): ProposalView {
    const known = views.get(proposal);
    if (known !== undefined) {
      return known;
    }
    const right = uriOf(proposal.display, "proposal");
    documents.set(right, proposal.after);
    let left = vscode.Uri.file(proposal.absolute);
    if (proposal.kind === "create") {
      left = uriOf(proposal.display, "empty");
      documents.set(left, "", true);
    } else if (proposal.encoding !== undefined) {
      // Lot P8e (D-099): the editor might read the file in another encoding; the text as read is shown.
      left = uriOf(proposal.display, "original");
      documents.set(left, proposal.before, true);
    }
    const view: ProposalView = {
      proposal,
      left,
      right,
      bars: new Map(),
      writing: false,
      closing: false,
      work: Promise.resolve(),
    };
    views.set(proposal, view);
    return view;
  }

  const viewAt = (uri: vscode.Uri | undefined): ProposalView | undefined =>
    uri === undefined
      ? undefined
      : [...views.values()].find((view) => view.right.toString() === uri.toString());

  const documentOf = (uri: vscode.Uri): vscode.TextDocument | undefined =>
    vscode.workspace.textDocuments.find((each) => each.uri.toString() === uri.toString());

  /** The lines of a change in the right side; a removal stands at the line before it. */
  function rangeOf(view: ProposalView, id: number): vscode.Range | undefined {
    const review = view.desk?.review;
    const change = review?.changes.find((each) => each.id === id);
    if (review === undefined || change === undefined) {
      return undefined;
    }
    const first = (changePlaces(review).get(id) ?? change.line) - 1;
    const none = change.added === 0 || change.state === "refused";
    const from = none ? Math.max(0, first - 1) : first;
    return new vscode.Range(from, 0, none ? from : first + change.added - 1, 0);
  }

  /** The bars follow the review: one under each change still in the text, when there is a choice. */
  function drawBars(view: ProposalView): void {
    const review = view.desk?.review;
    const shown =
      review !== undefined && !view.closing && isReviewable(review) ? activeChanges(review) : [];
    for (const [id, bar] of view.bars) {
      if (!shown.some((change) => change.id === id)) {
        bar.dispose();
        view.bars.delete(id);
      }
    }
    for (const change of shown) {
      const range = rangeOf(view, change.id);
      if (range === undefined) {
        continue;
      }
      const comments: vscode.Comment[] = [
        {
          author: { name: REVIEW_EDITOR.author },
          body: "",
          mode: vscode.CommentMode.Preview,
          label: REVIEW_EDITOR.bar(change.added, change.removed, change.state === "kept"),
        },
      ];
      const known = view.bars.get(change.id);
      if (known === undefined) {
        const bar = controller.createCommentThread(view.right, range, comments);
        bar.canReply = false;
        bar.collapsibleState = vscode.CommentThreadCollapsibleState.Expanded;
        view.bars.set(change.id, bar);
        continue;
      }
      if (known.range?.isEqual(range) !== true) {
        known.range = range;
      }
      if (known.comments[0]?.label !== comments[0]?.label) {
        known.comments = comments;
      }
    }
  }

  /** Makes the right side the text the review leaves, when a choice was made elsewhere than in it. */
  async function follow(view: ProposalView): Promise<void> {
    const { desk } = view;
    if (desk === undefined || view.closing) {
      return;
    }
    const text = reviewedText(desk.review);
    const document = documentOf(view.right);
    if (document === undefined) {
      documents.set(view.right, text);
    } else if (document.getText() !== text) {
      documents.set(view.right, text);
      const change = replacementOf(document.getText(), text);
      const edit = new vscode.WorkspaceEdit();
      edit.replace(
        view.right,
        new vscode.Range(document.positionAt(change.start), document.positionAt(change.end)),
        change.text,
      );
      view.writing = true;
      try {
        await vscode.workspace.applyEdit(edit);
      } finally {
        view.writing = false;
      }
      // What the diff shows is what is accepted, whatever was typed meanwhile.
      if (document.getText() !== reviewedText(desk.review)) {
        desk.typed(document.getText());
      }
    }
    drawBars(view);
  }

  async function closeTabs(keep: (right: vscode.Uri) => boolean): Promise<void> {
    const tabs = vscode.window.tabGroups.all
      .flatMap((group) => group.tabs)
      .filter(
        (tab) =>
          tab.input instanceof vscode.TabInputTextDiff &&
          tab.input.modified.scheme === PROPOSAL_SCHEME &&
          !keep(tab.input.modified),
      );
    for (const tab of tabs) {
      // A corrected side is saved first (in memory), so that the editor asks nothing.
      const document = documentOf((tab.input as vscode.TabInputTextDiff).modified);
      if (document?.isDirty === true) {
        await document.save();
      }
    }
    if (tabs.length > 0) {
      await vscode.window.tabGroups.close(tabs, true);
    }
  }

  /** The change a command names: the bar clicked, or the one at the cursor. */
  function decide(target: unknown, state: "kept" | "refused"): void {
    const bar = target as vscode.CommentThread | undefined;
    for (const view of views.values()) {
      for (const [id, thread] of view.bars) {
        if (thread === bar) {
          answer(view, id, state);
          return;
        }
      }
    }
    const editor = vscode.window.activeTextEditor;
    const view = viewAt(editor?.document.uri);
    const review = view?.desk?.review;
    const change =
      editor === undefined || review === undefined || !isReviewable(review)
        ? undefined
        : changeAtLine(review, editor.selection.active.line + 1);
    if (view === undefined || change === undefined) {
      vscode.window.setStatusBarMessage(REVIEW_EDITOR.noChange, 3000);
      return;
    }
    answer(view, change.id, state);
  }

  function answer(view: ProposalView, id: number, state: "kept" | "refused"): void {
    view.desk?.decide(id, state);
    const left = view.desk === undefined ? [] : activeChanges(view.desk.review);
    if (left.every((change) => change.state === "kept")) {
      vscode.window.setStatusBarMessage(
        left.length === 0 ? REVIEW_EDITOR.allRejected : REVIEW_EDITOR.allReviewed,
        5000,
      );
    }
  }

  /** The whole edit, from the title of its diff: its document, or the one in front. */
  function whole(target: unknown): ReviewDesk | undefined {
    const uri =
      target instanceof vscode.Uri ? target : vscode.window.activeTextEditor?.document.uri;
    return viewAt(uri)?.desk;
  }

  // A window closed while an edit waited: its diff has nothing to show any more.
  for (const tab of vscode.window.tabGroups.all.flatMap((group) => group.tabs)) {
    if (
      tab.input instanceof vscode.TabInputTextDiff &&
      tab.input.modified.scheme === PROPOSAL_SCHEME
    ) {
      documents.set(tab.input.modified, "");
    }
  }

  const registration = vscode.Disposable.from(
    vscode.workspace.registerFileSystemProvider(PROPOSAL_SCHEME, documents.provider, {
      isCaseSensitive: true,
    }),
    controller,
    vscode.workspace.onDidChangeTextDocument((event) => {
      const view = viewAt(event.document.uri);
      if (view !== undefined && !view.writing && !view.closing && event.contentChanges.length > 0) {
        view.desk?.typed(event.document.getText());
      }
    }),
    vscode.workspace.onWillSaveTextDocument((event) => {
      // The user's own save accepts the edit, as in the reference; an automatic one never does.
      const view = viewAt(event.document.uri);
      if (
        view !== undefined &&
        !view.closing &&
        event.reason === vscode.TextDocumentSaveReason.Manual
      ) {
        view.desk?.accept();
      }
    }),
    vscode.commands.registerCommand(COMMANDS.acceptEdit, (uri: unknown) => whole(uri)?.accept()),
    vscode.commands.registerCommand(COMMANDS.rejectEdit, (uri: unknown) => whole(uri)?.reject()),
    vscode.commands.registerCommand(COMMANDS.acceptChange, (bar: unknown) => decide(bar, "kept")),
    vscode.commands.registerCommand(COMMANDS.rejectChange, (bar: unknown) =>
      decide(bar, "refused"),
    ),
  );
  void closeTabs((right) => viewAt(right) !== undefined).then(undefined, () => undefined);
  // Nor has a view of the conversation's changes: the texts it compared with were in memory.
  const stale = vscode.window.tabGroups.all
    .flatMap((group) => group.tabs)
    .filter((tab) =>
      tab.input instanceof vscode.TabInputTextDiff
        ? tab.input.original.scheme === PROPOSAL_SCHEME && tab.input.modified.scheme === "file"
        : tab.label.startsWith(REVIEW_EDITOR.sessionTitle) && !tab.isDirty,
    );
  if (stale.length > 0) {
    void vscode.window.tabGroups.close(stale, true).then(undefined, () => undefined);
  }

  return {
    show: async (proposal, desk, change) => {
      const view = viewOf(proposal);
      if (desk !== undefined) {
        view.desk = desk;
      }
      const selection = change === undefined ? undefined : rangeOf(view, change);
      await documents.open(view.left, view.right);
      await vscode.commands.executeCommand(
        "vscode.diff",
        view.left,
        view.right,
        describeProposalTitle(proposal.display),
        {
          preview: true,
          preserveFocus: true,
          ...(selection === undefined
            ? {}
            : { selection: new vscode.Range(selection.start, selection.start) }),
        },
      );
      drawBars(view);
    },
    update: async (proposal) => {
      const view = views.get(proposal);
      if (view !== undefined) {
        view.work = view.work.then(() => follow(view)).catch(() => undefined);
        await view.work;
      }
    },
    close: async (proposal) => {
      const view = views.get(proposal);
      if (view === undefined) {
        return;
      }
      view.closing = true;
      drawBars(view);
      await view.work;
      await closeTabs((right) => right.toString() !== view.right.toString());
      views.delete(proposal);
      documents.forget(view.right);
      if (proposal.kind === "create" || proposal.encoding !== undefined) {
        documents.forget(view.left);
      }
    },
    showFiles: async (files) => {
      const sides = files.map((file) => {
        let right = vscode.Uri.file(file.absolute);
        // Lot P7f: a deleted file is compared with an empty text.
        if (file.deleted === true) {
          right = uriOf(file.display, "deleted");
          documents.set(right, "", true);
          originals.push(right);
        }
        // The same path on both sides: the editor would otherwise call the file renamed.
        const left = uriOf(file.display, "original").with({ path: right.path });
        documents.set(left, file.before, true);
        originals.push(left);
        return { file, left, right };
      });
      while (originals.length > Math.max(MAX_ORIGINALS, sides.length)) {
        documents.forget(originals.shift() as vscode.Uri);
      }
      await documents.open(...sides.flatMap(({ left, right }) => [left, right]));
      const [only] = sides;
      if (sides.length === 1 && only !== undefined) {
        await vscode.commands.executeCommand(
          "vscode.diff",
          only.left,
          only.right,
          REVIEW_EDITOR.fileTitle(only.file.display),
          { preview: true, preserveFocus: true },
        );
        return;
      }
      await vscode.commands.executeCommand(
        "vscode.changes",
        REVIEW_EDITOR.sessionTitle,
        sides.map(({ file, left, right }) => [right, file.created ? undefined : left, right]),
      );
    },
    // Lot P7f: a waiting rename, every file at once: the file now, then the editor's proposal.
    showRename: async (files) => {
      const sides = files.map((file) => {
        const left = vscode.Uri.file(file.absolute);
        const right = uriOf(file.display, "rename");
        documents.set(right, file.after, true);
        originals.push(right);
        return { left, right };
      });
      while (originals.length > Math.max(MAX_ORIGINALS, sides.length)) {
        documents.forget(originals.shift() as vscode.Uri);
      }
      await documents.open(...sides.map(({ right }) => right));
      await vscode.commands.executeCommand(
        "vscode.changes",
        REVIEW_EDITOR.renameTitle,
        sides.map(({ left, right }) => [left, left, right]),
      );
    },
    registration,
  };
}

/**
 * The editor's language services for the panel's `outline` and `find_symbol` (Lot P2c): the stable
 * commands of the symbol and reference providers. Whatever extension serves a language answers
 * (TypeScript, JavaScript and Markdown are built in); when none does, the answer is empty and the
 * tools use their plain text rules. Paths are checked against the workspace by `navigation`.
 */
function editorLanguage(): LanguageService {
  type Item = vscode.DocumentSymbol | vscode.SymbolInformation;
  const toSymbol = (item: Item): ServiceSymbol =>
    "location" in item
      ? {
          name: item.name,
          kind: item.kind,
          startLine: item.location.range.start.line,
          endLine: item.location.range.end.line,
          children: [],
        }
      : {
          name: item.name,
          kind: item.kind,
          startLine: item.range.start.line,
          endLine: item.range.end.line,
          children: (item.children ?? []).map(toSymbol),
        };
  const toPlace = (uri: vscode.Uri, range: vscode.Range): ServiceLocation => ({
    absolute: uri.fsPath,
    line: range.start.line,
    character: range.start.character,
    endLine: range.end.line,
  });
  return {
    documentSymbols: async (absolute) => {
      const found = await vscode.commands.executeCommand<Item[] | undefined>(
        "vscode.executeDocumentSymbolProvider",
        vscode.Uri.file(absolute),
      );
      return Array.isArray(found) ? found.map(toSymbol) : undefined;
    },
    workspaceSymbols: async (query) => {
      const found = await vscode.commands.executeCommand<vscode.SymbolInformation[] | undefined>(
        "vscode.executeWorkspaceSymbolProvider",
        query,
      );
      return Array.isArray(found)
        ? found
            .filter((symbol) => symbol.location?.uri?.scheme === "file")
            .map((symbol) => ({
              ...toPlace(symbol.location.uri, symbol.location.range),
              name: symbol.name,
              kind: symbol.kind,
              container: symbol.containerName,
            }))
        : undefined;
    },
    references: async (absolute, line, character) => {
      const found = await vscode.commands.executeCommand<vscode.Location[] | undefined>(
        "vscode.executeReferenceProvider",
        vscode.Uri.file(absolute),
        new vscode.Position(line, character),
      );
      return Array.isArray(found)
        ? found
            .filter((place) => place.uri?.scheme === "file")
            .map((place) => toPlace(place.uri, place.range))
        : undefined;
    },
  };
}

/** How long a new terminal has to give its shell integration (ready in 0.4 s when there is one). */
const INTEGRATION_WAIT_MS = 10_000;
/** After Ctrl+C, the time a command has to end before its terminal is closed. */
const STOP_WAIT_MS = 3_000;
/** After its end, the time the last pieces of an output have to arrive. */
const LAST_OUTPUT_MS = 500;
const CTRL_C = String.fromCharCode(3);

/** Waits for `work`, at most `ms`; whether it came in time. */
function inTime(work: Promise<unknown>, ms: number): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), ms);
    const came = (): void => {
      clearTimeout(timer);
      resolve(true);
    };
    work.then(came, came);
  });
}

/**
 * Lot P5b (D-073): the commands, each in a new visible terminal of the editor, through its shell
 * integration; the extension starts no process itself. A program is stopped only by its terminal:
 * Ctrl+C, then the terminal closed, never by a process number. The terminal is transient: it goes
 * with a reload of the window, and its program with it (measured), so nothing runs on unwatched.
 */
function editorCommands(): {
  runner: CommandRunner;
  registration: vscode.Disposable;
  own: (terminal: vscode.Terminal) => boolean;
} {
  let usable = true;
  let terminal: vscode.Terminal | undefined;
  // Lot P7g (D-091): every terminal the panel opened, so that `@terminal` never lists one of them.
  const owned = new WeakSet<vscode.Terminal>();
  // The terminals of the commands sent to the background: left open, closed with the window.
  const kept = new Set<vscode.Terminal>();
  const closeLast = (): void => {
    terminal?.dispose();
    terminal = undefined;
  };
  /** The terminal of a command, from the user's default shell as it is now (Lot P6a). */
  const opened = () => commandTerminal(process.platform, vscode.env.shell, process.env);

  const runner: CommandRunner = {
    available: () => usable,
    // Measured on macOS and Windows (docs/COMMANDS-DESIGN.md): elsewhere a listed command asks too.
    posixShell: () => process.platform === "darwin" && /\/(zsh|bash)$/.test(vscode.env.shell),
    windowsShell: () => opened().windowsShell,
    start: async (line, folder, onOutput, signal) => {
      // The terminal of the command before stayed visible until now.
      closeLast();
      const { shellPath, env } = opened();
      const shown = vscode.window.createTerminal({
        // Lot P7g: what it runs, so that the user tells the terminals of the background apart.
        name: terminalNameFor(TERMINAL_NAME, line),
        cwd: folder,
        ...(shellPath === undefined ? {} : { shellPath }),
        // No colours, no pager that waits for a key, no watch mode.
        env: { NO_COLOR: "1", PAGER: "cat", GIT_PAGER: "cat", CI: "1", ...env },
        isTransient: true,
      });
      terminal = shown;
      owned.add(shown);
      shown.show(true);
      const integration = await integrationOf(shown, signal);
      if (integration === undefined) {
        usable = signal.aborted;
        closeLast();
        return undefined;
      }
      let gone = false;
      const listeners: vscode.Disposable[] = [];
      const ending = new Promise<CommandEnd>((resolve) => {
        listeners.push(
          vscode.window.onDidEndTerminalShellExecution((event) => {
            if (event.execution === execution) {
              resolve(
                event.exitCode === undefined
                  ? { kind: "unknown" }
                  : { kind: "exit", code: event.exitCode },
              );
            }
          }),
          // The user closed the terminal: nobody will say how the command ended.
          vscode.window.onDidCloseTerminal((closed) => {
            if (closed === shown) {
              gone = true;
              kept.delete(shown);
              resolve({ kind: "unknown" });
            }
          }),
        );
      });
      const execution = integration.executeCommand(line);
      const reading = (async () => {
        for await (const piece of execution.read()) {
          onOutput(piece);
        }
      })();
      const ended = ending.then(async (end) => {
        listeners.forEach((listener) => listener.dispose());
        await inTime(reading, LAST_OUTPUT_MS);
        return end;
      });
      return {
        ended,
        stop: async () => {
          shown.sendText(CTRL_C, false);
          const came = await inTime(ended, STOP_WAIT_MS);
          // A terminal closed by hand says nothing of its program.
          const said = came && !gone;
          if (!said) {
            shown.dispose();
          }
          return said;
        },
        // Lot P7l (D-120): a hook's Show, while its terminal is still open.
        show: () => {
          if (!vscode.window.terminals.includes(shown)) {
            return false;
          }
          shown.show(false);
          return true;
        },
        // Lot P7g (D-091): the terminal leaves the turn; the next command opens its own.
        background: () => {
          if (terminal === shown) {
            terminal = undefined;
          }
          kept.add(shown);
          return { show: () => shown.show(false) };
        },
      };
    },
  };
  return {
    runner,
    registration: {
      dispose: () => {
        closeLast();
        kept.forEach((each) => each.dispose());
        kept.clear();
      },
    },
    own: (each) => owned.has(each),
  };
}

/**
 * Lot P7g (D-091): the user's own terminals, for `@terminal`: each one's last command, followed
 * through the editor's shell integration from the moment the extension started (what was typed
 * before cannot be read), its output kept bounded, and its exit code. The panel's own terminals
 * are left out. Nothing is read from a terminal without shell integration.
 */
function editorTerminals(own: (terminal: vscode.Terminal) => boolean): {
  terminals: UserTerminals;
  registration: vscode.Disposable;
} {
  const numbers = new Map<vscode.Terminal, number>();
  const lasts = new Map<
    vscode.Terminal,
    { execution: vscode.TerminalShellExecution; last: NonNullable<UserTerminal["last"]> }
  >();
  let next = 1;
  const numberOf = (terminal: vscode.Terminal): number => {
    let number = numbers.get(terminal);
    if (number === undefined) {
      number = next;
      next += 1;
      numbers.set(terminal, number);
    }
    return number;
  };
  const listeners = [
    vscode.window.onDidStartTerminalShellExecution((event) => {
      if (own(event.terminal)) {
        return;
      }
      const last = {
        command: event.execution.commandLine.value.slice(0, MAX_COMMAND_CHARS),
        output: terminalKeeper(),
        running: true,
      } as NonNullable<UserTerminal["last"]>;
      numberOf(event.terminal);
      lasts.set(event.terminal, { execution: event.execution, last });
      void (async () => {
        try {
          for await (const piece of event.execution.read()) {
            last.output.add(piece);
          }
        } catch {
          // The terminal went: what was read stays.
        }
      })();
    }),
    vscode.window.onDidEndTerminalShellExecution((event) => {
      const seen = lasts.get(event.terminal);
      if (seen?.execution !== event.execution) {
        return;
      }
      delete seen.last.running;
      if (event.exitCode !== undefined) {
        seen.last.exitCode = event.exitCode;
      }
    }),
    vscode.window.onDidCloseTerminal((closed) => {
      numbers.delete(closed);
      lasts.delete(closed);
    }),
  ];
  return {
    terminals: {
      list: () =>
        vscode.window.terminals
          .filter((each) => !own(each))
          .map((each) => {
            const seen = lasts.get(each);
            return {
              number: numberOf(each),
              name: each.name,
              ...(vscode.window.activeTerminal === each ? { active: true } : {}),
              ...(seen === undefined ? {} : { last: seen.last }),
              // Lot P7g: no command can be seen there (found in the human test).
              ...(seen === undefined && each.shellIntegration === undefined
                ? { blind: true as const }
                : {}),
            };
          })
          .sort((a, b) => a.number - b.number),
    },
    registration: {
      dispose: () => {
        listeners.forEach((listener) => listener.dispose());
        numbers.clear();
        lasts.clear();
      },
    },
  };
}

/** The shell integration of a new terminal, or `undefined` when none comes in time. */
function integrationOf(
  terminal: vscode.Terminal,
  signal: AbortSignal,
): Promise<vscode.TerminalShellIntegration | undefined> {
  return new Promise((resolve) => {
    if (terminal.shellIntegration !== undefined || signal.aborted) {
      resolve(signal.aborted ? undefined : terminal.shellIntegration);
      return;
    }
    const finish = (found: vscode.TerminalShellIntegration | undefined): void => {
      clearTimeout(timer);
      signal.removeEventListener("abort", leave);
      listener.dispose();
      closed.dispose();
      resolve(found);
    };
    const leave = (): void => finish(undefined);
    const timer = setTimeout(leave, INTEGRATION_WAIT_MS);
    const listener = vscode.window.onDidChangeTerminalShellIntegration((event) => {
      if (event.terminal === terminal) {
        finish(event.shellIntegration);
      }
    });
    const closed = vscode.window.onDidCloseTerminal((gone) => {
      if (gone === terminal) {
        finish(undefined);
      }
    });
    signal.addEventListener("abort", leave);
  });
}

/**
 * Lot P7b (D-085): the copies of outside repositories, in the extension's own storage, never in the
 * project. The folders are made and removed through the editor. A copy is whole once `git` wrote
 * its index, which it does last.
 */
function editorRepositories(storage: vscode.Uri): {
  library: RepositoryLibrary;
  empty: () => Promise<boolean>;
} {
  const folder = vscode.Uri.joinPath(storage, "repositories");
  const copyOf = (name: string): vscode.Uri =>
    vscode.Uri.joinPath(folder, ...repositoryRoot(name).split("/"));
  const remove = async (place: vscode.Uri): Promise<boolean> => {
    try {
      await vscode.workspace.fs.stat(place);
    } catch {
      return true;
    }
    try {
      await vscode.workspace.fs.delete(place, { recursive: true, useTrash: false });
      return true;
    } catch {
      return false;
    }
  };
  return {
    library: {
      folder: folder.fsPath,
      copiedAt: async (name) => {
        try {
          return (
            await vscode.workspace.fs.stat(vscode.Uri.joinPath(copyOf(name), ".git", "index"))
          ).mtime;
        } catch {
          return undefined;
        }
      },
      prepare: async (name) => {
        await vscode.workspace.fs.createDirectory(folder);
        // A group's address has the copies of its repositories under it: only git's own folder goes.
        const started = await vscode.workspace.fs
          .stat(vscode.Uri.joinPath(copyOf(name), ".git"))
          .then(
            () => true,
            () => false,
          );
        if (started) {
          await remove(copyOf(name));
        }
      },
    },
    // The folder itself is where the copy's terminal still is: Windows would not let it go.
    empty: () => remove(vscode.Uri.joinPath(folder, REPOSITORIES_FOLDER)),
  };
}

/**
 * Lot P8e (D-099): the read-only file system of the panel's tools, which also reads files that are
 * not UTF-8: UTF-16 with its mark, and Windows-1252. Every edit of such a file is opened and saved by
 * the editor in that encoding. The user's `files.encoding` is not read (`fallbackFor` would gate it):
 * the adapter reads only the editor's two exclude settings, which a test holds.
 */
const editorFs: WorkspaceFs = {
  ...nodeWorkspaceFs,
  fallbackEncoding: () => "windows1252",
};

/**
 * Lot P8e (D-099): a file opened in the editor in the encoding the panel read it in, so that a
 * change saved there keeps it; a UTF-8 file is opened as before. Throws as `openTextDocument` does
 * (a document with unsaved changes in another encoding, for one).
 */
async function openInItsEncoding(
  uri: vscode.Uri,
  encoding?: TextEncoding,
): Promise<vscode.TextDocument> {
  let chosen = encoding;
  if (chosen === undefined) {
    const bytes = await bytesAt(uri);
    try {
      chosen = bytes === undefined ? undefined : decodeFile(bytes, editorFs).encoding;
    } catch {
      chosen = undefined;
    }
  }
  return chosen === undefined || chosen === "utf8" || chosen === "utf8bom"
    ? vscode.workspace.openTextDocument(uri)
    : vscode.workspace.openTextDocument(uri, { encoding: chosen });
}

/** Lot P7f: whether the editor holds unsaved changes of a file. */
function isDirtyAt(absolute: string): boolean {
  return vscode.workspace.textDocuments.some(
    (document) => document.isDirty && isSame(document.uri.fsPath, absolute),
  );
}

/** Lot P7f: a file's bytes on disk; `undefined` when nothing is there. */
async function bytesAt(uri: vscode.Uri): Promise<Uint8Array | undefined> {
  return vscode.workspace.fs.readFile(uri).then(
    (bytes) => bytes,
    () => undefined,
  );
}

/** Lot P7f: whether a file's bytes are still the text the agent read (a file not text: any). */
function stillText(bytes: Uint8Array, text: string): boolean {
  try {
    return decodeText(bytes) === text;
  } catch {
    return text === "";
  }
}

/**
 * Lot P7f (D-093): a deletion, a move or a rename through the editor's `WorkspaceEdit`, whole or
 * not at all, only when every file is still as the agent read it; then the files saved.
 */
async function applyFileOperation(operation: FileOperation): Promise<EditDecision> {
  const edit = new vscode.WorkspaceEdit();
  if (operation.kind === "delete" || operation.kind === "move") {
    const uri = vscode.Uri.file(operation.absolute);
    if (isDirtyAt(operation.absolute)) {
      return "unsaved_changes";
    }
    const bytes = await bytesAt(uri);
    if (bytes === undefined || !stillText(bytes, operation.text)) {
      return "file_changed";
    }
    if (operation.kind === "move") {
      const target = vscode.Uri.file(operation.to);
      if ((await bytesAt(target)) !== undefined) {
        return "file_changed";
      }
      return (await moveOnDisk(uri, target)) ? "applied" : "not_applied";
    }
    edit.deleteFile(uri, { ignoreIfNotExists: false });
    return (await vscode.workspace.applyEdit(edit)) ? "applied" : "not_applied";
  }
  const documents: vscode.TextDocument[] = [];
  for (const file of operation.files) {
    const document = await vscode.workspace.openTextDocument(vscode.Uri.file(file.absolute));
    if (document.isDirty) {
      return "unsaved_changes";
    }
    if (document.getText() !== file.before) {
      return "file_changed";
    }
    edit.replace(
      document.uri,
      new vscode.Range(document.positionAt(0), document.positionAt(file.before.length)),
      file.after,
    );
    documents.push(document);
  }
  if (!(await vscode.workspace.applyEdit(edit))) {
    return "not_applied";
  }
  for (const document of documents) {
    await document.save();
  }
  return "applied";
}

/**
 * Lot P7f: the Undo of a deletion (the file created again, only when nothing is at its place) or of
 * a move (moved back, only when the file is as the move left it and its old place is free).
 */
async function revertFileOperation(
  applied: AppliedEdit,
): Promise<"undone" | "file_changed" | "not_applied"> {
  const uri = vscode.Uri.file(applied.absolute);
  const edit = new vscode.WorkspaceEdit();
  if (applied.kind === "delete") {
    const plan = planRecordUndo(applied, (await bytesAt(uri)) === undefined ? undefined : "");
    if (!plan.ok || plan.kind !== "recreate") {
      return "file_changed";
    }
    edit.createFile(uri, {
      contents: new TextEncoder().encode(plan.text),
      ignoreIfExists: false,
      overwrite: false,
    });
    return (await vscode.workspace.applyEdit(edit)) ? "undone" : "not_applied";
  }
  if (applied.to === undefined || isDirtyAt(applied.to)) {
    return "file_changed";
  }
  const moved = vscode.Uri.file(applied.to);
  const bytes = await bytesAt(moved);
  let current: string | undefined;
  try {
    current = bytes === undefined ? undefined : decodeText(bytes);
  } catch {
    current = undefined;
  }
  const plan = planRecordUndo(applied, current, (await bytesAt(uri)) === undefined);
  if (!plan.ok || plan.kind !== "move_back") {
    return "file_changed";
  }
  return (await moveOnDisk(moved, uri)) ? "undone" : "not_applied";
}

/**
 * Lot P7f, from its human test: a move through the editor's file system, never through a
 * `WorkspaceEdit`. A `WorkspaceEdit`'s move fires `onDidRenameFiles`, and VS Code's JavaScript and
 * TypeScript extension then asks "Update imports for ...?" in a modal dialog; its Yes would change
 * other files outside the call's records, where Undo cannot follow. The file system's move fires no
 * such event. An editor tab of the old path is closed and the moved file shown in its place.
 */
async function moveOnDisk(from: vscode.Uri, to: vscode.Uri): Promise<boolean> {
  const tabs = vscode.window.tabGroups.all
    .flatMap((group) => group.tabs)
    .filter(
      (tab) =>
        tab.input instanceof vscode.TabInputText && tab.input.uri.toString() === from.toString(),
    );
  try {
    await vscode.workspace.fs.createDirectory(vscode.Uri.joinPath(to, ".."));
    await vscode.workspace.fs.rename(from, to, { overwrite: false });
  } catch {
    return false;
  }
  if (tabs.length > 0) {
    await vscode.window.tabGroups.close(tabs).then(
      () => undefined,
      () => undefined,
    );
    await vscode.window.showTextDocument(to, { preview: true, preserveFocus: true }).then(
      () => undefined,
      () => undefined,
    );
  }
  return true;
}

/**
 * Lot P7f: the editor's rename of the name at `offset` of a file, from the language's own rename
 * provider (`vscode.executeDocumentRenameProvider` answers a `WorkspaceEdit` it does not apply):
 * the whole text of each file it would change, before and after. `none`: no service renamed it, or
 * it would also create, delete or move files; `unsaved`: one of its files holds unsaved changes.
 */
async function editorRename(
  absolute: string,
  offset: number,
  newName: string,
): Promise<RenameAnswer> {
  const uri = vscode.Uri.file(absolute);
  let proposed: vscode.WorkspaceEdit | undefined;
  try {
    const document = await vscode.workspace.openTextDocument(uri);
    if (document.isDirty) {
      return "unsaved";
    }
    proposed = await vscode.commands.executeCommand<vscode.WorkspaceEdit | undefined>(
      "vscode.executeDocumentRenameProvider",
      uri,
      document.positionAt(offset),
      newName,
    );
  } catch {
    return "none";
  }
  if (proposed === undefined) {
    return "none";
  }
  const files: { absolute: string; before: string; after: string }[] = [];
  for (const [place, edits] of proposed.entries()) {
    if (place.scheme !== "file" || edits.length === 0) {
      // A rename that would also create, delete or move files is not taken in part.
      return "none";
    }
    // An edit whose text is not the new name alone keeps the old one by an alias (D-093).
    if (edits.some((each) => each.newText !== newName)) {
      return "aliased";
    }
    const document = await vscode.workspace.openTextDocument(place);
    if (document.isDirty) {
      return "unsaved";
    }
    const before = document.getText();
    const ordered = edits
      .map((each) => ({
        start: document.offsetAt(each.range.start),
        end: document.offsetAt(each.range.end),
        text: each.newText,
      }))
      .sort((a, b) => b.start - a.start);
    let after = before;
    for (const each of ordered) {
      after = after.slice(0, each.start) + each.text + after.slice(each.end);
    }
    files.push({ absolute: place.fsPath, before, after });
  }
  return { files };
}

/**
 * The editor side of the panel's tools (Lot P0b): whether they may run, the workspace folders, the
 * read-only file system, the diff view of a proposed change (a read-only virtual document on the
 * right) and the edit itself, applied with `WorkspaceEdit` only after the user's click, so that the
 * editor's Undo reverts it, then saved so that the next read sees it.
 */
function editorWorkspace(
  excluded: (relative: string) => boolean,
  tables: TableEngine,
  repositories: RepositoryLibrary,
  skills: NonNullable<SessionWorkspace["skills"]>,
): {
  workspace: SessionWorkspace;
  registration: vscode.Disposable;
} {
  const diffs = proposalDiffs();
  // Lot P8f: the plans opened as documents beside the panel.
  const planDocs = planDocuments();
  const commands = editorCommands();
  const terminals = editorTerminals(commands.own);

  const workspace: SessionWorkspace = {
    availability: () =>
      !vscode.workspace.isTrusted
        ? "untrusted"
        : (vscode.workspace.workspaceFolders ?? []).some((folder) => folder.uri.scheme === "file")
          ? "on"
          : "no_folder",
    roots: () =>
      (vscode.workspace.workspaceFolders ?? [])
        .filter((folder) => folder.uri.scheme === "file")
        .map((folder) => folder.uri.fsPath),
    // Lot P8e (D-099): files that are not UTF-8 are read too, since the edits keep their encoding.
    fs: editorFs,
    language: editorLanguage(),
    // Lot P4c: the editor's problems, for `list_problems` and an applied edit's result.
    problems: editorProblems(),
    // Lot P5b (D-073): the commands, in the editor's own visible terminal.
    commands: commands.runner,
    // Lot P7g (D-091): the user's own terminals, for `@terminal`.
    terminals: terminals.terminals,
    // Lot P6c (D-082): the desktop application's engine, for `compute_table`.
    tables,
    // Lot P7b (D-085): the copies of outside repositories, for `open_repository`.
    repositories,
    // Lot P8b (D-094): the user's and the extension's skills, and those switched off.
    skills,
    // Lot P2f (D-062): the `@` menu asks the editor, as the reference's extension does.
    fileSource: {
      find: async (search, limit) => {
        const found = await vscode.workspace.findFiles(search.glob, MENU_EXCLUDE_GLOB, limit);
        const files = found.filter((uri) => uri.scheme === "file").map((uri) => uri.fsPath);
        return { files, complete: true, indexed: found.length };
      },
    },
    menuRules: () => ({
      // The active tabs first, then the other open files.
      open: vscode.window.tabGroups.all
        .flatMap((group) => group.tabs)
        .filter((tab) => tab.input instanceof vscode.TabInputText)
        .sort((a, b) => Number(b.isActive) - Number(a.isActive))
        .map((tab) => (tab.input as vscode.TabInputText).uri)
        .filter((uri) => uri.scheme === "file")
        .map((uri) => uri.fsPath),
      // Lot P2g: the editor's exclude settings, as the reference's menu honours them.
      excluded,
    }),
    isUnsaved: (absolute) =>
      vscode.workspace.textDocuments.some(
        (document) => document.isDirty && isSame(document.uri.fsPath, absolute),
      ),
    openPath: async (absolute, folder, line) => {
      const uri = vscode.Uri.file(absolute);
      if (folder) {
        await vscode.commands.executeCommand("revealInExplorer", uri);
        return;
      }
      // Lot P2f: a reference with no line (an image, a PDF, a file not read) opens in the editor's
      // own viewer for its kind, as a double click in the Explorer would.
      if (line === undefined) {
        await vscode.commands.executeCommand("vscode.open", uri);
        return;
      }
      const document = await vscode.workspace.openTextDocument(uri);
      const place = new vscode.Position(Math.max(0, (line ?? 1) - 1), 0);
      await vscode.window.showTextDocument(document, {
        preview: true,
        selection: new vscode.Range(place, place),
      });
    },
    // Lot P2e: the desktop application's work on documents, read only from its index.
    desktop: createDesktopBridge({
      places: desktopPlaces(process.platform, process.env),
      windows: process.platform === "win32",
      open: openDesktopIndex,
      files: nodeDesktopFiles,
    }),
    // Lot P5c: the diff of a proposal, change by change, and the conversation's changes.
    showProposal: diffs.show,
    updateProposal: diffs.update,
    closeProposal: diffs.close,
    showFiles: diffs.showFiles,
    plans: planDocs.plans,
    applyProposal: async (proposal) => {
      const uri = vscode.Uri.file(proposal.absolute);
      const edit = new vscode.WorkspaceEdit();
      if (proposal.kind === "create") {
        const exists = await vscode.workspace.fs.stat(uri).then(
          () => true,
          () => false,
        );
        if (exists) {
          return "file_changed";
        }
        edit.createFile(uri, { contents: new TextEncoder().encode(proposal.after) });
        return (await vscode.workspace.applyEdit(edit)) ? "applied" : "not_applied";
      }
      // Lot P8e (D-099): a file that is not UTF-8 is opened, and so saved, in its own encoding; a
      // character it cannot hold (typed in the diff, say) is never saved as a question mark.
      if (proposal.encoding !== undefined) {
        if (unwritable(proposal.newText, proposal.encoding).length > 0) {
          return "not_applied";
        }
        if (isDirtyAt(proposal.absolute)) {
          return "unsaved_changes";
        }
      }
      let document: vscode.TextDocument;
      try {
        document = await openInItsEncoding(uri, proposal.encoding);
      } catch {
        return "not_applied";
      }
      if (document.isDirty) {
        return "unsaved_changes";
      }
      if (document.getText() !== proposal.before) {
        return "file_changed";
      }
      edit.replace(
        uri,
        new vscode.Range(document.positionAt(proposal.start), document.positionAt(proposal.end)),
        proposal.newText,
      );
      if (!(await vscode.workspace.applyEdit(edit))) {
        return "not_applied";
      }
      await document.save();
      // The changed file is shown, so that the editor's Undo is one key away.
      await vscode.window.showTextDocument(document, { preview: true, preserveFocus: true });
      return "applied";
    },
    // Lot P7f (D-093): a deletion, a move or a rename, whole or not at all.
    applyFiles: (operation) => applyFileOperation(operation),
    showFileOperation: async (operation) => {
      if (operation.kind === "delete") {
        await vscode.commands.executeCommand("vscode.open", vscode.Uri.file(operation.absolute), {
          preview: true,
          preserveFocus: true,
        });
        return;
      }
      if (operation.kind === "move") {
        await vscode.commands.executeCommand(
          "revealInExplorer",
          vscode.Uri.file(operation.absolute),
        );
        return;
      }
      await diffs.showRename(operation.files);
    },
    renameSymbol: (absolute, offset, newName) => editorRename(absolute, offset, newName),
    // Lot P2t: the panel's Undo, through the editor, only on a file exactly as the edit left it.
    revertEdit: async (applied) => {
      // Lot P7f: a deleted file is created again, a moved one moved back.
      if (applied.kind === "delete" || applied.kind === "move") {
        return revertFileOperation(applied);
      }
      const uri = vscode.Uri.file(applied.absolute);
      let document: vscode.TextDocument;
      try {
        // Lot P8e (D-099): in the encoding the file has, so that the Undo keeps it too.
        document = isDirtyAt(applied.absolute)
          ? await vscode.workspace.openTextDocument(uri)
          : await openInItsEncoding(uri);
      } catch {
        return "file_changed";
      }
      if (document.isDirty) {
        return "file_changed";
      }
      const plan = planUndo(applied, document.getText());
      if (!plan.ok) {
        return "file_changed";
      }
      const edit = new vscode.WorkspaceEdit();
      if (plan.kind === "delete") {
        edit.deleteFile(uri, { ignoreIfNotExists: false });
        return (await vscode.workspace.applyEdit(edit)) ? "undone" : "not_applied";
      }
      edit.replace(
        uri,
        new vscode.Range(document.positionAt(plan.start), document.positionAt(plan.end)),
        plan.text,
      );
      if (!(await vscode.workspace.applyEdit(edit))) {
        return "not_applied";
      }
      await document.save();
      return "undone";
    },
  };

  return {
    workspace,
    registration: vscode.Disposable.from(
      diffs.registration,
      planDocs.registration,
      commands.registration,
      terminals.registration,
    ),
  };
}

/**
 * Lot P7i (D-118): completion while typing. The provider is registered only while the setting is
 * on, the server announces `features.completion`, the folder is trusted and the user has not paused
 * it; it is never registered otherwise, so nothing is sent. Another extension's completions (Copilot)
 * are left as they are: the editor shows the providers' answers side by side.
 */
function completionFeature(
  log: CallLog,
  excluded: (relative: string) => boolean,
): {
  update(server: { options: ClientOptions; model: CompletionModel } | undefined): void;
  disposables: vscode.Disposable[];
} {
  let options: ClientOptions | undefined;
  let paused = false;
  let registration: vscode.Disposable | undefined;
  const allowed = new Map<string, Promise<boolean>>();
  const lastEdits = new Map<string, "insert" | "delete">();
  const desk = new CompletionDesk({
    request: (body, signal) =>
      options === undefined
        ? Promise.reject(new CabinetError("server_not_configured"))
        : postCompletion(options, body, signal),
    wait: (ms, signal) =>
      new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, ms);
        signal.addEventListener(
          "abort",
          () => {
            clearTimeout(timer);
            resolve();
          },
          { once: true },
        );
      }),
    now: () => Date.now(),
    log: (record) =>
      log.record({
        call: "completion",
        // No answer in the minute: no median, and `ms=` is left out (a negative count is dropped).
        durationMs: record.medianMs ?? -1,
        asked: record.asked,
        shown: record.shown,
        cached: record.cached,
        cancelled: record.cancelled,
        busy: record.busy,
        failed: record.failed,
        paused: record.paused,
        slowMs: record.slowMs,
        code: record.code,
      }),
  });
  const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 89);
  item.command = COMMANDS.toggleCompletion;

  const settings = (): vscode.WorkspaceConfiguration => vscode.workspace.getConfiguration(PREFIX);
  /** The file may be completed: not a secret's, not left out by the editor's or Git's rules. */
  const fileAllowed = async (document: vscode.TextDocument): Promise<boolean> => {
    // Lot P4b (F5): never outside the workspace folders, never a secret's path.
    const folder = vscode.workspace.getWorkspaceFolder(document.uri);
    const place = completionPlace(document.uri.scheme, document.uri.path, folder !== undefined);
    if (place !== "rules" || folder === undefined) {
      return place === "on";
    }
    const relative = vscode.workspace.asRelativePath(document.uri, false);
    if (excluded(relative)) {
      return false;
    }
    return !(await isGitIgnored(editorFs, folder.uri.fsPath, relative).catch(() => false));
  };
  const provider: vscode.InlineCompletionItemProvider = {
    provideInlineCompletionItems: async (document, position, context, token) => {
      const languages = settings().get<unknown>("completionLanguages", []);
      if (
        !isLanguageOn(
          document.languageId,
          Array.isArray(languages)
            ? languages.filter((entry): entry is string => typeof entry === "string")
            : [],
        )
      ) {
        return undefined;
      }
      const key = document.uri.toString();
      let check = allowed.get(key);
      if (check === undefined) {
        check = fileAllowed(document);
        allowed.set(key, check);
      }
      if (!(await check) || token.isCancellationRequested) {
        return undefined;
      }
      const editor = vscode.window.activeTextEditor;
      const text = document.lineAt(position.line).text;
      const explicit = context.triggerKind === vscode.InlineCompletionTriggerKind.Invoke;
      const lineBefore = text.slice(0, position.character);
      const lineAfter = text.slice(position.character);
      const skip = whyNotAsk({
        explicit,
        selectionEmpty:
          editor?.document !== document ||
          (editor.selections.length === 1 && editor.selection.isEmpty),
        suggestOpen: context.selectedCompletionInfo !== undefined,
        lineBefore,
        lineAfter,
        lastEdit: lastEdits.get(key),
        documentChars: document.offsetAt(document.lineAt(document.lineCount - 1).range.end),
      });
      if (skip !== undefined) {
        return undefined;
      }
      const budget = desk.budget();
      const offset = document.offsetAt(position);
      // One character more than the budget on each side, so that the cut knows a line was cut.
      const before = document.getText(
        new vscode.Range(document.positionAt(Math.max(0, offset - budget.before - 1)), position),
      );
      const after = document.getText(
        new vscode.Range(position, document.positionAt(offset + budget.after + 1)),
      );
      const controller = new AbortController();
      const cancelled = token.onCancellationRequested(() => controller.abort());
      try {
        const shown = await desk.complete(
          { before, after, lineBefore, lineAfter, language: document.languageId, explicit },
          controller.signal,
        );
        if (shown === undefined || token.isCancellationRequested) {
          return undefined;
        }
        return [new vscode.InlineCompletionItem(shown, new vscode.Range(position, position))];
      } finally {
        cancelled.dispose();
      }
    },
  };

  const apply = (): void => {
    const wanted =
      settings().get<boolean>("completion", false) &&
      options !== undefined &&
      vscode.workspace.isTrusted;
    if (wanted && !paused && registration === undefined) {
      registration = vscode.languages.registerInlineCompletionItemProvider(
        [{ scheme: "file" }, { scheme: "untitled" }],
        provider,
      );
    } else if ((!wanted || paused) && registration !== undefined) {
      registration.dispose();
      registration = undefined;
      desk.cancel();
      desk.flush();
    }
    if (wanted) {
      item.text = paused ? COMPLETION_STATUS.paused : COMPLETION_STATUS.on;
      item.tooltip = paused ? COMPLETION_STATUS.pausedTooltip : COMPLETION_STATUS.onTooltip;
      item.show();
    } else {
      item.hide();
    }
  };

  return {
    update: (server) => {
      options = server?.options;
      if (server !== undefined) {
        desk.setModel(server.model);
      }
      apply();
    },
    disposables: [
      item,
      { dispose: () => registration?.dispose() },
      { dispose: () => desk.cancel() },
      vscode.commands.registerCommand(COMMANDS.toggleCompletion, () => {
        paused = !paused;
        apply();
      }),
      vscode.workspace.onDidGrantWorkspaceTrust(() => apply()),
      vscode.workspace.onDidChangeConfiguration((event) => {
        if (
          event.affectsConfiguration(`${PREFIX}.completion`) ||
          event.affectsConfiguration(`${PREFIX}.completionLanguages`) ||
          event.affectsConfiguration("files.exclude") ||
          event.affectsConfiguration("search.exclude")
        ) {
          allowed.clear();
          apply();
        }
      }),
      vscode.workspace.onDidChangeTextDocument((event) => {
        if (event.contentChanges.length === 0) {
          return;
        }
        const deleted = event.contentChanges.every(
          (change) => change.text === "" && change.rangeLength > 0,
        );
        lastEdits.set(event.document.uri.toString(), deleted ? "delete" : "insert");
      }),
      vscode.workspace.onDidSaveTextDocument((document) => {
        if (document.uri.path.endsWith("/.gitignore")) {
          allowed.clear();
        }
      }),
      vscode.workspace.onDidCloseTextDocument((document) => {
        allowed.delete(document.uri.toString());
        lastEdits.delete(document.uri.toString());
      }),
    ],
  };
}

/** Lot P7i: the server's model of completion, from its list (the card that says `completion`). */
function completionModelOf(result: ModelsResult): CompletionModel | undefined {
  if (result.features.completion !== true) {
    return undefined;
  }
  const card = result.models.find((model) => model.completion === true);
  return { id: card?.id, window: card?.contextWindow };
}

/** Lot P8m (D-122): set once the first start's notice was shown, in the editor's global state. */
const FIRST_START_KEY = "assistantCabinetCoder.firstStartShown";

export function activate(context: vscode.ExtensionContext): void {
  const output = vscode.window.createOutputChannel(UI.outputChannelName);
  const log = new CallLog((line) => output.appendLine(line));
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 90);
  status.command = COMMANDS.manage;
  status.tooltip = STATUS_TOOLTIP;
  let refreshCounter = 0;

  async function resolve(): Promise<Resolved> {
    const config = vscode.workspace.getConfiguration(PREFIX);
    const outcome = await discoverServer({
      serverUrl: config.get<string>("serverUrl", ""),
      caFile: config.get<string>("caFile", ""),
      autoDiscover: config.get<boolean>("autoDiscover", true),
      platform: process.platform,
      env: process.env,
      // Lot P4b (F13): a settings file any account can change decides nothing.
      readText: (file) => readSettingsFile(file, process.platform),
    });
    if (!outcome.ok) {
      return outcome;
    }
    const seconds = config.get<number>("requestTimeoutSeconds", 900);
    const options: ClientOptions = {
      baseUrl: outcome.target.url,
      caFile: outcome.target.caFile,
      apiKey: await readKey(context.secrets, outcome.target.url),
      timeoutSeconds: Number.isFinite(seconds) ? Math.min(Math.max(seconds, 1), 3600) : 900,
      onCall: (summary) => log.record(summary),
    };
    return { ok: true, target: outcome.target, options };
  }

  // Lot P2g: the editor's exclude settings, read again when they change.
  let excludes = readExcludes();
  const excluded = (relative: string): boolean => isExcludedPath(excludes, relative);
  // Lot P7i (D-118): completion while typing, off until the setting and the server say so.
  const completion = completionFeature(log, excluded);
  context.subscriptions.push(...completion.disposables);
  // Lot P6b (D-081): the application's local channel, its two files read at each connection; for a
  // dictation and (Lot P6c, D-082) for a calculation, each on a connection of its own.
  const openDesktopChannel = (openMs?: number): Promise<Channel> =>
    openChannel({
      places: desktopChannelPlaces(process.platform, process.env),
      platform: process.platform,
      extensionVersion: String(
        (context.extension.packageJSON as { version?: unknown }).version ?? "0",
      ),
      readText: (file) => readTextFile(file),
      ...(openMs === undefined ? {} : { openMs }),
    });
  const repositories = editorRepositories(context.globalStorageUri);
  // Lot P8b (D-094): the skills outside the project, read only, and the switches of Manage, kept
  // for the workspace.
  const skillSources = (): SkillSource[] => {
    const user = userSkillsFolder(process.platform, process.env);
    return [
      ...(user === undefined ? [] : [{ place: "user" as const, folder: user }]),
      {
        place: "extension" as const,
        folder: vscode.Uri.joinPath(context.extensionUri, EXTENSION_SKILLS_FOLDER).fsPath,
      },
    ];
  };
  const skillsOff = (): Set<string> =>
    parseSkillsOff(context.workspaceState.get<unknown>(SKILLS_OFF_KEY));
  const tools = editorWorkspace(
    excluded,
    createTableEngine({
      open: openDesktopChannel,
      files: nodeDesktopFiles,
      languageOf: answerLanguageOf,
    }),
    repositories.library,
    { sources: skillSources, off: skillsOff },
  );
  // Lot P7d: web pages read by the desktop application, on a connection of their own.
  const webReader = createWebReader({ open: openDesktopChannel });
  tools.workspace.web = webReader;
  // Lot P7j (D-114, D-115): the user's programs. Their list lives in the extension's global
  // storage, changed only in Manage; a program starts from Manage or at a call the user allowed,
  // only in a trusted folder, and stops unused, switched off, removed, or with the window.
  const programBook = new ProgramBook(new FileStore(context.globalStorageUri.fsPath));
  void programBook.load();
  const firstFolder = (): vscode.WorkspaceFolder | undefined =>
    (vscode.workspace.workspaceFolders ?? []).find((folder) => folder.uri.scheme === "file");
  const programDesk = new ProgramDesk({
    version: String((context.extension.packageJSON as { version?: unknown }).version ?? "0"),
    cwd: () => firstFolder()?.uri.fsPath,
    log: (record) =>
      log.record({
        call: "mcp",
        server: record.server,
        durationMs: record.durationMs,
        end: record.end,
        ...(record.listed === undefined ? {} : { programTools: record.listed }),
      }),
  });
  const ownPrograms = programTools(programBook, programDesk);
  tools.workspace.programs = {
    offer: () => (vscode.workspace.isTrusted ? ownPrograms.offer() : []),
    call: (offer, args, signal) =>
      vscode.workspace.isTrusted
        ? ownPrograms.call(offer, args, signal)
        : Promise.resolve({ failure: "off" as const }),
  };
  context.subscriptions.push({ dispose: () => programDesk.stopAll() });
  // Lot P8g (D-102): the user's own rules file, made by the editor when it is first opened or
  // written to, and changed only through the editor (its Undo takes a line back).
  const userRulesUri = vscode.Uri.joinPath(context.globalStorageUri, USER_RULES_FILE);
  const openUserRules = async (): Promise<vscode.TextDocument | undefined> => {
    try {
      await vscode.workspace.fs.createDirectory(context.globalStorageUri);
      const exists = await vscode.workspace.fs.stat(userRulesUri).then(
        () => true,
        () => false,
      );
      if (!exists) {
        const edit = new vscode.WorkspaceEdit();
        edit.createFile(userRulesUri, {
          contents: new TextEncoder().encode(MEMORY_PANEL.newFile),
        });
        if (!(await vscode.workspace.applyEdit(edit))) {
          return undefined;
        }
      }
      return await vscode.workspace.openTextDocument(userRulesUri);
    } catch {
      return undefined;
    }
  };
  const showUserRules = async (): Promise<void> => {
    const document = await openUserRules();
    if (document === undefined) {
      void vscode.window.showWarningMessage(MEMORY_PANEL.notSaved);
      return;
    }
    await vscode.window.showTextDocument(document, { preview: false });
  };
  // The file a line was remembered in, shown at its last line (where the line went), the panel
  // keeping the focus.
  const showRemembered = async (uri: vscode.Uri): Promise<void> => {
    const document = await vscode.workspace.openTextDocument(uri);
    const last = document.lineAt(Math.max(0, document.lineCount - 1)).range;
    const line =
      last.isEmpty && document.lineCount > 1 ? document.lineAt(document.lineCount - 2).range : last;
    await vscode.window.showTextDocument(document, {
      preview: true,
      preserveFocus: true,
      selection: new vscode.Range(line.start, line.start),
    });
  };
  const rememberForUser = async (fileLine: string): Promise<boolean> => {
    const document = await openUserRules();
    if (document === undefined || document.isDirty) {
      return false;
    }
    const before = document.getText();
    const after = withRemembered(before, fileLine);
    const edit = new vscode.WorkspaceEdit();
    edit.replace(
      userRulesUri,
      new vscode.Range(document.positionAt(0), document.positionAt(before.length)),
      after,
    );
    if (!(await vscode.workspace.applyEdit(edit))) {
      return false;
    }
    await document.save();
    await vscode.window.showTextDocument(document, { preview: true, preserveFocus: true });
    return true;
  };
  const askRemember = async (
    text: string,
    places: readonly RememberPlace[],
  ): Promise<{ text: string; place: RememberPlace } | undefined> => {
    const sentence = await vscode.window.showInputBox({
      title: MEMORY_PANEL.rememberTitle,
      prompt: MEMORY_PANEL.rememberPrompt,
      value: text,
      validateInput: (value) =>
        value.trim().length > MAX_REMEMBERED_CHARS ? MEMORY_PANEL.rememberPrompt : undefined,
    });
    if (sentence === undefined || sentence.trim() === "") {
      return undefined;
    }
    const items: (vscode.QuickPickItem & { place?: RememberPlace })[] = [
      ...places.map((place) =>
        place === "project"
          ? {
              label: MEMORY_PANEL.placeProject,
              detail: MEMORY_PANEL.placeProjectDetail,
              place,
            }
          : { label: MEMORY_PANEL.placeUser, detail: MEMORY_PANEL.placeUserDetail, place },
      ),
      { label: MEMORY_PANEL.placeNo },
    ];
    const picked = await vscode.window.showQuickPick(items, { title: MEMORY_PANEL.placeTitle });
    return picked?.place === undefined ? undefined : { text: sentence, place: picked.place };
  };
  const chatView = registerChatView(context, {
    userRules: () => readTextFile(userRulesUri.fsPath, MAX_USER_RULES_BYTES),
    askRemember,
    rememberForUser,
    // The user's own click on Save in the project: the editor's path of an edit, then the file
    // shown at its new line, so that its Undo is one key away (the morning's human test of P8g:
    // the file was written but not shown).
    rememberInProject: async (proposal) => {
      if (
        tools.workspace === undefined ||
        (await tools.workspace.applyProposal(proposal).catch(() => "not_applied")) !== "applied"
      ) {
        return false;
      }
      await showRemembered(vscode.Uri.file(proposal.absolute)).catch(() => undefined);
      return true;
    },
    // Lot P8i (D-104): a code block to the editor, by the user's click; the editor's Undo takes it.
    insertCode: async (text) => {
      const editor = vscode.window.activeTextEditor ?? vscode.window.visibleTextEditors[0];
      if (editor === undefined) {
        return false;
      }
      return editor.edit((builder) => {
        for (const selection of editor.selections) {
          builder.replace(selection, text);
        }
      });
    },
    openUntitled: async (text, language) => {
      const document = await vscode.workspace.openTextDocument({
        content: text,
        language: await editorLanguageId(language),
      });
      await vscode.window.showTextDocument(document, { preview: false });
    },
    ...(vscode.extensions.getExtension(MERMAID_EXTENSION) === undefined
      ? {}
      : {
          openDiagram: async (text: string) => {
            const fence = fenceFor(text);
            const document = await vscode.workspace.openTextDocument({
              content: `${fence}mermaid\n${text}\n${fence}\n`,
              language: "markdown",
            });
            await vscode.window.showTextDocument(document, { preview: true });
            await vscode.commands.executeCommand("markdown.showPreview", document.uri);
          },
        }),
    saveExport: async (fileName, build) => {
      const picked = await vscode.window.showQuickPick(
        [
          {
            label: CODE_PANEL.exportWithout,
            detail: CODE_PANEL.exportWithoutDetail,
            results: false,
          },
          { label: CODE_PANEL.exportWith, detail: CODE_PANEL.exportWithDetail, results: true },
        ],
        { title: CODE_PANEL.exportChoiceTitle },
      );
      if (picked === undefined) {
        return false;
      }
      const root = vscode.workspace.workspaceFolders?.find(
        (folder) => folder.uri.scheme === "file",
      );
      const target = await vscode.window.showSaveDialog({
        title: CODE_PANEL.exportChoiceTitle,
        saveLabel: CODE_PANEL.exportSaveLabel,
        filters: { Markdown: ["md"] },
        ...(root === undefined ? {} : { defaultUri: vscode.Uri.joinPath(root.uri, fileName) }),
      });
      if (target === undefined) {
        return false;
      }
      const edit = new vscode.WorkspaceEdit();
      edit.createFile(target, {
        overwrite: true,
        contents: new TextEncoder().encode(build(picked.results)),
      });
      const written = await vscode.workspace.applyEdit(edit);
      void (written
        ? vscode.window.showInformationMessage(CODE_PANEL.exported)
        : vscode.window.showWarningMessage(CODE_PANEL.exportFailed));
      return written;
    },
    editor: editorSource(excluded),
    platform: process.platform,
    notify: (kind, text) => {
      void (kind === "warning"
        ? vscode.window.showWarningMessage(text)
        : vscode.window.showInformationMessage(text));
    },
    resolve: async (): Promise<SessionResolution> => {
      const resolved = await resolve();
      return resolved.ok
        ? {
            ok: true,
            options: resolved.options,
            ...(resolved.target.edition === undefined ? {} : { edition: resolved.target.edition }),
          }
        : resolved;
    },
    log: (record) => log.record(record),
    workspace: tools.workspace,
    pickImages,
    // Lot P2t: machine-scoped, so a project's own settings file can never choose the mode.
    initialMode: () => {
      // Unset (empty, the default): the session carries the last mode picked (D-054 (16)).
      const value = vscode.workspace.getConfiguration(PREFIX).get<string>("initialMode", "");
      return isMode(value) ? value : undefined;
    },
    // Lot P2s: read again at every state, so a change of the setting applies at once.
    progressDisplay: () => {
      const value = vscode.workspace
        .getConfiguration(PREFIX)
        .get<string>("progressDisplay", "full");
      return isProgressDisplay(value) ? value : "full";
    },
    // Lot P4d: whether Escape stops the answer, read again at every state (on by default).
    escapeStops: () => vscode.workspace.getConfiguration(PREFIX).get<boolean>("escapeStops", true),
    openChannel: () => openDesktopChannel(),
    // Lot P3 (D-061): the desktop application's language, read only from its settings file.
    desktopLocale: async () => {
      const places = desktopPlaces(process.platform, process.env);
      if (places === undefined) {
        return undefined;
      }
      try {
        return parseDesktopLocale(await nodeDesktopFiles.readText(places.settingsFile));
      } catch {
        return undefined;
      }
    },
  });

  const editorChanged = debounce(() => void chatView.session.editorChanged());
  const editorEvents = { dispose: () => editorChanged.cancel() };

  function showState(state: ConnectionState): void {
    status.text = STATUS_LABELS[state];
    status.show();
  }

  async function refreshStatus(): Promise<void> {
    const ticket = ++refreshCounter;
    const resolved = await resolve();
    if (ticket !== refreshCounter) {
      return;
    }
    status.tooltip = statusTooltip(resolved.ok ? resolved.target.url : undefined);
    if (!resolved.ok) {
      void chatView.session.refreshModels();
      completion.update(undefined);
      if (resolved.reason === "invalid_server_url") {
        showState("error");
      } else {
        status.hide();
      }
      return;
    }
    let state: ConnectionState = "connected";
    // One model list for the status bar and the panel (Lot P0b).
    const models = getModels(resolved.options);
    void chatView.session.refreshModels(models);
    try {
      const result = await models;
      if (ticket === refreshCounter) {
        const model = completionModelOf(result);
        completion.update(model === undefined ? undefined : { options: resolved.options, model });
      }
    } catch (error) {
      state = stateFromCode(codeOf(error));
      if (ticket === refreshCounter) {
        completion.update(undefined);
      }
    }
    if (ticket === refreshCounter) {
      showState(state);
    }
  }

  async function setKey(): Promise<void> {
    const resolved = await resolve();
    if (!resolved.ok) {
      void vscode.window.showWarningMessage(UI.noServerForKey);
      return;
    }
    const input = await vscode.window.showInputBox({
      prompt: isPlainNetworkAddress(resolved.target.url) ? UI.keyPromptPlain : UI.keyPrompt,
      placeHolder:
        resolved.target.edition === "personal" ? UI.keyPlaceholderPersonal : UI.keyPlaceholder,
      password: true,
      ignoreFocusOut: true,
    });
    if (input === undefined) {
      return;
    }
    if (await saveKey(context.secrets, resolved.target.url, input)) {
      void vscode.window.showInformationMessage(UI.keySaved);
      void refreshStatus();
    } else {
      void vscode.window.showErrorMessage(UI.keyInvalid);
    }
  }

  async function clearKey(): Promise<void> {
    const resolved = await resolve();
    if (!resolved.ok) {
      void vscode.window.showWarningMessage(UI.noServerForKey);
      return;
    }
    await removeKey(context.secrets, resolved.target.url);
    void vscode.window.showInformationMessage(UI.keyCleared);
    void refreshStatus();
  }

  async function selectCaFile(): Promise<void> {
    const picked = await vscode.window.showOpenDialog({
      canSelectMany: false,
      canSelectFiles: true,
      canSelectFolders: false,
      title: UI.caDialogTitle,
      openLabel: UI.caDialogButton,
      filters: { Certificates: ["pem", "crt", "cer"] },
    });
    const file = picked?.[0]?.fsPath;
    if (file === undefined) {
      return;
    }
    try {
      await loadCaFile(file);
    } catch (error) {
      void vscode.window.showErrorMessage(describeCode(codeOf(error)));
      return;
    }
    await vscode.workspace
      .getConfiguration(PREFIX)
      .update("caFile", file, vscode.ConfigurationTarget.Global);
    void vscode.window.showInformationMessage(UI.caSaved);
    void refreshStatus();
  }

  async function testConnection(): Promise<void> {
    const resolved = await resolve();
    if (!resolved.ok) {
      const choice = await vscode.window.showWarningMessage(
        describeNoServer(resolved.reason),
        { modal: true },
        UI.actionOpenSettings,
      );
      if (choice === UI.actionOpenSettings) {
        void vscode.commands.executeCommand("workbench.action.openSettings", PREFIX);
      }
      return;
    }
    const report = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: UI.testing, cancellable: true },
      (_progress, token) => checkConnection(resolved.options, toSignal(token)),
    );
    showState(stateFromCode(report.failure?.code));
    const text = formatReport(
      report,
      resolved.target.url,
      resolved.target.edition,
      resolved.target.source === "installation",
    );
    const code = report.failure?.code;
    const actions =
      code === "key_needed"
        ? [UI.actionSetKey]
        : code === "certificate_untrusted"
          ? [UI.actionSelectCaFile]
          : [];
    const show = text.ok ? vscode.window.showInformationMessage : vscode.window.showWarningMessage;
    const choice = await show(text.headline, { modal: true, detail: text.detail }, ...actions);
    if (choice === UI.actionSetKey) {
      await setKey();
    } else if (choice === UI.actionSelectCaFile) {
      await selectCaFile();
    }
  }

  /**
   * Lot P8b (D-094): the skills found (the project's only in a trusted folder), each with its place
   * and a tick; what is left unticked is kept off for this workspace.
   */
  async function manageSkills(): Promise<void> {
    const root = vscode.workspace.isTrusted
      ? (vscode.workspace.workspaceFolders ?? []).find((folder) => folder.uri.scheme === "file")
      : undefined;
    const sources: SkillSource[] = [
      ...(root === undefined
        ? []
        : PROJECT_SKILL_FOLDERS.map((folder) => ({
            place: "project" as const,
            folder: vscode.Uri.joinPath(root.uri, folder).fsPath,
          }))),
      ...skillSources(),
    ];
    const before = skillsOff();
    const choices = skillChoices(await readSkills(nodeWorkspaceFs, sources), before);
    if (choices.length === 0) {
      void vscode.window.showInformationMessage(SKILL_PANEL.none);
      return;
    }
    const ticked = await vscode.window.showQuickPick(choices, {
      title: SKILL_PANEL.title,
      placeHolder: SKILL_PANEL.placeholder,
      canPickMany: true,
      matchOnDescription: true,
    });
    if (ticked === undefined) {
      return;
    }
    const off = skillsOffAfter(
      choices,
      ticked.map((choice) => choice.name),
      before,
    );
    await context.workspaceState.update(SKILLS_OFF_KEY, off.length === 0 ? undefined : off);
    chatView.session.toolsChanged();
  }

  // --- Lot P7j (D-114, D-115): Manage > Tools of Other Programs -------------------------------

  /** Starts a program if needed and reads its tools, a notification showing; `undefined` failed. */
  async function listProgram(
    entry: ProgramEntry,
    place: number,
  ): Promise<ListedTool[] | undefined> {
    try {
      return await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: PROGRAM_MANAGE.listing },
        () => programDesk.tools(entry, place),
      );
    } catch (error) {
      const end = error instanceof McpFailure ? error.end : "invalid";
      void vscode.window.showWarningMessage(PROGRAM_MANAGE.startFailed(entry.name, end));
      return undefined;
    }
  }

  /** The program's tools, ticked as the user chooses, ten at most over the whole list. */
  async function chooseProgramTools(name: string, listed: readonly ListedTool[]): Promise<void> {
    const entry = programBook.entries().find((each) => each.name === name);
    if (entry === undefined) {
      return;
    }
    const merged = knownTools(listed, entry.tools);
    if (merged.length === 0) {
      void vscode.window.showInformationMessage(PROGRAM_MANAGE.noTools(name));
      return;
    }
    const usable = merged.filter((tool) => unusable(name, tool) === undefined);
    if (usable.length < merged.length) {
      void vscode.window.showInformationMessage(
        PROGRAM_MANAGE.unusable(merged.length - usable.length),
      );
    }
    const items: (vscode.QuickPickItem & { name: string })[] = usable.map((tool) => {
      const old = entry.tools.find((each) => each.name === tool.name);
      const changed =
        old !== undefined &&
        old.ticked &&
        (old.changed === true || old.fingerprint !== tool.fingerprint);
      return {
        label: tool.name,
        name: tool.name,
        ...(changed ? { description: PROGRAM_MANAGE.changedMark } : {}),
        detail: cutDescription(tool.description),
        picked: tool.ticked,
      };
    });
    for (;;) {
      const picked = await vscode.window.showQuickPick(items, {
        title: PROGRAM_MANAGE.pickTitle(name),
        placeHolder: PROGRAM_MANAGE.pickPlaceholder(ticksLeft(programBook.entries(), name)),
        canPickMany: true,
        matchOnDetail: true,
      });
      if (picked === undefined) {
        return;
      }
      const chosen = new Set(picked.map((item) => item.name));
      const next = withTicks(programBook.entries(), name, listed, chosen);
      if (next === undefined) {
        await vscode.window.showWarningMessage(PROGRAM_MANAGE.tooMany, { modal: true });
        for (const item of items) {
          item.picked = chosen.has(item.name);
        }
        continue;
      }
      await programBook.save(next);
      void vscode.window.showInformationMessage(PROGRAM_MANAGE.saved(name, chosen.size));
      chatView.session.toolsChanged();
      return;
    }
  }

  /**
   * Adds a program: its name, its command and its values (or a project's proposal, shown as it is
   * written), the whole command shown before the first start, then its tools to tick.
   */
  async function addProgram(proposed?: ProposedProgram): Promise<void> {
    const entries = programBook.entries();
    if (entries.length >= MAX_PROGRAMS) {
      void vscode.window.showWarningMessage(PROGRAM_MANAGE.full);
      return;
    }
    const typed = await vscode.window.showInputBox({
      title: PROGRAM_MANAGE.title,
      prompt: PROGRAM_MANAGE.namePrompt,
      value: proposed === undefined ? "" : freeName(entries, proposed.name),
      validateInput: (value) =>
        !isProgramName(value.trim())
          ? PROGRAM_MANAGE.nameInvalid
          : entries.some((entry) => entry.name === value.trim())
            ? PROGRAM_MANAGE.nameTaken
            : undefined,
    });
    if (typed === undefined) {
      return;
    }
    const name = typed.trim();
    let command: string;
    let args: string[];
    let env: Record<string, string>;
    if (proposed === undefined) {
      const refusal = (line: string): string | undefined => {
        const parts = splitCommandLine(line);
        const refused = checkLaunch(parts[0] ?? "", parts.slice(1));
        return refused === undefined ? undefined : PROGRAM_COMMAND_REFUSALS[refused];
      };
      const line = await vscode.window.showInputBox({
        title: PROGRAM_MANAGE.title,
        prompt: PROGRAM_MANAGE.commandPrompt,
        placeHolder: PROGRAM_MANAGE.commandPlaceholder,
        validateInput: refusal,
      });
      if (line === undefined || refusal(line) !== undefined) {
        return;
      }
      const parts = splitCommandLine(line);
      command = parts[0] ?? "";
      args = parts.slice(1);
      const values = await vscode.window.showInputBox({
        title: PROGRAM_MANAGE.title,
        prompt: PROGRAM_MANAGE.environmentPrompt,
        validateInput: (value) =>
          parseEnvironment(value) === undefined ? PROGRAM_MANAGE.environmentInvalid : undefined,
      });
      if (values === undefined) {
        return;
      }
      env = parseEnvironment(values) ?? {};
    } else {
      command = proposed.command;
      args = [...proposed.args];
      env = { ...proposed.env };
    }
    const go = await vscode.window.showWarningMessage(
      PROGRAM_MANAGE.confirmTitle(name),
      {
        modal: true,
        detail:
          proposed === undefined
            ? PROGRAM_MANAGE.confirmDetail(commandLine(command, args), Object.keys(env))
            : PROGRAM_MANAGE.confirmProposalDetail(commandLine(command, args), env),
      },
      PROGRAM_MANAGE.confirmButton,
    );
    if (go !== PROGRAM_MANAGE.confirmButton) {
      return;
    }
    const entry: ProgramEntry = { name, command, args, env, on: true, tools: [] };
    const listed = await listProgram(entry, entries.length + 1);
    if (listed === undefined) {
      programDesk.stop(name);
      return;
    }
    await programBook.save([...programBook.entries(), entry]);
    await chooseProgramTools(name, listed);
  }

  /** What the user can do with one program of the list. */
  async function programActions(name: string): Promise<void> {
    const entries = programBook.entries();
    const place = entries.findIndex((entry) => entry.name === name);
    const entry = entries[place];
    if (entry === undefined) {
      return;
    }
    const actions = [
      PROGRAM_MANAGE.chooseTools,
      entry.on ? PROGRAM_MANAGE.switchOff : PROGRAM_MANAGE.switchOn,
      PROGRAM_MANAGE.showCommand,
      PROGRAM_MANAGE.remove,
    ];
    const action = await vscode.window.showQuickPick(
      actions.map((label) => ({ label })),
      { title: name },
    );
    switch (action?.label) {
      case PROGRAM_MANAGE.chooseTools: {
        const listed = await listProgram(entry, place + 1);
        if (listed !== undefined) {
          await chooseProgramTools(name, listed);
        }
        return;
      }
      case PROGRAM_MANAGE.switchOff:
      case PROGRAM_MANAGE.switchOn:
        await programBook.save(switched(entries, name, !entry.on));
        if (entry.on) {
          programDesk.stop(name, "off");
        }
        chatView.session.toolsChanged();
        return;
      case PROGRAM_MANAGE.showCommand:
        await vscode.window.showInformationMessage(PROGRAM_MANAGE.commandTitle(name), {
          modal: true,
          detail: PROGRAM_MANAGE.commandDetail(
            commandLine(entry.command, entry.args),
            Object.keys(entry.env),
          ),
        });
        return;
      case PROGRAM_MANAGE.remove: {
        const sure = await vscode.window.showWarningMessage(
          PROGRAM_MANAGE.removeConfirm(name),
          { modal: true },
          PROGRAM_MANAGE.remove,
        );
        if (sure === PROGRAM_MANAGE.remove) {
          await programBook.save(without(programBook.entries(), name));
          programDesk.stop(name, "off");
          chatView.session.toolsChanged();
        }
        return;
      }
      default:
        return;
    }
  }

  /** Manage > Tools of Other Programs: the list, Add a Program, and each program's actions. */
  async function managePrograms(): Promise<void> {
    if (!vscode.workspace.isTrusted) {
      void vscode.window.showWarningMessage(PROGRAM_MANAGE.untrusted);
      return;
    }
    await programBook.load();
    const items: (vscode.QuickPickItem & { name?: string })[] = [
      { label: PROGRAM_MANAGE.add, detail: PROGRAM_MANAGE.addDetail },
      ...programBook.entries().map((entry) => ({
        label: entry.name,
        name: entry.name,
        description: PROGRAM_MANAGE.describe(
          entry.on,
          entry.tools.filter((tool) => tool.ticked).length,
          entry.tools.length,
        ),
        detail: commandLine(entry.command, entry.args),
      })),
    ];
    const picked = await vscode.window.showQuickPick(items, {
      title: PROGRAM_MANAGE.title,
      matchOnDetail: true,
    });
    if (picked === undefined) {
      return;
    }
    await (picked.name === undefined ? addProgram() : programActions(picked.name));
  }

  /**
   * A project's `.vscode/mcp.json` or `mcp.json` proposes programs: said once for each version of
   * the file, in a trusted folder; nothing starts unless the user adds one in Manage's way.
   */
  async function proposePrograms(): Promise<void> {
    const root = firstFolder();
    if (!vscode.workspace.isTrusted || root === undefined) {
      return;
    }
    for (const file of PROPOSING_FILES) {
      const bytes = await vscode.workspace.fs.readFile(vscode.Uri.joinPath(root.uri, file)).then(
        (read) => read,
        () => undefined,
      );
      if (bytes === undefined || bytes.length > MAX_PROPOSAL_BYTES) {
        continue;
      }
      const text = new TextDecoder().decode(bytes);
      const digest = proposalDigest(text);
      const seen = context.workspaceState.get<unknown>(PROPOSALS_KEY);
      const known = Array.isArray(seen) ? seen.filter((each) => typeof each === "string") : [];
      if (known.includes(digest)) {
        continue;
      }
      await context.workspaceState.update(PROPOSALS_KEY, [...known, digest].slice(-20));
      const proposals = parseProposals(text);
      await programBook.load();
      const fresh = (proposals?.programs ?? []).filter(
        (program) => !isListed(programBook.entries(), program),
      );
      if (fresh.length === 0) {
        continue;
      }
      const choice = await vscode.window.showInformationMessage(
        PROGRAM_MANAGE.proposal(file, fresh.length, proposals?.network ?? 0),
        PROGRAM_MANAGE.look,
      );
      if (choice !== PROGRAM_MANAGE.look) {
        return;
      }
      const picked = await vscode.window.showQuickPick(
        fresh.map((program) => ({
          label: program.name,
          detail: commandLine(program.command, program.args),
          program,
        })),
        {
          title: PROGRAM_MANAGE.proposalTitle,
          placeHolder: PROGRAM_MANAGE.proposalPlaceholder,
          matchOnDetail: true,
        },
      );
      if (picked !== undefined) {
        await addProgram(picked.program);
      }
      return;
    }
  }

  // --- Lot P7l (D-120): Manage > Hooks -------------------------------------------------------

  /**
   * Manage > Hooks: Turn All Hooks Off (or On) for this project, then each command of the list with
   * its state; picking one marks it Run After Each Edit or takes the mark away (at most
   * `MAX_HOOKS`). A command the rules of commands would ask about, or refuse, says why.
   */
  async function manageHooks(): Promise<void> {
    const list = parseListed(context.workspaceState.get<unknown>(COMMANDS_KEY));
    if (list.length === 0) {
      void vscode.window.showInformationMessage(HOOK_MANAGE.none);
      return;
    }
    const off = context.workspaceState.get<unknown>(HOOKS_OFF_KEY) === true;
    const runner = tools.workspace.commands;
    const roots = tools.workspace.roots();
    const windowsShell = runner?.windowsShell?.();
    const items: (vscode.QuickPickItem & { command?: string })[] = [
      off
        ? { label: HOOK_MANAGE.allOn, detail: HOOK_MANAGE.allOnDetail }
        : { label: HOOK_MANAGE.allOff, detail: HOOK_MANAGE.allOffDetail },
      ...list.map((entry) => {
        const refusal = describeHookRefusal(
          hookJudgement(entry.command, {
            roots,
            posixShell: runner?.posixShell() ?? false,
            ...(windowsShell === undefined ? {} : { windowsShell }),
          }),
        );
        return {
          label: entry.command,
          description:
            entry.hook !== true ? HOOK_MANAGE.off : off ? HOOK_MANAGE.onButOff : HOOK_MANAGE.on,
          ...(refusal === undefined ? {} : { detail: HOOK_MANAGE.refused(refusal) }),
          command: entry.command,
        };
      }),
    ];
    const picked = await vscode.window.showQuickPick(items, {
      title: HOOK_MANAGE.title,
      placeHolder: HOOK_MANAGE.placeholder,
    });
    if (picked === undefined) {
      return;
    }
    if (picked.command === undefined) {
      await context.workspaceState.update(HOOKS_OFF_KEY, off ? undefined : true);
    } else {
      const on = list.find((entry) => entry.command === picked.command)?.hook !== true;
      const changed = withHook(list, picked.command, on);
      if (changed === undefined) {
        void vscode.window.showWarningMessage(HOOK_MANAGE.full);
        return;
      }
      await context.workspaceState.update(COMMANDS_KEY, changed);
    }
    chatView.session.toolsChanged();
  }

  async function manage(): Promise<void> {
    const items = [
      { label: UI.manageItems.setKey, command: COMMANDS.setKey },
      { label: UI.manageItems.clearKey, command: COMMANDS.clearKey },
      { label: UI.manageItems.selectCaFile, command: COMMANDS.selectCaFile },
      { label: UI.manageItems.testConnection, command: COMMANDS.testConnection },
      { label: UI.manageItems.showOutput, command: COMMANDS.showOutput },
      // Lot P8b (D-094): which skills the model may choose in this workspace.
      { label: SKILL_PANEL.manageItem, command: undefined },
      // Lot P8g (D-102): the user's own rules for every project, opened (made when missing).
      { label: MEMORY_PANEL.manageItem, command: undefined, detail: MEMORY_PANEL.manageDetail },
      // Lot P7j (D-114): the programs whose tools the agent may use, each call asked first.
      { label: PROGRAM_MANAGE.item, command: undefined, detail: PROGRAM_MANAGE.itemDetail },
      // Lot P7l (D-120): the commands of the list that run after each edit.
      { label: HOOK_MANAGE.item, command: undefined, detail: HOOK_MANAGE.itemDetail },
      // Lot P7b: not a command of the palette; the copies are the extension's own files.
      { label: REPOSITORY_PANEL.deleteAll, command: undefined },
    ];
    const picked = await vscode.window.showQuickPick(items, {
      title: UI.manageTitle,
      placeHolder: UI.managePlaceholder,
    });
    if (picked === undefined) {
      return;
    }
    if (picked.label === SKILL_PANEL.manageItem) {
      await manageSkills();
    } else if (picked.label === MEMORY_PANEL.manageItem) {
      await showUserRules();
    } else if (picked.label === PROGRAM_MANAGE.item) {
      await managePrograms();
    } else if (picked.label === HOOK_MANAGE.item) {
      await manageHooks();
    } else if (picked.command !== undefined) {
      await vscode.commands.executeCommand(picked.command);
    } else if (await repositories.empty()) {
      void vscode.window.showInformationMessage(REPOSITORY_PANEL.deleted);
    } else {
      void vscode.window.showWarningMessage(REPOSITORY_PANEL.deleteFailed);
    }
  }

  // --- Lot P8h (D-103): Edit Selection, the edit in place ---------------------------------------

  let editing: AbortController | undefined;

  /** Escape, or the notification's Cancel: the request ends, nothing is changed. */
  function stopEdit(): void {
    editing?.abort();
  }

  /** The part's reference and the words in a new conversation of the panel, not sent. */
  function continueWith(text: string): void {
    void chatView.session.continueInPanel(text).catch(() => undefined);
  }

  async function editSelection(): Promise<void> {
    const started = Date.now();
    const finish = (end: InPlaceEnd, counts: Partial<CallRecord> = {}): void => {
      log.record({ call: "edit_in_place", durationMs: Date.now() - started, end, ...counts });
    };
    /** Why nothing was sent or shown, in plain words; Continue in the Panel when it may help. */
    const refuse = (end: Exclude<InPlaceEnd, "shown">, carry?: string): void => {
      finish(end);
      if (end === "stopped" || end === "no_instruction") {
        if (end === "stopped") {
          vscode.window.setStatusBarMessage(INPLACE_PANEL.ends.stopped, 5000);
        }
        return;
      }
      const text = INPLACE_PANEL.ends[end];
      if (carry === undefined) {
        void vscode.window.showWarningMessage(text);
        return;
      }
      void vscode.window
        .showWarningMessage(text, INPLACE_PANEL.continueButton)
        .then((picked) => (picked === undefined ? undefined : continueWith(carry)));
    };
    if (editing !== undefined) {
      vscode.window.setStatusBarMessage(INPLACE_PANEL.writing, 5000);
      return;
    }
    const editor = vscode.window.activeTextEditor;
    if (editor === undefined) {
      refuse("no_editor");
      return;
    }
    const document = editor.document;
    if (document.uri.scheme !== "file") {
      refuse("not_file");
      return;
    }
    if (!vscode.workspace.isTrusted) {
      refuse("untrusted");
      return;
    }
    const absolute = document.uri.fsPath;
    const display = vscode.workspace.asRelativePath(document.uri, false).replace(/\\/g, "/");
    if (excluded(display)) {
      refuse("excluded");
      return;
    }
    const text = document.getText();
    let part: InPlacePart;
    if (editor.selection.isEmpty) {
      // Without a selection: the function around the cursor, selected before anything is asked.
      const symbols = await tools.workspace.language?.documentSymbols(absolute).catch(() => []);
      const around = functionAround(outlineOf(symbols ?? []), editor.selection.active.line);
      if (around === undefined) {
        refuse("no_function");
        return;
      }
      part = wholeLines(
        text,
        document.offsetAt(new vscode.Position(around.startLine, 0)),
        document.offsetAt(
          document.lineAt(Math.min(around.endLine, document.lineCount - 1)).range.end,
        ),
      );
      const range = new vscode.Range(
        document.positionAt(part.start),
        document.positionAt(part.end),
      );
      editor.selection = new vscode.Selection(range.start, range.end);
      editor.revealRange(range, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
    } else {
      part = wholeLines(
        text,
        document.offsetAt(editor.selection.start),
        document.offsetAt(editor.selection.end),
      );
    }
    const roots = tools.workspace.roots();
    const reference = referencesFor([workingPath(absolute, roots, process.platform)], {
      from: part.fromLine,
      to: part.toLine,
    }).texts[0];
    if (part.end - part.start > MAX_INPLACE_CHARS) {
      refuse("too_large", continueText(reference, ""));
      return;
    }
    const instruction = instructionOf(
      await vscode.window.showInputBox({
        title: INPLACE_PANEL.title(part.fromLine, part.toLine),
        prompt: INPLACE_PANEL.prompt,
        placeHolder: INPLACE_PANEL.placeholder,
      }),
    );
    if (instruction === undefined) {
      refuse("no_instruction");
      return;
    }
    const carry = continueText(reference, instruction);
    const version = document.version;
    const problems = vscode.languages
      .getDiagnostics(document.uri)
      .filter(
        (diagnostic) =>
          diagnostic.range.start.line + 1 >= part.fromLine &&
          diagnostic.range.start.line + 1 <= part.toLine,
      )
      .map((diagnostic) => ({
        line: diagnostic.range.start.line + 1,
        severity: SEVERITY_WORDS[diagnostic.severity] ?? "problem",
        message: diagnostic.message,
      }));
    const request = {
      display,
      language: document.languageId,
      text,
      part,
      instruction,
      problems,
    };
    const controller = new AbortController();
    editing = controller;
    void vscode.commands.executeCommand("setContext", `${PREFIX}.editingInPlace`, true);
    const asked = Date.now();
    let firstMs: number | undefined;
    let outcome: Awaited<ReturnType<typeof chatView.session.editInPlace>>;
    try {
      outcome = await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, cancellable: true },
        async (progress, token) => {
          token.onCancellationRequested(() => controller.abort());
          progress.report({ message: INPLACE_PANEL.waiting });
          return chatView.session.editInPlace(request, controller.signal, () => {
            firstMs = Date.now() - asked;
            progress.report({ message: INPLACE_PANEL.writing });
          });
        },
      );
    } finally {
      editing = undefined;
      void vscode.commands.executeCommand("setContext", `${PREFIX}.editingInPlace`, false);
    }
    if (!outcome.ok) {
      refuse(outcome.end, outcome.end === "failed" ? carry : undefined);
      return;
    }
    const read = readInPlaceAnswer(outcome.answer, request);
    if (!read.ok) {
      refuse(read.end, read.end === "not_code" ? carry : undefined);
      return;
    }
    if (document.isClosed || document.version !== version) {
      refuse("changed");
      return;
    }
    const proposal = inPlaceProposal(absolute, display, text, part, read.text);
    const workspace = tools.workspace;
    const desk = inPlaceDesk(proposal, {
      changed: () => void workspace.updateProposal?.(proposal).catch(() => undefined),
      settle: (edit) => {
        void (async () => {
          await workspace.closeProposal(proposal).catch(() => undefined);
          if (edit === undefined) {
            return;
          }
          // Applied in the open document, unsaved as the user left it; the editor's Undo takes it back.
          if (
            document.isClosed ||
            document.version !== version ||
            document.getText() !== edit.before
          ) {
            void vscode.window.showWarningMessage(INPLACE_PANEL.ends.changed);
            return;
          }
          const change = new vscode.WorkspaceEdit();
          change.replace(
            document.uri,
            new vscode.Range(document.positionAt(edit.start), document.positionAt(edit.end)),
            edit.newText,
          );
          if (await vscode.workspace.applyEdit(change)) {
            vscode.window.setStatusBarMessage(INPLACE_PANEL.applied, 5000);
          } else {
            void vscode.window.showWarningMessage(INPLACE_PANEL.ends.changed);
          }
        })().catch(() => undefined);
      },
    });
    await workspace.showProposal(proposal, desk).catch(() => undefined);
    finish("shown", {
      firstMs,
      changes: desk.review.changes.length,
      problems: problems.length,
      chars: part.end - part.start,
    });
    void vscode.window
      .showInformationMessage(INPLACE_PANEL.shown, INPLACE_PANEL.continueButton)
      .then((picked) => (picked === undefined ? undefined : continueWith(carry)));
  }

  context.subscriptions.push(
    output,
    status,
    vscode.commands.registerCommand(COMMANDS.editSelection, () =>
      editSelection().catch(() => {
        editing = undefined;
      }),
    ),
    vscode.commands.registerCommand(COMMANDS.stopEdit, stopEdit),
    vscode.commands.registerCommand(COMMANDS.exportConversation, () =>
      chatView.session.exportShown().catch(() => undefined),
    ),
    chatView.registration,
    tools.registration,
    { dispose: () => webReader.close() },
    vscode.workspace.onDidGrantWorkspaceTrust(() => {
      chatView.session.toolsChanged();
      void proposePrograms().catch(() => undefined);
    }),
    vscode.workspace.onDidChangeWorkspaceFolders(() => chatView.session.toolsChanged()),
    vscode.commands.registerCommand(COMMANDS.manage, manage),
    vscode.commands.registerCommand(COMMANDS.setKey, setKey),
    vscode.commands.registerCommand(COMMANDS.clearKey, clearKey),
    vscode.commands.registerCommand(COMMANDS.selectCaFile, selectCaFile),
    vscode.commands.registerCommand(COMMANDS.testConnection, testConnection),
    vscode.commands.registerCommand(COMMANDS.showOutput, () => output.show()),
    // Lot P2g: Alt+K and Add to Chat put references in the panel's composer.
    vscode.commands.registerCommand(COMMANDS.insertReference, () =>
      chatView.session.insertReference(),
    ),
    vscode.commands.registerCommand(COMMANDS.addToChat, (...args: unknown[]) =>
      chatView.session.addToChat(urisOf(args)),
    ),
    // Lot P4c: Fix with Cabinet Coder, the quick fix on an error or a warning.
    vscode.languages.registerCodeActionsProvider({ scheme: "file" }, fixActions(), {
      providedCodeActionKinds: [vscode.CodeActionKind.QuickFix],
    }),
    vscode.commands.registerCommand(COMMANDS.fixWith, (problems: unknown) => {
      const taken = fixArguments(problems);
      if (taken.length > 0) {
        chatView.session.fixWith(taken);
      }
    }),
    // Lot P4d: Focus Input, and the new conversation's key (its binding asks for the setting).
    vscode.commands.registerCommand(COMMANDS.focusInput, () => chatView.session.focusInput()),
    // Lot P8j (D-105): the heading of the last answer, for a screen reader to read on from.
    vscode.commands.registerCommand(COMMANDS.goToLastAnswer, () =>
      chatView.session.focusLastAnswer(),
    ),
    vscode.commands.registerCommand(COMMANDS.dictate, () => chatView.session.dictate()),
    vscode.commands.registerCommand(COMMANDS.newConversation, () =>
      chatView.session.newConversationKey(),
    ),
    // Lot P5c: what the conversation shown changed, file by file.
    vscode.commands.registerCommand(COMMANDS.reviewChanges, () =>
      chatView.session.receive({ type: "showChanges" }),
    ),
    // Lot P2g: the editor's context, looked at again a moment after a burst of events.
    editorEvents,
    vscode.window.onDidChangeActiveTextEditor(() => editorChanged()),
    vscode.window.onDidChangeTextEditorSelection(() => editorChanged()),
    vscode.workspace.onDidChangeTextDocument((event) => {
      // An edit of the shown file (one the panel applied included) may move or replace the selection.
      if (event.document === vscode.window.activeTextEditor?.document) {
        editorChanged();
      }
    }),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (
        event.affectsConfiguration(`${PREFIX}.progressDisplay`) ||
        event.affectsConfiguration(`${PREFIX}.escapeStops`)
      ) {
        chatView.session.progressChanged();
      }
      if (
        event.affectsConfiguration("files.exclude") ||
        event.affectsConfiguration("search.exclude")
      ) {
        excludes = readExcludes();
        editorChanged();
      }
      if (CONTEXT_SETTINGS.some((name) => event.affectsConfiguration(`${PREFIX}.${name}`))) {
        editorChanged();
      }
      // Only the settings that name the server need its model list again; a display or mode
      // setting does not.
      if (SERVER_SETTINGS.some((name) => event.affectsConfiguration(`${PREFIX}.${name}`))) {
        void refreshStatus();
      }
    }),
    { dispose: closeAgents },
  );
  void refreshStatus();
  // Lot P7j (D-114): a project's file that proposes programs is said once; nothing starts.
  void proposePrograms().catch(() => undefined);
  // Lot P8m (D-122): once per installation, where the panel is, with a button that shows it.
  if (context.globalState.get<boolean>(FIRST_START_KEY) !== true) {
    void context.globalState.update(FIRST_START_KEY, true);
    void vscode.window.showInformationMessage(UI.firstStart, UI.firstStartOpen).then((choice) => {
      if (choice === UI.firstStartOpen) {
        chatView.session.focusInput();
      }
    });
  }
}

export function deactivate(): void {
  closeAgents();
}
