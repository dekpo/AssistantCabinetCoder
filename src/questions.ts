/**
 * Lot P8f (D-100): a question the model asks the user in the middle of an answer, with two to four
 * choices, a free answer always possible, and Skip ("decide yourself"). Pure: the tool as the model
 * reads it, the reading of its arguments, the result the model reads back, and the answer kept with
 * the step. The card itself is drawn by the panel; the session waits for the click.
 *
 * It imports nothing of `tools.ts` (which imports it): the definition is written in the shape of
 * `tools.ToolDefinition`, as `skills.ts` does.
 */

/** The tool's name, as the model calls it. */
export const ASK_USER = "ask_user";

/** The fewest and the most choices of one question. */
export const MIN_CHOICES = 2;
export const MAX_CHOICES = 4;
/** The most questions of one answer: a fourth is refused, and the model decides. */
export const MAX_QUESTIONS = 3;
/** The longest question, choice and sentence under a choice, in characters. */
export const MAX_QUESTION_CHARS = 1_000;
export const MAX_CHOICE_CHARS = 100;
export const MAX_CHOICE_DETAIL_CHARS = 300;
/** The longest answer in the user's own words, in characters. */
export const MAX_FREE_ANSWER_CHARS = 4_000;

/** One choice of a question: a few words, and an optional sentence under them. */
export interface QuestionChoice {
  label: string;
  detail?: string;
}

/** A question as the card shows it. */
export interface Question {
  question: string;
  choices: QuestionChoice[];
}

/**
 * What the user answered, kept with the step (format 2 unchanged): a choice by its place (from 0),
 * words of their own, or Skip.
 */
export type QuestionAnswer =
  { kind: "choice"; choice: number } | { kind: "text"; text: string } | { kind: "skipped" };

/** One line: no line break, spaces folded, trimmed. */
function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** A choice as a small model may send it: text, or an object with a label and a sentence. */
function readChoice(value: unknown): QuestionChoice | string {
  if (typeof value === "string") {
    const label = oneLine(value);
    if (label === "" || label.length > MAX_CHOICE_CHARS) {
      return `each choice must be a few words (1 to ${MAX_CHOICE_CHARS} characters)`;
    }
    return { label };
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return "each choice must be an object with a label";
  }
  const record = value as Record<string, unknown>;
  const raw = record["label"];
  const label = typeof raw === "string" ? oneLine(raw) : "";
  if (label === "" || label.length > MAX_CHOICE_CHARS) {
    return `each choice's label must be a few words (1 to ${MAX_CHOICE_CHARS} characters)`;
  }
  const sentence = record["description"] ?? record["detail"];
  if (sentence === undefined || sentence === null) {
    return { label };
  }
  if (typeof sentence !== "string" || sentence.length > MAX_CHOICE_DETAIL_CHARS) {
    return `each choice's description must be one sentence (at most ${MAX_CHOICE_DETAIL_CHARS} characters)`;
  }
  const detail = oneLine(sentence);
  return detail === "" ? { label } : { label, detail };
}

/**
 * The question of a call's arguments, or what is wrong with them (the text of an
 * `invalid_arguments` result). The question keeps its line breaks; the choices are one line each,
 * and two choices may not read the same.
 */
export function parseQuestion(args: Record<string, unknown>): Question | string {
  const raw = args["question"];
  const question = typeof raw === "string" ? raw.trim() : "";
  if (question === "" || question.length > MAX_QUESTION_CHARS) {
    return `question must be a non-empty string of at most ${MAX_QUESTION_CHARS} characters`;
  }
  const list = args["choices"];
  if (!Array.isArray(list) || list.length < MIN_CHOICES || list.length > MAX_CHOICES) {
    return `choices must be a list of ${MIN_CHOICES} to ${MAX_CHOICES} choices`;
  }
  const choices: QuestionChoice[] = [];
  for (const value of list) {
    const choice = readChoice(value);
    if (typeof choice === "string") {
      return choice;
    }
    if (choices.some((each) => each.label.toLowerCase() === choice.label.toLowerCase())) {
      return "two choices have the same label";
    }
    choices.push(choice);
  }
  return { question, choices };
}

/** The answer a click or a text makes, or `undefined` when it names nothing of this question. */
export function answerOf(
  question: Question,
  click: { choice?: number; text?: string; skip?: true },
): QuestionAnswer | undefined {
  if (click.skip === true) {
    return { kind: "skipped" };
  }
  if (click.choice !== undefined) {
    return Number.isSafeInteger(click.choice) &&
      click.choice >= 0 &&
      click.choice < question.choices.length
      ? { kind: "choice", choice: click.choice }
      : undefined;
  }
  const text = click.text?.trim() ?? "";
  return text === "" ? undefined : { kind: "text", text: text.slice(0, MAX_FREE_ANSWER_CHARS) };
}

/** What the model reads back: the choice whole, the user's own words, or that it decides. */
export function answerResult(question: Question, answer: QuestionAnswer): string {
  switch (answer.kind) {
    case "choice": {
      const choice = question.choices[answer.choice];
      return `The user chose: ${choice?.label ?? ""}.${choice?.detail === undefined ? "" : ` (${choice.detail})`}`;
    }
    case "text":
      return `The user answered in their own words:\n${answer.text}`;
    case "skipped":
      return SKIPPED_RESULT;
  }
}

/**
 * Skip: the model decides, says what it chose, and goes on; since the night of P8g (D-102) it first
 * reads what the work needs, as a model that plans after a Skip without reading was seen to do.
 */
export const SKIPPED_RESULT =
  "The user left the choice to you: decide yourself, say in your answer what you chose and why, and go on. Before you plan or change anything, read in the project the files the work needs.";
/** A fourth question in one answer. */
export const TOO_MANY_QUESTIONS_RESULT = `Not asked: you already asked ${MAX_QUESTIONS} questions in this answer. Decide yourself, say in your answer what you chose and why, and go on.`;
/** A second question in the same step, before the first was answered. */
export const ONE_AT_A_TIME_RESULT =
  "Not asked: ask one question at a time, and only after the answer to the previous one.";

/** The sentence of the system prompt when the tool is offered (lesson 119: it is the model's). */
export const ASK_USER_PROMPT =
  "First decide whether the request is complete. It is not when it asks for something that can be done in several ways the user would tell apart (a form, a place, a means, a look) and names none of them: then call ask_user at once, before reading or changing files, with those ways as choices. A complete request is done without asking, and a question is never a request for leave to go on. Never name this tool to the user.";

/** The tool as the model reads it (the shape of `tools.ToolDefinition`). */
export const ASK_USER_DEFINITION = {
  type: "function" as const,
  function: {
    name: ASK_USER as typeof ASK_USER,
    description: `Ask the user one question and wait for the answer. Call it first, before any other tool, when the request can be carried out in several ways the user would tell apart and names none of them. Never to ask for permission or for a confirmation, and never for what you can find by reading the project. Give ${MIN_CHOICES} to ${MAX_CHOICES} choices, the likely options; the user may also answer in their own words, or leave the choice to you. At most ${MAX_QUESTIONS} questions in one answer.`,
    parameters: {
      type: "object",
      properties: {
        question: { type: "string", description: "The question, in one or two sentences." },
        choices: {
          type: "array",
          description: `${MIN_CHOICES} to ${MAX_CHOICES} choices.`,
          items: {
            type: "object",
            properties: {
              label: { type: "string", description: "The choice in a few words." },
              description: {
                type: "string",
                description: "Optional: one sentence on what it means.",
              },
            },
            required: ["label"],
            additionalProperties: false,
          },
        },
      },
      required: ["question", "choices"],
      additionalProperties: false,
    },
  },
};

/**
 * The answer kept with a step, read strictly from a saved file: `undefined` when it is not one of
 * the three shapes (the card then shows the question without what was chosen).
 */
export function readQuestionAnswer(value: unknown): QuestionAnswer | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }
  const record = value as Record<string, unknown>;
  switch (record["kind"]) {
    case "choice": {
      const choice = record["choice"];
      return typeof choice === "number" &&
        Number.isSafeInteger(choice) &&
        choice >= 0 &&
        choice < MAX_CHOICES
        ? { kind: "choice", choice }
        : undefined;
    }
    case "text": {
      const text = record["text"];
      return typeof text === "string" && text.trim() !== "" && text.length <= MAX_FREE_ANSWER_CHARS
        ? { kind: "text", text }
        : undefined;
    }
    case "skipped":
      return { kind: "skipped" };
    default:
      return undefined;
  }
}

/** A saved answer built field by field (lesson 116), never a spread of a larger object. */
export function savedAnswer(answer: QuestionAnswer): QuestionAnswer {
  switch (answer.kind) {
    case "choice":
      return { kind: "choice", choice: answer.choice };
    case "text":
      return { kind: "text", text: answer.text };
    case "skipped":
      return { kind: "skipped" };
  }
}
