import { Check, ChevronDown, ChevronUp } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { AppText } from "./app-text.tsx";
import { FieldBox } from "./field-box.tsx";
import { Icon } from "./icon.tsx";

interface PickFieldProps<Value extends string> {
  label: string;
  hint?: string;
  error?: string;
  choices: { value: Value; name: string }[];
  value: Value;
  onChange: (value: Value) => void;
}

/** Shows what is chosen. A tap opens the list below it, and choosing closes it again. */
export function PickField<Value extends string>({ label, hint, error, choices, value, onChange }: PickFieldProps<Value>) {
  const [isOpen, setIsOpen] = useState(false);
  const chosen = choices.find((choice) => choice.value === value)?.name ?? "";
  return (
    <FieldBox label={label} hint={hint} error={error} value={chosen} icon={isOpen ? ChevronUp : ChevronDown} isOpen={isOpen} onPress={() => setIsOpen(!isOpen)}>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} className="rounded-block bg-quiet-surface px-5 py-1">
        {choices.map((choice) => {
          const isOn = choice.value === value;
          return (
            <Pressable
              key={choice.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: isOn }}
              onPress={() => {
                onChange(choice.value);
                setIsOpen(false);
              }}
              className="min-h-12 flex-row items-center justify-between gap-3 py-2 active:opacity-70"
            >
              <AppText weight={isOn ? "semibold" : "regular"} className="shrink text-base">
                {choice.name}
              </AppText>
              {isOn && <Icon icon={Check} size={20} />}
            </Pressable>
          );
        })}
      </View>
    </FieldBox>
  );
}
