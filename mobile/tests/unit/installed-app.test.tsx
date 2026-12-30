import { registerGlobals } from "@livekit/react-native";
import { userEvent } from "@testing-library/react-native";
import { renderRouter, screen } from "expo-router/testing-library";
import { Platform } from "react-native";
import { permissions, pushTokens, reminders } from "./native-parts.ts";

jest.mock("expo/build/environment/ExpoGo", () => ({ isRunningInExpoGo: () => false }));
jest.mock("@livekit/react-native", () => ({ registerGlobals: jest.fn() }));

describe(`in the installed app on ${Platform.OS}`, () => {
  it("starts LiveKit when somebody opens the calls", async () => {
    await renderRouter("./src/app", { initialUrl: "/phone" });
    expect(registerGlobals).not.toHaveBeenCalled();

    await userEvent.press(screen.getByText("Open calls"));
    expect(await screen.findByText(/Sound and video are ready/)).toBeTruthy();
    expect(registerGlobals).toHaveBeenCalledTimes(1);
  });

  it("can get push messages when the phone gives it an address", async () => {
    await renderRouter("./src/app", { initialUrl: "/phone" });
    expect(await screen.findByText("This phone can get push messages.")).toBeTruthy();
  });

  it("goes on when push is not set up in this build", async () => {
    pushTokens.getDevicePushTokenAsync.mockRejectedValueOnce(new Error("no settings for push"));
    await renderRouter("./src/app", { initialUrl: "/phone" });
    expect(await screen.findByText("Not set up in this version of the app.")).toBeTruthy();
  });

  it("explains it when notifications are not allowed, and makes no reminder", async () => {
    permissions.requestPermissionsAsync.mockResolvedValueOnce({ granted: false });
    await renderRouter("./src/app", { initialUrl: "/phone" });

    await userEvent.press(screen.getByText("Send a test reminder"));
    expect(await screen.findByText("Open the phone settings")).toBeTruthy();
    expect(reminders.scheduleNotificationAsync).not.toHaveBeenCalled();
  });
});
