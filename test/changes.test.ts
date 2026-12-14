/**
 * Lot P5c (D-075): the changes of a proposed edit as a pure module: cutting an edit into its
 * changes and back, the line ends, the bounds, the review (keep, refuse, correct), the edit that
 * is applied, what the model is told, the undo of a partial edit, and the session's changes.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MAX_CHANGES,
  MAX_DIFF_EDITS,
  MAX_REVIEW_TEXT_CHARS,
  activeChanges,
  changeAtLine,
  changePlaces,
  changesOf,
  decideChange,
  fileChanges,
  isReviewable,
  replacementOf,
  reviewOutcome,
  reviewResult,
  reviewedEdit,
  reviewedText,
  setReviewedText,
  startReview,
  textBefore,
  withChanges,
  withLineEndsOf,
  type EditText,
} from "../src/changes";
import { appliedEdit, planUndo } from "../src/modes";

const numbered = (count: number, mark = "line"): string[] =>
  Array.from({ length: count }, (_, index) => `${mark} ${index + 1}`);

const BEFORE = `${numbered(12).join("\n")}\n`;
/** Three changes: line 2 replaced, two lines added before line 6, line 10 removed. */
const AFTER = BEFORE.replace("line 2\n", "second\n")
  .replace("line 6\n", "new a\nnew b\nline 6\n")
  .replace("line 10\n", "");

function edit(before = BEFORE, after = AFTER): EditText & { absolute: string } {
  return {
    absolute: "/p/a.txt",
    kind: "edit",
    before,
    after,
    start: 0,
    end: before.length,
    newText: after,
  };
}

describe("cutting an edit into its changes", () => {
  it("gives each group of lines, with its place, and goes back to the text", () => {
    const changes = changesOf(BEFORE, AFTER);
    assert.deepEqual(
      changes.map((each) => [each.line, each.removed, each.added, each.newText]),
      [
        [2, 1, 1, "second\n"],
        [6, 0, 2, "new a\nnew b\n"],
        [10, 1, 0, ""],
      ],
    );
    assert.equal(withChanges(BEFORE, changes), AFTER);
    assert.equal(withChanges(BEFORE, []), BEFORE);
  });

  it("keeps the line ends and a last line with none", () => {
    for (const [before, after] of [
      ["a\r\nb\r\nc\r\n", "a\r\nB\r\nc\r\n"],
      ["a\nb", "a\nb\n"],
      ["a\nb\n", "a\nb"],
      ["", "a\nb"],
      ["a\nb", ""],
      ["a", "b"],
    ] as const) {
      const changes = changesOf(before, after);
      assert.equal(changes.length, 1, JSON.stringify([before, after]));
      assert.equal(withChanges(before, changes), after);
    }
    assert.deepEqual(changesOf("same\n", "same\n"), []);
  });

  it("goes back to the text for any pair, and leaves an unchanged line between two changes", () => {
    let seed = 7;
    const random = (below: number): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return Math.floor((seed / 2147483648) * below);
    };
    for (let round = 0; round < 400; round += 1) {
      const text = (): string =>
        Array.from({ length: random(14) }, () => "abcd"[random(4)]).join("\n") +
        (random(2) === 0 ? "\n" : "");
      const before = text();
      const after = text();
      const changes = changesOf(before, after);
      assert.equal(withChanges(before, changes), after, JSON.stringify([before, after]));
      changes.forEach((change, index) => {
        const next = changes[index + 1];
        assert.ok(next === undefined || next.start > change.end);
      });
    }
  });

  it("stays quick on a very large file, and makes one change of two texts too far apart", () => {
    const lines = numbered(200_000);
    const changed = [...lines];
    for (let index = 500; index < lines.length; index += 5_000) {
      changed[index] = "changed";
    }
    const started = Date.now();
    assert.equal(changesOf(lines.join("\n"), changed.join("\n")).length, 40);
    const far = changesOf(
      numbered(MAX_DIFF_EDITS).join("\n"),
      numbered(MAX_DIFF_EDITS, "other").join("\n"),
    );
    assert.equal(far.length, 1);
    assert.ok(Date.now() - started < 5_000);
  });

  it("gives a text the line ends of a file that has only CR LF", () => {
    assert.equal(withLineEndsOf("a\r\nb\r\n", "x\ny\r\nz"), "x\r\ny\r\nz");
    assert.equal(withLineEndsOf("a\nb\r\n", "x\ny"), "x\ny");
    assert.equal(withLineEndsOf("\na\r\n", "x\ny"), "x\ny");
    assert.equal(withLineEndsOf("a\nb\n", "x\ny"), "x\ny");
    assert.equal(withLineEndsOf(undefined, "x\ny"), "x\ny");
  });
});

describe("the review of an edit", () => {
  it("applies everything that was not refused, and takes a refused change back", () => {
    const review = startReview(BEFORE, AFTER);
    assert.equal(isReviewable(review), true);
    assert.equal(reviewedText(review), AFTER);
    assert.equal(decideChange(review, 1, "kept"), true);
    assert.equal(decideChange(review, 1, "kept"), false, "already kept");
    assert.equal(decideChange(review, 99, "refused"), false, "no such change");
    assert.equal(reviewedText(review), AFTER, "keeping a change only marks it");
    assert.equal(decideChange(review, 2, "refused"), true);
    assert.equal(reviewedText(review), AFTER.replace("new a\nnew b\n", ""));
    assert.equal(decideChange(review, 2, "kept"), true);
    assert.equal(reviewedText(review), AFTER);
  });

  it("places each change in the text as it is shown, and finds the one at a line", () => {
    const review = startReview(BEFORE, AFTER);
    assert.deepEqual(
      [...changePlaces(review)],
      [
        [1, 2],
        [2, 6],
        [3, 12],
      ],
    );
    const at = (line: number): number | undefined => changeAtLine(review, line)?.id;
    assert.deepEqual([1, 2, 3, 6, 7, 8, 11, 12, 13].map(at), [
      undefined,
      1,
      undefined,
      2,
      2,
      undefined,
      3,
      3,
      undefined,
    ]);
    decideChange(review, 2, "refused");
    assert.equal(changePlaces(review).get(3), 10);
    assert.equal(at(6), undefined, "a refused change is no longer in the text");
  });

  it("finds the one replacement between two texts, for the diff's own document", () => {
    for (const [from, to] of [
      ["abcd", "abXd"],
      ["aaa", "aa"],
      ["aa", "aaa"],
      ["", "x"],
      ["same", "same"],
    ] as const) {
      const { start, end, text } = replacementOf(from, to);
      assert.equal(from.slice(0, start) + text + from.slice(end), to);
    }
  });

  it("offers no choice on an edit of one change", () => {
    assert.equal(isReviewable(startReview("a\nb\n", "a\nc\n")), false);
    assert.equal(isReviewable(startReview("", "new file\n")), false);
  });

  it("makes one change of an edit of more than a hundred", () => {
    const lines = numbered(4 * MAX_CHANGES);
    const after = lines.map((line, index) => (index % 3 === 1 ? `${line} x` : line)).join("\n");
    const review = startReview(lines.join("\n"), after);
    assert.equal(review.changes.length, 1);
    assert.equal(reviewedText(review), after);
    const [only] = review.changes;
    assert.equal(only?.removed, only?.added);
  });

  it("is the very edit proposed when nothing was refused, and none when all was", () => {
    const proposal = edit();
    const review = startReview(BEFORE, AFTER);
    decideChange(review, 1, "kept");
    assert.equal(reviewedEdit(proposal, review), proposal);
    for (const id of [1, 2, 3]) {
      decideChange(review, id, "refused");
    }
    assert.equal(reviewedEdit(proposal, review), undefined);
  });

  it("gives one edit whose undo puts the file back exactly (a partial edit)", () => {
    for (const refused of [[1], [2], [3], [1, 3], [1, 2], [2, 3]]) {
      const proposal = edit();
      const review = startReview(BEFORE, AFTER);
      refused.forEach((id) => decideChange(review, id, "refused"));
      const final = reviewedEdit(proposal, review);
      assert.ok(final !== undefined);
      assert.equal(
        final.before.slice(0, final.start) + final.newText + final.before.slice(final.end),
        final.after,
      );
      assert.equal(final.after, reviewedText(review));
      const undo = planUndo(appliedEdit(final), final.after);
      assert.ok(undo.ok && undo.kind === "replace");
      assert.equal(
        final.after.slice(0, undo.start) + undo.text + final.after.slice(undo.end),
        BEFORE,
      );
    }
  });

  it("reads the user's own text: states and refusals stay, a correction is the user's", () => {
    const review = startReview(BEFORE, AFTER);
    decideChange(review, 1, "kept");
    decideChange(review, 3, "refused");
    const typed = reviewedText(review).replace("new b\n", "mine\n");
    assert.equal(setReviewedText(review, typed), true);
    assert.equal(setReviewedText(review, typed), false, "the same text changes nothing");
    assert.deepEqual(
      review.changes.map((each) => [each.id, each.state, each.own === true]),
      [
        [1, "kept", false],
        [4, "open", true],
        [3, "refused", false],
      ],
    );
    assert.equal(reviewedText(review), typed);
    const final = reviewedEdit(edit(), review);
    assert.equal(final?.after, typed);
    // The refused change brought back by the editor's own Undo is no longer refused.
    setReviewedText(review, typed.replace("line 10\n", ""));
    assert.deepEqual(
      review.changes.map((each) => [each.id, each.state]),
      [
        [1, "kept"],
        [4, "open"],
        [3, "open"],
      ],
    );
  });

  it("holds a change taken out by hand for refused, so that it can be taken back", () => {
    const review = startReview(BEFORE, AFTER);
    decideChange(review, 2, "kept");
    // The text without the first change, as the editor's own arrow in the margin leaves it.
    const other = startReview(BEFORE, AFTER);
    decideChange(other, 1, "refused");
    setReviewedText(review, reviewedText(other));
    assert.deepEqual(
      review.changes.map((each) => [each.id, each.state]),
      [
        [1, "refused"],
        [2, "kept"],
        [3, "open"],
      ],
    );
    // A change corrected, then put back as it was before the edit: refused, under its number.
    setReviewedText(review, reviewedText(review).replace("new b\n", "mine\n"));
    decideChange(other, 2, "refused");
    setReviewedText(review, reviewedText(other));
    assert.deepEqual(
      review.changes.map((each) => [each.id, each.state, each.own === true]),
      [
        [1, "refused", false],
        [2, "refused", false],
        [3, "open", false],
      ],
    );
    assert.equal(decideChange(review, 1, "kept"), true);
  });

  it("keeps a refused change in the list when the user writes on the line beside it", () => {
    const review = startReview("a\nb\nc\nd\n", "A\nb\nc\nD\n");
    decideChange(review, 1, "refused");
    setReviewedText(review, "a\nmine\nc\nD\n");
    assert.deepEqual(
      review.changes.map((each) => [each.line, each.state, each.own === true]),
      [
        [1, "refused", false],
        [2, "open", true],
        [4, "open", false],
      ],
    );
    const { applied, refused, corrected } = reviewOutcome(review);
    assert.deepEqual([applied, refused.length, corrected.length], [1, 1, 1]);
    assert.match(reviewResult("a.txt", review), /Refused, line 1 still read:\na\n/);
    // Taken back, both are in the text.
    decideChange(review, 1, "kept");
    assert.equal(reviewedText(review), "A\nmine\nc\nD\n");
    // Lines the model adds, corrected by the user: one place, so one change.
    const added = startReview("a\nb\n", "a\nnew\nb\n");
    setReviewedText(added, "a\nmine\nb\n");
    assert.deepEqual(
      added.changes.map((each) => [each.state, each.own === true]),
      [["open", true]],
    );
  });

  it("corrects a new file", () => {
    const proposal = { ...edit("", "a\nb\n"), kind: "create" as const };
    const review = startReview("", "a\nb\n");
    setReviewedText(review, "a\nB\n");
    assert.deepEqual(reviewedEdit(proposal, review), {
      ...proposal,
      after: "a\nB\n",
      start: 0,
      end: 0,
      newText: "a\nB\n",
    });
  });
});

describe("what the model is told of a partial edit", () => {
  it("names what is in the file and gives the file's text where it differs", () => {
    const review = startReview(BEFORE, AFTER);
    decideChange(review, 1, "refused");
    setReviewedText(review, reviewedText(review).replace("new b\n", "mine\n"));
    const outcome = reviewOutcome(review);
    assert.deepEqual(
      [outcome.proposed, outcome.applied, outcome.refused.length, outcome.corrected.length],
      [3, 1, 1, 1],
    );
    const text = reviewResult("a.txt", review);
    assert.match(text, /^The user accepted the edit in part: 1 of its 3 changes applied to a\.txt/);
    assert.match(text, /Refused, line 2 still read:\nline 2\n/);
    assert.match(text, /Written by the user, lines 6-7 now read:\nnew a\nmine\n/);
    assert.match(text, /do not propose a refused change again/);
  });

  it("numbers the lines of the file as it is now, and says a refused addition in one line", () => {
    const review = startReview(BEFORE, AFTER);
    decideChange(review, 3, "refused");
    assert.match(reviewResult("a.txt", review), /Refused, line 12 still read:\nline 10\n/);
    const added = startReview(BEFORE, AFTER);
    decideChange(added, 2, "refused");
    const text = reviewResult("a.txt", added);
    assert.match(text, /Refused, before line 6: the added lines are not in the file\./);
    assert.equal(text.includes("new a"), false);
  });

  it("is bounded, and says what it cut", () => {
    const before = numbered(400, "a long line of the file that the edit replaces").join("\n");
    const lines = before.split("\n");
    const after = lines.map((line, index) => (index % 10 === 0 ? line : "x")).join("\n");
    const review = startReview(before, after);
    assert.ok(review.changes.length > 10);
    review.changes.slice(1).forEach((change) => decideChange(review, change.id, "refused"));
    const text = reviewResult("a.txt", review);
    assert.ok(text.length < MAX_REVIEW_TEXT_CHARS + 120 * review.changes.length);
    assert.match(text, /\[cut: read the file for the rest\]/);
  });
});

describe("the session's changes of a file", () => {
  const step = (before: string, after: string, kind: "create" | "edit" = "edit") =>
    appliedEdit({
      absolute: "/p/a.txt",
      display: "a.txt",
      kind,
      before,
      after,
      start: 0,
      end: before.length,
      newText: after,
    });

  it("go back to the text before the first edit", () => {
    const edits = [step("a\nb\n", "a\nB\n"), step("a\nB\n", "a\nB\nc\n")];
    assert.deepEqual(textBefore(edits, "a\nB\nc\n"), {
      text: "a\nb\n",
      created: false,
      partial: false,
    });
    const found = fileChanges(edits, "a\nB\nc\n");
    assert.ok(typeof found === "object");
    assert.deepEqual([found.added, found.removed, found.before], [2, 1, "a\nb\n"]);
    assert.equal("partial" in found, false);
  });

  it("say a file created, changed since, gone, or back to what it was", () => {
    const created = fileChanges([step("", "a\n", "create")], "a\n");
    assert.ok(typeof created === "object");
    assert.deepEqual([created.created, created.added], [true, 1]);
    assert.equal(fileChanges([step("a\n", "b\n")], "c\n"), "changed");
    assert.equal(fileChanges([step("a\n", "b\n")], undefined), "changed");
    assert.equal(fileChanges([step("a\n", "b\n"), step("b\n", "a\n")], "a\n"), undefined);
    assert.equal(fileChanges([], "a\n"), undefined);
  });

  it("stop where the file changed between two edits, and say so", () => {
    const found = fileChanges(
      [step("a\n", "b\n"), step("b\nuser\n", "b\nuser\nc\n")],
      "b\nuser\nc\n",
    );
    assert.ok(typeof found === "object");
    assert.deepEqual([found.partial, found.before, found.added], [true, "b\nuser\n", 1]);
  });
});

describe("the changes left of a review", () => {
  it("are in the order of the text, whatever the order of the choices", () => {
    const review = startReview(BEFORE, AFTER);
    decideChange(review, 2, "refused");
    decideChange(review, 2, "kept");
    assert.deepEqual(
      activeChanges(review).map((each) => each.id),
      [1, 2, 3],
    );
  });
});
