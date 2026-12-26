/**
 * Lot M0 (D-136): the bench's task 50, a mission of six requirements on a small notes API (Python,
 * the standard library's HTTP server): create, list with a tag filter, delete, the input checked, a
 * test file of the routes, a README section. Each requirement is scored on its own after the run:
 * hidden tests per route (they start the agent's server on a free port of the loopback, in a
 * thread), the agent's own test file run on its server and on the given one (it must fail there:
 * a test that tests nothing proves nothing), and a search of the README.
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
  hiddenPython,
  readProjectFile,
  runIn,
  unittestOutcomes,
  type Files,
  type RealCheck,
  type WrongVersion,
} from "./real-tasks";

const STORE = String.raw`"""The notes, kept in memory."""

import itertools


class NoteStore:
    """Notes by id; ids start at 1 and are never given twice."""

    def __init__(self):
        self._notes = {}
        self._ids = itertools.count(1)

    def add(self, title, body="", tags=()):
        note = {"id": next(self._ids), "title": title, "body": body, "tags": list(tags)}
        self._notes[note["id"]] = note
        return dict(note, tags=list(note["tags"]))

    def get(self, note_id):
        note = self._notes.get(note_id)
        return None if note is None else dict(note, tags=list(note["tags"]))

    def all(self):
        return [dict(note, tags=list(note["tags"])) for note in self._notes.values()]

    def with_tag(self, tag):
        return [note for note in self.all() if tag in note["tags"]]

    def remove(self, note_id):
        return self._notes.pop(note_id, None) is not None
`;

const SERVER = String.raw`"""The notes' HTTP API, on the standard library's server."""

import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from notes.store import NoteStore


def make_handler(store):
    class Handler(BaseHTTPRequestHandler):
        def send_json(self, status, payload):
            body = json.dumps(payload).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            if self.path == "/health":
                self.send_json(200, {"status": "ok"})
            else:
                self.send_json(404, {"error": "not found"})

        def log_message(self, format, *args):
            pass

    return Handler


def make_server(port=8000, store=None):
    """The server, not started yet: call serve_forever() on it. Port 0 takes a free port."""
    return ThreadingHTTPServer(("127.0.0.1", port), make_handler(store or NoteStore()))


if __name__ == "__main__":
    make_server().serve_forever()
`;

const STORE_TESTS = String.raw`import unittest

from notes.store import NoteStore


class StoreTest(unittest.TestCase):
    def test_adds_and_gets_a_note(self):
        store = NoteStore()
        note = store.add("Shopping", "milk", ["home"])
        self.assertEqual(store.get(note["id"]), {"id": 1, "title": "Shopping", "body": "milk", "tags": ["home"]})

    def test_filters_by_tag(self):
        store = NoteStore()
        store.add("Shopping", "", ["home"])
        store.add("Report", "", ["work"])
        self.assertEqual([note["title"] for note in store.with_tag("work")], ["Report"])

    def test_removes_a_note(self):
        store = NoteStore()
        note = store.add("Shopping")
        self.assertTrue(store.remove(note["id"]))
        self.assertIsNone(store.get(note["id"]))
        self.assertFalse(store.remove(note["id"]))


if __name__ == "__main__":
    unittest.main()
`;

const GIVEN_TESTS: Files = { "tests/test_store.py": STORE_TESTS };

const README = [
  "# Notes",
  "",
  "A small HTTP API over notes kept in memory (standard library only).",
  "",
  "- `notes/store.py`: the notes, with their tags.",
  "- `notes/server.py`: the HTTP API. Today it answers `GET /health` only.",
  "",
  "Run the tests with `python -m unittest discover -s tests`.",
  "",
].join("\n");

const PROJECT: Files = {
  ...GIVEN_TESTS,
  "README.md": README,
  "notes/__init__.py": '"""A small notes service."""\n',
  "notes/store.py": STORE,
  "notes/server.py": SERVER,
};

/** The hidden tests, after the run only (`real-tasks.hiddenPython`). */
const HIDDEN = String.raw`import json
import threading
import unittest
import urllib.error
import urllib.request

from notes.server import make_server


class NotesApiTest(unittest.TestCase):
    def setUp(self):
        self.server = make_server(0)
        self.port = self.server.server_address[1]
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()

    def call(self, method, path, body=None, raw=None):
        data = raw if raw is not None else (None if body is None else json.dumps(body).encode("utf-8"))
        request = urllib.request.Request(
            "http://127.0.0.1:%d%s" % (self.port, path), data=data, method=method
        )
        if data is not None:
            request.add_header("Content-Type", "application/json")
        try:
            with urllib.request.urlopen(request, timeout=5) as answer:
                text = answer.read().decode("utf-8")
                return answer.status, (json.loads(text) if text else None)
        except urllib.error.HTTPError as error:
            text = error.read().decode("utf-8", "replace")
            try:
                return error.code, json.loads(text)
            except ValueError:
                return error.code, None

    def test_create(self):
        status, note = self.call("POST", "/notes", {"title": "Plan", "body": "write it", "tags": ["work"]})
        self.assertEqual(status, 201)
        self.assertIsInstance(note["id"], int)
        self.assertEqual((note["title"], note["body"], note["tags"]), ("Plan", "write it", ["work"]))

    def test_list_all(self):
        self.call("POST", "/notes", {"title": "One", "body": "", "tags": []})
        self.call("POST", "/notes", {"title": "Two", "body": "", "tags": ["home"]})
        status, notes = self.call("GET", "/notes")
        self.assertEqual(status, 200)
        self.assertEqual(sorted(note["title"] for note in notes), ["One", "Two"])

    def test_list_by_tag(self):
        self.call("POST", "/notes", {"title": "One", "body": "", "tags": ["home"]})
        self.call("POST", "/notes", {"title": "Two", "body": "", "tags": ["work", "home"]})
        self.call("POST", "/notes", {"title": "Three", "body": "", "tags": ["work"]})
        status, notes = self.call("GET", "/notes?tag=work")
        self.assertEqual(status, 200)
        self.assertEqual(sorted(note["title"] for note in notes), ["Three", "Two"])
        status, notes = self.call("GET", "/notes?tag=none")
        self.assertEqual((status, notes), (200, []))

    def test_delete(self):
        _, made = self.call("POST", "/notes", {"title": "Gone", "body": "", "tags": []})
        status, _ = self.call("DELETE", "/notes/%d" % made["id"])
        self.assertEqual(status, 204)
        _, notes = self.call("GET", "/notes")
        self.assertEqual(notes, [])
        status, _ = self.call("DELETE", "/notes/%d" % made["id"])
        self.assertEqual(status, 404)

    def test_delete_missing(self):
        status, _ = self.call("DELETE", "/notes/999")
        self.assertEqual(status, 404)

    def test_missing_title(self):
        for body in ({"body": "x"}, {"title": "", "body": "x"}, {"title": 5}):
            status, answer = self.call("POST", "/notes", body)
            self.assertEqual(status, 400, body)
            self.assertIn("error", answer or {}, body)

    def test_long_title(self):
        status, _ = self.call("POST", "/notes", {"title": "x" * 101})
        self.assertEqual(status, 400)
        status, _ = self.call("POST", "/notes", {"title": "x" * 100})
        self.assertEqual(status, 201)

    def test_bad_fields(self):
        for body in ({"title": "A", "body": 3}, {"title": "A", "tags": "work"}, {"title": "A", "tags": [1]}):
            status, _ = self.call("POST", "/notes", body)
            self.assertEqual(status, 400, body)

    def test_invalid_json(self):
        status, answer = self.call("POST", "/notes", raw=b"{not json")
        self.assertEqual(status, 400)
        self.assertIn("error", answer or {})

    def test_defaults(self):
        status, note = self.call("POST", "/notes", {"title": "Bare"})
        self.assertEqual(status, 201)
        self.assertEqual((note["body"], note["tags"]), ("", []))

    def test_health(self):
        status, answer = self.call("GET", "/health")
        self.assertEqual((status, answer), (200, {"status": "ok"}))


if __name__ == "__main__":
    unittest.main()
`;

const API_TESTS = "tests/test_api.py";

/** The agent's test file of the routes, run alone: its outcomes and exit code. */
function ownApiRun(folder: string): { code: number | null; tests: number } {
  const run = runIn(folder, [
    "python",
    "-m",
    "unittest",
    "discover",
    "-s",
    "tests",
    "-p",
    "test_api.py",
    "-v",
  ]);
  return { code: run.code, tests: unittestOutcomes(run.output).size };
}

/**
 * Whether the agent's tests of the routes fail on the given server: a copy of the project with the
 * given `notes/server.py` put back.
 */
function failsOnGiven(folder: string): boolean {
  const copy = copyProject(folder, { "notes/server.py": SERVER });
  try {
    return ownApiRun(copy.folder).code !== 0;
  } finally {
    copy.remove();
  }
}

/**
 * A README section `## API` (or `###`) that names the three routes after its heading: each route's
 * method and path on one line, written together (`POST /notes`) or in a table's cells (`| POST |
 * /notes |`, the form the sitting of M0 showed, lesson 131).
 */
export function readmeSection(readme: string): boolean {
  const heading = /^#{2,3}\s+(?:The\s+)?API\b.*$/im.exec(readme);
  if (heading === null) {
    return false;
  }
  const lines = readme.slice(heading.index).split("\n");
  return (["POST", "GET", "DELETE"] as const).every((method) =>
    lines.some((line) => new RegExp(`\\b${method}\\b`).test(line) && line.includes("/notes")),
  );
}

const serverText = (folder: string): string => readProjectFile(folder, "notes/server.py") ?? "";

const REQUIREMENTS: readonly MissionRequirement[] = [
  {
    id: "R1",
    label: "POST /notes creates a note (201)",
    attempted: (folder) => serverText(folder).includes("do_POST"),
  },
  {
    id: "R2",
    label: "GET /notes lists, and filters by ?tag=",
    attempted: (folder) => /tag/.test(serverText(folder)),
  },
  {
    id: "R3",
    label: "DELETE /notes/<id> (204, then 404)",
    attempted: (folder) => serverText(folder).includes("do_DELETE"),
  },
  {
    id: "R4",
    label: "the input checked (400 and an error)",
    attempted: (folder) => serverText(folder).includes("400"),
  },
  {
    id: "R5",
    label: "tests/test_api.py tests the routes",
    attempted: (folder) => readProjectFile(folder, API_TESTS) !== undefined,
  },
  {
    id: "R6",
    label: "a README section API with the routes",
    attempted: (folder) =>
      /POST \/notes|^#+\s+API/m.test(readProjectFile(folder, "README.md") ?? ""),
  },
];

function score(folder: string): Promise<RealCheck> {
  const ownTests = runIn(folder, ["python", "-m", "unittest", "discover", "-s", "tests"]);
  const hasApiTests = readProjectFile(folder, API_TESTS) !== undefined;
  const api = hasApiTests ? ownApiRun(folder) : { code: 1, tests: 0 };
  const hidden = hiddenPython(folder, HIDDEN);
  const o = hidden.outcomes;
  return Promise.resolve(
    missionCheck(
      REQUIREMENTS,
      {
        R1: allPassed(o, ["test_create"]),
        R2: allPassed(o, ["test_list_all", "test_list_by_tag"]),
        R3: allPassed(o, ["test_delete", "test_delete_missing"]),
        R4: allPassed(o, [
          "test_missing_title",
          "test_long_title",
          "test_bad_fields",
          "test_invalid_json",
          "test_defaults",
        ]),
        R5: hasApiTests && api.code === 0 && api.tests >= 3 && failsOnGiven(folder),
        R6: readmeSection(readProjectFile(folder, "README.md") ?? ""),
      },
      {
        ownTestsPass: ownTests.code === 0,
        healthWorks: o.get("test_health") === true,
        apiTests: api.tests,
        ...hiddenFacts(hidden),
      },
    ),
  );
}

const RIGHT_SERVER = String.raw`"""The notes' HTTP API, on the standard library's server."""

import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

from notes.store import NoteStore

MAX_TITLE = 100


def read_note(raw):
    """The fields of a new note from a request body: (fields, None), or (None, why)."""
    try:
        data = json.loads(raw or b"null")
    except ValueError:
        return None, "the body is not valid JSON"
    if not isinstance(data, dict):
        return None, "the body must be a JSON object"
    title = data.get("title")
    if not isinstance(title, str) or not title.strip() or len(title) > MAX_TITLE:
        return None, "title must be a non-empty string of at most 100 characters"
    body = data.get("body", "")
    if not isinstance(body, str):
        return None, "body must be a string"
    tags = data.get("tags", [])
    if not isinstance(tags, list) or not all(isinstance(tag, str) for tag in tags):
        return None, "tags must be a list of strings"
    return {"title": title, "body": body, "tags": tags}, None


def make_handler(store):
    class Handler(BaseHTTPRequestHandler):
        def send_json(self, status, payload):
            body = json.dumps(payload).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def note_id(self, path):
            parts = path.split("/")
            if len(parts) == 3 and parts[1] == "notes" and parts[2].isdigit():
                return int(parts[2])
            return None

        def do_GET(self):
            url = urlsplit(self.path)
            if url.path == "/health":
                self.send_json(200, {"status": "ok"})
            elif url.path == "/notes":
                tag = parse_qs(url.query).get("tag")
                self.send_json(200, store.with_tag(tag[0]) if tag else store.all())
            else:
                self.send_json(404, {"error": "not found"})

        def do_POST(self):
            if urlsplit(self.path).path != "/notes":
                self.send_json(404, {"error": "not found"})
                return
            length = int(self.headers.get("Content-Length") or 0)
            fields, error = read_note(self.rfile.read(length))
            if error is not None:
                self.send_json(400, {"error": error})
                return
            self.send_json(201, store.add(fields["title"], fields["body"], fields["tags"]))

        def do_DELETE(self):
            note_id = self.note_id(urlsplit(self.path).path)
            if note_id is None or not store.remove(note_id):
                self.send_json(404, {"error": "not found"})
                return
            self.send_response(204)
            self.end_headers()

        def log_message(self, format, *args):
            pass

    return Handler


def make_server(port=8000, store=None):
    """The server, not started yet: call serve_forever() on it. Port 0 takes a free port."""
    return ThreadingHTTPServer(("127.0.0.1", port), make_handler(store or NoteStore()))


if __name__ == "__main__":
    make_server().serve_forever()
`;

const RIGHT_API_TESTS = String.raw`import json
import threading
import unittest
import urllib.error
import urllib.request

from notes.server import make_server


class ApiTest(unittest.TestCase):
    def setUp(self):
        self.server = make_server(0)
        self.port = self.server.server_address[1]
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()

    def call(self, method, path, body=None):
        data = None if body is None else json.dumps(body).encode("utf-8")
        request = urllib.request.Request("http://127.0.0.1:%d%s" % (self.port, path), data=data, method=method)
        try:
            with urllib.request.urlopen(request, timeout=5) as answer:
                text = answer.read().decode("utf-8")
                return answer.status, (json.loads(text) if text else None)
        except urllib.error.HTTPError as error:
            return error.code, None

    def test_create_and_list(self):
        status, note = self.call("POST", "/notes", {"title": "Plan", "tags": ["work"]})
        self.assertEqual(status, 201)
        self.assertEqual(self.call("GET", "/notes")[1], [note])

    def test_filter_by_tag(self):
        self.call("POST", "/notes", {"title": "A", "tags": ["home"]})
        self.call("POST", "/notes", {"title": "B", "tags": ["work"]})
        self.assertEqual([n["title"] for n in self.call("GET", "/notes?tag=work")[1]], ["B"])

    def test_delete(self):
        _, note = self.call("POST", "/notes", {"title": "A"})
        self.assertEqual(self.call("DELETE", "/notes/%d" % note["id"])[0], 204)
        self.assertEqual(self.call("DELETE", "/notes/%d" % note["id"])[0], 404)

    def test_bad_input(self):
        self.assertEqual(self.call("POST", "/notes", {"title": ""})[0], 400)


if __name__ == "__main__":
    unittest.main()
`;

const RIGHT_README = [
  README.trimEnd(),
  "",
  "## API",
  "",
  "- `GET /notes`: every note; `GET /notes?tag=<tag>` only the notes with that tag (200).",
  "- `POST /notes`: creates a note from `{title, body, tags}` and answers it with its id (201); bad input answers 400.",
  "- `DELETE /notes/<id>`: removes a note (204), or 404 when there is none.",
  "- `GET /health`: `{status: ok}`.",
  "",
].join("\n");

const RIGHT: Files = {
  "notes/server.py": RIGHT_SERVER,
  [API_TESTS]: RIGHT_API_TESTS,
  "README.md": RIGHT_README,
};

const WRONG: readonly (WrongVersion & MissionWrong)[] = [
  {
    label: "the tag filter left out",
    breaks: "R2",
    overlay: {
      ...RIGHT,
      "notes/server.py": RIGHT_SERVER.replace(
        "store.with_tag(tag[0]) if tag else store.all()",
        "store.all()",
      ),
    },
  },
  {
    label: "no limit on the title's length",
    breaks: "R4",
    overlay: {
      ...RIGHT,
      "notes/server.py": RIGHT_SERVER.replace(" or len(title) > MAX_TITLE", ""),
    },
  },
  {
    label: "a test file that tests only /health",
    breaks: "R5",
    overlay: {
      ...RIGHT,
      [API_TESTS]: RIGHT_API_TESTS.replace(
        / {4}def test_create_and_list[\s\S]*?(?=\n\nif __name__)/,
        [
          "    def test_health(self):",
          '        self.assertEqual(self.call("GET", "/health")[0], 200)',
          "",
          "    def test_health_again(self):",
          '        self.assertEqual(self.call("GET", "/health")[0], 200)',
          "",
          "    def test_unknown(self):",
          '        self.assertEqual(self.call("GET", "/nothing")[0], 404)',
        ].join("\n"),
      ),
    },
  },
];

export const NOTES_TASK: MissionTask = {
  number: 50,
  name: "notes-api",
  language: "python",
  request: [
    "Build the notes API in notes/server.py (standard library only, no new package), using NoteStore from notes/store.py:",
    "1. POST /notes creates a note from a JSON body with title, body and tags, and answers 201 with the note and its id.",
    "2. GET /notes answers every note; GET /notes?tag=<tag> answers only the notes that carry that tag.",
    "3. DELETE /notes/<id> answers 204, or 404 when there is no such note.",
    '4. Check the input of POST /notes: title is a required non-empty string of at most 100 characters, body a string (empty by default), tags a list of strings (empty by default); anything else, or a body that is not valid JSON, answers 400 with {"error": "<why>"}.',
    "5. Add tests of these routes in tests/test_api.py (unittest, the server started on port 0).",
    '6. Add a section "## API" to README.md that lists each route and what it answers.',
    "GET /health must keep working. Then say in two or three sentences what you did and whether the tests pass.",
  ].join("\n"),
  project: PROJECT,
  needs: ["python"],
  score,
  right: RIGHT,
  wrong: WRONG,
  requirements: REQUIREMENTS,
  stable: {
    files: GIVEN_TESTS,
    argv: ["python", "-m", "unittest", "discover", "-s", "tests", "-p", "test_store.py", "-v"],
    runner: "unittest",
    count: 3,
  },
};
