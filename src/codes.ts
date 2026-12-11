/**
 * Machine codes: the only thing that crosses module boundaries to describe a failure.
 * A code is never a sentence; `messages.ts` turns it into one at the last moment.
 */

/** Error codes of the server's envelope (docs/IDE-CONTRACT.md section 3, "Errors"). */
export const CONTRACT_ERROR_CODES = [
  "invalid_request",
  "model_alias_not_allowed",
  "model_not_permitted",
  "context_too_large",
  "payload_too_large",
  "provider_capability_unsupported",
  "provider_unreachable",
  "provider_error",
  "empty_answer",
  "server_busy",
  // Lot P4f (server D-140): this workstation already has as many requests waiting as it may.
  "user_busy",
  "rate_limited",
  "unauthorized",
] as const;

export type ContractErrorCode = (typeof CONTRACT_ERROR_CODES)[number];

/** Codes the extension adds: transport, configuration and protocol failures. */
export const EXTENSION_CODES = [
  "ide_surface_off",
  "key_needed",
  "unreachable",
  "certificate_untrusted",
  "ide_api_mismatch",
  "timeout",
  "cancelled",
  "server_not_configured",
  "invalid_server_url",
  "ca_file_unreadable",
  "ca_file_not_certificate",
  "ca_file_has_private_key",
  "response_too_large",
  "bad_response",
  "redirect_refused",
  "unexpected_response",
  "server_error",
  "invalid_stream",
  "stream_error",
  "stream_truncated",
  // Lot P4f: a request that asked for its phases got nothing for longer than the server's beat.
  "server_silent",
] as const;

/** Every envelope code except `unauthorized`, which is `key_needed` (a 401 is always that). */
type EnvelopeMachineCode = Exclude<ContractErrorCode, "unauthorized">;

export type MachineCode = EnvelopeMachineCode | (typeof EXTENSION_CODES)[number];

export const MACHINE_CODES: readonly MachineCode[] = [
  ...CONTRACT_ERROR_CODES.filter((code): code is EnvelopeMachineCode => code !== "unauthorized"),
  ...EXTENSION_CODES,
];

export function isMachineCode(value: unknown): value is MachineCode {
  return typeof value === "string" && (MACHINE_CODES as readonly string[]).includes(value);
}

/** The machine code of an envelope's `error.code`, or `undefined` when the server sent another. */
export function codeFromEnvelope(code: unknown): MachineCode | undefined {
  if (code === "unauthorized") {
    return "key_needed";
  }
  if (
    typeof code === "string" &&
    (CONTRACT_ERROR_CODES as readonly string[]).includes(code) &&
    isMachineCode(code)
  ) {
    return code;
  }
  return undefined;
}

/**
 * The kind of an engine's failure (docs/IDE-CONTRACT.md section 3, "Errors", server D-127): the
 * envelope's `data.reason`, a machine word, never a text of the engine or the model. Each word
 * belongs to one code: the first seven to `provider_error`, the last three to `empty_answer`.
 */
export const PROVIDER_ERROR_REASONS = [
  "tool_call_parse",
  "runner_stopped",
  "out_of_memory",
  "runtime_error",
  "timeout",
  "malformed_stream",
  "model_not_installed",
] as const;
export const EMPTY_ANSWER_REASONS = ["no_output", "reasoning_only", "cut_reasoning"] as const;
export const FAILURE_REASONS = [...PROVIDER_ERROR_REASONS, ...EMPTY_ANSWER_REASONS] as const;
export type FailureReason = (typeof FAILURE_REASONS)[number];

export function isFailureReason(value: unknown): value is FailureReason {
  return typeof value === "string" && (FAILURE_REASONS as readonly string[]).includes(value);
}

/**
 * The kind a failure's `data.reason` names, when it is one of the contract's words for that code;
 * an unknown word, or a word of the other code, is dropped.
 */
export function failureReasonFrom(
  code: MachineCode | undefined,
  value: unknown,
): FailureReason | undefined {
  const list: readonly string[] =
    code === "provider_error"
      ? PROVIDER_ERROR_REASONS
      : code === "empty_answer"
        ? EMPTY_ANSWER_REASONS
        : [];
  return isFailureReason(value) && list.includes(value) ? value : undefined;
}

/**
 * The numbers of a `context_too_large` refusal (docs/IDE-CONTRACT.md section 3): the guard's
 * estimate against the alias's window, or the characters against the server's ceiling, or (Lot
 * P2r, server D-128) the window alone when the engine itself refused a conversation longer than
 * it. Positive integers only; the estimate is the server's (2 characters per token), not a real
 * count.
 */
export type OverflowNumbers =
  | { kind: "tokens"; estimatedTokens: number; contextWindow: number }
  | { kind: "chars"; chars: number; limit: number }
  | { kind: "window"; contextWindow: number };

function positiveCount(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

function fieldsOf(data: unknown): Record<string, unknown> | undefined {
  return typeof data === "object" && data !== null && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : undefined;
}

/**
 * The kind of an engine's failure in an envelope's `data.reason` (Lot P2r, server D-127): one of
 * the contract's words for that code, or `undefined`. Nothing else of `data` is kept.
 */
export function reasonFrom(code: MachineCode, data: unknown): FailureReason | undefined {
  return failureReasonFrom(code, fieldsOf(data)?.["reason"]);
}

/**
 * The numbers of a `context_too_large` envelope: `estimated_tokens` and `context_window` (the
 * guard), else `chars` and `limit` (the character ceiling); each pair only when both are positive
 * integers. Else (Lot P2r, server D-128) `context_window` alone: the engine refused a conversation
 * longer than the window. Nothing else of `data` is kept.
 */
export function overflowFrom(data: unknown): OverflowNumbers | undefined {
  const fields = fieldsOf(data);
  if (fields === undefined) {
    return undefined;
  }
  const estimatedTokens = positiveCount(fields["estimated_tokens"]);
  const contextWindow = positiveCount(fields["context_window"]);
  if (estimatedTokens !== undefined && contextWindow !== undefined) {
    return { kind: "tokens", estimatedTokens, contextWindow };
  }
  const chars = positiveCount(fields["chars"]);
  const limit = positiveCount(fields["limit"]);
  if (chars !== undefined && limit !== undefined) {
    return { kind: "chars", chars, limit };
  }
  return contextWindow === undefined ? undefined : { kind: "window", contextWindow };
}

/**
 * Lot P4f: the phases a streamed request may be in (docs/IDE-CONTRACT.md section 3, **Phases**,
 * server D-141), in the order a request meets them.
 */
export const SERVER_PHASES = [
  "queued",
  "loading",
  "reading",
  "reasoning",
  "writing",
  "calling",
] as const;
export type ServerPhaseWord = (typeof SERVER_PHASES)[number];

/**
 * Lot P4f (server D-140): what a refusal of the editor's line says, numbers and one machine word:
 * `server_busy` gives why (`queue_full` or `queue_timeout`) and the line as it stands;
 * `user_busy` gives `limit`, the requests one workstation may keep waiting.
 */
export const BUSY_REASONS = ["queue_full", "queue_timeout"] as const;
export interface BusyNumbers {
  reason?: (typeof BUSY_REASONS)[number];
  running?: number;
  waiting?: number;
  limit?: number;
}

/** The numbers of a `server_busy` or `user_busy` envelope; `undefined` when it holds none. */
export function busyFrom(code: MachineCode, data: unknown): BusyNumbers | undefined {
  const fields = fieldsOf(data);
  if (fields === undefined || (code !== "server_busy" && code !== "user_busy")) {
    return undefined;
  }
  const out: BusyNumbers = {};
  const reason = BUSY_REASONS.find((word) => word === fields["reason"]);
  if (reason !== undefined) {
    out.reason = reason;
  }
  for (const key of ["running", "waiting", "limit"] as const) {
    const value = fields[key];
    if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) {
      out[key] = value;
    }
  }
  return Object.keys(out).length === 0 ? undefined : out;
}

/**
 * The only error type the extension throws on purpose. `message` is the machine code itself, so
 * nothing the server (or the user) wrote can reach a log or a stack trace through it.
 * `detail` is a Node error code such as `ECONNREFUSED`, never text from a response.
 */
export class CabinetError extends Error {
  readonly code: MachineCode;
  readonly status: number | undefined;
  readonly detail: string | undefined;
  readonly overflow: OverflowNumbers | undefined;
  /** Lot P2r: the kind of an engine's failure, as the server named it. */
  readonly reason: FailureReason | undefined;
  /** Lot P4f: what a refusal of the editor's line said. */
  readonly busy: BusyNumbers | undefined;

  constructor(
    code: MachineCode,
    options: {
      status?: number;
      detail?: string;
      overflow?: OverflowNumbers;
      reason?: FailureReason;
      busy?: BusyNumbers;
    } = {},
  ) {
    super(code);
    this.name = "CabinetError";
    this.code = code;
    this.status = options.status;
    this.detail = options.detail;
    this.overflow = options.overflow;
    this.reason = options.reason;
    this.busy = options.busy;
  }
}

/** The machine code of any thrown value (an unexpected error is `unexpected_response`). */
export function codeOf(error: unknown): MachineCode {
  return error instanceof CabinetError ? error.code : "unexpected_response";
}
