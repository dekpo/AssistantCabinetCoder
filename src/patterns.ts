/**
 * Regular expressions that always run in linear time (Lot P2c). A pattern a model writes for
 * `search_text`, or a glob of `find_files`, or a rule of a `.gitignore` file, is never given to the
 * JavaScript engine, whose backtracking can take exponential time on a pattern such as `(a+)+$`
 * and would freeze the editor's extension host (no worker or process may be started: the guards
 * forbid it). Instead it is parsed here and run by a small automaton that follows every possible
 * path at once (a Pike machine): the work is at most the pattern's size times the text's length.
 *
 * The syntax is the usual one: literals, `.`, classes `[a-z]` and `[^...]`, `\d \w \s` and their
 * negations, `\b \B`, anchors `^ $`, groups `( )` `(?: )` `(?<name> )`, alternation `|`, and the
 * quantifiers `* + ? {n} {n,} {n,m}` (a lazy `?` after one is accepted; it changes nothing for a
 * yes-or-no match). Back-references and look-around cannot run in linear time and are refused.
 * Pure: no editor, no file system.
 */

/** Why a pattern was refused. */
export type PatternRefusal = "invalid" | "unsupported" | "too_complex";

export interface SafePattern {
  /** Whether the pattern matches somewhere in the text (one line, usually). */
  test(text: string): boolean;
}

export type CompiledPattern =
  { ok: true; pattern: SafePattern } | { ok: false; reason: PatternRefusal };

/** The most instructions a compiled pattern may hold (a repetition is copied out). */
export const MAX_PROGRAM_SIZE = 4000;
/** The largest number a `{n,m}` quantifier may give. */
export const MAX_REPEAT = 100;

type CharTest = (code: number) => boolean;

type Node =
  | { kind: "char"; test: CharTest }
  | { kind: "start" }
  | { kind: "end" }
  | { kind: "boundary"; negated: boolean }
  | { kind: "concat"; items: Node[] }
  | { kind: "alt"; options: Node[] }
  | { kind: "repeat"; node: Node; min: number; max: number };

class Refused extends Error {
  constructor(readonly reason: PatternRefusal) {
    super(reason);
  }
}

const LINE_BREAKS = new Set([10, 13, 0x2028, 0x2029]);

function isDigit(code: number): boolean {
  return code >= 48 && code <= 57;
}

function isWord(code: number): boolean {
  return isDigit(code) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || code === 95;
}

function isSpace(code: number): boolean {
  return (
    code === 32 ||
    (code >= 9 && code <= 13) ||
    code === 0xa0 ||
    code === 0x1680 ||
    (code >= 0x2000 && code <= 0x200a) ||
    code === 0x2028 ||
    code === 0x2029 ||
    code === 0x202f ||
    code === 0x205f ||
    code === 0x3000 ||
    code === 0xfeff
  );
}

/** The class escapes `\d \D \w \W \s \S`, or `undefined` for another letter. */
function classEscape(letter: string): CharTest | undefined {
  switch (letter) {
    case "d":
      return isDigit;
    case "D":
      return (code) => !isDigit(code);
    case "w":
      return isWord;
    case "W":
      return (code) => !isWord(code);
    case "s":
      return isSpace;
    case "S":
      return (code) => !isSpace(code);
    default:
      return undefined;
  }
}

const SIMPLE_ESCAPES: Record<string, number> = { t: 9, n: 10, v: 11, f: 12, r: 13, "0": 0 };

/** The single code unit a character changes to in lower case, or the code itself. */
function lowerOf(code: number): number {
  const lower = String.fromCharCode(code).toLowerCase();
  return lower.length === 1 ? lower.charCodeAt(0) : code;
}

/** The single code unit a character changes to in upper case, or the code itself. */
function upperOf(code: number): number {
  const upper = String.fromCharCode(code).toUpperCase();
  return upper.length === 1 ? upper.charCodeAt(0) : code;
}

class Parser {
  private index = 0;

  /** `fold`: the text is read in lower case (`run`), so literals are lowered and classes folded. */
  constructor(
    private readonly source: string,
    private readonly fold: boolean,
  ) {}

  /** A test for one literal character. */
  private literal(code: number): Node {
    const wanted = this.fold ? lowerOf(code) : code;
    return { kind: "char", test: (other) => other === wanted };
  }

  parse(): Node {
    const node = this.alternation();
    if (this.index < this.source.length) {
      // Only an unmatched `)` stops an alternation before the end.
      throw new Refused("invalid");
    }
    return node;
  }

  private peek(): string | undefined {
    return this.source[this.index];
  }

  private alternation(): Node {
    const options = [this.sequence()];
    while (this.peek() === "|") {
      this.index += 1;
      options.push(this.sequence());
    }
    return options.length === 1 ? (options[0] as Node) : { kind: "alt", options };
  }

  private sequence(): Node {
    const items: Node[] = [];
    for (;;) {
      const next = this.peek();
      if (next === undefined || next === "|" || next === ")") {
        break;
      }
      let atom = this.atom();
      const quantifier = this.quantifier();
      if (quantifier !== undefined) {
        if (atom.kind === "start" || atom.kind === "end" || atom.kind === "boundary") {
          throw new Refused("invalid");
        }
        atom = { kind: "repeat", node: atom, min: quantifier.min, max: quantifier.max };
        if (this.peek() === "?") {
          this.index += 1; // lazy: the same yes-or-no answer
        }
        if (this.quantifierAhead()) {
          throw new Refused("invalid");
        }
      }
      items.push(atom);
    }
    return items.length === 1 ? (items[0] as Node) : { kind: "concat", items };
  }

  private quantifierAhead(): boolean {
    const next = this.peek();
    return next === "*" || next === "+" || next === "?" || this.braceQuantifier() !== undefined;
  }

  /** A `{n}`, `{n,}` or `{n,m}` at the current position, without consuming it. */
  private braceQuantifier(): { min: number; max: number; length: number } | undefined {
    const match = /^\{(\d{1,4})(,(\d{0,4}))?\}/.exec(
      this.source.slice(this.index, this.index + 12),
    );
    if (match === null) {
      return undefined;
    }
    const min = Number(match[1]);
    const max = match[2] === undefined ? min : match[3] === "" ? Infinity : Number(match[3]);
    return { min, max, length: match[0].length };
  }

  private quantifier(): { min: number; max: number } | undefined {
    const next = this.peek();
    if (next === "*" || next === "+" || next === "?") {
      this.index += 1;
      return next === "*"
        ? { min: 0, max: Infinity }
        : next === "+"
          ? { min: 1, max: Infinity }
          : { min: 0, max: 1 };
    }
    const brace = this.braceQuantifier();
    if (brace === undefined) {
      return undefined;
    }
    this.index += brace.length;
    if (brace.max < brace.min) {
      throw new Refused("invalid");
    }
    if (brace.min > MAX_REPEAT || (brace.max !== Infinity && brace.max > MAX_REPEAT)) {
      throw new Refused("too_complex");
    }
    return { min: brace.min, max: brace.max };
  }

  private atom(): Node {
    const char = this.source[this.index] as string;
    this.index += 1;
    switch (char) {
      case "(":
        return this.group();
      case "[":
        return this.charClass();
      case ".":
        return { kind: "char", test: (code) => !LINE_BREAKS.has(code) };
      case "^":
        return { kind: "start" };
      case "$":
        return { kind: "end" };
      case "*":
      case "+":
      case "?":
        throw new Refused("invalid");
      case "\\":
        return this.escape();
      default:
        return this.literal(char.charCodeAt(0));
    }
  }

  private group(): Node {
    if (this.peek() === "?") {
      const rest = this.source.slice(this.index, this.index + 3);
      if (rest.startsWith("?:")) {
        this.index += 2;
      } else if (rest.startsWith("?<") && rest[2] !== "=" && rest[2] !== "!") {
        const close = this.source.indexOf(">", this.index);
        if (close < 0 || !/^[A-Za-z_$][\w$]*$/.test(this.source.slice(this.index + 2, close))) {
          throw new Refused("invalid");
        }
        this.index = close + 1;
      } else {
        // Look-ahead and look-behind.
        throw new Refused("unsupported");
      }
    }
    const inner = this.alternation();
    if (this.peek() !== ")") {
      throw new Refused("invalid");
    }
    this.index += 1;
    // Wrapped, so that a group holding only an anchor, such as `(^)*`, may take a quantifier.
    return { kind: "concat", items: [inner] };
  }

  private escape(): Node {
    const letter = this.source[this.index];
    if (letter === undefined) {
      throw new Refused("invalid");
    }
    this.index += 1;
    if (letter === "b" || letter === "B") {
      return { kind: "boundary", negated: letter === "B" };
    }
    const test = classEscape(letter);
    if (test !== undefined) {
      return { kind: "char", test };
    }
    return this.literal(this.escapedCode(letter));
  }

  /** The code of an escaped character (outside or inside a class). */
  private escapedCode(letter: string): number {
    const simple = SIMPLE_ESCAPES[letter];
    if (simple !== undefined && !(letter === "0" && isDigit(this.source.charCodeAt(this.index)))) {
      return simple;
    }
    if (letter === "x" || letter === "u") {
      const length = letter === "x" ? 2 : 4;
      const hex = this.source.slice(this.index, this.index + length);
      if (!new RegExp(`^[0-9A-Fa-f]{${length}}$`).test(hex)) {
        throw new Refused("invalid");
      }
      this.index += length;
      return parseInt(hex, 16);
    }
    if (/[1-9]/.test(letter) || letter === "k") {
      throw new Refused("unsupported"); // a back-reference
    }
    if (/[A-Za-z0-9]/.test(letter)) {
      // Unicode properties, control letters and the rest of the escapes are not supported.
      throw new Refused("unsupported");
    }
    return letter.charCodeAt(0);
  }

  private charClass(): Node {
    let negated = false;
    if (this.peek() === "^") {
      negated = true;
      this.index += 1;
    }
    const tests: CharTest[] = [];
    let first = true;
    for (;;) {
      const char = this.peek();
      if (char === undefined) {
        throw new Refused("invalid");
      }
      if (char === "]" && !first) {
        this.index += 1;
        break;
      }
      if (char === "]" && first) {
        // `[]` matches nothing and `[^]` anything, as in JavaScript.
        this.index += 1;
        return { kind: "char", test: () => negated };
      }
      first = false;
      const low = this.classMember();
      if (typeof low === "function") {
        tests.push(low);
        continue;
      }
      if (
        this.peek() === "-" &&
        this.source[this.index + 1] !== "]" &&
        this.index + 1 < this.source.length
      ) {
        this.index += 1;
        const high = this.classMember();
        if (typeof high === "function" || high < low) {
          throw new Refused("invalid");
        }
        tests.push((code) => code >= low && code <= high);
      } else {
        tests.push((code) => code === low);
      }
    }
    const member: CharTest = (code) => tests.some((test) => test(code));
    // The text is read in lower case when folding: a member may be written in either case.
    const inClass: CharTest = this.fold ? (code) => member(code) || member(upperOf(code)) : member;
    return { kind: "char", test: negated ? (code) => !inClass(code) : inClass };
  }

  /** One member of a class: a character's code, or a class escape. */
  private classMember(): number | CharTest {
    const char = this.source[this.index] as string;
    this.index += 1;
    if (char !== "\\") {
      return char.charCodeAt(0);
    }
    const letter = this.source[this.index];
    if (letter === undefined) {
      throw new Refused("invalid");
    }
    this.index += 1;
    if (letter === "b") {
      return 8; // a backspace inside a class
    }
    return classEscape(letter) ?? this.escapedCode(letter);
  }
}

type Instruction =
  | { op: "char"; test: CharTest }
  | { op: "split"; first: number; second: number }
  | { op: "jump"; to: number }
  | { op: "start" }
  | { op: "end" }
  | { op: "boundary"; negated: boolean }
  | { op: "match" };

class Compiler {
  readonly program: Instruction[] = [];

  private push(instruction: Instruction): number {
    if (this.program.length >= MAX_PROGRAM_SIZE) {
      throw new Refused("too_complex");
    }
    this.program.push(instruction);
    return this.program.length - 1;
  }

  emit(node: Node): void {
    switch (node.kind) {
      case "char":
        this.push({ op: "char", test: node.test });
        return;
      case "start":
      case "end":
        this.push({ op: node.kind });
        return;
      case "boundary":
        this.push({ op: "boundary", negated: node.negated });
        return;
      case "concat":
        for (const item of node.items) {
          this.emit(item);
        }
        return;
      case "alt": {
        const jumps: number[] = [];
        node.options.forEach((option, index) => {
          if (index < node.options.length - 1) {
            const split = this.push({ op: "split", first: 0, second: 0 });
            (this.program[split] as { first: number }).first = split + 1;
            this.emit(option);
            jumps.push(this.push({ op: "jump", to: 0 }));
            (this.program[split] as { second: number }).second = this.program.length;
          } else {
            this.emit(option);
          }
        });
        for (const jump of jumps) {
          (this.program[jump] as { to: number }).to = this.program.length;
        }
        return;
      }
      case "repeat": {
        for (let copy = 0; copy < node.min; copy += 1) {
          this.emit(node.node);
        }
        if (node.max === Infinity) {
          const split = this.push({ op: "split", first: 0, second: 0 });
          (this.program[split] as { first: number }).first = split + 1;
          this.emit(node.node);
          this.push({ op: "jump", to: split });
          (this.program[split] as { second: number }).second = this.program.length;
          return;
        }
        const splits: number[] = [];
        for (let copy = node.min; copy < node.max; copy += 1) {
          const split = this.push({ op: "split", first: 0, second: 0 });
          (this.program[split] as { first: number }).first = split + 1;
          splits.push(split);
          this.emit(node.node);
        }
        for (const split of splits) {
          (this.program[split] as { second: number }).second = this.program.length;
        }
        return;
      }
    }
  }
}

/** Runs a program on a text: every thread advances together, each instruction at most once per position. */
function run(program: readonly Instruction[], text: string, ignoreCase: boolean): boolean {
  const seen = new Int32Array(program.length).fill(-1);
  let current: number[] = [];
  let next: number[] = [];
  const stack: number[] = [];
  const length = text.length;
  const codeAt = (position: number): number =>
    position >= 0 && position < length ? text.charCodeAt(position) : -1;

  /** Adds the thread at `pc` and every thread it reaches without reading; true on a match. */
  function add(list: number[], pc: number, position: number, mark: number): boolean {
    stack.push(pc);
    while (stack.length > 0) {
      const at = stack.pop() as number;
      if (seen[at] === mark) {
        continue;
      }
      seen[at] = mark;
      const instruction = program[at] as Instruction;
      switch (instruction.op) {
        case "match":
          stack.length = 0;
          return true;
        case "char":
          list.push(at);
          break;
        case "jump":
          stack.push(instruction.to);
          break;
        case "split":
          stack.push(instruction.second, instruction.first);
          break;
        case "start":
          if (position === 0) {
            stack.push(at + 1);
          }
          break;
        case "end":
          if (position === length) {
            stack.push(at + 1);
          }
          break;
        case "boundary": {
          const before = codeAt(position - 1);
          const after = codeAt(position);
          const edge = (before >= 0 && isWord(before)) !== (after >= 0 && isWord(after));
          if (edge !== instruction.negated) {
            stack.push(at + 1);
          }
          break;
        }
      }
    }
    return false;
  }

  if (add(current, 0, 0, 0)) {
    return true;
  }
  for (let position = 0; position < length; position += 1) {
    const code = ignoreCase ? lowerOf(text.charCodeAt(position)) : text.charCodeAt(position);
    const mark = position + 1;
    next.length = 0;
    for (const pc of current) {
      const instruction = program[pc] as { op: "char"; test: CharTest };
      if (instruction.test(code) && add(next, pc + 1, position + 1, mark)) {
        return true;
      }
    }
    // A match may also start at the next position.
    if (add(next, 0, position + 1, mark)) {
      return true;
    }
    [current, next] = [next, current];
  }
  return false;
}

/**
 * Compiles a regular expression for a linear-time search. With `ignoreCase`, each character of the
 * text is read in lower case, a pattern's literals are lowered, and a class is tried on both cases
 * of a character before it is negated (so `[^a]` refuses `A`, as JavaScript's `i` flag does).
 */
export function compileRegex(source: string, ignoreCase: boolean): CompiledPattern {
  try {
    const tree = new Parser(source, ignoreCase).parse();
    const compiler = new Compiler();
    compiler.emit(tree);
    compiler.program.push({ op: "match" });
    const program = compiler.program;
    return { ok: true, pattern: { test: (text) => run(program, text, ignoreCase) } };
  } catch (error) {
    if (error instanceof Refused) {
      return { ok: false, reason: error.reason };
    }
    throw error;
  }
}

/** Whether a search text or pattern holds a capital letter outside its escapes (`\W`, `\S`, ...). */
export function hasCapital(source: string): boolean {
  return /[A-Z]/.test(source.replace(/\\./g, ""));
}

/** The characters a regular expression gives a meaning to, escaped so that they match themselves. */
export function escapeRegex(text: string): string {
  return text.replace(/[\\^$.*+?()[\]{}|/-]/g, (char) => `\\${char}`);
}
