import { dayIn, timeText, type Day } from "./days.ts";
import { bestHabit, streakOf } from "./habit-rules.ts";
import type { Habit } from "./habit.ts";
import type { Home } from "./overview.ts";
import { byDue, isDoneOn } from "./todo-lists.ts";
import type { Todo } from "./todo.ts";

export interface TodayTodos {
  /** Still to do, the next one first. */
  open: Todo[];
  /** The newest first. */
  done: Todo[];
  /** Like "3/5". */
  text: string;
}

/** The to-dos of today on Home. Something from yesterday is still to do today. */
export function todayTodos(todos: Home["todos"], { timeZone, now }: { timeZone: string; now: Date }): TodayTodos {
  const today = dayIn(timeZone, now);
  const open = todos.filter(({ completedAt, dueDay }) => completedAt === null && dueDay !== null && dueDay <= today).sort(byDue);
  const done = todos
    .filter((todo) => isDoneOn(todo, today, timeZone))
    .sort((a, b) => (b.completedAt! > a.completedAt! ? 1 : b.completedAt! < a.completedAt! ? -1 : 0));
  return { open, done, text: `${done.length}/${done.length + open.length}` };
}

/** Like "Next, at 5:30 pm". */
export const nextText = ({ dueTime }: Todo): string => (dueTime === null ? "Next, any time today" : `Next, at ${timeText(dueTime)}`);

/** The habit with the longest streak right now, like "12 days". */
export function bestStreak(habits: Habit[], today: Day): { habit: Habit; text: string } | null {
  const habit = bestHabit(habits, today);
  if (!habit) return null;
  const streak = streakOf(habit, today);
  return { habit, text: streak === 1 ? "1 day" : `${streak} days` };
}

export const homeTexts = {
  noTodos: "Nothing is planned for today.",
  allDone: "Everything is done for today.",
  noHabits: "No habits yet",
  noProject: "No open project",
  notBuilt: "Not built yet",
  noGroups: "No groups yet",
} as const;

/** Goes up and down like the bars of the logo. */
const pulse = [0.55, 0.78, 1, 0.76, 0.5];
const mostBars = 5;

/** A picture and no number: with more to-dos than bars, each bar stands for some of them. */
export function pulseBars(done: number, all: number): { height: number; isDone: boolean }[] {
  const bars = Math.min(all, mostBars);
  const full = all === 0 ? 0 : done === all ? bars : Math.floor((done / all) * bars);
  return pulse.slice(0, bars).map((height, place) => ({ height, isDone: place < full }));
}
