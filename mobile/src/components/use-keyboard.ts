import { useEffect, useState } from "react";
import { Keyboard, Platform } from "react-native";

// An iPhone tells it before the keyboard moves, and Android only after that.
const [show, hide] = Platform.OS === "ios" ? (["keyboardWillShow", "keyboardWillHide"] as const) : (["keyboardDidShow", "keyboardDidHide"] as const);

/** Whether the keyboard is open. Something at the bottom then needs no room for the bar of the system. */
export function useKeyboardIsOpen(): boolean {
  const [isOpen, setIsOpen] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const listeners = [Keyboard.addListener(show, () => setIsOpen(true)), Keyboard.addListener(hide, () => setIsOpen(false))];
    return () => listeners.forEach((listener) => listener.remove());
  }, []);
  return isOpen;
}
