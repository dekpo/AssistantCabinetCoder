/**
 * Lot P7i (D-118): completion while typing. The pure rules of `src/completion.ts` (the cut around
 * the cursor, when not to ask, the cleaning of the answer, the memory), its desk (the wait, one
 * request at a time, the give-up at the next key, the pause after three failures, one log line a
 * minute), the call `client.postCompletion` against the stub's route, the model list's new flag and
 * card, and the panel's picker, which never offers the model of completion. No editor, no network
 * beyond the loopback.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, describe, it } from "node:test";
import { getModels, parseCompletion, parseModels, postCompletion } from "../src/client";
import { CabinetError, codeOf } from "../src/codes";
import {
  COMPLETION_LOG_EVERY_MS,
  COMPLETION_MAX_TOKENS,
  COMPLETION_WAIT_MS,
  CompletionDesk,
  CompletionMemory,
  DEFAULT_COMPLETION_WINDOW,
  FAILURE_PAUSE_MS,
  GUARD_CHARS_PER_TOKEN,
  MAX_COMPLETION_FILE_CHARS,
  MAX_COMPLETION_LINES,
  MAX_CONTEXT_CHARS,
  MEMORY_ENTRIES,
  MIN_SCALE,
  cleanAnswer,
  contextBudget,
  cutContext,
  isLanguageOn,
  isMultiLine,
  isSecretName,
  scaleAfterOverflow,
  share,
  stopsFor,
  whyNotAsk,
  type CompletionAsk,
  type CompletionBody,
  type CompletionLogRecord,
  type PlaceFacts,
} from "../src/completion";
import { CALL_NAMES, formatCallLine, type CallRecord } from "../src/log";
import type { HostMessage, ViewState } from "../src/protocol";
import { ChatSession, type SessionHost, type SessionResolution } from "../src/session";
import { FileStore, newConversationId } from "../src/store";
import { closeAgents } from "../src/transport";
import {
  STUB_COMPLETION_MODEL,
  STUB_COMPLETION_TEXT,
  STUB_MODES,
  startStub,
  type Stub,
} from "./stub-gateway/stub";

const stubs: Stub[] = [];
after(async () => {
  await Promise.all(stubs.map((stub) => stub.close()));
  closeAgents();
});

async function stub(mode: "completion-server" | "range-server" = "completion-server") {
  const started = await startStub({ mode, completionMs: 5_000 });
  stubs.push(started);
  return started;
}

function options(url: string) {
  return { baseUrl: url, timeoutSeconds: 10 };
}

function body(prompt: string, extra: Partial<CompletionBody> = {}): CompletionBody {
  return {
    prompt,
    suffix: "\n",
    language: "python",
    max_tokens: 32,
    stop: ["\n"],
    temperature: 0,
    ...extra,
  };
}

describe("the cut around the cursor", () => {
  it("stays under the server's guard for the model's window, about five to one", () => {
    const budget = contextBudget(DEFAULT_COMPLETION_WINDOW);
    assert.ok(budget.before + budget.after <= DEFAULT_COMPLETION_WINDOW * GUARD_CHARS_PER_TOKEN);
    assert.ok(
      budget.before + budget.after >= 7_000,
      "close to the 2 400 tokens the server advises",
    );
    assert.ok(budget.before > 4 * budget.after && budget.before < 6 * budget.after);
    assert.deepEqual(contextBudget(undefined), budget, "no window: the model of completion's");
    assert.deepEqual(contextBudget(0), budget);
    const large = contextBudget(131_072);
    assert.ok(large.before + large.after <= MAX_CONTEXT_CHARS, "a large window is capped");
    const half = contextBudget(DEFAULT_COMPLETION_WINDOW, 0.5);
    assert.ok(Math.abs(half.before + half.after - (budget.before + budget.after) / 2) <= 2);
    const floor = contextBudget(DEFAULT_COMPLETION_WINDOW, 0);
    assert.ok(floor.before + floor.after >= (budget.before + budget.after) * MIN_SCALE - 2);
  });

  it("shrinks after a refusal for size, for each shape the contract lists (lesson 53)", () => {
    const tokens = scaleAfterOverflow(1, {
      kind: "tokens",
      estimatedTokens: 5_000,
      contextWindow: 4_096,
    });
    assert.ok(tokens < 4_096 / 5_000 && tokens > 0.7);
    const chars = scaleAfterOverflow(1, { kind: "chars", chars: 10_000, limit: 5_000 });
    assert.ok(chars < 0.5 && chars > 0.4);
    assert.equal(scaleAfterOverflow(1, { kind: "window", contextWindow: 4_096 }), 0.5);
    assert.equal(scaleAfterOverflow(1, undefined), 0.5);
    assert.ok(scaleAfterOverflow(0.5, { kind: "chars", chars: 100, limit: 1_000 }) < 0.5);
    assert.equal(scaleAfterOverflow(MIN_SCALE, undefined), MIN_SCALE);
  });

  it("keeps a short text whole, and cuts a long one at whole lines", () => {
    assert.deepEqual(cutContext("a\nb", "c\nd", { before: 10, after: 10 }), {
      prompt: "a\nb",
      suffix: "c\nd",
    });
    const before = "first line\nsecond line\nthird ";
    const cut = cutContext(before, "", { before: 20, after: 10 });
    assert.equal(cut.prompt, "second line\nthird ", "the half line at the top is left out");
    assert.ok(before.endsWith(cut.prompt));
    const after = ")\nnext line\nlast line\n";
    assert.equal(cutContext("", after, { before: 10, after: 15 }).suffix, ")\nnext line\n");
    const oneLine = "x".repeat(50);
    assert.equal(cutContext(oneLine, "", { before: 10, after: 10 }).prompt.length, 10);
  });
});

const PLACE: PlaceFacts = {
  explicit: false,
  selectionEmpty: true,
  suggestOpen: false,
  lineBefore: "    total = ",
  lineAfter: "",
  lastEdit: "insert",
  documentChars: 1_000,
};

describe("when not to ask", () => {
  it("asks at the end of a line, and before closing marks only", () => {
    assert.equal(whyNotAsk(PLACE), undefined);
    assert.equal(whyNotAsk({ ...PLACE, lineAfter: ")" }), undefined);
    assert.equal(whyNotAsk({ ...PLACE, lineAfter: '"]);  ' }), undefined);
  });

  it("does not ask inside a word, before other text, or after a deletion", () => {
    assert.equal(whyNotAsk({ ...PLACE, lineAfter: "items)" }), "inside_word");
    assert.equal(whyNotAsk({ ...PLACE, lineAfter: "_x" }), "inside_word");
    assert.equal(whyNotAsk({ ...PLACE, lineAfter: " + 1" }), "text_after");
    assert.equal(whyNotAsk({ ...PLACE, lastEdit: "delete" }), "after_deletion");
  });

  it("lets an explicit ask pass those three, never a selection or a file too large", () => {
    const explicit = { ...PLACE, explicit: true };
    assert.equal(whyNotAsk({ ...explicit, lineAfter: "items)" }), undefined);
    assert.equal(whyNotAsk({ ...explicit, lineAfter: " + 1" }), undefined);
    assert.equal(whyNotAsk({ ...explicit, lastEdit: "delete" }), undefined);
    assert.equal(whyNotAsk({ ...explicit, selectionEmpty: false }), "selection");
    assert.equal(whyNotAsk({ ...explicit, suggestOpen: true }), "suggest_open");
    assert.equal(
      whyNotAsk({ ...explicit, documentChars: MAX_COMPLETION_FILE_CHARS + 1 }),
      "file_too_large",
    );
    assert.equal(whyNotAsk({ ...explicit, lineBefore: "x".repeat(1_001) }), "line_too_long");
  });

  it("asks for a block at an empty line and after an opener, else for the end of the line", () => {
    assert.equal(isMultiLine("    ", ""), true);
    assert.equal(isMultiLine("def add(a, b):", ""), true);
    assert.equal(isMultiLine("function f() {", ""), true);
    assert.equal(isMultiLine("const f = () =>", ""), true);
    assert.equal(isMultiLine("    total = ", ""), false);
    assert.equal(isMultiLine("    ", "x"), false);
    assert.deepEqual(stopsFor(true), ["\n\n"]);
    assert.deepEqual(stopsFor(false), ["\n"]);
  });

  it("asks for one line in the middle of written code, a block where the block is still empty", () => {
    // The measure of 21 December 2026: a block asked above written lines repeated them.
    assert.equal(isMultiLine("    ", "", "    return total"), false);
    assert.equal(isMultiLine("        ", "", "    if x:"), true);
    assert.equal(isMultiLine("    ", "", ""), true);
    assert.equal(isMultiLine("def add(a, b):", "", "    return a + b"), false);
    assert.equal(isMultiLine("def add(a, b):", "", "def other():"), true);
    assert.equal(isMultiLine("  if (x) {", "", "  }"), true);
    assert.equal(isMultiLine("  if (x) {", "", "    y();"), false);
  });
});

describe("the cleaning of an answer", () => {
  const single = { lineAfter: "", suffix: "\n", multiLine: false };
  const block = { lineAfter: "", suffix: "\n", multiLine: true };

  it("keeps one line, or a few for a block, without trailing spaces", () => {
    assert.equal(cleanAnswer("sum(items)  \nreturn x", single), "sum(items)");
    const many = Array.from({ length: 10 }, (_, index) => `line${index}`).join("\n");
    assert.equal(cleanAnswer(many, block).split("\n").length, MAX_COMPLETION_LINES);
    assert.equal(cleanAnswer("   \n  ", block), "");
    assert.equal(cleanAnswer("a\r\nb", block), "a\nb");
  });

  it("takes out a Markdown fence and what follows it", () => {
    assert.equal(cleanAnswer("```python\nreturn a + b\n```\nmore", block), "return a + b");
    assert.equal(cleanAnswer("return a + b\n```", block), "return a + b");
    assert.equal(cleanAnswer("```", block), "");
  });

  it("takes off the closing marks the line already has after the cursor", () => {
    assert.equal(cleanAnswer('"x")', { ...single, lineAfter: ")" }), '"x"');
    assert.equal(cleanAnswer("a, b])", { ...single, lineAfter: "])" }), "a, b");
    assert.equal(cleanAnswer("a, b)", { ...single, lineAfter: "])" }), "a, b)");
  });

  it("shows nothing when it repeats what follows, and cuts the lines from a repeat", () => {
    const suffix = "\n    return total\n\nprint(1)\n";
    assert.equal(cleanAnswer("return total", { ...block, suffix }), "");
    assert.equal(
      cleanAnswer("total = sum(items)\n    return total\nmore", { ...block, suffix }),
      "total = sum(items)",
    );
  });

  it("cuts the lines from one that begins the next line of the file", () => {
    const suffix = "\n  return [...items].sort();\n}\n";
    assert.equal(
      cleanAnswer("items: string[]) {\n  return [...items].so", { ...block, suffix }),
      "items: string[]) {",
    );
  });

  it("takes out the indentation the line already has, written again", () => {
    assert.equal(
      cleanAnswer("\t\t\tfor (;;) {", { ...single, lineBefore: "\t\t\t" }),
      "for (;;) {",
    );
    assert.equal(cleanAnswer("    x = 1", { ...single, lineBefore: "    " }), "x = 1");
    assert.equal(cleanAnswer("  x = 1", { ...single, lineBefore: "    " }), "  x = 1");
    assert.equal(cleanAnswer("    b", { ...single, lineBefore: "a = " }), "    b");
  });
});

describe("the memory of the last answers", () => {
  it("finds the rest of an answer as its text is typed, at the same place only", () => {
    const memory = new CompletionMemory();
    memory.remember("def add(a, b):\n    ", "\n\nprint()", "return a + b");
    assert.equal(memory.recall("def add(a, b):\n    ", "\n\nprint()"), "return a + b");
    assert.equal(memory.recall("def add(a, b):\n    ret", "\n\nprint()"), "urn a + b");
    assert.equal(memory.recall("def add(a, b):\n    rex", "\n\nprint()"), undefined);
    assert.equal(memory.recall("def add(a, b):\n    ", "\n\nother()"), undefined);
    assert.equal(memory.recall("def add(a, b):\n    return a + b", "\n\nprint()"), undefined);
    memory.clear();
    assert.equal(memory.recall("def add(a, b):\n    ", "\n\nprint()"), undefined);
  });

  it("keeps a bounded number of answers, the newest first", () => {
    const memory = new CompletionMemory();
    for (let index = 0; index <= MEMORY_ENTRIES; index += 1) {
      memory.remember(`place ${index} `, "", `answer${index}`);
    }
    assert.equal(memory.recall("place 0 ", ""), undefined);
    assert.equal(memory.recall(`place ${MEMORY_ENTRIES} `, ""), `answer${MEMORY_ENTRIES}`);
    memory.remember("place x ", "", "");
    assert.equal(memory.recall("place x ", ""), undefined, "an empty answer is not kept");
  });
});

/** A desk with a played server and clock. */
function desk(
  answer: (body: CompletionBody, signal: AbortSignal, index: number) => Promise<string>,
) {
  const sent: CompletionBody[] = [];
  const signals: AbortSignal[] = [];
  const waits: number[] = [];
  const logs: CompletionLogRecord[] = [];
  const clock = { now: 1_000_000 };
  const made = new CompletionDesk({
    request: (requestBody, signal) => {
      sent.push(requestBody);
      signals.push(signal);
      return answer(requestBody, signal, sent.length - 1);
    },
    wait: (ms) => {
      waits.push(ms);
      return Promise.resolve();
    },
    now: () => clock.now,
    log: (record) => logs.push(record),
  });
  return { desk: made, sent, signals, waits, logs, clock };
}

function ask(before: string, extra: Partial<CompletionAsk> = {}): CompletionAsk {
  return {
    before,
    after: "\n\nprint(add(1, 2))\n",
    lineBefore: before.split("\n").pop() ?? "",
    lineAfter: "",
    language: "python",
    explicit: false,
    ...extra,
  };
}

/** A request that waits until its signal closes, then fails as the transport does. */
function hanging(signal: AbortSignal): Promise<string> {
  return new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(new CabinetError("cancelled")), { once: true });
  });
}

describe("the desk", () => {
  it("waits after the typing, then sends the contract's body once", async () => {
    const played = desk(() => Promise.resolve("return a + b"));
    played.desk.setModel({ id: "coder-complete", window: 4096 });
    const shown = await played.desk.complete(ask("def add(a, b):\n    "));
    assert.equal(shown, "return a + b");
    assert.deepEqual(played.waits, [COMPLETION_WAIT_MS]);
    assert.equal(played.sent.length, 1);
    assert.deepEqual(played.sent[0], {
      prompt: "def add(a, b):\n    ",
      suffix: "\n\nprint(add(1, 2))\n",
      language: "python",
      model: "coder-complete",
      max_tokens: COMPLETION_MAX_TOKENS,
      stop: ["\n\n"],
      temperature: 0,
    });
    const explicit = desk(() => Promise.resolve("x"));
    await explicit.desk.complete(ask("y = ", { explicit: true }));
    assert.deepEqual(explicit.waits, [], "an explicit ask does not wait");
    assert.deepEqual(explicit.sent[0]?.stop, ["\n"]);
    assert.equal("model" in (explicit.sent[0] ?? {}), false, "no card: the server's first");
  });

  it("gives up the request in flight at the next ask: one at a time, never sent again", async () => {
    const played = desk((_body, signal, index) =>
      index === 0 ? hanging(signal) : Promise.resolve("b"),
    );
    const first = played.desk.complete(ask("a = "));
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(played.sent.length, 1);
    const second = await played.desk.complete(ask("b = "));
    assert.equal(await first, undefined);
    assert.equal(second, "b");
    assert.equal(played.signals[0]?.aborted, true, "the first connection was closed");
    assert.equal(played.sent.length, 2, "nothing was sent again");
  });

  it("gives up when the editor cancels, during the wait or the request", async () => {
    const editor = new AbortController();
    editor.abort();
    const played = desk(() => Promise.resolve("x"));
    assert.equal(await played.desk.complete(ask("a = "), editor.signal), undefined);
    assert.equal(played.sent.length, 0, "cancelled during the wait: nothing sent");
    const late = new AbortController();
    const slow = desk((_body, signal) => hanging(signal));
    const pending = slow.desk.complete(ask("a = "), late.signal);
    await new Promise((resolve) => setImmediate(resolve));
    late.abort();
    assert.equal(await pending, undefined);
    assert.equal(slow.signals[0]?.aborted, true);
  });

  it("shows nothing for a busy server and asks again at the next key, without a pause", async () => {
    let calls = 0;
    const played = desk(() => {
      calls += 1;
      return Promise.reject(
        new CabinetError(calls % 2 === 0 ? "user_busy" : "server_busy", { status: 503 }),
      );
    });
    for (let index = 0; index < 5; index += 1) {
      assert.equal(await played.desk.complete(ask(`v${index} = `)), undefined);
    }
    assert.equal(played.sent.length, 5, "a busy refusal never pauses the asking");
  });

  it("stops asking for a minute after three failures in a row", async () => {
    const played = desk(() => Promise.reject(new CabinetError("unreachable")));
    for (let index = 0; index < 3; index += 1) {
      await played.desk.complete(ask(`v${index} = `));
    }
    assert.equal(played.sent.length, 3);
    await played.desk.complete(ask("w = "));
    played.clock.now += FAILURE_PAUSE_MS - 1;
    await played.desk.complete(ask("w2 = "));
    assert.equal(played.sent.length, 3, "nothing is sent while paused");
    played.clock.now += 1;
    await played.desk.complete(ask("w3 = "));
    assert.equal(played.sent.length, 4, "asked again after the minute");
  });

  it("cuts the next requests shorter after a refusal for size", async () => {
    const played = desk((_body, _signal, index) =>
      index === 0
        ? Promise.reject(
            new CabinetError("context_too_large", {
              status: 413,
              overflow: { kind: "tokens", estimatedTokens: 8_000, contextWindow: 4_096 },
            }),
          )
        : Promise.resolve("x"),
    );
    const long = "x = 1\n".repeat(5_000);
    const before = played.desk.budget().before;
    await played.desk.complete(ask(long));
    assert.ok(played.desk.budget().before < before * 0.6);
    await played.desk.complete(ask(`${long}y = `));
    assert.ok((played.sent[1]?.prompt.length ?? 0) <= played.desk.budget().before);
    played.desk.setModel({ id: "other", window: 4096 });
    assert.equal(played.desk.budget().before, before, "a new model starts again whole");
  });

  it("answers from its memory without a request, and drops what the cleaning empties", async () => {
    const played = desk((_body, _signal, index) =>
      Promise.resolve(index === 0 ? "return a + b" : "\n    return a"),
    );
    await played.desk.complete(ask("def add(a, b):\n    "));
    assert.equal(await played.desk.complete(ask("def add(a, b):\n    ret")), "urn a + b");
    assert.equal(played.sent.length, 1);
    assert.equal(await played.desk.complete(ask("z = ", { after: "\nnext\n" })), undefined);
  });

  it("writes at most one line a minute, with counts and durations only", async () => {
    const secret = "SECRET-completion-code";
    let step = 0;
    const played = desk(() => {
      step += 1;
      played.clock.now += 100 * step;
      return step === 3
        ? Promise.reject(new CabinetError("provider_error", { status: 502 }))
        : Promise.resolve(`${secret} = 1`);
    });
    await played.desk.complete(ask(`${secret}_a = `));
    await played.desk.complete(ask(`${secret}_b = `));
    await played.desk.complete(ask(`${secret}_c = `));
    assert.equal(played.logs.length, 0, "nothing before the minute ends");
    played.clock.now += COMPLETION_LOG_EVERY_MS;
    await played.desk.complete(ask(`${secret}_d = `));
    assert.equal(played.logs.length, 1);
    const record = played.logs[0];
    assert.ok(record !== undefined);
    assert.deepEqual(
      { asked: record.asked, shown: record.shown, failed: record.failed, code: record.code },
      { asked: 3, shown: 2, failed: 1, code: "provider_error" },
    );
    assert.equal(record.medianMs, 200);
    const line = formatCallLine(
      { call: "completion", durationMs: record.medianMs ?? -1, ...record, slowMs: record.slowMs },
      new Date("2026-12-21T10:00:00.000Z"),
    );
    assert.equal(line.includes(secret), false);
    assert.match(line, /call=completion ms=200 .*asked=3 shown=2 .*failed=1 .*code=provider_error/);
    played.desk.flush();
    assert.equal(played.logs.length, 2, "the last minute is written when the desk closes");
  });

  it("takes the median and the slowest tenth", () => {
    assert.equal(share([], 0.5), undefined);
    const sorted = Array.from({ length: 10 }, (_, index) => (index + 1) * 10);
    assert.equal(share(sorted, 0.5), 60);
    assert.equal(share(sorted, 0.9), 100);
  });
});

describe("the files and languages left out", () => {
  it("never completes .env and its like", () => {
    for (const name of [".env", ".env.local", ".npmrc", "id_rsa", "server.pem", "Signing.KEY"]) {
      assert.equal(isSecretName(name), true, name);
    }
    for (const name of ["env.py", "main.ts", "README.md", "keys.ts", "environment.go"]) {
      assert.equal(isSecretName(name), false, name);
    }
  });

  it("completes every language when none is named, else the named ones", () => {
    assert.equal(isLanguageOn("python", []), true);
    assert.equal(isLanguageOn("python", ["  "]), true);
    assert.equal(isLanguageOn("python", ["TypeScript", "python"]), true);
    assert.equal(isLanguageOn("markdown", ["typescript", "python"]), false);
  });
});

describe("the route of completion and the model list", () => {
  it("reads the flag and the card, and leaves both absent on an older server", async () => {
    const served = await stub();
    const models = await getModels(options(served.url));
    assert.equal(models.features.completion, true);
    const card = models.models.find((model) => model.id === STUB_COMPLETION_MODEL.id);
    assert.equal(card?.completion, true);
    assert.equal(card?.tools, false);
    assert.equal(card?.contextWindow, 4096);
    assert.equal(
      models.models.filter((model) => model.completion === false).length,
      models.models.length - 1,
    );
    const older = parseModels({ ide_api: 1, data: [{ id: "a" }] });
    assert.equal("completion" in older.features, false);
    assert.equal("completion" in (older.models[0] ?? {}), false);
    assert.ok(STUB_MODES.includes("completion-server"));
  });

  it("gets the text, and maps every refusal to its code", async () => {
    const served = await stub();
    const at = options(served.url);
    assert.equal(await postCompletion(at, body("def add(a, b):\n    ")), STUB_COMPLETION_TEXT);
    assert.equal(await postCompletion(at, body("[stub:completion-empty]")), "");
    const refused = async (prompt: string, extra: Partial<CompletionBody> = {}) =>
      codeOf(await postCompletion(at, body(prompt, extra)).catch((error: unknown) => error));
    assert.equal(await refused("[stub:completion-busy]"), "server_busy");
    assert.equal(await refused("[stub:completion-user-busy]"), "user_busy");
    assert.equal(await refused("[stub:completion-licence]"), "licence_required");
    assert.equal(await refused("[stub:completion-fail]"), "provider_error");
    assert.equal(await refused("x", { max_tokens: 65 }), "invalid_request");
    assert.equal(await refused("x", { stop: ["a", "b", "c", "d", "e"] }), "invalid_request");
    assert.equal(await refused("x", { model: "coder-mid" }), "invalid_request");
    const routeless = await stub("range-server");
    assert.equal(
      codeOf(
        await postCompletion(options(routeless.url), body("x")).catch((error: unknown) => error),
      ),
      "ide_surface_off",
    );
  });

  it("closes the connection when the signal closes", async () => {
    const served = await stub();
    const controller = new AbortController();
    const pending = postCompletion(
      options(served.url),
      body("[stub:completion-slow]"),
      controller.signal,
    ).catch((error: unknown) => error);
    await new Promise((resolve) => setTimeout(resolve, 200));
    controller.abort();
    assert.equal(codeOf(await pending), "cancelled");
    const deadline = Date.now() + 3_000;
    while (served.aborted === 0 && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    assert.equal(served.aborted, 1, "the server saw the connection close");
  });

  it("reads only the first choice's text", () => {
    assert.equal(parseCompletion({ choices: [{ text: "a" }, { text: "b" }] }), "a");
    for (const bad of [{}, { choices: [] }, { choices: [{ text: 1 }] }, null]) {
      assert.equal(
        codeOf(
          (() => {
            try {
              return parseCompletion(bad);
            } catch (error) {
              return error;
            }
          })(),
        ),
        "bad_response",
      );
    }
  });

  it("names its log line among the calls", () => {
    assert.ok((CALL_NAMES as readonly string[]).includes("completion"));
    const record: CallRecord = {
      call: "completion",
      durationMs: -1,
      asked: 0,
      shown: 0,
      cached: 4,
      cancelled: 0,
      busy: 0,
      failed: 0,
      paused: 0,
    };
    const line = formatCallLine(record, new Date("2026-12-21T10:00:00.000Z"));
    assert.equal(line.includes(" ms="), false, "no answer in the minute: no duration");
    assert.match(line, /cached=4/);
  });
});

class PickerHost implements SessionHost {
  readonly posted: HostMessage[] = [];
  now = 1_700_000_000_000;
  constructor(
    readonly store: FileStore,
    private readonly url: string,
  ) {}
  resolve(): Promise<SessionResolution> {
    return Promise.resolve({ ok: true, options: { baseUrl: this.url, timeoutSeconds: 10 } });
  }
  post(message: HostMessage): void {
    this.posted.push(message);
  }
  confirmDelete(): Promise<boolean> {
    return Promise.resolve(true);
  }
  log(): void {
    // Not read here.
  }
  preferredModel(): string | undefined {
    return STUB_COMPLETION_MODEL.id;
  }
  rememberModel(): void {
    // Not read here.
  }
  newId(now: number): string {
    return newConversationId(now);
  }
  clock(): number {
    this.now += 1;
    return this.now;
  }
}

describe("the panel's picker", () => {
  it("never offers the model of completion, even when it was the one remembered", async () => {
    const served = await stub();
    const folder = await fs.mkdtemp(path.join(os.tmpdir(), "acc-completion-"));
    const host = new PickerHost(new FileStore(folder), served.url);
    const session = new ChatSession(host);
    await session.receive({ type: "ready" });
    const states = host.posted.filter(
      (message): message is { type: "state"; state: ViewState } => message.type === "state",
    );
    const last = states[states.length - 1]?.state;
    assert.ok(last !== undefined && last.models.length > 0);
    assert.equal(last.models.includes(STUB_COMPLETION_MODEL.id), false);
    assert.notEqual(last.model, STUB_COMPLETION_MODEL.id);
    await session.close();
    await host.store.idle();
    await fs.rm(folder, { recursive: true, force: true });
  });
});
