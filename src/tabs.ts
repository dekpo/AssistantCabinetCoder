/**
 * Lot P4e (D-069): the conversation tabs of the panel. Each tab is one `ChatSession`, unchanged in
 * what it does, over the panel's one store and its one connection; this module holds the list of
 * tabs, the one shown, and the rules between them:
 *
 * - **New** opens a tab (an empty tab shown already is kept, not doubled); at most `MAX_TABS`;
 * - closing a tab keeps its conversation in History (a tab whose answer runs is confirmed, then
 *   stopped); closing the last tab leaves one new, empty tab;
 * - History opens a conversation in a tab, or shows the tab that already holds it (never twice);
 *   a conversation deleted from History closes its tab;
 * - a fork opens in a tab of its own, right after the original's;
 * - **one tab works at a time**: a message of another tab waits its turn in that tab's queue and
 *   goes, first queued first served, when the working tab's answer ends. Lot P4f: not with a
 *   server that shares its line between requests (`features.caller_fairness`): the tabs then send
 *   together, and a tab whose request waits in that line says so on its mark;
 * - only the tab shown reaches the page; the others' sessions go on, saved, as a hidden panel's do;
 * - Lot P6b (D-081): one dictation for the window. Its text goes to the tab where it began; leaving
 *   that tab, or hiding the panel, ends the listening, and what was heard is written out;
 * - the list of open tabs (conversation ids, their order, the one shown) is kept by the adapter
 *   in the workspace state, never a title or a text, and checked against the store when read.
 *
 * No editor API here: the adapter gives the store, the page's post, the session factory and the
 * few editor services. A tab's name is the conversation's title, the user's text: never logged.
 */
import { WindowLine } from "./chat";
import type { ModelsResult } from "./client";
import { BackgroundDesk, CommandTurns } from "./commands";
import { addBackgroundEnds } from "./conversation";
import { summaryOf, type ConversationSummary } from "./history";
import {
  BACKGROUND_NOTES,
  COMMAND_PANEL,
  COMPOSER_PANEL,
  DICTATION_PANEL,
  PANEL,
  SERVER_PANEL,
  TABS_PANEL,
  describeInLine,
  tabName,
} from "./messages";
import { ChannelError, type Channel } from "./channel";
import { Dictation } from "./dictation";
import { platformKind } from "./platform";
import type { EditorProblem } from "./problems";
import { ReadAloud, spokenFor, type ReadEvent } from "./readaloud";
import {
  CONVERSATION_ID_PATTERN,
  parseTabMessage,
  parseWebviewMessage,
  type HostMessage,
  type TabStatus,
  type ViewTab,
} from "./protocol";
import type { ChatSession, SessionHost } from "./session";
import { StoreError, type ConversationStore, type LoadResult } from "./store";

/** The most tabs open at once (the owner, 9 December 2026); a further one asks to close one. */
export const MAX_TABS = 8;

// --- The pure rules ------------------------------------------------------------------------------

/** The saved list of tabs: the conversations' ids in order, and the place of the one shown. */
export interface SavedTabs {
  tabs: string[];
  active: number;
}

/**
 * The saved list as the workspace state gave it, kept only when it has exactly its shape; an id
 * that is not a conversation id, is named twice or has no file any more (`known`) is dropped; the
 * tab shown, when dropped, is its nearest kept neighbour (the next one, else the one before).
 * `undefined`: nothing to put back.
 */
export function parseSavedTabs(value: unknown, known: ReadonlySet<string>): SavedTabs | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  const tabs = record["tabs"];
  const active = record["active"];
  if (
    keys.length !== 2 ||
    !Array.isArray(tabs) ||
    tabs.length > MAX_TABS ||
    typeof active !== "number" ||
    !Number.isSafeInteger(active) ||
    active < 0 ||
    active >= Math.max(1, tabs.length)
  ) {
    return undefined;
  }
  const kept: string[] = [];
  let shown: number | undefined;
  for (let index = 0; index < tabs.length; index++) {
    const id: unknown = tabs[index];
    if (
      typeof id !== "string" ||
      !CONVERSATION_ID_PATTERN.test(id) ||
      !known.has(id) ||
      kept.includes(id)
    ) {
      continue;
    }
    if (shown === undefined && index >= active) {
      shown = kept.length;
    }
    kept.push(id);
  }
  if (kept.length === 0) {
    return undefined;
  }
  return { tabs: kept, active: shown ?? kept.length - 1 };
}

/**
 * The list to save: the ids of the tabs whose conversation has a file (`undefined`: a new tab with
 * no message yet, never saved), and the place of the one shown among them (its nearest saved
 * neighbour when it has no file).
 */
export function savedTabsOf(ids: readonly (string | undefined)[], active: number): SavedTabs {
  const tabs: string[] = [];
  let shown: number | undefined;
  ids.forEach((id, index) => {
    if (id === undefined) {
      return;
    }
    if (shown === undefined && index >= active) {
      shown = tabs.length;
    }
    tabs.push(id);
  });
  return { tabs, active: tabs.length === 0 ? 0 : (shown ?? tabs.length - 1) };
}

/** After the tab at `closed` of `count` tabs is closed, the place of the one shown. */
export function activeAfterClose(count: number, active: number, closed: number): number {
  const left = count - 1;
  if (left <= 0) {
    return 0;
  }
  if (closed < active) {
    return active - 1;
  }
  if (closed > active) {
    return active;
  }
  // The tab shown closed: its right neighbour takes its place, else the one on its left.
  return Math.min(closed, left - 1);
}

/** Whose turn comes next: the tab whose message has waited longest (`since`), else none. */
export function nextInLine<T extends { since: number }>(waiting: readonly T[]): T | undefined {
  let next: T | undefined;
  for (const candidate of waiting) {
    if (next === undefined || candidate.since < next.since) {
      next = candidate;
    }
  }
  return next;
}

// --- The coordinator -----------------------------------------------------------------------------

/** What every tab's session shares, from the adapter (the store and the page's post apart). */
export type SharedHost = Omit<
  SessionHost,
  | "store"
  | "post"
  | "badge"
  | "waitFor"
  | "tabShown"
  | "workEnded"
  | "readAloud"
  | "line"
  | "commandTurns"
  | "background"
>;

export interface TabsHost {
  base: SharedHost;
  /** The panel's one store (its writes are queued per file: one store for every tab). */
  store: ConversationStore;
  /** To the webview, when one is shown; dropped otherwise. */
  post(message: HostMessage): void;
  /** A session for a tab (the adapter's `new ChatSession(host)`; the tests' with their options). */
  makeSession(host: SessionHost): ChatSession;
  /** The saved list of tabs as kept (any value: it is checked here), and the place to keep it. */
  savedTabs(): unknown;
  saveTabs(saved: SavedTabs): void;
  /** Asks the user to confirm the close of a tab whose answer runs (a modal of the editor). */
  confirmClose(): Promise<boolean>;
  /** The sign on the panel's icon: how many tabs ended or wait while not shown (0: none). */
  badge(count: number, tooltip: string | undefined): void;
  /** Lot P6b: opens the desktop application's channel, for a dictation. */
  openChannel?(): Promise<Channel>;
  /** Lot P6b: the panel has the keyboard, or not: its keys work only then. */
  focused?(has: boolean): void;
  /**
   * Lot P8n (D-113): reading aloud through the desktop application, and where the user's choice
   * is kept (the editor's global state). Absent: no speaker, nothing read.
   */
  readAloud?: { saved(): boolean; save(on: boolean): void };
}

interface Tab {
  key: string;
  session: ChatSession;
  started: boolean;
  /** A tab put back after a reload: its conversation, loaded only when the tab is first shown. */
  restoreId?: string;
  /** Its title as the store's list gave it, until the conversation is loaded. */
  restoreTitle?: string;
  /** What the sign on the panel's icon says of it: an answer ended, or a change waits. */
  unseen?: "done" | "waiting";
  /** Since when its message waits for another tab's answer. */
  queuedSince?: number;
}

export class ConversationTabs {
  private tabs: Tab[] = [];
  private active: Tab;
  private counter = 0;
  /** Lot P4f: the window's requests with the server, counted for every tab together. */
  private readonly line = new WindowLine();
  /** Lot P5b: one command at a time for every tab together. */
  private readonly commandTurns = new CommandTurns();
  /** Lot P7g (D-091): the window's commands in the background, three at most for every tab. */
  private readonly background = new BackgroundDesk();
  private readonly dictation: Dictation;
  /** Lot P8n: the window's one voice, for every tab. */
  private readonly reader: ReadAloud | undefined;
  /** The tab a dictation began in, and whether one was asked before the page was there. */
  private dictatingTab: Tab | undefined;
  private dictateAtReady = false;
  /** The page shows a sentence about a dictation that is over. */
  private noteOnPage = false;
  private starting: Promise<void> | undefined;
  private viewReady = false;
  private restored = false;
  private lastTabs = "";
  private lastSaved = "";
  /** Tab actions run one at a time (a close waits for its answer to stop). */
  private acting: Promise<void> = Promise.resolve();

  constructor(private readonly host: TabsHost) {
    this.active = this.createTab();
    this.tabs.push(this.active);
    const system = platformKind(host.base.platform ?? process.platform);
    this.dictation = new Dictation({
      open: () =>
        host.openChannel?.() ?? Promise.reject(new ChannelError("channel_no_application")),
      changed: () => this.postDictation(),
      deliver: (text) => this.dictated(text),
      log: (record) => host.base.log(record),
      clock: () => host.base.clock(),
      system: system === "macos" ? "macos" : "windows",
    });
    const kept = host.readAloud;
    this.reader =
      kept === undefined
        ? undefined
        : new ReadAloud({
            open: () =>
              host.openChannel?.() ?? Promise.reject(new ChannelError("channel_no_application")),
            changed: (view) => {
              if (this.viewReady) {
                this.host.post({ type: "readAloud", readAloud: view });
              }
            },
            log: (record) => host.base.log(record),
            clock: () => host.base.clock(),
            saved: () => kept.saved(),
            save: (on) => kept.save(on),
          });
    // Lot P7g: a command of a conversation no tab holds ends: its end is written in its file.
    this.background.onChange(() => void this.writeEnds());
  }

  /**
   * Lot P7g (D-091): writes the ends of the commands in the background whose conversation no tab
   * holds; a tab's own session writes the ends of its conversation. A file that cannot be read
   * keeps its ends in the window until it can.
   */
  private async writeEnds(): Promise<void> {
    const held = new Set(this.tabs.map((tab) => this.idOf(tab)));
    for (const id of this.background.untold()) {
      if (held.has(id)) {
        continue;
      }
      let conversation: LoadResult;
      try {
        conversation = await this.host.store.load(id);
      } catch {
        conversation = "unreadable";
      }
      // A tab may have opened it meanwhile: its session writes them then.
      if (conversation === "unreadable" || this.tabs.some((tab) => this.idOf(tab) === id)) {
        continue;
      }
      const ends = this.background.takeEnds(id);
      if (conversation !== "missing" && addBackgroundEnds(conversation, ends)) {
        try {
          await this.host.store.save(conversation);
          const summary = summaryOf(conversation);
          for (const tab of this.tabs) {
            tab.session.noteSaved(summary);
          }
        } catch {
          // Not written: the conversation says, when opened, that the end is unknown.
        }
      }
    }
  }

  /** The session of the tab shown (for the adapter's commands and the tests). */
  get session(): ChatSession {
    return this.active.session;
  }

  /** The tabs' sessions, in order (tests). */
  get sessions(): ChatSession[] {
    return this.tabs.map((tab) => tab.session);
  }

  /** Puts back the tabs of the saved list (once); without one, the newest conversation opens. */
  start(): Promise<void> {
    this.starting ??= this.restore();
    return this.starting;
  }

  /** A message from the webview: the strip's and the tabs' own here; the others to the tab shown. */
  async receive(raw: unknown): Promise<void> {
    await this.start();
    const tabMessage = parseTabMessage(raw);
    if (tabMessage !== undefined) {
      await this.serially(async () => {
        const tab = this.tabs.find((each) => each.key === tabMessage.tab);
        if (tab === undefined) {
          return;
        }
        switch (tabMessage.type) {
          case "selectTab":
            if (tab !== this.active) {
              await this.select(tab);
              this.logTab("select");
            }
            return;
          case "closeTab":
            await this.close(tab);
            return;
          case "retitleTab":
            await this.ensureStarted(tab);
            if (tab.session.retitle(tabMessage.title)) {
              this.logTab("retitle");
            }
            this.changed(true);
            return;
        }
      });
      return;
    }
    const message = parseWebviewMessage(raw);
    switch (message?.type) {
      case "ready":
        this.viewReady = true;
        await this.ensureStarted(this.active);
        this.changed(true);
        await this.active.session.receive(raw);
        this.postDictation();
        // Lot P8n: the speaker as it stands, then what the application offers, when not known.
        this.reader?.redraw();
        void this.reader?.probe();
        if (this.dictateAtReady) {
          this.dictateAtReady = false;
          this.startDictation();
        }
        return;
      case "panelFocus":
      case "panelBlur":
        this.host.focused?.(message.type === "panelFocus");
        return;
      case "dictateStart":
        this.startDictation();
        return;
      case "dictateStop":
        this.dictation.finish();
        return;
      case "dictateCancel":
        this.dictation.cancel();
        return;
      case "readAloudToggle":
        await this.reader?.toggle();
        return;
      case "readAloudStop":
        this.reader?.stop();
        return;
      case "newConversation":
        await this.serially(() => this.newTab());
        return;
      case "openConversation":
        await this.serially(() => this.openFromHistory(message.id));
        return;
      case "deleteConversation":
        await this.serially(() => this.deleteFromHistory(message.id));
        return;
      case "checkpoint":
        if (message.action === "fork" || message.action === "fork_rewind") {
          await this.serially(() => this.forkInTab(raw));
          return;
        }
        break;
      default:
        break;
    }
    await this.active.session.receive(raw);
  }

  /** The view was hidden or closed: the tab shown waits for the page's next `ready`. */
  viewHidden(): void {
    this.viewReady = false;
    this.host.focused?.(false);
    // Lot P6b: nobody sees any more that a microphone listens: it stops, its text is kept.
    this.dictation.finish();
    this.active.session.viewHidden();
  }

  editorChanged(): Promise<void> {
    return this.active.session.editorChanged();
  }

  toolsChanged(): void {
    this.active.session.toolsChanged();
  }

  progressChanged(): void {
    this.active.session.progressChanged();
  }

  /** The model list read again, once, by the tab shown; every other tab takes the same facts. */
  async refreshModels(prefetched?: Promise<ModelsResult>): Promise<void> {
    const source = this.active.session;
    await source.refreshModels(prefetched);
    for (const tab of this.tabs) {
      if (tab.session !== source) {
        tab.session.shareFrom(source);
      }
    }
  }

  insertReference(): void {
    this.active.session.insertReference();
  }

  addToChat(uris: readonly string[]): void {
    this.active.session.addToChat(uris);
  }

  fixWith(problems: readonly EditorProblem[]): void {
    this.active.session.fixWith(problems);
  }

  focusInput(): void {
    this.active.session.focusInput();
  }

  /** Lot P8j (D-105): Go to the Last Answer, in the tab shown. */
  focusLastAnswer(): void {
    this.active.session.focusLastAnswer();
  }

  /** Lot P8i (D-104): the command Export Conversation exports the conversation of the shown tab. */
  exportShown(): Promise<void> {
    return this.active.session.exportConversation();
  }

  /** Lot P8h (D-103): an edit in place goes with the shown tab's model, in this window's line. */
  editInPlace(
    ...request: Parameters<ChatSession["editInPlace"]>
  ): ReturnType<ChatSession["editInPlace"]> {
    return this.active.session.editInPlace(...request);
  }

  /**
   * Lot P8h, Continue in the panel: a new conversation with the part's reference and the same
   * words in its composer, not sent; the shown tab is that conversation when it is still empty.
   */
  continueInPanel(text: string): Promise<void> {
    return this.serially(async () => {
      await this.newTab();
      this.active.session.insertIntoComposer([text]);
    });
  }

  /**
   * Lot P6b, the command Dictate and its key: the panel is shown with the cursor in its box, and
   * the dictation starts; the same key finishes it.
   */
  dictate(): void {
    if (this.dictation.running) {
      this.dictation.finish();
      return;
    }
    this.active.session.focusInput();
    if (this.viewReady) {
      this.startDictation();
    } else {
      this.dictateAtReady = true;
    }
  }

  private startDictation(): void {
    if (!this.dictation.running) {
      // Lot P8n: a voice that reads would be heard by the microphone (the application stops it too).
      this.reader?.stop();
      this.dictatingTab = this.active;
      void this.dictation.start();
    }
  }

  /** The text heard goes to the tab where the dictation began, shown or not. */
  private dictated(text: string): string | undefined {
    const tab = this.dictatingTab ?? this.active;
    tab.session.insertDictated(text);
    return tab === this.active
      ? undefined
      : DICTATION_PANEL.dictatedElsewhere(tabName(this.titleOf(tab)));
  }

  /** The page draws where the dictation stands; a note is said once, to a page that is there. */
  private postDictation(): void {
    if (this.viewReady) {
      this.host.post({ type: "dictation", dictation: this.dictation.state });
      this.noteOnPage = this.dictation.state.note !== undefined;
      this.dictation.noteShown();
    }
  }

  /** The opt-in key for a new conversation: a new tab, as the strip's New. */
  newConversationKey(): void {
    void this.serially(() => this.newTab());
  }

  /** Stops every tab's request (the panel goes away). */
  stop(): void {
    this.dictation.cancel();
    this.reader?.close();
    for (const tab of this.tabs) {
      tab.session.stop();
    }
  }

  /** Waits for every tab's saves (tests, and the adapter when the view goes away). */
  async flush(): Promise<void> {
    await this.acting;
    await Promise.all(this.tabs.map((tab) => tab.session.flush()));
  }

  // --- The tab actions --------------------------------------------------------------------------

  private serially(action: () => Promise<void>): Promise<void> {
    const run = this.acting.then(action);
    this.acting = run.catch(() => undefined);
    return run;
  }

  private async restore(): Promise<void> {
    try {
      await this.restoreSaved();
    } finally {
      // Until the saved list was read, nothing writes over it (a model list may come first).
      this.restored = true;
      this.changed(false);
    }
  }

  private async restoreSaved(): Promise<void> {
    let listed: ConversationSummary[];
    try {
      listed = await this.host.store.list();
    } catch {
      return;
    }
    const saved = parseSavedTabs(this.host.savedTabs(), new Set(listed.map((entry) => entry.id)));
    if (saved === undefined || this.active.started) {
      return;
    }
    const titles = new Map(listed.map((entry) => [entry.id, entry.title]));
    const tabs = saved.tabs.map((id, index) => {
      const tab = index === saved.active ? this.active : this.createTab();
      tab.restoreId = id;
      tab.restoreTitle = titles.get(id) ?? "";
      return tab;
    });
    this.tabs = tabs;
    this.logTab("restore");
  }

  private async newTab(): Promise<void> {
    const shown = this.active;
    await this.ensureStarted(shown);
    if (shown.session.isEmpty) {
      // A tab with nothing in it yet is the new conversation already.
      this.changed(true);
      return;
    }
    if (!this.roomForOne()) {
      return;
    }
    const tab = this.createTab();
    tab.session.shareFrom(shown.session);
    tab.started = true;
    await tab.session.startOn(undefined);
    await tab.session.receive({ type: "newConversation" });
    this.tabs.push(tab);
    await this.select(tab);
    this.logTab("new");
  }

  private async openFromHistory(id: string): Promise<void> {
    const holder = this.tabs.find((tab) => this.idOf(tab) === id);
    if (holder !== undefined) {
      // As the reference: a conversation open in a tab is shown, never opened twice.
      if (holder !== this.active) {
        await this.select(holder);
        this.logTab("select");
      }
      return;
    }
    const shown = this.active;
    await this.ensureStarted(shown);
    if (shown.session.isEmpty) {
      // An empty tab takes the conversation in its place.
      await shown.session.receive({ type: "openConversation", id });
      this.changed(true);
      this.logTab("open");
      return;
    }
    if (!this.roomForOne()) {
      return;
    }
    const tab = this.createTab();
    tab.session.shareFrom(shown.session);
    tab.started = true;
    await tab.session.startOn(id);
    this.tabs.splice(this.tabs.indexOf(shown) + 1, 0, tab);
    await this.select(tab);
    this.logTab("open");
  }

  /**
   * A conversation deleted from History (confirmed by the user): not while its answer runs; its
   * tab, if one holds it, closes once the file is gone.
   */
  private async deleteFromHistory(id: string): Promise<void> {
    const holder = this.tabs.find((tab) => this.idOf(tab) === id);
    if (holder?.session.working === true) {
      this.host.base.notify?.("warning", TABS_PANEL.deleteWorking);
      this.logTab("refused");
      return;
    }
    let entry: ConversationSummary | undefined;
    try {
      entry = (await this.host.store.list()).find((each) => each.id === id);
    } catch {
      entry = undefined;
    }
    if (entry === undefined) {
      return;
    }
    if (!(await this.host.base.confirmDelete(entry.title === "" ? PANEL.untitled : entry.title))) {
      return;
    }
    const started = this.host.base.clock();
    try {
      // A save still on its way would write the file again after its deletion.
      await holder?.session.flush();
      await this.host.store.remove(id);
    } catch (error) {
      const detail = error instanceof StoreError ? error.detail : undefined;
      this.host.base.log({ call: "store", durationMs: this.host.base.clock() - started, detail });
      this.host.base.notify?.("warning", PANEL.deleteFailed);
      return;
    }
    for (const tab of this.tabs) {
      tab.session.noteRemoved(id);
    }
    if (holder !== undefined) {
      await this.dropTab(holder);
    }
    this.logTab("delete");
    // Lot P7g: a command of the deleted conversation would run on with nobody to read its end.
    if ((await this.background.drop(id)) > 0) {
      this.host.base.notify?.("information", BACKGROUND_NOTES.deleted);
    }
  }

  /** Closes a tab: a working one after the user's yes; its conversation stays in History. */
  private async close(tab: Tab): Promise<void> {
    if (tab.session.working && !(await this.host.confirmClose())) {
      return;
    }
    await tab.session.close();
    if (!this.tabs.includes(tab)) {
      return;
    }
    // Lot P7g: what becomes of its commands in the background is said, not guessed.
    const id = this.idOf(tab);
    if (this.background.running.some((entry) => entry.conversation === id)) {
      this.host.base.notify?.("information", BACKGROUND_NOTES.closedTab);
    }
    await this.dropTab(tab);
    this.logTab("close");
    void this.writeEnds();
  }

  /** Takes a tab out of the strip and frees its session; the last tab is replaced by a new one. */
  private async dropTab(tab: Tab): Promise<void> {
    const index = this.tabs.indexOf(tab);
    if (index < 0) {
      return;
    }
    if (tab === this.dictatingTab) {
      // Its message box goes with it: there is no place left for the text.
      this.dictation.cancel();
      this.dictatingTab = undefined;
    }
    const count = this.tabs.length;
    const activeIndex = this.tabs.indexOf(this.active);
    tab.session.stop();
    tab.session.viewHidden();
    this.tabs.splice(index, 1);
    this.updateBadge();
    if (this.tabs.length === 0) {
      const fresh = this.createTab();
      fresh.session.shareFrom(tab.session);
      fresh.started = true;
      await fresh.session.startOn(undefined);
      await fresh.session.receive({ type: "newConversation" });
      this.tabs.push(fresh);
      await this.select(fresh);
      return;
    }
    const next = this.tabs[activeAfterClose(count, activeIndex, index)];
    if (tab === this.active && next !== undefined) {
      await this.select(next);
      return;
    }
    this.changed(true);
  }

  /**
   * A fork (a message's menu): the session forks as it always did; the original conversation then
   * comes back in the tab's place, and the fork goes in a new tab right after it, shown.
   */
  private async forkInTab(raw: unknown): Promise<void> {
    const shown = this.active;
    if (this.tabs.length >= MAX_TABS) {
      this.refuseFull();
      return;
    }
    const before = shown.session.conversation;
    await shown.session.receive(raw);
    if (shown.session.conversation.id === before.id) {
      return;
    }
    await shown.session.flush();
    const original = this.createTab();
    original.session.shareFrom(shown.session);
    original.restoreId = before.id;
    original.restoreTitle = before.title;
    this.tabs.splice(this.tabs.indexOf(shown), 0, original);
    this.changed(true);
    this.logTab("fork");
  }

  /** Shows a tab: the one shown before is hidden; the new one is drawn whole, as at `ready`. */
  private async select(tab: Tab): Promise<void> {
    const before = this.active;
    if (before !== tab) {
      this.dictation.finish();
      before.session.viewHidden();
      this.active = tab;
      if (this.noteOnPage) {
        // A sentence about the tab just left has nothing to say in this one.
        this.postDictation();
      }
    }
    await this.ensureStarted(tab);
    this.changed(true);
    if (this.viewReady && this.active === tab) {
      await tab.session.receive({ type: "ready" });
    }
  }

  private roomForOne(): boolean {
    if (this.tabs.length < MAX_TABS) {
      return true;
    }
    this.refuseFull();
    return false;
  }

  private refuseFull(): void {
    this.host.base.notify?.("warning", TABS_PANEL.tooMany(MAX_TABS));
    this.logTab("refused");
  }

  private async ensureStarted(tab: Tab): Promise<void> {
    if (tab.started) {
      return;
    }
    tab.started = true;
    if (tab !== this.tabs[0] || tab.restoreId !== undefined) {
      // Facts already read by a tab (none yet at the panel's first start).
      const source = this.tabs.find((each) => each !== tab && each.started);
      if (source !== undefined) {
        tab.session.shareFrom(source.session);
      }
    }
    if (tab.restoreId !== undefined) {
      await tab.session.startOn(tab.restoreId);
    } else {
      await tab.session.start();
    }
  }

  // --- Each tab's host ----------------------------------------------------------------------------

  private createTab(): Tab {
    this.counter += 1;
    const key = `t${String(this.counter)}`;
    const tab = { key, started: false } as Tab;
    // The shared host is the prototype, so that its methods are found whatever object it is.
    const shared = Object.create(this.host.base) as SharedHost;
    const host: SessionHost = Object.assign(shared, {
      store: this.storeFor(tab),
      post: (message) => {
        if (tab === this.active) {
          this.host.post(message);
        }
        if (message.type === "state") {
          this.changed(false);
        }
      },
      badge: (tooltip) => {
        if (tooltip === undefined) {
          delete tab.unseen;
        } else {
          tab.unseen = tooltip === COMPOSER_PANEL.badgeWaiting ? "waiting" : "done";
        }
        this.updateBadge();
        this.changed(false);
      },
      line: this.line,
      commandTurns: this.commandTurns,
      background: this.background,
      waitFor: () => this.waitingFor(tab),
      tabShown: () => tab === this.active,
      workEnded: () => {
        this.changed(false);
        setTimeout(() => this.nextTurn(), 0);
      },
      readAloud: (event) => this.spoken(tab, event),
    } satisfies Partial<SessionHost>);
    tab.session = this.host.makeSession(host);
    return tab;
  }

  /**
   * Lot P8n (D-113): what a tab gives to read aloud: a wait for the user from any tab (never its
   * title); of an answer's end, its text in the tab shown, a long work's end in another.
   */
  private spoken(tab: Tab, event: ReadEvent): void {
    if (this.reader === undefined) {
      return;
    }
    const item = "alert" in event ? event : spokenFor(event.end, tab === this.active);
    if (item !== undefined) {
      void this.reader.read(item);
    }
  }

  /** The one store, told back to the other tabs: a save or a removal shows in their History. */
  private storeFor(tab: Tab): ConversationStore {
    const store = this.host.store;
    const others = (): Tab[] => this.tabs.filter((each) => each !== tab);
    const wrapped: ConversationStore = {
      list: () => store.list(),
      load: (id) => store.load(id),
      save: async (conversation) => {
        const summary = summaryOf(conversation);
        await store.save(conversation);
        for (const other of others()) {
          other.session.noteSaved(summary);
        }
        this.changed(false);
      },
      remove: async (id) => {
        await store.remove(id);
        for (const other of others()) {
          other.session.noteRemoved(id);
        }
      },
    };
    if (store.saveImage !== undefined) {
      const saveImage = store.saveImage.bind(store);
      wrapped.saveImage = (id, name, bytes) => saveImage(id, name, bytes);
    }
    if (store.loadImage !== undefined) {
      const loadImage = store.loadImage.bind(store);
      wrapped.loadImage = (id, name) => loadImage(id, name);
    }
    if (store.saveCheckpoints !== undefined) {
      const saveCheckpoints = store.saveCheckpoints.bind(store);
      wrapped.saveCheckpoints = (id, edits) => saveCheckpoints(id, edits);
    }
    if (store.loadCheckpoints !== undefined) {
      const loadCheckpoints = store.loadCheckpoints.bind(store);
      wrapped.loadCheckpoints = (id) => loadCheckpoints(id);
    }
    // Lot M2 (D-138): a conversation's missions, in their own file beside it.
    if (store.saveMission !== undefined) {
      const saveMission = store.saveMission.bind(store);
      wrapped.saveMission = (id, missions) => saveMission(id, missions);
    }
    if (store.loadMission !== undefined) {
      const loadMission = store.loadMission.bind(store);
      wrapped.loadMission = (id) => loadMission(id);
    }
    return wrapped;
  }

  /** One tab works at a time: the name of the tab that works, for a message of another tab. */
  private waitingFor(tab: Tab): string | undefined {
    // Lot P4f: a server that shares its line takes the tabs' requests together.
    if (tab.session.sendsTogether) {
      return undefined;
    }
    const working = this.tabs.find((each) => each !== tab && each.session.working);
    if (working === undefined) {
      return undefined;
    }
    tab.queuedSince ??= this.host.base.clock();
    this.changed(false);
    return tabName(this.titleOf(working));
  }

  /** A tab's work ended: the message that waited longest in another tab goes now. */
  private nextTurn(): void {
    if (this.tabs.some((tab) => tab.session.working)) {
      return;
    }
    const waiting: { tab: Tab; since: number }[] = [];
    for (const tab of this.tabs) {
      if (tab.queuedSince === undefined) {
        continue;
      }
      if ((tab.session.conversation.queued ?? []).length === 0) {
        delete tab.queuedSince;
        continue;
      }
      waiting.push({ tab, since: tab.queuedSince });
    }
    const next = nextInLine(waiting)?.tab;
    this.changed(false);
    if (next === undefined) {
      return;
    }
    delete next.queuedSince;
    void next.session.takeTurn().catch(() => undefined);
  }

  // --- What the page and the adapter are told -----------------------------------------------------

  private idOf(tab: Tab): string {
    return tab.started || tab.restoreId === undefined ? tab.session.conversation.id : tab.restoreId;
  }

  private titleOf(tab: Tab): string {
    return tab.started || tab.restoreId === undefined
      ? tab.session.conversation.title
      : (tab.restoreTitle ?? "");
  }

  private statusOf(tab: Tab): TabStatus | undefined {
    if (tab.started) {
      if (tab.session.waitingForUser) {
        return "waiting";
      }
      if (tab.session.working) {
        // Lot P5b: a command that waits for another tab's stands in a line too.
        return tab.session.inLine === undefined && !tab.session.waitingForCommand
          ? "working"
          : "line";
      }
    }
    if (tab.unseen !== undefined) {
      return tab.unseen;
    }
    if (tab.queuedSince !== undefined && (tab.session.conversation.queued ?? []).length > 0) {
      return "queued";
    }
    return undefined;
  }

  /** The strip, posted when it changed (or always, `force`); the saved list, kept when it changed. */
  private changed(force: boolean): void {
    const tabs: ViewTab[] = this.tabs.map((tab) => {
      const status = this.statusOf(tab);
      // Lot P4f: the mark of a tab in the server's line says its place.
      const place = status === "line" ? tab.session.inLine?.position : undefined;
      const note =
        status === "line" && tab.session.waitingForCommand
          ? COMMAND_PANEL.commandTurn
          : // Lot R8 (D-153): a tab held back by the desktop application says so.
            status === "line" && tab.session.inLine?.desktop === true
            ? SERVER_PANEL.desktopTab
            : place === undefined
              ? undefined
              : describeInLine(place);
      return {
        tab: tab.key,
        title: this.titleOf(tab),
        ...(status === undefined ? {} : { status }),
        ...(note === undefined ? {} : { note }),
      };
    });
    const message: HostMessage = {
      type: "tabs",
      tabs,
      active: this.active.key,
      open: this.tabs.map((tab) => this.idOf(tab)),
    };
    const text = JSON.stringify(message);
    if (force || text !== this.lastTabs) {
      this.lastTabs = text;
      this.host.post(message);
    }
    if (!this.restored) {
      return;
    }
    const saved = savedTabsOf(
      this.tabs.map((tab) => {
        if (!tab.started) {
          return tab.restoreId;
        }
        return tab.session.conversation.turns.length > 0 ? this.idOf(tab) : undefined;
      }),
      this.tabs.indexOf(this.active),
    );
    const savedText = JSON.stringify(saved);
    if (savedText !== this.lastSaved) {
      this.lastSaved = savedText;
      this.host.saveTabs(saved);
    }
  }

  private updateBadge(): void {
    const marked = this.tabs.filter((tab) => tab.unseen !== undefined);
    const only = marked[0];
    if (marked.length === 0 || only === undefined) {
      this.host.badge(0, undefined);
      return;
    }
    this.host.badge(
      marked.length,
      marked.length > 1
        ? TABS_PANEL.badgeMany(marked.length)
        : only.unseen === "waiting"
          ? COMPOSER_PANEL.badgeWaiting
          : COMPOSER_PANEL.badge,
    );
  }

  private logTab(action: string): void {
    this.host.base.log({ call: "tab", durationMs: 0, action, tabs: this.tabs.length });
  }
}
