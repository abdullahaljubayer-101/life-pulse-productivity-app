import { focusManager, QueryClientProvider } from "@tanstack/react-query";
import { isRunningInExpoGo } from "expo";
import { SplashScreen, Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { AppState, LogBox } from "react-native";
import { createQueryClient } from "../api/query-client.ts";
import { ClockStyle, DarkClocks, usePageOptions } from "../components/dark-clock.ts";
import { prepareReminders } from "../features/notifications/reminders.ts";
import { network } from "../features/offline/network.ts";
import { phone } from "../features/offline/phone.ts";
import { endOldSessions } from "../features/session/old-sessions.ts";
import { startSafeStore } from "../features/session/safe-store.ts";
import { openSession, sessionQuery } from "../features/session/session.ts";
import { showLastTheme } from "../features/session/theme.ts";
import { removeExports } from "../features/settings/export-file.ts";
import { useAppFonts } from "../fonts.ts";
import "../global.css";

// The first picture stays until the fonts are there, so the text never jumps.
void SplashScreen.preventAutoHideAsync();

// The package tells in a yellow box that push messages do not work in Expo Go. The app says so itself, where it matters.
if (isRunningInExpoGo()) LogBox.ignoreLogs([/expo-notifications/]);

export default function RootLayout() {
  const [queryClient] = useState(createQueryClient);
  const [darkClocks, setDarkClocks] = useState(0);
  const [storeIsReady, setStoreIsReady] = useState(false);
  const clock = darkClocks > 0 ? "dark" : "auto";
  const isReady = useAppFonts() && storeIsReady;

  useEffect(() => {
    prepareReminders().catch((error: unknown) => console.warn("The channel for reminders could not be made", error));
    startSafeStore()
      .then(async () => {
        showLastTheme();
        removeExports();
        await openSession(queryClient);
        endOldSessions();
      })
      .catch((error: unknown) => console.warn("The safe store of the phone does not work", error))
      .finally(() => setStoreIsReady(true));
    return () => phone.stop();
  }, [queryClient]);

  useEffect(() => {
    // Somebody who comes back to the app sees what was changed on another device, and the numbers of the new day.
    const subscription = AppState.addEventListener("change", (state) => {
      focusManager.setFocused(state === "active");
      phone.open?.loop.setAwake(state === "active");
    });
    const stopNetwork = network.start();
    const stopListening = network.subscribe(() => {
      if (!network.isConnected()) return;
      if (phone.open) {
        phone.open.chats.wake();
        phone.open.loop.quietly();
      }
      // It asks at once, and does not wait for the end of a pause after the last try.
      else void queryClient.resetQueries(sessionQuery);
      endOldSessions();
    });
    return () => {
      subscription.remove();
      stopListening();
      stopNetwork();
    };
  }, [queryClient]);

  useEffect(() => {
    if (isReady) SplashScreen.hide();
  }, [isReady]);

  if (!isReady) return null;
  return (
    <QueryClientProvider client={queryClient}>
      <DarkClocks value={setDarkClocks}>
        <ClockStyle value={clock}>
          <StatusBar style={clock} />
          <Pages />
        </ClockStyle>
      </DarkClocks>
    </QueryClientProvider>
  );
}

const Pages = () => <Stack screenOptions={usePageOptions()} />;
