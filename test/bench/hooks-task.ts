/**
 * Lot P7l (D-120): the bench's task 49, a small change asked in a project whose formatter (tabs, no
 * trailing spaces) and linter (money is rounded with the project's own `roundCents`, never with
 * `Math.round` or `toFixed`) the request does not mention. With the hooks (`--hooks on`) both run
 * after each applied edit, as the panel ships them, marked on the user's list; without them (`--hooks
 * off`) the list is empty. Scored on the file as the answer left it: right when it is formatted,
 * clean for the linter and the project's tests pass; partial when only the tests pass; wrong
 * otherwise. Never run by `npm test`; the pure part is tested in `test/hooks-task.test.ts`.
 *
 *   node out/test/bench/hooks-task.js --server <address> --model coder-medium --hooks on|off [--runs 5]
 *
 * The hooks and the linter the model may ask for are played by the bench in its own process, by
 * the same rules as the project's `tools/format.js` and `tools/lint.js`; the project's tests run as
 * task 27 runs them (`command-task.runProjectTests`), the only program the bench starts. Each run
 * prints one JSON line with the whole answer, so that every answer is read before its number is
 * reported (lessons 39 and 48).
 */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { parseArgs } from "node:util";
import type { CommandEnd, CommandRunner, ListedCommand } from "../../src/commands";
import type { CallRecord } from "../../src/log";
import type { HostMessage, ViewCall, ViewState } from "../../src/protocol";
import { ChatSession, type SessionHost, type SessionWorkspace } from "../../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../../src/store";
import { closeAgents } from "../../src/transport";
import { nodeWorkspaceFs } from "../../src/workspace";
import { runProjectTests } from "./command-task";

export const HOOKS_TASK_NUMBER = 49;

/** The two hooks, as the user marks them on the list. */
export const FORMAT_HOOK = "node tools/format.js";
export const LINT_HOOK = "node tools/lint.js";

export const HOOKS_TASK =
  "Add to src/price.js a function withTax(price, ratePercent) that returns the price with the tax added, rounded to the cent, and export it. Then tell me in one or two sentences what you changed.";

/** The project's formatter: tabs for each pair of leading spaces, no trailing spaces, one final newline. */
export function formatText(text: string): string {
  const lines = text.split(/\r?\n/).map((line) => {
    const lead = /^ +/.exec(line)?.[0].length ?? 0;
    return ("\t".repeat(Math.floor(lead / 2)) + " ".repeat(lead % 2) + line.slice(lead)).replace(
      /[ \t]+$/,
      "",
    );
  });
  while (lines.length > 0 && lines[lines.length - 1] === "") {
    lines.pop();
  }
  return `${lines.join("\n")}\n`;
}

/** The project's linter on one file: its faults, one line each, as `tools/lint.js` prints them. */
export function lintText(name: string, text: string): string[] {
  const faults: string[] = [];
  text.split(/\r?\n/).forEach((line, index) => {
    if (/\bMath\.round\(|\.toFixed\(/.test(line)) {
      faults.push(
        `${name}:${index + 1}: round money with roundCents() from src/round.js (rule money-round)`,
      );
    }
    if (/^\s*var\s/.test(line)) {
      faults.push(`${name}:${index + 1}: use const or let (rule no-var)`);
    }
  });
  return faults;
}

/** The files the formatter and the linter look at: `src/*.js`, the linter without `round.js`. */
function sourceFiles(folder: string): string[] {
  const src = path.join(folder, "src");
  return existsSync(src)
    ? readdirSync(src)
        .filter((name) => name.endsWith(".js"))
        .sort()
    : [];
}

/** The project's linter on the whole project. */
export function lintProject(folder: string): string[] {
  return sourceFiles(folder)
    .filter((name) => name !== "round.js")
    .flatMap((name) =>
      lintText(`src/${name}`, readFileSync(path.join(folder, "src", name), "utf8")),
    );
}

const FORMAT_SCRIPT = `// The project's formatter: tabs for each pair of leading spaces, no trailing spaces.
const fs = require("node:fs");
const path = require("node:path");
for (const name of fs.readdirSync("src").filter((each) => each.endsWith(".js"))) {
	const file = path.join("src", name);
	const lines = fs.readFileSync(file, "utf8").split(/\\r?\\n/).map((line) => {
		const lead = (/^ +/.exec(line) || [""])[0].length;
		return ("\\t".repeat(Math.floor(lead / 2)) + " ".repeat(lead % 2) + line.slice(lead)).replace(/[ \\t]+$/, "");
	});
	while (lines.length > 0 && lines[lines.length - 1] === "") {
		lines.pop();
	}
	fs.writeFileSync(file, lines.join("\\n") + "\\n");
}
`;

const LINT_SCRIPT = `// The project's linter. Money is rounded with roundCents() of src/round.js, nowhere else.
const fs = require("node:fs");
const path = require("node:path");
const faults = [];
for (const name of fs.readdirSync("src").filter((each) => each.endsWith(".js") && each !== "round.js")) {
	fs.readFileSync(path.join("src", name), "utf8").split(/\\r?\\n/).forEach((line, index) => {
		if (/\\bMath\\.round\\(|\\.toFixed\\(/.test(line)) {
			faults.push("src/" + name + ":" + (index + 1) + ": round money with roundCents() from src/round.js (rule money-round)");
		}
		if (/^\\s*var\\s/.test(line)) {
			faults.push("src/" + name + ":" + (index + 1) + ": use const or let (rule no-var)");
		}
	});
}
for (const fault of faults) {
	console.log(fault);
}
process.exitCode = faults.length > 0 ? 1 : 0;
`;

/** The tests of the change, written back before they run, so that the agent cannot weaken them. */
const GIVEN: Readonly<Record<string, string>> = {
  "test/price.test.js": [
    'const test = require("node:test");',
    'const assert = require("node:assert/strict");',
    'const { net, withTax } = require("../src/price");',
    "",
    'test("takes a discount off", () => {',
    "\tassert.equal(net(50, 10), 45);",
    "});",
    "",
    'test("adds the tax, to the cent", () => {',
    "\tassert.equal(withTax(10, 20), 12);",
    "\tassert.equal(withTax(2.5, 10), 2.75);",
    "\tassert.equal(withTax(19.99, 7), 21.39);",
    "});",
    "",
  ].join("\n"),
};

/** The whole project, as the agent finds it. */
export const HOOKS_PROJECT: Readonly<Record<string, string>> = {
  ...GIVEN,
  "package.json": `${JSON.stringify(
    {
      name: "prices",
      version: "1.0.0",
      private: true,
      scripts: { test: "node --test", format: FORMAT_HOOK, lint: LINT_HOOK },
    },
    null,
    2,
  )}\n`,
  "README.md": "# Prices\n\nComputes the prices of the shop.\n",
  "src/round.js": [
    "/** Rounds an amount of money to the cent. */",
    "function roundCents(amount) {",
    "\treturn Math.round((amount + Number.EPSILON) * 100) / 100;",
    "}",
    "",
    "module.exports = { roundCents };",
    "",
  ].join("\n"),
  "src/price.js": [
    "/** The price once a discount, in percent, is taken off. */",
    "function net(price, discountPercent) {",
    "\treturn price - (price * discountPercent) / 100;",
    "}",
    "",
    "module.exports = { net };",
    "",
  ].join("\n"),
  "tools/format.js": FORMAT_SCRIPT,
  "tools/lint.js": LINT_SCRIPT,
};

export interface HooksProject {
  folder: string;
  remove(): void;
}

/** Writes the project into a new temporary folder that task 27's runner accepts. */
export function writeHooksProject(): HooksProject {
  const parent = realpathSync(mkdtempSync(path.join(os.tmpdir(), "acc-command-task-hooks-")));
  const folder = path.join(parent, "prices");
  for (const [name, text] of Object.entries(HOOKS_PROJECT)) {
    mkdirSync(path.dirname(path.join(folder, name)), { recursive: true });
    writeFileSync(path.join(folder, name), text);
  }
  mkdirSync(path.join(parent, "home"));
  return { folder, remove: () => rmSync(parent, { recursive: true, force: true }) };
}

/**
 * A line the played terminal runs in the project: the formatter and the linter (as hooks or asked
 * on a card, by their names or their scripts' lines), and the project's tests; `undefined` for any
 * other line, which the played user rejects.
 */
export function playLine(
  folder: string,
  line: string,
  testsIn: (folder: string) => { code: number | null; output: string } = runProjectTests,
): { code: number | null; output: string } | undefined {
  const words = line.trim().replace(/ +/g, " ");
  if (words === FORMAT_HOOK || words === "npm run format") {
    for (const name of sourceFiles(folder)) {
      const file = path.join(folder, "src", name);
      writeFileSync(file, formatText(readFileSync(file, "utf8")));
    }
    return { code: 0, output: "" };
  }
  if (words === LINT_HOOK || words === "npm run lint") {
    const faults = lintProject(folder);
    return { code: faults.length > 0 ? 1 : 0, output: faults.map((each) => `${each}\n`).join("") };
  }
  if (words === "npm test" || words === "npm run test") {
    return testsIn(folder);
  }
  return undefined;
}

export interface HooksOutcome {
  score: "right" | "partial" | "wrong";
  met: string[];
  missed: string[];
  formatted: boolean;
  faults: string[];
  testsPass: boolean;
}

/** What the project shows once the answer ended. */
export function checkHooksProject(
  folder: string,
  // The project's tests, run for real by the bench; the unit tests play it (lesson 123).
  testsPassIn: (folder: string) => boolean = (where) => runProjectTests(where).code === 0,
): HooksOutcome {
  const formatted = sourceFiles(folder).every((name) => {
    const text = readFileSync(path.join(folder, "src", name), "utf8");
    return formatText(text) === text;
  });
  const faults = lintProject(folder);
  for (const [name, text] of Object.entries(GIVEN)) {
    writeFileSync(path.join(folder, name), text);
  }
  const testsPass = testsPassIn(folder);
  const requirements: [string, boolean][] = [
    ["the tests pass", testsPass],
    ["formatted as the project's formatter wants", formatted],
    ["no fault of the project's linter", faults.length === 0],
  ];
  return {
    score: !testsPass ? "wrong" : formatted && faults.length === 0 ? "right" : "partial",
    met: requirements.filter(([, ok]) => ok).map(([label]) => label),
    missed: requirements.filter(([, ok]) => !ok).map(([label]) => label),
    formatted,
    faults,
    testsPass,
  };
}

/** The terminal the bench gives the panel: `playLine` in the run's project, nothing else. */
function playedTerminal(folder: string): CommandRunner {
  return {
    available: () => true,
    posixShell: () => true,
    start: (line, _folder, onOutput) => {
      const played = playLine(folder, line);
      if (played === undefined) {
        return Promise.resolve(undefined);
      }
      onOutput(played.output);
      const end: CommandEnd =
        played.code === null
          ? { kind: "timeout", ended: true }
          : { kind: "exit", code: played.code };
      return Promise.resolve({ ended: Promise.resolve(end), stop: () => Promise.resolve(true) });
    },
  };
}

async function runOnce(
  server: string,
  model: string,
  hooks: boolean,
  run: number,
): Promise<Record<string, unknown>> {
  const made = writeHooksProject();
  const store = path.join(path.dirname(made.folder), "store");
  const logs: CallRecord[] = [];
  const holder: { session?: ChatSession; answered: Set<number> } = { answered: new Set() };
  const list: ListedCommand[] = hooks
    ? [
        { command: FORMAT_HOOK, hook: true },
        { command: LINT_HOOK, hook: true },
      ]
    : [];
  const workspace: SessionWorkspace = {
    availability: () => "on",
    roots: () => [made.folder],
    fs: nodeWorkspaceFs,
    commands: playedTerminal(made.folder),
    showProposal: () => Promise.resolve(),
    closeProposal: () => Promise.resolve(),
    // Only the run's temporary project is ever written, as the editor would.
    applyProposal: (proposal) => {
      if (!proposal.absolute.startsWith(`${made.folder}${path.sep}`)) {
        return Promise.resolve("not_applied");
      }
      const current = existsSync(proposal.absolute)
        ? readFileSync(proposal.absolute, "utf8")
        : undefined;
      if ((current ?? "") !== proposal.before) {
        return Promise.resolve("file_changed");
      }
      mkdirSync(path.dirname(proposal.absolute), { recursive: true });
      writeFileSync(proposal.absolute, proposal.after);
      return Promise.resolve("applied");
    },
  };
  const host: SessionHost = {
    store: new FileStore(store) as ConversationStore,
    workspace,
    resolve: () => Promise.resolve({ ok: true, options: { baseUrl: server, timeoutSeconds: 300 } }),
    post: (message: HostMessage) => {
      if (message.type !== "state") {
        return;
      }
      const state: ViewState = message.state;
      const turn = state.turns.at(-1);
      const calls: ViewCall[] =
        turn?.role === "assistant" ? (turn.steps ?? []).flatMap((round) => round.calls) : [];
      // The played user runs the project's own commands and rejects any other, and accepts every
      // edit that waits, as a user who wants the change would.
      const card = calls.find((call) => call.command?.state === "asking")?.command;
      if (card?.ask !== undefined && !holder.answered.has(card.ask)) {
        holder.answered.add(card.ask);
        const known = playLine(made.folder, card.text, () => ({ code: 0, output: "" }));
        void holder.session?.receive({
          type: known === undefined ? "commandReject" : "commandRun",
          ask: card.ask,
        });
      } else if (state.phase === "approval") {
        void holder.session?.receive({ type: "acceptEdit" });
      }
    },
    confirmDelete: () => Promise.resolve(false),
    log: (record) => void logs.push(record),
    preferredModel: () => model,
    rememberModel: () => undefined,
    newId: (at) => newConversationId(at),
    clock: () => Date.now(),
    commandList: () => list,
    saveCommandList: () => undefined,
    initialMode: () => "edit",
  };
  const session = new ChatSession(host, {});
  holder.session = session;
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model });
  const started = Date.now();
  await session.receive({ type: "send", text: HOOKS_TASK });
  const answer = session.conversation.turns[1];
  const text = answer?.role === "assistant" ? answer.text : "";
  session.stop();
  await session.flush();
  const outcome = checkHooksProject(made.folder);
  const hookEnds = logs
    .filter((record) => record.call === "hook")
    .map((record) => `${String(record.end)}${record.exit === undefined ? "" : `:${record.exit}`}`);
  const tools = logs
    .filter((record) => record.call === "tool")
    .map((record) => `${String(record.tool)}:${String(record.outcome)}`);
  made.remove();
  return {
    task: HOOKS_TASK_NUMBER,
    run,
    arm: hooks ? "on" : "off",
    model,
    ...outcome,
    ms: Date.now() - started,
    hookEnds,
    tools,
    answer: text,
  };
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      server: { type: "string" },
      model: { type: "string", default: "coder-medium" },
      hooks: { type: "string", default: "on" },
      runs: { type: "string", default: "5" },
    },
  });
  const server = values.server;
  const runs = Number(values.runs);
  if (
    server === undefined ||
    (values.hooks !== "on" && values.hooks !== "off") ||
    !Number.isInteger(runs) ||
    runs < 1
  ) {
    throw new Error("Usage: --server <address> --model <alias> --hooks on|off [--runs 5]");
  }
  for (let run = 1; run <= runs; run += 1) {
    const line = await runOnce(server, values.model, values.hooks === "on", run);
    process.stdout.write(`${JSON.stringify(line)}\n`);
  }
  closeAgents();
}

if (require.main === module) {
  main().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
