/**
 * Lot P4b (D-123): one test or more for each finding of `docs/SECURITY.md` fixed in this lot,
 * named by its number. The findings are reasoned from the code; these tests hold their fixes.
 */
import assert from "node:assert/strict";
import * as path from "node:path";
import { describe, it } from "node:test";
import {
  DISCOVERED_NETWORK_NOTE,
  PLAIN_HTTP_WARNING,
  PROGRAM_MANAGE,
  RISK_NOTES,
  STATUS_TOOLTIP,
  UI,
  formatReport,
  isPlainNetworkAddress,
  statusTooltip,
} from "../src/messages";
import { editRisk, pathRisk, type EditFacts } from "../src/modes";
import { CabinetError } from "../src/codes";
import { INHERITED_ENVIRONMENT, isLoaderVariable, programEnvironment } from "../src/programs";
import { MAX_EVENT_CHARS, SseParser } from "../src/sse";
import { copyCommand, parseRepositoryAddress } from "../src/repositories";
import { contentSecurityPolicy, newNonce } from "../src/page";
import { isPrivateSite } from "../src/pages";
import { settingsFileTrusted } from "../src/platform";
import { readSettingsFile } from "../src/discovery";
import {
  CompletionDesk,
  completionPlace,
  isSecretPath,
  type CompletionAsk,
  type CompletionLogRecord,
} from "../src/completion";
import { WorkspaceError, resolvePath, type WorkspaceFs } from "../src/workspace";

const onWindows = { skip: process.platform !== "win32" };

describe("F1: plain HTTP to a network address", () => {
  it("is told apart from this computer's own address and from HTTPS", () => {
    for (const url of [
      "http://192.168.1.20:1975",
      "http://tower.local:1975",
      "http://[fe80::1]:1975",
      "http://10.0.0.5",
    ]) {
      assert.equal(isPlainNetworkAddress(url), true, url);
    }
    for (const url of [
      "http://127.0.0.1:1975",
      "http://127.1.2.3:8080",
      "http://localhost:1975",
      "http://LOCALHOST:1975",
      "http://[::1]:1975",
      "https://192.168.1.20:1975",
      "https://tower.local",
      "not an address",
    ]) {
      assert.equal(isPlainNetworkAddress(url), false, url);
    }
  });

  it("is warned in Test Connection, whatever the report says", () => {
    const failed = formatReport(
      { healthy: false, failure: { call: "health", code: "unreachable" } },
      "http://192.168.1.20:1975",
    );
    assert.ok(failed.detail.includes(`Warning: ${PLAIN_HTTP_WARNING}`));
    const reached = formatReport(
      {
        healthy: true,
        models: {
          ideApi: 1,
          features: { agents: false, documentAnalysis: false, imageDescription: false },
          models: [],
        },
      },
      "http://192.168.1.20:1975",
    );
    assert.ok(reached.detail.includes(PLAIN_HTTP_WARNING));
    const local = formatReport(
      { healthy: false, failure: { call: "health", code: "unreachable" } },
      "http://127.0.0.1:1975",
    );
    assert.equal(local.detail.includes(PLAIN_HTTP_WARNING), false);
  });

  it("is warned in the status bar's tooltip and when the key is typed", () => {
    assert.equal(statusTooltip(undefined), STATUS_TOOLTIP);
    assert.equal(statusTooltip("http://127.0.0.1:1975"), STATUS_TOOLTIP);
    assert.equal(statusTooltip("https://tower.local:1975"), STATUS_TOOLTIP);
    assert.ok(statusTooltip("http://192.168.1.20:1975").includes(PLAIN_HTTP_WARNING));
    assert.ok(UI.keyPromptPlain.includes(PLAIN_HTTP_WARNING));
    assert.equal(UI.keyPrompt.includes("HTTP"), false);
    assert.match(PLAIN_HTTP_WARNING, /unencrypted/);
  });
});

/** A file system that records every path it is asked about, and knows one folder. */
function recordingFs(root: string): { fs: WorkspaceFs; touched: string[] } {
  const touched: string[] = [];
  const fs: WorkspaceFs = {
    realpath: (target) => {
      touched.push(target);
      return target === root || target.startsWith(root + path.sep)
        ? Promise.resolve(target)
        : Promise.reject(new Error("ENOENT"));
    },
    stat: () => Promise.reject(new Error("not used")),
    readFile: () => Promise.reject(new Error("not used")),
    readDir: () => Promise.reject(new Error("not used")),
  };
  return { fs, touched };
}

async function reasonOf(promise: Promise<unknown>): Promise<string> {
  return promise.then(
    () => "found",
    (error: unknown) => (error instanceof WorkspaceError ? error.reason : "other"),
  );
}

describe("F2: a path the model names is compared by name before the disk is touched", () => {
  const root = path.resolve("/work/project");

  it("refuses an absolute path outside the folders without asking the disk about it", async () => {
    const { fs, touched } = recordingFs(root);
    const outside = path.resolve("/elsewhere/secret.txt");
    assert.equal(await reasonOf(resolvePath(fs, [root], outside)), "outside_workspace");
    assert.equal(
      await reasonOf(resolvePath(fs, [root], "../elsewhere/x", true)),
      "outside_workspace",
    );
    assert.deepEqual(touched, [root, root]);
  });

  it("still resolves a path inside, and tells a missing one from one outside", async () => {
    const { fs } = recordingFs(root);
    const found = await resolvePath(fs, [root], "src/a.ts");
    assert.equal(found.display, "src/a.ts");
    assert.equal(await reasonOf(resolvePath(fs, [root], path.join(root, "src", "a.ts"))), "found");
  });

  it("refuses a device path at once", async () => {
    const { fs, touched } = recordingFs(root);
    for (const wanted of ["\\\\?\\C:\\secret.txt", "\\\\.\\pipe\\name", "//?/C:/x", "//./COM1"]) {
      assert.equal(await reasonOf(resolvePath(fs, [root], wanted)), "invalid_path", wanted);
    }
    assert.deepEqual(touched, [root, root, root, root]);
  });

  it("never opens a network path (\\\\host\\share) on Windows", onWindows, async () => {
    const local = "C:\\work\\project";
    const { fs, touched } = recordingFs(local);
    for (const wanted of ["\\\\attacker.example\\share\\x.txt", "//attacker.example/share/x.txt"]) {
      assert.equal(await reasonOf(resolvePath(fs, [local], wanted)), "outside_workspace", wanted);
      assert.equal(await reasonOf(resolvePath(fs, [local], wanted, true)), "outside_workspace");
    }
    assert.equal(
      touched.some((target) => target.toLowerCase().includes("attacker")),
      false,
    );
  });
});

function facts(display: string): EditFacts {
  return {
    display,
    kind: "create",
    before: "",
    after: "x",
    start: 0,
    end: 0,
    newText: "x",
    read: true,
  };
}

describe("F3: a file named .git", () => {
  it("is the repository's internals at any depth, file or folder", () => {
    for (const display of [".git", "sub/.git", "a/b/.GIT", ".git/config", "sub/.git/hooks/x"]) {
      assert.equal(pathRisk(display), "repository_internals", display);
      assert.equal(editRisk(facts(display)), "repository_internals", display);
    }
    assert.equal(pathRisk(".gitignore"), undefined);
    assert.equal(pathRisk("src/git.ts"), undefined);
  });
});

describe("F4: files that steer the agent or that another program runs later", () => {
  it("wait for the user as files that steer the agent", () => {
    for (const display of [
      ".agents/skills/deploy/SKILL.md",
      ".claude/skills/x/SKILL.md",
      ".claude/commands/review.md",
      ".claude/settings.json",
      "mcp.json",
      ".github/copilot-instructions.md",
      ".github/prompts/x.prompt.md",
    ]) {
      assert.equal(editRisk(facts(display)), "instructions_file", display);
    }
    assert.equal(pathRisk("src/mcp.json"), undefined);
    assert.equal(pathRisk("docs/agents/notes.md"), undefined);
  });

  it("wait for the user as files run later", () => {
    for (const display of [
      ".github/workflows/release.yml",
      ".husky/pre-commit",
      ".githooks/pre-push",
      ".envrc",
      "sub/.envrc",
      "project.code-workspace",
      ".devcontainer/devcontainer.json",
      ".devcontainer.json",
      ".gitlab-ci.yml",
    ]) {
      assert.equal(editRisk(facts(display)), "runs_later", display);
    }
    assert.equal(pathRisk(".github/ISSUE_TEMPLATE/bug.md"), undefined);
    assert.equal(pathRisk("src/workflows/a.ts"), undefined);
  });

  it("are said in plain words", () => {
    assert.match(RISK_NOTES.runs_later, /^Waiting for you: another program runs this file later/);
    assert.match(RISK_NOTES.instructions_file, /^Waiting for you: this file steers the agent/);
  });
});

describe("F5: completion while typing stays inside the workspace and away from secrets", () => {
  it("asks only in a workspace folder's file, or in a new untitled buffer", () => {
    assert.equal(completionPlace("file", "/work/project/src/a.ts", true), "rules");
    assert.equal(completionPlace("untitled", "Untitled-1", false), "on");
    assert.equal(completionPlace("file", "/home/me/notes.txt", false), "off");
    assert.equal(completionPlace("vscode-userdata", "/User/settings.json", false), "off");
    assert.equal(completionPlace("git", "/work/project/src/a.ts", true), "off");
  });

  it("never asks in a file whose path says it holds secrets, even inside the folder", () => {
    for (const file of [
      "/work/project/.ssh/config",
      "/work/project/.aws/config",
      "/work/project/.kube/config",
      "C:\\work\\project\\.docker\\config.json",
      "/work/project/infra/prod.tfvars",
      "/work/project/infra/prod.auto.tfvars.json",
      "/work/project/secrets.yaml",
      "/work/project/secret.json",
      "/work/project/.env.local",
      "/work/project/keys/server.pem",
    ]) {
      assert.equal(isSecretPath(file), true, file);
      assert.equal(completionPlace("file", file, true), "off", file);
    }
    for (const file of ["/work/project/src/config.ts", "/work/project/src/secretary.py"]) {
      assert.equal(isSecretPath(file), false, file);
    }
  });
});

describe("F14: completion after a licence refusal", () => {
  it("asks nothing more until the window reloads", async () => {
    const sent: unknown[] = [];
    const logs: CompletionLogRecord[] = [];
    const clock = { now: 1_000_000 };
    const desk = new CompletionDesk({
      request: (body) => {
        sent.push(body);
        return Promise.reject(new CabinetError("licence_required", { status: 402 }));
      },
      wait: () => Promise.resolve(),
      now: () => clock.now,
      log: (record) => logs.push(record),
    });
    const ask = (before: string): CompletionAsk => ({
      before,
      after: "",
      lineBefore: before,
      lineAfter: "",
      language: "python",
      explicit: true,
    });
    assert.equal(await desk.complete(ask("a = ")), undefined);
    for (let index = 0; index < 5; index += 1) {
      clock.now += 10 * 60_000;
      assert.equal(await desk.complete(ask(`b${index} = `)), undefined);
    }
    assert.equal(sent.length, 1, "one refusal, then nothing is sent");
    desk.flush();
    assert.equal(
      logs.reduce((sum, record) => sum + record.paused, 0),
      1,
    );
  });
});

describe("F6: a program of the list inherits only what it needs of the editor's environment", () => {
  it("gets the path and the home folders, never a token, then its own values", () => {
    const env = programEnvironment(
      {
        Path: "C:\\Windows",
        HOME: "/home/me",
        USERPROFILE: "C:\\Users\\me",
        GITHUB_TOKEN: "ghp_secret",
        AWS_SECRET_ACCESS_KEY: "aws-secret",
        OPENAI_API_KEY: "sk-secret",
        NODE_OPTIONS: "--require x.js",
        EMPTY: undefined,
      },
      { API_TOKEN: "typed-by-the-user", PATH: "/own/bin" },
    );
    assert.deepEqual(env, {
      Path: "C:\\Windows",
      HOME: "/home/me",
      USERPROFILE: "C:\\Users\\me",
      API_TOKEN: "typed-by-the-user",
      PATH: "/own/bin",
    });
    assert.ok(INHERITED_ENVIRONMENT.every((name) => name === name.toUpperCase()));
  });

  it("is what the spawner gives, read in the source", async () => {
    const source = await import("node:fs").then((fs) =>
      fs.promises.readFile(path.join(__dirname, "..", "..", "src", "mcp.ts"), "utf8"),
    );
    assert.match(source, /env: programEnvironment\(process\.env, launch\.env\)/);
    assert.equal(source.includes("...process.env"), false);
  });
});

describe("F7: a program a project proposes", () => {
  it("shows its values and warns of those that change how code is loaded", () => {
    const detail = PROGRAM_MANAGE.confirmProposalDetail("node server.js", {
      NODE_OPTIONS: "--require ./x.js",
      LOG_LEVEL: "info",
    });
    assert.match(detail, /NODE_OPTIONS=--require \.\/x\.js/);
    assert.match(detail, /LOG_LEVEL=info/);
    assert.match(detail, /Warning: NODE_OPTIONS changes how the program loads its code/);
    const plain = PROGRAM_MANAGE.confirmProposalDetail("node server.js", { LOG_LEVEL: "info" });
    assert.equal(plain.includes("Warning"), false);
    assert.equal(PROGRAM_MANAGE.confirmProposalDetail("node s.js", {}).includes("values"), false);
  });

  it("names the loader variables of the usual languages", () => {
    for (const name of [
      "NODE_OPTIONS",
      "LD_PRELOAD",
      "DYLD_INSERT_LIBRARIES",
      "PYTHONPATH",
      "PYTHONSTARTUP",
      "RUBYOPT",
      "PERL5OPT",
      "JAVA_TOOL_OPTIONS",
      "BASH_ENV",
      "PATH",
      "node_options",
    ]) {
      assert.equal(isLoaderVariable(name), true, name);
    }
    for (const name of ["LOG_LEVEL", "API_TOKEN", "NODE_ENV", "PATHS"]) {
      assert.equal(isLoaderVariable(name), false, name);
    }
  });

  it("the user's own values keep showing their names only", () => {
    const detail = PROGRAM_MANAGE.confirmDetail("node server.js", ["API_TOKEN"]);
    assert.match(detail, /With the values of: API_TOKEN/);
  });
});

describe("F9: the answer stream's buffer is bounded", () => {
  const MIB = 1024 * 1024;

  it("ends an endless line as a damaged stream, and reads nothing after", () => {
    const parser = new SseParser();
    const piece = "x".repeat(MIB);
    let events: ReturnType<SseParser["push"]> = [];
    let pushes = 0;
    while (events.length === 0 && pushes < 40) {
      events = parser.push(pushes === 0 ? `data: ${piece}` : piece);
      pushes += 1;
    }
    assert.deepEqual(events, [{ kind: "error", code: "invalid_stream" }]);
    assert.equal(pushes, Math.ceil(MAX_EVENT_CHARS / MIB), "stopped at the first piece past it");
    assert.equal(parser.done, true);
    assert.deepEqual(parser.push('data: {"a":1}\n\n'), []);
  });

  it("ends an event of endless data lines the same way", () => {
    const parser = new SseParser();
    const line = `data: ${"y".repeat(MIB)}\n`;
    let events: ReturnType<SseParser["push"]> = [];
    for (let index = 0; index < 40 && events.length === 0; index += 1) {
      events = parser.push(line);
    }
    assert.deepEqual(events, [{ kind: "error", code: "invalid_stream" }]);
  });

  it("still reads a large event below the bound, sent in small pieces", () => {
    const parser = new SseParser();
    const text = "z".repeat(2 * MIB);
    const whole = `data: ${JSON.stringify({ text })}\n\ndata: [DONE]\n\n`;
    const events: ReturnType<SseParser["push"]> = [];
    for (let start = 0; start < whole.length; start += 4096) {
      events.push(...parser.push(whole.slice(start, start + 4096)));
    }
    assert.deepEqual(events, [{ kind: "data", value: { text } }, { kind: "done" }]);
  });
});

describe("F10: a repository copy sets aside the user's global git settings", () => {
  it("runs no hook, speaks HTTPS only, follows no later redirect and starts no monitor", () => {
    const address = parseRepositoryAddress("https://github.com/Owner/Repo");
    assert.ok(address !== undefined);
    const line = copyCommand(address);
    for (const setting of [
      "-c core.hooksPath=/dev/null ",
      "-c core.fsmonitor=false ",
      "-c protocol.allow=never ",
      "-c protocol.https.allow=always ",
      "-c http.followRedirects=initial ",
    ]) {
      assert.ok(line.includes(setting), setting);
    }
    assert.ok(line.indexOf("-c protocol.allow=never") < line.indexOf(" clone "));
    assert.match(line, /^[A-Za-z0-9 ._:/=-]+$/, "still nothing a shell reads");
  });
});

describe("F11: the panel's page policy closes what does not fall back to default-src", () => {
  it("allows no base address and no form target", () => {
    const policy = contentSecurityPolicy("vscode-webview://abc", newNonce());
    assert.match(policy, /(^|; )base-uri 'none'(;|$)/);
    assert.match(policy, /(^|; )form-action 'none'(;|$)/);
    assert.match(policy, /^default-src 'none'; /);
  });

  it("is set with forms and command links off, in the source of the view", async () => {
    const source = await import("node:fs").then((fs) =>
      fs.promises.readFile(path.join(__dirname, "..", "..", "src", "panel.ts"), "utf8"),
    );
    assert.match(source, /enableForms: false,/);
    assert.match(source, /enableCommandUris: false,/);
    assert.equal(
      /enableCommandUris: true|enableForms: true|retainContextWhenHidden/.test(source),
      false,
    );
  });
});

describe("F12: a web page's site in figures or of a private network", () => {
  it("is told apart from a public site", () => {
    for (const site of [
      "192.168.1.10",
      "10.0.0.1",
      "127.0.0.1",
      "[::1]",
      "[fd00::5]",
      "localhost",
      "intranet",
      "nas.local",
      "build.internal",
      "router.lan",
      "box.home.arpa",
      "app.localhost",
    ]) {
      assert.equal(isPrivateSite(site), true, site);
    }
    for (const site of [
      "docs.python.org",
      "github.com",
      "learn.microsoft.com",
      "localhost.example.com",
    ]) {
      assert.equal(isPrivateSite(site), false, site);
    }
  });

  it("is never allowed again from a saved conversation, read in the session's source", async () => {
    const source = await import("node:fs").then((fs) =>
      fs.promises.readFile(path.join(__dirname, "..", "..", "src", "session.ts"), "utf8"),
    );
    assert.match(
      source,
      /for \(const site of allowedSites\(calls\)\) \{\s+if \(!isPrivateSite\(site\)\) \{\s+allowed\.add\(site\);/,
    );
  });
});

describe("F13: the server's settings file decides the host", () => {
  it("only when no other account can change it, on macOS and Linux", () => {
    assert.equal(settingsFileTrusted("darwin", 0o100644), true);
    assert.equal(settingsFileTrusted("linux", 0o100664), true, "a group of the user's own");
    assert.equal(settingsFileTrusted("darwin", 0o100666), false);
    assert.equal(settingsFileTrusted("linux", 0o100646), false);
    assert.equal(settingsFileTrusted("win32", 0o100666), true, "Windows' rights are not read");
  });

  it(
    "is read as missing when every account can write it",
    { skip: process.platform === "win32" },
    async () => {
      const fs = await import("node:fs");
      const os = await import("node:os");
      const folder = await fs.promises.mkdtemp(path.join(os.tmpdir(), "p4b-f13-"));
      try {
        const file = path.join(folder, "server.env");
        await fs.promises.writeFile(file, "PORT=1975\n");
        await fs.promises.chmod(file, 0o644);
        assert.equal(await readSettingsFile(file, process.platform), "PORT=1975\n");
        await fs.promises.chmod(file, 0o666);
        assert.equal(await readSettingsFile(file, process.platform), undefined);
      } finally {
        await fs.promises.rm(folder, { recursive: true, force: true });
      }
    },
  );

  it("reads an ordinary file, and a missing one as missing", async () => {
    const fs = await import("node:fs");
    const os = await import("node:os");
    const folder = await fs.promises.mkdtemp(path.join(os.tmpdir(), "p4b-f13-"));
    try {
      const file = path.join(folder, "server.env");
      await fs.promises.writeFile(file, "PORT=1975\n", { mode: 0o644 });
      assert.equal(await readSettingsFile(file, process.platform), "PORT=1975\n");
      assert.equal(
        await readSettingsFile(path.join(folder, "none.env"), process.platform),
        undefined,
      );
    } finally {
      await fs.promises.rm(folder, { recursive: true, force: true });
    }
  });

  it("names a network address it found in Test Connection", () => {
    const report = {
      healthy: false,
      failure: { call: "health" as const, code: "unreachable" as const },
    };
    const found = formatReport(report, "https://192.168.1.20:1975", "server", true);
    assert.ok(found.detail.includes(DISCOVERED_NETWORK_NOTE));
    const typed = formatReport(report, "https://192.168.1.20:1975", "server", false);
    assert.equal(typed.detail.includes(DISCOVERED_NETWORK_NOTE), false);
    const local = formatReport(report, "http://127.0.0.1:1975", "server", true);
    assert.equal(local.detail.includes(DISCOVERED_NETWORK_NOTE), false);
  });
});

describe("F8: the values typed for a program", () => {
  it("are said to be kept as plain text, on this computer only", () => {
    assert.match(PROGRAM_MANAGE.environmentPrompt, /kept as plain text/);
    assert.match(PROGRAM_MANAGE.environmentPrompt, /only your account can read/);
    assert.match(PROGRAM_MANAGE.environmentPrompt, /never sent to the server/);
  });
});
