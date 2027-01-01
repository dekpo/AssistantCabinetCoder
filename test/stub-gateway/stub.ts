/**
 * The stub gateway: a plain `node:http(s)` server that speaks the `/ide/v1` surface of
 * docs/IDE-CONTRACT.md with scripted answers. Used by the tests and, through `npm run stub`, for
 * demonstrations. Later lots extend it additively (agents, files analysis).
 *
 * Choosing the script of a chat request (the first match wins):
 *   1. the body field `stub_scenario` (the contract says unknown fields are ignored);
 *   2. a marker `[stub:<scenario>]` in the text of the last real user message (a user message that
 *      does not directly follow a tool message), so a person can choose from the chat box;
 *   3. `text`.
 * Scenarios: `text` (a short answer), `tool-call` (a call to a tool taken from the request's own
 * `tools` list: the first whose name contains `read_file`, otherwise the first, with the smallest
 * valid arguments; once a tool message follows the last real user message the stub answers with a
 * closing text instead), `error` (an error event inside the stream), `error-http` (503),
 * `slow` (a late first byte), `split` (three bytes at a time), `empty` (the contract's
 * `empty_answer` 502), `long` (a trickle of text for about a minute: for the stop button) and
 * `cut` (the connection is destroyed after two chunks). A marker may name the tool of `tool-call`:
 * `[stub:tool-call:create_file]` calls the tool of that exact name when the request offers it.
 * `refuse` answers the contract's error envelope of the code the marker names
 * (`[stub:refuse:server_busy]`; `context_too_large` when none) with its status, and a
 * `context_too_large` carries the guard's numbers, so an editor's retries of a refusal can be
 * counted.
 * `markup` streams an answer with headings, lists, inline code, bold, italic, two fenced code
 * blocks and hostile markup (a script tag, an image with an error handler, a script link), so the
 * chat panel can show that every piece of it stays text.
 * With `stream_options.include_usage` the stream ends with a usage chunk whose prompt tokens are the
 * text characters of the request divided by four, so a client can calibrate its own estimate.
 * An image sent to a model whose `capabilities.vision` is false is refused with
 * `provider_capability_unsupported` 400, like the server does.
 * Mode `small-model` answers like `ok` and lists one more model, `cabinet-small` (window 32768,
 * ceiling 16384, tools, no vision: the shape of the 32768-token code models of a real server), so
 * the input budget of Agent mode can be tried without the shared server.
 * Lot P1 adds the scenario `table` (an answer with a Markdown table and two fenced code blocks,
 * in pieces of seven characters) and the mode `newer-server` (like `ok`, plus what server D-101
 * adds to the model list: `features.stop_at_every_stage` true and each model's
 * `max_context_window`: 131072 for `cabinet-chat`, its own window for `cabinet-code`, `null` for
 * `cabinet-plain`).
 * Lot P2r adds the mode `reasoning-server` (like `newer-server`, plus `features.reasoning_round_trip`
 * true, server D-126); the agent scenario `agent-reason` (reasoning chunks before each call and
 * before its closing text, and a check that the request gives the previous step's reasoning back);
 * the scenario `fail` (`[stub:fail:<reason>]`: the error envelope of `provider_error` or
 * `empty_answer` with that `data.reason`, server D-127; `runtime_error` when none); `fail-stream`
 * (the same failure as an error event in the stream, after a reasoning chunk); and
 * `engine-overflow` (`context_too_large` 413 with `data.context_window` alone, the engine's own
 * refusal, server D-128).
 * Lot P2t adds the agent scenario `agent-modes` (a read, then a safe edit of the file read and the
 * creation of `.env`, a risky one; with no edit tool offered, the mode `plan`, a plan after the
 * read).
 * Lot P4a adds the modes `range-server` (a tested range with `coding_range` and reasoning levels,
 * `STUB_RANGE_MODELS`, and `GET /health` naming `STUB_RANGE_DEFAULT`; a `reasoning_effort` a
 * model does not offer is refused `invalid_request` 422, as the contract says), `runtime-down`
 * (the list without the engine's facts, every chat request `provider_unreachable` 503) and
 * `no-models` (an empty list, a server with no chat model). In every mode a request that names a
 * level for a model without levels is refused the same way.
 * Lot P4f adds the modes `queue-server` (the range of `range-server`, plus
 * `features.caller_fairness`, `queue_status` and `phases`, and `GET /ide/v1/status`) and
 * `status-server` (the same without the phases), and four scenarios:
 * `phases` (when the request asks for them: in line second then first, loading, waiting for the
 * model, reading, reasoning, writing, a call being written, then the end with its durations, each
 * for `phaseMs` with a beat every `beatMs`; else `phaseMs` of silence, counted as waiting in the
 * status, then a text);
 * `busy` (every other request, from the first: `server_busy` after `phaseMs` in line, as an event
 * of the stream when phases were asked, else 503; `[stub:busy:full]` refuses at once, the line
 * full);
 * `user-busy` (`user_busy` 429 while a request of `phases` is being answered, else a text);
 * `silent` (every other request, from the first: one phase, then nothing for `silentMs`).
 * Lot P4l adds `licence_required` 402 to `refuse` (no `data`: the general case), the scenario
 * `licence` (`[stub:licence:<reason>]`: the 402 of a server without a usable licence, with that
 * `data.reason` and the date `STUB_LICENCE_VALID_UNTIL`; `ended` when none; `-no-date` after the
 * word leaves the date out; `general` sends no `data`) and the agent scenario `agent-licence`
 * (`STUB_LICENCE_STEPS` reads, each after `loopStepMs`, then the 402 of `ended`).
 * Lot P7i adds the mode `completion-server` (the range of `range-server`, plus
 * `features.completion` and the card `STUB_COMPLETION_MODEL`, `completion: true`) and its route
 * `POST /ide/v1/completions` (contract section 9), absent in every other mode (404). It checks the
 * fields as the server does (`invalid_request` 422), then answers by a marker in the prompt:
 * `[stub:completion-busy]` (`server_busy` 503, `completion_busy`), `[stub:completion-user-busy]`
 * (`user_busy` 429), `[stub:completion-licence]` (402), `[stub:completion-fail]` (500),
 * `[stub:completion-empty]` (an empty text), `[stub:completion-slow]` (the text after
 * `completionMs`, or nothing once the client closed); else `STUB_COMPLETION_TEXT` at once.
 * Lot M4c adds the mode `profiles-server` (`STUB_PROFILE_MODELS`: `coder-large` and
 * `coder-medium`, the names the panel's profiles know, D-143; `GET /health` names
 * `STUB_PROFILE_DEFAULT`), for the human test of the profiles.
 * Lot R8 (D-153) adds the mode `also-first-server` (`STUB_ALSO_FIRST_MODELS`: the range the
 * server's packages 0.3.4 send, its `CODER-EXTENSION.md` 24.1, with `also_first_for_gb`, and
 * `features.desktop_first`; `GET /health` names `memory_gb` when `memoryGb` is set; the list
 * names no `default_model` unless `defaultModel` is set, so that the panel's own start rule shows)
 * and two scenarios of the desktop application first (the server's section 22, not yet in its
 * contract): `desktop-first` (every other request, from the first: `server_busy` 503 at once,
 * `data.reason` `desktop_first`, `retry_after_seconds` `retryAfterSeconds`) and
 * `stopped-for-desktop` (every other request, from the first: a reasoning, a half text
 * `STUB_DESKTOP_HALF_TEXT` and, when the request offers `read_file`, a whole call of it, then,
 * after `phaseMs`, the error event `stopped_for_desktop` and `data: [DONE]`, no `end` event); the
 * request after each is answered with `STUB_LINE_TEXT`.
 */
import * as http from "node:http";
import * as https from "node:https";

export type StubMode =
  | "ok"
  | "version-mismatch"
  | "off"
  | "key-needed"
  | "oversize"
  | "redirect"
  | "small-model"
  | "newer-server"
  | "reasoning-server"
  | "range-server"
  | "runtime-down"
  | "no-models"
  | "queue-server"
  | "status-server"
  | "completion-server"
  | "profiles-server"
  | "also-first-server";

export const STUB_MODES: readonly StubMode[] = [
  "ok",
  "version-mismatch",
  "off",
  "key-needed",
  "oversize",
  "redirect",
  "small-model",
  "newer-server",
  "reasoning-server",
  "range-server",
  "runtime-down",
  "no-models",
  "queue-server",
  "status-server",
  "completion-server",
  "profiles-server",
  "also-first-server",
];

/** Lot P4f: the longest wait in the line `GET /ide/v1/status` names. */
export const STUB_WAIT_SECONDS = 120;
/** Lot P4f: the text the scenarios of the line answer with. */
export const STUB_LINE_TEXT = "Answer from the stub's line.";

export type Scenario =
  | "text"
  | "tool-call"
  | "error"
  | "error-http"
  | "slow"
  | "split"
  | "empty"
  | "long"
  | "cut"
  | "refuse"
  | "markup"
  | "table"
  | "fail"
  | "fail-stream"
  | "engine-overflow"
  | "phases"
  | "busy"
  | "user-busy"
  | "silent"
  | "licence"
  | "desktop-first"
  | "stopped-for-desktop"
  | AgentScenario;

/**
 * The scripted scenarios of the panel's agent loop (Lot P0b). The step is the number of `tool`
 * messages after the last real user message; the marker's argument is a path, which may hold
 * slashes (`[stub:agent-edit:src/notes.txt]`).
 *   `agent-steps`: `list_files`, then `read_file` of the path, then `search_text` of "a", then a
 *     closing text (three tool steps and a final answer);
 *   `agent-edit`: `read_file` of the path, then `propose_edit` of its first non-empty line (that
 *     line followed by " [edited by the stub]"), or the creation of the file when the read failed,
 *     then a closing text;
 *   `agent-loop`: `read_file` of the path at every step, never a final answer, each answer after
 *     `loopStepMs` (for the step limit and a stop in the middle of the loop);
 *   `agent-bad-args`: `read_file` with arguments that are not JSON, then a closing text;
 *   `agent-image` (Lot P2a): `view_image` of the path when the request offers that tool, then a
 *     closing text (a closing text at once when it is not offered);
 *   `agent-navigate` (Lot P2c): `find_files` of `*.py`, `outline` of the path, `find_symbol` of
 *     `add` with its references, `search_text` of the regular expression `ad+\(` in files-only
 *     mode, then a closing text.
 */
export type AgentScenario =
  | "agent-steps"
  | "agent-edit"
  | "agent-loop"
  | "agent-bad-args"
  | "agent-image"
  | "agent-navigate"
  | "agent-reason"
  | "agent-modes"
  | "agent-big-edit"
  | "agent-problems"
  | "agent-commands"
  | "agent-licence"
  | "agent-claims"
  | "agent-verify"
  | "agent-orchestrator";

/**
 * `agent-orchestrator` (Lot M4, D-140): a mission of several requirements, one at a time. In a
 * requirement's step (the system message holds `STUB_FOCUS_PATTERN`) it reads the requirement's
 * first file, adds `STUB_EDIT_SUFFIX` to its first non-empty line (or creates it with
 * `STUB_CREATED_TEXT`), then calls `finish_requirement` with "implemented"; the editor's messages
 * of the mission (the next requirement, a failed check, a nudge, the summary) carry no marker and
 * go on with the scenario of the message that asked for the mission. Outside a requirement's step
 * it closes with `STUB_ORCHESTRATOR_DONE`. Each answer waits `loopStepMs`, time to click Stop.
 */
export const STUB_FOCUS_PATTERN = /This step of the mission: (R[1-9]\d{0,2}) only:/;
export const STUB_ORCHESTRATOR_DONE = "Each requirement was worked in its own step.";
/**
 * Lot M4c (D-143): a mission the orchestrator does not lead (a model of the careful profile).
 * After the Start, with no step of the orchestrator, `agent-orchestrator` works every
 * requirement's first file of the mission state (`  Files: ...`) in one loop: it reads it, then
 * adds `STUB_EDIT_SUFFIX` to its first non-empty line, file after file, then closes.
 */
export const STUB_MISSION_FILES_PATTERN = /^ {2}Files: ([^\s,]+)/gm;

/**
 * `agent-verify` (Lot M3, D-139): a mission of one requirement, "fails before, passes after". Its
 * decomposition names the marker's path and proposes `test_first`. In the panel's test step (the
 * system message holds `STUB_TEST_STEP_LEAD`) it creates `STUB_VERIFY_TEST_FILE` holding
 * `STUB_VERIFY_TEST_TEXT`, then closes; after the editor's next message (a user message that starts
 * with one of `STUB_NEXT_STEP_LEADS`), and in a mission with no test step, it reads the path, then
 * replaces `STUB_VERIFY_OLD` by `STUB_VERIFY_NEW`, then closes with `STUB_VERIFY_DONE`.
 */
export const STUB_TEST_STEP_LEAD = "This step of the mission: write the automated tests only";
/** The stub imports nothing from `src/`: a test checks these start `verify.implementationText`. */
export const STUB_NEXT_STEP_LEADS = [
  "The editor ran the tests (",
  "The editor could not show",
  "No test file was written",
] as const;
export const STUB_VERIFY_TEST_FILE = "test/total.test.js";
export const STUB_VERIFY_TEST_TEXT = [
  'const test = require("node:test");',
  'const assert = require("node:assert/strict");',
  'const { total } = require("../src/total.js");',
  "",
  'test("total adds the numbers of its list", () => {',
  "  assert.equal(total([1, 2, 3]), 6);",
  "});",
  "",
].join("\n");
export const STUB_VERIFY_OLD = "  return 0;";
export const STUB_VERIFY_NEW = "  return list.reduce((sum, value) => sum + value, 0);";
export const STUB_VERIFY_DONE = "total now adds the numbers of its list.";
export const STUB_TESTS_WRITTEN = "The test of total is written.";
/** `agent-verify` with no tool offered (a folder the editor does not trust): a plain answer. */
export const STUB_VERIFY_NO_TOOLS = "I was not offered a tool to read or change files.";

/**
 * `agent-claims` (Lot M1, D-137): `read_file` of the path, a `propose_edit` of its first line (as
 * `agent-edit`), then `STUB_CLAIM_TEXT`, which says the tests pass though none ran. When the panel
 * sends the answer back (a user message that starts with `STUB_CORRECTION_LEAD`), the scenario
 * goes on there: `run_command` of `npm test` when the request offers it, then a text that tells
 * the run's end truly (`STUB_CHECKED_TEXT` after exit code 0, else `STUB_NOT_PASSED_TEXT`).
 */
export const STUB_CLAIM_TEXT = "I changed the first line of the file. All tests pass.";
export const STUB_CHECKED_TEXT = "I ran npm test after the change: the tests pass.";
export const STUB_NOT_PASSED_TEXT =
  "I ran npm test after the change: the tests did not pass, its result is above.";
/** The stub imports nothing from `src/`: a test checks this starts `claims.correctionText`. */
export const STUB_CORRECTION_LEAD = "[The editor checked your answer against what was really done:";

/**
 * `agent-commands` (Lot P5b, D-073): the model's calls are the lines of the user's message, one per
 * step: `$ npm test` calls `run_command`, `< src/a.js` calls `read_file`, and
 * `~ src/a.js | old text | new text` calls `propose_edit`. It closes with the first line of the
 * last result (`STUB_READ_LEAD`), so that the answer shows what the model was told. A request that
 * offers no `run_command` closes at a `$` line with `STUB_NO_COMMAND_TEXT`.
 */
export const STUB_READ_LEAD = "The last result I read starts with:";
export const STUB_NO_COMMAND_TEXT = "I was not offered a tool to run commands.";

function commandScript(text: string): { name: string; args: string }[] {
  const calls: { name: string; args: string }[] = [];
  for (const line of text.split("\n")) {
    const rest = line.slice(2).trim();
    if (line.startsWith("$ ")) {
      calls.push({ name: "run_command", args: JSON.stringify({ command: rest }) });
    } else if (line.startsWith("< ")) {
      calls.push({ name: "read_file", args: JSON.stringify({ path: rest }) });
    } else if (line.startsWith("~ ")) {
      // Lot P5c: `\n` written in a text is a line end, so that one call changes several places.
      const [path = "", old_text = "", new_text = ""] = rest
        .split(" | ")
        .map((part) => part.replaceAll("\\n", "\n"));
      calls.push({ name: "propose_edit", args: JSON.stringify({ path, old_text, new_text }) });
    }
  }
  return calls;
}

/**
 * `agent-problems` (Lot P4c, D-067): `read_file` of the path; then a `propose_edit` that adds
 * `STUB_PROBLEM_LINE` (a type error in TypeScript) after its first non-empty line; then, when the
 * edit's result reports the editor's problems (`PROBLEMS_AFTER_EDIT_LEAD`), a `propose_edit` that
 * replaces that line by `STUB_FIXED_LINE`; then `list_problems` of the path when the request offers
 * it; then a closing text. An edit whose result reports nothing closes at once with
 * `STUB_NO_PROBLEM_TEXT`.
 */
export const STUB_PROBLEM_LINE = 'const stubProblem: number = "not a number";';
export const STUB_FIXED_LINE = "const stubProblem: number = 0;";
export const STUB_NO_PROBLEM_TEXT = "The edit's result reported no problem, so nothing was fixed.";
/** The stub imports nothing from `src/`: a test checks this equals `problems.PROBLEMS_AFTER_EDIT_LEAD`. */
export const PROBLEMS_AFTER_EDIT_LEAD = "After this edit the editor reports in";

/**
 * `agent-big-edit` (Lot P2w, D-056): the failure of 2 December 2026. `read_file` of the path, then
 * twice a `propose_edit` whose `old_text` and `new_text` hold `STUB_BIG_EDIT_CHARS` characters
 * each (a whole file the model wrote, not in the file), then `read_file` of the path again from
 * its first line, then a closing text. Its requests meet the server's guard: one whose
 * characters / 2 exceed `STUB_GUARD_WINDOW` is refused `context_too_large` 413 with the guard's
 * numbers, as the real server refuses it.
 */
export const STUB_BIG_EDIT_CHARS = 20_000;
export const STUB_GUARD_WINDOW = 32768;

/** A text of `chars` characters the scenario `agent-big-edit` writes as a whole file. */
export function stubWholeFile(chars: number, tag: string): string {
  const line = `const ${tag} = "a whole file the stub wrote";\n`;
  return line.repeat(Math.ceil(chars / line.length)).slice(0, chars);
}

/**
 * `agent-modes` (Lot P2t): `read_file` of the path; then, when the request offers `propose_edit`,
 * an edit of its first non-empty line (as `agent-edit`) and the creation of `.env` holding
 * `STUB_SECRET_TEXT` (a risky edit, which waits for the user in every mode), then a closing text;
 * when it does not (the mode `plan`), the closing text `STUB_PLAN_TEXT` after the read.
 */
export const STUB_SECRET_FILE = ".env";
export const STUB_SECRET_TEXT = "STUB_SETTING=1\n";
export const STUB_PLAN_TEXT = "1. Change the first line of the file.\n2. Add a settings file.";

/**
 * `agent-reason` (Lot P2r): two `read_file` calls of the path, then a closing text; each answer
 * starts with two reasoning chunks (`stubReasoning`). From the second step on, the stub reads the
 * last assistant message: when its `reasoning` is not the previous step's, it closes at once with
 * `STUB_REASONING_MISSING`, as a model that lost its thread.
 */
export const AGENT_SCENARIOS: readonly AgentScenario[] = [
  "agent-steps",
  "agent-edit",
  "agent-loop",
  "agent-bad-args",
  "agent-image",
  "agent-navigate",
  "agent-reason",
  "agent-modes",
  "agent-big-edit",
  "agent-problems",
  "agent-commands",
  "agent-licence",
  "agent-claims",
  "agent-verify",
  "agent-orchestrator",
];

/**
 * Lot P4l: the end date the scenarios `licence` and `agent-licence` give a licence (1 December
 * 2026 at noon UTC), and the steps `agent-licence` reads before the server refuses (with
 * `npm run stub`, 45 seconds: time enough for a person to queue a message meanwhile).
 */
export const STUB_LICENCE_VALID_UNTIL = 1_796_126_400;
export const STUB_LICENCE_STEPS = 8;

/**
 * Lot P4l: the `data` of a `licence_required` refusal for the marker's word: the word as the
 * reason (`ended` when none); a date with every reason, as a server holding a verified licence
 * sends it, unless the word ends with `-no-date`; `general` sends no `data` at all.
 */
export function stubLicenceData(word: string | undefined): Record<string, unknown> | undefined {
  if (word === "general") {
    return undefined;
  }
  const undated = word?.endsWith("-no-date") === true;
  const reason = (undated ? word.slice(0, -"-no-date".length) : word) ?? "ended";
  return undated ? { reason } : { reason, valid_until: STUB_LICENCE_VALID_UNTIL };
}

/**
 * The image limits the stub applies like the server (Lot P2a), at the contract's defaults:
 * `IDE_MAX_IMAGES_PER_REQUEST` and `IDE_MAX_IMAGE_BYTES` (decoded), refused `payload_too_large`
 * 413; an image part that is not a `data:` URL of one of the four types with valid base64 is
 * `invalid_request` 422.
 */
export const STUB_MAX_IMAGES = 8;
export const STUB_MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const STUB_IMAGE_URL = /^data:image\/(png|jpeg|webp|gif);base64,([A-Za-z0-9+/]*={0,2})$/;

/** The text `agent-edit` appends to the line it changes. */
export const STUB_EDIT_SUFFIX = " [edited by the stub]";
/** The text `agent-edit` writes in a file it creates. */
export const STUB_CREATED_TEXT = "Created by the stub.\n";

export const SCENARIOS: readonly Scenario[] = [
  "text",
  "tool-call",
  "error",
  "error-http",
  "slow",
  "split",
  "empty",
  "long",
  "cut",
  "refuse",
  "markup",
  "table",
  "fail",
  "fail-stream",
  "engine-overflow",
  "phases",
  "busy",
  "user-busy",
  "silent",
  "licence",
  "desktop-first",
  "stopped-for-desktop",
  ...AGENT_SCENARIOS,
];

/** Lot R8: the half text `stopped-for-desktop` writes before the desktop application stops it. */
export const STUB_DESKTOP_HALF_TEXT = "Half an answer the desktop application stopped.";
/** Lot R8: the half reasoning `stopped-for-desktop` writes first. */
export const STUB_DESKTOP_HALF_REASONING = "Half a thought the desktop application stopped.";

/** Lot P2r: the reasoning the scenario `agent-reason` writes before step `step` (from 0). */
export function stubReasoning(step: number): string {
  return `Reasoning of step ${step}: the next file is worth reading.`;
}

/** Lot P2r: the closing text of `agent-reason` when a step's reasoning did not come back. */
export const STUB_REASONING_MISSING = "My earlier reasoning did not come back.";

/** Lot P2r: the window the scenario `engine-overflow` names, as the engine's own refusal. */
export const STUB_ENGINE_WINDOW = 32768;

/**
 * The status of each contract error code, as `docs/IDE-CONTRACT.md` section 3 lists it, for the
 * scenario `refuse` (`[stub:refuse:<code>]`). `provider_error` is its 504, a runtime timeout.
 */
export const REFUSAL_STATUS: Readonly<Record<string, number>> = {
  invalid_request: 422,
  model_alias_not_allowed: 400,
  model_not_permitted: 400,
  context_too_large: 413,
  payload_too_large: 413,
  provider_capability_unsupported: 400,
  provider_unreachable: 503,
  provider_error: 504,
  empty_answer: 502,
  server_busy: 503,
  user_busy: 429,
  rate_limited: 429,
  unauthorized: 401,
  licence_required: 402,
};

/** What the stub tells `onChat` about one chat request: names of its own scenarios and counts. */
export interface ChatEvent {
  /** The chat request's number since the process started (1, 2, ...). */
  id: number;
  phase: "start" | "end";
  scenario: Scenario;
  /** The refused code of the scenario `refuse`. */
  code: string | undefined;
  model: string | undefined;
  tools: number;
  /** On `end`: how long the answer took and whether it was sent to its end. */
  ms?: number;
  complete?: boolean;
  /** Lot P2a: the image parts of the request and their decoded bytes, when there are any. */
  images?: number;
  imageBytes?: number;
  /** Lot P2f: the texts of the first and of the last real user message of the request. */
  firstUserText?: string;
  lastUserText?: string;
  /** Lot P4a: the reasoning level the request named, when it named one. */
  effort?: string;
  /** Lot P4f: the request asked for its phases; it carried the workstation's label. */
  phases?: boolean;
  labelled?: boolean;
}

export interface StubOptions {
  mode?: StubMode;
  /** Lot P4f: how long each phase of the line's scenarios lasts (default 5). */
  phaseMs?: number;
  /** Lot P4f: how often a phase is said again while it lasts (default 5000, the server's). */
  beatMs?: number;
  /** Lot P4f: how long the scenario `silent` says nothing (default 20000). */
  silentMs?: number;
  /** When set, every `/ide/` request needs this exact bearer key. */
  requireKey?: string;
  tls?: { key: string; cert: string };
  /** Delay before the headers of the `slow` scenario. */
  slowFirstByteMs?: number;
  /** Pause between two chunks of the `long` scenario (default 250) and how many it sends (240). */
  longChunkMs?: number;
  longChunks?: number;
  /** Delay before each answer of the `agent-loop` scenario (default 1000). */
  loopStepMs?: number;
  /** Told when a chat request starts and when its answer ends (used by `npm run stub`). */
  onChat?: (event: ChatEvent) => void;
  /**
   * Lot P2a: the longest chat request body read (default 1 000 000 bytes, the rest dropped);
   * `npm run stub` raises it to the contract's body ceiling so that real pictures arrive whole.
   */
  maxBodyBytes?: number;
  /**
   * Lot P3: the catalogue of roles served at `GET /ide/v1/agents` (its body, or a function called
   * at each request, for a catalogue that changes between two reads). When set, the model list
   * says `features.agents: true`; when absent the route answers `404`, as a server before Lot 16.
   */
  agents?: unknown | (() => unknown);
  /** Lot P7i: how long `[stub:completion-slow]` waits before its answer (default 2000). */
  completionMs?: number;
  /**
   * Lot P7l (D-119): the memory `GET /health` names in `recommended_reason.memory_gb` (mode
   * `range-server` only); absent by default, as `recommended_reason` is `null` on a server that
   * cannot read its memory.
   */
  memoryGb?: number;
  /**
   * Lot P7m (server D-171): the `default_model` the model list names (the editor's default);
   * absent by default, as from a server older than its lot 73.
   */
  defaultModel?: string;
  /**
   * Lot R8 (D-153): the `retry_after_seconds` of the scenarios `desktop-first` and
   * `stopped-for-desktop` (default 5, the server's proposal); `null` leaves the field out.
   */
  retryAfterSeconds?: number | null;
}

/** Lot P7i: the model of completion of mode `completion-server`, the server's own card's shape. */
export const STUB_COMPLETION_MODEL = {
  id: "coder-complete",
  object: "model",
  owned_by: "assistant-cabinet",
  context_window: 4096,
  max_output_tokens: 2048,
  max_context_window: 4096,
  capabilities: { tools: false, vision: false },
  coding_range: null,
  completion: true,
};

/** Lot P7i: the answer of the route of completion. */
export const STUB_COMPLETION_TEXT = "return a + b";

/** Lot P3: the stub's catalogue of roles (a reviewer with no edit tool, a writer with a model). */
export const STUB_AGENTS = {
  object: "list",
  ide_api: 1,
  data: [
    {
      id: "reviewer",
      name: "Reviewer",
      description: "Reviews the code and reports problems without editing files",
      model: null,
      tools: ["read", "search"],
      instructions:
        "Review what the user names. Do not edit files. List each problem with its file.",
      user_invocable: true,
    },
    {
      id: "writer",
      name: "Writer",
      description: "Writes code with every tool, on the larger model",
      model: "cabinet-code",
      tools: [],
      instructions: "Write small, tested changes.",
    },
    {
      id: "hidden-helper",
      name: "Hidden helper",
      description: "Not offered to the user",
      model: null,
      tools: ["read"],
      instructions: "",
      user_invocable: false,
    },
  ],
};

/** Lot P3: a catalogue whose entries all break a rule of contract section 4. */
export const STUB_AGENTS_MALFORMED = {
  object: "list",
  ide_api: 1,
  data: [
    { id: "Bad Id", name: "x", description: "x", instructions: "" },
    { id: "no-name", description: "x", instructions: "" },
    { id: "long", name: "x".repeat(81), description: "x", instructions: "" },
    { id: "tools", name: "x", description: "x", tools: "read", instructions: "" },
    "not an object",
  ],
};

/** The contract's default `IDE_MAX_REQUEST_BODY_BYTES` (32 MiB), for `npm run stub`. */
export const STUB_IDE_MAX_BODY_BYTES = 33_554_432;

export interface RecordedRequest {
  method: string;
  path: string;
  authorization: string | undefined;
  /** Lot P4f: the workstation's label, when the request carried one. */
  actor?: string;
}

/** Lot P4f: what the stub counts of its own line, one for each stub. */
interface StubLine {
  running: number;
  waiting: number;
  busy: number;
  silent: number;
  /** Lot R8: the requests of the two scenarios of the desktop application first. */
  desktop: number;
}

export interface Stub {
  url: string;
  port: number;
  requests: RecordedRequest[];
  /** Connections accepted so far (a reused keep-alive connection counts once). */
  connections: number;
  /** Responses whose connection closed before the answer was complete. */
  aborted: number;
  close(): Promise<void>;
}

export const STUB_MODELS = [
  {
    id: "cabinet-chat",
    object: "model",
    created: 1761500000,
    owned_by: "assistant-cabinet",
    context_window: 32768,
    max_output_tokens: 8192,
    capabilities: { tools: true, vision: false },
  },
  {
    id: "cabinet-code",
    object: "model",
    created: 1761500000,
    owned_by: "assistant-cabinet",
    context_window: 131072,
    max_output_tokens: 16384,
    capabilities: { tools: true, vision: true },
  },
  {
    id: "cabinet-plain",
    object: "model",
    created: 1761500000,
    owned_by: "assistant-cabinet",
    context_window: 8192,
    max_output_tokens: 2048,
    capabilities: { tools: false, vision: false },
  },
];

/** Listed only in mode `small-model`. */
export const STUB_SMALL_MODEL = {
  id: "cabinet-small",
  object: "model",
  created: 1761500000,
  owned_by: "assistant-cabinet",
  context_window: 32768,
  max_output_tokens: 16384,
  capabilities: { tools: true, vision: false },
};

/**
 * Lot P4a: the list of mode `range-server`, in the server's order (sorted by alias): a tested range
 * of three (an 8 GB first choice, a 16 GB first and second choice, one of them a qualified
 * `cabinet-*` alias), a `cabinet-*` alias without the mark (an older server that still listed it:
 * the panel hides it), and a model outside the range without reasoning levels. Every model calls
 * tools.
 */
function rangeModel(
  id: string,
  codingRange: { profile_gb: number; rank: number; also_first_for_gb?: number[] } | null,
  reasoning?: { levels: string[]; default: string; measured: boolean },
) {
  return {
    id,
    object: "model",
    created: 1761500000,
    owned_by: "assistant-cabinet",
    context_window: 32768,
    max_output_tokens: 8192,
    max_context_window: 131072,
    capabilities: { tools: true, vision: false },
    coding_range: codingRange,
    ...(reasoning === undefined ? {} : { reasoning }),
  };
}

export const STUB_RANGE_MODELS = [
  rangeModel("cabinet-hidden", null, { levels: ["off", "on"], default: "on", measured: false }),
  rangeModel(
    "cabinet-tested",
    { profile_gb: 16, rank: 2 },
    { levels: ["off", "on"], default: "on", measured: true },
  ),
  rangeModel(
    "coder-mid",
    { profile_gb: 16, rank: 1 },
    { levels: ["low", "medium", "high"], default: "low", measured: true },
  ),
  rangeModel(
    "coder-small",
    { profile_gb: 8, rank: 1 },
    { levels: ["off", "on"], default: "on", measured: true },
  ),
  rangeModel("other-model", null),
];

/** Lot M4c (D-143): the list of mode `profiles-server`, one model of each measured profile. */
export const STUB_PROFILE_MODELS = [
  rangeModel(
    "coder-large",
    { profile_gb: 32, rank: 1 },
    { levels: ["low", "medium", "high"], default: "low", measured: true },
  ),
  rangeModel(
    "coder-medium",
    { profile_gb: 16, rank: 1 },
    { levels: ["low", "medium", "high"], default: "low", measured: true },
  ),
];

/**
 * Lot R8 (D-153): the list of mode `also-first-server`, the range the server's packages 0.3.4
 * send (its `CODER-EXTENSION.md` 24.1 and its contract, section 2), in the server's order (by
 * alias); `coder-xl`'s levels as its 24.2 measured them.
 */
export const STUB_ALSO_FIRST_MODELS = [
  rangeModel(
    "coder-compact",
    { profile_gb: 8, rank: 1, also_first_for_gb: [16] },
    { levels: ["off", "on"], default: "on", measured: true },
  ),
  rangeModel(
    "coder-large",
    { profile_gb: 32, rank: 1, also_first_for_gb: [] },
    { levels: ["off", "on"], default: "on", measured: true },
  ),
  rangeModel(
    "coder-medium",
    { profile_gb: 16, rank: 2, also_first_for_gb: [] },
    { levels: ["low", "medium", "high"], default: "low", measured: true },
  ),
  rangeModel(
    "coder-mini",
    { profile_gb: 8, rank: 2, also_first_for_gb: [] },
    { levels: ["off", "on"], default: "on", measured: true },
  ),
  rangeModel(
    "coder-xl",
    { profile_gb: 64, rank: 1, also_first_for_gb: [] },
    { levels: ["low", "high"], default: "high", measured: true },
  ),
];

/** Lot R8: the default model `GET /health` names in mode `also-first-server` (the desktop's). */
export const STUB_ALSO_FIRST_HEALTH_DEFAULT = "cabinet-small";

/** Lot M4c: the default model `GET /health` names in mode `profiles-server`. */
export const STUB_PROFILE_DEFAULT = "coder-medium";

/** Lot P4a: the default model `GET /health` names in mode `range-server` (of the range). */
export const STUB_RANGE_DEFAULT = "cabinet-tested";

function envelope(code: string, data: Record<string, unknown> = {}): string {
  return JSON.stringify({ error: { code, message: "stub secret message", data } });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sendJson(res: http.ServerResponse, status: number, body: string): void {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(body);
}

function chunk(delta: unknown, finish: string | null = null): string {
  const body = {
    id: "chatcmpl-stub",
    object: "chat.completion.chunk",
    model: "cabinet-code",
    choices: [{ index: 0, delta, finish_reason: finish }],
  };
  return `data: ${JSON.stringify(body)}\n\n`;
}

const TEXT_STREAM = [
  chunk({ role: "assistant", content: "" }),
  chunk({ content: "Hello " }),
  chunk({ content: "from the stub, caf\u00e9." }),
  chunk({}, "stop"),
  "data: [DONE]\n\n",
];

const TEXT_COMPLETION_CHARS = 26;
const CLOSING_TEXT = "Closing answer from the stub.";

/** The answer of the scenario `markup`, sent in pieces that cut through its markers. */
export const MARKUP_TEXT = [
  "# Stub heading",
  "",
  "Some **bold**, some *italic* and `inline code`.",
  "",
  "- first item",
  "- second item",
  "  - nested item",
  "",
  "1. one",
  "2. two",
  "",
  "```ts",
  "const answer: number = 42;",
  "```",
  "",
  '<script>document.title = "stub-markup"</script>',
  "",
  '<img src="x" onerror="document.title = 1">',
  "",
  "[a link](javascript:void(0))",
  "",
  "```html",
  "<b>not bold</b>",
  "```",
].join("\n");

/** The answer of the scenario `table` (Lot P1): a table, then two code blocks to copy. */
export const TABLE_TEXT = [
  "Three functions:",
  "",
  "| Function | Line | What it does |",
  "| :------- | ---: | :----------: |",
  "| `add` | 1 | returns **a + b** |",
  "| `subtract` | 5 | returns a - b |",
  "| `multiply` | 9 | uses a \\| b as text |",
  "",
  "```python",
  "def add(a, b):",
  "    return a + b",
  "```",
  "",
  "```",
  "copied from the stub",
  "```",
].join("\n");

/** The text of a scenario, streamed in pieces of seven characters that cut through its markers. */
function piecesStream(text: string): string[] {
  const pieces: string[] = [];
  for (let at = 0; at < text.length; at += 7) {
    pieces.push(chunk({ content: text.slice(at, at + 7) }));
  }
  return [
    chunk({ role: "assistant", content: "" }),
    ...pieces,
    chunk({}, "stop"),
    "data: [DONE]\n\n",
  ];
}

function markupStream(): string[] {
  const pieces: string[] = [];
  for (let at = 0; at < MARKUP_TEXT.length; at += 7) {
    pieces.push(chunk({ content: MARKUP_TEXT.slice(at, at + 7) }));
  }
  return [
    chunk({ role: "assistant", content: "" }),
    ...pieces,
    chunk({}, "stop"),
    "data: [DONE]\n\n",
  ];
}

const ERROR_STREAM = [
  chunk({ role: "assistant", content: "" }),
  `data: ${envelope("provider_error")}\n\n`,
  "data: [DONE]\n\n",
];

/** The smallest valid value for each required property of a JSON schema. */
export function minimalArguments(schema: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const parsed = schema as {
    properties?: Record<string, { type?: unknown }>;
    required?: unknown;
  } | null;
  if (typeof parsed !== "object" || parsed === null || !Array.isArray(parsed.required)) {
    return out;
  }
  for (const key of parsed.required) {
    if (typeof key !== "string") {
      continue;
    }
    switch (parsed.properties?.[key]?.type) {
      case "number":
      case "integer":
        out[key] = 1;
        break;
      case "boolean":
        out[key] = false;
        break;
      case "array":
        out[key] = [];
        break;
      case "object":
        out[key] = {};
        break;
      default:
        out[key] = "stub";
    }
  }
  return out;
}

interface ToolChoice {
  name: string;
  args: Record<string, unknown>;
}

/**
 * The tool to call: the one the marker names when the request offers it, else the first of the
 * request's own tools named like `read_file`, else the first.
 */
export function pickTool(
  tools: readonly { name: string; parameters: unknown }[],
  wanted?: string,
): ToolChoice {
  const target =
    tools.find((tool) => wanted !== undefined && tool.name === wanted) ??
    tools.find((tool) => tool.name.includes("read_file")) ??
    tools[0];
  if (target === undefined) {
    return { name: "read_file", args: { path: "a.py" } };
  }
  return { name: target.name, args: minimalArguments(target.parameters) };
}

interface Usage {
  prompt: number;
  completion: number;
}

function usageChunk(usage: Usage): string {
  const body = {
    id: "chatcmpl-stub",
    object: "chat.completion.chunk",
    model: "cabinet-code",
    choices: [],
    usage: {
      prompt_tokens: usage.prompt,
      completion_tokens: usage.completion,
      total_tokens: usage.prompt + usage.completion,
    },
  };
  return `data: ${JSON.stringify(body)}\n\n`;
}

/** Puts the usage chunk before the final `[DONE]` of a stream, when the request asked for it. */
function withUsage(stream: readonly string[], usage: Usage | undefined): string[] {
  if (usage === undefined) {
    return [...stream];
  }
  return [...stream.slice(0, -1), usageChunk(usage), ...stream.slice(-1)];
}

function toolStream(choice: ToolChoice): string[] {
  return [
    chunk({ role: "assistant", content: "" }),
    chunk({
      tool_calls: [
        {
          index: 0,
          id: "call_000000000000000000000001",
          type: "function",
          function: { name: choice.name, arguments: JSON.stringify(choice.args) },
        },
      ],
    }),
    chunk({}, "tool_calls"),
    "data: [DONE]\n\n",
  ];
}

/** One tool call whose arguments are given as text (so they may be malformed on purpose). */
function rawToolStream(name: string, argumentsText: string): string[] {
  return [
    chunk({ role: "assistant", content: "" }),
    chunk({
      tool_calls: [
        {
          index: 0,
          id: "call_000000000000000000000002",
          type: "function",
          function: { name, arguments: argumentsText },
        },
      ],
    }),
    chunk({}, "tool_calls"),
    "data: [DONE]\n\n",
  ];
}

/** The first non-empty line of a `read_file` result (`<number>\t<text>` lines), if any. */
export function firstReadLine(result: string): string | undefined {
  for (const line of result.split("\n")) {
    const match = /^\d+\t(.*)$/.exec(line);
    if (match !== null && (match[1] ?? "").trim() !== "") {
      return match[1];
    }
  }
  return undefined;
}

/** Lot M4c: the call of a mission the orchestrator does not lead (`STUB_MISSION_FILES_PATTERN`). */
function wholeMissionCall(
  request: ChatRequest,
  step: number,
): { name: string; args: string } | undefined {
  const files = [...request.systemText.matchAll(STUB_MISSION_FILES_PATTERN)].map(
    (match) => match[1] ?? "",
  );
  const file = files[Math.floor(step / 2)];
  if (file === undefined || file === "") {
    return undefined;
  }
  if (step % 2 === 0) {
    return { name: "read_file", args: JSON.stringify({ path: file }) };
  }
  const line = firstReadLine(request.lastToolResult);
  return {
    name: "propose_edit",
    args: JSON.stringify(
      line === undefined
        ? { path: file, old_text: "", new_text: STUB_CREATED_TEXT }
        : { path: file, old_text: line, new_text: `${line}${STUB_EDIT_SUFFIX}` },
    ),
  };
}

/** The call an agent scenario makes at this step, or `undefined` for the closing text. */
function agentCall(request: ChatRequest): { name: string; args: string } | undefined {
  const target = request.agentPath ?? "README.md";
  const step = request.toolMessages;
  switch (request.scenario) {
    case "agent-steps":
      return [
        { name: "list_files", args: JSON.stringify({ path: "" }) },
        { name: "read_file", args: JSON.stringify({ path: target }) },
        { name: "search_text", args: JSON.stringify({ query: "a" }) },
      ][step];
    case "agent-edit": {
      if (step === 0) {
        return { name: "read_file", args: JSON.stringify({ path: target }) };
      }
      if (step > 1) {
        return undefined;
      }
      const line = firstReadLine(request.lastToolResult);
      return {
        name: "propose_edit",
        args: JSON.stringify(
          line === undefined
            ? { path: target, old_text: "", new_text: STUB_CREATED_TEXT }
            : { path: target, old_text: line, new_text: `${line}${STUB_EDIT_SUFFIX}` },
        ),
      };
    }
    case "agent-big-edit": {
      if (step === 0) {
        return { name: "read_file", args: JSON.stringify({ path: target }) };
      }
      if (step === 1 || step === 2) {
        return {
          name: "propose_edit",
          args: JSON.stringify({
            path: target,
            old_text: stubWholeFile(STUB_BIG_EDIT_CHARS, `old${step}`),
            new_text: stubWholeFile(STUB_BIG_EDIT_CHARS, `new${step}`),
          }),
        };
      }
      if (step > 3) {
        return undefined;
      }
      return { name: "read_file", args: JSON.stringify({ path: target, start_line: 1 }) };
    }
    case "agent-modes": {
      if (step === 0) {
        return { name: "read_file", args: JSON.stringify({ path: target }) };
      }
      if (!request.tools.some((tool) => tool.name === "propose_edit")) {
        return undefined;
      }
      if (step === 1) {
        const line = firstReadLine(request.lastToolResult) ?? "";
        return {
          name: "propose_edit",
          args: JSON.stringify({
            path: target,
            old_text: line,
            new_text: `${line}${STUB_EDIT_SUFFIX}`,
          }),
        };
      }
      return step === 2
        ? {
            name: "propose_edit",
            args: JSON.stringify({
              path: STUB_SECRET_FILE,
              old_text: "",
              new_text: STUB_SECRET_TEXT,
            }),
          }
        : undefined;
    }
    case "agent-problems": {
      if (step === 0) {
        return { name: "read_file", args: JSON.stringify({ path: target }) };
      }
      if (step === 1) {
        const line = firstReadLine(request.lastToolResult) ?? "";
        return {
          name: "propose_edit",
          args: JSON.stringify({
            path: target,
            old_text: line,
            new_text: `${line}\n${STUB_PROBLEM_LINE}`,
          }),
        };
      }
      if (step === 2) {
        return request.lastToolResult.includes(PROBLEMS_AFTER_EDIT_LEAD)
          ? {
              name: "propose_edit",
              args: JSON.stringify({
                path: target,
                old_text: STUB_PROBLEM_LINE,
                new_text: STUB_FIXED_LINE,
              }),
            }
          : undefined;
      }
      return step === 3 && request.tools.some((tool) => tool.name === "list_problems")
        ? { name: "list_problems", args: JSON.stringify({ path: target }) }
        : undefined;
    }
    case "agent-claims": {
      if (request.lastUserText.startsWith(STUB_CORRECTION_LEAD)) {
        return step === 0 && request.tools.some((tool) => tool.name === "run_command")
          ? { name: "run_command", args: JSON.stringify({ command: "npm test" }) }
          : undefined;
      }
      if (step === 0) {
        return { name: "read_file", args: JSON.stringify({ path: target }) };
      }
      const line = firstReadLine(request.lastToolResult);
      return step === 1 &&
        line !== undefined &&
        request.tools.some((tool) => tool.name === "propose_edit")
        ? {
            name: "propose_edit",
            args: JSON.stringify({
              path: target,
              old_text: line,
              new_text: `${line}${STUB_EDIT_SUFFIX}`,
            }),
          }
        : undefined;
    }
    case "agent-verify": {
      if (request.systemText.includes(STUB_TEST_STEP_LEAD)) {
        return step === 0
          ? {
              name: "propose_edit",
              args: JSON.stringify({
                path: STUB_VERIFY_TEST_FILE,
                old_text: "",
                new_text: STUB_VERIFY_TEST_TEXT,
              }),
            }
          : undefined;
      }
      if (!request.tools.some((tool) => tool.name === "read_file")) {
        return undefined;
      }
      if (step === 0) {
        return { name: "read_file", args: JSON.stringify({ path: target }) };
      }
      return step === 1 && request.lastToolResult.includes(STUB_VERIFY_OLD.trim())
        ? {
            name: "propose_edit",
            args: JSON.stringify({
              path: target,
              old_text: STUB_VERIFY_OLD,
              new_text: STUB_VERIFY_NEW,
            }),
          }
        : undefined;
    }
    case "agent-orchestrator": {
      const focus = STUB_FOCUS_PATTERN.exec(request.systemText)?.[1];
      if (focus === undefined && request.lastUserText.includes(STUB_MISSION_START_LEAD)) {
        return wholeMissionCall(request, step);
      }
      if (
        focus === undefined ||
        !request.tools.some((tool) => tool.name === "finish_requirement")
      ) {
        return undefined;
      }
      const file = /Its files: (\S+?)[.,](?:\s|$)/.exec(request.systemText)?.[1];
      const finish = {
        name: "finish_requirement",
        args: JSON.stringify({ requirement: focus, state: "implemented", note: "" }),
      };
      if (file === undefined) {
        return step === 0 ? finish : undefined;
      }
      if (step === 0) {
        return { name: "read_file", args: JSON.stringify({ path: file }) };
      }
      if (step === 1) {
        const line = firstReadLine(request.lastToolResult);
        return {
          name: "propose_edit",
          args: JSON.stringify(
            line === undefined
              ? { path: file, old_text: "", new_text: STUB_CREATED_TEXT }
              : { path: file, old_text: line, new_text: `${line}${STUB_EDIT_SUFFIX}` },
          ),
        };
      }
      return step === 2 ? finish : undefined;
    }
    case "agent-commands": {
      const call = commandScript(request.lastUserText)[step];
      return call?.name === "run_command" &&
        !request.tools.some((tool) => tool.name === "run_command")
        ? undefined
        : call;
    }
    case "agent-loop":
      return { name: "read_file", args: JSON.stringify({ path: target }) };
    case "agent-licence":
      return { name: "read_file", args: JSON.stringify({ path: target, start_line: step + 1 }) };
    case "agent-reason":
      return step < 2 && (step === 0 || request.lastReasoning === stubReasoning(step - 1))
        ? { name: "read_file", args: JSON.stringify({ path: target, start_line: step + 1 }) }
        : undefined;
    case "agent-bad-args":
      return step === 0 ? { name: "read_file", args: "{not json" } : undefined;
    case "agent-image":
      return step === 0 && request.tools.some((tool) => tool.name === "view_image")
        ? { name: "view_image", args: JSON.stringify({ path: target }) }
        : undefined;
    case "agent-navigate":
      return [
        { name: "find_files", args: JSON.stringify({ pattern: "*.py" }) },
        { name: "outline", args: JSON.stringify({ path: target }) },
        { name: "find_symbol", args: JSON.stringify({ name: "add", references: true }) },
        {
          name: "search_text",
          args: JSON.stringify({ query: "ad+\\(", regex: true, files_only: true }),
        },
      ][step];
    default:
      return undefined;
  }
}

/**
 * Lot M2 (D-138): the stub's own lead of the panel's decomposition request (the stub imports
 * nothing from `src/`: a test checks it starts `ledger.DECOMPOSITION_LEAD`).
 */
export const STUB_DECOMPOSITION_LEAD = "You turn a user's request to a coding agent into a list";
/** The start of the mission's Start message (a test checks it starts `ledger.MISSION_START_TEXT`). */
export const STUB_MISSION_START_LEAD = "I approve these requirements.";
/** A request with this marker gets an answer that is not JSON, every time (the fallback). */
export const STUB_MISSION_UNREADABLE = "[stub:mission-unreadable]";

/**
 * Lot M2: the stub's decomposition: one `must` requirement for each numbered sentence that does
 * not end with a question mark (a question asks for no work), its text the sentence, no file, no
 * dependency; `{"requirements": []}` when every sentence is a question.
 */
export function decompositionAnswer(userText: string): string {
  if (userText.includes(STUB_MISSION_UNREADABLE)) {
    return "Here are the requirements: first, the change; then the tests.";
  }
  const numbered = userText.split("Its sentences, numbered:")[1] ?? "";
  const requirements = numbered
    .split("\n")
    .map((line) => /^(\d+)\. (.*)$/.exec(line.trim()))
    .filter((found): found is RegExpExecArray => found !== null)
    .filter((found) => !(found[2] ?? "").trim().endsWith("?"))
    .map((found) => {
      const sentence = found[2] ?? "";
      // The path an agent scenario's marker names is the file the requirement expects.
      const named = /\[stub:agent-[a-z-]+:([^\]\s]{1,200})\]/.exec(sentence)?.[1];
      // Lot M3: `agent-verify` proposes "fails before, passes after".
      const testFirst = sentence.includes("[stub:agent-verify");
      return {
        text:
          sentence
            .replace(/\[stub:[^\]]*\]/g, "")
            .trim()
            .slice(0, 200) || "The change",
        priority: "must",
        depends_on: [],
        acceptance: ["The change is made."],
        files: named === undefined ? [] : [named],
        sentences: [Number(found[1])],
        ...(testFirst ? { test_first: true } : {}),
      };
    });
  return JSON.stringify({ requirements });
}

function closingStream(text: string = CLOSING_TEXT): string[] {
  return [
    chunk({ role: "assistant", content: "" }),
    chunk({ content: text }),
    chunk({}, "stop"),
    "data: [DONE]\n\n",
  ];
}

function sse(res: http.ServerResponse): void {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-store",
  });
}

/** The longest chat request body the stub reads by default; the rest is dropped. */
const DEFAULT_MAX_BODY_BYTES = 1_000_000;

async function readBody(
  req: http.IncomingMessage,
  maxBytes: number = DEFAULT_MAX_BODY_BYTES,
): Promise<string> {
  const parts: Buffer[] = [];
  let total = 0;
  for await (const part of req) {
    const buffer = part as Buffer;
    total += buffer.length;
    if (total > maxBytes) {
      break;
    }
    parts.push(buffer);
  }
  return Buffer.concat(parts).toString("utf8");
}

function completion(tool: ToolChoice | undefined, text: string): string {
  const message =
    tool === undefined
      ? { role: "assistant", content: text }
      : {
          role: "assistant",
          content: null,
          tool_calls: [
            {
              id: "call_000000000000000000000001",
              type: "function",
              function: { name: tool.name, arguments: JSON.stringify(tool.args) },
            },
          ],
        };
  return JSON.stringify({
    id: "chatcmpl-stub",
    object: "chat.completion",
    model: "cabinet-code",
    choices: [{ index: 0, message, finish_reason: tool === undefined ? "stop" : "tool_calls" }],
    usage: { prompt_tokens: 12, completion_tokens: 5, total_tokens: 17 },
  });
}

interface ChatRequest {
  stream: boolean;
  /** Lot M2: the panel's decomposition request (its system message starts with the lead). */
  decomposition?: boolean;
  scenario: Scenario | undefined;
  model: string | undefined;
  tools: { name: string; parameters: unknown }[];
  includeUsage: boolean;
  hasImage: boolean;
  /** A tool message follows the last real user message: the model is asked to close. */
  closing: boolean;
  /** The tool a marker such as `[stub:tool-call:create_file]` asks for. */
  wantedTool: string | undefined;
  promptChars: number;
  /** The `tool` messages after the last real user message: the step of an agent scenario. */
  toolMessages: number;
  /** The text of the last `tool` message. */
  lastToolResult: string;
  /** The path an agent scenario's marker names. */
  agentPath: string | undefined;
  /** Lot P2a: the image parts, their decoded bytes, the largest one, and a malformed one. */
  images: number;
  imageBytes: number;
  largestImage: number;
  badImage: boolean;
  /** Lot P2r: the `reasoning` of the last assistant message after the last real user message. */
  lastReasoning: string | undefined;
  /** Lot P2f: the text of the last real user message and of the first one (the references' block). */
  lastUserText: string;
  /** Lot M3: the text of the first system message (the mission's step is said there). */
  systemText: string;
  firstUserText: string;
  /** Lot P4a: the request's `reasoning_effort` (an empty string when it is not a string). */
  effort?: string;
  /** Lot P4f: `stream_options.include_phases`. */
  includePhases?: boolean;
}

/** Counts the image parts of one message's content, and notes a malformed one. */
function countImages(request: ChatRequest, parts: unknown[]): void {
  for (const part of parts) {
    const record = asObject(part);
    if (record?.["type"] !== "image_url") {
      continue;
    }
    request.images += 1;
    const url = asObject(record["image_url"])?.["url"];
    const match = typeof url === "string" ? STUB_IMAGE_URL.exec(url) : null;
    const data = match?.[2] ?? "";
    if (match === null || data.length === 0 || data.length % 4 !== 0) {
      request.badImage = true;
      continue;
    }
    const bytes = (data.length / 4) * 3 - (data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0);
    request.imageBytes += bytes;
    request.largestImage = Math.max(request.largestImage, bytes);
  }
}

type Loose = Record<string, unknown>;

function asObject(value: unknown): Loose | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Loose)
    : undefined;
}

function textOf(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }
  if (!Array.isArray(content)) {
    return "";
  }
  return content
    .map((part) => {
      const record = asObject(part);
      return record?.["type"] === "text" && typeof record["text"] === "string"
        ? record["text"]
        : "";
    })
    .join("\n");
}

function parseChatRequest(text: string): ChatRequest {
  const request: ChatRequest = {
    stream: false,
    scenario: undefined,
    model: undefined,
    tools: [],
    includeUsage: false,
    hasImage: false,
    closing: false,
    wantedTool: undefined,
    promptChars: 0,
    toolMessages: 0,
    lastToolResult: "",
    agentPath: undefined,
    images: 0,
    imageBytes: 0,
    largestImage: 0,
    badImage: false,
    lastReasoning: undefined,
    lastUserText: "",
    systemText: "",
    firstUserText: "",
  };
  let body: Loose | undefined;
  try {
    body = asObject(JSON.parse(text));
  } catch {
    // An unreadable body is answered like a plain text request.
  }
  // Lot P4a: the reasoning level the request names, if any.
  const effort = body?.["reasoning_effort"];
  if (effort !== undefined) {
    request.effort = typeof effort === "string" ? effort : "";
  }
  if (body === undefined) {
    return request;
  }
  request.stream = body["stream"] === true;
  request.includeUsage = asObject(body["stream_options"])?.["include_usage"] === true;
  if (asObject(body["stream_options"])?.["include_phases"] === true) {
    request.includePhases = true;
  }
  request.model = typeof body["model"] === "string" ? body["model"] : undefined;
  if (Array.isArray(body["tools"])) {
    for (const item of body["tools"]) {
      const fn = asObject(asObject(item)?.["function"]);
      if (fn !== undefined && typeof fn["name"] === "string") {
        request.tools.push({ name: fn["name"], parameters: fn["parameters"] });
      }
    }
  }
  const messages = (Array.isArray(body["messages"]) ? body["messages"] : []).map(
    (message) => asObject(message) ?? {},
  );
  let lastRealUser = -1;
  messages.forEach((message, index) => {
    // A user message right after a tool message is the editor's carrier of a tool's image (a list
    // of parts); a plain text there is a real message, as the chat panel sends after a stopped loop.
    if (
      message["role"] === "user" &&
      (messages[index - 1]?.["role"] !== "tool" || typeof message["content"] === "string")
    ) {
      lastRealUser = index;
    }
    if (Array.isArray(message["content"])) {
      request.hasImage ||= message["content"].some(
        (part) => asObject(part)?.["type"] === "image_url",
      );
      countImages(request, message["content"]);
    }
    request.promptChars += textOf(message["content"]).length;
    if (Array.isArray(message["tool_calls"])) {
      for (const call of message["tool_calls"]) {
        const args = asObject(asObject(call)?.["function"])?.["arguments"];
        request.promptChars += typeof args === "string" ? args.length : 0;
      }
    }
  });
  request.lastUserText = textOf(messages[lastRealUser]?.["content"]);
  request.systemText = messages[0]?.["role"] === "system" ? textOf(messages[0]["content"]) : "";
  request.firstUserText = textOf(
    messages.find((message) => message["role"] === "user")?.["content"],
  );
  // Lot M2: the decomposition request is answered by its own reply, whatever its markers say.
  if (
    messages[0]?.["role"] === "system" &&
    textOf(messages[0]["content"]).startsWith(STUB_DECOMPOSITION_LEAD)
  ) {
    request.decomposition = true;
    return request;
  }
  request.closing = messages.slice(lastRealUser + 1).some((message) => message["role"] === "tool");
  const named = body["stub_scenario"];
  const marker = /\[stub:([a-z-]+)(?::([A-Za-z0-9_.-]+))?\]/.exec(
    textOf(messages[lastRealUser]?.["content"]),
  );
  request.wantedTool = marker?.[2];
  const chosen = typeof named === "string" ? named : marker?.[1];
  request.scenario = SCENARIOS.find((scenario) => scenario === chosen);
  // The agent scenarios' markers may name a path with slashes, which the marker above refuses.
  const agentMarker = /\[stub:(agent-[a-z-]+)(?::([^\]\s]{1,200}))?\]/.exec(
    textOf(messages[lastRealUser]?.["content"]),
  );
  if (agentMarker !== null && typeof named !== "string") {
    request.scenario = AGENT_SCENARIOS.find((scenario) => scenario === agentMarker[1]);
    request.agentPath = agentMarker[2];
  }
  // Lot M1: the panel's correction step carries no marker; `agent-claims` goes on through it.
  if (
    agentMarker === null &&
    typeof named !== "string" &&
    request.lastUserText.startsWith(STUB_CORRECTION_LEAD)
  ) {
    const earlier = messages
      .slice(0, lastRealUser)
      .filter((message) => message["role"] === "user")
      .map((message) =>
        /\[stub:(agent-claims)(?::([^\]\s]{1,200}))?\]/.exec(textOf(message["content"])),
      )
      .filter((found) => found !== null)
      .pop();
    if (earlier !== undefined) {
      request.scenario = "agent-claims";
      request.agentPath = earlier[2];
    }
  }
  // Lot M2: the message of the mission's Start carries no marker; the scenario of the message that
  // asked for the mission goes on there.
  if (
    agentMarker === null &&
    typeof named !== "string" &&
    // Anywhere in the message: the editor's open file may come before it (the agent's walk).
    // Lot M3: the editor's message after a mission's test step goes on the same way.
    (request.lastUserText.includes(STUB_MISSION_START_LEAD) ||
      STUB_NEXT_STEP_LEADS.some((lead) => request.lastUserText.startsWith(lead)))
  ) {
    const earlier = messages
      .slice(0, lastRealUser)
      .filter((message) => message["role"] === "user")
      .map((message) =>
        /\[stub:(agent-[a-z-]+)(?::([^\]\s]{1,200}))?\]/.exec(textOf(message["content"])),
      )
      .filter((found) => found !== null)
      .pop();
    if (earlier !== undefined) {
      request.scenario = AGENT_SCENARIOS.find((scenario) => scenario === earlier[1]);
      request.agentPath = earlier[2];
    }
  }
  // Lot M4: the editor's messages inside a mission carry no marker; `agent-orchestrator` goes on
  // through them, whatever they say, while a requirement's step or the summary is asked.
  if (
    agentMarker === null &&
    typeof named !== "string" &&
    request.scenario === undefined &&
    messages
      .slice(0, lastRealUser)
      .some(
        (message) =>
          message["role"] === "user" &&
          textOf(message["content"]).includes("[stub:agent-orchestrator"),
      )
  ) {
    request.scenario = "agent-orchestrator";
  }
  const after = messages.slice(lastRealUser + 1).filter((message) => message["role"] === "tool");
  request.toolMessages = after.length;
  request.lastToolResult = textOf(after[after.length - 1]?.["content"]);
  const assistants = messages
    .slice(lastRealUser + 1)
    .filter((message) => message["role"] === "assistant");
  const reasoning = assistants[assistants.length - 1]?.["reasoning"];
  request.lastReasoning = typeof reasoning === "string" ? reasoning : undefined;
  return request;
}

/** Lot P2r: the error envelope's code for a failure kind of the contract. */
function failureCode(reason: string): string {
  return ["no_output", "reasoning_only", "cut_reasoning"].includes(reason)
    ? "empty_answer"
    : "provider_error";
}

/** Lot P2r: an answer of `agent-reason`: its reasoning in two chunks, then a call or a text. */
function reasoningStream(step: number, rest: readonly string[]): string[] {
  const reasoning = stubReasoning(step);
  const half = Math.floor(reasoning.length / 2);
  return [
    chunk({ role: "assistant", content: "" }),
    chunk({ reasoning: reasoning.slice(0, half) }),
    chunk({ reasoning: reasoning.slice(half) }),
    ...rest.slice(1),
  ];
}

/** Lot P4f: one phase object of the contract's stream. */
function phaseEvent(phase: string, more: Record<string, number> = {}): string {
  return `data: ${JSON.stringify({ event: "phase", phase, elapsed_ms: 0, phase_ms: 0, ...more })}\n\n`;
}

/**
 * Lot P4f: a phase that lasts `ms`, said at its start and again at each beat. `false` when the
 * client left.
 */
async function holdPhase(
  res: http.ServerResponse,
  options: StubOptions,
  event: (beat: number) => string,
  ms = options.phaseMs ?? 5,
): Promise<boolean> {
  const every = options.beatMs ?? 5000;
  let left = ms;
  for (let beat = 0; ; beat += 1) {
    if (res.destroyed) {
      return false;
    }
    res.write(event(beat));
    await sleep(Math.min(left, every));
    left -= every;
    if (left <= 0) {
      return !res.destroyed;
    }
  }
}

/** Lot P4f: the end of an answer of the line, with its durations when phases were asked. */
function lineEnd(
  request: ChatRequest,
  usage: Usage | undefined,
  timings: Record<string, number>,
): string {
  const end = request.includePhases
    ? [`data: ${JSON.stringify({ event: "end", reason: "stop", timings })}\n\n`]
    : [];
  return [...end, ...withUsage([chunk({}, "stop"), "data: [DONE]\n\n"], usage)].join("");
}

/** Lot P4f: a short answer of the line: read, written, ended. */
function lineAnswer(
  res: http.ServerResponse,
  request: ChatRequest,
  usage: Usage | undefined,
): void {
  const opening = request.includePhases
    ? [phaseEvent("reading", { model_ahead: 0 }), phaseEvent("writing")]
    : [];
  if (!res.headersSent) {
    sse(res);
  }
  res.write([chunk({ role: "assistant", content: "" }), ...opening].join(""));
  res.write(chunk({ content: STUB_LINE_TEXT }));
  res.end(lineEnd(request, usage, { queued_ms: 0, load_ms: 0, prompt_ms: 400, output_ms: 1200 }));
}

/** Lot P4f: the scenario `phases`: every phase of the contract, one after the other. */
async function phasesScenario(
  res: http.ServerResponse,
  options: StubOptions,
  request: ChatRequest,
  usage: Usage | undefined,
  line: StubLine,
): Promise<void> {
  const ms = options.phaseMs ?? 5;
  if (!request.includePhases) {
    // A server without phases says nothing while the request waits.
    line.waiting += 1;
    await sleep(ms);
    line.waiting -= 1;
    if (!res.destroyed) {
      lineAnswer(res, request, usage);
    }
    return;
  }
  line.running += 1;
  let counted = true;
  const leave = () => {
    if (counted) {
      counted = false;
      line.running -= 1;
    }
  };
  // A client that stops frees its place at once, as the server does.
  res.once("close", leave);
  try {
    sse(res);
    const counts = { running: 1, limit: 1 };
    const still = (word: string, more: Record<string, number>) => () => phaseEvent(word, more);
    const waited =
      (await holdPhase(res, options, still("queued", { ...counts, position: 2, waiting: 2 }))) &&
      (await holdPhase(res, options, still("queued", { ...counts, position: 1, waiting: 1 }))) &&
      (await holdPhase(res, options, still("loading", { model_ahead: 0 }))) &&
      (await holdPhase(res, options, still("reading", { model_ahead: 2 }))) &&
      (await holdPhase(res, options, still("reading", { model_ahead: 0 })));
    if (!waited) {
      return;
    }
    res.write(chunk({ role: "assistant", content: "" }));
    res.write(phaseEvent("reasoning"));
    res.write(chunk({ reasoning: "The stub thinks about it." }));
    if (!(await holdPhase(res, options, still("reasoning", {})))) {
      return;
    }
    res.write(phaseEvent("writing"));
    res.write(chunk({ content: `${STUB_LINE_TEXT} ` }));
    if (!(await holdPhase(res, options, still("writing", {})))) {
      return;
    }
    if (
      !(await holdPhase(res, options, (beat) => phaseEvent("calling", { pieces: 16 + 90 * beat })))
    ) {
      return;
    }
    res.write(phaseEvent("writing"));
    res.write(chunk({ content: "The change is written." }));
  } finally {
    // Before the answer ends: the request that waited for this one must find the line free.
    leave();
  }
  res.end(
    lineEnd(request, usage, {
      queued_ms: 2 * ms,
      load_ms: ms,
      prompt_ms: 2 * ms,
      reasoning_ms: ms,
      output_ms: 3 * ms,
    }),
  );
}

/** Lot P4f: the scenarios of the server's line. */
async function lineScenario(
  res: http.ServerResponse,
  options: StubOptions,
  request: ChatRequest,
  usage: Usage | undefined,
  line: StubLine,
): Promise<void> {
  if (request.scenario === "phases") {
    await phasesScenario(res, options, request, usage, line);
    return;
  }
  if (request.scenario === "user-busy") {
    if (line.running > 0) {
      sendJson(res, 429, envelope("user_busy", { limit: 4 }));
      return;
    }
    lineAnswer(res, request, usage);
    return;
  }
  if (request.scenario === "silent") {
    line.silent += 1;
    if (line.silent % 2 === 1) {
      sse(res);
      if (request.includePhases) {
        res.write(phaseEvent("reading", { model_ahead: 0 }));
      }
      const gone = new Promise<void>((resolve) => res.once("close", () => resolve()));
      let timer: NodeJS.Timeout | undefined;
      const over = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, options.silentMs ?? 20_000);
      });
      await Promise.race([gone, over]);
      clearTimeout(timer);
      res.end();
      return;
    }
    lineAnswer(res, request, usage);
    return;
  }
  // `busy`: every other request is refused, from the first.
  line.busy += 1;
  if (line.busy % 2 === 0) {
    lineAnswer(res, request, usage);
    return;
  }
  const full = request.wantedTool === "full";
  const data = { reason: full ? "queue_full" : "queue_timeout", running: 1, waiting: 0, limit: 1 };
  if (full || !request.includePhases) {
    sendJson(res, 503, envelope("server_busy", data));
    return;
  }
  sse(res);
  const queued = () => phaseEvent("queued", { position: 1, running: 1, waiting: 1, limit: 1 });
  if (await holdPhase(res, options, queued)) {
    res.end(`data: ${envelope("server_busy", data)}\n\ndata: [DONE]\n\n`);
  }
}

/**
 * Lot R8 (D-153): the desktop application first, as the server's `CODER-EXTENSION.md` 22.3
 * proposes it (not yet in its contract). Every other request, from the first, is refused
 * (`desktop-first`: 503 at once) or stopped in its stream after a reasoning, a half text and,
 * when `read_file` is offered, a whole call of it (`stopped-for-desktop`: the error event, then
 * `data: [DONE]`, no `end` event, no `finish_reason`); the request after it is answered.
 */
async function desktopScenario(
  res: http.ServerResponse,
  options: StubOptions,
  request: ChatRequest,
  usage: Usage | undefined,
  line: StubLine,
): Promise<void> {
  line.desktop += 1;
  if (line.desktop % 2 === 0) {
    lineAnswer(res, request, usage);
    return;
  }
  const stopped = request.scenario === "stopped-for-desktop";
  const retry = options.retryAfterSeconds === undefined ? 5 : options.retryAfterSeconds;
  const data = {
    reason: stopped ? "stopped_for_desktop" : "desktop_first",
    running: 0,
    waiting: 0,
    limit: 1,
    ...(retry === null ? {} : { retry_after_seconds: retry }),
  };
  if (!stopped) {
    sendJson(res, 503, envelope("server_busy", data));
    return;
  }
  sse(res);
  const call = request.tools.some((tool) => tool.name === "read_file")
    ? [
        chunk({
          tool_calls: [
            {
              index: 0,
              id: "call_000000000000000000000003",
              type: "function",
              function: { name: "read_file", arguments: JSON.stringify({ path: "README.md" }) },
            },
          ],
        }),
      ]
    : [];
  res.write(
    [
      chunk({ role: "assistant", content: "" }),
      ...(request.includePhases ? [phaseEvent("reasoning")] : []),
      chunk({ reasoning: STUB_DESKTOP_HALF_REASONING }),
      ...(request.includePhases ? [phaseEvent("writing")] : []),
      chunk({ content: STUB_DESKTOP_HALF_TEXT }),
      ...call,
    ].join(""),
  );
  // The half answer stays in view for `phaseMs` (with the beats of its phase when phases were
  // asked, so that the client's silence guard does not fire), then the desktop application stops it.
  if (request.includePhases) {
    if (!(await holdPhase(res, options, () => phaseEvent("writing")))) {
      return;
    }
  } else {
    await sleep(options.phaseMs ?? 5);
  }
  if (res.destroyed) {
    return;
  }
  res.end(`data: ${envelope("server_busy", data)}\n\ndata: [DONE]\n\n`);
}

/** Chat requests seen by this process, for the numbers of `onChat`. */
let chatCount = 0;

function modelLacksVision(model: string | undefined): boolean {
  return STUB_MODELS.find((entry) => entry.id === model)?.capabilities.vision === false;
}

async function chat(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  options: StubOptions,
  line: StubLine,
): Promise<void> {
  const request = parseChatRequest(await readBody(req, options.maxBodyBytes));
  if (options.onChat !== undefined) {
    const notify = options.onChat;
    const started = Date.now();
    chatCount += 1;
    const event: ChatEvent = {
      id: chatCount,
      phase: "start",
      scenario: request.scenario ?? "text",
      code:
        request.scenario === "refuse" || request.scenario === "licence"
          ? request.wantedTool
          : undefined,
      model: request.model,
      tools: request.tools.length,
      ...(request.images === 0 ? {} : { images: request.images, imageBytes: request.imageBytes }),
      firstUserText: request.firstUserText,
      lastUserText: request.lastUserText,
      ...(request.effort === undefined ? {} : { effort: request.effort }),
      ...(request.includePhases === true ? { phases: true } : {}),
      ...(req.headers["x-assistant-cabinet-actor"] === undefined ? {} : { labelled: true }),
    };
    notify(event);
    res.on("close", () =>
      notify({ ...event, phase: "end", ms: Date.now() - started, complete: res.writableFinished }),
    );
  }
  // Lot P4a: an engine that is down cannot answer; a level is checked as the contract says.
  const mode = options.mode ?? "ok";
  if (mode === "runtime-down") {
    sendJson(res, 503, envelope("provider_unreachable"));
    return;
  }
  if (request.effort !== undefined) {
    if (!/^[a-z]+$/.test(request.effort)) {
      sendJson(res, 422, envelope("invalid_request", { fields: ["body.reasoning_effort"] }));
      return;
    }
    const levels =
      mode === "range-server" || mode === "queue-server" || mode === "status-server"
        ? STUB_RANGE_MODELS.find((model) => model.id === request.model)?.reasoning?.levels
        : mode === "also-first-server"
          ? STUB_ALSO_FIRST_MODELS.find((model) => model.id === request.model)?.reasoning?.levels
          : undefined;
    if (levels === undefined || !levels.includes(request.effort)) {
      sendJson(
        res,
        422,
        envelope("invalid_request", { fields: ["body.reasoning_effort"], levels: levels ?? [] }),
      );
      return;
    }
  }
  if (request.hasImage && request.model === STUB_SMALL_MODEL.id) {
    sendJson(res, 400, envelope("provider_capability_unsupported", { capability: "vision" }));
    return;
  }
  if (request.hasImage && modelLacksVision(request.model)) {
    sendJson(res, 400, envelope("provider_capability_unsupported", { capability: "vision" }));
    return;
  }
  if (request.badImage) {
    sendJson(res, 422, envelope("invalid_request", { field: "messages" }));
    return;
  }
  if (request.images > STUB_MAX_IMAGES || request.largestImage > STUB_MAX_IMAGE_BYTES) {
    sendJson(res, 413, envelope("payload_too_large"));
    return;
  }
  const usage = (completionChars: number): Usage | undefined =>
    request.includeUsage
      ? {
          prompt: Math.max(1, Math.ceil(request.promptChars / 4)),
          completion: Math.max(1, Math.ceil(completionChars / 4)),
        }
      : undefined;
  const textStream = (): string => withUsage(TEXT_STREAM, usage(TEXT_COMPLETION_CHARS)).join("");
  if (request.decomposition === true) {
    const answer = decompositionAnswer(request.firstUserText);
    if (request.stream) {
      sse(res);
      res.end(withUsage(closingStream(answer), usage(answer.length)).join(""));
    } else {
      sendJson(res, 200, completion(undefined, answer));
    }
    return;
  }
  switch (request.scenario ?? "text") {
    case "agent-steps":
    case "agent-edit":
    case "agent-loop":
    case "agent-bad-args":
    case "agent-image":
    case "agent-navigate":
    case "agent-modes":
    case "agent-big-edit":
    case "agent-problems":
    case "agent-commands":
    case "agent-licence":
    case "agent-claims":
    case "agent-verify":
    case "agent-orchestrator":
    case "agent-reason": {
      // Lot P2w: the scenario of the big edit meets the server's guard, as on the real server.
      if (request.scenario === "agent-big-edit" && request.promptChars / 2 > STUB_GUARD_WINDOW) {
        sendJson(
          res,
          413,
          envelope("context_too_large", {
            estimated_tokens: Math.ceil(request.promptChars / 2),
            context_window: STUB_GUARD_WINDOW,
          }),
        );
        return;
      }
      if (request.scenario === "agent-reason") {
        const call = agentCall(request);
        const step = request.toolMessages;
        const lost = step > 0 && request.lastReasoning !== stubReasoning(step - 1);
        const rest =
          call !== undefined
            ? rawToolStream(call.name, call.args)
            : [
                chunk({ role: "assistant", content: "" }),
                chunk({ content: lost ? STUB_REASONING_MISSING : CLOSING_TEXT }),
                chunk({}, "stop"),
                "data: [DONE]\n\n",
              ];
        sse(res);
        res.end(withUsage(reasoningStream(step, rest), usage(CLOSING_TEXT.length)).join(""));
        return;
      }
      if (
        request.scenario === "agent-loop" ||
        request.scenario === "agent-licence" ||
        request.scenario === "agent-orchestrator"
      ) {
        await sleep(options.loopStepMs ?? 1000);
        if (res.destroyed) {
          return;
        }
      }
      // Lot P4l: after its reads, `agent-licence` meets a server whose licence ended.
      if (request.scenario === "agent-licence" && request.toolMessages >= STUB_LICENCE_STEPS) {
        sendJson(res, 402, envelope("licence_required", stubLicenceData("ended")));
        return;
      }
      const call = agentCall(request);
      // Lot P2t: `agent-modes` closes with a plan when no edit tool was offered.
      const closing =
        request.scenario === "agent-modes" &&
        !request.tools.some((tool) => tool.name === "propose_edit")
          ? STUB_PLAN_TEXT
          : // Lot P4c: `agent-problems` says so when its edit's result reported nothing.
            request.scenario === "agent-problems" &&
              request.toolMessages === 2 &&
              !request.lastToolResult.includes(PROBLEMS_AFTER_EDIT_LEAD)
            ? STUB_NO_PROBLEM_TEXT
            : // Lot P5b: `agent-commands` repeats what it was told, or that no command was offered.
              request.scenario === "agent-commands"
              ? request.tools.some((tool) => tool.name === "run_command")
                ? `${STUB_READ_LEAD} ${request.lastToolResult.split("\n", 1)[0] ?? ""}`
                : STUB_NO_COMMAND_TEXT
              : // Lot M1: `agent-claims` claims a test run, then tells the run it was sent back to make.
                request.scenario === "agent-claims"
                ? !request.lastUserText.startsWith(STUB_CORRECTION_LEAD)
                  ? STUB_CLAIM_TEXT
                  : request.lastToolResult.includes("exit code 0")
                    ? STUB_CHECKED_TEXT
                    : STUB_NOT_PASSED_TEXT
                : // Lot M3: `agent-verify` says what each step did, and claims no test run.
                  request.scenario === "agent-verify"
                  ? !request.tools.some((tool) => tool.name === "read_file")
                    ? STUB_VERIFY_NO_TOOLS
                    : request.systemText.includes(STUB_TEST_STEP_LEAD)
                      ? STUB_TESTS_WRITTEN
                      : STUB_VERIFY_DONE
                  : // Lot M4: `agent-orchestrator` says each requirement had its own step.
                    request.scenario === "agent-orchestrator"
                    ? STUB_ORCHESTRATOR_DONE
                    : CLOSING_TEXT;
      sse(res);
      res.end(
        call === undefined
          ? withUsage(closingStream(closing), usage(closing.length)).join("")
          : withUsage(rawToolStream(call.name, call.args), usage(call.args.length)).join(""),
      );
      return;
    }
    case "phases":
    case "busy":
    case "user-busy":
    case "silent":
      await lineScenario(res, options, request, usage(STUB_LINE_TEXT.length), line);
      return;
    case "desktop-first":
    case "stopped-for-desktop":
      await desktopScenario(res, options, request, usage(STUB_LINE_TEXT.length), line);
      return;
    case "refuse": {
      const code = request.wantedTool ?? "context_too_large";
      const data =
        code === "context_too_large" ? { estimated_tokens: 50500, context_window: 32768 } : {};
      sendJson(res, REFUSAL_STATUS[code] ?? 400, envelope(code, data));
      return;
    }
    case "licence":
      sendJson(res, 402, envelope("licence_required", stubLicenceData(request.wantedTool)));
      return;
    case "fail": {
      const reason = request.wantedTool ?? "runtime_error";
      sendJson(res, 502, envelope(failureCode(reason), { reason, upstream_status: 500 }));
      return;
    }
    case "fail-stream": {
      const reason = request.wantedTool ?? "runtime_error";
      sse(res);
      res.end(
        [
          chunk({ role: "assistant", content: "" }),
          chunk({ reasoning: "Half a thought" }),
          `data: ${envelope(failureCode(reason), { reason })}\n\n`,
        ].join(""),
      );
      return;
    }
    case "engine-overflow":
      sendJson(res, 413, envelope("context_too_large", { context_window: STUB_ENGINE_WINDOW }));
      return;
    case "error-http":
      sendJson(res, 503, envelope("provider_unreachable"));
      return;
    case "empty":
      sendJson(res, 502, envelope("empty_answer"));
      return;
    case "slow":
      await sleep(options.slowFirstByteMs ?? 1500);
      if (res.destroyed) {
        return;
      }
      sse(res);
      res.end(textStream());
      return;
    case "split": {
      sse(res);
      const bytes = Buffer.from(textStream(), "utf8");
      for (let at = 0; at < bytes.length; at += 3) {
        if (res.destroyed) {
          return;
        }
        res.write(bytes.subarray(at, at + 3));
        await new Promise((resolve) => setImmediate(resolve));
      }
      res.end();
      return;
    }
    case "error":
      sse(res);
      res.end(ERROR_STREAM.join(""));
      return;
    case "markup":
      sse(res);
      res.end(withUsage(markupStream(), usage(MARKUP_TEXT.length)).join(""));
      return;
    case "table":
      sse(res);
      res.end(withUsage(piecesStream(TABLE_TEXT), usage(TABLE_TEXT.length)).join(""));
      return;
    case "long": {
      sse(res);
      res.write(chunk({ role: "assistant", content: "" }));
      for (let index = 0; index < (options.longChunks ?? 240); index += 1) {
        if (res.destroyed) {
          return;
        }
        res.write(chunk({ content: `word${index} ` }));
        await sleep(options.longChunkMs ?? 250);
      }
      res.write(chunk({}, "stop"));
      res.end("data: [DONE]\n\n");
      return;
    }
    case "cut":
      sse(res);
      await new Promise<void>((resolve) =>
        res.write(chunk({ role: "assistant", content: "" }) + chunk({ content: "Partial " }), () =>
          resolve(),
        ),
      );
      res.destroy();
      return;
    case "tool-call": {
      if (request.closing) {
        if (request.stream) {
          sse(res);
          res.end(withUsage(closingStream(), usage(CLOSING_TEXT.length)).join(""));
        } else {
          sendJson(res, 200, completion(undefined, CLOSING_TEXT));
        }
        return;
      }
      const choice = pickTool(request.tools, request.wantedTool);
      if (request.stream) {
        sse(res);
        res.end(withUsage(toolStream(choice), usage(JSON.stringify(choice.args).length)).join(""));
      } else {
        sendJson(res, 200, completion(choice, ""));
      }
      return;
    }
    default:
      if (request.stream) {
        sse(res);
        res.end(textStream());
      } else {
        sendJson(res, 200, completion(undefined, "Hello from the stub."));
      }
  }
}

/** Each model's own maximum in mode `newer-server` (server D-101). */
export const STUB_MAX_CONTEXT_WINDOWS: Readonly<Record<string, number | null>> = {
  "cabinet-chat": 131072,
  "cabinet-code": 131072,
  "cabinet-plain": null,
};

function modelsBody(mode: StubMode, agents = false): string {
  if (agents) {
    // Lot P3: a server with a catalogue of roles says so.
    const body = JSON.parse(modelsBody(mode)) as { features: Record<string, unknown> };
    body.features["agents"] = true;
    return JSON.stringify(body);
  }
  // Lot P7i: a server with a model of completion while typing (contract section 9).
  if (mode === "completion-server") {
    return JSON.stringify({
      object: "list",
      ide_api: 1,
      features: {
        agents: false,
        document_analysis: false,
        image_description: false,
        stop_at_every_stage: true,
        reasoning_round_trip: true,
        caller_fairness: true,
        queue_status: true,
        phases: true,
        completion: true,
      },
      data: [
        ...STUB_RANGE_MODELS.map((model) => ({ ...model, completion: false })),
        STUB_COMPLETION_MODEL,
      ],
    });
  }
  // Lot P4f: a server that shares its line between workstations, with or without the phases.
  if (mode === "queue-server" || mode === "status-server") {
    return JSON.stringify({
      object: "list",
      ide_api: 1,
      features: {
        agents: false,
        document_analysis: false,
        image_description: false,
        stop_at_every_stage: true,
        reasoning_round_trip: true,
        caller_fairness: true,
        queue_status: true,
        ...(mode === "queue-server" ? { phases: true } : {}),
      },
      data: STUB_RANGE_MODELS,
    });
  }
  // Lot P4a: a server that marks its tested range and publishes reasoning levels; one whose engine
  // is down (the list from configuration, without the engine's facts); one with no chat model.
  if (mode === "range-server" || mode === "runtime-down" || mode === "no-models") {
    const down = mode === "runtime-down";
    return JSON.stringify({
      object: "list",
      ide_api: 1,
      features: {
        agents: false,
        document_analysis: false,
        image_description: false,
        stop_at_every_stage: true,
        reasoning_round_trip: true,
      },
      data:
        mode === "no-models"
          ? []
          : down
            ? // As the contract says: every mark is gone, and so is every `cabinet-*` alias.
              STUB_RANGE_MODELS.filter((model) => !model.id.startsWith("cabinet-")).map((model) => {
                const copy: Record<string, unknown> = {
                  ...model,
                  capabilities: { tools: false, vision: false },
                  max_context_window: null,
                  coding_range: null,
                };
                delete copy["reasoning"];
                return copy;
              })
            : STUB_RANGE_MODELS,
    });
  }
  // Lot R8 (D-153): the server's packages 0.3.4: the range with `also_first_for_gb`, and the
  // desktop application first announced.
  if (mode === "also-first-server") {
    return JSON.stringify({
      object: "list",
      ide_api: 1,
      features: {
        agents: false,
        document_analysis: false,
        image_description: false,
        stop_at_every_stage: true,
        reasoning_round_trip: true,
        desktop_first: true,
      },
      data: STUB_ALSO_FIRST_MODELS,
    });
  }
  // Lot M4c: the names of the measured profiles.
  if (mode === "profiles-server") {
    return JSON.stringify({
      object: "list",
      ide_api: 1,
      default_model: STUB_PROFILE_DEFAULT,
      features: {
        agents: false,
        document_analysis: false,
        image_description: false,
        stop_at_every_stage: true,
        reasoning_round_trip: true,
      },
      data: STUB_PROFILE_MODELS,
    });
  }
  if (mode === "newer-server" || mode === "reasoning-server") {
    return JSON.stringify({
      object: "list",
      ide_api: 1,
      features: {
        agents: false,
        document_analysis: false,
        image_description: false,
        stop_at_every_stage: true,
        ...(mode === "reasoning-server" ? { reasoning_round_trip: true } : {}),
      },
      data: STUB_MODELS.map((model) => ({
        ...model,
        max_context_window: STUB_MAX_CONTEXT_WINDOWS[model.id] ?? null,
      })),
    });
  }
  return JSON.stringify({
    object: "list",
    ide_api: mode === "version-mismatch" ? 2 : 1,
    features: { agents: false, document_analysis: false, image_description: false },
    data: mode === "small-model" ? [...STUB_MODELS, STUB_SMALL_MODEL] : STUB_MODELS,
  });
}

async function handle(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  options: StubOptions,
  record: RecordedRequest[],
  line: StubLine,
): Promise<void> {
  const path = (req.url ?? "/").split("?")[0] ?? "/";
  const actor = req.headers["x-assistant-cabinet-actor"];
  record.push({
    method: req.method ?? "",
    path,
    authorization: req.headers.authorization,
    ...(typeof actor === "string" ? { actor } : {}),
  });
  const mode = options.mode ?? "ok";
  if (path === "/health") {
    // Lot P4a: the server's default model (the server's `docs/CONTRACT.md`), an empty string when
    // it has no chat model (server D-102 (4)).
    const health =
      mode === "range-server" && options.memoryGb !== undefined
        ? {
            status: "ok",
            default_model_alias: STUB_RANGE_DEFAULT,
            recommended_alias: STUB_RANGE_DEFAULT,
            recommended_reason: {
              code: "kind_default",
              tier: "T4",
              kind: "stub",
              memory_gb: options.memoryGb,
              instead_of: null,
            },
          }
        : mode === "range-server" || mode === "queue-server" || mode === "status-server"
          ? { status: "ok", default_model_alias: STUB_RANGE_DEFAULT }
          : mode === "no-models"
            ? { status: "ok", default_model_alias: "" }
            : mode === "profiles-server"
              ? { status: "ok", default_model_alias: STUB_PROFILE_DEFAULT }
              : mode === "also-first-server"
                ? {
                    status: "ok",
                    default_model_alias: STUB_ALSO_FIRST_HEALTH_DEFAULT,
                    ...(options.memoryGb === undefined
                      ? {}
                      : { recommended_reason: { memory_gb: options.memoryGb } }),
                  }
                : { status: "ok" };
    sendJson(res, 200, JSON.stringify(health));
    return;
  }
  if (!path.startsWith("/ide/")) {
    sendJson(res, 404, JSON.stringify({ detail: "Not Found" }));
    return;
  }
  if (mode === "off") {
    sendJson(res, 404, JSON.stringify({ detail: "Not Found" }));
    return;
  }
  if (mode === "redirect") {
    res.writeHead(302, { Location: "/health" });
    res.end();
    return;
  }
  const keyOk =
    options.requireKey === undefined ||
    req.headers.authorization === `Bearer ${options.requireKey}`;
  if (mode === "key-needed" || !keyOk) {
    res.writeHead(401, { "Content-Type": "application/json", "WWW-Authenticate": "Bearer" });
    res.end(envelope("unauthorized"));
    return;
  }
  if (path === "/ide/v1/models" && req.method === "GET") {
    if (mode === "oversize") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.write('{"object":"list","ide_api":1,"data":[],"padding":"');
      const block = "x".repeat(65536);
      for (let sent = 0; sent < 5 * 1024 * 1024; sent += block.length) {
        if (res.destroyed) {
          return;
        }
        res.write(block);
        await new Promise((resolve) => setImmediate(resolve));
      }
      res.end('"}');
      return;
    }
    const listBody = modelsBody(mode, options.agents !== undefined);
    if (options.defaultModel === undefined) {
      sendJson(res, 200, listBody);
    } else {
      // Lot P7m (server D-171): the editor's default, a top-level field of the list.
      const named = JSON.parse(listBody) as Record<string, unknown>;
      named["default_model"] = options.defaultModel;
      sendJson(res, 200, JSON.stringify(named));
    }
    return;
  }
  if (path === "/ide/v1/agents" && req.method === "GET" && options.agents !== undefined) {
    const agents: unknown =
      typeof options.agents === "function" ? (options.agents as () => unknown)() : options.agents;
    sendJson(res, 200, typeof agents === "string" ? agents : JSON.stringify(agents));
    return;
  }
  // Lot P4f: contract section 8, only on a server that announces it.
  if (
    path === "/ide/v1/status" &&
    req.method === "GET" &&
    (mode === "queue-server" || mode === "status-server")
  ) {
    const { running, waiting } = line;
    sendJson(
      res,
      200,
      JSON.stringify({
        gate: { limit: 1, running, waiting, max_waiting: 16, wait_seconds: STUB_WAIT_SECONDS },
        caller: { running, waiting, concurrency: 1, queue: 4 },
      }),
    );
    return;
  }
  if (path === "/ide/v1/chat/completions" && req.method === "POST") {
    await chat(req, res, options, line);
    return;
  }
  if (path === "/ide/v1/completions" && req.method === "POST" && mode === "completion-server") {
    await complete(req, res, options);
    return;
  }
  sendJson(res, 404, JSON.stringify({ detail: "Not Found" }));
}

/** Lot P7i: the fields of a completion out of their range, as the server names them. */
function completionFieldErrors(body: Record<string, unknown>): string[] {
  const wrong: string[] = [];
  if (typeof body["prompt"] !== "string") {
    wrong.push("body.prompt");
  }
  if ("suffix" in body && typeof body["suffix"] !== "string") {
    wrong.push("body.suffix");
  }
  const tokens = body["max_tokens"];
  if (
    tokens !== undefined &&
    (!Number.isInteger(tokens) || Number(tokens) < 1 || Number(tokens) > 64)
  ) {
    wrong.push("body.max_tokens");
  }
  const stop = body["stop"];
  const stops = typeof stop === "string" ? [stop] : stop;
  if (
    stop !== undefined &&
    (!Array.isArray(stops) ||
      stops.length > 4 ||
      stops.some((word) => typeof word !== "string" || word.length < 1 || word.length > 64))
  ) {
    wrong.push("body.stop");
  }
  const temperature = body["temperature"];
  if (
    temperature !== undefined &&
    (typeof temperature !== "number" || temperature < 0 || temperature > 2)
  ) {
    wrong.push("body.temperature");
  }
  if (body["model"] !== undefined && body["model"] !== STUB_COMPLETION_MODEL.id) {
    wrong.push("body.model");
  }
  return wrong;
}

/** Lot P7i: `POST /ide/v1/completions`, scripted by a marker in the prompt. */
async function complete(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  options: StubOptions,
): Promise<void> {
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(await readBody(req)) as Record<string, unknown>;
  } catch {
    sendJson(res, 422, envelope("invalid_request", { fields: ["body"] }));
    return;
  }
  const wrong = completionFieldErrors(body);
  if (wrong.length > 0) {
    sendJson(res, 422, envelope("invalid_request", { fields: wrong }));
    return;
  }
  const prompt = String(body["prompt"]);
  const answer = (text: string): void =>
    sendJson(
      res,
      200,
      JSON.stringify({
        id: "cmpl-stub",
        object: "text_completion",
        created: 1766300000,
        model: STUB_COMPLETION_MODEL.id,
        choices: [{ index: 0, text, logprobs: null, finish_reason: "stop" }],
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      }),
    );
  if (prompt.includes("[stub:completion-busy]")) {
    sendJson(
      res,
      503,
      envelope("server_busy", { reason: "completion_busy", running: 2, limit: 2 }),
    );
  } else if (prompt.includes("[stub:completion-user-busy]")) {
    sendJson(res, 429, envelope("user_busy", { limit: 1 }));
  } else if (prompt.includes("[stub:completion-licence]")) {
    sendJson(res, 402, envelope("licence_required", { reason: "ended" }));
  } else if (prompt.includes("[stub:completion-fail]")) {
    sendJson(res, 500, envelope("provider_error", { reason: "runtime_error" }));
  } else if (prompt.includes("[stub:completion-empty]")) {
    answer("");
  } else if (prompt.includes("[stub:completion-slow]")) {
    await sleep(options.completionMs ?? 2000);
    if (!res.destroyed) {
      answer(STUB_COMPLETION_TEXT);
    }
  } else {
    answer(STUB_COMPLETION_TEXT);
  }
}

export async function startStub(options: StubOptions = {}, port = 0): Promise<Stub> {
  const requests: RecordedRequest[] = [];
  const stub = { connections: 0, aborted: 0 };
  const line: StubLine = { running: 0, waiting: 0, busy: 0, silent: 0, desktop: 0 };
  const listener: http.RequestListener = (req, res) => {
    res.on("close", () => {
      if (!res.writableFinished) {
        stub.aborted += 1;
      }
    });
    handle(req, res, options, requests, line).catch(() => {
      if (!res.headersSent) {
        res.writeHead(500);
      }
      res.end();
    });
  };
  const server = options.tls
    ? https.createServer(options.tls, listener)
    : http.createServer(listener);
  server.on(options.tls ? "secureConnection" : "connection", () => {
    stub.connections += 1;
  });
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  const address = server.address();
  const boundPort = typeof address === "object" && address !== null ? address.port : 0;
  const scheme = options.tls ? "https:" : "http:";
  return {
    url: `${scheme}//127.0.0.1:${boundPort}`,
    port: boundPort,
    requests,
    get connections() {
      return stub.connections;
    },
    get aborted() {
      return stub.aborted;
    },
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
