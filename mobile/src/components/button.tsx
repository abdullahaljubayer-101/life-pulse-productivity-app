import type { LucideIcon } from "lucide-react-native";
import { Pressable } from "react-native";
import { AppText, type TextColor } from "./app-text.tsx";
import { Icon } from "./icon.tsx";
import type { IconColor } from "./use-colors.ts";

const looks = {
  /** The most important thing on a page. */
  primary: { box: "bg-text", text: "inverse", icon: "background" },
  /** Next to a primary button. */
  outline: { box: "border-2 border-text", text: "text", icon: "text" },
  quiet: { box: "bg-quiet-surface", text: "text", icon: "text" },
  /** Pink, for signing up. */
  groups: { box: "bg-groups", text: "block", icon: "onBlock" },
  /** Leads to something that nobody can undo, and asks first. */
  "quiet-danger": { box: "bg-quiet-surface", text: "error", icon: "error" },
  /** For something that nobody can undo. */
  danger: { box: "bg-error", text: "inverse", icon: "background" },
  /** On the bar of the demo, which has the colour of the text. */
  inverted: { box: "border-2 border-background", text: "inverse", icon: "background" },
  /** The same two on a coloured block, where text is dark in both themes. */
  "block-primary": { box: "bg-on-block", text: "white", icon: "white" },
  "block-outline": { box: "border-2 border-on-block", text: "block", icon: "onBlock" },
} satisfies Record<string, { box: string; text: TextColor; icon: IconColor }>;

export type ButtonLook = keyof typeof looks;

interface ButtonProps {
  title: string;
  /** For a screen reader, when the title alone does not say what it is about. */
  label?: string;
  onPress: () => void;
  look?: ButtonLook;
  icon?: LucideIcon;
  disabled?: boolean;
  /** `link` when it opens another page, so a screen reader says so. */
  role?: "button" | "link";
  className?: string;
}

export function Button({ title, label, onPress, look = "primary", icon, disabled = false, role = "button", className = "" }: ButtonProps) {
  const { box, text, icon: iconColor } = looks[look];
  // Without `max-w-full` and `shrink`, a long title in very big letters pushes the button over the edge of the page.
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`min-h-touch max-w-full flex-row items-center justify-center gap-2 rounded-full px-6 py-2.5 active:opacity-80 ${disabled ? "opacity-50" : ""} ${box} ${className}`}
    >
      {icon && <Icon icon={icon} size={20} color={iconColor} />}
      {/* The bar of the demo is on every page, so its button grows less. */}
      <AppText
        maxFontSizeMultiplier={look === "inverted" ? 1.4 : undefined}
        weight="semibold"
        color={text}
        className="shrink text-center text-base"
      >
        {title}
      </AppText>
    </Pressable>
  );
}
