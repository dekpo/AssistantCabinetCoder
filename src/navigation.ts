/**
 * Finding one's way in a large project (Lot P2c): the outline of a file (`outline`) and where a
 * name is defined and used (`find_symbol`). Each first asks the editor's language services (the
 * adapter `extension` gives them as `LanguageService`, through the stable commands of the
 * editor's symbol, definition and reference providers) and falls back to plain text rules when no
 * language extension answers, answers nothing, or takes too long. The result says which.
 *
 * Pure apart from the file system it is given: no editor here. It returns data; the text the model
 * reads is written in `tools`.
 */
import * as path from "node:path";
import {
  MAX_SEARCH_FILES,
  SEARCH_TIME_MS,
  SKIPPED_FOLDERS,
  WorkspaceError,
  isDesktopDocument,
  readWorkspaceText,
  resolvePath,
  splitLines,
  walkFiles,
  type WorkspaceFs,
} from "./workspace";

/** A symbol of a file as a language service gives it; lines and characters from 0, as the editor counts. */
export interface ServiceSymbol {
  name: string;
  /** The editor's symbol kind (a number, see `SYMBOL_KINDS`). */
  kind: number;
  startLine: number;
  endLine: number;
  children: ServiceSymbol[];
}

/** A place in a file, from a language service (from 0). */
export interface ServiceLocation {
  absolute: string;
  line: number;
  character: number;
  endLine: number;
}

/** A symbol of the workspace found by name, from a language service. */
export interface ServiceSymbolMatch extends ServiceLocation {
  name: string;
  kind: number;
  container?: string;
}

/** What the editor's language services can tell (the adapter `extension`). */
export interface LanguageService {
  documentSymbols(absolute: string): Promise<ServiceSymbol[] | undefined>;
  workspaceSymbols(query: string): Promise<ServiceSymbolMatch[] | undefined>;
  references(
    absolute: string,
    line: number,
    character: number,
  ): Promise<ServiceLocation[] | undefined>;
}

/** How long a language service may take before the plain text rules answer instead. */
export const LANGUAGE_TIMEOUT_MS = 10_000;
/** The most definitions and references `find_symbol` returns. */
export const MAX_DEFINITIONS = 20;
export const MAX_REFERENCES = 50;
/** The longest name `find_symbol` accepts. */
export const MAX_SYMBOL_CHARS = 200;

/**
 * Where an answer came from: a language service, or the plain text rules; since Lot P2e, the
 * desktop application's analysis of a document (`read_file` and `outline` on a PDF or workbook).
 */
export type Source = "language" | "text" | "desktop";

/** The editor's symbol kinds, by number (`vscode.SymbolKind`, stable since VS Code 1.0). */
export const SYMBOL_KINDS: readonly string[] = [
  "file",
  "module",
  "namespace",
  "package",
  "class",
  "method",
  "property",
  "field",
  "constructor",
  "enum",
  "interface",
  "function",
  "variable",
  "constant",
  "string",
  "number",
  "boolean",
  "array",
  "object",
  "key",
  "null",
  "enum member",
  "struct",
  "event",
  "operator",
  "type parameter",
];

/** The kinds whose children are local to a body, left out of an outline. */
const BODIES = new Set(["function", "method", "constructor"]);

function kindName(kind: number, markdown: boolean): string {
  const name = SYMBOL_KINDS[kind] ?? "symbol";
  return markdown && name === "string" ? "heading" : name;
}

/** Waits for a language service, at most `ms`; `undefined` on a failure or a timeout. */
export async function within<T>(
  work: () => Promise<T | undefined>,
  ms: number,
): Promise<{ value: T | undefined; timedOut: boolean }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<"timeout">((resolve) => {
    timer = setTimeout(() => resolve("timeout"), ms);
  });
  try {
    const value = await Promise.race([work().catch(() => undefined), timeout]);
    return value === "timeout"
      ? { value: undefined, timedOut: true }
      : { value: value as T | undefined, timedOut: false };
  } finally {
    clearTimeout(timer);
  }
}

/** One line of an outline; lines from 1. */
export interface OutlineEntry {
  name: string;
  kind: string;
  start: number;
  end: number;
  depth: number;
}

export interface Outline {
  display: string;
  totalLines: number;
  entries: OutlineEntry[];
  source: Source;
  /** The language service was asked but did not answer in time. */
  timedOut: boolean;
}

function isMarkdown(file: string): boolean {
  return [".md", ".markdown", ".mdx"].includes(path.extname(file).toLowerCase());
}

/** Prose rather than code: searched after the code for a name's uses. */
const PROSE_ENDINGS = new Set([".md", ".markdown", ".mdx", ".txt", ".rst", ".adoc", ".org"]);

function isProse(file: string): boolean {
  return PROSE_ENDINGS.has(path.extname(file).toLowerCase());
}

/** A language service's symbols as outline lines, without the locals of a function's body. */
export function flattenSymbols(
  symbols: readonly ServiceSymbol[],
  markdown: boolean,
): OutlineEntry[] {
  const out: OutlineEntry[] = [];
  const visit = (list: readonly ServiceSymbol[], depth: number): void => {
    const sorted = [...list].sort((a, b) => a.startLine - b.startLine);
    for (const symbol of sorted) {
      const kind = kindName(symbol.kind, markdown);
      out.push({
        name: symbol.name,
        kind,
        start: symbol.startLine + 1,
        end: Math.max(symbol.startLine, symbol.endLine) + 1,
        depth,
      });
      if (!BODIES.has(kind)) {
        visit(symbol.children, depth + 1);
      }
    }
  };
  visit(symbols, 0);
  return out;
}

/** The longest line the plain text rules look at. */
const RULE_LINE_CHARS = 300;
const IDENT = "[A-Za-z_$][\\w$]*";

interface TextRule {
  /** The kind, or the number of the group that names it. */
  kind: string | number;
  /** The number of the group that holds the name. */
  name: number;
  pattern: RegExp;
  /** Only on an indented line (a method inside a class). */
  indented?: boolean;
}

/**
 * The plain text rules: lines that start a definition in the common languages (Python, JavaScript,
 * TypeScript, Rust, Go, Java, C#, Kotlin, Swift, PHP, Ruby). They are ours, short and anchored,
 * and run on at most `RULE_LINE_CHARS` characters of a line.
 */
const TEXT_RULES: readonly TextRule[] = [
  { kind: "function", name: 1, pattern: /^(?:async\s+)?def\s+([A-Za-z_][\w]*[?!]?)/ },
  {
    kind: "class",
    name: 1,
    pattern: new RegExp(
      `^(?:export\\s+)?(?:default\\s+)?(?:(?:abstract|data|sealed|open|final|public|private|protected|internal|static|partial|inner)\\s+)*class\\s+(${IDENT})`,
    ),
  },
  {
    kind: "function",
    name: 1,
    pattern: new RegExp(
      `^(?:export\\s+)?(?:default\\s+)?(?:(?:public|private|protected|static|final|abstract)\\s+)*(?:async\\s+)?function\\s*\\*?\\s*(${IDENT})`,
    ),
  },
  {
    kind: "function",
    name: 1,
    pattern:
      /^(?:(?:public|private|internal|protected|override|open|suspend|inline|static|private\(set\))\s+)*(?:fun|func)\s+(?:\([^)]*\)\s*)?(?:<[^>]*>\s*)?(?:[A-Za-z_][\w]*\.)?([A-Za-z_][\w]*)/,
  },
  {
    kind: "function",
    name: 1,
    pattern:
      /^(?:pub(?:\([^)]*\))?\s+)?(?:default\s+)?(?:const\s+)?(?:async\s+)?(?:unsafe\s+)?(?:extern\s+"[^"]*"\s+)?fn\s+([A-Za-z_][\w]*)/,
  },
  {
    kind: 1,
    name: 2,
    pattern: /^(?:pub(?:\([^)]*\))?\s+)?(struct|enum|trait|union|mod)\s+([A-Za-z_][\w]*)/,
  },
  {
    kind: "impl",
    name: 1,
    pattern: /^(?:unsafe\s+)?impl\b(?:\s*<[^>]*>)?\s+([^{]+?)\s*(?:\{.*)?$/,
  },
  // Go's `type Name struct` before TypeScript's `type Name =`.
  { kind: 2, name: 1, pattern: /^type\s+([A-Za-z_][\w]*)\s+(struct|interface)\b/ },
  {
    kind: 1,
    name: 2,
    pattern: new RegExp(
      `^(?:export\\s+)?(?:declare\\s+)?(?:default\\s+)?(interface|type|enum|namespace)\\s+(${IDENT})`,
    ),
  },
  {
    kind: "function",
    name: 1,
    pattern: new RegExp(
      `^(?:export\\s+)?(?:const|let|var)\\s+(${IDENT})\\s*(?::[^=]{0,80})?=\\s*(?:async\\s+)?(?:function\\b|\\([^)]{0,200}\\)\\s*(?::[^=]{0,80})?=>|${IDENT}\\s*=>)`,
    ),
  },
  {
    kind: 1,
    name: 2,
    pattern:
      /^(?:(?:public|private|protected|internal|static|final|abstract|sealed|partial|open|data)\s+)*(interface|enum|record|struct|object|protocol|extension|module)\s+([A-Za-z_][\w]*)/,
  },
  {
    kind: "method",
    name: 1,
    indented: true,
    pattern: new RegExp(
      `^(?:(?:public|private|protected|internal|static|async|override|readonly|abstract|virtual|final|get|set)\\s+)*(?:[\\w<>\\[\\],.?]+\\s+)?(${IDENT})\\s*(?:<[^>]{0,80}>)?\\s*\\([^;]{0,200}\\)\\s*(?::\\s*[^={;]{1,80})?\\s*\\{\\s*$`,
    ),
  },
];

/** Words that look like a method in the rule above but start a statement. */
const STATEMENTS = new Set([
  "if",
  "for",
  "while",
  "switch",
  "catch",
  "return",
  "function",
  "else",
  "do",
  "try",
  "with",
  "match",
  "using",
  "lock",
  "foreach",
  "synchronized",
]);

const TYPES = new Set([
  "class",
  "struct",
  "impl",
  "trait",
  "interface",
  "enum",
  "object",
  "record",
]);

function indentOf(line: string): number {
  let width = 0;
  for (const char of line) {
    if (char === " ") {
      width += 1;
    } else if (char === "\t") {
      width += 4;
    } else {
      break;
    }
  }
  return width;
}

/** A line that holds only a comment (a Rust attribute `#[` and a shebang are code). */
function isComment(trimmed: string): boolean {
  return (
    trimmed.startsWith("//") ||
    trimmed.startsWith("/*") ||
    trimmed.startsWith("*") ||
    (trimmed.startsWith("#") && !trimmed.startsWith("#[") && !trimmed.startsWith("#!["))
  );
}

/** The definition a line starts, by the plain text rules, or `undefined`. */
export function definitionOn(line: string): { kind: string; name: string } | undefined {
  const trimmed = line.slice(0, RULE_LINE_CHARS).trim();
  if (trimmed === "" || isComment(trimmed)) {
    return undefined;
  }
  const indented = indentOf(line) > 0;
  for (const rule of TEXT_RULES) {
    if (rule.indented === true && !indented) {
      continue;
    }
    const match = rule.pattern.exec(trimmed);
    if (match === null) {
      continue;
    }
    const name = (match[rule.name] ?? "").trim();
    if (name === "" || (rule.kind === "method" && STATEMENTS.has(name))) {
      continue;
    }
    const kind = typeof rule.kind === "number" ? (match[rule.kind] ?? "symbol") : rule.kind;
    return { kind, name: name.replace(/\s+/g, " ") };
  }
  return undefined;
}

/** The headings of a Markdown text, outside fenced code. */
function markdownOutline(lines: readonly string[]): OutlineEntry[] {
  const entries: (OutlineEntry & { level: number })[] = [];
  let fence: string | undefined;
  lines.forEach((line, index) => {
    const fenceMark = /^\s{0,3}(```|~~~)/.exec(line);
    if (fenceMark !== null) {
      fence = fence === undefined ? fenceMark[1] : fence === fenceMark[1] ? undefined : fence;
      return;
    }
    const heading = fence === undefined ? /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line) : null;
    if (heading !== null) {
      entries.push({
        name: (heading[2] ?? "").slice(0, 120),
        kind: "heading",
        start: index + 1,
        end: lines.length,
        depth: 0,
        level: (heading[1] ?? "#").length,
      });
    }
  });
  const levels: number[] = [];
  entries.forEach((entry, index) => {
    for (let next = index + 1; next < entries.length; next += 1) {
      const other = entries[next] as (typeof entries)[number];
      if (other.level <= entry.level) {
        entry.end = other.start - 1;
        break;
      }
    }
    while (levels.length > 0 && (levels[levels.length - 1] as number) >= entry.level) {
      levels.pop();
    }
    entry.depth = levels.length;
    levels.push(entry.level);
  });
  return entries.map((entry) => ({
    name: entry.name,
    kind: entry.kind,
    start: entry.start,
    end: entry.end,
    depth: entry.depth,
  }));
}

/**
 * The outline of a text by the plain text rules: each definition with its lines and its depth,
 * judged by indentation. A definition ends before the next line of code at its own indentation or
 * less (a closing bracket at its indentation is its last line).
 */
export function textOutline(lines: readonly string[], file: string): OutlineEntry[] {
  if (isMarkdown(file)) {
    return markdownOutline(lines);
  }
  const entries: OutlineEntry[] = [];
  const open: { indent: number; entry: OutlineEntry }[] = [];
  let lastCode = 0;
  const close = (until: (indent: number) => boolean, end: number): void => {
    while (open.length > 0 && until((open[open.length - 1] as (typeof open)[number]).indent)) {
      const done = open.pop() as (typeof open)[number];
      done.entry.end = Math.max(done.entry.start, end);
    }
  };
  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (trimmed === "" || isComment(trimmed)) {
      return;
    }
    const indent = indentOf(line);
    const number = index + 1;
    const found = definitionOn(line);
    if (found !== undefined) {
      close((other) => other >= indent, lastCode);
      const parent = open[open.length - 1]?.entry;
      const kind =
        found.kind === "function" && parent !== undefined && TYPES.has(parent.kind)
          ? "method"
          : found.kind;
      const entry: OutlineEntry = {
        name: found.name,
        kind,
        start: number,
        end: lines.length,
        depth: open.length,
      };
      entries.push(entry);
      open.push({ indent, entry });
    } else if (/^([}\])]|end\b)/.test(trimmed)) {
      close((other) => other > indent, lastCode);
      close((other) => other === indent, number);
    } else {
      close((other) => other >= indent, lastCode);
    }
    lastCode = number;
  });
  close(() => true, lastCode);
  return entries;
}

/** The outline of a file: the language service's when it answers with symbols, else the text rules'. */
export async function outlineFile(
  fs: WorkspaceFs,
  roots: readonly string[],
  requested: string,
  language: LanguageService | undefined,
  timeoutMs: number = LANGUAGE_TIMEOUT_MS,
): Promise<Outline> {
  const target = await resolvePath(fs, roots, requested);
  if (isDesktopDocument(target.absolute)) {
    throw new WorkspaceError("desktop_document");
  }
  const { text } = await readWorkspaceText(fs, target.absolute);
  const lines = splitLines(text);
  const markdown = isMarkdown(target.absolute);
  let timedOut = false;
  if (language !== undefined) {
    const answer = await within(() => language.documentSymbols(target.absolute), timeoutMs);
    timedOut = answer.timedOut;
    if (answer.value !== undefined && answer.value.length > 0) {
      return {
        display: target.display,
        totalLines: lines.length,
        entries: flattenSymbols(answer.value, markdown),
        source: "language",
        timedOut: false,
      };
    }
  }
  return {
    display: target.display,
    totalLines: lines.length,
    entries: textOutline(lines, target.absolute),
    source: "text",
    timedOut,
  };
}

/** A definition found by `find_symbol`; lines from 1. */
export interface Definition {
  display: string;
  absolute: string;
  kind: string;
  name: string;
  container?: string;
  start: number;
  end: number;
  /** Where the name itself is (from 0), for asking its references. */
  nameLine: number;
  nameCharacter: number;
}

/** A line that uses a name; lines from 1. */
export interface Reference {
  display: string;
  line: number;
  text: string;
}

export interface SymbolReport {
  name: string;
  definitions: Definition[];
  definitionsSource: Source;
  /** More definitions exist than `MAX_DEFINITIONS`. */
  moreDefinitions: boolean;
  /** Present when the references were asked for. */
  references?: Reference[];
  referencesSource?: Source;
  moreReferences?: boolean;
  /** A language service was asked but did not answer in time. */
  timedOut: boolean;
}

/** The name a model may give with its owner (`Type.method`, `module::function`): its last part. */
export function symbolName(requested: string): string {
  const parts = requested.trim().split(/::|\.|#|->/);
  return (parts[parts.length - 1] ?? "").trim();
}

function isNameChar(code: number): boolean {
  return (
    (code >= 48 && code <= 57) ||
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    code === 95 ||
    code === 36
  );
}

/** Where `name` stands as a whole word in a line, from `from`, or -1. */
export function wordIndex(line: string, name: string, from = 0): number {
  let at = line.indexOf(name, from);
  while (at >= 0) {
    const before = at === 0 ? -1 : line.charCodeAt(at - 1);
    const after = at + name.length >= line.length ? -1 : line.charCodeAt(at + name.length);
    if (!(before >= 0 && isNameChar(before)) && !(after >= 0 && isNameChar(after))) {
      return at;
    }
    at = line.indexOf(name, at + 1);
  }
  return -1;
}

function shownLine(line: string): string {
  const trimmed = line.trim();
  return trimmed.length > 200 ? `${trimmed.slice(0, 200)}...` : trimmed;
}

function underSkippedFolder(absolute: string): boolean {
  return absolute.split(path.sep).some((part) => SKIPPED_FOLDERS.includes(part));
}

/** The lines of a text file, or `undefined` when it is large, binary or unreadable. */
async function readLines(fs: WorkspaceFs, absolute: string): Promise<string[] | undefined> {
  try {
    return splitLines((await readWorkspaceText(fs, absolute)).text);
  } catch {
    return undefined;
  }
}

/**
 * The text of the files a language service named, kept for the time of one call (several
 * references share a file). The walks of the text rules read each file once, without keeping it.
 */
class Texts {
  private readonly cache = new Map<string, string[] | undefined>();

  constructor(private readonly fs: WorkspaceFs) {}

  async lines(absolute: string): Promise<string[] | undefined> {
    if (!this.cache.has(absolute)) {
      try {
        this.cache.set(absolute, splitLines((await readWorkspaceText(this.fs, absolute)).text));
      } catch {
        this.cache.set(absolute, undefined);
      }
    }
    return this.cache.get(absolute);
  }
}

/**
 * A workspace symbol's name without the `()` some services add to a function or method
 * (VS Code's TypeScript service names `mergeEntities` as `mergeEntities()`, seen in P2c's
 * human test), so that it matches the name asked for and is found as a word in its line.
 */
export function bareSymbolName(name: string): string {
  return name.endsWith("()") ? name.slice(0, -2) : name;
}

/** A path from a language service, when it is inside the workspace: its real path and display. */
async function insideWorkspace(
  fs: WorkspaceFs,
  roots: readonly string[],
  absolute: string,
): Promise<{ absolute: string; display: string } | undefined> {
  if (underSkippedFolder(absolute)) {
    return undefined;
  }
  try {
    const resolved = await resolvePath(fs, roots, absolute);
    return { absolute: resolved.absolute, display: resolved.display };
  } catch {
    return undefined;
  }
}

/**
 * Where a name is defined, and, with `withReferences`, where it is used (`find_symbol`). The
 * language service first (the workspace's symbols, then the references of the first definition);
 * the plain text rules when it gives nothing: the definitions by the outline rules, the uses by a
 * whole-word search. Both honour the ignore files.
 */
export async function findSymbol(
  fs: WorkspaceFs,
  roots: readonly string[],
  requested: string,
  withReferences: boolean,
  language: LanguageService | undefined,
  timeoutMs: number = LANGUAGE_TIMEOUT_MS,
  clock: () => number = Date.now,
): Promise<SymbolReport> {
  const name = symbolName(requested);
  if (name === "" || name.length > MAX_SYMBOL_CHARS) {
    throw new WorkspaceError("invalid_pattern");
  }
  const first = (await resolvePath(fs, roots, ".")).absolute;
  const texts = new Texts(fs);
  const report: SymbolReport = {
    name,
    definitions: [],
    definitionsSource: "language",
    moreDefinitions: false,
    timedOut: false,
  };
  if (language !== undefined) {
    const answer = await within(() => language.workspaceSymbols(name), timeoutMs);
    report.timedOut = answer.timedOut;
    const named = (answer.value ?? []).map((symbol) => ({
      ...symbol,
      name: bareSymbolName(symbol.name),
    }));
    const exact = named.filter((symbol) => symbol.name === name);
    const matches =
      exact.length > 0
        ? exact
        : named.filter((symbol) => symbol.name.toLowerCase() === name.toLowerCase());
    for (const symbol of matches) {
      const place = await insideWorkspace(fs, roots, symbol.absolute);
      if (place === undefined) {
        continue;
      }
      if (report.definitions.length >= MAX_DEFINITIONS) {
        report.moreDefinitions = true;
        break;
      }
      const lines = await texts.lines(place.absolute);
      let nameLine = symbol.line;
      let nameCharacter = symbol.character;
      for (let line = symbol.line; lines !== undefined && line <= symbol.endLine; line += 1) {
        const at = wordIndex(
          lines[line] ?? "",
          symbol.name,
          line === symbol.line ? symbol.character : 0,
        );
        if (at >= 0) {
          nameLine = line;
          nameCharacter = at;
          break;
        }
      }
      const definition: Definition = {
        display: place.display,
        absolute: place.absolute,
        kind: kindName(symbol.kind, false),
        name: symbol.name,
        start: symbol.line + 1,
        end: Math.max(symbol.line, symbol.endLine) + 1,
        nameLine,
        nameCharacter,
      };
      if (symbol.container !== undefined && symbol.container !== "") {
        definition.container = symbol.container;
      }
      report.definitions.push(definition);
    }
  }
  const deadline = clock() + SEARCH_TIME_MS;
  let walked: Awaited<ReturnType<typeof walkFiles>> | undefined;
  const files = async (): Promise<Awaited<ReturnType<typeof walkFiles>>> => {
    walked ??= await walkFiles(fs, first, first, MAX_SEARCH_FILES, deadline, clock);
    return walked;
  };
  if (report.definitions.length === 0) {
    report.definitionsSource = "text";
    for (const file of (await files()).files) {
      if (clock() > deadline || report.moreDefinitions) {
        break;
      }
      if (isDesktopDocument(file.absolute)) {
        continue;
      }
      const lines = await readLines(fs, file.absolute);
      if (lines === undefined || !lines.some((line) => line.includes(name))) {
        continue;
      }
      for (const entry of textOutline(lines, file.absolute)) {
        if (entry.name !== name) {
          continue;
        }
        if (report.definitions.length >= MAX_DEFINITIONS) {
          report.moreDefinitions = true;
          break;
        }
        const nameLine = entry.start - 1;
        report.definitions.push({
          display: file.display,
          absolute: file.absolute,
          kind: entry.kind,
          name,
          start: entry.start,
          end: entry.end,
          nameLine,
          nameCharacter: Math.max(0, wordIndex(lines[nameLine] ?? "", name)),
        });
      }
    }
  }
  if (!withReferences) {
    return report;
  }
  report.references = [];
  report.moreReferences = false;
  report.referencesSource = "language";
  const target = report.definitions[0];
  if (language !== undefined && target !== undefined) {
    const answer = await within(
      () => language.references(target.absolute, target.nameLine, target.nameCharacter),
      timeoutMs,
    );
    report.timedOut ||= answer.timedOut;
    const seen = new Set<string>();
    for (const location of answer.value ?? []) {
      const place = await insideWorkspace(fs, roots, location.absolute);
      const key = `${location.absolute}:${location.line}`;
      if (place === undefined || seen.has(key)) {
        continue;
      }
      seen.add(key);
      if (report.references.length >= MAX_REFERENCES) {
        report.moreReferences = true;
        break;
      }
      const lines = await texts.lines(place.absolute);
      report.references.push({
        display: place.display,
        line: location.line + 1,
        text: shownLine(lines?.[location.line] ?? ""),
      });
    }
  }
  if (report.references.length === 0) {
    report.referencesSource = "text";
    // Code first: the prose that mentions a name would otherwise fill the list before its callers.
    const walk = (await files()).files;
    const ordered = [
      ...walk.filter((file) => !isProse(file.absolute)),
      ...walk.filter((file) => isProse(file.absolute)),
    ];
    for (const file of ordered) {
      if (clock() > deadline || report.moreReferences === true) {
        break;
      }
      if (isDesktopDocument(file.absolute)) {
        continue;
      }
      const lines = await readLines(fs, file.absolute);
      if (lines === undefined) {
        continue;
      }
      for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index] ?? "";
        if (!line.includes(name) || wordIndex(line, name) < 0) {
          continue;
        }
        if (report.references.length >= MAX_REFERENCES) {
          report.moreReferences = true;
          break;
        }
        report.references.push({ display: file.display, line: index + 1, text: shownLine(line) });
      }
    }
  }
  return report;
}
