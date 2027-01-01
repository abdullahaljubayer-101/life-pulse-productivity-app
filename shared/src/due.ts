import type { Day, Time } from "./days.ts";
import { refusedInput } from "./refused.ts";
import { nextAfterFinishing, ruleFrom, type RepeatChoice, type RepeatRule } from "./repeating.ts";
import { canRemind, type Step } from "./todo.ts";

/** Everything about when a to-do is due. These parts only make sense together. */
export interface Due {
  dueDay: Day | null;
  dueTime: Time | null;
  repeat: RepeatRule | null;
  reminderMinutes: number | null;
}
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
    throw refusedInput("repeat.until", "Please choose a day after the date of the to-do.");
  }
  const rule = ruleFrom(choice, dueDay);
  // On the 28th of February, a to-do for the 31st still has to know its chosen day, also after another change.
  const isSame = before.dueDay === dueDay && before.repeat?.every === rule.every && rule.every !== "week";
  return isSame ? { ...before.repeat!, until: rule.until } : rule;
}

/**
 * The id of the to-do that comes after this one, and of each of its steps. It is made from the id before, so a phone
 * without internet and the API give the same one, and a to-do that is ticked off in two places comes again only once.
 * When the id is taken, both take the one after it. That happens when somebody takes a tick back and repeats the to-do anew.
 */
export function nextIdOf(id: string): string {
  const end = (Number.parseInt(id.slice(-12), 16) + 1) % 2 ** 48;
  return id.slice(0, -12) + end.toString(16).padStart(12, "0");
}

interface Repeating extends Pick<Due, "dueDay" | "repeat"> {
  id: string;
  steps: Step[];
}

/** A to-do and its steps move on together. */
export const withNextIds = ({ id, steps }: { id: string; steps: Step[] }): { id: string; steps: Step[] } => ({
  id: nextIdOf(id),
  steps: steps.map((step) => ({ ...step, id: nextIdOf(step.id) })),
});

/** What is new in the to-do that comes after this one. `null` when it does not come again. */
export function nextTodoOf({ id, dueDay, repeat, steps }: Repeating, today: Day): { id: string; dueDay: Day; steps: Step[]; followsId: string } | null {
  const nextDay = repeat && dueDay && nextAfterFinishing(repeat, dueDay, today);
  if (!nextDay) return null;
  return { ...withNextIds({ id, steps: steps.map((step) => ({ ...step, isDone: false })) }), dueDay: nextDay, followsId: id };
}

/** The list of steps that was sent, in its order. A step that is known keeps its tick. `newId` gives the id of a new one. */
export function changeSteps(before: Step[], after: { id?: string | undefined; title: string }[], newId: (wanted: string | undefined) => string): Step[] {
  const left = new Map(before.map((step) => [step.id, step]));
  return after.map(({ id, title }) => {
    const known = left.get(id ?? "");
    left.delete(id ?? "");
    return known ? { ...known, title } : { id: newId(id), title, isDone: false };
  });
}
