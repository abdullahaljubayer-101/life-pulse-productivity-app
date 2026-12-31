import { themes, type Theme } from "@life-pulse/shared";
import { Appearance } from "react-native";
import { safeStore } from "./safe-store.ts";

/** Also remembers it on this phone, so the next start has the right colours at once. */
export function showTheme(theme: Theme): void {
  Appearance.setColorScheme(theme === "system" ? "auto" : theme);
  safeStore.write("theme", theme).catch(() => undefined);
}

export function showLastTheme(): void {
  const last = themes.find((theme) => theme === safeStore.read("theme"));
  if (last && last !== "system") Appearance.setColorScheme(last);
}
