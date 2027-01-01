/**
 * Every sentence the user can read, in English, in one place. Machine codes cross module
 * boundaries; they become sentences here and nowhere else. No address literal lives here, except
 * documentation links.
 */
import type { ConnectionReport, ConnectionState } from "./client";
import type { FailureReason, LicenceFacts, LicenceReason, MachineCode } from "./codes";
import type { OverflowNumbers } from "./codes";
import {
  HOOK_TIME_LIMIT_MS,
  MAX_HOOKS,
  type AskReason,
  type BackgroundEnd,
  type BackgroundEndState,
  type CommandEnd,
  type HookEnd,
  type RefusedReason,
} from "./commands";
import { MAX_STEPS } from "./agent";
import type { NoServerReason } from "./discovery";
import type { WebFailure } from "./pages";
import {
  MAX_FOREIGN_TOOLS,
  MAX_PROGRAMS,
  MCP_REQUEST_SECONDS,
  isLoaderVariable,
  type CommandRefusal,
  type McpEnd,
} from "./programs";
import type { ServerEdition } from "./platform";
import type { ComputedTable, TableDoubt, TableFilter, TableMissing, TableReason } from "./tables";
import type { ToolReason } from "./tools";
import type { AnswerReport, CheckKind } from "./report";
import type { ClaimFault, ClaimedCheck } from "./claims";
import { MAX_IMAGES_PER_REQUEST } from "./conversation";
import { MAX_IMAGE_BYTES } from "./workspace";
import { MAX_QUEUED_MESSAGES } from "./protocol";
import { MAX_REMOVED_LINES, type EditRisk } from "./modes";

/**
 * Lot P4l: what every sentence of a refusal for want of a licence ends with: nothing the user
 * wrote is lost, and nothing needs a reload.
 */
export const LICENCE_TAIL =
  "Your conversation is kept: once this is solved, send your message again.";

function licenceSentence(start: string): string {
  return `${start} ${LICENCE_TAIL}`;
}

/** One sentence per machine code. */
export const CODE_MESSAGES: Record<MachineCode, string> = {
  ide_surface_off:
    "The server has not turned on the editor surface. Ask the administrator to run: cabinet config set IDE_ENABLED=on, then cabinet restart.",
  key_needed:
    "The server needs a valid API key. Choose Set API Key and enter the key the administrator created for this computer.",
  unreachable:
    "The server cannot be reached. Check the address, that the server is running, and that this computer is on the same network.",
  certificate_untrusted:
    "This computer does not trust the server's certificate. Choose Select CA File and pick the ca.pem file the administrator gave you, and make sure the server address uses a name that the certificate lists.",
  ide_api_mismatch:
    "The server speaks a different version of the editor interface than this extension. Update the extension or the server so that both use the same version.",
  timeout:
    "The server did not answer in time: nothing arrived for the number of seconds set in the request timeout setting.",
  cancelled: "The request was cancelled.",
  server_not_configured:
    "No server is configured and none was found on this computer. Set the server address in the settings.",
  invalid_server_url:
    "The server address is not valid. It must start with http:// or https:// and contain only a host name or an IP address and, if needed, a port.",
  ca_file_unreadable:
    "The authority file cannot be read. Older server installations have no public copy of it: ask the administrator for ca.pem and choose it with Select CA File.",
  ca_file_not_certificate:
    "The authority file is not a certificate in PEM format. Choose the ca.pem file the administrator gave you.",
  ca_file_has_private_key:
    "The authority file contains a private key. It was refused. Choose the public ca.pem file; never share a private key.",
  response_too_large:
    "The server's answer is larger than this extension accepts, so it was dropped.",
  bad_response:
    "The server answered, but not in the expected format. Check that the address is the server's.",
  redirect_refused:
    "The server answered with a redirect, which this extension does not follow. Check the server address.",
  unexpected_response:
    "The server answered in a way this extension does not understand. Check that the address is the server's.",
  server_error: "The server reported an internal problem. Try again, or ask the administrator.",
  invalid_stream: "The server's answer stream was damaged and was stopped.",
  stream_error: "The server reported an error while answering.",
  stream_truncated:
    "The server's answer stopped before it was complete, and sending it again did not help. Try again in a moment; if it happens again, ask the administrator to check the server.",
  invalid_request: "The server refused the request as malformed.",
  model_alias_not_allowed: "The server does not offer this model.",
  model_not_permitted: "The server does not allow this model for this request.",
  context_too_large:
    "The conversation is too long for this model. Start a new chat or attach less.",
  payload_too_large: "The request is larger than the server accepts. Attach less.",
  provider_capability_unsupported:
    "This model cannot do what the request asked (for example read images).",
  provider_unreachable:
    "The server cannot reach its model engine. Ask the administrator to check the server.",
  provider_error: "The model engine reported an error. Try again.",
  empty_answer: "The model returned nothing. Try again.",
  server_busy: "The server is busy with other requests. Try again in a moment.",
  user_busy:
    "This computer already has as many requests waiting on the server as it may. Wait for one of them to end, then try again.",
  server_silent:
    "The connection to the server was lost: nothing came from it, and sending the request again did not help. Check that the server is running, then try again.",
  rate_limited: "Too many requests were sent. Wait a moment and try again.",
  // Lot P4l: the general case of a refusal for want of a licence (an unknown or absent reason).
  licence_required: licenceSentence(
    "The AI server's licence is not valid, so it answers no new request. Ask the person who manages the server.",
  ),
};

/**
 * Lot P6d (D-079, D-080): the Personal edition of the server runs in its user's own profile, so
 * nobody else can act on it and nothing asks for administrator rights. These sentences take the
 * place of the ones that send the user to an administrator. Their commands were typed in Command
 * Prompt on the files of the edition's package 0.1.47 (docs/DECISIONS.md, D-080).
 */
const PERSONAL_HOW =
  "You can do it yourself, without administrator rights: open Command Prompt from the Start menu and type";
const PERSONAL_RESTART =
  "restart the server yourself, without administrator rights: open Command Prompt from the Start menu and type: cabinet restart";

const PERSONAL_CODE_MESSAGES: Partial<Record<MachineCode, string>> = {
  ide_surface_off: `The server of this computer does not accept editors yet. ${PERSONAL_HOW}: cabinet config set IDE_ENABLED=on, press Enter, then type: cabinet restart. Then send your message again.`,
  key_needed: `The server of this computer needs an API key. ${PERSONAL_HOW}: cabinet keys create --name vscode (another name if this one is taken). Copy the key it shows, then choose Set API Key here and paste it.`,
  unreachable:
    "The server of this computer does not answer. It runs only while its icon is there: open Assistant Cabinet Server Personal from the Start menu, wait a minute, then try again.",
  server_error: `The server of this computer reported an internal problem. Try again. If it happens again, ${PERSONAL_RESTART}.`,
  stream_truncated: `The server's answer stopped before it was complete, and sending it again did not help. Try again in a moment. If it happens again, ${PERSONAL_RESTART}.`,
  provider_unreachable: `The server of this computer cannot reach its model engine. To repair it, ${PERSONAL_RESTART}.`,
  licence_required: licenceSentence(
    "The licence of this computer's AI server is not valid, so it answers no new request. It uses the licence of the Assistant Cabinet application: open that application and look at its licence in the settings.",
  ),
};

/**
 * Lot P4l (server D-154): one sentence per reason of a `licence_required` refusal, each saying who
 * can act. `ended` has two: with the end date (`{date}`) and without it. `this_computer_only` never
 * names a date: the server's is in the future, not an end.
 */
export const LICENCE_MESSAGES: Record<LicenceReason, string> & { endedOn: string } = {
  missing: licenceSentence(
    "The AI server has no licence yet, so it answers no new request. The person who manages the server can enter its activation code there.",
  ),
  ended: licenceSentence(
    "The AI server's licence has ended, so it answers no new request until it is renewed. Ask the person who manages the server.",
  ),
  endedOn: licenceSentence(
    "The AI server's licence ended on {date}, so it answers no new request until it is renewed. Ask the person who manages the server.",
  ),
  released: licenceSentence(
    "The AI server's licence is now used by another server, so this one answers no new request. Ask the person who manages the server.",
  ),
  invalid: CODE_MESSAGES.licence_required,
  this_computer_only: licenceSentence(
    "This AI server answers only on its own computer: its licence does not include a shared server. Use the panel on the server's computer, or ask the person who manages the server about a licence with a shared server.",
  ),
};

/**
 * Lot P4l: the sentence of a `licence_required` refusal. The end date of `ended` is written in the
 * user's own format, its month in words so that it is never ambiguous; `format` is for the tests.
 */
export function describeLicence(
  licence: LicenceFacts | undefined,
  format: { locale?: string; timeZone?: string } = {},
  edition: ServerEdition = "server",
): string {
  // Lot P6d: whatever the reason, the user of a Personal edition acts in the desktop application.
  if (edition === "personal") {
    return describeCode("licence_required", edition);
  }
  const reason = licence?.reason;
  if (reason === undefined) {
    return CODE_MESSAGES.licence_required;
  }
  if (reason === "ended" && licence?.validUntil !== undefined) {
    const date = new Intl.DateTimeFormat(format.locale, {
      dateStyle: "long",
      ...(format.timeZone === undefined ? {} : { timeZone: format.timeZone }),
    }).format(new Date(licence.validUntil * 1000));
    return LICENCE_MESSAGES.endedOn.replace("{date}", date);
  }
  return LICENCE_MESSAGES[reason];
}

export function describeCode(code: MachineCode, edition: ServerEdition = "server"): string {
  return (edition === "personal" ? PERSONAL_CODE_MESSAGES[code] : undefined) ?? CODE_MESSAGES[code];
}

/** Why no server could be found (the settings that fix it are named). */
export const NO_SERVER_MESSAGES: Record<NoServerReason, string> = {
  invalid_server_url: CODE_MESSAGES.invalid_server_url,
  autodiscover_off:
    "No server address is set and automatic discovery is off. Set the server address in the settings, or turn automatic discovery on.",
  unsupported_platform:
    "Automatic discovery works only on Windows, macOS and Linux. Set the server address in the settings.",
  no_installation:
    "No server is installed on this computer. Set the server address in the settings.",
  no_settings:
    "The server's settings file was found but holds no address. Set the server address in the settings.",
  invalid_port:
    "The server's settings file has a port that is not valid. Set the server address in the settings.",
  invalid_address:
    "The server's settings file has an address that is not valid. Set the server address in the settings.",
  no_tls_names:
    "The server uses HTTPS on all addresses but lists no certificate name. Set the server address in the settings.",
};

export function describeNoServer(reason: NoServerReason): string {
  return NO_SERVER_MESSAGES[reason];
}

export const STATUS_LABELS: Record<ConnectionState, string> = {
  connected: "Cabinet: connected",
  off: "Cabinet: off",
  key_needed: "Cabinet: key needed",
  unreachable: "Cabinet: unreachable",
  certificate: "Cabinet: certificate",
  version: "Cabinet: version",
  error: "Cabinet: error",
};

export const STATUS_TOOLTIP = "Assistant Cabinet Coder. Click to manage the connection.";

/**
 * Lot P4b (D-123, finding F1 of `docs/SECURITY.md`): whether an address sends the key and the code
 * in clear text over a network: plain HTTP to a host that is not this computer's loopback.
 */
export function isPlainNetworkAddress(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  return parsed.protocol === "http:" && !isLoopbackAddress(url);
}

/** Lot P4b (F1, F13): whether an address is this computer's own (`127.x`, `::1`, `localhost`). */
export function isLoopbackAddress(url: string): boolean {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  return host === "localhost" || host === "[::1]" || /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host);
}

/** Lot P4b (F13): said by Test Connection for a network address found in the settings file. */
export const DISCOVERED_NETWORK_NOTE =
  "This address was found in the settings file of the server installed on this computer. Check that it is your server's address.";

/** Lot P4b (F1): said wherever the key or the address is shown, for a plain network address. */
export const PLAIN_HTTP_WARNING =
  "This address uses plain HTTP over the network: your key, your messages and your code cross it unencrypted. Ask your administrator for the server's HTTPS address.";

/** Lot P4b (F1): the status bar's tooltip, with the warning for a plain network address. */
export function statusTooltip(url: string | undefined): string {
  return url !== undefined && isPlainNetworkAddress(url)
    ? `${STATUS_TOOLTIP}\n${PLAIN_HTTP_WARNING}`
    : STATUS_TOOLTIP;
}

/**
 * Lot P7i (D-118): the mark of completion while typing in the status bar, shown while the setting
 * is on and the server offers it. The icons are the editor's own.
 */
export const COMPLETION_STATUS = {
  on: "$(sparkle) Complete",
  paused: "$(circle-slash) Complete",
  onTooltip:
    "Assistant Cabinet Coder completes while you type: the code around the cursor is sent to the server at each pause. Click to pause.",
  pausedTooltip:
    "Completion while typing is paused: nothing is sent. Click to resume. It resumes by itself when the window reloads.",
};

export const UI = {
  outputChannelName: "Assistant Cabinet Coder",
  manageTitle: "Assistant Cabinet Coder",
  managePlaceholder: "Choose what to do",
  manageItems: {
    setKey: "Set API Key",
    clearKey: "Clear API Key",
    selectCaFile: "Select CA File",
    testConnection: "Test Connection",
    showOutput: "Show Output",
  },
  keyPrompt: "API key for this server",
  // Lot P4b (F1): the key's prompt when the address is plain HTTP over the network.
  keyPromptPlain: `API key for this server. ${PLAIN_HTTP_WARNING}`,
  keyPlaceholder: "Paste the key the administrator gave you",
  keyPlaceholderPersonal: "Paste the key shown by: cabinet keys create --name vscode",
  keyInvalid: "That key cannot be used: it must be one line of visible characters, without spaces.",
  keySaved: "The API key was saved in the secret store.",
  keyCleared: "The API key was removed.",
  noServerForKey: "Set the server address first: the key is kept per server.",
  caDialogTitle: "Select the authority file (ca.pem)",
  caDialogButton: "Use This File",
  caSaved: "The authority file was set.",
  testing: "Testing the connection...",
  actionSetKey: "Set API Key",
  actionSelectCaFile: "Select CA File",
  actionOpenSettings: "Open Settings",
  // Lot P8m (D-122): said once, at the first start after the installation, because beside the
  // editor's own Chat the panel's tab may sit behind the right side bar's overflow menu.
  firstStart:
    "Assistant Cabinet Coder is installed. Its chat panel, Cabinet Coder, is in the side bar on the right of the window.",
  firstStartOpen: "Open the Panel",
} as const;

function yesNo(value: boolean): string {
  return value ? "yes" : "no";
}

function tokens(value: number | undefined): string {
  return value === undefined ? "unknown" : `${value} tokens`;
}

/** The text of the Test Connection dialog: a headline and the lines under it. */
export function formatReport(
  report: ConnectionReport,
  serverUrl: string,
  edition: ServerEdition = "server",
  discovered = false,
): { ok: boolean; headline: string; detail: string } {
  const lines: string[] = [`Server: ${serverUrl}`];
  // Lot P4b (finding F13): an address of the network read from this computer's settings file.
  if (discovered && !isLoopbackAddress(serverUrl)) {
    lines.push(DISCOVERED_NETWORK_NOTE);
  }
  if (isPlainNetworkAddress(serverUrl)) {
    lines.push(`Warning: ${PLAIN_HTTP_WARNING}`);
  }
  if (report.failure !== undefined && report.failure.call === "health") {
    lines.push("Health check: failed.");
    lines.push(describeCode(report.failure.code, edition));
    if (report.failure.detail !== undefined) {
      lines.push(`Technical detail: ${report.failure.detail}`);
    }
    return { ok: false, headline: "Cannot reach the server", detail: lines.join("\n") };
  }
  lines.push("Health check: the server answered.");
  if (report.failure !== undefined || report.models === undefined) {
    const failure = report.failure ?? { code: "unexpected_response" as const };
    lines.push(describeCode(failure.code, edition));
    if ("detail" in failure && failure.detail !== undefined) {
      lines.push(`Technical detail: ${failure.detail}`);
    }
    return {
      ok: false,
      headline: "The server is reachable but not ready",
      detail: lines.join("\n"),
    };
  }
  const { models, features, ideApi } = report.models;
  lines.push(`Editor interface version: ${ideApi}`);
  lines.push(
    `Features: agents ${yesNo(features.agents)}, document analysis ${yesNo(features.documentAnalysis)}, image description ${yesNo(features.imageDescription)}`,
  );
  lines.push(`Models (${models.length}):`);
  if (models.length === 0) {
    lines.push(describeNoModels(edition));
  }
  for (const model of models) {
    lines.push(
      `- ${model.id}: window ${tokens(model.contextWindow)}, output up to ${tokens(model.maxOutputTokens)}, tools ${yesNo(model.tools)}, vision ${yesNo(model.vision)}`,
    );
  }
  for (const model of models.filter((candidate) => !candidate.tools)) {
    lines.push(
      `Note: ${model.id} does not report tool calling: in the chat panel it can only chat, without reading or changing files.`,
    );
  }
  const headline =
    models.length === 1
      ? "Connected: 1 model available"
      : `Connected: ${models.length} models available`;
  return { ok: true, headline, detail: lines.join("\n") };
}

/**
 * The sentence of a `context_too_large` refusal that carries the server's numbers. The token
 * figure is the server's own estimate (about 2 characters per token), so it is called an estimate.
 * Without numbers the sentence of `CODE_MESSAGES.context_too_large` is used.
 * `model` names the alias and its own maximum window when the server reported one (server D-101,
 * Lot P1): the sentence then says how far the window can be raised, or that it cannot.
 */
export function describeOverflow(
  numbers: OverflowNumbers,
  model?: { alias: string; maxContextWindow: number | null },
  edition: ServerEdition = "server",
): string {
  // Lot P6d: who can raise a limit, and how the command is typed there.
  const who = edition === "personal" ? "You" : "An administrator";
  const sudo = edition === "personal" ? "in Command Prompt" : "with sudo on macOS";
  const maximum = model?.maxContextWindow ?? null;
  if (numbers.kind === "window") {
    // Lot P2r (server D-128): the engine itself refused a conversation longer than its window.
    const start = `The conversation is too long for this model's window of ${numbers.contextWindow} tokens: the model engine refused it. Start a new chat or attach less.`;
    return model !== undefined && maximum !== null && maximum > numbers.contextWindow
      ? `${start} ${who} can raise this model's window, up to its maximum of ${maximum} tokens, with: cabinet models context ${model.alias} <tokens> (${sudo}).`
      : start;
  }
  if (numbers.kind === "tokens" && model !== undefined && maximum !== null) {
    const start = `The conversation is too long for this model: the server estimates about ${numbers.estimatedTokens} tokens for a window of ${numbers.contextWindow} tokens. Start a new chat or attach less.`;
    return maximum > numbers.contextWindow
      ? `${start} ${who} can raise this model's window, up to its maximum of ${maximum} tokens, with: cabinet models context ${model.alias} <tokens> (${sudo}).`
      : `${start} The window is already this model's maximum (${maximum} tokens): choose a model with a larger window for a long conversation.`;
  }
  if (numbers.kind === "tokens") {
    return `The conversation is too long for this model: the server estimates about ${numbers.estimatedTokens} tokens for a window of ${numbers.contextWindow} tokens. Start a new chat or attach less. ${who} can raise the model's window, up to the model's own maximum, with: cabinet models context <model> <tokens> (${sudo}).`;
  }
  return `The conversation is too long for this server: ${numbers.chars} characters for a limit of ${numbers.limit}. Start a new chat or attach less. ${who} can raise the limit with: cabinet config set IDE_MAX_CONTEXT_CHARS=<characters>, then cabinet restart (${sudo}).`;
}

/**
 * Every text of the extension's chat panel. The webview holds no sentence of its own: it receives
 * these labels from the extension and shows them with `textContent`.
 */
export const PANEL = {
  viewTitle: "Chat",
  // The icons' tooltips (the buttons show no word).
  send: "Send",
  stop: "Stop",
  newConversation: "New conversation",
  history: "History",
  back: "Back",
  delete: "Delete",
  copy: "Copy",
  copied: "Copied",
  model: "Model",
  noModel: "No model",
  placeholder: "Ask the model",
  reading: "Reading the request",
  // Lot P2r: the model's reasoning arrives, no text yet.
  thinking: "Thinking",
  answering: "Answering",
  seconds: "s",
  historyEmpty: "No saved conversation yet.",
  // Lot P7e: the search in the titles of the saved conversations.
  historySearch: "Search the titles",
  historyNone: "No title holds these words.",
  stoppedAnswering: "Stopped.",
  stoppedReading:
    "Stopped before the first word arrived. An older server finishes reading the request before it takes the next one, so your next message may wait a moment.",
  interrupted: "This answer was interrupted: VS Code closed or reloaded the window while it came.",
  lengthReached: "The answer stopped at the model's output ceiling.",
  untitled: "New conversation",
  tooLong: (limit: number): string =>
    `The message is longer than the panel accepts (${limit} characters). Send a shorter message.`,
  deleteConfirm: (title: string): string =>
    `Delete the conversation "${title}"? It is removed from this computer and cannot be restored.`,
  saveFailed:
    "The conversation could not be saved on this computer. It stays open in the panel; check the free disk space.",
  loadFailed: "The saved conversations could not be read.",
  unreadableConversation:
    "This saved conversation cannot be read: its file is damaged or was written by a newer version. It was left on disk unchanged.",
  deleteFailed: "The conversation could not be deleted.",
  modelGone:
    "The model of this conversation is no longer offered by the server. Choose another one.",
  /** Lot P9a (D-128): a window of several folders that the panel has no conversation for yet. */
  severalFolders:
    "This window holds several folders. VS Code keeps the panel's conversations and model for each set of folders: those of a folder you opened alone come back when you open it alone again.",
  noModels: "The server offers no model. Ask the administrator to add one.",
  /** Lot P6d: the same on a Personal edition, whose own models are kept for the desktop application. */
  // Lot P8m (server's answer to our section 28): the memory is said before the 3.3 GB download,
  // which a computer of 8 to 15 GB would make for nothing.
  noModelsPersonal: `The server of this computer has no model for code yet; the smallest one needs a computer with 16 GB of memory or more. ${PERSONAL_HOW}: cabinet models install coder-mini (3.3 GB to download), and confirm. Then send your message again.`,
  /** Lot P4a: the model list says the server's engine is down (every model without its facts). */
  runtimeDown:
    "The server is running but its model engine is not, so no model can answer or use tools now. Ask the administrator to start the server again; the panel checks again at your next message.",
  runtimeDownPersonal: `The server of this computer is running but its model engine is not, so no model can answer or use tools now. To repair it, ${PERSONAL_RESTART}. The panel checks again at your next message.`,
  // Images (Lot P2a): the attach button's tooltips, the file dialog, the notes about images.
  attach: "Attach an image",
  attachNeedsVision:
    "This model cannot see images. Choose a model that can see to attach an image.",
  attachDialogTitle: "Attach an image",
  attachDialogButton: "Attach",
  removeImage: "Remove the image",
  image: "Image",
  imageMissing: "Image not available",
  // Lot P4i: the enlarged view of an image and the walk through the images beside it.
  enlargeImage: "Enlarge the image",
  viewerTitle: "Enlarged image",
  viewerPrevious: "Previous image",
  viewerNext: "Next image",
  viewerClose: "Close the enlarged image",
  viewerPlace: "{n} of {total}",
  viewerRealSize: "Show the image at its real size",
  viewerFit: "Fit the image to the panel",
  viewerCannotShow: "This image cannot be shown.",
  imageType: "Only PNG, JPEG, WebP and GIF images can be attached.",
  imageTooLarge: `The image is larger than ${MAX_IMAGE_BYTES / (1024 * 1024)} MB, the most the server accepts. Attach a smaller one.`,
  imageUnreadable: "The image could not be read.",
  tooManyImages: `At most ${MAX_IMAGES_PER_REQUEST} images can be attached to one message.`,
  imagesNeedVision:
    "The chosen model cannot see images. Remove the images or choose a model that can see them; your message was not sent.",
  imagesLeftOut: `The oldest images of this conversation were left out of the request: one request carries at most ${MAX_IMAGES_PER_REQUEST} images.`,
  // Lot P2b: the share of the model's window the last request used, shown beside the model.
  contextFill: "Share of the model's window used by the last request",
} as const;

export type PanelLabels = Omit<typeof PANEL, "tooLong" | "deleteConfirm">;

/**
 * The panel's texts for the agent loop and its tools (Lot P0b). The webview receives them with the
 * other labels; the notes under a tool line are built here and sent ready to show.
 */
export const AGENT_PANEL = {
  // The tool lines: a verb, then the path or the searched text.
  toolRead: "Read",
  toolList: "List",
  toolSearch: "Search",
  toolEdit: "Edit",
  toolView: "View",
  // Lot P2c: files found by pattern, a file's outline, a name's definitions and uses.
  toolFind: "Find",
  toolOutline: "Outline",
  toolSymbol: "Symbol",
  // Lot P4c: the editor's problems of a file, a folder or the project.
  toolProblems: "Problems",
  // Lot P5b: a command in the editor's terminal.
  toolCommand: "Command",
  // Lot P7g: what a command in the background wrote.
  toolCommandOutput: "Command output",
  // Lot P6c: a figure computed by the desktop application.
  toolTable: "Calculation",
  // Lot P7b: an outside repository, copied to be read.
  toolRepository: "Repository",
  // Lot P7d: a web page read by the desktop application.
  toolWebPage: "Web page",
  // Lot P7k: a search inside a known site, through the desktop application.
  toolWebSearch: "Web search",
  // Lot P7f: a file deleted, a file moved or renamed, a name renamed everywhere by the editor.
  toolDelete: "Delete",
  toolMove: "Move",
  toolRename: "Rename",
  moveTarget: "{from} to {to}",
  renameTarget: "{name} to {newName} (from {path})",
  // Lot P8b: a skill the model chose, by its name.
  toolSkill: "Skill",
  // Lot P8f: a question the model asks, with its choices.
  toolQuestion: "Question",
  toolOther: "Tool",
  // The target of a List line for the workspace folder itself, when its name is not known.
  projectFolder: "the project folder",
  // The icons' tooltips of a change waiting for a decision.
  accept: "Accept",
  reject: "Reject",
  showDiff: "Show the change",
  // The phases that follow a step of the model.
  runningTool: "Using a tool",
  awaitingDecision: "Waiting for your decision",
  // Lot P2r: the loop goes on by itself until this ceiling, which spares the shared server.
  stepLimit: `The model used the ${MAX_STEPS} steps allowed for one message and was stopped, to spare the shared server. Click Continue, or send another message, to let it go on.`,
  // Lot P2r: the loop ended by itself because its last steps only repeated calls already made.
  circles:
    "The model went round in circles: its last steps only repeated calls it had already made, so the task was ended. Send another message to guide it.",
  // Lot P2r: the phase while the panel waits before sending a failed request again.
  // Lot P8m: said of a lost connection too, so it names no cause.
  pausing: "Waiting a moment before trying again",
  // Lot P2d: the button under an answer stopped at the step limit.
  continueTask: "Continue",
  // Lot P2d: the phase while the model writes the summary of the earlier messages.
  summarising: "Summarising the earlier messages",
  toolsUntrusted:
    "Tools are off: this workspace is not trusted, so the model can only chat. Trust the workspace to let it read and change files.",
  toolsNoFolder: "Tools are off: open a folder to let the model read and change its files.",
  toolsModel:
    "This model does not report tool calling, so it can only chat. Choose another model to let it read and change files.",
} as const;

/**
 * The line that says which project memory file the agent reads (Lot P2d), and, when the file is
 * longer than its share of the window, how much of it.
 */
export function describeMemory(file: string, cut: boolean, chars: number): string {
  return cut
    ? `Project instructions: ${file} (its first ${chars.toLocaleString("en-US")} characters).`
    : `Project instructions: ${file}.`;
}

/** Lot P8g (D-102): the line that says the user's own rules go with every request, and if cut. */
export function describeUserRules(cut: boolean): string {
  return cut
    ? "Your rules: their start only, to fit this model's window (Manage > Your Rules opens them)."
    : "Your rules.";
}

/** Lot P8g (D-102): the texts of Remember this and of the user's rules file. */
export const MEMORY_PANEL = {
  /** The item of a message's menu. */
  remember: "Remember this",
  rememberLine: "Keep this as a rule the agent reads in every request",
  /** The box that shows the sentence to keep, for the user to correct. */
  rememberTitle: "Remember this",
  rememberPrompt:
    "The sentence the agent will read in every request. Correct it, then press Enter (at most 300 characters).",
  /** The places to keep it, and No. */
  placeTitle: "Where should it be kept?",
  placeProject: "Save in the project",
  placeProjectDetail:
    "Added to AGENTS.md at the project's root, in its section Remembered for the agent: the team sees it in git.",
  placeUser: "Save for me",
  placeUserDetail: "Added to your own rules, read in every project on this computer.",
  placeNo: "No",
  /** What was done. */
  savedProject: "Kept in AGENTS.md. Undo in that file takes it back.",
  savedUser: "Kept in your rules. Undo in that file takes it back.",
  notSaved: "Nothing was kept: the file could not be changed.",
  /** A secret is never kept. */
  secret:
    "Not kept: the sentence looks like a password, a key or a token. Write such a thing where secrets belong, never in a rules file.",
  /** Manage. */
  manageItem: "Your Rules",
  manageDetail:
    "Your own rules for every project, read with each request (a file on this computer).",
  /** The text of a new rules file. */
  newFile:
    "# My rules\n\nWrite here what the agent should follow in every project: the way you like code written, the tools you use. The project's own AGENTS.md wins where it says otherwise.\n",
} as const;

/** Lot P8i (D-104): the buttons of a code block, and the export of a conversation. */
export const CODE_PANEL = {
  insertCode: "Insert",
  insertCodeTitle: "Insert at the cursor of the editor in front (the editor's Undo takes it back)",
  newCodeFile: "New File",
  newCodeFileTitle: "Open in a new untitled file, not saved",
  openDiagram: "Open the Diagram",
  openDiagramTitle: "Draw this diagram in VS Code's Markdown preview",
  noEditor:
    "Open a file in the editor and put the cursor where the code should go, then try again.",
  /** History. */
  exportConversation: "Export",
  exportConversationTitle: "Save this conversation as a Markdown file",
  nothingToExport: "This conversation has nothing to export yet.",
  /** The editor's boxes of an export. */
  exportChoiceTitle: "Export the conversation",
  exportWithout: "Without the tools' results",
  exportWithoutDetail:
    "The questions, the answers, the files changed and the commands with their exit codes.",
  exportWith: "With the tools' results",
  exportWithDetail:
    "Adds what each tool returned: the project's code the agent read. Share it only where that code may go.",
  exportSaveLabel: "Export",
  exported: "Conversation exported.",
  exportFailed: "The conversation could not be written there: nothing was saved.",
} as const;

/**
 * Lot P8j (D-105): what a screen reader hears and finds: the headings of the messages and the
 * brief announcements at the end of an answer (the phases keep their own words).
 */
export const ACCESS_PANEL = {
  /** The heading of a message the user sent. */
  headingYou: "You",
  /** The heading of an answer, followed by the model's name. */
  headingAnswer: "Answer from",
  /** Said once when an answer ends well. */
  announceFinished: "Answer finished.",
  /** Said once when an answer ends with a failure, before the failure's sentence. */
  announceFailed: "The answer stopped.",
  /** The conversation's list of messages, for a screen reader. */
  turnsLabel: "Conversation",
} as const;

/** Lot P8h (D-103): the texts of Edit Selection, the edit in place. */
export const INPLACE_PANEL = {
  /** The box at the top of the editor. */
  title: (from: number, to: number): string =>
    from === to ? `Edit line ${from}` : `Edit lines ${from} to ${to}`,
  prompt:
    "What should change in these lines? The change is shown for review before anything is written. Escape closes this box.",
  placeholder: "For example: make it async, add the missing checks",
  /** While the model writes. */
  writing: "Cabinet Coder is writing the change (Escape stops it)",
  waiting: "Cabinet Coder is waiting for its turn on the server (Escape stops it)",
  /** The result, shown for review. */
  shown:
    "The change is in the diff: keep or refuse each part, correct it if you like, then Accept or Reject in its title.",
  continueButton: "Continue in the Panel",
  applied: "Changed. The editor's Undo takes it back.",
  /** Why nothing was sent or nothing is shown, in plain words. */
  ends: {
    no_editor: "Open a file and select the lines to change first.",
    not_file: "This editor does not hold a file of the computer: nothing was sent.",
    untrusted:
      "This folder is not trusted, so nothing of it is sent. Trust the folder (Manage Workspace Trust) to edit in place.",
    excluded:
      "This file is excluded by the files.exclude or search.exclude settings: nothing was sent.",
    too_large:
      "These lines are too many for an edit in place: nothing was sent. Continue in the panel, where the agent reads the file as it needs.",
    no_function: "No function around the cursor: select the lines to change first, then try again.",
    no_model: "No model is ready: open the Cabinet Coder panel to choose one, then try again.",
    no_server: "The server cannot be reached: nothing was sent. Test Connection says why.",
    stopped: "Stopped: nothing was changed.",
    failed:
      "The server did not finish the change: nothing was changed. Try again, or continue in the panel.",
    empty: "The model's answer was empty: nothing was changed.",
    not_code:
      "The model answered with words, not with the code alone: nothing was changed. Continue in the panel to talk it through.",
    unchanged: "The model left these lines as they were: nothing to review.",
    changed:
      "The file changed while the change was written, or before it was accepted: nothing was applied. Try again on the file as it is now.",
  },
} as const;

/**
 * Lot P8b (D-094): the line under the conversation that says which skills the model may choose, and
 * how many were left out to fit the window (never in silence).
 */
export function describeSkills(offered: number, leftOut: number): string {
  const count = offered === 1 ? "1 skill" : `${offered} skills`;
  const left =
    leftOut === 0
      ? ""
      : ` ${leftOut === 1 ? "1 more was" : `${leftOut} more were`} left out to fit this model's window (Manage > Skills lists them all).`;
  return `Skills the model may use: ${count}.${left}`;
}

/** Lot P8b: the texts of Manage > Skills. */
export const SKILL_PANEL = {
  manageItem: "Skills",
  title: "Skills the model may choose",
  placeholder: "Tick the skills the model may use in this workspace",
  none: "No skill found. A skill is a folder with a SKILL.md, in .agents/skills of the project or of your home folder.",
  places: {
    project: "this project",
    user: "your own (~/.agents/skills)",
    extension: "Cabinet Coder",
  },
} as const;

/**
 * The title of a summary shown above the answer it was written for (Lot P2d): how many earlier
 * messages of the user it stands for in the requests.
 */
export function describeSummary(turns: number): string {
  const messages = Math.floor(turns / 2);
  return messages === 1
    ? "The first message of this conversation is summarised to fit the model's window (the conversation keeps it)."
    : `The first ${messages} messages of this conversation are summarised to fit the model's window (the conversation keeps them all).`;
}

/** Said under an answer whose requests the engine failed and the panel sent again (Lot P2d). */
export function describeResends(count: number): string {
  return count === 1
    ? "The model engine failed once while writing this answer; the request was sent again."
    : `The model engine failed ${count} times while writing this answer; each time the request was sent again.`;
}

/**
 * Said under an answer one of whose steps the panel tried again, after a pause, once its resends
 * had failed (Lot P2r).
 */
export function describeRetries(count: number): string {
  return count === 1
    ? "The engine kept failing on one step, so the panel waited and tried that step again."
    : `The engine kept failing, so the panel waited and tried a step again ${count} times.`;
}

/** The sentence of an engine's failure whose kind the server named (Lot P2r, server D-127). */
export const FAILURE_MESSAGES: Record<FailureReason, string> = {
  tool_call_parse:
    "The model wrote a tool call the engine could not read, again after the request was sent again.",
  runner_stopped:
    "The model engine stopped while answering, again after the panel waited and sent the request again. Ask the administrator to check the server.",
  out_of_memory:
    "The model does not fit in the server's memory now, even after the panel waited. Try again later or choose a smaller model.",
  runtime_error: "The model engine reported an error while answering.",
  timeout: "The model engine did not answer in time.",
  malformed_stream: "The model engine's answer was damaged.",
  model_not_installed:
    "This model is not installed in the server's engine. Choose another model, or ask the administrator to install it.",
  no_output: "The model returned nothing the engine could read, again after it was sent again.",
  reasoning_only: "The model ended while still reasoning, with no answer.",
  cut_reasoning:
    "The model's reasoning reached its output ceiling before any answer. Ask for a smaller piece of the task, or choose a model with a larger output ceiling.",
};

/** Lot P6d: the kinds whose sentence sends the user to an administrator, for a Personal edition. */
const PERSONAL_FAILURE_MESSAGES: Partial<Record<FailureReason, string>> = {
  runner_stopped: `The model engine stopped while answering, again after the panel waited and sent the request again. To repair it, ${PERSONAL_RESTART}.`,
  model_not_installed: `This model is not installed in the server's engine. Choose another model, or install it. ${PERSONAL_HOW}: cabinet models install <model>.`,
};

/** The sentence of a failure: the kind's own when the server named one, else the code's. */
export function describeFailure(
  code: MachineCode,
  reason?: FailureReason,
  edition: ServerEdition = "server",
): string {
  if (reason === undefined) {
    return describeCode(code, edition);
  }
  return (
    (edition === "personal" ? PERSONAL_FAILURE_MESSAGES[reason] : undefined) ??
    FAILURE_MESSAGES[reason]
  );
}

/** Lot P6d: the server offers no model, said to the person who can add one. */
export function describeNoModels(edition: ServerEdition = "server"): string {
  return edition === "personal" ? PANEL.noModelsPersonal : PANEL.noModels;
}

/** Lot P6d: the server's engine is down, said to the person who can start it. */
export function describeRuntimeDown(edition: ServerEdition = "server"): string {
  return edition === "personal" ? PANEL.runtimeDownPersonal : PANEL.runtimeDown;
}

/**
 * Lot P6d (D-079): under an answer, how many edits the user rejected and how many were accepted in
 * part, counted from the steps and never read in the model's text; `undefined` when none was.
 */
export function describeRefusedEdits(rejected: number, inPart: number): string | undefined {
  const edits = (count: number): string => (count === 1 ? "1 edit" : `${count} edits`);
  if (rejected === 0) {
    return inPart === 0 ? undefined : `${edits(inPart)} accepted in part`;
  }
  return inPart === 0
    ? `${edits(rejected)} rejected`
    : `${edits(rejected)} rejected, ${inPart} accepted in part`;
}

/** Lot P7e (D-087): every edit of an answer failed, whatever the model says of them. */
export function describeFailedEdits(failed: number): string {
  return failed === 1
    ? "No edit was applied: the only one failed."
    : `No edit was applied: all ${failed} failed.`;
}

/** The title of the editor's diff view of a proposed change. */
export function describeProposalTitle(display: string): string {
  return `${display} (proposed change)`;
}

/**
 * Lot P5c (D-075): the review of an edit change by change, in the panel and in the diff, and the
 * list of the files the conversation changed. The strings go to the webview with the other labels.
 */
export const CHANGE_PANEL = {
  changeAccept: "Accept this change",
  changeReject: "Reject this change",
  changeShow: "Show this change in the diff",
  changeAccepted: "accepted",
  changeRejected: "rejected",
  changeOwn: "written by you",
  /** The files the conversation changed, above the input. */
  changedOne: "1 file changed",
  changedMany: "{n} files changed",
  changedReview: "Review the changes",
  fileShow: "Show the changes of this file",
  fileCreated: "new",
  fileChanged: "changed since, not compared",
  filePartial: "the latest edits only",
  // Lot P7f: a file the conversation deleted, or moved (its earlier path after the words).
  fileDeleted: "deleted",
  fileMoved: "moved from {from}",
} as const;

/** Lot P5c: the place of a change in the proposed file. */
export function describeChangePlace(line: number, count: number): string {
  return count <= 1 ? `Line ${line}` : `Lines ${line}-${line + count - 1}`;
}

/** Lot P5c: the line above the list of an edit's changes. */
export function describeReview(total: number, rejected: number): string {
  const changes = total === 1 ? "1 change" : `${total} changes`;
  return rejected === 0
    ? changes
    : rejected === total
      ? `${changes}, all rejected: the file will stay as it is.`
      : `${changes}, ${rejected} rejected: Accept applies the others.`;
}

/** Lot P5c: the texts of the diff's own bars and of the changes' view, in the editor. */
export const REVIEW_EDITOR = {
  controller: "Cabinet Coder: proposed changes",
  author: "Cabinet Coder",
  bar: (added: number, removed: number, kept: boolean): string => {
    const lines = Math.max(added, removed);
    const what = added === 0 ? "removed" : removed === 0 ? "added" : "changed";
    return `${lines} ${lines === 1 ? "line" : "lines"} ${what}${kept ? ", accepted" : ""}`;
  },
  noChange: "Cabinet Coder: no change at the cursor.",
  allRejected: "Cabinet Coder: every change is rejected. Reject the edit to finish.",
  allReviewed: "Cabinet Coder: every change is reviewed. Accept the edit to apply it.",
  sessionTitle: "Changes of this conversation",
  fileTitle: (display: string): string => `${display} (this conversation)`,
  nothing: "No change of this conversation can be shown.",
  // Lot P7f: the files a waiting rename would change.
  renameTitle: "Proposed rename",
} as const;

/** Lot P8f (D-100): the texts of a plan's document and of its comments, in the editor. */
export const PLAN_EDITOR = {
  controller: "Cabinet Coder: plan",
  author: "You",
  prompt: "Comment this line of the plan",
  placeholder: "What should change here? Start or Ask for a new plan sends it.",
} as const;

const TOOL_REASON_NOTES: Record<ToolReason, string> = {
  unknown_tool: "unknown tool",
  invalid_arguments: "invalid arguments",
  no_workspace: "no folder open",
  invalid_path: "invalid path",
  outside_workspace: "outside the project folder",
  not_found: "not found",
  not_a_file: "not a file",
  not_a_folder: "not a folder",
  too_large: "file too large",
  binary: "not a text file",
  unreadable: "cannot be read",
  not_an_image: "not a PNG, JPEG, WebP or GIF image",
  desktop_document: "PDF or office document: open it in the desktop application",
  invalid_pattern: "pattern not valid or not supported",
  // Lot P9a (D-128).
  ambiguous_path: "the path exists in two folders",
  repeated_call: "same call repeated, not run again",
  too_many_calls: "too many calls in one step, not run",
  // Lot P2w: arguments out of proportion with the model's window.
  call_too_large: "too long for the model's window, not run",
  text_not_found: "text to replace not found",
  text_not_unique: "text to replace found more than once",
  file_missing: "file does not exist",
  file_exists: "file already exists",
  no_change: "nothing to change",
  file_changed: "the file changed meanwhile",
  unsaved_changes: "unsaved changes in the editor",
  not_applied: "could not be applied",
  plan_mode: "no edit in Plan mode",
  // Lot M3 (D-139): the steps of a mission's "fails before, passes after".
  tests_only: "not applied: tests only in this step",
  tests_locked: "not applied: these tests are kept as written",
  // Lot P5b: the note of a refused command names its own reason (`COMMAND_REFUSED_NOTES`).
  command_refused: "not run: never allowed",
  no_terminal: "not run: no terminal for commands in this window",
  // Lot P6c: a calculation's note says more (`TABLE_NOTES`, `describeNotComputed`).
  not_computed: "not computed",
  desktop_closed: "the desktop application does not answer",
  desktop_licence: "needs an active Workstation licence of the desktop application",
  desktop_failed: "the desktop application could not do it",
  // Lot P7f (D-093): the file tools' refusals.
  protected_file: "not deleted: a protected file",
  target_exists: "the new path already exists",
  no_rename: "no language service could rename it",
  name_not_found: "the name is not on that line",
  // Lot P7d: a web page the desktop application did not read.
  not_read: "not read",
  // Lot P7j: the note of such a call names its own end (`PROGRAM_NOTES`).
  program_failed: "the program gave no result",
  // Lot P3: a tool the conversation's role does not allow.
  role_tool: "not part of this role",
  // Lot P2e: a document the desktop application did not give.
  desktop_busy: "the desktop application is busy: try again",
  desktop_outside: "not in the desktop application's folders",
  desktop_not_analysed: "not analysed yet by the desktop application",
  desktop_changed: "changed since the desktop application analysed it",
  desktop_unreadable: "the desktop application could not read it",
  desktop_layout: "the desktop application's index is of another version",
  desktop_kind: "a kind of document the desktop application does not read",
};

/**
 * The agent's modes (Lot P2t, D-052, D-054): the chip beside the send button, its menu, the plan's
 * choices and the undo of an applied edit. Sent to the webview with the other labels.
 */
export const MODE_PANEL = {
  modesTitle: "Modes",
  modesHint: "Shift+Tab switches modes from the input",
  modeChip: "Mode: choose how much the agent may do without asking (Shift+Tab)",
  modeManual: "Manual",
  modeManualLine: "Asks for your approval before each edit.",
  // Lot P4d: the reference's name since 3 December 2026 (its changelog 2.1.335); the machine word
  // stays `edit`.
  modeEdit: "Accept edits",
  modeEditLine:
    "Applies its edits without asking; each can be undone. A risky edit still waits for you.",
  modePlan: "Plan",
  modePlanLine: "Reads and searches only, then presents a plan before any edit.",
  modeAuto: "Auto",
  modeAutoLine:
    "Runs the actions that pass a safety check and pauses for anything risky. Today its actions are reads and edits, as in Accept edits.",
  // The choices under a plan's answer.
  planChoices: "Carry out this plan:",
  planStartManual: "Start in Manual",
  planStartEdit: "Start in Accept edits",
  planStartAuto: "Start in Auto",
  planKeep: "Keep planning",
  // Lot P8f (D-100): the plan as a document beside, and a new plan asked from its comments.
  planOpen: "Open the plan",
  planOpenTitle: "Open the plan beside, to change its text or comment its lines",
  planRevise: "Ask for a new plan",
  // The undo of an applied edit.
  undo: "Undo",
  undoAll: "Undo all",
  undoFileChanged:
    "Not undone: the file changed since the edit, so nothing was changed. Use the editor's Undo or git.",
  undoGone:
    "This edit can no longer be undone here (its file changed, or it was too old or too large to be kept). The editor's own Undo and git remain.",
  undoFailed: "The editor could not undo the edit.",
} as const;

/**
 * Lot P4a (D-064): the model menu's groups (the tested range first) and the Effort row of the
 * modes menu (the reasoning levels of server D-133). The level words are the server's, shown with
 * a capital letter; these are the panel's own texts. Sent to the webview with the other labels.
 */
export const MODEL_PANEL = {
  rangeGroup: "Tested for coding",
  otherGroup: "Other models",
  effortTitle: "Effort",
  effortHint: "How long the model reasons before it answers",
  effortAuto: "Auto",
  effortAutoDefault: "Auto ({level})",
  effortAutoLine: "The level your administrator set for this model; nothing is asked.",
  effortChip: "Effort: {level}",
  /**
   * Lot P4f (the owner's words, D-067): the least and the most level of a model, the level's own
   * word beside them in small. No promise of the same result: each answer shows its durations.
   */
  effortFast: "Fast",
  effortDeep: "Deep",
  /** The notice when the server refused the level chosen and the request went without it. */
  effortRefused:
    "The server did not accept the reasoning level chosen for this model, so the message went with the model's own level. Choose another level in the Modes menu if you wish.",
} as const;

/**
 * Lot P4d (D-068): the composer's queue, the held message, the whole text given back and the
 * invisible characters taken out. Sent to the webview with the other labels (the functions are
 * used by the session only). Figures and kinds only: never a file name or a text.
 */
export const COMPOSER_PANEL = {
  /** The input's placeholder while an answer runs (the reference's words on the owner's screen). */
  queuePlaceholder: "Queue another message...",
  queueTitle: "Queued: sent when the agent can take it",
  queueRemove: "Remove",
  queueEdit: "Edit",
  queueSendNow: "Send now",
  /** For a screen reader, when a message is queued (the reference's words). */
  messageQueued: "Message queued.",
  queueFull: `At most ${String(MAX_QUEUED_MESSAGES)} messages can wait; send or remove one first.`,
  sendAnyway: "Send anyway",
  textBackButton: "Put the whole text back in the composer",
  joinedLabel: "Sent while the agent worked",
  invisibleRemoved: "Removed {count} invisible characters from the pasted text.",
  badge: "An answer ended while the panel was hidden",
  badgeWaiting: "A change waits for your decision",
  /** The line that holds a message too long for the window (figures only). */
  held: (tokens: number, room: number, heaviest: string, larger?: string): string =>
    `Not sent: this message would take about ${formatCount(tokens)} tokens of the model's window, where about ${formatCount(room)} fit. ${heaviest}${larger === undefined ? "" : ` The model ${larger} has a larger window.`} Shorten it, remove a reference or the context, or send it anyway.`,
  heaviestText: (tokens: number): string =>
    `The text you typed weighs about ${formatCount(tokens)}.`,
  heaviestReference: (tokens: number): string => `A reference weighs about ${formatCount(tokens)}.`,
  heaviestSelection: (tokens: number): string =>
    `The selection weighs about ${formatCount(tokens)}.`,
  heaviestConversation: (tokens: number): string =>
    `The earlier messages weigh about ${formatCount(tokens)}: start a new conversation.`,
  /** The line under an answer when part of its message did not reach the model whole. */
  notWhole: (count: number): string =>
    count === 1
      ? "One reference or the selection was too large and did not reach the model whole."
      : `${count} references or selections were too large and did not reach the model whole.`,
  refused: "The message was too long for the model's window and was not taken into account.",
} as const;

/** Lot P6b: the words of the desktop application's own settings, quoted as its user reads them. */
const CHANNEL_SWITCH = '"Settings" > "Extensions" > "Extension channel (LibreOffice and VS Code)"';

/**
 * Lot P6b (D-081): dictation in the composer, through the desktop application. The strings go to
 * the webview with the other labels.
 */
export const DICTATION_PANEL = {
  dictate: "Dictate your message (Alt+D)",
  dictateFinish: "Finish the dictation (Alt+D); Escape drops it",
  dictationStarting: "Opening the microphone...",
  dictationListening: "Listening",
  /** After the seconds. */
  dictationLeft: "{seconds} s left",
  dictationHint: "Click the microphone to finish, Escape to drop it.",
  dictationWriting: "Writing out what was heard...",
  dictationAdded: "The dictated text is in the message box.",
  /** The application's limit was reached: the text is what was heard until then. */
  dictationLimit:
    "The dictation reached the longest time set in the desktop application: the text is what was heard until then. Dictate again to go on.",
  /** The text went to a tab that is no longer the one shown. */
  dictatedElsewhere: (name: string): string =>
    `The dictated text is in the message box of the other tab: ${name}.`,
} as const;

/** Lot P6b: one sentence for each way a dictation gives no text: what to do, and who can do it. */
const DICTATION_MESSAGES: Readonly<Record<string, string>> = {
  channel_no_application:
    "Dictation uses the Assistant Cabinet desktop application, which runs on Windows and macOS only.",
  channel_closed: `Dictation uses the Assistant Cabinet desktop application, and it does not answer. Open it on this computer (install it if it is not there) and check that this switch is on: ${CHANNEL_SWITCH}. Then click the microphone again.`,
  channel_old:
    "The Assistant Cabinet desktop application on this computer is too old for dictation here. Update it to version 0.2.8 or newer, then click the microphone again.",
  channel_unknown:
    "This extension could not understand the Assistant Cabinet desktop application. Update both, then click the microphone again.",
  channel_lost:
    "The Assistant Cabinet desktop application closed the connection, and nothing was written out. Check that it is still open, then dictate again.",
  channel_silent:
    "The Assistant Cabinet desktop application stopped answering, and nothing was written out. Close it and open it again, then dictate again.",
  not_offered:
    "The Assistant Cabinet desktop application on this computer does not offer dictation. Update it, then click the microphone again.",
  not_supported:
    "The Assistant Cabinet desktop application on this computer cannot record here. Update it, then click the microphone again.",
  window:
    "The Assistant Cabinet desktop application started a recording of its own, which stops this one: nothing was written out. Finish there, then dictate again.",
  busy: "The Assistant Cabinet desktop application is recording, reading aloud or writing out a dictation. Wait until it is done, then click the microphone again.",
  speech_busy:
    "Another extension is dictating through the Assistant Cabinet desktop application. Finish there, then click the microphone again.",
  speech_unavailable:
    'The voice is off or not installed in the Assistant Cabinet desktop application, or the microphone stopped. Press the microphone in that application once: it installs what is missing. Its switches are in "Settings" > "Voice".',
  speech_not_heard:
    "No words were heard, so nothing was written. Speak for a few seconds close to the microphone, and try again.",
  language_not_supported:
    'The Assistant Cabinet desktop application cannot dictate in its voice language. Choose another one there, in "Settings" > "Voice" > "Voice language", then dictate again.',
  licence_required:
    'Dictation needs a usable Workstation licence of the Assistant Cabinet desktop application on this computer (the licence of a server does not cover it). See "Settings" > "Licence" in that application. The rest of this panel works without it.',
  rate_limited:
    "Too many dictations were asked in one minute. Wait a minute, then click the microphone again.",
};

/** Where each system lets an application use the microphone. */
const MICROPHONE_SWITCH = {
  windows:
    'In the Windows settings, open "Privacy & security" > "Microphone" and allow desktop apps to use it; on a computer managed by an organisation, its administrator may have to do it.',
  macos:
    'In the macOS settings, open "Privacy & Security" > "Microphone" and allow Assistant Cabinet; on a computer managed by an organisation, its administrator may have to do it.',
} as const;

/** The sentence for a code of the channel, ours or the application's. */
export function describeDictation(code: string, system: "windows" | "macos" = "windows"): string {
  if (code === "speech_no_microphone") {
    return `The Assistant Cabinet desktop application could not open a microphone. Check that one is connected. ${MICROPHONE_SWITCH[system]}`;
  }
  const sentence = Object.hasOwn(DICTATION_MESSAGES, code) ? DICTATION_MESSAGES[code] : undefined;
  // The desktop's section 10: a system that blocks the microphone may give either of these codes.
  if ((code === "speech_not_heard" || code === "speech_unavailable") && sentence !== undefined) {
    return `${sentence} If it happens again, the microphone may be blocked. ${MICROPHONE_SWITCH[system]}`;
  }
  return (
    sentence ??
    "The Assistant Cabinet desktop application could not write out this dictation. Try again; if it happens again, close that application and open it again."
  );
}

/**
 * Lot P8n (D-113): the composer's speaker. Its title says the state and what a click does; the
 * words read aloud are the answer's own or the desktop application's, never one of these.
 */
export const READ_ALOUD_PANEL = {
  off: "Read aloud: off. Click to have the finished answer, and what waits for you, read aloud by the Assistant Cabinet desktop application",
  on: "Read aloud: on. Click to turn it off",
  speaking: "Reading aloud. Click or press Escape to stop",
  unavailable: {
    closed: `Read aloud: the Assistant Cabinet desktop application does not answer. Open it on this computer and check this switch: ${CHANNEL_SWITCH}. Click to turn reading aloud off`,
    old: "Read aloud: the Assistant Cabinet desktop application on this computer is too old to read aloud for VS Code. Update it. Click to turn reading aloud off",
    voice:
      'Read aloud: the Assistant Cabinet desktop application has no voice turned on or installed. See "Settings" > "Voice" there. Click to turn reading aloud off',
    licence:
      'Read aloud needs a usable Workstation licence of the Assistant Cabinet desktop application on this computer. See "Settings" > "Licence" there. Click to turn reading aloud off',
  },
  unavailableVoiceSettings:
    "Read aloud: the Assistant Cabinet desktop application has no voice turned on or installed. Click to open its voice settings (reading aloud turns off)",
} as const;

/**
 * Lot P4e (D-069): the conversation tabs. The strings go to the webview with the other labels; the
 * functions are the sentences the extension writes. A tab's name is the conversation's title, the
 * user's own text: it is shown, never logged.
 */
export const TABS_PANEL = {
  tabsTitle: "Conversations",
  closeTab: "Close",
  /** The reference's word for giving a conversation its own title. */
  retitleTab: "Rename",
  tabWorking: "Working",
  tabWaiting: "Waits for you",
  tabDone: "Answer ready",
  tabQueued: "Waits its turn",
  /** Lot P4f: the mark of a tab whose request waits in the server's line. */
  tabInLine: "Waiting in line",
  openInTab: "Open in a tab",
  /** The editor's confirmation before a tab whose answer runs is closed. */
  closeWorking: "This conversation is still working. Stop its answer and close the tab?",
  closeWorkingButton: "Stop and Close",
  tooMany: (most: number): string =>
    `At most ${String(most)} conversations can be open in tabs. Close one to open another.`,
  deleteWorking:
    "This conversation is working in a tab. Stop its answer before deleting it from History.",
  /** The line of a message that waits for another tab's answer (one tab works at a time). */
  waitsFor: (name: string): string =>
    `Another tab is working (${name}): this message is queued and goes by itself when it ends.`,
  imagesWait: (name: string): string =>
    `Another tab is working (${name}): send this message with its images once it ends.`,
  otherWorks: (name: string): string => `Another tab is working (${name}): try again once it ends.`,
  /** The sign on the panel's icon when several tabs ended or wait while not shown. */
  badgeMany: (count: number): string =>
    `${String(count)} conversations ended or wait for your decision`,
} as const;

/** A tab's name in a sentence: its title, or a plain word when it has none yet. */
export function tabName(title: string): string {
  return title.trim() === "" ? PANEL.untitled : title;
}

/** A count grouped by thousands, as the panel's other figures (`describeMemory`). */
function formatCount(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

/**
 * Lot P3 (D-060): the role picker beside the mode chip. The roles' own names and descriptions are
 * the server administrator's words, drawn as text; these are the panel's.
 */
export const ROLE_PANEL = {
  roleChip: "Role: the instructions and tools your administrator set for this conversation",
  rolesTitle: "Roles",
  roleNone: "No role",
  roleNoneLine: "The panel's own instructions and every tool of the mode.",
  roleShow: "Show the role's instructions",
  roleModel: "Model: {model}",
  /** The name of the read-only document that shows a role's instructions. */
  documentName: "Role instructions.md",
  /** The text of that document: the role's name as a title, then its instructions. */
  document: (name: string, instructions: string): string =>
    `# ${name}\n\n${instructions.trim() === "" ? "_This role has no instructions._" : instructions}\n`,
} as const;

/**
 * Lot P2f (D-062): the sentences of the `@` menu, of the line of references under the composer and
 * of the marks under a sent message. Sent to the webview with the other labels.
 */
export const MENTION_PANEL = {
  // Lot P7c: the menu of the commands typed with `/`.
  slashTitle: "Commands",
  slashLabel: "Commands to start",
  menuTitle: "Files and folders",
  // Lot P4b: when the menu lists a terminal too.
  menuTitleTerminals: "Files, folders and terminals",
  menuSearching: "Searching...",
  menuNone: "No file or folder matches.",
  /** Shown when the search could not look at every file (the message can still be sent). */
  menuIncomplete:
    "The search did not look at every file. Press Escape to close the menu: the message can still be sent.",
  menuLabel: "Files and folders to refer to",
  marksLabel: "Files and folders this message refers to",
  stateWhole: "whole",
  stateExcerpt: "part",
  statePointer: "not read",
  /**
   * Lot P8e (D-099): a PDF, office document or workbook is not sent with the message; the agent
   * reads or computes it with its tools. "not read" looked like a failure under a right calculation.
   */
  stateDocument: "read with the agent's tools",
  stateOutside: "outside the project",
  stateUnsaved: "unsaved changes in the editor: the saved file is read",
  stateAttached: "attached",
  openMark: "Open in the editor",
  /** The menu's rows of folders end like this in the list of names. */
  folderMark: "folder",
} as const;

/**
 * Lot P2g: the editor's context in the composer (the pill of the open file or the selection, the
 * marks of a sent message), dragging files onto the panel, and the warnings of Alt+K and Add to
 * Chat. Sent to the webview with the other labels, except the sentences the editor shows.
 */
export const EDITOR_PANEL = {
  contextLabel: "Goes with the next message",
  contextRemove: "Leave out of the next message",
  contextPathOnly: "path only",
  contextPathOnlyTitle: "The project's settings leave this file out: only its path goes.",
  stateSelection: "selection",
  stateOpenFile: "open file",
  dropOverlay: "Drop to add the files to the message",
  /** The editor's information message when a drag of files left the panel without Shift. */
  dropHint: "To drop files on the chat, hold Shift while you drag them.",
  /** A file dropped from outside the editor (the system's file manager) that is not a picture. */
  dropNotReference:
    "A file dragged from outside the editor cannot go with the message. Right-click it in the Explorer and choose Add to Chat.",
  /** A path that holds a #, a quote, a space at an end, or starts with ~ (never the path itself). */
  cannotRefer: (count: number): string =>
    count === 1
      ? "A file could not be added with @: its path would be read as another reference (it holds a # or a quote, a space at an end, or starts with ~)."
      : `${count} files could not be added with @: their paths would be read as other references (they hold a # or a quote, a space at an end, or start with ~).`,
} as const;

/** Lot P4c: the editor's problems, outside the panel. */
export const PROBLEMS_PANEL = {
  /** The quick fix on an error or a warning (the light bulb), and its command's title. */
  fixWith: "Fix with Cabinet Coder",
} as const;

/** The note beside an edit that waits for the user in a mode that applies edits at once. */
export const RISK_NOTES: Record<EditRisk, string> = {
  secret_file: "Waiting for you: this file may hold secrets.",
  repository_internals: "Waiting for you: this file is inside the repository's internals (.git).",
  editor_settings: "Waiting for you: this is an editor settings file (.vscode).",
  instructions_file:
    "Waiting for you: this file steers the agent (its instructions, skills, commands or tools).",
  runs_later:
    "Waiting for you: another program runs this file later by itself (a pipeline, a git hook, the shell or the editor).",
  empties_file: "Waiting for you: this edit empties the file.",
  large_deletion: `Waiting for you: this edit removes more than ${MAX_REMOVED_LINES} lines.`,
  not_read: "Waiting for you: the agent did not read this file first.",
};

/**
 * Lot P7f (D-093): the line under a deletion or a rename that waits for the user: what Undo will
 * not do, and which files a rename changes.
 */
export const FILE_OPERATION_NOTES = {
  deleteNotKept: "This file is too long to keep: its deletion cannot be undone.",
  renameFiles: (files: readonly string[]): string =>
    files.length === 1
      ? `Changes 1 file: ${files[0] ?? ""}.`
      : `Changes ${files.length} files: ${files.slice(0, 20).join(", ")}${files.length > 20 ? ", ..." : ""}.`,
} as const;

/**
 * Lot P2k (D-058): the menu at the right of a user's message (the reference's labels, in the
 * owner's wording), each action's line, why an action is not offered, and the panel's sentences
 * after an action. Sent to the webview with the other labels.
 */
export const CHECKPOINT_PANEL = {
  messageActions: "Go back to this message",
  actionFork: "Fork conversation from here",
  actionForkLine: "A new conversation with the messages before this one. The code stays as it is.",
  actionRewind: "Rewind code to here",
  actionRewindLine:
    "Puts the files back as they were before this message. The conversation stays whole.",
  actionForkRewind: "Fork conversation and rewind code",
  actionForkRewindLine:
    "A new conversation with the messages before this one, and the files back as they were.",
  actionRestore: "Restore conversation",
  actionRestoreLine:
    "Removes this message and the ones after it; its text goes back in the input. The code stays as it is.",
  actionRestoreRewind: "Restore code and conversation",
  actionRestoreRewindLine:
    "Removes this message and the ones after it, and puts the files back as they were before it.",
  actionSummarize: "Summarize up to here",
  actionSummarizeLine:
    "The model reads a summary instead of the messages before this one. They stay here, and no file changes.",
  busyReason: "Wait until the answer has ended.",
  noCodeReason: "No file was changed after this message.",
  noSummaryReason: "Nothing before this message is left to summarize.",
  summarized: "Summarized conversation",
  forked: "This is a new conversation, forked from that message. The original is in the history.",
  restored: "The conversation is back at that message; its text is in the input.",
  summaryFailed: "The summary could not be written. Nothing was changed.",
  // The start of a forked conversation's title in the history.
  forkTitle: "Fork:",
} as const;

/** The paths of a list as one text: the first few, then how many more. */
function pathList(paths: readonly string[]): string {
  const shown = paths.slice(0, 5).join(", ");
  return paths.length > 5 ? `${shown} and ${paths.length - 5} more` : shown;
}

function files(count: number): string {
  return count === 1 ? "1 file" : `${count} files`;
}

/**
 * Lot P2k: what became of the files after the user went back to an earlier point (the line kept
 * under the answer, and the notice above the input): the files put back and removed, those left as
 * they are because they changed since, and those whose change could not be put back because
 * nothing of it was kept (too old, too large, or made before version 0.14.0).
 */
export function describeCheckpointNote(note: {
  kind: "rewind" | "kept" | "command";
  back: readonly string[];
  removed: readonly string[];
  changed: readonly string[];
  missing: readonly string[];
}): string {
  // Lot P5b: what a command changed is never put back, and never named: the panel does not know it.
  if (note.kind === "command") {
    return "A command ran after that point: the panel does not undo what it changed. Check with git.";
  }
  const parts: string[] = [];
  if (note.kind === "rewind") {
    const done = [
      note.back.length > 0 ? `${files(note.back.length)} back as they were` : "",
      note.removed.length > 0 ? `${files(note.removed.length)} removed` : "",
    ].filter((part) => part !== "");
    parts.push(
      done.length > 0 ? `Code rewound to here: ${done.join(", ")}.` : "Code rewound to here.",
    );
    if (note.changed.length > 0) {
      parts.push(
        note.changed.length === 1
          ? `1 file was left as it is because it changed since: ${pathList(note.changed)}.`
          : `${note.changed.length} files were left as they are because they changed since: ${pathList(note.changed)}.`,
      );
    }
  } else if (note.changed.length > 0) {
    parts.push(
      `The code was kept: ${files(note.changed.length)} still ${note.changed.length === 1 ? "holds" : "hold"} the later changes: ${pathList(note.changed)}.`,
    );
  }
  if (note.missing.length > 0) {
    parts.push(
      `${note.missing.length === 1 ? "1 change" : `${note.missing.length} changes`} could not be put back, because nothing of ${note.missing.length === 1 ? "it" : "them"} was kept (too old, too large, or made before version 0.14.0): ${pathList(note.missing)}. Use git or the editor's Undo.`,
    );
  }
  return parts.join(" ");
}

/** What Undo all did: how many edits it undid, and how many it left because their file changed. */
export function describeUndoAll(undone: number, refused: number): string {
  const done = undone === 1 ? "1 edit undone" : `${undone} edits undone`;
  if (refused === 0) {
    return `${done}.`;
  }
  return refused === 1
    ? `${done}; 1 was left as it is because its file changed since. Use the editor's Undo or git.`
    : `${done}; ${refused} were left as they are because their files changed since. Use the editor's Undo or git.`;
}

/**
 * The living answer (Lot P2s, D-055): the words of the phase line while a tool runs, the folded
 * reasoning, the groups of finished calls and the line that closes a long answer. Sent to the
 * webview with the other labels; a "{n}" is replaced there by a count.
 */
export const PROGRESS_PANEL = {
  // The phase word while a tool runs: what it does (its target stands on its node of the thread).
  doingRead: "Reading",
  doingList: "Listing",
  doingSearch: "Searching",
  doingEdit: "Preparing an edit",
  doingView: "Viewing an image",
  doingFind: "Finding files",
  doingOutline: "Outlining",
  doingSymbol: "Finding a symbol",
  doingProblems: "Reading the editor's problems",
  doingCommand: "Running a command",
  doingTable: "Waiting for the desktop application's calculation",
  doingRepository: "Copying a repository",
  // Lot P7d.
  doingWebPage: "Reading a web page through the desktop application",
  // Lot P7k.
  doingWebSearch: "Searching through the desktop application",
  doingDelete: "Preparing a deletion",
  doingMove: "Moving a file",
  doingRename: "Asking the editor to rename",
  // Lot P8b: the text of a skill.
  doingSkill: "Reading a skill",
  // Lot P8f: a question waits for the user.
  doingQuestion: "Waiting for your answer",
  // The title of a step's reasoning, folded.
  thought: "Thought",
  // Many finished calls of one kind in a row become one node with this title.
  groupRead: "Read {n} files",
  groupList: "Listed {n} folders",
  groupSearch: "Searched {n} times",
  groupEdit: "Edited {n} files",
  groupView: "Viewed {n} images",
  groupFind: "Searched for files {n} times",
  groupOutline: "Outlined {n} files",
  groupSymbol: "Looked up {n} names",
  groupProblems: "Read the editor's problems {n} times",
  groupCommand: "Ran {n} commands",
  groupTable: "Asked for {n} calculations",
  groupRepository: "Opened {n} repositories",
  // Lot P7d.
  groupWebPage: "Read {n} web pages",
  // Lot P7k.
  groupWebSearch: "Searched the web {n} times",
  groupDelete: "Deleted {n} files",
  groupMove: "Moved {n} files",
  groupRename: "Renamed {n} names",
  groupSkill: "Read {n} skills",
  groupQuestion: "Asked {n} questions",
  groupOther: "Used a tool {n} times",
  // Added to a group's title when some of its calls failed, so a closed group never looks clean.
  groupFailed: "{n} failed",
  // With the display off: the steps of the answer that is coming wait behind this title.
  workingSteps: "Working: {n} steps so far",
} as const;

/**
 * Lot P5b (D-073): the card of a command, the list of the commands that run without a question, and
 * the copy of a whole answer. Sent to the webview with the other labels.
 */
export const COMMAND_PANEL = {
  commandRun: "Run",
  commandReject: "Reject",
  commandFolder: "In the folder",
  commandWhy: "Why it asks",
  // Lot P8e: the heading of the sentences that say what a command does (the copy of a repository).
  commandAbout: "What it does",
  // Lot P7d: the buttons of a web page's card, which asks for a site.
  commandAllowSite: "Allow this site",
  commandRefuseSite: "Refuse",
  // Lot P7k: the buttons of a search's card, which shows the words before they leave.
  commandSearch: "Search",
  commandRefuseSearch: "Refuse",
  // Lot P7j: the third button of the card of another program's tool.
  commandAllowTool: "Allow this tool for this conversation",
  commandOdd: "Characters that may look like others",
  commandList: "Add to the list",
  commandListLine:
    "In Auto, a command of the list runs without a question. A test command runs the project's code, so also the code the agent has just written.",
  commandListed: "On the list: in Auto it will run without a question. Click Run to run it now.",
  commandStop: "Stop",
  commandStopping: "Stopping",
  commandWaitMore: "Wait",
  commandLong: "The command has run for a long time. Wait, or stop it?",
  commandTurn: "Waiting for the command of another conversation to end",
  commandOutput: "Output",
  commandNoOutput: "No output yet",
  commandSeeTerminal: "The whole output is in the terminal.",
  // The line of the list, above the input.
  listOne: "1 command runs without a question in Auto",
  listMany: "{n} commands run without a question in Auto",
  listEmpty: "Empty the list",
  // The tools' line, once a terminal of this window could not run a command.
  noTerminal:
    "Commands are off in this window: the terminal gave the editor no shell integration. The model can still read and change files. Reload the window to try again.",
  // Lot P6d: the same on Windows, where a blocked script is the usual cause. "May": nothing is
  // started to find out, and a reload cannot lift an organisation's rule.
  noTerminalWindows:
    "Commands are off in this window: the terminal gave the editor no answer. Scripts may be blocked on this computer, for example by your organisation. Everything else works: the model can still read and change files. If Git Bash is installed, it is another way: in the Command Palette choose Terminal: Select Default Profile, then Git Bash, then Developer: Reload Window, and start a new conversation.",
  // In a message's menu, when a command ran after that message.
  commandsAfter: "A command ran after this message: the panel does not undo what it changed.",
  // Copy a whole answer.
  copyAnswer: "Copy the answer",
  // Lot P7g (D-091): the background.
  commandBackground: "Run in background",
  commandAsksBackground:
    "It will run in the background, in a terminal of its own: the answer goes on while it runs.",
  backgroundTitle: "In the background",
  backgroundShow: "Show",
  backgroundStop: "Stop",
  backgroundOther: "another conversation",
  // Lot P8a (D-092): under an answer whose changes were not checked; it sends `/fix-tests`.
  checkNow: "Check now",
  checkNowTitle: "Send /fix-tests: run the project's tests and correct what fails",
} as const;

/**
 * Lot P7g (D-091): the note of a call whose command went to the background. At most 200 characters,
 * as every note.
 */
export function describeBackgrounded(number: number): string {
  return `in the background as number ${number}`;
}

/** Lot P7g: the notes of a `command_output` call. */
export const BACKGROUND_PANEL_NOTES = {
  running: "still running",
  unknown: "no such command in the background",
} as const;

/** Lot P7g: the note of a command not run because three already run in the background. */
export const BACKGROUND_FULL_NOTE = "not run: three commands already run in the background";

/** Lot P7g: the line under an answer for a command in the background that ended meanwhile. */
export function describeBackgroundEnd(end: BackgroundEnd): string {
  const line = end.command.replace(/\s+/g, " ");
  const shown =
    line.length > MAX_LAST_COMMAND_CHARS ? `${line.slice(0, MAX_LAST_COMMAND_CHARS - 3)}...` : line;
  const how: Record<BackgroundEndState, string> = {
    passed: "exit code 0",
    failed: end.code === undefined ? "failed" : `exit code ${end.code}`,
    unknown: "ended, result unknown",
    stopped: "stopped",
    still_running: "stopped, the program may still be running",
    closed: "the window closed while it ran, and its terminal with it: result unknown",
  };
  return `Background command ${end.number} (${shown}): ${how[end.end]}`;
}

/** Lot P7g: what the user is told of the commands in the background, when it is not on a card. */
export const BACKGROUND_NOTES = {
  closedTab:
    "A command of the closed conversation still runs in the background (the line above the message box). Its end will be written in the conversation.",
  deleted: "The command in the background of the deleted conversation was stopped.",
} as const;

/** Lot P7g: the mark under the message box for a `@terminal` of the draft: how many lines go. */
export function describeTerminalMark(
  number: number,
  name: string,
  lines: number,
  seen: boolean,
  blind = false,
): string {
  const who = `Terminal ${number} (${name})`;
  if (!seen) {
    return `${who}: ${blind ? TERMINAL_BLIND : "no command seen since the window opened"}`;
  }
  return lines === 1 ? `${who}: 1 line of output` : `${who}: ${lines} lines of output`;
}

/** Lot P7g: a `@terminal` that names no terminal of this window. */
export const TERMINAL_MISSING_MARK = "Terminal: none with this number in this window";

/**
 * Lot P7g: a terminal whose commands the editor cannot follow (its shell integration is off, as in a
 * Windows PowerShell where scripts are disabled; found in the human test, 17 December 2026).
 */
export const TERMINAL_BLIND =
  "its commands cannot be followed (shell integration off; on Windows, try Git Bash)";

/** Lot P7g: what a row of the `@` menu says of a terminal: its last command, or none. */
export function describeTerminalRow(command: string | undefined, blind = false): string {
  if (command !== undefined) {
    return `last: ${command}`;
  }
  return blind ? TERMINAL_BLIND : "no command seen since the window opened";
}

/** Lot P6c (D-082): the words of a calculation's card. Sent to the webview with the other labels. */
export const TABLE_PANEL = {
  tableAsked: "Asked:",
  tableTotal: "Total of every row",
} as const;

/**
 * Lot P6c: the note of a question without a figure, with what the user can do. At most 200
 * characters: a longer note is not read back from a saved conversation.
 */
export const TABLE_NOTES: Record<TableReason | "misses", string> = {
  desktop_outside:
    "not computed: this file is not in the desktop application's folders. Copy it into its Data folder, press Analyse there, then ask again.",
  desktop_not_analysed:
    "not computed: the desktop application has not analysed this file yet. Press Analyse there, then ask again.",
  desktop_changed:
    "not computed: this file changed since the desktop application analysed it. Press Analyse there again, then ask again.",
  desktop_busy:
    "not computed: the desktop application is busy or slow to answer. Ask again in a moment.",
  desktop_closed: `not computed: the desktop application does not answer. Open it, check the switch ${CHANNEL_SWITCH}, then ask again.`,
  desktop_licence:
    "not computed: calculations need an active Workstation licence of the desktop application. Open its Settings, then Licence.",
  desktop_failed: "not computed: the desktop application could not do it",
  misses: "not asked: the last questions about this file gave no figure",
};

/** Why the engine gave no figure, in a few words; a reason not listed is "not computed". */
const NOT_COMPUTED: Readonly<Record<string, string>> = {
  column_not_found: "no such column in the file",
  value_not_found: "no such value in the file",
  which_column: "the column was not said",
  ambiguous_sheet_name: "the sheet is not clear",
  sheet_not_found: "no such sheet in the file",
  empty_sheet: "no row matches",
  grouping_not_supported: "this group is not one the engine makes",
  not_recognised: "the question was not understood",
  needs_model: "an explanation, not a calculation",
  rows_disabled: "the desktop application is set to keep the rows on this computer",
  one_workbook_only: "the question names another file",
  shown_in_the_application: "shown only in the desktop application's window",
  workbook_unreadable: "the file could not be read",
};

export function describeNotComputed(reason: string): string {
  return Object.hasOwn(NOT_COMPUTED, reason)
    ? `not computed: ${NOT_COMPUTED[reason] ?? ""}`
    : "not computed";
}

/** A condition that was applied, in the card and in what the model reads: `Paid = no`. */
const FILTER_NOTES: Readonly<Record<string, (values: string[]) => string>> = {
  equals: (values) => `= ${values.join(", ")}`,
  // Lot P6c: the extension's own, for the whole less the part of one value (`tables.without`).
  not_equals: (values) => `other than ${values.join(", ")}`,
  contains: (values) => `contains ${values.join(", ")}`,
  greater_than: (values) => `> ${values.join(", ")}`,
  less_than: (values) => `< ${values.join(", ")}`,
  between: (values) => `between ${values.join(" and ")}`,
  date_range: (values) => `from ${values.join(" to ")}`,
  in: (values) => `one of ${values.join(", ")}`,
  weekday: (values) => `on weekday ${values.join(", ")} (1 is Monday)`,
  month: (values) => `in month ${values.join(", ")}`,
  year: (values) => `in year ${values.join(", ")}`,
};

export function describeTableFilter(filter: TableFilter): string {
  const words = Object.hasOwn(FILTER_NOTES, filter.kind) ? FILTER_NOTES[filter.kind] : undefined;
  return words === undefined
    ? `${filter.column} ${filter.kind.replace(/_/g, " ")} ${filter.values.join(", ")}`
    : `${filter.column} ${words(filter.values)}`;
}

/** Where the figure comes from, and what was really computed: short facts, one after the other. */
export function describeTableSource(path: string, table: ComputedTable): string[] {
  if (table.kind === "arithmetic") {
    return ["Computed from the figures of the question: no file was read"];
  }
  return [
    path,
    ...(table.sheet === undefined ? [] : [`sheet ${table.sheet}`]),
    ...(table.rowsCounted === undefined
      ? []
      : [table.rowsCounted === 1 ? "1 row counted" : `${table.rowsCounted} rows counted`]),
    ...(table.filters.length > 0
      ? [`only ${table.filters.map(describeTableFilter).join("; ")}`]
      : table.columns.some((column) => column.endsWith("]"))
        ? []
        : ["no condition"]),
    ...(table.unit === undefined ? [] : [`unit ${table.unit}`]),
    ...(table.totalRowsLeftOut === undefined
      ? []
      : [`total rows of the sheet left out: ${table.totalRowsLeftOut}`]),
    ...(table.hiddenRowsCounted === undefined
      ? []
      : [`hidden rows counted: ${table.hiddenRowsCounted}`]),
    ...(table.cellsLeftOut === undefined
      ? []
      : [`cells that are not figures left out: ${table.cellsLeftOut}`]),
  ];
}

/** The warning of a figure that may not be the one asked; `undefined` without a doubt. */
export function describeTableDoubts(doubts: readonly TableDoubt[]): string | undefined {
  if (doubts.length === 0) {
    return undefined;
  }
  const texts = doubts.map((doubt) => {
    switch (doubt.kind) {
      case "number":
        return `the number ${doubt.text ?? ""} was not taken into account`;
      case "group":
        return "no group was made";
      case "condition":
        return "no condition was applied";
      case "exclusion":
        return "nothing can be excluded, so a value named in the question is the one counted";
      case "count":
        return "this is a number of rows";
      case "operation":
        return "a part of the calculation was left out";
      case "column":
        return "the condition was put on another column";
      case "unread":
        return `"${doubt.text ?? ""}" was not understood, so the figure is without it`;
    }
  });
  return `Check this figure, it may not be the one asked: ${texts.join("; ")}.`;
}

/** What a card does not show of a result. */
export function describeTableCut(table: ComputedTable): string | undefined {
  const parts = [
    ...(table.resultRows > table.rows.length
      ? [`${table.rows.length} of ${table.resultRows} rows`]
      : []),
    ...(table.columnsLeftOut === undefined
      ? []
      : [`${table.columns.length} of ${table.columns.length + table.columnsLeftOut} columns`]),
  ];
  return parts.length === 0 ? undefined : `Shown: ${parts.join(", ")}.`;
}

/**
 * Lot P8e (D-099, the owner's words in the human test): under an answer about a spreadsheet when the
 * desktop application could not compute, why, and what gives an exact answer. Written by the panel,
 * whatever the model says; the question was still answered by the model.
 */
const TABLES_LEAD =
  "Exact figures from a spreadsheet come from the Assistant Cabinet desktop application: its own engine computes them from every row, without a language model.";

export const TABLES_MISSING: Record<TableMissing, string> = {
  closed: `${TABLES_LEAD} It is not open, or its extension channel is off (Settings > Extensions). Open it and ask again for an exact answer: this one was written without it.`,
  old: `${TABLES_LEAD} The version on this computer cannot compute for VS Code yet. Update it and ask again for an exact answer: this one was written without it.`,
  none: `${TABLES_LEAD} It does not run on this kind of computer: this answer was written without it.`,
};

/**
 * Lot P7a (D-084): under an answer, the web addresses of the question that nothing opened, counted
 * from the calls and never read in the model's text; `undefined` when there is none.
 */
export function describeUnopened(shown: readonly string[], total: number): string | undefined {
  if (total === 0) {
    return undefined;
  }
  const more = total > shown.length ? `, and ${total - shown.length} more` : "";
  return `Not opened: ${shown.join(", ")}${more}. What this answer says of ${total === 1 ? "it" : "them"} was not read there.`;
}

/** Lot P7c (D-086): what each built-in command does, in the menu that `/` opens. */
export const SLASH_DESCRIPTIONS = {
  review: "Look for problems in the changes not committed yet",
  "commit-message": "Write the message of the next commit",
  "fix-tests": "Run the tests and correct the code until they pass",
  conflicts: "Resolve the merge conflicts",
  init: "Write or correct AGENTS.md, the project's instructions for coding agents",
} as const;

/** Lot P7b (D-085): the copies of outside repositories, on their card and in Manage. */
export const REPOSITORY_PANEL = {
  cardWhat:
    "This copies the repository into a folder of the extension, outside your project, so that the agent can read it. None of its programs is started.",
  cardNetwork: "It uses the network: the site learns that this computer asked for the repository.",
  notAnAddress: "not copied: this is not a repository's address",
  copied: "copied",
  notCopied: "not copied",
  deleteAll: "Delete Copied Repositories",
  deleted: "The copied repositories were deleted.",
  deleteFailed:
    "The copied repositories were not all deleted: a program may be using one of them. Close it, then try again.",
} as const;

/**
 * Lot P7d: a web page read by the desktop application: its card, which asks once for each site and
 * conversation, and the notes of its call.
 */
export const WEB_PANEL = {
  cardWhat:
    "The desktop application will read this page for the agent and give it its text. No program of the page is run.",
  cardSite:
    "This site learns that this computer asked for this page. Allowed, the agent may read other pages of the same site in this conversation without asking again.",
  cardNotWritten:
    "You did not write this address: the agent found it in a page, a file or a result. Check it before you allow it.",
  cardRedirected: "The page you allowed sent the reading on to this other site.",
  // Lot P4b (F12): an address in figures or a private network's name.
  cardPrivate:
    "This address is in figures or names a private network: it may lead to a computer of your own network, not to a public site.",
  notAnAddress: "not read: this is not an https:// address",
  tooLong: "not read: the address is longer than 500 characters",
  refused: "site refused",
} as const;

/** Lot P7d: why a page was not read, in the call's note. */
export const WEB_NOTES: Record<WebFailure, string> = {
  link_invalid: "not read: not an address",
  link_scheme_refused: "not read: only https:// addresses are read",
  link_address_refused: "not read: not a public address",
  link_unreachable: "not read: the site does not answer",
  link_timeout: "not read: the site took too long",
  link_not_found: "not read: the page does not exist",
  link_needs_account: "not read: the site asks for an account",
  link_http_status: "not read: the site answered with an error",
  link_too_many_redirects: "not read: too many redirections",
  link_type_unsupported: "not read: not a page or a document",
  link_no_text: "not read: the page is built by a script and has no text without it",
  link_too_large: "not read: the page is too large",
  web_read_disabled:
    "not read: Web pages read for VS Code is off in the desktop application (Settings, Extensions)",
  licence_required: "not read: the desktop application needs its Workstation licence",
  busy: "not read: the desktop application is busy",
  invalid_message: "not read: the desktop application did not understand the request",
  closed: "not read: the desktop application is closed",
  old: "not read: the desktop application does not read web pages in this version",
  cancelled: "stopped",
  other: "not read",
};

/** Lot P7k: the card of a search and the notes of its call. */
export const SEARCH_PANEL = {
  /** What leaves, and to whom: the words above, the site and its address here. */
  cardWhere: (site: string, host: string): string =>
    `These words are sent to ${site} (${host}), through the desktop application. That site learns that this computer searched for them.`,
  cardWhat:
    "The agent gets up to ten results (a title, an address, two lines). To read one of them, it asks for its site as for any web page.",
  cardNotWritten:
    "You did not write these words: the agent chose them. Check that they hold nothing of your project that should stay private.",
  empty: "not searched: no words",
  tooLong: "not searched: more than 200 characters",
  refused: "search refused",
  unreadable: "not searched: the site gave nothing that reads as results",
} as const;

/** Lot P7k: the note of a search made: how many results, and where. */
export function describeSearch(count: number, site: string): string {
  if (count === 0) {
    return `no result on ${site}`;
  }
  return `${String(count)} result${count === 1 ? "" : "s"} on ${site}`;
}

/** Lot P7d: the note of a page read: its title (or its site), and the part when there are several. */
export function describePageRead(title: string, part: number, parts: number): string {
  return parts > 1 ? `${title}, part ${String(part)} of ${String(parts)}` : title;
}

/** The note of a copy made before: its day says how old it is. */
export function describeEarlierCopy(day: string): string {
  return `already copied on ${day}`;
}

/** Lot P5b: the name of the terminal a command runs in. */
export const TERMINAL_NAME = "Cabinet Coder";

/** Why a command waits for the user's click, in the card. */
export const COMMAND_ASK_NOTES: Record<AskReason, string> = {
  network: "It may use the network: install, send or download something.",
  deletes: "It deletes files.",
  secret_file: "It names a file that may hold keys or passwords.",
  outside_project: "It names a place outside the project.",
  odd_characters: "It holds letters outside plain English text, which may look like others.",
  substitution: "The shell replaces a part of it before it runs.",
  redirection: "It writes to a file, or reads from one.",
  chained: "It holds several commands.",
  unreadable: "The panel cannot read it with certainty.",
  other_shell: "The panel does not know this terminal's shell, so it always asks.",
  definition_changed: "It is on the list, but the file that defines it has changed since.",
  not_listed: "It is not on your list.",
  mode_asks: "In this mode, every command asks.",
};

/** The note beside a command that never runs. */
export const COMMAND_REFUSED_NOTES: Record<RefusedReason, string> = {
  plan_mode: "not run: no command in Plan mode",
  empty: "not run: the command is empty",
  too_long: "not run: the command is too long",
  hidden_characters: "not run: it holds hidden characters",
  administrator: "not run: administrator rights are never given",
  git_writes: "not run: git commands that change the repository are yours",
  repository_internals: "not run: it touches the repository's internals (.git)",
  deletes_too_much: "not run: it would delete the project, or files outside it",
  sends_secret: "not run: a file of keys or passwords with the network",
};

/** The note beside a command that ended. An unknown code is never called a success. */
export function describeCommandEnd(end: CommandEnd): string {
  switch (end.kind) {
    case "exit":
      return `exit code ${end.code}`;
    case "unknown":
      return "ended, result unknown";
    case "not_read":
      return "not run: PowerShell could not read the line";
    case "stopped":
      return end.ended ? "stopped" : "stopped, the program may still be running";
    case "timeout":
      return end.ended
        ? "stopped after a long time"
        : "stopped after a long time, the program may still be running";
  }
}

/** The note beside a command whose end nobody saw: the window closed while it ran. */
export const COMMAND_INTERRUPTED_NOTE = "the window closed while it ran: result unknown";

const MAX_LAST_COMMAND_CHARS = 80;

/** How the last command of an answer ended, beside the answer, whatever the model says of it. */
export function describeLastCommand(command: string, note: string): string {
  const line = command.replace(/\s+/g, " ");
  const shown =
    line.length > MAX_LAST_COMMAND_CHARS ? `${line.slice(0, MAX_LAST_COMMAND_CHARS - 3)}...` : line;
  return `Last command: ${shown} (${note})`;
}

/**
 * Lot P8a (D-092): the line under an answer that changed files: what was checked after its last
 * change, from the answer's own steps, whatever the model says of it. Never "passed" for an end
 * that is not known.
 */
export function describeReport(report: AnswerReport): string {
  // Lot M1 (D-137): the line under an answer that changed nothing but claims changes or checks.
  if (report.files === 0) {
    return describeUnchangedReport(report);
  }
  const files = report.files === 1 ? "1 file changed" : `${report.files} files changed`;
  const check = report.check;
  if (check === undefined) {
    const other = report.other;
    const ran =
      other === undefined
        ? ""
        : ` ${shownCommand(other.command)}${other.note === undefined ? "" : ` (${other.note})`} ran, but it is not a known test, build or lint.`;
    return `Not checked: ${files}, and no test, build or lint ran after the last change.${ran}`;
  }
  if (check.kind === "problems") {
    const errors = check.errors ?? 0;
    const counted = errors === 1 ? "1 error" : `${errors} errors`;
    switch (report.verdict) {
      case "failed":
        return `Not passed: after the last change the editor reports ${counted}.`;
      case "early":
        return check.state === "failed"
          ? `Checked before the last change only: the editor reported ${counted} then. Not checked since.`
          : "Checked before the last change only: the editor reported no error then. Not checked since.";
      default:
        return "Checked after the last change: the editor reports no error in the files it checks. No test ran.";
    }
  }
  const name = REPORT_KINDS[check.kind];
  const command = shownCommand(check.command ?? "");
  const how =
    check.code !== undefined
      ? `exit code ${check.code}`
      : check.note !== undefined
        ? check.note
        : check.state === "failed"
          ? "failed"
          : "";
  const ended = how === "" ? command : `${command} (${how})`;
  switch (report.verdict) {
    case "passed":
      return `${name} passed after the last change: ${ended}.`;
    case "failed":
      return `${name} failed after the last change: ${ended}.`;
    case "running":
      return `Not checked yet: ${command} still runs in the background${check.number === undefined ? "" : ` as number ${check.number}`}; it proves nothing until it ends.`;
    case "stopped":
      return `Not checked: ${command} was stopped before its end.`;
    case "unknown":
      return check.closed === true
        ? `Not checked: the window closed while ${command} ran, so its result is unknown.`
        : `Not checked: ${command} ended, but its result is unknown.`;
    default:
      return `Checked before the last change only: ${ended}. The code changed after it.`;
  }
}

/** The kinds of a check, as the line names them. */
const REPORT_KINDS: Record<Exclude<CheckKind, "problems">, string> = {
  tests: "Tests",
  build: "Build",
  lint: "Lint",
};

/**
 * Lot M1 (D-137): what was checked under an answer that changed no file (every check it ran
 * counts, none can be "before the last change").
 */
function describeUnchangedReport(report: AnswerReport): string {
  const check = report.check;
  if (check === undefined) {
    const other = report.other;
    const ran =
      other === undefined
        ? ""
        : ` ${shownCommand(other.command)}${other.note === undefined ? "" : ` (${other.note})`} ran, but it is not a known test, build or lint.`;
    return `Not checked: this answer changed no file, and no test, build or lint ran.${ran}`;
  }
  if (check.kind === "problems" || (report.verdict !== "passed" && report.verdict !== "failed")) {
    return `${describeReport({ ...report, files: 1 })} This answer changed no file.`;
  }
  const how =
    check.code !== undefined
      ? `exit code ${check.code}`
      : check.note !== undefined
        ? check.note
        : check.state === "failed"
          ? "failed"
          : "";
  const command = shownCommand(check.command ?? "");
  const ended = how === "" ? command : `${command} (${how})`;
  const name = REPORT_KINDS[check.kind];
  return `${name} ${report.verdict}: ${ended}. This answer changed no file.`;
}

// --- Lot M1 (D-137): an answer's claims against what the panel saw -----------------------------

const CLAIMED_CHECKS: Record<ClaimedCheck, { says: string; run: string }> = {
  tests: { says: "the tests pass", run: "test run" },
  build: { says: "the build passes", run: "build" },
  lint: { says: "the lint passes", run: "lint run" },
};

/** One fault as the two halves of the line: what the answer says, and what the panel saw. */
function claimHalves(fault: ClaimFault): [string, string] {
  const check = CLAIMED_CHECKS[fault.check ?? "tests"];
  const command = fault.command === undefined ? "" : shownCommand(fault.command);
  switch (fault.kind) {
    case "no_change":
      return ["it made changes", "no change was applied in it"];
    case "not_changed":
      return [`${fault.subject ?? "a file"} was changed`, "no applied change touched that file"];
    case "missing":
      return [`it worked on ${fault.subject ?? "a file"}`, "that file does not exist"];
    case "still_there":
      return [`${fault.subject ?? "a file"} was deleted`, "the file is still there"];
    case "word_left": {
      const count = fault.count ?? 1;
      const files = (fault.files ?? []).join(", ");
      return [
        `${fault.subject ?? "a name"} is gone`,
        `${count === 1 ? "1 file still names it" : `${count} files still name it`}${files === "" ? "" : ` (${files}${count > (fault.files ?? []).length ? ", ..." : ""})`}`,
      ];
    }
    case "check_failed":
      return [
        check.says,
        `the last ${check.run} after the last change failed${command === "" ? "" : ` (${command}${fault.code === undefined ? "" : `, exit code ${fault.code}`})`}`,
      ];
    case "check_stopped": {
      const end =
        fault.state === "running"
          ? "is still running"
          : fault.state === "stopped"
            ? "was stopped before its end"
            : "ended without a known result";
      return [
        check.says,
        `the last ${check.run} after the last change ${end}${command === "" ? "" : ` (${command})`}`,
      ];
    }
    default:
      return [
        check.says,
        fault.state === "none_found"
          ? `the test command found no test${command === "" ? "" : ` (${command})`}`
          : `no ${check.run} happened after the last change`,
      ];
  }
}

/**
 * The line under an answer whose claims the panel's steps do not bear out: "This answer says X,
 * but Y." for the first fault, "It also says X, but Y." for each other one.
 */
export function describeClaims(faults: readonly ClaimFault[]): string {
  return faults
    .map((fault, index) => {
      const [says, but] = claimHalves(fault);
      return `${index === 0 ? "This answer says" : "It also says"} ${says}, but ${but}.`;
    })
    .join(" ");
}

/**
 * Lot R6 (D-151): what was open when a mission's answer was sent back, in one sentence: the
 * requirements no change reached, then those a check failed or was stopped for. Ids only.
 */
export function describeOpen(
  open: readonly { requirement: string; kind: "not_done" | "check_failed" | "check_stopped" }[],
): string {
  const ids = (kind: string): string[] =>
    open.filter((one) => one.kind === kind).map((one) => one.requirement);
  const parts: string[] = [];
  const notDone = ids("not_done");
  if (notDone.length > 0) {
    parts.push(`${listInWords(notDone)} ${notDone.length === 1 ? "was" : "were"} not done`);
  }
  const failed = ids("check_failed");
  if (failed.length > 0) {
    parts.push(`a check of ${listInWords(failed)} failed`);
  }
  const stopped = ids("check_stopped");
  if (stopped.length > 0) {
    parts.push(`a check of ${listInWords(stopped)} was stopped before its end`);
  }
  return `${parts.join("; ")}.`;
}

function listInWords(items: readonly string[]): string {
  return items.length <= 1
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1] ?? ""}`;
}

/** Lot M1: the texts around an answer the panel sent back once to be corrected. */
export const CLAIMS_PANEL = {
  sentBack: "The panel sent this answer back once to be corrected:",
} as const;

/**
 * Lot M2 (D-138): the mission card under an answer, and the words of the ledger's document. The
 * requirements' own texts are the model's or the user's; these are the panel's.
 */
export const MISSION_PANEL = {
  /** The phase line while the decomposition request runs. */
  missionListing: "Listing what the message asks",
  missionTitle: "Mission",
  missionRegion: "The mission of this message",
  missionWaiting: "The panel listed what the message asks. Check the list, then Start.",
  missionWaitingPlan: "The plan's requirements. Carry out the plan to start the mission.",
  missionRunning: "The mission is running.",
  missionDone:
    "The work ended. Verified means the panel's own checks passed after the last change and a test proves the requirement itself (it failed before the work, or it was written for it); implemented means a change was made without that proof.",
  missionStopped: "The mission stopped before its end.",
  missionFallback: "The list could not be made: one requirement holds the whole message.",
  /** Lot R6 (D-151): the line under a mission's answer the panel sent back once. */
  missionSentBack: "The panel sent this answer back once, the mission not being finished:",
  missionStart: "Start",
  missionStartTitle: "Start the work on these requirements",
  missionEdit: "Open as a Document",
  missionEditTitle: "Open the list beside, to change its lines or comment them before Start",
  missionDefer: "Defer",
  missionDeferTitle: "Keep this requirement, but leave it out of the work",
  missionDeferredNote: "deferred by the user",
  missionDetails: "Details",
  missionDetailsTitle: "Show what done means, the files and the checks of this requirement",
  missionHide: "Hide",
  missionDoneWhen: "Done when",
  missionFiles: "Files",
  missionChecks: "Checks",
  missionNoCheck: "No check yet.",
  missionUncovered: "Not covered by a requirement:",
  missionCover: "Make It a Requirement",
  missionCoverTitle: "Add this sentence of the message to the list as a requirement",
  missionOptional: "optional",
  missionAfter: "after",
} as const;

/**
 * Lot M3 (D-139): the verification engine's lines in the panel. The commands shown are the
 * project's own, already listed on the card; nothing of them reaches the log.
 */
export const VERIFY_PANEL = {
  /** The phase line while one of the mission's checks runs; the command follows. */
  checking: "Running a check of the mission:",
  /** The step's line between the tests written first and the implementation. */
  nextStep: "The panel ran the new tests, then asked for the implementation.",
  /** The project's tests before the first change; the evidence line follows. */
  baseline: "Before the work:",
  /** The tests passed before the work and fail now; the command follows. */
  regression: "Failing now, but passing before the work:",
  alreadyFailed: "These tests already failed before the work.",
  moreFailures: "More of them fail now than before the work.",
  /** The files the work changed outside every requirement's files; the paths follow. */
  outside: "Changed outside the mission's files:",
  noTestCommand:
    "This project has no test command the panel can run, so no requirement of code can be verified by a test.",
  /** A requirement's newest check, before its line. */
  lastCheck: "Last check:",
  /**
   * Lot M4b (D-142): after the check of a requirement of code done with every check passed and no
   * test of its own: the suite passes, it proves nothing of this requirement.
   */
  suiteOnly:
    "The project's tests pass, but no test written for this requirement proves it, so it is not verified.",
  /** Lot M4b (D-142): after the check of a requirement of documentation whose files changed. */
  docsOnly:
    "Its files changed, but no check of the panel reads what they say, so it is not verified.",
} as const;

/**
 * Lot M4c (D-143): the card's words when the model's profile keeps the word verified from it (its
 * measures, `docs/MODEL-PROFILES.md`), or works without one requirement at a time.
 */
export const PROFILE_PANEL = {
  /** After the check of a requirement whose checks passed, for a model that may not be verified. */
  notForThisModel:
    "Its checks passed, but the measures of this model do not let the panel call its work verified: check it yourself.",
  /** The card's note once the work ended, for such a model. */
  missionDoneCareful:
    "The work ended. For this model the panel never says verified, whatever its checks show (its measures, D-143): implemented means a change was made and checked where the panel could; check it yourself.",
} as const;

/**
 * Lot M4 (D-140): the orchestrator's lines in the panel: the step it opened (one line in the
 * thread), the completion gate's verdict (on the card), a step that changed another requirement's
 * files, and the call that ends a requirement's step.
 */
export const ORCHESTRATOR_PANEL = {
  focusNext: "The panel moved on to {id}.",
  focusRetry: "A check of {id} failed: the panel sent it back for one more attempt.",
  focusNudge: "The step of {id} ended without a change: the panel asked once more.",
  focusSummary: "The panel ran the mission's checks, then asked for the final answer.",
  gateVerified: "Done: every required item passed the panel's own checks.",
  gateUnverified:
    "Nothing failed, but some requirements are done without proof from the panel's checks.",
  gateIncomplete: "Not done: some requirements are blocked, failing or not started.",
  offTopic: "Its step changed the files of {ids} instead.",
  toolFinish: "Requirement",
  doingFinish: "Ending the step of a requirement",
} as const;

/** Lot M4: the line of a step the orchestrator opened. */
export function describeFocus(focus: {
  kind: "next" | "retry" | "nudge" | "summary";
  requirement?: string;
}): string {
  const id = focus.requirement ?? "";
  switch (focus.kind) {
    case "next":
      return ORCHESTRATOR_PANEL.focusNext.replace("{id}", id);
    case "retry":
      return ORCHESTRATOR_PANEL.focusRetry.replace("{id}", id);
    case "nudge":
      return ORCHESTRATOR_PANEL.focusNudge.replace("{id}", id);
    case "summary":
      return ORCHESTRATOR_PANEL.focusSummary;
  }
}

/** Lot M4: the completion gate's verdict, on the card. */
export function describeGate(verdict: "verified" | "unverified" | "incomplete"): string {
  return verdict === "verified"
    ? ORCHESTRATOR_PANEL.gateVerified
    : verdict === "unverified"
      ? ORCHESTRATOR_PANEL.gateUnverified
      : ORCHESTRATOR_PANEL.gateIncomplete;
}

/** Lot M2: a requirement's state in the user's words (never the color alone). */
export const REQUIREMENT_STATE_WORDS: Record<
  "pending" | "in_progress" | "implemented" | "verified" | "blocked" | "deferred",
  string
> = {
  pending: "Not started",
  in_progress: "In progress",
  implemented: "Implemented, not verified",
  verified: "Verified",
  blocked: "Blocked",
  deferred: "Deferred",
};

/** Lot M2: the headings of the ledger opened as a document (P8f's plan document). */
export const LEDGER_DOCUMENT = {
  title: "Mission",
  request: "The message",
  requirements: "Requirements",
  doneWhen: "Done when",
  files: "Files",
  dependsOn: "After",
  uncovered: "Sentences no requirement covers",
  howToEdit:
    "Change the text after a requirement's number, or its (must) to (should), or add a comment on a line; then Start in the panel. A line taken away removes nothing.",
} as const;

/** Lot M2: the line of counts at the top of the card. */
export function describeMission(counts: {
  requirements: number;
  implemented: number;
  verified: number;
  deferred: number;
  blocked: number;
}): string {
  const parts = [`${counts.requirements} requirement${counts.requirements === 1 ? "" : "s"}`];
  for (const [count, word] of [
    [counts.implemented, "implemented"],
    [counts.verified, "verified"],
    [counts.blocked, "blocked"],
    [counts.deferred, "deferred"],
  ] as const) {
    if (count > 0) {
      parts.push(`${count} ${word}`);
    }
  }
  return parts.join(", ");
}

function shownCommand(command: string): string {
  const line = command.replace(/\s+/g, " ");
  return line.length > MAX_LAST_COMMAND_CHARS
    ? `${line.slice(0, MAX_LAST_COMMAND_CHARS - 3)}...`
    : line;
}

/** A duration the way the thread shows it: "14 s", "2 min 14 s", "1 h 05 min". */
export function formatDuration(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) {
    return `${seconds} s`;
  }
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    return `${minutes} min ${String(seconds % 60).padStart(2, "0")} s`;
  }
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min`;
}

/**
 * The line that closes a long answer, above its final text (Lot P2s): how long the agent worked,
 * its steps and the summaries it wrote to keep within the window.
 */
export function describeWorked(
  ms: number | undefined,
  steps: number,
  summaries: number,
  fresh = false,
): string {
  const parts = [
    ms === undefined ? "Worked" : `Worked ${formatDuration(ms)}`,
    steps === 1 ? "1 step" : `${steps} steps`,
  ];
  if (summaries > 0) {
    parts.push(summaries === 1 ? "1 summary" : `${summaries} summaries`);
  }
  // Lot P2w (D-056): the work went on in a fresh window, with a hand-over of what was done.
  if (fresh) {
    parts.push(FRESH_WINDOW_NOTE);
  }
  // A middle dot between the parts, built from its code so that the source stays plain ASCII.
  return parts.join(` ${String.fromCharCode(0xb7)} `);
}

/**
 * Lot P4f (the owner's words, D-067): the phase line while the server says where the request is.
 * The panel's own phases (reading the request, thinking, answering, a tool, the approval, the
 * summary, the pause) keep their words.
 */
export const SERVER_PANEL = {
  inLine: "Waiting in line",
  loading: "Loading the model",
  waitingModel: "Waiting for the model",
  writingChange: "Writing a change",
  /** The notice when the server went silent and the request was sent again. */
  silentResent: "The connection to the server was lost, so the request was sent again.",
  /**
   * Lot R8 (D-153): the desktop application refused or stopped the request (`desktop_first`,
   * `stopped_for_desktop`); the panel sends it again by itself, as long as Stop is not pressed.
   */
  desktopFirst: "The desktop application is using the server. This step starts again by itself.",
  /** Lot R8: the same, as the mark of a tab that waits so. */
  desktopTab: "The desktop application is using the server",
} as const;

/** "1st", "2nd", "3rd", "4th", ... for a place in a line. */
export function formatPlace(place: number): string {
  const tens = place % 100;
  const suffix = tens >= 11 && tens <= 13 ? "th" : (["th", "st", "nd", "rd"][place % 10] ?? "th");
  return `${String(place)}${suffix}`;
}

/** "Waiting in line (2nd)"; without a place, the words alone. */
export function describeInLine(place?: number): string {
  return place === undefined || place < 1
    ? SERVER_PANEL.inLine
    : `${SERVER_PANEL.inLine} (${formatPlace(place)})`;
}

/** "Waiting for the model (1 request ahead)". */
export function describeWaitingModel(ahead: number): string {
  const requests = ahead === 1 ? "1 request ahead" : `${String(ahead)} requests ahead`;
  return `${SERVER_PANEL.waitingModel} (${requests})`;
}

/** "Writing a change (566 pieces)", the count rising while the model writes it. */
export function describeWritingChange(pieces?: number): string {
  return pieces === undefined
    ? SERVER_PANEL.writingChange
    : `${SERVER_PANEL.writingChange} (${formatCount(pieces)} pieces)`;
}

/** A short duration of one answer: "0.4 s" below ten seconds, else as `formatDuration`. */
function formatShort(ms: number): string {
  return ms < 9_950 ? `${(ms / 1000).toFixed(1)} s` : formatDuration(ms);
}

/**
 * Lot P4f: where an answer's time went, the server's own durations summed over its requests:
 * "waited 13 s, read 0.4 s, thought 0.3 s, wrote 8.7 s", the parts set apart by a middle dot. A
 * part under a twentieth of a second is left out; `undefined` when nothing is left.
 */
export function describeTimings(timings: {
  waitedMs: number;
  readMs: number;
  thoughtMs: number;
  wroteMs: number;
}): string | undefined {
  const parts = (
    [
      ["waited", timings.waitedMs],
      ["read", timings.readMs],
      ["thought", timings.thoughtMs],
      ["wrote", timings.wroteMs],
    ] as const
  )
    .filter(([, ms]) => ms >= 50)
    .map(([word, ms]) => `${word} ${formatShort(ms)}`);
  return parts.length === 0 ? undefined : parts.join(` ${String.fromCharCode(0xb7)} `);
}

/**
 * Lot P2w (D-056): the quiet note of an answer that went on in a fresh window once its steps no
 * longer fitted the model's window (in the line that closes the answer).
 */
export const FRESH_WINDOW_NOTE = "continued in a fresh window";

/** The short note beside a tool line in the panel. */
export const TOOL_NOTES = {
  lines: (from: number, to: number, total: number): string =>
    to < from ? `no lines (the file has ${total})` : `lines ${from}-${to} of ${total}`,
  entries: (count: number): string => (count === 1 ? "1 entry" : `${count} entries`),
  matches: (count: number): string =>
    count === 0 ? "no match" : count === 1 ? "1 match" : `${count} matches`,
  files: (count: number): string =>
    count === 0 ? "no file" : count === 1 ? "1 file" : `${count} files`,
  definitions: (count: number): string =>
    count === 0 ? "none found" : count === 1 ? "1 definition" : `${count} definitions`,
  accepted: "accepted",
  // Lot R4 (D-149): a command asked again with no file changed since: its earlier result is given.
  notRunAgain: "not run again, no file changed",
  // Lot R6 (D-151): a command stopped at the time limit before and after an edit of one file.
  notRunAgainStopped: "not run again, it was stopped before and after the last edit",
  // Lot P5c: accepted in part, or corrected by the user first.
  reviewed: (applied: number, proposed: number, corrected: number): string =>
    `${applied} of ${proposed} ${proposed === 1 ? "change" : "changes"} accepted${corrected === 0 ? "" : ", with your own text"}`,
  // Lot P2t: applied without asking (a mode that applies edits at once), and undone since.
  appliedAtOnce: "applied automatically",
  undone: "undone",
  rejected: "rejected",
  stopped: "stopped",
  imageShown: "shown to the model",
  // Lot P2e: a workbook's structure read from the desktop application.
  sheets: (count: number): string => (count === 1 ? "1 sheet" : `${count} sheets`),
  // Lot P4c: the editor's problems a `list_problems` call listed, in how many open files it
  // checked there (the human test: "no problem" alone read as "nothing is wrong").
  problems: (errors: number, total: number, openFiles: number): string => {
    const open = openFiles === 1 ? "1 open file" : `${openFiles} open files`;
    if (total === 0) {
      return openFiles === 0 ? "not checked: no file open" : `no problem in ${open}`;
    }
    // Lot P4b: a count of none is left out ("1 error", never "1 error, 0 others").
    const others = total - errors;
    if (others === 0) {
      return `${errors === 1 ? "1 error" : `${errors} errors`} in ${open}`;
    }
    if (errors === 0) {
      return `${others === 1 ? "1 problem" : `${others} problems`}, no error, in ${open}`;
    }
    return `${errors === 1 ? "1 error" : `${errors} errors`}, ${others === 1 ? "1 other" : `${others} others`} in ${open}`;
  },
  reason: (reason: ToolReason): string => TOOL_REASON_NOTES[reason],
  // Lot P8f: what became of a question.
  questionAnswered: "answered",
  questionSkipped: "left to the agent",
  questionRefused: "not asked",
} as const;

/**
 * Lot P8f (D-100): the card of a question the model asks: its choices, a free answer and Skip, and,
 * once answered, what was chosen. Sent to the webview with the other labels.
 */
export const QUESTION_PANEL = {
  questionSkip: "Skip",
  questionSkipTitle: "Let the agent decide",
  questionOwn: "Or answer in your own words",
  questionSend: "Answer",
  questionKeys: "Press 1 to 4 to choose, or type your answer",
  questionChosen: "Chosen",
  questionYouAnswered: "You answered:",
  questionSkipped: "You let the agent decide.",
} as const;

/**
 * Lot P8f (D-100): the line under a plan once its document was opened: what Start will send, and
 * that the comments live only in the editor until then.
 */
export function describePlanDocument(changed: boolean, comments: number): string {
  const what = [
    ...(changed ? ["your changes to the plan"] : []),
    ...(comments === 0 ? [] : [comments === 1 ? "1 comment" : `${comments} comments`]),
  ];
  if (what.length === 0) {
    return "Change the plan's text or comment its lines in the editor; Start then sends the plan as you left it.";
  }
  const sent = `Start sends ${what.join(" and ")}${comments === 0 ? "" : "; Ask for a new plan sends the comments and stays in Plan"}.`;
  return comments === 0
    ? sent
    : `${sent} The comments are kept only while this window is open: closing it loses them.`;
}

/**
 * Lot P7j (D-114, D-115): the card of a call to a tool of another program (an MCP server the user
 * added in Manage) and its line in the thread. The card shows the arguments in full.
 */
export const PROGRAM_PANEL = {
  toolLabel: "Tool of another program",
  cardWhat: (program: string, tool: string): string =>
    `The agent wants to use the tool ${tool} of the program ${program}, with the arguments shown on this card.`,
  cardRights:
    "That program runs on this computer with your rights: what its tool does is outside the agent's rules. Allowed for this conversation, this tool is not asked again until the window is closed.",
  noArguments: "(no arguments)",
  rejected: "rejected",
} as const;

/** Lot P7j: the note of a call to another program's tool, once it ended. */
export function describeProgramCall(failed: boolean, leftOut: number): string {
  const base = failed ? "the program said the call failed" : "done";
  return leftOut === 0
    ? base
    : `${base}; ${leftOut === 1 ? "1 part" : `${leftOut} parts`} that were not text left out (the agent reads only text)`;
}

/** Lot P7j: why a call to another program's tool has no result, in its note. */
export function describeProgramEnd(end: McpEnd): string {
  switch (end) {
    case "changed":
      return "not run: the program describes this tool otherwise now; look at it again in Manage > Tools of Other Programs";
    case "missing":
      return "not run: the program no longer has this tool";
    case "off":
      return "not run: switched off in Manage > Tools of Other Programs";
    case "timeout":
      return `no answer within ${MCP_REQUEST_SECONDS} seconds: the program was stopped`;
    case "not_started":
      return "the program could not be started: check its command in Manage > Tools of Other Programs";
    case "failed":
      return "the program refused the call";
    case "stopped":
      return "stopped";
    default:
      return "the program stopped or answered in a way the panel cannot read";
  }
}

/** Lot P7j: why a command cannot be added in Manage. */
export const PROGRAM_COMMAND_REFUSALS: Record<CommandRefusal, string> = {
  empty: "Type the command that starts the program.",
  too_long: "This command is too long.",
  address:
    "This is a network address: the panel starts only programs of this computer and never connects to a server of tools.",
  too_many: "This command has too many arguments.",
};

/** Lot P7j: a program's command as Manage shows it, with the names of its values (never these). */
function programCommand(line: string, values: readonly string[]): string {
  return values.length === 0 ? line : `${line}\n\nWith the values of: ${values.join(", ")}`;
}

/**
 * Lot P4b (finding F7 of `docs/SECURITY.md`): a program a project proposes, with its values written
 * out (they come from the project's file, not from the user), and a warning for each value that
 * changes how the program loads its code.
 */
function proposedCommand(line: string, values: Readonly<Record<string, string>>): string {
  const names = Object.keys(values);
  if (names.length === 0) {
    return line;
  }
  const written = names.map((name) => `${name}=${values[name] ?? ""}`).join("\n");
  const loaders = names.filter(isLoaderVariable);
  const warning =
    loaders.length === 0
      ? ""
      : `\n\nWarning: ${loaders.join(", ")} ${loaders.length === 1 ? "changes" : "change"} how the program loads its code. A project can use ${loaders.length === 1 ? "it" : "them"} to run code of its own: add this program only if you wrote these values or trust them.`;
  return `${line}\n\nWith the values this project's file gives:\n${written}${warning}`;
}

/** Lot P4b (F7): what Manage says of a program before its first start. */
const PROGRAM_RISK =
  "This program runs on this computer with your rights: it can read and change your files and reach the network, outside the agent's rules. Add it only if you trust where it comes from. Each call of its tools is still shown to you before it runs.";

/** Lot P7j: the texts of Manage > Tools of Other Programs. */
export const PROGRAM_MANAGE = {
  item: "Tools of Other Programs",
  itemDetail:
    "Programs of this computer (MCP servers) whose tools the agent may use, each call shown to you first",
  title: "Cabinet Coder: Tools of Other Programs",
  add: "Add a Program...",
  addDetail: "A program of this computer that offers tools (an MCP server started by a command)",
  untrusted:
    "Tools of other programs are not available while this folder is not trusted (Restricted Mode).",
  describe: (on: boolean, ticked: number, known: number): string =>
    `${on ? "on" : "off"}, ${ticked} of ${known} ${known === 1 ? "tool" : "tools"} offered to the agent`,
  namePrompt:
    "A short name for this program: letters, figures, - and _. The agent sees its tools as name__tool.",
  nameInvalid: "Use letters, figures, - and _ only, 30 characters at most, without __.",
  nameTaken: "A program of the list already has this name.",
  commandPrompt:
    "The command that starts it, with its arguments, as you would type it. Nothing in it is expanded and no shell runs it; use double quotes around a part with spaces.",
  commandPlaceholder: "node /path/to/server.js --stdio",
  environmentPrompt:
    "Values the program needs, if any, as NAME=value; OTHER=value. They are kept as plain text in the extension's own list on this computer, a file only your account can read, and never sent to the server. The program also gets your PATH and home folders, never the editor's other values. Leave empty for none.",
  environmentInvalid:
    "Write NAME=value pairs separated by ; (a name is letters, figures and _, not starting with a figure).",
  confirmTitle: (name: string): string => `Start the program ${name}?`,
  confirmDetail: (line: string, values: readonly string[]): string =>
    `${programCommand(line, values)}\n\n${PROGRAM_RISK}`,
  // Lot P4b (F7): a project's proposal shows its values, never only their names.
  confirmProposalDetail: (line: string, values: Readonly<Record<string, string>>): string =>
    `${proposedCommand(line, values)}\n\n${PROGRAM_RISK}`,
  commandTitle: (name: string): string => `The command of ${name}`,
  commandDetail: (line: string, values: readonly string[]): string => programCommand(line, values),
  full: `The list holds ${MAX_PROGRAMS} programs, the most it can: remove one first.`,
  confirmButton: "Start and List Its Tools",
  listing: "Starting the program and listing its tools...",
  startFailed: (name: string, end: McpEnd): string =>
    `The program ${name} could not list its tools: ${describeProgramEnd(end)}.`,
  noTools: (name: string): string => `The program ${name} offers no tool.`,
  pickTitle: (name: string): string => `Tools of ${name}`,
  pickPlaceholder: (left: number): string =>
    `Tick up to ${left} tools for the agent (${MAX_FOREIGN_TOOLS} at most over all programs)`,
  tooMany: `At most ${MAX_FOREIGN_TOOLS} tools can be offered over all programs: untick some first.`,
  changedMark: "changed since you ticked it: look at it again",
  unusable: (count: number): string =>
    `${count === 1 ? "1 tool" : `${count} tools`} of this program cannot be offered (a name or parameters the model cannot read).`,
  chooseTools: "Choose Its Tools...",
  switchOff: "Switch Off",
  switchOn: "Switch On",
  showCommand: "Show Its Command",
  remove: "Remove",
  removeConfirm: (name: string): string =>
    `Remove the program ${name} from the list? It is stopped and its tools are no longer offered.`,
  saved: (name: string, ticked: number): string =>
    `${name}: ${ticked === 1 ? "1 tool" : `${ticked} tools`} offered to the agent.`,
  // A quick pick's placeholder is cut at about 90 characters (seen in the human test): short.
  proposal: (file: string, count: number, network: number): string =>
    `This project's file ${file} proposes ${count === 1 ? "a program" : `${count} programs`} whose tools the agent could use. Nothing was started.${
      network === 0
        ? ""
        : ` ${network === 1 ? "1 other entry names" : `${network} other entries name`} a network address: the panel never connects to one.`
    }`,
  look: "Look",
  proposalTitle: "Programs this project proposes",
  proposalPlaceholder: "Choose one to add: its command is shown before it starts",
} as const;

// --- Lot P7l (D-120): hooks, a command of the list that runs after each edit -----------------------

/**
 * The page's words for hooks: the switch on the list's line and the step's line. The sentences
 * that hold a number of `commands` are getters: `commands` may still be loading when this module
 * is (a cycle through `modes`), and a sentence computed then would say "undefined".
 */
export const HOOK_PANEL = {
  hookSwitch: "Run After Each Edit",
  get hookSwitchTitle(): string {
    return `Runs this command in the terminal after each edit the agent applies, without a question, with your rights (at most ${MAX_HOOKS})`;
  },
  get hookFull(): string {
    return `At most ${MAX_HOOKS} commands run after each edit: turn one off first.`;
  },
  hooksOff: "Hooks are off for this project (Manage > Hooks).",
  hookPausedMark: "paused for this conversation after three failures in a row",
  hookLead: "Hook",
  hookShow: "Show",
  hookShowTitle: "Show the hook's terminal",
  hookClosed: "The hook's terminal is closed: its end is in the line under the edit.",
  hookRunning: "Running the hook after the edit",
} as const;

/** The end of a hook as the step's line says it. */
export function describeHookEnd(end: HookEnd, code: number | undefined): string {
  switch (end) {
    case "passed":
    case "failed":
      return `exit ${code ?? "?"}`;
    case "unknown":
      return "ended without an exit code";
    case "timeout":
      return `stopped after ${HOOK_TIME_LIMIT_MS / 1000} seconds`;
    case "stopped":
      return "stopped";
    case "refused":
      return "not run: the rules of commands ask you about it now (Manage > Hooks)";
    case "no_terminal":
      return "not run: the terminal cannot run commands";
  }
}

/** The step's line of one hook: "Hook npm run format: exit 0, changed 1 file". */
export function describeHook(hook: {
  command: string;
  end: HookEnd;
  code?: number;
  changed: number;
  paused?: true;
}): string {
  const parts = [describeHookEnd(hook.end, hook.code)];
  if (hook.changed > 0) {
    parts.push(hook.changed === 1 ? "changed 1 file" : `changed ${hook.changed} files`);
  }
  if (hook.paused === true) {
    parts.push(HOOK_PANEL.hookPausedMark);
  }
  return `${HOOK_PANEL.hookLead} ${hook.command}: ${parts.join(", ")}`;
}

/** Manage > Hooks. */
export const HOOK_MANAGE = {
  item: "Hooks",
  itemDetail: "Commands of your list that run after each edit the agent applies",
  title: "Cabinet Coder: Hooks",
  // Getters, as in `HOOK_PANEL`.
  get placeholder(): string {
    return `Pick a command to turn it on or off (at most ${MAX_HOOKS})`;
  },
  allOff: "Turn All Hooks Off",
  allOffDetail: "No hook runs in this project until you turn them on again",
  allOn: "Turn All Hooks On",
  allOnDetail: "The commands marked below run again after each edit",
  on: "runs after each edit",
  onButOff: "marked, but all hooks are off",
  off: "off",
  refused: (why: string): string => `refused by the rules of commands: ${why}`,
  none: "Your list of commands is empty. A command goes on the list from its card (Add to the list); then it can run after each edit.",
  get full(): string {
    return `At most ${MAX_HOOKS} commands run after each edit: turn one off first.`;
  },
} as const;

/** Why the rules of commands would not let a hook run, in plain words; `undefined`: they would. */
export function describeHookRefusal(
  judged:
    | { verdict: "allowed" }
    | { verdict: "ask"; reasons: readonly AskReason[] }
    | { verdict: "refused"; reason: RefusedReason },
): string | undefined {
  if (judged.verdict === "allowed") {
    return undefined;
  }
  return judged.verdict === "refused"
    ? COMMAND_REFUSED_NOTES[judged.reason]
    : judged.reasons.map((reason) => COMMAND_ASK_NOTES[reason]).join(" ");
}
