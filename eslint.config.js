import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig(
  globalIgnores(["**/dist", "**/.expo", "mobile/android", "mobile/ios"]),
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
    // Only the infrastructure module may know which company is behind an interface.
    files: ["backend/src/**/*.ts"],
    ignores: ["backend/src/infrastructure/**", "backend/src/adapters/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["**/adapters/**"], message: "Ask for the interface in ports/ instead, NestJS injects the adapter." }] },
      ],
    },
  },
  {
    // This code runs in the API, in browsers and on phones, so it may only use what works in all of them.
    files: ["shared/src/**/*.ts"],
    rules: { "no-restricted-imports": ["error", { patterns: [{ regex: "^(?!zod$|\\.)", message: "shared/ only uses Zod." }] }] },
  },
  {
    files: ["web/src/**/*.{ts,tsx}"],
    extends: [reactHooks.configs.flat["recommended-latest"], reactRefresh.configs.vite],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ["web/public/*.js"],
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
    files: ["mobile/scripts/*.mjs", "mobile/tests/*.mjs"],
    languageOptions: { globals: globals.node },
  },
  {
    // Maestro runs them and gives them these.
    files: ["mobile/tests/read-code.js", "mobile/tests/soon.js"],
    languageOptions: { globals: { http: "readonly", output: "writable", EMAIL: "readonly", COUNT: "readonly", NOW: "readonly", STARTED: "readonly" } },
  },
  {
    // Babel, Metro, Tailwind and Jest load their settings the old way.
    files: ["mobile/*.config.js", "mobile/tests/unit/*.js"],
    languageOptions: { sourceType: "commonjs", globals: { ...globals.node, ...globals.jest } },
  },
);
