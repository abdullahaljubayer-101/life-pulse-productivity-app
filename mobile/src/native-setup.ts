import { registerGlobals } from "@livekit/react-native";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

/** Gives LiveKit the WebRTC parts that a browser has and React Native does not. */
registerGlobals();

// Android shows a notification only in a channel, and the person can switch each channel off in the phone settings.
if (Platform.OS === "android") {
  Notifications.setNotificationChannelAsync("reminders", {
    name: "Reminders",
    importance: Notifications.AndroidImportance.HIGH,
  }).catch((error: unknown) => console.warn("The channel for reminders could not be made", error));
}
