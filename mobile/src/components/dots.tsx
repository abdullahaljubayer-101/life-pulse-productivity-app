import { View } from "react-native";
import { ProgressBar } from "./progress-bar.tsx";

/** With more than this, the dots would be too small to count. */
const mostDots = 12;

/** One dot for each to-do of a project, on a coloured block. A big project gets a bar. */
export function Dots({ done, all }: { done: number; all: number }) {
  if (all > mostDots) return <ProgressBar label="Done" share={done / all} />;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${done} of ${all} done`} className="flex-row gap-1.5">
      {Array.from({ length: all }, (_, place) => (
        <View key={place} className={`h-6 max-w-8 flex-1 rounded-full border-2 border-on-block ${place < done ? "bg-on-block" : ""}`} />
      ))}
    </View>
  );
}
