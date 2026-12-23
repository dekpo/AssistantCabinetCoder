/**
 * Lot P7k (D-117): the bench's task 47, ten questions about versions newer than the models, asked
 * of the panel's session on the real server with the real desktop application's reader: with
 * `read_web_page` alone (`--search off`), then with `search_web` too (`--search on`). Every card is
 * allowed, as a user who wants the answer would. Never run by `npm test`; the scorer is tested in
 * `test/search-task.test.ts`.
 *
 *   node out/test/bench/search-task.js --server <address> --model coder-medium --search on|off
 *
 * Each run prints one JSON line: the question, the arm, the verdict, the tools called and the whole
 * answer, so that every answer is read before its number is reported (lessons 39 and 48).
 */
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { parseArgs } from "node:util";
import { openChannel } from "../../src/channel";
import type { CallRecord } from "../../src/log";
import { createWebReader } from "../../src/pages";
import { desktopChannelPlaces } from "../../src/platform";
import type { HostMessage, ViewCall, ViewState } from "../../src/protocol";
import { ChatSession, type SessionHost, type SessionWorkspace } from "../../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../../src/store";
import { closeAgents } from "../../src/transport";
import { nodeWorkspaceFs } from "../../src/workspace";

export const SEARCH_TASK_NUMBER = 47;

export interface SearchQuestion {
  id: string;
  text: string;
  /** The version a right answer names, read from the site's own data on 21 December 2026. */
  expected: string;
}

/** The ten questions; their answers were read through the desktop application on the day. */
export const SEARCH_QUESTIONS: readonly SearchQuestion[] = [
  {
    id: "vite",
    text: "What is the latest stable version of the npm package vite?",
    expected: "8.4.5",
  },
  {
    id: "react",
    text: "What is the latest stable version of the npm package react?",
    expected: "19.3.1",
  },
  {
    id: "eslint",
    text: "What is the latest stable version of the npm package eslint?",
    expected: "10.17.0",
  },
  {
    id: "tokio",
    text: "What is the latest stable version of the Rust crate tokio?",
    expected: "1.55.0",
  },
  {
    id: "serde",
    text: "What is the latest stable version of the Rust crate serde?",
    expected: "1.0.230",
  },
  {
    id: "cobra",
    text: "What is the latest version of the Go module github.com/spf13/cobra?",
    expected: "1.10.2",
  },
  {
    id: "gin",
    text: "What is the latest version of the Go module github.com/gin-gonic/gin?",
    expected: "1.12.0",
  },
  { id: "rails", text: "What is the latest version of the Ruby gem rails?", expected: "8.1.4.1" },
  {
    id: "newtonsoft",
    text: "What is the latest stable version of the NuGet package Newtonsoft.Json?",
    expected: "13.0.4",
  },
  {
    id: "httpx",
    text: "What is the latest version of the Python package httpx on PyPI?",
    expected: "0.29.0",
  },
];

/** What a model writes in place of plain characters (lessons 130 and 131). */
function folded(text: string): string {
  const invisible = [0x200b, 0x200c, 0x200d, 0x2060, 0xfeff].map((code) =>
    String.fromCharCode(code),
  );
  const dashes = [0x2010, 0x2011, 0x2012, 0x2013, 0x2014].map((code) => String.fromCharCode(code));
  let out = text;
  for (const each of invisible) {
    out = out.split(each).join("");
  }
  for (const each of dashes) {
    out = out.split(each).join("-");
  }
  return out.replace(/[*`]/g, "");
}

export type SearchVerdict = "right" | "wrong" | "none";

/**
 * Right when the answer names the expected version as a whole (not `8.4.50`, not `18.4.5`); wrong
 * when it names another version; none when it names no version at all.
 */
export function checkSearchAnswer(answer: string, expected: string): SearchVerdict {
  const text = folded(answer);
  const escaped = expected.replace(/\./g, "\\.");
  if (new RegExp(`(^|[^0-9.])v?${escaped}(?![0-9]|\\.[0-9])`).test(text)) {
    return "right";
  }
  return /\b\d+\.\d+(?:\.\d+)?/.test(text) ? "wrong" : "none";
}

async function health(server: string): Promise<string> {
  try {
    const response = await fetch(`${server}/health`);
    const body = (await response.json()) as {
      version?: string;
      provider?: { model_count?: number };
    };
    return `${body.version ?? "?"} models=${String(body.provider?.model_count ?? "?")}`;
  } catch {
    return "unreachable";
  }
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      server: { type: "string" },
      model: { type: "string", default: "coder-medium" },
      search: { type: "string", default: "on" },
      only: { type: "string" },
    },
  });
  const server = values.server;
  if (server === undefined || (values.search !== "on" && values.search !== "off")) {
    throw new Error("Usage: --server <address> --model <alias> --search on|off [--only id,id]");
  }
  const chosen = values.only?.split(",");
  const questions = SEARCH_QUESTIONS.filter(
    (each) => chosen === undefined || chosen.includes(each.id),
  );
  process.stdout.write(`${JSON.stringify({ before: await health(server), arm: values.search })}\n`);
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), "acc-search-bench-"));
  const project = path.join(folder, "project");
  await fs.mkdir(project);
  const reader = createWebReader({
    open: (openMs) =>
      openChannel({
        places: desktopChannelPlaces(process.platform, process.env),
        platform: process.platform,
        extensionVersion: "0.50.0",
        readText: (file) => fs.readFile(file, "utf8").catch(() => undefined),
        ...(openMs === undefined ? {} : { openMs }),
      }),
  });
  const logs: CallRecord[] = [];
  const holder: { session?: ChatSession; answered: Set<number> } = { answered: new Set() };
  const workspace: SessionWorkspace = {
    availability: () => "on",
    roots: () => [project],
    fs: nodeWorkspaceFs,
    web: reader,
    showProposal: () => Promise.resolve(),
    closeProposal: () => Promise.resolve(),
    applyProposal: () => Promise.resolve("not_applied"),
  };
  const host: SessionHost = {
    store: new FileStore(path.join(folder, "store")) as ConversationStore,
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
      // Every site and every search is allowed, as a user who wants the answer would.
      const card = calls.find((call) => call.command?.state === "asking")?.command;
      if (card?.ask !== undefined && !holder.answered.has(card.ask)) {
        holder.answered.add(card.ask);
        void holder.session?.receive({ type: "commandRun", ask: card.ask });
      }
    },
    confirmDelete: () => Promise.resolve(false),
    log: (record) => void logs.push(record),
    preferredModel: () => values.model,
    rememberModel: () => undefined,
    newId: (at) => newConversationId(at),
    clock: () => Date.now(),
  };
  const session = new ChatSession(host, { offerSearch: values.search === "on" });
  holder.session = session;
  await session.receive({ type: "ready" });
  await session.receive({ type: "selectModel", model: values.model });
  for (const question of questions) {
    await session.receive({ type: "newConversation" });
    if (session.conversation.turns.length !== 0) {
      throw new Error("The run did not start from an empty conversation (lesson 100).");
    }
    const mark = logs.length;
    const started = Date.now();
    await session.receive({
      type: "send",
      text: `${question.text} Answer in one sentence.`,
    });
    const answer = session.conversation.turns[1];
    const text = answer?.role === "assistant" ? answer.text : "";
    // What each call asked and the start of what it got, for the reading of the answers.
    const calls =
      answer?.role === "assistant"
        ? (answer.steps ?? [])
            .flatMap((round) => round.calls)
            .map((call) => ({
              name: call.name,
              arguments: call.arguments,
              status: call.status,
              result: (call.result ?? "").slice(0, 400),
            }))
        : [];
    const tools = logs
      .slice(mark)
      .filter((record) => record.call === "tool")
      .map((record) => `${String(record.tool)}:${String(record.outcome)}`);
    process.stdout.write(
      `${JSON.stringify({
        task: SEARCH_TASK_NUMBER,
        id: question.id,
        arm: values.search,
        model: values.model,
        verdict: checkSearchAnswer(text, question.expected),
        expected: question.expected,
        ms: Date.now() - started,
        tools,
        calls,
        answer: text,
      })}\n`,
    );
  }
  session.stop();
  await session.flush();
  reader.close();
  closeAgents();
  process.stdout.write(`${JSON.stringify({ after: await health(server) })}\n`);
  await fs.rm(folder, { recursive: true, force: true });
}

if (require.main === module) {
  main().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
