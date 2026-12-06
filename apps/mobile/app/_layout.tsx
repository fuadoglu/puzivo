import { Stack } from "expo-router";
import { StatusBar } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { playerPalettes } from "../../../assets/design/player-palette";
import { usePlayerAppearance } from "../player-appearance";
import { PlayerLanguage } from "../player-text";

export default function RootLayout() {
  const appearance = usePlayerAppearance();
  const { background } = playerPalettes[appearance];
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: background }}>
      <PlayerLanguage>
        <StatusBar
          barStyle={appearance === "dark" ? "light-content" : "dark-content"}
        />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: background },
          }}
        />
      </PlayerLanguage>
    </GestureHandlerRootView>
  );
}
