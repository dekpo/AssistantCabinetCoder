/**
 * Lot P4a (D-064): what the panel reads in the model cards of `GET /ide/v1/models` beyond the
 * window and the capabilities. The tested range of code models (`coding_range`, server D-122 and
 * D-123) orders the model menu and chooses the model a new profile starts with; the reasoning
 * levels (`reasoning`, server D-133) fill the Effort row of the modes menu. Pure functions: no
 * editor, no network, no sentence.
 */

/** An alias of the tested range: the machine it is meant for, and its place among that machine's. */
export interface CodingRange {
  profileGb: number;
  rank: number;
  /**
   * Lot R8 (D-153, server D-198, contract section 2 from 0.3.4): the other profiles in which this
   * alias is the first choice too (`also_first_for_gb`), ascending, once each. Absent when the
   * server sends none, sends `[]`, or sends anything that is not such a list.
   */
  alsoFirstForGb?: number[];
}

/** The reasoning levels a request may choose for a model, from the least to the most. */
export interface ReasoningCard {
  levels: string[];
  /** The level a request that names none gets (the administrator's), when the card says it. */
  default?: string;
}

/**
 * A level is one word of the server's shape (Lot P4c, server `CODER-EXTENSION.md` section 9.1 point
 * 5, D-066 (8)): a lower-case letter, then up to 31 lower-case letters, digits, `_` or `-`.
 */
export const LEVEL_PATTERN = /^[a-z][a-z0-9_-]{0,31}$/;
/** More levels than this in one card is not a card the panel can show: it is read as absent. */
export const MAX_LEVELS = 16;
/** The prefix of the desktop catalogue's aliases (server D-120, D-123). */
export const DESKTOP_ALIAS_PREFIX = "cabinet-";

function positiveInteger(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

/**
 * The `coding_range` of one card: the profile and the rank, or `null` for `null` and for anything
 * malformed (the alias is then not of the range).
 */
export function parseCodingRange(value: unknown): CodingRange | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  const profileGb = positiveInteger(record["profile_gb"]);
  const rank = positiveInteger(record["rank"]);
  if (profileGb === undefined || rank === undefined) {
    return null;
  }
  const also = alsoFirstFor(record["also_first_for_gb"]);
  return also === undefined ? { profileGb, rank } : { profileGb, rank, alsoFirstForGb: also };
}

/**
 * Lot R8 (D-153): `also_first_for_gb` when it is a non-empty list of positive whole numbers,
 * strictly ascending; `undefined` for anything else, so that a malformed value is ignored and the
 * mark stays valid without it.
 */
function alsoFirstFor(value: unknown): number[] | undefined {
  if (!Array.isArray(value) || value.length === 0) {
    return undefined;
  }
  const profiles: number[] = [];
  for (const item of value) {
    const profile = positiveInteger(item);
    const last = profiles[profiles.length - 1];
    if (profile === undefined || (last !== undefined && profile <= last)) {
      return undefined;
    }
    profiles.push(profile);
  }
  return profiles;
}

/**
 * The `reasoning` of one card, or `undefined` when the model cannot reason. An empty list of
 * levels is read as absent (asked to the server, `docs/handoffs/SERVER.md` section 14); the words
 * are kept as they come, in order, whatever they are (`xhigh`, `max`), once each; a card with a
 * word that does not have the shape of `LEVEL_PATTERN`, or with too many, is read as absent.
 */
export function parseReasoning(value: unknown): ReasoningCard | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }
  const record = value as Record<string, unknown>;
  const levels = record["levels"];
  if (!Array.isArray(levels) || levels.length === 0 || levels.length > MAX_LEVELS) {
    return undefined;
  }
  const words: string[] = [];
  for (const level of levels) {
    if (typeof level !== "string" || !LEVEL_PATTERN.test(level)) {
      return undefined;
    }
    if (!words.includes(level)) {
      words.push(level);
    }
  }
  const card: ReasoningCard = { levels: words };
  const fallback = record["default"];
  if (typeof fallback === "string" && words.includes(fallback)) {
    card.default = fallback;
  }
  return card;
}

/**
 * The levels the Effort row offers for a card: two or more, or `undefined` (a single level is the
 * administrator's lock, `IDE_REASONING_CHOICE=off`: nothing to choose).
 */
export function choosableLevels(card: ReasoningCard | undefined): string[] | undefined {
  return card !== undefined && card.levels.length >= 2 ? [...card.levels] : undefined;
}

/** One model as the menu sees it: its alias and, when the server sends the field, its range. */
export interface MenuModel {
  id: string;
  /** Absent: the server does not send the field for this alias. */
  codingRange?: CodingRange | null;
}

/** An alias of the range in the menu, with its profile. */
export interface RangeEntry {
  id: string;
  profileGb: number;
  rank: number;
  /** Lot R8 (D-153): the other profiles in which it is the first choice too, when there are any. */
  alsoFirstForGb?: number[];
}

/**
 * Lot R8 (D-153): every place an entry holds in the range: its own profile and rank, then rank 1
 * in each profile of `also_first_for_gb`.
 */
function placesOf(entry: RangeEntry): { profileGb: number; rank: number }[] {
  return [
    { profileGb: entry.profileGb, rank: entry.rank },
    ...(entry.alsoFirstForGb ?? []).map((profileGb) => ({ profileGb, rank: 1 })),
  ];
}

/** Lot R8: the entry's first place in the menu's order, the least of its places. */
function firstPlace(entry: RangeEntry): { profileGb: number; rank: number } {
  return placesOf(entry).reduce((best, place) =>
    place.profileGb < best.profileGb ||
    (place.profileGb === best.profileGb && place.rank < best.rank)
      ? place
      : best,
  );
}

export interface ModelMenu {
  /** Every alias the menu offers, in its order: the range first, then the others. */
  order: string[];
  /** The aliases of the range, sorted by profile then rank (the server's order for a tie). */
  range: RangeEntry[];
  /** How many `cabinet-*` aliases without the mark were left out (an older server's list). */
  hidden: number;
}

/**
 * The model menu (D-047 (2), server D-122): when the server sends `coding_range` for any alias,
 * the range comes first, sorted by `profile_gb` then `rank`, every other alias after it in the
 * server's order, and a `cabinet-*` alias whose field is `null` (or absent) is left out, since it
 * is the desktop's. A server that sends the field for no alias gets its list as it is. Lot R8
 * (D-153): an alias first in other profiles too (`also_first_for_gb`) is shown once, at the
 * least of its places.
 */
export function modelMenu(models: readonly MenuModel[]): ModelMenu {
  if (!models.some((model) => model.codingRange !== undefined)) {
    return { order: models.map((model) => model.id), range: [], hidden: 0 };
  }
  const range: RangeEntry[] = [];
  const others: string[] = [];
  let hidden = 0;
  for (const model of models) {
    const mark = model.codingRange ?? null;
    if (mark !== null) {
      range.push({
        id: model.id,
        profileGb: mark.profileGb,
        rank: mark.rank,
        ...(mark.alsoFirstForGb === undefined ? {} : { alsoFirstForGb: [...mark.alsoFirstForGb] }),
      });
    } else if (model.id.startsWith(DESKTOP_ALIAS_PREFIX)) {
      hidden += 1;
    } else {
      others.push(model.id);
    }
  }
  // `sort` is stable: a tie keeps the server's order.
  range.sort((a, b) => {
    const first = firstPlace(a);
    const second = firstPlace(b);
    return first.profileGb - second.profileGb || first.rank - second.rank;
  });
  return { order: [...range.map((entry) => entry.id), ...others], range, hidden };
}

/** What `runtimeLooksDown` reads of a card. */
export interface CardFacts {
  tools: boolean;
  vision: boolean;
  maxContextWindow?: number | null;
}

/**
 * Lot P4a: whether the server's list says its engine is down (contract section 2: the list is
 * still returned, from configuration, with `tools` and `vision` false and `max_context_window`
 * `null` for every alias). Only a server that sends `max_context_window` can say so; an empty list
 * is not this case (the server has no chat model).
 */
export function runtimeLooksDown(models: readonly CardFacts[]): boolean {
  return (
    models.length > 0 &&
    models.every((model) => !model.tools && !model.vision && model.maxContextWindow === null)
  );
}

/**
 * Lot P7m (D-121, server D-171): the editor's default the model list names (`default_model`,
 * `coder-medium`), when the menu offers it and it is not a desktop's `cabinet-*` alias (D-035,
 * D-119); `undefined` otherwise, and `startModel` decides as before (an older server).
 */
export function listedStartModel(
  menu: ModelMenu,
  listDefault: string | undefined,
): string | undefined {
  if (listDefault === undefined || listDefault.startsWith(DESKTOP_ALIAS_PREFIX)) {
    return undefined;
  }
  return menu.order.includes(listDefault) ? listDefault : undefined;
}

/**
 * The model a new profile starts with (D-119, the owner's yes to D-107 point 2): the best code
 * model of the machine, never a `cabinet-*` alias (D-035). Among the range's entries that are not
 * `cabinet-*`: those whose profile fits the server's memory (`memoryGb`, `GET /health`), the
 * largest profile, then the lowest rank. Without the memory, or when none fits it: the entry of
 * rank 1 at the profile of the server's default when that default is of the range, else the
 * first such entry. Without any: as before (D-064 (1)), the server's default when it is of the
 * range, else the first of the range, else the first model listed. Lot R8 (D-153): an entry counts
 * as rank 1 in each profile of its `also_first_for_gb`, beside its own place.
 */
export function startModel(
  menu: ModelMenu,
  serverDefault: string | undefined,
  memoryGb?: number,
): string | undefined {
  const coders = menu.range.filter((entry) => !entry.id.startsWith(DESKTOP_ALIAS_PREFIX));
  // Each place of each entry, in the menu's order.
  const places = coders.flatMap((entry) =>
    placesOf(entry).map((place) => ({ id: entry.id, ...place })),
  );
  const fitting =
    memoryGb === undefined ? [] : places.filter((place) => place.profileGb <= memoryGb);
  // `sort` is stable: a tie keeps the menu's order.
  const best = [...fitting].sort((a, b) => b.profileGb - a.profileGb || a.rank - b.rank)[0];
  if (best !== undefined) {
    return best.id;
  }
  const defaultEntry = menu.range.find((entry) => entry.id === serverDefault);
  const atDefault =
    defaultEntry === undefined
      ? undefined
      : places.find((place) => place.profileGb === defaultEntry.profileGb && place.rank === 1);
  const coder = atDefault ?? coders[0];
  if (coder !== undefined) {
    return coder.id;
  }
  return defaultEntry?.id ?? menu.range[0]?.id ?? menu.order[0];
}
