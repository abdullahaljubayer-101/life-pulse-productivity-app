import { Check } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { AppText } from "./app-text.tsx";
import { Icon } from "./icon.tsx";

interface RoundCheckProps {
  label: string;
  /** A second line, like the time and the category. */
  detail?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** A to-do with a round box. The whole line can be tapped. */
export function RoundCheck({ label, detail, checked, onChange }: RoundCheckProps) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      onPress={() => onChange(!checked)}
      className="min-h-touch flex-row items-center gap-4 border-b border-line py-3"
    >
      <View className={`size-7 items-center justify-center rounded-full border-2 border-text ${checked ? "bg-text" : ""}`}>
        {checked && <Icon icon={Check} size={16} color="background" strokeWidth={3} />}
      </View>
      <View className="shrink">
        <AppText weight="medium" className={`text-base ${checked ? "line-through" : ""}`}>
          {label}
        </AppText>
        {detail && (
          <AppText color="quiet" className="text-sm">
            {detail}
          </AppText>
        )}
      </View>
    </Pressable>
  );
}
