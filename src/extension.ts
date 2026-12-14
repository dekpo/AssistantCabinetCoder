/**
 * The thin VS Code adapter: the chat panel's registration, the editor side of its tools, secret
 * storage, commands and the status bar. Everything it calls is tested elsewhere; it holds no logic
 * of its own beyond wiring.
 */
import * as vscode from "vscode";
import {
  checkConnection,
  getModels,
  stateFromCode,
  type ClientOptions,
  type ConnectionState,
} from "./client";
import { codeOf } from "./codes";
import type { CommandEnd, CommandRunner } from "./commands";
import { createDesktopBridge, nodeDesktopFiles, openDesktopIndex } from "./desktop";
import { discoverServer, readTextFile, type NoServerReason, type Target } from "./discovery";
import {
  debounce,
  excludePatterns,
  isExcludedPath,
  readEnd,
  selectionLines,
  type EditorFacts,
} from "./editorcontext";
import type { SafePattern } from "./patterns";
import { MENU_EXCLUDE_GLOB } from "./fileindex";
import { readKey, removeKey, saveKey } from "./keys";
import { parseDesktopLocale } from "./language";
import { CallLog } from "./log";
import {
  describeCode,
  describeNoServer,
  describeProposalTitle,
  formatReport,
  PANEL,
  PROBLEMS_PANEL,
  STATUS_LABELS,
  STATUS_TOOLTIP,
  TERMINAL_NAME,
  UI,
} from "./messages";
import { isMode, planUndo } from "./modes";
import { desktopPlaces } from "./platform";
import { isProgressDisplay } from "./protocol";
import type { LanguageService, ServiceLocation, ServiceSymbol } from "./navigation";
import { registerChatView } from "./panel";
import {
  PROBLEM_SEVERITIES,
  fixArguments,
  waitForQuiet,
  type EditorProblem,
  type ProblemSource,
} from "./problems";
import type { EditorSource, PickedImage, SessionResolution, SessionWorkspace } from "./session";
import type { EditProposal } from "./tools";
import { closeAgents, loadCaFile } from "./transport";
import { IMAGE_EXTENSIONS, MAX_IMAGE_BYTES, nodeWorkspaceFs } from "./workspace";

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
} as const;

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
            if (event.uris.some((uri) => uri.scheme === "file" && uri.fsPath === absolute)) {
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

/** The scheme of the read-only documents that show a proposed change in the diff view. */
const PROPOSAL_SCHEME = "assistant-cabinet-coder-proposal";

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
function editorCommands(): { runner: CommandRunner; registration: vscode.Disposable } {
  let usable = true;
  let terminal: vscode.Terminal | undefined;
  const closeLast = (): void => {
    terminal?.dispose();
    terminal = undefined;
  };

  const runner: CommandRunner = {
    available: () => usable,
    // Measured on macOS only (docs/COMMANDS-DESIGN.md): elsewhere a listed command asks too.
    posixShell: () => process.platform === "darwin" && /\/(zsh|bash)$/.test(vscode.env.shell),
    start: async (line, folder, onOutput, signal) => {
      // The terminal of the command before stayed visible until now.
      closeLast();
      const shown = vscode.window.createTerminal({
        name: TERMINAL_NAME,
        cwd: folder,
        // No colours, no pager that waits for a key, no watch mode.
        env: { NO_COLOR: "1", PAGER: "cat", GIT_PAGER: "cat", CI: "1" },
        isTransient: true,
      });
      terminal = shown;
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
      };
    },
  };
  return { runner, registration: { dispose: closeLast } };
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
 * The editor side of the panel's tools (Lot P0b): whether they may run, the workspace folders, the
 * read-only file system, the diff view of a proposed change (a read-only virtual document on the
 * right) and the edit itself, applied with `WorkspaceEdit` only after the user's click, so that the
 * editor's Undo reverts it, then saved so that the next read sees it.
 */
function editorWorkspace(excluded: (relative: string) => boolean): {
  workspace: SessionWorkspace;
  registration: vscode.Disposable;
} {
  const contents = new Map<string, string>();
  const views = new WeakMap<EditProposal, { left: vscode.Uri; right: vscode.Uri }>();
  let counter = 0;
  const commands = editorCommands();

  function viewOf(proposal: EditProposal): { left: vscode.Uri; right: vscode.Uri } {
    let view = views.get(proposal);
    if (view === undefined) {
      counter += 1;
      const right = vscode.Uri.from({
        scheme: PROPOSAL_SCHEME,
        path: `/${proposal.display}`,
        query: `proposal-${counter}`,
      });
      const left =
        proposal.kind === "edit"
          ? vscode.Uri.file(proposal.absolute)
          : vscode.Uri.from({
              scheme: PROPOSAL_SCHEME,
              path: `/${proposal.display}`,
              query: `empty-${counter}`,
            });
      contents.set(right.toString(), proposal.after);
      contents.set(left.toString(), "");
      view = { left, right };
      views.set(proposal, view);
    }
    return view;
  }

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
    fs: nodeWorkspaceFs,
    language: editorLanguage(),
    // Lot P4c: the editor's problems, for `list_problems` and an applied edit's result.
    problems: editorProblems(),
    // Lot P5b (D-073): the commands, in the editor's own visible terminal.
    commands: commands.runner,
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
        (document) => document.isDirty && document.uri.fsPath === absolute,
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
    showProposal: async (proposal) => {
      const { left, right } = viewOf(proposal);
      await vscode.commands.executeCommand(
        "vscode.diff",
        left,
        right,
        describeProposalTitle(proposal.display),
        { preview: true, preserveFocus: true },
      );
    },
    closeProposal: async (proposal) => {
      const view = views.get(proposal);
      if (view === undefined) {
        return;
      }
      const tabs = vscode.window.tabGroups.all
        .flatMap((group) => group.tabs)
        .filter(
          (tab) =>
            tab.input instanceof vscode.TabInputTextDiff &&
            tab.input.modified.toString() === view.right.toString(),
        );
      contents.delete(view.right.toString());
      contents.delete(view.left.toString());
      if (tabs.length > 0) {
        await vscode.window.tabGroups.close(tabs, true);
      }
    },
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
      const document = await vscode.workspace.openTextDocument(uri);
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
    // Lot P2t: the panel's Undo, through the editor, only on a file exactly as the edit left it.
    revertEdit: async (applied) => {
      const uri = vscode.Uri.file(applied.absolute);
      let document: vscode.TextDocument;
      try {
        document = await vscode.workspace.openTextDocument(uri);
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

  const registration = vscode.workspace.registerTextDocumentContentProvider(PROPOSAL_SCHEME, {
    provideTextDocumentContent: (uri) => contents.get(uri.toString()) ?? "",
  });
  return { workspace, registration: vscode.Disposable.from(registration, commands.registration) };
}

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
      readText: (file) => readTextFile(file),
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
  const tools = editorWorkspace(excluded);
  const chatView = registerChatView(context, {
    editor: editorSource(excluded),
    platform: process.platform,
    notify: (kind, text) => {
      void (kind === "warning"
        ? vscode.window.showWarningMessage(text)
        : vscode.window.showInformationMessage(text));
    },
    resolve: async (): Promise<SessionResolution> => {
      const resolved = await resolve();
      return resolved.ok ? { ok: true, options: resolved.options } : resolved;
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
    if (!resolved.ok) {
      void chatView.session.refreshModels();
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
      await models;
    } catch (error) {
      state = stateFromCode(codeOf(error));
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
      prompt: UI.keyPrompt,
      placeHolder: UI.keyPlaceholder,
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
    const text = formatReport(report, resolved.target.url);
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

  async function manage(): Promise<void> {
    const items = [
      { label: UI.manageItems.setKey, command: COMMANDS.setKey },
      { label: UI.manageItems.clearKey, command: COMMANDS.clearKey },
      { label: UI.manageItems.selectCaFile, command: COMMANDS.selectCaFile },
      { label: UI.manageItems.testConnection, command: COMMANDS.testConnection },
      { label: UI.manageItems.showOutput, command: COMMANDS.showOutput },
    ];
    const picked = await vscode.window.showQuickPick(items, {
      title: UI.manageTitle,
      placeHolder: UI.managePlaceholder,
    });
    if (picked !== undefined) {
      await vscode.commands.executeCommand(picked.command);
    }
  }

  context.subscriptions.push(
    output,
    status,
    chatView.registration,
    tools.registration,
    vscode.workspace.onDidGrantWorkspaceTrust(() => chatView.session.toolsChanged()),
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
    vscode.commands.registerCommand(COMMANDS.newConversation, () =>
      chatView.session.newConversationKey(),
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
}

export function deactivate(): void {
  closeAgents();
}
