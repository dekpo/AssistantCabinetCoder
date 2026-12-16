/**
 * Lot P6b (D-081): the client of the desktop application's local channel, against a scripted
 * application on a real local pipe or socket: finding it, the proof, every refusal, an older
 * application, a connection that ends halfway; and the rule that only a local address is opened.
 */
import assert from "node:assert/strict";
import { existsSync, promises as fs, readFileSync } from "node:fs";
import * as path from "node:path";
import { afterEach, describe, it } from "node:test";
import {
  CHANNEL_REASONS,
  ChannelError,
  LineReader,
  channelProof,
  endpointAddress,
  openChannel,
  type Channel,
} from "../src/channel";
import { LOG_DICTATION_ENDS } from "../src/log";
import { describeDictation } from "../src/messages";
import { desktopChannelPlaces } from "../src/platform";
import {
  startFakeDesktop,
  type FakeDesktop,
  type FakeDesktopOptions,
} from "./support/fake-desktop";
import { ROOT, listFiles, readText } from "./support/repo";

const running: FakeDesktop[] = [];
const channels: Channel[] = [];

afterEach(async () => {
  for (const channel of channels.splice(0)) {
    channel.close();
  }
  for (const desktop of running.splice(0)) {
    await desktop.close();
  }
});

async function desktop(options: FakeDesktopOptions = {}): Promise<FakeDesktop> {
  const started = await startFakeDesktop(options);
  running.push(started);
  return started;
}

async function connect(to: FakeDesktop, openMs?: number): Promise<Channel> {
  const channel = await openChannel({
    places: to.places,
    platform: process.platform,
    extensionVersion: "0.29.0",
    readText: async (file) => fs.readFile(file, "utf8").catch(() => undefined),
    ...(openMs === undefined ? {} : { openMs }),
  });
  channels.push(channel);
  return channel;
}

const isCode = (code: string) => (error: unknown) =>
  error instanceof ChannelError && error.code === code;

describe("the channel's address (Lot P6b)", () => {
  const endpoint = (address: unknown, transport = "pipe", protocol: unknown = 1): string =>
    JSON.stringify({ protocol, transport, address, pid: 1, started_at: 1 });
  const PIPE = "\\\\.\\pipe\\assistant-cabinet-ai-plugin-S-1-5-21-1-77d5f435";

  it("is a pipe of this computer on Windows, the path of a socket on macOS", () => {
    assert.equal(endpointAddress(endpoint(PIPE), "win32"), PIPE);
    assert.equal(
      endpointAddress(endpoint("/tmp/acai-01234567/p.sock", "unix"), "darwin"),
      "/tmp/acai-01234567/p.sock",
    );
  });

  it("is never a host, a port, another computer's pipe or an unknown shape", () => {
    const refused: [string, string][] = [
      [endpoint("192.168.1.83:8090"), "win32"],
      [endpoint("1975"), "win32"],
      [endpoint(1975), "win32"],
      [endpoint("\\\\other\\pipe\\name"), "win32"],
      [endpoint("\\\\.\\pipe\\..\\device"), "win32"],
      [endpoint("\\\\.\\pipe\\"), "win32"],
      [endpoint(PIPE, "tcp"), "win32"],
      [endpoint(PIPE, "pipe", 2), "win32"],
      [endpoint("localhost", "unix"), "darwin"],
      [endpoint("relative/p.sock", "unix"), "darwin"],
      [endpoint("/tmp/a\0b", "unix"), "darwin"],
      ["not json", "win32"],
      ["[]", "darwin"],
    ];
    for (const [text, platform] of refused) {
      assert.throws(() => endpointAddress(text, platform), isCode("channel_unknown"), text);
    }
  });

  it("is written beside the desktop application's index, on Windows and macOS only", () => {
    const folder = "C:\\Users\\a\\AppData\\Local\\com.assistantcabinetai.desktop";
    assert.deepEqual(
      desktopChannelPlaces("win32", {
        LOCALAPPDATA: "C:\\Users\\a\\AppData\\Local",
        APPDATA: "C:\\Users\\a\\AppData\\Roaming",
      }),
      { endpointFile: `${folder}\\endpoint.json`, secretFile: `${folder}\\plugin-secret` },
    );
    assert.equal(
      desktopChannelPlaces("darwin", { HOME: "/Users/a" })?.secretFile,
      "/Users/a/Library/Application Support/com.assistantcabinetai.desktop/plugin-secret",
    );
    assert.equal(desktopChannelPlaces("linux", { HOME: "/home/a" }), undefined);
  });

  it("is opened in one module alone, by its path and only after that check", () => {
    const users = listFiles("src", [".ts"]).filter((file) => readText(file).includes("node:net"));
    assert.deepEqual(users, ["src/channel.ts"]);
    const source = readText("src/channel.ts");
    assert.deepEqual(source.match(/\bnet\.(?!Socket\b)\w+\([^)]*\)/g), [
      "net.connect({ path: address })",
    ]);
    assert.match(source, /const address = endpointAddress\(endpointText, options\.platform\);/);
    assert.equal([...source.matchAll(/\bconst address = /g)].length, 2);
  });
});

describe("the channel's proof and lines (Lot P6b)", () => {
  it("gives the proof of the desktop's own test", () => {
    const secret = Buffer.from(Array.from({ length: 32 }, (_, index) => index)).toString("hex");
    assert.equal(
      channelProof(`${secret}\n`, "ab".repeat(32)),
      "583630234f7e60ecfa2a6ae2e98ee37876e3ff6344457723cb4b42fcf77f7fc0",
    );
    assert.throws(() => channelProof("not a secret", "ab".repeat(32)), isCode("channel_unknown"));
    assert.throws(() => channelProof(secret, "short"), isCode("channel_unknown"));
  });

  it("cuts lines wherever the pieces fall, inside a letter of several bytes included", () => {
    const reader = new LineReader();
    const first = `{"a":"${String.fromCharCode(0xe9)}"}`;
    const lines: string[] = [];
    for (const byte of Buffer.from(`${first}\n{"b":1}\nrest`, "utf8")) {
      lines.push(...reader.push(Buffer.from([byte])));
    }
    assert.deepEqual(lines, [first, '{"b":1}']);
  });

  it("refuses a line over the limit", () => {
    const reader = new LineReader(5);
    assert.deepEqual(reader.push(Buffer.from("12345\n")), ["12345"]);
    assert.throws(() => reader.push(Buffer.from("123456")), isCode("channel_unknown"));
  });
});

describe("opening the channel (Lot P6b)", () => {
  it("says hello as a coding extension, without an office version, and reads the answer", async () => {
    const app = await desktop();
    const channel = await connect(app);
    assert.deepEqual(channel.hello, {
      language: "fr-FR",
      capabilities: ["dictation", "table_compute"],
    });
    const hello = app.requests[0];
    assert.equal(hello?.verb, "hello");
    assert.deepEqual(Object.keys(hello?.payload ?? {}).sort(), [
      "client",
      "extension_version",
      "interface_language",
      "proof",
      "protocol",
    ]);
    assert.equal(hello?.payload["client"], "coding");
  });

  it("reads both files again at each connection: a new secret is taken at once", async () => {
    const first = await desktop();
    await connect(first);
    const second = await desktop();
    await fs.copyFile(second.places.endpointFile, first.places.endpointFile);
    await assert.rejects(connect(first), isCode("unauthorised"));
    await fs.copyFile(second.places.secretFile, first.places.secretFile);
    await connect(first);
  });

  it("says closed when there is no file, and when nobody is behind it any more", async () => {
    const app = await desktop();
    await app.close(true);
    await assert.rejects(connect(app), isCode("channel_closed"));
    await fs.rm(app.places.endpointFile);
    await assert.rejects(connect(app), isCode("channel_closed"));
    const nowhere = openChannel({
      places: undefined,
      platform: "linux",
      extensionVersion: "0",
      readText: () => Promise.reject(new Error("never read")),
    });
    await assert.rejects(nowhere, isCode("channel_no_application"));
  });

  it("says old for an application that does not know this client", async () => {
    const old = await desktop({ helloCode: "invalid_message" });
    await assert.rejects(connect(old), isCode("channel_old"));
    const newer = await desktop({ helloCode: "protocol_mismatch" });
    await assert.rejects(connect(newer), isCode("channel_unknown"));
  });

  it("says lost for a connection that ends halfway, and silent for one that says nothing", async () => {
    for (const closeAt of ["connect", "hello"] as const) {
      await assert.rejects(connect(await desktop({ closeAt })), isCode("channel_lost"), closeAt);
    }
    const mute = await desktop({ mute: true });
    await assert.rejects(connect(mute, 100), isCode("channel_silent"));
  });

  it("gives the requests in flight the end of the connection", async () => {
    const app = await desktop({ silentAfterStart: true });
    const channel = await connect(app);
    const { reply } = channel.request("speech.start", { purpose: "dictation" });
    const ended = assert.rejects(reply, isCode("channel_lost"));
    channel.close();
    await ended;
    await assert.rejects(channel.request("status", {}).reply, isCode("channel_lost"));
  });
});

describe("the channel's codes (Lot P6b)", () => {
  const CONTRACT = path.resolve(
    ROOT,
    "..",
    "AssistantCabinetDesktop",
    "apps",
    "libreoffice",
    "contracts",
    "protocol-1.schema.json",
  );

  it("each have a sentence of their own, never the general one", () => {
    const general = describeDictation("internal_error");
    for (const code of [
      ...CHANNEL_REASONS,
      "not_offered",
      "not_supported",
      "window",
      "busy",
      "speech_busy",
      "speech_unavailable",
      "speech_no_microphone",
      "speech_not_heard",
      "language_not_supported",
      "licence_required",
      "rate_limited",
    ]) {
      const sentence = describeDictation(code);
      assert.notEqual(sentence, general, code);
      assert.match(sentence, /\.$/, code);
      assert.doesNotMatch(sentence, /[a-z]_[a-z]/, code);
    }
    // An unknown code, and the name of a property that every object has.
    assert.equal(describeDictation("something_new"), general);
    assert.equal(describeDictation("constructor"), general);
  });

  it("name the switch with the desktop's own words, and each system's microphone setting", () => {
    assert.match(
      describeDictation("channel_closed"),
      /"Settings" > "Extensions" > "Extension channel \(LibreOffice and VS Code\)"/,
    );
    for (const code of ["speech_no_microphone", "speech_not_heard", "speech_unavailable"]) {
      assert.match(describeDictation(code, "windows"), /Windows settings/, code);
      assert.match(describeDictation(code, "macos"), /macOS settings/, code);
    }
    assert.match(describeDictation("licence_required"), /Workstation licence/);
  });

  it("are codes the desktop's contract still names, when its repository is here", (context) => {
    if (!existsSync(CONTRACT)) {
      context.skip("the desktop repository is not next to this one");
      return;
    }
    const contract = readFileSync(CONTRACT, "utf8");
    const own: readonly string[] = [...CHANNEL_REASONS, "not_offered"];
    const words = [...LOG_DICTATION_ENDS].filter((code) => !own.includes(code));
    for (const word of [...words, "coding", "dictation", "speech.start", "speech.stop"]) {
      assert.ok(contract.includes(`"${word}"`), word);
    }
  });
});
