/**
 * Typed calls to the server over the transport: `GET /health`, `GET /ide/v1/models` and (Lot P3)
 * `GET /ide/v1/agents`, and the mapping of every status and error envelope to a machine code. The
 * chat call is Lot X1b's.
 * No sentence, no response text and no key ever leaves this module: errors carry codes only (and
 * the numbers of a window overflow).
 */
import {
  CabinetError,
  busyFrom,
  codeFromEnvelope,
  codeOf,
  licenceFrom,
  overflowFrom,
  reasonFrom,
  type MachineCode,
} from "./codes";
import type { CompletionBody } from "./completion";
import { parseCodingRange, parseReasoning, type CodingRange, type ReasoningCard } from "./models";
import type { ServerEdition } from "./platform";
import { parseRoles, type RoleCatalogue } from "./roles";
import { open, type RequestSpec, type TransportOptions } from "./transport";

/** The version of the editor interface this extension speaks (`ide_api`). */
export const SUPPORTED_IDE_API = 1;

/** One finished call, as `log.ts` records it. */
export interface CallSummary {
  call: "health" | "models" | "agents" | "status";
  status: number | undefined;
  durationMs: number;
  code: MachineCode | undefined;
}

export interface ClientOptions extends TransportOptions {
  onCall?: ((summary: CallSummary) => void) | undefined;
  /**
   * Lot P4f: a chat request asks for its phases (`stream_options.include_phases`), set only when
   * the server announces `features.phases`.
   */
  phases?: boolean | undefined;
}

export interface ModelInfo {
  id: string;
  contextWindow: number | undefined;
  maxOutputTokens: number | undefined;
  tools: boolean;
  vision: boolean;
  /**
   * The model's own maximum window (server D-101, `data[].max_context_window`): a number, or
   * `null` when the server sent the field but cannot say (or sent something unreadable). Absent
   * when the server does not send the field (before server package 0.1.14): read it as
   * `maxContextWindow ?? null`.
   */
  maxContextWindow?: number | null;
  /**
   * Lot P4a (server D-122, `data[].coding_range`): the alias's place in the tested range of code
   * models, or `null` for an alias outside it. Absent when the server does not send the field.
   */
  codingRange?: CodingRange | null;
  /**
   * Lot P4a (server D-133, `data[].reasoning`): the levels a request may choose. Absent when the
   * model cannot reason, the runtime is down, or the list is empty or unreadable.
   */
  reasoning?: ReasoningCard;
  /**
   * Lot P7i (server D-170, `data[].completion`): `true` for a model of completion while typing,
   * served on `POST /ide/v1/completions` only and never offered in the conversation picker. Absent
   * when the server does not send the field (read it as `false`).
   */
  completion?: boolean;
}

export interface ServerFeatures {
  agents: boolean;
  documentAnalysis: boolean;
  imageDescription: boolean;
  /**
   * Whether the server ends a closed request at every stage (server D-100 and D-101,
   * `features.stop_at_every_stage`). Absent when the server does not say: not known.
   */
  stopAtEveryStage?: boolean;
  /**
   * Whether the server returns the model's reasoning and takes it back on assistant messages (Lot
   * P2r, server D-126, `features.reasoning_round_trip`). Absent when the server does not say: then
   * nothing new is sent.
   */
  reasoningRoundTrip?: boolean;
  /**
   * Lot P4f, each absent when the server does not say: it counts each workstation in its line and
   * may answer `user_busy` (server D-140, `features.caller_fairness`); it has `GET /ide/v1/status`
   * and says why it is busy (`features.queue_status`); a streamed request may ask for its phases
   * (server D-141, `features.phases`).
   */
  callerFairness?: boolean;
  queueStatus?: boolean;
  phases?: boolean;
  /**
   * Lot P7i (server D-170, `features.completion`): `POST /ide/v1/completions` has a model to run.
   * Absent when the server does not say: then nothing is ever sent there.
   */
  completion?: boolean;
  /**
   * Lot R8 (D-153, the server's section 22, `features.desktop_first`): the server puts the desktop
   * application first and may answer `desktop_first` or `stopped_for_desktop`. Read, never
   * required: the panel sends such a request again whether the flag is there or not.
   */
  desktopFirst?: boolean;
}

/** Lot P4f: what the panel keeps of `GET /ide/v1/status`: the editor's line, numbers only. */
export interface LineStatus {
  /** Requests the editor's gate runs at once. */
  limit?: number;
  /** The longest wait in the line, in seconds. */
  waitSeconds?: number;
  /** This workstation's own requests that wait. */
  ownWaiting?: number;
}

export interface ModelsResult {
  ideApi: number;
  features: ServerFeatures;
  models: ModelInfo[];
  /**
   * Lot P8e: the edition the server says it is (contract, `edition`, server D-157); absent from an
   * older server, or any other value, which the caller reads as it did before.
   */
  edition?: ServerEdition;
  /**
   * Lot P7m (server D-171): the editor's own default model, `default_model` of the list
   * (`coder-medium` on a server that serves it); absent from an older server, and when empty.
   */
  defaultModel?: string;
}

export type ConnectionState =
  "connected" | "off" | "key_needed" | "unreachable" | "certificate" | "version" | "error";

export interface ConnectionReport {
  /** `GET /health` answered with the expected body. */
  healthy: boolean;
  /** Present when `/ide/v1/models` answered and was accepted. */
  models?: ModelsResult;
  /** The first failure, with the call it came from. */
  failure?: { call: "health" | "models"; code: MachineCode; detail?: string };
}

/**
 * The failure for a response that is not a success. A `404` on the editor surface is "off", a
 * `401` is "key needed" whatever the body says; otherwise the envelope's code decides, then the
 * status. The envelope's message is read by nobody; of its data, only the numbers of a window
 * overflow and (Lot P2r) the kind of an engine's failure, both checked against closed shapes.
 */
export function failureFromResponse(
  status: number,
  bodyText: string,
  surface: "ide" | "other",
): CabinetError {
  if (status === 404 && surface === "ide") {
    // Lot P8m: the server's own `404` is its framework's JSON (contract section 1); a page of
    // another web program, at a wrong address or port, is not "the editor surface is off", which
    // would send the user to an administrator for nothing.
    return new CabinetError(isJsonObject(bodyText) ? "ide_surface_off" : "unexpected_response", {
      status,
    });
  }
  if (status === 401) {
    return new CabinetError("key_needed", { status });
  }
  if (status >= 300 && status < 400) {
    return new CabinetError("redirect_refused", { status });
  }
  const envelope = readEnvelope(bodyText);
  const fromBody = codeFromEnvelope(envelope.code);
  if (fromBody !== undefined) {
    const overflow = fromBody === "context_too_large" ? overflowFrom(envelope.data) : undefined;
    const reason = reasonFrom(fromBody, envelope.data);
    const busy = busyFrom(fromBody, envelope.data);
    // Lot P4l: the reason and the end date of a refusal for want of a licence.
    const licence = licenceFrom(fromBody, envelope.data);
    return new CabinetError(fromBody, {
      status,
      ...(overflow === undefined ? {} : { overflow }),
      ...(reason === undefined ? {} : { reason }),
      ...(busy === undefined ? {} : { busy }),
      ...(licence === undefined ? {} : { licence }),
    });
  }
  if (status === 429) {
    return new CabinetError("rate_limited", { status });
  }
  if (status >= 500) {
    return new CabinetError("server_error", { status });
  }
  return new CabinetError("unexpected_response", { status });
}

/** Lot P8m: whether a body is a JSON object (the server's own answers all are). */
function isJsonObject(bodyText: string): boolean {
  try {
    const parsed: unknown = JSON.parse(bodyText);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed);
  } catch {
    return false;
  }
}

/** The `code` and `data` of an error envelope; the `message` is never read. */
function readEnvelope(bodyText: string): { code: unknown; data: unknown } {
  try {
    const parsed: unknown = JSON.parse(bodyText);
    const error = (parsed as { error?: unknown } | null)?.error as {
      code?: unknown;
      data?: unknown;
    } | null;
    return { code: error?.code, data: error?.data };
  } catch {
    return { code: undefined, data: undefined };
  }
}

/** Lot P2r: read in `codes`, so that the stream's parser shares them; kept here for callers. */
export { overflowFrom, reasonFrom };

async function getJson(
  options: ClientOptions,
  call: CallSummary["call"],
  path: string,
  surface: "ide" | "other",
  signal: AbortSignal | undefined,
): Promise<unknown> {
  const started = Date.now();
  let status: number | undefined;
  let code: MachineCode | undefined;
  try {
    const spec: RequestSpec = { method: "GET", path, signal };
    const reply = await open(options, spec);
    status = reply.status;
    const text = await reply.text();
    if (status < 200 || status >= 300) {
      throw failureFromResponse(status, text, surface);
    }
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new CabinetError("bad_response", { status });
    }
  } catch (error) {
    code = codeOf(error);
    throw error instanceof CabinetError ? error : new CabinetError(code);
  } finally {
    options.onCall?.({ call, status, durationMs: Date.now() - started, code });
  }
}

/** What the panel keeps of `GET /health`. */
export interface HealthFacts {
  /**
   * Lot P4a: the server's default model (`default_model_alias` of the server's `docs/CONTRACT.md`,
   * an empty string while the server has no chat model, server D-102 (4)); absent then.
   */
  defaultModel?: string;
  /**
   * Lot P7l (D-119): the server's memory in GB (`recommended_reason.memory_gb` of the server's
   * `docs/CONTRACT.md`, `null` when it cannot read it); absent then.
   */
  memoryGb?: number;
}

/** `GET /health`: reachable and speaking the expected language. */
export async function getHealth(
  options: ClientOptions,
  signal?: AbortSignal,
): Promise<HealthFacts> {
  const body = await getJson(options, "health", "/health", "other", signal);
  if ((body as { status?: unknown } | null)?.status !== "ok") {
    throw new CabinetError("bad_response");
  }
  const alias = (body as { default_model_alias?: unknown }).default_model_alias;
  const reason = asRecord((body as { recommended_reason?: unknown }).recommended_reason);
  const memory = reason?.["memory_gb"];
  return {
    ...(typeof alias === "string" && alias !== "" && alias.length <= 256
      ? { defaultModel: alias }
      : {}),
    ...(typeof memory === "number" && Number.isFinite(memory) && memory > 0 && memory <= 1_000_000
      ? { memoryGb: memory }
      : {}),
  };
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function positiveInteger(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : undefined;
}

/** Reads the body of `GET /ide/v1/models`; unknown fields and a missing `features` are fine. */
export function parseModels(body: unknown): ModelsResult {
  const record = asRecord(body);
  if (record === undefined || record["ide_api"] !== SUPPORTED_IDE_API) {
    throw new CabinetError("ide_api_mismatch");
  }
  const data = record["data"];
  if (!Array.isArray(data)) {
    throw new CabinetError("bad_response");
  }
  const features = asRecord(record["features"]) ?? {};
  const models: ModelInfo[] = [];
  for (const item of data) {
    const entry = asRecord(item);
    if (entry === undefined || typeof entry["id"] !== "string" || entry["id"] === "") {
      continue;
    }
    const capabilities = asRecord(entry["capabilities"]) ?? {};
    const model: ModelInfo = {
      id: entry["id"],
      contextWindow: positiveInteger(entry["context_window"]),
      maxOutputTokens: positiveInteger(entry["max_output_tokens"]),
      tools: capabilities["tools"] === true,
      vision: capabilities["vision"] === true,
    };
    if ("max_context_window" in entry) {
      model.maxContextWindow = positiveInteger(entry["max_context_window"]) ?? null;
    }
    if ("coding_range" in entry) {
      model.codingRange = parseCodingRange(entry["coding_range"]);
    }
    const reasoning = parseReasoning(entry["reasoning"]);
    if (reasoning !== undefined) {
      model.reasoning = reasoning;
    }
    if ("completion" in entry) {
      model.completion = entry["completion"] === true;
    }
    models.push(model);
  }
  const serverFeatures: ServerFeatures = {
    agents: features["agents"] === true,
    documentAnalysis: features["document_analysis"] === true,
    imageDescription: features["image_description"] === true,
  };
  const stop = features["stop_at_every_stage"];
  if (typeof stop === "boolean") {
    serverFeatures.stopAtEveryStage = stop;
  }
  const reasoning = features["reasoning_round_trip"];
  if (typeof reasoning === "boolean") {
    serverFeatures.reasoningRoundTrip = reasoning;
  }
  for (const [field, name] of [
    ["caller_fairness", "callerFairness"],
    ["queue_status", "queueStatus"],
    ["phases", "phases"],
    ["completion", "completion"],
    ["desktop_first", "desktopFirst"],
  ] as const) {
    const flag = features[field];
    if (typeof flag === "boolean") {
      serverFeatures[name] = flag;
    }
  }
  const edition = record["edition"];
  const defaultModel = record["default_model"];
  return {
    ideApi: SUPPORTED_IDE_API,
    features: serverFeatures,
    models,
    ...(edition === "server" || edition === "personal" ? { edition } : {}),
    ...(typeof defaultModel === "string" && defaultModel !== "" ? { defaultModel } : {}),
  };
}

/** Lot P4f: the body of `GET /ide/v1/status` (contract section 8); unknown fields are ignored. */
export function parseStatus(body: unknown): LineStatus {
  const gate = asRecord(asRecord(body)?.["gate"]);
  const caller = asRecord(asRecord(body)?.["caller"]);
  const out: LineStatus = {};
  const limit = positiveInteger(gate?.["limit"]);
  const waitSeconds = positiveInteger(gate?.["wait_seconds"]);
  const waiting = caller?.["waiting"];
  if (limit !== undefined) {
    out.limit = limit;
  }
  if (waitSeconds !== undefined) {
    out.waitSeconds = waitSeconds;
  }
  if (typeof waiting === "number" && Number.isSafeInteger(waiting) && waiting >= 0) {
    out.ownWaiting = waiting;
  }
  return out;
}

/** Lot P4f: `GET /ide/v1/status`, only for a server that announces `features.queue_status`. */
export async function getStatus(options: ClientOptions, signal?: AbortSignal): Promise<LineStatus> {
  return parseStatus(await getJson(options, "status", "/ide/v1/status", "ide", signal));
}

/** `GET /ide/v1/models`. */
export async function getModels(
  options: ClientOptions,
  signal?: AbortSignal,
): Promise<ModelsResult> {
  return parseModels(await getJson(options, "models", "/ide/v1/models", "ide", signal));
}

/**
 * Lot P3: `GET /ide/v1/agents`, the administrator's catalogue of roles (contract section 4), read
 * only when the model list says `features.agents`. Any failure (a `404` of an older server, a body
 * that is not the list) is an empty catalogue for the caller to keep; the failure itself is logged
 * by its code like any call. `dropped` counts the entries left out.
 */
export async function getAgents(
  options: ClientOptions,
  signal?: AbortSignal,
): Promise<RoleCatalogue> {
  return parseRoles(await getJson(options, "agents", "/ide/v1/agents", "ide", signal));
}

/**
 * Lot P7i: the limit with no byte received of a completion: an answer later than this is worth
 * nothing to someone who types.
 */
export const COMPLETION_TIMEOUT_SECONDS = 10;

/**
 * Lot P7i: the text of a completion's reply (contract section 9): the first choice's `text`, which
 * may be empty (the model had nothing to add). Anything else is `bad_response`.
 */
export function parseCompletion(body: unknown): string {
  const choices = asRecord(body)?.["choices"];
  const first = Array.isArray(choices) ? asRecord(choices[0]) : undefined;
  const text = first?.["text"];
  if (typeof text !== "string") {
    throw new CabinetError("bad_response");
  }
  return text;
}

/**
 * Lot P7i (D-118): `POST /ide/v1/completions`, sent once: never through the conversations' line,
 * never sent again; a refusal (`user_busy`, `server_busy`, a size, a licence) is a `CabinetError`
 * for the caller to drop. Its own short limit; closing the signal closes the connection, which
 * stops the server's engine at once. Not logged here: the caller writes one line a minute.
 */
export async function postCompletion(
  options: ClientOptions,
  body: CompletionBody,
  signal?: AbortSignal,
): Promise<string> {
  const spec: RequestSpec = {
    method: "POST",
    path: "/ide/v1/completions",
    body: JSON.stringify(body),
    signal,
  };
  const reply = await open(
    { ...options, timeoutSeconds: COMPLETION_TIMEOUT_SECONDS, silenceSeconds: undefined },
    spec,
  );
  const text = await reply.text();
  if (reply.status < 200 || reply.status >= 300) {
    throw failureFromResponse(reply.status, text, "ide");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    throw new CabinetError("bad_response", { status: reply.status });
  }
  return parseCompletion(parsed);
}

/** What `Test Connection` shows: the health call, then the model list. Never throws. */
export async function checkConnection(
  options: ClientOptions,
  signal?: AbortSignal,
): Promise<ConnectionReport> {
  try {
    await getHealth(options, signal);
  } catch (error) {
    return { healthy: false, failure: failureOf("health", error) };
  }
  try {
    return { healthy: true, models: await getModels(options, signal) };
  } catch (error) {
    return { healthy: true, failure: failureOf("models", error) };
  }
}

function failureOf(
  call: "health" | "models",
  error: unknown,
): NonNullable<ConnectionReport["failure"]> {
  const detail = error instanceof CabinetError ? error.detail : undefined;
  return detail === undefined
    ? { call, code: codeOf(error) }
    : { call, code: codeOf(error), detail };
}

/** The status-bar state for the outcome of a call (`undefined` is a success). */
export function stateFromCode(code: MachineCode | undefined): ConnectionState {
  switch (code) {
    case undefined:
      return "connected";
    case "ide_surface_off":
      return "off";
    case "key_needed":
      return "key_needed";
    case "unreachable":
    case "timeout":
      return "unreachable";
    case "certificate_untrusted":
    case "ca_file_unreadable":
    case "ca_file_not_certificate":
    case "ca_file_has_private_key":
      return "certificate";
    case "ide_api_mismatch":
      return "version";
    default:
      return "error";
  }
}
