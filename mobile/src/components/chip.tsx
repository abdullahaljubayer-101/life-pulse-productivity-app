import { Pressable } from "react-native";
import { AppText } from "./app-text.tsx";

interface ChipProps {
  title: string;
  /** For a screen reader, when the title is a short form. */
  label?: string;
  isOn: boolean;
  /** `checkbox` when several can be on. */
  role?: "radio" | "checkbox";
  onPress: () => void;
  className?: string;
}

/** One of a few choices next to each other. */
export function Chip({ title, label = title, isOn, role = "radio", onPress, className = "px-4" }: ChipProps) {
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={{ checked: isOn }}
      onPress={onPress}
      className={`min-h-touch items-center justify-center rounded-full border-2 border-text active:opacity-80 ${isOn ? "bg-text" : ""} ${className}`}
    >
      <AppText maxFontSizeMultiplier={1.6} weight="semibold" color={isOn ? "inverse" : "text"} className="text-sm">
        {title}
      </AppText>
    </Pressable>
  );
}
