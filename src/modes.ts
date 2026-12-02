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
 * Why an edit must wait for the user's Accept, or `undefined` when it may be applied at once. The
 * first reason that applies, in the order of `EDIT_RISKS`.
 */
export function editRisk(facts: EditFacts): EditRisk | undefined {
  const segments = facts.display
    .split(/[\\/]/)
    .filter((part) => part !== "" && part !== ".")
    .map((part) => part.toLowerCase());
  const name = segments[segments.length - 1] ?? "";
  const folders = segments.slice(0, -1);
  if (isSecretName(name) || folders.some((folder) => SECRET_FOLDERS.has(folder))) {
    return "secret_file";
  }
  if (folders.includes(".git")) {
    return "repository_internals";
  }
  if (folders.includes(".vscode")) {
    return "editor_settings";
  }
  if (INSTRUCTION_FILES.has(name)) {
    return "instructions_file";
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
 * What the panel keeps in memory to undo an edit it applied: the replaced text and where it went,
 * and a digest of the whole file as the edit left it (never the file's text itself).
 */
export interface AppliedEdit {
  absolute: string;
  kind: "create" | "edit";
  start: number;
  /** The text the edit replaced, and the text it wrote in its place. */
  oldText: string;
  newText: string;
  /** The length and SHA-256 digest of the file's whole text after the edit. */
  afterLength: number;
  afterDigest: string;
}

export function digestOf(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/** The record of an edit just applied, from its plan. */
export function appliedEdit(plan: {
  absolute: string;
  kind: "create" | "edit";
  before: string;
  after: string;
  start: number;
  end: number;
  newText: string;
}): AppliedEdit {
  return {
    absolute: plan.absolute,
    kind: plan.kind,
    start: plan.start,
    oldText: plan.before.slice(plan.start, plan.end),
    newText: plan.newText,
    afterLength: plan.after.length,
    afterDigest: digestOf(plan.after),
  };
}

/** The characters an undo record holds, for the bound of what is kept in memory. */
export function appliedEditChars(edit: AppliedEdit): number {
  return edit.oldText.length + edit.newText.length + edit.absolute.length;
}

/** How to undo an edit: what to replace, or the file to remove, or why it cannot be undone. */
export type UndoPlan =
  | { ok: true; kind: "replace"; start: number; end: number; text: string }
  | { ok: true; kind: "delete" }
  | { ok: false; reason: "file_changed" };

/**
 * The undo of an edit against the file's text now (`undefined`: the file no longer exists). It is
 * possible only when the file is exactly as the edit left it.
 */
export function planUndo(edit: AppliedEdit, current: string | undefined): UndoPlan {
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
