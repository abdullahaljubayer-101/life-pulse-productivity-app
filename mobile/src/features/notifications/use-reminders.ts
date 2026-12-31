import type { Profile, Todo } from "@life-pulse/shared";
import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { todosQuery } from "../plans/plans.ts";
import { useTodos } from "../plans/use-todos.ts";
import { planReminders } from "./plan-reminders.ts";

/** Keeps the reminders of the phone the same as the to-dos, for as long as somebody is logged in. */
export function useReminders(profile: Profile): void {
  const { data } = useTodos(todosQuery);
  const opened = useTimesOpened();
  const todos = data?.todos;
  useEffect(() => {
    // Again each time the app is opened, because to-dos that repeat are only planned for the next weeks.
    if (todos) plan(todos, profile);
  }, [todos, profile, opened]);
}

function plan(todos: Todo[], profile: Profile): void {
  planReminders(todos, profile).catch((error: unknown) => console.warn("The reminders could not be planned", error));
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

/** Opens the to-do when somebody taps its reminder, also when the tap has started the app. */
export function useOpenedReminder(): void {
  const router = useRouter();
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const todoId = response?.notification.request.content.data?.todoId;
    if (typeof todoId !== "string") return;
    // Forgotten at once, or the page would open again after the next log-in.
    Notifications.clearLastNotificationResponse();
    router.push(`/todos/${todoId}`);
  }, [response, router]);
}
