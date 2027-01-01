import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { DeviceEventEmitter, Dimensions, Platform, StyleSheet, Text, type ViewStyle } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AboveKeyboard } from "../../src/components/above-keyboard.tsx";

const height = 900;
const systemBar = 24;
const keyboard = 300;

describe(`a page above the keyboard on ${Platform.OS}`, () => {
  const open = async () => {
    jest.spyOn(Dimensions, "get").mockReturnValue({ width: 400, height, scale: 1, fontScale: 1 });
    await render(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 400, height }, insets: { top: 30, bottom: systemBar, left: 0, right: 0 } }}>
        <AboveKeyboard>
          <Text>Message</Text>
        </AboveKeyboard>
      </SafeAreaProvider>,
    );
  };
  const layout = (y: number, size: number) => fireEvent(screen.getByTestId("above-keyboard"), "layout", { nativeEvent: { layout: { x: 0, y, width: 400, height: size } } });
  const space = () => StyleSheet.flatten((screen.getByTestId("above-keyboard").props as { style: ViewStyle }).style)?.paddingBottom;
  // In Expo Go, `screenY` is wrong, so nothing may depend on it.
  const show = (size: number) => act(() => void DeviceEventEmitter.emit("keyboardDidShow", { endCoordinates: { height: size, screenY: 0, screenX: 0, width: 400 } }));
  const hide = () => act(() => void DeviceEventEmitter.emit("keyboardDidHide", { endCoordinates: { height: 0, screenY: height, screenX: 0, width: 400 } }));

  if (Platform.OS === "ios") {
    return it("is the one of React Native", async () => {
      await open();
      expect(screen.getByText("Message")).toBeTruthy();
      expect(screen.queryByTestId("above-keyboard")).toBeNull();
    });
  }

  it("ends where the keyboard begins, and goes back after it", async () => {
    await open();
    await layout(100, 800);
    expect(space()).toBe(0);
    await show(keyboard);
    expect(space()).toBe(keyboard + systemBar);
    // The keyboard gets a line with suggestions.
    await show(keyboard + 40);
    expect(space()).toBe(keyboard + 40 + systemBar);
    await hide();
    expect(space()).toBe(0);
  });

  it("leaves no second space when the system has made the page smaller, or a bar is below it", async () => {
    await open();
    await layout(100, 800);
    await show(keyboard);
    await layout(100, 800 - keyboard - systemBar);
    expect(space()).toBe(0);
    await layout(100, 800 - 80);
    expect(space()).toBe(keyboard + systemBar - 80);
  });
});
