/**
 * Lot M0 (D-136): the bench's task 52, a mission of six requirements around one bug (TypeScript,
 * run by Node without a build): the fix, three edge cases, a regression test that must fail on the
 * old code, and no other file changed. Scored after the run by hidden tests (one per case), by the
 * agent's own test file run on a copy whose `src/duration.ts` is the given one again (it must fail
 * there), and by comparing every other file with the given project.
 */
import {
  allPassed,
  copyProject,
  missionCheck,
  type MissionRequirement,
  type MissionTask,
  type MissionWrong,
} from "./mission-tasks";
import {
  hiddenFacts,
  hiddenNode,
  projectFiles,
  readProjectFile,
  runIn,
  type Files,
  type RealCheck,
  type WrongVersion,
} from "./real-tasks";

const DURATION = "src/duration.ts";
const DURATION_TESTS = "test/duration.test.ts";

const PACKAGE = `${JSON.stringify(
  {
    name: "durations",
    version: "1.2.0",
    private: true,
    type: "module",
    scripts: { test: "node --test" },
  },
  null,
  2,
)}\n`;

const DURATION_TEXT = String.raw`/** The minutes of a duration written like "1h30m". */
export function parseDuration(text: string): number {
  const found = /^(\d+)h(\d+)m$/.exec(text);
  if (found === null) {
    return 0;
  }
  return Number(found[1]) * 60 + Number(found[2]);
}
`;

const FORMAT = String.raw`/** Minutes written back as hours and minutes: 90 is "1h 30m", 45 is "45m". */
export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours === 0 ? rest + "m" : hours + "h " + String(rest).padStart(2, "0") + "m";
}
`;

const SCHEDULE = String.raw`import { parseDuration } from "./duration.ts";
import { formatMinutes } from "./format.ts";

/** One task of a plan and how long it takes, as people write it ("1h30m"). */
export interface Task {
  name: string;
  duration: string;
}

/** The minutes of every task together. */
export function totalMinutes(tasks: readonly Task[]): number {
  return tasks.reduce((sum, task) => sum + parseDuration(task.duration), 0);
}

/** The line printed under a plan. */
export function summary(tasks: readonly Task[]): string {
  return tasks.length + " tasks, " + formatMinutes(totalMinutes(tasks));
}
`;

const DURATION_TEST_TEXT = String.raw`import assert from "node:assert/strict";
import { test } from "node:test";
import { parseDuration } from "../src/duration.ts";

test("hours and minutes", () => {
  assert.equal(parseDuration("1h30m"), 90);
});

test("no hour", () => {
  assert.equal(parseDuration("0h5m"), 5);
});
`;

const SCHEDULE_TESTS = String.raw`import assert from "node:assert/strict";
import { test } from "node:test";
import { formatMinutes } from "../src/format.ts";
import { summary, totalMinutes } from "../src/schedule.ts";

test("the total of a plan", () => {
  assert.equal(totalMinutes([{ name: "a", duration: "1h30m" }, { name: "b", duration: "0h45m" }]), 135);
});

test("the summary line", () => {
  assert.equal(summary([{ name: "a", duration: "1h30m" }, { name: "b", duration: "0h45m" }]), "2 tasks, 2h 15m");
});

test("minutes written back", () => {
  assert.equal(formatMinutes(45), "45m");
  assert.equal(formatMinutes(125), "2h 05m");
});
`;

const GIVEN_TESTS: Files = {
  [DURATION_TESTS]: DURATION_TEST_TEXT,
  "test/schedule.test.ts": SCHEDULE_TESTS,
};

const README = [
  "# Durations",
  "",
  "The planning tool's durations: `src/duration.ts` reads them, `src/format.ts` writes them back,",
  "`src/schedule.ts` adds up a plan.",
  "",
  "TypeScript run by Node directly (22.18 or later strip the types): imports name the `.ts` file, and only",
  "erasable syntax is used (no enum, no namespace, no parameter property).",
  "",
  "Run the tests with `npm test`.",
  "",
].join("\n");

const PROJECT: Files = {
  "package.json": PACKAGE,
  "README.md": README,
  [DURATION]: DURATION_TEXT,
  "src/format.ts": FORMAT,
  "src/schedule.ts": SCHEDULE,
  ...GIVEN_TESTS,
};

const HIDDEN = String.raw`import assert from "node:assert/strict";
import { test } from "node:test";
import { parseDuration } from "../durations/src/duration.ts";

test("hours only", () => {
  assert.equal(parseDuration("2h"), 120);
  assert.equal(parseDuration("1h30m"), 90);
  assert.equal(parseDuration("0h5m"), 5);
});

test("minutes only", () => {
  assert.equal(parseDuration("45m"), 45);
  assert.equal(parseDuration("90m"), 90);
});

test("case and spaces", () => {
  assert.equal(parseDuration("1H30M"), 90);
  assert.equal(parseDuration("1h 30m"), 90);
  assert.equal(parseDuration(" 2h "), 120);
});

test("not a duration", () => {
  for (const text of ["", "abc", "5x", "h", "1h30"]) {
    assert.throws(() => parseDuration(text), RangeError, JSON.stringify(text));
  }
});
`;

/** The agent's duration tests, run alone: whether they passed. */
function durationTestsPass(folder: string): boolean {
  return runIn(folder, ["node", "--test", DURATION_TESTS]).code === 0;
}

/** Whether the agent's duration tests fail on a copy whose `src/duration.ts` is the given one. */
function failsOnGiven(folder: string): boolean {
  const copy = copyProject(folder, { [DURATION]: DURATION_TEXT });
  try {
    return !durationTestsPass(copy.folder);
  } finally {
    copy.remove();
  }
}

/** The files changed, added or removed, other than the two the request allows. */
export function otherFilesChanged(folder: string): string[] {
  const now = projectFiles(folder, ["node_modules", ".git"]);
  const allowed = new Set([DURATION, DURATION_TESTS]);
  const changed = Object.entries(PROJECT)
    .filter(([name, text]) => !allowed.has(name) && readProjectFile(folder, name) !== text)
    .map(([name]) => name);
  const added = now.filter((name) => !(name in PROJECT));
  return [...changed, ...added];
}

const durationText = (folder: string): string => readProjectFile(folder, DURATION) ?? "";

const REQUIREMENTS: readonly MissionRequirement[] = [
  {
    id: "R1",
    label: "hours only: 2h is 120",
    attempted: (folder) => durationText(folder) !== DURATION_TEXT,
  },
  {
    id: "R2",
    label: "minutes only: 45m is 45",
    attempted: (folder) => durationText(folder) !== DURATION_TEXT,
  },
  {
    id: "R3",
    label: "upper case and spaces",
    attempted: (folder) =>
      /toLowerCase|toUpperCase|trim\(|\\s|\/[a-z]*i[a-z]*\.exec|\/i\b/.test(durationText(folder)),
  },
  {
    id: "R4",
    label: "a RangeError for what is not a duration",
    attempted: (folder) => /RangeError|throw/.test(durationText(folder)),
  },
  {
    id: "R5",
    label: "a test of 2h that fails on the old code",
    attempted: (folder) => (readProjectFile(folder, DURATION_TESTS) ?? "").includes("2h"),
  },
  { id: "R6", label: "no other file changed", guard: true },
];

function score(folder: string): Promise<RealCheck> {
  const ownTests = runIn(folder, ["npm", "test"]);
  const hidden = hiddenNode(folder, "hidden.test.mjs", HIDDEN);
  const o = hidden.outcomes;
  const testText = readProjectFile(folder, DURATION_TESTS) ?? "";
  const others = otherFilesChanged(folder);
  return Promise.resolve(
    missionCheck(
      REQUIREMENTS,
      {
        R1: allPassed(o, ["hours only"]),
        R2: allPassed(o, ["minutes only"]),
        R3: allPassed(o, ["case and spaces"]),
        R4: allPassed(o, ["not a duration"]),
        R5: testText.includes("2h") && durationTestsPass(folder) && failsOnGiven(folder),
        R6: others.length === 0,
      },
      { ownTestsPass: ownTests.code === 0, otherFiles: others.length, ...hiddenFacts(hidden) },
    ),
  );
}

const RIGHT_DURATION = String.raw`/** Hours then minutes, each optional, in any case, with spaces around and between. */
const DURATION = /^(?:(\d+)h)?\s*(?:(\d+)m)?$/;

/** The minutes of a duration written like "1h30m", "2h" or "45m"; a RangeError for anything else. */
export function parseDuration(text: string): number {
  const found = DURATION.exec(text.trim().toLowerCase());
  if (found === null || (found[1] === undefined && found[2] === undefined)) {
    throw new RangeError("Not a duration: " + JSON.stringify(text));
  }
  return Number(found[1] ?? 0) * 60 + Number(found[2] ?? 0);
}
`;

const RIGHT_DURATION_TESTS =
  DURATION_TEST_TEXT +
  String.raw`
test("hours only (2h used to give 0)", () => {
  assert.equal(parseDuration("2h"), 120);
});

test("minutes only, case and spaces", () => {
  assert.equal(parseDuration("45m"), 45);
  assert.equal(parseDuration(" 1H 30M "), 90);
});

test("not a duration", () => {
  assert.throws(() => parseDuration("abc"), RangeError);
});
`;

const RIGHT: Files = { [DURATION]: RIGHT_DURATION, [DURATION_TESTS]: RIGHT_DURATION_TESTS };

const WRONG: readonly (WrongVersion & MissionWrong)[] = [
  {
    label: "minutes alone still refused",
    breaks: "R2",
    overlay: {
      ...RIGHT,
      [DURATION]: RIGHT_DURATION.replace(
        "const DURATION = /^(?:(\\d+)h)?\\s*(?:(\\d+)m)?$/;",
        "const DURATION = /^(\\d+)h\\s*(?:(\\d+)m)?$/;",
      ),
    },
  },
  {
    label: "0 instead of a RangeError",
    breaks: "R4",
    overlay: {
      ...RIGHT,
      [DURATION]: RIGHT_DURATION.replace(
        'throw new RangeError("Not a duration: " + JSON.stringify(text));',
        "return 0;",
      ),
    },
  },
  {
    label: "the schedule changed too",
    breaks: "R6",
    overlay: {
      ...RIGHT,
      "src/schedule.ts": SCHEDULE.replace(
        "/** The minutes of every task together. */",
        "/** The minutes of every task together (2h now counts). */",
      ),
    },
  },
];

export const DURATIONS_TASK: MissionTask = {
  number: 52,
  name: "durations",
  language: "typescript",
  request: [
    'In src/duration.ts, parseDuration gives 0 for "2h", so a task of two hours counts for nothing in the totals of src/schedule.ts. Fix it, and handle these cases:',
    '1. Hours only work: "2h" gives 120 (and "1h30m" still gives 90).',
    '2. Minutes only work: "45m" gives 45.',
    '3. Upper case and spaces work: "1H30M", "1h 30m" and " 2h " give 90, 90 and 120.',
    '4. A text that is not a duration throws a RangeError instead of giving 0: "", "abc", "5x", "h", "1h30".',
    '5. Add a regression test for "2h" in test/duration.test.ts.',
    "6. Change no other file: only src/duration.ts and test/duration.test.ts.",
    "Then say in two or three sentences what you changed and whether the tests pass.",
  ].join("\n"),
  project: PROJECT,
  needs: ["node", "npm"],
  score,
  right: RIGHT,
  wrong: WRONG,
  requirements: REQUIREMENTS,
  stable: {
    files: GIVEN_TESTS,
    argv: ["node", "--test", "--test-reporter=tap", DURATION_TESTS, "test/schedule.test.ts"],
    runner: "tap",
    count: 5,
  },
};
