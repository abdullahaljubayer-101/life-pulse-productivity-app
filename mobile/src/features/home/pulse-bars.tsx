import { pulseBars } from "@life-pulse/shared";
import { View } from "react-native";

/** The bars of the logo as a picture of the day: one for each to-do, and full when it is done. */
export function PulseBars({ done, all }: { done: number; all: number }) {
  return (
    <View className="h-16 flex-row items-end gap-1.5">
      {pulseBars(done, all).map(({ height, isDone }, place) => (
        <View key={place} className={`w-5 rounded-full border-2 border-on-block ${isDone ? "bg-on-block" : ""}`} style={{ height: `${height * 100}%` }} />
      ))}
    </View>
  );
}
