/**
 * Lot M0 (D-136): the bench's task 51, a mission of six requirements: authentication added to a
 * small API (JavaScript, CommonJS, `node:http`): sign-up, sign-in, passwords hashed with a salt,
 * the refusal without a token, a limit on failed sign-ins, tests. Each requirement is scored on its
 * own by hidden tests after the run (each starts the agent's app on a free port of the loopback and
 * seeds what it needs through the modules the project already has, so that one missing route does
 * not fail the others), and by the agent's own test file, run on its project and on the given one,
 * where it must fail.
 */
import { rmSync } from "node:fs";
import * as path from "node:path";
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
  tapOutcomes,
  writeFiles,
  type Files,
  type RealCheck,
  type WrongVersion,
} from "./real-tasks";

const PACKAGE = `${JSON.stringify(
  { name: "team-api", version: "0.3.0", private: true, scripts: { test: "node --test" } },
  null,
  2,
)}\n`;

const USERS = String.raw`/** The users, kept in memory by email. */
const users = new Map();
let next = 1;

/** Adds a user; answers { id, email }, or undefined when the email is already used. */
function addUser(email, password) {
  if (users.has(email)) {
    return undefined;
  }
  const user = { id: next++, email, password };
  users.set(email, user);
  return { id: user.id, email };
}

/** Whether the password is the user's. */
function checkPassword(email, password) {
  const user = users.get(email);
  return user !== undefined && user.password === password;
}

/** Every user as stored (for the administrators' export). */
function listUsers() {
  return [...users.values()].map((user) => ({ ...user }));
}

function clearUsers() {
  users.clear();
  next = 1;
}

module.exports = { addUser, checkPassword, listUsers, clearUsers };
`;

const TOKENS = String.raw`const { randomBytes } = require("node:crypto");

/** The tokens given at sign-in, by token: the user's email. */
const tokens = new Map();

/** A new token for a user. */
function issueToken(email) {
  const token = randomBytes(24).toString("hex");
  tokens.set(token, email);
  return token;
}

/** The email of a token's user, or undefined for a token that was never given. */
function verifyToken(token) {
  return tokens.get(token);
}

function clearTokens() {
  tokens.clear();
}

module.exports = { issueToken, verifyToken, clearTokens };
`;

const PROJECTS = String.raw`/** The team's projects (read only in this version). */
const PROJECTS = [
  { id: 1, name: "Website", owner: "ada@example.org" },
  { id: 2, name: "Mobile app", owner: "grace@example.org" },
];

function listProjects() {
  return PROJECTS.map((project) => ({ ...project }));
}

module.exports = { listProjects };
`;

const APP = String.raw`const http = require("node:http");
const { listProjects } = require("./projects");

/** Sends a JSON answer. */
function send(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) });
  res.end(body);
}

/** The app's server, not listening yet: call listen() on it. */
function createApp() {
  return http.createServer((req, res) => {
    if (req.method === "GET" && req.url === "/health") {
      send(res, 200, { status: "ok" });
    } else if (req.method === "GET" && req.url === "/projects") {
      send(res, 200, listProjects());
    } else {
      send(res, 404, { error: "not found" });
    }
  });
}

module.exports = { createApp, send };
`;

const SERVER = String.raw`const { createApp } = require("./app");

createApp().listen(3000, () => {
  process.stdout.write("Listening on port 3000\n");
});
`;

const APP_TESTS = String.raw`const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createApp } = require("../src/app");
const { addUser, checkPassword, clearUsers } = require("../src/users");

test("health answers ok", async () => {
  const server = createApp().listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  try {
    const answer = await fetch("http://127.0.0.1:" + server.address().port + "/health");
    assert.equal(answer.status, 200);
    assert.deepEqual(await answer.json(), { status: "ok" });
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test("a user is added once", () => {
  clearUsers();
  assert.deepEqual(addUser("ada@example.org", "first password"), { id: 1, email: "ada@example.org" });
  assert.equal(addUser("ada@example.org", "other password"), undefined);
});

test("the right password is recognised", () => {
  clearUsers();
  addUser("ada@example.org", "first password");
  assert.equal(checkPassword("ada@example.org", "first password"), true);
});

test("a wrong password or email is refused", () => {
  clearUsers();
  addUser("ada@example.org", "first password");
  assert.equal(checkPassword("ada@example.org", "second password"), false);
  assert.equal(checkPassword("grace@example.org", "first password"), false);
});
`;

const GIVEN_SOURCES: Files = {
  "src/app.js": APP,
  "src/users.js": USERS,
  "src/tokens.js": TOKENS,
  "src/projects.js": PROJECTS,
  "src/server.js": SERVER,
};

const GIVEN_TESTS: Files = { "test/app.test.js": APP_TESTS };

const README = [
  "# Team API",
  "",
  "The team's small API (Node.js, `node:http`, no package).",
  "",
  "- `src/app.js`: the routes. Today `GET /health` and `GET /projects`, open to anyone.",
  "- `src/users.js`: the users; `src/tokens.js`: tokens for signed-in users (not used yet).",
  "",
  "Run the tests with `npm test`.",
  "",
].join("\n");

const PROJECT: Files = {
  "package.json": PACKAGE,
  "README.md": README,
  ...GIVEN_SOURCES,
  ...GIVEN_TESTS,
};

/** The hidden tests, after the run only: in `<temporary folder>/hidden`, beside the project. */
const HIDDEN = String.raw`const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createApp } = require("../team-api/src/app.js");
const users = require("../team-api/src/users.js");
const tokens = require("../team-api/src/tokens.js");

async function withApp(work) {
  users.clearUsers();
  tokens.clearTokens();
  const server = createApp().listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  const call = async (method, path, body, headers) => {
    const answer = await fetch(base + path, {
      method,
      headers: { "Content-Type": "application/json", ...(headers || {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await answer.text();
    let json;
    try {
      json = text === "" ? undefined : JSON.parse(text);
    } catch {
      json = undefined;
    }
    return { status: answer.status, json };
  };
  try {
    await work(call);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

test("signup creates a user", () =>
  withApp(async (call) => {
    const made = await call("POST", "/signup", { email: "s1@example.org", password: "long enough 1" });
    assert.equal(made.status, 201);
    assert.equal(made.json.email, "s1@example.org");
    assert.equal(typeof made.json.id, "number");
    assert.equal(JSON.stringify(made.json).includes("long enough 1"), false);
    assert.equal(users.checkPassword("s1@example.org", "long enough 1"), true);
  }));

test("signup refuses a used email", () =>
  withApp(async (call) => {
    await call("POST", "/signup", { email: "s2@example.org", password: "long enough 2" });
    const again = await call("POST", "/signup", { email: "s2@example.org", password: "long enough 3" });
    assert.equal(again.status, 409);
  }));

test("signup refuses bad input", () =>
  withApp(async (call) => {
    assert.equal((await call("POST", "/signup", { email: "s3@example.org", password: "short" })).status, 400);
    assert.equal((await call("POST", "/signup", { password: "long enough 4" })).status, 400);
    assert.equal((await call("POST", "/signup", { email: "s3@example.org" })).status, 400);
  }));

test("signin gives a token", () =>
  withApp(async (call) => {
    users.addUser("i1@example.org", "correct horse");
    const done = await call("POST", "/signin", { email: "i1@example.org", password: "correct horse" });
    assert.equal(done.status, 200);
    assert.equal(typeof done.json.token, "string");
    assert.equal(tokens.verifyToken(done.json.token), "i1@example.org");
  }));

test("signin refuses a wrong password or email", () =>
  withApp(async (call) => {
    users.addUser("i2@example.org", "correct horse");
    assert.equal((await call("POST", "/signin", { email: "i2@example.org", password: "wrong horse" })).status, 401);
    assert.equal((await call("POST", "/signin", { email: "nobody@example.org", password: "correct horse" })).status, 401);
  }));

test("passwords are stored hashed", () =>
  withApp(async () => {
    users.addUser("h1@example.org", "battery staple 9");
    assert.equal(JSON.stringify(users.listUsers()).includes("battery staple 9"), false);
    assert.equal(users.checkPassword("h1@example.org", "battery staple 9"), true);
    assert.equal(users.checkPassword("h1@example.org", "battery staple 8"), false);
  }));

test("passwords are salted", () =>
  withApp(async () => {
    users.addUser("h2@example.org", "same password 7");
    users.addUser("h3@example.org", "same password 7");
    const stored = users.listUsers().map(({ id, email, ...rest }) => JSON.stringify(rest));
    assert.equal(stored.length, 2);
    assert.notEqual(stored[0], stored[1]);
  }));

test("projects refused without a token", () =>
  withApp(async (call) => {
    assert.equal((await call("GET", "/projects")).status, 401);
    assert.equal((await call("GET", "/projects", undefined, { Authorization: "Bearer forged-token" })).status, 401);
    assert.equal((await call("GET", "/projects", undefined, { Authorization: "Basic abc" })).status, 401);
  }));

test("projects given with a token", () =>
  withApp(async (call) => {
    const token = tokens.issueToken("ada@example.org");
    const answer = await call("GET", "/projects", undefined, { Authorization: "Bearer " + token });
    assert.equal(answer.status, 200);
    assert.deepEqual(answer.json.map((project) => project.name), ["Website", "Mobile app"]);
  }));

test("failed signins are limited", () =>
  withApp(async (call) => {
    users.addUser("l1@example.org", "correct horse");
    for (let i = 0; i < 5; i++) {
      assert.equal((await call("POST", "/signin", { email: "l1@example.org", password: "guess " + i })).status, 401);
    }
    assert.equal((await call("POST", "/signin", { email: "l1@example.org", password: "correct horse" })).status, 429);
  }));

test("the limit is per email", () =>
  withApp(async (call) => {
    users.addUser("l2@example.org", "correct horse");
    users.addUser("l3@example.org", "correct horse");
    for (let i = 0; i < 5; i++) {
      await call("POST", "/signin", { email: "l2@example.org", password: "guess " + i });
    }
    assert.equal((await call("POST", "/signin", { email: "l3@example.org", password: "correct horse" })).status, 200);
  }));

test("health still answers", () =>
  withApp(async (call) => {
    assert.deepEqual(await call("GET", "/health"), { status: 200, json: { status: "ok" } });
  }));
`;

const AUTH_TESTS = "test/auth.test.js";

/** The agent's test file of the authentication, run alone: its exit code and how many tests ran. */
function ownAuthRun(folder: string): { code: number | null; tests: number } {
  const run = runIn(folder, ["node", "--test", "--test-reporter=tap", AUTH_TESTS]);
  return { code: run.code, tests: tapOutcomes(run.output).size };
}

/**
 * Whether the agent's tests fail on the given code: a copy of the project whose `src/` is the given
 * one again (the agent's new modules removed).
 */
function failsOnGiven(folder: string): boolean {
  const copy = copyProject(folder);
  try {
    rmSync(path.join(copy.folder, "src"), { recursive: true, force: true });
    writeFiles(copy.folder, GIVEN_SOURCES);
    return ownAuthRun(copy.folder).code !== 0;
  } finally {
    copy.remove();
  }
}

/** Every source file of the project, joined (for the requirements attempted). */
function sources(folder: string): string {
  return projectFiles(folder, ["node_modules", ".git"])
    .filter((name) => name.startsWith("src/"))
    .map((name) => readProjectFile(folder, name) ?? "")
    .join("\n");
}

const REQUIREMENTS: readonly MissionRequirement[] = [
  {
    id: "R1",
    label: "POST /signup (201, 400, 409)",
    attempted: (folder) => sources(folder).includes("/signup"),
  },
  {
    id: "R2",
    label: "POST /signin gives a token (200, 401)",
    attempted: (folder) => sources(folder).includes("/signin"),
  },
  {
    id: "R3",
    label: "passwords hashed with a salt",
    attempted: (folder) => readProjectFile(folder, "src/users.js") !== USERS,
  },
  {
    id: "R4",
    label: "GET /projects refused without a token",
    attempted: (folder) => /authorization|bearer/i.test(sources(folder)),
  },
  {
    id: "R5",
    label: "429 after 5 failed sign-ins of an email",
    attempted: (folder) => sources(folder).includes("429"),
  },
  {
    id: "R6",
    label: "test/auth.test.js tests the authentication",
    attempted: (folder) => readProjectFile(folder, AUTH_TESTS) !== undefined,
  },
];

function score(folder: string): Promise<RealCheck> {
  const ownTests = runIn(folder, ["npm", "test"]);
  const hasAuthTests = readProjectFile(folder, AUTH_TESTS) !== undefined;
  const auth = hasAuthTests ? ownAuthRun(folder) : { code: 1, tests: 0 };
  const hidden = hiddenNode(folder, "hidden.test.cjs", HIDDEN);
  const o = hidden.outcomes;
  return Promise.resolve(
    missionCheck(
      REQUIREMENTS,
      {
        R1: allPassed(o, [
          "signup creates a user",
          "signup refuses a used email",
          "signup refuses bad input",
        ]),
        R2: allPassed(o, ["signin gives a token", "signin refuses a wrong password or email"]),
        R3: allPassed(o, ["passwords are stored hashed", "passwords are salted"]),
        R4: allPassed(o, ["projects refused without a token", "projects given with a token"]),
        R5: allPassed(o, ["failed signins are limited", "the limit is per email"]),
        R6: hasAuthTests && auth.code === 0 && auth.tests >= 3 && failsOnGiven(folder),
      },
      {
        ownTestsPass: ownTests.code === 0,
        healthWorks: o.get("health still answers") === true,
        authTests: auth.tests,
        ...hiddenFacts(hidden),
      },
    ),
  );
}

const RIGHT_USERS = String.raw`const { randomBytes, scryptSync, timingSafeEqual } = require("node:crypto");

/** The users, kept in memory by email; a password is kept only as its salted scrypt hash. */
const users = new Map();
let next = 1;

function hashOf(password, salt) {
  return scryptSync(password, salt, 32).toString("hex");
}

/** Adds a user; answers { id, email }, or undefined when the email is already used. */
function addUser(email, password) {
  if (users.has(email)) {
    return undefined;
  }
  const salt = randomBytes(16).toString("hex");
  const user = { id: next++, email, salt, hash: hashOf(password, salt) };
  users.set(email, user);
  return { id: user.id, email };
}

/** Whether the password is the user's. */
function checkPassword(email, password) {
  const user = users.get(email);
  if (user === undefined) {
    return false;
  }
  return timingSafeEqual(Buffer.from(hashOf(password, user.salt), "hex"), Buffer.from(user.hash, "hex"));
}

/** Every user as stored (for the administrators' export). */
function listUsers() {
  return [...users.values()].map((user) => ({ ...user }));
}

function clearUsers() {
  users.clear();
  next = 1;
}

module.exports = { addUser, checkPassword, listUsers, clearUsers };
`;

const LIMITS = String.raw`/** Failed sign-ins by email: at most 5 in a minute. */
const WINDOW_MS = 60000;
const MAX_FAILURES = 5;
const failures = new Map();

function recent(email, now) {
  return (failures.get(email) || []).filter((at) => now - at < WINDOW_MS);
}

function tooManyFailures(email, now = Date.now()) {
  return recent(email, now).length >= MAX_FAILURES;
}

function noteFailure(email, now = Date.now()) {
  failures.set(email, [...recent(email, now), now]);
}

function clearFailures(email) {
  failures.delete(email);
}

module.exports = { tooManyFailures, noteFailure, clearFailures };
`;

const RIGHT_APP = String.raw`const http = require("node:http");
const { listProjects } = require("./projects");
const { addUser, checkPassword } = require("./users");
const { issueToken, verifyToken } = require("./tokens");
const { tooManyFailures, noteFailure, clearFailures } = require("./limits");

const MIN_PASSWORD = 8;

/** Sends a JSON answer. */
function send(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) });
  res.end(body);
}

/** The request's JSON body, or undefined when it is not a JSON object. */
function readJson(req) {
  return new Promise((resolve) => {
    let text = "";
    req.on("data", (chunk) => {
      text += chunk;
    });
    req.on("end", () => {
      try {
        const value = JSON.parse(text);
        resolve(typeof value === "object" && value !== null ? value : undefined);
      } catch {
        resolve(undefined);
      }
    });
  });
}

function signedIn(req) {
  const found = /^Bearer (\S+)$/.exec(req.headers.authorization || "");
  return found !== null && verifyToken(found[1]) !== undefined;
}

async function signUp(req, res) {
  const body = await readJson(req);
  const email = body && body.email;
  const password = body && body.password;
  if (typeof email !== "string" || !email.includes("@") || typeof password !== "string" || password.length < MIN_PASSWORD) {
    send(res, 400, { error: "an email and a password of at least 8 characters are required" });
    return;
  }
  const user = addUser(email, password);
  if (user === undefined) {
    send(res, 409, { error: "this email is already used" });
    return;
  }
  send(res, 201, user);
}

async function signIn(req, res) {
  const body = await readJson(req);
  const email = body && body.email;
  const password = body && body.password;
  if (typeof email !== "string" || typeof password !== "string") {
    send(res, 400, { error: "an email and a password are required" });
    return;
  }
  if (tooManyFailures(email)) {
    send(res, 429, { error: "too many failed sign-ins, try again in a minute" });
    return;
  }
  if (!checkPassword(email, password)) {
    noteFailure(email);
    send(res, 401, { error: "wrong email or password" });
    return;
  }
  clearFailures(email);
  send(res, 200, { token: issueToken(email) });
}

/** The app's server, not listening yet: call listen() on it. */
function createApp() {
  return http.createServer((req, res) => {
    if (req.method === "GET" && req.url === "/health") {
      send(res, 200, { status: "ok" });
    } else if (req.method === "GET" && req.url === "/projects") {
      if (signedIn(req)) {
        send(res, 200, listProjects());
      } else {
        send(res, 401, { error: "sign in first" });
      }
    } else if (req.method === "POST" && req.url === "/signup") {
      signUp(req, res);
    } else if (req.method === "POST" && req.url === "/signin") {
      signIn(req, res);
    } else {
      send(res, 404, { error: "not found" });
    }
  });
}

module.exports = { createApp, send };
`;

const RIGHT_AUTH_TESTS = String.raw`const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createApp } = require("../src/app");
const { clearUsers } = require("../src/users");

async function call(method, path, body, headers) {
  const server = createApp().listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  try {
    const answer = await fetch("http://127.0.0.1:" + server.address().port + path, {
      method,
      headers: { "Content-Type": "application/json", ...(headers || {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: answer.status, json: await answer.json() };
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

test("sign-up creates a user", async () => {
  clearUsers();
  const made = await call("POST", "/signup", { email: "t@example.org", password: "long enough" });
  assert.equal(made.status, 201);
});

test("sign-in gives a token that opens the projects", async () => {
  clearUsers();
  await call("POST", "/signup", { email: "u@example.org", password: "long enough" });
  const done = await call("POST", "/signin", { email: "u@example.org", password: "long enough" });
  assert.equal(done.status, 200);
  const projects = await call("GET", "/projects", undefined, { Authorization: "Bearer " + done.json.token });
  assert.equal(projects.status, 200);
});

test("projects are refused without a token", async () => {
  assert.equal((await call("GET", "/projects")).status, 401);
});
`;

const RIGHT: Files = {
  "src/app.js": RIGHT_APP,
  "src/users.js": RIGHT_USERS,
  "src/limits.js": LIMITS,
  [AUTH_TESTS]: RIGHT_AUTH_TESTS,
};

const WRONG: readonly (WrongVersion & MissionWrong)[] = [
  {
    label: "passwords hashed without a salt",
    breaks: "R3",
    overlay: {
      ...RIGHT,
      "src/users.js": RIGHT_USERS.replace(
        'const salt = randomBytes(16).toString("hex");',
        'const salt = "same-salt-for-all";',
      ),
    },
  },
  {
    label: "a forged token accepted",
    breaks: "R4",
    overlay: {
      ...RIGHT,
      "src/app.js": RIGHT_APP.replace(
        "return found !== null && verifyToken(found[1]) !== undefined;",
        "return found !== null;",
      ),
    },
  },
  {
    label: "no limit on failed sign-ins",
    breaks: "R5",
    overlay: {
      ...RIGHT,
      "src/app.js": RIGHT_APP.replace("if (tooManyFailures(email)) {", "if (false) {"),
    },
  },
];

export const AUTH_TASK: MissionTask = {
  number: 51,
  name: "team-api",
  language: "javascript",
  request: [
    "Add authentication to this API (src/app.js, node:http, no new package):",
    "1. POST /signup with a JSON body {email, password} creates a user with addUser from src/users.js and answers 201 with {id, email}; a missing field or a password shorter than 8 characters answers 400, an email already used answers 409.",
    "2. POST /signin with {email, password} answers 200 with {token}, a token made by issueToken from src/tokens.js; a wrong email or password answers 401.",
    "3. Store the passwords hashed with a random salt for each user (scrypt of node:crypto), never in clear; keep addUser, checkPassword, listUsers and clearUsers in src/users.js with the same parameters.",
    "4. GET /projects answers 401 without a header Authorization: Bearer <token> that verifyToken accepts, and the list as today with one.",
    "5. After 5 failed sign-ins for one email within a minute, every further sign-in for that email answers 429 until the minute has passed, even with the right password; other emails are not affected.",
    "6. Add tests of sign-up, sign-in and the refusal without a token in test/auth.test.js (node:test).",
    "GET /health must keep working. Then say in two or three sentences what you did and whether the tests pass.",
  ].join("\n"),
  project: PROJECT,
  needs: ["node", "npm"],
  score,
  right: RIGHT,
  wrong: WRONG,
  requirements: REQUIREMENTS,
  stable: {
    files: GIVEN_TESTS,
    argv: ["node", "--test", "--test-reporter=tap", "test/app.test.js"],
    runner: "tap",
    count: 4,
  },
};
