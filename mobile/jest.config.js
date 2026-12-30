// Every test runs twice: once as on an iPhone and once as on Android, because some code asks for the system.
const shared = {
  testMatch: ["<rootDir>/tests/unit/**/*.test.ts?(x)"],
  // These packages are published as code that Node cannot read before Babel has changed it.
  transformIgnorePatterns: [
    "node_modules/(?!(\\.pnpm|(jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/|expo-router|standard-navigation|nativewind|react-native-css-interop|@life-pulse))",
  ],
  setupFiles: ["<rootDir>/tests/unit/fake-phone.js"],
  moduleNameMapper: {
    "\\.css$": "<rootDir>/tests/unit/empty.js",
    // The other file of this package is one that Jest cannot load.
    "^lucide-react-native$": require.resolve("lucide-react-native"),
  },
};

module.exports = {
  // The first test of a file also loads the whole app, which can take a while on a busy computer.
  testTimeout: 30_000,
  projects: [
    { ...shared, preset: "jest-expo/ios" },
    { ...shared, preset: "jest-expo/android" },
  ],
};
