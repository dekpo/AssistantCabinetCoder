/**
 * A measuring bench for the agent's context (Lot P2b, D-040). Never run by `npm test` and never
 * shipped: the agent runs it by hand, before and after a change, against a server and a
 * throw-away copy of a large project, and compares the numbers.
 *
 *   node out/test/bench/context-bench.js --server <base address> --model <alias>
 *        --project <folder> [--tasks 1,2,3] [--answers]
 *
 * It drives the panel's own `ChatSession` without the editor: the real file system (read only),
 * an in-memory store, a proposed edit always rejected. For each task it prints one JSON line: the
 * steps, each step's prompt tokens, the largest, the duration, how the answer ended, the tool
 * calls and their failures; `--answers` adds the start of the final answer, to judge it.
 */
import * as path from "node:path";
import { parseArgs } from "node:util";
import type { Conversation } from "../../src/conversation";
import { LOG_TOOL_NAMES, type CallRecord } from "../../src/log";
import type { HostMessage, ViewState } from "../../src/protocol";
import { ChatSession, type SessionHost } from "../../src/session";
import type { ConversationStore, LoadResult } from "../../src/store";
import { nodeWorkspaceFs } from "../../src/workspace";

/**
 * The tasks. 1 to 5 (Lot P2b) are written for a copy of the server project's `src`, `docs` and
 * `tests` folders; 6 to 9 (Lot P2c, finding one's way) for a copy of the desktop application's
 * project with its ignored folders (about 11 500 files, Rust and TypeScript, files of up to 7 800
 * lines). The expected answers of 6 to 9 are in `docs/handoffs/SERVER.md`.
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

interface TaskReport {
  task: number;
  steps: number;
  promptTokens: number[];
  largest: number;
  ms: number;
  note: string;
  failure: string | undefined;
  toolCalls: number;
  toolFailures: number;
  /** The tools called, in order (Lot P2c: which tools the model chooses). */
  toolNames: string[];
  masked?: number[];
  answer?: string;
  invented?: string[];
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      server: { type: "string" },
      model: { type: "string" },
      project: { type: "string" },
      tasks: { type: "string" },
      answers: { type: "boolean", default: false },
    },
  });
  if (values.server === undefined || values.model === undefined || values.project === undefined) {
    throw new Error("Usage: --server <address> --model <alias> --project <folder>");
  }
  const project = path.resolve(values.project);
  const logs: CallRecord[] = [];
  let state: ViewState | undefined;
  let counter = 0;
  // The host is built before the session it serves: the session is reached through this holder.
  const holder: { session?: ChatSession } = {};
  const host: SessionHost = {
    resolve: () =>
      Promise.resolve({
        ok: true,
        options: { baseUrl: values.server as string, timeoutSeconds: 900 },
      }),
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
    preferredModel: () => values.model,
    rememberModel: () => undefined,
    newId: (now) =>
      `${now.toString(36).padStart(8, "0")}-${(counter++).toString(16).padStart(8, "0")}`,
    clock: () => Date.now(),
    workspace: {
      availability: () => "on",
      roots: () => [project],
      fs: nodeWorkspaceFs,
      showProposal: () => Promise.resolve(),
      closeProposal: () => Promise.resolve(),
      applyProposal: () => Promise.resolve("not_applied"),
    },
  };
  const session = new ChatSession(host);
  holder.session = session;
  await session.refreshModels();
  await session.receive({ type: "selectModel", model: values.model });
  const wanted =
    values.tasks === undefined
      ? BENCH_TASKS.map((_, index) => index + 1)
      : values.tasks.split(",").map((text) => Number(text));
  for (const number of wanted) {
    const text = BENCH_TASKS[number - 1];
    if (text === undefined) {
      continue;
    }
    await session.receive({ type: "newConversation" });
    const mark = logs.length;
    const started = Date.now();
    await session.receive({ type: "send", text });
    const records = logs.slice(mark);
    const chats = records.filter((record) => record.call === "chat");
    const tools = records.filter((record) => record.call === "tool");
    const promptTokens = chats.map((record) => record.promptTokens ?? 0);
    const turn = state?.turns[1];
    const report: TaskReport = {
      task: number,
      steps: chats.length,
      promptTokens,
      largest: Math.max(0, ...promptTokens),
      ms: Date.now() - started,
      note: turn?.role === "assistant" ? turn.note : "none",
      failure: turn?.role === "assistant" ? turn.failure : undefined,
      toolCalls: tools.length,
      toolFailures: tools.filter((record) => record.outcome === "failed").length,
      toolNames: tools.map((record) => record.tool ?? "?"),
    };
    const masked = chats.map((record) => (record as { masked?: number }).masked ?? 0);
    if (masked.some((value) => value > 0)) {
      report.masked = masked;
    }
    const final = session.conversation.turns[1];
    if (values.answers && final?.role === "assistant") {
      report.answer = final.text.replace(/\s+/g, " ").slice(0, 600);
      // Lot P2c: the names a model invented, to tell a malformed call from a wrong tool.
      const known = new Set(LOG_TOOL_NAMES as readonly string[]);
      const invented = (final.steps ?? [])
        .flatMap((round) => round.calls)
        .map((call) => call.name)
        .filter((name) => !known.has(name));
      if (invented.length > 0) {
        report.invented = invented.map((name) => name.slice(0, 80));
      }
    }
    process.stdout.write(`${JSON.stringify(report)}\n`);
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
