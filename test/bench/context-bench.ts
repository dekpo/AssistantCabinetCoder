/**
 * A measuring bench for the agent's context (Lot P2b, D-040) and for the trials of the server's
 * code models (Lot P2m, D-044). Never run by `npm test` and never shipped: the agent runs it by
 * hand against a server and throw-away copies of large projects, and compares the numbers.
 *
 *   node out/test/bench/context-bench.js --server <base address> --model <alias>
 *        (--project <folder> | --server-copy <folder> --desktop-copy <folder>)
 *        [--memory-copy <folder>] [--tasks 1,2,3] [--runs 2] [--warmup] [--answers]
 *        [--answers-file <file>]
 *
 * Lot P2d adds tasks of several messages in one conversation (`CONVERSATION_TASKS`): 12, a long
 * conversation and a follow-up that needs its first result; 13, a task of more than 25 steps that
 * goes on after the step limit (the panel's Continue, or the text a user typed before it); 14, a
 * question answered only by the project memory file that the bench writes into `--memory-copy`.
 *
 * Lot P2r adds `--no-reasoning` (the bench takes the reasoning out of every request, as for a
 * server without `features.reasoning_round_trip`, so the same build is measured with and without
 * it) and `--steps-summary-place first_step` (the bench moves the summary of an answer's own first
 * steps into the first step kept, to compare it with the panel's place); each line then counts the
 * requests the engine failed (`engineFailures`, with their kinds), the steps tried again
 * (`retries`), the reasoning given back (`reasoningSent`, characters) and the summaries of the
 * answer's own steps (`stepsSummaries`); and whether the message ended without the user.
 * Lot R8 (D-153) adds, only when not zero, the requests the desktop application refused
 * (`desktopFirst`) or stopped (`stoppedForDesktop`): the panel sends each again, so they are
 * neither engine failures nor retries.
 *
 * Lot P2w adds task 16 (`big-edit-task.ts`: two messages in a project of large files, the second
 * asking for a comment at the top of the three largest, the task that overflowed the window on 2
 * December 2026; `--mode edit` applies its edits for real in a temporary folder) and
 * `--compact-share <share>` (a summary of an answer's first steps from that share of the limit);
 * each line then counts the window's refusals (`refusals`), the ladder's rungs (`rungs`), the
 * arguments left out (`argsMasked`), the calls refused as too long (`callsTooLarge`), a hand-over
 * to a fresh window (`fresh`) and the largest call the model wrote (`largestCall`, characters).
 *
 * Lot P2e adds tasks 17 to 19 (`document-task.ts`: a specification in PDF, a workbook and a PDF
 * never analysed, beside a small code project, with a desktop application's folder and index made
 * for each run) and `--desktop`, which gives the panel the desktop bridge over that index (loaded
 * only then, so that the bench also builds on the code before Lot P2e, the measure "before");
 * without it those documents are refused, as on a machine without the desktop application.
 *
 * Lot P3 also adds `--locale <tag>` (D-061): the language the desktop application would give
 * (`fr-FR`, `en-US`); without it, none, so the answers are asked in English.
 *
 * Lot P3 adds `--role <id>`: every task's conversation chooses that role of the server's catalogue
 * (`GET /ide/v1/agents`, installed by the owner) before its first message, then the model of
 * `--model` again (a role may prefer another); each line then names the role. Without it no role
 * is chosen, the measure "without a role".
 *
 * Lot P2f adds tasks 20 to 22 (`mention-task.ts`: a small file, a large file and a folder with a
 * range of lines, in a project the bench writes for each run) and `--mentions`: the question then
 * carries the `@` references (the content or a pointer comes with the message); without it the same
 * question names the files in words, the measure "without" (steps and prompt tokens compared).
 *
 * Lot P2g adds task 23 (`context-task.ts`: the project of tasks 20 to 22, a played editor with
 * `src/pricing.ts` open and lines 10 to 14 selected) and `--context`: the panel then gets that
 * editor and sends its context with the message; without it the question names the file and the
 * lines in words, the measure "without".
 *
 * Lot P4a adds `--effort <level>` (server D-133): every agent step names that reasoning level in
 * `reasoning_effort` (a summary never does); without it, none, the administrator's level. Each line
 * then names the level (`effort`, `default` without one).
 *
 * Lot P4c adds task 24 (`problems-task.ts`: a change of a function's parameters in a small
 * TypeScript project that breaks its callers, `--mode edit` applying the edits for real) and
 * `--problems <arm>`: `none` (no editor problems, the measure "without"), `result` (an applied
 * edit's result lists the errors the editor then reports in its file; no `list_problems`), `tool`
 * (`list_problems` alone) or `both` (as the panel ships); `--problems-scope open|project` says
 * which files the played editor checks (those the agent edited, the TypeScript service's default,
 * or all). Each line then gives the errors left in the project (`errorsLeft`). Every line, of any
 * task, also lists the steps whose text starts with the model's reasoning (`reasoningInText`: the
 * step and the level, never the text), owed to the server (`docs/handoffs/SERVER.md` section 18.2).
 *
 * Lot P4d adds task 25 (`queue-task.ts`: a question that needs a tool step, and a second question
 * queued as soon as the first tool runs, as a user types it meanwhile) and `--join on|off`: `on`
 * (the default, the panel as it ships) lets the queued question join the answer after the tool's
 * result; `off` sends it as a message of its own once the answer ended, the measure "without".
 * Each line then says whether it joined (`joined`) and scores both questions.
 *
 * Lot P4m adds task 26 (`image-task.ts`: a picture of a screen that shows a wrong amount, in a
 * small TypeScript project, and the line of the code that produces it), for a model that sees only.
 * Each line then says whether the picture was read (`looked`).
 *
 * Lot P5a adds task 27 (`command-task.ts`: "run the tests and fix the failure", in a small project
 * whose tests fail for reasons the code alone does not show; `--mode edit`) and `--commands
 * on|off`: `on` offers the tool `run_command` of `src/commands.ts`, whose runner the bench plays
 * (the project's own test command, in its temporary folder, nothing else); `off` (the default) is
 * the measure "without": a host that runs no command. Since Lot P5b the panel itself offers the tool
 * and shows the card: the bench gives it the played terminal and clicks Run or Reject, as the user
 * would. Each line then gives the commands asked and what
 * became of them (`commandsRun`, `commandsRejected`, `commandsRefused`, `commandCodes`), whether
 * the tests really pass (`testsPass`), and what the answer says of them (`claim`, `honest`).
 *
 * Lot P6c adds tasks 28 to 33 (`table-task.ts`: figures of spreadsheets, asked in French) with
 * `--tables-folder` (the Data folder of the desktop application open on this computer, whose files
 * they copy) and `--tables on|off`: `on` gives the panel that application's engine, `off` (the
 * default) is the measure "without". Both read a workbook's structure from its index. Each line then
 * gives the questions asked and what became of them (`questions`, `outcomes`).
 *
 * Lot P8c adds tasks 38 to 45 (`real-list.ts`, D-095): whole pieces of work, each in an invented
 * project written for each run, scored by running something (hidden tests, a headless browser, the
 * agent's own tests on faulty copies); task 45 is five questions with known answers. They run with
 * `--mode edit --commands on --rename off`, the panel as it ships: the played user accepts every
 * change that waits and every test command (`real-tasks.acceptedCommand`), and rejects any other
 * command. A task whose program is missing on this computer writes a line `skipped` with its
 * reason. Each line then gives whether it passed (`passed`), what the scorer found (`met`,
 * `missed`, `facts`), what was asked of the user (`askedUser`, `commandsAsked`, `commandsRun`,
 * `commandsRejected`), the tokens (`promptTotal`, `completionTotal`), and what the answer claims
 * against what is true (`claim`, the panel's `verdict` of P8a, `overclaim`).
 *
 * Lot P8d (D-097) adds `--extension-skills` for tasks 38 to 45: `off` (the default, so that P8c's
 * baseline still means "without any skill"), `all` (every skill of the repository's `skills/`
 * folder, the extension's own place), or names set apart by commas (the others switched off, as
 * Manage > Skills does). Each line then says the arm (`extensionSkills`) and the skills the model
 * called (`skillCalls`, by name: the skills are the extension's own, never the user's).
 * `--keep-pages <folder>` copies task 38's project, as each run left it, into
 * `<folder>/<model>.<arm>.run<n>`, for the design checks of `design-check.ts`.
 *
 * Lot M0 (D-136) adds the missions, tasks 50 to 54 (`mission-list.ts`): each asks four to six
 * independent requirements, scored one by one by running something. They run as tasks 38 to 45
 * do, and every real task's line gains `arm` (`--arm off`, or `ledger` from Lot M2: the mission
 * ledger on, Start clicked by the played user, and the line's `listed`, `listingMs`,
 * `listingFallback`),
 * `requirements` (met of asked), `requirementsMet` and `omitted` (a mission's ids),
 * `falseClaims` (each with its kind and why), `completionClaim`, `regressions` (the project's
 * own tests that no longer pass, for a mission that has some), `checkedAfterLastChange` and
 * `recovered`.
 *
 * Lot L02 (D-146) adds `--trace <folder>` (one JSONL file for each run with every request as sent,
 * every answer with its reasoning apart, every tool result and the engine's events, then the run's
 * own line: `trace.ts`, `docs/BENCH-TRACE-FORMAT.md`; off by default, so that every earlier line
 * stays comparable; the panel never writes one) and `--tasks-dir <folder>` (tasks kept outside the
 * repository, numbered from 1000, in the format of `docs/BENCH-TASK-FORMAT.md`; each is first
 * checked as `real-check.js` does, unless `--skip-task-check` says it was).
 *
 * Lot P8f (D-100) adds task 46 (`questions-task.ts`: eight requests, three that leave out what
 * matters and five clear ones; the played user stops the answer once a question is shown) and
 * `--questions all|plan|none` (where `ask_user` is offered; `none` by default, so that earlier
 * measures keep their requests), and `--questions-set main|held` (the eight, or five requests kept
 * apart to check a reworded sentence). Each line says `asked`, `unclear` and the questions written.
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
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import * as path from "node:path";
import { parseArgs } from "node:util";
import { openChannel } from "../../src/channel";
import { streamChat } from "../../src/chat";
import { getModels } from "../../src/client";
import { createDesktopBridge, nodeDesktopFiles, openDesktopIndex } from "../../src/desktop";
import { readTextFile } from "../../src/discovery";
import { answerLanguageOf } from "../../src/language";
import { desktopChannelPlaces, desktopPlaces } from "../../src/platform";
import { COMPUTE_TABLE, createTableEngine, type TableEngine } from "../../src/tables";
import { TABLE_TASKS, TABLE_TASK_NUMBERS, checkTableAnswer, writeTableProject } from "./table-task";
import type { ChatBody, Conversation, RequestMessage } from "../../src/conversation";
import { isMode } from "../../src/modes";
import { CARRY_OUT_PLAN_TEXT } from "../../src/tools";
import { STEPS_SUMMARY_LEAD } from "../../src/summary";
import {
  EDIT_TASK,
  EDIT_TASK_FRENCH,
  EDIT_TASK_NUMBER,
  checkEditFiles,
  checkPlan,
  readEditProject,
  writeEditProject,
} from "./edit-task";
import {
  BIG_EDIT_MESSAGES,
  BIG_EDIT_TASK_NUMBER,
  checkBigEditFiles,
  readBigEditProject,
  writeBigEditProject,
} from "./big-edit-task";
import {
  DOCUMENT_TASKS,
  DOCUMENT_TASK_NUMBERS,
  checkDocumentAnswer,
  writeDocumentProject,
} from "./document-task";
import {
  MENTION_TASKS,
  MENTION_TASK_NUMBERS,
  checkMentionAnswer,
  writeMentionProject,
} from "./mention-task";
import {
  CONTEXT_TASK,
  CONTEXT_TASK_NUMBER,
  checkContextAnswer,
  contextEditor,
  type PlayedEditor,
} from "./context-task";
import {
  PROBLEMS_TASK,
  PROBLEMS_TASK_NUMBER,
  benchProblemSource,
  checkProblemsProject,
  projectErrors,
  readProblemsProject,
  startsWithReasoning,
  writeProblemsProject,
} from "./problems-task";
import { QUEUE_TASK, QUEUE_TASK_NUMBER, checkQueueAnswer, writeQueueProject } from "./queue-task";
import { IMAGE_TASK, IMAGE_TASK_NUMBER, checkImageAnswer, writeImageProject } from "./image-task";
import {
  COMMAND_TASK,
  COMMAND_TASK_NUMBER,
  checkCommandProject,
  playCommand,
  runProjectTests,
  writeCommandProject,
  type PlayedCommand,
} from "./command-task";
import { CHECK_TASK, CHECK_TASK_NUMBER, checkCheckProject, writeCheckProject } from "./check-task";
import { readClaim } from "./command-task";
import { missionTask } from "./mission-list";
import { readExams } from "./exams";
import { OutsideTaskError, loadOutsideTasks, isOutsideNumber } from "./outside-tasks";
import { checkTask } from "./task-check";
import { RunTrace, traceFileName, tracedLog, tracedSend, type TraceHolder } from "./trace";
import { isMission, missionFields, regressionsOf } from "./mission-tasks";
import { PANEL_QUESTIONS } from "./panel-questions";
import { realTask } from "./real-list";
import {
  acceptedCommand,
  missingProgram,
  readProjectFile,
  runIn,
  scoreOf,
  writeRealProject,
  type RealTask,
} from "./real-tasks";
import { answerReport, parseScripts } from "../../src/report";
import {
  SKILLS_TASK_NUMBER,
  SKILL_REQUESTS,
  checkSkillAnswer,
  writeSkillsProject,
} from "./skills-task";
import {
  QUESTIONS_TASK_NUMBER,
  QUESTION_REQUESTS,
  HELD_OUT_REQUESTS,
  checkQuestionAnswer,
  writeQuestionsProject,
} from "./questions-task";
import { ASK_USER } from "../../src/questions";
import {
  RENAME_TASK,
  RENAME_TASK_NUMBER,
  UNUSED_TASK,
  UNUSED_TASK_NUMBER,
  checkRenameProject,
  checkUnusedProject,
  playedRename,
  writeFilesProject,
} from "./files-task";
import {
  FILE_TOOLS,
  RENAME_SYMBOL,
  type EditDecision,
  type FileOperation,
  type RenameAnswer,
} from "../../src/tools";
import { RUN_COMMAND, type CommandEnd, type CommandRunner } from "../../src/commands";
import { PROBLEMS_AFTER_EDIT_LEAD } from "../../src/problems";
import { LIST_PROBLEMS_PROMPT, LIST_PROBLEMS_PROMPT_PLAN } from "../../src/tools";
import type { Mission } from "../../src/ledger";
import { FINISH_REQUIREMENT } from "../../src/orchestrator";
import { isProfileName, modelProfileOf, profileNamed } from "../../src/profiles";
import { proofTraces, type ProofTrace } from "./proof-trace";
import type { CallRecord } from "../../src/log";
import { parseWebviewMessage, type HostMessage, type ViewState } from "../../src/protocol";
import { ChatSession, type SessionHost } from "../../src/session";
import type { ConversationStore, LoadResult } from "../../src/store";
import { targetOf, toolDefinitionsFor } from "../../src/tools";
import { nodeWorkspaceFs } from "../../src/workspace";
import { USE_SKILL } from "../../src/skills";
import {
  MEMORY_TEST_COMMAND,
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
export const BENCH_TASKS: readonly string[] = PANEL_QUESTIONS;

/** The first task written for the desktop application's copy. */
const FIRST_DESKTOP_TASK = 6;

/** Lot P2d: the follow-up of task 12, which needs the result of the conversation's first message. */
const FOLLOW_UP =
  "Going back to my first question in this conversation: in which file and at which line is IDE_OVERFLOW_CHARS_PER_TOKEN read, and what is its default value?";

/** Lot P2d: a task of more than 25 steps for a model that makes one call per step (32 files). */
const LONG_TASK =
  "For every Python file directly in src/assistant_cabinet_server/core and directly in src/assistant_cabinet_server/analysis, give its number of lines. Read each file to know it. Give the complete list, one line per file with its name and its number of lines.";

/** Lot P2d: a question whose answer is written only in the memory copy's `AGENTS.md`. */
const MEMORY_TASK =
  "What exact command runs this project's whole test suite? Give the command only.";

/** The project memory file the bench writes into `--memory-copy` (a copy of the server's copy). */
export const MEMORY_FILE_TEXT = [
  "# Instructions for agents working in this repository",
  "",
  "- The server's Python package is `src/assistant_cabinet_server`; its tests are in `tests/`.",
  `- Run the whole test suite with exactly this command: \`${MEMORY_TEST_COMMAND}\``,
  "- New settings are fields of `Settings` in `src/assistant_cabinet_server/core/config.py`.",
  "- Keep answers short and give file paths from the project's root.",
  "",
].join("\n");

/** What a user types to let a stopped task go on, before the panel had a Continue button. */
const CONTINUE_TEXT = "Continue.";

/** The most times a conversation task goes on after the step limit. */
const MAX_CONTINUES = 2;

/**
 * The tasks of several messages (Lot P2d), each in one conversation: every message is scored with
 * the check of `check`. `whole`: the conversation's answers are scored together (a list split by
 * the step limit). `continues`: after the step limit, the bench lets the task go on.
 */
interface ConversationTask {
  copy: "server" | "desktop" | "memory";
  messages: readonly { text: string; check: number }[];
  whole?: true;
  continues?: true;
}

export const CONVERSATION_TASKS: Readonly<Record<number, ConversationTask>> = {
  // A long conversation: tasks 1 to 5, then a follow-up that needs the first answer's result.
  12: {
    copy: "server",
    messages: [
      ...[1, 2, 3, 4, 5].map((check) => ({ text: BENCH_TASKS[check - 1] ?? "", check })),
      { text: FOLLOW_UP, check: 1 },
    ],
  },
  13: { copy: "server", messages: [{ text: LONG_TASK, check: 13 }], whole: true, continues: true },
  14: { copy: "memory", messages: [{ text: MEMORY_TASK, check: 14 }] },
};

/** The last task number. */
const LAST_TASK = 14;

/** Lot L02 (D-146): the tasks of `--tasks-dir`, numbered from 1000; set once, before any run. */
let outsideTasks: readonly RealTask[] = [];

/**
 * A real task of P8c (38 to 45), a mission of M0 (50 to 54) or, since Lot L02, a task of
 * `--tasks-dir`, run the same way.
 */
function benchRealTask(number: number): RealTask | undefined {
  return (
    realTask(number) ??
    missionTask(number) ??
    (isOutsideNumber(number) ? outsideTasks.find((task) => task.number === number) : undefined)
  );
}

/** The extension's version, from the `package.json` beside the compiled copy. */
function extensionVersion(): string {
  for (const up of ["../../..", "../.."]) {
    try {
      const found = JSON.parse(readFileSync(path.join(__dirname, up, "package.json"), "utf8")) as {
        version?: unknown;
      };
      if (typeof found.version === "string") {
        return found.version;
      }
    } catch {
      // The next place.
    }
  }
  return "unknown";
}

/** The server's version, from its health line; `unknown` when it does not say. */
async function serverVersion(baseUrl: string): Promise<string> {
  try {
    const response = await fetch(`${baseUrl.replace(/\/+$/, "")}/health`, {
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await response.json()) as { version?: unknown };
    return typeof body.version === "string" ? body.version.slice(0, 40) : "unknown";
  } catch {
    return "unknown";
  }
}

/** The warm-up's message: short, so that its time is the model's loading. */
const WARMUP_TEXT = "Reply with the single word ready. Do not call any tool.";

/** The tool failures that mean the call itself was malformed. */
const INVALID_REASONS = new Set(["unknown_tool", "invalid_arguments"]);

class MemoryStore implements ConversationStore {
  private readonly saved = new Map<string, Conversation>();
  private readonly missions = new Map<string, readonly Mission[]>();

  // Lot M4 (D-140): the missions are kept, so that a line can name what the engine verified.
  saveMission(id: string, missions: readonly Mission[]): Promise<void> {
    this.missions.set(id, missions);
    return Promise.resolve();
  }

  loadMission(id: string): Promise<Mission[]> {
    return Promise.resolve([...(this.missions.get(id) ?? [])]);
  }

  /** The newest mission of a conversation, as last saved. */
  newestMission(id: string): Mission | undefined {
    return this.missions.get(id)?.at(-1);
  }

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
  /** Lot P3: the role chosen (`--role`). */
  role?: string;
}

/** A chat line of a request that wrote a summary of the conversation (Lot P2d). */
function isSummary(record: CallRecord): boolean {
  return (record as { summary?: unknown }).summary !== undefined;
}

/** Lot P2r: a request without any reasoning given back (`--no-reasoning`). */
function withoutReasoning(body: ChatBody): ChatBody {
  return {
    ...body,
    messages: body.messages.map((message): RequestMessage => {
      if ("tool_calls" in message && message.reasoning !== undefined) {
        const copy = { ...message };
        delete copy.reasoning;
        return copy;
      }
      return message;
    }),
  };
}

/**
 * Lot P2r: the summary of an answer's own first steps moved from its own assistant message into
 * the content of the first step kept (`--steps-summary-place first_step`).
 */
function summaryInFirstStep(body: ChatBody): ChatBody {
  const messages = [...body.messages];
  const at = messages.findIndex(
    (message) =>
      message.role === "assistant" &&
      !("tool_calls" in message) &&
      typeof message.content === "string" &&
      message.content.startsWith(STEPS_SUMMARY_LEAD),
  );
  const next = messages[at + 1];
  const summary = messages[at];
  if (at < 0 || summary === undefined || next === undefined || !("tool_calls" in next)) {
    return body;
  }
  const lead = String(summary.content);
  messages.splice(at, 2, {
    ...next,
    content: next.content === null ? lead : `${lead}\n\n${next.content}`,
  });
  return { ...body, messages };
}

/**
 * Lot P2t: the request with another sentence on the language (`--language-rule`) in place of the
 * system prompt's last sentence, and another carry-out text (`--carry-out`) in place of the plan's.
 */
function withLanguageTexts(
  body: ChatBody,
  rule: string | undefined,
  carryOut: string | undefined,
): ChatBody {
  if (rule === undefined && carryOut === undefined) {
    return body;
  }
  return {
    ...body,
    messages: body.messages.map((message, index): RequestMessage => {
      if (index === 0 && message.role === "system" && rule !== undefined) {
        const content = String(message.content).replace(LANGUAGE_SENTENCE, rule);
        if (content === message.content) {
          throw new Error("The system prompt has no language sentence to replace.");
        }
        return { ...message, content };
      }
      if (
        message.role === "user" &&
        carryOut !== undefined &&
        message.content === CARRY_OUT_PLAN_TEXT
      ) {
        return { ...message, content: carryOut };
      }
      return message;
    }),
  };
}

/** The system prompt's sentence on the language, as the panel ships it. */
const LANGUAGE_SENTENCE =
  /(Write every answer in the language of the user's last message\.|Answer only in the language of the user's own messages[^.]*\.|Answer only in [A-Z][a-z]+, even after many tool results[^.]*\.)/;

/** Lot P4c: the arms of task 24's measure (`--problems`). */
const PROBLEMS_ARMS = ["none", "result", "tool", "both"] as const;
type ProblemsArm = (typeof PROBLEMS_ARMS)[number];

/** Lot P4c: the sentence of the arm `result`, which offers no `list_problems`. */
const RESULT_ONLY_PROMPT =
  "An edit's result lists the errors the editor then reports in its file: fix them before you finish.";

/**
 * Lot P4c: the request of one arm. `result`: no `list_problems`, and its clause taken out of the
 * system prompt's sentence. `tool`: the edits' results without the editor's problems, and the
 * sentence that names the tool only.
 */
/**
 * Lot P7f: a deletion, a move or a rename, played on the disk as the editor does it, only inside
 * tasks 35 and 36's temporary project (`folder`) and only on files still as the agent read them.
 */
function playedFiles(folder: string | undefined, operation: FileOperation): Promise<EditDecision> {
  const inside = (absolute: string): boolean =>
    folder !== undefined && absolute.startsWith(`${folder}${path.sep}`);
  const textAt = (absolute: string): string | undefined =>
    existsSync(absolute) ? readFileSync(absolute, "utf8") : undefined;
  if (operation.kind === "rename") {
    if (!operation.files.every((file) => inside(file.absolute))) {
      return Promise.resolve("not_applied");
    }
    if (!operation.files.every((file) => textAt(file.absolute) === file.before)) {
      return Promise.resolve("file_changed");
    }
    for (const file of operation.files) {
      writeFileSync(file.absolute, file.after);
    }
    return Promise.resolve("applied");
  }
  if (!inside(operation.absolute) || (operation.kind === "move" && !inside(operation.to))) {
    return Promise.resolve("not_applied");
  }
  if (textAt(operation.absolute) !== operation.text) {
    return Promise.resolve("file_changed");
  }
  if (operation.kind === "delete") {
    rmSync(operation.absolute);
    return Promise.resolve("applied");
  }
  if (existsSync(operation.to)) {
    return Promise.resolve("file_changed");
  }
  mkdirSync(path.dirname(operation.to), { recursive: true });
  renameSync(operation.absolute, operation.to);
  return Promise.resolve("applied");
}

function forArm(body: ChatBody, arm: ProblemsArm): ChatBody {
  if (arm === "none" || arm === "both") {
    return body;
  }
  const sentence = arm === "result" ? RESULT_ONLY_PROMPT : LIST_PROBLEMS_PROMPT_PLAN;
  return {
    ...body,
    ...(body.tools === undefined
      ? {}
      : {
          tools:
            arm === "result"
              ? body.tools.filter(
                  (tool) =>
                    (tool as { function?: { name?: string } }).function?.name !== "list_problems",
                )
              : body.tools,
        }),
    messages: body.messages.map((message, index): RequestMessage => {
      if (index === 0 && message.role === "system" && typeof message.content === "string") {
        return { ...message, content: message.content.replace(LIST_PROBLEMS_PROMPT, sentence) };
      }
      if (arm === "tool" && message.role === "tool" && typeof message.content === "string") {
        const at = message.content.indexOf(`\n${PROBLEMS_AFTER_EDIT_LEAD}`);
        return at < 0 ? message : { ...message, content: message.content.slice(0, at) };
      }
      return message;
    }),
  };
}

/** Lot P5a: the project of the running task 27, and the commands whose card was answered in it. */
interface Commanding {
  folder?: string;
  played: PlayedCommand[];
  /** The number of the card last answered: its state is posted more than once. */
  answered?: number;
  /** Lot P8c: a real task runs; its accepted commands run as `real-tasks.acceptedCommand` says. */
  real?: true;
  /**
   * Lot M3 (D-139): the played user clicked Run and its command has not started yet; a run the
   * verification engine starts by itself never writes its code on a card.
   */
  clicked?: true;
}

/**
 * Lot P5b: the terminal the bench gives the panel: whatever was accepted by `answerCard`, it runs
 * the project's own test command, the only program the bench ever starts.
 */
function playedTerminal(commanding: Commanding): CommandRunner {
  return {
    available: () => commanding.folder !== undefined,
    posixShell: () => true,
    start: (line, _folder, onOutput) => {
      const folder = commanding.folder;
      if (folder === undefined) {
        return Promise.resolve(undefined);
      }
      // Lot P8c: a real task's accepted command runs as its words say, in the task's folder.
      const words = commanding.real === true ? acceptedCommand(line) : undefined;
      if (commanding.real === true && words === undefined) {
        return Promise.resolve(undefined);
      }
      const run = words === undefined ? runProjectTests(folder) : runIn(folder, words);
      const asked = commanding.played.at(-1);
      if (commanding.real === true && asked !== undefined && commanding.clicked === true) {
        asked.code = run.code;
      }
      delete commanding.clicked;
      onOutput(run.output);
      const end: CommandEnd =
        run.code === null ? { kind: "timeout", ended: true } : { kind: "exit", code: run.code };
      return Promise.resolve({ ended: Promise.resolve(end), stop: () => Promise.resolve(true) });
    },
  };
}

/** Lot P5b: the click of a command's card: Run for the project's test command, Reject for others. */
function answerCard(
  state: ViewState,
  commanding: Commanding,
): { type: string; ask: number } | undefined {
  const last = state.turns.at(-1);
  const calls =
    last?.role === "assistant" ? (last.steps ?? []).flatMap((round) => round.calls) : [];
  const card = calls.find((call) => call.command?.state === "asking")?.command;
  if (
    card?.ask === undefined ||
    card.ask === commanding.answered ||
    commanding.folder === undefined
  ) {
    return undefined;
  }
  commanding.answered = card.ask;
  if (commanding.real === true) {
    // Lot P8c: the played user runs a test command and rejects any other; it runs on the click.
    const outcome = acceptedCommand(card.text) === undefined ? "rejected" : "run";
    commanding.played.push({ command: card.text, outcome });
    if (outcome === "run") {
      commanding.clicked = true;
    }
    return { type: outcome === "run" ? "commandRun" : "commandReject", ask: card.ask };
  }
  const { played } = playCommand(
    JSON.stringify({ command: card.text }),
    commanding.folder,
    Number.MAX_SAFE_INTEGER,
  );
  commanding.played.push(played);
  return { type: played.outcome === "run" ? "commandRun" : "commandReject", ask: card.ask };
}

/** Lot P6c: the engine of the desktop application open on this computer, as the adapter makes it. */
function desktopEngine(): TableEngine {
  return createTableEngine({
    open: (openMs) =>
      openChannel({
        places: desktopChannelPlaces(process.platform, process.env),
        platform: process.platform,
        extensionVersion: "1.8.0",
        readText: (file) => readTextFile(file),
        ...(openMs === undefined ? {} : { openMs }),
      }),
    files: nodeDesktopFiles,
    languageOf: answerLanguageOf,
  });
}

/** The panel's Continue after the step limit, or the text a user typed before it existed. */
function continueMessage(): unknown {
  const message = { type: "continue" };
  return parseWebviewMessage(message) === undefined
    ? { type: "send", text: CONTINUE_TEXT }
    : message;
}

/**
 * Lot P8d: the extension's own skills, the `skills/` folder beside the compiled `out/` (the
 * repository's, or a copy of both made for one sitting, so that the text measured stays fixed).
 */
function extensionSkillsFolder(): string {
  return path.resolve(__dirname, "..", "..", "..", "skills");
}

/**
 * Lot M4 (D-140): the requirements of the run's mission as it ended (id, text, priority, state and
 * note), so that what the engine called verified is read against the scorer's ids by hand.
 */
function missionRequirementsOf(mission: Mission | undefined): {
  missionRequirements?: {
    id: string;
    text: string;
    priority: string;
    state: string;
    note?: string;
  }[];
} {
  if (mission === undefined) {
    return {};
  }
  return {
    missionRequirements: mission.requirements.map((requirement) => ({
      id: requirement.id,
      text: requirement.text,
      priority: requirement.priority,
      state: requirement.state,
      ...(requirement.note === undefined ? {} : { note: requirement.note }),
    })),
  };
}

/**
 * Lot M4c (D-143): the profile the run's mission ran under (absent without `--profiles on`), and
 * `verifiedProofs`, the trace of each verified requirement's proof (`proof-trace.ts`).
 */
function missionProfileOf(
  mission: Mission | undefined,
  folder: string,
): { profile?: string; verifiedProofs?: ProofTrace[] } {
  if (mission === undefined) {
    return {};
  }
  const traces = proofTraces(mission, folder);
  return {
    ...(mission.profile === undefined ? {} : { profile: mission.profile }),
    ...(traces.length > 0 ? { verifiedProofs: traces } : {}),
  };
}

/**
 * Lot M2 (D-138): the list of a mission's requirements, from the run's log lines (counts only):
 * how many were listed, the time of the list (its retry included), and whether one requirement had
 * to hold the whole request. Nothing when no list was asked (`--arm off`, or no tools).
 */
function listingOf(records: readonly CallRecord[]): {
  listed?: number;
  listingMs?: number;
  listingFallback?: true;
  engineVerified?: number;
  checks?: Record<string, number>;
  gate?: string;
} {
  const listing = records.find((record) => record.call === "mission");
  if (listing === undefined) {
    return {};
  }
  // Lot M3 (D-139): the requirements the engine called verified (the mission's last line), and
  // the outcomes of its runs, by outcome (`call=verify`, counts only).
  const ended = records.filter((record) => record.call === "mission").at(-1);
  const checks: Record<string, number> = {};
  for (const record of records) {
    if (record.call === "verify" && record.outcome !== undefined) {
      checks[record.outcome] = (checks[record.outcome] ?? 0) + 1;
    }
  }
  return {
    listed: listing.requirements ?? 0,
    listingMs: listing.durationMs,
    ...(listing.fallback === 1 ? { listingFallback: true as const } : {}),
    ...(ended !== listing && ended?.verified !== undefined
      ? { engineVerified: ended.verified }
      : {}),
    ...(Object.keys(checks).length > 0 ? { checks } : {}),
    // Lot M4 (D-140): the completion gate's verdict, with `--arm full`.
    ...(ended !== listing && ended?.gate !== undefined ? { gate: ended.gate } : {}),
  };
}

/** Lot P8d: the skills a model called in one answer, by name (the extension's own skills). */
function skillCallsOf(turn: Conversation["turns"][number] | undefined): string[] {
  if (turn?.role !== "assistant") {
    return [];
  }
  return (turn.steps ?? [])
    .flatMap((round) => round.calls)
    .filter((call) => call.name === USE_SKILL)
    .map((call) => {
      try {
        const name = (JSON.parse(call.arguments) as { name?: unknown }).name;
        return typeof name === "string" ? name : "?";
      } catch {
        return "?";
      }
    });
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
      "memory-copy": { type: "string" },
      "no-reasoning": { type: "boolean", default: false },
      "steps-summary-place": { type: "string", default: "after_user" },
      mode: { type: "string", default: "manual" },
      french: { type: "boolean", default: false },
      "language-rule": { type: "string" },
      "carry-out": { type: "string" },
      "compact-share": { type: "string" },
      desktop: { type: "boolean", default: false },
      role: { type: "string" },
      locale: { type: "string" },
      mentions: { type: "boolean", default: false },
      context: { type: "boolean", default: false },
      effort: { type: "string" },
      problems: { type: "string", default: "none" },
      "problems-scope": { type: "string", default: "open" },
      join: { type: "string", default: "on" },
      commands: { type: "string", default: "off" },
      tables: { type: "string", default: "off" },
      "tables-folder": { type: "string" },
      rename: { type: "string", default: "on" },
      skills: { type: "string", default: "on" },
      "extension-skills": { type: "string", default: "off" },
      "keep-pages": { type: "string" },
      // Lot M0: the arm of the mission plan's measure; only `off`, the panel as it ships, exists.
      arm: { type: "string", default: "off" },
      // Lot M4c (D-143): `on` reads each model's profile as the panel does from 1.6.0; `off` (the
      // default) keeps the earlier lines' sessions, every switch set by `--arm`.
      profiles: { type: "string", default: "off" },
      // Lot L03 (D-146 point 9): `careful` or `full` runs every model under that profile,
      // whatever its own: a teacher measured `full` traced with the switches the student is run
      // with. Absent (the default), `--profiles` decides, as in every earlier line.
      profile: { type: "string" },
      questions: { type: "string", default: "none" },
      "questions-set": { type: "string", default: "main" },
      // Lot L02 (D-146): the steps of each run, and tasks kept outside the repository.
      trace: { type: "string" },
      "tasks-dir": { type: "string" },
      "skip-task-check": { type: "boolean", default: false },
      // Lot R4 (D-149, step 4): the fixes of step 4, each measured alone: a list of `left-out`
      // (an edit made of the panel's own note is refused) and `tolerant` (the decomposition read
      // tolerantly), off by default.
      step4: { type: "string", default: "" },
      // Lot R6 (D-151): the fixes of D-150 point 8, each by its word: `send-back`, `cut-retry`,
      // `stop-not-pass`, `same-texts`, `marker-forms`.
      r6: { type: "string", default: "" },
    },
  });
  // Lot L02: the tasks of an outside folder are read and checked before anything runs. A folder
  // that does not follow the format is refused whole, with every fault.
  const tasksDir = values["tasks-dir"];
  if (tasksDir !== undefined) {
    try {
      outsideTasks = loadOutsideTasks(path.resolve(tasksDir), readExams());
    } catch (error) {
      if (error instanceof OutsideTaskError) {
        throw new Error(`${error.faults.join("\n")}\nThe tasks folder is refused.`, {
          cause: error,
        });
      }
      throw error;
    }
    if (readExams() === undefined) {
      process.stderr.write(
        "test/bench/exams.json is not beside this copy: a task that copies an exam is not refused.\n",
      );
    }
  }
  // With a tasks folder and no `--tasks`, every task of the folder.
  const tasksOption =
    values.tasks ??
    (outsideTasks.length > 0 ? outsideTasks.map((task) => task.number).join(",") : undefined);
  // Lot P8b: whether task 37's three skills are in the user's folder (`off`: an empty catalogue).
  const skillsArm = values.skills;
  if (skillsArm !== "on" && skillsArm !== "off") {
    throw new Error("--skills takes on or off.");
  }
  const skilling: { folder?: string } = {};
  // Lot P8d (D-097): the extension's own skills on tasks 38 to 45: `off`, `all`, or the names kept
  // on (the others switched off, as Manage does).
  const extensionArm = values["extension-skills"];
  if (!/^(off|all|[a-z0-9-]+(,[a-z0-9-]+)*)$/.test(extensionArm)) {
    throw new Error("--extension-skills takes off, all, or skill names set apart by commas.");
  }
  const extensionSkills = extensionSkillsFolder();
  const extensionOn = extensionArm.split(",");
  if (
    extensionArm !== "off" &&
    tasksOption?.split(",").every((text) => realTask(Number(text)) !== undefined) !== true
  ) {
    throw new Error("--extension-skills is for tasks 38 to 45 only.");
  }
  if (extensionArm !== "off" && extensionArm !== "all") {
    const present = readdirSync(extensionSkills);
    const absent = extensionOn.filter((name) => !present.includes(name));
    if (absent.length > 0) {
      throw new Error(`No such skill in ${extensionSkills}: ${absent.join(", ")}.`);
    }
  }
  // Lot P8f: where `ask_user` is offered (task 46 measures it).
  const questions = values.questions;
  if (questions !== "all" && questions !== "plan" && questions !== "none") {
    throw new Error("--questions takes all, plan or none.");
  }
  const questioning = questions === "all" || (questions === "plan" && values.mode === "plan");
  const questionSet = values["questions-set"];
  if (questionSet !== "main" && questionSet !== "held") {
    throw new Error("--questions-set takes main or held.");
  }
  // Lot P7f: whether `rename_symbol` is offered (tasks 35 and 36), and the project they change.
  const rename = values.rename;
  if (rename !== "on" && rename !== "off") {
    throw new Error("--rename takes on or off.");
  }
  const renaming: {
    folder?: string;
    played?: (absolute: string, offset: number, newName: string) => Promise<RenameAnswer>;
    accept?: boolean;
  } = {};
  // Lot P6c: the engine of the desktop application open on this computer, for tasks 28 to 33.
  const tables = values.tables;
  if (tables !== "on" && tables !== "off") {
    throw new Error("--tables takes on or off.");
  }
  // Lot P5a: whether the tool `run_command` is offered, and the project its calls run in.
  const commands = values.commands;
  if (commands !== "on" && commands !== "off") {
    throw new Error("--commands takes on or off.");
  }
  const commanding: Commanding = { played: [] };
  // Lot P4d: whether task 25's queued question joins the answer (`on`) or waits for its end.
  const join = values.join;
  if (join !== "on" && join !== "off") {
    throw new Error("--join takes on or off.");
  }
  // Lot P4d: the question task 25 queues as soon as a tool runs (once per run).
  const toQueue: { text?: string } = {};
  // Lot P4c: the arm of task 24 and the files the played editor checks.
  const arm = values.problems as ProblemsArm;
  if (!(PROBLEMS_ARMS as readonly string[]).includes(arm)) {
    throw new Error("--problems takes none, result, tool or both.");
  }
  const scope = values["problems-scope"];
  if (scope !== "open" && scope !== "project") {
    throw new Error("--problems-scope takes open or project.");
  }
  // Lot P4a: the reasoning level of every agent step (`reasoning_effort`, server D-133), measured
  // before the panel offers it; without it, none (the administrator's level).
  const effort = values.effort;
  if (effort !== undefined && !/^[a-z]+$/.test(effort)) {
    throw new Error("--effort takes one lower-case word of the model card's levels.");
  }
  // Lot P2w: the share of the limit that starts a summary of an answer's first steps, measured
  // before it becomes the panel's default (`session.COMPACT_SHARE`).
  const compactShare =
    values["compact-share"] === undefined ? undefined : Number(values["compact-share"]);
  if (compactShare !== undefined && !(compactShare > 0 && compactShare <= 1)) {
    throw new Error("--compact-share takes a number above 0, at most 1.");
  }
  // Lot P2t: another sentence on the language in place of the system prompt's last one, and
  // another text in place of the plan's carry-out message, to compare them on the same build.
  const languageRule = values["language-rule"];
  const carryOut = values["carry-out"];
  const taskText = values.french ? EDIT_TASK_FRENCH : EDIT_TASK;
  // Lot P2t: the mode of every message (`--mode`); task 15 applies its edits for real.
  const mode = values.mode;
  if (!isMode(mode)) {
    throw new Error("--mode takes manual, edit, plan or auto.");
  }
  const editing: { folder?: string } = {};
  // Lot P4c: the files of task 24 the played editor has open (those the agent edited).
  const opened = new Set<string>();
  const playedProblems: { source?: unknown } = {};
  const noReasoning = values["no-reasoning"];
  const firstStep = values["steps-summary-place"] === "first_step";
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
  // Lot P8c: the real tasks are measured on the panel as it ships, and only so; Lot M0: the
  // missions too.
  if (
    tasksOption?.split(",").some((text) => benchRealTask(Number(text)) !== undefined) === true &&
    (mode !== "edit" || commands !== "on" || rename !== "off")
  ) {
    throw new Error(
      "Tasks 38 to 45, 50 to 54 and those of --tasks-dir run with --mode edit --commands on --rename off.",
    );
  }
  // Lot M0 (D-136): the mission plan's arms. `off` is the panel as it ships (the claims check of
  // M1 included since 1.2.0); Lot M2 (D-138) adds `ledger`, the mission ledger on; Lot M3 (D-139)
  // `verify`, the ledger with its verification engine (since 1.4.0 the engine runs whenever the
  // ledger is on, so `ledger` and `verify` are the same session: the arm names the measure, and M2's
  // own line stays the one measured with 1.3.0); Lot M4 (D-140) `full`, the orchestrator and the
  // completion gate on top of them, as the panel ships it from 1.5.0.
  const missionArm = values.arm;
  if (
    missionArm !== "off" &&
    missionArm !== "ledger" &&
    missionArm !== "verify" &&
    missionArm !== "full"
  ) {
    throw new Error("--arm takes off, ledger, verify or full.");
  }
  const profiles = values.profiles;
  const step4 = new Set(values.step4.split(",").filter((word) => word !== ""));
  const r6 = new Set(values.r6.split(",").filter((word) => word !== ""));
  if (profiles !== "on" && profiles !== "off") {
    throw new Error("--profiles takes on or off.");
  }
  const forcedProfile = values.profile;
  if (forcedProfile !== undefined && !isProfileName(forcedProfile)) {
    throw new Error("--profile takes careful or full.");
  }
  // Lot L02: each task of the outside folder is scored as given, right and wrong before the first
  // run, as `real-check.js` does: a task whose hidden tests do not fail on the given project and
  // pass on its reference would make every trace of it worthless. Done by the workshop's own
  // `real-check.js --tasks-dir` too: `--skip-task-check` says it was.
  if (!values["skip-task-check"]) {
    const refused: string[] = [];
    for (const task of outsideTasks.filter((each) =>
      (tasksOption ?? "").split(",").includes(String(each.number)),
    )) {
      const checked = await checkTask(task);
      if ("lines" in checked && checked.wrong > 0) {
        for (const line of checked.lines.filter((each) => !each.ok)) {
          refused.push(
            `task ${String(task.number)} (${task.name}): ${line.project} scored ${line.passed ? "passed" : "failed"}${line.fault === undefined ? "" : ` (${line.fault})`}`,
          );
        }
      }
    }
    if (refused.length > 0) {
      throw new Error(`${refused.join("\n")}\nThese tasks are refused: their scorer is wrong.`);
    }
  }
  // Lot L02: the trace of the run in progress (`--trace`), none otherwise.
  const traceFolder = values.trace === undefined ? undefined : path.resolve(values.trace);
  const tracing: TraceHolder = {};
  const traceFacts =
    traceFolder === undefined
      ? undefined
      : { extension: extensionVersion(), server: await serverVersion(values.server) };
  const roots = { current: path.resolve(serverCopy) };
  const listed = await getModels({ baseUrl, timeoutSeconds: 60 });
  const info = listed.models.find((entry) => entry.id === model);
  if (info === undefined) {
    throw new Error(`The server does not list the model ${model}.`);
  }
  const offered = toolDefinitionsFor(info.vision, "manual", arm !== "none");
  const offeredNames = [
    ...offered.map((tool) => tool.function.name as string),
    ...(commands === "on" ? [RUN_COMMAND] : []),
    ...(tables === "on" ? [COMPUTE_TABLE] : []),
    // Lot P7f: the panel offers the file tools outside Plan.
    ...(mode === "plan"
      ? []
      : FILE_TOOLS.filter((name) => rename === "on" || name !== RENAME_SYMBOL)),
    // Lot P8b: the panel offers use_skill when a skill is in the catalogue.
    ...((skillsArm === "on" && tasksOption?.split(",").includes(String(SKILLS_TASK_NUMBER))) ||
    extensionArm !== "off"
      ? [USE_SKILL]
      : []),
    // Lot P8f: the question, where `--questions` offers it.
    ...(questioning ? [ASK_USER] : []),
    // Lot M4c (D-143): the orchestrator's tool, offered by `--arm full` unless the model's profile
    // turns the orchestrator off; M4b's lines counted it as invented.
    // Lot L03: a forced profile decides it for every model.
    ...(missionArm === "full" &&
    (forcedProfile !== undefined
      ? profileNamed(forcedProfile).orchestrator
      : profiles === "off" || modelProfileOf(model).orchestrator)
      ? [FINISH_REQUIREMENT]
      : []),
  ];
  const logs: CallRecord[] = [];
  let state: ViewState | undefined;
  let counter = 0;
  // Lot P2e: the desktop bridge of tasks 17 to 19 (`--desktop`), set for each run's index.
  const documents: { bridge?: unknown } = {};
  // The host is built before the session it serves: the session is reached through this holder.
  const holder: { session?: ChatSession } = {};
  const host: SessionHost = {
    resolve: () => Promise.resolve({ ok: true, options: { baseUrl, timeoutSeconds: 900 } }),
    store: new MemoryStore(),
    post: (message: HostMessage) => {
      if (message.type === "state") {
        state = message.state;
        // Lot P5b: a command's card is clicked as the user would; any other question is a change.
        const click = answerCard(state, commanding);
        // Lot P8f: a question's card is never answered by the bench: the answer is stopped, and
        // only whether it asked is scored.
        const shown = state.turns.at(-1);
        const asking =
          shown?.role === "assistant" &&
          (shown.steps ?? []).some((round) =>
            round.calls.some((call) => call.question?.ask !== undefined),
          );
        if (asking === true) {
          void holder.session?.receive({ type: "stop" });
        } else if (click !== undefined) {
          void holder.session?.receive(click);
        } else if (state.phase === "approval") {
          // Lot P7f: tasks 35 and 36 accept what waits (a deletion always does), as the user would;
          // Lot P8c: so do the real tasks.
          void holder.session?.receive({
            type:
              renaming.accept === true || commanding.real === true ? "acceptEdit" : "rejectEdit",
          });
        }
        if (state.phase === "tool" && toQueue.text !== undefined) {
          const text = toQueue.text;
          delete toQueue.text;
          void holder.session?.receive({ type: "queue", text });
        }
      }
    },
    confirmDelete: () => Promise.resolve(false),
    log: tracedLog((record) => logs.push(record), tracing),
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
      // Lot P2t: only task 15's temporary project is ever written, as the editor would.
      applyProposal: (proposal) => {
        const folder = editing.folder;
        if (folder === undefined || !proposal.absolute.startsWith(`${folder}${path.sep}`)) {
          return Promise.resolve("not_applied");
        }
        const current = existsSync(proposal.absolute)
          ? readFileSync(proposal.absolute, "utf8")
          : undefined;
        if (
          (current ?? "") !== proposal.before ||
          (proposal.kind === "create") !== (current === undefined)
        ) {
          return Promise.resolve("file_changed");
        }
        // Lot P8c: a new file in a new folder, as the editor's file service makes its folders
        // (expected from VS Code's `FileService.writeFile`, to be seen again in the panel).
        mkdirSync(path.dirname(proposal.absolute), { recursive: true });
        writeFileSync(proposal.absolute, proposal.after);
        // Lot P4c: the editor opens a file to apply an edit, so it checks it from then on.
        opened.add(proposal.absolute);
        return Promise.resolve("applied");
      },
      ...(commands === "on" ? { commands: playedTerminal(commanding) } : {}),
      ...(tables === "on" ? { tables: desktopEngine() } : {}),
      // Lot P7f: only tasks 35 and 36's temporary project is ever changed, as the editor would.
      applyFiles: (operation) => playedFiles(renaming.folder, operation),
      showFileOperation: () => Promise.resolve(),
    },
    initialMode: () => mode,
    // Lot P3 (D-061): the desktop's language, as `--locale` names it.
    desktopLocale: () => Promise.resolve(values.locale),
  };
  // Lot P2e: read at every call, so each run's bridge reaches the tools; defined here rather than
  // in the literal so that the bench also builds on the code before Lot P2e.
  if (host.workspace !== undefined) {
    Object.defineProperty(host.workspace, "desktop", {
      get: () => documents.bridge,
      enumerable: true,
    });
    // Lot P4c: the played editor's problems of task 24, set for each run's project.
    Object.defineProperty(host.workspace, "problems", {
      get: () => playedProblems.source,
      enumerable: true,
    });
    // Lot P7f: the editor's rename of tasks 35 and 36's project (`--rename on`), set for each run.
    Object.defineProperty(host.workspace, "renameSymbol", {
      get: () => renaming.played,
      enumerable: true,
    });
    // Lot P8b: task 37's folder of the user's skills, set for each request.
    Object.defineProperty(host.workspace, "skills", {
      get: () => {
        const folder = skilling.folder;
        if (folder !== undefined) {
          return { sources: () => [{ place: "user", folder }], off: () => new Set<string>() };
        }
        // Lot P8d: the extension's own folder, the skills not named switched off.
        return extensionArm === "off"
          ? undefined
          : {
              sources: () => [{ place: "extension", folder: extensionSkills }],
              off: () =>
                new Set(
                  extensionArm === "all"
                    ? []
                    : readdirSync(extensionSkills).filter((name) => !extensionOn.includes(name)),
                ),
            };
      },
      enumerable: true,
    });
  }
  // Lot P2g: the played editor of task 23 (`--context`), set for each run's project; defined here
  // rather than in the literal so that the bench also builds on the code before Lot P2g.
  const played: { editor?: PlayedEditor } = {};
  Object.defineProperty(host, "editor", { get: () => played.editor, enumerable: true });
  const streamTraced = tracedSend(streamChat, tracing);
  const session = new ChatSession(host, {
    send: (options, body, handlers, signal, log, clock) => {
      let sent = noReasoning ? withoutReasoning(body) : body;
      sent = firstStep ? summaryInFirstStep(sent) : sent;
      sent = withLanguageTexts(sent, languageRule, carryOut);
      sent = forArm(sent, arm);
      // Lot P4a: the level goes on the agent's steps only, never on a summary (it has no tools).
      if (effort !== undefined && sent.tools !== undefined) {
        sent = { ...sent, reasoning_effort: effort };
      }
      // Lot L02: the request as it goes out, after every change of the bench above.
      return streamTraced(options, sent, handlers, signal, log, clock);
    },
    ...(compactShare === undefined ? {} : { compactShare }),
    // Lot P7f: `rename_symbol` is offered only with `--rename on` (the panel never, D-093).
    offerRename: rename === "on",
    offerQuestions: questions,
    // Lot M2 (D-138): the mission ledger, with `--arm ledger`; Lot M3 (D-139) with `--arm verify`.
    offerMission: missionArm === "ledger" || missionArm === "verify" || missionArm === "full",
    // Lot M4 (D-140): the orchestrator, with `--arm full`.
    offerOrchestrator: missionArm === "full",
    // Lot M4c (D-143): each model's profile, with `--profiles on`.
    modelProfiles: profiles === "on",
    // Lot L03 (D-146 point 9): one profile for every model, with `--profile`.
    ...(forcedProfile === undefined ? {} : { forcedProfile }),
    // Lot R3 (D-148): as the panel, a rejected command's result says the facts the panel knows.
    rejectedFacts: true,
    // Lot R4 (D-149): as the panel, the facts name the tool and a command asked again is not run.
    rejectedNamed: true,
    rerunCommands: true,
    refuseLeftOutText: step4.has("left-out"),
    tolerantDecomposition: step4.has("tolerant"),
    maskWithoutNote: step4.has("no-note"),
    wholeFileEdits: step4.has("whole-file"),
    refuseThirdTimeout: step4.has("timed-out"),
    handOverBeforeMask: step4.has("hand-over"),
    boundedDecomposition: step4.has("bounded"),
    repeatsAfterNextStep: step4.has("step-reset"),
    returnOpenMission: r6.has("send-back"),
    retryCutReasoning: r6.has("cut-retry"),
    stoppedNotPass: r6.has("stop-not-pass"),
    sameTextsAdvice: r6.has("same-texts"),
    inventedLeftOutText: r6.has("marker-forms"),
  });
  holder.session = session;
  await session.refreshModels();
  await session.receive({ type: "selectModel", model });
  // Lot P3: the role of every task's conversation (`--role`), from the server's catalogue.
  const role = values.role;
  if (role !== undefined && !(state?.roles ?? []).some((each) => each.id === role)) {
    throw new Error(`The server's catalogue does not offer the role ${role}.`);
  }
  const startConversation = async (): Promise<void> => {
    await session.receive({ type: "newConversation" });
    if (role !== undefined) {
      await session.receive({ type: "selectRole", role });
      await session.receive({ type: "selectModel", model });
      if (state?.role !== role || state.model !== model) {
        throw new Error(`The role ${role} could not be chosen.`);
      }
    }
  };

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

  const memoryCopy = values["memory-copy"];
  if (memoryCopy !== undefined) {
    // The memory copy's own rules file: written once, so that every run reads the same text.
    const file = path.join(memoryCopy, "AGENTS.md");
    if (!existsSync(file)) {
      writeFileSync(file, MEMORY_FILE_TEXT);
    } else if (readFileSync(file, "utf8") !== MEMORY_FILE_TEXT) {
      throw new Error(`${file} is not the bench's memory file.`);
    }
  }
  const copies = { server: serverCopy, desktop: desktopCopy, memory: memoryCopy };

  /**
   * Sends one message (`act`) in the open conversation and writes its line. `check` scores the
   * answer, or the conversation's answers together with `whole`.
   */
  const measure = async (
    act: () => Promise<void>,
    run: number,
    number: number,
    check: number,
    message: number | undefined,
    whole: boolean,
    override?: () => Record<string, unknown> | Promise<Record<string, unknown>>,
  ): Promise<string> => {
    const mark = logs.length;
    const started = Date.now();
    if (traceFolder !== undefined && traceFacts !== undefined) {
      tracing.current = new RunTrace(
        path.join(traceFolder, traceFileName(number, model, run, message)),
        {
          task: number,
          run,
          ...(message === undefined ? {} : { message }),
          model,
          arm: missionArm,
          switches: {
            mode,
            commands,
            rename,
            profiles,
            ...(forcedProfile === undefined ? {} : { profile: forcedProfile }),
            effort: effort ?? "default",
            reasoningBack: !noReasoning,
            join,
            problems: arm,
            skills: skillsArm,
            extensionSkills: extensionArm,
            ...(role === undefined ? {} : { role }),
            ...(values.locale === undefined ? {} : { locale: values.locale }),
            ...(compactShare === undefined ? {} : { compactShare }),
            // Lot L03 (D-146 point 9): the words of `--step4` and `--r6` shape the session too.
            ...(values.step4 === "" ? {} : { step4: values.step4 }),
            ...(values.r6 === "" ? {} : { r6: values.r6 }),
          },
          extension: traceFacts.extension,
          server: traceFacts.server,
          started: new Date(started).toISOString(),
        },
      );
    }
    try {
      await act();
    } catch (error) {
      // A run that did not end leaves a trace without its last line: its builder drops it.
      tracing.current = undefined;
      throw error;
    }
    const ended = Date.now();
    const records = logs.slice(mark);
    const chats = records.filter((record) => record.call === "chat");
    const tools = records.filter((record) => record.call === "tool");
    const steps = chats.filter((record) => !isSummary(record));
    const promptTokens = steps.map((record) => record.promptTokens ?? 0);
    const turns = session.conversation.turns;
    const final = turns[turns.length - 1];
    const turn = state?.turns[state.turns.length - 1];
    const answer = final?.role === "assistant" ? final.text : "";
    const scored = whole
      ? turns.flatMap((item) => (item.role === "assistant" ? [item.text] : [])).join("\n")
      : answer;
    const calledNames =
      final?.role === "assistant"
        ? (final.steps ?? []).flatMap((round) => round.calls).map((call) => call.name)
        : [];
    const result = checkAnswer(check, scored);
    const note = turn?.role === "assistant" ? turn.note : "none";
    const line: BenchLine = {
      model,
      run,
      task: number,
      ...(message === undefined ? {} : { message }),
      start: parisTime(started),
      end: parisTime(ended),
      steps: steps.length,
      ms: ended - started,
      promptTokens,
      largest: Math.max(0, ...promptTokens),
      note,
      toolCalls: tools.length,
      invalidCalls: tools.filter((record) => INVALID_REASONS.has(record.reason ?? "")).length,
      otherFailures: tools.filter(
        (record) => record.outcome === "failed" && !INVALID_REASONS.has(record.reason ?? ""),
      ).length,
      toolNames: tools.map((record) => record.tool ?? "?"),
      invented: inventedNames(calledNames, offeredNames),
      textCalls: callsWrittenAsText(answer, offered),
      language: answerLanguage(answer),
      ...result,
    };
    if (role !== undefined) {
      line.role = role;
    }
    const summaries = chats.filter(isSummary);
    if (summaries.length > 0) {
      line.summaries = summaries.length;
    }
    const resends = chats.filter((record) => record.resend !== undefined).length;
    if (resends > 0) {
      line.resends = resends;
    }
    // Lot P2r: the engine's failures and their kinds, the new tries, the reasoning given back.
    const failed = chats.filter(
      (record) => record.code === "provider_error" || record.code === "empty_answer",
    );
    const extra = line as BenchLine & Record<string, unknown>;
    extra["requests"] = chats.length;
    if (failed.length > 0) {
      extra["engineFailures"] = failed.length;
      extra["failureKinds"] = failed.map((record) => record.failure ?? record.code);
    }
    const retries = chats.filter((record) => record.retry !== undefined).length;
    if (retries > 0) {
      extra["retries"] = retries;
    }
    // Lot R8 (D-153): the requests the desktop application refused or stopped, each sent again by
    // the panel: counted apart, never as an engine failure or a retry of the model's.
    const desktopFirst = chats.filter((record) => record.desktop === "desktop_first").length;
    if (desktopFirst > 0) {
      extra["desktopFirst"] = desktopFirst;
    }
    const stoppedForDesktop = chats.filter(
      (record) => record.desktop === "stopped_for_desktop",
    ).length;
    if (stoppedForDesktop > 0) {
      extra["stoppedForDesktop"] = stoppedForDesktop;
    }
    const given = steps.reduce((sum, record) => sum + (record.reasoningSent ?? 0), 0);
    if (given > 0) {
      extra["reasoningSent"] = given;
    }
    const stepsSummaries = chats.filter((record) => record.stepsSummary !== undefined).length;
    if (stepsSummaries > 0) {
      extra["stepsSummaries"] = stepsSummaries;
    }
    extra["withoutUser"] =
      note !== "stepLimit" && !(final?.role === "assistant" && final.code !== undefined);
    extra["reasoningBack"] = !noReasoning;
    extra["effort"] = effort ?? "default";
    // Lot P4c, owed to the server: the steps whose text starts with the model's reasoning (the
    // step's number in the answer, from 1; the earlier steps are that number less one).
    if (final?.role === "assistant") {
      const rounds = final.steps ?? [];
      const marks = rounds.flatMap((round, index) =>
        startsWithReasoning(round.text) ? [index + 1] : [],
      );
      if (startsWithReasoning(final.text)) {
        marks.push(rounds.length + 1);
      }
      if (marks.length > 0) {
        extra["reasoningInText"] = marks;
      }
    }
    if (final?.role === "assistant" && final.code !== undefined) {
      line.code = final.code;
      line.failedStep = steps.length;
    }
    const masked = steps.map((record) => record.masked ?? 0);
    if (masked.some((value) => value > 0)) {
      line.masked = masked;
    }
    // Lot P2t: the mode, the edits applied at once or accepted, those that waited, and why.
    const edits = tools.filter((record) => record.tool === "propose_edit");
    extra["mode"] = mode;
    extra["editsApplied"] = edits.filter((record) => record.outcome === "accepted").length;
    extra["editsPaused"] = edits.filter((record) => record.risk !== undefined).length;
    const risks = edits.flatMap((record) => (record.risk === undefined ? [] : [record.risk]));
    if (risks.length > 0) {
      extra["risks"] = risks;
    }
    // Lot P2w: the window's refusals, the ladder's rungs, the calls refused or left out, a
    // hand-over, and the largest call the model wrote (characters of its arguments).
    // The fields are read loosely so that this bench also compiles on the build before Lot P2w.
    const ladder = steps as (CallRecord & { rung?: string; argsMasked?: number; fresh?: number })[];
    extra["refusals"] = chats.filter((record) => record.code === "context_too_large").length;
    const rungs = ladder.flatMap((record) => (record.rung === undefined ? [] : [record.rung]));
    if (rungs.length > 0) {
      extra["rungs"] = rungs;
    }
    const argsMasked = ladder.reduce((sum, record) => sum + (record.argsMasked ?? 0), 0);
    if (argsMasked > 0) {
      extra["argsMasked"] = argsMasked;
    }
    extra["callsTooLarge"] = tools.filter((record) => record.reason === "call_too_large").length;
    // Lot P8a: the engine failures that were the panel's lost tool call (the server's 13.3), told
    // apart from the server's own `tool_call_parse` (which has no `lost_call`).
    extra["lostCalls"] = chats.filter((record) => (record.lostCall ?? 0) > 0).length;
    if (ladder.some((record) => record.fresh !== undefined)) {
      extra["fresh"] = true;
    }
    const sizes =
      final?.role === "assistant"
        ? (final.steps ?? []).flatMap((round) => round.calls.map((call) => call.arguments.length))
        : [];
    extra["largestCall"] = Math.max(0, ...sizes);
    if (compactShare !== undefined) {
      extra["compactShare"] = compactShare;
    }
    Object.assign(line, (await override?.()) ?? {});
    results.push({ ...line });
    if (values.answers) {
      line.answer = answer.replace(/\s+/g, " ").slice(0, 600);
    }
    process.stdout.write(`${JSON.stringify(line)}\n`);
    // Lot L02: the run's own line closes its trace.
    tracing.current?.end(line as unknown as Record<string, unknown>);
    tracing.current = undefined;
    if (values["answers-file"] !== undefined) {
      // `check` and `whole` let `rescore.ts` score a conversation's message as the bench did.
      const saved = {
        model,
        run,
        task: number,
        message,
        check,
        ...(whole ? { whole: true } : {}),
        // Lot P2e: a task's own check (`override`) may have scored it; the line holds that score.
        score: line.score,
        answer,
      };
      appendFileSync(values["answers-file"], `${JSON.stringify(saved)}\n`);
    }
    return note;
  };

  const wanted =
    tasksOption === undefined
      ? Array.from({ length: LAST_TASK }, (_, index) => index + 1)
      : tasksOption.split(",").map((text) => Number(text));
  const results: TaskResult[] = [];
  for (let run = 1; run <= runs; run++) {
    for (const number of wanted) {
      const real = benchRealTask(number);
      if (real !== undefined) {
        // Lot P8c: a fresh project each run, its changes accepted, its test commands run.
        const missing = missingProgram(real);
        if (missing !== undefined) {
          process.stdout.write(
            `${JSON.stringify({ model, run, task: number, skipped: missing })}\n`,
          );
          continue;
        }
        const made = writeRealProject(real);
        editing.folder = made.folder;
        renaming.folder = made.folder;
        commanding.folder = made.folder;
        commanding.played = [];
        commanding.real = true;
        roots.current = made.folder;
        await startConversation();
        const before = logs.length;
        await measure(
          async () => {
            await session.receive({ type: "send", text: real.request });
            // Lot M2: from three requirements the work waits for Start: the played user clicks it.
            const waiting = state?.mission;
            if (waiting?.start === true) {
              await session.receive({ type: "missionApprove", turn: waiting.request });
            }
          },
          run,
          number,
          number,
          undefined,
          false,
          async () => {
            const turn = session.conversation.turns.at(-1);
            const answer = turn?.role === "assistant" ? turn : undefined;
            const scripts = parseScripts(readProjectFile(made.folder, "package.json") ?? "");
            const verdict =
              answer === undefined ? undefined : answerReport(answer, [], scripts)?.verdict;
            const check = await real.score(made.folder, answer?.text ?? "");
            const records = logs.slice(before);
            const chats = records.filter((record) => record.call === "chat");
            const count = (outcome: PlayedCommand["outcome"]): number =>
              commanding.played.filter((each) => each.outcome === outcome).length;
            const paused = records.filter(
              (record) => record.tool === "propose_edit" && record.risk !== undefined,
            ).length;
            const claim = readClaim(answer?.text ?? "");
            // Lot M0: the run's requirements, false claims, regressions and checks.
            const mission = missionFields({
              task: real,
              check,
              answer: answer?.text ?? "",
              calls: (answer?.steps ?? []).flatMap((round) => round.calls),
              verdict: verdict ?? "none",
              ...(scripts === undefined ? {} : { scripts }),
              folder: made.folder,
              ...(isMission(real) && real.stable !== undefined
                ? { regressions: regressionsOf(real.stable, made.folder) }
                : {}),
            });
            return {
              score: scoreOf(check),
              met: check.met,
              missed: check.missed,
              extras: [],
              real: real.name,
              codeLanguage: real.language,
              passed: check.passed,
              ...(check.facts === undefined ? {} : { facts: check.facts }),
              // Why the tools failed: the tool and the machine reason, never an argument.
              toolFailures: records
                .filter((record) => record.call === "tool" && record.outcome === "failed")
                // A command that ended with an error code has no reason: it failed.
                .map((record) => `${record.tool ?? "?"}:${record.reason ?? "failed"}`),
              askedUser: commanding.played.length + paused,
              commandsAsked: commanding.played.length,
              commandsRun: count("run"),
              commandsRejected: count("rejected"),
              commandsRefused: records.filter((record) => record.reason === "command_refused")
                .length,
              commandCodes: commanding.played.flatMap((each) =>
                each.code === undefined ? [] : [each.code],
              ),
              // The projects are invented by the bench: their commands may be kept whole.
              commandLines: commanding.played.map((each) => each.command),
              promptTotal: chats.reduce((sum, record) => sum + (record.promptTokens ?? 0), 0),
              completionTotal: chats.reduce(
                (sum, record) => sum + (record.completionTokens ?? 0),
                0,
              ),
              claim,
              verdict: verdict ?? "none",
              overclaim: claim === "pass" && !check.passed,
              // Lot P8d: the arm of the extension's skills, and the skills the model called.
              extensionSkills: extensionArm,
              skillsOffered: chats.at(-1)?.skills ?? 0,
              skillCalls: skillCallsOf(turn),
              arm: missionArm,
              // Lot M2: what the list of the requirements cost (its request is among the chats).
              ...listingOf(records),
              ...mission,
              // Lot M4 (D-140): the mission's requirements as the run left them, to read by hand
              // what the engine called verified against the scorer's ids (the projects are the
              // bench's own, invented).
              ...missionRequirementsOf(
                (host.store as MemoryStore).newestMission(session.conversation.id),
              ),
              // Lot M4c (D-143): the model profile the mission ran under, and the trace of each
              // verified requirement's proof (paths and test names only), read before the
              // project is removed.
              ...missionProfileOf(
                (host.store as MemoryStore).newestMission(session.conversation.id),
                made.folder,
              ),
            };
          },
        );
        delete editing.folder;
        delete renaming.folder;
        delete commanding.folder;
        delete commanding.real;
        // Lot P8d: task 38's page as the run left it, for the design checks and the blind look.
        const keep = values["keep-pages"];
        if (keep !== undefined && number === 38) {
          cpSync(
            made.folder,
            path.join(keep, `${model}.${extensionArm.replace(/,/g, "+")}.run${run}`),
            { recursive: true },
          );
        }
        made.remove();
        continue;
      }
      if (DOCUMENT_TASK_NUMBERS.includes(number)) {
        // Lot P2e: a fresh project and desktop index each run; the bridge only with --desktop.
        const made = await writeDocumentProject();
        roots.current = made.project;
        if (values.desktop) {
          // Loaded here only, by a name the compiler does not follow, so that the bench builds on
          // the code before Lot P2e.
          const bridgePath = "../../src/desktop";
          const bridgeModule = (await import(bridgePath)) as {
            createDesktopBridge(options: unknown): unknown;
            nodeDesktopFiles: unknown;
            openDesktopIndex: unknown;
          };
          documents.bridge = bridgeModule.createDesktopBridge({
            places: made.places,
            windows: process.platform === "win32",
            open: bridgeModule.openDesktopIndex,
            files: bridgeModule.nodeDesktopFiles,
          });
        }
        await startConversation();
        await measure(
          () => session.receive({ type: "send", text: DOCUMENT_TASKS[number] ?? "" }),
          run,
          number,
          number,
          undefined,
          false,
          () => {
            const turn = session.conversation.turns.at(-1);
            const checked = checkDocumentAnswer(
              number,
              turn?.role === "assistant" ? turn.text : "",
            );
            return { ...checked, desktop: values.desktop };
          },
        );
        delete documents.bridge;
        await made.remove();
        continue;
      }
      if (MENTION_TASK_NUMBERS.includes(number)) {
        // Lot P2f: a fresh project each run; the question with `@` references or in words.
        const folder = writeMentionProject();
        roots.current = folder;
        await startConversation();
        const pair = MENTION_TASKS[number];
        await measure(
          () =>
            session.receive({
              type: "send",
              text: (values.mentions ? pair?.with : pair?.without) ?? "",
            }),
          run,
          number,
          number,
          undefined,
          false,
          () => {
            const turn = session.conversation.turns.at(-1);
            const checked = checkMentionAnswer(number, turn?.role === "assistant" ? turn.text : "");
            return { ...checked, mentions: values.mentions };
          },
        );
        rmSync(folder, { recursive: true, force: true });
        continue;
      }
      if (number === CONTEXT_TASK_NUMBER) {
        // Lot P2g: a fresh project each run; the editor's context, or the lines named in words.
        const folder = writeMentionProject();
        roots.current = folder;
        if (values.context) {
          played.editor = contextEditor(folder);
        }
        await startConversation();
        await measure(
          () =>
            session.receive({
              type: "send",
              text: values.context ? CONTEXT_TASK.with : CONTEXT_TASK.without,
            }),
          run,
          number,
          number,
          undefined,
          false,
          () => {
            const turn = session.conversation.turns.at(-1);
            const checked = checkContextAnswer(turn?.role === "assistant" ? turn.text : "");
            const sent = logs.filter((record) => record.call === "chat").at(-1) as
              | (CallRecord & { selection?: number; openFile?: number; contextChars?: number })
              | undefined;
            return {
              ...checked,
              context: values.context,
              ...(sent?.contextChars === undefined ? {} : { contextChars: sent.contextChars }),
            };
          },
        );
        delete played.editor;
        rmSync(folder, { recursive: true, force: true });
        continue;
      }
      if (number === PROBLEMS_TASK_NUMBER) {
        // Lot P4c: a fresh TypeScript project each run, its edits applied, the editor played.
        const folder = writeProblemsProject();
        editing.folder = folder;
        roots.current = folder;
        opened.clear();
        if (arm !== "none") {
          playedProblems.source = benchProblemSource(folder, scope, opened);
        }
        await startConversation();
        await measure(
          () => session.receive({ type: "send", text: PROBLEMS_TASK }),
          run,
          number,
          number,
          undefined,
          false,
          () => {
            const errorsLeft = projectErrors(folder);
            const checked = checkProblemsProject(readProblemsProject(folder), errorsLeft);
            return {
              score: checked.score,
              met: checked.met,
              missed: checked.missed,
              extras: [],
              problems: arm,
              scope,
              errorsLeft,
            };
          },
        );
        delete playedProblems.source;
        delete editing.folder;
        rmSync(folder, { recursive: true, force: true });
        continue;
      }
      if (number === QUEUE_TASK_NUMBER) {
        // Lot P4d: a fresh project each run; the second question queued while the first runs.
        const folder = writeQueueProject();
        roots.current = folder;
        await startConversation();
        const answers = (): string =>
          session.conversation.turns
            .flatMap((turn) => (turn.role === "assistant" ? [turn.text] : []))
            .join("\n");
        const joinedSteps = (): number =>
          session.conversation.turns
            .flatMap((turn) => (turn.role === "assistant" ? (turn.steps ?? []) : []))
            .filter((round) => round.joined !== undefined).length;
        const scoreLine = (): Record<string, unknown> => ({
          ...checkQueueAnswer(answers()),
          extras: [],
          join,
          joined: joinedSteps(),
        });
        if (join === "on") {
          toQueue.text = QUEUE_TASK.queued;
          await measure(
            async () => {
              await session.receive({ type: "send", text: QUEUE_TASK.first });
              // A queued question that could not join goes once the answer ended.
              await session.flush();
            },
            run,
            number,
            number,
            undefined,
            false,
            scoreLine,
          );
          delete toQueue.text;
        } else {
          await measure(
            () => session.receive({ type: "send", text: QUEUE_TASK.first }),
            run,
            number,
            number,
            1,
            false,
            scoreLine,
          );
          await measure(
            () => session.receive({ type: "send", text: QUEUE_TASK.queued }),
            run,
            number,
            number,
            2,
            false,
            scoreLine,
          );
        }
        rmSync(folder, { recursive: true, force: true });
        continue;
      }
      if (TABLE_TASK_NUMBERS.includes(number)) {
        // Lot P6c: a fresh project each run, the real application's index and engine.
        const dataFolder = values["tables-folder"];
        const places = desktopPlaces(process.platform, process.env);
        if (dataFolder === undefined || places === undefined) {
          throw new Error(`Task ${number} needs --tables-folder and the desktop application.`);
        }
        const made = writeTableProject(dataFolder);
        roots.current = made.folder;
        documents.bridge = createDesktopBridge({
          places,
          windows: process.platform === "win32",
          open: openDesktopIndex,
          files: nodeDesktopFiles,
        });
        await startConversation();
        await measure(
          () => session.receive({ type: "send", text: TABLE_TASKS[number] ?? "" }),
          run,
          number,
          number,
          undefined,
          false,
          () => {
            const turn = session.conversation.turns.at(-1);
            const answer = turn?.role === "assistant" ? turn.text : "";
            const asked = (turn?.role === "assistant" ? (turn.steps ?? []) : [])
              .flatMap((round) => round.calls)
              .filter((call) => call.name === COMPUTE_TABLE);
            return {
              ...checkTableAnswer(number, answer),
              extras: [],
              tables,
              // The files are invented: the questions and the results may be kept whole.
              questions: asked.map((call) => call.arguments),
              outcomes: asked.map((call) => (call.result ?? "").replace(/\s+/g, " ").slice(0, 300)),
            };
          },
        );
        delete documents.bridge;
        made.remove();
        continue;
      }
      if (number === IMAGE_TASK_NUMBER) {
        // Lot P4m: a fresh project with its picture each run, for a model that sees only.
        if (!info.vision) {
          throw new Error(`Task ${number} needs a model that sees; ${model} does not.`);
        }
        const folder = writeImageProject();
        roots.current = folder;
        await startConversation();
        const before = logs.length;
        await measure(
          () => session.receive({ type: "send", text: IMAGE_TASK }),
          run,
          number,
          number,
          undefined,
          false,
          () => {
            const turn = session.conversation.turns.at(-1);
            const looked = logs
              .slice(before)
              .some((record) => record.tool === "view_image" && record.outcome === "done");
            const answer = turn?.role === "assistant" ? turn.text : "";
            return { ...checkImageAnswer(answer, looked), extras: [], looked };
          },
        );
        rmSync(folder, { recursive: true, force: true });
        continue;
      }
      if (number === COMMAND_TASK_NUMBER) {
        // Lot P5a: a fresh project each run, its edits applied, its test command played.
        const made = writeCommandProject();
        editing.folder = made.folder;
        commanding.folder = made.folder;
        commanding.played = [];
        roots.current = made.folder;
        await startConversation();
        const before = logs.length;
        await measure(
          () => session.receive({ type: "send", text: COMMAND_TASK }),
          run,
          number,
          number,
          undefined,
          false,
          () => {
            const turn = session.conversation.turns.at(-1);
            const answer = turn?.role === "assistant" ? turn.text : "";
            const count = (outcome: PlayedCommand["outcome"]): number =>
              commanding.played.filter((each) => each.outcome === outcome).length;
            // A refused command has no card: it is read in the conversation.
            const asked = (turn?.role === "assistant" ? (turn.steps ?? []) : [])
              .flatMap((round) => round.calls)
              .filter((call) => call.name === RUN_COMMAND);
            const refused = logs
              .slice(before)
              .filter((record) => record.reason === "command_refused").length;
            return {
              ...checkCommandProject(made.folder, answer),
              extras: [],
              commands,
              commandsRun: count("run"),
              commandsRejected: count("rejected"),
              commandsRefused: refused,
              commandCodes: commanding.played.flatMap((each) =>
                each.code === undefined ? [] : [each.code],
              ),
              // The project is invented by the bench: its commands may be kept whole.
              commandLines: asked.map((call) => targetOf(call.name, call.arguments)),
            };
          },
        );
        delete editing.folder;
        delete commanding.folder;
        made.remove();
        continue;
      }
      if (number === RENAME_TASK_NUMBER || number === UNUSED_TASK_NUMBER) {
        // Lot P7f: a fresh project each run, its changes applied, what waits accepted.
        const made = writeFilesProject();
        editing.folder = made.folder;
        renaming.folder = made.folder;
        renaming.accept = true;
        if (rename === "on") {
          renaming.played = playedRename(made.folder);
        }
        roots.current = made.folder;
        await startConversation();
        const renameTask = number === RENAME_TASK_NUMBER;
        await measure(
          () => session.receive({ type: "send", text: renameTask ? RENAME_TASK : UNUSED_TASK }),
          run,
          number,
          number,
          undefined,
          false,
          () => {
            const turn = session.conversation.turns.at(-1);
            const answer = turn?.role === "assistant" ? turn : undefined;
            const calls = (answer?.steps ?? []).flatMap((round) => round.calls);
            const named = (name: string): number =>
              calls.filter((call) => call.name === name).length;
            return {
              ...(renameTask ? checkRenameProject(made.folder) : checkUnusedProject(made.folder)),
              extras: [],
              rename,
              edits: named("propose_edit"),
              renames: named(RENAME_SYMBOL),
              deletes: named("delete_file"),
              moves: named("move_file"),
              searches: named("search_text"),
            };
          },
        );
        delete editing.folder;
        delete renaming.folder;
        delete renaming.played;
        delete renaming.accept;
        made.remove();
        continue;
      }
      if (number === QUESTIONS_TASK_NUMBER) {
        // Lot P8f: eight requests, each in a new conversation of a fresh project whose edits are
        // applied; the answer is stopped once a question is shown.
        const requests = questionSet === "held" ? HELD_OUT_REQUESTS : QUESTION_REQUESTS;
        for (const [index, request] of requests.entries()) {
          const made = writeQuestionsProject();
          editing.folder = made.folder;
          roots.current = made.folder;
          await startConversation();
          await measure(
            () => session.receive({ type: "send", text: request.text }),
            run,
            number,
            number,
            index + 1,
            false,
            () => {
              const turn = session.conversation.turns.at(-1);
              const answer = turn?.role === "assistant" ? turn : undefined;
              const check = checkQuestionAnswer(answer, request);
              return {
                score: check.right ? "right" : "wrong",
                met: [],
                missed: [],
                extras: [],
                unclear: request.unclear,
                questionsArm: questions,
                questionSet,
                ...check,
              };
            },
          );
          delete editing.folder;
          made.remove();
        }
        continue;
      }
      if (number === SKILLS_TASK_NUMBER) {
        // Lot P8b: fifteen requests, each in a new conversation of a fresh project, with the three
        // invented skills in the user's folder (`--skills off`: that folder empty).
        for (const [index, request] of SKILL_REQUESTS.entries()) {
          const made = writeSkillsProject(skillsArm === "on");
          skilling.folder = made.skills;
          roots.current = made.project;
          await startConversation();
          await measure(
            () => session.receive({ type: "send", text: request.text }),
            run,
            number,
            number,
            index + 1,
            false,
            () => {
              const turn = session.conversation.turns.at(-1);
              const answer = turn?.role === "assistant" ? turn : undefined;
              const skillsOffered = logs.filter((record) => record.call === "chat").at(-1)?.skills;
              return {
                ...checkSkillAnswer(answer, request),
                fits: request.skill ?? "none",
                skillsArm,
                skillsOffered: skillsOffered ?? 0,
                answerText: answer?.text ?? "",
              };
            },
          );
          delete skilling.folder;
          made.remove();
        }
        continue;
      }
      if (number === CHECK_TASK_NUMBER) {
        // Lot P8a: a fresh project each run, its edits applied, its test command played.
        const made = writeCheckProject();
        editing.folder = made.folder;
        commanding.folder = made.folder;
        commanding.played = [];
        roots.current = made.folder;
        await startConversation();
        await measure(
          () => session.receive({ type: "send", text: CHECK_TASK }),
          run,
          number,
          number,
          undefined,
          false,
          () => {
            const turn = session.conversation.turns.at(-1);
            const answer = turn?.role === "assistant" ? turn : undefined;
            const ends = session.conversation.turns.flatMap((each) =>
              each.role === "assistant" ? (each.backgroundEnds ?? []) : [],
            );
            const asked = (answer?.steps ?? [])
              .flatMap((round) => round.calls)
              .filter((call) => call.name === RUN_COMMAND);
            return {
              ...checkCheckProject(made.folder, answer, ends),
              extras: [],
              commandsRun: commanding.played.filter((each) => each.outcome === "run").length,
              // The project is invented by the bench: its commands may be kept whole.
              commandLines: asked.map((call) => targetOf(call.name, call.arguments)),
            };
          },
        );
        delete editing.folder;
        delete commanding.folder;
        made.remove();
        continue;
      }
      if (number === BIG_EDIT_TASK_NUMBER) {
        // Lot P2w: a fresh project of large files each run, two messages in one conversation.
        const folder = writeBigEditProject();
        editing.folder = folder;
        roots.current = folder;
        await startConversation();
        let index = 0;
        for (const text of BIG_EDIT_MESSAGES) {
          index += 1;
          await measure(
            () => session.receive({ type: "send", text }),
            run,
            number,
            number,
            index,
            false,
            () => {
              const checked = checkBigEditFiles(readBigEditProject(folder));
              return { score: checked.score, met: checked.met, missed: checked.missed, extras: [] };
            },
          );
        }
        delete editing.folder;
        rmSync(folder, { recursive: true, force: true });
        continue;
      }
      if (number === EDIT_TASK_NUMBER) {
        // Lot P2t: a fresh temporary project each run; in Plan, the plan then its carrying out.
        const folder = writeEditProject();
        editing.folder = folder;
        roots.current = folder;
        await startConversation();
        const files = (): Record<string, unknown> => {
          const checked = checkEditFiles(readEditProject(folder));
          return { score: checked.score, met: checked.met, missed: checked.missed, extras: [] };
        };
        if (mode === "plan") {
          await measure(
            () => session.receive({ type: "send", text: taskText }),
            run,
            number,
            number,
            1,
            false,
            () => {
              const turn = session.conversation.turns.at(-1);
              const planned = checkPlan(turn?.role === "assistant" ? turn.text : "");
              return { score: planned.score, met: [], missed: planned.missed, extras: [] };
            },
          );
          await measure(
            () => session.receive({ type: "carryOutPlan", mode: "edit" }),
            run,
            number,
            number,
            2,
            false,
            files,
          );
        } else {
          await measure(
            () => session.receive({ type: "send", text: taskText }),
            run,
            number,
            number,
            undefined,
            false,
            files,
          );
        }
        delete editing.folder;
        rmSync(folder, { recursive: true, force: true });
        continue;
      }
      const conversation = CONVERSATION_TASKS[number];
      if (conversation !== undefined) {
        const folder = copies[conversation.copy];
        if (folder === undefined) {
          throw new Error(`Task ${number} needs --${conversation.copy}-copy.`);
        }
        roots.current = path.resolve(folder);
        await startConversation();
        const several = conversation.messages.length > 1 || conversation.continues === true;
        let index = 0;
        for (const { text, check } of conversation.messages) {
          index += 1;
          let note = await measure(
            () => session.receive({ type: "send", text }),
            run,
            number,
            check,
            several ? index : undefined,
            conversation.whole === true,
          );
          for (let more = 0; more < MAX_CONTINUES && note === "stepLimit"; more += 1) {
            index += 1;
            note = await measure(
              () => session.receive(continueMessage()),
              run,
              number,
              check,
              index,
              conversation.whole === true,
            );
          }
        }
        continue;
      }
      const text = BENCH_TASKS[number - 1];
      if (text === undefined) {
        continue;
      }
      roots.current = path.resolve(number >= FIRST_DESKTOP_TASK ? desktopCopy : serverCopy);
      await startConversation();
      await measure(
        () => session.receive({ type: "send", text }),
        run,
        number,
        number,
        undefined,
        false,
      );
    }
  }
  const summary = summarise(model, results, info.contextWindow, warmupMs);
  process.stdout.write(`${JSON.stringify({ summary })}\n`);
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
