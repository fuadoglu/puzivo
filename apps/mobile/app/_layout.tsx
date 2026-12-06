import { Stack } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { PlayerLanguage } from "../player-text";

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PlayerLanguage>
        <Stack screenOptions={{ headerShown: false }} />
      </PlayerLanguage>
    </GestureHandlerRootView>
  );
}
