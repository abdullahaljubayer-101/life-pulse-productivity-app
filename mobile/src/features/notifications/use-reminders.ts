import { habitsAnswer, todosAnswer, type Profile } from "@life-pulse/shared";
import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { useOpenPlans } from "../plans/use-plans.ts";
import { planReminders } from "./plan-reminders.ts";

const afterLastTap = 500;

/** Keeps the reminders of the phone the same as the to-dos and habits, for as long as somebody is logged in. */
export function useReminders(profile: Profile): void {
  const { plans, viewer } = useOpenPlans();
  const opened = useTimesOpened();
  useEffect(() => {
    const plan = () => {
      clearTimeout(timer);
      const { data } = plans.getState();
      if (!data) return;
      const wanted = { ...todosAnswer(data, viewer), ...habitsAnswer(data, viewer) };
      planReminders(wanted, profile).catch((error: unknown) => console.warn("The reminders could not be planned", error));
    };
    // Again each time the app is opened, because only the next ones are planned.
    let timer = setTimeout(plan, 0);
    // Fast taps go together, and the page is drawn before. Somebody who closes the app right after a tap must not wait.
    const stopListening = plans.subscribe(() => {
      clearTimeout(timer);
      timer = setTimeout(plan, afterLastTap);
    });
    const subscription = AppState.addEventListener("change", (state) => state !== "active" && plan());
    return () => {
      clearTimeout(timer);
      stopListening();
      subscription.remove();
    };
  }, [plans, viewer, profile, opened]);
}

/** Changes each time somebody comes back to the app. */
export function useTimesOpened(): number {
  const [times, setTimes] = useState(0);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") setTimes((before) => before + 1);
    });
    return () => subscription.remove();
  }, []);
  return times;
}

/** Opens the to-do or the habit when somebody taps its reminder, also when the tap has started the app. */
export function useOpenedReminder(): void {
  const router = useRouter();
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const { todoId, habitId } = response?.notification.request.content.data ?? {};
    const page = typeof todoId === "string" ? (`/todos/${todoId}` as const) : typeof habitId === "string" ? (`/habits/${habitId}` as const) : null;
    if (!page) return;
    // Forgotten at once, or the page would open again after the next log-in.
    Notifications.clearLastNotificationResponse();
    router.push(page);
  }, [response, router]);
}
