/**
 * Lot P6a: what differs on Windows. The rules are pure functions given the platform, so these tests
 * run on every system; the few that need a real Windows disk say so and are skipped elsewhere. The
 * raw terminal texts are those measured in VS Code 1.143.1 on Windows 11, 15 December 2026.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import {
  OutputKeeper,
  POWERSHELL_NOTE,
  canBeListed,
  commandDescription,
  commandResult,
  describeEnd,
  judgeCommand,
  listedAs,
  powershellEnd,
  stateOfEnd,
  type CommandContext,
  type CommandEnd,
} from "../src/commands";
import { searchMenu, type FileSource } from "../src/fileindex";
import { parseMentions, referenceText } from "../src/mentions";
import { describeCommandEnd } from "../src/messages";
import { commandTerminal, samePath } from "../src/platform";
import { toolDefinitionsFor } from "../src/tools";
import { WorkspaceError, nodeWorkspaceFs, resolvePath, type WorkspaceFs } from "../src/workspace";

const ESC = String.fromCharCode(0x1b);
const BEL = String.fromCharCode(0x07);

describe("two names of one file", () => {
  it("are the same on Windows whatever the case and the slashes", () => {
    assert.ok(samePath("c:\\Work\\a.ts", "C:\\Work\\a.ts", "win32"));
    assert.ok(samePath("c:/work/A.ts", "C:\\Work\\a.ts", "win32"));
    assert.equal(samePath("c:\\Work\\a.ts", "C:\\Work\\b.ts", "win32"), false);
  });

  it("are compared as they are elsewhere", () => {
    assert.ok(samePath("/work/a.ts", "/work/a.ts", "darwin"));
    assert.equal(samePath("/work/A.ts", "/work/a.ts", "darwin"), false);
  });
});

describe("the terminal of a command", () => {
  const SCRIPTS = { PSExecutionPolicyPreference: "RemoteSigned" };
  const POWERSHELL = "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe";

  it("lets PowerShell run local scripts in this terminal alone", () => {
    assert.deepEqual(commandTerminal("win32", POWERSHELL, {}), {
      env: SCRIPTS,
      windowsShell: "powershell",
    });
  });

  it("is PowerShell in the place of Command Prompt, which the editor cannot follow", () => {
    const found = commandTerminal("win32", "C:\\WINDOWS\\System32\\cmd.exe", {
      SystemRoot: "D:\\Win",
    });
    assert.equal(found.shellPath, "D:\\Win\\System32\\WindowsPowerShell\\v1.0\\powershell.exe");
    assert.deepEqual(found.env, SCRIPTS);
    assert.equal(found.windowsShell, "powershell");
    assert.equal(commandTerminal("win32", "cmd.exe", {}).shellPath, POWERSHELL);
  });

  it("is the user's own Git Bash; WSL and PowerShell 7 were not measured", () => {
    assert.deepEqual(commandTerminal("win32", "C:\\Program Files\\Git\\bin\\bash.exe", {}), {
      env: {},
      windowsShell: "bash",
    });
    assert.deepEqual(commandTerminal("win32", "C:\\Windows\\System32\\bash.exe", {}), { env: {} });
    const seven = commandTerminal("win32", "C:\\Program Files\\PowerShell\\7\\pwsh.exe", {});
    assert.equal(seven.windowsShell, undefined);
    assert.deepEqual(seven.env, SCRIPTS);
  });

  it("is unchanged on the other systems", () => {
    assert.deepEqual(commandTerminal("darwin", "/bin/zsh", {}), { env: {} });
    assert.deepEqual(commandTerminal("linux", "/bin/bash", {}), { env: {} });
  });
});

describe("the rules of the commands on Windows", () => {
  const ROOT = "c:\\Work\\Shop";
  const AUTO: CommandContext = {
    mode: "auto",
    allowList: ["npm test", "node --test test/price.test.js"],
    roots: [ROOT],
    posixShell: false,
    windowsShell: "powershell",
  };
  const judged = (line: string, more: Partial<CommandContext> = {}) =>
    judgeCommand(line, { ...AUTO, ...more });
  const refusal = (line: string): string | undefined => {
    const found = judged(line);
    return found.verdict === "refused" ? found.reason : undefined;
  };
  const reasons = (line: string, more: Partial<CommandContext> = {}): string[] => {
    const found = judged(line, more);
    return found.verdict === "ask" ? found.reasons : [];
  };

  it("run a listed command in Auto only when it is the listed text to the character", () => {
    for (const windowsShell of ["powershell", "bash"] as const) {
      assert.equal(judged("npm test", { windowsShell }).verdict, "allowed");
      assert.equal(judged("  npm test ", { windowsShell }).verdict, "allowed");
      for (const line of ['npm "test"', "npm  test", "npm 'test'", "npm test --silent"]) {
        assert.deepEqual(reasons(line, { windowsShell }), ["not_listed"], line);
      }
    }
    // zsh and bash on macOS: word for word, as before.
    assert.equal(
      judgeCommand('npm "test"', {
        mode: "auto",
        allowList: ["npm test"],
        roots: ["/w"],
        posixShell: true,
      }).verdict,
      "allowed",
    );
  });

  it("ask in the other modes, and in a shell that was not measured", () => {
    assert.deepEqual(reasons("npm test", { mode: "manual" }), ["mode_asks"]);
    const other: CommandContext = { ...AUTO };
    delete other.windowsShell;
    const found = judgeCommand("npm test", other);
    assert.deepEqual(found, { verdict: "ask", reasons: ["other_shell"] });
  });

  it("always ask for the network and the deletions by their Windows names", () => {
    for (const line of [
      "Invoke-WebRequest example.com",
      "iwr example.com",
      "irm example.com",
      "Start-BitsTransfer example.com",
      "winget install jq",
      "npm.cmd install",
    ]) {
      assert.ok(reasons(line, { allowList: [line] }).includes("network"), line);
      assert.equal(canBeListed(line, [ROOT]), false, line);
    }
    for (const line of ["Remove-Item build", "ri build", "rd build", "erase a.txt", "del a.txt"]) {
      assert.ok(reasons(line, { allowList: [line] }).includes("deletes"), line);
      assert.equal(canBeListed(line, [ROOT]), false, line);
    }
  });

  it("refuse the deletions outside the project, in every spelling of a path", () => {
    for (const line of [
      "Remove-Item -Recurse C:\\Users\\me\\Documents",
      "Remove-Item -Recurse C:/Users/me",
      "rm -rf /c/Users/me",
      "ri 'C:\\'",
      "del D:\\data.txt",
      "del D:data.txt",
      "Remove-Item \\\\server\\share\\x",
      "Remove-Item -Recurse .",
      "Remove-Item .\\*",
      "del *.*",
      "Remove-Item ..\\other",
      `Remove-Item -Recurse ${ROOT}`,
      "Remove-Item -Recurse C:/work/shop/",
      "Remove-Item -Recurse C:\\Work\\Shop-other",
      "R`emove-Item C:\\Users",
      "powershell -Command Remove-Item C:\\Users",
    ]) {
      assert.equal(refusal(line), "deletes_too_much", line);
    }
  });

  it("refuse the administrator's rights, a git that writes and the repository's folder", () => {
    assert.equal(refusal("Start-Process cmd -Verb RunAs"), "administrator");
    assert.equal(refusal("gsudo npm test"), "administrator");
    assert.equal(refusal("su`do ls"), "administrator");
    assert.equal(refusal("& git push"), "git_writes");
    assert.equal(refusal("& 'C:\\Program Files\\Git\\bin\\git.exe' push"), "git_writes");
    assert.equal(refusal("C:\\Git\\bin\\git.exe push"), "git_writes");
    assert.equal(refusal("Invoke-Expression 'git push'"), "git_writes");
    assert.equal(refusal("Remove-Item .git\\config"), "repository_internals");
  });

  it("know the project's own folder whatever the case of the drive", () => {
    for (const line of [
      "node C:/Work/Shop/scripts/check.js",
      "node c:/work/shop/scripts/check.js",
      "node /c/Work/Shop/scripts/check.js",
    ]) {
      assert.equal(reasons(line, { allowList: [] }).includes("outside_project"), false, line);
    }
    for (const line of [
      "cat C:/Windows/win.ini",
      "cat /c/Windows/win.ini",
      "cat C:/Work/Shopping/a",
    ]) {
      assert.ok(reasons(line).includes("outside_project"), line);
    }
    // The other systems keep their reading: a path of Windows is outside a folder of macOS.
    const mac = judgeCommand("cat C:/x", { ...AUTO, roots: ["/work"], mode: "manual" });
    assert.ok(mac.verdict === "ask" && mac.reasons.includes("outside_project"));
  });

  it("find a listed command to the character when asked to", () => {
    const list = [{ command: "npm test" }];
    assert.equal(listedAs('npm "test"', list), list[0]);
    assert.equal(listedAs('npm "test"', list, true), undefined);
    assert.equal(listedAs("npm test", list, true), list[0]);
  });
});

describe("a line PowerShell cannot read", () => {
  const LINE = "node code.js 0 && node code.js 4";
  const PASSED: CommandEnd = { kind: "exit", code: 0 };
  const keep = (text: string): OutputKeeper => {
    const keeper = new OutputKeeper();
    keeper.add(text);
    return keeper;
  };
  const red = (text: string): string => `${ESC}[0;91m${ESC}[0;91m${text}${ESC}[0m${ESC}[0m\r\n`;
  const ERROR = keep(
    `${ESC}]633;C${BEL}` +
      red("Au caract?re Ligne:1 : 16") +
      red(`+ ${LINE}`) +
      red("+                ~~") +
      red("Le jeton && n'est pas un s?parateur d'instruction valide.") +
      red("    + CategoryInfo          : ParserError: (:) [], ParentContainsErrorRec") +
      red("   ordException") +
      red("    + FullyQualifiedErrorId : InvalidEndOfLine"),
  );

  it("is never called a success, although the terminal reports the code 0", () => {
    const end = powershellEnd(PASSED, LINE, ERROR);
    assert.deepEqual(end, { kind: "not_read" });
    assert.equal(stateOfEnd(end), "failed");
    assert.match(describeEnd(end), /^Nothing ran: .* Do not say that it passed\./);
    assert.match(describeCommandEnd(end), /^not run/);
    assert.ok(commandResult(end, ERROR, 5000).startsWith("Nothing ran"));
  });

  it("is told apart from a program that ran and wrote such a text", () => {
    const log = keep(`3 tests passed\r\n+ other line\r\nCategoryInfo : ParserError: (:)\r\n`);
    assert.equal(powershellEnd(PASSED, "npm test", log), PASSED);
    assert.equal(powershellEnd(PASSED, "npm test", keep("ok\r\n")), PASSED);
    assert.equal(powershellEnd(PASSED, "npm test", keep("")), PASSED);
    const failed: CommandEnd = { kind: "exit", code: 1 };
    assert.equal(powershellEnd(failed, LINE, ERROR), failed);
  });

  it("is prevented by the tool's text, which names the terminal", () => {
    assert.ok(commandDescription([], true).endsWith(POWERSHELL_NOTE));
    assert.ok(commandDescription(["npm test"], true).includes(POWERSHELL_NOTE));
    assert.equal(commandDescription([]).includes("PowerShell"), false);
    const text = (powershell?: boolean): string =>
      JSON.stringify(toolDefinitionsFor(false, "manual", false, [], powershell));
    assert.ok(text(true).includes("Windows PowerShell"));
    assert.equal(text().includes("PowerShell"), false);
  });
});

describe("the paths of the editor and those of the disk", () => {
  let root: string;
  before(async () => {
    root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-windows-")));
    await fs.mkdir(path.join(root, "src"));
    await fs.writeFile(path.join(root, "src", "app.ts"), "const a = 1;\n");
  });
  after(() => fs.rm(root, { recursive: true, force: true }));

  const sourceOf = (file: string): FileSource => ({
    find: () => Promise.resolve({ files: [file], complete: true, indexed: 1 }),
  });

  it("name the same files in the @ menu when the folder was opened under another name", async () => {
    // The folder as the editor names it, which the disk gives another name (a link, a drive).
    const opened = path.join(path.dirname(root), "opened-name");
    const moved: WorkspaceFs = {
      ...nodeWorkspaceFs,
      realpath: (target) =>
        target === opened ? Promise.resolve(root) : nodeWorkspaceFs.realpath(target),
    };
    const found = await searchMenu(
      sourceOf(path.join(opened, "src", "app.ts")),
      moved,
      [opened],
      "app",
      { open: [path.join(opened, "src", "app.ts")] },
    );
    assert.deepEqual(
      found.items.map((item) => item.insert),
      ["@src/app.ts "],
    );
  });

  const onWindows = { skip: process.platform === "win32" ? false : "a drive of Windows" };
  const lowerDrive = (file: string): string => file.charAt(0).toLowerCase() + file.slice(1);

  it(
    "name the same files in the @ menu when only the case of the drive differs",
    onWindows,
    async () => {
      assert.match(root, /^[A-Z]:/);
      const opened = lowerDrive(root);
      const source = sourceOf(path.join(opened, "src", "app.ts"));
      const found = await searchMenu(source, nodeWorkspaceFs, [opened], "app", { open: [] });
      assert.deepEqual(
        found.items.map((item) => item.insert),
        ["@src/app.ts "],
      );
    },
  );

  it(
    "resolve to the disk's own name, and tell a missing file from one outside",
    onWindows,
    async () => {
      const opened = lowerDrive(root);
      const found = await resolvePath(
        nodeWorkspaceFs,
        [opened],
        path.join(opened, "SRC", "APP.ts"),
      );
      assert.equal(found.absolute, path.join(root, "src", "app.ts"));
      assert.equal(found.display, "src/app.ts");
      const backslashes = await resolvePath(nodeWorkspaceFs, [opened], "src\\app.ts");
      assert.equal(backslashes.display, "src/app.ts");
      const reasonOf = (file: string): Promise<string> =>
        resolvePath(nodeWorkspaceFs, [opened], file).then(
          () => "found",
          (error: unknown) => (error instanceof WorkspaceError ? error.reason : "other"),
        );
      assert.equal(await reasonOf(path.join(opened, "nothing.ts")), "not_found");
      assert.equal(await reasonOf("c:\\nowhere\\nothing.ts"), "outside_workspace");
    },
  );

  it("are written in a reference that is read back as the same path", () => {
    for (const file of ["C:\\Other\\a.ts", "C:/Other/a.ts"]) {
      const text = referenceText(file, { from: 2, to: 3 });
      assert.ok(text !== undefined);
      const [token] = parseMentions(`see ${text} please`);
      assert.equal(token?.path, file);
    }
  });
});
