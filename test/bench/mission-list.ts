/**
 * Lot M0 (D-136): the bench's missions, tasks 50 to 54, in their order, listed beside the real
 * tasks of `real-list.ts`: Python for one (50), JavaScript for three (51, 53, 54), TypeScript for
 * one (52). Each is a `real-tasks.RealTask` with its requirements (`mission-tasks.ts`).
 */
import { AUTH_TASK } from "./mission-auth";
import { DURATIONS_TASK } from "./mission-durations";
import { FORM_TASK } from "./mission-form";
import { NOTES_TASK } from "./mission-notes";
import type { MissionTask } from "./mission-tasks";
import { WAREHOUSE_TASK } from "./mission-warehouse";

export const MISSION_TASKS: readonly MissionTask[] = [
  NOTES_TASK,
  AUTH_TASK,
  DURATIONS_TASK,
  FORM_TASK,
  WAREHOUSE_TASK,
];

/** The mission of a bench number, or `undefined`. */
export function missionTask(number: number): MissionTask | undefined {
  return MISSION_TASKS.find((task) => task.number === number);
}
