import type { LucideIcon } from "lucide-react-native";
import { Pressable } from "react-native";
import { Icon } from "./icon.tsx";

interface RoundButtonProps {
  icon: LucideIcon;
  /** What it does, for a screen reader. */
  label: string;
  disabled?: boolean;
  /** On a coloured block, or on the page itself. */
  on?: "block" | "page";
  onPress: () => void;
}

/** A round button with only a picture, like the arrows of a month. */
export function RoundButton({ icon, label, disabled = false, on = "page", onPress }: RoundButtonProps) {
  const isOnBlock = on === "block";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`size-11 items-center justify-center rounded-full border-2 active:opacity-70 ${isOnBlock ? "border-on-block" : "border-text"} ${disabled ? "opacity-40" : ""}`}
    >
      <Icon icon={icon} size={20} color={isOnBlock ? "onBlock" : "text"} />
    </Pressable>
  );
}
