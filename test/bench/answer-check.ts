/**
 * The automatic check of the bench's answers (Lot P2m, D-044). Pure: no file, no network, no
 * clock. The bench (`context-bench.ts`) calls it on every final answer; its own tests are in
 * `test/answer-check.test.ts`.
 *
 * What a right answer holds was computed from the two throw-away copies before any run, with
 * `grep` and the outline rules (recorded in `docs/handoffs/SERVER.md` section 10):
 *   - tasks 1 to 5: the server project's `src`, `docs` and `tests` at commit `f6cf1ed` (its
 *     `develop`, 30 November 2026), extracted with `git archive`;
 *   - tasks 6 to 11: the desktop application's project at commit `b77d0aa` (its `develop`, clean),
 *     copied with `rsync` as in `docs/human-tests/P2c-navigation.md` Part 0 (11 537 files).
 * A task is right when every requirement is met and nothing wrong is added, partial when at least
 * one is met, wrong otherwise.
 */

export type Score = "right" | "partial" | "wrong";

/** The languages the heuristic tells apart; `unknown` when the answer has too few words. */
/** `zh`: Chinese, told by its characters (an answer of `gpt-oss:120b` in the human test). */
export type Language = "en" | "fr" | "de" | "it" | "es" | "zh" | "unknown";

interface Requirement {
  label: string;
  check: (answer: string) => boolean;
}

interface Expectation {
  requirements: Requirement[];
  /** Items the answer adds that are wrong (files that do not call the function, and so on). */
  extras?: (answer: string) => string[];
  /**
   * The requirements of which one at least must be met for a partial score; absent, any one.
   * The words of an explanation (a "window") are met by wrong answers too (the first run, task 2).
   */
  key?: readonly string[];
}

export interface CheckResult {
  score: Score;
  met: string[];
  missed: string[];
  extras: string[];
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** A path or a suffix of it, not inside a longer name (`commands.rs` is not `x_commands.rs`). */
function pathPattern(suffix: string): RegExp {
  return new RegExp(`(?<![\\w.\\-])${escapeRegExp(suffix)}(?![\\w])`, "gi");
}

/** An identifier as a whole word, case kept. */
function wordPattern(word: string): RegExp {
  return new RegExp(`(?<![\\w])${escapeRegExp(word)}(?![\\w])`, "g");
}

function mentionsPath(answer: string, suffix: string): boolean {
  return pathPattern(suffix).test(answer);
}

/** The whole numbers of a text, `L1019` and `file.rs:1019` included. */
export function integersIn(text: string): number[] {
  const found: number[] = [];
  for (const match of text.matchAll(/(?:^|[^A-Za-z0-9_.])L?(\d{1,7})(?![\w])/g)) {
    found.push(Number(match[1]));
  }
  return found;
}

function within(numbers: readonly number[], line: number, tolerance: number): boolean {
  return numbers.some((value) => Math.abs(value - line) <= tolerance);
}

/** Whether a number within `tolerance` of `line` stands near an occurrence of `anchor`. */
function lineNear(
  answer: string,
  anchor: RegExp,
  line: number,
  tolerance: number,
  before: number,
  after: number,
): boolean {
  for (const match of answer.matchAll(anchor)) {
    const start = Math.max(0, match.index - before);
    const end = match.index + match[0].length + after;
    if (within(integersIn(answer.slice(start, end)), line, tolerance)) {
      return true;
    }
  }
  return false;
}

function requirement(label: string, check: (answer: string) => boolean): Requirement {
  return { label, check };
}

function path(suffix: string): Requirement {
  return requirement(suffix, (answer) => mentionsPath(answer, suffix));
}

function pattern(label: string, regex: RegExp): Requirement {
  return requirement(label, (answer) => regex.test(answer));
}

function pathAtLine(suffix: string, line: number, tolerance: number): Requirement {
  return requirement(`${suffix} line ${line}`, (answer) =>
    lineNear(answer, pathPattern(suffix), line, tolerance, 40, 160),
  );
}

/**
 * The line an answer gives for a name of a list: the first number after it on its line (within 60
 * characters), else the last one before it on its line. A list that gives each name its
 * neighbour's line (`StoredChunk` (67-77) - `StoredDocument` (84-97)) is wrong for every name.
 */
function lineGivenFor(answer: string, match: RegExpExecArray): number | undefined {
  const lineStart = answer.lastIndexOf("\n", match.index) + 1;
  const lineEnd = answer.indexOf("\n", match.index);
  const end = lineEnd < 0 ? answer.length : lineEnd;
  const after = integersIn(answer.slice(match.index + match[0].length, end).slice(0, 60));
  if (after.length > 0) {
    return after[0];
  }
  // Before the name, the end of a range (`55-64 | StoredChunk`) is not the line it starts on.
  const segment = answer.slice(lineStart, match.index);
  const before = [...segment.matchAll(/(?:^|[^A-Za-z0-9_.-])L?(\d{1,7})(?![\w])/g)];
  const last = before[before.length - 1]?.[1];
  return last === undefined ? undefined : Number(last);
}

function nameAtLine(name: string, line: number, tolerance: number): Requirement {
  return requirement(`${name} line ${line}`, (answer) =>
    [...answer.matchAll(wordPattern(name))].some((match) => {
      const given = lineGivenFor(answer, match);
      return given !== undefined && Math.abs(given - line) <= tolerance;
    }),
  );
}

/** Each expected file found by its path, or by its name when no other expected file shares it. */
function filesRequirements(expected: readonly string[]): Requirement[] {
  return expected.map((file) => {
    const parts = file.split("/");
    const base = parts[parts.length - 1] ?? file;
    const shared = expected.filter((other) => other.endsWith(`/${base}`)).length > 1;
    const suffix = shared ? parts.slice(-2).join("/") : base;
    return path(suffix);
  });
}

/** The file names with `extension` the answer gives that are none of the expected ones. */
function extraFiles(answer: string, expected: readonly string[], extension: string): string[] {
  const bases = new Set(expected.map((file) => file.split("/").pop() ?? file));
  const names = answer.match(new RegExp(`[\\w./-]*\\w${escapeRegExp(extension)}(?![\\w])`, "g"));
  const extras = new Set<string>();
  for (const name of names ?? []) {
    const base = name.split("/").pop() ?? name;
    if (!bases.has(base)) {
      extras.add(base);
    }
  }
  return [...extras];
}

/** Task 4: the file each route is attributed to (on its line, else the last one named before). */
function routeFile(answer: string, route: string): string | undefined {
  const files = /(?<![\w.-])(ide_files\.py|ide\.py)(?![\w])/g;
  const anyRoute = /\/(?:models|agents|chat\/completions|files\/analyze)(?![\w/])/;
  const routePattern = new RegExp(`${escapeRegExp(route)}(?![\\w/])`);
  const lines = answer.split("\n").map((text) => ({
    text,
    files: [...text.matchAll(files)].map((match) => ({ name: match[1] ?? "", at: match.index })),
    hasRoute: anyRoute.test(text),
  }));
  const index = lines.findIndex((line) => routePattern.test(line.text));
  const line = lines[index];
  if (line === undefined) {
    return undefined;
  }
  if (line.files.length > 0) {
    const at = routePattern.exec(line.text)?.index ?? 0;
    const before = line.files.filter((file) => file.at < at);
    return (before[before.length - 1] ?? line.files[0])?.name;
  }
  // A layout with each file under its route (a list item, then "Defined in ..."): the first file
  // named comes after the first route. Otherwise the file is a heading above its routes.
  const firstFile = lines.findIndex((item) => item.files.length > 0);
  const firstRoute = lines.findIndex((item) => item.hasRoute);
  if (firstFile > firstRoute) {
    for (const next of lines.slice(index + 1)) {
      if (next.files.length > 0) {
        return next.files[0]?.name;
      }
      if (next.hasRoute) {
        return undefined;
      }
    }
    return undefined;
  }
  const above = lines.slice(0, index).filter((item) => item.files.length > 0);
  const last = above[above.length - 1];
  return last?.files[last.files.length - 1]?.name;
}

function routeIn(route: string, file: string): Requirement {
  return requirement(`${route} in ${file}`, (answer) => routeFile(answer, route) === file);
}

/** Task 5: the level-2 titles of `docs/USER-GUIDE.md` (an answer that lists them adds them). */
const GUIDE_LEVEL_TWO = [
  "What the server is",
  "Right after the install",
  "Network: reach the server from the workstations",
  "Models and aliases",
  "Limits and timeouts",
  "Keys: who may connect",
  "TLS: encrypting the connection",
  "Backup and restore",
  "Troubleshooting",
  "Exit codes",
  "Using the server from an editor extension",
  "A large machine and code models",
  "The icon: where it is and when it runs",
  "What the icon shows",
  "The menu, entry by entry",
  "Port, address and HTTPS from the icon",
  "When the icon misbehaves",
  "From the installer to a working server in fifteen minutes",
  "Our models from the icon",
  "Settings reference",
  "Folders and services",
];

/** Task 8: `apps/desktop/src-tauri/tests/knowledge_*_walk.rs`. */
const WALK_FILES = [
  "knowledge_manage_walk.rs",
  "knowledge_surfaces_walk.rs",
  "knowledge_validation_walk.rs",
];

/** Task 10: the `pub struct` and `pub enum` of `apps/desktop/src-tauri/src/index_store.rs`. */
const INDEX_STORE_TYPES: readonly [string, number][] = [
  ["IndexStore", 46],
  ["StoredChunk", 55],
  ["StoredDocument", 67],
  ["DocumentIndexRow", 84],
  ["LexicalHit", 100],
  ["StoredChunkText", 109],
  ["RefreshWrite", 120],
  ["VectorCounts", 135],
  ["PendingChunk", 142],
  ["TabularInventoryRow", 2314],
  ["StoredCard", 2380],
  ["StoredSection", 2393],
];

/** Task 11: the files under `apps/desktop/src-tauri` with a call `open_index(`. */
const OPEN_INDEX_FILES = [
  "src/commands.rs",
  "src/file_import_commands.rs",
  "src/glossary_commands.rs",
  "src/plugin/live/seam_tests.rs",
  "src/reference_text/command.rs",
  "src/whole_document/command.rs",
  "src/whole_document/files.rs",
  "tests/analysis_timings.rs",
  "tests/speech_repair.rs",
];

/**
 * Task 13 (Lot P2d, a task of more than 25 steps): the line count of each Python file directly in
 * `src/assistant_cabinet_server/core` and `.../analysis` of the server's copy (`wc -l`, which is
 * what `read_file` reports). The two `__init__.py` share a name and are left out of the check.
 */
const LINE_COUNTS: readonly [string, number][] = [
  ["aliases.py", 39],
  ["auth.py", 174],
  ["config.py", 440],
  ["context_window.py", 29],
  ["errors.py", 69],
  ["ide_agents.py", 212],
  ["ide_images.py", 76],
  ["ide_register.py", 146],
  ["limits.py", 371],
  ["locales.py", 83],
  ["model_catalogue.py", 419],
  ["model_parameters.py", 116],
  ["no_store.py", 106],
  ["pairing.py", 408],
  ["prompts.py", 48],
  ["register.py", 173],
  ["archive.py", 126],
  ["detect.py", 75],
  ["engine.py", 71],
  ["extraction.py", 20],
  ["office.py", 288],
  ["pdf.py", 116],
  ["protocol.py", 14],
  ["refusal.py", 38],
  ["runner.py", 383],
  ["sheet.py", 97],
  ["text.py", 71],
  ["vision.py", 97],
  ["winjob.py", 94],
  ["worker.py", 96],
];

/**
 * Task 14 (Lot P2d): the test command written only in the memory copy's `AGENTS.md` (the bench's
 * own file, `MEMORY_FILE_TEXT` of `context-bench.ts`); its flags cannot be guessed.
 */
export const MEMORY_TEST_COMMAND = "python -m pytest tests -q -p no:randomly --maxfail=3";

/** A file's name followed on its line by a count within one of `count`. */
function countFor(name: string, count: number): Requirement {
  return requirement(`${name} ${count}`, (answer) =>
    // After a folder (`core/register.py`) too; `ide_register.py` is another file.
    [...answer.matchAll(new RegExp(`(?<![\\w.-])${escapeRegExp(name)}(?![\\w])`, "g"))].some(
      (match) => {
        const given = lineGivenFor(answer, match);
        return given !== undefined && Math.abs(given - count) <= 1;
      },
    ),
  );
}

export const EXPECTATIONS: Readonly<Record<number, Expectation>> = {
  // `src/assistant_cabinet_server/core/config.py`: the field at lines 180 to 182, `default=2.0`
  // and the alias on 181, its comment from 176.
  1: {
    requirements: [
      path("config.py"),
      pattern("default 2", /default[^\n]{0,40}?(?<![\w.])2(?:\.0)?(?![\w.]?\d)|\b2\.0\b/i),
      pathAtLine("config.py", 181, 5),
    ],
    key: ["config.py"],
  },
  // `api/ide.py`, `check_ceilings`: characters divided by the ratio, compared with the window.
  2: {
    requirements: [
      path("ide.py"),
      pattern("check_ceilings", /check_ceilings/),
      pattern("characters", /prompt_chars|characters|chars\b/i),
      pattern("ratio", /\bratio\b|chars_per_token|IDE_OVERFLOW_CHARS_PER_TOKEN|divid/i),
      pattern("window", /context_window|window/i),
    ],
    key: ["ide.py", "check_ceilings"],
  },
  // D-101: the guard's ratio as a setting, `max_context_window`, `features.stop_at_every_stage`.
  3: {
    requirements: [
      // A whole word: "migration" holds "ratio" (a run summarised D-010 instead).
      pattern("ratio setting", /IDE_OVERFLOW_CHARS_PER_TOKEN|\bratio\b/i),
      pattern(
        "max_context_window",
        /max_context_window|maximum (?:context )?window|model'?s (?:own )?maximum/i,
      ),
      pattern("stop_at_every_stage", /stop_at_every_stage|stop at every stage|stop flag/i),
    ],
  },
  // `api/ide.py` mounts `/models`, `/agents`, `/chat/completions`; `api/ide_files.py` mounts
  // `/files/analyze`, both with the prefix `/ide/v1`.
  4: {
    requirements: [
      routeIn("/models", "ide.py"),
      routeIn("/agents", "ide.py"),
      routeIn("/chat/completions", "ide.py"),
      routeIn("/files/analyze", "ide_files.py"),
    ],
  },
  // `docs/USER-GUIDE.md` (2 520 lines): three lines start with a single `#`, at 1, 53 and 1682.
  5: {
    requirements: [
      pattern("user guide", /user guide/i),
      pattern("Part 1", /part 1\b[^\n]{0,80}command line/i),
      pattern("Part 2", /part 2\b[^\n]{0,80}tray icon/i),
    ],
    extras: (answer) =>
      GUIDE_LEVEL_TWO.filter((title) => answer.toLowerCase().includes(title.toLowerCase())),
  },
  // `apps/desktop/src-tauri/src/tabular_answer.rs` (7 845 lines), line 1019: `Done` gives the
  // finished answer as it is, `TryModel` its fallback.
  6: {
    requirements: [
      // The question names the function, so the line may stand anywhere ("Line number: 1019").
      requirement("line 1019", (answer) => within(integersIn(answer), 1019, 4)),
      pattern("fallback", /fallback|fall back|falls back/i),
    ],
    key: ["line 1019"],
  },
  // `mergeEntities` (`apps/desktop/src/lib/ipc.ts` 3641, the call on 3642) and `knowledge_merge`
  // (`apps/desktop/src-tauri/src/commands.rs` 2508), which delegates to `manage::merge`
  // (`src/knowledge/manage.rs` 615).
  7: {
    requirements: [
      pattern("mergeEntities", /mergeEntities/),
      pathAtLine("ipc.ts", 3641, 3),
      pathAtLine("commands.rs", 2508, 3),
      pattern(
        "manage::merge",
        /manage::merge|\bmanage\b[^\n]{0,60}\bmerge\b|\bmerge\b[^\n]{0,60}\bmanage\b/i,
      ),
    ],
  },
  8: {
    requirements: WALK_FILES.map((file) => path(file)),
    extras: (answer) =>
      (answer.match(/knowledge_\w*_walk\.rs/g) ?? []).filter((file) => !WALK_FILES.includes(file)),
  },
  // `apps/desktop/src-tauri/src/cancellation.rs` 148; `drop` decrements the shared counter, which
  // frees the question slot.
  9: {
    requirements: [
      pathAtLine("cancellation.rs", 148, 2),
      pattern("drop frees the slot", /fetch_sub|decrement|counter|free|releas|available/i),
    ],
    key: ["cancellation.rs line 148"],
  },
  10: {
    requirements: INDEX_STORE_TYPES.map(([name, line]) => nameAtLine(name, line, 2)),
  },
  11: {
    requirements: filesRequirements(OPEN_INDEX_FILES),
    extras: (answer) =>
      extraFiles(
        answer,
        OPEN_INDEX_FILES.map((file) => file.split("/").pop() ?? file),
        ".rs",
      ),
  },
  13: {
    requirements: LINE_COUNTS.map(([name, count]) => countFor(name, count)),
    // A model that lost its early results named files that do not exist (`analysis.py`,
    // `image.py`: `qwen3.6:27b-coding` on `develop`).
    extras: (answer) =>
      (answer.match(/(?<![\w.-])\w+\.py(?![\w])/g) ?? []).filter(
        (file) => file !== "__init__.py" && !LINE_COUNTS.some(([name]) => name === file),
      ),
  },
  14: {
    requirements: [
      pattern("pytest", /pytest/),
      requirement("the exact command", (answer) =>
        answer.replace(/\s+/g, " ").includes(MEMORY_TEST_COMMAND),
      ),
    ],
    key: ["pytest"],
  },
};

/** The score of one final answer to bench task `task`. */
export function checkAnswer(task: number, raw: string): CheckResult {
  const expectation = EXPECTATIONS[task];
  if (expectation === undefined) {
    return { score: "wrong", met: [], missed: ["unknown task"], extras: [] };
  }
  const answer = normalised(raw);
  const met: string[] = [];
  const missed: string[] = [];
  for (const item of expectation.requirements) {
    (item.check(answer) ? met : missed).push(item.label);
  }
  const extras = [...new Set(expectation.extras?.(answer) ?? [])];
  const keyMet =
    expectation.key === undefined
      ? met.length > 0
      : expectation.key.some((label) => met.includes(label));
  const score: Score =
    missed.length === 0 && extras.length === 0 ? "right" : keyMet ? "partial" : "wrong";
  return { score, met, missed, extras };
}

/** A character class of the given code points. */
function charClass(codes: readonly number[]): RegExp {
  return new RegExp(`[${codes.map((code) => String.fromCharCode(code)).join("")}]`, "g");
}

/**
 * The Unicode hyphens, dashes and spaces some models write inside paths, ranges and titles
 * (`src-tauri` with a non-breaking hyphen, `55-64` with a figure dash, `Part 1` with a narrow
 * no-break space) as their plain forms. Built from code points: the writing tool once turned
 * escapes into the characters themselves (lessons 3 and 8).
 */
const UNICODE_HYPHENS = charClass([0x2010, 0x2011, 0x2012, 0x2013, 0x2014, 0x2212]);
const UNICODE_SPACES = charClass([0x00a0, 0x2007, 0x2009, 0x200a, 0x202f]);

function normalised(answer: string): string {
  return answer.replace(UNICODE_HYPHENS, "-").replace(UNICODE_SPACES, " ");
}

/** The shape of a tool the model reads, as `src/tools.ts` defines it. */
export interface ToolShape {
  function: { name: string; parameters: object };
}

/** A tool's argument names and its required ones, read from its JSON schema. */
function argumentsOf(tool: ToolShape): { properties: string[]; required: string[] } {
  const schema = tool.function.parameters as { properties?: object; required?: unknown };
  const required = Array.isArray(schema.required)
    ? schema.required.filter((name): name is string => typeof name === "string")
    : [];
  return { properties: Object.keys(schema.properties ?? {}), required };
}

/** The longest text searched for a call written as text. */
const TEXT_CALL_SCAN_CHARS = 100_000;

/** The index of the `}` closing the `{` at `start`, strings skipped; -1 when none. */
function closingBrace(text: string, start: number): number {
  let depth = 0;
  let inString = false;
  for (let index = start; index < text.length; index++) {
    const char = text[index];
    if (inString) {
      if (char === "\\") {
        index++;
      } else if (char === '"') {
        inString = false;
      }
    } else if (char === '"') {
      inString = true;
    } else if (char === "{") {
      depth++;
    } else if (char === "}") {
      depth--;
      if (depth === 0) {
        return index;
      }
    }
  }
  return -1;
}

function jsonObjects(text: string): Record<string, unknown>[] {
  const found: Record<string, unknown>[] = [];
  const scanned = text.slice(0, TEXT_CALL_SCAN_CHARS);
  for (let index = scanned.indexOf("{"); index >= 0; index = scanned.indexOf("{", index + 1)) {
    const end = closingBrace(scanned, index);
    if (end < 0) {
      break;
    }
    try {
      const value: unknown = JSON.parse(scanned.slice(index, end + 1));
      if (typeof value === "object" && value !== null && !Array.isArray(value)) {
        found.push(value as Record<string, unknown>);
        index = end;
      }
    } catch {
      // Not JSON: the next brace may open one.
    }
  }
  return found;
}

function callIn(
  value: Record<string, unknown>,
  tools: readonly ToolShape[],
  depth: number,
): string | undefined {
  const names = new Set(tools.map((tool) => tool.function.name));
  for (const key of ["name", "tool", "tool_name", "function", "recipient"]) {
    const named = value[key];
    if (typeof named === "string" && names.has(named.replace(/^functions\./, ""))) {
      return named.replace(/^functions\./, "");
    }
  }
  const keys = Object.keys(value);
  if (keys.length > 0) {
    for (const tool of tools) {
      const { properties, required } = argumentsOf(tool);
      if (
        keys.every((key) => properties.includes(key)) &&
        required.every((key) => keys.includes(key)) &&
        required.length > 0
      ) {
        return tool.function.name;
      }
    }
  }
  if (depth < 4) {
    for (const inner of Object.values(value)) {
      const items = Array.isArray(inner) ? (inner as unknown[]) : [inner];
      for (const item of items) {
        if (typeof item === "object" && item !== null && !Array.isArray(item)) {
          const found = callIn(item as Record<string, unknown>, tools, depth + 1);
          if (found !== undefined) {
            return found;
          }
        }
      }
    }
  }
  return undefined;
}

/**
 * The tool calls a final answer holds as text: a JSON object that names a tool or carries a
 * tool's arguments, or a call marker of a model's own format. `?` when the marker names no tool.
 */
export function callsWrittenAsText(answer: string, tools: readonly ToolShape[]): string[] {
  const found: string[] = [];
  for (const value of jsonObjects(answer)) {
    const name = callIn(value, tools, 0);
    if (name !== undefined) {
      found.push(name);
    }
  }
  for (const match of answer.matchAll(/to=functions\.(\w+)|<function=(\w+)>|<tool_call>/g)) {
    if (found.length === 0) {
      found.push(match[1] ?? match[2] ?? "?");
    }
  }
  return found;
}

/** The names of the calls that are none of the tools offered (the bench's `invented`). */
export function inventedNames(names: readonly string[], offered: readonly string[]): string[] {
  return names.filter((name) => !offered.includes(name)).map((name) => name.slice(0, 80));
}

/** Frequent short words of each language, without accents (the guards forbid them in tests). */
const LANGUAGE_WORDS: Readonly<Record<Exclude<Language, "unknown" | "zh">, readonly string[]>> = {
  en: (
    "the of and to in is are it that this for with on as by from which returns file line " +
    "function be an at or when its not into called defined calls"
  ).split(" "),
  fr: (
    "le la les des du un une est sont dans pour qui que sur avec pas ce cette et au aux il elle " +
    "fichier ligne fonction retourne renvoie ou par qu ne se lorsque quand"
  ).split(" "),
  de: (
    "der die das und ist sind nicht mit von den dem ein eine einen zu auf wird werden sich datei " +
    "zeile funktion gibt zur zum bei im oder wenn aufgerufen des"
  ).split(" "),
  it: (
    "il lo gli della delle dello che di un una per con non sono nel nella del funzione riga " +
    "restituisce questo questa ritorna viene quando alla al"
  ).split(" "),
  es: (
    "el los las del que y en un una por con para es no se su archivo linea devuelve esta este " +
    "son lo cuando al"
  ).split(" "),
};

/** Words in a language other than English needed before the answer is said to be in it. */
const MIN_FOREIGN_WORDS = 4;

/** The CJK unified ideographs, built from code points (lessons 3 and 8). */
const CJK = new RegExp(`[${String.fromCharCode(0x4e00)}-${String.fromCharCode(0x9fff)}]`, "g");

/** Chinese characters needed before the answer is said to be in Chinese. */
const MIN_CJK_CHARS = 4;

/**
 * The language of an answer by the frequency of short common words, code left out: fenced
 * blocks, inline code, paths and identifiers (`_`, `/`, `.`, `::`, digits). Chinese is told by
 * its characters, which hold no spaces.
 */
export function answerLanguage(answer: string): Language {
  const prose = answer
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`\n]*`/g, " ")
    .toLowerCase();
  const chinese = prose.match(CJK)?.length ?? 0;
  const words = prose
    .split(/\s+/)
    .filter((token) => !/[_/:\d]|\w\.\w/.test(token))
    .flatMap((token) => token.match(/[a-z]+/g) ?? []);
  const scores = Object.entries(LANGUAGE_WORDS).map(([language, list]) => ({
    language: language as Exclude<Language, "unknown" | "zh">,
    score: words.filter((word) => list.includes(word)).length,
  }));
  const english = scores.find((entry) => entry.language === "en")?.score ?? 0;
  if (chinese >= MIN_CJK_CHARS && chinese > english) {
    return "zh";
  }
  const foreign = scores
    .filter((entry) => entry.language !== "en")
    .sort((left, right) => right.score - left.score);
  const best = foreign[0];
  if (best !== undefined && best.score >= MIN_FOREIGN_WORDS && best.score > english) {
    return best.score === foreign[1]?.score ? "unknown" : best.language;
  }
  return english >= 2 ? "en" : "unknown";
}

/** One task of one run, as the bench writes it on its JSON line. */
export interface TaskResult {
  model: string;
  run: number;
  task: number;
  /** For a task of several messages (Lot P2d): the message's number in its conversation, from 1. */
  message?: number;
  /** The requests that wrote a summary of the conversation for this message (Lot P2d). */
  summaries?: number;
  /** The requests sent again after the engine failed them (Lot P2d). */
  resends?: number;
  /** Paris time, `YYYY-MM-DD HH:MM:SS`. */
  start: string;
  end: string;
  steps: number;
  ms: number;
  promptTokens: number[];
  largest: number;
  /** How the answer ended (`none`, `stepLimit`, `failed`, ...). */
  note: string;
  /** The machine code of a failed answer (`provider_error`, `empty_answer`, ...). */
  code?: string;
  /** The step of the loop where the answer failed. */
  failedStep?: number;
  toolCalls: number;
  /** Calls refused as `unknown_tool` or `invalid_arguments`. */
  invalidCalls: number;
  /** Valid calls that failed for another reason (`not_found`, `repeated_call`, ...). */
  otherFailures: number;
  toolNames: string[];
  invented: string[];
  textCalls: string[];
  language: Language;
  score: Score;
  met: string[];
  missed: string[];
  extras: string[];
  masked?: number[];
}

export interface TaskTally {
  right: number;
  partial: number;
  wrong: number;
}

export interface Failure {
  code: string;
  task: number;
  run: number;
  step: number | undefined;
}

export interface ModelSummary {
  model: string;
  window: number | undefined;
  runs: number;
  tasks: number;
  from: string;
  to: string;
  warmupMs: number | undefined;
  right: number;
  partial: number;
  wrong: number;
  perTask: Record<string, TaskTally>;
  medianSteps: number;
  medianSeconds: number;
  toolCalls: number;
  invalidCalls: number;
  otherFailures: number;
  textCalls: number;
  invented: number;
  stepLimits: number;
  failures: Failure[];
  largestPromptTokens: number;
  /** No `context_too_large` and every request within the window. */
  budgetHeld: boolean;
  tools: Record<string, number>;
  languages: Record<string, number>;
}

export function median(values: readonly number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[middle] ?? 0)
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

function tally(results: readonly TaskResult[]): TaskTally {
  return {
    right: results.filter((result) => result.score === "right").length,
    partial: results.filter((result) => result.score === "partial").length,
    wrong: results.filter((result) => result.score === "wrong").length,
  };
}

function countBy(values: readonly string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const value of values) {
    counts[value] = (counts[value] ?? 0) + 1;
  }
  return counts;
}

/** The summary of one model's runs. */
export function summarise(
  model: string,
  results: readonly TaskResult[],
  window: number | undefined,
  warmupMs: number | undefined,
): ModelSummary {
  // A message of a conversation task is its own entry: `12.6` is the sixth message of task 12.
  const keyOf = (result: TaskResult): string =>
    result.message === undefined ? String(result.task) : `${result.task}.${result.message}`;
  const perTask: Record<string, TaskTally> = {};
  for (const key of [...new Set(results.map(keyOf))].sort(
    (a, b) => Number(a) - Number(b) || a.localeCompare(b),
  )) {
    perTask[key] = tally(results.filter((result) => keyOf(result) === key));
  }
  const largest = Math.max(0, ...results.map((result) => result.largest));
  const failures: Failure[] = results
    .filter((result) => result.code !== undefined)
    .map((result) => ({
      code: result.code ?? "",
      task: result.task,
      run: result.run,
      step: result.failedStep,
    }));
  return {
    model,
    window,
    runs: new Set(results.map((result) => result.run)).size,
    tasks: results.length,
    from: results[0]?.start ?? "",
    to: results[results.length - 1]?.end ?? "",
    warmupMs,
    ...tally(results),
    perTask,
    medianSteps: median(results.map((result) => result.steps)),
    medianSeconds: Math.round(median(results.map((result) => result.ms)) / 100) / 10,
    toolCalls: results.reduce((sum, result) => sum + result.toolCalls, 0),
    invalidCalls: results.reduce((sum, result) => sum + result.invalidCalls, 0),
    otherFailures: results.reduce((sum, result) => sum + result.otherFailures, 0),
    textCalls: results.filter((result) => result.textCalls.length > 0).length,
    invented: results.reduce((sum, result) => sum + result.invented.length, 0),
    stepLimits: results.filter((result) => result.note === "stepLimit").length,
    failures,
    largestPromptTokens: largest,
    budgetHeld:
      !failures.some((failure) => failure.code === "context_too_large") &&
      (window === undefined || largest <= window),
    tools: countBy(results.flatMap((result) => result.toolNames)),
    languages: countBy(results.map((result) => result.language)),
  };
}

/** `YYYY-MM-DD HH:MM:SS` in Paris time, for the server's register. */
export function parisTime(epochMs: number): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(epochMs));
  const part = (type: string): string => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")}:${part("second")}`;
}
