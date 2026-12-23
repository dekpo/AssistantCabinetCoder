/**
 * The agent's modes (Lot P2t, D-052, D-054) and the safety check of an edit. Pure.
 *
 * The user chooses a mode in the composer for each message: `manual` (every edit waits for the
 * user's Accept, as since Lot P0b), `edit` (edits are applied at once), `plan` (the agent reads and
 * searches only, then presents a plan) and `auto` (actions pass the safety check; today the agent's
 * only actions are reads and edits, so it behaves as `edit`). In `edit` and `auto` an edit the
 * safety check finds risky still waits for the user's Accept, with its reason.
 *
 * The undo of an edit applied by the panel is planned here too: the text it replaced is put back
 * only when the file is exactly as the edit left it.
 */
import { createHash } from "node:crypto";

/** The modes, in the order of the menu and of Shift+Tab. */
export const MODES = ["manual", "edit", "plan", "auto"] as const;
export type Mode = (typeof MODES)[number];

/** The mode of a new conversation when no setting says otherwise. */
export const DEFAULT_MODE: Mode = "manual";

export function isMode(value: unknown): value is Mode {
  return typeof value === "string" && (MODES as readonly string[]).includes(value);
}

/** The next mode of the menu, after the last the first (Shift+Tab in the input). */
export function nextMode(mode: Mode): Mode {
  return MODES[(MODES.indexOf(mode) + 1) % MODES.length] ?? DEFAULT_MODE;
}

/** Whether an edit that passes the safety check is applied without asking. */
export function appliesAtOnce(mode: Mode): boolean {
  return mode === "edit" || mode === "auto";
}

/** Why an edit waits for the user's Accept in a mode that applies edits at once. */
export const EDIT_RISKS = [
  "secret_file",
  "repository_internals",
  "editor_settings",
  "instructions_file",
  "runs_later",
  "empties_file",
  "large_deletion",
  "not_read",
] as const;
export type EditRisk = (typeof EDIT_RISKS)[number];

/** An edit that removes more lines than this (lines replaced minus lines written) is risky. */
export const MAX_REMOVED_LINES = 50;

/** What the safety check needs to know about an edit. */
export interface EditFacts {
  /** The path relative to its workspace folder, as the panel shows it. */
  display: string;
  kind: "create" | "edit";
  /** The file's whole text before and after the edit. */
  before: string;
  after: string;
  /** Where the replaced text starts and ends in `before`. */
  start: number;
  end: number;
  newText: string;
  /** Whether the agent read this file with `read_file` earlier in the conversation. */
  read: boolean;
}

/** Folders whose files hold keys or tokens. */
const SECRET_FOLDERS = new Set([".ssh", ".aws", ".gnupg", ".azure", ".kube"]);
/** File names that hold keys, tokens or passwords. */
const SECRET_NAMES = new Set([
  ".npmrc",
  ".pypirc",
  ".netrc",
  ".htpasswd",
  ".git-credentials",
  "id_rsa",
  "id_dsa",
  "id_ecdsa",
  "id_ed25519",
]);
/** Extensions of keys and certificates. */
const SECRET_EXTENSIONS = new Set([
  ".pem",
  ".key",
  ".p8",
  ".p12",
  ".pfx",
  ".crt",
  ".cer",
  ".der",
  ".jks",
  ".keystore",
  ".ppk",
  ".gpg",
]);
/** A name that says it holds secrets or credentials (`secrets.json`, `client_secret.json`). */
const SECRET_WORD = /(^|[._-])(secrets?|credentials?)([._-]|$)/;
/** The agent's own instruction files (the project memory of Lot P2d, wherever they stand). */
const INSTRUCTION_FILES = new Set(["agents.md", "claude.md"]);

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot <= 0 ? "" : name.slice(dot);
}

function isSecretName(name: string): boolean {
  return (
    name === ".env" ||
    name.startsWith(".env.") ||
    SECRET_NAMES.has(name) ||
    SECRET_EXTENSIONS.has(extensionOf(name)) ||
    /^id_(rsa|dsa|ecdsa|ed25519)\b/.test(name) ||
    SECRET_WORD.test(name)
  );
}

function lineBreaks(text: string): number {
  let count = 0;
  for (let index = text.indexOf("\n"); index >= 0; index = text.indexOf("\n", index + 1)) {
    count += 1;
  }
  return count;
}

/**
 * Lot P7f (D-093): the risks a path carries by itself, whatever is done to the file: a file that
 * may hold secrets, the repository's internals, the editor's settings, the agent's instruction
 * files. `undefined`: none.
 */
export function pathRisk(display: string): EditRisk | undefined {
  const segments = display
    .split(/[\\/]/)
    .filter((part) => part !== "" && part !== ".")
    .map((part) => part.toLowerCase());
  const name = segments[segments.length - 1] ?? "";
  const folders = segments.slice(0, -1);
  if (isSecretName(name) || folders.some((folder) => SECRET_FOLDERS.has(folder))) {
    return "secret_file";
  }
  // Lot P4b (finding F3 of `docs/SECURITY.md`): a file named `.git` can point to another folder
  // as the repository, whose settings would then start a program at the editor's next `git status`.
  if (folders.includes(".git") || name === ".git") {
    return "repository_internals";
  }
  if (folders.includes(".vscode")) {
    return "editor_settings";
  }
  if (INSTRUCTION_FILES.has(name) || steersAgent(segments)) {
    return "instructions_file";
  }
  if (runsLater(segments)) {
    return "runs_later";
  }
  return undefined;
}

/**
 * Lot P4b (finding F4): the project's files that steer the agent or the panel: its skills, its `/`
 * commands, the agents' folders and a proposing `mcp.json` at the folder's root.
 */
function steersAgent(segments: readonly string[]): boolean {
  const [first, second] = segments;
  return (
    first === ".agents" ||
    first === ".claude" ||
    (segments.length === 1 && first === "mcp.json") ||
    (first === ".github" &&
      second !== undefined &&
      /^(copilot-instructions\.md|prompts|agents|instructions)$/.test(second))
  );
}

/**
 * Lot P4b (finding F4): files another program runs later by itself: a pipeline, git's hooks, the
 * shell's folder settings, a workspace file's tasks and settings, a development container.
 */
function runsLater(segments: readonly string[]): boolean {
  const [first, second] = segments;
  const name = segments[segments.length - 1] ?? "";
  return (
    (first === ".github" && second === "workflows") ||
    first === ".husky" ||
    first === ".githooks" ||
    first === ".devcontainer" ||
    name === ".envrc" ||
    name === ".devcontainer.json" ||
    name === ".gitlab-ci.yml" ||
    name.endsWith(".code-workspace")
  );
}

/**
 * Why an edit must wait for the user's Accept, or `undefined` when it may be applied at once. The
 * first reason that applies, in the order of `EDIT_RISKS`.
 */
export function editRisk(facts: EditFacts): EditRisk | undefined {
  const risk = pathRisk(facts.display);
  if (risk !== undefined) {
    return risk;
  }
  if (facts.kind === "create") {
    return undefined;
  }
  if (facts.before.trim() !== "" && facts.after.trim() === "") {
    return "empties_file";
  }
  const removed =
    lineBreaks(facts.before.slice(facts.start, facts.end)) - lineBreaks(facts.newText);
  if (removed > MAX_REMOVED_LINES) {
    return "large_deletion";
  }
  return facts.read ? undefined : "not_read";
}

/**
 * What the panel keeps to undo an edit it applied: the replaced text and where it went, and a
 * digest of the whole file as the edit left it and as it was before (never the file's text itself).
 * Lot P2k: it is also saved with the conversation (a checkpoint, `SavedEdit`), so it survives a
 * reload.
 */
export interface AppliedEdit {
  absolute: string;
  /** Lot P2k: the path relative to its workspace folder, as the panel shows it. */
  display?: string;
  /**
   * Lot P7f (D-093): `delete`, a file removed (`oldText` is its whole text, `newText` empty);
   * `move`, a file moved from `absolute` to `to` (both texts empty; the digests are those of its
   * text, unchanged by the move).
   */
  kind: AppliedKind;
  /** Lot P7f: where a moved file went, absolute, and as the panel shows it. */
  to?: string;
  toDisplay?: string;
  start: number;
  /** The text the edit replaced, and the text it wrote in its place. */
  oldText: string;
  newText: string;
  /** The length and SHA-256 digest of the file's whole text after the edit. */
  afterLength: number;
  afterDigest: string;
  /**
   * Lot P2k: the length and digest of the file's whole text before the edit, so that a file
   * already put back by other means (the editor's own Undo) is known to be as it was.
   */
  beforeLength?: number;
  beforeDigest?: string;
}

/** What an applied record did: Lot P2t's two kinds, then Lot P7f's two. */
export const APPLIED_KINDS = ["create", "edit", "delete", "move"] as const;
export type AppliedKind = (typeof APPLIED_KINDS)[number];

export function digestOf(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/**
 * Lot P7f (D-093): the record of a file the panel deleted: its whole text, to create it again. The
 * caller keeps it only within `MAX_CHECKPOINT_EDIT_CHARS` (`keepable`).
 */
export function deletedFile(facts: {
  absolute: string;
  display: string;
  text: string;
}): AppliedEdit {
  return {
    absolute: facts.absolute,
    display: facts.display,
    kind: "delete",
    start: 0,
    oldText: facts.text,
    newText: "",
    afterLength: 0,
    afterDigest: digestOf(""),
    beforeLength: facts.text.length,
    beforeDigest: digestOf(facts.text),
  };
}

/**
 * Lot P7f (D-093): the record of a file the panel moved: its two places, and the digest of its text
 * (read as UTF-8, whatever it holds), which a move does not change.
 */
export function movedFile(facts: {
  absolute: string;
  display: string;
  to: string;
  toDisplay: string;
  text: string;
}): AppliedEdit {
  const digest = digestOf(facts.text);
  return {
    absolute: facts.absolute,
    display: facts.display,
    kind: "move",
    to: facts.to,
    toDisplay: facts.toDisplay,
    start: 0,
    oldText: "",
    newText: "",
    afterLength: facts.text.length,
    afterDigest: digest,
    beforeLength: facts.text.length,
    beforeDigest: digest,
  };
}

/**
 * Lot P7f: the record of one file of a rename, as an edit: the span between the first and the last
 * character the rename changed, before and after (the common start and end left out).
 */
export function renamedFile(facts: {
  absolute: string;
  display: string;
  before: string;
  after: string;
}): AppliedEdit {
  const { before, after } = facts;
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) {
    start += 1;
  }
  let tail = 0;
  while (
    tail < before.length - start &&
    tail < after.length - start &&
    before[before.length - 1 - tail] === after[after.length - 1 - tail]
  ) {
    tail += 1;
  }
  return appliedEdit({
    absolute: facts.absolute,
    display: facts.display,
    kind: "edit",
    before,
    after,
    start,
    end: before.length - tail,
    newText: after.slice(start, after.length - tail),
  });
}

/** The record of an edit just applied, from its plan. */
export function appliedEdit(plan: {
  absolute: string;
  display?: string;
  kind: "create" | "edit";
  before: string;
  after: string;
  start: number;
  end: number;
  newText: string;
}): AppliedEdit {
  return {
    absolute: plan.absolute,
    ...(plan.display === undefined ? {} : { display: plan.display }),
    kind: plan.kind,
    start: plan.start,
    oldText: plan.before.slice(plan.start, plan.end),
    newText: plan.newText,
    afterLength: plan.after.length,
    afterDigest: digestOf(plan.after),
    beforeLength: plan.before.length,
    beforeDigest: digestOf(plan.before),
  };
}

/**
 * Lot P7l (D-120): an edit's record once a hook (a formatter) rewrote its file: the text after the
 * hook becomes the edit's "after", so that its Undo, or a rewind, takes back the edit and the
 * hook's change together. `afterEdit` is the file's text the edit left, read before the hook;
 * `undefined`: nothing to fold (a deletion or a move, or a file that was not as the edit left it).
 */
export function withHookChange(
  edit: AppliedEdit,
  afterEdit: string,
  afterHook: string,
): AppliedEdit | undefined {
  if (
    (edit.kind !== "create" && edit.kind !== "edit") ||
    !sameText(afterEdit, edit.afterLength, edit.afterDigest) ||
    afterHook === afterEdit
  ) {
    return undefined;
  }
  const display = edit.display ?? edit.absolute;
  if (edit.kind === "create") {
    return appliedEdit({
      absolute: edit.absolute,
      ...(edit.display === undefined ? {} : { display: edit.display }),
      kind: "create",
      before: "",
      after: afterHook,
      start: 0,
      end: 0,
      newText: afterHook,
    });
  }
  const before =
    afterEdit.slice(0, edit.start) +
    edit.oldText +
    afterEdit.slice(edit.start + edit.newText.length);
  if (edit.beforeDigest !== undefined && !sameText(before, edit.beforeLength, edit.beforeDigest)) {
    return undefined;
  }
  const folded = renamedFile({ absolute: edit.absolute, display, before, after: afterHook });
  return edit.display === undefined ? omitDisplay(folded) : folded;
}

function omitDisplay(edit: AppliedEdit): AppliedEdit {
  const copy = { ...edit };
  delete copy.display;
  return copy;
}

/** The characters an undo record holds, for the bound of what is kept in memory. */
export function appliedEditChars(edit: AppliedEdit): number {
  return edit.oldText.length + edit.newText.length + edit.absolute.length + (edit.to?.length ?? 0);
}

/** How to undo an edit: what to replace, or the file to remove, or why it cannot be undone. */
export type UndoPlan =
  | { ok: true; kind: "replace"; start: number; end: number; text: string }
  | { ok: true; kind: "delete" }
  | { ok: false; reason: "file_changed" };

/**
 * Lot P7f (D-093): the undo of any record: an edit's (`UndoPlan`), or the deleted file to create
 * again with its text, or the moved file to move back.
 */
export type RecordUndoPlan =
  UndoPlan | { ok: true; kind: "recreate"; text: string } | { ok: true; kind: "move_back" };

function sameText(
  current: string,
  length: number | undefined,
  digest: string | undefined,
): boolean {
  return current.length === length && digest !== undefined && digestOf(current) === digest;
}

/**
 * Lot P7f (D-093): the undo of any record against its file now. A deleted file is created again
 * only when nothing is at its place (`current` undefined). A moved file is moved back only when its
 * text at the new place (`current`) is the one it had, and its old place is free (`placeFree`). An
 * edit or a creation: `planUndo`.
 */
export function planRecordUndo(
  edit: AppliedEdit,
  current: string | undefined,
  placeFree = true,
): RecordUndoPlan {
  if (edit.kind === "delete") {
    return current === undefined
      ? { ok: true, kind: "recreate", text: edit.oldText }
      : { ok: false, reason: "file_changed" };
  }
  if (edit.kind === "move") {
    return current !== undefined &&
      placeFree &&
      sameText(current, edit.afterLength, edit.afterDigest)
      ? { ok: true, kind: "move_back" }
      : { ok: false, reason: "file_changed" };
  }
  return planUndo(edit, current);
}

/**
 * The undo of an edit against the file's text now (`undefined`: the file no longer exists). It is
 * possible only when the file is exactly as the edit left it. Lot P7f: a deleted or moved file is
 * never undone here (`planRecordUndo` is).
 */
export function planUndo(edit: AppliedEdit, current: string | undefined): UndoPlan {
  if (edit.kind === "delete" || edit.kind === "move") {
    return { ok: false, reason: "file_changed" };
  }
  if (
    current === undefined ||
    current.length !== edit.afterLength ||
    digestOf(current) !== edit.afterDigest
  ) {
    return { ok: false, reason: "file_changed" };
  }
  if (edit.kind === "create") {
    return { ok: true, kind: "delete" };
  }
  return {
    ok: true,
    kind: "replace",
    start: edit.start,
    end: edit.start + edit.newText.length,
    text: edit.oldText,
  };
}

/**
 * Lot P2k (D-058): whether a file is already as it was before an edit (`undefined`: the file does
 * not exist), for instance after the editor's own Undo: then there is nothing left to put back.
 * Unknown for a record saved before the digest of the file before the edit was kept.
 *
 * Lot P7f: a deleted file is as before when its text is back at its place; a moved file, when its
 * text is back at its old place (`current`) and its new place is free (`movedPlaceFree`).
 */
export function isAsBefore(
  edit: AppliedEdit,
  current: string | undefined,
  movedPlaceFree = false,
): boolean {
  if (edit.kind === "create") {
    return current === undefined;
  }
  if (edit.kind === "move" && !movedPlaceFree) {
    return false;
  }
  return current !== undefined && sameText(current, edit.beforeLength, edit.beforeDigest);
}

/**
 * Lot P2k (D-058): a checkpoint, the record of one edit the panel applied, saved with its
 * conversation: the edit's undo record and the place of its call (the answer's turn, its step and
 * the call in the step, as `session.undoKey` names them).
 */
export interface SavedEdit extends AppliedEdit {
  turn: number;
  round: number;
  call: number;
  /**
   * Lot P7f (D-093): the file's place among the records of one call (a rename changes several
   * files, each its own record). Absent: the call's only record.
   */
  part?: number;
}

/**
 * Lot P2k: the bounds of what is kept, as the reference keeps its checkpoints: the edits of the
 * newest 100 messages that changed files, at most a million characters for one edit (its replaced
 * and written texts; a larger one is not kept, and a rewind says it could not put it back), at most
 * twenty million for a conversation (the oldest messages' edits go first). The store removes the
 * whole record of a conversation 30 days after it was last saved (`CHECKPOINT_DAYS`).
 */
export const CHECKPOINT_MESSAGES = 100;
export const MAX_CHECKPOINT_EDIT_CHARS = 1_000_000;
export const MAX_CHECKPOINT_CHARS = 20_000_000;
export const CHECKPOINT_DAYS = 30;

/** Whether an edit's record is small enough to be kept. */
export function keepable(edit: AppliedEdit): boolean {
  return appliedEditChars(edit) <= MAX_CHECKPOINT_EDIT_CHARS;
}

/** The order edits were applied in: by answer, then step, then call. */
function compareEdits(a: SavedEdit, b: SavedEdit): number {
  return a.turn - b.turn || a.round - b.round || a.call - b.call || (a.part ?? 0) - (b.part ?? 0);
}

/**
 * The edits a conversation keeps, within the bounds above, in the order they were applied: an edit
 * too large is dropped, then the oldest messages' edits beyond the newest `CHECKPOINT_MESSAGES`
 * messages or beyond `MAX_CHECKPOINT_CHARS`.
 */
export function boundCheckpoints(edits: readonly SavedEdit[]): SavedEdit[] {
  const kept = edits.filter(keepable).sort(compareEdits);
  const turns = [...new Set(kept.map((edit) => edit.turn))];
  let total = kept.reduce((sum, edit) => sum + appliedEditChars(edit), 0);
  let dropTurns = Math.max(0, turns.length - CHECKPOINT_MESSAGES);
  const dropped = new Set<number>();
  for (const turn of turns) {
    if (dropTurns <= 0 && total <= MAX_CHECKPOINT_CHARS) {
      break;
    }
    dropped.add(turn);
    dropTurns -= 1;
    for (const edit of kept) {
      if (edit.turn === turn) {
        total -= appliedEditChars(edit);
      }
    }
  }
  return kept.filter((edit) => !dropped.has(edit.turn));
}

/**
 * The edits made after the user's message at `message` (the turns of its answer and the later
 * ones), newest first: the order a rewind puts them back in, so that each finds its file exactly
 * as it left it.
 */
export function rewindOrder(edits: readonly SavedEdit[], message: number): SavedEdit[] {
  return edits.filter((edit) => edit.turn > message).sort((a, b) => compareEdits(b, a));
}

/**
 * Lot P2k: the actions on a user's message (the menu at its right), in the menu's order: the
 * reference extension's three, then the reference terminal's **Restore conversation**, **Restore
 * code and conversation** and **Summarize up to here**.
 */
export const CHECKPOINT_ACTIONS = [
  "fork",
  "rewind",
  "fork_rewind",
  "restore",
  "restore_rewind",
  "summarize",
] as const;
export type CheckpointAction = (typeof CHECKPOINT_ACTIONS)[number];

export function isCheckpointAction(value: unknown): value is CheckpointAction {
  return typeof value === "string" && (CHECKPOINT_ACTIONS as readonly string[]).includes(value);
}

/** The actions that put the code back, offered only when the code changed after the message. */
export const CODE_ACTIONS: ReadonlySet<CheckpointAction> = new Set([
  "rewind",
  "fork_rewind",
  "restore_rewind",
]);
