import { canRemind, ruleFrom, type RepeatChoice, type RepeatRule } from "@life-pulse/shared";
import { fieldError } from "../common/errors/app-error.ts";
import type { StoredTodo } from "../ports/todo-repository.ts";

/** Everything about when a to-do is due. These parts only make sense together. */
type Due = Pick<StoredTodo, "dueDay" | "dueTime" | "repeat" | "reminderMinutes">;
export type DueChange = Partial<Omit<Due, "repeat">> & { repeat?: RepeatChoice | null };

export const noDate: Due = { dueDay: null, dueTime: null, repeat: null, reminderMinutes: null };

/** Puts a change on top of what is there. What does not fit any more goes, like a reminder without a day. */
export function changeDue(before: Due, change: DueChange): Due {
  const dueDay = change.dueDay === undefined ? before.dueDay : change.dueDay;
  if (dueDay === null) return noDate;

  const dueTime = change.dueTime === undefined ? before.dueTime : change.dueTime;
  const reminder = change.reminderMinutes === undefined ? before.reminderMinutes : change.reminderMinutes;
  const reminderMinutes = reminder === null || canRemind(reminder, dueTime !== null) ? reminder : 0;
  return { dueDay, dueTime, reminderMinutes, repeat: changeRepeat(before, change.repeat, dueDay) };
}

function changeRepeat(before: Due, change: RepeatChoice | null | undefined, dueDay: string): RepeatRule | null {
  const choice = change === undefined ? before.repeat : change;
  if (!choice) return null;
  if (choice.until !== null && choice.until < dueDay) {
    throw fieldError("repeat.until", "Please choose a day after the date of the to-do.");
  }
  const rule = ruleFrom(choice, dueDay);
  // On the 28th of February, a to-do for the 31st still has to know its chosen day, also after another change.
  const isSame = before.dueDay === dueDay && before.repeat?.every === rule.every && rule.every !== "week";
  return isSame ? { ...before.repeat!, until: rule.until } : rule;
}
