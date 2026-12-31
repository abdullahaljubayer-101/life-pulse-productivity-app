// Runs before the page is drawn, so somebody who chose the dark theme never sees a white flash.
try {
  const theme = localStorage.getItem("theme");
  if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
} catch {
  // Without the storage of the browser, the theme of the device is used.
}
