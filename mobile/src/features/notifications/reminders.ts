import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

const channelId = "reminders";

/** Android shows a notification only in a channel, and the person can switch each channel off in the phone settings. */
export async function prepareReminders(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(channelId, {
    name: "Reminders",
    importance: Notifications.AndroidImportance.HIGH,
  });
}

/**
 * Asks for permission if needed, and lets the phone itself show a reminder a few seconds later.
 * No server and no push token is needed, so this also works in Expo Go and without internet.
 */
export async function sendTestReminder(): Promise<"planned" | "not-allowed"> {
  await prepareReminders();
  const { granted } = await Notifications.requestPermissionsAsync();
  if (!granted) return "not-allowed";

  await Notifications.scheduleNotificationAsync({
    content: { title: "Life Pulse", body: "This is your test reminder." },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 5, channelId },
  });
  return "planned";
}
