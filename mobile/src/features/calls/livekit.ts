import { registerGlobals } from "@livekit/react-native";

// Only calls.ts loads this file, and never in Expo Go. A lint rule stops every other file from importing LiveKit.

let started = false;

/** Gives LiveKit the WebRTC parts that a browser has and React Native does not. */
export function startLiveKit(): void {
  if (started) return;
  registerGlobals();
  started = true;
}
