import { weekText, type WeekDay } from "@life-pulse/shared";
import { View } from "react-native";
import { AppText } from "./app-text.tsx";

const looks = {
  block: { border: "border-on-block", full: "bg-on-block", text: "block" },
  page: { border: "border-text", full: "bg-text", text: "text" },
} as const;

interface WeekCirclesProps {
  week: WeekDay[];
  /** On a coloured block, or on one that follows the theme. */
  on: keyof typeof looks;
}

/** One circle for each day of this week. */
export function WeekCircles({ week, on }: WeekCirclesProps) {
  const { border, full, text } = looks[on];
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={weekText(week)} className="max-w-md flex-row justify-between gap-1">
      {week.map(({ day, name, isDone, isToday }) => (
        <View key={day} className="max-w-11 flex-1 items-center gap-1">
          <View className={`aspect-square w-full rounded-full border-2 ${border} ${isDone ? full : isToday ? "" : "opacity-35"}`} />
          <AppText maxFontSizeMultiplier={1.3} weight="semibold" color={text} className="text-xs">
            {name.slice(0, 1)}
          </AppText>
        </View>
      ))}
    </View>
  );
}
