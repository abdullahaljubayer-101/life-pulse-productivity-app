import { isRunningInExpoGo } from "expo";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

const channelId = "reminders";

/**
 * Expo Go on Android cannot make a channel for us: it says there was an error (seen with SDK 58). Without an own channel,
 * the package uses a general one, and the reminder still comes.
 */
const hasOwnChannel = () => Platform.OS === "android" && !isRunningInExpoGo();

/** Belongs into every trigger. */
export const reminderChannel = () => (hasOwnChannel() ? { channelId } : {});

// Without this, a phone shows no reminder while the app is open.
Notifications.setNotificationHandler({
  handleNotification: () =>
    Promise.resolve({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

/** Android shows a notification only in a channel, and the person can switch each channel off in the phone settings. */
export async function prepareReminders(): Promise<void> {
  if (!hasOwnChannel()) return;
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
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 5,
      ...reminderChannel(),
    },
  });
  return "planned";
}
