import { logoBars } from "@life-pulse/shared";
import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, View } from "react-native";
import { AppText } from "./app-text.tsx";

/** The bars of the logo move like a pulse. They stand still for people who asked their phone for less motion. */
export function Loading({ text }: { text: string }) {
  const [bars] = useState(() => logoBars.map(() => new Animated.Value(1)));

  useEffect(() => {
    const step = (bar: Animated.Value, toValue: number) =>
      Animated.timing(bar, { toValue, duration: 400, useNativeDriver: true });
    const pulse = Animated.loop(
      Animated.stagger(120, bars.map((bar) => Animated.sequence([step(bar, 0.35), step(bar, 1)]))),
    );
    let isOpen = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((isReduced) => {
      if (isOpen && !isReduced) pulse.start();
    });
    return () => {
      isOpen = false;
      pulse.stop();
    };
  }, [bars]);

  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={text} className="shrink flex-row items-center gap-4">
      <View className="h-8 flex-row items-center gap-1">
        {bars.map((bar, place) => (
          <Animated.View key={place} style={{ height: 32 * logoBars[place]!, opacity: bar }}>
            <View className="w-1.5 grow rounded-full bg-text" />
          </Animated.View>
        ))}
      </View>
      <AppText className="shrink text-base">{text}</AppText>
    </View>
  );
}
