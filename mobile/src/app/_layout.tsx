import { isWorthAnotherTry } from "@life-pulse/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { isRunningInExpoGo } from "expo";
import { SplashScreen, Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { LogBox } from "react-native";
import { prepareReminders } from "../features/notifications/reminders.ts";
import { useAppFonts } from "../fonts.ts";
import "../global.css";

// The first picture stays until the fonts are there, so the text never jumps.
void SplashScreen.preventAutoHideAsync();

// The package tells in a yellow box that push messages do not work in Expo Go. The app says so itself, where it matters.
if (isRunningInExpoGo()) LogBox.ignoreLogs([/expo-notifications/]);

export default function RootLayout() {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: isWorthAnotherTry, staleTime: 30_000 } } }));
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
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false }} />
    </QueryClientProvider>
  );
}
