import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import * as path from "node:path";
import { describe, it } from "node:test";
import { ROOT, listFiles, readJson, readText } from "./support/repo";

interface Manifest {
  name: string;
  displayName: string;
  publisher: string;
  version: string;
  main: string;
  engines: { vscode: string; node: string };
  categories: string[];
  extensionKind: string[];
  activationEvents: string[];
  capabilities: { untrustedWorkspaces: { supported: string; description: string } };
  contributes: {
    commands: { command: string; title: string; category: string }[];
    configuration: {
      properties: Record<string, { type: string; default: unknown; scope: string }>;
    };
    [other: string]: unknown;
  };
  dependencies?: unknown;
  devDependencies: Record<string, string>;
  scripts: Record<string, string>;
}

const manifest = readJson<Manifest>("package.json");

describe("manifest", () => {
  it("uses the identifiers of the table in AGENTS.md", () => {
    assert.equal(manifest.name, "assistant-cabinet-coder");
    assert.equal(manifest.displayName, "Assistant Cabinet Coder");
    assert.equal(manifest.publisher, "assistantcabinet");
    assert.equal(manifest.version, "0.49.0");
    assert.equal(manifest.main, "./out/src/extension.js");
    assert.deepEqual(manifest.categories, ["AI", "Chat"]);
  });

  it("keeps the engine of decision D-007 and the UI side", () => {
    assert.equal(manifest.engines.vscode, "^1.140.0");
    assert.deepEqual(manifest.extensionKind, ["ui"]);
  });

  it("declares exactly the nine commands, in the right category", () => {
    const ids = manifest.contributes.commands.map((command) => command.command).sort();
    assert.deepEqual(
      ids,
      [
        "assistantCabinetCoder.clearKey",
        "assistantCabinetCoder.manage",
        "assistantCabinetCoder.selectCaFile",
        "assistantCabinetCoder.setKey",
        "assistantCabinetCoder.showOutput",
        "assistantCabinetCoder.testConnection",
        // Lot P2g (the owner's go of 6 December 2026: the list lengthened, never weakened).
        "assistantCabinetCoder.insertReference",
        "assistantCabinetCoder.addToChat",
        // Lot P4c (the owner's go of 8 December 2026: the list lengthened, never weakened).
        "assistantCabinetCoder.fixWith",
        // Lot P4d (the owner's go of 8 December 2026: the list lengthened, never weakened).
        "assistantCabinetCoder.focusInput",
        "assistantCabinetCoder.newConversation",
        // Lot P5c (the owner's go of 14 December 2026: the list lengthened, never weakened).
        "assistantCabinetCoder.acceptEdit",
        "assistantCabinetCoder.rejectEdit",
        "assistantCabinetCoder.acceptChange",
        "assistantCabinetCoder.rejectChange",
        "assistantCabinetCoder.reviewChanges",
        // Lot P6b (the owner's go of 16 December 2026: the list lengthened, never weakened).
        "assistantCabinetCoder.dictate",
        // Lot P8f (the owner's go of 20 December 2026: the list lengthened, never weakened).
        "assistantCabinetCoder.planComment",
        "assistantCabinetCoder.planCommentDelete",
        // Lot P8h (D-101, the night's named inventories: the list lengthened, never weakened).
        "assistantCabinetCoder.editSelection",
        "assistantCabinetCoder.stopEdit",
        // Lot P8i (D-101, the night's named inventories: the list lengthened, never weakened).
        "assistantCabinetCoder.exportConversation",
        // Lot P8j (D-101, the night's named inventories: the list lengthened, never weakened).
        "assistantCabinetCoder.goToLastAnswer",
        // Lot P7i (the owner's go of 21 December 2026: the list lengthened, never weakened).
        "assistantCabinetCoder.toggleCompletion",
      ].sort(),
    );
    for (const command of manifest.contributes.commands) {
      assert.equal(command.category, "Assistant Cabinet Coder");
      assert.ok(command.title.length > 0);
    }
  });

  it("declares exactly the nine settings, every one machine-scoped", () => {
    const properties = manifest.contributes.configuration.properties;
    assert.deepEqual(Object.keys(properties).sort(), [
      // Lot P2g (the owner's go of 6 December 2026: the list lengthened, never weakened).
      "assistantCabinetCoder.attachOpenFile",
      "assistantCabinetCoder.attachSelection",
      "assistantCabinetCoder.autoDiscover",
      "assistantCabinetCoder.caFile",
      // Lot P7i (the owner's go of 21 December 2026: the list lengthened, never weakened).
      "assistantCabinetCoder.completion",
      "assistantCabinetCoder.completionLanguages",
      // Lot P4d (the owner's go of 8 December 2026: the list lengthened, never weakened).
      "assistantCabinetCoder.enableNewConversationShortcut",
      "assistantCabinetCoder.escapeStops",
      "assistantCabinetCoder.initialMode",
      "assistantCabinetCoder.progressDisplay",
      "assistantCabinetCoder.requestTimeoutSeconds",
      "assistantCabinetCoder.serverUrl",
      // Lot P4c (the owner's go of 8 December 2026: the list lengthened, never weakened).
      "assistantCabinetCoder.showFixActions",
    ]);
    for (const [key, setting] of Object.entries(properties)) {
      assert.equal(setting.scope, "machine", key);
    }
    assert.equal(properties["assistantCabinetCoder.serverUrl"]?.default, "");
    assert.equal(properties["assistantCabinetCoder.caFile"]?.default, "");
    assert.equal(properties["assistantCabinetCoder.autoDiscover"]?.default, true);
    assert.equal(properties["assistantCabinetCoder.requestTimeoutSeconds"]?.default, 900);
    assert.equal(properties["assistantCabinetCoder.initialMode"]?.default, "");
    assert.equal(properties["assistantCabinetCoder.progressDisplay"]?.default, "full");
    assert.equal(properties["assistantCabinetCoder.attachOpenFile"]?.default, true);
    assert.equal(properties["assistantCabinetCoder.attachSelection"]?.default, true);
    // Lot P4d: the reference's defaults (Escape stops; the new conversation's key is opt-in).
    assert.equal(properties["assistantCabinetCoder.escapeStops"]?.default, true);
    assert.equal(properties["assistantCabinetCoder.enableNewConversationShortcut"]?.default, false);
    // Lot P7i (the owner's choice of 21 December 2026): completion while typing is off by default.
    assert.equal(properties["assistantCabinetCoder.completion"]?.default, false);
    assert.deepEqual(properties["assistantCabinetCoder.completionLanguages"]?.default, []);
  });

  it("never activates on everything, and has no tool or agent contribution yet", () => {
    assert.ok(manifest.activationEvents.length > 0);
    for (const event of manifest.activationEvents) {
      assert.notEqual(event, "*");
      assert.ok(!event.startsWith("onStartupFinished") || event === "onStartupFinished");
    }
    assert.equal("languageModelTools" in manifest.contributes, false);
    assert.equal("chatAgents" in manifest.contributes, false);
  });

  it("supports restricted workspaces in a limited way, with a reason", () => {
    assert.equal(manifest.capabilities.untrustedWorkspaces.supported, "limited");
    assert.ok(manifest.capabilities.untrustedWorkspaces.description.length > 20);
  });

  it("has no runtime dependency and pins every development dependency exactly", () => {
    assert.equal(manifest.dependencies, undefined);
    for (const [name, version] of Object.entries(manifest.devDependencies)) {
      assert.match(version, /^\d+\.\d+\.\d+$/, name);
    }
    assert.match(readText(".npmrc"), /^ignore-scripts=true$/m);
  });
});

// Lot P1: the checks of the deleted `test/provider-guards.test.ts` that outlive the provider.
describe("manifest after the editor-chat provider was removed (D-031)", () => {
  it("names the package file of its version in the README", () => {
    assert.ok(readText("README.md").includes(`assistant-cabinet-coder-${manifest.version}.vsix`));
  });

  it("adds no explicit activation event besides the start-up one", () => {
    assert.deepEqual(manifest.activationEvents, ["onStartupFinished"]);
  });

  it("contributes no model provider, and no source registers one", () => {
    assert.equal("languageModelChatProviders" in manifest.contributes, false);
    for (const file of listFiles("src", [".ts"])) {
      assert.equal(/registerLanguageModelChatProvider|\blm\.register/.test(readText(file)), false);
    }
    for (const module of ["provider", "convert", "tokens"]) {
      assert.equal(existsSync(path.join(ROOT, "src", `${module}.ts`)), false, module);
    }
  });

  it("cleans the build output before compiling, so a removed module never reaches the package", () => {
    assert.match(manifest.scripts["build"] ?? "", /rmSync\('out'.*&& tsc -p tsconfig\.json$/);
  });
});

describe("the removed probe", () => {
  // Spelled in two pieces so that this file does not contain the word it looks for.
  const WORD = new RegExp("sp" + "ike");

  it("is gone, with its scripts, outside the frozen records", () => {
    assert.equal(existsSync(path.join(ROOT, "sp" + "ike")), false);
    assert.deepEqual(
      Object.keys(manifest.scripts).filter(
        (name) => WORD.test(name) || WORD.test(manifest.scripts[name] ?? ""),
      ),
      [],
    );
    const checked = [
      ...listFiles("src", [".ts"]),
      ...listFiles("test", [".ts", ".json", ".md"]),
      "README.md",
      "AGENTS.md",
      "package.json",
      "eslint.config.mjs",
      ".prettierignore",
      "docs/ARCHITECTURE.md",
      "docs/HUMAN-TESTS-PROTOCOL.md",
      "docs/human-tests/X1b-chat.md",
    ];
    const offenders = checked.filter(
      (file) => existsSync(path.join(ROOT, file)) && WORD.test(readText(file)),
    );
    assert.deepEqual(offenders, []);
  });
});
