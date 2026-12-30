import type { LucideIcon } from "lucide-react-native";
import { useColors, type IconColor } from "./use-colors.ts";

interface IconProps {
  icon: LucideIcon;
  size?: number;
  color?: IconColor;
  strokeWidth?: number;
}

/** Only for the eye. The text next to it or the label of its button says the same for screen readers. */
export function Icon({ icon: Picture, size = 24, color = "text", strokeWidth = 2 }: IconProps) {
  const colors = useColors();
  return (
    <Picture
      size={size}
      color={colors[color]}
      strokeWidth={strokeWidth}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
