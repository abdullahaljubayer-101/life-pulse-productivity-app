import { isRunningInExpoGo } from "expo";
import { createContext, useContext, useEffect, type Dispatch, type SetStateAction } from "react";
import { Platform, useColorScheme } from "react-native";

/** Counts the pages on the screen that need a dark clock. The first layout has the number. */
export const DarkClocks = createContext<Dispatch<SetStateAction<number>>>(() => undefined);
export const ClockStyle = createContext<"dark" | "auto">("auto");

/**
 * In the installed iPhone app, the pages of the stack decide about the clock, and `StatusBar` changes nothing.
 * Everywhere else it is the other way round, and in Expo Go on an iPhone this setting of a page even stops the app.
 */
const pagesDecideAboutClock = Platform.OS === "ios" && !isRunningInExpoGo();

/**
 * For every stack of pages. It names the colour of the letters and does not say "auto", because an iPhone
 * works that out only once, and the letters would stay dark when somebody chooses the dark theme in the settings.
 */
export function usePageOptions() {
  const clock = useContext(ClockStyle);
  const isDarkTheme = useColorScheme() === "dark";
  const statusBarStyle = clock === "auto" && isDarkTheme ? ("light" as const) : ("dark" as const);
  return { headerShown: false, ...(pagesDecideAboutClock && { statusBarStyle }) };
}

/**
 * The clock of the phone needs dark letters on a coloured block, also in the dark theme.
 * Counting works in any order, because the next page can appear before the last one has gone.
 */
export function useDarkClock(isNeeded: boolean) {
  const setDarkClocks = useContext(DarkClocks);
  useEffect(() => {
    if (!isNeeded) return;
    setDarkClocks((count) => count + 1);
    return () => setDarkClocks((count) => count - 1);
  }, [isNeeded, setDarkClocks]);
}
