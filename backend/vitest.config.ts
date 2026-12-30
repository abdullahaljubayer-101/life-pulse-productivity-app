import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    // Starting Postgres inside the test takes a few seconds on a busy computer.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
