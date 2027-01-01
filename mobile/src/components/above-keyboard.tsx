import { useEffect, useState, type ReactNode } from "react";
import { Dimensions, Keyboard, KeyboardAvoidingView, Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Takes the rest of the page, and ends above the keyboard. So the keyboard never covers the input that somebody types into. */
export function AboveKeyboard({ children }: { children: ReactNode }) {
  if (Platform.OS === "android") return <AboveAndroidKeyboard>{children}</AboveAndroidKeyboard>;
  return (
    <KeyboardAvoidingView behavior="padding" className="flex-1">
      {children}
    </KeyboardAvoidingView>
  );
}

/**
 * In Expo Go, Android says a wrong place of the keyboard, and the component of React Native then leaves a second empty
 * space as big as the keyboard. Its height is right everywhere, so this one counts from the bottom of the screen.
 */
function AboveAndroidKeyboard({ children }: { children: ReactNode }) {
  const { bottom: systemBar } = useSafeAreaInsets();
  const [keyboard, setKeyboard] = useState(() => Keyboard.metrics()?.height ?? 0);
  /** Where this ends. It can already be above the keyboard, when the system has made the page smaller. */
  const [end, setEnd] = useState(0);
  useEffect(() => {
    const listeners = [
      Keyboard.addListener("keyboardDidShow", ({ endCoordinates }) => setKeyboard(endCoordinates.height)),
      Keyboard.addListener("keyboardDidHide", () => setKeyboard(0)),
    ];
    return () => listeners.forEach((listener) => listener.remove());
  }, []);
  const keyboardTop = Dimensions.get("screen").height - systemBar - keyboard;
  return (
    <View
      testID="above-keyboard"
      onLayout={({ nativeEvent: { layout } }) => setEnd(layout.y + layout.height)}
      className="flex-1"
      style={{ paddingBottom: keyboard > 0 ? Math.max(0, end - keyboardTop) : 0 }}
    >
      {children}
    </View>
  );
}
