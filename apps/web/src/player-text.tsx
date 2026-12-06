import {
  createLocalePreference,
  createPlayerText,
  localeDirection,
  localeNames,
  localePreferenceKey,
  resolveLocale,
  shippedLocales,
} from "@puzivo/localization";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";

const preference = createLocalePreference(
  {
    async read() {
      return localStorage.getItem(localePreferenceKey);
    },
    async write(value) {
      if (value === null) localStorage.removeItem(localePreferenceKey);
      else localStorage.setItem(localePreferenceKey, value);
    },
  },
  shippedLocales,
);

const PlayerText = createContext(createPlayerText("en"));

export function usePlayerText() {
  return useContext(PlayerText);
}

export function PlayerLanguage({ children }: { children: ReactNode }) {
  const selected = useSyncExternalStore(
    preference.subscribe,
    preference.getSnapshot,
  );
  const [deviceLocales, setDeviceLocales] = useState(() => navigator.languages);
  const locale = resolveLocale({ manualLocale: selected.value, deviceLocales });
  const text = useMemo(() => createPlayerText(locale), [locale]);

  useEffect(() => {
    void preference.reload();
    function updateLocale() {
      setDeviceLocales(navigator.languages);
    }
    function updatePreference(event: StorageEvent) {
      if (event.key === localePreferenceKey || event.key === null)
        void preference.reload();
    }
    window.addEventListener("languagechange", updateLocale);
    window.addEventListener("storage", updatePreference);
    return () => {
      window.removeEventListener("languagechange", updateLocale);
      window.removeEventListener("storage", updatePreference);
    };
  }, []);

  useLayoutEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = localeDirection(locale);
  }, [locale]);

  return (
    <PlayerText.Provider value={text}>
      {children}
      {shippedLocales.length > 1 && (
        <section
          className="photo-navigation"
          aria-label={text.messages.language}
        >
          <label htmlFor="player-language">{text.messages.language}</label>
          <select
            id="player-language"
            className="button"
            value={selected.value ?? ""}
            disabled={!selected.ready || selected.saving}
            onChange={(event) => {
              const value = event.currentTarget.value;
              const choice = shippedLocales.find((item) => item === value);
              if (value === "" || choice)
                void preference.choose(choice ?? null);
            }}
          >
            <option value="">{text.messages.deviceLanguage}</option>
            {shippedLocales.map((item) => (
              <option key={item} value={item} lang={item}>
                {localeNames[item]}
              </option>
            ))}
          </select>
          {selected.failed && (
            <p role="status">{text.messages.localePreferenceFailed}</p>
          )}
        </section>
      )}
    </PlayerText.Provider>
  );
}
