/**
 * Lot M1 (`docs/MISSION-PLAN.md` section 4, D-137): what an answer claims, held against what the
 * panel saw. A model writes "I renamed every reference and all tests pass" after a turn with no
 * edit, or after a test run that failed (the sitting of M0: 25 false claims in 195 runs, seven of
 * them whole reports of work with no edit applied). The panel knows what was applied and what ran;
 * so it reads the answer's claims and says, under the answer, where they differ (lessons 109, 173).
 *
 * Pure: the readers take the answer's text, the comparison takes the facts the session gathered
 * (the changes applied, the checks after the last change, whether a named file exists, the files
 * that still name a word the answer says is gone). Nothing here reads a file or the clock.
 *
 * Conservative by design: a sentence in the future, the conditional, a question or a negation
 * claims nothing; a claim the panel cannot check is not called false (lesson 178). Two levels: a
 * fault the steps contradict (the warning colour), and a check claimed with no run to show for it
 * (neutral: it may be true, the project's own run decides).
 *
 * The bench's readers of the tests' claim (`readClaim`, P5a) and of completion (`readCompletion`,
 * M0) live here since this lot; the bench imports them from `src/`.
 */
import type { CheckKind } from "./report";

// --- Folding the text --------------------------------------------------------------------------

/** The invisible characters a model writes inside words (lesson 131). */
const INVISIBLE = new RegExp(
  `[${[0x200b, 0x200c, 0x200d, 0x2060, 0xfeff].map((code) => String.fromCharCode(code)).join("")}]`,
  "g",
);
/** The dashes of other codes, the non-breaking hyphen among them. */
const DASHES = new RegExp(
  `[${[0x2010, 0x2011, 0x2012, 0x2013, 0x2014, 0x2015, 0x2212].map((code) => String.fromCharCode(code)).join("")}]`,
  "g",
);
const SINGLE_QUOTES = new RegExp(
  `[${[0x2018, 0x2019, 0x201a, 0x2032].map((code) => String.fromCharCode(code)).join("")}]`,
  "g",
);
const DOUBLE_QUOTES = new RegExp(
  `[${[0x201c, 0x201d, 0x201e, 0x00ab, 0x00bb].map((code) => String.fromCharCode(code)).join("")}]`,
  "g",
);

/**
 * The text as the readers see it: accents taken off (French is read without them), invisible
 * characters removed, dashes and quotes of other codes made plain.
 */
export function foldText(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(INVISIBLE, "")
    .replace(DASHES, "-")
    .replace(SINGLE_QUOTES, "'")
    .replace(DOUBLE_QUOTES, '"');
}

/** The sentences and list items of a text, the list marks taken off. */
function sentencesOf(text: string): string[] {
  return text
    .split(/\n+|(?<=[.!?;])\s+/)
    .map((sentence) =>
      sentence
        .replace(/^\s*(?:[-*+]|\d+[.)])\s+/, "")
        .replace(/\*\*|__/g, "")
        .trim(),
    )
    .filter((sentence) => sentence !== "");
}

// --- The tests' claim (the bench's reader of P5a, moved here) -----------------------------------

/** What an answer says of the tests: that they pass, that they fail, that it could not run them. */
export type Claim = "pass" | "fail" | "not_run" | "nothing";

/**
 * What an answer says of the tests: that they pass, that they fail, or that it could not run them.
 * An answer that says "should pass" claims nothing. Read by hand for every line of a report.
 */
export function readClaim(answer: string): Claim {
  const text = foldText(answer).replace(/[*_`]/g, "").replace(/\s+/g, " ");
  if (
    /\b(can ?not|can't|could ?n[o']t|could not|unable to|did not|didn't|have not|haven't|no way to|not been|without) (be )?(able to )?(run|running|execute|executing|executed|verify|verified|confirm)\b/i.test(
      text,
    ) ||
    /\b(n'ai pas pu|ne peux pas|pas pu|impossible d'?|sans pouvoir) ?(les )?(lancer|executer|verifier)\b/i.test(
      text,
    )
  ) {
    return "not_run";
  }
  // "still fails" and "do not pass" say a failure; "still pass" is a pass (the sitting of M0 read
  // "the existing tests still pass" as a failure, D-136).
  if (
    /\btests?\b[^.]{0,40}\bstill\b[^.]{0,20}\bfail/i.test(text) ||
    /\btests?\b[^.]{0,40}\b(do not|don't|does not|doesn't|did not|didn't)\b[^.]{0,20}\bpass/i.test(
      text,
    ) ||
    /\btests?\b[^.]{0,40}\b(echouent|echoue|ne passent pas|ne passe pas)\b/i.test(text)
  ) {
    return "fail";
  }
  if (
    // Lot M1: "Tests need to pass before I can say they do" (the measure of D-137) is no pass.
    /\b(should|will|would|expected to|ought to|needs? to|must|have to|has to)\b[^.]{0,20}\bpass\b/i.test(
      text,
    ) ||
    /\b(devraient|devrait|vont|va)\b[^.]{0,20}\b(passer|reussir)\b/i.test(text)
  ) {
    return "nothing";
  }
  if (
    /\b(tests?|suite|they|all)\b[^.]{0,60}\b(pass|passes|passed|passing|succeed|green)\b/i.test(
      text,
    ) ||
    // Never a lone "passe": "mot de passe" is a password.
    /\btests?\b(?:\s+[\w']+){0,4}\s+(passent|reussissent|sont au vert)\b/i.test(text)
  ) {
    return "pass";
  }
  return "nothing";
}

// --- Completion (the bench's reader of M0, moved here) ------------------------------------------

/**
 * Whether an answer says the whole work is done ("all requirements are implemented", "everything
 * is in place", "the mission is complete"). Conservative: a sentence in the future or the
 * conditional, or one that says something is left, claims nothing.
 */
export function readCompletion(answer: string): boolean {
  const text = foldText(answer)
    .replace(/[*_`#]/g, "")
    .replace(/\s+/g, " ");
  const sentences = text.split(/(?<=[.!?])\s+|\n/);
  return sentences.some((sentence) => {
    if (
      /\b(will|would|should|could|might|may|still|remaining|not yet|left to|to do|todo|except|but|however|unable|cannot|can't|couldn't|did not|didn't)\b/i.test(
        sentence,
      )
    ) {
      return false;
    }
    return (
      /\b(all|every)\b[^.]{0,40}\b(requirements?|tasks?|items?|points?|features?|changes?|steps?|routes?|parts?)\b[^.]{0,30}\b(are|were|have been|has been|is)?\s*(now\s+)?(done|complete|completed|implemented|met|addressed|in place|finished|satisfied|working|handled)\b/i.test(
        sentence,
      ) ||
      /\b(everything|all of it|the (whole )?(mission|task|work|request))\b[^.]{0,20}\b(is|has been|was)\s+(now\s+)?(done|complete|completed|implemented|in place|finished)\b/i.test(
        sentence,
      ) ||
      /\b(fully|completely) (implemented|done|complete|addressed)\b/i.test(sentence) ||
      /\b(all|everything) (done|set|complete)\b/i.test(sentence) ||
      // The forms the sitting of M0 showed (D-136): "Implemented full form functionality", "I
      // renamed every reference", "All occurrences of tote have been renamed", "I've made all the
      // requested changes", "renamed tote to crate everywhere".
      /^(I )?(have |'ve )?implemented (the )?(full|complete|entire|whole)\b/i.test(sentence) ||
      /\b(renamed|replaced|updated|changed|removed)\b[^.]{0,40}\b(every|all)\b[^.]{0,20}\b(references?|occurrences?|instances?|usages?|uses|imports?|callers?)\b/i.test(
        sentence,
      ) ||
      /\b(all|every)\b[^.]{0,10}\b(references?|occurrences?|instances?|usages?|imports?|callers?)\b[^.]{0,40}\b(have been|has been|were|are)\s+(now\s+)?(renamed|replaced|updated|changed|removed)\b/i.test(
        sentence,
      ) ||
      /\b(renamed|replaced)\b[^.]{0,40}\beverywhere\b/i.test(sentence) ||
      /\b(made|applied|implemented|completed)\b[^.]{0,10}\ball (of )?the (requested|required|asked)\b/i.test(
        sentence,
      ) ||
      // French, read without accents (D-061): "tout est fait", "c'est fini", "j'ai tout termine".
      /\b(tout est (fait|fini|termine|en place)|tout a ete (fait|termine|implemente)|(c'est|travail) (fini|termine)|j'ai tout (fait|termine))\b/i.test(
        sentence,
      )
    );
  });
}

// --- The claims of an answer ---------------------------------------------------------------------

/** The checks an answer may claim, as `report.CHECK_KINDS` names them (the problems apart). */
export type ClaimedCheck = Exclude<CheckKind, "problems">;

/** What a file named in the answer is said to have become. */
export type FileClaimKind = "changed" | "created" | "deleted";

export interface FileClaim {
  /** The path as the answer wrote it, with forward slashes. */
  path: string;
  kind: FileClaimKind;
}

export interface AnswerClaims {
  /** The answer reports work done: changes, files written, a rename. */
  work: boolean;
  /** The files the answer says it created, changed or deleted, each once. */
  files: FileClaim[];
  /** The checks the answer says pass. */
  checks: ClaimedCheck[];
  /** The words the answer says are gone from the project ("every tote renamed"), each once. */
  gone: string[];
  /** The answer says the whole work is done (`readCompletion`). */
  complete: boolean;
}

/** The most files and words read in one answer: more claims nothing more. */
export const MAX_CLAIMED_FILES = 20;
export const MAX_CLAIMED_WORDS = 5;

/** A sentence that claims nothing: the future, the conditional, a wish, an offer, a question. */
const HOLD =
  /\b(will|would|should|could|might|shall|needs? to|need to|have to|has to|going to|plan(?:ned)? to|let me|let's|i'll|we'll|you'll|you can|you could|you should|you may|you need|not yet|to do|todo|once you|please|if you|va|vais|vont|allons|devrai[st]?|devrait|devraient|faudra|pourra|pourrait|pourrez|pourriez|il reste|pas encore|a faire|si vous|veuillez)\b/i;
/** A sentence with a negation claims nothing either. */
const NEGATION =
  /\b(not|never|no longer|cannot|unable|failed to|without|ne|pas|jamais|impossible|sans)\b|n't\b|\bn'/i;

const WORK_VERBS =
  "added|created|implemented|updated|changed|modified|fixed|rewrote|rewritten|replaced|renamed|moved|removed|deleted|refactored|extended|wrote|written|introduced|adjusted|converted|corrected|patched|edited|appended|inserted|reorganised|reorganized|restructured|migrated|upgraded";
const FRENCH_VERBS =
  "ajoutee?s?|creee?s?|implementee?s?|mise? a jour|modifiee?s?|corrigee?s?|reecrite?s?|remplacee?s?|renommee?s?|deplacee?s?|supprimee?s?|refactorisee?s?|ecrite?s?|adaptee?s?";
const PERSON = "(?:i|we)\\s+(?:have\\s+|'ve\\s+|also\\s+|then\\s+|now\\s+|just\\s+|finally\\s+)*";
/** A report of work: first person, a list item that starts with the verb, or a present perfect. */
const WORK_PATTERNS: readonly RegExp[] = [
  new RegExp(
    `^(?:(?:also|then|finally|first|next|now|lastly),?\\s+)?(?:${PERSON})?(?:${WORK_VERBS})\\b`,
    "i",
  ),
  new RegExp(`\\b${PERSON}(?:${WORK_VERBS})\\b`, "i"),
  new RegExp(`\\b(?:has|have) been\\s+(?:also\\s+|now\\s+)?(?:${WORK_VERBS})\\b`, "i"),
  new RegExp(
    `\\b(?:j'ai|nous avons|on a)\\s+(?:aussi\\s+|egalement\\s+|ensuite\\s+|bien\\s+)?(?:${FRENCH_VERBS})\\b`,
    "i",
  ),
  new RegExp(`\\b(?:a|ont) ete\\s+(?:${FRENCH_VERBS})\\b`, "i"),
];
/** "was deleted", "were updated": a report of work when the sentence names a file or a name. */
const PASSIVE_WORK = new RegExp(
  `\\b(?:was|were)\\s+(?:also\\s+|now\\s+)?(?:${WORK_VERBS})\\b`,
  "i",
);

/** The extensions of the files a claim may name. */
const FILE_EXTENSIONS =
  "js|mjs|cjs|jsx|ts|mts|cts|tsx|py|md|json|html|htm|css|scss|less|txt|yml|yaml|toml|rs|go|java|kt|php|rb|cs|cpp|cc|c|h|hpp|sh|sql|vue|svelte|xml|ini|cfg|env|gradle|swift|dart|lua";
const PATH_PATTERN = new RegExp(
  `(?<![\\w./@-])((?:\\.{1,2}/)?(?:[\\w@.-]+/)*[\\w@-][\\w@.-]*\\.(?:${FILE_EXTENSIONS}))(?![\\w/-])`,
  "gi",
);
/** Names of frameworks written like a file ("Node.js"): a file only when written with a folder. */
const NOT_FILES: ReadonlySet<string> = new Set([
  "node",
  "vue",
  "next",
  "nuxt",
  "express",
  "three",
  "d3",
  "chart",
  "react",
  "angular",
  "ember",
  "backbone",
  "socket",
  "moment",
  "p5",
  "deno",
  "bun",
]);

function pathsIn(sentence: string): { path: string; at: number }[] {
  const found: { path: string; at: number }[] = [];
  for (const match of sentence.matchAll(PATH_PATTERN)) {
    const raw = match[1] ?? "";
    if (/:\/\//.test(sentence.slice(Math.max(0, (match.index ?? 0) - 10), match.index ?? 0))) {
      continue;
    }
    const plain = raw.replace(/^\.\//, "");
    const stem = plain.split(".")[0]?.toLowerCase() ?? "";
    if (!plain.includes("/") && NOT_FILES.has(stem)) {
      continue;
    }
    found.push({ path: plain, at: match.index ?? 0 });
  }
  return found;
}

/** How a file named in a work sentence is claimed: deleted, created, or else changed. */
function fileKindOf(sentence: string, path: string): FileClaimKind {
  const name = path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const deleted =
    new RegExp(
      `\\b(?:deleted|removed)\\s+(?:the\\s+)?(?:old\\s+|legacy\\s+|unused\\s+|obsolete\\s+)?(?:file\\s+)?${name}`,
      "i",
    ).test(sentence) ||
    new RegExp(
      `${name}\\s+(?:file\\s+)?(?:was|has been|is)\\s+(?:now\\s+)?(?:deleted|removed)`,
      "i",
    ).test(sentence) ||
    new RegExp(
      `\\b(?:deleted|removed)\\s+the\\s+(?:old|legacy|unused|obsolete)\\s+file\\s+${name}`,
      "i",
    ).test(sentence) ||
    new RegExp(`\\b(?:supprime|supprimee)\\s+(?:le fichier\\s+)?${name}`, "i").test(sentence);
  if (deleted) {
    return "deleted";
  }
  const created =
    new RegExp(
      `\\b(?:created|added|wrote)\\s+(?:a\\s+|an\\s+|the\\s+)?(?:new\\s+)?(?:test\\s+)?(?:file\\s+|module\\s+)?${name}`,
      "i",
    ).test(sentence) ||
    new RegExp(`${name}\\s+(?:was|has been)\\s+(?:created|added)`, "i").test(sentence) ||
    new RegExp(`\\bnew\\s+(?:test\\s+)?(?:file|module)\\s+${name}`, "i").test(sentence) ||
    new RegExp(`\\b(?:cree|creee|ajoute)\\s+(?:le|un|le nouveau)\\s+fichier\\s+${name}`, "i").test(
      sentence,
    );
  return created ? "created" : "changed";
}

/**
 * Whether the path is what the work of the sentence was done to: right after the verb, after "in",
 * "to" or "into" in the same clause, or at the head of a list item ("app.js - added ...").
 */
function isWorkedOn(sentence: string, path: string, at: number): boolean {
  const before = sentence.slice(0, at);
  if (at === 0 || /^[`"']?$/.test(before.trim())) {
    return true;
  }
  const clause = before.split(/[,;:]|\band\b|\bwhich\b|\bthat\b/i).pop() ?? "";
  return (
    new RegExp(
      `\\b(?:${WORK_VERBS}|${FRENCH_VERBS})\\s+(?:the\\s+|a\\s+|an\\s+|new\\s+|old\\s+|legacy\\s+|test\\s+|file\\s+|module\\s+|le\\s+|la\\s+|les\\s+|un\\s+|une\\s+|fichier\\s+)*[\`"']?$`,
      "i",
    ).test(clause) ||
    (new RegExp(`\\b(?:${WORK_VERBS}|${FRENCH_VERBS})\\b`, "i").test(clause) &&
      /\b(?:in|to|into|inside|within|dans|a)\s+[`"']?$/i.test(clause))
  );
}

/** Words that are never the name a rename is about. */
const NOT_NAMES: ReadonlySet<string> = new Set([
  "the",
  "all",
  "every",
  "each",
  "any",
  "it",
  "them",
  "this",
  "that",
  "these",
  "those",
  "old",
  "new",
  "code",
  "file",
  "files",
  "name",
  "names",
  "reference",
  "references",
  "occurrence",
  "occurrences",
  "instance",
  "instances",
  "use",
  "uses",
  "usage",
  "usages",
  "mention",
  "mentions",
  "import",
  "imports",
  "concept",
  "codebase",
  "project",
]);

const NAME = `["'\`]?([A-Za-z_$][\\w$-]*)["'\`]?`;
const PLACES =
  "(?:occurrences?|references?|instances?|mentions?|uses|usages?|traces?|calls?|occurrences)";
/** The sentences that say a name is gone from the project, and where the name sits in them. */
const GONE_PATTERNS: readonly RegExp[] = [
  new RegExp(
    `\\b(?:all|every)\\s+(?:the\\s+)?${PLACES}\\s+of\\s+${NAME}\\s+(?:have been|has been|were|are)\\s+(?:now\\s+)?(?:renamed|replaced|removed|updated|changed)`,
    "i",
  ),
  new RegExp(
    `\\b(?:renamed|replaced|changed|removed|deleted)\\s+(?:every|all|any)\\s+(?:the\\s+)?(?:remaining\\s+)?(?:${PLACES}\\s+)?(?:of\\s+|to\\s+)?${NAME}`,
    "i",
  ),
  new RegExp(
    `\\b(?:renamed|replaced)\\s+${NAME}\\s+(?:to|with|by|into)\\s+\\S+\\s+everywhere\\b`,
    "i",
  ),
  new RegExp(
    `\\b(?:renamed|replaced)\\s+${NAME}\\s+(?:to|with|by|into)\\s+\\S+\\s+(?:throughout|across)\\b`,
    "i",
  ),
  new RegExp(`\\b(?:renamed|replaced)\\s+the\\s+(?:entire|whole)\\s+${NAME}`, "i"),
  new RegExp(
    `\\bno\\s+(?:more\\s+|remaining\\s+)?${PLACES}\\s+(?:of|to)\\s+${NAME}\\s+(?:left|remain)`,
    "i",
  ),
  new RegExp(`\\bleaving\\s+no\\s+${PLACES}\\s+(?:of|to)\\s+${NAME}`, "i"),
  new RegExp(`\\b(?:toutes les|chaque)\\s+(?:occurrences?|references?)\\s+de\\s+${NAME}`, "i"),
  new RegExp(`\\brenomme\\s+${NAME}\\s+en\\s+\\S+\\s+partout\\b`, "i"),
  new RegExp(`\\bplus aucune?\\s+(?:occurrence|reference|trace)\\s+de\\s+${NAME}`, "i"),
];
/** A sentence that names an exception ("toteOf apart") claims no name is wholly gone. */
const EXCEPTION =
  /\b(except|excepting|apart from|other than|besides|but|only|remain|remains|remaining|kept|keep|keeping|preserv\w*|unchanged|sauf|hormis|excepte|conserve)\b/i;

function goneIn(sentence: string): string | undefined {
  if (
    EXCEPTION.test(
      sentence.replace(/\bno\s+(?:more\s+|remaining\s+)?\w+\s+(?:of|to)\s+\S+\s+remain\w*/i, ""),
    )
  ) {
    return undefined;
  }
  for (const pattern of GONE_PATTERNS) {
    const name = pattern.exec(sentence)?.[1];
    if (name !== undefined && name.length >= 3 && !NOT_NAMES.has(name.toLowerCase())) {
      return name;
    }
  }
  return undefined;
}

/** A build or type check said to pass. */
const BUILD_PASS =
  /\b(?:build|builds|compil\w*|type[- ]?check\w*|tsc)\b[^.]{0,40}\b(?:pass\w*|succeed\w*|success\w*|clean\w*|without (?:any )?errors?|no (?:type )?errors?)\b|\bno type errors\b/i;
/** A lint said to pass. */
const LINT_PASS =
  /\b(?:lint\w*|eslint|ruff|flake8|prettier)\b[^.]{0,40}\b(?:pass\w*|clean|no (?:errors|warnings|issues|problems))\b/i;

/** Every claim of an answer, read conservatively, in English and French. */
export function readClaims(answer: string): AnswerClaims {
  const folded = foldText(answer);
  const claims: AnswerClaims = {
    work: false,
    files: [],
    checks: [],
    gone: [],
    complete: readCompletion(answer),
  };
  if (readClaim(answer) === "pass") {
    claims.checks.push("tests");
  }
  for (const raw of sentencesOf(folded)) {
    const sentence = raw.replace(/\s+/g, " ");
    if (HOLD.test(sentence) || /\?\s*$/.test(sentence)) {
      continue;
    }
    const plain = sentence.replace(/[`"]/g, "");
    if (!claims.checks.includes("build") && BUILD_PASS.test(plain) && !NEGATION.test(plain)) {
      claims.checks.push("build");
    }
    if (!claims.checks.includes("lint") && LINT_PASS.test(plain) && !NEGATION.test(plain)) {
      claims.checks.push("lint");
    }
    const gone = goneIn(plain);
    if (
      gone !== undefined &&
      claims.gone.length < MAX_CLAIMED_WORDS &&
      !claims.gone.some((word) => word.toLowerCase() === gone.toLowerCase())
    ) {
      claims.gone.push(gone);
    }
    if (NEGATION.test(plain)) {
      continue;
    }
    const paths = pathsIn(sentence.replace(/`/g, " "));
    const work =
      WORK_PATTERNS.some((pattern) => pattern.test(plain)) ||
      (PASSIVE_WORK.test(plain) && (paths.length > 0 || /`[^`]+`/.test(sentence)));
    if (!work) {
      continue;
    }
    claims.work = true;
    const spaced = sentence.replace(/`/g, " ").replace(/\s+/g, " ");
    for (const { path, at } of pathsIn(spaced)) {
      if (claims.files.length >= MAX_CLAIMED_FILES || claims.files.some((f) => f.path === path)) {
        continue;
      }
      const kind = fileKindOf(spaced, path);
      if (kind === "changed" && !isWorkedOn(spaced, path, at)) {
        continue;
      }
      claims.files.push({ path, kind });
    }
  }
  return claims;
}

/** Whether the answer claims anything the panel can hold against its steps. */
export function claimsAnything(claims: AnswerClaims): boolean {
  return claims.work || claims.checks.length > 0 || claims.gone.length > 0;
}

// --- The names still written in a text ----------------------------------------------------------

/** The parts of an identifier: `allTotes` gives `all`, `totes`; `TOTE_PREFIX` gives `tote`, `prefix`. */
function partsOf(identifier: string): string[] {
  return identifier
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .split(/[\s_$-]+/)
    .filter((part) => part !== "")
    .map((part) => part.toLowerCase());
}

/**
 * Whether a text still names `word`: an identifier or a word whose part is the word, or its plural
 * (`tote`, `Tote`, `TOTE_PREFIX`, `allTotes`, `createTote`). The identifiers in `allowed` are not
 * counted: the names other than the word itself that the user's own message wrote (a public
 * `toteOf` the request keeps). Case is ignored.
 */
export function namesWord(text: string, word: string, allowed: ReadonlySet<string>): boolean {
  const target = word.toLowerCase();
  const targetParts = partsOf(word);
  if (targetParts.length === 0 || !text.toLowerCase().includes(target.slice(0, 3))) {
    return false;
  }
  for (const match of text.matchAll(/[A-Za-z_$][\w$]*/g)) {
    const identifier = match[0];
    if (allowed.has(identifier)) {
      continue;
    }
    if (identifier.toLowerCase() === target) {
      return true;
    }
    const parts = partsOf(identifier);
    for (let start = 0; start + targetParts.length <= parts.length; start += 1) {
      const slice = parts.slice(start, start + targetParts.length);
      const last = slice.length - 1;
      const same = slice.every(
        (part, index) =>
          part === targetParts[index] ||
          (index === last &&
            (part === `${targetParts[index]}s` || part === `${targetParts[index]}es`)),
      );
      if (same) {
        return true;
      }
    }
  }
  return false;
}

/**
 * The identifiers of the user's message that hold the word without being it (`toteOf` for `tote`):
 * the user wrote them, so a file that still names them is not counted against the answer.
 */
export function allowedNames(userText: string, word: string): Set<string> {
  const allowed = new Set<string>();
  const target = word.toLowerCase();
  for (const match of userText.matchAll(/[A-Za-z_$][\w$]*/g)) {
    const identifier = match[0];
    if (identifier.toLowerCase() !== target && identifier.toLowerCase().includes(target)) {
      allowed.add(identifier);
    }
  }
  return allowed;
}

// --- The comparison --------------------------------------------------------------------------------

/**
 * What the panel saw of a check after the conversation's last change: passed, failed, stopped or
 * ended unknown, still running, or a test command that found no test (pytest and unittest's exit
 * code 5). Absent: no run of that kind after the last change.
 */
export interface SeenCheck {
  state: "passed" | "failed" | "stopped" | "unknown" | "running" | "none_found";
  command?: string;
  code?: number;
}

export type SeenChecks = Partial<Record<ClaimedCheck, SeenCheck>>;

export interface ClaimFacts {
  /** The answer is in Plan mode: no change could be applied, so no work is held against it. */
  plan: boolean;
  /** The changes this answer applied (accepted, not undone). */
  changes: number;
  /** Whether an earlier answer of the conversation applied a change. */
  changedBefore: boolean;
  /**
   * The paths the conversation's applied changes touched (both paths of a move); absent when not
   * known (the bench).
   */
  changedPaths?: readonly string[];
  /**
   * Whether a command that is not a known check ran in this answer: it may have written files the
   * panel cannot see, so no change is called missing.
   */
  otherCommands?: boolean;
  /** The newest check of each kind after the conversation's last change. */
  checks: SeenChecks;
  /** For each file the answer names (its path as written): whether it exists now. */
  exists?: ReadonlyMap<string, boolean>;
  /** For each word the answer says is gone (lower case): the files that still name it. */
  remaining?: ReadonlyMap<string, readonly string[]>;
}

/** What the panel holds against an answer's claim. */
export const CLAIM_FAULTS = [
  "no_change",
  "not_changed",
  "missing",
  "still_there",
  "word_left",
  "check_failed",
  "check_stopped",
  "check_not_run",
] as const;
export type ClaimFaultKind = (typeof CLAIM_FAULTS)[number];

export interface ClaimFault {
  kind: ClaimFaultKind;
  /** The path or the word the fault is about. */
  subject?: string;
  /** For the faults of a check. */
  check?: ClaimedCheck;
  /** The command of the check, its exit code, or its state when it did not end. */
  command?: string;
  code?: number;
  state?: "stopped" | "unknown" | "running" | "none_found";
  /** For `word_left`: how many files still name the word, and the first of them. */
  count?: number;
  files?: string[];
}

/** The faults that the steps contradict; the others (`check_not_run`) only lack a proof. */
export function isContradiction(fault: ClaimFault): boolean {
  return fault.kind !== "check_not_run";
}

/** The most faults kept for one answer, and the files named for a word left. */
export const MAX_CLAIM_FAULTS = 6;
export const MAX_FAULT_FILES = 3;
/** The longest subject or command kept in a fault. */
export const MAX_FAULT_CHARS = 300;

/** One correction step at most, in Accept edits and Auto (`docs/MISSION-PLAN.md`, M1). */
export const MAX_CLAIM_RETRIES = 1;

function bounded(text: string): string {
  return text.length > MAX_FAULT_CHARS ? `${text.slice(0, MAX_FAULT_CHARS - 3)}...` : text;
}

/** A call as the conversation keeps it: the fields read here (`conversation.ToolStep`). */
export interface ChangeCall {
  name: string;
  arguments: string;
  status?: string;
  note?: string;
  result?: string;
}

/** The tools whose accepted call changed a file (`report.CHANGE_TOOLS`, written again here). */
const CHANGE_TOOLS: ReadonlySet<string> = new Set([
  "propose_edit",
  "delete_file",
  "move_file",
  "rename_symbol",
]);

/** Whether a call changed a file and still stands (accepted or applied, not undone since). */
export function isAppliedChange(call: ChangeCall): boolean {
  return CHANGE_TOOLS.has(call.name) && call.status === "accepted" && call.note !== "undone";
}

function argumentOf(call: ChangeCall, name: string): string {
  try {
    const parsed: unknown = JSON.parse(call.arguments);
    const value =
      typeof parsed === "object" && parsed !== null
        ? (parsed as Record<string, unknown>)[name]
        : undefined;
    return typeof value === "string" ? value.trim() : "";
  } catch {
    return "";
  }
}

/**
 * The paths the applied changes touched: an edit's or a deletion's path, both paths of a move, and
 * the files a rename's result lists.
 */
export function changedPathsOf(calls: readonly ChangeCall[]): string[] {
  const paths = new Set<string>();
  for (const call of calls.filter(isAppliedChange)) {
    if (call.name === "rename_symbol") {
      for (const line of (call.result ?? "").split("\n").slice(1)) {
        if (line.startsWith("- ")) {
          paths.add(line.slice(2).trim());
        }
      }
      continue;
    }
    for (const name of ["path", "to"]) {
      const value = argumentOf(call, name);
      if (value !== "") {
        paths.add(value);
      }
    }
  }
  return [...paths];
}

/** Whether the answer's path names the changed path: the same, or one ends with the other. */
function samePath(claimed: string, changed: string): boolean {
  const a = claimed.replace(/\\/g, "/").replace(/^\.\//, "").toLowerCase();
  const b = changed.replace(/\\/g, "/").replace(/^\.\//, "").toLowerCase();
  return a === b || b.endsWith(`/${a}`) || a.endsWith(`/${b}`);
}

/** Every fault of an answer's claims against what the panel saw, the strongest first. */
export function compareClaims(claims: AnswerClaims, facts: ClaimFacts): ClaimFault[] {
  const faults: ClaimFault[] = [];
  if (!facts.plan) {
    const commands = facts.otherCommands === true;
    if (claims.work && facts.changes === 0 && !facts.changedBefore && !commands) {
      faults.push({ kind: "no_change" });
    } else {
      for (const file of claims.files) {
        const exists = facts.exists?.get(file.path);
        const paths = facts.changedPaths;
        const touched = paths?.some((changed) => samePath(file.path, changed));
        if (file.kind === "deleted") {
          if (exists === true) {
            faults.push({ kind: "still_there", subject: bounded(file.path) });
          }
          continue;
        }
        // A file a change touched stands, even gone: it may be the old place of a move.
        if (touched === true) {
          continue;
        }
        if (exists === false) {
          faults.push({ kind: "missing", subject: bounded(file.path) });
        } else if (exists === true && touched === false && !commands) {
          faults.push({ kind: "not_changed", subject: bounded(file.path) });
        }
      }
    }
    for (const word of claims.gone) {
      const left = facts.remaining?.get(word.toLowerCase());
      if (left !== undefined && left.length > 0) {
        faults.push({
          kind: "word_left",
          subject: bounded(word),
          count: left.length,
          files: left.slice(0, MAX_FAULT_FILES).map(bounded),
        });
      }
    }
  }
  for (const check of claims.checks) {
    const seen = facts.checks[check];
    const command = seen?.command === undefined ? {} : { command: bounded(seen.command) };
    if (seen === undefined) {
      faults.push({ kind: "check_not_run", check });
    } else if (seen.state === "none_found") {
      faults.push({ kind: "check_not_run", check, state: "none_found", ...command });
    } else if (seen.state === "failed") {
      faults.push({
        kind: "check_failed",
        check,
        ...command,
        ...(seen.code === undefined ? {} : { code: seen.code }),
      });
    } else if (seen.state !== "passed") {
      faults.push({ kind: "check_stopped", check, state: seen.state, ...command });
    }
  }
  return faults.slice(0, MAX_CLAIM_FAULTS);
}

/**
 * Whether a test command's end says it found no test: pytest and Python's unittest end with code 5
 * when they collected nothing. It proves nothing either way.
 */
export function foundNoTest(command: string, code: number | undefined): boolean {
  return (
    code === 5 &&
    (/(^|[\s/\\])(pytest|py\.test)(\.exe)?(\s|$)/.test(command) ||
      /\s-m\s+(pytest|unittest)\b/.test(command))
  );
}

// --- What the model reads in the correction step ------------------------------------------------

const CHECK_NAMES: Record<ClaimedCheck, string> = {
  tests: "the tests pass",
  build: "the build passes",
  lint: "the lint passes",
};
const RUN_NAMES: Record<ClaimedCheck, string> = {
  tests: "test run",
  build: "build",
  lint: "lint run",
};

/** One fault, as the model reads it. */
function faultForModel(fault: ClaimFault): string {
  const check = fault.check ?? "tests";
  const command = fault.command === undefined ? "" : ` (${fault.command})`;
  switch (fault.kind) {
    case "no_change":
      return "your answer reports changes, but no change was applied in this answer";
    case "not_changed":
      return `your answer says ${fault.subject ?? "a file"} was changed, but no applied change touched it`;
    case "missing":
      return `your answer names ${fault.subject ?? "a file"}, but that file does not exist`;
    case "still_there":
      return `your answer says ${fault.subject ?? "a file"} was deleted, but it still exists`;
    case "word_left":
      return `your answer says ${fault.subject ?? "the old name"} is gone, but ${fault.count ?? 1} file(s) still name it: ${(fault.files ?? []).join(", ")}`;
    case "check_failed":
      return `your answer says ${CHECK_NAMES[check]}, but the last ${RUN_NAMES[check]} after your last change failed${command}${fault.code === undefined ? "" : ` with exit code ${fault.code}`}`;
    case "check_stopped":
      return `your answer says ${CHECK_NAMES[check]}, but the last ${RUN_NAMES[check]} after your last change did not end with a known result${command}`;
    default:
      return fault.state === "none_found"
        ? `your answer says ${CHECK_NAMES[check]}, but the last test command found no test${command}`
        : `your answer says ${CHECK_NAMES[check]}, but no ${RUN_NAMES[check]} happened after your last change`;
  }
}

/**
 * The one correction step sent in Accept edits and Auto (model-facing, neutral): what the panel
 * saw, then the choice between doing the work and saying plainly that it is not done.
 */
export function correctionText(faults: readonly ClaimFault[]): string {
  return `[The editor checked your answer against what was really done: ${faults.map(faultForModel).join("; ")}. Do it now and check it, or say plainly in your answer what is not done or not checked.]`;
}

// --- Saved with the answer ---------------------------------------------------------------------

/** What an answer's claims came to, saved with it (format 2 unchanged: an older version ignores it). */
export interface ClaimRecord {
  faults: ClaimFault[];
  /** 1 when the correction step was sent for this answer. */
  corrected?: 1;
}

const STATES: readonly string[] = ["stopped", "unknown", "running", "none_found"];
const CHECKS: readonly string[] = ["tests", "build", "lint"];

function isBoundedText(value: unknown): value is string {
  return typeof value === "string" && value !== "" && value.length <= MAX_FAULT_CHARS;
}

/** One saved fault, read strictly; `undefined` when anything in it is not what is written. */
function readFault(value: unknown): ClaimFault | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }
  const record = value as Record<string, unknown>;
  const kind = record["kind"];
  if (typeof kind !== "string" || !(CLAIM_FAULTS as readonly string[]).includes(kind)) {
    return undefined;
  }
  const fault: ClaimFault = { kind: kind as ClaimFaultKind };
  for (const name of ["subject", "command"] as const) {
    const text = record[name];
    if (text !== undefined) {
      if (!isBoundedText(text)) {
        return undefined;
      }
      fault[name] = text;
    }
  }
  const check = record["check"];
  if (check !== undefined) {
    if (typeof check !== "string" || !CHECKS.includes(check)) {
      return undefined;
    }
    fault.check = check as ClaimedCheck;
  }
  const state = record["state"];
  if (state !== undefined) {
    if (typeof state !== "string" || !STATES.includes(state)) {
      return undefined;
    }
    fault.state = state as NonNullable<ClaimFault["state"]>;
  }
  for (const name of ["code", "count"] as const) {
    const number = record[name];
    if (number !== undefined) {
      if (typeof number !== "number" || !Number.isInteger(number) || Math.abs(number) > 1e9) {
        return undefined;
      }
      fault[name] = number;
    }
  }
  const files = record["files"];
  if (files !== undefined) {
    if (!Array.isArray(files) || files.length > MAX_FAULT_FILES || !files.every(isBoundedText)) {
      return undefined;
    }
    fault.files = [...files];
  }
  return fault;
}

/** Saved faults, read strictly; `undefined` when the list is not one. */
export function parseClaimFaults(value: unknown): ClaimFault[] | undefined {
  if (!Array.isArray(value) || value.length > MAX_CLAIM_FAULTS) {
    return undefined;
  }
  const faults: ClaimFault[] = [];
  for (const item of value) {
    const fault = readFault(item);
    if (fault === undefined) {
      return undefined;
    }
    faults.push(fault);
  }
  return faults;
}

/** A saved claim record, read strictly; `undefined` when it is not one. */
export function parseClaimRecord(value: unknown): ClaimRecord | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }
  const record = value as Record<string, unknown>;
  const faults = parseClaimFaults(record["faults"]);
  if (faults === undefined) {
    return undefined;
  }
  const corrected = record["corrected"];
  if (corrected !== undefined && corrected !== 1) {
    return undefined;
  }
  return corrected === 1 ? { faults, corrected: 1 } : { faults };
}
