import { defineConfig, devices } from "@playwright/test";

const port = 4173;
/** With the test servers of Supabase, the chat is live, and logins and photos are real. Without them, the API keeps it all in memory. */
const supabase = process.env.TEST_REALTIME_URL ? "http://localhost:54321" : null;

// Safari is here because iPhones use it for every web page.
export default defineConfig({
  testDir: "tests",
  outputDir: "results",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: "100%",
  globalTimeout: 12 * 60_000,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure" },
  projects: [
    { name: "people", testMatch: "people.setup.ts" },
    { name: "chrome", use: { ...devices["Desktop Chrome"] }, dependencies: ["people"] },
    { name: "safari", use: { ...devices["Desktop Safari"] }, dependencies: ["people"] },
  ],
  webServer: [
    {
      // Without a database, the API keeps everything in memory, so each run starts empty.
      command: supabase ? "bash e2e/start-with-supabase.sh" : "npm start --workspace backend",
      cwd: "..",
      url: "http://localhost:3001/api/health",
      reuseExistingServer: !process.env.CI,
    },
    {
      // Shows the finished build, with the security headers of the live site, and sends /api to the API.
      command: `npm run preview --workspace web -- --port ${port} --strictPort`,
      cwd: "..",
      url: `http://localhost:${port}`,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
