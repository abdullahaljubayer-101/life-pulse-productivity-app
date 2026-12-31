import type { Theme } from "@life-pulse/shared";

/** Also remembers it in this browser, so public/theme.js can use it before the page is drawn. */
export function showTheme(theme: Theme): void {
  if (theme === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem("theme", theme);
  } catch {
    // A browser can switch its storage off. Then the theme comes a moment later.
  }
}
