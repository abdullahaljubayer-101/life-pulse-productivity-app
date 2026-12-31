import { addDays, dayIn, dayText, timeText, type Day } from "./days.ts";
import { dueDaysBetween, repeatText } from "./repeating.ts";
import type { Priority, Project, Step, Todo } from "./todo.ts";

/** A quick change that is still on its way to the API: a to-do or one of its steps is ticked off, or not any more. */
export type TodoTick = { isDone: boolean; at: string } | { stepId: string; isDone: boolean };

/** Shows the changes on top of what the API has said. */
export function withTicks(todos: Todo[], ticks: { id: string; change: TodoTick }[]): Todo[] {
  if (ticks.length === 0) return todos;
  return todos.map((todo) => ticks.filter(({ id }) => id === todo.id).reduce((before, { change }) => withTick(before, change), todo));
}

function withTick(todo: Todo, tick: TodoTick): Todo {
  if (!("stepId" in tick)) return { ...todo, completedAt: tick.isDone ? tick.at : null };
  const { stepId, isDone } = tick;
  return { ...todo, steps: todo.steps.map((step): Step => (step.id === stepId ? { ...step, isDone } : step)) };
}

const rank: Record<Priority, number> = { high: 0, normal: 1, low: 2 };

/** By day, then by time. What has none comes last, and then the more important one is first. */
export function byDue(a: Todo, b: Todo): number {
  const late = "9999";
  return (
    compare(a.dueDay ?? late, b.dueDay ?? late) ||
    compare(a.dueTime ?? late, b.dueTime ?? late) ||
    rank[a.priority] - rank[b.priority] ||
    compare(a.createdAt, b.createdAt) ||
    compare(a.id, b.id)
  );
}
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const newestDoneFirst = (a: Todo, b: Todo) => compare(b.completedAt ?? "", a.completedAt ?? "");

export interface TodoList {
  key: "now" | "done" | "tomorrow" | "later" | "someday";
  name: string;
  todos: Todo[];
}

/** The parts of the page "To-dos". Something from yesterday is still to do today. Empty parts are left out. */
export function todoListsOf(todos: Todo[], { timeZone, now }: { timeZone: string; now: Date }): TodoList[] {
  const today = dayIn(timeZone, now);
  const tomorrow = addDays(today, 1);
  const open = todos.filter(({ completedAt }) => completedAt === null).sort(byDue);
  const due = (isWanted: (day: Day) => boolean) => open.filter(({ dueDay }) => dueDay !== null && isWanted(dueDay));
  const isDoneToday = ({ completedAt }: Todo) => completedAt !== null && dayIn(timeZone, new Date(completedAt)) === today;
  const lists: TodoList[] = [
    { key: "now", name: "Still to do", todos: due((day) => day <= today) },
    { key: "done", name: "Done today", todos: todos.filter(isDoneToday).sort(newestDoneFirst) },
    { key: "tomorrow", name: "Tomorrow", todos: due((day) => day === tomorrow) },
    { key: "later", name: "Later", todos: due((day) => day > tomorrow) },
    { key: "someday", name: "Without a date", todos: open.filter(({ dueDay }) => dueDay === null) },
  ];
  return lists.filter((list) => list.todos.length > 0);
}

/** The to-dos of a project: what comes next, and what is done with the newest first. */
export function projectListsOf(todos: Todo[]): { next: Todo[]; done: Todo[] } {
  return {
    next: todos.filter(({ completedAt }) => completedAt === null).sort(byDue),
    done: todos.filter(({ completedAt }) => completedAt !== null).sort(newestDoneFirst),
  };
}

/** Which things the line below a title leaves out, because the page says them already. */
interface Known {
  today: Day;
  /** The day that the list is about. */
  day?: Day;
  isInProject?: boolean;
}

/** The line below the title, like "8:00 pm, every month" or "Yesterday, 4:00 pm, Home". */
export function todoDetail(todo: Todo, { today, day, isInProject = false }: Known): string {
  const { dueDay, dueTime, repeat, project, category } = todo;
  const parts = [
    dueDay !== null && dueDay !== day && dayText(dueDay, today),
    dueTime !== null && timeText(dueTime),
    repeat && repeatText(repeat),
    !isInProject && project?.name,
    category?.name,
  ].filter((part) => typeof part === "string");
  return parts.join(", ");
}

export const isLate = ({ dueDay, completedAt }: Todo, today: Day): boolean => completedAt === null && dueDay !== null && dueDay < today;

export const priorityNames: Record<Priority, string> = { high: "High", normal: "Normal", low: "Low" };

/** How much of a project is done, from 0 to 1. */
export const shareDone = ({ doneCount, todoCount }: Pick<Project, "doneCount" | "todoCount">): number =>
  todoCount === 0 ? 0 : doneCount / todoCount;

/** The projects in the order of the page: the next deadline first, and finished ones at the end. */
export function projectOrder(a: Project, b: Project): number {
  const late = "9999";
  return (
    Number(a.finishedAt !== null) - Number(b.finishedAt !== null) ||
    compare(a.deadline ?? late, b.deadline ?? late) ||
    compare(a.createdAt, b.createdAt) ||
    compare(a.id, b.id)
  );
}

export interface CalendarItem {
  /** Different for each day of a to-do that comes again. */
  key: string;
  kind: "todo" | "project";
  id: string;
  title: string;
  time: string | null;
  isDone: boolean;
  /** A later day of a to-do that comes again. It can only be ticked off when it is its turn. */
  isComing: boolean;
}

/** Everything on each day from `from` to `to`, sorted by time. A day without anything is left out. */
export function calendarItems(
  { todos, projects }: { todos: Todo[]; projects: Project[] },
  { from, to, today }: { from: Day; to: Day; today: Day },
): Map<Day, CalendarItem[]> {
  const days = new Map<Day, CalendarItem[]>();
  const add = (day: Day, item: CalendarItem) => days.set(day, [...(days.get(day) ?? []), item]);

  for (const { id, name, deadline, finishedAt } of [...projects].sort(projectOrder)) {
    if (deadline === null || deadline < from || deadline > to) continue;
    add(deadline, { key: id, kind: "project", id, title: name, time: null, isDone: finishedAt !== null, isComing: false });
  }
  for (const todo of [...todos].sort(byDue)) {
    const { id, title, dueDay, dueTime, completedAt } = todo;
    if (dueDay === null) continue;
    const isDone = completedAt !== null;
    // Only an open one comes again. Days that were missed do not come back.
    for (const day of dueDaysBetween(dueDay, isDone ? null : todo.repeat, from, to)) {
      const isComing = day !== dueDay;
      if (isComing && day <= today) continue;
      add(day, { key: `${id} ${day}`, kind: "todo", id, title, time: dueTime, isDone, isComing });
    }
  }
  const late = "9999";
  for (const items of days.values()) items.sort((a, b) => compare(a.time ?? late, b.time ?? late));
  return days;
}
