import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig(
  globalIgnores(["legacy", "**/dist", "**/.expo", "mobile/android", "mobile/ios"]),
  js.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      "@typescript-eslint/consistent-type-imports": "error",
    },
  },
  {
    files: ["web/src/**/*.{ts,tsx}"],
    extends: [reactHooks.configs.flat["recommended-latest"], reactRefresh.configs.vite],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ["mobile/src/**/*.{ts,tsx}"],
    extends: [reactHooks.configs.flat["recommended-latest"]],
    rules: {
      // Expo Go does not have the native part of LiveKit, and already importing it there stops the app.
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["@livekit/*", "livekit-client"], message: "Use features/calls/calls.ts, it checks for Expo Go first." }] },
      ],
    },
  },
  {
    files: ["mobile/src/features/calls/livekit.ts"],
    rules: { "no-restricted-imports": "off" },
  },
  {
    files: ["mobile/scripts/*.mjs"],
    languageOptions: { globals: globals.node },
  },
  {
    // Babel, Metro, Tailwind and Jest load their settings the old way.
    files: ["mobile/*.config.js", "mobile/tests/unit/*.js"],
    languageOptions: { sourceType: "commonjs", globals: { ...globals.node, ...globals.jest } },
  },
);
