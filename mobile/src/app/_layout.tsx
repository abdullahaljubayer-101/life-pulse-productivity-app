import { isWorthAnotherTry } from "@life-pulse/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { isRunningInExpoGo } from "expo";
import { SplashScreen, Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { LogBox, Platform } from "react-native";
import { DarkClocks } from "../components/dark-clock.ts";
import { prepareReminders } from "../features/notifications/reminders.ts";
import { useAppFonts } from "../fonts.ts";
import "../global.css";

// The first picture stays until the fonts are there, so the text never jumps.
void SplashScreen.preventAutoHideAsync();

// The package tells in a yellow box that push messages do not work in Expo Go. The app says so itself, where it matters.
if (isRunningInExpoGo()) LogBox.ignoreLogs([/expo-notifications/]);

/**
 * In the installed iPhone app, the pages of the stack decide about the clock, and `StatusBar` changes nothing.
 * Everywhere else it is the other way round, and in Expo Go on an iPhone this setting of a page even stops the app.
 */
const pagesDecideAboutClock = Platform.OS === "ios" && !isRunningInExpoGo();

export default function RootLayout() {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: isWorthAnotherTry, staleTime: 30_000 } } }));
  const [darkClocks, setDarkClocks] = useState(0);
  const clock = darkClocks > 0 ? "dark" : "auto";
  const fontsAreReady = useAppFonts();

  useEffect(() => {
    prepareReminders().catch((error: unknown) => console.warn("The channel for reminders could not be made", error));
  }, []);

  useEffect(() => {
    if (fontsAreReady) SplashScreen.hide();
  }, [fontsAreReady]);

  if (!fontsAreReady) return null;
  return (
    <QueryClientProvider client={queryClient}>
      <DarkClocks value={setDarkClocks}>
        <StatusBar style={clock} />
        <Stack screenOptions={{ headerShown: false, ...(pagesDecideAboutClock && { statusBarStyle: clock }) }} />
      </DarkClocks>
    </QueryClientProvider>
  );
}
