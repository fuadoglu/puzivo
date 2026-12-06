export const candidateLocales = [
  "en",
  "az",
  "tr",
  "ru",
  "de",
  "fr",
  "es",
  "pt",
  "it",
  "nl",
  "pl",
  "uk",
  "ar",
  "fa",
  "he",
  "hi",
  "bn",
  "ur",
  "id",
  "ms",
  "vi",
  "th",
  "zh-Hans",
  "zh-Hant",
  "ja",
  "ko",
  "sv",
  "no",
  "da",
  "fi",
] as const;

export type Locale = (typeof candidateLocales)[number];

const defaultLocale = "en";
export const shippedLocales = [
  defaultLocale,
] as const satisfies readonly Locale[];

export {
  createPlayerText,
  PhotoInputError,
  type PlayerCatalog,
} from "./player.js";

type LocalePreferences = {
  manualLocale?: string | null;
  deviceLocales: readonly string[];
  countryFallbackLocale?: string | null;
};

const traditionalChineseRegions = new Set(["HK", "MO", "TW"]);
const rightToLeftLocales = new Set<Locale>(["ar", "fa", "he", "ur"]);

function matchLocale(
  tag: string | undefined | null,
  availableLocales: readonly Locale[],
) {
  if (typeof tag !== "string" || !tag) return undefined;
  let locale: Intl.Locale;
  try {
    locale = new Intl.Locale(tag);
  } catch (error) {
    if (error instanceof RangeError) return undefined;
    throw error;
  }

  let candidate = locale.baseName;
  if (locale.language === "zh" && !locale.script) {
    candidate = traditionalChineseRegions.has(locale.region ?? "")
      ? "zh-Hant"
      : "zh-Hans";
  }
  for (;;) {
    const match = availableLocales.find((available) => available === candidate);
    if (match) return match;
    const lastSubtag = candidate.lastIndexOf("-");
    if (lastSubtag < 0) return undefined;
    candidate = candidate.slice(0, lastSubtag);
  }
}

export function resolveLocale(
  preferences: LocalePreferences,
  availableLocales: readonly Locale[] = shippedLocales,
): Locale {
  const manual = matchLocale(preferences.manualLocale, availableLocales);
  if (manual) return manual;

  for (const tag of preferences.deviceLocales) {
    const device = matchLocale(tag, availableLocales);
    if (device) return device;
  }

  return (
    matchLocale(preferences.countryFallbackLocale, availableLocales) ??
    defaultLocale
  );
}

export function localeDirection(locale: Locale): "rtl" | "ltr" {
  return rightToLeftLocales.has(locale) ? "rtl" : "ltr";
}
