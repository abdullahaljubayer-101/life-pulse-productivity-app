import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { AppText } from "./app-text.tsx";
import { Icon } from "./icon.tsx";

interface FieldBoxProps {
  label: string;
  hint?: string;
  error?: string;
  /** What is chosen now. */
  value: string;
  icon: LucideIcon;
  isOpen: boolean;
  onPress: () => void;
  /** What there is to choose from, while it is open. */
  children: ReactNode;
}

/** An input that looks like a text field, and opens something to choose from right below it. */
export function FieldBox({ label, hint, error, value, icon, isOpen, onPress, children }: FieldBoxProps) {
  const about = error ?? hint;
  return (
    <View className="gap-1.5">
      <AppText accessibilityElementsHidden importantForAccessibility="no" weight="medium">
        {label}
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${value}`}
        accessibilityHint={about}
        accessibilityState={{ expanded: isOpen }}
        onPress={onPress}
        className={`min-h-12 flex-row items-center justify-between gap-3 rounded-full border-2 px-5 py-2 active:opacity-70 ${error ? "border-error" : "border-quiet-text"}`}
      >
        <AppText className="shrink text-base">{value}</AppText>
        <Icon icon={icon} size={20} />
      </Pressable>
      {isOpen && children}
      {about && (
        <AppText color={error ? "error" : "quiet"} className="px-5 text-sm">
          {about}
        </AppText>
      )}
    </View>
  );
}
