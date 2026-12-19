/**
 * Lot P5c (D-075): the changes of a proposed edit, one by one. Pure.
 *
 * An edit is cut into its changes, the groups of lines it adds, removes or replaces, with at least
 * one unchanged line between two of them. The user keeps or refuses each, or corrects the text in
 * the diff; what is applied is the text those choices leave, as one edit, so that Undo, the
 * checkpoints and the checks made before writing stay those of a whole edit. Accepting a change
 * only marks it and refusing it takes it out of the text: nothing is written before the edit
 * itself is accepted (the reference's rule).
 *
 * The session's changes are put together here too: what each file was before the conversation's
 * first edit, from the undo records kept with it.
 */
import { planRecordUndo, type AppliedEdit } from "./modes";

/** An edit of more changes than this is reviewed as one change (the reference's bound). */
export const MAX_CHANGES = 100;
/**
 * Two texts further apart than this many added and removed lines are compared no further: what
 * lies between their common start and end is then one change. It bounds the time and the memory.
 */
export const MAX_DIFF_EDITS = 2000;

/** One group of lines: what it replaces in the text before, and what it puts there. */
export interface Change {
  /** Where the replaced lines start and end, in characters of the text before. */
  start: number;
  end: number;
  newText: string;
  /** The first replaced line (1-based), or the line the added ones come before. */
  line: number;
  /** How many lines it takes out, and how many it puts in. */
  removed: number;
  added: number;
}

/** The lines of a text, each with its own line end (the last one may have none). */
function linesOf(text: string): string[] {
  const lines: string[] = [];
  let from = 0;
  while (from < text.length) {
    const at = text.indexOf("\n", from);
    const to = at < 0 ? text.length : at + 1;
    lines.push(text.slice(from, to));
    from = to;
  }
  return lines;
}

/**
 * The pairs of equal lines of the shortest edit between two lists (Myers), in order, or
 * `undefined` when it takes more than `MAX_DIFF_EDITS` lines.
 */
function matches(a: readonly number[], b: readonly number[]): [number, number][] | undefined {
  const most = Math.min(a.length + b.length, MAX_DIFF_EDITS);
  const offset = most + 1;
  const reach = new Int32Array(2 * most + 3);
  const trace: Int32Array[] = [];
  for (let d = 0; d <= most; d += 1) {
    for (let k = -d; k <= d; k += 2) {
      const below = reach[offset + k + 1] ?? 0;
      const left = reach[offset + k - 1] ?? 0;
      let x = k === -d || (k !== d && left < below) ? below : left + 1;
      let y = x - k;
      while (x < a.length && y < b.length && a[x] === b[y]) {
        x += 1;
        y += 1;
      }
      reach[offset + k] = x;
      if (x >= a.length && y >= b.length) {
        return walkBack(trace, d, a.length, b.length);
      }
    }
    trace.push(reach.slice(offset - d, offset + d + 1));
  }
  return undefined;
}

function walkBack(
  trace: readonly Int32Array[],
  edits: number,
  endX: number,
  endY: number,
): [number, number][] {
  const pairs: [number, number][] = [];
  let x = endX;
  let y = endY;
  for (let d = edits; d > 0; d -= 1) {
    const before = trace[d - 1] as Int32Array;
    const at = (k: number): number => before[k + d - 1] ?? 0;
    const k = x - y;
    const from = k === -d || (k !== d && at(k - 1) < at(k + 1)) ? k + 1 : k - 1;
    const fromX = at(from);
    const fromY = fromX - from;
    while (x > fromX && y > fromY) {
      x -= 1;
      y -= 1;
      pairs.push([x, y]);
    }
    x = fromX;
    y = fromY;
  }
  while (x > 0 && y > 0) {
    x -= 1;
    y -= 1;
    pairs.push([x, y]);
  }
  return pairs.reverse();
}

/** The changes from a text to another, in order; none when they are equal. */
export function changesOf(before: string, after: string): Change[] {
  if (before === after) {
    return [];
  }
  const a = linesOf(before);
  const b = linesOf(after);
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) {
    head += 1;
  }
  let tail = 0;
  while (
    tail < a.length - head &&
    tail < b.length - head &&
    a[a.length - 1 - tail] === b[b.length - 1 - tail]
  ) {
    tail += 1;
  }
  // Lines become numbers, so that two long lines are compared once.
  const numbers = new Map<string, number>();
  const numberOf = (line: string): number => {
    const known = numbers.get(line);
    if (known !== undefined) {
      return known;
    }
    numbers.set(line, numbers.size);
    return numbers.size - 1;
  };
  const pairs = matches(
    a.slice(head, a.length - tail).map(numberOf),
    b.slice(head, b.length - tail).map(numberOf),
  );
  const changes: Change[] = [];
  let lineA = head;
  let lineB = head;
  let start = a.slice(0, head).reduce((sum, line) => sum + line.length, 0);
  const closeAt = (toA: number, toB: number): void => {
    const end = start + a.slice(lineA, toA).reduce((sum, line) => sum + line.length, 0);
    if (toA > lineA || toB > lineB) {
      changes.push({
        start,
        end,
        newText: b.slice(lineB, toB).join(""),
        line: lineA + 1,
        removed: toA - lineA,
        added: toB - lineB,
      });
    }
    start = end + (a[toA]?.length ?? 0);
    lineA = toA + 1;
    lineB = toB + 1;
  };
  for (const [x, y] of pairs ?? []) {
    closeAt(head + x, head + y);
  }
  closeAt(a.length - tail, b.length - tail);
  return changes;
}

/** The text with these changes made (in order, none over another). */
export function withChanges(before: string, changes: readonly Change[]): string {
  const parts: string[] = [];
  let at = 0;
  for (const change of changes) {
    parts.push(before.slice(at, change.start), change.newText);
    at = change.end;
  }
  parts.push(before.slice(at));
  return parts.join("");
}

/** The one replacement that turns a text into another: what lies between their common ends. */
export function replacementOf(
  from: string,
  to: string,
): { start: number; end: number; text: string } {
  const most = Math.min(from.length, to.length);
  let start = 0;
  while (start < most && from[start] === to[start]) {
    start += 1;
  }
  let tail = 0;
  while (tail < most - start && from[from.length - 1 - tail] === to[to.length - 1 - tail]) {
    tail += 1;
  }
  return { start, end: from.length - tail, text: to.slice(start, to.length - tail) };
}

function sameChange(a: Change, b: Change): boolean {
  return a.start === b.start && a.end === b.end && a.newText === b.newText;
}

/**
 * Whether two changes stand at the same place, so that one takes the other's: they replace a line
 * in common, or one adds lines at the edge of the other. Two neighbour lines are two places.
 */
function touches(a: Change, b: Change): boolean {
  return a.start === a.end || b.start === b.end
    ? a.start <= b.end && b.start <= a.end
    : a.start < b.end && b.start < a.end;
}

/**
 * A text with the line ends of the file it goes in: those of a file whose every line ends with
 * CR LF become CR LF. The model reads and writes plain line ends, and the editor would change them
 * by itself when it applies the edit: the text noted for Undo would then not be the file's.
 */
export function withLineEndsOf(file: string | undefined, text: string): string {
  if (file === undefined || !file.includes("\r\n") || /(^|[^\r])\n/.test(file)) {
    return text;
  }
  return text.replace(/\r?\n/g, "\r\n");
}

// --- The review of a proposed edit ---------------------------------------------------------------

/** `open`: not looked at (it will be applied); `kept`: accepted; `refused`: it will not be. */
export type ChangeState = "open" | "kept" | "refused";

export interface ReviewChange extends Change {
  /** Its number in this review, which a click names; never given to another change. */
  id: number;
  state: ChangeState;
  /** The user's own correction: the model did not propose it so. */
  own?: true;
}

/** A proposed edit as the user reviews it: the text it starts from, and what became of it. */
export interface Review {
  readonly before: string;
  readonly proposed: string;
  /** In the order of the text; a refused change stands at the place it had. */
  changes: ReviewChange[];
  nextId: number;
}

/** The changes to review between two texts: past the bound they are one. */
function reviewedChanges(before: string, after: string): Change[] {
  const changes = changesOf(before, after);
  const first = changes[0];
  const last = changes[changes.length - 1];
  if (changes.length <= MAX_CHANGES || first === undefined || last === undefined) {
    return changes;
  }
  const whole = withChanges(before, changes);
  const removed = linesOf(before.slice(first.start, last.end)).length;
  return [
    {
      start: first.start,
      end: last.end,
      newText: whole.slice(first.start, whole.length - (before.length - last.end)),
      line: first.line,
      removed,
      added: removed + changes.reduce((sum, each) => sum + each.added - each.removed, 0),
    },
  ];
}

export function startReview(before: string, proposed: string): Review {
  const changes = reviewedChanges(before, proposed).map((change, index) => ({
    ...change,
    id: index + 1,
    state: "open" as const,
  }));
  return { before, proposed, changes, nextId: changes.length + 1 };
}

/** The changes that will be applied. */
export function activeChanges(review: Review): ReviewChange[] {
  return review.changes.filter((change) => change.state !== "refused");
}

/**
 * The first line of each change in the text as the choices leave it, by the change's number; a
 * refused one has the line its own lines now stand at.
 */
export function changePlaces(review: Review): Map<number, number> {
  const places = new Map<number, number>();
  let shift = 0;
  for (const change of review.changes) {
    places.set(change.id, change.line + shift);
    shift += change.state === "refused" ? 0 : change.added - change.removed;
  }
  return places;
}

/** The change at a line (1-based) of that text: the one whose lines hold it. */
export function changeAtLine(review: Review, line: number): ReviewChange | undefined {
  const places = changePlaces(review);
  return activeChanges(review).find((change) => {
    const first = places.get(change.id) ?? change.line;
    // Lines taken out leave nothing to stand on: the line before and the one after name them.
    return change.added === 0
      ? line === first || line === first - 1
      : line >= first && line < first + change.added;
  });
}

/** The text as the choices made so far leave it: what Accept applies. */
export function reviewedText(review: Review): string {
  return withChanges(review.before, activeChanges(review));
}

/** Whether there is a choice to offer: an edit of one change is accepted or rejected whole. */
export function isReviewable(review: Review): boolean {
  return (
    review.changes.length > 1 ||
    review.changes.some((change) => change.state === "refused" || change.own === true)
  );
}

/**
 * Keeps or refuses a change by its number; a refused one can be taken back. Returns whether
 * anything changed: an unknown number, or the state it already has, changes nothing.
 */
export function decideChange(
  review: Review,
  id: number,
  state: Exclude<ChangeState, "open">,
): boolean {
  const change = review.changes.find((each) => each.id === id);
  if (change === undefined || change.state === state) {
    return false;
  }
  change.state = state;
  return true;
}

/**
 * The text the user typed in the diff: the changes are read again from it. A change still there
 * keeps its number and its state; one the model proposed whose lines read as before is refused,
 * however the user took it out (the editor's own arrow beside a change does it too); and one the
 * model did not propose is the user's own. Returns whether anything changed.
 */
export function setReviewedText(review: Review, text: string): boolean {
  if (text === reviewedText(review)) {
    return false;
  }
  // The changes proposed, with the numbers the review started with.
  const original = startReview(review.before, review.proposed).changes;
  const known = [...review.changes, ...original];
  const active = reviewedChanges(review.before, text).map((change): ReviewChange => {
    const same = known.find((each) => sameChange(each, change));
    const own = !original.some((each) => sameChange(each, change));
    let id = same?.id;
    if (id === undefined) {
      id = review.nextId;
      review.nextId += 1;
    }
    return {
      ...change,
      id,
      state: same?.state === "kept" ? "kept" : "open",
      ...(own ? { own: true as const } : {}),
    };
  });
  const refused = original
    .filter((change) => !active.some((each) => touches(each, change)))
    .map((change) => ({ ...change, state: "refused" as const }));
  review.changes = [...active, ...refused].sort((a, b) => a.start - b.start || a.end - b.end);
  return true;
}

/** The fields of an edit that the review may change. */
export interface EditText {
  kind: "create" | "edit";
  before: string;
  after: string;
  start: number;
  end: number;
  newText: string;
}

/**
 * The edit to apply once the user accepted: the very one proposed when nothing was refused or
 * corrected; otherwise one that replaces the range from the first change left to the last;
 * `undefined` when nothing of it is left.
 */
export function reviewedEdit<T extends EditText>(edit: T, review: Review): T | undefined {
  const after = reviewedText(review);
  if (after === edit.after) {
    return edit;
  }
  if (edit.kind === "create") {
    return { ...edit, after, start: 0, end: 0, newText: after };
  }
  const active = activeChanges(review);
  const first = active[0];
  const last = active[active.length - 1];
  if (after === edit.before || first === undefined || last === undefined) {
    return undefined;
  }
  return {
    ...edit,
    after,
    start: first.start,
    end: last.end,
    newText: after.slice(first.start, after.length - (edit.before.length - last.end)),
  };
}

// --- What the model is told ----------------------------------------------------------------------

/** The most characters of the file's text a partial acceptance gives back to the model. */
export const MAX_REVIEW_TEXT_CHARS = 2000;
/** The most characters of one change in it. */
export const MAX_REVIEW_PART_CHARS = 500;
/**
 * Measured on `coder-medium` (14 December 2026, D-075): told only not to propose it again "unless
 * the user asks for it", the model proposed the refused change again in 5 runs of 5, because the
 * user's message did ask for it; with this text, in none of 11.
 */
const AFTER_REFUSAL =
  "Take the file as it is now. The refusal is the user's last word, also on a change they had asked for before: do not propose a refused change again. Go on with the rest, and say in your answer what was not applied.";

export interface ReviewOutcome {
  /** The changes the model proposed, and how many of them are in the file as proposed. */
  proposed: number;
  applied: number;
  /** The changes that are not, and the user's own text in the file. */
  refused: Change[];
  corrected: ReviewChange[];
}

/** What became of a proposal once its review is accepted. */
export function reviewOutcome(review: Review): ReviewOutcome {
  const original = reviewedChanges(review.before, review.proposed);
  const final = activeChanges(review);
  const corrected = final.filter((each) => each.own === true);
  const kept = original.filter((each) => final.some((other) => sameChange(each, other)));
  return {
    proposed: original.length,
    applied: kept.length,
    refused: original.filter(
      (each) => !kept.includes(each) && !corrected.some((other) => touches(each, other)),
    ),
    corrected,
  };
}

function rangeText(line: number, count: number): string {
  return count === 1 ? `line ${line}` : `lines ${line}-${line + count - 1}`;
}

/**
 * The result of an edit accepted in part or corrected: how many of its changes are in the file,
 * and the file's own text at the others, where the model would otherwise believe its own. The line
 * numbers are those of the file now; the text is bounded, and a part left out is said.
 */
export function reviewResult(display: string, review: Review): string {
  const outcome = reviewOutcome(review);
  const final = activeChanges(review);
  const places = changePlaces(review);
  const changes = outcome.proposed === 1 ? "change" : "changes";
  const lines = [
    `The user accepted the edit in part: ${outcome.applied} of its ${outcome.proposed} ${changes} applied to ${display} as proposed, ${outcome.refused.length} refused, ${outcome.corrected.length} written by the user.`,
  ];
  let room = MAX_REVIEW_TEXT_CHARS;
  const show = (title: string, text: string): void => {
    const shown = text.slice(0, Math.min(MAX_REVIEW_PART_CHARS, room));
    room -= shown.length;
    lines.push(title);
    if (shown !== "") {
      lines.push(shown.replace(/\r?\n$/, ""));
    }
    if (shown.length < text.length) {
      lines.push("[cut: read the file for the rest]");
    }
  };
  for (const change of outcome.refused) {
    const shift = final
      .filter((each) => each.end < change.start)
      .reduce((sum, each) => sum + each.added - each.removed, 0);
    const at = change.line + shift;
    if (change.removed === 0) {
      show(`Refused, before line ${at}: the added lines are not in the file.`, "");
    } else {
      show(
        `Refused, ${rangeText(at, change.removed)} still read:`,
        review.before.slice(change.start, change.end),
      );
    }
  }
  for (const change of outcome.corrected) {
    const at = places.get(change.id) ?? change.line;
    if (change.added === 0) {
      show(`The user removed ${change.removed} lines at line ${at}.`, "");
    } else {
      show(`Written by the user, ${rangeText(at, change.added)} now read:`, change.newText);
    }
  }
  lines.push(outcome.refused.length === 0 ? "Take the file as it is now." : AFTER_REFUSAL);
  return lines.join("\n");
}

// --- The session's changes -----------------------------------------------------------------------

/** What a conversation's edits did to one file, against the file now. */
export interface FileChanges {
  absolute: string;
  display: string;
  /** The conversation created the file. */
  created: boolean;
  /** The file's text before the conversation's edits, as far back as the records go. */
  before: string;
  added: number;
  removed: number;
  /** The file changed between two of the edits: the earlier ones are not counted. */
  partial?: true;
  /** Lot P7f: the conversation deleted the file (`absolute` is where it was). */
  deleted?: true;
  /** Lot P7f: the path the file had before the conversation moved it. */
  movedFrom?: string;
}

/**
 * The text a file had before these edits of it (oldest first), from its text now: each is taken
 * back as Undo would, only when the text is exactly as that edit left it. `undefined`: the file
 * changed since the last one, so nothing can be said.
 */
export function textBefore(
  edits: readonly AppliedEdit[],
  current: string | undefined,
): { text: string; created: boolean; partial: boolean } | undefined {
  let text = current;
  let taken = 0;
  for (const edit of [...edits].reverse()) {
    // Lot P7f: a deletion gives its text back, a move leaves the text as it is.
    const plan = planRecordUndo(edit, text);
    if (!plan.ok) {
      break;
    }
    taken += 1;
    if (plan.kind === "delete") {
      return { text: "", created: true, partial: taken < edits.length };
    }
    if (plan.kind === "recreate") {
      text = plan.text;
      continue;
    }
    if (plan.kind === "move_back" || text === undefined) {
      continue;
    }
    text = text.slice(0, plan.start) + plan.text + text.slice(plan.end);
  }
  return taken === 0 || text === undefined
    ? undefined
    : { text, created: false, partial: taken < edits.length };
}

/**
 * The changes of one file; `changed`: it is no longer as the last edit left it (or is gone), so
 * they cannot be told; `undefined`: nothing is left of them.
 */
export function fileChanges(
  edits: readonly AppliedEdit[],
  current: string | undefined,
): FileChanges | "changed" | undefined {
  const last = edits[edits.length - 1];
  if (last === undefined) {
    return undefined;
  }
  const earlier = textBefore(edits, current);
  // Lot P7f: a deleted file is read as absent, and compared with nothing.
  const deleted = last.kind === "delete";
  if (earlier === undefined || (current === undefined && !deleted)) {
    return "changed";
  }
  if (deleted && earlier.created) {
    return undefined;
  }
  const changes = changesOf(earlier.text, current ?? "");
  const move = edits.find((edit) => edit.kind === "move" && edit.to !== undefined);
  const movedFrom =
    move === undefined || earlier.partial ? undefined : (move.display ?? move.absolute);
  if (changes.length === 0 && !earlier.created && movedFrom === undefined && !deleted) {
    return undefined;
  }
  const moved = last.kind === "move" && last.to !== undefined;
  return {
    absolute: moved ? (last.to ?? last.absolute) : last.absolute,
    display: moved ? (last.toDisplay ?? last.to ?? last.absolute) : (last.display ?? last.absolute),
    created: earlier.created,
    before: earlier.text,
    added: changes.reduce((sum, each) => sum + each.added, 0),
    removed: changes.reduce((sum, each) => sum + each.removed, 0),
    ...(earlier.partial ? { partial: true as const } : {}),
    ...(deleted ? { deleted: true as const } : {}),
    ...(movedFrom === undefined ? {} : { movedFrom }),
  };
}

/**
 * Lot P7f: the records of a conversation (oldest first) grouped by file, a file followed through
 * its moves; a file created again after its deletion starts a group of its own.
 */
export function fileGroups<T extends AppliedEdit>(edits: readonly T[]): T[][] {
  const groups: T[][] = [];
  const groupOf = new Map<string, T[]>();
  for (const edit of edits) {
    let group = groupOf.get(edit.absolute);
    if (group === undefined || group[group.length - 1]?.kind === "delete") {
      group = [];
      groups.push(group);
      groupOf.set(edit.absolute, group);
    }
    group.push(edit);
    if (edit.kind === "move" && edit.to !== undefined) {
      groupOf.delete(edit.absolute);
      groupOf.set(edit.to, group);
    }
  }
  return groups;
}

/** Lot P7f: where the file of a group of records is now (a move's new path). */
export function placeNow(edit: AppliedEdit): string {
  return edit.kind === "move" && edit.to !== undefined ? edit.to : edit.absolute;
}
