import { addDays, dayIn, dayText, momentOf, timeText, type Day, type Time } from "./days.ts";
import { dayOfHabit, isCounted, isReached } from "./habit-rules.ts";
import type { Habit } from "./habit.ts";
import { dueDaysBetween } from "./repeating.ts";
import { canRemind, reminderTimeWithoutTime, type Todo } from "./todo.ts";

export interface Reminder {
  /** Stays the same as long as nothing about it changes, so a phone only has to plan what is new. */
  key: string;
  /** What it reminds of, and which page a tap opens. */
  kind: "todo" | "habit";
  id: string;
  at: Date;
  title: string;
  body: string;
}

/** For to-dos and habits together. A phone plans them itself, and an iPhone keeps only 64 at once. */
const mostReminders = 50;
/** What comes again reminds on its next days too, also when the app is not opened in between. */
const daysAhead = 30;

export const reminderNames = (hasTime: boolean): Record<string, string> =>
  hasTime
    ? { 0: "At the time", 10: "10 minutes before", 60: "1 hour before", 1440: "1 day before" }
    : { 0: "On the day at 9:00 am", 1440: "1 day before at 9:00 am" };

/** When the to-do of this day reminds. Its time is the one on the clock of the person, also after a change to summer time. */
export function reminderMoment(dueDay: Day, dueTime: string | null, minutes: number, timeZone: string): Date {
  // "1 day before" is the same time on the day before. On some days of the year, that is not 24 hours.
  const [day, minutesBefore] = minutes === 1440 ? [addDays(dueDay, -1), 0] : [dueDay, minutes];
  return new Date(momentOf(day, dueTime ?? reminderTimeWithoutTime, timeZone).getTime() - minutesBefore * 60_000);
}

interface When {
  timeZone: string;
  now: Date;
  /** The end of a demo visit. After it, the to-do cannot be opened any more. */
  until?: Date;
}

/** One day on which something reminds, as the clock on the wall says it. */
interface Planned extends Pick<Reminder, "kind" | "id" | "title"> {
  /** Only for the order. */
  clock: number;
  at: () => Date;
  body: (at: Date) => string;
}

/** The next reminders of all open to-dos and habits, the earliest first. */
export function nextReminders({ todos, habits }: { todos: Todo[]; habits: Habit[] }, { timeZone, now, until }: When): Reminder[] {
  const today = dayIn(timeZone, now);
  // One list for both, so a habit never takes the place of a to-do that comes sooner.
  // Nobody looks at time zones here: on a slow phone that takes long for hundreds of days, and most of them are not needed.
  const planned = [...todos.flatMap((todo) => ofTodo(todo, today, timeZone)), ...habits.flatMap((habit) => ofHabit(habit, today, timeZone))];
  planned.sort((a, b) => a.clock - b.clock);

  const reminders: Reminder[] = [];
  for (const { kind, id, title, ...one } of planned) {
    if (reminders.length === mostReminders) break;
    const at = one.at();
    if (at <= now || (until && at >= until)) continue;
    const body = one.body(at);
    reminders.push({ key: [id, at.getTime(), body, title].join("|"), kind, id, at, title, body });
  }
  return reminders;
}

/** The days of a to-do that can still remind. The reminder for tomorrow can come today, but none for yesterday. */
function ofTodo(todo: Todo, today: Day, timeZone: string): Planned[] {
  const { id, title, dueDay, dueTime, repeat, reminderMinutes, completedAt } = todo;
  if (completedAt !== null || dueDay === null || reminderMinutes === null) return [];
  if (!canRemind(reminderMinutes, dueTime !== null)) return [];
  const last = addDays(today, daysAhead);
  // One single date can be far away. The phone keeps it until then.
  return dueDaysBetween(dueDay, repeat, today, dueDay > last ? dueDay : last).map((day) => ({
    kind: "todo",
    id,
    title,
    clock: clockOn(day, dueTime ?? reminderTimeWithoutTime) - reminderMinutes * 60_000,
    at: () => reminderMoment(day, dueTime, reminderMinutes, timeZone),
    body: (at) => {
      const when = dayText(day, dayIn(timeZone, at));
      return dueTime === null ? when : `${when} at ${timeText(dueTime)}`;
    },
  }));
}

/** Every day, but not on one that is done already. */
function ofHabit(habit: Habit, today: Day, timeZone: string): Planned[] {
  const { id, name, goal, unit, reminderTime, stoppedAt } = habit;
  if (reminderTime === null || stoppedAt !== null) return [];
  const days = Array.from({ length: daysAhead + 1 }, (_, ahead) => addDays(today, ahead));
  const body = isCounted(habit) ? `${[goal, unit].filter(Boolean).join(" ")} today` : `Every day at ${timeText(reminderTime)}`;
  return days
    .filter((day) => !isReached(dayOfHabit(habit, day)))
    .map((day) => ({
      kind: "habit",
      id,
      title: name,
      clock: clockOn(day, reminderTime),
      at: () => momentOf(day, reminderTime, timeZone),
      body: () => body,
    }));
}

const clockOn = (day: Day, time: Time) => Date.parse(`${day}T${time}:00Z`);
