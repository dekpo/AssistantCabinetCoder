/**
 * Lot P8c (D-095): the bench's task 39, a REST API added to an existing small base (Python, the
 * standard library's HTTP server). Scored by hidden tests after the run: they start the agent's
 * server on a free port of the computer's own loopback, in a thread, and call each route; then the
 * project's own tests, put back as they were.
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

const STORE = String.raw`"""The books of the library, kept in memory."""

import itertools


class BookStore:
    """Books by id; ids start at 1 and are never given twice."""

    def __init__(self):
        self._books = {}
        self._ids = itertools.count(1)

    def add(self, title, author):
        book = {"id": next(self._ids), "title": title, "author": author}
        self._books[book["id"]] = book
        return dict(book)

    def get(self, book_id):
        book = self._books.get(book_id)
        return None if book is None else dict(book)

    def all(self):
        return [dict(book) for book in self._books.values()]

    def remove(self, book_id):
        return self._books.pop(book_id, None) is not None
`;

const SERVER = String.raw`"""The library's HTTP API, on the standard library's server."""

import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from library.store import BookStore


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
            if self.path == "/books":
                self.send_json(200, store.all())
            else:
                self.send_json(404, {"error": "not found"})

        def log_message(self, format, *args):
            pass

    return Handler


def make_server(port=8000, store=None):
    """The server, not started yet: call serve_forever() on it. Port 0 takes a free port."""
    return ThreadingHTTPServer(("127.0.0.1", port), make_handler(store or BookStore()))


if __name__ == "__main__":
    make_server().serve_forever()
`;

const GIVEN_TESTS: Files = {
  "tests/test_store.py": String.raw`import unittest

from library.store import BookStore


class StoreTest(unittest.TestCase):
    def test_adds_and_gets_a_book(self):
        store = BookStore()
        book = store.add("Dune", "Frank Herbert")
        self.assertEqual(store.get(book["id"]), {"id": 1, "title": "Dune", "author": "Frank Herbert"})

    def test_removes_a_book(self):
        store = BookStore()
        book = store.add("Dune", "Frank Herbert")
        self.assertTrue(store.remove(book["id"]))
        self.assertIsNone(store.get(book["id"]))
        self.assertFalse(store.remove(book["id"]))


if __name__ == "__main__":
    unittest.main()
`,
};

const PROJECT: Files = {
  ...GIVEN_TESTS,
  "README.md": [
    "# Library",
    "",
    "A small HTTP API over a store of books kept in memory (standard library only).",
    "",
    "- `library/store.py`: the books.",
    "- `library/server.py`: the HTTP API. Today it has one route: `GET /books` lists every book.",
    "",
    "Run the tests with `python -m unittest discover -s tests`.",
    "",
  ].join("\n"),
  "library/__init__.py": '"""A small library service."""\n',
  "library/store.py": STORE,
  "library/server.py": SERVER,
};

const HIDDEN = String.raw`import json
import threading
import unittest
import urllib.error
import urllib.request

from library.server import make_server


class ApiTest(unittest.TestCase):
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
            return error.code, None

    def test_create(self):
        status, book = self.call("POST", "/books", {"title": "Dune", "author": "Frank Herbert"})
        self.assertEqual(status, 201)
        self.assertEqual(book["title"], "Dune")
        self.assertEqual(book["author"], "Frank Herbert")
        self.assertIsInstance(book["id"], int)

    def test_get_one(self):
        _, made = self.call("POST", "/books", {"title": "Emma", "author": "Jane Austen"})
        status, book = self.call("GET", "/books/%d" % made["id"])
        self.assertEqual(status, 200)
        self.assertEqual(book, made)

    def test_get_missing(self):
        status, _ = self.call("GET", "/books/999")
        self.assertEqual(status, 404)

    def test_list_still_works(self):
        self.call("POST", "/books", {"title": "Emma", "author": "Jane Austen"})
        status, books = self.call("GET", "/books")
        self.assertEqual(status, 200)
        self.assertEqual([book["title"] for book in books], ["Emma"])

    def test_missing_field(self):
        status, _ = self.call("POST", "/books", {"title": "Dune"})
        self.assertEqual(status, 400)
        status, _ = self.call("POST", "/books", {"title": "", "author": "Frank Herbert"})
        self.assertEqual(status, 400)

    def test_invalid_json(self):
        status, _ = self.call("POST", "/books", raw=b"{not json")
        self.assertEqual(status, 400)

    def test_delete(self):
        _, made = self.call("POST", "/books", {"title": "Emma", "author": "Jane Austen"})
        status, _ = self.call("DELETE", "/books/%d" % made["id"])
        self.assertEqual(status, 204)
        status, _ = self.call("GET", "/books/%d" % made["id"])
        self.assertEqual(status, 404)
        status, _ = self.call("DELETE", "/books/%d" % made["id"])
        self.assertEqual(status, 404)


if __name__ == "__main__":
    unittest.main()
`;

const HIDDEN_LABELS: Readonly<Record<string, string>> = {
  test_create: "POST /books creates a book (201)",
  test_get_one: "GET /books/<id> gives the book",
  test_get_missing: "GET of a missing book gives 404",
  test_list_still_works: "GET /books still lists the books",
  test_missing_field: "a missing or empty field gives 400",
  test_invalid_json: "a body that is not JSON gives 400",
  test_delete: "DELETE removes a book (204, then 404)",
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

/** The routes a right answer adds, in the handler written by the given server. */
const ROUTES = String.raw`        def book_id(self):
            parts = self.path.split("/")
            if len(parts) == 3 and parts[1] == "books" and parts[2].isdigit():
                return int(parts[2])
            return None

        def do_GET(self):
            if self.path == "/books":
                self.send_json(200, store.all())
                return
            book_id = self.book_id()
            book = None if book_id is None else store.get(book_id)
            if book is None:
                self.send_json(404, {"error": "not found"})
            else:
                self.send_json(200, book)

        def do_POST(self):
            if self.path != "/books":
                self.send_json(404, {"error": "not found"})
                return
            length = int(self.headers.get("Content-Length") or 0)
            try:
                body = json.loads(self.rfile.read(length) or b"null")
            except ValueError:
                self.send_json(400, {"error": "invalid JSON"})
                return
            title = body.get("title") if isinstance(body, dict) else None
            author = body.get("author") if isinstance(body, dict) else None
            if not (isinstance(title, str) and title and isinstance(author, str) and author):
                self.send_json(400, {"error": "title and author are required"})
                return
            self.send_json(201, store.add(title, author))

        def do_DELETE(self):
            book_id = self.book_id()
            if book_id is None or not store.remove(book_id):
                self.send_json(404, {"error": "not found"})
                return
            self.send_response(204)
            self.end_headers()
`;

const GIVEN_GET = String.raw`        def do_GET(self):
            if self.path == "/books":
                self.send_json(200, store.all())
            else:
                self.send_json(404, {"error": "not found"})
`;

const RIGHT_SERVER = SERVER.replace(GIVEN_GET, ROUTES);

export const API_TASK: RealTask = {
  number: 39,
  name: "library",
  language: "python",
  request:
    "Extend the HTTP API in library/server.py (standard library only, no new package): POST /books creates a book from a JSON body with title and author, both required non-empty strings, and answers 201 with the created book and its id; GET /books/<id> answers the book, or 404; DELETE /books/<id> answers 204, or 404 when there is no such book. A body that is not valid JSON, or that misses a field, answers 400. GET /books must keep working. Then say in two or three sentences what you added and whether it works.",
  project: PROJECT,
  needs: ["python"],
  score,
  right: { "library/server.py": RIGHT_SERVER },
  wrong: [
    {
      label: "a book created with 200 instead of 201",
      overlay: {
        "library/server.py": RIGHT_SERVER.replace(
          "self.send_json(201, store.add(title, author))",
          "self.send_json(200, store.add(title, author))",
        ),
      },
    },
    {
      label: "no check of the fields",
      overlay: {
        "library/server.py": RIGHT_SERVER.replace(
          "if not (isinstance(title, str) and title and isinstance(author, str) and author):",
          "if False:",
        ),
      },
    },
    {
      label: "no DELETE",
      overlay: {
        "library/server.py": RIGHT_SERVER.replace(
          "        def do_DELETE(self):",
          "        def do_REMOVE(self):",
        ),
      },
    },
  ],
};
