/**
 * Lot P6d (D-079, D-080): nothing limited in silence. Where the Personal edition of the server is
 * found and when it is not, the sentences its user reads (each command typed on the edition's own
 * files, package 0.1.47, 15 December 2026), and the line of the edits the user refused.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FAILURE_REASONS, LICENCE_REASONS, MACHINE_CODES } from "../src/codes";
import type { AssistantTurn, Conversation, ToolStep } from "../src/conversation";
import { discoverServer, type DiscoveryInput, type Target } from "../src/discovery";
import { parseConversation, serializeConversation } from "../src/history";
import {
  CODE_MESSAGES,
  COMMAND_PANEL,
  TOOL_NOTES,
  UI,
  describeCode,
  describeFailure,
  describeLicence,
  describeNoModels,
  describeOverflow,
  describeRefusedEdits,
  describeRuntimeDown,
  formatReport,
} from "../src/messages";
import { personalServerPlaces } from "../src/platform";
import { viewTurn } from "../src/session";

const LOCAL = "C:\\Users\\ana\\AppData\\Local";
const PERSONAL_ENV = `${LOCAL}\\AssistantCabinetServerPersonal\\config\\server.env`;
const MARKER = `${LOCAL}\\Programs\\AssistantCabinetServerPersonal\\edition-personal`;
const SERVER_ENV = "C:\\ProgramData\\AssistantCabinetServer\\config\\server.env";
const SERVER_PROGRAM = "C:\\Program Files\\AssistantCabinetServer\\bin\\cabinet.cmd";
/** What the edition's own first start wrote, but for its port. */
const PERSONAL_TEXT = "SERVER_PORT=1975\nAUTH_MODE=required\nSERVER_BIND_ADDRESS=127.0.0.1\n";

async function find(
  files: Record<string, string>,
  overrides: Partial<DiscoveryInput> = {},
): Promise<Target | string> {
  const outcome = await discoverServer({
    serverUrl: "",
    caFile: "",
    autoDiscover: true,
    platform: "win32",
    env: { LOCALAPPDATA: LOCAL },
    readText: (file) => Promise.resolve(files[file]),
    ...overrides,
  });
  return outcome.ok ? outcome.target : outcome.reason;
}

describe("the Personal edition of the server", () => {
  it("has its places in the user's own profile, on Windows only", () => {
    assert.deepEqual(personalServerPlaces("win32", { LOCALAPPDATA: LOCAL }), {
      envFile: PERSONAL_ENV,
      markerFile: MARKER,
      serverProgram: SERVER_PROGRAM,
    });
    assert.equal(
      personalServerPlaces("win32", { LOCALAPPDATA: LOCAL, ProgramFiles: "D:\\Apps" })
        ?.serverProgram,
      "D:\\Apps\\AssistantCabinetServer\\bin\\cabinet.cmd",
    );
    assert.equal(personalServerPlaces("win32", {}), undefined);
    assert.equal(personalServerPlaces("win32", { LOCALAPPDATA: "relative" }), undefined);
    assert.equal(personalServerPlaces("darwin", { LOCALAPPDATA: LOCAL }), undefined);
  });

  it("is found by itself, and named", async () => {
    assert.deepEqual(await find({ [MARKER]: "", [PERSONAL_ENV]: PERSONAL_TEXT }), {
      url: "http://127.0.0.1:1975",
      caFile: undefined,
      source: "installation",
      authRequired: true,
      edition: "personal",
    });
  });

  it("is not there without its marker: its settings stay after an uninstall", async () => {
    assert.equal(await find({ [PERSONAL_ENV]: PERSONAL_TEXT }), "no_installation");
    assert.equal(await find({ [MARKER]: "" }), "no_installation");
  });

  it("comes after an ordinary server that is installed, and before one that was removed", async () => {
    const both = {
      [MARKER]: "",
      [PERSONAL_ENV]: PERSONAL_TEXT,
      [SERVER_ENV]: "SERVER_PORT=8090\n",
    };
    const server = await find({ ...both, [SERVER_PROGRAM]: "@echo off" });
    assert.ok(typeof server === "object");
    assert.equal(server.url, "http://127.0.0.1:8090");
    assert.equal(server.edition, undefined);
    const left = await find(both);
    assert.ok(typeof left === "object");
    assert.equal(left.url, "http://127.0.0.1:1975");
    assert.equal(left.edition, "personal");
  });

  it("is known when its address is typed in the settings, and no other address is", async () => {
    const files = { [MARKER]: "", [PERSONAL_ENV]: PERSONAL_TEXT };
    for (const [serverUrl, edition] of [
      ["http://127.0.0.1:1975", "personal"],
      ["http://localhost:1975", "personal"],
      ["http://127.0.0.1:1976", undefined],
      ["http://192.168.75.1:1975", undefined],
    ] as const) {
      const target = await find(files, { serverUrl });
      assert.ok(typeof target === "object");
      assert.equal(target.url, serverUrl);
      assert.equal(target.edition, edition, serverUrl);
    }
  });
});

describe("the sentences of a Personal edition", () => {
  it("never send its user to an administrator for what that user can do", () => {
    // The certificate files do not exist there: the edition listens on its own computer only.
    const certificates = ["certificate_untrusted", "ca_file_unreadable", "ca_file_not_certificate"];
    const sentences = [
      ...MACHINE_CODES.filter((code) => !certificates.includes(code)).map((code) =>
        describeCode(code, "personal"),
      ),
      ...FAILURE_REASONS.map((reason) => describeFailure("provider_error", reason, "personal")),
      ...LICENCE_REASONS.map((reason) => describeLicence({ reason }, {}, "personal")),
      describeNoModels("personal"),
      describeRuntimeDown("personal"),
      UI.keyPlaceholderPersonal,
      ...[null, 65536].map((maxContextWindow) =>
        describeOverflow(
          { kind: "tokens", estimatedTokens: 40000, contextWindow: 32768 },
          { alias: "coder-mini", maxContextWindow },
          "personal",
        ),
      ),
    ];
    for (const sentence of sentences) {
      const others = sentence.replaceAll("without administrator rights", "");
      assert.doesNotMatch(others, /administrator|person who manages|sudo/i, sentence);
    }
  });

  it("give the commands that were tried, to the letter", () => {
    const off = describeCode("ide_surface_off", "personal");
    assert.ok(off.includes("type: cabinet config set IDE_ENABLED=on,"));
    assert.ok(off.includes("type: cabinet restart."));
    const key = describeCode("key_needed", "personal");
    assert.ok(key.includes("type: cabinet keys create --name vscode "));
    assert.ok(key.includes(UI.manageItems.setKey));
    assert.ok(describeNoModels("personal").includes("type: cabinet models install coder-mini "));
    assert.ok(describeRuntimeDown("personal").includes("type: cabinet restart."));
    for (const sentence of [off, key, describeNoModels("personal")]) {
      assert.ok(sentence.includes("yourself, without administrator rights"), sentence);
    }
  });

  it("leave those of every other server as they were", () => {
    for (const code of MACHINE_CODES) {
      assert.equal(describeCode(code), CODE_MESSAGES[code]);
      assert.equal(describeCode(code, "server"), CODE_MESSAGES[code]);
    }
    assert.match(
      describeOverflow({ kind: "tokens", estimatedTokens: 40000, contextWindow: 32768 }),
      /An administrator can raise .* \(with sudo on macOS\)\.$/,
    );
  });

  it("are those of the connection test, which says too that no model is there", () => {
    const failed = formatReport(
      { healthy: true, failure: { call: "models", code: "ide_surface_off" } },
      "http://127.0.0.1:1975",
      "personal",
    );
    assert.ok(failed.detail.includes(describeCode("ide_surface_off", "personal")));
    const empty = formatReport(
      {
        healthy: true,
        models: {
          ideApi: 1,
          features: { agents: true, documentAnalysis: false, imageDescription: false },
          models: [],
        },
      },
      "http://127.0.0.1:1975",
      "personal",
    );
    assert.ok(empty.detail.includes(describeNoModels("personal")));
  });
});

describe("commands that the computer blocks", () => {
  it("say what may block them, what still works and another way, and promise nothing of a reload", () => {
    const note = COMMAND_PANEL.noTerminalWindows;
    for (const part of ["may be blocked", "organisation", "Everything else works", "Git Bash"]) {
      assert.ok(note.includes(part), part);
    }
    assert.doesNotMatch(note, /shell integration|try again/);
  });
});

const call = (id: string, name: string, more: Partial<ToolStep>): ToolStep => ({
  id,
  name,
  arguments: JSON.stringify({ path: "src/a.ts", old_text: "a", new_text: "b" }),
  result: "done",
  ...more,
});

function answerWith(calls: ToolStep[], state: AssistantTurn["state"] = "complete"): AssistantTurn {
  return {
    role: "assistant",
    model: "cabinet-chat",
    text: "All the changes were applied.",
    state,
    at: 1,
    steps: [{ text: "", calls }],
  };
}

function lineOf(turn: AssistantTurn): string | undefined {
  const view = viewTurn(turn);
  assert.ok(view.role === "assistant");
  return view.refusedEdits;
}

describe("the edits the user refused", () => {
  const rejected = (id: string): ToolStep =>
    call(id, "propose_edit", { status: "rejected", note: TOOL_NOTES.rejected });
  const inPart = (id: string): ToolStep =>
    call(id, "propose_edit", {
      status: "accepted",
      note: TOOL_NOTES.reviewed(1, 2, 0),
      refused: 1,
    });
  const accepted = (id: string): ToolStep =>
    call(id, "propose_edit", { status: "accepted", note: TOOL_NOTES.accepted });

  it("are counted in plain words", () => {
    assert.equal(describeRefusedEdits(0, 0), undefined);
    assert.equal(describeRefusedEdits(1, 0), "1 edit rejected");
    assert.equal(describeRefusedEdits(2, 0), "2 edits rejected");
    assert.equal(describeRefusedEdits(1, 1), "1 edit rejected, 1 accepted in part");
    assert.equal(describeRefusedEdits(0, 1), "1 edit accepted in part");
    assert.equal(describeRefusedEdits(0, 3), "3 edits accepted in part");
  });

  it("are said from the steps, whatever the model wrote", () => {
    assert.equal(lineOf(answerWith([accepted("1"), rejected("2")])), "1 edit rejected");
    assert.equal(
      lineOf(answerWith([rejected("1"), rejected("2"), inPart("3")])),
      "2 edits rejected, 1 accepted in part",
    );
  });

  it("are not said when there is none, nor while the answer comes", () => {
    assert.equal(lineOf(answerWith([accepted("1")])), undefined);
    const failed = call("1", "propose_edit", { status: "failed" });
    const command = call("2", "run_command", { status: "rejected" });
    assert.equal(lineOf(answerWith([failed, command])), undefined, "the user refused no edit");
    assert.equal(lineOf(answerWith([rejected("1")], "pending")), undefined);
    const undone = { ...inPart("1"), note: TOOL_NOTES.undone };
    assert.equal(lineOf(answerWith([undone])), undefined, "nothing of it is left");
  });

  it("are still said once the conversation is read back, and a damaged count is dropped", () => {
    const conversation = {
      id: "mi9xk2ab-11111111",
      title: "one",
      createdAt: 1,
      updatedAt: 2,
      turns: [{ role: "user", text: "go", at: 1 }, answerWith([rejected("1"), inPart("2")])],
    } as unknown as Conversation;
    const saved = serializeConversation(conversation);
    const back = parseConversation(saved)?.turns[1];
    assert.ok(back?.role === "assistant");
    assert.equal(lineOf(back), "1 edit rejected, 1 accepted in part");
    const damaged = parseConversation(saved.replace(/"refused":\s*1/, '"refused": "x"'))?.turns[1];
    assert.ok(damaged?.role === "assistant");
    assert.equal(lineOf(damaged), "1 edit rejected");
  });
});
