import { View } from "react-native";
import { AppText } from "./app-text.tsx";

/** One sentence about what has just happened. */
export function Notice({ children }: { children: string }) {
  return (
    <View className="rounded-block bg-quiet-surface px-5 py-4">
      <AppText accessibilityLiveRegion="polite">{children}</AppText>
    </View>
  );
}
