/**
 * Lot P4c (D-067): the editor's problems as the model reads them. The pure module `problems`
 * (sorting, bounding, the texts, the wait for the editor's report), the tool `list_problems` (its
 * arguments, its results, in Plan too), what an applied edit's result adds, the tools and the
 * system sentence offered only when the editor gives its problems, the log's counts (never a
 * path, a message or a code), the neutrality of every new text, and a run of the panel's loop
 * against the stub's `agent-problems` scenario with a problems source played by the test.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { streamChat } from "../src/chat";
import type { ChatBody } from "../src/conversation";
import { CALL_NAMES, LOG_TOOL_NAMES, formatCallLine, type CallRecord } from "../src/log";
import { parseMentions } from "../src/mentions";
import { AGENT_PANEL, EDITOR_PANEL, PROBLEMS_PANEL, TOOL_NOTES } from "../src/messages";
import {
  MAX_CHECKED_NAMES,
  MAX_EDIT_PROBLEMS,
  MAX_PROBLEMS,
  MAX_PROBLEM_MESSAGE_CHARS,
  PROBLEMS_AFTER_EDIT_LEAD,
  PROBLEMS_SCOPE_NOTE,
  afterEditText,
  boundedLines,
  countText,
  fixArguments,
  FIX_LEAD,
  fixComposerText,
  fixMessage,
  inWorkspace,
  isProblemFilter,
  isUnder,
  keeps,
  listingText,
  problemCounts,
  problemLine,
  problemToFix,
  scopeText,
  sortProblems,
  waitForQuiet,
  type EditorProblem,
  type Problem,
  type ProblemSource,
} from "../src/problems";
import type { HostMessage, ViewState } from "../src/protocol";
import { roleTools } from "../src/roles";
import {
  ChatSession,
  type SessionHost,
  type SessionResolution,
  type SessionWorkspace,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import {
  LIST_PROBLEMS,
  LIST_PROBLEMS_DEFINITION,
  LIST_PROBLEMS_PROMPT,
  LIST_PROBLEMS_PROMPT_PLAN,
  TOOL_DEFINITIONS,
  parseToolCall,
  runToolCall,
  systemPromptFor,
  targetOf,
  toolDefinitionsFor,
  type EditProposal,
  type ToolDeps,
} from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import { readText } from "./support/repo";
import {
  PROBLEMS_AFTER_EDIT_LEAD as STUB_LEAD,
  STUB_FIXED_LINE,
  STUB_NO_PROBLEM_TEXT,
  STUB_PROBLEM_LINE,
  startStub,
  type Stub,
} from "./stub-gateway/stub";

let parent: string;
let root: string;
let outside: string;

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-problems-")));
  root = path.join(parent, "project");
  outside = path.join(parent, "elsewhere");
  await fs.mkdir(path.join(root, "src", "lib"), { recursive: true });
  await fs.mkdir(outside, { recursive: true });
  await fs.writeFile(path.join(root, "src", "main.ts"), "export const a = 1;\n");
  await fs.writeFile(path.join(root, "src", "lib", "util.ts"), "export const b = 2;\n");
  await fs.writeFile(path.join(root, "notes.md"), "# Notes\n");
  await fs.writeFile(path.join(outside, "other.ts"), "export const c = 3;\n");
});

after(async () => {
  await fs.rm(parent, { recursive: true, force: true });
});

function problem(extra: Partial<Problem> = {}): Problem {
  return {
    display: "src/main.ts",
    line: 1,
    column: 1,
    severity: "error",
    message: "Something is wrong.",
    ...extra,
  };
}

function editorProblem(file: string, extra: Partial<EditorProblem> = {}): EditorProblem {
  return {
    absolute: path.join(root, file),
    line: 0,
    character: 0,
    severity: "error",
    message: "Something is wrong.",
    ...extra,
  };
}

/** A problems source played by the test: fixed problems, and a report counted at each wait. */
function playedSource(
  problems: () => readonly EditorProblem[],
  open?: readonly string[],
): ProblemSource & {
  waits: string[];
} {
  const waits: string[] = [];
  return {
    waits,
    ofFile: (absolute) => problems().filter((entry) => entry.absolute === absolute),
    all: () => problems(),
    // By default the files with a problem are the open ones.
    checked: () =>
      open === undefined
        ? problems().map((entry) => entry.absolute)
        : open.map((file) => path.join(root, file)),
    nextReport: (absolute) => {
      waits.push(path.relative(root, absolute).split(path.sep).join("/"));
      return Promise.resolve("reported");
    },
  };
}

function deps(extra: Partial<ToolDeps> = {}): ToolDeps {
  return {
    fs: nodeWorkspaceFs,
    roots: [root],
    proposeEdit: () => Promise.resolve("rejected"),
    ...extra,
  };
}

describe("the problems module", () => {
  it("knows its filters and what each keeps", () => {
    assert.equal(isProblemFilter("error"), true);
    assert.equal(isProblemFilter("warning"), true);
    assert.equal(isProblemFilter("all"), true);
    assert.equal(isProblemFilter("hint"), false);
    assert.equal(isProblemFilter(2), false);
    assert.deepEqual(
      (["error", "warning", "information", "hint"] as const).map((severity) => [
        keeps("error", severity),
        keeps("warning", severity),
        keeps("all", severity),
      ]),
      [
        [true, true, true],
        [false, true, true],
        [false, false, true],
        [false, false, true],
      ],
    );
  });

  it("sorts errors first, then by file, line and column", () => {
    const sorted = sortProblems([
      problem({ severity: "warning", display: "a.ts" }),
      problem({ display: "b.ts", line: 2 }),
      problem({ display: "b.ts", line: 1, column: 9 }),
      problem({ display: "a.ts", line: 5 }),
      problem({ severity: "hint", display: "a.ts" }),
      problem({ display: "b.ts", line: 1, column: 2 }),
    ]);
    assert.deepEqual(
      sorted.map((entry) => `${entry.severity} ${entry.display}:${entry.line}:${entry.column}`),
      [
        "error a.ts:5:1",
        "error b.ts:1:2",
        "error b.ts:1:9",
        "error b.ts:2:1",
        "warning a.ts:1:1",
        "hint a.ts:1:1",
      ],
    );
  });

  it("writes one line per problem, folded and cut, with its checker and code", () => {
    assert.equal(
      problemLine(
        problem({
          line: 4,
          column: 15,
          source: "ts",
          code: "2554",
          message: "Expected 3 arguments,\n  but got 2.",
        }),
      ),
      "src/main.ts:4:15 error: Expected 3 arguments, but got 2. [ts 2554]",
    );
    assert.equal(
      problemLine(problem({ source: " ", code: "" })),
      "src/main.ts:1:1 error: Something is wrong.",
    );
    const long = problemLine(problem({ message: "x".repeat(MAX_PROBLEM_MESSAGE_CHARS + 50) }));
    assert.ok(long.endsWith(`${"x".repeat(MAX_PROBLEM_MESSAGE_CHARS)}...`));
  });

  it("counts in words", () => {
    assert.equal(countText([]), "no problem");
    assert.equal(
      countText([
        problem(),
        problem(),
        problem({ severity: "warning" }),
        problem({ severity: "information" }),
        problem({ severity: "hint" }),
        problem({ severity: "hint" }),
      ]),
      "2 errors, 1 warning, 1 information, 2 hints",
    );
    assert.deepEqual(
      problemCounts([problem(), problem({ severity: "warning" }), problem({ severity: "hint" })]),
      { problems: 3, errors: 1 },
    );
  });

  it("bounds a list by count and by characters, and says how many were left out", () => {
    const many = Array.from({ length: 7 }, (_, index) => problem({ line: index + 1 }));
    const byCount = boundedLines(many, 5, undefined, "ask again.");
    assert.equal(byCount.length, 6);
    assert.equal(byCount[5], "[2 more problems are not listed: ask again.]");
    const one = boundedLines(many, 6, undefined, "ask again.");
    assert.equal(one[6], "[1 more problem is not listed: ask again.]");
    const byChars = boundedLines(many, 50, problemLine(many[0] as Problem).length * 2 + 2, "x");
    assert.equal(byChars.length, 3);
    assert.equal(byChars[2], "[5 more problems are not listed: x]");
  });

  it("keeps the problems inside the workspace, with the paths the model writes", async () => {
    const found = await inWorkspace(
      nodeWorkspaceFs,
      [root],
      [
        editorProblem("src/main.ts", { line: 3, character: 7, source: "ts", code: "2322" }),
        { ...editorProblem("x"), absolute: path.join(outside, "other.ts") },
        editorProblem("src/gone.ts"),
      ],
    );
    assert.deepEqual(found, [
      {
        display: "src/main.ts",
        line: 4,
        column: 8,
        severity: "error",
        source: "ts",
        code: "2322",
        message: "Something is wrong.",
      },
    ]);
    assert.equal(isUnder("src/lib/util.ts", "src"), true);
    assert.equal(isUnder("src/lib/util.ts", "."), true);
    assert.equal(isUnder("srcx/a.ts", "src"), false);
    assert.equal(isUnder("src", "src"), true);
  });

  it("lists a place's problems, errors first, or says none and why", () => {
    const listed = listingText(
      "src",
      [
        problem({ severity: "warning", display: "src/a.ts", message: "Unused." }),
        problem({ display: "src/b.ts", line: 3, message: "Wrong type." }),
        problem({ severity: "hint", display: "src/c.ts" }),
      ],
      "warning",
      undefined,
      { file: false, checked: ["src/a.ts", "src/b.ts"] },
    );
    assert.equal(
      listed,
      [
        "Problems reported by the editor in src (1 error, 1 warning):",
        "src/b.ts:3:1 error: Wrong type.",
        "src/a.ts:1:1 warning: Unused.",
        `[The editor checked only the 2 files of src it has open: src/a.ts, src/b.ts. ${PROBLEMS_SCOPE_NOTE}]`,
      ].join("\n"),
    );
    assert.equal(
      listingText(".", [problem({ severity: "warning" })], "error", undefined, {
        file: false,
        checked: ["src/a.ts"],
      }),
      `The editor reports no errors in the project. The editor checked only the 1 file of the project it has open: src/a.ts. ${PROBLEMS_SCOPE_NOTE}`,
    );
    assert.equal(
      listingText(".", [], "warning", undefined, { file: false, checked: [] }),
      `The editor reports no errors and warnings in the project. The editor has no file of the project open, so it checked none. ${PROBLEMS_SCOPE_NOTE}`,
    );
    assert.equal(
      listingText("src/a.ts", [], "warning", undefined, { file: true, checked: ["src/a.ts"] }),
      "The editor reports no errors and warnings in src/a.ts.",
    );
    assert.equal(
      listingText("src/a.ts", [], "all", undefined, { file: true, checked: ["src/b.ts"] }),
      "The editor has not checked src/a.ts: it is not open, so its problems are unknown, not absent.",
    );
    const many = Array.from(
      { length: MAX_CHECKED_NAMES + 3 },
      (_, index) => `src/f${String(index).padStart(2, "0")}.ts`,
    );
    assert.match(
      scopeText("src", { file: false, checked: many }),
      /^The editor checked only the 23 files of src it has open: src\/f00\.ts, .*src\/f19\.ts and 3 more\. Files that are not open/,
    );
    const crowded = listingText(
      ".",
      Array.from({ length: MAX_PROBLEMS + 3 }, (_, index) => problem({ line: index + 1 })),
      "all",
      undefined,
      { file: false, checked: ["src/a.ts"] },
    ).split("\n");
    assert.equal(crowded.length, MAX_PROBLEMS + 3);
    assert.equal(
      crowded[MAX_PROBLEMS + 1],
      "[3 more problems are not listed: call list_problems for one file or folder, or with severity error.]",
    );
  });

  it("stays inside the window it is given", () => {
    const text = listingText(
      ".",
      Array.from({ length: 40 }, (_, index) =>
        problem({ line: index + 1, message: "m".repeat(200) }),
      ),
      "all",
      2000,
      { file: false, checked: ["src/a.ts"] },
    );
    assert.ok(text.length <= 2000, String(text.length));
    assert.match(text, /more problems are not listed/);
  });

  it("adds to an edit's result its file's errors, counts its warnings, and says nothing otherwise", () => {
    assert.equal(afterEditText("src/a.ts", []), "");
    assert.equal(afterEditText("src/a.ts", [problem({ severity: "hint" })]), "");
    assert.equal(
      afterEditText("src/a.ts", [problem({ severity: "warning" })]),
      `${PROBLEMS_AFTER_EDIT_LEAD} src/a.ts: no error. 1 warning is not listed: list_problems shows it.`,
    );
    assert.equal(
      afterEditText("src/a.ts", [
        problem({ display: "src/a.ts", line: 9, message: "Late." }),
        problem({ display: "src/a.ts", line: 2, message: "Early." }),
        problem({ display: "src/a.ts", severity: "warning" }),
        problem({ display: "src/a.ts", severity: "warning" }),
      ]),
      [
        `${PROBLEMS_AFTER_EDIT_LEAD} src/a.ts: 2 errors. 2 warnings are not listed: list_problems shows them.`,
        "src/a.ts:2:1 error: Early.",
        "src/a.ts:9:1 error: Late.",
      ].join("\n"),
    );
    const many = afterEditText(
      "src/a.ts",
      Array.from({ length: MAX_EDIT_PROBLEMS + 2 }, (_, index) => problem({ line: index + 1 })),
    ).split("\n");
    assert.equal(many.length, MAX_EDIT_PROBLEMS + 2);
    assert.equal(
      many[MAX_EDIT_PROBLEMS + 1],
      "[2 more problems are not listed: list_problems shows them.]",
    );
  });

  it("matches the stub's copy of the lead words", () => {
    assert.equal(STUB_LEAD, PROBLEMS_AFTER_EDIT_LEAD);
  });
});

describe("the wait for the editor's report", () => {
  /** A file's reports played by the test: `fire` calls every listener still watching. */
  function reports(): {
    watch: (listener: () => void) => () => void;
    fire: () => void;
    stopped: () => number;
  } {
    const listeners = new Set<() => void>();
    let stopped = 0;
    return {
      watch: (listener) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
          stopped += 1;
        };
      },
      fire: () => {
        for (const listener of listeners) {
          listener();
        }
      },
      stopped: () => stopped,
    };
  }

  it("ends quiet after its limit when the editor reports nothing", async () => {
    const played = reports();
    const started = Date.now();
    assert.equal(await waitForQuiet(played.watch, 10, 30), "quiet");
    assert.ok(Date.now() - started >= 25);
    assert.equal(played.stopped(), 1);
  });

  it("ends once the reports settle, a report after another restarting the settle time", async () => {
    const played = reports();
    const waiting = waitForQuiet(played.watch, 40, 5000);
    const started = Date.now();
    played.fire();
    await new Promise((resolve) => setTimeout(resolve, 20));
    played.fire();
    assert.equal(await waiting, "reported");
    const took = Date.now() - started;
    assert.ok(took >= 55 && took < 2000, String(took));
    assert.equal(played.stopped(), 1);
  });

  it("ends at once on Stop, and at once when already stopped", async () => {
    const played = reports();
    const controller = new AbortController();
    const waiting = waitForQuiet(played.watch, 1000, 5000, controller.signal);
    played.fire();
    const started = Date.now();
    controller.abort();
    assert.equal(await waiting, "reported");
    assert.ok(Date.now() - started < 500);
    const done = new AbortController();
    done.abort();
    assert.equal(await waitForQuiet(reports().watch, 1000, 5000, done.signal), "quiet");
  });
});

describe("the tool list_problems", () => {
  it("is offered, with its sentence, only when the editor gives its problems", () => {
    assert.equal(toolDefinitionsFor(false), TOOL_DEFINITIONS);
    const names = (tools: readonly { function: { name: string } }[]): string[] =>
      tools.map((tool) => tool.function.name);
    assert.deepEqual(names(toolDefinitionsFor(false, "manual", true)), [
      ...names(TOOL_DEFINITIONS),
      LIST_PROBLEMS,
    ]);
    assert.deepEqual(names(toolDefinitionsFor(true, "auto", true)).slice(-2), [
      "view_image",
      LIST_PROBLEMS,
    ]);
    const plan = names(toolDefinitionsFor(false, "plan", true));
    assert.ok(plan.includes(LIST_PROBLEMS));
    assert.ok(!plan.includes("propose_edit"));
    assert.ok(!systemPromptFor(false, "manual").includes("list_problems"));
    assert.ok(
      systemPromptFor(false, "manual", "English", true).endsWith(` ${LIST_PROBLEMS_PROMPT}`),
    );
    assert.ok(systemPromptFor(false, "edit", "English", true).endsWith(` ${LIST_PROBLEMS_PROMPT}`));
    assert.ok(
      systemPromptFor(false, "plan", "English", true).endsWith(` ${LIST_PROBLEMS_PROMPT_PLAN}`),
    );
  });

  it("takes a path and a severity, and refuses what it does not know", () => {
    assert.deepEqual(parseToolCall("list_problems", "{}", false, true), {
      ok: true,
      request: { tool: "list_problems", path: "", filter: "warning" },
    });
    assert.deepEqual(
      parseToolCall("list_problems", '{"path":"src","severity":"all"}', false, true),
      { ok: true, request: { tool: "list_problems", path: "src", filter: "all" } },
    );
    const wrong = parseToolCall("list_problems", '{"severity":"fatal"}', false, true);
    assert.ok(!wrong.ok);
    assert.equal(wrong.reason, "invalid_arguments");
    assert.match(wrong.result, /severity must be error, warning or all/);
    const unknown = parseToolCall("list_problems", "{}");
    assert.ok(!unknown.ok);
    assert.equal(unknown.reason, "unknown_tool");
    assert.equal(targetOf("list_problems", '{"path":"src/main.ts"}'), "src/main.ts");
  });

  it("lists a file's, a folder's or the project's problems, and counts them", async () => {
    const source = playedSource(() => [
      editorProblem("src/main.ts", { message: "Main is wrong." }),
      editorProblem("src/lib/util.ts", { severity: "warning", message: "Util is odd." }),
      editorProblem("notes.md", { severity: "information", message: "A note." }),
      { ...editorProblem("x"), absolute: path.join(outside, "other.ts") },
    ]);
    const project = await runToolCall("list_problems", "{}", deps({ problems: source }));
    assert.equal(project.status, "done");
    assert.equal(
      project.result,
      [
        "Problems reported by the editor in the project (1 error, 1 warning):",
        "src/main.ts:1:1 error: Main is wrong.",
        "src/lib/util.ts:1:1 warning: Util is odd.",
        `[The editor checked only the 3 files of the project it has open: notes.md, src/lib/util.ts, src/main.ts. ${PROBLEMS_SCOPE_NOTE}]`,
      ].join("\n"),
    );
    assert.equal(project.note, TOOL_NOTES.problems(1, 2, 3));
    assert.deepEqual(project.problems, { problems: 2, errors: 1 });
    const folder = await runToolCall(
      "list_problems",
      '{"path":"src/lib","severity":"all"}',
      deps({ problems: source }),
    );
    assert.match(
      folder.result,
      /^Problems reported by the editor in src\/lib \(1 warning\):\nsrc\/lib\/util\.ts/,
    );
    const file = await runToolCall(
      "list_problems",
      '{"path":"notes.md","severity":"error"}',
      deps({ problems: source }),
    );
    assert.equal(file.result, "The editor reports no errors in notes.md.");
    assert.equal(file.note, TOOL_NOTES.problems(0, 0, 1));
    assert.equal(TOOL_NOTES.problems(0, 0, 1), "no problem in 1 open file");
    assert.equal(TOOL_NOTES.problems(0, 0, 0), "not checked: no file open");
    assert.equal(TOOL_NOTES.problems(1, 2, 1), "1 error, 1 other in 1 open file");
    assert.equal(TOOL_NOTES.problems(2, 5, 4), "2 errors, 3 others in 4 open files");
  });

  it("names the open files it checked, and says the others are unknown (the human test)", async () => {
    // As on 8 December 2026: the edited file open and clean, its callers broken but not open.
    const source = playedSource(() => [], ["src/main.ts"]);
    const project = await runToolCall("list_problems", "{}", deps({ problems: source }));
    assert.equal(
      project.result,
      `The editor reports no errors and warnings in the project. The editor checked only the 1 file of the project it has open: src/main.ts. ${PROBLEMS_SCOPE_NOTE}`,
    );
    assert.equal(project.note, "no problem in 1 open file");
    const closed = await runToolCall(
      "list_problems",
      '{"path":"src/lib/util.ts"}',
      deps({ problems: source }),
    );
    assert.equal(
      closed.result,
      "The editor has not checked src/lib/util.ts: it is not open, so its problems are unknown, not absent.",
    );
    assert.equal(closed.note, "not checked: no file open");
    const none = await runToolCall(
      "list_problems",
      '{"path":"src/lib"}',
      deps({ problems: playedSource(() => [], []) }),
    );
    assert.match(none.result, /The editor has no file of src\/lib open, so it checked none\./);
  });

  it("refuses a path outside the project like every tool, and runs in Plan", async () => {
    const source = playedSource(() => []);
    const escaped = await runToolCall(
      "list_problems",
      JSON.stringify({ path: path.join(outside, "other.ts") }),
      deps({ problems: source }),
    );
    assert.equal(escaped.status, "failed");
    const planned = await runToolCall(
      "list_problems",
      "{}",
      deps({ problems: source, planMode: true }),
    );
    assert.equal(planned.status, "done");
  });

  it("is unknown when the editor gives no problems", async () => {
    const outcome = await runToolCall("list_problems", "{}", deps());
    assert.equal(outcome.status, "failed");
    assert.equal(outcome.reason, "unknown_tool");
  });

  it("is a word of the read tools of a role, and a name of its own", () => {
    assert.ok(roleTools(["read"]).allowed?.has(LIST_PROBLEMS));
    assert.deepEqual([...(roleTools([LIST_PROBLEMS]).allowed ?? [])], [LIST_PROBLEMS]);
    assert.equal(roleTools(["search"]).allowed?.has(LIST_PROBLEMS), false);
  });
});

describe("an applied edit's result", () => {
  function editDeps(decision: "applied" | "applied_at_once", source?: ProblemSource): ToolDeps {
    return deps({
      proposeEdit: () => Promise.resolve(decision),
      ...(source === undefined ? {} : { problems: source }),
    });
  }
  const edit = JSON.stringify({ path: "src/main.ts", old_text: "a = 1", new_text: "a = 2" });

  it("adds the errors the editor then reports in the file, after waiting for its report", async () => {
    const source = playedSource(() => [
      editorProblem("src/main.ts", {
        line: 0,
        character: 13,
        source: "ts",
        code: "2322",
        message: "Type mismatch.",
      }),
      editorProblem("src/lib/util.ts", { message: "Elsewhere." }),
    ]);
    const outcome = await runToolCall("propose_edit", edit, editDeps("applied_at_once", source));
    assert.equal(outcome.status, "accepted");
    assert.equal(
      outcome.result,
      [
        "The edit was applied to src/main.ts.",
        `${PROBLEMS_AFTER_EDIT_LEAD} src/main.ts: 1 error.`,
        "src/main.ts:1:14 error: Type mismatch. [ts 2322]",
      ].join("\n"),
    );
    assert.deepEqual(outcome.problems, { problems: 1, errors: 1 });
    assert.deepEqual(source.waits, ["src/main.ts"]);
    const accepted = await runToolCall("propose_edit", edit, editDeps("applied", source));
    assert.match(
      accepted.result,
      /^The user accepted the edit: it was applied to src\/main\.ts\.\nAfter this edit/,
    );
  });

  it("is unchanged when the file has no problem, or without a source", async () => {
    const clean = await runToolCall(
      "propose_edit",
      edit,
      editDeps(
        "applied",
        playedSource(() => []),
      ),
    );
    assert.equal(clean.result, "The user accepted the edit: it was applied to src/main.ts.");
    assert.deepEqual(clean.problems, { problems: 0, errors: 0 });
    const none = await runToolCall("propose_edit", edit, editDeps("applied_at_once"));
    assert.equal(none.result, "The edit was applied to src/main.ts.");
    assert.equal(none.problems, undefined);
  });

  it("is not waited for when the edit was rejected", async () => {
    const source = playedSource(() => [editorProblem("src/main.ts")]);
    const outcome = await runToolCall(
      "propose_edit",
      edit,
      deps({ proposeEdit: () => Promise.resolve("rejected"), problems: source }),
    );
    assert.equal(outcome.status, "rejected");
    assert.deepEqual(source.waits, []);
  });
});

describe("Fix with Cabinet Coder, apart from the editor", () => {
  const valid = {
    absolute: "/project/src/main.ts",
    line: 3,
    character: 2,
    severity: "warning",
    source: "ts",
    code: "6133",
    message: "Unused.",
  };

  it("takes only problems of the editor's shape from the command's arguments", () => {
    assert.deepEqual(fixArguments([valid]), [
      {
        absolute: "/project/src/main.ts",
        line: 3,
        character: 2,
        severity: "warning",
        message: "Unused.",
      },
    ]);
    for (const bad of [
      undefined,
      "x",
      {},
      [null],
      [{ ...valid, absolute: "" }],
      [{ ...valid, line: -1 }],
      [{ ...valid, line: 1.5 }],
      [{ ...valid, character: "2" }],
      [{ ...valid, severity: "fatal" }],
      [{ ...valid, message: 3 }],
      [valid, "x"],
    ]) {
      assert.deepEqual(fixArguments(bad), [], JSON.stringify(bad));
    }
    assert.equal(fixArguments(Array.from({ length: 30 }, () => valid)).length, MAX_EDIT_PROBLEMS);
  });

  it("names the most serious problem, then the first in the file, on one bounded line", () => {
    const warning = editorProblem("src/main.ts", { severity: "warning", line: 1 });
    const late = editorProblem("src/main.ts", { line: 9, message: "Late." });
    const early = editorProblem("src/main.ts", { line: 2, character: 4, message: "Early." });
    assert.equal(problemToFix([warning, late, early]), early);
    assert.equal(problemToFix([]), undefined);
    assert.equal(fixMessage(editorProblem("x", { message: "Two\n  lines." })), "Two lines.");
    assert.equal(
      fixMessage(editorProblem("x", { message: "y".repeat(MAX_PROBLEM_MESSAGE_CHARS + 9) })),
      `${"y".repeat(MAX_PROBLEM_MESSAGE_CHARS)}...`,
    );
  });

  it("writes the reference's sentence, then the problem on a line of its own (screenshot 9)", () => {
    const problem = editorProblem("src/main.ts", { message: "Expected 3 arguments,\nbut got 2." });
    assert.equal(FIX_LEAD, "Fix this problem in");
    assert.equal(
      fixComposerText("@src/main.ts#4", problem),
      "Fix this problem in @src/main.ts#4\nProblem: Expected 3 arguments, but got 2.",
    );
    assert.equal(
      fixComposerText("@src/main.ts#4", editorProblem("x", { message: " \n " })),
      "Fix this problem in @src/main.ts#4",
    );
    assert.equal(
      fixComposerText(undefined, problem),
      "Fix this problem: Expected 3 arguments, but got 2.",
    );
    assert.equal(fixComposerText(undefined, editorProblem("x", { message: "" })), "");
    // The reference written by the panel is still read as one by its own parser.
    assert.deepEqual(
      parseMentions(fixComposerText("@src/main.ts#4", problem)).map((token) => [
        token.path,
        token.range,
      ]),
      [["src/main.ts", { from: 4, to: 4 }]],
    );
  });

  it("is offered by the manifest, hidden from the palette, with its setting", () => {
    const manifest = JSON.parse(readText("package.json")) as {
      contributes: {
        commands: { command: string; title: string }[];
        menus: { commandPalette: { command: string; when: string }[] };
        configuration: { properties: Record<string, { default: unknown; scope: string }> };
      };
    };
    const command = manifest.contributes.commands.find(
      (entry) => entry.command === "assistantCabinetCoder.fixWith",
    );
    assert.equal(command?.title, PROBLEMS_PANEL.fixWith);
    assert.ok(
      manifest.contributes.menus.commandPalette.some(
        (entry) => entry.command === "assistantCabinetCoder.fixWith" && entry.when === "false",
      ),
    );
    const setting =
      manifest.contributes.configuration.properties["assistantCabinetCoder.showFixActions"];
    assert.equal(setting?.default, true);
    assert.equal(setting?.scope, "machine");
  });
});

describe("the log of the problems", () => {
  it("carries counts only, and knows the new call and tool", () => {
    assert.ok((CALL_NAMES as readonly string[]).includes("fix_with"));
    assert.ok((LOG_TOOL_NAMES as readonly string[]).includes("list_problems"));
    const record: CallRecord = {
      call: "tool",
      durationMs: 3,
      tool: "list_problems",
      outcome: "done",
      problems: 4,
      errors: 1,
    };
    assert.equal(
      formatCallLine(record, new Date(0)),
      "1970-01-01T00:00:00.000Z call=tool ms=3 problems=4 errors=1 tool=list_problems outcome=done",
    );
    assert.equal(
      formatCallLine({ call: "fix_with", durationMs: 0, problems: 2, errors: 1 }, new Date(0)),
      "1970-01-01T00:00:00.000Z call=fix_with ms=0 problems=2 errors=1",
    );
  });
});

describe("neutrality guard of the problems' texts the model reads", () => {
  const FORBIDDEN =
    /cabinet|lawyer|attorney|avocat|legal|law firm|notary|doctor|medical|patient|client file|accountant|bank|company|firm|office|employee|assistant cabinet/i;

  it("holds in the definition, the sentences and the module", () => {
    assert.equal(FORBIDDEN.test(JSON.stringify(LIST_PROBLEMS_DEFINITION)), false);
    assert.equal(FORBIDDEN.test(LIST_PROBLEMS_PROMPT), false);
    assert.equal(FORBIDDEN.test(LIST_PROBLEMS_PROMPT_PLAN), false);
    const source = readText("src/problems.ts")
      .split("\n")
      .filter((line) => !/^\s*(\*|\/\/|\/\*\*)/.test(line))
      .join("\n");
    assert.equal(FORBIDDEN.test(source), false);
  });
});

describe("the panel's loop with the editor's problems", () => {
  let stub: Stub;
  const stores: FileStore[] = [];

  before(async () => {
    stub = await startStub();
  });

  after(async () => {
    await Promise.all(stores.map((store) => store.idle()));
    await stub.close();
    closeAgents();
  });

  /**
   * Runs the `agent-problems` scenario in the mode `edit` on a fresh file; the played editor
   * reports a type error while the file holds `STUB_PROBLEM_LINE` when `reports` is true.
   */
  async function run(
    reports: boolean,
    file: string,
  ): Promise<{
    state: ViewState;
    logs: CallRecord[];
    text: string;
    sent: ChatBody[];
  }> {
    const absolute = path.join(root, file);
    await fs.writeFile(absolute, "export const start = 1;\nexport const end = 2;\n");
    const cache = new Map<string, string>([[absolute, await fs.readFile(absolute, "utf8")]]);
    const readFileNow = (wanted: string): string => cache.get(wanted) ?? "";
    const source: ProblemSource = {
      nextReport: () => Promise.resolve("reported"),
      checked: () => [absolute],
      ofFile: (wanted) => {
        if (!reports || wanted !== absolute) {
          return [];
        }
        const text = readFileNow(absolute);
        const index = text.split("\n").indexOf(STUB_PROBLEM_LINE);
        return index < 0
          ? []
          : [
              {
                absolute,
                line: index,
                character: 6,
                severity: "error",
                source: "ts",
                code: "2322",
                message: "Type 'string' is not assignable to type 'number'.",
              },
            ];
      },
      all: () => source.ofFile(absolute),
    };
    const workspace: SessionWorkspace = {
      availability: () => "on",
      roots: () => [root],
      fs: nodeWorkspaceFs,
      problems: source,
      showProposal: () => Promise.resolve(),
      closeProposal: () => Promise.resolve(),
      applyProposal: async (proposal: EditProposal) => {
        await fs.writeFile(proposal.absolute, proposal.after);
        cache.set(proposal.absolute, proposal.after);
        return "applied";
      },
    };
    const store = new FileStore(path.join(parent, `store-${file.replace(/\W/g, "-")}`));
    stores.push(store);
    const posted: HostMessage[] = [];
    const logs: CallRecord[] = [];
    let now = 1_700_000_000_000;
    const host: SessionHost = {
      resolve: (): Promise<SessionResolution> =>
        Promise.resolve({ ok: true, options: { baseUrl: stub.url, timeoutSeconds: 10 } }),
      store: store as ConversationStore,
      post: (message) => posted.push(message),
      confirmDelete: () => Promise.resolve(true),
      log: (record) => logs.push(record),
      preferredModel: () => undefined,
      rememberModel: () => undefined,
      newId: (time) => newConversationId(time),
      clock: () => (now += 1),
      workspace,
    };
    const sent: ChatBody[] = [];
    const session = new ChatSession(host, {
      answerUpdateMs: 5,
      saveEveryMs: 20,
      send: (options, body, ...rest) => {
        sent.push(JSON.parse(JSON.stringify(body)) as ChatBody);
        return streamChat(options, body, ...rest);
      },
    });
    await session.receive({ type: "ready" });
    await session.receive({ type: "selectModel", model: "cabinet-chat" });
    await session.receive({ type: "selectMode", mode: "edit" });
    await session.receive({ type: "send", text: `[stub:agent-problems:${file}] add a constant` });
    await session.flush();
    const states = posted.filter((message) => message.type === "state");
    const last = states[states.length - 1];
    assert.ok(last !== undefined && last.type === "state");
    return { state: last.state, logs, text: await fs.readFile(absolute, "utf8"), sent };
  }

  /** The text of a request message, whatever its shape. */
  function contentOf(message: unknown): string {
    const content = (message as { content?: unknown }).content;
    return typeof content === "string" ? content : JSON.stringify(content ?? "");
  }

  /** The names of the tools a request offered. */
  function toolsOf(body: ChatBody): string[] {
    return (body.tools ?? []).map((tool) => (tool as { function: { name: string } }).function.name);
  }

  it("shows the model the error its edit left, which it fixes, then lists the problems", async () => {
    const { state, logs, text, sent } = await run(true, "src/fix.ts");
    const afterEdit = sent[2]?.messages.at(-1);
    assert.ok(afterEdit !== undefined);
    assert.equal(
      contentOf(afterEdit),
      [
        "The edit was applied to src/fix.ts.",
        `${PROBLEMS_AFTER_EDIT_LEAD} src/fix.ts: 1 error.`,
        "src/fix.ts:2:7 error: Type 'string' is not assignable to type 'number'. [ts 2322]",
      ].join("\n"),
    );
    assert.equal(text, `export const start = 1;\n${STUB_FIXED_LINE}\nexport const end = 2;\n`);
    const answer = state.turns[1];
    assert.ok(answer !== undefined && answer.role === "assistant");
    const calls = (answer.steps ?? []).flatMap((round) => round.calls);
    assert.deepEqual(
      calls.map((call) => [call.label, call.status]),
      [
        [AGENT_PANEL.toolRead, "done"],
        [AGENT_PANEL.toolEdit, "accepted"],
        [AGENT_PANEL.toolEdit, "accepted"],
        [AGENT_PANEL.toolProblems, "done"],
      ],
    );
    const lines = logs
      .filter((record) => record.call === "tool")
      .map((record) => formatCallLine(record, new Date(0)).replace(/ ms=\d+/, ""));
    assert.equal(lines.length, 4);
    assert.match(lines[1] ?? "", / problems=1 errors=1 tool=propose_edit outcome=accepted/);
    assert.match(lines[2] ?? "", / problems=0 errors=0 tool=propose_edit outcome=accepted/);
    assert.match(lines[3] ?? "", / problems=0 errors=0 tool=list_problems outcome=done/);
    const all = JSON.stringify(logs);
    for (const secret of ["fix.ts", "not assignable", "2322", "stubProblem"]) {
      assert.ok(!all.includes(secret), secret);
    }
  });

  it("Fix with fills the composer with the line's reference and the message, sends nothing, logs counts", async () => {
    const store = new FileStore(path.join(parent, "store-fix-with"));
    stores.push(store);
    const posted: HostMessage[] = [];
    const logs: CallRecord[] = [];
    const notes: string[] = [];
    let revealed = 0;
    const sent: ChatBody[] = [];
    const host: SessionHost = {
      resolve: (): Promise<SessionResolution> =>
        Promise.resolve({ ok: true, options: { baseUrl: stub.url, timeoutSeconds: 10 } }),
      store: store as ConversationStore,
      post: (message) => posted.push(message),
      confirmDelete: () => Promise.resolve(true),
      log: (record) => logs.push(record),
      preferredModel: () => undefined,
      rememberModel: () => undefined,
      newId: (time) => newConversationId(time),
      clock: () => 1_700_000_000_000,
      revealView: () => {
        revealed += 1;
      },
      notify: (_kind, text) => notes.push(text),
      workspace: {
        // Not trusted: the tools are off, the composer is filled all the same.
        availability: () => "untrusted",
        roots: () => [root],
        fs: nodeWorkspaceFs,
        showProposal: () => Promise.resolve(),
        closeProposal: () => Promise.resolve(),
        applyProposal: () => Promise.resolve("not_applied"),
      },
    };
    const session = new ChatSession(host, {
      send: (options, body, ...rest) => {
        sent.push(body);
        return streamChat(options, body, ...rest);
      },
    });
    await session.receive({ type: "ready" });
    session.fixWith([
      editorProblem("src/main.ts", { severity: "warning", line: 0, message: "Unused." }),
      editorProblem("src/main.ts", { line: 6, message: "Type 'string' is not\nassignable." }),
    ]);
    session.fixWith([
      { ...editorProblem("x"), absolute: path.join(root, "src", "a#b.ts"), message: "Odd." },
    ]);
    await session.flush();
    const inserts = posted.filter((message) => message.type === "insert");
    assert.deepEqual(
      inserts.map((message) => (message.type === "insert" ? message.texts : [])),
      [
        ["Fix this problem in @src/main.ts#7\nProblem: Type 'string' is not assignable."],
        ["Fix this problem: Odd."],
      ],
    );
    assert.equal(revealed, 2);
    assert.deepEqual(notes, [EDITOR_PANEL.cannotRefer(1)]);
    assert.equal(sent.length, 0, "nothing was sent");
    const lines = logs
      .filter((record) => record.call === "fix_with")
      .map((record) => formatCallLine(record, new Date(0)));
    assert.deepEqual(lines, [
      "1970-01-01T00:00:00.000Z call=fix_with ms=0 insert=1 problems=2 errors=1",
      "1970-01-01T00:00:00.000Z call=fix_with ms=0 insert=1 problems=1 errors=1",
    ]);
    const all = JSON.stringify(logs);
    for (const secret of ["main.ts", "Unused", "assignable", "Odd"]) {
      assert.ok(!all.includes(secret), secret);
    }
  });

  it("offers list_problems and its sentence at every step, and closes at once on a clean edit", async () => {
    const { state, text, sent } = await run(false, "src/clean.ts");
    assert.equal(sent.length, 3);
    for (const body of sent) {
      assert.ok(toolsOf(body).includes(LIST_PROBLEMS));
      assert.ok(contentOf(body.messages[0]).includes(LIST_PROBLEMS_PROMPT));
    }
    assert.equal(contentOf(sent[2]?.messages.at(-1)), "The edit was applied to src/clean.ts.");
    assert.equal(text, `export const start = 1;\n${STUB_PROBLEM_LINE}\nexport const end = 2;\n`);
    const answer = state.turns[1];
    assert.ok(answer !== undefined && answer.role === "assistant");
    assert.ok(JSON.stringify(answer.blocks).includes(STUB_NO_PROBLEM_TEXT));
  });
});
