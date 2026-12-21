/**
 * Lot P7a (D-084): honesty about the web. The agent opens no web page, and a model asked to study
 * one invents what it says. Two answers, both made from the addresses the user wrote: a sentence in
 * the system prompt of that request, and a line the panel writes under the answer, whatever the
 * model says. Without an address, nothing is added: not one character of the request changes.
 */
import { parseRepositoryAddress } from "./repositories";

/** The most addresses named under an answer. */
export const MAX_NAMED_ADDRESSES = 3;
/** The longest address shown, in characters. */
const MAX_SHOWN_CHARS = 80;

const ADDRESS = /\bhttps?:\/\/[^\s<>"'`|\\^{}]+/gi;
/** What ends a sentence after an address rather than belonging to it. */
const TAIL = /[.,;:!?*_\]]+$/;

/** A site of this computer or of a name without a dot: never "a web page to read". */
function isPublic(address: string): boolean {
  let host: string;
  try {
    host = new URL(address).hostname;
  } catch {
    return false;
  }
  return (
    host.includes(".") &&
    !/^[0-9.]+$/.test(host) &&
    !/(^|\.)(localhost|local|internal|test|invalid|example)$/.test(host) &&
    !/(^|\.)example\.(com|org|net)$/.test(host)
  );
}

/**
 * The web addresses a message asks about: those of its sentences. What stands in a code block,
 * between backticks or quotes belongs to the code it was copied with.
 */
export function webAddresses(text: string): string[] {
  const sentences = text
    .replace(/```[\s\S]*?(```|$)/g, " ")
    .replace(/`[^`\n]*`/g, " ")
    .replace(/(["'])[a-z]+:\/\/[^"'\n]*\1/gi, " ");
  const found: string[] = [];
  for (const match of sentences.matchAll(ADDRESS)) {
    let address = match[0].replace(TAIL, "");
    // A closing bracket belongs to the address only when it opened there.
    while (address.endsWith(")") && !address.includes("(")) {
      address = address.slice(0, -1).replace(TAIL, "");
    }
    if (isPublic(address) && !found.includes(address)) {
      found.push(address);
    }
  }
  return found;
}

/** A call of the answer, as far as this module looks at it. */
export interface WebCall {
  /** The address of a repository that was opened. */
  repository?: string;
  /** The text of a command that ran. */
  command?: string;
  /** Lot P7d: the address of a web page that was read. */
  page?: string;
}

/** An address as two spellings of it are compared: no fragment, no final slash, one scheme. */
function sameForm(address: string): string {
  return address
    .replace(/#.*$/, "")
    .replace(/\/+$/, "")
    .replace(/^http:/i, "https:");
}

/** What a copy holds of a repository's address: the repository, its folders and files. */
const IN_A_COPY = /^(?:tree|blob|src|raw)(?:\/|$)/;

/**
 * The addresses of a message that nothing in the answer opened: no repository copied from them, no
 * command that names them. An issue or a page of the repository's site is not in its copy.
 */
export function unopenedAddresses(text: string, calls: readonly WebCall[]): string[] {
  const copied = calls.flatMap((call) =>
    call.repository === undefined ? [] : [parseRepositoryAddress(call.repository)?.name],
  );
  const inCommands = calls.flatMap((call) => [
    ...[...(call.command ?? "").matchAll(ADDRESS)].map((match) => sameForm(match[0])),
    ...(call.page === undefined ? [] : [sameForm(call.page)]),
  ]);
  return webAddresses(text).filter((address) => {
    const form = sameForm(address);
    const found = parseRepositoryAddress(form);
    return !(
      (found !== undefined &&
        copied.includes(found.name) &&
        (found.named === undefined || IN_A_COPY.test(found.named))) ||
      inCommands.includes(form)
    );
  });
}

/** An address as the panel shows it: its start, when it is long. */
export function shownAddress(address: string): string {
  return address.length <= MAX_SHOWN_CHARS
    ? address
    : `${address.slice(0, MAX_SHOWN_CHARS - 3)}...`;
}

/** The sentence added to the system prompt when the conversation holds a web address. */
export const WEB_PROMPT =
  "The user gave a web address. You cannot open web pages: never describe such a page as if you had read it. Say first that you did not open it; what you then say of it comes from your memory and may be out of date.";
/** What is said of a repository's address when `open_repository` is offered. */
export const REPOSITORY_SENTENCE =
  "Only when the address is a git repository, call open_repository with it, then read its files before you answer.";
/** The same when `open_repository` is offered. */
export const WEB_PROMPT_REPOSITORY = `${WEB_PROMPT} ${REPOSITORY_SENTENCE}`;
