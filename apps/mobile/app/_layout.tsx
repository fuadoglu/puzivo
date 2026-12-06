import { Stack } from "expo-router";
import { useEffect, useState } from "react";
import { AccessibilityInfo, StatusBar } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { playerPalettes } from "../../../assets/design/player-palette";
import { usePlayerAppearance } from "../player-appearance";
import { PlayerLanguage } from "../player-text";
import { observeReducedMotion } from "../reduced-motion";

export default function RootLayout() {
  const appearance = usePlayerAppearance();
  const { background } = playerPalettes[appearance];
  const [reduceMotion, setReduceMotion] = useState(true);
  useEffect(() => observeReducedMotion(AccessibilityInfo, setReduceMotion), []);
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: background }}>
      <PlayerLanguage>
        <StatusBar
          barStyle={appearance === "dark" ? "light-content" : "dark-content"}
        />
        <Stack
          screenOptions={{
            animation: reduceMotion ? "none" : "default",
            headerShown: false,
            contentStyle: { backgroundColor: background },
          }}
        />
      </PlayerLanguage>
    </GestureHandlerRootView>
  );
}
