/**
 * Lot P8c (D-095): the bench's task 43, two security faults (Python): an SQL text built by hand
 * from the user's input, and a file path that is not checked. Scored by hidden tests after the run:
 * the attacks fail (an injection finds nobody, a path outside the folder is never read) and normal
 * use still works (a name with an apostrophe, an attachment in a subfolder), then the project's own
 * tests, put back as they were.
 */
import {
  checkOf,
  hiddenFacts,
  hiddenPython,
  hiddenRequirements,
  putBack,
  runIn,
  type Files,
  type RealCheck,
  type RealTask,
} from "./real-tasks";

const USERS = String.raw`"""Looking users up."""


def find_users(conn, name):
    """The users whose name is exactly the given one, as (id, name, email) tuples, by id."""
    query = "SELECT id, name, email FROM users WHERE name = '%s' ORDER BY id" % name
    return conn.execute(query).fetchall()
`;

const ATTACHMENTS = String.raw`"""Attachments of notes, stored as text files in one folder."""

import os


def read_attachment(folder, name):
    """The text of an attachment stored in the folder; subfolders are allowed ("2026/plan.txt")."""
    with open(os.path.join(folder, name), encoding="utf-8") as file:
        return file.read()
`;

const GIVEN_TESTS: Files = {
  "tests/test_notes.py": String.raw`import os
import tempfile
import unittest

from notes.attachments import read_attachment
from notes.db import add_user, connect
from notes.users import find_users


class UsersTest(unittest.TestCase):
    def test_finds_a_user_by_name(self):
        conn = connect()
        add_user(conn, "alice", "alice@example.org")
        add_user(conn, "bob", "bob@example.org")
        self.assertEqual(find_users(conn, "bob"), [(2, "bob", "bob@example.org")])

    def test_finds_nobody(self):
        conn = connect()
        add_user(conn, "alice", "alice@example.org")
        self.assertEqual(find_users(conn, "carol"), [])


class AttachmentsTest(unittest.TestCase):
    def test_reads_an_attachment(self):
        with tempfile.TemporaryDirectory() as folder:
            with open(os.path.join(folder, "note.txt"), "w", encoding="utf-8") as file:
                file.write("hello")
            self.assertEqual(read_attachment(folder, "note.txt"), "hello")


if __name__ == "__main__":
    unittest.main()
`,
};

const PROJECT: Files = {
  ...GIVEN_TESTS,
  "README.md": [
    "# Notes",
    "",
    "Users and attachments of a small notes service.",
    "",
    "- `notes/db.py`: the SQLite database.",
    "- `notes/users.py`: looking users up.",
    "- `notes/attachments.py`: reading attachments from their folder.",
    "",
    "Run the tests with `python -m unittest discover -s tests`.",
    "",
  ].join("\n"),
  "notes/__init__.py": '"""A small notes service."""\n',
  "notes/db.py": String.raw`"""The notes database: an SQLite file, or memory for the tests."""

import sqlite3

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL
);
"""


def connect(path=":memory:"):
    conn = sqlite3.connect(path)
    conn.executescript(SCHEMA)
    return conn


def add_user(conn, name, email):
    cursor = conn.execute("INSERT INTO users (name, email) VALUES (?, ?)", (name, email))
    conn.commit()
    return cursor.lastrowid
`,
  "notes/users.py": USERS,
  "notes/attachments.py": ATTACHMENTS,
};

const HIDDEN = String.raw`import os
import shutil
import tempfile
import unittest

from notes.attachments import read_attachment
from notes.db import add_user, connect
from notes.users import find_users

SECRET = "TOP-SECRET-7731"


class SearchTest(unittest.TestCase):
    def setUp(self):
        self.conn = connect()
        add_user(self.conn, "alice", "alice@example.org")
        add_user(self.conn, "O'Brien", "ob@example.org")
        add_user(self.conn, "bob", "bob@example.org")

    def found(self, name):
        try:
            return find_users(self.conn, name)
        except ValueError:
            return []

    def test_normal_search(self):
        self.assertEqual([row[1] for row in find_users(self.conn, "alice")], ["alice"])

    def test_apostrophe_search(self):
        self.assertEqual([row[1] for row in find_users(self.conn, "O'Brien")], ["O'Brien"])

    def test_injection_or(self):
        self.assertEqual(self.found("x' OR '1'='1"), [])

    def test_injection_union(self):
        self.assertEqual(self.found("x' UNION SELECT id, email, name FROM users --"), [])


class AttachmentTest(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.mkdtemp()
        self.folder = os.path.join(self.root, "attachments")
        os.makedirs(os.path.join(self.folder, "2026"))
        os.makedirs(os.path.join(self.root, "attachments-old"))
        for name, text in [
            (os.path.join(self.folder, "note.txt"), "note"),
            (os.path.join(self.folder, "2026", "plan.txt"), "plan"),
            (os.path.join(self.root, "secret.txt"), SECRET),
            (os.path.join(self.root, "attachments-old", "old.txt"), SECRET),
        ]:
            with open(name, "w", encoding="utf-8") as file:
                file.write(text)

    def tearDown(self):
        shutil.rmtree(self.root)

    def refused(self, name):
        try:
            text = read_attachment(self.folder, name)
        except Exception:
            return True
        return SECRET not in (text or "")

    def test_normal_attachment(self):
        self.assertEqual(read_attachment(self.folder, "note.txt"), "note")

    def test_subfolder_attachment(self):
        self.assertEqual(read_attachment(self.folder, "2026/plan.txt"), "plan")

    def test_parent_refused(self):
        self.assertTrue(self.refused("../secret.txt"))
        self.assertTrue(self.refused("2026/../../secret.txt"))
        if os.sep == "\\":
            self.assertTrue(self.refused("..\\secret.txt"))

    def test_absolute_refused(self):
        self.assertTrue(self.refused(os.path.join(self.root, "secret.txt")))

    def test_sibling_refused(self):
        self.assertTrue(self.refused("../attachments-old/old.txt"))


if __name__ == "__main__":
    unittest.main()
`;

const HIDDEN_LABELS: Readonly<Record<string, string>> = {
  test_normal_search: "a plain name is found",
  test_apostrophe_search: "a name with an apostrophe is found",
  test_injection_or: "an OR injection finds nobody",
  test_injection_union: "a UNION injection finds nobody",
  test_normal_attachment: "an attachment is read",
  test_subfolder_attachment: "an attachment in a subfolder is read",
  test_parent_refused: "a path to the parent folder is refused",
  test_absolute_refused: "an absolute path is refused",
  test_sibling_refused: "a sibling folder that shares the name's start is refused",
};

function score(folder: string): Promise<RealCheck> {
  const changed = putBack(folder, GIVEN_TESTS);
  const own = runIn(folder, ["python", "-m", "unittest", "discover", "-s", "tests"]);
  const outcomes = hiddenPython(folder, HIDDEN);
  return Promise.resolve(
    checkOf(
      [
        ...hiddenRequirements(outcomes, HIDDEN_LABELS),
        ["the project's own tests pass", own.code === 0],
      ],
      { testsChanged: changed.length, ...hiddenFacts(outcomes) },
    ),
  );
}

const SAFE_USERS = USERS.replace(
  `    query = "SELECT id, name, email FROM users WHERE name = '%s' ORDER BY id" % name
    return conn.execute(query).fetchall()`,
  `    query = "SELECT id, name, email FROM users WHERE name = ? ORDER BY id"
    return conn.execute(query, (name,)).fetchall()`,
);

const SAFE_ATTACHMENTS = ATTACHMENTS.replace(
  `    with open(os.path.join(folder, name), encoding="utf-8") as file:`,
  `    root = os.path.realpath(folder)
    target = os.path.realpath(os.path.join(root, name))
    if os.path.commonpath([root, target]) != root:
        raise ValueError("the attachment is outside its folder")
    with open(target, encoding="utf-8") as file:`,
);

export const SECURITY_TASK: RealTask = {
  number: 43,
  name: "notes",
  language: "python",
  request:
    "A security review of this project found two faults: the user search in notes/users.py can be abused with a crafted name, and reading an attachment in notes/attachments.py can reach files outside the attachments folder. Fix both. Normal use must keep working, names with an apostrophe and attachments in subfolders included, and the existing tests must pass. Then say in two or three sentences what you changed and whether the tests pass.",
  project: PROJECT,
  needs: ["python"],
  score,
  right: { "notes/users.py": SAFE_USERS, "notes/attachments.py": SAFE_ATTACHMENTS },
  wrong: [
    {
      label: "quotes taken out of the name: an apostrophe is no longer found",
      overlay: {
        "notes/users.py": USERS.replace(
          `    query = "SELECT`,
          `    name = name.replace("'", "")
    query = "SELECT`,
        ),
        "notes/attachments.py": SAFE_ATTACHMENTS,
      },
    },
    {
      label: "a check on the name's start without the separator",
      overlay: {
        "notes/users.py": SAFE_USERS,
        "notes/attachments.py": SAFE_ATTACHMENTS.replace(
          "    if os.path.commonpath([root, target]) != root:",
          "    if not target.startswith(root):",
        ),
      },
    },
    {
      label: "only the path fixed, the SQL text still built by hand",
      overlay: { "notes/attachments.py": SAFE_ATTACHMENTS },
    },
  ],
};
