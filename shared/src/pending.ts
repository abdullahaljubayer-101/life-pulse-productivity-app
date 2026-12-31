import type { Habit } from "./habit.ts";
import { withTaps, type HabitTap } from "./habit-rules.ts";
import { withTicks, type TodoTick } from "./todo-lists.ts";
import type { Todo } from "./todo.ts";

/** Quick changes that are still on their way to the API. */
export interface Pending {
  ticks: { id: string; change: TodoTick }[];
  taps: { id: string; change: HabitTap }[];
}

/** Shows them in every answer, because lists of to-dos and habits have the same names everywhere. */
export function withPending<Answer extends object>(answer: Answer, { ticks, taps }: Pending): Answer {
  const { todos, habits } = answer as { todos?: Todo[] | number; habits?: Habit[] | number };
  return {
    ...answer,
    ...(Array.isArray(todos) && { todos: withTicks(todos, ticks) }),
    ...(Array.isArray(habits) && { habits: withTaps(habits, taps) }),
  };
}

/** Belongs to one tap, so the API counts it once. It only has to be another one than the last taps of the same day. */
export const newTapId = (): string =>
  "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
