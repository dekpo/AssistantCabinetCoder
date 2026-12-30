/**
 * The messages between the chat panel's webview and the extension. Pure.
 * Every message from the webview is validated here (type, fields, lengths) before anything acts on
 * it; a message of any other shape is dropped and only counted, never echoed or logged.
 * The messages to the webview are typed only: the extension builds them itself.
 */
import type { ChangeState } from "./changes";
import { MAX_COMMAND_CHARS, MAX_HOOKS, type CommandState, type HookEnd } from "./commands";
import {
  MAX_TITLE_CHARS,
  type EditorContextKind,
  type MentionKind,
  type MentionState,
} from "./conversation";
import { MAX_SENTENCES, type MissionState, type RequirementState } from "./ledger";
import { isCheckpointAction, isMode, type CheckpointAction, type Mode } from "./modes";
import { LEVEL_PATTERN } from "./models";
import { MAX_FREE_ANSWER_CHARS as MAX_QUESTION_ANSWER_CHARS } from "./questions";
import type { Block } from "./render";
import type { ReportVerdict } from "./report";
import { MAX_IMAGE_BYTES, isImageMediaType, type ImageMediaType } from "./workspace";

/** The longest message the panel accepts from the user, in characters. */
export const MAX_MESSAGE_CHARS = 400_000;
/** The longest draft the extension keeps for a webview that is hidden and shown again. */
export const MAX_DRAFT_CHARS = MAX_MESSAGE_CHARS;
/** A conversation id, as the store creates it. */
export const CONVERSATION_ID_PATTERN = /^[a-z0-9]{6,16}-[a-f0-9]{8}$/;
/** A model alias, as the contract allows it. */
export const ALIAS_PATTERN = /^[A-Za-z0-9_.:/-]{1,128}$/;
/** Lot M2: a requirement's id in a mission's ledger. */
export const REQUIREMENT_ID_PATTERN = /^R[1-9]\d{0,2}$/;
/** Lot P3: a role's id in the server's catalogue (contract section 4). */
export const ROLE_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,47}$/;

export type WebviewMessage =
  | { type: "ready" }
  | ({ type: "send"; text: string } & SendOptions)
  | { type: "stop" }
  | { type: "draft"; text: string }
  | { type: "newConversation" }
  | { type: "openConversation"; id: string }
  | { type: "deleteConversation"; id: string }
  | { type: "selectModel"; model: string }
  | { type: "acceptEdit" }
  | { type: "rejectEdit" }
  | { type: "showDiff" }
  /** Lot P1: copy a code block, named by its turn and its rank among that answer's code blocks. */
  | { type: "copyCode"; turn: number; block: number }
  /**
   * Lot P8i: a code block put at the editor's cursor, in a new untitled file, or (a `mermaid`
   * block) drawn by VS Code's Markdown preview; named as `copyCode` names it.
   */
  | { type: "insertCode"; turn: number; block: number }
  | { type: "newCodeFile"; turn: number; block: number }
  | { type: "openDiagram"; turn: number; block: number }
  /** Lot P8i: a saved conversation exported as Markdown, from History. */
  | { type: "exportConversation"; id: string }
  /** Lot P2a: an image pasted in the composer, as base64 text (checked again by the extension). */
  | { type: "attachImage"; mediaType: ImageMediaType; data: string }
  /** Lot P2a: the attach button; the extension opens the editor's file dialog. */
  | { type: "pickImage" }
  /** Lot P2a: remove an image waiting in the composer, by its place. */
  | { type: "removeAttachment"; index: number }
  /** Lot P2d: let the last answer, stopped at the step limit, go on. */
  | { type: "continue" }
  /** Lot P2t: the mode of the next messages (the chip's menu, or Shift+Tab in the input). */
  | { type: "selectMode"; mode: Mode }
  /** Lot P2t: undo one edit the panel applied, named by its turn, its step and its call. */
  | { type: "undoEdit"; turn: number; round: number; call: number }
  /** Lot P2t: undo every edit of an answer that can still be undone, newest first. */
  | { type: "undoAll"; turn: number }
  /**
   * Lot P2t: carry out the plan of the last answer in the mode chosen. Lot P8f: as the user changed
   * it in its document, with the comments put on its lines.
   */
  | { type: "carryOutPlan"; mode: Exclude<Mode, "plan"> }
  /** Lot P8f (D-100): open the plan of the last answer as a document beside, writable. */
  | { type: "openPlan" }
  /** Lot P8f: send the plan's comments (and its changed text) for a new plan, still in Plan. */
  | { type: "revisePlan" }
  /**
   * Lot P8f (D-100): the answer to the question card `ask` (a number never used twice in a window):
   * one of its choices by its place, words of the user's own, or Skip.
   */
  | ({ type: "questionAnswer"; ask: number } & (
      { choice: number } | { text: string } | { skip: true }
    ))
  /** Lot P2k: an action of the menu of a user's message, named by the message's turn. */
  | { type: "checkpoint"; turn: number; action: CheckpointAction }
  /**
   * Lot M2 (D-138): the mission card's clicks, each naming the mission by the index of the user's
   * message that asked for it: Start, Open as a Document, Defer and Details of a requirement (by
   * its id), Make It a Requirement of a sentence (by its index).
   */
  | { type: "missionApprove"; turn: number }
  | { type: "missionEdit"; turn: number }
  | { type: "missionDefer"; turn: number; requirement: string }
  | { type: "missionShow"; turn: number; requirement: string }
  | { type: "missionCover"; turn: number; sentence: number }
  /** Lot P3: the role of the open conversation, by its id in the catalogue; `null` for none. */
  | { type: "selectRole"; role: string | null }
  /** Lot P3: the role menu opened: the catalogue is read again (it may have changed). */
  | { type: "refreshRoles" }
  /** Lot P3: show the chosen role's instructions (the extension opens them read-only). */
  | { type: "showRole" }
  /**
   * Lot P2f: the `@` menu's query (the text typed after the `@`); `id` pairs the answer with the
   * query, so that an older answer is dropped.
   */
  | { type: "mentionQuery"; id: number; query: string }
  /** Lot P7c: the same for the commands typed with `/` (answered by `mentionResults` too). */
  | { type: "slashQuery"; id: number; query: string }
  /** Lot P2f: open the file or folder a sent message's reference names, by its turn and place. */
  | { type: "openMention"; turn: number; mention: number }
  /**
   * Lot P2g: the pill's X (or Backspace in an empty input): leave the editor's context out of the
   * next message, the selection (`selection`) or the open file and its selection (`file`).
   */
  | { type: "detachContext"; what: "file" | "selection" }
  /**
   * Lot P2g: files dropped on the panel, as the addresses the drop carried (the editor's formats,
   * at most `MAX_DROPPED`); `files` is true when the drop also carried files of the system.
   */
  | { type: "dropFiles"; uris: string[]; files: boolean }
  /** Lot P2g: a drag of files left the panel at once without Shift: say to hold Shift. */
  | { type: "dropHint" }
  /**
   * Lot P4a: the reasoning level of the open conversation, one word of the model card's levels;
   * `null` for Auto (the administrator's level).
   */
  | { type: "selectEffort"; level: string | null }
  /**
   * Lot P4d (D-068): a message typed while an answer runs, put in the open conversation's queue
   * (1 to `MAX_MESSAGE_CHARS` characters, not blank).
   */
  | { type: "queue"; text: string }
  /** Lot P4d: the queued message at `index`: removed, or taken back into the composer. */
  | { type: "queueRemove"; index: number }
  | { type: "queueEdit"; index: number }
  /** Lot P4d: send the queued messages now (they join the work or stop the answer, then go). */
  | { type: "queueSendNow" }
  /** Lot P4d: put the whole text of the user's message at turn `turn` back in the composer. */
  | { type: "textBack"; turn: number }
  /**
   * Lot P5b (D-073): a click on the card of a command. `ask` is the number the extension gave this
   * very card (never used twice in a window), so that a click on a card already answered, or on the
   * card of another tab, names nothing.
   */
  | { type: CommandClick; ask: number }
  /** Lot P5b: empties the project's list of the commands that run without a question in Auto. */
  | { type: "emptyCommandList" }
  /**
   * Lot P7l (D-120): marks a listed command (its exact text) Run After Each Edit, or not; a text
   * that is not on the list changes nothing.
   */
  | { type: "hookSwitch"; command: string; on: boolean }
  /** Lot P7l: brings into view the terminal of hook `hook` after the edit at this place. */
  | { type: "hookShow"; turn: number; round: number; call: number; hook: number }
  /** Lot P5b: copy the text of the whole answer at turn `turn`, as the model wrote it. */
  | { type: "copyAnswer"; turn: number }
  /**
   * Lot P8g (D-102): **Remember this** in the menu of the user's message at turn `turn`: the user
   * corrects the sentence and chooses where it is kept; nothing is kept without that choice.
   */
  | { type: "remember"; turn: number }
  /**
   * Lot P8a (D-092): **Check now** under the answer at turn `turn`, whose change was not checked:
   * sends `/fix-tests` as the user's own message. Nothing is sent unless that answer is still the
   * last one, its change unchecked, and nothing runs.
   */
  | { type: "checkNow"; turn: number }
  /**
   * Lot P5c (D-075): a click on one change of the edit that waits: accept it, reject it, or show it
   * in the diff. `ask` is the number the extension gave this very edit and `change` the change's in
   * it, so that a click on an edit already answered names nothing. Nothing is written by it.
   */
  | { type: ChangeClick; ask: number; change: number }
  /** Lot P5c: the changes this conversation made, all of them or one file of the list drawn. */
  | { type: "showChanges" }
  | { type: "showFileChanges"; file: number }
  /**
   * Lot P6b (D-081): the composer's microphone: start a dictation, finish it (what was heard is
   * written out), or drop it (nothing is).
   */
  | { type: DictationClick }
  /** Lot P8n (D-113): the speaker's click, and Escape while something is read. */
  | { type: ReadAloudClick }
  | { type: FocusChange }
  /** Lot P7g (D-091): show the terminal of the command in the background `number`, or stop it. */
  | { type: BackgroundClick; number: number };

/** Lot P6b: what the microphone and Escape ask. */
export const DICTATION_CLICKS = ["dictateStart", "dictateStop", "dictateCancel"] as const;
export type DictationClick = (typeof DICTATION_CLICKS)[number];

/** Lot P6b: the page got the keyboard, or lost it: the editor does not say it of a webview view. */
/** Lot P8n: what the speaker and Escape ask. */
export const READ_ALOUD_CLICKS = ["readAloudToggle", "readAloudStop"] as const;
export type ReadAloudClick = (typeof READ_ALOUD_CLICKS)[number];

/**
 * Lot P8n (D-113): the speaker of the composer. `absent`: no desktop application of this window
 * reads aloud and the user never turned it on (no button); `off`, `on`; `speaking`: a click or
 * Escape stops it; `unavailable`: greyed, `title` says why and what to do.
 */
export interface ViewReadAloud {
  state: "absent" | "off" | "on" | "speaking" | "unavailable";
  title: string;
}

export const FOCUS_CHANGES = ["panelFocus", "panelBlur"] as const;
export type FocusChange = (typeof FOCUS_CHANGES)[number];

/**
 * Lot P6b: the window's one dictation, as the composer shows it. `starting`: the desktop
 * application is asked; `listening`: its microphone listens; `writing`: what was heard is being
 * written out. Never a word of what was said.
 */
export interface ViewDictation {
  phase: "off" | "starting" | "listening" | "writing";
  /** Seconds heard, seconds left before the application's limit, and the loudness (0 to 100). */
  seconds?: number;
  left?: number;
  level?: number;
  /** With `off`: why there is no text, or what to know of the text that came. */
  note?: string;
}

/** Lot P5c: what a click on one change of a waiting edit asks. */
export const CHANGE_CLICKS = ["changeAccept", "changeReject", "changeShow"] as const;
export type ChangeClick = (typeof CHANGE_CLICKS)[number];

/**
 * Lot P5b: what a click on a command's card asks: run it, reject it, put it on the list (it still
 * waits for Run), stop it, or go on waiting for it.
 */
export const COMMAND_CLICKS = [
  "commandRun",
  "commandReject",
  "commandList",
  "commandStop",
  "commandWait",
  // Lot P7g: the running command goes to the background.
  "commandBackground",
] as const;
export type CommandClick = (typeof COMMAND_CLICKS)[number];

/** Lot P7g: what a click on a row of the line of the commands in the background asks. */
export const BACKGROUND_CLICKS = ["backgroundShow", "backgroundStop"] as const;
export type BackgroundClick = (typeof BACKGROUND_CLICKS)[number];

/** Lot P7g (D-091): a command in the background, as the line above the message box names it. */
export interface ViewBackground {
  number: number;
  text: string;
  since: number;
  /** It was started by another conversation than the one shown. */
  other?: true;
}

/**
 * Lot P4d: the optional fields of `send`. `images`: the images waiting go with it, so its text may
 * be empty; `force`: **Send anyway**, past the size check.
 */
export interface SendOptions {
  images?: true;
  force?: true;
}

/**
 * Lot P4e (D-069): a tab of the panel's strip, by its key (`t1`, `t2`, ...: a key of the tab, never
 * a conversation's id, which changes when a tab forks or opens another conversation).
 */
export const TAB_KEY_PATTERN = /^t[1-9][0-9]{0,8}$/;

/**
 * Lot P4e: the messages of the tab strip, read by the tabs' coordinator before any session sees a
 * message. Select a tab, close it (its conversation stays in History), or give its conversation a
 * title (1 to `MAX_TITLE_CHARS` characters on one line, not blank).
 */
export type TabMessage =
  | { type: "selectTab"; tab: string }
  | { type: "closeTab"; tab: string }
  | { type: "retitleTab"; tab: string; title: string };

/** Lot P4e: a tab message, or `undefined` when the value is not exactly one. */
export function parseTabMessage(value: unknown): TabMessage | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }
  const record = value as Record<string, unknown>;
  const type = record["type"];
  const tab = record["tab"];
  if (typeof tab !== "string" || !TAB_KEY_PATTERN.test(tab)) {
    return undefined;
  }
  switch (type) {
    case "selectTab":
    case "closeTab":
      return exactKeys(record, ["type", "tab"]) ? { type, tab } : undefined;
    case "retitleTab": {
      const title = record["title"];
      return exactKeys(record, ["type", "tab", "title"]) &&
        boundedText(title, 1, MAX_TITLE_CHARS) &&
        !/[\r\n]/.test(title) &&
        title.trim() !== ""
        ? { type, tab, title }
        : undefined;
    }
    default:
      return undefined;
  }
}

/**
 * Lot P4e: what a tab of the strip shows beside its name: its answer runs (`working`), a change or
 * a plan waits for the user (`waiting`), its answer ended while it was not shown (`done`), its
 * message waits for another tab's answer to end (`queued`), or (Lot P4f) its request waits in the
 * server's line (`line`). Absent: nothing to say.
 */
export const TAB_STATUSES = ["working", "waiting", "done", "queued", "line"] as const;
export type TabStatus = (typeof TAB_STATUSES)[number];

/** Lot P4e: one tab of the strip. `title` is the conversation's (empty: untitled). */
export interface ViewTab {
  tab: string;
  title: string;
  status?: TabStatus;
  /** Lot P4f: for the status `line` (its request waits in the server's line), the words with its place. */
  note?: string;
}

/** Lot P2g: the most addresses one drop may carry, and the longest one. */
export const MAX_DROPPED = 100;
export const MAX_DROPPED_URI_CHARS = 4096;

/** Lot P2f: the longest menu query, and the largest id the webview may use for one. */
export const MAX_MENU_QUERY_CHARS = 256;
export const MAX_MENU_ID = 2_147_483_647;

/** The largest turn index or code-block rank a `copyCode` message may name. */
export const MAX_COPY_INDEX = 100_000;
/** The longest base64 text of one image: the largest image the contract accepts, encoded. */
export const MAX_IMAGE_DATA_CHARS = Math.ceil(MAX_IMAGE_BYTES / 3) * 4;
/** The most images waiting in the composer, so the largest place a `removeAttachment` names. */
export const MAX_ATTACHMENTS = 8;
/**
 * Lot P4d: the most messages one conversation keeps queued (a further one is refused, never
 * dropped), so the largest place a `queueRemove` or `queueEdit` names.
 */
export const MAX_QUEUED_MESSAGES = 20;
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

/** The decoded size of a base64 text, or `undefined` when it is not well-formed base64. */
export function base64Bytes(data: string): number | undefined {
  if (data.length === 0 || data.length % 4 !== 0 || !BASE64.test(data)) {
    return undefined;
  }
  const padding = data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0;
  return (data.length / 4) * 3 - padding;
}

function isIndex(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= MAX_COPY_INDEX
  );
}

const NO_FIELDS = new Set([
  "ready",
  "stop",
  "newConversation",
  "acceptEdit",
  "rejectEdit",
  "showDiff",
  "pickImage",
  "continue",
  "refreshRoles",
  "showRole",
  "dropHint",
  "queueSendNow",
  "emptyCommandList",
  "showChanges",
  ...DICTATION_CLICKS,
  ...FOCUS_CHANGES,
  ...READ_ALOUD_CLICKS,
]);

function exactKeys(record: Record<string, unknown>, keys: readonly string[]): boolean {
  const own = Object.keys(record);
  return own.length === keys.length && keys.every((key) => own.includes(key));
}

function boundedText(value: unknown, min: number, max: number): value is string {
  return typeof value === "string" && value.length >= min && value.length <= max;
}

/** The message, or `undefined` when it does not have exactly one of the expected shapes. */
export function parseWebviewMessage(value: unknown): WebviewMessage | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }
  const record = value as Record<string, unknown>;
  const type = record["type"];
  if (typeof type !== "string") {
    return undefined;
  }
  if (NO_FIELDS.has(type)) {
    return exactKeys(record, ["type"]) ? ({ type } as WebviewMessage) : undefined;
  }
  switch (type) {
    case "send": {
      const text = record["text"];
      // Lot P4d: `images` and `force` are optional and only ever `true`; with `images` the text
      // may be empty or blank (an image sent alone), never without.
      const images = record["images"];
      const force = record["force"];
      const keys = [
        "type",
        "text",
        ...(images === undefined ? [] : ["images"]),
        ...(force === undefined ? [] : ["force"]),
      ];
      if (
        !exactKeys(record, keys) ||
        (images !== undefined && images !== true) ||
        (force !== undefined && force !== true) ||
        !boundedText(text, images === true ? 0 : 1, MAX_MESSAGE_CHARS) ||
        (images !== true && text.trim() === "")
      ) {
        return undefined;
      }
      return {
        type,
        text,
        ...(images === true ? { images: true as const } : {}),
        ...(force === true ? { force: true as const } : {}),
      };
    }
    case "queue": {
      const text = record["text"];
      return exactKeys(record, ["type", "text"]) &&
        boundedText(text, 1, MAX_MESSAGE_CHARS) &&
        text.trim() !== ""
        ? { type, text }
        : undefined;
    }
    case "queueRemove":
    case "queueEdit": {
      const index = record["index"];
      return exactKeys(record, ["type", "index"]) &&
        typeof index === "number" &&
        Number.isSafeInteger(index) &&
        index >= 0 &&
        index < MAX_QUEUED_MESSAGES
        ? { type, index }
        : undefined;
    }
    case "textBack": {
      const turn = record["turn"];
      return exactKeys(record, ["type", "turn"]) && isIndex(turn) ? { type, turn } : undefined;
    }
    case "draft": {
      const text = record["text"];
      return exactKeys(record, ["type", "text"]) && boundedText(text, 0, MAX_DRAFT_CHARS)
        ? { type, text }
        : undefined;
    }
    case "openConversation":
    case "exportConversation":
    case "deleteConversation": {
      const id = record["id"];
      return exactKeys(record, ["type", "id"]) &&
        typeof id === "string" &&
        CONVERSATION_ID_PATTERN.test(id)
        ? { type, id }
        : undefined;
    }
    case "selectModel": {
      const model = record["model"];
      return exactKeys(record, ["type", "model"]) &&
        typeof model === "string" &&
        ALIAS_PATTERN.test(model)
        ? { type, model }
        : undefined;
    }
    case "copyCode":
    case "insertCode":
    case "newCodeFile":
    case "openDiagram": {
      const turn = record["turn"];
      const block = record["block"];
      return exactKeys(record, ["type", "turn", "block"]) && isIndex(turn) && isIndex(block)
        ? { type, turn, block }
        : undefined;
    }
    case "copyAnswer":
    case "remember":
    case "checkNow": {
      const turn = record["turn"];
      return exactKeys(record, ["type", "turn"]) && isIndex(turn) ? { type, turn } : undefined;
    }
    case "commandRun":
    case "commandReject":
    case "commandList":
    case "commandStop":
    case "commandWait":
    case "commandBackground": {
      const ask = record["ask"];
      return exactKeys(record, ["type", "ask"]) &&
        typeof ask === "number" &&
        Number.isSafeInteger(ask) &&
        ask > 0
        ? { type, ask }
        : undefined;
    }
    case "backgroundShow":
    case "backgroundStop": {
      const number = record["number"];
      return exactKeys(record, ["type", "number"]) &&
        typeof number === "number" &&
        Number.isSafeInteger(number) &&
        number > 0
        ? { type, number }
        : undefined;
    }
    case "changeAccept":
    case "changeReject":
    case "changeShow": {
      const ask = record["ask"];
      const change = record["change"];
      return exactKeys(record, ["type", "ask", "change"]) &&
        typeof ask === "number" &&
        Number.isSafeInteger(ask) &&
        ask > 0 &&
        typeof change === "number" &&
        Number.isSafeInteger(change) &&
        change > 0
        ? { type, ask, change }
        : undefined;
    }
    case "showFileChanges": {
      const file = record["file"];
      return exactKeys(record, ["type", "file"]) && isIndex(file) ? { type, file } : undefined;
    }
    case "attachImage": {
      const mediaType = record["mediaType"];
      const data = record["data"];
      if (
        !exactKeys(record, ["type", "mediaType", "data"]) ||
        !isImageMediaType(mediaType) ||
        typeof data !== "string" ||
        data.length > MAX_IMAGE_DATA_CHARS
      ) {
        return undefined;
      }
      const bytes = base64Bytes(data);
      return bytes !== undefined && bytes > 0 && bytes <= MAX_IMAGE_BYTES
        ? { type, mediaType, data }
        : undefined;
    }
    case "selectMode": {
      const mode = record["mode"];
      return exactKeys(record, ["type", "mode"]) && isMode(mode) ? { type, mode } : undefined;
    }
    case "carryOutPlan": {
      const mode = record["mode"];
      return exactKeys(record, ["type", "mode"]) && isMode(mode) && mode !== "plan"
        ? { type, mode }
        : undefined;
    }
    case "openPlan":
    case "revisePlan":
      return exactKeys(record, ["type"]) ? { type } : undefined;
    case "questionAnswer": {
      const ask = record["ask"];
      if (typeof ask !== "number" || !Number.isSafeInteger(ask) || ask <= 0) {
        return undefined;
      }
      const choice = record["choice"];
      if (exactKeys(record, ["type", "ask", "choice"])) {
        return typeof choice === "number" && Number.isSafeInteger(choice) && choice >= 0
          ? { type, ask, choice }
          : undefined;
      }
      const text = record["text"];
      if (exactKeys(record, ["type", "ask", "text"])) {
        return boundedText(text, 1, MAX_QUESTION_ANSWER_CHARS) && text.trim() !== ""
          ? { type, ask, text }
          : undefined;
      }
      return exactKeys(record, ["type", "ask", "skip"]) && record["skip"] === true
        ? { type, ask, skip: true }
        : undefined;
    }
    case "undoEdit": {
      const turn = record["turn"];
      const round = record["round"];
      const call = record["call"];
      return exactKeys(record, ["type", "turn", "round", "call"]) &&
        isIndex(turn) &&
        isIndex(round) &&
        isIndex(call)
        ? { type, turn, round, call }
        : undefined;
    }
    case "hookSwitch": {
      const command = record["command"];
      const on = record["on"];
      return exactKeys(record, ["type", "command", "on"]) &&
        boundedText(command, 1, MAX_COMMAND_CHARS) &&
        typeof on === "boolean"
        ? { type, command, on }
        : undefined;
    }
    case "hookShow": {
      const turn = record["turn"];
      const round = record["round"];
      const call = record["call"];
      const hook = record["hook"];
      return exactKeys(record, ["type", "turn", "round", "call", "hook"]) &&
        isIndex(turn) &&
        isIndex(round) &&
        isIndex(call) &&
        isIndex(hook) &&
        hook < MAX_HOOKS
        ? { type, turn, round, call, hook }
        : undefined;
    }
    case "undoAll": {
      const turn = record["turn"];
      return exactKeys(record, ["type", "turn"]) && isIndex(turn) ? { type, turn } : undefined;
    }
    case "checkpoint": {
      const turn = record["turn"];
      const action = record["action"];
      return exactKeys(record, ["type", "turn", "action"]) &&
        isIndex(turn) &&
        isCheckpointAction(action)
        ? { type, turn, action }
        : undefined;
    }
    case "missionApprove":
    case "missionEdit": {
      const turn = record["turn"];
      return exactKeys(record, ["type", "turn"]) && isIndex(turn) ? { type, turn } : undefined;
    }
    case "missionDefer":
    case "missionShow": {
      const turn = record["turn"];
      const requirement = record["requirement"];
      return exactKeys(record, ["type", "turn", "requirement"]) &&
        isIndex(turn) &&
        typeof requirement === "string" &&
        REQUIREMENT_ID_PATTERN.test(requirement)
        ? { type, turn, requirement }
        : undefined;
    }
    case "missionCover": {
      const turn = record["turn"];
      const sentence = record["sentence"];
      return exactKeys(record, ["type", "turn", "sentence"]) &&
        isIndex(turn) &&
        isIndex(sentence) &&
        sentence < MAX_SENTENCES
        ? { type, turn, sentence }
        : undefined;
    }
    case "selectEffort": {
      const level = record["level"];
      return exactKeys(record, ["type", "level"]) &&
        (level === null || (typeof level === "string" && LEVEL_PATTERN.test(level)))
        ? { type, level }
        : undefined;
    }
    case "selectRole": {
      const role = record["role"];
      return exactKeys(record, ["type", "role"]) &&
        (role === null || (typeof role === "string" && ROLE_ID_PATTERN.test(role)))
        ? { type, role }
        : undefined;
    }
    case "slashQuery":
    case "mentionQuery": {
      const id = record["id"];
      const query = record["query"];
      return exactKeys(record, ["type", "id", "query"]) &&
        typeof id === "number" &&
        Number.isSafeInteger(id) &&
        id >= 0 &&
        id <= MAX_MENU_ID &&
        boundedText(query, 0, MAX_MENU_QUERY_CHARS) &&
        !query.includes("\0")
        ? { type, id, query }
        : undefined;
    }
    case "openMention": {
      const turn = record["turn"];
      const mention = record["mention"];
      return exactKeys(record, ["type", "turn", "mention"]) && isIndex(turn) && isIndex(mention)
        ? { type, turn, mention }
        : undefined;
    }
    case "detachContext": {
      const what = record["what"];
      return exactKeys(record, ["type", "what"]) && (what === "file" || what === "selection")
        ? { type, what }
        : undefined;
    }
    case "dropFiles": {
      const uris = record["uris"];
      const files = record["files"];
      return exactKeys(record, ["type", "uris", "files"]) &&
        typeof files === "boolean" &&
        Array.isArray(uris) &&
        uris.length <= MAX_DROPPED &&
        uris.every(
          (uri) => boundedText(uri, 1, MAX_DROPPED_URI_CHARS) && !(uri as string).includes("\0"),
        )
        ? { type, uris: [...(uris as string[])], files }
        : undefined;
    }
    case "removeAttachment": {
      const index = record["index"];
      return exactKeys(record, ["type", "index"]) &&
        typeof index === "number" &&
        Number.isSafeInteger(index) &&
        index >= 0 &&
        index < MAX_ATTACHMENTS
        ? { type, index }
        : undefined;
    }
    default:
      return undefined;
  }
}

/** What a stop or an end left on an answer, for the note under it. */
export type AnswerNote =
  | "none"
  | "stoppedReading"
  | "stoppedAnswering"
  | "interrupted"
  | "lengthReached"
  | "failed"
  | "stepLimit"
  | "circles";

/** The icon of a tool line. */
export type ToolIcon = "read" | "list" | "search" | "edit" | "image" | "tool";

/**
 * An image as the webview draws it (Lot P2a): a key that names its bytes, sent apart in an
 * `images` message, and its type. A key is never a file name or a path.
 */
export interface ViewImage {
  key: string;
  mediaType: ImageMediaType;
}

/**
 * Lot P2f (D-062): a reference of the message (the line under the composer, the marks under a sent
 * message): the text as typed, what it names and what the model gets for it. Never a body.
 */
export interface ViewMention {
  label: string;
  /** Lot P2g: `selection` and `open_file`, the editor's context the message was sent with. */
  kind: Exclude<MentionKind, "missing"> | EditorContextKind | "terminal";
  state: MentionState;
  /** The editor holds changes to the file that are not saved: the saved file is read. */
  unsaved?: true;
  /** Lot P7g: for a terminal, the sentence of its mark (how many lines of output go). */
  text?: string;
}

/** Lot P2f: one row of the `@` menu, as the webview draws it. */
export interface ViewMenuItem {
  /** Lot P7c: `command`, a command typed with `/`; `dir` then says what it does. */
  kind: "file" | "folder" | "command" | "terminal";
  name: string;
  dir: string;
  /** What a pick puts in the message. */
  insert: string;
  /** The workspace folder's name, when two folders hold the same relative path. */
  folder?: string;
}

/** One tool call as the panel draws it: a verb, a path or a searched text, never content. */
export interface ViewCall {
  icon: ToolIcon;
  /** The verb, from `messages.ts`. */
  label: string;
  target: string;
  /** `running` while it runs, `awaiting` while a change waits for the user's decision. */
  status: "running" | "awaiting" | "done" | "failed" | "accepted" | "rejected" | "stopped";
  /** A short note from `messages.ts` (lines read, matches, why it failed). */
  note: string | undefined;
  /**
   * Lot P2t: while a change waits for the user in a mode that applies edits at once, why it waits
   * (a sentence from `messages.ts`); absent otherwise.
   */
  risk?: string;
  /** Lot P2t: present (true) when this applied edit can be undone now (the Undo button). */
  undo?: true;
  /**
   * Lot P2s: the key of the label that titles a group of calls of this kind in a row
   * (`PROGRESS_PANEL.groupRead` and its kin); the panel groups only finished calls.
   */
  group?: string;
  /** Lot P5b: the card of a command (`run_command`); absent for every other tool. */
  command?: ViewCommand;
  /** Lot P5c: the changes of an edit that waits, when there is more than one to choose from. */
  review?: ViewReview;
  /** Lot P6c: the card of a calculation (`compute_table`); absent for every other tool. */
  table?: ViewTable;
  /** Lot P8f: the card of a question (`ask_user`); absent for every other tool. */
  question?: ViewQuestion;
  /** Lot P7l (D-120): the hooks that ran after this edit, the step's last; absent when none. */
  hooks?: ViewHook[];
}

/**
 * Lot P7l (D-120): a hook's run after a step's edits, as the step's line says it: the command, how
 * it ended (`commands.HOOK_ENDS`), its exit code, how many files it changed, whether this run
 * paused it for the conversation, and `show` while its terminal can still be brought into view;
 * `text`, the line the panel shows (`messages.describeHook`).
 */
export interface ViewHook {
  text: string;
  command: string;
  end: HookEnd;
  code?: number;
  changed: number;
  paused?: true;
  show?: true;
}

/**
 * Lot P8f (D-100): a question of the model, its choices, and, once answered, what the user chose.
 * `ask` is present while it waits: the number a click sends back.
 */
export interface ViewQuestion {
  question: string;
  choices: { label: string; detail?: string }[];
  ask?: number;
  /** The place of the choice made; absent for an answer in words, Skip or no answer. */
  chosen?: number;
  /** The user's own words, as they answered. */
  text?: string;
  /** The user left the choice to the model. */
  skipped?: true;
}

/**
 * Lot P6c (D-082): what was asked of the desktop application's engine and, once computed, the
 * figures with their source. Every sentence comes from `messages.ts`.
 */
export interface ViewTable {
  question: string;
  /** Absent while it runs, or when no figure was given. */
  columns?: string[];
  rows?: string[][];
  total?: string;
  /** Where the figure comes from and what was computed, as short facts. */
  source?: string[];
  /** What the card does not show of the result. */
  cut?: string;
  /** Why the figure may not be the one asked. */
  warning?: string;
}

/** Lot P5c (D-075): an edit that waits, change by change: places and counts, never its text. */
export interface ViewReview {
  /** The edit's number, which a click sends back. */
  ask: number;
  title: string;
  changes: {
    id: number;
    place: string;
    added: number;
    removed: number;
    state: ChangeState;
    /** Written by the user in the diff. */
    own?: true;
  }[];
}

/** Lot P5c: a file this conversation changed, with its counts of lines. */
export interface ViewFileChanges {
  display: string;
  added: number;
  removed: number;
  created?: true;
  /** The file is no longer as the conversation left it: it is not compared. */
  changed?: true;
  partial?: true;
  /** Lot P7f: the conversation deleted the file. */
  deleted?: true;
  /** Lot P7f: the path the file had before the conversation moved it. */
  movedFrom?: string;
}

/**
 * Lot P5b (D-073): a command as the panel draws it. `text` is the very text that is judged, shown
 * and given to the terminal.
 */
export interface ViewCommand {
  text: string;
  /**
   * `asking`: it waits for Run or Reject; `turn`: for the command of another conversation; `long`:
   * it runs for longer than the limit, and the user is asked to wait or stop; `ended`: it ran, or
   * never will.
   */
  state: "asking" | "turn" | "running" | "long" | "stopping" | "ended";
  /** The card's number, which a click sends back; absent once ended. */
  ask?: number;
  /** The folder it runs in; absent once ended. */
  folder?: string;
  /** Why it asks, as sentences. */
  reasons?: string[];
  /**
   * Lot P8e: the sentences say what the command does (the copy of a repository), not why it asks;
   * their heading is then `COMMAND_PANEL.commandAbout`.
   */
  about?: true;
  /**
   * Lot P7d: the card asks for a web page's site; `text` is the whole address, and its buttons are
   * `COMMAND_PANEL.commandAllowSite` and `commandRefuseSite`.
   */
  site?: true;
  /**
   * Lot P7k: the card shows a search before it is sent; `text` is its words in full, its reasons
   * the site and its address, and its buttons are `COMMAND_PANEL.commandSearch` and
   * `commandRefuseSearch`.
   */
  search?: true;
  /**
   * Lot P7j (D-115): the card asks for a call to another program's tool; `text` is its arguments in
   * full, and its buttons are Run, Reject and `COMMAND_PANEL.commandAllowTool` (a `commandList`
   * click), which allows the tool for the conversation.
   */
  program?: true;
  /** Its characters outside plain English text, by their codes. */
  odd?: string[];
  /** Whether it can be put on the list, or is on it now. */
  list?: "offered" | "listed";
  /** Since when it runs. */
  since?: number;
  /** The end of its output, cleaned and bounded. */
  output?: string;
  /** How it ended, when it started: only `passed` is a success. */
  end?: Exclude<CommandState, "running">;
  /**
   * Lot P7g: `asked`, the model asked for the background (the card says so before Run);
   * `offered`, it runs and **Run in background** is shown.
   */
  background?: "asked" | "offered";
}

/** One step of the loop that ended with tool calls: the text before the calls, then the calls. */
export interface ViewRound {
  blocks: Block[];
  calls: ViewCall[];
  /**
   * Lot P2s: the step's reasoning, bounded for the display (the saved conversation keeps all of
   * it); absent when the step had none.
   */
  reasoning?: string;
  /** Lot P2s: how long the step took, in milliseconds (the model, then its tools); absent when not recorded. */
  ms?: number;
  /** Lot P4d: the user's text that joined the answer after this step, as it was typed. */
  joined?: string;
  /**
   * Lot M1 (D-137): this step is an answer the panel sent back once to be corrected; the line says
   * what its claims came to (`messages.describeClaims`).
   */
  sentBack?: string;
  /**
   * Lot M3 (D-139): this step ended a mission's test step; the line says the panel ran the new
   * tests, then asked for the implementation (`messages.VERIFY_PANEL.nextStep`).
   */
  nextStep?: string;
}

/**
 * Lot P2s (D-055): how much of the living answer the panel draws. `full` is the default and is
 * never sent (an absent `ViewState.progress` means `full`).
 */
export const PROGRESS_DISPLAYS = ["full", "reduced", "off"] as const;
export type ProgressDisplay = (typeof PROGRESS_DISPLAYS)[number];

export function isProgressDisplay(value: unknown): value is ProgressDisplay {
  return typeof value === "string" && (PROGRESS_DISPLAYS as readonly string[]).includes(value);
}

/** One turn as the webview draws it: the user's text as it was typed, an answer as blocks. */
export type ViewTurn =
  | {
      role: "user";
      text: string;
      images?: ViewImage[];
      /** Lot P2t: the mode the message was sent with, when it was not `manual`. */
      mode?: Exclude<Mode, "manual">;
      /**
       * Lot P2k: what the menu at this message's right offers now: present while nothing runs,
       * with `code` when the code changed after the message (the actions that put it back) and
       * `summarize` when the messages before it can be summarised; absent while an answer comes.
       * Lot P5b: `commands` when a command ran after the message (its changes are not undone).
       */
      menu?: { code?: true; summarize?: true; commands?: true; remember?: true };
      /** Lot P2k: the messages before this one were summarised at the user's request. */
      summarized?: true;
      /** Lot P2f: the references of the message (`@`), as small marks under it. */
      mentions?: ViewMention[];
    }
  | {
      role: "assistant";
      model: string;
      blocks: Block[];
      pending: boolean;
      note: AnswerNote;
      /** The sentence of a failure, from `messages.ts`. */
      failure: string | undefined;
      /** The steps taken with tools before `blocks` (Lot P0b); absent for a plain answer. */
      steps?: ViewRound[];
      /**
       * Lot P2d: the summary of the earlier messages written while this answer came (a sentence
       * from `messages.ts`, then the summary as blocks); absent when none was.
       */
      summary?: { title: string; blocks: Block[] };
      /** Lot P2d: the sentence about requests the engine failed and that were sent again. */
      resendNote?: string;
      /**
       * Lot P2d: the last answer, stopped at the step limit or by the engine, can go on (the
       * Continue button).
       */
      canContinue?: true;
      /** Lot P2t: two or more of this answer's applied edits can be undone now (Undo all). */
      canUndoAll?: true;
      /** Lot P2t: the last answer, a plan, offers to carry it out in a mode of the user's choice. */
      planChoices?: true;
      /**
       * Lot P8f (D-100): with `planChoices`, once the plan's document was opened, the line that says
       * what Start will send (its changed text, its comments) and that the comments may be lost.
       */
      planDocument?: string;
      /** Lot P8f: with `planChoices`, the editor can open the plan as a document (its button). */
      planOpen?: true;
      /**
       * Lot P2s: the reasoning that came before the final text, bounded for the display (the answer
       * ended) or its newest lines (the answer is coming, display `full` only).
       */
      reasoning?: string;
      /**
       * Lot P2s: for an answer with at least `FOLD_MIN_STEPS` steps that is no longer coming, the
       * line that closes it ("Worked 2 min 14 s, 18 steps"), which folds its steps.
       */
      worked?: string;
      /**
       * Lot P8g (step 0 of the night, D-102): the cards of the questions the user answered in an
       * answer whose steps are folded, drawn below its closing line, out of the fold; absent
       * otherwise. Those calls are then not in `steps`.
       */
      answered?: ViewCall[];
      /**
       * Lot P4f: where the answer's time went, as the server measured it (a sentence from
       * `messages.ts`), once the answer has ended; absent when the server sends no durations.
       */
      timings?: string;
      /**
       * Lot P2k: after this answer, what became of the files each time the user went back to an
       * earlier point (sentences from `messages.ts`); absent when never.
       */
      checkpointNotes?: string[];
      /**
       * Lot P4d (D-068): part of the message this answer is for did not reach the model whole (a
       * reference or the selection cut or given as a pointer, or the message refused as too long):
       * the sentence that says so, and the turn whose whole text a click puts back in the composer.
       */
      textBack?: { line: string; turn: number };
      /**
       * Lot P5b: how the answer's last command ended (a sentence from `messages.ts`), whatever the
       * model says of it; `passed` only for a command whose exit code was 0.
       */
      lastCommand?: { line: string; passed?: true };
      /**
       * Lot P6d (D-079): the edits the user rejected, or accepted in part, in this answer (a
       * sentence from `messages.ts`), whatever the model says of them; absent when none.
       */
      refusedEdits?: string;
      /**
       * Lot P6c: the warning of a figure of this answer that may not be the one asked, said under
       * the answer too, where a folded card cannot hide it.
       */
      tableDoubt?: string;
      /** Lot P7a (D-084): the web addresses of the question that nothing opened (a sentence). */
      unopened?: string;
      /**
       * Lot P8e (D-099): an answer about a spreadsheet written without the desktop application's
       * exact figures: why, and what gives them (a sentence of `messages.TABLES_MISSING`).
       */
      tablesMissing?: string;
      /** Lot P7e (D-087): every edit of this answer failed (a sentence); absent otherwise. */
      failedEdits?: string;
      /**
       * Lot P7g (D-091): the commands in the background that ended after this answer, each as a
       * line written by the panel with how it ended; absent when none.
       */
      backgroundEnds?: string[];
      /**
       * Lot P8a (D-092): under an answer that changed files, what was checked after its last
       * change (a sentence from `messages.ts`, made from the steps, whatever the model says);
       * `checkNow` on the conversation's last answer whose change was not checked, while nothing
       * runs. Absent when the answer changed no file.
       */
      check?: { line: string; verdict: ReportVerdict; checkNow?: true };
      /**
       * Lot M1 (D-137): the answer's claims that its steps do not bear out, one line written by the
       * panel (`messages.describeClaims`); `contradicted` when a step says otherwise (the warning
       * colour), absent when the claims only lack a run to show for them. Absent when none.
       */
      claims?: { line: string; contradicted?: true };
    };

export interface ViewConversationSummary {
  id: string;
  title: string;
  updatedAt: number;
}

/**
 * `tool` while a tool runs, `approval` while a change waits for the user (Lot P0b), `summary` while
 * the model writes the summary of the earlier messages (Lot P2d), `thinking` while the model's
 * reasoning arrives and no text has, `pause` while the panel waits before sending a request again
 * after the engine failed it (Lot P2r).
 */
export type Phase =
  "idle" | "reading" | "thinking" | "answering" | "tool" | "approval" | "summary" | "pause";

export interface ViewState {
  conversationId: string | undefined;
  turns: ViewTurn[];
  phase: Phase;
  /** When the open request started (milliseconds since the epoch), for the elapsed time shown. */
  since: number | undefined;
  /** Lot P2r: during a `pause`, when it ends (milliseconds since the epoch), for the countdown. */
  until?: number;
  models: string[];
  model: string | undefined;
  history: ViewConversationSummary[];
  /** A sentence about the connection or the store, shown above the input; `undefined` for none. */
  notice: string | undefined;
  /** Text to put back in the input (a redrawn view, a refused send); `undefined` leaves it. */
  draft: string | undefined;
  /** Why the tools are off (an untrusted workspace, no folder); absent when they are on. */
  toolsNote?: string;
  /** Lot P2a: present (true) when the chosen model reports vision; absent when it does not. */
  vision?: true;
  /** Lot P2a: the images waiting in the composer, in order; absent when there are none. */
  attachments?: ViewImage[];
  /**
   * Lot P2b: the share of the model's window the conversation's last request used, in percent
   * (the server's own token count); absent when it is not known.
   */
  contextFill?: number;
  /**
   * Lot P2d: which project memory file the agent reads (and whether it is cut), as a sentence from
   * `messages.ts`; absent when there is none or the tools are off.
   */
  memoryNote?: string;
  /**
   * Lot P2t: the mode of the next message, when it is not `manual` (absent: `manual`). The chip
   * offers no mode while `toolsNote` says the tools are off.
   */
  mode?: Exclude<Mode, "manual">;
  /**
   * Lot P2s: `reduced` or `off` when the user chose less of the living answer (the setting
   * `progressDisplay`); absent: `full`. Nothing of the display is ever sent to the model.
   */
  progress?: Exclude<ProgressDisplay, "full">;
  /**
   * Lot P2s: while the phase is `tool`, the word for what the running tool does (a sentence from
   * `messages.ts`); absent otherwise and for a tool the panel has no word for.
   */
  activity?: string;
  /**
   * Lot P4f: while the server says where the request is and the panel has no word of its own for
   * it (in line, loading the model, waiting for the model, writing a change), the sentence of the
   * phase line, from `messages.ts`; absent otherwise.
   */
  server?: string;
  /**
   * Lot P3: the roles of the server's catalogue the user may choose (`user_invocable`), in its
   * order; absent when there is none. Never their instructions.
   */
  roles?: ViewRole[];
  /** Lot P3: the id of the open conversation's role, when it is one of `roles`; absent: none. */
  role?: string;
  /**
   * Lot P2f: the references of the draft, by their metadata only (what they name and what the
   * message would carry for each), as the line beside the images waiting; absent when none.
   */
  mentions?: ViewMention[];
  /**
   * Lot P2g: the editor's context that will go with the next message, as the pill above the input
   * shows it (the file's name, and the lines of a selection); never a path or a text. Absent: none.
   */
  editorContext?: ViewEditorContext;
  /**
   * Lot P4a (D-064): the aliases of `models` that are of the tested range, in the menu's order
   * (they come first), with the machine each is meant for; absent when the server marks none.
   */
  range?: ViewRangeModel[];
  /**
   * Lot P4a: the Effort row of the modes menu, for a model whose card offers two levels or more;
   * absent otherwise.
   */
  effort?: ViewEffort;
  /**
   * Lot P4d (D-068): the open conversation's queued messages, as typed, in order; absent when
   * none. Drawn under the conversation with Remove, Edit and Send now.
   */
  queue?: string[];
  /**
   * Lot P4d: the message in the composer was held because it is too long for the window: the
   * sentence with its figures (never a name or a text); absent when nothing is held.
   */
  held?: string;
  /**
   * Lot P8i: `true` when VS Code itself draws a `mermaid` block (its built-in Mermaid Markdown
   * Features), so the page offers **Open the Diagram**; absent: the block stays code.
   */
  diagrams?: true;
  /** Lot P4d: `false` when the setting `escapeStops` is off (absent: Escape stops the answer). */
  escapeStops?: false;
  /**
   * Lot P5b (D-073): the project's commands that run without a question in Auto, as the user put
   * them; absent when the list is empty or the window runs no command.
   */
  commandList?: string[];
  /**
   * Lot P7l (D-120): those of `commandList` marked Run After Each Edit (at most
   * `commands.MAX_HOOKS`), those paused for the conversation shown after three failures in a row,
   * and `true` when the user turned every hook of the project off in Manage > Hooks; absent: none.
   */
  hooks?: string[];
  hooksPaused?: string[];
  hooksOff?: true;
  /** Lot P5b: why the window runs no command (no shell integration); absent otherwise. */
  commandsNote?: string;
  /** Lot P5c: the files this conversation changed, while nothing runs; absent when none. */
  files?: ViewFileChanges[];
  /** Lot P7g (D-091): the window's commands that run in the background; absent when none. */
  background?: ViewBackground[];
  /**
   * Lot M2 (D-138): the open conversation's newest mission, drawn as a card under the answer of
   * `turn`; absent when the conversation has none.
   */
  mission?: ViewMission;
}

/** Lot M2 (D-138): the mission card. Every text is written by the extension. */
export interface ViewMission {
  /** The index of the answer the card is drawn under. */
  turn: number;
  /** The index of the user's message that asked for it: the card's clicks name it. */
  request: number;
  state: MissionState;
  /** The counts (`messages.describeMission`). */
  line: string;
  /** What the mission waits for, or how it ended. */
  note: string;
  /** Start is offered (from three requirements, outside Plan, while nothing runs). */
  start?: true;
  /** Open as a Document is offered (an editor that opens documents, before Start). */
  edit?: true;
  requirements: ViewRequirement[];
  /** The sentences no requirement covers, each with Make It a Requirement while that may help. */
  uncovered?: { index: number; text: string; cover?: true }[];
  /**
   * Lot M3 (D-139): the engine's lines about the whole mission (its baseline, a regression, the
   * files changed outside it, no test command), one line each.
   */
  facts?: string[];
  /** Lot M4 (D-140): the completion gate's verdict in words, once the orchestrated work ended. */
  gate?: string;
}

/** Lot M2: one line of the mission card. */
export interface ViewRequirement {
  id: string;
  text: string;
  state: RequirementState;
  /** The state in words (the card never shows a state by its color alone). */
  stateText: string;
  optional?: true;
  /** The requirements to be done first, as ids. */
  after?: string[];
  note?: string;
  /** Defer is offered. */
  defer?: true;
  /** Lot M3 (D-139): the requirement's newest check in one line, shown without Details. */
  check?: string;
  /** Lot M4 (D-140): its step changed another requirement's files instead, in one line. */
  offTopic?: string;
  /** The details asked with Details (one requirement at a time). */
  shown?: { doneWhen: string[]; files: string[]; checks: string[] };
}

/** Lot P4a: an alias of the tested range, as the model menu shows it. */
export interface ViewRangeModel {
  id: string;
  profileGb: number;
  rank: number;
}

/** Lot P4a: the reasoning levels of the chosen model and the conversation's choice. */
export interface ViewEffort {
  /** From the least reasoning to the most, as the card gives them. */
  levels: string[];
  /** The level Auto gives (the administrator's), when the card says it. */
  default?: string;
  /** The level chosen; absent for Auto. */
  chosen?: string;
}

/** Lot P2g: the pill of the editor's context. */
export interface ViewEditorContext {
  kind: "file" | "selection";
  /** The file's own name. */
  name: string;
  from?: number;
  to?: number;
  /** The project's settings leave the file out: only its path will go. */
  pathOnly?: true;
}

/** Lot P3: a role as the picker shows it (the administrator's words, drawn as text only). */
export interface ViewRole {
  id: string;
  name: string;
  description: string;
  /** The model the role prefers, when the server lists it. */
  model?: string;
}

/** The bytes of images the webview draws, by key (Lot P2a), sent once per webview. */
export interface ImageData {
  key: string;
  mediaType: ImageMediaType;
  /** Base64. */
  data: string;
}

export type HostMessage =
  | {
      type: "labels";
      labels: Record<string, string>;
      maxChars: number;
      tooLong: string;
      /** Lot P2a: the largest image, so the webview refuses a larger paste before reading it. */
      maxImageBytes?: number;
    }
  | { type: "state"; state: ViewState }
  | { type: "answer"; index: number; turn: ViewTurn; phase: Phase }
  | { type: "images"; images: ImageData[] }
  /** Lot P5b: the end of the running command's output, for its card alone (no redraw). */
  | { type: "commandOutput"; ask: number; output: string }
  /** Lot P2f: the rows for a menu query; `complete` false: the search could not look at everything. */
  | { type: "mentionResults"; id: number; items: ViewMenuItem[]; complete: boolean }
  /**
   * Lot P2g: references to put in the composer at the caret, each followed by a space and never
   * twice (Alt+K, Add to Chat, a drop). `attachFiles` answers a drop: the webview attaches the
   * system's files it carried (as a paste does) because no reference stood for them.
   */
  | { type: "insert"; texts: string[]; attachFiles?: true }
  /** Lot P4d: Focus Input, the composer takes the focus. */
  | { type: "focus" }
  /**
   * Lot P8j (D-105): Go to the Last Answer, the heading of the conversation's last answer takes
   * the focus (the composer's when there is none yet).
   */
  | { type: "focusAnswer" }
  /** Lot P6b: where the dictation stands, and the text it gave, put at the caret, never sent. */
  | { type: "dictation"; dictation: ViewDictation }
  | { type: "dictated"; text: string }
  /** Lot P8n: the speaker's state. */
  | { type: "readAloud"; readAloud: ViewReadAloud }
  /**
   * Lot P4e (D-069): the tab strip, in order, the tab shown, and the conversations open in a tab
   * (History marks them). Posted by the tabs' coordinator, never by a session.
   */
  | { type: "tabs"; tabs: ViewTab[]; active: string; open: string[] };
