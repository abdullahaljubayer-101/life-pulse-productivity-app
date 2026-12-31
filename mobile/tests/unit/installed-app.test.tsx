import { registerGlobals } from "@livekit/react-native";
import { fireEvent, screen } from "@testing-library/react-native";
import { Platform } from "react-native";
import { channels, permissions, pushTokens, reminders } from "./native-parts.ts";
import { fakeApi, openApp } from "./open-app.ts";

jest.mock("expo/build/environment/ExpoGo", () => ({ isRunningInExpoGo: () => false }));
jest.mock("@livekit/react-native", () => ({ registerGlobals: jest.fn() }));

beforeEach(() => void fakeApi(null));

describe(`in the installed app on ${Platform.OS}`, () => {
  it("starts LiveKit when somebody opens the calls", async () => {
    await openApp("/phone");
    expect(registerGlobals).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText("Open calls"));
    expect(await screen.findByText("Sound and video are ready")).toBeTruthy();
    expect(registerGlobals).toHaveBeenCalledTimes(1);
  });

  it("can get push messages when the phone gives it an address", async () => {
    await openApp("/phone");
    expect(await screen.findByText("This phone can get push messages.")).toBeTruthy();
  });

  it("goes on when push is not set up in this build", async () => {
    pushTokens.getDevicePushTokenAsync.mockRejectedValueOnce(new Error("no settings for push"));
    await openApp("/phone");
    expect(await screen.findByText("Not set up in this version of the app.")).toBeTruthy();
  });

  it("puts reminders into their own channel on Android", async () => {
    await openApp("/phone");
    await fireEvent.press(screen.getByText("Send a test reminder"));
    expect(await screen.findByText(/It comes in a few seconds/)).toBeTruthy();

    const isAndroid = Platform.OS === "android";
    const [[, content, trigger]] = reminders.scheduleNotificationAsync.mock.calls as [[string, object, object]];
    expect(content).toMatchObject({ body: "This is your test reminder." });
    expect("channelId" in trigger).toBe(isAndroid);
    if (isAndroid) expect(channels.setNotificationChannelAsync).toHaveBeenCalledWith("reminders", expect.anything());
  });

  it("explains it when notifications are not allowed, and makes no reminder", async () => {
    permissions.requestPermissionsAsync.mockResolvedValueOnce({ granted: false });
    reminders.scheduleNotificationAsync.mockClear();
    await openApp("/phone");

    await fireEvent.press(screen.getByText("Send a test reminder"));
    expect(await screen.findByText("Open the phone settings")).toBeTruthy();
    expect(reminders.scheduleNotificationAsync).not.toHaveBeenCalled();
  });
});
