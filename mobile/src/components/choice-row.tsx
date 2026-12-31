import { Pressable, View } from "react-native";
import { AppText } from "./app-text.tsx";

interface ChoiceRowProps<Value extends string> {
  label: string;
  choices: { value: Value; name: string }[];
  value: Value;
  onChange: (value: Value) => void;
}

/** A few choices next to each other, and one of them is on. */
export function ChoiceRow<Value extends string>({ label, choices, value, onChange }: ChoiceRowProps<Value>) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} className="gap-1.5">
      <AppText weight="medium">{label}</AppText>
      <View className="flex-row flex-wrap gap-2">
        {choices.map((choice) => {
          const isOn = choice.value === value;
          return (
            <Pressable
              key={choice.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: isOn }}
              testID={`choice-${choice.value}`}
              onPress={() => onChange(choice.value)}
              className={`min-h-touch justify-center rounded-full border-2 border-text px-5 active:opacity-80 ${isOn ? "bg-text" : ""}`}
            >
              <AppText weight="semibold" color={isOn ? "inverse" : "text"}>
                {choice.name}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
