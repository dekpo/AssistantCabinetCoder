/**
 * Lot P8f (D-100): the question with choices, without the panel: what the model may write, the
 * answer it reads back, how the answer is kept, the tool's place in the requests and in a role,
 * and the plan sent as the user changed and commented it.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CARRY_OUT_PLAN_TEXT,
  parseToolCall,
  systemPromptFor,
  toolDefinitionsFor,
} from "../src/tools";
import { describePlanDocument } from "../src/messages";
import {
  MAX_PLAN_COMMENTS,
  MAX_QUOTED_LINE_CHARS,
  isChanged,
  keptComments,
  reviseMessage,
  startMessage,
} from "../src/plans";
import {
  ASK_USER,
  ASK_USER_DEFINITION,
  ASK_USER_PROMPT,
  MAX_CHOICE_CHARS,
  MAX_FREE_ANSWER_CHARS,
  MAX_QUESTION_CHARS,
  ONE_AT_A_TIME_RESULT,
  SKIPPED_RESULT,
  TOO_MANY_QUESTIONS_RESULT,
  answerOf,
  answerResult,
  parseQuestion,
  readQuestionAnswer,
  savedAnswer,
  type Question,
} from "../src/questions";
import { filterTools } from "../src/roles";
import type { ToolName } from "../src/tools";

const QUESTION: Question = {
  question: "Which store?",
  choices: [{ label: "Local storage", detail: "Kept in this browser." }, { label: "The server" }],
};

describe("the question the model writes", () => {
  it("takes 2 to 4 choices, as words or as labels with a sentence", () => {
    assert.deepEqual(
      parseQuestion({
        question: "  Which store?  ",
        choices: [
          "  Local   storage ",
          { label: "The server", description: " On  the  machine. " },
          { label: "A cookie", detail: "" },
        ],
      }),
      {
        question: "Which store?",
        choices: [
          { label: "Local storage" },
          { label: "The server", detail: "On the machine." },
          { label: "A cookie" },
        ],
      },
    );
  });

  it("refuses what the card cannot show, with a sentence the model can mend", () => {
    const wrong: Record<string, unknown>[] = [
      { choices: ["a", "b"] },
      { question: "  ", choices: ["a", "b"] },
      { question: "x".repeat(MAX_QUESTION_CHARS + 1), choices: ["a", "b"] },
      { question: "Q?", choices: ["a"] },
      { question: "Q?", choices: ["a", "b", "c", "d", "e"] },
      { question: "Q?", choices: "a, b" },
      { question: "Q?", choices: ["a", ""] },
      { question: "Q?", choices: ["a", "x".repeat(MAX_CHOICE_CHARS + 1)] },
      { question: "Q?", choices: ["a", 3] },
      { question: "Q?", choices: ["a", { description: "no label" }] },
      { question: "Q?", choices: ["a", { label: "b", description: 4 }] },
      { question: "Q?", choices: ["Same", "same"] },
    ];
    for (const args of wrong) {
      assert.equal(typeof parseQuestion(args), "string", JSON.stringify(args).slice(0, 80));
    }
  });

  it("is a tool call only where it is offered", () => {
    const args = JSON.stringify({ question: "Which?", choices: ["One", "Two"] });
    const off = parseToolCall(ASK_USER, args);
    assert.equal(off.ok, false);
    assert.ok(!off.ok && off.reason === "unknown_tool" && !off.result.includes(ASK_USER));
    const on = parseToolCall(
      ASK_USER,
      args,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
      true,
    );
    assert.deepEqual(on, {
      ok: true,
      request: {
        tool: ASK_USER,
        question: { question: "Which?", choices: [{ label: "One" }, { label: "Two" }] },
      },
    });
    const bad = parseToolCall(
      ASK_USER,
      "{}",
      false,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
      true,
    );
    assert.ok(!bad.ok && bad.reason === "invalid_arguments");
  });
});

describe("the answer", () => {
  it("is a choice on the card, words of the user's own, or Skip", () => {
    assert.deepEqual(answerOf(QUESTION, { choice: 1 }), { kind: "choice", choice: 1 });
    assert.equal(answerOf(QUESTION, { choice: 2 }), undefined);
    assert.equal(answerOf(QUESTION, { choice: -1 }), undefined);
    assert.deepEqual(answerOf(QUESTION, { text: "  my way " }), { kind: "text", text: "my way" });
    assert.equal(answerOf(QUESTION, { text: "   " }), undefined);
    assert.equal(
      (answerOf(QUESTION, { text: "x".repeat(MAX_FREE_ANSWER_CHARS + 9) }) as { text: string }).text
        .length,
      MAX_FREE_ANSWER_CHARS,
    );
    assert.deepEqual(answerOf(QUESTION, { skip: true }), { kind: "skipped" });
  });

  it("reads to the model as what the user did", () => {
    assert.equal(
      answerResult(QUESTION, { kind: "choice", choice: 0 }),
      "The user chose: Local storage. (Kept in this browser.)",
    );
    assert.equal(
      answerResult(QUESTION, { kind: "choice", choice: 1 }),
      "The user chose: The server.",
    );
    assert.equal(
      answerResult(QUESTION, { kind: "text", text: "Both" }),
      "The user answered in their own words:\nBoth",
    );
    assert.equal(answerResult(QUESTION, { kind: "skipped" }), SKIPPED_RESULT);
  });

  it("is kept field by field and read back strictly", () => {
    for (const answer of [
      { kind: "choice", choice: 3 },
      { kind: "text", text: "mine" },
      { kind: "skipped" },
    ] as const) {
      assert.deepEqual(readQuestionAnswer(JSON.parse(JSON.stringify(savedAnswer(answer)))), answer);
    }
    assert.deepEqual(savedAnswer({ kind: "skipped", extra: 1 } as never), { kind: "skipped" });
    for (const wrong of [
      undefined,
      null,
      [],
      "choice",
      { kind: "choice", choice: 4 },
      { kind: "choice", choice: "1" },
      { kind: "text", text: " " },
      { kind: "text", text: "x".repeat(MAX_FREE_ANSWER_CHARS + 1) },
      { kind: "other" },
    ]) {
      assert.equal(readQuestionAnswer(wrong), undefined, JSON.stringify(wrong));
    }
  });
});

describe("the tool in the requests", () => {
  it("comes last, with its sentence, only when asked for", () => {
    for (const mode of ["manual", "edit", "plan", "auto"] as const) {
      const without = toolDefinitionsFor(false, mode);
      const withIt = toolDefinitionsFor(
        false,
        mode,
        false,
        undefined,
        false,
        undefined,
        false,
        false,
        false,
        false,
        [],
        true,
      );
      assert.deepEqual(withIt.slice(0, -1), without);
      assert.equal(withIt.at(-1), ASK_USER_DEFINITION);
      const plain = systemPromptFor(false, mode, "English");
      assert.equal(plain.includes(ASK_USER_PROMPT), false);
      assert.equal(
        systemPromptFor(false, mode, "English", false, false, false, false, false, false, true),
        `${plain} ${ASK_USER_PROMPT}`,
      );
    }
  });

  it("stays whatever the role, which names no question", () => {
    const tools = toolDefinitionsFor(
      false,
      "manual",
      false,
      undefined,
      false,
      undefined,
      false,
      false,
      false,
      false,
      [],
      true,
    );
    const kept = filterTools(tools, new Set<ToolName>(["read_file"]));
    assert.deepEqual(
      kept.map((tool) => tool.function.name),
      ["read_file", ASK_USER],
    );
  });

  it("speaks to any trade, and never asks for leave", () => {
    const words = [
      ASK_USER_PROMPT,
      ASK_USER_DEFINITION.function.description,
      JSON.stringify(ASK_USER_DEFINITION.function.parameters),
      SKIPPED_RESULT,
      TOO_MANY_QUESTIONS_RESULT,
      ONE_AT_A_TIME_RESULT,
    ].join(" ");
    assert.equal(/cabinet|doctor|lawyer|patient|client|company|developer/i.test(words), false);
    assert.ok(ASK_USER_DEFINITION.function.description.includes("Never to ask for permission"));
  });
});

const PLAN = ["# Plan", "1. Read the cart.", "2. Add the store.", "3. Test it."].join("\n");

describe("the plan as the user left it", () => {
  it("is the plain carry out when nothing changed", () => {
    assert.equal(startMessage(PLAN, undefined), CARRY_OUT_PLAN_TEXT);
    assert.equal(
      startMessage(PLAN, { text: `${PLAN.replace(/\n/g, "\r\n")}\n\n`, comments: [] }),
      CARRY_OUT_PLAN_TEXT,
    );
    assert.equal(isChanged(PLAN, `  ${PLAN}\n`), false);
    assert.equal(isChanged(PLAN, PLAN.replace("Test", "Check")), true);
  });

  it("sends the changed text and the comments with their lines", () => {
    const text = PLAN.replace("3. Test it.", "3. Test it twice.");
    assert.equal(
      startMessage(PLAN, {
        text,
        comments: [
          { line: 3, text: " Use IndexedDB \n here " },
          { line: 2, text: "Fine" },
        ],
      }),
      [
        "Carry out this plan, as I changed it. Follow this text rather than your earlier answer.",
        "",
        text,
        "",
        "My comments on the plan, each with the line it is about:",
        '- Line 2 ("1. Read the cart."): Fine',
        '- Line 3 ("2. Add the store."): Use IndexedDB   here',
      ].join("\n"),
    );
  });

  it("asks for a new plan from the comments, or says there is nothing to send", () => {
    assert.equal(reviseMessage(PLAN, undefined), undefined);
    assert.equal(reviseMessage(PLAN, { text: PLAN, comments: [] }), undefined);
    assert.equal(
      reviseMessage(PLAN, { text: PLAN, comments: [{ line: 4, text: "Which tests?" }] }),
      [
        "Write a new plan that takes my comments into account. Do not change any file yet.",
        "",
        "My comments on the plan, each with the line it is about:",
        '- Line 4 ("3. Test it."): Which tests?',
      ].join("\n"),
    );
    const changed = reviseMessage(PLAN, { text: `${PLAN}\n4. Ship.`, comments: [] });
    assert.ok(changed?.startsWith("Write a new plan from this one, as I changed it"));
    assert.ok(changed?.endsWith("4. Ship."));
  });

  it("keeps only comments on lines that still exist, in order, and not too many", () => {
    assert.deepEqual(
      keptComments(PLAN, [
        { line: 9, text: "gone" },
        { line: 0, text: "none" },
        { line: 1.5, text: "half" },
        { line: 2, text: "   " },
        { line: 4, text: "last" },
        { line: 1, text: "first" },
      ]),
      [
        { line: 1, text: "first" },
        { line: 4, text: "last" },
      ],
    );
    const many = Array.from({ length: MAX_PLAN_COMMENTS + 5 }, () => ({ line: 1, text: "x" }));
    assert.equal(keptComments(PLAN, many).length, MAX_PLAN_COMMENTS);
    const long = `${"word ".repeat(100)}`;
    const quoted = startMessage(long, { text: long, comments: [{ line: 1, text: "cut" }] });
    const line = quoted.split("\n").at(-1) ?? "";
    assert.ok(line.includes(`...")`));
    assert.ok(line.length < MAX_QUOTED_LINE_CHARS + 30);
  });

  it("says what Start sends and that closing the window loses the comments", () => {
    assert.match(describePlanDocument(false, 0), /^Change the plan's text/);
    assert.equal(describePlanDocument(true, 0), "Start sends your changes to the plan.");
    const both = describePlanDocument(true, 2);
    assert.ok(both.startsWith("Start sends your changes to the plan and 2 comments"));
    assert.ok(both.includes("closing it loses them"));
    assert.ok(describePlanDocument(false, 1).includes("1 comment;"));
  });
});
