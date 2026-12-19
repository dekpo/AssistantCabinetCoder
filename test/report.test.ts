/**
 * Lot P8a (D-092): what an answer changed and what was checked after its last change
 * (`src/report.ts`), its line in `messages.ts`, and the lost tool call of the server's section 13.3.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { stateOfEnd, type BackgroundEnd, type CommandEnd } from "../src/commands";
import type { AssistantTurn, ToolStep } from "../src/conversation";
import { TOOL_NOTES, describeCommandEnd, describeReport } from "../src/messages";
import { listingText, afterEditText, type Problem } from "../src/problems";
import {
  answerReport,
  checkKindOf,
  isLostToolCall,
  isUnchecked,
  offeredTools,
  parseScripts,
  type AnswerReport,
} from "../src/report";
import { toolDefinitionsFor } from "../src/tools";

let ids = 0;

function edit(path = "src/a.ts", status: ToolStep["status"] = "accepted", note?: string): ToolStep {
  ids += 1;
  return {
    id: `e${ids}`,
    name: "propose_edit",
    arguments: JSON.stringify({ path, old_text: "a", new_text: "b" }),
    status,
    note: note ?? TOOL_NOTES.accepted,
    result: `The user accepted the edit: it was applied to ${path}.`,
  };
}

function run(command: string, end: CommandEnd | "rejected" | "background", number = 1): ToolStep {
  ids += 1;
  const call: ToolStep = {
    id: `c${ids}`,
    name: "run_command",
    arguments: JSON.stringify({ command }),
    status: "done",
  };
  if (end === "rejected") {
    return { ...call, status: "rejected", note: "rejected" };
  }
  if (end === "background") {
    return { ...call, command: "background", background: number };
  }
  return { ...call, command: stateOfEnd(end), note: describeCommandEnd(end) };
}

function problems(result: string): ToolStep {
  ids += 1;
  return { id: `p${ids}`, name: "list_problems", arguments: "{}", status: "done", result };
}

function answer(...calls: ToolStep[]): AssistantTurn {
  return {
    role: "assistant",
    model: "coder-medium",
    text: "Done: all tests pass.",
    state: "complete",
    at: 1,
    steps: calls.map((call) => ({ text: "", calls: [call] })),
  };
}

const exit = (code: number): CommandEnd => ({ kind: "exit", code });
const problem = (severity: Problem["severity"]): Problem => ({
  display: "src/a.ts",
  line: 3,
  column: 1,
  severity,
  message: "m",
});

function report(turn: AssistantTurn, ends: BackgroundEnd[] = []): AnswerReport {
  const made = answerReport(turn, ends);
  assert.ok(made !== undefined);
  return made;
}

describe("a command recognised as a check", () => {
  it("knows the usual test, build and lint commands by their words", () => {
    const cases: [string, string | undefined][] = [
      ["npm test", "tests"],
      ["npm t", "tests"],
      ["npm run test", "tests"],
      ["npm run test:unit -- --watch=false", "tests"],
      ["pnpm test", "tests"],
      ["yarn test", "tests"],
      ["bun test", "tests"],
      ["pytest -q tests/test_a.py", "tests"],
      ["python -m pytest", "tests"],
      ["python3 -m unittest discover", "tests"],
      ["uv run pytest", "tests"],
      ["cargo test --all", "tests"],
      ["go test ./...", "tests"],
      ["dotnet test", "tests"],
      ["mvn test", "tests"],
      ["./gradlew test", "tests"],
      ["npx jest src", "tests"],
      ["npx vitest run", "tests"],
      ["node --test out/test", "tests"],
      ["make test", "tests"],
      ["CI=1 npm test", "tests"],
      ["cd app && npm test", "tests"],
      ["npm run build && npm test", "tests"],
      ["tsc --noEmit", "build"],
      ["npx tsc -p .", "build"],
      ["npm run build", "build"],
      ["npm run typecheck", "build"],
      ["cargo build", "build"],
      ["cargo check", "build"],
      ["go build ./...", "build"],
      ["mypy src", "build"],
      ["make", "build"],
      ["eslint .", "lint"],
      ["npm run lint", "lint"],
      ["ruff check .", "lint"],
      ["cargo clippy", "lint"],
      ["npx prettier --check .", "lint"],
      ["go vet ./...", "lint"],
    ];
    for (const [line, kind] of cases) {
      assert.equal(checkKindOf(line), kind, line);
    }
  });

  it("names any other command as a command, never as a test", () => {
    for (const line of [
      "node scripts/run.js",
      "ls -la",
      "cat test/a.test.ts",
      "npm install",
      "npm ci",
      "git status",
      "prettier --write .",
      "echo test",
      "npm run start",
      "grep -rn test src",
      "",
    ]) {
      assert.equal(checkKindOf(line), undefined, line);
    }
  });

  it("reads what a script of package.json runs when its name says nothing", () => {
    const scripts = parseScripts(
      JSON.stringify({
        scripts: { verify: "node --test out", all: "npm run verify", go: "node index.js" },
      }),
    );
    assert.equal(checkKindOf("npm run verify"), undefined);
    assert.equal(checkKindOf("npm run verify", scripts), "tests");
    assert.equal(checkKindOf("yarn verify", scripts), "tests");
    assert.equal(checkKindOf("npm run all", scripts), "tests");
    assert.equal(checkKindOf("npm run go", scripts), undefined);
    assert.equal(parseScripts("not json"), undefined);
    assert.equal(parseScripts(JSON.stringify({ name: "x" })), undefined);
    assert.deepEqual(parseScripts(JSON.stringify({ scripts: { a: 1, b: "x" } })), { b: "x" });
  });

  it("never loops on scripts that run each other", () => {
    const scripts = parseScripts(JSON.stringify({ scripts: { a: "npm run b", b: "npm run a" } }));
    assert.equal(checkKindOf("npm run a", scripts), undefined);
  });
});

describe("what was checked after the last change", () => {
  it("says nothing of an answer that changed no file", () => {
    assert.equal(answerReport(answer(run("npm test", exit(0)))), undefined);
    assert.equal(answerReport(answer(edit("a.ts", "rejected", "rejected"))), undefined);
    assert.equal(answerReport(answer(edit("a.ts", "failed", "failed"))), undefined);
    assert.equal(answerReport(answer(edit("a.ts", "accepted", TOOL_NOTES.undone))), undefined);
  });

  it("passed: tests run after the change with exit code 0", () => {
    const made = report(answer(edit(), run("npm test", exit(0))));
    assert.equal(made.verdict, "passed");
    assert.equal(made.files, 1);
    assert.equal(
      describeReport(made),
      "Tests passed after the last change: npm test (exit code 0).",
    );
    assert.equal(isUnchecked(made), false);
  });

  it("failed: tests run after the change with another exit code", () => {
    const made = report(answer(edit(), run("npm test", exit(1))));
    assert.equal(made.verdict, "failed");
    assert.equal(
      describeReport(made),
      "Tests failed after the last change: npm test (exit code 1).",
    );
  });

  it("checked too early: tests passed, then the code changed", () => {
    const made = report(answer(edit("a.ts"), run("npm test", exit(0)), edit("b.ts")));
    assert.equal(made.verdict, "early");
    assert.equal(made.files, 2);
    assert.equal(
      describeReport(made),
      "Checked before the last change only: npm test (exit code 0). The code changed after it.",
    );
    assert.equal(isUnchecked(made), true);
  });

  it("never checked: no test, build or lint ran", () => {
    const made = report(answer(edit("a.ts"), edit("a.ts"), edit("b.ts")));
    assert.equal(made.verdict, "unchecked");
    assert.equal(
      describeReport(made),
      "Not checked: 2 files changed, and no test, build or lint ran after the last change.",
    );
    assert.equal(isUnchecked(made), true);
  });

  it("names a command that is not a check as a command", () => {
    const made = report(answer(edit(), run("node scripts/demo.js", exit(0))));
    assert.equal(made.verdict, "unchecked");
    assert.equal(
      describeReport(made),
      "Not checked: 1 file changed, and no test, build or lint ran after the last change. node scripts/demo.js (exit code 0) ran, but it is not a known test, build or lint.",
    );
  });

  it("a rejected command proves nothing", () => {
    assert.equal(report(answer(edit(), run("npm test", "rejected"))).verdict, "unchecked");
  });

  it("stopped: the user stopped the tests, whatever exit code the program gave", () => {
    const stopped = report(answer(edit(), run("npm test", { kind: "stopped", ended: true })));
    assert.equal(stopped.verdict, "stopped");
    assert.equal(describeReport(stopped), "Not checked: npm test was stopped before its end.");
    const running = report(answer(edit(), run("npm test", { kind: "stopped", ended: false })));
    assert.equal(running.verdict, "stopped");
  });

  it("an end that is not known is never passed", () => {
    const made = report(answer(edit(), run("npm test", { kind: "unknown" })));
    assert.equal(made.verdict, "unknown");
    assert.equal(describeReport(made), "Not checked: npm test ended, but its result is unknown.");
  });

  it("still in the background: proves nothing until its end comes", () => {
    const turn = answer(edit(), run("npm test", "background", 2));
    const made = report(turn);
    assert.equal(made.verdict, "running");
    assert.equal(
      describeReport(made),
      "Not checked yet: npm test still runs in the background as number 2; it proves nothing until it ends.",
    );
    const callId = turn.steps?.[1]?.calls[0]?.id ?? "";
    const end = (state: BackgroundEnd["end"], code?: number): BackgroundEnd => ({
      callId,
      number: 2,
      command: "npm test",
      end: state,
      ...(code === undefined ? {} : { code }),
    });
    assert.equal(report(turn, [end("passed", 0)]).verdict, "passed");
    assert.equal(
      describeReport(report(turn, [end("passed", 0)])),
      "Tests passed after the last change: npm test (exit code 0).",
    );
    assert.equal(
      describeReport(report(turn, [end("failed", 2)])),
      "Tests failed after the last change: npm test (exit code 2).",
    );
    assert.equal(report(turn, [end("stopped", 1)]).verdict, "stopped");
    assert.equal(report(turn, [end("still_running")]).verdict, "stopped");
    assert.equal(report(turn, [end("unknown")]).verdict, "unknown");
    const closed = report(turn, [end("closed")]);
    assert.equal(closed.verdict, "unknown");
    assert.equal(
      describeReport(closed),
      "Not checked: the window closed while npm test ran, so its result is unknown.",
    );
  });

  it("a later failure of another kind is said before a pass", () => {
    const made = report(answer(edit(), run("npm test", exit(0)), run("npm run lint", exit(1))));
    assert.equal(made.verdict, "failed");
    assert.equal(
      describeReport(made),
      "Lint failed after the last change: npm run lint (exit code 1).",
    );
  });

  it("the newest run of a kind decides for it", () => {
    const made = report(answer(edit(), run("npm test", exit(1)), run("npm test", exit(0))));
    assert.equal(made.verdict, "passed");
  });

  it("the editor's problems count as a check, after the change only", () => {
    const open = { file: false, checked: ["src/a.ts"] };
    const none = listingText(".", [], "all", undefined, open);
    const some = listingText(".", [problem("error"), problem("warning")], "all", undefined, open);
    const blind = listingText(".", [], "all", undefined, { file: false, checked: [] });
    assert.equal(report(answer(edit(), problems(blind))).verdict, "unchecked");
    const clean = report(answer(edit(), problems(none)));
    assert.equal(clean.verdict, "passed");
    assert.match(
      describeReport(clean),
      /^Checked after the last change: the editor reports no error/,
    );
    const dirty = report(answer(edit(), problems(some)));
    assert.equal(dirty.verdict, "failed");
    assert.equal(
      describeReport(dirty),
      "Not passed: after the last change the editor reports 1 error.",
    );
    assert.equal(report(answer(problems(none), edit())).verdict, "early");
    // Nothing checked (no file open): not a check.
    assert.equal(
      report(answer(edit(), problems("not checked: no file open"))).verdict,
      "unchecked",
    );
  });

  it("the errors the editor reported right after the last edit are a failed check", () => {
    const changed = edit();
    changed.result = `${changed.result}\n${afterEditText("src/a.ts", [problem("error"), problem("error")])}`;
    const made = report(answer(changed));
    assert.equal(made.verdict, "failed");
    assert.equal(
      describeReport(made),
      "Not passed: after the last change the editor reports 2 errors.",
    );
  });

  it("counts a file once however many edits changed it", () => {
    assert.equal(report(answer(edit("a.ts"), edit("a.ts"), run("npm test", exit(0)))).files, 1);
  });
});

describe("a tool call the engine lost (the server's section 13.3)", () => {
  const offered = offeredTools(toolDefinitionsFor(false, "manual", true));

  it("reads the required arguments of the offered tools", () => {
    const read = offered.find((tool) => tool.name === "read_file");
    assert.deepEqual(read?.required, ["path"]);
    assert.deepEqual(offeredTools(undefined), []);
    assert.deepEqual(offeredTools([{ type: "function" }, 3]), []);
  });

  it("is recognised exactly as the server says", () => {
    const text = '  {"path": "orchard", "query": "harvest_cost("}\n';
    assert.equal(isLostToolCall(text, "stop", offered, "Where is harvest_cost used?"), true);
    // Another key may be misnamed, as long as every required one is there.
    assert.equal(
      isLostToolCall('{"path": "a.ts", "line_end": 9}', "stop", offered, "read it"),
      true,
    );
  });

  it("lets every other answer pass", () => {
    const asked = "Where is harvest_cost used?";
    // No tool offered, another end, text around the object, a list, no required argument.
    assert.equal(isLostToolCall('{"path": "a"}', "stop", [], asked), false);
    assert.equal(isLostToolCall('{"path": "a"}', "length", offered, asked), false);
    assert.equal(isLostToolCall('{"path": "a"}', undefined, offered, asked), false);
    assert.equal(isLostToolCall('Here: {"path": "a"}', "stop", offered, asked), false);
    assert.equal(isLostToolCall('```json\n{"path": "a"}\n```', "stop", offered, asked), false);
    assert.equal(isLostToolCall('[{"path": "a"}]', "stop", offered, asked), false);
    assert.equal(isLostToolCall('{"colour": "red"}', "stop", offered, asked), false);
    assert.equal(isLostToolCall("{not json}", "stop", offered, asked), false);
    assert.equal(isLostToolCall("The file is fine.", "stop", offered, asked), false);
  });

  it("a real answer that is JSON, asked by the user, passes", () => {
    assert.equal(
      isLostToolCall(
        '{"path": "src/a.ts", "query": "x"}',
        "stop",
        offered,
        "Give me the path and the query as a JSON object, nothing else.",
      ),
      false,
    );
  });
});

describe("a file deleted, moved or renamed counts as a change (Lot P7f)", () => {
  function fileCall(name: string, args: Record<string, unknown>, result = ""): ToolStep {
    ids += 1;
    return {
      id: `f${ids}`,
      name,
      arguments: JSON.stringify(args),
      status: "accepted",
      note: TOOL_NOTES.accepted,
      result,
    };
  }

  it("an edit, then a move, then tests: passed, and the moved file is one file", () => {
    const made = report(
      answer(
        edit("src/a.ts"),
        fileCall("move_file", { path: "src/a.ts", to: "src/b.ts" }),
        run("npm test", exit(0)),
      ),
    );
    assert.equal(made.verdict, "passed");
    assert.equal(made.files, 1);
  });

  it("tests, then a deletion: checked before the last change only", () => {
    const made = report(
      answer(run("npm test", exit(0)), fileCall("delete_file", { path: "src/old.ts" })),
    );
    assert.equal(made.verdict, "early");
    assert.equal(made.files, 1);
  });

  it("a rename counts the files its result lists", () => {
    const made = report(
      answer(
        fileCall(
          "rename_symbol",
          { path: "src/a.ts", line: 3, name: "x", new_name: "y" },
          "The user accepted: x was renamed to y in 2 files:\n- src/a.ts\n- src/b.ts",
        ),
        edit("src/c.ts"),
      ),
    );
    assert.equal(made.verdict, "unchecked");
    assert.equal(made.files, 3);
  });

  it("a deletion undone, or refused, is no change", () => {
    const undone = { ...fileCall("delete_file", { path: "a.ts" }), note: TOOL_NOTES.undone };
    assert.equal(answerReport(answer(undone)), undefined);
    const refused = {
      ...fileCall("move_file", { path: "a.ts", to: "b.ts" }),
      status: "rejected" as const,
    };
    assert.equal(answerReport(answer(refused)), undefined);
  });
});
