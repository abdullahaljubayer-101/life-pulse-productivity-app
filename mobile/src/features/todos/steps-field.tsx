import { maxLengths, newStep, type TodoForm } from "@life-pulse/shared";
import { Plus, X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { AppText } from "../../components/app-text.tsx";
import { Button } from "../../components/button.tsx";
import { Icon } from "../../components/icon.tsx";

type Steps = TodoForm["steps"];

interface StepsFieldProps {
  steps: Steps;
  most: number;
  onChange: (steps: Steps) => void;
}

/** Small steps of one to-do. "Next" on the keyboard starts the next one. */
export function StepsField({ steps, most, onChange }: StepsFieldProps) {
  const [newest, setNewest] = useState<string | null>(null);
  const isFull = steps.length >= most;

  const addAfter = (place: number) => {
    if (isFull) return;
    const step = newStep();
    setNewest(step.key);
    onChange([...steps.slice(0, place + 1), step, ...steps.slice(place + 1)]);
  };

  return (
    <View className="gap-2">
      <AppText weight="medium">Steps</AppText>
      {steps.map(({ key, title }, place) => (
        <View key={key} className="flex-row items-center gap-1">
          <TextInput
            accessibilityLabel={`Step ${place + 1}`}
            autoFocus={key === newest}
            maxLength={maxLengths.stepTitle}
            value={title}
            returnKeyType="next"
            submitBehavior="submit"
            onChangeText={(text) => onChange(steps.map((step) => (step.key === key ? { ...step, title: text } : step)))}
            onSubmitEditing={() => addAfter(place)}
            className="min-h-12 flex-1 rounded-full border-2 border-quiet-text px-5 font-sans text-[16px] text-text"
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove step ${place + 1}`}
            onPress={() => onChange(steps.filter((step) => step.key !== key))}
            className="size-11 items-center justify-center active:opacity-70"
          >
            <Icon icon={X} size={20} />
          </Pressable>
        </View>
      ))}
      <Button title="Add a step" icon={Plus} look="quiet" disabled={isFull} onPress={() => addAfter(steps.length - 1)} className="self-start" />
    </View>
  );
}
