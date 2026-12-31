import { addDays, daysToCorrect, daysToTick, isReached, type Day, type Habit, type HabitDay } from "@life-pulse/shared";
import type { HabitWithDays } from "../ports/habit-repository.ts";

/** The first day that can still be corrected. The repository counts the streak before it. */
export const firstDayToTick = (today: Day): Day => addDays(today, -daysToCorrect);

/** With every day that can be corrected, also the ones without a tick. So the apps know the goal of each. */
export function toHabit(habit: HabitWithDays, today: Day): Habit {
  const { id, name, goal, unit, reminderTime, isSample, streakBefore, longestStreak, round } = habit;
  const days = daysToTick(today).reverse().map((day): HabitDay => {
    const saved = habit.days.find((one) => one.day === day);
    if (!saved) return { day, count: 0, goal, isEarlier: false };
    // Today can still be done for the new streak.
    const isOpen = day === today && !isReached(saved);
    return { day, count: saved.count, goal: saved.goal, isEarlier: saved.round !== round && !isOpen };
  });
  return {
    id,
    name,
    goal,
    unit,
    reminderTime,
    stoppedAt: habit.stoppedAt?.toISOString() ?? null,
    createdAt: habit.createdAt.toISOString(),
    isSample,
    days,
    streakBefore,
    longestStreak,
  };
}
