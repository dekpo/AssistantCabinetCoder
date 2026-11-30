/**
 * A measuring bench for the agent's context (Lot P2b, D-040) and for the trials of the server's
 * code models (Lot P2m, D-044). Never run by `npm test` and never shipped: the agent runs it by
 * hand against a server and throw-away copies of large projects, and compares the numbers.
 *
 *   node out/test/bench/context-bench.js --server <base address> --model <alias>
 *        (--project <folder> | --server-copy <folder> --desktop-copy <folder>)
 *        [--tasks 1,2,3] [--runs 2] [--warmup] [--answers] [--answers-file <file>]
 *
 * It drives the panel's own `ChatSession` without the editor: the real file system (read only),
 * an in-memory store, a proposed edit always rejected; the system prompt and the tools are the
 * panel's as it ships. Tasks 1 to 5 run in `--server-copy`, 6 to 11 in `--desktop-copy`
 * (`--project` serves both). For each task of each run it prints one JSON line: the start and end
 * in Paris time, the steps and their prompt tokens, how the answer ended, the tool calls and
 * their failures, and the automatic check (`answer-check.ts`: right, partial or wrong; calls
 * written as text; names not in the list; the answer's language). `--warmup` first sends one
 * short request whose time (the model's loading) is counted apart; the last line is the model's
 * summary. `--answers` adds the start of each answer to its line; `--answers-file` appends every
 * whole answer to a file, to read a sample by hand.
 */
import { appendFileSync } from "node:fs";
import * as path from "node:path";
import { parseArgs } from "node:util";
import { getModels } from "../../src/client";
import type { Conversation } from "../../src/conversation";
import type { CallRecord } from "../../src/log";
import type { HostMessage, ViewState } from "../../src/protocol";
import { ChatSession, type SessionHost } from "../../src/session";
import type { ConversationStore, LoadResult } from "../../src/store";
import { toolDefinitionsFor } from "../../src/tools";
import { nodeWorkspaceFs } from "../../src/workspace";
import {
  answerLanguage,
  callsWrittenAsText,
  checkAnswer,
  inventedNames,
  parisTime,
  summarise,
  type TaskResult,
} from "./answer-check";

/**
 * The tasks. 1 to 5 (Lot P2b) are written for a copy of the server project's `src`, `docs` and
 * `tests` folders; 6 to 11 (Lot P2c, finding one's way) for a copy of the desktop application's
 * project with its ignored folders (about 11 500 files, Rust and TypeScript, files of up to 7 800
 * lines). The expected answers are in `answer-check.ts` and `docs/handoffs/SERVER.md` section 10.
 */
export const BENCH_TASKS: readonly string[] = [
  "Where is the setting IDE_OVERFLOW_CHARS_PER_TOKEN read, and what is its default value? Give the file and the line.",
  "How does the gateway refuse a chat request of the editor surface that certainly overflows the model's window? Name the file and the function, and explain the computation in a few sentences.",
  "What did decision D-101 decide? It is in docs/DECISIONS.md. Summarise it in three points.",
  "List the route paths mounted under /ide/v1 and, for each, the Python file that defines it.",
  "Read the whole file docs/USER-GUIDE.md, part by part from its first line to its last, and list the titles of its chapters (the lines that start with a single #).",
  "In the Rust file apps/desktop/src-tauri/src/tabular_answer.rs, find the public function without_the_model. Give its line number and explain in two sentences what it returns.",
  "The front end calls the backend command knowledge_merge. Name the TypeScript function that calls it and the Rust function that implements it, each with its file and line, and the function the Rust one delegates to.",
  "Which test files in apps/desktop/src-tauri/tests have a name that starts with knowledge_ and ends with _walk.rs? Give the complete list.",
  "Where is the Rust struct SlotGuard defined (file and line), and what happens when a SlotGuard is dropped?",
  "List every public struct and public enum of the file apps/desktop/src-tauri/src/index_store.rs (about 3 250 lines), each with its line number.",
  "List every file under apps/desktop/src-tauri that calls a function named open_index (not open_index_in). Give the complete list of files.",
];

/** The first task written for the desktop application's copy. */
const FIRST_DESKTOP_TASK = 6;

/** The warm-up's message: short, so that its time is the model's loading. */
const WARMUP_TEXT = "Reply with the single word ready. Do not call any tool.";

/** The tool failures that mean the call itself was malformed. */
const INVALID_REASONS = new Set(["unknown_tool", "invalid_arguments"]);

class MemoryStore implements ConversationStore {
  private readonly saved = new Map<string, Conversation>();

  list(): Promise<[]> {
    return Promise.resolve([]);
  }

  load(id: string): Promise<LoadResult> {
    return Promise.resolve(this.saved.get(id) ?? "missing");
  }

  save(conversation: Conversation): Promise<void> {
    this.saved.set(conversation.id, conversation);
    return Promise.resolve();
  }

  remove(id: string): Promise<void> {
    this.saved.delete(id);
    return Promise.resolve();
  }
}

interface BenchLine extends TaskResult {
  answer?: string;
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      server: { type: "string" },
      model: { type: "string" },
      project: { type: "string" },
      "server-copy": { type: "string" },
      "desktop-copy": { type: "string" },
      tasks: { type: "string" },
      runs: { type: "string", default: "1" },
      warmup: { type: "boolean", default: false },
      answers: { type: "boolean", default: false },
      "answers-file": { type: "string" },
    },
  });
  const serverCopy = values["server-copy"] ?? values.project;
  const desktopCopy = values["desktop-copy"] ?? values.project;
  if (
    values.server === undefined ||
    values.model === undefined ||
    serverCopy === undefined ||
    desktopCopy === undefined
  ) {
    throw new Error(
      "Usage: --server <address> --model <alias> (--project <folder> | --server-copy <folder> --desktop-copy <folder>)",
    );
  }
  const baseUrl = values.server;
  const model = values.model;
  const runs = Number(values.runs);
  if (!Number.isSafeInteger(runs) || runs < 1) {
    throw new Error("--runs takes a whole number from 1.");
  }
  const roots = { current: path.resolve(serverCopy) };
  const listed = await getModels({ baseUrl, timeoutSeconds: 60 });
  const info = listed.models.find((entry) => entry.id === model);
  if (info === undefined) {
    throw new Error(`The server does not list the model ${model}.`);
  }
  const offered = toolDefinitionsFor(info.vision);
  const offeredNames = offered.map((tool) => tool.function.name as string);
  const logs: CallRecord[] = [];
  let state: ViewState | undefined;
  let counter = 0;
  // The host is built before the session it serves: the session is reached through this holder.
  const holder: { session?: ChatSession } = {};
  const host: SessionHost = {
    resolve: () => Promise.resolve({ ok: true, options: { baseUrl, timeoutSeconds: 900 } }),
    store: new MemoryStore(),
    post: (message: HostMessage) => {
      if (message.type === "state") {
        state = message.state;
        if (state.phase === "approval") {
          void holder.session?.receive({ type: "rejectEdit" });
        }
      }
    },
    confirmDelete: () => Promise.resolve(false),
    log: (record) => logs.push(record),
    preferredModel: () => model,
    rememberModel: () => undefined,
    newId: (now) =>
      `${now.toString(36).padStart(8, "0")}-${(counter++).toString(16).padStart(8, "0")}`,
    clock: () => Date.now(),
    workspace: {
      availability: () => "on",
      roots: () => [roots.current],
      fs: nodeWorkspaceFs,
      showProposal: () => Promise.resolve(),
      closeProposal: () => Promise.resolve(),
      applyProposal: () => Promise.resolve("not_applied"),
    },
  };
  const session = new ChatSession(host);
  holder.session = session;
  await session.refreshModels();
  await session.receive({ type: "selectModel", model });

  let warmupMs: number | undefined;
  if (values.warmup) {
    await session.receive({ type: "newConversation" });
    const mark = logs.length;
    const started = Date.now();
    await session.receive({ type: "send", text: WARMUP_TEXT });
    warmupMs = Date.now() - started;
    const final = session.conversation.turns[1];
    const warmup = {
      warmup: true,
      model,
      start: parisTime(started),
      end: parisTime(Date.now()),
      ms: warmupMs,
      steps: logs.slice(mark).filter((record) => record.call === "chat").length,
      code: final?.role === "assistant" ? final.code : undefined,
    };
    process.stdout.write(`${JSON.stringify(warmup)}\n`);
  }

  const wanted =
    values.tasks === undefined
      ? BENCH_TASKS.map((_, index) => index + 1)
      : values.tasks.split(",").map((text) => Number(text));
  const results: TaskResult[] = [];
  for (let run = 1; run <= runs; run++) {
    for (const number of wanted) {
      const text = BENCH_TASKS[number - 1];
      if (text === undefined) {
        continue;
      }
      roots.current = path.resolve(number >= FIRST_DESKTOP_TASK ? desktopCopy : serverCopy);
      await session.receive({ type: "newConversation" });
      const mark = logs.length;
      const started = Date.now();
      await session.receive({ type: "send", text });
      const ended = Date.now();
      const records = logs.slice(mark);
      const chats = records.filter((record) => record.call === "chat");
      const tools = records.filter((record) => record.call === "tool");
      const promptTokens = chats.map((record) => record.promptTokens ?? 0);
      const turn = state?.turns[1];
      const final = session.conversation.turns[1];
      const answer = final?.role === "assistant" ? final.text : "";
      const calledNames =
        final?.role === "assistant"
          ? (final.steps ?? []).flatMap((round) => round.calls).map((call) => call.name)
          : [];
      const check = checkAnswer(number, answer);
      const line: BenchLine = {
        model,
        run,
        task: number,
        start: parisTime(started),
        end: parisTime(ended),
        steps: chats.length,
        ms: ended - started,
        promptTokens,
        largest: Math.max(0, ...promptTokens),
        note: turn?.role === "assistant" ? turn.note : "none",
        toolCalls: tools.length,
        invalidCalls: tools.filter((record) => INVALID_REASONS.has(record.reason ?? "")).length,
        otherFailures: tools.filter(
          (record) => record.outcome === "failed" && !INVALID_REASONS.has(record.reason ?? ""),
        ).length,
        toolNames: tools.map((record) => record.tool ?? "?"),
        invented: inventedNames(calledNames, offeredNames),
        textCalls: callsWrittenAsText(answer, offered),
        language: answerLanguage(answer),
        ...check,
      };
      if (final?.role === "assistant" && final.code !== undefined) {
        line.code = final.code;
        line.failedStep = chats.length;
      }
      const masked = chats.map((record) => record.masked ?? 0);
      if (masked.some((value) => value > 0)) {
        line.masked = masked;
      }
      results.push({ ...line });
      if (values.answers) {
        line.answer = answer.replace(/\s+/g, " ").slice(0, 600);
      }
      process.stdout.write(`${JSON.stringify(line)}\n`);
      if (values["answers-file"] !== undefined) {
        const whole = { model, run, task: number, score: check.score, answer };
        appendFileSync(values["answers-file"], `${JSON.stringify(whole)}\n`);
      }
    }
  }
  const summary = summarise(model, results, info.contextWindow, warmupMs);
  process.stdout.write(`${JSON.stringify({ summary })}\n`);
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
