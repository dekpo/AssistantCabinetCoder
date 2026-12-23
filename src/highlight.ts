/**
 * Lot P8i (D-104): the colours of the code in an answer. Pure, and linear in time: one pass
 * forward over the text, each search for an end (of a comment, of a string) runs forward from
 * where it stands and is never begun again, so a hostile text (a comment never closed, 100 000
 * quotes) costs time in proportion to its length. The result is pieces of text with a kind, never
 * HTML: the page draws each piece with `textContent`. Comments, texts, numbers, keywords and names
 * (a function's, a key's, a variable's) are told apart, which is most of what the eye sees; another
 * language stays plain.
 */

import { renderText, type Block } from "./render";

/** The kinds of a piece, by their index in the spans; 0 is plain text. */
export const TOKEN_KINDS = ["plain", "comment", "string", "number", "keyword", "name"] as const;
export type TokenKind = (typeof TOKEN_KINDS)[number];

const PLAIN = 0;
const COMMENT = 1;
const STRING = 2;
const NUMBER = 3;
const KEYWORD = 4;
const NAME = 5;

/** A block of more lines stays plain: the page must not pause on a very long answer. */
export const MAX_COLOURED_LINES = 2_000;

/** How a language is read. */
interface Spec {
  /** Markers of a comment to the end of the line. */
  line: readonly string[];
  /** Pairs of markers of a comment that may span lines. */
  block: readonly (readonly [string, string])[];
  /** Quotes of texts that end at the line's end (an escape with a backslash). */
  quotes: string;
  /** Quotes of texts that may span lines (a template, a raw string). */
  longQuotes?: string;
  /** Python: a text of three quotes. */
  tripleQuotes?: boolean;
  /** Rust: a `'` is a character only when it closes within a few characters (else a lifetime). */
  shortQuote?: string;
  keywords: ReadonlySet<string>;
  /** SQL, PowerShell: the keywords whatever their case. */
  anyCase?: boolean;
  /** Shell, PowerShell, PHP: `$name` is a name. */
  dollarNames?: boolean;
  /** A `#` starts a comment only at a line's start or after a space (shell, YAML). */
  hashAfterSpace?: boolean;
  /** JSON, YAML: a key before `:` is a name. */
  keys?: boolean;
  /** CSS: `@media` and the like are keywords; `#fff` a number. */
  css?: boolean;
  /** HTML and XML: tags and attributes. */
  markup?: boolean;
}

const words = (text: string): ReadonlySet<string> => new Set(text.split(/\s+/).filter(Boolean));

const C_BLOCK: readonly (readonly [string, string])[] = [["/*", "*/"]];

const JS_WORDS = words(`
  abstract as async await break case catch class const continue debugger declare default delete do
  else enum export extends false finally for from function get if implements import in instanceof
  interface keyof let namespace new null of private protected public readonly return satisfies set
  static super switch this throw true try type typeof undefined var void while with yield`);

const SPECS: Readonly<Record<string, Spec>> = {
  javascript: { line: ["//"], block: C_BLOCK, quotes: "'\"", longQuotes: "`", keywords: JS_WORDS },
  python: {
    line: ["#"],
    block: [],
    quotes: "'\"",
    tripleQuotes: true,
    keywords: words(`
      and as assert async await break class continue def del elif else except False finally for
      from global if import in is lambda None nonlocal not or pass raise return self True try while
      with yield match case`),
  },
  php: {
    line: ["//", "#"],
    block: C_BLOCK,
    quotes: "'\"",
    dollarNames: true,
    keywords: words(`
      abstract and array as break callable case catch class clone const continue declare default do
      echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile enum extends false
      final finally fn for foreach function global goto if implements include include_once instanceof
      insteadof interface isset list match namespace new null or print private protected public
      readonly require require_once return static switch throw trait true try unset use var while
      yield`),
  },
  html: { line: [], block: [["<!--", "-->"]], quotes: "", keywords: words(""), markup: true },
  css: {
    line: [],
    block: C_BLOCK,
    quotes: "'\"",
    css: true,
    keywords: words("important inherit initial unset none auto"),
  },
  json: {
    line: ["//"],
    block: C_BLOCK,
    quotes: '"',
    keys: true,
    keywords: words("true false null"),
  },
  sql: {
    line: ["--"],
    block: C_BLOCK,
    quotes: "'",
    anyCase: true,
    keywords: words(`
      add all alter and any as asc begin between by case check column commit constraint create cross
      database default delete desc distinct drop else end exists false foreign from full group having
      if in index inner insert into is join key left like limit not null offset on or order outer
      primary references returning right rollback select set table then true union unique update
      values view when where with`),
  },
  shell: {
    line: ["#"],
    block: [],
    quotes: "'\"",
    dollarNames: true,
    hashAfterSpace: true,
    keywords: words(`
      if then else elif fi for while until do done case esac function in return export local
      readonly set unset shift exit break continue source alias echo cd`),
  },
  powershell: {
    line: ["#"],
    block: [["<#", "#>"]],
    quotes: "'\"",
    dollarNames: true,
    anyCase: true,
    keywords: words(`
      begin break catch class continue data do dynamicparam else elseif end enum exit filter finally
      for foreach from function if in param process return switch throw trap try until using while
      -eq -ne -gt -ge -lt -le -like -notlike -match -notmatch -and -or -not`),
  },
  java: {
    line: ["//"],
    block: C_BLOCK,
    quotes: "'\"",
    keywords: words(`
      abstract assert boolean break byte case catch char class const continue default do double else
      enum extends false final finally float for if implements import instanceof int interface long
      native new null package private protected public record return short static super switch
      synchronized this throw throws transient true try var void volatile while yield`),
  },
  csharp: {
    line: ["//"],
    block: C_BLOCK,
    quotes: "'\"",
    keywords: words(`
      abstract as async await base bool break byte case catch char checked class const continue
      decimal default delegate do double else enum event explicit extern false finally fixed float for
      foreach get goto if implicit in init int interface internal is lock long namespace new null
      object operator out override params private protected public readonly record ref return sealed
      set short sizeof static string struct switch this throw true try typeof uint ulong using var
      virtual void volatile when where while yield`),
  },
  go: {
    line: ["//"],
    block: C_BLOCK,
    quotes: "'\"",
    longQuotes: "`",
    keywords: words(`
      break case chan const continue default defer else fallthrough false for func go goto if import
      interface iota map nil package range return select struct switch true type var`),
  },
  rust: {
    line: ["//"],
    block: C_BLOCK,
    quotes: '"',
    shortQuote: "'",
    keywords: words(`
      as async await break const continue crate dyn else enum extern false fn for if impl in let loop
      match mod move mut pub ref return self Self static struct super trait true type unsafe use where
      while`),
  },
  yaml: {
    line: ["#"],
    block: [],
    quotes: "'\"",
    hashAfterSpace: true,
    keys: true,
    keywords: words("true false null yes no on off ~"),
  },
};

/** The fence's words for each language read. */
const ALIASES: Readonly<Record<string, string>> = {
  js: "javascript",
  javascript: "javascript",
  jsx: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  ts: "javascript",
  typescript: "javascript",
  tsx: "javascript",
  py: "python",
  python: "python",
  python3: "python",
  php: "php",
  html: "html",
  htm: "html",
  xml: "html",
  svg: "html",
  vue: "html",
  css: "css",
  scss: "css",
  less: "css",
  json: "json",
  jsonc: "json",
  json5: "json",
  sql: "sql",
  sh: "shell",
  bash: "shell",
  zsh: "shell",
  shell: "shell",
  console: "shell",
  ps1: "powershell",
  powershell: "powershell",
  pwsh: "powershell",
  java: "java",
  cs: "csharp",
  csharp: "csharp",
  "c#": "csharp",
  go: "go",
  golang: "go",
  rs: "rust",
  rust: "rust",
  yaml: "yaml",
  yml: "yaml",
};

/** The language a fence's word names, when it is one of those read. */
export function languageOf(fence: string): string | undefined {
  return ALIASES[fence.toLowerCase()];
}

const isWordStart = (code: number): boolean =>
  (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || code === 95 || code > 127;
const isWordPart = (code: number): boolean => isWordStart(code) || (code >= 48 && code <= 57);
const isDigit = (code: number): boolean => code >= 48 && code <= 57;

/** Collects the pieces as `[kind, length, kind, length...]`, two pieces of one kind joined. */
class Spans {
  readonly out: number[] = [];
  push(kind: number, length: number): void {
    if (length <= 0) {
      return;
    }
    const last = this.out.length - 2;
    if (last >= 0 && this.out[last] === kind) {
      this.out[last + 1] = (this.out[last + 1] ?? 0) + length;
    } else {
      this.out.push(kind, length);
    }
  }
}

/**
 * The pieces of a block of code, as `[kind, length, ...]` over its text (the kinds' indexes in
 * `TOKEN_KINDS`), or `undefined` for a language not read or a block above `MAX_COLOURED_LINES`.
 */
export function highlight(text: string, fence: string): number[] | undefined {
  const name = languageOf(fence);
  const spec = name === undefined ? undefined : SPECS[name];
  if (spec === undefined || text === "") {
    return undefined;
  }
  let lines = 1;
  for (let at = text.indexOf("\n"); at >= 0; at = text.indexOf("\n", at + 1)) {
    lines += 1;
    if (lines > MAX_COLOURED_LINES) {
      return undefined;
    }
  }
  return spec.markup === true ? markup(text, spec) : code(text, spec);
}

/** The end of a text that starts at `start` with `quote`, an escape skipping one character. */
function stringEnd(text: string, start: number, quote: string, multiline: boolean): number {
  let at = start + quote.length;
  while (at < text.length) {
    const char = text[at];
    if (char === "\\") {
      at += 2;
      continue;
    }
    if (!multiline && char === "\n") {
      return at;
    }
    if (text.startsWith(quote, at)) {
      return at + quote.length;
    }
    at += 1;
  }
  return text.length;
}

function code(text: string, spec: Spec): number[] {
  const spans = new Spans();
  let plainFrom = 0;
  let at = 0;
  // Each piece found pushes the plain text before it first.
  const piece = (kind: number, end: number): void => {
    spans.push(PLAIN, at - plainFrom);
    spans.push(kind, end - at);
    at = end;
    plainFrom = end;
  };
  let lineStart = true;
  while (at < text.length) {
    const char = text[at] as string;
    const codeAt = text.charCodeAt(at);
    if (char === "\n") {
      at += 1;
      lineStart = true;
      continue;
    }
    const block = spec.block.find(([open]) => text.startsWith(open, at));
    if (block !== undefined) {
      const close = text.indexOf(block[1], at + block[0].length);
      piece(COMMENT, close < 0 ? text.length : close + block[1].length);
      lineStart = false;
      continue;
    }
    const lineComment = spec.line.find((marker) => text.startsWith(marker, at));
    if (
      lineComment !== undefined &&
      (spec.hashAfterSpace !== true || lineStart || text[at - 1] === " " || text[at - 1] === "\t")
    ) {
      const end = text.indexOf("\n", at);
      piece(COMMENT, end < 0 ? text.length : end);
      continue;
    }
    if (spec.tripleQuotes === true && (char === '"' || char === "'")) {
      const triple = char.repeat(3);
      if (text.startsWith(triple, at)) {
        piece(STRING, stringEnd(text, at, triple, true));
        lineStart = false;
        continue;
      }
    }
    if (spec.longQuotes?.includes(char) === true) {
      piece(STRING, stringEnd(text, at, char, true));
      lineStart = false;
      continue;
    }
    if (spec.quotes.includes(char)) {
      const end = stringEnd(text, at, char, false);
      // A key of JSON or YAML: the text before a colon.
      let after = end;
      while (after < text.length && (text[after] === " " || text[after] === "\t")) {
        after += 1;
      }
      piece(spec.keys === true && text[after] === ":" ? NAME : STRING, end);
      lineStart = false;
      continue;
    }
    if (spec.shortQuote === char) {
      // A character literal closes within a few characters; otherwise it is a lifetime.
      // Looked for within ten characters only, so that many lifetimes cost no more than their text.
      let close = -1;
      for (let probe = at + 1; probe <= at + 10 && probe < text.length; probe += 1) {
        if (text[probe] === "\n") {
          break;
        }
        if (text[probe] === "\\") {
          probe += 1;
          continue;
        }
        if (text[probe] === char) {
          close = probe;
          break;
        }
      }
      if (close > at + 1) {
        piece(STRING, close + 1);
        lineStart = false;
        continue;
      }
    }
    if (spec.dollarNames === true && char === "$" && isWordStart(text.charCodeAt(at + 1))) {
      let end = at + 1;
      while (end < text.length && isWordPart(text.charCodeAt(end))) {
        end += 1;
      }
      piece(NAME, end);
      lineStart = false;
      continue;
    }
    if (
      spec.css === true &&
      (char === "@" || char === "#") &&
      isWordPart(text.charCodeAt(at + 1))
    ) {
      let end = at + 1;
      while (end < text.length && (isWordPart(text.charCodeAt(end)) || text[end] === "-")) {
        end += 1;
      }
      piece(char === "@" ? KEYWORD : NUMBER, end);
      lineStart = false;
      continue;
    }
    if (isDigit(codeAt) && !isWordPart(text.charCodeAt(at - 1))) {
      let end = at + 1;
      while (
        end < text.length &&
        (isWordPart(text.charCodeAt(end)) ||
          (text[end] === "." && isDigit(text.charCodeAt(end + 1))))
      ) {
        end += 1;
      }
      // CSS: a unit or a percent belongs to its number.
      if (spec.css === true && text[end] === "%") {
        end += 1;
      }
      piece(NUMBER, end);
      lineStart = false;
      continue;
    }
    const dashWord = spec.anyCase === true && spec.dollarNames === true && char === "-";
    if (isWordStart(codeAt) || (dashWord && isWordStart(text.charCodeAt(at + 1)))) {
      let end = at + 1;
      while (
        end < text.length &&
        (isWordPart(text.charCodeAt(end)) || (spec.css === true && text[end] === "-"))
      ) {
        end += 1;
      }
      const word = text.slice(at, end);
      if (spec.keywords.has(spec.anyCase === true ? word.toLowerCase() : word)) {
        piece(KEYWORD, end);
      } else {
        let after = end;
        while (after < text.length && (text[after] === " " || text[after] === "\t")) {
          after += 1;
        }
        const next = text[after];
        if (next === "(" || (spec.keys === true && lineStart && next === ":")) {
          piece(NAME, end);
        } else if (spec.css === true && next === ":" && !lineStart) {
          piece(NAME, end);
        } else {
          at = end;
        }
      }
      lineStart = false;
      continue;
    }
    if (char !== " " && char !== "\t" && char !== "-") {
      lineStart = false;
    }
    at += 1;
  }
  spans.push(PLAIN, text.length - plainFrom);
  return spans.out;
}

/** HTML and XML: comments, the tags' names, the attributes' names and their quoted values. */
function markup(text: string, spec: Spec): number[] {
  const spans = new Spans();
  let plainFrom = 0;
  let at = 0;
  const piece = (kind: number, from: number, end: number): void => {
    spans.push(PLAIN, from - plainFrom);
    spans.push(kind, end - from);
    plainFrom = end;
  };
  const [open, close] = spec.block[0] ?? ["<!--", "-->"];
  while (at < text.length) {
    if (text.startsWith(open, at)) {
      const end = text.indexOf(close, at + open.length);
      const stop = end < 0 ? text.length : end + close.length;
      piece(COMMENT, at, stop);
      at = stop;
      continue;
    }
    if (text[at] !== "<") {
      at += 1;
      continue;
    }
    // A tag: its name, then its attributes up to `>`.
    let end = at + 1;
    if (text[end] === "/" || text[end] === "!" || text[end] === "?") {
      end += 1;
    }
    const nameFrom = end;
    while (
      end < text.length &&
      (isWordPart(text.charCodeAt(end)) || text[end] === "-" || text[end] === ":")
    ) {
      end += 1;
    }
    if (end === nameFrom) {
      at += 1;
      continue;
    }
    piece(KEYWORD, nameFrom, end);
    at = end;
    while (at < text.length && text[at] !== ">" && text[at] !== "<") {
      const char = text[at] as string;
      if (char === '"' || char === "'") {
        const stop = stringEnd(text, at, char, true);
        piece(STRING, at, stop);
        at = stop;
        continue;
      }
      if (isWordStart(text.charCodeAt(at))) {
        let stop = at + 1;
        while (
          stop < text.length &&
          (isWordPart(text.charCodeAt(stop)) || text[stop] === "-" || text[stop] === ":")
        ) {
          stop += 1;
        }
        piece(NAME, at, stop);
        at = stop;
        continue;
      }
      at += 1;
    }
  }
  spans.push(PLAIN, text.length - plainFrom);
  return spans.out;
}

/** The colours of the last blocks seen: the panel draws a conversation again at every change. */
export const COLOUR_CACHE = 200;
const cache = new Map<string, number[] | undefined>();

function cachedHighlight(text: string, fence: string): number[] | undefined {
  const key = `${fence}\n${text}`;
  if (cache.has(key)) {
    const known = cache.get(key);
    cache.delete(key);
    cache.set(key, known);
    return known;
  }
  const spans = highlight(text, fence);
  cache.set(key, spans);
  if (cache.size > COLOUR_CACHE) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) {
      cache.delete(oldest);
    }
  }
  return spans;
}

/**
 * The blocks of a text as the panel draws them: each closed code block of a language read carries
 * its colours; the block still open at the end of an answer being written stays plain.
 */
export function colouredBlocks(text: string): Block[] {
  const { blocks, open } = renderText(text);
  const last = blocks.length - 1;
  return blocks.map((block, index) => {
    if (block.kind !== "code" || (open && index === last)) {
      return block;
    }
    const spans = cachedHighlight(block.text, block.language);
    return spans === undefined ? block : { ...block, spans };
  });
}

/** The pieces' texts and kinds, for tests and for a reader that wants them whole. */
export function pieces(text: string, spans: readonly number[]): [TokenKind, string][] {
  const out: [TokenKind, string][] = [];
  let at = 0;
  for (let index = 0; index + 1 < spans.length; index += 2) {
    const length = spans[index + 1] ?? 0;
    out.push([TOKEN_KINDS[spans[index] ?? 0] ?? "plain", text.slice(at, at + length)]);
    at += length;
  }
  return out;
}
