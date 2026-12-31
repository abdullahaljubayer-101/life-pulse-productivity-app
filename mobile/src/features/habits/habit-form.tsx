import {
  habitInputOf, habitLengths, habitTexts, newHabitSchema, oftenOptions, type Habit, type HabitForm as Inputs, type NewHabit,
} from "@life-pulse/shared";
import { useState } from "react";
import { View } from "react-native";
import { ChoiceRow } from "../../components/choice-row.tsx";
import { FormEnd } from "../../components/form-end.tsx";
import { TextField } from "../../components/text-field.tsx";
import { TimeField } from "../../components/time-field.tsx";
import { useSend } from "../../components/use-form.ts";
import { RemindersOff } from "../notifications/reminders-off.tsx";

interface HabitFormProps {
  first: Inputs;
  button: string;
  send: (input: NewHabit) => Promise<Habit>;
  onDone: () => unknown;
}

const names = ["name", "goal", "unit", "reminderTime"];

/** For a new habit and for one that is there already. */
export function HabitForm({ first, button, send, onDone }: HabitFormProps) {
  const [inputs, setInputs] = useState(first);
  const change = (some: Partial<Inputs>) => setInputs((before) => ({ ...before, ...some }));
  const { errors, submit, message, isSending } = useSend({ names, schema: newHabitSchema, send, onDone });
  return (
    <View className="gap-5 px-1">
      <TextField
        label="What do you want to do every day?"
        maxLength={habitLengths.name}
        value={inputs.name}
        error={errors.name}
        onChangeText={(name) => change({ name })}
      />
      <ChoiceRow label="How often?" choices={oftenOptions} value={inputs.often} onChange={(often) => change({ often })} />
      {inputs.often === "counted" && (
        <>
          <TextField
            label="How many times a day?"
            keyboardType="number-pad"
            value={inputs.goal}
            hint={habitTexts.goalHint}
            error={errors.goal}
            onChangeText={(goal) => change({ goal })}
          />
          <TextField
            label="What do you count?"
            maxLength={habitLengths.unit}
            value={inputs.unit}
            hint="Like glasses or pages. You can leave it empty."
            error={errors.unit}
            onChangeText={(unit) => change({ unit })}
          />
        </>
      )}
      <TimeField
        label="Reminder"
        without="No reminder"
        hint={habitTexts.reminder}
        value={inputs.reminderTime}
        error={errors.reminderTime}
        onChange={(reminderTime) => change({ reminderTime })}
      />
      {inputs.reminderTime !== "" && <RemindersOff />}
      <FormEnd button={button} form={{ submit: () => submit(habitInputOf(inputs)), message, isSending }} />
    </View>
  );
}
