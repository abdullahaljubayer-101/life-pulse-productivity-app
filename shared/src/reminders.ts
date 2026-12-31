import { addDays, dayIn, dayText, momentOf, timeText, type Day } from "./days.ts";
import { dueDaysBetween } from "./repeating.ts";
import { canRemind, reminderTimeWithoutTime, type Todo } from "./todo.ts";

export interface Reminder {
  /** Stays the same as long as nothing about it changes, so a phone only has to plan what is new. */
  key: string;
  todoId: string;
  at: Date;
  title: string;
  body: string;
}

/** A phone plans them itself, and an iPhone keeps only 64 at once. */
const mostReminders = 50;
/** A to-do that comes again reminds on its next days too, also when the app is not opened in between. */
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

/** The next reminders of all open to-dos, the earliest first. */
export function nextReminders(todos: Todo[], { timeZone, now, until }: When): Reminder[] {
  const today = dayIn(timeZone, now);
  // Nobody looks at time zones here: on a slow phone that takes long for hundreds of days, and most of them are not needed.
  const days = todos
    .flatMap((todo) => reminderDays(todo, today).map((day) => ({ todo, day })))
    .sort((a, b) => clockTime(a) - clockTime(b));

  const reminders: Reminder[] = [];
  for (const { todo, day } of days) {
    if (reminders.length === mostReminders) break;
    const { id, title, dueTime } = todo;
    const at = reminderMoment(day, dueTime, todo.reminderMinutes ?? 0, timeZone);
    if (at <= now || (until && at >= until)) continue;
    const when = dayText(day, dayIn(timeZone, at));
    const body = dueTime === null ? when : `${when} at ${timeText(dueTime)}`;
    reminders.push({ key: [id, at.getTime(), body, title].join("|"), todoId: id, at, title, body });
  }
  return reminders;
}

/** The days of a to-do that can still remind. The reminder for tomorrow can come today, but none for yesterday. */
function reminderDays({ dueDay, dueTime, repeat, reminderMinutes, completedAt }: Todo, today: Day): Day[] {
  if (completedAt !== null || dueDay === null || reminderMinutes === null) return [];
  if (!canRemind(reminderMinutes, dueTime !== null)) return [];
  const last = addDays(today, daysAhead);
  // One single date can be far away. The phone keeps it until then.
  return dueDaysBetween(dueDay, repeat, today, dueDay > last ? dueDay : last);
}

/** Only for the order. */
const clockTime = ({ todo, day }: { todo: Todo; day: Day }) =>
  Date.parse(`${day}T${todo.dueTime ?? reminderTimeWithoutTime}:00Z`) - (todo.reminderMinutes ?? 0) * 60_000;
