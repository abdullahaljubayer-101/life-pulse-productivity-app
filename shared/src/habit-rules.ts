import { addDays, dayText, timeText, weekdayNames, weekdayOf, type Day } from "./days.ts";
import { daysToCorrect, mostCounted, type Habit, type HabitDay } from "./habit.ts";

/** A tap that is still on its way to the API. It keeps its day, also when midnight passes in between. */
export type HabitTap = { day: Day } & ({ isDone: boolean } | { tapId: string; add: 1 | -1 });

export const isReached = ({ count, goal }: Pick<HabitDay, "count" | "goal">): boolean => count >= goal;
/** What one tap makes out of a number. The API and both apps count in the same way. */
export const countAfter = (count: number, add: number): number => Math.min(Math.max(count + add, 0), mostCounted);

/** A day that the API does not know yet, because it began while the app was open, has nothing on it. */
export const dayOfHabit = ({ days, goal }: Habit, day: Day): HabitDay =>
  days.find((one) => one.day === day) ?? { day, count: 0, goal, isEarlier: false };

/** Shows the taps on top of what the API has said. */
export function withTaps(habits: Habit[], taps: { id: string; change: HabitTap }[]): Habit[] {
  if (taps.length === 0) return habits;
  return habits.map((habit) => taps.filter(({ id }) => id === habit.id).reduce((before, { change }) => withTap(before, change), habit));
}

function withTap(habit: Habit, tap: HabitTap): Habit {
  const before = dayOfHabit(habit, tap.day);
  const count = "add" in tap ? countAfter(before.count, tap.add) : countWhen(tap.isDone, before);
  return { ...habit, days: [...habit.days.filter(({ day }) => day !== tap.day), { ...before, count }] };
}

/** A day that is done already keeps its number, for somebody who had nine glasses and not eight. */
export const countWhen = (isDone: boolean, { count, goal }: Pick<HabitDay, "count" | "goal">): number =>
  isDone ? Math.max(count, goal) : 0;

/**
 * How many days in a row were done. Today does not break a streak, because it is not over yet. Days from before the
 * habit was stopped do not count.
 */
export function streakOf(habit: Habit, today: Day): number {
  const first = habit.days.reduce((earliest, { day }) => (day < earliest ? day : earliest), today);
  const isDone = (day: Day) => {
    const one = dayOfHabit(habit, day);
    return isReached(one) && !one.isEarlier;
  };
  let streak = 0;
  for (let day = isDone(today) ? today : addDays(today, -1); day >= first; day = addDays(day, -1)) {
    if (!isDone(day)) return streak;
    streak += 1;
  }
  return streak + habit.streakBefore;
}

export const longestStreakOf = (habit: Habit, today: Day): number => Math.max(habit.longestStreak, streakOf(habit, today));

/** The one with the longest streak right now, for Home. The older one wins when two are the same. */
export function bestHabit(habits: Habit[], today: Day): Habit | null {
  const running = habits.filter(({ stoppedAt }) => stoppedAt === null).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  return running.reduce<Habit | null>((best, one) => (!best || streakOf(one, today) > streakOf(best, today) ? one : best), null);
}

export interface WeekDay {
  day: Day;
  /** Like "Monday". */
  name: string;
  isDone: boolean;
  isToday: boolean;
}

/** This week from Monday to Sunday. */
export function weekOfHabit(habit: Habit, today: Day): WeekDay[] {
  const monday = addDays(today, 1 - weekdayOf(today));
  return weekdayNames.map((name, place) => {
    const day = addDays(monday, place);
    return { day, name, isDone: day <= today && isReached(dayOfHabit(habit, day)), isToday: day === today };
  });
}
/** For somebody who cannot see the seven circles. */
export function weekText(week: WeekDay[]): string {
  const done = week.filter(({ isDone }) => isDone).map(({ name }) => name);
  return done.length === 0 ? "This week: no day done yet" : `This week: ${done.join(", ")} done`;
}

/** Today first, and then the days that can still be corrected. */
export const daysToTick = (today: Day): Day[] => Array.from({ length: daysToCorrect + 1 }, (_, before) => addDays(today, -before));

const daysInRow = (count: number) => (count === 1 ? "1 day in a row" : `${count} days in a row`);
export const streakText = (streak: number): string => (streak === 0 ? "No streak yet" : daysInRow(streak));

export const isCounted = ({ goal }: Pick<Habit, "goal">): boolean => goal > 1;
/** Like "6 of 8 glasses". */
export const countText = ({ count, goal }: Pick<HabitDay, "count" | "goal">, unit: string): string => [`${count} of ${goal}`, unit].filter(Boolean).join(" ");

/** The line below the name, like "6 of 8 glasses today, 3 days in a row". */
export function habitDetail(habit: Habit, today: Day): string {
  const streak = streakOf(habit, today);
  if (!isCounted(habit)) return streakText(streak);
  const now = `${countText(dayOfHabit(habit, today), habit.unit)} today`;
  return streak === 0 ? now : `${now}, ${daysInRow(streak)}`;
}

/** Like "Every day, reminder at 8:00 pm" for the list of stopped habits and the search. */
export function habitRuleText({ goal, unit, reminderTime }: Habit): string {
  const often = goal === 1 ? "Every day" : `${[goal, unit].filter(Boolean).join(" ")} a day`;
  return reminderTime === null ? often : `${often}, reminder at ${timeText(reminderTime)}`;
}

/** "Today", "Yesterday", "Tuesday" or "Last Thursday", because it is never more than a week ago. */
export function shortDayText(day: Day, today: Day): string {
  if (day >= addDays(today, -1)) return dayText(day, today);
  const name = weekdayNames[weekdayOf(day) - 1]!;
  // It has the same name as today.
  return day === addDays(today, -7) ? `Last ${name}` : name;
}
