import { dayIn, timeText } from "./days.ts";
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
