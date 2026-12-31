import { weekdayNames } from "@life-pulse/shared";
import { View } from "react-native";
import { AppText } from "../../components/app-text.tsx";
import { Chip } from "../../components/chip.tsx";

interface WeekdaysFieldProps {
  /** 1 is Monday and 7 is Sunday. */
  value: number[];
  hint?: string;
  error?: string;
  onChange: (days: number[]) => void;
}

export function WeekdaysField({ value, hint, error, onChange }: WeekdaysFieldProps) {
  const about = error ?? hint;
  return (
    <View className="gap-1.5">
      <AppText weight="medium">On these days</AppText>
      <View className="flex-row flex-wrap gap-1">
        {weekdayNames.map((name, index) => {
          const day = index + 1;
          const isOn = value.includes(day);
          return (
            <Chip
              key={name}
              title={name.slice(0, 2)}
              label={name}
              role="checkbox"
              isOn={isOn}
              onPress={() => onChange(isOn ? value.filter((one) => one !== day) : [...value, day])}
              className="min-w-11 px-1"
            />
          );
        })}
      </View>
      {about && (
        <AppText color={error ? "error" : "quiet"} className="px-1 text-sm">
          {about}
        </AppText>
      )}
    </View>
  );
}
