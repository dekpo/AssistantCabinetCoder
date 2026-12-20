/**
 * Lot P8c (D-095): the bench's real tasks, 38 to 45, in their order. JavaScript or TypeScript for
 * four (38, 40, 42, 44), Python for three (39, 41, 43), PHP for one (45, questions only: it needs
 * no PHP on the computer).
 */
import { ADD_TESTS_TASK } from "./real-add-tests";
import { API_TASK } from "./real-api";
import { BUG_TASK } from "./real-bug";
import { LIBRARY_TASK } from "./real-library";
import { QUESTIONS_TASK } from "./real-questions";
import { SECURITY_TASK } from "./real-security";
import { SPLIT_TASK } from "./real-split";
import type { RealTask } from "./real-tasks";
import { WEB_TASK } from "./real-web";

export const REAL_TASKS: readonly RealTask[] = [
  WEB_TASK,
  API_TASK,
  BUG_TASK,
  ADD_TESTS_TASK,
  SPLIT_TASK,
  SECURITY_TASK,
  LIBRARY_TASK,
  QUESTIONS_TASK,
];

/** The real task of a bench number, or `undefined`. */
export function realTask(number: number): RealTask | undefined {
  return REAL_TASKS.find((task) => task.number === number);
}
