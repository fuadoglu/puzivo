import { playerTouchTarget } from "../../assets/design/player-palette";
import { playerStyleVariants, usePlayerAppearance } from "./player-appearance";
import {
  createLocalePreference,
  createPlayerText,
  localeFallbackForRegion,
  localeNames,
  localePreferenceKey,
  resolveLocale,
  shippedLocales,
} from "@puzivo/localization";
import { useLocales } from "expo-localization";
import Storage from "expo-sqlite/kv-store";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

const preference = createLocalePreference(
  {
    read: () => Storage.getItem(localePreferenceKey),
    write: (value) =>
      value === null
        ? Storage.removeItem(localePreferenceKey)
        : Storage.setItem(localePreferenceKey, value),
  },
  shippedLocales,
);

const PlayerText = createContext(createPlayerText("en"));

export function usePlayerText() {
  return useContext(PlayerText);
}

export function PlayerLanguage({ children }: { children: ReactNode }) {
  const device = useLocales();
  const selected = useSyncExternalStore(
    preference.subscribe,
    preference.getSnapshot,
  );
  const locale = resolveLocale({
    manualLocale: selected.value,
    deviceLocales: device.map(({ languageTag }) => languageTag),
    countryFallbackLocale: localeFallbackForRegion(device[0]?.regionCode),
  });
  const text = useMemo(() => createPlayerText(locale), [locale]);
  useEffect(() => {
    void preference.reload();
  }, []);
  return <PlayerText.Provider value={text}>{children}</PlayerText.Provider>;
}

export function LanguagePicker() {
  const styles = stylesByAppearance[usePlayerAppearance()];
  const { messages } = usePlayerText();
  const selected = useSyncExternalStore(
    preference.subscribe,
    preference.getSnapshot,
  );
  const [open, setOpen] = useState(false);
  if (shippedLocales.length < 2) return null;

  const choices = [
    { value: null, label: messages.deviceLanguage },
    ...shippedLocales.map((locale) => ({
      value: locale,
      label: localeNames[locale],
    })),
  ];
  return (
    <View style={styles.options}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((current) => !current)}
        style={styles.button}
      >
        <Text style={styles.label}>{messages.language}</Text>
      </Pressable>
      {open &&
        choices.map(({ value, label }) => (
          <Pressable
            key={value ?? "device"}
            accessibilityLanguage={value ?? undefined}
            accessibilityRole="radio"
            accessibilityState={{
              checked: selected.value === value,
              disabled: !selected.ready || selected.saving,
            }}
            disabled={!selected.ready || selected.saving}
            onPress={async () => {
              if (await preference.choose(value)) setOpen(false);
            }}
            style={styles.button}
          >
            <Text style={styles.label}>{label}</Text>
          </Pressable>
        ))}
      {selected.failed && (
        <Text accessibilityRole="alert" style={styles.label}>
          {messages.localePreferenceFailed}
        </Text>
      )}
    </View>
  );
}

const stylesByAppearance = playerStyleVariants((palette) =>
  StyleSheet.create({
    options: { gap: 8, alignSelf: "flex-start", marginTop: 12 },
    button: {
      minHeight: playerTouchTarget,
      minWidth: playerTouchTarget,
      justifyContent: "center",
      paddingHorizontal: 12,
      paddingVertical: 8,
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderWidth: 1,
      borderRadius: 10,
    },
    label: { color: palette.foreground, fontSize: 14, fontWeight: "600" },
  }),
);
