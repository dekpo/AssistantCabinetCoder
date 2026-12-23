/**
 * The chat panel's agent loop (Lot P0b, decision D-026). Pure: the sender, the tools and what the
 * conversation records are passed in, so the loop is tested without the network or the editor.
 *
 * One step is one request to the model (the session sends a request the engine itself failed
 * again, Lot P2d, D-050; the loop does not). When the answer holds tool calls, each call is run in
 * order and its result appended, then the conversation is sent again.
 * The loop ends at a final answer (no tool call), at a failure, at Stop (the signal), or after
 * `MAX_STEPS` steps. A call the model makes with malformed arguments is not an error of the loop:
 * the tool turns it into a result the model reads (`tools.runToolCall`).
 *
 * It imports types only, so `messages.ts` can name its step limit without a cycle.
 */
import type { ChatResult } from "./chat";
import type { RawToolCall } from "./conversation";
import type { ToolOutcome } from "./tools";

/**
 * The most steps (requests to the model) for one message of the user: a ceiling that spares the
 * shared server. 25 since Lot P2b (D-040), when the loop then stopped for the user's Continue;
 * since Lot P2r (D-051 (3), D-053) the loop goes on by itself up to 100, and its own guards (the
 * circles below, the window, the engine's failures) end it earlier.
 */
export const MAX_STEPS = 100;

/**
 * The loop goes round in circles when this many steps in a row ran none of their calls, each
 * refused as a call already made (`repeated_call`) or one too many for a step (`too_many_calls`):
 * it then ends by itself, with a note, instead of using its steps (Lot P2r).
 */
export const CIRCLE_STEPS = 3;

/** The reasons of a call that was refused without running (the loop's circles count them). */
const IDLE_REASONS: ReadonlySet<string> = new Set(["repeated_call", "too_many_calls"]);

export interface AgentDriver {
  /** Sends the conversation as it is now (step 1, 2, ...) and streams the answer. */
  send(step: number): Promise<ChatResult>;
  /**
   * The step ended with these calls: the conversation records them before they run, with the
   * reasoning that came before them (Lot P2r).
   */
  recordCalls(calls: readonly RawToolCall[], reasoning?: string): void;
  /** Runs one call (an edit waits here for the user's decision). */
  runCall(call: RawToolCall): Promise<ToolOutcome>;
  /** The call's outcome: the conversation records it, the panel shows it. */
  recordOutcome(call: RawToolCall, outcome: ToolOutcome): void;
}

export interface AgentEnd {
  outcome: "complete" | "stopped" | "failed";
  /** The last request's result (its code, phase, usage, durations). */
  last: ChatResult;
  /** How many requests were sent. */
  steps: number;
  /** The loop stopped at `MAX_STEPS` with the model still calling tools. */
  stepLimit: boolean;
  /** Whether a tool had run when it ended (a stop then happened after the first word). */
  toolsRan: boolean;
  /** Lot P2r: the loop ended by itself, going round in circles (`CIRCLE_STEPS`). */
  circles?: boolean;
}

/** Runs the loop until a final answer, a failure, Stop, circles or the ceiling. Never throws. */
export async function runAgent(
  driver: AgentDriver,
  signal: AbortSignal,
  maxSteps: number = MAX_STEPS,
  circleSteps: number = CIRCLE_STEPS,
): Promise<AgentEnd> {
  let toolsRan = false;
  let last: ChatResult | undefined;
  let idle = 0;
  for (let step = 1; step <= maxSteps; step += 1) {
    last = await driver.send(step);
    const calls = last.toolCalls ?? [];
    if (last.outcome !== "complete" || calls.length === 0) {
      return { outcome: last.outcome, last, steps: step, stepLimit: false, toolsRan };
    }
    driver.recordCalls(calls, last.reasoning);
    let ran = false;
    for (const call of calls) {
      if (signal.aborted) {
        break;
      }
      const outcome = await driver.runCall(call);
      toolsRan = true;
      ran ||= outcome.reason === undefined || !IDLE_REASONS.has(outcome.reason);
      driver.recordOutcome(call, outcome);
    }
    if (signal.aborted) {
      return { outcome: "stopped", last, steps: step, stepLimit: false, toolsRan };
    }
    idle = ran ? 0 : idle + 1;
    if (idle >= circleSteps) {
      return { outcome: "complete", last, steps: step, stepLimit: false, toolsRan, circles: true };
    }
  }
  return {
    outcome: "complete",
    last: last as ChatResult,
    steps: maxSteps,
    stepLimit: true,
    toolsRan,
  };
}
