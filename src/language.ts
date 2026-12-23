/**
 * The language the model answers in (Lot P3, D-061, the owner's rule of 4 December 2026): the
 * language set in the desktop application of the same family, the user's central interface (its
 * `settings.json`, field `locale`, a BCP 47 tag such as `fr-FR`), else English; the model changes it
 * only when the user explicitly asks in the conversation. The panel's own texts stay English; this
 * names, in the English system prompt, the language of the answers.
 *
 * Measured first (D-060 (5)): a rule that names no language ("the language of the user's own
 * messages") let a role's French instructions make every answer French, and a sentence about the
 * instructions' language made English answers drift to German and Spanish.
 *
 * Pure: the file is read by the caller.
 */

/** The languages the desktop application offers today, by the first part of the tag. */
export const ANSWER_LANGUAGES: Readonly<Record<string, string>> = {
  en: "English",
  fr: "French",
};

/** The language when the desktop gives none, or one the panel does not name. */
export const DEFAULT_ANSWER_LANGUAGE = "English";

/** A BCP 47 tag as the desktop writes it (`fr-FR`, `en-US`, `fr`). */
const LOCALE_PATTERN = /^([A-Za-z]{2,3})(?:[-_][A-Za-z0-9]{1,8}){0,3}$/;

/** The `locale` of the desktop's settings text; `undefined` for anything else. */
export function parseDesktopLocale(text: string): string | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  const locale =
    typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)["locale"]
      : undefined;
  return typeof locale === "string" && LOCALE_PATTERN.test(locale) ? locale : undefined;
}

/** The language named in the prompt for a locale (English when it is absent or not offered). */
export function answerLanguageOf(locale: string | undefined): string {
  const primary = locale === undefined ? undefined : LOCALE_PATTERN.exec(locale)?.[1];
  return (
    (primary === undefined ? undefined : ANSWER_LANGUAGES[primary.toLowerCase()]) ??
    DEFAULT_ANSWER_LANGUAGE
  );
}

/** The short code a log line may carry for the language (closed list), never the tag itself. */
export function answerLanguageCode(language: string): string {
  return Object.keys(ANSWER_LANGUAGES).find((code) => ANSWER_LANGUAGES[code] === language) ?? "en";
}

/** The system prompt's last sentence: the answer's language, by name. */
export function languageSentence(language: string): string {
  return `Answer only in ${language}, even after many tool results, unless the user explicitly asks you to answer in another language.`;
}
