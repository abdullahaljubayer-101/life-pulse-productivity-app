import { View } from "react-native";

interface ProgressBarProps {
  label: string;
  /** From 0 to 1. More than 1 is shown as full. */
  share: number;
}

/** A pill that fills up, on a coloured block. */
export function ProgressBar({ label, share }: ProgressBarProps) {
  const percent = Math.round(Math.min(Math.max(share, 0), 1) * 100);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: percent }}
      className="h-5 rounded-full border-2 border-on-block p-0.5"
    >
      <View className="h-full rounded-full bg-on-block" style={{ width: `${percent}%` }} />
    </View>
  );
}
