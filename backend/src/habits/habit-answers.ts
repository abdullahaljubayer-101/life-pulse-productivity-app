import { daysToShow, type Day, type Habit } from "@life-pulse/shared";
import type { HabitWithDays } from "../ports/habit-repository.ts";

/** Named one by one, so a new column never leaves the API by accident. The repository counts the streak before the days. */
export const toHabit = (habit: HabitWithDays, today: Day): Habit => ({
  id: habit.id,
  name: habit.name,
  goal: habit.goal,
  unit: habit.unit,
  reminderTime: habit.reminderTime,
  stoppedAt: habit.stoppedAt?.toISOString() ?? null,
  createdAt: habit.createdAt.toISOString(),
  isSample: habit.isSample,
  days: daysToShow(habit, habit.days, today),
  streakBefore: habit.streakBefore,
  longestStreak: habit.longestStreak,
});
