import { addDays, countAfter, countWhen, isReached, type Day, type HabitTap } from "@life-pulse/shared";
import type { HabitWithDays, StoredHabitDay } from "../ports/habit-repository.ts";
import { firstDayToTick } from "./habit-answers.ts";

/** Enough for a request that arrives twice. */
const rememberedTaps = 50;

const emptyDay = ({ goal, round }: HabitWithDays, day: Day): StoredHabitDay => ({ day, count: 0, goal, round, tapIds: [] });
const dayOf = (habit: HabitWithDays, day: Day) => habit.days.find((one) => one.day === day) ?? emptyDay(habit, day);

/** The day after this tap, or `null` when the tap was counted already. */
export function dayAfterTap(habit: HabitWithDays, { day, ...tap }: HabitTap, today: Day): StoredHabitDay | null {
  const before = dayOf(habit, day);
  // Today can still become the first day of the streak that began when the habit was started again.
  const round = day === today && !isReached(before) ? habit.round : before.round;
  if (!("add" in tap)) return { ...before, round, count: countWhen(tap.isDone, before) };
  if (before.tapIds.includes(tap.tapId)) return null;
  return { ...before, round, count: countAfter(before.count, tap.add), tapIds: [...before.tapIds, tap.tapId].slice(-rememberedTaps) };
}

/**
 * Before the goal changes or the habit starts again, the days before today are written down as they are. So they keep
 * their goal and their round, also when somebody corrects them later. One day more, for a person who changes the time zone.
 */
export function pastDays(habit: HabitWithDays, today: Day): StoredHabitDay[] {
  const missing: StoredHabitDay[] = [];
  for (let day = addDays(firstDayToTick(today), -1); day < today; day = addDays(day, 1)) {
    if (!habit.days.some((one) => one.day === day)) missing.push(emptyDay(habit, day));
  }
  return missing;
}

/** Today counts with the new goal, also when something is on it already. */
export const daysWithNewGoal = (habit: HabitWithDays, today: Day, goal: number): StoredHabitDay[] =>
  habit.days.filter(({ day }) => day >= today).map((day) => ({ ...day, goal }));
