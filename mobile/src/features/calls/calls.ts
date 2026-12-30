import { isRunningInExpoGo } from "expo";

/**
 * Expo Go is a ready-made app from the store. It has only the native parts that Expo put into it, and LiveKit is not one
 * of them, so calls need the installed app.
 */
export function callsWorkHere(): boolean {
  return !isRunningInExpoGo();
}

/** Loads LiveKit, but never in Expo Go: there, already loading the file would stop the app. Returns if calls work here. */
export async function prepareCalls(): Promise<boolean> {
  if (!callsWorkHere()) return false;
  const { startLiveKit } = await import("./livekit.ts");
  startLiveKit();
  return true;
}
