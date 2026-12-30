import type { ExpoConfig } from "expo/config";

const name = "Life Pulse";
const appId = "com.abdullahaljubayer.lifepulse";
const blue = "#8fc7ff";

const fonts = [
  { weight: 400, path: "../node_modules/@expo-google-fonts/outfit/400Regular/Outfit_400Regular.ttf" },
  { weight: 500, path: "../node_modules/@expo-google-fonts/outfit/500Medium/Outfit_500Medium.ttf" },
  { weight: 600, path: "../node_modules/@expo-google-fonts/outfit/600SemiBold/Outfit_600SemiBold.ttf" },
  { weight: 700, path: "../node_modules/@expo-google-fonts/outfit/700Bold/Outfit_700Bold.ttf" },
];

// Android refuses unencrypted addresses. Only a test build talks to an API on the same computer, so only it may use one.
const usesPlainHttp = process.env.EXPO_PUBLIC_API_URL?.startsWith("http://") ?? false;

const config: ExpoConfig = {
  name,
  slug: "life-pulse",
  scheme: "life-pulse",
  version: "0.1.0",
  orientation: "portrait",
  userInterfaceStyle: "automatic",
  icon: "./assets/icon.png",
  android: {
    package: appId,
    // Some packages ask for these for features that this app does not have.
    blockedPermissions: [
      "android.permission.SYSTEM_ALERT_WINDOW",
      "android.permission.READ_EXTERNAL_STORAGE",
      "android.permission.WRITE_EXTERNAL_STORAGE",
    ],
    adaptiveIcon: {
      backgroundColor: blue,
      foregroundImage: "./assets/adaptive-icon.png",
      monochromeImage: "./assets/adaptive-icon.png",
    },
  },
  ios: { bundleIdentifier: appId },
  plugins: [
    "expo-router",
    "expo-status-bar",
    ["expo-splash-screen", { image: "./assets/splash-icon.png", imageWidth: 160, backgroundColor: blue }],
    [
      "expo-font",
      {
        android: { fonts: [{ fontFamily: "Outfit", fontDefinitions: fonts }] },
        ios: { fonts: fonts.map(({ path }) => path) },
      },
    ],
    ["expo-notifications", { icon: "./assets/notification-icon.png", color: "#15131a" }],
    [
      "expo-build-properties",
      {
        android: {
          usesCleartextTraffic: usesPlainHttp,
          // Keeps the native parts compressed inside the APK. People download it from GitHub, so the size matters.
          useLegacyPackaging: true,
        },
      },
    ],
    "@livekit/react-native-expo-plugin",
    "@config-plugins/react-native-webrtc",
  ],
};

export default config;
