import type { Locale } from "./index.js";

export const localePreferenceKey = "puzivo.player.locale.v1";

export const localeNames = {
  en: "English",
  az: "Azərbaycan dili",
  tr: "Türkçe",
  ru: "Русский",
  de: "Deutsch",
  fr: "Français",
  es: "Español",
  pt: "Português",
  it: "Italiano",
  nl: "Nederlands",
  pl: "Polski",
  uk: "Українська",
  ar: "العربية",
  fa: "فارسی",
  he: "עברית",
  hi: "हिन्दी",
  bn: "বাংলা",
  ur: "اردو",
  id: "Bahasa Indonesia",
  ms: "Bahasa Melayu",
  vi: "Tiếng Việt",
  th: "ไทย",
  "zh-Hans": "简体中文",
  "zh-Hant": "繁體中文",
  ja: "日本語",
  ko: "한국어",
  sv: "Svenska",
  no: "Norsk",
  da: "Dansk",
  fi: "Suomi",
} satisfies Record<Locale, string>;

// Device-region defaults are only language hints. Account and advertising
// geography use separate APIs and never read this table.
const regionLocales = new Map<string, Locale>([
  ["AZ", "az"],
  ["TR", "tr"],
  ["RU", "ru"],
  ["DE", "de"],
  ["AT", "de"],
  ["FR", "fr"],
  ["ES", "es"],
  ["MX", "es"],
  ["AR", "es"],
  ["CO", "es"],
  ["PT", "pt"],
  ["BR", "pt"],
  ["IT", "it"],
  ["NL", "nl"],
  ["PL", "pl"],
  ["UA", "uk"],
  ["EG", "ar"],
  ["SA", "ar"],
  ["IR", "fa"],
  ["IL", "he"],
  ["IN", "hi"],
  ["BD", "bn"],
  ["PK", "ur"],
  ["ID", "id"],
  ["MY", "ms"],
  ["VN", "vi"],
  ["TH", "th"],
  ["CN", "zh-Hans"],
  ["TW", "zh-Hant"],
  ["HK", "zh-Hant"],
  ["MO", "zh-Hant"],
  ["JP", "ja"],
  ["KR", "ko"],
  ["SE", "sv"],
  ["NO", "no"],
  ["DK", "da"],
  ["FI", "fi"],
]);

export function localeFallbackForRegion(region: string | null | undefined) {
  return region ? (regionLocales.get(region.toUpperCase()) ?? null) : null;
}

type LocaleStorage = {
  read(): Promise<string | null>;
  write(value: Locale | null): Promise<void>;
};

type Preference = Readonly<{
  value: Locale | null;
  ready: boolean;
  saving: boolean;
  failed: boolean;
}>;

export function createLocalePreference(
  storage: LocaleStorage,
  available: readonly Locale[],
) {
  let snapshot: Preference = {
    value: null,
    ready: false,
    saving: false,
    failed: false,
  };
  let revision = 0;
  const listeners = new Set<() => void>();

  function publish(next: Preference) {
    snapshot = next;
    for (const listener of listeners) listener();
  }

  async function reload() {
    if (snapshot.saving) return;
    const requested = ++revision;
    let value: Locale | null = null;
    let failed = false;
    try {
      const stored = await storage.read();
      value = available.find((locale) => locale === stored) ?? null;
    } catch {
      failed = true;
    }
    if (requested === revision)
      publish({ value, ready: true, saving: false, failed });
  }

  async function choose(value: Locale | null) {
    if (
      !snapshot.ready ||
      snapshot.saving ||
      (value !== null && !available.includes(value))
    )
      return false;
    revision++;
    publish({ ...snapshot, saving: true, failed: false });
    try {
      await storage.write(value);
      publish({ value, ready: true, saving: false, failed: false });
      return true;
    } catch {
      publish({ ...snapshot, saving: false, failed: true });
      return false;
    }
  }

  return {
    reload,
    choose,
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
