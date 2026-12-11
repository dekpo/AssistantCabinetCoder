/**
 * Lot P4f's measure (lesson 17): two conversations sent as two tabs of one window would send them,
 * together or one after the other, against a real server that announces its phases (contract
 * section 3, **Phases**). Each conversation is a short agent loop with one read tool whose files
 * are made up here, so nothing of anyone's work is sent. One workstation label for both.
 *
 *   node out/test/bench/tabs-task.js --url ADDRESS --arm together|after|busy
 *        --models coder-medium,coder-medium [--runs 2]
 *
 * One JSON line per request: its phases as words and times, the server's `timings`, the longest
 * silence of its stream, and counts. The arm `busy` sends six short requests at once, to read the
 * server's refusal of one too many. Needs `Node` only.
 */
import * as http from "node:http";

const ACTOR = "bench-tabs-p4f";
const MAX_STEPS = 6;

interface PhaseSeen {
  phase: string;
  atMs: number;
  position?: number;
  ahead?: number;
  pieces?: number;
}

interface RequestRecord {
  tab: number;
  model: string;
  step: number;
  status: number;
  startedMs: number;
  headersMs: number;
  endedMs: number;
  maxSilenceMs: number;
  phases: PhaseSeen[];
  timings?: unknown;
  error?: unknown;
  finish?: string;
  toolCalls: number;
  textChars: number;
  reasoningChars: number;
}

interface Call {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

type Message =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: Call[]; reasoning?: string }
  | { role: "tool"; tool_call_id: string; content: string };

const TOOLS = [
  {
    type: "function",
    function: {
      name: "read_file",
      description: "Reads one file of the project and returns its text.",
      parameters: {
        type: "object",
        properties: { path: { type: "string", description: "The file's path." } },
        required: ["path"],
      },
    },
  },
];

const SYSTEM =
  "You are a coding assistant. Read the files you need with read_file, one call at a time, then answer in two sentences.";

const QUESTIONS = [
  "Read src/stock.ts, then src/price.ts, then src/cart.ts, and say which of the three exports the most functions.",
  "Read src/user.ts, then src/session.ts, then src/audit.ts, and say which of the three exports the most functions.",
];

/** A made-up source file of about 2 500 characters; its function count depends on its name. */
function fileText(path: string): string {
  const name =
    path
      .replace(/^.*\//, "")
      .replace(/\..*$/, "")
      .replace(/[^a-z]/gi, "") || "item";
  const count = 4 + (name.length % 5);
  const lines: string[] = [`// ${name}: made up for a measure`];
  for (let index = 1; index <= count; index += 1) {
    lines.push(
      `export function ${name}Step${String(index)}(values: number[], factor: number): number {`,
      "  let total = 0;",
      "  for (const value of values) {",
      `    total += value * factor + ${String(index)};`,
      "  }",
      "  return Math.round(total * 100) / 100;",
      "}",
      "",
    );
  }
  return lines.join("\n");
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function numberOf(value: unknown): number | undefined {
  return typeof value === "number" ? value : undefined;
}

interface Answer {
  record: RequestRecord;
  text: string;
  reasoning: string;
  calls: Call[];
}

function send(
  base: string,
  zero: number,
  tab: number,
  step: number,
  model: string,
  messages: Message[],
  extra: Record<string, unknown> = {},
): Promise<Answer> {
  const body = JSON.stringify({
    model,
    messages,
    tools: TOOLS,
    stream: true,
    stream_options: { include_usage: true, include_phases: true },
    ...extra,
  });
  const started = Date.now();
  const result: RequestRecord = {
    tab,
    model,
    step,
    status: 0,
    startedMs: started - zero,
    headersMs: 0,
    endedMs: 0,
    maxSilenceMs: 0,
    phases: [],
    toolCalls: 0,
    textChars: 0,
    reasoningChars: 0,
  };
  let text = "";
  let reasoning = "";
  const calls: Call[] = [];
  return new Promise((resolve, reject) => {
    const request = http.request(
      new URL("/ide/v1/chat/completions", base),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": String(Buffer.byteLength(body)),
          Accept: "text/event-stream",
          "X-Assistant-Cabinet-Actor": ACTOR,
        },
      },
      (response) => {
        result.status = response.statusCode ?? 0;
        result.headersMs = Date.now() - started;
        let buffer = "";
        let whole = "";
        let last = Date.now();
        response.setEncoding("utf8");
        response.on("data", (chunk: string) => {
          const now = Date.now();
          result.maxSilenceMs = Math.max(result.maxSilenceMs, now - last);
          last = now;
          whole += chunk;
          buffer += chunk;
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.startsWith("data: ") || line === "data: [DONE]") {
              continue;
            }
            const value = record(JSON.parse(line.slice(6)));
            if (value["event"] === "phase") {
              const phase = String(value["phase"]);
              const position = numberOf(value["position"]);
              const ahead = numberOf(value["model_ahead"]);
              const pieces = numberOf(value["pieces"]);
              result.phases.push({
                phase,
                atMs: now - started,
                ...(position === undefined ? {} : { position }),
                ...(ahead === undefined ? {} : { ahead }),
                ...(pieces === undefined ? {} : { pieces }),
              });
            } else if (value["event"] === "end") {
              result.timings = value["timings"];
            } else if (value["error"] !== undefined) {
              result.error = value["error"];
            } else {
              const choice = record((value["choices"] as unknown[] | undefined)?.[0]);
              const delta = record(choice["delta"]);
              if (typeof delta["content"] === "string") {
                text += delta["content"];
              }
              if (typeof delta["reasoning"] === "string") {
                reasoning += delta["reasoning"];
              }
              for (const call of (delta["tool_calls"] as Call[] | undefined) ?? []) {
                calls.push({ id: call.id, type: "function", function: call.function });
              }
              if (typeof choice["finish_reason"] === "string") {
                result.finish = choice["finish_reason"];
              }
            }
          }
        });
        response.on("end", () => {
          if (result.status !== 200) {
            result.error = record(JSON.parse(whole))["error"];
          }
          result.endedMs = Date.now() - zero;
          result.toolCalls = calls.length;
          result.textChars = text.length;
          result.reasoningChars = reasoning.length;
          resolve({ record: result, text, reasoning, calls });
        });
        response.on("error", reject);
      },
    );
    request.on("error", reject);
    request.end(body);
  });
}

/** One tab's agent loop: requests one after the other until the model answers without a call. */
async function runTab(
  base: string,
  zero: number,
  tab: number,
  model: string,
): Promise<{ endedMs: number; requests: number; answer: string }> {
  const messages: Message[] = [
    { role: "system", content: SYSTEM },
    { role: "user", content: QUESTIONS[tab % QUESTIONS.length] ?? "" },
  ];
  for (let step = 1; step <= MAX_STEPS; step += 1) {
    const answer = await send(base, zero, tab, step, model, messages);
    process.stdout.write(`${JSON.stringify(answer.record)}\n`);
    if (answer.calls.length === 0 || answer.record.error !== undefined) {
      return { endedMs: Date.now() - zero, requests: step, answer: answer.text };
    }
    messages.push({
      role: "assistant",
      content: answer.text === "" ? null : answer.text,
      tool_calls: answer.calls,
      ...(answer.reasoning === "" ? {} : { reasoning: answer.reasoning }),
    });
    for (const call of answer.calls) {
      let path = "item.ts";
      try {
        path = String(record(JSON.parse(call.function.arguments))["path"]);
      } catch {
        // A call the model wrote badly still gets a file.
      }
      messages.push({ role: "tool", tool_call_id: call.id, content: fileText(path) });
    }
  }
  return { endedMs: Date.now() - zero, requests: MAX_STEPS, answer: "" };
}

function option(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  return at < 0 ? fallback : (process.argv[at + 1] ?? fallback);
}

async function main(): Promise<void> {
  const base = option("url", "");
  const arm = option("arm", "together");
  const models = option("models", "coder-medium,coder-medium").split(",");
  const runs = Number(option("runs", "1"));
  if (base === "" || !["together", "after", "busy"].includes(arm)) {
    throw new Error("--url ADDRESS and --arm together, after or busy are needed.");
  }
  for (let run = 1; run <= runs; run += 1) {
    const zero = Date.now();
    if (arm === "busy") {
      const messages: Message[] = [{ role: "user", content: "Count from 1 to 30." }];
      const six = Array.from({ length: 6 }, (_, index) =>
        send(base, zero, index, 1, models[0] ?? "", messages, { max_tokens: 120 }),
      );
      for (const answer of await Promise.all(six)) {
        process.stdout.write(`${JSON.stringify(answer.record)}\n`);
      }
      continue;
    }
    const tabs: { endedMs: number; requests: number; answer: string }[] = [];
    if (arm === "together") {
      tabs.push(...(await Promise.all(models.map((model, tab) => runTab(base, zero, tab, model)))));
    } else {
      for (const [tab, model] of models.entries()) {
        tabs.push(await runTab(base, zero, tab, model));
      }
    }
    process.stdout.write(`${JSON.stringify({ run, arm, models, tabs })}\n`);
  }
}

void main();
