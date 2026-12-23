/**
 * Path patterns (Lot P2c): the globs of `find_files` and `search_text`'s `file_pattern`, and the
 * rules of `.gitignore` files, which VS Code's own file search does not read. Both are translated
 * into the linear-time patterns of `patterns`, so no pattern a model writes or a project holds can
 * freeze the editor. Paths are relative and use forward slashes. Pure: no editor, no file system.
 */
import { compileRegex, escapeRegex, type SafePattern } from "./patterns";

/** The longest glob a tool accepts. */
export const MAX_GLOB_CHARS = 200;

/**
 * The regular expression of a glob's text, unanchored: `*` and `?` stay inside one folder, `**`
 * as a whole part of the path crosses folders, `[...]` is a class (`[!...]` negated), `{a,b}`
 * offers alternatives when `braces`, and a backslash makes the next character plain.
 */
function translate(glob: string, braces: boolean): string {
  let out = "";
  let index = 0;
  while (index < glob.length) {
    const char = glob[index] as string;
    if (char === "*") {
      const double = glob[index + 1] === "*";
      const startsPart = index === 0 || glob[index - 1] === "/";
      const endsPart = index + 2 >= glob.length || glob[index + 2] === "/";
      if (double && startsPart && endsPart) {
        if (index + 2 >= glob.length) {
          // A final `**`: everything below.
          out += ".*";
          index += 2;
        } else {
          // `**/`: any number of folders, none included.
          out += "(?:[^/]*/)*";
          index += 3;
        }
        continue;
      }
      out += "[^/]*";
      index += double ? 2 : 1;
      continue;
    }
    if (char === "?") {
      out += "[^/]";
      index += 1;
      continue;
    }
    if (char === "\\" && index + 1 < glob.length) {
      out += escapeRegex(glob[index + 1] as string);
      index += 2;
      continue;
    }
    if (char === "[") {
      const close = classEnd(glob, index);
      if (close > 0) {
        let body = glob.slice(index + 1, close);
        let negated = false;
        if (body.startsWith("!") || body.startsWith("^")) {
          negated = true;
          body = body.slice(1);
        }
        const members = body.replace(/[\\\]^[]/g, (member) => `\\${member}`);
        out += negated ? `[^/${members}]` : `[${members}]`;
        index = close + 1;
        continue;
      }
    }
    if (char === "{" && braces) {
      const close = braceEnd(glob, index);
      const options = close > 0 ? splitTopLevel(glob.slice(index + 1, close)) : [];
      if (options.length > 1) {
        out += `(?:${options.map((option) => translate(option, true)).join("|")})`;
        index = close + 1;
        continue;
      }
    }
    out += escapeRegex(char);
    index += 1;
  }
  return out;
}

/** Where the class that starts at `open` ends, or -1 when it does not end. */
function classEnd(glob: string, open: number): number {
  let index = open + 1;
  if (glob[index] === "!" || glob[index] === "^") {
    index += 1;
  }
  if (glob[index] === "]") {
    index += 1; // a `]` first is a member
  }
  const close = glob.indexOf("]", index);
  return close > open + 1 && !glob.slice(open + 1, close).includes("/") ? close : -1;
}

/** Where the brace group that starts at `open` ends, or -1. */
function braceEnd(glob: string, open: number): number {
  let depth = 0;
  for (let index = open; index < glob.length; index += 1) {
    const char = glob[index];
    if (char === "\\") {
      index += 1;
    } else if (char === "{") {
      depth += 1;
    } else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        return index;
      }
    }
  }
  return -1;
}

/** The comma-separated parts of a brace group's body, nested groups kept whole. */
function splitTopLevel(body: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < body.length; index += 1) {
    const char = body[index];
    if (char === "\\") {
      index += 1;
    } else if (char === "{") {
      depth += 1;
    } else if (char === "}") {
      depth -= 1;
    } else if (char === "," && depth === 0) {
      parts.push(body.slice(start, index));
      start = index + 1;
    }
  }
  parts.push(body.slice(start));
  return parts;
}

/**
 * A glob's text as a model may write it: spaces, a leading `./` or `/` removed, and a backslash
 * before a name's character read as a Windows folder separator (before `*`, `?`, a bracket or a
 * brace it still makes that character plain).
 */
function normalised(glob: string): string {
  return glob
    .trim()
    .replace(/\\(?=[A-Za-z0-9_.-])/g, "/")
    .replace(/^(\.\/)+/, "")
    .replace(/^\/+/, "");
}

/**
 * A glob of `find_files` against paths relative to the folder searched. A glob without a slash
 * matches a file's name in every folder (`*.ts`, `README*`); one with a slash matches the whole
 * path (`src/**\/*.ts`). `undefined` for a glob the engine refuses.
 */
export function compileGlob(glob: string, ignoreCase: boolean): SafePattern | undefined {
  const text = normalised(glob);
  if (text === "" || text.length > MAX_GLOB_CHARS) {
    return undefined;
  }
  const body = translate(text, true);
  const source = text.includes("/") ? `^${body}$` : `^(?:[^/]*/)*${body}$`;
  const compiled = compileRegex(source, ignoreCase);
  return compiled.ok ? compiled.pattern : undefined;
}

/** One rule of a `.gitignore` file. */
interface IgnoreRule {
  pattern: SafePattern;
  /** A rule that starts with `!` brings back what an earlier rule left out. */
  negated: boolean;
  /** A rule that ends with `/` applies to folders only. */
  folderOnly: boolean;
}

/** The rules of one `.gitignore` file, for paths relative to the folder that holds it. */
export interface IgnoreFile {
  /** The folder of the file, relative to the walk's top (`""` for the top itself). */
  base: string;
  rules: IgnoreRule[];
}

/** The most rules read from one ignore file; a larger file is read up to this. */
export const MAX_IGNORE_RULES = 2000;

/**
 * The rules of a `.gitignore` file's text (git's syntax): blank lines and `#` comments skipped,
 * trailing spaces dropped unless escaped, `!` negates, a final `/` means folders only, a slash
 * elsewhere anchors the rule to the file's folder, otherwise it matches a name at any depth.
 * A rule the engine refuses is dropped.
 */
export function parseIgnoreFile(text: string, base: string): IgnoreFile {
  const rules: IgnoreRule[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    if (rules.length >= MAX_IGNORE_RULES) {
      break;
    }
    let line = rawLine.replace(/(?<!\\)\s+$/, "");
    if (line === "" || line.startsWith("#")) {
      continue;
    }
    let negated = false;
    if (line.startsWith("!")) {
      negated = true;
      line = line.slice(1);
    } else if (line.startsWith("\\!") || line.startsWith("\\#")) {
      line = line.slice(1);
    }
    const folderOnly = line.endsWith("/");
    line = line.replace(/\/+$/, "");
    if (line === "" || line.length > MAX_GLOB_CHARS) {
      continue;
    }
    const anchored = line.includes("/");
    line = line.replace(/^\/+/, "");
    const body = translate(line, false);
    const source = anchored ? `^${body}$` : `^(?:[^/]*/)*${body}$`;
    const compiled = compileRegex(source, false);
    if (compiled.ok) {
      rules.push({ pattern: compiled.pattern, negated, folderOnly });
    }
  }
  return { base, rules };
}

/**
 * Whether a path is ignored by the ignore files that apply to it, given from the top folder down
 * (a deeper file is given later and wins, and within one file the last matching rule wins). The
 * path is relative to the walk's top; each file sees it relative to its own folder.
 */
export function isIgnored(
  files: readonly IgnoreFile[],
  relative: string,
  folder: boolean,
): boolean {
  let ignored = false;
  for (const file of files) {
    let inner: string;
    if (file.base === "") {
      inner = relative;
    } else if (relative.startsWith(`${file.base}/`)) {
      inner = relative.slice(file.base.length + 1);
    } else {
      continue;
    }
    for (const rule of file.rules) {
      if ((!rule.folderOnly || folder) && rule.negated === ignored && rule.pattern.test(inner)) {
        ignored = !rule.negated;
      }
    }
  }
  return ignored;
}
