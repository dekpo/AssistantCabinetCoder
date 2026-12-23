/**
 * Finds the server: the configured address, or the settings of an installation on this machine.
 * Pure apart from `readTextFile`: the file reader is an argument, so tests use strings.
 * Only `server.env` is ever read (it holds no secret since the server's Lot 10), with, beside a
 * Personal edition (Lot P6d), its empty marker and one program file, to know what is installed.
 * Nothing is written, executed or forwarded; never the secrets folder, never the workspace.
 */
import { promises as fs } from "node:fs";
import {
  personalServerPlaces,
  publicCaFile,
  serverEnvFile,
  settingsFileTrusted,
  type Environment,
  type ServerEdition,
} from "./platform";

export const MAX_ENV_FILE_BYTES = 64 * 1024;

/** Defaults of the server (docs/CONFIGURATION.md), used for a key the file does not set. */
export const DEFAULT_BIND_ADDRESS = "127.0.0.1";
export const DEFAULT_PORT = 8080;

const SETTING_KEYS = [
  "SERVER_BIND_ADDRESS",
  "SERVER_PORT",
  "TLS_MODE",
  "TLS_SUBJECT_ALT_NAMES",
  "AUTH_MODE",
] as const;

export type NoServerReason =
  | "invalid_server_url"
  | "autodiscover_off"
  | "unsupported_platform"
  | "no_installation"
  | "no_settings"
  | "invalid_port"
  | "invalid_address"
  | "no_tls_names";

export interface ServerSettings {
  bindAddress: string;
  port: number;
  tls: boolean;
  tlsNames: string[];
  authRequired: boolean;
}

export interface Target {
  /** `http(s)://host[:port]`, nothing else. */
  url: string;
  /** The authority file to trust, when one applies. */
  caFile: string | undefined;
  source: "setting" | "installation";
  /** Only known for an installation: the server says it needs a key. */
  authRequired: boolean | undefined;
  /** Lot P6d: present when the server is the Personal edition of this computer's user. */
  edition?: Extract<ServerEdition, "personal">;
}

export type DiscoveryOutcome = { ok: true; target: Target } | { ok: false; reason: NoServerReason };

export interface DiscoveryInput {
  serverUrl: string;
  caFile: string;
  autoDiscover: boolean;
  /** `process.platform`. */
  platform: string;
  env: Environment;
  /** The text of a file, or `undefined` when it is missing or unreadable. */
  readText: (file: string) => Promise<string | undefined>;
}

/**
 * Parses `KEY=VALUE` lines the way the server does: no quotes, `#` comment lines, the last word
 * wins. Unlike the server it does not reject unknown keys: they are ignored.
 */
export function parseEnvText(text: string): Map<string, string> {
  const values = new Map<string, string>();
  const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  for (const raw of body.split(/\r\n|\r|\n/)) {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) {
      continue;
    }
    const at = line.indexOf("=");
    if (at < 0) {
      continue;
    }
    const key = line.slice(0, at).trim();
    const value = line.slice(at + 1).trim();
    if (!/^[A-Z][A-Z0-9_]*$/.test(key) || value.startsWith('"') || value.startsWith("'")) {
      continue;
    }
    values.set(key, value);
  }
  return values;
}

export function serverSettingsFromEnv(
  values: ReadonlyMap<string, string>,
): { ok: true; settings: ServerSettings } | { ok: false; reason: NoServerReason } {
  if (!SETTING_KEYS.some((key) => values.has(key))) {
    return { ok: false, reason: "no_settings" };
  }
  const portText = values.get("SERVER_PORT");
  const port = portText === undefined ? DEFAULT_PORT : Number(portText);
  if (
    !/^[0-9]{1,5}$/.test(portText ?? "0") ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {
    return { ok: false, reason: "invalid_port" };
  }
  const bindAddress = values.get("SERVER_BIND_ADDRESS") ?? DEFAULT_BIND_ADDRESS;
  if (!isHostName(bindAddress)) {
    return { ok: false, reason: "invalid_address" };
  }
  const tlsNames = (values.get("TLS_SUBJECT_ALT_NAMES") ?? "")
    .split(",")
    .map((name) => name.trim())
    .filter((name) => name !== "");
  return {
    ok: true,
    settings: {
      bindAddress,
      port,
      tls: (values.get("TLS_MODE") ?? "off").toLowerCase() === "on",
      tlsNames,
      authRequired: (values.get("AUTH_MODE") ?? "off").toLowerCase() === "required",
    },
  };
}

function isHostName(value: string): boolean {
  if (value.includes(":")) {
    return /^[0-9A-Fa-f:.]+$/.test(value);
  }
  return /^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$/.test(value);
}

function isWildcard(address: string): boolean {
  return address === "0.0.0.0" || address === "::";
}

function bracketed(host: string): string {
  return host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
}

/** The loopback address the gateway always listens on, in plain HTTP (server decision D-074). */
const LOOPBACK = "127.0.0.1";

/**
 * The address a client on this machine should use.
 *
 * A specific bind address (an IPv4 or IPv6 address, or a host name) gives the loopback in plain
 * HTTP, whatever `TLS_MODE` says: since the server's decision D-074 (its Lot 27) the gateway
 * always listens in plain HTTP on 127.0.0.1 and its port, and adds the network address, with
 * HTTPS when it is on, only while that address exists on the machine. The loopback keeps working when the cable is
 * unplugged or the address is moved (`cabinet config address`, D-081), and 127.0.0.1 is not among
 * the certificate names. A wildcard bind address keeps the older rule, because there one listener
 * speaks HTTPS everywhere when it is on: plain HTTP uses the loopback, HTTPS the first certificate
 * name (the certificate is valid only for those names).
 */
export function targetUrlFor(settings: ServerSettings): string | undefined {
  let scheme = "http:";
  let host = LOOPBACK;
  if (isWildcard(settings.bindAddress) && settings.tls) {
    const first = settings.tlsNames[0];
    if (first === undefined) {
      return undefined;
    }
    scheme = "https:";
    host = bracketed(first);
  }
  return normalizeServerUrl(`${scheme}//${host}:${settings.port}`);
}

/**
 * The origin of a configured address, or `undefined` when it is not usable: the scheme must be
 * http or https, there is no user name, password, path, query or fragment.
 */
export function normalizeServerUrl(input: string): string | undefined {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return undefined;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return undefined;
  }
  if (url.hostname === "" || url.username !== "" || url.password !== "") {
    return undefined;
  }
  if ((url.pathname !== "/" && url.pathname !== "") || url.search !== "" || url.hash !== "") {
    return undefined;
  }
  return url.origin;
}

/**
 * Lot P6d: the settings of a Personal edition installed on this computer, `undefined` without one.
 * The marker is the proof: the settings alone stay after an uninstall.
 */
async function personalSettings(
  input: DiscoveryInput,
): Promise<{ text: string; serverProgram: string } | undefined> {
  const places = personalServerPlaces(input.platform, input.env);
  if (places === undefined || (await input.readText(places.markerFile)) === undefined) {
    return undefined;
  }
  const text = await input.readText(places.envFile);
  return text === undefined ? undefined : { text, serverProgram: places.serverProgram };
}

/** Whether an address typed in the settings is the one of this computer's Personal edition. */
async function isPersonalAddress(input: DiscoveryInput, url: string): Promise<boolean> {
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:|$)/.test(url)) {
    return false;
  }
  const personal = await personalSettings(input);
  const parsed =
    personal === undefined ? undefined : serverSettingsFromEnv(parseEnvText(personal.text));
  return (
    parsed?.ok === true &&
    targetUrlFor(parsed.settings) === url.replace("//localhost", `//${LOOPBACK}`)
  );
}

export async function discoverServer(input: DiscoveryInput): Promise<DiscoveryOutcome> {
  const caSetting = input.caFile.trim() === "" ? undefined : input.caFile.trim();
  if (input.serverUrl.trim() !== "") {
    const url = normalizeServerUrl(input.serverUrl);
    if (url === undefined) {
      return { ok: false, reason: "invalid_server_url" };
    }
    const target: Target = {
      url,
      caFile: caSetting,
      source: "setting",
      authRequired: undefined,
    };
    if (await isPersonalAddress(input, url)) {
      target.edition = "personal";
    }
    return { ok: true, target };
  }
  if (!input.autoDiscover) {
    return { ok: false, reason: "autodiscover_off" };
  }
  const envFile = serverEnvFile(input.platform, input.env);
  if (envFile === undefined) {
    return { ok: false, reason: "unsupported_platform" };
  }
  // The ordinary server first. Its settings without its programs are what an uninstall left: the
  // Personal edition, when there is one, is then the server of this computer.
  const serverText = await input.readText(envFile);
  const personal = await personalSettings(input);
  const isPersonal =
    personal !== undefined &&
    (serverText === undefined || (await input.readText(personal.serverProgram)) === undefined);
  const text = isPersonal ? personal.text : serverText;
  if (text === undefined) {
    return { ok: false, reason: "no_installation" };
  }
  const parsed = serverSettingsFromEnv(parseEnvText(text));
  if (!parsed.ok) {
    return parsed;
  }
  const url = targetUrlFor(parsed.settings);
  if (url === undefined) {
    return { ok: false, reason: "no_tls_names" };
  }
  // An authority file applies to an HTTPS target only; the plain-HTTP loopback gets none.
  const caFile = url.startsWith("https:")
    ? (caSetting ?? publicCaFile(input.platform, input.env))
    : undefined;
  const target: Target = {
    url,
    caFile,
    source: "installation",
    authRequired: parsed.settings.authRequired,
  };
  if (isPersonal) {
    target.edition = "personal";
  }
  return { ok: true, target };
}

/** Reads a small text file; `undefined` when it is missing, unreadable, or larger than the cap. */
export async function readTextFile(
  file: string,
  maxBytes: number = MAX_ENV_FILE_BYTES,
): Promise<string | undefined> {
  try {
    const info = await fs.stat(file);
    if (!info.isFile() || info.size > maxBytes) {
      return undefined;
    }
    return await fs.readFile(file, "utf8");
  } catch {
    return undefined;
  }
}

/**
 * Lot P4b (finding F13 of `docs/SECURITY.md`): a server's settings file, read only when no other
 * account of the computer can change it (`settingsFileTrusted`); otherwise as if it were missing.
 */
export async function readSettingsFile(
  file: string,
  nodePlatform: string,
): Promise<string | undefined> {
  try {
    const info = await fs.stat(file);
    if (!settingsFileTrusted(nodePlatform, info.mode)) {
      return undefined;
    }
  } catch {
    return undefined;
  }
  return readTextFile(file);
}
