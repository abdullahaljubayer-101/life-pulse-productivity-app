import { readFileSync } from "node:fs";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const api = { "/api": "http://localhost:3001" };

interface VercelSettings {
  headers: { source: string; headers: { key: string; value: string }[] }[];
}

/** The same security headers as on the live site. So the browser tests notice when a page breaks one of the rules. */
function liveHeaders(): Record<string, string> {
  const { headers } = JSON.parse(readFileSync(`${import.meta.dirname}/../vercel.json`, "utf8")) as VercelSettings;
  const all = headers.flatMap((group) => group.headers).map(({ key, value }) => [key, value] as const);
  // A computer has no certificate, so this one would lock the browser out.
  const local = Object.fromEntries(all.filter(([key]) => key !== "Strict-Transport-Security"));
  // Without Supabase, the API keeps photos in memory and writes them into the address itself.
  // With its test servers, they stand on this computer too.
  local["Content-Security-Policy"] = local["Content-Security-Policy"]!
    .replace("img-src ", "img-src data: http://localhost:54321 ")
    .replace("connect-src ", "connect-src ws://localhost:54321 ");
  return local;
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          // These change only with an update, so a browser keeps them when a new version of the app goes live.
          groups: [{ name: "libraries", test: /node_modules\/(react|react-dom|react-router|scheduler|zod|@tanstack)\// }],
        },
      },
    },
  },
  server: { proxy: api },
  preview: { proxy: api, headers: liveHeaders() },
  // A busy computer needs its time for the first load of a page.
  test: { environment: "jsdom", include: ["tests/**/*.test.{ts,tsx}"], testTimeout: 30_000 },
});
