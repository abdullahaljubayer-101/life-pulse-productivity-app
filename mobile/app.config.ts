import type { ExpoConfig } from "expo/config";
import { version } from "./package.json";

const name = "Life Pulse";
const appId = "com.abdullahaljubayer.lifepulse";
const blue = "#8fc7ff";

// Android refuses unencrypted addresses. Only a test build talks to an API on the same computer, so only it may use one.
const usesPlainHttp = process.env.EXPO_PUBLIC_API_URL?.startsWith("http://") ?? false;

const callPermissions = {
  cameraPermission: "Life Pulse uses the camera only in your video calls.",
  microphonePermission: "Life Pulse uses the microphone only in your calls.",
};

const config: ExpoConfig = {
  name,
  slug: "life-pulse",
  scheme: "life-pulse",
  version,
  orientation: "portrait",
  userInterfaceStyle: "automatic",
  icon: "./assets/icon.png",
  android: {
    package: appId,
    // The plans on the phone are only for this phone. Everything else is on the server, and comes back with a login.
    allowBackup: false,
    // Without these, Android can show a reminder many minutes too late to save its battery. The first is for Android 13
    // and newer, the second one for Android 12.
    permissions: ["android.permission.USE_EXACT_ALARM", "android.permission.SCHEDULE_EXACT_ALARM"],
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
      "expo-notifications",
      {
        icon: "./assets/notification-icon.png",
        color: "#15131a",
        // A free Apple ID cannot sign an app that may get push messages. Reminders made on the phone work without this.
        enableRemoteNotifications: false,
      },
    ],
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
    // Photos come from the photo picker of the phone, which needs no permission. An iPhone wants the sentence anyway.
    // The two others are the ones of the calls: "false" would take the camera and the microphone from them too.
    [
      "expo-image-picker",
      { photosPermission: "Life Pulse uses the photo that you choose for your profile.", ...callPermissions },
    ],
    ["expo-secure-store", { faceIDPermission: false }],
    "@livekit/react-native-expo-plugin",
    ["@config-plugins/react-native-webrtc", callPermissions],
  ],
};

export default config;
