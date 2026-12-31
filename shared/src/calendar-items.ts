import { timeText, type Day } from "./days.ts";
import { isReached } from "./habit-rules.ts";
import { entryAmount, entryTitle } from "./money-rules.ts";
import type { Calendar } from "./overview.ts";
import { dueDaysBetween } from "./repeating.ts";
import { byDue, projectOrder } from "./todo-lists.ts";

export type CalendarKind = "todo" | "project" | "habit" | "entry";

export interface CalendarItem {
  /** Different for each day of something that comes again. */
  key: string;
  kind: CalendarKind;
  id: string;
  title: string;
  time: string | null;
  isDone: boolean;
  /** A later day of a to-do that comes again. It can only be ticked off when it is its turn. */
  isComing: boolean;
  /** Like "+৳52,000", only for money. */
  amount: string | null;
}

/** Everything on each day from `from` to `to`, sorted by time. A day without anything is left out. */
export function calendarItems(
  { todos, projects, habitDays, entries }: Calendar,
  { from, to, today }: { from: Day; to: Day; today: Day },
): Map<Day, CalendarItem[]> {
  const days = new Map<Day, CalendarItem[]>();
  const add = (day: Day, item: Partial<CalendarItem> & Pick<CalendarItem, "key" | "kind" | "id" | "title">) =>
    days.set(day, [...(days.get(day) ?? []), { time: null, isDone: false, isComing: false, amount: null, ...item }]);

  for (const { id, name, deadline, finishedAt } of [...projects].sort(projectOrder)) {
    if (deadline === null || deadline < from || deadline > to) continue;
    add(deadline, { key: id, kind: "project", id, title: name, isDone: finishedAt !== null });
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
  for (const { id, name, reminderTime, isStopped, days: counted } of habitDays) {
    const habit = { kind: "habit", id, title: name, time: reminderTime } as const;
    const done = counted.filter((one) => isReached(one) && one.day <= today).map(({ day }) => day);
    for (const day of done) add(day, { ...habit, key: `${id} ${day}`, isDone: true });
    // A habit is there on each day. In front of the days that come, it would only hide everything else.
    const isOpenToday = !isStopped && !done.includes(today) && today >= from && today <= to;
    if (isOpenToday) add(today, { ...habit, key: `${id} ${today}` });
  }
  for (const entry of entries) {
    if (entry.day < from || entry.day > to) continue;
    add(entry.day, { key: entry.id, kind: "entry", id: entry.id, title: entryTitle(entry), time: entry.time, amount: entryAmount(entry) });
  }
  const late = "9999";
  const timeOf = ({ time }: CalendarItem) => time ?? late;
  for (const items of days.values()) items.sort((a, b) => (timeOf(a) < timeOf(b) ? -1 : timeOf(a) > timeOf(b) ? 1 : 0));
  return days;
}

/** The part of the app that each kind belongs to. It gives the colour, and the start of the address. */
export const placeOfKind = { todo: "todos", project: "projects", habit: "habits", entry: "money" } as const satisfies Record<CalendarKind, string>;

const withoutTime: Record<CalendarKind, string> = { todo: "Any time", project: "Deadline", habit: "Any time", entry: "Money" };
/** What stands in front of the title, like "5:30 pm". */
export const calendarTime = ({ kind, time }: CalendarItem): string => (time === null ? withoutTime[kind] : timeText(time));
