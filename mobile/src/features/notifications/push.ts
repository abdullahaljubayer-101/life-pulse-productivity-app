import { isRunningInExpoGo } from "expo";
import * as Notifications from "expo-notifications";

/** Push messages come from a server. Expo Go cannot get them on Android, so they need the installed app. */
export function pushWorksHere(): boolean {
  return !isRunningInExpoGo();
}

/** The address of this phone for push messages. `null` in Expo Go, where only asking for it would throw on Android. */
export async function askForPushToken(): Promise<string | null> {
  if (!pushWorksHere()) return null;
  const token = await Notifications.getDevicePushTokenAsync();
  return String(token.data);
}

/** Tells when the phone gets a new address. Does nothing in Expo Go, for the same reason. Returns how to stop it. */
export function listenForPushToken(onToken: (token: string) => void): () => void {
  if (!pushWorksHere()) return () => undefined;
  const subscription = Notifications.addPushTokenListener((token) => onToken(String(token.data)));
  return () => subscription.remove();
}
