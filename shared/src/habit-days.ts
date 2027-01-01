import { addDays, type Day } from "./days.ts";
import { countAfter, countWhen, daysToTick, isReached, type HabitTap } from "./habit-rules.ts";
import { daysToCorrect, type HabitDay } from "./habit.ts";
import { refused, refusedInput } from "./refused.ts";

// How the days of a habit change. The API and the phone without internet work with the same rules.

/** One day as it is saved. The goal and the round stay when the habit changes later. */
export interface SavedDay {
  day: Day;
  count: number;
  goal: number;
  round: number;
}

interface HabitNow {
  goal: number;
  /** Goes up when a stopped habit starts again. A streak only has days of the same round. */
  round: number;
}

/** The first day that can still be corrected. */
export const firstDayToTick = (today: Day): Day => addDays(today, -daysToCorrect);

export function requireDayToTick(day: Day, today: Day): void {
  if (day > today || day < firstDayToTick(today)) throw refusedInput("day", `You can change today and the ${daysToCorrect} days before.`);
}
/** Somebody can tick it off for a moment before it was stopped, when the phone had no internet then. */
export function requireRunning(stoppedAt: string | null, at: string): void {
  if (stoppedAt !== null && at >= stoppedAt) throw refused("not_allowed", "This habit is stopped. Please start it again first.");
}

const emptyDay = ({ goal, round }: HabitNow, day: Day): SavedDay => ({ day, count: 0, goal, round });

/** The day after this tap. `before` is how it is saved now, if it is. */
export function dayAfterTap(habit: HabitNow, before: SavedDay | undefined, { day, ...tap }: HabitTap, today: Day): SavedDay {
  const now = before ?? emptyDay(habit, day);
  // Today can still become the first day of the streak that began when the habit was started again.
  const round = day === today && !isReached(now) ? habit.round : now.round;
  const count = "add" in tap ? countAfter(now.count, tap.add) : countWhen(tap.isDone, now);
  return { day, goal: now.goal, round, count };
}

/**
 * Before the goal changes or the habit starts again, the days before today are written down as they are. So they keep
 * their goal and their round, also when somebody corrects them later. One day more, for a person who changes the time zone.
 */
export function missingPastDays(habit: HabitNow, saved: { day: Day }[], today: Day): SavedDay[] {
  const missing: SavedDay[] = [];
  for (let day = addDays(firstDayToTick(today), -1); day < today; day = addDays(day, 1)) {
    if (!saved.some((one) => one.day === day)) missing.push(emptyDay(habit, day));
  }
  return missing;
}

/** Today counts with the new goal, also when something is on it already. */
export const daysWithNewGoal = <One extends SavedDay>(saved: One[], today: Day, goal: number): One[] =>
  saved.filter(({ day }) => day >= today).map((day) => ({ ...day, goal }));

/** Every day that can be corrected, also the ones without a tick. So the apps know the goal of each. */
export function daysToShow({ goal, round }: HabitNow, saved: SavedDay[], today: Day): HabitDay[] {
  return daysToTick(today).reverse().map((day) => {
    const one = saved.find((found) => found.day === day);
    if (!one) return { day, count: 0, goal, isEarlier: false };
    // Today can still be done for the new streak.
    const isOpen = day === today && !isReached(one);
    return { day, count: one.count, goal: one.goal, isEarlier: one.round !== round && !isOpen };
  });
}
