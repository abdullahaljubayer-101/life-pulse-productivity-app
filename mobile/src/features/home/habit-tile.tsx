import { bestStreak, dayIn, homeTexts, sections, weekOfHabit, type Habit } from "@life-pulse/shared";
import { View } from "react-native";
import { WeekCircles } from "../../components/week-circles.tsx";
import { useProfile } from "../session/use-session.ts";
import { BigText, HomeTile, TileText } from "./home-tile.tsx";

/** The habit with the longest streak right now. */
export function HabitTile({ habits }: { habits: Habit[] }) {
  const { timeZone } = useProfile();
  const today = dayIn(timeZone, new Date());
  const best = bestStreak(habits, today);
  if (!best) {
    return (
      <HomeTile section="habits" name={sections.habits.name} label={homeTexts.noHabits} className="min-h-40 grow">
        <TileText>{homeTexts.noHabits}</TileText>
      </HomeTile>
    );
  }
  return (
    <HomeTile section="habits" name={best.habit.name} label={`${best.text} in a row`} className="min-h-40 grow">
      <View>
        <BigText>{best.text}</BigText>
        <TileText>in a row</TileText>
      </View>
      <View className="mt-auto pt-2">
        <WeekCircles week={weekOfHabit(best.habit, today)} on="block" />
      </View>
    </HomeTile>
  );
}
