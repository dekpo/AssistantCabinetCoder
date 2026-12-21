/**
 * Lot P8i (D-104): the colours of the code (`highlight`, pure and linear, hostile texts included),
 * the page's coloured blocks and the buttons of a code block, a diagram drawn by VS Code itself,
 * and the export of a conversation as Markdown (`export`), through the session.
 */
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as vm from "node:vm";
import { after, before, describe, it } from "node:test";
import type { Conversation } from "../src/conversation";
import { conversationMarkdown, exitCodeOf, exportDay, exportFileName } from "../src/export";
import {
  MAX_COLOURED_LINES,
  TOKEN_KINDS,
  colouredBlocks,
  highlight,
  languageOf,
  pieces,
} from "../src/highlight";
import type { CallRecord } from "../src/log";
import { CODE_PANEL, PANEL } from "../src/messages";
import {
  MAX_MESSAGE_CHARS,
  parseWebviewMessage,
  type HostMessage,
  type ViewState,
} from "../src/protocol";
import { renderBlocks, renderText } from "../src/render";
import {
  ChatSession,
  codeLanguagesOf,
  labels,
  viewTurn,
  type SessionHost,
  type SessionResolution,
} from "../src/session";
import { FileStore, newConversationId } from "../src/store";
import { closeAgents } from "../src/transport";
import { fakeWindow, type FakeElement, type FakeWindow } from "./support/fake-dom";
import { readText } from "./support/repo";
import { startStub, type Stub } from "./stub-gateway/stub";

/** The non-plain pieces of a text, as `kind:text`. */
function marked(text: string, fence: string): string[] {
  const spans = highlight(text, fence);
  assert.ok(spans !== undefined, fence);
  const all = pieces(text, spans);
  assert.equal(all.map(([, piece]) => piece).join(""), text, "the pieces cover the text");
  return all.filter(([kind]) => kind !== "plain").map(([kind, piece]) => `${kind}:${piece}`);
}

describe("the colours of the code, pure", () => {
  it("tells comments, texts, numbers, keywords and names apart in TypeScript", () => {
    assert.deepEqual(
      marked('// total\nconst sum = add(1, "two"); /* end */\nlet t = `a ${b}`;', "ts"),
      [
        "comment:// total",
        "keyword:const",
        "name:add",
        "number:1",
        'string:"two"',
        "comment:/* end */",
        "keyword:let",
        "string:`a ${b}`",
      ],
    );
  });

  it("reads Python's comments, triple quotes and keywords", () => {
    assert.deepEqual(marked('def f(x):\n    """Doc\n    more"""\n    return x # done', "python"), [
      "keyword:def",
      "name:f",
      'string:"""Doc\n    more"""',
      "keyword:return",
      "comment:# done",
    ]);
  });

  it("reads SQL's keywords whatever their case, and its comments", () => {
    assert.deepEqual(marked("SELECT name FROM users -- all\nwhere id = 'x'", "sql"), [
      "keyword:SELECT",
      "keyword:FROM",
      "comment:-- all",
      "keyword:where",
      "string:'x'",
    ]);
  });

  it("reads a shell's variables, and # as a comment only after a space", () => {
    assert.deepEqual(marked('echo "$HOME" a#b # note\nexport X=1', "bash"), [
      "keyword:echo",
      'string:"$HOME"',
      "comment:# note",
      "keyword:export",
      "number:1",
    ]);
    assert.deepEqual(marked("$files = Get-ChildItem\nif ($n -eq 2) { } # x", "powershell"), [
      "name:$files",
      "keyword:if",
      "name:$n",
      "keyword:-eq",
      "number:2",
      "comment:# x",
    ]);
  });

  it("reads the keys of JSON and YAML as names", () => {
    assert.deepEqual(marked('{"name": "x", "n": 2, "ok": true}', "json"), [
      'name:"name"',
      'string:"x"',
      'name:"n"',
      "number:2",
      'name:"ok"',
      "keyword:true",
    ]);
    assert.deepEqual(marked("name: app # the app\nitems:\n  - port: 80", "yaml"), [
      "name:name",
      "comment:# the app",
      "name:items",
      "name:port",
      "number:80",
    ]);
  });

  it("reads HTML's tags, attributes and comments, and CSS's rules", () => {
    assert.deepEqual(marked('<!-- top -->\n<a href="x">y</a>', "html"), [
      "comment:<!-- top -->",
      "keyword:a",
      "name:href",
      'string:"x"',
      "keyword:a",
    ]);
    assert.deepEqual(marked("@media screen { a { color: #fff; width: 50%; } }", "css"), [
      "keyword:@media",
      "name:color",
      "number:#fff",
      "name:width",
      "number:50%",
    ]);
  });

  it("tells Rust's characters from its lifetimes", () => {
    assert.deepEqual(marked("fn f(c: &'a str) -> char { let x = 'y'; }", "rust"), [
      "keyword:fn",
      "name:f",
      "keyword:let",
      "string:'y'",
    ]);
  });

  it("reads the other languages named, and leaves the rest plain", () => {
    for (const fence of ["java", "cs", "c#", "go", "php", "jsx", "tsx", "yml", "ps1", "sh"]) {
      assert.ok(languageOf(fence) !== undefined, fence);
    }
    assert.equal(highlight("x = 1", "haskell"), undefined);
    assert.equal(highlight("x = 1", ""), undefined);
    assert.equal(highlight("", "js"), undefined);
    assert.equal(TOKEN_KINDS[0], "plain");
  });

  it("leaves a block of more than 2 000 lines plain", () => {
    const lines = Array.from({ length: MAX_COLOURED_LINES }, () => "let x = 1;");
    assert.ok(highlight(lines.join("\n"), "js") !== undefined);
    assert.equal(highlight([...lines, "let y = 2;"].join("\n"), "js"), undefined);
  });

  it("costs time in proportion to a hostile text's length", () => {
    const hostile: [string, string][] = [
      ["js", `/*${"x".repeat(200_000)}`],
      ["js", '"'.repeat(100_000)],
      ["python", "'".repeat(100_000)],
      ["rust", "'a ".repeat(60_000)],
      ["html", "<".repeat(100_000)],
      ["html", `<a ${'b="'.repeat(30_000)}`],
      ["json", `"${" ".repeat(100_000)}`],
      ["sql", "-".repeat(100_000)],
      ["css", "#".repeat(100_000)],
    ];
    for (const [fence, text] of hostile) {
      const started = performance.now();
      const spans = highlight(text, fence);
      const ms = performance.now() - started;
      assert.ok(spans !== undefined, fence);
      assert.equal(
        pieces(text, spans)
          .map(([, piece]) => piece)
          .join("").length,
        text.length,
      );
      assert.ok(ms < 500, `${fence}: ${ms.toFixed(0)} ms`);
    }
  });
});

describe("the coloured blocks of an answer", () => {
  it("colour a closed block, never one still being written, and change nothing else", () => {
    const closed = colouredBlocks("Text.\n\n```js\nconst a = 1;\n```\n\nAfter.");
    const code = closed.find((block) => block.kind === "code");
    assert.ok(code?.kind === "code" && Array.isArray(code.spans));
    const plain = renderBlocks("Text.\n\n```js\nconst a = 1;\n```\n\nAfter.");
    assert.deepEqual(
      closed.map((block) => (block.kind === "code" ? { ...block, spans: undefined } : block)),
      plain.map((block) => (block.kind === "code" ? { ...block, spans: undefined } : block)),
    );
    const open = colouredBlocks("```js\nconst a = 1;\n```\n\n```js\nlet b");
    const codes = open.filter((block) => block.kind === "code");
    assert.ok(codes[0]?.kind === "code" && codes[0].spans !== undefined);
    assert.ok(codes[1]?.kind === "code" && codes[1].spans === undefined);
    assert.equal(renderText("```js\nx").open, true);
    assert.equal(renderText("```js\nx\n```").open, false);
  });
});

// --- The page --------------------------------------------------------------------------------------

const SCRIPT = readText("media/panel.js");

function start(): FakeWindow {
  const page = fakeWindow();
  vm.runInNewContext(SCRIPT, page.sandbox);
  page.receive({
    type: "labels",
    labels: labels(),
    maxChars: MAX_MESSAGE_CHARS,
    tooLong: PANEL.tooLong(MAX_MESSAGE_CHARS),
  });
  return page;
}

function state(turns: ViewState["turns"], extra: Partial<ViewState> = {}): ViewState {
  return {
    conversationId: "mi9xk2ab-0123abcd",
    turns,
    phase: "idle",
    since: undefined,
    models: ["cabinet-chat"],
    model: "cabinet-chat",
    history: [],
    notice: undefined,
    draft: undefined,
    ...extra,
  };
}

function answer(text: string) {
  return viewTurn({ role: "assistant", text, at: 1, model: "cabinet-chat", state: "complete" });
}

function codeOf(page: FakeWindow, index = 0): FakeElement {
  const pre = page.app.find((element) => element.tagName === "PRE");
  assert.ok(pre !== undefined);
  const all = page.app.descendants().filter((element) => element.tagName === "CODE");
  const code = all.filter((element) => element.className === "")[index];
  assert.ok(code !== undefined);
  return code;
}

describe("the page's coloured code", () => {
  it("draws each piece with its class, the text unchanged, never markup", () => {
    const page = start();
    const text = 'const x = "<b>1</b>"; // <script>';
    page.receive({
      type: "state",
      state: state([{ role: "user", text: "q" }, answer(`\`\`\`js\n${text}\n\`\`\``)]),
    });
    const code = codeOf(page);
    assert.equal(code.textContent, text);
    const classes = code.children
      .filter((child): child is FakeElement => (child as FakeElement).tagName === "SPAN")
      .map((span) => `${span.className}:${span.textContent}`);
    assert.deepEqual(classes, [
      "tok-keyword:const",
      'tok-string:"<b>1</b>"',
      "tok-comment:// <script>",
    ]);
    assert.equal(new Set(page.created).has("script"), false);
    assert.equal(new Set(page.created).has("b"), false);
  });

  it("draws spans that do not cover the text as plain text", () => {
    const page = start();
    const turn = answer("```js\nconst x = 1;\n```");
    const block = turn.role === "assistant" ? turn.blocks[0] : undefined;
    assert.ok(block?.kind === "code");
    for (const spans of [[4, 3], [9, 100], [4, -1, 0, 20], "oops"]) {
      page.receive({
        type: "state",
        state: state([
          { role: "user", text: "q" },
          {
            ...turn,
            blocks: [{ ...block, spans: spans as number[] }],
          } as ViewState["turns"][number],
        ]),
      });
      const code = codeOf(page);
      assert.equal(code.textContent, "const x = 1;");
      assert.equal(code.byClass("tok-keyword").length, 0, JSON.stringify(spans));
    }
  });

  it("puts Insert and New File on a block, posting its place only", () => {
    const page = start();
    page.receive({
      type: "state",
      state: state([{ role: "user", text: "q" }, answer("```py\nsecret = 1\n```")]),
    });
    const insert = page.app.byClass("insert-code")[0];
    const file = page.app.byClass("new-code-file")[0];
    assert.equal(insert?.textContent, CODE_PANEL.insertCode);
    assert.equal(insert?.title, CODE_PANEL.insertCodeTitle);
    assert.equal(file?.textContent, CODE_PANEL.newCodeFile);
    insert?.dispatch("click");
    file?.dispatch("click");
    assert.deepEqual(page.posted.slice(-2), [
      { type: "insertCode", turn: 1, block: 0 },
      { type: "newCodeFile", turn: 1, block: 0 },
    ]);
    assert.equal(JSON.stringify(page.posted).includes("secret"), false);
    // The copy icon is still the bar's last.
    const bar = page.app.byClass("code-bar")[0];
    assert.ok(bar?.children.at(-1) instanceof Object);
    assert.equal((bar?.children.at(-1) as FakeElement).className, "icon-button copy-code");
  });

  it("offers Open the Diagram on a mermaid block only when VS Code draws it", () => {
    const text = "```mermaid\ngraph TD\nA-->B\n```";
    const without = start();
    without.receive({ type: "state", state: state([{ role: "user", text: "q" }, answer(text)]) });
    assert.equal(without.app.byClass("open-diagram").length, 0);
    const page = start();
    page.receive({
      type: "state",
      state: state([{ role: "user", text: "q" }, answer(`${text}\n\n\`\`\`js\nx\n\`\`\``)], {
        diagrams: true,
      }),
    });
    const buttons = page.app.byClass("open-diagram");
    assert.equal(buttons.length, 1);
    assert.equal(buttons[0]?.textContent, CODE_PANEL.openDiagram);
    buttons[0]?.dispatch("click");
    assert.deepEqual(page.posted.at(-1), { type: "openDiagram", turn: 1, block: 0 });
  });

  it("puts Export on each conversation of History", () => {
    const page = start();
    page.receive({
      type: "state",
      state: state([], {
        history: [
          { id: "mi9xk2ab-0123abcd", title: "first", updatedAt: 2 },
          { id: "mi9xk2ab-0123abce", title: "second", updatedAt: 1 },
        ],
      }),
    });
    page.app.byClass("history-toggle")[0]?.dispatch("click");
    const buttons = page.app.byClass("entry-export");
    assert.equal(buttons.length, 2);
    assert.equal(buttons[1]?.textContent, CODE_PANEL.exportConversation);
    buttons[1]?.dispatch("click");
    assert.deepEqual(page.posted.at(-1), {
      type: "exportConversation",
      id: "mi9xk2ab-0123abce",
    });
  });

  it("draws an answer of 3 000 lines of code without a pause that is felt", () => {
    const block = Array.from(
      { length: 1_500 },
      (_, index) => `const v${index} = f("x", ${index}); // n`,
    ).join("\n");
    const text = `\`\`\`js\n${block}\n\`\`\`\n\n\`\`\`js\n${block}\n\`\`\``;
    const coloured = answer(text);
    const plain =
      coloured.role === "assistant"
        ? {
            ...coloured,
            blocks: coloured.blocks.map((one) =>
              one.kind === "code"
                ? { kind: "code" as const, language: one.language, text: one.text }
                : one,
            ),
          }
        : coloured;
    const time = (turn: typeof coloured): number => {
      const page = start();
      const started = performance.now();
      page.receive({ type: "state", state: state([{ role: "user", text: "q" }, turn]) });
      return performance.now() - started;
    };
    const before = time(plain);
    const after = time(coloured);
    assert.ok(after < 3_000, `${after.toFixed(0)} ms (plain ${before.toFixed(0)} ms)`);
    const started = performance.now();
    colouredBlocks(`${text}\n`);
    assert.ok(performance.now() - started < 1_000);
  });
});

describe("the messages of P8i", () => {
  it("are read with a turn and a block, or an id, and nothing else", () => {
    for (const type of ["insertCode", "newCodeFile", "openDiagram"]) {
      assert.deepEqual(parseWebviewMessage({ type, turn: 1, block: 0 }), {
        type,
        turn: 1,
        block: 0,
      });
      assert.equal(parseWebviewMessage({ type, turn: 1, block: 0, text: "x" }), undefined);
      assert.equal(parseWebviewMessage({ type, turn: -1, block: 0 }), undefined);
    }
    assert.deepEqual(parseWebviewMessage({ type: "exportConversation", id: "mi9xk2ab-0123abcd" }), {
      type: "exportConversation",
      id: "mi9xk2ab-0123abcd",
    });
    assert.equal(parseWebviewMessage({ type: "exportConversation", id: "../x" }), undefined);
  });
});

// --- The export, pure ------------------------------------------------------------------------------

const CONVERSATION: Conversation = {
  id: "mi9xk2ab-0123abcd",
  title: "Fix the `total` of the cart!",
  createdAt: 1,
  updatedAt: 2,
  model: "coder-medium",
  turns: [
    { role: "user", text: "Fix the total.", at: 1 },
    {
      role: "assistant",
      text: "Fixed: the total now counts the quantity.",
      at: 2,
      model: "coder-medium",
      state: "complete",
      reasoning: "SECRET REASONING",
      steps: [
        {
          text: "Reading the cart.",
          reasoning: "STEP REASONING",
          calls: [
            {
              id: "c1",
              name: "read_file",
              arguments: '{"path":"src/cart.js"}',
              result: "export const PROJECT_CODE = 1;",
              status: "done",
            },
            {
              id: "c2",
              name: "propose_edit",
              arguments: '{"path":"src/cart.js","old_text":"a","new_text":"b"}',
              result: "Applied.",
              status: "accepted",
            },
            {
              id: "c3",
              name: "propose_edit",
              arguments: '{"path":"src/other.js","old_text":"a","new_text":"b"}',
              result: "Rejected.",
              status: "rejected",
            },
            {
              id: "c4",
              name: "run_command",
              arguments: '{"command":"npm test"}',
              result: "The command failed; the terminal reports exit code 1.\nOUTPUT",
              status: "done",
              command: "failed",
            },
          ],
        },
      ],
    },
  ],
};

describe("the export of a conversation, pure", () => {
  it("has the questions, the answers, the files changed and the commands with their exit codes", () => {
    const text = conversationMarkdown(CONVERSATION, { results: false, day: "2026-12-21" });
    assert.ok(
      text.startsWith(
        "# Fix the `total` of the cart!\n\nExported from Cabinet Coder on 2026-12-21, model coder-medium.",
      ),
    );
    assert.ok(text.includes("## You\n\nFix the total."));
    assert.ok(text.includes("## Answer (coder-medium)\n\nReading the cart."));
    assert.ok(text.includes("- read_file `src/cart.js` (done)"));
    assert.ok(text.includes("- Changed `src/cart.js` (accepted)"));
    assert.ok(text.includes("- Changed `src/other.js` (rejected)"));
    assert.ok(text.includes("- Ran `npm test`, exit code 1"));
    assert.ok(text.includes("Fixed: the total now counts the quantity."));
    assert.ok(text.includes("Files changed: `src/cart.js`."));
    // The reasoning is never there; the results only on the user's choice.
    assert.equal(text.includes("REASONING"), false);
    assert.equal(text.includes("PROJECT_CODE"), false);
    const full = conversationMarkdown(CONVERSATION, { results: true, day: "2026-12-21" });
    assert.ok(full.includes("```text\nexport const PROJECT_CODE = 1;\n```"));
    assert.equal(full.includes("REASONING"), false);
  });

  it("names its file from the title, and reads an exit code", () => {
    assert.equal(exportFileName(CONVERSATION.title), "fix-the-total-of-the-cart.md");
    assert.equal(exportFileName("  "), "conversation.md");
    assert.equal(exportFileName("x".repeat(100)).length, 63);
    assert.equal(exitCodeOf("reports exit code 0 (success)"), 0);
    assert.equal(exitCodeOf("no code"), undefined);
  });
});

// --- The session -----------------------------------------------------------------------------------

let parent = "";
let stub: Stub;
const sessions: ChatSession[] = [];
const stores: FileStore[] = [];

before(async () => {
  parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "acc-display-export-")));
  stub = await startStub({});
});

after(async () => {
  sessions.forEach((session) => session.stop());
  await Promise.all(sessions.map((session) => session.flush()));
  await Promise.all(stores.map((store) => store.idle()));
  await stub.close();
  closeAgents();
  await fs.rm(parent, { recursive: true, force: true });
});

interface Calls {
  inserted: string[];
  untitled: [string, string][];
  diagrams: string[];
  exports: { name: string; without: string; with: string }[];
  notes: string[];
  logs: CallRecord[];
  posted: HostMessage[];
}

let counter = 0;

async function session(
  diagrams: boolean,
): Promise<{ session: ChatSession; calls: Calls; store: FileStore }> {
  counter += 1;
  const store = new FileStore(path.join(parent, `store-${counter}`));
  stores.push(store);
  const calls: Calls = {
    inserted: [],
    untitled: [],
    diagrams: [],
    exports: [],
    notes: [],
    logs: [],
    posted: [],
  };
  let now = 1_766_275_200_000;
  const host: SessionHost = {
    resolve: (): Promise<SessionResolution> =>
      Promise.resolve({ ok: true, options: { baseUrl: stub.url, timeoutSeconds: 10 } }),
    store,
    post: (message) => calls.posted.push(message),
    confirmDelete: () => Promise.resolve(true),
    log: (record) => calls.logs.push(record),
    preferredModel: () => "cabinet-chat",
    rememberModel: () => undefined,
    newId: (at) => newConversationId(at),
    clock: () => (now += 1),
    notify: (_kind, text) => calls.notes.push(text),
    insertCode: (text) => {
      calls.inserted.push(text);
      return Promise.resolve(calls.inserted.length < 2);
    },
    openUntitled: (text, language) => {
      calls.untitled.push([text, language]);
      return Promise.resolve();
    },
    saveExport: (name, build) => {
      calls.exports.push({ name, without: build(false), with: build(true) });
      return Promise.resolve(true);
    },
    ...(diagrams
      ? {
          openDiagram: (text: string) => {
            calls.diagrams.push(text);
            return Promise.resolve();
          },
        }
      : {}),
  };
  const chat = new ChatSession(host, { answerUpdateMs: 5, saveEveryMs: 20 });
  sessions.push(chat);
  await chat.receive({ type: "ready" });
  return { session: chat, calls, store };
}

function lastState(calls: Calls): ViewState {
  const last = calls.posted.filter((message) => message.type === "state").pop();
  assert.ok(last !== undefined && last.type === "state");
  return last.state;
}

describe("the session's code blocks and export", () => {
  it("puts the extension's own text of a block at the cursor or in a new file", async () => {
    const { session: chat, calls } = await session(true);
    await chat.receive({ type: "send", text: "[stub:markup] code" });
    await chat.flush();
    assert.ok(lastState(calls).turns[1] !== undefined);
    await chat.receive({ type: "insertCode", turn: 1, block: 0 });
    await chat.receive({ type: "newCodeFile", turn: 1, block: 0 });
    await chat.receive({ type: "insertCode", turn: 1, block: 0 });
    await chat.receive({ type: "insertCode", turn: 1, block: 99 });
    assert.equal(calls.inserted.length, 2);
    assert.equal(calls.untitled.length, 1);
    assert.equal(calls.untitled[0]?.[0], calls.inserted[0]);
    // Without an editor, said in plain words.
    assert.deepEqual(calls.notes, [CODE_PANEL.noEditor]);
    assert.equal(lastState(calls).diagrams, true);
  });

  it("draws only a mermaid block, and says nothing of diagrams without VS Code's own", async () => {
    const { session: chat, calls } = await session(false);
    assert.equal(lastState(calls).diagrams, undefined);
    const { session: drawn, calls: drawnCalls } = await session(true);
    await drawn.receive({ type: "send", text: "[stub:markup] code" });
    await drawn.flush();
    await drawn.receive({ type: "openDiagram", turn: 1, block: 0 });
    // The stub's block is no diagram: nothing is drawn.
    assert.deepEqual(drawnCalls.diagrams, []);
    assert.ok(chat !== undefined);
  });

  it("exports the conversation shown or one of History, the log with its length only", async () => {
    const { session: chat, calls } = await session(false);
    await chat.exportConversation();
    assert.deepEqual(calls.notes, [CODE_PANEL.nothingToExport]);
    await chat.receive({ type: "send", text: "Export check: say hello" });
    await chat.flush();
    await chat.exportConversation();
    assert.equal(calls.exports.length, 1);
    const exported = calls.exports[0];
    assert.ok(exported !== undefined);
    assert.ok(exported.name.endsWith(".md"));
    assert.ok(exported.without.includes("## You\n\nExport check: say hello"));
    const id = lastState(calls).conversationId;
    assert.ok(id !== undefined);
    await chat.receive({ type: "newConversation" });
    await chat.receive({ type: "exportConversation", id });
    assert.equal(calls.exports.length, 2);
    assert.equal(calls.exports[1]?.without, exported.without);
    const lines = calls.logs.filter((record) => record.call === "export");
    assert.equal(lines.length, 2);
    assert.equal(lines[0]?.insert, 1);
    assert.equal(lines[0]?.chars, exported.with.length);
    assert.equal(JSON.stringify(lines).includes("hello"), false);
  });

  it("knows each block's language for the editor", () => {
    const turn = {
      role: "assistant" as const,
      text: "```ts\na\n```\n\n```\nb\n```",
      at: 1,
      model: "m",
      state: "complete" as const,
      steps: [{ text: "```mermaid\ngraph\n```", calls: [] }],
    };
    assert.deepEqual(codeLanguagesOf(turn), ["mermaid", "ts", ""]);
  });
});

describe("the day of an export", () => {
  // The morning's human test of P8i (21 December 2026): an export at 00:36 in Paris said the 20th.
  it("is the user's day, not the UTC one", () => {
    assert.equal(exportDay(new Date(2026, 11, 21, 0, 36).getTime()), "2026-12-21");
    assert.equal(exportDay(new Date(2026, 11, 20, 23, 59).getTime()), "2026-12-20");
    assert.equal(exportDay(new Date(2027, 0, 5, 12, 0).getTime()), "2027-01-05");
  });
});

describe("a code block's bar in a narrow panel", () => {
  const style = readText("media/panel.css");
  const rule = (selector: string): string =>
    new RegExp(`\\n${selector.replace(/[.]/g, "\\.")} \\{([^}]*)\\}`).exec(style)?.[1] ?? "";

  // The morning's human test of P8i (21 December 2026): "mermaid" was drawn "merma / id".
  it("never cuts the language or a word inside, and lets the words go to a second line", () => {
    assert.match(rule(".code-language"), /white-space: nowrap;/);
    assert.match(rule(".code-action"), /white-space: nowrap;/);
    assert.match(rule(".code-bar"), /flex-wrap: wrap;/);
  });

  // The morning's human test of P8j (21 December 2026): the pill of a long file name was 12 pixels
  // wider than the panel, and the whole page scrolled both ways.
  it("keeps the pill of the editor's context within the panel, its name cut with an ellipsis", () => {
    assert.match(rule(".context-pill"), /box-sizing: border-box;\s*max-width: 100%;/);
    assert.match(rule(".context-name"), /min-width: 0;[\s\S]*text-overflow: ellipsis;/);
  });
});
