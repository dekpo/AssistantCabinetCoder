/**
 * The chat panel's logic, against an injected host, so it needs no editor: the open conversation,
 * the saved ones, the model list, one request at a time, the stop, and what the webview is told.
 * The conversation lives here, in the extension; the webview only draws what it receives and is
 * redrawn from here when it is shown again. Conversations are saved through the store (decision
 * D-027); nothing of them reaches the log, which gets codes, durations and counts only.
 */
import { MAX_STEPS, runAgent, type AgentDriver, type AgentEnd } from "./agent";
import {
  MAX_CLAIM_RETRIES,
  allowedNames,
  changedPathsOf,
  claimsAnything,
  compareClaims,
  correctionText,
  foundNoTest,
  isAppliedChange,
  isContradiction,
  namesWord,
  readClaims,
  type ClaimFault,
  type SeenCheck,
  type SeenChecks,
} from "./claims";
import {
  STATUS_EVERY_MS,
  WindowLine,
  busyPause,
  desktopPause,
  streamChat,
  type ChatResult,
  type ServerPhase,
} from "./chat";
import {
  changePlaces,
  decideChange,
  fileChanges,
  fileGroups,
  isReviewable,
  placeNow,
  reviewedEdit,
  setReviewedText,
  startReview,
  type FileChanges,
  type Review,
} from "./changes";
import {
  getAgents,
  getHealth,
  type HealthFacts,
  getModels,
  getStatus,
  type ClientOptions,
  type ModelsResult,
} from "./client";
import {
  choosableLevels,
  modelMenu,
  runtimeLooksDown,
  listedStartModel,
  startModel,
  type RangeEntry,
  type ReasoningCard,
} from "./models";
import { codeOf, isDesktopReason, type FailureReason } from "./codes";
import {
  BACKGROUND_AFTER_MS,
  BACKGROUND_FULL_RESULT,
  BackgroundDesk,
  COMMAND_OUTPUT,
  COMMAND_TIME_LIMIT_MS,
  CommandTurns,
  NO_SUCH_BACKGROUND_RESULT,
  asksForTerminals,
  backgroundResult,
  commandOutputResult,
  terminalEntry,
  terminalInsert,
  terminalOf,
  terminalReferences,
  type BackgroundEnd,
  type BackgroundEntry,
  type UserTerminal,
  type UserTerminals,
  MAX_TERMINAL_NAME_CHARS,
  INTERRUPTED_COMMAND_RESULT,
  NO_TERMINAL_RESULT,
  OutputKeeper,
  REFUSED_RESULTS,
  REJECTED_COMMAND_RESULT,
  RUN_COMMAND,
  rejectedCommandResult,
  canBeListed,
  cleanOutput,
  commandResult,
  definitionFile,
  judgeCommand,
  listedAs,
  powershellEnd,
  maskedCommandResult,
  oddCharacters,
  outputOfResult,
  parseListed,
  stateOfEnd,
  withListed,
  type AskReason,
  type CommandEnd,
  type CommandJudgement,
  type CommandRunner,
  type ListedCommand,
  type RunningCommand,
  HOOK_TIME_LIMIT_MS,
  HookFailures,
  hookEndOf,
  hookSection,
  hooksInResult,
  hooksOf,
  withHook,
  type HookRun,
} from "./commands";
import type { DesktopBridge } from "./desktop";
import {
  COMMAND_NOTE,
  addBackgroundEnds,
  addNote,
  backgroundWithoutEnd,
  addRoundTime,
  addTimings,
  beginTurn,
  closeInterrupted,
  closeOpenCalls,
  commandRanAfter,
  earlierRun,
  ranCommand,
  rerunResult,
  TIMED_OUT_TWICE_RESULT,
  stopsOf,
  timedOutAcrossResult,
  cutConversation,
  finishAnswer,
  forkConversation,
  imageCounts,
  imagesOf,
  maskToFit,
  maskedAgentRequest,
  MAX_IMAGES_PER_REQUEST,
  newConversation,
  nextImageName,
  noteOf,
  pendingAnswer,
  recordCalls,
  requestBody,
  requestChars,
  roundCount,
  titleFrom,
  userTitle,
  type AssistantTurn,
  type ChatBody,
  type CheckpointNote,
  type Conversation,
  type MentionRecord,
  type RawToolCall,
  type RequestImages,
  type RequestShape,
  type ResultsCut,
  type RoundFocus,
  type ToolStep,
  type Turn,
} from "./conversation";
import {
  FINISH_REQUIREMENT,
  FINISH_REQUIREMENT_DEFINITION,
  NO_FOCUS_RESULT,
  askText,
  focusText,
  isOrchestrated,
  readFinish,
  runMission,
  wantsFreshWindow,
  type Finish,
  type MissionDriver,
} from "./orchestrator";
import type { NoServerReason } from "./discovery";
import { sortSummaries, summaryOf, type ConversationSummary } from "./history";
import { LOG_RUNGS, toolNamesForLog, type CallRecord } from "./log";
import { afterDraft } from "./dictation";
import {
  contextFor,
  contextRecord,
  sameFile,
  selectionLimitChars,
  type ContextPlace,
  type ContextSettings,
  type EditorChoice,
  type EditorFacts,
} from "./editorcontext";
import { isGitIgnored, searchMenu, walkSource, type FileSource, type MenuRules } from "./fileindex";
import {
  MAX_MARKED,
  appendToDraft,
  contextCounts,
  gaveContent,
  insideAny,
  pathFromUri,
  referencesFor,
  workingPath,
  inspectMention,
  instructionRecords,
  MENU_ITEMS,
  markedRecords,
  mentionBudget,
  mentionCounts,
  parseMentions,
  planMentions,
  uniqueMentions,
  viewMentions,
  type Inspected,
  type MentionBudget,
  type MentionPlan,
  type PlannedImage,
} from "./mentions";
import {
  canJoin,
  startsCommand,
  checkSize,
  guardTokens,
  notWhole,
  queuedText,
  recordParts,
  withoutInvisible,
  type SizeCheck,
  type SizePart,
} from "./composer";
import {
  AGENT_PANEL,
  HOOK_PANEL,
  describeHook,
  BACKGROUND_FULL_NOTE,
  BACKGROUND_PANEL_NOTES,
  CHANGE_PANEL,
  DICTATION_PANEL,
  QUESTION_PANEL,
  CHECKPOINT_PANEL,
  COMMAND_ASK_NOTES,
  COMMAND_INTERRUPTED_NOTE,
  COMMAND_PANEL,
  COMMAND_REFUSED_NOTES,
  COMPOSER_PANEL,
  EDITOR_PANEL,
  MENTION_PANEL,
  MODE_PANEL,
  MODEL_PANEL,
  PANEL,
  REVIEW_EDITOR,
  PROGRESS_PANEL,
  RISK_NOTES,
  FILE_OPERATION_NOTES,
  ROLE_PANEL,
  SERVER_PANEL,
  TABLE_PANEL,
  TABS_PANEL,
  TOOL_NOTES,
  describeInLine,
  describeTimings,
  describeWaitingModel,
  describeWritingChange,
  describeCheckpointNote,
  describeBackgroundEnd,
  describeBackgrounded,
  describeCommandEnd,
  describeLastCommand,
  describeClaims,
  describeOpen,
  CLAIMS_PANEL,
  describeMission,
  describeFocus,
  describeGate,
  ORCHESTRATOR_PANEL,
  LEDGER_DOCUMENT,
  MISSION_PANEL,
  PROFILE_PANEL,
  VERIFY_PANEL,
  REQUIREMENT_STATE_WORDS,
  describeReport,
  describeTerminalMark,
  describeTerminalRow,
  TERMINAL_MISSING_MARK,
  describeUndoAll,
  describeWorked,
  describeCode,
  describeFailedEdits,
  describeFailure,
  describeLicence,
  describeMemory,
  describeUserRules,
  CODE_PANEL,
  ACCESS_PANEL,
  MEMORY_PANEL,
  describePlanDocument,
  describeSkills,
  describeNoModels,
  describeNoServer,
  describeOverflow,
  describeRefusedEdits,
  describeTableCut,
  describeTableDoubts,
  describeTableSource,
  REPOSITORY_PANEL,
  WEB_NOTES,
  WEB_PANEL,
  SEARCH_PANEL,
  describeSearch,
  PROGRAM_PANEL,
  describeProgramCall,
  describeProgramEnd,
  describePageRead,
  describeEarlierCopy,
  describeUnopened,
  TABLES_MISSING,
  describeResends,
  describeChangePlace,
  describeReview,
  describeRetries,
  describeRuntimeDown,
  describeSummary,
} from "./messages";
import {
  DEFAULT_ANSWER_LANGUAGE,
  answerLanguageCode,
  answerLanguageOf,
  languageSentence,
} from "./language";
import type { ServerEdition } from "./platform";
import {
  MEMORY_FILES,
  looksSecret,
  memoryLimitChars,
  readProjectMemory,
  rememberedLine,
  rememberedText,
  userRulesLimitChars,
  userRulesOf,
  withRemembered,
  withRules,
  type ProjectMemory,
  type RememberPlace,
  type UserRules,
} from "./memory";
import {
  EMPTY_CATALOGUE,
  filterTools,
  roleLimitChars,
  rolePrompt,
  roleTools,
  withRole,
  type Role,
  type RoleCatalogue,
} from "./roles";
import {
  CODE_ACTIONS,
  DEFAULT_MODE,
  appliedEdit,
  appliedEditChars,
  appliesAtOnce,
  boundCheckpoints,
  deletedFile,
  digestOf,
  editRisk,
  isAsBefore,
  keepable,
  movedFile,
  pathRisk,
  planRecordUndo,
  renamedFile,
  rewindOrder,
  withHookChange,
  type AppliedEdit,
  type CheckpointAction,
  type EditRisk,
  type Mode,
  type SavedEdit,
} from "./modes";
import {
  HANDOVER_LEAD,
  KEEP_EXCHANGES,
  MAX_SUMMARY_CHARS,
  SUMMARY_SHARE,
  handOver,
  isHandOver,
  latestSummary,
  stepsSummaryCut,
  stepsSummaryRequestBody,
  summaryCut,
  summaryRequestBody,
  transcript,
} from "./summary";
import {
  MAX_ATTACHMENTS,
  MAX_DROPPED,
  MAX_MESSAGE_CHARS,
  MAX_QUEUED_MESSAGES,
  parseWebviewMessage,
  type BackgroundClick,
  type ChangeClick,
  type CommandClick,
  type SendOptions,
  type ViewBackground,
  type HostMessage,
  type ImageData,
  type Phase,
  type ProgressDisplay,
  type ToolIcon,
  type ViewCall,
  type ViewCommand,
  type ViewEditorContext,
  type ViewFileChanges,
  type ViewReview,
  type ViewImage,
  type ViewMenuItem,
  type ViewMention,
  type ViewMission,
  type ViewRound,
  type ViewState,
  type ViewQuestion,
  type ViewTable,
  type ViewTurn,
  type WebviewMessage,
} from "./protocol";
import type { LanguageService } from "./navigation";
import {
  PROBLEMS_SETTLE_MS,
  PROBLEMS_WAIT_MS,
  fixComposerText,
  problemToFix,
  type EditorProblem,
  type ProblemSource,
} from "./problems";
import { conversationMarkdown, exitCodeOf, exportDay, exportFileName } from "./export";
import { colouredBlocks } from "./highlight";
import { renderBlocks } from "./render";
import {
  answerReport,
  checkKindOf,
  isLostToolCall,
  isUnchecked,
  newestChecks,
  offeredTools,
  parseScripts,
  type Check,
  type ProjectScripts,
} from "./report";
import {
  FAILED_COPY_LEAD,
  NOT_AN_ADDRESS_RESULT,
  OPEN_REPOSITORY,
  REJECTED_COPY_RESULT,
  copyCommand,
  copyDay,
  openedPrompt,
  openedResult,
  parseRepositoryAddress,
  repositoryRoot,
  type RepositoryLibrary,
} from "./repositories";
import {
  MAX_DECOMPOSITION_TRIES,
  MISSION_START_TEXT,
  MISSION_WAITING_TEXT,
  approveMission,
  coverSentence,
  cutMissions,
  DECOMPOSITION_MAX_TOKENS,
  decompositionBody,
  deferRequirement,
  endMission,
  evidenceLine,
  ledgerDocument,
  ledgerKey,
  lowestLevel,
  markImplemented,
  missionLimitChars,
  missionStateText,
  newMission,
  readDecomposition,
  readLedgerEdit,
  rewindMissions,
  splitRequest,
  uncoveredSentences,
  wholeRequest,
  withDecision,
  type DecompositionFault,
  type DecompositionReading,
  type Evidence,
  type Mission,
} from "./ledger";
import {
  NOT_RUN_REASONS,
  NO_TEST_WRITTEN_TEXT,
  PROFILE_FILES,
  PROFILE_MARKS,
  afterLaterEdits,
  beforeEvidence,
  definitionChanged,
  engineChecks,
  fileEvidence,
  implementationText,
  isDocPath,
  missionFacts,
  shownEvidence,
  noRunEvidence,
  outsideOf,
  plainPath,
  plannedCommands,
  plannedFor,
  profileCommand,
  readProfile,
  runEvidence,
  samePath,
  stepRefusal,
  stepText,
  testFilesOf,
  testFirstRequirements,
  testsChangedOf,
  touchedDefinitions,
  unattendedRefusal,
  unprovenOf,
  withEvidence,
  withPlans,
  withTestFiles,
  withVerdicts,
  MAX_MISSION_RETURNS,
  openAtEnd,
  returnText,
  type OpenRequirement,
  withoutTestFirst,
  type ChangedFile,
  type CheckRun,
  type MissionStep,
  type Profile,
  type ProjectFacts,
  type StepRefusal,
  type UnattendedRefusal,
} from "./verify";
import {
  PROFILES,
  modelProfileOf,
  profileNamed,
  type ModelProfile,
  type ProfileName,
} from "./profiles";
import {
  MAX_PLAN_CHARS,
  isChanged,
  keptComments,
  looksLikePlan,
  reviseMessage,
  startMessage,
  type PlanEdit,
} from "./plans";
import {
  ASK_USER,
  MAX_QUESTIONS,
  ONE_AT_A_TIME_RESULT,
  TOO_MANY_QUESTIONS_RESULT,
  answerOf,
  answerResult,
  parseQuestion,
  savedAnswer,
  type Question,
  type QuestionAnswer,
} from "./questions";
import { INPLACE_PROMPT, inPlaceMessages, type InPlaceEnd, type InPlaceRequest } from "./inplace";
import { slashMenu, slashRecord } from "./slash";
import {
  PROJECT_SKILL_FOLDERS,
  USE_SKILL,
  offerSkills,
  readSkills,
  skillLimitChars,
  type Skill,
  type SkillOffer,
  type SkillSource,
} from "./skills";
import { StoreError, type ConversationStore } from "./store";
import {
  ADDRESS_RESULTS,
  READ_WEB_PAGE,
  REFUSED_SITE_RESULT,
  WEB_FAILURE_RESULTS,
  WEB_PROMPT_READ,
  allowedSites,
  checkAddress,
  isPrivateSite,
  noSuchPartResult,
  pageResult,
  readAddresses,
  siteOf,
  writtenByUser,
  type WebReader,
} from "./pages";
import {
  QUERY_RESULTS,
  REFUSED_SEARCH_RESULT,
  SEARCH_WEB,
  checkQuery,
  runSearch,
  searchFailureResult,
  searchResult,
  siteName,
  type SearchSite,
} from "./search";
import {
  FOREIGN_ARGUMENTS_RESULT,
  FOREIGN_TOOLS_PROMPT,
  REJECTED_FOREIGN_RESULT,
  foreignFailureResult,
  foreignResult,
  isForeignName,
  type ForeignOffer,
  type ProgramTools,
} from "./programs";
import type { ReadEvent } from "./readaloud";
import {
  MAX_NAMED_ADDRESSES,
  REPOSITORY_SENTENCE,
  WEB_PROMPT,
  WEB_PROMPT_REPOSITORY,
  shownAddress,
  unopenedAddresses,
  webAddresses,
  type WebCall,
} from "./web";
import {
  COMPUTE_TABLE,
  MAX_TABLE_QUESTION_CHARS,
  isTableFile,
  tableDesk,
  type ComputedTable,
  type TableEngine,
} from "./tables";
import {
  CARRY_OUT_PLAN_TEXT,
  CONTINUE_TEXT,
  IMAGE_LEFT_OUT_TEXT,
  INTERRUPTED_RESULT,
  REPEATED_RESULT,
  STOPPED_RESULT,
  TOOL_IMAGES_TEXT,
  UNDONE_RESULT,
  listingResult,
  maskedArguments,
  maskedResult,
  oversizedCallResult,
  parseArguments,
  runToolCall,
  systemPromptFor,
  foldersPrompt,
  targetOf,
  tooManyCallsResult,
  toolDefinitionsFor,
  DELETE_FILE,
  MOVE_FILE,
  RENAME_SYMBOL,
  isFileTool,
  type EditDecision,
  type EditProposal,
  type FileOperation,
  type RenameAnswer,
  type ToolName,
  type ToolOutcome,
} from "./tools";
import {
  MAX_IMAGE_BYTES,
  WorkspaceError,
  imageTypeOf,
  isOfficeDocument,
  listFolder,
  readWorkspaceText,
  resolvePath,
  walkFiles,
  type ImageMediaType,
  type WorkspaceFs,
} from "./workspace";

/** A file the editor's dialog gave for the attach button (Lot P2a): its bytes, or why not. */
export type PickedImage = { bytes: Uint8Array } | { refused: "too_large" | "unreadable" };

/** An image waiting in the composer (Lot P2a), until the message is sent. */
interface PendingImage {
  key: string;
  mediaType: ImageMediaType;
  /** Base64. */
  data: string;
  bytes: number;
}

/** Whether the panel's tools may run: on, or why they are off. */
export type ToolsAvailability = "on" | "untrusted" | "no_folder";

/** What became of the undo of an applied edit (Lot P2t). */
export type UndoOutcome = "undone" | "file_changed" | "not_applied";

/**
 * The workspace side of the panel's tools (Lot P0b), given by the adapter. Nothing here writes
 * except `applyProposal`, which the session calls only after the user's click on Accept, or, in a
 * mode that applies edits at once, after the safety check found nothing risky (Lot P2t), and
 * `revertEdit`, which the session calls only after the user's click on Undo.
 */
export interface SessionWorkspace {
  availability(): ToolsAvailability;
  /** The open workspace folders, absolute. */
  roots(): string[];
  fs: WorkspaceFs;
  /**
   * Opens the editor's diff view of a proposed change (it may be called again). Lot P5c: `desk` is
   * its review, for the bars, the typing and the buttons of the diff; `change`, the number of the
   * one to bring in view.
   */
  showProposal(proposal: EditProposal, desk?: ReviewDesk, change?: number): Promise<void>;
  /** Lot P5c: the review of the change changed: the diff, when it is open, follows it. */
  updateProposal?(proposal: EditProposal): Promise<void>;
  /** Lot P5c: shows what the conversation changed in these files, in the editor. */
  showFiles?(files: readonly FileChanges[]): Promise<void>;
  /**
   * Lot P8f (D-100): the plans opened as documents beside the panel, in the editor's memory, by a
   * key the session gives (the conversation and the answer). Absent (the bench, most tests): no
   * plan opens, and Start sends the plan as it was written.
   */
  plans?: PlanDocuments;
  /** Closes that diff view once the user decided. */
  closeProposal(proposal: EditProposal): Promise<void>;
  /** Applies the change through the editor (so Undo reverts it). */
  applyProposal(proposal: EditProposal): Promise<EditDecision>;
  /**
   * Lot P2t: puts back the text an applied edit replaced (or removes the file it created), through
   * the editor, only when the file is exactly as the edit left it (`modes.planUndo`).
   */
  revertEdit?(edit: AppliedEdit): Promise<UndoOutcome>;
  /**
   * Lot P7f (D-093): deletes, moves or renames through the editor, whole or not at all, only when
   * every file is still as it was read (else `file_changed`, or `unsaved_changes`). Called only
   * after the user's Accept, or in a mode that acts at once once the safety check found nothing.
   * Absent: `delete_file`, `move_file` and `rename_symbol` are not offered.
   */
  applyFiles?(operation: FileOperation): Promise<EditDecision>;
  /** Lot P7f: shows what a waiting deletion or rename changes, in the editor. */
  showFileOperation?(operation: FileOperation): Promise<void>;
  /**
   * Lot P7f: the editor's rename of the name at `offset` (its rename provider, not applied).
   * Absent: `rename_symbol` names search_text instead.
   */
  renameSymbol?(absolute: string, offset: number, newName: string): Promise<RenameAnswer>;
  /**
   * The editor's language services, for `outline` and `find_symbol` (Lot P2c). Absent: the plain
   * text rules answer.
   */
  language?: LanguageService;
  /**
   * Lot P2e: the desktop application's work on PDF, office documents and workbooks, read only.
   * Absent: such a file is refused with a sentence that names the desktop application.
   */
  desktop?: DesktopBridge;
  /**
   * Lot P2f (D-062): the editor's file search for the `@` menu (`workspace.findFiles`, the
   * reference's way). Absent (the tests, the bench): the tools' own walk answers.
   */
  fileSource?: FileSource;
  /** Lot P2f: the files open in the editor (the menu lists them first). */
  menuRules?(): MenuRules;
  /** Lot P2f: whether the editor holds unsaved changes to the file (its saved text is read). */
  isUnsaved?(absolute: string): boolean;
  /** Lot P2f: opens a file at a line, or shows a folder, in the editor (a click on a mark). */
  openPath?(absolute: string, folder: boolean, line?: number): Promise<void>;
  /**
   * Lot P4c (D-067): the editor's problems, read only (`languages.getDiagnostics`). Absent (the
   * tests, the bench unless played): no `list_problems`, and an edit's result says nothing of them.
   */
  problems?: ProblemSource;
  /**
   * Lot P5b (D-073): the editor's terminal, for `run_command`. Absent (most tests, the bench unless
   * played): no command is offered.
   */
  commands?: CommandRunner;
  /**
   * Lot P6c (D-082): the desktop application's engine for exact figures, one for the window. Absent
   * (most tests, the bench unless asked): no `compute_table`.
   */
  tables?: TableEngine;
  /**
   * Lot P7b (D-085): where the copies of outside repositories lie. Absent (most tests, the bench):
   * no `open_repository`.
   */
  repositories?: RepositoryLibrary;
  /**
   * Lot P7d: the desktop application's reading of web pages, one for the window. Absent (most
   * tests, the bench): no `read_web_page`.
   */
  web?: WebReader;
  /**
   * Lot P7j (D-115): the tools of the programs the user added in Manage, given only in a trusted
   * folder. Absent (most tests, the bench): no tool of another program is offered.
   */
  programs?: ProgramTools;
  /**
   * Lot P7g (D-091): the user's own terminals, for `@terminal`. Absent (most tests, the bench): a
   * `@terminal` is plain text.
   */
  terminals?: UserTerminals;
  /**
   * Lot P8b (D-094): the skills outside the project (the user's own, the extension's) and the names
   * the user switched off in Manage for this workspace. Absent (most tests, the bench unless asked):
   * only the project's skills are read.
   */
  skills?: {
    sources(): SkillSource[];
    off(): ReadonlySet<string>;
  };
}

/** Lot P5b: the command of the open answer, from its question to its end. One at most. */
interface CommandCard {
  callId: string;
  /** Never used twice in a window: a click names this very card. */
  ask: number;
  /** The text judged, shown and given to the terminal. */
  command: string;
  folder: string;
  state: "asking" | "turn" | "running" | "long" | "stopping";
  reasons: AskReason[];
  /** Lot P7b: what the card says in place of `reasons` (a repository to copy). */
  about?: readonly string[];
  /** Lot P7d: the card asks for a web page's site: its buttons are Allow this site and Refuse. */
  site?: true;
  /** Lot P7k: the card shows a search's words (`command`): its buttons are Search and Refuse. */
  search?: true;
  /**
   * Lot P7j: the card asks for a call to another program's tool (`command` is its arguments); its
   * third button allows the tool (`name`) for the conversation.
   */
  program?: { conversation: string; name: string };
  list?: "offered" | "listed";
  keeper?: OutputKeeper;
  since?: number;
  decide?(run: boolean): void;
  stop?(): void;
  wait?(): void;
  /**
   * Lot P7g: the model asked for the background (`asked`); the command may go there (`may`: a
   * `run_command`, never the copy of a repository); the button is shown (`offered`).
   */
  background?: "asked" | "may" | "offered";
  /** Lot P7g: sends the running command to the background. */
  toBackground?(): void;
}

/** Lot P5b: the number of the last card (P5c: or edit that waited), over every tab of the window. */
let lastAsk = 0;

/** Lot P5c: a file of the conversation's list: its changes, or only its name when it moved on. */
type FileOfList = FileChanges | { changed: true; display: string };

/** Lot P5b: how often the output of a running command reaches its card. */
const OUTPUT_UPDATE_MS = 200;
/** Lot P5b: the most characters of an output the panel shows: its end (the terminal has it all). */
export const VIEW_OUTPUT_CHARS = 4000;

/**
 * Lot P5c (D-075): the review of a waiting edit as the editor's diff sees it. Each call comes from
 * a gesture of the user there, and does nothing once the edit is answered.
 */
export interface ReviewDesk {
  readonly review: Review;
  decide(change: number, state: "kept" | "refused"): void;
  /** The whole text of the diff's right side, as the user left it. */
  typed(text: string): void;
  accept(): void;
  reject(): void;
}

/** A change waiting for the user's decision. */
interface Awaiting {
  callId: string;
  proposal: EditProposal;
  /** Lot P5c: this edit's number, which the clicks on its changes name, and its review. */
  ask: number;
  review: Review;
  desk: ReviewDesk;
  settle(decision: EditDecision): void;
  applying: boolean;
  /** Lot P2t: why it waits, in a mode that applies edits at once. */
  risk?: EditRisk;
  /**
   * Lot P7f (D-093): a deletion, a move or a rename waits, not an edit: Accept applies it whole
   * through the editor (`applyFiles`); `proposal` and `review` then only stand for it (a deletion's
   * text against nothing, which its diff shows; nothing to review for the other two).
   */
  operation?: FileOperation;
}

/**
 * Lot P2t: the most applied edits whose undo is kept in memory, and the most characters their
 * records hold (the replaced and written texts); the oldest are dropped first. Nothing of them is
 * saved or logged.
 */
export const MAX_UNDO_EDITS = 200;
export const MAX_UNDO_CHARS = 32_000_000;

export type SessionResolution =
  | {
      ok: true;
      options: ClientOptions;
      /** Lot P6d: whose server it is, so that a sentence is said to the person who can act. */
      edition?: ServerEdition;
    }
  | { ok: false; reason: NoServerReason };

export interface SessionHost {
  /** The connection now (settings and key are read again at every call). */
  resolve(): Promise<SessionResolution>;
  store: ConversationStore;
  /** To the webview, when one is shown; dropped otherwise. */
  post(message: HostMessage): void;
  /** Asks the user to confirm a deletion (a modal of the editor). */
  confirmDelete(title: string): Promise<boolean>;
  log(record: CallRecord): void;
  /** The model chosen last in this workspace, and the place to remember a new choice. */
  preferredModel(): string | undefined;
  rememberModel(model: string): void;
  /**
   * Lot P9a (D-128): the address of the server whose list gave the model in force, kept across
   * reloads so that a change of server is seen after one too. Without it, only a change within
   * the session is seen.
   */
  panelServer?(): string | undefined;
  rememberPanelServer?(address: string): void;
  newId(now: number): string;
  clock(): number;
  /** The workspace for the panel's tools; without it the panel is a plain chat (Lot P0a). */
  workspace?: SessionWorkspace;
  /** Puts a text in the system clipboard (Lot P1, the copy icon of code blocks). */
  copyText?(text: string): Promise<void>;
  /** Lot P8i (D-104): a code block put at the cursor of the editor in front; false without one. */
  insertCode?(text: string): Promise<boolean>;
  /** Lot P8i: a code block in a new untitled document of its language; nothing is saved. */
  openUntitled?(text: string, language: string): Promise<void>;
  /**
   * Lot P8i: a `mermaid` block drawn by VS Code's own Markdown preview; present only when VS Code
   * has its built-in Mermaid Markdown Features.
   */
  openDiagram?(text: string): Promise<void>;
  /**
   * Lot P8i: a conversation exported: the editor asks whether the tools' results go with it and
   * where to save, then writes `build(results)`; false when the user stopped or nothing was written.
   */
  saveExport?(fileName: string, build: (results: boolean) => string): Promise<boolean>;
  /**
   * Lot P8g (D-102): the text of the user's own rules file, for every project, read again at every
   * request; `undefined` when there is none. Absent: no user rules, the requests of before.
   */
  userRules?(): Promise<string | undefined>;
  /**
   * Lot P8g: Remember this: shows the sentence for the user to correct, then the places it may be
   * kept in; `undefined` when the user said No or closed the box. Nothing is kept without it.
   */
  askRemember?(
    text: string,
    places: readonly RememberPlace[],
  ): Promise<{ text: string; place: RememberPlace } | undefined>;
  /** Lot P8g: adds a line to the user's rules file (made when missing) and shows it; false: failed. */
  rememberForUser?(fileLine: string): Promise<boolean>;
  /**
   * Lot P8g: writes the project's memory file as the session prepared it (the new line only), by
   * the editor, which shows it and can undo it; true once written. The user's own click on Save in
   * the project, never a change the model proposed.
   */
  rememberInProject?(proposal: EditProposal): Promise<boolean>;
  /**
   * Opens the editor's file dialog for images and reads the chosen files (Lot P2a, the attach
   * button). The extension, never the webview, reads them; the session checks every byte again.
   */
  pickImages?(): Promise<PickedImage[]>;
  /**
   * Lot P2t: the mode every new conversation starts in (the machine-scoped setting
   * `assistantCabinetCoder.initialMode`); `undefined` when it is not set: a new conversation then
   * takes the last mode the user picked (D-054 (16)).
   */
  initialMode?(): Mode | undefined;
  /**
   * Lot P2s: how much of the living answer to draw (the machine-scoped setting
   * `assistantCabinetCoder.progressDisplay`, read again at every state so a change applies at
   * once); `undefined` or `full`: all of it.
   */
  progressDisplay?(): ProgressDisplay | undefined;
  /**
   * Lot P3: shows a role's instructions to the user, read-only (the editor opens them as an
   * untitled Markdown document). Never logged.
   */
  showRoleInstructions?(name: string, instructions: string): Promise<void>;
  /**
   * Lot P3 (D-061): the language set in the desktop application (its `settings.json` `locale`),
   * read again at every message; `undefined` without the desktop: the answers are then English.
   */
  desktopLocale?(): Promise<string | undefined>;
  /** Lot P2g: the active text editor, its selection and the two settings; absent: no context. */
  editor?: EditorSource;
  /** Lot P2g: shows the panel's view (Alt+K and Add to Chat put a reference in its composer). */
  revealView?(): void;
  /** Lot P2g: a warning or an information message of the editor (a sentence of `messages.ts`). */
  notify?(kind: "warning" | "information", text: string): void;
  /** Lot P2g: the operating system, for the paths of dropped addresses (`process.platform`). */
  platform?: NodeJS.Platform;
  /**
   * Lot P4d (D-068): the sign on the panel's icon while it is hidden (an answer ended, or a change
   * waits for the user), `undefined` to take it away. A sentence of `messages.ts`, no content.
   */
  badge?(tooltip: string | undefined): void;
  /**
   * Lot P4d: whether Escape stops the answer (the machine-scoped setting
   * `assistantCabinetCoder.escapeStops`, read at every state); `undefined`: it does.
   */
  escapeStops?(): boolean | undefined;
  /**
   * Lot P4e (D-069): the name of another tab whose answer runs (one tab works at a time); this
   * session's message then waits its turn in its queue. `undefined` (or absent): nothing else runs.
   */
  waitFor?(): string | undefined;
  /**
   * Lot P4e: whether this session's tab is the one the panel shows; `false`: a change that waits
   * for the user opens its diff once the tab is shown. Absent: shown.
   */
  tabShown?(): boolean;
  /** Lot P4e: this session's work (a message, what it sent after, a summary) has just ended. */
  workEnded?(): void;
  /**
   * Lot P8n (D-113): something the user may want read aloud: a wait for them (a code), or the end
   * of an answer (its facts). The tabs decide what is read; absent: nothing is.
   */
  readAloud?(event: ReadEvent): void;
  /**
   * Lot P4f: what the tabs of this window share about the server's line; absent: this session's
   * own.
   */
  line?: WindowLine;
  /**
   * Lot P4f (server D-140): the workstation's random label, sent only to a server that announces
   * `features.caller_fairness`. Never logged, never shown.
   */
  workstationId?(): string | undefined;
  /**
   * Lot P5b (D-073): the project's list of the commands that run without a question in Auto, as the
   * editor's storage of this workspace kept it (checked here), and the place to keep it. A file of
   * the project is never read for it. Absent: nothing can be listed, every command asks.
   */
  commandList?(): unknown;
  saveCommandList?(list: readonly ListedCommand[]): void;
  /**
   * Lot P7l (D-120): `true` when the user turned every hook of this project off in Manage > Hooks
   * (read again at each step); absent: hooks run when marked.
   */
  hooksOff?(): boolean;
  /** Lot P5b: one command at a time for the window; absent: this session's own turn. */
  commandTurns?: CommandTurns;
  /** Lot P7g (D-091): the window's commands in the background; absent: this session's own. */
  background?: BackgroundDesk;
}

/** Lot P2g: what the adapter tells of the editor (read again at each look, never kept). */
export interface EditorSource {
  /**
   * The active text editor's facts, or `undefined` when none is active. The selection's text is
   * read only when `selectionChars` is given, and at most about that many characters of it.
   */
  facts(selectionChars?: number): EditorFacts | undefined;
  /** `assistantCabinetCoder.attachOpenFile` and `.attachSelection`, read at each look. */
  settings(): ContextSettings;
  /**
   * Whether the editor's `files.exclude` or `search.exclude` leaves out a path relative to its
   * workspace folder (such a file gives its path only, never its text).
   */
  excluded?(relative: string): boolean;
}

/** Lot P2g: the most references kept for a composer that is hidden or not ready yet. */
export const MAX_QUEUED_INSERTS = 100;
/** Lot P2g: the hint to hold Shift while dragging is given at most once in this time. */
export const DROP_HINT_EVERY_MS = 5000;

export interface SessionOptions {
  /** The streamed call (the real one by default). */
  send?: typeof streamChat;
  /** The longest wait before the webview sees new words. */
  answerUpdateMs?: number;
  /** How often an answer still coming is saved. */
  saveEveryMs?: number;
  /** Lot P2r: the pauses before a request goes again (`PAUSES` by default). */
  pauses?: Pauses;
  /** Lot P2r: waits a number of milliseconds, or less when the signal aborts (tests pass a fake). */
  sleep?: (ms: number, signal: AbortSignal) => Promise<void>;
  /** Lot P2w: the share of the limit that starts a summary of the open answer's first steps. */
  compactShare?: number;
  /** Lot P4f: a number in [0, 1) for the random part of a pause (tests pass a fixed one). */
  random?: () => number;
  /** Lot P4f: how often the server's line is read while a request waits (`STATUS_EVERY_MS`). */
  statusEveryMs?: number;
  /** Lot P5b: when the user is asked to wait or stop (`COMMAND_TIME_LIMIT_MS`). */
  commandLimitMs?: number;
  /** Lot P7g: when a running command is offered the background (`BACKGROUND_AFTER_MS`). */
  backgroundAfterMs?: number;
  /** Lot P7l: when a hook is stopped (`HOOK_TIME_LIMIT_MS`). */
  hookLimitMs?: number;
  /** Lot P7f: whether `rename_symbol` is offered to the model (`OFFER_RENAME`). */
  offerRename?: boolean;
  /** Lot P8f: in which modes `ask_user` is offered to the model (`OFFER_QUESTIONS`). */
  offerQuestions?: QuestionModes;
  /**
   * Lot P8g (D-102): whether the rules of a folder (its own `AGENTS.md`, else `CLAUDE.md`) go with
   * the result of a file read or changed in it; off for a session built without it, so the results
   * the tests pin stay as they were; the panel turns it on.
   */
  folderRules?: boolean;
  /**
   * Lot P7j (D-115): whether the tools of the user's programs are offered (`OFFER_PROGRAMS`); off
   * for a session built without it (lesson 140), so the requests the tests pin stay as they were;
   * the panel turns it on.
   */
  offerPrograms?: boolean;
  /**
   * Lot P7k: whether `search_web` is offered beside `read_web_page` (`OFFER_SEARCH`); off for a
   * session built without it (lesson 140), so the requests the tests pin stay as they were; the
   * panel turns it on.
   */
  offerSearch?: boolean;
  /**
   * Lot M2 (D-138): whether a message with the tools gets its mission (the decomposition request,
   * the ledger, the card); off for a session built without it (lesson 140), so the requests and
   * their counts the tests pin stay as they were; the panel turns it on.
   */
  offerMission?: boolean;
  /**
   * Lot M4 (D-140): whether a running mission of two requirements or more is driven one requirement
   * at a time (`orchestrator.runMission`); off for a session built without it (lesson 140), so the
   * requests the tests of M2 and M3 pin stay as they were; the panel turns it on.
   */
  offerOrchestrator?: boolean;
  /**
   * Lot M4c (D-143): whether each message reads its model's profile (`profiles.modelProfileOf`),
   * whose switches turn the ledger, the orchestrator and the word verified on or off for that
   * model; off for a session built without it (lesson 140), so every switch stays as the options
   * above set it; the panel turns it on.
   */
  modelProfiles?: boolean;
  /**
   * Lot L03 (D-146 point 9), the bench only: every model runs under this profile, whatever its
   * own and whether or not the session reads profiles (`modelProfiles`). It lets the bench run a
   * model measured `full` with the switches a small model is run with (`careful`: no test step,
   * never the word verified, the hand-over). Absent for a session built without it, and the
   * panel never passes it (held by `test/forced-profile.test.ts`).
   */
  forcedProfile?: ProfileName;
  /**
   * Lot R3 (D-148): whether a rejected command's result adds the facts the panel knows
   * (`commands.rejectedCommandResult`); off for a session built without it (lesson 140), so the
   * results the tests pin stay as they were; the panel and the bench turn it on.
   */
  rejectedFacts?: boolean;
  /**
   * Lot R4 (D-149, step 2 points 1 and 2): whether a rejected command's facts name `2>&1` and the
   * panel's tool for a command a tool does (`commands.REJECTED_NAMED_TEXTS`); needs `rejectedFacts`;
   * off for a session built without it (lesson 140); the panel and the bench turn it on.
   */
  rejectedNamed?: boolean;
  /**
   * Lot R4 (D-149, step 2 point 3): whether a command asked again with no file changed since its
   * last run is given that run's result, not asked and not run (`rerun.earlierRun`); off for a
   * session built without it (lesson 140); the panel and the bench turn it on.
   */
  rerunCommands?: boolean;
  /**
   * Lot R4 (D-149, step 4a): whether an edit whose text is the panel's own note about an earlier
   * edit's text is refused with the true reason (`tools.isLeftOutText`); off for a session built
   * without it (lesson 140); the panel and the bench turn it on.
   */
  refuseLeftOutText?: boolean;
  /**
   * Lot R4 (D-149, step 4b): whether the mission's decomposition is read tolerantly: the brackets
   * it left open at its end closed, a number in `depends_on` read as `R<number>`
   * (`ledger.readDecomposition`); off for a session built without it (lesson 140); the panel and
   * the bench turn it on.
   */
  tolerantDecomposition?: boolean;
  /**
   * Lot R4 (D-149, step 4c): whether an earlier edit's long texts leave a request without a marker
   * in their place (`tools.maskedArguments(..., true)`). Off by default (lesson 140).
   */
  maskWithoutNote?: boolean;
  /**
   * Lot R4 (D-149, step 4d): whether an edit with an empty `old_text` replaces a file that exists,
   * and a refused edit out of proportion is told so (`tools.WHOLE_FILE_ADVICE`). Off by default
   * (lesson 140).
   */
  wholeFileEdits?: boolean;
  /**
   * Lot R4 (D-149, step 4e): whether a command stopped twice at the time limit, with no file
   * changed since, is not run a third time (`conversation.timedOutTwice`). Off by default
   * (lesson 140).
   */
  refuseThirdTimeout?: boolean;
  /**
   * Lot R4 (D-149, step 4f): whether, when a request would carry an earlier call without its
   * texts, the open answer's steps before the newest are handed over in one short text instead
   * (`summary.handOver`). Off by default (lesson 140). Lot R6 (D-151): `true` forces it for every
   * model (the bench's word `hand-over`); otherwise a session that reads profiles
   * (`modelProfiles`) takes the value of the model's profile (`ModelProfile.handOver`).
   */
  handOverBeforeMask?: boolean;
  /**
   * Lot R4 (D-149, step 4b): whether the request that lists a mission's requirements carries a
   * ceiling (`ledger.DECOMPOSITION_MAX_TOKENS`). Off by default (lesson 140).
   */
  boundedDecomposition?: boolean;
  /**
   * Lot R4 (D-149, step 4g): whether the count of identical calls (Lot P2b) starts again when a
   * mission opens its next step (`timesCalled(..., true)`): the edit the test step refused twice
   * was then refused for ever as a repeated call. Off by default (lesson 140).
   */
  repeatsAfterNextStep?: boolean;
  /**
   * Lot R6 (D-151, D-150 point 8.1): whether a mission worked without the orchestrator whose
   * answer ends with a requirement that names a file not done, or a check failed, is sent back
   * once with the ledger's own lines (`verify.openAtEnd`, `returnText`), in Accept edits and Auto.
   * Off by default (lesson 140).
   */
  returnOpenMission?: boolean;
  /**
   * Lot R6 (D-151, D-150 point 8.2): whether a request whose reasoning was cut with no answer
   * (`cut_reasoning`, never sent again as it is) is tried once more another way: the card's lowest
   * reasoning level when it has levels and that level was not the one in force (the one sent, else
   * the card's default), else the resend's temperature and one line that asks for the next tool
   * call (`CUT_REASONING_LINE`). Off by default (lesson 140).
   */
  retryCutReasoning?: boolean;
  /**
   * Lot R6 (D-151, D-150 point 8.3): whether the result of a command stopped at the time limit
   * says that it is not a pass and where it was waiting (`commands.NOT_A_PASS`,
   * `STOPPED_AFTER_LAST_LINE`), and whether `refuseThirdTimeout` counts the stops across edits of
   * one and the same file (`conversation.stopsOf`). Off by default (lesson 140).
   */
  stoppedNotPass?: boolean;
  /**
   * Lot R6 (D-151, D-150 point 8.4): whether an edit whose `old_text` and `new_text` are the same
   * is told its way out (`tools.sameTextsResult`; with `wholeFileEdits`, an empty `old_text` and
   * the whole new file). Off by default (lesson 140).
   */
  sameTextsAdvice?: boolean;
  /**
   * Lot R6 (D-151, D-150 point 8.5): whether the guard of `refuseLeftOutText` also reads the forms
   * of the panel's note a model invents (`tools.isLeftOutText(text, true)`). Off by default
   * (lesson 140).
   */
  inventedLeftOutText?: boolean;
}

/** Lot M4: a session made without the option drives no mission itself. */
export const OFFER_ORCHESTRATOR = false;

/** Lot M4c: a session made without the option reads no model profile (every switch on). */
export const MODEL_PROFILES = false;

/** Lot R3: a session made without the option gives a rejected command's result without facts. */
export const REJECTED_FACTS = false;

/** Lot R4: a session made without the option names no tool in a rejected command's facts. */
export const REJECTED_NAMED = false;

/** Lot R4: a session made without the option runs every command it is asked. */
export const RERUN_COMMANDS = false;

/** Lot R4: a session made without the option takes the panel's note for an edit's text as any. */
export const REFUSE_LEFT_OUT_TEXT = false;

/** Lot R4: a session made without the option reads the decomposition as strictly as before. */
export const TOLERANT_DECOMPOSITION = false;
/** Lot R4 (D-149, step 4c): an earlier edit's texts taken out of a request without a marker. */
export const MASK_WITHOUT_NOTE = false;
/** Lot R4 (D-149, step 4d): an edit with an empty old text replaces a file that exists. */
export const WHOLE_FILE_EDITS = false;
/** Lot R4 (D-149, step 4e): a command stopped twice at the time limit is not run a third time. */
export const REFUSE_THIRD_TIMEOUT = false;
/** Lot R4 (D-149, step 4f): the earlier steps handed over rather than sent without their texts. */
export const HAND_OVER_BEFORE_MASK = false;
/** Lot R4 (D-149, step 4b): the list of a mission's requirements asked with a ceiling. */
export const BOUNDED_DECOMPOSITION = false;
/** Lot R4 (D-149, step 4g): the count of identical calls starts again at a mission's next step. */
export const REPEATS_AFTER_NEXT_STEP = false;
/** Lot R6 (D-151): a mission's answer that ends with something open is sent back once. */
export const RETURN_OPEN_MISSION = false;
/** Lot R6 (D-151): a reasoning cut with no answer is tried once more another way. */
export const RETRY_CUT_REASONING = false;
/** Lot R6 (D-151): a command stopped at the time limit says that it is not a pass. */
export const STOPPED_NOT_PASS = false;
/** Lot R6 (D-151): an edit whose two texts are the same is told its way out. */
export const SAME_TEXTS_ADVICE = false;
/** Lot R6 (D-151): the marker's guard reads the forms a model invents. */
export const INVENTED_LEFT_OUT_TEXT = false;
/**
 * Lot R6: the line that ends the request tried again after a cut reasoning, when the card has no
 * lower level to ask for (model-facing, neutral; never saved, never shown).
 */
export const CUT_REASONING_LINE =
  "[The editor stopped your last reasoning: it reached the output ceiling before any answer. Reason in a few lines only, then make the next tool call now, or write the answer.]";

/** Lot M2: a session made without the option makes no mission. */
export const OFFER_MISSION = false;

/** Lot P7j: a session made without the option offers no tool of another program. */
export const OFFER_PROGRAMS = false;
/** Lot P7k: a session made without the option offers no search. */
export const OFFER_SEARCH = false;

/** Lot P8g (D-102): the tools whose result may carry the rules of the file's folder. */
export const FOLDER_RULES_TOOLS: ReadonlySet<string> = new Set(["read_file", "propose_edit"]);
/** Lot P8g: the rules of the folders of one result take at most this part of the memory's share. */
export const FOLDER_RULES_SHARE = 2;

/**
 * Lot P8f (D-100): the modes where the model may ask a question with choices: every mode (Auto
 * included, the owner's choice: the user chose to be asked less, not never), Plan only (where a
 * question costs least), or none. The editor's panel asks for `all` (`panel.ts`); a session made
 * without the option (the tests, the bench unless `--questions`) offers none, so its requests are
 * those of the lots before.
 */
export type QuestionModes = "all" | "plan" | "none";
export const OFFER_QUESTIONS: QuestionModes = "none";

/**
 * Lot P8f (D-100): the editor's side of a plan's document. `show` opens it beside (writable, in
 * memory) or brings it to the front, and calls `changed` after each change of its text or its
 * comments; `read` gives what the user left there (`undefined`: never opened in this window);
 * `close` forgets it and closes its tab.
 */
export interface PlanDocuments {
  show(key: string, text: string, changed: () => void): Promise<void>;
  read(key: string): PlanEdit | undefined;
  close(key: string): Promise<void>;
}

/** Lot P8f: the question of the open answer, from its card to its answer. One at most. */
interface QuestionCard {
  callId: string;
  /** Never used twice in a window: a click names this very card (shared with the commands). */
  ask: number;
  question: Question;
  decide?(answer: QuestionAnswer | "stopped"): void;
}

/**
 * Lot P7f (D-093): `rename_symbol` is not offered by default. Measured on a JavaScript project
 * (coder-medium, 5 runs each), the model renamed right 4 times in 15 with it and 5 times in 5
 * without it: the editor's rename leaves uses it does not link, and the model trusts it. The code
 * stays, tested, until a measure on another language shows a gain (the owner, 17 December 2026).
 */
export const OFFER_RENAME = false;

/** The pauses before a request the engine failed goes again (Lot P2r, D-053). */
export interface Pauses {
  /** Before each resend after the engine's runner stopped or ran out of memory. */
  resendMs: number;
  /** Before each new try of a step whose resends all failed, in order. */
  retryMs: readonly number[];
}

export const PAUSES: Pauses = { resendMs: 10_000, retryMs: [10_000, 30_000] };

/** Waits `ms`, or less when the signal aborts. */
function sleepFor(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    const done = (): void => {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", done);
  });
}

const ANSWER_UPDATE_MS = 50;
const SAVE_EVERY_MS = 2000;

/**
 * The window budget of the agent loop (Lot P2b, D-040). The server refuses a request whose
 * characters divided by 2 exceed the window (contract section 3); the loop stays below 90 % of
 * that, and below 60 % of the window in real tokens, counted with the characters per token
 * measured on the conversation's last request (3 until a request has been measured; English, JSON
 * and code measured about 3.5). The window is the server's; 32768 when it did not say.
 */
export const DEFAULT_WINDOW_TOKENS = 32768;
export const GUARD_CHARS_PER_TOKEN = 2;
export const GUARD_SHARE = 0.9;
export const FILL_SHARE = 0.6;
export const DEFAULT_CHARS_PER_TOKEN = 3;
const MIN_CHARS_PER_TOKEN = 1.5;
const MAX_CHARS_PER_TOKEN = 5;

export class ChatSession {
  private readonly send: typeof streamChat;
  private readonly answerUpdateMs: number;
  private readonly saveEveryMs: number;
  private readonly pauses: Pauses;
  private readonly sleep: (ms: number, signal: AbortSignal) => Promise<void>;
  /** Lot P2w: the share of the limit that starts a summary of the answer's first steps. */
  private readonly compactShare: number;
  /** Lot P2r: when the pause shown now ends, for the countdown. */
  private until: number | undefined;
  private current: Conversation;
  private history: ConversationSummary[] = [];
  private models: string[] = [];
  private model: string | undefined;
  /** The model a workspace starts with while the user has chosen none (`models.startModel`). */
  private firstModel: string | undefined;
  /**
   * Lot P9a (D-128): whether the user picked a model in this session (the menu or a role's model).
   * The host's saved pick says the same across reloads; without either, a change of server starts
   * again on the new server's start model.
   */
  private picked = false;
  /** Lot P9a (D-128): the address of the server whose list was read last. */
  private listedFrom: string | undefined;
  private phase: Phase = "idle";
  private since: number | undefined;
  /** Lot P2s: when the step in progress began, and how long the open answer waited for the user. */
  private stepStartedAt: number | undefined;
  private stepWaitedBase = 0;
  private waited = 0;
  /** Lot P2s: the newest lines of the reasoning that is coming (display `full` only). */
  private liveReasoning = "";
  private controller: AbortController | undefined;
  private connectionNotice: string | undefined;
  private notice: string | undefined;
  private draft = "";
  private starting: Promise<void> | undefined;
  private modelTicket = 0;
  /** The model refresh on its way, so the webview opening at start does not ask a second time. */
  private refreshing: Promise<void> | undefined;
  private answerTimer: ReturnType<typeof setTimeout> | undefined;
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private saving: Promise<void> = Promise.resolve();
  /** The models that report tool calling (only they are offered the tools). */
  private toolModels = new Set<string>();
  /** What the server's model list says beyond the names (server D-101, Lot P1). */
  private serverFacts: {
    stopAtEveryStage?: boolean;
    /** Lot P2r: the server returns the reasoning and takes it back. */
    reasoningRoundTrip?: boolean;
    /** Lot P4f: the server counts each workstation's requests in its line (D-140). */
    callerFairness?: boolean;
    /** Lot P4f: the server says why it is busy and answers `GET /ide/v1/status` (D-140). */
    queueStatus?: boolean;
    /** Lot P4f: the server says the phases of a request that asks for them (D-141). */
    phases?: boolean;
    maxWindows: Map<string, number | null>;
  } = {
    maxWindows: new Map(),
  };
  /** Lot P4f: what the server said last of the request in progress. */
  private serverSays: ServerPhase | undefined;
  /**
   * Lot R8 (D-153): the request waits because the desktop application refused or stopped it; it
   * goes again by itself. Cleared at the next try's first word and when the request ends.
   */
  private desktopWait = false;
  private readonly line: WindowLine;
  private readonly random: () => number;
  private readonly statusEveryMs: number;
  /** The change waiting for the user's decision, if any. */
  private awaiting: Awaiting | undefined;
  /** The models that report vision (Lot P2a: images, and the tool `view_image`). */
  private visionModels = new Set<string>();
  /** Lot P4a: the aliases of the tested range, in the menu's order (they come first). */
  private range: RangeEntry[] = [];
  /** Lot P4a: the reasoning levels of each model whose card has them. */
  private reasoningCards = new Map<string, ReasoningCard>();
  /** Lot P4a: the last model list said the server's engine is down. */
  private runtimeDown = false;
  /** Lot P6d: whose server the last connection found. */
  private edition: ServerEdition = "server";
  /** Lot P8e: the edition the last model list named, which wins over what this computer holds. */
  private namedEdition: ServerEdition | undefined;
  /** The images waiting in the composer, in order. */
  private pending: PendingImage[] = [];
  private pendingCount = 0;
  /** The bytes (base64) of the open conversation's images, by name, as the store gave them. */
  private imageData = new Map<string, string>();
  /** The image keys whose bytes the webview shown now already has. */
  private shownKeys = new Set<string>();
  /** The conversations already told that images were left out of a request (said once). */
  private leftOutSaid = new Set<string>();
  /** Each model's window in tokens, as the server's list gave it (Lot P2b). */
  private windows = new Map<string, number>();
  /** The characters per token measured on each conversation's last request (Lot P2b). */
  private ratios = new Map<string, number>();
  /** The share of the window the open conversation's last request used, in percent. */
  private fill: { conversationId: string; percent: number } | undefined;
  /** The project memory file read last (Lot P2d), for the line that names it. */
  private memory: ProjectMemory | undefined;
  /** Lot P8g (D-102): the user's own rules read with the memory, bounded; absent without them. */
  private userRules: UserRules | undefined;
  /** Lot P8b: the skills of the last request, read again at every request as the memory is. */
  private skills: SkillOffer | undefined;
  /** Lot P2t: the mode the next message is sent with. */
  private mode: Mode;
  /**
   * Lot P2t: the last Manual, Edit automatically or Auto the user picked in this window (in memory
   * only), which a new conversation takes when the setting is not set; a pick of Plan applies to
   * its conversation only, as in the reference.
   */
  private lastPick: Mode | undefined;
  /**
   * Lot P2t: the undo of each edit the panel applied in this session, by `undoKey` (oldest first),
   * and the characters they hold. Lot P7f: a call's records, in the order they were applied (a
   * rename has one for each file; every other call one).
   */
  private undoable = new Map<string, AppliedEdit[]>();
  private undoChars = 0;
  /**
   * Lot P2k (D-058): the checkpoints of the open conversation (the record of each edit the panel
   * applied, oldest first), as the store keeps them, so that Undo and the rewind survive a reload.
   */
  private checkpoints: { id: string; edits: SavedEdit[] };
  /**
   * Lot P2k: the notes for the next message of a conversation that has no answer left to hold
   * them (a fork or a restore of its first message).
   */
  private pendingNotes: { id: string; notes: CheckpointNote[] } | undefined;
  /** Lot P2k: an action of a message's menu is running; nothing else starts meanwhile. */
  private acting = false;
  /**
   * Lot P3 (D-060): the server's catalogue of roles as read last (at each model refresh and each
   * time the role menu opens), and whether the server says it has one (`features.agents`).
   */
  private catalogue: RoleCatalogue = EMPTY_CATALOGUE;
  /** Lot P3 (D-061): the language the open message's answer is asked in. */
  private answerLanguage: string = DEFAULT_ANSWER_LANGUAGE;
  /** Lot P6c: the language a calculation is asked in; absent: `compute_table` is not offered. */
  private tableLanguage: string | undefined;
  /** Lot P7d: whether the desktop application reads web pages for the open message's answer. */
  private webTool = false;
  /** Lot P7d: the sites allowed on a card in this window, by conversation, before its calls are kept. */
  private readonly sitesAllowed = new Map<string, Set<string>>();
  /**
   * Lot P7j (D-115): the tools of other programs allowed on a card, by conversation, in memory
   * only: after a reload each is asked again.
   */
  private readonly toolsAllowed = new Map<string, Set<string>>();
  /** Lot P7j: the tools of other programs the last request offered. */
  private foreignOffers: ForeignOffer[] = [];
  private agentsFeature = false;
  private rolesTicket = 0;
  /**
   * Lot P2f (D-062): the references of the draft, by metadata only (the line under the composer),
   * and the ticket that drops the answer of a draft that has changed since.
   */
  private marks: ViewMention[] = [];
  private marksTicket = 0;
  /**
   * Lot P2g: the editor's context the pill shows (never a path or a text), the key the user's X
   * left out (until another selection, another file or the next message), and the ticket that
   * drops a look at the editor that is no longer the last.
   */
  private editorView: ViewEditorContext | undefined;
  private detached: string | undefined;
  private editorTicket = 0;
  /**
   * Lot P2g, found in the human test: the editor's facts of the last look (what the pill shows,
   * never a selected text). Alt+K falls back on them when the editor gives no active file at the
   * moment of the key (seen on macOS 1.149.0: the key ran the command and nothing came).
   */
  private editorFacts: EditorFacts | undefined;
  /** Lot P2g: the webview has said it is ready and has not been hidden since. */
  private viewReady = false;
  /**
   * Lot P8a (D-092): the scripts of the first folder's `package.json`, read again when the panel
   * opens and when an answer ends, so that `npm run <name>` is known for what it runs.
   */
  private projectScripts: ProjectScripts | undefined;
  /**
   * Lot P4d (D-068): the line that holds the composer's message as too long for the window, until
   * the user changes or sends it; and the sign on the panel's icon while it is hidden.
   */
  private held: string | undefined;
  private heldText: string | undefined;
  private badgeShown = false;
  /** Lot P2g: references for a composer that is hidden or not ready yet, in the order asked. */
  private pendingInserts: string[] = [];
  /** Lot P4d: Focus Input was asked while the composer was hidden or loading. */
  private pendingFocus = false;
  /** Lot P8j (D-105): Go to the Last Answer was asked while the view was hidden or loading. */
  private pendingAnswerFocus = false;
  private lastDropHint = Number.NEGATIVE_INFINITY;
  /**
   * Lot P4e (D-069): the messages being sent (from the first check of a message to the end of its
   * answer and of the queue sent after it), so that a tab holds its turn the whole time; whether
   * the tab is closing (its queue then stays saved, unsent); and whether the diff of the change
   * that waits is to open once the tab is shown.
   */
  private sending = 0;
  private closing = false;
  private diffLater = false;
  /** Lot P5b: the command that asks, waits its turn or runs, if one does. */
  private card: CommandCard | undefined;
  private outputTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly commandTurns: CommandTurns;
  private readonly commandLimitMs: number;
  /**
   * Lot P7l (D-120): when a hook is stopped; the failures in a row of each hook in each
   * conversation; the way to show the terminal of each hook that ran after an edit (by the edit's
   * step, the newest 20 kept); the hook running now, for the activity line.
   */
  private readonly hookLimitMs: number;
  private readonly hookFailures = new HookFailures();
  private readonly hookShows = new Map<ToolStep, ((() => boolean) | undefined)[]>();
  private hookRunning = false;
  /** Lot P7g (D-091): the window's commands in the background, and when to offer the button. */
  private readonly background: BackgroundDesk;
  private readonly leaveBackground: () => void;
  private readonly backgroundAfterMs: number;
  private readonly offerRename: boolean;
  /** Lot P8f: the question that waits for the user's answer, if one does. */
  private question: QuestionCard | undefined;
  private readonly offerQuestions: QuestionModes;
  private readonly folderRules: boolean;
  private readonly offerPrograms: boolean;
  private readonly offerSearch: boolean;
  /**
   * Lot M2 (D-138): whether messages get missions; the open conversation's missions, newest last,
   * as its file holds them; whether the decomposition request runs (the activity line); the
   * mission the next message sent starts (Start, Carry out); the requirement whose details the
   * card shows.
   */
  private readonly offerMission: boolean;
  private missions: { id: string; list: Mission[] } = { id: "", list: [] };
  private listing = false;
  private startsMission: number | undefined;
  private skipMission = false;
  private missionShown: string | undefined;
  /**
   * Lot M3 (D-139): the running mission's files that do not exist yet (step 0, for the mission
   * state); the step of its answer ("fails before, passes after") and its instruction; the files
   * its work changed, as the changes were applied; the check that runs now (the activity line);
   * the time of the newest evidence (each later than the one before).
   */
  private missionMissing: { id: string; files: Set<string> } | undefined;
  private missionStep: { id: string; step: MissionStep; text: string } | undefined;
  private missionChanged: { id: string; files: ChangedFile[] } | undefined;
  /**
   * Lot M4 (D-140, M3's measure): the tests written first whose change the implementation already
   * asked once (refused `tests_locked`); a second change is applied, and the requirements of that
   * step lose the proof of "fails before" (`released`, applied before the next verdicts).
   */
  private lockedTried = new Set<string>();
  private released: { id: string; requirements: Set<string> } | undefined;
  /**
   * Lot M4 (D-140): whether missions are driven one requirement at a time; the step that runs now
   * (the mission, its requirement, the words of the system message, how the model finished it;
   * no requirement for the final text).
   */
  private readonly offerOrchestrator: boolean;
  /** Lot M4c (D-143): whether each message reads its model's profile. */
  private readonly modelProfiles: boolean;
  private readonly forcedProfile: ProfileName | undefined;
  private readonly rejectedFacts: boolean;
  private readonly rejectedNamed: boolean;
  private readonly rerunCommands: boolean;
  private readonly refuseLeftOutText: boolean;
  private readonly tolerantDecomposition: boolean;
  private readonly maskWithoutNote: boolean;
  private readonly wholeFileEdits: boolean;
  private readonly refuseThirdTimeout: boolean;
  private readonly handOverBeforeMask: boolean;
  private readonly boundedDecomposition: boolean;
  private readonly repeatsAfterNextStep: boolean;
  private readonly returnOpenMission: boolean;
  private readonly retryCutReasoning: boolean;
  private readonly stoppedNotPass: boolean;
  private readonly sameTextsAdvice: boolean;
  private readonly inventedLeftOutText: boolean;
  private focus:
    | { id: string; requirement?: string; text: string; finished?: Finish; changed: string[] }
    | undefined;
  /** Lot M4: the changes applied in the mission's answer, and how many its last check saw. */
  private missionEdits = 0;
  private checkedEdits = 0;
  private checking: string | undefined;
  private evidenceClock = 0;
  /**
   * Lot M3 (D-139): the profile files an applied change of the open mission's conversation touched
   * before its work began: their commands do not run without a click (`verify.touchedDefinitions`).
   */
  private definitionsTouched: ReadonlySet<string> = new Set();
  private backgroundTimer: ReturnType<typeof setTimeout> | undefined;
  /**
   * Lot P5b: the digest of each file as the agent last read or wrote it, by conversation and path,
   * in memory only: a file changed on disk since counts as not read.
   */
  private readonly knownFiles = new Map<string, string>();
  /** Lot P5c: the files the open conversation changed, as read last. */
  private files: FileOfList[] = [];
  private filesTicket = 0;

  constructor(
    private readonly host: SessionHost,
    options: SessionOptions = {},
  ) {
    const send = options.send ?? streamChat;
    // Lot P4f: every request of the session, summaries included, goes through the server's line.
    this.send = (...request) => this.sendInLine(send, ...request);
    this.line = host.line ?? new WindowLine();
    this.commandTurns = host.commandTurns ?? new CommandTurns();
    this.commandLimitMs = options.commandLimitMs ?? COMMAND_TIME_LIMIT_MS;
    this.hookLimitMs = options.hookLimitMs ?? HOOK_TIME_LIMIT_MS;
    this.background = host.background ?? new BackgroundDesk();
    this.backgroundAfterMs = options.backgroundAfterMs ?? BACKGROUND_AFTER_MS;
    this.offerRename = options.offerRename ?? OFFER_RENAME;
    this.offerQuestions = options.offerQuestions ?? OFFER_QUESTIONS;
    this.folderRules = options.folderRules === true;
    this.offerPrograms = options.offerPrograms ?? OFFER_PROGRAMS;
    this.offerSearch = options.offerSearch ?? OFFER_SEARCH;
    this.offerMission = options.offerMission ?? OFFER_MISSION;
    this.offerOrchestrator = options.offerOrchestrator ?? OFFER_ORCHESTRATOR;
    this.modelProfiles = options.modelProfiles ?? MODEL_PROFILES;
    this.forcedProfile = options.forcedProfile;
    this.rejectedFacts = options.rejectedFacts ?? REJECTED_FACTS;
    this.rejectedNamed = options.rejectedNamed ?? REJECTED_NAMED;
    this.rerunCommands = options.rerunCommands ?? RERUN_COMMANDS;
    this.refuseLeftOutText = options.refuseLeftOutText ?? REFUSE_LEFT_OUT_TEXT;
    this.tolerantDecomposition = options.tolerantDecomposition ?? TOLERANT_DECOMPOSITION;
    this.maskWithoutNote = options.maskWithoutNote ?? MASK_WITHOUT_NOTE;
    this.wholeFileEdits = options.wholeFileEdits ?? WHOLE_FILE_EDITS;
    this.refuseThirdTimeout = options.refuseThirdTimeout ?? REFUSE_THIRD_TIMEOUT;
    this.handOverBeforeMask = options.handOverBeforeMask ?? HAND_OVER_BEFORE_MASK;
    this.boundedDecomposition = options.boundedDecomposition ?? BOUNDED_DECOMPOSITION;
    this.repeatsAfterNextStep = options.repeatsAfterNextStep ?? REPEATS_AFTER_NEXT_STEP;
    this.returnOpenMission = options.returnOpenMission ?? RETURN_OPEN_MISSION;
    this.retryCutReasoning = options.retryCutReasoning ?? RETRY_CUT_REASONING;
    this.stoppedNotPass = options.stoppedNotPass ?? STOPPED_NOT_PASS;
    this.sameTextsAdvice = options.sameTextsAdvice ?? SAME_TEXTS_ADVICE;
    this.inventedLeftOutText = options.inventedLeftOutText ?? INVENTED_LEFT_OUT_TEXT;
    // A command that went on, or ended: the line above the message box, and the end in its thread.
    this.leaveBackground = this.background.onChange(() => {
      if (!this.closing) {
        this.deliverEnds();
        this.postState();
      }
    });
    this.random = options.random ?? Math.random;
    this.statusEveryMs = options.statusEveryMs ?? STATUS_EVERY_MS;
    this.answerUpdateMs = options.answerUpdateMs ?? ANSWER_UPDATE_MS;
    this.saveEveryMs = options.saveEveryMs ?? SAVE_EVERY_MS;
    this.pauses = options.pauses ?? PAUSES;
    this.sleep = options.sleep ?? sleepFor;
    this.compactShare = options.compactShare ?? COMPACT_SHARE;
    this.model = host.preferredModel();
    this.current = newConversation(host.newId(host.clock()), host.clock(), this.model);
    this.checkpoints = { id: this.current.id, edits: [] };
    this.mode = host.initialMode?.() ?? DEFAULT_MODE;
  }

  /** Loads the saved conversations and opens the newest; runs once. */
  start(): Promise<void> {
    this.starting ??= this.load();
    return this.starting;
  }

  /** A message from the webview: validated first, dropped and counted when it is not one. */
  async receive(raw: unknown): Promise<void> {
    const message = parseWebviewMessage(raw);
    if (message === undefined) {
      this.host.log({ call: "webview", durationMs: 0, dropped: 1 });
      return;
    }
    await this.handle(message);
  }

  /** The open conversation (for tests and the adapter). */
  get conversation(): Conversation {
    return this.current;
  }

  get busy(): boolean {
    return this.phase !== "idle";
  }

  // --- Lot P4e (D-069): what the tabs' coordinator asks of a session -------------------------------

  /**
   * Loads the list of saved conversations and opens `id` (quietly: a missing or unreadable file
   * leaves the new conversation), or nothing for a new tab; runs once, as `start`.
   */
  startOn(id: string | undefined): Promise<void> {
    this.starting ??= this.loadOn(id);
    return this.starting;
  }

  private async loadOn(id: string | undefined): Promise<void> {
    try {
      this.history = await this.host.store.list();
    } catch (error) {
      this.storeFailed(error, PANEL.loadFailed);
      return;
    }
    if (id !== undefined) {
      await this.open(id, true);
    }
  }

  /** Whether this tab works: an answer runs, a message is on its way, or a menu's action runs. */
  get working(): boolean {
    return this.busy || this.sending > 0 || this.acting;
  }

  /** Whether a change or a command of the open answer waits for the user's decision. */
  get waitingForUser(): boolean {
    return (
      this.awaiting !== undefined ||
      this.card?.state === "asking" ||
      this.card?.state === "long" ||
      // Lot P8f: a question waits for its answer.
      this.question !== undefined
    );
  }

  /** Lot P5b: this tab's command waits for the one of another tab to end. */
  get waitingForCommand(): boolean {
    return this.card?.state === "turn";
  }

  /** Lot P4f: whether the server shares its line between requests, so that tabs send together. */
  get sendsTogether(): boolean {
    return this.serverFacts.callerFairness === true;
  }

  /** Lot P4f: this tab's request waits in the server's line, at this place when it is known. */
  get inLine(): { position?: number; desktop?: true } | undefined {
    // Lot R8 (D-153): a request the desktop application holds back waits in a line too.
    if (this.busy && this.desktopWait) {
      return { desktop: true };
    }
    const said = this.serverSays;
    if (!this.busy || said?.phase !== "queued") {
      return undefined;
    }
    return said.position === undefined ? {} : { position: said.position };
  }

  /** Whether the tab holds nothing yet: no message, no draft, no image, nothing queued or running. */
  get isEmpty(): boolean {
    return (
      this.current.turns.length === 0 &&
      this.draft.trim() === "" &&
      this.pending.length === 0 &&
      (this.current.queued ?? []).length === 0 &&
      !this.working
    );
  }

  /**
   * The server's facts as another tab read them (the model list, the windows, the roles, the
   * engine's state) and the mode last picked in this window, so that a new tab asks nothing again.
   */
  shareFrom(source: ChatSession): void {
    this.models = [...source.models];
    this.range = [...source.range];
    this.reasoningCards = new Map(source.reasoningCards);
    this.toolModels = new Set(source.toolModels);
    this.visionModels = new Set(source.visionModels);
    this.windows = new Map(source.windows);
    this.serverFacts = {
      ...source.serverFacts,
      maxWindows: new Map(source.serverFacts.maxWindows),
    };
    this.runtimeDown = source.runtimeDown;
    this.edition = source.edition;
    this.namedEdition = source.namedEdition;
    this.connectionNotice = source.connectionNotice;
    this.catalogue = source.catalogue;
    this.agentsFeature = source.agentsFeature;
    if (source.lastPick !== undefined) {
      this.lastPick = source.lastPick;
    }
    // Lot P9a (D-128): a tab open on the earlier server starts again too, unless the user picked.
    const moved =
      this.listedFrom !== undefined && this.listedFrom !== source.listedFrom && !this.chosen();
    this.listedFrom = source.listedFrom;
    if (this.models.length > 0) {
      // Lot P6a: a new tab starts as the first one did, on the server's default model.
      this.firstModel = source.firstModel;
      this.chooseModel(moved ? undefined : this.model, this.firstModel);
    }
    this.postState();
  }

  /**
   * The user's title for the open conversation (a double click on its tab); saved at once when the
   * conversation has messages, else with its first one. `false` when the title is not one.
   */
  retitle(title: string): boolean {
    const given = userTitle(title);
    if (given === undefined) {
      return false;
    }
    if (given !== this.current.title) {
      this.current.title = given;
      if (this.current.turns.length > 0) {
        this.upsertSummary(this.current);
        this.save(this.current);
      }
      this.postState();
    }
    return true;
  }

  /** Another tab saved a conversation: History shows it, drawn again when it is new or renamed. */
  noteSaved(saved: ConversationSummary): void {
    const before = this.history.find((entry) => entry.id === saved.id);
    this.history = sortSummaries([saved, ...this.history.filter((entry) => entry.id !== saved.id)]);
    if (before === undefined || before.title !== saved.title) {
      this.postState();
    }
  }

  /** Another tab, or the coordinator, removed a conversation from the store. */
  noteRemoved(id: string): void {
    if (this.history.some((entry) => entry.id === id)) {
      this.history = this.history.filter((entry) => entry.id !== id);
      this.postState();
    }
  }

  /** This tab's turn came: the message that waited for another tab goes now. */
  async takeTurn(): Promise<void> {
    if (this.working || (this.current.queued ?? []).length === 0) {
      return;
    }
    await this.sendQueued(this.current);
  }

  /**
   * The tab closes: its answer, if one runs, is stopped (its text so far is kept, as after Stop)
   * and its queue stays saved, unsent; resolves once every save has landed.
   */
  async close(): Promise<void> {
    this.closing = true;
    // Lot P7g: its commands in the background go on; their ends wait for the conversation.
    this.leaveBackground();
    while (this.working) {
      this.stop();
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    this.clearTimers();
    await this.flush();
  }

  /** A message waits for another tab's answer: queued (text only), with a line that says so. */
  private waitTurn(raw: string, other: string): void {
    const text = withoutInvisible(raw).text;
    if (this.pending.length > 0) {
      // The queue holds text only (Lot P4d): a message with images stays in the composer.
      this.notice = TABS_PANEL.imagesWait(other);
      this.postState(raw);
      return;
    }
    if (text.trim() === "") {
      this.postState(raw);
      return;
    }
    const conversation = this.current;
    const queue = conversation.queued ?? [];
    if (queue.length >= MAX_QUEUED_MESSAGES) {
      this.notice = COMPOSER_PANEL.queueFull;
      this.postState(raw);
      return;
    }
    conversation.queued = [...queue, { text: raw, at: this.host.clock() }];
    this.host.log({ call: "queue", durationMs: 0, queued: conversation.queued.length });
    if (conversation.turns.length > 0) {
      this.save(conversation);
    }
    this.notice = TABS_PANEL.waitsFor(other);
    this.postState();
  }

  /** The coordinator is told when this tab's work has ended. */
  private settled(): void {
    if (!this.working) {
      // Lot P7g: a command in the background that ended while the answer ran.
      const before = this.current.turns[this.current.turns.length - 1];
      const known = before?.role === "assistant" ? (before.backgroundEnds?.length ?? 0) : 0;
      this.deliverEnds();
      const after = this.current.turns[this.current.turns.length - 1];
      if (after?.role === "assistant" && (after.backgroundEnds?.length ?? 0) !== known) {
        this.postState();
      }
      // Lot P8a: the answer may have changed the project's scripts.
      void this.readScripts();
      this.host.workEnded?.();
    }
  }

  /** The workspace's trust or folders changed: the line about the tools is drawn again. */
  toolsChanged(): void {
    this.postState();
    // Lot P8b: a skill switched in Manage, or a folder trusted, changes the line of the skills.
    const model = this.model;
    if (model !== undefined && this.toolsFor(model)) {
      void this.readSkillOffer(model).then(() => this.postState());
    }
  }

  /** Lot P2s: the setting `progressDisplay` changed: the panel is told at once, no reload. */
  progressChanged(): void {
    this.postState();
  }

  /** Lot P2g: the view was hidden or closed: what is put in its composer waits for its `ready`. */
  viewHidden(): void {
    this.viewReady = false;
  }

  /**
   * Lot P2g: the active editor, its selection, its document or one of the two settings changed
   * (the adapter calls this a moment after a burst of events): the pill is drawn again. A key the
   * user's X left out is forgotten once another file is shown.
   */
  async editorChanged(): Promise<void> {
    const editor = this.host.editor;
    if (editor === undefined) {
      return;
    }
    this.editorTicket += 1;
    const ticket = this.editorTicket;
    let view: ViewEditorContext | undefined;
    try {
      const facts = editor.facts();
      this.editorFacts = facts;
      if (this.detached !== undefined && !sameFile(this.detached, facts)) {
        this.detached = undefined;
      }
      const choice = contextFor(facts, editor.settings(), this.detached);
      if (choice !== undefined && facts !== undefined) {
        const place = await this.placeOf(facts);
        view = {
          kind: choice.kind,
          name: choice.name,
          ...(choice.from === undefined ? {} : { from: choice.from }),
          ...(choice.to === undefined ? {} : { to: choice.to }),
          ...(place.pathOnly ? { pathOnly: true as const } : {}),
        };
      }
    } catch {
      view = undefined;
    }
    if (ticket !== this.editorTicket) {
      return;
    }
    if (JSON.stringify(view) !== JSON.stringify(this.editorView)) {
      this.editorView = view;
      this.postState();
    }
  }

  /**
   * Lot P2g: where the editor's file stands: its path relative to its workspace folder when it
   * lies in one (the real path, links followed), and whether the project's `.gitignore` or the
   * editor's exclude settings leave it out (its path only then). A file outside every folder, or a
   * new document, keeps the path or the name the editor gives. Never throws.
   */
  private async placeOf(facts: EditorFacts): Promise<ContextPlace> {
    const absolute = facts.absolute;
    if (absolute === undefined) {
      return { display: facts.name, inside: false, pathOnly: false };
    }
    const workspace = this.host.workspace;
    for (const root of workspace?.roots() ?? []) {
      if (workspace === undefined) {
        break;
      }
      let display: string;
      try {
        display = (await resolvePath(workspace.fs, [root], absolute)).display;
      } catch {
        continue;
      }
      let pathOnly = this.host.editor?.excluded?.(display) === true;
      if (!pathOnly) {
        pathOnly = await isGitIgnored(workspace.fs, root, display).catch(() => false);
      }
      return { display, inside: true, pathOnly };
    }
    return { display: absolute, inside: false, pathOnly: false };
  }

  /**
   * Lot P2g: the editor's context for the message being sent, read now (the reference's way: the
   * context of the moment of Send), as one record: the selection's text (bounded by its share of
   * the window, with a note when cut) or the open file's sentence. `undefined` when nothing goes.
   */
  private async collectEditorContext(model: string): Promise<MentionRecord | undefined> {
    const editor = this.host.editor;
    if (editor === undefined) {
      return undefined;
    }
    try {
      const limit = selectionLimitChars(this.windowOf(model), GUARD_CHARS_PER_TOKEN);
      const facts = editor.facts(limit + 1);
      if (this.detached !== undefined && !sameFile(this.detached, facts)) {
        this.detached = undefined;
      }
      const choice = contextFor(facts, editor.settings(), this.detached);
      if (choice === undefined || facts === undefined) {
        return undefined;
      }
      return contextRecord(choice, facts, await this.placeOf(facts), limit);
    } catch {
      return undefined;
    }
  }

  /** Lot P2g: the pill's X: what it shows is left out of the next message. */
  private async detachContext(what: "file" | "selection"): Promise<void> {
    const editor = this.host.editor;
    if (editor === undefined) {
      return;
    }
    let choice: EditorChoice | undefined;
    try {
      choice = contextFor(editor.facts(), editor.settings(), this.detached);
    } catch {
      choice = undefined;
    }
    // A pill that no longer shows the same thing (the editor moved on) is not removed blindly.
    if (choice !== undefined && choice.kind === what) {
      this.detached = choice.key;
    }
    await this.editorChanged();
  }

  /**
   * Lot P2g: puts references in the composer (Alt+K, Add to Chat): the view is revealed; a ready
   * composer inserts each at its caret followed by a space, never twice; one that is hidden or
   * still loading gets them in its draft at its `ready`, in the order asked (fixed here, before
   * any wait), at most `MAX_QUEUED_INSERTS`.
   */
  insertIntoComposer(texts: readonly string[]): void {
    if (texts.length === 0) {
      return;
    }
    if (this.viewReady) {
      this.host.post({ type: "insert", texts: [...texts] });
    } else {
      for (const text of texts) {
        if (this.pendingInserts.length < MAX_QUEUED_INSERTS) {
          this.pendingInserts.push(text);
        }
      }
    }
    this.host.revealView?.();
  }

  /**
   * Lot P6b: the text of a dictation made in this tab: at the caret of its composer when it is
   * shown, else at the end of its draft, for when it is. Never sent.
   */
  insertDictated(text: string): void {
    if (this.viewReady) {
      this.host.post({ type: "dictated", text });
      return;
    }
    this.draft = afterDraft(this.draft, text);
    void this.markDraft(this.draft).catch(() => undefined);
  }

  /**
   * Lot P4d, Focus Input (Cmd+Esc, Alt+Y on Windows, Ctrl+Esc on Linux, as the reference): the
   * view is revealed and its composer takes the focus, at once or at its `ready`.
   */
  focusInput(): void {
    if (this.viewReady) {
      this.host.post({ type: "focus" });
    } else {
      this.pendingFocus = true;
    }
    this.host.revealView?.();
  }

  /**
   * Lot P8j (D-105), Go to the Last Answer: the view is revealed and the heading of the last
   * answer takes the focus, so that a screen reader reads on from there.
   */
  focusLastAnswer(): void {
    if (this.viewReady) {
      this.host.post({ type: "focusAnswer" });
    } else {
      this.pendingAnswerFocus = true;
    }
    this.host.revealView?.();
  }

  /**
   * Lot P4d: the opt-in key for a new conversation (Cmd+N, Ctrl+N), as the panel's button does;
   * nothing while an answer runs.
   */
  newConversationKey(): void {
    this.openNew();
  }

  /**
   * Lot P2g, Alt+K: a reference to the active editor's file and its selected lines
   * (`@path#5-10`, the bare `@path` with nothing selected), the path relative to the first
   * workspace folder when it lies in it. A path that cannot be a reference gives a warning.
   */
  insertReference(): void {
    const started = this.host.clock();
    let facts: EditorFacts | undefined;
    try {
      facts = this.host.editor?.facts();
    } catch {
      facts = undefined;
    }
    if (facts?.absolute === undefined) {
      facts = this.editorFacts;
    }
    if (facts?.absolute === undefined) {
      this.host.log({
        call: "insert_reference",
        durationMs: Math.max(0, this.host.clock() - started),
        insert: 0,
      });
      return;
    }
    const place = workingPath(
      facts.absolute,
      this.host.workspace?.roots() ?? [],
      this.host.platform ?? process.platform,
    );
    const range =
      facts.selection === undefined
        ? undefined
        : { from: facts.selection.fromLine, to: facts.selection.toLine };
    const { texts, refused } = referencesFor([place], range);
    if (refused > 0) {
      this.host.notify?.("warning", EDITOR_PANEL.cannotRefer(refused));
    }
    this.insertIntoComposer(texts);
    this.host.log({
      call: "insert_reference",
      durationMs: Math.max(0, this.host.clock() - started),
      insert: texts.length,
    });
  }

  /**
   * Lot P2g, Add to Chat: one reference per file or folder chosen in the Explorer or in Source
   * Control (their addresses), as a drop gives them; a path that cannot be one gives a warning.
   */
  addToChat(uris: readonly string[]): void {
    const started = this.host.clock();
    const roots = this.host.workspace?.roots() ?? [];
    const platform = this.host.platform ?? process.platform;
    const { texts, refused } = referencesFor(
      uris.slice(0, MAX_DROPPED).map((uri) => pathFromUri(uri, roots, platform)),
    );
    if (refused > 0) {
      this.host.notify?.("warning", EDITOR_PANEL.cannotRefer(refused));
    }
    this.insertIntoComposer(texts);
    this.host.log({
      call: "add_to_chat",
      durationMs: Math.max(0, this.host.clock() - started),
      insert: texts.length,
      ...(refused === 0 ? {} : { skipped: refused }),
    });
  }

  /**
   * Lot P4c, **Fix with Cabinet Coder** (the quick fix on an error or a warning): the reference's
   * sentence, `Fix this problem in @path#line`, and the problem on its own line go into the
   * composer, as Alt+K's references do (`problems.fixComposerText`); nothing is sent. The message is content: the log gets counts only. In a workspace that is
   * not trusted the composer is filled all the same; the tools stay off as they are.
   */
  fixWith(problems: readonly EditorProblem[]): void {
    const started = this.host.clock();
    const chosen = problemToFix(problems);
    const texts: string[] = [];
    if (chosen !== undefined) {
      const place = workingPath(
        chosen.absolute,
        this.host.workspace?.roots() ?? [],
        this.host.platform ?? process.platform,
      );
      const line = chosen.line + 1;
      const reference = referencesFor([place], { from: line, to: line });
      if (reference.refused > 0) {
        this.host.notify?.("warning", EDITOR_PANEL.cannotRefer(reference.refused));
      }
      const text = fixComposerText(reference.texts[0], chosen);
      if (text !== "") {
        texts.push(text);
      }
    }
    this.insertIntoComposer(texts);
    this.host.log({
      call: "fix_with",
      durationMs: Math.max(0, this.host.clock() - started),
      insert: texts.length,
      problems: problems.length,
      errors: problems.filter((problem) => problem.severity === "error").length,
    });
  }

  /**
   * Lot P8i (D-104): a conversation as Markdown, saved where the user says: a saved one of History
   * by its id, or the one shown. The editor asks whether the tools' results go with it (they hold
   * the project's code). The log has the length only.
   */
  async exportConversation(id?: string): Promise<void> {
    const started = this.host.clock();
    let conversation: Conversation | undefined;
    if (id === undefined || id === this.current.id) {
      conversation = this.current.turns.length > 0 ? this.current : undefined;
    } else {
      const loaded = await this.host.store.load(id).catch(() => undefined);
      conversation = typeof loaded === "object" ? loaded : undefined;
    }
    const save = this.host.saveExport;
    if (conversation === undefined || save === undefined) {
      if (conversation === undefined) {
        this.host.notify?.("warning", CODE_PANEL.nothingToExport);
      }
      return;
    }
    const chosen = conversation;
    const day = exportDay(this.host.clock());
    let chars = 0;
    const saved = await save
      .call(this.host, exportFileName(chosen.title), (results) => {
        const text = conversationMarkdown(chosen, { results, day });
        chars = text.length;
        return text;
      })
      .catch(() => false);
    this.host.log({
      call: "export",
      durationMs: Math.max(0, this.host.clock() - started),
      insert: saved ? 1 : 0,
      chars,
    });
  }

  /**
   * Lot P8h (D-103): the one request of an edit in place, with this tab's model at its least
   * reasoning level, the user's and the project's rules, no tool and no conversation; it waits in
   * the server's line as any request of this window (`sendInLine`). Never throws; nothing of it is
   * saved, and the log has durations and counts only.
   */
  async editInPlace(
    request: InPlaceRequest,
    signal: AbortSignal,
    onFirst: () => void,
  ): Promise<{ ok: true; answer: string } | { ok: false; end: Exclude<InPlaceEnd, "shown"> }> {
    if (this.model === undefined) {
      await this.fetchModels().catch(() => undefined);
    }
    const model = this.model;
    if (model === undefined || this.runtimeDown) {
      return { ok: false, end: "no_model" };
    }
    const resolved = await this.resolveServer().catch(() => undefined);
    if (resolved === undefined || !resolved.ok) {
      return { ok: false, end: "no_server" };
    }
    const memory = await this.readMemory(model);
    const levels = choosableLevels(this.reasoningCards.get(model));
    const body: ChatBody = {
      model,
      messages: inPlaceMessages(request, withRules(INPLACE_PROMPT, this.userRules, memory)),
      stream: true,
      stream_options: { include_usage: true },
      ...(levels === undefined ? {} : { reasoning_effort: levels[0] as string }),
    };
    let answer = "";
    let result: ChatResult;
    try {
      result = await this.send(
        resolved.options,
        body,
        {
          onFirstEvent: onFirst,
          onText: (delta) => {
            answer += delta;
          },
          // Lot R8 (D-153): a request the desktop application stopped goes again from nothing.
          onDropped: () => {
            answer = "";
          },
        },
        signal,
        (record) => this.host.log(record),
        () => this.host.clock(),
      );
    } catch {
      return { ok: false, end: signal.aborted ? "stopped" : "failed" };
    }
    if (signal.aborted || result.outcome === "stopped") {
      return { ok: false, end: "stopped" };
    }
    // An answer cut by its length would be half a change: it is not shown.
    if (result.outcome !== "complete" || result.finish === "length") {
      return { ok: false, end: "failed" };
    }
    return { ok: true, answer };
  }

  /**
   * Lot P2g: files dropped on the panel (the reference's way). Each `file:` or `vscode-remote:`
   * address becomes a reference inserted at the caret; another address is dropped silently; a
   * path that cannot be a reference gives a warning. A file of the system outside every workspace
   * folder that the drop also carried as a file is attached as a paste is (the panel's tools do
   * not read outside the project), and so are the files when no reference could be inserted.
   */
  private dropFiles(uris: readonly string[], files: boolean): void {
    const started = this.host.clock();
    const roots = this.host.workspace?.roots() ?? [];
    const platform = this.host.platform ?? process.platform;
    const paths: string[] = [];
    let outside = 0;
    for (const uri of uris) {
      const found = pathFromUri(uri, roots, platform);
      if (found === undefined) {
        continue;
      }
      if (files && !insideAny(found, roots, platform)) {
        outside += 1;
        continue;
      }
      paths.push(found);
    }
    const { texts, refused } = referencesFor(paths);
    if (refused > 0) {
      this.host.notify?.("warning", EDITOR_PANEL.cannotRefer(refused));
    }
    const attach = files && (outside > 0 || texts.length === 0);
    if (texts.length > 0 || attach) {
      this.host.post({ type: "insert", texts, ...(attach ? { attachFiles: true as const } : {}) });
    }
    this.host.log({
      call: "drop",
      durationMs: Math.max(0, this.host.clock() - started),
      drop: uris.length,
      insert: texts.length,
      ...(refused === 0 ? {} : { skipped: refused }),
    });
  }

  /** Lot P2s: the display the user chose; `full` when the setting is unset or unknown. */
  private progress(): ProgressDisplay {
    return this.host.progressDisplay?.() ?? "full";
  }

  /** Lot P2s: a step begins now (its time is measured without the user's waits). */
  private beginStep(): void {
    this.stepStartedAt = this.host.clock();
    this.stepWaitedBase = this.waited;
    this.liveReasoning = "";
  }

  /** Lot P2s: how long the step in progress has taken, the user's waits left out. */
  private stepElapsed(): number | undefined {
    return this.stepStartedAt === undefined
      ? undefined
      : Math.max(0, this.host.clock() - this.stepStartedAt - (this.waited - this.stepWaitedBase));
  }

  /** Stops the open request, if any. */
  stop(): void {
    this.controller?.abort();
  }

  /** Waits for every save started so far (tests, and the adapter when the view goes away). */
  async flush(): Promise<void> {
    await this.saving;
  }

  /**
   * The model list again (start, a changed connection, a refused alias). `prefetched` is a list
   * request already sent by the caller (the status bar's check at start), shared instead of a
   * second one.
   */
  refreshModels(prefetched?: Promise<ModelsResult>): Promise<void> {
    const run = this.fetchModels(prefetched);
    this.refreshing = run;
    const clear = (): void => {
      if (this.refreshing === run) {
        this.refreshing = undefined;
      }
    };
    run.then(clear, clear);
    return run;
  }

  /** The connection now, and whose server it is (Lot P6d). */
  private async resolveServer(): Promise<SessionResolution> {
    const resolved = await this.host.resolve();
    if (resolved.ok) {
      this.edition = this.namedEdition ?? resolved.edition ?? "server";
    }
    return resolved;
  }

  private async fetchModels(prefetched?: Promise<ModelsResult>): Promise<void> {
    const ticket = ++this.modelTicket;
    // A shared request is joined first, so its failure is never left unobserved.
    const shared = prefetched?.then(
      (result) => ({ ok: true as const, result }),
      (error: unknown) => ({ ok: false as const, error }),
    );
    // Lot P8e: a list read again may come from another server; its own word is waited for.
    this.namedEdition = undefined;
    const resolved = await this.resolveServer();
    if (ticket !== this.modelTicket) {
      return;
    }
    if (!resolved.ok) {
      this.connectionNotice = describeNoServer(resolved.reason);
      this.postState();
      return;
    }
    try {
      let result: ModelsResult;
      if (shared === undefined) {
        result = await getModels(resolved.options);
      } else {
        const outcome = await shared;
        if (!outcome.ok) {
          throw outcome.error;
        }
        result = outcome.result;
      }
      if (ticket !== this.modelTicket) {
        return;
      }
      // Lot P8e: the edition the server names wins over what this computer holds (Lot P6d), so a
      // Personal edition reached elsewhere is said as such; a server that names none keeps that.
      if (result.edition !== undefined) {
        this.namedEdition = result.edition;
        this.edition = result.edition;
      }
      // Lot P4a (D-064): the tested range first; a model the menu leaves out is not offered.
      // Lot P7i (server D-170): a model of completion while typing is never a conversation's.
      const menu = modelMenu(result.models.filter((model) => model.completion !== true));
      // Lot P7m (D-121, server D-171): the editor's default the list names comes first, and then
      // the health is not read; an older server's list names none, and D-119 decides.
      const listed = listedStartModel(menu, result.defaultModel);
      let health: HealthFacts = {};
      // Lot P9a (D-128): another server than the one the model in force came from.
      const server = resolved.options.baseUrl;
      const before = this.listedFrom ?? this.host.panelServer?.();
      const moved = before !== undefined && before !== server && !this.chosen();
      if (
        listed === undefined &&
        menu.range.length > 0 &&
        (moved || this.needsStartModel(menu.order))
      ) {
        health = await this.serverHealth(resolved.options);
        if (ticket !== this.modelTicket) {
          return;
        }
      }
      this.models = menu.order;
      this.range = menu.range;
      this.reasoningCards = new Map(
        result.models.flatMap((model) =>
          model.reasoning === undefined ? [] : [[model.id, model.reasoning] as const],
        ),
      );
      this.toolModels = new Set(
        result.models.filter((model) => model.tools).map((model) => model.id),
      );
      this.visionModels = new Set(
        result.models.filter((model) => model.vision).map((model) => model.id),
      );
      this.windows = new Map(
        result.models.flatMap((model) =>
          model.contextWindow === undefined ? [] : [[model.id, model.contextWindow] as const],
        ),
      );
      this.serverFacts = {
        maxWindows: new Map(
          result.models.map((model) => [model.id, model.maxContextWindow ?? null]),
        ),
      };
      if (result.features.stopAtEveryStage !== undefined) {
        this.serverFacts.stopAtEveryStage = result.features.stopAtEveryStage;
      }
      if (result.features.reasoningRoundTrip !== undefined) {
        this.serverFacts.reasoningRoundTrip = result.features.reasoningRoundTrip;
      }
      for (const flag of ["callerFairness", "queueStatus", "phases"] as const) {
        const said = result.features[flag];
        if (said !== undefined) {
          this.serverFacts[flag] = said;
        }
      }
      // Lot P4a: an engine that is down is said as such, not as models without tools.
      this.runtimeDown = runtimeLooksDown(result.models);
      // Lot P8e (D-099): a list read empty is said at once, not only at the next message (D-064).
      this.connectionNotice = this.runtimeDown
        ? describeRuntimeDown(this.edition)
        : menu.order.length === 0
          ? describeNoModels(this.edition)
          : undefined;
      this.firstModel = listed ?? startModel(menu, health.defaultModel, health.memoryGb);
      const was = this.model;
      this.chooseModel(moved ? undefined : this.model, this.firstModel);
      if (moved) {
        this.modelChanged(was);
      }
      this.listedFrom = server;
      if (before !== server) {
        this.host.rememberPanelServer?.(server);
      }
      // Lot P3: the catalogue of roles, when the server says it has one.
      this.agentsFeature = result.features.agents;
      await this.fetchRoles(resolved.options);
    } catch (error) {
      if (ticket === this.modelTicket) {
        this.connectionNotice = describeCode(codeOf(error), this.edition);
      }
    }
    this.postState();
  }

  /**
   * Lot P3: reads the catalogue of roles again. A server without one (`features.agents` false), a
   * failure or a malformed body is an empty catalogue, never a notice: the picker then offers only
   * "No role". Each answer is logged with its counts only.
   */
  private async fetchRoles(options: ClientOptions): Promise<void> {
    const ticket = ++this.rolesTicket;
    if (!this.agentsFeature) {
      this.catalogue = EMPTY_CATALOGUE;
      return;
    }
    const started = this.host.clock();
    let catalogue: RoleCatalogue;
    try {
      catalogue = await getAgents({ ...options, onCall: undefined });
      this.host.log({
        call: "agents",
        status: 200,
        durationMs: this.host.clock() - started,
        roles: catalogue.roles.length,
        dropped: catalogue.dropped,
      });
    } catch (error) {
      catalogue = EMPTY_CATALOGUE;
      this.host.log({
        call: "agents",
        durationMs: this.host.clock() - started,
        code: codeOf(error),
      });
    }
    if (ticket === this.rolesTicket) {
      this.catalogue = catalogue;
    }
  }

  /** Lot P3: the roles the user may choose, in the catalogue's order. */
  private choosableRoles(): Role[] {
    return this.catalogue.roles.filter((role) => role.userInvocable);
  }

  /** Lot P3: the role in force for a conversation: its id, found among the roles the user may choose. */
  private roleOf(conversation: Conversation): Role | undefined {
    const id = conversation.role;
    return id === undefined ? undefined : this.choosableRoles().find((role) => role.id === id);
  }

  /** Lot P3: the role menu opened: the catalogue is read again, then the picker is drawn. */
  private async refreshRoles(): Promise<void> {
    const resolved = await this.resolveServer();
    if (resolved.ok) {
      await this.fetchRoles(resolved.options);
    }
    this.postState();
  }

  /**
   * Lot P3: the role of the open conversation. Its model, when the server lists it, is chosen too
   * (the user can still change it). Saved at once when the conversation already has messages;
   * otherwise with its first one.
   */
  private selectRole(id: string | null): void {
    const role = id === null ? undefined : this.choosableRoles().find((each) => each.id === id);
    if (id !== null && role === undefined) {
      this.postState();
      return;
    }
    if (role === undefined) {
      delete this.current.role;
    } else {
      this.current.role = role.id;
      if (role.model !== undefined && this.models.includes(role.model)) {
        const before = this.model;
        this.model = role.model;
        this.picked = true;
        this.host.rememberModel(role.model);
        this.notice = undefined;
        this.modelChanged(before);
      }
    }
    if (this.current.turns.length > 0) {
      this.save(this.current);
    }
    this.postState();
  }

  private async handle(message: WebviewMessage): Promise<void> {
    switch (message.type) {
      case "ready":
        // A new webview has no image yet: each one is sent again with the state.
        this.shownKeys = new Set();
        await this.start();
        void this.readScripts();
        this.host.post({
          type: "labels",
          labels: labels(),
          maxChars: MAX_MESSAGE_CHARS,
          tooLong: PANEL.tooLong(MAX_MESSAGE_CHARS),
          maxImageBytes: MAX_IMAGE_BYTES,
        });
        // Lot P2g: the references asked while the composer was hidden or loading, in order.
        this.viewReady = true;
        // Lot P4d: the panel is shown again: the sign on its icon goes.
        this.clearBadge();
        if (this.pendingInserts.length > 0) {
          this.draft = appendToDraft(this.draft, this.pendingInserts);
          this.pendingInserts = [];
          void this.markDraft(this.draft).catch(() => undefined);
        }
        this.postState(this.draft);
        if (this.pendingFocus) {
          this.pendingFocus = false;
          this.host.post({ type: "focus" });
        }
        if (this.pendingAnswerFocus) {
          this.pendingAnswerFocus = false;
          this.host.post({ type: "focusAnswer" });
        }
        // Lot P4e: the change that waited in a tab not shown opens its diff now.
        if (this.diffLater) {
          this.diffLater = false;
          void this.showAwaiting();
        }
        await this.editorChanged();
        if (this.models.length === 0) {
          await (this.refreshing ?? this.refreshModels());
        }
        // Lot P2d: the line that names the project's instructions shows before the first message.
        if (this.model !== undefined && this.toolsFor(this.model)) {
          await this.readMemory(this.model);
          await this.readSkillOffer(this.model);
          this.postState();
        }
        return;
      case "draft":
        this.draft = message.text;
        // Lot P4d: once the user changes a held message, the line that held it goes.
        if (this.held !== undefined && message.text !== this.heldText) {
          this.held = undefined;
          this.postState();
        }
        await this.markDraft(message.text);
        return;
      case "queue":
        // Lot P8f: what is typed while a question waits answers it, in the user's own words.
        if (this.question !== undefined) {
          this.answerQuestion(this.question.ask, { text: message.text });
          return;
        }
        await this.enqueue(message.text);
        return;
      case "questionAnswer":
        this.answerQuestion(message.ask, message);
        return;
      case "queueRemove":
      case "queueEdit":
        this.takeFromQueue(message.index, message.type === "queueEdit");
        return;
      case "queueSendNow":
        await this.sendNow();
        return;
      case "textBack":
        this.textBack(message.turn);
        return;
      case "mentionQuery":
        await this.menu(message.id, message.query);
        return;
      case "slashQuery": {
        // Lot P7c: the project's own commands only in a folder the user trusts.
        const { fs, roots } = this.commandFiles();
        const items = await slashMenu(fs, roots, message.query);
        this.host.post({ type: "mentionResults", id: message.id, items, complete: true });
        return;
      }
      case "openMention":
        await this.openMention(message.turn, message.mention);
        return;
      case "detachContext":
        await this.detachContext(message.what);
        return;
      case "dropFiles":
        this.dropFiles(message.uris, message.files);
        return;
      case "dropHint": {
        const now = this.host.clock();
        if (now - this.lastDropHint >= DROP_HINT_EVERY_MS) {
          this.lastDropHint = now;
          this.host.notify?.("information", EDITOR_PANEL.dropHint);
        }
        return;
      }
      case "send":
        await this.sendMessage(message.text, {
          ...(message.images === true ? { images: true as const } : {}),
          ...(message.force === true ? { force: true as const } : {}),
        });
        return;
      case "stop":
        this.stop();
        return;
      case "newConversation":
        this.openNew();
        return;
      case "openConversation":
        await this.open(message.id);
        return;
      case "deleteConversation":
        await this.remove(message.id);
        return;
      case "selectModel":
        if (this.models.includes(message.model)) {
          const before = this.model;
          this.model = message.model;
          this.picked = true;
          this.host.rememberModel(message.model);
          this.notice = undefined;
          this.modelChanged(before);
        }
        this.postState();
        return;
      case "selectEffort":
        this.selectEffort(message.level);
        return;
      case "missionApprove":
      case "missionEdit":
      case "missionDefer":
      case "missionShow":
      case "missionCover":
        await this.missionClick(message);
        return;
      case "acceptEdit":
        await this.decide(true);
        return;
      case "rejectEdit":
        await this.decide(false);
        return;
      case "showDiff":
        await this.showAwaiting();
        return;
      case "changeAccept":
      case "changeReject":
      case "changeShow":
        await this.changeClick(message.type, message.ask, message.change);
        return;
      case "showChanges":
        await this.showFiles();
        return;
      case "showFileChanges":
        await this.showFiles(message.file);
        return;
      case "copyCode": {
        // The text comes from the extension's own copy of the conversation, never from the page.
        const turn = this.current.turns[message.turn];
        const text = turn === undefined ? undefined : codeBlocksOf(turn)[message.block];
        if (text !== undefined) {
          await this.host.copyText?.(text).catch(() => undefined);
        }
        return;
      }
      case "insertCode":
      case "newCodeFile":
      case "openDiagram": {
        // Lot P8i (D-104): the block's text from the extension's own copy, never the page's.
        const turn = this.current.turns[message.turn];
        const text = turn === undefined ? undefined : codeBlocksOf(turn)[message.block];
        if (text === undefined) {
          return;
        }
        const language = turn === undefined ? "" : (codeLanguagesOf(turn)[message.block] ?? "");
        try {
          if (message.type === "insertCode") {
            const put = (await this.host.insertCode?.(text)) ?? false;
            if (!put) {
              this.host.notify?.("warning", CODE_PANEL.noEditor);
            }
          } else if (message.type === "newCodeFile") {
            await this.host.openUntitled?.(text, language);
          } else if (language.toLowerCase() === "mermaid") {
            await this.host.openDiagram?.(text);
          }
        } catch {
          // The editor refused: nothing to say beyond what it showed.
        }
        return;
      }
      case "exportConversation":
        await this.exportConversation(message.id);
        return;
      case "remember":
        // Lot P8g (D-102): a user's message kept as a rule, only by the user's choice of a place.
        await this.remember(message.turn);
        return;
      case "copyAnswer": {
        // Lot P5b: the ended answer's own text, as the model wrote it, from the extension's copy.
        const turn = this.current.turns[message.turn];
        if (turn?.role === "assistant" && turn.state !== "pending" && turn.text.trim() !== "") {
          await this.host.copyText?.(turn.text).catch(() => undefined);
        }
        return;
      }
      case "checkNow": {
        // Lot P8a (D-092): only the last answer, its change still unchecked, while nothing runs.
        const turn = this.current.turns[message.turn];
        if (
          !this.working &&
          message.turn === this.current.turns.length - 1 &&
          turn?.role === "assistant" &&
          turn.state !== "pending" &&
          isUnchecked(
            answerReport(
              turn,
              this.backgroundEndsOf(),
              this.projectScripts,
              false,
              this.engineChecksOf(message.turn),
            ),
          )
        ) {
          await this.sendMessage(this.checkNowText());
        }
        return;
      }
      case "commandRun":
      case "commandReject":
      case "commandList":
      case "commandStop":
      case "commandWait":
      case "commandBackground":
        await this.commandClick(message.type, message.ask);
        return;
      case "backgroundShow":
      case "backgroundStop":
        await this.backgroundClick(message.type, message.number);
        return;
      case "emptyCommandList":
        this.host.saveCommandList?.([]);
        this.postState();
        return;
      case "hookSwitch": {
        // Lot P7l (D-120): only a command already on the list, and at most `MAX_HOOKS` of them.
        const changed = withHook(this.listed(), message.command, message.on);
        if (changed === undefined) {
          if (message.on && this.listed().some((entry) => entry.command === message.command)) {
            this.notice = HOOK_PANEL.hookFull;
          }
        } else {
          this.host.saveCommandList?.(changed);
        }
        this.postState();
        return;
      }
      case "hookShow": {
        const step = stepOfKey(
          this.current,
          undoKey(this.current.id, message.turn, message.round, message.call),
        );
        const show = step === undefined ? undefined : this.hookShows.get(step)?.[message.hook];
        if (show !== undefined && !show()) {
          this.hookShows.get(step as ToolStep)?.splice(message.hook, 1, undefined);
          this.notice = HOOK_PANEL.hookClosed;
          this.postState();
        }
        return;
      }
      case "attachImage":
        // The webview's type and size are checked again on the bytes themselves.
        this.notice = this.visionNow()
          ? this.addPending(Buffer.from(message.data, "base64"), message.mediaType)
          : PANEL.attachNeedsVision;
        this.postState();
        return;
      case "pickImage":
        await this.pickImages();
        return;
      case "removeAttachment":
        if (message.index < this.pending.length) {
          this.pending.splice(message.index, 1);
          this.notice = undefined;
          this.postState();
        }
        return;
      case "continue":
        // Lot P2d: only the last answer, stopped at the step limit or by the engine, goes on.
        if (!this.busy && canGoOn(this.current.turns[this.current.turns.length - 1])) {
          // Lot M2: Continue goes on with the answer's mission, never lists a new one.
          this.skipMission = true;
          await this.sendMessage(CONTINUE_TEXT);
          this.skipMission = false;
        }
        return;
      case "selectMode":
        // Lot P2t: the next messages' mode; a message already on its way keeps its own.
        this.mode = message.mode;
        if (message.mode !== "plan") {
          this.lastPick = message.mode;
        }
        this.postState();
        return;
      case "carryOutPlan":
        // Lot P2t: only the last answer, a plan, offers it, and only while nothing runs.
        if (!this.busy && this.planChoicesNow()) {
          // Lot P8f: the plan as the user left it in its document, with its comments.
          const text = (await this.planMessage("start")) ?? CARRY_OUT_PLAN_TEXT;
          this.mode = message.mode;
          this.lastPick = message.mode;
          // Lot M2 (D-138): in Plan the plan is the ledger: Carry out starts its mission.
          this.startsMission = this.planMission()?.turn;
          await this.sendMessage(text);
          this.startsMission = undefined;
        }
        return;
      case "openPlan":
        // Lot P8f (D-100): the last plan, beside, writable, with comments on its lines.
        if (!this.busy) {
          await this.openPlan();
        }
        return;
      case "revisePlan":
        // Lot P8f: the comments (and the changed text) go back for a new plan, still in Plan.
        if (!this.busy && this.planChoicesNow()) {
          const text = await this.planMessage("revise");
          if (text !== undefined) {
            this.mode = "plan";
            // Lot M2: a new plan for the same request: its mission stays the one listed.
            this.skipMission = true;
            await this.sendMessage(text);
            this.skipMission = false;
          }
        }
        return;
      case "undoEdit":
        if (!this.busy) {
          await this.undo([undoKey(this.current.id, message.turn, message.round, message.call)]);
        }
        return;
      case "undoAll":
        if (!this.busy) {
          await this.undo(this.undoKeysOf(message.turn).reverse());
        }
        return;
      case "selectRole":
        // Lot P3: not while an answer runs: its next steps keep the role they started with.
        if (!this.busy && !this.acting) {
          this.selectRole(message.role);
        } else {
          this.postState();
        }
        return;
      case "refreshRoles":
        await this.refreshRoles();
        return;
      case "showRole": {
        const role = this.roleOf(this.current);
        if (role !== undefined) {
          await this.host
            .showRoleInstructions?.(role.name, role.instructions)
            .catch(() => undefined);
        }
        return;
      }
      case "checkpoint":
        // Lot P4e: a summary is a request to the model: not while another tab's answer runs.
        if (message.action === "summarize" && !this.busy && !this.acting) {
          const other = this.host.waitFor?.();
          if (other !== undefined) {
            this.notice = TABS_PANEL.otherWorks(other);
            this.postState();
            return;
          }
        }
        // Lot P2k: only while nothing runs, one action at a time.
        if (!this.busy && !this.acting) {
          this.acting = true;
          let refill: boolean;
          try {
            refill = await this.checkpointAction(message.turn, message.action);
          } finally {
            this.acting = false;
          }
          // A fork or a restore puts the message back in the input; the other actions leave it.
          this.postState(refill ? this.draft : undefined);
          // Lot P4e: a summary held this tab's turn.
          this.settled();
        }
        return;
    }
  }

  /** Lot P2t: the mode of the message the open or last answer answers (`manual` when absent). */
  private messageMode(conversation: Conversation): Mode {
    for (let index = conversation.turns.length - 1; index >= 0; index--) {
      const turn = conversation.turns[index];
      if (turn?.role === "user") {
        return turn.mode ?? "manual";
      }
    }
    return "manual";
  }

  /**
   * Lot P2t: whether the last answer offers to carry out its plan: an answer that ended complete,
   * to a message sent in the mode `plan`, while nothing runs and the tools are on.
   */
  private planChoicesNow(): boolean {
    const last = this.current.turns[this.current.turns.length - 1];
    return (
      last?.role === "assistant" &&
      last.state === "complete" &&
      this.messageMode(this.current) === "plan" &&
      this.toolsFor(last.model) &&
      // Lot P4b: only under an answer that looks like a plan (P2t's human test).
      looksLikePlan(last.planText ?? last.text)
    );
  }

  /** Lot P2t: the undo keys of an answer's applied edits that can still be undone, in order. */
  private undoKeysOf(turnIndex: number): string[] {
    const turn = this.current.turns[turnIndex];
    if (turn?.role !== "assistant") {
      return [];
    }
    const keys: string[] = [];
    (turn.steps ?? []).forEach((round, roundIndex) => {
      round.calls.forEach((_call, callIndex) => {
        const key = undoKey(this.current.id, turnIndex, roundIndex, callIndex);
        if (this.undoable.has(key)) {
          keys.push(key);
        }
      });
    });
    return keys;
  }

  /**
   * Lot P2t: keeps the undo of an edit just applied, dropping the oldest beyond the bounds. Lot
   * P7f: the records of one call (a rename has one per file), or the one record of an edit.
   */
  private keepUndo(key: string, records: AppliedEdit | readonly AppliedEdit[]): void {
    const edits: readonly AppliedEdit[] = Array.isArray(records)
      ? records
      : [records as AppliedEdit];
    this.dropUndo(key);
    const chars = recordsChars(edits);
    if (chars > MAX_UNDO_CHARS || edits.length === 0) {
      return;
    }
    this.undoable.set(key, [...edits]);
    this.undoChars += chars;
    for (const [oldest, records] of this.undoable) {
      if (this.undoable.size <= MAX_UNDO_EDITS && this.undoChars <= MAX_UNDO_CHARS) {
        break;
      }
      this.undoable.delete(oldest);
      this.undoChars -= recordsChars(records);
    }
  }

  private dropUndo(key: string): void {
    const records = this.undoable.get(key);
    if (records !== undefined) {
      this.undoable.delete(key);
      this.undoChars -= recordsChars(records);
    }
  }

  /**
   * Lot P2t: Undo (one key) or Undo all (the answer's keys, newest first). Each edit is put back
   * only when its file is exactly as the edit left it; the model reads, in the call's result, that
   * the user undid it. One log line per edit, with codes only.
   */
  private async undo(keys: readonly string[]): Promise<void> {
    const workspace = this.host.workspace;
    if (keys.length === 0 || workspace?.revertEdit === undefined) {
      return;
    }
    const conversation = this.current;
    let undone = 0;
    let refused = 0;
    let failed = 0;
    for (const key of keys) {
      const records = this.undoable.get(key);
      const step = stepOfKey(conversation, key);
      if (records === undefined || step === undefined) {
        failed += 1;
        continue;
      }
      const started = this.host.clock();
      const outcome = await this.revertCall(records);
      this.host.log({
        call: "undo",
        durationMs: this.host.clock() - started,
        outcome: outcome === "undone" ? "done" : "failed",
        ...(outcome === "undone" ? {} : { reason: outcome }),
      });
      if (outcome === "not_applied") {
        failed += 1;
        continue;
      }
      // Undone, or its file changed since: either way it can no longer be undone from here.
      this.dropUndo(key);
      this.dropCheckpoints(conversation, (edit) => editKey(conversation.id, edit) === key);
      if (outcome === "file_changed") {
        refused += 1;
        continue;
      }
      undone += 1;
      step.note = TOOL_NOTES.undone;
      step.result = `${step.result ?? ""} ${UNDONE_RESULT}`.trim();
    }
    this.notice =
      keys.length > 1
        ? describeUndoAll(undone, refused)
        : refused > 0
          ? MODE_PANEL.undoFileChanged
          : failed > 0
            ? this.undoable.has(keys[0] ?? "")
              ? MODE_PANEL.undoFailed
              : MODE_PANEL.undoGone
            : undefined;
    if (undone > 0) {
      this.save(conversation);
    }
    this.postState();
  }

  /**
   * Lot P7f (D-093): puts back the records of one call, newest first, through the editor. A call of
   * several records (a rename) is first checked whole: each file must be exactly as the call left
   * it, or nothing is put back, so that a rename is never half undone.
   */
  private async revertCall(records: readonly AppliedEdit[]): Promise<UndoOutcome> {
    const workspace = this.host.workspace;
    if (workspace?.revertEdit === undefined) {
      return "not_applied";
    }
    if (records.length > 1) {
      for (const record of records) {
        if (!(await this.canRevert(record))) {
          return "file_changed";
        }
      }
    }
    for (const record of [...records].reverse()) {
      let outcome: UndoOutcome;
      try {
        outcome = await workspace.revertEdit(record);
      } catch {
        outcome = "not_applied";
      }
      if (outcome !== "undone") {
        return outcome;
      }
    }
    return "undone";
  }

  /** Lot P7f: whether a record's file is now exactly as the record left it (its undo can run). */
  private async canRevert(record: AppliedEdit): Promise<boolean> {
    const at = record.kind === "move" ? record.to : record.absolute;
    if (at === undefined) {
      return false;
    }
    const current = await this.readNow(at);
    const free =
      record.kind === "move" ? (await this.readNow(record.absolute)) === undefined : true;
    return planRecordUndo(record, current, free).ok;
  }

  /** Lot P7f: a file's whole text now, read as UTF-8; `undefined` when nothing can be read there. */
  private async readNow(absolute: string): Promise<string | undefined> {
    const workspace = this.host.workspace;
    if (workspace === undefined) {
      return undefined;
    }
    try {
      return new TextDecoder("utf-8").decode(await workspace.fs.readFile(absolute));
    } catch {
      return undefined;
    }
  }

  /**
   * Lot P2k (D-058): keeps the checkpoint of an edit just applied (with the open conversation's
   * others, within the bounds of `modes.boundCheckpoints`) and saves them in the background.
   * Lot P7f: the records of one call; a rename's each carry their `part`.
   */
  private recordCheckpoint(
    conversation: Conversation,
    place: { turn: number; round: number; call: number },
    edits: readonly AppliedEdit[],
    parts: boolean,
  ): void {
    // A call is kept whole or not at all: half a rename could not be put back.
    if (this.checkpoints.id !== conversation.id || !edits.every(keepable)) {
      return;
    }
    const records = edits.map((edit, part) => ({ ...edit, ...place, ...(parts ? { part } : {}) }));
    this.checkpoints.edits = boundCheckpoints([...this.checkpoints.edits, ...records]);
    this.saveCheckpoints(conversation.id, this.checkpoints.edits);
  }

  /** Lot P2k: drops the open conversation's checkpoints that `drop` names, and saves the rest. */
  private dropCheckpoints(conversation: Conversation, drop: (edit: SavedEdit) => boolean): void {
    if (this.checkpoints.id !== conversation.id) {
      return;
    }
    const kept = this.checkpoints.edits.filter((edit) => !drop(edit));
    if (kept.length !== this.checkpoints.edits.length) {
      this.checkpoints.edits = kept;
      this.saveCheckpoints(conversation.id, kept);
    }
  }

  /** Lot P2k: saves a conversation's checkpoints in the background, after the saves before. */
  private saveCheckpoints(id: string, edits: readonly SavedEdit[]): void {
    void this.readFiles();
    const copy = [...edits];
    const started = this.host.clock();
    this.saving = this.saving
      .then(() => this.host.store.saveCheckpoints?.(id, copy))
      .catch((error: unknown) => this.storeFailed(error, PANEL.saveFailed, started));
  }

  /**
   * Lot P2k: the checkpoints of a conversation read back from the store, those whose call is still
   * an applied edit of it; each can be undone again from its line (within the bounds of Undo).
   */
  private async loadCheckpoints(conversation: Conversation): Promise<SavedEdit[]> {
    let saved: SavedEdit[];
    try {
      saved = (await this.host.store.loadCheckpoints?.(conversation.id)) ?? [];
    } catch {
      saved = [];
    }
    return saved.filter((edit) => {
      const step = stepOfKey(conversation, editKey(conversation.id, edit));
      return step !== undefined && isAppliedEdit(step);
    });
  }

  /** Lot P2k: makes `edits` the open conversation's checkpoints, each with its Undo. */
  private useCheckpoints(conversation: Conversation, edits: SavedEdit[]): void {
    this.checkpoints = { id: conversation.id, edits };
    // Lot P7f: the records of one call (a rename's files) come back together, in their order.
    const byCall = new Map<string, SavedEdit[]>();
    for (const edit of edits) {
      const key = editKey(conversation.id, edit);
      byCall.set(key, [...(byCall.get(key) ?? []), edit]);
    }
    for (const [key, records] of byCall) {
      this.dropUndo(key);
      this.keepUndo(key, records);
    }
    this.files = [];
    void this.readFiles();
  }

  /**
   * Lot P2k: the files changed by the applied edits after the user's message at `index` that are
   * still in them (not undone), in order, once each, as the panel shows them; and the places of
   * those edits.
   */
  private changedAfter(
    conversation: Conversation,
    index: number,
  ): { paths: string[]; keys: Map<string, string> } {
    const keys = new Map<string, string>();
    conversation.turns.forEach((turn, turnIndex) => {
      if (turnIndex <= index || turn.role !== "assistant") {
        return;
      }
      (turn.steps ?? []).forEach((round, roundIndex) => {
        round.calls.forEach((call, callIndex) => {
          if (isAppliedEdit(call)) {
            const path = targetOf(call.name, call.arguments);
            keys.set(undoKey(conversation.id, turnIndex, roundIndex, callIndex), path);
          }
        });
      });
    });
    // Lot P7f: a rename names each of its files, and a move its new place too, from its records.
    const named = new Map<string, string[]>();
    if (this.checkpoints.id === conversation.id) {
      for (const edit of this.checkpoints.edits) {
        const key = editKey(conversation.id, edit);
        if (keys.has(key)) {
          named.set(key, [
            ...(named.get(key) ?? []),
            ...[edit.display, edit.toDisplay].filter((each): each is string => each !== undefined),
          ]);
        }
      }
    }
    const paths = [
      ...new Set(
        [...keys].flatMap(([key, path]) => named.get(key) ?? [path]).filter((path) => path !== ""),
      ),
    ];
    return { paths, keys };
  }

  /** Lot P2k: whether the messages before the user's message at `index` can be summarised now. */
  private canSummarize(conversation: Conversation, index: number): boolean {
    const last = conversation.turns[conversation.turns.length - 1];
    return (
      index >= 2 &&
      conversation.turns[index]?.role === "user" &&
      (latestSummary(conversation)?.turns ?? 0) < index &&
      last?.role === "assistant" &&
      last.state !== "pending" &&
      this.model !== undefined
    );
  }

  /**
   * Lot P2k (D-058): an action of the menu at the right of the user's message at `index`. Each
   * one ends with what is true of the files told to the model in the next request (a note) and to
   * the user (the notice); one log line with counts only. Returns whether the message went back
   * in the input (a fork or a restore).
   */
  private async checkpointAction(index: number, action: CheckpointAction): Promise<boolean> {
    const conversation = this.current;
    const message = conversation.turns[index];
    if (message?.role !== "user") {
      return false;
    }
    if (action === "summarize") {
      await this.summarizeUpTo(conversation, index);
      return false;
    }
    if (CODE_ACTIONS.has(action) && this.changedAfter(conversation, index).paths.length === 0) {
      this.notice = CHECKPOINT_PANEL.noCodeReason;
      return false;
    }
    const started = this.host.clock();
    let rewind: RewindReport | undefined;
    if (CODE_ACTIONS.has(action)) {
      rewind = await this.rewindCode(conversation, index);
      // Lot M2 (D-138): what the files showed after that point is gone with the code (only when
      // a file was put back: a rewind that changed nothing leaves the ledger as it was).
      const missions = this.missionsOf(conversation);
      if (missions.length > 0 && rewind.files > 0) {
        this.setMissions(conversation, rewindMissions(missions, index));
      }
    }
    let fork = 0;
    // Lot P5b: what a command changed after that point is not undone, and both are told so.
    const ran = commandRanAfter(conversation, index);
    if (action === "rewind" && rewind !== undefined) {
      addNote(conversation, rewind.note);
      if (ran) {
        addNote(conversation, COMMAND_NOTE);
      }
      this.save(conversation);
      this.notice = [rewind.note, ...(ran ? [COMMAND_NOTE] : [])]
        .map(describeCheckpointNote)
        .join(" ");
    } else if (action === "fork" || action === "fork_rewind") {
      if (rewind !== undefined) {
        // The original keeps the whole conversation and learns what became of the files.
        addNote(conversation, rewind.note);
        if (ran) {
          addNote(conversation, COMMAND_NOTE);
        }
        this.save(conversation);
      }
      this.fork(conversation, index, rewind?.note);
      fork = 1;
    } else {
      this.restore(conversation, index, rewind?.note);
    }
    this.host.log({
      call: "rewind",
      durationMs: this.host.clock() - started,
      action,
      ...(rewind === undefined
        ? {}
        : { files: rewind.files, skipped: rewind.skipped, missing: rewind.missing }),
      ...(fork === 0 ? {} : { fork }),
    });
    return action !== "rewind";
  }

  /**
   * Lot P2k (D-058): puts back, newest first, every edit the panel applied after the user's
   * message at `index`, from the conversation's checkpoints. The safety rule is stricter than the
   * reference's: an edit is put back only on a file exactly as the edit left it (`planUndo`, in the
   * adapter's `revertEdit`), so a file the user changed since is left as it is; a file already as
   * it was before the edit (the editor's own Undo) counts as put back; a path that now leads
   * outside the workspace or through a symbolic link is never followed. An applied edit with no
   * checkpoint is said, never silently left. Each edit put back gets the same result line as Undo,
   * so the model does not take the change as made.
   */
  private async rewindCode(conversation: Conversation, index: number): Promise<RewindReport> {
    const workspace = this.host.workspace;
    const { keys } = this.changedAfter(conversation, index);
    const back = new Set<string>();
    const removed = new Set<string>();
    const left = new Set<string>();
    const handled = new Set<string>();
    const done = new Set<string>();
    // Lot P7f: the records of a call (a rename's files) put back so far, and those that were not.
    const doneRecords = new Set<SavedEdit>();
    const notDone = new Set<string>();
    for (const edit of rewindOrder(this.checkpoints.edits, index)) {
      const key = editKey(conversation.id, edit);
      const step = stepOfKey(conversation, key);
      if (step === undefined || !isAppliedEdit(step)) {
        continue;
      }
      handled.add(key);
      const shown = edit.display ?? keys.get(key) ?? "";
      // Lot P7f: a move put back is seen at its new place until then.
      const shownNow = edit.kind === "move" ? (edit.toDisplay ?? shown) : shown;
      let outcome: UndoOutcome = "not_applied";
      if (workspace?.revertEdit !== undefined && (await this.sameFile(edit))) {
        try {
          outcome = await workspace.revertEdit(edit);
        } catch {
          outcome = "not_applied";
        }
        if (outcome === "file_changed" && (await this.asBefore(edit))) {
          outcome = "undone";
        }
      }
      if (outcome !== "undone") {
        left.add(shownNow);
        notDone.add(key);
        continue;
      }
      doneRecords.add(edit);
      if (edit.kind === "move") {
        back.add(shown);
        removed.add(shownNow);
      } else {
        (edit.kind === "create" ? removed : back).add(shown);
      }
      // The call counts as put back once every one of its records is.
      const parts = this.checkpoints.edits.filter((each) => editKey(conversation.id, each) === key);
      if (notDone.has(key) || !parts.every((each) => doneRecords.has(each))) {
        continue;
      }
      done.add(key);
      this.dropUndo(key);
      step.note = TOOL_NOTES.undone;
      step.result = `${step.result ?? ""} ${UNDONE_RESULT}`.trim();
    }
    this.dropCheckpoints(conversation, (edit) => doneRecords.has(edit));
    // Lot P7f: a call put back in part keeps its Undo for what is left of it.
    for (const key of notDone) {
      const rest = this.checkpoints.edits.filter((each) => editKey(conversation.id, each) === key);
      this.dropUndo(key);
      this.keepUndo(key, rest);
    }
    const missing = [
      ...new Set([...keys].filter(([key]) => !handled.has(key)).map(([, path]) => path)),
    ].filter((path) => path !== "");
    // A file named twice ends where its earliest edit left it: removed when that edit created it.
    const note: CheckpointNote = {
      kind: "rewind",
      back: [...back].filter((path) => path !== "" && !removed.has(path) && !left.has(path)),
      removed: [...removed].filter((path) => path !== "" && !left.has(path)),
      changed: [...left].filter((path) => path !== ""),
      missing: missing.filter((path) => !left.has(path)),
    };
    if (done.size > 0) {
      this.save(conversation);
    }
    return {
      note,
      files: note.back.length + note.removed.length,
      skipped: note.changed.length,
      missing: note.missing.length,
    };
  }

  /**
   * Lot P2k: whether a checkpoint's file is still the one the edit changed: inside a workspace
   * folder, reached without a symbolic link (its real path is the path saved).
   */
  private async sameFile(edit: SavedEdit): Promise<boolean> {
    const workspace = this.host.workspace;
    if (workspace === undefined) {
      return false;
    }
    // Lot P7f: a moved file's two places are both checked.
    for (const place of [edit.absolute, ...(edit.to === undefined ? [] : [edit.to])]) {
      try {
        const target = await resolvePath(workspace.fs, workspace.roots(), place, true);
        if (target.absolute !== place) {
          return false;
        }
      } catch {
        return false;
      }
    }
    return true;
  }

  /** Lot P2k: whether a checkpoint's file is already as it was before the edit. */
  private async asBefore(edit: SavedEdit): Promise<boolean> {
    const current = await this.readNow(edit.absolute);
    // Lot P7f: a moved file is as before only when its new place is free again.
    const toFree = edit.to === undefined ? false : (await this.readNow(edit.to)) === undefined;
    return isAsBefore(edit, current, toFree);
  }

  /** Lot P2k: the user's message at `index` back in the composer: its text and its images. */
  private backInComposer(conversation: Conversation, index: number): void {
    const message = conversation.turns[index];
    if (message?.role !== "user") {
      return;
    }
    // Lot M2 (D-138): the panel's own Start message is not the user's text; the card's Start
    // sends it again.
    if (message.text === MISSION_START_TEXT) {
      return;
    }
    this.draft = message.text;
    // Lot P2f: the text put back has its references marked again, as if typed (the human test).
    void this.markDraft(message.text).catch(() => undefined);
    this.pending = [];
    for (const image of (message.images ?? []).slice(0, MAX_ATTACHMENTS)) {
      const data = this.imageData.get(image.name);
      if (data !== undefined) {
        this.pendingCount += 1;
        this.pending.push({
          key: `pending:${this.pendingCount}`,
          mediaType: image.mediaType,
          data,
          bytes: image.bytes,
        });
      }
    }
  }

  /**
   * Lot P2k: keeps a note for the next message: on the conversation's last answer, or, when no
   * answer is left before that message, until it is sent.
   */
  private keepNote(conversation: Conversation, note: CheckpointNote): void {
    if (!addNote(conversation, note)) {
      // Lot P5b: the note of a command is added to the one of the files, never in its place.
      const before =
        note.kind === "command" && this.pendingNotes?.id === conversation.id
          ? this.pendingNotes.notes
          : [];
      this.pendingNotes = { id: conversation.id, notes: [...before, note] };
    }
  }

  /**
   * Lot P2k (D-058): **Fork conversation from here**: a new conversation with the turns before the
   * user's message at `index` (copied: the original is left as it is, and both are in the
   * history), its images and checkpoints; the message's text and images back in the composer. The
   * new conversation's model is told which files still hold changes made after that point (the
   * code is kept), or, after a rewind, which could not be put back.
   */
  private fork(conversation: Conversation, index: number, rewound?: CheckpointNote): void {
    const now = this.host.clock();
    const id = this.host.newId(now);
    const fork = forkConversation(conversation, index, id, now);
    fork.title = titleFrom(`${CHECKPOINT_PANEL.forkTitle} ${conversation.title}`);
    for (const image of imagesOf(fork)) {
      const data = this.imageData.get(image.name);
      if (data !== undefined) {
        this.saveImage(fork, image.name, data);
      }
    }
    this.backInComposer(conversation, index);
    const changed =
      rewound === undefined
        ? this.changedAfter(conversation, index).paths
        : [...rewound.changed, ...rewound.missing];
    const edits = this.checkpoints.edits.filter((edit) => edit.turn < index);
    // Lot M2 (D-138): the fork has the missions asked before that point, as they stood then.
    const missions = cutMissions(this.missionsOf(conversation), index, fork.id);
    this.current = fork;
    this.pendingNotes = undefined;
    this.missionShown = undefined;
    this.useCheckpoints(fork, edits);
    this.missions = { id: fork.id, list: missions };
    if (changed.length > 0) {
      this.keepNote(fork, { kind: "kept", back: [], removed: [], changed, missing: [] });
    }
    this.notice = CHECKPOINT_PANEL.forked;
    if (commandRanAfter(conversation, index)) {
      this.keepNote(fork, COMMAND_NOTE);
      this.notice = `${this.notice} ${describeCheckpointNote(COMMAND_NOTE)}`;
    }
    if (fork.turns.length > 0) {
      this.save(fork);
      this.saveCheckpoints(fork.id, edits);
      if (missions.length > 0) {
        this.saveMissions(fork.id, missions);
      }
      this.upsertSummary(fork);
    }
  }

  /**
   * Lot P2k (D-058): **Restore conversation** (the reference terminal's): the conversation is cut
   * at the user's message at `index`, whose text and images go back in the composer; with
   * `rewound`, the code was put back first (**Restore code and conversation**). The model of the
   * next message is told what is true of the files.
   */
  private restore(conversation: Conversation, index: number, rewound?: CheckpointNote): void {
    const changed = rewound === undefined ? this.changedAfter(conversation, index).paths : [];
    const ran = commandRanAfter(conversation, index);
    this.backInComposer(conversation, index);
    cutConversation(conversation, index, this.host.clock());
    // The places of the removed turns may be used again by the next messages.
    for (const key of [...this.undoable.keys()]) {
      const parts = key.split("/");
      if (parts[0] === conversation.id && Number(parts[1]) >= index) {
        this.dropUndo(key);
      }
    }
    this.dropCheckpoints(conversation, (edit) => edit.turn >= index);
    // Lot M2 (D-138): a mission asked after that point goes with its message; one started after
    // it waits again for its approval.
    const missions = this.missionsOf(conversation);
    if (missions.length > 0) {
      this.setMissions(conversation, cutMissions(missions, index, conversation.id));
    }
    const note =
      rewound ??
      (changed.length > 0
        ? { kind: "kept" as const, back: [], removed: [], changed, missing: [] }
        : undefined);
    if (note !== undefined) {
      this.keepNote(conversation, note);
    }
    this.notice =
      rewound === undefined
        ? CHECKPOINT_PANEL.restored
        : `${describeCheckpointNote(rewound)} ${CHECKPOINT_PANEL.restored}`;
    if (ran) {
      this.keepNote(conversation, COMMAND_NOTE);
      this.notice = `${this.notice} ${describeCheckpointNote(COMMAND_NOTE)}`;
    }
    this.save(conversation);
    this.upsertSummary(conversation);
  }

  /**
   * Lot P2k (D-058): **Summarize up to here** (the reference terminal's): the chosen model writes a
   * summary of the turns before the user's message at `index` (Lot P2d's request, sent once, Stop
   * ends it); it is kept on the last answer as the newest summary, so the requests that follow send
   * it in place of those turns. The turns stay in the panel and in the saved file; no file changes.
   */
  private async summarizeUpTo(conversation: Conversation, index: number): Promise<void> {
    const last = conversation.turns[conversation.turns.length - 1];
    const model = this.model;
    if (
      !this.canSummarize(conversation, index) ||
      last?.role !== "assistant" ||
      model === undefined
    ) {
      this.notice = CHECKPOINT_PANEL.noSummaryReason;
      return;
    }
    const resolved = await this.resolveServer();
    if (!resolved.ok) {
      this.connectionNotice = describeNoServer(resolved.reason);
      return;
    }
    const started = this.host.clock();
    const controller = new AbortController();
    this.controller = controller;
    this.phase = "summary";
    this.since = started;
    this.notice = undefined;
    this.postState(this.draft);
    let text = "";
    const result = await this.send(
      resolved.options,
      summaryRequestBody(conversation, model, index, this.requestLimitChars(model)),
      {
        onFirstEvent: () => undefined,
        onText: (delta) => {
          text += delta;
        },
        // Lot R8 (D-153): a request the desktop application stopped goes again from nothing.
        onDropped: () => {
          text = "";
        },
      },
      controller.signal,
      (record) => this.host.log({ ...record, summary: index }),
      () => this.host.clock(),
    );
    this.phase = "idle";
    this.since = undefined;
    this.controller = undefined;
    const summary = text.trim().slice(0, MAX_SUMMARY_CHARS);
    if (result.outcome === "complete" && summary !== "") {
      last.summary = { text: summary, turns: index, asked: true };
      this.save(conversation);
    } else if (result.code === "licence_required") {
      // Lot P4l: the server's licence is said as such, not as a summary that failed.
      this.notice = describeLicence(result.licence, {}, this.edition);
    } else if (result.outcome !== "stopped") {
      this.notice = CHECKPOINT_PANEL.summaryFailed;
    }
    this.host.log({
      call: "rewind",
      durationMs: this.host.clock() - started,
      action: "summarize",
    });
  }

  /** Whether the chosen model reports vision. */
  private visionNow(): boolean {
    return this.model !== undefined && this.visionModels.has(this.model);
  }

  /** The attach button: the editor's dialog, then each chosen file checked like a paste. */
  private async pickImages(): Promise<void> {
    if (!this.visionNow()) {
      this.notice = PANEL.attachNeedsVision;
      this.postState();
      return;
    }
    let picked: PickedImage[];
    try {
      picked = (await this.host.pickImages?.()) ?? [];
    } catch {
      picked = [{ refused: "unreadable" }];
    }
    let note: string | undefined;
    for (const file of picked) {
      const refusal =
        "refused" in file
          ? file.refused === "too_large"
            ? PANEL.imageTooLarge
            : PANEL.imageUnreadable
          : this.addPending(file.bytes);
      note ??= refusal;
    }
    this.notice = note;
    this.postState();
  }

  /**
   * Adds an image to the composer after checking its bytes: the size, and the type read from its
   * first bytes (it must be the type the webview gave, when it gave one). Returns the sentence of
   * a refusal, or `undefined`.
   */
  private addPending(bytes: Uint8Array, declared?: ImageMediaType): string | undefined {
    if (this.pending.length >= MAX_ATTACHMENTS) {
      return PANEL.tooManyImages;
    }
    if (bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES) {
      return bytes.length === 0 ? PANEL.imageUnreadable : PANEL.imageTooLarge;
    }
    const mediaType = imageTypeOf(bytes);
    if (mediaType === undefined || (declared !== undefined && declared !== mediaType)) {
      return PANEL.imageType;
    }
    this.pendingCount += 1;
    this.pending.push({
      key: `pending:${this.pendingCount}`,
      mediaType,
      data: Buffer.from(bytes).toString("base64"),
      bytes: bytes.length,
    });
    return undefined;
  }

  /**
   * Lot P2f (D-062): what the references of a text name and what a message would carry for each,
   * planned against the chosen model's window. `withBytes` keeps an attached image's bytes (the
   * send); the editor is asked about unsaved changes (the saved file is what is read).
   */
  private async planReferences(
    text: string,
    withBytes: boolean,
    reserved = 0,
  ): Promise<{ plan: MentionPlan; items: Inspected[] } | undefined> {
    const workspace = this.host.workspace;
    if (workspace === undefined || workspace.availability() !== "on") {
      return undefined;
    }
    const tokens = uniqueMentions(parseMentions(text)).slice(0, MAX_MARKED);
    if (tokens.length === 0) {
      return undefined;
    }
    const roots = workspace.roots();
    const items: Inspected[] = [];
    for (const token of tokens) {
      items.push(await inspectMention(workspace.fs, roots, token, withBytes));
    }
    const model = this.model;
    const unsaved = workspace.isUnsaved?.bind(workspace);
    // Lot P2g: the editor's context of the message takes its share first.
    const budget = this.mentionBudgetOf(model);
    const plan = planMentions(items, {
      budget:
        reserved === 0
          ? budget
          : {
              totalChars: Math.max(0, budget.totalChars - reserved),
              itemChars: budget.itemChars,
            },
      vision: model !== undefined && this.visionModels.has(model),
      imagesUsed: this.pending.length,
      imagesMax: MAX_IMAGES_PER_REQUEST,
      ...(unsaved === undefined ? {} : { unsaved }),
    });
    return { plan, items };
  }

  /** The characters the references of one message may take for `model` (D-062 (2)). */
  private mentionBudgetOf(model: string | undefined): MentionBudget {
    return mentionBudget(
      model === undefined ? DEFAULT_WINDOW_TOKENS : this.windowOf(model),
      GUARD_CHARS_PER_TOKEN,
    );
  }

  /**
   * Lot P2f: at the send, the references of the message with their content, the instruction files
   * of their folders after them (inside the same share of the window), and the images they attach.
   * `undefined` when the message refers to nothing that exists.
   */
  private async collectReferences(
    text: string,
    reserved = 0,
  ): Promise<{ records: MentionRecord[]; images: PlannedImage[] } | undefined> {
    const workspace = this.host.workspace;
    const planned = await this.planReferences(text, true, reserved).catch(() => undefined);
    if (planned === undefined || workspace === undefined || planned.plan.records.length === 0) {
      return undefined;
    }
    const { plan, items } = planned;
    const room = Math.max(0, this.mentionBudgetOf(this.model).totalChars - reserved - plan.chars);
    const places = items.flatMap((item) =>
      item.absolute === undefined || (item.kind !== "file" && item.kind !== "folder")
        ? []
        : [{ display: item.display, folder: item.kind === "folder" }],
    );
    const instructions = await instructionRecords(
      workspace.fs,
      workspace.roots(),
      places,
      room,
    ).catch(() => []);
    return { records: [...plan.records, ...instructions], images: plan.images };
  }

  /**
   * Lot P7g (D-091): the terminals a text names with `@terminal`, read now: the record each gives
   * the model (its last command, how it ended, the end of its output) and the mark under the box.
   * Nothing without the editor's terminals; a number that names no terminal is a mark only.
   */
  private terminalReferred(text: string): { marks: ViewMention[]; records: MentionRecord[] } {
    const terminals = this.host.workspace?.terminals;
    const references = terminalReferences(text);
    if (terminals === undefined || references.length === 0) {
      return { marks: [], records: [] };
    }
    let listed: UserTerminal[];
    try {
      listed = terminals.list();
    } catch {
      listed = [];
    }
    const itemChars = this.mentionBudgetOf(this.model).itemChars;
    const marks: ViewMention[] = [];
    const records: MentionRecord[] = [];
    const seen = new Set<number>();
    for (const reference of references) {
      const terminal = terminalOf(reference, listed);
      if (terminal === undefined) {
        const label = reference.number === undefined ? "terminal" : `terminal:${reference.number}`;
        if (!marks.some((mark) => mark.label === label)) {
          marks.push({ label, kind: "terminal", state: "pointer", text: TERMINAL_MISSING_MARK });
        }
        continue;
      }
      if (seen.has(terminal.number)) {
        continue;
      }
      seen.add(terminal.number);
      const entry = terminalEntry(terminal, itemChars);
      const label = `terminal:${terminal.number}`;
      const state = entry.body === undefined ? "pointer" : "whole";
      marks.push({
        label,
        kind: "terminal",
        state,
        text: describeTerminalMark(
          terminal.number,
          terminal.name,
          entry.lines,
          terminal.last !== undefined,
          terminal.blind === true,
        ),
      });
      records.push({
        label,
        kind: "terminal",
        state,
        header: entry.header,
        ...(entry.body === undefined ? {} : { body: entry.body }),
      });
    }
    return { marks, records };
  }

  /**
   * Lot P2f: the references of the draft, by their metadata only, shown under the composer. The
   * draft is looked at a moment after typing; an answer for a draft that changed since is dropped.
   */
  private async markDraft(text: string): Promise<void> {
    this.marksTicket += 1;
    const ticket = this.marksTicket;
    let marks: ViewMention[] = [];
    if (text.includes("@")) {
      const planned = await this.planReferences(text, false).catch(() => undefined);
      if (ticket !== this.marksTicket) {
        return;
      }
      marks = planned === undefined ? [] : viewMentions(planned.plan.records);
      // Lot P7g (D-091): the terminals the draft names, with how many lines of output go.
      marks = [...marks, ...this.terminalReferred(text).marks];
    }
    if (JSON.stringify(marks) !== JSON.stringify(this.marks)) {
      this.marks = marks;
      this.postState();
    }
  }

  /**
   * Lot P2f: the rows of the `@` menu for a query, from the editor's file search (the reference's
   * way) or the tools' own walk. A search that fails gives no rows and says so; the message can
   * still be sent. The log carries the number of rows and of files looked at, never the query.
   */
  /** Lot P7c: where the project's own commands are read; nothing without a trusted folder. */
  private commandFiles(): { fs: WorkspaceFs | undefined; roots: string[] } {
    const workspace = this.host.workspace;
    return workspace?.availability() === "on"
      ? { fs: workspace.fs, roots: workspace.roots() }
      : { fs: undefined, roots: [] };
  }

  private async menu(id: number, query: string): Promise<void> {
    const workspace = this.host.workspace;
    const started = this.host.clock();
    let items: ViewMenuItem[] = [];
    let complete = true;
    let indexed = 0;
    if (workspace !== undefined && workspace.availability() === "on") {
      try {
        const roots = workspace.roots();
        const result = await searchMenu(
          workspace.fileSource ?? walkSource(workspace.fs, roots),
          workspace.fs,
          roots,
          query,
          workspace.menuRules?.() ?? { open: [] },
        );
        items = result.items;
        complete = result.complete;
        indexed = result.indexed;
      } catch {
        complete = false;
      }
    }
    // Lot P7g (D-091): the user's terminals, first, only when the query asks for them.
    const terminals = workspace?.terminals;
    if (terminals !== undefined && asksForTerminals(query)) {
      let listed: UserTerminal[] = [];
      try {
        listed = terminals.list();
      } catch {
        complete = false;
      }
      const rows: ViewMenuItem[] = listed.map((terminal) => ({
        kind: "terminal",
        name: `Terminal ${terminal.number} ${String.fromCharCode(0xb7)} ${terminal.name.slice(0, MAX_TERMINAL_NAME_CHARS)}`,
        dir: describeTerminalRow(
          terminal.last?.command.slice(0, MAX_TERMINAL_NAME_CHARS),
          terminal.blind === true,
        ),
        insert: `${terminalInsert(terminal)} `,
      }));
      items = [...rows, ...items].slice(0, MENU_ITEMS);
    }
    this.host.post({ type: "mentionResults", id, items, complete });
    this.host.log({
      call: "mention_menu",
      durationMs: Math.max(0, this.host.clock() - started),
      results: items.length,
      indexed,
    });
  }

  /**
   * Lot P2f: a click on a mark under a sent message opens the file there (or shows the folder).
   * The webview names a turn and a place, never a path: the path is the extension's own record,
   * checked again by the workspace rules.
   */
  private async openMention(turnIndex: number, mention: number): Promise<void> {
    const turn = this.current.turns[turnIndex];
    const workspace = this.host.workspace;
    if (turn?.role !== "user" || workspace?.openPath === undefined) {
      return;
    }
    const record = markedRecords(turn.mentions)[mention];
    // Every reference inside the project opens (an image or a PDF in the editor's own viewer).
    if (record?.path === undefined || record.kind === "outside" || record.kind === "instructions") {
      return;
    }
    for (const root of workspace.roots()) {
      try {
        const target = await resolvePath(workspace.fs, [root], record.path);
        const stat = await workspace.fs.stat(target.absolute);
        await workspace.openPath(target.absolute, stat.kind === "folder", record.line);
        return;
      } catch {
        // Not in this folder, or gone: the next folder, then nothing.
      }
    }
  }

  /** Saves an image of the conversation in the background, before the conversation's file. */
  private saveImage(conversation: Conversation, name: string, data: string): void {
    const started = this.host.clock();
    this.saving = this.saving
      .then(() => this.host.store.saveImage?.(conversation.id, name, Buffer.from(data, "base64")))
      .catch((error: unknown) => this.storeFailed(error, PANEL.saveFailed, started));
  }

  /** The images of a conversation read back from the store; one that is missing is left out. */
  private async loadImages(conversation: Conversation): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    const load = this.host.store.loadImage?.bind(this.host.store);
    if (load === undefined) {
      return out;
    }
    for (const image of imagesOf(conversation)) {
      const bytes = await load(conversation.id, image.name).catch(() => undefined);
      if (bytes !== undefined && imageTypeOf(bytes) === image.mediaType) {
        out.set(image.name, Buffer.from(bytes).toString("base64"));
      }
    }
    return out;
  }

  /** The user's click on Accept or Reject of the change waiting, if one is. */
  private async decide(accept: boolean): Promise<void> {
    const awaiting = this.awaiting;
    const workspace = this.host.workspace;
    if (awaiting === undefined || awaiting.applying || workspace === undefined) {
      return;
    }
    // Lot P7f: a deletion, a move or a rename is applied whole or not at all.
    if (awaiting.operation !== undefined) {
      if (!accept) {
        awaiting.settle("rejected");
        return;
      }
      awaiting.applying = true;
      awaiting.settle(await this.applyOperation(awaiting.operation));
      return;
    }
    // Lot P5c: what is applied is what the review left; an edit with nothing left is rejected.
    const edit = accept ? reviewedEdit(awaiting.proposal, awaiting.review) : undefined;
    if (edit === undefined) {
      awaiting.settle("rejected");
      return;
    }
    awaiting.applying = true;
    let decision: EditDecision;
    try {
      decision = await workspace.applyProposal(edit);
    } catch {
      decision = "not_applied";
    }
    awaiting.settle(
      decision === "applied" && edit !== awaiting.proposal ? { review: awaiting.review } : decision,
    );
  }

  /** Lot P5c: a click on one change of the waiting edit; one on an edit already answered is void. */
  private async changeClick(type: ChangeClick, ask: number, change: number): Promise<void> {
    const awaiting = this.awaiting;
    if (awaiting === undefined || awaiting.ask !== ask) {
      return;
    }
    if (type !== "changeShow") {
      awaiting.desk.decide(change, type === "changeAccept" ? "kept" : "refused");
      return;
    }
    await this.host.workspace
      ?.showProposal(awaiting.proposal, awaiting.desk, change)
      .catch(() => undefined);
  }

  /** Lot P5c: the review of an edit for the editor's diff: every gesture ends with the session. */
  private deskOf(proposal: EditProposal, review: Review): ReviewDesk {
    const open = (): boolean => this.awaiting?.review === review && !this.awaiting.applying;
    return {
      review,
      decide: (change, state) => {
        if (open() && decideChange(review, change, state)) {
          void this.host.workspace?.updateProposal?.(proposal).catch(() => undefined);
          this.postState();
        }
      },
      typed: (text) => {
        if (open() && setReviewedText(review, text)) {
          void this.host.workspace?.updateProposal?.(proposal).catch(() => undefined);
          this.postState();
        }
      },
      accept: () => {
        if (open()) {
          void this.decide(true);
        }
      },
      reject: () => {
        if (open()) {
          void this.decide(false);
        }
      },
    };
  }

  /** Lot P5c: the waiting edit's changes as the panel lists them, when there is a choice. */
  private reviewView(): ViewReview | undefined {
    const awaiting = this.awaiting;
    if (awaiting === undefined || !isReviewable(awaiting.review)) {
      return undefined;
    }
    const { changes } = awaiting.review;
    const places = changePlaces(awaiting.review);
    return {
      ask: awaiting.ask,
      title: describeReview(
        changes.length,
        changes.filter((change) => change.state === "refused").length,
      ),
      changes: changes.map((change) => ({
        id: change.id,
        place: describeChangePlace(places.get(change.id) ?? change.line, change.added),
        added: change.added,
        removed: change.removed,
        state: change.state,
        ...(change.own === true ? { own: true as const } : {}),
      })),
    };
  }

  /**
   * Lot P5c: what the conversation changed, file by file, read again from the checkpoints and the
   * files as they are now. Drawn only when it differs from the list shown.
   */
  private async readFiles(): Promise<void> {
    this.filesTicket += 1;
    const ticket = this.filesTicket;
    const { id } = this.checkpoints;
    // Lot P7f: a file is followed through its moves.
    const files: FileOfList[] = [];
    for (const edits of fileGroups(this.checkpoints.edits)) {
      const last = edits[edits.length - 1];
      if (last === undefined) {
        continue;
      }
      const found = fileChanges(edits, await this.textNow(last));
      if (found !== undefined) {
        files.push(
          found === "changed"
            ? { changed: true, display: last.toDisplay ?? last.display ?? last.absolute }
            : found,
        );
      }
    }
    if (ticket !== this.filesTicket || id !== this.current.id) {
      return;
    }
    const before = JSON.stringify(this.filesView());
    this.files = files;
    if (JSON.stringify(this.filesView()) !== before) {
      this.postState();
    }
  }

  /** Lot P5c: the text of an edit's file now; `undefined` when it cannot be read or followed. */
  private async textNow(edit: SavedEdit | undefined): Promise<string | undefined> {
    const workspace = this.host.workspace;
    if (edit === undefined || workspace === undefined || !(await this.sameFile(edit))) {
      return undefined;
    }
    return readWorkspaceText(workspace.fs, placeNow(edit)).then(
      (read) => read.text,
      () => undefined,
    );
  }

  private filesView(): ViewFileChanges[] {
    return this.files.map((file) =>
      "changed" in file
        ? { display: file.display, added: 0, removed: 0, changed: true }
        : {
            display: file.display,
            added: file.added,
            removed: file.removed,
            ...(file.created ? { created: true as const } : {}),
            ...(file.partial === true ? { partial: true as const } : {}),
            ...(file.deleted === true ? { deleted: true as const } : {}),
            ...(file.movedFrom === undefined ? {} : { movedFrom: file.movedFrom }),
          },
    );
  }

  /** Lot P5c: shows in the editor the files the conversation changed, or the one at `index`. */
  private async showFiles(index?: number): Promise<void> {
    const wanted = index === undefined ? undefined : this.files[index]?.display;
    // The files may have changed since the list was drawn.
    await this.readFiles();
    const files = this.files.filter(
      (file): file is FileChanges =>
        !("changed" in file) && (index === undefined || file.display === wanted),
    );
    if (files.length === 0) {
      this.host.notify?.("information", REVIEW_EDITOR.nothing);
      return;
    }
    await this.host.workspace?.showFiles?.(files).catch(() => undefined);
  }

  /**
   * What becomes of a proposed change, by the message's mode (Lot P2t): in `manual`, the user
   * decides; in a mode that applies edits at once, it is applied now through the editor, unless
   * the safety check finds it risky, and then the user decides, told why.
   */
  private async decideEdit(
    callId: string,
    proposal: EditProposal,
    signal: AbortSignal,
    mode: Mode,
    conversation: Conversation,
    risks: Map<string, EditRisk>,
  ): Promise<EditDecision> {
    if (!appliesAtOnce(mode)) {
      return this.waitForDecision(callId, proposal, signal);
    }
    const risk = editRisk({ ...proposal, read: await this.wasRead(conversation, proposal) });
    if (risk !== undefined) {
      risks.set(callId, risk);
      return this.waitForDecision(callId, proposal, signal, risk);
    }
    return signal.aborted ? "stopped" : this.applyAtOnce(proposal);
  }

  /**
   * Lot P2t: applies a change that passed the safety check in a mode that applies edits at once,
   * through the editor, with the same checks as after Accept (the file unchanged and saved).
   */
  private async applyAtOnce(proposal: EditProposal): Promise<EditDecision> {
    const workspace = this.host.workspace;
    if (workspace === undefined) {
      return "not_applied";
    }
    let decision: EditDecision;
    try {
      decision = await workspace.applyProposal(proposal);
    } catch {
      decision = "not_applied";
    }
    return decision === "applied" ? "applied_at_once" : decision;
  }

  /**
   * Lot P7f (D-093): what becomes of a deletion, a move or a rename, by the message's mode (Plan
   * never comes here). A deletion always waits for the user, in every mode (the owner's answer of
   * 17 December 2026). A move or a rename waits in Manual; in Accept edits and Auto it is applied
   * at once, unless one of its paths is risky (`modes.pathRisk`), and then the user decides, told
   * why.
   */
  private async decideOperation(
    callId: string,
    operation: FileOperation,
    signal: AbortSignal,
    mode: Mode,
    risks: Map<string, EditRisk>,
  ): Promise<EditDecision> {
    const risk = operationRisk(operation);
    if (operation.kind === "delete" || !appliesAtOnce(mode)) {
      return this.waitForDecision(
        callId,
        operationProposal(operation),
        signal,
        undefined,
        operation,
      );
    }
    if (risk !== undefined) {
      risks.set(callId, risk);
      return this.waitForDecision(callId, operationProposal(operation), signal, risk, operation);
    }
    if (signal.aborted) {
      return "stopped";
    }
    const decision = await this.applyOperation(operation);
    return decision === "applied" ? "applied_at_once" : decision;
  }

  /** Lot P7f: applies a deletion, a move or a rename through the editor, whole or not at all. */
  private async applyOperation(operation: FileOperation): Promise<EditDecision> {
    const workspace = this.host.workspace;
    if (workspace?.applyFiles === undefined) {
      return "not_applied";
    }
    try {
      return await workspace.applyFiles(operation);
    } catch {
      return "not_applied";
    }
  }

  /** Lot P5c, P7f: opens what the change that waits would do, in the editor. */
  private async showAwaiting(change?: number): Promise<void> {
    const awaiting = this.awaiting;
    const workspace = this.host.workspace;
    if (awaiting === undefined || workspace === undefined) {
      return;
    }
    if (awaiting.operation !== undefined) {
      await workspace.showFileOperation?.(awaiting.operation).catch(() => undefined);
      return;
    }
    await workspace.showProposal(awaiting.proposal, awaiting.desk, change).catch(() => undefined);
  }

  /**
   * Lot P2t: whether the agent read the file of a change with `read_file` earlier in the
   * conversation (any answer: a plan's reads count for the message that carries it out).
   *
   * Lot P5b: a file changed on disk since the agent read it counts as not read (a command, or the
   * user, may have changed it): its digest then is not the one noted. Without a digest (a
   * reference, or a read of before a reload), a command that ran after the read is enough to doubt.
   */
  private async wasRead(conversation: Conversation, proposal: EditProposal): Promise<boolean> {
    const workspace = this.host.workspace;
    if (workspace === undefined) {
      return false;
    }
    const roots = workspace.roots();
    /** Whether each path named so far is the change's file, resolved once. */
    const known = new Map<string, boolean>();
    const names = async (path: string, places: readonly string[][]): Promise<boolean> => {
      const before = known.get(path);
      if (before !== undefined) {
        return before;
      }
      let found = false;
      for (const place of places) {
        try {
          found ||=
            (await resolvePath(workspace.fs, place, path, false)).absolute === proposal.absolute;
        } catch {
          // A path that no longer resolves names no file of this change.
        }
      }
      known.set(path, found);
      return found;
    };
    let read = false;
    let commandSince = false;
    for (const turn of conversation.turns) {
      // Lot P2f (D-062 (8)): a file whose content a reference gave the model counts as read.
      for (const record of turn.role === "user" ? (turn.mentions ?? []) : []) {
        if (
          gaveContent(record) &&
          record.path !== undefined &&
          (await names(
            record.path,
            roots.map((root) => [root]),
          ))
        ) {
          read = true;
          commandSince = false;
        }
      }
      for (const round of turn.role === "assistant" ? (turn.steps ?? []) : []) {
        for (const call of round.calls) {
          if (ranCommand(call)) {
            commandSince = true;
          } else if (call.name === "read_file" && call.status === "done") {
            const path = targetOf(call.name, call.arguments);
            if (path !== "" && (await names(path, [roots]))) {
              read = true;
              commandSince = false;
            }
          }
        }
      }
    }
    if (!read) {
      return false;
    }
    const digest = this.knownFiles.get(`${conversation.id}\n${proposal.absolute}`);
    if (digest === undefined) {
      return !commandSince;
    }
    const bytes = await workspace.fs.readFile(proposal.absolute).catch(() => undefined);
    return bytes !== undefined && digestOfBytes(bytes) === digest;
  }

  /** Shows a proposed change and waits for Accept, Reject or Stop. Nothing is written before. */
  private waitForDecision(
    callId: string,
    proposal: EditProposal,
    signal: AbortSignal,
    risk?: EditRisk,
    operation?: FileOperation,
  ): Promise<EditDecision> {
    const workspace = this.host.workspace;
    return new Promise<EditDecision>((resolve) => {
      let settled = false;
      // Lot P2s: the time the user takes to decide is not the agent's working time.
      const waitStarted = this.host.clock();
      const settle = (decision: EditDecision): void => {
        if (settled) {
          return;
        }
        settled = true;
        this.waited += Math.max(0, this.host.clock() - waitStarted);
        signal.removeEventListener("abort", onAbort);
        if (this.awaiting?.callId === callId) {
          this.awaiting = undefined;
        }
        void workspace?.closeProposal(proposal).catch(() => undefined);
        resolve(decision);
      };
      const onAbort = (): void => {
        // A click on Accept already applying finishes first: what it did is what the model reads.
        if (this.awaiting?.applying !== true) {
          settle("stopped");
        }
      };
      // Lot P5c: the changes of the edit, to keep, refuse or correct one by one.
      const review = startReview(proposal.before, proposal.after);
      const desk = this.deskOf(proposal, review);
      lastAsk += 1;
      this.awaiting = {
        callId,
        proposal,
        ask: lastAsk,
        review,
        desk,
        settle,
        applying: false,
        ...(risk === undefined ? {} : { risk }),
        ...(operation === undefined ? {} : { operation }),
      };
      if (signal.aborted) {
        settle("stopped");
        return;
      }
      signal.addEventListener("abort", onAbort);
      this.phase = "approval";
      // Lot P4d: a change that waits while the panel is hidden leaves a sign on its icon.
      this.showBadge(true);
      this.host.readAloud?.({ alert: "edit_waiting" });
      this.postState();
      // Lot P4e: in a tab the panel does not show, the diff opens once the tab is shown.
      if (this.host.tabShown?.() === false) {
        this.diffLater = true;
      } else if (operation !== undefined) {
        // Lot P7f: a deletion or a rename shows its files; a move has nothing to show.
        void this.showAwaiting();
      } else {
        void workspace?.showProposal(proposal, desk).catch(() => undefined);
      }
    });
  }

  // --- Lot P5b (D-073): the commands --------------------------------------------------------------

  /** The project's list, read again at each look (every tab of the window shares it). */
  private listed(): ListedCommand[] {
    return parseListed(this.host.commandList?.());
  }

  /** The digest of the file that defines a command, as it is now; `none`: no such file. */
  private async definitionDigest(command: string, folder: string): Promise<string | undefined> {
    const file = definitionFile(command);
    const workspace = this.host.workspace;
    if (file === undefined || workspace === undefined) {
      return undefined;
    }
    try {
      const target = await resolvePath(workspace.fs, [folder], file);
      return digestOfBytes(await workspace.fs.readFile(target.absolute));
    } catch {
      return "none";
    }
  }

  /** What the rules say of a command now, and whether it is on the list as it was listed. */
  private async judge(
    command: string,
    mode: Mode,
    folder: string,
    roots: readonly string[],
    runner: CommandRunner,
  ): Promise<{ judged: CommandJudgement; listed: boolean }> {
    const list = this.listed();
    const windowsShell = runner.windowsShell?.();
    const entry = listedAs(command, list, windowsShell !== undefined);
    const changed =
      entry !== undefined && entry.digest !== (await this.definitionDigest(command, folder));
    const judged = judgeCommand(command, {
      mode,
      allowList: list.map((each) => each.command),
      roots,
      posixShell: runner.posixShell(),
      ...(windowsShell === undefined ? {} : { windowsShell }),
      definitionChanged: changed,
    });
    return { judged, listed: entry !== undefined && !changed };
  }

  /**
   * Lot R4 (D-149, step 2 point 3): the earlier result of a command asked again with the same
   * spelling when no file was changed since it ended (`rerun.earlierRun`); nothing is asked and
   * nothing runs. `undefined` when the option is off, the command goes to the background, or the
   * earlier run cannot be reused.
   */
  private reusedRun(
    answer: AssistantTurn | undefined,
    command: string,
    background: true | undefined,
  ): Promise<ToolOutcome> | undefined {
    if (background === true || answer === undefined) {
      return undefined;
    }
    // Lot R6 (D-151): with `stoppedNotPass`, the stops count across edits of one and the same file.
    const stops = this.refuseThirdTimeout
      ? stopsOf(answer.steps ?? [], command, this.stoppedNotPass)
      : undefined;
    if (stops !== undefined && stops.times >= 2) {
      return Promise.resolve({
        status: "failed",
        result:
          stops.file === undefined ? TIMED_OUT_TWICE_RESULT : timedOutAcrossResult(stops.file),
        note: stops.file === undefined ? TOOL_NOTES.notRunAgain : TOOL_NOTES.notRunAgainStopped,
        rerun: true,
      });
    }
    if (!this.rerunCommands) {
      return undefined;
    }
    const earlier = earlierRun(answer.steps ?? [], command);
    return earlier === undefined
      ? undefined
      : Promise.resolve({
          status: earlier.status === "failed" ? "failed" : "done",
          result: rerunResult(earlier),
          note: TOOL_NOTES.notRunAgain,
          rerun: true,
        });
  }

  /**
   * One `run_command` call, from its judgement to its result: refused, or asked on its card, then
   * run in the editor's terminal once no other command of the window runs. What runs is the very
   * text that was judged and shown.
   */
  private async runCommand(
    call: RawToolCall,
    step: ToolStep | undefined,
    command: string,
    mode: Mode,
    conversation: Conversation,
    maxChars: number,
    signal: AbortSignal,
    background?: true,
  ): Promise<ToolOutcome> {
    const workspace = this.host.workspace;
    const runner = workspace?.commands;
    const roots = workspace?.roots() ?? [];
    const folder = roots[0];
    if (workspace === undefined || runner?.available() !== true || folder === undefined) {
      return noTerminal();
    }
    // Lot P7g: a command asked for the background counts in the limit of the window, listed or not.
    if (background === true && this.background.full) {
      return backgroundFull();
    }
    const stopped: ToolOutcome = {
      status: "stopped",
      result: STOPPED_RESULT,
      note: TOOL_NOTES.stopped,
    };
    lastAsk += 1;
    const card: CommandCard = {
      callId: call.id,
      ask: lastAsk,
      command,
      folder,
      state: "turn",
      reasons: [],
      background: background === true ? "asked" : "may",
    };
    let clicked = false;
    let release: (() => void) | undefined;
    try {
      for (;;) {
        const { judged, listed } = await this.judge(command, mode, folder, roots, runner);
        if (signal.aborted) {
          return stopped;
        }
        if (judged.verdict === "refused") {
          return {
            status: "failed",
            result: REFUSED_RESULTS[judged.reason],
            note: COMMAND_REFUSED_NOTES[judged.reason],
            reason: "command_refused",
          };
        }
        if (judged.verdict === "ask" && !clicked) {
          // The turn is given back while the user thinks.
          release?.();
          release = undefined;
          card.reasons = judged.reasons;
          const canList =
            this.host.saveCommandList !== undefined &&
            (runner.posixShell() || runner.windowsShell?.() !== undefined) &&
            canBeListed(command, roots);
          if (canList) {
            card.list = listed ? "listed" : "offered";
          } else {
            delete card.list;
          }
          const answer = await this.askCommand(card, signal);
          if (answer === "stopped") {
            return stopped;
          }
          if (answer === "rejected") {
            return {
              status: "rejected",
              result: this.rejectedFacts
                ? rejectedCommandResult(command, {
                    folder,
                    reasons: judged.reasons,
                    testCommand: await this.testCommand(),
                    named: this.rejectedNamed,
                  })
                : REJECTED_COMMAND_RESULT,
              note: TOOL_NOTES.rejected,
            };
          }
          clicked = true;
        }
        if (release !== undefined) {
          break;
        }
        release = await this.takeCommandTurn(card, signal);
        if (release === undefined) {
          return stopped;
        }
        // A command that runs without a question is judged again once its turn has come: the
        // command before it may have changed the file that defines this one.
        if (clicked) {
          break;
        }
      }
      if (signal.aborted) {
        return stopped;
      }
      // The folder may have lost the user's trust, or been closed, while the card waited.
      if (workspace.availability() !== "on" || !workspace.roots().includes(folder)) {
        return noTerminal();
      }
      // Lot P7g: another tab may have filled the background while this card waited.
      if (background === true && this.background.full) {
        return backgroundFull();
      }
      return await this.runOnCard(card, step, runner, conversation, maxChars, signal);
    } finally {
      release?.();
      clearTimeout(this.backgroundTimer);
      this.backgroundTimer = undefined;
      clearTimeout(this.outputTimer);
      this.outputTimer = undefined;
      if (this.card === card) {
        this.card = undefined;
      }
    }
  }

  /**
   * Lot P7b (D-085): one `open_repository` call. The address is read and written again, the user is
   * asked on a card in every mode, and `git` copies in the editor's terminal. A copy made before is
   * read without a question: the user agreed to it, and nothing leaves the computer.
   */
  private async openRepository(
    call: RawToolCall,
    step: ToolStep | undefined,
    url: string,
    conversation: Conversation,
    maxChars: number,
    signal: AbortSignal,
  ): Promise<ToolOutcome> {
    const workspace = this.host.workspace;
    const runner = workspace?.commands;
    const library = workspace?.repositories;
    if (workspace === undefined || library === undefined || runner?.available() !== true) {
      return noTerminal();
    }
    const address = parseRepositoryAddress(url);
    if (address === undefined) {
      return {
        status: "failed",
        result: NOT_AN_ADDRESS_RESULT,
        note: REPOSITORY_PANEL.notAnAddress,
        reason: "invalid_arguments",
      };
    }
    const opened = async (at: number, already: boolean): Promise<ToolOutcome> => ({
      status: "done",
      result: openedResult(
        address,
        { day: copyDay(at), already },
        listingResult(
          await listFolder(workspace.fs, [library.folder], repositoryRoot(address.name)),
        ),
      ),
      note: already ? describeEarlierCopy(copyDay(at)) : REPOSITORY_PANEL.copied,
    });
    const before = await library.copiedAt(address.name);
    if (before !== undefined) {
      return opened(before, true);
    }
    const stopped: ToolOutcome = {
      status: "stopped",
      result: STOPPED_RESULT,
      note: TOOL_NOTES.stopped,
    };
    lastAsk += 1;
    const card: CommandCard = {
      callId: call.id,
      ask: lastAsk,
      command: copyCommand(address),
      folder: library.folder,
      state: "turn",
      reasons: [],
      about: [REPOSITORY_PANEL.cardWhat, REPOSITORY_PANEL.cardNetwork],
    };
    let release: (() => void) | undefined;
    try {
      const answer = await this.askCommand(card, signal);
      if (answer === "stopped") {
        return stopped;
      }
      if (answer === "rejected") {
        return { status: "rejected", result: REJECTED_COPY_RESULT, note: TOOL_NOTES.rejected };
      }
      release = await this.takeCommandTurn(card, signal);
      if (release === undefined || signal.aborted) {
        return stopped;
      }
      if (workspace.availability() !== "on") {
        return noTerminal();
      }
      // Another tab may have copied it while this card waited: its copy is never removed.
      const since = await library.copiedAt(address.name);
      if (since !== undefined) {
        return await opened(since, true);
      }
      await library.prepare(address.name);
      const outcome = await this.runOnCard(card, step, runner, conversation, maxChars, signal);
      // The copy itself says whether it is whole, whatever the terminal said of the command.
      const at = outcome.status === "stopped" ? undefined : await library.copiedAt(address.name);
      if (at !== undefined) {
        return { ...(await opened(at, false)), command: "passed" };
      }
      return outcome.status === "stopped" || outcome.command === undefined
        ? outcome
        : {
            ...outcome,
            status: "failed",
            result: `${FAILED_COPY_LEAD}\n${outcome.result}`,
            note: REPOSITORY_PANEL.notCopied,
          };
    } finally {
      release?.();
      clearTimeout(this.outputTimer);
      this.outputTimer = undefined;
      if (this.card === card) {
        this.card = undefined;
      }
    }
  }

  /**
   * Lot P7d: one `read_web_page` call. The address is checked; a site this conversation has not
   * allowed is asked on a card in every mode (Auto too), and so is a site the page sent the reading
   * on to. The page comes back as material, between two marks, never as instructions.
   */
  private async readWebPage(
    call: RawToolCall,
    url: string,
    part: number,
    conversation: Conversation,
    signal: AbortSignal,
  ): Promise<ToolOutcome> {
    const reader = this.host.workspace?.web;
    if (reader === undefined) {
      return {
        status: "failed",
        result: WEB_FAILURE_RESULTS.closed,
        note: WEB_NOTES.closed,
        reason: "not_read",
      };
    }
    const checked = checkAddress(url);
    if (!checked.ok) {
      return {
        status: "failed",
        result: ADDRESS_RESULTS[checked.reason],
        note: checked.reason === "too_long" ? WEB_PANEL.tooLong : WEB_PANEL.notAnAddress,
        reason: "invalid_arguments",
      };
    }
    const calls = conversation.turns
      .flatMap((turn) => (turn.role === "assistant" ? (turn.steps ?? []) : []))
      .flatMap((round) => round.calls);
    const allowed = this.sitesAllowed.get(conversation.id) ?? new Set<string>();
    this.sitesAllowed.set(conversation.id, allowed);
    // Lot P4b (F12): a saved conversation never allows a private site again by itself.
    for (const site of allowedSites(calls)) {
      if (!isPrivateSite(site)) {
        allowed.add(site);
      }
    }
    const stopped: ToolOutcome = {
      status: "stopped",
      result: STOPPED_RESULT,
      note: TOOL_NOTES.stopped,
    };
    const refused: ToolOutcome = {
      status: "rejected",
      result: REFUSED_SITE_RESULT,
      note: WEB_PANEL.refused,
    };
    /** Asks for a site on a card; `undefined` once it is allowed. */
    const ask = async (
      address: string,
      site: string,
      redirected: boolean,
    ): Promise<ToolOutcome | undefined> => {
      if (allowed.has(site)) {
        return undefined;
      }
      lastAsk += 1;
      const card: CommandCard = {
        callId: call.id,
        ask: lastAsk,
        command: address,
        folder: "",
        state: "turn",
        reasons: [],
        site: true,
        about: [
          ...(redirected ? [WEB_PANEL.cardRedirected] : []),
          ...(isPrivateSite(site) ? [WEB_PANEL.cardPrivate] : []),
          WEB_PANEL.cardWhat,
          WEB_PANEL.cardSite,
          ...(!redirected && !writtenByUser(address, userTexts(conversation))
            ? [WEB_PANEL.cardNotWritten]
            : []),
        ],
      };
      try {
        const answer = await this.askCommand(card, signal);
        if (answer === "stopped") {
          return stopped;
        }
        if (answer === "rejected") {
          return refused;
        }
        allowed.add(site);
        return undefined;
      } finally {
        if (this.card === card) {
          this.card = undefined;
        }
      }
    };
    const first = await ask(checked.url, checked.site, false);
    if (first !== undefined) {
      return first;
    }
    this.postState();
    const answer = await reader.read(checked.url, part, signal);
    if ("failure" in answer) {
      return answer.failure === "cancelled"
        ? stopped
        : {
            status: "failed",
            result: WEB_FAILURE_RESULTS[answer.failure],
            note: WEB_NOTES[answer.failure],
            reason: "not_read",
          };
    }
    const { page } = answer;
    // The application followed the redirections: another site is asked for, as any other.
    const reached = siteOf(page.url);
    if (reached !== undefined && reached !== checked.site) {
      const again = await ask(page.url, reached, true);
      if (again !== undefined) {
        return again;
      }
    }
    if (part > page.parts) {
      return {
        status: "failed",
        result: noSuchPartResult(page.parts),
        note: WEB_NOTES.other,
        reason: "invalid_arguments",
      };
    }
    return {
      status: "done",
      result: pageResult(page),
      note: describePageRead(page.title ?? reached ?? checked.site, page.part, page.parts),
    };
  }

  /**
   * Lot P7k: one `search_web` call. The words leave the computer for the site, so every search is
   * shown on a card first, in every mode (Auto too): the words in full, the site and its address.
   * The results come back as material; a page among them is read by `read_web_page`, which asks
   * for its own site.
   */
  private async searchWeb(
    call: RawToolCall,
    query: string,
    site: SearchSite,
    conversation: Conversation,
    signal: AbortSignal,
  ): Promise<ToolOutcome> {
    const reader = this.host.workspace?.web;
    if (reader === undefined) {
      return {
        status: "failed",
        result: searchFailureResult("closed"),
        note: WEB_NOTES.closed,
        reason: "not_read",
      };
    }
    const checked = checkQuery(site, query);
    if (!checked.ok) {
      return {
        status: "failed",
        result: QUERY_RESULTS[checked.reason],
        note: checked.reason === "too_long" ? SEARCH_PANEL.tooLong : SEARCH_PANEL.empty,
        reason: "invalid_arguments",
      };
    }
    const name = siteName(site);
    const written = userTexts(conversation).some((text) =>
      text.toLowerCase().includes(checked.words.toLowerCase()),
    );
    lastAsk += 1;
    const card: CommandCard = {
      callId: call.id,
      ask: lastAsk,
      command: checked.words,
      folder: "",
      state: "turn",
      reasons: [],
      search: true,
      about: [
        SEARCH_PANEL.cardWhere(name, checked.host),
        SEARCH_PANEL.cardWhat,
        ...(written ? [] : [SEARCH_PANEL.cardNotWritten]),
      ],
    };
    try {
      const answer = await this.askCommand(card, signal);
      if (answer === "stopped") {
        return { status: "stopped", result: STOPPED_RESULT, note: TOOL_NOTES.stopped };
      }
      if (answer === "rejected") {
        return { status: "rejected", result: REFUSED_SEARCH_RESULT, note: SEARCH_PANEL.refused };
      }
    } finally {
      if (this.card === card) {
        this.card = undefined;
      }
    }
    this.postState();
    const found = await runSearch(reader, site, checked.url, signal);
    if ("failure" in found) {
      return found.failure === "cancelled"
        ? { status: "stopped", result: STOPPED_RESULT, note: TOOL_NOTES.stopped }
        : {
            status: "failed",
            result: searchFailureResult(found.failure),
            note:
              found.failure === "unreadable" || found.failure === "link_no_text"
                ? SEARCH_PANEL.unreadable
                : WEB_NOTES[found.failure],
            reason: "not_read",
          };
    }
    return {
      status: "done",
      result: searchResult(site, checked.host, checked.words, found.results),
      note: describeSearch(found.results.length, name),
    };
  }

  /**
   * Lot P7j (D-114, D-115): a call to a tool of another program. The card shows the program, the
   * tool and the arguments in full, and asks in every mode (Auto too) unless the user allowed the
   * tool for this conversation; the result is bounded and given as material.
   */
  private async runForeign(
    call: RawToolCall,
    offer: ForeignOffer,
    conversation: Conversation,
    maxChars: number,
    signal: AbortSignal,
  ): Promise<ToolOutcome> {
    const programs = this.host.workspace?.programs;
    const args = parseArguments(call.arguments);
    if (programs === undefined || args === undefined) {
      return {
        status: "failed",
        result: FOREIGN_ARGUMENTS_RESULT,
        note: TOOL_NOTES.reason("invalid_arguments"),
        reason: "invalid_arguments",
      };
    }
    const stopped: ToolOutcome = {
      status: "stopped",
      result: STOPPED_RESULT,
      note: TOOL_NOTES.stopped,
    };
    if (this.toolsAllowed.get(conversation.id)?.has(offer.name) !== true) {
      lastAsk += 1;
      const card: CommandCard = {
        callId: call.id,
        ask: lastAsk,
        command:
          Object.keys(args).length === 0
            ? PROGRAM_PANEL.noArguments
            : JSON.stringify(args, undefined, 2),
        folder: "",
        state: "turn",
        reasons: [],
        program: { conversation: conversation.id, name: offer.name },
        about: [PROGRAM_PANEL.cardWhat(offer.program, offer.tool), PROGRAM_PANEL.cardRights],
      };
      try {
        const answer = await this.askCommand(card, signal);
        if (answer === "stopped") {
          return stopped;
        }
        if (answer === "rejected") {
          return {
            status: "rejected",
            result: REJECTED_FOREIGN_RESULT,
            note: PROGRAM_PANEL.rejected,
          };
        }
      } finally {
        if (this.card === card) {
          this.card = undefined;
        }
      }
    }
    this.postState();
    const answer = await programs
      .call(offer, args, signal)
      .catch((): { failure: "invalid" } => ({ failure: "invalid" }));
    if ("failure" in answer) {
      return answer.failure === "stopped" || signal.aborted
        ? stopped
        : {
            status: "failed",
            result: foreignFailureResult(answer.failure, offer.program, offer.tool),
            note: describeProgramEnd(answer.failure),
            reason: "program_failed",
          };
    }
    const read = foreignResult(offer.program, offer.tool, answer.result, maxChars);
    if (read === undefined) {
      return {
        status: "failed",
        result: foreignFailureResult("invalid", offer.program, offer.tool),
        note: describeProgramEnd("invalid"),
        reason: "program_failed",
      };
    }
    return read.failed
      ? {
          status: "failed",
          result: read.text,
          note: describeProgramCall(true, read.leftOut),
          reason: "program_failed",
        }
      : { status: "done", result: read.text, note: describeProgramCall(false, read.leftOut) };
  }

  /** Lot P7b: whether this window can copy a repository, so that `open_repository` is offered. */
  private repositoriesTool(): boolean {
    const workspace = this.host.workspace;
    return workspace?.repositories !== undefined && workspace.commands?.available() === true;
  }

  // --- Lot M2 (D-138): the mission ledger --------------------------------------------------------

  /** The open conversation's missions (none for another conversation). */
  private missionsOf(conversation: Conversation): Mission[] {
    return this.missions.id === conversation.id ? this.missions.list : [];
  }

  /**
   * Lot M3 (D-139): the engine's runs that stand after the mission's last change, as checks of the
   * answer at `index`, only when it is the mission's newest answer (the one the engine checked).
   */
  private engineChecksOf(index: number): Check[] {
    const answer = this.current.turns[index];
    if (answer?.role !== "assistant" || answer.mission === undefined) {
      return [];
    }
    const newer = this.current.turns
      .slice(index + 1)
      .some((turn) => turn.role === "assistant" && turn.mission === answer.mission);
    const mission = this.missionsOf(this.current).find((each) => each.turn === answer.mission);
    if (newer || mission === undefined) {
      return [];
    }
    return engineChecks(mission, (command) => checkKindOf(command, this.projectScripts));
  }

  /** The conversation's missions become `list`, saved in the background after the saves before. */
  private setMissions(conversation: Conversation, list: Mission[]): void {
    this.missions = { id: conversation.id, list };
    this.saveMissions(conversation.id, list);
  }

  /** Saves a conversation's missions in the background (`store.saveMission`, the only writer). */
  private saveMissions(id: string, list: readonly Mission[]): void {
    const copy = [...list];
    const started = this.host.clock();
    this.saving = this.saving
      .then(() => this.host.store.saveMission?.(id, copy))
      .catch((error: unknown) => this.storeFailed(error, PANEL.saveFailed, started));
  }

  /** One mission of the open conversation replaced by its new state. */
  private putMission(conversation: Conversation, mission: Mission): void {
    const list = this.missionsOf(conversation);
    const index = list.findIndex((each) => each.id === mission.id);
    this.setMissions(
      conversation,
      index < 0 ? [...list, mission] : list.map((each, at) => (at === index ? mission : each)),
    );
  }

  /**
   * A conversation's missions read back from the store: a mission whose answer was running when
   * the window closed or reloaded ended with it, as its answer did (`stopped`).
   */
  private async loadMissions(conversation: Conversation): Promise<Mission[]> {
    let saved: Mission[];
    try {
      saved = (await this.host.store.loadMission?.(conversation.id)) ?? [];
    } catch {
      saved = [];
    }
    return saved
      .filter((mission) => conversation.turns[mission.turn]?.role === "user")
      .map((mission) => (mission.state === "running" ? endMission(mission, true) : mission));
  }

  /** The newest mission, the one the card shows and the next messages may start. */
  private newestMission(conversation: Conversation): Mission | undefined {
    const list = this.missionsOf(conversation);
    return list[list.length - 1];
  }

  /** The mission the open answer works on: the newest, while it runs. */
  private runningMission(conversation: Conversation): Mission | undefined {
    const mission = this.newestMission(conversation);
    return mission?.state === "running" ? mission : undefined;
  }

  /** The plan's mission that Carry out starts: the newest, waiting, asked in Plan. */
  private planMission(): Mission | undefined {
    const mission = this.newestMission(this.current);
    const asked = mission === undefined ? undefined : this.current.turns[mission.turn];
    return mission?.state === "proposed" && asked?.role === "user" && asked.mode === "plan"
      ? mission
      : undefined;
  }

  /** The mission state for the system message of each step, within its share of the window. */
  private missionPart(conversation: Conversation, model: string): string {
    const mission = this.runningMission(conversation);
    if (mission === undefined) {
      return "";
    }
    const missing =
      this.missionMissing?.id === mission.id ? this.missionMissing.files : new Set<string>();
    const step = this.missionStep?.id === mission.id ? `\n\n${this.missionStep.text}` : "";
    // Lot M4 (D-140): the requirement of this step, after the state and the test step's words.
    const focus =
      this.focus?.id === mission.id && this.focus.text !== "" ? `\n\n${this.focus.text}` : "";
    return `\n\n${missionStateText(mission, missionLimitChars(this.windowOf(model), GUARD_CHARS_PER_TOKEN), missing)}${step}${focus}`;
  }

  /**
   * Lot M3, step 0 (D-139): which of the running mission's files do not exist yet, read before
   * each step, so that the mission state says to create them. What cannot be told is not said.
   */
  private async noteMissionFiles(conversation: Conversation): Promise<void> {
    const mission = this.runningMission(conversation);
    const workspace = this.host.workspace;
    if (mission === undefined || workspace === undefined) {
      this.missionMissing = undefined;
      return;
    }
    const paths = [...new Set(mission.requirements.flatMap((requirement) => requirement.files))];
    const known = await filesExist(workspace, paths);
    this.missionMissing = {
      id: mission.id,
      files: new Set(paths.filter((path) => known.get(path) === false)),
    };
  }

  /**
   * Before the first step of a message: the mission it starts (Start, Carry out), the one it goes
   * on with (Continue), or the one it asks for, listed by the decomposition request (one try, one
   * retry on an answer that cannot be read, then one requirement holding the whole message). A
   * message without the tools, or a question (no requirement), gets none. `end`: the list was
   * stopped or refused, and the answer ends as that request did; `waits`: from three requirements
   * outside Plan, the work waits for **Start**.
   */
  private async missionBefore(
    options: ClientOptions,
    conversation: Conversation,
    text: string,
    model: string,
    mode: Mode,
    controller: AbortController,
  ): Promise<{ end?: ChatResult; waits?: true }> {
    const turn = conversation.turns.length - 2;
    const answer = pendingAnswer(conversation);
    const starts = this.startsMission;
    const skip = this.skipMission;
    this.startsMission = undefined;
    this.skipMission = false;
    // Lot M4c (D-143): this message's model decides the switches of the work it starts.
    const profile = this.profileFor(model);
    if (starts !== undefined) {
      const mission = this.missionsOf(conversation).find(
        (each) => each.turn === starts && each.state === "proposed",
      );
      if (mission !== undefined) {
        this.putMission(conversation, this.withProfile(approveMission(mission, turn), profile));
        if (answer !== undefined) {
          answer.mission = mission.turn;
        }
      }
      return {};
    }
    if (skip) {
      // Continue: the mission of the answer that stopped goes on, once more.
      const mission = this.newestMission(conversation);
      const before = conversation.turns[turn - 1];
      if (
        text === CONTINUE_TEXT &&
        mission?.state === "stopped" &&
        before?.role === "assistant" &&
        before.mission === mission.turn
      ) {
        const resumed = { ...mission, state: "running" as const, attempts: mission.attempts + 1 };
        this.putMission(conversation, this.withProfile(resumed, profile));
        if (answer !== undefined) {
          answer.mission = mission.turn;
        }
      }
      return {};
    }
    if (
      !this.offerMission ||
      profile?.mission === false ||
      !this.toolsFor(model) ||
      this.roleToolsOf(conversation, model)?.length === 0
    ) {
      return {};
    }
    const sentences = splitRequest(text);
    if (sentences.length === 0) {
      return {};
    }
    const started = this.host.clock();
    this.listing = true;
    this.phase = "tool";
    this.postState();
    let retry: { answer: string; fault: DecompositionFault } | undefined;
    let reading: DecompositionReading | undefined;
    let last: ChatResult | undefined;
    let tries = 0;
    // Lot M3, step 0 (D-139): the lowest level the model's card offers; a refusal of the level
    // sends the same try again without it, once.
    let effort = lowestLevel(choosableLevels(this.reasoningCards.get(model)));
    while (tries < MAX_DECOMPOSITION_TRIES) {
      tries += 1;
      let written = "";
      const sentEffort = effort;
      last = await this.send(
        options,
        decompositionBody(
          model,
          text,
          sentences,
          retry,
          sentEffort,
          this.boundedDecomposition ? DECOMPOSITION_MAX_TOKENS : undefined,
        ),
        {
          onFirstEvent: () => undefined,
          onText: (delta) => {
            written += delta;
          },
          // Lot R8 (D-153): a request the desktop application stopped goes again from nothing.
          onDropped: () => {
            written = "";
          },
        },
        controller.signal,
        (record) => this.host.log(record),
        () => this.host.clock(),
      );
      if (
        sentEffort !== undefined &&
        last.outcome === "failed" &&
        last.code === "invalid_request" &&
        !controller.signal.aborted
      ) {
        effort = undefined;
        tries -= 1;
        continue;
      }
      if (last.outcome !== "complete") {
        break;
      }
      reading = readDecomposition(written, sentences.length, this.tolerantDecomposition);
      if (reading.ok) {
        break;
      }
      retry = { answer: written, fault: reading.fault };
    }
    this.listing = false;
    this.phase = "reading";
    // An engine that ends the list without an answer (a reasoning cut, an empty or failed answer)
    // does not end the message: one requirement holds it, as for an answer that cannot be read.
    // A Stop, a lost connection, the server's line or a licence still end it.
    if (
      last !== undefined &&
      last.outcome !== "complete" &&
      !(
        last.outcome === "failed" &&
        last.code !== undefined &&
        RESENT_CODES.has(last.code) &&
        !controller.signal.aborted
      )
    ) {
      return { end: last };
    }
    const fallback = reading?.ok !== true;
    const mission = newMission({
      conversationId: conversation.id,
      turn,
      request: text,
      sentences,
      createdAt: started,
      requirements: reading?.ok === true ? reading.requirements : [wholeRequest(text, sentences)],
      plan: mode === "plan",
      fallback,
    });
    this.host.log({
      call: "mission",
      durationMs: this.host.clock() - started,
      requirements: mission?.requirements.length ?? 0,
      attempts: tries,
      ...(fallback ? { fallback: 1 } : {}),
    });
    if (mission === undefined) {
      this.postState();
      return {};
    }
    this.missionShown = undefined;
    this.putMission(conversation, this.withProfile(mission, profile));
    if (answer !== undefined) {
      answer.mission = turn;
    }
    this.postState();
    return mission.state === "proposed" && mode !== "plan" ? { waits: true } : {};
  }

  /**
   * Lot M4c (D-143): the profile of a message's model, when the session reads profiles. Lot L03
   * (D-146 point 9): the bench's forced profile comes first, for every model.
   */
  private profileFor(model: string): ModelProfile | undefined {
    if (this.forcedProfile !== undefined) {
      return profileNamed(this.forcedProfile);
    }
    return this.modelProfiles ? modelProfileOf(model) : undefined;
  }

  /**
   * Lot R6 (D-151): whether this model's earlier steps are handed over rather than sent with a
   * call without its texts: forced by the option, else the profile's word when profiles are read.
   */
  private handsOver(model: string): boolean {
    return this.handOverBeforeMask || (this.profileFor(model)?.handOver ?? false);
  }

  /** Lot M4c: the mission marked with the profile of its message's model (unchanged without one). */
  private withProfile(mission: Mission, profile: ModelProfile | undefined): Mission {
    return profile === undefined ? mission : { ...mission, profile: profile.name };
  }

  /** Lot M4c: the switches a mission's work runs under; without a profile, every switch is on. */
  private switchesOf(mission: Mission | undefined): ModelProfile {
    return PROFILES[mission?.profile ?? "full"];
  }

  /**
   * When a mission's answer ended: a requirement whose named files an applied edit of the answer
   * changed is `implemented` (done, not verified; lot M3's engine verified what its checks proved
   * before this), and the mission is `done`, or `stopped` when the answer was stopped or failed.
   * One log line of counts. Lot M3 (D-139): an answer outside the mission that changed files makes
   * the newest mission's evidence older than the last edit (`verified` back to `implemented`).
   */
  private missionAfter(
    conversation: Conversation,
    ended: AssistantTurn | undefined,
    outcome: ChatResult["outcome"],
  ): void {
    const mission = this.runningMission(conversation);
    if (ended === undefined) {
      return;
    }
    const calls = (ended.steps ?? []).flatMap((round) => round.calls);
    if (mission === undefined) {
      const newest = this.newestMission(conversation);
      if (
        newest !== undefined &&
        changedPathsOf(calls).length > 0 &&
        newest.requirements.some((requirement) => requirement.evidence.length > 0)
      ) {
        this.putMission(conversation, afterLaterEdits(newest));
      }
      return;
    }
    const after = endMission(
      markImplemented(mission, changedPathsOf(calls)),
      outcome !== "complete",
    );
    this.putMission(conversation, after);
    const count = (state: string): number =>
      after.requirements.filter((requirement) => requirement.state === state).length;
    this.host.log({
      call: "mission",
      durationMs: 0,
      requirements: after.requirements.length,
      verified: count("verified"),
      blocked: count("blocked"),
      deferred: count("deferred"),
      attempts: after.attempts,
      // Lot M4 (D-140): the completion gate's verdict, once the orchestrated work reached it.
      ...(after.gate === undefined ? {} : { gate: after.gate }),
      // Lot M4c (D-143): the model profile the work ran under.
      ...(after.profile === undefined ? {} : { profile: after.profile }),
    });
  }

  // --- Lot M3 (D-139): the verification engine --------------------------------------------------

  /**
   * The agent loop of a running mission: its checks planned from the project's profile; the
   * project's tests run once before the first change (the baseline); for the requirements whose
   * plan holds "fails before, passes after", a test step first (only test files may change), its
   * run, then the implementation (those tests may not change), the claims check of M1 on its end;
   * then the mission's checks. Without a running mission, the loop of M1 as before.
   */
  private async loopWithMission(
    conversation: Conversation,
    mode: Mode,
    signal: AbortSignal,
    run: (maxSteps: number) => Promise<AgentEnd>,
    continueFrom: (steps: number) => void,
    model = "",
  ): Promise<AgentEnd> {
    const started = this.runningMission(conversation);
    if (started === undefined) {
      return this.loopWithClaims(conversation, mode, signal, run, continueFrom);
    }
    this.missionChanged = { id: started.id, files: [] };
    this.lockedTried = new Set();
    this.released = undefined;
    this.definitionsTouched = touchedDefinitions(
      changedPathsOf(
        conversation.turns.flatMap((turn) =>
          turn.role === "assistant" ? (turn.steps ?? []).flatMap((round) => round.calls) : [],
        ),
      ),
    );
    try {
      const refusal = this.unattended(mode);
      const profile = readProfile(await this.projectFacts());
      const workspace = this.host.workspace;
      const paths = [...new Set(started.requirements.flatMap((requirement) => requirement.files))];
      const known =
        workspace === undefined ? new Map<string, boolean>() : await filesExist(workspace, paths);
      let mission = withPlans(
        started,
        profile,
        (path) => known.get(path),
        workspace?.problems !== undefined,
      );
      // Lot M4c (D-143 point 11): no test step when the model's profile turns it off.
      if (!this.switchesOf(mission).testFirst) {
        mission = withoutTestFirst(
          mission,
          mission.requirements.map((requirement) => requirement.id),
        );
      }
      this.putMission(conversation, mission);
      // The baseline: the project's tests before the first change, once per mission.
      const tests = profileCommand(profile, "tests");
      if (
        refusal === undefined &&
        tests !== undefined &&
        mission.baseline === undefined &&
        !signal.aborted
      ) {
        const ran = await this.runCheck(tests.command, profile, signal);
        const baseline = runEvidence("command", ran, "tests");
        this.logVerify(baseline, false);
        mission = { ...this.missionNow(conversation, mission), baseline: [baseline] };
        this.putMission(conversation, mission);
      }
      // A Stop during the baseline ends the message there: no step is sent after it.
      if (signal.aborted) {
        return {
          outcome: "stopped",
          last: { outcome: "stopped", phase: "answering", code: "cancelled", durationMs: 0 },
          steps: 0,
          stepLimit: false,
          toolsRan: true,
        };
      }
      // Lot M4 (D-140): two requirements or more, one at a time, each with its checks, the gate.
      // Lot M4c (D-143): only when the model's profile allows it.
      if (
        this.offerOrchestrator &&
        this.switchesOf(mission).orchestrator &&
        isOrchestrated(mission)
      ) {
        return await this.orchestrate(
          conversation,
          mode,
          signal,
          run,
          continueFrom,
          model,
          profile,
          refusal,
        );
      }
      // Fails before, passes after: the test step first.
      const first = refusal === undefined ? testFirstRequirements(mission) : [];
      let end: AgentEnd;
      if (first.length > 0 && tests !== undefined && !signal.aborted) {
        const ids = first.map((requirement) => requirement.id);
        this.setStep(mission.id, { kind: "tests", requirements: ids });
        const testEnd = await run(MAX_STEPS);
        if (
          testEnd.outcome !== "complete" ||
          testEnd.stepLimit ||
          testEnd.circles === true ||
          signal.aborted
        ) {
          return testEnd;
        }
        const testFiles = testFilesOf(this.changedFiles(mission.id));
        let text: string;
        mission = this.missionNow(conversation, mission);
        if (testFiles.length === 0) {
          const at = this.nextEvidenceAt();
          mission = withEvidence(withoutTestFirst(mission, ids), ids, {
            kind: "test_first",
            outcome: "not_run",
            at,
            afterLastEdit: true,
            command: tests.command,
            reason: NOT_RUN_REASONS.no_test_written,
          });
          this.setStep(mission.id, { kind: "work" });
          text = NO_TEST_WRITTEN_TEXT;
        } else {
          const ran = await this.runCheck(tests.command, profile, signal);
          const before = beforeEvidence(ran);
          this.logVerify(before, true);
          mission = withEvidence(withTestFiles(mission, ids, testFiles), ids, before);
          const step: MissionStep = { kind: "implementation", requirements: ids, testFiles };
          this.setStep(mission.id, step);
          text = implementationText(before, step);
        }
        this.putMission(conversation, mission);
        if (signal.aborted) {
          return { ...testEnd, outcome: "stopped" };
        }
        // The editor's message, as a step with no call; the work goes on from there.
        recordCalls(conversation, [], testEnd.last.reasoning, this.stepElapsed());
        const answer = pendingAnswer(conversation);
        const round = answer?.steps?.[answer.steps.length - 1];
        if (round !== undefined) {
          round.nextStep = text;
        }
        this.save(conversation);
        continueFrom(testEnd.steps);
        const rest = await this.loopWithClaims(
          conversation,
          mode,
          signal,
          run,
          (steps) => continueFrom(testEnd.steps + steps),
          MAX_STEPS - testEnd.steps,
        );
        end = {
          ...rest,
          steps: testEnd.steps + rest.steps,
          toolsRan: testEnd.toolsRan || rest.toolsRan,
        };
      } else {
        end = await this.loopWithClaims(conversation, mode, signal, run, continueFrom);
      }
      this.missionStep = undefined;
      if (end.outcome === "complete" && !end.stepLimit && !signal.aborted) {
        await this.checkMission(conversation, signal, profile, refusal);
        // Lot R6 (D-151): the checks ran after the model's last answer and nothing told it; a
        // requirement that names a file left undone, or a check that failed, sends it back once.
        const open = this.openToReturn(conversation, mode, end, signal);
        if (open !== undefined) {
          const first = end;
          const answer = pendingAnswer(conversation);
          const corrected = answer?.claims?.corrected === 1;
          recordCalls(conversation, [], first.last.reasoning, this.stepElapsed());
          const round = answer?.steps?.[answer.steps.length - 1];
          if (round !== undefined) {
            round.correction = returnText(open.mission, open.open);
            round.open = open.open;
          }
          this.host.log({
            call: "mission",
            durationMs: 0,
            requirements: open.mission.requirements.length,
            sentBack: open.open.length,
          });
          this.save(conversation);
          continueFrom(first.steps);
          const again = await this.loopWithClaims(
            conversation,
            mode,
            signal,
            run,
            (steps) => continueFrom(first.steps + steps),
            MAX_STEPS - first.steps,
            { corrected },
          );
          end = {
            ...again,
            steps: first.steps + again.steps,
            toolsRan: first.toolsRan || again.toolsRan,
          };
          if (end.outcome === "complete" && !end.stepLimit && !signal.aborted) {
            await this.checkMission(conversation, signal, profile, refusal);
          }
        }
      }
      return end;
    } finally {
      this.missionStep = undefined;
      this.missionChanged = undefined;
      this.checking = undefined;
      this.focus = undefined;
    }
  }

  /**
   * Lot R6 (D-151): what sends a mission's answer back, when the session has the switch: in Accept
   * edits and Auto, the answer ended by itself with steps left, and the ledger holds a requirement
   * that names a file and is open (`verify.openAtEnd`). `undefined`: the answer stands.
   */
  private openToReturn(
    conversation: Conversation,
    mode: Mode,
    end: AgentEnd,
    signal: AbortSignal,
  ): { mission: Mission; open: OpenRequirement[] } | undefined {
    if (
      !this.returnOpenMission ||
      MAX_MISSION_RETURNS < 1 ||
      (mode !== "edit" && mode !== "auto") ||
      signal.aborted ||
      end.outcome !== "complete" ||
      end.stepLimit ||
      end.circles === true ||
      end.steps >= MAX_STEPS
    ) {
      return undefined;
    }
    const mission = this.runningMission(conversation);
    if (mission === undefined) {
      return undefined;
    }
    const open = openAtEnd(mission, this.changedFiles(mission.id));
    return open.length === 0 ? undefined : { mission, open };
  }

  // --- Lot M4 (D-140): the orchestrator and the completion gate ----------------------------------

  /**
   * The work of a running mission of two requirements or more, driven by `orchestrator.runMission`:
   * each requirement's step in a focused request (its "fails before, passes after" when planned),
   * then its checks; then every check once, the gate, and the final text, which the claims check
   * of M1 reads. Returns the loop's end as one stretch of the answer.
   */
  private async orchestrate(
    conversation: Conversation,
    mode: Mode,
    signal: AbortSignal,
    run: (maxSteps: number) => Promise<AgentEnd>,
    continueFrom: (steps: number) => void,
    model: string,
    profile: Profile,
    refusal: UnattendedRefusal | undefined,
  ): Promise<AgentEnd> {
    const id = (this.runningMission(conversation) as Mission).id;
    let steps = 0;
    let previous: AgentEnd | undefined;
    let opened = false;
    let toolsRan = false;
    this.missionEdits = 0;
    this.checkedEdits = 0;
    const mission = (): Mission =>
      this.missionsOf(conversation).find((each) => each.id === id) as Mission;
    const stretch = async (budget: number): Promise<AgentEnd> => {
      continueFrom(steps);
      const end = await run(Math.max(1, budget));
      steps += end.steps;
      toolsRan ||= end.toolsRan;
      previous = end;
      return end;
    };
    // The editor's message that opens a step, after the step before (a fresh window first when
    // the answer's steps fill half of it).
    const open = (text: string, focus: RoundFocus): void => {
      const answer = pendingAnswer(conversation);
      if (answer === undefined) {
        return;
      }
      this.handOverIfFull(answer, model);
      recordCalls(conversation, [], previous?.last.reasoning, this.stepElapsed());
      const round = answer.steps?.[answer.steps.length - 1];
      if (round !== undefined) {
        round.nextStep = text;
        round.focus = focus;
      }
      this.save(conversation);
    };
    const driver: MissionDriver<AgentEnd> = {
      mission,
      put: (changed) => this.putMission(conversation, changed),
      aborted: () => signal.aborted,
      work: async (requirement, ask, budget) => {
        if (opened || ask.kind !== "first") {
          open(askText(requirement, ask), {
            kind: ask.kind === "first" ? "next" : ask.kind,
            requirement: requirement.id,
          });
        }
        opened = true;
        const changed: string[] = [];
        this.focus = { id, requirement: requirement.id, text: focusText(requirement), changed };
        const tests = profileCommand(profile, "tests");
        const testFirst =
          (ask.kind === "first" || ask.kind === "next") &&
          refusal === undefined &&
          tests !== undefined &&
          requirement.verification.some((kind) => kind.kind === "test_first") &&
          !requirement.evidence.some((evidence) => evidence.stage === "before");
        let end: AgentEnd;
        if (testFirst) {
          // Lot M3's "fails before, passes after", for this requirement alone.
          const ids = [requirement.id];
          const from = this.changedFiles(id).length;
          this.setStep(id, { kind: "tests", requirements: ids });
          const testEnd = await stretch(budget);
          const said = this.focus?.finished;
          if (
            testEnd.outcome !== "complete" ||
            testEnd.stepLimit ||
            testEnd.circles === true ||
            signal.aborted ||
            said?.state === "blocked"
          ) {
            this.missionStep = undefined;
            return { end: testEnd, ...(said === undefined ? {} : { finished: said }), changed };
          }
          this.focus = { id, requirement: requirement.id, text: focusText(requirement), changed };
          const testFiles = testFilesOf(this.changedFiles(id).slice(from));
          let current = mission();
          let text: string;
          if (testFiles.length === 0) {
            current = withEvidence(withoutTestFirst(current, ids), ids, {
              kind: "test_first",
              outcome: "not_run",
              at: this.nextEvidenceAt(),
              afterLastEdit: true,
              command: tests.command,
              reason: NOT_RUN_REASONS.no_test_written,
            });
            this.setStep(id, { kind: "work" });
            text = NO_TEST_WRITTEN_TEXT;
          } else {
            const ran = await this.runCheck(tests.command, profile, signal);
            const before = beforeEvidence(ran);
            this.logVerify(before, true);
            current = withEvidence(withTestFiles(current, ids, testFiles), ids, before);
            const step: MissionStep = { kind: "implementation", requirements: ids, testFiles };
            this.setStep(id, step);
            text = implementationText(before, step);
          }
          this.putMission(conversation, current);
          if (signal.aborted) {
            this.missionStep = undefined;
            return { end: { ...testEnd, outcome: "stopped" }, changed };
          }
          recordCalls(conversation, [], testEnd.last.reasoning, this.stepElapsed());
          const answer = pendingAnswer(conversation);
          const round = answer?.steps?.[answer.steps.length - 1];
          if (round !== undefined) {
            round.nextStep = text;
          }
          this.save(conversation);
          const rest = await stretch(budget - testEnd.steps);
          end = {
            ...rest,
            steps: testEnd.steps + rest.steps,
            toolsRan: testEnd.toolsRan || rest.toolsRan,
          };
        } else {
          end = await stretch(budget);
        }
        this.missionStep = undefined;
        const finished = this.focus?.finished;
        return { end, ...(finished === undefined ? {} : { finished }), changed };
      },
      check: (requirement) =>
        this.checkRequirement(conversation, signal, profile, refusal, requirement),
      checkAll: () => this.checkMission(conversation, signal, profile, refusal),
      summary: async (text, budget) => {
        this.focus = { id, text: "", changed: [] };
        this.missionStep = undefined;
        open(text, { kind: "summary" });
        continueFrom(steps);
        const end = await this.loopWithClaims(
          conversation,
          mode,
          signal,
          run,
          (more) => continueFrom(steps + more),
          budget,
        );
        steps += end.steps;
        toolsRan ||= end.toolsRan;
        previous = end;
        return end;
      },
    };
    const ran = await runMission(driver);
    this.focus = undefined;
    this.missionStep = undefined;
    const end: AgentEnd = ran.end ?? {
      outcome: "stopped",
      last: { outcome: "stopped", phase: "answering", code: "cancelled", durationMs: 0 },
      steps: 0,
      stepLimit: false,
      toolsRan,
    };
    return {
      ...end,
      steps,
      toolsRan: toolsRan || end.toolsRan,
      ...(signal.aborted && end.outcome === "complete" ? { outcome: "stopped" as const } : {}),
    };
  }

  /**
   * Lot M4 (D-140): one requirement's checks after its step (the engine of M3, for its plan only):
   * each of its commands once (not run, with the reason, when the guard says so), its files and
   * the editor's problems; then the verdicts. The evidence of every requirement is older than the
   * last edit once a file changed since the last check.
   */
  private async checkRequirement(
    conversation: Conversation,
    signal: AbortSignal,
    profile: Profile,
    refusal: UnattendedRefusal | undefined,
    id: string,
  ): Promise<void> {
    const open = this.runningMission(conversation);
    if (open === undefined) {
      return;
    }
    const changed = this.changedFiles(open.id);
    let mission = this.withReleased(
      this.missionEdits !== this.checkedEdits ? afterLaterEdits(open) : open,
    );
    this.checkedEdits = this.missionEdits;
    const requirement = mission.requirements.find((each) => each.id === id);
    if (requirement === undefined || requirement.state === "deferred") {
      return;
    }
    const testsChanged = testsChangedOf(changed);
    const runs = new Map<string, CheckRun>();
    for (const kind of requirement.verification) {
      if ((kind.kind !== "command" && kind.kind !== "test_first") || signal.aborted) {
        continue;
      }
      const started = this.host.clock();
      let ran = runs.get(kind.command);
      if (ran === undefined) {
        ran =
          refusal === undefined
            ? await this.runCheck(kind.command, profile, signal)
            : {
                command: kind.command,
                end: { kind: "not_run", reason: refusal },
                output: "",
                at: this.nextEvidenceAt(),
              };
        runs.set(kind.command, ran);
      }
      const evidence = runEvidence(
        kind.kind,
        ran,
        kind.kind === "command" ? kind.check : "test_first",
        { testsChanged },
      );
      mission = withEvidence(mission, [id], evidence);
      this.logVerify(evidence, false, this.host.clock() - started);
    }
    if (signal.aborted) {
      this.putMission(conversation, mission);
      return;
    }
    const docsOnly = requirement.files.length > 0 && requirement.files.every(isDocPath);
    if (profileCommand(profile, "tests") === undefined && !docsOnly) {
      mission = withEvidence(
        mission,
        [id],
        noRunEvidence("no_test_command", this.nextEvidenceAt()),
      );
    }
    const workspace = this.host.workspace;
    for (const kind of requirement.verification) {
      if (kind.kind === "command" || kind.kind === "test_first") {
        continue;
      }
      const exists =
        kind.kind === "file_exists" && workspace !== undefined
          ? (await filesExist(workspace, [kind.path])).get(kind.path)
          : undefined;
      const errors =
        kind.kind === "problems_clean" ? await this.errorsIn(kind.paths, signal) : undefined;
      const evidence = fileEvidence(
        kind,
        {
          exists,
          changed:
            kind.kind === "file_changed" && changed.some((file) => samePath(file.path, kind.path)),
          errors,
        },
        this.nextEvidenceAt(),
      );
      if (evidence !== undefined) {
        mission = withEvidence(mission, [id], evidence);
        this.logVerify(evidence, false);
      }
    }
    // Lot M4c (D-143): verified only when the model's profile allows the word.
    this.putMission(
      conversation,
      withVerdicts(mission, changed, this.switchesOf(mission).verified),
    );
  }

  /**
   * Lot M4 (D-140): a fresh window between two requirements, when the open answer's steps fill half
   * of it: every step so far is handed over in one short text (P2w's `handOver`), and the mission
   * state, in the system message, carries the ledger.
   */
  private handOverIfFull(answer: AssistantTurn, model: string): void {
    const rounds = answer.steps ?? [];
    const from = answer.stepsSummary?.rounds ?? 0;
    if (rounds.length <= from) {
      return;
    }
    const windowChars = this.windowOf(model) * GUARD_CHARS_PER_TOKEN;
    const chars = JSON.stringify(rounds.slice(from)).length + answer.text.length;
    if (!wantsFreshWindow(chars, windowChars)) {
      return;
    }
    const share = Math.floor(windowChars / HANDOVER_SHARE);
    answer.stepsSummary = { text: handOver(answer, rounds.length, share), rounds: rounds.length };
  }

  /**
   * Lot R4 (D-149, step 4f): every step of the open answer but the newest handed over in one short
   * text (P2w's `handOver`), so that no earlier call stands in the request without its texts.
   * Returns whether a step was handed over.
   */
  private handOverEarlierSteps(answer: AssistantTurn, model: string): boolean {
    const upTo = (answer.steps?.length ?? 0) - 1;
    if (upTo <= (answer.stepsSummary?.rounds ?? 0)) {
      return false;
    }
    const share = Math.floor((this.windowOf(model) * GUARD_CHARS_PER_TOKEN) / HANDOVER_SHARE);
    answer.stepsSummary = { text: handOver(answer, upTo, share), rounds: upTo };
    return true;
  }

  /** Lot M4 (D-140): a call of `finish_requirement` in a requirement's step. */
  private finishRequirement(argumentsText: string): ToolOutcome {
    const focus = this.focus;
    if (focus?.requirement === undefined) {
      return {
        status: "failed",
        result: NO_FOCUS_RESULT,
        note: TOOL_NOTES.reason("unknown_tool"),
        reason: "unknown_tool",
      };
    }
    const read = readFinish(argumentsText, focus.requirement);
    if (!read.ok) {
      return {
        status: "failed",
        result: read.result,
        note: TOOL_NOTES.reason("invalid_arguments"),
        reason: "invalid_arguments",
      };
    }
    focus.finished = read.finish;
    return {
      status: "done",
      result: read.result,
      note: REQUIREMENT_STATE_WORDS[read.finish.state],
    };
  }

  /** The newest state of a mission of the open conversation (another may have been saved since). */
  private missionNow(conversation: Conversation, mission: Mission): Mission {
    return this.missionsOf(conversation).find((each) => each.id === mission.id) ?? mission;
  }

  /** The step of the mission's answer, and its instruction in the system message. */
  private setStep(id: string, step: MissionStep): void {
    this.missionStep = step.kind === "work" ? undefined : { id, step, text: stepText(step) };
  }

  /** Why the engine runs no command by itself in this message (`undefined`: it may). */
  private unattended(mode: Mode): UnattendedRefusal | undefined {
    const workspace = this.host.workspace;
    return unattendedRefusal(
      mode,
      workspace?.availability() ?? "no_folder",
      workspace?.commands?.available() === true,
    );
  }

  /** The time of a new evidence: the clock, always later than the evidence before. */
  private nextEvidenceAt(): number {
    this.evidenceClock = Math.max(this.host.clock(), this.evidenceClock + 1);
    return this.evidenceClock;
  }

  /** The files the open mission's work changed so far. */
  private changedFiles(id: string): ChangedFile[] {
    return this.missionChanged?.id === id ? this.missionChanged.files : [];
  }

  /** A change applied during a mission's answer, noted with the step it came in. */
  private noteMissionChange(path: string, created: boolean): void {
    if (this.missionChanged === undefined || path === "") {
      return;
    }
    // Lot M4 (D-140): every change counts, for the requirement's step and for its checks.
    this.missionEdits += 1;
    this.focus?.changed.push(path);
    const step =
      this.missionStep?.id === this.missionChanged.id ? this.missionStep.step.kind : "work";
    // Lot M4b (D-142): the requirement whose own step made the change, for its proof.
    const requirement =
      this.focus?.id === this.missionChanged.id ? this.focus.requirement : undefined;
    const files = this.missionChanged.files;
    const known = files.find(
      (file) => samePath(file.path, path) && file.step === step && file.requirement === requirement,
    );
    if (known === undefined) {
      files.push({ path, created, step, ...(requirement === undefined ? {} : { requirement }) });
    }
  }

  /** Whether the step of the mission's answer refuses a change of `path`. */
  private stepRefused(path: string): StepRefusal | undefined {
    const open = this.missionStep;
    if (open === undefined || this.missionChanged?.id !== open.id) {
      return undefined;
    }
    const refusal = stepRefusal(open.step, path);
    // Lot M4 (D-140, found by M3's measure): a test written first may be wrong (another test
    // runner, a wrong expectation), and a model that cannot correct it gives the work up. The first
    // change is refused; asked again, it is applied, and those tests no longer prove anything.
    if (refusal === "tests_locked" && open.step.kind === "implementation") {
      const key = `${open.id}\n${plainPath(path)}`;
      if (!this.lockedTried.has(key)) {
        this.lockedTried.add(key);
        return refusal;
      }
      const step = open.step;
      open.step = { ...step, testFiles: step.testFiles.filter((file) => !samePath(file, path)) };
      if (this.released?.id !== open.id) {
        this.released = { id: open.id, requirements: new Set() };
      }
      step.requirements.forEach((id) => this.released?.requirements.add(id));
      return undefined;
    }
    return refusal;
  }

  /** The mission with the proof of "fails before" dropped where its tests were changed after. */
  private withReleased(mission: Mission): Mission {
    const released = this.released;
    if (released === undefined || released.id !== mission.id) {
      return mission;
    }
    this.released = undefined;
    return withoutTestFirst(mission, [...released.requirements]);
  }

  /**
   * Lot R3 (D-148): the project's test command as the mission's checks read it, for the facts of a
   * rejected command; `undefined` when none is known or the files cannot be read.
   */
  private async testCommand(): Promise<string | undefined> {
    try {
      return profileCommand(readProfile(await this.projectFacts()), "tests")?.command;
    } catch {
      return undefined;
    }
  }

  /**
   * What the project's profile is read from, at the first folder's root: the profile files, the
   * lock files, and where Python test files are. What cannot be read is absent.
   */
  private async projectFacts(): Promise<ProjectFacts> {
    const workspace = this.host.workspace;
    const root = workspace?.roots()[0];
    const python = (this.host.platform ?? process.platform) === "win32" ? "python" : "python3";
    const files = new Map<string, string>();
    const marks = new Set<string>();
    if (workspace === undefined || root === undefined || workspace.availability() !== "on") {
      return { files, marks, python };
    }
    for (const name of PROFILE_FILES) {
      try {
        const target = await resolvePath(workspace.fs, [root], name);
        files.set(name, (await readWorkspaceText(workspace.fs, target.absolute)).text);
      } catch {
        // Absent or unreadable: no command from it.
      }
    }
    for (const name of PROFILE_MARKS) {
      try {
        const target = await resolvePath(workspace.fs, [root], name);
        await workspace.fs.stat(target.absolute);
        marks.add(name);
      } catch {
        // Absent.
      }
    }
    const pythonTest = (name: string): boolean => /^test_.+\.py$|_test\.py$/.test(name);
    let pythonTests: ProjectFacts["pythonTests"];
    for (const folder of ["tests", "test"] as const) {
      try {
        const target = await resolvePath(workspace.fs, [root], folder);
        const entries = await workspace.fs.readDir(target.absolute);
        if (entries.some((entry) => entry.kind === "file" && pythonTest(entry.name))) {
          pythonTests = folder;
          break;
        }
      } catch {
        // Absent.
      }
    }
    if (pythonTests === undefined) {
      try {
        const entries = await workspace.fs.readDir(root);
        if (entries.some((entry) => entry.kind === "file" && pythonTest(entry.name))) {
          pythonTests = "root";
        }
      } catch {
        // Unreadable.
      }
    }
    return { files, marks, python, ...(pythonTests === undefined ? {} : { pythonTests }) };
  }

  /**
   * One check of the profile, run without a click: in the first folder, through the window's
   * terminal, after the other commands of the window, bounded by `commandLimitMs`. It never runs
   * when its definition changed since the mission's start, or when the command rules of a listed
   * command in Auto would ask or refuse it; then it is `not_run` with its reason.
   */
  private async runCheck(command: string, start: Profile, signal: AbortSignal): Promise<CheckRun> {
    const workspace = this.host.workspace;
    const runner = workspace?.commands;
    const roots = workspace?.roots() ?? [];
    const folder = roots[0];
    const notRun = (reason: keyof typeof NOT_RUN_REASONS): CheckRun => ({
      command,
      end: { kind: "not_run", reason },
      output: "",
      at: this.nextEvidenceAt(),
    });
    if (workspace === undefined || runner === undefined || folder === undefined) {
      return notRun("no_terminal");
    }
    if (!runner.available()) {
      return notRun("no_terminal");
    }
    if (workspace.availability() !== "on") {
      return notRun("untrusted");
    }
    const source = start.commands.find((each) => each.command === command)?.source;
    if (
      (source !== undefined && this.definitionsTouched.has(source)) ||
      definitionChanged(start, readProfile(await this.projectFacts()), command)
    ) {
      return notRun("definition_changed");
    }
    const windowsShell = runner.windowsShell?.();
    const judged = judgeCommand(command, {
      mode: "auto",
      allowList: [command],
      roots,
      posixShell: runner.posixShell(),
      ...(windowsShell === undefined ? {} : { windowsShell }),
    });
    if (judged.verdict !== "allowed") {
      return notRun("refused");
    }
    const release = await this.commandTurns.take(signal);
    if (release === undefined) {
      return {
        command,
        end: { kind: "stopped", ended: true },
        output: "",
        at: this.nextEvidenceAt(),
      };
    }
    this.checking = command;
    this.phase = "tool";
    this.postState();
    try {
      const keeper = new OutputKeeper();
      let running: RunningCommand | undefined;
      try {
        running = await runner.start(command, folder, (piece) => keeper.add(piece), signal);
      } catch {
        running = undefined;
      }
      if (running === undefined) {
        return signal.aborted
          ? {
              command,
              end: { kind: "stopped", ended: true },
              output: "",
              at: this.nextEvidenceAt(),
            }
          : notRun("no_terminal");
      }
      const said = await this.followHook(running, signal, this.commandLimitMs);
      const end = windowsShell === "powershell" ? powershellEnd(said, command, keeper) : said;
      const parts = keeper.parts();
      return {
        command,
        end,
        output: cleanOutput(parts.end === "" ? parts.start : parts.end),
        at: this.nextEvidenceAt(),
      };
    } finally {
      this.checking = undefined;
      release();
    }
  }

  /** `call=verify`: one check's kind and outcome, never its command or its output. */
  private logVerify(evidence: Evidence, before: boolean, durationMs = 0): void {
    this.host.log({
      call: "verify",
      durationMs,
      kind: evidence.kind,
      outcome: evidence.outcome,
      ...(evidence.exit === undefined ? {} : { exit: evidence.exit }),
      ...(before ? { before: 1 } : {}),
    });
  }

  /**
   * The mission's checks once its work ended: every planned command once (not run, with the reason,
   * when the guard says so), the files and the editor's problems, the changed tests and the files
   * changed outside the mission; then the verdicts (`verified` only here).
   */
  private async checkMission(
    conversation: Conversation,
    signal: AbortSignal,
    profile: Profile,
    refusal: UnattendedRefusal | undefined,
  ): Promise<void> {
    const open = this.runningMission(conversation);
    if (open === undefined) {
      return;
    }
    const changed = this.changedFiles(open.id);
    // What was shown before this work no longer holds for the files it changed.
    let mission = this.withReleased(changed.length > 0 ? afterLaterEdits(open) : open);
    const testsChanged = testsChangedOf(changed);
    for (const command of plannedCommands(mission)) {
      if (signal.aborted) {
        break;
      }
      const started = this.host.clock();
      const ran: CheckRun =
        refusal === undefined
          ? await this.runCheck(command, profile, signal)
          : {
              command,
              end: { kind: "not_run", reason: refusal },
              output: "",
              at: this.nextEvidenceAt(),
            };
      const targets = plannedFor(mission, command);
      for (const target of targets) {
        const evidence = runEvidence(target.kind, ran, target.check, { testsChanged });
        mission = withEvidence(mission, [target.id], evidence);
      }
      const first = targets[0];
      const shown = runEvidence(first?.kind ?? "command", ran, first?.check ?? "tests");
      this.logVerify(shown, false, this.host.clock() - started);
    }
    if (signal.aborted) {
      this.putMission(conversation, mission);
      return;
    }
    // No test command: a requirement of code cannot be checked by running it.
    if (profileCommand(profile, "tests") === undefined) {
      const at = this.nextEvidenceAt();
      for (const requirement of mission.requirements) {
        const docsOnly = requirement.files.length > 0 && requirement.files.every(isDocPath);
        if (requirement.state !== "deferred" && !docsOnly) {
          mission = withEvidence(mission, [requirement.id], noRunEvidence("no_test_command", at));
        }
      }
    }
    // The files and the editor's problems.
    const workspace = this.host.workspace;
    const filePaths = mission.requirements.flatMap((requirement) =>
      requirement.verification.flatMap((kind) => (kind.kind === "file_exists" ? [kind.path] : [])),
    );
    const exists =
      workspace === undefined ? new Map<string, boolean>() : await filesExist(workspace, filePaths);
    for (const requirement of mission.requirements) {
      if (requirement.state === "deferred") {
        continue;
      }
      for (const kind of requirement.verification) {
        const at = this.nextEvidenceAt();
        const errors =
          kind.kind === "problems_clean" ? await this.errorsIn(kind.paths, signal) : undefined;
        const evidence = fileEvidence(
          kind,
          {
            exists: kind.kind === "file_exists" ? exists.get(kind.path) : undefined,
            changed:
              kind.kind === "file_changed" &&
              changed.some((file) => samePath(file.path, kind.path)),
            errors,
          },
          at,
        );
        if (evidence !== undefined) {
          mission = withEvidence(mission, [requirement.id], evidence);
          this.logVerify(evidence, false);
        }
      }
    }
    const outside = outsideOf(mission, changed);
    if (outside.length > 0) {
      mission = { ...mission, outside };
    } else if (mission.outside !== undefined) {
      mission = { ...mission };
      delete mission.outside;
    }
    // Lot M4c (D-143): verified only when the model's profile allows the word.
    this.putMission(
      conversation,
      withVerdicts(mission, changed, this.switchesOf(mission).verified),
    );
  }

  /**
   * The errors the editor reports in these files, after a short wait for its report; `undefined`
   * when it cannot be told (no problems, a file it has not checked, a path outside the folders).
   */
  private async errorsIn(
    paths: readonly string[],
    signal: AbortSignal,
  ): Promise<number | undefined> {
    const workspace = this.host.workspace;
    const problems = workspace?.problems;
    if (workspace === undefined || problems === undefined) {
      return undefined;
    }
    let errors = 0;
    const checked = new Set(problems.checked());
    for (const path of paths) {
      let absolute: string;
      try {
        absolute = (await resolvePath(workspace.fs, workspace.roots(), path)).absolute;
      } catch {
        return undefined;
      }
      if (!checked.has(absolute)) {
        return undefined;
      }
      await problems.nextReport(absolute, PROBLEMS_SETTLE_MS, PROBLEMS_WAIT_MS, signal);
      errors += problems.ofFile(absolute).filter((problem) => problem.severity === "error").length;
    }
    return errors;
  }

  /** The ledger's document key: one per mission. */
  private ledgerKey(mission: Mission): string {
    return ledgerKey(mission.id);
  }

  /** What the user left in the mission's document, taken into the ledger (and kept as decisions). */
  private takeLedgerEdit(conversation: Conversation, mission: Mission): Mission {
    const edit = this.host.workspace?.plans?.read(this.ledgerKey(mission));
    if (edit === undefined) {
      return mission;
    }
    const original = ledgerDocument(mission, LEDGER_DOCUMENT);
    if (edit.text === original && edit.comments.length === 0) {
      return mission;
    }
    const changed = readLedgerEdit(mission, edit.text, edit.comments, this.host.clock());
    this.putMission(conversation, changed);
    return changed;
  }

  /** A click on the mission card, while nothing runs; a click on an older card changes nothing. */
  private async missionClick(
    message: Extract<
      WebviewMessage,
      { type: "missionApprove" | "missionEdit" | "missionDefer" | "missionShow" | "missionCover" }
    >,
  ): Promise<void> {
    const conversation = this.current;
    const mission = this.newestMission(conversation);
    if (mission === undefined || mission.turn !== message.turn) {
      this.postState();
      return;
    }
    if (message.type === "missionShow") {
      // The details of one requirement at a time; the same click hides them.
      this.missionShown =
        this.missionShown === message.requirement ? undefined : message.requirement;
      this.postState();
      return;
    }
    if (this.busy || this.acting) {
      this.postState();
      return;
    }
    const now = this.host.clock();
    if (message.type === "missionApprove") {
      if (mission.state !== "proposed" || this.planMission() !== undefined) {
        this.postState();
        return;
      }
      const taken = this.takeLedgerEdit(conversation, mission);
      await this.host.workspace?.plans?.close(this.ledgerKey(taken)).catch(() => undefined);
      this.startsMission = taken.turn;
      await this.sendMessage(MISSION_START_TEXT);
      this.startsMission = undefined;
      return;
    }
    if (message.type === "missionEdit") {
      const plans = this.host.workspace?.plans;
      if (mission.state !== "proposed" || plans === undefined) {
        this.postState();
        return;
      }
      const key = this.ledgerKey(mission);
      const text = plans.read(key)?.text ?? ledgerDocument(mission, LEDGER_DOCUMENT);
      await plans
        .show(key, text, () => {
          if (conversation === this.current) {
            this.postState();
          }
        })
        .catch(() => undefined);
      this.postState();
      return;
    }
    const change =
      message.type === "missionDefer"
        ? deferRequirement(mission, message.requirement, now, MISSION_PANEL.missionDeferredNote)
        : coverSentence(mission, message.sentence, now);
    if (change.ok) {
      this.putMission(conversation, change.mission);
    }
    this.postState();
  }

  /**
   * The card of the open conversation's newest mission, under the newest answer that worked on it
   * (or listed it); every text the panel's own.
   */
  private missionView(): ViewMission | undefined {
    const conversation = this.current;
    const mission = this.newestMission(conversation);
    if (mission === undefined) {
      return undefined;
    }
    let under = -1;
    conversation.turns.forEach((turn, index) => {
      if (turn.role === "assistant" && turn.mission === mission.turn) {
        under = index;
      }
    });
    if (under < 0) {
      return undefined;
    }
    const idle = !this.busy && !this.acting;
    const plan = this.planMission() !== undefined;
    const waiting = mission.state === "proposed";
    const count = (state: string): number =>
      mission.requirements.filter((requirement) => requirement.state === state).length;
    const note = waiting
      ? plan
        ? MISSION_PANEL.missionWaitingPlan
        : MISSION_PANEL.missionWaiting
      : mission.state === "running"
        ? MISSION_PANEL.missionRunning
        : mission.state === "stopped"
          ? MISSION_PANEL.missionStopped
          : // Lot M4c (D-143): a model whose profile keeps verified from it.
            this.switchesOf(mission).verified
            ? MISSION_PANEL.missionDone
            : PROFILE_PANEL.missionDoneCareful;
    const open = mission.state !== "done" && mission.state !== "stopped";
    const careful = !this.switchesOf(mission).verified;
    const view: ViewMission = {
      turn: under,
      request: mission.turn,
      state: mission.state,
      line: describeMission({
        requirements: mission.requirements.length,
        implemented: count("implemented"),
        verified: count("verified"),
        deferred: count("deferred"),
        blocked: count("blocked"),
      }),
      note: mission.fallback === true ? `${MISSION_PANEL.missionFallback} ${note}` : note,
      requirements: mission.requirements.map((requirement) => ({
        id: requirement.id,
        text: requirement.text,
        state: requirement.state,
        stateText: REQUIREMENT_STATE_WORDS[requirement.state],
        ...(requirement.priority === "should" ? { optional: true as const } : {}),
        ...(requirement.dependsOn.length > 0 ? { after: [...requirement.dependsOn] } : {}),
        ...(requirement.note === undefined ? {} : { note: requirement.note }),
        ...(idle && open && requirement.state !== "deferred" && requirement.state !== "verified"
          ? { defer: true as const }
          : {}),
        // Lot M3 (D-139): one check always in sight (Details keeps them all).
        ...(() => {
          // Lot M4b (D-142): done with every check passed, no proof of its own: the passed run
          // is shown, and the line says why it is not verified.
          const unproven = unprovenOf(requirement);
          const shown = shownEvidence(
            requirement.evidence,
            requirement.state === "verified" || unproven !== undefined,
          );
          // Lot M4c (D-143): a model whose profile keeps verified from it says so instead.
          const why =
            unproven === "suite_only"
              ? `. ${careful ? PROFILE_PANEL.notForThisModel : VERIFY_PANEL.suiteOnly}`
              : unproven === "docs_only"
                ? `. ${VERIFY_PANEL.docsOnly}`
                : "";
          return shown === undefined
            ? {}
            : { check: `${VERIFY_PANEL.lastCheck} ${evidenceLine(shown)}${why}` };
        })(),
        // Lot M4 (D-140): a step that changed only another requirement's files.
        ...(requirement.offTopic === undefined || requirement.offTopic.length === 0
          ? {}
          : {
              offTopic: ORCHESTRATOR_PANEL.offTopic.replace(
                "{ids}",
                requirement.offTopic.join(", "),
              ),
            }),
        ...(this.missionShown === requirement.id
          ? {
              shown: {
                doneWhen: [...requirement.acceptance],
                files: [...requirement.files],
                checks: requirement.evidence.map(evidenceLine),
              },
            }
          : {}),
      })),
    };
    if (idle && waiting && !plan) {
      view.start = true;
      if (this.host.workspace?.plans !== undefined) {
        view.edit = true;
      }
    }
    const uncovered = uncoveredSentences(mission);
    if (uncovered.length > 0) {
      view.uncovered = uncovered.map((index) => ({
        index,
        text: mission.sentences[index] ?? "",
        ...(idle && open ? { cover: true as const } : {}),
      }));
    }
    // Lot M3 (D-139): what the engine says of the whole mission.
    const facts = missionFacts(mission);
    const lines: string[] = [];
    if (facts.noTestCommand) {
      lines.push(VERIFY_PANEL.noTestCommand);
    }
    if (facts.baseline !== undefined) {
      lines.push(`${VERIFY_PANEL.baseline} ${evidenceLine(facts.baseline)}`);
    }
    if (facts.regression.kind === "regression" && facts.baseline?.command !== undefined) {
      lines.push(`${VERIFY_PANEL.regression} ${facts.baseline.command}`);
    } else if (facts.regression.kind === "already_failed") {
      lines.push(
        facts.regression.more
          ? `${VERIFY_PANEL.alreadyFailed} ${VERIFY_PANEL.moreFailures}`
          : VERIFY_PANEL.alreadyFailed,
      );
    }
    if (facts.outside.length > 0) {
      lines.push(`${VERIFY_PANEL.outside} ${facts.outside.join(", ")}`);
    }
    if (lines.length > 0) {
      view.facts = lines;
    }
    // Lot M4 (D-140): the completion gate's verdict, once the orchestrated work ended.
    if (mission.gate !== undefined) {
      view.gate = describeGate(mission.gate);
    }
    return view;
  }

  /** Lot P9a (D-128): the folders of a window of several, after the prompt; empty for one. */
  private foldersPart(): string {
    const said = foldersPrompt(this.host.workspace?.roots() ?? []);
    return said === "" ? "" : ` ${said}`;
  }

  /**
   * Lot P7a (D-084) and P7b: what the system prompt adds about the web and the copied repositories;
   * empty while the user wrote no web address and opened no repository.
   */
  private webPart(conversation: Conversation, repositoriesTool: boolean, webTool = false): string {
    const parts: string[] = [];
    if (userTexts(conversation).some((text) => webAddresses(text).length > 0)) {
      // Lot P7d: with the reading of pages, the sentence says to read it, not that it cannot be.
      parts.push(
        webTool
          ? `${WEB_PROMPT_READ}${repositoriesTool ? ` ${REPOSITORY_SENTENCE}` : ""}`
          : repositoriesTool
            ? WEB_PROMPT_REPOSITORY
            : WEB_PROMPT,
      );
    }
    const opened = this.host.workspace?.repositories === undefined ? [] : openedIn(conversation);
    if (opened.length > 0) {
      parts.push(openedPrompt(opened));
    }
    return parts.map((part) => ` ${part}`).join("");
  }

  /** Shows the card with its question and waits for Run, Reject or the answer's Stop. */
  private askCommand(
    card: CommandCard,
    signal: AbortSignal,
  ): Promise<"run" | "rejected" | "stopped"> {
    return new Promise((resolve) => {
      const asked = this.host.clock();
      const settle = (answer: "run" | "rejected" | "stopped"): void => {
        if (card.decide === undefined) {
          return;
        }
        delete card.decide;
        signal.removeEventListener("abort", onAbort);
        this.waited += Math.max(0, this.host.clock() - asked);
        this.phase = "tool";
        // From here on this card takes no other answer.
        card.state = "turn";
        resolve(answer);
      };
      const onAbort = (): void => settle("stopped");
      card.state = "asking";
      card.decide = (run) => settle(run ? "run" : "rejected");
      signal.addEventListener("abort", onAbort);
      this.card = card;
      this.phase = "approval";
      this.showBadge(true);
      this.host.readAloud?.({ alert: "command_waiting" });
      this.postState();
    });
  }

  /**
   * Lot P8f (D-100): shows a question's card and waits for its answer: a choice, words of the
   * user's own, Skip, or the answer's Stop. No time limit. One question at a time, and at most
   * `MAX_QUESTIONS` asked in one answer; past that the model is told to decide.
   */
  private askUser(
    callId: string,
    question: Question,
    answer: AssistantTurn | undefined,
    current: readonly ToolStep[],
    signal: AbortSignal,
  ): Promise<ToolOutcome> {
    const refused = (result: string): ToolOutcome => ({
      status: "failed",
      result,
      note: TOOL_NOTES.questionRefused,
      reason: "too_many_calls",
    });
    // A second question of the same step was written before the first was answered.
    const self = current.findIndex((step) => step.id === callId && step.status === undefined);
    if (current.slice(0, Math.max(0, self)).some((step) => step.name === ASK_USER)) {
      return Promise.resolve(refused(ONE_AT_A_TIME_RESULT));
    }
    const asked = (answer?.steps ?? [])
      .flatMap((round) => round.calls)
      .filter((step) => step.name === ASK_USER && step.answer !== undefined).length;
    if (asked >= MAX_QUESTIONS) {
      return Promise.resolve(refused(TOO_MANY_QUESTIONS_RESULT));
    }
    if (signal.aborted) {
      return Promise.resolve({
        status: "stopped",
        result: STOPPED_RESULT,
        note: TOOL_NOTES.stopped,
      });
    }
    lastAsk += 1;
    const card: QuestionCard = { callId, ask: lastAsk, question };
    return new Promise((resolve) => {
      const since = this.host.clock();
      const settle = (given: QuestionAnswer | "stopped"): void => {
        if (card.decide === undefined) {
          return;
        }
        delete card.decide;
        signal.removeEventListener("abort", onAbort);
        this.waited += Math.max(0, this.host.clock() - since);
        if (this.question === card) {
          this.question = undefined;
        }
        this.phase = "tool";
        resolve(
          given === "stopped"
            ? { status: "stopped", result: STOPPED_RESULT, note: TOOL_NOTES.stopped }
            : {
                status: "done",
                result: answerResult(question, given),
                note:
                  given.kind === "skipped"
                    ? TOOL_NOTES.questionSkipped
                    : TOOL_NOTES.questionAnswered,
                answer: given,
              },
        );
      };
      const onAbort = (): void => settle("stopped");
      card.decide = settle;
      signal.addEventListener("abort", onAbort);
      this.question = card;
      this.phase = "approval";
      this.showBadge(true);
      this.host.readAloud?.({ alert: "question_waiting" });
      this.postState();
    });
  }

  /**
   * Lot P8f: an answer to the open question, from its card or from the message box (what is typed
   * there while a question waits answers it). Anything that names another card does nothing.
   */
  private answerQuestion(
    ask: number,
    click: { choice?: number; text?: string; skip?: true },
  ): void {
    const card = this.question;
    if (card === undefined || card.ask !== ask) {
      return;
    }
    const given = answerOf(card.question, click);
    if (given !== undefined) {
      card.decide?.(given);
    }
  }

  /** Waits until no other command of the window runs; `undefined`: stopped meanwhile. */
  private async takeCommandTurn(
    card: CommandCard,
    signal: AbortSignal,
  ): Promise<(() => void) | undefined> {
    card.state = "turn";
    this.card = card;
    const asked = this.host.clock();
    if (this.commandTurns.busy) {
      this.postState();
    }
    const release = await this.commandTurns.take(signal);
    this.waited += Math.max(0, this.host.clock() - asked);
    return release;
  }

  /** Runs the card's command and follows it to its end. */
  private async runOnCard(
    card: CommandCard,
    step: ToolStep | undefined,
    runner: CommandRunner,
    conversation: Conversation,
    maxChars: number,
    signal: AbortSignal,
  ): Promise<ToolOutcome> {
    // Lot P7g: the same bounded keeper follows the command into the background.
    const keeper = new OutputKeeper();
    card.keeper = keeper;
    card.state = "running";
    card.since = this.host.clock();
    this.phase = "tool";
    this.since = card.since;
    // Kept on disk before the start: a window that closes now leaves a command whose end nobody
    // saw, never one that "did not run".
    if (step !== undefined) {
      step.command = "running";
    }
    this.save(conversation);
    await this.saving;
    this.postState();
    let running: RunningCommand | undefined;
    try {
      running = await runner.start(
        card.command,
        card.folder,
        (piece) => {
          keeper.add(piece);
          this.scheduleOutput(card);
        },
        signal,
      );
    } catch {
      running = undefined;
    }
    if (running === undefined) {
      if (step !== undefined) {
        delete step.command;
      }
      return signal.aborted
        ? { status: "stopped", result: STOPPED_RESULT, note: TOOL_NOTES.stopped }
        : noTerminal();
    }
    let said = await this.followCommand(card, running, signal);
    while (said === "background") {
      const gone = this.toBackground(card, running, conversation, keeper);
      if (gone !== undefined) {
        if (step !== undefined) {
          step.background = gone.number;
        }
        return {
          status: "done",
          result: backgroundResult(gone, maxChars),
          note: describeBackgrounded(gone.number),
          command: "background",
        };
      }
      // Another tab filled the background meanwhile: the command stays here.
      card.background = "may";
      said = await this.followCommand(card, running, signal);
    }
    const end =
      runner.windowsShell?.() === "powershell" ? powershellEnd(said, card.command, keeper) : said;
    const state = stateOfEnd(end);
    return {
      status:
        state === "failed"
          ? "failed"
          : state === "stopped" || state === "still_running"
            ? "stopped"
            : "done",
      result: commandResult(end, keeper, maxChars, this.stoppedNotPass),
      note: describeCommandEnd(end),
      command: state,
    };
  }

  /** The end of a running command: its own, or the one the user's Stop brings. */
  private followCommand(
    card: CommandCard,
    running: RunningCommand,
    signal: AbortSignal,
  ): Promise<CommandEnd | "background"> {
    return new Promise((resolve) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      let stopping = false;
      let done = false;
      const finish = (end: CommandEnd | "background"): void => {
        if (done) {
          return;
        }
        done = true;
        clearTimeout(timer);
        clearTimeout(this.backgroundTimer);
        this.backgroundTimer = undefined;
        signal.removeEventListener("abort", stop);
        delete card.stop;
        delete card.wait;
        delete card.toBackground;
        resolve(end);
      };
      const stop = (): void => {
        if (stopping) {
          return;
        }
        stopping = true;
        clearTimeout(timer);
        const late = card.state === "long";
        card.state = "stopping";
        this.phase = "tool";
        this.postState();
        void running
          .stop()
          .catch(() => false)
          .then((ended) => finish({ kind: late ? "timeout" : "stopped", ended }));
      };
      const arm = (): void => {
        timer = setTimeout(() => {
          card.state = "long";
          this.phase = "approval";
          this.showBadge(true);
          this.postState();
        }, this.commandLimitMs);
      };
      card.stop = stop;
      card.wait = () => {
        card.state = "running";
        this.phase = "tool";
        arm();
        this.postState();
      };
      // Lot P7g (D-091): the background, asked by the model, or offered after five seconds.
      if (running.background !== undefined && card.background !== undefined) {
        card.toBackground = () => {
          if (!stopping && !this.background.full) {
            finish("background");
          }
        };
        if (card.background === "asked") {
          card.toBackground();
          if (done) {
            return;
          }
        }
        if (card.background === "may") {
          clearTimeout(this.backgroundTimer);
          this.backgroundTimer = setTimeout(() => {
            this.backgroundTimer = undefined;
            if (!done && card.background === "may") {
              card.background = "offered";
              this.postState();
            }
          }, this.backgroundAfterMs);
        }
      }
      signal.addEventListener("abort", stop);
      arm();
      void running.ended.then((end) => {
        if (!stopping) {
          finish(end);
        }
      });
      if (signal.aborted) {
        stop();
      }
    });
  }

  /** A click on a card: it acts only on the card it was made on, in a state that expects it. */
  private async commandClick(click: CommandClick, ask: number): Promise<void> {
    const card = this.card;
    if (card === undefined || card.ask !== ask) {
      return;
    }
    switch (click) {
      case "commandRun":
      case "commandReject":
        if (card.state === "asking") {
          card.decide?.(click === "commandRun");
        }
        return;
      case "commandList": {
        // Lot P7j: on a program's card, the button allows the tool for the conversation and runs it.
        if (card.program !== undefined) {
          if (card.state === "asking") {
            const allowed = this.toolsAllowed.get(card.program.conversation) ?? new Set<string>();
            allowed.add(card.program.name);
            this.toolsAllowed.set(card.program.conversation, allowed);
            card.decide?.(true);
          }
          return;
        }
        if (card.state !== "asking" || this.listOffer(card) !== "offered") {
          return;
        }
        const digest = await this.definitionDigest(card.command, card.folder);
        this.host.saveCommandList?.(
          withListed(this.listed(), {
            command: card.command,
            ...(digest === undefined ? {} : { digest }),
          }),
        );
        card.list = "listed";
        this.postState();
        return;
      }
      case "commandStop":
        if (card.state === "running" || card.state === "long") {
          card.stop?.();
        }
        return;
      case "commandWait":
        if (card.state === "long") {
          card.wait?.();
        }
        return;
      case "commandBackground":
        if ((card.state === "running" || card.state === "long") && card.background === "offered") {
          card.toBackground?.();
        }
    }
  }

  /**
   * Lot P7g (D-091): the running command leaves the window's turn for the background, in its own
   * terminal; `undefined` when three already run there.
   */
  private toBackground(
    card: CommandCard,
    running: RunningCommand,
    conversation: Conversation,
    keeper: OutputKeeper,
  ): BackgroundEntry | undefined {
    if (running.background === undefined || this.background.full) {
      return undefined;
    }
    const handle = running.background();
    // Stopped by the user (Stop on its row, its conversation deleted): its end is "stopped", whatever
    // exit code the program gave to Ctrl+C (found in the human test, 17 December 2026: npm gives 1).
    let stopping = false;
    let stoppedBy: (end: CommandEnd) => void = () => undefined;
    const byUser = new Promise<CommandEnd>((resolve) => {
      stoppedBy = resolve;
    });
    const ended = Promise.race([
      running.ended.then((end): CommandEnd => (stopping ? { kind: "stopped", ended: true } : end)),
      byUser,
    ]);
    return this.background.add(
      {
        command: card.command,
        conversation: conversation.id,
        callId: card.callId,
        since: card.since ?? this.host.clock(),
        keeper,
        stop: async () => {
          stopping = true;
          const said = await running.stop().catch(() => false);
          stoppedBy({ kind: "stopped", ended: said });
          return said;
        },
        show: () => handle.show(),
      },
      ended,
    );
  }

  /** Lot P7g: `command_output` for this conversation's command with that number. */
  private commandOutput(conversation: Conversation, number: number, maxChars: number): ToolOutcome {
    const entry = this.background.find(number);
    if (entry === undefined || entry.conversation !== conversation.id) {
      return {
        status: "failed",
        result: NO_SUCH_BACKGROUND_RESULT,
        note: BACKGROUND_PANEL_NOTES.unknown,
        reason: "invalid_arguments",
      };
    }
    return {
      status: "done",
      result: commandOutputResult(entry, maxChars),
      note:
        entry.end === undefined ? BACKGROUND_PANEL_NOTES.running : describeCommandEnd(entry.end),
    };
  }

  /**
   * Lot P7g (D-091): the ends of this conversation's commands in the background, written under its
   * last answer once it is not working (the next message carries them to the model; nothing is sent
   * by itself).
   */
  private deliverEnds(): void {
    const conversation = this.current;
    const last = conversation.turns[conversation.turns.length - 1];
    if (this.busy || this.acting || last?.role !== "assistant" || last.state === "pending") {
      return;
    }
    const ends = this.background.takeEnds(conversation.id);
    if (ends.length > 0 && addBackgroundEnds(conversation, ends)) {
      this.save(conversation);
    }
  }

  /** Lot P7g: the line above the message box: the window's commands that run in the background. */
  private backgroundView(): ViewBackground[] | undefined {
    const running = this.background.running;
    return running.length === 0
      ? undefined
      : running.map((entry) => ({
          number: entry.number,
          text: entry.command,
          since: entry.since,
          ...(entry.conversation === this.current.id ? {} : { other: true as const }),
        }));
  }

  /** Lot P7g: a click on a row of that line. */
  private async backgroundClick(click: BackgroundClick, number: number): Promise<void> {
    const entry = this.background.find(number);
    if (entry === undefined || entry.end !== undefined) {
      return;
    }
    if (click === "backgroundShow") {
      entry.show();
      return;
    }
    await entry.stop().catch(() => false);
  }

  /** The running command's output for its card alone, a few times a second at most. */
  private scheduleOutput(card: CommandCard): void {
    this.outputTimer ??= setTimeout(() => {
      this.outputTimer = undefined;
      if (this.card === card) {
        this.host.post({ type: "commandOutput", ask: card.ask, output: liveOutput(card) });
      }
    }, OUTPUT_UPDATE_MS);
  }

  /** What an asking card says of the list: listed, then the list emptied, it can be added again. */
  private listOffer(card: CommandCard): CommandCard["list"] {
    return card.list === "listed" && !this.inList(card.command) ? "offered" : card.list;
  }

  /** Whether a command is on the list, to the character in a shell of Windows (Lot P6a). */
  private inList(command: string): boolean {
    const exact = this.host.workspace?.commands?.windowsShell?.() !== undefined;
    return listedAs(command, this.listed(), exact) !== undefined;
  }

  /** The open card as the panel draws it. */
  private cardView(): ViewContext["command"] {
    const card = this.card;
    if (card === undefined) {
      return undefined;
    }
    const list = this.listOffer(card);
    const inList = this.inList(card.command);
    const odd = oddCharacters(card.command);
    const view: ViewCommand = {
      text: card.command,
      state: card.state,
      ask: card.ask,
      folder: card.folder,
      ...(card.state === "asking" && card.about !== undefined
        ? { reasons: [...card.about], about: true as const }
        : {}),
      ...(card.site === true ? { site: true as const } : {}),
      ...(card.search === true ? { search: true as const } : {}),
      ...(card.program === undefined ? {} : { program: true as const }),
      ...(card.state === "asking" && card.about === undefined
        ? {
            reasons: card.reasons
              // Just put on the list from this card: what it says of the list is no longer true.
              .filter(
                (reason) =>
                  list !== "listed" || (reason !== "not_listed" && reason !== "definition_changed"),
              )
              // The list emptied while the card waits: nothing on it has changed, it is gone.
              .map((reason) => (reason === "definition_changed" && !inList ? "not_listed" : reason))
              .map((reason) => COMMAND_ASK_NOTES[reason]),
          }
        : {}),
      ...(odd.length === 0 ? {} : { odd }),
      ...(card.state === "asking" && list !== undefined ? { list } : {}),
      // Lot P7g: what the card says of the background, and its button while three do not run.
      ...(card.state === "asking" && card.background === "asked"
        ? { background: "asked" as const }
        : {}),
      ...((card.state === "running" || card.state === "long") &&
      card.background === "offered" &&
      card.toBackground !== undefined &&
      !this.background.full
        ? { background: "offered" as const }
        : {}),
      ...(card.since === undefined ? {} : { since: card.since }),
      ...(card.keeper === undefined ? {} : { output: liveOutput(card) }),
    };
    return { callId: card.callId, view };
  }

  /** The digest of a file as the agent just read or wrote it. */
  private async noteFile(conversation: Conversation, absolute: string): Promise<void> {
    const key = `${conversation.id}\n${absolute}`;
    const bytes = await this.host.workspace?.fs.readFile(absolute).catch(() => undefined);
    if (bytes === undefined) {
      this.knownFiles.delete(key);
    } else {
      this.knownFiles.set(key, digestOfBytes(bytes));
    }
  }

  private async load(): Promise<void> {
    try {
      this.history = await this.host.store.list();
    } catch (error) {
      this.storeFailed(error, PANEL.loadFailed);
      return;
    }
    const newest = this.history[0];
    if (newest !== undefined) {
      await this.open(newest.id, true);
    } else if ((this.host.workspace?.roots().length ?? 0) > 1) {
      // Lot P9a (D-128): VS Code gave this set of folders a storage of its own, so the
      // conversations of a folder opened alone are not here; said until the first message.
      this.notice = PANEL.severalFolders;
    }
  }

  /**
   * The model in force: the one wanted, else the one last picked, else (Lot P4a, D-064 (1)) the
   * start model the menu gives, else the first listed.
   */
  private chooseModel(wanted: string | undefined, start?: string): void {
    const preferred = this.host.preferredModel();
    this.model =
      wanted !== undefined && this.models.includes(wanted)
        ? wanted
        : preferred !== undefined && this.models.includes(preferred)
          ? preferred
          : start !== undefined && this.models.includes(start)
            ? start
            : this.models[0];
  }

  /** Lot P9a (D-128): whether the user picked a model, in this session or saved by the host. */
  private chosen(): boolean {
    return this.picked || this.host.preferredModel() !== undefined;
  }

  /** Lot P4a: whether neither the model in force nor the one last picked is in `order`. */
  private needsStartModel(order: readonly string[]): boolean {
    const preferred = this.host.preferredModel();
    return !(
      (this.model !== undefined && order.includes(this.model)) ||
      (preferred !== undefined && order.includes(preferred))
    );
  }

  /**
   * Lot P4a: the server's default model (`GET /health`), and since Lot P7l (D-119) its memory, read
   * only when a new profile needs a start model; any failure is no fact, never a notice.
   */
  private async serverHealth(options: ClientOptions): Promise<HealthFacts> {
    try {
      return await getHealth(options);
    } catch {
      return {};
    }
  }

  /**
   * Lot P4a: the reasoning levels the Effort row offers for `model` (two or more), or `undefined`.
   */
  private levelsFor(model: string | undefined): string[] | undefined {
    return model === undefined ? undefined : choosableLevels(this.reasoningCards.get(model));
  }

  /** Lot P4a: the level a request of `conversation` names for `model`, when it offers that level. */
  private effortFor(conversation: Conversation, model: string): string | undefined {
    const level = conversation.effort;
    return level !== undefined && (this.levelsFor(model) ?? []).includes(level) ? level : undefined;
  }

  /**
   * Lot P4a: the conversation's level goes back to Auto when its model changes (each model has its
   * own levels); saved at once when the conversation already has messages.
   */
  private modelChanged(before: string | undefined): void {
    if (this.model !== before && this.current.effort !== undefined) {
      delete this.current.effort;
      if (this.current.turns.length > 0) {
        this.save(this.current);
      }
    }
  }

  /** Lot P4a: the user chose a level (`null`: Auto); ignored while an answer runs. */
  private selectEffort(level: string | null): void {
    if (!this.busy && !this.acting) {
      if (level === null) {
        delete this.current.effort;
      } else if ((this.levelsFor(this.model) ?? []).includes(level)) {
        this.current.effort = level;
      }
      if (this.current.turns.length > 0) {
        this.save(this.current);
      }
    }
    this.postState();
  }

  private openNew(): void {
    if (this.busy || this.acting) {
      return;
    }
    this.current = newConversation(
      this.host.newId(this.host.clock()),
      this.host.clock(),
      this.model,
    );
    this.checkpoints = { id: this.current.id, edits: [] };
    this.missions = { id: this.current.id, list: [] };
    this.missionShown = undefined;
    this.files = [];
    this.filesTicket += 1;
    this.pendingNotes = undefined;
    this.notice = undefined;
    this.draft = "";
    // Lot P2f: an empty composer has no references to mark.
    this.marks = [];
    this.marksTicket += 1;
    this.pending = [];
    this.imageData = new Map();
    // Lot P2t, as the reference: the setting, else the last mode picked (Plan never carries over).
    this.mode = this.host.initialMode?.() ?? this.lastPick ?? DEFAULT_MODE;
    this.postState("");
  }

  private async open(id: string, quiet = false): Promise<void> {
    if (this.busy || this.acting) {
      return;
    }
    let loaded: Awaited<ReturnType<ConversationStore["load"]>>;
    try {
      // A save still on its way must land first, or a fresh conversation would look missing.
      await this.saving;
      loaded = await this.host.store.load(id);
    } catch (error) {
      this.storeFailed(error, PANEL.loadFailed);
      return;
    }
    if (loaded === "missing") {
      this.history = this.history.filter((entry) => entry.id !== id);
      this.postState();
      return;
    }
    if (loaded === "unreadable") {
      if (!quiet) {
        this.notice = PANEL.unreadableConversation;
        this.postState();
      }
      return;
    }
    // Lot P5b: a command that ran when the window closed: nobody saw its end.
    for (const turn of loaded.turns) {
      for (const round of turn.role === "assistant" ? (turn.steps ?? []) : []) {
        for (const call of round.calls) {
          if (call.command === "running") {
            call.command = "unknown";
            call.result = INTERRUPTED_COMMAND_RESULT;
            call.status = "stopped";
            call.note = COMMAND_INTERRUPTED_NOTE;
          }
        }
      }
    }
    // A call that a closed window left without a result gets one, before its answer is closed.
    closeOpenCalls(loaded, INTERRUPTED_RESULT, TOOL_NOTES.stopped);
    let changed = closeInterrupted(loaded);
    // Lot P7g (D-091): a command in the background that this window does not know ran when a window
    // closed or reloaded: its terminal went with it, and its end was never seen.
    const unseen: BackgroundEnd[] = backgroundWithoutEnd(loaded)
      .filter((call) => !this.background.knows(loaded.id, call.id))
      .map((call) => ({
        callId: call.id,
        number: call.background ?? 1,
        command: targetOf(call.name, call.arguments),
        end: "closed",
      }));
    if (unseen.length > 0 && addBackgroundEnds(loaded, unseen)) {
      changed = true;
    }
    if (changed) {
      this.save(loaded);
    }
    const images = await this.loadImages(loaded);
    // Lot P2k: its checkpoints, so that Undo and the rewind work after a reload.
    const edits = await this.loadCheckpoints(loaded);
    // Lot M2 (D-138): its missions, so that the card and the work go on after a reload.
    const missions = await this.loadMissions(loaded);
    if (this.busy || this.acting) {
      return;
    }
    this.imageData = images;
    if (loaded.id !== this.current.id) {
      this.pending = [];
      this.pendingNotes = undefined;
      this.missionShown = undefined;
    }
    this.current = loaded;
    this.useCheckpoints(loaded, edits);
    this.missions = { id: loaded.id, list: missions };
    this.notice = undefined;
    // Lot P2t, as the reference resumes a conversation: the setting, else the last pick, else
    // Plan when its last message was in Plan, else Manual.
    this.mode =
      this.host.initialMode?.() ??
      this.lastPick ??
      (this.messageMode(loaded) === "plan" ? "plan" : DEFAULT_MODE);
    if (
      loaded.model !== undefined &&
      this.models.length > 0 &&
      !this.models.includes(loaded.model)
    ) {
      this.notice = PANEL.modelGone;
    } else if (loaded.model !== undefined) {
      this.model = loaded.model;
    }
    // Lot P7g: what ended in the background while the conversation was not open.
    this.deliverEnds();
    this.postState();
  }

  private async remove(id: string): Promise<void> {
    if (this.busy || this.acting) {
      return;
    }
    const entry = this.history.find((candidate) => candidate.id === id);
    if (entry === undefined) {
      return;
    }
    if (!(await this.host.confirmDelete(entry.title === "" ? PANEL.untitled : entry.title))) {
      return;
    }
    try {
      // A save still on its way would write the file again after its deletion.
      await this.saving;
      await this.host.store.remove(id);
    } catch (error) {
      this.storeFailed(error, PANEL.deleteFailed);
      return;
    }
    this.history = this.history.filter((candidate) => candidate.id !== id);
    if (this.current.id === id) {
      this.openNew();
      return;
    }
    this.postState();
  }

  // --- Lot P4d (D-068): the queue, the size check, the whole text given back, the badge ----------

  /**
   * A message typed while an answer runs goes to the open conversation's queue (saved with it). It
   * joins the answer after the tools that run (the reference's rule) or goes when the answer ends.
   * When nothing runs any more (the answer ended meanwhile), it is sent as any message.
   */
  private async enqueue(text: string): Promise<void> {
    if (!this.busy) {
      // Nothing runs (the answer ended as the user pressed Enter): the message goes as a send.
      await this.sendMessage(text);
      return;
    }
    const conversation = this.current;
    const queue = conversation.queued ?? [];
    if (queue.length >= MAX_QUEUED_MESSAGES) {
      this.notice = COMPOSER_PANEL.queueFull;
      this.postState(text);
      return;
    }
    conversation.queued = [...queue, { text, at: this.host.clock() }];
    this.host.log({ call: "queue", durationMs: 0, queued: conversation.queued.length });
    this.save(conversation);
    this.postState();
  }

  /** A queued message removed, or taken back into the composer after the draft (Edit). */
  private takeFromQueue(index: number, edit: boolean): void {
    const conversation = this.current;
    const queue = conversation.queued ?? [];
    const entry = queue[index];
    if (entry === undefined) {
      return;
    }
    const rest = queue.filter((_, place) => place !== index);
    if (rest.length > 0) {
      conversation.queued = rest;
    } else {
      delete conversation.queued;
    }
    this.save(conversation);
    if (edit) {
      this.draft = this.draft.trim() === "" ? entry.text : `${this.draft}\n\n${entry.text}`;
      void this.markDraft(this.draft).catch(() => undefined);
      this.postState(this.draft);
      return;
    }
    this.postState();
  }

  /**
   * **Send now**: while a tool runs and the queued messages may join, they join as soon as it ends
   * (the reference: a message waits for the running tools); otherwise the answer is stopped and the
   * queue goes right after. While nothing runs (after a reload), the queue goes at once.
   */
  private async sendNow(): Promise<void> {
    const queue = this.current.queued ?? [];
    if (queue.length === 0) {
      return;
    }
    if (!this.busy) {
      await this.sendQueued(this.current);
      return;
    }
    if (JOIN_QUEUED && this.phase === "tool" && canJoin(queue)) {
      return;
    }
    this.stop();
  }

  /** The queued messages of `conversation` go as one message, once its answer ended. */
  private async sendQueued(conversation: Conversation): Promise<void> {
    const queue = conversation.queued ?? [];
    if (this.busy || conversation !== this.current || queue.length === 0) {
      return;
    }
    // Lot P4e: a tab that closes keeps its queue saved, unsent (it comes back with the conversation).
    if (this.closing) {
      return;
    }
    // Lot P7c: a command goes as a message of its own, so the queue goes up to the next one.
    const next = queue.findIndex((entry, index) => index > 0 && startsCommand(entry.text));
    const going = next < 0 ? queue : queue.slice(0, next);
    if (next < 0) {
      delete conversation.queued;
    } else {
      conversation.queued = queue.slice(next);
    }
    this.save(conversation);
    await this.sendMessage(queuedText(going), { queued: true });
  }

  /** The whole text of the user's message at `turn` back in the composer (nothing is cut). */
  private textBack(turn: number): void {
    const user = this.current.turns[turn];
    if (user?.role !== "user" || this.busy) {
      return;
    }
    this.draft = this.draft.trim() === "" ? user.text : `${this.draft}\n\n${user.text}`;
    void this.markDraft(this.draft).catch(() => undefined);
    this.host.log({ call: "text_back", durationMs: 0, insert: 1 });
    this.postState(this.draft);
  }

  /**
   * The queued messages join the open answer after its newest step's results, when they may
   * (`canJoin`: no reference to read; the measure of D-068 for `JOIN_QUEUED`); otherwise they wait
   * for the end of the answer.
   */
  private joinQueued(conversation: Conversation, answer: AssistantTurn | undefined): void {
    const queue = conversation.queued ?? [];
    const round = answer?.steps?.[answer.steps.length - 1];
    if (!JOIN_QUEUED || round === undefined || round.joined !== undefined || !canJoin(queue)) {
      return;
    }
    round.joined = queuedText(queue);
    delete conversation.queued;
    // Lot M4 (D-140): a message sent during an orchestrated mission's work joins it as a decision.
    const mission = this.offerOrchestrator ? this.runningMission(conversation) : undefined;
    if (mission !== undefined) {
      this.putMission(
        conversation,
        withDecision(mission, { kind: "message", at: this.host.clock(), text: round.joined }),
      );
    }
    this.host.log({ call: "queue", durationMs: 0, joined: queue.length });
    this.save(conversation);
  }

  /** The sign on the panel's icon, only while the view is hidden. */
  private showBadge(waiting: boolean): void {
    if (this.viewReady || this.host.badge === undefined) {
      return;
    }
    this.badgeShown = true;
    this.host.badge(waiting ? COMPOSER_PANEL.badgeWaiting : COMPOSER_PANEL.badge);
  }

  private clearBadge(): void {
    if (this.badgeShown) {
      this.badgeShown = false;
      this.host.badge?.(undefined);
    }
  }

  /**
   * Whether a message fits the window before it is sent: the system message and the tools, what
   * the earlier messages still take once shrunk as far as the panel can (a summary of them in the
   * agent loop; all of them in a plain chat, which has no ladder), and the message's own parts.
   */
  private async sizeOf(
    conversation: Conversation,
    model: string,
    text: string,
    records: readonly MentionRecord[],
  ): Promise<SizeCheck> {
    const agent = this.toolsFor(model) && this.roleToolsOf(conversation, model)?.length !== 0;
    let fixed = languageSentence(this.answerLanguage).length;
    if (agent) {
      const memory = await this.readMemory(model);
      await this.readSkillOffer(model);
      const mode = this.mode;
      const problemsTool = this.problemsTool();
      const tools = filterTools(
        this.modeTools(this.visionModels.has(model), mode),
        this.roleAllowed(conversation),
      );
      fixed =
        withRules(
          systemPromptFor(
            this.visionModels.has(model),
            mode,
            this.answerLanguage,
            problemsTool,
            tools.some((tool) => tool.function.name === RUN_COMMAND),
            tools.some((tool) => tool.function.name === COMPUTE_TABLE),
            tools.some((tool) => isFileTool(tool.function.name)),
            tools.some((tool) => tool.function.name === RENAME_SYMBOL),
            tools.some((tool) => tool.function.name === USE_SKILL),
            tools.some((tool) => tool.function.name === ASK_USER),
            tools.some((tool) => tool.function.name === READ_WEB_PAGE),
            tools.some((tool) => tool.function.name === SEARCH_WEB),
          ) + this.foldersPart(),
          this.userRules,
          memory,
        ).length +
        (this.rolePartOf(conversation, model, undefined)?.length ?? 0) +
        JSON.stringify(tools).length;
    }
    const earlierAll = requestChars(requestBody(conversation, model));
    const earlier = agent ? Math.min(earlierAll, MAX_SUMMARY_CHARS) : earlierAll;
    const parts: SizePart[] = [{ kind: "text", chars: text.length }, ...recordParts(records)];
    return checkSize(fixed, earlier, parts, this.requestLimitChars(model));
  }

  /** The line that holds a message, in figures (tokens at the guard's ratio) and kinds only. */
  private heldLine(check: SizeCheck, model: string): string {
    const tokens = (chars: number): number => guardTokens(chars, GUARD_CHARS_PER_TOKEN);
    const heaviest = check.heaviest;
    const weight = heaviest === undefined ? 0 : tokens(heaviest.chars);
    const what =
      heaviest === undefined
        ? ""
        : heaviest.kind === "text"
          ? COMPOSER_PANEL.heaviestText(weight)
          : heaviest.kind === "reference"
            ? COMPOSER_PANEL.heaviestReference(weight)
            : heaviest.kind === "selection"
              ? COMPOSER_PANEL.heaviestSelection(weight)
              : COMPOSER_PANEL.heaviestConversation(weight);
    // A model of the list whose window would hold it, the smallest such first.
    const window = this.windowOf(model);
    const larger = this.models
      .filter((alias) => alias !== model && (this.windows.get(alias) ?? 0) > window)
      .map((alias) => ({ alias, window: this.windows.get(alias) ?? 0 }))
      .filter(
        (entry) => check.chars <= Math.floor(GUARD_SHARE * GUARD_CHARS_PER_TOKEN * entry.window),
      )
      .sort((a, b) => a.window - b.window)[0]?.alias;
    return COMPOSER_PANEL.held(tokens(check.chars), tokens(check.limit), what, larger);
  }

  /**
   * Lot P4e (D-069): one tab works at a time. A message of a tab while another tab's answer runs
   * waits its turn in this tab's queue; otherwise the message goes, and the tab holds its turn until
   * its answer, and the queue sent right after it, have ended.
   */
  private async sendMessage(
    raw: string,
    options: SendOptions & { queued?: true } = {},
  ): Promise<void> {
    if (this.busy) {
      return;
    }
    const other = this.host.waitFor?.();
    if (other !== undefined) {
      this.waitTurn(raw, other);
      return;
    }
    this.sending += 1;
    try {
      await this.sendMessageNow(raw, options);
    } finally {
      this.sending -= 1;
      this.settled();
    }
  }

  private async sendMessageNow(
    raw: string,
    options: SendOptions & { queued?: true } = {},
  ): Promise<void> {
    if (this.busy) {
      return;
    }
    // Lot P4d: the invisible characters are taken out of anything sent (the reference's rule); an
    // image may go alone (the reference's 2.1.275), its blank text then sent empty.
    const cleaned = withoutInvisible(raw).text;
    const text = cleaned.trim() === "" ? "" : cleaned;
    // A refused queued message goes back in the composer after what the user typed meanwhile.
    const back = (): string =>
      options.queued === true && this.draft.trim() !== "" ? `${this.draft}\n\n${raw}` : raw;
    if (text === "" && (options.images !== true || this.pending.length === 0)) {
      this.postState(back());
      return;
    }
    if (this.acting) {
      // Lot P2k: an action of a message's menu runs; the text goes back in the input, not lost.
      this.postState(back());
      return;
    }
    this.notice = undefined;
    // Lot P4a: after the engine was down, the list is read again, so that a model's tools come
    // back with it.
    if (this.model === undefined || this.runtimeDown) {
      await this.refreshModels();
    }
    const model = this.model;
    const resolved = await this.resolveServer();
    if (!resolved.ok || model === undefined) {
      if (!resolved.ok) {
        this.connectionNotice = describeNoServer(resolved.reason);
      } else if (this.connectionNotice === undefined) {
        this.notice = describeNoModels(this.edition);
      }
      this.postState(back());
      return;
    }
    const pending = this.pending;
    if (pending.length > 0 && !this.visionModels.has(model)) {
      // Nothing is lost: the text goes back in the input and the images stay in the composer.
      this.notice = PANEL.imagesNeedVision;
      this.postState(back());
      return;
    }
    // Lot P3 (D-061): the desktop's language, else English, read again for every message.
    this.answerLanguage = answerLanguageOf(
      await (this.host.desktopLocale?.() ?? Promise.resolve(undefined)).catch(() => undefined),
    );
    // Lot P6c (D-082): whether the desktop application computes now; the same for the whole answer.
    this.tableLanguage = this.toolsFor(model)
      ? await this.host.workspace?.tables?.language()
      : undefined;
    // Lot P7d: whether the desktop application reads web pages now; the same for the whole answer.
    this.webTool =
      this.toolsFor(model) &&
      (await this.host.workspace?.web?.offered().catch(() => false)) === true;
    const now = this.host.clock();
    // Lot P2f (D-062): the files and folders the message refers to with @, read now; an image
    // among them goes with the message, after the ones of the paper clip.
    // Lot P2g: the editor's context of this moment (the selection, or the open file's sentence),
    // first in the block; the references share what is left of their part of the window.
    const editorRecord = await this.collectEditorContext(model);
    const reserved =
      editorRecord === undefined
        ? 0
        : editorRecord.header.length + (editorRecord.body?.length ?? 0);
    // Lot P7c (D-086): the task of the command the message starts with `/`, the last of the block.
    const { fs, roots } = this.commandFiles();
    const task = await slashRecord(
      text,
      fs,
      roots,
      memoryLimitChars(this.windowOf(model), GUARD_CHARS_PER_TOKEN),
    );
    const referred = await this.collectReferences(text, reserved);
    // Lot P7g (D-091): the terminals the message names, read at this moment.
    const terminalRecords = this.terminalReferred(text).records;
    const records = [
      ...(editorRecord === undefined ? [] : [editorRecord]),
      ...(referred?.records ?? []),
      ...terminalRecords,
      ...(task === undefined ? [] : [task]),
    ];
    const attached = referred?.images ?? [];
    const added = [
      ...pending.map((image) => ({ mediaType: image.mediaType, bytes: image.bytes })),
      ...attached.map((image) => ({ mediaType: image.mediaType, bytes: image.bytes.length })),
    ];
    // Lot P4d (D-068): a message too long for the window is held before anything is sent: it
    // stays in the composer with a line of figures, unless the user chose Send anyway.
    if (options.force !== true) {
      const check = await this.sizeOf(this.current, model, text, records);
      if (!check.fits) {
        this.held = this.heldLine(check, model);
        this.heldText = back();
        this.draft = this.heldText;
        this.host.log({
          call: "held",
          durationMs: 0,
          chars: check.chars,
          limit: check.limit,
          ...(options.queued === true ? { queued: 1 } : {}),
        });
        void this.markDraft(this.draft).catch(() => undefined);
        this.postState(this.draft);
        return;
      }
    }
    this.held = undefined;
    this.heldText = undefined;
    // Lot P2t: the mode goes with the message; without the tools there is no edit, so `manual`.
    const mode = this.toolsFor(model) ? this.mode : "manual";
    if (!beginTurn(this.current, text, model, now, added, mode, records)) {
      this.postState(back());
      return;
    }
    this.marks = [];
    this.marksTicket += 1;
    // Lot P2g: the X left the context out of this message only.
    if (this.detached !== undefined) {
      this.detached = undefined;
      void this.editorChanged().catch(() => undefined);
    }
    const conversation = this.current;
    const answer = pendingAnswer(conversation);
    // Lot P8e (D-099): why exact figures were not offered to this answer, kept with it, so the panel
    // can say so under an answer about a spreadsheet, after a reload too.
    const missing =
      this.toolsFor(model) && this.tableLanguage === undefined
        ? this.host.workspace?.tables?.missing?.()
        : undefined;
    if (answer !== undefined && missing !== undefined) {
      answer.tablesMissing = missing;
    }
    const userTurn = conversation.turns[conversation.turns.length - 2];
    // Lot P2k: the notes that waited for this message (no answer was left before it).
    if (userTurn?.role === "user" && this.pendingNotes?.id === conversation.id) {
      userTurn.notes = this.pendingNotes.notes;
      this.pendingNotes = undefined;
    }
    if (userTurn?.role === "user") {
      (userTurn.images ?? []).forEach((image, index) => {
        const mentioned = attached[index - pending.length];
        const data =
          pending[index]?.data ??
          (mentioned === undefined ? undefined : Buffer.from(mentioned.bytes).toString("base64"));
        if (data !== undefined) {
          this.imageData.set(image.name, data);
          this.saveImage(conversation, image.name, data);
        }
      });
    }
    this.pending = [];
    this.draft = "";
    this.phase = "reading";
    this.since = now;
    this.waited = 0;
    this.beginStep();
    const controller = new AbortController();
    this.controller = controller;
    this.upsertSummary(conversation);
    this.save(conversation);
    this.postState();

    let result: ChatResult;
    let outcome: ChatResult["outcome"];
    let phase: ChatResult["phase"];
    let stepLimit = false;
    let circles = false;
    // Lot M2 (D-138): the mission of this message, before any step: listed, started or resumed.
    const listed = await this.missionBefore(
      resolved.options,
      conversation,
      text,
      model,
      mode,
      controller,
    );
    if (listed.end !== undefined) {
      // The list was stopped, or the server refused it: the answer ends as that request did.
      result = listed.end;
      outcome = result.outcome;
      phase = result.phase;
    } else if (listed.waits === true) {
      // From three requirements the work waits for Start; the answer says so in plain words.
      if (answer !== undefined) {
        answer.text = MISSION_WAITING_TEXT;
      }
      result = { outcome: "complete", phase: "answering", durationMs: 0 };
      outcome = result.outcome;
      phase = result.phase;
    } else if (!this.toolsFor(model) || this.roleToolsOf(conversation, model)?.length === 0) {
      // Lot P3: a role that allows none of the mode's tools is a plain chat, with its instructions.
      result = await this.sendStep(resolved.options, conversation, answer, model, controller);
      outcome = result.outcome;
      phase = result.phase;
    } else {
      const end: AgentEnd = await this.runLoop(
        resolved.options,
        conversation,
        answer,
        model,
        controller,
      );
      result = end.last;
      outcome = end.outcome;
      // A stop between two requests (a tool running, a change waiting) came after the first word.
      phase = result.outcome === "stopped" ? result.phase : "answering";
      stepLimit = end.stepLimit;
      circles = end.circles === true;
      closeOpenCalls(conversation, STOPPED_RESULT, TOOL_NOTES.stopped);
    }

    this.clearTimers();
    // Lot P8n: the answer that ends, for what is read aloud of it once closed.
    const ending = pendingAnswer(conversation);
    finishAnswer(
      conversation,
      {
        outcome,
        phase,
        code: result.code,
        overflow: result.overflow,
        finish: result.finish,
        promptTokens: result.promptTokens,
        completionTokens: result.completionTokens,
        durationMs: result.durationMs,
        firstMs: result.firstMs,
        stepLimit,
        circles,
        reason: result.reason,
        licence: result.licence,
        // The reasoning before the final text; an answer that ended on tool calls has none.
        reasoning: stepLimit || circles ? undefined : result.reasoning,
        waitedMs: this.waited,
      },
      this.host.clock(),
    );
    // Lot M2: what the panel can tell of the mission once its answer ended.
    this.missionAfter(conversation, ending, outcome);
    this.liveReasoning = "";
    this.phase = "idle";
    this.since = undefined;
    this.until = undefined;
    this.controller = undefined;
    this.upsertSummary(conversation);
    this.save(conversation);
    // Lot P4d: an answer that ended while the panel was hidden leaves a sign on its icon.
    this.showBadge(false);
    if (ending !== undefined) {
      this.host.readAloud?.({
        end: {
          outcome,
          text: ending.text,
          // Kept only for an answer with steps; one in words alone counts from its start too.
          workedMs: ending.workedMs ?? Math.max(0, this.host.clock() - ending.at - this.waited),
          lost: result.code !== undefined && LOST_CONNECTION_CODES.has(result.code),
        },
      });
    }
    this.postState();
    if (result.code === "model_alias_not_allowed") {
      await this.refreshModels();
    }
    // Lot P4d (D-068): the messages queued meanwhile go now, as one message, without another key
    // press (the reference's rule; after a stop too). A queue taken back while the answer ended
    // (Edit, Remove) is not sent. Lot P4l (D-076): after a refusal for want of a licence they stay
    // queued, unsent, and go with the user's next message (or Send now).
    if (result.code === "licence_required") {
      return;
    }
    await this.sendQueued(conversation);
  }

  /** Whether this message goes with the tools: a workspace that allows them, a model that calls them. */
  private toolsFor(model: string): boolean {
    return this.host.workspace?.availability() === "on" && this.toolModels.has(model);
  }

  /** Why the tools are off, for the line under the conversation; `undefined` when they are on. */
  private toolsNote(): string | undefined {
    const workspace = this.host.workspace;
    if (workspace === undefined) {
      return undefined;
    }
    const availability = workspace.availability();
    if (availability === "untrusted") {
      return AGENT_PANEL.toolsUntrusted;
    }
    if (availability === "no_folder") {
      return AGENT_PANEL.toolsNoFolder;
    }
    // Lot P4a: with the engine down no model reports its tools; the notice says why instead.
    return this.model !== undefined &&
      this.models.includes(this.model) &&
      !this.toolModels.has(this.model) &&
      !this.runtimeDown
      ? AGENT_PANEL.toolsModel
      : undefined;
  }

  /**
   * How a request carries the conversation's images (Lot P2a); `undefined` when the conversation
   * has none, so its requests stay those of the earlier lots byte for byte.
   */
  private requestImages(conversation: Conversation, model: string): RequestImages | undefined {
    if (imagesOf(conversation).length === 0) {
      return undefined;
    }
    return {
      vision: this.visionModels.has(model),
      data: (name) => this.imageData.get(name),
      leftOutText: IMAGE_LEFT_OUT_TEXT,
      toolImagesText: TOOL_IMAGES_TEXT,
    };
  }

  /** Says once per conversation that the limit left images out of a request. */
  private noteLeftOut(conversation: Conversation, body: ChatBody, vision: boolean): void {
    const available = imagesOf(conversation).filter((image) => this.imageData.has(image.name));
    if (
      vision &&
      imageCounts(body).images < available.length &&
      !this.leftOutSaid.has(conversation.id)
    ) {
      this.leftOutSaid.add(conversation.id);
      this.notice = PANEL.imagesLeftOut;
    }
  }

  /**
   * Lot P8g (D-102): Remember this on the user's message at `index`: the user corrects the
   * sentence and picks a place (the project's memory file, or their own rules); a secret is never
   * kept. Each place is offered only where it can be written: the project's in a trusted folder.
   */
  private async remember(index: number): Promise<void> {
    const turn = this.current.turns[index];
    const ask = this.host.askRemember;
    if (turn?.role !== "user" || ask === undefined) {
      return;
    }
    const workspace = this.host.workspace;
    const places: RememberPlace[] = [];
    if (
      this.host.rememberInProject !== undefined &&
      workspace !== undefined &&
      workspace.availability() === "on" &&
      workspace.roots().length > 0
    ) {
      places.push("project");
    }
    if (this.host.rememberForUser !== undefined) {
      places.push("user");
    }
    if (places.length === 0) {
      return;
    }
    const started = this.host.clock();
    const done = (kept: boolean): void => {
      this.host.log({
        call: "remember",
        durationMs: this.host.clock() - started,
        insert: kept ? 1 : 0,
      });
    };
    const chosen = await ask
      .call(this.host, rememberedText(turn.text) ?? "", places)
      .catch(() => undefined);
    const text = chosen === undefined ? undefined : rememberedText(chosen.text);
    if (chosen === undefined || text === undefined || !places.includes(chosen.place)) {
      done(false);
      return;
    }
    if (looksSecret(text)) {
      this.host.notify?.("warning", MEMORY_PANEL.secret);
      done(false);
      return;
    }
    const line = rememberedLine(text, new Date(Date.now()));
    const kept =
      chosen.place === "user"
        ? await (this.host.rememberForUser?.(line) ?? Promise.resolve(false)).catch(() => false)
        : await this.rememberInProject(line);
    this.host.notify?.(
      kept ? "information" : "warning",
      kept
        ? chosen.place === "user"
          ? MEMORY_PANEL.savedUser
          : MEMORY_PANEL.savedProject
        : MEMORY_PANEL.notSaved,
    );
    done(kept);
  }

  /**
   * Lot P8g: adds `line` to the section `REMEMBERED_HEADING` of the project's memory file (the one
   * the agent reads: `AGENTS.md`, else `CLAUDE.md`; a new `AGENTS.md` when neither exists), as an
   * ordinary edit the editor shows and can undo. False when it could not be applied.
   */
  private async rememberInProject(line: string): Promise<boolean> {
    const workspace = this.host.workspace;
    if (workspace === undefined || workspace.availability() !== "on") {
      return false;
    }
    const roots = workspace.roots();
    let target: { absolute: string; display: string } | undefined;
    let exists = false;
    let before = "";
    let encoding: EditProposal["encoding"];
    for (const name of MEMORY_FILES) {
      try {
        const resolved = await resolvePath(workspace.fs, roots.slice(0, 1), name, true);
        try {
          const read = await readWorkspaceText(workspace.fs, resolved.absolute);
          target = resolved;
          exists = true;
          before = read.text;
          if (read.encoding !== "utf8" && read.encoding !== "utf8bom") {
            encoding = read.encoding;
          }
          break;
        } catch (error) {
          if (error instanceof WorkspaceError && error.reason === "not_found") {
            // A new file is the first name: AGENTS.md.
            target ??= resolved;
            continue;
          }
          return false;
        }
      } catch {
        return false;
      }
    }
    if (target === undefined) {
      return false;
    }
    const after = withRemembered(before, line);
    // The edit is the inserted part only, so that the editor's Undo takes back just that.
    let start = 0;
    while (start < before.length && before[start] === after[start]) {
      start += 1;
    }
    let tail = 0;
    while (
      tail < before.length - start &&
      before[before.length - 1 - tail] === after[after.length - 1 - tail]
    ) {
      tail += 1;
    }
    const proposal: EditProposal = {
      absolute: target.absolute,
      display: target.display,
      kind: exists ? "edit" : "create",
      before,
      after,
      start,
      end: before.length - tail,
      newText: after.slice(start, after.length - tail),
      ...(encoding === undefined ? {} : { encoding }),
    };
    // Not the model's edit path (`applyProposal`, after Accept): the user's own click on a place,
    // written by the editor's side.
    const write = this.host.rememberInProject;
    return write === undefined ? false : write.call(this.host, proposal).catch(() => false);
  }

  /**
   * Lot P8g (D-102): the rules of the folders above the file a call names (below the root, whose
   * file is the memory), each only when no result still in sight of the model holds it: given once
   * in a conversation, and again after a summary took the earlier ones away. Bounded to half the
   * memory's share. Empty when there is none.
   */
  private async folderRulesOf(
    conversation: Conversation,
    args: string,
    model: string,
    current: readonly ToolStep[],
  ): Promise<string> {
    const workspace = this.host.workspace;
    const named = parseArguments(args)?.["path"];
    if (workspace === undefined || typeof named !== "string") {
      return "";
    }
    let display: string;
    try {
      display = (await resolvePath(workspace.fs, workspace.roots().slice(0, 1), named)).display;
    } catch {
      return "";
    }
    const room = Math.floor(
      memoryLimitChars(this.windowOf(model), GUARD_CHARS_PER_TOKEN) / FOLDER_RULES_SHARE,
    );
    let records: MentionRecord[];
    try {
      records = await instructionRecords(
        workspace.fs,
        workspace.roots(),
        [{ display, folder: false }],
        room,
      );
    } catch {
      return "";
    }
    if (records.length === 0) {
      return "";
    }
    const seen = resultsInSight(conversation, current);
    return records
      .filter((record) => !seen.some((result) => result.includes(record.header)))
      .map((record) => `${record.header}\n${record.body ?? ""}`)
      .join("\n\n");
  }

  /**
   * The project memory file of the first workspace folder (Lot P2d), bounded to its share of the
   * model's window; read again at every request, so a change to the file is seen at the next one.
   * Lot P8g (D-102): the user's own rules are read with it, first, within the same share.
   */
  async readMemory(model: string): Promise<ProjectMemory | undefined> {
    const workspace = this.host.workspace;
    if (workspace === undefined || workspace.availability() !== "on") {
      this.userRules = undefined;
      return undefined;
    }
    const limit = memoryLimitChars(this.windowOf(model), GUARD_CHARS_PER_TOKEN);
    // Lot P8g (D-102): the user's rules first, a quarter of the share at most; the project's file
    // has what they leave.
    let rules: UserRules | undefined;
    try {
      rules = userRulesOf(await this.host.userRules?.(), userRulesLimitChars(limit));
    } catch {
      rules = undefined;
    }
    this.userRules = rules;
    let memory: ProjectMemory | undefined;
    try {
      memory = await readProjectMemory(
        workspace.fs,
        workspace.roots(),
        rules === undefined ? limit : Math.max(limit - rules.text.length, 0),
      );
    } catch {
      memory = undefined;
    }
    this.memory = memory;
    return memory;
  }

  /**
   * Lot P8b (D-094): the skills the model may choose for a request to `model`: the project's (only
   * with the tools on, so in a trusted folder), the user's and the extension's, the first of a name
   * winning, less those switched off, within their share of the window. Read again at every request,
   * so that a new skill is seen at the next one. Never throws.
   */
  async readSkillOffer(model: string): Promise<SkillOffer | undefined> {
    const workspace = this.host.workspace;
    if (workspace === undefined || workspace.availability() !== "on") {
      this.skills = undefined;
      return undefined;
    }
    const root = workspace.roots()[0];
    const sources: SkillSource[] = [
      ...(root === undefined
        ? []
        : PROJECT_SKILL_FOLDERS.map((folder) => ({
            place: "project" as const,
            folder: `${root}/${folder}`,
          }))),
      ...(workspace.skills?.sources() ?? []),
    ];
    let offer: SkillOffer | undefined;
    try {
      const skills = await readSkills(workspace.fs, sources);
      offer = offerSkills(
        skills,
        workspace.skills?.off() ?? new Set(),
        skillLimitChars(this.windowOf(model), GUARD_CHARS_PER_TOKEN),
      );
    } catch {
      offer = undefined;
    }
    this.skills = offer;
    return offer;
  }

  /** Lot P8b: the skills of the last request, for the tools of a mode. */
  private offeredSkills(): readonly Skill[] {
    return this.skills?.offered ?? [];
  }

  /** Lot P3: the tools the conversation's role allows; `undefined` when it keeps them all. */
  private roleAllowed(conversation: Conversation): ReadonlySet<ToolName> | undefined {
    const role = this.roleOf(conversation);
    return role === undefined ? undefined : roleTools(role.tools).allowed;
  }

  /**
   * Lot P3: the names of the mode's tools the role leaves for a request to `model`; `undefined`
   * when there is no role or it keeps them all.
   */
  private roleToolsOf(conversation: Conversation, model: string): string[] | undefined {
    const allowed = this.roleAllowed(conversation);
    if (allowed === undefined) {
      return undefined;
    }
    const mode = this.messageMode(conversation);
    return filterTools(this.modeTools(this.visionModels.has(model), mode), allowed).map(
      (tool) => tool.function.name,
    );
  }

  /**
   * The tools of a mode, with what this window gives: its problems, its commands, their shell, and
   * (Lot P6c) the desktop application's calculations.
   */
  private modeTools(imageTool: boolean, mode: Mode): ReturnType<typeof toolDefinitionsFor> {
    const powershell = this.host.workspace?.commands?.windowsShell?.() === "powershell";
    return toolDefinitionsFor(
      imageTool,
      mode,
      this.problemsTool(),
      this.commandsTool(),
      powershell,
      this.tableLanguage,
      this.repositoriesTool(),
      // Lot P7g: `command_output` once a command of this conversation went to the background.
      this.background.of(this.current.id).length > 0,
      // Lot P7f: the file tools where the editor applies them (never in Plan).
      this.filesTool(mode),
      this.filesTool(mode) && this.offerRename,
      // Lot P8b: `use_skill`, with the list, in every mode.
      this.offeredSkills(),
      // Lot P8f: `ask_user`, in the modes chosen (every mode by default).
      this.questionsTool(mode),
      // Lot P7d: `read_web_page` when the desktop application reads pages, in every mode.
      this.webTool,
      // Lot P7k: `search_web` beside it, with the panel's option.
      this.searchTool(),
    );
  }

  /** Lot P7k: whether `search_web` is offered: the option, and the application reads pages. */
  private searchTool(): boolean {
    return this.offerSearch && this.webTool;
  }

  /**
   * Lot P7j (D-115): the tools of the user's programs offered to this request: with the option,
   * where the window gives them, never in Plan nor with a role; at most ten (`offerOf`).
   */
  private foreignOffer(conversation: Conversation, mode: Mode): ForeignOffer[] {
    const programs = this.host.workspace?.programs;
    if (
      !this.offerPrograms ||
      programs === undefined ||
      mode === "plan" ||
      this.roleOf(conversation) !== undefined
    ) {
      return [];
    }
    try {
      return programs.offer();
    } catch {
      return [];
    }
  }

  /** Lot P8f (D-100): whether the model may ask a question with choices in this message's mode. */
  private questionsTool(mode: Mode): boolean {
    return this.offerQuestions === "all" || (this.offerQuestions === "plan" && mode === "plan");
  }

  /** Lot P7f (D-093): whether the editor can delete, move and rename for this message's mode. */
  private filesTool(mode: Mode): boolean {
    return this.host.workspace?.applyFiles !== undefined && mode !== "plan";
  }

  /**
   * Lot P5b: the listed commands' texts when this window can run commands (the tool is then
   * offered); `undefined`: it is not.
   */
  private commandsTool(): string[] | undefined {
    return this.host.workspace?.commands?.available() === true
      ? this.listed().map((entry) => entry.command)
      : undefined;
  }

  /** Lot P4c: whether the editor gives its problems, so that `list_problems` is offered. */
  private problemsTool(): boolean {
    return this.host.workspace?.problems !== undefined;
  }

  /**
   * Lot P3: what the model reads of the conversation's role, bounded to an eighth of the window
   * (D-060 (2)); `undefined` without a role.
   */
  private rolePartOf(
    conversation: Conversation,
    model: string,
    offered: readonly string[] | undefined,
  ): string | undefined {
    const role = this.roleOf(conversation);
    if (role === undefined) {
      return undefined;
    }
    const limit = roleLimitChars(this.windowOf(model), GUARD_CHARS_PER_TOKEN);
    return rolePrompt(role, limit, offered, this.answerLanguage).text;
  }

  /** One request to the model, sent once, streaming its text into the open answer. */
  private async sendStep(
    options: ClientOptions,
    conversation: Conversation,
    answer: AssistantTurn | undefined,
    model: string,
    controller: AbortController,
    step?: number,
  ): Promise<ChatResult> {
    const images = this.requestImages(conversation, model);
    // The image tool goes only to a model that can see (and only with the tools).
    const imageTool = this.visionModels.has(model);
    if (step === undefined) {
      // Plain chat (the tools off): the conversation as it is; the server judges its size.
      const body = requestBody(conversation, model, images);
      // Lot P3: the answers' language (D-061), then a role's part, as the panel's system message.
      const rolePart = this.rolePartOf(conversation, model, undefined);
      body.messages.unshift({
        role: "system",
        content: withRole(
          languageSentence(this.answerLanguage) + this.webPart(conversation, false),
          rolePart,
        ),
      });
      return this.sendWithResends(
        options,
        conversation,
        answer,
        model,
        controller,
        { body, masked: 0 },
        step,
        undefined,
        images?.vision === true,
      );
    }
    // Lot P2d: the project's own instructions follow the system prompt, in the same message.
    const memory = await this.readMemory(model);
    // Lot P8b (D-094): the skills the model may choose, read again for each request.
    await this.readSkillOffer(model);
    // Lot P2t: the message's mode chooses the system prompt's sentences and the tools.
    const mode = this.messageMode(conversation);
    // Lot P4c: `list_problems`, and its sentence, only when the editor gives its problems.
    const problemsTool = this.problemsTool();
    const modeTools = this.modeTools(imageTool, mode);
    // Lot P3 (D-060): a role filters the mode's tools and adds its part after the memory.
    const tools = filterTools(modeTools, this.roleAllowed(conversation));
    // Lot P7j (D-115): the tools of the user's programs, after the panel's own, never in Plan nor
    // with a role (no role word names them).
    const foreign = this.foreignOffer(conversation, mode);
    this.foreignOffers = foreign;
    // Lot M4 (D-140): `finish_requirement`, last, only inside a requirement's step of a mission
    // (whatever the role: a role never removes it there).
    const finish: readonly object[] =
      this.focus?.requirement !== undefined ? [FINISH_REQUIREMENT_DEFINITION] : [];
    const sent: readonly object[] =
      foreign.length === 0 && finish.length === 0
        ? tools
        : [...tools, ...foreign.map((offer) => offer.definition), ...finish];
    const system = withRole(
      // Lot P8g (D-102): the user's rules before the project's, which win.
      withRules(
        systemPromptFor(
          imageTool,
          mode,
          this.answerLanguage,
          problemsTool && tools.some((tool) => tool.function.name === "list_problems"),
          // Lot P5b: the commands' sentence only with the tool (the mode, the role, the terminal).
          tools.some((tool) => tool.function.name === RUN_COMMAND),
          tools.some((tool) => tool.function.name === COMPUTE_TABLE),
          // Lot P7f: the file tools' sentence only with the tools (the mode, the role, the editor).
          tools.some((tool) => isFileTool(tool.function.name)),
          tools.some((tool) => tool.function.name === RENAME_SYMBOL),
          // Lot P8b: the skills' sentence only with the tool (the skills found, the role).
          tools.some((tool) => tool.function.name === USE_SKILL),
          // Lot P8f: the question's sentence only with the tool (the mode chosen).
          tools.some((tool) => tool.function.name === ASK_USER),
          // Lot P7d: the web page's sentence only with the tool (the application, the role).
          tools.some((tool) => tool.function.name === READ_WEB_PAGE),
          // Lot P7k: the search's sentence only with the tool (the option, the role).
          tools.some((tool) => tool.function.name === SEARCH_WEB),
        ) +
          // Lot P7a and P7b: the web and the copied repositories, only once the user named one.
          this.webPart(
            conversation,
            tools.some((tool) => tool.function.name === OPEN_REPOSITORY),
            tools.some((tool) => tool.function.name === READ_WEB_PAGE),
          ) +
          (foreign.length === 0 ? "" : ` ${FOREIGN_TOOLS_PROMPT}`) +
          this.foldersPart() +
          // Lot M2 (D-138): the mission state, in every step (a correction step too), from the
          // ledger only: a summary or a hand-over of the steps never carries it, so never loses it.
          this.missionPart(conversation, model),
        this.userRules,
        memory,
      ),
      this.rolePartOf(
        conversation,
        model,
        tools.length === modeTools.length ? undefined : tools.map((tool) => tool.function.name),
      ),
    );
    // Lot P2r: the open answer's steps give their reasoning back when the server takes it.
    const reasoning = this.serverFacts.reasoningRoundTrip === true;
    // Lot P2w (D-056): the ladder of this step. `climbed` holds the rungs that need a request or a
    // hand-over, each used at most once for the step; `cut` is the last rung's cut of the newest
    // results.
    const ladder: StepLadder = { climbed: new Set(), cut: undefined };
    const build = (): BuiltRequest =>
      this.fitRequest(conversation, model, ladder, (before, shape) =>
        maskedAgentRequest(
          conversation,
          model,
          system,
          sent,
          images,
          {
            before,
            // Lot P5b: a command's result keeps how it ended, and never invites to run it again.
            text: (name, result) =>
              name === RUN_COMMAND ? maskedCommandResult(result) : maskedResult(name),
          },
          { reasoning, ...shape },
        ),
      );
    let built = build();
    // Lot R4 (D-149, step 4f): rather than send an earlier edit without its texts, which a small
    // model writes back as if the marker were a text, the steps before the newest are handed over.
    if (
      this.handsOver(model) &&
      answer !== undefined &&
      (built.argumentsMasked ?? 0) > 0 &&
      this.handOverEarlierSteps(answer, model)
    ) {
      built = build();
    }
    const limit = this.requestLimitChars(model);
    const chars = requestChars(built.body);
    // Lot P2d: at the first step, the earlier messages are summarised before they fill the window;
    // Lot P2w: later, the open answer's first steps are summarised before they reach the limit.
    const early =
      this.summaryWanted(conversation, answer, step, chars, limit) !== undefined
        ? "messages"
        : step > 1 && chars > this.compactShare * limit
          ? "steps"
          : undefined;
    if (early !== undefined) {
      const climbed = await this.climb(options, conversation, answer, model, controller, ladder, [
        early,
      ]);
      if (climbed.stopped !== undefined) {
        return climbed.stopped;
      }
      built = build();
    }
    // Lot P2w: while the request is above the limit, the next rung, up to the last.
    while (requestChars(built.body) > this.requestLimitChars(model)) {
      const climbed = await this.climb(options, conversation, answer, model, controller, ladder);
      if (climbed.stopped !== undefined) {
        return climbed.stopped;
      }
      if (climbed.rung === undefined) {
        break;
      }
      built = build();
    }
    let overflows = 0;
    for (;;) {
      const result = await this.sendWithResends(
        options,
        conversation,
        answer,
        model,
        controller,
        built,
        step,
        memory,
        images?.vision === true,
      );
      // Lot P2r (server D-128), Lot P2w (D-056): the server or the engine refused a request
      // longer than the window. The limit follows the refusal's numbers, the ladder climbs one
      // rung and the request goes again; the answer ends only when no rung is left.
      if (
        result.outcome !== "failed" ||
        result.code !== "context_too_large" ||
        overflows >= MAX_OVERFLOW_CLIMBS
      ) {
        return result;
      }
      overflows += 1;
      const refused = requestChars(built.body);
      const overflow = result.overflow;
      if (overflow !== undefined && overflow.kind !== "chars") {
        // The engine counted more tokens than the measured ratio said: the limit follows it.
        this.ratios.set(
          conversation.id,
          Math.max(
            MIN_CHARS_PER_TOKEN,
            Math.min(
              this.ratios.get(conversation.id) ?? DEFAULT_CHARS_PER_TOKEN,
              (refused / overflow.contextWindow) * OVERFLOW_MARGIN,
            ),
          ),
        );
      }
      const climbed = await this.climb(options, conversation, answer, model, controller, ladder);
      if (climbed.stopped !== undefined) {
        return climbed.stopped;
      }
      built = build();
      if (climbed.rung === undefined && requestChars(built.body) >= refused) {
        return result;
      }
    }
  }

  /**
   * Lot P2w (D-056): the request of a step within `requestLimitChars`, by the rungs that need no
   * request, in order: (a) the arguments of every call but the newest step's left out, (b) the
   * reasoning given back of those steps left out, (c) their tool results masked in batches (Lot
   * P2b). A call out of proportion with the window is always sent without its long texts. A
   * request that fits is sent as it is, byte for byte.
   */
  private fitRequest(
    conversation: Conversation,
    model: string,
    ladder: StepLadder,
    request: (
      before: number,
      shape: RequestShape,
    ) => { body: ChatBody; masked: number; argumentsMasked: number },
  ): BuiltRequest {
    const limit = this.requestLimitChars(model);
    const argumentLimit = this.callLimitChars(model, false);
    const text = (name: string, args: string): string =>
      maskedArguments(name, args, argumentLimit, this.maskWithoutNote);
    // The last rung also leaves out the reasoning of the newest step.
    const always: RequestShape = {
      arguments: { before: 0, limit: argumentLimit, text },
      ...(ladder.cut === undefined
        ? {}
        : { resultsCut: ladder.cut, reasoningBefore: roundCount(conversation) }),
    };
    const climbed = highestRung(ladder);
    const done = (
      built: { body: ChatBody; masked: number; argumentsMasked: number },
      rung: LadderRung | undefined,
    ): BuiltRequest => {
      const highest =
        climbed === undefined || (rung !== undefined && rungIndex(rung) > rungIndex(climbed))
          ? rung
          : climbed;
      return highest === undefined ? built : { ...built, rung: highest };
    };
    let built = request(0, always);
    const rounds = roundCount(conversation);
    // Lot P2f (D-062 (7)): the bodies of the references of the older messages are left out with the
    // old results (the `results` rung); the newest message's are cut only by the last rung.
    let newest = -1;
    for (const [index, turn] of conversation.turns.entries()) {
      if (turn.role === "user") {
        newest = index;
      }
    }
    const olderBodies = conversation.turns.some(
      (turn, index) =>
        index < newest &&
        turn.role === "user" &&
        (turn.mentions ?? []).some((m) => m.body !== undefined),
    );
    if (requestChars(built.body) <= limit || (rounds <= 1 && !olderBodies)) {
      return done(built, built.argumentsMasked > 0 ? "arguments" : undefined);
    }
    const older = rounds - 1;
    const args: RequestShape = {
      ...always,
      arguments: { before: older, limit: argumentLimit, text },
    };
    built = request(0, args);
    if (requestChars(built.body) <= limit) {
      return done(built, "arguments");
    }
    const quiet: RequestShape = {
      ...args,
      reasoningBefore: Math.max(older, always.reasoningBefore ?? 0),
    };
    built = request(0, quiet);
    if (requestChars(built.body) <= limit) {
      return done(built, "reasoning");
    }
    let shaped = quiet;
    if (olderBodies) {
      shaped = { ...quiet, mentionsBefore: newest };
      built = request(0, shaped);
      if (requestChars(built.body) <= limit) {
        return done(built, "results");
      }
    }
    const before = maskToFit(rounds, limit, (count) => request(count, shaped).body);
    return done(request(before, shaped), before > 0 || olderBodies ? "results" : "reasoning");
  }

  /**
   * Lot P2w (D-056): climbs the next rung of the ladder that needs a request or a hand-over, in
   * order: (e) the earlier messages summarised but the newest exchange (Lot P2d), (d) the open
   * answer's first steps summarised (Lot P2r), (e') every earlier message summarised, (f) a
   * hand-over to a fresh window, then the newest results cut. `only` limits the choice. A rung that
   * cannot apply is passed; a rung whose request failed changes nothing but is used. Returns the
   * rung climbed (none when no rung is left) or the result of a request Stop ended.
   */
  private async climb(
    options: ClientOptions,
    conversation: Conversation,
    answer: AssistantTurn | undefined,
    model: string,
    controller: AbortController,
    ladder: StepLadder,
    only?: readonly LadderRung[],
  ): Promise<{ rung?: LadderRung; stopped?: ChatResult }> {
    if (answer === undefined) {
      return {};
    }
    const current = conversation.turns.length - 2;
    for (const rung of only ?? CLIMBED_RUNGS) {
      if (ladder.climbed.has(rung) && rung !== "fresh") {
        continue;
      }
      if (rung === "messages" || rung === "all_messages") {
        const cut =
          rung === "messages"
            ? answer.summary === undefined
              ? summaryCut(conversation, current, KEEP_EXCHANGES)
              : undefined
            : summaryCut(conversation, current, 0);
        if (cut === undefined) {
          continue;
        }
        ladder.climbed.add(rung);
        const stopped = await this.summarise(options, conversation, answer, model, controller, cut);
        return stopped === undefined ? { rung } : { rung, stopped };
      }
      if (rung === "steps") {
        const rounds = stepsSummaryCut(answer);
        if (rounds === undefined) {
          continue;
        }
        ladder.climbed.add(rung);
        const stopped = await this.summariseSteps(
          options,
          conversation,
          answer,
          model,
          controller,
          rounds,
        );
        return stopped === undefined ? { rung } : { rung, stopped };
      }
      if (this.freshWindow(conversation, answer, model, ladder)) {
        ladder.climbed.add("fresh");
        return { rung: "fresh" };
      }
    }
    return {};
  }

  /**
   * Lot P2w (D-056): the last rung, which needs no request and so cannot fail. First, every step
   * of the open answer but the newest is handed over in one short text (`summary.handOver`) kept
   * as the answer's summary of its own steps, and the earlier messages, when no summary covers
   * them, stand behind the newest part of their transcript; the loop goes on by itself. Then, if
   * the request still does not fit, the newest step's results are cut to their start. Returns
   * whether anything changed.
   */
  private freshWindow(
    conversation: Conversation,
    answer: AssistantTurn,
    model: string,
    ladder: StepLadder,
  ): boolean {
    const share = Math.floor((this.windowOf(model) * GUARD_CHARS_PER_TOKEN) / HANDOVER_SHARE);
    const steps = answer.steps?.length ?? 0;
    let changed = false;
    if (steps - 1 > (answer.stepsSummary?.rounds ?? 0)) {
      answer.stepsSummary = { text: handOver(answer, steps - 1, share), rounds: steps - 1 };
      changed = true;
    }
    const cut = summaryCut(conversation, conversation.turns.length - 2, 0);
    if (cut !== undefined) {
      answer.summary = { text: transcript(conversation, cut, share), turns: cut };
      changed = true;
    }
    if (changed) {
      this.save(conversation);
      return true;
    }
    if (ladder.cut !== undefined) {
      // Each further climb cuts the newest results shorter, down to their first lines.
      if (ladder.cut.chars <= MIN_CUT_RESULT_CHARS) {
        return false;
      }
      ladder.cut = {
        from: ladder.cut.from,
        chars: Math.max(MIN_CUT_RESULT_CHARS, Math.floor(ladder.cut.chars / 4)),
      };
      return true;
    }
    if (steps === 0) {
      return false;
    }
    const newest = answer.steps?.[steps - 1]?.calls.length ?? 1;
    ladder.cut = {
      from: roundCount(conversation) - 1,
      chars: Math.max(
        MIN_CUT_RESULT_CHARS,
        Math.floor(this.requestLimitChars(model) / (2 * Math.max(1, newest))),
      ),
    };
    return true;
  }

  /**
   * Lot P4f: one request as the server's line wants it. It asks for the phases and carries the
   * workstation's label only when the server announces them, so another server gets what it got
   * before. A refusal of the line is not a failure of the answer: `server_busy` goes again by the
   * server's rule (`busyPause`), `user_busy` once another request of this window has ended, never
   * on a timer; the panel says it waits in line the whole time, and Stop ends the wait at once.
   * Lot R8 (D-153): a request the desktop application refused (`desktop_first`) or stopped
   * (`stopped_for_desktop`) goes again after the server's `retry_after_seconds` and a random part
   * (`desktopPause`), with no limit of tries while Stop is not pressed, whether the server
   * announces `features.desktop_first` or not; it is neither a failure of the model nor a retry.
   * What that request showed is dropped first (`onDropped`), so nothing is shown twice; a stopped
   * stream gave no tool call (`streamChat` gives them only to a complete answer), so none runs.
   */
  private async sendInLine(
    send: typeof streamChat,
    ...[options, body, handlers, signal, log, clock]: Parameters<typeof streamChat>
  ): Promise<ChatResult> {
    try {
      return await this.sendInLineOnce(send, options, body, handlers, signal, log, clock);
    } finally {
      this.desktopWait = false;
    }
  }

  private async sendInLineOnce(
    send: typeof streamChat,
    ...[options, body, handlers, signal, log, clock]: Parameters<typeof streamChat>
  ): Promise<ChatResult> {
    const facts = this.serverFacts;
    const given: ClientOptions = { ...options };
    if (facts.phases === true) {
      given.phases = true;
    }
    if (facts.callerFairness === true) {
      const actor = this.host.workstationId?.();
      if (actor !== undefined) {
        given.actor = actor;
      }
    }
    const tried = { timeout: 0, full: 0 };
    for (;;) {
      this.serverSays = undefined;
      // A server that has a line but no phases is asked about it while this request waits.
      const watched = facts.queueStatus === true && facts.phases !== true;
      const attempt = watched ? await this.withLineWait(given, signal) : given;
      let started = false;
      const stopWatching = watched ? this.watchLine(given, signal, () => started) : undefined;
      const end = this.line.begin();
      let result: ChatResult | undefined;
      // Lot R8: the request's log line, held until it is known whether the desktop application
      // refused or stopped it: such a line is written at once with its reason, since the caller
      // keeps only the line of the request that ends its step.
      let record: CallRecord | undefined;
      try {
        result = await send(
          attempt,
          body,
          {
            ...handlers,
            onFirstEvent: () => {
              started = true;
              if (watched) {
                this.serverSays = undefined;
              }
              this.desktopWait = false;
              handlers.onFirstEvent();
            },
            onPhase: (phase) => {
              this.desktopWait = false;
              this.serverSaid(phase);
              handlers.onPhase?.(phase);
            },
          },
          signal,
          (given) => {
            record = given;
          },
          clock,
        );
      } finally {
        stopWatching?.();
        // A request the line refused freed no place: it wakes nobody.
        end(result?.code === "server_busy" || result?.code === "user_busy");
        this.serverSays = undefined;
      }
      const desktop =
        result.outcome === "failed" &&
        !signal.aborted &&
        result.code === "server_busy" &&
        isDesktopReason(result.busy?.reason)
          ? result.busy?.reason
          : undefined;
      if (record !== undefined) {
        if (desktop === undefined) {
          log(record);
        } else {
          this.host.log({ ...record, desktop });
        }
      }
      if (result.outcome !== "failed" || signal.aborted) {
        return result;
      }
      if (desktop !== undefined) {
        // Lot R8: what the stopped request showed goes; the panel says why it waits.
        handlers.onDropped?.();
        this.desktopWait = true;
        this.postState();
        await this.sleep(desktopPause(result.busy, this.random), signal);
      } else if (result.code === "server_busy" && facts.queueStatus === true) {
        const wait = busyPause(result.busy, tried, this.random);
        if (wait === undefined) {
          return result;
        }
        tried[result.busy?.reason === "queue_full" ? "full" : "timeout"] += 1;
        this.showInLine();
        await this.sleep(wait, signal);
      } else if (
        result.code === "user_busy" &&
        facts.callerFairness === true &&
        this.line.count > 0
      ) {
        this.showInLine();
        await this.line.oneEnded(signal);
      } else {
        return result;
      }
      if (signal.aborted) {
        this.serverSays = undefined;
        return { ...result, outcome: "stopped", code: "cancelled" };
      }
    }
  }

  /** The panel says the request waits in line, between two tries of it. */
  private showInLine(): void {
    this.serverSays = { phase: "queued" };
    this.postState();
  }

  /**
   * Lot P4f: where the server has the request. The panel's phase follows it while the request is
   * with the server; its own phases (a tool, an approval, a summary, a pause) stay.
   */
  private serverSaid(said: ServerPhase): void {
    const before = this.serverSays;
    this.serverSays = said;
    const was = this.phase;
    if (was === "reading" || was === "thinking" || was === "answering") {
      this.phase =
        said.phase === "reasoning"
          ? "thinking"
          : said.phase === "writing" || said.phase === "calling"
            ? "answering"
            : "reading";
    }
    // A beat that says nothing new draws nothing.
    if (
      this.phase !== was ||
      before?.phase !== said.phase ||
      before.position !== said.position ||
      before.modelAhead !== said.modelAhead ||
      before.pieces !== said.pieces
    ) {
      this.postState();
    }
  }

  /** The server's own sentence for the phase line, or `undefined` for the panel's usual word. */
  private serverSentence(): string | undefined {
    // Lot R8 (D-153): whatever the panel's phase, the step waits for the desktop application.
    if (this.desktopWait) {
      return SERVER_PANEL.desktopFirst;
    }
    const said = this.serverSays;
    if (
      said === undefined ||
      (this.phase !== "reading" && this.phase !== "thinking" && this.phase !== "answering")
    ) {
      return undefined;
    }
    switch (said.phase) {
      case "queued":
        return describeInLine(said.position);
      case "loading":
        return SERVER_PANEL.loading;
      case "reading":
        return (said.modelAhead ?? 0) > 0 ? describeWaitingModel(said.modelAhead ?? 0) : undefined;
      case "calling":
        return describeWritingChange(said.pieces);
      default:
        return undefined;
    }
  }

  /** The line as the server describes it now, read once for all the tabs. */
  private lineStatus(options: ClientOptions, signal: AbortSignal) {
    return this.line.readStatus(
      () => getStatus(options, signal),
      this.host.clock(),
      this.statusEveryMs,
    );
  }

  /** The silence limit of a request that may wait in a line without a word: longer by its wait. */
  private async withLineWait(options: ClientOptions, signal: AbortSignal): Promise<ClientOptions> {
    const wait = (await this.lineStatus(options, signal))?.waitSeconds;
    return wait === undefined
      ? options
      : { ...options, timeoutSeconds: options.timeoutSeconds + wait };
  }

  /**
   * While the request has had no word (a server with a line and no phases), reads the line and
   * says "Waiting in line" when this workstation has a request in it. Returns what ends it.
   */
  private watchLine(
    options: ClientOptions,
    signal: AbortSignal,
    started: () => boolean,
  ): () => void {
    let over = false;
    const timer = setInterval(() => {
      if (over || started() || signal.aborted) {
        return;
      }
      void this.lineStatus(options, signal).then((status) => {
        if (over || started() || signal.aborted) {
          return;
        }
        const waits = (status?.ownWaiting ?? 0) > 0;
        if (waits !== (this.serverSays?.phase === "queued")) {
          this.serverSays = waits ? { phase: "queued" } : undefined;
          this.postState();
        }
      });
    }, this.statusEveryMs);
    return () => {
      over = true;
      clearInterval(timer);
    };
  }

  /**
   * One request of a step, sent again when the engine failed it (Lot P2d, D-050; by the kind of
   * the failure since Lot P2r): at once, or after a pause when the engine's runner stopped or ran
   * out of memory; never for a failure that cannot pass by sending the same request again. When
   * the resends all failed, the step is tried again after a pause, at most `MAX_RETRIES` times.
   * No tool of a failed answer ever runs, so only the answer changes.
   */
  private async sendWithResends(
    options: ClientOptions,
    conversation: Conversation,
    answer: AssistantTurn | undefined,
    model: string,
    controller: AbortController,
    built: BuiltRequest,
    step: number | undefined,
    memory: ProjectMemory | undefined,
    vision: boolean,
  ): Promise<ChatResult> {
    const body = built.body;
    const counts = imageCounts(body);
    this.noteLeftOut(conversation, body, vision);
    const chars = requestChars(body);
    const given = reasoningChars(body);
    const mode = this.messageMode(conversation);
    // Lot P2f: how many references of the newest message the request carries, as counts only.
    const newestUser = [...conversation.turns].reverse().find((turn) => turn.role === "user");
    const referred = mentionCounts(newestUser?.role === "user" ? newestUser.mentions : undefined);
    // Lot P2g: the editor's context of the newest message, as counts only.
    const context = contextCounts(newestUser?.role === "user" ? newestUser.mentions : undefined);
    const extra = {
      ...(step === undefined ? {} : { step }),
      ...(referred === undefined
        ? {}
        : {
            mentions: referred.mentions,
            mentionChars: referred.chars,
            mentionPointers: referred.pointers,
          }),
      ...(context === undefined
        ? {}
        : {
            ...(context.selection === 0 ? {} : { selection: context.selection }),
            ...(context.openFile === 0 ? {} : { openFile: context.openFile }),
            contextChars: context.chars,
          }),
      // Lot P2t: the mode of the message, when it is not `manual`.
      ...(step === undefined || mode === "manual" ? {} : { mode }),
      ...(counts.images === 0 ? {} : { images: counts.images, imageBytes: counts.bytes }),
      ...(built.masked === 0 ? {} : { masked: built.masked }),
      ...(memory === undefined ? {} : { memory: memory.text.length }),
      // Lot P8b (D-094): how many skills the request offered, never their names.
      ...(step === undefined ||
      this.offeredSkills().length === 0 ||
      !JSON.stringify(body.tools ?? []).includes(`"name":"${USE_SKILL}"`)
        ? {}
        : { skills: this.offeredSkills().length }),
      // Lot P3 (D-060 (4)): that a role is in force, never which.
      ...(this.roleOf(conversation) === undefined ? {} : { role: 1 }),
      // Lot P3 (D-061): the answers' language when it is not English, as a short code.
      ...(this.answerLanguage === DEFAULT_ANSWER_LANGUAGE
        ? {}
        : { language: answerLanguageCode(this.answerLanguage) }),
      ...(step === undefined || latestSummary(conversation) === undefined
        ? {}
        : { summarised: latestSummary(conversation)?.turns }),
      ...(given === 0 ? {} : { reasoningSent: given }),
      // Lot P2w: the ladder's highest rung, the arguments left out, and a hand-over in place.
      ...(built.rung === undefined ? {} : { rung: built.rung }),
      ...(built.argumentsMasked === undefined || built.argumentsMasked === 0
        ? {}
        : { argsMasked: built.argumentsMasked }),
      ...(step === undefined || !isHandOver(answer?.stepsSummary?.text)
        ? {}
        : { fresh: answer?.stepsSummary?.rounds }),
    };
    const written = answer?.text ?? "";
    let resend = 0;
    let retry = 0;
    // Lot P4a (D-064): the conversation's reasoning level, named on each request of a step (never
    // on a summary) until the server refuses it.
    let level = this.effortFor(conversation, model);
    // Lot R6 (D-151): the one other way a request goes again after its reasoning was cut: `level`
    // the card's lowest level, else the line and the resend's temperature.
    let cut: { level?: string } | undefined;
    let cutTried = false;
    for (;;) {
      let thinking = false;
      let texted = false;
      this.liveReasoning = "";
      const cutNow = cut;
      cut = undefined;
      const label =
        cutNow !== undefined
          ? { resend: resend + 1 }
          : retry > 0
            ? { retry }
            : resend > 0
              ? { resend }
              : {};
      const sentLevel = cutNow?.level ?? level;
      const levelled = sentLevel === undefined ? body : { ...body, reasoning_effort: sentLevel };
      // Lot P8a: the request's log line waits for the answer's end, which may be a lost call.
      let logged: CallRecord | undefined;
      let result = await this.send(
        options,
        cutNow !== undefined && cutNow.level === undefined
          ? {
              ...levelled,
              temperature: RESEND_TEMPERATURE,
              messages: [...levelled.messages, { role: "user", content: CUT_REASONING_LINE }],
            }
          : resend === 0
            ? levelled
            : { ...levelled, temperature: RESEND_TEMPERATURE },
        {
          onFirstEvent: () => {
            this.phase = "answering";
            this.postAnswer(conversation);
          },
          onText: (delta) => {
            if (answer !== undefined) {
              answer.text += delta;
            }
            if (!texted && thinking) {
              this.phase = "answering";
            }
            texted = true;
            this.liveReasoning = "";
            this.scheduleAnswer(conversation);
            this.scheduleSave(conversation);
          },
          // Lot P2r: the model reasons before it writes: the phase says so. Lot P2s: with the
          // full display, its newest lines go to the panel too (never to the log).
          onReasoning: (delta) => {
            if (!texted && this.progress() === "full") {
              this.liveReasoning = liveTail(this.liveReasoning + delta);
            }
            if (!texted && !thinking) {
              thinking = true;
              this.phase = "thinking";
              this.postAnswer(conversation);
            } else if (!texted && this.progress() === "full") {
              this.scheduleAnswer(conversation);
            }
          },
          // Lot R8 (D-153): the desktop application stopped this request, which goes again: the
          // half text and the half reasoning it showed go, so nothing is shown twice.
          onDropped: () => {
            this.clearTimers();
            if (answer !== undefined) {
              answer.text = written;
            }
            thinking = false;
            texted = false;
            this.liveReasoning = "";
            this.save(conversation);
            this.phase = "reading";
            this.since = this.host.clock();
            this.postAnswer(conversation);
          },
        },
        controller.signal,
        (record) => {
          logged = record;
        },
        () => this.host.clock(),
      );
      // Lot P8a (D-092): a tool call the engine lost, arrived as the whole final answer (the
      // server's section 13.3), is an engine failure: never shown, never given back, never run;
      // the step goes again by the usual rule.
      const lost =
        answer !== undefined &&
        result.outcome === "complete" &&
        (result.toolCalls ?? []).length === 0 &&
        isLostToolCall(
          answer.text.slice(written.length),
          result.finish,
          offeredTools(body.tools),
          askedText(conversation),
        );
      if (logged !== undefined) {
        this.host.log({
          ...logged,
          ...extra,
          ...label,
          ...(sentLevel === undefined ? {} : { effort: sentLevel }),
          ...(lost ? { lostCall: 1 } : {}),
        });
        logged = undefined;
      }
      if (lost && answer !== undefined) {
        answer.text = written;
        result = {
          ...result,
          outcome: "failed",
          code: "provider_error",
          reason: "tool_call_parse",
        };
      }
      // Lot P4f: where this request's time went, added to the answer's.
      if (answer !== undefined && result.timings !== undefined) {
        answer.timings = addTimings(answer.timings, result.timings);
      }
      // Lot P4a: a level the server refuses (`invalid_request`, its field `reasoning_effort`, which
      // the stream's reader does not keep) is dropped from the conversation, said once, and the
      // same request goes again without it, once; a second refusal is another failure.
      if (
        sentLevel !== undefined &&
        cutNow === undefined &&
        result.outcome === "failed" &&
        result.code === "invalid_request" &&
        !controller.signal.aborted
      ) {
        level = undefined;
        delete conversation.effort;
        this.notice = MODEL_PANEL.effortRefused;
        this.save(conversation);
        this.postState();
        continue;
      }
      // Lot R6 (D-151): a reasoning cut with no answer would be cut again by the same request
      // (`NOT_RESENT_REASONS`); it goes again once, another way.
      if (
        this.retryCutReasoning &&
        !cutTried &&
        result.outcome === "failed" &&
        result.reason === "cut_reasoning" &&
        !controller.signal.aborted
      ) {
        cutTried = true;
        // The level in force was the one sent, else the card's default: the lowest level is
        // another way only when it is not that one.
        const lowest = this.levelsFor(model)?.[0];
        const inForce = sentLevel ?? this.reasoningCards.get(model)?.default;
        cut = lowest !== undefined && lowest !== inForce ? { level: lowest } : {};
        this.clearTimers();
        if (answer !== undefined) {
          answer.text = written;
          answer.resends = (answer.resends ?? 0) + 1;
        }
        this.save(conversation);
        this.phase = "reading";
        this.since = this.host.clock();
        this.postState();
        continue;
      }
      const kind = resendKind(result, (answer?.steps?.length ?? 0) > 0);
      const exhausted = resend >= MAX_RESENDS;
      if (controller.signal.aborted || kind === "never" || (exhausted && retry >= MAX_RETRIES)) {
        this.noteUsage(conversation, model, chars, result.promptTokens);
        return result;
      }
      // The words of the failed attempt are removed (its reasoning went with its result); the
      // panel says the request goes again.
      this.clearTimers();
      if (answer !== undefined) {
        answer.text = written;
        // Lot P4f: a lost connection is not a failure of the engine: it has its own sentence. Lot
        // P8e (D-099): so are a stream cut before its end and a server that went away (D-064).
        if (result.code !== undefined && LOST_CONNECTION_CODES.has(result.code)) {
          this.notice = SERVER_PANEL.silentResent;
        } else if (exhausted) {
          answer.retries = (answer.retries ?? 0) + 1;
        } else {
          answer.resends = (answer.resends ?? 0) + 1;
        }
      }
      this.save(conversation);
      const wait = exhausted
        ? (this.pauses.retryMs[retry] ?? 0)
        : kind === "after_pause"
          ? this.pauses.resendMs
          : 0;
      // A new try of the step is one request: a failure of it is again past the resends.
      if (exhausted) {
        retry += 1;
      } else {
        resend += 1;
      }
      if (wait > 0 && !(await this.pause(wait, controller))) {
        this.noteUsage(conversation, model, chars, result.promptTokens);
        return { ...result, outcome: "stopped", code: "cancelled", phase: "answering" };
      }
      this.phase = "reading";
      this.since = this.host.clock();
      this.postState();
    }
  }

  /**
   * Waits `ms` before a request goes again (Lot P2r), shown as the phase `pause` with the time
   * left; Stop cuts it short. Returns whether the wait ran to its end.
   */
  private async pause(ms: number, controller: AbortController): Promise<boolean> {
    this.phase = "pause";
    this.since = this.host.clock();
    this.until = Date.now() + ms;
    this.postState();
    await this.sleep(ms, controller.signal);
    this.until = undefined;
    return !controller.signal.aborted;
  }

  /**
   * Asks the chosen model for a summary of the open answer's first `rounds` steps (Lot P2r), one
   * request sent once, and keeps it on the answer. Returns the request's result when Stop ended
   * it; a failure or an empty answer leaves the answer as it was.
   */
  private async summariseSteps(
    options: ClientOptions,
    conversation: Conversation,
    answer: AssistantTurn,
    model: string,
    controller: AbortController,
    rounds: number,
  ): Promise<ChatResult | undefined> {
    this.phase = "summary";
    this.since = this.host.clock();
    this.postState();
    const question = conversation.turns[conversation.turns.length - 2];
    let text = "";
    const result = await this.send(
      options,
      stepsSummaryRequestBody(
        question?.role === "user" ? question.text : "",
        answer,
        model,
        rounds,
        this.requestLimitChars(model),
      ),
      {
        onFirstEvent: () => undefined,
        onText: (delta) => {
          text += delta;
        },
        // Lot R8 (D-153): a request the desktop application stopped goes again from nothing.
        onDropped: () => {
          text = "";
        },
      },
      controller.signal,
      (record) => this.host.log({ ...record, stepsSummary: rounds }),
      () => this.host.clock(),
    );
    if (result.timings !== undefined) {
      answer.timings = addTimings(answer.timings, result.timings);
    }
    this.phase = "reading";
    this.postState();
    // Lot P4l: a server without a licence ends the answer here: no other request follows it.
    if (result.outcome === "stopped" || result.code === "licence_required") {
      return result;
    }
    const summary = text.trim().slice(0, MAX_SUMMARY_CHARS);
    if (result.outcome === "complete" && summary !== "") {
      // Lot P2w: a summary that replaces a hand-over keeps saying the work went on in a fresh window.
      const lead = isHandOver(answer.stepsSummary?.text) ? `${HANDOVER_LEAD}\n` : "";
      answer.stepsSummary = { text: `${lead}${summary}`, rounds };
      this.save(conversation);
    }
    return undefined;
  }

  /**
   * The turns a summary should cover before this step's request (Lot P2d), or `undefined` for
   * none: at the first step of a message when the request would hold more than `SUMMARY_SHARE` of
   * the limit, later only when masking could not keep it under the limit; never twice for one
   * answer, and only when the turns before the newest `KEEP_EXCHANGES` exchanges hold something
   * the newest summary does not cover.
   */
  private summaryWanted(
    conversation: Conversation,
    answer: AssistantTurn | undefined,
    step: number,
    chars: number,
    limit: number,
  ): number | undefined {
    if (answer === undefined || answer.summary !== undefined) {
      return undefined;
    }
    if (chars <= (step === 1 ? SUMMARY_SHARE * limit : limit)) {
      return undefined;
    }
    return summaryCut(conversation, conversation.turns.length - 2, KEEP_EXCHANGES);
  }

  /**
   * Asks the chosen model for a summary of the turns before `cut` (Lot P2d), one request sent once,
   * and keeps it on the open answer. Returns the request's result when Stop ended it (the loop
   * ends there); a failure or an empty answer leaves the conversation as it was.
   */
  private async summarise(
    options: ClientOptions,
    conversation: Conversation,
    answer: AssistantTurn | undefined,
    model: string,
    controller: AbortController,
    cut: number,
  ): Promise<ChatResult | undefined> {
    this.phase = "summary";
    this.since = this.host.clock();
    this.postState();
    let text = "";
    const result = await this.send(
      options,
      summaryRequestBody(conversation, model, cut, this.requestLimitChars(model)),
      {
        onFirstEvent: () => undefined,
        onText: (delta) => {
          text += delta;
        },
        // Lot R8 (D-153): a request the desktop application stopped goes again from nothing.
        onDropped: () => {
          text = "";
        },
      },
      controller.signal,
      (record) => this.host.log({ ...record, summary: cut }),
      () => this.host.clock(),
    );
    if (answer !== undefined && result.timings !== undefined) {
      answer.timings = addTimings(answer.timings, result.timings);
    }
    this.phase = "reading";
    this.postState();
    // Lot P4l: a server without a licence ends the answer here: no other request follows it.
    if (result.outcome === "stopped" || result.code === "licence_required") {
      return result;
    }
    const summary = text.trim().slice(0, MAX_SUMMARY_CHARS);
    if (result.outcome === "complete" && summary !== "" && answer !== undefined) {
      answer.summary = { text: summary, turns: cut };
      this.save(conversation);
    }
    return undefined;
  }

  /**
   * The share of its model's window a conversation's last request used, in percent (Lot P2b): the
   * step measured last in this window, else the newest answer whose prompt tokens were saved.
   * `undefined` when nothing was measured or the model's window is not known.
   */
  private fillOf(conversation: Conversation): number | undefined {
    if (this.fill?.conversationId === conversation.id) {
      return this.fill.percent;
    }
    for (let index = conversation.turns.length - 1; index >= 0; index -= 1) {
      const turn = conversation.turns[index];
      if (turn?.role === "assistant" && turn.promptTokens !== undefined && turn.promptTokens > 0) {
        const window = this.windows.get(turn.model);
        return window === undefined ? undefined : Math.round((turn.promptTokens / window) * 100);
      }
    }
    return undefined;
  }

  /** The chosen model's window in tokens, or a cautious default when the server did not say. */
  private windowOf(model: string): number {
    return this.windows.get(model) ?? DEFAULT_WINDOW_TOKENS;
  }

  /**
   * The most characters a request of the agent loop should hold (Lot P2b): below the server's
   * certain-overflow guard (2 characters per token) with room for the answer, and below a share of
   * the window in real tokens, at the characters per token measured on this conversation.
   */
  private requestLimitChars(model: string): number {
    const window = this.windowOf(model);
    const ratio = this.ratios.get(this.current.id) ?? DEFAULT_CHARS_PER_TOKEN;
    return Math.floor(
      Math.min(GUARD_SHARE * GUARD_CHARS_PER_TOKEN * window, FILL_SHARE * ratio * window),
    );
  }

  /**
   * Lot P2w (D-056): the most characters one call's arguments may hold for the chosen model: an
   * eighth of its window at the guard's ratio, a quarter for an edit that creates a file.
   */
  private callLimitChars(model: string, create: boolean): number {
    return Math.floor(
      (this.windowOf(model) * GUARD_CHARS_PER_TOKEN) / (create ? CREATE_SHARE : CALL_SHARE),
    );
  }

  /**
   * Lot P2w (D-056): the bound a call's arguments exceed, or `undefined` when the call is within
   * proportion. An edit with an empty `old_text` creates a file and gets the larger bound.
   */
  private oversized(model: string, call: RawToolCall): number | undefined {
    let create = false;
    if (call.name === "propose_edit") {
      try {
        const parsed = JSON.parse(call.arguments) as unknown;
        create =
          typeof parsed === "object" &&
          parsed !== null &&
          (parsed as Record<string, unknown>)["old_text"] === "";
      } catch {
        create = false;
      }
    }
    const limit = this.callLimitChars(model, create);
    return call.arguments.length > limit ? limit : undefined;
  }

  /** The longest tool result for the chosen model (Lot P2b): a quarter of its window. */
  private resultLimitChars(model: string): number {
    return Math.floor((this.windowOf(model) * GUARD_CHARS_PER_TOKEN) / 4);
  }

  /**
   * The longest result of one call of a step of `calls` calls (Lot P2d): a step's results share
   * `STEP_RESULT_SHARE` results' worth of the window (each never more than one result's share),
   * so that a step of many calls cannot fill the window by itself, which masking cannot help
   * because the newest step is always sent whole.
   */
  private stepResultLimitChars(model: string, calls: number): number {
    const one = this.resultLimitChars(model);
    const sharing = Math.min(Math.max(1, calls), MAX_CALLS_PER_STEP);
    return Math.min(one, Math.floor((STEP_RESULT_SHARE * one) / sharing));
  }

  /** What a step's usage teaches: the characters per token, and the window's fill to show. */
  private noteUsage(
    conversation: Conversation,
    model: string,
    chars: number,
    promptTokens: number | undefined,
  ): void {
    if (promptTokens === undefined || promptTokens <= 0) {
      return;
    }
    const ratio = Math.min(
      MAX_CHARS_PER_TOKEN,
      Math.max(MIN_CHARS_PER_TOKEN, chars / promptTokens),
    );
    this.ratios.set(conversation.id, ratio);
    this.fill = {
      conversationId: conversation.id,
      percent: Math.round((promptTokens / this.windowOf(model)) * 100),
    };
  }

  /** The agent loop of one message: steps, tool calls, changes waiting for the user. */
  private runLoop(
    options: ClientOptions,
    conversation: Conversation,
    answer: AssistantTurn | undefined,
    model: string,
    controller: AbortController,
  ): Promise<AgentEnd> {
    const workspace = this.host.workspace as SessionWorkspace;
    const signal = controller.signal;
    // The calls of the current step; a model may repeat an id, so a call is found in order.
    let current: ToolStep[] = [];
    // Lot P2t: the message's mode, why an edit of this step waited, and the edits applied (by
    // call id), whose undo is kept once their outcome is recorded.
    const mode = this.messageMode(conversation);
    const risks = new Map<string, EditRisk>();
    // Lot P3: a call to a tool the role does not allow is refused, as one the mode removed.
    const roleAllowed = this.roleAllowed(conversation);
    // Lot P7f: a call's records (a rename has one for each file), and whether they are parts.
    const applied = new Map<string, { edits: AppliedEdit[]; parts: boolean }>();
    // Lot P7l (D-120): the edits applied in the open step, for its hooks once its calls ended.
    let stepEdits: StepEdit[] = [];
    const hooksAfterStep = async (): Promise<void> => {
      const done = stepEdits;
      stepEdits = [];
      if (done.length > 0 && mode !== "plan" && !signal.aborted) {
        await this.runHooks(conversation, done, signal);
      }
    };
    const filesTool = this.filesTool(mode);
    // Lot P6c: the calculations of this answer (once refused as busy, never asked again in it).
    const lastAsked = [...conversation.turns].reverse().find((turn) => turn.role === "user");
    const computeTable =
      workspace.tables === undefined
        ? undefined
        : tableDesk(
            workspace.tables,
            lastAsked?.role === "user" ? lastAsked.text : "",
            this.tableLanguage,
          );
    // Lot M1 (D-137): the steps of the answer before the correction step, so the count goes on.
    let offset = 0;
    const driver: AgentDriver = {
      send: async (given) => {
        const step = given + offset;
        // Lot P7l (D-120): the step's hooks run once its calls ended, before the next request,
        // so that the model reads their line in the result of the step's last edit.
        if (step > 1) {
          await hooksAfterStep();
        }
        // Lot P4d (D-068): the messages queued while the step's tools ran join the answer now,
        // after their results, before the next request (the reference's rule).
        if (step > 1) {
          this.joinQueued(conversation, answer);
        }
        if (step > 1) {
          this.phase = "reading";
          this.since = this.host.clock();
          this.beginStep();
          this.postState();
        }
        // Lot M3, step 0 (D-139): the mission state says which of its files are still to create.
        await this.noteMissionFiles(conversation);
        return this.sendStep(options, conversation, answer, model, controller, step);
      },
      recordCalls: (calls, reasoning) => {
        this.clearTimers();
        current = recordCalls(conversation, calls, reasoning, this.stepElapsed());
        this.liveReasoning = "";
        this.save(conversation);
      },
      runCall: async (call: RawToolCall): Promise<ToolOutcome> => {
        this.phase = "tool";
        this.postState();
        const started = this.host.clock();
        const waitedBefore = this.waited;
        // Lot P2d: the calls of one step share a part of the window, and at most
        // `MAX_CALLS_PER_STEP` of them run; the model makes the others in its next step.
        const position = current.filter((step) => step.status !== undefined).length;
        // Lot P2w: a call out of proportion with the window is refused before it runs.
        const bound = this.oversized(model, call);
        // Lot P7j (D-115): a tool of another program the request offered; any other name so
        // shaped is an unknown tool.
        const foreign = isForeignName(call.name)
          ? this.foreignOffers.find((offer) => offer.name === call.name)
          : undefined;
        // Lot P5b: what `read_file` reads is noted, so that a file changed since is known.
        const noting = Object.assign(Object.create(workspace.fs) as WorkspaceFs, {
          readFile: async (target: string): Promise<Uint8Array> => {
            const bytes = await workspace.fs.readFile(target);
            this.knownFiles.set(`${conversation.id}\n${target}`, digestOfBytes(bytes));
            return bytes;
          },
        });
        const outcome: ToolOutcome =
          position >= MAX_CALLS_PER_STEP
            ? {
                status: "failed",
                result: tooManyCallsResult(MAX_CALLS_PER_STEP),
                note: TOOL_NOTES.reason("too_many_calls"),
                reason: "too_many_calls",
              }
            : bound !== undefined
              ? {
                  status: "failed",
                  result: oversizedCallResult(
                    call.name,
                    call.arguments.length,
                    bound,
                    this.wholeFileEdits,
                  ),
                  note: TOOL_NOTES.reason("call_too_large"),
                  reason: "call_too_large",
                }
              : // Lot M4: a requirement may be finished alike in each of its attempts.
                call.name !== FINISH_REQUIREMENT &&
                  timesCalled(answer, call, this.repeatsAfterNextStep) >= REPEAT_LIMIT
                ? {
                    status: "failed",
                    result: REPEATED_RESULT,
                    note: TOOL_NOTES.reason("repeated_call"),
                    reason: "repeated_call",
                  }
                : foreign !== undefined
                  ? await this.runForeign(
                      call,
                      foreign,
                      conversation,
                      this.stepResultLimitChars(model, current.length),
                      signal,
                    )
                  : call.name === FINISH_REQUIREMENT && this.focus?.requirement !== undefined
                    ? this.finishRequirement(call.arguments)
                    : await runToolCall(call.name, call.arguments, {
                        fs: call.name === "read_file" ? noting : workspace.fs,
                        roots: workspace.roots(),
                        ...(this.refuseLeftOutText ? { refuseLeftOutText: true } : {}),
                        ...(this.inventedLeftOutText ? { inventedLeftOutText: true } : {}),
                        ...(this.sameTextsAdvice ? { sameTextsAdvice: true } : {}),
                        ...(this.wholeFileEdits ? { wholeFileEdits: true } : {}),
                        proposeEdit: async (proposal) => {
                          // Lot M3 (D-139): a step of "fails before, passes after" refuses the file.
                          const refused = this.stepRefused(proposal.display);
                          if (refused !== undefined) {
                            return refused;
                          }
                          const decision = await this.decideEdit(
                            call.id,
                            proposal,
                            signal,
                            mode,
                            conversation,
                            risks,
                          );
                          // Lot P5c: after a review, the edit applied is what it left of it.
                          const edit =
                            typeof decision === "object"
                              ? reviewedEdit(proposal, decision.review)
                              : decision === "applied" || decision === "applied_at_once"
                                ? proposal
                                : undefined;
                          if (edit !== undefined) {
                            applied.set(call.id, { edits: [appliedEdit(edit)], parts: false });
                            // Lot P5b: the agent knows the file as its own edit left it.
                            await this.noteFile(conversation, proposal.absolute);
                            // Lot M3: what the mission's work changed, and in which step.
                            this.noteMissionChange(proposal.display, proposal.kind === "create");
                          }
                          return decision;
                        },
                        // Lot P7f (D-093): deleting, moving, renaming; never in Plan.
                        ...(filesTool
                          ? {
                              fileOperation: async (operation: FileOperation) => {
                                // Lot M3 (D-139): a step of the mission refuses these files too.
                                const refused = operationPaths(operation)
                                  .map((path) => this.stepRefused(path))
                                  .find((each) => each !== undefined);
                                if (refused !== undefined) {
                                  return refused;
                                }
                                const decision = await this.decideOperation(
                                  call.id,
                                  operation,
                                  signal,
                                  mode,
                                  risks,
                                );
                                if (decision === "applied" || decision === "applied_at_once") {
                                  const records = operationRecords(operation);
                                  if (records.length > 0) {
                                    applied.set(call.id, {
                                      edits: records,
                                      parts: operation.kind === "rename",
                                    });
                                  }
                                  for (const record of records) {
                                    if (record.kind !== "delete") {
                                      await this.noteFile(
                                        conversation,
                                        record.to ?? record.absolute,
                                      );
                                    }
                                  }
                                  // Lot M3: a move makes its new path, the old one changes.
                                  for (const path of operationPaths(operation)) {
                                    this.noteMissionChange(
                                      path,
                                      operation.kind === "move" && path === operation.toDisplay,
                                    );
                                  }
                                }
                                return decision;
                              },
                              ...(workspace.renameSymbol === undefined
                                ? {}
                                : { renameSymbol: workspace.renameSymbol.bind(workspace) }),
                              // Not offered by default (D-093): then an unknown tool.
                              renameTool: this.offerRename,
                            }
                          : {}),
                        ...(mode === "plan" ? { planMode: true } : {}),
                        ...(roleAllowed === undefined ? {} : { roleTools: roleAllowed }),
                        imageTool: this.visionModels.has(model),
                        maxResultChars: this.stepResultLimitChars(model, current.length),
                        ...(workspace.language === undefined
                          ? {}
                          : { language: workspace.language }),
                        ...(workspace.desktop === undefined ? {} : { desktop: workspace.desktop }),
                        ...(workspace.problems === undefined
                          ? {}
                          : { problems: workspace.problems, signal }),
                        // Lot P6c: given even when the tool was not offered (the application was
                        // closed), so that a call made anyway reads the true reason.
                        ...(computeTable === undefined
                          ? {}
                          : { computeTable, tableTool: this.tableLanguage !== undefined, signal }),
                        // Lot P7b: the copies this conversation opened, and the way to open one.
                        ...(workspace.repositories === undefined
                          ? {}
                          : {
                              repositories: {
                                folder: workspace.repositories.folder,
                                opened: openedIn(conversation),
                                ...(this.repositoriesTool()
                                  ? {
                                      open: (url: string) =>
                                        this.openRepository(
                                          call,
                                          current.find(
                                            (each) =>
                                              each.id === call.id && each.status === undefined,
                                          ),
                                          url,
                                          conversation,
                                          this.stepResultLimitChars(model, current.length),
                                          signal,
                                        ),
                                    }
                                  : {}),
                              },
                            }),
                        // Lot P7d: a web page, once the application read pages for this answer.
                        ...(this.webTool && workspace.web !== undefined
                          ? {
                              readWebPage: (url: string, part: number) =>
                                this.readWebPage(call, url, part, conversation, signal),
                            }
                          : {}),
                        // Lot P7k: a search, with the option, once the application read pages.
                        ...(this.searchTool() && workspace.web !== undefined
                          ? {
                              searchWeb: (query: string, site: SearchSite) =>
                                this.searchWeb(call, query, site, conversation, signal),
                            }
                          : {}),
                        // Lot P8b (D-094): the skills offered, those the conversation used (their
                        // files are read by `skills/<name>/...`), and the bound of a skill's text.
                        ...(this.offeredSkills().length === 0
                          ? {}
                          : {
                              skills: {
                                offered: this.offeredSkills(),
                                opened: skillsUsedIn(conversation, this.offeredSkills()),
                                maxChars: memoryLimitChars(
                                  this.windowOf(model),
                                  GUARD_CHARS_PER_TOKEN,
                                ),
                              },
                            }),
                        // Lot P5b: only where the terminal can run commands; otherwise the tool is
                        // unknown, as it was before.
                        ...(workspace.commands?.available() === true
                          ? {
                              runCommand: (command: string, background?: true) =>
                                // Lot R4 (D-149): the same command, nothing changed since it ended.
                                this.reusedRun(answer, command, background) ??
                                this.runCommand(
                                  call,
                                  current.find(
                                    (each) => each.id === call.id && each.status === undefined,
                                  ),
                                  command,
                                  mode,
                                  conversation,
                                  this.stepResultLimitChars(model, current.length),
                                  signal,
                                  background,
                                ),
                            }
                          : {}),
                        // Lot P7g: once a command of this conversation went to the background.
                        ...(this.background.of(conversation.id).length > 0
                          ? {
                              commandOutput: (number: number) =>
                                this.commandOutput(
                                  conversation,
                                  number,
                                  this.stepResultLimitChars(model, current.length),
                                ),
                            }
                          : {}),
                        // Lot P8f (D-100): a question with choices, in the modes chosen.
                        ...(this.questionsTool(mode)
                          ? {
                              askUser: (question: Question) =>
                                this.askUser(call.id, question, answer, current, signal),
                            }
                          : {}),
                      });
        // Lot P8g (D-102): the rules of the folder of a file read or changed go with the result,
        // once while they are in sight of the model.
        if (
          this.folderRules &&
          FOLDER_RULES_TOOLS.has(call.name) &&
          (outcome.status === "done" || outcome.status === "accepted")
        ) {
          const rules = await this.folderRulesOf(conversation, call.arguments, model, current);
          if (rules !== "") {
            outcome.result = `${outcome.result}\n\n${rules}`;
          }
        }
        // Lot P2s: the tool's time (without the user's wait) joins its step's time.
        addRoundTime(conversation, this.host.clock() - started - (this.waited - waitedBefore));
        this.host.log({
          call: "tool",
          durationMs: this.host.clock() - started,
          tool: toolNamesForLog([call.name])[0],
          outcome: outcome.status,
          reason: outcome.reason,
          via: outcome.source,
          ...(mode === "manual" ? {} : { mode }),
          ...(risks.has(call.id) ? { risk: risks.get(call.id) } : {}),
          ...(outcome.problems === undefined
            ? {}
            : { problems: outcome.problems.problems, errors: outcome.problems.errors }),
          ...(outcome.review ?? {}),
          ...(outcome.rerun === true ? { rerun: 1 } : {}),
        });
        return outcome;
      },
      recordOutcome: (call, outcome) => {
        const step = current.find(
          (candidate) => candidate.id === call.id && candidate.status === undefined,
        );
        if (step !== undefined) {
          step.result = outcome.result;
          step.status = outcome.status;
          step.note = outcome.note;
          // Lot P5b: how a command that started ended.
          if (outcome.command !== undefined) {
            step.command = outcome.command;
          }
          // Lot P6d: the changes of an accepted edit that the user refused in its review.
          if (outcome.review !== undefined && outcome.review.refused > 0) {
            step.refused = outcome.review.refused;
          }
          // Lot P6c: the figures of a calculation, for its card.
          if (outcome.table !== undefined) {
            step.table = outcome.table;
          }
          // Lot P8f: what the user answered to a question, for its card.
          if (outcome.answer !== undefined) {
            step.answer = savedAnswer(outcome.answer);
          }
          // Lot P2t: an edit the panel applied can be undone from its line in this session.
          const records = applied.get(call.id);
          applied.delete(call.id);
          const rounds = answer?.steps ?? [];
          if (records !== undefined && outcome.status === "accepted" && answer !== undefined) {
            const place = {
              turn: conversation.turns.indexOf(answer),
              round: rounds.length - 1,
              call: current.indexOf(step),
            };
            const key = undoKey(conversation.id, place.turn, place.round, place.call);
            this.keepUndo(key, records.edits);
            // Lot P2k: and saved with the conversation, so it survives a reload.
            this.recordCheckpoint(conversation, place, records.edits, records.parts);
            // Lot P7l: and given to the step's hooks.
            stepEdits.push({ key, place, edits: records.edits, parts: records.parts, step });
          }
          if (outcome.image !== undefined) {
            // The image goes to the model in a user message after this step's results.
            const name = nextImageName(conversation, outcome.image.mediaType);
            const data = Buffer.from(outcome.image.bytes).toString("base64");
            step.image = {
              name,
              mediaType: outcome.image.mediaType,
              bytes: outcome.image.bytes.length,
            };
            this.imageData.set(name, data);
            this.saveImage(conversation, name, data);
          }
        }
        this.phase = "tool";
        this.save(conversation);
        this.postState();
      },
    };
    // Lot M4 (D-140): a requirement's step ends once the model finished it with
    // `finish_requirement`: no request is sent after that call; the loop ends as at a final answer.
    const looping: AgentDriver = {
      ...driver,
      send: (given) =>
        this.focus?.finished !== undefined
          ? Promise.resolve({ outcome: "complete", phase: "answering", durationMs: 0 })
          : driver.send(given),
    };
    const run = (maxSteps: number): Promise<AgentEnd> =>
      runAgent(looping, signal, maxSteps).then(async (end) => {
        // Lot P7l: the edits of a step that was the last one (the step limit) still get their hooks.
        await hooksAfterStep();
        return end;
      });
    // Lot M3 (D-139): a running mission's steps and checks around the loop of M1.
    return this.loopWithMission(
      conversation,
      mode,
      signal,
      run,
      (steps) => {
        offset = steps;
      },
      model,
    );
  }

  // --- Lot M1 (D-137): the answer's claims against what the panel saw ----------------------------

  /**
   * The agent loop, then the claims check of its final answer: in Accept edits and Auto, an answer
   * whose claims the steps do not bear out is sent back once (`MAX_CLAIM_RETRIES`) with what the
   * panel saw, and the loop goes on; the last answer's faults are kept with it, for the line under
   * it. Manual and Plan only get the line.
   */
  private async loopWithClaims(
    conversation: Conversation,
    mode: Mode,
    signal: AbortSignal,
    run: (maxSteps: number) => Promise<AgentEnd>,
    continueFrom: (steps: number) => void,
    // Lot M3 (D-139): the steps left after a mission's test step.
    budget = MAX_STEPS,
    // Lot R6 (D-151): the stretch after a mission's return: whether the claims' correction was
    // already sent in this message (it is sent once a message), and the answer's text is new.
    earlier?: { corrected: boolean },
  ): Promise<AgentEnd> {
    let end = await run(budget);
    let faults = await this.claimsAtEnd(conversation, end, mode, signal);
    let corrected = false;
    if (
      faults.length > 0 &&
      earlier?.corrected !== true &&
      (mode === "edit" || mode === "auto") &&
      MAX_CLAIM_RETRIES > 0 &&
      end.steps < budget
    ) {
      const answer = pendingAnswer(conversation);
      recordCalls(conversation, [], end.last.reasoning, this.stepElapsed());
      const round = answer?.steps?.[answer.steps.length - 1];
      if (round !== undefined) {
        round.correction = correctionText(faults);
        round.claims = faults;
      }
      this.logClaims(faults, true);
      this.save(conversation);
      continueFrom(end.steps);
      const again = await run(budget - end.steps);
      end = {
        ...again,
        steps: end.steps + again.steps,
        toolsRan: end.toolsRan || again.toolsRan,
      };
      faults = await this.claimsAtEnd(conversation, end, mode, signal);
      corrected = true;
    }
    const answer = pendingAnswer(conversation);
    if (earlier !== undefined) {
      // The claims kept with the answer are those of its last text.
      corrected = corrected || earlier.corrected;
      if (answer !== undefined && faults.length === 0 && !corrected) {
        delete answer.claims;
      }
    }
    if (answer !== undefined && (faults.length > 0 || corrected)) {
      answer.claims = corrected ? { faults, corrected: 1 } : { faults };
    }
    if (faults.length > 0 || corrected) {
      this.logClaims(faults, false);
    }
    return end;
  }

  /** `call=claims`: the faults found, by level, and whether the answer was sent back. Counts only. */
  private logClaims(faults: readonly ClaimFault[], sentBack: boolean): void {
    this.host.log({
      call: "claims",
      durationMs: 0,
      contradicted: faults.filter(isContradiction).length,
      unproved: faults.filter((fault) => !isContradiction(fault)).length,
      ...(sentBack ? { corrected: 1 } : {}),
    });
  }

  /**
   * The faults of the open answer's final text, once its loop ended with a text: none after a
   * stop, a failure, the step limit or circles. Reads the files the text names and searches the
   * words it says are gone, within bounds; what cannot be read is not held against it.
   */
  private async claimsAtEnd(
    conversation: Conversation,
    end: AgentEnd,
    mode: Mode,
    signal: AbortSignal,
  ): Promise<ClaimFault[]> {
    const answer = pendingAnswer(conversation);
    if (
      answer === undefined ||
      signal.aborted ||
      end.outcome !== "complete" ||
      end.stepLimit ||
      end.circles === true ||
      answer.text.trim() === ""
    ) {
      return [];
    }
    const claims = readClaims(answer.text);
    if (!claimsAnything(claims)) {
      return [];
    }
    const earlier = conversation.turns.filter(
      (turn): turn is AssistantTurn => turn.role === "assistant" && turn !== answer,
    );
    const calls = (answer.steps ?? []).flatMap((round) => round.calls);
    const allCalls = [...earlier, answer].flatMap((turn) =>
      (turn.steps ?? []).flatMap((round) => round.calls),
    );
    // The whole conversation as one answer: a check after the last change of any answer counts.
    const merged: AssistantTurn = { ...answer, steps: [{ text: "", calls: allCalls }] };
    const checks: SeenChecks = {};
    for (const check of newestChecks(merged, this.backgroundEndsOf(), this.projectScripts)) {
      if (check.kind === "problems") {
        continue;
      }
      checks[check.kind] = seenCheck(check);
    }
    const workspace = this.host.workspace;
    const userText = userTexts(conversation).join("\n");
    return compareClaims(claims, {
      plan: mode === "plan",
      changes: calls.filter(isAppliedChange).length,
      changedBefore: earlier.some((turn) =>
        (turn.steps ?? []).some((round) => round.calls.some(isAppliedChange)),
      ),
      changedPaths: changedPathsOf(allCalls),
      otherCommands: calls.some(
        (call) =>
          call.name === RUN_COMMAND &&
          call.command !== undefined &&
          checkKindOf(targetOf(call.name, call.arguments), this.projectScripts) === undefined,
      ),
      checks,
      ...(workspace === undefined
        ? {}
        : {
            exists: await filesExist(
              workspace,
              claims.files.map((file) => file.path),
            ),
            remaining: await wordsLeft(workspace, claims.gone, userText, () => this.host.clock()),
          }),
    });
  }

  // --- Lot P7l (D-120): hooks, a command of the list that runs after each edit -----------------

  /**
   * The hooks after one step's applied edits: each marked command of the list, in its order, not
   * paused for this conversation, judged by the rules of a listed command, run in the terminal and
   * followed to its end (stopped after `hookLimitMs`). The files the edits touched are read before
   * and after: a file a hook changed is said to the model, and its change becomes part of the
   * edit's record, so that Undo and a rewind take back the edit and the hook's change together.
   * The model reads it all in the result of the step's last edit.
   */
  private async runHooks(
    conversation: Conversation,
    done: readonly StepEdit[],
    signal: AbortSignal,
  ): Promise<void> {
    const workspace = this.host.workspace;
    const runner = workspace?.commands;
    if (workspace === undefined || runner === undefined || this.host.hooksOff?.() === true) {
      return;
    }
    const hooks = hooksOf(this.listed()).filter(
      (hook) => !this.hookFailures.paused(conversation.id, hook.command),
    );
    const target = done[done.length - 1]?.step;
    if (hooks.length === 0 || target === undefined) {
      return;
    }
    // The files as the step's edits left them, and how the panel names them.
    const names = new Map<string, string>();
    for (const each of done) {
      for (const record of each.edits) {
        if (record.kind !== "delete") {
          names.set(record.to ?? record.absolute, record.toDisplay ?? record.display ?? "");
        }
      }
    }
    const afterEdits = new Map<string, string | undefined>();
    for (const at of names.keys()) {
      afterEdits.set(at, await this.readNow(at));
    }
    const now = new Map(afterEdits);
    const runs: HookRun[] = [];
    const shows: ((() => boolean) | undefined)[] = [];
    for (const hook of hooks) {
      if (signal.aborted) {
        break;
      }
      const started = this.host.clock();
      const { run, show } = await this.runHook(hook.command, runner, signal);
      for (const at of names.keys()) {
        const text = await this.readNow(at);
        if (text !== now.get(at)) {
          run.changed.push(names.get(at) || at);
          now.set(at, text);
        }
      }
      if (this.hookFailures.note(conversation.id, hook.command, run.end)) {
        run.paused = true;
      }
      runs.push(run);
      shows.push(show);
      this.host.log({
        call: "hook",
        durationMs: this.host.clock() - started,
        end: run.end,
        ...(run.code === undefined ? {} : { exit: run.code }),
        files: run.changed.length,
      });
    }
    if (runs.length === 0) {
      return;
    }
    // A file the hooks changed: its last record of the step takes the change.
    for (const [at, before] of afterEdits) {
      const after = now.get(at);
      if (before !== undefined && after !== undefined && after !== before) {
        this.foldHookChange(conversation, done, at, before, after);
        await this.noteFile(conversation, at);
      }
    }
    target.result = `${target.result ?? ""}\n\n${hookSection(runs)}`;
    this.hookShows.set(target, shows);
    for (const old of [...this.hookShows.keys()].slice(0, -MAX_HOOK_SHOWS)) {
      this.hookShows.delete(old);
    }
    this.save(conversation);
    this.postState();
  }

  /** One hook: judged, then run in the terminal once no other command of the window runs. */
  private async runHook(
    command: string,
    runner: CommandRunner,
    signal: AbortSignal,
  ): Promise<{ run: HookRun; show?: () => boolean }> {
    const workspace = this.host.workspace;
    const roots = workspace?.roots() ?? [];
    const folder = roots[0];
    const run = (end: HookRun["end"]): { run: HookRun } => ({
      run: { command, end, changed: [] },
    });
    if (
      workspace === undefined ||
      folder === undefined ||
      !runner.available() ||
      workspace.availability() !== "on"
    ) {
      return run("no_terminal");
    }
    // The rules of a listed command in Auto: what they ask or refuse, a hook does not run.
    const { judged } = await this.judge(command, "auto", folder, roots, runner);
    if (judged.verdict !== "allowed") {
      return run("refused");
    }
    const release = await this.commandTurns.take(signal);
    if (release === undefined) {
      return run("stopped");
    }
    this.hookRunning = true;
    this.phase = "tool";
    this.postState();
    try {
      const keeper = new OutputKeeper();
      let running: RunningCommand | undefined;
      try {
        running = await runner.start(command, folder, (piece) => keeper.add(piece), signal);
      } catch {
        running = undefined;
      }
      if (running === undefined) {
        return run(signal.aborted ? "stopped" : "no_terminal");
      }
      const said = await this.followHook(running, signal);
      const end =
        runner.windowsShell?.() === "powershell" ? powershellEnd(said, command, keeper) : said;
      const hookEnd = hookEndOf(end);
      return {
        run: {
          command,
          end: hookEnd,
          ...(end.kind === "exit" ? { code: end.code } : {}),
          output: keeper,
          changed: [],
        },
        ...(running.show === undefined ? {} : { show: running.show.bind(running) }),
      };
    } finally {
      this.hookRunning = false;
      release();
    }
  }

  /**
   * A hook's end: its own, or a stop when it runs too long or the user stops the answer. Lot M3
   * (D-139): a check of the verification engine follows the same way, with its own `limitMs`.
   */
  private followHook(
    running: RunningCommand,
    signal: AbortSignal,
    limitMs = this.hookLimitMs,
  ): Promise<CommandEnd> {
    return new Promise((resolve) => {
      let stopping = false;
      const stop = (kind: "timeout" | "stopped"): void => {
        if (stopping) {
          return;
        }
        stopping = true;
        clearTimeout(timer);
        signal.removeEventListener("abort", onAbort);
        void running
          .stop()
          .catch(() => false)
          .then((ended) => resolve({ kind, ended }));
      };
      const onAbort = (): void => stop("stopped");
      const timer = setTimeout(() => stop("timeout"), limitMs);
      signal.addEventListener("abort", onAbort);
      void running.ended.then((end) => {
        if (!stopping) {
          clearTimeout(timer);
          signal.removeEventListener("abort", onAbort);
          resolve(end);
        }
      });
      if (signal.aborted) {
        onAbort();
      }
    });
  }

  /**
   * The change a hook made to the file at `at` becomes part of the step's last record of that file,
   * in Undo's memory and in the saved checkpoints; a record that cannot take it is left as it was
   * (its Undo then says that the file changed since).
   */
  private foldHookChange(
    conversation: Conversation,
    done: readonly StepEdit[],
    at: string,
    afterEdit: string,
    afterHook: string,
  ): void {
    for (const each of [...done].reverse()) {
      let part = each.edits.length - 1;
      while (part >= 0 && (each.edits[part]?.to ?? each.edits[part]?.absolute) !== at) {
        part -= 1;
      }
      const record = each.edits[part];
      if (record === undefined) {
        continue;
      }
      const folded = withHookChange(record, afterEdit, afterHook);
      if (folded === undefined) {
        return;
      }
      const kept = this.undoable.get(each.key);
      const index = kept?.indexOf(record) ?? -1;
      if (kept !== undefined && index >= 0) {
        kept[index] = folded;
        this.undoChars += appliedEditChars(folded) - appliedEditChars(record);
      }
      each.edits[part] = folded;
      if (this.checkpoints.id === conversation.id) {
        const saved = this.checkpoints.edits.findIndex(
          (edit) =>
            editKey(conversation.id, edit) === each.key &&
            (edit.part ?? 0) === (each.parts ? part : 0),
        );
        if (saved >= 0) {
          if (keepable(folded)) {
            this.checkpoints.edits[saved] = {
              ...folded,
              ...each.place,
              ...(each.parts ? { part } : {}),
            };
            this.saveCheckpoints(conversation.id, this.checkpoints.edits);
          } else {
            this.dropCheckpoints(
              conversation,
              (edit) => editKey(conversation.id, edit) === each.key,
            );
          }
        }
      }
      return;
    }
  }

  private upsertSummary(conversation: Conversation): void {
    const summary = summaryOf(conversation);
    this.history = sortSummaries([
      summary,
      ...this.history.filter((entry) => entry.id !== summary.id),
    ]);
  }

  /** Saves in the background, in order; a failure is shown once and logged with its code. */
  private save(conversation: Conversation): void {
    const started = this.host.clock();
    this.saving = this.saving
      .then(() => this.host.store.save(conversation))
      .catch((error: unknown) => this.storeFailed(error, PANEL.saveFailed, started));
  }

  private storeFailed(error: unknown, sentence: string, started = this.host.clock()): void {
    const detail = error instanceof StoreError ? error.detail : undefined;
    this.host.log({ call: "store", durationMs: this.host.clock() - started, detail });
    this.notice = sentence;
    this.postState();
  }

  private scheduleAnswer(conversation: Conversation): void {
    this.answerTimer ??= setTimeout(() => {
      this.answerTimer = undefined;
      this.postAnswer(conversation);
    }, this.answerUpdateMs);
  }

  private scheduleSave(conversation: Conversation): void {
    this.saveTimer ??= setTimeout(() => {
      this.saveTimer = undefined;
      this.save(conversation);
    }, this.saveEveryMs);
  }

  private clearTimers(): void {
    clearTimeout(this.answerTimer);
    clearTimeout(this.saveTimer);
    this.answerTimer = undefined;
    this.saveTimer = undefined;
  }

  private postAnswer(conversation: Conversation): void {
    if (conversation !== this.current) {
      return;
    }
    const index = conversation.turns.length - 1;
    const turn = conversation.turns[index];
    if (turn !== undefined) {
      this.host.post({
        type: "answer",
        index,
        turn: viewTurn(turn, this.awaiting?.callId, this.viewContext()),
        phase: this.phase,
      });
    }
  }

  /**
   * What a turn's drawing depends on besides the turn (Lot P1): the name of the first workspace
   * folder, which relative paths start from, and what the server's model list says.
   */
  private viewContext(): ViewContext {
    const root = this.host.workspace?.roots()[0];
    const folder = root === undefined ? undefined : folderNameOf(root);
    const context: ViewContext = {
      maxWindows: this.serverFacts.maxWindows,
      conversationId: this.current.id,
      edition: this.edition,
    };
    if (folder !== undefined) {
      context.folder = folder;
    }
    if (this.serverFacts.stopAtEveryStage !== undefined) {
      context.stopAtEveryStage = this.serverFacts.stopAtEveryStage;
    }
    // Lot P2s: the lines of the reasoning that is coming, only while it comes and only in `full`.
    if (this.phase === "thinking" && this.liveReasoning !== "" && this.progress() === "full") {
      context.thinking = this.liveReasoning;
    }
    const command = this.cardView();
    if (command !== undefined) {
      context.command = command;
    }
    if (this.question !== undefined) {
      context.question = { callId: this.question.callId, ask: this.question.ask };
    }
    return context;
  }

  private postState(draft?: string): void {
    const awaitingCallId = this.awaiting?.callId;
    const context = this.viewContext();
    const turns = this.current.turns.map((turn) => viewTurn(turn, awaitingCallId, context));
    // Lot P2d: the last answer, stopped at the step limit or by the engine, offers Continue while
    // nothing runs.
    const last = turns[turns.length - 1];
    if (
      last?.role === "assistant" &&
      !this.busy &&
      canGoOn(this.current.turns[this.current.turns.length - 1])
    ) {
      last.canContinue = true;
    }
    this.markModes(turns);
    this.markCheckpoints(turns);
    this.markTextBack(turns);
    markUnopened(turns, this.current);
    markTablesMissing(turns, this.current);
    this.markChecks(turns);
    const state: ViewState = {
      conversationId: this.current.turns.length > 0 ? this.current.id : undefined,
      turns,
      phase: this.phase,
      since: this.since,
      ...(this.phase === "pause" && this.until !== undefined ? { until: this.until } : {}),
      models: [...this.models],
      model: this.model,
      history: this.history.map((entry) => ({ ...entry })),
      notice: this.notice ?? this.connectionNotice,
      draft,
    };
    // Lot P2s: less of the living answer when the user chose so; the word of the running tool.
    const progress = this.progress();
    if (progress !== "full") {
      state.progress = progress;
    }
    // Lot P5b: the commands that run without a question, or why this window runs none.
    const commands = this.host.workspace?.commands;
    if (commands !== undefined && this.model !== undefined && this.toolsFor(this.model)) {
      const listed = this.listed().map((entry) => entry.command);
      if (!commands.available()) {
        // Lot P6d: on Windows, what may block it and the other way, unless it is the one in use.
        state.commandsNote =
          this.host.platform === "win32" && commands.windowsShell?.() !== "bash"
            ? COMMAND_PANEL.noTerminalWindows
            : COMMAND_PANEL.noTerminal;
      } else if (listed.length > 0) {
        state.commandList = listed;
        // Lot P7l (D-120): which of them run after each edit, paused, or all off.
        const hooks = hooksOf(this.listed()).map((entry) => entry.command);
        if (hooks.length > 0) {
          state.hooks = hooks;
          const paused = this.hookFailures.pausedOf(this.current.id, hooks);
          if (paused.length > 0) {
            state.hooksPaused = paused;
          }
          if (this.host.hooksOff?.() === true) {
            state.hooksOff = true;
          }
        }
      }
    }
    // Lot P7g (D-091): the window's commands that run in the background.
    const background = this.backgroundView();
    if (background !== undefined) {
      state.background = background;
    }
    if (this.phase === "tool") {
      const activity = this.listing
        ? MISSION_PANEL.missionListing
        : this.checking !== undefined
          ? `${VERIFY_PANEL.checking} ${this.checking}`
          : this.hookRunning
            ? HOOK_PANEL.hookRunning
            : this.waitingForCommand
              ? COMMAND_PANEL.commandTurn
              : activityOf(this.current.turns[this.current.turns.length - 1]);
      if (activity !== undefined) {
        state.activity = activity;
      }
    }
    // Lot P4f: the server's own sentence while the request is with it.
    const server = this.serverSentence();
    if (server !== undefined) {
      state.server = server;
    }
    const toolsNote = this.toolsNote();
    if (toolsNote !== undefined) {
      state.toolsNote = toolsNote;
    }
    if (this.visionNow()) {
      state.vision = true;
    }
    if (this.pending.length > 0) {
      state.attachments = this.pending.map((image) => ({
        key: image.key,
        mediaType: image.mediaType,
      }));
    }
    const fill = this.fillOf(this.current);
    if (fill !== undefined) {
      state.contextFill = fill;
    }
    // Lot P2d: the memory file the agent reads, while the tools are on for the chosen model.
    if (this.memory !== undefined && this.model !== undefined && this.toolsFor(this.model)) {
      state.memoryNote = describeMemory(this.memory.file, this.memory.cut, this.memory.text.length);
    }
    // Lot P8g (D-102): the user's own rules, and whether they were cut to fit.
    if (this.userRules !== undefined && this.model !== undefined && this.toolsFor(this.model)) {
      const line = describeUserRules(this.userRules.cut);
      state.memoryNote = state.memoryNote === undefined ? line : `${line} ${state.memoryNote}`;
    }
    // Lot P8b (D-094): the skills the model may choose, and those left out, on the same line.
    const skills = this.skills;
    if (
      skills !== undefined &&
      skills.offered.length + skills.leftOut > 0 &&
      this.model !== undefined &&
      this.toolsFor(this.model)
    ) {
      const line = describeSkills(skills.offered.length, skills.leftOut);
      state.memoryNote = state.memoryNote === undefined ? line : `${state.memoryNote} ${line}`;
    }
    if (this.mode !== "manual") {
      state.mode = this.mode;
    }
    // Lot P4a: the tested range at the top of the model menu, and the chosen model's levels.
    if (this.range.length > 0) {
      // Lot R8 (D-153): the page needs no `also_first_for_gb`: the menu's order already says it.
      state.range = this.range.map(({ id, profileGb, rank }) => ({ id, profileGb, rank }));
    }
    const levels = this.levelsFor(this.model);
    if (levels !== undefined && this.model !== undefined) {
      const fallback = this.reasoningCards.get(this.model)?.default;
      const chosen = this.effortFor(this.current, this.model);
      state.effort = {
        levels,
        ...(fallback === undefined ? {} : { default: fallback }),
        ...(chosen === undefined ? {} : { chosen }),
      };
    }
    // Lot P2f: the references of the draft, by their metadata only.
    if (this.marks.length > 0) {
      state.mentions = this.marks.map((mark) => ({ ...mark }));
    }
    // Lot P2g: the pill of the editor's context that will go with the next message.
    if (this.editorView !== undefined) {
      state.editorContext = { ...this.editorView };
    }
    // Lot P3: the roles to choose from, and the open conversation's, when there are any.
    const roles = this.choosableRoles();
    if (roles.length > 0) {
      state.roles = roles.map((role) => ({
        id: role.id,
        name: role.name,
        description: role.description,
        ...(role.model !== undefined && this.models.includes(role.model)
          ? { model: role.model }
          : {}),
      }));
      const role = this.roleOf(this.current);
      if (role !== undefined) {
        state.role = role.id;
      }
    }
    // Lot P4d: the queue, the held message's line, and Escape's setting when it is off.
    const queued = this.current.queued ?? [];
    if (queued.length > 0) {
      state.queue = queued.map((entry) => entry.text);
    }
    if (this.held !== undefined) {
      state.held = this.held;
    }
    if (this.host.escapeStops?.() === false) {
      state.escapeStops = false;
    }
    // Lot P8i: VS Code draws a `mermaid` block itself; the page offers Open the Diagram.
    if (this.host.openDiagram !== undefined) {
      state.diagrams = true;
    }
    // Lot P5c: the files this conversation changed.
    if (this.files.length > 0) {
      state.files = this.filesView();
    }
    // Lot M2 (D-138): the card of the newest mission.
    const mission = this.missionView();
    if (mission !== undefined) {
      state.mission = mission;
    }
    this.postImages(state);
    this.host.post({ type: "state", state });
  }

  /**
   * Lot P8a (D-092): under each ended answer that changed files, what was checked after its last
   * change; **Check now** on the last one when it was not, while nothing runs. Made from the
   * steps each time, never saved.
   */
  private markChecks(turns: ViewTurn[]): void {
    const ends = this.backgroundEndsOf();
    turns.forEach((view, index) => {
      const answer = this.current.turns[index];
      if (view.role !== "assistant" || answer?.role !== "assistant" || answer.state === "pending") {
        return;
      }
      // Lot M1 (D-137): the claims the steps do not bear out, as they were when the answer ended.
      const faults = answer.claims?.faults ?? [];
      if (faults.length > 0) {
        view.claims = {
          line: describeClaims(faults),
          ...(faults.some(isContradiction) ? { contradicted: true as const } : {}),
        };
      }
      // Lot M1: P8a's line also under an answer that changed nothing, when it claims changes or
      // checks its steps do not bear out (a claim they bear out needs no line).
      // Lot M3 (D-139): the engine's runs count as checks of the mission's newest answer.
      const engine = this.engineChecksOf(index);
      const report =
        answerReport(answer, ends, this.projectScripts, false, engine) ??
        (answer.state === "complete" && faults.length > 0
          ? answerReport(answer, ends, this.projectScripts, true, engine)
          : undefined);
      if (report === undefined) {
        return;
      }
      view.check = {
        line: describeReport(report),
        verdict: report.verdict,
        ...(isUnchecked(report) && index === turns.length - 1 && !this.busy
          ? { checkNow: true as const }
          : {}),
      };
    });
  }

  /** Lot P8a: every end of a command in the background the open conversation holds. */
  private backgroundEndsOf(): BackgroundEnd[] {
    return this.current.turns.flatMap((turn) =>
      turn.role === "assistant" ? (turn.backgroundEnds ?? []) : [],
    );
  }

  /**
   * Lot P8a: what **Check now** sends: `/fix-tests`, with the project's own test command when one
   * is known (the last one the conversation ran, else `npm test` when `package.json` has a `test`
   * script), as the words after the command name it.
   */
  private checkNowText(): string {
    const ran = this.current.turns
      .flatMap((turn) => (turn.role === "assistant" ? (turn.steps ?? []) : []))
      .flatMap((round) => round.calls)
      .filter((call) => call.name === RUN_COMMAND && call.command !== undefined)
      .map((call) => targetOf(call.name, call.arguments))
      .filter((line) => checkKindOf(line, this.projectScripts) === "tests")
      .pop();
    const known =
      ran ??
      (this.projectScripts !== undefined && Object.hasOwn(this.projectScripts, "test")
        ? "npm test"
        : undefined);
    return known === undefined ? "/fix-tests" : `/fix-tests ${known}`;
  }

  /** Lot P8a: reads the scripts of the first folder's `package.json` again; draws when they changed. */
  private async readScripts(): Promise<void> {
    const workspace = this.host.workspace;
    const root = workspace?.roots()[0];
    let scripts: ProjectScripts | undefined;
    if (workspace !== undefined && root !== undefined) {
      try {
        const target = await resolvePath(workspace.fs, [root], "package.json");
        scripts = parseScripts((await readWorkspaceText(workspace.fs, target.absolute)).text);
      } catch {
        scripts = undefined;
      }
    }
    if (JSON.stringify(scripts) !== JSON.stringify(this.projectScripts)) {
      this.projectScripts = scripts;
      if (this.viewReady) {
        this.postState();
      }
    }
  }

  /**
   * Lot P4d (D-068): an answer whose message did not reach the model whole (its references or
   * selection cut or given as pointers because of their size, or the whole message refused as too
   * long) says so and offers the whole text back, while nothing runs.
   */
  private markTextBack(turns: ViewTurn[]): void {
    if (this.busy) {
      return;
    }
    // The last answer only: the line is about the message just sent, not every earlier one.
    turns.forEach((view, index) => {
      const answer = this.current.turns[index];
      const user = this.current.turns[index - 1];
      if (
        index !== turns.length - 1 ||
        view.role !== "assistant" ||
        answer?.role !== "assistant" ||
        user?.role !== "user"
      ) {
        return;
      }
      const refused = answer.state === "failed" && answer.code === "context_too_large";
      const cut = notWhole(user.mentions);
      if (!refused && cut === 0) {
        return;
      }
      view.textBack = {
        line: refused ? COMPOSER_PANEL.refused : COMPOSER_PANEL.notWhole(cut),
        turn: index - 1,
      };
    });
  }

  /**
   * Lot P2t: what the modes add to the drawn turns: why the change waiting waits, the Undo of
   * each applied edit and Undo all of an answer (while nothing runs), and the plan's choices.
   */
  private markModes(turns: ViewTurn[]): void {
    const risk = this.awaiting?.risk;
    const review = this.reviewView();
    // Lot P7f: an operation's own line joins the risk's.
    const operation = this.awaiting?.operation;
    const operationLine =
      operation?.kind === "delete" && !operation.kept
        ? FILE_OPERATION_NOTES.deleteNotKept
        : operation?.kind === "rename"
          ? FILE_OPERATION_NOTES.renameFiles(operation.files.map((file) => file.display))
          : undefined;
    const riskLine = [risk === undefined ? undefined : RISK_NOTES[risk], operationLine]
      .filter((line): line is string => line !== undefined)
      .join(" ");
    turns.forEach((view, turnIndex) => {
      if (view.role !== "assistant") {
        return;
      }
      let undoable = 0;
      (view.steps ?? []).forEach((round, roundIndex) => {
        round.calls.forEach((call, callIndex) => {
          if (call.status === "awaiting" && riskLine !== "") {
            call.risk = riskLine;
          }
          if (call.status === "awaiting" && review !== undefined && call.command === undefined) {
            call.review = review;
          }
          const key = undoKey(this.current.id, turnIndex, roundIndex, callIndex);
          if (!this.busy && this.undoable.has(key)) {
            call.undo = true;
            undoable += 1;
          }
          // Lot P7l (D-120): the hooks that ran after this edit, read from its result.
          if (call.status === "accepted") {
            const step = stepOfKey(this.current, key);
            const hooks = hooksInResult(step?.result);
            if (step !== undefined && hooks.length > 0) {
              const shows = this.hookShows.get(step);
              call.hooks = hooks.map((hook, index) => ({
                text: describeHook(hook),
                ...hook,
                ...(shows?.[index] === undefined ? {} : { show: true as const }),
              }));
            }
          }
        });
      });
      if (undoable > 1) {
        view.canUndoAll = true;
      }
    });
    const last = turns[turns.length - 1];
    if (last?.role === "assistant" && !this.busy && this.planChoicesNow()) {
      last.planChoices = true;
      if (this.host.workspace?.plans !== undefined) {
        last.planOpen = true;
      }
      // Lot P8f: once its document was opened, what Start and Ask for a new plan will send.
      const plan = this.planNow();
      if (plan !== undefined && (plan.edit !== undefined || plan.turn.planText !== undefined)) {
        const edit = plan.edit ?? { text: plan.turn.planText ?? plan.turn.text, comments: [] };
        last.planDocument = describePlanDocument(
          isChanged(plan.turn.text, edit.text),
          keptComments(edit.text, edit.comments).length,
        );
      }
    }
  }

  /**
   * Lot P8f (D-100): the plan of the last answer, its document's key, and what the user left in
   * that document (`undefined` while it was not opened in this window).
   */
  private planNow(): { turn: AssistantTurn; key: string; edit: PlanEdit | undefined } | undefined {
    const index = this.current.turns.length - 1;
    const turn = this.current.turns[index];
    if (turn?.role !== "assistant" || !this.planChoicesNow()) {
      return undefined;
    }
    const key = `${this.current.id}:${index}`;
    return { turn, key, edit: this.host.workspace?.plans?.read(key) };
  }

  /** Lot P8f: opens the last plan beside, as the user last changed it. */
  private async openPlan(): Promise<void> {
    const plan = this.planNow();
    const plans = this.host.workspace?.plans;
    if (plan === undefined || plans === undefined) {
      return;
    }
    const conversation = this.current;
    const { turn, key } = plan;
    await plans
      .show(key, plan.edit?.text ?? turn.planText ?? turn.text, () => {
        // The text as changed is kept with the answer; the comments only in the editor.
        const edit = plans.read(key);
        if (edit === undefined) {
          return;
        }
        const changed = isChanged(turn.text, edit.text);
        if (changed && turn.planText !== edit.text) {
          turn.planText = edit.text.slice(0, MAX_PLAN_CHARS);
          this.save(conversation);
        } else if (!changed && turn.planText !== undefined) {
          delete turn.planText;
          this.save(conversation);
        }
        if (conversation === this.current) {
          this.postState();
        }
      })
      .catch(() => undefined);
    this.postState();
  }

  /**
   * Lot P8f (D-100): the message that carries out the last plan (`start`), as the user left it in
   * its document, or asks for a new one from its comments (`revise`; `undefined`: nothing to send).
   * The document is closed once its message is made.
   */
  private async planMessage(action: "start" | "revise"): Promise<string | undefined> {
    const plan = this.planNow();
    if (plan === undefined) {
      return action === "start" ? CARRY_OUT_PLAN_TEXT : undefined;
    }
    const edit =
      plan.edit ??
      (plan.turn.planText === undefined ? undefined : { text: plan.turn.planText, comments: [] });
    const message =
      action === "start" ? startMessage(plan.turn.text, edit) : reviseMessage(plan.turn.text, edit);
    if (message !== undefined) {
      await this.host.workspace?.plans?.close(plan.key).catch(() => undefined);
    }
    return message;
  }

  /**
   * Lot P2k: what the menu at the right of each user's message offers while nothing runs (the
   * actions that put the code back only when the code changed after it, the summary only when
   * something before it is left to summarise), and the marker of a summary the user asked for.
   */
  private markCheckpoints(turns: ViewTurn[]): void {
    const conversation = this.current;
    const idle = !this.busy && !this.acting;
    // The newest answer that holds an edit still in its file: the code changed after any message
    // before it.
    let newestEdit = -1;
    if (idle) {
      conversation.turns.forEach((turn, index) => {
        if (
          turn.role === "assistant" &&
          (turn.steps ?? []).some((round) => round.calls.some(isAppliedEdit))
        ) {
          newestEdit = index;
        }
      });
    }
    const summary = latestSummary(conversation);
    turns.forEach((view, index) => {
      if (view.role !== "user") {
        return;
      }
      if (summary?.asked === true && summary.turns === index) {
        view.summarized = true;
      }
      if (idle) {
        view.menu = {
          ...(newestEdit > index ? { code: true as const } : {}),
          ...(commandRanAfter(conversation, index) ? { commands: true as const } : {}),
          ...(this.canSummarize(conversation, index) ? { summarize: true as const } : {}),
          // Lot P8g (D-102): Remember this, where the editor can show its box.
          ...(this.host.askRemember === undefined ? {} : { remember: true as const }),
        };
      }
    });
  }

  /**
   * Sends, before a state, the bytes of the images it shows that this webview does not have yet.
   * The webview forgets the images a state no longer shows, and so does this list.
   */
  private postImages(state: ViewState): void {
    const shown: ViewImage[] = [
      ...state.turns.flatMap((turn) => (turn.role === "user" ? (turn.images ?? []) : [])),
      ...(state.attachments ?? []),
    ];
    const wanted = new Set(shown.map((image) => image.key));
    const images: ImageData[] = [];
    for (const image of shown) {
      if (this.shownKeys.has(image.key)) {
        continue;
      }
      const data = this.imageDataOf(image.key);
      if (data !== undefined) {
        images.push({ key: image.key, mediaType: image.mediaType, data });
        this.shownKeys.add(image.key);
      }
    }
    for (const key of [...this.shownKeys]) {
      if (!wanted.has(key)) {
        this.shownKeys.delete(key);
      }
    }
    if (images.length > 0) {
      this.host.post({ type: "images", images });
    }
  }

  /** The bytes of an image by its key: one waiting in the composer, or one of this conversation. */
  private imageDataOf(key: string): string | undefined {
    const waiting = this.pending.find((image) => image.key === key);
    if (waiting !== undefined) {
      return waiting.data;
    }
    const prefix = `${this.current.id}:`;
    return key.startsWith(prefix) ? this.imageData.get(key.slice(prefix.length)) : undefined;
  }
}

/** Lot P7l (D-120): an edit applied in the open step, as Undo and the checkpoints keep it. */
interface StepEdit {
  key: string;
  place: { turn: number; round: number; call: number };
  edits: AppliedEdit[];
  parts: boolean;
  step: ToolStep;
}

/** Lot P7l: the steps whose hooks' terminals the panel can still show, the newest kept. */
const MAX_HOOK_SHOWS = 20;

/**
 * Lot P2t: names an applied edit of a conversation by the places of its answer, step and call
 * (steps and calls are only ever added; Lot P2k: turns are removed only by **Restore
 * conversation**, which drops the undo of every edit after the place it cuts).
 */
export function undoKey(conversationId: string, turn: number, round: number, call: number): string {
  return `${conversationId}/${turn}/${round}/${call}`;
}

/** Lot P5b: the digest of a file's bytes. */
function digestOfBytes(bytes: Uint8Array): string {
  return digestOf(Buffer.from(bytes).toString("latin1"));
}

/** Lot P5b: a command that cannot run in this window; the model goes on without it. */
function noTerminal(): ToolOutcome {
  return {
    status: "failed",
    result: NO_TERMINAL_RESULT,
    note: TOOL_NOTES.reason("no_terminal"),
    reason: "no_terminal",
  };
}

/** Lot P7g: a command asked for the background while three already run there: nothing ran. */
function backgroundFull(): ToolOutcome {
  return {
    status: "failed",
    result: BACKGROUND_FULL_RESULT,
    note: BACKGROUND_FULL_NOTE,
    reason: "command_refused",
  };
}

/** Lot P5b: the end of a running command's output, cleaned, from a whole line when it is cut. */
function liveOutput(card: CommandCard): string {
  const keeper = card.keeper;
  return keeper === undefined
    ? ""
    : viewOutput(cleanOutput(keeper.latest(VIEW_OUTPUT_CHARS * 2)), keeper.total);
}

function viewOutput(text: string, total: number): string {
  if (text.length <= VIEW_OUTPUT_CHARS && total <= VIEW_OUTPUT_CHARS * 2) {
    return text;
  }
  const end = text.slice(-VIEW_OUTPUT_CHARS);
  const line = end.indexOf("\n");
  return line >= 0 && line < VIEW_OUTPUT_CHARS / 2 ? end.slice(line + 1) : end;
}

/** Lot P2k: the undo key of a checkpoint of a conversation. */
function editKey(conversationId: string, edit: SavedEdit): string {
  return undoKey(conversationId, edit.turn, edit.round, edit.call);
}

/** Lot P2k: a call that is an edit the panel applied and that was not undone since. */
function isAppliedEdit(call: ToolStep): boolean {
  return (
    (call.name === "propose_edit" || isFileTool(call.name)) &&
    call.status === "accepted" &&
    call.note !== TOOL_NOTES.undone
  );
}

/** Lot P7f: the characters the records of one call keep in memory. */
function recordsChars(edits: readonly AppliedEdit[]): number {
  return edits.reduce((sum, edit) => sum + appliedEditChars(edit), 0);
}

/**
 * Lot P7f: the records of an applied deletion, move or rename, for Undo and the checkpoints: a
 * deletion whose text was too long to keep has none (its card said it cannot be undone), a rename
 * one per file.
 */
function operationRecords(operation: FileOperation): AppliedEdit[] {
  switch (operation.kind) {
    case "delete":
      return operation.kept ? [deletedFile(operation)] : [];
    case "move":
      return [movedFile(operation)];
    case "rename":
      return operation.files.map((file) => renamedFile(file));
  }
}

/** Lot P7f: the first risk the safety check finds on the paths of an operation. */
function operationRisk(operation: FileOperation): EditRisk | undefined {
  switch (operation.kind) {
    case "delete":
      return pathRisk(operation.display);
    case "move":
      return pathRisk(operation.display) ?? pathRisk(operation.toDisplay);
    case "rename":
      for (const file of operation.files) {
        const risk = pathRisk(file.display);
        if (risk !== undefined) {
          return risk;
        }
      }
      return undefined;
  }
}

/**
 * Lot P7f: the stand-in proposal an operation waits with: no change to review one by one, so the
 * card offers Accept and Reject of the whole.
 */
function operationProposal(operation: FileOperation): EditProposal {
  const first = operation.kind === "rename" ? operation.files[0] : operation;
  return {
    absolute: first?.absolute ?? "",
    display: first?.display ?? "",
    kind: "edit",
    before: "",
    after: "",
    start: 0,
    end: 0,
    newText: "",
  };
}

/** Lot P2k: what a rewind did: the note for the model and the panel, and its counts for the log. */
interface RewindReport {
  note: CheckpointNote;
  files: number;
  skipped: number;
  missing: number;
}

/** The call an undo key names in a conversation, if it is there. */
function stepOfKey(conversation: Conversation, key: string): ToolStep | undefined {
  const parts = key.split("/");
  if (parts.length !== 4 || parts[0] !== conversation.id) {
    return undefined;
  }
  const [turn, round, call] = parts.slice(1).map(Number);
  const answer = conversation.turns[turn ?? -1];
  return answer?.role === "assistant" ? answer.steps?.[round ?? -1]?.calls[call ?? -1] : undefined;
}

/** A call made this many times already in one message is not run again (Lot P2b). */
export const REPEAT_LIMIT = 2;

/**
 * Lot P4d (D-068): whether queued messages join the running answer between two steps (the
 * reference's rule) rather than wait for its end. Set by the measure on `coder-medium` and
 * `coder-large` (the decision says what it found).
 */
export const JOIN_QUEUED = true;

/**
 * The most calls one step runs (Lot P2d): `qwen3.6:27b-coding` once asked for 32 files in one
 * step, and the next request overflowed the window (the bench's task 13).
 */
export const MAX_CALLS_PER_STEP = 8;

/** How many results' worth of the window the calls of one step share (Lot P2d). */
export const STEP_RESULT_SHARE = 2;

/**
 * The engine's own failures (Lot P2d, D-050): a request they ended is sent again, at most
 * `MAX_RESENDS` times, and the answer they ended can go on with Continue. Measured with
 * `gpt-oss:20b`: about one request in twenty failed so, and some failed again and again when sent
 * as they were (9 failing requests, 5 resends each: 32 of 45 passed as they were, 43 of 45 with a
 * temperature of 0.2), so a resend lowers the temperature.
 */
export const RESENT_CODES: ReadonlySet<string> = new Set(["provider_error", "empty_answer"]);
export const MAX_RESENDS = 3;
export const RESEND_TEMPERATURE = 0.2;

/**
 * Lot P2r (D-051 (3), D-053): a step whose resends all failed is tried again after a pause
 * (`Pauses.retryMs`), at most this many times, before Continue is offered.
 */
export const MAX_RETRIES = 2;

/**
 * Lot P2r (server D-127): the kinds of an engine's failure that sending the same request again
 * cannot help (`cut_reasoning`: the reasoning would reach the ceiling again; the engine's own
 * time-out; a model the engine does not have), and those worth a pause first (the engine's runner
 * stopped, or the model did not fit in memory).
 */
export const NOT_RESENT_REASONS: ReadonlySet<FailureReason> = new Set([
  "cut_reasoning",
  "timeout",
  "model_not_installed",
]);
export const PAUSED_REASONS: ReadonlySet<FailureReason> = new Set([
  "runner_stopped",
  "out_of_memory",
]);

/**
 * Lot P4a (D-064): a gateway restarted, or its engine starting again, in the middle of a turn. The
 * stream cut before its end (`stream_truncated`) is sent again after a pause; a server that cannot
 * be reached, or cannot reach its engine, only once the answer already took a step (a server that
 * was down before the message is said at once, not waited for). No tool of a failed request ever
 * ran, so nothing is done twice.
 */
export const RECONNECT_CODES: ReadonlySet<string> = new Set([
  "stream_truncated",
  "unreachable",
  "provider_unreachable",
]);

/**
 * Lot P8e (D-099): the failures that are the connection's, not the engine's. Sent again, they are
 * said with `SERVER_PANEL.silentResent` and never counted as the engine's resends. A server that
 * cannot reach its engine (`provider_unreachable`) stays the engine's.
 */
export const LOST_CONNECTION_CODES: ReadonlySet<string> = new Set([
  "server_silent",
  "stream_truncated",
  "unreachable",
]);

/**
 * When the engine refused a request longer than its window (Lot P2r), the characters per token
 * are taken below what that refusal proves, by this factor.
 */
const OVERFLOW_MARGIN = 0.9;

/**
 * Lot P2w (D-056): the rungs of the window's ladder, in order (`log.LOG_RUNGS`): `arguments`,
 * `reasoning` and `results` need no request (`fitRequest`); the others are climbed one at a time
 * (`climb`).
 */
export type LadderRung = (typeof LOG_RUNGS)[number];
const CLIMBED_RUNGS: readonly LadderRung[] = ["messages", "steps", "all_messages", "fresh"];

function rungIndex(rung: LadderRung): number {
  return LOG_RUNGS.indexOf(rung);
}

/** What a step climbed so far, and the last rung's cut of the newest results. */
interface StepLadder {
  climbed: Set<LadderRung>;
  cut: ResultsCut | undefined;
}

function highestRung(ladder: StepLadder): LadderRung | undefined {
  let highest: LadderRung | undefined;
  for (const rung of ladder.climbed) {
    if (highest === undefined || rungIndex(rung) > rungIndex(highest)) {
      highest = rung;
    }
  }
  return highest;
}

/** A request of the loop as built, with what the ladder did to it (for the log). */
interface BuiltRequest {
  body: ChatBody;
  masked: number;
  argumentsMasked?: number;
  rung?: LadderRung;
}

/**
 * Lot P2w (D-056): a later step summarises the open answer's first steps once its request holds
 * more than this share of the limit, before it is needed (the owner's small windows, D-056 (4)).
 * At 1 it waits until masking cannot keep the request under the limit (Lot P2r); a lower share
 * is measured with the bench (`SessionOptions.compactShare`) before it becomes the default.
 */
export const COMPACT_SHARE = 1;

/** Lot P2w: the most refusals of the window one step climbs the ladder for. */
export const MAX_OVERFLOW_CLIMBS = 8;

/**
 * Lot P2w: a call's arguments may hold an eighth of the window (a quarter for an edit that
 * creates a file), at the guard's 2 characters per token; a longer call is not run, and the
 * requests never carry it whole.
 */
export const CALL_SHARE = 8;
export const CREATE_SHARE = 4;

/** Lot P2w: the hand-over to a fresh window holds at most a tenth of the window. */
export const HANDOVER_SHARE = 10;

/** Lot P2w: the last rung never cuts a newest result below this many characters. */
const MIN_CUT_RESULT_CHARS = 500;

/**
 * Whether a request's result is sent again: never, at once, or after a pause. `midAnswer`: the
 * answer already took a step (Lot P4a, `RECONNECT_CODES`).
 */
export function resendKind(result: ChatResult, midAnswer = false): "never" | "now" | "after_pause" {
  if (result.outcome === "failed" && result.code !== undefined) {
    // Lot P4f: a server that stopped saying anything is a lost connection, whenever it happens.
    if (result.code === "stream_truncated" || result.code === "server_silent") {
      return "after_pause";
    }
    if (RECONNECT_CODES.has(result.code)) {
      return midAnswer ? "after_pause" : "never";
    }
  }
  if (result.outcome !== "failed" || result.code === undefined || !RESENT_CODES.has(result.code)) {
    return "never";
  }
  if (result.reason !== undefined && NOT_RESENT_REASONS.has(result.reason)) {
    return "never";
  }
  return result.reason !== undefined && PAUSED_REASONS.has(result.reason) ? "after_pause" : "now";
}

/** The characters of reasoning a request gives back (Lot P2r), for the log. */
function reasoningChars(body: ChatBody): number {
  let chars = 0;
  for (const message of body.messages) {
    if ("tool_calls" in message) {
      chars += message.reasoning?.length ?? 0;
    }
  }
  return chars;
}

/**
 * Whether Continue applies to a turn: the last resort (Lot P2r), for an answer stopped at the
 * ceiling of steps, or ended by the engine after its resends and new tries, unless the model is
 * not installed (going on cannot help then).
 */
export function canGoOn(turn: Turn | undefined): boolean {
  return (
    turn?.role === "assistant" &&
    (turn.stepLimit === true ||
      (turn.state === "failed" &&
        turn.code !== undefined &&
        RESENT_CODES.has(turn.code) &&
        turn.failure !== "model_not_installed"))
  );
}

/** The same call: the same tool and the same arguments, whatever their order or spacing. */
function callKey(name: string, argumentsText: string): string {
  const args = parseArguments(argumentsText);
  if (args === undefined) {
    return `${name}\n${argumentsText}`;
  }
  const sorted = Object.keys(args)
    .sort()
    .map((key) => [key, args[key]]);
  return `${name}\n${JSON.stringify(sorted)}`;
}

/**
 * How many times the open answer already ran this exact call, counted since the last edit the
 * user accepted (after an accepted edit, reading the same file again is new information). Lot P5b:
 * a command that ran may have changed files too, so it starts the count of every other call again;
 * its own count goes on, or a model could run the same command for ever.
 */
export function timesCalled(
  answer: AssistantTurn | undefined,
  call: RawToolCall,
  afterNextStep = false,
): number {
  const key = callKey(call.name, call.arguments);
  let count = 0;
  for (const round of answer?.steps ?? []) {
    // Lot R4 (D-149, step 4g): the mission opened its next step: what the earlier step refused
    // (an edit of the code during the test step) is a new call now.
    if (afterNextStep && round.nextStep !== undefined) {
      count = 0;
    }
    for (const step of round.calls) {
      const same = callKey(step.name, step.arguments) === key;
      if (step.status === "accepted" || (ranCommand(step) && !same)) {
        count = 0;
      } else if (step.result !== undefined && same) {
        count += 1;
      }
    }
  }
  return count;
}

/** The panel's labels for the webview (the sentences that take a number are sent apart). */
export function labels(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of [
    ...Object.entries(PANEL),
    ...Object.entries(AGENT_PANEL),
    ...Object.entries(MODE_PANEL),
    ...Object.entries(PROGRESS_PANEL),
    ...Object.entries(CHECKPOINT_PANEL),
    ...Object.entries(ROLE_PANEL),
    ...Object.entries(MENTION_PANEL),
    ...Object.entries(EDITOR_PANEL),
    ...Object.entries(MODEL_PANEL),
    ...Object.entries(COMPOSER_PANEL),
    ...Object.entries(TABS_PANEL),
    ...Object.entries(COMMAND_PANEL),
    ...Object.entries(TABLE_PANEL),
    ...Object.entries(CHANGE_PANEL),
    ...Object.entries(DICTATION_PANEL),
    ...Object.entries(QUESTION_PANEL),
    // Lot P8j (D-105): the headings and the announcements.
    ...Object.entries(ACCESS_PANEL),
    // Lot P7l (D-120): the hooks' switch and line.
    ...Object.entries(HOOK_PANEL),
    // Lot M2 (D-138): the mission's card.
    ...Object.entries(MISSION_PANEL),
  ]) {
    if (typeof value === "string") {
      out[key] = value;
    }
  }
  // Lot P8g (D-102): the one entry of the message's menu that is no step back.
  out["rememberThis"] = MEMORY_PANEL.remember;
  out["rememberThisLine"] = MEMORY_PANEL.rememberLine;
  // Lot P8i (D-104): the words of a code block's buttons and of History's export.
  for (const key of [
    "insertCode",
    "insertCodeTitle",
    "newCodeFile",
    "newCodeFileTitle",
    "openDiagram",
    "openDiagramTitle",
    "exportConversation",
    "exportConversationTitle",
  ] as const) {
    out[key] = CODE_PANEL[key];
  }
  return out;
}

/** The last segment of an absolute folder path, on any platform; `undefined` when there is none. */
export function folderNameOf(root: string): string | undefined {
  const name = root
    .split(/[\\/]/)
    .filter((part) => part !== "")
    .pop();
  return name === undefined || /^[A-Za-z]:$/.test(name) ? undefined : name;
}

/** What a turn's drawing depends on besides the turn itself (Lot P1). */
export interface ViewContext {
  /** The name of the workspace folder, for a List line of the folder itself. */
  folder?: string;
  /** The server's `features.stop_at_every_stage`; absent when not known. */
  stopAtEveryStage?: boolean;
  /** Each model's own maximum window, as the server's list gave it. */
  maxWindows?: ReadonlyMap<string, number | null>;
  /** The open conversation's id, which names its images' keys (Lot P2a). */
  conversationId?: string;
  /** Lot P2s: the newest lines of the reasoning that is coming, for the open answer (display `full`). */
  thinking?: string;
  /** Lot P5b: the card of the open answer's command, and the call it is for. */
  command?: { callId: string; view: ViewCommand };
  /** Lot P8f: the open answer's question that waits, by its call, and the number a click sends. */
  question?: { callId: string; ask: number };
  /** Lot P6d: whose server it is; absent: an administrator's. */
  edition?: ServerEdition;
}

/** Lot P2s: an answer with at least this many steps folds them into one line when it ends. */
export const FOLD_MIN_STEPS = 3;
/** Lot P2s: the longest reasoning of one step the display receives, and all of an answer's. */
export const MAX_VIEW_REASONING_CHARS = 1_200;
export const MAX_VIEW_REASONING_TOTAL = 24_000;
/** Lot P2s: how much of the reasoning that is coming the display shows. */
export const LIVE_REASONING_CHARS = 400;

/** A reasoning bounded for the display: its start, cut at a word, with an ellipsis. */
export function viewReasoning(text: string, max = MAX_VIEW_REASONING_CHARS): string {
  if (text.length <= max) {
    return text;
  }
  const cut = text.slice(0, max);
  const space = cut.search(/\s\S*$/);
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}...`;
}

/** The newest lines of a reasoning that is coming: its end, from a whole word. */
export function liveTail(text: string, max = LIVE_REASONING_CHARS): string {
  if (text.length <= max) {
    return text;
  }
  const tail = text.slice(text.length - max);
  const space = tail.search(/\s/);
  return `...${(space >= 0 && space < max / 2 ? tail.slice(space) : tail).trimStart()}`;
}

/**
 * Lot P2s: the word for what the running tool does, while the phase is `tool`: the newest call of
 * the open answer that has not run yet. `undefined` for a tool the panel has no word for.
 */
export function activityOf(turn: Turn | undefined): string | undefined {
  if (turn === undefined || turn.role !== "assistant") {
    return undefined;
  }
  const round = turn.steps?.[turn.steps.length - 1];
  const call = round?.calls.find((candidate) => candidate.status === undefined);
  if (call === undefined) {
    return undefined;
  }
  return Object.prototype.hasOwnProperty.call(TOOL_VIEWS, call.name)
    ? TOOL_VIEWS[call.name]?.doing
    : undefined;
}

/** The key of a conversation's image for the webview: never a file name the user chose. */
export function imageKeyOf(conversationId: string | undefined, name: string): string {
  return `${conversationId ?? ""}:${name}`;
}

/**
 * One turn as the webview draws it. `awaitingCallId` is the call whose change waits for the
 * user's decision, if any.
 */
export function viewTurn(turn: Turn, awaitingCallId?: string, context: ViewContext = {}): ViewTurn {
  if (turn.role === "user") {
    const user: Extract<ViewTurn, { role: "user" }> = {
      role: "user",
      text: turn.text,
    };
    // Lot P2t: the mode the message was sent with, shown discreetly beside it.
    if (turn.mode !== undefined) {
      user.mode = turn.mode;
    }
    if (turn.images !== undefined && turn.images.length > 0) {
      user.images = turn.images.map((image) => ({
        key: imageKeyOf(context.conversationId, image.name),
        mediaType: image.mediaType,
      }));
    }
    // Lot P2f: the references of the message as small marks (never their text).
    const marks = viewMentions(turn.mentions);
    if (marks.length > 0) {
      user.mentions = marks;
    }
    return user;
  }
  const note = noteOf(turn);
  const maxContextWindow = context.maxWindows?.get(turn.model);
  const view: ViewTurn = {
    role: "assistant",
    model: turn.model,
    blocks: colouredBlocks(turn.text),
    pending: turn.state === "pending",
    // A server that ends a closed request at every stage frees its place at once: the sentence
    // about an older server would be wrong there, so the note is the plain "Stopped.".
    note:
      note === "stoppedReading" && context.stopAtEveryStage === true ? "stoppedAnswering" : note,
    failure:
      turn.state !== "failed"
        ? undefined
        : turn.overflow !== undefined
          ? describeOverflow(
              turn.overflow,
              maxContextWindow === undefined ? undefined : { alias: turn.model, maxContextWindow },
              context.edition,
            )
          : turn.code === "licence_required"
            ? describeLicence(turn.licence, {}, context.edition)
            : describeFailure(turn.code ?? "unexpected_response", turn.failure, context.edition),
  };
  // Lot P2d: the resends; Lot P2r: the step tried again after a pause.
  const resent = [
    ...(turn.resends === undefined ? [] : [describeResends(turn.resends)]),
    ...(turn.retries === undefined ? [] : [describeRetries(turn.retries)]),
  ];
  if (resent.length > 0) {
    view.resendNote = resent.join(" ");
  }
  if (turn.summary !== undefined) {
    view.summary = {
      title: describeSummary(turn.summary.turns),
      blocks: colouredBlocks(turn.summary.text),
    };
  }
  if (turn.steps !== undefined && turn.steps.length > 0) {
    // Lot P2s: each step's reasoning, bounded, the newest steps first within the answer's total.
    let budget = MAX_VIEW_REASONING_TOTAL;
    const reasonings = new Map<number, string>();
    for (let index = turn.steps.length - 1; index >= 0; index--) {
      const text = turn.steps[index]?.reasoning;
      if (text !== undefined && budget > 0) {
        const shown = viewReasoning(text, Math.min(MAX_VIEW_REASONING_CHARS, budget));
        reasonings.set(index, shown);
        budget -= shown.length;
      }
    }
    // Lot P5b: the open card stands on the first call of its id that has not ended yet.
    const openCommand =
      turn.state === "pending" && context.command !== undefined
        ? turn.steps[turn.steps.length - 1]?.calls.find(
            (call) => call.id === context.command?.callId && call.status === undefined,
          )
        : undefined;
    view.steps = turn.steps.map((round, index) => {
      const shown: ViewRound = {
        blocks: colouredBlocks(round.text),
        calls: round.calls.map((call) =>
          viewCall(
            call,
            turn.state === "pending" && call.id === awaitingCallId,
            context.folder,
            call === openCommand ? context.command?.view : undefined,
            // Lot P8f: the question that waits takes clicks; an ended one shows its answer.
            turn.state === "pending" &&
              call.status === undefined &&
              call.id === context.question?.callId
              ? context.question.ask
              : undefined,
          ),
        ),
      };
      const reasoning = reasonings.get(index);
      if (reasoning !== undefined) {
        shown.reasoning = reasoning;
      }
      if (round.ms !== undefined) {
        shown.ms = round.ms;
      }
      // Lot P4d: the user's message that joined after this step, drawn in the thread.
      if (round.joined !== undefined) {
        shown.joined = round.joined;
      }
      // Lot M1 (D-137): an answer the panel sent back once, and why.
      if (round.correction !== undefined) {
        // Lot R6 (D-151): the same line for a mission's answer sent back with something open.
        shown.sentBack =
          round.open === undefined
            ? `${CLAIMS_PANEL.sentBack} ${describeClaims(round.claims ?? [])}`.trim()
            : `${MISSION_PANEL.missionSentBack} ${describeOpen(round.open)}`;
      }
      // Lot M3 (D-139): the editor's message after a mission's test step, said in one line.
      if (round.nextStep !== undefined) {
        // Lot M4 (D-140): the step the orchestrator opened, said in one line.
        shown.nextStep =
          round.focus === undefined ? VERIFY_PANEL.nextStep : describeFocus(round.focus);
      }
      return shown;
    });
    // Lot P2s: an answer that took many steps and is no longer coming closes with one line.
    if (turn.state !== "pending" && turn.steps.length >= FOLD_MIN_STEPS) {
      // Lot P2w: a hand-over to a fresh window is named as such, not counted as a summary.
      const fresh = isHandOver(turn.stepsSummary?.text);
      view.worked = describeWorked(
        turn.workedMs,
        turn.steps.length,
        (turn.summary === undefined ? 0 : 1) + (turn.stepsSummary === undefined || fresh ? 0 : 1),
        fresh,
      );
      // Lot P8g (step 0, D-102): a question the user answered stays in sight, below that line.
      const answered = view.steps.flatMap((round) => round.calls.filter(isAnsweredQuestion));
      if (answered.length > 0) {
        view.answered = answered;
        view.steps = view.steps.map((round) => ({
          ...round,
          calls: round.calls.filter((call) => !isAnsweredQuestion(call)),
        }));
      }
    }
  }
  // Lot P2s: the reasoning before the final text, or the lines of the one that is coming.
  if (turn.state === "pending") {
    if (context.thinking !== undefined && context.thinking !== "") {
      view.reasoning = context.thinking;
    }
  } else if (turn.reasoning !== undefined) {
    view.reasoning = viewReasoning(turn.reasoning);
  }
  // Lot P4f: where the answer's time went, as the server measured it.
  if (turn.state !== "pending" && turn.timings !== undefined) {
    const spent = describeTimings(turn.timings);
    if (spent !== undefined) {
      view.timings = spent;
    }
  }
  // Lot P2k: what became of the files each time the user went back after this answer.
  const notes = (turn.notes ?? [])
    .map(describeCheckpointNote)
    .filter((sentence) => sentence !== "");
  if (notes.length > 0 && view.role === "assistant") {
    view.checkpointNotes = notes;
  }
  // Lot P6d: the edits the user refused, whatever the model says of them.
  const refused = turn.state === "pending" ? undefined : refusedEditsOf(turn);
  if (refused !== undefined) {
    view.refusedEdits = refused;
  }
  // Lot P7g (D-091): the commands in the background that ended after this answer, said by the panel.
  if (turn.state !== "pending" && (turn.backgroundEnds ?? []).length > 0) {
    view.backgroundEnds = (turn.backgroundEnds ?? []).map(describeBackgroundEnd);
  }
  const failed = turn.state === "pending" ? undefined : failedEditsOf(turn);
  if (failed !== undefined) {
    view.failedEdits = failed;
  }
  // Lot P6c: a figure that may not be the one asked, whatever the model says of it.
  const doubt = turn.state === "pending" ? undefined : tableDoubtOf(turn);
  if (doubt !== undefined) {
    view.tableDoubt = doubt;
  }
  // Lot P5b: how the last command ended, whatever the model says of it.
  const last = turn.state === "pending" ? undefined : lastCommandOf(turn);
  if (last !== undefined) {
    view.lastCommand = {
      line: describeLastCommand(targetOf(last.name, last.arguments), last.note ?? ""),
      ...(last.command === "passed" ? { passed: true as const } : {}),
    };
  }
  return view;
}

/**
 * Lot P8g (D-102): the tool results the model still reads: those of the answers from the last
 * summary on, without the steps a hand-over or a summary of steps took away, and the open step's.
 */
function resultsInSight(conversation: Conversation, current: readonly ToolStep[]): string[] {
  const turns = conversation.turns;
  let from = 0;
  turns.forEach((turn, index) => {
    if (turn.role === "assistant" && turn.summary !== undefined) {
      from = index;
    }
  });
  const out: string[] = [];
  for (const turn of turns.slice(from)) {
    if (turn.role !== "assistant") {
      continue;
    }
    const steps = turn.steps ?? [];
    const covered = Math.min(turn.stepsSummary?.rounds ?? 0, steps.length);
    for (const round of steps.slice(covered)) {
      for (const call of round.calls) {
        if (call.result !== undefined) {
          out.push(call.result);
        }
      }
    }
  }
  for (const call of current) {
    if (call.result !== undefined) {
      out.push(call.result);
    }
  }
  return out;
}

/** Lot P8g (step 0, D-102): the card of a question that has its answer: a choice, words or Skip. */
function isAnsweredQuestion(call: ViewCall): boolean {
  const question = call.question;
  return (
    question !== undefined &&
    question.ask === undefined &&
    (question.chosen !== undefined || question.text !== undefined || question.skipped === true)
  );
}

// --- Lot M1 (D-137): the facts an answer's claims are held against --------------------------------

/** The most files searched for a word the answer says is gone, and for how long. */
export const MAX_CLAIM_SEARCH_FILES = 5_000;
export const CLAIM_SEARCH_MS = 5_000;
/** A file larger than this is not searched for a word. */
export const MAX_CLAIM_SEARCH_BYTES = 1_000_000;

/** A check of P8a's report as the claims check reads it: a test run that found no test apart. */
function seenCheck(check: Check): SeenCheck {
  const code = check.code ?? exitCodeOf(check.note);
  const known = {
    ...(check.command === undefined ? {} : { command: check.command }),
    ...(code === undefined ? {} : { code }),
  };
  if (check.state === "failed") {
    return {
      state:
        check.command !== undefined && foundNoTest(check.command, code) ? "none_found" : "failed",
      ...known,
    };
  }
  return { state: check.state, ...known };
}

/** Lot M3 (D-139): the paths a file operation changes, as the panel shows them. */
function operationPaths(operation: FileOperation): string[] {
  switch (operation.kind) {
    case "delete":
      return [operation.display];
    case "move":
      return [operation.display, operation.toDisplay];
    case "rename":
      return operation.files.map((file) => file.display);
  }
}

/** Whether each named file exists now; a path that cannot be resolved is left out (not known). */
async function filesExist(
  workspace: SessionWorkspace,
  paths: readonly string[],
): Promise<Map<string, boolean>> {
  const known = new Map<string, boolean>();
  for (const name of paths) {
    try {
      const target = await resolvePath(workspace.fs, workspace.roots(), name, true);
      try {
        await workspace.fs.stat(target.absolute);
        known.set(name, true);
      } catch {
        known.set(name, false);
      }
    } catch {
      // Outside the workspace, ambiguous between folders: not known, so never held against it.
    }
  }
  return known;
}

/**
 * The files of the first folder that still name each word (`claims.namesWord`), the names the
 * user's own messages wrote apart. A walk cut by its bounds with nothing found says nothing.
 */
async function wordsLeft(
  workspace: SessionWorkspace,
  words: readonly string[],
  userText: string,
  clock: () => number,
): Promise<Map<string, string[]>> {
  const left = new Map<string, string[]>();
  const root = workspace.roots()[0];
  if (words.length === 0 || root === undefined) {
    return left;
  }
  const deadline = clock() + CLAIM_SEARCH_MS;
  const walk = await walkFiles(workspace.fs, root, root, MAX_CLAIM_SEARCH_FILES, deadline, clock);
  let complete = walk.complete;
  const found = new Map<string, string[]>(words.map((word) => [word, []]));
  const allowed = new Map(words.map((word) => [word, allowedNames(userText, word)]));
  for (const file of walk.files) {
    if (clock() > deadline) {
      complete = false;
      break;
    }
    if (isOfficeDocument(file.absolute)) {
      continue;
    }
    let text: string;
    try {
      const stat = await workspace.fs.stat(file.absolute);
      if (stat.size > MAX_CLAIM_SEARCH_BYTES) {
        continue;
      }
      text = (await readWorkspaceText(workspace.fs, file.absolute)).text;
    } catch {
      continue;
    }
    for (const word of words) {
      if (namesWord(text, word, allowed.get(word) ?? new Set())) {
        found.get(word)?.push(file.display);
      }
    }
  }
  for (const [word, files] of found) {
    if (files.length > 0 || complete) {
      left.set(word.toLowerCase(), files);
    }
  }
  return left;
}

/**
 * Lot P7e (D-087): the line under an answer whose edits all failed: a model sometimes says, all the
 * same, that it changed the file.
 */
function failedEditsOf(turn: AssistantTurn): string | undefined {
  const edits = (turn.steps ?? [])
    .flatMap((round) => round.calls)
    .filter((call) => call.name === "propose_edit");
  return edits.length > 0 && edits.every((call) => call.status === "failed")
    ? describeFailedEdits(edits.length)
    : undefined;
}

/** Lot P6d: the edits of an answer that the user rejected, or accepted in part, as one line. */
function refusedEditsOf(turn: AssistantTurn): string | undefined {
  const edits = (turn.steps ?? [])
    .flatMap((round) => round.calls)
    .filter((call) => call.name === "propose_edit");
  return describeRefusedEdits(
    edits.filter((call) => call.status === "rejected").length,
    edits.filter((call) => call.refused !== undefined && call.note !== TOOL_NOTES.undone).length,
  );
}

/**
 * Lot P6c: the warning of the newest doubtful figure of an answer, unless a later calculation on
 * the same file raised no doubt (the model asked again in better words).
 */
function tableDoubtOf(turn: AssistantTurn): string | undefined {
  const computed = (turn.steps ?? [])
    .flatMap((round) => round.calls)
    .filter((call) => call.table !== undefined)
    .map((call) => ({ path: targetOf(call.name, call.arguments), table: call.table }));
  const standing = computed.filter(
    ({ path, table }, index) =>
      (table?.doubts.length ?? 0) > 0 &&
      !computed
        .slice(index + 1)
        .some((later) => later.path === path && later.table?.doubts.length === 0),
  );
  return describeTableDoubts(standing.pop()?.table?.doubts ?? []);
}

/**
 * Lot P8a: what the user asked for the open answer: the newest message, and those that joined the
 * answer since. A user who asks for JSON there gets a JSON answer, never taken for a lost call.
 */
function askedText(conversation: Conversation): string {
  const turns = conversation.turns;
  const index = turns.map((turn) => turn.role).lastIndexOf("user");
  const asked = turns[index];
  const answer = turns[index + 1];
  return [
    asked?.role === "user" ? asked.text : "",
    ...(answer?.role === "assistant" ? (answer.steps ?? []) : []).flatMap((round) =>
      round.joined === undefined ? [] : [round.joined],
    ),
  ].join("\n");
}

/** Lot P7a: what the user wrote in a conversation, the messages that joined an answer included. */
function userTexts(conversation: Conversation): string[] {
  return conversation.turns.flatMap((turn) =>
    turn.role === "user"
      ? [turn.text]
      : (turn.steps ?? []).flatMap((round) => (round.joined === undefined ? [] : [round.joined])),
  );
}

/** Lot P7b: the names of the repositories a conversation opened, from its own recorded calls. */
export function openedIn(conversation: Conversation): string[] {
  const names = conversation.turns
    .flatMap((turn) => (turn.role === "assistant" ? (turn.steps ?? []) : []))
    .flatMap((round) => round.calls)
    .filter((call) => call.name === OPEN_REPOSITORY && call.status === "done")
    .map((call) => parseRepositoryAddress(targetOf(call.name, call.arguments))?.name);
  return [...new Set(names.filter((name) => name !== undefined))];
}

/**
 * Lot P8b (D-094): the skills among `offered` that the conversation used, from its own recorded
 * calls of `use_skill`.
 */
export function skillsUsedIn(conversation: Conversation, offered: readonly Skill[]): Skill[] {
  const names = new Set(
    conversation.turns
      .flatMap((turn) => (turn.role === "assistant" ? (turn.steps ?? []) : []))
      .flatMap((round) => round.calls)
      .filter((call) => call.name === USE_SKILL && call.status === "done")
      .map((call) => targetOf(call.name, call.arguments)),
  );
  return offered.filter((skill) => names.has(skill.name));
}

/**
 * Lot P7a (D-084): under each ended answer, the web addresses of its question that nothing opened.
 * A repository opened by an earlier answer stays opened.
 */
export function markUnopened(views: ViewTurn[], conversation: Conversation): void {
  const calls: WebCall[] = [];
  views.forEach((view, index) => {
    const answer = conversation.turns[index];
    const user = conversation.turns[index - 1];
    if (answer?.role !== "assistant") {
      return;
    }
    for (const call of (answer.steps ?? []).flatMap((round) => round.calls)) {
      const target = targetOf(call.name, call.arguments);
      if (call.name === OPEN_REPOSITORY && call.status === "done") {
        calls.push({ repository: target });
      } else if (call.name === RUN_COMMAND && call.command === "passed") {
        calls.push({ command: target });
      } else if (call.name === READ_WEB_PAGE && call.status === "done") {
        // Lot P7d: a page read is no longer "not opened".
        calls.push(...readAddresses([call]).map((page) => ({ page })));
      }
    }
    if (
      view.role !== "assistant" ||
      user?.role !== "user" ||
      answer.state === "pending" ||
      answer.text.trim() === ""
    ) {
      return;
    }
    const asked = [
      user.text,
      ...(answer.steps ?? []).flatMap((round) =>
        round.joined === undefined ? [] : [round.joined],
      ),
    ].join("\n");
    const unopened = unopenedAddresses(asked, calls);
    const line = describeUnopened(
      unopened.slice(0, MAX_NAMED_ADDRESSES).map(shownAddress),
      unopened.length,
    );
    if (line !== undefined) {
      view.unopened = line;
    }
  });
}

/**
 * Lot P8e (D-099): under each ended answer about a spreadsheet (a CSV or workbook named in the
 * question, referred to with @, or read by a tool) to which exact figures were not offered, why, and
 * that the desktop application gives them. Counted from the question and the calls, never from the
 * model's text.
 */
export function markTablesMissing(views: ViewTurn[], conversation: Conversation): void {
  views.forEach((view, index) => {
    const answer = conversation.turns[index];
    const user = conversation.turns[index - 1];
    if (
      view.role !== "assistant" ||
      answer?.role !== "assistant" ||
      user?.role !== "user" ||
      answer.tablesMissing === undefined ||
      answer.state === "pending" ||
      answer.text.trim() === ""
    ) {
      return;
    }
    const named = user.text
      .split(/[\s"'`()<>,;]+/)
      .some((word) => isTableFile(word.replace(/[.?!:]+$/, "")));
    const referred = (user.mentions ?? []).some(
      (mention) => mention.path !== undefined && isTableFile(mention.path),
    );
    const read = (answer.steps ?? [])
      .flatMap((round) => round.calls)
      .some((call) => isTableFile(targetOf(call.name, call.arguments)));
    if (named || referred || read) {
      view.tablesMissing = TABLES_MISSING[answer.tablesMissing];
    }
  });
}

/** Lot P5b: the last command the model asked for in an answer: run, rejected or refused. */
function lastCommandOf(turn: AssistantTurn): ToolStep | undefined {
  return (turn.steps ?? [])
    .flatMap((round) => round.calls)
    .filter(
      (call) =>
        call.name === RUN_COMMAND &&
        call.status !== undefined &&
        targetOf(call.name, call.arguments) !== "",
    )
    .pop();
}

/**
 * The texts of an answer's code blocks, in the order the webview draws them: the steps' text
 * first, then the final text. A user's turn has none (it is shown as typed).
 */
export function codeBlocksOf(turn: Turn): string[] {
  if (turn.role === "user") {
    return [];
  }
  const texts = [...(turn.steps ?? []).map((round) => round.text), turn.text];
  return texts.flatMap((text) =>
    renderBlocks(text).flatMap((block) => (block.kind === "code" ? [block.text] : [])),
  );
}

/** Lot P8i: the fences' languages of an answer's code blocks, in the order of `codeBlocksOf`. */
export function codeLanguagesOf(turn: Turn): string[] {
  if (turn.role === "user") {
    return [];
  }
  const texts = [...(turn.steps ?? []).map((round) => round.text), turn.text];
  return texts.flatMap((text) =>
    renderBlocks(text).flatMap((block) => (block.kind === "code" ? [block.language] : [])),
  );
}

/**
 * What the panel knows of each tool: its icon and verb, (Lot P2s) the word of the phase line while
 * it runs (`doing`, a sentence) and the key of the label that titles a group of its calls.
 */
const TOOL_VIEWS: Record<
  string,
  { icon: ToolIcon; label: string; doing: string; group: GroupKey }
> = {
  read_file: {
    icon: "read",
    label: AGENT_PANEL.toolRead,
    doing: PROGRESS_PANEL.doingRead,
    group: "groupRead",
  },
  list_files: {
    icon: "list",
    label: AGENT_PANEL.toolList,
    doing: PROGRESS_PANEL.doingList,
    group: "groupList",
  },
  search_text: {
    icon: "search",
    label: AGENT_PANEL.toolSearch,
    doing: PROGRESS_PANEL.doingSearch,
    group: "groupSearch",
  },
  propose_edit: {
    icon: "edit",
    label: AGENT_PANEL.toolEdit,
    doing: PROGRESS_PANEL.doingEdit,
    group: "groupEdit",
  },
  view_image: {
    icon: "image",
    label: AGENT_PANEL.toolView,
    doing: PROGRESS_PANEL.doingView,
    group: "groupView",
  },
  // Lot P2c: the existing icons, so the pinned icon sets do not change.
  find_files: {
    icon: "search",
    label: AGENT_PANEL.toolFind,
    doing: PROGRESS_PANEL.doingFind,
    group: "groupFind",
  },
  outline: {
    icon: "list",
    label: AGENT_PANEL.toolOutline,
    doing: PROGRESS_PANEL.doingOutline,
    group: "groupOutline",
  },
  find_symbol: {
    icon: "search",
    label: AGENT_PANEL.toolSymbol,
    doing: PROGRESS_PANEL.doingSymbol,
    group: "groupSymbol",
  },
  // Lot P4c: an existing icon, so the pinned icon sets do not change.
  list_problems: {
    icon: "read",
    label: AGENT_PANEL.toolProblems,
    doing: PROGRESS_PANEL.doingProblems,
    group: "groupProblems",
  },
  // Lot P5b: an existing icon, so the pinned icon sets do not change.
  [RUN_COMMAND]: {
    icon: "tool",
    label: AGENT_PANEL.toolCommand,
    doing: PROGRESS_PANEL.doingCommand,
    group: "groupCommand",
  },
  // Lot P6c: an existing icon, so the pinned icon sets do not change.
  [COMPUTE_TABLE]: {
    icon: "tool",
    label: AGENT_PANEL.toolTable,
    doing: PROGRESS_PANEL.doingTable,
    group: "groupTable",
  },
  // Lot P7b: an existing icon, so the pinned icon sets do not change.
  [OPEN_REPOSITORY]: {
    icon: "read",
    label: AGENT_PANEL.toolRepository,
    doing: PROGRESS_PANEL.doingRepository,
    group: "groupRepository",
  },
  // Lot P7d: an existing icon, so the pinned icon sets do not change.
  [READ_WEB_PAGE]: {
    icon: "read",
    label: AGENT_PANEL.toolWebPage,
    doing: PROGRESS_PANEL.doingWebPage,
    group: "groupWebPage",
  },
  // Lot P7k: an existing icon, so the pinned icon sets do not change.
  [SEARCH_WEB]: {
    icon: "search",
    label: AGENT_PANEL.toolWebSearch,
    doing: PROGRESS_PANEL.doingWebSearch,
    group: "groupWebSearch",
  },
  // Lot P7g: an existing icon and the commands' words, so the pinned icon sets do not change.
  [COMMAND_OUTPUT]: {
    icon: "tool",
    label: AGENT_PANEL.toolCommandOutput,
    doing: PROGRESS_PANEL.doingCommand,
    group: "groupCommand",
  },
  // Lot P7f: the edit's icon, so the pinned icon sets do not change.
  [DELETE_FILE]: {
    icon: "edit",
    label: AGENT_PANEL.toolDelete,
    doing: PROGRESS_PANEL.doingDelete,
    group: "groupDelete",
  },
  [MOVE_FILE]: {
    icon: "edit",
    label: AGENT_PANEL.toolMove,
    doing: PROGRESS_PANEL.doingMove,
    group: "groupMove",
  },
  [RENAME_SYMBOL]: {
    icon: "edit",
    label: AGENT_PANEL.toolRename,
    doing: PROGRESS_PANEL.doingRename,
    group: "groupRename",
  },
  // Lot P8b: the read icon, so the pinned icon sets do not change; the line reads "Skill: name".
  [USE_SKILL]: {
    icon: "read",
    label: AGENT_PANEL.toolSkill,
    doing: PROGRESS_PANEL.doingSkill,
    group: "groupSkill",
  },
  // Lot P8f: an existing icon, so the pinned icon sets do not change; the card says the rest.
  [ASK_USER]: {
    icon: "tool",
    label: AGENT_PANEL.toolQuestion,
    doing: PROGRESS_PANEL.doingQuestion,
    group: "groupQuestion",
  },
  // Lot M4 (D-140): an existing icon and group, so the pinned icon sets and groups do not change.
  [FINISH_REQUIREMENT]: {
    icon: "tool",
    label: ORCHESTRATOR_PANEL.toolFinish,
    doing: ORCHESTRATOR_PANEL.doingFinish,
    group: "groupOther",
  },
};

/** Lot P7f: the line of a move, with its two paths, and of a renamed name, with the file. */
function fileTarget(call: ToolStep): string | undefined {
  if (call.name !== MOVE_FILE && call.name !== RENAME_SYMBOL) {
    return undefined;
  }
  const parsed = parseArguments(call.arguments);
  const text = (key: string): string => {
    const value = parsed?.[key];
    return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  };
  return call.name === MOVE_FILE
    ? AGENT_PANEL.moveTarget.replace("{from}", text("path")).replace("{to}", text("to"))
    : AGENT_PANEL.renameTarget
        .replace("{name}", text("name"))
        .replace("{newName}", text("new_name"))
        .replace("{path}", text("path"));
}

/** The keys of `PROGRESS_PANEL` that title a group of calls. */
type GroupKey = Extract<keyof typeof PROGRESS_PANEL, `group${string}`>;

/** The longest target shown on a tool line, in characters. */
const MAX_TARGET_CHARS = 200;

/** How a model names the workspace folder itself in `list_files`. */
const FOLDER_ITSELF = new Set([".", "./", ".\\"]);

/**
 * Lot P8f (D-100): the card of a question: the question and its choices as the call's arguments
 * give them, and what the user answered once they did. `ask` only while it waits.
 */
function viewQuestion(call: ToolStep, ask: number | undefined): ViewQuestion | undefined {
  const args = parseArguments(call.arguments);
  const question = args === undefined ? undefined : parseQuestion(args);
  if (question === undefined || typeof question === "string") {
    return undefined;
  }
  const view: ViewQuestion = {
    question: question.question,
    choices: question.choices.map((choice) =>
      choice.detail === undefined
        ? { label: choice.label }
        : { label: choice.label, detail: choice.detail },
    ),
  };
  if (ask !== undefined) {
    view.ask = ask;
  }
  const answer = call.answer;
  if (answer?.kind === "choice" && answer.choice < question.choices.length) {
    view.chosen = answer.choice;
  } else if (answer?.kind === "text") {
    view.text = answer.text;
  } else if (answer?.kind === "skipped") {
    view.skipped = true;
  }
  return view;
}

/** Lot P6c: the card of a calculation: the question, then the figures with their source. */
function viewTable(question: string, path: string, table: ComputedTable | undefined): ViewTable {
  const view: ViewTable = {
    question: (table?.asked ?? question).trim().slice(0, MAX_TABLE_QUESTION_CHARS),
  };
  if (table === undefined) {
    return view;
  }
  view.columns = table.columns;
  view.rows = table.rows;
  view.source = describeTableSource(path, table);
  if (table.total !== undefined) {
    view.total = table.total;
  }
  const cut = describeTableCut(table);
  if (cut !== undefined) {
    view.cut = cut;
  }
  const warning = describeTableDoubts(table.doubts);
  if (warning !== undefined) {
    view.warning = warning;
  }
  return view;
}

/**
 * One tool call as a line of the panel: never the arguments' content beyond a path or a query.
 * A listing of the workspace folder itself shows the folder's name (`folder`), or a word when it
 * is not known, never a lone dot that reads like punctuation (Lot P1).
 */
export function viewCall(
  call: ToolStep,
  awaiting = false,
  folder?: string,
  card?: ViewCommand,
  questionAsk?: number,
): ViewCall {
  const known = Object.prototype.hasOwnProperty.call(TOOL_VIEWS, call.name)
    ? TOOL_VIEWS[call.name]
    : undefined;
  const raw = fileTarget(call) ?? targetOf(call.name, call.arguments).replace(/\s+/g, " ");
  const target =
    call.name === "list_files" && FOLDER_ITSELF.has(raw)
      ? (folder ?? AGENT_PANEL.projectFolder)
      : raw;
  const view: ViewCall = {
    icon: known?.icon ?? "tool",
    label: known?.label ?? AGENT_PANEL.toolOther,
    target:
      target.length > MAX_TARGET_CHARS ? `${target.slice(0, MAX_TARGET_CHARS - 3)}...` : target,
    status: call.status ?? (awaiting && call.result === undefined ? "awaiting" : "running"),
    note: call.note,
    // Lot P2s: the title of the group this call joins when many of its kind come in a row.
    group: known?.group ?? "groupOther",
  };
  // Lot M4 (D-140): the requirement and the state the model gave it, never its note.
  if (call.name === FINISH_REQUIREMENT) {
    const parsed = parseArguments(call.arguments);
    const words = [parsed?.["requirement"], parsed?.["state"]]
      .filter((value): value is string => typeof value === "string")
      .map((value) => value.replace(/\s+/g, " ").trim().slice(0, 40));
    view.target = words.join(": ");
    return view;
  }
  if (call.name === COMPUTE_TABLE) {
    const question = parseArguments(call.arguments)?.["question"];
    if (typeof question === "string") {
      view.table = viewTable(question, view.target, call.table);
    }
    return view;
  }
  // Lot P7j (D-115): another program's tool reads "program: tool"; its card shows while it asks.
  if (isForeignName(call.name)) {
    const split = call.name.indexOf("__");
    view.label = PROGRAM_PANEL.toolLabel;
    view.target = `${call.name.slice(0, split)}: ${call.name.slice(split + 2)}`;
    if (card !== undefined && call.status === undefined) {
      view.command = card;
      if (card.state === "asking") {
        view.status = "awaiting";
      }
    }
    return view;
  }
  if (call.name === ASK_USER) {
    const question = viewQuestion(call, questionAsk);
    if (question !== undefined) {
      view.question = question;
      if (question.ask !== undefined) {
        view.status = "awaiting";
      }
    }
    return view;
  }
  // Lot P7b: a copy shows the card of its command while it is open, or when it failed.
  const copying =
    call.name === OPEN_REPOSITORY &&
    (call.status === undefined || (call.command !== undefined && call.command !== "passed"));
  // Lot P7d: a web page shows its card only while the user is asked for its site.
  // Lot P7k: and a search only while the user is shown its words.
  const reading =
    (call.name === READ_WEB_PAGE || call.name === SEARCH_WEB) && call.status === undefined;
  if (call.name !== RUN_COMMAND && !copying && !reading) {
    return view;
  }
  // Lot P5b: the card, open or ended: the whole command as it was judged, never cut.
  if (card !== undefined && call.status === undefined) {
    view.command = card;
    if (card.state === "asking" || card.state === "long") {
      view.status = "awaiting";
    }
  } else if (call.status !== undefined) {
    const named = targetOf(call.name, call.arguments);
    const address = copying ? parseRepositoryAddress(named) : undefined;
    const text = address === undefined ? named : copyCommand(address);
    const output = call.command === undefined ? undefined : outputOfResult(call.result ?? "");
    view.command = {
      text,
      state: "ended",
      ...(output === undefined ? {} : { output: viewOutput(output, output.length) }),
      ...(call.command === undefined || call.command === "running" ? {} : { end: call.command }),
    };
  }
  return view;
}
