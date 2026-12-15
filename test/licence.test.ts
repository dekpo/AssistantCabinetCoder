/**
 * Lot P4l (D-076): a server without a usable licence (`licence_required` 402, server D-154). The
 * code, its reason and its end date read strictly; one sentence per reason, each saying who can
 * act; the answer saved with them; the log with the code and the reason, never the date. In the
 * panel, against the stub and a scripted model: nothing is sent again by itself (before the first
 * step, in the middle of the loop, in a summary), the queue stays unsent until the next message,
 * the model list stays, the next message works once the licence is back, two tabs, a reload.
 * No network beyond the local stub, no editor.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { streamChat, type ChatResult } from "../src/chat";
import { failureFromResponse } from "../src/client";
import {
  CONTRACT_ERROR_CODES,
  LICENCE_REASONS,
  codeFromEnvelope,
  isLicenceDate,
  licenceFrom,
  type LicenceFacts,
} from "../src/codes";
import {
  beginTurn,
  finishAnswer,
  newConversation,
  type AssistantTurn,
  type ChatBody,
} from "../src/conversation";
import { HISTORY_FORMAT, parseConversation, serializeConversation } from "../src/history";
import { formatCallLine, type CallRecord } from "../src/log";
import {
  CODE_MESSAGES,
  LICENCE_MESSAGES,
  LICENCE_TAIL,
  describeCode,
  describeLicence,
} from "../src/messages";
import type { HostMessage, ViewState, ViewTurn } from "../src/protocol";
import {
  ChatSession,
  canGoOn,
  resendKind,
  viewTurn,
  type SessionHost,
  type SessionOptions,
  type SessionResolution,
  type SessionWorkspace,
  type ToolsAvailability,
} from "../src/session";
import { FileStore, newConversationId, type ConversationStore } from "../src/store";
import { ConversationTabs, type SharedHost } from "../src/tabs";
import type { EditDecision, EditProposal } from "../src/tools";
import { closeAgents } from "../src/transport";
import { nodeWorkspaceFs } from "../src/workspace";
import {
  REFUSAL_STATUS,
  SCENARIOS,
  STUB_LICENCE_STEPS,
  STUB_LICENCE_VALID_UNTIL,
  startStub,
  stubLicenceData,
  type ChatEvent,
  type Stub,
} from "./stub-gateway/stub";

const SECRET = "LICENCE-TEXT-SECRET-7d20";
const DATE = String(STUB_LICENCE_VALID_UNTIL);

let parent: string;
let stub: Stub;
const events: ChatEvent[] = [];
const sessions: ChatSession[] = [];
const stores: FileStore[] = [];

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-licence-")));
  stub = await startStub({ loopStepMs: 30, onChat: (event) => events.push(event) });
});

after(async () => {
  await Promise.all(sessions.map((session) => session.flush()));
  await Promise.all(stores.map((store) => store.idle()));
  await stub.close();
  closeAgents();
  await fs.rm(parent, { recursive: true, force: true });
});

function envelope(data?: unknown): string {
  return JSON.stringify({
    error: {
      code: "licence_required",
      message: SECRET,
      ...(data === undefined ? {} : { data }),
    },
  });
}

describe("the code, its reason and its date (codes, client)", () => {
  it("knows the code as one of the contract's, with its status", () => {
    assert.ok((CONTRACT_ERROR_CODES as readonly string[]).includes("licence_required"));
    assert.equal(codeFromEnvelope("licence_required"), "licence_required");
    assert.equal(REFUSAL_STATUS["licence_required"], 402);
  });

  it("keeps each of the five reasons, and the date of `ended` only", () => {
    assert.deepEqual(
      [...LICENCE_REASONS],
      ["missing", "ended", "released", "invalid", "this_computer_only"],
    );
    for (const reason of LICENCE_REASONS) {
      const facts = licenceFrom("licence_required", {
        reason,
        valid_until: STUB_LICENCE_VALID_UNTIL,
      });
      assert.deepEqual(
        facts,
        reason === "ended" ? { reason, validUntil: STUB_LICENCE_VALID_UNTIL } : { reason },
        reason,
      );
      assert.deepEqual(licenceFrom("licence_required", { reason }), { reason }, reason);
    }
  });

  it("reads an unknown or absent reason as the general case", () => {
    for (const data of [
      { reason: "suspended", valid_until: STUB_LICENCE_VALID_UNTIL },
      { reason: "ENDED" },
      { reason: 3 },
      {},
      undefined,
      null,
      [],
      "ended",
    ]) {
      assert.deepEqual(licenceFrom("licence_required", data), {}, JSON.stringify(data));
    }
    assert.equal(licenceFrom("provider_error", { reason: "ended" }), undefined);
  });

  it("keeps the date only when it is a sound number of Unix seconds", () => {
    for (const bad of [
      STUB_LICENCE_VALID_UNTIL * 1000,
      -STUB_LICENCE_VALID_UNTIL,
      STUB_LICENCE_VALID_UNTIL + 0.5,
      0,
      1_000,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      DATE,
      null,
      true,
    ]) {
      assert.equal(isLicenceDate(bad), false, String(bad));
      assert.deepEqual(
        licenceFrom("licence_required", { reason: "ended", valid_until: bad }),
        { reason: "ended" },
        String(bad),
      );
    }
    assert.equal(isLicenceDate(STUB_LICENCE_VALID_UNTIL), true);
  });

  it("maps a 402 refusal to the code and its facts, never its message", () => {
    const error = failureFromResponse(
      402,
      envelope({ reason: "ended", valid_until: STUB_LICENCE_VALID_UNTIL }),
      "ide",
    );
    assert.equal(error.code, "licence_required");
    assert.equal(error.status, 402);
    assert.deepEqual(error.licence, { reason: "ended", validUntil: STUB_LICENCE_VALID_UNTIL });
    assert.equal(JSON.stringify(error).includes(SECRET), false);
    assert.equal(error.message, "licence_required");
    const general = failureFromResponse(402, envelope(), "ide");
    assert.deepEqual([general.code, general.licence], ["licence_required", {}]);
    // Another code keeps no licence facts.
    const other = failureFromResponse(
      503,
      JSON.stringify({ error: { code: "server_busy", data: { reason: "ended" } } }),
      "ide",
    );
    assert.equal(other.licence, undefined);
  });
});

describe("the sentences (messages)", () => {
  const sentences = [
    CODE_MESSAGES.licence_required,
    ...LICENCE_REASONS.map((reason) => LICENCE_MESSAGES[reason]),
    LICENCE_MESSAGES.endedOn,
  ];

  it("has one sentence per reason, each saying who can act and that nothing is lost", () => {
    for (const sentence of sentences) {
      assert.match(sentence, /^[A-Z].*[.]$/s);
      assert.ok(sentence.endsWith(LICENCE_TAIL), sentence);
      assert.match(sentence, /person who manages the server/);
      assert.doesNotMatch(sentence, /\bkey\b|no model|not offer/i, sentence);
      assert.doesNotMatch(sentence, /[^\x20-\x7e]/, "ASCII only");
    }
    assert.equal(new Set(LICENCE_REASONS.map((reason) => LICENCE_MESSAGES[reason])).size, 5);
    assert.equal(LICENCE_MESSAGES.invalid, CODE_MESSAGES.licence_required);
    assert.equal(describeCode("licence_required"), CODE_MESSAGES.licence_required);
  });

  it("says each reason, and the general case for an unknown or absent one", () => {
    for (const reason of LICENCE_REASONS) {
      assert.equal(describeLicence({ reason }), LICENCE_MESSAGES[reason], reason);
    }
    assert.equal(describeLicence(undefined), CODE_MESSAGES.licence_required);
    assert.equal(describeLicence({}), CODE_MESSAGES.licence_required);
    assert.match(LICENCE_MESSAGES.missing, /activation code/);
    assert.match(LICENCE_MESSAGES.released, /another server/);
    assert.match(LICENCE_MESSAGES.this_computer_only, /its own computer/);
  });

  it("writes the end date in the user's own format, its month in words", () => {
    const facts: LicenceFacts = { reason: "ended", validUntil: STUB_LICENCE_VALID_UNTIL };
    const english = describeLicence(facts, { locale: "en-US", timeZone: "UTC" });
    assert.equal(english, LICENCE_MESSAGES.endedOn.replace("{date}", "December 1, 2026"));
    const french = describeLicence(facts, { locale: "fr-FR", timeZone: "UTC" });
    const frenchDate = new Intl.DateTimeFormat("fr-FR", {
      dateStyle: "long",
      timeZone: "UTC",
    }).format(new Date(STUB_LICENCE_VALID_UNTIL * 1000));
    assert.equal(french, LICENCE_MESSAGES.endedOn.replace("{date}", frenchDate));
    assert.ok(frenchDate.startsWith("1 ") && frenchDate.endsWith(" 2026"), frenchDate);
    assert.equal(describeLicence({ reason: "ended" }), LICENCE_MESSAGES.ended);
    assert.doesNotMatch(LICENCE_MESSAGES.ended, /\{date\}| on /);
  });

  it("never shows a date with `this_computer_only`, even when one is given", () => {
    const text = describeLicence(
      { reason: "this_computer_only", validUntil: STUB_LICENCE_VALID_UNTIL },
      { locale: "en-US", timeZone: "UTC" },
    );
    assert.equal(text, LICENCE_MESSAGES.this_computer_only);
    assert.doesNotMatch(text, /2026|December/);
  });
});

describe("nothing sends it again by itself (rules)", () => {
  const refused: ChatResult = {
    outcome: "failed",
    phase: "reading",
    durationMs: 1,
    code: "licence_required",
    status: 402,
  };

  it("is never resent, mid-answer or not, and offers no Continue", () => {
    assert.equal(resendKind(refused), "never");
    assert.equal(resendKind(refused, true), "never");
    const conversation = newConversation("c", 1, "m");
    beginTurn(conversation, "hello", "m", 2);
    finishAnswer(
      conversation,
      { outcome: "failed", phase: "reading", code: "licence_required" },
      3,
    );
    assert.equal(canGoOn(conversation.turns[1]), false);
  });
});

describe("the saved answer (conversation, history)", () => {
  function refusedConversation(licence: LicenceFacts | undefined): string {
    const conversation = newConversation("lx1abc-0000000a", 1, "m");
    beginTurn(conversation, `hello ${SECRET}`, "m", 2);
    finishAnswer(
      conversation,
      { outcome: "failed", phase: "reading", code: "licence_required", licence },
      3,
    );
    return serializeConversation(conversation);
  }

  it("keeps the reason and the date of `ended` across a save, format 2 unchanged", () => {
    const facts = { reason: "ended" as const, validUntil: STUB_LICENCE_VALID_UNTIL };
    const text = refusedConversation(facts);
    assert.equal(JSON.parse(text).format, HISTORY_FORMAT);
    assert.equal(HISTORY_FORMAT, 2);
    const back = parseConversation(text);
    assert.ok(back !== undefined);
    const turn = back.turns[1] as AssistantTurn;
    assert.deepEqual([turn.state, turn.code, turn.licence], ["failed", "licence_required", facts]);
    assert.equal(turn.text, "");
    assert.equal(back.turns[0]?.text, `hello ${SECRET}`, "the message is kept");
    for (const reason of LICENCE_REASONS) {
      const again = parseConversation(refusedConversation({ reason }));
      assert.deepEqual((again?.turns[1] as AssistantTurn).licence, { reason });
    }
    const general = parseConversation(refusedConversation({}));
    assert.equal((general?.turns[1] as AssistantTurn).licence, undefined);
  });

  it("reads the field strictly: a value of another shape is dropped, the file still read", () => {
    const base = JSON.parse(refusedConversation({ reason: "ended" })) as {
      turns: Record<string, unknown>[];
    };
    const variants: [unknown, LicenceFacts | undefined][] = [
      [{ reason: "suspended" }, undefined],
      [{ reason: "ended", validUntil: STUB_LICENCE_VALID_UNTIL * 1000 }, { reason: "ended" }],
      [{ reason: "missing", validUntil: STUB_LICENCE_VALID_UNTIL }, { reason: "missing" }],
      [
        { reason: "this_computer_only", validUntil: STUB_LICENCE_VALID_UNTIL },
        { reason: "this_computer_only" },
      ],
      ["ended", undefined],
      [[], undefined],
    ];
    for (const [value, expected] of variants) {
      const copy = structuredClone(base);
      (copy.turns[1] as Record<string, unknown>)["licence"] = value;
      const back = parseConversation(JSON.stringify(copy));
      assert.ok(back !== undefined, JSON.stringify(value));
      assert.deepEqual((back.turns[1] as AssistantTurn).licence, expected, JSON.stringify(value));
    }
    // Facts on an answer of another code are not read.
    const other = structuredClone(base);
    (other.turns[1] as Record<string, unknown>)["code"] = "provider_error";
    assert.equal(
      (parseConversation(JSON.stringify(other))?.turns[1] as AssistantTurn).licence,
      undefined,
    );
  });

  it("shows the same sentence before and after a reload", () => {
    const facts = { reason: "released" as const };
    const back = parseConversation(refusedConversation(facts));
    const turn = back?.turns[1];
    assert.ok(turn !== undefined);
    const view = viewTurn(turn, undefined, { conversationId: "lx1abc-0000000a" });
    assert.equal(
      (view as Extract<ViewTurn, { role: "assistant" }>).failure,
      LICENCE_MESSAGES.released,
    );
  });
});

describe("the log (code and reason, never the date)", () => {
  it("writes the reason of the contract's list, and nothing for another word", () => {
    const base: CallRecord = { call: "chat", durationMs: 4, status: 402, code: "licence_required" };
    const line = formatCallLine({ ...base, licence: "ended" }, new Date(0));
    assert.match(line, / status=402 .*code=licence_required .*licence=ended/);
    assert.equal(line.includes(DATE), false);
    const unknown = formatCallLine({ ...base, licence: `suspended ${SECRET}` }, new Date(0));
    assert.doesNotMatch(unknown, /licence=/);
    assert.equal(unknown.includes(SECRET), false);
  });

  it("gets the reason from the stream's call against the stub, never the date or the message", async () => {
    const logs: CallRecord[] = [];
    const body: ChatBody = {
      model: "cabinet-chat",
      stream: true,
      stream_options: { include_usage: true },
      messages: [{ role: "user", content: `[stub:licence:ended] ${SECRET}` }],
    };
    const result = await streamChat(
      { baseUrl: stub.url, timeoutSeconds: 10 },
      body,
      { onFirstEvent: () => undefined, onText: () => undefined },
      new AbortController().signal,
      (record) => logs.push(record),
    );
    assert.deepEqual(
      [result.outcome, result.code, result.status, result.licence],
      [
        "failed",
        "licence_required",
        402,
        { reason: "ended", validUntil: STUB_LICENCE_VALID_UNTIL },
      ],
    );
    const line = formatCallLine(logs[0] as CallRecord, new Date(0));
    assert.match(line, /code=licence_required licence=ended/);
    assert.equal(line.includes(DATE), false);
    assert.equal(line.includes(SECRET), false);
  });
});

describe("the stub's refusals (additive)", () => {
  it("answers each reason, with or without the date, and the general case", () => {
    assert.ok(SCENARIOS.includes("licence") && SCENARIOS.includes("agent-licence"));
    assert.deepEqual(stubLicenceData(undefined), {
      reason: "ended",
      valid_until: STUB_LICENCE_VALID_UNTIL,
    });
    assert.deepEqual(stubLicenceData("missing-no-date"), { reason: "missing" });
    assert.equal(stubLicenceData("general"), undefined);
  });
});

// --- The panel ------------------------------------------------------------------------------------

class FakeWorkspace implements SessionWorkspace {
  readonly fs = nodeWorkspaceFs;
  constructor(private readonly root: string) {}
  availability(): ToolsAvailability {
    return "on";
  }
  roots(): string[] {
    return [this.root];
  }
  showProposal(): Promise<void> {
    return Promise.resolve();
  }
  closeProposal(): Promise<void> {
    return Promise.resolve();
  }
  async applyProposal(proposal: EditProposal): Promise<EditDecision> {
    await fs.writeFile(proposal.absolute, proposal.after);
    return "applied";
  }
}

class Host implements SessionHost {
  readonly posted: HostMessage[] = [];
  readonly logs: CallRecord[] = [];
  readonly store: ConversationStore;
  readonly workspace?: SessionWorkspace;
  now = 1_700_000_000_000;

  constructor(store: FileStore, workspace: SessionWorkspace | undefined) {
    this.store = store;
    if (workspace !== undefined) {
      this.workspace = workspace;
    }
  }
  resolve(): Promise<SessionResolution> {
    return Promise.resolve({ ok: true, options: { baseUrl: stub.url, timeoutSeconds: 10 } });
  }
  post(message: HostMessage): void {
    this.posted.push(message);
  }
  confirmDelete(): Promise<boolean> {
    return Promise.resolve(true);
  }
  log(record: CallRecord): void {
    this.logs.push(record);
  }
  preferredModel(): string | undefined {
    return "cabinet-chat";
  }
  rememberModel(): void {
    // Not needed here.
  }
  newId(now: number): string {
    return newConversationId(now);
  }
  clock(): number {
    this.now += 1;
    return this.now;
  }
  lastState(): ViewState {
    const states = this.posted.filter((message) => message.type === "state");
    const last = states[states.length - 1];
    assert.ok(last !== undefined && last.type === "state");
    return last.state;
  }
  lines(): string {
    return this.logs.map((record) => formatCallLine(record, new Date(0))).join("\n");
  }
}

let counter = 0;

async function project(): Promise<string> {
  counter += 1;
  const root = path.join(parent, `project-${counter}`);
  await fs.mkdir(path.join(root, "src"), { recursive: true });
  await fs.writeFile(
    path.join(root, "src", "main.py"),
    "def add(a, b):\n    return a + b\n\n\ndef sub(a, b):\n    return a - b\n",
  );
  return root;
}

async function setup(
  options: { agent?: boolean; store?: FileStore; session?: SessionOptions } = {},
): Promise<{ host: Host; session: ChatSession; store: FileStore }> {
  const root = await project();
  const store = options.store ?? new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  const host = new Host(store, options.agent === true ? new FakeWorkspace(root) : undefined);
  const session = new ChatSession(host, {
    answerUpdateMs: 5,
    saveEveryMs: 20,
    ...options.session,
  });
  sessions.push(session);
  await session.receive({ type: "ready" });
  return { host, session, store };
}

async function until(condition: () => boolean, ms = 5000): Promise<void> {
  const started = Date.now();
  while (!condition()) {
    if (Date.now() - started > ms) {
      throw new Error("timed out");
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

function startsSince(mark: number): ChatEvent[] {
  return events.slice(mark).filter((event) => event.phase === "start");
}

function assistant(turn: ViewTurn | undefined): Extract<ViewTurn, { role: "assistant" }> {
  assert.ok(turn !== undefined && turn.role === "assistant");
  return turn;
}

function userTexts(session: ChatSession): string[] {
  return session.conversation.turns.filter((turn) => turn.role === "user").map((turn) => turn.text);
}

describe("the panel before the first step (plain chat, against the stub)", () => {
  it("says each reason once, sends nothing again, keeps the models and the message", async () => {
    const { host, session } = await setup();
    const models = host.lastState().models;
    assert.ok(models.length > 0);
    for (const word of [...LICENCE_REASONS, "ended-no-date", "suspended", "general"]) {
      const mark = events.length;
      const text = `[stub:licence:${word}] ${SECRET}`;
      await session.receive({ type: "send", text });
      await session.flush();
      assert.equal(startsSince(mark).length, 1, `${word}: one request, never sent again`);
      const state = host.lastState();
      const view = assistant(state.turns[state.turns.length - 1]);
      const reason = (LICENCE_REASONS as readonly string[]).includes(word) ? word : undefined;
      const expected =
        word === "ended"
          ? describeLicence({ reason: "ended", validUntil: STUB_LICENCE_VALID_UNTIL })
          : word === "ended-no-date"
            ? LICENCE_MESSAGES.ended
            : reason === undefined
              ? CODE_MESSAGES.licence_required
              : LICENCE_MESSAGES[reason as (typeof LICENCE_REASONS)[number]];
      assert.equal(view.failure, expected, word);
      assert.equal(view.canContinue, undefined, `${word}: no Continue`);
      assert.deepEqual(state.models, models, `${word}: the model list stays`);
      assert.equal(state.notice, undefined, `${word}: no notice about a key or a model`);
      assert.equal(state.phase, "idle");
      assert.equal(userTexts(session)[userTexts(session).length - 1], text, "the message stays");
    }
    // The licence is back: the next message is sent and answered, with no reload.
    const mark = events.length;
    await session.receive({ type: "send", text: "[stub:markup] back again" });
    await session.flush();
    assert.equal(startsSince(mark).length, 1);
    const last = session.conversation.turns[session.conversation.turns.length - 1];
    assert.ok(last?.role === "assistant" && last.state === "complete");
    const lines = host.lines();
    assert.match(lines, /status=402 .*code=licence_required .*licence=ended/);
    assert.match(lines, /code=licence_required(?! licence=)/);
    assert.equal(lines.includes(DATE), false, "the date is never logged");
    assert.equal(lines.includes(SECRET), false);
    assert.equal(lines.includes("suspended"), false, "an unknown word is never logged");
  });
});

describe("the panel in the middle of the agent's loop (against the stub)", () => {
  it("ends the answer at the refusal, keeps the steps done, and sends nothing more", async () => {
    let slept = 0;
    const { host, session } = await setup({
      agent: true,
      session: {
        sleep: () => {
          slept += 1;
          return Promise.resolve();
        },
      },
    });
    const mark = events.length;
    await session.receive({ type: "send", text: "[stub:agent-licence:src/main.py]" });
    await session.flush();
    assert.equal(startsSince(mark).length, STUB_LICENCE_STEPS + 1, "one refused request, no more");
    assert.equal(slept, 0, "no pause");
    const turn = session.conversation.turns[1] as AssistantTurn;
    assert.deepEqual(
      [turn.state, turn.code, turn.licence, turn.resends, turn.retries],
      [
        "failed",
        "licence_required",
        { reason: "ended", validUntil: STUB_LICENCE_VALID_UNTIL },
        undefined,
        undefined,
      ],
    );
    assert.equal(turn.steps?.length, STUB_LICENCE_STEPS, "the steps already done stay");
    const view = assistant(host.lastState().turns[1]);
    assert.equal(
      view.failure,
      describeLicence({ reason: "ended", validUntil: STUB_LICENCE_VALID_UNTIL }),
    );
    assert.equal(view.canContinue, undefined);
    assert.ok(host.lastState().models.length > 0);
  });

  it("keeps the messages queued meanwhile unsent, and sends them with the next message", async () => {
    const { host, session } = await setup({ agent: true });
    const mark = events.length;
    const sending = session.receive({ type: "send", text: "[stub:agent-licence:src/main.py]" });
    await until(() => startsSince(mark).length >= 1 && session.busy);
    // A reference (`@`) never joins the open answer, so the message waits for its end.
    await session.receive({ type: "queue", text: `look at @src/main.py ${SECRET}` });
    await sending;
    await session.flush();
    assert.equal(startsSince(mark).length, STUB_LICENCE_STEPS + 1, "the queue did not go");
    assert.deepEqual(host.lastState().queue, [`look at @src/main.py ${SECRET}`]);
    assert.equal(session.conversation.queued?.length, 1);
    // The next message goes, and the queue after it.
    await session.receive({ type: "send", text: "[stub:markup] the licence is back" });
    await until(() => !session.busy && session.conversation.turns.length === 6);
    await session.flush();
    assert.deepEqual(userTexts(session), [
      "[stub:agent-licence:src/main.py]",
      "[stub:markup] the licence is back",
      `look at @src/main.py ${SECRET}`,
    ]);
    assert.equal(host.lastState().queue, undefined);
    assert.equal(host.lines().includes(SECRET), false);
  });

  it("keeps the queue after a reload of the refused conversation, unsent", async () => {
    const root = path.join(parent, `store-reload-${(counter += 1)}`);
    const first = await setup({ agent: true, store: new FileStore(root) });
    const mark = events.length;
    const sending = first.session.receive({
      type: "send",
      text: "[stub:agent-licence:src/main.py]",
    });
    await until(() => first.session.busy);
    await first.session.receive({ type: "queue", text: "@src/main.py again" });
    await sending;
    await first.session.flush();
    await first.store.idle();
    const again = await setup({ store: new FileStore(root) });
    await again.session.flush();
    const state = again.host.lastState();
    assert.deepEqual(state.queue, ["@src/main.py again"]);
    assert.equal(
      assistant(state.turns[1]).failure,
      describeLicence({ reason: "ended", validUntil: STUB_LICENCE_VALID_UNTIL }),
      "the same sentence after a reload",
    );
    assert.equal(startsSince(mark).length, STUB_LICENCE_STEPS + 1, "nothing sent at the reload");
  });
});

describe("a summary refused for want of a licence (scripted model)", () => {
  const refusal: ChatResult = {
    outcome: "failed",
    phase: "reading",
    durationMs: 1,
    status: 402,
    code: "licence_required",
    licence: { reason: "missing" },
  };

  it("ends the loop at the refused summary of its first steps: no request follows", async () => {
    const order: string[] = [];
    let step = 0;
    const { session, host } = await setup({
      agent: true,
      session: {
        sleep: () => Promise.resolve(),
        send: (_options, sent, handle, _signal, log): Promise<ChatResult> => {
          if (sent.tools === undefined) {
            order.push("summary");
            log({ call: "chat", durationMs: 1, code: "licence_required", licence: "missing" });
            return Promise.resolve(refusal);
          }
          order.push("step");
          step += 1;
          handle.onFirstEvent();
          log({ call: "chat", durationMs: 1 });
          // Each call's arguments are long, so the steps outgrow the window and want a summary.
          return Promise.resolve({
            outcome: "complete",
            phase: "answering",
            durationMs: 1,
            toolCalls: [
              {
                id: `call_${step}`,
                name: "read_file",
                arguments: JSON.stringify({ path: `missing-${step}-${"x".repeat(3000)}.txt` }),
              },
            ],
          });
        },
      },
    });
    await session.receive({ type: "send", text: "go" });
    await session.flush();
    assert.equal(order.filter((kind) => kind === "summary").length, 1);
    assert.equal(order[order.length - 1], "summary", "no request after the refused summary");
    const turn = session.conversation.turns[1] as AssistantTurn;
    assert.deepEqual(
      [turn.state, turn.code, turn.licence],
      ["failed", "licence_required", { reason: "missing" }],
    );
    assert.equal(assistant(host.lastState().turns[1]).failure, LICENCE_MESSAGES.missing);
  });

  it("says the licence when Summarize up to here is refused, and changes nothing", async () => {
    let sent = 0;
    const { session, host } = await setup({
      session: {
        send: (_options, _body, handle, _signal, log): Promise<ChatResult> => {
          sent += 1;
          log({ call: "chat", durationMs: 1 });
          if (sent <= 2) {
            handle.onFirstEvent();
            handle.onText(`answer ${sent}`);
            return Promise.resolve({ outcome: "complete", phase: "answering", durationMs: 1 });
          }
          return Promise.resolve({ ...refusal, licence: { reason: "released" } });
        },
      },
    });
    await session.receive({ type: "send", text: "first" });
    await session.receive({ type: "send", text: "second" });
    await session.flush();
    await session.receive({ type: "checkpoint", turn: 2, action: "summarize" });
    await session.flush();
    assert.equal(sent, 3);
    assert.equal(host.lastState().notice, LICENCE_MESSAGES.released);
    const last = session.conversation.turns[3] as AssistantTurn;
    assert.equal(last.summary, undefined);
  });
});

describe("two tabs (against the stub)", () => {
  it("refuses the working tab's request once, then the waiting tab's own message once", async () => {
    const root = await project();
    const store = new FileStore(path.join(parent, `store-tabs-${counter}`));
    stores.push(store);
    const posted: HostMessage[] = [];
    const logs: CallRecord[] = [];
    let now = 1_700_000_000_000;
    const base: SharedHost = {
      resolve: () =>
        Promise.resolve({ ok: true, options: { baseUrl: stub.url, timeoutSeconds: 10 } }),
      confirmDelete: () => Promise.resolve(true),
      log: (record) => logs.push(record),
      preferredModel: () => "cabinet-chat",
      rememberModel: () => undefined,
      newId: (at) => newConversationId(at),
      clock: () => (now += 1),
      notify: () => undefined,
      workspace: new FakeWorkspace(root),
    };
    const tabs = new ConversationTabs({
      base,
      store,
      post: (message) => posted.push(message),
      makeSession: (host: SessionHost) => {
        const session = new ChatSession(host, { answerUpdateMs: 5, saveEveryMs: 20 });
        sessions.push(session);
        return session;
      },
      savedTabs: () => undefined,
      saveTabs: () => undefined,
      confirmClose: () => Promise.resolve(true),
      badge: () => undefined,
    });
    await tabs.receive({ type: "ready" });
    const mark = events.length;
    const running = tabs.receive({ type: "send", text: "[stub:agent-licence:src/main.py]" });
    await until(() => startsSince(mark).length >= 1);
    await tabs.receive({ type: "newConversation" });
    await tabs.receive({ type: "send", text: "[stub:licence:this_computer_only] other tab" });
    await running;
    await until(() => startsSince(mark).length === STUB_LICENCE_STEPS + 2);
    await until(() => tabs.sessions.every((session) => !session.working));
    await tabs.flush();
    assert.equal(startsSince(mark).length, STUB_LICENCE_STEPS + 2, "each refused once, no more");
    const [first, second] = tabs.sessions;
    assert.ok(first !== undefined && second !== undefined);
    const one = first.conversation.turns[1] as AssistantTurn;
    const two = second.conversation.turns[1] as AssistantTurn;
    assert.deepEqual(
      [one.code, one.licence?.reason, two.code, two.licence],
      ["licence_required", "ended", "licence_required", { reason: "this_computer_only" }],
    );
    const lines = logs.map((record) => formatCallLine(record, new Date(0))).join("\n");
    assert.match(lines, /licence=this_computer_only/);
    assert.equal(lines.includes(DATE), false);
  });
});
