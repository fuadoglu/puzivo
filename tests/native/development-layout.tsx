import { Link, Stack } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaView } from "react-native-safe-area-context";

export default function DevelopmentLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Stack screenOptions={{ headerShown: false }} />
      <SafeAreaView edges={["bottom"]} style={{ paddingHorizontal: 16 }}>
        <Link href="/native-module-smoke" style={{ paddingVertical: 12 }}>
          Open native module checks
        </Link>
      </SafeAreaView>
    </GestureHandlerRootView>
  );
}
