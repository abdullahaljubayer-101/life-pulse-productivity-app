import * as Notifications from "expo-notifications";
import { fireEvent, screen } from "@testing-library/react-native";
import { Platform } from "react-native";
import { prepareCalls } from "../../src/features/calls/calls.ts";
import { askForPushToken, listenForPushToken } from "../../src/features/notifications/push.ts";
import { sendTestReminder } from "../../src/features/notifications/reminders.ts";
import { channels, pushTokens, reminders } from "./native-parts.ts";
import { fakeApi, openApp } from "./open-app.ts";

// Expo Go says so itself, through one native part that only it has. Everything that asks for it must see the same.
jest.mock("expo/build/environment/ExpoGo", () => ({ isRunningInExpoGo: () => true, getExpoGoProjectConfig: () => null }));

// In Expo Go the native part of LiveKit is missing, so already loading the package stops the app.
jest.mock("@livekit/react-native", () => {
  throw new Error("LiveKit was loaded in Expo Go");
});

beforeEach(() => void fakeApi(null));

describe(`in Expo Go on ${Platform.OS}`, () => {
  it("does not load LiveKit", async () => {
    await expect(import("@livekit/react-native")).rejects.toThrow("LiveKit was loaded in Expo Go");
    await expect(prepareCalls()).resolves.toBe(false);
  });

  it("does not ask for a push token and does not listen for one", async () => {
    // Asking the package would throw on Android and stop the app, so the app must never get there.
    if (Platform.OS === "android") {
      await expect(Notifications.getDevicePushTokenAsync()).rejects.toThrow("removed from Expo Go");
      expect(() => Notifications.addPushTokenListener(jest.fn())).toThrow("removed from Expo Go");
    }
    pushTokens.addListener.mockClear();

    await expect(askForPushToken()).resolves.toBeNull();
    listenForPushToken(jest.fn())();

    expect(pushTokens.getDevicePushTokenAsync).not.toHaveBeenCalled();
    expect(pushTokens.addListener).not.toHaveBeenCalled();
  });

  it("still lets the phone make reminders, without a channel of our own", async () => {
    // This is what Expo Go really does on Android.
    channels.setNotificationChannelAsync.mockRejectedValue(new Error("NullPointerException"));
    await expect(sendTestReminder()).resolves.toBe("planned");
    expect(reminders.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(reminders.scheduleNotificationAsync.mock.calls)).not.toContain("channelId");
  });

  it("does not let a page change the clock, because that stops the app on an iPhone", async () => {
    await openApp("/phone");
    expect(JSON.stringify(screen.toJSON())).not.toContain("statusBarStyle");
  });

  it("opens, and says in simple words what needs the installed app", async () => {
    await openApp("/phone");
    expect(await screen.findByText("Need the installed app. Expo Go cannot get them.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Open calls"));
    expect(await screen.findByText("Calls need the installed app")).toBeTruthy();
  });
});
