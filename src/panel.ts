/**
 * The thin VS Code adapter of the chat panel: the webview view, its page, the store's folder in the
 * extension's private storage, the confirmation of a deletion and the remembered model. Everything
 * it calls is tested elsewhere (`session`, `page`, `store`); it holds no logic of its own.
 */
import * as path from "node:path";
import * as vscode from "vscode";
import type { CallRecord } from "./log";
import { PANEL, ROLE_PANEL } from "./messages";
import type { Mode } from "./modes";
import { newNonce, panelHtml } from "./page";
import type { ProgressDisplay } from "./protocol";
import {
  ChatSession,
  type EditorSource,
  type PickedImage,
  type SessionResolution,
  type SessionWorkspace,
} from "./session";
import { FileStore, newConversationId } from "./store";

export const VIEW_ID = "assistantCabinetCoder.chat";
const MODEL_KEY = "assistantCabinetCoder.panelModel";
/** Lot P3: the read-only document that shows a role's instructions (never saved, never logged). */
const ROLE_SCHEME = "assistant-cabinet-coder-role";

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
): { session: ChatSession; registration: vscode.Disposable } {
  let current: vscode.WebviewView | undefined;
  // Lot P3: the text of the role document shown last, served read-only by a content provider.
  let roleText = "";
  const roleChanged = new vscode.EventEmitter<vscode.Uri>();
  const roleUri = vscode.Uri.from({ scheme: ROLE_SCHEME, path: `/${ROLE_PANEL.documentName}` });
  const roleProvider = vscode.workspace.registerTextDocumentContentProvider(ROLE_SCHEME, {
    onDidChange: roleChanged.event,
    provideTextDocumentContent: () => roleText,
  });
  const session = new ChatSession({
    resolve: () => deps.resolve(),
    store: new FileStore(storeFolder(context)),
    post: (message) => {
      void current?.webview.postMessage(message);
    },
    confirmDelete: async (title) =>
      (await vscode.window.showWarningMessage(
        PANEL.deleteConfirm(title),
        { modal: true },
        PANEL.delete,
      )) === PANEL.delete,
    log: (record) => deps.log(record),
    preferredModel: () => context.workspaceState.get<string>(MODEL_KEY),
    rememberModel: (model) => void context.workspaceState.update(MODEL_KEY, model),
    newId: (now) => newConversationId(now),
    clock: () => Date.now(),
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
    // Lot P4d: the sign on the panel's icon when an answer ends, or waits, while it is hidden.
    badge: (tooltip) => {
      if (current !== undefined) {
        current.badge = tooltip === undefined ? undefined : { value: 1, tooltip };
      }
    },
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
        void session.receive(message);
      });
      // Lot P2g: a hidden view's page is gone until it is shown again and says it is ready.
      session.viewHidden();
      const visibility = view.onDidChangeVisibility(() => {
        if (!view.visible) {
          session.viewHidden();
        }
      });
      view.onDidDispose(() => {
        listener.dispose();
        visibility.dispose();
        session.viewHidden();
        if (current === view) {
          current = undefined;
        }
      });
    },
  };

  const registration = vscode.window.registerWebviewViewProvider(VIEW_ID, provider);
  return {
    session,
    registration: vscode.Disposable.from(registration, roleProvider, roleChanged, {
      dispose: () => session.stop(),
    }),
  };
}
