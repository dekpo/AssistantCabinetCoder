/**
 * Lot R6 (D-151, D-150 point 8.3): a command stopped at the time limit shows its output so far,
 * which for a test runner is a column of ticks; six times in R5 the next step began "The tests
 * pass now" (`coder-compact` task 51: seven stops in one run). With the option, the result's first
 * line says that it is not a pass, and a line after the output says where the command was waiting,
 * without copying a program's text out of the marks. And the guard of D-149's step 4e keeps one
 * stop counted across an edit of one and the same file: that edit lets the command through once,
 * not twice. Off for a session built without the option (lesson 140).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  NOT_A_PASS,
  OUTPUT_LEAD,
  OutputKeeper,
  RUN_COMMAND,
  STOPPED_AFTER_LAST_LINE,
  TIMED_OUT_END,
  commandResult,
  describeEnd,
  maskedCommandResult,
  outputOfResult,
  type CommandEnd,
} from "../src/commands";
import {
  TIMED_OUT_TWICE_RESULT,
  stopsOf,
  timedOutAcrossResult,
  timedOutTwice,
  type ToolRound,
  type ToolStep,
} from "../src/conversation";
import { STOPPED_NOT_PASS } from "../src/session";
import { readText } from "./support/repo";

const TIMEOUT: CommandEnd = { kind: "timeout", ended: true };
const TICKS =
  "> team-api@0.3.0 test\n> node --test\n\n✔ health answers ok (38ms)\n✔ a user is added once (29ms)\n";

function kept(text: string): OutputKeeper {
  const keeper = new OutputKeeper();
  keeper.add(text);
  return keeper;
}

describe("the result of a command stopped at the time limit", () => {
  it("keeps its words without the option", () => {
    assert.equal(STOPPED_NOT_PASS, false);
    const plain = commandResult(TIMEOUT, kept(TICKS), 10_000);
    assert.equal(plain, commandResult(TIMEOUT, kept(TICKS), 10_000, false));
    assert.equal(plain.includes(NOT_A_PASS), false);
    assert.equal(plain.includes(STOPPED_AFTER_LAST_LINE), false);
  });

  it("says on its first line that it is not a pass, and after the output where it waited", () => {
    const result = commandResult(TIMEOUT, kept(TICKS), 10_000, true);
    const lines = result.split("\n");
    assert.equal(lines[0], `${TIMED_OUT_END} ${NOT_A_PASS}`);
    assert.equal(lines[1], OUTPUT_LEAD);
    assert.equal(lines.at(-1), STOPPED_AFTER_LAST_LINE);
    assert.match(NOT_A_PASS, /this is not a pass/);
    assert.match(STOPPED_AFTER_LAST_LINE, /after the last line above/);
    assert.equal(/[^\x20-\x7e]/.test(NOT_A_PASS + STOPPED_AFTER_LAST_LINE), false);
    // The output is what it was, whole, between the marks; nothing of it stands outside them.
    assert.equal(
      outputOfResult(result),
      outputOfResult(commandResult(TIMEOUT, kept(TICKS), 10_000)),
    );
    assert.equal(result.split("a user is added once").length, 2);
  });

  it("is still known as a stop at the time limit, and keeps the words when its output is masked", () => {
    const result = commandResult(TIMEOUT, kept(TICKS), 10_000, true);
    assert.ok(result.startsWith(TIMED_OUT_END));
    assert.ok(maskedCommandResult(result).includes(NOT_A_PASS));
    const step: ToolStep = {
      id: "c",
      name: RUN_COMMAND,
      arguments: JSON.stringify({ command: "npm test" }),
      result,
      status: "done",
      command: "stopped",
    };
    const twice: ToolRound[] = [
      { text: "", calls: [step] },
      { text: "", calls: [step] },
    ];
    assert.equal(timedOutTwice(twice, "npm test"), true);
  });

  it("says it of a command that wrote nothing, and stays within its bound", () => {
    const silent = commandResult(TIMEOUT, new OutputKeeper(), 10_000, true);
    assert.equal(silent, `${TIMED_OUT_END} ${NOT_A_PASS} It wrote no output.`);
    const long = commandResult(TIMEOUT, kept("x".repeat(50_000)), 2_000, true);
    assert.ok(long.length <= 2_000);
    assert.ok(long.endsWith(STOPPED_AFTER_LAST_LINE));
  });

  it("changes nothing of a command that ended, failed or was stopped by the user", () => {
    for (const end of [
      { kind: "exit", code: 0 },
      { kind: "exit", code: 1 },
      { kind: "unknown" },
      { kind: "stopped", ended: true },
    ] as CommandEnd[]) {
      assert.equal(
        commandResult(end, kept(TICKS), 10_000, true),
        commandResult(end, kept(TICKS), 10_000),
        describeEnd(end),
      );
    }
  });
});

let id = 0;
function late(command: string): ToolStep {
  id += 1;
  return {
    id: `c${id}`,
    name: RUN_COMMAND,
    arguments: JSON.stringify({ command }),
    result: `${describeEnd(TIMEOUT)}\nIt wrote nothing.`,
    status: "done",
    command: "stopped",
  };
}
function passed(command: string): ToolStep {
  return { ...late(command), result: "ok", command: "passed" };
}
function edit(file: string, oldText = "a", status: ToolStep["status"] = "accepted"): ToolStep {
  id += 1;
  return {
    id: `e${id}`,
    name: "propose_edit",
    arguments: JSON.stringify({ path: file, old_text: oldText, new_text: "b" }),
    result: "ok",
    status,
  };
}
const rounds = (...steps: ToolStep[]): ToolRound[] =>
  steps.map((step) => ({ text: "", calls: [step] }));

describe("the stops counted across an edit of one and the same file", () => {
  it("counts as before without the option: any accepted change starts again", () => {
    const steps = rounds(late("npm test"), edit("test/a.test.js"), late("npm test"));
    assert.deepEqual(stopsOf(steps, "npm test", false), { times: 1 });
    assert.equal(timedOutTwice(steps, "npm test"), false);
  });

  it("keeps one stop counted: the edit lets the command through once, not twice", () => {
    const one = rounds(late("npm test"), edit("test/a.test.js"));
    assert.deepEqual(stopsOf(one, "npm test", true), { times: 1, file: "test/a.test.js" });
    const two = rounds(late("npm test"), edit("test/a.test.js"), late("npm test"));
    assert.deepEqual(stopsOf(two, "npm test", true), { times: 2, file: "test/a.test.js" });
  });

  it("is never refused for good: each new edit of the file gives one run", () => {
    const steps = rounds(
      late("npm test"),
      late("npm test"),
      edit("test/a.test.js"),
      late("npm test"),
      edit("./test/A.test.js"),
    );
    assert.deepEqual(stopsOf(steps, "npm test", true), { times: 1, file: "./test/A.test.js" });
  });

  it("starts again on another file, a creation, a command that ended, as before", () => {
    const other = rounds(late("npm test"), edit("test/a.test.js"), edit("src/app.js"));
    assert.deepEqual(stopsOf(other, "npm test", true), { times: 0 });
    const created = rounds(late("npm test"), edit("test/new.test.js", ""));
    assert.deepEqual(stopsOf(created, "npm test", true), { times: 0 });
    const ended = rounds(late("npm test"), edit("test/a.test.js"), passed("npm run build"));
    assert.deepEqual(stopsOf(ended, "npm test", true), { times: 0 });
    const refused = rounds(
      late("npm test"),
      edit("test/a.test.js", "a", "failed"),
      late("npm test"),
    );
    assert.deepEqual(stopsOf(refused, "npm test", true), { times: 2 });
  });

  it("counts each spelling alone, as before", () => {
    const steps = rounds(late("npm test"), edit("test/a.test.js"), late("node --test"));
    assert.equal(stopsOf(steps, "node --test", true).times, 1);
    assert.equal(stopsOf(steps, "npm test", true).times, 1);
  });

  it("tells the model the true reason, which is not that no file changed", () => {
    const text = timedOutAcrossResult("test/a.test.js");
    assert.match(text, /^Not run again: /);
    assert.match(text, /before and after the edit of test\/a\.test\.js/);
    assert.doesNotMatch(text, /no file was edited/);
    assert.match(TIMED_OUT_TWICE_RESULT, /no file was edited/);
    assert.equal(/[^\x20-\x7e]/.test(text), false);
    assert.ok(timedOutAcrossResult("x".repeat(5_000)).length < 800);
  });
});

describe("the switch of the stopped command", () => {
  it("is the bench's word stop-not-pass, off in the panel until its measure", () => {
    assert.match(
      readText("test/bench/context-bench.ts"),
      /stoppedNotPass: r6\.has\("stop-not-pass"\)/,
    );
    assert.doesNotMatch(readText("src/panel.ts"), /stoppedNotPass/);
    const session = readText("src/session.ts");
    assert.match(session, /commandResult\(end, keeper, maxChars, this\.stoppedNotPass\)/);
    assert.match(session, /stopsOf\(answer\.steps \?\? \[\], command, this\.stoppedNotPass\)/);
  });
});
