/**
 * The thin VS Code adapter of the chat panel: the webview view, its page, the store's folder in the
 * extension's private storage, the confirmations of a deletion and of a working tab's close, the
 * remembered model, the list of open tabs and the workstation's random label. Everything it calls
 * is tested elsewhere (`tabs`, the sessions, `page`, `store`); it holds no logic of its own.
 */
import { randomUUID } from "node:crypto";
import * as path from "node:path";
import * as vscode from "vscode";
import type { Channel } from "./channel";
import type { CallRecord } from "./log";
import { PANEL, ROLE_PANEL, TABS_PANEL } from "./messages";
import type { Mode } from "./modes";
import { newNonce, panelHtml } from "./page";
import type { ProgressDisplay } from "./protocol";
import {
  ChatSession,
  type EditorSource,
  type PickedImage,
  type SessionHost,
  type SessionResolution,
  type SessionWorkspace,
} from "./session";
import { FileStore, newConversationId } from "./store";
import { ConversationTabs, type SharedHost } from "./tabs";

export const VIEW_ID = "assistantCabinetCoder.chat";
const MODEL_KEY = "assistantCabinetCoder.panelModel";
/**
 * Lot P9a (D-128): the address of the server whose model list was read last, so that a change of
 * server is seen after a reload too; an address only, in this workspace's storage.
 */
const SERVER_KEY = "assistantCabinetCoder.panelServer";
/** Lot P4e (D-069): the open tabs (conversation ids, their order, the one shown), ids only. */
const TABS_KEY = "assistantCabinetCoder.panelTabs";
/**
 * Lot P5b (D-073): the commands the user put on this project's list, with a digest of the file that
 * defines each: in the editor's storage of this workspace, on this machine, never in the project.
 */
export const COMMANDS_KEY = "assistantCabinetCoder.commandList";
/**
 * Lot P7l (D-120): `true` while the user turned every hook of this project off (Manage > Hooks),
 * in the same storage of this workspace; absent otherwise.
 */
export const HOOKS_OFF_KEY = "assistantCabinetCoder.hooksOff";
/**
 * Lot P4f (server D-140): a random label of this workstation, made once and kept in the
 * extension's own storage (not synchronised), so that the server's line can tell its requests from
 * another's. It names nobody; never logged, never shown.
 */
const WORKSTATION_KEY = "assistantCabinetCoder.workstationId";
/** Lot P8n (D-113): whether the panel reads aloud (true or false, nothing else). */
const READ_ALOUD_KEY = "assistantCabinetCoder.readAloud";
/** Lot P3: the read-only document that shows a role's instructions (never saved, never logged). */
const ROLE_SCHEME = "assistant-cabinet-coder-role";
/** Lot P6b: the condition of the panel's keys in `package.json`: the panel has the keyboard. */
const FOCUS_CONTEXT = "assistantCabinetCoder.panelFocused";

export interface PanelDeps {
  resolve(): Promise<SessionResolution>;
  log(record: CallRecord): void;
  /** The workspace side of the panel's tools (Lot P0b), built by `extension`. */
  workspace?: SessionWorkspace;
  /** The attach button's file dialog and the reading of the chosen files (Lot P2a), in `extension`. */
  pickImages?(): Promise<PickedImage[]>;
  /** Lot P2t: the mode a new conversation starts in (the setting, read by `extension`). */
  initialMode?(): Mode | undefined;
  /** Lot P2s: how much of the living answer to draw (the setting `progressDisplay`). */
  progressDisplay?(): ProgressDisplay | undefined;
  /** Lot P3 (D-061): the desktop application's language, read by `extension`. */
  desktopLocale?(): Promise<string | undefined>;
  /** Lot P2g: the active editor and the settings of its context, read by `extension`. */
  editor?: EditorSource;
  /** Lot P2g: the editor's warning and information messages. */
  notify?(kind: "warning" | "information", text: string): void;
  platform?: NodeJS.Platform;
  /** Lot P4d: whether Escape in the composer stops the answer (the setting `escapeStops`). */
  escapeStops?(): boolean | undefined;
  /** Lot P6b: opens the desktop application's channel, for a dictation. */
  openChannel?(): Promise<Channel>;
  /** Lot P8g (D-102): the user's own rules file, read by `extension`. */
  userRules?(): Promise<string | undefined>;
  /** Lot P8g: Remember this: the editor's box and its list of places, in `extension`. */
  askRemember?: SessionHost["askRemember"];
  /** Lot P8g: a line added to the user's own rules file, in `extension`. */
  rememberForUser?(fileLine: string): Promise<boolean>;
  /** Lot P8g: the project's memory file written at the user's click, in `extension`. */
  rememberInProject?: SessionHost["rememberInProject"];
  /** Lot P8i (D-104): a code block to the editor, a diagram drawn, an export saved, in `extension`. */
  insertCode?: SessionHost["insertCode"];
  openUntitled?: SessionHost["openUntitled"];
  openDiagram?: SessionHost["openDiagram"];
  saveExport?: SessionHost["saveExport"];
}

/** Where the conversations of this window are saved: the workspace's private storage. */
function storeFolder(context: vscode.ExtensionContext): string {
  const base =
    context.storageUri?.fsPath ?? path.join(context.globalStorageUri.fsPath, "no-folder");
  return path.join(base, "conversations");
}

export function registerChatView(
  context: vscode.ExtensionContext,
  deps: PanelDeps,
): { session: ConversationTabs; registration: vscode.Disposable } {
  let current: vscode.WebviewView | undefined;
  // Lot P3: the text of the role document shown last, served read-only by a content provider.
  let roleText = "";
  const roleChanged = new vscode.EventEmitter<vscode.Uri>();
  const roleUri = vscode.Uri.from({ scheme: ROLE_SCHEME, path: `/${ROLE_PANEL.documentName}` });
  const roleProvider = vscode.workspace.registerTextDocumentContentProvider(ROLE_SCHEME, {
    onDidChange: roleChanged.event,
    provideTextDocumentContent: () => roleText,
  });
  // Lot P4e (D-069): what every tab's session shares; the store and the page's post are the
  // coordinator's, which gives each tab its own.
  const base: SharedHost = {
    resolve: () => deps.resolve(),
    confirmDelete: async (title) =>
      (await vscode.window.showWarningMessage(
        PANEL.deleteConfirm(title),
        { modal: true },
        PANEL.delete,
      )) === PANEL.delete,
    log: (record) => deps.log(record),
    preferredModel: () => context.workspaceState.get<string>(MODEL_KEY),
    rememberModel: (model) => void context.workspaceState.update(MODEL_KEY, model),
    panelServer: () => context.workspaceState.get<string>(SERVER_KEY),
    rememberPanelServer: (address) => void context.workspaceState.update(SERVER_KEY, address),
    newId: (now) => newConversationId(now),
    clock: () => Date.now(),
    workstationId: () => {
      let label = context.globalState.get<string>(WORKSTATION_KEY);
      if (label === undefined) {
        label = randomUUID();
        void context.globalState.update(WORKSTATION_KEY, label);
      }
      return label;
    },
    commandList: () => context.workspaceState.get<unknown>(COMMANDS_KEY),
    saveCommandList: (list) =>
      void context.workspaceState.update(COMMANDS_KEY, list.length === 0 ? undefined : list),
    hooksOff: () => context.workspaceState.get<unknown>(HOOKS_OFF_KEY) === true,
    copyText: async (text) => {
      await vscode.env.clipboard.writeText(text);
    },
    ...(deps.workspace === undefined ? {} : { workspace: deps.workspace }),
    ...(deps.pickImages === undefined ? {} : { pickImages: deps.pickImages }),
    ...(deps.initialMode === undefined ? {} : { initialMode: deps.initialMode }),
    ...(deps.progressDisplay === undefined ? {} : { progressDisplay: deps.progressDisplay }),
    ...(deps.desktopLocale === undefined ? {} : { desktopLocale: deps.desktopLocale }),
    ...(deps.editor === undefined ? {} : { editor: deps.editor }),
    ...(deps.notify === undefined ? {} : { notify: deps.notify }),
    ...(deps.platform === undefined ? {} : { platform: deps.platform }),
    ...(deps.escapeStops === undefined ? {} : { escapeStops: deps.escapeStops }),
    ...(deps.userRules === undefined ? {} : { userRules: deps.userRules }),
    ...(deps.askRemember === undefined ? {} : { askRemember: deps.askRemember }),
    ...(deps.rememberForUser === undefined ? {} : { rememberForUser: deps.rememberForUser }),
    ...(deps.rememberInProject === undefined ? {} : { rememberInProject: deps.rememberInProject }),
    ...(deps.insertCode === undefined ? {} : { insertCode: deps.insertCode }),
    ...(deps.openUntitled === undefined ? {} : { openUntitled: deps.openUntitled }),
    ...(deps.openDiagram === undefined ? {} : { openDiagram: deps.openDiagram }),
    ...(deps.saveExport === undefined ? {} : { saveExport: deps.saveExport }),
    // Lot P2g: shows the view (its composer gets the references Alt+K and Add to Chat put in).
    revealView: () => {
      void vscode.commands.executeCommand(`${VIEW_ID}.focus`);
    },
    showRoleInstructions: async (name, instructions) => {
      roleText = ROLE_PANEL.document(name, instructions);
      roleChanged.fire(roleUri);
      const document = await vscode.workspace.openTextDocument(roleUri);
      await vscode.window.showTextDocument(document, { preview: true });
    },
  };
  const tabs = new ConversationTabs({
    base,
    store: new FileStore(storeFolder(context)),
    post: (message) => {
      void current?.webview.postMessage(message);
    },
    // Lot P8f (D-100): the question with choices is offered in Plan only: in the other modes
    // `coder-medium` asked in at most 4 of 15 unclear requests (the rule wanted 10).
    // Lot P8f: questions in Plan only; Lot P8g (D-102): the rules of a file's folder with its result.
    // Lot P7j (D-115): the tools of the user's programs, which `extension` gives in a trusted folder.
    makeSession: (host) =>
      new ChatSession(host, {
        offerQuestions: "plan",
        folderRules: true,
        offerPrograms: true,
        // Lot P7k: a search beside the web page, when the desktop application reads pages.
        offerSearch: true,
        // Lot M2 (D-138): each message with the tools gets its mission and its card.
        offerMission: true,
        // Lot M4 (D-140): a mission of two requirements or more, one requirement at a time.
        offerOrchestrator: true,
        // Lot M4c (D-143): each message reads its model's profile (`docs/MODEL-PROFILES.md`).
        modelProfiles: true,
        // Lot R3 (D-148): a rejected command's result says the facts the panel knows.
        rejectedFacts: true,
        // Lot R4 (D-149): the facts name `2>&1` and the panel's tool; a command asked again with no
        // file changed since is given its earlier result.
        rejectedNamed: true,
        rerunCommands: true,
        // Lot R4 (D-149, step 4a): an edit made of the panel's own note is refused, truthfully.
        refuseLeftOutText: true,
        // Lot R4 (D-149, step 4b): the decomposition read with the two faults small models make.
        tolerantDecomposition: true,
        // Lot R6 (D-151, the owner's yes on D-150 point 7), for every model: the list of a
        // mission's requirements has a ceiling; an edit with an empty old_text replaces a whole
        // file; a command stopped twice at the time limit is not run a third time; the count of
        // identical calls starts again at a mission's next step. The hand-over before a masked
        // call is not passed here: it follows the model's profile (`profiles.ModelProfile`).
        boundedDecomposition: true,
        wholeFileEdits: true,
        refuseThirdTimeout: true,
        repeatsAfterNextStep: true,
      }),
    ...(deps.openChannel === undefined
      ? {}
      : {
          openChannel: deps.openChannel,
          // Lot P8n (D-113): the speaker's on or off, for every window of this computer.
          readAloud: {
            saved: () => context.globalState.get<boolean>(READ_ALOUD_KEY) === true,
            save: (on: boolean) => void context.globalState.update(READ_ALOUD_KEY, on),
          },
        }),
    // Lot P6b: the editor's own `focusedView` stays empty for a view like this one (measured on
    // VS Code 1.143.1), so the page says it, and the condition of the panel's key is ours.
    focused: (has) => void vscode.commands.executeCommand("setContext", FOCUS_CONTEXT, has),
    savedTabs: () => context.workspaceState.get<unknown>(TABS_KEY),
    saveTabs: (saved) => void context.workspaceState.update(TABS_KEY, saved),
    confirmClose: async () =>
      (await vscode.window.showWarningMessage(
        TABS_PANEL.closeWorking,
        { modal: true },
        TABS_PANEL.closeWorkingButton,
      )) === TABS_PANEL.closeWorkingButton,
    // Lot P4d, then P4e: the sign on the panel's icon, how many tabs ended or wait while not shown.
    badge: (count, tooltip) => {
      if (current !== undefined) {
        current.badge =
          count === 0 || tooltip === undefined ? undefined : { value: count, tooltip };
      }
    },
  });
  const media = vscode.Uri.joinPath(context.extensionUri, "media");

  const provider: vscode.WebviewViewProvider = {
    resolveWebviewView: (view) => {
      current = view;
      view.webview.options = {
        enableScripts: true,
        enableForms: false,
        enableCommandUris: false,
        localResourceRoots: [media],
      };
      view.webview.html = panelHtml({
        cspSource: view.webview.cspSource,
        nonce: newNonce(),
        scriptUri: view.webview.asWebviewUri(vscode.Uri.joinPath(media, "panel.js")).toString(),
        styleUri: view.webview.asWebviewUri(vscode.Uri.joinPath(media, "panel.css")).toString(),
      });
      const listener = view.webview.onDidReceiveMessage((message: unknown) => {
        void tabs.receive(message);
      });
      // Lot P2g: a hidden view's page is gone until it is shown again and says it is ready.
      tabs.viewHidden();
      const visibility = view.onDidChangeVisibility(() => {
        if (!view.visible) {
          tabs.viewHidden();
        }
      });
      view.onDidDispose(() => {
        listener.dispose();
        visibility.dispose();
        tabs.viewHidden();
        if (current === view) {
          current = undefined;
        }
      });
    },
  };

  const registration = vscode.window.registerWebviewViewProvider(VIEW_ID, provider);
  // Lot P4e: the panel's session is now its tabs' coordinator (the same calls, to the tab shown).
  return {
    session: tabs,
    registration: vscode.Disposable.from(registration, roleProvider, roleChanged, {
      dispose: () => tabs.stop(),
    }),
  };
}
