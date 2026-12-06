import { Canvas, Path, Skia } from "@shopify/react-native-skia";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { GestureDetector, useTapGesture } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { SafeAreaView } from "react-native-safe-area-context";

export default function NativeModuleSmoke() {
  const [gestureRan, setGestureRan] = useState(false);
  const offset = useSharedValue(0);
  const path = useMemo(() => Skia.Path.Circle(32, 32, 24), []);
  const tap = useTapGesture({
    onActivate: () => {
      "worklet";
      offset.value = 8;
      scheduleOnRN(setGestureRan, true);
    },
  });
  const animated = useAnimatedStyle(() => ({
    transform: [{ translateX: offset.value }],
  }));

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <View style={{ padding: 24 }}>
        <Text>Native module smoke</Text>
        <Text>
          {"HermesInternal" in globalThis
            ? "Hermes active"
            : "Hermes unavailable"}
        </Text>
        <Text>
          {path.contains(32, 32) ? "Skia path active" : "Skia path unavailable"}
        </Text>
        <Canvas style={{ width: 64, height: 64 }}>
          <Path path={path} color="#215e32" />
        </Canvas>
        <GestureDetector gesture={tap}>
          <Animated.View style={[{ padding: 24 }, animated]}>
            <Text>Run native gesture</Text>
          </Animated.View>
        </GestureDetector>
        <Text>
          {gestureRan ? "Native worklet ran" : "Native worklet waiting"}
        </Text>
      </View>
    </SafeAreaView>
  );
}
