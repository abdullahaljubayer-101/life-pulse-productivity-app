import { bestStreak, dayIn, homeTexts, sections, weekOfHabit, type Habit } from "@life-pulse/shared";
import { WeekCircles } from "../../components/week-circles.tsx";
import { useProfile } from "../session/use-session.ts";
import { BigText, HomeTile, TileText } from "./home-tile.tsx";

/** The habit with the longest streak right now. */
export function HabitTile({ habits, className }: { habits: Habit[]; className?: string }) {
  const { timeZone } = useProfile();
  const today = dayIn(timeZone, new Date());
  const best = bestStreak(habits, today);
  if (!best) {
    return (
      <HomeTile section="habits" name={sections.habits.name} className={className}>
        <TileText>{homeTexts.noHabits}</TileText>
      </HomeTile>
    );
  }
  return (
    <HomeTile section="habits" name={best.habit.name} className={className}>
      <div>
        <BigText>{best.text}</BigText>
        <TileText>in a row</TileText>
      </div>
      <div className="mt-auto pt-2">
        <WeekCircles week={weekOfHabit(best.habit, today)} isSmall />
      </div>
    </HomeTile>
  );
}
