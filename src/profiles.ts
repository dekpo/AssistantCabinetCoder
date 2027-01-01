/**
 * Lot M4c (D-143): the agent's rules adapted model by model, from what the measures showed
 * (`docs/MODEL-PROFILES.md`). Per model alias, the switches the measures justify: the mission
 * ledger (M2), the orchestrator (M4, one requirement at a time), whether the verification
 * engine (M3) may call a requirement verified, and the hand-over before a masked call (R6). A model no measure ran gets the careful profile
 * until it is measured (the owner's choice, D-143 point 2). Pure: no editor, no network, no
 * sentence.
 */

/** The profiles, from the most to the least the panel lets a model do on its own. */
export const PROFILE_NAMES = ["full", "careful"] as const;
export type ProfileName = (typeof PROFILE_NAMES)[number];

/** The switches of one profile. */
export interface ModelProfile {
  name: ProfileName;
  /** A message with the tools gets its mission: the decomposition, the ledger, the card (M2). */
  mission: boolean;
  /** A mission of two requirements or more is driven one requirement at a time (M4). */
  orchestrator: boolean;
  /** The engine may call a requirement verified, and the gate may say `verified` (M3, M4). */
  verified: boolean;
  /**
   * The engine's test step (M3): a test written first for the requirements the plan marks, and a
   * code change refused before it (`tests_only`, `tests_locked`). Off, those requirements are
   * checked by the project's tests after the change, as the others (D-143 point 11: the test step
   * is what lowered `coder-medium` in M3 and again in this lot's first measure).
   */
  testFirst: boolean;
  /**
   * Lot R6 (D-151): when a request would carry an earlier call without its texts, the open
   * answer's steps before the newest are handed over in one short text instead
   * (`session.handOverEarlierSteps`, D-149 step 4f). On for `careful`: the 8 GB models write the
   * panel's marker back as the text of their next edit (162 of 455 edit calls, then none, D-150
   * point 5). Off for `full`: `qwen4:35b-a3b` never wrote it and keeps more of its history
   * without the hand-over (D-150 point 6).
   */
  handOver: boolean;
}

/** Each profile's switches. */
export const PROFILES: Readonly<Record<ProfileName, Readonly<ModelProfile>>> = {
  full: {
    name: "full",
    mission: true,
    orchestrator: true,
    verified: true,
    testFirst: true,
    handOver: false,
  },
  careful: {
    name: "careful",
    mission: true,
    orchestrator: false,
    verified: false,
    testFirst: false,
    handOver: true,
  },
};

/**
 * The aliases a measure ran, with the profile it justified (D-143 point 2; the figures behind each
 * are in `docs/MODEL-PROFILES.md`):
 * - `coder-large`, `cabinet-xxl`: no wrong verdict in M4b (36 of 36 read by hand);
 * - `coder-medium`: the ledger raised it (M2), the orchestrator lowered it and it gave the three
 *   wrong verdicts of M4b;
 * - `bonsai-2:4b`, and `coder-nano` once the server names it so: measured by M0 without any
 *   mission only; an entry of its own so that its own measure changes it alone;
 * - `coder-xl` (the owner's alias for `qwen4:35b-a3b`, 64 GB and more) and `qwen4:35b-a3b`, the
 *   raw name the Mac AI server lists until it serves the alias (D-147): 95 % of the missions' and
 *   tasks' requirements over three runs (95, 96, 94), one run with a false claim of 39, no
 *   requirement wrongly verified, steady by run, task 26 three of three (D-144 point 8); its
 *   licence, Apache 2.0, read on the tag (D-147). Same model, same profile: either name may be
 *   the one a server lists.
 *
 * The others the trial measured are not listed on the owner's word (D-147): `coder-compact`,
 * `coder-mini`, `qwen3.5:9b` and `gemma4:26b` already get the careful profile as models no entry
 * names, so an entry would change nothing.
 */
export const MEASURED_PROFILES: Readonly<Record<string, ProfileName>> = {
  "coder-large": "full",
  "cabinet-xxl": "full",
  "coder-xl": "full",
  "qwen4:35b-a3b": "full",
  "coder-medium": "careful",
  "bonsai-2:4b": "careful",
  "coder-nano": "careful",
};

/** The profile of a model no measure ran (the owner's choice, D-143 point 2). */
export const UNMEASURED_PROFILE: ProfileName = "careful";

/** Whether a value is one of the profiles' names. */
export function isProfileName(value: unknown): value is ProfileName {
  return typeof value === "string" && (PROFILE_NAMES as readonly string[]).includes(value);
}

/** Whether a measure gave this alias its profile (otherwise it gets `UNMEASURED_PROFILE`). */
export function isMeasured(model: string): boolean {
  return Object.prototype.hasOwnProperty.call(MEASURED_PROFILES, model);
}

/** The profile of a model alias: the measured one, else the careful one. */
export function modelProfileOf(model: string): ModelProfile {
  const name = isMeasured(model) ? (MEASURED_PROFILES[model] as ProfileName) : UNMEASURED_PROFILE;
  return PROFILES[name];
}

/** The switches of a profile named in a saved mission. */
export function profileNamed(name: ProfileName): ModelProfile {
  return PROFILES[name];
}
