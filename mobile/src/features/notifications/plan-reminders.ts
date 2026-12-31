import { nextReminders, type Habit, type Profile, type Reminder, type Todo } from "@life-pulse/shared";
import * as Notifications from "expo-notifications";
import { reminderChannel } from "./reminders.ts";

/** Only these are ours to plan and to cancel. The test reminder has another name. */
const isOurs = (identifier: string) => identifier.startsWith("todo ") || identifier.startsWith("habit ");

/** One after the other, so two changes at the same moment do not plan the same reminder twice. */
let lastStep: Promise<unknown> = Promise.resolve();
function inOrder<T>(step: () => Promise<T>): Promise<T> {
  const result = lastStep.then(step);
  lastStep = result.catch(() => undefined);
  return result;
}

/**
 * Makes the phone remind of these to-dos and habits and of nothing else. The phone keeps the reminders itself, so they also come
 * without internet and when the app is closed.
 */
export function planReminders(plans: { todos: Todo[]; habits: Habit[] }, { timeZone, demo }: Profile): Promise<void> {
  const until = demo ? new Date(demo.endsAt) : undefined;
  return inOrder(async () => {
    const wanted = new Map(nextReminders(plans, { timeZone, now: new Date(), until }).map((one) => [`${one.kind} ${one.key}`, one]));
    const planned = await plannedIds();
    for (const id of planned) if (!wanted.has(id)) await Notifications.cancelScheduledNotificationAsync(id);
    const missing = [...wanted].filter(([id]) => !planned.includes(id));
    if (missing.length === 0 || !(await mayRemind())) return;
    for (const [identifier, reminder] of missing) await plan(identifier, reminder);
  });
}

/** After somebody has left. The next person on this phone must not see them. */
export function cancelReminders(): void {
  inOrder(async () => {
    for (const id of await plannedIds()) await Notifications.cancelScheduledNotificationAsync(id);
  }).catch((error: unknown) => console.warn("The reminders could not be cancelled", error));
}

async function plannedIds(): Promise<string[]> {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  return all.map(({ identifier }) => identifier).filter(isOurs);
}

/**
 * Android lets an app ask twice, and does not say if it has asked already. So this app asks once after each start, and
 * not again after each change.
 */
let hasAsked = false;

/** Asks only when there is something to remind of. */
async function mayRemind(): Promise<boolean> {
  const { granted, canAskAgain } = await Notifications.getPermissionsAsync();
  if (granted || !canAskAgain || hasAsked) return granted;
  hasAsked = true;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** If the person has said no. Before anybody was asked, nothing is off. */
export async function areRemindersOff(): Promise<boolean> {
  const { granted, canAskAgain } = await Notifications.getPermissionsAsync();
  return !granted && (!canAskAgain || hasAsked);
}

const plan = (identifier: string, { kind, id, at, title, body }: Reminder) =>
  Notifications.scheduleNotificationAsync({
    identifier,
    content: { title, body, data: kind === "todo" ? { todoId: id } : { habitId: id } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, ...reminderChannel() },
  });
