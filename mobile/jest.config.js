// Every test runs twice: once as on an iPhone and once as on Android, because some code asks for the system.
const shared = {
  testMatch: ["<rootDir>/tests/unit/**/*.test.ts?(x)"],
  // These packages are published as code that Node cannot read before Babel has changed it.
  transformIgnorePatterns: [
    "node_modules/(?!(\\.pnpm|(jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/|@expo-google-fonts|expo-router|standard-navigation|nativewind|react-native-css-interop|@life-pulse))",
  ],
  setupFiles: ["<rootDir>/tests/unit/fake-phone.js"],
  moduleNameMapper: { "\\.css$": "<rootDir>/tests/unit/empty.js" },
};

module.exports = {
  projects: [
    { ...shared, preset: "jest-expo/ios" },
    { ...shared, preset: "jest-expo/android" },
  ],
};
