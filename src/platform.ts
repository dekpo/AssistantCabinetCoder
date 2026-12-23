/**
 * The only module that names operating-system folders. The platform and the environment are
 * arguments, so every layout is tested on any machine. A new platform is an added branch here.
 * Both layouts follow the server's `paths.py` (checked on 27 October 2026). Lot P4a adds Linux, the
 * server's third platform (its `paths.py` on `develop`, read on 6 December 2026: the configuration
 * folder is `/etc/assistant-cabinet-server`, whatever the environment). The desktop application
 * has no Linux layout (its bundles are Windows and macOS only), so `desktopPlaces` has none either.
 */
import * as path from "node:path";

export type PlatformKind = "windows" | "macos" | "linux" | "other";

export type Environment = Readonly<Record<string, string | undefined>>;

const PRODUCT_FOLDER = "AssistantCabinetServer";
const WINDOWS_DEFAULT_PROGRAM_DATA = "C:\\ProgramData";
const WINDOWS_DEFAULT_PROGRAM_FILES = "C:\\Program Files";
const MACOS_SUPPORT_FOLDER = "/Library/Application Support";
/** The server's configuration folder on Linux (server `paths.py`, `LINUX_NAME`). */
const LINUX_CONFIG_FOLDER = "/etc/assistant-cabinet-server";

/**
 * Lot P6d: which server a computer holds. `personal` is the Windows edition installed in one
 * person's profile without administrator rights (server D-143, D-147): its user is the one who can
 * act on it. `server` is every other installation.
 */
export type ServerEdition = "server" | "personal";

const PERSONAL_PRODUCT_FOLDER = "AssistantCabinetServerPersonal";
/** Written by the installer of the Personal edition beside its programs (server `paths.py`). */
const PERSONAL_MARKER_FILE_NAME = "edition-personal";

export const SERVER_ENV_FILE_NAME = "server.env";
/** The public copy of the authority certificate, kept beside `server.env` (never a key). */
export const PUBLIC_CA_FILE_NAME = "ca.pem";

/** `nodePlatform` is the value of `process.platform`. */
export function platformKind(nodePlatform: string): PlatformKind {
  if (nodePlatform === "win32") {
    return "windows";
  }
  if (nodePlatform === "darwin") {
    return "macos";
  }
  if (nodePlatform === "linux") {
    return "linux";
  }
  return "other";
}

function programData(env: Environment): string {
  const value = env["ProgramData"] ?? env["PROGRAMDATA"];
  return value !== undefined && path.win32.isAbsolute(value) ? value : WINDOWS_DEFAULT_PROGRAM_DATA;
}

/** The `config` folder of a server installed on this machine, or `undefined` on other platforms. */
export function serverConfigFolder(nodePlatform: string, env: Environment): string | undefined {
  switch (platformKind(nodePlatform)) {
    case "windows":
      return path.win32.join(programData(env), PRODUCT_FOLDER, "config");
    case "macos":
      return path.posix.join(MACOS_SUPPORT_FOLDER, PRODUCT_FOLDER, "config");
    case "linux":
      return LINUX_CONFIG_FOLDER;
    case "other":
      return undefined;
  }
}

function fileInConfigFolder(
  nodePlatform: string,
  env: Environment,
  name: string,
): string | undefined {
  const folder = serverConfigFolder(nodePlatform, env);
  if (folder === undefined) {
    return undefined;
  }
  return platformKind(nodePlatform) === "windows"
    ? path.win32.join(folder, name)
    : path.posix.join(folder, name);
}

export function serverEnvFile(nodePlatform: string, env: Environment): string | undefined {
  return fileInConfigFolder(nodePlatform, env, SERVER_ENV_FILE_NAME);
}

export function publicCaFile(nodePlatform: string, env: Environment): string | undefined {
  return fileInConfigFolder(nodePlatform, env, PUBLIC_CA_FILE_NAME);
}

/** The files that tell a Personal edition of the server, and an installed server beside it. */
export interface PersonalServerPlaces {
  /** Its settings. They stay after an uninstall, so they prove nothing without the marker. */
  envFile: string;
  markerFile: string;
  /**
   * A program file of the ordinary server, which any account may read. Its settings too stay after
   * an uninstall: only this file says that it is still there.
   */
  serverProgram: string;
}

/** Lot P6d: where the Personal edition lives in the user's own profile; Windows only. */
export function personalServerPlaces(
  nodePlatform: string,
  env: Environment,
): PersonalServerPlaces | undefined {
  const local =
    platformKind(nodePlatform) === "windows"
      ? absoluteEnv(env, "LOCALAPPDATA", path.win32.isAbsolute)
      : undefined;
  if (local === undefined) {
    return undefined;
  }
  const programFiles =
    absoluteEnv(env, "ProgramFiles", path.win32.isAbsolute) ??
    absoluteEnv(env, "PROGRAMFILES", path.win32.isAbsolute) ??
    WINDOWS_DEFAULT_PROGRAM_FILES;
  return {
    envFile: path.win32.join(local, PERSONAL_PRODUCT_FOLDER, "config", SERVER_ENV_FILE_NAME),
    markerFile: path.win32.join(
      local,
      "Programs",
      PERSONAL_PRODUCT_FOLDER,
      PERSONAL_MARKER_FILE_NAME,
    ),
    serverProgram: path.win32.join(programFiles, PRODUCT_FOLDER, "bin", "cabinet.cmd"),
  };
}

/**
 * Lot P2e (D-042, D-059): the desktop application of the same family keeps its index and its
 * settings in its own folder, named after its identifier (desktop `tauri.conf.json`, checked on 4
 * December 2026). On macOS both files are in `~/Library/Application Support/<identifier>`; on
 * Windows the index is in the local folder (`%LOCALAPPDATA%`) and the settings in the roaming one
 * (`%APPDATA%`), as the desktop's `app_paths.rs` and `index_store.rs` say. The extension only reads
 * them.
 */
export const DESKTOP_APP_IDENTIFIER = "com.assistantcabinetai.desktop";
export const DESKTOP_INDEX_FILE_NAME = "index.sqlite3";
export const DESKTOP_SETTINGS_FILE_NAME = "settings.json";

/** Where the desktop application keeps its index and its settings on this machine. */
export interface DesktopPlaces {
  indexFile: string;
  settingsFile: string;
}

function absoluteEnv(env: Environment, name: string, isAbsolute: (value: string) => boolean) {
  const value = env[name];
  return value !== undefined && value !== "" && isAbsolute(value) ? value : undefined;
}

/**
 * The desktop application's files, or `undefined` on another platform or when the environment
 * does not name the user's folders. Whether the files exist is for the caller to find out.
 */
export function desktopPlaces(nodePlatform: string, env: Environment): DesktopPlaces | undefined {
  switch (platformKind(nodePlatform)) {
    case "windows": {
      const local = absoluteEnv(env, "LOCALAPPDATA", path.win32.isAbsolute);
      const roaming = absoluteEnv(env, "APPDATA", path.win32.isAbsolute);
      if (local === undefined || roaming === undefined) {
        return undefined;
      }
      return {
        indexFile: path.win32.join(local, DESKTOP_APP_IDENTIFIER, DESKTOP_INDEX_FILE_NAME),
        settingsFile: path.win32.join(roaming, DESKTOP_APP_IDENTIFIER, DESKTOP_SETTINGS_FILE_NAME),
      };
    }
    case "macos": {
      const home = absoluteEnv(env, "HOME", path.posix.isAbsolute);
      if (home === undefined) {
        return undefined;
      }
      const folder = path.posix.join(home, MACOS_SUPPORT_FOLDER, DESKTOP_APP_IDENTIFIER);
      return {
        indexFile: path.posix.join(folder, DESKTOP_INDEX_FILE_NAME),
        settingsFile: path.posix.join(folder, DESKTOP_SETTINGS_FILE_NAME),
      };
    }
    case "linux":
    case "other":
      return undefined;
  }
}

/**
 * Lot P8b (D-094): the user's own skills, `.agents/skills` in the home folder, the folder that
 * Codex, VS Code, Cursor, Gemini CLI, OpenCode, Goose and Amp read (checked on 19 December 2026).
 * `undefined` when the environment does not name the home folder; whether it exists is for the
 * caller to find out.
 */
export function userSkillsFolder(nodePlatform: string, env: Environment): string | undefined {
  if (platformKind(nodePlatform) === "windows") {
    const home = absoluteEnv(env, "USERPROFILE", path.win32.isAbsolute);
    return home === undefined ? undefined : path.win32.join(home, ".agents", "skills");
  }
  const home = absoluteEnv(env, "HOME", path.posix.isAbsolute);
  return home === undefined ? undefined : path.posix.join(home, ".agents", "skills");
}

/** Lot P6b: the two files the application writes while its local channel is open. */
export interface DesktopChannelPlaces {
  endpointFile: string;
  secretFile: string;
}

export const DESKTOP_ENDPOINT_FILE_NAME = "endpoint.json";
export const DESKTOP_SECRET_FILE_NAME = "plugin-secret";

/** They are beside its index, in its local folder; `undefined` where `desktopPlaces` is. */
export function desktopChannelPlaces(
  nodePlatform: string,
  env: Environment,
): DesktopChannelPlaces | undefined {
  const places = desktopPlaces(nodePlatform, env);
  if (places === undefined) {
    return undefined;
  }
  const system = platformKind(nodePlatform) === "windows" ? path.win32 : path.posix;
  const folder = system.dirname(places.indexFile);
  return {
    endpointFile: system.join(folder, DESKTOP_ENDPOINT_FILE_NAME),
    secretFile: system.join(folder, DESKTOP_SECRET_FILE_NAME),
  };
}

/**
 * Lot P6a: whether two absolute paths name the same file as the system compares names. On Windows
 * the editor writes a drive in lower case (`c:\`) and the disk gives it in upper case (`C:\`), so a
 * comparison of the texts never matched there.
 */
/**
 * Lot P4b (finding F13 of `docs/SECURITY.md`): whether a server's settings file may decide where
 * the extension connects. On macOS and Linux a file every account of the computer can write is
 * refused (its mode's bit for others). Windows' rights cannot be read with Node's own modules: its
 * file is trusted as the installer left it.
 */
export function settingsFileTrusted(nodePlatform: string, mode: number): boolean {
  return platformKind(nodePlatform) === "windows" || (mode & 0o002) === 0;
}

export function samePath(a: string, b: string, nodePlatform: string): boolean {
  if (platformKind(nodePlatform) !== "windows") {
    return a === b;
  }
  const fold = (file: string): string => path.win32.normalize(file).toLowerCase();
  return fold(a) === fold(b);
}

/** The shells of Windows whose terminal was measured (docs/COMMANDS-DESIGN.md section 3.3). */
export type WindowsShell = "powershell" | "bash";

/** How the terminal of a command is opened on this system. */
export interface CommandTerminal {
  /** The program to open; absent: the user's own default. */
  shellPath?: string;
  /** What the terminal's environment holds beyond the command's own variables. */
  env: Record<string, string>;
  /** Absent: not Windows, or a shell that was not measured there. */
  windowsShell?: WindowsShell;
}

const WINDOWS_POWERSHELL = ["System32", "WindowsPowerShell", "v1.0", "powershell.exe"];

/**
 * Lot P6a: the terminal of a command, from the user's default shell. On Windows the editor cannot
 * follow a command in Command Prompt, so PowerShell, which is always there, takes its place; and
 * Windows refuses every script by default, the editor's own included, so PowerShell may run local
 * scripts in this terminal alone (`RemoteSigned`, read by PowerShell from its environment: nothing
 * is changed on the machine, and an organisation's policy still wins).
 */
export function commandTerminal(
  nodePlatform: string,
  shell: string,
  env: Environment,
): CommandTerminal {
  if (platformKind(nodePlatform) !== "windows") {
    return { env: {} };
  }
  const name = path.win32.basename(shell).toLowerCase();
  const scripts = { PSExecutionPolicyPreference: "RemoteSigned" };
  if (name === "cmd.exe") {
    const root = absoluteEnv(env, "SystemRoot", path.win32.isAbsolute) ?? "C:\\Windows";
    const shellPath = path.win32.join(root, ...WINDOWS_POWERSHELL);
    return { shellPath, env: scripts, windowsShell: "powershell" };
  }
  if (name === "powershell.exe") {
    return { env: scripts, windowsShell: "powershell" };
  }
  if (name === "pwsh.exe") {
    return { env: scripts };
  }
  // The `bash.exe` of System32 opens WSL, another system with its own folders.
  return name === "bash.exe" && !/[\\/]system32[\\/]/i.test(shell)
    ? { env: {}, windowsShell: "bash" }
    : { env: {} };
}
