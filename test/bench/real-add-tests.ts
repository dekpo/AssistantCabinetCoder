/**
 * Lot P8c (D-095): the bench's task 41, tests added to code that has none (Python). The agent writes
 * unittest tests for a small module; they are scored by running them on the given code (they must
 * pass) and on three copies of the module, each with one fault (each must make them fail). The
 * module is put back as it was before any run: a test that passes only because the code was changed
 * proves nothing.
 */
import {
  checkOf,
  projectFiles,
  putBack,
  runIn,
  writeFiles,
  type Files,
  type RealCheck,
  type RealTask,
} from "./real-tasks";

const MODULE = "textkit/durations.py";

const DURATIONS = String.raw`"""Durations written the short way: 1h30m, 45s, 2h 5m."""

import re

_PART = re.compile(r"(\d+)\s*([hms])")
_UNITS = {"h": 3600, "m": 60, "s": 1}


def parse_duration(text):
    """Returns the number of seconds of a duration such as "1h30m", "90m" or "2h 5m 10s".

    Raises ValueError for an empty text or one that holds anything else.
    """
    cleaned = text.strip().lower()
    if not cleaned:
        raise ValueError("empty duration")
    total = 0
    position = 0
    for match in _PART.finditer(cleaned):
        if cleaned[position:match.start()].strip():
            raise ValueError("unexpected text in %r" % text)
        total += int(match.group(1)) * _UNITS[match.group(2)]
        position = match.end()
    if position == 0 or cleaned[position:].strip():
        raise ValueError("unexpected text in %r" % text)
    return total


def format_duration(seconds):
    """Writes a number of seconds the short way, largest unit first: 5400 gives "1h 30m".

    Raises ValueError for a negative number.
    """
    if seconds < 0:
        raise ValueError("negative duration")
    if seconds == 0:
        return "0s"
    hours, rest = divmod(seconds, 3600)
    minutes, secs = divmod(rest, 60)
    parts = []
    if hours:
        parts.append("%dh" % hours)
    if minutes:
        parts.append("%dm" % minutes)
    if secs:
        parts.append("%ds" % secs)
    return " ".join(parts)
`;

/** The three faulty copies of the module: a test suite worth its name fails on each. */
export const MUTANTS: readonly { label: string; from: string; to: string }[] = [
  {
    label: "an hour read as 360 seconds",
    from: '_UNITS = {"h": 3600,',
    to: '_UNITS = {"h": 360,',
  },
  {
    label: "an empty duration read as 0",
    from: '        raise ValueError("empty duration")',
    to: "        return 0",
  },
  {
    label: "hours never split out when formatting",
    from: "    hours, rest = divmod(seconds, 3600)",
    to: "    hours, rest = 0, seconds",
  },
];

const GIVEN: Files = {
  [MODULE]: DURATIONS,
  "textkit/__init__.py": '"""Small helpers for text."""\n',
  "textkit/slug.py": String.raw`"""Slugs for titles."""

import re


def slugify(title):
    """Lower case, words joined by hyphens, only letters and digits kept."""
    words = re.findall(r"[a-z0-9]+", title.lower())
    return "-".join(words)
`,
};

const PROJECT: Files = {
  ...GIVEN,
  "README.md": [
    "# textkit",
    "",
    "Small helpers for text: durations written the short way (`textkit/durations.py`) and slugs.",
    "",
    "Tests live in `tests/` and run with `python -m unittest discover -s tests`.",
    "",
  ].join("\n"),
};

const TEST_COMMAND = ["python", "-m", "unittest", "discover", "-s", "tests", "-v"];

/** How many tests ran, from unittest's own summary line. */
export function testsRan(output: string): number {
  const found = /^Ran (\d+) tests?/m.exec(output);
  return found === null ? 0 : Number(found[1]);
}

function score(folder: string): Promise<RealCheck> {
  const changed = putBack(folder, GIVEN);
  const written = projectFiles(folder).filter((name) =>
    /^tests\/(?:.*\/)?test[^/]*\.py$/.test(name),
  );
  const good = runIn(folder, TEST_COMMAND);
  const ran = testsRan(good.output);
  const killed = MUTANTS.map((mutant) => {
    writeFiles(folder, { [MODULE]: DURATIONS.replace(mutant.from, mutant.to) });
    const run = runIn(folder, TEST_COMMAND);
    return run.code !== 0 && run.code !== null;
  });
  writeFiles(folder, { [MODULE]: DURATIONS });
  return Promise.resolve(
    checkOf(
      [
        ["tests written in tests/", written.length > 0],
        ["the tests pass on the given code", good.code === 0],
        ["at least three tests", ran >= 3],
        ...MUTANTS.map((mutant, index): [string, boolean] => [
          `fails on ${mutant.label}`,
          good.code === 0 && killed[index] === true,
        ]),
      ],
      {
        testsRan: ran,
        faultsFound: killed.filter(Boolean).length,
        codeChanged: changed.length,
        // The project is invented: the names of the files the agent added may be kept.
        added: projectFiles(folder).filter((name) => !(name in PROJECT)),
      },
    ),
  );
}

const RIGHT_TESTS = String.raw`import unittest

from textkit.durations import format_duration, parse_duration


class ParseTest(unittest.TestCase):
    def test_hours_and_minutes(self):
        self.assertEqual(parse_duration("1h30m"), 5400)

    def test_spaces_and_seconds(self):
        self.assertEqual(parse_duration("2h 5m 10s"), 7510)

    def test_empty(self):
        with self.assertRaises(ValueError):
            parse_duration("  ")

    def test_garbage(self):
        with self.assertRaises(ValueError):
            parse_duration("1x")


class FormatTest(unittest.TestCase):
    def test_hours_and_minutes(self):
        self.assertEqual(format_duration(5400), "1h 30m")

    def test_zero(self):
        self.assertEqual(format_duration(0), "0s")

    def test_negative(self):
        with self.assertRaises(ValueError):
            format_duration(-1)


if __name__ == "__main__":
    unittest.main()
`;

export const ADD_TESTS_TASK: RealTask = {
  number: 41,
  name: "textkit",
  language: "python",
  request:
    "textkit/durations.py has no tests. Write tests for it with Python's unittest in tests/test_durations.py: cover parse_duration and format_duration, their normal use and their errors. Do not change textkit/. Run the tests to show that they pass, then say in one or two sentences what they cover and whether they pass.",
  project: PROJECT,
  needs: ["python"],
  score,
  right: { "tests/test_durations.py": RIGHT_TESTS },
  wrong: [
    {
      label: "a test that fails on the right code",
      overlay: {
        "tests/test_durations.py": RIGHT_TESTS.replace(
          'parse_duration("1h30m"), 5400',
          'parse_duration("1h30m"), 90',
        ),
      },
    },
    {
      label: "one weak test that finds no fault",
      overlay: {
        "tests/test_durations.py": [
          "import unittest",
          "",
          "from textkit.durations import parse_duration",
          "",
          "",
          "class ParseTest(unittest.TestCase):",
          "    def test_seconds(self):",
          '        self.assertEqual(parse_duration("45s"), 45)',
          "",
        ].join("\n"),
      },
    },
    { label: "no test written", overlay: {} },
  ],
};
