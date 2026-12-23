/**
 * The files the `@` menu offers (Lot P2f, D-062). The reference assistant's extension asks the
 * editor for them (`workspace.findFiles` with a glob built from the query, at most 100, the same
 * fixed exclusions, the editor's exclude settings and the project's `.gitignore`), derives the
 * folders from the paths found and sorts the whole by path. This module is that way without the
 * editor: the search itself is a `FileSource` the adapter gives (`extension`), and a second source
 * over the tools' own walk serves the tests and the bench, which have no editor.
 *
 * Plain Node, read only: nothing here writes. A path with a `#` is never offered (the `#` is the
 * line range's), and a path is never logged: the log carries counts only.
 */
import * as path from "node:path";
import { isIgnored, parseIgnoreFile, type IgnoreFile } from "./globs";
import { MENU_ITEMS, insertText, menuQuery, splitQuery } from "./mentions";
import type { ViewMenuItem } from "./protocol";
import {
  MAX_WALK_FILES,
  SKIPPED_FOLDERS,
  WALK_TIME_MS,
  WorkspaceError,
  resolvePath,
  walkFiles,
  type WorkspaceFs,
} from "./workspace";

/** The names the menu leaves out wherever they stand: the reference assistant's shipped list. */
export const MENU_EXCLUDED_NAMES: readonly string[] = [
  "node_modules",
  ".git",
  "dist",
  "build",
  ".next",
  ".nuxt",
  ".DS_Store",
  "Thumbs.db",
  ".env",
  "yarn-error.log",
];

/** Whether a file or folder name is left out by the fixed list (`*.log`, `.env.*`, `npm-debug.log*`). */
export function isMenuExcludedName(name: string): boolean {
  return (
    MENU_EXCLUDED_NAMES.includes(name) ||
    name.endsWith(".log") ||
    name.startsWith(".env.") ||
    name.startsWith("npm-debug.log")
  );
}

/** The fixed list as one glob for the editor's file search. */
export const MENU_EXCLUDE_GLOB =
  "{**/node_modules/**,**/.git/**,**/dist/**,**/build/**,**/.next/**,**/.nuxt/**,**/.DS_Store,**/Thumbs.db,**/*.log,**/.env,**/.env.*,**/yarn-error.log,**/npm-debug.log*}";

/** The query the source is asked: the glob, the exact filter and the text typed. */
export interface MenuSearch {
  query: string;
  glob: string;
  matches(candidate: string): boolean;
}

export interface SourceResult {
  /** Absolute paths of files, at most `limit`, in no particular order. */
  files: string[];
  /** False when the source could not look at every file (a time limit, a failure). */
  complete: boolean;
  /** How many files the source looked at, for the log. */
  indexed: number;
}

/** Where the menu's files come from: the editor's search in the extension, the tools' walk in tests. */
export interface FileSource {
  find(search: MenuSearch, limit: number): Promise<SourceResult>;
}

/**
 * One row of the menu: the file's or folder's own name, its folder relative to its workspace
 * folder (empty at the top), what a pick puts in the message (`insertText`), and the workspace
 * folder's name only when two folders hold the same relative path.
 */
export type MenuItem = ViewMenuItem;

export interface MenuRules {
  /** The files open in the editor, absolute, most recent first. */
  open: readonly string[];
  /**
   * Lot P2g (the owner's answer of 6 December 2026, closing D-062 deviation (c)): whether the
   * editor's `files.exclude` or `search.exclude` leaves out a path relative to its folder.
   */
  excluded?(relative: string): boolean;
}

export interface MenuResult {
  items: MenuItem[];
  complete: boolean;
  /** How many candidates the source looked at. */
  indexed: number;
}

/** A source over the tools' own walk: the project's `.gitignore` files honoured, no editor needed. */
export function walkSource(
  fs: WorkspaceFs,
  roots: readonly string[],
  clock: () => number = Date.now,
): FileSource {
  return {
    find: async (search, limit) => {
      const files: string[] = [];
      let complete = true;
      let indexed = 0;
      for (const root of roots) {
        let real: string;
        try {
          real = await fs.realpath(root);
        } catch {
          continue;
        }
        const walk = await walkFiles(fs, real, real, MAX_WALK_FILES, clock() + WALK_TIME_MS, clock);
        complete = complete && walk.complete;
        indexed += walk.files.length;
        for (const file of walk.files) {
          if (files.length < limit && search.matches(file.display)) {
            files.push(file.absolute);
          }
        }
      }
      return { files, complete, indexed };
    },
  };
}

/** How many more candidates the source is asked for than the menu shows, for the exclusions. */
export const FETCH_FACTOR = 4;

interface RootRules {
  root: string;
  ignores: IgnoreFile[];
}

async function ignoreRules(fs: WorkspaceFs, root: string): Promise<IgnoreFile[]> {
  const out: IgnoreFile[] = [];
  for (const file of [
    [path.join(root, ".git", "info", "exclude"), ""],
    [path.join(root, ".gitignore"), ""],
  ] as const) {
    try {
      const text = new TextDecoder().decode(await fs.readFile(file[0]));
      out.push(parseIgnoreFile(text, file[1]));
    } catch {
      // No such file, or unreadable: it excludes nothing.
    }
  }
  return out;
}

/**
 * Lot P2g: whether the `.gitignore` at the root of a workspace folder (or `.git/info/exclude`)
 * leaves out a path relative to that folder: the path itself, or a folder above it (the rules the
 * menu applies, D-062 (d)). Read only; a file that cannot be read excludes nothing.
 */
export async function isGitIgnored(
  fs: WorkspaceFs,
  root: string,
  relative: string,
): Promise<boolean> {
  const ignores = await ignoreRules(fs, await fs.realpath(root));
  if (ignores.length === 0) {
    return false;
  }
  const parts = relative.split("/").filter((part) => part !== "");
  for (let depth = 1; depth < parts.length; depth += 1) {
    if (isIgnored(ignores, parts.slice(0, depth).join("/"), true)) {
      return true;
    }
  }
  return isIgnored(ignores, parts.join("/"), false);
}

/** The path of `candidate` below `root`, as the system compares names; `undefined` when outside. */
function below(root: string, candidate: string): string | undefined {
  const rel = path.relative(root, candidate);
  return rel === "" || rel === ".." || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)
    ? undefined
    : rel.split(path.sep).join("/");
}

/**
 * The rows of the menu for a query (D-062 (3)). With a `/` in the query that names a folder of the
 * project, that folder's entries (directory navigation); otherwise the source's files, the folders
 * derived from their paths, the whole sorted by path, the files open in the editor first. A source
 * that fails gives no rows and `complete: false`; the message can still be sent.
 */
export async function searchMenu(
  source: FileSource,
  fs: WorkspaceFs,
  roots: readonly string[],
  query: string,
  rules: MenuRules,
): Promise<MenuResult> {
  const real: string[] = [];
  // Lot P6a: the editor names its files under the folder as it was opened, which may differ from
  // the disk's own name of it (a link; on Windows, the case of the drive).
  const opened: string[] = [];
  for (const root of roots) {
    try {
      real.push(await fs.realpath(root));
      opened.push(root);
    } catch {
      // A folder that no longer exists offers nothing.
    }
  }
  if (real.length === 0) {
    return { items: [], complete: true, indexed: 0 };
  }
  const own = (absolute: string): { root: string; rel: string; index: number } | undefined => {
    let best: { root: string; rel: string; index: number } | undefined;
    for (const [index, root] of real.entries()) {
      const rel = below(root, absolute) ?? below(opened[index] as string, absolute);
      if (rel !== undefined && (best === undefined || root.length > best.root.length)) {
        best = { root, rel, index };
      }
    }
    return best;
  };
  const ruleSets: RootRules[] = [];
  for (const root of real) {
    ruleSets.push({ root, ignores: await ignoreRules(fs, root) });
  }
  const excluded = (index: number, rel: string, folder: boolean): boolean => {
    const parts = rel.split("/");
    if (parts.some((part) => isMenuExcludedName(part))) {
      return true;
    }
    if (rules.excluded?.(rel) === true) {
      return true;
    }
    // A path is ignored when a folder above it is (the walk prunes such a folder), or it is itself.
    const ignores = (ruleSets[index] as RootRules).ignores;
    for (let depth = 1; depth < parts.length; depth += 1) {
      if (isIgnored(ignores, parts.slice(0, depth).join("/"), true)) {
        return true;
      }
    }
    return isIgnored(ignores, rel, folder);
  };
  const rowOf = (index: number, rel: string, kind: "file" | "folder"): MenuItem | undefined => {
    if (rel === "" || rel.includes("#")) {
      return undefined;
    }
    const trimmed = rel.replace(/\/+$/, "");
    const slash = trimmed.lastIndexOf("/");
    const name = trimmed.slice(slash + 1);
    const dir = slash < 0 ? "" : trimmed.slice(0, slash);
    const shown = kind === "folder" ? `${trimmed}/` : trimmed;
    const target = index === 0 ? shown : path.join(real[index] as string, shown);
    return { kind, name, dir, insert: insertText(target, kind) };
  };
  const finish = (items: MenuItem[]): MenuItem[] => {
    // Two workspace folders that hold the same relative path: the folder's name leads.
    if (real.length > 1) {
      const counts = new Map<string, number>();
      for (const item of items) {
        const key = `${item.dir}/${item.name}`;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      for (const item of items) {
        if ((counts.get(`${item.dir}/${item.name}`) ?? 0) > 1) {
          const index = real.findIndex((root) => item.insert.includes(root));
          item.folder = path.basename(real[index < 0 ? 0 : index] as string);
        }
      }
    }
    return items.slice(0, MENU_ITEMS);
  };

  const { folder, name } = splitQuery(query);
  if (query === "" || folder !== "" || query.endsWith("/")) {
    // Directory navigation: the entries of a folder of the project.
    const entries: MenuItem[] = [];
    let found = false;
    for (const [index, root] of real.entries()) {
      let target: string;
      try {
        target = (await resolvePath(fs, [root], folder === "" ? "." : folder)).absolute;
        if ((await fs.stat(target)).kind !== "folder") {
          continue;
        }
      } catch (error) {
        if (error instanceof WorkspaceError) {
          continue;
        }
        throw error;
      }
      found = true;
      const place = own(target);
      const base = place === undefined ? "" : place.rel === "" ? "" : `${place.rel}/`;
      const lower = name.toLowerCase();
      let listed;
      try {
        listed = await fs.readDir(target);
      } catch {
        continue;
      }
      for (const entry of listed) {
        if (
          entry.kind === "other" ||
          (entry.kind === "folder" && SKIPPED_FOLDERS.includes(entry.name))
        ) {
          continue;
        }
        if (!entry.name.toLowerCase().includes(lower) || isMenuExcludedName(entry.name)) {
          continue;
        }
        const rel = `${base}${entry.name}`;
        if (excluded(index, rel, entry.kind === "folder")) {
          continue;
        }
        const row = rowOf(index, rel, entry.kind === "folder" ? "folder" : "file");
        if (row !== undefined) {
          entries.push(row);
        }
      }
    }
    if (found) {
      entries.sort(
        (a, b) =>
          Number(b.kind === "folder") - Number(a.kind === "folder") ||
          `${a.dir}/${a.name}`.localeCompare(`${b.dir}/${b.name}`),
      );
      if (query === "" && rules.open.length > 0) {
        const open = openRows(rules.open, own, excluded, rowOf);
        return { items: finish([...open, ...entries]), complete: true, indexed: entries.length };
      }
      return { items: finish(entries), complete: true, indexed: entries.length };
    }
  }

  const search: MenuSearch = { query, ...menuQuery(query) };
  let result: SourceResult;
  try {
    result = await source.find(search, MENU_ITEMS * FETCH_FACTOR);
  } catch {
    return { items: [], complete: false, indexed: 0 };
  }
  const files = new Map<string, MenuItem>();
  const folders = new Map<string, MenuItem>();
  for (const absolute of result.files) {
    const place = own(absolute);
    if (
      place === undefined ||
      !search.matches(place.rel) ||
      excluded(place.index, place.rel, false)
    ) {
      continue;
    }
    const row = rowOf(place.index, place.rel, "file");
    if (row === undefined) {
      continue;
    }
    files.set(`${place.index}:${place.rel}`, row);
    const parts = place.rel.split("/");
    for (let depth = 1; depth < parts.length; depth += 1) {
      const rel = parts.slice(0, depth).join("/");
      if (!search.matches(`${rel}/`) || folders.has(`${place.index}:${rel}`)) {
        continue;
      }
      const folderRow = rowOf(place.index, rel, "folder");
      if (folderRow !== undefined) {
        folders.set(`${place.index}:${rel}`, folderRow);
      }
    }
  }
  const openFirst = new Set<string>();
  const open = openRows(rules.open, own, excluded, rowOf).filter((row) => {
    const hit = [...files.entries()].find(([, value]) => value.insert === row.insert);
    if (hit !== undefined) {
      openFirst.add(hit[0]);
      return true;
    }
    return false;
  });
  const rest = [...files.entries(), ...folders.entries()]
    .filter(([key]) => !openFirst.has(key))
    .map(([, row]) => row)
    .sort((a, b) => `${a.dir}/${a.name}`.localeCompare(`${b.dir}/${b.name}`));
  return {
    items: finish([...open, ...rest]),
    complete: result.complete,
    indexed: result.indexed,
  };
}

/** The rows of the files open in the editor that the exclusions leave in. */
function openRows(
  open: readonly string[],
  own: (absolute: string) => { rel: string; index: number } | undefined,
  excluded: (index: number, rel: string, folder: boolean) => boolean,
  rowOf: (index: number, rel: string, kind: "file" | "folder") => MenuItem | undefined,
): MenuItem[] {
  const rows: MenuItem[] = [];
  for (const absolute of open) {
    const place = own(absolute);
    if (place === undefined || excluded(place.index, place.rel, false)) {
      continue;
    }
    const row = rowOf(place.index, place.rel, "file");
    if (row !== undefined && !rows.some((each) => each.insert === row.insert)) {
      rows.push(row);
    }
  }
  return rows;
}
