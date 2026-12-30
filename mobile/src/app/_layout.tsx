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
        {/* On an iPhone, the pages of this stack decide about the clock, and the line above changes nothing. */}
        <Stack screenOptions={{ headerShown: false, ...(Platform.OS === "ios" && { statusBarStyle: clock }) }} />
      </DarkClocks>
    </QueryClientProvider>
  );
}
